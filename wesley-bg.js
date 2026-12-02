'use strict';
/* MOTOR DAS ANÁLISES WESLEY (service worker). Lê SOMENTE o dia alvo (o que está na tela; sem escolha, ontem), com o manual
   primeiro. Não puxa mais os dias anteriores. Funciona com o módulo aberto ou fechado, enquanto o Chrome estiver aberto e
   houver sessão do JMS. Somente leitura no JMS.
   Cada dia lido fica em chrome.storage.local ('awDia:AAAA-MM-DD') e não é apagado. Faz uma unidade por vez (o dia, ou uma hora
   de esteira) e grava; se o Chrome fechar no meio, continua de onde parou. Só começa depois que o módulo é aberto uma vez. */
import './wesleycore.js';
import './wesleycoleta.js';

const ALARME = 'wesley', ORCAMENTO = 4.5 * 60e3;
let rodando = null, parar = false, trabalho = null, trocar = false, preparando = false;
const agora = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'medium', hourCycle: 'h23' }).format(new Date());
const ler = async (k) => (await chrome.storage.local.get(k))[k];
const gravar = (k, v) => chrome.storage.local.set({ [k]: v });
const motor = (s) => gravar('awMotor', Object.assign({ em: Date.now() }, s));

// com uma aba do JMS aberta a consulta sai de dentro dela; sem aba boa, o motor consulta direto. Aba travada, descartada ou
// que falha fica de lado por 5 minutos: sem isso o motor insistia sempre na mesma e a leitura (inclusive o manual) não andava.
const abasRuins = new Map();
const PRAZO_ABA = 40000;
const comPrazo = (promessa, ms) => new Promise((ok, no) => { const r = setTimeout(() => no(new Error('a aba do JMS não respondeu')), ms); promessa.then((v) => { clearTimeout(r); ok(v); }, (e) => { clearTimeout(r); no(e); }); });
async function fetchJms(url, init) {
  let tabs = []; try { tabs = await chrome.tabs.query({ url: 'https://jmsbr.jtjms-br.com/*' }); } catch (_) {}
  for (const aba of tabs.filter((t) => !t.discarded && !(abasRuins.get(t.id) > Date.now())).slice(0, 2)) {
    try {
      const saida = await comPrazo(chrome.scripting.executeScript({ target: { tabId: aba.id }, args: [url, init], func: async (u, i) => { try { const r = await fetch(u, i); return { status: r.status, ok: r.ok, texto: await r.text() }; } catch (e) { return { erro: String(e) }; } } }), PRAZO_ABA);
      const r = saida && saida[0] && saida[0].result;
      if (!r || r.erro) throw new Error((r && r.erro) || 'sem resposta da aba do JMS');
      return { status: r.status, ok: r.ok, json: async () => JSON.parse(r.texto) };
    } catch (_) { abasRuins.set(aba.id, Date.now() + 5 * 60000); }
  }
  return fetch(url, Object.assign({}, init, { signal: AbortSignal.timeout(45000) }));
}

/** produção direto no servidor do sorter, guardada à parte ('awSrv:dia'): não depende da sessão do JMS e uma releitura do JMS
    nunca a apaga. Só responde na rede da base; fora dela fica o que já estava guardado e tenta de novo em 5 minutos. */
async function lerServidor() {
  const W = self.WESLEY, C = self.WESLEYCOLETA, hoje = agora().slice(0, 10);
  const d = alvoDe(await ler('awAlvo'));
  if (d >= hoje) return;                              // só dia fechado
  const s = await ler('awSrv:' + d);
  // lido antes da 1 h do dia seguinte ainda pode estar recebendo registros
  if (s && !s.refazer && !(s.lidoEm < W.somaDia(d, 1) + ' 01:00:00' && agora() >= W.somaDia(d, 1) + ' 01:00:00')) return;
  const faltam = [d];
  const est = await ler('awSrvEstado');
  if (est && !est.ok && Date.now() - est.em < 5 * 60e3) return;
  const guardado = (await ler('cfg')) || {};          // mesmo endereço configurado no módulo Sorter
  const ctx = { agora, sorterBase: guardado.base || C.SORTER_BASE };
  const semDado = [];
  for (const d of faltam) {
    if (parar) return;
    try {
      const r = await C.coletarServidor(d, ctx);
      if (r) await gravar('awSrv:' + d, r); else semDado.push(d);
    } catch (e) { await gravar('awSrvEstado', { ok: false, em: Date.now(), msg: String((e && e.message) || e) }); return; }
  }
  // dias sem nada no sorter (parado ou já apagado de lá): só olha de novo depois da pausa
  await gravar('awSrvEstado', semDado.length ? { ok: false, em: Date.now(), vazio: semDado, msg: '' } : { ok: true, em: Date.now() });
}

/** o dia alvo: o escolhido na tela; sem escolha, ontem */
const alvoDe = (escolhido) => escolhido || self.WESLEY.somaDia(agora().slice(0, 10), -1);

/** próxima unidade de trabalho: sempre do dia alvo (o manual primeiro). Nenhum outro dia é lido */
async function proxima() {
  const W = self.WESLEY, alvo = alvoDe(await ler('awAlvo'));
  if (alvo >= agora().slice(0, 10)) return null;     // só dia fechado
  const guardados = await chrome.storage.local.get(['awDia:', 'awBip:', 'awBat:', 'awUniInfo:', 'awCons:'].map((p) => p + alvo));
  // bipagens: depois da leitura rápida; relê se foi lida antes do meio-dia seguinte (descarga lançada com atraso)
  const precisaBip = (d) => {
    const r = reg(d), b = guardados['awBip:' + d]; if (!r || !r.receb) return false;
    if (!b || !b.completa || b.refazer || (b.versao || 1) < self.WESLEYCOLETA.VERSAO_BIP) return true;
    return b.lidoEm < W.somaDia(d, 1) + ' 12:00:00' && agora() >= W.somaDia(d, 1) + ' 12:00:00';
  };
  const reg = (d) => guardados['awDia:' + d];
  const precisaManual = (d) => {
    const b = guardados['awBip:' + d];
    if (!b || (b.versao || 1) < self.WESLEYCOLETA.VERSAO_BIP) return true;
    return !b.completa && (!!b.refazer || b.feitas.filter((k) => k.startsWith('descarga')).length < 24);
  };
  const precisaRapida = (d) => {
    const r = reg(d); if (!r || r.versao !== self.WESLEYCOLETA.VERSAO || r.refazer) return true;
    // vale a hora da última TENTATIVA: lidoEm é a hora dos dados guardados e pode ser mais antiga
    const tentado = r.tentadoEm || r.lidoEm;
    const idade = (Date.now() - Date.parse(tentado.replace(' ', 'T') + '-03:00')) / 60000;
    const incompleto = (r.receb && r.receb.some((v) => !v.rec)) || !r.sorter || !r.sacas || !r.causas || !r.receb || !r.exped || r.falhas > 0 || (r.sacas && !r.sacas.completo) || (r.sorter && !r.sorter.confere);
    if (incompleto) return (r.tentativas || 1) < 4 && idade > 20;
    // até o meio-dia seguinte o dia ainda muda (descarga e saída que viram a madrugada, relatório de sacas atrasado)
    return tentado < W.somaDia(d, 1) + ' 12:00:00' && idade > 120;
  };
  // viagens que só aparecem nas bipagens: recontadas quando as viagens do dia são relidas (cada pacote uma vez)
  const precisaExtras = (d) => { const r = reg(d), b = guardados['awBip:' + d]; return !!(r && r.receb && r.versao === self.WESLEYCOLETA.VERSAO && b && b.completa && !b.refazer && b.extras && b.extrasDe !== r.lidoEm); };
  // batidos fora do sorter: depois das bipagens completas; refaz quando elas são relidas; viagem com falha tenta de novo (até 4 vezes)
  const precisaBat = (d) => {
    const r = reg(d), b = guardados['awBip:' + d], t = guardados['awBat:' + d];
    if (!r || !r.exped || !b || !b.completa || !b.pesados || b.refazer) return false;
    if (!t || t.refazer || t.versao !== self.WESLEYCOLETA.VERSAO_BAT || t.bipLidoEm !== b.lidoEm) return true;
    return t.falhas > 0 && (t.tentativas || 1) < 4 && (Date.now() - Date.parse(t.lidoEm.replace(' ', 'T') + '-03:00')) > 20 * 60000;
  };
  // a consolidação sem repetição precisa das três listas; ela é refeita sempre que uma delas é relida
  const consVelha = (d) => { const i = guardados['awUniInfo:' + d], b = guardados['awBip:' + d], t = guardados['awBat:' + d], c = guardados['awCons:' + d];
    return !c || c.versao !== self.WESLEYCOLETA.VERSAO_CONS || !i || !b || !t || c.de.uni !== i.lidoEm || c.de.bip !== b.lidoEm || c.de.bat !== t.lidoEm; };
  const precisaCons = (d) => {
    const i = guardados['awUniInfo:' + d], b = guardados['awBip:' + d], t = guardados['awBat:' + d];
    return !!(i && i.versao === self.WESLEYCOLETA.VERSAO_UNI && !i.falhas && !i.podado && !i.refazer && b && b.completa && b.pesadosH && !b.refazer && t && !t.falhas && !t.refazer && t.versao === self.WESLEYCOLETA.VERSAO_BAT && t.bipLidoEm === b.lidoEm && consVelha(d));
  };
  const precisaUni = (d) => {
    const i = guardados['awUniInfo:' + d];
    if (!i || i.versao !== self.WESLEYCOLETA.VERSAO_UNI || i.refazer || (i.podado && consVelha(d))) return true;
    return i.falhas > 0 && (i.tentativas || 1) < 4 && (Date.now() - Date.parse(i.lidoEm.replace(' ', 'T') + '-03:00')) > 20 * 60000;
  };
  const precisaEsteira = (d) => { const r = reg(d); return !!(r && r.sorter && r.sacas && (!(r.esteira && r.esteira.completa) || precisaUni(d))); };
  const doDia = (d) => {
    if (precisaCons(d)) return 'consolidar';
    if (precisaManual(d)) return 'manual';
    if (precisaRapida(d)) return 'rapida';
    if (precisaBip(d)) return 'bipagem';
    if (precisaExtras(d)) return 'extras';
    if (precisaBat(d)) return 'batidos';
    if (precisaEsteira(d)) return 'esteira';
    return '';
  };
  const e = doDia(alvo);
  if (!e) return null;
  return e === 'manual' ? { dia: alvo, etapa: 'bipagem', manual: true } : { dia: alvo, etapa: e };
}

/** uma releitura nunca apaga o que uma leitura anterior, mais completa, já tinha */
function juntar(antigo, novo) {
  novo.tentadoEm = novo.lidoEm;
  if (!antigo) return Object.assign(novo, { tentativas: 1 });
  // versão nova do motor reinicia as tentativas, mas não joga fora o que já foi lido (o cruzamento da esteira é demorado)
  novo.tentativas = antigo.versao === novo.versao ? (antigo.tentativas || 1) + 1 : 1;
  for (const k of ['sorter', 'sacas', 'causas']) if (!novo[k] && antigo[k]) novo[k] = antigo[k];
  if (antigo.sacas && novo.sacas && antigo.sacas.linhas.length > novo.sacas.linhas.length) novo.sacas = antigo.sacas;
  // leitura antiga sem os bipes do dia por veículo não substitui a nova
  if (antigo.receb && (!novo.receb || (novo.falhas > antigo.falhas && antigo.receb.every((v) => v.rec)))) { novo.receb = antigo.receb; novo.exped = antigo.exped; novo.falhas = antigo.falhas; novo.avisos = antigo.avisos; novo.lidoEm = antigo.lidoEm; }
  // o cruzamento só continua valendo se o relatório da esteira não mudou; se mudou, é refeito do começo
  if (antigo.esteira && JSON.stringify(antigo.sorter && antigo.sorter.horas) === JSON.stringify(novo.sorter && novo.sorter.horas)) novo.esteira = antigo.esteira;
  return novo;
}

/** a lista de pacotes de um dia ocupa uns 3 MB: depois de 15 dias, já consolidado, ela é apagada (o resultado fica) */
async function podarUnicos(diaLido) {
  const limite = self.WESLEY.somaDia(agora().slice(0, 10), -15);
  const todos = await chrome.storage.local.get(null);
  for (const k of Object.keys(todos)) {
    // remessas do recebimento (só servem para recontar viagens): mesmo prazo
    if (k.startsWith('awRec:') && k.slice(6) < limite && k.slice(6) !== diaLido) { await chrome.storage.local.remove(k); continue; }
    if ((k.startsWith('awLst:') || k.startsWith('awPend:')) && k.slice(k.indexOf(':') + 1) < limite && k.slice(k.indexOf(':') + 1) !== diaLido && todos['awCons:' + k.slice(k.indexOf(':') + 1)]) { await chrome.storage.local.remove(k); continue; }
    if (!k.startsWith('awUni:')) continue;
    const d = k.slice(6); if (d >= limite || d === diaLido || !todos['awCons:' + d]) continue;
    await chrome.storage.local.remove(k);
    if (todos['awUniInfo:' + d]) await gravar('awUniInfo:' + d, Object.assign({}, todos['awUniInfo:' + d], { podado: true }));
  }
}

async function executar() {
  const cfg = (await ler('awCfg')) || {};
  if (!cfg.ativo) return;
  parar = false; trocar = false; trabalho = null;
  await lerServidor();   // leitura obrigatória: acontece mesmo com a coleta automática do JMS desligada
  if (cfg.auto === false && !cfg.pediu) { await motor({ estado: 'desligado' }); return; }
  const fim = Date.now() + ORCAMENTO;
  while (Date.now() < fim && !parar) {
    trabalho = null; trocar = false;
    const job = await proxima();
    if (!job) {
      const pedido = await ler('awReler');
      if (pedido && !pedido.fim && pedido.dia === alvoDe(await ler('awAlvo'))) await gravar('awReler', Object.assign({}, pedido, { fim: Date.now() }));
      await motor({ estado: 'em-dia' }); if (cfg.pediu) await gravar('awCfg', Object.assign({}, cfg, { pediu: false })); return;
    }
    const { token: bruto } = await chrome.storage.session.get('token');
    const token = String(bruto || '').replace(/^\s*(authtoken:?)\s*/i, '').trim();
    if (!token) { await motor({ estado: 'sem-sessao', msg: 'Sem sessão do JMS: abra o JMS e navegue em qualquer tela.' }); return; }
    let ultimo = 0;
    trabalho = job;
    const ctx = { token, base: '53102', sigla: 'CGE', fetch: fetchJms, agora, parar: () => parar || trocar,
      progresso: (fase, feitas, total) => { if (Date.now() - ultimo > 1200 || feitas === total) { ultimo = Date.now(); motor({ estado: 'lendo', dia: job.dia, etapa: job.etapa, fase, feitas, total }); } } };
    const chave = 'awDia:' + job.dia;
    try {
      if (job.etapa === 'rapida') {
        await motor({ estado: 'lendo', dia: job.dia, etapa: 'rapida', fase: 'sorter', feitas: 0, total: 1 });
        const novo = await self.WESLEYCOLETA.coletarDia(job.dia, ctx), codigos = novo._codigos;
        delete novo._codigos;
        const junto = juntar(await ler(chave), novo);
        // as remessas guardadas têm de ser as da lista de viagens que ficou valendo
        if (codigos !== undefined && junto.receb === novo.receb) await gravar('awRec:' + job.dia, codigos);
        await gravar(chave, junto);
      } else if (job.etapa === 'extras') {
        const k = 'awBip:' + job.dia, guardada = await ler(k), r = await ler(chave);
        await motor({ estado: 'lendo', dia: job.dia, etapa: 'extras', fase: 'extras', feitas: 0, total: 1 });
        const bip = Object.assign({}, guardada, { extras: null, completa: false, divergencias: guardada.divergencias.slice() });
        ctx.recContados = new Set(String((await ler('awRec:' + job.dia)) || '').split(',').filter(Boolean));
        await self.WESLEYCOLETA.passoBipagem(bip, { manual: (guardada.pesados || []).slice(), manualH: (guardada.pesadosH || []).slice(), feitas: bip.feitas.slice() }, ctx, r);
        // só as viagens mudam: a hora da leitura e as diferenças continuam as das bipagens (os batidos não precisam ser relidos)
        await gravar(k, Object.assign(bip, { lidoEm: guardada.lidoEm, divergencias: guardada.divergencias }));
      } else if (job.etapa === 'consolidar') {
        const ontem = self.WESLEY.somaDia(job.dia, -1);
        const cons = self.WESLEYCOLETA.consolidar(await ler('awUni:' + job.dia), await ler('awBip:' + job.dia), await ler('awBat:' + job.dia), agora(), await ler('awLst:' + job.dia), await ler('awPend:' + ontem));
        if (cons.backlog) { await gravar('awPend:' + job.dia, cons.backlog.pendentes); delete cons.backlog.pendentes; }
        await gravar('awCons:' + job.dia, cons);
      } else if (job.etapa === 'batidos') {
        const k = 'awBat:' + job.dia, antes = await ler(k), bip = await ler('awBip:' + job.dia);
        await motor({ estado: 'lendo', dia: job.dia, etapa: 'batidos', fase: 'batidos', feitas: 0, total: 1 });
        const novo = await self.WESLEYCOLETA.coletarBatidos(job.dia, ctx, await ler(chave), bip);
        novo.tentativas = antes && antes.bipLidoEm === novo.bipLidoEm ? (antes.tentativas || 1) + 1 : 1;
        // uma releitura com falha não apaga uma leitura inteira anterior
        await gravar(k, novo.falhas && antes && !antes.falhas ? Object.assign({}, antes, { bipLidoEm: novo.bipLidoEm, refazer: false }) : novo);
      } else if (job.etapa === 'bipagem') {
        const C = self.WESLEYCOLETA, k = 'awBip:' + job.dia, kt = 'awTmpBip:' + job.dia;
        const guardada = await ler(k);
        let tmp = await ler(kt);
        // releitura de um dia já completo: a leitura anterior fica na tela e a nova se forma no apoio, até ficar inteira
        // (formato antigo não tem o manual: não segura a tela, a leitura nova aparece hora a hora)
        const manter = !!(guardada && guardada.completa && guardada.versao === C.VERSAO_BIP);
        let bip = manter ? tmp && tmp.bip : guardada;
        // apoio fora de passo, leitura de formato antigo ou releitura pedida: recomeça (nunca soma pela metade)
        if (!bip || bip.refazer || bip.completa || bip.versao !== C.VERSAO_BIP || !tmp || tmp.feitas.join() !== bip.feitas.join()) { bip = C.novaBip(job.dia); tmp = C.novoTmpBip(job.dia); }
        const andamento = () => motor({ estado: 'lendo', dia: job.dia, etapa: 'bipagem', fase: job.manual ? 'manual' : 'bipagem', feitas: bip.feitas.length, total: job.manual ? 24 : bip.total });
        await andamento();
        if (bip.feitas.length >= bip.total) ctx.recContados = new Set(String((await ler('awRec:' + job.dia)) || '').split(',').filter(Boolean));
        const acabou = await C.passoBipagem(bip, tmp, ctx, await ler(chave));
        if (acabou) {
          if (bip.listas) { await gravar('awLst:' + job.dia, bip.listas); delete bip.listas; }
          await gravar(k, bip); await chrome.storage.local.remove(kt);
        }
        else if (manter) await chrome.storage.local.set({ [kt]: Object.assign(tmp, { bip }) });
        else await chrome.storage.local.set({ [k]: bip, [kt]: tmp });
        await andamento();
      } else {
        const C = self.WESLEYCOLETA, reg = await ler(chave), kt = 'awTmp:' + job.dia;
        let tmp = await ler(kt);
        // dia já cruzado, faltando só a lista de pacotes diferentes: o cruzamento antigo fica na tela até o novo terminar
        const manter = !!(reg.esteira && reg.esteira.completa);
        let est = manter ? tmp && tmp.est : reg.esteira;
        // apoio perdido, de formato antigo ou fora de passo: recomeça a esteira deste dia (nunca conta pela metade)
        if (!tmp || !tmp.uni || !est || est.completa || tmp.feitas.join() !== est.feitas.join()) { est = C.novaEsteira(job.dia); tmp = C.novoTmp(job.dia); }
        const alvo = Object.assign({}, reg, { esteira: est });
        await motor({ estado: 'lendo', dia: job.dia, etapa: 'esteira', fase: 'esteira', feitas: est.feitas.length, total: est.total });
        const acabou = await C.passoEsteira(alvo, tmp, ctx);
        if (acabou) {
          const uni = C.unicosDe(job.dia, tmp, agora()), antes = await ler('awUniInfo:' + job.dia);
          reg.esteira = alvo.esteira;
          const info = { versao: uni.versao, lidoEm: uni.lidoEm, falhas: uni.falhas, diferentes: uni.diferentes, tentativas: antes && antes.falhas ? (antes.tentativas || 1) + 1 : 1 };
          await chrome.storage.local.set({ [chave]: reg, ['awUni:' + job.dia]: uni, ['awUniInfo:' + job.dia]: info });
          await chrome.storage.local.remove(kt);
          await podarUnicos(job.dia);
        } else if (manter) await chrome.storage.local.set({ [kt]: Object.assign(tmp, { est: alvo.esteira }) });
        else await chrome.storage.local.set({ [chave]: Object.assign(reg, { esteira: alvo.esteira }), [kt]: tmp });
        await motor({ estado: 'lendo', dia: job.dia, etapa: 'esteira', fase: 'esteira', feitas: alvo.esteira.feitas.length, total: alvo.esteira.total });
      }
    } catch (e) {
      if (String(e && e.message) === 'interrompido') {
        if (trocar && !parar) continue;   // o dia alvo mudou: larga o outro dia e vai para ele
        return;
      }
      await motor(e instanceof self.WESLEYCOLETA.SemSessao ? { estado: 'sem-sessao', msg: 'O JMS recusou a sessão: recarregue a aba do JMS.' } : { estado: 'erro', dia: job.dia, msg: String((e && e.message) || e) });
      return;
    }
  }
}
// enquanto lê, um toque a cada 20 s na API da extensão impede o Chrome de desligar o motor no meio de um dia
async function comMotorVivo() {
  const vivo = setInterval(() => { try { chrome.runtime.getPlatformInfo(() => {}); } catch (_) {} }, 20000);
  try { await executar(); } finally { clearInterval(vivo); }
}
const disparar = () => (preparando ? null : rodando || (rodando = comMotorVivo().catch((e) => console.warn('[Wesley]', e)).finally(() => { rodando = null; })));

/** "Reler o dia": primeiro PARA o que estiver lendo (senão a etapa em andamento grava por cima do pedido), depois marca
    TODAS as etapas do dia para refazer e recomeça. Os números anteriores ficam guardados até cada parte ser relida. */
async function reler(dia) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dia || ''))) throw new Error('dia inválido');
  preparando = true;
  try {
    if (rodando) {
      parar = true;
      let relogio; await Promise.race([rodando, new Promise((ok) => { relogio = setTimeout(ok, 90000); })]); clearTimeout(relogio);
    }
    const chaves = ['awDia:', 'awBip:', 'awBat:', 'awUniInfo:', 'awSrv:'].map((p) => p + dia), guardados = await chrome.storage.local.get(chaves), marcados = {};
    for (const k of chaves) if (guardados[k]) marcados[k] = Object.assign({}, guardados[k], { refazer: true, tentativas: 0 });
    await chrome.storage.local.remove(['awTmp:' + dia, 'awTmpBip:' + dia, 'awSrvEstado']);
    const cfg = (await ler('awCfg')) || {};
    await chrome.storage.local.set(Object.assign(marcados, { awAlvo: dia, awCfg: Object.assign({}, cfg, { ativo: true, pediu: true }), awReler: { dia, pedidoEm: Date.now() } }));
    await motor({ estado: 'lendo', dia, etapa: 'rapida', fase: 'sorter', feitas: 0, total: 1 });
  } finally { preparando = false; }
  disparar();
}

/** a tela mudou de dia enquanto o motor lia outro: a leitura do dia anterior para na hora */
async function reverAlvo() {
  if (!trabalho) return;
  const alvo = alvoDe(await ler('awAlvo'));
  if (trabalho && trabalho.dia !== alvo) trocar = true;
}
const rever = () => reverAlvo().catch((e) => console.warn('[Wesley]', e));
chrome.storage.onChanged.addListener((c, area) => { if (area === 'local' && c.awAlvo) rever(); });

chrome.alarms.get(ALARME).then((a) => { if (!a) chrome.alarms.create(ALARME, { periodInMinutes: 1 }); });
chrome.alarms.onAlarm.addListener((a) => { if (a.name === ALARME) disparar(); });
chrome.runtime.onMessage.addListener((m, _s, resp) => {
  if (!m || !String(m.tipo).startsWith('wesley:')) return;
  if (m.tipo === 'wesley:reler') {
    reler(m.dia).then(() => resp({ ok: true }), (e) => resp({ ok: false, msg: String((e && e.message) || e) }));
    return true;                                       // a resposta vai depois de o motor parar e marcar o dia
  }
  if (m.tipo === 'wesley:parar') parar = true; else { disparar(); rever(); }
  resp({ ok: true });
});
