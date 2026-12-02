/* avrastxlsx.js — abas do rastreio na planilha de avarias. Os quadros são FÓRMULAS sobre a aba "Rastreio por produto"
 * (uma linha por ticket, na mesma ordem da aba Avaria), então dá para filtrar e conferir cada número. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./avrastreio.js'), require('./avcausas.js'));
  else root.AvRastXlsx = factory(root.AvRastreio, root.AvCausas);
})(typeof self !== 'undefined' ? self : this, function (R, K) {
  'use strict';
  var FONT = 'Segoe UI', INK = 'FF1E2A38', RED = 'FFC8102E', CARD = 'FFF4F6F9', SOFTRED = 'FFFDE8E8', YEL = 'FFFFF3B0', LINE = 'FFD5DCE5', MUTED = 'FF5F6E7C';
  var TC = { T1: 'FF2563EB', T2: 'FFE8930C', T3: 'FF7C4DFF' }, TS = ['T1', 'T2', 'T3'];
  var NOME = { ct: 'Contra nós', fz: 'O que o CGE fez', cx: 'CGE x outras bases', ca: 'Causas por pacote', fp: 'Fatores por pacote', rp: 'Rastreio por produto', lt: 'Linha do tempo' };
  var DH = 'dd/mm/yyyy hh:mm', DD = 'dd/mm/yyyy';
  var fill = function (a) { return { type: 'pattern', pattern: 'solid', fgColor: { argb: a } }; };
  var thin = { style: 'thin', color: { argb: LINE } }, box = { top: thin, left: thin, bottom: thin, right: thin };
  var col = function (i) { var s = ''; while (i > 0) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  var data = function (s) { return s ? R.hora(s) : null; };
  var dia = function (s) { return s ? R.hora(String(s).slice(0, 10) + ' 00:00') : null; };
  var media = function (a) { return a.length ? Math.round(a.reduce(function (s, v) { return s + v; }, 0) / a.length * 100) / 100 : ''; };
  var mediana = function (a) { if (!a.length) return ''; var s = a.slice().sort(function (x, y) { return x - y; }), m = s.length >> 1; return Math.round((s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) * 100) / 100; };
  var horasEntre = function (a, b) { var x = R.hora(a), y = R.hora(b); return x && y ? Math.round((y - x) / 36000) / 100 : ''; };
  var f = function (formula, result) { return { formula: formula, result: result === null || result === undefined ? '' : result }; };

  function cel(ws, ref, v, o) {
    o = o || {}; var c = ws.getCell(ref); if (v !== undefined) c.value = v;
    c.font = { name: FONT, size: o.size || 10, bold: !!o.bold, italic: !!o.italic, color: { argb: o.color || 'FF1C2733' } };
    if (o.fill) c.fill = fill(o.fill);
    if (o.nf) c.numFmt = o.nf;
    c.alignment = { horizontal: o.h || 'center', vertical: 'middle', wrapText: !!o.wrap, indent: o.indent || 0 };
    if (o.box !== false) c.border = box;
    return c;
  }
  function cabecalho(ws, linha, c0, titulos) { titulos.forEach(function (t, i) { cel(ws, col(c0 + i) + linha, t, { bold: true, color: 'FFFFFFFF', fill: INK, wrap: true }); }); ws.getRow(linha).height = 30; }
  function titulo(ws, linha, c0, c1, t, cor) { ws.mergeCells(col(c0) + linha + ':' + col(c1) + linha); cel(ws, col(c0) + linha, t, { size: 13, bold: true, color: 'FFFFFFFF', fill: cor || RED, h: 'left', indent: 1, box: false }); ws.getRow(linha).height = 24; }
  function nota(ws, linha, c0, c1, t) { ws.mergeCells(col(c0) + linha + ':' + col(c1) + linha); cel(ws, col(c0) + linha, t, { size: 9, italic: true, color: MUTED, h: 'left', wrap: true, box: false }); }

  function criar(wb) {
    var o = {};
    o.ca = wb.addWorksheet(NOME.ca, { views: [{ state: 'frozen', xSplit: 2, ySplit: 1 }], properties: { tabColor: { argb: RED } } });
    o.fp = wb.addWorksheet(NOME.fp, { views: [{ state: 'frozen', xSplit: 2, ySplit: 1 }], properties: { tabColor: { argb: 'FFB45309' } } });
    o.rp = wb.addWorksheet(NOME.rp, { views: [{ state: 'frozen', xSplit: 3, ySplit: 1 }], properties: { tabColor: { argb: 'FF1F6F4A' } } });
    o.lt = wb.addWorksheet(NOME.lt, { views: [{ state: 'frozen', xSplit: 2, ySplit: 1 }], properties: { tabColor: { argb: 'FF3A4A5C' } } });
    return o;
  }

  // colunas do rastreio: [chave, título, largura, valor(r, linha, ref), formato]
  var COLS = [
    ['ticket', 'Número do ticket', 20, function (r) { return r.ticket; }], ['remessa', 'Remessa (clique: linha do tempo)', 20, function (r) { return r.remessa; }], ['recl', 'Base que registrou contra nós', 24, function (r) { return r.reclamante; }],
    ['tipo', 'Tipo da avaria', 34, function (r) { return r.tipo; }], ['local', 'Local do dano', 18, function (r) { return r.local; }], ['valor', 'Valor (R$)', 11, function (r) { return r.valor; }, '#,##0.00'],
    ['fech', 'Fechamento (data e hora)', 17, function (r) { return data(r.fechamento); }, DH], ['diaFech', 'DIA ALVO (fechamento)', 13, function (r, n, L) { return f('IF(ISNUMBER(' + L.fech + n + '),INT(' + L.fech + n + '),"")', dia(r.fechamento)); }, DD],
    ['caso', 'Situação do caminho', 36, function (r) { return r.caso; }],
    ['diaExp', 'DIA responsável no CGE', 13, function (r, n, L) { return f('IF(ISNUMBER(' + L.movData + n + '),INT(' + L.movData + n + '),"")', dia(r.refCGE)); }, DD], ['turExp', 'TURNO responsável no CGE', 11, function (r) { return r.turnoCGE || null; }],
    ['movData', 'Data e hora que definiu o turno', 17, function (r) { return data(r.refCGE); }, DH], ['movFonte', 'Definido por', 24, function (r) { return r.refCGEFonte; }], ['movBipe', 'Bipe usado', 30, function (r) { return r.refCGEBipe; }],
    ['exp', 'Expedição do CGE (bipe de carregamento)', 18, function (r) { return data(r.saidaCGE); }, DH], ['prox', 'Próxima base', 18, function (r) { return r.proximaBase; }], ['viagSai', 'Viagem da saída', 18, function (r) { return r.saidaViagem; }],
    ['vindaDe', 'Veio para o CGE de', 18, function (r) { return r.vindaOrigem; }], ['viagVin', 'Viagem da chegada', 18, function (r) { return r.vindaViagem; }], ['viagRec', 'ID do veículo em que chegou ao CGE (recebimento)', 20, function (r) { return r.viagemRecebCGE; }], ['dlcCGE', 'Deslacre no CGE', 17, function (r) { return data(r.deslacreCGE); }, DH],
    ['iniCGE', 'Início da descarga no CGE', 17, function (r) { return data(r.inicioDescCGE); }, DH], ['durIniCGE', 'DURAÇÃO deslacre → início da descarga (CGE)', 15, function (r, n, L) { return f('IF(AND(ISNUMBER(' + L.dlcCGE + n + '),ISNUMBER(' + L.iniCGE + n + ')),' + L.iniCGE + n + '-' + L.dlcCGE + n + ',"")', emDias(r.durDeslIniCGE)); }, '[h]"h"mm'],
    ['chegCGE', 'Chegada no CGE (1º bipe)', 17, function (r) { return data(r.chegadaCGE); }, DH], ['turCheg', 'Turno da chegada', 9, function (r) { return r.turnoChegada || null; }],
    ['regCGE', 'Avaria bipada no CGE', 17, function (r) { return data(r.regCGE); }, DH], ['tipoCGE', 'Tipo do bipe no CGE', 32, function (r) { return r.regCGETipo; }], ['turRegCGE', 'Turno do bipe no CGE', 9, function (r) { return r.turnoRegCGE || null; }],
    ['gapCGE', 'GAP deslacre CGE → bipe no CGE (h)', 14, function (r, n, L) { return f('IF(AND(ISNUMBER(' + L.dlcCGE + n + '),ISNUMBER(' + L.regCGE + n + ')),IF(' + L.regCGE + n + '>=' + L.dlcCGE + n + ',ROUND((' + L.regCGE + n + '-' + L.dlcCGE + n + ')*24,2),""),"")', r.gapCGE != null && r.gapCGE >= 0 ? r.gapCGE : ''); }, '0.00'],
    ['baseDest', 'Base de destino', 18, function (r) { return r.baseDestino; }], ['viagDest', 'Viagem até o destino', 18, function (r) { return r.destinoViagem; }], ['dlcDest', 'Deslacre no destino', 17, function (r) { return data(r.deslacreDestino); }, DH], ['iniDest', 'Início da descarga no destino', 17, function (r) { return data(r.inicioDescDestino); }, DH], ['durIniDest', 'DURAÇÃO deslacre → início da descarga (destino)', 15, function (r, n, L) { return f('IF(AND(ISNUMBER(' + L.dlcDest + n + '),ISNUMBER(' + L.iniDest + n + ')),' + L.iniDest + n + '-' + L.dlcDest + n + ',"")', emDias(r.durDeslIniDestino)); }, '[h]"h"mm'], ['chegDest', 'Chegada do veículo no destino', 17, function (r) { return data(r.chegadaDestino); }, DH], ['descDest', 'Descarga no destino', 17, function (r) { return data(r.descargaDestino); }, DH],
    ['regDest', 'Avaria bipada no destino (registro em campo)', 18, function (r) { return data(r.regDestino); }, DH], ['tipoDest', 'Tipo do bipe no destino', 32, function (r) { return r.regDestinoTipo; }], ['turDest', 'Turno do bipe no destino', 9, function (r) { return r.turnoRegDestino || null; }],
    ['gapDest', 'GAP deslacre destino → registro (h)', 14, function (r, n, L) { return f('IF(AND(ISNUMBER(' + L.dlcDest + n + '),ISNUMBER(' + L.regDest + n + ')),IF(' + L.regDest + n + '>=' + L.dlcDest + n + ',ROUND((' + L.regDest + n + '-' + L.dlcDest + n + ')*24,2),""),"")', r.gapDestino != null && r.gapDestino >= 0 ? r.gapDestino : ''); }, '0.00'],
    ['gapCheg', 'GAP chegada no destino → registro (h)', 14, function (r, n, L) { return f('IF(AND(ISNUMBER(' + L.chegDest + n + '),ISNUMBER(' + L.regDest + n + ')),IF(' + L.regDest + n + '>=' + L.chegDest + n + ',ROUND((' + L.regDest + n + '-' + L.chegDest + n + ')*24,2),""),"")', r.gapChegadaDestino != null && r.gapChegadaDestino >= 0 ? r.gapChegadaDestino : ''); }, '0.00'],
    ['prazoDest', 'Registro no destino em até 6h', 13, function (r, n, L) { return f('IF(ISNUMBER(' + L.gapDest + n + '),IF(' + L.gapDest + n + '<=6,"até 6h","acima de 6h"),"sem os dois horários")', r.gapDestino != null && r.gapDestino >= 0 ? (r.gapDestino <= 6 ? 'até 6h' : 'acima de 6h') : 'sem os dois horários'); }],
    ['pzTrecho', 'Prazo 6h: trecho medido', 12, function (r) { return r.prazoTrecho; }],
    ['pzHoras', 'Prazo 6h: horas do deslacre ao bipe', 13, function (r, n, L) { return f('IF(' + L.pzTrecho + n + '="CGE",' + L.gapCGE + n + ',IF(' + L.pzTrecho + n + '="Destino",' + L.gapDest + n + ',""))', r.prazoHoras); }, '0.00'],
    ['pzReceb', 'Prazo 6h: recebimento (1º bipe)', 17, function (r) { return data(r.prazoReceb); }, DH], ['pzCedo', 'Prazo 6h: o deslacre não foi antes de', 17, function (r) { return data(r.prazoCedo); }, DH],
    ['pzMax', 'Sem deslacre: tempo MÁXIMO possível (h)', 13, function (r, n, L) { var reg = 'IF(' + L.pzTrecho + n + '="CGE",' + L.regCGE + n + ',' + L.regDest + n + ')'; return f('IF(AND(NOT(ISNUMBER(' + L.pzHoras + n + ')),ISNUMBER(' + L.pzCedo + n + ')),ROUND((' + reg + '-' + L.pzCedo + n + ')*24,2),"")', r.prazoHoras == null && r.prazoCedo ? horasEntre(r.prazoCedo, r.prazoTrecho === 'CGE' ? r.regCGE : r.regDestino) : ''); }, '0.00'],
    ['pzMin', 'Sem deslacre: tempo MÍNIMO possível (h)', 13, function (r, n, L) { var reg = 'IF(' + L.pzTrecho + n + '="CGE",' + L.regCGE + n + ',' + L.regDest + n + ')'; return f('IF(AND(NOT(ISNUMBER(' + L.pzHoras + n + ')),ISNUMBER(' + L.pzReceb + n + ')),ROUND((' + reg + '-' + L.pzReceb + n + ')*24,2),"")', r.prazoHoras == null && r.prazoReceb ? horasEntre(r.prazoReceb, r.prazoTrecho === 'CGE' ? r.regCGE : r.regDestino) : ''); }, '0.00'],
    ['pz', 'PRAZO DE 6h (deslacre → bipe de avaria)', 20, function (r, n, L) { return f('IF(ISNUMBER(' + L.pzHoras + n + '),IF(' + L.pzHoras + n + '<=6,"RESPEITOU","NÃO RESPEITOU"),IF(AND(ISNUMBER(' + L.pzMax + n + '),N(' + L.pzMax + n + ')<=6),"RESPEITOU",IF(AND(ISNUMBER(' + L.pzMin + n + '),N(' + L.pzMin + n + ')>6),"NÃO RESPEITOU","NÃO DÁ PARA MEDIR")))', r.prazo); }],
    ['pzTempo', 'TEMPO que decidiu o prazo (h)', 13, function (r, n, L) { return f('IF(ISNUMBER(' + L.pzHoras + n + '),' + L.pzHoras + n + ',IF(' + L.pz + n + '="RESPEITOU",' + L.pzMax + n + ',IF(' + L.pz + n + '="NÃO RESPEITOU",' + L.pzMin + n + ',"")))', r.prazoTempo); }, '0.00'],
    ['pzObs', 'Prazo 6h: como foi medido', 44, function (r) { return r.prazoObs; }],
    ['decl', 'Declaração (lançamento do sistema)', 17, function (r) { return data(r.declaracao); }, DH], ['papel', 'Papel de quem registrou', 34, function (r) { return r.papelReclamante; }], ['quemBipou', 'Onde há bipe de avaria', 26, function (r) { return r.quemBipou; }], ['baseBipou', 'Base do primeiro bipe de avaria', 22, function (r) { return r.baseBipou; }],
    ['diasFechar', 'Dias do CGE até o fechamento', 11, function (r, n, L) { return f('IF(AND(ISNUMBER(' + L.diaExp + n + '),ISNUMBER(' + L.diaFech + n + ')),' + L.diaFech + n + '-' + L.diaExp + n + ',"")', r.diasAteFechar); }, '0'],
    ['alertas', 'Validações / alertas', 70, function (r) { return r.alertas; }]
  ];
  var LET = {}; COLS.forEach(function (c, i) { LET[c[0]] = col(i + 1); });

  // as duas partes são criadas antes de todas para serem as primeiras abas
  function criarPartes(wb) {
    var nova = function (nome, cor) { return wb.addWorksheet(nome, { views: [{ showGridLines: false }], properties: { tabColor: { argb: cor } }, pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.3, right: 0.3, top: 0.4, bottom: 0.4, header: 0.1, footer: 0.1 } } }); };
    return { ct: nova(NOME.ct, RED), fz: nova(NOME.fz, 'FF1E2A38'), cx: nova(NOME.cx, 'FF6D28D9') };
  }

  function kit(ws, larguras) {
    var k = { d: 1 };
    larguras.forEach(function (w, i) { ws.getColumn(i + 1).width = w; });
    k.zebra = function (i) { return i % 2 ? 'FFE6ECF3' : CARD; };
    k.calor = function (v, mx) { if (!v) return CARD; var a = Math.min(1, 0.12 + 0.7 * v / (mx || 1)), mix = function (c) { return ('0' + Math.round(255 - (255 - c) * a).toString(16)).slice(-2); }; return 'FF' + mix(200) + mix(16) + mix(46); };
    k.cabeca = function (t, sub, cor) { titulo(ws, k.d, 2, larguras.length - 1, t, cor); ws.getRow(k.d).height = 32; k.d++; if (sub) { nota(ws, k.d, 2, larguras.length - 1, sub); ws.getRow(k.d).height = 26; k.d++; } k.d++; };
    k.secao = function (t, sub, cor) { titulo(ws, k.d, 2, larguras.length - 1, t, cor || INK); k.d++; if (sub) { nota(ws, k.d, 2, larguras.length - 1, sub); ws.getRow(k.d).height = 26; k.d++; } };
    k.cartoes = function (lista) {
      lista.forEach(function (c, i) { var L = col(2 + i); cel(ws, L + k.d, c.t, { size: 8.5, bold: true, color: MUTED, fill: CARD, wrap: true }); cel(ws, L + (k.d + 1), c.v, { size: 22, bold: true, color: c.cor || 'FF1C2733', fill: CARD, nf: c.nfv || '#,##0' }); cel(ws, L + (k.d + 2), c.s, { size: 9, color: MUTED, fill: CARD, wrap: true, nf: c.nf }); });
      ws.getRow(k.d).height = 44; ws.getRow(k.d + 1).height = 36; ws.getRow(k.d + 2).height = 44; k.d += 4;
    };
    k.cab = function (t) { cabecalho(ws, k.d, 2, t); k.d++; };
    return k;
  }
  var pc = function (a, b) { return b ? a / b : '—'; };

  var HM = '[h]"h"mm';
  var hm = function (h) { return h === null || h === undefined ? '—' : Math.round(h * 60) / 1440; };
  // mediana (17, quartil 2), menor (quartil 0) e maior (quartil 4) das horas, só das linhas que batem com o critério
  function estat(rg, cond, coluna, quartil, valor) { return f('IFERROR(ROUND(_xlfn.AGGREGATE(17,6,' + rg(coluna) + '/(' + cond + '),' + quartil + ')*60,0)/1440,"—")', hm(valor)); }
  function faixasXlsx(ws, k, rg, trecho, faixas) {
    k.cab(['Faixa de tempo', 'Produtos']);
    var h = rg('pzHoras'), crit = ['"<=6"', '">6",' + h + ',"<=12"', '">12",' + h + ',"<=24"', '">24",' + h + ',"<=48"', '">48"'], mxF = Math.max.apply(null, [1].concat(faixas.map(function (x) { return x.n; })));
    faixas.forEach(function (x, i) {
      var d = k.d; cel(ws, 'B' + d, x.nome, { fill: k.zebra(i), h: 'left', indent: 1 });
      cel(ws, 'C' + d, f('COUNTIFS(' + rg('pzTrecho') + ',"' + trecho + '",' + h + ',' + crit[i] + ')', x.n), { fill: k.zebra(i), nf: '#,##0', bold: true });
      ws.mergeCells('D' + d + ':G' + d); var tam = Math.round(x.n / mxF * 60);
      cel(ws, 'D' + d, f('REPT("█",ROUND(C' + d + '/' + mxF + '*60,0))', new Array(tam + 1).join('█')), { fill: k.zebra(i), h: 'left', color: INK }); k.d++;
    });
    k.d += 2;
  }
  var NFT = { 'exato': '[h]"h"mm', 'no máximo': '"no máx. "[h]"h"mm', 'no mínimo': '"no mín. "[h]"h"mm', '': '[h]"h"mm' };
  var corPz = function (ws, ref) {
    var cor = function (fg, bg) { return { font: { bold: true, color: { argb: fg } }, fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: bg } } }; };
    ws.addConditionalFormatting({ ref: ref, rules: [
      { type: 'cellIs', operator: 'equal', formulae: ['"' + R.PZ.ok + '"'], style: cor('FFFFFFFF', 'FF15803D') },
      { type: 'cellIs', operator: 'equal', formulae: ['"' + R.PZ.no + '"'], style: cor('FFFFFFFF', 'FFC8102E') },
      { type: 'cellIs', operator: 'equal', formulae: ['"' + R.PZ.na + '"'], style: cor('FF92400E', 'FFFEF3C7') }] });
  };
  // uma linha por produto: TEMPO e RESULTADO primeiro, depois os horários que provam (tudo puxado da aba de rastreio)
  function listaTempos(ws, k, lista, linhaDe, noCGE) {
    k.cab(noCGE ? ['Remessa', 'Turno do bipe', 'DESLACRE NO CGE', 'NOSSO REGISTRO', 'TEMPO', 'PRAZO DE 6h', 'Recebimento (1º bipe)', 'Como foi comprovado']
      : ['Remessa', 'Base que recebeu e registrou', 'DESLACRE NA BASE', 'REGISTRO DA AVARIA', 'TEMPO', 'PRAZO DE 6h', 'CGE enviou em', 'Recebimento (1º bipe)', 'Como foi comprovado', 'Passou antes por', 'Quem abriu a reclamação']);
    var d0 = k.d;
    lista.forEach(function (x, i) {
      var d = k.d, l = linhaDe(x.r), bg = k.zebra(i), de = function (ch) { return "'" + NOME.rp + "'!" + LET[ch] + l; };
      var quando = function (c, ch, v, extra) { cel(ws, c + d, f('IF(ISNUMBER(' + de(ch) + '),' + de(ch) + ',"—")', v ? data(v) : '—'), Object.assign({ fill: bg, nf: DH }, extra || {})); };
      cel(ws, 'B' + d, x.remessa, { fill: bg, bold: true, h: 'left', indent: 1 });
      if (noCGE) cel(ws, 'C' + d, x.turno, { bold: true, color: 'FFFFFFFF', fill: TC[x.turno] || INK });
      else cel(ws, 'C' + d, f(de('baseBipou'), x.base), { fill: bg, wrap: true, bold: true });
      var chD = noCGE ? 'dlcCGE' : 'dlcDest', semD = R.janela(x);
      cel(ws, 'D' + d, f('IF(ISNUMBER(' + de(chD) + '),' + de(chD) + ',"' + semD + '")', x.deslacre ? data(x.deslacre) : semD), { fill: bg, nf: DH, bold: !!x.deslacre, size: x.deslacre ? 11 : 8.5, wrap: true, color: x.deslacre ? undefined : MUTED });
      quando('E', noCGE ? 'regCGE' : 'regDest', x.registro, { bold: true, size: 11 });
      cel(ws, 'F' + d, f('IF(ISNUMBER(' + de('pzTempo') + '),ROUND(' + de('pzTempo') + '*60,0)/1440,"—")', hm(x.tempo)), { fill: bg, bold: true, size: 14, nf: NFT[x.tipo] });
      cel(ws, 'G' + d, f(de('pz'), x.prazo), { fill: bg, bold: true, size: 11, wrap: true });
      if (noCGE) { quando('H', 'pzReceb', x.recebimento); cel(ws, 'I' + d, f(de('pzObs'), x.como), { fill: bg, size: 8.5, wrap: true, h: 'left', color: MUTED }); }
      else {
        quando('H', 'exp', x.enviado); quando('I', 'pzReceb', x.recebimento);
        cel(ws, 'J' + d, f(de('pzObs'), x.como), { fill: bg, size: 8.5, wrap: true, h: 'left', color: MUTED });
        cel(ws, 'K' + d, x.meio || '—', { fill: bg, size: 9, wrap: true });
        cel(ws, 'L' + d, f(de('recl'), x.abriu), { fill: bg, size: 9, wrap: true });
      }
      ws.getRow(d).height = 32; k.d++;
    });
    if (lista.length) corPz(ws, 'G' + d0 + ':G' + (k.d - 1));
    k.d += 2;
  }

  /** PARTE 1 · o que reclamaram contra nós (mesmas seções da tela) */
  function parteContra(ws, S, rg, opts, linhaDe) {
    var C = S.contra, n = S.n, k = kit(ws, [2, 36, 24, 32, 20, 23, 19, 18, 19, 30, 18, 22, 2]);
    k.cabeca('1 · O QUE RECLAMARAM CONTRA NÓS', 'Fechamento ' + (opts.periodo || '') + ' · o dia alvo é o FECHAMENTO · o que o CGE fez está na aba "' + NOME.fz + '"', RED);
    k.cartoes([{ t: 'AVARIAS FECHADAS', v: f('COUNTA(' + rg('ticket') + ')', n), s: 'abertas contra o CGE' }, { t: 'VALOR (R$)', v: f('SUM(' + rg('valor') + ')', S.valor), nfv: '#,##0', s: 'arbitragem' }, { t: 'BASES QUE RECLAMARAM', v: C.ranking.length, s: 'no ranking abaixo' }, { t: 'AVARIAS POR MILHÃO', v: f("'Taxa diária'!D" + opts.tr, opts.ppm), nfv: '#,##0.00', s: 'relatório do JMS · meta ≤ 120' }]);
    var o = C.outrasTotal, ext = rg('pzTrecho') + ',"Destino"', doTrecho = '(' + rg('pzTrecho') + '="Destino")';
    var qx = function (qual) { return 'COUNTIFS(' + ext + ',' + rg('pz') + ',"' + qual + '")'; };
    k.secao('PRAZO DE 6h DAS OUTRAS BASES · DO DESLACRE AO REGISTRO DA AVARIA', null, INK);
    k.cartoes([{ t: 'OUTRAS BASES QUE BIPARAM', v: f('COUNTIFS(' + ext + ')', o.n), s: 'das ' + n + ' reclamações' }, { t: 'RESPEITARAM AS 6h', v: f(qx(R.PZ.ok), o.ok), s: 'produtos', cor: 'FF15803D' }, { t: 'NÃO RESPEITARAM', v: f(qx(R.PZ.no), o.no), s: 'produtos', cor: RED }, { t: 'SEM PROVA', v: f(qx(R.PZ.na), o.na), s: 'os horários não bastam', cor: 'FFB45309' }, { t: 'MAIOR TEMPO', v: estat(rg, doTrecho, 'pzTempo', 4, C.tempos.teto), nfv: HM, s: 'o caso mais demorado delas' }]);
    k.secao('O CGE ENVIOU, A BASE RECEBEU E REGISTROU A AVARIA: DESLACRE, REGISTRO E TEMPO', 'Do mais demorado para o mais rápido. "no máx." = o JMS não informa o deslacre dessa parada, e esse é o maior tempo possível. Tudo puxado da aba "' + NOME.rp + '".');
    listaTempos(ws, k, C.lista, linhaDe, false);
    if (C.tambemDepois) { nota(ws, k.d - 1, 2, 9, 'Em ' + C.tambemDepois + ' produtos que o CGE bipou primeiro, a base seguinte também bipou depois; o tempo dela está na aba "' + NOME.rp + '".'); k.d++; }
    k.secao('RESULTADO POR BASE QUE BIPOU', 'Prazo de 6h.');
    k.cab(['Base que bipou', 'Produtos', 'Respeitou 6h', 'Não respeitou', 'Sem prova', 'Maior tempo', 'Com deslacre no JMS']);
    var o0 = k.d;
    C.outras.forEach(function (g, i) {
      var d = k.d, bg = k.zebra(i), crit = ext + ',' + rg('baseBipou') + ',$B' + d;
      cel(ws, 'B' + d, g.base, { fill: bg, bold: true, h: 'left', indent: 1 });
      cel(ws, 'C' + d, f('COUNTIFS(' + crit + ')', g.n), { fill: bg, bold: true, nf: '#,##0' });
      [['D', R.PZ.ok, g.ok, 'FF15803D'], ['E', R.PZ.no, g.no, RED], ['F', R.PZ.na, g.na, 'FFB45309']].forEach(function (a) { cel(ws, a[0] + d, f('COUNTIFS(' + crit + ',' + rg('pz') + ',"' + a[1] + '")', a[2]), { fill: bg, nf: '#,##0', color: a[3], bold: true }); });
      cel(ws, 'G' + d, estat(rg, doTrecho + '*(' + rg('baseBipou') + '=$B' + d + ')', 'pzTempo', 4, g.tempos.teto), { fill: bg, nf: HM, bold: true });
      cel(ws, 'H' + d, f('SUMPRODUCT(' + doTrecho + '*(' + rg('baseBipou') + '=$B' + d + ')*ISNUMBER(' + rg('pzHoras') + '))', g.tempos.exatos), { fill: bg, nf: '#,##0' });
      k.d++;
    });
    cel(ws, 'B' + k.d, 'Total das outras bases', { bold: true, fill: YEL, h: 'left', indent: 1 });
    [['C', o.n], ['D', o.ok], ['E', o.no], ['F', o.na]].forEach(function (a) { cel(ws, a[0] + k.d, k.d > o0 ? f('SUM(' + a[0] + o0 + ':' + a[0] + (k.d - 1) + ')', a[1]) : 0, { bold: true, fill: YEL, nf: '#,##0' }); });
    cel(ws, 'G' + k.d, estat(rg, doTrecho, 'pzTempo', 4, C.tempos.teto), { bold: true, fill: YEL, nf: HM });
    cel(ws, 'H' + k.d, k.d > o0 ? f('SUM(H' + o0 + ':H' + (k.d - 1) + ')', C.tempos.exatos) : 0, { bold: true, fill: YEL, nf: '#,##0' });
    k.d += 3;

    k.secao('AS ' + n + ' RECLAMAÇÕES: QUEM BIPOU A AVARIA PRIMEIRO', 'Cada produto entra em uma linha só e as linhas somam o total. Não somar com o ranking abaixo: são os mesmos produtos.', INK);
    k.cab(['Quem bipou a avaria primeiro', 'Produtos', '% do total', 'Onde estão os tempos']);
    var f0 = k.d;
    S.conta.forEach(function (g, i) {
      var d = k.d, bg = k.zebra(i);
      cel(ws, 'B' + d, g.nome, { fill: bg, bold: true, h: 'left', indent: 1, wrap: true });
      cel(ws, 'C' + d, f(g.chave ? 'COUNTIFS(' + rg('pzTrecho') + ',"' + g.chave + '")' : 'COUNTA(' + rg('ticket') + ')-COUNTIFS(' + rg('pzTrecho') + ',"CGE")-COUNTIFS(' + rg('pzTrecho') + ',"Destino")', g.n), { fill: bg, bold: true, size: 14, nf: '#,##0' });
      cel(ws, 'D' + d, f('C' + d + '/' + Math.max(n, 1), g.n / Math.max(n, 1)), { fill: bg, nf: '0.0%' });
      cel(ws, 'E' + d, g.onde, { fill: bg, size: 9, wrap: true }); ws.getRow(d).height = 28; k.d++;
    });
    cel(ws, 'B' + k.d, 'Total de reclamações', { bold: true, fill: YEL, h: 'left', indent: 1 });
    cel(ws, 'C' + k.d, f('SUM(C' + f0 + ':C' + (k.d - 1) + ')', n), { bold: true, fill: YEL, size: 14, nf: '#,##0' });
    cel(ws, 'D' + k.d, f('C' + k.d + '/' + Math.max(n, 1), n ? 1 : 0), { bold: true, fill: YEL, nf: '0.0%' }); cel(ws, 'E' + k.d, null, { fill: YEL }); k.d += 3;

    k.secao('🏴 QUEM ABRIU A RECLAMAÇÃO CONTRA NÓS', 'As mesmas ' + n + ' reclamações, por base · ' + C.ranking.length + ' bases. Abrir a reclamação não é o mesmo que bipar a avaria.', RED);
    k.cab(['Base que reclamou', 'Posição', 'Papel de quem reclamou', 'Avarias', '% do total', '% acumulado', 'Valor (R$)']);
    var d0 = k.d;
    C.ranking.forEach(function (g, i) {
      var d = k.d, B = '$B' + d, top = i < 3, bg = top ? SOFTRED : k.zebra(i);
      cel(ws, 'B' + d, g.base, { fill: bg, bold: true, h: 'left', indent: 1, color: top ? RED : undefined });
      cel(ws, 'C' + d, g.pos + 'º', { fill: bg, bold: true }); cel(ws, 'D' + d, g.papel, { fill: bg, h: 'left', indent: 1, size: 9 });
      cel(ws, 'E' + d, f('COUNTIFS(' + rg('recl') + ',' + B + ')', g.n), { fill: bg, bold: true, size: 12, nf: '#,##0' });
      cel(ws, 'F' + d, f('E' + d + '/' + Math.max(n, 1), g.pct), { fill: bg, nf: '0.0%' });
      cel(ws, 'G' + d, f('SUM($E$' + d0 + ':E' + d + ')/' + Math.max(n, 1), g.acum), { fill: bg, nf: '0.0%', color: MUTED });
      cel(ws, 'H' + d, f('SUMIFS(' + rg('valor') + ',' + rg('recl') + ',' + B + ')', g.valor), { fill: bg, nf: '#,##0.00' }); k.d++;
    });
    if (C.ranking.length) ws.addConditionalFormatting({ ref: 'E' + d0 + ':E' + (k.d - 1), rules: [{ type: 'dataBar', cfvo: [{ type: 'num', value: 0 }, { type: 'max' }], color: { argb: 'FFF3B4B4' }, gradient: false }] });
    k.d += 2;
    [['ONDE DIZEM QUE O DANO OCORREU', 'Local do dano', 'local', C.local], ['TIPO DA AVARIA RECLAMADA', 'Tipo', 'tipo', C.tipo]].forEach(function (a) {
      k.secao(a[0], null); k.cab([a[1], 'Avarias', '% do total', 'Valor (R$)']);
      a[3].slice(0, 15).forEach(function (g, i) {
        var d = k.d, bg = k.zebra(i), vazio = g.nome === '(sem informação)', crit = rg(a[2]) + ',' + (vazio ? '""' : '$B' + d);
        cel(ws, 'B' + d, g.nome, { fill: bg, bold: true, h: 'left', indent: 1, wrap: true });
        cel(ws, 'C' + d, f('COUNTIFS(' + crit + ')', g.n), { fill: bg, bold: true, nf: '#,##0' });
        cel(ws, 'D' + d, f('C' + d + '/' + Math.max(n, 1), g.n / Math.max(n, 1)), { fill: bg, nf: '0.0%' });
        cel(ws, 'E' + d, f('SUMIFS(' + rg('valor') + ',' + crit + ')', g.valor), { fill: bg, nf: '#,##0.00' }); ws.getRow(d).height = 26; k.d++;
      });
      k.d += 2;
    });
    ws.pageSetup.printArea = 'A1:M' + k.d;
  }

  /** PARTE 2 · o que o CGE fez (mesmas seções da tela). linhaDe(r) = linha do produto na aba de rastreio */
  function parteNos(ws, S, rg, opts, linhaDe) {
    var N = S.nos, p = N.prazo, g = N.gap, k = kit(ws, [2, 28, 20, 24, 20, 23, 20, 20, 34, 2]);
    var trechoCGE = rg('pzTrecho') + ',"CGE"';
    k.cabeca('2 · O QUE O CGE FEZ', 'Fechamento ' + (opts.periodo || '') + ' · nossos turnos, nossos bipes e nosso prazo nos produtos reclamados · a reclamação das bases está na aba "' + NOME.ct + '"', INK);
    var pctF = function (qual) { return 'IFERROR(COUNTIFS(' + trechoCGE + ',' + rg('pz') + ',"' + qual + '")/(COUNTIFS(' + trechoCGE + ',' + rg('pz') + ',"' + R.PZ.ok + '")+COUNTIFS(' + trechoCGE + ',' + rg('pz') + ',"' + R.PZ.no + '")),"—")'; };
    var q = function (qual) { return 'COUNTIFS(' + trechoCGE + ',' + rg('pz') + ',"' + qual + '")'; };
    k.cartoes([{ t: 'NÓS BIPAMOS PRIMEIRO', v: f('COUNTIFS(' + trechoCGE + ')', p.n), s: 'fazem parte das ' + S.n + ' reclamações (não somam)' }, { t: 'BIPAMOS EM ATÉ 6h', v: f(q(R.PZ.ok), p.ok), s: f(pctF(R.PZ.ok), pc(p.ok, p.ok + p.no)), nf: '0.0%" dos medidos"', cor: 'FF15803D' },
      { t: 'BIPAMOS DEPOIS DE 6h', v: f(q(R.PZ.no), p.no), s: f(pctF(R.PZ.no), pc(p.no, p.ok + p.no)), nf: '0.0%" dos medidos"', cor: RED }, { t: 'SEM COMO MEDIR', v: f(q(R.PZ.na), p.na), s: 'os horários não bastam', cor: 'FFB45309' }, { t: 'BIPAMOS E EXPEDIMOS', v: N.expedidos.length, s: 'saíram depois do nosso bipe de avaria', cor: RED }]);

    k.secao('TEMPO E RESULTADO DE CADA PRODUTO QUE NÓS BIPAMOS', 'Do deslacre no CGE ao nosso bipe de avaria, do mais demorado para o mais rápido.' + (N.tempos.naoFirmes ? ' ' + N.tempos.naoFirmes + ' dependem da viagem do carregamento (ver "Como foi comprovado").' : ''));
    listaTempos(ws, k, N.lista, linhaDe, true);
    k.secao('NOSSO PRAZO DE 6h POR TURNO', 'Turno em que o CGE fez o bipe de avaria · do deslacre no CGE até o bipe.');
    k.cab(['Turno do nosso bipe', 'Bipes', 'Até 6h', 'Depois de 6h', 'Sem medição', '% em até 6h dos medidos', 'Tempo do meio (mediana)']);
    var doCGE = '(' + rg('pzTrecho') + '="CGE")';
    var t0 = k.d;
    N.porTurno.forEach(function (t, i) {
      var d = k.d, crit = trechoCGE + ',' + rg('turRegCGE') + ',"' + t.turno + '"';
      cel(ws, 'B' + d, t.turno, { bold: true, color: 'FFFFFFFF', fill: TC[t.turno], size: 13 });
      cel(ws, 'C' + d, f('COUNTIFS(' + crit + ')', t.n), { fill: k.zebra(i), bold: true, nf: '#,##0' });
      [['D', R.PZ.ok, t.ok, 'FF15803D'], ['E', R.PZ.no, t.no, RED], ['F', R.PZ.na, t.na, 'FFB45309']].forEach(function (a) { cel(ws, a[0] + d, f('COUNTIFS(' + crit + ',' + rg('pz') + ',"' + a[1] + '")', a[2]), { fill: a[0] === 'E' && a[2] ? SOFTRED : k.zebra(i), color: a[3], bold: true, nf: '#,##0' }); });
      cel(ws, 'G' + d, f('IF(D' + d + '+E' + d + '>0,D' + d + '/(D' + d + '+E' + d + '),"—")', pc(t.ok, t.ok + t.no)), { fill: k.zebra(i), nf: '0.0%' });
      cel(ws, 'H' + d, estat(rg, doCGE + '*(' + rg('turRegCGE') + '="' + t.turno + '")', 'pzHoras', 2, t.tempos.mediana), { fill: k.zebra(i), nf: HM, bold: true }); k.d++;
    });
    cel(ws, 'B' + k.d, 'Total', { bold: true, fill: YEL });
    [['C', p.n], ['D', p.ok], ['E', p.no], ['F', p.na]].forEach(function (a) { cel(ws, a[0] + k.d, f('SUM(' + a[0] + t0 + ':' + a[0] + (k.d - 1) + ')', a[1]), { bold: true, fill: YEL, nf: '#,##0' }); });
    cel(ws, 'G' + k.d, f('IF(D' + k.d + '+E' + k.d + '>0,D' + k.d + '/(D' + k.d + '+E' + k.d + '),"—")', pc(p.ok, p.ok + p.no)), { bold: true, fill: YEL, nf: '0.0%' });
    cel(ws, 'H' + k.d, estat(rg, doCGE, 'pzHoras', 2, N.tempos.mediana), { bold: true, fill: YEL, nf: HM }); k.d += 3;


    k.secao('QUANTO DEMORAMOS PARA BIPAR', 'Do deslacre no CGE ao nosso bipe de avaria · ' + g.n + ' produtos com os dois horários.');
    faixasXlsx(ws, k, rg, 'CGE', g.faixas);

    k.secao('TURNO RESPONSÁVEL PELAS ' + S.n + ' RECLAMAÇÕES', 'Todas, inclusive as que outra base bipou · pela expedição do CGE; sem o bipe, pela última movimentação no CGE.');
    k.cab([N.variosFechamentos ? 'Fechado em (dia alvo)' : 'Dia no CGE'].concat(N.variosFechamentos ? ['Dia no CGE', 'T1', 'T2', 'T3', 'Produtos'] : ['T1', 'T2', 'T3', 'Produtos']));
    var base = N.variosFechamentos ? 3 : 2, mx = Math.max.apply(null, [1].concat(N.matriz.reduce(function (a, x) { return a.concat([x.T1, x.T2, x.T3]); }, []))), m0 = k.d;
    N.matriz.forEach(function (x, i) {
      var d = k.d; cel(ws, 'B' + d, dia(N.variosFechamentos ? x.fech : x.dia), { bold: true, fill: CARD, nf: DD });
      if (N.variosFechamentos) cel(ws, 'C' + d, dia(x.dia), { bold: true, fill: CARD, nf: DD });
      var c = N.variosFechamentos ? rg('diaFech') + ',$B' + d + ',' + rg('diaExp') + ',$C' + d : rg('diaExp') + ',$B' + d;
      TS.forEach(function (t, j) { cel(ws, col(base + 1 + j) + d, f('COUNTIFS(' + c + ',' + rg('turExp') + ',"' + t + '")', x[t]), { fill: k.calor(x[t], mx), bold: x[t] > 0, size: 11, nf: '#,##0' }); });
      cel(ws, col(base + 4) + d, f('COUNTIFS(' + c + ')', x.n), { fill: CARD, bold: true, nf: '#,##0' }); k.d++;
    });
    cel(ws, 'B' + k.d, 'Total', { bold: true, fill: YEL }); if (N.variosFechamentos) cel(ws, 'C' + k.d, null, { fill: YEL });
    TS.concat(['n']).forEach(function (t, j) { var c = col(base + 1 + j), v = N.matriz.reduce(function (s, x) { return s + x[t]; }, 0); cel(ws, c + k.d, k.d > m0 ? f('SUM(' + c + m0 + ':' + c + (k.d - 1) + ')', v) : 0, { bold: true, fill: YEL, nf: '#,##0' }); });
    k.d += 3;

    k.secao('BIPAMOS AVARIA E MESMO ASSIM EXPEDIMOS', N.expedidos.length + ' produtos · o bipe de carregamento veio depois do nosso bipe de avaria. Cada célula puxa da aba "' + NOME.rp + '".', RED);
    k.cab(['Remessa', 'Nosso bipe de avaria', 'Tipo bipado', 'Expedido em', 'Turno', 'Para']);
    N.expedidos.forEach(function (r, i) {
      var l = linhaDe(r), de = function (chave) { return "'" + NOME.rp + "'!" + LET[chave] + l; }, bg = k.zebra(i);
      var turnoSaida = r.turnoSaida;
      cel(ws, 'B' + k.d, r.remessa, { fill: bg, bold: true, h: 'left', indent: 1 });
      cel(ws, 'C' + k.d, f(de('regCGE'), data(r.regCGE)), { fill: bg, nf: DH });
      cel(ws, 'D' + k.d, f(de('tipoCGE'), r.regCGETipo), { fill: bg, h: 'left', size: 9, wrap: true });
      cel(ws, 'E' + k.d, f(de('exp'), data(r.saidaCGE)), { fill: bg, nf: DH });
      cel(ws, 'F' + k.d, turnoSaida, { bold: true, color: 'FFFFFFFF', fill: TC[turnoSaida] || INK });
      cel(ws, 'G' + k.d, f(de('prox'), r.proximaBase), { fill: bg }); ws.getRow(k.d).height = 26; k.d++;
    });
    k.d += 1;
    nota(ws, k.d, 2, 7, 'A hora da declaração não entra nessas contas: ' + N.declaracoes02h + ' de ' + S.n + ' foram lançadas pelo sistema por volta das 02h.');
    ws.pageSetup.printArea = 'A1:J' + k.d;
  }

  // ---------- CAUSAS DO ATRASO e CGE x OUTRAS BASES ----------
  var DUR = '[h]"h"mm';
  var emDias = function (m) { return m === null || m === undefined ? '' : m / 1440; };
  var SITN = { 'atrasado': 'ATRASADO', 'no prazo': 'NO PRAZO', 'sem medição': 'SEM PROVA', 'sem registro': 'SEM REGISTRO' };
  var SEMLEIT = '(nenhuma leitura antes do registro na base)';
  var crit = function (v) { return String(v).replace(/[~*?]/g, '~$&').replace(/"/g, '""'); };
  // [chave, título, largura]
  var CCOLS = [['ticket', 'Número do ticket', 20], ['remessa', 'Remessa', 20], ['trecho', 'Quem registrou primeiro (CGE / Destino)', 14], ['base', 'Base analisada', 20], ['sit', 'Resultado', 14],
    ['viagem', 'ID do veículo em que o pacote chegou à base', 20], ['chegada', 'Chegada do veículo', 17], ['deslacre', 'Deslacre', 17], ['inicio', 'Início da descarga (1º bipe após o deslacre)', 18], ['bipe', 'Bipe do pacote', 17], ['registro', 'Registro da avaria', 17],
    ['eVeic', 'Caminhão parado: chegada → deslacre (fora das 6h)', 15], ['eIni', 'DURAÇÃO deslacre → início da descarga', 15], ['eFila', 'Início da descarga → bipe do pacote', 15], ['eBipe', 'Deslacre → bipe do pacote', 14], ['eInt', 'Bipe do pacote → registro (processo interno)', 15], ['eTot', 'Deslacre → registro (conta nas 6h)', 15],
    ['principal', 'CAUSA PRINCIPAL', 46], ['pTempo', 'Tempo da causa principal', 12], ['pacotes', 'Pacotes bipados no veículo', 12], ['fatia', 'Parte do veículo já bipada antes', 12], ['antes', 'Leitura anterior ao registro', 30], ['difSaida', 'Saída da origem: real − previsto (min)', 13], ['difCheg', 'Chegada: real − previsto (min)', 13], ['lote', 'Registrado em lote de quantos', 11], ['horaReg', 'Hora do registro (0 a 23)', 10], ['turDesl', 'Turno do deslacre', 9], ['turReg', 'Turno do registro', 9],
    ['g0', 'Contribuiu · Caminhão', 48], ['g1', 'Contribuiu · Descarga', 48], ['g2', 'Contribuiu · Processo interno', 56], ['g3', 'Contribuiu · Passagem pelo CGE', 48], ['g4', 'O que falta no JMS', 48], ['notaIni', 'Observação do início da descarga', 36]];
  var CLET = {}; CCOLS.forEach(function (c, i) { CLET[c[0]] = col(i + 1); });

  function causasLinhas(S, linhas) {
    var L = linhas.filter(function (r) { return r.causas; }), ws = S.ca, fp = S.fp;
    CCOLS.forEach(function (c, i) { ws.getColumn(i + 1).width = c[2]; });
    cabecalho(ws, 1, 1, CCOLS.map(function (c) { return c[1]; })); ws.getRow(1).height = 46;
    ['eIni', 'principal'].forEach(function (k) { ws.getCell(CLET[k] + '1').fill = fill(RED); });
    var FCOLS = [['Número do ticket', 20], ['Remessa', 20], ['Quem registrou primeiro', 14], ['Base analisada', 20], ['Resultado', 14], ['Grupo', 18], ['Situação', 42], ['O que aconteceu', 110], ['Tempo', 11], ['1ª vez no pacote', 10]];
    FCOLS.forEach(function (c, i) { fp.getColumn(i + 1).width = c[1]; });
    cabecalho(fp, 1, 1, FCOLS.map(function (c) { return c[0]; }));
    var lf = 2;
    L.forEach(function (r, i) {
      var c = r.causas, n = i + 2, row = ws.getRow(n), a = function (k) { return CLET[k] + n; };
      var semReg = 'OR(NOT(ISNUMBER(' + a('registro') + ')),' + a('bipe') + '<=' + a('registro') + ')';
      var entre = function (de, ate, extra, v) { return f('IF(AND(ISNUMBER(' + a(de) + '),ISNUMBER(' + a(ate) + ')),IF(AND(' + a(ate) + '>=' + a(de) + (extra ? ',' + extra : '') + '),' + a(ate) + '-' + a(de) + ',""),"")', emDias(v)); };
      var porGrupo = function (g) { return c.fatores.filter(function (x) { return x.grupo === K.GRUPOS[g]; }).map(function (x) { return x.texto; }).join('\n'); };
      var V = {
        ticket: r.ticket, remessa: r.remessa, trecho: c.trecho || 'Ninguém', base: c.base, sit: SITN[c.situacao], viagem: c.viagem, chegada: data(c.chegada), deslacre: data(c.deslacre), inicio: data(c.inicio), bipe: data(c.recebido), registro: data(c.registro),
        eVeic: entre('chegada', 'deslacre', '', K.minDe(c, 'veiculo')),
        eIni: entre('deslacre', 'inicio', '', c.iniMin),
        eFila: entre('inicio', 'bipe', semReg, K.minDe(c, 'fila')),
        eBipe: entre('deslacre', 'bipe', semReg, c.ateBipeMin),
        eInt: entre('bipe', 'registro', '', c.registro ? K.minDe(c, 'interno') : null),
        eTot: entre('deslacre', 'registro', '', c.registro && c.totalMin !== null && c.totalMin >= 0 ? c.totalMin : null),
        principal: c.resumo, pTempo: emDias(c.principal.min), pacotes: c.pacotesVeiculo, fatia: c.fatiaAntes, antes: c.registro ? c.antesDoRegistro || SEMLEIT : '', turDesl: c.turnoDeslacre, turReg: c.turnoRegistro,
        difSaida: c.difSaidaMin, difCheg: c.difChegadaMin, lote: c.lote || null,
        g0: porGrupo(0), g1: porGrupo(1), g2: porGrupo(2), g3: porGrupo(3), g4: porGrupo(4), notaIni: c.inicio ? '' : c.notaInicio
      };
      V.horaReg = f('IF(ISNUMBER(' + a('registro') + '),HOUR(' + a('registro') + '),"")', c.registro ? +c.registro.slice(11, 13) : '');
      var linhasTxt = 1;
      CCOLS.forEach(function (cc, j) {
        var x = row.getCell(j + 1), v = V[cc[0]]; x.value = v === '' || v === undefined ? null : v; x.font = { name: FONT, size: 10 }; x.alignment = { vertical: 'top', wrapText: true };
        if (['chegada', 'deslacre', 'inicio', 'bipe', 'registro'].indexOf(cc[0]) >= 0) x.numFmt = DH;
        if (/^e[A-Z]/.test(cc[0]) || cc[0] === 'pTempo') x.numFmt = DUR;
        if (cc[0] === 'fatia') x.numFmt = '0%';
        if (cc[0] === 'eIni' || cc[0] === 'principal') x.font = { name: FONT, size: 10, bold: true };
        if (typeof v === 'string' && v) linhasTxt = Math.max(linhasTxt, v.split('\n').reduce(function (s, t) { return s + Math.max(1, Math.ceil(t.length / (cc[2] * 1.05))); }, 0));
      });
      row.height = Math.min(220, Math.max(15, linhasTxt * 13.5));
      var vistos = {};
      c.fatores.forEach(function (x) {
        var k = x.grupo + '|' + x.tipo, primeira = vistos[k] ? 0 : 1; vistos[k] = 1;
        var rf = fp.getRow(lf++);
        rf.values = [r.ticket, r.remessa, c.trecho || 'Ninguém', c.base, SITN[c.situacao], x.grupo, x.tipo, x.texto, x.min === null || x.min < 0 ? null : x.min / 1440, primeira];
        rf.font = { name: FONT, size: 10 }; rf.getCell(9).numFmt = DUR; rf.getCell(8).alignment = { wrapText: true, vertical: 'top' };
      });
    });
    var ult = Math.max(L.length + 1, 2), ultF = Math.max(lf - 1, 2);
    ws.autoFilter = { from: 'A1', to: col(CCOLS.length) + ult };
    fp.autoFilter = { from: 'A1', to: 'J' + ultF };
    ws.addConditionalFormatting({ ref: CLET.sit + '2:' + CLET.sit + ult, rules: [
      { type: 'cellIs', operator: 'equal', formulae: ['"ATRASADO"'], style: { font: { bold: true, color: { argb: 'FFB91C1C' } }, fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFFDE2E2' } } } },
      { type: 'cellIs', operator: 'equal', formulae: ['"NO PRAZO"'], style: { font: { bold: true, color: { argb: 'FF166534' } }, fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFD9F2E3' } } } }] });
    return {
      L: L,
      rg: function (k) { return "'" + NOME.ca + "'!$" + CLET[k] + '$2:$' + CLET[k] + '$' + ult; },
      rf: function (l) { return "'" + NOME.fp + "'!$" + l + '$2:$' + l + '$' + ultF; }
    };
  }

  function comparaXlsx(ws, D, opts) {
    var P = K.comparar(D.L), G = K.resumir(D.L), A = P.cge, B = P.outras, rg = D.rg, rf = D.rf;
    var k = kit(ws, [2, 52, 17, 17, 17, 17, 17, 17, 17, 17, 2]);
    k.cabeca('POR QUE AS OUTRAS BASES BIPAM NO PRAZO E O CGE NÃO', 'Fechamento ' + (opts.periodo || '') + ' · a mesma régua nos dois lados · só os produtos que geraram reclamação contra o CGE · detalhe na aba "' + NOME.ca + '"', RED);
    var cnt = function (trecho, sit) { return 'COUNTIFS(' + rg('trecho') + ',"' + trecho + '"' + (sit ? ',' + rg('sit') + ',"' + sit + '"' : '') + ')'; };
    var pctP = function (t) { return 'IFERROR(' + cnt(t, 'NO PRAZO') + '/(' + cnt(t, 'NO PRAZO') + '+' + cnt(t, 'ATRASADO') + '),"—")'; };
    k.cartoes([{ t: 'CGE NO PRAZO', v: f(pctP('CGE'), A.pctOk === null ? '—' : A.pctOk), nfv: '0%', s: 'dos registros medidos', cor: RED }, { t: 'OUTRAS BASES NO PRAZO', v: f(pctP('Destino'), B.pctOk === null ? '—' : B.pctOk), nfv: '0%', s: 'dos registros medidos', cor: 'FF15803D' },
      { t: 'CGE ATRASADOS', v: f(cnt('CGE', 'ATRASADO'), A.no), s: f('"de "&' + cnt('CGE') + '&" registros"', 'de ' + A.n + ' registros') }, { t: 'OUTRAS ATRASADOS', v: f(cnt('Destino', 'ATRASADO'), B.no), s: f('"de "&' + cnt('Destino') + '&" registros"', 'de ' + B.n + ' registros') }]);
    k.secao('O QUE OS NÚMEROS MOSTRAM', 'Frases geradas na hora da exportação (não mudam se você filtrar).');
    P.conclusoes.forEach(function (t) { ws.mergeCells('B' + k.d + ':J' + k.d); cel(ws, 'B' + k.d, t, { h: 'left', wrap: true, indent: 1, size: 11 }); ws.getRow(k.d).height = Math.max(20, Math.ceil(t.length / 150) * 17); k.d++; });
    k.d += 2;

    k.secao('ETAPA POR ETAPA · TEMPO DO MEIO (MEDIANA)', null);
    k.cab(['Etapa', 'CGE · todos', 'Outras · todos', 'CGE · no prazo', 'CGE · atrasados', 'Outras · no prazo', 'Outras · atrasados']);
    var campo = { veiculo: 'eVeic', inicio: 'eIni', fila: 'eFila', ateBipe: 'eBipe', interno: 'eInt', total: 'eTot' };
    var med = function (trecho, sit, c, v) { return f('IFERROR(_xlfn.AGGREGATE(17,6,' + rg(c) + '/((' + rg('trecho') + '="' + trecho + '")' + (sit ? '*(' + rg('sit') + '="' + sit + '")' : '') + '),2),"—")', v === null ? '—' : v / 1440); };
    P.medidas.forEach(function (m, i) {
      var d = k.d, c = campo[m.chave];
      cel(ws, 'B' + d, m.nome + (m.fora ? ' (fora das 6h)' : ''), { fill: m.total ? YEL : k.zebra(i), h: 'left', indent: 1, bold: true, wrap: true });
      [['C', 'CGE', '', m.cge.todos], ['D', 'Destino', '', m.outras.todos], ['E', 'CGE', 'NO PRAZO', m.cge.ok], ['F', 'CGE', 'ATRASADO', m.cge.no], ['G', 'Destino', 'NO PRAZO', m.outras.ok], ['H', 'Destino', 'ATRASADO', m.outras.no]]
        .forEach(function (x) { cel(ws, x[0] + d, med(x[1], x[2], c, x[3].mediana), { fill: m.total ? YEL : k.zebra(i), nf: DUR, bold: x[0] === 'C' || x[0] === 'D', size: 12 }); });
      ws.getRow(d).height = 28; k.d++;
    });
    k.d += 2;

    k.secao('O QUE APARECE MAIS EM UM LADO QUE NO OUTRO', 'Em quantos pacotes apareceu, entre aqueles em que dá para medir ("medíveis") · contas por fórmula.');
    k.cab(['Situação', 'Grupo', 'CGE · pacotes', 'CGE · medíveis', '% do CGE', 'Outras · pacotes', 'Outras · medíveis', '% das outras']);
    var MED = { 'Caminhão saiu atrasado da origem': 'difSaida', 'Caminhão chegou atrasado': 'difCheg', 'Caminhão esperou para ser deslacrado': 'eVeic', 'Descarga demorou para começar': 'eIni', 'Pacote demorou a ser bipado na descarga': 'eBipe', 'Demora entre o recebimento e o registro': 'eInt', 'Pacote ficou parado sem leitura': 'eInt', 'Passou de um turno para outro': 'eInt' };
    P.fatores.forEach(function (g, i) {
      var d = k.d, bg = k.zebra(i), cr = function (t) { return 'COUNTIFS(' + rf('G') + ',"' + crit(g.tipo) + '",' + rf('F') + ',$C' + d + ',' + rf('C') + ',"' + t + '",' + rf('J') + ',1)'; };
      cel(ws, 'B' + d, g.tipo, { fill: bg, h: 'left', indent: 1, bold: true, wrap: true }); cel(ws, 'C' + d, g.grupo, { fill: bg });
      var de = function (t) { return MED[g.tipo] ? 'COUNTIFS(' + rg('trecho') + ',"' + t + '",' + rg(MED[g.tipo]) + ',">=-1000000")' : cnt(t); };
      cel(ws, 'D' + d, f(cr('CGE'), g.cge), { fill: bg, nf: '#,##0', bold: true }); cel(ws, 'E' + d, f(de('CGE'), g.deCge), { fill: bg, nf: '#,##0' }); cel(ws, 'F' + d, f('IFERROR(D' + d + '/E' + d + ',"—")', g.pctCge === null ? '—' : g.pctCge), { fill: bg, nf: '0%', bold: true });
      cel(ws, 'G' + d, f(cr('Destino'), g.outras), { fill: bg, nf: '#,##0', bold: true }); cel(ws, 'H' + d, f(de('Destino'), g.deOutras), { fill: bg, nf: '#,##0' }); cel(ws, 'I' + d, f('IFERROR(G' + d + '/H' + d + ',"—")', g.pctOutras === null ? '—' : g.pctOutras), { fill: bg, nf: '0%', bold: true }); k.d++;
    });
    k.d += 2;

    k.secao('A QUE HORAS CADA LADO REGISTRA A AVARIA', 'Registros por hora do dia.');
    k.cab(['Hora do registro', 'CGE', 'Outras bases']);
    var h0 = k.d;
    for (var h = 0; h < 24; h++) {
      var dl = k.d, bgh = k.zebra(h);
      var porHora = function (t) { return 'COUNTIFS(' + rg('trecho') + ',"' + t + '",' + rg('horaReg') + ',' + h + ')'; };
      cel(ws, 'B' + dl, (h < 10 ? '0' : '') + h + 'h', { fill: bgh, bold: true });
      cel(ws, 'C' + dl, f(porHora('CGE'), A.horas[h]), { fill: bgh }); cel(ws, 'D' + dl, f(porHora('Destino'), B.horas[h]), { fill: bgh }); k.d++;
    }
    ws.addConditionalFormatting({ ref: 'C' + h0 + ':D' + (k.d - 1), rules: [{ type: 'dataBar', cfvo: [{ type: 'num', value: 0 }, { type: 'max' }], color: { argb: 'FFF3B4B4' }, gradient: false }] });
    k.d += 2;

    var momento = function (titulo_, trecho, g) {
      k.secao(titulo_, 'A leitura que veio logo antes do registro da avaria.');
      k.cab(['Leitura anterior', 'Pacotes', 'No prazo', 'Atrasados']);
      Object.keys(g.momentos).sort(function (a, b) { return g.momentos[b].n - g.momentos[a].n; }).forEach(function (nome, i) {
        var d = k.d, bg = k.zebra(i), base = rg('trecho') + ',"' + trecho + '",' + rg('antes') + ',"' + crit(nome) + '"', m = g.momentos[nome];
        cel(ws, 'B' + d, nome, { fill: bg, h: 'left', indent: 1, wrap: true });
        cel(ws, 'C' + d, f('COUNTIFS(' + base + ')', m.n), { fill: bg, bold: true }); cel(ws, 'D' + d, f('COUNTIFS(' + base + ',' + rg('sit') + ',"NO PRAZO")', m.ok), { fill: bg }); cel(ws, 'E' + d, f('COUNTIFS(' + base + ',' + rg('sit') + ',"ATRASADO")', m.no), { fill: bg }); k.d++;
      });
      k.d += 2;
    };
    momento('EM QUE MOMENTO O CGE REGISTRA', 'CGE', A);
    momento('EM QUE MOMENTO AS OUTRAS BASES REGISTRAM', 'Destino', B);

    k.secao('CADA BASE QUE REGISTROU, COM A MESMA RÉGUA', 'Tempo do meio (mediana).');
    k.cab(['Base', 'Registros', 'No prazo', 'Atrasados', '% no prazo', 'Deslacre → bipe do pacote', 'Bipe → registro', 'Deslacre → registro']);
    [{ base: 'CGE (nós)', t: 'CGE', g: A }].concat(P.porBase.map(function (g) { return { base: g.base, t: 'Destino', g: g }; })).forEach(function (x, i) {
      var d = k.d, bg = x.t === 'CGE' ? SOFTRED : k.zebra(i), porBase = x.t === 'Destino';
      var cr = rg('trecho') + ',"' + x.t + '"' + (porBase ? ',' + rg('base') + ',$B' + d : '');
      var cond = '((' + rg('trecho') + '="' + x.t + '")' + (porBase ? '*(' + rg('base') + '=$B' + d + ')' : '') + ')';
      var md = function (c, v) { return f('IFERROR(_xlfn.AGGREGATE(17,6,' + rg(c) + '/' + cond + ',2),"—")', v === null ? '—' : v / 1440); };
      cel(ws, 'B' + d, x.base, { fill: bg, h: 'left', indent: 1, bold: true });
      cel(ws, 'C' + d, f('COUNTIFS(' + cr + ')', x.g.n), { fill: bg, bold: true }); cel(ws, 'D' + d, f('COUNTIFS(' + cr + ',' + rg('sit') + ',"NO PRAZO")', x.g.ok), { fill: bg }); cel(ws, 'E' + d, f('COUNTIFS(' + cr + ',' + rg('sit') + ',"ATRASADO")', x.g.no), { fill: bg });
      cel(ws, 'F' + d, f('IFERROR(D' + d + '/(D' + d + '+E' + d + '),"—")', x.g.pctOk === null ? '—' : x.g.pctOk), { fill: bg, nf: '0%', bold: true });
      cel(ws, 'G' + d, md('eBipe', x.g.medidas.ateBipe.todos.mediana), { fill: bg, nf: DUR }); cel(ws, 'H' + d, md('eInt', x.g.medidas.interno.todos.mediana), { fill: bg, nf: DUR }); cel(ws, 'I' + d, md('eTot', x.g.medidas.total.todos.mediana), { fill: bg, nf: DUR }); k.d++;
    });
    k.d += 2;

    k.secao('CAUSA PRINCIPAL DOS ATRASADOS (CGE E OUTRAS BASES)', 'A etapa que mais consumiu o tempo contado do deslacre · um pacote por linha.', INK);
    k.cab(['Causa principal', 'Pacotes', 'Registro do CGE', 'Registro de outra base']);
    var p0 = k.d;
    G.principais.forEach(function (g, i) {
      var d = k.d, bg = k.zebra(i);
      // a coluna "CAUSA PRINCIPAL" traz nome + tempos; o nome da etapa é o começo do texto
      var base = rg('sit') + ',"ATRASADO",' + rg('principal') + ',"' + crit(g.nome) + '*"';
      cel(ws, 'B' + d, g.nome, { fill: bg, h: 'left', indent: 1, bold: true, wrap: true });
      cel(ws, 'C' + d, f('COUNTIFS(' + base + ')', g.n), { fill: bg, bold: true }); cel(ws, 'D' + d, f('COUNTIFS(' + base + ',' + rg('trecho') + ',"CGE")', g.CGE), { fill: bg }); cel(ws, 'E' + d, f('COUNTIFS(' + base + ',' + rg('trecho') + ',"Destino")', g.Destino), { fill: bg }); ws.getRow(d).height = 26; k.d++;
    });
    if (G.principais.length) { cel(ws, 'B' + k.d, 'Total de atrasados', { bold: true, fill: YEL, h: 'left', indent: 1 }); ['C', 'D', 'E'].forEach(function (c, j) { var v = G.principais.reduce(function (s, g) { return s + [g.n, g.CGE, g.Destino][j]; }, 0); cel(ws, c + k.d, f('SUM(' + c + p0 + ':' + c + (k.d - 1) + ')', v), { bold: true, fill: YEL }); }); k.d++; }
    k.d += 1;
    nota(ws, k.d, 2, 9, 'O JMS não grava o motivo das demoras: as abas mostram onde o tempo passou. Início da descarga = 1º bipe de descarga da viagem a partir do deslacre. Limites: caminhão atrasado ' + K.LIM.atrasoChegada + ' min · espera para deslacrar ' + K.LIM.esperaDeslacre + ' min · descarga para começar ' + K.LIM.doca + ' min · pacote na descarga ' + K.LIM.fila + ' min · processo interno e sem leitura ' + K.LIM.interno + ' min.');
    ws.getRow(k.d).height = 42;
    ws.pageSetup.printArea = 'A1:K' + k.d;
  }

  function preencher(S, dash, linhas, dashFim, opts) {
    var res = R.resumir(linhas), n = linhas.length, ult = Math.max(n + 1, 2);
    var rg = function (k) { return "'" + NOME.rp + "'!$" + LET[k] + '$2:$' + LET[k] + '$' + ult; };
    var conta = function (fn) { return linhas.filter(fn).length; };

    // ---------- Linha do tempo (todos os bipes) ----------
    var lt = S.lt, inicio = {};
    var ltH = ['Número do ticket', 'Remessa', 'Passo', 'Data e hora', 'Tipo de bipe', 'Base do bipe', 'Próxima / anterior', 'Viagem', 'Problema informado', 'MARCO', 'No CGE'];
    [20, 20, 7, 17, 30, 24, 22, 18, 40, 26, 8].forEach(function (w, i) { lt.getColumn(i + 1).width = w; });
    cabecalho(lt, 1, 1, ltH);
    var ln = 2;
    linhas.forEach(function (r) {
      inicio[r.ticket + '|' + r.remessa] = ln;
      var passos = r.passos.length ? r.passos : [{ data: '', tipo: 'Sem bipes no JMS', base: '', proxima: '', viagem: '', problema: '', marco: '', cge: false }];
      passos.forEach(function (p, i) {
        var row = lt.getRow(ln++);
        row.values = [r.ticket, r.remessa, i + 1, data(p.data), p.tipo, p.base, p.proxima, p.viagem, p.problema, p.marco, p.cge ? 'Sim' : ''];
        row.getCell(4).numFmt = 'dd/mm/yyyy hh:mm:ss'; row.font = { name: FONT, size: 10, bold: !!p.marco };
        if (p.marco) for (var k = 1; k <= 11; k++) row.getCell(k).fill = fill(YEL);
        else if (p.cge) for (var k2 = 1; k2 <= 11; k2++) row.getCell(k2).fill = fill('FFEEF4FC');
      });
    });
    lt.autoFilter = { from: 'A1', to: 'K' + Math.max(ln - 1, 2) };

    // ---------- Rastreio por produto ----------
    var rp = S.rp;
    COLS.forEach(function (c, i) { rp.getColumn(i + 1).width = c[2]; });
    cabecalho(rp, 1, 1, COLS.map(function (c) { return c[1]; })); rp.getRow(1).height = 44;
    ['diaFech', 'diaExp', 'turExp', 'exp', 'gapDest', 'regDest', 'pz', 'pzTempo'].forEach(function (k) { rp.getCell(LET[k] + '1').fill = fill(RED); });
    linhas.forEach(function (r, idx) {
      var nr = idx + 2, row = rp.getRow(nr);
      COLS.forEach(function (c, i) { var x = row.getCell(i + 1), v = c[3](r, nr, LET); x.value = v === '' || v === undefined ? null : v; x.font = { name: FONT, size: 10 }; if (c[4]) x.numFmt = c[4]; x.alignment = { vertical: 'middle' }; });
      // roxo = turno preenchido pela última movimentação no CGE
      if (r.atribuido) ['diaExp', 'turExp', 'movData', 'movFonte', 'movBipe'].forEach(function (k) { row.getCell(COLS.map(function (c) { return c[0]; }).indexOf(k) + 1).font = { name: FONT, size: 10, color: { argb: 'FF7C3AED' } }; });
      var alvo = inicio[r.ticket + '|' + r.remessa];
      if (alvo) { var cr = rp.getCell(LET.remessa + nr); cr.value = { text: r.remessa, hyperlink: "#'" + NOME.lt + "'!A" + alvo }; cr.font = { name: FONT, size: 10, underline: true, color: { argb: 'FF1D4ED8' } }; }
    });
    rp.autoFilter = { from: 'A1', to: col(COLS.length) + ult };
    var cfz = function (fg, bg) { return { font: { bold: true, color: { argb: fg } }, fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: bg } } }; };
    rp.addConditionalFormatting({ ref: LET.pz + '2:' + LET.pz + ult, rules: [
      { type: 'cellIs', operator: 'equal', formulae: ['"RESPEITOU"'], style: cfz('FF166534', 'FFD9F2E3') },
      { type: 'cellIs', operator: 'equal', formulae: ['"NÃO RESPEITOU"'], style: cfz('FFB91C1C', 'FFFDE2E2') },
      { type: 'cellIs', operator: 'equal', formulae: ['"NÃO DÁ PARA MEDIR"'], style: cfz('FF92400E', 'FFFEF3C7') }] });

    // ---------- causas por pacote e CGE x outras bases ----------
    if (S.ca && S.cx) comparaXlsx(S.cx, causasLinhas(S, linhas), opts);

    // ---------- as duas partes (mesmas seções da tela) ----------
    if (S.ct && S.fz) {
      var seg = R.separar(linhas);
      var linhaDe = function (r) { return linhas.indexOf(r) + 2; };
      parteContra(S.ct, seg, rg, opts, linhaDe);
      parteNos(S.fz, seg, rg, opts, linhaDe);
    }

    return { resumo: res };
  }

  return { criarPartes: criarPartes, criar: criar, preencher: preencher, NOME: NOME, COLS: COLS, LET: LET };
});
