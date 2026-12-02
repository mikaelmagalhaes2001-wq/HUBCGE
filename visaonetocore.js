'use strict';
/* VISÃO NETO: conciliação do dia entre os veículos que chegam em MG CGE (adiantados, no prazo, atrasados) e as janelas de expedição.
   Só contas: a leitura do JMS e da Techis fica em visaoneto.js. Datas no formato "AAAA-MM-DD HH:MM:SS" (horário de Brasília). */
(function (root) {
  const ms = (s) => (s ? Date.parse(String(s).replace(' ', 'T')) : NaN);
  const pad = (n) => String(n).padStart(2, '0');
  const fmt = (t) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:00`; };
  const dia = (s) => (s ? String(s).slice(0, 10) : '');
  const somaMin = (s, m) => fmt(ms(s) + m * 60000);
  const somaDias = (d, n) => { const t = new Date(d + 'T12:00:00'); t.setDate(t.getDate() + n); return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`; };
  const difMin = (a, b) => (ms(a) - ms(b)) / 60000;

  /** previsão de chegada de uma viagem: real, deslacre, Techis ou plano (sem previsão) */
  function previsao(v, agora, eta) {
    if (v.chegada) return { ref: v.chegada, fonte: 'chegada real' };
    if (v.deslacre) return { ref: v.deslacre, fonte: 'deslacre' };
    if (eta) return { ref: ms(eta) < ms(agora) ? agora : eta, fonte: 'Techis' };
    if (ms(v.plano) < ms(agora)) return { ref: agora, fonte: 'ainda não chegou' };
    return { ref: v.plano, fonte: 'plano (sem previsão)' };
  }
  /** adiantado / no prazo / atrasado pela diferença contra o horário planejado (tolerância em minutos) */
  function classe(v, ref, tol) {
    const dif = difMin(ref, v.plano);
    return { cls: dif <= -tol ? 'adiantado' : dif >= tol ? 'atrasado' : 'noprazo', dif };
  }

  /** janelas de expedição de um grupo nos dias d e d+1: H EXPED do plano de docas + saídas de CGE já criadas no JMS (unidas se a menos de 20 min) */
  function janelasDo(grupo, d, planoJan, saidas, jmsJan, soDia) {
    const l = [], dias = soDia ? [d] : [d, somaDias(d, 1)];
    const temJms = !!(jmsJan && jmsJan[grupo] && jmsJan[grupo].length); // o JMS manda: o plano só vale onde o JMS não tem padrão
    for (const dd of dias) for (const h of (!temJms && planoJan && planoJan[grupo]) || []) l.push({ t: `${dd} ${h}:00`, fontes: ['Plano (H EXPED)'], saidas: [] });
    for (const dd of dias) for (const h of (jmsJan && jmsJan[grupo]) || []) l.push({ t: dd + ' ' + h + ':00', fontes: ['Padrão do JMS'], saidas: [] });
    for (const s of saidas) if (s.grupo === grupo && s.t && (!soDia || dia(s.t) === d)) l.push({ t: s.t, fontes: ['Saída no JMS'], saidas: [s] });
    l.sort((a, b) => (ms(a.t) - ms(b.t)));
    const m = [];
    for (const j of l) {
      const u = m[m.length - 1];
      if (u && Math.abs(ms(j.t) - ms(u.t)) <= 20 * 60000) { const jms = j.saidas.length ? j : u.saidas.length ? u : null; if (jms && jms === j) u.t = j.t; u.fontes = Array.from(new Set(u.fontes.concat(j.fontes))); u.saidas = u.saidas.concat(j.saidas); } else m.push({ t: j.t, fontes: j.fontes.slice(), saidas: j.saidas.slice() });
    }
    return m;
  }
  const proxima = (jans, t) => jans.find((j) => ms(j.t) >= ms(t)) || null;

  /** destinos (base de entrega -> pacotes) repartidos por grupo de embarque, escalados para o volume da viagem */
  function porGrupo(destinos, pacotes, base2grupo) {
    const tot = Object.values(destinos || {}).reduce((s, n) => s + n, 0), out = {};
    if (!tot) return null;
    for (const [b, n] of Object.entries(destinos)) { const g = base2grupo(b) || 'Sem grupo de embarque'; out[g] = (out[g] || 0) + n * (pacotes / tot); }
    return Object.entries(out).map(([g, q]) => ({ g, q: Math.round(q) })).sort((a, b) => b.q - a.q);
  }

  /** linha de uma viagem com classe, disponibilidade da carga e impacto em cada janela */
  function linha(v, o) {
    const pv = previsao(v, o.agora, o.eta), c = classe(v, pv.ref, o.tol);
    const base = v.deslacre || v.chegada || pv.ref, disp = somaMin(base, o.tempo), dispPlano = somaMin(v.plano, o.tempo);
    const gr = (o.grupos || []).map((x) => {
      const jans = o.janelas(x.g), prev = proxima(jans, dispPlano), pos = proxima(jans, disp);
      let tipo = 'mantem';
      if (!jans.length) tipo = 'semcad'; else if (!pos && !prev) tipo = 'fora'; else if (!pos) tipo = 'perde'; else if (!prev) tipo = 'antecipa'; else if (ms(pos.t) < ms(prev.t)) tipo = 'antecipa'; else if (ms(pos.t) > ms(prev.t)) tipo = 'perde';
      const delta = pos && prev ? (ms(pos.t) - ms(prev.t)) / 3600000 : null;
      return { g: x.g, q: x.q, prev, pos, tipo, delta };
    });
    return { v, ref: pv.ref, fonte: pv.fonte, cls: c.cls, dif: c.dif, disp, dispPlano, grupos: gr, eta: o.eta || '', km: o.km == null ? null : o.km };
  }

  /** totais por classe e por tipo de impacto */
  function resumo(L) {
    const r = { adiantado: [0, 0], noprazo: [0, 0], atrasado: [0, 0], total: [0, 0], antecipa: 0, perde: 0, mantem: 0, sem: 0, fora: 0, semcad: 0 };
    for (const x of L) {
      const q = x.v.pacotes || 0; r[x.cls][0]++; r[x.cls][1] += q; r.total[0]++; r.total[1] += q;
      for (const g of x.grupos) r[g.tipo] += g.q;
    }
    return r;
  }

  /** conciliação por janela: o que o plano esperava nela, o que passa a caber (adiantados), o que sai (atrasados) e o saldo */
  function porJanela(L, grupos, janelasDe) {
    const mapa = new Map();
    const get = (g, j) => { const k = g + '|' + j.t; let x = mapa.get(k); if (!x) mapa.set(k, (x = { g, j, previsto: 0, agora: 0, ganha: 0, perde: 0, ids: [] })); return x; };
    for (const g of grupos) for (const j of janelasDe(g)) get(g, j);
    for (const x of L) for (const g of x.grupos) {
      if (g.prev) { const a = get(g.g, g.prev); a.previsto += g.q; if (g.pos !== g.prev) a.perde += g.q; }
      if (g.pos) { const a = get(g.g, g.pos); a.agora += g.q; if (g.prev !== g.pos) { a.ganha += g.q; } a.ids.push({ id: x.v.id, q: g.q, cls: x.cls, mov: g.pos !== g.prev }); }
    }
    return Array.from(mapa.values()).sort((a, b) => (a.g < b.g ? -1 : a.g > b.g ? 1 : ms(a.j.t) - ms(b.j.t)));
  }

  /** hora da Techis (várias formas) para "AAAA-MM-DD HH:MM:SS" no horário de Brasília */
  function horaTechis(s) {
    if (!s) return '';
    const t = String(s).trim();
    let m = t.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})(:\d{2})?(?:\.\d+)?$/); if (m) return `${m[1]} ${m[2]}:00`;
    m = t.match(/^(\d{2})\/(\d{2})\/(\d{4})[ T](\d{2}:\d{2})/); if (m) return `${m[3]}-${m[2]}-${m[1]} ${m[4]}:00`;
    const d = new Date(t); if (isNaN(d)) return '';
    const p = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(d);
    return p.replace(/\s+/g, ' ').slice(0, 19);
  }

  const API = { ms, fmt, dia, somaMin, somaDias, difMin, previsao, classe, janelasDo, proxima, porGrupo, linha, resumo, porJanela, horaTechis };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.NETOCORE = API;
})(typeof window !== 'undefined' ? window : globalThis);
