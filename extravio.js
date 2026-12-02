'use strict';
/* Módulo "Extravios" — página própria, independente dos módulos de Recebimento e Expedição.
   Fluxo: token (capturado pelo background) -> cabeçalhos do site -> resumo diário (taxa) + ordens de extravio do período
          -> tabela na tela -> planilha com Resumo (tabelas e gráficos), aba Extravio e Taxa diária. */
const $ = id => document.getElementById(id);
const C = Core, X = ExpCore, A = ExtCore;
let ctrl = null, token = '', dados = null, ord = { col: null, dir: 1 };

const PATH_DET = '/servicequality/missingStatisticsReport/detailPage';
const PATH_SUM = '/servicequality/missingStatisticsReport/page';
const URL_EX = 'https://jmsbr.jtjms-br.com/app/serviceQualityIndex/lossRate?title=Relat%C3%B3rio%20de%20Taxa%20de%20Extravio&moduleCode=&fineUrl=';
const COLS = [['orderNo', 'Ordem'], ['waybillNo', 'Remessa'], ['orderFinishTime', 'Fechamento'], ['_turno', 'Turno'], ['orderCreateTime', 'Criação'], ['_tipo', 'Tipo'],
  ['missingAmount', 'Valor (R$)'], ['responsibilityCount', 'Parcela'], ['createNetworkName', 'Unidade que criou'], ['responsibilityNetworkName', 'Base responsável'],
  ['orderSourceName', 'Origem do pedido'], ['expressTypeName', 'Tipo de produto'], ['orderTypeStr', 'Fonte'], ['_ultQuem', 'Último mov. no CGE (quem)'], ['_ultHora', 'Último mov. no CGE (quando)'], ['_ultTurno', 'Último mov. no CGE (turno)'], ['_ultTipo', 'Último mov. no CGE (operação)'], ['_culpado', 'Culpado provável (quem · onde · turno)'], ['_classe', 'Interno/Externo'], ['_papel', 'Papel'], ['_diag', 'Diagnóstico']];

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
$('tkAbrir').onclick = () => chrome.tabs.create({ url: URL_EX });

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
  return { exdet: a[PATH_DET], exsum: a[PATH_SUM] };
}
// Garante que o background viu as duas consultas do site (detalhe e resumo) para copiar routeName etc.
async function garantirCabecalhos() {
  const falta = async () => { const a = await aprendidos(); return !a.exdet || !a.exsum; };
  if (!(await falta())) return;
  log('Cabeçalhos do site ainda não vistos: acionando o Relatório de Taxa de Extravio no JMS...');
  let tabs = await chrome.tabs.query({ url: 'https://jmsbr.jtjms-br.com/*' });
  let tab = tabs.find(t => /lossRate/i.test(t.url || '')), abriu = false;
  if (!tab) {
    tab = await chrome.tabs.create({ url: URL_EX, active: false }); abriu = true;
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
  if (r.erro || !r.det) log('Não consegui acionar o botão Consultar sozinho. Abra o Relatório de Taxa de Extravio no JMS e clique em Consultar nas abas Resumo e Detalhes uma vez.');
  for (let i = 0; i < 30; i++) { await sleep(500); if (!(await falta())) break; }
  if (abriu) { try { await chrome.tabs.remove(tab.id); } catch (_) {} }
  if (!(await falta())) log('Cabeçalhos do site capturados.'); else log('Não consegui capturar todos os cabeçalhos do site; vou tentar com os padrões.');
}


// ---------- culpados na origem ----------
// Usa as MESMAS regras de busca pacote a pacote que a extensão já tem (C.gerarExpDetalhe: histórico de bipes da remessa, viagens, saca, carregamento, lacre).
// Para cada remessa com extravio: acha a última movimentação ANTES da ordem de extravio (quem, onde, tipo, hora, turno) e o responsável provável pela análise
// da viagem/carregamento; o culpado provável = responsável (ou, sem ele, quem deu o último bipe) · unidade · turno.
async function rastrearUltimaMov(tickets, op, cfg) {
  const zera = t => { t._ultQuem = ''; t._ultUnidade = ''; t._ultTipo = ''; t._ultHora = ''; t._ultTurno = ''; t._culpado = ''; t._diag = ''; t._resp = ''; t._papel = ''; t._concl = ''; t._classe = ''; t._motivo = ''; };
  tickets.forEach(zera);
  const lim = v => C.limparRemessa ? C.limparRemessa(v) : String(v == null ? '' : v).replace(/\.0$/, '').trim();
  const rem = [...new Set(tickets.map(t => lim(t.waybillNo)).filter(Boolean))];
  if (!rem.length) return 0;
  const criadas = tickets.map(t => X.parseTime(t.orderCreateTime)).filter(Boolean);
  const dias = Math.max(cfg.janela || 0, criadas.length ? Math.min(120, Math.ceil((Date.now() - Math.min(...criadas)) / 86400000) + 5) : 30);
  log(`Pesquisando ${rem.length} pacotes no JMS (histórico de bipes, viagem e carregamento de cada um)...`);
  const det = await C.gerarExpDetalhe(token, rem.map(b => ({ billcode: b })), { base: cfg.base, scanSite: cfg.scanSite, janelaDias: dias, signal: op.signal, fetch: fetchJms, aprendidos: op.aprendidos },
    { log, progresso: (p, m) => progresso(0.72 + 0.26 * p, m) });
  const linhaPor = new Map(); det.linhas.forEach(l => linhaPor.set(lim(l['Remessa']), l));
  const histPor = new Map(); det.historico.forEach(h => { const k = lim(h.billNo); if (!histPor.has(k)) histPor.set(k, []); histPor.get(k).push(h); });
  let achou = 0;
  tickets.forEach(t => {
    const k = lim(t.waybillNo), l = linhaPor.get(k) || {};
    const baseCge = String(cfg.base || C.CFG.BASE || '').toUpperCase().trim();
    // só movimentações DENTRO do CGE (unidade = base do CGE); fora do CGE não conta
    const lista = (histPor.get(k) || []).filter(r => String(r.inputDept || '').toUpperCase().trim() === baseCge).map(r => ({ r, d: C.parseData(r.scanDate) })).filter(x => x.d).sort((a, b) => a.d - b.d);
    const lm = X.parseTime(t.orderCreateTime);
    const antes = lm ? lista.filter(x => x.d <= lm) : lista; // última no CGE antes da ordem de extravio (se não houver, a última no CGE)
    const x = (antes.length ? antes : lista).slice(-1)[0];
    if (x) {
      const u = x.r;
      t._ultQuem = String(u.scanEmp || '').trim(); t._ultUnidade = String(u.inputDept || '').trim();
      t._ultTipo = String(u.scanType || '').replace(/^Digitalização d[eo] /i, '').trim(); t._ultHora = String(u.scanDate || ''); t._ultTurno = X.turnoOf(x.d);
    }
    t._diag = l['Diagnóstico'] || ''; t._resp = l['Responsável provável'] || ''; t._papel = l['Papel do responsável'] || ''; t._concl = l['Conclusão'] || '';
    const quem = t._resp || t._ultQuem, turno = (t._resp && l['Turno do responsável']) || t._ultTurno;
    t._culpado = [quem, t._ultUnidade, turno].filter(Boolean).join(' · ');
    if (!t._papel && t._ultQuem) t._papel = 'Último a movimentar no CGE';
    // interno × externo: onde o pacote estava quando sumiu
    const jmsCge = String(t.responsibilityNetworkName || '').toUpperCase().trim() === baseCge;
    const dg = String(l['Diagnóstico'] || ''), saiu = l['Remessa bipada no carregamento?'] === 'Sim' || (/^(Bipe próprio|Confirmado)/.test(String(l['Vínculo com a viagem'] || '')) && !!(l['Saída real'] || l['Saída do veículo']));
    if (/Sem passagem registrada no CGE/.test(dg) || (lista.length === 0 && /Sem hist/.test(dg) === false && dg && !/Erro/.test(dg))) { t._classe = 'Externo · antes do CGE'; t._motivo = 'Nenhum bipe do pacote no CGE: sumiu antes de chegar.'; }
    else if (saiu) { t._classe = 'Externo · depois do CGE'; t._motivo = 'Pacote saiu do CGE (carregado/viagem de saída com saída real): sumiu depois.'; }
    else if (lista.length) { t._classe = 'Interno'; t._motivo = 'Teve bipe no CGE e não há evidência de saída: ficou no CGE (último: ' + (t._ultQuem || '?') + ').'; }
    else if (/Sem hist/.test(dg)) { t._classe = 'Indefinido'; t._motivo = 'Sem histórico de bipes no JMS (janela de busca): não dá para dizer se foi dentro ou fora do CGE.'; }
    else { t._classe = 'Indefinido'; t._motivo = 'Sem rastreio suficiente para classificar.'; }
    if (t._classe !== 'Indefinido' && t.responsibilityNetworkName && jmsCge !== (t._classe === 'Interno') && lista.length) t._motivo += ' Atenção: base responsável no JMS = ' + t.responsibilityNetworkName + '.';
    if (t._culpado) achou++;
  });
  { const c = {}; tickets.forEach(t => { c[t._classe] = (c[t._classe] || 0) + 1; }); log('Interno × externo: ' + Object.entries(c).map(([k, v]) => k + ' ' + v).join(' · ')); }
  log(`Culpado provável identificado em ${achou} de ${tickets.length} ordens` + (det.falhas && det.falhas.size ? ` · ${det.falhas.size} pacote(s) com erro na consulta` : '') + '.');
  return achou;
}

// ---------- execução ----------
$('exGerar').onclick = async () => {
  await lerToken();
  if (!token) return alert('Sem token. Abra o JMS (e navegue em alguma tela) e clique em Atualizar.');
  const ini = $('exIni').value, fim = $('exFim').value;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ini) || !/^\d{4}-\d{2}-\d{2}$/.test(fim)) return alert('Informe as datas do período.');
  if (ini > fim) return alert('A data inicial é maior que a final.');
  let cfg = {}; try { cfg = (await chrome.storage.local.get('cfg')).cfg || {};; if (cfg.base && /[\/:@]|\d+\.\d+\.\d+/.test(cfg.base)) delete cfg.base; /* o sorter guarda o endereço dele na mesma chave 'cfg' */ } catch (_) {}
  try { await chrome.runtime.sendMessage({ tipo: 'regras' }); } catch (_) {}
  ctrl = new AbortController(); $('exGerar').disabled = true; $('exCancelar').disabled = false; $('exExportar').disabled = true; $('log').textContent = '';
  progresso(0.02, 'Iniciando...');
  log('Filtro do JMS "Pedidos principais/filhos": Pedido principal.');
  try {
    await garantirCabecalhos();
    const ap = await aprendidos();
    const op = { aprendidos: ap, signal: ctrl.signal, fetch: fetchJms, log, ini, fim, centro: cfg.cge || C.CFG.CGE_COD };
    progresso(0.15, 'Baixando o resumo diário (taxa de extravio)...');
    const daily = await new C.ExtravioResumoApi(token, op).lote(null);
    log(`${daily.length} dia(s) no resumo do JMS.`);
    progresso(0.45, 'Baixando as ordens de extravio...');
    const api = new C.ExtravioDetalheApi(token, op);
    const regs = await api.lote(null);
    const vistos = new Set(), tickets = [];
    regs.forEach(r => { const k = r.id || r.orderNo; if (!vistos.has(k)) { vistos.add(k); tickets.push(r); } });
    if (api.total && tickets.length !== api.total) log(`Aviso: ${tickets.length} ordens lidas e o JMS informou ${api.total} (os dados mudaram durante a leitura).`);
    tickets.forEach(r => { const f = X.parseTime(r.orderFinishTime); r._turno = f ? X.turnoOf(f) : ''; r._tipo = String(r.secondTypeName || '').replace(/[一-鿿]+/g, '').trim(); });
    try { progresso(0.75, 'Rastreando a última movimentação...'); await rastrearUltimaMov(tickets, op, cfg); }
    catch (er) { if (er instanceof C.Cancelado || er instanceof C.TokenInvalido) throw er; log('Rastreio da última movimentação indisponível: ' + er.message); }
    dados = { tickets, daily, ini, fim, base: (daily[0] && daily[0].networkName) || cfg.base || C.CFG.BASE, gerado: new Date() };
    const st = A.stats(tickets);
    log(`${tickets.length} ordens de extravio (${fmtBR(st.pedidos)} pedidos), R$ ${fmtBR(st.valor)} (T1 ${st.turno['Turno 1'].qtd} · T2 ${st.turno['Turno 2'].qtd} · T3 ${st.turno['Turno 3'].qtd}).`);
    progresso(1, 'Concluído! Confira a tabela e exporte.'); $('exExportar').disabled = !tickets.length; ord = { col: null, dir: 1 }; desenhar();
  } catch (e) {
    if (e instanceof C.Cancelado) { status('Cancelado pelo usuário.'); log('Processo cancelado.'); }
    else if (e instanceof C.TokenInvalido) { status('Token inválido ou expirado.', true); log('Token recusado: ' + e.message); alert('O JMS recusou o token.\nMotivo: ' + e.message + '\n\nRecarregue (F5) a aba do JMS, clique em Atualizar aqui e tente de novo.'); }
    else { status('Erro no processamento.', true); log('ERRO: ' + e.message); alert(e.message); }
  } finally { $('exGerar').disabled = false; $('exCancelar').disabled = true; ctrl = null; }
};
$('exCancelar').onclick = () => { if (ctrl) { ctrl.abort(); status('Cancelando...'); } };

// ---------- tabela ----------
$('filtro').addEventListener('input', desenhar);
function desenhar() {
  const T = $('tabela'), th = T.tHead, tb = T.tBodies[0]; th.innerHTML = ''; tb.innerHTML = '';
  if (!dados) { $('kpis').innerHTML = ''; return; }
  const l = dados.tickets, st = A.stats(l);
  const q = dados.daily.reduce((s, d) => s + (Number(d.operationTotal) || 0), 0), tk = dados.daily.reduce((s, d) => s + (Number(d.missingTotal) || 0), 0);
  const pc = t => (st.turno[t].pctGestor * 100).toFixed(2).replace('.', ',') + '%';
  const k = [['Ordens de extravio', l.length], ['Pedidos extraviados', fmtBR(st.pedidos)], ['Valor extraviado (R$)', fmtBR(st.valor)],
    ['__PPM__', ''], ['Turno 1 · ' + pc('Turno 1'), st.turno['Turno 1'].qtd], ['Turno 2 · ' + pc('Turno 2'), st.turno['Turno 2'].qtd], ['Turno 3 · ' + pc('Turno 3'), st.turno['Turno 3'].qtd]];
  $('kpis').innerHTML = k.map(([n, v]) => n === '__PPM__' ? Metas.cartao('extravio', q ? tk / q * 1e6 : null, 'Extravio (por milhão · D-1)', 'A', 2) : `<div class="kpi"><b>${v}</b><span>${n}</span></div>`).join('');
  let rows = l;
  const f = $('filtro').value.trim().toLowerCase();
  if (f) rows = rows.filter(r => COLS.some(([c]) => String(r[c] ?? '').toLowerCase().includes(f)));
  if (ord.col) rows = [...rows].sort((a, b) => String(a[ord.col] ?? '').localeCompare(String(b[ord.col] ?? ''), 'pt-BR', { numeric: true }) * ord.dir);
  const tr = document.createElement('tr');
  COLS.forEach(([c, t]) => { const h = document.createElement('th'); h.textContent = t + (ord.col === c ? (ord.dir > 0 ? ' ▲' : ' ▼') : '');
    h.onclick = () => { ord = { col: c, dir: ord.col === c ? -ord.dir : 1 }; desenhar(); }; tr.appendChild(h); });
  th.appendChild(tr);
  const LIM = 5000, frag = document.createDocumentFragment();
  rows.slice(0, LIM).forEach(r => { const x = document.createElement('tr'); COLS.forEach(([c]) => { const d = document.createElement('td'); d.textContent = r[c] ?? ''; x.appendChild(d); }); frag.appendChild(x); });
  tb.appendChild(frag);
  $('rodape').textContent = `${rows.length} linhas` + (rows.length > LIM ? ` (mostrando ${LIM}; a exportação leva todas)` : '') +
    ` · fechamento de ${X.toBR(dados.ini)}${dados.fim !== dados.ini ? ' a ' + X.toBR(dados.fim) : ''} · pedido principal`;
}

// ---------- exportação ----------
$('exExportar').onclick = async () => {
  if (!dados) return;
  try {
    const out = A.buildExtravio(ExcelJS, dados.tickets, dados.daily, { startISO: dados.ini, endISO: dados.fim, baseNome: dados.base, generatedAtText: dados.gerado.toLocaleString('pt-BR') });
    let buf = await out.wb.xlsx.writeBuffer();
    buf = await ExpDet.addCharts(JSZip, buf, out.charts, 2);
    const nome = 'Extravios_' + dados.ini.replace(/-/g, '') + (dados.fim !== dados.ini ? '_a_' + dados.fim.replace(/-/g, '') : '') + '.xlsx';
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    a.download = nome; a.click(); status('Planilha ' + nome + ' exportada.'); log('Exportado: ' + nome + ' (' + out.count + ' ordens, ' + out.charts.length + ' gráficos).');
  } catch (e) { status('Não consegui exportar: ' + e.message, true); log('ERRO export: ' + e.message); }
};

// ---------- início ----------
function periodo(ini, fim) { $('exIni').value = iso(ini); $('exFim').value = iso(fim); }
$('exOntem').onclick = () => periodo(ontem(), ontem());
$('ex7').onclick = () => { const f = ontem(), i = new Date(f); i.setDate(i.getDate() - 6); periodo(i, f); };
$('exMes').onclick = () => { const f = ontem(), i = new Date(f.getFullYear(), f.getMonth(), 1); periodo(i, f); };
(async () => { periodo(ontem(), ontem()); lerToken(); })();
