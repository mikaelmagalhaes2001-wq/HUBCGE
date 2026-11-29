'use strict';
/* MOTOR DO PISO EM SEGUNDO PLANO (lado do service worker).
   Mantém viva uma página invisível (offscreen) que roda o MESMO código do piso da tela de Saída de veículos, com o usuário em qualquer
   módulo ou sem nenhuma tela da extensão aberta. Funciona enquanto o Chrome estiver aberto e houver sessão do JMS. Somente leitura no JMS.
   A página invisível não tem acesso a chrome.storage nem às abas: ela pede ao service worker (daqui). */
const PAGINA = 'saida/dashboard.html?embed=1&motor=1';
let criando = null, ultimoErro = '';

async function temMotor() {
  if (chrome.runtime.getContexts) return (await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] })).length > 0;
  return !!(chrome.offscreen.hasDocument && await chrome.offscreen.hasDocument());
}
async function garantirMotor() {
  if (!chrome.offscreen) return false; // navegador/app sem página invisível: a tela de Saída volta a calcular sozinha
  try {
    if (await temMotor()) return true;
    if (!criando) criando = chrome.offscreen.createDocument({ url: PAGINA, reasons: ['DOM_PARSER'], justification: 'Manter o piso do CGE atualizado em segundo plano (somente leitura no JMS).' }).finally(() => { criando = null; });
    await criando; ultimoErro = ''; return true;
  } catch (e) {
    if (/single offscreen/i.test(String(e && e.message))) return true;
    ultimoErro = String((e && e.message) || e); console.warn('[Piso] não consegui ligar o motor:', ultimoErro); return false;
  }
}
const doProprio = s => s && s.id === chrome.runtime.id;
const AREAS = { local: 1, session: 1 };

// a mesma regra da tela: com uma aba do JMS aberta, a consulta sai de dentro dela; sem aba, o motor consulta direto
async function jmsPelaAba(url, init) {
  if (!/^https:\/\/gw\.jtjms-br\.com\//.test(String(url))) return { erro: 'endereço fora do JMS' };
  let tabs = []; try { tabs = await chrome.tabs.query({ url: 'https://jmsbr.jtjms-br.com/*' }); } catch (_) {}
  if (!tabs.length) return { semAba: true };
  const [res] = await chrome.scripting.executeScript({ target: { tabId: tabs[0].id }, args: [url, init], func: async (u, i) => { try { const r = await fetch(u, i); return { status: r.status, ok: r.ok, texto: await r.text() }; } catch (e) { return { erro: String(e) }; } } });
  return (res && res.result) || { erro: 'sem resposta da aba do JMS' };
}

chrome.runtime.onMessage.addListener((m, sender, resp) => {
  if (!m || m.para !== 'sw' || !doProprio(sender)) return false;
  const fim = p => { p.then(resp, e => resp({ erro: String((e && e.message) || e) })); return true; };
  if (m.tipo === 'armazem' && AREAS[m.area] && (m.op === 'get' || m.op === 'set')) return fim(chrome.storage[m.area][m.op](m.arg).then(v => ({ v: v || null })));
  if (m.tipo === 'jmsFetch') return fim(jmsPelaAba(m.url, m.init));
  if (m.tipo === 'piso:estado') return fim(garantirMotor().then(ok => ({ motor: ok, erro: ultimoErro })));
  if (m.tipo === 'piso:comando') return fim(garantirMotor().then(ok => (ok ? chrome.runtime.sendMessage({ para: 'motor', tipo: m.comando, arg: m.arg }) : { erro: ultimoErro || 'motor indisponível' })));
  if (m.tipo === 'piso:reciclar') return fim(chrome.offscreen.closeDocument().then(garantirMotor).then(ok => ({ motor: ok })));
  return false;
});

// o alarme religa o motor se o navegador o fechar e dá o "toque" que dispara a próxima leitura (não depende de relógio da página invisível)
chrome.alarms.create('pisoMotor', { periodInMinutes: 1 });
chrome.alarms.onAlarm.addListener(async a => {
  if (a.name !== 'pisoMotor') return;
  if (await garantirMotor()) chrome.runtime.sendMessage({ para: 'motor', tipo: 'toque' }).catch(() => {});
});
chrome.runtime.onStartup.addListener(() => { garantirMotor(); });
chrome.runtime.onInstalled.addListener(() => { garantirMotor(); });
garantirMotor();
