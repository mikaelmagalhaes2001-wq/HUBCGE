/* Gera a planilha SemMov (abas BASE, NF e SEMMOV no formato do modelo + aba Dashboard nativa) a partir dos registros das APIs do portal JMS.
 * Funciona no navegador (globais ExcelJS e JSZip) e no Node (testes). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('exceljs'), require('jszip'));
  else root.SemMovBuild = factory(root.ExcelJS, root.JSZip);
})(typeof self !== 'undefined' ? self : this, function (ExcelJS, JSZip) {
  'use strict';

  const TEXT_PROPS = new Set(['id', 'waybillNo', 'customerWaybillNo', 'customerOrderId', 'invoiceAccessKey', 'billcode', 'transfercode', 'senderPostalCode', 'receiverpostalcode', 'endreceiverpostalCode']);
  const TURNOS = [['T1', 'T1 (06h às 14h)'], ['T2', 'T2 (14h às 22h)'], ['T3', 'T3 (22h às 06h)']];
  const DT_FMT = 'dd/mm/yyyy hh:mm:ss';
  const DARK = 'FF1E2A38';

  function parseDT(s) {
    if (typeof s !== 'string') return null;
    const m = s.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/);
    return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6])) : null;
  }
  function agingDays(s) {
    const m = String(s == null ? '' : s).match(/\d+/);
    return m ? +m[0] : null;
  }
  function turnoOf(d) {
    if (!d) return '';
    const h = d.getUTCHours();
    return h >= 6 && h < 14 ? 'T1' : h >= 14 && h < 22 ? 'T2' : 'T3';
  }
  function colLetter(n) { // 1 -> A
    let s = '';
    while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); }
    return s;
  }
  function cellValue(prop, v) {
    if (v === null || v === undefined || v === '') return null;
    if (typeof v === 'object') return null;
    if (TEXT_PROPS.has(prop)) return String(v);
    return v;
  }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  /** Junta Monitoramento + Report pelo número do pedido. */
  function mergeRecords(monitor, reportRecords) {
    const rep = new Map();
    for (const r of reportRecords) rep.set(String(r.waybillNo).trim(), r);
    const seen = new Set();
    const rows = [];
    for (const m of monitor) {
      const k = String(m.billcode).trim();
      if (seen.has(k)) continue;
      seen.add(k);
      rows.push({ m, r: rep.get(k) || null });
    }
    rows.sort((x, y) => String(x.m.operateTime || '').localeCompare(String(y.m.operateTime || '')));
    return rows;
  }

  const YELLOW = 'FFFFFF00', SEM_RED = 'FFC8102E';
  const MODEL_FONT = { name: 'Segoe UI', size: 10 };
  const MODEL_DT = 'yyyy\\-mm\\-dd\\ hh:mm:ss';
  const NF_DATES = new Set(['Timestamp da entrada do pedido JMS', 'Tempo da primeira digitalização', 'Horário da última operação', 'Data e hora da encomenda Coletada', 'Data e hora de expedição da SC origem', 'Horário de Previsão de Entrega SLA Cadeia']);
  const NF_4DEC = new Set(['Frete total', 'Peso Cubado', 'Peso Faturado']);
  const plain = (fillArgb, white) => ({ font: Object.assign({}, MODEL_FONT, white ? { color: { argb: 'FFFFFFFF' } } : {}), fill: fillArgb ? { type: 'pattern', pattern: 'solid', fgColor: { argb: fillArgb } } : undefined });

  /** Abas no formato do modelo: BASE (Monitoramento), NF (Report) e SEMMOV (com XLOOKUP). */
  function buildModelSheets(wb, rows, mapping) {
    const stats = { total: 0, dias: new Map(), tipos: new Map(), tipoTurno: new Map() };
    const repProp = {};
    mapping.report.forEach(([l, p]) => { if (!(l in repProp)) repProp[l] = p; });

    // ---- BASE ----
    const wsB = wb.addWorksheet('BASE');
    const baseCols = mapping.monitor;
    wsB.columns = baseCols.map(([l]) => ({ header: l, width: 24 }));
    const bw = [20.7, 9.7, 47.1, 21.8, 28.4, 26.2, 25.1, 31.7, 29.4, 38.3, 46, 30.6, 17.4, 32.8, 46, 18.4, 19.6, 29.4, 61.4, 22.9, 24, 19.6, 20.7, 18.4];
    bw.forEach((w, i) => { wsB.getColumn(i + 1).width = w; });
    baseCols.forEach(([l], i) => { wsB.getColumn(i + 1).font = MODEL_FONT; });
    baseCols.forEach(([l], i) => { const c = wsB.getCell(1, i + 1); c.font = MODEL_FONT; if ([1, 10, 14].includes(i + 1)) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: YELLOW } }; });
    const iOp = baseCols.findIndex(([, p]) => p === 'operateTime');
    rows.forEach(({ m }) => {
      const row = wsB.addRow(baseCols.map(([, p]) => (p === 'operateTime' ? parseDT(m[p]) : p === 'packageNumber' ? (Number(m[p]) || m[p]) : cellValue(p, m[p]))));
      if (iOp >= 0) row.getCell(iOp + 1).numFmt = MODEL_DT;
    });

    // ---- NF ----
    const wsN = wb.addWorksheet('NF');
    const nfLabels = mapping.report.map(([l], i) => (i === 59 ? 'CEP destino' : i === 72 ? 'Estado de revisão' : l));
    wsN.columns = nfLabels.map((l) => ({ header: l, width: 24 }));
    const nw = [21.8, 24, 50.4, 42.7, 39.4, 9, 19.6, 18.4, 19.6, 19.6, 24, 16.3, 26.2, 19.6, 28.4, 20.7, 14.1, 24, 48.2, 25.1, 24, 33.9, 55.9, 25.1, 50.4, 16.3, 14.1, 60, 14.1, 16.3, 26.2, 30.6, 36.1, 28.4, 22.9, 31.7, 30.6, 33.9, 38.3, 20.7, 17.4, 42.7, 16.3, 43.8, 47.1, 43.8, 60, 42.7, 60, 43.8, 57, 43.8, 39.4, 33.9, 21.8, 28.4, 22.9, 28.4, 37.2, 14.1, 53.7, 29.4, 47.1, 22.9, 28.4, 20.7, 35, 19.6, 37.2, 22.9, 24, 21.8, 20.7, 22.9];
    nfLabels.forEach((l, i) => {
      if (nw[i]) wsN.getColumn(i + 1).width = nw[i];
      wsN.getColumn(i + 1).font = MODEL_FONT;
      const c = wsN.getCell(1, i + 1); c.font = MODEL_FONT;
      if (i + 1 === 2 || i + 1 === 25) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: YELLOW } };
    });
    rows.forEach(({ r }) => {
      if (!r) return;
      const row = wsN.addRow(mapping.report.map(([l, p], i) => {
        const v = r[p];
        if (NF_DATES.has(nfLabels[i])) return parseDT(v) || cellValue(p, v);
        if (NF_4DEC.has(nfLabels[i]) && v !== '' && v != null && !isNaN(Number(v))) return Number(v);
        return cellValue(p, v);
      }));
      nfLabels.forEach((l, i) => {
        if (NF_DATES.has(l)) row.getCell(i + 1).numFmt = MODEL_DT;
        else if (NF_4DEC.has(l)) row.getCell(i + 1).numFmt = '0.0000';
      });
    });

    // ---- SEMMOV ----
    const wsS = wb.addWorksheet('SEMMOV');
    const heads = ['Pedido', 'Valor Mercadoria', 'Produto', 'Marketplace', 'Cliente', 'Origem', 'Destino', 'Peso', 'Frete', 'Tipo da última operação', 'Aging', 'NF', 'Horário do último bipe', 'Turno', 'Dias'];
    const src = ['', 'Valor do item', 'Conteúdo do pacote', 'Origem do Pedido', 'Nome do cliente de envio', 'Nome da base de origem', 'Município de Destino', 'Peso Faturado', 'Frete total'];
    const sw = [18, 17, 75, 16, 40, 20, 22, 8, 9, 38, 28, 48, 24, 10, 8];
    wsS.columns = heads.map((h, i) => ({ header: h, width: sw[i] }));
    heads.forEach((h, i) => {
      const c = wsS.getCell(1, i + 1);
      const isRed = i < 9;
      c.font = isRed ? Object.assign({}, MODEL_FONT, { color: { argb: 'FFFFFFFF' } }) : MODEL_FONT;
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: isRed ? SEM_RED : YELLOW } };
      c.alignment = { horizontal: 'center' };
      wsS.getColumn(i + 1).font = MODEL_FONT;
      wsS.getColumn(i + 1).alignment = { horizontal: 'center' };
    });
    wsS.getColumn(1).numFmt = '@';
    rows.forEach(({ m, r }, i) => {
      const n = i + 2;
      const dt = parseDT(m.operateTime);
      const turno = turnoOf(dt);
      const d = agingDays(m.overType);
      const num = (v) => (v === '' || v == null || isNaN(Number(v)) ? null : Number(v));
      const vals = [String(m.billcode).trim()];
      for (let k = 1; k < 9; k++) {
        const v = r ? r[repProp[src[k]]] : null;
        vals.push(k === 1 || k === 7 || k === 8 ? num(v) : cellValue(repProp[src[k]], v));
      }
      vals.push(
        { formula: `_xlfn.XLOOKUP(A${n},BASE!A:A,BASE!J:J,"")&""`, result: m.operateType || '' },
        { formula: `_xlfn.XLOOKUP(A${n},BASE!A:A,BASE!N:N,"")&""`, result: m.overType || '' },
        { formula: `_xlfn.XLOOKUP(A${n},NF!B:B,NF!Y:Y,"")&""`, result: r ? String(r.invoiceAccessKey || '') : '' },
        { formula: `_xlfn.XLOOKUP(A${n},BASE!A:A,BASE!L:L,"")`, result: dt || '' },
        { formula: `IF(M${n}="","",IF(AND(HOUR(M${n})>=6,HOUR(M${n})<14),"T1",IF(AND(HOUR(M${n})>=14,HOUR(M${n})<22),"T2","T3")))`, result: turno },
        { formula: `IFERROR(VALUE(MID(K${n},8,FIND(" day",K${n})-8)),"")`, result: d === null ? '' : d },
      );
      const row = wsS.addRow(vals);
      row.getCell(1).numFmt = '@';
      row.getCell(13).numFmt = DT_FMT;
      stats.total++;
      if (d !== null) stats.dias.set(d, (stats.dias.get(d) || 0) + 1);
      stats.tipos.set(m.operateType, (stats.tipos.get(m.operateType) || 0) + 1);
      const key = m.operateType + '\u0000' + turno;
      stats.tipoTurno.set(key, (stats.tipoTurno.get(key) || 0) + 1);
    });
    return stats;
  }

  // ---------- Dashboard ----------
  const RED = 'C8102E', INK = '1E2A38', BLUE = '0369A1';
  const TURNO_COLORS = { T1: '2563EB', T2: 'E8930C', T3: '7C4DFF' };
  const fill = (argb) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });
  const thin = { style: 'thin', color: { argb: 'FFD5DCE5' } };
  const box = { top: thin, left: thin, bottom: thin, right: thin };

  function shortTipo(t) { const i = String(t).lastIndexOf('/'); return i >= 0 ? String(t).slice(i + 1) : String(t); }

  function buildDashboardSheet(ws, stats, now) {
    ws.properties.defaultRowHeight = 20;
    ws.pageSetup = { orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 1, paperSize: 9, margins: { left: 0.3, right: 0.3, top: 0.3, bottom: 0.3, header: 0.1, footer: 0.1 } };
    ws.getColumn(1).width = 2;
    for (let c = 2; c <= 15; c++) ws.getColumn(c).width = 13;
    ws.getColumn(13).width = 15; ws.getColumn(14).width = 17;
    ws.getColumn(16).width = 3; ws.getColumn(17).width = 44; ws.getColumn(18).width = 28;
    for (let c = 19; c <= 21; c++) ws.getColumn(c).width = 12;

    const dias = [...stats.dias.keys()].sort((a, b) => a - b);
    const qty = dias.map((d) => stats.dias.get(d));
    const sum = qty.reduce((a, b) => a + b, 0);
    const media = dias.length ? sum / dias.length : 0;
    const sorted = qty.slice().sort((a, b) => a - b);
    const n = sorted.length;
    const mediana = n ? (n % 2 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2) : 0;
    const tipos = [...stats.tipos.entries()].sort((a, b) => b[1] - a[1]);
    const pad = (x) => String(x).padStart(2, '0');
    const dt = now || new Date();
    const stamp = `${pad(dt.getDate())}/${pad(dt.getMonth() + 1)}/${dt.getFullYear()} ${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
    const total = stats.total;
    const cnt = (pred) => dias.reduce((acc, d, i) => acc + (pred(d) ? qty[i] : 0), 0);

    // faixa de título
    for (let r = 1; r <= 2; r++) for (let c = 1; c <= 15; c++) ws.getCell(r, c).fill = fill('FF' + INK);
    ws.getRow(1).height = 38; ws.getRow(2).height = 22;
    ws.mergeCells('B1:O1'); ws.mergeCells('B2:O2');
    const t = ws.getCell('B1');
    t.value = 'Sem movimentação: pedidos por dias corridos';
    t.font = { size: 26, bold: true, color: { argb: 'FFFFFFFF' } };
    t.alignment = { vertical: 'middle', horizontal: 'left' };
    const st = ws.getCell('B2');
    st.value = `Atualizado em ${stamp}   •   Fonte: Monitoramento de movimentação e Report Consolidado (portal JMS)`;
    st.font = { size: 12, color: { argb: 'FFD5DCE5' } };
    st.alignment = { vertical: 'middle', horizontal: 'left' };

    // tabelas de apoio (Q:U)
    const hr = 5, first = hr + 1, last = hr + dias.length;
    ws.getCell(hr - 1, 17).value = 'Dados dos gráficos (não editar)';
    ws.getCell(hr - 1, 17).font = { size: 10, italic: true, color: { argb: 'FF5F6E7C' } };
    ['Dias', 'Quantidade', 'ME (média)', 'MED (mediana)'].forEach((h, i) => {
      const c = ws.getCell(hr, 17 + i);
      c.value = h; c.font = { bold: true, size: 10, color: { argb: 'FFFFFFFF' } }; c.fill = fill('FF' + INK);
      c.alignment = { horizontal: 'center' };
    });
    ws.getCell(hr, 19).value = { formula: `"ME (média): "&TEXT(AVERAGE($R$${first}:$R$${last}),"#,##0")`, result: 'ME (média): ' + Math.round(media).toLocaleString('pt-BR') };
    ws.getCell(hr, 20).value = { formula: `"MED (mediana): "&TEXT(MEDIAN($R$${first}:$R$${last}),"#,##0")`, result: 'MED (mediana): ' + Math.round(mediana).toLocaleString('pt-BR') };
    dias.forEach((d, i) => {
      const r = first + i;
      const a = ws.getCell(r, 17); a.value = d; a.numFmt = '00'; a.alignment = { horizontal: 'center' }; a.font = { size: 10 };
      const b = ws.getCell(r, 18); b.value = { formula: `COUNTIFS(SEMMOV!$O:$O,Q${r})`, result: qty[i] }; b.numFmt = '#,##0'; b.font = { size: 10 }; b.alignment = { horizontal: 'center' };
      const c = ws.getCell(r, 19); c.value = { formula: `AVERAGE($R$${first}:$R$${last})`, result: media }; c.numFmt = '#,##0'; c.font = { size: 10 }; c.alignment = { horizontal: 'center' };
      const e = ws.getCell(r, 20); e.value = { formula: `MEDIAN($R$${first}:$R$${last})`, result: mediana }; e.numFmt = '#,##0'; e.font = { size: 10 }; e.alignment = { horizontal: 'center' };
    });
    const th = last + 3;
    ws.getCell(th - 1, 17).value = 'Última operação por turno';
    ws.getCell(th - 1, 17).font = { size: 10, italic: true, color: { argb: 'FF5F6E7C' } };
    ['Tipo da última operação', 'Tipo', 'T1', 'T2', 'T3'].forEach((h, i) => {
      const c = ws.getCell(th, 17 + i);
      c.value = h; c.font = { bold: true, size: 10, color: { argb: 'FFFFFFFF' } }; c.fill = fill('FF' + INK);
      c.alignment = { horizontal: i < 2 ? 'left' : 'center' };
    });
    tipos.forEach(([tipo], i) => {
      const r = th + 1 + i;
      const a = ws.getCell(r, 17); a.value = tipo; a.font = { size: 10 };
      const b = ws.getCell(r, 18); b.value = shortTipo(tipo); b.font = { size: 10 };
      ['T1', 'T2', 'T3'].forEach((code, k) => {
        const v = stats.tipoTurno.get(tipo + '\u0000' + code) || 0;
        const c = ws.getCell(r, 19 + k);
        c.value = { formula: `COUNTIFS(SEMMOV!$J:$J,$Q${r},SEMMOV!$N:$N,"${code}")`, result: v };
        c.numFmt = '#,##0'; c.font = { size: 10 }; c.alignment = { horizontal: 'center' };
      });
    });
    const tfirst = th + 1, tlast = th + tipos.length;

    // cartões de indicadores (linhas 4-6), 7 cartões de 2 colunas
    const rng = `$R$${first}:$R$${last}`;
    const cards = [
      { label: 'Total de pedidos', f: 'COUNTA(SEMMOV!A:A)-1', v: total, fmt: '#,##0', pct: false, color: INK },
      { label: '1 dia corrido', f: 'COUNTIFS(SEMMOV!$O:$O,1)', v: cnt((d) => d === 1), fmt: '#,##0', pct: true, color: INK },
      { label: '2 dias ou mais', f: 'COUNTIFS(SEMMOV!$O:$O,">=2")', v: cnt((d) => d >= 2), fmt: '#,##0', pct: true, color: RED },
      { label: '5 dias ou mais', f: 'COUNTIFS(SEMMOV!$O:$O,">=5")', v: cnt((d) => d >= 5), fmt: '#,##0', pct: true, color: RED },
      { label: 'ME (média por dia)', f: `AVERAGE(${rng})`, v: media, fmt: '#,##0', pct: false, color: INK, note: 'por faixa de dias' },
      { label: 'MED (mediana por dia)', f: `MEDIAN(${rng})`, v: mediana, fmt: '#,##0', pct: false, color: BLUE, note: 'por faixa de dias' },
      { label: 'Maior tempo parado', f: 'MAX(SEMMOV!$O:$O)', v: dias.length ? dias[dias.length - 1] : 0, fmt: '0" dias"', pct: false, color: INK, note: 'pedido mais antigo' },
    ];
    ws.getRow(3).height = 10; ws.getRow(4).height = 22; ws.getRow(5).height = 42; ws.getRow(6).height = 20; ws.getRow(7).height = 10;
    cards.forEach((cd, i) => {
      const c1 = 2 + i * 2, c2 = c1 + 1;
      [4, 5, 6].forEach((r) => { ws.mergeCells(r, c1, r, c2); for (let c = c1; c <= c2; c++) { ws.getCell(r, c).fill = fill('FFF4F6F9'); } });
      for (let r = 4; r <= 6; r++) for (let c = c1; c <= c2; c++) ws.getCell(r, c).border = {
        top: r === 4 ? thin : undefined, bottom: r === 6 ? thin : undefined, left: c === c1 ? thin : undefined, right: c === c2 ? thin : undefined };
      const l = ws.getCell(4, c1); l.value = cd.label; l.font = { size: 11, bold: true, color: { argb: 'FF5F6E7C' } }; l.alignment = { horizontal: 'center', vertical: 'middle' };
      const v = ws.getCell(5, c1); v.value = { formula: cd.f, result: cd.v }; v.numFmt = cd.fmt; v.font = { size: 28, bold: true, color: { argb: 'FF' + cd.color } }; v.alignment = { horizontal: 'center', vertical: 'middle' };
      const nrow = ws.getCell(6, c1);
      if (cd.pct) { nrow.value = { formula: `IF($B$5=0,0,${colLetter(c1)}5/$B$5)`, result: total ? cd.v / total : 0 }; nrow.numFmt = '0.0%" do total"'; }
      else { nrow.value = cd.note || ' '; }
      nrow.font = { size: 10, color: { argb: 'FF5F6E7C' } }; nrow.alignment = { horizontal: 'center', vertical: 'middle' };
    });

    // tabela "O que aconteceu?" (I:N, linhas 30+)
    const tr0 = 30;
    for (let r = 8; r <= 62; r++) ws.getRow(r).height = 20;
    const hh = ws.getCell(tr0 - 1, 9); hh.value = 'O que aconteceu? (última operação por turno)'; hh.font = { size: 15, bold: true };
    ws.getRow(tr0 - 1).height = 26;
    ws.mergeCells(tr0, 9, tr0, 12);
    [[9, 'O que aconteceu?'], [13, 'Quantidade'], [14, '%']].forEach(([c, h]) => {
      const cell = ws.getCell(tr0, c); cell.value = h; cell.font = { bold: true, size: 13, color: { argb: 'FFFFFFFF' } };
      cell.alignment = { horizontal: c === 9 ? 'left' : 'center', vertical: 'middle' };
    });
    for (let c = 9; c <= 14; c++) ws.getCell(tr0, c).fill = fill('FF' + INK);
    ws.getRow(tr0).height = 28;
    let r = tr0 + 1;
    const totalRow = tr0 + 1 + tipos.length * 4;
    const parentRows = [], subRows = [];
    tipos.forEach(([tipo, count], idx) => {
      const pr = r; parentRows.push(pr);
      ws.mergeCells(pr, 9, pr, 12);
      const a = ws.getCell(pr, 9); a.value = tipo; a.font = { bold: true, size: 13 }; a.alignment = { vertical: 'middle' };
      const b = ws.getCell(pr, 13); b.value = { formula: `COUNTIFS(SEMMOV!$J:$J,$I${pr})`, result: count }; b.numFmt = '#,##0'; b.font = { bold: true, size: 14 }; b.alignment = { horizontal: 'center', vertical: 'middle' };
      const c = ws.getCell(pr, 14); c.value = { formula: `IF($M$${totalRow}=0,0,M${pr}/$M$${totalRow})`, result: total ? count / total : 0 }; c.numFmt = '0.00%'; c.font = { bold: true, size: 13 }; c.alignment = { horizontal: 'center', vertical: 'middle' };
      ws.getRow(pr).height = 24;
      if (idx % 2 === 1) for (let k = 9; k <= 14; k++) ws.getCell(pr, k).fill = fill('FFF4F6F9');
      r++;
      TURNOS.forEach(([code, label]) => {
        const sr = r; subRows.push(sr);
        ws.mergeCells(sr, 9, sr, 12);
        const v = stats.tipoTurno.get(tipo + '\u0000' + code) || 0;
        const sa = ws.getCell(sr, 9); sa.value = '      ↳ ' + label; sa.font = { size: 12, color: { argb: 'FF1C2733' } }; sa.alignment = { vertical: 'middle' };
        const sb = ws.getCell(sr, 13); sb.value = { formula: `COUNTIFS(SEMMOV!$J:$J,$I$${pr},SEMMOV!$N:$N,"${code}")`, result: v }; sb.numFmt = '#,##0'; sb.font = { size: 12 }; sb.alignment = { horizontal: 'center', vertical: 'middle' };
        const sc = ws.getCell(sr, 14); sc.value = { formula: `IF($M$${totalRow}=0,0,M${sr}/$M$${totalRow})`, result: total ? v / total : 0 }; sc.numFmt = '0.00%'; sc.font = { size: 12 }; sc.alignment = { horizontal: 'center', vertical: 'middle' };
        for (let k = 9; k <= 14; k++) ws.getCell(sr, k).fill = fill('FFFFF3B0');
        r++;
      });
    });
    ws.mergeCells(totalRow, 9, totalRow, 12);
    const ta = ws.getCell(totalRow, 9); ta.value = 'Total';
    const tb = ws.getCell(totalRow, 13); tb.value = { formula: parentRows.length ? `SUM(${parentRows.map((p) => 'M' + p).join(',')})` : '0', result: total }; tb.numFmt = '#,##0';
    const tc = ws.getCell(totalRow, 14); tc.value = { formula: `IF(M${totalRow}=0,0,M${totalRow}/M${totalRow})`, result: total ? 1 : 0 }; tc.numFmt = '0.00%';
    for (let k = 9; k <= 14; k++) {
      const c = ws.getCell(totalRow, k); c.fill = fill('FF' + INK); c.font = { bold: true, size: 14, color: { argb: 'FFFFFFFF' } };
      c.alignment = { horizontal: k === 9 ? 'left' : 'center', vertical: 'middle' };
    }
    ws.getRow(totalRow).height = 28;
    const refOf = (rows) => rows.map((x) => 'M' + x).join(' ');
    if (parentRows.length) ws.addConditionalFormatting({ ref: refOf(parentRows), rules: [{ type: 'dataBar', priority: 1, cfvo: [{ type: 'num', value: 0 }, { type: 'max' }], color: { argb: 'FF9CCBFF' }, gradient: false, border: false }] });
    if (subRows.length) ws.addConditionalFormatting({ ref: refOf(subRows), rules: [{ type: 'dataBar', priority: 2, cfvo: [{ type: 'num', value: 0 }, { type: 'max' }], color: { argb: 'FFFFC94D' }, gradient: false, border: false }] });

    const note = ws.getCell(totalRow + 2, 9);
    note.value = 'Turnos pelo horário da última operação: T1 06h–14h, T2 14h–22h, T3 22h–06h.';
    note.font = { size: 10, italic: true, color: { argb: 'FF5F6E7C' } };

    // posições dos gráficos
    const i1 = dias.findIndex((d) => d >= 2);
    const charts = [];
    charts.push({
      kind: 'dias', legend: true, title: 'Pedidos por dias corridos sem movimentação', anchor: [1, 7, 8, 27],
      cats: { ref: `Dashboard!$Q$${first}:$Q$${last}`, arr: dias, num: true, fmt: '00' },
      series: [
        { type: 'bar', name: 'Quantidade', nameRef: `Dashboard!$R$${hr}`, color: RED, ref: `Dashboard!$R$${first}:$R$${last}`, arr: qty, labels: 'all', whiteBg: true },
        { type: 'line', name: 'ME (média): ' + Math.round(media).toLocaleString('pt-BR'), nameRef: `Dashboard!$S$${hr}`, color: INK, ref: `Dashboard!$S$${first}:$S$${last}`, arr: dias.map(() => media), labels: 'none' },
        { type: 'line', name: 'MED (mediana): ' + Math.round(mediana).toLocaleString('pt-BR'), nameRef: `Dashboard!$T$${hr}`, color: BLUE, ref: `Dashboard!$T$${first}:$T$${last}`, arr: dias.map(() => mediana), labels: 'none' },
      ],
    });
    if (i1 >= 0 && i1 < dias.length) {
      const f2 = first + i1;
      charts.push({
        kind: 'dias2', title: 'Zoom: pedidos com 2 dias ou mais sem movimentação', anchor: [8, 7, 15, 27],
        cats: { ref: `Dashboard!$Q$${f2}:$Q$${last}`, arr: dias.slice(i1), num: true, fmt: '00' },
        series: [{ type: 'bar', name: 'Quantidade', nameRef: `Dashboard!$R$${hr}`, color: RED, ref: `Dashboard!$R$${f2}:$R$${last}`, arr: qty.slice(i1), labels: 'all' }],
      });
    }
    if (tipos.length) {
      charts.push({
        kind: 'turnos', title: 'Última operação por turno', anchor: [1, 28, 8, 52], legend: true,
        cats: { ref: `Dashboard!$R$${tfirst}:$R$${tlast}`, arr: tipos.map(([tp]) => shortTipo(tp)), num: false },
        series: ['T1', 'T2', 'T3'].map((code, k) => ({
          type: 'bar', name: code, nameRef: `Dashboard!$${colLetter(19 + k)}$${th}`, color: TURNO_COLORS[code],
          ref: `Dashboard!$${colLetter(19 + k)}$${tfirst}:$${colLetter(19 + k)}$${tlast}`,
          arr: tipos.map(([tp]) => stats.tipoTurno.get(tp + '\u0000' + code) || 0), labels: 'all',
        })),
      });
    }
    ws.pageSetup.printArea = `A1:O${totalRow + 3}`;
    return { charts };
  }

  // ---------- gráficos (XML) ----------
  function txPr(sz, bold, color) {
    return `<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="${sz}" b="${bold ? 1 : 0}"><a:solidFill><a:srgbClr val="${color || INK}"/></a:solidFill></a:defRPr></a:pPr><a:endParaRPr lang="pt-BR"/></a:p></c:txPr>`;
  }
  const pts = (arr) => arr.map((v, i) => `<c:pt idx="${i}"><c:v>${esc(v)}</c:v></c:pt>`).join('');
  function catXml(c) {
    return c.num
      ? `<c:cat><c:numRef><c:f>${c.ref}</c:f><c:numCache><c:formatCode>${c.fmt || 'General'}</c:formatCode><c:ptCount val="${c.arr.length}"/>${pts(c.arr)}</c:numCache></c:numRef></c:cat>`
      : `<c:cat><c:strRef><c:f>${c.ref}</c:f><c:strCache><c:ptCount val="${c.arr.length}"/>${pts(c.arr)}</c:strCache></c:strRef></c:cat>`;
  }
  const valXml = (s) => `<c:val><c:numRef><c:f>${s.ref}</c:f><c:numCache><c:formatCode>#,##0</c:formatCode><c:ptCount val="${s.arr.length}"/>${pts(s.arr)}</c:numCache></c:numRef></c:val>`;
  const txXml = (s) => `<c:tx><c:strRef><c:f>${s.nameRef}</c:f><c:strCache><c:ptCount val="1"/><c:pt idx="0"><c:v>${esc(s.name)}</c:v></c:pt></c:strCache></c:strRef></c:tx>`;
  const flags = (v, ser) => `<c:showLegendKey val="0"/><c:showVal val="${v}"/><c:showCatName val="0"/><c:showSerName val="${ser}"/><c:showPercent val="0"/><c:showBubbleSize val="0"/>`;
  function labelsXml(s, n) {
    const sp = (white) => `<c:spPr>${white ? '<a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill>' : '<a:noFill/>'}<a:ln><a:noFill/></a:ln></c:spPr>`;
    if (s.labels === 'all') {
      return `<c:dLbls><c:numFmt formatCode="#,##0" sourceLinked="0"/>${sp(s.whiteBg)}${txPr(1300, true, INK)}<c:dLblPos val="outEnd"/>${flags(1, 0)}</c:dLbls>`;
    }
    if (s.labels === 'last') {
      return `<c:dLbls><c:dLbl><c:idx val="${n - 1}"/><c:numFmt formatCode="#,##0" sourceLinked="0"/>${sp(true)}${txPr(1300, true, s.color)}<c:dLblPos val="t"/>${flags(1, 1)}<c:separator>: </c:separator></c:dLbl>${sp(false)}${flags(0, 0)}</c:dLbls>`;
    }
    return '';
  }
  function serXml(s, idx, n) {
    if (s.type === 'bar') {
      return `<c:ser><c:idx val="${idx}"/><c:order val="${idx}"/>${txXml(s)}<c:spPr><a:solidFill><a:srgbClr val="${s.color}"/></a:solidFill></c:spPr><c:invertIfNegative val="0"/>${labelsXml(s, n)}__CAT__${valXml(s)}</c:ser>`;
    }
    return `<c:ser><c:idx val="${idx}"/><c:order val="${idx}"/>${txXml(s)}<c:spPr><a:ln w="31750" cap="flat"><a:solidFill><a:srgbClr val="${s.color}"/></a:solidFill><a:prstDash val="sysDash"/><a:round/></a:ln></c:spPr><c:marker><c:symbol val="none"/></c:marker>${labelsXml(s, n)}__CAT__${valXml(s)}<c:smooth val="0"/></c:ser>`;
  }
  function chartXml(ch) {
    const n = ch.cats.arr.length;
    const cat = catXml(ch.cats);
    const bars = [], lines = [];
    ch.series.forEach((s, i) => (s.type === 'bar' ? bars : lines).push(serXml(s, i, n).replace('__CAT__', cat)));
    const title = `<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1500" b="1"><a:solidFill><a:srgbClr val="${INK}"/></a:solidFill></a:defRPr></a:pPr><a:r><a:rPr lang="pt-BR" sz="1500" b="1"><a:solidFill><a:srgbClr val="${INK}"/></a:solidFill></a:rPr><a:t>${esc(ch.title)}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title>`;
    const barChart = bars.length ? `<c:barChart><c:barDir val="col"/><c:grouping val="clustered"/><c:varyColors val="0"/>${bars.join('')}<c:gapWidth val="${ch.series.filter((s) => s.type === 'bar').length > 1 ? 60 : 55}"/><c:axId val="111111111"/><c:axId val="222222222"/></c:barChart>` : '';
    const lineChart = lines.length ? `<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>${lines.join('')}<c:marker val="1"/><c:axId val="111111111"/><c:axId val="222222222"/></c:lineChart>` : '';
    const legend = ch.legend ? `<c:legend><c:legendPos val="b"/><c:overlay val="0"/>${txPr(1200, true)}</c:legend>` : '';
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><c:roundedCorners val="0"/><c:chart>${title}<c:autoTitleDeleted val="0"/><c:plotArea><c:layout/>${barChart}${lineChart}<c:catAx><c:axId val="111111111"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="b"/><c:numFmt formatCode="${ch.cats.num ? '00' : 'General'}" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr><a:ln w="19050"><a:solidFill><a:srgbClr val="${INK}"/></a:solidFill></a:ln></c:spPr>${txPr(1300, true)}<c:crossAx val="222222222"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx><c:valAx><c:axId val="222222222"/><c:scaling><c:orientation val="minMax"/><c:min val="0"/></c:scaling><c:delete val="1"/><c:axPos val="l"/><c:numFmt formatCode="#,##0" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="111111111"/><c:crosses val="autoZero"/><c:crossBetween val="between"/></c:valAx><c:spPr><a:noFill/></c:spPr></c:plotArea>${legend}<c:plotVisOnly val="0"/><c:dispBlanksAs val="gap"/></c:chart><c:spPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:ln w="9525"><a:solidFill><a:srgbClr val="D9D9D9"/></a:solidFill></a:ln></c:spPr></c:chartSpace>`;
  }

  async function injectCharts(buffer, charts) {
    const zip = await JSZip.loadAsync(buffer);
    const wbXml = await zip.file('xl/workbook.xml').async('string');
    const relsXml = await zip.file('xl/_rels/workbook.xml.rels').async('string');
    const sm = wbXml.match(/<sheet [^>]*name="Dashboard"[^>]*r:id="([^"]+)"/) || wbXml.match(/<sheet [^>]*r:id="([^"]+)"[^>]*name="Dashboard"/);
    if (!sm) throw new Error('Aba Dashboard não encontrada');
    const rel = relsXml.match(new RegExp(`<Relationship [^>]*Id="${sm[1]}"[^>]*>`))[0];
    const target = rel.match(/Target="([^"]+)"/)[1].replace(/^\//, '').replace(/^xl\//, '');
    const sheetPath = 'xl/' + target;
    const sheetName = sheetPath.split('/').pop();
    const sheetRelsPath = `xl/worksheets/_rels/${sheetName}.rels`;

    let anchors = '', drels = '', ctOver = '';
    charts.forEach((ch, i) => {
      const k = i + 1;
      zip.file(`xl/charts/chart${k}.xml`, chartXml(ch));
      const [c0, r0, c1, r1] = ch.anchor;
      anchors += `<xdr:twoCellAnchor><xdr:from><xdr:col>${c0}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${r0}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:to><xdr:col>${c1}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${r1}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to><xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${k + 1}" name="Gráfico ${k}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="rId${k}"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>`;
      drels += `<Relationship Id="rId${k}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="../charts/chart${k}.xml"/>`;
      ctOver += `<Override PartName="/xl/charts/chart${k}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>`;
    });
    zip.file('xl/drawings/drawing1.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">${anchors}</xdr:wsDr>`);
    zip.file('xl/drawings/_rels/drawing1.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${drels}</Relationships>`);

    const drawRel = '<Relationship Id="rIdDash1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/>';
    const existing = zip.file(sheetRelsPath);
    if (existing) zip.file(sheetRelsPath, (await existing.async('string')).replace('</Relationships>', drawRel + '</Relationships>'));
    else zip.file(sheetRelsPath, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${drawRel}</Relationships>`);

    let sx = await zip.file(sheetPath).async('string');
    if (!/xmlns:r=/.test(sx.slice(0, 600))) sx = sx.replace('<worksheet ', '<worksheet xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ');
    const tag = '<drawing r:id="rIdDash1"/>';
    // o elemento <drawing> vem logo depois de pageMargins/pageSetup/headerFooter (antes de tableParts/extLst do nível da planilha)
    let at = -1;
    const re = /<(pageMargins|pageSetup|headerFooter|rowBreaks|colBreaks|ignoredErrors)\b[^>]*?(\/>|>[\s\S]*?<\/\1>)/g;
    let mm;
    while ((mm = re.exec(sx))) at = mm.index + mm[0].length;
    if (at < 0) at = sx.lastIndexOf('</worksheet>');
    sx = sx.slice(0, at) + tag + sx.slice(at);
    zip.file(sheetPath, sx);

    let ct = await zip.file('[Content_Types].xml').async('string');
    ct = ct.replace('</Types>', '<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>' + ctOver + '</Types>');
    zip.file('[Content_Types].xml', ct);
    return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  }

  /** monitor: registros da API de Monitoramento; reportRecords: registros do Report; mapping: {monitor, report} */
  async function buildWorkbook({ monitor, reportRecords, mapping, now }) {
    const rows = mergeRecords(monitor, reportRecords);
    const wb = new ExcelJS.Workbook();
    wb.creator = 'SemMov JMS';
    // Dashboard primeiro (aba que abre), Pedidos depois
    const stats = buildModelSheets(wb, rows, mapping);
    const dashWs = wb.addWorksheet('Dashboard', { views: [{ showGridLines: false }] });
    const info = buildDashboardSheet(dashWs, stats, now || new Date());
    wb.views = [{ activeTab: 3 }];
    const buf = await wb.xlsx.writeBuffer();
    const out = await injectCharts(buf, info.charts);
    return { bytes: out, rows: rows.length, withReport: rows.filter((x) => x.r).length };
  }


  /** Planilha da visão "recebemos × mandamos": uma Dash geral + uma Dash por grupo (motivo, aging, turno, base, cliente, operador, verificação) + listas limitadas.
   *  Montada por partes (cede a tela entre as abas) para não travar. */
  async function buildVisao(visao) {
    const VV = (typeof require === 'function' && typeof module !== 'undefined') ? require('./semmovvisao.js') : self.SemMovVisao;
    const LIM = 20000, ced = () => new Promise((r) => setTimeout(r, 0));
    const BG = 'FFFFFFFF', CARD = 'FFF4F6F9', CARD2 = 'FFE6ECF3', LINE = 'FFD5DCE5', TXT = 'FF1C2733', MUTED = 'FF5F6E7C', RED = 'FFC8102E', INK = 'FF1E2A38', DF = 'Segoe UI';
    const fl = (a) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb: a } });
    const CORS = { recebido: 'FFC8102E', nosso: 'FFB45309', caminho: 'FF0369A1', nchegou: 'FF7C4DFF', outros: 'FF5F6E7C' };
    const ABA = { recebido: 'Dash · Recebido parado', nosso: 'Dash · Expedido por nós', caminho: 'Dash · A caminho', nchegou: 'Dash · Expedido não chegou', outros: 'Dash · Outros' };
    const a = VV.agregar(visao.mon, visao.base, visao.quando), tot = a.total || 1, pc = (n, d) => (d ? n / d : 0), N = (n) => n.toLocaleString('pt-BR');
    const grupoDe = (m) => VV.classificar(m, visao.base);
    const wb = new ExcelJS.Workbook(); wb.creator = 'Painel CGE';
    // conclusões pacote a pacote vêm na frente: são as abas que explicam o que foi cruzado
    const PN = (typeof require === 'function' && typeof module !== 'undefined') ? require('./semmovpainel.js') : self.SemMovPainel;
    const concluidos = [...(visao.verif || new Map())].filter(([, v]) => v.c).map(([id, v]) => ({ id, c: v.c }));
    if (concluidos.length) PN.abas(wb, concluidos, visao.info);
    const temV = !!(visao.verif && visao.verif.size);

    // ---- helper de Dash: cursor de linhas, seção, cabeçalho e tabela com turnos ----
    function novaDash(nome, titulo, sub, cor) {
      const ws = wb.addWorksheet(nome, { views: [{ showGridLines: false }], properties: { tabColor: { argb: cor || 'FF2E7D5B' } } });
      [2, 62, 13, 13, 13, 13, 13, 13, 2].forEach((w, i) => { ws.getColumn(i + 1).width = w; });
      const st = { r: 10 };
      const put = (ref, v, o = {}) => { const c = ws.getCell(ref); c.value = v; c.font = { name: DF, size: o.size || 10, bold: !!o.bold, italic: !!o.italic, color: { argb: o.color || TXT } };
        if (o.fill) c.fill = fl(o.fill); c.alignment = { horizontal: o.h || 'center', vertical: 'middle', wrapText: !!o.wrap, indent: o.indent || 0 }; if (o.nf) c.numFmt = o.nf; if (o.line) c.border = { bottom: { style: 'thin', color: { argb: LINE } } }; return c; };
      const secao = (t) => { ws.mergeCells('B' + st.r + ':H' + st.r); put('B' + st.r, t, { size: 11, bold: true, fill: CARD2, h: 'left', indent: 1 }); for (let q = 2; q <= 8; q++) { const c = ws.getCell(st.r, q); c.fill = fl(CARD2); c.border = { bottom: { style: 'medium', color: { argb: RED } } }; } ws.getRow(st.r).height = 22; st.r++; };
      const cab = (hs) => { hs.forEach((h, i) => put(String.fromCharCode(66 + i) + st.r, h, { size: 8.5, bold: true, color: MUTED, fill: CARD2, h: i ? 'center' : 'left', indent: i ? 0 : 1, wrap: true })); ws.getRow(st.r).height = 22; st.r++; };
      const linhas = (ls, total) => ls.forEach((l, i) => { l.forEach((v, j) => put(String.fromCharCode(66 + j) + st.r, v, { h: j ? 'center' : 'left', indent: j ? 0 : 1, fill: i % 2 ? CARD2 : CARD, line: true, bold: j === 0, color: j >= 3 && j <= 5 ? ['FF2563EB', 'FFE8930C', 'FF7C4DFF'][j - 3] : TXT, nf: j === 2 ? '0.0%' : '#,##0' })); ws.getRow(st.r).height = 20; st.r++; });
      const bloco = (titulo2, hs, ls) => { if (!ls.length) return; secao(titulo2); cab(hs); linhas(ls); st.r++; };
      // topo
      for (let c = 1; c <= 9; c++) ws.getCell(1, c).fill = fl(cor ? cor : RED);
      ws.mergeCells('B2:H2'); put('B2', titulo, { size: 20, bold: true, h: 'left' });
      ws.mergeCells('B3:H3'); put('B3', sub, { size: 10, color: MUTED, h: 'left' });
      ws.getRow(1).height = 6; ws.getRow(2).height = 36; ws.getRow(3).height = 16;
      return { ws, put, st, bloco, secao, cab, linhas, fechar() { for (let r = 1; r <= st.r + 2; r++) for (let c = 1; c <= 9; c++) { const x = ws.getCell(r, c); if (!x.fill || !x.fill.fgColor) { x.fill = fl(BG); x.font = { name: DF, size: 10, color: { argb: TXT } }; } } } };
    }
    // agrupa itens por chave, com divisão por turno do último bipe
    const agrup = (itens, keyFn, top) => {
      const m = new Map(); itens.forEach((x) => { const k = keyFn(x) || '(vazio)'; const o = m.get(k) || { n: 0, T1: 0, T2: 0, T3: 0 }; o.n++; const d = VV.parse(x.operateTime); if (d) o[VV.turnoDe(d)]++; m.set(k, o); });
      let arr = [...m.entries()].sort((p, q) => q[1].n - p[1].n), rest = null;
      if (top && arr.length > top) { rest = arr.slice(top).reduce((s, [, o]) => ({ n: s.n + o.n, T1: s.T1 + o.T1, T2: s.T2 + o.T2, T3: s.T3 + o.T3 }), { n: 0, T1: 0, T2: 0, T3: 0 }); arr = arr.slice(0, top); }
      const out = arr.map(([k, o]) => [k, o.n, pc(o.n, itens.length), o.T1, o.T2, o.T3]); if (rest) out.push(['Demais (' + (m.size - top) + ')', rest.n, pc(rest.n, itens.length), rest.T1, rest.T2, rest.T3]);
      return out;
    };
    const HD = (t) => [t, 'Pacotes', '% do grupo', 'T1', 'T2', 'T3'];
    const vDe = (m) => (visao.verif && visao.verif.get) ? visao.verif.get(String(m.billcode).trim()) : null;
    const catDe = (m) => VV.categoria(m, vDe(m), visao.base);
    const catRot = (id) => id ? VV.catNome(id) : '';
    const cz = VV.categorizar(visao.mon, visao.verif, visao.base);
    const marcados = visao.mon.filter((m) => VV.marca(m, visao.base));
    const catLinhas = (itens) => VV.CATEGORIAS.map((c) => { const sub = itens.filter((m) => catDe(m) === c.id), o = { T1: 0, T2: 0, T3: 0 }; sub.forEach((m) => { const d = VV.parse(m.operateTime); if (d) o[VV.turnoDe(d)]++; }); return [c.nome, sub.length, pc(sub.length, itens.length), o.T1, o.T2, o.T3]; }).filter((l) => l[1]);
    const probNome = (m) => String(m.problemName || '').replace(/[一-鿿]+/g, '').replace(/\./g, ' ').replace(/\s+/g, ' ').trim();

    // ---- Dash geral ----
    const G0 = novaDash('Dash', 'SEM MOVIMENTAÇÃO · RECEBEMOS × MANDAMOS', visao.base + '  ·  Monitoramento de ' + visao.quando.toLocaleString('pt-BR') + '  ·  ' + N(a.total) + ' pedidos', 'FF2E7D5B');
    const cols = [['B', 'B'], ['C', 'D'], ['E', 'F'], ['G', 'H']];
    const mTot = Object.values(a.marcas).reduce((s, o) => ({ n: s.n + o.n, turno: { T1: s.turno.T1 + o.T1, T2: s.turno.T2 + o.T2, T3: s.turno.T3 + o.T3 } }), { n: 0, turno: { T1: 0, T2: 0, T3: 0 } });
    const gx = (g) => g.id === 'nchegou' ? { n: mTot.n, turno: mTot.turno, maisAntigo: a.grupos.nchegou.maisAntigo } : a.grupos[g.id];
    VV.GRUPOS.slice(0, 4).forEach((g, i) => {
      const [c1, c2] = cols[i], x = gx(g), ws = G0.ws;
      [5, 6, 7, 8].forEach((r) => { if (c1 !== c2) ws.mergeCells(c1 + r + ':' + c2 + r); });
      G0.put(c1 + '5', g.id === 'nchegou' ? 'Expedido, mas não chegou (marca do JMS · quem marcou)' : g.nome, { size: 8.5, bold: true, color: MUTED, fill: CARD, wrap: true });
      G0.put(c1 + '6', x.n, { size: 24, bold: true, color: CORS[g.id], fill: CARD, nf: '#,##0' });
      G0.put(c1 + '7', (pc(x.n, tot) * 100).toFixed(1).replace('.', ',') + '% · mais antigo ' + (x.maisAntigo ? x.maisAntigo + ' d' : '—'), { size: 9, color: MUTED, fill: CARD });
      G0.put(c1 + '8', 'T1 ' + N(x.turno.T1) + ' · T2 ' + N(x.turno.T2) + ' · T3 ' + N(x.turno.T3), { size: 9, bold: true, fill: CARD });
      for (let q = c1.charCodeAt(0); q <= c2.charCodeAt(0); q++) [5, 6, 7, 8].forEach((r) => { ws.getCell(String.fromCharCode(q) + r).fill = fl(CARD); });
    });
    G0.ws.getRow(5).height = 30; G0.ws.getRow(6).height = 40; G0.ws.getRow(7).height = 18; G0.ws.getRow(8).height = 20;
    G0.ws.getCell('B4').value = 'Outros (não se encaixam nos grupos): ' + N(a.grupos.outros.n); G0.ws.getCell('B4').font = { name: DF, size: 9, italic: true, color: { argb: MUTED } };
    if (cz.total) {
      const cn = (id) => cz.cats[id].n, prov = cz.provisorio ? ' (' + N(cz.provisorio) + ' ainda sem verificação pacote a pacote: classificação provisória)' : '';
      const concl = [];
      concl.push('Dos ' + N(cz.total) + ' pacotes com a marca "expedido, mas não chegou": ' + N(cn('A')) + ' foram mandados PARA o CGE e o CGE marcou; ' + N(cn('B')) + ' o CGE mandou e outras bases marcaram; ' + N(cn('D')) + ' o CGE mandou e o próprio CGE marcou; ' + N(cn('C')) + ' são envios de terceiros marcados por outra base; ' + N(cn('E')) + ' sem histórico para dizer quem mandou' + prov + '.');
      if (cn('B')) concl.push('ATENÇÃO CGE: ' + N(cn('B')) + ' pacotes que NÓS expedimos estão parados em outras bases (a cobrança vai para a base que marcou/ficou com o pacote).');
      if (cn('A')) concl.push('ATENÇÃO ENVIO: ' + N(cn('A')) + ' pacotes foram expedidos por outras bases com destino ao CGE e não chegaram (a cobrança vai para quem expediu).');
      const rc = a.grupos.recebido ? a.grupos.recebido.n : 0, nn = a.grupos.nosso ? a.grupos.nosso.n : 0;
      concl.push('Parados no CGE depois de recebidos: ' + N(rc) + ' pacotes (responsabilidade nossa). Expedidos por nós e sem movimento no destino: ' + N(nn) + ' pacotes.');
      G0.secao('CONCLUSÕES AUTOMÁTICAS');
      concl.forEach((t) => { G0.ws.mergeCells('B' + G0.st.r + ':H' + G0.st.r); G0.put('B' + G0.st.r, t, { h: 'left', wrap: true, indent: 1, fill: CARD, line: true }); G0.ws.getRow(G0.st.r).height = 34; G0.st.r++; });
      G0.st.r++;
      G0.bloco('CATEGORIZAÇÃO · quem MANDOU × quem MARCOU "expedido, mas não chegou"', ['Categoria', 'Pacotes', '% das marcas', 'T1', 'T2', 'T3'], catLinhas(marcados));
    }
    G0.bloco('RESUMO · grupo × turno do último bipe', ['Grupo', 'Pacotes', '% total', 'T1', 'T2', 'T3'], VV.GRUPOS.filter((g) => gx(g).n).map((g) => { const x = gx(g); return [g.id === 'nchegou' ? 'Expedido, mas não chegou (marca do JMS · pode sobrepor outros grupos)' : g.nome, x.n, pc(x.n, tot), x.turno.T1, x.turno.T2, x.turno.T3]; }));
    G0.bloco('EXPEDIDO, MAS NÃO CHEGOU · quem marcou (' + N(Object.values(a.marcas).reduce((s, o) => s + o.n, 0)) + ' pacotes com a marca do JMS)', ['Quem marcou / situação', 'Pacotes', '% das marcas', 'T1', 'T2', 'T3'], (() => { const t = Object.values(a.marcas).reduce((s, o) => s + o.n, 0); return Object.entries(a.marcas).sort((p, q) => q[1].n - p[1].n).map(([k, o]) => [k, o.n, pc(o.n, t), o.T1, o.T2, o.T3]); })());
    G0.bloco('MOTIVO · tipo da última operação (todos os grupos)', HD('Motivo'), agrup(visao.mon, (m) => VV.subtipo(m, visao.base), 12));
    G0.bloco('TEMPO SEM MOVIMENTO · aging (todos os grupos)', HD('Faixa'), (() => { const arr = agrup(visao.mon, (m) => VV.faixa(((/Exceed (\d+) day/i.exec(String(m.overType)) || [])[1]) == null ? null : +(/Exceed (\d+) day/i.exec(String(m.overType)))[1]), 0); return VV.FAIXAS.map((f) => arr.find((l) => l[0] === f)).filter(Boolean); })());
    G0.bloco('BASE DO ÚLTIMO BIPE · top 12 (todos os grupos)', HD('Base'), agrup(visao.mon, (m) => m.scanName, 12));
    G0.bloco('CLIENTE · origem do pedido · top 12 (todos os grupos)', HD('Origem'), agrup(visao.mon, (m) => m.orderSourceName || m.abbreviation, 12));
    if (temV) {
      const vs = [...visao.verif.values()], ps = new Map(); vs.forEach((x) => { const k = x.parou ? x.parou + ' → ' + (x.faltou || 'fim') : x.situacao; const o = ps.get(k) || { n: 0, T1: 0, T2: 0, T3: 0 }; o.n++; if (x.turno) o[x.turno]++; ps.set(k, o); });
      G0.bloco('VERIFICAÇÃO PACOTE A PACOTE · onde o processo parou (' + N(vs.length) + ' pacotes · ' + (visao.escopo || '') + ')', ['Parou em → faltou', 'Pacotes', '% verificados', 'T1', 'T2', 'T3'], [...ps.entries()].sort((p, q) => q[1].n - p[1].n).map(([k, o]) => [k, o.n, pc(o.n, vs.length), o.T1, o.T2, o.T3]));
    }
    G0.ws.mergeCells('B' + G0.st.r + ':H' + G0.st.r); G0.put('B' + G0.st.r, 'Cada grupo tem a sua Dash detalhada (abas "Dash · …"). Turno = turno do último bipe (T1 06–14 · T2 14–22 · T3 22–06). O Monitoramento só lista pacotes sob responsabilidade do CGE.', { size: 8.5, italic: true, color: MUTED, h: 'left' });
    G0.fechar(); await ced();

    // ---- Dash por grupo ----
    for (const g of VV.GRUPOS) {
      const eNC = g.id === 'nchegou', marcado = (m) => VV.marca(m, visao.base);
      const itens = eNC ? visao.mon.filter(marcado) : visao.mon.filter((m) => grupoDe(m) === g.id); if (!itens.length) continue;
      const x = eNC ? { n: itens.length, turno: { T1: 0, T2: 0, T3: 0 }, maisAntigo: 0 } : a.grupos[g.id];
      if (eNC) itens.forEach((m) => { const d = VV.parse(m.operateTime), k = /Exceed (\d+) day/i.exec(String(m.overType)); if (d) x.turno[VV.turnoDe(d)]++; if (k && +k[1] > x.maisAntigo) x.maisAntigo = +k[1]; });
      const D = novaDash(ABA[g.id], eNC ? 'EXPEDIDO, MAS NÃO CHEGOU · QUEM MARCOU' : g.nome.toUpperCase(), eNC ? 'Todos os pacotes com a marca "expedido, mas não chegou" do JMS (marcados por outras bases e por nós)  ·  ' + N(itens.length) + ' pacotes' : g.desc + '  ·  ' + N(itens.length) + ' pacotes', CORS[g.id]);
      const c4 = [['B', 'B', 'PACOTES', N(x.n), CORS[g.id]], ['C', 'D', eNC ? '% DO MONITORAMENTO' : '% DO MONITORAMENTO', (pc(x.n, tot) * 100).toFixed(1).replace('.', ',') + '%', TXT], ['E', 'F', 'MAIS ANTIGO', x.maisAntigo ? x.maisAntigo + ' dias' : '—', 'FFB45309'], ['G', 'H', 'TURNO DO ÚLTIMO BIPE', 'T1 ' + N(x.turno.T1) + ' · T2 ' + N(x.turno.T2) + ' · T3 ' + N(x.turno.T3), TXT]];
      c4.forEach(([c1, c2, t, v, col]) => { [5, 6].forEach((r) => { if (c1 !== c2) D.ws.mergeCells(c1 + r + ':' + c2 + r); }); D.put(c1 + '5', t, { size: 8.5, bold: true, color: MUTED, fill: CARD }); D.put(c1 + '6', v, { size: c1 === 'G' ? 12 : 22, bold: true, color: col, fill: CARD }); for (let q = c1.charCodeAt(0); q <= c2.charCodeAt(0); q++) [5, 6].forEach((r) => { D.ws.getCell(String.fromCharCode(q) + r).fill = fl(CARD); }); });
      D.ws.getRow(5).height = 22; D.ws.getRow(6).height = 40;
      if (eNC) {
        const lado = (m) => { const k = marcado(m); return /^(Nós marcamos|Marca do JMS)/.test(k) ? 'Marcado por NÓS (pacote no CGE)' : 'Marcado por OUTRAS bases'; };
        D.bloco('CATEGORIZAÇÃO · quem mandou × quem marcou', ['Categoria', 'Pacotes', '% do grupo', 'T1', 'T2', 'T3'], catLinhas(itens));
        VV.CATEGORIAS.forEach((c) => { const sub = itens.filter((m) => catDe(m) === c.id); if (!sub.length) return;
          D.bloco(c.nome.toUpperCase() + ' · base que registrou (' + N(sub.length) + ')', HD('Base'), agrup(sub, (m) => m.scanName, 10));
          D.bloco(c.nome.toUpperCase() + ' · operador', HD('Operador'), agrup(sub, (m) => m.operateUser, 8));
          D.bloco(c.nome.toUpperCase() + ' · aging', HD('Faixa'), (() => { const arr = agrup(sub, (m) => { const k = /Exceed (\d+) day/i.exec(String(m.overType)); return VV.faixa(k ? +k[1] : null); }, 0); return VV.FAIXAS.map((f) => arr.find((l) => l[0] === f)).filter(Boolean); })()); });
        D.bloco('QUEM MARCOU · lado', HD('Lado'), agrup(itens, lado, 0));
        D.bloco('QUEM MARCOU · situação detalhada', HD('Quem marcou / situação'), agrup(itens, marcado, 0));
        ['Marcado por OUTRAS bases', 'Marcado por NÓS (pacote no CGE)'].forEach((ld) => {
          const sub = itens.filter((m) => lado(m) === ld); if (!sub.length) return;
          D.bloco(ld.toUpperCase() + ' · base que registrou (' + N(sub.length) + ')', HD('Base'), agrup(sub, (m) => m.scanName, 10));
          D.bloco(ld.toUpperCase() + ' · quem registrou (operador / equipamento)', HD('Operador'), agrup(sub, (m) => m.operateUser, 10));
          D.bloco(ld.toUpperCase() + ' · aging', HD('Faixa'), (() => { const arr = agrup(sub, (m) => { const k = /Exceed (\d+) day/i.exec(String(m.overType)); return VV.faixa(k ? +k[1] : null); }, 0); return VV.FAIXAS.map((f) => arr.find((l) => l[0] === f)).filter(Boolean); })());
        });
        if (temV) {
          const se = new Map(); let nv = 0; itens.forEach((m) => { const v = visao.verif.get(String(m.billcode).trim()); if (!v) return; nv++; const k = (v.sentido || '(sem sentido)') + (v.parou ? ' · parou em: ' + v.parou : ''); const o = se.get(k) || { n: 0, T1: 0, T2: 0, T3: 0 }; o.n++; if (v.turno) o[v.turno]++; se.set(k, o); });
          if (nv) D.bloco('SENTIDO · quem enviou (pelo histórico de bipes · ' + N(nv) + ' verificados)', ['Sentido · onde parou', 'Pacotes', '% verificados', 'T1', 'T2', 'T3'], [...se.entries()].sort((p, q) => q[1].n - p[1].n).map(([k, o]) => [k, o.n, pc(o.n, nv), o.T1, o.T2, o.T3]));
        }
      }
      D.bloco('MOTIVO · tipo da última operação', HD('Motivo'), agrup(itens, (m) => VV.subtipo(m, visao.base), 12));
      D.bloco('MOTIVO DO JMS · pacote problemático / tipo de problema', HD('Problema'), agrup(itens.filter((m) => probNome(m)), probNome, 10));
      D.bloco('TEMPO SEM MOVIMENTO · aging', HD('Faixa'), (() => { const arr = agrup(itens, (m) => { const k = /Exceed (\d+) day/i.exec(String(m.overType)); return VV.faixa(k ? +k[1] : null); }, 0); return VV.FAIXAS.map((f) => arr.find((l) => l[0] === f)).filter(Boolean); })());
      D.bloco('BASE DO ÚLTIMO BIPE · top 12', HD('Base'), agrup(itens, (m) => m.scanName, 12));
      D.bloco('PRÓXIMA PARADA · top 10', HD('Próxima parada'), agrup(itens.filter((m) => m.nextStation), (m) => m.nextStation, 10));
      D.bloco('QUEM DEU O ÚLTIMO BIPE · top 12 (operador / equipamento)', HD('Operador'), agrup(itens, (m) => m.operateUser, 12));
      D.bloco('CLIENTE · origem do pedido · top 12', HD('Origem'), agrup(itens, (m) => m.orderSourceName || m.abbreviation, 12));
      D.bloco('TIPO DE PRODUTO', HD('Produto'), agrup(itens, (m) => m.expressTypeName, 8));
      D.bloco('ESTADO DE DESTINO · top 10', HD('Estado'), agrup(itens, (m) => m.receiverProvinceName, 10));
      if (temV) {
        const ps = new Map(), sit = new Map(); let nv = 0;
        itens.forEach((m) => { const v = visao.verif.get(String(m.billcode).trim()); if (!v) return; nv++; const k = v.parou ? v.parou + ' → ' + (v.faltou || 'fim') : v.situacao; const o = ps.get(k) || { n: 0, T1: 0, T2: 0, T3: 0 }; o.n++; if (v.turno) o[v.turno]++; ps.set(k, o); sit.set(v.situacao, (sit.get(v.situacao) || 0) + 1); });
        if (nv) {
          D.bloco('VERIFICAÇÃO PACOTE A PACOTE · onde o processo parou (' + N(nv) + ' verificados)', ['Parou em → faltou', 'Pacotes', '% verificados', 'T1', 'T2', 'T3'], [...ps.entries()].sort((p, q) => q[1].n - p[1].n).map(([k, o]) => [k, o.n, pc(o.n, nv), o.T1, o.T2, o.T3]));
          D.bloco('VERIFICAÇÃO · situação encontrada', ['Situação', 'Pacotes', '% verificados'], [...sit.entries()].sort((p, q) => q[1] - p[1]).map(([k, n]) => [k, n, pc(n, nv)]));
        }
      }
      D.fechar(); await ced();
    }

    // ---- listas ----
    const HEAD = ['Remessa', 'Base do último bipe', 'Tipo da última operação', 'Sub-tipo', 'Operador', 'Último bipe', 'Turno', 'Aging (dias)', 'Próxima parada', 'Origem do pedido', 'Nome fantasia', 'Tipo de produto', 'Problema (JMS)', 'Marca expedido-não-chegou (quem marcou)', 'Categoria (quem mandou × quem marcou)'];
    const VH = ['Sentido (quem enviou)', 'Situação (pacote a pacote)', 'Quem (CGE)', 'Quando', 'Turno (verif.)', 'Operação', 'Destino', 'Horas parado', 'Movimento depois (base)', 'Movimento depois (quando)', 'Parou em', 'Faltou', 'Chegada (quem · quando)', 'Descarga (quem · quando)', 'Ensacado (quem · quando)', 'Carregado (quem · quando)', 'Expedido (quem · quando)'];
    const ETP = (v) => ['chegada', 'descarga', 'lote', 'carregamento', 'expedicao'].map((k) => { const e = v.etapas && v.etapas[k]; return e ? (e.quem || '?') + ' · ' + (e.quando ? e.quando.toLocaleString('pt-BR') : '') + ' · ' + e.turno : ''; });
    const LW = [18, 16, 30, 30, 26, 19, 8, 10, 16, 16, 22, 12, 30, 34, 46, 30, 24, 19, 10, 28, 24, 12, 18, 19, 30, 34, 34, 34, 34, 34, 34];
    const lista = async (nome, grupo, cor, lim) => {
      const ws = wb.addWorksheet(nome, { views: [{ state: 'frozen', ySplit: 1 }], properties: { tabColor: { argb: cor } } });
      const hs = temV ? HEAD.concat(VH) : HEAD; ws.addRow(hs); const h = ws.getRow(1); h.height = 30;
      hs.forEach((t, i) => { const c = h.getCell(i + 1); c.font = { name: DF, bold: true, color: { argb: 'FFFFFFFF' }, size: 10 }; c.fill = fl(i >= HEAD.length ? 'FF0369A1' : INK); c.alignment = { vertical: 'middle', wrapText: true }; ws.getColumn(i + 1).width = LW[i] || 16; });
      const itens = visao.mon.filter((m) => (grupo === 'nchegou' ? !!VV.marca(m, visao.base) : grupoDe(m) === grupo)).sort((p, q) => String(p.operateTime || '').localeCompare(String(q.operateTime || ''))).slice(0, lim || LIM);
      for (let i = 0; i < itens.length; i++) {
        const m = itens[i], d = VV.parse(m.operateTime), v = temV ? visao.verif.get(String(m.billcode).trim()) : null, ag = /Exceed (\d+) day/i.exec(String(m.overType));
        const lin = [String(m.billcode).trim(), m.scanName || '', m.operateType || '', VV.subtipo(m, visao.base), m.operateUser || '', d, d ? VV.turnoDe(d) : '', ag ? +ag[1] : null, m.nextStation || '', m.orderSourceName || '', m.abbreviation || '', m.expressTypeName || '', probNome(m), VV.marca(m, visao.base), catRot(catDe(m))];
        if (temV) lin.push(...(v ? [v.sentido || '', v.situacao, v.quem || '', v.quando || null, v.turno || '', v.operacao || '', v.destino || '', v.horasParado === '' ? null : v.horasParado, v.depoisBase || '', v.depoisQuando || '', v.parou || '', v.faltou || ''].concat(ETP(v)) : ['', '(não verificado)', '', null, '', '', '', null, '', '', '', '', '', '', '', '', '']));
        const row = ws.addRow(lin); row.getCell(6).numFmt = 'dd/mm/yyyy hh:mm:ss'; if (temV) row.getCell(18).numFmt = 'dd/mm/yyyy hh:mm:ss';
        if (i % 2000 === 1999) await ced();
      }
      ws.autoFilter = { from: 'A1', to: { row: 1, column: hs.length } };
    };
    for (const [g, nome, cor, lim] of [['recebido', 'Recebido parado', 'FFC8102E'], ['nosso', 'Expedido por nós', 'FFB45309'], ['nchegou', 'Expedido não chegou (marca JMS)', 'FF7C4DFF'], ['caminho', 'A caminho de nós', 'FF0369A1', 3000], ['outros', 'Outros', 'FF5F6E7C']]) {
      if (a.grupos[g].n || (g === 'nchegou' && visao.mon.some((m) => VV.marca(m, visao.base)))) { await lista(nome, g, cor, lim); await ced(); }
    }
    if (temV && visao.escopo && /lista/i.test(visao.escopo)) {
      const ws = wb.addWorksheet('Lista verificada', { views: [{ state: 'frozen', ySplit: 1 }], properties: { tabColor: { argb: 'FF1F6F4A' } } });
      const hs = ['Remessa'].concat(VH); ws.addRow(hs); hs.forEach((t, i) => { const c = ws.getRow(1).getCell(i + 1); c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = fl(INK); ws.getColumn(i + 1).width = i === 0 ? 20 : 24; });
      [...visao.verif.entries()].forEach(([id, v]) => ws.addRow([id, v.sentido || '', v.situacao, v.quem || '', v.quando || null, v.turno || '', v.operacao || '', v.destino || '', v.horasParado === '' ? null : v.horasParado, v.depoisBase || '', v.depoisQuando || '', v.parou || '', v.faltou || ''].concat(ETP(v))));
    }
    // ---- BASE: todos os campos do Monitoramento + classificação ----
    if (!(visao.report && visao.mapping)) { const ws = wb.addWorksheet('BASE (Monitoramento)', { views: [{ state: 'frozen', ySplit: 1 }], properties: { tabColor: { argb: 'FF5F6E7C' } } });
      const ks = [...visao.mon.reduce((st, m) => { Object.keys(m).forEach((k) => st.add(k)); return st; }, new Set())].filter((k) => !/^_/.test(k));
      const hs = ['Remessa', 'Grupo', 'Sub-tipo', 'Turno do último bipe', 'Aging (dias)', 'Marca expedido-não-chegou', 'Categoria'].concat(ks.filter((k) => k !== 'billcode'));
      ws.addRow(hs); hs.forEach((t, i) => { const c = ws.getRow(1).getCell(i + 1); c.font = { name: DF, bold: true, color: { argb: 'FFFFFFFF' }, size: 10 }; c.fill = fl(INK); c.alignment = { vertical: 'middle', wrapText: true }; ws.getColumn(i + 1).width = i < 7 ? 26 : 20; }); ws.getRow(1).height = 28;
      for (let i = 0; i < visao.mon.length; i++) { const m = visao.mon[i], d = VV.parse(m.operateTime), ag = /Exceed (\d+) day/i.exec(String(m.overType));
        ws.addRow([String(m.billcode).trim(), grupoDe(m), VV.subtipo(m, visao.base), d ? VV.turnoDe(d) : '', ag ? +ag[1] : null, VV.marca(m, visao.base), catRot(catDe(m))].concat(ks.filter((k) => k !== 'billcode').map((k) => { const v = m[k]; return v == null ? '' : (typeof v === 'object' ? JSON.stringify(v) : v); })));
        if (i % 3000 === 2999) await ced(); }
      ws.autoFilter = { from: 'A1', to: { row: 1, column: hs.length } }; }
    // ---- GERALZÃO (modelo anterior): Dashboard de dias parados + BASE, NF e SEMMOV cruzados com o Report ----
    if (visao.report && visao.mapping) {
      await ced();
      const rowsG = mergeRecords(visao.mon, visao.report);
      const st = buildModelSheets(wb, rowsG, visao.mapping); await ced();
      const dw = wb.addWorksheet('Dashboard', { views: [{ showGridLines: false }], properties: { tabColor: { argb: 'FF1E2A38' } } });
      const info = buildDashboardSheet(dw, st, visao.quando || new Date()); dw.orderNo = 1.5; dw.eachRow({ includeEmpty: false }, (row) => row.eachCell((c) => { if (!c.font || !c.font.name) c.font = Object.assign({}, c.font || {}, { name: 'Segoe UI' }); })); // gráficos de dias parados e de turno logo depois da Dash
      wb.views = [{ activeTab: 0 }];
      const buf = await wb.xlsx.writeBuffer(); await ced();
      return injectCharts(buf, info.charts);
    }
    return wb.xlsx.writeBuffer();
  }

  return { buildVisao, buildWorkbook, mergeRecords, parseDT, agingDays, turnoOf };
});
