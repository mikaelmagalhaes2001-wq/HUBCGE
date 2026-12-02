/* avcore.js — módulo Avarias: planilha detalhada (aba Avaria no mesmo layout do gestor + Taxa diária + Resumo com
 * tabelas por fórmula e gráficos). Os gráficos são inseridos depois por ExpDet.addCharts (JSZip).
 * Roda no navegador e no Node (testes). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./expcore.js'));
  else root.AvCore = factory(root.ExpCore);
})(typeof self !== 'undefined' ? self : this, function (X) {
  'use strict';

  var INK = 'FF1E2A38', RED = 'FFC8102E', GREY = 'FFF1F3F5';
  var LET = function (i) { var s = ''; i++; while (i > 0) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  var T = function (v) { return v === undefined || v === null || v === '' ? null : v; };
  var num = function (v) { if (v === undefined || v === null || v === '') return null; var n = Number(v); return isFinite(n) ? n : v; };

  // [cabeçalho, função de leitura, largura, tipo] — A..AF repete a aba "Avaria" do gestor; AG e AH são acréscimos.
  var COLS = [
    ['Série', function (r, i) { return i + 1; }, 7, 'n'],
    ['Número do ticket', function (r) { return T(r.workOrderNum); }, 19, 't'],
    ['Número da Remessa', function (r) { var b = String(r.waybillNo || ''); return /^\d{1,15}$/.test(b) ? Number(b) : T(b); }, 18, 'r'],
    ['Tipo de produto', function (r) { return T(r.expressTypeName); }, 10, 't'],
    ['Tipo primário', function (r) { return T(r.firstTypeName); }, 14, 't'],
    ['Tipo secundário', function (r) { return T(r.secondTypeName); }, 44, 't'],
    ['Valor da arbitragem', function (r) { return num(r.adjudicationAmount); }, 12, 'v'],
    ['Data de declaração', function (r) { return X.parseTime(r.declareTime); }, 19, 'd'],
    ['Regional de declaração', function (r) { return T(r.declareAgentAreaName); }, 11, 't'],
    ['Origem da Solicitação', function (r) { return T(r.declareNetworkName); }, 22, 't'],
    ['Data de fechamento', function (r) { return X.parseTime(r.closingTime); }, 19, 'd'],
    ['Base responsável', function (r) { return T(r.responsibilityNetworkName); }, 14, 't'],
    ['Regional responsável', function (r) { return T(r.responsibilityAgentAreaName); }, 11, 't'],
    ['Qtd de pedidos de responsabilidade', function (r) { return num(r.responsibilityTicketNum); }, 12, 'n'],
    ['Origem do Pedido', function (r) { return T(r.orderSourceName); }, 16, 't'],
    ['País', function (r) { return T(r.countryName); }, 8, 't'],
    ['Base remetente', function (r) { return T(r.pickNetworkName); }, 22, 't'],
    ['Regional Remetente', function (r) { return T(r.pickAgentAreaName); }, 11, 't'],
    ['Número do cliente', function (r) { return T(r.customerCode); }, 14, 't'],
    ['Nome do cliente', function (r) { return T(r.customerName); }, 32, 't'],
    ['Nome empresa do remetente', function (r) { return T(r.senderCompany); }, 28, 't'],
    ['SC/PDD', function (r) { return r.networkType == 1 ? '中心' : T(r.networkType); }, 8, 't'],
    ['Tipo de produto2', function (r) { return T(r.goodsTypeName); }, 12, 't'],
    ['Conteúdo do pacote', function (r) { return T(r.goodsName); }, 44, 't'],
    ['Peso cobrável', function (r) { return num(r.packageChargeWeight); }, 10, 'n'],
    ['Quantidade', function (r) { return num(r.packageNumber); }, 10, 'n'],
    ['O dano ocorre no local do nome principal', function (r) { return T(r.damageLocationFirstName); }, 20, 't'],
    ['O dano ocorre no local do nome secundário', function (r) { return T(r.damageLocationSecondName); }, 24, 't'],
    ['Especificação do produto', function (r) { return T(r.productSpecificationName); }, 20, 't'],
    ['Fonte', function (r) { return T(r.orderTypeStr); }, 12, 't'],
    ['Coluna1', null, 10, 'f'], ['Turno2', null, 10, 'f'],
    ['Data de fechamento (dia)', null, 14, 'f'], ['Dias até fechar', null, 12, 'f'],
    // acréscimos: prazo de 6 h do deslacre da viagem até o registro (declaração) da avaria
    ['ID da viagem (CGE)', function (r) { return T(r._idViagem); }, 18, 't'],
    ['Deslacre da viagem', function (r) { return prazoRegistro(r.declareTime, r._deslacre, r._erroDesl).desl; }, 19, 'd'],
    ['Horas deslacre → registro', null, 14, 'f'], ['Registro em até 6h', null, 20, 'f'],
    ['Turno (registro)', null, 12, 'f'], ['Turno (dashboard)', null, 14, 'f']
  ];
  var NOVAS = 6; // quantas colunas do fim são acréscimos
  // com rastreio: veículo em que o pacote chegou ao CGE e quanto levou do deslacre ao início da descarga
  var VEICULO = [
    ['ID do veículo em que chegou ao CGE', function (r) { return T(r._rast && r._rast.viagemRecebCGE); }, 19, 't'],
    ['Deslacre no CGE', function (r) { return r._rast ? X.parseTime(r._rast.deslacreCGE) : null; }, 19, 'd'],
    ['Início da descarga no CGE', function (r) { return r._rast ? X.parseTime(r._rast.inicioDescCGE) : null; }, 19, 'd'],
    ['Duração deslacre → início da descarga', function (r) { var m = r._rast ? r._rast.durDeslIniCGE : null; return m === null || m === undefined ? null : m / 1440; }, 18, 'h'],
    ['Causa principal do atraso', function (r) { return T(r._rast && r._rast.causas && r._rast.causas.resumo); }, 52, 't']
  ];
  var IX = {}; COLS.forEach(function (c, i) { IX[c[0]] = LET(i); });
  var L = { dlc: IX['Deslacre da viagem'], hor: IX['Horas deslacre → registro'], p6: IX['Registro em até 6h'], treg: IX['Turno (registro)'], tdash: IX['Turno (dashboard)'], rem: IX['Número da Remessa'], val: IX['Valor da arbitragem'], dec: IX['Data de declaração'], fec: IX['Data de fechamento'], turno: IX['Turno2'], dia: IX['Data de fechamento (dia)'], dias: IX['Dias até fechar'] };

  var PRAZO_H = 6;
  var SIT6 = ['Dentro das 6h', 'Fora das 6h', 'Sem deslacre', 'Sem data de declaração', 'Erro na consulta'];
  function parseLoc(s) {
    s = String(s || '').trim(); if (!s) return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(s);
    if (m) return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)));
    m = /^(\d{2})\/(\d{2})\/(\d{4})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(s);
    return m ? new Date(Date.UTC(+m[3], +m[2] - 1, +m[1], +m[4], +m[5], +(m[6] || 0))) : null;
  }
  /** Registro (declaração) da avaria dentro de 6 h a partir do deslacre da viagem. Compara em minutos inteiros (igual à fórmula da planilha). */
  function prazoRegistro(declareTime, deslacre, erro) {
    var u = parseLoc(deslacre), d = parseLoc(declareTime);
    if (!u) return { desl: null, horas: null, min: null, sit: erro ? 'Erro na consulta' : 'Sem deslacre' };
    if (!d) return { desl: u, horas: null, min: null, sit: 'Sem data de declaração' };
    var min = Math.round((d - u) / 60000);
    return { desl: u, horas: Math.round(min / 60 * 100) / 100, min: min, sit: min <= PRAZO_H * 60 ? 'Dentro das 6h' : 'Fora das 6h' };
  }
  function prazoStats(tickets) {
    var o = {}; SIT6.forEach(function (s) { o[s] = 0; });
    tickets.forEach(function (r) { o[prazoRegistro(r.declareTime, r._deslacre, r._erroDesl).sit]++; });
    return o;
  }
  /** Aba "Dash" da planilha (1ª aba): cartões, PPM (com células para digitar a quantidade processada), por turno e local do dano. Tudo por fórmula sobre a aba Avaria. */
  function dashSheet(ds, c) { // c.rast = há rastreio (turno pela expedição no CGE disponível)
    var BG = 'FFFFFFFF', CARD = 'FFF4F6F9', CARD2 = 'FFE6ECF3', LINE = 'FFD5DCE5', TXT = 'FF1C2733', MUTED = 'FF5F6E7C', GREEN = 'FF15803D', REDL = 'FFC8102E', YEL = 'FFFFF3B0';
    var TC = { 'Turno 1': 'FF2563EB', 'Turno 2': 'FFE8930C', 'Turno 3': 'FF7C4DFF' }, DF = 'Segoe UI', TURN = ['Turno 1', 'Turno 2', 'Turno 3'];
    var fill = function (a) { return { type: 'pattern', pattern: 'solid', fgColor: { argb: a } }; };
    [2, 24, 13, 13, 17, 13, 13, 13, 13, 15, 2].forEach(function (w, i) { ds.getColumn(i + 1).width = w; });
    var MAXR = 27 + 12 + 2;
    for (var r = 1; r <= MAXR; r++) for (var k = 1; k <= 11; k++) { var x = ds.getCell(r, k); x.fill = fill(BG); x.font = { name: DF, size: 10, color: { argb: TXT } }; }
    function put(ref, v, o) {
      o = o || {}; var cell = ds.getCell(ref); if (v !== undefined) cell.value = v;
      cell.font = { name: DF, size: o.size || 11, bold: !!o.bold, italic: !!o.italic, color: { argb: o.color || TXT } };
      if (o.fill) cell.fill = fill(o.fill);
      cell.alignment = { horizontal: o.h || 'center', vertical: 'middle', wrapText: !!o.wrap, indent: o.indent || 0 };
      if (o.nf) cell.numFmt = o.nf;
      if (o.line) cell.border = { bottom: { style: 'thin', color: { argb: LINE } } };
      if (o.box) cell.border = { top: { style: 'thin', color: { argb: LINE } }, left: { style: 'thin', color: { argb: LINE } }, bottom: { style: 'thin', color: { argb: LINE } }, right: { style: 'thin', color: { argb: LINE } } };
      if (o.tile) { var e = { style: 'medium', color: { argb: BG } }; cell.border = { top: e, left: e, bottom: e, right: e }; }
      return cell;
    }
    function secao(row, texto) {
      ds.mergeCells('B' + row + ':J' + row); put('B' + row, texto, { size: 12, bold: true, fill: CARD2, h: 'left', indent: 1 });
      for (var q = 2; q <= 10; q++) { ds.getCell(row, q).fill = fill(CARD2); ds.getCell(row, q).border = { bottom: { style: 'medium', color: { argb: REDL } } }; }
    }
    function cab(row, heads) { heads.forEach(function (h, i) { put(String.fromCharCode(66 + i) + row, h, { size: 9, bold: true, color: MUTED, fill: CARD2, wrap: true, h: i === 0 ? 'left' : 'center', indent: i === 0 ? 1 : 0 }); }); ds.getRow(row).height = 28; }

    var R = c.rng, L = c.L, tk = R(L.tdash), p6r = R(L.p6), val = R(L.val), SEL = 'J2';
    var DENTRO = '\"Dentro das 6h\"', FORA = '\"Fora das 6h\"';
    // valores em cache (modo padrão: turno pelo registro)
    var tur = function (r) { if (c.rast) { var te = r._rast && r._rast.turnoCGE; return te ? 'Turno ' + te.slice(1) : ''; } var d = X.parseTime(r.declareTime); return d ? X.turnoOf(d) : ''; };
    var rows = c.tickets.map(function (r) { return { r: r, t: tur(r), s: prazoRegistro(r.declareTime, r._deslacre, r._erroDesl).sit, v: Number(r.adjudicationAmount) || 0 }; });
    var cnt = function (f) { return rows.filter(f).length; }, sm = function (f) { return rows.filter(f).reduce(function (a, x) { return a + x.v; }, 0); };
    var N = rows.length, D = cnt(function (x) { return x.s === 'Dentro das 6h'; }), F = cnt(function (x) { return x.s === 'Fora das 6h'; }), S = N - D - F;
    var pc = function (d, f) { return d + f > 0 ? d / (d + f) : '—'; };

    // topo
    for (var q0 = 1; q0 <= 11; q0++) ds.getCell(1, q0).fill = fill(REDL);
    ds.mergeCells('B2:H2'); put('B2', 'AVARIAS · RECEBIMENTO CGE', { size: 20, bold: true, h: 'left' });
    put('I2', 'TURNO POR', { size: 9, bold: true, color: MUTED, h: 'right' });
    var sel = put(SEL, c.rast ? 'Responsável' : 'Registro', { size: 12, bold: true, color: 'FF222222', fill: YEL });
    sel.dataValidation = { type: 'list', allowBlank: false, formulae: [c.rast ? '"Responsável,Registro,Fechamento"' : '"Registro,Fechamento"'], showErrorMessage: true, errorTitle: 'Turno por', error: 'Escolha na lista.' };
    ds.mergeCells('B3:J3'); put('B3', 'Somente pedido principal  ·  Período (fechamento): ' + (c.opts.startISO ? X.toBR(c.opts.startISO) : '') + (c.opts.endISO && c.opts.endISO !== c.opts.startISO ? ' a ' + X.toBR(c.opts.endISO) : '') + (c.opts.baseNome ? '  ·  ' + c.opts.baseNome : '') + '  ·  gerado em ' + (c.opts.generatedAtText || '') + '  ·  células amarelas = digitar', { size: 9, italic: true, color: MUTED, h: 'left' });
    ds.getRow(1).height = 6; ds.getRow(2).height = 40; ds.getRow(3).height = 18; ds.getRow(4).height = 8;

    // cartões (linhas 5-7)
    var cards = [
      ['B', 'B', 'TOTAL DE AVARIAS', { formula: 'C23', result: N }, '#,##0', TXT, { formula: 'E23', result: sm(function () { return true; }) }, '"R$ "#,##0.00" em arbitragem"'],
      ['C', 'D', 'PELA DECLARAÇÃO (SISTEMA): ATÉ 6h DO DESLACRE', { formula: 'I23', result: pc(D, F) }, '0.0%', GREEN, { formula: 'F23&" de "&(F23+G23)&" com deslacre"', result: D + ' de ' + (D + F) + ' com deslacre' }, null],
      ['E', 'F', 'FORA DO PRAZO', { formula: 'G23', result: F }, '#,##0', REDL, { formula: 'IF(F23+G23>0,G23/(F23+G23),"—")', result: F + D > 0 ? F / (F + D) : '—' }, '0.0%" das com deslacre"'],
      ['G', 'H', 'SEM DESLACRE', { formula: 'H23', result: S }, '#,##0', 'FFB45309', 'não entra no % de prazo', null],
      ['I', 'J', 'AVARIAS POR MILHÃO · META ≤ 120', { formula: 'E12', result: '—' }, '#,##0.00', 'FF0369A1', { formula: 'IF(ISNUMBER(E12),IF(E12<=120,"dentro da meta","fora da meta"),"avarias ÷ processada × 1.000.000")', result: 'avarias ÷ processada × 1.000.000' }, null]
    ];
    cards.forEach(function (cd) {
      var a = cd[0], b = cd[1], two = a !== b;
      if (two) { ds.mergeCells(a + '5:' + b + '5'); ds.mergeCells(a + '6:' + b + '6'); ds.mergeCells(a + '7:' + b + '7'); }
      put(a + '5', cd[2], { size: 8.5, bold: true, color: MUTED, fill: CARD, wrap: true });
      put(a + '6', cd[3], { size: 26, bold: true, color: cd[5], fill: CARD, nf: cd[4] });
      put(a + '7', cd[6], { size: 9, color: MUTED, fill: CARD, nf: cd[7] || undefined });
      if (two) for (var q = a.charCodeAt(0); q <= b.charCodeAt(0); q++) { var L2 = String.fromCharCode(q); ['5', '6', '7'].forEach(function (rr) { ds.getCell(L2 + rr).fill = fill(CARD); }); }
    });
    ds.getRow(5).height = 30; ds.getRow(6).height = 44; ds.getRow(7).height = 20; ds.getRow(8).height = 10;

    // PPM (linhas 9-16)
    secao(9, 'AVARIAS POR MILHÃO PROCESSADO');
    ds.mergeCells('B10:J10'); put('B10', 'Calcula-se: (Quantidade de Avarias ÷ Quantidade Processada) × 1.000.000  ·  digite a quantidade processada (geral) em D16', { size: 10, italic: true, color: MUTED, h: 'left', indent: 1 });
    ds.getRow(10).height = 22;
    cab(11, ['Turno', 'Avarias', '% das avarias', 'Por milhão (geral)']);
    TURN.forEach(function (t, i) {
      var r = 12 + i, a = cnt(function (x) { return x.t === t; });
      put('B' + r, curto(t), { size: 16, bold: true, color: 'FFFFFFFF', fill: TC[t], tile: true });
      put('C' + r, { formula: 'C' + (20 + i), result: a }, { size: 13, bold: true, fill: CARD, nf: '#,##0', tile: true });
      put('D' + r, { formula: 'IF($C$15>0,C' + r + '/$C$15,0)', result: N ? a / N : 0 }, { size: 12, color: MUTED, fill: CARD, nf: '0.0%', tile: true });
      ds.getRow(r).height = 32;
    });
    put('B15', 'TOTAL', { size: 11, bold: true, color: MUTED, fill: CARD, tile: true });
    put('C15', { formula: 'C23', result: N }, { size: 13, bold: true, fill: CARD, nf: '#,##0', tile: true });
    put('D15', { formula: 'IF(C15>0,SUM(D12:D14),0)', result: N ? cnt(function (x) { return !!x.t; }) / N : 0 }, { size: 12, bold: true, fill: CARD, nf: '0.0%', tile: true });
    ds.mergeCells('E12:E15');
    put('E12', { formula: 'IF(N($D$16)>0,C15/$D$16*1000000,"—")', result: '—' }, { size: 18, bold: true, color: 'FF0369A1', fill: CARD, nf: '#,##0.00' });
    ds.getRow(15).height = 34;
    ds.mergeCells('B16:C16'); put('B16', 'QUANTIDADE PROCESSADA (geral) ▶', { size: 10, bold: true, color: 'FF92400E', h: 'right' });
    var tot = put('D16', null, { size: 16, bold: true, color: 'FF222222', fill: YEL, nf: '#,##0' });
    tot.dataValidation = { type: 'decimal', operator: 'greaterThanOrEqual', formula1: 0, showErrorMessage: true, errorTitle: 'Quantidade processada', error: 'Digite um número (0 ou mais).' };
    ds.getRow(16).height = 28;
    // referência do relatório do JMS (aba Taxa diária)
    ds.mergeCells('G11:J11'); put('G11', 'REFERÊNCIA DO RELATÓRIO DO JMS (aba Taxa diária)', { size: 9, bold: true, color: MUTED, fill: CARD2, h: 'left', indent: 1 });
    [['Quantidade processada', "'Taxa diária'!B" + c.tr, c.sQ, '#,##0'], ['Tickets de avaria', "'Taxa diária'!C" + c.tr, c.sT, '#,##0'], ['Por milhão (JMS)', "'Taxa diária'!D" + c.tr, c.sQ ? c.sT / c.sQ * 1e6 : 0, '#,##0.00']].forEach(function (a, i) {
      var r = 12 + i; ds.mergeCells('G' + r + ':I' + r);
      put('G' + r, a[0], { size: 10, color: MUTED, fill: CARD, h: 'left', indent: 1 }); ds.getCell('H' + r).fill = fill(CARD); ds.getCell('I' + r).fill = fill(CARD);
      put('J' + r, { formula: a[1], result: a[2] }, { size: 11, bold: true, fill: CARD, nf: a[3] });
    });
    ds.mergeCells('G15:J16'); put('G15', 'Se o relatório do JMS já traz a quantidade processada do período, use-a como base. A taxa por milhão acima usa a quantidade processada que você digitar em D16.', { size: 9, italic: true, color: MUTED, h: 'left', wrap: true });
    ds.getRow(17).height = 10;

    // por turno (linhas 18-23)
    secao(18, 'POR TURNO');
    cab(19, ['Turno', 'Total', '% do total', 'Valor (R$)', 'No prazo', 'Fora', 'Sem deslacre', '% no prazo']);
    TURN.forEach(function (t, i) {
      var r = 20 + i, q = '"' + t + '"', a = cnt(function (x) { return x.t === t; }), d = cnt(function (x) { return x.t === t && x.s === 'Dentro das 6h'; }), f = cnt(function (x) { return x.t === t && x.s === 'Fora das 6h'; });
      put('B' + r, curto(t), { size: 14, bold: true, color: 'FFFFFFFF', fill: TC[t], tile: true });
      put('C' + r, { formula: 'COUNTIFS(' + tk + ',' + q + ')', result: a }, { size: 13, bold: true, fill: CARD, nf: '#,##0', line: true });
      put('D' + r, { formula: 'IF($C$23>0,C' + r + '/$C$23,0)', result: N ? a / N : 0 }, { fill: CARD, nf: '0.0%', line: true });
      put('E' + r, { formula: 'SUMIFS(' + val + ',' + tk + ',' + q + ')', result: sm(function (x) { return x.t === t; }) }, { fill: CARD, nf: '#,##0.00', line: true });
      put('F' + r, { formula: 'COUNTIFS(' + tk + ',' + q + ',' + p6r + ',' + DENTRO + ')', result: d }, { fill: CARD, color: GREEN, nf: '#,##0', line: true });
      put('G' + r, { formula: 'COUNTIFS(' + tk + ',' + q + ',' + p6r + ',' + FORA + ')', result: f }, { fill: CARD, color: REDL, nf: '#,##0', line: true });
      put('H' + r, { formula: 'C' + r + '-F' + r + '-G' + r, result: a - d - f }, { fill: CARD, color: 'FFB45309', nf: '#,##0', line: true });
      put('I' + r, { formula: 'IF(F' + r + '+G' + r + '>0,F' + r + '/(F' + r + '+G' + r + '),"—")', result: pc(d, f) }, { bold: true, fill: CARD, nf: '0.0%', line: true });
      ds.getRow(r).height = 30;
    });
    put('B23', 'TOTAL', { size: 11, bold: true, color: MUTED, fill: CARD2 });
    put('C23', { formula: 'COUNTA(' + R(IX['Número do ticket']) + ')', result: N }, { size: 13, bold: true, fill: CARD2, nf: '#,##0' });
    put('D23', { formula: 'IF(C23>0,SUM(D20:D22),0)', result: N ? cnt(function (x) { return !!x.t; }) / N : 0 }, { bold: true, fill: CARD2, nf: '0.0%' });
    put('E23', { formula: 'SUM(' + val + ')', result: sm(function () { return true; }) }, { bold: true, fill: CARD2, nf: '#,##0.00' });
    put('F23', { formula: 'COUNTIFS(' + p6r + ',' + DENTRO + ')', result: D }, { bold: true, color: GREEN, fill: CARD2, nf: '#,##0' });
    put('G23', { formula: 'COUNTIFS(' + p6r + ',' + FORA + ')', result: F }, { bold: true, color: REDL, fill: CARD2, nf: '#,##0' });
    put('H23', { formula: 'C23-F23-G23', result: S }, { bold: true, color: 'FFB45309', fill: CARD2, nf: '#,##0' });
    put('I23', { formula: 'IF(F23+G23>0,F23/(F23+G23),"—")', result: pc(D, F) }, { bold: true, fill: CARD2, nf: '0.0%' });
    ds.getRow(23).height = 28; ds.getRow(24).height = 10;

    // onde acontece (local do dano)
    secao(25, 'ONDE ACONTECE · LOCAL DO DANO (principal)');
    cab(26, ['Local do dano', 'Total', '% do total', 'T1', 'T2', 'T3', 'No prazo', 'Fora', '% no prazo']);
    var todos = topN(c.tickets, function (r) { return r.damageLocationFirstName; }, 0), top = todos.slice(0, 10), loc = R(IX['O dano ocorre no local do nome principal']);
    var r0 = 27;
    top.forEach(function (it, i) {
      var r = r0 + i, crit = it.label === '(sem informação)' ? '""' : '"' + esc(it.label) + '"';
      var mt = function (x) { return (x.r.damageLocationFirstName || '(sem informação)') === it.label; };
      var a = cnt(mt), d = cnt(function (x) { return mt(x) && x.s === 'Dentro das 6h'; }), f = cnt(function (x) { return mt(x) && x.s === 'Fora das 6h'; });
      var bg = i % 2 ? CARD2 : CARD;
      put('B' + r, it.label, { size: 11, bold: true, fill: bg, h: 'left', indent: 1, line: true });
      put('C' + r, { formula: 'COUNTIFS(' + loc + ',' + crit + ')', result: a }, { size: 12, bold: true, fill: bg, nf: '#,##0', line: true });
      put('D' + r, { formula: 'IF($C$23>0,C' + r + '/$C$23,0)', result: N ? a / N : 0 }, { fill: bg, nf: '0.0%', line: true });
      TURN.forEach(function (t, j) { put(String.fromCharCode(69 + j) + r, { formula: 'COUNTIFS(' + loc + ',' + crit + ',' + tk + ',"' + t + '")', result: cnt(function (x) { return mt(x) && x.t === t; }) }, { fill: bg, color: MUTED, nf: '#,##0', line: true }); });
      put('H' + r, { formula: 'COUNTIFS(' + loc + ',' + crit + ',' + p6r + ',' + DENTRO + ')', result: d }, { fill: bg, color: GREEN, nf: '#,##0', line: true });
      put('I' + r, { formula: 'COUNTIFS(' + loc + ',' + crit + ',' + p6r + ',' + FORA + ')', result: f }, { fill: bg, color: REDL, nf: '#,##0', line: true });
      put('J' + r, { formula: 'IF(H' + r + '+I' + r + '>0,H' + r + '/(H' + r + '+I' + r + '),"—")', result: pc(d, f) }, { bold: true, fill: bg, nf: '0.0%', line: true });
      ds.getRow(r).height = 24;
    });
    var last = r0 + top.length - 1, rowsOut = last;
    if (todos.length > top.length) {
      var ro = last + 1, rest = function (f) { return rows.filter(function (x) { return top.every(function (it) { return (x.r.damageLocationFirstName || '(sem informação)') !== it.label; }); }).filter(f).length; };
      put('B' + ro, 'Outros (' + (todos.length - top.length) + ')', { size: 11, bold: true, fill: CARD, h: 'left', indent: 1, line: true });
      [['C', 'C', rest(function () { return true; })], ['E', 'E', rest(function (x) { return x.t === 'Turno 1'; })], ['F', 'F', rest(function (x) { return x.t === 'Turno 2'; })], ['G', 'G', rest(function (x) { return x.t === 'Turno 3'; })],
        ['H', 'H', rest(function (x) { return x.s === 'Dentro das 6h'; })], ['I', 'I', rest(function (x) { return x.s === 'Fora das 6h'; })]].forEach(function (a) {
        put(a[0] + ro, { formula: (a[0] === 'C' ? '$C$23' : (a[0] === 'H' ? '$F$23' : a[0] === 'I' ? '$G$23' : a[0] === 'E' ? '$C$20' : a[0] === 'F' ? '$C$21' : '$C$22')) + '-SUM(' + a[0] + r0 + ':' + a[0] + last + ')', result: a[2] }, { fill: CARD, nf: '#,##0', line: true, color: a[0] === 'H' ? GREEN : a[0] === 'I' ? REDL : (a[0] === 'C' ? TXT : MUTED), bold: a[0] === 'C' });
      });
      var oa = rest(function () { return true; });
      put('D' + ro, { formula: 'IF($C$23>0,C' + ro + '/$C$23,0)', result: N ? oa / N : 0 }, { fill: CARD, nf: '0.0%', line: true });
      var od = rest(function (x) { return x.s === 'Dentro das 6h'; }), of = rest(function (x) { return x.s === 'Fora das 6h'; });
      put('J' + ro, { formula: 'IF(H' + ro + '+I' + ro + '>0,H' + ro + '/(H' + ro + '+I' + ro + '),"—")', result: pc(od, of) }, { bold: true, fill: CARD, nf: '0.0%', line: true });
      ds.getRow(ro).height = 24; rowsOut = ro;
    }
    ds.mergeCells('B' + (rowsOut + 2) + ':J' + (rowsOut + 2));
    put('B' + (rowsOut + 2), 'Quadros acima: prazo pela DECLARAÇÃO, que o sistema lança de madrugada; o gap real pelos bipes está na aba "Painel". Turno conforme "Turno por" (Responsável = expedição do CGE; sem o bipe, a última movimentação no CGE).', { size: 9, italic: true, color: MUTED, h: 'left' });

    // meta de avaria: ≤ 120 ppm (verde dentro da meta, vermelho acima)
    [['I6', 'I6'], ['E12', 'E12']].forEach(function (a) {
      ds.addConditionalFormatting({ ref: a[0], rules: [
        { type: 'expression', formulae: ['AND(ISNUMBER(' + a[1] + '),' + a[1] + '<=120)'], style: { font: { bold: true, color: { argb: 'FF15803D' } } } },
        { type: 'expression', formulae: ['AND(ISNUMBER(' + a[1] + '),' + a[1] + '>120)'], style: { font: { bold: true, color: { argb: 'FFC8102E' } } } }] });
    });
    // cores do % no prazo (verde ≥ 90%, amarelo ≥ 70%, vermelho abaixo)
    var cfp = function (fg) { return { font: { bold: true, color: { argb: fg } } }; };
    [['I20:I23', 'I20'], ['J' + r0 + ':J' + rowsOut, 'J' + r0]].forEach(function (a) {
      ds.addConditionalFormatting({ ref: a[0], rules: [
        { type: 'expression', formulae: ['AND(ISNUMBER(' + a[1] + '),' + a[1] + '>=0.9)'], style: cfp('FF15803D') },
        { type: 'expression', formulae: ['AND(ISNUMBER(' + a[1] + '),' + a[1] + '>=0.7)'], style: cfp('FFB45309') },
        { type: 'expression', formulae: ['AND(ISNUMBER(' + a[1] + '),' + a[1] + '<0.7)'], style: cfp('FFC8102E') }] });
    });
    return rowsOut + 2;
  }
  function curto(t) { return t.replace('Turno ', 'T'); }

  function esc(v) { return String(v).replace(/[~*?]/g, '~$&').replace(/"/g, '""'); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function brDay(iso) { return iso.slice(8, 10) + '/' + iso.slice(5, 7); }

  /** Estatísticas puras (também usadas na tela). */
  function stats(tickets) {
    var n = tickets.length, valor = 0, dias = 0, nd = 0;
    var turno = { 'Turno 1': 0, 'Turno 2': 0, 'Turno 3': 0 }, sum = { 'Turno 1': 0, 'Turno 2': 0, 'Turno 3': 0 }, sumTot = 0;
    tickets.forEach(function (r) {
      valor += Number(r.adjudicationAmount) || 0;
      var a = X.parseTime(r.declareTime), f = X.parseTime(r.closingTime);
      if (a && f) { dias += (f - a) / 86400000; nd++; }
      if (f) { var t = X.turnoOf(f), b = Number(r.waybillNo); turno[t]++; if (isFinite(b)) { sum[t] += b; sumTot += b; } }
    });
    var tn = {}; Object.keys(turno).forEach(function (t) { tn[t] = { qtd: turno[t], pctGestor: sumTot ? sum[t] / sumTot : 0, pctQtd: n ? turno[t] / n : 0 }; });
    return { n: n, valor: valor, medio: n ? valor / n : 0, prazo: nd ? dias / nd : 0, turno: tn };
  }
  function topN(tickets, fn, n) {
    var m = {}; tickets.forEach(function (r) { var k = fn(r); k = k == null || k === '' ? '(sem informação)' : String(k); if (!m[k]) m[k] = { n: 0, v: 0 }; m[k].n++; m[k].v += Number(r.adjudicationAmount) || 0; });
    var a = Object.keys(m).map(function (k) { return { label: k, n: m[k].n, v: m[k].v }; }).sort(function (x, y) { return y.n - x.n || y.v - x.v || x.label.localeCompare(y.label, 'pt-BR'); });
    return n ? a.slice(0, n) : a;
  }

  function buildAvaria(ExcelJS, tickets, daily, opts) {
    opts = opts || {};
    tickets = tickets.slice().sort(function (a, b) { return String(a.closingTime).localeCompare(String(b.closingTime)) || String(a.workOrderNum).localeCompare(String(b.workOrderNum)); });
    daily = (daily || []).slice().sort(function (a, b) { return String(a.statisticalDate).localeCompare(String(b.statisticalDate)); });
    var n = tickets.length, last = Math.max(n + 1, 2);
    var wb = new ExcelJS.Workbook(); wb.creator = 'Painel CGE'; wb.calcProperties = { fullCalcOnLoad: true };
    // com rastreio, as 1ªs abas são as duas partes da tela: "Contra nós" e "O que o CGE fez"
    var XLp = (typeof self !== 'undefined' && self.AvRastXlsx) || (typeof require === 'function' ? require('./avrastxlsx.js') : null);
    var partes = XLp && tickets.length && tickets.every(function (r) { return r._rast; }) ? XLp.criarPartes(wb) : null;
    var dsh = wb.addWorksheet('Dash', { views: [{ showGridLines: false }], properties: { tabColor: { argb: 'FF2E7D5B' } }, pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
    // rastreio ponto a ponto: as abas novas vêm logo depois do Dash
    var XL = (typeof self !== 'undefined' && self.AvRastXlsx) || (typeof require === 'function' ? require('./avrastxlsx.js') : null);
    var temRast = !!(XL && n && tickets.every(function (r) { return r._rast; }));
    var abasRast = temRast ? XL.criar(wb) : null;
    if (abasRast) { abasRast.ct = partes.ct; abasRast.fz = partes.fz; abasRast.cx = partes.cx; }
    // com rastreio a aba Avaria fica só com o layout do gestor: as colunas de prazo pela declaração repetiam (e contradiziam) o rastreio
    var CC = temRast ? COLS.slice(0, COLS.length - NOVAS).concat(VEICULO) : COLS;
    var rs = wb.addWorksheet('Resumo', { views: [{ showGridLines: false }], properties: { tabColor: { argb: RED } }, pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
    var av = wb.addWorksheet('Avaria', { views: [{ state: 'frozen', xSplit: 3, ySplit: 1 }] });
    var td = wb.addWorksheet('Taxa diária', { views: [{ state: 'frozen', ySplit: 1 }] });
    function rng(l) { return 'Avaria!$' + l + '$2:$' + l + '$' + last; }

    // ---------- Avaria (mesmas colunas e fórmulas do gestor) ----------
    av.addRow(CC.map(function (c) { return c[0]; }));
    var hr = av.getRow(1); hr.height = 32;
    CC.forEach(function (c, i) {
      var cell = hr.getCell(i + 1);
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: !temRast && i >= COLS.length - NOVAS ? 'FF1F6F4A' : (c[3] === 'f' ? 'FF3A4A5C' : INK) } };
      cell.alignment = { vertical: 'middle', wrapText: true }; av.getColumn(i + 1).width = c[2];
    });
    tickets.forEach(function (r, idx) {
      var row = idx + 2;
      var vals = CC.map(function (c) { return c[1] ? c[1](r, idx) : null; });
      var x = av.addRow(vals);
      CC.forEach(function (c, i) { if (c[3] === 'h') x.getCell(i + 1).numFmt = '[h]"h"mm'; if (c[3] === 'd') x.getCell(i + 1).numFmt = 'dd/mm/yyyy hh:mm:ss'; if (c[3] === 'v') x.getCell(i + 1).numFmt = '#,##0.00'; });
      var f = X.parseTime(r.closingTime), d = X.parseTime(r.declareTime);
      var sf = f ? X.serial(f) : null, sd = d ? X.serial(d) : null;
      var cE = x.getCell(IX['Coluna1']); cE.value = { formula: L.fec + row + '-INT(' + L.fec + row + ')', result: f ? sf - Math.floor(sf) : undefined }; cE.numFmt = 'hh:mm:ss';
      var e = IX['Coluna1'] + row;
      x.getCell(L.turno).value = { formula: 'IF(AND(' + e + '>=TIME(6,0,0),' + e + '<TIME(14,0,0)),"Turno 1",IF(AND(' + e + '>=TIME(14,0,0),' + e + '<TIME(22,0,0)),"Turno 2","Turno 3"))', result: f ? X.turnoOf(f) : undefined };
      var cD = x.getCell(L.dia); cD.value = { formula: 'INT(' + L.fec + row + ')', result: f ? Math.floor(sf) : undefined }; cD.numFmt = 'dd/mm/yyyy';
      if (temRast) { var cP0 = x.getCell(L.dias); cP0.value = { formula: 'ROUND(' + L.fec + row + '-' + L.dec + row + ',1)', result: f && d ? Math.round((sf - sd) * 10) / 10 : undefined }; cP0.numFmt = '0.0'; return; }
      var pz = prazoRegistro(r.declareTime, r._deslacre, r._erroDesl);
      var cH = x.getCell(L.hor); cH.value = { formula: 'IF(AND(ISNUMBER(' + L.dec + row + '),ISNUMBER(' + L.dlc + row + ')),ROUND((' + L.dec + row + '-' + L.dlc + row + ')*24,2),"")', result: pz.horas == null ? '' : pz.horas }; cH.numFmt = '0.00';
      var cS = x.getCell(L.p6);
      if (r._erroDesl && !pz.desl) cS.value = 'Erro na consulta';
      else cS.value = { formula: 'IF(NOT(ISNUMBER(' + L.dlc + row + ')),"Sem deslacre",IF(NOT(ISNUMBER(' + L.dec + row + ')),"Sem data de declaração",IF(ROUND((' + L.dec + row + '-' + L.dlc + row + ')*1440,0)<=' + (PRAZO_H * 60) + ',"Dentro das 6h","Fora das 6h")))', result: pz.sit };
      cS.font = { bold: true };
      var mn = 'ROUND(MOD(' + L.dec + row + ',1)*1440,0)';
      var dd = X.parseTime(r.declareTime), tr0 = dd ? X.turnoOf(dd) : '';
      x.getCell(L.treg).value = { formula: 'IF(ISNUMBER(' + L.dec + row + '),IF(' + mn + '<360,"Turno 3",IF(' + mn + '<840,"Turno 1",IF(' + mn + '<1320,"Turno 2","Turno 3"))),"")', result: tr0 };
      if (temRast) { var rt0 = "'" + XL.NOME.rp + "'!" + XL.LET.turExp + row, te = r._rast.turnoCGE; x.getCell(L.tdash).value = { formula: 'IF(Dash!$J$2="Fechamento",' + L.turno + row + ',IF(Dash!$J$2="Registro",' + L.treg + row + ',IF(' + rt0 + '="","","Turno "&MID(' + rt0 + ',2,1))))', result: te ? 'Turno ' + te.slice(1) : '' }; }
      else x.getCell(L.tdash).value = { formula: 'IF(Dash!$J$2="Fechamento",' + L.turno + row + ',' + L.treg + row + ')', result: tr0 };
      var cP = x.getCell(L.dias); cP.value = { formula: 'ROUND(' + L.fec + row + '-' + L.dec + row + ',1)', result: f && d ? Math.round((sf - sd) * 10) / 10 : undefined }; cP.numFmt = '0.0';
    });
    if (n && !temRast) {
      var cfs = function (fg, bg) { return { font: { bold: true, color: { argb: fg } }, fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: bg } } }; };
      av.addConditionalFormatting({ ref: L.p6 + '2:' + L.p6 + last, rules: [
        { type: 'cellIs', operator: 'equal', formulae: ['"Dentro das 6h"'], style: cfs('FF166534', 'FFD9F2E3') },
        { type: 'cellIs', operator: 'equal', formulae: ['"Fora das 6h"'], style: cfs('FFB91C1C', 'FFFDE2E2') },
        { type: 'cellIs', operator: 'equal', formulae: ['"Sem deslacre"'], style: cfs('FF92400E', 'FFFEF3C7') },
        { type: 'cellIs', operator: 'equal', formulae: ['"Erro na consulta"'], style: cfs('FF92400E', 'FFFEF3C7') }] });
    }
    av.autoFilter = { from: 'A1', to: LET(CC.length - 1) + last };

    // ---------- Taxa diária (resumo do JMS por dia) ----------
    var th = ['Data', 'Qtd processada', 'Tickets de avaria', 'Taxa por milhão', 'Valor (R$)', 'Por arbitragem', 'Por reclamação', 'Peças problemáticas', 'Rótulo'];
    td.addRow(th); td.getRow(1).height = 28;
    th.forEach(function (h, i) { var c = td.getRow(1).getCell(i + 1); c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: INK } }; c.alignment = { wrapText: true, vertical: 'middle' }; td.getColumn(i + 1).width = i === 0 ? 13 : 15; });
    var dl = daily.length, sQ = 0, sT = 0, sV = 0, sA = 0, sC = 0, sP = 0;
    daily.forEach(function (d, i) {
      var r = i + 2, q = Number(d.operaNumber) || 0, t = Number(d.breakageTicketNumber) || 0, v = Number(d.breakageAmount) || 0;
      var arb = Number(d.arbitrationBreakageTotal) || 0, cp = Number(d.arbitrationComplainTotal) || 0, pp = Number(d.problemPieceTotal) || 0;
      sQ += q; sT += t; sV += v; sA += arb; sC += cp; sP += pp;
      var dt = X.parseTime(d.statisticalDate + ' 00:00:00');
      var x = td.addRow([dt, q, t, null, v, arb, cp, pp, brDay(d.statisticalDate)]);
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
    td.getCell('A' + (tr + 2)).value = 'Taxa por milhão = tickets de avaria ÷ qtd processada × 1.000.000 (igual ao relatório do JMS).';
    td.getCell('A' + (tr + 2)).font = { italic: true, size: 9, color: { argb: 'FF5B6B7D' } };

    // ---------- Resumo ----------
    var st = stats(tickets);
    rs.getColumn(1).width = 44; rs.getColumn(2).width = 10; rs.getColumn(3).width = 10; rs.getColumn(4).width = 13; rs.getColumn(5).width = 10; rs.getColumn(6).width = 3;
    for (var c = 7; c <= 18; c++) rs.getColumn(c).width = 10;
    var t1 = rs.getCell('A1'); t1.value = 'Avarias · análise detalhada'; t1.font = { bold: true, size: 16, color: { argb: INK } };
    rs.getCell('A2').value = 'Somente pedido principal  ·  Período (data de fechamento): ' + (opts.startISO ? X.toBR(opts.startISO) : '') + (opts.endISO && opts.endISO !== opts.startISO ? ' a ' + X.toBR(opts.endISO) : '') +
      (opts.baseNome ? '   ·   ' + opts.baseNome : '') + '   ·   gerado em ' + (opts.generatedAtText || '');
    rs.getCell('A2').font = { color: { argb: 'FF5B6B7D' }, size: 10 };
    function kpi(row, label, value, fmt) {
      var a = rs.getCell('A' + row), b = rs.getCell('B' + row);
      a.value = label; b.value = value; b.font = { bold: true }; if (fmt) b.numFmt = fmt;
      [a, b].forEach(function (x) { x.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: GREY } }; });
    }
    var rt = 'Taxa diária!';
    kpi(4, 'Tickets de avaria (detalhe)', { formula: 'COUNTA(' + rng(IX['Número do ticket']) + ')', result: n }, '#,##0');
    kpi(5, 'Valor total da arbitragem (R$)', { formula: 'SUM(' + rng(L.val) + ')', result: st.valor }, '#,##0.00');
    kpi(6, 'Valor médio por ticket (R$)', { formula: 'IF(B4>0,B5/B4,0)', result: st.medio }, '#,##0.00');
    kpi(7, 'Quantidade processada no período', { formula: "'Taxa diária'!B" + tr, result: sQ }, '#,##0');
    kpi(8, 'Taxa de avaria (por milhão processado)', { formula: "'Taxa diária'!D" + tr, result: sQ ? sT / sQ * 1e6 : 0 }, '#,##0.00');
    kpi(9, 'Prazo médio declaração → fechamento (dias)', { formula: 'IFERROR(AVERAGE(' + rng(L.dias) + '),0)', result: Math.round(st.prazo * 10) / 10 }, '0.0');
    kpi(10, 'Acumulado do mês no JMS · tickets', lastD ? Number(lastD.monthBreakageTicketTotal) || 0 : null, '#,##0');
    kpi(11, 'Acumulado do mês no JMS · taxa por milhão', lastD ? Number(lastD.monthBreakageRate) || 0 : null, '#,##0.00');
    kpi(12, 'Acumulado do mês no JMS · valor (R$)', lastD ? Number(lastD.monthBreakageAmountTotal) || 0 : null, '#,##0.00');

    var p6 = prazoStats(tickets), p6c = function (s) { return 'COUNTIFS(' + rng(L.p6) + ',"' + s + '")'; };
    kpi(13, 'Avarias registradas em até 6h do deslacre', { formula: p6c('Dentro das 6h'), result: p6['Dentro das 6h'] }, '#,##0');
    kpi(14, 'Avarias registradas fora das 6h do deslacre', { formula: p6c('Fora das 6h'), result: p6['Fora das 6h'] }, '#,##0');
    kpi(15, 'Sem deslacre (sem viagem para o CGE / erro)', { formula: p6c('Sem deslacre') + '+' + p6c('Erro na consulta') + '+' + p6c('Sem data de declaração'), result: p6['Sem deslacre'] + p6['Erro na consulta'] + p6['Sem data de declaração'] }, '#,##0');
    kpi(16, '% registradas em até 6h (das que têm deslacre)', { formula: 'IFERROR(B13/(B13+B14),0)', result: (p6['Dentro das 6h'] + p6['Fora das 6h']) ? p6['Dentro das 6h'] / (p6['Dentro das 6h'] + p6['Fora das 6h']) : 0 }, '0.0%');

    var charts = [];
    var cat = brDayList(daily);
    if (dl) {
      charts.push({ type: dl > 1 ? 'line' : 'col', title: 'Taxa de avaria por dia (por milhão)', serie: 'Taxa', sheet: "'Taxa diária'", catRef: '$I$2:$I$' + (dl + 1), valRef: '$D$2:$D$' + (dl + 1),
        cats: cat, vals: daily.map(function (d) { var q = Number(d.operaNumber) || 0; return q ? Math.round((Number(d.breakageTicketNumber) || 0) / q * 1e8) / 100 : 0; }), from: { col: 6, row: 2 }, to: { col: 12, row: 17 } });
      charts.push({ type: 'col', title: 'Tickets de avaria por dia', serie: 'Tickets', sheet: "'Taxa diária'", catRef: '$I$2:$I$' + (dl + 1), valRef: '$C$2:$C$' + (dl + 1),
        cats: cat, vals: daily.map(function (d) { return Number(d.breakageTicketNumber) || 0; }), from: { col: 12, row: 2 }, to: { col: 18, row: 17 } });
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
        var cf = it.cf || (o.rangeCol ? (it.label === '(sem informação)' ? 'COUNTIFS(' + rng(o.rangeCol) + ',"")' : 'COUNTIFS(' + rng(o.rangeCol) + ',"' + esc(it.label) + '")') : '0');
        var sf = it.sf || (o.rangeCol ? (it.label === '(sem informação)' ? 'SUMIFS(' + rng(L.val) + ',' + rng(o.rangeCol) + ',"")' : 'SUMIFS(' + rng(L.val) + ',' + rng(o.rangeCol) + ',"' + esc(it.label) + '")') : '0');
        rs.getCell(r, 2).value = { formula: cf, result: it.n };
        rs.getCell(r, 4).value = { formula: sf, result: it.v }; rs.getCell(r, 4).numFmt = '#,##0.00';
        if (o.gestor) {
          rs.getCell(r, 3).value = { formula: 'IFERROR(SUMIFS(' + rng(L.rem) + ',' + rng(o.rangeCol) + ',"' + esc(it.label) + '")/SUM(' + rng(L.rem) + '),0)', result: it.pg };
          rs.getCell(r, 5).value = { formula: 'IF($B$4>0,B' + r + '/$B$4,0)', result: n ? it.n / n : 0 }; rs.getCell(r, 5).numFmt = '0.00%'; rs.getCell(r, 5).font = { color: { argb: 'FF666666' } };
        } else rs.getCell(r, 3).value = { formula: 'IF($B$4>0,B' + r + '/$B$4,0)', result: n ? it.n / n : 0 };
        rs.getCell(r, 3).numFmt = o.gestor ? '0.00%' : '0.0%';
        if (i % 2) for (var k = 1; k <= (o.gestor ? 5 : 4); k++) rs.getCell(r, k).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: GREY } };
      });
      var r1 = start + 1, r2 = start + itens.length, trw = r2 + 1;
      rs.getCell(trw, 1).value = 'Total'; rs.getCell(trw, 1).font = { bold: true };
      rs.getCell(trw, 2).value = { formula: 'SUM(B' + r1 + ':B' + r2 + ')', result: itens.reduce(function (s, x) { return s + x.n; }, 0) };
      rs.getCell(trw, 4).value = { formula: 'SUM(D' + r1 + ':D' + r2 + ')', result: itens.reduce(function (s, x) { return s + x.v; }, 0) }; rs.getCell(trw, 4).numFmt = '#,##0.00';
      for (var k2 = 1; k2 <= (o.gestor ? 5 : 4); k2++) { rs.getCell(trw, k2).border = { top: { style: 'thin', color: { argb: 'FF9AA7B5' } } }; rs.getCell(trw, k2).font = { bold: true }; }
      if (o.nota) { rs.getCell(trw + 1, 1).value = o.nota; rs.getCell(trw + 1, 1).font = { italic: true, size: 9, color: { argb: 'FF5B6B7D' } }; }
      var h = Math.max(itens.length + 4, 15);
      if (o.chart) charts.push({ type: o.chart, title: titulo, sheet: 'Resumo', catRef: '$A$' + r1 + ':$A$' + r2, valRef: '$B$' + r1 + ':$B$' + r2,
        cats: itens.map(function (x) { return x.label; }), vals: itens.map(function (x) { return x.n; }), from: { col: 6, row: start - 1 }, to: { col: 18, row: start - 1 + h } });
      row = start + h + 1;
    }
    function porCampo(titulo, cab, colName, fn, nmax, chart) {
      var tp = topN(tickets, fn, nmax);
      bloco(titulo, cab, tp, { rangeCol: IX[colName], chart: chart });
    }
    // Turno (modelo do gestor): Qtd, % sobre a soma das remessas, % por qtd
    var tItens = ['Turno 1', 'Turno 2', 'Turno 3'].map(function (tn) {
      var q = tickets.filter(function (r) { var f = X.parseTime(r.closingTime); return f && X.turnoOf(f) === tn; });
      return { label: tn, n: q.length, v: q.reduce(function (s, r) { return s + (Number(r.adjudicationAmount) || 0); }, 0), pg: st.turno[tn].pctGestor };
    });
    bloco('Avarias por turno (fechamento)', 'Turno', tItens, { rangeCol: L.turno, gestor: true, chart: 'col', nota: '% (gestor) = participação na soma dos números das remessas, como na tabela dinâmica do gestor.' });
    var sItens = ['Dentro das 6h', 'Fora das 6h', 'Sem deslacre'].map(function (s) {
      var q = tickets.filter(function (r) { return prazoRegistro(r.declareTime, r._deslacre, r._erroDesl).sit === s; });
      return { label: s, n: q.length, v: q.reduce(function (a, r) { return a + (Number(r.adjudicationAmount) || 0); }, 0) };
    });
    bloco('Registro da avaria × prazo de 6h do deslacre', 'Situação', sItens, { rangeCol: L.p6, chart: 'pie', nota: 'Prazo = declaração da avaria − deslacre da viagem para o CGE (≤ 6h = dentro). Erro de consulta e sem data entram em "Sem deslacre" nos KPIs.' });
    porCampo('Local onde ocorre a avaria', 'Local (principal)', 'O dano ocorre no local do nome principal', function (r) { return r.damageLocationFirstName; }, 8, 'pie');
    porCampo('Local onde ocorre a avaria (detalhe)', 'Local (secundário)', 'O dano ocorre no local do nome secundário', function (r) { return r.damageLocationSecondName; }, 10, 'bar');
    porCampo('Tipo da avaria', 'Tipo secundário', 'Tipo secundário', function (r) { return String(r.secondTypeName || '').replace(/[一-鿿]+/g, '').trim(); }, 8, 'bar');
    porCampo('Especificação do produto', 'Especificação', 'Especificação do produto', function (r) { return r.productSpecificationName; }, 10, 'bar');
    porCampo('Regional de declaração', 'Regional', 'Regional de declaração', function (r) { return r.declareAgentAreaName; }, 10, 'bar');
    porCampo('Origem da solicitação (top 10)', 'Origem', 'Origem da Solicitação', function (r) { return r.declareNetworkName; }, 10, 'bar');
    porCampo('Base remetente (top 10)', 'Base remetente', 'Base remetente', function (r) { return r.pickNetworkName; }, 10, 'bar');
    porCampo('Empresa remetente (top 10)', 'Empresa', 'Nome empresa do remetente', function (r) { return r.senderCompany; }, 10, 'bar');
    porCampo('Cliente (top 10)', 'Cliente', 'Nome do cliente', function (r) { return r.customerName; }, 10, 'bar');
    porCampo('Origem do pedido', 'Origem do pedido', 'Origem do Pedido', function (r) { return r.orderSourceName; }, 8, 'pie');
    porCampo('Tipo de produto', 'Tipo', 'Tipo de produto', function (r) { return r.expressTypeName; }, 8, 'pie');
    porCampo('Fonte (arbitragem ou reclamação)', 'Fonte', 'Fonte', function (r) { return r.orderTypeStr; }, 6, 'pie');
    // Faixas de valor e de prazo (fórmulas com critérios numéricos)
    function faixas(titulo, cab, rangeCol, defs, valOf, chart) {
      var it = defs.map(function (d) {
        var cr = rng(rangeCol), cond = [];
        if (d.min != null) cond.push(cr + ',">' + d.min + '"'); if (d.max != null) cond.push(cr + ',"<=' + d.max + '"');
        var sel = tickets.filter(function (r) { var x = valOf(r); return x != null && (d.min == null || x > d.min) && (d.max == null || x <= d.max); });
        return { label: d.label, n: sel.length, v: sel.reduce(function (s, r) { return s + (Number(r.adjudicationAmount) || 0); }, 0),
          cf: 'COUNTIFS(' + cond.join(',') + ')', sf: 'SUMIFS(' + rng(L.val) + ',' + cond.join(',') + ')' };
      });
      bloco(titulo, cab, it, { chart: chart });
    }
    faixas('Faixa de valor da arbitragem', 'Valor (R$)', L.val, [{ label: 'Até 10', min: -1, max: 10 }, { label: '10 a 50', min: 10, max: 50 }, { label: '50 a 100', min: 50, max: 100 },
      { label: '100 a 300', min: 100, max: 300 }, { label: 'Acima de 300', min: 300, max: null }], function (r) { var x = Number(r.adjudicationAmount); return isFinite(x) ? x : null; }, 'col');
    faixas('Prazo da declaração até o fechamento', 'Dias', L.dias, [{ label: 'Até 2 dias', min: -1, max: 2 }, { label: '2 a 5 dias', min: 2, max: 5 }, { label: '5 a 10 dias', min: 5, max: 10 },
      { label: 'Acima de 10 dias', min: 10, max: null }], function (r) { var a = X.parseTime(r.declareTime), f = X.parseTime(r.closingTime); return a && f ? Math.round((f - a) / 8640000) / 10 : null; }, 'col');

    // Top 10 maiores valores (lista)
    var top = tickets.slice().sort(function (a, b) { return (Number(b.adjudicationAmount) || 0) - (Number(a.adjudicationAmount) || 0); }).slice(0, 10);
    var sr = row;
    ['Maiores valores (top 10)', 'Remessa', 'Valor (R$)', 'Cliente'].forEach(function (v, i) {
      var c = rs.getCell(sr, [1, 2, 4, 5][i]); c.value = v; c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    });
    for (var q = 1; q <= 5; q++) rs.getCell(sr, q).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: INK } };
    top.forEach(function (r, i) {
      var rr = sr + 1 + i;
      rs.getCell(rr, 1).value = (r.workOrderNum || '') + ' · ' + (r.secondTypeName ? String(r.secondTypeName).replace(/[一-鿿]+/g, '').trim() : '');
      rs.getCell(rr, 2).value = /^\d{1,15}$/.test(String(r.waybillNo)) ? Number(r.waybillNo) : String(r.waybillNo); rs.getCell(rr, 2).numFmt = '0';
      rs.getCell(rr, 4).value = Number(r.adjudicationAmount) || 0; rs.getCell(rr, 4).numFmt = '#,##0.00';
      rs.getCell(rr, 5).value = r.senderCompany || r.customerName || '';
    });
    rs.getCell(sr + top.length + 2, 1).value = 'Tabelas por fórmula sobre a aba Avaria: atualizam ao filtrar ou editar. Aba Taxa diária = resumo do JMS por dia.';
    rs.getCell(sr + top.length + 2, 1).font = { italic: true, size: 9, color: { argb: 'FF5B6B7D' } };
    var dashFim = dashSheet(dsh, { tickets: tickets, rng: rng, L: L, opts: opts, tr: tr, sQ: sQ, sT: sT, rast: temRast });
    if (temRast) {
      XL.preencher(abasRast, dsh, tickets.map(function (r) { return r._rast; }), dashFim, { periodo: (opts.startISO ? X.toBR(opts.startISO) : '') + (opts.endISO && opts.endISO !== opts.startISO ? ' a ' + X.toBR(opts.endISO) : ''), tr: tr, ppm: sQ ? sT / sQ * 1e6 : 0 });
      // saem os quadros antigos (pela declaração e pelo fechamento): repetiam os números com outra regra
      wb.removeWorksheet(dsh.id); wb.removeWorksheet(rs.id);
      return { wb: wb, charts: [], count: n, resumoId: 0 };
    }
    return { wb: wb, charts: charts, count: n, resumoId: rs.id };
  }
  function brDayList(daily) { return daily.map(function (d) { return brDay(d.statisticalDate); }); }

  return { COLS: COLS, buildAvaria: buildAvaria, stats: stats, topN: topN, prazoRegistro: prazoRegistro, prazoStats: prazoStats, PRAZO_H: PRAZO_H };
});
