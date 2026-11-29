'use strict';
/* Falha operacional — página própria do Hub. Usa a mesma tela do painel (previsao/falha-ui.js). Só leitura. */
const BASE = { baseCode: '53102', baseSimple: 'CGE' };
FALHA_UI.mount(document.getElementById('app'), {
  base: BASE,
  fetchDia: async (dia, back) => {
    const tabs = await chrome.tabs.query({ url: 'https://jmsbr.jtjms-br.com/*' });
    if (!tabs.length) throw new Error('Abra o JMS (jmsbr.jtjms-br.com) e faça login neste Chrome; depois clique em Analisar período.');
    const tab = tabs.find((t) => t.active) || tabs[0];
    const [inj] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, world: 'MAIN', func: jmsCollect, args: [Object.assign({ day: dia, back }, BASE)] });
    if (!inj || !inj.result) throw new Error('O JMS não devolveu dados. Recarregue a aba do JMS e tente de novo.');
    return inj.result.items;
  },
});
