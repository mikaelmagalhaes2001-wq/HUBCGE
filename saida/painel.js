'use strict';
/* Painel de Saída de veículos (espelha o Painel de Recebimento): KPIs, saídas por hora, pátio de carregamento, janelas, veículo a veículo,
   turnos, destinos, qualidade dos dados. Dados: lista de viagens da origem + rota da viagem (carregamento/lote/lacre) + bipes de carregamento. */
const DEMO = /demo=1/.test(location.search);
if (DEMO && (typeof chrome === 'undefined' || !chrome.storage)) { const m = {}; window.chrome = { storage: { local: { get: async () => ({}), set: async () => {} }, session: { get: async () => ({ token: 'DEMO' }) }, onChanged: { addListener() {} } }, tabs: { query: async () => [] } }; }
const $ = id => document.getElementById(id);
const C = Core, J = JMSX, SX = SAIDAX;
const p2 = n => String(n).padStart(2, '0');
const fmtN = n => Number(n || 0).toLocaleString('pt-BR');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pcs = v => (v == null ? '—' : (v * 100).toFixed(1).replace('.', ',') + '%');
const dur = m => (m == null || isNaN(m) ? '—' : (m > 0 ? '+' : m < 0 ? '−' : '') + (Math.abs(Math.round(m)) >= 60 ? Math.floor(Math.abs(Math.round(m)) / 60) + 'h' + p2(Math.abs(Math.round(m)) % 60) : Math.abs(Math.round(m)) + 'min'));
const span = m => (m == null || isNaN(m) ? '—' : (Math.max(0, Math.round(m)) >= 60 ? Math.floor(Math.max(0, Math.round(m)) / 60) + 'h' + p2(Math.max(0, Math.round(m)) % 60) : Math.max(0, Math.round(m)) + 'min'));
const hm = SX.hm, fmt = SX.fmt;
const pl = (n, a, b) => `${fmtN(n)} ${n === 1 ? a : b}`;
const BR = -3 * 3600e3, wallNow = () => new Date(Date.now() + BR);
const dayStr = d => d.getUTCFullYear() + '-' + p2(d.getUTCMonth() + 1) + '-' + p2(d.getUTCDate());
const opDayStr = d => dayStr(new Date(d.getTime() + 2 * 3600e3)); // dia operacional: o T3 (22:00–06:00) pertence ao dia SEGUINTE; as 22:00 já contam como o dia de amanhã
const janIni = day => addDay(day, -1) + ' 22:00:00', janFim = day => day + ' 21:59:59', naJanela = (pd, day) => { const x = String(pd || '').slice(0, 19); return x >= janIni(day) && x <= janFim(day); };
const addDay = (s, n) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return dayStr(d); };

const CFGK = 'saidaCfg2';
const S = { day: opDayStr(wallNow()), items: null, A: null, scope: 'DIA', tab: 'simples', basis: 'viagens', vmode: 'table', openKpi: null, drawer: null, busy: false, timer: null, err: '',
  cfg: { sc: C.CFG.CGE_COD || '53102', tol: 15, risco: 120, lacre: 30, det: true, gps: true }, gps: new Map(), gpsInfo: null, gpsAt: null, tu: '', tp: '', f: { q: '', status: 'TODAS', atraso: false, risco: false, semveic: false, linha: '' }, quando: null, token: '', ctrl: null, cache: new Map(), snap: new Map(), log: [] };

// ---------- token e chamadas (mesma sessão que o background preenche) ----------
async function lerToken() { const { token: t } = await chrome.storage.session.get(['token']); S.token = C.limparToken(t || ''); return S.token; }
async function fetchJms(url, init) {
  let tabs = []; try { tabs = await chrome.tabs.query({ url: 'https://jmsbr.jtjms-br.com/*' }); } catch (_) {}
  if (!tabs.length) return fetch(url, init);
  if (init.signal && init.signal.aborted) throw new C.Cancelado('Cancelado');
  const { signal, ...ini } = init;
  const [res] = await chrome.scripting.executeScript({ target: { tabId: tabs[0].id }, args: [url, ini], func: async (u, i) => { try { const r = await fetch(u, i); return { status: r.status, ok: r.ok, texto: await r.text() }; } catch (e) { return { erro: String(e) }; } } });
  const r = res && res.result; if (!r) throw new TypeError('sem resposta da aba do JMS'); if (r.erro) throw new TypeError(r.erro);
  return { status: r.status, ok: r.ok, text: async () => r.texto, json: async () => JSON.parse(r.texto) };
}
async function aprendidos() { const { aprendidos: a = {} } = await chrome.storage.session.get('aprendidos'); return { viagem: a['/transportation/tmsShipment/page'] }; }
const num = (v, pad) => { const n = Number(v); return isFinite(n) ? n : pad; };
async function pool(lista, n, fn) { let i = 0; await Promise.all(Array.from({ length: Math.min(n, lista.length) }, async () => { while (i < lista.length) { const k = i++; await fn(lista[k], k); } })); }

// ---------- coleta ----------
function demoItens() {
  const n = new Date(), W0 = Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()), nowM = n.getHours() * 60 + n.getMinutes(), out = [], dests = ['MG CHV', 'MG BHZ', 'MG UDI', 'MG JFA', 'SP GRU'];
  const f = m => { const d = new Date(W0 + m * 60000); return d.getUTCFullYear() + '-' + p2(d.getUTCMonth() + 1) + '-' + p2(d.getUTCDate()) + ' ' + p2(d.getUTCHours()) + ':' + p2(d.getUTCMinutes()) + ':00'; };
  let seq = 1; for (let h = 5; h <= 23; h++) for (let k = 0; k < (h % 3 === 0 ? 2 : 1); k++) {
    const pd = h * 60 + k * 30, d = dests[(h + k) % dests.length], id = 'DKGX2611' + String(1200 + seq).padStart(4, '0') + String(seq++).padStart(3, '0'), atr = (h * 7 + k * 5) % 40 - 8, lote = pd - 60, dur = 100 + (h * 13) % 80;
    const it = { id, name: 'CGE-' + d.slice(3) + '-' + p2(h) + p2(k * 30) + '-' + (1 + (h + k) % 4), dest: d, vclass: 'Carreta', group: 'Carreta', jtype: (h + k) % 5 === 0 ? 4 : 2, plate: 'ABC' + (1000 + seq * 7), driver: 'MOTORISTA ' + seq, carrier: 'TRANSP ' + (seq % 4), qtd: 0, sacas: '', state: 0, mdf: 1, ot: h === 17 ? 10 : null, otr: h === 17 ? 'CGE solicitado ID extra' : '', pdep: f(pd), adep: '', lock: '', ls: '', le: '', batch: p2(Math.floor(lote / 60)) + ':' + p2(lote % 60), scanIni: '', scanFim: '', scanMin: '', pa: f(pd + 30) };
    const ls = lote - dur + 40, le = lote + (atr > 20 ? 25 : 5), lk = le + 8, ad = pd + atr;
    if (nowM > ad + 5 && h < 17) { Object.assign(it, { state: 4, ls: f(ls), le: f(le), lock: f(lk), adep: f(ad), qtd: 900 + (h * 137) % 900, sacas: 120 + h * 3, batida: 40 + (h * 29) % 90, scanMin: dur }); }
    else if (nowM > lk + 5 && h < 20) { Object.assign(it, { state: 2, ls: f(ls), le: f(le), lock: f(lk), qtd: 1100, sacas: 140, batida: 96 }); }
    else if (nowM > ls && h < 22) { Object.assign(it, { state: 2, ls: f(Math.min(ls, nowM - 20)), qtd: 300 + (nowM - ls) * 6, sacas: 40, batida: 25 }); }
    if (it.state === 4 && nowM < ad + 150) { it.state = 3; const f2 = Math.max(0, nowM - ad), cid = ['Sete Lagoas · MG', 'Curvelo · MG', 'Três Marias · MG', 'Pará de Minas · MG'][seq % 4];
      it.gps = { ok: true, lat: -19.5 - (f2 / 150) * 1.2, lng: -44.2 + seq % 5 * 0.1, vel: seq % 7 === 0 ? 0 : 70 + seq % 20, ign: seq % 7 === 0 ? 0 : 1, dt: f(nowM - (seq % 7 === 0 ? 80 : 2)).replace(' ', 'T') + '-03:00', local: 'BR-040, ' + cid, km: Math.max(8, Math.round(260 - f2 * 1.2)), eta: f(nowM + Math.max(15, 220 - f2)).replace(' ', 'T') + '-03:00' }; }
    if (h === 19 && k === 0) it.plate = '', it.driver = '', it.vclass = '';
    if (h === 22) it.state = 5;
    out.push(it); }
  return out;
}
async function coletar() {
  if (S.busy) return;
  if (DEMO) { S.items = demoItens(); S.quando = new Date(); analisar(); detectar(); S.busy = false; render(); return; } S.busy = true; S.err = ''; $('btnRefresh').disabled = true; $('updTxt').textContent = 'atualizando…'; bar(0.02);
  try {
    if (!(await lerToken())) throw new Error('Sem token do JMS. Abra o JMS em outra aba, navegue em qualquer tela e atualize aqui.');
    S.ctrl = new AbortController();
    const ap = await aprendidos(), op = { aprendidos: ap, signal: S.ctrl.signal, fetch: fetchJms, log() {}, pausa: 120 };
    const regs = await new C.SaidaListaApi(token0(), { ...op, aoPagina: (n, t) => bar(0.02 + 0.1 * n / (t || 1)) }).lote({ startCode: S.cfg.sc, ini: janIni(S.day), fim: janFim(S.day) });
    const vistos = new Set(), lista = regs.filter(r => (vistos.has(r.shipmentNo) ? false : vistos.add(r.shipmentNo)));
    // no dia de hoje: viagem de FORA da janela (ex.: sai depois das 22h ou amanhã) que já está sendo carregada ou lacrada no pátio também aparece
    const HOJE = S.day === opDayStr(wallNow()), fimExtra = HOJE ? addDay(S.day, 1) + ' 23:59:59' : janFim(S.day);
    const abertaNoPatio = r => HOJE && [3, 4, 5].indexOf(Number(r.shipmentState)) < 0 && !r.actualDepartureTime && !r.unlockTime && !r.actualUnlockTime && (Number(r.shipmentState) === 2 || Number(r.scanMainWaybillNum) > 0 || !!r.loadStartTime || !!r.lockTime || !!r.actuallockTime);
    // rotas que PASSAM pelo SC (ex.: origem → SC → destino): o JMS só as devolve no filtro por origem se saírem daqui; aqui buscamos pela parada
    S.passam = 0; S.falhas = 0;
    try {
      const dI = new Date(S.day + 'T00:00:00Z'); dI.setUTCDate(dI.getUTCDate() - 3);
      const todas = await new C.SaidaListaApi(token0(), op).lote({ startCode: '', ini: dI.toISOString().slice(0, 10) + ' 00:00:00', fim: fimExtra });
      for (const r of todas) if (String(r.startCode) === String(S.cfg.sc) && !vistos.has(r.shipmentNo) && abertaNoPatio(r)) { vistos.add(r.shipmentNo); lista.push({ ...r, _fora: true }); }
      const cand = todas.filter(r => !vistos.has(r.shipmentNo) && String(r.startCode) !== String(S.cfg.sc) && String(r.endCode) !== String(S.cfg.sc) && Number(r.shipmentState) !== 5).slice(0, 150);
      await pool(cand, 4, async (r) => {
        try {
          const d = await new C.SaidaDetalheApi(token0(), op).pagina(r.shipmentNo, 1);
          const sh = d.shipmentDetail || {}, ps = (sh.tmsShipmentStopVOList || []).slice().sort((a, b) => (a.sortNum || 0) - (b.sortNum || 0));
          const i = ps.findIndex(x => String(x.networkCode) === String(S.cfg.sc));
          if (i < 0 || i === ps.length - 1) return;
          const o = ps[i], pd = o.plannedDepartureTime || '';
          const fora = !naJanela(pd, S.day);
          if (fora && !(HOJE && Number(r.shipmentState) !== 4 && o.loadStartTime && !o.actualDepartureTime && !(ps[i + 1] || {}).unlockTime)) return;
          vistos.add(r.shipmentNo); S.passam++;
          lista.push({ ...r, plannedDepartureTime: pd, actualDepartureTime: o.actualDepartureTime || '', actuallockTime: o.lockTime || '', endName: (ps[i + 1] || {}).networkName || r.endName, shipmentName: r.shipmentName, _passa: true, _fora: fora });
        } catch (e) { if (e instanceof C.TokenInvalido || e instanceof C.Cancelado) throw e; S.falhas++; }
      });
    } catch (e) { if (e instanceof C.TokenInvalido || e instanceof C.Cancelado) throw e; S.falhas++; }
    // rotas SECUNDÁRIAS (SRTR…) que saem do SC: tela "Consulta de Viagens Secundárias" (POST tmsBranchTrackingDetail/page); o filtro final é por unidade de origem = SC
    S.sec = 0; S.secErro = '';
    try {
      const secUrl = 'https://gw.jtjms-br.com/transportation/tmsBranchTrackingDetail/page', pagSec = async (comSc) => {
        const acc = [];
        for (let pg = 1; pg <= 40; pg++) {
          const res = await fetchJms(secUrl, { method: 'POST', headers: { authToken: token0(), lang: 'PT', langType: 'PT', timezone: 'GMT-0300', routeName: 'brancTaskTrackSearch', 'Content-Type': 'application/json;charset=utf-8' }, signal: S.ctrl.signal,
            body: JSON.stringify(Object.assign({ current: pg, size: 100, startDepartureTime: HOJE ? addDay(S.day, -2) + ' 00:00:00' : janIni(S.day), endDepartureTime: fimExtra, countryId: '1' }, comSc ? { startCode: String(S.cfg.sc) } : {})) });
          const j = await res.json(); if (j.code !== 1) throw new Error(j.msg || ('código ' + j.code));
          const d = j.data || {}, rs = d.records || d.list || (Array.isArray(d) ? d : []); acc.push(...rs);
          if (rs.length < 100 || (d.pages && pg >= d.pages)) break;
          await new Promise(r => setTimeout(r, 120));
        }
        return acc;
      };
      let recs = await pagSec(true); if (!recs.some(r => String(r.startCode) === String(S.cfg.sc))) recs = await pagSec(false);
      for (const r of recs) {
        if (String(r.startCode) !== String(S.cfg.sc) || vistos.has(r.shipmentNo)) continue;
        const noDia = naJanela(r.plannedDepartureTime, S.day);
        if (!noDia && !abertaNoPatio(r)) continue;
        vistos.add(r.shipmentNo); S.sec++;
        lista.push({ shipmentNo: r.shipmentNo, shipmentName: r.shipmentName || r.lineName, endName: r.endName, vehicleTypegroup: r.vehicleTypegroup, vehicleClassName: r.vehicleClassName || r.vehicleTypeName, plateNumber: r.plateNumber, driverName: r.driverName, carrierName: r.carrierName,
          scanMainWaybillNum: r.scanMainWaybillNum, startCode: r.startCode, endCode: r.endCode, shipmentState: r.shipmentState, mdfENum: r.mdfENum, overtimeType: r.overtimeType, overtimeReasons: r.overtimeReasons, plannedDepartureTime: r.plannedDepartureTime, actualDepartureTime: r.actualDepartureTime || r.appDepartureTime || '',
          actuallockTime: r.lockTime || r.actuallockTime || '', appTrackDepartureTime: r.appDepartureTime || '', plannedArrivalTime: r.plannedArrivalTime, startSignTime: r.startSignTime, loadStartTime: r.loadStartTime, unloadStartTime: r.unloadStartTime, unlockTime: r.unlockTime, actualArrivalTime: r.actualArrivalTime, startName: r.startName, _sec: true, _fora: !noDia });
      }
    } catch (e) { if (e instanceof C.TokenInvalido || e instanceof C.Cancelado) throw e; S.secErro = e.message; }
    const itens = lista.map(r => ({ raw: r, sec: !!r._sec, linha: r._sec ? 'Secundária' : 'Principal', passa: !!r._passa, id: r.shipmentNo, name: r.shipmentName || '', dest: r.endName || '', vclass: r.vehicleClassName || '', group: r.vehicleTypegroup || '', plate: r.plateNumber || '', driver: r.driverName || '', carrier: r.carrierName || '',
      qtd: r._passa ? 0 : num(r.scanMainWaybillNum, 0), sacas: '', jtype: r.shipmentType != null ? r.shipmentType : null, jtrans: r.transportType != null ? r.transportType : null, startCode: r.startCode, endCode: r.endCode, state: r.shipmentState, mdf: r.mdfENum, ot: r.overtimeType, otr: r.overtimeReasons, pdep: r.plannedDepartureTime, adep: r.actualDepartureTime, lock: r.actuallockTime, ls: r._sec ? (r.loadStartTime || '') : '', le: '', batch: '', appDep: r.appTrackDepartureTime, scanIni: '', scanFim: '', scanMin: '', pa: r.plannedArrivalTime,
      foraJanela: !!r._fora, startName: r.startName || '', checkin: r._passa ? '' : (r.startSignTime || ''), ole: '', destCod: '', dUnl: r._sec ? (r.unlockTime || '') : '', dDesc: r._sec ? (r.unloadStartTime || '') : '', dArr: r._sec ? (r.actualArrivalTime || '') : '', seloNum: '', seloPor: '', bip: null }));
    S.falhas = 0;
    if (S.cfg.det) {
      const alvo = itens.filter(x => Number(x.state) !== 5 && !usarCache(x));
      await pool(alvo, 4, async (it, k) => {
        bar(0.12 + 0.85 * k / Math.max(1, alvo.length));
        const falha = e => { if (e instanceof C.TokenInvalido || e instanceof C.Cancelado) throw e; S.falhas++; };
        const base = String(S.cfg.sc), api = (caminho, rota) => new C.SaidaGetApi(token0(), caminho, rota, op);
        if (!it.sec) try {
          const d = await new C.SaidaDetalheApi(token0(), op).pagina(it.id, 1);
          const sh = d.shipmentDetail || {};
          SX.aplicarParadas(it, sh.tmsShipmentStopVOList, base);
          it.plate = it.plate || sh.plateNumber || ''; it.driver = it.driver || sh.driverName || ''; it.carrier = it.carrier || sh.carrierName || ''; it.vclass = it.vclass || sh.vehicleClassName || '';
        } catch (e) { falha(e); }
        try {
          const cg = it.sec ? await api('tmsBranchTrackingDetail/loading/scan/list', 'brancTaskTrackSearchView').pagina(it.id, 1) : await new C.SaidaCargaApi(token0(), op).pagina(it.id, 1);
          SX.aplicarCarga(it, cg, base);
        } catch (e) { falha(e); }
        if (it.sec) try {   // registro de operações da secundária: 装车 = último bipe de carga na origem
          const ops = await api('tmsBranchTrackingDetail/operate/record/list', 'brancTaskTrackSearchView').pagina(it.id, 1);
          const carga = (Array.isArray(ops) ? ops : []).filter(x => x.operationalType === '装车' && String(x.siteCode) === base).map(x => x.operationalTime).sort().pop();
          if (carga) it.le = carga;
        } catch (e) { falha(e); }
        const saiuJa = it.adep || it.appDep || it.dUnl || it.dDesc || it.dArr || Number(it.state) === 3;
        // veículo no pátio sem lacre: só o bipe a bipe diz se ainda está carregando (o resumo do JMS chega atrasado)
        if (!saiuJa && !it.lock && (it.ls || it.qtd > 0 || Number(it.state) === 2)) try {
          SX.aplicarBipes(it, SX.resumirBipes(await C.saidaBipesViagem(token0(), base, it.id, it.sec, op), agoraParede()));
        } catch (e) { falha(e); it.bip = { erro: String(e && e.message || e) }; }
        if (it.lock) try {
          const sl = await api(it.sec ? 'tmsBranchTrackingDetail/locking/scan/page' : 'trackingDeatil/locking/scan/page', it.sec ? 'brancTaskTrackSearchView' : 'monitoringSearchView').pagina(it.id, 1);
          SX.aplicarSelo(it, (sl && (sl.records || sl)) || [], it.baseNome || it.startName || '');
        } catch (e) { falha(e); }
      });
    }
    try { await carregarHistorico(op); } catch (e) { if (e instanceof C.TokenInvalido || e instanceof C.Cancelado) throw e; S.histErro = e.message; }
    itens.forEach(guardarCache);
    S.items = itens; S.quando = new Date(); analisar(); detectar(); bar(1);
    render(); if (window.PISOUI) window.PISOUI.auto(); await rastrear();
  } catch (e) {
    S.err = e instanceof C.TokenInvalido ? 'O JMS recusou o token (' + e.message + '). Recarregue a aba do JMS e atualize aqui.' : (e instanceof C.Cancelado ? '' : e.message);
  } finally { S.busy = false; S.ctrl = null; $('btnRefresh').disabled = false; render(); setTimeout(() => bar(0), 600); }
}
const token0 = () => S.token;
/* chamado pela leitura ao vivo (carga-aovivo.js): os cartões e a tabela usam os mesmos bipes, sem esperar a coleta completa */
window.PAINELSAIDA = { aplicarVivo(cargas, situacoes) {
  if (!S.items || S.busy || S.day !== opDayStr(wallNow())) return false;
  let mudou = false; const agora = agoraParede();
  for (const it of S.items) {
    const regs = cargas.get(it.id), s = situacoes.get(it.id);
    const antes = [it.bip && it.bip.remessas, it.bip && it.bip.fim, it.lock, it.adep, it.ole, it.dArr].join('|');
    if (s) { if (s.lacre && !it.lock) it.lock = s.lacre; if (s.saiu && !it.adep) it.adep = s.saiu; if (s.fimCarga) it.ole = s.fimCarga; if (s.chegouDestino && !it.dArr) it.dArr = s.chegouDestino; }
    if (regs && regs.length) SX.aplicarBipes(it, SX.resumirBipes({ regs: regs.map(r => ({ billCode: r[0], scanTime: r[1], packageCode: r[4] })), total: regs.length }, agora));
    if (antes !== [it.bip && it.bip.remessas, it.bip && it.bip.fim, it.lock, it.adep, it.ole, it.dArr].join('|')) mudou = true;
  }
  if (mudou) { analisar(); render(); }
  return mudou;
} };
// viagens que saíram da base nos últimos 10 dias: base das estimativas de carga e de horário (relê a cada 30 min)
async function carregarHistorico(op) {
  const sc = String(S.cfg.sc), chaveH = sc + '|' + S.day;
  if (S.histChave === chaveH && Date.now() - S.histEm < 30 * 60000) return;
  const ini = addDay(S.day, -10) + ' 00:00:00', fim = janFim(S.day);
  const rows = (await new C.SaidaListaApi(token0(), op).lote({ startCode: sc, ini, fim })).map(r => ({ r, sec: false }));
  for (let pg = 1; pg <= 40; pg++) {
    const res = await fetchJms('https://gw.jtjms-br.com/transportation/tmsBranchTrackingDetail/page', { method: 'POST', headers: { authToken: token0(), lang: 'PT', langType: 'PT', timezone: 'GMT-0300', routeName: 'brancTaskTrackSearch', 'Content-Type': 'application/json;charset=utf-8' }, signal: S.ctrl.signal,
      body: JSON.stringify({ current: pg, size: 100, startDepartureTime: ini, endDepartureTime: fim, countryId: '1', startCode: sc }) });
    const j = await res.json(); if (j.code !== 1) throw new Error(j.msg || ('código ' + j.code));
    const rs = (j.data && j.data.records) || []; rs.forEach(r => { if (String(r.startCode) === sc) rows.push({ r, sec: true }); }); if (rs.length < 100) break;
  }
  S.histPrep = PISOX.historicoLinhas(rows.filter(x => Number(x.r.shipmentState) !== 5).map(({ r }) => ({ id: r.shipmentNo, linha: r.shipmentName || r.lineName, destino: r.endName, pdep: r.plannedDepartureTime, adep: r.actualDepartureTime || r.appDepartureTime, lock: r.actuallockTime || r.lockTime, qtd: Number(r.scanMainWaybillNum) || 0 })));
  S.histChave = chaveH; S.histEm = Date.now(); S.histErro = '';
}
// estimativa em roxo (nunca se mistura com o número real)
const estTag = (t, curto) => (t.volPrevEst ? `<b class="est" title="${esc(t.volPrevSrc)}">~${fmtN(t.volPrev)}</b>${curto ? '' : `<small class="est">${esc(estFonte(t))}</small>`}` : '');
const estFonte = t => (t.estCarga ? (t.estCarga.fonte === 'piso' ? (t.qtd ? 'carregado + piso' : 'pelo piso da rota') : t.estCarga.fonte === 'histórico' ? 'histórico (rota sem piso)' : 'já bipado') : 'estimativa');
// ---------- rastreio (Techis): onde o veículo está, velocidade, km que faltam e chegada prevista ----------
function aplicarGps() { (S.items || []).forEach(it => { const g = S.gps.get(it.id); if (g) it.gps = g; else delete it.gps; }); }
async function rastrear() {
  if (!S.cfg.gps || !S.items || !window.TECHIS) { aplicarGps(); analisar(); return; }
  const alvo = S.items.filter(it => it.adep && Number(it.state) !== 4 && Number(it.state) !== 5 && it.id);
  if (!alvo.length) { S.gpsInfo = { ok: 0, total: 0 }; aplicarGps(); analisar(); render(); return; }
  try {
    const cred = { user: S.tu || (window.TECHIS_DEFAULT || {}).user || '', pass: S.tp || (window.TECHIS_DEFAULT || {}).pass || '' };
    const lote = alvo.map(it => ({ id: it.id, name: it.name }));
    await window.TECHIS.sync(cred, lote, null, 4);
    lote.forEach(t => { if (t.gps) S.gps.set(t.id, t.gps); });
    S.gpsAt = new Date(); const ok = lote.filter(t => t.gps && t.gps.ok).length;
    S.gpsInfo = { ok, total: lote.length, erro: lote.filter(t => t.gps && t.gps.erro).length, msg: '' };
    console.debug('[Saída] Techis:', ok, 'de', lote.length, 'veículos com posição');
  } catch (e) { S.gpsInfo = { ok: 0, total: alvo.length, msg: e.message }; console.warn('[Saída] Techis:', e.message); }
  aplicarGps(); analisar(); render();
}
// viagem concluída (saiu, com carregamento e lacre registrados) não muda mais: o detalhe fica em cache e as próximas atualizações só relêem o que está vivo
const DET = ['ole', 'checkin', 'destCod', 'dUnl', 'dDesc', 'dArr', 'seloNum', 'seloPor', 'passa', 'baseNome', 'ls', 'le', 'batch', 'lock', 'adep', 'appDep', 'plate', 'driver', 'carrier', 'vclass', 'qtd', 'sacas', 'batida', 'scanIni', 'scanFim', 'scanMin'];
function guardarCache(it) { if (Number(it.state) === 4 && it.adep && it.lock && it.le && (it.dUnl || it.dArr) && S.cfg.det) S.cache.set(S.day + '|' + it.id, Object.fromEntries(DET.map(k => [k, it[k]]))); }
function usarCache(it) { const c = S.cache.get(S.day + '|' + it.id); if (!c || Number(it.state) !== 4) return false; Object.assign(it, c); return true; }
// ---------- atividade ao vivo: o que mudou desde a última atualização ----------
function toast(ic, texto, id) {
  const box = $('toasts'); if (!box) return; const el = document.createElement('button'); el.className = 'toast'; el.innerHTML = `<span>${ic}</span><div>${esc(texto)}</div>`;
  el.onclick = () => { el.remove(); if (id) openDrawer(id); }; box.appendChild(el); setTimeout(() => el.remove(), 9000); while (box.children.length > 4) box.firstChild.remove();
}
function detectar() {
  const nova = new Map(); const ev = [];
  S.A.L.forEach(t => { nova.set(t.id, { st: t.status, nv: t.nivel, at: t.atrasada, ps: t.prevAtraso != null && t.prevAtraso > S.cfg.tol }); const a = S.snap.get(t.id); if (!a || !S.snap.size) return;
    if (a.st !== t.status) ev.push(['🚚', `${t.name} (${hm(t.pdT)}): ${a.st.toLowerCase()} → ${t.status.toLowerCase()}`, t.id, t.status === 'EM TRÂNSITO' || t.status === 'NO DESTINO' || t.status === 'CARGA PARADA']);
    if (t.nivel === 'ALTO' && a.nv !== 'ALTO') ev.push(['🔴', `${t.name} (${hm(t.pdT)}) entrou em risco alto: ${t.riscos.filter(r => r.sev === 'alto')[0] ? t.riscos.filter(r => r.sev === 'alto')[0].m : ''}`, t.id, true]);
    else if (t.atrasada && !a.at && !t.saiu) ev.push(['⏰', `${t.name} passou da tolerância de saída (${dur(t.saidaAtraso)})`, t.id, true]);
    else if (t.prevAtraso != null && t.prevAtraso > S.cfg.tol && !a.ps && !t.atrasada) ev.push(['🔮', `${t.name}: previsão de saída ${hm(t.prevSaida)} (${dur(t.prevAtraso)} vs plano)`, t.id, false]); });
  S.snap.forEach((v, id) => { if (!nova.has(id)) ev.push(['🗑', `Viagem ${id} saiu da lista do JMS`, id, false]); });
  const agora = new Date(), hh = `${p2(agora.getHours())}:${p2(agora.getMinutes())}`;
  ev.forEach(([ic, tx, id, avisa]) => { S.log.unshift({ ic, tx, id, at: hh }); if (avisa) toast(ic, tx, id); }); S.log = S.log.slice(0, 40); S.snap = nova;
  const altos = S.A.L.filter(t => !t.cancel && t.nivel === 'ALTO').length; document.title = (altos ? `(${altos}) ` : '') + 'Painel de Saída · JMS';
}
function renderRota() {
  const l = ativas(lista()).filter(t => t.fase === 'A caminho').sort((a, b) => (a.etaT || Infinity) - (b.etaT || Infinity));
  const gi = S.gpsInfo, aviso = S.cfg.gps === false ? 'Rastreio desligado nos Ajustes: o horário de chegada vem do plano do JMS.' : gi && gi.msg ? 'Techis indisponível: ' + gi.msg + ' — chegada estimada pelo plano do JMS.' : gi && gi.total && !gi.ok ? 'Nenhum veículo localizado na Techis.' : '';
  $('rotaSub').textContent = S.gpsAt ? `posição Techis às ${p2(S.gpsAt.getHours())}:${p2(S.gpsAt.getMinutes())} · ${pl(l.length, 'veículo', 'veículos')} em trânsito` : 'veículos que já saíram da base: onde estão e quando chegam';
  $('rota').innerHTML = (aviso ? `<div class="note">${esc(aviso)}</div>` : '') + (l.length ? `<div class="twrap" style="max-height:360px"><table class="stt" style="margin:0"><tr><th style="text-align:left">Viagem</th><th>Placa</th><th>Saiu</th><th style="text-align:left">Onde está</th><th>Chega</th><th>Km</th></tr>${l.map(t => `<tr class="r ${t.cancel ? 'cx' : t.atrasada ? 'lt' : t.saiu ? 'ok' : ''}" data-id="${esc(t.id)}"><td><b>${esc(t.name)}</b><br><small>${esc(t.id)} · ${esc(t.dest)}</small></td><td>${esc(t.plate || '—')}</td><td class="n">${hm(t.adT)}<br><small>${dur(t.saidaAtraso)}</small></td><td style="text-align:left">${ondeCell(t)}</td><td class="n">${chegaCell(t)}</td><td class="n">${t.gpsOk && t.gps.km != null ? fmtN(Math.round(t.gps.km)) : '—'}</td></tr>`).join('')}</table></div>` : '<div class="empty">Nenhum veículo em trânsito agora.</div>');
}
function renderAtividade() {
  $('atividade').innerHTML = S.log.length ? `<div class="al">${S.log.map(e => `<button class="ali" data-id="${esc(e.id)}"><span class="ic">${e.ic}</span><div><b>${esc(e.tx)}</b><small>${e.at}</small></div></button>`).join('')}</div>` : '<div class="empty">Nenhuma mudança desde que o painel abriu.<br><small>Quando uma viagem muda de situação, entra em risco ou passa da tolerância, aparece aqui e como aviso.</small></div>';
}
function bar(p) { $('refBarI').style.width = Math.round(p * 100) + '%'; }
const agoraParede = () => { const n = wallNow(); return Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate(), n.getUTCHours(), n.getUTCMinutes(), n.getUTCSeconds()); };
function analisar() {
  if (!S.items) return;
  const a = SX.analisar(S.items, { histPrep: S.histPrep || null, pisoEst: window.PISOUI ? window.PISOUI.estimativasPorId() : null, janelaIni: SX.W(janIni(S.day)), tol: S.cfg.tol, riscoMin: S.cfg.risco, lacreMax: S.cfg.lacre, agora: Date.UTC(wallNow().getUTCFullYear(), wallNow().getUTCMonth(), wallNow().getUTCDate(), wallNow().getUTCHours(), wallNow().getUTCMinutes(), wallNow().getUTCSeconds()) });
  S.A = a;
}
const lista = () => (S.A ? S.A.L.filter(t => S.scope === 'DIA' || t.turno === S.scope) : []);
const ativas = l => l.filter(t => !t.cancel);

// ---------- peças de UI ----------
const SCOPE_TXT = { DIA: 'Dia todo', T1: 'Turno T1', T2: 'Turno T2', T3: 'Turno T3' }, SCOPE_J = { T1: '06:00–14:00', T2: '14:01–22:20', T3: '22:00 (dia anterior)–05:59' };
function renderScopes() {
  $('scopes').innerHTML = ['DIA', 'T1', 'T2', 'T3'].map(k => { const l = S.A ? S.A.L.filter(t => k === 'DIA' || t.turno === k) : [], at = ativas(l);
    return `<button class="sc ${S.scope === k ? 'on' : ''}" data-s="${k}"><b>${SCOPE_TXT[k]}</b><small>${k === 'DIA' ? pl(at.length, 'viagem', 'viagens') : SCOPE_J[k] + ' · ' + pl(at.length, 'viagem', 'viagens')} · ${fmtN(at.reduce((s, t) => s + t.qtd, 0))} remessas</small></button>`; }).join('');
}
const CLS_ST = { 'NÃO INICIADA': 's-sem', 'AGUARDANDO': 's-aguardando', 'CARREGANDO': 's-carregando', 'CARGA PARADA': 's-parada', 'CARREGADA': 's-carregada', 'CARREGADA LACRADA': 's-lacrada', 'EM TRÂNSITO': 's-transito', 'NO DESTINO': 's-saiu', 'CANCELADA': 's-cancel' };
const emCarga = t => t.status === 'CARREGANDO' || t.status === 'CARGA PARADA';
const carregadaSemLacre = t => t.status === 'CARREGADA';
const lacrada = t => t.status === 'CARREGADA LACRADA';
const semCarga = t => t.status === 'NÃO INICIADA' || t.status === 'AGUARDANDO';
const badgeCls = t => (t.cancel ? 's-cancel' : t.atrasada && (t.saiu || semCarga(t)) ? 's-atraso' : CLS_ST[t.status] || 's-sem');
const LBL = t => (t.atrasada ? t.status + (t.saiu ? ' · ATRASOU' : ' · ATRASADA') : t.status);
const rk = n => `<span class="rk ${n === 'ALTO' ? 'alto' : n === 'MÉDIO' ? 'medio' : n === 'BAIXO' ? 'baixo' : ''}">${esc(n)}</span>`;
const bipTxt = t => fmtN(t.qtd) + ' bipadas' + (t.ubT != null ? ' · último ' + hm(t.ubT) : '') + (t.status === 'CARGA PARADA' ? ' · parada há ' + span(t.paradoMin) : t.bip && !t.bip.erro ? ' · ' + fmtN(t.bip.u15) + ' em 15 min' : '');
const pcCarga = t => (t.pctCarga == null ? (emCarga(t) ? 'em aberto' : '—') : t.pctCarga + '%');
const pcBar = t => (!t.cancel && emCarga(t) ? `<small class="${t.status === 'CARGA PARADA' ? 'bad' : ''}" title="${esc(t.prova)}">${esc(bipTxt(t))}</small>` : t.cancel || t.pctCarga == null ? '<span class="mut">—</span>' : `<div class="pcb" title="${t.pctBase === 'volume' ? 'estimado: remessas bipadas ÷ ' + fmtN(t.volEsp) + ' (volume típico da linha hoje)' : t.pctBase === 'tempo' ? 'estimado pelo tempo de carga típico de hoje' : t.pctBase === 'concluído' ? 'carregamento encerrado' : 'não iniciado'}"><i style="width:${t.pctCarga}%"></i><b>${t.pctCarga}%${t.pctBase === 'volume' || t.pctBase === 'tempo' ? '*' : ''}</b></div>`);
const velTxt = g => (g && g.vel != null ? Math.round(g.vel) + ' km/h' + (g.ign === 0 ? ' · ign. off' : '') : '');
const ondeCell = t => (t.cancel ? '—' : `<b>${esc(t.onde || '—')}</b>${t.fase === 'A caminho' && t.gpsOk ? `<br><small>${esc(velTxt(t.gps))}${t.gps && t.gps.km != null ? ' · ' + fmtN(Math.round(t.gps.km)) + ' km p/ chegar' : ''}</small>` : ''}`);
const chegaCell = t => (t.etaT == null ? (t.fase === 'Concluída' ? '<span class="ok">concluída</span>' : '—') : `<b class="${t.atrasoChegada > S.cfg.tol ? 'bad' : ''}">${hm(t.etaT)}</b><br><small>${t.chegaMin >= 0 ? 'em ' + span(t.chegaMin) : 'há ' + span(-t.chegaMin)}${t.atrasoChegada != null ? ' · ' + dur(t.atrasoChegada) + ' vs plano' : ''}</small>`);
const cdown = t => (t.faltaMin == null ? '' : t.faltaMin > 0 ? 'em ' + span(t.faltaMin) : 'há ' + span(-t.faltaMin));

function kpiBtn(key, cls, label, big, unit, s, s2, mini) {
  return `<button class="kpi ${cls} ${S.openKpi === key ? 'sel' : ''}" data-k="${key}"><div class="l">${label}</div><div class="big"><b>${big}</b><em>${unit || ''}</em></div><div class="s">${s || ''}</div>${s2 ? `<div class="s2">${s2}</div>` : ''}${mini != null ? `<div class="mini"><i style="width:${Math.min(100, mini)}%"></i></div>` : ''}</button>`;
}
function kpiPred() {
  return { vol: t => !t.cancel, saiu: t => t.saiu && !t.cancel, carga: t => t.status === 'CARREGANDO', parada: t => t.status === 'CARGA PARADA', lacr: t => lacrada(t) || carregadaSemLacre(t), sem: t => semCarga(t), pont: t => t.saiu && !t.cancel, atras: t => t.atrasada && !t.cancel,
    sacas: t => (t.sacas > 0 || SX.quebra(t).batidos > 0) && !t.cancel, risco: t => t.nivel === 'ALTO', prev: t => !t.saiu && !t.cancel, rota: t => t.fase === 'A caminho' && !t.cancel, prox: t => !t.saiu && !t.cancel, atrmed: t => t.atrasada && !t.cancel, lote: t => !t.cancel && t.fechaAtraso != null && t.fechaAtraso > 0, veic: t => !t.cancel && (!t.plate || !t.driver), cargamed: t => !t.cancel && t.cargaMin != null, canc: t => t.cancel };
}
function renderKpis() {
  const l = lista(), at = ativas(l), R = SX.resumoGrupo(l), tol = S.cfg.tol;
  const por = f => at.filter(f), car = por(t => t.status === 'CARREGANDO'), parada = por(t => t.status === 'CARGA PARADA'), lac = por(t => lacrada(t) || carregadaSemLacre(t)), sem = por(semCarga), saiu = por(t => t.saiu);
  const sum = a => a.reduce((s, t) => s + t.qtd, 0), pend = at.filter(t => !t.saiu).sort((a, b) => (a.pdT || 0) - (b.pdT || 0)), prox = pend.find(t => t.faltaMin != null && t.faltaMin > -tol) || pend[0];
  const rota = at.filter(t => t.fase === 'A caminho'), alto = at.filter(t => t.nivel === 'ALTO'), atr = at.filter(t => t.atrasada), semV = at.filter(t => !t.plate), semM = at.filter(t => t.plate && !t.driver);
  const pont = R.pctNoH, pcls = pont == null ? '' : pont >= 0.9 ? 'k-good' : pont >= 0.7 ? 'k-mid' : 'k-bad';
  const cm = SX.resumoGrupo(l).cargaMed, prod = (() => { const v = at.map(t => t.prod).filter(x => x != null); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; })();
  $('kpis').innerHTML = [
    kpiBtn('vol', 'k-vol', 'Viagens planejadas', fmtN(at.length), 'viagens', `${fmtN(sum(at))} remessas carregadas`, R.canc ? `${pl(R.canc, 'cancelada', 'canceladas')}` : 'nenhuma cancelada', null),
    kpiBtn('saiu', 'k-desc', 'Já saíram', fmtN(saiu.length), 'viagens', `${fmtN(sum(saiu))} remessas · <b>${pcs(at.length ? saiu.length / at.length : null)}</b> do planejado`, '', at.length ? saiu.length / at.length * 100 : 0),
    kpiBtn('carga', 'k-carga', 'Carregando', fmtN(car.length), 'viagens', `${fmtN(sum(car))} remessas bipadas`, car.length ? `mais antiga: início ${hm(Math.min(...car.map(t => t.lsT || Infinity)).valueOf())}` : '', null),
    kpiBtn('parada', parada.length ? 'k-mid' : 'k-good', 'Carga parada (sem lacre)', fmtN(parada.length), 'viagens', 'sem bipe há mais de 30 min e sem fechamento no JMS', parada.length ? `maior parada ${span(Math.max(...parada.map(t => t.paradoMin || 0)))}` : '', null),
    kpiBtn('lacr', 'k-patio', 'Carregadas, aguardando saída', fmtN(lac.length), 'viagens', `${fmtN(sum(lac))} remessas`, lac.length ? `maior espera ${span(Math.max(...lac.map(t => t.esperaMin || 0)))}` : '', null),
    kpiBtn('sem', 'k-pend', 'Sem carregamento', fmtN(sem.length), 'viagens', `${fmtN(sem.filter(t => t.status === 'AGUARDANDO').length)} aguardando com check-in · ${fmtN(sem.filter(t => t.status === 'NÃO INICIADA').length)} não iniciadas`, sem.length ? `${fmtN(sem.filter(t => t.faltaMin != null && t.faltaMin <= S.cfg.risco).length)} saem em até ${span(S.cfg.risco)}` : '', null),
    kpiBtn('pont', pcls, 'Pontualidade de saída', pont == null ? '—' : pcs(pont), '', `${fmtN(R.noH)} de ${fmtN(R.saiu)} saíram no horário`, `tolerância ${tol} min`, pont == null ? null : pont * 100),
    kpiBtn('atras', atr.length ? 'k-bad' : 'k-good', 'Saída atrasada', fmtN(atr.length), 'viagens', `já saíram ${fmtN(R.atrSaiu)} · ainda no pátio ${fmtN(R.atrNao)}`, atr.length ? `máximo ${dur(R.atrMax)}` : 'nenhuma acima da tolerância', null),
    kpiBtn('risco', alto.length ? 'k-bad' : 'k-good', 'Risco alto', fmtN(alto.length), alto.length === 1 ? 'viagem' : 'viagens', alto.length ? `${fmtN(sum(alto))} remessas em risco` : 'nenhuma viagem em risco alto', `${fmtN(at.filter(t => t.nivel === 'MÉDIO').length)} em risco médio`, null),
    kpiBtn('prox', prox && prox.faltaMin != null && prox.faltaMin <= 0 ? 'k-bad' : 'k-blue', 'Próxima saída', prox ? hm(prox.pdT) : '—', '', prox ? `${cdown(prox)} · ${fmtN(prox.qtd)} remessas` : 'todas já saíram', prox ? `${esc(prox.name)}<br>${esc(prox.status)}${prox.plate ? ' · ' + esc(prox.plate) : ' · sem veículo'}` : ''),
    kpiBtn('atrmed', R.atrMed > tol ? 'k-bad' : 'k-good', 'Atraso médio de saída', R.atrMed ? dur(R.atrMed) : '0min', '', `entre ${pl(atr.length, 'viagem atrasada', 'viagens atrasadas')}`, '', null),
    kpiBtn('lote', R.fecha ? 'k-mid' : 'k-good', 'Lote fechado fora do horário', fmtN(R.fecha), 'viagens', R.fechaMed != null ? `fechamento médio ${dur(R.fechaMed)} vs lote` : 'sem dado de lote', '', null),
    kpiBtn('veic', semV.length ? 'k-bad' : 'k-good', 'Sem veículo / motorista', `${fmtN(semV.length)} / ${fmtN(semM.length)}`, '', `${pl(semV.length, 'viagem sem placa', 'viagens sem placa')}`, `${pl(semM.length, 'com placa sem motorista', 'com placa sem motorista')}`, null),
    kpiBtn('prev', (() => { const pv = pend.filter(t => t.prevAtraso != null && t.prevAtraso > tol); return pv.length ? 'k-mid' : 'k-good'; })(), 'Previsão de término das saídas', pend.length ? hm(Math.max(...pend.map(t => t.prevSaida || 0))) : '—', '', pend.length ? `${pl(pend.length, 'viagem a sair', 'viagens a sair')} · ${pl(pend.filter(t => t.prevAtraso != null && t.prevAtraso > tol).length, 'com saída prevista atrasada', 'com saída prevista atrasada')}` : 'todas já saíram', 'projeção com as medianas de carga, lacre e espera de hoje', null),
    kpiBtn('rota', rota.length ? 'k-trans' : 'k-blue', 'Em rota agora', fmtN(rota.length), rota.length === 1 ? 'viagem' : 'viagens', S.cfg.gps === false ? 'rastreio desligado nos Ajustes' : `${fmtN(rota.filter(t => t.gpsOk).length)} com posição GPS${S.gpsInfo && S.gpsInfo.msg ? ' · ' + esc(S.gpsInfo.msg) : ''}`, rota.length ? (() => { const c = rota.filter(t => t.etaT != null).sort((a, b) => a.etaT - b.etaT)[0]; return c ? `próxima chegada ${hm(c.etaT)} · ${esc(c.name)}` : ''; })() : 'nenhum veículo em trânsito', null),
    kpiBtn('sacas', 'k-carga', 'Sacas e batidos carregados', fmtN(at.reduce((a, t) => a + (Number(t.sacas) || 0), 0)), 'sacas', `<b>${fmtN(SX.somaEmSaca(at))}</b> remessas em saca + <b>${fmtN(SX.somaBatidos(at))}</b> batidos`, `${fmtN(R.vol)} remessas · já saíram ${fmtN(at.filter(t => t.saiu).reduce((a, t) => a + (Number(t.sacas) || 0), 0))} sacas e ${fmtN(SX.somaBatidos(at.filter(t => t.saiu)))} batidos`, null),
    kpiBtn('cargamed', 'k-carga', 'Duração do carregamento', cm == null ? '—' : span(cm), 'média', prod != null ? `${fmtN(Math.round(prod))} remessas/h` : 'sem produtividade', `${fmtN(at.filter(t => t.cargaMin != null).length)} viagens com início e fim`, null)].join('');
  const det = $('kdet'); det.hidden = !S.openKpi; det.innerHTML = S.openKpi ? kdet(S.openKpi, l) : '';
}
function kdet(key, l) {
  const f = kpiPred()[key]; if (!f) return '';
  const NOME = { parada: 'Carga parada, sem lacre e sem fim de carga', sacas: 'Viagens com sacas ou batidos carregados', vol: 'Viagens planejadas', saiu: 'Já saíram', carga: 'Carregando', lacr: 'Carregadas (com ou sem lacre), aguardando saída', sem: 'Sem carregamento (aguardando + não iniciadas)', pont: 'Pontualidade de saída', atras: 'Saída atrasada', risco: 'Risco alto', prox: 'Ainda no pátio', atrmed: 'Saídas atrasadas', lote: 'Lote fechado fora do horário', veic: 'Sem veículo ou motorista', cargamed: 'Duração do carregamento', rota: 'Em rota agora (onde está e quando chega)', prev: 'Previsão de saída das viagens ainda no pátio', canc: 'Canceladas' };
  const rows = l.filter(f).sort((a, b) => (a.pdT || 0) - (b.pdT || 0));
  const FM = { pont: `No horário = saída real até <b>${S.cfg.tol} min</b> depois da planejada.`, atras: 'Saída real (ou hora atual, se ainda não saiu) mais de ' + S.cfg.tol + ' min depois da planejada.', lote: 'Fim do carregamento depois do horário do lote (batchTime da rota da viagem).', risco: 'Viagens com alerta de risco alto: ' + 'sem veículo perto da saída, lote vencido sem fechar, lacrada sem volume, saída atrasada, etc.', carga: 'Sem lacre e com bipe de carga nos últimos 30 min. O fim de carga do JMS (loadEndTime) não conta: é só a hora do último bipe.', parada: 'Sem bipe há mais de 30 min, sem lacre e sem fim de carga da operação. Pode ser pausa ou carga pronta sem fechamento: confirmar no pátio.', lacr: 'CARREGADA = fim de carga da operação informado e nenhum bipe depois. CARREGADA LACRADA = lacre registrado e ainda sem saída.', sem: 'AGUARDANDO = check-in feito e nenhum bipe. NÃO INICIADA = sem check-in e sem bipe.' };
  return `<h4>${NOME[key]}</h4>${FM[key] ? `<div class="fm">${FM[key]}</div>` : ''}<div class="twrap" style="max-height:320px"><table class="stt" style="margin:0"><tr><th style="text-align:left">Viagem</th><th>Saída plan.</th><th>Saída real</th><th>Previsão</th><th>Atraso</th><th>Remessas</th><th>Sacas · batidos</th><th style="text-align:left">Situação</th><th style="text-align:left">Onde está</th><th>Chega</th></tr>${rows.slice(0, 60).map(t => `<tr class="r" data-id="${esc(t.id)}"><td><b>${esc(t.name)}</b><br><small>${esc(t.id)} · ${esc(t.dest)}</small></td><td class="n">${hm(t.pdT)}</td><td class="n">${t.adT ? hm(t.adT) : '—'}</td><td class="n ${t.prevAtraso > S.cfg.tol ? 'bad' : ''}">${t.prevSaida ? hm(t.prevSaida) : '—'}</td><td class="n ${t.atrasada ? 'bad' : ''}">${t.saidaAtraso == null ? '—' : dur(t.saidaAtraso)}</td><td class="n">${fmtN(t.qtd)}${t.volPrevEst ? '<br>' + estTag(t, true) : ''}</td><td class="n">${sacBat(t)}</td><td>${esc(LBL(t))}</td><td>${ondeCell(t)}</td><td class="n">${chegaCell(t)}</td></tr>`).join('') || '<tr><td colspan="9" class="empty">Nada neste grupo.</td></tr>'}</table></div>`;
}
function renderProximas() {
  const l = ativas(lista()).filter(t => !t.saiu).sort((a, b) => (a.pdT || 0) - (b.pdT || 0)).slice(0, 8);
  $('proximas').innerHTML = l.length ? l.map(t => `<button class="ali" data-id="${esc(t.id)}"><span class="ic">${t.atrasada ? '🔴' : lacrada(t) ? '🔒' : emCarga(t) || carregadaSemLacre(t) ? '📦' : '⏳'}</span><div><b>${hm(t.pdT)} · ${esc(t.name)+(t.sec ? ' · secundária' : '')}</b><small>${esc(t.status)} · ${fmtN(t.qtd)} remessas · ${cdown(t)}${t.prevSaida ? ' · prevê sair ' + hm(t.prevSaida) : ''}${t.plate ? '' : ' · <span class="bad">sem veículo</span>'}</small></div></button>`).join('') : '<div class="empty">Todas as viagens do período já saíram.</div>';
}
// sacas em cima, batidos (volumes soltos, sem saca) embaixo
const sacBat = t => { const b = SX.quebra(t).batidos; return (t.sacas ? fmtN(t.sacas) : '—') + (b == null ? '' : `<br><small title="volumes soltos, sem saca">${fmtN(b)} batidos</small>`); };
// quebra embaixo da quantidade: o que foi em saca e o que foi batido
const qtdQb = t => { const q = SX.quebra(t); return q.batidos == null || !t.qtd ? '' : `<small class="qb">${fmtN(q.emSaca)} em ${t.sacas ? fmtN(t.sacas) + ' sacas' : 'saca'}</small><small class="qb">${fmtN(q.batidos)} batidos</small>`; };
const somaQb = l => `${fmtN(SX.somaEmSaca(l))} em saca · ${fmtN(SX.somaBatidos(l))} batidos`;
const peso = t => (S.basis === 'viagens' ? 1 : S.basis === 'remessas' ? t.qtd : (Number(t.sacas) || 0));
const BASIS_TXT = { viagens: 'viagens', remessas: 'remessas', sacas: 'sacas' };
function renderHoras() {
  const l = ativas(lista()), cols0 = []; for (let h = 0; h < 24; h++) cols0.push({ h, g: { ok: 0, atr: 0, pat: 0, fut: 0 }, n: 0, v: 0 }); const cols = cols0; // exibição na ordem do dia operacional: T3 (22h do dia anterior) primeiro
  l.forEach(t => { if (t.pdT == null) return; const h = new Date(t.pdT).getUTCHours(), c = cols0[h], k = t.saiu ? (t.atrasada ? 'atr' : 'ok') : (t.atrasada ? 'pat' : 'fut'), w = peso(t); c.g[k] += w; c.n++; c.v += w; });
  const vis = [22, 23, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21].map(h => cols0[h]).filter(c => ({ DIA: true, T1: c.h >= 6 && c.h <= 14, T2: c.h >= 14 && c.h <= 22, T3: c.h >= 22 || c.h < 6 }[S.scope]));
  const max = Math.max(1, ...vis.map(c => c.v)), nh = wallNow().getUTCHours(), hoje = S.day === opDayStr(wallNow());
  const COR = { ok: 'var(--c-desc)', atr: 'var(--c-trans)', pat: 'var(--c-late)', fut: 'var(--c-sem)' }, NOM = { ok: 'saiu no horário', atr: 'saiu atrasada', pat: 'atrasada, no pátio', fut: 'ainda no prazo' };
  const cp = v => (S.basis === 'viagens' || v < 1000 ? fmtN(v) : (Math.round(v / 100) / 10).toString().replace('.', ',') + 'k');
  $('horaSub').textContent = `saída planejada · ${BASIS_TXT[S.basis]} · cor = situação`;
  $('horas').innerHTML = `<div class="plots">` + vis.map(c => `<div class="col ${hoje && nh === c.h ? 'now' : ''}" title="${p2(c.h)}h · ${pl(c.n, 'viagem', 'viagens')} · ${fmtN(c.v)} ${BASIS_TXT[S.basis]}\nSaiu no horário ${fmtN(c.g.ok)} · Saiu atrasada ${fmtN(c.g.atr)}\nAtrasada no pátio ${fmtN(c.g.pat)} · Ainda no prazo ${fmtN(c.g.fut)}"><div class="stack" style="height:${(c.v / max) * 100}%">${['ok', 'atr', 'pat', 'fut'].map(k => (c.g[k] ? `<i style="height:${(c.g[k] / c.v) * 100}%;background:${COR[k]}"></i>` : '')).join('')}${c.v ? `<span class="v">${cp(c.v)}</span>` : ''}</div></div>`).join('') + `</div><div class="hlab">${vis.map(c => `<span class="${hoje && nh === c.h ? 'now' : ''}"><b>${p2(c.h)}</b>${c.n ? c.n + (c.n > 1 ? ' v.' : ' v.') : ''}</span>`).join('')}</div><div class="legend">${Object.keys(NOM).map(k => `<span><i style="background:${COR[k]}"></i>${NOM[k]}</span>`).join('')}</div>`;
}
function renderAcum() {
  const l = ativas(lista()), now = wallNow(), day0 = SX.W(janIni(S.day)), nh = S.day === opDayStr(now) ? Math.max(0, Math.min(23, Math.floor((now.getTime() - day0) / 3600000))) : (S.day < opDayStr(now) ? 24 : -1);
  const plan = Array(24).fill(0), real = Array(24).fill(0), prev = Array(24).fill(0); const hr = t => Math.floor((t - day0) / 3600000);
  l.forEach(t => { const w = peso(t); if (t.pdT != null) { const h = hr(t.pdT); if (h >= 0 && h < 24) plan[h] += w; }
    if (t.adT != null) { const h = hr(t.adT); if (h >= 0 && h < 24) real[h] += w; } else if (t.prevSaida != null) { const h = Math.max(hr(t.prevSaida), nh < 0 ? 0 : nh); if (h >= 0 && h < 24) prev[h] += w; } });
  const cum = a => { let s = 0; return a.map(v => (s += v)); };
  const P = cum(plan), R = cum(real), V = cum(real.map((v, i) => v + prev[i])), tot = Math.max(1, P[23], V[23]);
  const X = i => 14 + (i / 23) * 272, Y = v => 128 - (v / tot) * 112, pts = (arr, upto) => arr.slice(0, upto + 1).map((v, i) => X(i) + ',' + Y(v)).join(' ');
  const upto = nh < 0 ? -1 : Math.min(23, nh);
  const vago = upto >= 0 ? P[upto] : 0, rr = upto >= 0 ? R[upto] : 0;
  $('acum').innerHTML = `<svg viewBox="0 0 300 150" class="acum" role="img" aria-label="Acumulado do dia"><g stroke="var(--line)" stroke-width="1">${[0, .25, .5, .75, 1].map(f => `<line x1="14" x2="286" y1="${128 - f * 112}" y2="${128 - f * 112}"/>`).join('')}</g>
    <polyline fill="none" stroke="var(--c-sem)" stroke-width="2" stroke-dasharray="4 3" points="${pts(P, 23)}"/>
    <polyline fill="none" stroke="var(--c-trans)" stroke-width="2" stroke-dasharray="2 3" points="${pts(V, 23)}"/>
    ${upto >= 0 ? `<polyline fill="none" stroke="var(--c-desc)" stroke-width="3" points="${pts(R, upto)}"/><line x1="${X(upto)}" x2="${X(upto)}" y1="16" y2="128" stroke="var(--c-late)" stroke-width="1" stroke-dasharray="2 2"/>` : ''}
    ${[0, 6, 12, 18, 23].map(i => `<text x="${X(i)}" y="144" font-size="9" text-anchor="middle" fill="var(--muted)">${p2((22 + i) % 24)}h</text>`).join('')}</svg>
    <div class="legend"><span><i style="background:var(--c-sem)"></i>plano</span><span><i style="background:var(--c-desc)"></i>real</span><span><i style="background:var(--c-trans)"></i>previsto</span></div>
    <div class="note">${upto >= 0 ? `Até ${p2((22 + upto) % 24)}h o plano previa <b>${fmtN(vago)}</b> ${BASIS_TXT[S.basis]}; já saíram <b>${fmtN(rr)}</b> (${vago ? pcs(rr / vago) : '—'}). Total do dia: plano ${fmtN(P[23])} · previsto ${fmtN(V[23])}.` : `Plano do dia: ${fmtN(P[23])} ${BASIS_TXT[S.basis]}.`}</div>`;
}
function renderOcup() {
  const H = S.A.horas, max = Math.max(1, ...H.map(h => h.car)), nh = wallNow().getUTCHours(), hoje = S.day === opDayStr(wallNow());
  $('ocup').innerHTML = `<div class="ocup">${H.map(h => `<div class="oc ${hoje && nh === h.h ? 'now' : ''}" title="${p2(h.h)}h · ${h.car} carregando · ${h.planSai} saídas planejadas · ${h.lote} lotes · ${fmtN(h.vol)} remessas encerradas"><i style="height:${(h.car / max) * 100}%"></i></div>`).join('')}</div><div class="ocl">${H.map(h => `<span>${p2(h.h)}</span>`).join('')}</div><div class="note">Pico: ${(() => { const p = H.slice().sort((a, b) => b.car - a.car)[0]; return p && p.car ? p2(p.h) + 'h com ' + p.car + ' viagens carregando' : 'sem carregamento registrado'; })()}</div>`;
}
function renderAlertas() {
  const l = ativas(lista()).filter(t => t.nivel === 'ALTO' || t.nivel === 'MÉDIO').sort((a, b) => (a.nivel === b.nivel ? (a.pdT || 0) - (b.pdT || 0) : a.nivel === 'ALTO' ? -1 : 1)).slice(0, 12);
  $('alertas').innerHTML = l.length ? `<div class="al">${l.map(t => `<button class="ali" data-id="${esc(t.id)}"><span class="ic">${t.nivel === 'ALTO' ? '🔴' : '🟠'}</span><div><b>${hm(t.pdT)} · ${esc(t.name)} ${rk(t.nivel)}</b><small>${esc(t.riscos.filter(r => r.sev === 'alto' || r.sev === 'medio').map(r => r.m).join(' · '))}</small></div></button>`).join('')}</div>` : '<div class="ok" style="padding:12px">Nenhum risco alto ou médio agora.</div>';
}
function tabelaSheet(sh, opt) {
  opt = opt || {}; const pct = new Set(sh.pct || []);
  const cel = (v, c) => (v == null || v === '' ? '' : typeof v === 'number' ? (pct.has(c) ? `<span class="pbar"><i style="width:${Math.min(100, v * 100)}%"></i></span>${pcs(v)}` : fmtN(v)) : esc(v));
  return `<div class="twrap" style="max-height:${opt.h || 520}px"><table class="stt" style="margin:0"><tr>${sh.head.map(h => `<th>${esc(h)}</th>`).join('')}</tr>${sh.rows.map(r => `<tr>${sh.head.map((_, c) => `<td class="${typeof r[c] === 'number' ? 'n' : ''}">${cel(r[c], c)}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${sh.head.length}" class="empty">Sem dados.</td></tr>`}</table></div>`;
}
const sheetsA = () => { const o = {}; SX.sheets(S.A).forEach(s => { o[s.name] = s; }); return o; };
function renderJanResumo() {
  const sh = sheetsA()['Janela de carregamento'];
  const keep = [0, 1, 3, 4, 7, 8, 11, 12, 18], H = keep.map(i => sh.head[i]);
  const l = lista(); const rows = SX.agrupar(l, t => t.janela || 'Sem horário').sort((a, b) => (a.key < b.key ? -1 : 1)).map(g => ({ k: g.key, r: SX.resumoGrupo(g.t) }));
  $('janResumo').innerHTML = `<div class="twrap" style="max-height:330px"><table class="stt" style="margin:0"><tr><th>Saída</th><th>Viagens</th><th>Saíram</th><th>No horário</th><th>Atraso médio</th><th>Fecham. vs lote</th><th>Carga média</th><th>Risco alto</th></tr>${rows.map(({ k, r }) => `<tr><td><b>${esc(k)}</b></td><td class="n">${r.viagens - r.canc}</td><td class="n">${r.saiu}</td><td class="n">${r.pctNoH == null ? '—' : `<span class="pbar"><i style="width:${r.pctNoH * 100}%"></i></span>${pcs(r.pctNoH)}`}</td><td class="n ${r.atrMed > S.cfg.tol ? 'bad' : ''}">${r.atrMed == null ? '—' : dur(Math.round(r.atrMed))}</td><td class="n">${r.fechaMed == null ? '—' : dur(Math.round(r.fechaMed))}</td><td class="n">${r.cargaMed == null ? '—' : span(r.cargaMed)}</td><td class="n ${r.alto ? 'bad' : ''}">${r.alto || ''}</td></tr>`).join('') || '<tr><td colspan="8" class="empty">Sem viagens.</td></tr>'}</table></div>`;
}
// horário com dia quando não é o dia analisado (ex.: previsão que já virou o dia)
const dataHm = d => { const k = d.toISOString ? d.toISOString().slice(0, 10) : ''; return (k && S.day && k !== S.day ? d.toISOString().slice(8, 10) + '/' + d.toISOString().slice(5, 7) + ' ' : '') + hm(d); };
// ---------- busca refinada ----------
// Vários termos juntos (todos precisam bater), sem acento/maiúscula; campo:valor para restringir; -termo para excluir; "frase exata" entre aspas.
// Campos: id, linha, destino, placa, motorista, transp, lote, tipo, situacao, hora, risco, veiculo.
const norm = v => String(v == null ? '' : v).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const CAMPOS = {
  id: t => [t.id], linha: t => [t.name], destino: t => [t.dest], placa: t => [t.plate, t.plate2], motorista: t => [t.driver], transp: t => [t.carrier],
  lote: t => [t.batch], tipo: t => [t.jt && t.jt.nome, t.jt && t.jt.cod], situacao: t => [t.status, LBL(t)], hora: t => [hm(t.pdT), hm(t.adT), hm(t.prevSaida)],
  risco: t => [t.nivel], veiculo: t => [t.vclass, t.group],
};
const ALIAS = { linha: 'linha', rota: 'linha', dest: 'destino', destino: 'destino', placa: 'placa', motorista: 'motorista', mot: 'motorista', transp: 'transp', transportadora: 'transp', lote: 'lote', tipo: 'tipo', situacao: 'situacao', status: 'situacao', hora: 'hora', h: 'hora', risco: 'risco', veiculo: 'veiculo', id: 'id', viagem: 'id' };
function buscaParse(txt) {
  const out = [], re = /(-?)(?:([a-zA-Z]+):)?(?:"([^"]+)"|(\S+))/g; let m;
  while ((m = re.exec(String(txt || '')))) {
    let campo = m[2] ? ALIAS[m[2].toLowerCase()] : null; let val = m[3] || m[4] || '';
    if (m[2] && !campo) { val = m[2] + ':' + val; }
    if (!val) continue;
    out.push({ neg: !!m[1], campo, val: norm(val), raw: m[3] || m[4] || '' });
  }
  return out;
}
function buscaOk(t, B) {
  if (!B.length) return true;
  const todos = () => [t.id, t.name, t.dest, t.plate, t.plate2, t.driver, t.carrier, t.batch, t.jt && t.jt.nome, t.status, LBL(t), t.vclass, t.group, hm(t.pdT), t.nivel, t.onde].map(norm);
  return B.every(b => {
    const hay = b.campo ? CAMPOS[b.campo](t).map(norm) : todos();
    const hit = hay.some(h => h && (b.campo === 'hora' ? h.startsWith(b.val) || h.slice(0, 2) === b.val : h.includes(b.val)));
    return b.neg ? !hit : hit;
  });
}
function buscaChips() {
  const B = buscaParse(S.f.q), el = $('qchips'); if (!el) return;
  el.innerHTML = B.map((b, i) => `<span class="qc ${b.neg ? 'neg' : ''}" data-i="${i}" title="Remover este filtro">${b.neg ? 'sem ' : ''}${b.campo ? '<b>' + b.campo + '</b>' : '<b>texto</b>'} ${esc(b.raw)} ✕</span>`).join('');
}
function buscaDestaque() { // destaca em amarelo o que casou, nas colunas de texto da tabela
  const B = buscaParse(S.f.q).filter(b => !b.neg); if (!B.length) return;
  const termos = B.map(b => b.raw).filter(x => x.length > 0).map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!termos.length) return; const rx = new RegExp('(' + termos.join('|') + ')', 'ig');
  document.querySelectorAll('#tbl tbody tr.r td:not(.n):not(.act)').forEach(td => {
    const w = document.createTreeWalker(td, NodeFilter.SHOW_TEXT), nodes = []; while (w.nextNode()) nodes.push(w.currentNode);
    nodes.forEach(n => { if (!rx.test(n.nodeValue)) { rx.lastIndex = 0; return; } rx.lastIndex = 0; const sp = document.createElement('span'); sp.innerHTML = esc(n.nodeValue).replace(rx, '<mark>$1</mark>'); n.replaceWith(...sp.childNodes); });
  });
}
function renderVeic() {
  const all = lista(), cnt = s => all.filter(t => t.status === s).length, ORD = SX.STATUS_ORDEM;
  $('fStatus').innerHTML = `<option value="TODAS">todas as situações (${all.length})</option>` + ORD.map(s => `<option value="${s}" ${S.f.status === s ? 'selected' : ''}>${s} (${cnt(s)})</option>`).join('');
  $('fAtraso').textContent = `atrasadas ${all.filter(t => t.atrasada).length}`; $('fRisco').textContent = `risco alto ${all.filter(t => t.nivel === 'ALTO').length}`; $('fSemVeic').textContent = `sem veículo ${all.filter(t => !t.cancel && !t.plate).length}`;
  $('fAtraso').classList.toggle('on', S.f.atraso); $('fRisco').classList.toggle('on', S.f.risco); $('fSemVeic').classList.toggle('on', S.f.semveic);
  $('fLinha').value = S.f.linha; $('fLinha').options[1].textContent = `só principais (${all.filter(t => !t.sec).length})`; $('fLinha').options[2].textContent = `só secundárias (${all.filter(t => t.sec).length})`;
  const BQ = buscaParse(S.f.q);
  const l = all.filter(t => (S.f.status === 'TODAS' || t.status === S.f.status) && (!S.f.atraso || t.atrasada) && (!S.f.risco || t.nivel === 'ALTO') && (!S.f.semveic || (!t.cancel && !t.plate)) && (!S.f.linha || (S.f.linha === 'S') === !!t.sec) && buscaOk(t, BQ));
  $('vView').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === S.vmode)); $('twrap').hidden = S.vmode !== 'table'; $('vgrid').hidden = S.vmode !== 'cards';
  S.veicLista = l; $('nViagens').textContent = `${fmtN(l.length)} de ${fmtN(all.length)} viagens · ${fmtN(l.filter(t => !t.cancel).reduce((s, t) => s + t.qtd, 0))} remessas · ${fmtN(l.filter(t => !t.cancel).reduce((s, t) => s + (Number(t.sacas) || 0), 0))} sacas · ${fmtN(SX.somaBatidos(l.filter(t => !t.cancel)))} batidos · ${fmtN(l.filter(t => !t.sec).length)} principais + ${fmtN(l.filter(t => t.sec).length)} secundárias${l.some(t => t.cancel) ? ' · ' + l.filter(t => t.cancel).length + ' cancelada(s) fora da soma' : ''}`;
  if (S.vmode === 'cards') { $('vgrid').innerHTML = l.slice(0, 240).map(card).join('') || '<div class="empty">Nenhuma viagem nesse filtro.</div>'; return; }
  $('tbl').innerHTML = `<thead><tr><th>Saída plan.</th><th>ID da viagem</th><th style="text-align:left">Linha</th><th>Destino</th><th>Situação</th><th>Tipo</th><th>% carregado</th><th>Onde está</th><th>Chega</th><th>Saída real</th><th>Previsão</th><th>Atraso</th><th>Lote</th><th>Carregamento</th><th>Lacre</th><th>Remessas</th><th>Sacas · batidos</th><th>Placa</th><th>Risco</th><th></th></tr></thead><tbody>${l.map(t => `<tr class="r" data-id="${esc(t.id)}"><td class="n"><b>${hm(t.pdT)}</b></td><td class="idc">${esc(t.id)}</td><td><b>${esc(t.name)}</b> <span class="badge ${t.sec ? 'warn' : ''}" title="Tipo de linha">${t.sec ? 'secundária' : 'principal'}</span>${t.passa ? ' <span class="badge" title="Rota que passa pelo SC (não começa aqui)">passa</span>' : ''}</td><td>${esc(t.dest)}</td><td><span class="badge ${badgeCls(t)}" title="${esc(t.prova)}">${esc(LBL(t))}</span><br><small>${esc(t.prova)}</small></td><td><span class="badge ${t.jt && t.jt.cod === 'EXTRA' ? 'warn' : ''}" title="Regular = plano regular · Extra = hora extra (JMS)">${t.jt ? t.jt.nome : '—'}</span></td><td>${pcBar(t)}</td><td>${ondeCell(t)}</td><td class="n">${chegaCell(t)}</td><td class="n">${t.adT ? hm(t.adT) : '—'}</td><td class="n ${t.prevAtraso > S.cfg.tol ? 'bad' : ''}">${t.cancel ? '—' : t.prevSaida ? dataHm(t.prevSaida) + `<br><small>${t.saiu ? '' : 'ainda não saiu · '}${dur(t.prevAtraso)}</small>` : '—'}</td><td class="n ${t.atrasada ? 'bad' : ''}">${t.cancel || t.saidaAtraso == null ? '—' : t.saidaAtraso < 0 ? `<span class="ok">${span(-t.saidaAtraso)} adiantada</span>` : dur(t.saidaAtraso)}</td><td class="n">${esc(t.batch || '—')}</td><td class="n">${t.cancel || !t.lsT ? '—' : hm(t.lsT) + '–' + (t.leT ? hm(t.leT) : '…')}${t.cargaMin != null ? `<br><small>${span(t.cargaMin)}</small>` : ''}</td><td class="n">${t.lkT ? hm(t.lkT) : '—'}</td><td class="n">${fmtN(t.qtd)}${t.volPrevEst ? '<br>' + estTag(t) : ''}</td><td class="n">${sacBat(t)}</td><td>${esc(t.plate || '—')}${t.driver ? `<br><small>${esc(t.driver)}</small>` : ''}</td><td>${rk(t.nivel)}</td><td class="act"><button class="mapbtn" data-act="open" title="Ver tudo desta viagem">🔎</button></td></tr>`).join('') || '<tr><td colspan="18" class="empty">Nenhuma viagem nesse filtro.</td></tr>'}</tbody>`;
  $('tbVeic').textContent = all.length || ''; buscaChips(); buscaDestaque();
  { const n = $('qcount'); if (n) n.textContent = S.f.q.trim() ? `${l.length} de ${all.length} viagens` : ''; const x = $('qclear'); if (x) x.hidden = !S.f.q; }
}
function card(t) {
  const prog = t.cancel ? 0 : t.saiu ? 100 : lacrada(t) ? 75 : carregadaSemLacre(t) ? 62 : emCarga(t) ? 38 : t.status === 'AGUARDANDO' ? 14 : 6, late = t.atrasada;
  const COR = t.cancel ? 'var(--c-sem)' : late ? 'var(--c-late)' : t.saiu ? 'var(--c-desc)' : lacrada(t) || carregadaSemLacre(t) ? 'var(--c-patio)' : emCarga(t) ? 'var(--c-carga)' : 'var(--c-sem)';
  const alertas = t.riscos.filter(r => r.sev === 'alto' || r.sev === 'medio').length;
  return `<article class="vc ${late ? 'late' : ''}" data-id="${esc(t.id)}" style="--vc:${COR}"><header><span class="hr">${hm(t.pdT)}</span><div class="nm"><b>${esc(t.name)}</b><small>${esc(t.id)} · ${esc(t.vclass || t.group || 'sem veículo')}${t.plate ? ' · ' + esc(t.plate) : ''}</small></div><span class="badge ${badgeCls(t)}">${esc(t.status)}</span></header>
    <div class="vpc"><small>Carregamento</small>${pcBar(t)}</div>
    <div class="vwhere">📍 ${t.cancel ? '—' : esc(t.onde)}${t.fase === 'A caminho' && t.gpsOk ? ` <small>${esc(velTxt(t.gps))}${t.gps.km != null ? ' · faltam ' + fmtN(Math.round(t.gps.km)) + ' km' : ''}</small>` : ''}${t.etaT != null ? `<br><small>Chega ${hm(t.etaT)} (${t.chegaMin >= 0 ? 'em ' + span(t.chegaMin) : 'há ' + span(-t.chegaMin)})${t.atrasoChegada != null && t.atrasoChegada > S.cfg.tol ? ' · <b class="bad">+' + dur(t.atrasoChegada) + ' vs plano</b>' : ''}</small>` : ''}</div>
    <div class="vloc">${t.cancel ? 'Viagem cancelada' : t.saiu ? `Saiu ${hm(t.adT) || '(sem hora)'} (${dur(t.saidaAtraso)}) · lacre ${hm(t.lkT) || '—'}` : `${esc(t.prova)}${t.batch ? ' · lote ' + esc(t.batch) : ''}`}</div>
    <div class="vnum"><div><small>Remessas</small><b>${t.qtd ? fmtN(t.qtd) : t.volPrevEst ? '' : '—'}</b>${t.volPrevEst ? estTag(t) : ''}</div><div><small>Sacas</small><b>${t.sacas ? fmtN(t.sacas) : '—'}</b></div><div><small>Batidos</small><b>${SX.quebra(t).batidos == null ? '—' : fmtN(SX.quebra(t).batidos)}</b></div><div><small>${t.saiu ? 'Saiu' : 'Prevê sair'}</small><b>${t.saiu ? hm(t.adT) : t.prevSaida ? hm(t.prevSaida) : '—'}</b><span class="${t.prevAtraso > S.cfg.tol ? 'bad' : ''}">${t.saiu ? '' : cdown(t)}</span></div><div><small>Atraso</small><b class="${t.saidaAtraso == null ? 'mut' : late ? 'bad' : 'ok'}">${t.saidaAtraso == null ? (t.prevAtraso != null ? dur(t.prevAtraso) : '—') : dur(t.saidaAtraso)}</b></div></div>
    <div class="vp"><span>${esc(S.cfg.sc)}</span><div class="tr"><i style="width:${prog}%;background:${COR}"></i><em style="left:${Math.max(3, Math.min(97, prog))}%">${t.saiu ? '🚚' : lacrada(t) ? '🔒' : '📦'}</em></div><span>${esc(t.dest)}</span></div>
    <div class="vm"><span><small>Início</small>${t.lsT ? hm(t.lsT) : '—'}</span><span><small>Fim carga</small>${t.leT ? hm(t.leT) : '—'}</span><span><small>Lacre</small>${t.lkT ? hm(t.lkT) : '—'}</span><span><small>Carga</small>${t.cargaMin != null ? span(t.cargaMin) : '—'}</span></div>
    <footer><span class="mot">${t.driver ? '👤 ' + esc(t.driver) : '<span class="bad">sem motorista</span>'}${alertas ? ` <span class="wn">⚠ ${alertas}</span>` : ''}</span><span><button class="mapbtn" data-act="open">🔎 tudo</button></span></footer></article>`;
}
function renderJan() {
  const s = sheetsA();
  $('vJan').innerHTML = [['Janela de carregamento', 'Por horário de saída planejada', 'quantas saíram no horário, atraso, fechamento de lote, duração da carga e risco'], ['Lote (fechamento)', 'Por horário de fechamento do lote', 'o carregamento terminou antes ou depois do lote?'], ['Ocupação por hora', 'Pátio de carregamento por hora', 'viagens carregando ao mesmo tempo, saídas planejadas × reais, lotes e carregamentos encerrados']]
    .map(([k, t, sub]) => `<section class="card" style="margin-bottom:14px"><div class="ch"><div><h2>${t}</h2><small>${sub}</small></div></div>${tabelaSheet(s[k], { h: 420 })}</section>`).join('');
}
function renderAna() {
  const l = ativas(lista()), A = S.A, R = SX.resumoGrupo(l), tot = l.length || 1;
  $('anaLeitura').innerHTML = `<ul class="leit">${SX.leitura(A).map(x => (/^— .* —$/.test(x) ? `<li class="h">${esc(x.replace(/—/g, '').trim())}</li>` : `<li>${esc(x)}</li>`)).join('')}</ul>`;
  const saiu = l.filter(t => t.saiu), B = [['No horário', t => t.saidaAtraso <= S.cfg.tol, 'var(--c-desc)'], ['Até 30 min de atraso', t => t.saidaAtraso > S.cfg.tol && t.saidaAtraso <= 30, '#e8930c'], ['30 a 60 min', t => t.saidaAtraso > 30 && t.saidaAtraso <= 60, '#e2571d'], ['1h a 2h', t => t.saidaAtraso > 60 && t.saidaAtraso <= 120, 'var(--c-late)'], ['Mais de 2h', t => t.saidaAtraso > 120, '#9b1c1c']];
  const com = l.filter(t => t.saidaAtraso != null), totc = com.length || 1;
  $('anaBand').innerHTML = B.map(([n, f, c]) => { const m = com.filter(f), v = m.reduce((s, t) => s + t.qtd, 0); return `<div class="bandr"><div class="bt"><span><i class="dot" style="background:${c}"></i><b>${n}</b></span><span><b>${m.length}</b> viagens · <b>${fmtN(v)}</b> remessas</span></div><div class="tbar"><i style="width:${(m.length / totc) * 100}%;background:${c}"></i></div><small>${pcs(m.length / totc)} das viagens com horário</small></div>`; }).join('') + `<div class="note">${pl(saiu.length, 'viagem já saiu', 'viagens já saíram')}; as demais entram quando passam do horário planejado. Tolerância de ${S.cfg.tol} min.</div>`;
  const cz = A.porCausa.filter(g => lista().some(t => t.causa === g.key)), totz = cz.reduce((s, g) => s + lista().filter(t => t.causa === g.key && t.atrasada && !t.cancel).length, 0) || 1;
  $('anaCausa').innerHTML = A.porCausa.length ? A.porCausa.map(g => { const n = l.filter(t => t.causa === g.key && t.atrasada).length; return n ? `<div class="bandr"><div class="bt"><span><b>${esc(g.key)}</b></span><span><b>${n}</b> ${n === 1 ? 'viagem' : 'viagens'} · atraso médio ${dur(Math.round(l.filter(t => t.causa === g.key && t.atrasada).reduce((s, t) => s + t.saidaAtraso, 0) / n))}</span></div><div class="tbar"><i style="width:${(n / totz) * 100}%;background:var(--c-trans)"></i></div></div>` : ''; }).join('') : '<div class="ok" style="padding:10px">Nenhum atraso acima da tolerância.</div>';
  const F = [['Até 1h', 60], ['1h a 2h', 120], ['2h a 3h', 180], ['3h a 4h', 240], ['Mais de 4h', Infinity]], cm = l.filter(t => t.cargaMin != null), totm = cm.length || 1; let ant = -1;
  $('anaCarga').innerHTML = F.map(([n, lim]) => { const m = cm.filter(t => t.cargaMin > ant && t.cargaMin <= lim); ant = lim; return `<div class="bandr"><div class="bt"><span><b>${n}</b></span><span><b>${m.length}</b> viagens · ${fmtN(m.reduce((s, t) => s + t.qtd, 0))} remessas</span></div><div class="tbar"><i style="width:${(m.length / totm) * 100}%;background:var(--c-carga)"></i></div></div>`; }).join('') + `<div class="note">Média ${R.cargaMed == null ? '—' : span(R.cargaMed)} · mediana de hoje usada na previsão: ${span(A.o.med.carga)} de carga + ${span(A.o.med.ocioso)} até o lacre + ${span(A.o.med.espera)} até sair.</div>`;
  const por = SX.agrupar(l, t => t.name).map(g => { const r = SX.resumoGrupo(g.t), pr = g.t.map(t => t.prod).filter(x => x != null); return { k: g.key, r, ids: g.t.map(t => t.id), prod: pr.length ? pr.reduce((a, b) => a + b, 0) / pr.length : null }; }).sort((a, b) => b.r.vol - a.r.vol).slice(0, 15);
  $('anaLinhas').innerHTML = `<div class="twrap" style="max-height:420px"><table class="stt" style="margin:0"><tr><th style="text-align:left">Linha</th><th>Viagens</th><th>Remessas</th><th>Sacas</th><th>Batidos</th><th>Rem./h</th><th>No horário</th><th>Atraso médio</th></tr>${por.map(x => `<tr class="r" data-id="${esc(x.ids[0])}"><td><b>${esc(x.k)}</b><br><small>${esc(x.ids.slice(0, 3).join(', '))}${x.ids.length > 3 ? ' +' + (x.ids.length - 3) : ''}</small></td><td class="n">${x.r.viagens}</td><td class="n">${fmtN(x.r.vol)}</td><td class="n">${fmtN(x.r.sacas)}</td><td class="n">${fmtN(x.r.batidos)}</td><td class="n">${x.prod == null ? '—' : fmtN(Math.round(x.prod))}</td><td class="n">${x.r.pctNoH == null ? '—' : pcs(x.r.pctNoH)}</td><td class="n ${x.r.atrMed > S.cfg.tol ? 'bad' : ''}">${x.r.atrMed == null ? '—' : dur(Math.round(x.r.atrMed))}</td></tr>`).join('') || '<tr><td colspan="7" class="empty">Sem dados.</td></tr>'}</table></div>`;
}
function renderTurnos() {
  const A = S.A; $('vTurnos').innerHTML = ['T1', 'T2', 'T3'].map(k => { const l = A.L.filter(t => t.turno === k), r = SX.resumoGrupo(l), at = ativas(l);
    return `<div class="card"><div class="ch"><div><h2>Turno ${k}</h2><small>${SCOPE_J[k]} · saída planejada</small></div></div><div class="mgp"><div><small>Viagens</small><b>${fmtN(at.length)}</b></div><div><small>Já saíram</small><b>${fmtN(r.saiu)}</b></div><div><small>No horário</small><b>${pcs(r.pctNoH)}</b></div><div><small>Atrasadas</small><b class="${r.atrSaiu + r.atrNao ? 'bad' : ''}">${fmtN(r.atrSaiu + r.atrNao)}</b></div><div><small>Atraso médio</small><b>${r.atrMed == null ? '—' : dur(Math.round(r.atrMed))}</b></div><div><small>Remessas</small><b>${fmtN(r.vol)}</b></div><div><small>Carga média</small><b>${r.cargaMed == null ? '—' : span(r.cargaMed)}</b></div><div><small>Lote fora</small><b>${fmtN(r.fecha)}</b></div><div><small>Sem veículo</small><b class="${r.semVeic ? 'bad' : ''}">${fmtN(r.semVeic)}</b></div></div></div>`; }).join('');
}
function renderDest() { const s = sheetsA(); $('vDest').innerHTML = [['Por destino', 'Destinos'], ['Por linha', 'Linhas'], ['Por tipo de veículo', 'Tipos de veículo'], ['Veículos', 'Veículos (placas)'], ['Causas', 'Causas dos atrasos de saída']].map(([k, t]) => `<section class="card" style="margin-bottom:14px"><div class="ch"><div><h2>${t}</h2></div></div>${tabelaSheet(s[k], { h: 380 })}</section>`).join(''); }
function renderQual() {
  const at = ativas(S.A.L), grp = new Map();
  at.forEach(t => t.riscos.forEach(r => { if (r.sev === 'baixo' || r.sev === 'info' || /sem placa|sem motorista|MDF|volume bipado|antes do lacre|depois da saída/i.test(r.m)) { const k = r.m.replace(/[0-9]+h[0-9]{2}|[0-9]+min|~?[0-9]{2}:[0-9]{2}/g, '#').replace(/ · .*/, ''); (grp.get(k) || grp.set(k, []).get(k)).push(t); } }));
  const g = [...grp.entries()].sort((a, b) => b[1].length - a[1].length);
  $('tbQual').textContent = g.length || ''; $('tbQual').className = g.length ? 'warn' : '';
  $('qKpis').innerHTML = [['Tipos de alerta', g.length], ['Viagens com alerta', new Set(g.flatMap(x => x[1].map(t => t.id))).size], ['Sem placa', at.filter(t => !t.plate).length], ['Sem MDF-e (lacradas)', at.filter(t => t.lkT && Number(t.mdf) === 0).length]].map(([a, v]) => `<div class="kpi"><div class="l">${a}</div><div class="big"><b>${fmtN(v)}</b></div></div>`).join('');
  $('vQual').innerHTML = g.length ? g.map(([k, ts]) => `<div class="qg"><b>${esc(k)}</b> <span class="chipx info">${ts.length}</span><div style="margin-top:6px">${ts.slice(0, 20).map(t => `<button class="chip" data-id="${esc(t.id)}">${hm(t.pdT)} ${esc(t.name)}</button>`).join(' ')}</div></div>`).join('') : '<div class="ok" style="padding:12px">Nenhuma inconsistência encontrada nos dados do JMS.</div>';
}

// ---------- gaveta do veículo ----------
function tlItem(done, cur, titulo, plan, real, extra) {
  const d = plan != null && real != null ? Math.round((real - plan) / 60000) : null;
  return `<li class="${done ? 'done' : cur ? 'cur' : ''}"><b>${titulo}</b>${real != null ? ' ' + fmt(real) : ''}${d != null ? `<span class="d ${d > S.cfg.tol ? 'pos' : d < 0 ? 'neg' : ''}">${dur(d)}</span>` : ''}<small>${plan != null ? 'planejado ' + fmt(plan) : ''}${extra ? (plan != null ? ' · ' : '') + extra : ''}</small></li>`;
}
function drawerHtml(t) {
  const L = t.lsT != null, E = t.leT != null, K = t.lkT != null, D = t.saiu;
  return `<div class="dhead"><div style="flex:1"><h3>${esc(t.name)} <span class="badge ${badgeCls(t)}">${esc(LBL(t))}</span> ${rk(t.nivel)}</h3><small>ID <b>${esc(t.id)}</b> <button class="chip" id="dCopy" title="Copiar o ID da viagem">copiar</button> · ${esc(t.dest)} · turno ${t.turno}</small></div><button class="txtb" id="dClose">Fechar ✕</button></div>
  <div class="sresumo ${t.atrasada ? 'late' : ''}">${t.cancel ? 'Viagem cancelada.' : D ? `Saiu às ${hm(t.adT)} (${dur(t.saidaAtraso)} vs plano ${hm(t.pdT)}).` : `Saída planejada ${hm(t.pdT)} (${cdown(t)}).`} ${t.causa ? '<b>Causa provável:</b> ' + esc(t.causa) + '.' : ''}<br><b>${esc(t.status)}:</b> ${esc(t.prova)}.${t.checkinT != null ? ' Check-in ' + fmt(t.checkinT) + '.' : ''}${t.seloNum ? ' Selo ' + esc(t.seloNum) + (t.seloPor ? ' por ' + esc(t.seloPor) : '') + '.' : ''}${t.foraJanela ? ' Saída planejada fora do dia analisado (aparece por estar com carga no pátio).' : ''}</div>
  <div class="mgp"><div><small>Remessas carregadas</small><b>${fmtN(t.qtd)}</b></div><div><small>Sacas</small><b>${t.sacas === '' ? '—' : fmtN(t.sacas)}</b></div><div><small>Remessas em saca</small><b>${SX.quebra(t).emSaca == null ? '—' : fmtN(SX.quebra(t).emSaca)}</b></div><div><small>Batidos (soltos)</small><b>${SX.quebra(t).batidos == null ? '—' : fmtN(SX.quebra(t).batidos)}</b></div><div><small>Remessas/h</small><b>${t.prod == null ? '—' : fmtN(Math.round(t.prod))}</b></div><div><small>Duração da carga</small><b>${span(t.cargaMin)}</b></div><div><small>Fim carga → lacre</small><b>${span(t.ociosoMin)}</b></div><div><small>Lacre → saída</small><b>${span(t.esperaMin)}</b></div>${t.prevSaida ? `<div><small>Previsão de saída</small><b>${hm(t.prevSaida)}</b></div><div><small>Atraso previsto</small><b class="${t.prevAtraso > S.cfg.tol ? 'bad' : ''}">${dur(t.prevAtraso)}</b></div>` : ''}</div>
  <h4>Carregamento</h4>${t.volPrevEst || t.prevBase ? `<div class="estbox">${t.volPrevEst ? `<b>Estimativa de carga: ~${fmtN(t.volPrev)}</b><small>${esc(t.volPrevSrc)}</small>` : ''}${t.prevBase ? `<b>Saída estimada: ${t.prevVencida ? 'passou do horário típico' : dataHm(t.prevSaida)}</b><small>histórico de lacre: ${esc(t.prevBase)}</small>` : ''}</div>` : ''}<div class="mgp"><div><small>% carregado</small><b>${pcCarga(t)}${t.pctBase === 'volume' || t.pctBase === 'tempo' ? '*' : ''}</b></div><div><small>Remessas bipadas</small><b>${fmtN(t.qtd)}</b></div><div><small>Último bipe</small><b>${t.ubT != null ? fmt(t.ubT) : '—'}</b></div></div>${pcBar(t)}<small class="mut">O JMS não informa o volume total previsto do veículo: com a carga aberta não há percentual.</small>
  <h4>Onde está e quando chega</h4><div class="mgp"><div><small>Fase</small><b>${esc(t.fase || '—')}</b></div><div><small>Localização</small><b>${esc(t.onde || '—')}</b></div><div><small>Velocidade</small><b>${t.gpsOk && t.gps.vel != null ? Math.round(t.gps.vel) + ' km/h' : '—'}</b></div><div><small>Ignição</small><b>${t.gpsOk && t.gps.ign != null ? (t.gps.ign ? 'ligada' : 'desligada') : '—'}</b></div><div><small>Último sinal</small><b>${t.gpsT != null ? fmt(t.gpsT) + ' (há ' + span(Math.max(0, Math.round((S.A.now - t.gpsT) / 60000))) + ')' : '—'}</b></div><div><small>Km até o destino</small><b>${t.gpsOk && t.gps.km != null ? fmtN(Math.round(t.gps.km)) + ' km' : '—'}</b></div><div><small>Chegada prevista</small><b class="${t.atrasoChegada > S.cfg.tol ? 'bad' : ''}">${t.etaT != null ? hm(t.etaT) : '—'}</b></div><div><small>Tempo para chegar</small><b>${t.chegaMin == null ? '—' : t.chegaMin >= 0 ? span(t.chegaMin) : 'passou há ' + span(-t.chegaMin)}</b></div><div><small>Vs chegada planejada</small><b>${t.atrasoChegada == null ? '—' : dur(t.atrasoChegada)}</b></div></div>
  <small class="mut">${t.etaSrc ? 'Chegada: ' + esc(t.etaSrc) + '. ' : ''}${t.gpsOk ? `<a href="https://www.google.com/maps?q=${t.gps.lat},${t.gps.lng}" target="_blank" rel="noopener">abrir posição no mapa</a>` : t.saiu && t.fase === 'A caminho' ? 'Sem posição da Techis para esta viagem (' + esc((t.gps && t.gps.erro) || 'não localizada') + ').' : ''}</small>
  <h4>Linha do tempo na origem</h4><ul class="tl2">
    ${tlItem(L, !L && !t.cancel, 'Início do carregamento', t.loteT != null ? null : null, t.lsT, t.iniciaAntes != null ? (t.iniciaAntes >= 0 ? 'começou ' + span(t.iniciaAntes) + ' antes do lote' : 'começou ' + span(-t.iniciaAntes) + ' depois do lote') : '')}
    ${tlItem(!!t.loteT && E, false, 'Fechamento do lote', t.loteT, t.leT, t.fechaAtraso != null ? 'fim da carga ' + dur(t.fechaAtraso) + ' vs lote' : '')}
    ${tlItem(K, L && !K && !D, 'Lacre', t.leT, t.lkT, '')}
    ${tlItem(D, K && !D, 'Saída do veículo', t.pdT, t.adT, !D && t.prevSaida ? 'previsão ' + fmt(t.prevSaida) : '')}
    ${tlItem(false, D, 'Chegada no destino', t.paT, null, t.chegadaPrev != null ? 'prevista ~' + fmt(t.chegadaPrev) : '')}</ul>
  <h4>Veículo</h4><div class="mgp"><div><small>Placa</small><b>${esc(t.plate || '—')}</b></div><div><small>Motorista</small><b>${esc(t.driver || '—')}</b></div><div><small>Tipo</small><b>${esc(t.vclass || t.group || '—')}</b></div><div><small>Transportadora</small><b>${esc(t.carrier || '—')}</b></div><div><small>MDF-e</small><b>${t.mdf == null ? '—' : esc(t.mdf)}</b></div><div><small>ID extra</small><b>${t.ot ? 'Sim' : 'Não'}</b></div></div>
  <h4>Alertas e riscos</h4>${t.riscos.length ? `<ul class="ck">${t.riscos.map(r => `<li class="${r.sev === 'alto' ? 'err' : r.sev === 'medio' ? 'warn' : ''}">${esc(r.m)}</li>`).join('')}</ul>` : '<div class="ok">Sem alertas.</div>'}`;
}
function openDrawer(id) { const t = S.A && S.A.L.find(x => x.id === id); if (!t) return; S.drawer = id; $('dpanel').innerHTML = drawerHtml(t); $('drawer').hidden = false; $('dClose').onclick = closeDrawer; $('dCopy').onclick = () => { try { navigator.clipboard.writeText(t.id); $('dCopy').textContent = 'copiado ✓'; } catch (e) { /* ignore */ } }; }
const closeDrawer = () => { S.drawer = null; $('drawer').hidden = true; };

// ---------- render geral ----------
const TABS = ['simples', 'op', 'veic', 'torre', 'ana', 'jan', 'turnos', 'dest', 'qual', 'piso', 'kpicarga'];
function render() {
  const msg = $('msg'); msg.hidden = !S.err; msg.textContent = S.err; msg.className = 'msg err';
  $('main').hidden = !S.A;
  $('updTxt').textContent = S.quando ? `JMS ${p2(S.quando.getHours())}:${p2(S.quando.getMinutes())}${S.falhas ? ' · ' + S.falhas + ' falha(s) de detalhe' : ''}` : (S.err ? 'sem dados' : 'carregando…');
  $('btnXlsx').disabled = !S.A; $('btnCarga').disabled = !S.A;
  document.querySelectorAll('[data-view]').forEach(el => { el.hidden = el.dataset.view !== S.tab; });
  document.querySelectorAll('#tabs [data-t]').forEach(b => b.classList.toggle('on', b.dataset.t === S.tab));
  $('scopes').hidden = S.tab === 'jan' || S.tab === 'turnos' || S.tab === 'dest' || S.tab === 'qual' || S.tab === 'piso' || S.tab === 'kpicarga';
  if (!S.A) return;
  renderScopes();
  if (S.tab === 'simples') { renderSimples(); if (window.PISOUI) window.PISOUI.resumo(); }
  else if (S.tab === 'op') { renderKpis(); renderProximas(); renderHoras(); renderAcum(); renderOcup(); renderAlertas(); renderJanResumo(); renderAtividade(); renderRota(); }
  else if (S.tab === 'veic') renderVeic();
  else if (S.tab === 'torre') renderTorre();
  else if (S.tab === 'ana') renderAna();
  else if (S.tab === 'jan') renderJan();
  else if (S.tab === 'turnos') renderTurnos();
  else if (S.tab === 'dest') renderDest();
  else if (S.tab === 'qual') renderQual();
  else if (S.tab === 'kpicarga' && window.PISOUI) window.PISOUI.abaKpi();
  else if (S.tab === 'piso' && window.PISOUI && !(document.activeElement && document.activeElement.id === 'pDias')) window.PISOUI.desenhar();
  renderVeicBadge();
  if (S.drawer) { const t = S.A.L.find(x => x.id === S.drawer); if (t) { const st = $('dpanel').scrollTop; $('dpanel').innerHTML = drawerHtml(t); $('dpanel').scrollTop = st; $('dClose').onclick = closeDrawer; } }
}

// ---------- Torre de controle: todas as saídas do SC (principais e secundárias) por fase, com a posição da Techis dos que já saíram ----------

// mapa da Torre (Leaflet local, tiles OpenStreetMap): um pino por veículo em rota com posição da Techis
const TM = { map: null, grp: null, fit: false, mk: {}, pts: [], sat: false, tile: null };
function tmTiles() {
  if (!TM.map) return; if (TM.tile) TM.map.removeLayer(TM.tile);
  const tk = window.MAPBOX_TOKEN, st = TM.sat ? 'satellite-streets-v12' : 'streets-v12';
  TM.tile = tk ? L.tileLayer(`https://api.mapbox.com/styles/v1/mapbox/${st}/tiles/512/{z}/{x}/{y}@2x?access_token=${tk}`, { maxZoom: 19, tileSize: 512, zoomOffset: -1, attribution: '&copy; <a href="https://www.mapbox.com/about/maps/" target="_blank" rel="noopener">Mapbox</a> &copy; OpenStreetMap' })
    : L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '&copy; OpenStreetMap' });
  TM.tile.addTo(TM.map); TM.tile.bringToBack && TM.tile.bringToBack();
}
function renderMapaTorre(rota) {
  const el = $('torreMapa'); if (!el || !window.L) { if (el) el.innerHTML = '<div class="note">Mapa indisponível.</div>'; return; }
  if (!TM.map) {
    TM.map = L.map(el, { zoomControl: true, attributionControl: true }).setView([-19.9, -44.1], 6); TM.map.attributionControl.setPrefix(false);
    tmTiles(); TM.grp = L.layerGroup().addTo(TM.map);
    try { new ResizeObserver(() => TM.map && TM.map.invalidateSize()).observe(el); } catch (e) { }
  }
  TM.grp.clearLayers(); TM.mk = {}; const pts = [], com = rota.filter(t => t.gpsOk && t.gps && t.gps.ok && isFinite(t.gps.lat));
  com.forEach(t => {
    const g = t.gps, atr = t.atrasoChegada > S.cfg.tol, parado = g.vel === 0, cor = atr ? '#c8102e' : parado ? '#b45309' : '#15803d';
    const ico = L.divIcon({ className: 'pinwrap', iconSize: [34, 34], iconAnchor: [17, 17], html: `<div class="tpin" style="background:${cor}" title="${esc(t.name)}">${t.sec ? 'S' : 'P'}</div>` });
    const m = L.marker([g.lat, g.lng], { icon: ico }).addTo(TM.grp);
    m.bindPopup(`<b>${esc(t.name)}</b>${t.sec ? ' · secundária' : ' · principal'}<br>${esc(t.dest)} · ${esc(t.plate || g.placa || '')}<br>${esc(g.local || '')}<br>${esc(velTxt(g))}${g.km != null ? ' · faltam ' + fmtN(Math.round(g.km)) + ' km' : ''}${t.etaT ? '<br>chegada prevista ' + hm(t.etaT) : ''}${atr ? '<br><b style="color:#c8102e">+' + dur(t.atrasoChegada) + ' vs plano</b>' : ''}<br><span data-id="${esc(t.id)}" style="color:#0369a1;cursor:pointer;text-decoration:underline">abrir viagem</span>`);
    pts.push([g.lat, g.lng]); TM.mk[t.id] = m;
  });
  TM.pts = pts;
  $('tmSub').textContent = `${com.length} de ${rota.length} veículos em rota com posição na Techis`;
  if (pts.length && !TM.fit) { TM.map.fitBounds(pts, { padding: [40, 40], maxZoom: 10 }); TM.fit = true; }
  setTimeout(() => TM.map && TM.map.invalidateSize(), 50);
}
function renderTorre() {
  const all = lista().filter(t => !t.cancel), now = S.A.now;
  const COLS = [
    ['aguard', 'Aguardando / não iniciadas', t => !t.saiu && semCarga(t), 'var(--c-sem)'],
    ['carga', 'Carregando / carga parada', t => !t.saiu && emCarga(t), 'var(--c-carga)'],
    ['lacr', 'Carregadas / lacradas', t => !t.saiu && (lacrada(t) || carregadaSemLacre(t)), 'var(--c-patio)'],
    ['rota', 'Em rota', t => t.saiu && t.fase === 'A caminho', 'var(--c-trans, #0369a1)'],
    ['fim', 'No destino', t => t.saiu && t.fase === 'Concluída', 'var(--c-desc)']];
  const gi = S.gpsInfo, gpsTxt = !S.cfg.gps ? 'Rastreio Techis desligado (Ajustes)' : gi ? `Techis: ${gi.ok} de ${gi.total} veículos em rota com posição${gi.erro ? ' · ' + gi.erro + ' com erro' : ''}${gi.msg ? ' · ' + esc(gi.msg) : ''}` : 'Techis: aguardando a primeira leitura';
  const rota = all.filter(COLS[3][2]), semSinal = rota.filter(t => !t.gpsOk).length, atr = all.filter(t => t.atrasada && !t.saiu).length, ris = all.filter(t => t.nivel === 'ALTO').length, sec = all.filter(t => t.sec).length;
  renderMapaTorre(rota);
  { const sum = l => l.reduce((s, t) => s + (Number(t.qtd) || 0), 0), car = all.filter(COLS[1][2]), lac = all.filter(COLS[2][2]), ag = all.filter(COLS[0][2]), fim = all.filter(COLS[4][2]), sai = all.filter(t => t.saiu);
    $('tKpis').innerHTML = [
      kpiBtn('t1', 'k-vol', 'Saídas do dia', fmtN(all.length), 'viagens', `${fmtN(all.length - all.filter(t => t.sec).length)} principais · ${fmtN(all.filter(t => t.sec).length)} secundárias`, `${fmtN(sum(all))} remessas`, null),
      kpiBtn('t2', 'k-pend', 'Aguardando carregar', fmtN(ag.length), 'viagens', ag.length ? `próxima ${hm(Math.min(...ag.map(t => t.pdT || Infinity)))}` : 'nenhuma', '', null),
      kpiBtn('t3', 'k-carga', 'Carregando', fmtN(car.length), 'viagens', `${fmtN(sum(car))} remessas bipadas`, '', null),
      kpiBtn('t4', 'k-patio', 'Lacradas, aguardando', fmtN(lac.length), 'viagens', lac.length ? `maior espera ${dur(Math.max(...lac.map(t => t.esperaMin || 0)))}` : 'nenhuma', '', null),
      kpiBtn('t5', 'k-desc', 'Em rota', fmtN(rota.length), 'veículos', `${fmtN(rota.length - semSinal)} com posição Techis`, semSinal ? `${fmtN(semSinal)} sem sinal` : '', rota.length ? (rota.length - semSinal) / rota.length * 100 : 0),
      kpiBtn('t6', 'k-desc', 'No destino', fmtN(fim.length), 'viagens', `${fmtN(sai.length)} já saíram de ${fmtN(all.length)}`, '', all.length ? sai.length / all.length * 100 : 0),
      kpiBtn('t7', atr ? 'k-bad' : 'k-good', 'Atrasadas no pátio', fmtN(atr), 'viagens', ris ? `${fmtN(ris)} com risco alto` : 'sem risco alto', '', null)].join('').replace(/data-k=/g, 'data-tk=');
    const FL = [['rota', 'Em rota'], ['carga', 'Carregando'], ['lacr', 'Lacradas'], ['aguard', 'Aguardando'], ['fim', 'No destino'], ['todas', 'Todas']];
    S.tFiltro = S.tFiltro || 'rota';
    const lst = (S.tFiltro === 'todas' ? all : all.filter((COLS.find(c => c[0] === S.tFiltro) || COLS[3])[2])).slice().sort((a, b) => (S.tFiltro === 'rota' || S.tFiltro === 'fim' ? (b.adT || 0) - (a.adT || 0) : (a.pdT || 0) - (b.pdT || 0)));
    const corDe = t => (COLS.find(c => c[2](t)) || COLS[0])[3];
    $('tSide').innerHTML = `<div class="tside-h"><h3>Veículos</h3><small>${fmtN(lst.length)}</small></div><div class="tfl">${FL.map(([k, n]) => `<button class="chip ${S.tFiltro === k ? 'on' : ''}" data-tf="${k}">${n}</button>`).join('')}</div><div class="tvl">${lst.map(t => { const g = t.gpsOk ? t.gps : null, rt = t.fase === 'A caminho' ? (g ? `${g.km != null ? fmtN(Math.round(g.km)) + ' km' : velTxt(g)}<small>${t.etaT ? 'chega ' + hm(t.etaT) : ''}</small>` : '<small>sem sinal</small>') : (t.saiu ? `<small>saiu ${hm(t.adT)}</small>` : emCarga(t) ? `${t.status === 'CARGA PARADA' ? 'parada' : 'carregando'}<small>${fmtN(t.qtd)} rem.</small>` : carregadaSemLacre(t) ? 'carregada' : lacrada(t) ? `lacrada<small>${t.esperaMin != null ? dur(t.esperaMin) : ''}</small>` : `<small>${t.faltaMin != null ? (t.faltaMin >= 0 ? 'em ' + dur(t.faltaMin) : 'atras. ' + dur(-t.faltaMin)) : ''}</small>`); return `<div class="tv ${S.tSel === t.id ? 'on' : ''}" data-tv="${esc(t.id)}" style="--tc:${corDe(t)}"><i></i><span class="hr">${hm(t.pdT)}</span><div class="nm"><b>${esc(t.name)} <span class="badge ${t.sec ? 'warn' : ''}">${t.sec ? 'S' : 'P'}</span></b><small>${esc(t.dest)}${t.plate ? ' · ' + esc(t.plate) : ''}</small></div><div class="rt ${t.atrasada ? 'bad' : ''}">${rt}</div></div>`; }).join('') || '<div class="empty">Nenhuma viagem nessa fase.</div>'}</div>`;
  }
  const pill = (n, tx, cls) => `<span class="tpill ${cls || ''}"><b>${fmtN(n)}</b> ${tx}</span>`;
  const faixa = `<div class="tfaixa"><small style="margin-left:0">${gpsTxt}${S.gpsAt ? ' · ' + p2(S.gpsAt.getHours()) + ':' + p2(S.gpsAt.getMinutes()) : ''}</small></div>`;
  const mini = t => {
    const sel = `<span class="badge ${t.sec ? 'warn' : ''}">${t.sec ? 'secundária' : 'principal'}</span>`;
    let linha = '';
    if (t.fase === 'A caminho') {
      const g = t.gpsOk ? t.gps : null;
      linha = `<div class="tg">${g ? `<b>${esc(g.local || 'posição recebida')}</b><small>${esc(velTxt(g))}${g.km != null ? ' · faltam ' + fmtN(Math.round(g.km)) + ' km' : ''}${t.etaT ? ' · chega ' + hm(t.etaT) : t.paT ? ' · plan. ' + hm(t.paT) : ''}${t.atrasoChegada > S.cfg.tol ? ' · <span class="bad">+' + dur(t.atrasoChegada) + '</span>' : ''}</small>` : `<span class="mut">${S.cfg.gps ? 'sem posição na Techis' : 'Techis desligado'}${t.paT ? ' · chegada plan. ' + hm(t.paT) : ''}</span>`}</div>`;
    } else if (t.saiu) linha = `<div class="tg"><small>no destino · saiu ${hm(t.adT) || '(sem hora)'}</small></div>`;
    else if (emCarga(t)) linha = `<div class="tg">${pcBar(t)}<small>${fmtN(t.qtd)} remessas${t.volPrev ? ' · <b style="color:#7C3AED" title="' + esc(t.volPrevSrc || '') + '">~' + fmtN(t.volPrev) + ' previstos</b>' : ''}${t.sacas !== '' ? ' · ' + fmtN(t.sacas) + ' sacas' : ''}${SX.quebra(t).batidos != null ? ' · ' + fmtN(SX.quebra(t).batidos) + ' batidos' : ''}${t.batch ? ' · lote ' + esc(t.batch) : ''}</small></div>`;
    else if (carregadaSemLacre(t)) linha = `<div class="tg"><small>${esc(t.prova)}</small></div>`;
    else if (lacrada(t)) linha = `<div class="tg"><small>lacrada ${t.lkT ? hm(t.lkT) : ''}${t.esperaMin != null ? ' · espera ' + dur(t.esperaMin) : ''}${t.plate ? '' : ' · <span class="bad">sem veículo</span>'}</small></div>`;
    else linha = `<div class="tg"><small>${t.faltaMin != null ? (t.faltaMin >= 0 ? 'sai em ' + dur(t.faltaMin) : '<span class="bad">atrasada ' + dur(-t.faltaMin) + '</span>') : 'sem horário'}${t.volPrev ? ' · <b style="color:#7C3AED" title="' + esc(t.volPrevSrc || '') + '">~' + fmtN(t.volPrev) + ' previstos</b>' : ''}${t.plate ? '' : ' · sem veículo'}</small></div>`;
    const al = t.riscos.filter(r => r.sev === 'alto').length;
    return `<article class="tcardm ${t.atrasada ? 'late' : ''}" data-id="${esc(t.id)}"><header><span class="hr">${hm(t.pdT)}</span><b>${esc(t.name)}</b>${sel}${al ? '<span class="badge s-atraso">risco</span>' : ''}</header><small class="tdest">${esc(t.dest)}${t.plate ? ' · ' + esc(t.plate) : ''}${t.driver ? ' · ' + esc(t.driver) : ''}</small>${linha}</article>`;
  };
  $('vTorre').innerHTML = faixa + `<div class="tkan">${COLS.map(([k, nome, f, cor]) => { const l = all.filter(f).sort((a, b) => (k === 'rota' || k === 'fim' ? (b.adT || 0) - (a.adT || 0) : (a.pdT || 0) - (b.pdT || 0))); return `<section class="tcol" style="--tc:${cor}"><div class="tch"><b>${nome}</b><span>${fmtN(l.length)}</span><small>${fmtN(l.reduce((s, t) => s + (Number(t.qtd) || 0), 0))} remessas</small></div><div class="tlist">${l.map(mini).join('') || '<div class="empty">—</div>'}</div></section>`; }).join('')}</div><div class="note">Clique numa saída para abrir a linha do tempo. Em rota: posição, velocidade, km restante e chegada prevista vêm da Techis (login em Ajustes); veículos sem posição aparecem destacados.</div>`;
}

// ---------- Página inicial simples: rota, previsão e situação do carregamento (igual à Planilha1 do recebimento) ----------
function carrSit(t) {
  if (t.cancel) return ['CANCELADA', 's-cancel'];
  return [t.status, CLS_ST[t.status] || 's-sem'];
}
function renderSimples() {
  const all = lista().filter(t => !t.cancel), sum = l => l.reduce((s, t) => s + (Number(t.qtd) || 0), 0);
  const saiu = all.filter(t => t.saiu), car = all.filter(t => !t.saiu && emCarga(t)), lac = all.filter(t => !t.saiu && (lacrada(t) || carregadaSemLacre(t))), nao = all.filter(t => !t.saiu && semCarga(t)), atr = all.filter(t => t.atrasada);
  $('sKpis').innerHTML = [
    kpiBtn('s1', 'k-vol', 'Saídas do dia', fmtN(all.length), 'viagens', `${fmtN(all.filter(t => !t.sec).length)} principais · ${fmtN(all.filter(t => t.sec).length)} secundárias`, `${fmtN(sum(all))} remessas: ${somaQb(all)}`, null),
    kpiBtn('s2', 'k-desc', 'Já saíram', fmtN(saiu.length), 'viagens', `${fmtN(sum(saiu))} remessas: ${somaQb(saiu)}`, '', all.length ? saiu.length / all.length * 100 : 0),
    kpiBtn('s3', 'k-carga', 'Carga aberta', fmtN(car.length), 'viagens', `${fmtN(car.filter(t => t.status === 'CARREGANDO').length)} carregando agora · ${fmtN(car.filter(t => t.status === 'CARGA PARADA').length)} com carga parada`, `${fmtN(sum(car))} remessas bipadas: ${somaQb(car)}`, null),
    kpiBtn('s4', 'k-patio', 'Carregadas no pátio', fmtN(lac.length), 'viagens', lac.length ? `${fmtN(lac.filter(lacrada).length)} lacradas · ${fmtN(lac.filter(carregadaSemLacre).length)} sem lacre · maior espera ${dur(Math.max(...lac.map(t => t.esperaMin || 0)))}` : 'nenhuma aguardando', '', null),
    kpiBtn('s5', 'k-pend', 'Não carregadas', fmtN(nao.length), 'viagens', nao.length ? `${fmtN(nao.filter(t => t.status === 'AGUARDANDO').length)} aguardando (check-in) · ` + `próxima saída ${hm(Math.min(...nao.map(t => t.pdT || Infinity)))}` : 'nenhuma', '', null),
    kpiBtn('s6', atr.length ? 'k-bad' : 'k-good', 'Atrasadas', fmtN(atr.length), 'viagens', atr.length ? `máximo ${dur(Math.max(...atr.map(t => t.saidaAtraso || 0)))}` : 'tudo dentro da tolerância', '', null)].join('').replace(/data-k=/g, 'data-tk=');
  const prev = t => (t.saiu ? (t.adT ? hm(t.adT) + ' (real)' : 'saiu (sem hora)') : t.prevSaida != null ? hm(t.prevSaida) : t.pdT != null ? hm(t.pdT) + ' (plano)' : '—');
  const onde = t => (t.fase === 'A caminho' ? (t.gpsOk ? esc(t.gps.local || 'em rota') + (t.gps.km != null ? ' · ' + fmtN(Math.round(t.gps.km)) + ' km' : '') + (t.etaT ? ' · chega ' + hm(t.etaT) : '') : 'em rota · sem sinal') : t.saiu ? 'no destino' : '—');
  const rows = all.slice().sort((a, b) => (a.pdT || 0) - (b.pdT || 0));
  $('sTbl').innerHTML = `<thead><tr><th>Saída plan.</th><th style="text-align:left">Rota</th><th style="text-align:left">Situação do carregamento</th><th>Destino</th><th>Linha</th><th>QTD (real)</th><th><span class="est">Estimativa de carga</span></th><th>Previsão de saída</th><th>Onde está</th><th>Placa</th></tr></thead><tbody>${rows.map(t => { const [tx, cl] = carrSit(t); return `<tr class="r" data-id="${esc(t.id)}"><td class="n"><b>${hm(t.pdT)}</b></td><td><b>${esc(t.name)}</b></td><td class="sitcel"><span class="badge ${cl}">${tx}</span><small>${esc(t.prova)}</small></td><td>${esc(t.dest)}</td><td>${t.sec ? 'secundária' : 'principal'}</td><td class="n">${fmtN(t.qtd)}${qtdQb(t)}</td><td class="n estcel" title="${esc(t.volPrevSrc || '')}">${t.volPrevEst ? estTag(t) : t.encerrada ? '<span class="mut">carga encerrada</span>' : '<span class="mut">sem base</span>'}</td><td class="n ${t.prevBase ? 'est' : t.prevAtraso > S.cfg.tol || t.atrasada ? 'bad' : ''}" title="${esc(t.prevBase || '')}">${prev(t)}${t.prevBase && t.prevVencida ? '<small class="est">passou do horário típico</small>' : ''}</td><td>${onde(t)}</td><td class="n">${esc(t.plate || '—')}</td></tr>`; }).join('') || '<tr><td colspan="11" class="empty">Nenhuma saída no escopo.</td></tr>'}</tbody>`;
  $('sTurno').innerHTML = `<table class="stt" style="margin:0"><tr><th style="text-align:left">Turno</th><th>Viagens</th><th>QTD (real)</th><th>Em saca</th><th>Batidos</th><th><span class="est">Com estimativa</span></th><th>Saíram</th><th>Faltam</th></tr>${['T1', 'T2', 'T3'].map(k => { const l = all.filter(t => t.turno === k); return `<tr><td><b>${k}</b></td><td class="n">${fmtN(l.length)}</td><td class="n">${fmtN(sum(l))}</td><td class="n">${fmtN(SX.somaEmSaca(l))}</td><td class="n">${fmtN(SX.somaBatidos(l))}</td><td class="n">${fmtN(l.reduce((a, t) => a + (t.volPrev || 0), 0))}</td><td class="n">${fmtN(l.filter(t => t.saiu).length)}</td><td class="n">${fmtN(l.filter(t => !t.saiu).length)}</td></tr>`; }).join('')}<tr><td><b>Total</b></td><td class="n"><b>${fmtN(all.length)}</b></td><td class="n"><b>${fmtN(sum(all))}</b></td><td class="n"><b>${fmtN(SX.somaEmSaca(all))}</b></td><td class="n"><b>${fmtN(SX.somaBatidos(all))}</b></td><td class="n"><b>${fmtN(all.reduce((a, t) => a + (t.volPrev || 0), 0))}</b></td><td class="n"><b>${fmtN(saiu.length)}</b></td><td class="n"><b>${fmtN(all.length - saiu.length)}</b></td></tr></table>`;
  const pat = all.filter(t => !t.saiu && !semCarga(t)).sort((a, b) => (a.pdT || 0) - (b.pdT || 0));
  $('sPatio').innerHTML = pat.length ? `<table class="stt" style="margin:0"><tr><th style="text-align:left">Rota</th><th>Situação</th><th>QTD</th><th>Sai</th></tr>${pat.map(t => { const [tx, cl] = carrSit(t); return `<tr class="r" data-id="${esc(t.id)}"><td><b>${esc(t.name)}</b></td><td><span class="badge ${cl}">${tx}</span></td><td class="n">${fmtN(t.qtd)}${qtdQb(t)}</td><td class="n">${hm(t.pdT)}</td></tr>`; }).join('')}</table>` : '<div class="empty">Nenhum veículo com carga no pátio agora.</div>';
  $('sSub').textContent = `${fmtN(all.length)} saídas · rota, previsão e situação do carregamento · clique numa linha para abrir`;
}
function renderVeicBadge() { $('tbVeic').textContent = S.A ? S.A.L.length : ''; if (S.tab !== 'qual') { /* contagem de qualidade é calculada ao abrir a aba */ } }

// ---------- eventos ----------
function csv() {
  const l = S.veicLista || lista(), H = ['ID', 'Linha', 'Destino', 'Situação', 'Prova no JMS', 'Saída planejada', 'Saída real', 'Atraso (min)', 'Lote', 'Início carga', 'Fim carga', 'Lacre', 'Remessas', 'Sacas', 'Placa', 'Motorista', 'Risco', 'Causa', 'Remessas em saca', 'Batidos'];
  const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  const b = new Blob(['﻿' + [H.map(q).join(';')].concat(l.map(t => [t.id, t.name, t.dest, t.status, t.prova, fmt(t.pdT), fmt(t.adT), t.saidaAtraso, t.batch, fmt(t.lsT), fmt(t.leT), fmt(t.lkT), t.qtd, t.sacas, t.plate, t.driver, t.nivel, t.causa, SX.quebra(t).emSaca, SX.quebra(t).batidos].map(q).join(';'))).join('\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'saida_veiculos_' + S.day + '.csv'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
// Aba 1 "Planilha1" no mesmo estilo da planilha de Previsão de recebimento: Tabela1 em B2, título vermelho e resumo por turno (SUMIF) ao lado
function planilha1(wb) {
  const FONT = 'Segoe UI', thin = { style: 'thin' }, box = { top: thin, left: thin, bottom: thin, right: thin }, center = { horizontal: 'center', vertical: 'middle' };
  const ws = wb.addWorksheet('Planilha1', { views: [{ showGridLines: false, zoomScale: 130 }] });
  [8.4, 20, 30, 24, 17, 14, 10, 17, 17, 12, 13, 22, 62, 22, 3.6, 40, 24, 26].forEach((w, i) => { ws.getColumn(i + 1).width = w; });
  const L = (S.A.L || []).filter(t => !t.cancel), n = L.length, last = n + 2, dd = ms => (ms == null ? null : new Date(ms)), [y, m, d] = S.day.split('-');
  const tr = t => SX.turnoDe(t.adT != null ? t.adT : (t.prevSaida != null ? t.prevSaida : t.pdT));
  const sit = t => carrSit(t)[0], q = t => Number(t.qtd) || 0;                       // somente remessas reais bipadas no carregamento (nada estimado)
  ws.mergeCells('P1:R1'); const ti = ws.getCell('P1'); ti.value = 'Previsão de saída - ' + d + '/' + m + ' · ' + S.cfg.sc; ti.font = { name: FONT, size: 12, bold: true, color: { argb: 'FFFFFFFF' } }; ti.alignment = center; ti.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFC8102E' } };
  if (n) {
    ws.addTable({ name: 'Tabela1', ref: 'B2', headerRow: true, totalsRow: false, style: { theme: 'TableStyleLight1', showRowStripes: true },
      columns: ['ID Viagem', 'Rota', 'Destino', 'Tipo de linha', 'Tipo de veículo', 'QTD (remessas)', 'Saída JMS (planejada)', 'Previsão / saída real', 'Turno planejado', 'Turno real/previsto', 'Situação do carregamento', 'Por que (prova no JMS)', 'Estimativa de carga (roxo)'].map(x => ({ name: x })),
      rows: L.map(t => [t.id, t.name, t.dest, t.sec ? 'Secundária' : 'Principal', t.vclass || t.group || '', q(t), dd(t.pdT), dd(t.adT != null ? t.adT : t.prevSaida), t.turno, tr(t), sit(t), t.prova, t.volPrevEst ? t.volPrev : null]) });
    for (let c = 2; c <= 14; c++) { const hc = ws.getCell(2, c); hc.font = { name: FONT, size: 10, bold: true, color: { argb: 'FFFFFFFF' } }; hc.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E2A38' } }; hc.alignment = center; hc.border = box; if (c === 14) hc.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF7C3AED' } }; }
    for (let r = 3; r <= last; r++) for (let c = 2; c <= 14; c++) { const cell = ws.getCell(r, c); cell.font = { name: FONT, size: 10 }; cell.alignment = center; cell.border = box; if (c === 7) { cell.numFmt = '#,##0'; } if (c === 14) { cell.numFmt = '"~"#,##0'; cell.font = { name: FONT, size: 10, bold: true, color: { argb: 'FF7C3AED' } }; } if (c === 8 || c === 9) cell.numFmt = 'dd/mm/yyyy hh:mm'; }
  }
  const rng = c => '$' + c + '$3:$' + c + '$' + Math.max(last, 3), sum = f => L.reduce((a, t) => a + (f(t) ? q(t) : 0), 0);
  ['Rótulos de Linha', 'Soma de QTD (turno planejado)', 'Soma de QTD (turno real/previsto)'].forEach((x, i) => { const c = ws.getCell(2, 16 + i); c.value = x; c.font = { name: FONT, size: 11, bold: true }; c.border = { bottom: thin }; });
  ['T1', 'T2', 'T3'].forEach((tn, i) => { const r = 3 + i; ws.getCell('P' + r).value = tn; ws.getCell('Q' + r).value = { formula: 'SUMIF(' + rng('J') + ',P' + r + ',' + rng('G') + ')', result: sum(t => t.turno === tn) }; ws.getCell('R' + r).value = { formula: 'SUMIF(' + rng('K') + ',P' + r + ',' + rng('G') + ')', result: sum(t => tr(t) === tn) }; });
  ws.getCell('P6').value = 'Total Geral'; ws.getCell('Q6').value = { formula: 'SUM(Q3:Q5)', result: sum(t => ['T1', 'T2', 'T3'].includes(t.turno)) }; ws.getCell('R6').value = { formula: 'SUM(R3:R5)', result: sum(t => ['T1', 'T2', 'T3'].includes(tr(t))) };
  ws.getCell('P9').value = 'Pendente de saída: '; ws.getCell('Q9').value = { formula: 'SUM(' + rng('G') + ')-SUMIF(' + rng('L') + ',"EM TRÂNSITO",' + rng('G') + ')-SUMIF(' + rng('L') + ',"NO DESTINO",' + rng('G') + ')', result: sum(t => !t.saiu) };
  ws.getCell('P10').value = 'Já saíram: '; ws.getCell('Q10').value = { formula: 'SUMIF(' + rng('L') + ',"EM TRÂNSITO",' + rng('G') + ')+SUMIF(' + rng('L') + ',"NO DESTINO",' + rng('G') + ')', result: sum(t => t.saiu) };
  [['Linha principal', 'Principal', 12], ['Linha secundária', 'Secundária', 13]].forEach(([nome, k, r]) => { ws.getCell('P' + r).value = nome + ' (viagens | QTD)'; ws.getCell('Q' + r).value = { formula: 'COUNTIF(' + rng('E') + ',"' + k + '")', result: L.filter(t => (t.sec ? 'Secundária' : 'Principal') === k).length }; ws.getCell('R' + r).value = { formula: 'SUMIF(' + rng('E') + ',"' + k + '",' + rng('G') + ')', result: sum(t => (t.sec ? 'Secundária' : 'Principal') === k) }; });
  SX.STATUS_ORDEM.filter(k => k !== 'CANCELADA').map((k, i) => [k, 15 + i]).forEach(([k, r]) => { ws.getCell('P' + r).value = k + ' (viagens | QTD)'; ws.getCell('Q' + r).value = { formula: 'COUNTIF(' + rng('L') + ',"' + k + '")', result: L.filter(t => sit(t) === k).length }; ws.getCell('R' + r).value = { formula: 'SUMIF(' + rng('L') + ',"' + k + '",' + rng('G') + ')', result: sum(t => sit(t) === k) }; });
  [3, 4, 5, 6, 9, 10, 12, 13, 15, 16, 17, 18, 19, 20, 21, 22].forEach(r => ['P', 'Q', 'R'].forEach((col, i) => { const c = ws.getCell(col + r); c.border = box; c.font = { name: FONT, size: 11, bold: i > 0 || r === 6 }; c.alignment = { horizontal: i ? 'center' : 'left' }; if (i) c.numFmt = '#,##0'; }));
  const nt = ws.getCell(last + 3, 2); nt.value = 'QTD = somente remessas REAIS (a estimativa fica na coluna roxa e não entra em nenhuma soma) bipadas no carregamento em ' + S.cfg.sc + ' até a geração (nada estimado). Situações: NÃO INICIADA (sem check-in e sem bipe) · AGUARDANDO (check-in, sem bipe) · CARREGANDO (bipe nos últimos 30 min) · CARGA PARADA (sem bipe há mais de 30 min, sem lacre e sem fim de carga) · CARREGADA (fim de carga da operação, sem bipe depois) · CARREGADA LACRADA (lacre) · EM TRÂNSITO · NO DESTINO. Gerado ' + fmt(S.A.now) + '.'; nt.font = { name: FONT, size: 9, italic: true };
  return ws;
}
// demais abas (mesma paleta do recebimento: cabeçalho azul-escuro, linhas zebradas, bordas finas)
function abasEmWb(wb, specs) {
  const FONT = 'Segoe UI', thin = { style: 'thin', color: { argb: 'FFD5DCE5' } }, box = { top: thin, left: thin, bottom: thin, right: thin };
  specs.forEach(sp => {
    const ws = wb.addWorksheet(String(sp.name).replace(/[\\\/\?\*\[\]:]/g, ' ').slice(0, 31), { views: [{ state: 'frozen', ySplit: 1, showGridLines: false }], properties: { tabColor: { argb: 'FFC8102E' } } });
    (sp.widths || []).forEach((w, i) => { ws.getColumn(i + 1).width = w; });
    const hr = ws.addRow(sp.head); hr.height = 30;
    sp.head.forEach((_, i) => { const c = hr.getCell(i + 1); c.font = { name: FONT, size: 10, bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E2A38' } }; c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; c.border = box; if ((sp.roxo || []).includes(i)) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF7C3AED' } }; });
    (sp.rows || []).forEach((row, ri) => { const r = ws.addRow(row.map(v => (v === undefined || v === '' ? null : v))); r.eachCell({ includeEmpty: true }, (c, ci) => { c.font = { name: FONT, size: 10 }; c.border = box; c.alignment = { vertical: 'middle', wrapText: sp.head.length <= 2 }; if (ri % 2) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF4F6F9' } }; if ((sp.pct || []).includes(ci - 1) && typeof c.value === 'number') c.numFmt = '0.0%'; if ((sp.roxo || []).includes(ci - 1) && c.value != null) c.font = { name: FONT, size: 10, bold: true, color: { argb: 'FF7C3AED' } }; }); });
    if (sp.filter && (sp.rows || []).length) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: sp.head.length } };
  });
}
// aba "Viagens (todos os campos)": cada campo que o JMS devolveu na lista (principais e secundárias), sem perder nenhum; nomes em português quando conhecidos
const ROT = { shipmentNo: 'Número da tarefa', shipmentName: 'Nome da tarefa', shipmentState: 'Status (código)', startName: 'Unidade de origem', endName: 'Unidade de destino', startCode: 'Código origem', endCode: 'Código destino', plannedDepartureTime: 'Saída planejada', actualDepartureTime: 'Saída real',
  appDepartureTime: 'Saída real (APP)', appTrackDepartureTime: 'Saída (rastreio APP)', plannedArrivalTime: 'Chegada planejada', actualArrivalTime: 'Chegada real', estimateArrivalTime: 'Chegada estimada', lockTime: 'Lacre', actuallockTime: 'Lacre real', unlockTime: 'Deslacre', actualUnlockTime: 'Deslacre real', plateNumber: 'Placa',
  driverName: 'Motorista', carrierName: 'Transportadora', vehicleClassName: 'Tipo de veículo', vehicleTypegroup: 'Grupo do veículo', mdfENum: 'Qtd MDF-e', scanMainWaybillNum: 'Remessas bipadas', overtimeType: 'Tipo de horas extras', overtimeReasons: 'Razão de horas extras', mileage: 'Distância (km)', lineName: 'Linha', lineSimpleName: 'Linha (curta)', shipmentType: 'Tipo de viagem', transportType: 'Tipo de transporte' };
function abaCampos(wb) {
  const L = (S.items || []).filter(t => t.raw), keys = []; L.forEach(t => Object.keys(t.raw).forEach(k => { if (!/^_/.test(k) && !keys.includes(k)) keys.push(k); }));
  const head = ['Tipo de linha', 'Origem da rota'].concat(keys.map(k => ROT[k] ? ROT[k] + ' (' + k + ')' : k));
  const rows = L.map(t => [t.sec ? 'Secundária' : 'Principal', t.passa ? 'Passa pelo SC' : 'Sai do SC'].concat(keys.map(k => { const v = t.raw[k]; return v == null || v === '' ? '' : (typeof v === 'object' ? JSON.stringify(v) : v); })));
  abasEmWb(wb, [{ name: 'Viagens (todos os campos)', head, rows, filter: true, widths: head.map(() => 20) }]);
}
async function xlsx() {
  if (!S.A) return; const sh = SX.sheets(S.A), wb = new ExcelJS.Workbook(); wb.creator = 'Painel CGE'; planilha1(wb); abasEmWb(wb, sh); abaCampos(wb); const bytes = await wb.xlsx.writeBuffer();
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); a.download = 'saida_veiculos_' + S.cfg.sc + '_' + S.day + '.xlsx'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
async function xlsxCarga() {
  if (!S.A) return; const sh = SX.sheetsCarga(S.A), bytes = await J.buildXlsx(sh);
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); a.download = 'carregamento_' + S.cfg.sc + '_' + S.day + '.xlsx'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
function auto() { clearInterval(S.timer); const s = +$('auto').value; if (s > 0) S.timer = setInterval(() => coletar(), s * 1000); chrome.storage.local.set({ saidaAuto: s }); }
function setDay(d) { S.day = d; $('day').value = d; S.items = null; S.A = null; S.quando = null; render(); coletar(); }
function bind() {
  $('tabs').addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b) { S.tab = b.dataset.t; render(); } });
  $('scopes').addEventListener('click', e => { const b = e.target.closest('[data-s]'); if (b) { S.scope = b.dataset.s; render(); } });
  $('kpis').addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) { S.openKpi = S.openKpi === b.dataset.k ? null : b.dataset.k; render(); } });
  document.body.addEventListener('click', e => { const r = e.target.closest('[data-id]'); if (r && !e.target.closest('#dpanel') && !e.target.closest('input,select')) openDrawer(r.dataset.id); if (e.target.classList && e.target.classList.contains('dback')) closeDrawer(); });
  $('hBasis').addEventListener('click', e => { const b = e.target.closest('[data-b]'); if (!b) return; S.basis = b.dataset.b; $('hBasis').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); renderHoras(); renderAcum(); });
  $('vView').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (!b) return; S.vmode = b.dataset.v; chrome.storage.local.set({ saidaModo: S.vmode }); renderVeic(); });
  $('q').addEventListener('input', () => { S.f.q = $('q').value; renderVeic(); });
  $('qclear').onclick = () => { $('q').value = ''; S.f.q = ''; renderVeic(); $('q').focus(); };
  $('qchips').addEventListener('click', e => { const c = e.target.closest('.qc'); if (!c) return; const re = /(-?)(?:([a-zA-Z]+):)?(?:"([^"]+)"|(\S+))/g, partes = []; let m; while ((m = re.exec(S.f.q))) partes.push(m[0]); partes.splice(+c.dataset.i, 1); $('q').value = S.f.q = partes.join(' '); renderVeic(); });
  $('qhelp').addEventListener('click', e => { const b = e.target.closest('button[data-k]'); if (!b) return; const q = $('q'); q.value = (q.value.trim() + ' ' + b.dataset.k + ':').trim(); S.f.q = q.value; q.focus(); renderVeic(); });
  $('fStatus').addEventListener('change', () => { S.f.status = $('fStatus').value; renderVeic(); });
  document.addEventListener('click', e => {
    const f = e.target.closest('[data-tf]'); if (f) { S.tFiltro = f.dataset.tf; renderTorre(); return; }
    const v = e.target.closest('[data-tv]'); if (v) { const id = v.dataset.tv; S.tSel = id; const m0 = TM.mk[id]; if (m0 && TM.map) { const ll = m0.getLatLng(); renderTorre(); TM.map.setView(ll, Math.max(TM.map.getZoom(), 10)); const m1 = TM.mk[id]; if (m1) m1.openPopup(); } else openDrawer(id); }
  });
  $('tmSat').onclick = () => { TM.sat = !TM.sat; $('tmSat').classList.toggle('on', TM.sat); tmTiles(); };
  $('sXlsx').onclick = () => xlsx();
  $('tmFit').onclick = () => { if (TM.map && TM.pts.length) TM.map.fitBounds(TM.pts, { padding: [40, 40], maxZoom: 10 }); };
  $('fLinha').onchange = () => { S.f.linha = $('fLinha').value; renderVeic(); }; $('fAtraso').onclick = () => { S.f.atraso = !S.f.atraso; renderVeic(); }; $('fRisco').onclick = () => { S.f.risco = !S.f.risco; renderVeic(); }; $('fSemVeic').onclick = () => { S.f.semveic = !S.f.semveic; renderVeic(); };
  $('btnCsv').onclick = csv; $('btnXlsx').onclick = xlsx; $('btnCarga').onclick = xlsxCarga; $('btnRefresh').onclick = () => coletar();
  $('dPrev').onclick = () => setDay(addDay(S.day, -1)); $('dNext').onclick = () => setDay(addDay(S.day, 1)); $('dToday').onclick = () => setDay(opDayStr(wallNow())); $('day').onchange = () => $('day').value && setDay($('day').value);
  $('auto').onchange = auto;
  $('btnTheme').onclick = () => { const h = document.documentElement; h.dataset.theme = h.dataset.theme === 'dark' ? 'light' : 'dark'; chrome.storage.local.set({ saidaTema: h.dataset.theme }); };
  $('btnTv').onclick = () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); };
  $('btnCfg').onclick = () => { $('cSc').value = S.cfg.sc; $('cTol').value = S.cfg.tol; $('cRisco').value = S.cfg.risco; $('cLacre').value = S.cfg.lacre; $('cDet').checked = S.cfg.det; $('cGps').checked = S.cfg.gps !== false; $('cTu').value = S.tu; $('cTp').value = S.tp; $('cfg').showModal(); };
  $('cSave').onclick = () => { S.cfg = { sc: $('cSc').value.trim() || S.cfg.sc, tol: +$('cTol').value || 15, risco: +$('cRisco').value || 120, lacre: +$('cLacre').value || 30, det: $('cDet').checked, gps: $('cGps').checked }; S.tu = $('cTu').value.trim(); S.tp = $('cTp').value; S.gps.clear(); chrome.storage.local.set({ [CFGK]: S.cfg, tUser: S.tu, tPass: S.tp }); coletar(); };
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeDrawer(); else if (e.key === 'v' && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) { S.vmode = S.vmode === 'table' ? 'cards' : 'table'; S.tab = 'veic'; render(); } else if (e.key === '/' && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); S.tab = 'veic'; render(); $('q').focus(); } else if (e.key === 'r' && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) coletar(); });
  setInterval(() => { const n = wallNow(); $('clock').textContent = p2(n.getUTCHours()) + ':' + p2(n.getUTCMinutes()) + ':' + p2(n.getUTCSeconds()); }, 1000);
  setInterval(() => { if (S.A && S.items) { analisar(); render(); } }, 60000);       // contagens regressivas e riscos acompanham o relógio sem nova chamada ao JMS
}
(async function init() {
  const sv = await chrome.storage.local.get([CFGK, 'saidaAuto', 'saidaTema', 'saidaModo', 'tUser', 'tPass']); S.tu = sv.tUser || ''; S.tp = sv.tPass || ''; if (sv.saidaModo === 'cards' || sv.saidaModo === 'table') S.vmode = sv.saidaModo;
  if (sv[CFGK]) Object.assign(S.cfg, sv[CFGK]); if (sv.saidaAuto != null) $('auto').value = String(sv.saidaAuto); if (sv.saidaTema === 'dark' && !/embed=1/.test(location.search)) document.documentElement.dataset.theme = 'dark';
  { const q = new URLSearchParams(location.search); if (TABS.includes(q.get('tab'))) S.tab = q.get('tab'); if (q.get('modo') === 'cards' || q.get('modo') === 'table') S.vmode = q.get('modo'); if (/^T[123]$/.test(q.get('turno') || '')) S.scope = q.get('turno'); }
  $('day').value = S.day; bind(); auto(); render(); coletar();
})();
