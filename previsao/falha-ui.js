/* falha-ui.js — tela completa de Falha operacional / Check-in (período, gráficos, ofensores, planilha). Compartilhada pelo painel e pela página falha.html.
   FALHA_UI.mount(el, { fetchDia:(dia, back)=>Promise<items[]>, now:()=>ms, base:{...}, preload:{dia, items}|null, demo:boolean }) */
(function (root) {
  'use strict';
  var F = root.FALHA_OP, R0 = root.FALHA_REL, dd = R0.dd, SUSP = R0.SUSP, CONF = R0.CONF, SEVN = R0.SEVN;
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var CSS = '.fu{--fr:#b91c1c;font-size:13px}.fu .fbar{display:flex;flex-wrap:wrap;gap:10px;align-items:end;margin-bottom:10px}.fu label{display:block;font-size:11px;color:#66737f;margin-bottom:3px}.fu input,.fu select{height:32px;border:1px solid #d9dfe6;border-radius:6px;padding:0 8px;background:#fff;font:inherit}.fu button{height:32px;border:1px solid #d9dfe6;border-radius:6px;background:#fff;padding:0 12px;cursor:pointer;font:inherit}.fu button.pri{background:#b91c1c;color:#fff;border-color:#b91c1c;font-weight:700}.fu button:disabled{opacity:.5;cursor:default}.fu .q{display:flex;gap:4px}.fu .st{color:#66737f;margin:4px 0 8px;min-height:18px}.fu .st.e{color:#b00020}.fu .pg{height:4px;background:#b91c1c;width:0;transition:width .2s;margin-bottom:6px}' +
    '.fu .kp{display:flex;gap:10px;flex-wrap:wrap;margin:8px 0 12px}.fu .kp div{background:#fff;border:1px solid #e1e6ec;border-left:4px solid var(--c,#888);border-radius:8px;padding:8px 14px;min-width:130px}.fu .kp b{display:block;font-size:22px}.fu .kp span{font-size:11px;color:#66737f}' +
    '.fu .tabs{display:flex;gap:2px;border-bottom:2px solid #e1e6ec;margin:6px 0 12px}.fu .tabs button{border:0;border-radius:6px 6px 0 0;background:none;height:34px}.fu .tabs button.on{background:#b91c1c;color:#fff;font-weight:700}' +
    '.fu .ins{background:#fff7ed;border:1px solid #fed7aa;border-radius:8px;padding:10px 14px;margin-bottom:12px}.fu .ins li{margin:4px 0}.fu .gr{display:grid;grid-template-columns:repeat(auto-fit,minmax(380px,1fr));gap:12px}.fu .bx{background:#fff;border:1px solid #e1e6ec;border-radius:8px;padding:10px 12px}.fu .bx h4{margin:0 0 8px;font-size:13px}' +
    '.fu table{width:100%;border-collapse:collapse;background:#fff;font-size:12.5px}.fu th{background:#f3f5f7;text-align:left;padding:6px 8px;border-bottom:1px solid #e1e6ec;white-space:nowrap;position:sticky;top:0}.fu td{padding:6px 8px;border-bottom:1px solid #eef1f4;vertical-align:top}.fu .tw{max-height:60vh;overflow:auto;border:1px solid #e1e6ec;border-radius:8px}.fu .pl{display:inline-block;padding:1px 8px;border-radius:999px;font-size:11px;font-weight:700;color:#fff}.fu .hm td{padding:2px;text-align:center;font-size:10px;min-width:22px;border:1px solid #fff}.fu .mut{color:#8b97a3}';
  var COR = { critica: '#b91c1c', alta: '#d97706', media: '#a16207', Confirmado: '#b91c1c', 'Provável': '#d97706', Observar: '#ca8a04', OK: '#16a34a' };
  function barras(itens, cor, w) { w = w || 100; var mx = Math.max.apply(null, [1].concat(itens.map(function (i) { return i.n; }))); if (!itens.length) return '<div class="mut">Sem ocorrências.</div>'; return itens.map(function (i) { return '<div style="display:flex;align-items:center;gap:8px;margin:3px 0"><div style="width:' + (i.lw || 170) + 'px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="' + esc(i.label) + '">' + esc(i.label) + '</div><div style="flex:1;background:#f1f3f5;border-radius:3px"><div style="width:' + (i.n / mx * w) + '%;background:' + (i.cor || cor) + ';height:14px;border-radius:3px;min-width:' + (i.n ? 2 : 0) + 'px"></div></div><b style="width:34px;text-align:right">' + i.n + '</b></div>'; }).join(''); }
  function colunas(itens, cor) { if (!itens.length) return '<div class="mut">Sem dados.</div>'; var mx = Math.max.apply(null, [1].concat(itens.map(function (i) { return i.n; }))), W = 560, H = 150, bw = Math.min(40, (W - 20) / itens.length - 4); var s = '<svg viewBox="0 0 ' + W + ' ' + (H + 24) + '" style="width:100%;height:auto">'; itens.forEach(function (i, k) { var x = 10 + k * ((W - 20) / itens.length) + 2, h = i.n / mx * H; s += '<rect x="' + x + '" y="' + (H - h + 4) + '" width="' + bw + '" height="' + h + '" fill="' + (i.cor || cor) + '" rx="2"><title>' + esc(i.label) + ': ' + i.n + '</title></rect>' + (i.n ? '<text x="' + (x + bw / 2) + '" y="' + (H - h) + '" text-anchor="middle" font-size="10">' + i.n + '</text>' : '') + '<text x="' + (x + bw / 2) + '" y="' + (H + 18) + '" text-anchor="middle" font-size="9" fill="#66737f">' + esc(i.label) + '</text>'; }); return s + '</svg>'; }
  function pizza(itens) { var t = itens.reduce(function (a, i) { return a + i.n; }, 0); if (!t) return '<div class="mut">Sem dados.</div>'; var a0 = 0, s = '<svg viewBox="-60 -60 120 120" style="width:130px;height:130px;flex:none">'; itens.forEach(function (i) { if (!i.n) return; var a1 = a0 + i.n / t * 6.2831853, x0 = 50 * Math.sin(a0), y0 = -50 * Math.cos(a0), x1 = 50 * Math.sin(a1), y1 = -50 * Math.cos(a1); s += i.n === t ? '<circle r="50" fill="' + i.cor + '"/>' : '<path d="M0 0 L' + x0 + ' ' + y0 + ' A50 50 0 ' + (a1 - a0 > 3.14159 ? 1 : 0) + ' 1 ' + x1 + ' ' + y1 + 'Z" fill="' + i.cor + '"><title>' + esc(i.label) + ': ' + i.n + '</title></path>'; a0 = a1; }); s += '</svg>'; return '<div style="display:flex;gap:14px;align-items:center">' + s + '<div>' + itens.map(function (i) { return '<div><span style="display:inline-block;width:10px;height:10px;background:' + i.cor + ';border-radius:2px"></span> ' + esc(i.label) + ': <b>' + i.n + '</b> (' + Math.round(i.n / t * 100) + '%)</div>'; }).join('') + '</div></div>'; }
  function heat(A, chave) { var mx = 1; A.dias.forEach(function (d) { A.heat[d][chave].forEach(function (v) { if (v > mx) mx = v; }); }); var rgb = chave === 's' ? '239,68,68' : '59,130,246'; var h = '<div style="overflow:auto"><table class="hm"><tr><td></td>' + Array.from({ length: 24 }, function (_, i) { return '<td class="mut">' + i + '</td>'; }).join('') + '</tr>'; A.dias.forEach(function (d) { h += '<tr><td class="mut" style="text-align:right;padding-right:6px">' + dd(d).slice(0, 5) + '</td>' + A.heat[d][chave].map(function (v) { return '<td style="background:rgba(' + rgb + ',' + (v ? .15 + .85 * v / mx : 0) + ');color:' + (v / mx > .6 ? '#fff' : '#333') + '">' + (v || '') + '</td>'; }).join('') + '</tr>'; }); return h + '</table></div>'; }
  function tab(cols, rows, vazio) { if (!rows.length) return '<div class="mut" style="padding:10px">' + (vazio || 'Nada a mostrar.') + '</div>'; return '<div class="tw"><table><thead><tr>' + cols.map(function (c) { return '<th>' + c + '</th>'; }).join('') + '</tr></thead><tbody>' + rows.map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + c + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>'; }
  var pl = function (t, c) { return '<span class="pl" style="background:' + c + '">' + esc(t) + '</span>'; };
  var hhmm = function (ms) { return ms == null ? '' : F.hm(ms); };

  function mount(el, o) {
    if (!document.getElementById('fu-css')) { var st = document.createElement('style'); st.id = 'fu-css'; st.textContent = CSS; document.head.appendChild(st); }
    var S = { R: null, tab: 'geral', busy: false }, BR = -3 * 3600e3, base = o.base || {};
    var wallMs = function () { return o.nowWall ? o.nowWall() : Date.now() + BR; }, wall = function () { return new Date(wallMs()); }, ds = function (d) { return d.toISOString().slice(0, 10); };
    var hoje = ds(wall()), ontem = ds(new Date(wall().getTime() - 86400e3));
    el.innerHTML = '<div class="fu"><div class="fbar"><div><label>De</label><input type="date" class="fde"></div><div><label>Até</label><input type="date" class="fate"></div><div class="q"><button data-q="0">Hoje</button><button data-q="1">Ontem</button><button data-q="7">7 dias</button><button data-q="14">14 dias</button></div><div><label>Saídas até (dias antes)</label><select class="fback"><option>2</option><option selected>4</option><option>6</option></select></div><button class="pri fgo">Analisar período</button><button class="fxls" disabled>Exportar planilha do módulo</button></div><div class="pg"></div><div class="st"></div><div class="fres"></div></div>';
    var $ = function (c) { return el.querySelector(c); };
    $('.fde').value = $('.fate').value = hoje;
    var msg = function (m, e) { $('.st').textContent = m; $('.st').className = 'st' + (e ? ' e' : ''); }, prog = function (p) { $('.pg').style.width = Math.round(p * 100) + '%'; };
    el.querySelectorAll('[data-q]').forEach(function (b) { b.onclick = function () { var n = Number(b.dataset.q); $('.fate').value = n === 1 ? ontem : hoje; $('.fde').value = n === 1 ? ontem : ds(new Date(wall().getTime() - n * 86400e3)); if (n === 7 || n === 14) $('.fate').value = hoje; if (n === 14) $('.fde').value = ds(new Date(wall().getTime() - 13 * 86400e3)); if (n === 7) $('.fde').value = ds(new Date(wall().getTime() - 6 * 86400e3)); }; });
    $('.fgo').onclick = analisar; $('.fxls').onclick = exportar;
    el.addEventListener('click', function (e) { var t = e.target.closest('[data-ft]'); if (t) { S.tab = t.dataset.ft; render(); } });

    async function analisar() {
      var de = $('.fde').value, ate = $('.fate').value, back = Number($('.fback').value);
      if (!de || !ate || de > ate) return msg('Período inválido.', true);
      var dias = []; for (var d = new Date(de + 'T00:00:00Z'); ds(d) <= ate; d = new Date(d.getTime() + 86400e3)) dias.push(ds(d));
      if (dias.length > 14) return msg('Use no máximo 14 dias por vez.', true);
      S.busy = true; $('.fgo').disabled = true; $('.fxls').disabled = true;
      try {
        var blocos = [];
        for (var i = 0; i < dias.length; i++) {
          msg('Dia ' + dd(dias[i]) + ' (' + (i + 1) + '/' + dias.length + '): lendo viagens e eventos no JMS…'); prog(i / dias.length);
          var items = (o.preload && o.preload.dia === dias[i] && o.preload.items && o.preload.items.length && back === (o.preload.back || back)) ? o.preload.items : await o.fetchDia(dias[i], back);
          blocos.push({ dia: dias[i], items: items });
        }
        prog(1); S.R = R0.analisar(blocos, wallMs(), base, de, ate);
        var T = S.R.agg.totais; msg('Pronto: ' + T.viagens + ' viagens, ' + T.checkins + ' check-ins, ' + T.falhas + ' falhas (' + dd(de) + ' a ' + dd(ate) + ').'); $('.fxls').disabled = false; render();
      } catch (e) { msg(e.message || String(e), true); }
      S.busy = false; $('.fgo').disabled = false;
    }
    async function exportar() {
      if (!S.R) return; $('.fxls').disabled = true; msg('Montando a planilha (gráficos, ofensores, dia a dia)…');
      try {
        var u8 = await R0.xlsx(S.R), nome = 'Falha_operacional_CGE_' + S.R.de + (S.R.de === S.R.ate ? '' : '_a_' + S.R.ate) + '.xlsx';
        var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([u8], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); a.download = nome; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000); msg('Planilha baixada: ' + nome);
      } catch (e) { msg('Erro ao montar a planilha: ' + (e.message || e), true); }
      $('.fxls').disabled = false;
    }
    function render() {
      var R = S.R, A = R.agg, T = A.totais, h = '';
      var k = [['Viagens', T.viagens, '#64748b'], ['Com falha', T.viagensComFalha, '#b91c1c'], ['Falhas', T.falhas, '#b91c1c'], ['Críticas', T.critica, '#b91c1c'], ['Altas', T.alta, '#d97706'], ['Check-ins', T.checkins, '#2563eb'], ['Suspeitos', T.suspeitos, '#d97706'], ['Confirmados', T.confirmados, '#b91c1c']];
      h += '<div class="kp">' + k.map(function (x) { return '<div style="--c:' + x[2] + '"><b>' + x[1] + '</b><span>' + x[0] + '</span></div>'; }).join('') + '</div>';
      h += '<div class="tabs">' + [['geral', 'Visão geral'], ['checkin', 'Check-in'], ['ofensores', 'Ofensores'], ['falhas', 'Falhas']].map(function (t) { return '<button data-ft="' + t[0] + '" class="' + (S.tab === t[0] ? 'on' : '') + '">' + t[1] + '</button>'; }).join('') + '</div>';
      h += S.tab === 'geral' ? geral(R, A, T) : S.tab === 'checkin' ? checkin(R) : S.tab === 'ofensores' ? ofensores(A) : falhas(R);
      $('.fres').innerHTML = h;
      var f = $('.fres'); f.querySelectorAll('[data-flt]').forEach(function (i) { i.oninput = i.onchange = function () { S.flt = S.flt || {}; S.flt[i.dataset.flt] = i.value; var cur = i.dataset.flt, pos = i.selectionStart; render(); if (cur === 'q') { var n = el.querySelector('[data-flt=q]'); n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) { } } }; });
    }
    function geral(R, A, T) {
      var h = '<div class="ins"><b>Leitura automática</b><ul style="margin:6px 0 0 18px;padding:0">' + A.insights.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul></div><div class="gr">';
      h += '<div class="bx"><h4>Falhas por dia</h4>' + colunas(A.porDia.map(function (d) { return { label: dd(d.dia).slice(0, 5), n: d.falhas }; }), '#b91c1c') + '</div>';
      h += '<div class="bx"><h4>Check-ins suspeitos por dia</h4>' + colunas(A.porDia.map(function (d) { return { label: dd(d.dia).slice(0, 5), n: d.suspeitos }; }), '#d97706') + '</div>';
      h += '<div class="bx"><h4>Falhas por gravidade</h4>' + pizza([{ label: 'Crítica', n: T.critica, cor: COR.critica }, { label: 'Alta', n: T.alta, cor: COR.alta }, { label: 'Média', n: T.media, cor: COR.media }]) + '</div>';
      h += '<div class="bx"><h4>Check-ins por classe</h4>' + pizza(A.classes.map(function (c) { return { label: c.nome, n: c.n, cor: COR[c.nome] || '#888' }; })) + '</div>';
      h += '<div class="bx"><h4>Falhas por tipo</h4>' + barras(A.porRegra.slice(0, 10).map(function (x) { return { label: x.nome, n: x.n, cor: COR[x.sev], lw: 230 }; }), '#b91c1c') + '</div>';
      h += '<div class="bx"><h4>Check-ins suspeitos por hora da chegada</h4>' + colunas(A.horas.map(function (x) { return { label: String(x.h), n: x.susp }; }), '#d97706') + '</div>';
      h += '<div class="bx"><h4>Mapa dia × hora — suspeitos</h4>' + heat(A, 's') + '</div>';
      h += '<div class="bx"><h4>Mapa dia × hora — todos os check-ins</h4>' + heat(A, 'n') + '</div></div>';
      return h;
    }
    function checkin(R) {
      var f = S.flt || {}, cl = f.cl || 'susp', q = (f.q || '').toLowerCase();
      var l = R.checkins.filter(function (c) { return (cl === 'todos' || (cl === 'susp' ? c.score >= SUSP : c.classe === cl)) && (!q || (c.id + c.placa + c.motorista + c.quem + c.origem).toLowerCase().indexOf(q) >= 0); });
      var h = '<div class="fbar"><div><label>Mostrar</label><select data-flt="cl"><option value="susp">Suspeitos (≥ 30)</option><option value="Confirmado">Confirmados</option><option value="Provável">Prováveis</option><option value="Observar">Observar</option><option value="todos">Todos</option></select></div><div><label>Buscar</label><input data-flt="q" value="' + esc(f.q || '') + '" placeholder="viagem, placa, nome, base"></div><span class="mut">' + l.length + ' check-in(s)</span></div>';
      h += tab(['Nota', 'Classe', 'Dia', 'Viagem', 'Base', 'Placa', 'Quem registrou', 'Canal', 'Saída', 'Chegada', 'km/h', '% plano', 'Motivos'], l.slice(0, 400).map(function (c) { return ['<b>' + c.score + '</b>', pl(c.classe, COR[c.classe] || '#888'), dd(c.dia).slice(0, 5), esc(c.id), esc(c.origem), esc(c.placa), esc(c.quem || '') + (c.cel ? '<br><span class="mut">' + esc(c.cel) + '</span>' : ''), esc(c.canal), hhmm(c.saida), hhmm(c.chegada), c.vel == null || c.vel > 400 ? '' : c.vel, c.pctPlano == null ? '' : c.pctPlano + '%', esc(c.motivos.join('; '))]; }), 'Nenhum check-in nesse filtro.');
      setTimeout(function () { var s = el.querySelector('[data-flt=cl]'); if (s) s.value = cl; }, 0); return h;
    }
    function ofensores(A) {
      var h = '<div class="gr"><div class="bx"><h4>Operadores de check-in com mais suspeitos</h4>' + barras(A.operadores.filter(function (x) { return x.suspeitos; }).slice(0, 10).map(function (x) { return { label: x.nome, n: x.suspeitos }; }), '#d97706') + '</div><div class="bx"><h4>Bases com mais falhas graves (críticas + altas)</h4>' + barras(A.bases.filter(function (x) { return x.criticas + x.altas; }).slice(0, 10).map(function (x) { return { label: x.nome, n: x.criticas + x.altas }; }), '#b91c1c') + '</div><div class="bx"><h4>Transportadoras com mais falhas graves</h4>' + barras(A.transps.filter(function (x) { return x.criticas + x.altas; }).slice(0, 10).map(function (x) { return { label: x.nome, n: x.criticas + x.altas, lw: 220 }; }), '#b91c1c') + '</div><div class="bx"><h4>Motoristas (cadastro) com mais falhas graves</h4>' + barras(A.motoristas.filter(function (x) { return x.criticas + x.altas; }).slice(0, 10).map(function (x) { return { label: x.nome, n: x.criticas + x.altas }; }), '#b91c1c') + '</div></div>';
      h += '<h4>Operadores de check-in</h4>' + tab(['Operador', 'Check-ins', 'Suspeitos', 'Confirmados', '% susp.', 'Nota média', 'Celulares', 'Celular da saída', 'Origens', 'Leitura'], A.operadores.map(function (o) { return [esc(o.nome), o.checkins, o.suspeitos, o.confirmados, Math.round(o.pct * 100) + '%', Math.round(o.scoreMed || 0), o.celulares, o.mesmoCel, o.origens, esc(o.veredito)]; }));
      h += '<h4>Bases (origem)</h4>' + tab(['Base', 'Viagens', 'Check-ins', 'Suspeitos', 'Falhas', 'Críticas', 'Altas', 'Viagens c/ falha', 'Principais falhas'], A.bases.map(function (b) { return [esc(b.nome), b.viagens, b.checkins, b.suspeitos, b.falhas, b.criticas, b.altas, b.viagensComFalha, esc(b.top)]; }));
      h += '<h4>Transportadoras</h4>' + tab(['Transportadora', 'Viagens', 'Check-ins', 'Suspeitos', 'Falhas', 'Críticas', 'Altas', 'Viagens c/ falha', 'Principais falhas'], A.transps.map(function (b) { return [esc(b.nome), b.viagens, b.checkins, b.suspeitos, b.falhas, b.criticas, b.altas, b.viagensComFalha, esc(b.top)]; }));
      h += '<h4>Motoristas (cadastro da viagem)</h4>' + tab(['Motorista', 'Viagens', 'Falhas', 'Críticas', 'Altas', 'Check-ins suspeitos', 'Transportadora'], A.motoristas.slice(0, 60).map(function (m) { return [esc(m.nome), m.viagens, m.falhas, m.criticas, m.altas, m.suspeitos, esc(m.transp)]; }));
      return h;
    }
    function falhas(R) {
      var f = S.flt || {}, q = (f.q || '').toLowerCase(), dias = ['', ].concat(R.agg.dias), grp = [''].concat(Array.from(new Set(R.falhas.map(function (x) { return x.grupo; }))));
      var l = R.falhas.filter(function (x) { return (!f.dia || x.dia === f.dia) && (!f.sev || x.sev === f.sev) && (!f.grp || x.grupo === f.grp) && (!q || (x.id + x.it.name + x.it.plate + x.nome + x.detalhe + x.quem).toLowerCase().indexOf(q) >= 0); });
      var opt = function (arr, cur, fn) { return arr.map(function (v) { return '<option value="' + esc(v) + '"' + (v === (cur || '') ? ' selected' : '') + '>' + esc(fn ? fn(v) : (v || 'Todos')) + '</option>'; }).join(''); };
      var h = '<div class="fbar"><div><label>Dia</label><select data-flt="dia">' + opt(dias, f.dia, function (v) { return v ? dd(v) : 'Todos os dias'; }) + '</select></div><div><label>Gravidade</label><select data-flt="sev">' + opt(['', 'critica', 'alta', 'media'], f.sev, function (v) { return v ? SEVN[v] : 'Todas'; }) + '</select></div><div><label>Tipo</label><select data-flt="grp">' + opt(grp, f.grp) + '</select></div><div><label>Buscar</label><input data-flt="q" value="' + esc(f.q || '') + '"></div><span class="mut">' + l.length + ' falha(s)</span></div>';
      return h + tab(['Dia', 'Gravidade', 'Falha', 'Viagem', 'Base', 'Placa', 'O que aconteceu', 'Quem'], l.slice(0, 500).map(function (x) { return [dd(x.dia).slice(0, 5), pl(SEVN[x.sev], COR[x.sev]), esc(x.nome), esc(x.id), esc(x.it.origin || ''), esc(x.it.plate || ''), esc(x.detalhe), esc(x.quem || '')]; }), 'Nenhuma falha nesse filtro.');
    }
    var inst = { analisar: analisar, exportar: exportar, state: S, el: el }; root.FALHA_UI.last = inst; return inst;
  }
  root.FALHA_UI = { mount: mount };
})(typeof globalThis !== 'undefined' ? globalThis : this);
