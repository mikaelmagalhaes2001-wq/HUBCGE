'use strict';
/* Lógica pura do módulo "Saída de veículos" (sem DOM, sem rede): viagens que saem da base, janela de carregamento, atrasos de saída e riscos.
   Espelha a Previsão de recebimento: mesmo critério de status, tolerância e checagem de dados, agora na origem.
   Cada item: {id,name,dest,vclass,group,plate,driver,carrier,qtd,sacas,state,mdf,ot,otr,pdep,adep,lock,ls,le,batch,appDep,scanIni,scanFim,scanMin,pa} */
(function (root) {
  const MIN = 60000;
  const W = function (s) { const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(s || ''); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)) : null; };
  const mins = function (a, b) { return a != null && b != null ? Math.round((a - b) / MIN) : null; };
  const hhmm = function (s) { return s ? String(s).slice(11, 16) : ''; };
  const p2 = function (n) { return String(n).padStart(2, '0'); };
  const hm = function (t) { if (t == null) return ''; const d = new Date(t); return p2(d.getUTCHours()) + ':' + p2(d.getUTCMinutes()); };
  const fmt = function (t) { if (t == null) return ''; const d = new Date(t); return d.getUTCFullYear() + '-' + p2(d.getUTCMonth() + 1) + '-' + p2(d.getUTCDate()) + ' ' + hm(t); };
  const dur = function (min) { if (min == null) return '—'; const a = Math.abs(min), t = a >= 60 ? Math.floor(a / 60) + 'h' + p2(a % 60) : a + 'min'; return (min < 0 ? '−' : '') + t; };
  const media = function (a) { const v = a.filter(function (x) { return x != null && isFinite(x); }); return v.length ? v.reduce(function (s, x) { return s + x; }, 0) / v.length : null; };
  const max = function (a) { const v = a.filter(function (x) { return x != null && isFinite(x); }); return v.length ? Math.max.apply(null, v) : null; };
  const r0 = function (v) { return v == null ? null : Math.round(v); };
  const r1 = function (v) { return v == null ? null : Math.round(v * 10) / 10; };
  const pc = function (v) { return (v * 100).toFixed(1) + '%'; };
  const nf = function (v) { return Number(v).toLocaleString('pt-BR'); };

  const STATUS_JMS = { 0: 'Planejado', 1: 'Programado', 2: 'Carregando', 3: 'Em trânsito', 4: 'Concluído', 5: 'Cancelado' };   // 0–5 confirmados com 757 viagens reais (ver jmsclass.js)
  const SEV = { alto: 3, medio: 2, baixo: 1, info: 0 };
  const TURNOS = [['T1', 360, 841], ['T2', 841, 1341]];
  const turnoDe = function (t) { if (t == null) return 'Sem horário'; const d = new Date(t), m = d.getUTCHours() * 60 + d.getUTCMinutes(); return m >= 360 && m < 841 ? 'T1' : (m >= 841 && m < 1341 ? 'T2' : 'T3'); };

  // Horário de fechamento do lote: "HH:mm" do dia da saída planejada (se cair mais de 12h depois da saída, é do dia anterior).
  function loteDe(batch, pd) {
    if (!batch || pd == null) return null;
    const m = /^(\d{1,2}):(\d{2})/.exec(batch); if (!m) return null;
    const d = new Date(pd); let t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), +m[1], +m[2]);
    if (t - pd > 12 * 60 * MIN) t -= 24 * 60 * MIN;
    return t;
  }


  // ---------- Plano de docas e janelas (planilha DOCAS E ROTAS, plano-docas.js) ----------
  // Para cada destino da viagem (= "antecessor" no plano) junta os 2º segmentos que passam por ele: docas, horários de expedição (H EXPED) e quantidade de bases.
  const nrm = function (x) { return String(x || '').toUpperCase().replace(/[\s\-]+/g, ''); };
  let PIDX = null;
  function planoIdx() {
    if (PIDX) return PIDX; PIDX = {};
    const P = (typeof root !== 'undefined' && root.PLANO_DOCAS) || {};
    Object.keys(P).forEach(function (seg) {
      const r = P[seg]; if (!r.ant) return; const k = nrm(r.ant); const o = PIDX[k] || (PIDX[k] = { ant: r.ant, segs: 0, docas: {}, jan: {}, bases: [] });
      o.segs++; if (r.doca) String(r.doca).split(/[,\-\s]+/).forEach(function (d) { if (d) o.docas[d] = 1; });
      (String(r.hexp || '').match(/\d{1,2}:\d{2}/g) || []).forEach(function (h) { const q = h.length === 4 ? '0' + h : h; o.jan[q] = 1; });
      if (r.base) o.bases.push(r.base);
    });
    return PIDX;
  }
  function planoDe(dest) { const o = planoIdx()[nrm(dest)]; if (!o) return null; return { janelas: Object.keys(o.jan).sort(), docas: Object.keys(o.docas).sort(), segs: o.segs }; }
  // plano visto pelo PACOTE: procura a base de destino na planilha (2º segmento); se não for uma base, vê se é um antecessor (rota)
  function planoPacote(dest) {
    const P = (typeof root !== 'undefined' && root.PLANO_DOCAS) || {}, k = nrm(dest); if (!k) return null;
    let ks = Object.keys(P).filter(function (s) { return nrm(P[s].base) === k; });
    if (!ks.length) ks = Object.keys(P).filter(function (s) { return nrm(P[s].ant) === k; });
    if (!ks.length) return null;
    const docas = {}, jan = {}, rota = {};
    ks.forEach(function (s) { const r = P[s]; if (r.ant) rota[r.ant] = 1; if (r.doca) String(r.doca).split(/[,\-\s]+/).forEach(function (d) { if (d) docas[d] = 1; }); (String(r.hexp || '').match(/\d{1,2}:\d{2}/g) || []).forEach(function (h) { jan[h.length === 4 ? '0' + h : h] = 1; }); });
    return { segs: ks.sort(), rota: Object.keys(rota).sort(), docas: Object.keys(docas).sort(), janelas: Object.keys(jan).sort() };
  }
  // a saída planejada cai numa janela do plano? (±tolerância, passando da meia-noite)
  function planoOk(plan, pd, tolMin) {
    if (!plan) return 'Destino sem plano'; if (!plan.janelas.length) return 'Plano sem horário'; if (pd == null) return '';
    const d = new Date(pd), m = d.getUTCHours() * 60 + d.getUTCMinutes();
    const ok = plan.janelas.some(function (h) { const x = +h.slice(0, 2) * 60 + +h.slice(3); const df = Math.abs(m - x); return Math.min(df, 1440 - df) <= tolMin; });
    return ok ? 'Dentro da janela do plano' : 'Fora da janela do plano';
  }

  // ---------- Coleta: junta no item o que cada fonte do JMS devolve (funções puras; só leem a base analisada) ----------
  const primeiro = function (a) { return a.filter(Boolean).sort()[0] || ''; };
  const ultimo = function (a) { return a.filter(Boolean).sort().pop() || ''; };
  const semMs = function (s) { return s ? String(s).slice(0, 19) : ''; };

  // Linhas de loading/scan/list. SÓ as da base: em rota de passagem a lista traz também a carga de outras bases.
  function aplicarCarga(it, rows, sc) {
    const R = Array.isArray(rows) ? rows : [];
    const naBase = function (x) { return String(x.scanNetworkCode) === String(sc); };
    const c = R.filter(function (x) { return String(x.loadingTypeName) === '1' && naBase(x); });
    const soma = function (k) { return c.reduce(function (s, x) { return s + (Number(x[k]) || 0); }, 0); };
    if (c.length) {
      it.qtd = soma('scanWaybillNum'); it.sacas = soma('scanPackageNum'); it.batida = soma('scanWaybillSingleNum'); it.scanMin = soma('scanTotalTime') || '';
      it.scanIni = primeiro(c.map(function (x) { return x.scanStartTime; })); it.scanFim = ultimo(c.map(function (x) { return x.scanEndTime; }));
    } else if (it.passa) { it.qtd = 0; it.sacas = ''; it.batida = ''; }           // o número da lista é da viagem inteira (origem), não da base
    const d = R.filter(function (x) { return String(x.loadingTypeName) === '2' && !naBase(x); });
    if (d.length) it.dDesc = it.dDesc || primeiro(d.map(function (x) { return x.scanStartTime; }));
    return it;
  }

  // Bipes um a um: hora real do último bipe e ritmo (agora = hora de parede de Brasília)
  function resumirBipes(res, agora) {
    const regs = (res && res.regs) || [], ts = regs.map(function (x) { return x.scanTime; }).filter(Boolean).sort();
    const rem = new Set(), sacas = new Set();
    const emSaco = new Set();
    regs.forEach(function (x) { if (x.billCode) rem.add(x.billCode); if (x.packageCode) sacas.add(x.packageCode); if (x.billCode && /^BR/i.test(String(x.packageCode || ''))) emSaco.add(x.billCode); });
    const nos = function (m) { return ts.filter(function (t) { return W(t) > agora - m * MIN; }).length; };
    return { linhas: (res && res.total) || regs.length, remessas: rem.size, sacas: sacas.size, batidos: rem.size - emSaco.size, ini: ts[0] || '', fim: ts[ts.length - 1] || '', u15: nos(15), u60: nos(60), cortado: !!(res && res.cortado) };
  }
  function aplicarBipes(it, b) {
    it.bip = b;
    // os batidos dos bipes valem quando a lista de bipes está tão completa quanto o resumo do JMS (ou mais)
    if (b.remessas && b.batidos != null && b.remessas >= (Number(it.qtd) || 0)) it.batida = b.batidos;
    if (b.remessas) it.qtd = Math.max(Number(it.qtd) || 0, b.remessas);
    if (b.sacas) it.sacas = Math.max(Number(it.sacas) || 0, b.sacas);
    return it;
  }

  // Viagem principal: shipmentDetail.tmsShipmentStopVOList. A base é a parada de carregamento; o destino é a parada seguinte.
  function aplicarParadas(it, paradas, sc) {
    const ps = (paradas || []).slice().sort(function (a, b) { return (a.sortNum || 0) - (b.sortNum || 0); });
    let i = ps.findIndex(function (x) { return String(x.networkCode) === String(sc); }); if (i < 0) i = 0;
    const o = ps[i] || {}, n = ps[i + 1] || {};
    it.baseNome = o.networkName || it.baseNome || '';
    it.ls = o.loadStartTime || ''; it.le = o.loadEndTime || ''; it.ole = o.optLoadEndTime || ''; it.batch = o.batchTime || '';
    it.lock = it.lock || o.lockTime || ''; it.adep = it.adep || o.actualDepartureTime || ''; it.appDep = it.appDep || o.appDepartureTime || '';
    if (i > 0) { it.passa = true; it.checkin = o.actualArrivalTime || o.appArrivalTime || ''; }   // passagem: o check-in da lista é da origem, vale a chegada na base
    it.destCod = n.networkCode || ''; it.dUnl = n.unlockTime || ''; it.dDesc = n.unloadStartTime || it.dDesc || ''; it.dArr = n.actualArrivalTime || '';
    // a parada seguinte pode ficar sem registro: chegada ou deslacre em qualquer parada mais adiante também prova que o veículo saiu daqui
    const adiante = ps.slice(i + 2).find(function (x) { return x.actualArrivalTime || x.unlockTime; });
    it.adiante = adiante ? { quando: adiante.actualArrivalTime || adiante.unlockTime, nome: adiante.networkName || '' } : null;
    return it;
  }

  // Selo (locking/scan/page): scanType 3 = lacrado, 4 = deslacrado
  function aplicarSelo(it, regs, baseNome) {
    const R = Array.isArray(regs) ? regs : [], mesma = function (x) { return !baseNome || String(x.networkName) === String(baseNome); };
    const l = R.filter(function (x) { return String(x.scanType) === '3' && mesma(x); })[0];
    const u = R.filter(function (x) { return String(x.scanType) === '4' && !mesma(x); })[0];
    if (l) { it.seloNum = l.billCode || ''; it.seloPor = l.scanUser || ''; it.lock = it.lock || semMs(l.scanTime); }
    if (u) it.dUnl = it.dUnl || semMs(u.scanTime);
    return it;
  }

  // ---------- Situação real do veículo na base ----------
  // O que NÃO vale como "carga encerrada": loadEndTime / scanEndTime. Eles só são a hora do último bipe e já vêm preenchidos com o veículo carregando.
  // Encerrada só com: lacre, "fim do carregamento da operação" (optLoadEndTime) sem bipe posterior, ou veículo que já saiu.
  const OLE_FOLGA = 2 * MIN;
  function situacao(it, now, o) {
    const paradoMax = (o && o.paradoMin) || 30;
    const lk = W(it.lock), ole = W(it.ole), b = it.bip && !it.bip.erro ? it.bip : null;
    const horas = [b ? W(b.fim) : null, W(it.scanFim), W(it.le)].filter(function (x) { return x != null; });
    const ub = horas.length ? Math.max.apply(null, horas) : null;
    const ini = [W(it.ls), b ? W(b.ini) : null, W(it.scanIni)].filter(function (x) { return x != null; });
    const ls = ini.length ? Math.min.apply(null, ini) : null;
    const dest = !!(it.dUnl || it.dDesc || it.dArr || it.adiante), st = Number(it.state);
    const adT = W(it.adep) != null ? W(it.adep) : W(it.appDep);
    const saiu = adT != null || st === 3 || dest;
    const paradoMin = ub != null ? mins(now, ub) : null;
    const carregou = ls != null || ub != null || (Number(it.qtd) || 0) > 0;
    const r = { status: '', saiu: saiu, adT: adT, lsT: ls, ubT: ub, paradoMin: paradoMin, prova: '' };
    const set = function (s, p) { r.status = s; r.prova = p; return r; };
    if (st === 5) return set('CANCELADA', 'status Cancelado no JMS');
    if (saiu) {
      if (dest) return set('NO DESTINO', it.dUnl ? 'deslacrada no destino ' + String(it.dUnl).slice(5, 16) : it.dDesc ? 'descarregando no destino desde ' + String(it.dDesc).slice(5, 16) : it.dArr ? 'chegada no destino ' + String(it.dArr).slice(5, 16) : 'registro numa parada seguinte' + (it.adiante.nome ? ' (' + it.adiante.nome + ')' : '') + ' ' + String(it.adiante.quando).slice(5, 16));
      if (st === 4) return set('NO DESTINO', 'status Concluído no JMS (sem hora de chegada)');
      return set('EM TRÂNSITO', adT != null ? 'saída registrada ' + hm(adT) : 'status Em Trânsito no JMS (sem hora de saída)');
    }
    if (lk != null) return set('CARREGADA LACRADA', 'lacre ' + hm(lk) + (it.seloNum ? ' · selo ' + it.seloNum : ''));
    if (carregou) {
      if (ole != null && (ub == null || ub <= ole + OLE_FOLGA)) return set('CARREGADA', 'fim do carregamento da operação ' + hm(ole) + ', sem bipe depois, ainda sem lacre');
      const fonte = b ? 'bipe a bipe' : 'resumo do JMS, que pode atrasar';
      if (ub == null) return set('CARREGANDO', 'carregamento aberto no JMS, sem hora de bipe');
      if (paradoMin <= paradoMax) return set('CARREGANDO', 'último bipe ' + hm(ub) + ' (há ' + dur(Math.max(0, paradoMin)) + ', ' + fonte + ')' + (b ? ' · ' + nf(b.u15) + ' bipes em 15 min' : ''));
      return set('CARGA PARADA', 'sem bipe há ' + dur(paradoMin) + ' (último ' + hm(ub) + ', ' + fonte + '); sem lacre e sem fim de carga da operação');
    }
    if (it.checkin) return set('AGUARDANDO', 'check-in ' + String(it.checkin).slice(5, 16) + ', nenhum bipe de carga');
    return set('NÃO INICIADA', 'sem check-in e sem bipe de carga na base');
  }
  const STATUS_ORDEM = ['NÃO INICIADA', 'AGUARDANDO', 'CARREGANDO', 'CARGA PARADA', 'CARREGADA', 'CARREGADA LACRADA', 'EM TRÂNSITO', 'NO DESTINO', 'CANCELADA'];

  function trip(it, now, o) {
    const tol = o.tol, riscoMin = o.riscoMin, lacreMax = o.lacreMax;
    const S = situacao(it, now, o);
    const pd = W(it.pdep), ad = S.adT, lk = W(it.lock), pa = W(it.pa);
    const status = S.status, saiu = S.saiu && status !== 'CANCELADA';
    // fim do carregamento só existe quando a carga está de fato encerrada; antes disso o último bipe é só o último bipe
    const encerrada = saiu || status === 'CARREGADA LACRADA' || status === 'CARREGADA';
    const ls = S.lsT, le = encerrada ? (status === 'CARREGADA' ? W(it.ole) : S.ubT) : null;
    const lote = loteDe(it.batch, pd);
    const plano = planoDe(it.dest || it.endName || ''); const planSit = planoOk(plano, pd, 30);
    const cancel = Number(it.state) === 5, qtd = Number(it.qtd) || 0;
    const ativa = !cancel;
    const faltaMin = pd != null ? mins(pd, now) : null;                       // >0: ainda falta para a saída planejada
    const saidaAtraso = !ativa || pd == null ? null : (saiu ? mins(ad, pd) : (now > pd ? mins(now, pd) : null));   // saiu sem hora de saída: atraso fica vazio
    const atrasada = saidaAtraso != null && saidaAtraso > tol;
    const fechaAtraso = !ativa || lote == null ? null : (le != null ? mins(le, lote) : (!saiu && !lk && now > lote ? mins(now, lote) : null));
    const cargaMin = !encerrada ? null : (ls != null && le != null ? mins(le, ls) : (it.scanMin != null && it.scanMin !== '' ? Math.round(Number(it.scanMin)) : null));
    const iniciaAntes = ls != null && lote != null ? mins(lote, ls) : null;   // quanto antes do lote o carregamento começou
    const ociosoMin = lk != null && le != null ? mins(lk, le) : null;         // fim do carregamento → lacre
    const esperaMin = lk != null ? (saiu ? mins(ad, lk) : mins(now, lk)) : null; // lacre → saída
    const prod = cargaMin && cargaMin > 0 && qtd > 0 ? qtd / (cargaMin / 60) : null;
    const chegadaPrev = pa != null && ativa ? pa + Math.max(0, saidaAtraso || 0) * MIN : null;

    // causa do atraso de saída (heurística sobre os horários da própria viagem)
    let causa = '';
    if (atrasada) {
      if (!it.plate && !saiu) causa = 'Veículo não atribuído / não chegou';
      else if (!saiu && ls == null && qtd === 0) causa = 'Carregamento não iniciado';
      else if (status === 'CARGA PARADA') causa = 'Bipe de carregamento parado, sem lacre';
      else if (le == null && !saiu && lk == null) causa = 'Carregamento ainda em andamento depois do horário';
      else if (!saiu && lk != null && le != null && pd != null && le <= pd) causa = 'Lacrada e aguardando a saída (pátio/motorista)';
      else if (ls != null && lote != null && ls > lote) causa = 'Carregamento começou depois do fechamento do lote';
      else if (le != null && pd != null && le > pd) causa = 'Carregamento terminou depois da saída planejada';
      else if (le != null && lote != null && le > lote + tol * MIN) causa = 'Lote fechado depois da janela';
      else if (lk != null && pd != null && lk > pd) causa = 'Lacre depois da saída planejada';
      else if (lk != null && esperaMin != null && esperaMin > lacreMax) causa = 'Espera entre o lacre e a saída (pátio/motorista)';
      else causa = 'Sem causa identificada nos horários';
    }

    const riscos = [];
    const add = function (sev, m) { riscos.push({ sev: sev, m: m }); };
    if (ativa && !saiu) {
      if (!it.plate && faltaMin != null && faltaMin <= riscoMin) add(faltaMin <= 60 ? 'alto' : 'medio', 'Sem veículo atribuído' + (faltaMin > 0 ? ' e saída em ' + dur(faltaMin) : ' e saída já passou'));
      else if (it.plate && !it.driver && faltaMin != null && faltaMin <= riscoMin) add('medio', 'Veículo sem motorista informado');
      if (ls == null && qtd === 0 && faltaMin != null && faltaMin <= riscoMin) add(faltaMin <= 60 ? 'alto' : 'medio', 'Carregamento não iniciado' + (faltaMin > 0 ? ' (saída em ' + dur(faltaMin) + ')' : ''));
      if (lote != null && now > lote && le == null && !lk) add('alto', 'Passou do fechamento do lote (' + hm(lote) + ') sem terminar o carregamento');
      if (atrasada) add('alto', 'Saída atrasada em ' + dur(saidaAtraso) + (causa ? ' · ' + causa : ''));
      if (lk && qtd === 0) add('alto', 'Lacrada sem volume bipado');
      if (lk && esperaMin != null && esperaMin > lacreMax) add('medio', 'Lacrada há ' + dur(esperaMin) + ' e ainda não saiu');
      if (lk && Number(it.mdf) === 0) add('medio', 'Lacrada sem MDF-e');
      if (status === 'CARREGADA' && le != null && now - le > lacreMax * MIN) add('medio', 'Carregamento encerrado há ' + dur(mins(now, le)) + ' sem lacre');
      if (status === 'CARGA PARADA') add('medio', 'Sem bipe há ' + dur(S.paradoMin) + ' sem lacre e sem fim de carga no JMS: confirmar no pátio');
      if (Number(it.state) === 4) add('medio', 'JMS marca Concluída, mas não há saída nem registro no destino');
      if (it.bip && it.bip.erro) add('baixo', 'Dado: bipes um a um não lidos; hora do último bipe pode estar atrasada');
    }
    if (ativa && saiu) {
      if (!lk) add('baixo', 'Dado: saiu sem lacre registrado na base');
      if (ad == null) add('baixo', 'Dado: sem hora de saída registrada no JMS (saída comprovada por: ' + S.prova + ')');
      if (qtd === 0 && it.passa) add('info', 'Rota de passagem sem bipe de carga na base');
      else if (qtd === 0) add('alto', 'Saiu sem volume bipado no carregamento');
      if (atrasada) add('medio', 'Saiu ' + dur(saidaAtraso) + ' depois do planejado' + (causa ? ' · ' + causa : ''));
      if (fechaAtraso != null && fechaAtraso > tol && causa !== 'Lote fechado depois da janela') add('medio', 'Lote fechado ' + dur(fechaAtraso) + ' depois do horário do lote');
      if (saidaAtraso != null && saidaAtraso < -tol) add('baixo', 'Saiu ' + dur(-saidaAtraso) + ' antes do planejado (pode perder carga)');
      if (lk && ad != null && ad < lk) add('baixo', 'Saída registrada antes do lacre');
      if (le != null && ad != null && ad < le) add('baixo', 'Carregamento encerrado depois da saída');
      if (!it.plate) add('medio', 'Saiu sem placa informada no JMS');
      if (chegadaPrev != null && saidaAtraso > tol) add('info', 'Chegada no destino deve passar de ' + hm(pa) + ' para ~' + hm(chegadaPrev));
    }
    if (ativa && cargaMin != null && cargaMin > 240) add('info', 'Carregamento longo: ' + dur(cargaMin));
    if (ativa && it.ot) add('info', 'ID extra / horário extra: ' + (it.otr || 'motivo não informado'));
    // previsão de saída do dia: projeta o que falta (carregar, lacrar, sair) com as medianas das viagens já concluídas hoje
    let prevSaida = null, prevAtraso = null;
    if (ativa && !saiu) {
      const M = o.med || { carga: 120, ocioso: 10, espera: 10 };
      let t;
      if (lk != null) t = Math.max(now, lk + M.espera * MIN);
      else if (status !== 'AGUARDANDO' && status !== 'NÃO INICIADA') { const fim = le != null ? le : Math.max(now, (ls != null ? ls : now) + M.carga * MIN); t = Math.max(now, fim + (M.ocioso + M.espera) * MIN); }
      else t = Math.max(pd != null ? pd : now, now + (M.carga + M.ocioso + M.espera) * MIN);
      prevSaida = t; prevAtraso = pd != null ? mins(t, pd) : null;
      if (prevAtraso != null && prevAtraso > tol && !atrasada) add(prevAtraso > 60 ? 'alto' : 'medio', 'Previsão de saída ' + hm(t) + ' (' + dur(prevAtraso) + ' vs plano ' + hm(pd) + ')');
    }

    // % de carregamento: o JMS não informa o volume total que o veículo vai levar, então só há 100% (carga encerrada) ou 0% (não começou).
    // Com carga aberta não se estima percentual: a tela mostra remessas bipadas, último bipe e ritmo.
    let pctCarga = null, pctBase = '', t_esp = 0;
    if (ativa) {
      if (encerrada) { pctCarga = 100; pctBase = 'concluído'; }
      else if (status === 'CARREGANDO' || status === 'CARGA PARADA') pctBase = 'aberta';
      else { pctCarga = 0; pctBase = 'não iniciado'; }
    }
    // onde está e quando chega: GPS da Techis (se houver) ou, sem ele, o horário planejado do JMS deslocado pelo atraso de saída
    const g = it.gps && it.gps.ok ? it.gps : null;
    const wt = function (x) { if (!x) return null; const z = /Z$/.test(String(x)), t = W(String(x).slice(0, 19).replace('T', ' ')); return t != null && z ? t - 3 * 3600000 : t; };
    const gT = g ? wt(g.dt) : null;
    let etaT = null, etaSrc = '';
    if (ativa && status !== 'NO DESTINO') {
      const eg = it.gps && it.gps.ok ? wt(it.gps.eta) : null;
      if (saiu && eg != null) { etaT = eg; etaSrc = 'Techis'; }
      else if (chegadaPrev != null) { etaT = chegadaPrev; etaSrc = 'JMS (plano + atraso)'; }
      else if (prevSaida != null && pa != null) { etaT = pa + Math.max(0, prevAtraso || 0) * MIN; etaSrc = 'previsão de saída'; }
    }
    const chegaMin = etaT != null ? mins(etaT, now) : null, atrasoChegada = etaT != null && pa != null ? mins(etaT, pa) : null;
    let onde = '', fase = '';
    if (!ativa) fase = 'Cancelada';
    else if (status === 'NO DESTINO') { fase = 'Concluída'; onde = 'No destino · ' + (it.dest || ''); }
    else if (saiu) { fase = 'A caminho'; onde = g ? (g.local || 'Posição recebida') : 'Sem posição GPS'; }
    else { fase = status === 'NÃO INICIADA' ? 'Não iniciada' : 'No pátio'; onde = status === 'NÃO INICIADA' ? 'Sem check-in na base' : 'Pátio da base · ' + status.toLowerCase(); }
    if (ativa && saiu && status !== 'NO DESTINO') {
      if (chegaMin != null && chegaMin < -tol) add('info', 'Chegada prevista (' + hm(etaT) + ') já passou e a viagem segue em trânsito');
      if (g && gT != null && mins(now, gT) > 60) add('medio', 'Sem sinal GPS há ' + dur(mins(now, gT)));
      if (g && g.vel === 0 && g.ign === 0 && gT != null && ad != null && mins(now, ad) > 30)add('info', 'Parado com ignição desligada');
    }
    if (root.JMSCLASS) root.JMSCLASS.anomalias(it).forEach(function (x) { add('baixo', 'Dado: ' + x.m); });
    const risco = riscos.reduce(function (s, r) { return Math.max(s, SEV[r.sev]); }, -1);
    const nivel = ativa ? (risco >= 3 ? 'ALTO' : risco === 2 ? 'MÉDIO' : risco === 1 ? 'BAIXO' : '—') : '—';
    return Object.assign({}, it, { prova: S.prova, ubT: S.ubT, paradoMin: S.paradoMin, encerrada: encerrada, checkinT: W(it.checkin), oleT: W(it.ole), planJan: plano ? plano.janelas.join(' | ') : '', planDoca: plano ? plano.docas.join(',') : '', planSegs: plano ? plano.segs : '', planSit: planSit, jt: root.JMSCLASS ? root.JMSCLASS.tipo(it) : { cod: 'NA', nome: '—' }, pdT: pd, adT: ad, lkT: lk, lsT: ls, leT: le, loteT: lote, paT: pa, cancel: cancel, qtd: qtd, status: status, statusJms: STATUS_JMS[it.state] || ('Estado ' + it.state),
      faltaMin: faltaMin, saidaAtraso: saidaAtraso, atrasada: atrasada, saiu: saiu, noHorario: saiu && saidaAtraso != null && saidaAtraso <= tol, fechaAtraso: fechaAtraso, cargaMin: cargaMin, iniciaAntes: iniciaAntes,
      ociosoMin: ociosoMin, esperaMin: esperaMin, prod: prod, chegadaPrev: chegadaPrev, prevSaida: prevSaida, prevAtraso: prevAtraso, pctCarga: pctCarga, pctBase: pctBase, volEsp: t_esp, etaT: etaT, etaSrc: etaSrc, chegaMin: chegaMin, atrasoChegada: atrasoChegada, onde: onde, fase: fase, gpsOk: !!g, gpsT: gT, causa: causa, riscos: riscos, nivel: nivel, turno: turnoDe(pd), janela: hm(pd) });
  }

  function quebra(t) {
    const q = Number(t && t.qtd) || 0; if (!t || t.batida == null || t.batida === '') return { emSaca: null, batidos: null };
    const b = Math.min(q, Number(t.batida) || 0); return { emSaca: q - b, batidos: b };
  }
  const somaBatidos = function (l) { return l.reduce(function (s, x) { return s + (quebra(x).batidos || 0); }, 0); };
  const somaEmSaca = function (l) { return l.reduce(function (s, x) { return s + (quebra(x).emSaca || 0); }, 0); };

  function agrupar(L, keyFn) {
    const m = new Map();
    L.forEach(function (t) { const k = keyFn(t) || '(vazio)'; (m.get(k) || m.set(k, []).get(k)).push(t); });
    return Array.from(m.entries()).map(function (e) { return { key: e[0], t: e[1] }; });
  }
  function resumoGrupo(t) {
    const ativas = t.filter(function (x) { return !x.cancel; }), saidas = ativas.filter(function (x) { return x.saiu; });
    const noH = saidas.filter(function (x) { return x.noHorario; }).length, comHora = saidas.filter(function (x) { return x.saidaAtraso != null; }).length;
    const atr = ativas.filter(function (x) { return x.atrasada; });
    return { viagens: t.length, canc: t.length - ativas.length, saiu: saidas.length, noH: noH, atrSaiu: atr.filter(function (x) { return x.saiu; }).length, atrNao: atr.filter(function (x) { return !x.saiu; }).length,
      pctNoH: comHora ? noH / comHora : null, comHora: comHora, atrMed: media(atr.map(function (x) { return x.saidaAtraso; })), atrMax: max(atr.map(function (x) { return x.saidaAtraso; })),
      fecha: ativas.filter(function (x) { return x.fechaAtraso != null && x.fechaAtraso > 0; }).length, fechaMed: media(ativas.map(function (x) { return x.fechaAtraso; })), cargaMed: media(ativas.map(function (x) { return x.cargaMin; })),
      lacMed: media(saidas.map(function (x) { return x.esperaMin; })), vol: ativas.reduce(function (s, x) { return s + x.qtd; }, 0), sacas: ativas.reduce(function (s, x) { return s + (Number(x.sacas) || 0); }, 0), batidos: somaBatidos(ativas), emSaca: somaEmSaca(ativas),
      semVeic: ativas.filter(function (x) { return !x.plate; }).length, semMot: ativas.filter(function (x) { return x.plate && !x.driver; }).length, alto: ativas.filter(function (x) { return x.nivel === 'ALTO'; }).length };
  }

  function analisar(items, o) {
    o = Object.assign({ tol: 15, riscoMin: 120, lacreMax: 30, paradoMin: 30, agora: null }, o || {});
    const now = o.agora != null ? o.agora : W(new Date().toISOString().slice(0, 16).replace('T', ' ')) - 3 * 3600000;
    const med = function (a, pad) { const v = a.filter(function (x) { return x != null && isFinite(x) && x >= 0; }).sort(function (x, y) { return x - y; }); return v.length ? v[v.length >> 1] : pad; };
    const fechados = (items || []).filter(function (i) { return W(i.lock) != null; });   // carga aberta não entra nas medianas
    o.med = { carga: med(fechados.map(function (i) { return mins(W(i.le) != null ? W(i.le) : W(i.scanFim), W(i.ls) != null ? W(i.ls) : W(i.scanIni)); }), 120),
      ocioso: med((items || []).map(function (i) { return mins(W(i.lock), W(i.le)); }), 10), espera: med((items || []).map(function (i) { return mins(W(i.adep), W(i.lock)); }), 10) };
    const done = (items || []).filter(function (i) { return W(i.adep) != null && Number(i.state) !== 5 && Number(i.qtd) > 0; });
    o.medQtd = med(done.map(function (i) { return Number(i.qtd); }), 0); o.medQtdDest = {};
    agrupar(done, function (i) { return i.dest; }).forEach(function (g) { if (g.t.length >= 2) o.medQtdDest[g.key] = med(g.t.map(function (i) { return Number(i.qtd); }), 0); });
    const L = (items || []).map(function (it) { return trip(it, now, o); }).sort(function (a, b) { return (a.pdT || 0) - (b.pdT || 0) || String(a.id).localeCompare(String(b.id)); });
    // PREVISÃO DE VOLUME por veículo (o JMS só informa o que já foi bipado): carregado/lacrado/saiu = real; carregando = no mínimo o já bipado;
    // sem carga = mediana das viagens que já saíram hoje (mesma rota > mesmo destino > geral)
    o.medQtdLinha = {};
    agrupar(done, function (i) { return i.name; }).forEach(function (g) { if (g.t.length >= 2) o.medQtdLinha[g.key] = med(g.t.map(function (i) { return Number(i.qtd); }), 0); });
    L.forEach(function (t) {
      t.volPrev = t.qtd || 0; t.volPrevSrc = ''; t.volPrevEst = false;
      if (t.cancel) return;
      const fechada = t.encerrada;
      if (fechada && t.qtd > 0) { t.volPrevSrc = 'real (carregamento concluído)'; return; }
      const porRota = o.medQtdLinha[t.name], porDest = o.medQtdDest[t.dest], geral = o.medQtd || 0;
      const esp = porRota || porDest || geral || 0, src = porRota ? 'mediana da rota hoje' : porDest ? 'mediana do destino hoje' : geral ? 'mediana geral hoje' : '';
      if (t.qtd > 0 && !fechada) { t.volPrev = Math.max(t.qtd, esp); t.volPrevEst = t.volPrev > t.qtd; t.volPrevSrc = t.volPrevEst ? 'carregando: ' + src : 'real (já bipado)'; }
      else if (esp > 0) { t.volPrev = esp; t.volPrevEst = true; t.volPrevSrc = 'previsto: ' + src; }
      else t.volPrevSrc = 'sem base para prever';
    });
    // ESTIMATIVAS PELO SISTEMA (quando o painel entrega o histórico de dias anteriores e/ou o piso): substituem as medianas "só de hoje",
    // que ficavam vazias quando nenhuma viagem do dia tinha saído.
    if (o.histPrep && root.PISOX) L.forEach(function (t) {
      if (t.cancel || t.encerrada) return;
      const v = { id: t.id, linha: t.name, destino: t.dest, pdep: t.pdep };
      const est = root.PISOX.estimar(o.histPrep, v, now);
      const doPiso = o.pisoEst && o.pisoEst[t.id] ? o.pisoEst[t.id] : null;
      // rota de passagem: o histórico da lista traz o volume da viagem inteira, não o carregado aqui
      const c = root.PISOX.estimarCarga(t.qtd, doPiso ? doPiso.doPiso : null, t.passa ? null : est);
      t.estCarga = c; t.volPrevEst = false; t.volPrev = t.qtd || 0; t.volPrevSrc = 'sem base no sistema (sem histórico da linha e sem piso)';
      if (c) { t.volPrev = c.vol; t.volPrevEst = c.vol > (t.qtd || 0);
        t.volPrevSrc = 'estimativa pelo sistema (' + c.fonte + ')' + (c.piso != null ? ' · carregado ' + nf(t.qtd || 0) + ' + piso da rota ' + nf(c.piso) : ' · nada no piso da rota') + (c.tipico != null ? ' · típico da linha ' + nf(c.tipico) : ''); }
      // horário: só para quem ainda não tem lacre
      if (!t.saiu && t.lkT == null && est && est.saida != null) {
        t.prevSaida = Math.max(est.saida, now); t.prevAtraso = t.pdT != null ? mins(t.prevSaida, t.pdT) : null; t.prevVencida = est.saida < now; t.prevBase = est.base + ' viagens · ' + est.de;
      }
    });
    const A = { L: L, now: now, o: o };
    A.ativas = L.filter(function (x) { return !x.cancel; });
    A.res = resumoGrupo(L);
    A.porStatus = agrupar(L, function (t) { return t.status; }).map(function (g) { return [g.key, g.t.length, g.t.reduce(function (s, x) { return s + x.qtd; }, 0)]; }).sort(function (a, b) { return b[1] - a[1]; });
    A.porJanela = agrupar(L, function (t) { return t.janela || 'Sem horário'; }).sort(function (a, b) { return a.key < b.key ? -1 : 1; }).map(function (g) { return { key: g.key, r: resumoGrupo(g.t), t: g.t }; });
    A.porLote = agrupar(L.filter(function (t) { return t.batch; }), function (t) { return t.batch; }).sort(function (a, b) { return a.key < b.key ? -1 : 1; }).map(function (g) { return { key: g.key, r: resumoGrupo(g.t), t: g.t }; });
    A.porDestino = agrupar(L, function (t) { return t.dest; }).map(function (g) { return { key: g.key, r: resumoGrupo(g.t) }; }).sort(function (a, b) { return b.r.viagens - a.r.viagens; });
    A.porLinha = agrupar(L, function (t) { return t.name; }).map(function (g) { return { key: g.key, r: resumoGrupo(g.t) }; }).sort(function (a, b) { return b.r.viagens - a.r.viagens; });
    A.porTurno = ['T1', 'T2', 'T3', 'Sem horário'].map(function (k) { return { key: k, r: resumoGrupo(L.filter(function (t) { return t.turno === k; })) }; }).filter(function (g) { return g.r.viagens; });
    A.porVeiculo = agrupar(L.filter(function (t) { return t.plate; }), function (t) { return t.plate; }).map(function (g) { return { key: g.key, t: g.t, r: resumoGrupo(g.t) }; }).sort(function (a, b) { return b.r.viagens - a.r.viagens; });
    A.porCausa = agrupar(A.ativas.filter(function (t) { return t.atrasada; }), function (t) { return t.causa; }).map(function (g) { return { key: g.key, n: g.t.length, med: media(g.t.map(function (x) { return x.saidaAtraso; })) }; }).sort(function (a, b) { return b.n - a.n; });
    A.porTipo = agrupar(A.ativas, function (t) { return (t.vclass || t.group || 'Sem veículo'); }).map(function (g) { return { key: g.key, r: resumoGrupo(g.t) }; }).sort(function (a, b) { return b.r.viagens - a.r.viagens; });
    // ocupação do pátio de carregamento por hora (viagens carregando ao mesmo tempo) = gestão das janelas
    A.horas = [];
    for (let h = 0; h < 24; h++) {
      const ini = (o.janelaIni != null ? o.janelaIni : Math.floor(now / 86400000) * 86400000 - 2 * 3600000) + h * 3600000, fim = ini + 3600000; // janela operacional: começa às 22:00 do dia anterior (T3)
      const car = A.ativas.filter(function (t) { return t.lsT != null && t.lsT < fim && (t.leT != null ? t.leT : (t.saiu ? t.adT : (t.status === 'CARGA PARADA' && t.ubT != null ? t.ubT : now))) >= ini; });
      A.horas.push({ h: (22 + h) % 24, car: car.length,
        planSai: A.ativas.filter(function (t) { return t.pdT != null && t.pdT >= ini && t.pdT < fim; }).length,
        realSai: A.ativas.filter(function (t) { return t.adT != null && t.adT >= ini && t.adT < fim; }).length,
        fecha: A.ativas.filter(function (t) { return t.leT != null && t.leT >= ini && t.leT < fim; }).length,
        lote: A.ativas.filter(function (t) { return t.loteT != null && t.loteT >= ini && t.loteT < fim; }).length,
        vol: A.ativas.filter(function (t) { return t.leT != null && t.leT >= ini && t.leT < fim; }).reduce(function (s, t) { return s + t.qtd; }, 0),
        sacas: A.ativas.filter(function (t) { return t.leT != null && t.leT >= ini && t.leT < fim; }).reduce(function (s, t) { return s + (Number(t.sacas) || 0); }, 0) });
    }
    return A;
  }

  function leitura(A) {
    const R = A.res, T = A.o.tol, Ls = [];
    const at = A.ativas, naoSaiu = at.filter(function (t) { return !t.saiu; });
    Ls.push('RESULTADO: ' + nf(R.viagens) + ' viagens saindo da base no período (' + nf(R.canc) + ' canceladas, ' + nf(at.length) + ' ativas). Hora do cálculo: ' + fmt(A.now) + '. Tolerância de saída: ' + T + ' min.');
    Ls.push('Já saíram ' + nf(R.saiu) + ' | no horário ' + nf(R.noH) + (R.pctNoH != null ? ' (' + pc(R.pctNoH) + ' das ' + nf(R.comHora) + ' que têm hora de saída no JMS)' : '') + ' | saíram atrasadas ' + nf(R.atrSaiu) + ' | passaram do horário sem sair ' + nf(R.atrNao) + '.');
    Ls.push('Volume carregado (remessas bipadas no carregamento): ' + nf(R.vol) + ' em ' + nf(R.sacas) + ' sacas/volumes.');
    Ls.push('— JANELA DE CARREGAMENTO —');
    const js = A.porJanela.filter(function (g) { return g.r.saiu + g.r.atrNao >= 1 && /^\d/.test(g.key); });
    const rank = function (g) { return g.r.atrSaiu + g.r.atrNao; };
    const pior = js.slice().sort(function (a, b) { return rank(b) - rank(a) || (b.r.atrMed || 0) - (a.r.atrMed || 0); })[0];
    if (pior && rank(pior) > 0) Ls.push('Janela com mais atrasos: saída ' + pior.key + ' com ' + nf(rank(pior)) + ' de ' + nf(pior.r.viagens) + ' viagens atrasadas (atraso médio ' + dur(r0(pior.r.atrMed)) + ', máximo ' + dur(r0(pior.r.atrMax)) + ').');
    const lotePior = A.porLote.slice().sort(function (a, b) { return (b.r.fechaMed || -1e9) - (a.r.fechaMed || -1e9); })[0];
    if (lotePior && lotePior.r.fechaMed != null) Ls.push('Lote que mais fecha depois do horário: ' + lotePior.key + ' (fecha em média ' + dur(r0(lotePior.r.fechaMed)) + ' depois do lote, ' + nf(lotePior.r.fecha) + ' viagem(ns)).');
    const pico = A.horas.slice().sort(function (a, b) { return b.car - a.car; })[0];
    if (pico && pico.car) Ls.push('Pico de pátio de carregamento: ' + p2(pico.h) + 'h com ' + nf(pico.car) + ' viagens carregando ao mesmo tempo (' + nf(pico.planSai) + ' saídas planejadas nessa hora).');
    const cm = media(at.map(function (t) { return t.cargaMin; })), pm = media(at.map(function (t) { return t.prod; }));
    if (cm != null) Ls.push('Carregamento: duração média ' + dur(r0(cm)) + (pm != null ? ' | produtividade média ' + nf(r0(pm)) + ' remessas/h' : '') + '.');
    const om = media(at.map(function (t) { return t.ociosoMin; })), em = media(at.filter(function (t) { return t.saiu; }).map(function (t) { return t.esperaMin; }));
    if (om != null) Ls.push('Entre o fim do carregamento e o lacre: média ' + dur(r0(om)) + (em != null ? ' | do lacre até a saída: média ' + dur(r0(em)) : '') + '.');
    Ls.push('— ATRASOS DE SAÍDA —');
    if (A.porCausa.length) A.porCausa.slice(0, 5).forEach(function (g, i) { Ls.push((i + 1) + '. ' + g.key + ': ' + nf(g.n) + (g.n === 1 ? ' viagem' : ' viagens') + ', atraso médio ' + dur(r0(g.med)) + '.'); });
    else Ls.push('Nenhuma viagem atrasada acima da tolerância.');
    const dp = A.porDestino.filter(function (g) { return g.r.atrSaiu + g.r.atrNao > 0; }).sort(function (a, b) { return (b.r.atrSaiu + b.r.atrNao) - (a.r.atrSaiu + a.r.atrNao); })[0];
    if (dp) Ls.push('Destino com mais atrasos: ' + dp.key + ' (' + nf(dp.r.atrSaiu + dp.r.atrNao) + ' de ' + nf(dp.r.viagens) + ').');
    Ls.push('— VEÍCULOS —');
    Ls.push('Sem veículo atribuído: ' + nf(R.semVeic) + ' viagem(ns)' + (naoSaiu.length ? ', sendo ' + nf(naoSaiu.filter(function (t) { return !t.plate; }).length) + ' ainda sem sair' : '') + ' | com veículo e sem motorista: ' + nf(R.semMot) + '.');
    Ls.push('— RISCOS —');
    const al = at.filter(function (t) { return t.nivel === 'ALTO'; });
    Ls.push('Risco ALTO: ' + nf(al.length) + ' viagem(ns) | MÉDIO: ' + nf(at.filter(function (t) { return t.nivel === 'MÉDIO'; }).length) + '.');
    al.slice(0, 8).forEach(function (t) { Ls.push('  • ' + t.id + ' ' + t.name + ' (saída ' + (t.janela || '—') + '): ' + t.riscos.filter(function (r) { return r.sev === 'alto'; }).map(function (r) { return r.m; }).join('; ')); });
    Ls.push('— ONDE ATUAR —');
    const prox = naoSaiu.filter(function (t) { return t.faltaMin != null && t.faltaMin > 0 && t.faltaMin <= A.o.riscoMin; });
    if (prox.length) Ls.push('Saem nas próximas ' + dur(A.o.riscoMin) + ': ' + nf(prox.length) + ' viagem(ns); ' + nf(prox.filter(function (t) { return t.nivel === 'ALTO' || t.nivel === 'MÉDIO'; }).length) + ' com risco (veja a aba Riscos).');
    if (A.porCausa[0]) Ls.push('Atacar primeiro: "' + A.porCausa[0].key + '" (' + nf(A.porCausa[0].n) + ' viagem(ns)).');
    Ls.push('Atenção: horários vêm do JMS (lista de viagens, rota da viagem e bipes de carregamento). A causa do atraso é uma classificação analítica sobre esses horários. Estados do JMS (0–5) e tipos Regular/Extra confirmados com dados reais (jmsclass.js).');
    return Ls;
  }

  function sheets(A) {
    const S = [], R = A.res;
    S.push({ name: 'Leitura', head: ['Leitura crítica'], widths: [150], rows: leitura(A).map(function (l) { return [l]; }) });
    S.push({ name: 'Resumo', head: ['Indicador', 'Valor'], widths: [50, 16], rows: [['Viagens no período', R.viagens], ['Canceladas', R.canc], ['Já saíram', R.saiu], ['Saíram no horário', R.noH], ['% no horário (das que saíram)', R.pctNoH == null ? '' : R.pctNoH],
      ['Saíram atrasadas', R.atrSaiu], ['Passaram do horário sem sair', R.atrNao], ['Atraso médio de saída (min)', r0(R.atrMed)], ['Atraso máximo de saída (min)', r0(R.atrMax)], ['Lotes fechados depois do horário', R.fecha],
      ['Duração média do carregamento (min)', r0(R.cargaMed)], ['Lacre → saída médio (min)', r0(R.lacMed)], ['Remessas carregadas', R.vol], ['Sacas/volumes', R.sacas], ['Sem veículo', R.semVeic], ['Com veículo, sem motorista', R.semMot], ['Risco alto', R.alto]].concat(A.porStatus.map(function (s) { return ['Status ' + s[0], s[1]]; })), pct: [] });
    const jh = ['Saída planejada', 'Viagens', 'Canceladas', 'Já saíram', 'Saíram no horário', 'Atrasadas (saíram)', 'Atrasadas (não saíram)', '% no horário', 'Atraso médio (min)', 'Atraso máx. (min)', 'Lotes fechados fora do horário', 'Fechamento vs lote médio (min)', 'Duração média carga (min)', 'Lacre→saída médio (min)', 'Remessas', 'Sacas', 'Sem veículo', 'Sem motorista', 'Risco alto'];
    const jrow = function (k, r) { return [k, r.viagens, r.canc, r.saiu, r.noH, r.atrSaiu, r.atrNao, r.pctNoH == null ? '' : r.pctNoH, r0(r.atrMed), r0(r.atrMax), r.fecha, r0(r.fechaMed), r0(r.cargaMed), r0(r.lacMed), r.vol, r.sacas, r.semVeic, r.semMot, r.alto]; };
    S.push({ name: 'Janela de carregamento', head: jh, pct: [7], widths: [16].concat(jh.slice(1).map(function () { return 13; })), rows: A.porJanela.map(function (g) { return jrow(g.key, g.r); }) });
    S.push({ name: 'Lote (fechamento)', head: ['Horário do lote'].concat(jh.slice(1)), pct: [7], widths: [16].concat(jh.slice(1).map(function () { return 13; })), rows: A.porLote.map(function (g) { return jrow(g.key, g.r); }) });
    S.push({ name: 'Ocupação por hora', head: ['Hora', 'Viagens carregando', 'Saídas planejadas', 'Saídas reais', 'Lotes previstos', 'Carregamentos encerrados', 'Remessas encerradas', 'Sacas encerradas'], widths: [8, 16, 16, 14, 14, 18, 18, 16],
      rows: A.horas.map(function (h) { return [p2(h.h) + 'h', h.car, h.planSai, h.realSai, h.lote, h.fecha, h.vol, h.sacas]; }) });
    // situação real de cada veículo, com a prova (campo do JMS) que sustenta o status
    S.push({ name: 'Situação real', filter: true, widths: [20, 28, 12, 16, 12, 20, 78, 16, 16, 16, 12, 14, 16, 16, 14, 16, 16, 10, 10, 11, 14],
      head: ['ID Viagem', 'Linha', 'Tipo de linha', 'Destino', 'Saída planejada (hora)', 'Situação real', 'Por que (prova no JMS)', 'Check-in', 'Início da carga', 'Último bipe', 'Sem bipe há (min)', 'Bipes nos últimos 15 min', 'Fim carga (operação)', 'Lacre', 'Nº do selo', 'Saída', 'Registro no destino', 'Remessas', 'Sacas', 'Placa', 'Status no JMS', 'Estimativa de carga', 'Base da estimativa', 'Saída estimada'], roxo: [21, 22, 23],
      rows: A.L.slice().sort(function (a, b) { return STATUS_ORDEM.indexOf(a.status) - STATUS_ORDEM.indexOf(b.status) || (a.pdT || 0) - (b.pdT || 0); })
        .map(function (t) { return [t.id, t.name, t.sec ? 'Secundária' : 'Principal', t.dest, hm(t.pdT), t.status, t.prova, fmt(t.checkinT), fmt(t.lsT), fmt(t.ubT), t.saiu || t.encerrada ? null : t.paradoMin, t.bip && !t.bip.erro ? t.bip.u15 : null, fmt(t.oleT), fmt(t.lkT), t.seloNum || '', fmt(t.adT), fmt(W(t.dUnl || t.dArr || t.dDesc)), t.qtd, t.sacas === '' ? null : t.sacas, t.plate || '', t.statusJms, t.volPrevEst ? t.volPrev : null, t.volPrevEst ? t.volPrevSrc : '', t.prevBase ? (t.prevVencida ? 'passou do horário típico' : fmt(t.prevSaida)) : '']; }) });
    S.push({ name: 'Riscos', head: ['Risco', 'ID Viagem', 'Linha', 'Destino', 'Status', 'Saída planejada', 'Faltam (min)', 'Placa', 'Motorista', 'Remessas', 'Sacas', 'Alertas'], widths: [8, 20, 28, 14, 16, 16, 10, 11, 22, 10, 10, 120],
      rows: A.ativas.filter(function (t) { return t.riscos.some(function (r) { return SEV[r.sev] >= 1; }); }).sort(function (a, b) { return (SEV[b.nivel === 'ALTO' ? 'alto' : b.nivel === 'MÉDIO' ? 'medio' : 'baixo']) - (SEV[a.nivel === 'ALTO' ? 'alto' : a.nivel === 'MÉDIO' ? 'medio' : 'baixo']) || (a.pdT || 0) - (b.pdT || 0); })
        .map(function (t) { return [t.nivel, t.id, t.name, t.dest, t.status, fmt(t.pdT), t.faltaMin, t.plate || '', t.driver || '', t.qtd, t.sacas === '' ? null : t.sacas, t.riscos.map(function (r) { return r.m; }).join(' | ')]; }) });
    S.push({ name: 'Atrasos de saída', head: ['ID Viagem', 'Linha', 'Destino', 'Saída planejada', 'Saída real', 'Atraso (min)', 'Já saiu?', 'Causa provável', 'Lote', 'Início carga', 'Fim carga', 'Lacre', 'Carga (min)', 'Fim carga→lacre (min)', 'Lacre→saída (min)', 'Placa', 'Chegada planejada', 'Chegada prevista'], widths: [20, 28, 14, 16, 16, 10, 8, 44, 8, 16, 16, 16, 10, 12, 12, 11, 16, 16],
      rows: A.ativas.filter(function (t) { return t.atrasada; }).sort(function (a, b) { return b.saidaAtraso - a.saidaAtraso; }).map(function (t) { return [t.id, t.name, t.dest, fmt(t.pdT), fmt(t.adT), t.saidaAtraso, t.saiu ? 'Sim' : 'Não', t.causa, t.batch || '', fmt(t.lsT), fmt(t.leT), fmt(t.lkT), t.cargaMin, t.ociosoMin, t.esperaMin, t.plate || '', fmt(t.paT), fmt(t.chegadaPrev)]; }) });
    S.push({ name: 'Causas', head: ['Causa provável do atraso de saída', 'Viagens', '% dos atrasos', 'Atraso médio (min)'], pct: [2], widths: [60, 10, 14, 16], rows: (function () { const tot = A.porCausa.reduce(function (s, g) { return s + g.n; }, 0); return A.porCausa.map(function (g) { return [g.key, g.n, tot ? g.n / tot : 0, r0(g.med)]; }); })() });
    const gh = ['Viagens', 'Canceladas', 'Já saíram', 'Saíram no horário', 'Atrasadas (saíram)', 'Atrasadas (não saíram)', '% no horário', 'Atraso médio (min)', 'Atraso máx. (min)', 'Duração média carga (min)', 'Remessas', 'Sacas', 'Sem veículo', 'Risco alto'];
    const grow = function (k, r) { return [k, r.viagens, r.canc, r.saiu, r.noH, r.atrSaiu, r.atrNao, r.pctNoH == null ? '' : r.pctNoH, r0(r.atrMed), r0(r.atrMax), r0(r.cargaMed), r.vol, r.sacas, r.semVeic, r.alto]; };
    S.push({ name: 'Por destino', head: ['Destino'].concat(gh), pct: [7], widths: [24].concat(gh.map(function () { return 12; })), rows: A.porDestino.map(function (g) { return grow(g.key, g.r); }) });
    S.push({ name: 'Por linha', head: ['Linha'].concat(gh), pct: [7], widths: [30].concat(gh.map(function () { return 12; })), rows: A.porLinha.map(function (g) { return grow(g.key, g.r); }) });
    S.push({ name: 'Por turno', head: ['Turno (saída planejada)'].concat(gh), pct: [7], widths: [22].concat(gh.map(function () { return 12; })), rows: A.porTurno.map(function (g) { return grow(g.key, g.r); }) });
    S.push({ name: 'Por tipo de veículo', head: ['Tipo'].concat(gh), pct: [7], widths: [22].concat(gh.map(function () { return 12; })), rows: A.porTipo.map(function (g) { return grow(g.key, g.r); }) });
    S.push({ name: 'Veículos', head: ['Placa', 'Viagens', 'Linhas', 'Tipo', 'Transportadora', 'Motorista(s)', 'Saíram atrasadas', 'Atraso médio (min)', 'Remessas', 'Sacas'], widths: [12, 10, 50, 14, 26, 36, 12, 14, 10, 10],
      rows: A.porVeiculo.map(function (g) { const u = function (f) { return Array.from(new Set(g.t.map(f).filter(Boolean))).join(', '); }; return [g.key, g.r.viagens, u(function (t) { return t.name; }), u(function (t) { return t.vclass || t.group; }), u(function (t) { return t.carrier; }), u(function (t) { return t.driver; }), g.r.atrSaiu, r0(g.r.atrMed), g.r.vol, g.r.sacas]; }) });
    const dh = ['ID Viagem', 'Linha', 'Destino', 'Status', 'Status JMS', 'Turno', 'Saída planejada', 'Saída real', 'Atraso saída (min)', 'Lote', 'Início carga', 'Fim carga', 'Fechamento vs lote (min)', 'Início antes do lote (min)', 'Carga (min)', 'Lacre', 'Fim carga→lacre (min)', 'Lacre→saída (min)', 'Remessas', 'Sacas', 'Remessas/h', 'MDF-e', 'Placa', 'Tipo veículo', 'Motorista', 'Transportadora', 'Chegada planejada', 'Chegada prevista (JMS)', 'Previsão de saída', 'Atraso previsto (min)', '% carregado', 'Base do %', 'Fase', 'Onde está', 'Velocidade (km/h)', 'Último sinal GPS', 'Km até o destino', 'Chegada prevista (ETA)', 'Tempo p/ chegar (min)', 'ETA vs planejada (min)', 'Fonte do ETA', 'Risco', 'Causa provável', 'Alertas', 'Tipo (JMS)', 'Tipo de linha · origem da rota', 'Janelas do plano (H exped)', 'Docas do plano', 'Segmentos no plano', 'Saída x janela do plano'];
    S.push({ name: 'Viagens (detalhe)', filter: true, pct: [dh.indexOf('% carregado')], head: dh, widths: [20, 28, 14, 16, 12, 8, 16, 16, 10, 8, 16, 16, 10, 10, 10, 16, 10, 10, 10, 10, 10, 8, 11, 12, 22, 24, 16, 16, 16, 12, 10, 12, 12, 34, 10, 16, 10, 16, 10, 10, 18, 8, 40, 100, 10, 14, 26, 14, 12, 26],
      rows: A.L.map(function (t) { return [t.id, t.name, t.dest, t.status, t.statusJms, t.turno, fmt(t.pdT), fmt(t.adT), t.saidaAtraso, t.batch || '', fmt(t.lsT), fmt(t.leT), t.fechaAtraso, t.iniciaAntes, t.cargaMin, fmt(t.lkT), t.ociosoMin, t.esperaMin, t.qtd, t.sacas, r0(t.prod), t.mdf, t.plate || '', t.vclass || t.group || '', t.driver || '', t.carrier || '', fmt(t.paT), fmt(t.chegadaPrev), fmt(t.prevSaida), t.prevAtraso, t.pctCarga == null ? '' : t.pctCarga / 100, t.pctBase, t.fase, t.onde, t.gpsOk && t.gps.vel != null ? Math.round(t.gps.vel) : '', fmt(t.gpsT), t.gpsOk && t.gps.km != null ? Math.round(t.gps.km) : '', fmt(t.etaT), t.chegaMin, t.atrasoChegada, t.etaSrc, t.nivel, t.causa, t.riscos.map(function (r) { return r.m; }).join(' | '), t.jt ? t.jt.nome : '', (t.sec ? 'Linha secundária · ' : 'Linha principal · ') + (t.passa ? 'Passa pelo SC' : 'Começa no SC'), t.planJan, t.planDoca, t.planSegs, t.planSit]; }) });
    const rt = A.L.filter(function (t) { return t.fase === 'A caminho'; });
    S.push({ name: 'Em rota', filter: true, head: ['ID Viagem', 'Linha', 'Destino', 'Placa', 'Motorista', 'Saída real', 'Atraso saída (min)', 'Onde está', 'Velocidade (km/h)', 'Ignição', 'Último sinal GPS', 'Km até o destino', 'Chegada planejada', 'Chegada prevista', 'Tempo p/ chegar (min)', 'ETA vs planejada (min)', 'Fonte do ETA', 'Remessas'], widths: [20, 28, 14, 11, 22, 16, 10, 34, 10, 10, 16, 10, 16, 16, 10, 10, 18, 10],
      rows: rt.map(function (t) { return [t.id, t.name, t.dest, t.plate || '', t.driver || '', fmt(t.adT), t.saidaAtraso, t.onde, t.gpsOk && t.gps.vel != null ? Math.round(t.gps.vel) : '', t.gpsOk && t.gps.ign != null ? (t.gps.ign ? 'ligada' : 'desligada') : '', fmt(t.gpsT), t.gpsOk && t.gps.km != null ? Math.round(t.gps.km) : '', fmt(t.paT), fmt(t.etaT), t.chegaMin, t.atrasoChegada, t.etaSrc, t.qtd]; }) });
    return S;
  }

  // planilha dedicada ao carregamento: sacas, remessas, tempos e produtividade por viagem + consolidados
  function sheetsCarga(A) {
    const S = [], R = A.res, nz = function (v) { return v === '' || v == null ? null : Number(v); };
    const com = A.ativas.filter(function (t) { return nz(t.sacas) > 0 || t.qtd > 0 || t.lsT != null; });
    S.push({ name: 'Resumo carregamento', head: ['Indicador', 'Valor'], widths: [52, 16], rows: [
      ['Viagens no período', R.viagens], ['Viagens com carregamento iniciado', com.length], ['Sacas/volumes carregados', R.sacas], ['Remessas carregadas', R.vol], ['Remessas carregadas dentro de sacas', somaEmSaca(A.ativas)], ['Remessas batidas (volumes soltos, sem saca)', somaBatidos(A.ativas)],
      ['Sacas já despachadas (viagens que saíram)', A.ativas.filter(function (t) { return t.saiu; }).reduce(function (s, t) { return s + (nz(t.sacas) || 0); }, 0)],
      ['Sacas ainda no pátio (carga aberta, carregadas ou lacradas)', A.ativas.filter(function (t) { return !t.saiu; }).reduce(function (s, t) { return s + (nz(t.sacas) || 0); }, 0)],
      ['Duração média do carregamento (min)', r0(R.cargaMed)], ['Lacre → saída médio (min)', r0(R.lacMed)], ['Lotes fechados fora do horário', R.fecha]] });
    const hd = ['ID Viagem', 'Linha', 'Destino', 'Status', 'Turno', 'Saída planejada', 'Saída real', 'Lote', 'Início carga', 'Fim carga', 'Carga (min)', 'Lacre', 'Fim carga→lacre (min)', 'Lacre→saída (min)', 'Remessas', 'Sacas', 'Sacas/remessa', 'Sacas por hora de carga', 'Remessas por hora', '% carregado', 'Placa', 'Motorista', 'Tipo', 'Remessas em saca', 'Batidos'];
    S.push({ name: 'Carregamento por viagem', filter: true, pct: [hd.indexOf('% carregado')], head: hd, widths: [20, 28, 14, 16, 8, 16, 16, 8, 16, 16, 10, 16, 12, 12, 10, 10, 10, 12, 12, 10, 11, 22, 14, 16, 10],
      rows: A.L.slice().sort(function (a, b) { return (a.pdT || 0) - (b.pdT || 0); }).map(function (t) { const sc = nz(t.sacas), h = t.cargaMin > 0 ? t.cargaMin / 60 : null;
        return [t.id, t.name, t.dest, t.status, t.turno, fmt(t.pdT), fmt(t.adT), t.batch || '', fmt(t.lsT), fmt(t.leT), t.cargaMin, fmt(t.lkT), t.ociosoMin, t.esperaMin, t.qtd, sc, sc && t.qtd ? Math.round(sc / t.qtd * 10) / 10 : null, sc && h ? Math.round(sc / h) : null, t.qtd && h ? Math.round(t.qtd / h) : null, t.pctCarga == null ? '' : t.pctCarga, t.plate || '', t.driver || '', t.vclass || t.group || '', quebra(t).emSaca, quebra(t).batidos]; }) });
    const gh = ['Viagens', 'Remessas', 'Sacas', 'Sacas/remessa', 'Duração média carga (min)', 'Lacre→saída médio (min)'];
    const grow = function (k, g) { const r = resumoGrupo(g.t || []); return [k, r.viagens, r.vol, r.sacas, r.vol ? Math.round(r.sacas / r.vol * 10) / 10 : null, r0(r.cargaMed), r0(r.lacMed)]; };
    const por = function (nm, f, w) { return { name: nm, head: [nm.replace('Sacas por ', '')].concat(gh), widths: [w].concat(gh.map(function () { return 14; })), rows: agrupar(A.ativas, f).map(function (g) { return grow(g.key, g); }).sort(function (a, b) { return (b[3] || 0) - (a[3] || 0); }) }; };
    const q = por('Sacas por destino', function (t) { return t.dest || 'Sem destino'; }, 26); S.push(q);
    S.push(por('Sacas por linha', function (t) { return t.name || 'Sem linha'; }, 30));
    S.push(por('Sacas por turno', function (t) { return t.turno || '—'; }, 14));
    S.push({ name: 'Sacas por hora', head: ['Hora', 'Viagens carregando', 'Carregamentos encerrados', 'Remessas encerradas', 'Sacas encerradas'], widths: [8, 16, 20, 18, 16],
      rows: A.horas.map(function (h) { return [p2(h.h) + 'h', h.car, h.fecha, h.vol, h.sacas]; }) });
    return S;
  }

  async function buildWorkbook(items, o, xl) {
    const A = analisar(items, o), sh = sheets(A);
    const bytes = xl && xl.buildXlsx ? await xl.buildXlsx(sh) : null;
    return { bytes: bytes, analysis: A, sheets: sh };
  }

  const API = { quebra: quebra, somaBatidos: somaBatidos, somaEmSaca: somaEmSaca, situacao: situacao, STATUS_ORDEM: STATUS_ORDEM, aplicarCarga: aplicarCarga, aplicarParadas: aplicarParadas, aplicarSelo: aplicarSelo, resumirBipes: resumirBipes, aplicarBipes: aplicarBipes, resumoGrupo: resumoGrupo, agrupar: agrupar, hm: hm, fmt: fmt, dur: dur, W: W, analisar: analisar, leitura: leitura, turnoDe: turnoDe, sheets: sheets, sheetsCarga: sheetsCarga, buildWorkbook: buildWorkbook, trip: trip, STATUS_JMS: STATUS_JMS, planoDe, planoPacote: planoPacote };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.SAIDAX = API;
})(typeof self !== 'undefined' ? self : this);
