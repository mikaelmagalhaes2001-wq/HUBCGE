'use strict';
/* Hub CGE · versão SITE.
   Recria no navegador comum as APIs "chrome.*" que a extensão usava, para que TODOS os módulos rodem sem alteração de lógica:
   - chrome.storage (local/session) em IndexedDB, com onChanged entre abas e quadros;
   - chrome.runtime.sendMessage/onMessage entre abas (BroadcastChannel) e um "background" único (quadro oculto na aba líder);
   - chrome.tabs/scripting: a "aba do JMS" é virtual — o código que rodaria dentro dela roda aqui mesmo, com o token informado;
   - fetch para o JMS e serviços sem CORS passa pelo proxy do site (/api/proxy), que envia Origin/Referer do JMS;
   - alarms, notifications, downloads, offscreen, action, contextMenus e permissions emulados.
   O token do JMS é pedido na primeira visita (tela de entrada) e fica guardado neste navegador. */
(function () {
  if (typeof window === 'undefined') return;
  if (window.chrome && window.chrome.runtime && window.chrome.runtime.id && !window.HUB_WEB) return; // dentro da extensão de verdade
  window.HUB_WEB = true;

  const SCRIPT = document.currentScript && document.currentScript.src;
  const ROOT = new URL('../', SCRIPT || location.href).href; // raiz do site (a pasta acima de /web/)
  // acesso por usuário/grupo: o auth.js é carregado já aqui (antes dos scripts da página) e esconde a tela até saber quem entrou
  try { if (document.readyState === 'loading' && !/\/web\/bg\.html/.test(location.pathname)) document.write('<script src="' + ROOT + 'web/auth.js"><\/script>'); } catch (_) {}
  const PROXY = ROOT + 'api/proxy?u=';
  const CTX = (window === top ? 'page' : 'frame') + ':' + Math.random().toString(36).slice(2) + Date.now().toString(36);
  const IS_BG = /\/web\/bg\.html(\?|#|$)/.test(location.pathname + location.search);
  const IS_TOP = window === top;
  const JMS_HOME = 'https://jmsbr.jtjms-br.com/';
  const VERSAO = '2.114.0';

  // ---------------------------------------------------------------- utilidades
  const ev = () => {
    const l = [];
    return { addListener: (f) => { if (typeof f === 'function' && !l.includes(f)) l.push(f); }, removeListener: (f) => { const i = l.indexOf(f); if (i >= 0) l.splice(i, 1); },
      hasListener: (f) => l.includes(f), hasListeners: () => l.length > 0, _l: l, _fire: (...a) => { for (const f of l.slice()) { try { f(...a); } catch (e) { console.error(e); } } } };
  };
  const comCb = (p, cb) => { if (typeof cb === 'function') p.then((v) => cb(v), () => cb(undefined)); return p; };
  const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  const limparToken = (t) => String(t || '').replace(/^\s*(authtoken:?)\s*/i, '').replace(/^"|"$/g, '').trim();

  // ---------------------------------------------------------------- storage (IndexedDB + cache + BroadcastChannel)
  const chSt = new BroadcastChannel('hubcge-storage');
  const caches = { local: new Map(), session: new Map() };
  const onChanged = ev();
  let db = null;
  const abrirDb = () => new Promise((ok, erro) => {
    const r = indexedDB.open('hubcge', 1);
    r.onupgradeneeded = () => { const d = r.result; for (const n of ['local', 'session']) if (!d.objectStoreNames.contains(n)) d.createObjectStore(n); };
    r.onsuccess = () => ok(r.result); r.onerror = () => erro(r.error);
  });
  const fila = [];
  const pronto = (async () => {
    try {
      db = await abrirDb();
      for (const area of ['local', 'session']) {
        await new Promise((ok) => {
          const tx = db.transaction(area, 'readonly'), st = tx.objectStore(area), cur = st.openCursor();
          cur.onsuccess = () => { const c = cur.result; if (c) { caches[area].set(String(c.key), c.value); c.continue(); } else ok(); };
          cur.onerror = () => ok();
        });
      }
    } catch (e) { console.warn('IndexedDB indisponível; usando só a memória desta aba.', e); }
    for (const m of fila.splice(0)) aplicarRemoto(m);
  })();
  let carregado = false; pronto.then(() => { carregado = true; });
  function gravarDb(area, set, rem) {
    if (!db) return Promise.resolve();
    return new Promise((ok) => {
      try {
        const tx = db.transaction(area, 'readwrite'), st = tx.objectStore(area);
        for (const [k, v] of Object.entries(set || {})) st.put(v, k);
        for (const k of rem || []) st.delete(k);
        tx.oncomplete = () => ok(); tx.onerror = () => ok(); tx.onabort = () => ok();
      } catch (_) { ok(); }
    });
  }
  function aplicarRemoto(m) {
    if (!carregado) { fila.push(m); return; }
    const c = caches[m.area]; if (!c) return;
    for (const [k, ch] of Object.entries(m.changes)) { if ('newValue' in ch) c.set(k, ch.newValue); else c.delete(k); }
    onChanged._fire(m.changes, m.area);
    areaObj[m.area].onChanged._fire(m.changes);
  }
  chSt.onmessage = (e) => { const m = e.data; if (m && m.area) aplicarRemoto(m); };

  function areaApi(area) {
    const c = () => caches[area];
    const obj = {
      onChanged: ev(), QUOTA_BYTES: 1e12,
      get(keys, cb) {
        return comCb(pronto.then(() => {
          const s = c(), o = {};
          if (keys == null) { for (const [k, v] of s) o[k] = clone(v); return o; }
          if (typeof keys === 'string') keys = [keys];
          if (Array.isArray(keys)) { for (const k of keys) if (s.has(k)) o[k] = clone(s.get(k)); return o; }
          for (const [k, d] of Object.entries(keys)) o[k] = s.has(k) ? clone(s.get(k)) : d;
          return o;
        }), cb);
      },
      set(items, cb) {
        return comCb(pronto.then(async () => {
          const s = c(), changes = {}, put = {};
          for (const [k, v0] of Object.entries(items || {})) {
            if (v0 === undefined) continue;
            const v = clone(v0), old = s.has(k) ? s.get(k) : undefined;
            s.set(k, v); put[k] = v;
            changes[k] = old === undefined ? { newValue: clone(v) } : { oldValue: clone(old), newValue: clone(v) };
          }
          if (!Object.keys(changes).length) return;
          await gravarDb(area, put, []);
          chSt.postMessage({ area, changes });
          onChanged._fire(changes, area); obj.onChanged._fire(changes);
        }), cb);
      },
      remove(keys, cb) {
        return comCb(pronto.then(async () => {
          const s = c(), changes = {}, rem = [];
          for (const k of [].concat(keys || [])) if (s.has(k)) { changes[k] = { oldValue: clone(s.get(k)) }; s.delete(k); rem.push(k); }
          if (!rem.length) return;
          await gravarDb(area, {}, rem);
          chSt.postMessage({ area, changes });
          onChanged._fire(changes, area); obj.onChanged._fire(changes);
        }), cb);
      },
      clear(cb) { return comCb(pronto.then(() => obj.remove(Array.from(c().keys()))), cb); },
      getBytesInUse(_k, cb) { return comCb(Promise.resolve(0), typeof _k === 'function' ? _k : cb); },
      setAccessLevel() { return Promise.resolve(); }
    };
    return obj;
  }
  const areaObj = { local: areaApi('local'), session: areaApi('session') };

  // ---------------------------------------------------------------- runtime: mensagens entre abas/quadros + background
  const chRt = new BroadcastChannel('hubcge-runtime');
  const onMessage = ev();
  const pendentes = new Map();
  let bgVivo = IS_BG, avisoBg = null;
  const bgPronto = new Promise((ok) => { avisoBg = ok; if (IS_BG) ok(); });
  function despachar(msg, remetente, responder) {
    let respondeu = false, assinc = false;
    const resp = (v) => { if (respondeu) return; respondeu = true; responder(v); };
    for (const f of onMessage._l.slice()) {
      try { const r = f(clone(msg), remetente, resp); if (r === true) assinc = true; else if (r && typeof r.then === 'function') { assinc = true; r.then(resp, () => resp(undefined)); } } catch (e) { console.error(e); }
    }
    return { respondeu, assinc };
  }
  chRt.onmessage = (e) => {
    const m = e.data; if (!m || m.from === CTX) return;
    if (m.t === 'bg?' && IS_BG) { if (bgCarregado) chRt.postMessage({ t: 'bg!', from: CTX }); return; }
    if (m.t === 'bg!') { bgVivo = true; avisoBg(); return; }
    if (m.t === 'req') {
      const remetente = { id: 'hubcge-web', origin: location.origin, url: m.url, tab: m.tab ? { id: m.tab, url: m.url } : undefined };
      let enviado = false;
      const { respondeu, assinc } = despachar(m.msg, remetente, (v) => { enviado = true; chRt.postMessage({ t: 'res', id: m.id, from: CTX, v: v === undefined ? null : clone(v), vazio: v === undefined }); });
      if (!enviado) chRt.postMessage({ t: 'ack', id: m.id, from: CTX, pend: assinc && !respondeu });
      return;
    }
    const p = pendentes.get(m.id); if (!p) return;
    if (m.t === 'res') { pendentes.delete(m.id); clearTimeout(p.tm); p.ok(m.vazio ? undefined : m.v); }
    else if (m.t === 'ack' && m.pend) { p.pend = true; }
  };
  let bgCarregado = false;
  if (!IS_BG) chRt.postMessage({ t: 'bg?', from: CTX });
  else window.addEventListener('load', () => { bgCarregado = true; chRt.postMessage({ t: 'bg!', from: CTX }); });

  function enviarMensagem(msg, cb) {
    const p = (async () => {
      if (!bgVivo) await Promise.race([bgPronto, new Promise((r) => setTimeout(r, 8000))]);
      return new Promise((ok) => {
        const id = CTX + ':' + Math.random().toString(36).slice(2);
        const reg = { ok, pend: false, tm: null };
        pendentes.set(id, reg);
        // sem ninguém "segurando" a resposta em 400 ms, termina vazio (como no Chrome sem ouvinte assíncrono)
        const verificar = () => { if (!pendentes.has(id)) return; if (reg.pend) { reg.tm = setTimeout(() => { pendentes.delete(id); ok(undefined); }, 15 * 60e3); return; } pendentes.delete(id); ok(undefined); };
        reg.tm = setTimeout(verificar, 400);
        chRt.postMessage({ t: 'req', id, from: CTX, msg: clone(msg), url: location.href, tab: IS_BG ? 0 : 1 });
      });
    })();
    return comCb(p, cb);
  }

  // ---------------------------------------------------------------- alarmes
  const onAlarm = ev(), alarmes = new Map();
  const alarms = {
    onAlarm,
    create(nome, info) {
      if (typeof nome === 'object') { info = nome; nome = ''; }
      nome = nome || ''; info = info || {};
      alarms.clear(nome);
      const per = info.periodInMinutes ? Math.max(0.5, info.periodInMinutes) * 60e3 : 0;
      const atraso = info.when ? Math.max(0, info.when - Date.now()) : info.delayInMinutes != null ? Math.max(0.5, info.delayInMinutes) * 60e3 : per;
      const a = { name: nome, scheduledTime: Date.now() + atraso, periodInMinutes: info.periodInMinutes };
      const tocar = () => { a.scheduledTime = Date.now() + per; onAlarm._fire({ name: nome, scheduledTime: Date.now(), periodInMinutes: info.periodInMinutes }); };
      a.t = setTimeout(() => { if (per) { a.i = setInterval(tocar, per); tocar(); } else { alarmes.delete(nome); tocar(); } }, atraso);
      alarmes.set(nome, a);
      return Promise.resolve();
    },
    get(nome, cb) { if (typeof nome === 'function') { cb = nome; nome = ''; } const a = alarmes.get(nome || ''); return comCb(Promise.resolve(a ? { name: a.name, scheduledTime: a.scheduledTime, periodInMinutes: a.periodInMinutes } : undefined), cb); },
    getAll(cb) { return comCb(Promise.resolve(Array.from(alarmes.values()).map((a) => ({ name: a.name, scheduledTime: a.scheduledTime, periodInMinutes: a.periodInMinutes }))), cb); },
    clear(nome, cb) { if (typeof nome === 'function') { cb = nome; nome = ''; } const a = alarmes.get(nome || ''); if (a) { clearTimeout(a.t); clearInterval(a.i); alarmes.delete(nome || ''); } return comCb(Promise.resolve(!!a), cb); },
    clearAll(cb) { for (const k of Array.from(alarmes.keys())) alarms.clear(k); return comCb(Promise.resolve(true), cb); }
  };

  // ---------------------------------------------------------------- notificações (API do navegador)
  const onNotifClick = ev(), notifs = new Map();
  const notifications = {
    onClicked: onNotifClick, onClosed: ev(), onButtonClicked: ev(),
    create(id, o, cb) {
      if (typeof id === 'object') { cb = o; o = id; id = ''; }
      id = id || 'n' + Date.now();
      try {
        if ('Notification' in window && Notification.permission === 'granted') {
          const n = new Notification(o.title || 'Hub CGE', { body: o.message || '', icon: o.iconUrl || ROOT + 'icons/icon128.png', tag: id, requireInteraction: !!o.requireInteraction });
          n.onclick = () => { try { window.focus(); } catch (_) {} onNotifClick._fire(id); };
          notifs.set(id, n);
        }
      } catch (_) {}
      return comCb(Promise.resolve(id), cb);
    },
    clear(id, cb) { const n = notifs.get(id); if (n) { try { n.close(); } catch (_) {} notifs.delete(id); } return comCb(Promise.resolve(!!n), cb); },
    update(id, o, cb) { return comCb(notifications.create(id, o).then(() => true), cb); },
    getPermissionLevel(cb) { return comCb(Promise.resolve('granted'), cb); }
  };

  // ---------------------------------------------------------------- abas: a "aba do JMS" é virtual
  const ehJms = (u) => /^https?:\/\/([a-z0-9-]+\.)*jtjms-br\.com/i.test(String(u || ''));
  const abasVirtuais = new Map();
  let proxId = 900000;
  const abaJms = (url) => ({ id: 900000, windowId: 1, index: 0, url: url || JMS_HOME, title: 'JMS', status: 'complete', active: true, pinned: false, highlighted: true, incognito: false, discarded: false });
  abasVirtuais.set(900000, abaJms());
  const casaPadrao = (pad, url) => {
    const re = new RegExp('^' + String(pad).replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$', 'i');
    return re.test(url);
  };
  const tabs = {
    onUpdated: ev(), onRemoved: ev(), onActivated: ev(), onCreated: ev(),
    query(q, cb) {
      q = q || {};
      let out = [];
      const pads = q.url ? [].concat(q.url) : null;
      if (pads) {
        out = Array.from(abasVirtuais.values()).filter((t) => pads.some((p) => casaPadrao(p, t.url)));
      } else {
        out = [{ id: 1, windowId: 1, index: 0, url: location.href, title: document.title, status: 'complete', active: true }];
      }
      return comCb(Promise.resolve(out), cb);
    },
    get(id, cb) { const t = abasVirtuais.get(id) || { id, windowId: 1, url: location.href, status: 'complete', active: true }; return comCb(Promise.resolve(t), cb); },
    create(p, cb) {
      p = p || {};
      const url = p.url ? new URL(p.url, ROOT).href : ROOT + 'hub.html';
      if (p.active === false) { // a extensão abria a tela (JMS, sorter) escondida só para ler/acionar algo: aqui é virtual
        const t = abaJms(url); t.id = ++proxId; t.active = false; abasVirtuais.set(t.id, t); return comCb(Promise.resolve(t), cb);
      }
      let w = null; try { w = window.open(url, '_blank', 'noopener'); } catch (_) {}
      return comCb(Promise.resolve({ id: ++proxId, windowId: 1, url, status: 'complete', active: p.active !== false, _w: !!w }), cb);
    },
    update(id, props, cb) { if (typeof id === 'object') { props = id; } if (props && props.url && !ehJms(props.url)) { try { location.href = new URL(props.url, ROOT).href; } catch (_) {} } return comCb(Promise.resolve(abasVirtuais.get(id) || { id }), cb); },
    reload(_id, _p, cb) { return comCb(Promise.resolve(), typeof _p === 'function' ? _p : cb); },
    remove(id, cb) { for (const i of [].concat(id)) if (i !== 900000) abasVirtuais.delete(i); return comCb(Promise.resolve(), cb); },
    sendMessage(_id, msg, cb) { return enviarMensagem(msg, cb); },
    getCurrent(cb) { return comCb(Promise.resolve({ id: 1, url: location.href }), cb); }
  };
  const windows = { update: () => Promise.resolve({ id: 1 }), getCurrent: (cb) => comCb(Promise.resolve({ id: 1, focused: true, state: 'normal' }), cb), create: (p) => tabs.create({ url: (p && [].concat(p.url)[0]) || undefined }), onRemoved: ev(), WINDOW_ID_CURRENT: -2 };

  // código que a extensão injetava na aba do JMS: roda aqui (o fetch abaixo leva ao JMS pelo proxy, com o token)
  const scripting = {
    async executeScript(o) {
      const fn = o && o.func, args = (o && o.args) || [];
      if (!fn) return [{ frameId: 0, result: undefined }];
      const src = String(fn);
      // automações de tela do JMS (clicar em "Consultar", ler o texto da página) não existem no site: os cabeçalhos padrão já valem
      if ((/querySelectorAll/.test(src) && /\.click\(\)/.test(src)) || /innerText/.test(src)) return [{ frameId: 0, result: null }];
      sincronizarYl();
      const result = await fn(...args);
      return [{ frameId: 0, documentId: 'web', result }];
    },
    insertCSS: () => Promise.resolve(), removeCSS: () => Promise.resolve(), registerContentScripts: () => Promise.resolve()
  };

  // ---------------------------------------------------------------- fetch: JMS e serviços sem CORS pelo proxy do site
  const VIA_PROXY = /^https?:\/\/(([a-z0-9-]+\.)*jtjms-br\.com|consultadanfe\.com|portal\.techis\.com\.br|open\.feishu\.cn|open\.larksuite\.com|hooks\.slack\.com|discord\.com|([a-z0-9-]+\.)*webhook\.office\.com|([a-z0-9-]+\.)*logic\.azure\.com)(:\d+)?\//i;
  const fetchOrig = window.fetch.bind(window);
  let avisouExpirado = 0;
  async function fetchWeb(input, init) {
    let url = typeof input === 'string' ? input : input instanceof URL ? input.href : input && input.url;
    if (url && VIA_PROXY.test(url)) {
      init = Object.assign({}, init || {});
      if (input instanceof Request) {
        init.method = init.method || input.method;
        if (!init.headers) init.headers = input.headers;
        if (init.body == null && !/^(GET|HEAD)$/i.test(input.method)) init.body = await input.clone().arrayBuffer();
        if (!init.signal) init.signal = input.signal;
      }
      delete init.credentials; delete init.mode; delete init.referrer; delete init.referrerPolicy;
      const r = await fetchOrig(PROXY + encodeURIComponent(url), init);
      if (r.status === 401 && r.headers.get('x-hub-auth')) { try { (window.top.HubAuth || window.HubAuth).irLogin(); } catch (_) { location.href = ROOT + 'login.html'; } return r; }   // a sessão do Hub acabou
      if (/jtjms-br\.com/i.test(url)) vigiarToken(r);
      return r;
    }
    return fetchOrig(input, init);
  }
  window.fetch = fetchWeb;

  // ---------------------------------------------------------------- sorter (rede local) pela ponte do Tailscale
  // http://10.1.164.9/... (e outros IPs de rede local) → https://<maquina>.<tailnet>.ts.net/__s/... com a chave da ponte
  const IP_LOCAL = /^http:\/\/(10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?(\/|$)/i;
  const PONTE_K = 'hubPonteSorter';
  const lerPonte = () => { try { const o = JSON.parse(localStorage.getItem(PONTE_K) || '{}'); return { url: String(o.url || 'http://127.0.0.1:8790').trim().replace(/\/+$/, ''), chave: String(o.chave || '').trim() }; } catch (_) { return { url: 'http://127.0.0.1:8790', chave: '' }; } };
  // a ponte local pode estar na 8790 (app da casa / .cmd) ou na 8791: tenta a salva primeiro e depois a outra
  const candidatas = (url) => { const m = /^(https?:\/\/(?:127\.0\.0\.1|localhost)):(8790|8791)$/i.exec(url); return m ? [url, m[1] + ':' + (m[2] === '8790' ? '8791' : '8790')] : [url]; };
  let ultimaOk = '';
  async function fetchSorter(url, init) {
    const pt = lerPonte();
    if (!pt.url || !pt.chave) throw new TypeError('Sorter: abra o app "Ponte do Sorter - Casa", clique em "Copiar chave do site" e cole no módulo Token → Ponte do sorter.');
    const u = new URL(url);
    init = Object.assign({}, init || {});
    const h = new Headers(init.headers || {}); h.set('x-hub-chave', pt.chave); h.set('x-sorter-base', u.origin);
    init.headers = h; delete init.credentials; init.mode = 'cors';
    let erro;
    for (const base of [ultimaOk].concat(candidatas(pt.url)).filter((x, i, l) => x && l.indexOf(x) === i)) {
      try { const r = await fetchOrig(base + '/__s' + u.pathname + u.search, init); ultimaOk = base; return r; }
      catch (e) { erro = e; if (init.signal && init.signal.aborted) throw e; }
    }
    throw erro;
  }
  window.fetch = function (input, init) {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input && input.url;
    if (url && IP_LOCAL.test(url)) {
      if (input instanceof Request && !init) init = { method: input.method, headers: input.headers, signal: input.signal };
      return fetchSorter(url, init);
    }
    return fetchWeb(input, init);
  };
  function vigiarToken(r) {
    if (r.status === 401) return tokenExpirou();
    const ct = r.headers.get('content-type') || '';
    if (!/json/i.test(ct)) return;
    r.clone().text().then((t) => { if (t.length < 400 && /"code"\s*:\s*(401|135010022)\b/.test(t)) tokenExpirou(); }).catch(() => {});
  }
  function tokenExpirou() {
    if (Date.now() - avisouExpirado < 60e3) return; avisouExpirado = Date.now();
    const alvo = (() => { try { return top.HubWeb; } catch (_) { return null; } })() || window.HubWeb;
    if (alvo && alvo.pedirToken) alvo.pedirToken('O JMS recusou o token (sessão expirada?). Cole um token novo para continuar.');
  }

  // ---------------------------------------------------------------- token (entrada manual)
  // As funções que rodavam "dentro do JMS" leem localStorage.YL_TOKEN: mantém igual ao token informado.
  let tokenAtual = '';
  function sincronizarYl() { try { if (tokenAtual && localStorage.getItem('YL_TOKEN') !== tokenAtual) localStorage.setItem('YL_TOKEN', tokenAtual); } catch (_) {} }
  pronto.then(() => { const t = caches.session.get('token'); tokenAtual = limparToken(t); sincronizarYl(); });
  onChanged.addListener((c, area) => { if (area === 'session' && c.token) { tokenAtual = limparToken(c.token.newValue); sincronizarYl(); } });

  // cabeçalhos "aprendidos" do site: na extensão vinham da aba do JMS; aqui valem os padrões dos módulos
  const ALVOS = ['/operatingplatform/scanRecordQuery/listPage', '/transportation/tmsShipment/page', '/transportation/trackingDeatil/unloading/scan/page',
    '/businessindicator/bigdataReport/detail/trajectory_monitor_detail', '/businessindicator/bigdataReport/detail/center_missscan_next_detail',
    '/servicequality/breakage/rate/detailBreakageRateData', '/servicequality/breakage/rate/getBreakageRateData',
    '/servicequality/missingStatisticsReport/detailPage', '/servicequality/missingStatisticsReport/page',
    '/businessindicator/bigdataReport/detail/consolidated_statements',
    '/businessindicator/bigdataReport/detail/inward_transport_timely_rate_total', '/businessindicator/bigdataReport/detail/inward_transport_timely_rate_sum',
    '/businessindicator/bigdataReport/detail/inward_transport_timely_rate_detailed',
    '/businessindicator/bigdataReport/detail/departure_transport_timely_rate_verification', '/businessindicator/bigdataReport/detail/departure_transport_timely_sum_verification'];
  if (IS_BG) pronto.then(async () => {
    const a = clone(caches.session.get('aprendidos')) || {}; let mudou = false;
    for (const p of ALVOS) if (!a[p]) { a[p] = {}; mudou = true; }
    if (mudou) await areaObj.session.set({ aprendidos: a });
  });

  async function salvarToken(t) {
    t = limparToken(t);
    if (!t) return false;
    tokenAtual = t; sincronizarYl();
    await areaObj.session.set({ token: t, quando: Date.now(), manual: true });
    return true;
  }

  function telaToken(motivo, obrigatorio) {
    return new Promise((ok) => {
      if (document.getElementById('hubTokenGate')) return ok(false);
      const w = document.createElement('div'); w.id = 'hubTokenGate';
      w.innerHTML = `<style>
        #hubTokenGate{position:fixed;inset:0;z-index:2147483646;background:rgba(15,23,32,.72);display:flex;align-items:center;justify-content:center;padding:16px;font:14px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
        #hubTokenGate .bx{background:#fff;color:#1d2733;border-radius:12px;max-width:560px;width:100%;padding:22px 22px 18px;box-shadow:0 20px 60px rgba(0,0,0,.35)}
        #hubTokenGate h2{margin:0 0 6px;font-size:19px} #hubTokenGate p{margin:0 0 10px;color:#4a5866}
        #hubTokenGate textarea{width:100%;box-sizing:border-box;min-height:92px;font:12px ui-monospace,Consolas,monospace;border:1px solid #c9d2db;border-radius:8px;padding:8px;resize:vertical}
        #hubTokenGate .f{display:flex;gap:8px;justify-content:flex-end;margin-top:12px;flex-wrap:wrap}
        #hubTokenGate button{border:0;border-radius:8px;padding:9px 16px;font-weight:600;cursor:pointer;background:#e7ecf1;color:#1d2733}
        #hubTokenGate button.p{background:#c8102e;color:#fff} #hubTokenGate .er{color:#b00020;min-height:1em;margin-top:6px}
        #hubTokenGate details{margin:6px 0 10px;color:#4a5866} #hubTokenGate code{background:#f1f4f7;padding:1px 4px;border-radius:4px}
        @media (prefers-color-scheme: dark){#hubTokenGate .bx{background:#1d2733;color:#eef2f5}#hubTokenGate p,#hubTokenGate details{color:#b9c4cf}#hubTokenGate textarea{background:#121a22;color:#eef2f5;border-color:#3a4856}#hubTokenGate button{background:#2c3a48;color:#eef2f5}#hubTokenGate code{background:#2c3a48}}
      </style>
      <div class="bx" role="dialog" aria-modal="true" aria-labelledby="hubTkT">
        <h2 id="hubTkT">Token de acesso do JMS</h2>
        <p>${motivo || 'Para o Hub CGE puxar os dados, cole o token (authtoken) da sua sessão do JMS. Ele fica guardado só neste navegador.'}</p>
        <details><summary>Como pegar o token</summary>
          <ol style="margin:6px 0 0 18px;padding:0">
            <li>Entre no JMS (<code>jmsbr.jtjms-br.com</code>) e faça login.</li>
            <li>Aperte <b>F12</b> → aba <b>Console</b> e digite <code>localStorage.YL_TOKEN</code> + Enter.</li>
            <li>Copie o texto que aparecer (sem as aspas) e cole aqui.</li>
          </ol>
          <div style="margin-top:6px">Ou: F12 → <b>Rede</b> → qualquer chamada para <code>gw.jtjms-br.com</code> → cabeçalho <code>authtoken</code>.</div>
        </details>
        <textarea id="hubTkIn" spellcheck="false" placeholder="Cole aqui o token do JMS"></textarea>
        <div class="er" id="hubTkEr"></div>
        <div class="f">${obrigatorio ? '' : '<button type="button" id="hubTkCancel">Cancelar</button>'}<button type="button" class="p" id="hubTkOk">Entrar</button></div>
      </div>`;
      (document.body || document.documentElement).appendChild(w);
      const inp = w.querySelector('#hubTkIn'), er = w.querySelector('#hubTkEr');
      inp.value = tokenAtual && !obrigatorio ? tokenAtual : '';
      setTimeout(() => inp.focus(), 0);
      const fechar = (v) => { w.remove(); ok(v); };
      w.querySelector('#hubTkOk').onclick = async () => {
        const t = limparToken(inp.value);
        if (t.length < 16) { er.textContent = 'Esse token parece curto demais. Confira e cole de novo.'; return; }
        try { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {}); } catch (_) {}
        await salvarToken(t); fechar(true);
        if (obrigatorio) location.reload(); // primeira entrada: a tela recomeça já com o token
      };
      const c = w.querySelector('#hubTkCancel'); if (c) c.onclick = () => fechar(false);
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); w.querySelector('#hubTkOk').click(); } });
    });
  }

  window.HubWeb = {
    ROOT, versao: VERSAO,
    ponte: lerPonte,
    salvarPonte: (o) => { try { localStorage.setItem(PONTE_K, JSON.stringify({ url: String(o.url || '').trim().replace(/\/+$/, ''), chave: String(o.chave || '').trim() })); } catch (_) {} },
    testarPonte: async (o) => {
      const pt = o || lerPonte();
      if (!pt.url || !pt.chave) return { ok: false, msg: 'Preencha o endereço e a chave.' };
      try {
        let r = null, ultimoErro;
        for (const base of candidatas(String(pt.url).replace(/\/+$/, ''))) {
          try { r = await fetchOrig(base + '/__ping', { headers: { 'x-hub-chave': pt.chave }, signal: AbortSignal.timeout(12000) }); if (base !== pt.url) ultimaOk = base; break; } catch (e) { ultimoErro = e; }
        }
        if (!r) throw ultimoErro;
        const j = await r.json().catch(() => ({}));
        return r.ok ? { ok: true, msg: 'Ponte ok (v' + j.versao + ') · sorter ' + j.sorter + ': ' + j.respostaSorter } : { ok: false, msg: j.msg || 'HTTP ' + r.status };
      } catch (e) { return { ok: false, msg: 'Sem resposta. Abra o app "Ponte do Sorter - Casa" (versão 1.3 ou mais nova) neste computador e confira o endereço. (' + (e && e.message || e) + ')' }; }
    },
    token: () => tokenAtual,
    salvarToken,
    pedirToken: (motivo) => telaToken(motivo, false),
    sair: async () => { await areaObj.session.remove(['token', 'quando', 'manual']); try { localStorage.removeItem('YL_TOKEN'); } catch (_) {} tokenAtual = ''; telaToken('', true); }
  };

  // ---------------------------------------------------------------- downloads, offscreen e o resto
  const downloads = {
    download(o, cb) {
      const a = document.createElement('a'); a.href = o.url; a.download = (o.filename || '').split(/[\\/]/).pop() || 'arquivo';
      (document.body || document.documentElement).appendChild(a); a.click(); a.remove();
      return comCb(Promise.resolve(Date.now()), cb);
    },
    onChanged: ev(), search: () => Promise.resolve([])
  };
  let offFrame = null;
  const offscreen = {
    Reason: { DOM_PARSER: 'DOM_PARSER' },
    hasDocument: () => Promise.resolve(!!(offFrame && offFrame.isConnected)),
    createDocument(o) {
      if (offFrame && offFrame.isConnected) return Promise.reject(new Error('Only a single offscreen document may be created.'));
      offFrame = document.createElement('iframe'); offFrame.style.cssText = 'position:absolute;width:1280px;height:900px;left:-20000px;top:0;border:0;visibility:hidden';
      offFrame.src = new URL(o.url, ROOT).href; offFrame.setAttribute('aria-hidden', 'true');
      (document.body || document.documentElement).appendChild(offFrame);
      return Promise.resolve();
    },
    closeDocument() { if (offFrame) { offFrame.remove(); offFrame = null; } return Promise.resolve(); }
  };
  const onStartup = ev(), onInstalled = ev();
  const runtime = {
    id: 'hubcge-web',
    getURL: (p) => new URL(String(p || '').replace(/^\//, ''), ROOT).href,
    getManifest: () => ({ manifest_version: 3, name: 'Hub CGE · Análises JMS (J&T)', version: VERSAO }),
    getPlatformInfo: (cb) => comCb(Promise.resolve({ os: /Win/i.test(navigator.platform) ? 'win' : /Mac/i.test(navigator.platform) ? 'mac' : 'linux', arch: 'x86-64' }), cb),
    getContexts: (f) => Promise.resolve((f && [].concat(f.contextTypes || []).includes('OFFSCREEN_DOCUMENT') && offFrame && offFrame.isConnected) ? [{ contextType: 'OFFSCREEN_DOCUMENT', documentUrl: offFrame.src }] : []),
    sendMessage: (a, b, c) => { if (typeof a === 'string' && b !== undefined && typeof b !== 'function') return enviarMensagem(b, typeof c === 'function' ? c : undefined); return enviarMensagem(a, typeof b === 'function' ? b : c); },
    onMessage, onMessageExternal: ev(), onConnect: ev(), onStartup, onInstalled, onSuspend: ev(),
    connect: () => ({ postMessage() {}, onMessage: ev(), onDisconnect: ev(), disconnect() {} }),
    reload: () => location.reload(), openOptionsPage: () => Promise.resolve(),
    lastError: undefined
  };
  const noop = () => Promise.resolve();
  window.chrome = Object.assign(window.chrome || {}, {
    runtime,
    storage: { local: areaObj.local, session: areaObj.session, sync: areaObj.local, onChanged },
    tabs, windows, scripting, alarms, notifications, downloads, offscreen,
    action: { setBadgeText: noop, setBadgeBackgroundColor: noop, setTitle: noop, setIcon: noop, onClicked: ev() },
    contextMenus: { create: () => 0, remove: noop, removeAll: noop, update: noop, onClicked: ev() },
    permissions: { request: (_p, cb) => comCb(Promise.resolve(true), cb), contains: (_p, cb) => comCb(Promise.resolve(true), cb), onAdded: ev() },
    declarativeNetRequest: { updateDynamicRules: noop, updateSessionRules: noop, getDynamicRules: () => Promise.resolve([]) },
    webRequest: { onSendHeaders: ev(), onBeforeRequest: ev(), onBeforeSendHeaders: ev(), onCompleted: ev() }
  });

  // ---------------------------------------------------------------- background único: quadro oculto na aba "líder"
  if (IS_BG) {
    window.addEventListener('load', () => setTimeout(() => { onInstalled._fire({ reason: 'update', previousVersion: VERSAO }); onStartup._fire(); }, 50));
  } else if (IS_TOP) {
    const subirBg = () => {
      const f = document.createElement('iframe'); f.src = ROOT + 'web/bg.html'; f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1;
      f.style.cssText = 'position:absolute;width:1px;height:1px;left:-9999px;top:0;border:0;visibility:hidden';
      (document.body || document.documentElement).appendChild(f);
    };
    const quandoPronto = (fn) => (document.body ? fn() : document.addEventListener('DOMContentLoaded', fn, { once: true }));
    if (navigator.locks && navigator.locks.request) navigator.locks.request('hubcge-background', () => new Promise(() => quandoPronto(subirBg)));
    else quandoPronto(subirBg);
    // primeira visita: pede o token antes de qualquer consulta
    quandoPronto(() => pronto.then(() => { if (!limparToken(caches.session.get('token'))) telaToken('', true); }));
  }
})();
