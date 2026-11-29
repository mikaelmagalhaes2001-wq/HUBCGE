'use strict';
/* FALTA DE BIPE: planilha no padrão visual das Dash do Painel (faixa escura, cartões, tabelas, mapa de calor e gráficos
   nativos do Excel). Abas: Dash · Dash · Detalhes · Dia × hora · Base (uma linha por remessa, com filtro). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./faltacore.js'), require('./expdet.js'));
  else root.FALTAXLSX = factory(root.FALTA, root.ExpDet);
})(typeof self !== 'undefined' ? self : this, function (F, ExpDet) {
  const INK = 'FF1E2A38', RED = 'FFC8102E', WHITE = 'FFFFFFFF', MUDO = 'FF5F6E7C', FUNDO = 'FFF4F6F9', CINZA = 'FFD5DCE5', ROSA = 'FFFDECEE';
  const argb = h => 'FF' + h.replace('#', '').toUpperCase();
  const FONTE = 'Segoe UI';
  const N_COL = 12;                       // a Dash usa as colunas B a M
  const L = i => String.fromCharCode(65 + i);
  const cheio = c => ({ type: 'pattern', pattern: 'solid', fgColor: { argb: c } });
  const fino = { style: 'thin', color: { argb: CINZA } };
  const limpo = s => String(s).replace(/<[^>]+>/g, '');

  function put(ws, ref, v, o) {
    o = o || {}; const c = ws.getCell(ref);
    c.value = v === undefined || v === null ? '' : v;
    c.font = { name: FONTE, size: o.size || 10, bold: !!o.bold, italic: !!o.italic, color: { argb: o.color || INK } };
    c.alignment = { vertical: 'middle', horizontal: o.h || (typeof v === 'number' ? 'right' : 'left'), wrapText: !!o.wrap, indent: o.indent || 0 };
    if (o.fill) c.fill = cheio(o.fill);
    if (o.fmt) c.numFmt = o.fmt;
    if (o.borda) c.border = { bottom: fino };
    return c;
  }
  const junta = (ws, a, b, v, o) => { if (a !== b) ws.mergeCells(a + ':' + b); const c = put(ws, a, v, o); return c; };
  function folha(wb, nome, cor, larguras) {
    const ws = wb.addWorksheet(nome, { views: [{ showGridLines: false }], properties: { tabColor: { argb: cor } }, pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.3, right: 0.3, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 } } });
    larguras.forEach((w, i) => { ws.getColumn(i + 1).width = w; });
    return ws;
  }
  function faixaTitulo(ws, ultima, titulo, sub) {
    ws.getRow(1).height = 8; ws.getRow(2).height = 28; ws.getRow(3).height = 18; ws.getRow(4).height = 4;
    junta(ws, 'B2', ultima + '2', titulo, { size: 18, bold: true, color: WHITE, fill: INK, indent: 1 });
    junta(ws, 'B3', ultima + '3', sub, { size: 9.5, color: 'FFC6D3E3', fill: INK, indent: 1 });
    junta(ws, 'B4', ultima + '4', '', { fill: RED });
  }
  const secao = (ws, r, ultima, t, nota) => { ws.getRow(r).height = 22; junta(ws, 'B' + r, ultima + r, t + (nota ? '   ·   ' + nota : ''), { size: 12, bold: true, color: WHITE, fill: INK, indent: 1 }); };
  function cabecalho(ws, r, spans, textos) {
    ws.getRow(r).height = 30;
    spans.forEach((s, i) => junta(ws, s[0] + r, s[1] + r, textos[i], { size: 9.5, bold: true, color: WHITE, fill: 'FF33475E', h: i ? 'center' : 'left', wrap: true }));
  }
  function linhaTab(ws, r, spans, valores, o) {
    o = o || {};
    spans.forEach((s, i) => { const e = (o.estilo && o.estilo(i)) || {}; junta(ws, s[0] + r, s[1] + r, valores[i], Object.assign({ h: i ? 'center' : 'left', borda: true, fill: o.zebra ? FUNDO : undefined, bold: !!o.forte }, e)); });
  }
  /* cartões grandes: três por linha, cada um com 4 colunas */
  function cartoes(ws, r, lista) {
    for (let i = 0; i < lista.length; i += 3) {
      ws.getRow(r).height = 20; ws.getRow(r + 1).height = 36; ws.getRow(r + 2).height = 26;
      lista.slice(i, i + 3).forEach((c, k) => {
        const a = L(1 + k * 4), b = L(4 + k * 4), cor = argb(c.cor);
        junta(ws, a + r, b + r, c.nome, { size: 10, bold: true, color: WHITE, fill: cor, h: 'center' });
        junta(ws, a + (r + 1), b + (r + 1), c.n, { size: 24, bold: true, color: cor, fill: FUNDO, h: 'center', fmt: '#,##0' });
        junta(ws, a + (r + 2), b + (r + 2), c.nota || '', { size: 9, color: MUDO, fill: FUNDO, h: 'center', wrap: true });
      });
      r += 4;
    }
    return r;
  }
  /* colunas B-E = nome (mesclado); depois uma coluna por turno e os totais */
  function spansDim(nT) {
    const livres = N_COL - nT - 3;                                // colunas para o nome
    const s = [['B', L(livres)]]; let c = livres + 1;
    for (let i = 0; i < nT + 3; i++, c++) s.push([L(c), L(c)]);
    return s;
  }
  /* tabelas sem a coluna do grupo crítico (hora e faixa de tempo): ocupam a mesma largura da faixa */
  function spansSimples(nT) {
    const livres = N_COL - nT - 2, s = [['B', L(livres)]]; let c = livres + 1;
    for (let i = 0; i < nT + 2; i++, c++) s.push([L(c), L(c)]);
    return s;
  }
  function tabelaDim(ws, r, A, d, itens) {
    const nT = A.turnos.length, spans = spansDim(nT);
    cabecalho(ws, r, spans, [d.nome].concat(A.turnos.map(t => t.nome), [A.criticoNome, 'Total', '%']));
    A.turnos.forEach((t, i) => { ws.getCell(spans[i + 1][0] + r).fill = cheio(argb(t.cor)); });
    const ini = ++r, mx = Math.max(1, ...itens.map(o => o.total));
    for (const o of itens) {
      linhaTab(ws, r, spans, [o.chave + (o.extra ? '  ·  ' + o.extra : '')].concat(o.t, [o.criticos, o.total, A.total ? o.total / A.total : 0]), {
        zebra: (r - ini) % 2 === 1,
        estilo: i => (i === nT + 1 && o.criticos ? { color: RED, bold: true, fmt: '#,##0' } : i === nT + 2 ? { bold: true, fill: o.total / mx > 0.66 ? 'FFF7C4CB' : o.total / mx > 0.33 ? ROSA : undefined, fmt: '#,##0' } : i === nT + 3 ? { fmt: '0.0%' } : i ? { fmt: '#,##0' } : { wrap: false })
      });
      r++;
    }
    return { fim: r, spans, primeira: ini };
  }

  async function gerar(ExcelJS, JSZip, modelo, opts) {
    const A = F.analisar(modelo), quando = (opts && opts.quando) || new Date().toLocaleString('pt-BR'), periodo = (opts && opts.periodo) || '';
    const wb = new ExcelJS.Workbook(); wb.creator = 'Painel CGE';
    const larg = [2].concat(new Array(N_COL).fill(13.5));
    const ds = folha(wb, 'Dash', RED, larg);
    const de = folha(wb, 'Dash · Detalhes', 'FF2563EB', larg);
    const ult = L(N_COL), sub = [periodo, `referência: ${A.referencia}`, `gerado em ${quando}`].filter(Boolean).join('   ·   ');
    faixaTitulo(ds, ult, `${A.titulo} · visão geral`, sub);
    let r0 = 6;
    if (A.conferencia) {
      const c = A.conferencia, cor = c.ok === true ? 'FF0F9D75' : c.ok === false ? RED : 'FFB45309';
      ds.getRow(r0).height = 20; junta(ds, 'B' + r0, ult + r0, c.titulo, { size: 11, bold: true, color: WHITE, fill: cor, indent: 1 }); r0++;
      for (const d of c.dias) { ds.getRow(r0).height = 16; junta(ds, 'B' + r0, ult + r0, `${F.br(d.dia)}: ${F.nf(d.nosso)} ${c.nome}${d.oficial === null ? '' : ' · total oficial do JMS ' + F.nf(d.oficial)} · ${F.nf(d.lidas)} de ${F.nf(d.total)} linhas lidas · ficaram de fora ${F.nf(d.fora)} ${c.nomeFora} (outro módulo)`, { size: 9.5, fill: FUNDO, indent: 1 }); r0++; }
      r0++;
    }
    let r = cartoes(ds, r0, A.cartoes);

    secao(ds, r++, ult, 'Leitura dos números');
    for (const frase of F.leitura(A)) { ds.getRow(r).height = 17; junta(ds, 'B' + r, ult + r, '•  ' + limpo(frase), { size: 10.5, wrap: true, fill: FUNDO, indent: 1 }); r++; }
    r++;

    if (A.semTurno) {
      const s = A.semTurno;
      secao(ds, r++, ult, `Turno: por que ${F.nf(s.total)} de ${F.nf(s.de)} pacotes estão sem turno`, 'regra: ' + A.referencia);
      ds.getRow(r).height = 28; junta(ds, 'B' + r, ult + r, `${F.nf(s.de - s.total)} têm turno${s.fontes.length ? ', pelo horário: ' + s.fontes.map(f => f.nome + ' ' + F.nf(f.n)).join(' · ') : ''}`, { size: 10, wrap: true, fill: FUNDO, indent: 1 }); r++;
      if (s.motivos.length) {
        const sm = [['B', 'E'], ['F', 'F'], ['G', 'G'], ['H', 'H'], ['I', 'M']];
        cabecalho(ds, r++, sm, ['Motivo', 'Pacotes', '% dos sem turno', 'Saíram do CGE', 'O que fazer']);
        s.motivos.forEach((m, i) => { linhaTab(ds, r, sm, [m.nome, m.n, s.total ? m.n / s.total : 0, m.comSaida, m.oQueFazer], { zebra: i % 2 === 1, estilo: k => (k === 0 ? { bold: true, wrap: true } : k === 1 ? { fmt: '#,##0', bold: true, color: RED } : k === 2 ? { fmt: '0.0%' } : k === 3 ? { fmt: '#,##0' } : { wrap: true, h: 'left', size: 9 }) }); ds.getRow(r).height = 40; r++; });
      }
      r++;
    }
    secao(ds, r++, ult, 'Turno a turno');
    const st = [['B', 'E'], ['F', 'G'], ['H', 'I'], ['J', 'K'], ['L', 'M']];
    cabecalho(ds, r++, st, ['Turno', 'Remessas', '% do total', A.criticoNome, '% do turno']);
    const rT = r;
    A.turnos.forEach((t, i) => { linhaTab(ds, r, st, [t.nome, t.total, A.total ? t.total / A.total : 0, t.criticos, t.total ? t.criticos / t.total : 0], { zebra: i % 2 === 1, estilo: k => (k === 0 ? { bold: true, color: argb(t.cor) } : k === 2 || k === 4 ? { fmt: '0.0%' } : { fmt: '#,##0', bold: k === 1, color: k === 3 && t.criticos ? RED : INK }) }); r++; });
    const fimT = r - 1;
    linhaTab(ds, r++, st, ['Total', A.total, A.total ? 1 : 0, A.criticos, A.total ? A.criticos / A.total : 0], { forte: true, estilo: k => (k === 2 || k === 4 ? { fmt: '0.0%', bold: true } : k ? { fmt: '#,##0', bold: true } : {}) });
    r++;

    // gráficos nativos: turno, hora e as dimensões principais (os dados ficam nas tabelas desta aba)
    const graficos = [];
    secao(ds, r++, ult, 'Gráficos', 'ligados às tabelas desta planilha');
    const topoG = r - 1;
    // tabela por hora (alimenta o gráfico)
    const inicioG = topoG; r += 17;
    graficos.push({ type: 'col', title: 'Remessas por turno', sheet: "'Dash'", catRef: `$B$${rT}:$B$${fimT}`, valRef: `$F$${rT}:$F$${fimT}`, cats: A.turnos.map(t => t.nome), vals: A.turnos.map(t => t.total), from: { col: 1, row: inicioG + 1 }, to: { col: 5, row: inicioG + 16 } });
    const posHora = { from: { col: 5, row: inicioG + 1 }, to: { col: 13, row: inicioG + 16 } };
    const graficosDim = A.dims.filter(d => d.grafico);
    const linhaDimG = r; r += graficosDim.length ? 18 : 0;

    secao(ds, r++, ult, 'Por hora do dia', 'hora da referência: ' + A.referencia);
    const sh = spansSimples(A.turnos.length);
    cabecalho(ds, r++, sh, ['Hora'].concat(A.turnos.map(t => t.nome), ['Total', '%']));
    const rH = r, comQuando = A.total - A.semQuando;
    A.horas.forEach((t, h) => { const tot = t.reduce((a, b) => a + b, 0); linhaTab(ds, r, sh, [String(h).padStart(2, '0') + 'h'].concat(t, [tot, comQuando ? tot / comQuando : 0]), { zebra: h % 2 === 1, estilo: i => (i === A.turnos.length + 2 ? { fmt: '0.0%' } : i ? { fmt: '#,##0', bold: i === A.turnos.length + 1 } : {}) }); r++; });
    const colTot = sh[A.turnos.length + 1][0];
    graficos.push(Object.assign({ type: 'col', title: 'Remessas por hora', sheet: "'Dash'", catRef: `$B$${rH}:$B$${r - 1}`, valRef: `$${colTot}$${rH}:$${colTot}$${r - 1}`, cats: A.horas.map((_, h) => String(h).padStart(2, '0') + 'h'), vals: A.horas.map(t => t.reduce((a, b) => a + b, 0)) }, posHora));
    r++;

    for (const [k, d] of graficosDim.entries()) {
      const itens = d.itens.slice(0, 15);
      secao(ds, r++, ult, d.titulo, d.itens.length > 15 ? `15 maiores de ${F.nf(d.itens.length)} (todos na aba Dash · Detalhes)` : '');
      const t = tabelaDim(ds, r, A, d, itens); r = t.fim + 1;
      if (k < 2) {
        const cTot = t.spans[A.turnos.length + 2][0], top = itens.slice(0, 10);
        graficos.push({ type: 'bar', title: d.nome + ' · 10 maiores', sheet: "'Dash'", catRef: `$B$${t.primeira}:$B$${t.primeira + top.length - 1}`, valRef: `$${cTot}$${t.primeira}:$${cTot}$${t.primeira + top.length - 1}`, cats: top.map(o => o.chave + (o.extra ? '  ·  ' + o.extra : '')), vals: top.map(o => o.total), from: { col: k ? 7 : 1, row: linhaDimG }, to: { col: k ? 13 : 7, row: linhaDimG + 17 } });
      }
    }

    // ---------- detalhes: tempos e todas as dimensões completas ----------
    faixaTitulo(de, ult, `${A.titulo} · detalhes`, sub);
    r = 6;
    if (A.tempos.length) {
      secao(de, r++, ult, 'Tempo entre as etapas');
      for (const t of A.tempos) {
        de.getRow(r).height = 18; junta(de, 'B' + r, ult + r, `${t.nome}   ·   mediana ${F.dur(t.mediana)}   ·   média ${F.dur(t.media)}   ·   maior ${F.dur(t.maior)}   ·   ${F.nf(t.n)} remessas com os dois horários`, { bold: true, fill: ROSA, indent: 1 }); r++;
        const sp = spansSimples(A.turnos.length);
        cabecalho(de, r, sp, ['Faixa'].concat(A.turnos.map(x => x.nome), ['Total', '%']));
        A.turnos.forEach((x, i) => { de.getCell(sp[i + 1][0] + r).fill = cheio(argb(x.cor)); }); r++;
        t.faixas.forEach((f, i) => { linhaTab(de, r, sp, [f.nome].concat(f.t, [f.total, t.n ? f.total / t.n : 0]), { zebra: i % 2 === 1, estilo: k => (k === A.turnos.length + 2 ? { fmt: '0.0%' } : k ? { fmt: '#,##0', bold: k === A.turnos.length + 1 } : {}) }); r++; });
        r++;
      }
    }
    for (const d of A.dims) {
      secao(de, r++, ult, d.titulo, d.grupos > 3 ? `${F.nf(d.k80)} de ${F.nf(d.grupos)} somam 80% das identificadas` : '');
      r = tabelaDim(de, r, A, d, d.itens).fim + 1;
    }

    // ---------- mapa de calor ----------
    const hm = folha(wb, 'Dia × hora', 'FFE8710A', [2, 14].concat(new Array(24).fill(5.6), [10]));
    faixaTitulo(hm, 'AA', `${A.titulo} · dia × hora`, sub);
    r = 6;
    ['Dia'].concat(Array.from({ length: 24 }, (_, h) => String(h).padStart(2, '0')), ['Total']).forEach((t, i) => put(hm, L2(i + 1) + r, t, { bold: true, color: WHITE, fill: INK, h: 'center', size: 9.5 }));
    r++;
    const mxh = Math.max(1, ...A.dias.flatMap(d => d.h));
    for (const d of A.dias) {
      put(hm, 'B' + r, d.dia.split('-').reverse().join('/'), { bold: true, h: 'center' });
      d.h.forEach((v, h) => { const p = v / mxh; put(hm, L2(h + 2) + r, v || '', { h: 'center', size: 9, fill: v ? calor(p) : FUNDO, color: p > 0.55 ? WHITE : INK }); hm.getCell(L2(h + 2) + r).border = { top: { style: 'thin', color: { argb: WHITE } }, left: { style: 'thin', color: { argb: WHITE } } }; });
      put(hm, 'AA' + r, d.total, { bold: true, h: 'center', fmt: '#,##0' }); r++;
    }
    if (A.semQuando) junta(hm, 'B' + (r + 1), 'AA' + (r + 1), `${F.nf(A.semQuando)} remessa(s) sem horário de referência não aparecem aqui.`, { italic: true, size: 9, color: MUDO });

    // ---------- base ----------
    const cols = A.colunas.concat(A.tempos.map(t => [t.nome + ' (h)', 't:' + t.id]), [['Grupo', 'critico']]);
    const bs = wb.addWorksheet('Base', { views: [{ state: 'frozen', xSplit: 1, ySplit: 1 }], properties: { tabColor: { argb: INK } } });
    bs.addRow(cols.map(c => c[0]));
    const hr = bs.getRow(1); hr.height = 30;
    cols.forEach((c, i) => { const x = hr.getCell(i + 1); x.font = { name: FONTE, bold: true, color: { argb: WHITE } }; x.fill = cheio(INK); x.alignment = { vertical: 'middle', wrapText: true }; bs.getColumn(i + 1).width = c[1] === 'id' ? 20 : /conclusao|janela|comoSaiu|linha|saca|status|cruz|motivo|fonte/.test(c[1]) ? 34 : 18; });
    for (const l of A.linhas) bs.addRow(cols.map(c => (c[1] === 'critico' ? (l.critico ? A.criticoNome : 'demais') : c[1].startsWith('t:') ? (l.t[c[1].slice(2)] === null || l.t[c[1].slice(2)] === undefined ? '' : Math.round(l.t[c[1].slice(2)] * 100) / 100) : c[1] === 'id' || c[1] === 'turno' || c[1] === 'quando' ? l[c[1]] : l.d[c[1]] || '')));
    if (A.linhas.length) bs.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1 + A.linhas.length, column: cols.length } };

    // ---------- como ler ----------
    const cl = folha(wb, 'Como ler', 'FF0F9D75', [2, 38, 110]);
    faixaTitulo(cl, 'C', `${A.titulo} · como ler esta planilha`, sub);
    r = 6;
    const par = (a, b, i) => { put(cl, 'B' + r, a, { bold: true, wrap: true, fill: i % 2 ? FUNDO : undefined, borda: true }); put(cl, 'C' + r, b, { wrap: true, fill: i % 2 ? FUNDO : undefined, borda: true }); cl.getRow(r).height = Math.max(18, Math.max(Math.ceil(String(a).length / 32), Math.ceil(String(b).length / 105)) * 16 + 4); r++; };
    const grupo = (t, itens) => { secao(cl, r++, 'C', t); itens.forEach((x, i) => par(x[0], x[1], i)); r++; };
    grupo('As abas', [['Dash', 'Cartões, leitura dos números, turnos, gráficos e as principais quebras.'], ['Dash · Detalhes', 'Tempo entre as etapas e todas as quebras completas.'], ['Dia × hora', 'Quanto mais escuro, mais remessas naquele dia e hora.'], ['Base', 'Uma linha por remessa, com filtro em todas as colunas.']]);
    grupo('Regra desta análise', [['Horário de referência', A.referencia + '.'], [A.criticoNome, 'Grupo destacado em vermelho nas tabelas.']].concat(A.semTurno ? A.semTurno.motivos.map(m => ['Sem turno: ' + m.nome, m.oQueFazer]) : []));
    grupo('Os cartões', A.cartoes.map(c => [c.nome, F.nf(c.n) + ' · ' + (c.nota || '')]));
    grupo('Colunas da aba Base', A.colunas.map(c => [c[0], F.EXPLICA[c[1]] || 'Dado do JMS.']).concat(A.tempos.map(t => [t.nome + ' (h)', 'Horas entre os dois momentos. Em branco quando falta um deles.']), [['Grupo', 'Separa "' + A.criticoNome + '" das demais.']]));
    grupo('Limites', [['O que o histórico mostra', 'Onde o processo parou de ser registrado, não onde o pacote está fisicamente.'], ['Pessoas', 'Esta planilha não classifica pessoas.']]);

    let buf = await wb.xlsx.writeBuffer();
    if (A.total) buf = await ExpDet.addCharts(JSZip, buf, graficos, 1);
    return { buf, analise: A, graficos: graficos.length };
  }
  const L2 = i => (i < 26 ? L(i) : 'A' + L(i - 26));
  const calor = p => (p > 0.75 ? 'FF8F0B20' : p > 0.55 ? 'FFC8102E' : p > 0.35 ? 'FFE5707F' : p > 0.18 ? 'FFF2A9B2' : 'FFFBDCE0');
  return { gerar };
});
