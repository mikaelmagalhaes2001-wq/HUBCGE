/* excore.js — módulo Extravios: planilha detalhada (aba Extravio + Taxa diária + Resumo com
 * tabelas por fórmula e gráficos). Os gráficos são inseridos depois por ExpDet.addCharts (JSZip).
 * Roda no navegador e no Node (testes). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./expcore.js'));
  else root.ExtCore = factory(root.ExpCore);
})(typeof self !== 'undefined' ? self : this, function (X) {
  'use strict';

  var INK = 'FF1E2A38', RED = 'FFC8102E', GREY = 'FFF4F6F9';
  var LET = function (i) { var s = ''; i++; while (i > 0) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  var T = function (v) { return v === undefined || v === null || v === '' ? null : v; };
  var num = function (v) { if (v === undefined || v === null || v === '') return null; var n = Number(v); return isFinite(n) ? n : v; };

  // [cabeçalho, função de leitura, largura, tipo]
  var COLS = [
    ['Série', function (r, i) { return i + 1; }, 7, 'n'],
    ['Número da ordem', function (r) { return T(r.orderNo); }, 19, 't'],
    ['Número da Remessa', function (r) { var b = String(r.waybillNo || ''); return /^\d{1,15}$/.test(b) ? Number(b) : T(b); }, 18, 'r'],
    ['Fonte', function (r) { return T(r.orderTypeStr); }, 28, 't'],
    ['Tipo primário', function (r) { return T(r.firstTypeName); }, 34, 't'],
    ['Tipo secundário', function (r) { return T(r.secondTypeName); }, 34, 't'],
    ['Valor extraviado', function (r) { return num(r.missingAmount); }, 12, 'v'],
    ['Data de criação da ordem', function (r) { return X.parseTime(r.orderCreateTime); }, 19, 'd'],
    ['Data de fechamento', function (r) { return X.parseTime(r.orderFinishTime); }, 19, 'd'],
    ['Unidade que criou', function (r) { return T(r.createNetworkName); }, 16, 't'],
    ['Base responsável', function (r) { return T(r.responsibilityNetworkName); }, 14, 't'],
    ['Regional responsável', function (r) { return T(r.responsibilityAgencyName); }, 11, 't'],
    ['Unidades responsáveis', function (r) { return num(r.responsibilityNetworkCount); }, 12, 'n'],
    ['Parcela de responsabilidade', function (r) { return num(r.responsibilityCount); }, 14, 'n'],
    ['Origem do Pedido', function (r) { return T(r.orderSourceName); }, 16, 't'],
    ['Tipo de produto', function (r) { return T(r.expressTypeName); }, 10, 't'],
    ['Coluna1', null, 10, 'f'], ['Turno2', null, 10, 'f'],
    ['Data de fechamento (dia)', null, 14, 'f'], ['Dias até fechar', null, 12, 'f'],
    ['Último mov. no CGE (quem)', function (r) { return T(r._ultQuem); }, 26, 't'], ['Último mov. no CGE (unidade)', function (r) { return T(r._ultUnidade); }, 22, 't'],
    ['Último mov. no CGE (operação)', function (r) { return T(r._ultTipo); }, 24, 't'], ['Último mov. no CGE (quando)', function (r) { return T(r._ultHora); }, 19, 't'],
    ['Último mov. no CGE (turno)', function (r) { return T(r._ultTurno); }, 14, 't'], ['Culpado (quem · onde · turno)', function (r) { return T(r._culpado); }, 40, 't'],
    ['Interno/Externo', function (r) { return T(r._classe); }, 24, 't'], ['Motivo da classificação', function (r) { return T(r._motivo); }, 60, 't'],
    ['Papel do culpado', function (r) { return T(r._papel); }, 34, 't'], ['Diagnóstico do rastreio', function (r) { return T(r._diag); }, 34, 't'], ['Conclusão do rastreio', function (r) { return T(r._concl); }, 70, 't']
  ];
  var IX = {}; COLS.forEach(function (c, i) { IX[c[0]] = LET(i); });
  var L = { rem: IX['Número da Remessa'], val: IX['Valor extraviado'], dec: IX['Data de criação da ordem'], par: IX['Parcela de responsabilidade'], fec: IX['Data de fechamento'], turno: IX['Turno2'], dia: IX['Data de fechamento (dia)'], dias: IX['Dias até fechar'] };

  function esc(v) { return String(v).replace(/[~*?]/g, '~$&').replace(/"/g, '""'); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function brDay(iso) { return iso.slice(8, 10) + '/' + iso.slice(5, 7); }

  /** Estatísticas puras (também usadas na tela). */
  function stats(tickets) {
    var n = tickets.length, valor = 0, dias = 0, nd = 0, pedidos = 0;
    var turno = { 'Turno 1': 0, 'Turno 2': 0, 'Turno 3': 0 }, sum = { 'Turno 1': 0, 'Turno 2': 0, 'Turno 3': 0 }, sumTot = 0;
    tickets.forEach(function (r) {
      valor += Number(r.missingAmount) || 0; pedidos += Number(r.responsibilityCount) || 0;
      var a = X.parseTime(r.orderCreateTime), f = X.parseTime(r.orderFinishTime);
      if (a && f) { dias += (f - a) / 86400000; nd++; }
      if (f) { var t = X.turnoOf(f), b = Number(r.waybillNo); turno[t]++; if (isFinite(b)) { sum[t] += b; sumTot += b; } }
    });
    var tn = {}; Object.keys(turno).forEach(function (t) { tn[t] = { qtd: turno[t], pctGestor: sumTot ? sum[t] / sumTot : 0, pctQtd: n ? turno[t] / n : 0 }; });
    return { n: n, pedidos: pedidos, valor: valor, medio: n ? valor / n : 0, prazo: nd ? dias / nd : 0, turno: tn };
  }
  function topN(tickets, fn, n) {
    var m = {}; tickets.forEach(function (r) { var k = fn(r); k = k == null || k === '' ? '(sem informação)' : String(k); if (!m[k]) m[k] = { n: 0, v: 0 }; m[k].n++; m[k].v += Number(r.missingAmount) || 0; });
    var a = Object.keys(m).map(function (k) { return { label: k, n: m[k].n, v: m[k].v }; }).sort(function (x, y) { return y.n - x.n || y.v - x.v || x.label.localeCompare(y.label, 'pt-BR'); });
    return n ? a.slice(0, n) : a;
  }

  function buildExtravio(ExcelJS, tickets, daily, opts) {
    opts = opts || {};
    tickets = tickets.slice().sort(function (a, b) { return String(a.orderFinishTime).localeCompare(String(b.orderFinishTime)) || String(a.orderNo).localeCompare(String(b.orderNo)); });
    daily = (daily || []).slice().sort(function (a, b) { return String(a.statisticsDate).localeCompare(String(b.statisticsDate)); });
    var n = tickets.length, last = Math.max(n + 1, 2);
    var wb = new ExcelJS.Workbook(); wb.creator = 'Painel CGE'; wb.calcProperties = { fullCalcOnLoad: true };
    var ds = wb.addWorksheet('Dash', { views: [{ showGridLines: false }], properties: { tabColor: { argb: 'FF2E7D5B' } }, pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 1 } });
    var rs = wb.addWorksheet('Resumo', { views: [{ showGridLines: false }], properties: { tabColor: { argb: RED } }, pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
    var av = wb.addWorksheet('Extravio', { views: [{ state: 'frozen', xSplit: 3, ySplit: 1 }] });
    var td = wb.addWorksheet('Taxa diária', { views: [{ state: 'frozen', ySplit: 1 }] });
    function rng(l) { return 'Extravio!$' + l + '$2:$' + l + '$' + last; }

    // ---------- Extravio ----------
    av.addRow(COLS.map(function (c) { return c[0]; }));
    var hr = av.getRow(1); hr.height = 32;
    COLS.forEach(function (c, i) {
      var cell = hr.getCell(i + 1);
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: c[3] === 'f' ? 'FF3A4A5C' : INK } };
      cell.alignment = { vertical: 'middle', wrapText: true }; av.getColumn(i + 1).width = c[2];
    });
    tickets.forEach(function (r, idx) {
      var row = idx + 2;
      var vals = COLS.map(function (c) { return c[1] ? c[1](r, idx) : null; });
      var x = av.addRow(vals);
      COLS.forEach(function (c, i) { if (c[3] === 'd') x.getCell(i + 1).numFmt = 'dd/mm/yyyy hh:mm:ss'; if (c[3] === 'v') x.getCell(i + 1).numFmt = '#,##0.00'; });
      var f = X.parseTime(r.orderFinishTime), d = X.parseTime(r.orderCreateTime);
      var sf = f ? X.serial(f) : null, sd = d ? X.serial(d) : null;
      var cE = x.getCell(IX['Coluna1']); cE.value = { formula: L.fec + row + '-INT(' + L.fec + row + ')', result: f ? sf - Math.floor(sf) : undefined }; cE.numFmt = 'hh:mm:ss';
      var e = IX['Coluna1'] + row;
      x.getCell(L.turno).value = { formula: 'IF(AND(' + e + '>=TIME(6,0,0),' + e + '<TIME(14,0,0)),"Turno 1",IF(AND(' + e + '>=TIME(14,0,0),' + e + '<TIME(22,0,0)),"Turno 2","Turno 3"))', result: f ? X.turnoOf(f) : undefined };
      var cD = x.getCell(L.dia); cD.value = { formula: 'INT(' + L.fec + row + ')', result: f ? Math.floor(sf) : undefined }; cD.numFmt = 'dd/mm/yyyy';
      var cP = x.getCell(L.dias); cP.value = { formula: 'ROUND(' + L.fec + row + '-' + L.dec + row + ',1)', result: f && d ? Math.round((sf - sd) * 10) / 10 : undefined }; cP.numFmt = '0.0';
    });
    av.autoFilter = { from: 'A1', to: LET(COLS.length - 1) + last };

    // ---------- Taxa diária (resumo do JMS por dia) ----------
    var th = ['Data', 'Qtd processada', 'Pedidos extraviados', 'Taxa por milhão', 'Valor (R$)', 'Fora do SLA', 'Unidade (CD/DC)', 'Extravio real', 'Rótulo'];
    td.addRow(th); td.getRow(1).height = 28;
    th.forEach(function (h, i) { var c = td.getRow(1).getCell(i + 1); c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: INK } }; c.alignment = { wrapText: true, vertical: 'middle' }; td.getColumn(i + 1).width = i === 0 ? 13 : 15; });
    var dl = daily.length, sQ = 0, sT = 0, sV = 0, sA = 0, sC = 0, sP = 0;
    daily.forEach(function (d, i) {
      var r = i + 2, q = Number(d.operationTotal) || 0, t = Number(d.missingTotal) || 0, v = Number(d.missingAmount) || 0;
      var arb = Number(d.exceedSlaMissTotal) || 0, cp = (Number(d.networkMissTotal) || 0) + (Number(d.centerMissTotal) || 0), pp = Number(d.realMissTotal) || 0;
      sQ += q; sT += t; sV += v; sA += arb; sC += cp; sP += pp;
      var dt = X.parseTime(d.statisticsDate + ' 00:00:00');
      var x = td.addRow([dt, q, t, null, v, arb, cp, pp, brDay(d.statisticsDate)]);
      x.getCell(1).numFmt = 'dd/mm/yyyy'; x.getCell(2).numFmt = '#,##0'; x.getCell(5).numFmt = '#,##0.00';
      x.getCell(4).value = { formula: 'IF(B' + r + '>0,C' + r + '/B' + r + '*1000000,0)', result: q ? t / q * 1e6 : 0 }; x.getCell(4).numFmt = '#,##0.00';
    });
    var tr = dl + 2;
    var tot = td.addRow(['Total', null, null, null, null, null, null, null, null]);
    [['B', 2, sQ], ['C', 3, sT], ['E', 5, sV], ['F', 6, sA], ['G', 7, sC], ['H', 8, sP]].forEach(function (a) {
      var c = tot.getCell(a[0]); c.value = { formula: dl ? 'SUM(' + a[0] + '2:' + a[0] + (tr - 1) + ')' : '0', result: a[2] }; c.font = { bold: true };
    });
    tot.getCell('D').value = { formula: 'IF(B' + tr + '>0,C' + tr + '/B' + tr + '*1000000,0)', result: sQ ? sT / sQ * 1e6 : 0 }; tot.getCell('D').font = { bold: true };
    tot.getCell('A').font = { bold: true }; tot.getCell('B').numFmt = '#,##0'; tot.getCell('D').numFmt = '#,##0.00'; tot.getCell('E').numFmt = '#,##0.00';
    for (var k = 1; k <= 8; k++) tot.getCell(tr, k).border = { top: { style: 'thin', color: { argb: 'FF9AA7B5' } } };
    var lastD = daily[dl - 1];
    td.getCell('A' + (tr + 2)).value = 'Taxa por milhão = pedidos extraviados ÷ qtd processada × 1.000.000 (igual ao relatório do JMS). Os pedidos extraviados são fracionados quando mais de uma unidade responde.';
    td.getCell('A' + (tr + 2)).font = { italic: true, size: 9, color: { argb: 'FF5F6E7C' } };

    // ---------- Resumo ----------
    var st = stats(tickets);
    rs.getColumn(1).width = 44; rs.getColumn(2).width = 10; rs.getColumn(3).width = 10; rs.getColumn(4).width = 13; rs.getColumn(5).width = 10; rs.getColumn(6).width = 3;
    for (var c = 7; c <= 18; c++) rs.getColumn(c).width = 10;
    var t1 = rs.getCell('A1'); t1.value = 'Extravios · análise detalhada'; t1.font = { bold: true, size: 16, color: { argb: INK } };
    rs.getCell('A2').value = 'Somente pedido principal  ·  Período (data de fechamento): ' + (opts.startISO ? X.toBR(opts.startISO) : '') + (opts.endISO && opts.endISO !== opts.startISO ? ' a ' + X.toBR(opts.endISO) : '') +
      (opts.baseNome ? '   ·   ' + opts.baseNome : '') + '   ·   gerado em ' + (opts.generatedAtText || '');
    rs.getCell('A2').font = { color: { argb: 'FF5F6E7C' }, size: 10 };
    function kpi(row, label, value, fmt) {
      var a = rs.getCell('A' + row), b = rs.getCell('B' + row);
      a.value = label; b.value = value; b.font = { bold: true }; if (fmt) b.numFmt = fmt;
      [a, b].forEach(function (x) { x.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: GREY } }; });
    }
    var rt = 'Taxa diária!';
    kpi(4, 'Ordens de extravio (detalhe)', { formula: 'COUNTA(' + rng(IX['Número da ordem']) + ')', result: n }, '#,##0');
    kpi(5, 'Valor extraviado (R$)', { formula: 'SUM(' + rng(L.val) + ')', result: st.valor }, '#,##0.00');
    kpi(6, 'Valor médio por ordem (R$)', { formula: 'IF(B4>0,B5/B4,0)', result: st.medio }, '#,##0.00');
    kpi(7, 'Quantidade processada no período', { formula: "'Taxa diária'!B" + tr, result: sQ }, '#,##0');
    kpi(8, 'Taxa de extravio (por milhão · meta ≤ 800)', { formula: "'Taxa diária'!D" + tr, result: sQ ? sT / sQ * 1e6 : 0 }, '#,##0.00');
    // meta de extravio (deck de indicadores): ≤ 800 ppm
    var ppmR = sQ ? sT / sQ * 1e6 : 0, GOK = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9F2E3' } }, BAD = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFDE2E2' } };
    rs.getCell('C8').value = 'Meta ≤ 800 por milhão'; rs.getCell('C8').font = { bold: true, size: 10, color: { argb: 'FF5F6E7C' } };
    rs.getCell('D8').value = { formula: 'IF(ISNUMBER(B8),IF(B8<=800,"dentro da meta","fora da meta"),"")', result: sQ ? (ppmR <= 800 ? 'dentro da meta' : 'fora da meta') : '' };
    rs.mergeCells('D8:E8'); rs.getCell('D8').font = { bold: true, size: 10 }; rs.getCell('D8').alignment = { horizontal: 'center' };
    rs.addConditionalFormatting({ ref: 'B8', rules: [
      { type: 'expression', formulae: ['AND(ISNUMBER(B8),B8<=800)'], style: { font: { bold: true, color: { argb: 'FF166534' } }, fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFD9F2E3' } } } },
      { type: 'expression', formulae: ['AND(ISNUMBER(B8),B8>800)'], style: { font: { bold: true, color: { argb: 'FFB91C1C' } }, fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFFDE2E2' } } } }] });
    rs.addConditionalFormatting({ ref: 'D8:E8', rules: [
      { type: 'expression', formulae: ['$D$8="dentro da meta"'], style: { font: { bold: true, color: { argb: 'FF166534' } }, fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFD9F2E3' } } } },
      { type: 'expression', formulae: ['$D$8="fora da meta"'], style: { font: { bold: true, color: { argb: 'FFB91C1C' } }, fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFFDE2E2' } } } }] });
    if (dl) td.addConditionalFormatting({ ref: 'D2:D' + tr, rules: [
      { type: 'expression', formulae: ['AND(ISNUMBER(D2),B2>0,D2>800)'], style: { font: { bold: true, color: { argb: 'FFB91C1C' } }, fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFFDE2E2' } } } },
      { type: 'expression', formulae: ['AND(ISNUMBER(D2),B2>0,D2<=800)'], style: { font: { color: { argb: 'FF166534' } } } }] });
    kpi(9, 'Prazo médio criação → fechamento (dias)', { formula: 'IFERROR(AVERAGE(' + rng(L.dias) + '),0)', result: Math.round(st.prazo * 10) / 10 }, '0.0');
    kpi(10, 'Pedidos extraviados (soma da parcela)', { formula: 'SUM(' + rng(L.par) + ')', result: st.pedidos }, '#,##0.00');
    kpi(11, 'Acumulado do mês no JMS · pedidos', lastD ? Number(lastD.monthMissingTotal) || 0 : null, '#,##0.00');
    kpi(12, 'Acumulado do mês no JMS · taxa por milhão', lastD ? Number(lastD.monthMissingPercentage) || 0 : null, '#,##0.00');

    var charts = [];
    var cat = brDayList(daily);
    if (dl) {
      charts.push({ type: dl > 1 ? 'line' : 'col', title: 'Taxa de extravio por dia (por milhão)', serie: 'Taxa', sheet: "'Taxa diária'", catRef: '$I$2:$I$' + (dl + 1), valRef: '$D$2:$D$' + (dl + 1),
        cats: cat, vals: daily.map(function (d) { var q = Number(d.operationTotal) || 0; return q ? Math.round((Number(d.missingTotal) || 0) / q * 1e8) / 100 : 0; }), from: { col: 6, row: 2 }, to: { col: 12, row: 17 } });
      charts.push({ type: 'col', title: 'Pedidos extraviados por dia', serie: 'Pedidos', sheet: "'Taxa diária'", catRef: '$I$2:$I$' + (dl + 1), valRef: '$C$2:$C$' + (dl + 1),
        cats: cat, vals: daily.map(function (d) { return Number(d.missingTotal) || 0; }), from: { col: 12, row: 2 }, to: { col: 18, row: 17 } });
    }

    var row = 19;
    function bloco(titulo, cab, itens, o) {
      o = o || {};
      var start = row;
      var heads = [cab, 'Qtd', o.gestor ? '% (gestor)' : '%', 'Valor (R$)'];
      if (o.gestor) heads.push('% por qtd');
      heads.forEach(function (v, i) {
        var c = rs.getCell(start, i + 1); c.value = i === 0 ? titulo : v; c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: INK } }; if (i) c.alignment = { horizontal: 'right' };
      });
      itens.forEach(function (it, i) {
        var r = start + 1 + i;
        rs.getCell(r, 1).value = it.label;
        var cr = function (l) { return o.contains ? '"*' + esc(l) + '*"' : '"' + esc(l) + '"'; };
        var cf = it.cf || (o.rangeCol ? (it.label === '(sem informação)' ? 'COUNTIFS(' + rng(o.rangeCol) + ',"")' : 'COUNTIFS(' + rng(o.rangeCol) + ',' + cr(it.label) + ')') : '0');
        var sf = it.sf || (o.rangeCol ? (it.label === '(sem informação)' ? 'SUMIFS(' + rng(L.val) + ',' + rng(o.rangeCol) + ',"")' : 'SUMIFS(' + rng(L.val) + ',' + rng(o.rangeCol) + ',' + cr(it.label) + ')') : '0');
        rs.getCell(r, 2).value = { formula: cf, result: it.n };
        rs.getCell(r, 4).value = { formula: sf, result: it.v }; rs.getCell(r, 4).numFmt = '#,##0.00';
        if (o.gestor) {
          rs.getCell(r, 3).value = { formula: 'IFERROR(SUMIFS(' + rng(L.rem) + ',' + rng(o.rangeCol) + ',"' + esc(it.label) + '")/SUM(' + rng(L.rem) + '),0)', result: it.pg };
          rs.getCell(r, 5).value = { formula: 'IF($B$4>0,B' + r + '/$B$4,0)', result: n ? it.n / n : 0 }; rs.getCell(r, 5).numFmt = '0.00%'; rs.getCell(r, 5).font = { color: { argb: 'FF5F6E7C' } };
        } else rs.getCell(r, 3).value = { formula: 'IF($B$4>0,B' + r + '/$B$4,0)', result: n ? it.n / n : 0 };
        rs.getCell(r, 3).numFmt = o.gestor ? '0.00%' : '0.0%';
        if (i % 2) for (var k = 1; k <= (o.gestor ? 5 : 4); k++) rs.getCell(r, k).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: GREY } };
      });
      var r1 = start + 1, r2 = start + itens.length, trw = r2 + 1;
      rs.getCell(trw, 1).value = 'Total'; rs.getCell(trw, 1).font = { bold: true };
      rs.getCell(trw, 2).value = { formula: 'SUM(B' + r1 + ':B' + r2 + ')', result: itens.reduce(function (s, x) { return s + x.n; }, 0) };
      rs.getCell(trw, 4).value = { formula: 'SUM(D' + r1 + ':D' + r2 + ')', result: itens.reduce(function (s, x) { return s + x.v; }, 0) }; rs.getCell(trw, 4).numFmt = '#,##0.00';
      for (var k2 = 1; k2 <= (o.gestor ? 5 : 4); k2++) { rs.getCell(trw, k2).border = { top: { style: 'thin', color: { argb: 'FF9AA7B5' } } }; rs.getCell(trw, k2).font = { bold: true }; }
      if (o.nota) { rs.getCell(trw + 1, 1).value = o.nota; rs.getCell(trw + 1, 1).font = { italic: true, size: 9, color: { argb: 'FF5F6E7C' } }; }
      var h = Math.max(itens.length + 4, 15);
      if (o.chart) charts.push({ type: o.chart, title: titulo, sheet: 'Resumo', catRef: '$A$' + r1 + ':$A$' + r2, valRef: '$B$' + r1 + ':$B$' + r2,
        cats: itens.map(function (x) { return x.label; }), vals: itens.map(function (x) { return x.n; }), from: { col: 6, row: start - 1 }, to: { col: 18, row: start - 1 + h } });
      row = start + h + 1;
    }
    function porCampo(titulo, cab, colName, fn, nmax, chart, contains) {
      var tp = topN(tickets, fn, nmax);
      bloco(titulo, cab, tp, { rangeCol: IX[colName], chart: chart, contains: contains });
    }
    // Turno (modelo do gestor): Qtd, % sobre a soma das remessas, % por qtd
    var tItens = ['Turno 1', 'Turno 2', 'Turno 3'].map(function (tn) {
      var q = tickets.filter(function (r) { var f = X.parseTime(r.orderFinishTime); return f && X.turnoOf(f) === tn; });
      return { label: tn, n: q.length, v: q.reduce(function (s, r) { return s + (Number(r.missingAmount) || 0); }, 0), pg: st.turno[tn].pctGestor };
    });
    bloco('Extravios por turno (fechamento)', 'Turno', tItens, { rangeCol: L.turno, gestor: true, chart: 'col', nota: '% (gestor) = participação na soma dos números das remessas, como na tabela dinâmica do gestor.' });
    porCampo('Tipo primário', 'Tipo primário', 'Tipo primário', function (r) { return String(r.firstTypeName || '').replace(/[一-鿿]+/g, '').trim(); }, 8, 'pie', true);
    porCampo('Tipo secundário', 'Tipo secundário', 'Tipo secundário', function (r) { return String(r.secondTypeName || '').replace(/[一-鿿]+/g, '').trim(); }, 8, 'bar', true);
    porCampo('Fonte da ordem', 'Fonte', 'Fonte', function (r) { return r.orderTypeStr; }, 6, 'pie');
    porCampo('Unidade que criou a ordem', 'Unidade', 'Unidade que criou', function (r) { return r.createNetworkName; }, 10, 'bar');
    porCampo('Origem do pedido', 'Origem do pedido', 'Origem do Pedido', function (r) { return r.orderSourceName; }, 8, 'pie');
    porCampo('Tipo de produto', 'Tipo', 'Tipo de produto', function (r) { return r.expressTypeName; }, 8, 'pie');
    porCampo('Base responsável', 'Base', 'Base responsável', function (r) { return r.responsibilityNetworkName; }, 6, 'bar');
    // Faixas de valor e de prazo (fórmulas com critérios numéricos)
    function faixas(titulo, cab, rangeCol, defs, valOf, chart) {
      var it = defs.map(function (d) {
        var cr = rng(rangeCol), cond = [];
        if (d.min != null) cond.push(cr + ',">' + d.min + '"'); if (d.max != null) cond.push(cr + ',"<=' + d.max + '"');
        var sel = tickets.filter(function (r) { var x = valOf(r); return x != null && (d.min == null || x > d.min) && (d.max == null || x <= d.max); });
        return { label: d.label, n: sel.length, v: sel.reduce(function (s, r) { return s + (Number(r.missingAmount) || 0); }, 0),
          cf: 'COUNTIFS(' + cond.join(',') + ')', sf: 'SUMIFS(' + rng(L.val) + ',' + cond.join(',') + ')' };
      });
      bloco(titulo, cab, it, { chart: chart });
    }
    faixas('Faixa de valor extraviado', 'Valor (R$)', L.val, [{ label: 'Até 10', min: -1, max: 10 }, { label: '10 a 50', min: 10, max: 50 }, { label: '50 a 100', min: 50, max: 100 },
      { label: '100 a 300', min: 100, max: 300 }, { label: 'Acima de 300', min: 300, max: null }], function (r) { var x = Number(r.missingAmount); return isFinite(x) ? x : null; }, 'col');
    faixas('Prazo da criação até o fechamento', 'Dias', L.dias, [{ label: 'Até 2 dias', min: -1, max: 2 }, { label: '2 a 5 dias', min: 2, max: 5 }, { label: '5 a 10 dias', min: 5, max: 10 },
      { label: 'Acima de 10 dias', min: 10, max: null }], function (r) { var a = X.parseTime(r.orderCreateTime), f = X.parseTime(r.orderFinishTime); return a && f ? Math.round((f - a) / 8640000) / 10 : null; }, 'col');

    // Top 10 maiores valores (lista)
    var top = tickets.slice().sort(function (a, b) { return (Number(b.missingAmount) || 0) - (Number(a.missingAmount) || 0); }).slice(0, 10);
    var sr = row;
    ['Maiores valores (top 10)', 'Remessa', 'Valor (R$)', 'Origem do pedido'].forEach(function (v, i) {
      var c = rs.getCell(sr, [1, 2, 4, 5][i]); c.value = v; c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    });
    for (var q = 1; q <= 5; q++) rs.getCell(sr, q).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: INK } };
    top.forEach(function (r, i) {
      var rr = sr + 1 + i;
      rs.getCell(rr, 1).value = (r.orderNo || '') + ' · ' + (r.secondTypeName ? String(r.secondTypeName).replace(/[一-鿿]+/g, '').trim() : '');
      rs.getCell(rr, 2).value = /^\d{1,15}$/.test(String(r.waybillNo)) ? Number(r.waybillNo) : String(r.waybillNo); rs.getCell(rr, 2).numFmt = '0';
      rs.getCell(rr, 4).value = Number(r.missingAmount) || 0; rs.getCell(rr, 4).numFmt = '#,##0.00';
      rs.getCell(rr, 5).value = r.orderSourceName || '';
    });
    rs.getCell(sr + top.length + 2, 1).value = 'Tabelas por fórmula sobre a aba Extravio: atualizam ao filtrar ou editar. Aba Taxa diária = resumo do JMS por dia.';
    rs.getCell(sr + top.length + 2, 1).font = { italic: true, size: 9, color: { argb: 'FF5F6E7C' } };

    // ---------- Dash (1ª aba): quantidade geral, valor, meta em ppm, por turno e top clientes. Tudo por fórmula sobre a aba Extravio ----------
    (function () {
      var BG = 'FFFFFFFF', CARD = 'FFF4F6F9', CARD2 = 'FFE6ECF3', LINE = 'FFD5DCE5', TXT = 'FF1C2733', MUTED = 'FF5F6E7C', DF = 'Segoe UI', META = 800;
      var TC = { 'Turno 1': 'FF2563EB', 'Turno 2': 'FFE8930C', 'Turno 3': 'FF7C4DFF' }, TURN = ['Turno 1', 'Turno 2', 'Turno 3'];
      var fl = function (a) { return { type: 'pattern', pattern: 'solid', fgColor: { argb: a } }; };
      [2, 30, 13, 13, 15, 13, 13, 13, 13, 13, 2].forEach(function (w, i) { ds.getColumn(i + 1).width = w; });
      var MAXR = 80;
      for (var r = 1; r <= MAXR; r++) for (var k = 1; k <= 11; k++) { var x = ds.getCell(r, k); x.fill = fl(BG); x.font = { name: DF, size: 10, color: { argb: TXT } }; }
      function put(ref, v, o) {
        o = o || {}; var c = ds.getCell(ref); if (v !== undefined) c.value = v;
        c.font = { name: DF, size: o.size || 10, bold: !!o.bold, italic: !!o.italic, color: { argb: o.color || TXT } };
        if (o.fill) c.fill = fl(o.fill);
        c.alignment = { horizontal: o.h || 'center', vertical: 'middle', wrapText: !!o.wrap, indent: o.indent || 0 };
        if (o.nf) c.numFmt = o.nf;
        if (o.line) c.border = { bottom: { style: 'thin', color: { argb: LINE } } };
        if (o.tile) { var e = { style: 'medium', color: { argb: BG } }; c.border = { top: e, left: e, bottom: e, right: e }; }
        return c;
      }
      function secao(row, texto) {
        ds.mergeCells('B' + row + ':J' + row); put('B' + row, texto, { size: 11, bold: true, fill: CARD2, h: 'left', indent: 1 });
        for (var q = 2; q <= 10; q++) { var cc = ds.getCell(row, q); cc.fill = fl(CARD2); cc.border = { bottom: { style: 'medium', color: { argb: RED } } }; }
      }
      function cab(row, heads) { // heads: [coluna, texto, mesclar até]
        heads.forEach(function (h, i) { if (h[2]) ds.mergeCells(h[0] + row + ':' + h[2] + row); put(h[0] + row, h[1], { size: 8.5, bold: true, color: MUTED, fill: CARD2, wrap: true, h: i === 0 ? 'left' : 'center', indent: i === 0 ? 1 : 0 });
          if (h[2]) for (var q = h[0].charCodeAt(0) + 1; q <= h[2].charCodeAt(0); q++) ds.getCell(String.fromCharCode(q) + row).fill = fl(CARD2); });
        ds.getRow(row).height = 22;
      }
      var bar = function (ref, max, n2, cor) { return { formula: 'IF(' + max + '>0,REPT("█",ROUND(' + ref + '/' + max + '*13,0)),"")', result: max > 0 ? new Array(Math.round(n2 / max * 13) + 1).join('█') : '', cor: cor }; };

      for (var q0 = 1; q0 <= 11; q0++) ds.getCell(1, q0).fill = fl(RED);
      ds.mergeCells('B2:J2'); put('B2', 'EXTRAVIOS · RECEBIMENTO CGE', { size: 20, bold: true, h: 'left' });
      ds.mergeCells('B3:J3'); put('B3', 'Somente pedido principal  ·  Período (fechamento): ' + (opts.startISO ? X.toBR(opts.startISO) : '') + (opts.endISO && opts.endISO !== opts.startISO ? ' a ' + X.toBR(opts.endISO) : '') + (opts.baseNome ? '  ·  ' + opts.baseNome : '') + '  ·  gerado em ' + (opts.generatedAtText || ''), { size: 10, color: MUTED, h: 'left' });
      ds.getRow(1).height = 6; ds.getRow(2).height = 36; ds.getRow(3).height = 16; ds.getRow(4).height = 8;

      // cartões
      var ppmV = sQ ? sT / sQ * 1e6 : 0, dif = Math.abs(ppmV - META).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      var cards = [
        ['B', 'C', 'QUANTIDADE GERAL · ORDENS DE EXTRAVIO', { formula: 'COUNTA(' + rng(IX['Número da ordem']) + ')', result: n }, '#,##0', TXT, { formula: 'SUM(' + rng(L.par) + ')', result: st.pedidos }, '#,##0.00" pedidos extraviados (parcela)"', 28],
        ['D', 'E', 'VALOR EXTRAVIADO', { formula: 'SUM(' + rng(L.val) + ')', result: st.valor }, '"R$ "#,##0.00', TXT, { formula: 'IF(B6>0,D6/B6,0)', result: st.medio }, '"R$ "#,##0.00" por ordem"', 22],
        ['F', 'G', 'EXTRAVIOS POR MILHÃO', { formula: "'Taxa diária'!D" + tr, result: ppmV }, '#,##0.00', 'FF0369A1', { formula: "'Taxa diária'!B" + tr, result: sQ }, '#,##0" processados"', 28],
        ['H', 'J', 'META DE EXTRAVIO ≤ 800 POR MILHÃO', { formula: 'IF(N(F6)<=800,"DENTRO DA META","FORA DA META")', result: ppmV <= META ? 'DENTRO DA META' : 'FORA DA META' }, '@', TXT,
          { formula: 'IF(N(F6)<=800,"folga de "&FIXED(800-N(F6),2)&" por milhão","excede em "&FIXED(N(F6)-800,2)&" por milhão")', result: ppmV <= META ? 'folga de ' + dif + ' por milhão' : 'excede em ' + dif + ' por milhão' }, null, 18]
      ];
      cards.forEach(function (cd) {
        var a = cd[0], b = cd[1];
        ['5', '6', '7'].forEach(function (rr) { ds.mergeCells(a + rr + ':' + b + rr); });
        put(a + '5', cd[2], { size: 8.5, bold: true, color: MUTED, fill: CARD, wrap: true });
        put(a + '6', cd[3], { size: cd[8], bold: true, color: cd[5], fill: CARD, nf: cd[4] });
        put(a + '7', cd[6], { size: 9, color: MUTED, fill: CARD, nf: cd[7] || undefined });
        for (var qq = a.charCodeAt(0); qq <= b.charCodeAt(0); qq++) ['5', '6', '7'].forEach(function (rr) { ds.getCell(String.fromCharCode(qq) + rr).fill = fl(CARD); });
      });
      ds.getRow(5).height = 24; ds.getRow(6).height = 40; ds.getRow(7).height = 18; ds.getRow(8).height = 10;

      // extravios e valor por turno
      secao(9, 'EXTRAVIOS E VALOR POR TURNO (fechamento)');
      cab(10, [['B', 'Turno'], ['C', 'Extravios'], ['D', '% extravios'], ['E', 'Valor (R$)'], ['F', '% valor'], ['G', 'Extravios (barra)', 'H'], ['I', 'Valor (barra)', 'J']]);
      var vT = TURN.map(function (t) { return tickets.filter(function (r2) { var f = X.parseTime(r2.orderFinishTime); return f && X.turnoOf(f) === t; }).reduce(function (s2, r2) { return s2 + (Number(r2.missingAmount) || 0); }, 0); });
      var maxN = Math.max.apply(null, TURN.map(function (t) { return st.turno[t].qtd; })), maxV = Math.max.apply(null, vT);
      TURN.forEach(function (t, i) {
        var r = 11 + i, q = '"' + t + '"', a = st.turno[t].qtd;
        put('B' + r, t, { size: 13, bold: true, color: 'FFFFFFFF', fill: TC[t], tile: true });
        put('C' + r, { formula: 'COUNTIFS(' + rng(L.turno) + ',' + q + ')', result: a }, { size: 13, bold: true, fill: CARD, nf: '#,##0', line: true });
        put('D' + r, { formula: 'IF($C$14>0,C' + r + '/$C$14,0)', result: n ? a / n : 0 }, { fill: CARD, nf: '0.0%', line: true });
        put('E' + r, { formula: 'SUMIFS(' + rng(L.val) + ',' + rng(L.turno) + ',' + q + ')', result: vT[i] }, { size: 12, bold: true, fill: CARD, nf: '#,##0.00', line: true });
        put('F' + r, { formula: 'IF($E$14>0,E' + r + '/$E$14,0)', result: st.valor ? vT[i] / st.valor : 0 }, { fill: CARD, nf: '0.0%', line: true });
        ds.mergeCells('G' + r + ':H' + r); ds.mergeCells('I' + r + ':J' + r);
        var b1 = bar('C' + r, 'MAX($C$11:$C$13)', a, TC[t]), b2 = bar('E' + r, 'MAX($E$11:$E$13)', vT[i], TC[t]);
        put('G' + r, { formula: b1.formula, result: maxN > 0 ? b1.result : '' }, { size: 9, color: TC[t], h: 'left', fill: CARD, line: true }); ds.getCell('H' + r).fill = fl(CARD);
        put('I' + r, { formula: b2.formula, result: maxV > 0 ? b2.result : '' }, { size: 9, color: TC[t], h: 'left', fill: CARD, line: true }); ds.getCell('J' + r).fill = fl(CARD);
        ds.getRow(r).height = 28;
      });
      put('B14', 'TOTAL', { size: 11, bold: true, color: MUTED, fill: CARD2 });
      put('C14', { formula: 'SUM(C11:C13)', result: n }, { size: 13, bold: true, fill: CARD2, nf: '#,##0' });
      put('D14', { formula: 'IF(C14>0,SUM(D11:D13),0)', result: n ? 1 : 0 }, { bold: true, fill: CARD2, nf: '0.0%' });
      put('E14', { formula: 'SUM(E11:E13)', result: st.valor }, { size: 12, bold: true, fill: CARD2, nf: '#,##0.00' });
      put('F14', { formula: 'IF(E14>0,SUM(F11:F13),0)', result: st.valor ? 1 : 0 }, { bold: true, fill: CARD2, nf: '0.0%' });
      ds.mergeCells('G14:J14'); ['G', 'H', 'I', 'J'].forEach(function (c2) { ds.getCell(c2 + '14').fill = fl(CARD2); });
      ds.getRow(14).height = 26; ds.getRow(15).height = 10;

      // top clientes (origem do pedido)
      secao(16, 'TOP CLIENTES · ORIGEM DO PEDIDO (top 10)');
      cab(17, [['B', 'Cliente'], ['C', 'Extravios'], ['D', '% extravios'], ['E', 'Valor (R$)'], ['F', '% valor'], ['G', 'Extravios (barra)', 'J']]);
      var todos = topN(tickets, function (r2) { return r2.orderSourceName; }, 0), top = todos.slice(0, 10), cr = IX['Origem do Pedido'], r0 = 18, mx = top.length ? top[0].n : 0;
      top.forEach(function (it, i) {
        var r = r0 + i, crit = it.label === '(sem informação)' ? '""' : '"' + esc(it.label) + '"', bg = i % 2 ? CARD2 : CARD;
        put('B' + r, it.label, { size: 10, bold: true, fill: bg, h: 'left', indent: 1, line: true });
        put('C' + r, { formula: 'COUNTIFS(' + rng(cr) + ',' + crit + ')', result: it.n }, { size: 11, bold: true, fill: bg, nf: '#,##0', line: true });
        put('D' + r, { formula: 'IF($C$14>0,C' + r + '/$C$14,0)', result: n ? it.n / n : 0 }, { fill: bg, nf: '0.0%', line: true });
        put('E' + r, { formula: 'SUMIFS(' + rng(L.val) + ',' + rng(cr) + ',' + crit + ')', result: it.v }, { fill: bg, nf: '#,##0.00', line: true });
        put('F' + r, { formula: 'IF($E$14>0,E' + r + '/$E$14,0)', result: st.valor ? it.v / st.valor : 0 }, { fill: bg, nf: '0.0%', line: true });
        ds.mergeCells('G' + r + ':J' + r);
        put('G' + r, { formula: 'IF(MAX($C$' + r0 + ':$C$' + (r0 + top.length - 1) + ')>0,REPT("█",ROUND(C' + r + '/MAX($C$' + r0 + ':$C$' + (r0 + top.length - 1) + ')*30,0)),"")', result: mx ? new Array(Math.round(it.n / mx * 30) + 1).join('█') : '' }, { size: 9, color: 'FFC8102E', h: 'left', fill: bg, line: true });
        for (var kk = 8; kk <= 10; kk++) ds.getCell(r, kk).fill = fl(bg);
        ds.getRow(r).height = 22;
      });
      var last = r0 + top.length - 1, fim = last;
      if (todos.length > top.length) {
        var ro = last + 1, oN = todos.slice(10).reduce(function (a, x) { return a + x.n; }, 0), oV = todos.slice(10).reduce(function (a, x) { return a + x.v; }, 0);
        put('B' + ro, 'Demais (' + (todos.length - top.length) + ')', { bold: true, fill: CARD, h: 'left', indent: 1, line: true });
        put('C' + ro, { formula: '$C$14-SUM(C' + r0 + ':C' + last + ')', result: oN }, { size: 11, bold: true, fill: CARD, nf: '#,##0', line: true });
        put('D' + ro, { formula: 'IF($C$14>0,C' + ro + '/$C$14,0)', result: n ? oN / n : 0 }, { fill: CARD, nf: '0.0%', line: true });
        put('E' + ro, { formula: '$E$14-SUM(E' + r0 + ':E' + last + ')', result: oV }, { fill: CARD, nf: '#,##0.00', line: true });
        put('F' + ro, { formula: 'IF($E$14>0,E' + ro + '/$E$14,0)', result: st.valor ? oV / st.valor : 0 }, { fill: CARD, nf: '0.0%', line: true });
        ds.mergeCells('G' + ro + ':J' + ro); for (var k3 = 7; k3 <= 10; k3++) ds.getCell(ro, k3).fill = fl(CARD);
        ds.getRow(ro).height = 22; fim = ro;
      }
      // culpados na origem: onde e em qual turno foi a última movimentação antes do extravio, e quem bipou
      var rc = fim + 2, temRast = tickets.some(function (r2) { return r2._ultQuem || r2._ultUnidade; });
      secao(rc, 'CULPADOS NA ORIGEM · ÚLTIMO A MOVIMENTAR O PACOTE NO CGE');
      cab(rc + 1, [['B', 'Turno da última mov. no CGE'], ['C', 'Extravios'], ['D', '% extravios'], ['E', 'Valor (R$)'], ['G', 'Operação no CGE (o quê)', 'H'], ['I', 'Extravios'], ['J', '% extravios']]);
      var cT = rng(IX['Último mov. no CGE (turno)']), cV = rng(L.val), cU = rng(IX['Último mov. no CGE (operação)']), cQ = rng(IX['Último mov. no CGE (quem)']), cC = rng(IX['Culpado (quem · onde · turno)']);
      var ultT = function (t) { return tickets.filter(function (r2) { return r2._ultTurno === t; }); };
      TURN.forEach(function (t, i) {
        var rr = rc + 2 + i, ls = ultT(t), vv = ls.reduce(function (a2, r2) { return a2 + (Number(r2.missingAmount) || 0); }, 0);
        put('B' + rr, t, { size: 11, bold: true, color: 'FFFFFFFF', fill: TC[t], tile: true });
        put('C' + rr, { formula: 'COUNTIFS(' + cT + ',"' + t + '")', result: ls.length }, { size: 11, bold: true, fill: CARD, nf: '#,##0', line: true });
        put('D' + rr, { formula: 'IF($C$14>0,C' + rr + '/$C$14,0)', result: n ? ls.length / n : 0 }, { fill: CARD, nf: '0.0%', line: true });
        put('E' + rr, { formula: 'SUMIFS(' + cV + ',' + cT + ',"' + t + '")', result: vv }, { fill: CARD, nf: '#,##0.00', line: true });
        ds.getRow(rr).height = 24;
      });
      var und = topN(tickets, function (r2) { return r2._ultTipo; }, 3);
      und.forEach(function (b1, i) {
        var rr = rc + 2 + i, bg2 = i % 2 ? CARD2 : CARD, cu = b1.label === '(sem informação)' ? '""' : '"' + esc(b1.label) + '"';
        ds.mergeCells('G' + rr + ':H' + rr);
        put('G' + rr, b1.label === '(sem informação)' ? '(sem rastreio)' : b1.label, { bold: true, fill: bg2, h: 'left', indent: 1, line: true });
        put('I' + rr, { formula: 'COUNTIFS(' + cU + ',' + cu + ')', result: b1.n }, { size: 11, bold: true, fill: bg2, nf: '#,##0', line: true });
        put('J' + rr, { formula: 'IF($C$14>0,I' + rr + '/$C$14,0)', result: n ? b1.n / n : 0 }, { fill: bg2, nf: '0.0%', line: true });
        ds.getCell('H' + rr).fill = fl(bg2);
      });
      var rq = rc + 6;
      cab(rq, [['B', 'Culpado (quem · onde · turno)'], ['C', 'Extravios'], ['D', '% extravios'], ['E', 'Valor (R$)'], ['G', 'Quem bipou por último', 'H'], ['I', 'Extravios'], ['J', '% extravios']]);
      var cul = topN(tickets, function (r2) { return r2._culpado; }, 8), qm = topN(tickets, function (r2) { return r2._ultQuem; }, 8);
      var nRow = Math.max(1, cul.length, qm.length);
      for (var ci = 0; ci < nRow; ci++) {
        var rr2 = rq + 1 + ci, bg3 = ci % 2 ? CARD2 : CARD, a1 = cul[ci], q1 = qm[ci];
        for (var kc = 2; kc <= 10; kc++) if (kc !== 6) ds.getCell(rr2, kc).fill = fl(bg3);
        ds.mergeCells('G' + rr2 + ':H' + rr2);
        if (a1) {
          var cq = a1.label === '(sem informação)' ? '""' : '"' + esc(a1.label) + '"';
          put('B' + rr2, a1.label === '(sem informação)' ? '(sem rastreio)' : a1.label, { size: 9, bold: true, fill: bg3, h: 'left', indent: 1, line: true });
          put('C' + rr2, { formula: 'COUNTIFS(' + cC + ',' + cq + ')', result: a1.n }, { size: 11, bold: true, fill: bg3, nf: '#,##0', line: true });
          put('D' + rr2, { formula: 'IF($C$14>0,C' + rr2 + '/$C$14,0)', result: n ? a1.n / n : 0 }, { fill: bg3, nf: '0.0%', line: true });
          put('E' + rr2, { formula: 'SUMIFS(' + cV + ',' + cC + ',' + cq + ')', result: a1.v }, { fill: bg3, nf: '#,##0.00', line: true });
        }
        if (q1) {
          var cq2 = q1.label === '(sem informação)' ? '""' : '"' + esc(q1.label) + '"';
          put('G' + rr2, q1.label === '(sem informação)' ? '(sem rastreio)' : q1.label, { bold: true, fill: bg3, h: 'left', indent: 1, line: true });
          put('I' + rr2, { formula: 'COUNTIFS(' + cQ + ',' + cq2 + ')', result: q1.n }, { size: 11, bold: true, fill: bg3, nf: '#,##0', line: true });
          put('J' + rr2, { formula: 'IF($C$14>0,I' + rr2 + '/$C$14,0)', result: n ? q1.n / n : 0 }, { fill: bg3, nf: '0.0%', line: true });
        }
        ds.getRow(rr2).height = 22;
      }
      fim = rq + nRow;
      if (!temRast) { ds.mergeCells('B' + (fim + 1) + ':J' + (fim + 1)); put('B' + (fim + 1), 'Sem rastreio da última movimentação neste arquivo (o JMS não devolveu os bipes das remessas).', { size: 9, italic: true, color: 'FFB45309', h: 'left' }); fim++; }
      // interno × externo
      var ri = fim + 2, cK = rng(IX['Interno/Externo']);
      secao(ri, 'INTERNO × EXTERNO · ONDE O PACOTE ESTAVA QUANDO SUMIU');
      cab(ri + 1, [['B', 'Classificação'], ['C', 'Extravios'], ['D', '% extravios'], ['E', 'Valor (R$)'], ['F', 'T1 (últ. mov.)'], ['G', 'T2 (últ. mov.)'], ['H', 'T3 (últ. mov.)'], ['I', 'Regra', 'J']]);
      var CLS = [['Interno', 'FF15803D', 'Teve bipe no CGE e não saiu'], ['Externo · antes do CGE', 'FFB45309', 'Nunca bipado no CGE'], ['Externo · depois do CGE', 'FFC8102E', 'Saiu do CGE em viagem'], ['Indefinido', 'FF5F6E7C', 'Sem histórico no JMS']];
      CLS.forEach(function (cl, i) {
        var rr = ri + 2 + i, bgc = i % 2 ? CARD2 : CARD, ls = tickets.filter(function (r2) { return r2._classe === cl[0]; }), vv = ls.reduce(function (a2, r2) { return a2 + (Number(r2.missingAmount) || 0); }, 0);
        put('B' + rr, cl[0], { size: 11, bold: true, color: 'FFFFFFFF', fill: cl[1], tile: true });
        put('C' + rr, { formula: 'COUNTIFS(' + cK + ',"' + cl[0] + '")', result: ls.length }, { size: 12, bold: true, fill: bgc, nf: '#,##0', line: true });
        put('D' + rr, { formula: 'IF($C$14>0,C' + rr + '/$C$14,0)', result: n ? ls.length / n : 0 }, { fill: bgc, nf: '0.0%', line: true });
        put('E' + rr, { formula: 'SUMIFS(' + rng(L.val) + ',' + cK + ',"' + cl[0] + '")', result: vv }, { fill: bgc, nf: '#,##0.00', line: true });
        TURN.forEach(function (t, j) { put(String.fromCharCode(70 + j) + rr, { formula: 'COUNTIFS(' + cK + ',"' + cl[0] + '",' + cT + ',"' + t + '")', result: ls.filter(function (r2) { return r2._ultTurno === t; }).length }, { fill: bgc, color: MUTED, nf: '#,##0', line: true }); });
        ds.mergeCells('I' + rr + ':J' + rr); put('I' + rr, cl[2], { size: 9, italic: true, color: MUTED, fill: bgc, h: 'left', indent: 1, line: true });
        ds.getRow(rr).height = 24;
      });
      fim = ri + 5;
      // interno por turno: em qual turno o pacote foi movimentado pela última vez no CGE e quem foi
      var rn = fim + 2, ints = tickets.filter(function (r2) { return r2._classe === 'Interno'; }), nI = ints.length, vI = ints.reduce(function (a2, r2) { return a2 + (Number(r2.missingAmount) || 0); }, 0);
      secao(rn, 'EXTRAVIO INTERNO POR TURNO · QUEM MOVIMENTOU POR ÚLTIMO NO CGE');
      cab(rn + 1, [['B', 'Turno da última mov. no CGE'], ['C', 'Internos'], ['D', '% dos internos'], ['E', 'Valor (R$)'], ['F', 'Operador com mais casos', 'H'], ['I', 'Casos', 'J']]);
      TURN.forEach(function (t, i) {
        var rr = rn + 2 + i, ls = ints.filter(function (r2) { return r2._ultTurno === t; }), vv = ls.reduce(function (a2, r2) { return a2 + (Number(r2.missingAmount) || 0); }, 0), tq = topN(ls, function (r2) { return r2._ultQuem; }, 1)[0];
        put('B' + rr, t, { size: 12, bold: true, color: 'FFFFFFFF', fill: TC[t], tile: true });
        put('C' + rr, { formula: 'COUNTIFS(' + cK + ',"Interno",' + cT + ',"' + t + '")', result: ls.length }, { size: 12, bold: true, fill: CARD, nf: '#,##0', line: true });
        put('D' + rr, { formula: 'IF($C$' + (rn + 5) + '>0,C' + rr + '/$C$' + (rn + 5) + ',0)', result: nI ? ls.length / nI : 0 }, { fill: CARD, nf: '0.0%', line: true });
        put('E' + rr, { formula: 'SUMIFS(' + rng(L.val) + ',' + cK + ',"Interno",' + cT + ',"' + t + '")', result: vv }, { fill: CARD, nf: '#,##0.00', line: true });
        ds.mergeCells('F' + rr + ':H' + rr); ds.mergeCells('I' + rr + ':J' + rr);
        put('F' + rr, tq && tq.label !== '(sem informação)' ? tq.label : '—', { bold: true, fill: CARD, h: 'left', indent: 1, line: true });
        put('I' + rr, tq && tq.label !== '(sem informação)' ? tq.n : '', { fill: CARD, nf: '#,##0', line: true });
        ds.getRow(rr).height = 24;
      });
      put('B' + (rn + 5), 'TOTAL INTERNO', { size: 10, bold: true, color: MUTED, fill: CARD2 });
      put('C' + (rn + 5), { formula: 'SUM(C' + (rn + 2) + ':C' + (rn + 4) + ')', result: ints.filter(function (r2) { return r2._ultTurno; }).length }, { size: 12, bold: true, fill: CARD2, nf: '#,##0' });
      put('D' + (rn + 5), { formula: 'IF(C' + (rn + 5) + '>0,SUM(D' + (rn + 2) + ':D' + (rn + 4) + '),0)', result: ints.some(function (r2) { return r2._ultTurno; }) ? 1 : 0 }, { bold: true, fill: CARD2, nf: '0.0%' });
      put('E' + (rn + 5), { formula: 'SUM(E' + (rn + 2) + ':E' + (rn + 4) + ')', result: ints.filter(function (r2) { return r2._ultTurno; }).reduce(function (a2, r2) { return a2 + (Number(r2.missingAmount) || 0); }, 0) }, { bold: true, fill: CARD2, nf: '#,##0.00' });
      ds.mergeCells('F' + (rn + 5) + ':J' + (rn + 5)); ['F', 'G', 'H', 'I', 'J'].forEach(function (c2) { ds.getCell(c2 + (rn + 5)).fill = fl(CARD2); });
      // matriz operador × turno (internos)
      var rm = rn + 7, ops = topN(ints, function (r2) { return r2._ultQuem; }, 6).filter(function (o2) { return o2.label !== '(sem informação)'; });
      cab(rm, [['B', 'Operador (internos)'], ['C', 'Total'], ['D', 'Turno 1'], ['E', 'Turno 2'], ['F', 'Turno 3'], ['G', 'Última movimentação mais recente', 'J']]);
      ops.forEach(function (o2, i) {
        var rr = rm + 1 + i, bgm = i % 2 ? CARD2 : CARD, cq3 = '"' + esc(o2.label) + '"', mine = ints.filter(function (r2) { return r2._ultQuem === o2.label; });
        put('B' + rr, o2.label, { bold: true, fill: bgm, h: 'left', indent: 1, line: true });
        put('C' + rr, { formula: 'COUNTIFS(' + cK + ',"Interno",' + rng(IX['Último mov. no CGE (quem)']) + ',' + cq3 + ')', result: mine.length }, { size: 11, bold: true, fill: bgm, nf: '#,##0', line: true });
        TURN.forEach(function (t, j) { put(String.fromCharCode(68 + j) + rr, { formula: 'COUNTIFS(' + cK + ',"Interno",' + rng(IX['Último mov. no CGE (quem)']) + ',' + cq3 + ',' + cT + ',"' + t + '")', result: mine.filter(function (r2) { return r2._ultTurno === t; }).length }, { fill: bgm, color: TC[t], bold: true, nf: '#,##0', line: true }); });
        var ult = mine.map(function (r2) { return r2._ultHora; }).sort().slice(-1)[0] || '';
        ds.mergeCells('G' + rr + ':J' + rr); put('G' + rr, ult, { size: 9, color: MUTED, fill: bgm, h: 'left', indent: 1, line: true });
        ds.getRow(rr).height = 22;
      });
      fim = rm + Math.max(1, ops.length);
      ds.mergeCells('B' + (fim + 2) + ':J' + (fim + 2));
      put('B' + (fim + 2), 'Tudo por fórmula sobre a aba Extravio (atualiza ao filtrar ou editar). Extravios por milhão = pedidos extraviados ÷ quantidade processada × 1.000.000 (relatório do JMS). Meta de extravio: ≤ 800 por milhão.', { size: 8.5, italic: true, color: MUTED, h: 'left' });

      var okF = { font: { bold: true, color: { argb: 'FF15803D' } } }, noF = { font: { bold: true, color: { argb: 'FFC8102E' } } };
      ds.addConditionalFormatting({ ref: 'F6', rules: [{ type: 'expression', formulae: ['AND(ISNUMBER(F6),F6<=800)'], style: okF }, { type: 'expression', formulae: ['AND(ISNUMBER(F6),F6>800)'], style: noF }] });
      ds.addConditionalFormatting({ ref: 'H6:H7', rules: [{ type: 'expression', formulae: ['N($F$6)<=800'], style: okF }, { type: 'expression', formulae: ['N($F$6)>800'], style: noF }] });
    })();

    return { wb: wb, charts: charts, count: n };
  }
  function brDayList(daily) { return daily.map(function (d) { return brDay(d.statisticsDate); }); }

  return { COLS: COLS, buildExtravio: buildExtravio, stats: stats, topN: topN };
});
