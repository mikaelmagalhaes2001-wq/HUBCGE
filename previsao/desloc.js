// Planilha À PARTE do recebimento: deslocamentos por turno (Dash + Dados + Config Turno). A 1ª aba (Dash) traz só HC por turno, eficiência por turno e as rotas do dia.
// Mesmo dia, mesmos turnos e mesmas viagens do painel de recebimento. O HC (pessoas) é digitado na aba Dash.
(function (root) {
  const FONT = 'Calibri';
  const RED = 'FFFF5050', DARK = 'FF1F2329', SOFT = 'FFF3F5F8', YEL = 'FFFFF3B0', GRN = 'FFD9F2E3', PUR = 'FF7C3AED';
  const thin = { style: 'thin', color: { argb: 'FFD0D5DD' } };
  const box = { top: thin, left: thin, bottom: thin, right: thin };
  const fill = (a) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb: a } });
  const TURNOS = ['T1', 'T2', 'T3'];
  const STJ = { 0: 'Planejado', 1: 'Programado', 2: 'Carregando', 3: 'Em trânsito', 4: 'Concluído', 5: 'Cancelado' };
  // início dos turnos em minutos: OS MESMOS DO PAINEL (T1 06:00–14:00, T2 14:01–22:20, T3 22:21–05:59), editável na aba Config Turno
  const J = (root.JMS_CORE && root.JMS_CORE.JANELAS) || { T1: { ini: 360 }, T2: { ini: 841 }, T3: { ini: 1341 } };
  const INI = [J.T1.ini, J.T2.ini, J.T3.ini];
  const hhmm = (m) => String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');

  // mesma conta das fórmulas (para o valor já calculado e os gráficos)
  function turnoDe(date, ini) {
    const m = Math.round(date.getTime() / 60000) % 1440;
    const mm = ((m % 1440) + 1440) % 1440;
    return mm >= ini[0] && mm < ini[1] ? 'T1' : mm >= ini[1] && mm < ini[2] ? 'T2' : 'T3';
  }
  // dia = data do calendário, como no painel (a madrugada do T3 é do mesmo dia). dias desde 1970 (UTC)
  function diaOp(date) { return Math.floor(date.getTime() / 86400000); }

  function montar(ExcelJS, rows, day) {
    const wb = new ExcelJS.Workbook();
    wb.creator = 'Painel CGE'; wb.calcProperties = { fullCalcOnLoad: true };
    const dash = wb.addWorksheet('Dash', { views: [{ showGridLines: false }], properties: { tabColor: { argb: 'FF2E7D5B' } }, pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
    const ds = wb.addWorksheet('Dados', { views: [{ state: 'frozen', ySplit: 14, showGridLines: false }], properties: { tabColor: { argb: RED } } });
    const cfg = wb.addWorksheet('Config Turno', { properties: { tabColor: { argb: 'FFFFC000' } } });

    const [y, mo, d] = day.split('-').map(Number);
    const A3 = new Date(Date.UTC(y, mo - 1, d));
    const NOW_W = new Date(Date.now() - 3 * 3600e3); // horário de parede de Brasília (UTC = local), igual ao resto da extensão
    const D0 = Math.floor(A3.getTime() / 86400000);

    // ---------- Config Turno ----------
    cfg.getColumn(1).width = 12; cfg.getColumn(2).width = 22; cfg.getColumn(3).width = 22; cfg.getColumn(4).width = 18;
    cfg.mergeCells('A1:D1');
    const ct = cfg.getCell('A1'); ct.value = 'Config Turno — horários dos turnos (o HC é digitado na aba Dash)'; ct.font = { name: FONT, size: 13, bold: true, color: { argb: 'FFFFFFFF' } }; ct.fill = fill(RED); ct.alignment = { vertical: 'middle', indent: 1 }; cfg.getRow(1).height = 24;
    ['Turno', 'Pessoas Previstas (HC)', 'Horário', 'Início do turno (hh:mm)'].forEach((h, i) => { const c = cfg.getCell(3, i + 1); c.value = h; c.font = { name: FONT, size: 10, bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = fill(DARK); c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; c.border = box; });
    cfg.getRow(3).height = 30;
    TURNOS.forEach((t, i) => {
      const r = 4 + i;
      cfg.getCell(r, 1).value = t;
      const hc = cfg.getCell(r, 2); hc.value = { formula: `Dash!C${6 + i}`, result: 0 }; hc.numFmt = '#,##0'; // HC digitado na aba Dash
      const nx = i === 2 ? 'D4' : 'D' + (r + 1);
      cfg.getCell(r, 3).value = { formula: `TEXT(D${r},"hh:mm")&" às "&TEXT(${nx}-1/1440,"hh:mm")`, result: hhmm(INI[i]) + ' às ' + hhmm((INI[(i + 1) % 3] + 1439) % 1440) };
      const ini = cfg.getCell(r, 4); ini.value = INI[i] / 1440; ini.numFmt = 'hh:mm'; ini.fill = fill(YEL);
      for (let c = 1; c <= 4; c++) { const cell = cfg.getCell(r, c); cell.font = { name: FONT, size: 11, bold: c === 1 }; cell.alignment = { horizontal: 'center' }; cell.border = box; }
    });
    cfg.getCell('A8').value = 'Células amarelas = digitar (horário de início). O HC vem da aba Dash. Os horários valem para a fórmula de turno da aba Dados (T3 = do início do T3 até o início do T1).';
    cfg.getCell('A8').font = { name: FONT, size: 9, italic: true, color: { argb: 'FF5B6B7D' } };

    // ---------- Dados ----------
    const n = rows.length, LAST = 14 + Math.max(200, n + 100); // capacidade: fórmulas até LAST
    const R = (col) => `$${col}$15:$${col}$${LAST}`;
    [22, 30, 16, 24, 14, 16, 34, 24, 18].forEach((w, i) => { ds.getColumn(i + 1).width = w; });
    ds.mergeCells('A1:I1');
    const dt = ds.getCell('A1'); dt.value = 'Dados — cole/edite a tabela a partir da linha 15 (A–D e G). E e F são fórmulas'; dt.font = { name: FONT, size: 13, bold: true, color: { argb: 'FFFFFFFF' } }; dt.fill = fill(RED); dt.alignment = { vertical: 'middle', indent: 1 }; ds.getRow(1).height = 24;
    const heads2 = ['Dia operacional', 'Previsto', 'Concluídos até agora', 'Vol. T1', 'Vol. T2', 'Vol. T3', 'Sem previsão'];
    heads2.forEach((h, i) => { const c = ds.getCell(2, i + 1); c.value = h; c.font = { name: FONT, size: 10, bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = fill(DARK); c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; c.border = box; });
    ds.getRow(2).height = 30;

    // linhas de dados
    const items = rows.map((r) => {
      const arr = r.refDia || r.when || null; // o mesmo horário que o painel usa para dar o turno
      const fonte = r.refFonte || (arr ? 'Planejada (JMS)' : '');
      const vol = typeof r.qtd === 'number' ? r.qtd : null;
      const sit = r.sit === 'DESCARREGADO' ? 'DESCARREGADO' : r.sit === 'DESCARREGANDO' ? 'DESCARREGANDO' : r.sit ? 'NO PATIO' : r.sitTexto === 'EM TRANSITO' ? 'EM TRANSITO' : 'AINDA NA ORIGEM';
      return { id: r.id, rota: r.origin || r.name || '', semBipe: r.semBipe || 0, noDia: !!r.noDia, turnoPainel: r.turnoPainel || null, vol, est: !!r.est, arr, fonte, sit, state: r.state, sec: !!r.sec, aarr: r.aarr || '' };
    });
    // totais (mesma conta das fórmulas)
    let prev = 0, ate14 = 0, T = { T1: 0, T2: 0, T3: 0 }, semP = 0;
    const SITS = ['DESCARREGADO', 'DESCARREGANDO', 'NO PATIO', 'EM TRANSITO', 'AINDA NA ORIGEM'];
    const SEMB = 'SEM BIPE', SITS_M = SITS.concat(SEMB); // no quadro situação x turno, o que falta bipar nas encerradas fica à parte
    const SM = {}; SITS_M.forEach((x) => { SM[x] = { T1: 0, T2: 0, T3: 0 }; }); const NV = { T1: 0, T2: 0, T3: 0 };
    for (const it of items) {
      const v = it.vol || 0; prev += v;
      if (it.sit === 'DESCARREGADO') ate14 += v - it.semBipe; // descarregado com bipe no momento em que a planilha é gerada (foto)
      if (!it.arr) { semP += v; continue; }
      if (!it.noDia && diaOp(it.arr) !== D0) continue; // viagem que veio do painel é deste dia
      const tt = turnoDe(it.arr, INI); T[tt] += v; NV[tt]++; SM[it.sit][tt] += v - it.semBipe; SM[SEMB][tt] += it.semBipe;
    }
    const f3 = [
      [A3, null],
      [{ formula: `SUM(${R('C')})`, result: prev }, '#,##0'],
      [{ formula: `SUMIFS(${R('C')},${R('I')},"DESCARREGADO")-SUM(${R('N')})`, result: ate14 }, '#,##0'],
      [{ formula: `SUMIFS(${R('C')},${R('E')},"T1",${R('F')},$A$3)`, result: T.T1 }, '#,##0'],
      [{ formula: `SUMIFS(${R('C')},${R('E')},"T2",${R('F')},$A$3)`, result: T.T2 }, '#,##0'],
      [{ formula: `SUMIFS(${R('C')},${R('E')},"T3",${R('F')},$A$3)`, result: T.T3 }, '#,##0'],
      [{ formula: `SUMIFS(${R('C')},${R('E')},"Sem previsão")`, result: semP }, '#,##0'],
    ];
    f3.forEach(([v, fm], i) => { const c = ds.getCell(3, i + 1); c.value = v; c.font = { name: FONT, size: 11, bold: true }; c.alignment = { horizontal: 'center' }; c.border = box; c.numFmt = fm || 'dd/mm/yyyy'; if (i === 0) c.fill = fill(YEL); });

    { const u = ds.getCell('A4'); u.value = ('Gerado em ' + NOW_W.toISOString().slice(8, 10) + '/' + NOW_W.toISOString().slice(5, 7) + '/' + NOW_W.toISOString().slice(0, 4) + ' ' + NOW_W.toISOString().slice(11, 16)); u.font = { name: FONT, size: 9, italic: true, color: { argb: 'FF5B6B7D' } }; }
    // quadro por turno
    ['Turno', 'Pessoas (HC)', 'Volume', 'Eficiência'].forEach((h, i) => { const c = ds.getCell(5, i + 1); c.value = h; c.font = { name: FONT, size: 10, bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = fill(DARK); c.alignment = { horizontal: 'center' }; c.border = box; });
    TURNOS.forEach((t, i) => {
      const r = 6 + i, col = ['D', 'E', 'F'][i];
      ds.getCell(r, 1).value = t;
      ds.getCell(r, 2).value = { formula: `'Config Turno'!B${4 + i}`, result: 0 };
      ds.getCell(r, 3).value = { formula: `${col}3`, result: T[t] };
      ds.getCell(r, 4).value = { formula: `IF(N(B${r})>0,C${r}/B${r},"")`, result: '' };
      for (let c = 1; c <= 4; c++) { const cell = ds.getCell(r, c); cell.font = { name: FONT, size: 11, bold: c === 1 }; cell.alignment = { horizontal: 'center' }; cell.border = box; if (c === 2 || c === 3) cell.numFmt = '#,##0'; if (c === 4) { cell.numFmt = '#,##0.0'; cell.fill = fill(GRN); } }
    });
    // colunas extras do quadro por turno: viagens e % do recebido; linha 9 = total
    [['Viagens', 'E'], ['% do recebido', 'F']].forEach(([h, col]) => { const c = ds.getCell(`${col}5`); c.value = h; c.font = { name: FONT, size: 10, bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = fill(DARK); c.alignment = { horizontal: 'center' }; c.border = box; });
    const recT = T.T1 + T.T2 + T.T3;
    TURNOS.forEach((t, i) => {
      const r = 6 + i;
      const e = ds.getCell(`E${r}`), f = ds.getCell(`F${r}`);
      e.value = { formula: `COUNTIFS(${R('E')},"${t}",${R('F')},$A$3)`, result: NV[t] }; e.numFmt = '#,##0';
      f.value = { formula: `IF($C$9>0,C${r}/$C$9,"")`, result: recT ? T[t] / recT : '' }; f.numFmt = '0.0%';
      [e, f].forEach((c) => { c.font = { name: FONT, size: 11 }; c.alignment = { horizontal: 'center' }; c.border = box; });
    });
    [['A9', 'Total', null], ['B9', { formula: 'SUM(B6:B8)', result: 0 }, '#,##0'], ['C9', { formula: 'SUM(C6:C8)', result: recT }, '#,##0'], ['D9', { formula: 'IF(N(B9)>0,C9/B9,"")', result: '' }, '#,##0.0'], ['E9', { formula: 'SUM(E6:E8)', result: NV.T1 + NV.T2 + NV.T3 }, '#,##0'], ['F9', { formula: 'IF(C9>0,SUM(F6:F8),"")', result: recT ? 1 : '' }, '0.0%']].forEach(([a, v, fm]) => { const c = ds.getCell(a); c.value = v; c.font = { name: FONT, size: 11, bold: true }; c.alignment = { horizontal: 'center' }; c.border = box; c.fill = fill(SOFT); if (fm) c.numFmt = fm; });
    // indicadores do recebido (a eficiência geral original usa o Previsto; esta usa o Recebido)
    const dd = SM.DESCARREGADO.T1 + SM.DESCARREGADO.T2 + SM.DESCARREGADO.T3;
    [['D10', 'PENDÊNCIA DE DESCARGA (previsto − concluídos; igual à Planilha1)', 'E10', { formula: 'B3-C3', result: prev - ate14 }, '#,##0', true], ['D11', 'Eficiência do dia (volume do dia ÷ pessoas)', 'E11', { formula: 'IF(N(B11)>0,C9/B11,"")', result: '' }, '#,##0.0'], ['D12', '% do dia sobre o previsto', 'E12', { formula: 'IF(B3>0,C9/B3,"")', result: prev ? recT / prev : '' }, '0.0%']].forEach(([la, l, va, v, fm, red]) => { const a = ds.getCell(la), b = ds.getCell(va); a.value = l; a.font = { name: FONT, size: 10, bold: true, color: red ? { argb: 'FFB91C1C' } : undefined }; a.border = box; b.value = v; b.numFmt = fm; b.font = { name: FONT, size: red ? 12 : 11, bold: true, color: red ? { argb: 'FFB91C1C' } : undefined }; b.alignment = { horizontal: 'center' }; b.border = box; if (red) b.fill = fill('FFFDE8E8'); });
    // matriz situação x turno (volume do dia operacional)
    ds.getColumn(10).width = 4; ['K', 'L', 'M', 'N', 'O'].forEach((c) => { ds.getColumn(c).width = c === 'K' ? 22 : 12; });
    ['Situação (volume)', 'T1', 'T2', 'T3', 'Total'].forEach((h, i) => { const c = ds.getCell(2, 11 + i); c.value = h; c.font = { name: FONT, size: 10, bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = fill(DARK); c.alignment = { horizontal: 'center' }; c.border = box; });
    SITS_M.forEach((sx, i) => {
      const r = 3 + i; ds.getCell(r, 11).value = sx; ds.getCell(r, 11).font = { name: FONT, size: 10, bold: true }; ds.getCell(r, 11).border = box;
      TURNOS.forEach((t, j) => {
        const doTurno = `${R('E')},"${t}",${R('F')},$A$3`;
        const formula = sx === SEMB ? `SUMIFS(${R('N')},${doTurno})` : `SUMIFS(${R('C')},${R('I')},$K${r},${doTurno})${sx === 'DESCARREGADO' ? `-SUMIFS(${R('N')},${doTurno})` : ''}`;
        const c = ds.getCell(r, 12 + j); c.value = { formula, result: SM[sx][t] }; c.numFmt = '#,##0'; c.font = { name: FONT, size: 10 }; c.alignment = { horizontal: 'center' }; c.border = box;
      });
      const tt = ds.getCell(r, 15); tt.value = { formula: `SUM(L${r}:N${r})`, result: TURNOS.reduce((a, t) => a + SM[sx][t], 0) }; tt.numFmt = '#,##0'; tt.font = { name: FONT, size: 10, bold: true }; tt.alignment = { horizontal: 'center' }; tt.border = box;
    });
    const LT = 3 + SITS_M.length, tr = ds.getCell(LT, 11); tr.value = 'Total'; tr.font = { name: FONT, size: 10, bold: true }; tr.border = box;
    ['L', 'M', 'N', 'O'].forEach((c, j) => { const x = ds.getCell(`${c}${LT}`); x.value = { formula: `SUM(${c}3:${c}${LT - 1})`, result: j < 3 ? T[TURNOS[j]] : recT }; x.numFmt = '#,##0'; x.font = { name: FONT, size: 10, bold: true }; x.alignment = { horizontal: 'center' }; x.border = box; x.fill = fill(SOFT); });
    ds.getCell('K' + (LT + 1)).value = 'Confere com Rec. T1+T2+T3 (linha 3)'; ds.getCell('K' + (LT + 1)).font = { name: FONT, size: 9, italic: true, color: { argb: 'FF5B6B7D' } };
    [['Volume Previsto Total', { formula: 'B3', result: prev }, '#,##0'], ['Total Pessoas Previstas', { formula: 'B6+B7+B8', result: 0 }, '#,##0'], ['Eficiência Geral (previsto ÷ pessoas)', { formula: 'IF(N(B11)>0,B10/B11,"")', result: '' }, '#,##0.0']].forEach(([l, v, fm], i) => {
      const r = 10 + i; const a = ds.getCell(r, 1), b = ds.getCell(r, 2);
      a.value = l; a.font = { name: FONT, size: 10, bold: true }; a.border = box; b.value = v; b.numFmt = fm; b.font = { name: FONT, size: 11, bold: true }; b.alignment = { horizontal: 'center' }; b.border = box;
    });

    // tabela de viagens
    ['ID EM DESLOCAMENTO', 'ROTA', 'VOLUME', 'CHEGADA CONSIDERADA', 'TURNO', 'DIA OPERACIONAL', 'OBSERVAÇÃO', 'FONTE DA CHEGADA', 'SITUAÇÃO'].forEach((h, i) => { const c = ds.getCell(14, i + 1); c.value = h; c.font = { name: FONT, size: 10, bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = fill(DARK); c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; c.border = box; });
    ['STATUS DA VIAGEM (JMS)', 'TIPO DE LINHA', 'CHEGADA REAL (JMS)'].forEach((h, i) => { const c = ds.getCell(14, 11 + i); c.value = h; c.font = { name: FONT, size: 10, bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = fill(DARK); c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; c.border = box; });
    ds.getColumn('M').width = 20;
    { const c = ds.getCell(14, 14); c.value = 'SEM BIPE DE DESCARGA'; c.font = { name: FONT, size: 10, bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = fill(DARK); c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; c.border = box; }
    ds.getRow(14).height = 32;
    const cr = `$D`, cf = (r) => `ROUND(D${r}*1440,0)`;
    for (let r = 15; r <= LAST; r++) {
      const it = items[r - 15];
      const m = `MOD(${cf(r)},1440)`;
      const e = `IF($A${r}="","",IF(ISNUMBER(D${r}),IF(AND(${m}>=ROUND('Config Turno'!$D$4*1440,0),${m}<ROUND('Config Turno'!$D$5*1440,0)),"T1",IF(AND(${m}>=ROUND('Config Turno'!$D$5*1440,0),${m}<ROUND('Config Turno'!$D$6*1440,0)),"T2","T3")),"Sem previsão"))`;
      const f = `IF(AND($A${r}<>"",ISNUMBER(D${r})),INT(${cf(r)}/1440),"")`;
      const ce = ds.getCell(r, 5), cF = ds.getCell(r, 6);
      ce.value = { formula: e, result: it ? (it.arr ? turnoDe(it.arr, INI) : 'Sem previsão') : '' };
      cF.value = { formula: f, result: it && it.arr ? diaOp(it.arr) : '' };
      if (it) {
        ds.getCell(r, 1).value = it.id; ds.getCell(r, 2).value = it.rota;
        const cv = ds.getCell(r, 3); cv.value = it.vol; cv.numFmt = '#,##0'; if (it.est) cv.font = { name: FONT, size: 10, bold: true, color: { argb: PUR } };
        const cd = ds.getCell(r, 4); cd.value = it.arr || 'Sem sinal'; cd.numFmt = 'dd/mm/yyyy hh:mm';
        ds.getCell(r, 7).value = it.vol == null ? 'Sem quantidade (*)' : it.est ? 'Estimativa (sem carga informada)' : null;
        ds.getCell(r, 8).value = it.fonte || null;
        ds.getCell(r, 9).value = it.sit;
        ds.getCell(r, 11).value = STJ[it.state] || (it.state == null ? '' : 'Estado ' + it.state); ds.getCell(r, 12).value = it.sec ? 'Secundária' : 'Principal'; ds.getCell(r, 13).value = it.aarr || null;
        { const c = ds.getCell(r, 14); c.value = it.semBipe || null; c.numFmt = '#,##0'; }
      }
      cF.numFmt = 'dd/mm/yyyy';
      for (let c = 1; c <= 9; c++) { const cell = ds.getCell(r, c); if (!cell.font || !cell.font.color) cell.font = { name: FONT, size: 10 }; cell.border = box; cell.alignment = { horizontal: c === 2 || c === 7 ? 'left' : 'center' }; if (it && r % 2 === 0) cell.fill = fill(SOFT); }
    }
    ds.autoFilter = { from: { row: 14, column: 1 }, to: { row: 14, column: 9 } };
    // o dia operacional vem como número serial na fórmula (INT de dias desde 1900): o valor em cache para viewers sem recálculo
    for (let r = 15; r < 15 + n; r++) {
      const it = items[r - 15];
      if (it.noDia) ds.getCell(r, 6).value = A3; // o dia é o do painel (inclui a atrasada sem previsão, cujo horário é o planejado de outro dia)
      else if (it.arr) ds.getCell(r, 6).value = { formula: ds.getCell(r, 6).value.formula, result: new Date(diaOp(it.arr) * 86400000) };
    }

    // ---------- Dash (1ª aba): HC por turno, eficiência por turno e rotas do dia (tema branco) ----------
    const BG = 'FFFFFFFF', CARD = 'FFF4F6F9', CARD2 = 'FFE6ECF3', LINE = 'FFD5DCE5', TXT = 'FF1C2733', MUTED = 'FF5F6E7C', GREEN = 'FF15803D', BLUE = 'FF0369A1';
    const TC = { T1: 'FF2563EB', T2: 'FFE8930C', T3: 'FF7C4DFF' };
    const SC = { DESCARREGADO: 'FF15803D', DESCARREGANDO: 'FF0D9488', 'NO PATIO': 'FF2563EB', 'EM TRANSITO': 'FFB45309', 'AINDA NA ORIGEM': 'FF64748B' };
    const DF = 'Segoe UI';
    const WID = [2, 12, 17, 17, 3, 22, 30, 12, 19, 9, 14, 23, 30, 2]; // A..N
    WID.forEach((w, i) => { dash.getColumn(i + 1).width = w; });

    // rotas do dia operacional (ordenadas pela chegada); cada linha aponta para a linha da aba Dados
    const lista = [];
    let semN = 0, semV = 0;
    items.forEach((it, i) => {
      if (!it.arr) { semN++; semV += it.vol || 0; return; }
      if (it.noDia || diaOp(it.arr) === D0) lista.push({ it, src: 15 + i });
    });
    lista.sort((a, b) => a.it.arr - b.it.arr);
    const R0 = 6; // primeira linha de rota
    const RL = R0 + Math.max(lista.length, 1) - 1; // última linha de rota
    const MAXR = Math.max(19, RL + 3);

    for (let r = 1; r <= MAXR; r++) for (let c = 1; c <= WID.length; c++) { const x = dash.getCell(r, c); x.fill = fill(BG); x.font = { name: DF, size: 10, color: { argb: TXT } }; }
    const bd = { style: 'thin', color: { argb: LINE } };
    const put = (ref, v, o = {}) => {
      const c = dash.getCell(ref); if (v !== undefined) c.value = v;
      c.font = { name: DF, size: o.size || 11, bold: !!o.bold, italic: !!o.italic, color: { argb: o.color || TXT } };
      if (o.fill) c.fill = fill(o.fill);
      c.alignment = { horizontal: o.h || 'center', vertical: 'middle', wrapText: !!o.wrap, indent: o.indent || 0 };
      if (o.nf) c.numFmt = o.nf;
      if (o.line) c.border = { bottom: bd };
      if (o.box) c.border = { top: bd, left: bd, bottom: bd, right: bd };
      return c;
    };
    const secao = (rng, a, texto) => { // título de quadrado: fundo azul-acinzentado e linha vermelha embaixo
      dash.mergeCells(rng); put(a, texto, { size: 12, bold: true, fill: CARD2, h: 'left', indent: 1 });
      const [c1, c2] = rng.split(':').map((x) => x.replace(/\d+/g, '')), r = rng.match(/\d+/)[0];
      for (let q = c1.charCodeAt(0); q <= c2.charCodeAt(0); q++) { const x = dash.getCell(String.fromCharCode(q) + r); x.fill = fill(CARD2); x.border = { bottom: { style: 'medium', color: { argb: RED } } }; }
    };
    const rot = (ref, t) => put(ref, t, { size: 9, bold: true, color: MUTED, fill: CARD, wrap: true });

    // topo: faixa vermelha J&T + título
    for (let c = 1; c <= WID.length; c++) dash.getCell(1, c).fill = fill(RED);
    dash.mergeCells('B2:H2'); put('B2', 'DESLOCAMENTOS · RECEBIMENTO CGE', { size: 22, bold: true, h: 'left' });
    dash.mergeCells('I2:M2');
    put('I2', 'Dia operacional ' + day.split('-').reverse().join('/') + '   ·   gerado em ' + NOW_W.toISOString().slice(8, 10) + '/' + NOW_W.toISOString().slice(5, 7) + ' ' + NOW_W.toISOString().slice(11, 16), { size: 11, color: MUTED, h: 'right' });
    dash.getRow(1).height = 6; dash.getRow(2).height = 42; dash.getRow(3).height = 8; dash.getRow(4).height = 28;

    // quadrado 1 — HC POR TURNO (células amarelas = digitar)
    secao('B4:D4', 'B4', 'HC POR TURNO');
    rot('B5', 'TURNO'); dash.mergeCells('C5:D5'); rot('C5', 'PESSOAS (digite o HC)'); dash.getCell('D5').fill = fill(CARD);
    TURNOS.forEach((t, i) => {
      const r = 6 + i;
      put('B' + r, t, { size: 18, bold: true, color: 'FFFFFFFF', fill: TC[t], box: true });
      dash.mergeCells(`C${r}:D${r}`);
      const hc = put('C' + r, null, { size: 22, bold: true, color: 'FF222222', fill: YEL, nf: '#,##0', box: true });
      dash.getCell('D' + r).fill = fill(YEL); dash.getCell('D' + r).border = { top: bd, bottom: bd, right: bd };
      hc.dataValidation = { type: 'decimal', operator: 'greaterThanOrEqual', formula1: 0, showErrorMessage: true, errorTitle: 'HC', error: 'Digite o número de pessoas (0 ou mais).' };
    });
    put('B9', 'TOTAL', { size: 11, bold: true, color: MUTED, fill: CARD, box: true });
    dash.mergeCells('C9:D9'); put('C9', { formula: 'SUM(C6:C8)', result: 0 }, { size: 18, bold: true, fill: CARD, nf: '#,##0', box: true });
    dash.getCell('D9').fill = fill(CARD); dash.getCell('D9').border = { top: bd, bottom: bd, right: bd };

    // quadrado 2 — EFICIÊNCIA POR TURNO (volume do dia ÷ HC)
    secao('B11:D11', 'B11', 'EFICIÊNCIA POR TURNO');
    rot('B12', 'TURNO'); rot('C12', 'VOLUME DO DIA'); rot('D12', 'EFICIÊNCIA (vol ÷ HC)');
    TURNOS.forEach((t, i) => {
      const r = 13 + i, col = ['D', 'E', 'F'][i];
      put('B' + r, t, { size: 18, bold: true, color: 'FFFFFFFF', fill: TC[t], box: true });
      put('C' + r, { formula: `Dados!${col}3`, result: T[t] }, { size: 14, bold: true, fill: BG, nf: '#,##0', box: true });
      put('D' + r, { formula: `IF(Dados!D${6 + i}="","—",Dados!D${6 + i})`, result: '—' }, { size: 18, bold: true, color: GREEN, fill: BG, nf: '#,##0.0', box: true });
    });
    put('B16', 'GERAL', { size: 11, bold: true, color: MUTED, fill: CARD, box: true });
    put('C16', { formula: 'Dados!C9', result: T.T1 + T.T2 + T.T3 }, { size: 14, bold: true, fill: CARD, nf: '#,##0', box: true });
    put('D16', { formula: 'IF(Dados!E11="","—",Dados!E11)', result: '—' }, { size: 18, bold: true, color: GREEN, fill: CARD, nf: '#,##0.0', box: true });
    dash.mergeCells('B17:D18');
    put('B17', 'Eficiência = volume do dia ÷ HC. Meta: grupo A ≥ 900 · grupo B ≥ 800 (verde = dentro da meta A, amarelo = entre 800 e 900, vermelho = fora da meta, abaixo de 800). "—" até o HC ser digitado.', { size: 9, italic: true, color: MUTED, wrap: true, h: 'left' });
    dash.addConditionalFormatting({ ref: 'D13:D16', rules: [
      { type: 'expression', formulae: ['AND(ISNUMBER(D13),D13>=900)'], style: { font: { bold: true, color: { argb: 'FF15803D' } } } },
      { type: 'expression', formulae: ['AND(ISNUMBER(D13),D13>=800)'], style: { font: { bold: true, color: { argb: 'FFB45309' } } } },
      { type: 'expression', formulae: ['AND(ISNUMBER(D13),D13<800)'], style: { font: { bold: true, color: { argb: 'FFC8102E' } } } }] });

    // quadrado 3 (maior) — ROTAS DO DIA
    secao('F4:M4', 'F4', 'ROTAS DO DIA  ·  ' + lista.length + (lista.length === 1 ? ' viagem' : ' viagens'));
    ['ID EM DESLOCAMENTO', 'ROTA', 'VOLUME', 'CHEGADA CONSIDERADA', 'TURNO', 'DIA OPERACIONAL', 'SITUAÇÃO', 'OBSERVAÇÃO'].forEach((h, i) => {
      put(String.fromCharCode(70 + i) + '5', h, { size: 9, bold: true, color: MUTED, fill: CARD, wrap: true, h: i === 1 || i === 7 ? 'left' : 'center', indent: i === 1 || i === 7 ? 1 : 0 });
    });
    if (!lista.length) {
      dash.mergeCells(`F${R0}:M${R0}`);
      put('F' + R0, 'Nenhuma rota com chegada planejada neste dia operacional.', { italic: true, color: MUTED, fill: BG });
    }
    lista.forEach(({ it, src }, k) => {
      const r = R0 + k, bg = k % 2 ? CARD : BG;
      const obs = it.vol == null ? 'Sem quantidade (*)' : it.est ? 'Estimativa (sem carga informada)' : '';
      put('F' + r, { formula: `Dados!A${src}`, result: it.id }, { fill: bg, line: true, bold: true });
      put('G' + r, { formula: `IF(Dados!B${src}="","",Dados!B${src})`, result: it.rota }, { fill: bg, line: true, h: 'left', indent: 1 });
      put('H' + r, { formula: `IF(Dados!C${src}="","",Dados!C${src})`, result: it.vol == null ? '' : it.vol }, { fill: bg, line: true, nf: '#,##0', bold: true, color: it.est ? 'FF6D28D9' : TXT });
      put('I' + r, { formula: `Dados!D${src}`, result: it.arr }, { fill: bg, line: true, nf: 'dd/mm/yyyy hh:mm' });
      put('J' + r, { formula: `Dados!E${src}`, result: turnoDe(it.arr, INI) }, { fill: bg, line: true, bold: true });
      put('K' + r, { formula: `Dados!F${src}`, result: it.noDia ? A3 : new Date(diaOp(it.arr) * 86400000) },{ fill: bg, line: true, nf: 'dd/mm/yyyy', color: MUTED });
      put('L' + r, { formula: `Dados!I${src}`, result: it.sit }, { fill: bg, line: true, bold: true });
      put('M' + r, { formula: `IF(Dados!G${src}="","",Dados!G${src})`, result: obs }, { fill: bg, line: true, h: 'left', indent: 1, color: MUTED, size: 9 });
    });
    dash.getRow(5).height = 28; for (let r = 6; r <= MAXR; r++) dash.getRow(r).height = 30;
    // cores por turno e por situação (formatação condicional: acompanha se a aba Dados for editada)
    const cfStyle = (argb) => ({ font: { bold: true, color: { argb: 'FFFFFFFF' } }, fill: { type: 'pattern', pattern: 'solid', bgColor: { argb } } });
    dash.addConditionalFormatting({ ref: `J${R0}:J${RL}`, rules: TURNOS.map((t) => ({ type: 'cellIs', operator: 'equal', formulae: [`"${t}"`], style: cfStyle(TC[t]) })) });
    dash.addConditionalFormatting({ ref: `L${R0}:L${RL}`, rules: SITS.map((s) => ({ type: 'cellIs', operator: 'equal', formulae: [`"${s}"`], style: cfStyle(SC[s]) })) });
    if (semN) {
      dash.mergeCells(`F${RL + 2}:M${RL + 2}`);
      put('F' + (RL + 2), `+ ${semN} ${semN === 1 ? 'rota sem' : 'rotas sem'} chegada planejada (volume ${semV.toLocaleString('pt-BR')}) — ver aba Dados.`, { size: 9, italic: true, color: MUTED, h: 'left' });
    }

    return { wb, resumo: { prev, ate14, T, semP, n } };
  }

  async function gerar(ExcelJS, JSZip, rows, day) {
    const { wb, resumo } = montar(ExcelJS, rows, day);
    const buf = await wb.xlsx.writeBuffer();
    return { buf, resumo };
  }
  root.DESLOC = { montar, gerar, turnoDe, diaOp, INI };
})(typeof globalThis !== 'undefined' ? globalThis : this);
