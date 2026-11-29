'use strict';
/* CGE SORTER DATA (contas). Mesmas definições da planilha "CGE SORTER DATA":
   TOTAL = triado, APROVEITADO = válidos, LINHA 1/2 = linhas do sorter; canais com erro = linhas do Trace com Chute block;
   rotas sem cadastro = 996:No sortPlan + 995:No sortCode; SEG = Code2 quando Code1 é MG/MG1, senão Code1.
   Só contas: quem lê o servidor é sorterdata.js. */
(function (root) {
  const num = (v) => Number(v) || 0;
  const p2 = (n) => String(n).padStart(2, '0');
  const somaDia = (d, n) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  const turnoDaHora = (h) => (h >= 6 && h < 14 ? 'T1' : h >= 14 && h < 22 ? 'T2' : 'T3');
  const inicioDa = (s) => /^(\d{4})-(\d{1,2})-(\d{1,2}) (\d{1,2}):/.exec(String(s || ''));

  /** relatório por hora (group=60) → 24 posições; null = hora que o servidor não devolveu */
  function horasDe(linhas, dia) {
    const h = Array(24).fill(null);
    for (const r of linhas || []) {
      const m = inicioDa(r.timearea); if (!m || `${m[1]}-${p2(+m[2])}-${p2(+m[3])}` !== dia) continue;
      h[+m[4]] = [num(r.sorter_sorttotal), num(r.sorter_validtotal), num(r.ps01_sorttotal), num(r.ps02_sorttotal), num(r.sorter_abnormaltotal)];
    }
    return h;
  }
  /** relatório do dia inteiro (group=0) */
  function diaDe(r) {
    if (!r) return null;
    return { total: num(r.sorter_sorttotal), validos: num(r.sorter_validtotal), rejeitos: num(r.sorter_abnormaltotal), block: num(r.sorter_chuteblocktotal), semplano: num(r.sorter_noplantotal), semInfo: num(r.sorter_noinfototal), intercept: num(r.intercept), noread: num(r.noread), multi: num(r.multi), outros: num(r.sorter_otherreasontotal), linha1: num(r.ps01_sorttotal), linha2: num(r.ps02_sorttotal) };
  }
  /** pico de cada indução: a maior hora do dia (relatório por indução, de hora em hora) */
  function picosDe(linhas, dia) {
    const m = new Map();
    for (const r of linhas || []) {
      const x = inicioDa(r.timearea); if (!x || `${x[1]}-${p2(+x[2])}-${p2(+x[3])}` !== dia) continue;
      for (let i = 1; i <= 12; i++) {
        const n = num(r['total_' + i]); let g = m.get(i);
        if (!g) m.set(i, (g = { inducao: i, pico: 0, hora: null, total: 0, horas: 0, v: Array(24).fill(0) }));
        g.total += n; g.v[+x[4]] = n; if (n) g.horas++; if (n > g.pico) { g.pico = n; g.hora = +x[4]; }
      }
    }
    return [...m.values()].filter((g) => g.total).sort((a, b) => a.inducao - b.inducao);
  }

  /** hora fechada = acabou há pelo menos FOLGA_MIN minutos quando o sorter foi lido (o Chute block aparece alguns minutos depois) */
  const FOLGA_MIN = 5;
  function fechadas(dia, lidoEm) {
    const l = []; if (!lidoEm) return l;
    for (let h = 0; h < 24; h++) {
      const fim = h < 23 ? `${dia} ${p2(h + 1)}:${p2(FOLGA_MIN)}` : `${somaDia(dia, 1)} 00:${p2(FOLGA_MIN)}`;
      if (lidoEm >= fim) l.push(h);
    }
    return l;
  }
  /** horas escolhidas agrupadas em trechos seguidos: [[de, até]] */
  function blocos(horas) {
    const l = []; for (const h of [...horas].sort((a, b) => a - b)) { const u = l[l.length - 1]; if (u && h === u[1] + 1) u[1] = h; else l.push([h, h]); }
    return l;
  }
  const rotuloHoras = (horas) => blocos(horas).map(([a, b]) => `${p2(a)}:00 às ${p2(b)}:59`).join(' e ');
  function somaResumos(lista) {
    const r = {}; for (const x of lista) for (const k in x) r[k] = (r[k] || 0) + x[k];
    return lista.length ? r : null;
  }
  /** pico de cada indução só nas horas escolhidas */
  function picosNo(picos, horas) {
    const set = new Set(horas);
    return (picos || []).map((p) => {
      const g = { inducao: p.inducao, pico: 0, hora: null, total: 0, horas: 0 };
      (p.v || []).forEach((n, h) => { if (!set.has(h)) return; g.total += n; if (n) g.horas++; if (n > g.pico) { g.pico = n; g.hora = h; } });
      return g;
    }).filter((g) => g.total);
  }
  /** o dia visto só pelas horas escolhidas; resumo = relatório do sorter para esses trechos (sem ele, valem as horas) */
  function recorte(d, horas, resumo) {
    const set = new Set(horas);
    return { horas: d.horas.map((x, h) => (set.has(h) ? x : null)), resumo: resumo || null, picos: picosNo(d.picos, horas), lidoEm: d.lidoEm };
  }
  const linhasNas = (linhas, horas) => { const set = new Set(horas); return linhas.filter((l) => l[C.alim] && set.has(Number(l[C.alim].slice(11, 13)))); };

  /** linha do Trace guardada em forma compacta:
      [id, pedido, indução, saída, lista de saídas, alimentação, descarga, bandeja, peso, exceção, pacote, código1, código2, código3] */
  function compactar(r) {
    const c = String(r.sortcode || '').split(',').map((s) => s.trim());
    return [String(r.id || ''), String(r.waybillno || ''), String(r.inductionno || ''), String(r.dischargechute || ''), String(r.chutelist || ''), String(r.gongtime || ''), String(r.dischargetime || ''), String(r.trayno || ''), String(r.weight || ''), String(r.exception || ''), String(r.containerno || ''), c[0] || '', c[1] || '', c.slice(2).filter(Boolean).join(',')];
  }
  const C = { id: 0, pedido: 1, inducao: 2, saida: 3, lista: 4, alim: 5, desc: 6, bandeja: 7, peso: 8, exc: 9, pacote: 10, c1: 11, c2: 12, c3: 13 };
  const ehBlock = (l) => /chute\s*block/i.test(l[C.exc]);
  const ehSemPlano = (l) => /^\s*99[56]\s*:/.test(l[C.exc]);
  const mg = (c) => /^MG1?$/i.test(c);
  const seg = (l) => (mg(l[C.c1]) ? l[C.c2] : l[C.c1]) || 'Sem Informação';
  const segPlano = (l) => (!l[C.c1] || !l[C.c2] ? 'Sem Informação' : seg(l));

  /** [chave, quantidade] do maior para o menor */
  function contar(linhas, chave) {
    const m = new Map(); for (const l of linhas) { const k = chave(l); m.set(k, (m.get(k) || 0) + 1); }
    return [...m].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]), 'pt-BR', { numeric: true }));
  }
  /** Pareto: [chave, quantidade, % , % acumulado] */
  function pareto(pares) {
    const total = pares.reduce((s, x) => s + x[1], 0); let ac = 0;
    return pares.map(([k, n]) => { ac += n; return [k, n, total ? n / total : 0, total ? ac / total : 0]; });
  }
  function rejeitos(linhas) {
    const block = linhas.filter(ehBlock), plano = linhas.filter(ehSemPlano);
    return { total: linhas.length, block, plano, rotas: contar(block, seg), saidas: contar(block, (l) => l[C.lista] || 'sem saída'), inducoes: contar(block, (l) => l[C.inducao] || '?'),
      semCadastro: contar(plano, segPlano), tipos: contar(linhas, (l) => l[C.exc] || 'sem descrição'), horasBlock: porHora(block), horasPlano: porHora(plano) };
  }
  function porHora(linhas) { const h = Array(24).fill(0); for (const l of linhas) { const n = Number(l[C.alim].slice(11, 13)); if (n >= 0 && n < 24 && l[C.alim]) h[n]++; } return h; }

  function somarHoras(horas, quais) {
    const r = { total: 0, aprov: 0, l1: 0, l2: 0, rej: 0, comVolume: 0 };
    horas.forEach((x, h) => { if (!x || (quais && !quais(h))) return; r.total += x[0]; r.aprov += x[1]; r.l1 += x[2]; r.l2 += x[3]; r.rej += x[4]; if (x[0]) r.comVolume++; });
    r.pct = r.total ? r.aprov / r.total : null; r.media = r.comVolume ? r.total / r.comVolume : null;
    return r;
  }
  /** indicadores de um dia guardado {horas, resumo, picos} */
  function indicadores(d) {
    const horas = (d && d.horas) || Array(24).fill(null), h = somarHoras(horas), r = (d && d.resumo) || null;
    const total = r ? r.total : h.total, aprov = r ? r.validos : h.aprov, rej = r ? r.rejeitos : h.rej;
    let melhor = null, pior = null, pico = null;
    horas.forEach((x, i) => {
      if (!x || !x[0]) return;
      if (!pico || x[0] > pico.v) pico = { h: i, v: x[0] };
      // melhor e pior aproveitamento só contam horas com volume de verdade (1% do dia), para uma hora quase parada não mandar no número
      if (x[0] >= h.total * 0.01) { const p = x[1] / x[0]; if (!melhor || p > melhor.v) melhor = { h: i, v: p }; if (!pior || p < pior.v) pior = { h: i, v: p }; }
    });
    return { total, aprov, rej, pct: total ? aprov / total : null, pctRej: total ? rej / total : null, linha1: r ? r.linha1 : h.l1, linha2: r ? r.linha2 : h.l2,
      comVolume: h.comVolume, media: h.media, pico, melhor, pior, somaHoras: h.total, difHoras: r ? h.total - r.total : 0,
      turnos: ['T1', 'T2', 'T3'].map((t) => Object.assign({ t }, somarHoras(horas, (i) => turnoDaHora(i) === t))) };
  }

  const API = { C, fechadas, blocos, rotuloHoras, somaResumos, picosNo, recorte, linhasNas, p2, somaDia, turnoDaHora, horasDe, diaDe, picosDe, compactar, ehBlock, ehSemPlano, seg, segPlano, contar, pareto, rejeitos, porHora, somarHoras, indicadores };
  if (typeof module === 'object' && module.exports) module.exports = API;
  root.SDCORE = API;
})(typeof window !== 'undefined' ? window : globalThis);
