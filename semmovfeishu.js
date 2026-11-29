'use strict';
/* SemMov -> Feishu: agrega os pedidos sem movimentação por dia analisado e monta o cartão (modelo do bot de exemplo).
   Funções puras (agregar, montarCartao) + envio pelo webhook do grupo (postar). Depende de SemMovBuild (parseDT, agingDays, turnoOf). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./semmovbuild.js'));
  else root.SemMovFeishu = factory(root.SemMovBuild);
})(typeof self !== 'undefined' ? self : this, function (B) {
  const p2 = (n) => String(n).padStart(2, '0');
  const fmt = (n) => Number(n).toLocaleString('pt-BR');
  const pct = (a, b) => (b ? (a / b * 100).toFixed(0) + '%' : '0%');
  const ymd = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
  const br = (s) => { const [y, m, d] = s.split('-'); return `${d}/${m}/${y}`; };
  const shortTipo = (t) => { const s = String(t || 'Sem tipo'); const i = s.lastIndexOf('/'); return (i >= 0 ? s.slice(i + 1) : s).trim() || 'Sem tipo'; };
  const OBS = { 'Bipe de expedição': 'Saiu da base, mas não teve novo bipe', 'Chegadas ao centro': 'Chegou ao centro e não seguiu', 'Pacote problemático': 'Há ocorrência registrada', 'Encomenda inserida em lote': 'Inserida em lote, sem sequência' };
  const FAIXAS = [['1 dia', (d) => d <= 1], ['2 a 4 dias', (d) => d >= 2 && d <= 4], ['5 a 7 dias', (d) => d >= 5 && d <= 7], ['8 dias ou mais', (d) => d >= 8]];

  /** rows: resultado de SemMovBuild.mergeRecords ({m, r}). dia: 'AAAA-MM-DD' (dia analisado, <= hoje). */
  function agregar(rows, { dia, now, titulo } = {}) {
    now = now || new Date();
    const hoje = ymd(now); dia = dia || hoje; if (dia > hoje) dia = hoje;
    const shift = Math.round((Date.UTC(+hoje.slice(0, 4), +hoje.slice(5, 7) - 1, +hoje.slice(8, 10)) - Date.UTC(+dia.slice(0, 4), +dia.slice(5, 7) - 1, +dia.slice(8, 10))) / 86400000);
    const T = new Map(), porDiaTipo = new Map(), diasCont = new Map(), mot = new Map(), motFx = new Map();
    let d1 = 0, d2 = 0, max = 0, semAging = 0, foraDoDia = 0, motTot = 0;
    for (const { m } of rows) {
      const d0 = B.agingDays(m.overType);
      if (d0 === null) { semAging++; continue; }
      const d = d0 - shift;
      if (shift > 0 && d < 1) { foraDoDia++; continue; } // ainda se movimentava no dia analisado
      const tipo = shortTipo(m.operateType), turno = B.turnoOf(B.parseDT(m.operateTime));
      const g = T.get(tipo) || { nome: tipo, d1: 0, d2: 0, t1: [0, 0], t2: [0, 0], t3: [0, 0] };
      const k = d >= 2 ? 1 : 0;
      if (k) { g.d2++; d2++; } else { g.d1++; d1++; }
      if (turno) g[turno.toLowerCase()][k]++;
      T.set(tipo, g);
      diasCont.set(d, (diasCont.get(d) || 0) + 1);
      const pd = porDiaTipo.get(tipo) || new Map(); pd.set(d, (pd.get(d) || 0) + 1); porDiaTipo.set(tipo, pd);
      if (d > max) max = d;
      const pn = String(m.problemName || '').trim();
      if (pn) {
        mot.set(pn, (mot.get(pn) || 0) + 1); motTot++;
        const fi = FAIXAS.findIndex(([, f]) => f(d)); const a = motFx.get(pn) || [0, 0, 0, 0]; if (fi >= 0) a[fi]++; motFx.set(pn, a);
      }
    }
    const total = d1 + d2;
    let tipos = [...T.values()].sort((a, b) => (b.d1 + b.d2) - (a.d1 + a.d2));
    if (tipos.length > 6) { // agrupa o excedente em "Outros"
      const o = { nome: 'Outros', d1: 0, d2: 0, t1: [0, 0], t2: [0, 0], t3: [0, 0] };
      tipos.slice(5).forEach((g) => { o.d1 += g.d1; o.d2 += g.d2; ['t1', 't2', 't3'].forEach((t) => { o[t][0] += g[t][0]; o[t][1] += g[t][1]; }); });
      tipos = tipos.slice(0, 5).concat(o);
    }
    for (const g of tipos) g.obs = OBS[g.nome] || '';
    // dias exibidos nos gráficos: até 20 (se houver mais, ficam os de maior volume)
    let dias = [...diasCont.keys()].sort((a, b) => a - b);
    if (dias.length > 20) dias = dias.sort((a, b) => diasCont.get(b) - diasCont.get(a)).slice(0, 20).sort((a, b) => a - b);
    const nomeTipo = (g) => g.nome;
    const porDia = {};
    for (const g of tipos) {
      porDia[nomeTipo(g)] = dias.map((d) => {
        if (g.nome === 'Outros' && T.size > 6) { let s = 0; for (const [tn, mp] of porDiaTipo) if (!tipos.some((x) => x.nome === tn)) s += mp.get(d) || 0; return s; }
        return (porDiaTipo.get(g.nome) || new Map()).get(d) || 0;
      });
    }
    // alerta de lote: o dia (>= 2) com maior concentração
    let lote = null;
    const cand = [...diasCont.entries()].filter(([d]) => d >= 2).sort((a, b) => b[1] - a[1])[0];
    if (cand && cand[1] >= 50 && cand[1] / Math.max(total, 1) >= 0.1) {
      const [ld, lq] = cand;
      let dom = null, domQ = 0;
      for (const g of tipos) { const q = (porDiaTipo.get(g.nome) || new Map()).get(ld) || 0; if (q > domQ) { domQ = q; dom = g.nome; } }
      const tc = { T1: 0, T2: 0, T3: 0 };
      for (const { m } of rows) { const d0 = B.agingDays(m.overType); if (d0 === null || d0 - shift !== ld || shortTipo(m.operateType) !== dom) continue; const tn = B.turnoOf(B.parseDT(m.operateTime)); if (tn) tc[tn]++; }
      const tdom = Object.entries(tc).sort((a, b) => b[1] - a[1])[0];
      let f24 = 0; for (const [d, q] of diasCont) if (d >= 2 && d <= 4) f24 += q;
      lote = { dias: ld, total: lq, tipo: dom, tipoQ: domQ, turno: tdom && tdom[1] ? tdom[0] : '', turnoQ: tdom ? tdom[1] : 0, f24 };
    }
    const nomesMot = [...mot.entries()].sort((a, b) => b[1] - a[1]);
    const motivos = nomesMot.length ? { cobertura: motTot, lista: nomesMot.slice(0, 6) } : null;
    const motivosFaixa = {};
    nomesMot.slice(0, 8).forEach(([n]) => { motivosFaixa[n] = motFx.get(n); });
    return {
      titulo: titulo || 'Sem movimentação', dia, diaBr: br(dia), shift,
      atualizado: `${br(hoje)} ${p2(now.getHours())}:${p2(now.getMinutes())}`,
      total, d1, d2, max, semAging, foraDoDia, lote, tipos, motivos, dias, porDia,
      faixas: FAIXAS.map(([n]) => n), motivosFaixa,
    };
  }

  function chartDefs(d) {
    const tipos = Object.keys(d.porDia), out = [];
    const lab = (i) => d.dias[i] + (d.dias[i] === 1 ? ' dia' : ' dias');
    const vals = (idx) => { const v = []; tipos.forEach((t) => idx.forEach((i) => v.push({ dia: lab(i), tipo: t, qtd: d.porDia[t][i] }))); return v; };
    const all = d.dias.map((_, i) => i), zoom = all.filter((i) => d.dias[i] >= 2);
    const bar = (titulo, values, x, y, ser, horiz, pc) => {
      const sp = { type: 'bar', title: { visible: true, text: titulo }, data: [{ id: 'dados', values }], xField: x, yField: y, seriesField: ser, stack: true, legends: { visible: true, orient: 'bottom' }, label: { visible: true }, tooltip: { visible: true } };
      if (horiz) sp.direction = 'horizontal';
      if (pc) sp.percent = true;
      return sp;
    };
    out.push({ ar: '16:9', spec: bar('A. Pedidos por dia parado e tipo da última operação', vals(all), 'dia', 'qtd', 'tipo', false, false) });
    if (zoom.length > 1 && zoom.length < all.length) out.push({ ar: '16:9', spec: bar('B. Zoom: pedidos com 2 dias ou mais', vals(zoom), 'dia', 'qtd', 'tipo', false, false) });
    const tv = [];
    d.tipos.forEach((t) => [['T1 06h–14h', t.t1[1]], ['T2 14h–22h', t.t2[1]], ['T3 22h–06h', t.t3[1]]].forEach((x) => tv.push({ tipo: t.nome, turno: x[0], qtd: x[1] })));
    out.push({ ar: '4:3', spec: bar('C. Turno do último bipe dos pedidos com 2+ dias (%)', tv, 'qtd', 'tipo', 'turno', true, true) });
    if (d.motivos && Object.keys(d.motivosFaixa).length) {
      const mv = []; Object.keys(d.motivosFaixa).forEach((m) => d.faixas.forEach((f, i) => mv.push({ motivo: m, faixa: f, qtd: d.motivosFaixa[m][i] })));
      out.push({ ar: '4:3', spec: bar('D. Motivo registrado por faixa de dias (%)', mv, 'qtd', 'motivo', 'faixa', true, true) });
    }
    return out;
  }

  function montarCartao(d, o) {
    o = o || {};
    const els = [];
    const kw = o.keyword ? ` [${o.keyword}]` : '';
    const sub = `Dia analisado: ${d.diaBr} • gerado em ${d.atualizado}`;
    if (!d.total) {
      els.push({ tag: 'markdown', content: 'Nenhum pedido sem movimentação encontrado para o dia analisado.' });
      return { schema: '2.0', config: { update_multi: true }, header: { title: { tag: 'plain_text', content: `📦 ${d.titulo}${kw}` }, subtitle: { tag: 'plain_text', content: sub }, template: 'green' }, body: { elements: els } };
    }
    els.push({ tag: 'column_set', flex_mode: 'none', background_style: 'grey', columns: [
      { tag: 'column', width: 'weighted', weight: 1, elements: [{ tag: 'markdown', content: `🟢 **1 dia**: ${fmt(d.d1)} (${pct(d.d1, d.total)})\nFluxo normal` }] },
      { tag: 'column', width: 'weighted', weight: 1, elements: [{ tag: 'markdown', content: `🔴 **2+ dias**: ${fmt(d.d2)} (${pct(d.d2, d.total)})\nExige ação • mais antigo: ${d.max} dias` }] },
    ] });
    els.push({ tag: 'markdown', content: ['**O que aconteceu (última operação)**   1 dia | 2+ dias'].concat(d.tipos.map((t) => `• ${t.nome}: ${fmt(t.d1)} | **${fmt(t.d2)}**`)).join('\n') });
    if (d.lote) {
      const L = d.lote;
      els.push({ tag: 'markdown', content: `🚨 **Alerta: lote de ${L.dias} dias**\n${fmt(L.total)} pedidos parados há ${L.dias} dias (${pct(L.total, d.total)} do total)` + (L.tipo ? `, ${fmt(L.tipoQ)} são "${L.tipo}"` + (L.turno ? ` do ${L.turno}` : '') : '') + `. Entre 2 e 4 dias há ${fmt(L.f24)} pedidos.` });
    }
    if (o.graf !== false) chartDefs(d).forEach((c) => els.push({ tag: 'chart', aspect_ratio: c.ar, chart_spec: c.spec }));
    if (o.det !== false) {
      const l = d.tipos.map((t) => `**${t.nome}** (1 dia ${fmt(t.d1)} | 2+ dias ${fmt(t.d2)})\nT1: ${fmt(t.t1[0])} | ${fmt(t.t1[1])}  •  T2: ${fmt(t.t2[0])} | ${fmt(t.t2[1])}  •  T3: ${fmt(t.t3[0])} | ${fmt(t.t3[1])}`);
      els.push({ tag: 'collapsible_panel', expanded: false, header: { title: { tag: 'markdown', content: '**Detalhe por turno (1 dia | 2+ dias)**' } }, border: { color: 'grey', corner_radius: '6px' }, elements: [{ tag: 'markdown', content: l.join('\n\n') + '\n\nT1 06h–14h • T2 14h–22h • T3 22h–06h' }] });
      if (d.motivos) {
        const m = d.motivos, ml = m.lista.map((x) => `• ${x[0]}: ${fmt(x[1])} (${pct(x[1], m.cobertura)})`);
        els.push({ tag: 'collapsible_panel', expanded: false, header: { title: { tag: 'markdown', content: '**Motivos registrados**' } }, border: { color: 'grey', corner_radius: '6px' }, elements: [{ tag: 'markdown', content: `Só ${fmt(m.cobertura)} pedidos (${pct(m.cobertura, d.total)}) têm motivo preenchido.\n${ml.join('\n')}\n\nOs demais ${pct(d.total - m.cobertura, d.total)} estão sem motivo: a causa deles não é conclusiva.` }] });
      }
    }
    const notas = [];
    if (d.shift > 0) notas.push(`Dia anterior: aproximação feita a partir da consulta de agora (${fmt(d.foraDoDia)} pedidos que ainda se movimentavam em ${d.diaBr} ficaram de fora).`);
    if (d.semAging) notas.push(`${fmt(d.semAging)} pedidos sem aging informado não entraram na contagem.`);
    if (notas.length) els.push({ tag: 'markdown', content: '<font color=\'grey\'>' + notas.join(' ') + '</font>' });
    return { schema: '2.0', config: { update_multi: true }, header: { title: { tag: 'plain_text', content: `📦 ${d.titulo} • ${d.total.toLocaleString('pt-BR')} pedidos${kw}` }, subtitle: { tag: 'plain_text', content: sub }, template: 'red' }, body: { elements: els } };
  }

  const URL_OK = /^https:\/\/open\.(feishu\.cn|larksuite\.com)\/open-apis\/bot\/v2\/hook\/[\w-]+$/;
  const ERROS = { 19001: 'Webhook inválido (verifique o link).', 19002: 'O bot exige assinatura (informe a chave) ou a mensagem não passou na verificação.', 19021: 'Assinatura (chave) incorreta.', 19022: 'IP não autorizado no bot.', 19024: 'A palavra-chave do bot não está na mensagem (preencha o campo Palavra-chave).', 11246: 'O Feishu rejeitou o conteúdo do cartão.' };
  async function assinar(ts, secret) {
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey('raw', enc.encode(ts + '\n' + secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new Uint8Array(0)));
    let s = ''; sig.forEach((c) => { s += String.fromCharCode(c); });
    return btoa(s);
  }
  /** Envia ao webhook e lê a resposta do Feishu (a extensão tem permissão do domínio). Lança Error com mensagem em português. */
  async function postar(cfg, body) {
    const url = String(cfg.url || '').trim();
    if (!URL_OK.test(url)) throw new Error('O link do webhook não parece válido. Use https://open.feishu.cn/open-apis/bot/v2/hook/…');
    const p = Object.assign({}, body);
    if (cfg.secret) { const ts = String(Math.floor(Date.now() / 1000)); p.timestamp = ts; p.sign = await assinar(ts, cfg.secret); }
    let r, j = null;
    try { r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p) }); } catch (e) { throw new Error('Sem conexão com o Feishu (' + (e.message || e) + ').'); }
    try { j = await r.json(); } catch (_) { /* resposta sem JSON */ }
    const code = j && (j.code !== undefined ? j.code : j.StatusCode);
    if (!r.ok || (code !== undefined && code !== 0)) {
      const raw = j && (j.msg || j.StatusMessage);
      throw new Error((ERROS[code] || raw || 'HTTP ' + r.status) + (code !== undefined ? ` (código ${code})` : ''));
    }
    return true;
  }
  const tamanho = (o) => new TextEncoder().encode(JSON.stringify(o)).length;
  /** Monta o payload respeitando o limite do cartão (~30 KB): se passar, tira os gráficos e depois os blocos recolhíveis. */
  function payloadCartao(d, o) {
    const tent = [Object.assign({}, o), Object.assign({}, o, { graf: false }), Object.assign({}, o, { graf: false, det: false })];
    let msg;
    for (const t of tent) { msg = { msg_type: 'interactive', card: montarCartao(d, t) }; if (tamanho(msg) <= 28000) { msg._opts = t; break; } }
    const out = { msg_type: msg.msg_type, card: msg.card };
    return { payload: out, bytes: tamanho(out), opts: msg._opts || tent[2] };
  }
  return { agregar, montarCartao, payloadCartao, postar, URL_OK, ymd, br };
});
