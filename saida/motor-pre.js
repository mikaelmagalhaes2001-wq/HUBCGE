'use strict';
/* Carregado ANTES do painel. Na página invisível do motor (?motor=1) o navegador só oferece chrome.runtime:
   armazenamento e abas são pedidos ao service worker (piso-bg.js). Na tela normal não faz nada. */
(function () {
  window.__MOTOR = /[?&]motor=1/.test(location.search);
  if (!window.__MOTOR) return;
  const pedir = async m => { const r = await chrome.runtime.sendMessage(Object.assign({ para: 'sw' }, m)); if (r && r.erro) throw new Error(r.erro); return r; };
  const area = nome => ({ get: async k => (await pedir({ tipo: 'armazem', area: nome, op: 'get', arg: k })).v || {}, set: async o => { await pedir({ tipo: 'armazem', area: nome, op: 'set', arg: o }); } });
  window.__pedirSW = pedir;
  chrome.storage = { local: area('local'), session: area('session'), onChanged: { addListener() {} } };
  chrome.tabs = { query: async () => [] };
})();
