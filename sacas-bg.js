'use strict';
/* MOTOR AO VIVO DAS SACAS (service worker). Relê o dia de HOJE a cada 2 minutos, com o módulo aberto, fechado ou em outro módulo,
   enquanto o Chrome estiver aberto e houver sessão do JMS. Somente leitura no JMS.
   Grava em chrome.storage.local: sacasHoje (as sacas do dia, compactas), sacasMotor (situação) e avisa quando surge ráfia nova. */
import './core.js';
import './sacascore.js';
import './sacas-leitura.js';
import './estoquecore.js';
import './sacasvivocore.js';

const MINUTOS = 2;
let rodando = null;
const hoje = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());

// com uma aba do JMS aberta a consulta sai de dentro dela; sem aba, o motor consulta direto
async function fetchJms(url, init) {
  let tabs = []; try { tabs = await chrome.tabs.query({ url: 'https://jmsbr.jtjms-br.com/*' }); } catch (_) {}
  if (!tabs.length) return fetch(url, init);
  const { signal, ...ini } = init;
  try {
    const [res] = await chrome.scripting.executeScript({ target: { tabId: tabs[0].id }, args: [url, ini], func: async (u, i) => { try { const r = await fetch(u, i); return { status: r.status, ok: r.ok, texto: await r.text() }; } catch (e) { return { erro: String(e) }; } } });
    const r = res && res.result;
    if (r && !r.erro) return { status: r.status, ok: r.ok, text: async () => r.texto, json: async () => JSON.parse(r.texto) };
  } catch (_) {}
  return fetch(url, init);   // aba suspensa ou fechando: tenta direto
}
const situacao = s => chrome.storage.local.set({ sacasMotor: Object.assign({ em: Date.now(), minutos: MINUTOS }, s) });

async function atualizar() {
  const guardado = await chrome.storage.local.get(['sacasVivo', 'sacasListaAutorizados', 'sacasHoje']);
  const cfg = guardado.sacasVivo || {};
  if (cfg.ligado === false) { await situacao({ estado: 'desligado' }); return; }
  const C = self.Core, S = self.SACAS;
  const { token: t } = await chrome.storage.session.get('token');
  const token = C.limparToken(t || '');
  if (!token) { await situacao({ estado: 'sem-sessao', msg: 'Sem sessão do JMS: abra o JMS e navegue em qualquer tela.' }); return; }
  const dia = hoje(), obrig = new Set((guardado.sacasListaAutorizados && guardado.sacasListaAutorizados.length ? guardado.sacasListaAutorizados : S.OBRIGATORIAS).map(S.norm));
  await situacao({ estado: 'lendo' });
  try {
    const r = await self.SACASLER.lerDia(C, token, { fetch: fetchJms }, dia, obrig);
    const antes = guardado.sacasHoje && guardado.sacasHoje.dia === dia ? guardado.sacasHoje : null;
    // leitura incompleta não substitui uma leitura completa do mesmo dia
    if (r.incompleto !== undefined && antes && !antes.incompleto) { await situacao({ estado: 'erro', msg: `Leitura incompleta (${r.incompleto} de ${r.total}); mantive a anterior.` }); return; }
    const ids = antes ? new Set(antes.linhas.map(c => c[4])) : null;
    const nov = S.novidades(ids, r.linhas);
    const novasRafias = nov.rafias.map(l => ({ hm: l.hm, dest: l.dest, itens: l.itens, saca: l.saca, turno: l.turno }));
    await chrome.storage.local.set({ sacasHoje: { dia, quando: Date.now(), total: r.total, incompleto: r.incompleto || 0, linhas: S.compactar(r.linhas), novas: nov.novas.slice(0, 200).map(l => l.saca), novasQtd: nov.novas.length, novasRafias } });
    await situacao({ estado: 'ok' });
    if (novasRafias.length && cfg.avisos) {
      const obP = r.linhas.filter(l => l.obrig), pct = obP.length ? (100 * obP.filter(l => l.chip).length / obP.length).toFixed(1).replace('.', ',') : '—';
      chrome.notifications.create('sacas-rafia-' + Date.now(), { type: 'basic', iconUrl: chrome.runtime.getURL('icons/icon128.png'),
        title: `${novasRafias.length} ráfia${novasRafias.length > 1 ? 's' : ''} nova${novasRafias.length > 1 ? 's' : ''} em unidade obrigatória`,
        message: novasRafias.slice(0, 3).map(x => `${x.hm} · ${x.dest} · ${x.itens} itens`).join('\n') + `\nHoje: ${pct}% com chip` });
    }
  } catch (e) {
    await situacao({ estado: e instanceof C.TokenInvalido ? 'sem-sessao' : 'erro', msg: e instanceof C.TokenInvalido ? 'O JMS recusou a sessão: recarregue a aba do JMS.' : String(e.message || e) });
  }
}
const disparar = () => (rodando || (rodando = atualizar().catch(e => console.warn('[Sacas]', e)).finally(() => { rodando = null; })));

/* MONTAGENS DE SACA AO VIVO (inventário), a cada 30 s: o envio da saca apaga o registro da montagem, então é preciso
   ir guardando mesmo com o módulo fechado. Lê só o digitalizado desde a última vez (com 15 min de folga). Somente leitura. */
let montando = null;
const agoraBR = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'medium', hourCycle: 'h23' }).format(new Date());
async function coletarMontagens() {
  const C = self.Core, E = self.ESTOQUE, V = self.SACASVIVO;
  const { token: t } = await chrome.storage.session.get('token');
  const token = C.limparToken(t || ''); if (!token) return;
  const dia = hoje(), { sacasVivoMontagens: g, sacasVivoMotor: m } = await chrome.storage.local.get(['sacasVivoMontagens', 'sacasVivoMotor']);
  const ultima = m && m.dia === dia ? m.ultima : '';
  const de = ultima ? new Date(Date.parse(ultima.replace(' ', 'T') + 'Z') - 15 * 60e3).toISOString().slice(0, 19).replace('T', ' ') : dia + ' 00:00:00';
  const pagina = async p => {
    const r = await fetchJms('https://gw.jtjms-br.com/smartdevice/api/rbRfid/page', { method: 'POST', headers: { authToken: token, lang: 'PT', langType: 'PT', timezone: 'GMT-0300', routeName: 'inventoryDetail', 'Content-Type': 'application/json;charset=UTF-8' },
      body: JSON.stringify({ current: p, size: 1000, statusList: [], networkCode: C.CFG.CGE_COD, materialType: 0, warehouseType: null, agencyCodes: [], startTimes: de < dia ? dia + ' 00:00:00' : de, endTimes: dia + ' 23:59:59', modelName: 'Detalhes do inventário', rfids: [], countryId: '1' }) });
    const j = await r.json(); if (j.code !== 1) throw new Error(j.msg || 'código ' + j.code); return j.data || {};
  };
  const um = await pagina(1), regs = (um.records || []).slice();
  for (let p = 2; p <= Math.ceil((Number(um.total) || 0) / 1000); p++) regs.push(...((await pagina(p)).records || []));
  const mapa = new Map(); let maisNova = ultima;
  for (const x of regs) { const s = E.saca(x, Date.now()); if (!s.chip) continue; mapa.set(s.chip, s); if (s.lida > maisNova) maisNova = s.lida; }
  // relê o que a tela tenha guardado enquanto a consulta corria, para não apagar nada
  const { sacasVivoMontagens: g2 } = await chrome.storage.local.get(['sacasVivoMontagens']);
  const antes = g2 && g2.dia === dia ? g2.itens : g && g.dia === dia ? g.itens : [];
  const itens = V.montagens(antes, mapa, dia);
  await chrome.storage.local.set({ sacasVivoMontagens: { dia, itens: Array.from(itens) }, sacasVivoMotor: { dia, ultima: maisNova, em: Date.now(), hora: agoraBR().slice(11, 16) } });
}
const montagens = () => (montando || (montando = coletarMontagens().catch(e => console.warn('[Sacas ao vivo]', e && e.message || e)).finally(() => { montando = null; })));
chrome.alarms.get('sacasMontagens').then(a => { if (!a || a.periodInMinutes !== 0.5) chrome.alarms.create('sacasMontagens', { periodInMinutes: 0.5 }); });   // 30 s é o menor intervalo que o Chrome aceita
chrome.alarms.onAlarm.addListener(a => { if (a.name === 'sacasMontagens') montagens(); });
chrome.runtime.onStartup.addListener(() => { montagens(); });
chrome.runtime.onInstalled.addListener(() => { montagens(); });

chrome.alarms.get('sacasAoVivo').then(a => { if (!a) chrome.alarms.create('sacasAoVivo', { periodInMinutes: MINUTOS }); });
chrome.alarms.onAlarm.addListener(a => { if (a.name === 'sacasAoVivo') disparar(); });
chrome.runtime.onStartup.addListener(() => { disparar(); });
chrome.runtime.onInstalled.addListener(() => { disparar(); });
chrome.runtime.onMessage.addListener((m, sender, resp) => {
  if (!m || m.tipo !== 'sacas:agora' || !sender || sender.id !== chrome.runtime.id) return false;
  disparar().then(() => resp({ ok: true }), e => resp({ ok: false, erro: String(e) }));
  return true;
});
chrome.notifications.onClicked.addListener(id => { if (String(id).startsWith('sacas-')) chrome.tabs.create({ url: chrome.runtime.getURL('sacas.html') }); });
