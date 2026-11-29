'use strict';
/* SemMov · visão "recebemos × mandamos": classifica o Monitoramento (o que o JMS mostra como sem movimentação) em grupos claros,
   agrega por turno/aging/base e verifica pacote a pacote no histórico de bipes (com limite, lotes e pausas para não travar).
   Puro (sem DOM): roda no navegador e no Node (testes). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(); else root.SemMovVisao = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const up = s => String(s == null ? '' : s).toUpperCase().replace(/\s+/g, ' ').trim();
  const txt = s => (s == null ? '' : String(s)).trim();
  const tipoNome = s => txt(s).replace(/^[^/]*\//, '');           // "发件扫描/Bipe de expedição" -> "Bipe de expedição"
  const RX_EXPED = /expedi|carregamento/i, RX_CHEG = /chegada|descarga/i, RX_LOTE = /lote/i, RX_PROB = /problem/i;
  const RX_NAOCHEGOU = /expedida.{0,6}n[aã]o.{0,6}chegou|有发未到/i;

  // grupos (ordem de exibição)
  const GRUPOS = [
    { id: 'recebido', nome: 'Recebemos e não movimentamos', curto: 'Recebido, parado no CGE', cor: '#c8102e', desc: 'Último bipe foi no CGE (chegada, lote ou problemático) e ninguém movimentou depois.' },
    { id: 'nosso', nome: 'Expedimos e não foi movimentado no destino', curto: 'Expedido por nós, sem movimento', cor: '#b45309', desc: 'Último bipe é a nossa expedição e o destino não registrou nada depois.' },
    { id: 'caminho', nome: 'A caminho de nós (ainda não recebemos)', curto: 'Expedido por outra base para o CGE', cor: '#0369a1', desc: 'Outra base expediu para o CGE e ainda não há bipe de chegada nosso.' },
    { id: 'nchegou', nome: 'Marcados pelo JMS: expedido, mas não chegou (outras bases)', curto: 'Expedido, não chegou (JMS)', cor: '#7c4dff', desc: 'O JMS marcou o pacote como expedido e não chegou; a verificação pacote a pacote mostra se foi o CGE que expediu e onde parou.' },
    { id: 'outros', nome: 'Outros', curto: 'Outros', cor: '#5f6e7c', desc: 'Não se encaixa nos grupos acima (ex.: problemático em outra base).' }
  ];
  const G = {}; GRUPOS.forEach(g => G[g.id] = g);

  function turnoDe(d) { if (!d) return ''; const h = d.getHours(); return h >= 6 && h < 14 ? 'T1' : h >= 14 && h < 22 ? 'T2' : 'T3'; }
  function parse(s) {
    if (s instanceof Date) return s;
    const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/);
    return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : null;
  }
  function agingDias(s) { const m = /Exceed (\d+) day/i.exec(String(s)); return m ? +m[1] : null; }
  function faixa(d) { return d == null ? 'sem aging' : d <= 1 ? '1 dia' : d === 2 ? '2 dias' : d <= 4 ? '3 a 4 dias' : d <= 9 ? '5 a 9 dias' : '10+ dias'; }
  const FAIXAS = ['1 dia', '2 dias', '3 a 4 dias', '5 a 9 dias', '10+ dias', 'sem aging'];

  /** Classifica um registro do Monitoramento. base = nome da base do CGE (ex.: "MG CGE"). */
  function classificar(r, base) {
    const b = up(base), onde = up(r.scanName), prox = up(r.nextStation), op = txt(r.operateType);
    const noCge = onde === b, expedicao = RX_EXPED.test(op), prob = RX_PROB.test(op);
    if (RX_NAOCHEGOU.test(String(r.problemName || '')) && !noCge) return 'nchegou';
    if (noCge && expedicao) return 'nosso';
    if (noCge) return 'recebido';
    if (expedicao && prox === b) return 'caminho';
    if (prob) return 'outros';
    return 'outros';
  }
  /** Sentido da marca "expedido, mas não chegou" do JMS: quem marcou e em que situação o pacote está. '' se o pacote não tem a marca. */
  function marca(r, base) {
    if (!RX_NAOCHEGOU.test(String(r.problemName || ''))) return '';
    const b = up(base), noCge = up(r.scanName) === b, op = txt(r.operateType), prob = RX_PROB.test(op), exp = RX_EXPED.test(op);
    if (!noCge && prob) return 'Outra base marcou (conferir se fomos nós que enviamos)';
    if (!noCge && exp && up(r.nextStation) === b) return 'Enviado a nós por outra base e ainda não recebemos';
    if (!noCge) return 'Outra base marcou (outro bipe)';
    if (prob) return 'Nós marcamos no CGE (bipe problemático)';
    return 'Marca do JMS; hoje parado no CGE (' + tipoNome(op) + ')';
  }
  function subtipo(r, base) {
    const op = tipoNome(r.operateType);
    if (RX_NAOCHEGOU.test(String(r.problemName || '')) && up(r.scanName) !== up(base)) return 'JMS marcou: expedida, mas não chegou';
    return RX_CHEG.test(op) ? 'Chegada no CGE (sem ensacar/expedir)' : RX_LOTE.test(op) ? 'Inserido em lote (ensacado, não expedido)' : RX_PROB.test(op) ? 'Pacote problemático' : op || '(sem tipo)';
  }

  const inc = (o, k, n) => { o[k] = (o[k] || 0) + (n || 1); };
  /** Agrega o Monitoramento por grupo, turno do último bipe, faixa de aging, base e sub-tipo. */
  function agregar(recs, base, now) {
    const out = { total: recs.length, grupos: {}, marcas: {}, now: now || new Date() };
    GRUPOS.forEach(g => out.grupos[g.id] = { n: 0, turno: { T1: 0, T2: 0, T3: 0 }, faixa: {}, bases: {}, sub: {}, produtos: {}, maisAntigo: 0 });
    recs.forEach(r => {
      const g = out.grupos[classificar(r, base)], d = parse(r.operateTime), ag = agingDias(r.overType);
      g.n++; if (d) g.turno[turnoDe(d)]++;
      const mk = marca(r, base); if (mk) { const o = out.marcas[mk] = out.marcas[mk] || { n: 0, T1: 0, T2: 0, T3: 0 }; o.n++; if (d) o[turnoDe(d)]++; }
      inc(g.faixa, faixa(ag)); inc(g.bases, txt(r.scanName) || '(sem base)'); inc(g.sub, subtipo(r, base)); inc(g.produtos, txt(r.orderSourceName || r.abbreviation) || '(sem origem)');
      if (ag != null && ag > g.maisAntigo) g.maisAntigo = ag;
    });
    return out;
  }
  const topo = (o, n) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n || 8);

  // etapas do fluxo no CGE, na ordem em que acontecem
  const ETAPAS = [
    { id: 'chegada', nome: '1 · Chegada no CGE', rx: /chegada/i },
    { id: 'descarga', nome: '2 · Descarga', rx: /descarga/i },
    { id: 'lote', nome: '3 · Ensacado (inserido em lote)', rx: /lote|saca/i },
    { id: 'carregamento', nome: '4 · Carregado na viagem', rx: /carregamento/i },
    { id: 'expedicao', nome: '5 · Expedido (saída do CGE)', rx: /expedi/i }
  ];
  const etapaDe = tipo => { const t = tipoNome(tipo); if (RX_PROB.test(t)) return 'problema'; const e = ETAPAS.find(x => x.rx.test(t)); return e ? e.id : ''; };
  const nomeEtapa = id => id === 'problema' ? 'Bloqueado · pacote problemático' : (ETAPAS.find(x => x.id === id) || { nome: id || '(etapa não identificada)' }).nome;

  // categorias clínicas do "expedido, mas não chegou": quem MANDOU × quem MARCOU
  const CATEGORIAS = [
    { id: 'A', nome: 'A · Mandaram PARA o CGE e o CGE marcou "expedido, mas não chegou"', cor: '#c8102e' },
    { id: 'B', nome: 'B · O CGE MANDOU e outras bases marcaram "expedido, mas não chegou"', cor: '#b45309' },
    { id: 'C', nome: 'C · Envio de terceiros, marcado por outra base (não é do CGE)', cor: '#0369a1' },
    { id: 'D', nome: 'D · O CGE mandou e o próprio CGE marcou (conferir)', cor: '#7c4dff' },
    { id: 'E', nome: 'E · Sem histórico: não dá para dizer quem mandou', cor: '#5f6e7c' }
  ];
  /** Categoria de um pacote com a marca do JMS. v = resultado de verificarPacote (opcional). Sem verificação, usa só o Monitoramento (provisório). */
  function categoria(m, v, base) {
    if (!marca(m, base)) return '';
    const b = up(base), marcCge = up(m.scanName) === b || (RX_EXPED.test(txt(m.operateType)) && up(m.nextStation) === b); // expedido por outra base com destino CGE: quem acusa a falta é o CGE
    let env = '';
    if (v && v.sentido) env = /Nós enviamos/.test(v.sentido) ? 'CGE' : 'OUTRA';
    else if (v && /Sem histórico|Erro/.test(v.situacao || '')) env = '';
    else if (!v) env = (up(m.scanName) !== b && RX_EXPED.test(txt(m.operateType)) && up(m.nextStation) === b) ? 'OUTRA' : '';
    if (!env) return 'E';
    return marcCge ? (env === 'OUTRA' ? 'A' : 'D') : (env === 'CGE' ? 'B' : 'C');
  }
  const catNome = id => (CATEGORIAS.find(c => c.id === id) || { nome: '(sem categoria)' }).nome;
  /** Contagem por categoria e turno do último bipe + matriz marcador × enviador. */
  function categorizar(mon, verif, base) {
    const out = { total: 0, cats: {}, provisorio: 0 };
    CATEGORIAS.forEach(c => out.cats[c.id] = { n: 0, T1: 0, T2: 0, T3: 0, verificados: 0 });
    mon.forEach(m => {
      const vv = verif && verif.get ? verif.get(String(m.billcode).trim()) : null, c = categoria(m, vv, base); if (!c) return;
      const o = out.cats[c]; o.n++; out.total++; if (vv) o.verificados++; else out.provisorio++;
      const d = parse(m.operateTime); if (d) o[turnoDe(d)]++;
    });
    return out;
  }

  /** Verifica UM pacote pelo histórico de bipes (todas as unidades). hist = registros da API de bipes da remessa. */
  function verificarPacote(hist, base, now) {
    const b = up(base), t = h => { const d = parse(h.scanDate); return d ? d.getTime() : 0; };
    const h = (hist || []).slice().sort((x, y) => t(x) - t(y));
    const r = { situacao: '', grupo: '', quem: '', quando: null, turno: '', operacao: '', destino: '', horasParado: '', depoisBase: '', depoisQuando: '', depoisQuem: '', bipesCge: 0, bipesTotal: h.length, parou: '', faltou: '', etapas: {}, sentido: '' };
    if (!h.length) { r.situacao = 'Sem histórico no JMS (janela)'; r.grupo = 'outros'; return r; }
    // bipe de pacote problemático não é leitura física: registrar "não chegou" não é ter o pacote
    const noCge = h.filter(x => up(x.inputDept) === b && !RX_PROB.test(txt(x.scanType))); r.bipesCge = noCge.length;
    const soProblema = !noCge.length && h.some(x => up(x.inputDept) === b);
    if (!noCge.length) {
      const u = h[h.length - 1]; r.sentido = 'Enviaram para nós (ainda não recebemos)'; r.situacao = soProblema ? 'Só bipe problemático no CGE (sem leitura física do pacote)' : 'Sem passagem no CGE (ainda não recebemos)'; r.grupo = 'caminho'; r.parou = 'Em trânsito até o CGE'; r.faltou = nomeEtapa('chegada');
      r.quem = txt(u.scanEmp); r.quando = parse(u.scanDate); r.turno = turnoDe(r.quando); r.operacao = tipoNome(u.scanType); r.destino = txt(u.upOrNextStation);
    } else {
      const saida = noCge.filter(x => RX_EXPED.test(txt(x.scanType))).slice(-1)[0];
      const ult = noCge[noCge.length - 1];
      noCge.forEach(x => { const e = etapaDe(x.scanType); if (e) r.etapas[e] = { quem: txt(x.scanEmp), quando: parse(x.scanDate), turno: turnoDe(parse(x.scanDate)), lote: txt(x.belongNo) }; });
      const eu = etapaDe(ult.scanType), idx = ETAPAS.findIndex(x => x.id === eu);
      r.parou = nomeEtapa(eu); r.faltou = eu === 'problema' ? 'Resolver o problema e retomar o fluxo' : idx >= 0 && idx < ETAPAS.length - 1 ? ETAPAS[idx + 1].nome : idx === ETAPAS.length - 1 ? 'Chegada/bipe no destino' : '(não identificada)';
      if (saida) {
        const ts = t(saida), depois = h.filter(x => t(x) > ts && up(x.inputDept) !== b);
        r.sentido = 'Nós enviamos (saiu do CGE)'; r.quem = txt(saida.scanEmp); r.quando = parse(saida.scanDate); r.turno = turnoDe(r.quando); r.operacao = tipoNome(saida.scanType); r.destino = txt(saida.upOrNextStation);
        if (depois.length) { const d1 = depois[0]; r.situacao = 'Saiu do CGE e já foi movimentado no destino'; r.grupo = 'outros'; r.parou = 'Andou no destino'; r.faltou = ''; r.depoisBase = txt(d1.inputDept); r.depoisQuando = txt(d1.scanDate); r.depoisQuem = txt(d1.scanEmp); }
        else { r.situacao = 'Expedido por nós e SEM movimento no destino'; r.grupo = 'nosso'; r.parou = nomeEtapa('expedicao'); r.faltou = 'Bipe de chegada no destino' + (r.destino ? ' (' + r.destino + ')' : ''); }
      } else {
        r.sentido = 'Recebemos (não saiu do CGE)'; r.situacao = 'Recebido e NÃO movimentado por nós'; r.grupo = 'recebido';
        r.quem = txt(ult.scanEmp); r.quando = parse(ult.scanDate); r.turno = turnoDe(r.quando); r.operacao = tipoNome(ult.scanType);
      }
    }
    if (r.quando) r.horasParado = Math.max(0, Math.round(((now || new Date()) - r.quando) / 3600000));
    return r;
  }

  /** Verificação em lotes, sem estourar memória nem a requisição: busca(lote) -> registros de bipes; descarta os brutos a cada lote.
   *  o: { tam, pausa, limite, signal, progresso(p, msg), log, yield } */
  async function verificarEmLotes(recs, base, busca, o) {
    o = o || {}; const tam = o.tam || 100, pausa = o.pausa == null ? 600 : o.pausa, now = new Date();
    const lista = recs.slice(0, o.limite || recs.length), res = o.destino || new Map(); let falhas = 0, t0 = Date.now();
    const lotes = Math.ceil(lista.length / tam);
    for (let i = 0; i < lotes; i++) {
      if (o.signal && o.signal.aborted) { const e = new Error('Cancelado'); e.cancelado = true; throw e; }
      const parte = lista.slice(i * tam, (i + 1) * tam), ids = parte.map(r => String(r.billcode).trim());
      let regs = [];
      try { regs = await busca(ids); }
      catch (e) { if (e && (e.cancelado || e.name === 'Cancelado' || e.name === 'TokenInvalido')) throw e; falhas += parte.length; o.log && o.log(`Lote ${i + 1}/${lotes} falhou (${e.message}). Seguindo.`); regs = null; }
      if (regs) {
        const por = new Map(); regs.forEach(h => { const k = String(h.billNo == null ? '' : h.billNo).replace(/\.0$/, '').trim(); if (!por.has(k)) por.set(k, []); por.get(k).push(h); });
        ids.forEach(id => res.set(id, verificarPacote(por.get(id) || [], base, now)));
      } else ids.forEach(id => res.set(id, { situacao: 'Erro na consulta', grupo: 'outros', bipesCge: 0, bipesTotal: 0, parou: '', faltou: '', etapas: {} }));
      const dt = (Date.now() - t0) / 1000, falta = Math.round(dt / (i + 1) * (lotes - i - 1));
      o.progresso && o.progresso((i + 1) / lotes, `Verificando pacote a pacote: ${Math.min((i + 1) * tam, lista.length).toLocaleString('pt-BR')} de ${lista.length.toLocaleString('pt-BR')} · faltam ~${falta >= 60 ? Math.ceil(falta / 60) + ' min' : falta + ' s'}`);
      if (i < lotes - 1) await new Promise(r => setTimeout(r, pausa)); // respiro entre lotes: não sobrecarrega o JMS nem a tela
    }
    return { res, falhas, verificados: lista.length };
  }
  /** Estimativa antes de rodar (para a tela mostrar). Cada lote ~ 2,5 s de consulta + pausa. */
  function estimar(n, tam, pausa) { const lotes = Math.ceil(n / (tam || 100)); const s = lotes * (2.5 + (pausa == null ? 600 : pausa) / 1000); return { lotes, segundos: Math.round(s) }; }

  return { CATEGORIAS, catNome, categoria, categorizar, marca, ETAPAS, etapaDe, nomeEtapa, GRUPOS, G, classificar, subtipo, agregar, topo, verificarPacote, verificarEmLotes, estimar, FAIXAS, faixa, turnoDe, parse, tipoNome };
});
