// Abas extras da planilha (a aba "Planilha1" original permanece idêntica e em primeiro lugar).
(function (root) {
  const FONT = 'Segoe UI';
  const ARGB = { head: 'FF1E2A38', title: 'FFC8102E', soft: 'FFF4F6F9', DESCARREGADO: 'FFD9F2E3', DESCARREGANDO: 'FFD9F2E3', 'NO PATIO': 'FFDCE8FF', 'EM TRANSITO': 'FFFEF3C7', CARREGADA: 'FFE8E0FF', 'SEM CARREGAMENTO': 'FFF4F6F9', bad: 'FFFDE2E2', warn: 'FFFFF3B0', ok: 'FFD9F2E3' };
  const LBL = { DESCARREGADO: 'Descarregado', DESCARREGANDO: 'Descarregando', 'NO PATIO': 'No pátio', 'EM TRANSITO': 'Em trânsito', CARREGADA: 'Ainda na origem', 'SEM CARREGAMENTO': 'Sem carga' };
  const DT = 'dd/mm/yyyy hh:mm', HM = 'hh:mm';
  const thin = { style: 'thin', color: { argb: 'FFD5DCE5' } };
  const box = { top: thin, left: thin, bottom: thin, right: thin };

  function sheet(wb, name, cols, rows, opt = {}) {
    const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: opt.title ? 2 : 1, xSplit: opt.freezeCols || 0, showGridLines: false }], properties: { tabColor: { argb: opt.tab || 'FFC8102E' } } });
    cols.forEach((c, i) => { ws.getColumn(i + 1).width = c.w || 14; });
    let r0 = 1;
    if (opt.title) {
      ws.mergeCells(1, 1, 1, cols.length);
      const t = ws.getCell(1, 1); t.value = opt.title; t.font = { name: FONT, size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
      t.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ARGB.title } }; t.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
      ws.getRow(1).height = 24; r0 = 2;
    }
    const h = ws.getRow(r0);
    cols.forEach((c, i) => {
      const cell = h.getCell(i + 1); cell.value = c.h;
      cell.font = { name: FONT, size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ARGB.head } };
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; cell.border = box;
    });
    h.height = 32;
    rows.forEach((row, ri) => {
      const wr = ws.getRow(r0 + 1 + ri);
      cols.forEach((c, i) => {
        const cell = wr.getCell(i + 1), v = row[i];
        cell.value = v === undefined || v === '' ? null : v;
        cell.font = { name: FONT, size: 10, bold: !!c.b };
        cell.border = box;
        cell.alignment = { vertical: 'middle', horizontal: c.al || (typeof v === 'number' || v instanceof Date ? 'center' : 'left'), wrapText: !!c.wrap };
        if (c.fmt) cell.numFmt = c.fmt;
        if (c.fill) { const f = c.fill(v, row); if (f) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: f } }; }
        else if (ri % 2) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ARGB.soft } };
      });
    });
    if (rows.length) ws.autoFilter = { from: { row: r0, column: 1 }, to: { row: r0, column: cols.length } };
    return ws;
  }

  const wd = (s) => root.JMS_CORE.wallDate(s);
  const dd = (d) => (d instanceof Date ? d : d || null);
  const min = (v) => (v == null || !isFinite(v) ? null : Math.round(v));

  /* ---------- PAINEL: exatamente o que os cartões da tela mostram + conciliação com a Planilha1 ----------
     O painel mostra a CARTEIRA DO DIA (previsao/carteira.js): previsto = descarregado (bipe a bipe) + pendente, contando também os veículos fora da
     lista do dia (atrasados, adiantados, antigos que ainda descarregam). A Planilha1 é a conta por viagem planejada. Esta aba traz os dois, lado a lado. */
  function addPainel(wb, A, ctx) {
    const { day, base } = ctx, P = ctx.painel || {}, car = P.car || {}, [, m, d] = day.split('-'), ddmm = `${d}/${m}`;
    const KS = ['DIA', 'T1', 'T2', 'T3'], ROW = { T1: 3, T2: 4, T3: 5, DIA: 6 };   // linhas do resumo da Planilha1 (M3:P6)
    const usa = !!car.DIA, CT = root.CARTEIRA || { GRUPOS: [], ONDE: [] };
    const p1 = wb.getWorksheet('Planilha1');
    const val = (c) => { const x = p1 && p1.getCell(c).value; return x && typeof x === 'object' && 'result' in x ? Number(x.result) || 0 : (Number(x) || 0); };
    const S0 = (k) => A.scopes[k];
    const fonte = usa ? 'Carteira do dia: VOLUME PREVISTO = DESCARREGADO (bipe a bipe) + PENDENTE'
      : P.lendo ? 'O painel ainda estava lendo os bipes de descarga ("carregando…"): os números abaixo são os do plano das viagens'
        : 'O painel está sem a leitura bipe a bipe: os cartões mostram o plano das viagens (mesma conta do Resumo)';
    const C = (k) => car[k];
    const rows = [], at = {};   // at[chave] = número da linha na aba (título + cabeçalho = 2)
    const linha = (nome, vals, nota, chave) => { rows.push([nome, ...vals, nota || '']); if (chave) at[chave] = rows.length + 2; return rows.length + 2; };
    const sec = (t) => rows.push([t, '', '', '', '', '']);
    const por = (fn) => KS.map(fn);
    const fp = (f, r) => ({ formula: f, result: r });

    sec('1 · O QUE OS CARTÕES DO PAINEL MOSTRAM');
    linha('Volume previsto (pacotes)', por((k) => (usa ? C(k).previsto : S0(k).vol)), usa ? 'Cartão "Volume previsto". Soma de: descarregado bipe a bipe + pendente de todos os veículos da carteira do dia.' : 'Cartão "Volume previsto": soma do volume (digitalizações de carregamento) das viagens com chegada planejada no dia.', 'prev');
    linha('Descarregado, bipe a bipe (pacotes)', por((k) => (usa ? C(k).recebido : S0(k).descBipe)), usa ? 'Cartão "Descarregado". Todos os bipes de descarga feitos no dia na base, em qualquer veículo (inclui os fora da lista do dia).' : 'Cartão "Descarregado": viagens encerradas (menos as com diferença) + o já bipado nas que estão descarregando.', 'rec');
    const r1 = at.prev, r2 = at.rec;
    linha('Pendente de descarga (pacotes)', por((k, i) => fp(`${'BCDE'[i]}${r1}-${'BCDE'[i]}${r2}`, usa ? C(k).falta : S0(k).vol - S0(k).descBipe)), 'Cartão "Pendentes" = previsto − descarregado.', 'pend');
    linha('% descarregado', por((k, i) => fp(`IF(${'BCDE'[i]}${r1}>0,${'BCDE'[i]}${r2}/${'BCDE'[i]}${r1},"")`, (usa ? C(k).previsto : S0(k).vol) ? (usa ? C(k).recebido : S0(k).descBipe) / (usa ? C(k).previsto : S0(k).vol) : null)), 'Descarregado ÷ previsto.', 'pct');
    linha(usa ? 'Veículos na conta' : 'Viagens na conta', por((k) => (usa ? C(k).veiculos : S0(k).n)), usa ? 'Veículos que entram na carteira do dia (lista do dia + fora da lista que descarregaram ou ainda têm carga a descarregar).' : 'Viagens do dia com número.', 'vei');
    if (usa) {
      linha('Conta fecha? (previsto = descarregado + pendente e descarregado = contador)', por((k) => (C(k).confere ? 'Sim' : 'NÃO CONFERE')), 'Verificação interna do painel.', 'conf');
      sec('   Onde está o que falta descarregar (cartões "Pendentes" e "Em trânsito")');
      for (const [key, nome] of CT.ONDE) { linha(`Pendente · ${nome} (pacotes)`, por((k) => C(k).onde[key].falta)); linha(`Pendente · ${nome} (veículos)`, por((k) => C(k).onde[key].veiculos)); }
      linha('Pendente sem previsão real de chegada (pacotes)', por((k) => C(k).semPrevisao.falta), 'Ainda não chegaram e não há previsão do Techis / sistema JMS / rota: só o horário planejado.');
      sec('   De onde vem o volume (grupos da carteira)');
      for (const [key, nome] of CT.GRUPOS) { linha(`${nome} · veículos`, por((k) => C(k).grupos[key].veiculos)); linha(`${nome} · volume (descarregado + pendente)`, por((k) => C(k).grupos[key].total)); }
    } else {
      sec('   Situação das viagens (plano)');
      for (const st of ['DESCARREGADO', 'DESCARREGANDO', 'NO PATIO', 'EM TRANSITO', 'CARREGADA', 'SEM CARREGAMENTO']) linha(`${LBL[st]} (pacotes)`, por((k) => S0(k).byStatus[st].vol));
    }

    // ---- conciliação com a Planilha1
    let rIni = null;
    if (usa) {
      sec('2 · CONCILIAÇÃO: PLANILHA1 × PAINEL (por que os números podem ser diferentes)');
      const dentro = (k, f) => C(k).linhas.filter(f);
      const soma = (l, fn) => l.reduce((a, x) => a + fn(x), 0);
      const fora = (x) => !x.noPainel;
      const cEl = (i) => 'BCDE'[i];
      const pl1 = (col, k) => fp(`Planilha1!${col}${ROW[k]}`, val(`${col}${ROW[k]}`));
      // volume previsto
      const a = linha('Volume previsto na Planilha1 (VOLUME REAL)', por((k) => pl1('N', k)), 'Soma do volume das viagens da lista do dia (aba Planilha1, coluna QTD PREVISTA).', 'c1');
      const b = linha('(+) Veículos que o painel conta e a Planilha1 não tem (fora da lista do dia)', por((k) => soma(dentro(k, fora), (x) => x.total)), 'Descarregaram hoje (ou ainda têm carga a descarregar) mas não são viagens planejadas para o dia: atrasados, adiantados e antigos. Estão na aba "Painel · veículos".', 'c2');
      const c = linha('(±) Ajuste nas viagens da lista: bipe acima da carga ou bipe em outro turno', por((k) => soma(dentro(k, (x) => x.noPainel), (x) => x.total - x.carga)), 'Previsto do painel = descarregado + pendente; se bipou mais que a carga informada, ou bipou num turno diferente do planejado, o previsto muda.', 'c3');
      const o = linha('(±) Outras diferenças (deve ser 0)', por((k, i) => fp(`${cEl(i)}${at.c1}*0+${soma(dentro(k, (x) => x.noPainel), (x) => x.carga) - val(`N${ROW[k]}`)}`, soma(dentro(k, (x) => x.noPainel), (x) => x.carga) - val(`N${ROW[k]}`))), 'Se não for 0: a Planilha1 e o painel têm cargas diferentes para a mesma viagem (confira a aba "Qualidade dos dados").', 'c4');
      linha('(=) Volume previsto calculado', por((k, i) => fp(`${cEl(i)}${a}+${cEl(i)}${b}+${cEl(i)}${c}+${cEl(i)}${o}`, val(`N${ROW[k]}`) + soma(dentro(k, fora), (x) => x.total) + soma(dentro(k, (x) => x.noPainel), (x) => x.total - x.carga) + (soma(dentro(k, (x) => x.noPainel), (x) => x.carga) - val(`N${ROW[k]}`)))), '', 'c5');
      linha('Volume previsto que o painel mostra', por((k) => C(k).previsto), '', 'c6');
      linha('Diferença (deve ser 0)', por((k, i) => fp(`${cEl(i)}${at.c5}-${cEl(i)}${at.c6}`, 0)), 'Se não for 0, avise: algo entrou na conta do painel sem passar por esta lista.', 'c7');
      // descarregado
      const d1 = linha('Descarregado na Planilha1 (DESCARREGADO)', por((k) => pl1('O', k)), 'Aba Planilha1, resumo por turno: descarregado das viagens da lista pela situação da viagem.', 'd1');
      const d2 = linha('(+) Descarregado em veículos fora da lista do dia', por((k) => soma(dentro(k, fora), (x) => x.recebido)), 'Bipes de descarga de veículos que não são viagens planejadas para o dia.', 'd2');
      const d3 = linha('(±) Diferença nas viagens da lista: bipe a bipe do dia × situação da viagem', por((k) => soma(dentro(k, (x) => x.noPainel), (x) => x.recebido) - val(`O${ROW[k]}`)), 'A Planilha1 usa a situação da viagem (encerrada = carga − sem bipe; descarregando = o já bipado). O painel usa o contador de bipes do dia.', 'd3');
      linha('(=) Descarregado calculado', por((k, i) => fp(`${cEl(i)}${d1}+${cEl(i)}${d2}+${cEl(i)}${d3}`, C(k).recebido)), '', 'd4');
      linha('Descarregado que o painel mostra', por((k) => C(k).recebido), '', 'd5');
      linha('Diferença (deve ser 0)', por((k, i) => fp(`${cEl(i)}${at.d4}-${cEl(i)}${at.d5}`, 0)), '', 'd6');
      // pendente
      linha('Pendente na Planilha1 (PENDENTE DE RECEBIMENTO)', por((k) => pl1('P', k)), 'Planilha1: volume − descarregado.', 'p1');
      linha('Pendente que o painel mostra', por((k) => C(k).falta), 'Painel: previsto − descarregado.', 'p2');
      linha('Diferença de pendente (painel − Planilha1)', por((k, i) => fp(`${cEl(i)}${at.p2}-${cEl(i)}${at.p1}`, C(k).falta - val(`P${ROW[k]}`))), 'É a diferença do previsto menos a diferença do descarregado, explicadas acima.', 'p3');
    }

    sec(usa ? '3 · COMO O PAINEL CALCULA' : '2 · COMO O PAINEL CALCULA');
    const T = (t, n) => rows.push([t, '', '', '', '', n]);
    T('Fonte dos números desta aba', fonte);
    T('Volume previsto', 'Só a carga informada pelo JMS (digitalizações de carregamento), sem estimativa. Veículo planejado e sem carga no sistema não entra, a menos que já tenha feito check-in ou sido deslacrado.');
    T('Descarregado', 'Bipes de descarga na base ao longo do dia. Viagem encerrada pelo JMS "com diferença" não conta o que ficou sem bipe. 1 hora sem bipar = descarga concluída.');
    T('Veículo fora da lista do dia', 'Entra pelo que bipou hoje e pelo que ainda tem a descarregar. Não entra: viagem cuja previsão real caiu em outro dia, nem o que falta de veículo antigo que parou de descarregar.');
    T('Turnos', 'T1 06:00–14:00 · T2 14:01–22:20 · T3 22:21–05:59, pelo horário que vale no dia (chegada real, previsão de movimentação ou o planejado).');
    T('Quando a conta muda', `A planilha foi gerada em ${new Date(ctx.now.getTime()).toISOString().slice(11, 16)} (horário do painel). O painel atualiza sozinho a cada bipe; baixe de novo para ver os números mais novos.`);

    const cols = [{ h: 'Número', w: 66, b: true }, { h: 'Dia todo', w: 14, fmt: '#,##0' }, { h: 'T1 · 06:00–14:00', w: 15, fmt: '#,##0' }, { h: 'T2 · 14:01–22:20', w: 15, fmt: '#,##0' }, { h: 'T3 · 22:21–05:59', w: 15, fmt: '#,##0' }, { h: 'Como ler', w: 90, wrap: true }];
    const ws = sheet(wb, 'Painel', cols, rows, { title: `Painel — ${base} · ${ddmm}: o que os cartões mostram e como bate com a Planilha1. ${fonte}`, freezeCols: 1, tab: 'FFC8102E' });
    rows.forEach((r, i) => {
      const rr = i + 3, titulo = /^\d · /.test(r[0]) || /^   /.test(r[0]);
      if (titulo && r[1] === '' && !r[5]) { for (let c = 1; c <= 6; c++) { const cell = ws.getCell(rr, c); cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD5DCE5' } }; cell.font = { name: FONT, size: 10, bold: true }; } return; }
      for (let c = 2; c <= 5; c++) { const cell = ws.getCell(rr, c); cell.alignment = { horizontal: 'center', vertical: 'middle' }; if (r[0] === '% descarregado') cell.numFmt = '0.0%'; else cell.numFmt = '#,##0'; if (r[c - 1] === 'NÃO CONFERE') cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ARGB.bad } }; }
      if (/^Diferença \(deve ser 0\)/.test(r[0]) || /^\(±\) Outras/.test(r[0])) for (let c = 2; c <= 5; c++) ws.getCell(rr, c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ARGB.ok } };
      if (/^\(=\)/.test(r[0])) for (let c = 1; c <= 5; c++) ws.getCell(rr, c).font = { name: FONT, size: 10, bold: true };
      ws.getCell(rr, 6).alignment = { vertical: 'middle', wrapText: true };
    });

    // ---- um veículo por linha: o que compõe o previsto do painel
    if (usa) {
      const GN = Object.fromEntries(CT.GRUPOS), ON = Object.fromEntries(CT.ONDE);
      const tot = {}; for (const k of ['T1', 'T2', 'T3']) { tot[k] = new Map(C(k).linhas.map((x) => [x.id, x.total])); }
      const ord = { hoje: 0, atrasada: 1, adiantada: 2, anterior: 3 };
      const L = C('DIA').linhas.slice().sort((x, y) => (ord[x.grupo] - ord[y.grupo]) || (x.noPainel === y.noPainel ? 0 : x.noPainel ? -1 : 1) || (x.id < y.id ? -1 : 1));
      const vr = L.map((x, i) => {
        const r = i + 3, f = (formula, result) => ({ formula, result });
        return [x.id, x.nome, x.origem || '', GN[x.grupo] || x.grupo, x.noPainel ? 'Sim' : 'Não (entra pelo bipe do dia / pendência)', x.onde ? ON[x.onde] : (x.falta ? '' : 'Descarregado'), x.turno || '',
          x.carga, x.recebido, x.falta, f(`I${r}+J${r}`, x.total), f(`IF(E${r}="Sim",K${r}-H${r},K${r})`, x.noPainel ? x.total - x.carga : x.total),
          tot.T1.get(x.id) ?? null, tot.T2.get(x.id) ?? null, tot.T3.get(x.id) ?? null, x.previsao || null, x.fonte || (x.chegou ? 'Já chegou' : ''), x.plano ? new Date(String(x.plano).replace(' ', 'T') + 'Z') : null, x.chegada || ''];
      });
      const wv = sheet(wb, 'Painel · veículos', [
        { h: 'ID VIAGEM', w: 19, b: true }, { h: 'Rota / veículo', w: 28 }, { h: 'Origem', w: 18 }, { h: 'Grupo da carteira', w: 30 }, { h: 'Está na Planilha1?', w: 18, al: 'center', fill: (v) => (String(v).startsWith('Não') ? ARGB.warn : null) },
        { h: 'Onde está o que falta', w: 22 }, { h: 'Turno', w: 8, al: 'center' }, { h: 'Carga (pacotes)', w: 12, fmt: '#,##0' }, { h: 'Descarregado no dia (bipe)', w: 13, fmt: '#,##0' }, { h: 'Pendente', w: 11, fmt: '#,##0' },
        { h: 'PREVISTO DO PAINEL (desc. + pend.)', w: 15, fmt: '#,##0', b: true }, { h: 'Diferença p/ Planilha1', w: 13, fmt: '#,##0;-#,##0;0', fill: (v) => (typeof v === 'number' && v !== 0 ? ARGB.warn : null) },
        { h: 'Previsto no T1', w: 10, fmt: '#,##0' }, { h: 'Previsto no T2', w: 10, fmt: '#,##0' }, { h: 'Previsto no T3', w: 10, fmt: '#,##0' }, { h: 'Previsão de chegada', w: 15, fmt: DT }, { h: 'Base da previsão', w: 24 }, { h: 'Chegada planejada (JMS)', w: 16, fmt: DT }, { h: 'Chegada registrada', w: 16 },
      ], vr, { title: `Painel · veículos — ${base} · ${ddmm}: cada veículo que compõe o VOLUME PREVISTO do painel (dia todo). "Não" em "Está na Planilha1?" = o painel conta e a Planilha1 não tem.`, freezeCols: 2, tab: 'FFC8102E' });
      const fim = vr.length + 3;
      wv.getCell(fim, 1).value = 'TOTAL'; wv.getCell(fim, 1).font = { name: FONT, size: 10, bold: true };
      for (const [c, col] of [[8, 'H'], [9, 'I'], [10, 'J'], [11, 'K'], [12, 'L'], [13, 'M'], [14, 'N'], [15, 'O']]) { const cell = wv.getCell(fim, c); cell.value = { formula: `SUBTOTAL(109,${col}3:${col}${fim - 1})`, result: 0 }; cell.numFmt = '#,##0'; cell.font = { name: FONT, size: 10, bold: true }; cell.alignment = { horizontal: 'center' }; }
    }
    void rIni;
  }

  function add(wb, A, ctx) {
    try { addPainel(wb, A, ctx); } catch (e) { console.warn('aba Painel', e); }
    const { day, base, tol } = ctx;
    const trips = A.trips, now = ctx.now;
    const [y, m, d] = day.split('-'); const ddmm = `${d}/${m}`;
    const eta = (t) => (t.x && t.x.eta ? t.x.eta.when : null);
    const delta = (t) => { const e = t.chegou ? wd(t.aarr) : eta(t); return e && t.parrDate ? Math.round((e - t.parrDate) / 60000) : t.delay; };
    const atr = (v) => (v == null ? null : v > tol ? ARGB.bad : v > 0 ? ARGB.warn : ARGB.ok);
    // PREVISÃO REAL x PLANEJADO (mesma regra do painel): real = chegada registrada ou, antes disso, a melhor previsão de dado real (Techis > sistema JMS > rota).
    const realSrc = (t) => !!t.chegou || !!(t.x && t.x.eta && /^(Techis|sistema JMS|rota)/.test(t.x.eta.src));
    const prevW = (t) => (t.chegou ? (wd(t.aarr) || eta(t)) : eta(t));
    const prevBase = (t) => (t.chegou ? 'Chegada real' : !(t.x && t.x.eta) ? '' : realSrc(t) ? t.x.eta.src : 'Sem previsão real (só o plano)');
    const dPrev = (t) => { const w = prevW(t); return w && t.parrDate ? Math.round((w - t.parrDate) / 60000) : null; };
    const sitPlano = (t) => { const d = dPrev(t); return d == null ? '' : d < -tol ? 'Adiantada' : d > tol ? 'Atrasada' : 'No prazo'; };
    // só vale como previsão "conforme movimentação" quando há dado real (chegada registrada, Techis, sistema JMS ou rota); senão fica em branco
    const prevWR = (t) => (realSrc(t) ? prevW(t) : null);
    const dPrevR = (t) => (realSrc(t) ? dPrev(t) : null);
    const sitPlanoR = (t) => (realSrc(t) ? sitPlano(t) : (t.x && t.x.eta ? 'Sem previsão real' : ''));
    const sitFill = (v) => (v === 'Atrasada' ? ARGB.bad : v === 'Adiantada' || v === 'No prazo' ? ARGB.ok : v === 'Sem previsão real' ? ARGB.warn : null);
    const stFill = (v, row) => ARGB[Object.keys(LBL).find((k) => LBL[k] === v)] || null;

    // ---------- PREVISÃO CONFORME MOVIMENTAÇÃO: chegada JMS (planejada) x previsão pela movimentação do veículo ----------
    // Techis (previsão deles) quando existe; senão calculada: km restantes ÷ velocidade. Sem rastreio/movimento a previsão fica em branco.
    const mvOf = (t) => (t.x && t.x.mov) || null;
    const dMov = (t) => { const m = mvOf(t); return m && t.parrDate ? Math.round((m.when - t.parrDate) / 60000) : null; };
    const sitMov = (t) => { const d = dMov(t); return d == null ? 'Sem previsão' : d < -tol ? 'Adiantada' : d > tol ? 'Atrasada' : 'No prazo'; };
    const todos = trips.slice().sort((a, b) => ((mvOf(a) ? mvOf(a).when : a.parrDate) - (mvOf(b) ? mvOf(b).when : b.parrDate)) || (a.id < b.id ? -1 : 1));
    sheet(wb, 'Previsão conforme movimentação', [
      { h: 'ID VIAGEM', w: 19, b: true }, { h: 'VEÍCULOS (rota)', w: 24 }, { h: 'ORIGEM', w: 18 }, { h: 'TIPO', w: 10, al: 'center' }, { h: 'QTD PREVISTA', w: 12, fmt: '#,##0' },
      { h: 'CHEGADA JMS (planejada)', w: 15, fmt: DT },
      { h: 'Previsão Techis', w: 13, fmt: DT }, { h: 'Km restantes', w: 10, fmt: '#,##0' }, { h: 'Fonte do km', w: 15 }, { h: 'Velocidade usada (km/h)', w: 12, fmt: '0' }, { h: 'Base da velocidade', w: 26 }, { h: 'Tempo restante km ÷ vel. (min)', w: 14, fmt: '0' },
      { h: 'PREVISÃO CONFORME MOVIMENTAÇÃO', w: 17, fmt: DT, b: true }, { h: 'Base da previsão', w: 26 },
      { h: 'Δ previsão × JMS (min)', w: 12, fmt: '0', fill: atr }, { h: 'Situação vs JMS', w: 14, al: 'center', fill: (v) => (v === 'Atrasada' ? ARGB.bad : v === 'Adiantada' || v === 'No prazo' ? ARGB.ok : v === 'Sem previsão' ? ARGB.warn : null) }, { h: 'Adiantada (dia seguinte)', w: 12, al: 'center' },
      { h: 'Situação do veículo', w: 15, fill: stFill }, { h: 'Turno (previsão)', w: 10, al: 'center' }, { h: 'Onde está', w: 40 }, { h: 'Sinal há (min)', w: 10, fmt: '0' }, { h: 'Velocidade atual (km/h)', w: 11, fmt: '0' },
      { h: 'Estimativa sistema JMS (ref.)', w: 15, fmt: DT }, { h: 'Plano + atraso (ref.)', w: 14, fmt: DT },
    ], todos.map((t) => {
      const x = t.x || {}, m = mvOf(t), pw = m ? m.when : null, jms = wd(t.earr);
      return [t.id, t.name, t.origin, t.tipo || t.vclass || t.group || '', t.vol != null ? t.vol : (Number(t.qtd) > 0 ? Number(t.qtd) : null),
        t.parrDate,
        m && m.techisEta ? m.techisEta : null, m && m.km != null ? Math.round(m.km) : null, m && m.kmSrc ? m.kmSrc : '', m && m.vel != null ? Math.round(m.vel) : null, m && m.velSrc ? m.velSrc : '', m && m.calcMin != null ? m.calcMin : null,
        pw, m ? m.src : (t.chegou ? 'Chegada real' : 'Sem movimentação rastreada (sem sinal da Techis)'),
        min(dMov(t)), sitMov(t), t.adiantado ? (m ? 'Sim' : 'Sim (previsão do JMS)') : '',
        LBL[t.status], root.JMS_CORE.turnoDe(pw || t.parrDate), t.chegou ? 'Em ' + base : (x.where || (t.grp === 'CARGA' ? 'Ainda na origem (' + t.origin + ')' : '')), x.pos && x.pos.age != null ? x.pos.age : null, x.pos && x.pos.vel != null ? Math.round(x.pos.vel) : null,
        !t.chegou ? jms : null, !t.chegou && x.eta && /^plano/.test(x.eta.src) ? x.eta.when : null];
    }), { title: `Previsão conforme movimentação — ${base} · ${ddmm}: chegada JMS (planejada) x previsão pela movimentação do veículo. Vale a previsão da Techis; sem ela, calcula km restantes ÷ velocidade (trilha recente, velocidade atual ou padrão). Sem rastreio a previsão fica em branco.`, freezeCols: 1, tab: 'FF15803D' });

    // ---------- DESCARGA: check-in → deslacre → início → fim (descarga real, não o "finalizada" do JMS) ----------
    // O JMS põe a viagem em "finalizada" no check-in. Aqui a descarga só termina quando os bipes de descarga na base cobrem o que foi carregado
    // (pendência ≤ 1%) ou quando para de bipar (1 hora sem bipar); nesse caso fica "com diferença". Início nunca é antes do deslacre.
    const dsc = trips.filter((t) => t.dx && (t.dx.aarr || t.dx.estado)).sort((a, b) => ((a.dx.aarr || a.parrDate) - (b.dx.aarr || b.parrDate)) || (a.id < b.id ? -1 : 1));
    const sitD = (t) => (t.status === 'DESCARREGADO' ? (t.dx.comDiferenca ? 'Descarregado com diferença' : 'Descarregado') : t.status === 'DESCARREGANDO' ? 'Descarregando' : 'No pátio (aguardando)');
    const sitFillD = (v) => (v === 'Descarregado' ? ARGB.DESCARREGADO : v === 'Descarregado com diferença' ? ARGB.bad : v === 'Descarregando' ? ARGB.DESCARREGANDO : v === 'No pátio (aguardando)' ? ARGB['NO PATIO'] : null);
    const obsD = (t) => { const d = t.dx; return [d.antecipado ? 'Bipe antecipado (antes do ' + (d.unlock ? 'deslacre' : 'check-in') + '): não conta' : '', d.estado && d.inicioEstimado ? 'Início = deslacre (o 1º bipe informado pelo JMS veio antes dele ou ainda não há bipe)' : '', d.comDiferenca ? 'Concluída no JMS, descarga com pedidos sem bipe (' + Math.round(d.falta || 0) + ')' : '', d.estado && !d.d ? 'Sem dado de bipe no JMS: situação só pelo deslacre' : '', Number(t.state) === 4 && t.status === 'DESCARREGANDO' ? 'JMS já marca finalizada (desde o check-in)' : '', t.sec ? 'Rota secundária' : ''].filter(Boolean).join(' · '); };
    const wsD = sheet(wb, 'Descarga', [
      { h: 'ID VIAGEM', w: 19, b: true }, { h: 'ROTA', w: 22 }, { h: 'ORIGEM', w: 16 }, { h: 'TIPO', w: 10, al: 'center' }, { h: 'TURNO', w: 11, al: 'center' },
      { h: 'SITUAÇÃO DA DESCARGA', w: 24, al: 'center', b: true, fill: sitFillD },
      { h: 'CHEGADA JMS (planejada)', w: 16, fmt: DT }, { h: 'CHECK-IN (chegada real)', w: 16, fmt: DT }, { h: 'DESLACRE', w: 16, fmt: DT },
      { h: '1º BIPE DESCARGA (JMS, pode ser antecipado)', w: 18, fmt: DT }, { h: 'INÍCIO DA DESCARGA', w: 16, fmt: DT, b: true }, { h: 'ÚLTIMO BIPE DESCARGA', w: 16, fmt: DT }, { h: 'FIM DA DESCARGA', w: 16, fmt: DT, b: true },
      { h: 'ESPERA CHECK-IN → DESLACRE (min)', w: 14, al: 'center', fmt: '#,##0' }, { h: 'DURAÇÃO DA DESCARGA (min)', w: 14, al: 'center', fmt: '#,##0' }, { h: 'CHECK-IN → FIM (min)', w: 13, al: 'center', fmt: '#,##0' },
      { h: 'CARREGADO (pedidos, perna final)', w: 14, al: 'center', fmt: '#,##0' }, { h: 'DESCARREGADO (pedidos)', w: 14, al: 'center', fmt: '#,##0' }, { h: 'FALTA DESCARREGAR (pedidos)', w: 14, al: 'center', fmt: '#,##0', fill: (v) => (typeof v === 'object' && v && v.result > 0 ? ARGB.warn : null) },
      { h: '% DESCARREGADO', w: 12, al: 'center', fmt: '0.0%' }, { h: '% FALTA', w: 10, al: 'center', fmt: '0.0%' },
      { h: 'BIPES NA BASE (pedidos)', w: 13, al: 'center', fmt: '#,##0' }, { h: 'SACAS BIPADAS NA BASE', w: 12, al: 'center', fmt: '#,##0' }, { h: 'OBSERVAÇÃO', w: 54, wrap: true },
    ], dsc.map((t, i) => {
      const d = t.dx, r = i + 3; // linha na planilha (título + cabeçalho)
      const f = (formula, result) => ({ formula, result: result == null ? '' : result });
      const m = (a, b) => (a && b ? Math.round((b - a) / 60000) : null);
      return [t.id, t.name, t.origin, t.tipo || t.vclass || t.group || '', t.turno, sitD(t),
        t.parrDate, d.aarr || null, d.unlock || null, d.b1 || null, d.inicio || null, d.ultimo || null, d.fim || null,
        f(`IF(AND(H${r}<>"",I${r}<>""),ROUND((I${r}-H${r})*1440,0),"")`, m(d.aarr, d.unlock)),
        f(`IF(AND(K${r}<>"",M${r}<>""),ROUND((M${r}-K${r})*1440,0),"")`, d.fim && d.inicio ? m(d.inicio, d.fim) : null),
        f(`IF(AND(H${r}<>"",M${r}<>""),ROUND((M${r}-H${r})*1440,0),"")`, m(d.aarr, d.fim)),
        d.carregado || null, d.feito != null ? d.feito : null,
        f(`IF(AND(Q${r}<>"",R${r}<>""),MAX(0,Q${r}-R${r}),"")`, d.carregado && d.feito != null ? Math.max(0, d.carregado - d.feito) : null),
        f(`IF(AND(Q${r}<>"",Q${r}>0,R${r}<>""),R${r}/Q${r},"")`, d.carregado && d.feito != null ? d.feito / d.carregado : null),
        f(`IF(AND(Q${r}<>"",Q${r}>0,S${r}<>""),S${r}/Q${r},"")`, d.carregado && d.feito != null ? Math.max(0, d.carregado - d.feito) / d.carregado : null),
        d.bipados, d.sacasBip, obsD(t)];
    }), { title: `Descarga — ${base} · ${ddmm}: check-in, deslacre, início e fim da descarga. Pelos bipes de descarga: No pátio = check-in sem digitalização de descarga; Descarregando = com digitalização e não terminada; Descarregado = término registrado pela operação, 99% bipado, 1 hora sem bipar ou veículo que já chegou à parada seguinte; Em trânsito = em trânsito no JMS. A marca Concluída do JMS não é usada (aparece no check-in).`, freezeCols: 1, tab: 'FF0D9488' });
    void wsD;

    // ---------- Resumo ----------
    const sc = A.scopes, keys = ['DIA', 'T1', 'T2', 'T3'];
    const rows = [
      ['Viagens', ...keys.map((k) => sc[k].n)],
      ['  · Linhas principais', ...keys.map((k) => trips.filter((t) => (k === 'DIA' || t.turno === k) && !t.sec).length)],
      ['  · Rotas secundárias (SRTR)', ...keys.map((k) => trips.filter((t) => (k === 'DIA' || t.turno === k) && t.sec).length)],
      ['Pacotes previstos', ...keys.map((k) => sc[k].vol)],
      ['Sacas previstas (lotes BR)', ...keys.map((k) => sc[k].sacas)],
      ['Carga em saca (pedidos)', ...keys.map((k) => sc[k].emSaca)],
      ['Carga batida (pedidos)', ...keys.map((k) => sc[k].batida)],
      ['% carga batida', ...keys.map((k) => sc[k].pctBatida / 100)],
      ['Viagens Regulares', ...keys.map((k) => trips.filter((t) => (k === 'DIA' || t.turno === k) && t.jt && t.jt.cod === 'REG').length)],
      ['Viagens Extra (hora extra)', ...keys.map((k) => trips.filter((t) => (k === 'DIA' || t.turno === k) && t.jt && t.jt.cod === 'EXTRA').length)],
      ['Sacas descarregadas', ...keys.map((k) => sc[k].sacasDesc)],
      ['% do volume do dia', ...keys.map((k) => sc[k].shareVol / 100)],
      ['Ideal do turno (% do dia)', ...keys.map((k) => sc[k].idealPct / 100)],
      ['Desvio vs ideal', ...keys.map((k) => sc[k].desvio / 100)],
      ['Descarregado (pacotes)', ...keys.map((k) => sc[k].descBipe)],
      ['% descarregado', ...keys.map((k) => sc[k].pctDescBipe / 100)],
      ['No pátio (pacotes)', ...keys.map((k) => sc[k].byStatus['NO PATIO'].vol)],
      ['Em trânsito (pacotes)', ...keys.map((k) => sc[k].byStatus['EM TRANSITO'].vol)],
      ['Ainda na origem (pacotes)', ...keys.map((k) => sc[k].byStatus.CARREGADA.vol)],
      ['Sem carga (viagens)', ...keys.map((k) => sc[k].semCarga)],
      ['% já na base', ...keys.map((k) => sc[k].pctChegou / 100)],
      ['Pontualidade projetada', ...keys.map((k) => (sc[k].comDado ? sc[k].pontProj / 100 : null))],
      ['Pontualidade real (chegadas)', ...keys.map((k) => (sc[k].chegComDado ? sc[k].pontReal / 100 : null))],
      ['Viagens atrasadas', ...keys.map((k) => sc[k].atrasadas)],
      ['Atraso médio (min)', ...keys.map((k) => sc[k].atrasoMedio)],
      ['Em risco (viagens)', ...keys.map((k) => sc[k].emRisco.n)],
      ['Em risco (pacotes)', ...keys.map((k) => sc[k].emRisco.vol)],
      ['Viagens com alerta de dados', ...keys.map((k) => sc[k].alertas)],
      ['Adiantadas de dias seguintes (viagens)', ...keys.map((k) => (sc[k].adiantados ? sc[k].adiantados.n : 0))],
      ['Adiantadas de dias seguintes (pacotes)', ...keys.map((k) => (sc[k].adiantados ? sc[k].adiantados.vol : 0))],
      ['Descarregando agora (viagens)', ...keys.map((k) => sc[k].byStatus.DESCARREGANDO.n)],
      ['Descarregando agora (pacotes)', ...keys.map((k) => sc[k].byStatus.DESCARREGANDO.vol)],
      ['  · já bipado das que descarregam (pacotes)', ...keys.map((k) => sc[k].dgFeito)],
      ['Descargas encerradas com diferença (viagens)', ...keys.map((k) => sc[k].difN)],
      ['Pedidos com diferença (sem bipe de descarga)', ...keys.map((k) => sc[k].difVol)],
    ];
    const pctRows = new Set([8, 9, 10, 12, 17, 18, 19, 24]);
    const ws = sheet(wb, 'Resumo', [{ h: 'Indicador', w: 34, b: true }, { h: 'Dia todo', w: 16 }, { h: 'T1 · 06:00–14:00', w: 18 }, { h: 'T2 · 14:01–22:20', w: 18 }, { h: 'T3 · 22:21–05:59', w: 18 }], rows, { title: `Resumo do recebimento — ${base} · ${ddmm}`, freezeCols: 1 });
    rows.forEach((_, i) => { for (let c = 2; c <= 5; c++) { const cell = ws.getCell(i + 3, c); cell.numFmt = pctRows.has(i) ? '0.0%' : '#,##0'; cell.alignment = { horizontal: 'center' }; } });
    // hora a hora (dia)
    const hr0 = rows.length + 5;
    ws.getCell(hr0 - 1, 1).value = 'Hora a hora (chegada real ou prevista)'; ws.getCell(hr0 - 1, 1).font = { name: FONT, size: 11, bold: true };
    const hh = ['Hora', 'Viagens', 'Pacotes plan.', 'Sacas plan.', 'Já chegou (pacotes)', 'Descarregado (pacotes)', 'Previsto até a hora (acum.)'];
    hh.forEach((t, i) => { const c = ws.getCell(hr0, i + 1); c.value = t; c.font = { name: FONT, size: 10, bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ARGB.head } }; c.alignment = { horizontal: 'center', wrapText: true }; c.border = box; });
    let acc = 0;
    sc.DIA.hourly.forEach((h, i) => { acc += h.vol; const r = [`${String(h.h).padStart(2, '0')}:00`, h.n, h.vol, h.sacas, h.chegou, h.descBipe, acc]; r.forEach((v, j) => { const c = ws.getCell(hr0 + 1 + i, j + 1); c.value = v; c.font = { name: FONT, size: 10 }; c.border = box; c.alignment = { horizontal: j ? 'center' : 'left' }; if (j) c.numFmt = '#,##0'; }); });
    ws.getColumn(6).width = 24;

    // ---------- Viagens (tudo, uma linha por viagem) ----------
    const vcols = [
      { h: 'ID da viagem', w: 19, b: true }, { h: 'Linha', w: 12, al: 'center', fill: (v) => (v === 'Secundária' ? 'FFE8E0FF' : null) }, { h: 'Rota', w: 24 }, { h: 'Origem', w: 16 }, { h: 'Tipo', w: 11 }, { h: 'Transportadora', w: 28 },
      { h: 'Placa', w: 10, al: 'center' }, { h: 'Carreta', w: 10, al: 'center' }, { h: 'Motorista', w: 28 }, { h: 'Pacotes', w: 11, fmt: '#,##0' }, { h: 'Sacas (lotes BR)', w: 10, fmt: '#,##0' }, { h: 'Carga em saca (pedidos)', w: 12, fmt: '#,##0' }, { h: 'Carga batida (pedidos)', w: 12, fmt: '#,##0' }, { h: '% batida', w: 9, fmt: '0.0%' }, { h: 'Tipo (JMS)', w: 10, al: 'center' },
      { h: 'Turno', w: 10, al: 'center' }, { h: 'Situação', w: 15, fill: stFill },
      { h: 'Saída plan.', w: 12, fmt: DT }, { h: 'Lacre', w: 12, fmt: DT }, { h: 'Saída real', w: 12, fmt: DT }, { h: 'Atraso saída (min)', w: 11, fmt: '0', fill: atr },
      { h: 'Chegada JMS (plan.)', w: 13, fmt: DT }, { h: 'Previsão real de chegada', w: 14, fmt: DT, b: true }, { h: 'Base da previsão', w: 24 }, { h: 'Chegada real', w: 12, fmt: DT }, { h: 'Limite de chegada', w: 12, fmt: DT },
      { h: 'Δ previsão × JMS (min)', w: 12, fmt: '0', fill: atr }, { h: 'Situação vs JMS', w: 14, al: 'center', fill: sitFill }, { h: 'Adiantada (dia seguinte)', w: 13, al: 'center' }, { h: 'Deslacre', w: 12, fmt: DT },
      { h: 'Viagem plan. (min)', w: 11, fmt: '0' }, { h: 'Viagem real (min)', w: 11, fmt: '0' }, { h: 'Chegada→deslacre (min)', w: 12, fmt: '0' }, { h: 'No pátio agora (min)', w: 11, fmt: '0' },
      { h: 'Km restantes', w: 10, fmt: '#,##0' }, { h: 'Onde está', w: 36 }, { h: 'Paradas (feitas/total)', w: 11, al: 'center' }, { h: 'Alertas de dados', w: 48, wrap: true }, { h: 'Leitura', w: 60, wrap: true },
    ];
    const vrows = trips.map((t) => {
      const x = t.x || {}, done = t.stops.filter((s) => s.aarr || s.adep).length;
      return [t.id, t.sec ? 'Secundária' : 'Principal', t.name, t.origin, t.tipo || t.vclass || t.group, t.carrier || '', t.plate || (t.gps && t.gps.placa) || '', t.plate2 || '', t.driver || (t.gps && t.gps.motorista) || '', t.vol != null ? t.vol : (Number(t.qtd) > 0 ? Number(t.qtd) : null), t.sacas || null, t.emSaca != null ? t.emSaca : null, t.batida != null ? t.batida : null, t.pctBatida != null ? t.pctBatida : null, t.jt ? t.jt.nome : '',
        t.turno, LBL[t.status], wd(t.pdep), wd(t.lock), wd(t.adep), min(t.saidaAtraso), t.parrDate, prevWR(t), prevBase(t), wd(t.aarr), wd(t.lim),
        min(dPrevR(t)), sitPlanoR(t), t.adiantado ? 'Sim' : '', wd(t.unlock), min(t.tempos.viagemPlan), min(t.tempos.viagem), min(t.tempos.descarga), min(t.tempos.patio),
        x.kmLeft != null && !t.chegou ? Math.round(x.kmLeft) : null, t.chegou ? 'Em ' + base : (x.where || (t.grp === 'CARGA' ? 'Ainda na origem (' + t.origin + ')' : '')), t.stops.length ? `${done}/${t.stops.length}` : '',
        t.checks.map((c) => (c.sev === 'err' ? '⛔ ' : c.sev === 'warn' ? '⚠ ' : 'ℹ ') + c.m).join('\n'), t.resumo];
    });
    sheet(wb, 'Viagens', vcols, vrows, { title: `Viagens detalhadas — ${base} · ${ddmm} (${trips.length} viagens, ${trips.filter((t) => t.sec).length} secundárias)`, freezeCols: 3, tab: 'FF2563EB' });

    // ---------- Rotas secundárias (SRTR) — recebimento, segregadas das linhas principais ----------
    const secs = trips.filter((t) => t.sec);
    const scol = [
      { h: 'Tarefa (SRTR)', w: 19, b: true }, { h: 'Rota', w: 24 }, { h: 'Origem', w: 14 }, { h: 'Destino', w: 12, al: 'center' }, { h: 'Veículo (grupo)', w: 13, al: 'center' }, { h: 'Transportadora', w: 26 }, { h: 'Placa', w: 10, al: 'center' }, { h: 'Motorista', w: 26 },
      { h: 'Turno (plan.)', w: 10, al: 'center' }, { h: 'Situação', w: 15, fill: stFill }, { h: 'Status JMS', w: 10, al: 'center' },
      { h: 'Saída plan.', w: 12, fmt: DT }, { h: 'Saída real', w: 12, fmt: DT }, { h: 'Atraso saída (min)', w: 11, fmt: '0', fill: atr },
      { h: 'Chegada JMS (plan.)', w: 13, fmt: DT }, { h: 'Previsão real de chegada', w: 14, fmt: DT, b: true }, { h: 'Base da previsão', w: 24 }, { h: 'Chegada real', w: 12, fmt: DT }, { h: 'Δ previsão × JMS (min)', w: 12, fmt: '0', fill: atr }, { h: 'Situação vs JMS', w: 14, al: 'center', fill: sitFill }, { h: 'Adiantada (dia seguinte)', w: 13, al: 'center' }, { h: 'Deslacre', w: 12, fmt: DT },
      { h: 'Km', w: 8, fmt: '#,##0' }, { h: 'Atrasada de dia anterior', w: 12, al: 'center' }, { h: 'Chegou no dia (plano de outro dia)', w: 14, al: 'center' }, { h: 'Rastreio', w: 16, al: 'center' }, { h: 'Onde está', w: 36 }, { h: 'Km restantes (rastreio)', w: 12, fmt: '#,##0' }, { h: 'Fonte do km', w: 14 }, { h: 'Velocidade (km/h)', w: 10, fmt: '0' }, { h: 'Último sinal', w: 14, fmt: DT }, { h: 'Sinal há (min)', w: 10, fmt: '0' }, { h: 'Placa (Techis)', w: 11, al: 'center' }, { h: 'Alertas de dados', w: 48, wrap: true },
    ];
    const rastreio = (t) => { const g = t.gps, x = t.x || {}; if (t.chegou) return 'Chegou'; if (x.pos) return x.stale ? 'Sinal antigo' : 'Com sinal'; if (g && (g.erro || g.ok === false)) return 'Não achada na Techis'; return t.semRastreio ? 'Sem rastreio (sem veículo)' : 'Não consultado'; };
    const srow = secs.map((t) => [t.id, t.name, t.origin, t.endCode || '', t.tipo || t.vclass || t.group, t.carrier || '', t.plate || '', t.driver || '', t.turno, LBL[t.status], t.state, wd(t.pdep), wd(t.adep), min(t.saidaAtraso), t.parrDate, prevWR(t), prevBase(t), wd(t.aarr), min(dPrevR(t)), sitPlanoR(t), t.adiantado ? 'Sim' : '', wd(t.unlock), t.km != null ? Math.round(t.km) : null, t.carry ? 'Sim' : '', t.porChegada ? 'Sim' : '', rastreio(t), t.chegou ? 'Em ' + base : ((t.x && t.x.where) || ''), t.x && t.x.kmLeft != null && !t.chegou ? Math.round(t.x.kmLeft) : null, t.x && t.x.kmSrc && !t.chegou ? t.x.kmSrc : '', t.x && t.x.pos && t.x.pos.vel != null ? Math.round(t.x.pos.vel) : null, t.x && t.x.pos ? t.x.pos.dt : null, t.x && t.x.pos ? t.x.pos.age : null, (t.gps && t.gps.placa) || '', t.checks.map((c) => (c.sev === 'err' ? '⛔ ' : c.sev === 'warn' ? '⚠ ' : 'ℹ ') + c.m).join('\n')]);
    sheet(wb, 'Secundárias', scol, srow, { title: `Rotas secundárias (recebimento) — ${base} · ${ddmm} (${secs.length} tarefas; o JMS não informa pacotes para elas)`, freezeCols: 1, tab: 'FF7C4DFF' });

    // ---------- Adiantados: planejados para dias seguintes que chegam neste dia pela previsão real ----------
    const adis = trips.filter((t) => t.adiantado).sort((a, b) => prevW(a) - prevW(b));
    sheet(wb, 'Adiantados', [
      { h: 'ID da viagem', w: 19, b: true }, { h: 'Linha', w: 12, al: 'center' }, { h: 'Rota', w: 24 }, { h: 'Origem', w: 16 }, { h: 'Placa', w: 10, al: 'center' }, { h: 'Pacotes', w: 10, fmt: '#,##0' }, { h: 'Sacas', w: 9, fmt: '#,##0' },
      { h: 'Chegada JMS (plan., dia seguinte)', w: 17, fmt: DT }, { h: 'Previsão real de chegada', w: 15, fmt: DT, b: true }, { h: 'Base da previsão', w: 22 }, { h: 'Antecedência sobre o plano (min)', w: 14, fmt: '0', fill: () => ARGB.ok },
      { h: 'Turno (previsão real)', w: 11, al: 'center' }, { h: 'Situação', w: 15, fill: stFill }, { h: 'Km restantes', w: 10, fmt: '#,##0' }, { h: 'Onde está', w: 40 },
    ], adis.map((t) => [t.id, t.sec ? 'Secundária' : 'Principal', t.name, t.origin, t.plate || (t.gps && t.gps.placa) || '', t.vol != null ? t.vol : null, t.sacas || null,
      t.parrDate, prevW(t), prevBase(t), min(-dPrev(t)), t.turno, LBL[t.status], t.x && t.x.kmLeft != null ? Math.round(t.x.kmLeft) : null, (t.x && t.x.where) || '']),
    { title: `Adiantados — ${base} · ${ddmm}: planejados para dias seguintes que chegam neste dia pela previsão real (${adis.length} viagens, ${adis.reduce((s, t) => s + (t.vol || 0), 0).toLocaleString('pt-BR')} pacotes)`, freezeCols: 1, tab: 'FF0369A1' });

    // ---------- Origens ----------
    const grp = (keyf) => {
      const g = {};
      for (const t of trips) { const k = keyf(t) || 'Não informada', o = g[k] || (g[k] = { n: 0, vol: 0, sacas: 0, desc: 0, ok: 0, cd: 0, atr: [], via: [], dsc: [], tr: 0, pt: 0, pl: new Set() }); o.n++; o.vol += t.vol || 0; o.sacas += t.sacas || 0; o.desc += root.JMS_CORE.feitoBipe(t.status, t.vol || 0, root.JMS_CORE.semBipeDe(t.dx, t.vol || 0), t.dx); if (t.status === 'EM TRANSITO') o.tr++; if (t.status === 'NO PATIO') o.pt++; if (t.noPrazo !== null) { o.cd++; if (t.noPrazo) o.ok++; } if (t.delay != null && t.delay > tol) o.atr.push(t.delay); if (t.tempos.viagem != null) o.via.push(t.tempos.viagem); if (t.tempos.descarga != null) o.dsc.push(t.tempos.descarga); if (t.plate) o.pl.add(t.plate); }
      const av = (a) => (a.length ? Math.round(a.reduce((s, x) => s + x, 0) / a.length) : null);
      return Object.entries(g).sort((a, b) => b[1].vol - a[1].vol).map(([k, o]) => [k, o.n, o.vol, o.sacas || null, o.desc, o.tr, o.pt, o.pl.size || null, o.cd ? o.ok / o.cd : null, o.atr.length, av(o.atr), av(o.via), av(o.dsc)]);
    };
    const gcols = (nm) => [{ h: nm, w: 30, b: true }, { h: 'Viagens', w: 10 }, { h: 'Pacotes', w: 12, fmt: '#,##0' }, { h: 'Sacas', w: 10, fmt: '#,##0' }, { h: 'Descarregado', w: 13, fmt: '#,##0' }, { h: 'Em trânsito (viag.)', w: 12 }, { h: 'No pátio (viag.)', w: 12 }, { h: 'Veículos', w: 10 }, { h: 'Pontualidade', w: 12, fmt: '0.0%', fill: (v) => (v == null ? null : v >= 0.9 ? ARGB.ok : v >= 0.7 ? ARGB.warn : ARGB.bad) }, { h: 'Atrasadas', w: 10 }, { h: 'Atraso médio (min)', w: 12, fmt: '0' }, { h: 'Viagem média (min)', w: 12, fmt: '0' }, { h: 'Chegada→deslacre médio (min)', w: 14, fmt: '0' }];
    sheet(wb, 'Origens', gcols('Origem'), grp((t) => t.origin), { title: `Consolidado por origem — ${base} · ${ddmm}`, tab: 'FFE8930C' });
    sheet(wb, 'Transportadoras', gcols('Transportadora'), grp((t) => t.carrier), { title: `Consolidado por transportadora — ${base} · ${ddmm}`, tab: 'FF7C4DFF' });

    // ---------- Qualidade dos dados ----------
    const q = [];
    for (const t of trips) for (const c of t.checks) q.push([c.sev === 'err' ? 'Erro' : c.sev === 'warn' ? 'Aviso' : 'Info', t.id, t.name, t.origin, LBL[t.status], t.vol, c.m]);
    for (const c of (ctx.stats && ctx.stats.canceladasMov) || []) q.push(['Aviso', c.id, c.name, '', 'Cancelada no JMS', c.qtd, 'Cancelada no JMS com movimento' + (c.saiu ? ' (já saiu)' : '') + ': fora dos números, confirme se foi reemitida']);
    const dh = (s) => `${String(s).slice(8, 10)}/${String(s).slice(5, 7)} ${String(s).slice(11, 16)}`;
    for (const c of (ctx.stats && ctx.stats.chegouAntes) || []) q.push(['Info', c.id, c.name, c.origem || '', 'Fora do dia (chegou antes)', c.qtd || null, `Planejada para ${dh(c.plano)}, mas chegou em ${dh(c.chegada)}: conta no dia da chegada e está fora dos números deste dia`]);
    for (const t of (A.pool || []).filter((x) => x.foraDoDia && !x.fut)) q.push(['Info', t.id, t.name, t.origin, 'Fora do dia (previsão em outro dia)', t.vol || null, `Planejada para ${dh(t.arrival)}, ${t.chegou ? 'já chegou: conta em' : 'ainda não chegou: prevista para'} ${t.diaPrevisto.slice(8, 10)}/${t.diaPrevisto.slice(5, 7)}${t.fontePrevista ? ' (' + t.fontePrevista + ')' : ' (sem previsão real)'}. Não soma neste dia`]);
    for (const c of (ctx.stats && ctx.stats.chegouDepoisDia) || []) q.push(['Info', c.id, c.name, c.origem || '', 'Fora do dia (chegou depois)', c.qtd || null, `Planejada para ${dh(c.plano)}, mas chegou em ${dh(c.chegada)}: conta no dia da chegada e está fora dos números deste dia`]);
    for (const t of A.semNumeros || []) q.push([t.adep || t.aarr ? 'Aviso' : 'Info', t.id, t.name, t.origin, 'Fora (sem carga no sistema)', null, `Planejada para ${dh(t.arrival)}${t.aarr ? ', já chegou' : t.adep ? ', já saiu' : ''} sem carga no JMS: não entra nos números até o sistema trazer a carga`]);
    const ord = { Erro: 0, Aviso: 1, Info: 2 };
    q.sort((a, b) => ord[a[0]] - ord[b[0]] || (a[6] < b[6] ? -1 : 1));
    sheet(wb, 'Qualidade dos dados', [{ h: 'Gravidade', w: 11, fill: (v) => (v === 'Erro' ? ARGB.bad : v === 'Aviso' ? ARGB.warn : null) }, { h: 'ID da viagem', w: 19 }, { h: 'Rota', w: 26 }, { h: 'Origem', w: 16 }, { h: 'Situação', w: 15 }, { h: 'Pacotes', w: 10, fmt: '#,##0' }, { h: 'Inconsistência / alerta', w: 90 }], q, { title: `Qualidade dos dados do JMS — ${q.length} ocorrências`, tab: 'FFC8102E' });

    // ---- Falha operacional (mesmo detector do Bot): lista completa + resumo
    const FS = ctx.falhas || [], SEVN = { critica: 'Crítica', alta: 'Alta', media: 'Média' };
    const hmF = (ms) => (root.FALHA_OP ? root.FALHA_OP.hm(ms) : '');
    const fr = FS.map((f) => [SEVN[f.sev], f.grupo, f.nome, f.it.name || '', f.id, f.it.origin || '', f.it.plate || '', f.it.driver || '', f.it.carrier || '', f.detalhe, f.quem || '', String(f.it.arrival || '').slice(0, 16), f.it.aarr ? String(f.it.aarr).slice(0, 16) : '', f.it.adep ? String(f.it.adep).slice(0, 16) : '']);
    sheet(wb, 'Falha operacional', [{ h: 'Gravidade', w: 11, fill: (v) => (v === 'Crítica' ? ARGB.bad : v === 'Alta' ? ARGB.warn : null) }, { h: 'Tipo', w: 11 }, { h: 'Falha', w: 44, wrap: true }, { h: 'Rota', w: 26 }, { h: 'ID da viagem', w: 19 }, { h: 'Origem', w: 16 }, { h: 'Placa', w: 10 }, { h: 'Motorista', w: 24 }, { h: 'Transportadora', w: 22 }, { h: 'O que aconteceu', w: 90, wrap: true }, { h: 'Quem', w: 34, wrap: true }, { h: 'Chegada planejada', w: 17 }, { h: 'Chegada real', w: 17 }, { h: 'Saída real', w: 17 }], fr, { title: `Falha operacional — ${base} · ${ddmm}: ${FS.length} falhas em ${new Set(FS.map((f) => f.id)).size} viagens (${FS.filter((f) => f.sev === 'critica').length} críticas)`, tab: 'FFB91C1C', freezeCols: 5 });
    const cnt = (fn) => { const m = {}; FS.forEach((f) => { const k = fn(f); if (!k) return; const o = m[k] || (m[k] = { n: 0, c: 0, ids: new Set() }); o.n++; if (f.sev === 'critica') o.c++; o.ids.add(f.id); }); return Object.entries(m).sort((a, b) => b[1].c - a[1].c || b[1].n - a[1].n).map(([k, o]) => [k, o.n, o.c, o.ids.size]); };
    const resumo = [['— POR TIPO DE FALHA —', '', '', ''], ...cnt((f) => f.nome), ['— MOTORISTAS (check-in) —', '', '', ''], ...cnt((f) => (f.grupo === 'Check-in' && f.it.driver) || ''), ['— ORIGENS —', '', '', ''], ...cnt((f) => f.it.origin), ['— TRANSPORTADORAS —', '', '', ''], ...cnt((f) => f.it.carrier)];
    sheet(wb, 'Falha operacional · resumo', [{ h: 'Item', w: 52, fill: (v) => (String(v).startsWith('—') ? 'FFD5DCE5' : null), b: false }, { h: 'Falhas', w: 10, fmt: '#,##0' }, { h: 'Críticas', w: 10, fmt: '#,##0' }, { h: 'Viagens', w: 10, fmt: '#,##0' }], resumo, { title: `Falha operacional — resumo · ${ddmm}`, tab: 'FFB91C1C' });
    return wb;
  }

  root.XLSX_EXTRA = { add };
})(typeof globalThis !== 'undefined' ? globalThis : this);
