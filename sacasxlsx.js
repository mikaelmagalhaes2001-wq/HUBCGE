'use strict';
/* Planilha (ExcelJS) da Utilização de Sacas: as mesmas visões da tela, com cores. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(); else root.SACASXLSX = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const br = d => d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4);
  const argb = h => 'FF' + h.replace('#', '');
  const fill = h => ({ type: 'pattern', pattern: 'solid', fgColor: { argb: argb(h) } });
  const B = { style: 'thin', color: { argb: 'FFD5DCE5' } }, borda = { top: B, bottom: B, left: B, right: B };
  const TUR = { T1: '#2563EB', T2: '#E8930C', T3: '#7C4DFF' };

  function planilha(ExcelJS, R, info) {
    const wb = new ExcelJS.Workbook(); wb.creator = 'Painel CGE';
    const cel = (ws, r, c, v, o) => { o = o || {}; const x = ws.getCell(r, c); x.value = v; x.font = { name: 'Segoe UI', size: o.size || 10, bold: !!o.bold, color: { argb: argb(o.cor || '#1C2733') } }; x.alignment = { horizontal: o.h || 'center', vertical: 'middle', wrapText: !!o.wrap }; if (o.fill) x.fill = fill(o.fill); if (o.linha !== false) x.border = borda; if (o.nf) x.numFmt = o.nf; return x; };
    const pct = (ws, r, c, v) => { const o = { nf: '0.0%' }; if (v !== null && v !== undefined) { o.fill = v >= R.meta ? '#DCF1E3' : v >= R.meta - 0.05 ? '#FCEBCB' : '#F8D3D9'; o.bold = true; } return cel(ws, r, c, v === null || v === undefined ? '' : v, o); };
    const aba = (nome, larg, titulo, cor) => {
      const ws = wb.addWorksheet(nome, { views: [{ showGridLines: false }], properties: { tabColor: { argb: argb(cor || '#C8102E') } }, pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 } });
      larg.forEach((w, i) => { ws.getColumn(i + 1).width = w; });
      ws.mergeCells(1, 1, 1, larg.length); cel(ws, 1, 1, titulo, { size: 15, bold: true, cor: '#FFFFFF', fill: '#1E2A38', linha: false, h: 'left' }); ws.getRow(1).height = 28;
      ws.mergeCells(2, 1, 2, larg.length); cel(ws, 2, 1, `Período ${br(R.ini)} a ${br(R.fim)} · turno ${R.turno} · meta ${Math.round(R.meta * 100)}% · lido em ${info.quando.toLocaleString('pt-BR')}${info.falhas.length ? ' · LEITURA INCOMPLETA: ' + info.falhas.join('; ') : ''}`, { cor: '#5F6E7C', linha: false, h: 'left', wrap: true }); ws.getRow(2).height = info.falhas.length ? 44 : 18;
      return ws;
    };
    const cab = (ws, r, hs, c0) => { hs.forEach((h, i) => cel(ws, r, (c0 || 1) + i, h, { bold: true, cor: '#FFFFFF', fill: '#1E2A38', wrap: true })); ws.getRow(r).height = 28; };
    const sec = (ws, r, t, n) => { ws.mergeCells(r, 1, r, n); cel(ws, r, 1, t, { bold: true, size: 11, cor: '#FFFFFF', fill: '#C8102E', h: 'left' }); ws.getRow(r).height = 20; };

    // Resumo
    let ws = aba('Resumo', [44, 18, 18, 18, 18], 'UTILIZAÇÃO DE SACAS · CHIP NAS UNIDADES OBRIGATÓRIAS');
    let r = 4; sec(ws, r++, 'INDICADORES DO PERÍODO', 5);
    const par = (rot, v, f) => { cel(ws, r, 1, rot, { h: 'left', fill: '#F4F6F9' }); f === 'p' ? pct(ws, r, 2, v) : cel(ws, r, 2, v, { bold: true, nf: typeof v === 'number' ? '#,##0' : undefined }); r++; };
    par('% de chip', R.total.pct, 'p'); par('Sacas obrigatórias', R.total.ob); par('Com chip', R.total.ch); par('Em ráfia', R.total.rafia); par('Dias dentro da meta', R.diasNaMeta + ' de ' + R.diasComDado);
    par('Melhor dia', R.melhor ? br(R.melhor.dia) + ' · ' + (R.melhor.pct * 100).toFixed(1).replace('.', ',') + '%' : ''); par('Pior dia', R.pior ? br(R.pior.dia) + ' · ' + (R.pior.pct * 100).toFixed(1).replace('.', ',') + '%' : '');
    par('Maior ofensor', R.ofensor ? R.ofensor.dest + ' · ' + (R.ofensor.pct * 100).toFixed(1).replace('.', ',') + '%' : ''); par('Horas abaixo da meta', R.horasAbaixo + ' de ' + R.horasComDado); par('Ráfias que são sacas pequenas (até 8 itens)', R.pequenasPct === null ? '' : Math.round(R.pequenasPct * 100) + '%');
    r++; sec(ws, r++, 'SACAS CONSTRUÍDAS (todos os destinos)', 5); par('Total de sacas', R.volume.sacas); par('Ecológicas', R.volume.eco); par('Não ecológicas', R.volume.sacas - R.volume.eco); par('Itens ensacados', R.volume.itens);
    r++; sec(ws, r++, 'TURNO A TURNO', 5); cab(ws, r++, ['Turno', '% chip', 'Obrigatórias', 'Com chip', 'Em ráfia']);
    ['T1', 'T2', 'T3'].forEach(t => { cel(ws, r, 1, t, { bold: true, cor: '#FFFFFF', fill: TUR[t] }); pct(ws, r, 2, R.turnos[t].pct); [R.turnos[t].ob, R.turnos[t].ch, R.turnos[t].rafia].forEach((v, i) => cel(ws, r, 3 + i, v, { nf: '#,##0' })); r++; });
    r++; sec(ws, r++, 'COMO É CALCULADO', 5);
    ['Obrigatória: destino de desembalagem está na lista de unidades obrigatórias (comunicado de sacas vermelhas com chip).', 'Com chip: o campo "Chip No." vem preenchido. Sem chip = ráfia.', 'Turno pela hora do ensacamento: T1 06–14, T2 14–22, T3 22–06. O dia é a data do ensacamento.', 'Diferenças para a planilha antiga: nela, o quadro de 31 dias soma dias além da data final, saca sem destino conta como obrigatória e dois nomes estavam sem "DC".'].forEach(t => { ws.mergeCells(r, 1, r, 5); cel(ws, r, 1, t, { h: 'left', wrap: true }); ws.getRow(r).height = 30; r++; });

    // Dia a dia
    ws = aba('Dia a dia', [14, 11, 11, 12, 11, 11, 11, 14, 11, 16], 'DIA A DIA'); cab(ws, 4, ['Dia', '% chip', '% ráfia', 'Status', 'T1', 'T2', 'T3', 'Obrigatórias', 'Em ráfia', 'Sacas construídas']);
    R.dias.forEach((d, i) => { const l = 5 + i; cel(ws, l, 1, br(d.dia), { bold: true }); pct(ws, l, 2, d.pct); cel(ws, l, 3, d.pct === null ? '' : 1 - d.pct, { nf: '0.0%' }); cel(ws, l, 4, d.pct === null ? 'sem sacas' : d.pct >= R.meta ? '✔ meta' : '✖ abaixo', { bold: true, cor: d.pct === null ? '#5F6E7C' : d.pct >= R.meta ? '#15803D' : '#C8102E' }); ['T1', 'T2', 'T3'].forEach((t, j) => pct(ws, l, 5 + j, d.turnos[t].pct)); [d.ob, d.rafia, d.sacas].forEach((v, j) => cel(ws, l, 8 + j, v, { nf: '#,##0' })); });
    // Hora a hora no período e no dia
    ws = aba('Hora a hora', [10, 9, 11, 14, 11, 3, 10, 9, 11, 14, 11], 'HORA A HORA · PERÍODO  ×  DIA ' + br(R.doDia.dia));
    cab(ws, 4, ['Hora', 'Turno', '% chip', 'Obrigatórias', 'Em ráfia']); cab(ws, 4, ['Hora', 'Turno', '% chip', 'Obrigatórias', 'Em ráfia'], 7);
    for (let h = 0; h < 24; h++) [[R.horas, 1], [R.doDia.horas, 7]].forEach(([src, c0]) => { const x = src[h], l = 5 + h; cel(ws, l, c0, h + 'h', { bold: true }); cel(ws, l, c0 + 1, x.turno, { bold: true, cor: '#FFFFFF', fill: TUR[x.turno] }); pct(ws, l, c0 + 2, x.pct); cel(ws, l, c0 + 3, x.ob, { nf: '#,##0' }); cel(ws, l, c0 + 4, x.rafia, { nf: '#,##0' }); });
    // Mapa dia x hora
    ws = aba('Mapa dia x hora', [12].concat(Array(24).fill(6), [10]), 'MAPA DIA × HORA · % de chip'); cab(ws, 4, ['Dia'].concat(Array.from({ length: 24 }, (_, h) => h + 'h'), ['Dia']));
    R.dias.forEach((d, i) => { const l = 5 + i; cel(ws, l, 1, br(d.dia), { bold: true }); d.horas.forEach((h, j) => { const x = pct(ws, l, 2 + j, h.pct); x.numFmt = '0%'; x.font = { name: 'Segoe UI', size: 9 }; }); pct(ws, l, 26, d.pct); });
    // Ofensores
    ws = aba('Ofensores', [6, 22, 11, 11, 11, 3, 6, 22, 11, 11, 11], 'MAIORES OFENSORES · menor % de chip primeiro');
    const rank = (t, lista, l0, c0) => { ws.mergeCells(l0, c0, l0, c0 + 4); cel(ws, l0, c0, t, { bold: true, cor: '#FFFFFF', fill: TUR[t.slice(0, 2)] || '#C8102E' }); cab(ws, l0 + 1, ['#', 'Destino', '% chip', 'Em ráfia', 'Obrigatórias'], c0); lista.forEach((o, i) => { const l = l0 + 2 + i; cel(ws, l, c0, i + 1); cel(ws, l, c0 + 1, o.dest, { h: 'left', bold: true }); pct(ws, l, c0 + 2, o.pct); cel(ws, l, c0 + 3, o.rafia); cel(ws, l, c0 + 4, o.ob); }); };
    rank('Período', R.ofensores, 4, 1); rank('Dia ' + br(R.doDia.dia), R.doDia.destinos, 4, 7); rank('T1 · 06h às 14h', R.ofensoresTurno.T1, 17, 1); rank('T2 · 14h às 22h', R.ofensoresTurno.T2, 17, 7); rank('T3 · 22h às 06h', R.ofensoresTurno.T3, 30, 1);
    // Ráfias do período
    ws = aba('Ráfias', [12, 8, 8, 24, 10, 12, 18], 'RÁFIAS (sacas obrigatórias sem chip) NO PERÍODO'); cab(ws, 4, ['Dia', 'Hora', 'Turno', 'Destino', 'Itens', 'Tamanho', 'Saca']);
    info.linhas.filter(l => l.obrig && !l.chip && l.dia >= R.ini && l.dia <= R.fim && (R.turno === 'Todos' || l.turno === R.turno)).sort((a, b) => (a.dia + a.hm).localeCompare(b.dia + b.hm)).forEach((x, i) => { const row = ws.getRow(5 + i); [br(x.dia), x.hm, x.turno, x.dest, x.itens, x.itens <= 8 ? 'pequena' : 'maior', x.saca].forEach((v, j) => { const k = row.getCell(j + 1); k.value = v; k.font = { name: 'Segoe UI', size: 9 }; k.border = borda; }); });
    ws.autoFilter = 'A4:G4'; ws.views = [{ state: 'frozen', ySplit: 4, showGridLines: false }];
    return wb;
  }
  return { planilha };
});
