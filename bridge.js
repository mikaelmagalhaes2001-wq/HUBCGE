'use strict';
/* Ponte com o app desktop (PainelCGE.exe): WebSocket só em 127.0.0.1.
   - Sincroniza chrome.storage.local e chrome.storage.session (token, credenciais, histórico, ajustes) nos dois sentidos.
   - Executa a pedido do app o que só o Chrome consegue: consultas dentro da aba do JMS (sessão/cookies), abas, mensagens internas.
   Importar ANTES dos demais módulos do background (guarda os ouvintes de onMessage para poder acioná-los). */
const PORTA = 38765;
const URL_APP = `ws://127.0.0.1:${PORTA}`;

const ouvintes = [];
{
  const alvo = chrome.runtime.onMessage, orig = alvo.addListener.bind(alvo);
  alvo.addListener = (fn, ...r) => { ouvintes.push(fn); return orig(fn, ...r); };
}

let ws = null, aberto = false, tentando = false, hb = null;
globalThis.__appConectado = () => aberto;

const igual = (a, b) => { try { return JSON.stringify(a) === JSON.stringify(b); } catch (_) { return false; } };
const enviar = (o) => { if (aberto && ws && ws.readyState === 1) { try { ws.send(JSON.stringify(o)); } catch (_) {} } };

// ---------- storage: extensão -> app ----------
chrome.storage.onChanged.addListener((mud, area) => {
  if (!aberto || (area !== 'local' && area !== 'session')) return;
  const itens = {}, remover = [];
  for (const [k, v] of Object.entries(mud)) { if ('newValue' in v) itens[k] = v.newValue; else remover.push(k); }
  if (Object.keys(itens).length || remover.length) enviar({ t: 'storage', area, itens, remover });
});

async function aplicar(area, itens, remover) {
  const st = chrome.storage[area];
  const atual = await st.get(null);
  const mudar = {};
  for (const [k, v] of Object.entries(itens || {})) if (!igual(atual[k], v)) mudar[k] = v;
  if (Object.keys(mudar).length) await st.set(mudar);
  const rem = (remover || []).filter((k) => k in atual);
  if (rem.length) await st.remove(rem);
}

// ---------- chamadas do app ----------
const abaJms = async () => (await chrome.tabs.query({ url: 'https://jmsbr.jtjms-br.com/*' }))[0] || null;

const metodos = {
  'tabs.query': (p) => chrome.tabs.query(p || {}),
  'tabs.get': (p) => chrome.tabs.get(p.id),
  'tabs.create': (p) => chrome.tabs.create(p),
  'tabs.update': (p) => chrome.tabs.update(p.id, p.props),
  'tabs.reload': (p) => chrome.tabs.reload(p.id),
  'tabs.remove': (p) => chrome.tabs.remove(p.id),
  async 'jms.fetch'(p) {
    const tab = p.tabId ? { id: p.tabId } : await abaJms();
    if (!tab) throw new Error('Sem aba do JMS aberta no Chrome');
    const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, args: [p.url, p.init || {}], func: async (u, i) => {
      try { const r = await fetch(u, i); return { status: r.status, ok: r.ok, texto: await r.text() }; } catch (e) { return { erro: String(e) }; } } });
    return res && res.result;
  },
  async 'scripting.exec'(p) {
    const [res] = await chrome.scripting.executeScript({ target: { tabId: p.tabId }, args: [p.src, p.args || []], world: p.world || 'MAIN',
      func: async (src, args) => { try { return await (0, eval)('(' + src + ')')(...args); } catch (e) { return { __erro: String(e) }; } } });
    return res && res.result;
  },
  'runtime.sendMessage'(p) {
    return new Promise((ok) => {
      let feito = false;
      const resp = (v) => { if (!feito) { feito = true; ok(v); } };
      let assincrono = false;
      for (const fn of ouvintes) { try { if (fn(p.msg, { id: chrome.runtime.id, origem: 'app' }, resp) === true) assincrono = true; } catch (_) {} }
      if (!assincrono) resp(undefined);
      setTimeout(() => resp(undefined), 120000);
    });
  }
};

async function tratar(m) {
  if (m.t === 'storage') return aplicar(m.area, m.itens, m.remover);
  if (m.t === 'snapshot') { // mescla chaves que só existem no app; em conflito vale a do Chrome
    for (const area of ['local', 'session']) {
      const doApp = (m[area] || {}), atual = await chrome.storage[area].get(null), novo = {};
      for (const [k, v] of Object.entries(doApp)) if (!(k in atual)) novo[k] = v;
      if (Object.keys(novo).length) await chrome.storage[area].set(novo);
    }
    return;
  }
  if (m.t === 'rpc') {
    try { enviar({ t: 'rpc-res', id: m.id, ok: true, v: await metodos[m.m](m.p) }); }
    catch (e) { enviar({ t: 'rpc-res', id: m.id, ok: false, e: String((e && e.message) || e) }); }
  }
}

// ---------- conexão ----------
function conectar() {
  if (tentando || (ws && ws.readyState <= 1)) return;
  tentando = true;
  try { ws = new WebSocket(URL_APP); } catch (_) { tentando = false; return; }
  ws.onopen = async () => {
    tentando = false; aberto = true;
    enviar({ t: 'hello', id: chrome.runtime.id, versao: chrome.runtime.getManifest().version });
    enviar({ t: 'snapshot', local: await chrome.storage.local.get(null), session: await chrome.storage.session.get(null) });
    clearInterval(hb); hb = setInterval(() => enviar({ t: 'ping' }), 20000);
    chrome.storage.session.set({ appConectado: true }).catch(() => {});
  };
  ws.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch (_) { return; } tratar(m); };
  const fim = () => { tentando = false; if (aberto) chrome.storage.session.set({ appConectado: false }).catch(() => {}); aberto = false; clearInterval(hb); ws = null; };
  ws.onclose = fim; ws.onerror = () => { try { ws.close(); } catch (_) {} fim(); };
}
conectar();
chrome.alarms.create('ponte', { periodInMinutes: 0.5 });
chrome.alarms.onAlarm.addListener((a) => { if (a.name === 'ponte') conectar(); });
chrome.runtime.onStartup.addListener(conectar);
chrome.runtime.onInstalled.addListener(conectar);
