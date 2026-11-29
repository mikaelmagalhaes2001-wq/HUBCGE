'use strict';
/* Gera a planilha FBR_ddmm.xlsx no formato do modelo: TDG (2 tabelas dinâmicas + gráfico), Resultado (A:AG com fórmula de Turno) e Por colaborador. */
(function (root) {
  const TPL = (typeof module !== 'undefined' && module.exports) ? require('./template.js') : root.FBR_TEMPLATE;
  const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const NSR = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/';
  const HEAD = ['Número da Remessa', 'Pedidos', '3 Segmentos', 'Código da Regional', 'Nome da regional', 'Código SC', 'Nome SC',
    'Horário do bipe de descarga do veículo recebido', 'Última parada', 'ID Viagem do veículo recebido', 'Operador da descarga do veículo recebido',
    'Horário do bipe de carregamento para expedição', 'Próxima parada', '装车发件业务', 'Código do cliente', 'Nome do cliente',
    'Horário do bip de pacotes problemáticos', '问题件扫描编码', '问题件扫描名称', '下一站扫描时间',
    'ID - Origem p/ CGE', 'Base Origem (carregamento)', 'Data/Hora Carregamento Origem', 'Lote Origem', 'Operador Carregamento Origem',
    'Classificação ID', 'Deslacre CGE', 'Chegada CGE', 'Fim Descarga CGE', 'Linha da Viagem', 'Origem do Trecho', 'Placa', 'Turno'];
  const EXTRA = ['Cruzamento', 'Hub intermediário', 'ID Viagem CGE (cruzada)', 'Observação do cruzamento'];
  const SEM_INFO = 'Sem informação', EM_TRANSITO = 'Em trânsito (sem chegada)';
  const WIDTHS = [20, 10, 18, 21, 19, 12, 10, 50, 16, 32, 43, 49, 17, 45, 20, 53, 42, 10, 10, 22, 21, 29, 32, 16, 38, 19, 22, 22, 22, 23, 19, 10, 14.44140625];

  const col = i => { let s = ''; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  const esc = v => String(v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const txt = v => (v === null || v === undefined) ? '' : String(v);
  const sCell = (ref, v, s) => `<c r="${ref}"${s !== undefined ? ` s="${s}"` : ''} t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
  const nCell = (ref, v, s) => `<c r="${ref}"${s !== undefined ? ` s="${s}"` : ''}><v>${v}</v></c>`;
  const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

  // ---------- turno (mesma fórmula do modelo; com os 3 turnos padrão fica idêntica) ----------
  function turnosNorm(turnos) {
    const l = (turnos && turnos.length ? turnos : [{ nome: 'T1', inicio: '06:00' }, { nome: 'T2', inicio: '14:00' }, { nome: 'T3', inicio: '22:00' }])
      .map(t => { const [h, m] = String(t.inicio).split(':').map(Number); return { nome: t.nome, h: h || 0, m: m || 0, seg: (h || 0) * 3600 + (m || 0) * 60 }; });
    return l.sort((a, b) => a.seg - b.seg);
  }
  // Hora que define o turno: Deslacre CGE (AA) -> Fim Descarga (AC) -> Chegada CGE (AB) -> bipe de descarga (H). Sem nenhum: "Em trânsito (sem chegada)" se tem viagem, senão "Sem informação".
  // Viagens de hoje ainda sem deslacre caem nas horas seguintes em vez de "Sem informação".
  const REF_TURNO = [26, 28, 27, 7];
  const refHora = row => { for (const i of REF_TURNO) { const v = txt(row[i]); if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}/.test(v)) return v; } return ''; };
  function formulaTurno(r, turnos) {
    const l = turnosNorm(turnos); const q = s => '"' + String(s).replace(/"/g, '""') + '"';
    const ref = REF_TURNO.slice().reverse().reduce((acc, i) => `IF(${col(i)}${r}<>"",${col(i)}${r},${acc})`, '""');
    const t = `VALUE(MID(${ref},12,8))`;
    let f = q(l[l.length - 1].nome);
    for (let i = l.length - 2; i >= 0; i--) f = `IF(AND(${t}>=TIME(${l[i].h},${l[i].m},0),${t}<TIME(${l[i + 1].h},${l[i + 1].m},0)),${q(l[i].nome)},${f})`;
    return `IF(${ref}="",IF(U${r}="",${q(SEM_INFO)},${q(EM_TRANSITO)}),${f})`;
  }
  function valorTurno(aa, turnos) {
    const linha = Array.isArray(aa) ? aa : null; aa = linha ? refHora(linha) : txt(aa);
    if (!aa) return linha && txt(linha[20]) ? EM_TRANSITO : SEM_INFO;
    const m = aa.substring(11, 19).match(/^(\d{2}):(\d{2}):(\d{2})$/); if (!m) return SEM_INFO;
    const seg = +m[1] * 3600 + +m[2] * 60 + +m[3]; const l = turnosNorm(turnos);
    for (let i = 0; i < l.length - 1; i++) if (seg >= l[i].seg && seg < l[i + 1].seg) return l[i].nome;
    return l[l.length - 1].nome;
  }

  // ---------- aba Resultado ----------
  function sheetResultado(rows, turnos, turnoVals) {
    const n = rows.length; const last = n + 1;
    let x = XML + `<worksheet xmlns="${NS}" xmlns:r="${NSR}"><dimension ref="A1:AK${last}"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="14.4"/><cols>`;
    WIDTHS.forEach((w, i) => { x += `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`; });
    [20, 22, 24, 70].forEach((w, i) => { x += `<col min="${34 + i}" max="${34 + i}" width="${w}" customWidth="1"/>`; });
    x += '</cols><sheetData><row r="1">';
    HEAD.forEach((h, i) => { x += sCell(col(i) + '1', h, i === 32 ? 2 : 1); });
    EXTRA.forEach((h, i) => { x += sCell(col(33 + i) + '1', h, 1); });
    x += '</row>';
    rows.forEach((r, k) => {
      const rn = k + 2; x += `<row r="${rn}">`;
      for (let i = 0; i < 32; i++) { const v = txt(r[i]); if (v !== '') x += sCell(col(i) + rn, v); }
      x += `<c r="AG${rn}" t="str"><f>${esc(formulaTurno(rn, turnos))}</f><v>${esc(turnoVals[k])}</v></c>`;
      for (let i = 0; i < 4; i++) { const v = txt(r[32 + i]); if (v !== '') x += sCell(col(33 + i) + rn, v); }
      x += '</row>';
    });
    return x + `</sheetData><autoFilter ref="A1:AF${last}"/><pageMargins left="0.75" right="0.75" top="1" bottom="1" header="0.5" footer="0.5"/></worksheet>`;
  }

  // ---------- aba Por colaborador ----------
  function sheetColab(cols) {
    const last = cols.length + 1; const H = ['Colaborador', 'Viagens', 'Qtd bipagens', 'Tipos de bipagem', 'IDs das viagens'];
    let x = XML + `<worksheet xmlns="${NS}" xmlns:r="${NSR}"><dimension ref="A1:E${last}"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="14.4"/><cols><col min="1" max="1" width="38" customWidth="1"/><col min="2" max="2" width="10" customWidth="1"/><col min="3" max="3" width="15" customWidth="1"/><col min="4" max="4" width="19" customWidth="1"/><col min="5" max="5" width="60" customWidth="1"/></cols><sheetData><row r="1">`;
    H.forEach((h, i) => { x += sCell(col(i) + '1', h, 6); }); x += '</row>';
    cols.forEach((c, k) => { const r = k + 2; x += `<row r="${r}">${sCell('A' + r, c.colab)}${nCell('B' + r, c.nv)}${nCell('C' + r, c.qtd)}${sCell('D' + r, c.tipo)}${sCell('E' + r, c.viagens)}</row>`; });
    return x + `</sheetData><autoFilter ref="A1:E${last}"/><pageMargins left="0.75" right="0.75" top="1" bottom="1" header="0.5" footer="0.5"/></worksheet>`;
  }

  // ---------- cálculo das tabelas dinâmicas ----------
  function pivots(rows, turnoVals) {
    const sh32 = [], sh20 = []; const i32 = new Map(), i20 = new Map(); const cnt32 = new Map(); const cnt20 = new Map();
    const idxOf = (m, arr, k) => { if (!m.has(k)) { m.set(k, arr.length); arr.push(k); } return m.get(k); };
    const rec = rows.map((r, k) => { const t = turnoVals[k], id = txt(r[20]); const a = idxOf(i32, sh32, t), b = idxOf(i20, sh20, id);
      cnt32.set(t, (cnt32.get(t) || 0) + 1); const key = t + '\u0001' + id; cnt20.set(key, (cnt20.get(key) || 0) + 1); return [a, b]; });
    // pivô A: turno por quantidade decrescente
    const A = sh32.map(t => ({ t, n: cnt32.get(t) })).sort((x, y) => y.n - x.n || i32.get(x.t) - i32.get(y.t));
    // pivô B: turno (rótulo crescente) > ID (quantidade decrescente)
    const B = [];
    [...sh32].sort((x, y) => (x < y ? -1 : x > y ? 1 : 0)).forEach(t => {
      B.push({ nivel: 0, label: t, idx: i32.get(t), n: cnt32.get(t) });
      sh20.map(id => ({ id, n: cnt20.get(t + '\u0001' + id) || 0 })).filter(x => x.n > 0).sort((x, y) => y.n - x.n || i20.get(x.id) - i20.get(y.id))
        .forEach(x => B.push({ nivel: 1, label: x.id === '' ? '(vazio)' : x.id, idx: i20.get(x.id), n: x.n }));
    });
    return { sh32, sh20, rec, A, B, total: rows.length, i32, i20 };
  }

  function sheetTDG(P) {
    const cells = {}; const put = (r, c, f) => { (cells[r] = cells[r] || []).push([c, f]); };
    put(3, 'B', sCell('B3', 'Rótulos de Linha', 3)); put(3, 'C', sCell('C3', 'Contagem de Número da Remessa', 5));
    put(3, 'E', sCell('E3', 'Rótulos de Linha', 3)); put(3, 'F', sCell('F3', 'Qtd.', 5));
    P.B.forEach((x, i) => { const r = 4 + i; put(r, 'B', sCell('B' + r, x.label, 4)); put(r, 'C', nCell('C' + r, x.n, 5)); });
    const rb = 4 + P.B.length; put(rb, 'B', sCell('B' + rb, 'Total Geral', 4)); put(rb, 'C', nCell('C' + rb, P.total, 5));
    P.A.forEach((x, i) => { const r = 4 + i; put(r, 'E', sCell('E' + r, x.t, 4)); put(r, 'F', nCell('F' + r, x.n, 5)); });
    const ra = 4 + P.A.length; put(ra, 'E', sCell('E' + ra, 'Total Geral', 4)); put(ra, 'F', nCell('F' + ra, P.total, 5));
    const lastRow = Math.max(rb, ra); const order = ['B', 'C', 'E', 'F'];
    let x = XML + `<worksheet xmlns="${NS}" xmlns:r="${NSR}"><dimension ref="B3:F${lastRow}"/><sheetViews><sheetView showGridLines="0" tabSelected="1" workbookViewId="0"><selection activeCell="B3" sqref="B3"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="14.4"/><cols><col min="2" max="2" width="24.44140625" style="4" customWidth="1"/><col min="3" max="3" width="30.44140625" style="5" customWidth="1"/><col min="5" max="5" width="22.109375" customWidth="1"/><col min="6" max="6" width="30.44140625" customWidth="1"/></cols><sheetData>`;
    Object.keys(cells).map(Number).sort((a, b) => a - b).forEach(r => { x += `<row r="${r}">` + cells[r].sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0])).map(c => c[1]).join('') + '</row>'; });
    return { xml: x + `</sheetData><pageMargins left="0.511811024" right="0.511811024" top="0.78740157499999996" bottom="0.78740157499999996" header="0.31496062000000002" footer="0.31496062000000002"/><drawing r:id="rId3"/></worksheet>`, endA: ra, endB: rb };
  }

  // ---------- cache + definições das tabelas dinâmicas ----------
  function pivotCache(rows, turnoVals, P, endRow) {
    const n = rows.length; const get = (r, f, k) => f === 32 ? turnoVals[k] : txt(r[f]);
    let fields = ''; const stats = [];
    for (let f = 0; f < 33; f++) {
      let nb = 0; for (let k = 0; k < n; k++) if (get(rows[k], f, k) !== '') nb++;
      stats.push(nb);
      let si;
      if (f === 20) si = `<sharedItems containsBlank="${P.i20.has('') ? 1 : 0}" count="${P.sh20.length}">${P.sh20.map(v => v === '' ? '<m/>' : `<s v="${esc(v)}"/>`).join('')}</sharedItems>`.replace(' containsBlank="0"', '');
      else if (f === 32) si = `<sharedItems count="${P.sh32.length}">${P.sh32.map(v => `<s v="${esc(v)}"/>`).join('')}</sharedItems>`;
      else if (nb === 0) si = '<sharedItems containsNonDate="0" containsString="0" containsBlank="1"/>';
      else if (nb < n) si = '<sharedItems containsBlank="1"/>'; else si = '<sharedItems/>';
      fields += `<cacheField name="${esc(HEAD[f])}" numFmtId="0">${si}</cacheField>`;
    }
    const def = XML + `<pivotCacheDefinition xmlns="${NS}" xmlns:r="${NSR}" r:id="rId1" refreshOnLoad="1" refreshedBy="Painel CGE" refreshedDate="46332.5" createdVersion="8" refreshedVersion="8" minRefreshableVersion="3" recordCount="${n}"><cacheSource type="worksheet"><worksheetSource ref="A1:AG${n + 1}" sheet="Resultado"/></cacheSource><cacheFields count="33">${fields}</cacheFields></pivotCacheDefinition>`;
    const parts = [XML + `<pivotCacheRecords xmlns="${NS}" xmlns:r="${NSR}" count="${n}">`];
    for (let k = 0; k < n; k++) {
      let r = '<r>';
      for (let f = 0; f < 33; f++) {
        if (f === 20) r += `<x v="${P.rec[k][1]}"/>`; else if (f === 32) r += `<x v="${P.rec[k][0]}"/>`;
        else { const v = get(rows[k], f, k); r += v === '' ? '<m/>' : `<s v="${esc(v)}"/>`; }
      }
      parts.push(r + '</r>');
    }
    parts.push('</pivotCacheRecords>');
    return { def, records: parts.join('') };
  }

  const PT_HEAD = (name, ref, extra) => `<pivotTableDefinition xmlns="${NS}" name="${name}" cacheId="849" applyNumberFormats="0" applyBorderFormats="0" applyFontFormats="0" applyPatternFormats="0" applyAlignmentFormats="0" applyWidthHeightFormats="1" dataCaption="Valores" updatedVersion="8" minRefreshableVersion="3" useAutoFormatting="1" itemPrintTitles="1" createdVersion="8" indent="0" outline="1" outlineData="1" multipleFieldFilters="0"${extra || ''}><location ref="${ref}" firstHeaderRow="1" firstDataRow="1" firstDataCol="1"/>`;
  const AUTOSORT = '<autoSortScope><pivotArea dataOnly="0" outline="0" fieldPosition="0"><references count="1"><reference field="4294967294" count="1" selected="0"><x v="0"/></reference></references></pivotArea></autoSortScope>';
  const itemsXml = arr => `<items count="${arr.length + 1}">${arr.map((_, i) => `<item x="${i}"/>`).join('')}<item t="default"/></items>`;
  const xr = i => i === 0 ? '<x/>' : `<x v="${i}"/>`;
  const PT_EXT = '<pivotTableStyleInfo name="PivotStyleLight16" showRowHeaders="1" showColHeaders="1" showRowStripes="0" showColStripes="0" showLastColumn="1"/><extLst><ext uri="{962EF5D1-5CA2-4c93-8EF4-DBF5C05439D2}" xmlns:x14="http://schemas.microsoft.com/office/spreadsheetml/2009/9/main"><x14:pivotTableDefinition hideValuesRow="1" xmlns:xm="http://schemas.microsoft.com/office/excel/2006/main"/></ext></extLst></pivotTableDefinition>';
  function pivotTables(P, endA, endB) {
    const plain = i => i === 0 ? '<pivotField dataField="1" showAll="0"/>' : '<pivotField showAll="0"/>';
    // Tabela A: Turno x contagem (Qtd.), ordem decrescente
    let a = XML + PT_HEAD('Tabela dinâmica2', `E3:F${endA}`, ' chartFormat="2"') + '<pivotFields count="33">';
    for (let f = 0; f < 33; f++) a += f === 32 ? `<pivotField axis="axisRow" showAll="0" sortType="descending">${itemsXml(P.sh32)}${AUTOSORT}</pivotField>` : plain(f);
    a += `</pivotFields><rowFields count="1"><field x="32"/></rowFields><rowItems count="${P.A.length + 1}">${P.A.map(x => `<i><x${P.i32.get(x.t) ? ` v="${P.i32.get(x.t)}"` : ''}/></i>`).join('')}<i t="grand"><x/></i></rowItems><colItems count="1"><i/></colItems><dataFields count="1"><dataField name="Qtd." fld="0" subtotal="count" baseField="0" baseItem="0" numFmtId="3"/></dataFields>`
      + '<formats count="8"><format dxfId="7"><pivotArea type="all" dataOnly="0" outline="0" fieldPosition="0"/></format><format dxfId="6"><pivotArea outline="0" collapsedLevelsAreSubtotals="1" fieldPosition="0"/></format><format dxfId="5"><pivotArea field="32" type="button" dataOnly="0" labelOnly="1" outline="0" axis="axisRow" fieldPosition="0"/></format><format dxfId="4"><pivotArea dataOnly="0" labelOnly="1" fieldPosition="0"><references count="1"><reference field="32" count="0"/></references></pivotArea></format><format dxfId="3"><pivotArea dataOnly="0" labelOnly="1" grandRow="1" outline="0" fieldPosition="0"/></format><format dxfId="2"><pivotArea dataOnly="0" labelOnly="1" outline="0" axis="axisValues" fieldPosition="0"/></format><format dxfId="1"><pivotArea outline="0" collapsedLevelsAreSubtotals="1" fieldPosition="0"/></format><format dxfId="0"><pivotArea dataOnly="0" labelOnly="1" outline="0" axis="axisValues" fieldPosition="0"/></format></formats>'
      + '<chartFormats count="1"><chartFormat chart="1" format="0" series="1"><pivotArea type="data" outline="0" fieldPosition="0"><references count="1"><reference field="4294967294" count="1" selected="0"><x v="0"/></reference></references></pivotArea></chartFormat></chartFormats>' + PT_EXT;
    // Tabela B: Turno > ID - Origem p/ CGE, contagem do Número da Remessa
    let b = XML + PT_HEAD('Tabela dinâmica1', `B3:C${endB}`) + '<pivotFields count="33">';
    for (let f = 0; f < 33; f++) {
      if (f === 20) b += `<pivotField axis="axisRow" showAll="0" sortType="descending">${itemsXml(P.sh20)}${AUTOSORT}</pivotField>`;
      else if (f === 32) b += `<pivotField axis="axisRow" showAll="0">${itemsXml(P.sh32)}</pivotField>`;
      else b += plain(f);
    }
    b += `</pivotFields><rowFields count="2"><field x="32"/><field x="20"/></rowFields><rowItems count="${P.B.length + 1}">${P.B.map(x => x.nivel === 0 ? `<i>${xr(x.idx)}</i>` : `<i r="1">${xr(x.idx)}</i>`).join('')}<i t="grand"><x/></i></rowItems><colItems count="1"><i/></colItems><dataFields count="1"><dataField name="Contagem de Número da Remessa" fld="0" subtotal="count" baseField="0" baseItem="0" numFmtId="3"/></dataFields>`
      + '<formats count="8"><format dxfId="19"><pivotArea type="all" dataOnly="0" outline="0" fieldPosition="0"/></format><format dxfId="18"><pivotArea outline="0" collapsedLevelsAreSubtotals="1" fieldPosition="0"/></format><format dxfId="17"><pivotArea field="32" type="button" dataOnly="0" labelOnly="1" outline="0" axis="axisRow" fieldPosition="0"/></format><format dxfId="16"><pivotArea dataOnly="0" labelOnly="1" fieldPosition="0"><references count="1"><reference field="32" count="0"/></references></pivotArea></format><format dxfId="15"><pivotArea dataOnly="0" labelOnly="1" grandRow="1" outline="0" fieldPosition="0"/></format><format dxfId="10"><pivotArea dataOnly="0" labelOnly="1" outline="0" axis="axisValues" fieldPosition="0"/></format><format dxfId="9"><pivotArea outline="0" collapsedLevelsAreSubtotals="1" fieldPosition="0"/></format><format dxfId="8"><pivotArea dataOnly="0" labelOnly="1" outline="0" axis="axisValues" fieldPosition="0"/></format></formats>' + PT_EXT;
    return { a, b };
  }

  function chartXml(P, nomeArquivo, endA) {
    const ra = endA - 1; // última linha de categorias (antes do Total Geral)
    const cats = P.A.map((x, i) => `<c:pt idx="${i}"><c:v>${esc(x.t)}</c:v></c:pt>`).join('');
    const vals = P.A.map((x, i) => `<c:pt idx="${i}"><c:v>${x.n}</c:v></c:pt>`).join('');
    let c = TPL.chart.replace(/\[FBR_0511\.xlsx\]/, `[${esc(nomeArquivo)}]`);
    c = c.replace(/<c:cat>[\s\S]*?<\/c:cat>/, `<c:cat><c:strRef><c:f>TDG!$E$4:$E$${ra}</c:f><c:strCache><c:ptCount val="${P.A.length}"/>${cats}</c:strCache></c:strRef></c:cat>`);
    c = c.replace(/<c:val>[\s\S]*?<\/c:val>/, `<c:val><c:numRef><c:f>TDG!$F$4:$F$${ra}</c:f><c:numCache><c:formatCode>#,##0</c:formatCode><c:ptCount val="${P.A.length}"/>${vals}</c:numCache></c:numRef></c:val>`);
    return c.replace(/C00000/g, 'C8102E');
  }

  // ---------- montagem do pacote ----------
  async function gerarXlsx(JSZipLib, { rows, colaboradores, turnos, nomeArquivo }) {
    nomeArquivo = nomeArquivo || 'FBR.xlsx';
    const turnoVals = rows.map(r => valorTurno(r, turnos));
    const P = pivots(rows, turnoVals); const tdg = sheetTDG(P);
    const cache = pivotCache(rows, turnoVals, P); const pt = pivotTables(P, tdg.endA, tdg.endB);
    const n = rows.length + 1; const nc = colaboradores.length + 1;
    const z = new JSZipLib(); const rel = (id, type, target) => `<Relationship Id="${id}" Type="${REL}${type}" Target="${target}"/>`;
    const RELS = body => XML + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${body}</Relationships>`;
    z.file('[Content_Types].xml', XML + `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${[1, 2, 3].map(i => `<Override PartName="/xl/worksheets/sheet${i}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}<Override PartName="/xl/pivotCache/pivotCacheDefinition1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.pivotCacheDefinition+xml"/><Override PartName="/xl/pivotCache/pivotCacheRecords1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.pivotCacheRecords+xml"/><Override PartName="/xl/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/><Override PartName="/xl/pivotTables/pivotTable1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.pivotTable+xml"/><Override PartName="/xl/pivotTables/pivotTable2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.pivotTable+xml"/><Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/><Override PartName="/xl/charts/chart1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/><Override PartName="/xl/charts/style1.xml" ContentType="application/vnd.ms-office.chartstyle+xml"/><Override PartName="/xl/charts/colors1.xml" ContentType="application/vnd.ms-office.chartcolorstyle+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`);
    z.file('_rels/.rels', RELS(rel('rId3', 'extended-properties', 'docProps/app.xml').replace(REL + 'extended-properties', REL + 'extended-properties') + '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' + rel('rId1', 'officeDocument', 'xl/workbook.xml')));
    const agora = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    z.file('docProps/core.xml', XML + `<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:creator>Painel CGE</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${agora}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${agora}</dcterms:modified></cp:coreProperties>`);
    z.file('docProps/app.xml', TPL.app);
    z.file('xl/workbook.xml', XML + `<workbook xmlns="${NS}" xmlns:r="${NSR}"><workbookPr hidePivotFieldList="1"/><bookViews><workbookView xWindow="0" yWindow="0" windowWidth="29040" windowHeight="15720"/></bookViews><sheets><sheet name="TDG" sheetId="2" r:id="rId1"/><sheet name="Resultado" sheetId="1" r:id="rId2"/><sheet name="Por colaborador" sheetId="3" r:id="rId3"/></sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="2" hidden="1">'Por colaborador'!$A$1:$E$${nc}</definedName><definedName name="_xlnm._FilterDatabase" localSheetId="1" hidden="1">Resultado!$A$1:$AF$${n}</definedName></definedNames><calcPr calcId="191029" fullCalcOnLoad="1"/><pivotCaches><pivotCache cacheId="849" r:id="rId4"/></pivotCaches></workbook>`);
    z.file('xl/_rels/workbook.xml.rels', RELS(rel('rId1', 'worksheet', 'worksheets/sheet1.xml') + rel('rId2', 'worksheet', 'worksheets/sheet2.xml') + rel('rId3', 'worksheet', 'worksheets/sheet3.xml') + rel('rId4', 'pivotCacheDefinition', 'pivotCache/pivotCacheDefinition1.xml') + rel('rId5', 'theme', 'theme/theme1.xml') + rel('rId6', 'styles', 'styles.xml') + rel('rId7', 'sharedStrings', 'sharedStrings.xml')));
    z.file('xl/sharedStrings.xml', XML + `<sst xmlns="${NS}" count="0" uniqueCount="0"/>`);
    z.file('xl/styles.xml', TPL.styles.replace('FFC8102E','FF1E2A38').replace(/<name val="Calibri"\/>/g,'<name val="Segoe UI"/>').replace('<scheme val="minor"/>','').replace('<sz val="11"/><color theme="1"/><name val="Segoe UI"/>','<sz val="10"/><color rgb="FF1C2733"/><name val="Segoe UI"/>')); z.file('xl/theme/theme1.xml', TPL.theme);
    z.file('xl/worksheets/sheet1.xml', tdg.xml);
    z.file('xl/worksheets/_rels/sheet1.xml.rels', RELS(rel('rId3', 'drawing', '../drawings/drawing1.xml') + rel('rId2', 'pivotTable', '../pivotTables/pivotTable2.xml') + rel('rId1', 'pivotTable', '../pivotTables/pivotTable1.xml')));
    z.file('xl/worksheets/sheet2.xml', sheetResultado(rows, turnos, turnoVals));
    z.file('xl/worksheets/sheet3.xml', sheetColab(colaboradores));
    z.file('xl/pivotCache/pivotCacheDefinition1.xml', cache.def); z.file('xl/pivotCache/pivotCacheRecords1.xml', cache.records);
    z.file('xl/pivotCache/_rels/pivotCacheDefinition1.xml.rels', RELS(rel('rId1', 'pivotCacheRecords', 'pivotCacheRecords1.xml')));
    z.file('xl/pivotTables/pivotTable1.xml', pt.a); z.file('xl/pivotTables/pivotTable2.xml', pt.b);
    for (const i of [1, 2]) z.file(`xl/pivotTables/_rels/pivotTable${i}.xml.rels`, RELS(rel('rId1', 'pivotCacheDefinition', '../pivotCache/pivotCacheDefinition1.xml')));
    z.file('xl/drawings/drawing1.xml', TPL.drawing); z.file('xl/drawings/_rels/drawing1.xml.rels', TPL.drawingRels);
    z.file('xl/charts/chart1.xml', chartXml(P, nomeArquivo, tdg.endA)); z.file('xl/charts/style1.xml', TPL.chartStyle);
    z.file('xl/charts/colors1.xml', TPL.chartColors); z.file('xl/charts/_rels/chart1.xml.rels', TPL.chartRels);
    return z.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  }

  // ---------- montagem das linhas A:AF a partir do resultado do pipeline ----------
  const dtTxt = d => d instanceof Date ? `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')} ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}:${String(d.getUTCSeconds()).padStart(2, '0')}` : null;
  function celulaTexto(v) { // valor de célula do ExcelJS -> texto
    if (v === null || v === undefined) return '';
    if (v instanceof Date) return dtTxt(v);
    if (typeof v === 'object') { if ('result' in v) return celulaTexto(v.result); if (v.richText) return v.richText.map(t => t.text).join(''); if ('text' in v) return String(v.text); return ''; }
    if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(v);
    return String(v).trim();
  }
  const up = v => txt(v).trim().toUpperCase();
  // Bipe de carregamento feito pelo próprio CGE (origem do pacote na expedição): preenche L, M, N quando não há base importada.
  function carregamentoCGE(regs, base) {
    const dest = up(base), m = new Map();
    for (const r of regs || []) {
      if (txt(r.scanType).toLowerCase() !== 'digitalização de carregamento' || up(r.inputDept) !== dest) continue;
      const k = txt(r.billNo), a = m.get(k);
      if (!a || txt(r.scanDate) >= txt(a.scanDate)) m.set(k, r);
    }
    return m;
  }
  function montarLinhas({ remessas, baseRows, resultado, cfg }) {
    const { carr, desl, detalhe, falhasScan, scanRegs } = resultado; const cgeCarr = baseRows ? null : carregamentoCGE(scanRegs, cfg.base);
    const porBill = new Map();
    for (const d of detalhe || []) { if (!d.billCode) continue; const k = up(d.viagem) + '||' + d.billCode; const a = porBill.get(k); if (!a || d.hora >= a.hora) porBill.set(k, d); }
    return remessas.map(rem => {
      const row = new Array(36).fill('');
      const b = baseRows && baseRows.get(rem);
      if (b) for (let i = 0; i < 20; i++) row[i] = txt(b[i]);
      else {
        row[0] = rem; row[1] = '1'; row[3] = cfg.scanSite; row[4] = cfg.regional || ''; row[5] = cfg.cge; row[6] = cfg.base;
        const c = cgeCarr && cgeCarr.get(rem); if (c) { row[11] = txt(c.scanDate); row[12] = txt(c.upOrNextStation); row[13] = txt(c.scanEmp); }
      }
      const c = carr.get(rem); const id = c ? c.transferCode : ''; let v = id ? desl.get(up(id)) : null; let idCge = id;
      const erro = falhasScan && falhasScan.has(rem);
      row[20] = id; row[21] = c ? c.inputDept : ''; row[22] = c ? c.scanDate : ''; row[23] = c ? c.belongNo : ''; row[24] = c ? c.scanEmp : '';
      row[25] = erro ? 'Erro na consulta' : resultado.classificarId(id);
      // Cruzamento: ID direto até o CGE, ou (se o ID termina num hub) a viagem hub -> CGE achada por horário
      const inf = resultado.inferidas && resultado.inferidas.get(rem);
      if (erro) row[32] = 'Erro na consulta';
      else if (!id) row[32] = 'Sem ID de carregamento p/ o CGE';
      else if (v) row[32] = 'Direto';
      else if (inf) {
        row[32] = inf.metodo; row[33] = inf.hub || '';
        if (inf.viagem && resultado.viagemInf && resultado.viagemInf.get(up(inf.viagem.id))) { v = resultado.viagemInf.get(up(inf.viagem.id)); idCge = up(inf.viagem.id); row[34] = idCge; row[35] = `${inf.candidatas} candidata(s). ${inf.nota}`; }
        else row[35] = inf.nota || '';
      } else row[32] = 'ID sem trecho para o CGE';
      row[26] = v ? v.deslacre : ''; row[27] = v ? v.actualArrivalTime : ''; row[28] = v ? v.unLoadingScanEndTime : '';
      row[29] = v ? v.shipmentName : ''; row[30] = v ? v.sendNetworkName : ''; row[31] = v ? v.plateNumber : '';
      const bd = idCge ? porBill.get(up(idCge) + '||' + rem) : null; // houve bipe de descarga no CGE: completa H:K se a base não trouxe
      if (bd) { if (!row[7]) row[7] = bd.hora; if (!row[8] && v) row[8] = v.sendNetworkName; if (!row[9]) row[9] = up(idCge); if (!row[10]) row[10] = bd.colab; }
      return row;
    });
  }
  function nomeArquivoPadrao(rows) {
    const c = new Map(); for (const r of rows) { const d = txt(r[11]).substring(0, 10) || txt(r[19]).substring(0, 10); if (/^\d{4}-\d{2}-\d{2}$/.test(d)) c.set(d, (c.get(d) || 0) + 1); }
    let best = null; for (const [d, n] of c) if (!best || n > best[1]) best = [d, n];
    const dt = best ? best[0] : new Date().toISOString().substring(0, 10);
    return `FBR_${dt.substring(8, 10)}${dt.substring(5, 7)}.xlsx`;
  }

  const API = { HEAD, gerarXlsx, montarLinhas, nomeArquivoPadrao, celulaTexto, formulaTurno, valorTurno, pivots };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Fbr = API;
})(typeof self !== 'undefined' ? self : globalThis);
