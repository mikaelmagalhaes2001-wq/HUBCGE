// Dados do dashboard: coleta (JMS), rastreio (Techis), histórico de posições, rotas (OSRM),
// localização de paradas pelo nome, previsões de chegada e modo demonstração.
(function (root) {
  const { p2, parseTs, kmReta, store, MIN } = root.U;

  const DEFAULTS = { baseCode: '53102', baseSimple: 'CGE', back: 4, tol: 15, dest: '-19.9167,-44.0870', tUser: (root.TECHIS_DEFAULT || {}).user || '', tPass: (root.TECHIS_DEFAULT || {}).pass || '', auto: 300, geo: true, osrm: true };
  const S = {
    day: null, cfg: { ...DEFAULTS }, demo: false, demoT0: 0, demoBase: null,
    rows: [], A: null, stats: {}, tipo: {},
    gpsCache: {}, trails: {}, routes: {}, geo: {}, rg: {}, loadedAt: null, gpsAt: null, gpsInfo: null, loading: false,
  };
  const inBR = (la, lo) => isFinite(la) && isFinite(lo) && la > -34 && la < 6 && lo > -74 && lo < -34;
  const now = () => (S.demo && S.demoBase ? new Date(S.demoBase.getTime() + (Date.now() - S.demoT0)) : root.U.wallNow());

  // ---------- configurações ----------
  async function loadCfg() {
    const sv = await store.get(['baseCode', 'baseSimple', 'back', 'tol', 'tUser', 'tPass', 'dest', 'dashAuto', 'dashGeo', 'dashOsrm', 'trails', 'geoCache', 'rgeo']);
    const c = S.cfg;
    for (const k of ['baseCode', 'baseSimple', 'back', 'tol', 'tUser', 'tPass', 'dest']) if (sv[k] !== undefined && sv[k] !== '') c[k] = sv[k];
    if (sv.dashAuto !== undefined) c.auto = Number(sv.dashAuto);
    if (sv.dashGeo !== undefined) c.geo = !!sv.dashGeo;
    if (sv.dashOsrm !== undefined) c.osrm = !!sv.dashOsrm;
    S.geo = sv.geoCache || {};
    S.rg = sv.rgeo || {};
    const tr = sv.trails || {}, lim = Date.now() - 4 * 86400e3;
    for (const [id, a] of Object.entries(tr)) if (Array.isArray(a) && a.length && a[a.length - 1][0] > lim) S.trails[id] = a;
  }
  async function saveCfg() {
    const c = S.cfg;
    await store.set({ baseCode: c.baseCode, baseSimple: c.baseSimple, back: c.back, tol: c.tol, tUser: c.tUser, tPass: c.tPass, dest: c.dest, dashAuto: c.auto, dashGeo: c.geo, dashOsrm: c.osrm });
  }
  function dest() {
    const m = String(S.cfg.dest || '').split(/[,;\s]+/).map(Number).filter(isFinite);
    return m.length >= 2 ? { lat: m[0], lng: m[1] } : null;
  }

  // ---------- coleta ----------
  async function findJmsTab() {
    const tabs = await chrome.tabs.query({ url: 'https://jmsbr.jtjms-br.com/*' });
    if (!tabs.length) throw new Error('Abra o JMS (jmsbr.jtjms-br.com) e faça login neste Chrome; depois clique em atualizar.');
    return tabs.find((t) => t.active) || tabs[0];
  }
  async function load() {
    const c = S.cfg;
    let items, stats = {};
    if (S.demo) {
      items = root.DEMO.items(S);
    } else {
      const o = { day: S.day, back: Math.max(1, Math.min(10, Number(c.back) || 4)), baseCode: String(c.baseCode).trim(), baseSimple: String(c.baseSimple).trim() };
      const tab = await findJmsTab();
      const [inj] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, world: 'MAIN', func: root.jmsCollect, args: [o] });
      if (!inj || !inj.result) throw new Error('O JMS não devolveu dados. Recarregue a aba do JMS e tente de novo.');
      ({ items, stats } = inj.result);
    }
    if (root.AOVIVO) root.AOVIVO.aplicar(items);
    const rows = root.JMS_CORE.buildRows(items.filter((i) => !i.fut), now());
    S.tipo = {}; root.JMS_CORE.buildRows(items, now()).forEach((r) => { S.tipo[r.id] = r.tipo; });
    S.rows = rows;
    S.stats = stats;
    S.items = items;
    S.A = items.length ? root.JMS_CORE.analyze(items, now(), Number(c.tol), S.day) : emptyAnalysis();
    S.loadedAt = new Date();
    derive();
    return S.A;
  }
  /** refaz as contas com o que está em memória (usado quando chegam bipes novos) */
  function recalcular() {
    if (!S.items || !S.items.length) return S.A;
    S.rows = root.JMS_CORE.buildRows(S.items.filter((i) => !i.fut), now());
    S.A = root.JMS_CORE.analyze(S.items, now(), Number(S.cfg.tol), S.day);
    derive();
    return S.A;
  }
  function emptyAnalysis() {
    const A = { trips: [], totalVol: 0, day: S.day, tol: Number(S.cfg.tol), scopes: {} };
    for (const k of Object.keys(root.JMS_CORE.SCOPES)) {
      const hourly = root.JMS_CORE.SCOPES[k].map((h) => ({ h, n: 0, vol: 0, desc: 0, chegou: 0 }));
      const byStatus = {}; ['DESCARREGADO', 'DESCARREGANDO', 'NO PATIO', 'EM TRANSITO', 'CARREGADA', 'SEM CARREGAMENTO'].forEach((s) => { byStatus[s] = { n: 0, vol: 0 }; });
      A.scopes[k] = { key: k, hours: root.JMS_CORE.SCOPES[k], n: 0, vol: 0, sacas: 0, batida: 0, emSaca: 0, pctBatida: 0, sacasDesc: 0, sacasChegou: 0, shareVol: 0, idealPct: 0, ideal: 0, desvio: 0, janela: '', byStatus, desc: 0, descTrips: 0, difN: 0, difVol: 0, dgFeito: 0, chegouVol: 0, pctDesc: 0, pctChegou: 0, chegadas: 0, chegComDado: 0, pontReal: 0, pontProj: 0, comDado: 0, atrasadas: 0, atrasoMedio: 0, emRisco: { n: 0, vol: 0, pct: 0 }, semCarga: 0, alertas: 0, previstoAteAgora: 0, ritmo: null, idealAteAgora: 0, frac: 0, hourly };
    }
    return A;
  }

  // ---------- falha operacional (detector compartilhado com o Bot e a planilha) ----------
  function falhas() {
    if (!S.A || !root.FALHA_OP) { S.falhas = []; return S.falhas; }
    const by = {}; S.A.trips.forEach((t) => { by[t.id] = t; });
    const its = (S.items || []).filter((it) => by[it.id]).map((it) => { const t = by[it.id]; return t && t.gps ? Object.assign({}, it, { gps: t.gps }) : it; });
    S.falhas = root.FALHA_OP.varrer(its, now().getTime(), { baseCode: String(S.cfg.baseCode) });
    return S.falhas;
  }

  // ---------- derivados por viagem ----------
  const vol = (t) => (Number(t.qtd) > 0 ? Number(t.qtd) : 0);
  const grupo = (t) => (t.status === 'DESCARREGADO' ? 'DESC' : t.status === 'DESCARREGANDO' ? 'DESCG' : t.status === 'NO PATIO' ? 'PATIO' : t.status === 'EM TRANSITO' ? 'TRANS' : 'CARGA');

  function derive() {
    if (!S.A) return;
    const n = now(), dst = dest();
    for (const t of (S.A.pool || S.A.trips)) {
      t.tipo = S.tipo[t.id] || t.vclass || t.group || '—';
      t.vol = vol(t);
      t.volReal = t.vol;
      t.volEst = false; // sem estimativas no recebimento
      t.sacas = Number(t.sacas) > 0 ? Number(t.sacas) : 0;
      t.batida = t.batida != null && isFinite(Number(t.batida)) ? Number(t.batida) : null; // carga batida = pedidos sem saca
      t.emSaca = t.batida != null && t.volReal > 0 ? Math.max(0, t.volReal - t.batida) : null; // pedidos dentro de sacas (ID BR…)
      t.pctBatida = t.emSaca != null ? t.batida / t.vol : null;
      t.grp = grupo(t);
      t.gps = S.gpsCache[t.id] || null;
      const g = t.gps && t.gps.ok ? t.gps : null;
      const x = (t.x = {});
      // posição / sinal
      if (g) {
        const dt = parseTs(g.dt);
        x.pos = { lat: g.lat, lng: g.lng, vel: g.vel, ign: g.ign, local: g.local, dt, age: dt ? Math.round((n - dt) / MIN) : null };
        x.stale = x.pos.age !== null && x.pos.age > 30;
        x.street = g.local || null;
        x.where = S.rg[rgKey(g.lat, g.lng)] || g.local || null;
      }
      // coordenadas das paradas (exatas do JMS/base; aproximadas vêm do cache de geocodificação)
      for (const s of t.stops) {
        if (String(s.code) === String(S.cfg.baseCode) && dst) { s.lat = dst.lat; s.lng = dst.lng; s.approx = false; }
        else if (!(isFinite(s.lat) && isFinite(s.lng))) {
          const c = S.geo[String(s.name || '').toUpperCase()];
          if (c) { s.lat = c.lat; s.lng = c.lng; s.approx = true; }
        } else s.approx = false;
      }
      // distância restante
      const r = S.routes[t.id];
      const okRoute = r && !r.fail && r.km != null && g && kmReta(r.fromLat, r.fromLng, g.lat, g.lng) < 5;
      if (t.chegou) { x.kmLeft = 0; x.kmSrc = 'chegou'; }
      else if (g && g.km != null && (!dst || g.km >= kmReta(g.lat, g.lng, dst.lat, dst.lng) * 0.9)) { x.kmLeft = g.km; x.kmSrc = 'Techis'; }
      else if (okRoute) { x.kmLeft = r.km; x.kmSrc = 'rota (mapa)'; }
      else if (g && dst) { x.kmLeft = kmReta(g.lat, g.lng, dst.lat, dst.lng) * 1.25; x.kmSrc = 'linha reta ×1,25'; }
      if (okRoute) x.routeEta = new Date(n.getTime() + r.durMin * MIN);
      // origem conhecida (para % do trajeto)
      x.origin = originOf(t);
      if (x.origin && dst) x.kmTotal = kmReta(x.origin.lat, x.origin.lng, dst.lat, dst.lng) * 1.25;
      if (t.chegou) x.progPct = 100;
      else if (x.kmLeft != null && x.kmTotal) x.progPct = Math.round(Math.max(0, Math.min(99, (1 - x.kmLeft / Math.max(x.kmTotal, x.kmLeft)) * 100)));
      else x.progPct = Math.round(t.prog * 100);
      x.progSrc = !t.chegou && x.kmLeft != null && x.kmTotal ? 'distância' : 'tempo';
      // tempos
      const adep = parseTs(t.adep), aarr = parseTs(t.aarr);
      if (t.status === 'EM TRANSITO' && adep) x.transitMin = Math.round((n - adep) / MIN);
      if (t.status === 'NO PATIO' && aarr) x.yardMin = Math.round((n - aarr) / MIN);
      // chegada em CGE vista pela Techis: 1º ponto da trilha dentro de 2 km da base (precisa de horário no ponto)
      x.cgeIn = null; x.cgeNear = !!(g && dst && kmReta(g.lat, g.lng, dst.lat, dst.lng) <= 2);
      const trl = t.gps && t.gps.trilha;
      if (dst && trl && trl.length) {
        x.cgeTrailDt = trl.some((q) => q.dt);
        const hit = trl.find((q) => q.dt && kmReta(q.lat, q.lng, dst.lat, dst.lng) <= 2);
        if (hit) x.cgeIn = { raw: hit.dt, dt: parseTs(hit.dt) };
      }
      // previsão de chegada
      etaOf(t, n);
      movOf(t, n);
    }
    adiClassify();
    falhas();
  }

  // ATRASADAS DE DIA ANTERIOR que ainda não chegaram (regra do usuário): continuam no dia planejado (lá elas entram pelo plano) e,
  // fora dele, só contam no dia PREVISTO PELA MOVIMENTAÇÃO. Fonte, na ordem: movimento rastreado > previsão real (Techis, sistema JMS, rota).
  // Sem nenhuma previsão real, ficam só no dia de hoje (não há como dizer outro dia).
  function previsaoDoAtraso(t) {
    const x = t.x || {};
    if (x.mov && x.mov.when) return { when: x.mov.when, src: x.mov.src };
    const e = x.eta;
    return e && /^(Techis|sistema JMS|rota)/.test(e.src) ? { when: e.when, src: e.src } : null;
  }
  // CADA VEÍCULO PERTENCE A UM ÚNICO DIA (regra do usuário, 29/11/2026): quem já chegou, ao dia da chegada; quem ainda não
  // chegou, ao dia da PREVISÃO DE CHEGADA (movimento rastreado > Techis > JMS > rota > plano + atraso; hora já passada = agora).
  // Mudou a previsão, muda de dia sozinho: atrasou para amanhã sai de hoje; vem adiantado hoje, sai de amanhã.
  function previstaClassify(t) {
    const hoje = root.U.dayStr(now());
    let nova = null, fora = false, dia = null, fonte = null;
    if (t.chegou) {
      // quem já está na base não é previsão de dia futuro nem de um dia anterior ao da chegada
      const chegada = String(t.aarr || t.unlock || '').slice(0, 10);
      // chegou perto da meia-noite (ex.: 23:50) e a descarga só começou de fato depois dela: o veículo passa a valer
      // o dia em que ela começou (deslacre/1º bipe), não o da chegada. Sem início de descarga ainda, vale a chegada.
      const inicio = t.dx && t.dx.inicio ? root.U.dayStr(t.dx.inicio) : null;
      const diaReal = inicio && inicio > chegada ? inicio : chegada;
      // dia alvo = quem CHEGOU (ou começou a ser descarregado) no dia alvo (planejado, adiantado ou atrasado); outro dia fica fora
      fora = S.day > hoje || (!!diaReal && diaReal !== S.day);
      if (fora) { dia = diaReal || hoje; fonte = diaReal !== chegada ? 'início da descarga' : 'já chegou'; }
    } else {
      const p = previsaoDoAtraso(t) || (t.x && t.x.eta ? { when: t.x.eta.when, src: t.x.eta.src } : null);
      if (p && p.when) {
        const quando = p.when < now() ? now() : p.when;
        dia = root.U.dayStr(quando); fonte = p.src; fora = dia !== S.day;
        if (!fora && /^(Techis|sistema JMS|rota|Calculado)/.test(p.src)) nova = quando;
      }
    }
    const chave = (x) => (x ? root.JMS_CORE.turnoDe(x) + x.getUTCHours() : '');
    const mudou = chave(nova) !== chave(t.prevChegada) || fora !== !!t.foraDoDia;
    t.prevChegada = nova; t.foraDoDia = fora; t.diaPrevisto = fora ? dia : null; t.fontePrevista = fora ? fonte : null;
    return mudou;
  }
  function atrasoClassify(t) {
    const p = previsaoDoAtraso(t), hoje = root.U.dayStr(now());
    // previsão que já passou vale como "agora": o veículo ainda não chegou
    const quando = p ? (p.when < now() ? now() : p.when) : null;
    const dia = quando ? root.U.dayStr(quando) : hoje;
    const fora = dia !== S.day;
    let mudou = fora !== !!t.foraDoDia;
    t.foraDoDia = fora; t.diaPrevisto = dia; t.fontePrevista = p ? p.src : null;
    const balde = !fora && quando ? quando : null;
    if (String(t.bucketDate && t.bucketDate.getTime()) !== String(balde && balde.getTime())) mudou = true;
    t.bucketDate = balde;
    const base = balde || t.parrDate;
    t.turno = root.JMS_CORE.turnoDe(base); t.hour = base.getUTCHours();
    return mudou;
  }

  // Velocidade média recente (km/h) pela trilha: Techis (com horário nos pontos) ou histórico local. Precisa de >= 10 min e >= 2 km de trajeto.
  function trailAvgSpeed(t, n) {
    const lim = n.getTime() - 90 * MIN;
    let pts = [];
    const tr = t.gps && t.gps.trilha;
    if (tr && tr.length) pts = tr.map((q) => ({ la: q.lat, lo: q.lng, ts: q.dt ? (parseTs(q.dt) || {}).getTime && parseTs(q.dt).getTime() : null })).filter((q) => q.ts && q.ts >= lim && q.ts <= n.getTime() + 5 * MIN);
    if (pts.length < 2) pts = (S.trails[t.id] || []).map((q) => ({ la: q[1], lo: q[2], ts: q[0] })).filter((q) => q.ts >= Date.now() - 90 * MIN);
    pts.sort((a, b) => a.ts - b.ts);
    if (pts.length < 2) return null;
    let km = 0; for (let i = 1; i < pts.length; i++) km += kmReta(pts[i - 1].la, pts[i - 1].lo, pts[i].la, pts[i].lo);
    const h = (pts[pts.length - 1].ts - pts[0].ts) / 3600e3;
    return h * 60 >= 10 && km >= 2 ? km / h : null;
  }

  // PREVISÃO CONFORME MOVIMENTAÇÃO: só chegada registrada ou movimento rastreado do veículo.
  // Techis (previsão calculada por eles) quando existe e ainda não passou; senão calcula: km restantes ÷ velocidade.
  // Velocidade: média da trilha recente (>= 25 km/h) > velocidade atual (>= 25) > padrão (ajuste velPadrao, 60 km/h), indicada em velSrc.
  function movOf(t, n) {
    const x = t.x, g = t.gps && t.gps.ok ? t.gps : null;
    x.mov = null;
    if (t.aarr) { x.mov = { when: parseTs(t.aarr), src: 'Chegada real', calc: false }; return; }
    if (!g || t.status !== 'EM TRANSITO') return;
    const km = x.kmLeft != null && isFinite(x.kmLeft) ? x.kmLeft : null;
    const te = g.eta ? parseTs(g.eta) : null;
    let vel, velSrc;
    const avg = trailAvgSpeed(t, n);
    if (avg && avg >= 25) { vel = avg; velSrc = 'média da trilha (~60 min)'; }
    else if (x.pos && x.pos.vel != null && x.pos.vel >= 25) { vel = x.pos.vel; velSrc = 'velocidade atual'; }
    else { vel = Number(S.cfg.velPadrao) || 60; velSrc = 'padrão ' + vel + ' km/h (parado ou sem histórico)'; }
    const calcMin = km != null ? Math.max(0, Math.round((km / vel) * 60)) : null;
    const m = { km, kmSrc: x.kmSrc || null, vel: Math.round(vel * 10) / 10, velSrc, calcMin, calcWhen: calcMin != null ? new Date(n.getTime() + calcMin * MIN) : null, techisEta: te || null, sinalMin: x.pos ? x.pos.age : null };
    if (te && te.getTime() >= n.getTime() - 5 * MIN) Object.assign(m, { when: te, src: 'Techis (previsão)', calc: false });
    else if (calcMin != null) Object.assign(m, { when: m.calcWhen, src: 'Calculado: km ÷ velocidade', calc: true });
    else return;
    x.mov = m;
  }

  // ADIANTADOS: viagem planejada para dia seguinte que, pela PREVISÃO REAL (Techis, sistema JMS ou rota do mapa — nunca só o plano),
  // chega no dia alvo. Reavaliada a cada derive: se a previsão voltar para depois do dia alvo, ela sai do dia.
  function adiClassify() {
    const A = S.A; if (!A || !A.pool) return;
    let mudou = false;
    for (const t of A.pool) {
      if (t.carry && !t.chegou) { if (atrasoClassify(t)) mudou = true; continue; }
      if (!t.fut) { if (previstaClassify(t)) mudou = true; continue; }
      const e = t.x && t.x.eta;
      const real = !!e && !t.chegou && /^(Techis|sistema JMS|rota)/.test(e.src);
      const ok = real && root.U.dayStr(e.when) === S.day;
      if (ok !== !!t.adiantado) mudou = true;
      t.adiantado = ok;
      if (ok) {
        if (!t.bucketDate || t.bucketDate.getTime() !== e.when.getTime()) mudou = true;
        t.bucketDate = e.when; t.turno = root.JMS_CORE.turnoDe(e.when); t.hour = e.when.getUTCHours();
        t.adiMin = Math.round((t.parrDate - e.when) / MIN);   // minutos de antecedência sobre o plano
        // o atraso da viagem passa a ser o da previsão real contra o plano (negativo = adiantada), não o atraso de saída
        if (!t._d0) t._d0 = { delay: t.delay, fonte: t.fonte, noPrazo: t.noPrazo };
        t.delay = -t.adiMin; t.fonte = 'previsão real (' + e.src + ')'; t.noPrazo = t.delay <= Number(S.cfg.tol);
      } else {
        t.bucketDate = null; t.adiMin = null;
        if (t._d0) { t.delay = t._d0.delay; t.fonte = t._d0.fonte; t.noPrazo = t._d0.noPrazo; t._d0 = null; }
      }
    }
    if (mudou) S.A = root.JMS_CORE.rescope(A, now(), S.day);
  }

  function originOf(t) {
    const withC = t.stops.filter((s) => isFinite(s.lat) && isFinite(s.lng));
    if (withC.length && t.stops[0] === withC[0]) return { lat: withC[0].lat, lng: withC[0].lng, src: withC[0].approx ? 'aprox.' : 'JMS', name: withC[0].name };
    const tr = trailOf(t);
    if (tr.length) return { lat: tr[0][0], lng: tr[0][1], src: 'primeiro sinal', name: 'Primeiro sinal' };
    return withC.length ? { lat: withC[0].lat, lng: withC[0].lng, src: 'aprox.', name: withC[0].name } : null;
  }

  // Melhor estimativa de chegada (hora de parede) + alternativas.
  function etaOf(t, n) {
    const x = t.x, parr = t.parrDate, cands = [];
    if (t.aarr) {
      x.eta = { when: parseTs(t.aarr), src: 'chegada real', real: true };
      x.etaAlt = [];
      x.etaMin = 0; x.etaVsPlan = Math.round((x.eta.when - parr) / MIN);
      return;
    }
    const g = t.gps;
    const te = g && g.eta ? parseTs(g.eta) : null;
    if (te) cands.push({ when: te, src: 'Techis' });
    const je = parseTs(t.earr);
    if (je) cands.push({ when: je, src: 'sistema JMS' });
    if (x.routeEta) cands.push({ when: x.routeEta, src: 'rota (mapa)' });
    const planned = new Date(parr.getTime() + Math.max(0, t.delay || 0) * MIN);
    cands.push({ when: planned, src: t.delay > 0 ? 'plano + atraso' : 'plano' });
    let best = { ...cands[0] };
    if (best.when < n) { best.vencida = true; best.raw = best.when; best.when = new Date(n.getTime()); }
    x.eta = best;
    x.etaAlt = cands.filter((c) => c.src !== best.src);
    x.etaMin = Math.round((best.when - n) / MIN);
    x.etaVsPlan = Math.round(((best.vencida ? best.raw : best.when) - parr) / MIN);
  }

  // ---------- histórico de posições ----------
  let trailTimer = null;
  function recordTrail(t) {
    const g = t.gps; if (!g || !g.ok) return;
    const a = S.trails[t.id] || (S.trails[t.id] = []), last = a[a.length - 1];
    const ts = Date.now();
    if (!last || kmReta(last[1], last[2], g.lat, g.lng) > 0.15 || ts - last[0] > 5 * MIN) {
      a.push([ts, g.lat, g.lng]);
      if (a.length > 700) a.splice(0, a.length - 700);
      if (!S.demo) { clearTimeout(trailTimer); trailTimer = setTimeout(() => store.set({ trails: S.trails }), 1500); }
    }
  }
  // pontos [lat,lng] do caminho já percorrido: trilha da Techis (se vier) ou histórico local
  function trailOf(t) {
    const g = t.gps;
    if (g && g.trilha && g.trilha.length >= 3) return g.trilha.map((p) => [p.lat, p.lng]);
    return (S.trails[t.id] || []).map((p) => [p[1], p[2]]);
  }
  const trailSource = (t) => (t.gps && t.gps.trilha && t.gps.trilha.length >= 3 ? 'Techis' : (S.trails[t.id] || []).length ? 'histórico local' : null);

  // ---------- rastreio Techis ----------
  let gpsRun = 0;
  async function syncGps(onProgress) {
    const c = S.cfg;
    if (!S.A) return { skipped: 'sem dados' };
    // principais em trânsito/carregadas + secundárias assim que ganham veículo ou saem (rastreio acompanha o JMS)
    // TODOS os veículos da relação do dia entram na consulta (inclusive pátio, descarregando e descarregados); secundária só quando já tem veículo ou saída
    const alvo = (S.A.pool || S.A.trips).filter((t) => !t.sec || t.chegou || t.plate || t.adep);
    (S.A.pool || S.A.trips).forEach((t) => { t.semRastreio = !!(t.sec && !t.chegou && !t.plate && !t.adep); });
    if (S.demo) { derive(); return { ok: alvo.filter((t) => t.gps && t.gps.ok).length, total: alvo.length }; }
    const TD = root.TECHIS_DEFAULT || {};   // usuário/senha vazios no que foi salvo → usa o padrão embutido
    if (!c.tUser) c.tUser = TD.user || ''; if (!c.tPass) c.tPass = TD.pass || '';
    if (!c.tUser || !c.tPass || !root.TECHIS) return { skipped: 'Informe usuário e senha da Techis em Ajustes para ver posição no mapa.' };
    const run = ++gpsRun;
    // em trânsito primeiro (são os que aparecem no mapa); resultados vão chegando e o mapa atualiza aos poucos
    alvo.sort((a, b) => (a.status === 'EM TRANSITO' ? 0 : 1) - (b.status === 'EM TRANSITO' ? 0 : 1));
    try { await root.TECHIS.auth({ user: c.tUser, pass: c.tPass }, true); } catch (e) { return { skipped: 'Techis: ' + e.message + ' — sem posição no mapa.' }; }
    await root.TECHIS.sync({ user: c.tUser, pass: c.tPass }, alvo, (n, tot) => { alvo.forEach((t) => { if (t.gps) S.gpsCache[t.id] = t.gps; }); if (run === gpsRun && onProgress) onProgress(n, tot); }, 8);
    alvo.forEach((t) => { if (t.gps) S.gpsCache[t.id] = t.gps; recordTrail(t); });
    S.gpsAt = new Date();
    const ok = alvo.filter((t) => t.gps && t.gps.ok).length;
    S.gpsInfo = { ok, total: alvo.length, erros: alvo.filter((t) => t.gps && t.gps.erro).length };
    derive();
    return S.gpsInfo;
  }

  // ---------- onde o veículo está (cidade/UF) via Mapbox ----------
  const rgKey = (la, lo) => la.toFixed(2) + ',' + lo.toFixed(2);
  async function reverseAll() {
    if (S.demo || !root.MAPBOX_TOKEN || !S.A) return false;
    const falta = {};
    for (const t of (S.A.pool || S.A.trips)) { const g = t.gps; if (g && g.ok && !(rgKey(g.lat, g.lng) in S.rg)) falta[rgKey(g.lat, g.lng)] = g; }
    const lista = Object.entries(falta);
    let mudou = false, i = 0;
    async function w() {
      while (i < lista.length) {
        const [k, g] = lista[i++];
        try {
          const r = await fetch(`https://api.mapbox.com/geocoding/v5/mapbox.places/${g.lng},${g.lat}.json?types=place,locality,district&language=pt&limit=1&access_token=${root.MAPBOX_TOKEN}`);
          if (!r.ok) continue;
          const j = await r.json(), f = j.features && j.features[0];
          if (!f) { S.rg[k] = ''; continue; }
          const reg = (f.context || []).find((c) => /^region/.test(c.id)), uf = reg && reg.short_code ? reg.short_code.replace(/^BR-/, '') : '';
          S.rg[k] = f.text + (uf ? ' · ' + uf : '');
          mudou = true;
        } catch (e) { /* tenta na próxima */ }
      }
    }
    await Promise.all(Array.from({ length: Math.min(4, lista.length) }, w));
    if (mudou) { const ks = Object.keys(S.rg); if (ks.length > 2500) ks.slice(0, ks.length - 2000).forEach((x) => delete S.rg[x]); store.set({ rgeo: S.rg }); }
    return mudou;
  }

  // ---------- rotas (OSRM) ----------
  let osrmActive = 0; const osrmWait = [];
  async function osrmSlot() { if (osrmActive >= 2) await new Promise((r) => osrmWait.push(r)); osrmActive++; }
  function osrmFree() { osrmActive--; const r = osrmWait.shift(); if (r) r(); }
  async function routeFor(t, full) {
    const g = t.gps && t.gps.ok ? t.gps : null, dst = dest();
    if (!g || !dst || !S.cfg.osrm || S.demo || t.chegou) return null;
    const r = S.routes[t.id];
    if (r && !r.pending) {
      const moved = kmReta(r.fromLat, r.fromLng, g.lat, g.lng), age = Date.now() - r.at;
      if (r.fail ? age < 5 * MIN : age < 10 * MIN && moved < 3 && (!full || r.geom)) return r;
    }
    if (r && r.pending) return r.pending;
    const p = (async () => {
      await osrmSlot();
      const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 9000);
      try {
        const url = `https://router.project-osrm.org/route/v1/driving/${g.lng},${g.lat};${dst.lng},${dst.lat}?overview=${full ? 'simplified' : 'false'}&geometries=geojson`;
        const res = await fetch(url, { signal: ctl.signal });
        const j = await res.json();
        if (!res.ok || j.code !== 'Ok' || !j.routes || !j.routes[0]) throw new Error('sem rota');
        const rt = j.routes[0];
        const out = { fromLat: g.lat, fromLng: g.lng, at: Date.now(), km: rt.distance / 1000, durMin: (rt.duration / 60) * 1.25, geom: rt.geometry ? rt.geometry.coordinates.map((c) => [c[1], c[0]]) : null };
        S.routes[t.id] = out;
        return out;
      } catch (e) {
        S.routes[t.id] = { fromLat: g.lat, fromLng: g.lng, at: Date.now(), fail: true };
        return S.routes[t.id];
      } finally { clearTimeout(to); osrmFree(); }
    })();
    S.routes[t.id] = { ...(r || {}), pending: p, fromLat: g.lat, fromLng: g.lng, at: (r && r.at) || 0 };
    return p;
  }
  async function routesForFleet(onEach) {
    if (!S.A) return;
    const alvo = (S.A.pool || S.A.trips).filter((t) => t.status === 'EM TRANSITO' && t.gps && t.gps.ok);
    await Promise.all(alvo.map(async (t) => { await routeFor(t, false); if (onEach) onEach(t); }));
    derive();
  }

  // ---------- geocodificação aproximada de paradas (Nominatim, só para a rota aberta) ----------
  const UFS = new Set('AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' '));
  function stopQuery(name) {
    const m = /^([A-Za-z]{2})[\s\-_/]+(.+)$/.exec(String(name || '').trim());
    if (!m || !UFS.has(m[1].toUpperCase())) return null;
    let city = m[2].replace(/\b(HUB|CD|CTE|DC|BASE|MATRIZ|SC|TO)\b\s*$/i, '').replace(/\s+/g, ' ').trim();
    return city.length > 2 ? `${city}, ${m[1].toUpperCase()}, Brasil` : null;
  }
  let geoChain = Promise.resolve();
  function geocodeStops(t) {
    if (!S.cfg.geo || S.demo) return Promise.resolve(false);
    const falta = t.stops.filter((s) => !(isFinite(s.lat) && isFinite(s.lng)) && String(s.code) !== String(S.cfg.baseCode));
    if (!falta.length) return Promise.resolve(false);
    geoChain = geoChain.then(async () => {
      let mudou = false;
      for (const s of falta) {
        const key = String(s.name || '').toUpperCase();
        if (key in S.geo) continue;
        const q = stopQuery(s.name);
        if (!q) { S.geo[key] = null; continue; }
        try {
          const res = await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=br&accept-language=pt-BR&q=' + encodeURIComponent(q));
          const j = await res.json();
          const la = j[0] ? +j[0].lat : NaN, lo = j[0] ? +j[0].lon : NaN;
          S.geo[key] = inBR(la, lo) ? { lat: la, lng: lo } : null;
          mudou = true;
        } catch (e) { /* tenta de novo na próxima abertura */ }
        await new Promise((r) => setTimeout(r, 1100));
      }
      if (mudou) store.set({ geoCache: S.geo });
      return mudou;
    }).catch(() => false);
    return geoChain;
  }

  root.D = { S, now, load, derive, falhas, syncGps, reverseAll, routeFor, routesForFleet, geocodeStops, trailOf, trailSource, dest, loadCfg, saveCfg, vol, grupo, DEFAULTS, recalcular };
})(typeof globalThis !== 'undefined' ? globalThis : this);
