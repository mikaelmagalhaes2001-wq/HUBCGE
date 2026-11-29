'use strict';
/* Aba "Piso e estimativas": coleta, conferência do saldo antigo, tela e planilhas. Usa as funções globais de painel.js. Somente leitura no JMS. */
(function () {
  const PX = window.PISOX;
  const U = { P: null, base: '', nome: 'MG CGE', R: null, busy: false, ctrl: null, msg: '', prog: 0, dias: 3, horas: 24, quando: null, meta: new Map(), fechadas: new Set(), falhas: [], conf: { feito: 0, total: 0 }, ver: 'rota', antigo: null, todos: false, tentouEm: 0 };
  const agora = () => agoraParede();
  const W = PX.W;
  const dataHora = t => { if (t == null) return ''; const d = new Date(t); return p2(d.getUTCDate()) + '/' + p2(d.getUTCMonth() + 1) + ' ' + p2(d.getUTCHours()) + ':' + p2(d.getUTCMinutes()); };
  const pct = v => (v == null ? '—' : (v * 100).toFixed(1).replace('.', ',') + '%');
  const CHAVE_HIST = 'pisoSairam', CHAVE_FOTO = 'pisoFoto', MIN_ATUALIZA = 10 * 60000;

  function opcoes() { return { signal: U.ctrl.signal, fetch: fetchJms, log() {}, pausa: 120 }; }
  const parar = e => e instanceof C.TokenInvalido || e instanceof C.Cancelado;
  function passo(msg, p) { U.msg = msg; if (p != null) U.prog = p; mostrar(); }
  // erro de desenho nunca interrompe a coleta
  function mostrar() { try { if (S.tab === 'piso') desenhar(); else if (S.tab === 'simples') resumo(); else if (S.tab === 'kpicarga' && !(document.activeElement && document.activeElement.id === 'kBusca')) abaKpi(); } catch (e) { console.error('[Piso] erro ao desenhar:', e); } }
  // redesenha o painel principal com as estimativas novas
  function publicar() { if (!S.items) return; try { analisar(); render(); } catch (e) { console.error('[Piso] erro ao atualizar o painel:', e); } }

  async function listaSec(extra, ini, fim) {
    const out = [];
    for (let pg = 1; pg <= 60; pg++) {
      const res = await fetchJms('https://gw.jtjms-br.com/transportation/tmsBranchTrackingDetail/page', { method: 'POST', headers: { authToken: token0(), lang: 'PT', langType: 'PT', timezone: 'GMT-0300', routeName: 'brancTaskTrackSearch', 'Content-Type': 'application/json;charset=utf-8' }, signal: U.ctrl.signal,
        body: JSON.stringify(Object.assign({ current: pg, size: 100, startDepartureTime: ini, endDepartureTime: fim, countryId: '1' }, extra)) });
      const j = await res.json(); if (j.code !== 1) throw new Error('Lista de secundárias: ' + (j.msg || j.code));
      const rs = (j.data && j.data.records) || []; out.push(...rs); if (rs.length < 100) break;
    }
    return out;
  }

  // lê os bipes (página única; secundária de carga = dois endpoints)
  async function bips(tipo, base, id, sec) {
    if (tipo === 'carga') return (await C.saidaBipesViagem(token0(), base, id, sec, opcoes())).regs;
    let r = await new C.SaidaBipesApi(token0(), base, { ...opcoes(), tipo: 'descarga' }).todos(id);
    if (sec) { const b = await new C.SaidaBipesApi(token0(), base, { ...opcoes(), tipo: 'descarga', sec: true }).todos(id); if (b.regs.length > r.regs.length) r = b; }
    if (r.cortado) U.falhas.push(id + ' · leitura incompleta');
    return r.regs;
  }

  // ---------- MOTOR EM SEGUNDO PLANO ----------
  // Com o motor ligado, esta tela NÃO lê o piso: mostra o último resultado salvo e acompanha o motor ao vivo (sem consultar o JMS em dobro).
  // Sem motor (navegador sem página invisível, demonstração), continua calculando aqui como antes.
  let modo = null, status = null;
  function usaMotor() {
    if (window.__MOTOR || (typeof DEMO !== 'undefined' && DEMO)) return Promise.resolve(false);
    if (!modo) modo = (async () => {
      try { if (!(chrome.runtime && chrome.runtime.sendMessage && chrome.storage.onChanged)) return false; const r = await chrome.runtime.sendMessage({ para: 'sw', tipo: 'piso:estado' }); if (!(r && r.motor)) return false; } catch (e) { return false; }
      U.cliente = true; if (U.busy && U.ctrl) U.ctrl.abort();
      try { const v = await chrome.storage.local.get(['pisoDias', 'pisoStatus']); if (v.pisoDias) U.dias = Number(v.pisoDias) || U.dias; aplicarStatus(v.pisoStatus); } catch (e) {}
      chrome.storage.onChanged.addListener((c, area) => {
        if (area !== 'local') return;
        if (c.pisoStatus) { aplicarStatus(c.pisoStatus.newValue); mostrar(); }
        if (c[CHAVE_FOTO]) aplicarFoto(c[CHAVE_FOTO].newValue);
      });
      return true;
    })();
    return modo;
  }
  function aplicarStatus(s) {
    if (!s) return; status = s;
    U.busy = !!s.ocupado; U.msg = s.msg || ''; U.prog = s.prog || 0; U.temDados = !!s.temDados;
    if (window.JMSProg) { if (U.busy) window.JMSProg.etapa(Math.round(U.prog * 100), U.prog > 0 ? 100 : 0, 'Lendo o JMS' + (U.msg ? ': ' + U.msg : ''), true); else window.JMSProg.fim(); }
    U.falhas = Array.from({ length: s.falhas || 0 }, (_, i) => (s.exemplos && s.exemplos[i]) || 'falha de leitura');
  }
  const comando = (nome, arg) => chrome.runtime.sendMessage({ para: 'sw', tipo: 'piso:comando', comando: nome, arg });
  async function baixarDoMotor(qual, botao) {
    const antes = botao && botao.textContent; if (botao) { botao.disabled = true; botao.textContent = 'gerando…'; }
    try {
      const r = await comando('planilha', { qual });
      if (!r || !r.b64) throw new Error((r && r.erro) || 'o motor não respondeu');
      const bin = atob(r.b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([u], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); a.download = r.nome; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    } catch (e) { alert('Não consegui gerar a planilha do piso: ' + e.message); }
    finally { if (botao) { botao.disabled = false; botao.textContent = antes; } }
  }

  async function coletar() {
    if (!window.__MOTOR && await usaMotor()) { try { await chrome.storage.local.set({ pisoDias: U.dias }); await comando('atualizar', { dias: U.dias }); } catch (e) { U.msg = 'erro ao falar com o motor: ' + e.message; mostrar(); } return; }
    if (U.busy) return;
    U.busy = true; U.tentouEm = Date.now(); U.inicioColeta = agora(); U.ctrl = new AbortController(); U.falhas = []; passo('lendo as listas de viagens…', 0.01);
    let completo = false;
    try {
      if (!(await lerToken())) throw new Error('Sem token do JMS. Abra o JMS em outra aba e tente de novo.');
      const sc = String(S.cfg.sc), hoje = dayStr(wallNow()), ini = addDay(hoje, -(U.dias + 3)) + ' 00:00:00', fim = addDay(hoje, 1) + ' 23:59:59';
      if (!U.P || U.base !== sc + '|' + U.dias) { U.P = PX.criar(U.nome); U.base = sc + '|' + U.dias; U.fechadas = new Set(); U.meta = new Map(); }
      const prim = await new C.SaidaListaApi(token0(), opcoes()).lote({ startCode: '', ini, fim });
      const secIn = await listaSec({ endCode: sc }, ini, fim), secOut = await listaSec({ startCode: sc }, ini, fim);
      const vivos = r => Number(r.shipmentState) !== 5;
      const andou = r => Number(r.shipmentState) >= 3 || !!(r.actualDepartureTime || r.appDepartureTime || r.actualUnlockTime || r.unlockTime || r.actualArrivalTime);
      // o que terminou antes da janela não muda o piso das últimas horas
      const limite = agora() - (U.dias * 24 + 3) * 3600000, antes = t => !!t && W(t) < limite;
      const ent = [], sai = [], vistos = new Set();
      const junta = (r, sec) => {
        if (!vivos(r)) return;
        const chega = String(r.startCode) !== sc && (sec ? String(r.endCode) === sc : true), sairia = String(r.endCode) !== sc && (sec ? String(r.startCode) === sc : true);
        if (chega && andou(r) && !antes(r.actualUnlockTime || r.unlockTime || r.actualArrivalTime) && !vistos.has('E' + r.shipmentNo)) { vistos.add('E' + r.shipmentNo); ent.push({ r, sec }); }
        if (sairia && !antes(r.actualDepartureTime || r.appDepartureTime) && (andou(r) || Number(r.shipmentState) === 2 || Number(r.scanMainWaybillNum) > 0 || r.loadStartTime) && !vistos.has('S' + r.shipmentNo)) { vistos.add('S' + r.shipmentNo); sai.push({ r, sec }); }
      };
      prim.forEach(r => junta(r, false)); secIn.forEach(r => junta(r, true)); secOut.forEach(r => junta(r, true));
      U.nome = (secOut[0] && secOut[0].startName) || (prim.find(r => String(r.startCode) === sc) || {}).startName || U.nome; U.P.base = U.nome;
      const total = sai.length + ent.length * 2; let feito = 0;
      const anda = txt => { feito++; passo(txt + ' (' + feito + ' de ' + total + ')', 0.03 + 0.95 * feito / Math.max(1, total)); };
      const velho = (t, h) => t && agora() - W(t) > h * 3600000;

      // 1) cargas na base (o que saiu do piso) — sempre antes das descargas, para o saldo nunca ficar maior que o real
      const ctrl = U.ctrl, morto = () => ctrl !== U.ctrl || ctrl.signal.aborted;
      await pool(sai, 3, async ({ r, sec }) => {
        if (morto()) return;
        const id = r.shipmentNo;
        U.meta.set('S' + id, { linha: r.shipmentName || r.lineName || '', destino: r.endName || '', pdep: r.plannedDepartureTime, lock: r.actuallockTime || r.lockTime || '' });
        if (!U.fechadas.has('S' + id)) try {
          PX.addCarga(U.P, id, await bips('carga', sc, id, sec));
          U.P.saidas.get(id).linha = PX.nomeLinha(r.shipmentName || r.lineName);
          if (velho(r.actualDepartureTime, 3)) U.fechadas.add('S' + id);
        } catch (e) { if (parar(e)) throw e; U.falhas.push(id + ' · carga: ' + e.message); }
        anda('lendo o que foi carregado');
      });
      // 2) descargas na base
      await pool(ent, 3, async ({ r, sec }) => {
        if (morto()) return;
        const id = r.shipmentNo, m = U.meta.get('E' + id) || { id, sec };
        m.chegou = !!(r.actualUnlockTime || r.unlockTime || r.actualArrivalTime || Number(r.shipmentState) === 4); m.chegouEm = W(r.actualUnlockTime || r.unlockTime || r.actualArrivalTime); m.origem = String(r.startCode); m.destinoBase = String(r.endCode) === sc; m.chegadaVeiculo = W(r.actualArrivalTime || r.actualUnlockTime || r.unlockTime); m.linha = r.shipmentName || r.lineName || ''; m.origemNome = r.startName || String(r.startCode); U.meta.set('E' + id, m);
        if (!U.fechadas.has('E' + id)) try { PX.addDescarga(U.P, id, await bips('descarga', sc, id, sec)); }
        catch (e) { if (parar(e)) throw e; U.falhas.push(id + ' · descarga: ' + e.message); m.semDescarga = true; }
        anda('lendo o que foi recebido');
      });
      // 3) lista do próprio JMS com o que está parado na base há mais de 24h (inclui o estoque de antes deste sistema)
      passo('lendo o monitoramento em tempo real do JMS…', U.prog);
      try { await lerMonitor(); } catch (e) { if (parar(e)) throw e; U.falhas.push('monitoramento do JMS: ' + e.message); }
      completo = true; U.quando = agora(); U.antigo = null; recalcular(true); publicar(); mostrar(); await salvarFoto();
      // 3) o que cada viagem trouxe da origem (só alimenta os números "fora do total")
      await pool(ent, 3, async ({ r, sec }) => {
        if (morto()) return;
        const id = r.shipmentNo;
        if (!U.fechadas.has('E' + id)) try {
          PX.addOrigem(U.P, id, await bips('carga', String(r.startCode), id, sec));
          const e = U.P.entradas.get(id);
          if (e && e.ultimo && agora() - e.ultimo > 12 * 3600000 && !(U.meta.get('E' + id) || {}).semDescarga) U.fechadas.add('E' + id);
        } catch (e) { if (parar(e)) throw e; U.falhas.push(id + ' · origem: ' + e.message); }
        anda('completando o que ainda não foi bipado');
      });
      recalcular(false); publicar(); await salvarFoto(); passo('', 1);
      U.lidoAte = U.inicioColeta; U.falhasDaLeitura = U.falhas.slice();
      if (window.BacklogMotor) window.BacklogMotor.rodar(); // usa os mesmos bipes, sem reler o JMS
    } catch (e) {
      U.msg = e instanceof C.Cancelado ? (completo ? 'atualização interrompida' : 'coleta cancelada: o piso abaixo não foi atualizado') : 'erro: ' + e.message;
      if (!completo && !U.antigo) U.R = null;
      completo = false;
    } finally { U.busy = false; U.ctrl = null; mostrar(); }
    if (completo) await classificar();
  }

  // chamado pelo painel a cada atualização: mostra a última foto na hora e relê o piso quando está velho
  async function auto() {
    if (await usaMotor()) { await restaurarFoto(); mostrar(); return; }
    if (!window.__MOTOR && !U.R && !U.busy) await restaurarFoto();
    if (U.busy || Date.now() - U.tentouEm < (window.__MOTOR ? 5 * 60000 - 5000 : MIN_ATUALIZA)) return;
    await coletar();
  }

  function fotoDe() {
    const R = U.R, M = m => Array.from(m.entries());
    return { sc: String(S.cfg.sc), dias: U.dias, quando: U.quando, R: Object.assign({}, R, { linhas: R.linhas.slice(0, 1500), porSegmento: R.porSegmento.slice(0, 700), sobraRota: null, kpi: R.kpi ? Object.assign({}, R.kpi, { viagens: R.kpi.viagens.slice(0, 200), colaboradores: R.kpi.colaboradores.slice(0, 200), porIdColab: R.kpi.porIdColab.slice(0, U.limiteColab || 5000) }) : null, caminho: { rota: M(R.caminho.rota), descarregando: M(R.caminho.descarregando), encerrada: M(R.caminho.encerrada), totais: R.caminho.totais }, porViagemQtd: null }) };
  }
  async function salvarFoto() {
    if (!U.R || U.antigo) return;
    try { await chrome.storage.local.set({ [CHAVE_FOTO]: fotoDe() }); U.erroFoto = ''; }
    catch (e) { U.limiteColab = 1500; try { await chrome.storage.local.set({ [CHAVE_FOTO]: fotoDe() }); U.erroFoto = ''; } catch (e2) { U.erroFoto = e2.message; console.warn('[Piso] não salvou a foto:', e2.message); } }
  }
  function aplicarFoto(f) {
    if (!f || !f.R || f.sc !== String(S.cfg.sc) || f.dias !== U.dias) return;
    if (U.cliente && f.quando === U.quando && U.R && U.fotoVista === f.quando + '|' + f.R.total + '|' + !!f.R.semOrigem + '|' + f.R.aClassificar) return;
    if (!U.cliente && agora() - f.quando > 6 * 3600000) return;
    const m = a => new Map(a || []);
    U.fotoVista = f.quando + '|' + f.R.total + '|' + !!f.R.semOrigem + '|' + f.R.aClassificar;
    U.R = Object.assign(f.R, { caminho: { rota: m(f.R.caminho.rota), descarregando: m(f.R.caminho.descarregando), encerrada: m(f.R.caminho.encerrada), totais: f.R.caminho.totais } });
    U.quando = f.quando; U.antigo = f.quando; publicar(); mostrar();
  }
  async function restaurarFoto() {
    try { aplicarFoto((await chrome.storage.local.get([CHAVE_FOTO]))[CHAVE_FOTO]); } catch (e) { /* sem foto */ }
  }
  // piso por viagem para o painel principal; desconta o que a viagem carregou depois do cálculo (senão contaria duas vezes)
  function estimativasPorId() {
    const R = U.R; if (!R || !R.estPorId) return null;
    const atual = {}; (S.items || []).forEach(it => { atual[it.id] = Number(it.qtd) || 0; });
    const o = {}; Object.keys(R.estPorId).forEach(id => { const x = R.estPorId[id]; o[id] = { doPiso: Math.max(0, x.doPiso - Math.max(0, (atual[id] || 0) - x.qtdRef)), varias: x.varias }; });
    return o;
  }

  async function lerMonitor() {
    let total = 0; const unicos = new Map();
    for (let passe = 1; passe <= 3; passe++) {
      const api = new C.ExpedicaoApi(token0(), { signal: U.ctrl.signal, fetch: fetchJms, log() {}, pausa: 100 });
      const regs = await api.lote([]); total = Number(api.total) || regs.length; regs.forEach(r => unicos.set(r.billcode, r));
      if (unicos.size >= total * 0.999) break;                      // a lista muda enquanto é lida; relê só se faltar de verdade
    }
    if (unicos.size < total * 0.99) throw new Error('lista incompleta: ' + unicos.size + ' de ' + total);
    U.monTotal = total; PX.definirMonitor(U.P, Array.from(unicos.values()));
  }

  // 5) em lote x solto: o JMS filtra o histórico pelo bipe "inserida em lote". Quem já está em lote não é consultado de novo.
  async function classificar() {
    if (U.busy || !U.P || !U.R) return;
    const lista = PX.aClassificar(U.P, agora(), U.horas, 30); if (!lista.length) return;
    U.busy = true; U.ctrl = new AbortController(); passo('separando em lote e solto…', 0);
    try {
      let feito = 0, ultimoCalc = Date.now();
      const ctrl = U.ctrl;
      // primeiro a esteira cruzada (500 por consulta): confirma quem está em lote sem consultar o histórico
      const resto = [], blocos = []; let errosEsteira = 0;
      for (let i = 0; i < lista.length; i += 500) blocos.push(lista.slice(i, i + 500));
      await pool(blocos, 3, async l => {
        if (ctrl !== U.ctrl || ctrl.signal.aborted) return;
        let sobra = l;
        if (errosEsteira < 3) try {                       // esteira fora do ar ou sem permissão: segue só pelo histórico
          const api = new C.EsteiraApi(token0(), { signal: ctrl.signal, fetch: fetchJms, log() {}, pausa: 0, esperas: [3] });
          sobra = PX.aplicarEsteira(U.P, l, await api.lote(l), agora());
        } catch (e) { if (parar(e)) throw e; if (++errosEsteira === 3) U.falhas.push('esteira: ' + e.message); }
        for (const b of sobra) resto.push(b);
        feito += l.length; passo('conferindo na esteira: ' + fmtN(feito) + ' de ' + fmtN(lista.length), feito / lista.length);
      });
      if (resto.length < lista.length) recalcular(false);
      const lotes = []; for (let i = 0; i < resto.length; i += 200) lotes.push(resto.slice(i, i + 200));
      feito = 0;
      await pool(lotes, 6, async l => {
        if (ctrl !== U.ctrl || ctrl.signal.aborted) return;
        try {
          const api = new C.ScanApi(token0(), { signal: U.ctrl.signal, fetch: fetchJms, log() {}, pausa: 0, janelaDias: 1, tipoBipe: '建包扫描' });
          const regs = await api.lote(l);
          if (api.total != null && regs.length < Number(api.total)) throw new Error('resposta incompleta');
          PX.aplicarLote(U.P, l, regs, agora());
        } catch (e) { if (parar(e)) throw e; U.falhas.push('em lote: ' + e.message); }
        // recalcular percorre mais de um milhão de pacotes (≈2 s de tela travada): no máximo uma vez a cada 90 s
        feito += l.length; if (Date.now() - ultimoCalc > 90000) { ultimoCalc = Date.now(); recalcular(false); }
        passo('separando em lote e solto: ' + fmtN(feito) + ' de ' + fmtN(resto.length), feito / resto.length);
      });
      passo('', 1);
    } catch (e) { U.msg = e instanceof C.Cancelado ? 'separação interrompida' : 'erro: ' + e.message; }
    finally { U.busy = false; U.ctrl = null; recalcular(false); publicar(); await salvarFoto(); mostrar(); }
  }

  async function carregarConferidos() {
    try { const v = (await chrome.storage.local.get([CHAVE_HIST]))[CHAVE_HIST] || {}; Object.keys(v).forEach(b => { const r = U.P.rec.get(b); if (r && v[b][1] === r.t) U.P.hist.set(b, { c: v[b][0], em: v[b][1] }); }); } catch (e) { /* sem cache */ }
  }
  // guarda só quem já saiu (não muda mais); quem está na base é conferido de novo a cada vez
  async function salvarConferidos() {
    const v = {}; U.P.hist.forEach((h, b) => { if (h.c === 'SAIU DA BASE' || h.c === 'EM OUTRA BASE') v[b] = [h.c, h.em]; });
    try { await chrome.storage.local.set({ [CHAVE_HIST]: v }); } catch (e) { console.warn('[Piso] não guardou a conferência:', e.message); }
  }

  async function conferir() {
    if (U.busy || !U.P || !U.R) return;
    const lista = PX.aConferir(U.P, agora(), U.horas, U.dias * 24); if (!lista.length) { passo('', 1); return; }
    U.busy = true; U.ctrl = new AbortController(); U.conf = { feito: 0, total: lista.length }; passo('conferindo o histórico…', 0);
    try {
      const lotes = []; for (let i = 0; i < lista.length; i += 100) lotes.push(lista.slice(i, i + 100));
      let n = 0;
      await pool(lotes, 3, async lote => {
        try {
          const api = new C.ScanApi(token0(), { signal: U.ctrl.signal, fetch: fetchJms, log() {}, pausa: 120, janelaDias: U.dias + 3 });
          const regs = await api.lote(lote);
          if (api.total != null && regs.length < Number(api.total)) throw new Error('histórico veio incompleto');
          PX.aplicarHistorico(U.P, lote, regs);
        } catch (e) { if (parar(e)) throw e; U.falhas.push('histórico: ' + e.message); }
        U.conf.feito += lote.length; if (++n % 6 === 0) { recalcular(false); publicar(); await salvarConferidos(); }
        passo('conferindo o histórico: ' + fmtN(U.conf.feito) + ' de ' + fmtN(U.conf.total) + ' pacotes', U.conf.feito / U.conf.total);
      });
      passo('', 1);
    } catch (e) { U.msg = e instanceof C.Cancelado ? 'conferência pausada (o que já foi conferido está valendo)' : 'erro: ' + e.message; }
    finally { U.busy = false; U.ctrl = null; await salvarConferidos(); recalcular(false); publicar(); await salvarFoto(); mostrar(); }
  }

  function situacaoChegada(id) {
    const m = U.meta.get('E' + id) || {}, e = U.P.entradas.get(id) || {}, orig = (U.P.orig.get(id) || []).length;
    // chegada antiga com sobra sem bipe não é mais "veículo no pátio"
    if (m.chegouEm && agora() - m.chegouEm > 24 * 3600000) return 'encerrada';
    if (!e.ultimo) return m.chegou ? 'descarregando' : 'rota';
    const parada = (agora() - e.ultimo) / 60000, feito = orig ? e.bipados / orig : 1;
    return parada > 90 && feito >= 0.9 ? 'encerrada' : 'descarregando';   // descarga incompleta, mesmo parada há horas, não é "encerrada"
  }

  function recalcular(semOrigem) {
    const P = U.P, now = agora(); if (!P || U.antigo) return;
    const R = PX.calcular(P, now, { confiavelH: U.horas, janelaH: U.dias * 24, desdeCobertura: now - 24 * 3600000 });
    R.caminho = PX.aCaminho(P, situacaoChegada); R.semOrigem = !!semOrigem && !(U.R && U.R.caminho && !U.R.semOrigem);
    R.estimativas = estimativas(R);
    R.kpi = PX.kpiCarga(P, now - U.dias * 24 * 3600000, id => U.meta.get('S' + id));
    U.R = R;
  }

  // saídas do dia (tela principal) ainda sem lacre, com a estimativa de horário e o que há no piso para cada uma
  function estimativas(R) {
    const prep = S.histPrep || [];
    const abertas = (S.A ? S.A.L : []).filter(t => !t.cancel && !t.saiu && t.status !== 'CARREGADA LACRADA').map(t => {
      const v = { id: t.id, linha: t.name, destino: t.dest, pdep: t.pdep, qtd: t.qtd, status: t.status, passa: !!t.passa };
      v.est = PX.estimar(prep, v, agora()); return v;
    });
    // rota de passagem que ainda não bipou carga aqui não disputa o piso (nas levantadas em 25/11 nenhuma carregou no CGE)
    const disputam = abertas.filter(v => !(v.passa && !(v.qtd > 0)));
    const saldo = PX.saldoRotas(U.P, agora(), 48), porChave = new Map(saldo.map(g => [g.chave, g]));
    const al = PX.alocar(U.P, { porRota: saldo }, R.caminho, disputam);
    abertas.forEach(v => { if (!al.porViagem.has(v.id)) al.porViagem.set(v.id, { rotas: [], doPiso: 0, disponivel: 0, aCaminho: 0, varias: false }); });
    R.estPorId = {};
    return abertas.map(v => {
      const a = al.porViagem.get(v.id), chv = String(v.destino).indexOf('CHV') >= 0;
      R.estPorId[v.id] = { doPiso: a.doPiso, qtdRef: v.qtd, varias: a.varias || chv };
      const rit = (U.P.saidas.get(v.id) || {}).ritmo;
      const carreg = rit ? { saca: rit.nSaca, batido: rit.nBatido, sacas: rit.sacas } : null;
      const rq = a.rotas.reduce((s, k) => { const g = porChave.get(k); if (g) { s.saca += g.saca; s.batido += g.batido; s.outros += g.outros; } return s; }, { saca: 0, batido: 0, outros: 0 });
      return { v, e: v.est, a, carreg, rq, c: PX.estimarCarga(v.qtd, a.doPiso, v.passa ? null : v.est) };
    }).sort((x, y) => (W(x.v.pdep) || 0) - (W(y.v.pdep) || 0));
  }

  const horaEst = e => (!e || e.saida == null ? 'sem histórico' : e.vencida ? 'passou de ' + dataHora(e.saida) : dataHora(e.saida));

  // ---------- planilhas ----------
  function abas() {
    const R = U.R, S1 = [];
    const ex = R.excluidos;
    S1.push({ name: 'Piso - resumo', head: ['Indicador', 'Pacotes'], widths: [74, 18], rows: [
      ['Gerado em', dataHora(R.agora)], ['PISO (recebido na base e não carregado)', R.total], ['  · em saca sem carga', R.emLote], ['  · batidos (solto / volumoso) sem carga', R.semLote], ['  · pacote problemático parado', R.problema], ['  · ainda separando entre lote e solto', R.aClassificar],
      ['Origem: recebido há até ' + U.horas + 'h (bipe de descarga sem bipe de carga)', R.recente], ['Origem: parado há mais de ' + U.horas + 'h (monitoramento em tempo real do JMS, inclui estoque antigo)', R.parado],
      ['Fora do piso · a caminho da base', R.caminho.totais.rota], ['Fora do piso · veículo no pátio ou descarga incompleta, sem bipe', R.caminho.totais.descarregando], ['Fora do piso · chegada há mais de 24h ou descarga 90% e parada, sobra sem bipe (conferir)', R.caminho.totais.encerrada],
      ['Cobertura: carregados nas últimas 24h que tinham bipe de descarga', R.cobertura == null ? '' : pct(R.cobertura)], ['Fora do piso · "pacote problemático" parado sem bipe de descarga (sem prova de recebimento)', R.problemaSemRec || 0], ['Falhas de leitura nesta coleta', U.falhas.length]] });
    const hr = ['Rota (próxima parada)', 'Piso', 'Em saca', 'Batidos', 'Problemático', 'Separando', 'Há mais de 24h', 'Destinos', 'Mais antigo', 'A caminho', 'Descarregando sem bipe'];
    S1.push({ name: 'Piso por rota', head: hr, filter: true, widths: [30, 12, 12, 12, 14, 12, 14, 10, 16, 12, 20], rows: R.porRota.map(r => [r.chave, r.n, r.emLote, r.semLote, r.problema, r.aClass, r.h24, r.destinos, dataHora(r.maisAntigo), R.caminho.rota.get(r.chave) || 0, R.caminho.descarregando.get(r.chave) || 0]) });
    S1.push({ name: 'Piso por segmento', head: ['Segmento (plano de docas)', 'Base de entrega', 'Rota', 'Doca', 'Piso', 'Em saca', 'Batidos', 'Há mais de 24h', 'Mais antigo'], filter: true, widths: [28, 22, 24, 14, 12, 12, 12, 14, 16], rows: R.porSegmento.map(r => [r.seg, r.destino, r.rota, r.doca, r.n, r.emLote, r.semLote, r.h24, dataHora(r.maisAntigo)]) });
    S1.push({ name: 'Piso por doca', head: ['Doca', 'Piso', 'Em saca', 'Batidos', 'Há mais de 24h', 'Destinos'], widths: [30, 12, 12, 12, 14, 10], rows: R.porDoca.map(r => [r.chave, r.n, r.emLote, r.semLote, r.h24, r.destinos]) });
    S1.push({ name: 'Piso por idade', head: ['Tempo parado', 'Piso'], widths: [28, 12], rows: R.porIdade.map(f => [f.faixa, f.n]) });
    S1.push({ name: 'Piso destino x situação', head: ['Base de entrega', 'Situação', 'Rota', '% histórico nessa rota', 'Segmento', 'Doca', 'Pacotes', 'Há mais de 24h'], filter: true, widths: [24, 32, 24, 20, 24, 14, 10, 14], rows: R.linhas.map(l => [l.destino, l.situacao, l.rota, l.rotaPct == null ? '' : Math.round(l.rotaPct * 100) + '%', l.seg, l.doca, l.n, l.h24]) });
    S1.push({ name: 'Estimativa de saída', head: ['ID Viagem', 'Linha', 'Destino', 'Situação', 'Saída planejada', 'Saída estimada', 'Faixa: cedo', 'Faixa: tarde', 'Viagens do histórico', 'Base do histórico', 'Já carregado', 'No piso para esta saída (alocação)', 'No piso nas rotas dela (total)', 'A caminho / descarregando nas rotas', 'ESTIMATIVA DE CARGA', 'Base da estimativa', 'Volume típico', 'Rotas', 'Carregado em saca', 'Carregado batido', 'No piso das rotas: em saca', 'No piso das rotas: batidos'], roxo: [5, 14], filter: true, widths: [20, 30, 18, 18, 16, 18, 14, 14, 12, 22, 12, 18, 18, 20, 14, 12, 10, 50, 16, 16, 18, 18],
      rows: R.estimativas.map(({ v, e, a, c, carreg, rq }) => [v.id, v.linha, v.destino, v.status, v.pdep || '', horaEst(e), e && e.cedo ? dataHora(e.cedo) : '', e && e.tarde ? dataHora(e.tarde) : '', e ? e.base : 0, e ? e.de : '', v.qtd, a.doPiso, a.disponivel, a.aCaminho, c ? c.vol : '', c ? c.fonte : '', e && e.volTipico ? e.volTipico : '', a.rotas.join(' | '), carreg ? carreg.saca : '', carreg ? carreg.batido : '', rq ? rq.saca : '', rq ? rq.batido : '']) });
    S1.push({ name: 'Método', head: ['Como os números são calculados'], widths: [150], rows: [
      ['PISO = somente o que foi RECEBIDO na base e não foi carregado. Até 24h: bipe de descarregamento sem bipe de carregamento depois (bipes lidos em página única; carga de secundária nos dois endpoints). Acima de 24h: a lista do próprio JMS em Monitoramento de movimentação em tempo real (última operação do pacote), sem quem tem bipe de carga depois.'],
      ['EM SACA = bipe "Encomenda inserida em lote" na base. BATIDO = recebido sem esse bipe (solto, volumoso ou ainda não processado). Os dois somam no piso e na estimativa de carga.'],
      ['Entrada pela balança/DWS (conferência de 27/11, 120 batidos já carregados): 115 tinham bipe de descarga na base e 110 apareciam na lista de bipes do veículo, que é o que o piso lê. 5 só tinham a descarga da balança sem viagem ligada e 5 foram carregados sem nenhum bipe de entrada: esses 10 não aparecem no piso das primeiras 24h (depois entram pelo monitoramento do JMS, se continuarem parados).'],
      ['Medição de 25/11: 100 pacotes recebidos no dia e sem carga, todos com o último registro na base; dos parados no monitor como "inserida em lote" (4.938), nenhum tinha bipe de carga depois.'],
      ['O número é de registro no JMS, não contagem física. Pacote que entrou sem bipe de descarga e está parado há menos de 24h não aparece (ver "fora do piso").'],
      ['ESTIMATIVA DE CARGA = já carregado + piso da rota (recebido nas últimas 48h e não carregado). O histórico só é usado quando não há nada no piso da rota.'],
      ['Teste com o piso no início da carga, 22 a 25/11: 66 viagens secundárias: erro mediano 10% (482 pacotes), 46 dentro de 20%, 51 dentro de 30%; soma prevista 299.342 x real 312.602. CHV (12 viagens): erro mediano 47% e soma 27% abaixo do real (136.597 x 186.813).'],
      ['Quando outra saída posterior usa a mesma rota, o piso é repartido em ordem de horário com teto no volume alto da linha. O JMS não diz em qual veículo cada pacote vai.'],
      ['SAÍDA ESTIMADA = planejada + (lacre − planejado) típico + (saída − lacre) típico da linha. Teste: 130 de 153 viagens com estimativa, erro mediano 9 min, 86% até 30 min, 95% até 60 min.'],
      ['Rota = próxima parada para onde a base de entrega foi carregada. Segmento e doca: plano de docas (foto de 22/11).']].concat(U.falhas.slice(0, 200).map(f => ['Falha: ' + f])) });
    return S1.concat(abasKpi());
  }
  async function baixar(specs, nome) {
    const wb = new ExcelJS.Workbook(); wb.creator = 'Painel CGE'; abasEmWb(wb, specs); const bytes = await wb.xlsx.writeBuffer();
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); a.download = nome; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  function listaPacotes() {
    const rows = [], now = U.R.agora, P = U.P;
    const linha = (b, d, t, sit, origem, viagem) => { const rt = PX.rotaDe(P, d), sg = PX.segmentoDe(d); rows.push([b, d, rt ? rt.proxima : sg.ant, sg.seg, sg.doca, sit, dataHora(t), Math.round((now - t) / 360000) / 10, origem, viagem]); };
    P.rec.forEach((r, b) => { const s = P.sai.get(b); if (s != null && s >= r.t) return; if (now - r.t > U.horas * 3600000 || (P.mon && P.mon.has(b))) return; const l = P.lote.get(b); linha(b, r.d, r.t, !l || l.rec !== r.t ? 'A CLASSIFICAR' : l.v ? 'EM LOTE' : 'SEM LOTE', 'recebido há até ' + U.horas + 'h', r.v); });
    if (P.mon) P.mon.forEach((x, b) => { const s = P.sai.get(b); if (s != null && s >= x.t - 60000) return; if (/problem|问题/i.test(x.op) && !P.rec.has(b)) return; linha(b, x.d, x.t, /problem|问题/i.test(x.op) ? 'PROBLEMÁTICO' : /inserida em lote|建包/i.test(x.op) ? 'EM LOTE' : 'SEM LOTE', 'monitoramento do JMS', ''); });
    rows.sort((a, b) => String(a[2]).localeCompare(String(b[2])) || String(a[1]).localeCompare(String(b[1])) || b[7] - a[7]);
    return [{ name: 'Pacotes no piso', head: ['Remessa', 'Base de entrega', 'Rota', 'Segmento', 'Doca', 'Situação', 'Desde', 'Horas parado', 'Origem do dado', 'Viagem de chegada'], filter: true, widths: [18, 24, 24, 24, 14, 18, 14, 12, 28, 20], rows }];
  }

  // ---------- tela ----------
  const hhmmDe = t => dataHora(t).slice(6);
  function situacaoTxt() {
    const R = U.R, partes = [];
    if (R) partes.push((U.antigo && !U.cliente ? 'última leitura salva ' : 'atualizado ') + dataHora(U.quando) + ' · recebidos nas últimas ' + U.dias * 24 + 'h');
    if (U.cliente) {
      const idade = U.quando ? Math.max(0, Math.round((agora() - U.quando) / 60000)) : null, mudo = status && Date.now() - status.vivo > 180000;
      partes.push(mudo ? 'motor em segundo plano sem resposta há ' + Math.round((Date.now() - status.vivo) / 60000) + ' min' : 'atualiza sozinho em segundo plano' + (idade != null ? ' (número de ' + idade + ' min atrás)' : ''));
      if (!mudo && idade != null && idade >= 30) partes.push('ATENÇÃO: sem leitura nova há ' + idade + ' min (confira se o JMS está aberto e logado)');
      if (status && status.erro) partes.push(status.erro);
      if (status && status.erroFoto) partes.push('não consegui salvar o resultado: ' + status.erroFoto);
    }
    if (U.busy) partes.push(U.msg + ' ' + Math.round(U.prog * 100) + '%'); else if (U.msg) partes.push(U.msg);
    return partes.join(' · ') || 'iniciando a leitura do piso…';
  }
  function barra() { return U.busy ? `<div class="pbarra"><i style="width:${Math.round(U.prog * 100)}%"></i></div>` : ''; }

  function tabela(head, rows, max) { return tabelaSheet({ head, rows: rows.slice(0, max || 300) }, { h: 460 }); }

  // ---------- indicadores de carregamento ----------
  const tempo = m => (m == null ? '—' : m >= 60 ? Math.floor(m / 60) + 'h' + p2(Math.round(m % 60) % 60) : Math.round(m) + 'min');
  const num = (v, d) => (v == null ? '—' : Number(v).toLocaleString('pt-BR', { maximumFractionDigits: d || 0 }));
  const seg = v => (v == null ? '—' : num(v, 1) + ' s');
  const HEAD_ROTA = ['Rota (linha)', 'Viagens com lacre', 'Duração da carga (1º ao último bipe)', 'Tempo ativo', 'Maior pausa', 'Pacotes/h ativa', 'Sacas/h ativa', 'Entre sacas', 'Entre batidos', 'Último bipe → lacre', 'Pacotes em saca', 'Pacotes batidos', '% batido', 'Sacas', 'Espera sacaria (mediana)', 'Espera batido (mediana)', 'Espera geral (90% até)'];
  const linhaRota = l => [l.linha, l.encerradas, tempo(l.durMin), tempo(l.ativoMin), tempo(l.maiorPausaMin), num(l.pacotesPorHoraAtiva), num(l.sacasPorHoraAtiva), seg(l.segEntreSacas), seg(l.segEntreBatidos), tempo(l.ultimoAteLacreMin), l.nSaca, l.nBatido, pct(l.pctBatido), l.sacas, tempo(l.espera.saca.medianaMin), tempo(l.espera.batido.medianaMin), tempo(l.espera.todos.p90Min)];
  const HEAD_VG = ['ID Viagem', 'Rota (linha)', 'Primeiro bipe', 'Último bipe', 'Duração', 'Tempo ativo', 'Pausas > 10 min', 'Maior pausa', 'Pacotes', 'Em saca', 'Batidos', 'Sacas', 'Pacotes/h ativa', 'Sacas/h ativa', 'Entre sacas', 'Operadores', 'Último bipe → lacre', 'Espera sacaria (mediana)', 'Espera batido (mediana)'];
  const linhaVg = v => [v.id, v.linha, dataHora(v.ini), dataHora(v.fim), tempo(v.durMin), tempo(v.ativoMin), v.pausas, tempo(v.maiorPausaMin), v.pacotes, v.nSaca, v.nBatido, v.sacas, num(v.pacotesPorHoraAtiva), num(v.sacasPorHoraAtiva), seg(v.segEntreSacas), v.operadores, tempo(v.ultimoAteLacreMin), tempo(v.espera.saca.medianaMin), tempo(v.espera.batido.medianaMin)];
  const HEAD_COL = ['Colaborador', 'IDs que participou', 'Pacotes bipados', 'Em saca', 'Batidos', '% batido', 'Sacas', 'Tempo ativo', 'Pacotes/h ativa', 'Primeiro bipe', 'Último bipe', 'Rotas'];
  const linhaCol = c => [c.nome, c.viagens, c.pacotes, c.nSaca, c.nBatido, pct(c.pctBatido), c.sacas, tempo(c.ativoMin), num(c.pacotesPorHoraAtiva), dataHora(c.ini), dataHora(c.fim), c.linhas.join(' | ')];
  const HEAD_IDC = ['ID Viagem', 'Rota (linha)', 'Colaborador', 'Pessoas no ID', 'Pacotes', '% do ID', 'Em saca', 'Batidos', 'Sacas', 'Primeiro bipe', 'Último bipe', 'Tempo ativo', 'Pacotes/h ativa'];
  const linhaIdc = c => [c.id, c.linha, c.nome, c.equipe, c.pacotes, pct(c.parte), c.nSaca, c.nBatido, c.sacas, dataHora(c.ini), dataHora(c.fim), tempo(c.ativoMin), num(c.pacotesPorHoraAtiva)];
  // linhas por ID x colaborador filtradas pelo que foi digitado (ID, rota ou nome)
  const filtroIdc = K => { const q = String(U.buscaId || '').trim().toUpperCase(); return q ? K.porIdColab.filter(c => (c.id + ' ' + c.linha + ' ' + c.nome).toUpperCase().indexOf(q) >= 0) : K.porIdColab; };
  const DEFINICOES = 'Espera = do bipe de descarga na base ao bipe de carga na base, pacote a pacote. Sacaria = bipe com lote BR…; batido = bipe sem lote. Tempo ativo = soma dos intervalos entre bipes de até 10 min (intervalo maior é pausa). Duração e ritmo por rota = mediana das viagens já lacradas. "Entre sacas" = mediana do intervalo entre o 1º bipe de uma saca e o da seguinte.';
  function abaKpi() {
    const el = $('vKpiCarga'); if (!el) return;
    const K = U.R && U.R.kpi;
    if (!K) { el.innerHTML = '<section class="card"><div class="empty">' + esc(situacaoTxt()) + '</div></section>'; return; }
    const g = K.geral, e = g.espera;
    const k = (cls, l, v, sub) => `<div class="kpi ${cls}"><div class="l">${l}</div><div class="big"><b>${v}</b></div><div class="s">${sub}</div></div>`;
    el.innerHTML = `<section class="card pcab"><div class="ch"><div><h2>Indicadores de carregamento</h2><small>${esc(situacaoTxt())} · ${fmtN(g.viagens)} viagens com carga, ${fmtN(g.encerradas)} já lacradas</small></div></div></section>
      <section class="kpis">${k('k-patio', 'Espera na base · sacaria', tempo(e.saca.medianaMin), 'mediana · 90% até ' + tempo(e.saca.p90Min) + ' · ' + fmtN(e.saca.n) + ' pacotes')}${k('k-carga', 'Espera na base · batido', tempo(e.batido.medianaMin), 'mediana · 90% até ' + tempo(e.batido.p90Min) + ' · ' + fmtN(e.batido.n) + ' pacotes')}${k('k-vol', 'Duração da carga', tempo(g.durMin), 'ativo ' + tempo(g.ativoMin) + ' · maior pausa ' + tempo(g.maiorPausaMin))}${k('k-blue', 'Ritmo por hora ativa', num(g.pacotesPorHoraAtiva), 'pacotes · ' + num(g.sacasPorHoraAtiva) + ' sacas')}${k('k-desc', 'Intervalo entre bipes', seg(g.segEntreSacas), 'entre sacas · ' + seg(g.segEntreBatidos) + ' entre batidos')}${k('k-mid', 'Composição', pct(g.pctBatido), 'batido · ' + fmtN(g.nSaca) + ' em ' + fmtN(g.sacas) + ' sacas')}${k('k-pend', 'Último bipe → lacre', tempo(g.ultimoAteLacreMin), 'mediana das lacradas')}</section>
      <section class="card" style="margin-bottom:14px"><div class="ch"><div><h2>Por rota</h2><small>${esc(DEFINICOES)}</small></div></div>${tabelaSheet({ head: HEAD_ROTA, rows: K.linhas.map(linhaRota) }, { h: 460 })}</section>
      <section class="card" style="margin-bottom:14px"><div class="ch"><div><h2>Por colaborador</h2><small>todos que biparam carga nos últimos ${U.dias} dias · quem aparece como EQUIPAMENTO é bipe automático · pacotes/h conta só o tempo ativo da própria pessoa</small></div></div>${tabelaSheet({ head: HEAD_COL, rows: K.colaboradores.slice(0, 200).map(linhaCol) }, { h: 420 })}</section>
      <section class="card" style="margin-bottom:14px"><div class="ch"><div><h2>Quem carregou cada ID</h2><small>digite o ID da viagem, a rota ou o nome</small></div><div class="ttools"><input type="search" id="kBusca" placeholder="ID, rota ou nome" value="${esc(U.buscaId || '')}"></div></div><div id="kIdc">${tabelaSheet({ head: HEAD_IDC, rows: filtroIdc(K).slice(0, 250).map(linhaIdc) }, { h: 420 })}</div></section>
      <section class="card"><div class="ch"><div><h2>Por viagem</h2><small>mais recentes primeiro · inclui as que ainda estão carregando</small></div></div>${tabelaSheet({ head: HEAD_VG, rows: K.viagens.slice(0, 120).map(linhaVg) }, { h: 460 })}</section>`;
    const b = $('kBusca'); if (b) b.oninput = () => { U.buscaId = b.value; const d = $('kIdc'); if (d) d.innerHTML = tabelaSheet({ head: HEAD_IDC, rows: filtroIdc(K).slice(0, 250).map(linhaIdc) }, { h: 420 }); };
  }
  function abasKpi() {
    const K = U.R && U.R.kpi; if (!K) return [];
    const larg = n => Array.from({ length: n }, (_, i) => (i < 2 ? 28 : 15));
    const g = K.geral, e = g.espera, linhaEsp = (nome, x) => [nome, x.n, tempo(x.medianaMin), tempo(x.mediaMin), tempo(x.p90Min)];
    return [{ name: 'KPI espera por pacote', head: ['Tipo', 'Pacotes', 'Mediana', 'Média', '90% até'], widths: [24, 12, 12, 12, 12], rows: [linhaEsp('Sacaria (lote BR…)', e.saca), linhaEsp('Batido (sem lote)', e.batido), linhaEsp('Geral', e.todos), ['', null, '', '', ''], [DEFINICOES, null, '', '', '']] },
      { name: 'KPI carga por rota', head: HEAD_ROTA, filter: true, widths: larg(HEAD_ROTA.length), rows: K.linhas.map(linhaRota) },
      { name: 'KPI por colaborador', head: HEAD_COL, filter: true, widths: HEAD_COL.map((_, i) => (i === 0 || i === 11 ? 40 : 15)), rows: K.colaboradores.map(linhaCol) },
      { name: 'KPI ID x colaborador', head: HEAD_IDC, filter: true, widths: HEAD_IDC.map((_, i) => (i < 3 ? 32 : 13)), rows: K.porIdColab.map(linhaIdc) },
      { name: 'KPI carga por viagem', head: HEAD_VG, filter: true, widths: larg(HEAD_VG.length), rows: K.viagens.map(linhaVg) }];
  }

  // faixa na página inicial: o piso sem precisar abrir a aba
  function resumo() {
    const el = $('sPiso'); if (!el) return; const R = U.R;
    el.innerHTML = `<section class="card pfaixa"><div class="pnum"><small>PISO AGORA</small><b>${R ? fmtN(R.total) : '…'}</b><span>${R ? fmtN(R.emLote) + ' em saca · ' + fmtN(R.semLote) + ' batidos' + (R.aClassificar ? ' · ' + fmtN(R.aClassificar) + ' separando' : '') : ''}</span></div>
      <div class="protas">${R ? R.porRota.filter(r => r.n).slice(0, 6).map(r => `<span><small>${esc(r.chave)}</small><b>${fmtN(r.n)}</b></span>`).join('') : ''}</div>
      <div class="pinfo"><small>${esc(situacaoTxt())}${U.falhas.length ? ' · <b class="bad">' + U.falhas.length + ' falha(s): número incompleto</b>' : ''}</small><button class="chip" id="sPisoVer">Ver piso e estimativas</button></div>${barra()}</section>`;
    const b = $('sPisoVer'); if (b) b.onclick = () => { S.tab = 'piso'; render(); };
  }

  function desenhar() {
    const el = $('vPiso'); if (!el) return;
    const R = U.R;
    const cab = `<section class="card pcab"><div class="ch"><div><h2>Piso e estimativa de carga</h2><small>${esc(situacaoTxt())}</small></div>
      <div class="ttools"><label>janela <select id="pDias">${[2, 3, 4, 6].map(d => `<option value="${d}" ${d === U.dias ? 'selected' : ''}>${d} dias</option>`).join('')}</select></label>
      <button class="txtb pri" id="pCalc" ${U.busy ? 'disabled' : ''}>Atualizar</button>${U.busy ? '<button class="txtb" id="pStop">Parar</button>' : ''}
      <button class="chip" id="pXlsx" ${(U.cliente ? R && U.temDados : R && !U.busy && U.P && !U.antigo) ? '' : 'disabled'}>⬇ Planilha</button><button class="chip" id="pLista" ${(U.cliente ? R && U.temDados : R && !U.busy && U.P && !U.antigo) ? '' : 'disabled'}>⬇ Lista de pacotes</button></div></div>${barra()}</section>`;
    if (!R) { el.innerHTML = cab + '<section class="card"><div class="empty">Lendo o que chegou e o que foi carregado nas últimas ' + U.dias * 24 + ' horas. O primeiro número aparece em alguns minutos; as próximas aberturas já mostram a última leitura.</div></section>'; ligar(); return; }
    const k = (cls, l, v, sub) => `<div class="kpi ${cls}"><div class="l">${l}</div><div class="big"><b>${v}</b></div><div class="s">${sub}</div></div>`;
    const fora = R.caminho.totais.descarregando;
    const avisos = [];
    if (U.falhas.length) avisos.push(`<b class="bad">${fmtN(U.falhas.length)} falha(s) de leitura: o piso pode estar errado.</b> ${esc(U.falhas.slice(0, 2).join(' | '))}`);
    if (!R.fonteJms) avisos.push('<b class="bad">O monitoramento do JMS não foi lido:</b> o que está parado há mais de 24h não está no piso.');
    const kpis = `<section class="kpis">${k('k-vol', 'Piso agora', fmtN(R.total), fmtN(R.recente) + ' recebidos até 24h · ' + fmtN(R.parado) + ' parados há mais de 24h')}${k('k-carga', 'Em saca sem carga', fmtN(R.emLote), R.aClassificar ? '+ ' + fmtN(R.aClassificar) + ' ainda separando' : 'pacotes ensacados esperando veículo')}${k('k-patio', 'Batidos sem carga', fmtN(R.semLote), 'solto / volumoso, sem saca')}${k(R.problema ? 'k-mid' : 'k-good', 'Problemático parado', fmtN(R.problema), 'no monitoramento do JMS')}</section><div class="note" style="margin-bottom:10px">Fora do piso (ainda sem bipe na base): ${R.semOrigem ? '…' : fmtN(fora)} em veículo chegado nas últimas 24h, ainda sem bipe · ${R.semOrigem ? '…' : fmtN(R.caminho.totais.rota)} a caminho · ${R.semOrigem ? '…' : fmtN(R.caminho.totais.encerrada)} de chegadas antigas sem bipe (conferir) · ${fmtN(R.problemaSemRec || 0)} problemáticos sem prova de recebimento.</div>`;
    const linhas = R.estimativas.slice().sort((a, b) => (a.v.status === 'NÃO INICIADA' || a.v.status === 'AGUARDANDO' ? 0 : 1) - (b.v.status === 'NÃO INICIADA' || b.v.status === 'AGUARDANDO' ? 0 : 1) || (W(a.v.pdep) || 0) - (W(b.v.pdep) || 0));
    const parte = (s, b, o) => `<small class="qb">${fmtN(s)} em saca · ${fmtN(b)} batidos${o ? ' · ' + fmtN(o) + ' a separar' : ''}</small>`;
    const tEst = `<div class="twrap" style="max-height:520px"><table class="stt" style="margin:0"><tr><th style="text-align:left">Saída ainda sem lacre</th><th>Situação</th><th>Plano</th><th><span class="est">Saída estimada</span></th><th>Carregado</th><th>Piso da rota</th><th><span class="est">Estimativa de carga</span></th></tr>${linhas.map(({ v, e, a, c, carreg, rq }) => `<tr class="r" data-id="${esc(v.id)}"><td><b>${esc(v.linha)}</b><br><small>${esc(v.destino)}</small></td><td><span class="badge ${CLS_ST[v.status] || 's-sem'}">${esc(v.status)}</span></td><td class="n">${v.pdep ? esc(String(v.pdep).slice(11, 16)) : '—'}</td><td class="n est"><b>${e && e.saida != null ? (e.vencida ? 'passou das ' + hhmmDe(e.saida) : hhmmDe(e.saida)) : 'sem histórico'}</b></td><td class="n">${fmtN(v.qtd)}${carreg ? parte(carreg.saca, carreg.batido) : ''}</td><td class="n">${fmtN(a.doPiso)}${rq && rq.saca + rq.batido + rq.outros ? '<small class="qb">nas rotas dela:</small>' + parte(rq.saca, rq.batido, rq.outros) : ''}</td><td class="n est">${c ? '<b>~' + fmtN(c.vol) + '</b><small class="est">' + (c.fonte === 'piso' ? 'carregado + piso' : c.fonte === 'histórico' ? 'histórico (rota sem piso)' : 'já bipado') + '</small>' : 'nada no piso'}</td></tr>`).join('') || '<tr><td colspan="7" class="empty">Nenhuma saída aberta no dia.</td></tr>'}</table></div>`;
    const vistas = { rota: ['Rota', ['Rota (próxima parada)', 'Piso', 'Em saca', 'Batidos', 'Problemático', 'Há mais de 24h'], R.porRota.map(r => [r.chave, r.n, r.emLote, r.semLote, r.problema, r.h24])],
      segmento: ['Segmento', ['Segmento', 'Base de entrega', 'Rota', 'Doca', 'Piso', 'Em saca', 'Batidos'], R.porSegmento.map(r => [r.seg, r.destino, r.rota, r.doca, r.n, r.emLote, r.semLote])],
      doca: ['Doca', ['Doca', 'Piso', 'Em saca', 'Batidos', 'Destinos'], R.porDoca.map(r => [r.chave, r.n, r.emLote, r.semLote, r.destinos])],
      idade: ['Tempo parado', ['Tempo parado', 'Piso'], R.porIdade.filter(x => x.n).map(x => [x.faixa, x.n])] };
    const V = vistas[U.ver] || vistas.rota, corte = U.todos ? 700 : 15;
    el.innerHTML = cab + (avisos.length ? `<div class="note" style="margin-bottom:10px">${avisos.join('<br>')}</div>` : '') + kpis +
      `<section class="card" style="margin-bottom:14px"><div class="ch"><div><h2>Próximas saídas · estimativa</h2><small>preto = contado no JMS · <span class="est">roxo</span> = estimativa (carregado + piso da rota)</small></div></div>${tEst}</section>` +
      `<section class="card"><div class="ch"><div><h2>Piso por ${V[0].toLowerCase()}</h2><small>contado no JMS: recebido e não carregado${R.cobertura != null ? ' · ' + pct(R.cobertura) + ' do carregado nas últimas 24h tinha bipe de descarga' : ''}</small></div><div class="seg" id="pVer">${Object.keys(vistas).map(x => `<button data-pv="${x}" class="${x === U.ver ? 'on' : ''}">${vistas[x][0]}</button>`).join('')}</div></div>${tabela(V[1], V[2], corte)}${V[2].length > 15 ? `<button class="chip" id="pTodos">${U.todos ? 'mostrar menos' : 'mostrar todas as ' + fmtN(V[2].length) + ' linhas'}</button>` : ''}</section>`;
    ligar();
  }
  function ligar() {
    const on = (id, f) => { const e = $(id); if (e) e.onclick = f; };
    on('pCalc', () => coletar()); on('pStop', () => { if (U.cliente) comando('parar'); else if (U.ctrl) U.ctrl.abort(); }); on('pTodos', () => { U.todos = !U.todos; desenhar(); });
    const d = $('pDias'); if (d) d.onchange = () => { U.dias = +d.value || 2; U.R = null; U.antigo = null; mostrar(); coletar(); };
    on('pXlsx', () => { if (U.cliente) return baixarDoMotor('resumo', $('pXlsx')); recalcular(false); baixar(abas(), 'piso_' + S.cfg.sc + '_' + dayStr(wallNow()) + '.xlsx'); });
    on('pLista', () => { if (U.cliente) return baixarDoMotor('lista', $('pLista')); baixar(listaPacotes(), 'piso_pacotes_' + S.cfg.sc + '_' + dayStr(wallNow()) + '.xlsx'); });
    const v = $('pVer'); if (v) v.onclick = e => { const b = e.target.closest('[data-pv]'); if (b) { U.ver = b.dataset.pv; desenhar(); } };
  }
  // mostra o piso salvo assim que a tela abre, sem esperar a leitura das viagens
  if (!window.__MOTOR) setTimeout(() => { usaMotor().then(ok => { if (ok) restaurarFoto(); }); }, 400);
  window.PISOUI = { desenhar, abaKpi, abasKpi, resumo, auto, estimativasPorId, abas, listaPacotes, coletar, classificar, recalcular, estado: U };
})();
