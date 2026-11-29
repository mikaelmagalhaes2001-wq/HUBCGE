'use strict';
/* SemMov · painel e abas da planilha das CONCLUSÕES (só desenha o que o semmovconclui.js concluiu). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./semmovconclui.js')); else root.SemMovPainel = factory(root.SemMovConclui);
})(typeof self !== 'undefined' ? self : this, function (S) {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
  const nf = n => Number(n || 0).toLocaleString('pt-BR');
  const pc = (n, d) => (d ? (100 * n / d).toFixed(n / d < 0.1 ? 1 : 0).replace('.', ',') + '%' : '—');
  const PERGUNTAS = [
    ['1. Alguém disse que mandou para nós?', 'Procuro bipe de carregamento ou expedição de outra base com o CGE como próxima parada. Guardo a base, a data, a viagem e a saca.'],
    ['2. Nós lemos o pacote de verdade?', 'Procuro leitura física do CGE (chegada, descarga, saca, carregamento...) depois desse envio. O bipe de pacote problemático NÃO conta: registrar que não chegou não é ter o pacote.'],
    ['3. Alguém registrou "expedida, mas não chegou"?', 'Procuro o BIPE de pacote problemático no histórico e vejo quem fez: nós ou outra base. O texto igual que aparece no Monitoramento é um aviso automático do JMS e não conta como bipe.'],
    ['4. O que aconteceu depois?', 'Vejo se houve nova leitura nossa, nossa saída ou leitura em outra base.'],
    ['5 e 6. Cruzamento entre pacotes e caminhões', 'Para o que nunca lemos: vejo se outros pacotes da mesma saca foram lidos aqui e confiro a lista de descarga do caminhão em que a base diz que mandou.']
  ];
  const LIMITE = 'O bipe prova o que foi registrado no sistema, não onde a caixa está. "Comprovado pelos bipes" quer dizer que o registro existe (ou não existe) no histórico lido.';

  const doGrupo = (R, id) => R.grupos.find(g => g.id === id);
  /** tudo que leva o NOSSO bipe de "não chegou", pelo desfecho */
  function nossasMarcas(lista) {
    const cont = k => lista.filter(x => k.includes(x.c.caso));
    const partes = [
      { id: 'sustenta', nome: 'Sustentada: nunca lemos e há envio de outra base', cor: '#2563EB', itens: cont(['N_SUSTENTADA']) },
      { id: 'semenvio', nome: 'Nunca lemos, mas não há bipe de envio para nós', cor: '#94A3B8', itens: cont(['N_SEM_ENVIO']) },
      { id: 'antes', nome: 'Contrariada: tínhamos lido ANTES de marcar', cor: '#8B0A1F', itens: cont(['N_CONTRADITA']) },
      { id: 'depois', nome: 'Chegou DEPOIS da marca e está parado aqui', cor: '#C8102E', itens: cont(['N_CHEGOU_DEPOIS']) },
      { id: 'saiu', nome: 'Chegou depois e já expedimos (só baixar)', cor: '#15803D', itens: cont(['N_CHEGOU_E_SAIU']) },
      { id: 'fora', nome: 'Apareceu em outra base (só encerrar)', cor: '#4D9A6A', itens: cont(['N_APARECEU_FORA']) }
    ];
    return { total: partes.reduce((s, p) => s + p.itens.length, 0), partes };
  }
  const comNos = lista => lista.filter(x => ['conosco'].includes(x.c.grupo) || ['N_CONTRADITA', 'N_CHEGOU_DEPOIS'].includes(x.c.caso));
  function frases(lista, R) {
    const N = nossasMarcas(lista), F = [], com = comNos(lista), p = id => N.partes.find(x => x.id === id).itens.length;
    if (com.length) { const c = doGrupo(R, 'conosco').n; F.push(`${nf(com.length)} pacotes têm bipe indicando que estão com a gente: ${nf(c)} recebidos e sem saída, e ${nf(com.length - c)} em que marcamos "não chegou" mas os nossos próprios bipes mostram leitura aqui.`); }
    if (N.total) F.push(`Registramos "expedida, mas não chegou" em ${nf(N.total)} pacotes. ${nf(p('sustenta'))} (${pc(p('sustenta'), N.total)}) se sustentam e podem ser cobrados de quem declarou o envio; ${nf(p('antes') + p('depois'))} (${pc(p('antes') + p('depois'), N.total)}) são contrariados pelos nossos bipes; ${nf(p('saiu') + p('fora'))} já se resolveram${p('semenvio') ? `; ${nf(p('semenvio'))} não têm bipe de envio para cobrar` : ''}.`);
    const m = doGrupo(R, 'marcar').n; if (m) F.push(`${nf(m)} pacotes foram declarados enviados para nós, nunca foram lidos e ainda não têm o nosso bipe, já fora do tempo (mais de ${S.PRAZO_TRANSITO_H} h ou com aviso do JMS): no sistema continuam parecendo nossos.`);
    const e = doGrupo(R, 'expedimos').n; if (e) F.push(`${nf(e)} pacotes têm a nossa saída como último registro: a leitura que falta é no destino.`);
    const f = doGrupo(R, 'fora').n; if (f) F.push(`${nf(f)} já não são pendência de piso nossa (lidos em outra base ou nunca passaram por aqui).`);
    return F;
  }

  const barra = partes => { const t = partes.reduce((s, p) => s + p.n, 0); return `<div class="sc-barra">${partes.filter(p => p.n).map(p => `<i style="flex:${p.n};background:${p.cor}" title="${esc(p.nome)}: ${nf(p.n)} (${pc(p.n, t)})">${p.n / t >= 0.07 ? pc(p.n, t) : ''}</i>`).join('')}</div>`; };
  function pacote(x) {
    const c = x.c;
    return `<details class="sc-pac"><summary><b>${esc(x.id)}</b><span>${esc(c.conclusao)}</span><em>${c.horas === null ? '' : S.duracao(c.horas)}</em></summary><ol>${c.cruz.map(t => `<li>${esc(t.replace(/^\d\) /, ''))}</li>`).join('')}</ol><p><b>O que fazer:</b> ${esc(c.fazer)} <small>${esc(c.certeza)}</small></p></details>`;
  }
  /** estado: { grupo, caso, mostrar } */
  function html(lista, info, estado) {
    const R = S.resumir(lista), N = nossasMarcas(lista), com = comNos(lista);
    const turnos = l => ['T1', 'T2', 'T3'].map(t => `<i class="${t}">${t} ${nf(l.filter(x => x.c.turno === t).length)}</i>`).join('');
    const foco1 = [
      { nome: 'Recebemos e não saiu', n: doGrupo(R, 'conosco').n, cor: '#C8102E' },
      { nome: 'Marcamos "não chegou" mas lemos aqui', n: com.length - doGrupo(R, 'conosco').n, cor: '#8B0A1F' }];
    const leg = ps => `<ul class="sc-leg">${ps.map(p => `<li><i style="background:${p.cor}"></i><span>${esc(p.nome)}</span><b>${nf(p.n)}</b></li>`).join('')}</ul>`;
    const detCom = {}; com.forEach(x => { detCom[x.c.titulo] = (detCom[x.c.titulo] || 0) + 1; });
    const pn = N.partes.map(p => ({ nome: p.nome, cor: p.cor, n: p.itens.length }));

    const cartoes = R.grupos.map(g => `<button type="button" class="sc-g ${estado.grupo === g.id ? 'on' : ''}" data-g="${g.id}" style="--c:${g.cor}" ${g.n ? '' : 'disabled'}><b>${nf(g.n)}</b><span>${esc(g.nome)}</span><p>${esc(g.explica)}</p><small>${pc(g.n, R.total)} do que foi cruzado${g.horasMediana !== null ? ' · metade há mais de ' + S.duracao(g.horasMediana) : ''}</small></button>`).join('');

    let det = '<p class="sc-mu">Clique num dos quadros acima para ver os casos, o que cada um significa e os pacotes.</p>';
    const g = R.grupos.find(x => x.id === estado.grupo);
    if (g && g.n) {
      det = `<h3 style="border-color:${g.cor}">${esc(g.nome)} · ${nf(g.n)}</h3>` + g.casos.map(k => {
        const aberto = estado.caso === k.caso;
        const rotuloBase = ['sustenta', 'marcar', 'transito', 'contradiz'].includes(g.id) ? 'Quem declarou o envio' : g.id === 'expedimos' ? 'Para onde saiu' : 'Base envolvida';
        return `<div class="sc-caso ${aberto ? 'on' : ''}"><button type="button" data-caso="${k.caso}"><b>${nf(k.n)}</b><span>${esc(k.titulo)}</span><em>${aberto ? 'fechar' : 'ver pacotes'}</em></button>
          <dl><dt>O que significa</dt><dd>${esc(k.significa)}</dd><dt>O que fazer</dt><dd>${esc(k.fazer)}</dd><dt>Certeza</dt><dd>${esc(k.certeza)}</dd>${k.bases.length ? `<dt>${rotuloBase}</dt><dd>${k.bases.map(b => `${esc(b[0])} <b>${nf(b[1])}</b>`).join(' · ')}</dd>` : ''}<dt>Turno do fato</dt><dd class="sc-tt">${turnos(k.itens)}</dd></dl>
          ${aberto ? `<div class="sc-lista"><p class="sc-mu">Mais antigos primeiro. Clique num pacote para ver o que foi cruzado.</p>${k.itens.slice().sort((a, b) => (b.c.horas || 0) - (a.c.horas || 0)).slice(0, estado.mostrar || 50).map(pacote).join('')}${k.n > (estado.mostrar || 50) ? `<button type="button" class="ghost" data-mais="1">Mostrar mais (${nf(k.n - (estado.mostrar || 50))} restantes · a planilha traz todos)</button>` : ''}</div>` : ''}</div>`;
      }).join('');
    }
    const sacas = (info.sacas || []).filter(s => s.total > 1).slice(0, 15), viagens = info.viagens || [];
    return `<div class="sc">
      ${info.aviso ? `<div class="sc-aviso">${esc(info.aviso)}</div>` : ''}
      <section class="sc-resumo"><h2>O que foi cruzado e o que concluímos</h2><p>${nf(R.total)} pacotes tiveram o histórico completo de bipes cruzado${info.quando ? ' · ' + esc(info.quando) : ''}.</p><ul>${frases(lista, R).map(f => `<li>${esc(f)}</li>`).join('')}</ul></section>
      <div class="sc-duo">
        <section class="sc-box"><h3>Está com a gente (pelos bipes) <strong>${nf(com.length)}</strong></h3><p>Pacotes com leitura física no CGE e sem saída.</p>${barra(foco1)}${leg(foco1)}<h4>Como estão</h4><ul class="sc-mini">${Object.entries(detCom).sort((a, b) => b[1] - a[1]).map(([k, n]) => `<li><span>${esc(k)}</span><b>${nf(n)}</b></li>`).join('') || '<li>Nenhum.</li>'}</ul><div class="sc-tt">${turnos(com)}</div></section>
        <section class="sc-box"><h3>Nós declaramos "expedida, mas não chegou" <strong>${nf(N.total)}</strong></h3><p>Nosso bipe de pacote problemático, conferido contra os demais bipes.</p>${barra(pn)}${leg(pn)}<div class="sc-tt">${turnos(N.partes.flatMap(p => p.itens))}</div></section>
      </div>
      <details class="sc-como"><summary>Como cruzamos os dados (as perguntas feitas para cada pacote)</summary><dl>${PERGUNTAS.map(p => `<dt>${esc(p[0])}</dt><dd>${esc(p[1])}</dd>`).join('')}</dl><p class="sc-mu">${esc(LIMITE)} "Em até ${S.PRAZO_TRANSITO_H} h" é o tempo considerado de viagem antes de cobrar a marca.</p></details>
      <h2 class="sc-tit">De quem é a bola</h2><div class="sc-grupos">${cartoes}</div>
      <div class="sc-det">${det}</div>
      ${viagens.length ? `<section class="sc-box"><h3>Caminhões conferidos na descarga do CGE</h3><p>Viagens em que as bases dizem ter mandado pacotes que nunca lemos.</p><table><thead><tr><th>Viagem</th><th>Base que enviou</th><th>Pacotes que não lemos</th><th>Lidos na descarga desta viagem</th><th>Leitura</th></tr></thead><tbody>${viagens.map(v => `<tr><td><b>${esc(v.viagem)}</b></td><td>${esc(v.base)}</td><td>${nf(v.itens.length)}</td><td>${v.erro ? '—' : nf(v.lidosNaViagem)}</td><td>${esc(v.erro ? 'não consegui ler: ' + v.erro : !v.lidosNaViagem ? 'nenhum bipe de descarga: o caminhão pode não ter sido descarregado ou não ter chegado' : v.nossosNaLista ? nf(v.nossosNaLista) + ' deles aparecem na lista de descarga: conferir' : 'o caminhão foi descarregado e eles não estão na lista')}</td></tr>`).join('')}</tbody></table></section>` : ''}
      ${sacas.length ? `<section class="sc-box"><h3>Sacas com pacotes que não lemos</h3><p>Se parte da saca foi lida aqui, procurar o restante junto dela. Se nada da saca foi lido, é indício de que ela não chegou.</p><table><thead><tr><th>Saca</th><th>Base que enviou</th><th>Pacotes desta lista</th><th>Lidos no CGE</th><th>Não lidos</th></tr></thead><tbody>${sacas.map(s => `<tr><td><b>${esc(s.saca)}</b></td><td>${esc(s.base)}</td><td>${nf(s.total)}</td><td>${nf(s.lidos)}</td><td><b>${nf(s.naoLidos)}</b></td></tr>`).join('')}</tbody></table></section>` : ''}
    </div>`;
  }

  /** desenha e liga os cliques. el = contêiner exclusivo do painel */
  function montar(el, lista, info) {
    const estado = { grupo: '', caso: '', mostrar: 50 };
    const desenhar = () => { el.innerHTML = html(lista, info || {}, estado); };
    el.onclick = e => {
      const g = e.target.closest('[data-g]'), c = e.target.closest('[data-caso]'), m = e.target.closest('[data-mais]');
      if (g) { estado.grupo = estado.grupo === g.dataset.g ? '' : g.dataset.g; estado.caso = ''; estado.mostrar = 50; desenhar(); }
      else if (c) { estado.caso = estado.caso === c.dataset.caso ? '' : c.dataset.caso; estado.mostrar = 50; desenhar(); }
      else if (m) { estado.mostrar += 200; desenhar(); }
    };
    desenhar();
  }

  // ------------------------------------------------------------ planilha (ExcelJS): abas que explicam, na frente das demais
  const argb = h => 'FF' + h.replace('#', '').toUpperCase();
  const fill = h => ({ type: 'pattern', pattern: 'solid', fgColor: { argb: argb(h) } });
  const borda = { top: { style: 'thin', color: { argb: 'FFD5DCE5' } }, bottom: { style: 'thin', color: { argb: 'FFD5DCE5' } }, left: { style: 'thin', color: { argb: 'FFD5DCE5' } }, right: { style: 'thin', color: { argb: 'FFD5DCE5' } } };
  function cel(ws, r, c, v, o) {
    o = o || {}; const x = ws.getCell(r, c); x.value = v;
    x.font = { name: 'Segoe UI', size: o.size || 10, bold: !!o.bold, color: { argb: argb(o.color || '#1C2733') } };
    x.alignment = { vertical: o.top ? 'top' : 'middle', horizontal: o.h || 'left', wrapText: o.wrap !== false, indent: o.indent || 0 };
    if (o.fill) x.fill = fill(o.fill); if (o.line !== false) x.border = borda; if (o.nf) x.numFmt = o.nf;
    return x;
  }
  function titulo(ws, t, sub, n) {
    ws.mergeCells(1, 1, 1, n); cel(ws, 1, 1, t, { size: 15, bold: true, color: '#FFFFFF', fill: '#C8102E', line: false, indent: 1 }); ws.getRow(1).height = 28;
    ws.mergeCells(2, 1, 2, n); cel(ws, 2, 1, sub, { color: '#5F6E7C', line: false, indent: 1 }); ws.getRow(2).height = 30;
  }
  const cabec = (ws, r, hs) => { hs.forEach((h, i) => cel(ws, r, i + 1, h, { bold: true, color: '#FFFFFF', fill: '#1E2A38', h: 'center' })); ws.getRow(r).height = 30; };
  const aba = (wb, nome, larg, cor) => { const ws = wb.addWorksheet(nome, { views: [{ showGridLines: false }], properties: { tabColor: { argb: argb(cor) } }, pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 } }); larg.forEach((w, i) => { ws.getColumn(i + 1).width = w; }); return ws; };
  const altura = (textos, larguras) => Math.max(18, 15 * Math.max(1, ...textos.map((t, i) => Math.ceil(String(t == null ? '' : t).length / Math.max(8, larguras[i] * 1.05)))));

  const COLS = [
    ['Remessa', 20, x => x.id], ['De quem é a bola', 28, x => S.G[x.c.grupo].curto], ['Caso', 40, x => x.c.titulo], ['Conclusão deste pacote', 62, x => x.c.conclusao], ['O que fazer', 52, x => x.c.fazer], ['Certeza', 18, x => x.c.certeza],
    ['1) Quem declarou envio para nós', 20, x => x.c.envBase], ['Quando enviou', 13, x => (x.c.envData ? S.dh(x.c.envData) : '')], ['Viagem do envio', 18, x => x.c.envViagem], ['Saca do envio', 16, x => x.c.envSaca],
    ['2) Última leitura física no CGE', 26, x => x.c.lidoTipo || 'NENHUMA'], ['Quando lemos', 13, x => (x.c.lidoQuando ? S.dh(x.c.lidoQuando) : '')],
    ['3) Quem registrou "não chegou"', 20, x => x.c.marcaBase], ['Quando marcou', 13, x => (x.c.marcaData ? S.dh(x.c.marcaData) : '')],
    ['4) Nossa saída', 13, x => (x.c.saidaData ? S.dh(x.c.saidaData) : '')], ['Viagem da nossa saída', 18, x => x.c.saidaViagem], ['Para onde saímos', 18, x => x.c.saidaDestino], ['Lido depois em', 18, x => x.c.foraBase],
    ['Turno do fato', 9, x => x.c.turno], ['Parado há (horas)', 11, x => (x.c.horas === null ? '' : Math.round(x.c.horas))], ['Tudo o que foi cruzado', 110, x => x.c.cruz.join('\n')]
  ];
  function abaPacotes(wb, nome, t, sub, itens, cor) {
    const ws = aba(wb, nome, COLS.map(c => c[1]), cor);
    titulo(ws, t, sub, 6);
    cabec(ws, 4, COLS.map(c => c[0]));
    itens.slice().sort((a, b) => a.c.grupo.localeCompare(b.c.grupo) || a.c.caso.localeCompare(b.c.caso) || (b.c.horas || 0) - (a.c.horas || 0)).forEach((x, i) => {
      const row = ws.getRow(5 + i);
      COLS.forEach((c, j) => { const v = c[2](x), k = row.getCell(j + 1); k.value = v === '' ? null : v; k.font = { name: 'Segoe UI', size: 9, bold: j === 0 }; k.alignment = { vertical: 'top', wrapText: j >= 2 && j <= 4 || j === COLS.length - 1 }; k.border = borda; if (i % 2) k.fill = fill('#F4F6F9'); });
      row.getCell(2).fill = fill(S.G[x.c.grupo].cor); row.getCell(2).font = { name: 'Segoe UI', size: 9, bold: true, color: { argb: 'FFFFFFFF' } };
      row.height = 52;
    });
    ws.views = [{ state: 'frozen', ySplit: 4, xSplit: 1, showGridLines: false }];
    ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4 + itens.length, column: COLS.length } };
    return ws;
  }

  /** acrescenta ao workbook as abas de conclusão; chamar ANTES das outras para ficarem na frente */
  function abas(wb, lista, info) {
    info = info || {};
    const R = S.resumir(lista), N = nossasMarcas(lista), com = comNos(lista);
    // 1) resumo
    let L = [46, 13, 13, 9, 9, 9, 70];
    let ws = aba(wb, 'Conclusão', L, '#C8102E');
    titulo(ws, 'SEM MOVIMENTAÇÃO · O QUE CRUZAMOS E O QUE CONCLUÍMOS', `${nf(R.total)} pacotes cruzados pelo histórico de bipes${info.quando ? ' · ' + info.quando : ''}${info.aviso ? ' · ' + info.aviso : ''}`, 7);
    let r = 4;
    frases(lista, R).forEach(f => { ws.mergeCells(r, 1, r, 7); cel(ws, r, 1, '• ' + f, { size: 11, fill: '#F4F6F9', indent: 1 }); ws.getRow(r).height = altura([f], [150]) + 6; r++; });
    const bloco = (t, head, linhas, cores) => { r++; ws.mergeCells(r, 1, r, 7); cel(ws, r, 1, t, { bold: true, size: 11, fill: '#E6ECF3' }); ws.getRow(r).height = 20; r++; cabec(ws, r, head); r++; linhas.forEach((l, i) => { l.forEach((v, j) => cel(ws, r, j + 1, v, { h: j && j < 6 ? 'center' : 'left', fill: i % 2 ? '#F4F6F9' : undefined, nf: j === 2 ? '0.0%' : j ? '#,##0' : undefined, bold: j === 1 })); if (cores) { ws.getCell(r, 1).fill = fill(cores[i]); ws.getCell(r, 1).font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: 'FFFFFFFF' } }; } ws.getRow(r).height = altura([l[0], l[6]], [L[0], L[6]]); r++; }); };
    const tur = l => ['T1', 'T2', 'T3'].map(t => l.filter(x => x.c.turno === t).length);
    const gs = R.grupos.filter(g => g.n);
    bloco('DE QUEM É A BOLA', ['Grupo', 'Pacotes', '% do cruzado', 'T1', 'T2', 'T3', 'O que significa'], gs.map(g => [g.nome, g.n, g.n / R.total].concat(tur(lista.filter(x => x.c.grupo === g.id)), [g.explica])), gs.map(g => g.cor));
    if (com.length) { const m = {}; com.forEach(x => { (m[x.c.caso] = m[x.c.caso] || []).push(x); }); bloco('ESTÁ COM A GENTE (pelos bipes) · ' + nf(com.length), ['Como está', 'Pacotes', '% deste bloco', 'T1', 'T2', 'T3', 'O que fazer'], Object.keys(m).sort((a, b) => m[b].length - m[a].length).map(k => [S.CASOS[k].titulo, m[k].length, m[k].length / com.length].concat(tur(m[k]), [S.CASOS[k].fazer]))); }
    if (N.total) { const ps = N.partes.filter(p => p.itens.length); bloco('NÓS DECLARAMOS "EXPEDIDA, MAS NÃO CHEGOU" · ' + nf(N.total), ['Desfecho da nossa marca', 'Pacotes', '% das marcas', 'T1', 'T2', 'T3', 'O que fazer'], ps.map(p => [p.nome, p.itens.length, p.itens.length / N.total].concat(tur(p.itens), [p.itens[0].c.fazer])), ps.map(p => p.cor)); }
    const quem = {}; N.partes[0].itens.forEach(x => { quem[x.c.envBase] = (quem[x.c.envBase] || 0) + 1; });
    const qs = Object.entries(quem).sort((a, b) => b[1] - a[1]).slice(0, 20);
    if (qs.length) bloco('DE QUEM COBRAR (marcas sustentadas)', ['Base que declarou o envio', 'Pacotes', '% das sustentadas'], qs.map(q => [q[0], q[1], q[1] / N.partes[0].itens.length]));
    // 2) como ler
    L = [34, 56, 70, 70, 20, 11];
    ws = aba(wb, 'Como ler', L, '#1E2A38');
    titulo(ws, 'COMO LER · o que cada ponto significa', LIMITE, 6);
    r = 4; cabec(ws, r, ['Pergunta feita para cada pacote', 'Como respondo']); r++;
    PERGUNTAS.forEach(p => { cel(ws, r, 1, p[0], { bold: true, top: true }); ws.mergeCells(r, 2, r, 4); cel(ws, r, 2, p[1], { top: true }); ws.getRow(r).height = altura([p[1]], [190]) + 4; r++; });
    r++; cabec(ws, r, ['Grupo', 'Caso', 'O que significa', 'O que fazer', 'Certeza', 'Pacotes']); r++;
    S.GRUPOS.forEach(g => Object.keys(S.CASOS).filter(k => S.CASOS[k].grupo === g.id).forEach(k => {
      const c = S.CASOS[k], n = lista.filter(x => x.c.caso === k).length;
      const v = [g.curto, c.titulo, c.significa, c.fazer, c.certeza, n];
      v.forEach((t, j) => cel(ws, r, j + 1, t, { top: true, h: j === 5 ? 'center' : 'left', bold: j === 5 }));
      ws.getCell(r, 1).fill = fill(g.cor); ws.getCell(r, 1).font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
      ws.getRow(r).height = altura(v, L); r++;
    }));
    // 3) listas
    if (com.length) abaPacotes(wb, 'Está com a gente', 'ESTÁ COM A GENTE · pacote a pacote', 'Há leitura física no CGE e não há saída. A última coluna mostra tudo o que foi cruzado.', com, '#C8102E');
    if (N.total) abaPacotes(wb, 'Nós marcamos não chegou', 'NOSSA MARCA "EXPEDIDA, MAS NÃO CHEGOU" · pacote a pacote', 'A coluna "Caso" diz se a marca se sustenta, é contrariada pelos nossos bipes ou já se resolveu.', N.partes.flatMap(p => p.itens), '#2563EB');
    const falta = lista.filter(x => x.c.grupo === 'marcar'); if (falta.length) abaPacotes(wb, 'Falta marcar ou localizar', 'ENVIADO PARA NÓS, NUNCA LIDO E SEM MARCA', `Mais de ${S.PRAZO_TRANSITO_H} h ou com aviso do JMS. Procurar; se não achar, registrar o bipe.`, falta, '#B45309');
    abaPacotes(wb, 'Todos cruzados', 'TODOS OS PACOTES CRUZADOS', 'Use o filtro das colunas.', lista, '#5F6E7C');
    const vg = info.viagens || [], sc = (info.sacas || []).filter(s => s.total > 1).slice(0, 500);
    if (vg.length || sc.length) {
      ws = aba(wb, 'Caminhões e sacas', [22, 22, 18, 18, 70], '#0369A1');
      titulo(ws, 'CRUZAMENTO ENTRE PACOTES · caminhões e sacas do que nunca lemos', 'Caminhão descarregado sem o pacote na lista reforça a falta; saca lida em parte indica que ela chegou.', 5);
      r = 4;
      if (vg.length) { cabec(ws, r, ['Viagem', 'Base que enviou', 'Pacotes que não lemos', 'Lidos na descarga', 'Observação']); r++; vg.forEach(v => { [v.viagem, v.base, v.itens.length, v.erro ? '' : v.lidosNaViagem, v.erro ? 'não lida: ' + v.erro : !v.lidosNaViagem ? 'sem bipe de descarga no CGE' : v.nossosNaLista ? v.nossosNaLista + ' aparecem na descarga: conferir' : 'descarregado sem eles'].forEach((t, j) => cel(ws, r, j + 1, t)); r++; }); r++; }
      if (sc.length) { cabec(ws, r, ['Saca', 'Base que enviou', 'Pacotes desta lista', 'Lidos no CGE', 'Não lidos']); r++; sc.forEach(s => { [s.saca, s.base, s.total, s.lidos, s.naoLidos].forEach((t, j) => cel(ws, r, j + 1, t)); r++; }); }
    }
    return wb;
  }

  return { html, montar, abas, nossasMarcas, comNos, frases, PERGUNTAS };
});
