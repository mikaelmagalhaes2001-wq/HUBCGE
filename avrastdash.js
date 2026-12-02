/* avrastdash.js — telas do rastreio (só geram HTML), segmentadas: 1) o que reclamaram contra nós; 2) o que o CGE fez;
 * e o detalhe ponto a ponto de cada produto. Cada número aparece em um lado só. */
// matriz usa a célula colorida abaixo
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./avrastreio.js'), require('./avcausas.js'));
  else root.AvRastDash = factory(root.AvRastreio, root.AvCausas);
})(typeof self !== 'undefined' ? self : this, function (R, K) {
  'use strict';
  var TC = { T1: '#2563eb', T2: '#e8930c', T3: '#7c4dff' }, TS = ['T1', 'T2', 'T3'];
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var n0 = function (v) { return Number(v || 0).toLocaleString('pt-BR'); };
  var n2 = function (v) { return Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  var pct = function (a, b) { return b ? (a / b * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%' : '—'; };
  var dm = function (s) { return /^\d{4}-\d{2}-\d{2}/.test(s || '') ? s.slice(8, 10) + '/' + s.slice(5, 7) : s || '—'; };
  var dh = function (s) { return /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(s || '') ? s.slice(8, 10) + '/' + s.slice(5, 7) + ' ' + s.slice(11, 16) : '—'; };
  var hh = function (h) { if (h == null) return '—'; var m = Math.round(Math.abs(h) * 60); return (h < 0 ? '−' : '') + Math.floor(m / 60) + 'h' + (m % 60 < 10 ? '0' : '') + (m % 60); };
  var tempoTxt = function (h, tipo) { return h == null ? '—' : (tipo === 'no máximo' ? 'no máx. ' : tipo === 'no mínimo' ? 'no mín. ' : '') + hh(h); };
  var grande = function (x) { return '<span class="rtempo">' + tempoTxt(x.tempo, x.tipo) + '</span>'; };
  var veredito = function (p) { return '<i class="rpz rvd ' + (p === R.PZ.ok ? 'ok' : p === R.PZ.no ? 'no' : 'na') + '">' + (p === R.PZ.ok ? 'RESPEITOU' : p === R.PZ.no ? 'NÃO RESPEITOU' : 'SEM PROVA') + '</i>'; };
  var tag = function (t) { return t ? '<i class="rtag" style="background:' + TC[t] + '">' + t + '</i>' : '—'; };
  var cel = function (v, mx, cor) { return '<td class="r" style="background:' + (v ? 'rgba(' + cor + ',' + (0.10 + 0.55 * v / (mx || 1)).toFixed(2) + ')' : 'transparent') + '">' + (v ? '<b>' + n0(v) + '</b>' : '<span class="mu">0</span>') + '</td>'; };

  var selo = function (p) { return '<i class="rpz ' + (p === R.PZ.ok ? 'ok' : p === R.PZ.no ? 'no' : 'na') + '">' + (p === R.PZ.ok ? 'até 6h' : p === R.PZ.no ? 'passou de 6h' : 'sem medição') + '</i>'; };
  var tabela = function (cabs, linhasHtml, classe) { return '<div class="dvscroll' + (classe ? ' ' + classe : '') + '"><table class="dvt rmx"><tr>' + cabs.map(function (c, i) { return '<th' + (i ? ' class="r"' : '') + '>' + c + '</th>'; }).join('') + '</tr>' + linhasHtml + '</table></div>'; };
  var tr = function (cols, classe) { return '<tr' + (classe ? ' class="' + classe + '"' : '') + '>' + cols.map(function (c, i) { return '<td class="' + (i ? 'r' : 'lb') + '">' + c + '</td>'; }).join('') + '</tr>'; };
  var caixa = function (titulo, sub, corpo, classe) { return '<section class="dvbx' + (classe ? ' ' + classe : '') + '"><h3>' + titulo + (sub ? ' <small>' + sub + '</small>' : '') + '</h3>' + corpo + '</section>'; };
  var cartoes = function (lista) { return '<div class="dvcards">' + lista.map(function (c) { return '<div class="dvcd ' + c[3] + '"><small>' + c[0] + '</small><b>' + c[1] + '</b><em>' + c[2] + '</em></div>'; }).join('') + '</div>'; };

  var barras = function (faixas) { var m = Math.max.apply(null, [1].concat(faixas.map(function (x) { return x.n; }))); return faixas.map(function (x) { return '<div class="rfx"><span>' + x.nome + '</span><div><i style="width:' + (x.n / m * 100).toFixed(1) + '%"></i></div><b>' + n0(x.n) + '</b></div>'; }).join(''); };

  /** PARTE 1 · o que reclamaram contra nós (nada aqui é ação do CGE) */
  function contra(linhas, info) {
    if (!linhas.length) return '';
    var S = R.separar(linhas), C = S.contra, mx = C.ranking.length ? C.ranking[0].n : 1, o = C.outrasTotal;
    var fecha = caixa('As ' + n0(S.n) + ' reclamações: quem bipou a avaria primeiro', 'cada produto entra em uma linha só · as linhas somam o total (não somar com o ranking)', tabela(['Quem bipou a avaria primeiro', 'Produtos', '% do total', 'Onde estão os tempos'],
      S.conta.map(function (g) { return tr([g.nome, '<b>' + n0(g.n) + '</b>', pct(g.n, S.n), g.onde]); }).join('') + tr(['Total de reclamações', n0(S.n), pct(S.n, S.n), ''], 'rtot')), 'rfecha');
    var rk = caixa('🏴 Quem ABRIU a reclamação contra nós', 'as mesmas ' + n0(S.n) + ' reclamações, por base · ' + n0(C.ranking.length) + ' bases · abrir a reclamação não é o mesmo que bipar a avaria', tabela(['Base que reclamou', 'Posição', 'Papel de quem reclamou', 'Avarias', '% do total', '% acumulado', 'Valor (R$)'],
      C.ranking.map(function (g) { return tr([esc(g.base), g.pos + 'º', esc(g.papel), '<span class="vb rvb"><i style="width:' + (g.n / mx * 100).toFixed(1) + '%"></i><b>' + n0(g.n) + '</b></span>', pct(g.n, S.n), pct(g.acum * S.n, S.n), n2(g.valor)], g.pos <= 3 ? 'rtop' : ''); }).join(''), 'rrol'), 'rrank');
    var topo = '<h3 class="rtit">Prazo de 6h das OUTRAS bases · do deslacre ao registro da avaria</h3>' + cartoes([['OUTRAS BASES QUE BIPARAM', n0(o.n), 'das ' + n0(S.n) + ' reclamações', 'dk'], ['RESPEITARAM AS 6h', n0(o.ok), pct(o.ok, o.n) + ' delas', 'ok'], ['NÃO RESPEITARAM', n0(o.no), pct(o.no, o.n) + ' delas', 'no'], ['SEM PROVA', n0(o.na), 'os horários não bastam', 'na'], ['MAIOR TEMPO', hh(C.tempos.teto), 'o caso mais demorado delas', 'dk']]);
    var of = caixa('O CGE enviou, a base recebeu e registrou a avaria: deslacre, registro e tempo', 'do mais demorado para o mais rápido · “no máx.” = o JMS não informa o deslacre dessa parada, e esse é o maior tempo possível', tabela(['Remessa', 'Base que recebeu e registrou', 'Deslacre na base', 'Registro da avaria', 'Tempo', 'Prazo de 6h', 'CGE enviou em', 'Recebimento (1º bipe)', 'Como foi comprovado', 'Passou antes por', 'Quem abriu a reclamação'],
      C.lista.map(function (x) { return tr([esc(x.remessa), esc(x.base), x.deslacre ? '<b>' + dh(x.deslacre) + '</b>' : '<span class="rcomo">' + R.janela(x) + '</span>', '<b>' + dh(x.registro) + '</b>', grande(x), veredito(x.prazo), dh(x.enviado), dh(x.recebimento), '<span class="rcomo">' + esc(x.como) + '</span>', esc(x.meio || '—'), esc(x.abriu)]); }).join(''), 'rrol') +
        (C.tambemDepois ? '<p class="mu">Em ' + n0(C.tambemDepois) + ' produtos que o CGE bipou primeiro, a base seguinte também bipou depois; o tempo dela está no detalhe do produto.</p>' : '')) +
      caixa('Resultado por base que bipou', 'prazo de 6h', tabela(['Base que bipou', 'Produtos', 'Respeitou 6h', 'Não respeitou', 'Sem prova', 'Maior tempo', 'Com deslacre no JMS'],
        C.outras.map(function (g) { return tr([esc(g.base), n0(g.n), n0(g.ok), n0(g.no), n0(g.na), hh(g.tempos.teto), n0(g.tempos.exatos)]); }).join('') + tr(['Total das outras bases', n0(o.n), n0(o.ok), n0(o.no), n0(o.na), hh(C.tempos.teto), n0(C.tempos.exatos)], 'rtot'), 'rrol'));
    var gr = function (titulo, rot, L) { return caixa(titulo, '', tabela([rot, 'Avarias', '% do total', 'Valor (R$)'], L.slice(0, 15).map(function (g) { return tr([esc(g.nome), n0(g.n), pct(g.n, S.n), n2(g.valor)]); }).join(''))); };
    return '<div class="dvhead"><div><h2>1 · O que reclamaram contra nós</h2><small>' + esc(info.periodo) + ' · ' + n0(S.n) + ' avarias fechadas · R$ ' + n2(S.valor) + ' · o que o CGE fez está na aba “O que o CGE fez”</small></div></div>' +
      topo + of + fecha + rk + '<div class="dvduo">' + gr('Onde dizem que o dano ocorreu', 'Local do dano', C.local) + gr('Tipo da avaria reclamada', 'Tipo', C.tipo) + '</div>';
  }

  /** PARTE 2 · o que o CGE fez (turnos, nossos bipes, nosso prazo, o que expedimos) */
  function nos(linhas, info) {
    if (!linhas.length) return '';
    var S = R.separar(linhas), N = S.nos, p = N.prazo, med = p.ok + p.no, g = N.gap;
    var cards = cartoes([['NÓS BIPAMOS PRIMEIRO', n0(p.n), 'fazem parte das ' + n0(S.n) + ' reclamações (não somam)', 'dk'], ['BIPAMOS EM ATÉ 6h', n0(p.ok), pct(p.ok, med) + ' dos ' + n0(med) + ' medidos', 'ok'], ['BIPAMOS DEPOIS DE 6h', n0(p.no), pct(p.no, med) + ' dos medidos', 'no'], ['SEM COMO MEDIR', n0(p.na), 'os horários não bastam', 'na'], ['BIPAMOS E EXPEDIMOS', n0(N.expedidos.length), 'saíram depois do nosso bipe de avaria', 'no']]);
    var porTurno = caixa('Nosso prazo de 6h por turno', 'turno em que o CGE fez o bipe de avaria · do deslacre no CGE até o bipe' + (g.n ? ' · mediana ' + hh(g.mediana) : ''), tabela(['Turno do nosso bipe', 'Bipes', 'Até 6h', 'Depois de 6h', 'Sem medição', '% em até 6h dos medidos', 'Tempo do meio (mediana)'],
      N.porTurno.map(function (t) { return tr([tag(t.turno), n0(t.n), n0(t.ok), '<b>' + n0(t.no) + '</b>', n0(t.na), pct(t.ok, t.ok + t.no), hh(t.tempos.mediana)]); }).join('') + tr(['Total', n0(p.n), n0(p.ok), n0(p.no), n0(p.na), pct(p.ok, med), hh(N.tempos.mediana)], 'rtot')));
    var cada = caixa('Tempo e resultado de cada produto que nós bipamos', 'do deslacre no CGE ao nosso bipe de avaria' + (N.tempos.naoFirmes ? ' · ' + n0(N.tempos.naoFirmes) + ' dependem da viagem do carregamento (ver “como foi comprovado”)' : ''), tabela(['Remessa', 'Turno do bipe', 'Deslacre no CGE', 'Nosso registro', 'Tempo', 'Prazo de 6h', 'Recebimento (1º bipe)', 'Como foi comprovado'],
      N.lista.map(function (x) { return tr([esc(x.remessa), tag(x.turno), x.deslacre ? '<b>' + dh(x.deslacre) + '</b>' : '<span class="rcomo">' + R.janela(x) + '</span>', '<b>' + dh(x.registro) + '</b>', grande(x), veredito(x.prazo), dh(x.recebimento), '<span class="rcomo">' + esc(x.como) + '</span>']); }).join(''), 'rrol'));
    var mx = Math.max.apply(null, [1].concat(N.matriz.reduce(function (a, x) { return a.concat([x.T1, x.T2, x.T3]); }, []))), tot = { T1: 0, T2: 0, T3: 0, n: 0, valor: 0 };
    N.matriz.forEach(function (x) { ['T1', 'T2', 'T3', 'n', 'valor'].forEach(function (k) { tot[k] += x[k]; }); });
    var mat = caixa('Turno responsável pelas ' + n0(S.n) + ' reclamações', 'todas, inclusive as que outra base bipou · pela expedição do CGE; sem o bipe, pela última movimentação no CGE', tabela([N.variosFechamentos ? 'Fechado em → dia no CGE' : 'Dia no CGE', 'T1', 'T2', 'T3', 'Produtos'],
      N.matriz.map(function (x) { return '<tr><td class="lb">' + (N.variosFechamentos ? dm(x.fech) + ' → ' : '') + dm(x.dia) + '</td>' + TS.map(function (t) { return cel(x[t], mx, '200,16,46'); }).join('') + '<td class="r"><b>' + n0(x.n) + '</b></td></tr>'; }).join('') + tr(['Total', n0(tot.T1), n0(tot.T2), n0(tot.T3), n0(tot.n)], 'rtot'), 'rrol'));
    var exp = caixa('Bipamos avaria e mesmo assim expedimos', n0(N.expedidos.length) + ' produtos · o bipe de carregamento veio depois do nosso bipe de avaria', tabela(['Remessa', 'Nosso bipe de avaria', 'Tipo bipado', 'Expedido em', 'Turno', 'Para'],
      N.expedidos.map(function (r) { return tr([esc(r.remessa), dh(r.regCGE), esc(r.regCGETipo), dh(r.saidaCGE), tag(r.turnoSaida), esc(r.proximaBase)]); }).join(''), 'rrol'));
    var tempo = caixa('Quanto demoramos para bipar', 'do deslacre no CGE ao nosso bipe de avaria · ' + n0(g.n) + ' produtos com os dois horários', barras(g.faixas));
    return '<div class="dvhead"><div><h2>2 · O que o CGE fez</h2><small>' + esc(info.periodo) + ' · nossos turnos, nossos bipes e nosso prazo nos produtos reclamados</small></div></div>' + cards + cada + porTurno + tempo + mat + exp +
      (N.declaracoes02h ? '<p class="ralerta">A hora da declaração não entra nessas contas: ' + n0(N.declaracoes02h) + ' de ' + n0(S.n) + ' foram lançadas pelo sistema por volta das 02h.</p>' : '');
  }

  // ----- CAUSAS DO ATRASO, pacote a pacote -----
  var SIT = { 'atrasado': ['no', 'ATRASADO'], 'no prazo': ['ok', 'NO PRAZO'], 'sem medição': ['na', 'SEM PROVA'], 'sem registro': ['na', 'SEM REGISTRO'] };
  var ORD = { 'atrasado': 0, 'sem medição': 1, 'no prazo': 2, 'sem registro': 3 };
  var CURTO = { veiculo: 'Veículo parado', doca: 'Começar a descarga', fila: 'Fila na descarga', interno: 'Processo interno', descarga: 'Descarga' };
  var durDesl = function (v, nota) { return v === null || v === undefined ? '<span class="rcomo">' + esc(nota || 'sem informação') + '</span>' : '<b class="cdur">' + K.dur(v) + '</b>'; };
  function etapasHtml(c) {
    var mx = Math.max.apply(null, [1].concat(c.etapas.map(function (e) { return e.min || 0; })));
    return c.etapas.map(function (e) {
      var p = e.chave === c.principal.chave && c.situacao === 'atrasado';
      return '<div class="cet' + (e.conta ? '' : ' fora') + (p ? ' princ' : '') + '"><span>' + CURTO[e.chave] + (e.conta ? '' : ' <small>fora das 6h</small>') + '</span><div><i style="width:' + ((e.min || 0) / mx * 100).toFixed(1) + '%"></i></div><b>' + (e.invertida ? 'horários invertidos' : K.dur(e.min)) + '</b></div>';
    }).join('');
  }
  function fatoresHtml(c) {
    return c.fatores.length ? '<ul class="cfat">' + c.fatores.map(function (f) { return '<li class="g' + K.GRUPOS.indexOf(f.grupo) + '"><i>' + f.grupo + '</i> ' + esc(f.texto) + '</li>'; }).join('') + '</ul>' : '<span class="mu">nada acima dos limites</span>';
  }
  function veiculoHtml(c) {
    var lin = function (rot, v) { return '<div class="cvl"><span>' + rot + '</span><b>' + v + '</b></div>'; };
    var ini = c.deslacre && c.inicio ? K.minutos(c.deslacre, c.inicio) : null;
    return '<div class="cvid">' + (c.viagem ? esc(c.viagem) : 'sem ID de viagem') + '</div>' + lin('Chegou', dh(c.chegada)) + lin('Deslacre', dh(c.deslacre)) + lin('Início da descarga', dh(c.inicio)) +
      '<div class="cvl dest"><span>Deslacre → início</span>' + durDesl(ini, c.notaInicio) + '</div>';
  }
  function causaHtml(r) {
    var c = r.causas, s = SIT[c.situacao];
    return '<i class="rpz ' + s[0] + '">' + s[1] + '</i>' + (c.totalMin !== null && c.totalMin >= 0 ? ' <b>' + K.dur(c.totalMin) + '</b>' : '') +
      '<p class="cpri">' + esc(c.resumo) + '</p>';
  }
  var chave = function (o) { return Object.keys(o).sort(function (a, b) { return o[b].n - o[a].n; }); };
  /** CGE x outras bases: por que elas bipam no prazo e o CGE não (a mesma régua nos dois lados) */
  function comparacao(linhas) {
    var P = K.comparar(linhas), A = P.cge, B = P.outras;
    if (!A.n && !B.n) return '';
    var pk = function (x) { return x === null ? '—' : Math.round(x * 100) + '%'; };
    var md = function (m) { return m.mediana === null ? '<span class="mu">—</span>' : '<b>' + K.dur(m.mediana) + '</b> <small>(' + n0(m.n) + ')</small>'; };
    var dif = function (d) { return d === null ? '—' : d > 0 ? '<b class="tno">CGE +' + K.dur(d) + '</b>' : d < 0 ? '<b class="tok">CGE ' + K.dur(d) + '</b>' : 'igual'; };
    var topo = '<div class="ccomp"><div class="lado nos"><small>REGISTRO DO CGE NO PRAZO</small><b>' + pk(A.pctOk) + '</b><em>' + n0(A.ok) + ' de ' + n0(A.medidos) + ' medidos · ' + n0(A.no) + ' atrasados · ' + n0(A.na) + ' sem prova</em></div><div class="lado"><small>REGISTRO DAS OUTRAS BASES NO PRAZO</small><b>' + pk(B.pctOk) + '</b><em>' + n0(B.ok) + ' de ' + n0(B.medidos) + ' medidos · ' + n0(B.no) + ' atrasados · ' + n0(B.na) + ' sem prova</em></div></div>' +
      '<ol class="cconc">' + P.conclusoes.map(function (c) { return '<li>' + esc(c) + '</li>'; }).join('') + '</ol>';
    var etapas = caixa('Etapa por etapa', 'tempo do meio (mediana) · entre parênteses, quantos pacotes têm o horário', tabela(['Etapa', 'CGE · todos', 'Outras · todos', 'Diferença', 'CGE · no prazo', 'CGE · atrasados', 'Outras · no prazo', 'Outras · atrasados'],
      P.medidas.map(function (m) { return tr([m.nome + (m.fora ? ' <small>(fora das 6h)</small>' : ''), md(m.cge.todos), md(m.outras.todos), dif(m.dif), md(m.cge.ok), md(m.cge.no), md(m.outras.ok), md(m.outras.no)], m.total ? 'rtot' : ''); }).join('') +
      tr(['Pacotes no veículo (mediana)', A.pacotesVeiculo ? n0(A.pacotesVeiculo) : '—', B.pacotesVeiculo ? n0(B.pacotesVeiculo) : '—', '', '', '', '', '']) +
      tr(['Parte do veículo já bipada antes do pacote (mediana)', A.fatiaAntes === null ? '—' : A.fatiaAntes + '%', B.fatiaAntes === null ? '—' : B.fatiaAntes + '%', '', '', '', '', ''])));
    var fats = caixa('O que aparece mais em um lado que no outro', 'em quantos pacotes apareceu, entre aqueles em que dá para medir', tabela(['Situação', 'CGE', '% do CGE', 'Outras bases', '% das outras'],
      P.fatores.map(function (g) { return tr(['<i class="cgr g' + K.GRUPOS.indexOf(g.grupo) + '">' + g.grupo + '</i> ' + esc(g.tipo), n0(g.cge) + ' <small>de ' + n0(g.deCge) + '</small>', '<b>' + pk(g.pctCge) + '</b>', n0(g.outras) + ' <small>de ' + n0(g.deOutras) + '</small>', '<b>' + pk(g.pctOutras) + '</b>']); }).join('')));
    var mxh = Math.max.apply(null, [1].concat(A.horas, B.horas));
    var colunas = function (g, cor) { return '<div class="choras" style="--c:' + cor + '">' + g.horas.map(function (v, h) { return '<div title="' + h + 'h: ' + v + '"><b>' + (v || '') + '</b><i style="height:' + (v / mxh * 100).toFixed(1) + '%"></i><span>' + h + '</span></div>'; }).join('') + '</div>'; };
    var horas = caixa('A que horas cada lado registra a avaria', 'quantidade de registros por hora do dia · ' + n0(A.emLote) + ' do CGE e ' + n0(B.emLote) + ' das outras foram feitos em lote', '<p class="chl">CGE (' + n0(A.n) + ' registros)</p>' + colunas(A, '#c8102e') + '<p class="chl">Outras bases (' + n0(B.n) + ' registros)</p>' + colunas(B, '#51708f'));
    var porRec = function (nome, g) { return caixa('Pelo turno em que ' + nome + ' bipou o pacote', 'em que turno ele foi registrado depois', tabela(['Recebido no', 'Pacotes', 'Registrado T1', 'Registrado T2', 'Registrado T3', 'Bipe → registro', 'No prazo', 'Atrasados'],
      TS.filter(function (t) { return g.porReceb[t]; }).map(function (t) { var x = g.porReceb[t]; return tr([tag(t), '<b>' + n0(x.n) + '</b>', n0(x.reg.T1), n0(x.reg.T2), n0(x.reg.T3), K.dur(x.mediana), n0(x.ok), n0(x.no)]); }).join(''))); };
    var mom = function (nome, g) { return caixa('Em que momento ' + nome + ' registra', 'a leitura que veio logo antes do registro da avaria', tabela(['Leitura anterior', 'Pacotes', '% ', 'No prazo', 'Atrasados'],
      chave(g.momentos).map(function (k) { var m = g.momentos[k]; return tr([esc(k), '<b>' + n0(m.n) + '</b>', pct(m.n, g.n), n0(m.ok), n0(m.no)]); }).join(''))); };
    var turnos = caixa('Prazo pelo turno do registro', 'T1 06–14 · T2 14–22 · T3 22–06', tabela(['Turno do registro', 'CGE · registros', 'CGE · no prazo', 'CGE · atrasados', 'Outras · registros', 'Outras · no prazo', 'Outras · atrasados'],
      TS.map(function (t) { var a = A.turnos[t] || { n: 0, ok: 0, no: 0 }, b = B.turnos[t] || { n: 0, ok: 0, no: 0 }; return tr([tag(t), n0(a.n), n0(a.ok), '<b>' + n0(a.no) + '</b>', n0(b.n), n0(b.ok), '<b>' + n0(b.no) + '</b>']); }).join('')));
    var bases = P.porBase.length ? caixa('Cada base que registrou, com a mesma régua', 'tempo do meio (mediana)', tabela(['Base', 'Registros', '% no prazo dos medidos', 'Deslacre → bipe do pacote', 'Bipe → registro', 'Deslacre → registro', 'Pacotes no veículo'],
      tr(['CGE (nós)', n0(A.n), pk(A.pctOk), md(A.medidas.ateBipe.todos), md(A.medidas.interno.todos), md(A.medidas.total.todos), A.pacotesVeiculo ? n0(A.pacotesVeiculo) : '—'], 'rtop') +
      P.porBase.map(function (g) { return tr([esc(g.base), n0(g.n), pk(g.pctOk), md(g.medidas.ateBipe.todos), md(g.medidas.interno.todos), md(g.medidas.total.todos), g.pacotesVeiculo ? n0(g.pacotesVeiculo) : '—']); }).join(''), 'rrol')) : '';
    return '<div class="ccomparar"><h3 class="rtit">Por que as outras bases bipam no prazo e o CGE não · a mesma régua nos dois lados</h3>' + topo + etapas + horas + porRec('o CGE', A) + porRec('a outra base', B) + fats + '<div class="dvduo">' + mom('o CGE', A) + mom('as outras bases', B) + '</div>' + turnos + bases +
      '<p class="mu cnota">Compara só os produtos que geraram reclamação contra o CGE neste período (não é o desempenho geral das bases). Cada pacote conta no lado de quem bipou a avaria primeiro.</p></div>';
  }

  var LIMC = 400;
  function causas(linhas, info, filtro) {
    var L = linhas.filter(function (r) { return r.causas; });
    if (!L.length) return '';
    var S = K.resumir(L), D = S.deslIni;
    var cards = cartoes([['REGISTROS ATRASADOS', n0(S.atrasados), 'passaram de 6h do deslacre', 'no'], ['NO PRAZO', n0(S.noPrazo), 'até 6h do deslacre', 'ok'], ['SEM PROVA', n0(S.semMedicao), 'falta horário no JMS', 'na'], ['SEM REGISTRO', n0(S.semRegistro), 'ninguém bipou avaria', 'dk'], ['DESLACRE → INÍCIO DA DESCARGA NO CGE', K.dur(D.mediana), 'mediana de ' + n0(D.n) + ' pacotes · maior ' + K.dur(D.maior), 'dk']]);
    var pri = caixa('Onde o tempo foi gasto nos ' + n0(S.atrasados) + ' atrasados', 'causa principal = a etapa que mais consumiu o tempo contado do deslacre · um pacote por linha, as linhas somam o total', S.atrasados ? tabela(['Causa principal', 'Pacotes', '% dos atrasados', 'Registro do CGE', 'Registro de outra base'],
      S.principais.map(function (g) { return tr([esc(g.nome), '<b>' + n0(g.n) + '</b>', pct(g.n, S.atrasados), n0(g.CGE), n0(g.Destino)]); }).join('') + tr(['Total', n0(S.atrasados), pct(S.atrasados, S.atrasados), n0(S.principais.reduce(function (a, g) { return a + g.CGE; }, 0)), n0(S.principais.reduce(function (a, g) { return a + g.Destino; }, 0))], 'rtot')) : '<p class="mu">Nenhum registro atrasado neste período.</p>');
    var fat = caixa('O que contribuiu', 'em quantos pacotes cada situação apareceu · um pacote pode ter várias, então as linhas NÃO somam o total', tabela(['Situação', 'Atrasados com registro do CGE', 'Atrasados com registro de outra base', 'Todos os pacotes'],
      S.fatores.map(function (g) { return tr(['<i class="cgr g' + K.GRUPOS.indexOf(g.grupo) + '">' + g.grupo + '</i> ' + esc(g.tipo), '<b>' + n0(g.atrasadosCGE) + '</b>', '<b>' + n0(g.atrasadosDestino) + '</b>', n0(g.n)]); }).join('')));
    var f = String(filtro || '').trim().toLowerCase();
    var sel = L.filter(function (r) { return !f || [r.remessa, r.ticket, r.causas.base, r.causas.viagem, r.causas.situacao, r.causas.resumo, K.textoFatores(r.causas)].join(' ').toLowerCase().indexOf(f) >= 0; })
      .sort(function (a, b) { return ORD[a.causas.situacao] - ORD[b.causas.situacao] || (b.causas.totalMin || 0) - (a.causas.totalMin || 0) || a.remessa.localeCompare(b.remessa); });
    var lista = '<section class="dvbx"><h3>Pacote a pacote <small>' + n0(sel.length) + ' pacotes' + (sel.length > LIMC ? ' (mostrando ' + LIMC + '; use o filtro ou a planilha)' : '') + ' · veículo = a viagem em que o pacote chegou à base que registrou (ou ao CGE, se ninguém registrou)</small></h3><div class="dvscroll"><table class="dvt cmx"><tr><th>Pacote</th><th>Veículo em que chegou</th><th>Onde o tempo passou</th><th>Resultado e causa principal</th><th>Tudo que contribuiu</th></tr>' +
      sel.slice(0, LIMC).map(function (r) {
        var c = r.causas;
        return '<tr><td><b class="crem">' + esc(r.remessa) + '</b><small>' + (c.trecho ? 'registrado por ' + esc(c.base) : 'sem registro de avaria') + '</small>' + (c.registro ? '<small>registro ' + dh(c.registro) + '</small>' : '') + '<small>bipe do pacote ' + dh(c.recebido) + '</small></td><td>' + veiculoHtml(c) + '</td><td>' + etapasHtml(c) + '</td><td>' + causaHtml(r) + '</td><td>' + fatoresHtml(c) + '</td></tr>';
      }).join('') + '</table></div></section>';
    var L2 = K.LIM;
    var regra = '<p class="mu cnota">O JMS não grava o motivo das demoras: aqui está onde o tempo passou, pelos horários da viagem e pelos bipes do pacote. Início da descarga = 1º bipe de descarga da viagem a partir do deslacre (o campo do JMS conta bipes soltos de antes). Entram na lista: saída ou chegada atrasada a partir de ' + L2.atrasoChegada + ' min · espera para deslacrar a partir de ' + K.dur(L2.esperaDeslacre) + ' · descarga que demorou ' + L2.doca + ' min para começar · pacote bipado ' + K.dur(L2.fila) + ' depois do início · ' + K.dur(L2.interno) + ' entre o bipe e o registro ou sem leitura.</p>';
    return '<div class="dvhead"><div><h2>3 · Causas do atraso do registro</h2><small>' + esc(info.periodo) + ' · ' + n0(S.n) + ' pacotes</small></div></div>' + comparacao(L) + '<h3 class="rtit">Causas em todos os pacotes (CGE e outras bases)</h3>' + cards + regra + pri + fat + lista;
  }

  function detalhe(r) {
    var item = function (rot, v, extra) { return '<div><small>' + rot + '</small><b>' + v + '</b>' + (extra ? '<em>' + extra + '</em>' : '') + '</div>'; };
    var passos = r.passos.map(function (p) { return '<tr class="' + (p.marco ? 'rmarco' : '') + (p.cge ? ' rcge' : '') + '"><td>' + dh(p.data) + '</td><td>' + esc(p.tipo) + '</td><td class="lb">' + esc(p.base) + '</td><td>' + esc(p.proxima || '') + '</td><td>' + esc(p.viagem || '') + '</td><td class="lb">' + esc(p.problema || '') + '</td><td><b>' + esc(p.marco || '') + '</b></td></tr>'; }).join('');
    return '<div class="rdet"><div class="rpassos">' +
      item('1 · Veio para o CGE', esc(r.vindaOrigem || '—'), dh(r.vindaExpedicao) + (r.vindaViagem ? ' · ' + esc(r.vindaViagem) : '')) +
      item('2 · Deslacre no CGE', dh(r.deslacreCGE), esc(r.notaDeslacreCGE || '')) +
      item('Início da descarga no CGE', dh(r.inicioDescCGE), r.inicioDescCGE ? K.dur(r.durDeslIniCGE) + ' após o deslacre · viagem ' + esc(r.viagemRecebCGE) : esc(r.notaInicioCGE || '')) +
      item('3 · Chegada no CGE', dh(r.chegadaCGE), tag(r.turnoChegada)) +
      item('4 · Avaria bipada no CGE', dh(r.regCGE), r.regCGE ? tag(r.turnoRegCGE) + ' ' + esc(r.regCGETipo) + ' · ' + hh(r.gapCGE) + ' após o deslacre' : 'sem bipe de avaria nosso') +
      item('5 · Turno responsável no CGE', r.atribuido ? '<span class="est">' + dh(r.refCGE) + '</span>' : dh(r.refCGE), tag(r.turnoCGE) + (r.atribuido ? ' última movimentação no CGE: ' + esc(r.refCGEBipe) : ' expedido para ' + esc(r.proximaBase) + (r.saidaViagem ? ' · ' + esc(r.saidaViagem) : ''))) +
      item('6 · Deslacre no destino', dh(r.deslacreDestino), esc((r.baseDestino || '') + (r.notaDeslacreDestino ? ' · ' + r.notaDeslacreDestino : '')) + (r.chegadaDestino ? ' · veículo chegou ' + dh(r.chegadaDestino) : '')) +
      item('7 · Avaria bipada no destino', dh(r.regDestino), r.regDestino ? tag(r.turnoRegDestino) + ' ' + esc(r.regDestinoTipo) + ' · ' + (r.gapDestino != null ? hh(r.gapDestino) + ' após o deslacre' : r.gapChegadaDestino != null ? hh(r.gapChegadaDestino) + ' após a chegada do veículo' : 'sem horário do destino') : '—') +
      item('8 · Declaração → fechamento', dh(r.declaracao) + ' → ' + dh(r.fechamento), 'registrou contra nós: ' + esc(r.reclamante) + ' · ' + esc(r.papelReclamante.toLowerCase()) + ' · bipe de avaria: ' + esc(r.quemBipou.toLowerCase()) + (r.baseBipou ? ' (primeiro: ' + esc(r.baseBipou) + ')' : '')) +
      item('Prazo de 6h', veredito(r.prazo) + ' ' + tempoTxt(r.prazoTempo, r.prazoTipo), esc(r.prazoObs)) +
      '</div>' + (r.causas ? '<div class="ccaixa"><div><small>Resultado e causa principal</small>' + causaHtml(r) + '</div><div><small>Onde o tempo passou</small>' + etapasHtml(r.causas) + '</div><div><small>Tudo que contribuiu</small>' + fatoresHtml(r.causas) + '</div></div>' : '') +
      (r.alertas ? '<p class="ralerta">⚠ ' + esc(r.alertas) + '</p>' : '') +
      '<div class="dvscroll"><table class="dvt"><tr><th>Data/hora</th><th>Bipe</th><th>Base</th><th>Próxima/anterior</th><th>Viagem</th><th>Problema</th><th>Marco</th></tr>' + passos + '</table></div></div>';
  }
  var LIM = 400;
  function produtos(linhas, filtro) {
    var f = String(filtro || '').trim().toLowerCase();
    var L = linhas.filter(function (r) { return !f || [r.ticket, r.remessa, r.reclamante, r.caso, r.baseDestino, r.proximaBase, r.saidaViagem, r.turnoCGE, r.tipo, dm(r.refCGE), dm(r.fechamento), r.papelReclamante, r.quemBipou, r.baseBipou, r.alertas, r.prazo].join(' ').toLowerCase().indexOf(f) >= 0; })
      .sort(function (a, b) { return String(a.refCGE).localeCompare(String(b.refCGE)); });
    return '<p class="mu">' + n0(L.length) + ' produtos' + (L.length > LIM ? ' (mostrando ' + LIM + '; use o filtro ou a planilha)' : '') + ' · clique em um produto para ver o caminho ponto a ponto. Linhas destacadas = marcos; fundo claro = bipes no CGE.</p>' +
      L.slice(0, LIM).map(function (r, i) {
        return '<details class="rprod" data-i="' + i + '"><summary><b>' + esc(r.remessa) + '</b><span>' + esc(r.reclamante) + '</span><span>responsável ' + (r.atribuido ? '<span class="est" title="pela última movimentação no CGE">' + dh(r.refCGE) + '</span>' : dh(r.refCGE)) + ' ' + tag(r.turnoCGE) + '</span><span>fechado ' + dm(r.fechamento) + '</span><span class="rcaso">' + veredito(r.prazo) + ' <b>' + tempoTxt(r.prazoTempo, r.prazoTipo) + '</b> ' + esc(r.caso) + '</span><span class="r">R$ ' + n2(r.valor) + '</span></summary>' + detalhe(r) + '</details>';
      }).join('');
  }
  return { contra: contra, nos: nos, produtos: produtos, causas: causas, comparacao: comparacao };
});
