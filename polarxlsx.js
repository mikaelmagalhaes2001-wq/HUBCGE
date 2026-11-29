'use strict';
/* Planilhas (ExcelJS) do módulo Sorter · Polar: a programação proposta e os relatórios baixados do JMS. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(); else root.POLARXLSX = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const argb = h => 'FF' + h.replace('#', '');
  const fill = h => ({ type: 'pattern', pattern: 'solid', fgColor: { argb: argb(h) } });
  const B = { style: 'thin', color: { argb: 'FFD5DCE5' } }, borda = { top: B, bottom: B, left: B, right: B };
  const p3 = k => String(k).padStart(3, '0');
  const COR = { R: '#C8102E', G: '#15803D' };
  const nomeCor = c => (c === 'R' ? 'VERMELHA' : 'VERDE');

  function aba(wb, nome, titulo, sub, cab, larg, cor) {
    const ws = wb.addWorksheet(nome, { views: [{ state: 'frozen', ySplit: 4, showGridLines: false }], properties: { tabColor: { argb: argb(cor || '#C8102E') } }, pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 } });
    larg.forEach((w, i) => { ws.getColumn(i + 1).width = w; });
    ws.mergeCells(1, 1, 1, larg.length); const t = ws.getCell(1, 1); t.value = titulo; t.font = { name: 'Segoe UI', size: 14, bold: true, color: { argb: 'FFFFFFFF' } }; t.fill = fill('#1E2A38'); ws.getRow(1).height = 26;
    ws.mergeCells(2, 1, 2, larg.length); const s = ws.getCell(2, 1); s.value = sub; s.font = { name: 'Segoe UI', size: 9, color: { argb: 'FF5F6E7C' } }; s.alignment = { wrapText: true, vertical: 'middle' }; ws.getRow(2).height = 28;
    cab.forEach((h, i) => { const c = ws.getCell(4, i + 1); c.value = h; c.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = fill('#C8102E'); c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; c.border = borda; });
    ws.getRow(4).height = 30;
    return ws;
  }
  function linhas(ws, dados, pintar) {
    dados.forEach((l, i) => {
      const row = ws.getRow(5 + i);
      l.forEach((v, j) => { const c = row.getCell(j + 1); c.value = v === '' ? null : v; c.font = { name: 'Segoe UI', size: 10 }; c.border = borda; c.alignment = { vertical: 'middle', horizontal: typeof v === 'number' ? 'center' : 'left' }; if (typeof v === 'number') c.numFmt = '#,##0'; if (i % 2) c.fill = fill('#F4F6F9'); });
      if (pintar) pintar(row, i);
    });
    if (dados.length) ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4 + dados.length, column: dados[0].length } };
  }
  const saco = (row, col, cor) => { const c = row.getCell(col); c.fill = fill(COR[cor]); c.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: 'FFFFFFFF' } }; c.alignment = { horizontal: 'center', vertical: 'middle' }; };

  function programacao(ExcelJS, x) {
    const { R, G, dem, fonte } = x, wb = new ExcelJS.Workbook(); wb.creator = 'Painel CGE';
    const sub = `Proposta gerada em ${new Date().toLocaleString('pt-BR')} · ${R.opcoes.modo === 'ideal' ? 'redistribuição ideal' : 'ajuste mínimo (até ' + R.opcoes.maxTrocas + ' trocas)'} · demanda ${R.dias.join(', ')} · mapa atual: ${fonte === 'sorter' ? 'plano do sorter' : 'etiquetas do código'} · plano JMS ${dem.plano}. É uma PROPOSTA: nada foi alterado no JMS nem no sorter.`;
    let ws = aba(wb, 'Trocas', 'PROGRAMAÇÃO DO SORTER · O QUE MUDAR', sub, ['#', 'Saída', 'Lado', 'Sai', 'Saca hoje', 'Entra', 'Saca nova', 'Peças/dia hoje', 'Peças/dia na proposta', 'Feito?'], [5, 8, 9, 34, 12, 34, 12, 14, 16, 9]);
    linhas(ws, R.trocas.map((t, i) => [i + 1, p3(t.saida), t.lado, t.sai, nomeCor(t.corAntes), t.entra, nomeCor(t.corDepois), Math.round(t.cargaAntes), Math.round(t.cargaDepois), '']), (row, i) => { saco(row, 5, R.trocas[i].corAntes); saco(row, 7, R.trocas[i].corDepois); });
    const antes = new Map(R.antes.saidas.map(s => [s.k, s]));
    for (const lado of ['dentro', 'fora']) {
      const L = R.depois.saidas.filter(s => s.lado === lado);
      ws = aba(wb, lado === 'dentro' ? 'Lado de dentro (ímpares)' : 'Lado de fora (pares)', 'MAPA PROPOSTO · LADO DE ' + lado.toUpperCase(), sub, ['Saída', 'Saca', 'Destino', 'Códigos / segmentos', 'Peças/dia', 'Pico por hora', 'Hoje era'], [8, 12, 36, 60, 12, 12, 34], '#1E2A38');
      linhas(ws, L.map(s => [p3(s.k), nomeCor(s.cor), s.id, Array.from(G.get(s.id).codigos).join(' '), Math.round(s.dia), Math.round(s.pico), antes.get(s.k).id === s.id ? 'igual' : antes.get(s.k).id]), (row, i) => { saco(row, 2, L[i].cor); if (antes.get(L[i].k).id !== L[i].id) row.getCell(3).fill = fill('#FFF3B0'); });
    }
    ws = aba(wb, 'Antes x Depois', 'GANHOS DA PROPOSTA', sub, ['Medida', 'Hoje', 'Proposta'], [52, 16, 16], '#15803D');
    const a = R.antes, d = R.depois;
    linhas(ws, [['Saída mais carregada (peças/dia)', Math.round(a.maior), Math.round(d.maior)], ['Maior hora de pico numa saída', Math.round(a.maiorPico), Math.round(d.maiorPico)], ['Blocos separados de saca vermelha', a.blocosVermelhos, d.blocosVermelhos], ['Equilíbrio entre as 4 áreas (%)', Math.round(a.equilibrio * 100), Math.round(d.equilibrio * 100)], ['Saídas pesadas lado a lado', a.vizinhasPesadas, d.vizinhasPesadas], ['Saídas com saca vermelha', a.vermelhas, d.vermelhas], ['Saídas que mudam', 0, R.trocas.length]]);
    ws = aba(wb, 'Demanda por destino', 'DEMANDA E SAÍDAS POR DESTINO', sub, ['Destino', 'Saca', 'Peças/dia no cálculo', 'Pico por hora', 'Triado (mediana)', 'A chegar hoje', 'Saídas hoje', 'Saídas na proposta'], [36, 12, 18, 12, 16, 14, 22, 22], '#0369A1');
    linhas(ws, R.porGrupo.map(g => [g.id, nomeCor(g.cor), Math.round(g.dia), Math.round(g.pico), Math.round(g.processado), R.rec ? g.aReceber : '', g.antes.map(p3).join(' '), g.depois.map(p3).join(' ')]), (row, i) => saco(row, 2, R.porGrupo[i].cor));
    const fora = R.semMapa.map(s => ['Saída ' + p3(s[0]) + ' sem destino no mapa', Math.round(s[1])]).concat(R.rec ? Object.entries(R.rec.sem).sort((p, q) => q[1] - p[1]).map(s => ['A chegar sem saída no mapa: ' + s[0], s[1]]) : []);
    if (fora.length) { ws = aba(wb, 'Fora do mapa', 'O QUE NÃO ENTROU NA CONTA', sub, ['O que é', 'Peças'], [60, 14], '#B45309'); linhas(ws, fora); }
    return wb;
  }
  // nomes das colunas conhecidas dos relatórios do Polar; campo desconhecido sai com o nome do JMS
  const NOMES = { dia: 'Dia consultado', scanTime: 'Data de digitalização', networkCode: 'Código da filial', networkName: 'Filial', centerCode: 'Código do centro', centerName: 'Centro', equipmentCode: 'Equipamento', equipmentName: 'Nome do equipamento', sortingPlanCode: 'Plano de triagem', operateType: 'Modo de operação', gridNo: 'Saída', pallCount: 'Total triado', supplyDeskNo: 'Estação de fornecimento', deskNo: 'Estação de fornecimento', sortVolume: 'Volume triado', effTimes: 'Horas efetivas', avgEffTimes: 'Média por hora', peak: 'Pico', disCount: 'Total de triagens', norDisCount: 'Triagens normais', abnorDisCount: 'Triagens anormais', eqType: 'Tipo de equipamento', startTime: 'Início', endTime: 'Fim', endScanTime: 'Digitalização até', reportScanTime: 'Hora do relatório', supplyDeskCode: 'Estação de fornecimento', scanCount: 'Volume fornecido', maxCount: 'Pico', agentName: 'Regional', agentCode: 'Código da regional', totalCount: 'Total', normalCount: 'Triagem normal', normalRate: 'Taxa normal', abnormalCount: 'Triagem anormal', abnormalRate: 'Taxa anormal', scanStartTime: 'Digitalização de', scanEndTime: 'Digitalização até', reportEndTime: 'Relatório atualizado até', sortingTotal: 'Total de triagem', sucSorting: 'Triagem normal', sucSortingRate: 'Taxa de triagem normal', errSorting: 'Triagem anormal', errSortingRate: 'Taxa de triagem anormal', maxSorting: 'Volume de pico', norDisRate: 'Taxa de triagens normais', abnorDisRate: 'Taxa de triagens anormais' };
  const IGNORAR = new Set(['PAGEHELPER_ROW_ID', 'ROW_ID', 'operateTypeCode', 'dateType', '1']);
  function relatorio(ExcelJS, nome, regs, ini, fim) {
    const wb = new ExcelJS.Workbook(); wb.creator = 'Painel CGE';
    // colunas com nome de pessoa não entram
    const chaves = []; regs.forEach(r => Object.keys(r).forEach(k => { if (!chaves.includes(k) && !IGNORAR.has(k) && !/user|emp(name|loyee)|packer|operator|scanman|createby|updateby/i.test(k)) chaves.push(k); }));
    const ws = aba(wb, 'Relatório', nome, `Período ${ini} a ${fim} · baixado do JMS em ${new Date().toLocaleString('pt-BR')} · ${regs.length} linhas`, chaves.map(k => NOMES[k] || k), chaves.map(k => Math.min(34, Math.max(12, (NOMES[k] || k).length + 2))), '#1E2A38');
    linhas(ws, regs.map(r => chaves.map(k => { const v = r[k]; return v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : v; })));
    return wb;
  }
  return { programacao, relatorio };
});
