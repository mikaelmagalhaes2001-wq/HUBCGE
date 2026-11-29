'use strict';
/* SemMov · aba "Painel" da planilha: a tela "Onde está parado" no Excel, com a mesma ordem, cores, cartões, tabelas, textos
   e os gráficos (desenhados em imagem, porque a biblioteca não cria gráfico nativo). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(); else root.SMFLUXOXLSX = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const nf = n => Number(n || 0).toLocaleString('pt-BR');
  const pc = (a, b) => (b ? (100 * a / b).toFixed(1).replace('.', ',') + '%' : '—');
  const pct = v => (100 * v).toFixed(1).replace('.', ',') + '%';
  const br = d => (d ? d.slice(8, 10) + '/' + d.slice(5, 7) : '—');
  const argb = h => 'FF' + h.replace('#', '').toUpperCase();
  const LARG = [32, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12];
  const PX = LARG.reduce((s, w) => s + w * 7 + 5, 0);        // largura da página em pixels (colunas A a L)
  const NAVY = '#1E2A38', RED = '#C8102E', LINHA = '#D5DCE5', MUDO = '#5F6E7C', CLARO = '#F7F9FB';
  const col = i => String.fromCharCode(65 + i);

  /* ---------- gráficos: desenhados num canvas 2D ---------- */
  const mil = n => (n >= 1000 ? (n / 1000).toFixed(1).replace('.', ',') + ' mil' : nf(n));
  function texto(g, t, x, y, o) { g.font = `${o && o.forte ? 'bold ' : ''}${(o && o.tam) || 12}px 'Segoe UI', Arial`; g.fillStyle = (o && o.cor) || '#1C2733'; g.textAlign = (o && o.al) || 'left'; g.textBaseline = 'middle'; g.fillText(t, x, y); }
  const caixa = (g, x, y, w, h, cor) => { g.fillStyle = cor; g.fillRect(x, y, w, h); };
  function legenda(g, itens, x, y) { for (const [nome, cor, alfa] of itens) { g.globalAlpha = alfa === undefined ? 1 : alfa; caixa(g, x, y - 6, 12, 12, cor); g.globalAlpha = 1; texto(g, nome, x + 17, y, { tam: 11.5, cor: '#475569' }); g.font = "11.5px 'Segoe UI', Arial"; x += 17 + g.measureText(nome).width + 18; } }
  function desenhoIdade(A, F) {
    const alt = 36 + A.fluxos.length * 28;
    return { w: PX, h: alt, desenhar(g) {
      const sombra = i => 0.2 + 0.8 * i / (F.AGING.length - 1), mx = Math.max(1, ...A.fluxos.map(f => f.total)), x0 = 260, larg = PX - x0 - 90;
      legenda(g, F.AGING.map((a, i) => [`+${a} dia${a > 1 ? 's' : ''}`, '#D9A006', sombra(i)]), 4, 12);
      A.fluxos.forEach((f, k) => { const y = 32 + k * 28; texto(g, `${f.rotulo}`, 4, y + 10); caixa(g, x0, y, larg, 20, '#F1F5F9'); const total = larg * f.total / mx; let x = x0; const soma = F.AGING.reduce((s, a) => s + (f.exatos[a] || 0), 0) || 1; F.AGING.forEach((a, i) => { const w = total * (f.exatos[a] || 0) / soma; if (w) { g.globalAlpha = sombra(i); caixa(g, x, y, w, 20, '#D9A006'); g.globalAlpha = 1; x += w; } }); texto(g, nf(f.total), PX - 6, y + 10, { forte: true, al: 'right' }); });
    } };
  }
  function desenhoDatas(datas, fluxos) {
    let d = datas, antigas = null;
    if (d.length > 21) { antigas = d.slice(0, d.length - 20).reduce((s, o) => { fluxos.forEach(f => { s[f.id] += o[f.id]; }); s.total += o.total; return s; }, Object.assign({ dia: '', total: 0 }, Object.fromEntries(fluxos.map(f => [f.id, 0])))); d = d.slice(-20); }
    const todas = (antigas ? [antigas] : []).concat(d);
    return { w: PX, h: 220, desenhar(g) {
      const mx = Math.max(1, ...todas.map(o => fluxos.reduce((s, f) => s + o[f.id], 0))), passo = (PX - 10) / (todas.length || 1), base = 196, altura = 140;
      legenda(g, fluxos.map(f => [`${f.rotulo}`, f.cor]), 4, 12);
      todas.forEach((o, i) => { const cx = 5 + passo * (i + 0.5), larg = Math.min(48, passo * 0.7), soma = fluxos.reduce((s, f) => s + o[f.id], 0); let y = base; for (const f of fluxos) { const h = altura * o[f.id] / mx; if (h) { y -= h; caixa(g, cx - larg / 2, y, larg, h, f.cor); } } texto(g, mil(soma), cx, y - 9, { forte: true, tam: 11, al: 'center' }); texto(g, o.dia ? br(o.dia) : 'antes', cx, base + 13, { tam: 11, cor: MUDO, al: 'center' }); });
      caixa(g, 5, base, PX - 10, 1.5, '#CBD5E1');
    } };
  }
  function desenhoHoras(A, F) {
    const w = 640, h = 240, ids = ['inbound', 'recebido', 'ensacado'];
    return { w, h, desenhar(g) {
      const fl = id => F.FLUXOS.find(f => f.id === id), mx = Math.max(1, ...ids.flatMap(i => A.horas[i])), X = k => 46 + k * ((w - 60) / 23), Y = v => 206 - v / mx * 170;
      legenda(g, ids.map(i => [fl(i).nome, fl(i).cor]), 4, 12);
      for (const p of [0, 0.5, 1]) { caixa(g, 46, Y(mx * p), w - 60, 1, '#E2E8F0'); texto(g, mil(Math.round(mx * p)), 40, Y(mx * p), { tam: 10.5, cor: MUDO, al: 'right' }); }
      for (const id of ids) { g.strokeStyle = fl(id).cor; g.lineWidth = 2.2; g.beginPath(); A.horas[id].forEach((v, k) => (k ? g.lineTo(X(k), Y(v)) : g.moveTo(X(k), Y(v)))); g.stroke(); g.fillStyle = fl(id).cor; A.horas[id].forEach((v, k) => { g.beginPath(); g.arc(X(k), Y(v), 3, 0, 7); g.fill(); }); }
      for (let k = 0; k < 24; k += 2) texto(g, String(k).padStart(2, '0') + 'h', X(k), 224, { tam: 10.5, cor: MUDO, al: 'center' });
    } };
  }
  /** no navegador: transforma o desenho em PNG (2x, para ficar nítido) */
  function pngDoNavegador(d) {
    const c = document.createElement('canvas'); c.width = d.w * 2; c.height = d.h * 2;
    const g = c.getContext('2d'); g.scale(2, 2); g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, d.w, d.h); d.desenhar(g);
    return c.toDataURL('image/png');
  }

  /* ---------- a aba ---------- */
  /** D = {A, F, textos:{inbound,recebido,ensacado,probint,probext}, prioridades:[[titulo,texto]], quando, aviso, png(desenho)->dataURL} */
  function painel(wb, D) {
    const A = D.A, F = D.F, png = D.png || pngDoNavegador, T = A.total.total;
    const ws = wb.addWorksheet('Painel', { views: [{ showGridLines: false }], pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.2, right: 0.2, top: 0.3, bottom: 0.3, header: 0.1, footer: 0.1 } } });
    LARG.forEach((w, i) => { ws.getColumn(i + 1).width = w; });
    let r = 1;
    const fino = { style: 'thin', color: { argb: argb(LINHA) } };
    function celula(linha, c0, c1, valor, e) {
      e = e || {};
      if (c1 > c0) ws.mergeCells(`${col(c0)}${linha}:${col(c1)}${linha}`);
      const c = ws.getCell(`${col(c0)}${linha}`);
      c.value = valor;
      c.font = { name: 'Segoe UI', size: e.tam || 10, bold: !!e.forte, color: { argb: argb(e.cor || '#1C2733') } };
      c.alignment = { horizontal: e.al || 'left', vertical: 'middle', wrapText: !!e.quebra, indent: e.recuo || 0 };
      for (let i = c0; i <= c1; i++) { const x = ws.getCell(`${col(i)}${linha}`); if (e.fundo) x.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: argb(e.fundo) } }; if (e.borda) x.border = e.borda(i, c0, c1); }
      return c;
    }
    const altura = (linha, pt) => { ws.getRow(linha).height = pt; };
    const pular = pt => { altura(r, pt || 8); r++; };
    function secao(titulo, sub, cor) {
      celula(r, 0, 11, titulo, { forte: true, tam: 13, recuo: 1, borda: i => ({ left: i === 0 ? { style: 'thick', color: { argb: argb(cor || RED) } } : undefined, bottom: fino }) }); altura(r, 22); r++;
      if (sub) { celula(r, 0, 11, sub, { tam: 9, cor: MUDO }); altura(r, 15); r++; }
    }
    function imagem(desenho) {
      const id = wb.addImage({ base64: png(desenho), extension: 'png' }), linhas = Math.ceil(desenho.h / 20);
      ws.addImage(id, { tl: { col: 0, row: r - 1 }, ext: { width: desenho.w, height: desenho.h }, editAs: 'oneCell' });
      for (let i = 0; i < linhas; i++) altura(r + i, 15);
      r += linhas; pular(6);
    }
    /** tabela: cols = [[titulo, colunaInicial, colunaFinal]]; linhas = [[valores]]; total na última se pedido */
    function tabela(cols, linhas, o) {
      o = o || {};
      cols.forEach(([t, a, b], i) => celula(r, a, b, t, { forte: true, tam: 9.5, cor: '#FFFFFF', fundo: NAVY, al: i ? 'center' : 'left', quebra: true })); altura(r, 26); r++;
      linhas.forEach((l, k) => {
        const total = o.total && k === linhas.length - 1;
        cols.forEach(([, a, b], i) => { const v = l[i]; const c = celula(r, a, b, v, { tam: 10, forte: total || (i === 0 && !!o.primeiraForte), al: i ? 'center' : 'left', fundo: total ? '#EEF2F7' : k % 2 ? CLARO : undefined, quebra: i === 0 || typeof v === 'string', cor: o.corDe ? o.corDe(i, v, total) : undefined, borda: () => ({ bottom: fino }) }); if (typeof v === 'number') c.numFmt = '#,##0'; });
        altura(r, o.alt || 16); r++;
      });
    }
    function paragrafos(lista) { for (const t of lista.filter(Boolean)) { celula(r, 0, 11, '•  ' + t, { quebra: true, tam: 10, fundo: CLARO, recuo: 1 }); altura(r, 15 * Math.max(1, Math.ceil(t.length / 175)) + 4); r++; } pular(6); }

    // cabeçalho
    celula(r, 0, 11, 'SemMov · Onde está parado', { forte: true, tam: 18, cor: '#FFFFFF', fundo: NAVY, recuo: 1 }); altura(r, 34); r++;
    celula(r, 0, 11, `${A.base} · leitura de ${D.quando} · ${nf(T)} pedidos sob responsabilidade sem movimentação${D.aviso ? ' · ' + D.aviso : ''}`, { tam: 9.5, cor: '#C6D3E3', fundo: NAVY, recuo: 1, borda: () => ({ bottom: { style: 'thick', color: { argb: argb(RED) } } }) }); altura(r, 18); r++;
    pular(10);

    // 1) onde está parado: três cartões
    secao('Onde está parado', 'Pelo último bipe registrado no JMS');
    const locais = [['Parado dentro do CGE', A.onde.noCge, 'Último bipe foi aqui. É a soma dos fluxos 2, 3 e 4.', true], ['A caminho do CGE', A.onde.caminho, 'A origem expediu para nós e ainda não há bipe de chegada.', false], ['Parado fora, tratativa externa', A.onde.fora, 'Pacote problemático registrado em outra unidade, sob nossa responsabilidade. Não entra na visão por fluxo.', false]];
    const cartoes = (lista, larg, linhasCartao) => {
      linhasCartao.forEach((def, j) => {
        lista.forEach((c, i) => { const a = i * larg, b = a + larg - 1, e = def.estilo(c, i); celula(r, a, b, def.valor(c, i), Object.assign({ recuo: 1, quebra: true, borda: (x) => ({ left: x === a ? { style: 'medium', color: { argb: 'FFFFFFFF' } } : undefined, right: x === b ? { style: 'medium', color: { argb: 'FFFFFFFF' } } : undefined, top: j === 0 ? { style: 'thick', color: { argb: argb(e.topo || NAVY) } } : undefined, bottom: j === linhasCartao.length - 1 ? fino : undefined }) }, e)); });
        altura(r, def.alt); r++;
      });
    };
    const verm = c => (c[3] ? { fundo: '#A90E28', cor: '#FFFFFF' } : { fundo: CLARO });
    cartoes(locais, 4, [
      { alt: 18, valor: c => c[0], estilo: c => Object.assign({ forte: true, tam: 11 }, verm(c)) },
      { alt: 36, valor: c => c[1].total, estilo: c => Object.assign({ forte: true, tam: 26 }, verm(c)) },
      { alt: 17, valor: c => `${pc(c[1].total, T)} do total · ${nf(c[1].mais7)} com 7 dias ou mais`, estilo: c => Object.assign({ forte: true, tam: 10 }, verm(c)) },
      { alt: 30, valor: c => c[2], estilo: c => Object.assign({ tam: 9 }, verm(c), c[3] ? { cor: '#FFD9DE' } : { cor: MUDO }) }
    ]);
    locais.forEach((c, i) => { const x = ws.getCell(`${col(i * 4)}${r - 3}`); x.numFmt = '#,##0'; });
    pular(10);

    // 2) cartões por fluxo
    secao('Visão por fluxo de processo', 'O último status no JMS diz em que etapa o pedido travou');
    const fluxos4 = A.fluxos.filter(f => ['inbound', 'recebido', 'ensacado', 'probint'].includes(f.id));    // o externo está no quadro "Parado fora"
    const branco = f => ({ fundo: CLARO, topo: f.cor });
    cartoes(fluxos4, 3, [
      { alt: 15, valor: f => f.etapa, estilo: f => Object.assign({ tam: 9, cor: MUDO }, branco(f)) },
      { alt: 18, valor: f => f.nome, estilo: f => Object.assign({ forte: true, tam: 10.5 }, branco(f)) },
      { alt: 32, valor: f => f.total, estilo: f => Object.assign({ forte: true, tam: 22 }, branco(f)) },
      { alt: 26, valor: f => 'Último status: ' + f.status, estilo: f => Object.assign({ tam: 9, cor: MUDO }, branco(f)) },
      { alt: 17, valor: f => ({ richText: [{ text: `${pc(f.total, T)} do total · `, font: { name: 'Segoe UI', size: 10, bold: true, color: { argb: 'FF1C2733' } } }, { text: pct(f.pct7), font: { name: 'Segoe UI', size: 10, bold: true, color: { argb: argb(f.pct7 >= 0.25 ? RED : '#1C2733') } } }, { text: ' com 7+ dias', font: { name: 'Segoe UI', size: 10, bold: true, color: { argb: 'FF1C2733' } } }] }), estilo: f => Object.assign({ forte: true, tam: 10 }, branco(f)) }
    ]);
    fluxos4.forEach((f, i) => { ws.getCell(`${col(i * 3)}${r - 3}`).numFmt = '#,##0'; });
    pular(10);

    // 3) status × tempo parado
    secao('Status × tempo parado', 'Faixas do próprio JMS, sem repetir: “+2 dias” = entre 2 e 3 dias');
    imagem(desenhoIdade(A, F));
    const idades = c => F.GRUPOS_IDADE.map(g => c[g.id]);
    const linhasS = A.fluxos.map(f => [`${f.rotulo}`, f.status, f.total, pc(f.total, T)].concat(idades(f), [pct(f.pct7)]));
    linhasS.push(['Total', '—', T, '100,0%'].concat(idades(A.total), [pct(A.total.pct7)]));
    tabela([['Fluxo', 0, 0], ['Último status no JMS', 1, 4], ['Total', 5, 5], ['% total', 6, 6], ['+1 dia', 7, 7], ['+2 a +6', 8, 8], ['+7 a +13', 9, 9], ['+14', 10, 10], ['% com 7+ dias', 11, 11]], linhasS, { total: true, alt: 28 });
    A.fluxos.forEach((f, k) => { const linha = r - linhasS.length + k; ws.getCell(`A${linha}`).border = { left: { style: 'thick', color: { argb: argb(f.cor) } }, bottom: fino }; });
    pular(12);

    // 4 e 5) por data do último bipe
    secao('Data da última operação · geral', `Quando cada pedido recebeu o último bipe · o dia ${br(A.diaOnda)} concentra a onda mais recente`);
    imagem(desenhoDatas(A.datas, A.fluxos));
    secao('Data da última operação · só o que está parado no CGE', `${nf(A.onde.noCge.total)} pedidos: recebidos, ensacados e em tratativa interna · escala própria, mesmas datas`);
    imagem(desenhoDatas(A.datasCge, A.fluxos.filter(f => ['recebido', 'ensacado', 'probint'].includes(f.id))));
    pular(8);

    // 1 · a caminho
    const corDe7 = (i, v, total) => (i === 3 && v && !total ? RED : undefined);
    secao('1 · A caminho: expedido pela origem e não chegou ao CGE', '', '#2563EB');
    paragrafos(D.textos.inbound);
    const somar = (l, campos) => ['Total'].concat(campos.map(c => l.reduce((s, o) => s + o[c], 0)));
    tabela([['Origem (último bipe)', 0, 3], ['+1 dia', 4, 5], ['+2 a +6', 6, 7], ['7+ dias', 8, 9], ['Total', 10, 11]], A.origens.map(o => [o.chave, o.a1, o.a2, o.mais7, o.total]).concat([somar(A.origens, ['a1', 'a2', 'mais7', 'total'])]), { total: true, corDe: corDe7 });
    pular(12);

    // 2 · recebido
    secao('2 · Recebido no CGE e não triado/ensacado', '', '#E8710A');
    paragrafos(D.textos.recebido);
    const rec = A.fluxos.find(f => f.id === 'recebido');
    tabela([['Como foi recebido', 0, 1], ['+1 dia', 2, 3], ['+2 a +6', 4, 5], ['7+ dias', 6, 7], ['Total', 8, 9], ['%', 10, 11]], A.formas.map(o => [o.nome, o.a1, o.a2, o.mais7, o.total, pc(o.total, rec.total)]), { corDe: corDe7 });
    pular(8);
    celula(r, 0, 11, `Hora do último bipe em ${br(A.diaOnda)}`, { forte: true, tam: 11 }); altura(r, 18); r++;
    imagem(desenhoHoras(A, F));

    // 3 · ensacado
    secao('3 · Ensacado no CGE e não expedido', '', '#0F9D75');
    paragrafos(D.textos.ensacado);
    pular(6);

    // 4 · tratativa de problemático (só CGE)
    const colsIdade = nome => [[nome, 0, 1], ['+1 dia', 2, 3], ['+2 a +6', 4, 5], ['+7 a +13', 6, 7], ['+14', 8, 9], ['Total', 10, 11]];
    const motivos = id => {
      const t = A.fluxos.find(f => f.id === id).total;
      celula(r, 0, 11, 'Motivo registrado', { forte: true, tam: 11 }); altura(r, 18); r++;
      tabela([['Motivo', 0, 7], ['Pedidos', 8, 9], ['%', 10, 11]], A.motivos[id].map(m => [m.chave, m.total, pc(m.total, t)]));
    };
    secao('4 · Tratativa interna: problemático no CGE', '', '#D9A006');
    paragrafos(D.textos.probint);
    const pin = A.fluxos.find(f => f.id === 'probint');
    tabela(colsIdade('Tratativa interna'), [['Registrada no ' + A.base].concat(idades(pin), [pin.total])], { alt: 18 });
    pular(8);
    motivos('probint');
    pular(12);

    // parado fora (externo)
    secao('Tratativa externa: problemático parado fora do CGE', '', '#7C4FD0');
    paragrafos(D.textos.probext);
    celula(r, 0, 11, 'Onde foi registrado', { forte: true, tam: 11 }); altura(r, 18); r++;
    tabela(colsIdade('Onde foi registrado'), A.registros.map(o => [o.nome].concat(idades(o), [o.total])), { alt: 18 });
    pular(8);
    motivos('probext');
    pular(8);
    celula(r, 0, 11, `Registros por base (${nf(A.bases.length)}, todas)`, { forte: true, tam: 11 }); altura(r, 18); r++;
    if (A.bases.length) tabela(colsIdade('Base ou centro de distribuição'), A.bases.map(b => [b.chave].concat(idades(b), [b.total])).concat([somar(A.bases, ['a1', 'a2', 'a7', 'a14', 'total'])]), { total: true });
    else { celula(r, 0, 11, 'Nenhum registro em bases.', { cor: MUDO }); r++; }
    pular(12);

    // prioridades
    secao('Prioridades sugeridas', 'Montadas a partir dos números acima');
    D.prioridades.forEach((p, i) => { const t = `${i + 1}.  ${p[0]}: ${p[1]}`; celula(r, 0, 11, t, { quebra: true, tam: 10.5, borda: () => ({ bottom: fino }) }); altura(r, 16 * Math.max(1, Math.ceil(t.length / 165)) + 5); r++; });
    pular(8);
    celula(r, 0, 11, 'O “onde” vem do último bipe registrado no JMS: mostra onde o processo parou, e não garante onde o pacote está fisicamente. A lista de pedidos de cada fluxo está nas últimas abas.', { quebra: true, tam: 9, cor: MUDO }); altura(r, 28);
    ws.pageSetup.printArea = `A1:L${r}`;
    return ws;
  }
  return { painel, pngDoNavegador, desenhoIdade, desenhoDatas, desenhoHoras, PX };
});
