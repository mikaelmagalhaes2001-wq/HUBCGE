/* falha-xlsx.js — planilha completa da Falha operacional / Check-in (usa ExcelJS + JSZip + FALHA_REL). */
(function (root) {
  'use strict';
  var F = root.FALHA_OP, R0 = root.FALHA_REL, FONT = 'Segoe UI';
  var thin = { style: 'thin', color: { argb: 'FFD5DCE5' } }, box = { top: thin, left: thin, bottom: thin, right: thin };
  var fill = function (a) { return { type: 'pattern', pattern: 'solid', fgColor: { argb: a } }; };
  var CORCL = { Confirmado: 'FFFDE2E2', 'Provável': 'FFFEF3C7', Observar: 'FFFFF3B0', OK: 'FFD9F2E3' };
  var CORSEV = { 'Crítica': 'FFFDE2E2', Alta: 'FFFFF3B0' };
  var dd = R0.dd, SEVN = R0.SEVN;
  var hmT = function (ms) { return ms == null ? '' : F.hm(ms); };
  var iso = function (ms) { if (ms == null) return ''; var d = new Date(ms), p = function (n) { return String(n).padStart(2, '0'); }; return d.getUTCFullYear() + '-' + p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate()) + ' ' + p(d.getUTCHours()) + ':' + p(d.getUTCMinutes()); };
  function cab(ws, row, cols) { cols.forEach(function (c, i) { var x = ws.getCell(row, i + 1); x.value = c[0]; x.font = { name: FONT, bold: true, size: 10, color: { argb: 'FFFFFFFF' } }; x.fill = fill('FF1E2A38'); x.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }; x.border = box; if (c[1]) ws.getColumn(i + 1).width = c[1]; }); ws.getRow(row).height = 32; }
  function titulo(ws, txt, ncol, cor) { ws.mergeCells(1, 1, 1, ncol); var t = ws.getCell(1, 1); t.value = txt; t.font = { name: FONT, size: 14, bold: true, color: { argb: 'FFFFFFFF' } }; t.fill = fill(cor || 'FFB91C1C'); t.alignment = { vertical: 'middle', indent: 1 }; ws.getRow(1).height = 26; }
  function linhas(ws, r0, rows, fmts, wrapCols) { rows.forEach(function (r, i) { var row = ws.getRow(r0 + i); r.forEach(function (v, j) { var c = row.getCell(j + 1); c.value = v === '' || v === undefined ? null : v; c.font = { name: FONT, size: 10 }; c.border = box; c.alignment = { vertical: 'top', wrapText: !!(wrapCols && wrapCols.indexOf(j) >= 0) }; if (fmts && fmts[j]) c.numFmt = fmts[j]; }); }); }

  async function xlsx(R, ctx) {
    var A = R.agg, wb = new ExcelJS.Workbook(); wb.creator = 'Painel CGE'; wb.calcProperties = { fullCalcOnLoad: true };
    var per = dd(R.de) + ' a ' + dd(R.ate), T = A.totais, charts = [];
    var ws = wb.addWorksheet('Resumo', { views: [{ showGridLines: false }], properties: { tabColor: { argb: 'FFB91C1C' } } });
    var wd = wb.addWorksheet('Dia a dia', { views: [{ state: 'frozen', ySplit: 6 }], properties: { tabColor: { argb: 'FF15803D' } } });
    var wc = wb.addWorksheet('Check-in', { views: [{ state: 'frozen', ySplit: 2, xSplit: 4 }], properties: { tabColor: { argb: 'FFC8102E' } } });
    var wp = wb.addWorksheet('Ofensores · pessoas', { views: [{ state: 'frozen', ySplit: 3 }], properties: { tabColor: { argb: 'FFC8102E' } } });
    var wbz = wb.addWorksheet('Ofensores · bases', { views: [{ state: 'frozen', ySplit: 3 }], properties: { tabColor: { argb: 'FFB45309' } } });
    var wh = wb.addWorksheet('Dia x hora', { views: [{ showGridLines: false }], properties: { tabColor: { argb: 'FF2563EB' } } });
    var wf = wb.addWorksheet('Falhas', { views: [{ state: 'frozen', ySplit: 1, xSplit: 5 }], properties: { tabColor: { argb: 'FF5F6E7C' } } });
    var wm = wb.addWorksheet('Método e regras', { properties: { tabColor: { argb: 'FF5F6E7C' } } });
    wb.views = [{ activeTab: 0 }];

    // ===== Resumo =====
    ws.getColumn(1).width = 46; ws.getColumn(2).width = 14; ws.getColumn(3).width = 3; for (var c = 4; c <= 16; c++) ws.getColumn(c).width = 11;
    titulo(ws, 'Falha operacional e check-in — CGE · ' + per, 16);
    var kp = [['Viagens analisadas', T.viagens], ['Viagens com falha', T.viagensComFalha], ['Falhas no total', T.falhas], ['  · Críticas', T.critica], ['  · Altas', T.alta], ['  · Médias', T.media], ['Check-ins analisados', T.checkins], ['  · Confirmados (nota ≥ 60)', T.confirmados], ['  · Suspeitos (nota ≥ 30)', T.suspeitos], ['% de check-ins suspeitos', T.checkins ? T.suspeitos / T.checkins : 0]];
    kp.forEach(function (k, i) { var a = ws.getCell(3 + i, 1), b = ws.getCell(3 + i, 2); a.value = k[0]; a.font = { name: FONT, size: 10, bold: !/^ /.test(k[0]) }; b.value = k[1]; b.font = { name: FONT, size: 11, bold: true }; b.alignment = { horizontal: 'center' }; b.border = box; a.border = box; if (i === 9) b.numFmt = '0%'; });
    var r = 14; ws.mergeCells(r, 1, r, 16); var hh = ws.getCell(r, 1); hh.value = 'Leitura automática'; hh.font = { name: FONT, bold: true, size: 12, color: { argb: 'FFFFFFFF' } }; hh.fill = fill('FF1E2A38'); r++;
    A.insights.forEach(function (t) { ws.mergeCells(r, 1, r, 16); var x = ws.getCell(r, 1); x.value = '• ' + t; x.font = { name: FONT, size: 10.5 }; x.alignment = { wrapText: true, vertical: 'top' }; ws.getRow(r).height = Math.max(18, Math.ceil(t.length / 150) * 15); r++; });
    r += 1;
    function bloco(titulo_, cabs, itens, tipo, serie) {
      var a = ws.getCell(r, 1); a.value = titulo_; a.font = { name: FONT, bold: true, size: 11 }; a.fill = fill('FFD5DCE5'); ws.getCell(r, 2).fill = fill('FFD5DCE5'); r++;
      ws.getCell(r, 1).value = cabs[0]; ws.getCell(r, 2).value = cabs[1]; [1, 2].forEach(function (k) { var x = ws.getCell(r, k); x.font = { name: FONT, bold: true, size: 10, color: { argb: 'FFFFFFFF' } }; x.fill = fill('FF1E2A38'); x.border = box; }); r++;
      var r1 = r; itens.forEach(function (it) { var x = ws.getCell(r, 1), y = ws.getCell(r, 2); x.value = it.label; y.value = it.n; x.font = y.font = { name: FONT, size: 10 }; x.border = y.border = box; y.alignment = { horizontal: 'center' }; r++; });
      var r2 = r - 1, h = Math.max(itens.length + 4, 16);
      if (itens.length) charts.push({ type: tipo, title: titulo_, serie: serie, sheet: 'Resumo', catRef: '$A$' + r1 + ':$A$' + r2, valRef: '$B$' + r1 + ':$B$' + r2, cats: itens.map(function (x) { return x.label; }), vals: itens.map(function (x) { return x.n; }), from: { col: 3, row: r1 - 3 }, to: { col: 15, row: r1 - 3 + h } });
      r = Math.max(r + 1, r1 - 3 + h + 1);
    }
    bloco('Falhas por dia', ['Dia', 'Falhas'], A.porDia.map(function (d) { return { label: dd(d.dia), n: d.falhas }; }), 'column', 'Falhas');
    bloco('Falhas críticas + altas por dia', ['Dia', 'Críticas + altas'], A.porDia.map(function (d) { return { label: dd(d.dia), n: d.critica + d.alta }; }), 'line', 'Críticas + altas');
    bloco('Check-ins suspeitos por dia', ['Dia', 'Suspeitos'], A.porDia.map(function (d) { return { label: dd(d.dia), n: d.suspeitos }; }), 'column', 'Suspeitos');
    bloco('Falhas por gravidade', ['Gravidade', 'Falhas'], [{ label: 'Crítica', n: T.critica }, { label: 'Alta', n: T.alta }, { label: 'Média', n: T.media }].filter(function (x) { return x.n; }), 'pie');
    bloco('Check-ins por classe de suspeita', ['Classe', 'Check-ins'], A.classes.filter(function (x) { return x.n; }).map(function (x) { return { label: x.nome, n: x.n }; }), 'pie');
    bloco('Falhas por tipo', ['Tipo de falha', 'Falhas'], A.porRegra.slice(0, 12).map(function (x) { return { label: x.nome.slice(0, 46), n: x.n }; }), 'bar', 'Falhas');
    bloco('Operadores de check-in com mais suspeitos', ['Operador', 'Check-ins suspeitos'], A.operadores.filter(function (x) { return x.suspeitos; }).slice(0, 10).map(function (x) { return { label: x.nome, n: x.suspeitos }; }), 'bar', 'Suspeitos');
    bloco('Bases (origens) com mais falhas graves', ['Base', 'Críticas + altas'], A.bases.filter(function (x) { return x.criticas + x.altas; }).slice(0, 10).map(function (x) { return { label: x.nome, n: x.criticas + x.altas }; }), 'bar', 'Críticas + altas');
    bloco('Transportadoras com mais falhas graves', ['Transportadora', 'Críticas + altas'], A.transps.filter(function (x) { return x.criticas + x.altas; }).slice(0, 8).map(function (x) { return { label: x.nome, n: x.criticas + x.altas }; }), 'bar', 'Críticas + altas');
    bloco('Check-ins suspeitos por hora de chegada', ['Hora', 'Suspeitos'], A.horas.map(function (x) { return { label: String(x.h).padStart(2, '0') + 'h', n: x.susp }; }), 'column', 'Suspeitos');
    bloco('Check-ins por hora de chegada (todos)', ['Hora', 'Check-ins'], A.horas.map(function (x) { return { label: String(x.h).padStart(2, '0') + 'h', n: x.n }; }), 'column', 'Check-ins');

    // ===== Falhas (base) =====
    var N = R.falhas.length;
    var COLS = [['Dia', 11], ['Gravidade', 11], ['Tipo', 11], ['Falha', 42], ['ID da viagem', 19], ['Rota', 24], ['Origem', 14], ['Placa', 10], ['Motorista (cadastro)', 24], ['Transportadora', 22], ['O que aconteceu', 80], ['Quem', 38], ['Chegada planejada', 17], ['Chegada real', 17], ['Saída real', 17]];
    cab(wf, 1, COLS.concat([['Seq. do dia escolhido', 12]]));
    var dados = R.falhas.map(function (f) { return [f.dia, SEVN[f.sev], f.grupo, f.nome, f.id, f.it.name || '', f.it.origin || '', f.it.plate || '', f.it.driver || '', f.it.carrier || '', f.detalhe, f.quem || '', String(f.it.arrival || '').slice(0, 16), f.it.aarr ? String(f.it.aarr).slice(0, 16) : '', f.it.adep ? String(f.it.adep).slice(0, 16) : '']; });
    var ult = A.dias.slice().reverse().filter(function (d) { return R.falhas.some(function (f) { return f.dia === d; }); })[0] || A.dias[A.dias.length - 1];
    linhas(wf, 2, dados, null, [3, 10, 11]);
    dados.forEach(function (rw, i) { var s = wf.getRow(i + 2).getCell(2); if (CORSEV[rw[1]]) s.fill = fill(CORSEV[rw[1]]); var q = wf.getRow(i + 2).getCell(16); q.value = { formula: "IF($A" + (i + 2) + "='Dia a dia'!$B$3,COUNTIF($A$2:$A" + (i + 2) + ",'Dia a dia'!$B$3),\"\")", result: rw[0] === ult ? dados.slice(0, i + 1).filter(function (x) { return x[0] === ult; }).length : '' }; q.font = { name: FONT, size: 9, color: { argb: 'FF5F6E7C' } }; });
    wf.autoFilter = { from: { row: 1, column: 1 }, to: { row: Math.max(2, N + 1), column: 15 } };

    // ===== Dia a dia (seletor de data) =====
    titulo(wd, 'Falha operacional — validação dia a dia (' + per + ')', 14);
    wd.getCell('A3').value = 'Escolha o dia ▶'; wd.getCell('A3').font = { name: FONT, bold: true, size: 12 };
    var sel = wd.getCell('B3'); sel.value = ult; sel.font = { name: FONT, bold: true, size: 13, color: { argb: 'FF2563EB' } }; sel.fill = fill('FFFEF3C7'); sel.border = box; sel.alignment = { horizontal: 'center' };
    sel.dataValidation = { type: 'list', allowBlank: false, formulae: ["'Dia x hora'!$A$5:$A$" + (4 + A.dias.length)], showErrorMessage: true, errorTitle: 'Dia inválido', error: 'Escolha um dia da lista.' };
    wd.getCell('C3').value = '(clique na célula amarela e escolha a data; a lista abaixo muda sozinha)'; wd.getCell('C3').font = { name: FONT, italic: true, color: { argb: 'FF5F6E7C' } };
    var flU = R.falhas.filter(function (f) { return f.dia === ult; }), rng = function (col) { return 'Falhas!$' + col + '$2:$' + col + '$' + (N + 1); };
    var kv = [['D3', 'Falhas', 'E3', 'COUNTIF(' + rng('A') + ',$B$3)', flU.length], ['F3', 'Críticas', 'G3', 'COUNTIFS(' + rng('A') + ',$B$3,' + rng('B') + ',"Crítica")', flU.filter(function (f) { return f.sev === 'critica'; }).length], ['D4', 'Altas', 'E4', 'COUNTIFS(' + rng('A') + ',$B$3,' + rng('B') + ',"Alta")', flU.filter(function (f) { return f.sev === 'alta'; }).length], ['F4', 'Médias', 'G4', 'COUNTIFS(' + rng('A') + ',$B$3,' + rng('B') + ',"Média")', flU.filter(function (f) { return f.sev === 'media'; }).length]];
    kv.forEach(function (k) { var a = wd.getCell(k[0]); a.value = k[1]; a.font = { name: FONT, size: 10, color: { argb: 'FF5F6E7C' } }; a.alignment = { horizontal: 'right' }; var b = wd.getCell(k[2]); b.value = { formula: k[3], result: k[4] }; b.font = { name: FONT, bold: true, size: 13 }; b.alignment = { horizontal: 'center' }; });
    var show = [[2, 'Gravidade', 11], [3, 'Tipo', 11], [4, 'Falha', 42], [5, 'ID da viagem', 19], [6, 'Rota', 24], [7, 'Origem', 14], [8, 'Placa', 10], [11, 'O que aconteceu', 80], [12, 'Quem', 38], [13, 'Chegada planejada', 17], [14, 'Chegada real', 17], [15, 'Saída real', 17]];
    cab(wd, 6, [['Nº', 16]].concat(show.map(function (s) { return [s[1], s[2]]; }))); wd.getColumn(2).width = 14;
    var maxDia = Math.max.apply(null, [0].concat(A.dias.map(function (d) { return R.falhas.filter(function (f) { return f.dia === d; }).length; }))), MAXL = Math.min(500, Math.max(60, maxDia + 10)), L = function (n) { return String.fromCharCode(64 + n); };
    for (var k = 1; k <= MAXL; k++) { var rr = 6 + k, row = wd.getRow(rr), nc = row.getCell(1); nc.value = { formula: 'IF(' + k + '<=$E$3,' + k + ',"")', result: k <= flU.length ? k : '' }; nc.font = { name: FONT, size: 9, color: { argb: 'FF5F6E7C' } }; nc.alignment = { horizontal: 'center' };
      show.forEach(function (s, j) { var cc = row.getCell(j + 2), base = flU[k - 1] ? dados[R.falhas.indexOf(flU[k - 1])][s[0] - 1] : ''; cc.value = { formula: 'IF($A' + rr + '="","",IFERROR(INDEX(Falhas!$' + L(s[0]) + '$2:$' + L(s[0]) + '$' + (N + 1) + ',MATCH($A' + rr + ',Falhas!$P$2:$P$' + (N + 1) + ',0))&"",""))', result: base || '' }; cc.font = { name: FONT, size: 10 }; cc.alignment = { vertical: 'top', wrapText: s[0] === 11 || s[0] === 12 || s[0] === 4 }; }); }
    wd.addConditionalFormatting({ ref: 'B7:B' + (6 + MAXL), rules: [{ type: 'cellIs', operator: 'equal', formulae: ['"Crítica"'], style: { fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFFDE2E2' } } } }, { type: 'cellIs', operator: 'equal', formulae: ['"Alta"'], style: { fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFFFF3B0' } } } }] });

    // ===== Check-in (foco) =====
    titulo(wc, 'Check-in de chegada — cada viagem com nota de suspeita (0-100) e motivos · ' + per, 22);
    var CC = [['Dia', 11], ['Classe', 12], ['Nota', 7], ['ID da viagem', 19], ['Rota', 24], ['Origem', 14], ['Placa', 10], ['Motorista (cadastro)', 22], ['Transportadora', 22], ['Quem registrou o check-in', 28], ['Celular do check-in', 15], ['Canal do check-in', 16], ['Lacre', 16], ['Saída real', 16], ['Chegada (check-in)', 16], ['Saída→chegada (min)', 12], ['Plano (min)', 9], ['% do plano', 9], ['Velocidade implícita (km/h)', 12], ['1ª atividade após o check-in (min)', 14], ['Mesmo celular da saída?', 12], ['Motivos da nota', 90]];
    cab(wc, 2, CC);
    var crows = R.checkins.map(function (c) { return [c.dia, c.classe, c.score, c.id, c.rota, c.origem, c.placa, c.motorista, c.transp, c.quem, c.cel, c.canal, iso(c.lacre), iso(c.saida), iso(c.chegada), c.elapsedMin == null ? '' : Math.round(c.elapsedMin), c.planMin || '', c.pctPlano == null ? '' : c.pctPlano / 100, c.vel == null || c.vel > 400 ? '' : c.vel, c.gapAtividadeMin == null ? '' : c.gapAtividadeMin, c.mesmoCelular ? 'Sim' : '', c.motivos.join('; ')]; });
    var fm = []; fm[17] = '0%'; linhas(wc, 3, crows, fm, [21, 4]);
    crows.forEach(function (rw, i) { var rowc = wc.getRow(3 + i); rowc.getCell(2).fill = fill(CORCL[rw[1]] || 'FFFFFFFF'); rowc.getCell(2).font = { name: FONT, size: 10, bold: true }; rowc.getCell(3).alignment = { horizontal: 'center' }; });
    wc.autoFilter = { from: { row: 2, column: 1 }, to: { row: Math.max(3, crows.length + 2), column: 22 } };
    if (crows.length) wc.addConditionalFormatting({ ref: 'C3:C' + (crows.length + 2), rules: [{ type: 'dataBar', gradient: false, cfvo: [{ type: 'num', value: 0 }, { type: 'num', value: 100 }], color: { argb: 'FFC8102E' } }] });

    // ===== Ofensores · pessoas =====
    titulo(wp, 'Ofensores — pessoas · ' + per, 12, 'FFC8102E');
    wp.getCell('A2').value = 'Operadores de check-in (quem registrou a chegada), do mais ofensor ao menos'; wp.getCell('A2').font = { name: FONT, bold: true };
    cab(wp, 3, [['Operador', 34], ['Check-ins', 10], ['Suspeitos (≥30)', 11], ['Confirmados (≥60)', 12], ['% suspeitos', 10], ['Nota média', 9], ['Maior nota', 9], ['Celulares distintos', 11], ['Com mesmo celular da saída', 13], ['Origens distintas', 10], ['Último check-in', 12], ['Leitura', 46]]);
    var fp = []; fp[4] = '0%'; fp[5] = '0';
    linhas(wp, 4, A.operadores.map(function (o) { return [o.nome, o.checkins, o.suspeitos, o.confirmados, o.pct, o.scoreMed, o.scoreMax, o.celulares, o.mesmoCel, o.origens, dd(o.ultimo), o.veredito]; }), fp);
    var pr = 4 + A.operadores.length + 2; wp.getCell(pr, 1).value = 'Motoristas (cadastro da viagem)'; wp.getCell(pr, 1).font = { name: FONT, bold: true };
    cab(wp, pr + 1, [['Motorista', 34], ['Viagens', 10], ['Falhas', 11], ['Críticas', 12], ['Altas', 10], ['Check-ins suspeitos', 9], ['Nota média', 9], ['Transportadora(s)', 40]]);
    linhas(wp, pr + 2, A.motoristas.map(function (m) { return [m.nome, m.viagens, m.falhas, m.criticas, m.altas, m.suspeitos, m.scoreMed == null ? '' : Math.round(m.scoreMed), m.transp]; }));

    // ===== Ofensores · bases =====
    titulo(wbz, 'Ofensores — bases (origem da viagem) e transportadoras · ' + per, 13, 'FFB45309');
    var BC = [['Base', 30], ['Viagens', 9], ['Check-ins', 9], ['Suspeitos', 9], ['Confirmados', 11], ['Falhas', 8], ['Críticas', 9], ['Altas', 8], ['Viagens com falha', 11], ['% viagens com falha', 11], ['Velocidade média implícita (km/h)', 14], ['% médio do plano', 11], ['Principais falhas', 70]];
    wbz.getCell('A2').value = 'Bases de origem'; wbz.getCell('A2').font = { name: FONT, bold: true }; cab(wbz, 3, BC);
    var fb = []; fb[9] = '0%'; fb[10] = '0'; fb[11] = '0%';
    var linhaB = function (b) { return [b.nome, b.viagens, b.checkins, b.suspeitos, b.confirmados, b.falhas, b.criticas, b.altas, b.viagensComFalha, b.viagens ? b.viagensComFalha / b.viagens : 0, b.velMed == null ? '' : Math.round(b.velMed), b.pctPlanoMed == null ? '' : b.pctPlanoMed / 100, b.top]; };
    linhas(wbz, 4, A.bases.map(linhaB), fb);
    var tr0 = 4 + A.bases.length + 2; wbz.getCell(tr0, 1).value = 'Transportadoras'; wbz.getCell(tr0, 1).font = { name: FONT, bold: true }; cab(wbz, tr0 + 1, [['Transportadora', 30]].concat(BC.slice(1)));
    linhas(wbz, tr0 + 2, A.transps.map(linhaB), fb);

    // ===== Dia x hora =====
    wh.getColumn(1).width = 14; for (var h = 2; h <= 26; h++) wh.getColumn(h).width = 5;
    titulo(wh, 'Check-ins por dia e hora da chegada · ' + per, 26, 'FF2563EB');
    wh.getCell('A3').value = 'Check-ins SUSPEITOS (nota ≥ 30)'; wh.getCell('A3').font = { name: FONT, bold: true };
    var hr = ['Dia'].concat(Array.from({ length: 24 }, function (_, i) { return String(i).padStart(2, '0'); })).concat(['Total']);
    hr.forEach(function (t, i) { var x = wh.getCell(4, i + 1); x.value = t; x.font = { name: FONT, bold: true, size: 9, color: { argb: 'FFFFFFFF' } }; x.fill = fill('FF1E2A38'); x.alignment = { horizontal: 'center' }; });
    A.dias.forEach(function (d, i) { var row = wh.getRow(5 + i); row.getCell(1).value = d; row.getCell(1).font = { name: FONT, size: 10 }; A.heat[d].s.forEach(function (v, j) { var c = row.getCell(j + 2); c.value = v || null; c.alignment = { horizontal: 'center' }; c.border = box; c.font = { name: FONT, size: 9 }; }); var tc = row.getCell(26); tc.value = { formula: 'SUM(B' + (5 + i) + ':Y' + (5 + i) + ')', result: A.heat[d].s.reduce(function (a, b) { return a + b; }, 0) }; tc.font = { name: FONT, bold: true, size: 10 }; });
    wh.addConditionalFormatting({ ref: 'B5:Y' + (4 + A.dias.length), rules: [{ type: 'colorScale', cfvo: [{ type: 'num', value: 0 }, { type: 'max' }], color: [{ argb: 'FFFFFFFF' }, { argb: 'FFC8102E' }] }] });
    var b0 = 4 + A.dias.length + 3; wh.getCell(b0 - 1, 1).value = 'TODOS os check-ins'; wh.getCell(b0 - 1, 1).font = { name: FONT, bold: true };
    hr.forEach(function (t, i) { var x = wh.getCell(b0, i + 1); x.value = t; x.font = { name: FONT, bold: true, size: 9, color: { argb: 'FFFFFFFF' } }; x.fill = fill('FF1E2A38'); x.alignment = { horizontal: 'center' }; });
    A.dias.forEach(function (d, i) { var row = wh.getRow(b0 + 1 + i); row.getCell(1).value = d; row.getCell(1).font = { name: FONT, size: 10 }; A.heat[d].n.forEach(function (v, j) { var c = row.getCell(j + 2); c.value = v || null; c.alignment = { horizontal: 'center' }; c.border = box; c.font = { name: FONT, size: 9 }; }); var tc = row.getCell(26); tc.value = { formula: 'SUM(B' + (b0 + 1 + i) + ':Y' + (b0 + 1 + i) + ')', result: A.heat[d].n.reduce(function (a, b) { return a + b; }, 0) }; tc.font = { name: FONT, bold: true, size: 10 }; });
    wh.addConditionalFormatting({ ref: 'B' + (b0 + 1) + ':Y' + (b0 + A.dias.length), rules: [{ type: 'colorScale', cfvo: [{ type: 'num', value: 0 }, { type: 'max' }], color: [{ argb: 'FFFFFFFF' }, { argb: 'FF2563EB' }] }] });

    // ===== Método =====
    wm.getColumn(1).width = 50; wm.getColumn(2).width = 12; wm.getColumn(3).width = 110;
    titulo(wm, 'Como a nota de suspeita do check-in é calculada', 3, 'FF5F6E7C');
    var mr = 3; var put = function (a, b, c, bold) { wm.getCell(mr, 1).value = a; wm.getCell(mr, 2).value = b; wm.getCell(mr, 3).value = c; [1, 2, 3].forEach(function (k) { wm.getCell(mr, k).font = { name: FONT, size: 10, bold: !!bold }; wm.getCell(mr, k).alignment = { wrapText: true, vertical: 'top' }; }); mr++; };
    put('Evidência', 'Pontos', 'Quando soma', true);
    Object.keys(F.PESOS).forEach(function (k) { put(F.REGRAS[k] ? F.REGRAS[k].nome : k, F.PESOS[k], ''); });
    mr++; put('Classe', 'Nota', 'Leitura', true);
    put('Confirmado', '≥ 60', 'Check-in contradiz a linha do tempo da própria viagem (ex.: chegou antes de sair, ou o percurso não cabe no tempo). Vale validar com a equipe.');
    put('Provável', '30 a 59', 'Várias evidências fracas juntas, ou uma forte isolada (ex.: velocidade acima da real).');
    put('Observar', '15 a 29', 'Indício isolado; acompanhar se repete com o mesmo operador, celular ou base.');
    put('OK', '< 15', 'Sem sinais relevantes.');
    mr++; put('Limites calibrados com 169 viagens reais do CGE (06 a 17/11)', '', 'Velocidade implícita real: mediana 49 km/h, 90% abaixo de 62 km/h, máximo 72 km/h. Acima de 80 km/h = suspeito; acima de 100 km/h = impossível. Tempo percorrido real: mediana 99% do plano; abaixo de 55% = suspeito.', true);
    put('Descarga antes da chegada', '', 'Ocorre em cerca de metade das viagens reais (itens bipados no CGE antes do veículo chegar). Por isso tem peso baixo (+10) na nota e não é tratada como falha individual.');
    mr++; put('Regra', 'Gravidade', 'O que significa', true);
    Object.keys(F.REGRAS).forEach(function (k) { var rg = F.REGRAS[k]; put(rg.nome, SEVN[rg.sev], rg.grupo); });
    mr++; put('Observações', '', 'Horários vêm do JMS (traceDetail e bipagem), horário de Brasília. "Dia" = dia da chegada real (ou da chegada planejada, se ainda não chegou). O check-in é o evento de chegada com nome e celular de quem registrou. A posição por GPS (Techis) só entra no painel e no bot, que a consultam ao vivo.');

    var buf = await wb.xlsx.writeBuffer();
    return R0.addCharts(root.JSZip, buf, charts);
  }
  R0.xlsx = xlsx;
})(typeof globalThis !== 'undefined' ? globalThis : this);
