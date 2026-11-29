'use strict';
/* Módulo SACAS AO VIVO. SOMENTE LEITURA no JMS: o relatório de montagem de sacas de HOJE (a cada 30 s) e a tabela
   "Detalhes do inventário" (sacas vermelhas: completa a cada 10 min, só o que mudou a cada 15 s). Sem nomes de pessoas. */
const $ = id => document.getElementById(id);
const C = Core, E = ESTOQUE, S = SACAS, V = SACASVIVO;
const API = 'https://gw.jtjms-br.com/smartdevice/api/';
const FORMACAO_MS = 10e3, MUDANCAS_MS = 10e3, COMPLETA_MS = 10 * 60e3, RELATORIO_INTEIRO_MS = 3 * 60e3, POR_PAGINA = 50;
// utilização: a MESMA lista e regra do módulo Utilização de Sacas. VERMELHA: a lista mais os nomes confirmados do JMS
let AUTORIZADAS = new Set(S.OBRIGATORIAS), PERMITIDAS = E.autorizadasCom(S.OBRIGATORIAS);
function usarLista(lista) { const l = Array.isArray(lista) && lista.length ? lista : S.OBRIGATORIAS; AUTORIZADAS = new Set(l); PERMITIDAS = E.autorizadasCom(l); }
const estado = { totalRel: -1, inteiroEm: 0, tentativa: {}, motor: '', montagens: new Map(), montagensDia: '', tabela: null, tabelaEm: 0, ultimaDigital: '', mudancasEm: 0, linhas: null, formacaoEm: 0, incompleto: 0, erro: { tabela: '', formacao: '' }, vistas: null, destaque: new Set(), filtro: 'alertas', destino: '', busca: '', pag: 0, pausado: false, dia: '', lendo: {} };
let token = '';

const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
const nf = n => Number(n || 0).toLocaleString('pt-BR');
const pct = (a, d) => (d ? (100 * a / d).toFixed(2).replace('.', ',') + '%' : '—');
const hoje = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
const horaBR = ms => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'medium', hourCycle: 'h23' }).format(new Date(ms));
const status = (m, erro) => { $('status').textContent = m; $('status').style.color = erro ? '#b00020' : ''; };

async function lerToken() { const { token: t } = await chrome.storage.session.get(['token']); token = C.limparToken(t || ''); return token; }
function fetchJms(url, init) {
  let relogio;
  const estouro = new Promise((_, f) => { relogio = setTimeout(() => f(new TypeError('o JMS não respondeu em 45 segundos')), 45000); });
  return Promise.race([buscar(url, init), estouro]).finally(() => clearTimeout(relogio));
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
async function consultar(corpo) {
  let erro;
  for (let t = 0; t < 3; t++) {
    if (t) await new Promise(r => setTimeout(r, 2000 * t));
    try {
      const r = await fetchJms(API + 'rbRfid/page', { method: 'POST', headers: { authToken: token, lang: 'PT', langType: 'PT', timezone: 'GMT-0300', routeName: 'inventoryDetail', 'Content-Type': 'application/json;charset=UTF-8' }, body: JSON.stringify(corpo) });
      if (r.status === 401 || r.status === 403) throw new C.TokenInvalido('HTTP ' + r.status);
      const j = await r.json();
      if (j.code !== 1) { if (/token|login|expir|登录/i.test(String(j.msg))) throw new C.TokenInvalido(String(j.msg)); throw new Error(j.msg || 'código ' + j.code); }
      return j.data || {};
    } catch (e) { if (e instanceof C.TokenInvalido) throw e; erro = e; }
  }
  throw erro;
}
/* a mesma consulta da tela "Detalhes do inventário": todo RFID dela é saca vermelha (regra da operação); materialType 0 = saca */
async function lerTabela(de, ate) {
  const corpo = p => ({ current: p, size: 1000, statusList: [], networkCode: C.CFG.CGE_COD, materialType: 0, warehouseType: null, agencyCodes: [], startTimes: de || '', endTimes: ate || '', modelName: 'Detalhes do inventário', rfids: [], countryId: '1' });
  const um = await consultar(corpo(1)), total = Number(um.total) || 0, paginas = Math.ceil(total / 1000), mapa = new Map(), agora = Date.now();
  const juntar = d => (d.records || []).forEach(r => { const s = E.saca(r, agora); if (s.chip) mapa.set(s.chip, s); });
  juntar(um); let prox = 2;
  await Promise.all(Array.from({ length: 6 }, async () => { while (prox <= paginas) { const p = prox++; juntar(await consultar(corpo(p))); } }));
  return { total, mapa };
}
const maisNova = mapa => { let m = ''; for (const s of mapa.values()) if (s.lida > m) m = s.lida; return m; };
const textoErro = e => (e instanceof C.TokenInvalido ? 'sem sessão do JMS: abra o JMS e navegue em uma tela' : e.message);

/** uma leitura de cada tipo por vez */
async function tarefa(nome, chave, f) {
  if (estado.lendo[nome]) return;
  estado.lendo[nome] = true; estado.tentativa[nome] = Date.now();
  try { if (!(await lerToken())) throw new C.TokenInvalido('sem sessão'); await f(); estado.erro[chave] = ''; }
  catch (e) { estado.erro[chave] = textoErro(e); }
  finally { estado.lendo[nome] = false; pintarVivo(); desenhar(); }
}
const lerCompleta = () => tarefa('completa', 'tabela', async () => {
  const r = await lerTabela();
  estado.tabela = r.mapa; estado.tabelaEm = estado.mudancasEm = Date.now(); estado.ultimaDigital = maisNova(r.mapa);
});
const lerMudancas = () => tarefa('mudancas', 'tabela', async () => {
  const ref = Date.parse((estado.ultimaDigital || horaBR(Date.now())).replace(' ', 'T') + 'Z'), de = new Date(ref - 15 * 60e3).toISOString().slice(0, 19).replace('T', ' ');
  const r = await lerTabela(de, hoje() + ' 23:59:59');
  E.mesclar(estado.tabela, Array.from(r.mapa.values())); estado.ultimaDigital = maisNova(estado.tabela); estado.mudancasEm = Date.now();
});
async function totalDoRelatorio(dia) {
  const api = new C.RelatorioApi(token, 'detail/sdploopbagBuildbagDetail', 'CirculationBagReport', { fetch: fetchJms, log() {}, pausa: 0, esperas: [3] });
  const d = await api.pagina({ current: 1, size: 1, countryId: '1', startTime: dia + ' 00:00:00', endTime: dia + ' 23:59:59' }, 1);
  return Number(d.total) || 0;
}
const lerFormacao = () => tarefa('formacao', 'formacao', async () => {
  const dia = hoje(), total = await totalDoRelatorio(dia);
  if (estado.linhas && estado.dia === dia && total === estado.totalRel && !estado.incompleto && Date.now() - estado.inteiroEm < RELATORIO_INTEIRO_MS) { estado.formacaoEm = Date.now(); return; }
  const r = await self.SACASLER.lerDia(C, token, { fetch: fetchJms }, dia, new Set(Array.from(AUTORIZADAS).map(S.norm)));
  if (dia !== hoje()) return;
  estado.linhas = r.linhas; estado.dia = dia; estado.incompleto = r.incompleto !== undefined ? r.total - r.incompleto : 0; estado.formacaoEm = estado.inteiroEm = Date.now(); estado.totalRel = total;
});

function batida(forcar) {
  if (estado.pausado) return;   // continua em segundo plano: a atualização é automática
  if (estado.dia && estado.dia !== hoje()) { estado.linhas = null; estado.vistas = null; estado.dia = ''; estado.formacaoEm = 0; }
  const agora = Date.now(), pode = (nome, chave) => forcar || !estado.erro[chave] || agora - (estado.tentativa[nome] || 0) > 20e3;   // depois de falha, tenta de novo em 20 s
  if ((forcar || agora - estado.formacaoEm > FORMACAO_MS) && pode('formacao', 'formacao')) lerFormacao();
  if (!estado.tabela || agora - estado.tabelaEm > COMPLETA_MS) { if (pode('completa', 'tabela')) lerCompleta(); } else if ((forcar || agora - estado.mudancasEm > MUDANCAS_MS) && pode('mudancas', 'tabela')) lerMudancas();
}

/* ---------- tela ---------- */
const seg = ms => { const s = Math.max(0, Math.round((Date.now() - ms) / 1000)); return s < 60 ? s + ' s' : Math.floor(s / 60) + ' min'; };
function pintarVivo() {
  const el = $('svVivo'); if (!el) return;
  const erro = estado.erro.formacao || estado.erro.tabela, A = estado.analise;
  const agora = horaBR(Date.now()).slice(11, 16), atraso = A ? V.atrasoMin(A.relatorio.ultima, agora) : null;
  const f = estado.erro.formacao ? `<span class="no">Sacas montadas: ${esc(estado.erro.formacao)}</span>` : estado.linhas ? `<span class="${atraso > 60 ? 'atraso' : 'ok'}">Sacas montadas: lidas há ${seg(estado.formacaoEm)} · relatório do JMS até ${A && A.relatorio.ultima ? A.relatorio.ultima : '—'}${A && A.depois.ultima ? ' · montagens com chip ao vivo até ' + A.depois.ultima : ''}${atraso > 60 ? ' (relatório ' + Math.floor(atraso / 60) + 'h' + String(atraso % 60).padStart(2, '0') + ' atrás, ou sem ensacamento desde então)' : ''}</span>` : '<span class="espera">Sacas montadas: lendo…</span>';
  const t = estado.erro.tabela ? `<span class="no">Sacas vermelhas: ${esc(estado.erro.tabela)}</span>` : estado.tabela ? `<span class="ok">Sacas vermelhas: conferidas há ${seg(estado.mudancasEm)} · última digitalização ${estado.ultimaDigital.slice(11, 19) || '—'}</span>` : '<span class="espera">Sacas vermelhas: lendo a tabela…</span>';
  el.innerHTML = (estado.pausado ? '<span class="espera">PAUSADO</span>' : '') + f + t;
  el.title = erro || '';
}
const SIT = x => (x.vermelha ? E.ESTADOS[x.estado] || String(x.estado) : x.rfid ? 'fora da tabela' : '');
const filtrados = A => { const q = estado.busca.trim().toUpperCase(); return A.itens.filter(x => (estado.filtro === 'todas' || (estado.filtro === 'alertas' ? V.TIPOS[x.tipo].alerta : x.tipo === estado.filtro)) && (!estado.destino || x.destino === estado.destino) && (!q || (x.saca + ' ' + x.rfid + ' ' + x.destino).toUpperCase().includes(q))); };
function listaSacas(A) {
  const L = filtrados(A), paginas = Math.max(1, Math.ceil(L.length / POR_PAGINA)); estado.pag = Math.min(Math.max(0, estado.pag), paginas - 1);
  const ini = estado.pag * POR_PAGINA, t = L.slice(ini, ini + POR_PAGINA), s = (p, txt, off) => `<button type="button" data-pg="${p}" ${off ? 'disabled' : ''}>${txt}</button>`;
  return `<table class="svt"><thead><tr><th>Hora</th><th>Situação</th><th>Destino</th><th>Base autorizada?</th><th>Número da saca</th><th>RFID</th><th>RFID no inventário</th><th>Itens</th><th>Fonte</th></tr></thead><tbody>${t.map(x => `<tr class="${x.tipo} ${estado.destaque.has(x.saca) ? 'nova' : ''}"><td><b>${x.hm}</b></td><td><span class="svtag ${x.tipo}">${V.TIPOS[x.tipo].curto}</span></td><td><b>${esc(x.destino) || '—'}</b></td><td>${x.autorizada ? 'Sim' : x.permitida ? 'Sim, para vermelha' : 'Não'}</td><td>${esc(x.saca)}</td><td>${x.rfid ? esc(x.rfid) : '<em>sem chip</em>'}</td><td>${esc(SIT(x)) || '—'}</td><td>${x.itens === null ? '—' : nf(x.itens)}</td><td>${x.fonte === 'inv' ? '<b class="svfonte">ao vivo</b>' : 'relatório'}</td></tr>`).join('') || `<tr><td colspan="9">${estado.filtro === 'alertas' ? 'Nenhum alerta até agora.' : 'Nenhuma saca com esse filtro.'}</td></tr>`}</tbody></table>
    <div class="svpag"><span>${L.length ? `${nf(ini + 1)} a ${nf(ini + t.length)} de ${nf(L.length)}` : '0 sacas'} · da mais nova para a mais antiga</span>${paginas > 1 ? `<div>${s(0, '« Início', estado.pag === 0)}${s(estado.pag - 1, '‹ Anterior', estado.pag === 0)}<b>Página ${nf(estado.pag + 1)} de ${nf(paginas)}</b>${s(estado.pag + 1, 'Próxima ›', estado.pag >= paginas - 1)}${s(paginas - 1, 'Fim »', estado.pag >= paginas - 1)}</div>` : ''}</div>`;
}
const bloco = (t, s, corpo, cls) => `<section class="svb ${cls || ''}"><header><h3>${t}</h3>${s ? `<small>${s}</small>` : ''}</header>${corpo}</section>`;
function desenhar() {
  const el = $('svCorpo'); if (!el) return;
  if (!estado.linhas) { el.innerHTML = `<div class="svvazio">${estado.erro.formacao ? esc(estado.erro.formacao) : 'Lendo as sacas montadas hoje: a tela aparece sozinha.'}<br>Somente leitura, nada é alterado.</div>`; return; }
  // dia inteiro: relatório + montagens com chip que o inventário já mostra (guardadas, porque o envio sobrescreve o registro)
  if (estado.montagensDia !== estado.dia) { estado.montagens = new Map(); estado.montagensDia = estado.dia; }
  const antesM = estado.montagens.size; estado.montagens = V.montagens(estado.montagens, estado.tabela, estado.dia);
  if (estado.montagens.size !== antesM) guardarMontagens();
  const todas = V.juntar(estado.linhas, estado.montagens);
  const A = estado.analise = V.analisar(todas, estado.tabela, AUTORIZADAS, PERMITIDAS);
  const semHora = V.enviadasSemMontagem(estado.tabela, estado.dia, new Set(todas.map(l => l.saca)));
  const novas = V.novas(estado.vistas, A.itens);
  if (!estado.vistas || novas.length) { estado.destaque = new Set(novas.map(x => x.saca)); novas.filter(x => V.TIPOS[x.tipo].alerta).slice(0, 3).forEach(aviso); }
  estado.vistas = new Set(A.itens.map(x => x.saca));
  const foco = document.activeElement && document.activeElement.id === 'svBusca' ? document.activeElement.selectionStart : null;
  const cx = document.querySelector('.content'), y = cx.scrollTop;
  const porE = estado.tabela ? E.porEstado(estado.tabela) : null;
  const dentro = A.pct !== null && A.pct >= V.META - 1e-12;
  const cartao = (cls, rot, v, sub, filtro) => `<button type="button" class="svk ${cls} ${filtro && estado.filtro === filtro && !estado.destino ? 'on' : ''}" ${filtro ? `data-filtro="${filtro}"` : 'disabled'}><span>${rot}</span><b>${v}</b><em>${sub}</em></button>`;
  const placar = `<div class="svplacar">
    <div class="svpct ${A.pct === null ? '' : dentro ? 'ok' : 'no'}"><span>UTILIZAÇÃO OFICIAL DE HOJE · parcial</span><b>${pct(A.relatorio.ok, A.autorizadas)}</b><em>${A.pct === null ? 'sem saca para base autorizada ainda' : dentro ? 'Dentro da meta de 95%' : 'Abaixo da meta de 95% · faltam ' + nf(A.faltamParaMeta) + ' sacas seguidas com chip'}</em><small>${nf(A.relatorio.ok)} com chip de ${nf(A.autorizadas)} sacas para base autorizada</small><small><b>vale até ${A.relatorio.ultima || '—'}</b>, onde o relatório do JMS chegou (a ráfia só aparece nele)</small></div>
    ${cartao('rafia', 'Ráfia em base autorizada', nf(A.rafia), 'até ' + (A.relatorio.ultima || '—') + ' (só o relatório mostra ráfia)', 'rafia')}
    ${cartao('desvio', 'Vermelha para base não autorizada', estado.tabela ? nf(A.desvio) : '…', 'RFID do inventário fora da lista', 'desvio')}
    ${cartao('ok', 'Certas', nf(A.ok), nf(A.relatorio.ok) + ' do relatório + ' + nf(A.depois.autorizada) + ' ao vivo', 'ok')}
    ${cartao('', 'Sacas montadas hoje', nf(A.total), `vermelhas liberadas: ${nf(A.liberada)} · outras: ${nf(A.outra)}`, 'todas')}
  </div>`;
  const estoque = porE ? `<div class="svest"><b>Sacas vermelhas agora</b>${[1, 5, 3, 11, 2, 9].map(e => `<span class="${e === 1 ? 'dest' : ''}"><i>${E.ESTADOS[e]}</i><strong>${nf((porE[e] || []).length)}</strong></span>`).join('')}<span><i>Tabela completa</i><strong>${nf(estado.tabela.size)}</strong></span><a href="estoque.html">ver no Estoque ›</a></div>` : '<div class="svest"><b>Sacas vermelhas agora</b><span><i>lendo a tabela…</i></span></div>';
  const mx = Math.max(1, ...A.horas.map(h => h.total));
  const horas = `<div class="svhoras">${A.horas.map(h => `<div title="${h.h}h: ${nf(h.total)} sacas\n${nf(h.ok)} certas · ${nf(h.rafia)} ráfia em autorizada · ${nf(h.desvio)} vermelha fora da lista · ${nf(h.liberada)} vermelha liberada · ${nf(h.outra)} outras"><b>${h.total ? nf(h.total) : ''}</b><i>${['outra', 'liberada', 'ok', 'desvio', 'rafia'].map(k => (h[k] ? `<u class="${k}" style="height:${(100 * h[k] / mx).toFixed(2)}%"></u>` : '')).join('')}</i><span>${h.h}h</span></div>`).join('')}</div><p class="svleg"><span><i class="rafia"></i>ráfia em autorizada</span><span><i class="desvio"></i>vermelha fora da lista</span><span><i class="ok"></i>certas</span><span><i class="liberada"></i>vermelhas liberadas</span><span><i class="outra"></i>outras</span></p>`;
  const D = A.destinos.filter(d => d.autorizada || d.vermelhas), comAlerta = D.filter(d => d.rafia || d.desvio);
  const destinos = `<table class="svt"><thead><tr><th>Destino</th><th>Base autorizada?</th><th>Sacas</th><th>Certas</th><th>Ráfia</th><th>Vermelha fora da lista</th><th>Última</th></tr></thead><tbody>${comAlerta.slice(0, 15).map(d => `<tr class="${estado.destino === d.destino ? 'sel' : ''}"><td><button type="button" data-destino="${esc(d.destino)}">${esc(d.destino)}</button></td><td>${d.autorizada ? 'Sim' : d.permitida ? 'Sim, para vermelha' : 'Não'}</td><td>${nf(d.total)}</td><td>${nf(d.ok)}</td><td class="${d.rafia ? 'v' : ''}">${nf(d.rafia)}</td><td class="${d.desvio ? 'v' : ''}">${nf(d.desvio)}</td><td>${d.ultima}</td></tr>`).join('') || '<tr><td colspan="7">Nenhum destino com alerta até agora.</td></tr>'}</tbody></table>${comAlerta.length > 15 ? `<p class="svrod">Mostrando os 15 com mais alertas de ${nf(comAlerta.length)}; os demais aparecem pela busca na lista.</p>` : ''}`;
  const chips = [['alertas', 'Alertas', A.rafia + A.desvio], ['rafia', 'Ráfia', A.rafia], ['desvio', 'Vermelha fora da lista', A.desvio], ['ok', 'Certas', A.ok], ['liberada', 'Vermelhas liberadas', A.liberada], ['todas', 'Todas', A.total]].map(c => `<button type="button" class="${estado.filtro === c[0] ? 'on' : ''}" data-filtro="${c[0]}">${c[1]} <b>${nf(c[2])}</b></button>`).join('');
  const lista = bloco('Sacas montadas hoje, uma a uma', 'as novas ficam destacadas', `<div class="svferr"><div class="svseg">${chips}</div><input id="svBusca" type="search" placeholder="Buscar saca, RFID ou destino" value="${esc(estado.busca)}" aria-label="Buscar saca, RFID ou destino">${estado.destino ? `<button type="button" class="svetq" data-destino="">${esc(estado.destino)} ×</button>` : ''}<button type="button" class="svcsv" data-csv="1">Baixar esta lista (CSV)</button></div><div id="svLista">${listaSacas(A)}</div>`, 'lista');
  const aviso1 = (estado.incompleto ? `<div class="svaviso">O relatório mudou durante a leitura: faltaram ${nf(estado.incompleto)} sacas neste ciclo.</div>` : '') + (A.semTabela ? '<div class="svaviso">A tabela de sacas vermelhas ainda não foi lida: os envios de vermelha para fora da lista aparecem assim que ela chegar.</div>' : '');
  const aoVivo = `<div class="svdia"><b>Dia inteiro</b><span><i>Relatório (chip e ráfia)</i><strong>${nf(A.relatorio.total)}</strong> sacas até <strong>${A.relatorio.ultima || '—'}</strong></span><span class="vivo"><i>Depois disso, ao vivo pelo inventário (só com chip)</i><strong>${nf(A.depois.total)}</strong> montagens até <strong>${A.depois.ultima || '—'}</strong> · ${nf(A.depois.autorizada)} para base autorizada · ${nf(A.depois.liberada)} vermelhas liberadas · <strong class="${A.depois.desvio ? 'v' : ''}">${nf(A.depois.desvio)}</strong> vermelhas fora da lista</span>${semHora ? `<span title="Sacas com chip enviadas hoje cuja montagem o painel não chegou a ver: o envio substitui o registro da montagem no inventário"><i>Já enviadas, sem hora de montagem</i><strong>${nf(semHora)}</strong> (podem ser de hoje ou de antes; fora das contas)</span>` : ''}</div>`;
  el.innerHTML = aviso1 + placar + aoVivo + estoque + `<div class="svgrade">${bloco('Hora a hora de hoje', 'dia inteiro · depois das ' + (A.relatorio.ultima || '—') + ' aparecem só as sacas com chip', horas)}${bloco('Destinos com alerta', 'clique para filtrar a lista', destinos)}</div>` + lista +
    `<p class="svrod"><b>Utilização:</b> a mesma regra do módulo Utilização de Sacas (planilha "SCs e Dcs Autorizados", nome exato; % = sacas com chip ÷ sacas para essas bases). <b>Alerta de vermelha fora da lista:</b> além da planilha, aceita os nomes do JMS já confirmados como a mesma unidade: ${Object.entries(E.PARECIDOS).map(([a, b]) => esc(a) + ' = ' + esc(b)).join(', ')}. Essas sacas aparecem como "vermelha liberada" e não entram na conta da utilização. Vermelha = RFID presente na tela "Detalhes do inventário" deste armazém; saca com chip fora dela não é contada como vermelha. % = sacas com chip ÷ sacas para base autorizada. As sacas montadas vêm do relatório do JMS, que pode atrasar horas: o topo mostra até onde ele chegou.</p>`;
  cx.scrollTop = y;
  if (foco !== null && $('svBusca')) { $('svBusca').focus({ preventScroll: true }); $('svBusca').setSelectionRange(foco, foco); }
}
function guardarMontagens() { try { chrome.storage.local.set({ sacasVivoMontagens: { dia: estado.montagensDia, itens: Array.from(estado.montagens) } }); } catch (_) {} }
function aviso(x) {
  const t = $('svToasts'), el = document.createElement('div'); el.className = 'svtoast';
  el.innerHTML = `<b>${V.TIPOS[x.tipo].curto}</b><span>${x.hm} · ${esc(x.destino)} · ${esc(x.saca)}</span><button type="button" aria-label="Fechar aviso">×</button>`;
  el.querySelector('button').onclick = () => el.remove(); t.prepend(el); while (t.children.length > 3) t.lastChild.remove(); setTimeout(() => el.remove(), 15000);
}
function baixarCsv() {
  const L = filtrados(estado.analise);
  const limpa = s => '"' + String(s).replace(/"/g, '""').replace(/^[=+\-@]/, "'$&") + '"';
  const txt = '﻿' + [['Hora', 'Situação', 'Destino', 'Base autorizada', 'Número da saca', 'RFID', 'RFID no inventário', 'Itens', 'Fonte']].concat(L.map(x => [x.hm, V.TIPOS[x.tipo].curto, x.destino, x.autorizada ? 'Sim' : x.permitida ? 'Sim, para vermelha' : 'Não', x.saca, x.rfid, SIT(x), x.itens === null ? '' : x.itens, x.fonte === 'inv' ? 'inventário (ao vivo)' : 'relatório'])).map(l => l.map(limpa).join(';')).join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'text/csv;charset=utf-8' })); a.download = `sacas_ao_vivo_${estado.dia}.csv`; a.click();
  status('Lista exportada: ' + nf(L.length) + ' sacas.');
}
$('svCorpo').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || !estado.analise) return;
  if (b.dataset.filtro) { estado.filtro = b.dataset.filtro; estado.destino = ''; estado.pag = 0; desenhar(); }
  else if (b.dataset.destino !== undefined) { estado.destino = estado.destino === b.dataset.destino ? '' : b.dataset.destino; if (estado.destino) estado.filtro = 'todas'; estado.pag = 0; desenhar(); const l = document.querySelector('.svb.lista'); if (l && estado.destino) l.scrollIntoView({ block: 'start' }); }
  else if (b.dataset.pg !== undefined) { estado.pag = Number(b.dataset.pg); $('svLista').innerHTML = listaSacas(estado.analise); }
  else if (b.dataset.csv) baixarCsv();
});
$('svCorpo').addEventListener('input', e => { if (e.target.id !== 'svBusca') return; estado.busca = e.target.value; estado.pag = 0; if (estado.busca && estado.filtro === 'alertas') { estado.filtro = 'todas'; desenhar(); } else $('svLista').innerHTML = listaSacas(estado.analise); });
$('svPausa').onclick = () => { estado.pausado = !estado.pausado; $('svPausa').textContent = estado.pausado ? 'Continuar' : 'Pausar'; pintarVivo(); if (!estado.pausado) batida(false); };
document.addEventListener('visibilitychange', () => { if (!document.hidden) batida(false); });
status('Atualização automática a cada 10 s (somente leitura). Com o módulo fechado, as montagens continuam sendo guardadas a cada 30 s enquanto o Chrome estiver aberto.');
try { chrome.storage.onChanged.addListener((mud, area) => { if (area !== 'local' || !mud.sacasVivoMontagens) return; const m = mud.sacasVivoMontagens.newValue; if (!m || m.dia !== hoje()) return; if (estado.montagensDia !== m.dia) { estado.montagens = new Map(); estado.montagensDia = m.dia; } const antes = estado.montagens.size; estado.montagens = V.unir(estado.montagens, m.itens); if (estado.montagens.size !== antes) desenhar(); }); } catch (_) {}
try { chrome.storage.local.get(['sacasVivoMontagens']).then(g => { const m = g && g.sacasVivoMontagens; if (m && m.dia === hoje()) { estado.montagens = V.unir(estado.montagens, m.itens); estado.montagensDia = m.dia; desenhar(); } }); } catch (_) {}
try { chrome.storage.local.get(['sacasListaAutorizados']).then(g => { usarLista(g && g.sacasListaAutorizados); desenhar(); }); chrome.storage.onChanged.addListener((m, a) => { if (a === 'local' && m.sacasListaAutorizados) { usarLista(m.sacasListaAutorizados.newValue); estado.formacaoEm = 0; estado.inteiroEm = 0; desenhar(); } }); } catch (_) {}
desenhar(); pintarVivo(); batida(true);
setInterval(() => batida(false), 1000); setInterval(pintarVivo, 1000);
