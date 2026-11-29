/* expdet.js — planilha detalhada do "Sem bipe na expedição": aba Resumo (tabelas dinâmicas por fórmula + gráficos),
 * aba Detalhado (1 linha por remessa) e aba Histórico de bipes. Gráficos são inseridos no .xlsx via JSZip
 * (o ExcelJS não cria gráficos). Roda no navegador e no Node (testes). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./expcore.js'));
  else root.ExpDet = factory(root.ExpCore);
})(typeof self !== 'undefined' ? self : this, function (X) {
  'use strict';

  // [cabeçalho, chave em linhas, largura, tipo] — tipo: t=texto, n=número, d=data/hora, f=fórmula (preenchida à parte)
  var COLS = [
    ['Remessa', 'Remessa', 18, 'n'], ['Pedidos', 'Pedidos', 8, 'n'], ['Nome fantasia', 'Nome fantasia', 22, 't'],
    ['Origem do pedido', 'Origem do pedido', 14, 't'], ['Tipo de produto', 'Tipo de produto', 10, 't'], ['Base remetente', 'Base remetente', 20, 't'],
    ['Regional destino', 'Regional destino', 12, 't'], ['Estado destino', 'Estado destino', 10, 't'], ['Base de entrega', 'Base de entrega', 18, 't'],
    ['Tipo da última operação', 'Tipo da última operação', 32, 't'], ['Operador do último bipe', 'Operador do último bipe', 28, 't'],
    ['Responsável provável', 'Responsável provável', 26, 't'], ['Papel do responsável', 'Papel do responsável', 30, 't'],
    ['Saca (lote)', 'Saca (lote)', 18, 't'], ['Sem bipe na mesma saca', 'Sem bipe na mesma saca', 12, 'n'], ['Situação da saca', 'Situação da saca', 32, 't'],
    ['Bipou a saca no CGE', 'Bipou a saca no CGE', 26, 't'], ['Hora bipe da saca', 'Hora bipe da saca', 19, 'd'],
    ['Colaborador carregamento saída', 'Colaborador carregamento saída', 28, 't'], ['Hora carregamento saída', 'Hora carregamento saída', 19, 'd'],
    ['ID viagem de saída', 'ID viagem de saída', 18, 't'], ['Linha viagem de saída', 'Linha viagem de saída', 26, 't'], ['Placa de saída', 'Placa de saída', 10, 't'],
    ['Saída do veículo', 'Saída do veículo', 19, 'd'], ['Destino da saída', 'Destino da saída', 18, 't'], ['Remessa bipada no carregamento?', 'Remessa bipada no carregamento?', 14, 't'],
    ['Conclusão', 'Conclusão', 70, 't'], ['Último bipe no CGE (quem)', 'Último bipe no CGE (quem)', 26, 't'], ['Último bipe no CGE (tipo)', 'Último bipe no CGE (tipo)', 22, 't'], ['Hora último bipe CGE', 'Hora último bipe CGE', 19, 'd'], ['Turno último bipe CGE', 'Turno último bipe CGE', 14, 't'], ['Último bipe x viagem', 'Último bipe x viagem', 34, 't'], ['Último bipe = responsável da viagem?', 'Último bipe = responsável da viagem?', 20, 't'], ['Viagem de saída (usada)', 'Viagem de saída (usada)', 18, 't'], ['Vínculo com a viagem', 'Vínculo com a viagem', 34, 't'], ['Estado da viagem de saída', 'Estado da viagem de saída', 14, 't'],
    ['Saída planejada', 'Saída planejada', 19, 'd'], ['Carga início (viagem)', 'Carga início (viagem)', 19, 'd'], ['Carga fim (viagem)', 'Carga fim (viagem)', 19, 'd'], ['Lacre (viagem)', 'Lacre (viagem)', 19, 'd'],
    ['Quem lacrou', 'Quem lacrou', 26, 't'], ['Saída real', 'Saída real', 19, 'd'], ['Quem bateu ponto de saída', 'Quem bateu ponto de saída', 26, 't'], ['Carregadores da viagem de saída', 'Carregadores da viagem de saída', 40, 't'],
    ['Remessa x janela da viagem', 'Remessa x janela da viagem', 44, 't'], ['Chegada no destino', 'Chegada no destino', 19, 'd'], ['Deslacre no destino', 'Deslacre no destino', 19, 'd'],
    ['Linha do tempo no CGE', 'Linha do tempo no CGE', 70, 't'],
    ['Última operação', 'Última operação', 19, 'd'],
    ['Último bipe (sistema)', 'Último bipe (sistema)', 19, 'd'], ['Último bipe sistema (quem)', 'Último bipe sistema (quem)', 26, 't'], ['Último bipe sistema (tipo)', 'Último bipe sistema (tipo)', 26, 't'], ['Último bipe sistema (base)', 'Último bipe sistema (base)', 20, 't'],
    ['Última movimentação (real)', 'Última movimentação (real)', 19, 'd'], ['Fonte da última movimentação', 'Fonte da última movimentação', 26, 't'], ['Turno última movimentação', 'Turno última movimentação', 14, 't'], ['Dia da última movimentação', 'Dia da última movimentação', 14, 't'],
    ['Parado há (h)', 'Parado há (h)', 10, 'n'], ['Faixa de tempo parado', 'Faixa de tempo parado', 16, 't'], ['Histórico x relatório', 'Histórico x relatório', 32, 't'], ['Histórico x relatório (min)', 'Histórico x relatório (min)', 14, 'n'],
    ['Data', null, 12, 'f'], ['Hora', null, 10, 'f'], ['Turno', null, 10, 'f'],
    ['Aging', 'Aging', 26, 't'], ['Pacote problemático', 'Pacote problemático', 34, 't'], ['ID origem p/ CGE', 'ID origem p/ CGE', 18, 't'],
    ['Classificação do ID', 'Classificação do ID', 16, 't'], ['Base origem (carregamento)', 'Base origem (carregamento)', 20, 't'],
    ['Carregamento origem', 'Carregamento origem', 19, 'd'], ['Operador carregamento origem', 'Operador carregamento origem', 28, 't'],
    ['Lote esperado', 'Lote esperado', 18, 't'], ['Linha da viagem', 'Linha da viagem', 26, 't'], ['Placa', 'Placa', 10, 't'],
    ['Chegada CGE (viagem)', 'Chegada CGE (viagem)', 19, 'd'], ['Deslacre CGE', 'Deslacre CGE', 19, 'd'], ['Bipe de chegada CGE', 'Bipe de chegada CGE', 19, 'd'],
    ['Operador chegada CGE', 'Operador chegada CGE', 26, 't'], ['Descarga CGE (bipou?)', 'Descarga CGE (bipou?)', 12, 't'],
    ['Colaborador descarga', 'Colaborador descarga', 26, 't'], ['Hora descarga', 'Hora descarga', 19, 'd'], ['Lote no último bipe', 'Lote no último bipe', 18, 't'],
    ['Lote confere?', 'Lote confere?', 22, 't'], ['Bipes no CGE', 'Bipes no CGE', 10, 'n'], ['Bipes total', 'Bipes total', 10, 'n'],
    ['Diagnóstico', 'Diagnóstico', 42, 't'],
    ['Descarga no relatório', 'Descarga no relatório', 19, 'd'], ['Colaborador descarga (relatório)', 'Colaborador descarga (relatório)', 26, 't'],
    ['ID viagem recebida (relatório)', 'ID viagem recebida (relatório)', 20, 't'], ['Última parada (relatório)', 'Última parada (relatório)', 18, 't'],
    ['Próxima parada do lote', 'Próxima parada do lote', 18, 't'], ['Viagem candidata (hipótese)', 'Viagem candidata (hipótese)', 20, 't'],
    ['Linha da viagem candidata', 'Linha da viagem candidata', 24, 't'], ['Placa da viagem candidata', 'Placa da viagem candidata', 12, 't'],
    ['Carregadores da viagem candidata', 'Carregadores da viagem candidata', 40, 't'],
    ['Carregamento x descarga', 'Carregamento x descarga', 34, 't'], ['Atraso descarga→carregamento (min)', 'Atraso descarga→carregamento (min)', 16, 'n'],
    ['Turno descarga', 'Turno descarga', 12, 't'], ['Turno ensacamento', 'Turno ensacamento', 12, 't'], ['Turno carregamento saída', 'Turno carregamento saída', 14, 't'], ['Turno do responsável', 'Turno do responsável', 14, 't'],
    ['Hora cheia', null, 10, 'f'],
    ['Segmento (3 segmentos)', 'Segmento (3 segmentos)', 16, 't'], ['2º segmento', '2º segmento', 11, 't'], ['Base do segmento (plano)', 'Base do segmento (plano)', 18, 't'], ['Antecessor (plano)', 'Antecessor (plano)', 14, 't'],
    ['Tipo de linha (plano)', 'Tipo de linha (plano)', 10, 't'], ['Doca (plano)', 'Doca (plano)', 14, 't'], ['Linha de esteira (plano)', 'Linha de esteira (plano)', 12, 't'], ['Esteira (plano)', 'Esteira (plano)', 12, 't'],
    ['Horário de expedição (plano)', 'Horário de expedição (plano)', 30, 't'], ['Gestor (plano)', 'Gestor (plano)', 22, 't'], ['Própria/Franquia', 'Própria/Franquia', 12, 't'], ['Origem (plano)', 'Origem (plano)', 12, 't'], ['Rota atual (plano)', 'Rota atual (plano)', 30, 't'], ['Segmento no plano?', 'Segmento no plano?', 14, 't']
  ];
  // Cruza cada remessa com o plano de docas (plano-docas.js): 2º segmento -> doca, esteira, horário de expedição, gestor
  function enriquecerPlano(linhas) {
    var P = (typeof self !== 'undefined' && self.PLANO_DOCAS) || (typeof root !== 'undefined' && root.PLANO_DOCAS) || {};
    linhas.forEach(function (r) {
      var parts = String(r['Segmento (3 segmentos)'] || '').split(','); var seg = (parts[1] || '').trim().toUpperCase(); r['2º segmento'] = seg || '';
      var p = seg ? P[seg] : null;
      if (!seg) { r['Segmento no plano?'] = ''; return; }
      if (!p) { r['Segmento no plano?'] = 'NÃO CADASTRADO'; return; }
      r['Segmento no plano?'] = 'Sim'; r['Base do segmento (plano)'] = p.base || ''; r['Antecessor (plano)'] = p.ant || ''; r['Tipo de linha (plano)'] = p.linha || ''; r['Doca (plano)'] = p.doca || '';
      r['Linha de esteira (plano)'] = p.lin || ''; r['Esteira (plano)'] = p.est || ''; r['Horário de expedição (plano)'] = p.hexp || ''; r['Gestor (plano)'] = p.gestor || ''; r['Própria/Franquia'] = p.tipo || ''; r['Origem (plano)'] = p.orig || ''; r['Rota atual (plano)'] = p.rota || '';
    });
  }
  var LET = function (i) { var s = ''; i++; while (i > 0) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  var COL = {}; COLS.forEach(function (c, i) { COL[c[0]] = LET(i); });
  var INK = 'FF1E2A38', RED = 'FFC8102E', GREY = 'FFF4F6F9'; // mesmas cores do Recebimento (cabeçalho escuro, destaque vermelho, zebra cinza)

  function esc(v) { return String(v).replace(/[~*?]/g, '~$&').replace(/"/g, '""'); }
  function xmlEsc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function topN(rows, key, n) {
    var m = {}; rows.forEach(function (r) { var k = String(r[key] == null || r[key] === '' ? '(sem informação)' : r[key]); m[k] = (m[k] || 0) + 1; });
    var a = Object.keys(m).map(function (k) { return [k, m[k]]; }).sort(function (x, y) { return y[1] - x[1] || x[0].localeCompare(y[0], 'pt-BR'); });
    return n ? a.slice(0, n) : a;
  }

  function buildDetalhado(ExcelJS, linhas, historico, opts) {
    opts = opts || {};
    enriquecerPlano(linhas);
    var n = linhas.length, last = Math.max(n + 1, 2);
    var wb = new ExcelJS.Workbook(); wb.creator = 'Painel CGE'; wb.calcProperties = { fullCalcOnLoad: true };
    var rs = wb.addWorksheet('Resumo', { views: [{ showGridLines: false }], properties: { tabColor: { argb: RED } }, pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
    var ds = wb.addWorksheet('Detalhado', { views: [{ state: 'frozen', xSplit: 1, ySplit: 1 }] });
    var hs = wb.addWorksheet('Histórico de bipes', { views: [{ state: 'frozen', ySplit: 1 }] });

    // ---------- Detalhado ----------
    ds.addRow(COLS.map(function (c) { return c[0]; }));
    var hr = ds.getRow(1); hr.height = 30;
    COLS.forEach(function (c, i) {
      var cell = hr.getCell(i + 1);
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, name: 'Calibri', size: 10 };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: c[3] === 'f' ? 'FF3A4A5C' : INK } };
      cell.alignment = { vertical: 'middle', wrapText: true };
      ds.getColumn(i + 1).width = c[2];
    });
    var L = COL['Última movimentação (real)']; // Data/Hora/Turno saem da ÚLTIMA MOVIMENTAÇÃO REAL (último bipe do histórico; sem histórico, o horário do relatório)
    linhas.forEach(function (r, idx) {
      var row = idx + 2;
      var vals = COLS.map(function (c) {
        if (c[3] === 'f') return null;
        var v = r[c[1]];
        if (c[3] === 'd') return X.parseTime(v);
        if (c[3] === 'n') { var x = Number(v); return v === '' || v == null ? null : (isFinite(x) ? x : v); }
        return v === '' || v == null ? null : v;
      });
      var x = ds.addRow(vals);
      var d = X.parseTime(r['Última movimentação (real)'] || r['Última operação']), sr = d ? X.serial(d) : null;
      COLS.forEach(function (c, i) { if (c[3] === 'd') x.getCell(i + 1).numFmt = 'dd/mm/yyyy hh:mm:ss'; });
      var cD = x.getCell(COL['Data']);
      cD.value = { formula: 'IF(' + L + row + '="","",INT(' + L + row + '))', result: d ? Math.floor(sr) : '' }; cD.numFmt = 'dd/mm/yyyy';
      var cH = x.getCell(COL['Hora']);
      cH.value = { formula: 'IF(' + L + row + '="","",' + L + row + '-INT(' + L + row + '))', result: d ? sr - Math.floor(sr) : '' }; cH.numFmt = 'hh:mm:ss';
      var hz = COL['Hora'] + row;
      x.getCell(COL['Turno']).value = {
        formula: 'IF(' + hz + '="","",IF(AND(' + hz + '>=TIME(6,0,0),' + hz + '<TIME(14,0,0)),"Turno 1",IF(AND(' + hz + '>=TIME(14,0,0),' + hz + '<TIME(22,0,0)),"Turno 2","Turno 3")))',
        result: d ? X.turnoOf(d) : ''
      };
      x.getCell(COL['Hora cheia']).value = { formula: 'IF(' + hz + '="","",HOUR(' + hz + '))', result: d ? d.getUTCHours() : '' };
    });
    ds.autoFilter = { from: 'A1', to: LET(COLS.length - 1) + last };
    ds.addConditionalFormatting({ ref: COL['Lote confere?'] + '2:' + COL['Lote confere?'] + last, rules: [
      { type: 'cellIs', operator: 'equal', formulae: ['"Divergente"'], style: { font: { color: { argb: 'FFC8102E' }, bold: true } } },
      { type: 'cellIs', operator: 'equal', formulae: ['"Sem lote no último bipe"'], style: { font: { color: { argb: 'FFB45309' }, bold: true } } }] });

    // ---------- Histórico de bipes ----------
    // Só o que explica o bipe. Os demais campos brutos do JMS não entram: eram quase toda a memória da planilha (e travavam a extensão).
    var HIST = [['billNo', 'Remessa', 20], ['scanDate', 'Data e hora do bipe', 20], ['scanType', 'Tipo de bipe', 36], ['inputDept', 'Base do bipe', 22], ['scanEmp', 'Quem bipou', 30], ['belongNo', 'Saca (lote)', 18], ['transferCode', 'ID da viagem', 20], ['upOrNextStation', 'Parada anterior ou próxima', 26]];
    hs.addRow(HIST.map(function (h) { return h[1]; }));
    HIST.forEach(function (k, i) {
      var c = hs.getRow(1).getCell(i + 1);
      c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: INK } };
      hs.getColumn(i + 1).width = k[2];
    });
    (historico || []).forEach(function (h) {
      hs.addRow(HIST.map(function (k) { var v = h[k[0]]; if (v === undefined || v === null || v === '') return null; return typeof v === 'object' ? JSON.stringify(v) : v; }));
    });
    if (historico && historico.length) hs.autoFilter = { from: 'A1', to: 'H' + (historico.length + 1) };

    // ---------- Por saca (quem ensacou, quem carregou, o que foi e não foi bipado) ----------
    (function () {
      var ps = wb.addWorksheet('Por saca', { views: [{ state: 'frozen', ySplit: 1 }] });
      var cab = ['Saca (lote)', 'Remessas sem bipe', 'Situação da saca', 'Bipou a saca no CGE', 'Hora bipe da saca', 'Colaborador carregamento saída', 'Hora carregamento saída', 'ID viagem de saída', 'Placa de saída', 'Linha viagem de saída', 'Responsável provável', 'Remessas (amostra)'];
      ps.addRow(cab);
      cab.forEach(function (k, i) { var c = ps.getRow(1).getCell(i + 1); c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: INK } }; ps.getColumn(i + 1).width = [18, 12, 32, 26, 19, 28, 19, 18, 10, 26, 26, 50][i]; });
      var g = {}; linhas.forEach(function (r) { var k = r['Saca (lote)'] || '(sem saca)'; (g[k] = g[k] || []).push(r); });
      Object.keys(g).sort(function (a, b) { return g[b].length - g[a].length; }).forEach(function (k) {
        var l = g[k], f = l[0];
        var x = ps.addRow([k, l.length, f['Situação da saca'], f['Bipou a saca no CGE'], X.parseTime(f['Hora bipe da saca']), f['Colaborador carregamento saída'], X.parseTime(f['Hora carregamento saída']), f['ID viagem de saída'], f['Placa de saída'], f['Linha viagem de saída'], f['Responsável provável'], l.slice(0, 5).map(function (r) { return r['Remessa']; }).join(', ') + (l.length > 5 ? ' …' : '')]);
        x.getCell(5).numFmt = 'dd/mm/yyyy hh:mm'; x.getCell(7).numFmt = 'dd/mm/yyyy hh:mm';
      });
      ps.autoFilter = { from: 'A1', to: 'L' + (Object.keys(g).length + 1) };
    })();

    // ---------- Responsáveis e viagens: quem carregou, quem ensacou, quem descarregou ----------
    (function () {
      var ws = wb.addWorksheet('Responsáveis', { views: [{ state: 'frozen', ySplit: 1 }] });
      var ws2 = wb.addWorksheet('Por viagem de saída', { views: [{ state: 'frozen', ySplit: 1 }] });
      var ws3 = wb.addWorksheet('Por viagem recebida', { views: [{ state: 'frozen', ySplit: 1 }] });
      var head = function (sh, cab) { sh.addRow(cab); cab.forEach(function (k, i) { var c = sh.getRow(1).getCell(i + 1); c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: INK } }; c.alignment = { wrapText: true, vertical: 'middle' }; sh.getColumn(i + 1).width = i === 0 ? 34 : 18; }); };
      var uniq = function (a) { var m = {}; a.forEach(function (x) { if (x) m[x] = 1; }); return Object.keys(m); };
      head(ws, ['Papel', 'Colaborador', 'Remessas sem bipe', 'Sacas distintas', 'Viagens de saída', '% do total', 'Como ler']);
      var total = linhas.length || 1;
      var temViagem = function (r) { return !!r['Viagem de saída (usada)']; };
      var papeis = [
        ['Carregou a saca na viagem de saída (confirmado)', 'Colaborador carregamento saída', function (r) { return r['Vínculo com a viagem'] === 'Confirmado pela saca'; }, 'CONFIRMADO: o JMS registra que ele carregou a saca nessa viagem; a remessa, dentro dela, não foi bipada.'],
        ['Lacrou a viagem de saída', 'Quem lacrou', temViagem, 'Quem lacrou a viagem em que a remessa saiu (vínculo confirmado) ou deveria ter saído (hipótese: veja a coluna Vínculo com a viagem).'],
        ['Bateu o ponto de saída', 'Quem bateu ponto de saída', temViagem, 'Quem registrou a saída do veículo da viagem. Vale pelo mesmo critério de vínculo do lacre.'],
        ['Carregou a viagem de saída (equipe)', 'Carregadores da viagem de saída', temViagem, 'Equipe que bipou carregamento da viagem no CGE. Cruze com a coluna Remessa x janela da viagem: só é falha de carregamento se a remessa estava pronta antes do lacre.'],
        ['Ensacou (bipou a saca no CGE)', 'Bipou a saca no CGE', function () { return true; }, 'CONFIRMADO: quem inseriu a remessa na saca. Se a remessa ficou pronta depois do lacre, a falha é de prazo de ensacamento, não de quem carregou.'],
        ['Deu o último bipe no CGE', 'Último bipe no CGE (quem)', function () { return true; }, 'CONFIRMADO: quem deu o último bipe da remessa no CGE (segundo modo de análise). Compare com a coluna Último bipe x viagem: bipe depois da saída da viagem indica movimentação fora do processo.'],
        ['Descarregou no CGE (relatório)', 'Colaborador descarga (relatório)', function () { return true; }, 'CONFIRMADO: quem bipou a descarga do veículo recebido.']
      ];
      papeis.forEach(function (p) {
        var g = {};
        linhas.filter(p[2]).forEach(function (r) {
          var v = r[p[1]]; var nomes = String(v || '').split(';').map(function (x) { return x.replace(/\s*\(\d+[^)]*\)\s*$/, '').trim(); });
          nomes.forEach(function (n) { if (!n) return; (g[n] = g[n] || []).push(r); });
        });
        Object.keys(g).sort(function (a, b) { return g[b].length - g[a].length; }).forEach(function (n) {
          var l = g[n];
          var x = ws.addRow([p[0], n, l.length, uniq(l.map(function (r) { return r['Saca (lote)']; })).length, uniq(l.map(function (r) { return r['Viagem de saída (usada)']; })).length, l.length / total, p[3]]);
          x.getCell(6).numFmt = '0.0%';
        });
      });
      ws.getColumn(7).width = 90; ws.autoFilter = { from: 'A1', to: 'G' + Math.max(2, ws.rowCount) };

      head(ws2, ['ID viagem de saída', 'Vínculo', 'Linha', 'Placa', 'Estado', 'Saída planejada', 'Carga início', 'Carga fim', 'Lacre', 'Saída real', 'Quem lacrou', 'Quem bateu ponto', 'Carregadores', 'Remessas sem bipe', 'Sacas distintas', 'Prontas antes/durante a carga', 'Prontas depois do lacre', 'Chegada no destino', 'Deslacre no destino']);
      var gv = {}; linhas.forEach(function (r) { var k = r['Viagem de saída (usada)']; if (k) (gv[k] = gv[k] || []).push(r); });
      Object.keys(gv).sort(function (a, b) { return gv[b].length - gv[a].length; }).forEach(function (k) {
        var l = gv[k], f = l[0], vin = {}; l.forEach(function (r) { vin[r['Vínculo com a viagem']] = (vin[r['Vínculo com a viagem']] || 0) + 1; });
        var x = ws2.addRow([k, Object.keys(vin).map(function (e) { return e + ' (' + vin[e] + ')'; }).join('; '), f['Linha viagem de saída'] || f['Linha da viagem candidata'], f['Placa de saída'] || f['Placa da viagem candidata'], f['Estado da viagem de saída'],
          X.parseTime(f['Saída planejada']), X.parseTime(f['Carga início (viagem)']), X.parseTime(f['Carga fim (viagem)']), X.parseTime(f['Lacre (viagem)']), X.parseTime(f['Saída real']),
          f['Quem lacrou'], f['Quem bateu ponto de saída'], f['Carregadores da viagem de saída'], l.length, uniq(l.map(function (r) { return r['Saca (lote)']; })).length,
          l.filter(function (r) { return /ANTES|DURANTE/.test(r['Remessa x janela da viagem'] || ''); }).length, l.filter(function (r) { return /DEPOIS do lacre/.test(r['Remessa x janela da viagem'] || ''); }).length,
          X.parseTime(f['Chegada no destino']), X.parseTime(f['Deslacre no destino'])]);
        [6, 7, 8, 9, 10, 18, 19].forEach(function (c) { x.getCell(c).numFmt = 'dd/mm/yyyy hh:mm'; });
      });
      [2, 11, 12, 13].forEach(function (c) { ws2.getColumn(c).width = c === 2 ? 36 : 30; }); [6, 7, 8, 9, 10, 18, 19].forEach(function (c) { ws2.getColumn(c).width = 17; });

      head(ws3, ['ID viagem recebida', 'Última parada', 'Remessas sem bipe', 'Sacas distintas', 'Colaboradores de descarga']);
      var gr = {}; linhas.forEach(function (r) { var k = r['ID viagem recebida (relatório)'] || '(sem viagem no relatório)'; (gr[k] = gr[k] || []).push(r); });
      Object.keys(gr).sort(function (a, b) { return gr[b].length - gr[a].length; }).forEach(function (k) {
        var l = gr[k], em = {}; l.forEach(function (r) { var e = r['Colaborador descarga (relatório)']; if (e) em[e] = (em[e] || 0) + 1; });
        ws3.addRow([k, uniq(l.map(function (r) { return r['Última parada (relatório)']; })).join('; '), l.length, uniq(l.map(function (r) { return r['Saca (lote)']; })).length, Object.keys(em).map(function (e) { return e + ' (' + em[e] + ')'; }).join('; ')]);
      });
      ws3.getColumn(5).width = 60;
    })();

    // ---------- Resumo ----------
    rs.getColumn(1).width = 40; rs.getColumn(2).width = 11; rs.getColumn(3).width = 9; rs.getColumn(4).width = 9;
    for (var c = 5; c <= 16; c++) rs.getColumn(c).width = 10;
    var t = rs.getCell('A1'); t.value = 'Sem bipe na expedição · detalhamento'; t.font = { bold: true, size: 16, color: { argb: INK } };
    rs.getCell('A2').value = (opts.fonte === 'varr' ? 'Relatório de varredura de ' : 'Data-alvo (D-2): ') + (opts.targetISO ? X.toBR(opts.targetISO) : '') + '   ·   gerado em ' + (opts.generatedAtText || '');
    rs.getCell('A2').font = { color: { argb: 'FF5F6E7C' }, size: 10 };
    function rng(name) { var l = COL[name]; return 'Detalhado!$' + l + '$2:$' + l + '$' + last; }
    function kpi(row, label, value, fmt, input) {
      var a = rs.getCell('A' + row), b = rs.getCell('B' + row);
      a.value = label; a.font = { size: 11 }; b.value = value; b.font = { bold: true, size: 11 }; if (fmt) b.numFmt = fmt;
      [a, b].forEach(function (c) { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: input ? 'FFFFF3B0' : GREY } }; });
    }
    kpi(4, 'Remessas sem bipe na expedição', { formula: 'COUNTA(' + rng('Remessa') + ')', result: n });
    kpi(5, 'Pedidos recebidos (digite aqui)', opts.pedidosRecebidos || null, '#,##0', true);
    kpi(6, '% sobre pedidos recebidos', { formula: 'IF(N(B5)>0,B4/B5,"")', result: opts.pedidosRecebidos ? n / opts.pedidosRecebidos : '' }, '0.00%');
    var nDiv = linhas.filter(function (r) { return r['Lote confere?'] === 'Divergente' || r['Lote confere?'] === 'Sem lote no último bipe'; }).length;
    kpi(7, 'Com histórico de bipes no JMS (último bipe real)', { formula: 'COUNTIFS(' + rng('Fonte da última movimentação') + ',"Histórico de bipes (JMS)")', result: linhas.filter(function (r) { return r['Fonte da última movimentação'] === 'Histórico de bipes (JMS)'; }).length });

    var charts = [], row = 9;
    function bloco(titulo, cab, itens, critRange, chart, pctGestor) {
      var start = row;
      [cab, 'Qtd', '%'].forEach(function (v, i) {
        var c = rs.getCell(start, i + 1); c.value = i === 0 ? titulo : (i === 2 && pctGestor ? '% (gestor)' : v); c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: INK } }; if (i) c.alignment = { horizontal: 'right' };
      });
      itens.forEach(function (it, i) {
        var r = start + 1 + i, lab = it.label, crit = it.crit;
        rs.getCell(r, 1).value = lab;
        var f = it.numeric ? 'COUNTIFS(' + critRange + ',' + crit + ')' : (lab === '(sem informação)' ? 'COUNTIFS(' + critRange + ',"")' : 'COUNTIFS(' + critRange + ',"' + esc(lab) + '")');
        rs.getCell(r, 2).value = { formula: f, result: it.n };
        rs.getCell(r, 3).value = pctGestor
          ? { formula: 'IFERROR(SUMIFS(' + rng('Remessa') + ',' + critRange + ',"' + esc(lab) + '")/SUM(' + rng('Remessa') + '),0)' }
          : { formula: 'IF($B$4>0,B' + r + '/$B$4,"")', result: n ? it.n / n : '' };
        rs.getCell(r, 3).numFmt = pctGestor ? '0.00%' : '0.0%';
        if (i % 2) for (var k = 1; k <= 3; k++) rs.getCell(r, k).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: GREY } };
      });
      var r1 = start + 1, r2 = start + itens.length, tr = r2 + 1;
      rs.getCell(tr, 1).value = 'Total'; rs.getCell(tr, 1).font = { bold: true };
      rs.getCell(tr, 2).value = { formula: 'SUM(B' + r1 + ':B' + r2 + ')', result: itens.reduce(function (s, x) { return s + x.n; }, 0) }; rs.getCell(tr, 2).font = { bold: true };
      for (var k = 1; k <= 3; k++) rs.getCell(tr, k).border = { top: { style: 'thin', color: { argb: 'FF9AA7B5' } } };
      var h = Math.max(itens.length + 3, 16);
      charts.push({ type: chart, title: titulo, sheet: 'Resumo', catRef: '$A$' + r1 + ':$A$' + r2, valRef: '$B$' + r1 + ':$B$' + r2,
        cats: itens.map(function (x) { return x.label; }), vals: itens.map(function (x) { return x.n; }),
        from: { col: 4, row: start - 1 }, to: { col: 15, row: start - 1 + h } });
      row = start + h + 1;
    }
    function porTexto(titulo, cab, key, nmax, chart, ordenar) {
      var tp = topN(linhas, key, ordenar ? 0 : nmax); if (ordenar) { tp.sort(ordenar); if (nmax) tp = tp.slice(-nmax); }
      bloco(titulo, cab, tp.map(function (x) { return { label: x[0], n: x[1] }; }), rng(key), chart);
    }
    // DASH enxuta: só (1) por turno da última movimentação, (2) por onde foi o último bipe (base) e (3) por pessoa; o restante fica na aba Detalhado
    var tur = ['Turno 1', 'Turno 2', 'Turno 3'].map(function (tn) { return { label: tn, n: linhas.filter(function (r) { var d = X.parseTime(r['Última movimentação (real)'] || r['Última operação']); return d && X.turnoOf(d) === tn; }).length }; });
    bloco('Por turno da última movimentação', 'Turno', tur, rng('Turno'), 'col', true);
    function matriz(titulo, cab, key, nmax) {
      var tp = topN(linhas, key, nmax), start = row;
      [cab, 'Turno 1', 'Turno 2', 'Turno 3', 'Total'].forEach(function (v, i) { var c = rs.getCell(start, i + 1); c.value = v; c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: INK } }; if (i) c.alignment = { horizontal: 'right' }; });
      tp.forEach(function (x, i) {
        var r = start + 1 + i, lab = x[0], cnt = { 'Turno 1': 0, 'Turno 2': 0, 'Turno 3': 0 };
        linhas.forEach(function (l) { var v = l[key] == null || l[key] === '' ? '(sem informação)' : String(l[key]); if (v !== lab) return; var d = X.parseTime(l['Última movimentação (real)'] || l['Última operação']); if (d) cnt[X.turnoOf(d)]++; });
        rs.getCell(r, 1).value = lab;
        ['Turno 1', 'Turno 2', 'Turno 3'].forEach(function (t, k) { rs.getCell(r, 2 + k).value = { formula: 'COUNTIFS(' + rng(key) + ',' + (lab === '(sem informação)' ? '""' : '"' + esc(lab) + '"') + ',' + rng('Turno última movimentação') + ',"' + t + '")', result: cnt[t] }; });
        rs.getCell(r, 5).value = { formula: 'SUM(B' + r + ':D' + r + ')', result: cnt['Turno 1'] + cnt['Turno 2'] + cnt['Turno 3'] }; rs.getCell(r, 5).font = { bold: true };
        if (i % 2) for (var q = 1; q <= 5; q++) rs.getCell(r, q).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: GREY } };
      });
      row = start + tp.length + 3;
    }
    // CRUZAMENTO com a viagem de saída: cada quadro diz, logo acima, como ler
    function explica(t) { var c = rs.getCell('A' + row); c.value = t; c.font = { italic: true, size: 9.5, color: { argb: 'FF5F6E7C' } }; row++; }
    explica('Ficou pronto antes ou durante a carga: dava para ter sido bipado. Depois do lacre: não dava para ir naquele caminhão. Em branco: sem viagem para comparar.');
    porTexto('O pacote ficou pronto antes ou depois da carga?', 'Remessa × janela da viagem', 'Remessa x janela da viagem', 8, 'bar');
    explica('Saca carregada com a remessa sem bipe indica que faltou o bipe; saca sem carregamento indica que ficou no CGE.');
    porTexto('Situação da saca', 'Saca', 'Situação da saca', 8, 'bar');
    explica('Viagens de saída que concentram a falta (confirmadas pela saca ou prováveis: ver a aba Por viagem de saída).');
    porTexto('Viagens de saída com mais remessas (top 15)', 'ID da viagem de saída', 'Viagem de saída (usada)', 15, 'bar');
    explica('Para onde as remessas foram, ou deveriam ter ido.');
    porTexto('Por destino da saída (top 12)', 'Destino', 'Destino da saída', 12, 'bar');
    explica('Onde o processo parou, segundo o histórico de bipes de cada remessa.');
    porTexto('Diagnóstico', 'Diagnóstico', 'Diagnóstico', 10, 'bar');
    porTexto('Por onde foi o último bipe (base)', 'Base', 'Último bipe sistema (base)', 12, 'bar');
    matriz('Base x turno', 'Base do último bipe x turno', 'Último bipe sistema (base)', 12);
    porTexto('Por pessoa que deu o último bipe (top 15)', 'Pessoa', 'Último bipe sistema (quem)', 15, 'bar');
    matriz('Pessoa x turno', 'Pessoa do último bipe x turno', 'Último bipe sistema (quem)', 15);
    rs.getCell('A' + (row + 1)).value = 'Na tabela por turno, % (gestor) é a participação na soma dos números das remessas, como na tabela dinâmica do gestor.';
    rs.getCell('A' + (row + 1)).font = { italic: true, color: { argb: 'FF5F6E7C' }, size: 9 };
    rs.getCell('A' + (row)).value = 'As tabelas acima são fórmulas sobre a aba Detalhado e se atualizam ao filtrar ou editar os dados.';
    rs.getCell('A' + (row)).font = { italic: true, color: { argb: 'FF5F6E7C' }, size: 9 };
    // ---------- padrão visual único (igual ao Recebimento): cabeçalho escuro, bordas finas, zebra, sem grade, filtro e painel congelado ----------
    (function () {
      var fino = { style: 'thin', color: { argb: 'FFD5DCE5' } }, borda = { top: fino, left: fino, bottom: fino, right: fino };
      wb.worksheets.forEach(function (sh) {
        sh.properties = sh.properties || {}; sh.properties.tabColor = { argb: RED };
        sh.views = [Object.assign({}, (sh.views && sh.views[0]) || {}, { showGridLines: false })];
        if (sh === rs) return; // o Resumo tem layout próprio (cartões e tabelas com fórmulas)
        var hr = sh.getRow(1); hr.height = 32;
        var nCol = sh.columnCount, nRow = sh.rowCount; // calculados UMA vez: sh.columnCount varre todas as linhas a cada chamada (travava a geração)
        for (var c = 1; c <= nCol; c++) {
          var h = hr.getCell(c); if (h.value === null || h.value === undefined) continue;
          h.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
          h.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: INK } };
          h.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; h.border = borda;
        }
        // abas muito grandes (ex.: Histórico de bipes com milhares de linhas): estilo célula a célula custa minutos e gigabytes; usa só zebra por formatação condicional
        if (nRow * nCol > 120000) {
          sh.addConditionalFormatting({ ref: 'A2:' + LET(nCol - 1) + nRow, rules: [{ type: 'expression', formulae: ['MOD(ROW(),2)=1'], style: { fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: GREY } } } }] });
          return;
        }
        for (var r = 2; r <= nRow; r++) {
          var row = sh.getRow(r);
          for (var k = 1; k <= nCol; k++) {
            var cell = row.getCell(k);
            cell.border = borda;
            cell.font = Object.assign({}, cell.font || {}, { name: 'Calibri', size: 10 });
            var al = Object.assign({ vertical: 'middle' }, cell.alignment || {}); if (typeof cell.value === 'number' || cell.value instanceof Date) al.horizontal = 'center'; cell.alignment = al;
            if (r % 2 === 1) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: GREY } };
          }
        }
      });
    })();
    (function () {
      var cl = wb.addWorksheet('Como ler', { views: [{ showGridLines: false }], properties: { tabColor: { argb: 'FF0F9D75' } } });
      cl.getColumn(1).width = 34; cl.getColumn(2).width = 110;
      var linhasCl = [
        ['Aba', 'O que tem'],
        ['Resumo', 'Turnos, cruzamento com a viagem de saída, bases e pessoas do último bipe. As tabelas são fórmulas sobre a aba Detalhado.'],
        ['Detalhado', 'Uma linha por remessa, com tudo o que foi cruzado: histórico, saca, viagem de chegada, viagem de saída e conclusão.'],
        ['Histórico de bipes', 'Os bipes de cada remessa: quando, tipo, base, quem, saca, viagem e parada.'],
        ['Por saca', 'Quantas remessas sem bipe em cada saca e quem a carregou.'],
        ['Responsáveis', 'Quem aparece em cada etapa. A coluna Como ler diz o que é confirmado e o que é hipótese.'],
        ['Por viagem de saída', 'Cada viagem de saída: carga, lacre, saída e quantas remessas ficaram prontas antes ou depois.'],
        ['Por viagem recebida', 'Viagens em que as remessas chegaram ao CGE.'],
        ['Coluna importante', 'Significado'],
        ['Conclusão', 'Frase com o que os registros mostram para a remessa.'],
        ['Vínculo com a viagem', 'Confirmado pela saca é prova. Hipótese é a 1ª viagem ao mesmo destino depois do ensacamento: confira antes de cobrar alguém.'],
        ['Remessa x janela da viagem', 'Se a remessa ficou pronta antes, durante ou depois do lacre da viagem.'],
        ['Turno última movimentação', 'Turno do último bipe real da remessa (Turno 1 06–14 h, Turno 2 14–22 h, Turno 3 22–06 h).'],
        ['Parado há (h)', 'Horas desde a última movimentação até a hora em que a planilha foi gerada.'],
        ['Limite', 'O histórico mostra onde o processo parou de ser registrado, não onde o pacote está fisicamente.']
      ];
      linhasCl.forEach(function (l, i) {
        var x = cl.addRow(l), cab = l[0] === 'Aba' || l[0] === 'Coluna importante';
        x.height = Math.max(18, Math.ceil(l[1].length / 110) * 15 + 4);
        [1, 2].forEach(function (k) { var c = x.getCell(k); c.alignment = { vertical: 'middle', wrapText: true }; c.font = { name: 'Calibri', size: 10.5, bold: cab || k === 1, color: { argb: cab ? 'FFFFFFFF' : INK } }; if (cab || i % 2) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: cab ? INK : GREY } }; });
      });
    })();
    return { wb: wb, charts: charts, count: n };
  }

  // ---------- gráficos (XML) ----------
  var PAL = ['C8102E', '1E2A38', '5B6B7D', '9AA7B5', 'E58A96', '2E7D5B', 'B26A00', '3F6FA8', 'C9D1DA', '7A2E3A'];
  function strCache(a) { return '<c:strCache><c:ptCount val="' + a.length + '"/>' + a.map(function (v, i) { return '<c:pt idx="' + i + '"><c:v>' + xmlEsc(v) + '</c:v></c:pt>'; }).join('') + '</c:strCache>'; }
  function numCache(a) { return '<c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="' + a.length + '"/>' + a.map(function (v, i) { return '<c:pt idx="' + i + '"><c:v>' + v + '</c:v></c:pt>'; }).join('') + '</c:numCache>'; }
  function txPr(sz, color, bold) { return '<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="' + sz + '" b="' + (bold ? 1 : 0) + '"><a:solidFill><a:srgbClr val="' + color + '"/></a:solidFill></a:defRPr></a:pPr><a:endParaRPr lang="pt-BR"/></a:p></c:txPr>'; }
  function chartXml(ch) {
    var cat = '<c:cat><c:strRef><c:f>' + ch.sheet + '!' + ch.catRef + '</c:f>' + strCache(ch.cats) + '</c:strRef></c:cat>';
    var val = '<c:val><c:numRef><c:f>' + ch.sheet + '!' + ch.valRef + '</c:f>' + numCache(ch.vals) + '</c:numRef></c:val>';
    var dl = '<c:dLbls><c:spPr><a:noFill/></c:spPr>' + txPr(900, '1E2A38', false) + '<c:showLegendKey val="0"/><c:showVal val="1"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="0"/><c:showBubbleSize val="0"/></c:dLbls>';
    var tx = '<c:tx><c:v>' + xmlEsc(ch.serie || 'Qtd') + '</c:v></c:tx>';
    var plot, legend = '';
    if (ch.type === 'pie') {
      var dpts = ch.vals.map(function (_, i) { return '<c:dPt><c:idx val="' + i + '"/><c:bubble3D val="0"/><c:spPr><a:solidFill><a:srgbClr val="' + PAL[i % PAL.length] + '"/></a:solidFill><a:ln w="12700"><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill></a:ln></c:spPr></c:dPt>'; }).join('');
      var dlp = '<c:dLbls><c:spPr><a:noFill/></c:spPr>' + txPr(900, 'FFFFFF', true) + '<c:showLegendKey val="0"/><c:showVal val="1"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="0"/><c:showBubbleSize val="0"/></c:dLbls>';
      plot = '<c:pieChart><c:varyColors val="1"/><c:ser><c:idx val="0"/><c:order val="0"/>' + tx + dpts + dlp + cat + val + '</c:ser><c:firstSliceAng val="0"/></c:pieChart>';
      legend = '<c:legend><c:legendPos val="r"/><c:overlay val="0"/>' + txPr(900, '1E2A38', false) + '</c:legend>';
    } else if (ch.type === 'line') {
      var mk = '<c:marker><c:symbol val="circle"/><c:size val="6"/><c:spPr><a:solidFill><a:srgbClr val="C8102E"/></a:solidFill></c:spPr></c:marker>';
      plot = '<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/><c:ser><c:idx val="0"/><c:order val="0"/>' + tx +
        '<c:spPr><a:ln w="28575" cap="rnd"><a:solidFill><a:srgbClr val="C8102E"/></a:solidFill><a:round/></a:ln></c:spPr>' + mk + dl + cat + val + '<c:smooth val="0"/></c:ser>' +
        '<c:marker val="1"/><c:axId val="111"/><c:axId val="222"/></c:lineChart>' +
        '<c:catAx><c:axId val="111"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="b"/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr><a:ln w="9525"><a:solidFill><a:srgbClr val="C9D1DA"/></a:solidFill></a:ln></c:spPr>' + txPr(900, '1E2A38', false) + '<c:crossAx val="222"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx>' +
        '<c:valAx><c:axId val="222"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="l"/><c:majorGridlines><c:spPr><a:ln w="6350"><a:solidFill><a:srgbClr val="E3E8ED"/></a:solidFill></a:ln></c:spPr></c:majorGridlines><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr><a:ln><a:noFill/></a:ln></c:spPr>' + txPr(900, '5B6B7D', false) + '<c:crossAx val="111"/><c:crosses val="autoZero"/><c:crossBetween val="between"/></c:valAx>';
    } else {
      var horiz = ch.type === 'bar';
      plot = '<c:barChart><c:barDir val="' + (horiz ? 'bar' : 'col') + '"/><c:grouping val="clustered"/><c:varyColors val="0"/>' +
        '<c:ser><c:idx val="0"/><c:order val="0"/>' + tx + '<c:spPr><a:solidFill><a:srgbClr val="C8102E"/></a:solidFill></c:spPr><c:invertIfNegative val="0"/>' + dl + cat + val + '</c:ser>' +
        '<c:gapWidth val="50"/><c:axId val="111"/><c:axId val="222"/></c:barChart>' +
        '<c:catAx><c:axId val="111"/><c:scaling><c:orientation val="' + (horiz ? 'maxMin' : 'minMax') + '"/></c:scaling><c:delete val="0"/><c:axPos val="' + (horiz ? 'l' : 'b') + '"/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr><a:ln w="9525"><a:solidFill><a:srgbClr val="C9D1DA"/></a:solidFill></a:ln></c:spPr>' + txPr(900, '1E2A38', false) + '<c:crossAx val="222"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx>' +
        '<c:valAx><c:axId val="222"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="1"/><c:axPos val="' + (horiz ? 't' : 'l') + '"/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="111"/><c:crosses val="autoZero"/><c:crossBetween val="between"/></c:valAx>';
    }
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><c:roundedCorners val="0"/>' +
      '<c:chart><c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1100" b="1"><a:solidFill><a:srgbClr val="1E2A38"/></a:solidFill></a:defRPr></a:pPr><a:r><a:rPr lang="pt-BR" sz="1100" b="1"><a:solidFill><a:srgbClr val="1E2A38"/></a:solidFill></a:rPr><a:t>' + xmlEsc(ch.title) + '</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title>' +
      '<c:autoTitleDeleted val="0"/><c:plotArea><c:layout/>' + plot + '<c:spPr><a:noFill/></c:spPr></c:plotArea>' + legend + '<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart>' +
      '<c:spPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:ln w="9525"><a:solidFill><a:srgbClr val="C9D1DA"/></a:solidFill></a:ln></c:spPr></c:chartSpace>';
  }

  /** Insere os gráficos na 1ª aba (Resumo) de um .xlsx gerado pelo ExcelJS. */
  async function addCharts(JSZip, buf, charts, sheetNo) {
    sheetNo = sheetNo || 1;
    var zip = await JSZip.loadAsync(buf);
    var CT = '[Content_Types].xml', ct = await zip.file(CT).async('string');
    var sheetPath = 'xl/worksheets/sheet' + sheetNo + '.xml', relPath = 'xl/worksheets/_rels/sheet' + sheetNo + '.xml.rels';
    var drawRels = '', anchors = '', ctAdd = '<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>';
    charts.forEach(function (ch, i) {
      var k = i + 1;
      zip.file('xl/charts/chart' + k + '.xml', chartXml(ch));
      ctAdd += '<Override PartName="/xl/charts/chart' + k + '.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>';
      drawRels += '<Relationship Id="rId' + k + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="../charts/chart' + k + '.xml"/>';
      anchors += '<xdr:twoCellAnchor><xdr:from><xdr:col>' + ch.from.col + '</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>' + ch.from.row + '</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from>' +
        '<xdr:to><xdr:col>' + ch.to.col + '</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>' + ch.to.row + '</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to>' +
        '<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="' + (k + 1) + '" name="Gráfico ' + k + '"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm>' +
        '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" r:id="rId' + k + '"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>';
    });
    zip.file('xl/drawings/drawing1.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' + anchors + '</xdr:wsDr>');
    zip.file('xl/drawings/_rels/drawing1.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + drawRels + '</Relationships>');
    zip.file(CT, ct.replace('</Types>', ctAdd + '</Types>'));
    var rel = zip.file(relPath) ? await zip.file(relPath).async('string') : '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>';
    rel = rel.replace('</Relationships>', '<Relationship Id="rIdDraw1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/></Relationships>');
    zip.file(relPath, rel);
    var sx = await zip.file(sheetPath).async('string');
    if (!/xmlns:r=/.test(sx)) sx = sx.replace('<worksheet ', '<worksheet xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ');
    var m = /<legacyDrawing|<tableParts|<extLst|<\/worksheet>/.exec(sx);
    sx = sx.slice(0, m.index) + '<drawing r:id="rIdDraw1"/>' + sx.slice(m.index);
    zip.file(sheetPath, sx);
    return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  }

  return { COLS: COLS, buildDetalhado: buildDetalhado, addCharts: addCharts, chartXml: chartXml };
});
