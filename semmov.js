'use strict';
/* Módulo "SemMov": Monitoramento de movimentação (todos os pedidos) + Report Consolidado (NF, valor, cliente...) cruzados
   pelo número do pedido, numa planilha com BASE, NF, SEMMOV (fórmulas XLOOKUP) e Dashboard. Gerador: semmovbuild.js. */
const $ = id => document.getElementById(id);
const C = Core;
const PATH_MON = '/businessindicator/bigdataReport/detail/trajectory_monitor_detail';
const PATH_REP = '/businessindicator/bigdataReport/detail/consolidated_statements';
const URL_MONITOR = 'https://jmsbr.jtjms-br.com/app/businessIndicatorIndex/TrackRealTimeMonitoringNew?title=Monitoramento%20de%20movimenta%C3%A7%C3%A3o%20em%20tempo%20real%20%28novo%29&moduleCode=&fineUrl=';
const URL_REPORT = 'https://jmsbr.jtjms-br.com/app/businessIndicatorIndex/MergeBill?title=Report%20Consolidado&moduleCode=&fineUrl=';
const CHUNK = 5000; // limite de pedidos por consulta no Report
let ctrl = null, token = '', dados = null, ord = { col: null, dir: 1 }, ultimoMon = null;
// ---------- util UI ----------
const log = m => { const p = $('log'); p.textContent += `[${new Date().toLocaleTimeString('pt-BR')}] ${m}\n`; p.scrollTop = p.scrollHeight; };
const status = (m, erro) => { $('status').textContent = m; $('status').style.color = erro ? '#b00020' : ''; };
const progresso = (p, m) => { $('barra').style.width = Math.round(p * 100) + '%'; if (m) status(m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---------- token (mesmo armazenamento da sessão que o background já preenche) ----------
async function lerToken() {
  const { token: t, quando } = await chrome.storage.session.get(['token', 'quando']);
  token = C.limparToken(t || '');
  $('tkBox').textContent = token ? token.slice(0, 18) + '…' + token.slice(-6) : 'sem token';
  const min = quando ? Math.round((Date.now() - quando) / 60000) : 0;
  $('tkEstado').textContent = token ? (min < 1 ? '● capturado agora há pouco' : `● capturado há ${min} min`) : '';
  $('tkEstado').style.color = token ? '#2e9d5b' : '';
}
chrome.storage.onChanged.addListener((c, area) => { if (area === 'session' && c.token) lerToken(); });
$('tkAtualizar').onclick = lerToken;
$('tkAbrir').onclick = () => chrome.tabs.create({ url: URL_MONITOR });

// ---------- chamadas ao JMS (se houver aba do JMS aberta, a consulta sai por ela: mesma origem e cookies do site) ----------
async function fetchJms(url, init) {
  let tabs = [];
  try { tabs = await chrome.tabs.query({ url: 'https://jmsbr.jtjms-br.com/*' }); } catch (_) {}
  if (!tabs.length) return fetch(url, init);
  if (init.signal && init.signal.aborted) throw new C.Cancelado('Cancelado');
  const { signal, ...ini } = init;
  const [res] = await chrome.scripting.executeScript({ target: { tabId: tabs[0].id }, args: [url, ini], func: async (u, i) => {
    try { const r = await fetch(u, i); return { status: r.status, ok: r.ok, texto: await r.text() }; } catch (e) { return { erro: String(e) }; } } });
  const r = res && res.result;
  if (!r) throw new TypeError('sem resposta da aba do JMS');
  if (r.erro) throw new TypeError(r.erro);
  return { status: r.status, ok: r.ok, text: async () => r.texto, json: async () => JSON.parse(r.texto) };
}
async function aprendidos() {
  const { aprendidos: a = {} } = await chrome.storage.session.get('aprendidos');
  return { expedicao: a[PATH_MON], report: a[PATH_REP] };
}


async function garantirCabecalhos() {
  const falta = async () => { const a = await aprendidos(); return !a.expedicao || !a.report; };
  if (!(await falta())) return;
  log('Cabeçalhos do site ainda não vistos: acionando as telas do JMS...');
  const abertas = [];
  const acionar = async (url, rx, detalhes) => {
    let tabs = await chrome.tabs.query({ url: 'https://jmsbr.jtjms-br.com/*' });
    let tab = tabs.find(t => rx.test(t.url || '')), abriu = false;
    if (!tab) {
      tab = await chrome.tabs.create({ url, active: false }); abriu = true;
      for (let i = 0; i < 60; i++) { const t = await chrome.tabs.get(tab.id); if (t.status === 'complete') break; await sleep(500); }
      await sleep(6000);
    }
    if (abriu) abertas.push(tab.id);
    const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, args: [detalhes], func: async (det) => {
      const vis = el => !!(el && el.offsetParent !== null && el.getClientRects().length);
      const sl = ms => new Promise(r => setTimeout(r, ms));
      if (det) { for (const el of document.querySelectorAll('div, span, a, li')) if ((el.textContent || '').trim() === 'Detalhes' && vis(el)) { el.click(); break; } await sl(800); }
      for (const b of document.querySelectorAll('button')) if (/^Consult/.test((b.textContent || '').trim()) && vis(b)) { b.click(); return true; }
      return false;
    } }).catch(() => [{ result: false }]);
    return !!(res && res.result);
  };
  try {
    if (!(await aprendidos()).expedicao) await acionar(URL_MONITOR, /TrackRealTimeMonitoringNew/i, true);
    if (!(await aprendidos()).report) await acionar(URL_REPORT, /MergeBill/i, false);
    for (let i = 0; i < 40; i++) { await sleep(500); if (!(await falta())) break; }
  } finally { for (const id of abertas) { try { await chrome.tabs.remove(id); } catch (_) {} } }
  if (!(await falta())) log('Cabeçalhos do site capturados.');
  else log('Não consegui capturar todos os cabeçalhos; vou tentar com os padrões. Se falhar, abra o Monitoramento (aba Detalhes) e o Report Consolidado no JMS e clique em Consultar em cada um.');
}

// Consulta o Monitoramento (e, se pedido, o Report Consolidado). Guarda o Monitoramento para o envio ao Feishu.
async function coletar(op, comReport) {
    progresso(comReport ? 0.08 : 0.2, 'Buscando o Monitoramento de movimentação...');
    const regs = await new C.ExpedicaoApi(token, op).lote(null);
    const vistos = new Set(), mon = [];
    regs.forEach(r => { const k = String(r.billcode).trim(); if (!vistos.has(k)) { vistos.add(k); mon.push(r); } });
    log(`Monitoramento: ${mon.length.toLocaleString('pt-BR')} pedidos únicos.`);
    if (!mon.length) throw new Error('O Monitoramento não retornou pedidos.');
  ultimoMon = { mon, quando: new Date() };
  if (!comReport) return { mon, report: [] };
    const ids = mon.map(r => String(r.billcode).trim()), report = [], n = Math.ceil(ids.length / CHUNK);
    for (let i = 0; i < n; i++) {
      progresso(0.4 + 0.45 * i / n, `Buscando o Report Consolidado (lote ${i + 1}/${n})...`);
      report.push(...await new C.ReportApi(token, op).lote(ids.slice(i * CHUNK, (i + 1) * CHUNK)));
    }
    log(`Report: ${report.length.toLocaleString('pt-BR')} pedidos retornados.`);
  return { mon, report };
}

$('smGerar').onclick = async () => {
  await lerToken();
  if (!token) return alert('Sem token. Abra o JMS (e navegue em alguma tela) e clique em Atualizar.');
  ctrl = new AbortController(); $('smGerar').disabled = true; $('smCancelar').disabled = false; $('log').textContent = '';
  try {
    progresso(0.03, 'Conferindo a sessão do JMS...');
    await garantirCabecalhos();
    const op = { aprendidos: await aprendidos(), signal: ctrl.signal, fetch: fetchJms, log };
    const { mon, report } = await coletar(op, true);
    progresso(0.88, 'Montando a planilha...'); await sleep(50);
    const res = await SemMovBuild.buildWorkbook({ monitor: mon, reportRecords: report, mapping: window.SEMMOV_MAPPING, now: new Date() });
    log(`Planilha: ${res.rows.toLocaleString('pt-BR')} pedidos, ${res.withReport.toLocaleString('pt-BR')} cruzados com o Report.`);
    if (res.withReport < res.rows) log(`Atenção: ${(res.rows - res.withReport).toLocaleString('pt-BR')} pedidos do Monitoramento não vieram no Report.`);
    const d = new Date(), p = x => String(x).padStart(2, '0');
    const nome = `SemMov_${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}.xlsx`;
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([res.bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    a.download = nome; a.click();
    $('kpis').innerHTML = [['Pedidos sem movimentação', res.rows], ['Cruzados com o Report', res.withReport]].map(([t, v]) => `<div class="kpi"><b>${v.toLocaleString('pt-BR')}</b><span>${t}</span></div>`).join('');
    progresso(1, 'Planilha ' + nome + ' gerada.');
  } catch (e) {
    if (e instanceof C.Cancelado) status('Cancelado pelo usuário.');
    else if (e instanceof C.TokenInvalido) { status('Token inválido ou expirado.', true); alert('O JMS recusou o token.\nMotivo: ' + e.message + '\n\nRecarregue (F5) a aba do JMS, clique em Atualizar aqui e tente de novo.'); }
    else { status('Erro no processamento.', true); log('ERRO: ' + e.message); alert(e.message); }
  } finally { $('smGerar').disabled = false; $('smCancelar').disabled = true; ctrl = null; }
};
$('smGerar').onclick = () => $('vsAuto').onclick();
$('smCancelar').onclick = () => { if (ctrl) { ctrl.abort(); status('Cancelando...'); } };

// ---------- Report no Feishu (dia analisado + webhook informado na tela) ----------
const FS_KEY = 'semmovFeishu';
const fsMsg = (m, erro) => { $('fsMsg').textContent = m; $('fsMsg').style.color = erro ? '#b00020' : ''; };
const hojeStr = () => SemMovFeishu.ymd(new Date());
async function fsCarregar() {
  const { [FS_KEY]: c = {} } = await chrome.storage.local.get(FS_KEY);
  $('fsUrl').value = c.url || ''; $('fsSecret').value = c.secret || ''; $('fsKw').value = c.kw || '';
  if (c.titulo) $('fsTit').value = c.titulo;
  $('fsGraf').checked = c.graf !== false; $('fsDet').checked = c.det !== false;
  $('fsDia').value = hojeStr(); $('fsDia').max = hojeStr();
}
async function fsSalvar() {
  await chrome.storage.local.set({ [FS_KEY]: { url: $('fsUrl').value.trim(), secret: $('fsSecret').value.trim(), kw: $('fsKw').value.trim(), titulo: $('fsTit').value.trim(), graf: $('fsGraf').checked, det: $('fsDet').checked } });
}
const fsCfg = () => ({ url: $('fsUrl').value.trim(), secret: $('fsSecret').value.trim(), kw: $('fsKw').value.trim() });
['fsUrl', 'fsSecret', 'fsKw', 'fsTit', 'fsGraf', 'fsDet'].forEach(id => $(id).addEventListener('change', fsSalvar));
$('fsTeste').onclick = async () => {
  const c = fsCfg();
  try {
    fsMsg('Enviando teste...');
    await fsSalvar();
    await SemMovFeishu.postar(c, { msg_type: 'text', content: { text: 'Teste do bot – SemMov Painel CGE' + (c.kw ? ' [' + c.kw + ']' : '') } });
    fsMsg('Teste enviado. Confira o grupo no Feishu.');
  } catch (e) { fsMsg(e.message, true); }
};
$('fsEnviar').onclick = async () => {
  const c = fsCfg();
  if (!SemMovFeishu.URL_OK.test(c.url)) return fsMsg('Informe o link do webhook (https://open.feishu.cn/open-apis/bot/v2/hook/…).', true);
  let dia = $('fsDia').value || hojeStr();
  if (dia > hojeStr()) { dia = hojeStr(); $('fsDia').value = dia; }
  $('fsEnviar').disabled = true; $('fsTeste').disabled = true;
  try {
    await fsSalvar();
    let base = ultimoMon;
    if (!base || $('fsNovo').checked) {
      await lerToken();
      if (!token) throw new Error('Sem token. Abra o JMS (e navegue em alguma tela) e clique em Atualizar.');
      ctrl = new AbortController(); $('smCancelar').disabled = false; $('log').textContent = '';
      progresso(0.03, 'Conferindo a sessão do JMS...');
      await garantirCabecalhos();
      const op = { aprendidos: await aprendidos(), signal: ctrl.signal, fetch: fetchJms, log };
      await coletar(op, false);
      base = ultimoMon; progresso(0.85, 'Montando o report...');
    } else log(`Usando o Monitoramento consultado às ${base.quando.toLocaleTimeString('pt-BR')} (marque "Consultar o JMS de novo" para atualizar).`);
    const d = SemMovFeishu.agregar(base.mon.map(m => ({ m })), { dia, now: base.quando, titulo: $('fsTit').value.trim() || 'Sem movimentação' });
    const o = { graf: $('fsGraf').checked, det: $('fsDet').checked, keyword: c.kw };
    const { payload, bytes, opts } = SemMovFeishu.payloadCartao(d, o);
    if ((o.graf && !opts.graf) || (o.det && !opts.det)) log('Cartão grande demais para o Feishu: enviado sem ' + (!opts.det ? 'gráficos e blocos recolhíveis' : 'gráficos') + '.');
    log(`Report de ${d.diaBr}: ${d.total.toLocaleString('pt-BR')} pedidos (${d.d1.toLocaleString('pt-BR')} com 1 dia, ${d.d2.toLocaleString('pt-BR')} com 2+ dias); cartão de ${(bytes / 1024).toFixed(1)} KB.`);
    await SemMovFeishu.postar(c, payload);
    $('kpis').innerHTML = [['Pedidos no report', d.total], ['1 dia', d.d1], ['2 dias ou mais', d.d2]].map(([t, v]) => `<div class="kpi"><b>${v.toLocaleString('pt-BR')}</b><span>${t}</span></div>`).join('');
    progresso(1, 'Report enviado ao Feishu.'); fsMsg(`Report de ${d.diaBr} enviado às ${new Date().toLocaleTimeString('pt-BR')}.`);
  } catch (e) {
    if (e instanceof C.Cancelado) { status('Cancelado pelo usuário.'); fsMsg('Cancelado.'); }
    else if (e instanceof C.TokenInvalido) { status('Token inválido ou expirado.', true); fsMsg('O JMS recusou o token. Recarregue a aba do JMS e clique em Atualizar.', true); }
    else { fsMsg(e.message || String(e), true); log('ERRO: ' + (e.message || e)); }
  } finally { $('fsEnviar').disabled = false; $('fsTeste').disabled = false; $('smCancelar').disabled = true; ctrl = null; }
};
fsCarregar();
lerToken();

// ---------- Visão: recebemos × mandamos (Monitoramento + verificação pacote a pacote, em lotes) ----------
const V = SemMovVisao, CC = SemMovConclui, PN = SemMovPainel;

// cruza o histórico de bipes de muitos pacotes (leitura em paralelo) e conclui de quem é a bola de cada um
async function cruzarPacotes(ids, op, cfg, p0, p1) {
  const base = visao.base, agora = new Date();
  const aviso = new Set(visao.mon.filter(m => V.marca(m, base)).map(m => String(m.billcode).trim().toUpperCase()));
  const r = await CC.lerEmMassa(ids, async (grupo, avisar) => {
    const api = new C.ScanApi(token, { ...op, pausa: 0, esperas: [2, 5, 10, 20], log: m => { if (/nova tentativa|tentando|falh|HTTP/i.test(String(m))) avisar(String(m).slice(0, 80)); } });
    const regs = await api.lote(grupo); return { regs, total: api.total };
  }, { tam: 100, paralelo: 6, signal: ctrl.signal, log, progresso: (p, m) => progresso(p0 + p * (p1 - p0), m), lote: (grupo, regs) => {
    const por = new Map(); (regs || []).forEach(h => { const k = String(h.billNo == null ? '' : h.billNo).replace(/\.0$/, '').trim(); if (!por.has(k)) por.set(k, []); por.get(k).push(h); });
    grupo.forEach(id => {
      if (!regs) { const c = CC.concluir([], base, agora); Object.assign(c, { caso: 'ERRO', titulo: CC.CASOS.ERRO.titulo, conclusao: CC.CASOS.ERRO.significa, fazer: CC.CASOS.ERRO.fazer, cruz: ['A consulta deste pacote falhou.'] }); visao.verif.set(id, { situacao: 'Erro na consulta', grupo: 'outros', bipesCge: 0, bipesTotal: 0, parou: '', faltou: '', etapas: {}, c }); return; }
      const h = por.get(id) || [], v = V.verificarPacote(h, base, agora); v.c = CC.concluir(h, base, agora, { avisoJms: aviso.has(id) }); visao.verif.set(id, v);
    });
  } });
  return r;
}
const concluidos = () => [...visao.verif].filter(([, v]) => v.c).map(([id, v]) => ({ id, c: v.c }));
/** cruzamento entre pacotes (sacas) e conferência dos caminhões na descarga do CGE */
async function cruzarCaminhoes(op, cfg, avisos) {
  const lista = concluidos();
  // refaz do zero: tira os cruzamentos 5 e 6 de uma rodada anterior
  lista.forEach(x => { x.c.cruz = x.c.cruz.filter(t => !/^[56]\)/.test(t)); });
  const sacas = CC.cruzarSacas(lista), viagens = CC.viagensAConferir(lista, 3, 40);
  visao.info = { quando: 'consulta de ' + visao.quando.toLocaleString('pt-BR'), sacas, viagens: [], aviso: avisos.join(' ') };
  const cge = String(cfg.cge || C.CFG.CGE_COD);
  for (let i = 0; i < viagens.length; i++) {
    if (ctrl.signal.aborted) break;
    const v = viagens[i];
    progresso(0.9 + 0.025 * i / viagens.length, `Conferindo na descarga os caminhões: ${i + 1} de ${viagens.length}...`);
    try {
      let d = await new C.SaidaBipesApi(token, cge, { ...op, pausa: 0, esperas: [3, 8], tipo: 'descarga' }).todos(v.viagem);
      const s = await new C.SaidaBipesApi(token, cge, { ...op, pausa: 0, esperas: [3, 8], tipo: 'descarga', sec: true }).todos(v.viagem).catch(() => ({ regs: [] }));
      if (s.regs.length > d.regs.length) d = s;
      if (d.cortado) throw new Error('lista de descarga incompleta');
      CC.aplicarDescarga(v, d.regs);
    } catch (e) { if (e instanceof C.TokenInvalido) throw e; if (e instanceof C.Cancelado) break; v.erro = e.message; }
    visao.info.viagens.push(v);
  }
}
function desenharConclusao() {
  const el = $('conclusao'), lista = visao && visao.verif ? concluidos() : [];
  if (!lista.length) { el.innerHTML = ''; el.onclick = null; return; }
  PN.montar(el, lista, visao.info || {});
}
let visao = null; // { mon, base, quando, verif: Map(billcode -> resultado), escopo }
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const fN = n => Number(n || 0).toLocaleString('pt-BR');
const TCOR = { T1: '#2563eb', T2: '#e8930c', T3: '#7c4dff' };
async function baseCge() { let cfg = {}; try { cfg = (await chrome.storage.local.get('cfg')).cfg || {};; if (cfg.base && /[\/:@]|\d+\.\d+\.\d+/.test(cfg.base)) delete cfg.base; /* o sorter guarda o endereço dele na mesma chave 'cfg' */ } catch (_) {} return { base: cfg.base || C.CFG.BASE, cfg }; }

function desenharVisao() {
  const el = $('visao'); if (!visao) { el.innerHTML = ''; $('conclusao').innerHTML = ''; return; }
  const a = V.agregar(visao.mon, visao.base, visao.quando), tot = a.total || 1;
  let h = `<div class="vsg">` + V.GRUPOS.map(g => {
    const x = a.grupos[g.id], t = x.turno;
    return `<div class="vsc" style="--c:${g.cor}"><b>${fN(x.n)}</b><span>${esc(g.nome)}</span><small>${(x.n / tot * 100).toFixed(1).replace('.', ',')}% do Monitoramento · mais antigo: ${x.maisAntigo ? x.maisAntigo + ' dias' : '—'}</small>
      <div class="tt"><i style="background:${TCOR.T1}">T1 ${fN(t.T1)}</i><i style="background:${TCOR.T2}">T2 ${fN(t.T2)}</i><i style="background:${TCOR.T3}">T3 ${fN(t.T3)}</i></div></div>`;
  }).join('') + `</div>`;
  const tabela = (tit, cab, linhas) => `<div class="vsh">${tit}</div><table class="vst"><thead><tr>${cab.map((c, i) => `<th${i ? ' class="n"' : ''}>${c}</th>`).join('')}</tr></thead><tbody>${linhas.map(l => `<tr>${l.map((c, i) => `<td${i ? ' class="n"' : ''}>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  const cz = V.categorizar(visao.mon, visao.verif, visao.base);
  if (cz.total) {
    const prov = cz.provisorio ? ` · ${fN(cz.provisorio)} ainda sem verificação pacote a pacote (provisório)` : '';
    h += tabela(`EXPEDIDO, MAS NÃO CHEGOU · quem MANDOU × quem MARCOU · ${fN(cz.total)} pacotes${prov}`, ['Categoria', 'Pacotes', 'T1', 'T2', 'T3'], V.CATEGORIAS.map(c => { const o = cz.cats[c.id]; return [`<b style="color:${c.cor}">${esc(c.nome)}</b>`, fN(o.n), fN(o.T1), fN(o.T2), fN(o.T3)]; }));
  }
  const mk = Object.entries(a.marcas).sort((p, q) => q[1].n - p[1].n), nMk = mk.reduce((s, [, o]) => s + o.n, 0);
  if (nMk) h += tabela(`EXPEDIDO, MAS NÃO CHEGOU · ${fN(nMk)} pacotes com a marca do JMS · quem marcou`, ['Quem marcou / situação', 'Pacotes', 'T1', 'T2', 'T3'], mk.map(([k, o]) => [esc(k), fN(o.n), fN(o.T1), fN(o.T2), fN(o.T3)]));
  const r = a.grupos.recebido, c = a.grupos.caminho;
  if (r.n) {
    const sub = Object.entries(r.sub).sort((p, q) => q[1] - p[1]);
    h += tabela('RECEBEMOS E NÃO MOVIMENTAMOS · o que está parado no CGE', ['Último bipe no CGE', 'Pacotes', '% do grupo'], sub.map(([k, n]) => [esc(k), fN(n), (n / r.n * 100).toFixed(1).replace('.', ',') + '%']));
    h += tabela('Por turno do último bipe e tempo parado', ['Faixa de aging', 'Pacotes', '% do grupo'], V.FAIXAS.filter(f => r.faixa[f]).map(f => [f, fN(r.faixa[f]), (r.faixa[f] / r.n * 100).toFixed(1).replace('.', ',') + '%']).concat([['T1 / T2 / T3', `${fN(r.turno.T1)} / ${fN(r.turno.T2)} / ${fN(r.turno.T3)}`, '']]));
  }
  if (c.n) h += tabela('A CAMINHO DE NÓS · bases que expediram e ainda não recebemos', ['Base de origem', 'Pacotes', '% do grupo'], V.topo(c.bases, 8).map(([k, n]) => [esc(k), fN(n), (n / c.n * 100).toFixed(1).replace('.', ',') + '%']));
  const nc = a.grupos.nchegou; if (nc.n) h += tabela('MARCADOS PELO JMS · expedido, mas não chegou (base que registrou)', ['Base', 'Pacotes', '% do grupo'], V.topo(nc.bases, 8).map(([k, n]) => [esc(k), fN(n), (n / nc.n * 100).toFixed(1).replace('.', ',') + '%']));
  const ng = a.grupos.nosso; if (ng.n) h += tabela('EXPEDIDOS POR NÓS · sem movimento (Monitoramento)', ['Próxima parada / base', 'Pacotes', ''], V.topo(ng.bases, 8).map(([k, n]) => [esc(k), fN(n), '']));
  else h += `<p class="hint">Obs.: o Monitoramento só lista pacotes sob responsabilidade do CGE; o que já saiu daqui costuma sair da lista. Para ver o que expedimos e o destino não moveu, cole as remessas (Radar / ENC) em "Lista de remessas" e use Verificar pacote a pacote. Ou verifique o grupo "Marcados pelo JMS: expedido, mas não chegou", que mostra se fomos nós que expedimos e onde parou.</p>`;
  if (visao.verif && visao.verif.size) {
    const vs = [...visao.verif.entries()].map(([id, x]) => ({ id, ...x })), porSent = {}, porSit = {}, porQuem = {}, porT = { T1: 0, T2: 0, T3: 0 };
    vs.forEach(x => { if (x.sentido) porSent[x.sentido] = (porSent[x.sentido] || 0) + 1; porSit[x.situacao] = (porSit[x.situacao] || 0) + 1; if (/NÃO movimentado/.test(x.situacao) && x.quem) porQuem[x.quem + ' · ' + x.turno] = (porQuem[x.quem + ' · ' + x.turno] || 0) + 1; if (x.turno) porT[x.turno]++; });
    h += `<div class="vsh">VERIFICAÇÃO PACOTE A PACOTE · ${fN(vs.length)} pacotes (${esc(visao.escopo || '')})</div>`;
    if (Object.keys(porSent).length) h += tabela('SENTIDO · quem enviou (pelo histórico de bipes)', ['Sentido', 'Pacotes', '%'], Object.entries(porSent).sort((p, q) => q[1] - p[1]).map(([k, n]) => [esc(k), fN(n), (n / vs.length * 100).toFixed(1).replace('.', ',') + '%']));
    h += tabela('Resultado', ['Situação', 'Pacotes', '%'], Object.entries(porSit).sort((p, q) => q[1] - p[1]).map(([k, n]) => [esc(k), fN(n), (n / vs.length * 100).toFixed(1).replace('.', ',') + '%']));
    const porP = {}; vs.forEach(x => { if (!x.parou) return; const k = x.parou + '|' + (x.faltou || ''); const o = porP[k] = porP[k] || { n: 0, T1: 0, T2: 0, T3: 0, quem: {} }; o.n++; if (x.turno) o[x.turno]++; if (x.etapas && Object.values(x.etapas).length) { const ultE = x.quando ? x.quem : ''; if (ultE) o.quem[ultE] = (o.quem[ultE] || 0) + 1; } });
    h += tabela('ONDE O PROCESSO PAROU · última etapa feita × o que faltou', ['Parou em → faltou', 'Pacotes', 'T1', 'T2', 'T3', 'Quem mais aparece'], Object.entries(porP).sort((p, q) => q[1].n - p[1].n).map(([k, o]) => { const [pa, fa] = k.split('|'); const tq2 = V.topo(o.quem, 1)[0]; return [`<b>${esc(pa)}</b>${fa ? ' → faltou: ' + esc(fa) : ''}`, fN(o.n), fN(o.T1), fN(o.T2), fN(o.T3), tq2 ? esc(tq2[0]) + ' (' + tq2[1] + ')' : '']; }));
    const tq = V.topo(porQuem, 8); if (tq.length) h += tabela('Quem movimentou por último no CGE (quando não movimentamos mais) · por turno', ['Quem · turno', 'Pacotes', ''], tq.map(([k, n]) => [esc(k), fN(n), '']));
    h += tabela('Turno da última movimentação verificada', ['Turno', 'Pacotes', ''], ['T1', 'T2', 'T3'].map(t => [`<b style="color:${TCOR[t]}">${t}</b>`, fN(porT[t]), '']));
    const amostra = vs.slice(0, 200);
    h += `<div class="vsh">Primeiros ${amostra.length} pacotes verificados (a planilha traz todos)</div><table class="vst"><thead><tr><th>Remessa</th><th>Situação</th><th>Quem</th><th>Quando</th><th>Turno</th><th>Parou em</th><th>Faltou</th><th>Destino</th><th class="n">Horas</th></tr></thead><tbody>` +
      amostra.map(x => `<tr><td>${esc(x.id)}</td><td>${esc(x.situacao)}</td><td>${esc(x.quem)}</td><td>${x.quando ? x.quando.toLocaleString('pt-BR') : ''}</td><td>${esc(x.turno)}</td><td>${esc(x.parou)}</td><td>${esc(x.faltou)}</td><td>${esc(x.destino)}</td><td class="n">${x.horasParado === '' ? '' : fN(x.horasParado)}</td></tr>`).join('') + `</tbody></table>`;
  }
  el.innerHTML = visao.verif && visao.verif.size ? `<details class="sc-antigo"><summary>Visão do Monitoramento e tabelas detalhadas (formato anterior)</summary>${h}</details>` : h; desenharConclusao(); $('vsXlsx').disabled = false; $('vsVerificar').disabled = false; atualizarEstimativa();
}
function recsDoGrupo() {
  if (!visao) return [];
  const g = $('vsGrupo').value;
  if (g === 'lista') { const l = C.parseLista ? C.parseLista($('vsLista').value) : $('vsLista').value.split(/[\s,;]+/).filter(Boolean); return l.map(b => ({ billcode: b, operateTime: '', overType: '' })); }
  const ant = (x, y) => String(x.operateTime || '').localeCompare(String(y.operateTime || ''));
  if (g === 'todos') { const pri = { recebido: 0, nosso: 1, nchegou: 2, caminho: 3, outros: 4 }; return visao.mon.slice().sort((x, y) => (pri[V.classificar(x, visao.base)] - pri[V.classificar(y, visao.base)]) || ant(x, y)); }
  return visao.mon.filter(r => V.classificar(r, visao.base) === g).sort((x, y) => (V.agingDias ? 0 : 0) || String(x.operateTime || '').localeCompare(String(y.operateTime || '')));
}
// medido no JMS em 26/11: 400 pacotes em ~23 s com 4 consultas ao mesmo tempo
const estimarMassa = n => { const lotes = Math.ceil(n / 100); return { lotes, segundos: Math.ceil(lotes / 6) * 25 }; };
function atualizarEstimativa() {
  if (!visao) return;
  const lm = +$('vsLimite').value, tt = recsDoGrupo().length, n = lm ? Math.min(tt, lm) : tt, e = estimarMassa(n);
  $('vsEst').textContent = n ? `${fN(n)} pacotes · ${e.lotes} lotes · tempo estimado ~${e.segundos >= 60 ? Math.ceil(e.segundos / 60) + ' min' : e.segundos + ' s'}.` : 'Nenhum pacote neste grupo.';
}
['vsGrupo', 'vsLimite'].forEach(id => $(id).addEventListener('change', atualizarEstimativa)); $('vsLista').addEventListener('input', atualizarEstimativa);

$('vsConsultar').onclick = async () => {
  await lerToken();
  if (!token) return alert('Sem token. Abra o JMS (e navegue em alguma tela) e clique em Atualizar.');
  ctrl = new AbortController(); $('vsConsultar').disabled = true; $('smGerar').disabled = true; $('smCancelar').disabled = false; $('log').textContent = '';
  try {
    progresso(0.03, 'Conferindo a sessão do JMS...'); await garantirCabecalhos();
    const op = { aprendidos: await aprendidos(), signal: ctrl.signal, fetch: fetchJms, log };
    const { mon } = await coletar(op, false); const { base } = await baseCge();
    visao = { mon, base, quando: new Date(), verif: new Map(), escopo: '' };
    desenharVisao(); progresso(1, `Visão pronta: ${fN(mon.length)} pedidos.`);
  } catch (e) {
    if (e instanceof C.Cancelado) status('Cancelado pelo usuário.');
    else if (e instanceof C.TokenInvalido) { status('Token inválido ou expirado.', true); alert('O JMS recusou o token.\nMotivo: ' + e.message); }
    else { status('Erro no processamento.', true); log('ERRO: ' + e.message); alert(e.message); }
  } finally { $('vsConsultar').disabled = false; $('smGerar').disabled = false; $('smCancelar').disabled = true; ctrl = null; }
};

$('vsVerificar').onclick = async () => {
  if (!visao) return;
  await lerToken(); if (!token) return alert('Sem token.');
  const recs = recsDoGrupo(); if (!recs.length) return alert('Nenhum pacote para verificar neste grupo.');
  const lim = +$('vsLimite').value || recs.length, grupo = $('vsGrupo').selectedOptions[0].textContent;
  ctrl = new AbortController(); $('vsVerificar').disabled = true; $('vsConsultar').disabled = true; $('smGerar').disabled = true; $('smCancelar').disabled = false;
  try {
    await garantirCabecalhos();
    const { cfg } = await baseCge();
    const op = { aprendidos: await aprendidos(), signal: ctrl.signal, fetch: fetchJms, log, janelaDias: Math.max(cfg.janela || 0, 30), pausa: 300 };
    log(`Cruzando ${fN(Math.min(recs.length, lim))} pacotes de "${grupo}" no histórico de bipes.`);
    const ids = [...new Set(recs.slice(0, lim).map(r => String(r.billcode).trim().toUpperCase()))];
    visao.escopo = grupo;
    let r;
    try { r = await cruzarPacotes(ids, op, cfg, 0.05, 0.9); await cruzarCaminhoes(op, cfg, ids.length < recs.length ? [`Cruzados ${fN(ids.length)} de ${fN(recs.length)} pacotes do grupo escolhido.`] : []); }
    finally { if (visao.verif.size) desenharVisao(); }
    log(`Cruzamento concluído: ${fN(ids.length)} pacotes` + (r.falhas ? ` · ${fN(r.falhas)} com erro de consulta` : '') + '.'); progresso(1, 'Verificação concluída.');
  } catch (e) {
    if (e && (e.cancelado || e instanceof C.Cancelado)) status('Cancelado. Nada foi perdido do que já estava na tela.');
    else if (e instanceof C.TokenInvalido) { status('Token inválido ou expirado.', true); alert('O JMS recusou o token. Recarregue a aba do JMS e clique em Atualizar.'); }
    else { status('Erro na verificação.', true); log('ERRO: ' + e.message); alert(e.message); }
  } finally { $('vsVerificar').disabled = false; $('vsConsultar').disabled = false; $('smGerar').disabled = false; $('smCancelar').disabled = true; ctrl = null; }
};

// planilha da visão: leve (resumo + listas limitadas), montada em partes para não travar a tela
$('vsXlsx').onclick = async () => {
  if (!visao) return;
  $('vsXlsx').disabled = true;
  try {
    status('Montando a planilha da visão...'); await sleep(30);
    const bytes = await SemMovBuild.buildVisao(visao);
    const d = new Date(), p = x => String(x).padStart(2, '0');
    const nome = `SemMov_Visao_${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}.xlsx`;
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); a.download = nome; a.click();
    status('Planilha ' + nome + ' gerada.');
  } catch (e) { status('Erro ao montar a planilha: ' + e.message, true); log('ERRO: ' + e.message); }
  finally { $('vsXlsx').disabled = false; }
};

// ---------- fluxo automático: consulta → verifica o que importa → categoriza → baixa a planilha ----------
$('vsAuto').onclick = async () => {
  await lerToken();
  if (!token) return alert('Sem token. Abra o JMS (e navegue em alguma tela) e clique em Atualizar.');
  ctrl = new AbortController(); ['vsAuto', 'vsConsultar', 'vsVerificar', 'smGerar', 'vsXlsx'].forEach(id => $(id).disabled = true); $('smCancelar').disabled = false; $('log').textContent = '';
  let falhou = false;
  try {
    progresso(0.02, 'Conferindo a sessão do JMS...'); await garantirCabecalhos();
    const { base, cfg } = await baseCge();
    const op = { aprendidos: await aprendidos(), signal: ctrl.signal, fetch: fetchJms, log };
    const { mon, report } = await coletar(op, true);
    visao = { mon, report, mapping: window.SEMMOV_MAPPING, base, quando: new Date(), verif: new Map(), escopo: 'Automático: marcados "expedido, mas não chegou" + recebidos + expedidos por nós + a caminho há mais de 48 h' };
    desenharVisao();
    // marcados > recebidos > expedidos por nós > a caminho há mais de 48 h (esses podem precisar da nossa marca)
    const corte = Date.now() - CC.PRAZO_TRANSITO_H * 3600000;
    const pri = m => V.marca(m, base) ? 0 : V.classificar(m, base) === 'recebido' ? 1 : V.classificar(m, base) === 'nosso' ? 2 : V.classificar(m, base) === 'caminho' && V.parse(m.operateTime) && V.parse(m.operateTime) < corte ? 3 : 9;
    const todos = mon.filter(m => pri(m) < 9).sort((x, y) => pri(x) - pri(y) || String(x.operateTime || '').localeCompare(String(y.operateTime || '')));
    const alvo = todos.slice(0, 30000).map(m => String(m.billcode).trim().toUpperCase());
    const fora = mon.length - mon.filter(m => pri(m) < 9).length;
    const avisos = [];
    if (todos.length > alvo.length) avisos.push(`Limite de 30.000: ${fN(todos.length - alvo.length)} pacotes ficaram sem cruzar.`);
    if (fora) avisos.push(`${fN(fora)} do Monitoramento não entraram no cruzamento (a caminho há até 48 h ou outros).`);
    const est = estimarMassa(alvo.length);
    log(`Cruzando ${fN(alvo.length)} pacotes · estimativa ~${est.segundos >= 60 ? Math.ceil(est.segundos / 60) + ' min' : est.segundos + ' s'}.`);
    const opS = { aprendidos: op.aprendidos, signal: ctrl.signal, fetch: fetchJms, log, janelaDias: Math.max(cfg.janela || 0, 30) };
    try {
      const r = await cruzarPacotes(alvo, opS, cfg, 0.86 * 0.2, 0.9);
      if (r.falhas) avisos.push(`${fN(r.falhas)} pacotes com erro de consulta.`);
    } catch (e) {
      if (e && (e.cancelado || e instanceof C.Cancelado || e.name === 'Cancelado')) { falhou = true; avisos.push(`INCOMPLETO: cancelado com ${fN(visao.verif.size)} de ${fN(alvo.length)} cruzados.`); log('Cancelado: a planilha sai com o que já foi cruzado (' + fN(visao.verif.size) + ' pacotes).'); }
      else if (e instanceof C.TokenInvalido) throw e;
      else { falhou = true; avisos.push(`INCOMPLETO: interrompido com ${fN(visao.verif.size)} de ${fN(alvo.length)} cruzados.`); log('Verificação interrompida (' + e.message + '). A planilha sai com o que já foi cruzado.'); }
    }
    await cruzarCaminhoes(opS, cfg, avisos);
    desenharVisao();
    progresso(0.93, 'Montando a planilha...'); await sleep(50);
    const bytes = await SemMovBuild.buildVisao(visao), d = new Date(), p2 = x => String(x).padStart(2, '0');
    const nome = `SemMov_Completo_${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}_${p2(d.getHours())}${p2(d.getMinutes())}.xlsx`;
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); a.download = nome; a.click();
    progresso(1, 'Pronto: ' + nome + (falhou ? ' (parcial)' : ''));
  } catch (e) {
    if (e instanceof C.TokenInvalido) { status('Token inválido ou expirado.', true); alert('O JMS recusou o token. Recarregue a aba do JMS e clique em Atualizar.'); }
    else { status('Erro no processamento.', true); log('ERRO: ' + e.message); alert(e.message); }
  } finally { ['vsAuto', 'vsConsultar', 'smGerar'].forEach(id => $(id).disabled = false); $('vsVerificar').disabled = !visao; $('vsXlsx').disabled = !visao; $('smCancelar').disabled = true; ctrl = null; }
};
