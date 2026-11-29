'use strict';
/* CGE SORTER DATA: a planilha pronta, com as mesmas abas e colunas da planilha de trabalho, mais um painel de indicadores.
   As contas ficam em fórmulas (com o resultado já gravado) para a planilha continuar conferível no Excel.
   Os gráficos são imagens desenhadas na hora. Precisa de ExcelJS e de sorterdata-core.js. */
(function (root) {
  const S0 = root.SDCORE, C = S0.C, p2 = S0.p2;
  const VERM = 'FFC8102E', ESC = 'FF1F2A37', CINZA = 'FFF1F4F8', BORDA = 'FFDCE3EC';
  const MESES = ['Jan.', 'Fev.', 'Mar.', 'Abr.', 'Mai.', 'Jun.', 'Jul.', 'Ago.', 'Set.', 'Out.', 'Nov.', 'Dez.'];
  const br = (d) => d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4);
  // data do Excel com o mesmo relógio de parede do sorter
  const dataXl = (s) => { const m = /^(\d{4})-(\d\d)-(\d\d)(?: (\d\d):(\d\d)(?::(\d\d))?)?/.exec(s || ''); return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0))) : null; };
  const numero = (s) => (s !== '' && isFinite(Number(s)) ? Number(s) : s);
  const f = (formula, result) => ({ formula, result });
  const borda = { top: { style: 'thin', color: { argb: BORDA } }, bottom: { style: 'thin', color: { argb: BORDA } }, left: { style: 'thin', color: { argb: BORDA } }, right: { style: 'thin', color: { argb: BORDA } } };
  const cor = (argb) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });

  function cabecalho(ws, lin, col, textos) {
    textos.forEach((t, i) => { const c = ws.getCell(lin, col + i); c.value = t; c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = cor(ESC); c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }; c.border = borda; });
  }
  function titulo(ws, texto, ate, sub) {
    ws.mergeCells(1, 2, 1, ate); const c = ws.getCell(1, 2); c.value = texto; c.font = { bold: true, size: 16, color: { argb: 'FFFFFFFF' } }; c.fill = cor(VERM); c.alignment = { vertical: 'middle', indent: 1 }; ws.getRow(1).height = 30;
    if (sub) { ws.mergeCells(2, 2, 2, ate); const s = ws.getCell(2, 2); s.value = sub; s.font = { italic: true, size: 10, color: { argb: 'FF5F6E7C' } }; }
  }
  function celula(ws, lin, col, valor, fmt, negrito) {
    const c = ws.getCell(lin, col); c.value = valor; if (fmt) c.numFmt = fmt; c.border = borda; if (negrito) c.font = { bold: true }; return c;
  }
  const larguras = (ws, l) => l.forEach((w, i) => { ws.getColumn(i + 1).width = w; });
  const barras = (ws, ref, argb) => ws.addConditionalFormatting({ ref, rules: [{ type: 'dataBar', priority: 1, cfvo: [{ type: 'num', value: 0 }, { type: 'max' }], color: { argb } }] });

  // ---------- gráficos (imagens) ----------
  /** colunas com a quantidade em cima e o rótulo embaixo; séries sobrepostas/lado a lado e, se houver, linha de percentual */
  function grafico({ titulo: tit, rotulos, series, linha, largura = 1500, altura = 430, lado }) {
    const cv = document.createElement('canvas'), e = 2; cv.width = largura * e; cv.height = altura * e;
    const g = cv.getContext('2d'); g.scale(e, e); g.fillStyle = '#fff'; g.fillRect(0, 0, largura, altura);
    g.fillStyle = '#1F2A37'; g.font = 'bold 17px Segoe UI, Arial'; g.textAlign = 'left'; g.fillText(tit, 14, 24);
    let lx = largura - 14; g.font = '12px Segoe UI, Arial'; g.textAlign = 'right';
    for (const s of series.concat(linha ? [linha] : []).reverse()) { g.fillStyle = '#334155'; g.fillText(s.nome, lx, 22); lx -= g.measureText(s.nome).width + 6; g.fillStyle = s.cor; g.fillRect(lx - 10, 13, 10, 10); lx -= 26; }
    const x0 = 14, x1 = largura - 14, y0 = linha ? 120 : 52, y1 = altura - 30, n = rotulos.length, passo = (x1 - x0) / Math.max(1, n);
    const mx = Math.max(1, ...series.flatMap((s) => s.v.map((v) => v || 0)));
    const alt = (v) => ((v || 0) / mx) * (y1 - y0 - 18);
    series.forEach((s, k) => {
      const w = lado ? (passo * 0.82) / series.length : passo * 0.72, dx = lado ? passo * 0.09 + k * w : passo * 0.14;
      s.v.forEach((v, i) => { if (v == null) return; g.fillStyle = s.cor; g.fillRect(x0 + i * passo + dx, y1 - alt(v), w - (lado ? 1 : 0), alt(v)); });
    });
    g.textAlign = 'center';
    rotulos.forEach((r, i) => {
      const cx = x0 + i * passo + passo / 2;
      g.fillStyle = '#475569'; g.font = '11px Segoe UI, Arial'; g.fillText(r, cx, y1 + 16);
      const v = series[0].v[i];
      if (v != null) { g.fillStyle = '#111827'; g.font = 'bold ' + (passo < 55 ? 9.5 : 11) + 'px Segoe UI, Arial'; g.fillText(Math.round(v).toLocaleString('pt-BR'), cx, y1 - Math.max(...series.map((s) => alt(s.v[i]))) - 5); }
    });
    g.strokeStyle = '#CBD5E1'; g.beginPath(); g.moveTo(x0, y1 + 0.5); g.lineTo(x1, y1 + 0.5); g.stroke();
    if (linha) {
      // faixa própria acima das colunas, para os percentuais não se misturarem com as quantidades
      const vals = linha.v.filter((v) => v != null), mn = vals.length ? Math.min(...vals) : 0, ma = vals.length ? Math.max(...vals) : 1;
      const py = (v) => 98 - (ma > mn ? ((v - mn) / (ma - mn)) * 40 : 20);
      g.strokeStyle = linha.cor; g.lineWidth = 2; g.beginPath(); let aberto = false;
      linha.v.forEach((v, i) => { if (v == null) { aberto = false; return; } const x = x0 + i * passo + passo / 2; if (aberto) g.lineTo(x, py(v)); else g.moveTo(x, py(v)); aberto = true; });
      g.stroke();
      linha.v.forEach((v, i) => { if (v == null) return; const x = x0 + i * passo + passo / 2; g.fillStyle = linha.cor; g.beginPath(); g.arc(x, py(v), 2.6, 0, 7); g.fill(); g.font = 'bold ' + (passo < 55 ? 9.5 : 11) + 'px Segoe UI, Arial'; g.fillText(linha.rot(v), x, py(v) - 7); });
    }
    return { base64: cv.toDataURL('image/png'), largura, altura };
  }
  function imagem(wb, ws, g, col, lin, larguraPx) {
    const id = wb.addImage({ base64: g.base64, extension: 'png' }), w = larguraPx || g.largura;
    ws.addImage(id, { tl: { col, row: lin }, ext: { width: w, height: (w * g.altura) / g.largura } });
  }

  async function montar({ dia, dias, rej, recorte }) {
    const wb = new root.ExcelJS.Workbook(); wb.creator = 'Painel CGE'; wb.created = new Date();
    wb.calcProperties.fullCalcOnLoad = true;
    // com horas escolhidas, o painel e as abas do dia valem só para elas; o histórico por dia continua inteiro
    const g = dias[dia], v = recorte ? recorte.d : g, sel = new Set(recorte ? recorte.horas : Array.from({ length: 24 }, (_, h) => h));
    const rotSel = recorte ? S0.rotuloHoras(recorte.horas) : '', doDiaTxt = br(dia) + (recorte ? ' · ' + rotSel : '');
    const x = S0.indicadores(v), rj = S0.rejeitos(rej.linhas), mes = dia.slice(0, 7);
    const horas = v.horas, horasDia = g.horas, rot = Array.from({ length: 24 }, (_, h) => p2(h) + 'h');
    const col = (i) => horas.map((h) => (h ? h[i] : null));
    // histórico de produção: o mês anterior e o mês do dia escolhido, até ele
    const ini = new Date(Date.UTC(+mes.slice(0, 4), +mes.slice(5, 7) - 2, 1)).toISOString().slice(0, 10);
    const historico = Object.keys(dias).filter((d) => d >= ini && d <= dia && dias[d].resumo && dias[d].resumo.total).sort();
    const prod = historico.flatMap((d) => dias[d].horas.map((h, i) => ({ d, i, h })));
    const nP = prod.length + 1, nE = rj.block.length + 1, nS = rj.plano.length + 1;

    // as abas são criadas na ordem de leitura; o Painel vem primeiro
    const painel = wb.addWorksheet('PAINEL', { views: [{ showGridLines: false }] });
    const pd = wb.addWorksheet('PRODUCAO DATA', { views: [{ state: 'frozen', ySplit: 1 }] });
    const chart = wb.addWorksheet('PRODUCAO CHART', { views: [{ showGridLines: false }] });
    const ed = wb.addWorksheet('ERRO CANAIS DATA', { views: [{ state: 'frozen', ySplit: 1 }] });
    const el = wb.addWorksheet('ERRO CANAIS LIST', { views: [{ showGridLines: false }] });
    const sd = wb.addWorksheet('SEMPLANEJAMENTO DATA', { views: [{ state: 'frozen', ySplit: 1 }] });
    const sp = wb.addWorksheet('SEMPLANEJAMENTO', { views: [{ showGridLines: false }] });
    const pk = wb.addWorksheet('PRODUCAO', { views: [{ state: 'frozen', ySplit: 1 }] });
    const como = wb.addWorksheet('COMO LER', { views: [{ showGridLines: false }] });

    // ---------- PRODUCAO DATA ----------
    cabecalho(pd, 1, 1, ['DATA', 'HORA', 'TOTAL', 'APROVEITADO', '% APROVEITAMENTO', 'LINHA 1', 'LINHA 2', 'CHECK TOTAL', 'VALIDAÇÃO']);
    prod.forEach((p, k) => {
      const r = k + 2, h = p.h;
      pd.getRow(r).values = [dataXl(p.d), p.i, h ? h[0] : null, h ? h[1] : null, f(`IFERROR(D${r}/C${r},"no data")`, h && h[0] ? h[1] / h[0] : 'no data'), h ? h[2] : null, h ? h[3] : null, f(`G${r}+F${r}`, h ? h[2] + h[3] : 0), f(`C${r}-D${r}`, h ? h[0] - h[1] : 0)];
    });
    larguras(pd, [13, 7, 11, 14, 18, 11, 11, 14, 12]);
    pd.getColumn(1).numFmt = 'dd/mm/yyyy'; pd.getColumn(5).numFmt = '0.00%'; [3, 4, 6, 7, 8, 9].forEach((c) => { pd.getColumn(c).numFmt = '#,##0'; });
    pd.autoFilter = { from: 'A1', to: { row: nP, column: 9 } };

    // ---------- PRODUCAO CHART (a data pode ser trocada em C6) ----------
    titulo(chart, 'CGE - RELATÓRIO DE PRODUÇÃO [ 生产力报告 ]', 9, 'Troque a data em C6 e a tabela recalcula sozinha. NO PAINEL: 1 = a hora entra nos turnos do PAINEL. Os gráficos são de ' + doDiaTxt + '.');
    celula(chart, 6, 2, 'Data', null, true); const cd = celula(chart, 6, 3, dataXl(dia), 'dd/mm/yyyy', true); cd.fill = cor('FFFFF2CC');
    cabecalho(chart, 8, 2, ['HH', 'PROCESSADO', 'APROVEITADO', '% APROVEITAMENTO', 'LINHA 1', 'LINHA 2', 'REJEITOS', 'NO PAINEL']);
    const soma = (letra, r) => `SUMIFS('PRODUCAO DATA'!$${letra}$2:$${letra}$${nP},'PRODUCAO DATA'!$A$2:$A$${nP},$C$6,'PRODUCAO DATA'!$B$2:$B$${nP},$B${r})`;
    for (let i = 0; i < 24; i++) {
      const r = 9 + i, h = horasDia[i] || [0, 0, 0, 0, 0];
      const marca = celula(chart, r, 9, sel.has(i) ? 1 : 0, '0'); marca.alignment = { horizontal: 'center' }; marca.fill = cor('FFFFF2CC');
      celula(chart, r, 2, i, '00"h"', true); celula(chart, r, 3, f(soma('C', r), h[0]), '#,##0'); celula(chart, r, 4, f(soma('D', r), h[1]), '#,##0');
      celula(chart, r, 5, f(`IFERROR(D${r}/C${r},"-")`, h[0] ? h[1] / h[0] : '-'), '0.00%'); celula(chart, r, 6, f(soma('F', r), h[2]), '#,##0'); celula(chart, r, 7, f(soma('G', r), h[3]), '#,##0'); celula(chart, r, 8, f(soma('I', r), h[0] - h[1]), '#,##0');
    }
    const sh = S0.somarHoras(horasDia);
    celula(chart, 33, 2, 'TOTAL', null, true);
    [['C', sh.total], ['D', sh.aprov]].forEach(([L, v], k) => celula(chart, 33, 3 + k, f(`SUM(${L}9:${L}32)`, v), '#,##0', true));
    celula(chart, 33, 5, f('IFERROR(D33/C33,"-")', sh.pct == null ? '-' : sh.pct), '0.00%', true);
    [['F', sh.l1], ['G', sh.l2], ['H', sh.total - sh.aprov]].forEach(([L, v], k) => celula(chart, 33, 6 + k, f(`SUM(${L}9:${L}32)`, v), '#,##0', true));
    larguras(chart, [2, 10, 15, 15, 19, 12, 12, 12, 12]);
    barras(chart, 'C9:C32', 'FFC8102E'); barras(chart, 'D9:D32', 'FF64748B');
    const gHH = grafico({ titulo: `H/H PRODUÇÃO [ 每小时产量 ] · ${doDiaTxt}`, rotulos: rot, lado: true, series: [{ nome: 'Processado', cor: '#C8102E', v: col(0) }, { nome: 'Aproveitado', cor: '#94A3B8', v: col(1) }], linha: { nome: 'Aproveitamento', cor: '#15803D', v: horas.map((h) => (h && h[0] ? h[1] / h[0] : null)), rot: (v) => (v * 100).toFixed(1).replace('.', ',') + '%' } });
    const gLin = grafico({ titulo: `PRODUÇÃO POR LINHA [ 各生产线产量 ] · ${doDiaTxt}`, rotulos: rot, lado: true, altura: 330, series: [{ nome: 'Linha 1', cor: '#1D4ED8', v: col(2) }, { nome: 'Linha 2', cor: '#F59E0B', v: col(3) }] });
    imagem(wb, chart, gHH, 1, 35, 1150); imagem(wb, chart, gLin, 1, 53, 1150);

    // ---------- ERRO CANAIS DATA ----------
    const CAB = ['No.', 'Waybill No.', 'Induction No.', 'Discharge Chute', 'chute list', 'feeding time', 'discharge time', 'Tray No', 'weight', 'Exception message', 'Package Number', 'Code1', 'Code2', 'Code3'];
    const base = (l, k) => [k + 1, l[C.pedido], numero(l[C.inducao]), numero(l[C.saida]), numero(l[C.lista]), dataXl(l[C.alim]), dataXl(l[C.desc]), numero(l[C.bandeja]), numero(l[C.peso]), l[C.exc], l[C.pacote], l[C.c1], l[C.c2], numero(l[C.c3])];
    const formatos = (ws) => { ws.getColumn(2).numFmt = '@'; ws.getColumn(6).numFmt = 'dd/mm/yyyy hh:mm:ss'; ws.getColumn(7).numFmt = 'dd/mm/yyyy hh:mm:ss'; ws.getColumn(9).numFmt = '0.00'; };
    cabecalho(ed, 1, 1, CAB.concat(['SEG', 'DIA', 'MÊS', 'HORA']));
    rj.block.forEach((l, k) => {
      const r = k + 2, a = l[C.alim];
      ed.getRow(r).values = base(l, k).concat([f(`IF(OR(L${r}="MG",L${r}="MG1"),M${r},L${r})`, /^MG1?$/i.test(l[C.c1]) ? l[C.c2] : l[C.c1]), a.slice(8, 10), a ? `${MESES[+a.slice(5, 7) - 1]}/${a.slice(2, 4)}` : '', a.slice(11, 13)]);
    });
    larguras(ed, [7, 20, 12, 15, 10, 19, 19, 8, 8, 18, 15, 8, 11, 8, 12, 5, 9, 6]); formatos(ed);
    ed.autoFilter = { from: 'A1', to: { row: Math.max(2, nE), column: 18 } };

    // ---------- ERRO CANAIS LIST ----------
    titulo(el, `CANAIS COM ERRO · CHUTE BLOCK · ${doDiaTxt}`, 12, 'Quantidades por CONT.SE sobre a aba ERRO CANAIS DATA; % e acumulado formam o Pareto.');
    const lista = (c0, cab, pares, letra) => {
      const total = rj.block.length, p = S0.pareto(pares), ult = 6 + p.length - 1, A = el.getColumn(c0).letter, N = el.getColumn(c0 + 1).letter, P = el.getColumn(c0 + 2).letter;
      cabecalho(el, 5, c0, [cab, 'PACOTES', '%', '% ACUMULADO']);
      p.forEach((q, i) => {
        const r = 6 + i;
        celula(el, r, c0, cab === 'SAÍDA' ? numero(q[0]) : q[0]);
        // rótulo que o CONT.SE não consegue casar (vazio) fica com o valor pronto
        celula(el, r, c0 + 1, q[0] === 'Sem Informação' || q[0] === 'sem saída' ? q[1] : f(`COUNTIF('ERRO CANAIS DATA'!$${letra}$2:$${letra}$${Math.max(2, nE)},${A}${r})`, q[1]), '#,##0', true);
        celula(el, r, c0 + 2, f(`IFERROR(${N}${r}/SUM($${N}$6:$${N}$${ult}),0)`, q[2]), '0.0%');
        celula(el, r, c0 + 3, f(`SUM($${P}$6:${P}${r})`, q[3]), '0.0%');
      });
      el.getCell(3, c0).value = p.length ? `${cab === 'SAÍDA' ? 'SAÍDA OFENSORA' : 'ROTA OFENSORA'}: ${p[0][0]} com ${p[0][1]} pacotes` : 'Sem Chute block no dia';
      el.getCell(3, c0).font = { bold: true, size: 13, color: { argb: VERM } };
      el.getCell(4, c0).value = `${p.length} ${cab === 'SAÍDA' ? 'saídas' : 'rotas'} · ${total} pacotes`;
      if (p.length) barras(el, `${N}6:${N}${ult}`, 'FFC8102E');
    };
    lista(2, 'ROTA (SEG)', rj.rotas, 'O'); lista(7, 'SAÍDA', rj.saidas, 'E');
    larguras(el, [2, 18, 11, 9, 14, 3, 12, 11, 9, 14, 3, 3]);
    const top = (pares) => pares.slice(0, 25);
    const par = (tit, pares) => { const p = S0.pareto(pares).slice(0, 25); return grafico({ titulo: tit, rotulos: p.map((q) => String(q[0]).slice(0, 9)), altura: 420, series: [{ nome: 'Pacotes', cor: '#C8102E', v: top(pares).map((q) => q[1]) }], linha: { nome: '% acumulado', cor: '#1D4ED8', v: p.map((q) => q[3]), rot: (v) => Math.round(v * 100) + '%' } }); };
    if (rj.block.length) { imagem(wb, el, par(`PARETO · REJEITO POR SAÍDA (25 maiores) · ${doDiaTxt}`, rj.saidas), 12, 2, 1100); imagem(wb, el, par(`PARETO · REJEITO POR ROTA (25 maiores) · ${doDiaTxt}`, rj.rotas), 12, 20, 1100); }

    // ---------- SEM PLANEJAMENTO ----------
    cabecalho(sd, 1, 1, CAB.concat(['Segmento', 'DATA', 'HH']));
    rj.plano.forEach((l, k) => {
      const r = k + 2;
      sd.getRow(r).values = base(l, k).concat([f(`IF(OR(L${r}="",M${r}=""),"Sem Informação",IF(OR(L${r}="MG1",L${r}="MG"),M${r},L${r}))`, S0.segPlano(l)), dataXl(l[C.alim].slice(0, 10)), l[C.alim].slice(11, 13)]);
    });
    larguras(sd, [7, 20, 12, 15, 10, 19, 19, 8, 8, 18, 15, 8, 11, 8, 16, 12, 5]); formatos(sd); sd.getColumn(16).numFmt = 'dd/mm/yyyy';
    sd.autoFilter = { from: 'A1', to: { row: Math.max(2, nS), column: 17 } };
    titulo(sp, `Rotas Sem Cadastro - Sorter · ${doDiaTxt}`, 5, '996: sem plano de triagem · 995: sem código de triagem');
    celula(sp, 4, 2, 'TOTAL', null, true);
    celula(sp, 4, 3, f(`SUM(C6:C${5 + Math.max(1, rj.semCadastro.length)})`, rj.plano.length), '#,##0', true);
    cabecalho(sp, 5, 2, ['SEGMENTO', 'PACOTES', '%']);
    rj.semCadastro.forEach((q, i) => {
      const r = 6 + i;
      celula(sp, r, 2, q[0]); celula(sp, r, 3, f(`COUNTIF('SEMPLANEJAMENTO DATA'!$O$2:$O$${Math.max(2, nS)},B${r})`, q[1]), '#,##0', true); celula(sp, r, 4, f(`IFERROR(C${r}/$C$4,0)`, rj.plano.length ? q[1] / rj.plano.length : 0), '0.0%');
    });
    if (rj.semCadastro.length) barras(sp, `C6:C${5 + rj.semCadastro.length}`, 'FFC8102E');
    larguras(sp, [2, 24, 12, 10, 2]);

    // ---------- PRODUCAO (pico por indução) ----------
    cabecalho(pk, 1, 1, ['Induction No.', 'Peak Count', 'Hourly efficiency', 'Peak Time', 'HH', 'DATA']);
    (v.picos || []).forEach((p, i) => { pk.getRow(i + 2).values = [p.inducao, p.pico, p.pico, `${dia} ${p2(p.hora)}:00 ~ ${dia} ${p2(p.hora)}:59`, p2(p.hora), dataXl(dia)]; });
    larguras(pk, [14, 12, 18, 38, 5, 13]); pk.getColumn(6).numFmt = 'dd/mm/yyyy'; pk.getColumn(2).numFmt = '#,##0'; pk.getColumn(3).numFmt = '#,##0';
    if ((v.picos || []).length) barras(pk, `B2:B${v.picos.length + 1}`, 'FF1D4ED8');

    // ---------- PAINEL ----------
    titulo(painel, `CGE SORTER DATA · ${doDiaTxt}`, 13, `${recorte ? 'SÓ AS HORAS ESCOLHIDAS · ' : ''}Gerado em ${new Date().toLocaleString('pt-BR')} direto do servidor do sorter · rejeitos lidos em ${br(rej.lidoEm.slice(0, 10))} às ${rej.lidoEm.slice(11, 16)}${rej.completo ? '' : ` · PARCIAL: ${rej.linhas.length} de ${rej.total} rejeitos`}`);
    const kpi = [['PROCESSADO', x.total, '#,##0'], ['APROVEITADO', x.aprov, '#,##0'], ['APROVEITAMENTO', x.pct, '0.00%'], ['REJEITOS', x.rej, '#,##0'], ['CHUTE BLOCK', f(`COUNTA('ERRO CANAIS DATA'!J2:J${Math.max(2, nE)})`, rj.block.length), '#,##0'], ['SEM CADASTRO', f('SEMPLANEJAMENTO!C4', rj.plano.length), '#,##0']];
    kpi.forEach(([n, v, fmt], i) => {
      const c = 2 + i * 2; painel.mergeCells(4, c, 4, c + 1); painel.mergeCells(5, c, 5, c + 1);
      const a = painel.getCell(4, c); a.value = n; a.font = { bold: true, size: 9, color: { argb: 'FF5F6E7C' } }; a.fill = cor(CINZA); a.alignment = { horizontal: 'center' };
      const b = painel.getCell(5, c); b.value = v; b.numFmt = fmt; b.font = { bold: true, size: 20, color: { argb: i === 0 || i >= 3 ? VERM : ESC } }; b.fill = cor(CINZA); b.alignment = { horizontal: 'center', vertical: 'middle' };
    });
    painel.getRow(5).height = 34;
    cabecalho(painel, 7, 2, ['TURNO', 'PROCESSADO', 'APROVEITADO', '% APROV.', 'REJEITOS', 'HORAS C/ VOLUME', 'MÉDIA/HORA', 'LINHA 1', 'LINHA 2']);
    const horasTurno = { T1: [[15, 22]], T2: [[23, 30]], T3: [[9, 14], [31, 32]] };
    x.turnos.forEach((t, i) => {
      const r = 8 + i, S = (L) => horasTurno[t.t].map(([a, b]) => `SUMPRODUCT('PRODUCAO CHART'!${L}${a}:${L}${b},'PRODUCAO CHART'!I${a}:I${b})`).join('+');
      celula(painel, r, 2, t.t, null, true); celula(painel, r, 3, f(S('C'), t.total), '#,##0'); celula(painel, r, 4, f(S('D'), t.aprov), '#,##0'); celula(painel, r, 5, f(`IFERROR(D${r}/C${r},0)`, t.pct || 0), '0.00%', true); celula(painel, r, 6, f(S('H'), t.total - t.aprov), '#,##0');
      celula(painel, r, 7, t.comVolume, '0'); celula(painel, r, 8, f(`IFERROR(C${r}/G${r},0)`, t.media || 0), '#,##0'); celula(painel, r, 9, f(S('F'), t.l1), '#,##0'); celula(painel, r, 10, f(S('G'), t.l2), '#,##0');
    });
    const frase = (i, t) => { painel.mergeCells(12 + i, 2, 12 + i, 13); const c = painel.getCell(12 + i, 2); c.value = t; c.font = { size: 11 }; };
    const n = (v) => Math.round(v).toLocaleString('pt-BR');
    [x.pico && `Pico de produção: ${n(x.pico.v)} pacotes às ${p2(x.pico.h)}h · média de ${n(x.media)} por hora com volume (${x.comVolume} hora(s)).`,
      x.pior && `Pior hora de aproveitamento: ${p2(x.pior.h)}h com ${(x.pior.v * 100).toFixed(2).replace('.', ',')}% · melhor: ${p2(x.melhor.h)}h com ${(x.melhor.v * 100).toFixed(2).replace('.', ',')}%.`,
      rj.rotas.length && `Rota ofensora de Chute block: ${rj.rotas[0][0]} (${n(rj.rotas[0][1])} pacotes) · saída ofensora: ${rj.saidas[0][0]} (${n(rj.saidas[0][1])} pacotes).`,
      rj.semCadastro.length && `Maior falta de cadastro: ${rj.semCadastro.slice(0, 3).map((q) => `${q[0]} (${n(q[1])})`).join(', ')}.`,
      x.difHoras && `Conferência: a soma das horas (${n(x.somaHoras)}) difere do relatório do ${recorte ? 'período' : 'dia'} (${n(x.total)}) em ${n(Math.abs(x.difHoras))} no próprio servidor do sorter.`].filter(Boolean).forEach((t, i) => frase(i, t));
    larguras(painel, [2, 13, 13, 13, 11, 11, 15, 13, 11, 11, 11, 11, 11]);
    imagem(wb, painel, gHH, 1, 17, 1100);
    const doMes = historico.filter((d) => d.startsWith(mes)), I = doMes.map((d) => S0.indicadores(dias[d]));
    imagem(wb, painel, grafico({ titulo: `DIA A DIA DO MÊS · processado e aproveitamento`, rotulos: doMes.map((d) => d.slice(8)), altura: 380, series: [{ nome: 'Processado', cor: '#334155', v: I.map((i) => i.total) }], linha: { nome: 'Aproveitamento', cor: '#15803D', v: I.map((i) => i.pct), rot: (v) => (v * 100).toFixed(1).replace('.', ',') + '%' } }), 1, 37, 1100);

    // ---------- COMO LER ----------
    titulo(como, 'COMO LER ESTA PLANILHA', 3);
    cabecalho(como, 3, 2, ['PONTO', 'EXPLICAÇÃO']);
    [...(recorte ? [['Recorte', `Esta planilha foi gerada só com as horas fechadas ${rotSel}: painel, canais com erro, sem cadastro, pico por indução e gráficos do dia. PRODUCAO DATA e o dia a dia do mês continuam com os dias inteiros.`]] : []), ['PAINEL', 'Indicadores do dia, turnos (T1 06h–14h, T2 14h–22h, T3 00h–06h e 22h–24h), destaques e gráficos. Processado, aproveitado e rejeitos são do relatório do dia inteiro do sorter; a tabela de turnos soma as horas.'],
      ['PRODUCAO DATA', `Uma linha por dia e hora: TOTAL = triado, APROVEITADO = válidos, LINHA 1 e LINHA 2. Dias presentes: ${historico.length} (de ${br(historico[0])} a ${br(historico[historico.length - 1])}). VALIDAÇÃO = TOTAL − APROVEITADO. Hora em branco = o servidor não devolveu a hora.`],
      ['PRODUCAO CHART', 'Tabela por hora ligada à PRODUCAO DATA: troque a data em C6. As imagens dos gráficos são do dia gerado.'],
      ['ERRO CANAIS DATA', 'Pacotes com Chute block no dia, um por linha, direto do rastreio (Trace) do sorter. SEG = Code2 quando Code1 é MG ou MG1; senão Code1.'],
      ['ERRO CANAIS LIST', 'Contagem por rota e por saída, com Pareto.'],
      ['SEMPLANEJAMENTO', 'Pacotes rejeitados por falta de cadastro: 996 (sem plano) e 995 (sem código). Quando falta Code1 ou Code2 o segmento é "Sem Informação".'],
      ['PRODUCAO', 'Pico de cada indução: a maior hora do dia no relatório por indução.'],
      ['Origem', 'Tudo lido do servidor do sorter, somente consulta. Nada é digitado à mão.']].forEach(([a, b], i) => { celula(como, 4 + i, 2, a, null, true).alignment = { vertical: 'top' }; celula(como, 4 + i, 3, b).alignment = { wrapText: true, vertical: 'top' }; como.getRow(4 + i).height = 34; });
    larguras(como, [2, 24, 120]);

    [painel, chart, el, sp, como].forEach((ws) => { ws.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 }; });
    return wb;
  }

  async function gerar(dados) {
    const wb = await montar(dados), bytes = await wb.xlsx.writeBuffer(), trechos = dados.recorte ? '_' + S0.blocos(dados.recorte.horas).map(([a, b]) => (a === b ? p2(a) + 'h' : p2(a) + 'h-' + p2(b) + 'h')).join('_') : '', nome = `CGE_SORTER_DATA_${dados.dia}${trechos}.xlsx`;
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    const a = document.createElement('a'); a.href = url; a.download = nome; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return { nome, tamanho: bytes.byteLength };
  }
  root.SDXLSX = { montar, gerar };
})(window);
