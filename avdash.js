'use strict';
/* Dashboard de Avarias (tela): total, por turno, onde acontece (local do dano) e % de registros dentro das 6h do deslacre.
   Lógica pura + geração de HTML (sem acesso ao DOM), usada por avaria.js e pelos testes. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./expcore.js'), require('./avcore.js'));
  else root.AvDash = factory(root.ExpCore, root.AvCore);
})(typeof self !== 'undefined' ? self : this, function (X, A) {
  var TURNOS = ['Turno 1', 'Turno 2', 'Turno 3'];
  var TC = { 'Turno 1': '#2563eb', 'Turno 2': '#e8930c', 'Turno 3': '#7c4dff' };
  var curto = function (t) { return t.replace('Turno ', 'T'); };
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var n0 = function (v) { return Number(v || 0).toLocaleString('pt-BR'); };
  var n2 = function (v) { return Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  var pct = function (v) { return v == null ? '—' : (v * 100).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%'; };
  var hm = function (min) { if (min == null) return '—'; var a = Math.abs(Math.round(min)), h = Math.floor(a / 60), m = a % 60; return (min < 0 ? '-' : '') + h + 'h' + (m < 10 ? '0' : '') + m; };
  var brDT = function (s) { var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(String(s || '')); return m ? m[3] + '/' + m[2] + ' ' + m[4] + ':' + m[5] : ''; };
  var limpa = function (s) { return String(s || '').replace(/[一-鿿]+/g, '').trim(); };

  // turno por registro (declaração) ou por fechamento
  function turnoDe(r, modo) {
    if (modo === 'exp') { var t = r._rast && r._rast.turnoCGE; return t ? 'Turno ' + t.slice(1) : ''; } // turno responsável no CGE (expedição ou última movimentação)
    var d = X.parseTime(modo === 'fech' ? r.closingTime : r.declareTime);
    return d ? X.turnoOf(d) : '';
  }
  function novo() { return { n: 0, dentro: 0, fora: 0, sem: 0, valor: 0, T: { 'Turno 1': 0, 'Turno 2': 0, 'Turno 3': 0, '': 0 } }; }
  function soma(g, r, p, t) {
    g.n++; g.valor += Number(r.adjudicationAmount) || 0; g.T[t]++;
    if (p.sit === 'Dentro das 6h') g.dentro++; else if (p.sit === 'Fora das 6h') g.fora++; else g.sem++;
  }
  var pNoPrazo = function (g) { return g.dentro + g.fora ? g.dentro / (g.dentro + g.fora) : null; };

  function agrupar(lista, keyFn, modo, max) {
    var m = {};
    lista.forEach(function (x) { var k = keyFn(x.r) || '(sem informação)'; if (!m[k]) { m[k] = novo(); m[k].label = k; } soma(m[k], x.r, x.p, x.t); });
    var a = Object.keys(m).map(function (k) { return m[k]; }).sort(function (a, b) { return b.n - a.n || b.valor - a.valor; });
    if (max && a.length > max) { var o = novo(); o.label = 'Outros (' + (a.length - max) + ')'; a.slice(max).forEach(function (g) { o.n += g.n; o.dentro += g.dentro; o.fora += g.fora; o.sem += g.sem; o.valor += g.valor; Object.keys(g.T).forEach(function (t) { o.T[t] += g.T[t]; }); }); a = a.slice(0, max).concat([o]); }
    return a;
  }

  function resumir(tickets, modo) {
    modo = modo || 'decl';
    var lista = tickets.map(function (r) { return { r: r, p: A.prazoRegistro(r.declareTime, r._deslacre, r._erroDesl), t: turnoDe(r, modo) }; });
    var tot = novo(); lista.forEach(function (x) { soma(tot, x.r, x.p, x.t); });
    var mins = lista.map(function (x) { return x.p.min; }).filter(function (v) { return v != null; }).sort(function (a, b) { return a - b; });
    var media = mins.length ? mins.reduce(function (s, v) { return s + v; }, 0) / mins.length : null;
    var mediana = mins.length ? (mins.length % 2 ? mins[(mins.length - 1) / 2] : (mins[mins.length / 2 - 1] + mins[mins.length / 2]) / 2) : null;
    var porTurno = TURNOS.map(function (t) { var g = novo(); g.label = t; lista.filter(function (x) { return x.t === t; }).forEach(function (x) { soma(g, x.r, x.p, x.t); }); return g; });
    var semT = novo(); semT.label = 'Sem data'; lista.filter(function (x) { return !x.t; }).forEach(function (x) { soma(semT, x.r, x.p, x.t); });
    var atrasos = lista.filter(function (x) { return x.p.sit === 'Fora das 6h'; }).sort(function (a, b) { return b.p.min - a.p.min; }).slice(0, 10);
    return {
      modo: modo, tot: tot, media: media, mediana: mediana, porTurno: porTurno, semT: semT, atrasos: atrasos,
      locais: agrupar(lista, function (r) { return r.damageLocationFirstName; }, modo, 10),
      detalhes: agrupar(lista, function (r) { return r.damageLocationSecondName; }, modo, 10),
      tipos: agrupar(lista, function (r) { return limpa(r.secondTypeName); }, modo, 8)
    };
  }

  function barra(g) { // barra empilhada no prazo / fora / sem deslacre
    var t = g.n || 1, w = function (v) { return (v / t * 100).toFixed(2) + '%'; };
    return '<div class="dvbar" title="No prazo ' + g.dentro + ' · Fora ' + g.fora + ' · Sem deslacre ' + g.sem + '">' +
      (g.dentro ? '<i class="ok" style="width:' + w(g.dentro) + '"></i>' : '') + (g.fora ? '<i class="no" style="width:' + w(g.fora) + '"></i>' : '') + (g.sem ? '<i class="na" style="width:' + w(g.sem) + '"></i>' : '') + '</div>';
  }
  function corPct(p) { return p == null ? '' : p >= 0.9 ? 'ok' : p >= 0.7 ? 'warn' : 'no'; }

  function tabela(titulo, sub, linhas, tot, comTurno) {
    var mx = Math.max.apply(null, [1].concat(linhas.map(function (g) { return g.n; })));
    var cab = '<tr><th>' + esc(titulo) + '</th><th class="r">Total</th><th class="r">% do total</th>' +
      (comTurno ? '<th class="r">T1</th><th class="r">T2</th><th class="r">T3</th>' : '') +
      '<th class="r">No prazo</th><th class="r">Fora</th><th class="r">Sem deslacre</th><th class="r">% no prazo</th></tr>';
    var corpo = linhas.map(function (g) {
      var p = pNoPrazo(g);
      return '<tr><td class="lb">' + esc(g.label) + '</td><td class="r"><span class="vb"><i style="width:' + (g.n / mx * 100).toFixed(1) + '%"></i><b>' + n0(g.n) + '</b></span></td><td class="r">' + pct(tot.n ? g.n / tot.n : null) + '</td>' +
        (comTurno ? TURNOS.map(function (t) { return '<td class="r mu">' + n0(g.T[t]) + '</td>'; }).join('') : '') +
        '<td class="r tok">' + n0(g.dentro) + '</td><td class="r tno">' + n0(g.fora) + '</td><td class="r tna">' + n0(g.sem) + '</td><td class="r"><b class="pp ' + corPct(p) + '">' + pct(p) + '</b></td></tr>';
    }).join('');
    return '<section class="dvbx"><h3>' + esc(titulo) + (sub ? ' <small>' + esc(sub) + '</small>' : '') + '</h3><div class="dvscroll"><table class="dvt">' + cab + (corpo || '<tr><td colspan="10" class="mu">Sem dados.</td></tr>') + '</table></div></section>';
  }

  function html(res, info) {
    var t = res.tot, p = pNoPrazo(t), basePct = t.dentro + t.fora;
    var modoTxt = res.modo === 'fech' ? 'fechamento' : res.modo === 'exp' ? 'responsável no CGE' : 'registro (declaração)';
    var cards = [
      ['TOTAL DE AVARIAS', n0(t.n), 'R$ ' + n2(t.valor) + ' em arbitragem', 'dk'],
      ['PELA DECLARAÇÃO (SISTEMA): ATÉ 6h DO DESLACRE', pct(p), n0(t.dentro) + ' de ' + n0(basePct) + ' com deslacre', 'ok'],
      ['FORA DO PRAZO', n0(t.fora), basePct ? pct(t.fora / basePct) + ' das com deslacre' : '—', 'no'],
      ['SEM DESLACRE', n0(t.sem), 'sem viagem p/ o CGE ou erro · não entra no %', 'na'],
      ['TEMPO MÉDIO DESLACRE → REGISTRO', hm(res.media), 'mediana ' + hm(res.mediana), 'dk']
    ].map(function (c) { return '<div class="dvcd ' + c[3] + '"><small>' + c[0] + '</small><b>' + c[1] + '</b><em>' + c[2] + '</em></div>'; }).join('');

    var prazoBar = '<section class="dvbx"><h3>Registros no prazo de 6h <small>do deslacre da viagem até a declaração da avaria</small></h3>' + barra(t).replace('dvbar', 'dvbar big') +
      '<div class="dvlg"><span><i class="ok"></i>No prazo ' + n0(t.dentro) + (t.n ? ' (' + pct(t.dentro / t.n) + ' do total)' : '') + '</span><span><i class="no"></i>Fora ' + n0(t.fora) + (t.n ? ' (' + pct(t.fora / t.n) + ')' : '') + '</span><span><i class="na"></i>Sem deslacre ' + n0(t.sem) + (t.n ? ' (' + pct(t.sem / t.n) + ')' : '') + '</span></div></section>';

    // por turno: cartões grandes
    var turnos = res.porTurno.map(function (g) {
      var pp = pNoPrazo(g);
      return '<div class="dvtn" style="--c:' + TC[g.label] + '"><div class="h"><b>' + curto(g.label) + '</b><span>' + pct(t.n ? g.n / t.n : null) + ' do total</span></div><div class="q">' + n0(g.n) + '</div><div class="s">avarias · R$ ' + n2(g.valor) + '</div>' + barra(g) +
        '<div class="k"><span class="tok">' + n0(g.dentro) + ' no prazo</span><span class="tno">' + n0(g.fora) + ' fora</span><span class="tna">' + n0(g.sem) + ' s/ deslacre</span></div><div class="pp2 ' + corPct(pp) + '">' + pct(pp) + '<small> no prazo</small></div></div>';
    }).join('');
    var semT = res.semT.n ? '<p class="mu">' + n0(res.semT.n) + ' ticket(s) sem ' + (res.modo === 'exp' ? 'bipe no CGE' : 'data de ' + (res.modo === 'fech' ? 'fechamento' : 'declaração')) + ' ficam fora dos turnos.</p>' : '';

    var atr = res.atrasos.length ? '<section class="dvbx"><h3>Maiores atrasos <small>registros fora das 6h (top 10)</small></h3><div class="dvscroll"><table class="dvt"><tr><th>Ticket</th><th>Remessa</th><th>Turno</th><th>Local</th><th>Deslacre</th><th>Registro</th><th class="r">Tempo</th><th class="r">Atraso</th></tr>' +
      res.atrasos.map(function (x) { return '<tr><td>' + esc(x.r.workOrderNum) + '</td><td>' + esc(x.r.waybillNo) + '</td><td>' + (x.t ? curto(x.t) : '—') + '</td><td class="lb">' + esc(x.r.damageLocationFirstName || '—') + '</td><td>' + brDT(x.r._deslacre) + '</td><td>' + brDT(x.r.declareTime) + '</td><td class="r">' + hm(x.p.min) + '</td><td class="r tno"><b>+' + hm(x.p.min - A.PRAZO_H * 60) + '</b></td></tr>'; }).join('') + '</table></div></section>' : '';

    return '<div class="dvhead"><div><h2>Dashboard de avarias</h2><small>' + esc(info.periodo) + ' · turno pelo ' + modoTxt + ' · T1 06–14 · T2 14–22 · T3 22–06</small></div>' +
      '<div class="dvseg" role="group" aria-label="Turno por"><span>Turno por:</span><button data-modo="exp" class="' + (res.modo === 'exp' ? 'on' : '') + '">Responsável CGE</button><button data-modo="decl" class="' + (res.modo === 'decl' ? 'on' : '') + '">Registro</button><button data-modo="fech" class="' + (res.modo === 'fech' ? 'on' : '') + '">Fechamento</button></div></div>' +
      '<div class="dvcards">' + cards + '</div>' + prazoBar +
      '<h4 class="dvh4">Por turno</h4><div class="dvturnos">' + turnos + '</div>' + semT +
      '<h4 class="dvh4">Onde acontece</h4>' + tabela('Local do dano', 'principal · com a quantidade por turno', res.locais, t, true) +
      '<div class="dvduo">' + tabela('Local (detalhe)', 'top 10', res.detalhes, t, false) + tabela('Tipo da avaria', 'top 8', res.tipos, t, false) + '</div>' + atr;
  }
  return { resumir: resumir, html: html, turnoDe: turnoDe };
});
