'use strict';
/* Módulo "Estoque de sacas com chip". SOMENTE LEITURA no JMS: resumo do armazém, detalhe saca por saca e, para o consumo,
   o relatório de montagem de sacas. Não grava nada no JMS e não guarda nomes de pessoas. Contas em estoquecore.js. */
const $ = id => document.getElementById(id);
const C = Core, E = ESTOQUE;
const API = 'https://gw.jtjms-br.com/smartdevice/api/';
const RELER_MS = 10 * 60e3, APOS_FALHA_MS = 5 * 60e3, DIAS_CONSUMO = 7;
const VIVO_MS = 15e3, HOJE_MS = 2 * 60e3;   // mudanças da tabela a cada 15 s; ensacamentos de hoje a cada 2 min
const vivo = { ocupado: false, em: 0, mudancas: 0, erro: '', ultima: '', hojeEm: 0, hojeUsos: null };
let token = '', ctrl = null, falhouEm = 0, pausado = false;
let dados = null;      // {quando, centro, numeros, sacas:{1:[],3:[],9:[],8:[]}, avisos:[]}
let consumo = {};      // {dia: {sacas, comChip, obrig, obrigComChip}} — dias fechados não mudam
let historico = [], obrigatorias = self.SACAS.OBRIGATORIAS.slice();
let filtro = { estado: 1, faixa: '', destino: '', busca: '', cruz: '', pag: 0 };
// "autorizada" = lista da planilha de unidades autorizadas (a mesma da Utilização de Sacas)
const AUTORIZADAS = E.autorizadasCom(self.SACAS.OBRIGATORIAS);
const comHoje = () => (vivo.hojeUsos ? Object.assign({}, consumo, { [hoje()]: { usos: vivo.hojeUsos } }) : consumo);
const diasComUso = () => Object.keys(comHoje()).filter(d => comHoje()[d].usos).sort();
const usosRfid = () => E.ultimoUso(comHoje(), AUTORIZADAS);

const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
const nf = n => (n === null || n === undefined ? '—' : Math.round(Number(n)).toLocaleString('pt-BR'));
const dec = n => (n === null || n === undefined ? '—' : Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 1 }));
const pc = (a, b) => (b ? Math.round(100 * a / b) + '%' : '—');
const br = d => d.slice(8, 10) + '/' + d.slice(5, 7);
const dataHora = t => (t ? br(t) + ' ' + t.slice(11, 16) : '—');
const hora = t => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const hoje = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
const somaDia = (d, n) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const status = (m, erro) => { $('status').textContent = m; $('status').style.color = erro ? '#b00020' : ''; };
const progresso = (p, m) => { $('barra').style.width = Math.round(p * 100) + '%'; if (m) status(m); };

async function lerToken() { const { token: t } = await chrome.storage.session.get(['token']); token = C.limparToken(t || ''); return token; }
function fetchJms(url, init) {
  let relogio;
  const estouro = new Promise((_, f) => { relogio = setTimeout(() => f(new TypeError('o JMS não respondeu em 45 segundos')), 45000); });
  const parar = new Promise((_, f) => { if (init.signal) init.signal.addEventListener('abort', () => f(new C.Cancelado('Cancelado')), { once: true }); });
  return Promise.race([buscar(url, init), estouro, parar]).finally(() => clearTimeout(relogio));
}
async function buscar(url, init) {
  let tabs = [];
  try { tabs = await chrome.tabs.query({ url: 'https://jmsbr.jtjms-br.com/*' }); } catch (_) {}
  const { signal, ...ini } = init;
  if (!tabs.length) return fetch(url, ini);
  const [res] = await chrome.scripting.executeScript({ target: { tabId: tabs[0].id }, args: [url, ini], func: async (u, i) => { try { const r = await fetch(u, i); return { status: r.status, ok: r.ok, texto: await r.text() }; } catch (e) { return { erro: String(e) }; } } });
  const r = res && res.result;
  if (!r) throw new TypeError('sem resposta da aba do JMS');
  if (r.erro) throw new TypeError(r.erro);
  return { status: r.status, ok: r.ok, text: async () => r.texto, json: async () => JSON.parse(r.texto) };
}
/* consulta de leitura da área de dispositivos do JMS, com 2 novas tentativas */
async function consultar(caminho, rota, corpo, sinalProprio) {
  const sinal = sinalProprio || ctrl.signal;
  let erro;
  for (let t = 0; t < 3; t++) {
    if (sinal.aborted) throw new C.Cancelado('Cancelado');
    if (t) await new Promise(r => setTimeout(r, 2500 * t));
    try {
      const r = await fetchJms(API + caminho, { method: 'POST', signal: sinal, headers: { authToken: token, lang: 'PT', langType: 'PT', timezone: 'GMT-0300', routeName: rota, 'Content-Type': 'application/json;charset=UTF-8' }, body: JSON.stringify(corpo) });
      if (r.status === 401 || r.status === 403) throw new C.TokenInvalido('HTTP ' + r.status);
      const j = await r.json();
      if (j.code !== 1) { if (/token|login|expir|登录/i.test(String(j.msg))) throw new C.TokenInvalido(String(j.msg)); throw new Error(j.msg || 'código ' + j.code); }
      return j.data || {};
    } catch (e) { if (e instanceof C.TokenInvalido || e instanceof C.Cancelado) throw e; erro = e; }
  }
  throw erro;
}

async function lerResumo(centro) {
  const d = await consultar('rbStatisticsCenterStock/page', 'centerWareStock', { current: 1, size: 100, appertainAgencyAreaCode: C.CFG.SCAN_SITE, materialType: 0, countryId: '1' });
  const r = (d.records || []).find(x => String(x.appertainCenterCode) === centro);
  if (!r) throw new Error('o inventário do JMS não trouxe o armazém do SC ' + centro);
  return E.numerosDoResumo(r);
}
/* a consulta da tela "Detalhes do inventário": todos os estados e armazéns; materialType 0 = saca (1 = caixa, fica fora).
   Regra da operação (27/11/2026): todo RFID desta tabela é saca vermelha. */
const corpoTabela = (centro, pagina, de, ate) => ({ current: pagina, size: 1000, statusList: [], networkCode: centro, materialType: 0, warehouseType: null, agencyCodes: [], startTimes: de || '', endTimes: ate || '', modelName: 'Detalhes do inventário', rfids: [], countryId: '1' });
async function lerTabela(centro, agora, aoLer, de, ate, sinal) {
  const um = await consultar('rbRfid/page', 'inventoryDetail', corpoTabela(centro, 1, de, ate), sinal), total = Number(um.total) || 0, paginas = Math.ceil(total / 1000);
  const vistas = new Map(); const juntar = d => (d.records || []).forEach(r => { const s = E.saca(r, agora); if (s.chip) vistas.set(s.chip, s); });
  juntar(um); if (aoLer) aoLer(vistas.size, total);
  let prox = 2;
  await Promise.all(Array.from({ length: 6 }, async () => { while (prox <= paginas) { const p = prox++; juntar(await consultar('rbRfid/page', 'inventoryDetail', corpoTabela(centro, p, de, ate), sinal)); if (aoLer) aoLer(vistas.size, total); } }));
  return { total, mapa: vistas };
}
const horaBR = ms => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'medium', hourCycle: 'h23' }).format(new Date(ms));
const maisNovaDe = mapa => { let m = ''; for (const s of mapa.values()) if (s.lida > m) m = s.lida; return m; };
/** a cada 15 s: só o que foi digitalizado desde a última digitalização conhecida (com 15 min de folga) */
async function atualizarAoVivo() {
  if (vivo.ocupado || ctrl || !dados || pausado || document.hidden) return;
  vivo.ocupado = true;
  const alvo = dados, sinal = new AbortController();
  try {
    if (!(await lerToken())) throw new C.TokenInvalido('sem sessão');
    const ref = Date.parse((vivo.ultima || horaBR(Date.now())).replace(' ', 'T') + 'Z'), de = new Date(ref - 15 * 60e3).toISOString().slice(0, 19).replace('T', ' ');
    const r = await lerTabela(alvo.centro, Date.now(), null, de, hoje() + ' 23:59:59', sinal.signal);
    if (dados !== alvo || ctrl) return;
    const n = E.mesclar(alvo.mapa, Array.from(r.mapa.values()));
    vivo.ultima = maisNovaDe(alvo.mapa); vivo.em = Date.now(); vivo.erro = ''; vivo.mudancas += n;
    let mudouHoje = false;
    if (Date.now() - vivo.hojeEm > HOJE_MS) {
      vivo.hojeEm = Date.now();
      const h = await self.SACASLER.lerDia(C, token, { signal: sinal.signal, fetch: fetchJms }, hoje(), new Set(obrigatorias.map(self.SACAS.norm)));
      if (h && !h.incompleto) { const u = E.usosDoDia(h.linhas); mudouHoje = !vivo.hojeUsos || u.length !== vivo.hojeUsos.length; vivo.hojeUsos = u; }
    }
    if (n || mudouHoje) { alvo.sacas = E.porEstado(alvo.mapa); desenhar(); }
  } catch (e) { vivo.erro = e instanceof C.TokenInvalido ? 'sem sessão do JMS' : e.message; }
  finally { vivo.ocupado = false; pintarVivo(); }
}
function pintarVivo() {
  const el = $('esVivo'); if (!el) return;
  const ha = vivo.em ? Math.max(0, Math.round((Date.now() - vivo.em) / 1000)) : null;
  el.className = 'evivo ' + (vivo.erro ? 'no' : ha !== null && ha < 60 ? 'ok' : 'espera');
  el.textContent = !dados ? 'lendo a tabela…' : vivo.erro ? 'ao vivo com falha: ' + vivo.erro : (pausado ? 'pausado' : 'AO VIVO') + (ha === null ? '' : ' · conferido há ' + (ha < 60 ? ha + ' s' : Math.floor(ha / 60) + ' min')) + (vivo.ultima ? ' · última digitalização no JMS ' + vivo.ultima.slice(11, 19) : '') + (vivo.mudancas ? ' · ' + nf(vivo.mudancas) + ' mudanças desde a leitura completa' : '');
}

async function ler() {
  if (ctrl) return;
  const centro = $('esSc').value.trim() || C.CFG.CGE_COD;
  if (!(await lerToken())) { falhouEm = Date.now() - APOS_FALHA_MS + 60e3; status('Sem sessão do JMS: abra o JMS e navegue em qualquer tela. Tento de novo sozinho em 1 minuto.', true); return; }
  if (ctrl) return;
  ctrl = new AbortController(); $('esAtualizar').disabled = true; $('esCancelar').disabled = false;
  try {
    const agora = Date.now(), avisos = [];
    progresso(0.03, 'Lendo o resumo do armazém…');
    const numeros = await lerResumo(centro);
    const r = await lerTabela(centro, agora, (n, t) => progresso(0.05 + 0.67 * (t ? n / t : 1), `Lendo a tabela de sacas vermelhas: ${nf(n)} de ${nf(t)}…`));
    if (r.mapa.size < r.total) avisos.push(`A tabela informa ${nf(r.total)} sacas e a leitura trouxe ${nf(r.mapa.size)}. Pode haver movimento durante a leitura.`);
    dados = { quando: Date.now(), centro, numeros, mapa: r.mapa, sacas: E.porEstado(r.mapa), avisos };
    vivo.ultima = maisNovaDe(r.mapa); vivo.em = Date.now(); vivo.mudancas = 0; vivo.erro = '';
    const sacas = dados.sacas;
    desenhar();
    // consumo: só lê os dias fechados que ainda não foram lidos
    const fim = somaDia(hoje(), -1), dias = Array.from({ length: DIAS_CONSUMO }, (_, i) => somaDia(fim, i - DIAS_CONSUMO + 1));
    const obrig = new Set(obrigatorias.map(self.SACAS.norm)), faltam = dias.filter(d => !consumo[d] || !consumo[d].usos);
    for (let i = 0; i < faltam.length; i++) {
      progresso(0.72 + 0.27 * i / faltam.length, `Lendo o consumo de ${br(faltam[i])} (${i + 1} de ${faltam.length})…`);
      try {
        const r = await self.SACASLER.lerDia(C, token, { signal: ctrl.signal, fetch: fetchJms }, faltam[i], obrig);
        if (r && !r.incompleto) consumo[faltam[i]] = Object.assign(E.consumoDoDia(r.linhas), { usos: E.usosDoDia(r.linhas) }); else avisos.push(`Consumo de ${br(faltam[i])}: leitura incompleta, ficou fora da média.`);
      } catch (e) { if (e instanceof C.Cancelado || e instanceof C.TokenInvalido) throw e; avisos.push(`Consumo de ${br(faltam[i])} não foi lido: ${e.message}`); }
    }
    Object.keys(consumo).forEach(d => { if (!dias.includes(d)) delete consumo[d]; });
    const est = E.resumoEstado(sacas[1]);
    historico = E.guardarHistorico(historico, { dia: hoje(), centro, estoque: numeros.atual, paradas: est.paradas, transferencia: numeros.transferencia, perdidas: numeros.perdidas });
    falhouEm = 0; desenhar(); await guardar();
    progresso(1, `Tabela completa lida às ${hora(dados.quando)} · mudanças a cada 15 s · releitura completa às ${hora(dados.quando + RELER_MS)}.`);
  } catch (e) {
    if (e instanceof C.Cancelado) status('Leitura cancelada. A atualização automática está pausada: clique em "Atualizar agora".');
    else { falhouEm = Date.now(); status((e instanceof C.TokenInvalido ? 'O JMS recusou a sessão: recarregue a aba do JMS' : 'Não consegui ler: ' + e.message) + '. Tento de novo sozinho às ' + hora(falhouEm + APOS_FALHA_MS) + '.', true); }
  } finally { ctrl = null; $('esAtualizar').disabled = false; $('esCancelar').disabled = true; }
}
async function guardar() { try { await chrome.storage.local.set({ estoqueConsumoVerm: consumo, estoqueHist: historico }); } catch (_) {} }
function automatico() {
  if (ctrl || pausado || document.hidden || Date.now() - falhouEm < APOS_FALHA_MS) return;
  if (!dados || Date.now() - dados.quando > RELER_MS || dados.centro !== ($('esSc').value.trim() || C.CFG.CGE_COD)) ler();
}

/* ---------- tela ---------- */
const POR_PAGINA = 50;
const CLASSE = { aut: 'Sim', nao: 'Não' };
const bloco = (t, s, corpo, cls) => `<section class="eb ${cls || ''}"><header><h3>${t}</h3>${s ? `<small>${s}</small>` : ''}</header>${corpo}</section>`;
function barras(itens, ativo, atributo) {
  const mx = Math.max(1, ...itens.map(i => i.n)), tot = itens.reduce((s, i) => s + i.n, 0);
  return `<div class="ebar">${itens.map(i => `<button type="button" class="${ativo === i.id ? 'on' : ''} ${i.cls || ''}" ${atributo}="${esc(i.id)}"><span title="${esc(i.nome)}">${esc(i.nome)}</span><b>${nf(i.n)}</b><em>${pc(i.n, tot)}</em><i><u style="width:${(100 * i.n / mx).toFixed(1)}%"></u></i></button>`).join('')}</div>`;
}
const doEstado = () => (filtro.estado === 0 ? Array.from(dados.mapa.values()) : dados.sacas[filtro.estado] || []);
const filtradas = () => { const L = doEstado(); E.cruzar(L, usosRfid()); return L.filter(x => (!filtro.cruz || (filtro.cruz === 'sem' ? !x.uso : !!x.uso && x.uso.classe === filtro.cruz)) && (!filtro.usoDest || (!!x.uso && x.uso.dest === filtro.usoDest)) && (!filtro.faixa || (filtro.faixa === 'paradas' ? x.dias === null || x.dias > E.PARADA_DIAS : filtro.faixa === 'recentes' ? x.dias !== null && x.dias <= E.PARADA_DIAS : x.faixa === filtro.faixa)) && (!filtro.destino || (x.destino || '(sem registro)') === filtro.destino) && (!filtro.busca || (x.chip + ' ' + x.numero + ' ' + x.destino + ' ' + (x.uso ? x.uso.dest : '')).toUpperCase().includes(filtro.busca.toUpperCase()))).sort((a, b) => (b.dias === null ? 1e9 : b.dias) - (a.dias === null ? 1e9 : a.dias)); };
function tabelaSacas() {
  const L = filtradas(), paginas = Math.max(1, Math.ceil(L.length / POR_PAGINA));
  filtro.pag = Math.min(Math.max(0, filtro.pag || 0), paginas - 1);
  const ini = filtro.pag * POR_PAGINA, trecho = L.slice(ini, ini + POR_PAGINA);
  const seta = (para, texto, parado) => `<button type="button" data-pg="${para}" ${parado ? 'disabled' : ''}>${texto}</button>`;
  return `<div class="etb"><table><thead><tr><th>#</th><th>RFID</th><th>Estado</th><th>Última leitura</th><th>Dias sem leitura</th><th>Destino registrado no inventário</th><th>Último ensacamento do RFID</th><th>Ensacado para</th><th>Base autorizada?</th></tr></thead><tbody>${trecho.map((x, i) => `<tr><td>${nf(ini + i + 1)}</td><td><b>${esc(x.chip)}</b></td><td>${esc(E.ESTADOS[x.estado] || x.estado)}</td><td>${dataHora(x.lida)}</td><td><span class="edia ${x.dias === null || x.dias > E.PARADA_DIAS ? (x.dias === null || x.dias > 30 ? 'vermelho' : 'ambar') : 'verde'}">${x.dias === null ? 'sem data' : dec(x.dias)}</span></td><td>${esc(x.destino) || '<em>sem registro</em>'}</td>${x.uso ? `<td>${br(x.uso.dia)} ${x.uso.hm}</td><td><b>${esc(x.uso.dest) || '<em>sem destino</em>'}</b></td><td><span class="eaut ${x.uso.classe}">${CLASSE[x.uso.classe]}</span></td>` : '<td colspan="3"><em>sem uso nos dias lidos</em></td>'}</tr>`).join('') || '<tr><td colspan="9">Nenhuma saca com esse filtro.</td></tr>'}</tbody></table></div>
    <div class="epags"><span>${L.length ? `${nf(ini + 1)} a ${nf(ini + trecho.length)} de ${nf(L.length)}` : '0 sacas'} · das paradas há mais tempo para as mais recentes</span>${paginas > 1 ? `<div>${seta(0, '« Início', filtro.pag === 0)}${seta(filtro.pag - 1, '‹ Anterior', filtro.pag === 0)}<b>Página ${nf(filtro.pag + 1)} de ${nf(paginas)}</b>${seta(filtro.pag + 1, 'Próxima ›', filtro.pag >= paginas - 1)}${seta(paginas - 1, 'Fim »', filtro.pag >= paginas - 1)}</div>` : ''}</div>`;
}
function desenhar() {
  const el = $('esCorpo');
  if (!dados) { el.innerHTML = '<div class="evazio"><i></i>Lendo o estoque no JMS: o painel aparece aqui <b>sozinho</b>.<br>Somente leitura, nada é alterado.</div>'; return; }
  const cx = document.querySelector('.content'), y = cx.scrollTop, foco = document.activeElement && document.activeElement.id === 'esBusca' ? document.activeElement.selectionStart : null;
  const n = dados.numeros, est = E.resumoEstado(dados.sacas[1] || []), tra = E.resumoEstado(dados.sacas[3] || []), per = E.resumoEstado(dados.sacas[9] || []);
  const cob = E.cobertura(consumo, n.atual, est.recentes);
  const uso = E.usoDoChip(consumo);
  const parteBoa = est.n ? 100 * est.recentes / est.n : 0, muitaParada = est.paradas > est.n * 0.3;

  /* 1. situação: o número do JMS e quanto dele dá para considerar disponível */
  const heroi = `<section class="eheroi">
    <div class="eh-total">
      <button type="button" data-ver="1|" title="Estado 'Em estoque' na tabela de sacas. O resumo do inventário informa ${nf(n.atual)}."><span>Vermelhas em estoque no CGE</span><b>${nf(est.n)}</b></button>
      <p>tabela completa: <b>${nf(dados.mapa.size)}</b> em todos os estados</p>
    </div>
    <div class="eh-divisao">
      <h4>${muitaParada ? `Atenção: <b>${pc(est.paradas, est.n)}</b> do estoque está sem leitura há mais de ${E.PARADA_DIAS} dias` : `<b>${pc(est.recentes, est.n)}</b> do estoque foi lido nos últimos ${E.PARADA_DIAS} dias`}</h4>
      <div class="eh-barra" role="img" aria-label="${pc(est.recentes, est.n)} lidas recentemente"><u class="boa" style="width:${parteBoa.toFixed(1)}%"></u><u class="ma" style="width:${(est.n ? 100 - parteBoa : 0).toFixed(1)}%"></u></div>
      <div class="eh-lados">
        <button type="button" class="boa" data-ver="1|recentes" title="Sacas em estoque com alguma leitura recente: são as que dá para considerar disponíveis."><span>Disponíveis · lidas em até ${E.PARADA_DIAS} dias</span><b>${nf(est.recentes)}</b><em>ver na lista ›</em></button>
        <button type="button" class="ma" data-ver="1|paradas" title="Constam no estoque, mas sem leitura recente. Podem estar paradas, sem bipe ou fora do prédio."><span>Conferir no pátio · paradas</span><b>${nf(est.paradas)}</b><em>ver na lista ›</em></button>
      </div>
    </div>
    <div class="eh-cob" title="Sacas lidas nos últimos 7 dias ÷ média de sacas com chip montadas por dia. Não conta as que voltam durante o dia.">
      <span>Cobertura das disponíveis</span><b>${cob && cob.recentesPeloConsumo !== null ? dec(cob.recentesPeloConsumo) : '—'}</b><i>dia(s)</i>
      <em>${cob ? `consumo médio de ${nf(cob.comChip)} sacas com chip por dia` : 'lendo o consumo…'}</em>
    </div>
  </section>`;

  /* 2. o que está fora do estoque */
  const passo = (rot, valor, sub, cls, acao) => `<${acao ? 'button type="button" ' + acao : 'div'} class="ep ${cls || ''}"><b>${valor}</b><span>${rot}</span><em>${sub}</em></${acao ? 'button' : 'div'}>`;
  const fluxo = `<div class="efluxo">
    ${passo('Em transferência', nf(n.transferencia), tra.destinos.length ? `maior destino: ${esc(tra.destinos[0][0])} (${nf(tra.destinos[0][1])})` : 'nada a caminho', 'azul', 'data-ver="3|"')}
    ${passo('Chegando em breve', nf(n.chegando), 'número do inventário do JMS', 'azul')}
    ${passo('Aguardando entrada', nf(n.aguardando), 'ainda sem entrada no armazém', 'ambar')}
    ${passo('Marcadas como perdidas', nf(n.perdidas), 'baixa por perda no JMS', n.perdidas ? 'vermelho' : '', 'data-ver="9|"')}
    ${passo('Descartadas', nf(n.descartadas), 'baixa por descarte', '', 'data-ver="8|"')}
  </div>`;

  const cor = `<p class="enota"><i>i</i><span><b>Todas são sacas vermelhas</b> pela regra informada pela operação: todo RFID da tela "Detalhes do inventário" é vermelha. Tabela completa agora: <b>${nf(dados.mapa.size)}</b> sacas (as caixas ficam de fora). O JMS não tem campo de cor.</span></p>`;

  /* 3. idade das leituras em colunas */
  const mxF = Math.max(1, ...est.faixas.map(f => f.n));
  const colunas = `<div class="eidade">${est.faixas.map(f => `<button type="button" class="${f.ate <= E.PARADA_DIAS ? 'verde' : f.ate <= 30 ? 'ambar' : 'vermelho'} ${filtro.estado === 1 && filtro.faixa === f.id ? 'on' : ''}" data-faixa="${f.id}" title="${f.nome}: ${nf(f.n)} sacas. Clique para ver."><b>${nf(f.n)}</b><i><u style="height:${(100 * f.n / mxF).toFixed(1)}%"></u></i><span>${f.nome}</span><em>${pc(f.n, est.n)}</em></button>`).join('')}</div>
    <p class="eleg"><span><i class="verde"></i>disponíveis</span><span><i class="ambar"></i>paradas até 30 dias</span><span><i class="vermelho"></i>paradas há mais de 30 dias</span></p>
    <p class="erod">Leitura mais recente do estoque: ${dataHora(est.maisNova)} · mais antiga: ${est.maisAntiga ? br(est.maisAntiga) + '/' + est.maisAntiga.slice(0, 4) : '—'}</p>`;
  const idade = bloco('Há quanto tempo as sacas não são lidas', 'clique numa coluna para ver as sacas', colunas);

  let consumoHtml = '<p class="erod">O consumo dos últimos dias ainda está sendo lido.</p>';
  if (cob) {
    const mx = Math.max(1, ...cob.dias.map(d => Math.max(consumo[d].obrig, consumo[d].comChip)));
    consumoHtml = `<div class="edias">${cob.dias.map(d => { const c = consumo[d]; return `<div title="${br(d)}: ${nf(c.comChip)} sacas com chip · ${nf(c.obrig)} obrigatórias (${nf(c.obrigComChip)} delas com chip)"><b>${nf(c.comChip)}</b><i><u class="chip" style="height:${(100 * c.comChip / mx).toFixed(1)}%"></u><u class="nec" style="height:${(100 * c.obrig / mx).toFixed(1)}%"></u></i><small>${br(d)}</small></div>`; }).join('')}</div>
      <p class="eleg"><span><i class="chip"></i>montadas com chip</span><span><i class="nec"></i>para destino obrigatório (necessidade)</span></p>
      <div class="emini"><div><b>${nf(cob.comChip)}</b><span>com chip por dia</span></div><div><b>${nf(cob.obrig)}</b><span>obrigatórias por dia</span></div><div class="${cob.rafias > 0.05 * cob.obrig ? 'ruim' : ''}"><b>${nf(cob.rafias)}</b><span>obrigatórias sem chip por dia</span></div><div><b>${dec(cob.recentesPelaNecessidade)}</b><span>dias cobrindo a necessidade</span></div><div><b>${dec(cob.peloConsumo)}</b><span>dias se todo o estoque do JMS existir</span></div></div>`;
  }

  /* 4. destinos */
  const listaDest = (l, estado) => l.length ? barras(l.slice(0, 10).map(d => ({ id: estado + '|' + d[0], nome: d[0], n: d[1] })), filtro.estado === estado ? estado + '|' + filtro.destino : '', 'data-dest') + (l.length > 10 ? `<p class="erod">Mais ${nf(l.length - 10)} destinos: busque pelo nome na lista abaixo.</p>` : '') : '<p class="erod">Nenhuma saca.</p>';
  const destinos = bloco('Em estoque, por destino', 'destino da última montagem', listaDest(est.destinos, 1));
  const trans = bloco('Em transferência, por destino', `${nf(tra.n)} sacas`, listaDest(tra.destinos, 3) + (tra.n ? `<p class="erod">${tra.faixas.filter(f => f.n).map(f => `${nf(f.n)} sem leitura há ${f.nome}`).join(' · ')}</p>` : ''));
  const perdidas = bloco('Perdidas, pela última leitura', `${nf(per.n)} sacas`, per.n ? barras(per.faixas.filter(f => f.n).map(f => ({ id: f.id, nome: f.nome, n: f.n, cls: 'vermelho' })), filtro.estado === 9 ? filtro.faixa : '', 'data-perdida') : '<p class="erod">Nenhuma saca perdida.</p>');

  const hist = historico.filter(h => h.centro === dados.centro);
  const evol = hist.length > 1 ? bloco('Evolução', `um ponto por dia em que o painel ficou aberto${hist.length > 10 ? ' · últimos 10 (todos vão na planilha)' : ''}`, `<div class="etb"><table><thead><tr><th>Dia</th><th>Em estoque</th><th>Paradas há mais de ${E.PARADA_DIAS} dias</th><th>Em transferência</th><th>Perdidas</th></tr></thead><tbody>${hist.slice(-10).reverse().map(h => `<tr><td>${br(h.dia)}</td><td>${nf(h.estoque)}</td><td>${nf(h.paradas)}</td><td>${nf(h.transferencia)}</td><td>${nf(h.perdidas)}</td></tr>`).join('')}</tbody></table></div>`) : '';

  const usos = usosRfid(), todas = Array.from(dados.mapa.values()), cz = E.cruzar(todas, usos), nd = diasComUso();
  const env = E.envios(usos, dados.mapa, nd);
  const cartaoCz = (id, rot, v) => `<button type="button" class="ecz ${id} ${filtro.cruz === id && !filtro.usoDest ? 'on' : ''}" data-cruz="${id}"><b>${nf(v)}</b><span>${rot}</span><em>${pc(v, todas.length)} da tabela</em></button>`;
  const rank = (classe, vazio) => { const L = env.destinos.filter(d => d.classe === classe).slice(0, 12), mx = Math.max(1, ...L.map(d => d.n)); return L.length ? `<div class="ebar">${L.map(d => `<button type="button" class="${classe === 'nao' ? 'vermelho' : 'ambar'} ${filtro.usoDest === d.dest ? 'on' : ''}" data-usodest="${esc(d.dest)}"><span title="${esc(d.dest)}">${esc(d.dest)}${d.parecido ? ` <small>(a planilha traz ${esc(d.parecido)})</small>` : ''}</span><b>${nf(d.n)}</b><em></em><i><u style="width:${(100 * d.n / mx).toFixed(1)}%"></u></i></button>`).join('')}</div>` : `<p class="erod">${vazio}</p>`; };
  const quadroRfid = bloco('Sacas vermelhas x bases autorizadas', nd.length ? `pelo último ensacamento de cada RFID, de ${br(nd[0])} a ${br(nd[nd.length - 1])}${vivo.hojeUsos ? ' (inclui hoje, até onde o relatório chegou)' : ''}` : 'lendo os ensacamentos…', nd.length ? `<div class="eczs">${cartaoCz('nao', 'último ensacamento para base <b>NÃO autorizada</b>', cz.nao)}${cartaoCz('aut', 'para base <b>autorizada</b>', cz.aut)}${cartaoCz('sem', '<b>sem ensacamento</b> nesses dias', cz.sem)}</div>
    <div class="etres"><div><h4>Último envio para base não autorizada, por destino</h4>${rank('nao', 'Nenhum nesses dias.')}</div>
    <div><h4>Último envio de cada RFID, por dia</h4><div class="etb"><table><thead><tr><th>Dia do último envio</th><th>Autorizada</th><th>Não autorizada</th></tr></thead><tbody>${env.dias.slice().reverse().map(d => `<tr><td>${br(d.dia)}${d.dia === hoje() ? ' (parcial)' : ''}</td><td>${nf(d.aut)}</td><td><b>${nf(d.nao)}</b></td></tr>`).join('')}</tbody></table></div></div></div>
    <p class="erod">Cada RFID conta uma vez, pelo ÚLTIMO envio nos dias lidos: envios anteriores da mesma saca não entram nos quadros. Entram só os RFIDs que estão na tabela de sacas vermelhas deste armazém agora. Autorizada = planilha "SCs e Dcs Autorizados"; contam também os nomes do JMS já confirmados como a mesma unidade: ${Object.entries(E.PARECIDOS).map(([a, b]) => esc(a) + ' = ' + esc(b)).join(', ')}. Mostrando os 12 maiores destinos de cada quadro.</p>` : '<p class="erod">Os ensacamentos dos últimos dias ainda estão sendo lidos.</p>', 'cruz');

  const chips = [[0, 'Tabela completa', dados.mapa.size]].concat([1, 5, 3, 11, 2, 9, 8].map(e => [e, E.ESTADOS[e], (dados.sacas[e] || []).length])).map(c => `<button type="button" class="${filtro.estado === c[0] ? 'on' : ''}" data-estado="${c[0]}">${c[1]} <b>${nf(c[2])}</b></button>`).join('');
  const nomeFiltro = filtro.faixa === 'paradas' ? `paradas há mais de ${E.PARADA_DIAS} dias` : filtro.faixa === 'recentes' ? `lidas nos últimos ${E.PARADA_DIAS} dias` : (E.FAIXAS.find(f => f.id === filtro.faixa) || {}).nome;
  const lista = bloco('Saca por saca · conferência física', 'filtre e baixe a lista para procurar no pátio', `<div class="eferr"><div class="eseg">${chips}</div><input id="esBusca" type="search" placeholder="Buscar chip, número ou destino" value="${esc(filtro.busca)}" aria-label="Buscar saca">${nomeFiltro ? `<button type="button" class="etag" data-limpar="faixa">${esc(nomeFiltro)} ×</button>` : ''}${filtro.cruz ? `<button type="button" class="etag" data-limpar="cruz">${{ aut: 'ensacada para autorizada', nao: 'ensacada para NÃO autorizada', sem: 'sem ensacamento no período' }[filtro.cruz]} ×</button>` : ''}${filtro.usoDest ? `<button type="button" class="etag" data-limpar="usoDest">ensacada para ${esc(filtro.usoDest)} ×</button>` : ''}${filtro.destino ? `<button type="button" class="etag" data-limpar="destino">${esc(filtro.destino)} ×</button>` : ''}<button type="button" class="epri" id="esLista">Baixar esta lista</button></div><div id="esTabela">${tabelaSacas()}</div>`, 'lista');

  const explica = `<details class="eexp" ${el.querySelector('.eexp[open]') ? 'open' : ''}><summary>De onde vêm os números e o que eles significam</summary>
    <ul><li><b>Fonte:</b> "Inventário do armazém SC" do JMS (${esc(n.armazem)} · ${esc(n.sc)}), com o detalhe saca por saca.</li>
    <li><b>Cor:</b> o JMS não tem campo de cor. Vale a regra informada pela operação em 27/11/2026: todo RFID da tela "Detalhes do inventário" é saca vermelha.</li>
    <li><b>Ao vivo:</b> a cada 15 s são lidas só as sacas digitalizadas desde a última digitalização conhecida; a tabela inteira é relida a cada 10 min.</li>
    <li><b>Estoque total</b> = estoque atual + em transferência.</li>
    <li><b>Parada</b> = sem nenhuma leitura há mais de ${E.PARADA_DIAS} dias. Não quer dizer que sumiu: quer dizer que o sistema não a vê.</li>
    <li><b>Cobertura</b> = sacas ÷ média diária dos últimos ${DIAS_CONSUMO} dias fechados. Não considera as sacas que chegam de volta no mesmo período.</li>
    <li><b>Outros números do inventário, com significado que não foi confirmado:</b> "Para realocação" ${nf(n.realocacao)} (é maior que o próprio estoque, então não foi somado a nada); em reparo ${nf(n.reparo)}; aguardando reparo ${nf(n.esperandoReparo)}; a ser emitido ${nf(n.aEmitir)}.</li></ul></details>`;

  const avisos = dados.avisos.length ? `<div class="eavisos">${dados.avisos.map(a => `<p>${esc(a)}</p>`).join('')}</div>` : '';
  el.innerHTML = avisos + heroi + fluxo + cor + quadroRfid + `<div class="egrade">${idade}${bloco(`Consumo dos últimos ${DIAS_CONSUMO} dias`, 'do relatório de montagem de sacas do JMS', consumoHtml)}</div><div class="egrade tres">${destinos}${trans}${perdidas}</div>` + evol + lista + explica;
  cx.scrollTop = y;
  if (foco !== null && $('esBusca')) { $('esBusca').focus({ preventScroll: true }); $('esBusca').setSelectionRange(foco, foco); }
  $('esExportar').disabled = false;
}

/* ---------- planilhas ---------- */
function baixarArquivo(buf, nome) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); a.download = nome; a.click(); }
function aba(wb, nome, titulo, cab, larg, linhas) {
  const ws = wb.addWorksheet(nome, { views: [{ state: 'frozen', ySplit: 3, showGridLines: false }] });
  larg.forEach((w, i) => { ws.getColumn(i + 1).width = w; });
  ws.getCell('A1').value = titulo; ws.getCell('A1').font = { bold: true, size: 13 };
  cab.forEach((h, i) => { const c = ws.getCell(3, i + 1); c.value = h; c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFC8102E' } }; });
  linhas.forEach(l => ws.addRow(l));
  if (linhas.length) ws.autoFilter = { from: { row: 3, column: 1 }, to: { row: 3 + linhas.length, column: cab.length } };
  return ws;
}
const CAB_SACAS = ['RFID', 'Estado', 'Última leitura', 'Dias sem leitura', 'Número da saca', 'Destino registrado', 'Último ensacamento do RFID', 'Ensacado para', 'Base autorizada?', 'Conferida no pátio?'], LARG_SACAS = [20, 18, 20, 16, 20, 26, 26, 24, 18, 20];
const linhaSaca = x => [x.chip, E.ESTADOS[x.estado] || String(x.estado), x.lida, x.dias === null ? '' : Math.round(x.dias * 10) / 10, x.numero, x.destino, x.uso ? br(x.uso.dia) + ' ' + x.uso.hm : '', x.uso ? x.uso.dest : '', x.uso ? CLASSE[x.uso.classe] : '', ''];
async function exportarLista() {
  const L = filtradas(); if (!L.length) return;
  const wb = new ExcelJS.Workbook(); aba(wb, 'Sacas', `Sacas com chip · ${nf(L.length)} da lista filtrada · leitura de ${new Date(dados.quando).toLocaleString('pt-BR')}`, CAB_SACAS, LARG_SACAS, L.map(linhaSaca));
  baixarArquivo(await wb.xlsx.writeBuffer(), `Sacas_conferencia_${hoje()}.xlsx`); status(`Lista exportada: ${nf(L.length)} sacas.`);
}
async function exportarPainel() {
  if (!dados) return;
  status('Montando a planilha…');
  E.cruzar(Array.from(dados.mapa.values()), usosRfid());
  const n = dados.numeros, est = E.resumoEstado(dados.sacas[1] || []), cob = E.cobertura(consumo, n.atual, est.recentes), quando = new Date(dados.quando).toLocaleString('pt-BR');
  const wb = new ExcelJS.Workbook(); wb.creator = 'Painel CGE';
  aba(wb, 'Resumo', `Estoque de sacas vermelhas · ${n.armazem} · ${quando}`, ['Medida', 'Quantidade'], [58, 18], [['Em estoque (JMS)', n.atual], ['Lidas nos últimos 7 dias', est.recentes], ['Paradas há mais de 7 dias', est.paradas], ['Estoque total (estoque + transferência)', n.total], ['Em transferência', n.transferencia], ['Chegando em breve', n.chegando], ['Aguardando entrada', n.aguardando], ['Perdidas', n.perdidas], ['Descartadas', n.descartadas]].concat(cob ? [['Sacas com chip montadas por dia (média)', Math.round(cob.comChip)], ['Sacas para destino obrigatório por dia (média)', Math.round(cob.obrig)], ['Dias de cobertura das lidas recentemente', cob.recentesPeloConsumo === null ? '' : Math.round(cob.recentesPeloConsumo * 10) / 10]] : []));
  aba(wb, 'Tempo sem leitura', 'Sacas em estoque por tempo sem leitura', ['Faixa', 'Sacas'], [24, 14], est.faixas.map(f => [f.nome, f.n]));
  aba(wb, 'Consumo diário', 'Do relatório de montagem de sacas', ['Dia', 'Sacas montadas', 'Com chip', 'Obrigatórias', 'Obrigatórias com chip'], [14, 18, 14, 16, 24], Object.keys(consumo).sort().map(d => [br(d), consumo[d].sacas, consumo[d].comChip, consumo[d].obrig, consumo[d].obrigComChip]));
  aba(wb, 'Paradas (conferir)', 'Em estoque sem leitura há mais de 7 dias: procurar no pátio', CAB_SACAS, LARG_SACAS, (dados.sacas[1] || []).filter(x => x.dias === null || x.dias > E.PARADA_DIAS).sort((a, b) => (b.dias || 1e9) - (a.dias || 1e9)).map(linhaSaca));
  aba(wb, 'Fora do estoque', 'Sacas vermelhas nos demais estados', CAB_SACAS, LARG_SACAS, Array.from(dados.mapa.values()).filter(x => x.estado !== 1).map(linhaSaca));
  aba(wb, 'Para não autorizada', 'Último envio do RFID para base NÃO autorizada (nome exato da planilha)', CAB_SACAS, LARG_SACAS, Array.from(dados.mapa.values()).filter(x => x.uso && x.uso.classe === 'nao').sort((a, b) => b.uso.quando.localeCompare(a.uso.quando)).map(linhaSaca));
  baixarArquivo(await wb.xlsx.writeBuffer(), `Estoque_sacas_vermelhas_${hoje()}.xlsx`); status('Planilha do estoque exportada.');
}

/* ---------- ações ---------- */
const irLista = () => { const l = document.querySelector('.eb.lista'); if (l) l.scrollIntoView({ block: 'start' }); };
function filtrar(estado, faixa, destino) { filtro = { estado, faixa: faixa || '', destino: destino || '', busca: '', cruz: '', pag: 0 }; desenhar(); irLista(); }
$('esCorpo').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || !dados) return;
  if (b.dataset.cruz) { filtro = { estado: 0, faixa: '', destino: '', busca: '', cruz: b.dataset.cruz, usoDest: '', pag: 0 }; desenhar(); irLista(); }
  else if (b.dataset.usodest) { filtro = { estado: 0, faixa: '', destino: '', busca: '', cruz: '', usoDest: b.dataset.usodest, pag: 0 }; desenhar(); irLista(); }
  else if (b.dataset.ver !== undefined) { const [s, f] = b.dataset.ver.split('|'); filtrar(Number(s), f); }
  else if (b.dataset.faixa) filtrar(1, b.dataset.faixa);
  else if (b.dataset.perdida) filtrar(9, b.dataset.perdida);
  else if (b.dataset.dest) { const i = b.dataset.dest.indexOf('|'); filtrar(Number(b.dataset.dest.slice(0, i)), '', b.dataset.dest.slice(i + 1)); }
  else if (b.dataset.estado !== undefined) { filtro = { estado: Number(b.dataset.estado), faixa: '', destino: '', busca: filtro.busca, cruz: filtro.cruz, pag: 0 }; desenhar(); }
  else if (b.dataset.limpar) { filtro[b.dataset.limpar] = ''; filtro.pag = 0; desenhar(); }
  else if (b.dataset.pg !== undefined) { filtro.pag = Number(b.dataset.pg); $('esTabela').innerHTML = tabelaSacas(); irLista(); }
  else if (b.id === 'esLista') exportarLista().catch(x => status('Não consegui exportar: ' + x.message, true));
});
$('esCorpo').addEventListener('input', e => { if (e.target.id !== 'esBusca') return; filtro.busca = e.target.value.trim(); filtro.pag = 0; $('esTabela').innerHTML = tabelaSacas(); });
$('esAtualizar').onclick = () => { pausado = false; falhouEm = 0; ler(); };
$('esCancelar').onclick = () => { if (ctrl) { pausado = true; ctrl.abort(); } };
$('esExportar').onclick = () => exportarPainel().catch(x => status('Não consegui exportar: ' + x.message, true));
$('esSc').onchange = () => { vivo.hojeUsos = null; vivo.hojeEm = 0; vivo.ultima = ''; dados = null; falhouEm = 0; desenhar(); automatico(); };
(async () => {
  $('esSc').value = C.CFG.CGE_COD;
  try {
    const g = await chrome.storage.local.get(['estoqueConsumoVerm', 'estoqueHist']);
    consumo = g.estoqueConsumoVerm || {}; historico = g.estoqueHist || [];
  } catch (_) {}
  desenhar(); automatico(); setInterval(automatico, 30e3); setInterval(atualizarAoVivo, VIVO_MS); setInterval(pintarVivo, 1000); document.addEventListener('visibilitychange', automatico);
})();
