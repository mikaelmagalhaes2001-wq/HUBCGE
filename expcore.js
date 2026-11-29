/* core.js — lógica pura (roda no navegador e no Node para testes).
 *
 * Regra do gestor (aba "N bip. Expedição" do KPI - Indicadores):
 *   Falta de bipe na expedição D-2 = remessas sem movimentação cuja DATA do último horário
 *   de operação é o dia-alvo (D-2) e cujo "Nome de pacote problemático" NÃO é um destes 3:
 *     - Ausência do destinatário
 *     - Envio errado
 *     - Insucesso na devolução ao cliente ou PA
 *   Resumo: contagem por Turno (Turno 1 06-14h, Turno 2 14-22h, Turno 3 22-06h),
 *   "Pedidos recebidos" (digitado) e % = não bipados / pedidos recebidos.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ExpCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var SHEET = 'N bip. Expedição';
  var EXCLUDED_PROBLEMS = [
    'Ausência.do.destinatário',
    'Envio.errado',
    'Insucesso.na.devolução'
  ];

  var HEADERS = ['Número da Remessa', 'Pedidos', 'Nome da estação', 'Regional Remetente',
    'Código da Base Remetente', 'Nome da Base Remetente', 'Regional mais recente',
    'Código da base mais recente', 'Nome da base mais recente', 'Tipo da última operação',
    'Operador do bipe mais recente', 'Horário da última operação', 'Próxima parada', 'Aging',
    'Nome fantasia', 'Tipo de produto', 'Origem do Pedido', 'Número da ordem de tarefa',
    'Nome de pacote problemático', 'Unidade responsável', 'Regional responsável',
    'Regional Destino', 'Estado de Destino', 'Base de entrega', 'Data', 'Hora', 'Turno'];

  var WIDTHS = [18, 8, 28, 10, 12, 18, 10, 12, 16, 34, 28, 20, 12, 26, 22, 10, 14, 18, 40, 14, 12, 12, 12, 16, 12, 10, 10];

  function num(v) {
    if (v === null || v === undefined || v === '') return null;
    var n = Number(v);
    return isFinite(n) ? n : v;
  }
  function nn(v) { return v === undefined || v === '' ? null : v; }

  function parseTime(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(String(s || ''));
    if (!m) return null;
    return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]));
  }
  function serial(d) { return d.getTime() / 86400000 + 25569; }

  function turnoOf(d) {
    var h = d.getUTCHours();
    return h >= 6 && h < 14 ? 'Turno 1' : h >= 14 && h < 22 ? 'Turno 2' : 'Turno 3';
  }

  function isExcludedProblem(name) {
    if (!name) return false;
    return EXCLUDED_PROBLEMS.some(function (p) { return String(name).indexOf(p) === 0; });
  }

  /** Remessa é "falta de bipe na expedição D-2"? */
  function isFlagged(rec, targetISO) {
    var t = String(rec.operateTime || '').slice(0, 10);
    return t === targetISO && !isExcludedProblem(rec.problemName);
  }

  /** Mapeia o registro da API para as colunas A..X (Y,Z,AA são fórmulas). */
  function mapRecord(r) {
    var bill = String(r.billcode);
    return [
      /^\d{1,15}$/.test(bill) ? Number(bill) : bill, // A
      num(r.packageNumber),            // B Pedidos
      nn(r.stationName),               // C Nome da estação
      nn(r.pickAgentName),             // D Regional Remetente
      num(r.pickNetworkCode),          // E Código da Base Remetente
      nn(r.pickNetworkName),           // F Nome da Base Remetente
      nn(r.scanAgentName),             // G Regional mais recente
      num(r.scanCode),                 // H Código da base mais recente
      nn(r.scanName),                  // I Nome da base mais recente
      nn(r.operateType),               // J Tipo da última operação
      nn(r.operateUser),               // K Operador do bipe mais recente
      parseTime(r.operateTime),        // L Horário da última operação
      nn(r.nextStation),               // M Próxima parada
      nn(r.overType),                  // N Aging
      nn(r.abbreviation),              // O Nome fantasia
      nn(r.expressTypeName),           // P Tipo de produto
      nn(r.orderSourceName),           // Q Origem do Pedido
      nn(r.transfercode),              // R Número da ordem de tarefa
      nn(r.problemName),               // S Nome de pacote problemático
      nn(r.dutyName),                  // T Unidade responsável
      nn(r.dutyAgentName),             // U Regional responsável
      nn(r.dispatchFinanceName),       // V Regional Destino
      nn(r.receiverProvinceName),      // W Estado de Destino
      nn(r.dispatchNetworkName)        // X Base de entrega
    ];
  }

  function agingDays(s) { var m = /Exceed (\d+) day/.exec(String(s)); return m ? +m[1] : 9999; }

  function toBR(iso) { return iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4); }

  /** Dia de referência (padrão: ontem) e D-2 (referência - 2 dias), ambos em ISO yyyy-mm-dd. */
  function defaultDates(now) {
    now = now || new Date();
    function iso(d) {
      return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    }
    var ref = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    var tgt = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() - 2);
    return { refISO: iso(ref), targetISO: iso(tgt) };
  }
  function addDaysISO(iso, delta) {
    var d = new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10) + delta));
    return d.toISOString().slice(0, 10);
  }

  /**
   * Monta o workbook no formato do gestor, só com as remessas sinalizadas.
   * records: registros crus da API (todos) ou já filtrados — o filtro é reaplicado.
   */

  /** Participação por turno no modelo do gestor (soma dos números das remessas) e pela contagem. recs = remessas já filtradas. */
  function turnoShares(recs) {
    var q = { 'Turno 1': 0, 'Turno 2': 0, 'Turno 3': 0 }, sm = { 'Turno 1': 0, 'Turno 2': 0, 'Turno 3': 0 }, tot = 0, n = 0;
    recs.forEach(function (r) {
      var d = parseTime(r.operateTime); if (!d) return;
      var t = turnoOf(d), v = Number(r.billcode); q[t]++; n++;
      if (isFinite(v)) { sm[t] += v; tot += v; }
    });
    var out = {};
    Object.keys(q).forEach(function (t) { out[t] = { qtd: q[t], pctGestor: tot ? sm[t] / tot : 0, pctQtd: n ? q[t] / n : 0 }; });
    return out;
  }

  function buildWorkbook(ExcelJS, records, opts) {
    opts = opts || {};
    var targetISO = opts.targetISO;
    var flagged = records.filter(function (r) { return isFlagged(r, targetISO); });

    var wb = new ExcelJS.Workbook();
    wb.creator = 'JMS - Falta de Bipe (extensão)';
    wb.calcProperties = { fullCalcOnLoad: true };
    var ws = wb.addWorksheet(SHEET, { views: [{ state: 'frozen', ySplit: 1 }] });

    // Cabeçalho
    ws.addRow(HEADERS);
    var hr = ws.getRow(1);
    hr.font = { name: 'Segoe UI', bold: true, size: 10, color: { argb: 'FFFFFFFF' } }; hr.height = 28;
    hr.alignment = { vertical: 'middle', wrapText: true };
    for (var c = 1; c <= HEADERS.length; c++) {
      hr.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E2A38' } };
      ws.getColumn(c).width = WIDTHS[c - 1];
    }

    // Linhas + fórmulas Data / Hora / Turno (iguais às do gestor)
    flagged.forEach(function (rec, i) {
      var row = i + 2;
      var vals = mapRecord(rec);
      var d = vals[11];
      var r = ws.addRow(vals);
      r.getCell(12).numFmt = 'dd/mm/yyyy hh:mm:ss';
      var sr = d ? serial(d) : null;
      r.getCell(25).value = { formula: 'INT(L' + row + ')', result: d ? Math.floor(sr) : undefined };
      r.getCell(25).numFmt = 'dd/mm/yyyy';
      r.getCell(26).value = { formula: 'L' + row + '-INT(L' + row + ')', result: d ? sr - Math.floor(sr) : undefined };
      r.getCell(26).numFmt = 'hh:mm:ss';
      r.getCell(27).value = {
        formula: 'IF(AND(Z' + row + '>=TIME(6,0,0),Z' + row + '<TIME(14,0,0)),"Turno 1",IF(AND(Z' + row +
          '>=TIME(14,0,0),Z' + row + '<TIME(22,0,0)),"Turno 2","Turno 3"))',
        result: d ? turnoOf(d) : undefined
      };
    });
    var last = Math.max(flagged.length + 1, 2);
    ws.autoFilter = { from: 'A1', to: 'AA' + last };

    // ---------- Resumo (equivale às tabelas dinâmicas do gestor) ----------
    var criteria = '$Y:$Y,$AD$3,$S:$S,"<>Ausência.do.destinatário*",$S:$S,"<>Envio.errado*",$S:$S,"<>Insucesso.na.devolução*"';
    var bold = { name: 'Segoe UI', bold: true, color: { argb: 'FF1C2733' } };
    var hdrFill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE6ECF3' } };

    ws.getColumn(29).width = 34; ws.getColumn(30).width = 12; ws.getColumn(31).width = 10;
    ws.getColumn(33).width = 20; ws.getColumn(34).width = 10; ws.getColumn(35).width = 10;
    ws.getColumn(37).width = 30; ws.getColumn(38).width = 10;

    var t = ws.getCell('AC2'); t.value = 'Não bipados na Expedição  D-2'; t.font = { bold: true, size: 12 };
    ws.getCell('AC3').value = 'Data'; ws.getCell('AC3').font = bold;
    var dc = ws.getCell('AD3');
    var tgtD = new Date(Date.UTC(+targetISO.slice(0, 4), +targetISO.slice(5, 7) - 1, +targetISO.slice(8, 10)));
    dc.value = tgtD; dc.numFmt = 'dd/mm/yyyy'; dc.font = { bold: true, color: { argb: 'FFC8102E' } };
    ws.getCell('AC4').value = 'Nome de pacote problemático'; ws.getCell('AC4').font = bold;
    ws.getCell('AD4').value = 'todos, exceto: Ausência do destinatário; Envio errado; Insucesso na devolução';
    ws.getCell('AD4').font = { italic: true, color: { argb: 'FF5F6E7C' } };

    ['AC6', 'AD6', 'AE6', 'AF6'].forEach(function (a, i) {
      var c = ws.getCell(a); c.value = ['Turno', 'Qtd', '%', '% por qtd'][i]; c.font = bold; c.fill = hdrFill;
    });
    ws.getColumn(32).width = 11;
    // Igual à tabela dinâmica do gestor: Qtd = contagem de remessas; "%" = participação do turno na SOMA dos números das remessas
    // (campo "%" da dinâmica, "% do total" sobre a soma de Número da Remessa). "% por qtd" é a participação pela contagem.
    var somaTot = 'SUMIFS($A:$A,' + criteria + ')';
    ws.getCell('AC7').value = 'Total geral'; ws.getCell('AC7').font = bold;
    ws.getCell('AD7').value = { formula: 'SUM(AD8:AD10)' }; ws.getCell('AD7').font = bold;
    ws.getCell('AE7').value = { formula: 'SUM(AE8:AE10)' }; ws.getCell('AE7').numFmt = '0.00%'; ws.getCell('AE7').font = bold;
    ws.getCell('AF7').value = { formula: 'SUM(AF8:AF10)' }; ws.getCell('AF7').numFmt = '0.00%'; ws.getCell('AF7').font = bold;
    ['Turno 1', 'Turno 2', 'Turno 3'].forEach(function (tn, i) {
      var r = 8 + i;
      ws.getCell('AC' + r).value = tn;
      ws.getCell('AD' + r).value = { formula: 'COUNTIFS(' + criteria + ',$AA:$AA,AC' + r + ')' };
      ws.getCell('AE' + r).value = { formula: 'IFERROR(SUMIFS($A:$A,' + criteria + ',$AA:$AA,AC' + r + ')/' + somaTot + ',0)' };
      ws.getCell('AE' + r).numFmt = '0.00%';
      ws.getCell('AF' + r).value = { formula: 'IF($AD$7=0,0,AD' + r + '/$AD$7)' };
      ws.getCell('AF' + r).numFmt = '0.00%'; ws.getCell('AF' + r).font = { color: { argb: 'FF5F6E7C' } };
    });
    var nt = ws.getCell('AC11');
    nt.value = '% = modelo do gestor (soma dos números das remessas); % por qtd = pela contagem';
    nt.font = { italic: true, size: 9, color: { argb: 'FF5F6E7C' } };

    ws.getCell('AC12').value = 'Pedidos recebidos'; ws.getCell('AC12').font = bold;
    var pr = ws.getCell('AD12');
    if (opts.pedidosRecebidos > 0) pr.value = Number(opts.pedidosRecebidos);
    pr.numFmt = '#,##0'; pr.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF3B0' } };
    ws.getCell('AE12').value = '← digite o total de pedidos recebidos'; ws.getCell('AE12').font = { italic: true, color: { argb: 'FF5F6E7C' } };
    ws.getCell('AC13').value = 'Não bipados na expedição'; ws.getCell('AC13').font = bold;
    ws.getCell('AD13').value = { formula: 'AD7' };
    ws.getCell('AC14').value = '%'; ws.getCell('AC14').font = bold;
    ws.getCell('AD14').value = { formula: 'IF(N(AD12)>0,AD13/AD12,"")' };
    ws.getCell('AD14').numFmt = '0.00%';

    // Por Base de entrega
    ws.getCell('AG2').value = 'S.M. Considerando o ultimo horario de operação'; ws.getCell('AG2').font = { italic: true };
    ['AG3', 'AH3', 'AI3'].forEach(function (a, i) {
      var c = ws.getCell(a); c.value = ['Base de entrega', 'Qtd', '%'][i]; c.font = bold; c.fill = hdrFill;
    });
    var byBase = {};
    flagged.forEach(function (r) { var k = r.dispatchNetworkName || '(vazio)'; byBase[k] = (byBase[k] || 0) + 1; });
    var bases = Object.keys(byBase).sort(function (a, b) { return byBase[b] - byBase[a] || a.localeCompare(b); });
    bases.forEach(function (b, i) {
      var r = 4 + i;
      ws.getCell('AG' + r).value = b === '(vazio)' ? '' : b;
      var crit = b === '(vazio)' ? '""' : 'AG' + r;
      ws.getCell('AH' + r).value = { formula: 'COUNTIFS(' + criteria + ',$X:$X,' + crit + ')' };
      ws.getCell('AI' + r).value = { formula: 'IF($AD$7=0,0,AH' + r + '/$AD$7)' };
      ws.getCell('AI' + r).numFmt = '0.0%';
    });
    var tb = 4 + bases.length;
    ws.getCell('AG' + tb).value = 'Total geral'; ws.getCell('AG' + tb).font = bold;
    ws.getCell('AH' + tb).value = { formula: 'SUM(AH4:AH' + (tb - 1) + ')' }; ws.getCell('AH' + tb).font = bold;
    ws.getCell('AI' + tb).value = { formula: 'SUM(AI4:AI' + (tb - 1) + ')' }; ws.getCell('AI' + tb).numFmt = '0.0%'; ws.getCell('AI' + tb).font = bold;

    // Por Aging
    ['AK3', 'AL3'].forEach(function (a, i) {
      var c = ws.getCell(a); c.value = ['Aging', 'Qtd'][i]; c.font = bold; c.fill = hdrFill;
    });
    var ag = {};
    flagged.forEach(function (r) { var k = r.overType || '(vazio)'; ag[k] = 1; });
    var agList = Object.keys(ag).sort(function (a, b) { return agingDays(a) - agingDays(b); });
    agList.forEach(function (a, i) {
      var r = 4 + i;
      ws.getCell('AK' + r).value = a === '(vazio)' ? '' : a;
      ws.getCell('AL' + r).value = { formula: 'COUNTIFS(' + criteria + ',$N:$N,' + (a === '(vazio)' ? '""' : 'AK' + r) + ')' };
    });
    var ta = 4 + agList.length;
    ws.getCell('AK' + ta).value = 'Total geral'; ws.getCell('AK' + ta).font = bold;
    ws.getCell('AL' + ta).value = { formula: 'SUM(AL4:AL' + (ta - 1) + ')' }; ws.getCell('AL' + ta).font = bold;

    // Nota de origem
    var note = ws.getCell('AC17');
    note.value = 'Gerado pela extensão em ' + (opts.generatedAtText || '') + (opts.refreshTime ? ' | dados JMS: ' + opts.refreshTime : '') +
      ' | D-2 = ' + toBR(targetISO) + (opts.refISO ? ' (referência ' + toBR(opts.refISO) + ')' : '');
    note.font = { italic: true, color: { argb: 'FF5F6E7C' } };

    // paleta padrão: fonte Segoe UI nas linhas de dados e faixa vermelha de identidade no título do resumo
    ws.eachRow(function (row, n) { if (n > 1) row.eachCell(function (cell) { if (!cell.font || !cell.font.name) cell.font = Object.assign({ name: 'Segoe UI', size: 10 }, cell.font || {}); }); });
    ['AC2'].forEach(function (a) { ws.getCell(a).font = { name: 'Segoe UI', bold: true, size: 13, color: { argb: 'FF1E2A38' } }; });
    ws.getCell('AC7').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF4F6F9' } };
    ws.views = [{ state: 'frozen', ySplit: 1, showGridLines: false }];
    return { wb: wb, flaggedCount: flagged.length, flagged: flagged };
  }

  return {
    SHEET: SHEET, HEADERS: HEADERS, EXCLUDED_PROBLEMS: EXCLUDED_PROBLEMS,
    mapRecord: mapRecord, isFlagged: isFlagged, isExcludedProblem: isExcludedProblem,
    parseTime: parseTime, turnoOf: turnoOf, serial: serial,
    defaultDates: defaultDates, addDaysISO: addDaysISO, toBR: toBR,
    buildWorkbook: buildWorkbook, turnoShares: turnoShares
  };
});
