'use strict';
/* PROCESSO OFICIAL de utilização de sacas com chip (documento "processo_utilizacao_sacas_chip" + planilha de exemplo):
   · todas as sacas do dia da operação, de entrada e de saída; · Chip No. vazio = Rafia, senão Chip;
   · autorizada = destino de desembalagem escrito EXATAMENTE como na lista; · % = Chip ÷ total das autorizadas; meta 95%.
   Lógica pura (testável no Node) e a planilha no mesmo formato do processo. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(); else root.SACASPROC = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const META = 0.95;
  const t = v => (v === null || v === undefined ? '' : String(v));       // sem aparar espaços e sem mudar maiúsculas
  // colunas A a O da exportação do JMS, na mesma ordem
  const COLUNAS = [
    ['Data', r => t(r.queryDate).slice(0, 10), 12], ['Regional', r => t(r.proxyAreaName), 10], ['Estação de ensacamento', r => t(r.proxySiteName), 16], ['Tipo de PDD de empacotamento', r => t(r.proxySiteType), 14],
    ['Tipo de entrada e saída', r => t(r.portName), 14], ['Tipo de ensacamento', r => t(r.packageName), 14], ['Origem da Criação', r => t(r.packageSourceName), 12], ['Número da saca', r => t(r.packageCode), 20], ['Chip No.', r => t(r.chipNo), 18],
    ['Quantidade de itens na embalagem', r => (r.packageQty === null || r.packageQty === undefined || r.packageQty === '' ? '' : Number(r.packageQty)), 14], ['Tempo de ensacamento', r => t(r.scanDateTime), 20], ['Destino de desembalagem', r => t(r.openSiteName), 26],
    ['Horário descarregamento veículo de chegada', r => t(r.arriveTime), 22], ['Tempo de desembalagem', r => t(r.openTime), 20], ['Identificador de pacote de construção cíclica', r => t(r.isLoopPag), 16]
  ];
  const CHIP = r => (t(r.chipNo) === '' ? 'Rafia' : 'Chip');

  /** regs = registros do JMS do dia; lista = unidades autorizadas (grafia exata) */
  function calcular(regs, lista) {
    const autorizadas = new Set(lista), porUnidade = new Map();
    let chip = 0, rafia = 0, divergencias = 0;
    for (const r of regs) {
      const tipo = CHIP(r), ciclico = t(r.isLoopPag).toUpperCase();
      if ((tipo === 'Chip') !== (ciclico === 'Y')) divergencias++;
      const destino = t(r.openSiteName);
      if (!autorizadas.has(destino)) continue;
      let u = porUnidade.get(destino); if (!u) porUnidade.set(destino, u = { unidade: destino, chip: 0, rafia: 0 });
      if (tipo === 'Chip') { u.chip++; chip++; } else { u.rafia++; rafia++; }
    }
    const unidades = Array.from(porUnidade.values()).map(u => Object.assign(u, { total: u.chip + u.rafia, pct: u.chip / (u.chip + u.rafia) })).sort((a, b) => a.unidade.localeCompare(b.unidade, 'pt-BR'));
    const total = chip + rafia, pct = total ? chip / total : null;
    return { sacas: regs.length, chip, rafia, total, pct, status: pct === null ? 'Sem sacas para autorizadas' : pct >= META - 1e-12 ? 'Dentro da meta' : 'Abaixo da meta', unidades,
      comRafia: unidades.filter(u => u.rafia).sort((a, b) => b.rafia - a.rafia || a.pct - b.pct), maiores: unidades.slice().sort((a, b) => b.total - a.total || a.unidade.localeCompare(b.unidade)).slice(0, 3), divergencias };
  }

  /** planilha do processo: sheet0 (A a O + P e Q com fórmulas), Planilha2 (COUNTIFS, meta e status) e Planilha1 (lista) */
  async function planilha(ExcelJS, regs, lista, dia, aoAndar) {
    const R = calcular(regs, lista), autorizadas = new Set(lista), wb = new ExcelJS.Workbook(); wb.creator = 'Painel CGE';
    const cab = (ws, linha, titulos) => titulos.forEach((h, i) => { const c = ws.getCell(linha, i + 1); c.value = h; c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFC8102E' } }; c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }; });
    const s0 = wb.addWorksheet('sheet0', { views: [{ state: 'frozen', ySplit: 1 }] });
    COLUNAS.forEach((c, i) => { s0.getColumn(i + 1).width = c[2]; }); s0.getColumn(16).width = 13; s0.getColumn(17).width = 22;
    cab(s0, 1, COLUNAS.map(c => c[0]).concat(['Chip / Rafia', 'Autori.'])); s0.getRow(1).height = 32;
    for (let i = 0; i < regs.length; i++) {
      const r = regs[i], n = i + 2, destino = t(r.openSiteName);
      s0.addRow(COLUNAS.map(c => { const v = c[1](r); return v === '' ? null : v; }).concat([
        { formula: `IF(I${n}="","Rafia","Chip")`, result: CHIP(r) },
        { formula: `IFERROR(INDEX(Planilha1!$A:$A,MATCH(L${n},Planilha1!$A:$A,0)),"")`, result: autorizadas.has(destino) ? destino : '' }]));
      if (aoAndar && i % 1000 === 999) await aoAndar((i + 1) / regs.length);
    }
    const fim = Math.max(2, regs.length + 1);
    s0.autoFilter = { from: { row: 1, column: 1 }, to: { row: fim, column: 17 } };
    const s2 = wb.addWorksheet('Planilha2', { views: [{ showGridLines: false }] });
    [30, 12, 12, 14, 12].forEach((w, i) => { s2.getColumn(i + 1).width = w; });
    s2.getCell('A1').value = `Utilização de sacas com chip nas unidades autorizadas · operação de ${dia.split('-').reverse().join('/')}`; s2.getCell('A1').font = { bold: true, size: 13 };
    cab(s2, 3, ['Unidade autorizada', 'Chip', 'Rafia', 'Total Geral', '% Chip']);
    const conta = (cel, tipo) => `COUNTIFS(sheet0!$Q$2:$Q$${fim},${cel},sheet0!$P$2:$P$${fim},"${tipo}")`;
    R.unidades.forEach((u, i) => {
      const n = 4 + i;
      s2.getRow(n).values = [u.unidade, { formula: conta('$A' + n, 'Chip'), result: u.chip }, { formula: conta('$A' + n, 'Rafia'), result: u.rafia }, { formula: `B${n}+C${n}`, result: u.total }, { formula: `IFERROR(B${n}/D${n},0)`, result: u.pct }];
      s2.getCell(n, 5).numFmt = '0.00%';
      if (u.rafia) s2.getCell(n, 3).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFDE2E6' } };
    });
    const ult = 3 + R.unidades.length, nt = ult + 1, soma = (col, valor) => (R.unidades.length ? { formula: `SUM(${col}4:${col}${ult})`, result: valor } : 0);
    s2.getRow(nt).values = ['Total Geral', soma('B', R.chip), soma('C', R.rafia), soma('D', R.total), { formula: `IFERROR(B${nt}/D${nt},0)`, result: R.pct || 0 }];
    s2.getRow(nt).font = { bold: true }; s2.getCell(nt, 5).numFmt = '0.00%';
    for (let n = 4; n <= nt; n++) for (let c = 1; c <= 5; c++) s2.getCell(n, c).border = { bottom: { style: 'thin', color: { argb: 'FFD5DCE5' } } };
    s2.getCell(nt + 2, 1).value = 'Meta'; s2.getCell(nt + 2, 2).value = META; s2.getCell(nt + 2, 2).numFmt = '0%';
    s2.getCell(nt + 3, 1).value = 'Status'; s2.getCell(nt + 3, 2).value = { formula: `IF(E${nt}>=B${nt + 2},"Dentro da meta","Abaixo da meta")`, result: R.pct !== null && R.pct >= META - 1e-12 ? 'Dentro da meta' : 'Abaixo da meta' };
    s2.getCell(nt + 3, 2).font = { bold: true };
    if (R.divergencias) { s2.getCell(nt + 5, 1).value = `Atenção: ${R.divergencias} saca(s) com Chip No. e identificador cíclico em desacordo (a classificação segue o Chip No.).`; s2.getCell(nt + 5, 1).font = { color: { argb: 'FFB45309' }, bold: true }; }
    const s1 = wb.addWorksheet('Planilha1'); s1.getColumn(1).width = 32;
    s1.addRow(['Unidades autorizadas']); s1.getRow(1).font = { bold: true }; lista.forEach(x => s1.addRow([x]));
    return { wb, resumo: R };
  }
  const situacao = (chip, total) => (!total ? 'Sem sacas para autorizadas' : chip / total >= META - 1e-12 ? 'Dentro da meta' : 'Abaixo da meta');
  /** mês dia a dia. dias = [{dia, linhas|null, incompleto}] com linhas {dest, chip, obrig}; linhas null = dia ainda não lido */
  function calcularMes(dias) {
    const un = new Map(); let chip = 0, rafia = 0, dentro = 0, comSaca = 0;
    const lista = dias.map(d => {
      if (!d.linhas) return { dia: d.dia, lido: false };
      let c = 0, f = 0;
      for (const l of d.linhas) {
        if (!l.obrig) continue;
        let u = un.get(l.dest); if (!u) un.set(l.dest, u = { unidade: l.dest, chip: 0, rafia: 0, dias: new Set(), diasRafia: new Set() });
        u.dias.add(d.dia);
        if (l.chip) { c++; u.chip++; } else { f++; u.rafia++; u.diasRafia.add(d.dia); }
      }
      chip += c; rafia += f; if (c + f) { comSaca++; if (situacao(c, c + f) === 'Dentro da meta') dentro++; }
      return { dia: d.dia, lido: true, incompleto: !!d.incompleto, chip: c, rafia: f, total: c + f, pct: c + f ? c / (c + f) : null, status: situacao(c, c + f), acumulado: chip + rafia ? chip / (chip + rafia) : null };
    });
    const total = chip + rafia;
    return { dias: lista, chip, rafia, total, pct: total ? chip / total : null, status: situacao(chip, total), diasComSaca: comSaca, diasNaMeta: dentro,
      faltam: lista.filter(d => !d.lido || d.incompleto).map(d => d.dia),
      unidades: Array.from(un.values()).map(u => ({ unidade: u.unidade, chip: u.chip, rafia: u.rafia, total: u.chip + u.rafia, pct: u.chip / (u.chip + u.rafia), dias: u.dias.size, diasRafia: u.diasRafia.size })).sort((a, b) => a.unidade.localeCompare(b.unidade, 'pt-BR')) };
  }
  /** Excel do mês: aba "Dia a dia" e aba "Por unidade", com totais e percentuais em fórmula */
  function planilhaMes(ExcelJS, M, titulo) {
    const wb = new ExcelJS.Workbook(); wb.creator = 'Painel CGE';
    const dm = d => d.split('-').reverse().join('/');
    const aba = (nome, larguras, titulos, linhas, colChip, colRafia, colTotal, colPct, colStatus) => {
      const ws = wb.addWorksheet(nome, { views: [{ state: 'frozen', ySplit: 3 }] }); larguras.forEach((w, i) => { ws.getColumn(i + 1).width = w; });
      ws.getCell('A1').value = titulo + (M.faltam.length ? ` · ATENÇÃO: ${M.faltam.length} dia(s) sem leitura completa` : ''); ws.getCell('A1').font = { bold: true, size: 13, color: { argb: M.faltam.length ? 'FFC8102E' : 'FF1C2733' } };
      titulos.forEach((h, i) => { const c = ws.getCell(3, i + 1); c.value = h; c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFC8102E' } }; c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; });
      const pctF = (n, res) => ({ formula: `IF(${colTotal}${n}=0,"",${colChip}${n}/${colTotal}${n})`, result: res === null ? '' : res });
      const statusF = (n, res) => ({ formula: `IF(${colTotal}${n}=0,"Sem sacas para autorizadas",IF(${colChip}${n}/${colTotal}${n}>=${META},"Dentro da meta","Abaixo da meta"))`, result: res });
      linhas.forEach((l, i) => {
        const n = 4 + i, row = ws.getRow(n);
        row.getCell(1).value = l.nome;
        if (l.vazio) { row.getCell(colStatus || colPct).value = l.vazio; return; }
        row.getCell(colChip).value = l.chip; row.getCell(colRafia).value = l.rafia; row.getCell(colTotal).value = { formula: `${colChip}${n}+${colRafia}${n}`, result: l.chip + l.rafia };
        row.getCell(colPct).value = pctF(n, l.pct); row.getCell(colPct).numFmt = '0.00%';
        if (colStatus) row.getCell(colStatus).value = statusF(n, l.status);
        (l.extra || []).forEach(([col, v]) => { row.getCell(col).value = v; });
      });
      const ult = 3 + linhas.length, nt = ult + 1, row = ws.getRow(nt), soma = (col, res) => (linhas.length ? { formula: `SUM(${col}4:${col}${ult})`, result: res } : 0);
      row.getCell(1).value = 'Total Geral'; row.getCell(colChip).value = soma(colChip, M.chip); row.getCell(colRafia).value = soma(colRafia, M.rafia); row.getCell(colTotal).value = soma(colTotal, M.total);
      row.getCell(colPct).value = { formula: `IF(${colTotal}${nt}=0,"",${colChip}${nt}/${colTotal}${nt})`, result: M.pct === null ? '' : M.pct }; row.getCell(colPct).numFmt = '0.00%';
      if (colStatus) row.getCell(colStatus).value = statusF(nt, M.status);
      row.font = { bold: true };
      for (let n = 4; n <= nt; n++) for (let c = 1; c <= titulos.length; c++) ws.getCell(n, c).border = { bottom: { style: 'thin', color: { argb: 'FFD5DCE5' } } };
    };
    aba('Dia a dia', [14, 12, 12, 14, 12, 28, 16], ['Dia', 'Chip', 'Rafia', 'Total Geral', '% Chip', 'Status', '% acumulado no mês'],
      M.dias.map(d => (!d.lido ? { nome: dm(d.dia), vazio: 'Dia não lido' } : { nome: dm(d.dia) + (d.incompleto ? ' (incompleto)' : ''), chip: d.chip, rafia: d.rafia, pct: d.pct, status: d.status, extra: [['G', d.acumulado === null ? '' : d.acumulado]] })), 'B', 'C', 'D', 'E', 'F');
    wb.getWorksheet('Dia a dia').getColumn(7).numFmt = '0.00%';
    aba('Por unidade', [30, 12, 12, 14, 12, 28, 14, 14], ['Unidade autorizada', 'Chip', 'Rafia', 'Total Geral', '% Chip', 'Status', 'Dias com saca', 'Dias com ráfia'],
      M.unidades.map(u => ({ nome: u.unidade, chip: u.chip, rafia: u.rafia, pct: u.pct, status: situacao(u.chip, u.total), extra: [['G', u.dias], ['H', u.diasRafia]] })), 'B', 'C', 'D', 'E', 'F');
    return wb;
  }
  return { META, COLUNAS, calcular, calcularMes, planilha, planilhaMes };
});
