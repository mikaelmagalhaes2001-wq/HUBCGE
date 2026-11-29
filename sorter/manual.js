// REJEITO MANUAL: pacotes pesados nas balanças do JMS (contas "BALANCA ... NN", bipe de descarga na base).
// Somam só as balanças que processam à mão os rejeitos que não passam pelo sorter: 23, 24 e 25 (informado pela operação em 29/11/2026).
// As demais balanças aparecem no quadro, fora da soma; um clique muda.
// SOMENTE LEITURA da tela "Consulta das bipagens". De cada bipe de balança ficam guardados só a remessa, a hora e a balança;
// o resto (inclusive nomes de pessoas) é descartado na leitura. Blocos de 10 minutos: fechado fica guardado, o atual é relido.
const GW = 'https://gw.jtjms-br.com/';
const BALANCA = /BALAN[CÇ]A/i;      // só as contas das balanças: bipes de pessoas e do equipamento automático ficam de fora
const BLOCO = 10 * 60000;
const ATRASO = 4 * 60000;           // o JMS grava o bipe de 1 a 2 min depois (medido): o bloco só fecha 4 min após o fim
const RELER = 60000, PARALELO = 6, CHAVE_OFF = 'srvManEscolha', GUARDA_DIAS = 7;
const MANUAIS = [23, 24, 25];
const p2 = (n) => String(n).padStart(2, '0');
const diaDe = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
const txt = (ms) => { const d = new Date(ms); return `${diaDe(ms)} ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`; };
const msDe = (s) => { const m = /(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(s || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime() : 0; };
const curto = (nome) => { const m = /(\d+)\s*$/.exec(nome); return m ? 'Balança ' + m[1] : nome; };

export const MAN = { dia: '', blocos: new Map(), lendo: false, erro: '', semSessao: false, faltam: 0, total: 0, lidoEm: 0, versao: 0, escolha: {} };
const numero = (nome) => { const m = /(\d+)\s*$/.exec(nome); return m ? Number(m[1]) : 0; };
/** a balança entra na soma? vale o que foi clicado; sem clique, só as de rejeito manual */
const soma = (nome) => (nome in MAN.escolha ? MAN.escolha[nome] : MANUAIS.includes(numero(nome)));
// no aplicativo do Windows não há aba do JMS: a consulta sai da janela "Entrar no JMS" do próprio app
const noApp = () => typeof window !== 'undefined' && !!window.SORTER_APP && !!(window.sorterApp && window.sorterApp.jmsBipagens);
const disponivel = () => noApp() || (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.session && chrome.scripting);
const guardado = async (k) => { try { return (await chrome.storage.local.get(k))[k]; } catch (_) { return undefined; } };
guardado(CHAVE_OFF).then((v) => { if (v && typeof v === 'object') MAN.escolha = v; });

async function token() {
  if (noApp()) return (await window.sorterApp.jmsSessao()) ? 'sessao-do-app' : '';   // o token de verdade não sai da página do JMS
  try { const r = await chrome.storage.session.get('token'); return String(r.token || '').replace(/^\s*(authtoken:?)\s*/i, '').trim(); } catch (_) { return ''; }
}
// com uma aba do JMS aberta a consulta sai de dentro dela; sem aba boa, vai direto
const abasRuins = new Map(), PRAZO_ABA = 15000;   // menor que o limite de 40 s da página, para ainda dar tempo de ir direto
async function buscar(init) {
  if (noApp()) {
    const r = await window.sorterApp.jmsBipagens(JSON.parse(init.body));
    if (r && r.semSessao) return { status: 401, json: {} };
    if (!r || r.erro) throw new Error((r && r.erro) || 'o aplicativo não respondeu');
    return r;
  }
  const url = GW + 'operatingplatform/scanRecordQuery/listPage';
  let abas = []; try { abas = await chrome.tabs.query({ url: 'https://jmsbr.jtjms-br.com/*' }); } catch (_) {}
  // aba travada, descartada ou que falha fica de lado por 5 minutos (senão a leitura insiste nela e não anda)
  for (const aba of abas.filter((t) => !t.discarded && !(abasRuins.get(t.id) > Date.now())).slice(0, 2)) {
    let relogio;
    try {
      const saida = await Promise.race([chrome.scripting.executeScript({ target: { tabId: aba.id }, args: [url, init], func: async (u, i) => { try { const r = await fetch(u, i); return { status: r.status, texto: await r.text() }; } catch (e) { return { erro: String(e) }; } } }),
        new Promise((_, no) => { relogio = setTimeout(() => no(new Error('a aba do JMS não respondeu')), PRAZO_ABA); })]);
      const r = saida && saida[0] && saida[0].result;
      if (!r || r.erro) throw new Error('sem resposta da aba do JMS');
      return { status: r.status, json: JSON.parse(r.texto) };
    } catch (_) { abasRuins.set(aba.id, Date.now() + 5 * 60000); } finally { clearTimeout(relogio); }
  }
  const r = await fetch(url, init);
  return { status: r.status, json: await r.json() };
}
class SemSessao extends Error {}
async function pagina(ctx, de, ate, n) {
  let ultimo = '';
  for (let t = 0; t < 3; t++) {
    if (t) await new Promise((r) => setTimeout(r, 1500 * t));
    try {
      let relogio;
      const limite = new Promise((_, no) => { relogio = setTimeout(() => no(new Error('o JMS não respondeu em 40 s')), 40000); });
      let r;
      try {
        r = await Promise.race([buscar({ method: 'POST', headers: { authToken: ctx.token, lang: 'PT', langType: 'PT', timezone: 'GMT-0300', routeName: 'scanQueryConstantlyNew', 'Content-Type': 'application/json;charset=UTF-8' },
          body: JSON.stringify({ current: n, size: 100, startDates: de, endDates: ate, scanSite: ctx.base, scanType: '卸车扫描', bilNos: [], sendSites: [], reachAddressList: [], querySub: '', countryId: '1' }) }), limite]);
      } finally { clearTimeout(relogio); }
      const j = r.json || {};
      if (r.status === 401 || r.status === 403 || j.code === 401 || (j.code !== 1 && /token|login|expir|登录/i.test(String(j.msg || '')))) throw new SemSessao('o JMS recusou a sessão');
      if (j.code !== 1) { ultimo = 'JMS respondeu código ' + j.code; continue; }
      return j.data || {};
    } catch (e) { if (e instanceof SemSessao) throw e; ultimo = String((e && e.message) || e); }
  }
  throw new Error(ultimo);
}
/** todas as linhas de uma faixa; devolve as das balanças e quantas linhas distintas vieram (para conferir com o total da tela) */
async function faixa(ctx, ini, fim, chaves, bal) {
  const de = txt(ini), ate = txt(fim - 1000);
  const colher = (d) => {
    for (const x of d.records || []) {
      const k = [x.billNo, x.scanDate, x.inputDate, x.dataSource, x.baGunId, x.transferCode].join('|');
      if (chaves.has(k)) continue; chaves.add(k);
      if (BALANCA.test(String(x.scanEmp || ''))) bal.push([String(x.billNo || ''), msDe(x.scanDate), String(x.scanEmp).trim().toUpperCase()]);
    }
  };
  const a = await pagina(ctx, de, ate, 1); colher(a);
  const pags = Number(a.pages) || 0; let n = 2;
  const um = async () => { while (n <= pags) { const k = n++; colher(await pagina(ctx, de, ate, k)); } };
  await Promise.all(Array.from({ length: PARALELO }, um));
  return Number(a.total) || 0;
}
async function lerBloco(ctx, ini, agora) {
  const fim = ini + BLOCO, chaves = new Set(), bal = [];
  const total = await faixa(ctx, ini, fim, chaves, bal);
  let exato = chaves.size >= total;
  if (!exato) {                       // a paginação do JMS repetiu ou pulou linhas: relê em duas metades e junta
    await faixa(ctx, ini, ini + BLOCO / 2, chaves, bal); await faixa(ctx, ini + BLOCO / 2, fim, chaves, bal);
    exato = chaves.size >= total;
  }
  return { r: bal, exato, final: agora > fim + ATRASO, em: agora };
}
const blocosDe = (e0, e1, agora) => { const l = []; for (let t = Math.floor(e0 / BLOCO) * BLOCO; t < Math.min(e1, agora); t += BLOCO) l.push(t); return l; };

async function carregarDia(dia) {
  MAN.dia = dia; MAN.blocos = new Map(); MAN.versao++;
  const g = await guardado('srvMan:' + dia);
  if (g) for (const [t, b] of Object.entries(g)) MAN.blocos.set(+t, b);
  try {                               // não deixa o armazenamento crescer: apaga dias antigos
    const todos = Object.keys(await chrome.storage.local.get(null)).filter((k) => k.startsWith('srvMan:')).sort();
    if (todos.length > GUARDA_DIAS) await chrome.storage.local.remove(todos.slice(0, todos.length - GUARDA_DIAS));
  } catch (_) {}
}
const gravar = () => chrome.storage.local.set({ ['srvMan:' + MAN.dia]: Object.fromEntries([...MAN.blocos].filter(([, b]) => b.final)) });

/** lê o que falta do período (do mais novo para o mais antigo). Roda em paralelo com o painel; avisa a cada bloco lido. */
export async function lerManual(e0, e1, base, aoAtualizar) {
  if (MAN.lendo) return;
  if (!disponivel()) { MAN.erro = 'o rejeito manual só é lido dentro da extensão no Chrome'; return; }
  MAN.lendo = true;
  try {
    const agora = Date.now(), dia = diaDe(Math.max(e0, Math.min(e1, agora) - 1));
    if (dia !== MAN.dia) await carregarDia(dia);
    const lista = blocosDe(e0, e1, agora);
    const faltam = lista.filter((t) => { const b = MAN.blocos.get(t); return !b || (!b.final && agora - b.em >= RELER); }).reverse();
    MAN.total = lista.length; MAN.faltam = lista.filter((t) => !MAN.blocos.has(t)).length;
    if (!faltam.length) return;
    const tk = await token();
    if (!tk) { MAN.semSessao = true; MAN.erro = noApp() ? 'sem sessão do JMS: no menu ☰, clique em Entrar no JMS' : 'sem sessão do JMS: abra o JMS neste Chrome'; MAN.versao++; if (aoAtualizar) aoAtualizar(); return; }
    const ctx = { token: tk, base: String(base || '53102') };
    let n = 0;
    for (const t of faltam) {
      const novo = !MAN.blocos.has(t);
      MAN.blocos.set(t, await lerBloco(ctx, t, Date.now()));
      if (novo) MAN.faltam = Math.max(0, MAN.faltam - 1);
      MAN.semSessao = false; MAN.erro = ''; MAN.lidoEm = Date.now(); MAN.versao++;
      if (++n % 6 === 0) await gravar();
      if (aoAtualizar) aoAtualizar();
      barraJms((p) => p.etapa(MAN.total - MAN.faltam, MAN.total, 'Lendo o rejeito manual no JMS'));
      if (n >= 6) break;              // um lote por vez: o próximo ciclo do painel continua e o período pode ter mudado
    }
    await gravar();
  } catch (e) {
    MAN.semSessao = e instanceof SemSessao; MAN.erro = MAN.semSessao ? (noApp() ? 'sessão do JMS expirada: no menu ☰, clique em Entrar no JMS' : 'sessão do JMS expirada: entre no JMS de novo') : String((e && e.message) || e).slice(0, 140);
    MAN.versao++; if (aoAtualizar) aoAtualizar();
  } finally { MAN.lendo = false; if (!MAN.faltam || MAN.erro) barraJms((p) => p.fim()); }
}
const barraJms = (f) => { const p = typeof window !== 'undefined' && window.JMSProg; if (p) f(p); };

/** insiste na leitura até o período fechar (ou o tempo acabar): usado pelo comunicado, que não pode sair com número pela metade */
export async function lerManualInteiro(e0, e1, base, limiteMs = 4 * 60000) {
  const ate = Date.now() + limiteMs;
  let parado = 0;
  for (;;) {
    const antes = MAN.versao;
    await lerManual(e0, e1, base);
    if (!MAN.lendo && !resumoManual(e0, e1, [], Date.now()).faltam) return;
    if (MAN.erro && !MAN.lendo) return;
    if (Date.now() >= ate) return;
    parado = MAN.versao === antes ? parado + 1 : 0;
    if (parado > 90) return;
    await new Promise((r) => setTimeout(r, 1000));   // outra tela pode estar lendo o mesmo período
  }
}

/** manual hora a hora de um dia, de 00:00 até `ate`: { total, horas[0..23], faltaHora(h) }. Hora com bloco não lido = null. */
export function manualPorHora(d0, ate, agora = Date.now()) {
  const r = resumoManual(d0, ate, [], agora), horas = new Array(24).fill(null);
  for (let h = 0; h < 24; h++) {
    const ini = d0 + h * 3600000; if (ini >= Math.min(ate, agora)) break;
    const lidos = blocosDe(ini, Math.min(ini + 3600000, ate), agora).every((t) => MAN.dia === diaDe(d0) && MAN.blocos.has(t));
    if (lidos) horas[h] = r.horas.get(ini) || 0;
  }
  const mesmoDia = MAN.dia === diaDe(d0);
  return { total: mesmoDia && r.completo && !r.nada ? r.n : null, horas, erro: MAN.erro || (r.completo && mesmoDia ? '' : 'leitura do JMS ainda não terminou') };
}

/** manual que entra na PRODUÇÃO do dia: só os pacotes que não caíram em nenhuma saída do sorter (os outros já estão contados
    lá). Sem a lista de peças do dia completa não dá para saber quem passou, então nada é somado (e o motivo é informado). */
export function manualNaProducao(d0, ate, linhas, listaCompleta, agora = Date.now()) {
  const sem = (motivo) => ({ n: 0, horas: new Map(), tempos: [], completo: false, motivo });
  if (!listaCompleta) return sem('falta a lista de peças do dia terminar de carregar');
  const r = resumoManual(d0, ate, (linhas || []).filter((x) => x.dc), agora);
  const mesmoDia = MAN.dia === diaDe(d0);
  if (!mesmoDia || (r.blocos > 0 && r.faltam === r.blocos)) return sem(MAN.erro || 'o JMS ainda não foi lido');
  return { n: r.direto, horas: r.horasFora, tempos: r.temposFora, completo: r.completo, motivo: r.completo ? '' : MAN.erro || `ainda lendo o JMS: faltam ${r.faltam} de ${r.blocos} blocos de 10 min` };
}

export function alternarBalanca(nome) {
  MAN.escolha[nome] = !soma(nome);
  MAN.versao++;
  try { chrome.storage.local.set({ [CHAVE_OFF]: MAN.escolha }); } catch (_) {}
}

/** contas do período: cada pacote conta uma vez, na 1ª pesagem. `linhas` = registros do sorter no dia (para saber se ele
    chegou a passar no sorter). Balança desmarcada aparece na lista, mas não entra no total. */
export function resumoManual(e0, e1, linhas, agora = Date.now()) {
  const lista = blocosDe(e0, e1, agora);
  const doPeriodo = [], balancas = new Map(); let lidos = 0, inexatos = 0;
  for (const t of lista) {
    const b = MAN.blocos.get(t); if (!b) continue;
    lidos++; if (!b.exato) inexatos++;
    for (const x of b.r) if (x[1] >= e0 && x[1] < e1) doPeriodo.push(x);
  }
  doPeriodo.sort((a, b) => a[1] - b[1]);
  const unicos = new Map();
  for (const [wb, t, nome] of doPeriodo) {
    let q = balancas.get(nome);
    if (!q) balancas.set(nome, (q = { nome, curto: curto(nome), pacotes: new Set(), bipes: 0, ultimo: 0, fora: !soma(nome) }));
    q.pacotes.add(wb); q.bipes++; if (t > q.ultimo) q.ultimo = t;
    if (!q.fora && !unicos.has(wb)) unicos.set(wb, t);
  }
  const noSorter = new Map();
  for (const r of linhas || []) if (r.wb && unicos.has(r.wb)) { let l = noSorter.get(r.wb); if (!l) noSorter.set(r.wb, (l = [])); l.push(r); }
  let direto = 0, depoisRej = 0, passou = 0, voltou = 0;
  const horas = new Map(), horasFora = new Map(), temposFora = []; let horaAtual = 0, ult15 = 0;
  const cheia = (t) => { const d = new Date(t); d.setMinutes(0, 0, 0); return d.getTime(); };
  for (const [wb, t] of unicos) {
    const l = noSorter.get(wb);
    if (!l) { direto++; temposFora.push(t); horasFora.set(cheia(t), (horasFora.get(cheia(t)) || 0) + 1); }
    else {
      const antes = l.filter((r) => r.t <= t + 60000);
      if (!antes.length) voltou++;                          // pesado primeiro e só depois colocado no sorter
      else if (antes.some((r) => r.ex)) depoisRej++; else passou++;
    }
    horas.set(cheia(t), (horas.get(cheia(t)) || 0) + 1);
    if (cheia(t) === cheia(agora)) horaAtual++;
    if (t >= agora - 15 * 60000) ult15++;
  }
  const faltam = lista.length - lidos;
  return { n: unicos.size, bipes: doPeriodo.filter((x) => soma(x[2])).length, direto, depoisRej, passou, voltou, horas, horasFora, temposFora, horaAtual, ult15,
    balancas: [...balancas.values()].map((q) => ({ nome: q.nome, curto: q.curto, n: q.pacotes.size, bipes: q.bipes, ultimo: q.ultimo, fora: q.fora })).sort((a, b) => b.n - a.n),
    faltam, blocos: lista.length, inexatos, completo: !faltam, erro: MAN.erro, lidoEm: MAN.lidoEm };
}
