'use strict';
import './bridge.js';
import './nfe-bg.js';
import './sorter/background.js';
import './piso-bg.js';
import './sacas-bg.js';
import './wesley-bg.js';
const ALVOS = ['/operatingplatform/scanRecordQuery/listPage', '/transportation/tmsShipment/page', '/transportation/trackingDeatil/unloading/scan/page',
  '/businessindicator/bigdataReport/detail/trajectory_monitor_detail', // + módulo Sem bipe de expedição
  '/businessindicator/bigdataReport/detail/center_missscan_next_detail', // + busca direta do sem bipe no recebimento
  '/servicequality/breakage/rate/detailBreakageRateData', '/servicequality/breakage/rate/getBreakageRateData', // + módulo Avarias
  '/servicequality/missingStatisticsReport/detailPage', '/servicequality/missingStatisticsReport/page', // + módulo Extravios
  '/businessindicator/bigdataReport/detail/consolidated_statements', // + módulo SemMov (Report Consolidado)
  '/businessindicator/bigdataReport/detail/inward_transport_timely_rate_total', '/businessindicator/bigdataReport/detail/inward_transport_timely_rate_sum',
  '/businessindicator/bigdataReport/detail/inward_transport_timely_rate_detailed', // + módulo Prazo SC→HUB
  '/businessindicator/bigdataReport/detail/departure_transport_timely_rate_verification', '/businessindicator/bigdataReport/detail/departure_transport_timely_sum_verification']; // + módulo Atraso SC→SC
// 1) Captura o cabeçalho "authtoken" que o próprio JMS envia ao gateway (guardado só na memória da sessão do navegador).
chrome.webRequest.onSendHeaders.addListener(async d => {
  if (d.tabId < 0) return;
  if (d.initiator && d.initiator.startsWith('chrome-extension://')) return; // ignora as chamadas do próprio painel
  // Aprende os cabeçalhos que o próprio site manda nas consultas que o painel usa (routeName, routerNameList etc.).
  try {
    const p = new URL(d.url).pathname;
    if (ALVOS.includes(p)) {
      const IGN = new Set(['accept', 'accept-encoding', 'accept-language', 'cache-control', 'connection', 'content-length', 'content-type', 'cookie', 'host', 'origin', 'pragma', 'referer', 'user-agent', 'authtoken', 'priority', 'dnt', 'upgrade-insecure-requests']);
      const o = {}; for (const x of d.requestHeaders || []) { const n = x.name.toLowerCase(); if (!IGN.has(n) && !n.startsWith('sec-')) o[x.name] = x.value; }
      const { aprendidos = {} } = await chrome.storage.session.get('aprendidos');
      aprendidos[p] = o; await chrome.storage.session.set({ aprendidos });
    }
  } catch (_) {}
  const h = (d.requestHeaders || []).find(x => x.name.toLowerCase() === 'authtoken');
  if (!h || !h.value) return;
  const { token } = await chrome.storage.session.get('token');
  if (token === h.value) return;
  await chrome.storage.session.set({ token: h.value, quando: Date.now(), manual: false });
}, { urls: ['https://*.jtjms-br.com/*'] }, ['requestHeaders', 'extraHeaders']);

// 1b) Prazo SC→HUB: aprende o SC e a regional que a página do JMS manda no corpo da consulta (só esses códigos ficam guardados).
chrome.webRequest.onBeforeRequest.addListener(d => {
  try {
    if (d.method !== 'POST' || (d.initiator && d.initiator.startsWith('chrome-extension://'))) return;
    const raw = d.requestBody && d.requestBody.raw && d.requestBody.raw[0] && d.requestBody.raw[0].bytes;
    if (!raw) return;
    const b = JSON.parse(new TextDecoder().decode(raw));
    const centro = b.destinationCenterCode || b.centerCode, fin = b.destinationFinanceCode || b.financeCode;
    if (!centro && !fin) return;
    chrome.storage.session.get('prazoCtx').then(({ prazoCtx = {} }) => chrome.storage.session.set({ prazoCtx: { ...prazoCtx, ...(centro ? { centro: String(centro) } : {}), ...(fin ? { fin: String(fin) } : {}), countryId: String(b.countryId || prazoCtx.countryId || '1') } }));
  } catch (_) {}
}, { urls: ['https://gw.jtjms-br.com/businessindicator/bigdataReport/detail/inward_transport_timely_rate_*'] }, ['requestBody']);

// 2) Clicar no ícone abre (ou foca) o painel numa aba.
chrome.action.onClicked.addListener(async () => {
  const url = chrome.runtime.getURL('hub.html');
  const abas = await chrome.tabs.query({ url });
  if (abas.length) { await chrome.tabs.update(abas[0].id, { active: true }); await chrome.windows.update(abas[0].windowId, { focused: true }); }
  else await chrome.tabs.create({ url });
});

// 3) As chamadas do painel ao gateway precisam parecer as do site do JMS (Origin/Referer).
async function regras() {
  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: [1],
    addRules: [{
      id: 1, priority: 1,
      action: { type: 'modifyHeaders', requestHeaders: [
        { header: 'Origin', operation: 'set', value: 'https://jmsbr.jtjms-br.com' },
        { header: 'Referer', operation: 'set', value: 'https://jmsbr.jtjms-br.com/' }
      ] },
      condition: { urlFilter: '||gw.jtjms-br.com/', initiatorDomains: [chrome.runtime.id],
        resourceTypes: ['xmlhttprequest'] }
    }]
  });
}
chrome.runtime.onInstalled.addListener(regras);
chrome.runtime.onStartup.addListener(regras);
chrome.runtime.onMessage.addListener((m, _s, resp) => {
  if (m && m.tipo === 'regras') { regras().then(() => resp({ ok: true }), e => resp({ ok: false, erro: String(e) })); return true; }
});



// Sem token: recarrega a aba do JMS para o site refazer as chamadas (e o token ser capturado).
chrome.runtime.onMessage.addListener((m, _s, resp) => {
  if (!m || m.tipo !== 'recarregarJms') return;
  chrome.tabs.query({ url: 'https://jmsbr.jtjms-br.com/*' }).then(t => {
    if (!t.length) return resp({ ok: false });
    chrome.tabs.reload(t[0].id).then(() => resp({ ok: true }), () => resp({ ok: false }));
  });
  return true;
});
// Ao instalar/atualizar a extensão, as abas do JMS já abertas não têm a captura: recarrega uma vez.
chrome.runtime.onInstalled.addListener(async () => {
  const { token } = await chrome.storage.session.get('token');
  if (token) return;
  for (const t of await chrome.tabs.query({ url: 'https://jmsbr.jtjms-br.com/*' })) chrome.tabs.reload(t.id).catch(() => {});
});
