'use strict';
/* Módulo "Avarias" — página própria, independente dos módulos de Recebimento e Expedição.
   Fluxo: token (capturado pelo background) -> cabeçalhos do site -> resumo diário (taxa) + tickets de avaria do período
          -> tabela na tela -> planilha com Resumo (tabelas e gráficos), aba Avaria (layout do gestor) e Taxa diária. */
const $ = id => document.getElementById(id);
const C = Core, X = ExpCore, A = AvCore;
let ctrl = null, token = '', dados = null, ord = { col: null, dir: 1 }, aba = 'dash', modoTurno = 'exp';

const PATH_DET = '/servicequality/breakage/rate/detailBreakageRateData';
const PATH_SUM = '/servicequality/breakage/rate/getBreakageRateData';
const URL_AV = 'https://jmsbr.jtjms-br.com/app/serviceQualityIndex/damageRate?title=Relat%C3%B3rio%20de%20Taxa%20de%20Avaria&moduleCode=&fineUrl=';
const COLS = [['workOrderNum', 'Ticket'], ['waybillNo', 'Remessa'], ['closingTime', 'Fechamento'], ['declareTime', 'Declaração'], ['_tipo', 'Tipo'],
  ['adjudicationAmount', 'Valor (R$)'], ['declareAgentAreaName', 'Regional decl.'], ['declareNetworkName', 'Origem da solicitação'], ['senderCompany', 'Empresa remetente'],
  ['_viagemCheg', 'Viagem em que chegou ao CGE'], ['_dlcCheg', 'Deslacre no CGE'], ['_iniDesc', 'Início da descarga'], ['_durDesl', 'Deslacre → início'], ['_causa', 'Causa principal'],
  ['customerName', 'Cliente'], ['damageLocationFirstName', 'Local'], ['damageLocationSecondName', 'Local (detalhe)'], ['productSpecificationName', 'Especificação'], ['orderTypeStr', 'Fonte']];

const log = m => { const p = $('log'); p.textContent += `[${new Date().toLocaleTimeString('pt-BR')}] ${m}\n`; p.scrollTop = p.scrollHeight; };
const status = (m, erro) => { $('status').textContent = m; $('status').style.color = erro ? '#b00020' : ''; };
const progresso = (p, m) => { $('barra').style.width = Math.round(p * 100) + '%'; if (m) status(m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const fmtBR = n => Number(n || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const ontem = () => { const d = new Date(); d.setDate(d.getDate() - 1); return d; };

// ---------- token ----------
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
$('tkAbrir').onclick = () => chrome.tabs.create({ url: URL_AV });

// ---------- chamadas ao JMS (por uma aba do JMS aberta, quando houver) ----------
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
  return { avdet: a[PATH_DET], avsum: a[PATH_SUM], scan: a['/operatingplatform/scanRecordQuery/listPage'], viagem: a['/transportation/tmsShipment/page'] };
}
// Garante que o background viu as duas consultas do site (detalhe e resumo) para copiar routeName etc.
async function garantirCabecalhos() {
  const falta = async () => { const a = await aprendidos(); return !a.avdet || !a.avsum; };
  if (!(await falta())) return;
  log('Cabeçalhos do site ainda não vistos: acionando o Relatório de Taxa de Avaria no JMS...');
  let tabs = await chrome.tabs.query({ url: 'https://jmsbr.jtjms-br.com/*' });
  let tab = tabs.find(t => /damageRate/i.test(t.url || '')), abriu = false;
  if (!tab) {
    tab = await chrome.tabs.create({ url: URL_AV, active: false }); abriu = true;
    for (let i = 0; i < 60; i++) { const t = await chrome.tabs.get(tab.id); if (t.status === 'complete') break; await sleep(500); }
    await sleep(6000);
  }
  const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: async () => {
    const vis = el => !!(el && el.offsetParent !== null && el.getClientRects().length);
    const sl = ms => new Promise(r => setTimeout(r, ms));
    const clicar = (txt, sel) => { for (const el of document.querySelectorAll(sel)) if ((el.textContent || '').trim() === txt && vis(el)) { el.click(); return true; } return false; };
    const out = { det: false, sum: false };
    if (clicar('Detalhes', 'div, span, a, li')) { await sl(900); out.det = clicar('Consultar', 'button'); await sl(2500); }
    if (clicar('Resumo', 'div, span, a, li')) { await sl(900); out.sum = clicar('Consultar', 'button'); await sl(1500); }
    return out;
  } }).catch(e => [{ result: { erro: String(e) } }]);
  const r = res && res.result || {};
  if (r.erro || !r.det) log('Não consegui acionar o botão Consultar sozinho. Abra o Relatório de Taxa de Avaria no JMS e clique em Consultar nas abas Resumo e Detalhes uma vez.');
  for (let i = 0; i < 30; i++) { await sleep(500); if (!(await falta())) break; }
  if (abriu) { try { await chrome.tabs.remove(tab.id); } catch (_) {} }
  if (!(await falta())) log('Cabeçalhos do site capturados.'); else log('Não consegui capturar todos os cabeçalhos do site; vou tentar com os padrões.');
}

// ---------- prazo de 6h: registro da avaria x deslacre da viagem ----------
const brDT = s => { const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(String(s || '')); return m ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}` : ''; };
const fmtH = min => { const a = Math.abs(min), h = Math.floor(a / 60), m = a % 60; return (min < 0 ? '-' : '') + `${h}h${pad(m)}`; };
function aplicarPrazo(r) {
  const p = A.prazoRegistro(r.declareTime, r._deslacre, r._erroDesl);
  r._deslacreBR = brDT(r._deslacre); r._prazo = p.sit; r._tempo = p.min == null ? '' : fmtH(p.min);
}
// Remessa -> carregamento para a base (ID da viagem) -> viagem -> deslacre no CGE. Nunca derruba a geração: se falhar, marca 'Erro na consulta'.
async function buscarDeslacre(tickets, op, base, ini) {
  const rems = [...new Set(tickets.map(r => String(r.waybillNo || '').trim()).filter(Boolean))];
  tickets.forEach(r => { r._idViagem = ''; r._deslacre = ''; r._erroDesl = false; });
  if (!rems.length) { tickets.forEach(aplicarPrazo); return; }
  const dias = Math.round((Date.now() - new Date(ini + 'T00:00:00').getTime()) / 86400000) + 7;
  const jan = Math.min(90, Math.max(C.CFG.JANELA_DIAS, dias));
  const op2 = { aprendidos: op.aprendidos, signal: op.signal, fetch: op.fetch, log };
  const cb = (de, ate) => ({ log, progresso: (p, m) => progresso(de + p * (ate - de), m) });
  try {
    // histórico COMPLETO de bipes (não só carregamento): o rastreio precisa de chegada, descarga e pacote problemático
    const scan = await C.consultarEmLotes(new C.ScanApi(token, { ...op2, janelaDias: Math.min(90, jan + 20), soCarga: false }), rems, 100, 'bipes', cb(0.6, 0.76));
    const carr = C.extrairCarregamento(scan.regs, base);
    const ids = [...new Set([...carr.values()].map(c => String(c.transferCode).toUpperCase()).filter(x => x && x !== 'NAN' && x !== 'NONE'))];
    let desl = new Map(), falhaId = new Set();
    if (ids.length) {
      const v = await C.consultarEmLotes(new C.ViagemApi(token, { ...op2, janelaDias: jan }), ids, C.CFG.LOTE_IDS, 'viagens', cb(0.78, 0.95));
      desl = C.extrairDeslacre(v.regs, base); v.falhas.forEach(i => falhaId.add(String(i).toUpperCase()));
    }
    tickets.forEach(r => {
      const k = String(r.waybillNo || '').trim(), c = carr.get(k), id = c ? String(c.transferCode).toUpperCase() : '', v = id ? desl.get(id) : null;
      r._idViagem = id; r._deslacre = v ? v.deslacre : ''; r._erroDesl = scan.falhas.has(k) || (!!id && falhaId.has(id)); aplicarPrazo(r);
    });
    // rastreio ponto a ponto: CGE -> destino, com deslacre das duas pontas
    progresso(0.95, 'Montando o rastreio de cada produto (viagens e deslacres)...');
    const rast = await AvRastreio.coletar(C, token, op2, tickets, scan.regs, base, (q, a, b) => status(`Rastreio: ${q}${b ? ` ${a} de ${b}` : ''}…`));
    tickets.forEach(r => { if (scan.falhas.has(String(r.waybillNo || '').trim()) && r._rast) r._rast.alertas = ['Erro ao consultar os bipes desta remessa', r._rast.alertas].filter(Boolean).join(' · '); });
    // por pacote, pelo ID do veículo em que chegou ao CGE: deslacre, início da descarga e a duração entre os dois
    tickets.forEach(r => {
      const x = r._rast; if (!x) return;
      r._viagemCheg = x.viagemRecebCGE; r._dlcCheg = brDT(x.deslacreCGE); r._iniDesc = brDT(x.inicioDescCGE);
      r._durDesl = x.durDeslIniCGE === null ? '' : AvCausas.dur(x.durDeslIniCGE); r._causa = x.causas.resumo;
    });
    if (rast.descargas.falhas) log(`Aviso: não consegui ler os bipes de descarga de ${rast.descargas.falhas} de ${rast.descargas.pedidas} viagens; nesses pacotes o início da descarga fica em branco.`);
    const rc = AvCausas.resumir(rast.linhas);
    log(`Deslacre → início da descarga no CGE: ${rc.deslIni.n} de ${rc.n} pacotes medidos (mediana ${AvCausas.dur(rc.deslIni.mediana)}). Registros atrasados: ${rc.atrasados}${rc.principais.length ? ' · principal causa: ' + rc.principais[0].nome + ' (' + rc.principais[0].n + ')' : ''}.`);
    const rr = AvRastreio.resumir(rast.linhas);
    log(`Rastreio de ${rr.n} produtos · turno responsável: ${rr.turnos.map(t => t.turno + ' ' + t.n).join(' · ')} · avaria bipada no CGE em ${rr.comRegCGE} e no destino em ${rr.comRegDestino} · viagens: ${rast.viagens.principais} principais e ${rast.viagens.secundariasAchadas}/${rast.viagens.secundarias} secundárias.`);
    if (rast.viagens.erroSecundarias) log('Aviso: não consegui ler as viagens secundárias (' + rast.viagens.erroSecundarias + ').');
    const s = A.prazoStats(tickets);
    log(`Prazo pela declaração (sistema): ${s['Dentro das 6h']} dentro, ${s['Fora das 6h']} fora, ${s['Sem deslacre']} sem deslacre, ${s['Erro na consulta']} com erro na consulta.`);
  } catch (e) {
    if (e instanceof C.Cancelado) throw e;
    log('Não consegui buscar o deslacre (' + e.message + '). A tabela segue sem o prazo de 6h.');
    tickets.forEach(r => { r._erroDesl = true; aplicarPrazo(r); });
  }
}

// ---------- execução ----------
$('avGerar').onclick = async () => {
  await lerToken();
  if (!token) return alert('Sem token. Abra o JMS (e navegue em alguma tela) e clique em Atualizar.');
  const ini = $('avIni').value, fim = $('avFim').value;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ini) || !/^\d{4}-\d{2}-\d{2}$/.test(fim)) return alert('Informe as datas do período.');
  if (ini > fim) return alert('A data inicial é maior que a final.');
  let cfg = {}; try { cfg = (await chrome.storage.local.get('cfg')).cfg || {};; if (cfg.base && /[\/:@]|\d+\.\d+\.\d+/.test(cfg.base)) delete cfg.base; /* o sorter guarda o endereço dele na mesma chave 'cfg' */ } catch (_) {}
  try { await chrome.runtime.sendMessage({ tipo: 'regras' }); } catch (_) {}
  ctrl = new AbortController(); $('avGerar').disabled = true; $('avCancelar').disabled = false; $('avExportar').disabled = true; $('log').textContent = '';
  progresso(0.02, 'Iniciando...');
  log('Filtro do JMS "Pedidos principais/filhos": Pedido principal.');
  try {
    await garantirCabecalhos();
    const ap = await aprendidos();
    const op = { aprendidos: ap, signal: ctrl.signal, fetch: fetchJms, log, ini, fim, centro: cfg.cge || C.CFG.CGE_COD };
    progresso(0.15, 'Baixando o resumo diário (taxa de avaria)...');
    const daily = await new C.AvariaResumoApi(token, op).lote(null);
    log(`${daily.length} dia(s) no resumo do JMS.`);
    progresso(0.45, 'Baixando os tickets de avaria...');
    const api = new C.AvariaDetalheApi(token, op);
    const regs = await api.lote(null);
    const vistos = new Set(), tickets = [];
    regs.forEach(r => { const k = r.id || r.workOrderNum; if (!vistos.has(k)) { vistos.add(k); tickets.push(r); } });
    if (api.total && tickets.length !== api.total) log(`Aviso: ${tickets.length} tickets lidos e o JMS informou ${api.total} (os dados mudaram durante a leitura).`);
    tickets.forEach(r => { const f = X.parseTime(r.closingTime); r._turno = f ? X.turnoOf(f) : ''; r._tipo = String(r.secondTypeName || '').replace(/[一-鿿]+/g, '').trim(); });
    progresso(0.6, 'Buscando o deslacre das viagens (prazo de 6h)...');
    await buscarDeslacre(tickets, op, cfg.base || C.CFG.BASE, ini);
    dados = { tickets, daily, ini, fim, base: (daily[0] && daily[0].networkName) || cfg.base || C.CFG.BASE, gerado: new Date() };
    const st = A.stats(tickets);
    log(`${tickets.length} tickets de avaria, R$ ${fmtBR(st.valor)} em arbitragem (T1 ${st.turno['Turno 1'].qtd} · T2 ${st.turno['Turno 2'].qtd} · T3 ${st.turno['Turno 3'].qtd}).`);
    progresso(1, 'Concluído! Confira a tabela e exporte.'); $('avExportar').disabled = !tickets.length; ord = { col: null, dir: 1 }; desenhar();
  } catch (e) {
    if (e instanceof C.Cancelado) { status('Cancelado pelo usuário.'); log('Processo cancelado.'); }
    else if (e instanceof C.TokenInvalido) { status('Token inválido ou expirado.', true); log('Token recusado: ' + e.message); alert('O JMS recusou o token.\nMotivo: ' + e.message + '\n\nRecarregue (F5) a aba do JMS, clique em Atualizar aqui e tente de novo.'); }
    else { status('Erro no processamento.', true); log('ERRO: ' + e.message); alert(e.message); }
  } finally { $('avGerar').disabled = false; $('avCancelar').disabled = true; ctrl = null; }
};
$('avCancelar').onclick = () => { if (ctrl) { ctrl.abort(); status('Cancelando...'); } };

// ---------- tabela ----------
$('filtro').addEventListener('input', () => { desenhar(); if (aba === 'causas') pintarCausas(); });
function desenhar() {
  const T = $('tabela'), th = T.tHead, tb = T.tBodies[0]; th.innerHTML = ''; tb.innerHTML = '';
  if (!dados) { $('kpis').innerHTML = ''; pintarDash(); return; }
  const l = dados.tickets, st = A.stats(l);
  const q = dados.daily.reduce((s, d) => s + (Number(d.operaNumber) || 0), 0), tk = dados.daily.reduce((s, d) => s + (Number(d.breakageTicketNumber) || 0), 0);
  const kp = ([n, v]) => `<div class="kpi"><b>${v}</b><span>${n}</span></div>`;
  $('kpis').innerHTML = [['Tickets de avaria', l.length], ['Valor da arbitragem (R$)', fmtBR(st.valor)], ['Valor médio (R$)', fmtBR(st.medio)]].map(kp).join('') + Metas.cartao('avaria', q ? tk / q * 1e6 : null, 'Avaria (por milhão · D-1)', 'A', 2);
  pintarDash();
  if (aba === 'rastreio') pintarRastreio();
  if (aba === 'causas') pintarCausas();
  let rows = l;
  const f = $('filtro').value.trim().toLowerCase();
  if (f) rows = rows.filter(r => COLS.some(([c]) => String(r[c] ?? '').toLowerCase().includes(f)));
  if (ord.col) rows = [...rows].sort((a, b) => String(a[ord.col] ?? '').localeCompare(String(b[ord.col] ?? ''), 'pt-BR', { numeric: true }) * ord.dir);
  const tr = document.createElement('tr');
  COLS.forEach(([c, t]) => { const h = document.createElement('th'); h.textContent = t + (ord.col === c ? (ord.dir > 0 ? ' ▲' : ' ▼') : '');
    h.onclick = () => { ord = { col: c, dir: ord.col === c ? -ord.dir : 1 }; desenhar(); }; tr.appendChild(h); });
  th.appendChild(tr);
  const LIM = 5000, frag = document.createDocumentFragment();
  rows.slice(0, LIM).forEach(r => { const x = document.createElement('tr'); COLS.forEach(([c]) => { const d = document.createElement('td'); d.textContent = r[c] ?? ''; if (c === '_prazo') d.className = r[c] === 'Dentro das 6h' ? 'p6ok' : r[c] === 'Fora das 6h' ? 'p6no' : r[c] ? 'p6na' : ''; x.appendChild(d); }); frag.appendChild(x); });
  tb.appendChild(frag);
  $('rodape').textContent = `${rows.length} linhas` + (rows.length > LIM ? ` (mostrando ${LIM}; a exportação leva todas)` : '') +
    ` · fechamento de ${X.toBR(dados.ini)}${dados.fim !== dados.ini ? ' a ' + X.toBR(dados.fim) : ''} · pedido principal`;
}

// ---------- dashboard / abas ----------
function pintarDash() {
  const el = $('avDash');
  if (!dados) { el.innerHTML = $('avNos').innerHTML = '<div class="dvvazio">Nenhum resultado ainda.<br>Escolha o período e use <b>Gerar avarias</b>.</div>'; return; }
  const periodo = `fechamento de ${X.toBR(dados.ini)}${dados.fim !== dados.ini ? ' a ' + X.toBR(dados.fim) : ''} · pedido principal`;
  const linhas = dados.tickets.map(r => r._rast).filter(Boolean);
  el.innerHTML = AvRastDash.contra(linhas, { periodo });
  $('avNos').innerHTML = AvRastDash.nos(linhas, { periodo });
}
function pintarRastreio() {
  const el = $('avRast');
  const linhas = dados ? dados.tickets.map(r => r._rast).filter(Boolean) : [];
  el.innerHTML = linhas.length ? AvRastDash.produtos(linhas, $('filtro').value) : '<div class="dvvazio">Nenhum rastreio ainda.<br>Escolha o período e use <b>Gerar avarias</b>.</div>';
}
function pintarCausas() {
  const linhas = dados ? dados.tickets.map(r => r._rast).filter(Boolean) : [];
  const periodo = dados ? `fechamento de ${X.toBR(dados.ini)}${dados.fim !== dados.ini ? ' a ' + X.toBR(dados.fim) : ''} · pedido principal` : '';
  $('avCau').innerHTML = linhas.length ? AvRastDash.causas(linhas, { periodo }, $('filtro').value) : '<div class="dvvazio">Nenhum resultado ainda.<br>Escolha o período e use <b>Gerar avarias</b>.</div>';
}
function mostrarAba() {
  $('avTabCau').classList.toggle('on', aba === 'causas'); $('avCau').hidden = aba !== 'causas';
  if (aba === 'causas') pintarCausas();
  $('avTabDash').classList.toggle('on', aba === 'dash'); $('avTabNos').classList.toggle('on', aba === 'nos'); $('avNos').hidden = aba !== 'nos'; $('avTabRast').classList.toggle('on', aba === 'rastreio'); $('avTabTab').classList.toggle('on', aba === 'tabela');
  $('avDash').hidden = aba !== 'dash'; $('avRast').hidden = aba !== 'rastreio'; document.querySelector('.tbl').hidden = aba !== 'tabela'; $('filtro').hidden = aba === 'dash' || aba === 'nos'; $('rodape').hidden = aba !== 'tabela';
  if (aba === 'rastreio') pintarRastreio();
}
$('avTabDash').onclick = () => { aba = 'dash'; mostrarAba(); };
$('avTabNos').onclick = () => { aba = 'nos'; mostrarAba(); };
$('avTabRast').onclick = () => { aba = 'rastreio'; mostrarAba(); };
$('avTabCau').onclick = () => { aba = 'causas'; mostrarAba(); };
$('avTabTab').onclick = () => { aba = 'tabela'; mostrarAba(); };
$('avDash').addEventListener('click', e => { const b = e.target.closest && e.target.closest('button[data-modo]'); if (b) { modoTurno = b.dataset.modo; pintarDash(); } });

// ---------- exportação ----------
$('avExportar').onclick = async () => {
  if (!dados) return;
  try {
    const out = A.buildAvaria(ExcelJS, dados.tickets, dados.daily, { startISO: dados.ini, endISO: dados.fim, baseNome: dados.base, generatedAtText: dados.gerado.toLocaleString('pt-BR') });
    let buf = await out.wb.xlsx.writeBuffer();
    if (out.charts.length) buf = await ExpDet.addCharts(JSZip, buf, out.charts, out.resumoId || 2);
    const nome = 'Avarias_' + dados.ini.replace(/-/g, '') + (dados.fim !== dados.ini ? '_a_' + dados.fim.replace(/-/g, '') : '') + '.xlsx';
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    a.download = nome; a.click(); status('Planilha ' + nome + ' exportada.'); log('Exportado: ' + nome + ' (' + out.count + ' tickets, ' + out.charts.length + ' gráficos).');
  } catch (e) { status('Não consegui exportar: ' + e.message, true); log('ERRO export: ' + e.message); }
};

// ---------- início ----------
function periodo(ini, fim) { $('avIni').value = iso(ini); $('avFim').value = iso(fim); }
$('avOntem').onclick = () => periodo(ontem(), ontem());
$('av7').onclick = () => { const f = ontem(), i = new Date(f); i.setDate(i.getDate() - 6); periodo(i, f); };
$('avMes').onclick = () => { const f = ontem(), i = new Date(f.getFullYear(), f.getMonth(), 1); periodo(i, f); };
(async () => { periodo(ontem(), ontem()); lerToken(); mostrarAba(); pintarDash(); })();
