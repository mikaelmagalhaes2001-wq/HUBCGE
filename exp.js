'use strict';
/* Módulo "Sem bipe na expedição (D-2)" — página própria, independente do FBR (painel.js não é usado nem alterado).
   Fluxo: token (capturado pelo background) -> cabeçalhos do site -> baixa a lista de pedidos sem movimentação (1000/página)
          -> aplica a regra do gestor (data D-2 + 3 ocorrências excluídas) -> tabela na tela e planilha .xlsx. */
const $ = id => document.getElementById(id);
const C = Core, X = ExpCore;
let ctrl = null, token = '', dados = null, ord = { col: null, dir: 1 };

const PATH_EXP = '/businessindicator/bigdataReport/detail/trajectory_monitor_detail';
const URL_MONITOR = 'https://jmsbr.jtjms-br.com/app/businessIndicatorIndex/TrackRealTimeMonitoringNew?title=Monitoramento%20de%20movimenta%C3%A7%C3%A3o%20em%20tempo%20real%20%28novo%29&moduleCode=&fineUrl=';
const COLS_V = [['billcode', 'Remessa'], ['packageNumber', 'Pedidos'], ['customerName', 'Cliente'], ['unloadArriveTime', 'Descarga no CGE'], ['_turno', 'Turno da descarga'],
  ['unloadPackageEmp', 'Colaborador descarga'], ['arriveOrder', 'ID viagem recebida'], ['lastStop', 'Última parada'], ['threeSegmentCode', '3 segmentos'], ['agentName', 'Agente'], ['nextStationScanTime', 'Bipe na próxima base']];
const PATH_REC = '/businessindicator/bigdataReport/detail/center_missscan_next_detail';
const URL_REC = 'https://jmsbr.jtjms-br.com/app/businessIndicatorIndex/BuildSideLeakageNewNew?title=Relat%C3%B3rio%20de%20Varredura%20Perdida%20de%20Chegada%20e%20Partida%20do%20Centro%20novo&moduleCode=&fineUrl=';
let COLSV = false;
const COLS_L = ['Remessa','Última movimentação (real)','Turno última movimentação','Fonte da última movimentação','Último bipe sistema (tipo)','Último bipe sistema (base)','Último bipe sistema (quem)','Parado há (h)','Histórico x relatório','Conclusão','Último bipe no CGE (quem)','Hora último bipe CGE','Último bipe x viagem','Último bipe = responsável da viagem?','Diagnóstico','Passagem no CGE','Saca (lote)','Bipou a saca no CGE','Hora bipe da saca','Situação da saca','Remessa bipada no carregamento?','Viagem de saída (usada)','Vínculo com a viagem','Estado da viagem de saída','Carga início (viagem)','Carga fim (viagem)','Lacre (viagem)','Quem lacrou','Saída real','Quem bateu ponto de saída','Carregadores da viagem de saída','Remessa x janela da viagem','Responsável provável','Papel do responsável','Colaborador carregamento saída','Hora carregamento saída','Placa de saída','Destino da saída','Chegada no destino','Deslacre no destino','ID origem p/ CGE','Linha da viagem','Placa','Chegada CGE (viagem)','Deslacre CGE','Descarga CGE (bipou?)','Colaborador descarga','Hora descarga','Carregamento x descarga','Linha do tempo no CGE'].map(c => [c, c]);
const COLS = [['billcode', 'Remessa'], ['packageNumber', 'Pedidos'], ['scanName', 'Base mais recente'], ['operateType', 'Tipo da última operação'],
  ['operateUser', 'Operador'], ['operateTime', 'Horário da última operação'], ['_turno', 'Turno'], ['overType', 'Aging'], ['problemName', 'Pacote problemático'],
  ['abbreviation', 'Nome fantasia'], ['orderSourceName', 'Origem do pedido'], ['transfercode', 'Ordem de tarefa'], ['dispatchFinanceName', 'Regional destino'],
  ['receiverProvinceName', 'Estado destino'], ['dispatchNetworkName', 'Base de entrega']];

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
// A aba pode recarregar, travar ou cair numa página de erro NO MEIO de uma leitura longa (e o Chrome continua mostrando o
// endereço do JMS nela). Por isso: aba que falha ou não responde fica de lado por 5 minutos, tenta-se outra e, sem nenhuma
// boa, a consulta vai direto pela extensão. Nunca fica presa na mesma aba.
const abasRuins = new Map();
const PRAZO_ABA = 75000;
function comPrazo(promessa, ms, sinal) {
  return new Promise((ok, no) => {
    const fim = (f, v) => { clearTimeout(relogio); if (sinal) sinal.removeEventListener('abort', parar); f(v); };
    const relogio = setTimeout(() => fim(no, new Error('a aba do JMS não respondeu')), ms);
    const parar = () => fim(no, new C.Cancelado('Cancelado'));
    if (sinal) sinal.addEventListener('abort', parar, { once: true });
    promessa.then((v) => fim(ok, v), (e) => fim(no, e));
  });
}
async function fetchJms(url, init) {
  const { signal, ...ini } = init;
  if (signal && signal.aborted && signal.reason && signal.reason.name !== 'TimeoutError') throw new C.Cancelado('Cancelado');
  let tabs = [];
  try { tabs = await chrome.tabs.query({ url: 'https://jmsbr.jtjms-br.com/*' }); } catch (_) {}
  const boas = tabs.filter(t => !t.discarded && !(abasRuins.get(t.id) > Date.now()));
  for (const aba of boas.slice(0, 3)) {
    try {
      const saida = await comPrazo(chrome.scripting.executeScript({ target: { tabId: aba.id }, args: [url, ini], func: async (u, i) => {
        try { const r = await fetch(u, i); return { status: r.status, ok: r.ok, texto: await r.text() }; } catch (e) { return { erro: String(e) }; } } }), PRAZO_ABA, ctrl && ctrl.signal);
      const r = saida && saida[0] && saida[0].result;
      if (!r) throw new Error('sem resposta da aba do JMS');
      if (r.erro) throw new Error(r.erro);
      return { status: r.status, ok: r.ok, text: async () => r.texto, json: async () => JSON.parse(r.texto) };
    } catch (e) {
      if (e instanceof C.Cancelado) throw e;
      abasRuins.set(aba.id, Date.now() + 5 * 60000);
      log(`Uma aba do JMS parou de responder (${String(e.message || e).slice(0, 90)}). Continuando sem ela.`);
    }
  }
  // direto pela extensão; o prazo do pedido original pode ter vencido enquanto a aba não respondia
  const prazo = AbortSignal.timeout(60000);
  return fetch(url, Object.assign({}, ini, { signal: ctrl && ctrl.signal && AbortSignal.any ? AbortSignal.any([ctrl.signal, prazo]) : prazo }));
}
async function aprendidos() {
  const { aprendidos: a = {} } = await chrome.storage.session.get('aprendidos');
  return { recebimento: a[PATH_REC], expedicao: a[PATH_EXP], scan: a['/operatingplatform/scanRecordQuery/listPage'], viagem: a['/transportation/tmsShipment/page'] };
}

// Garante que o background já tenha aprendido os cabeçalhos que o site manda nesta consulta (routeName, routerNameList...).
// Se ainda não viu, abre/usa a tela de Monitoramento no JMS e aciona Detalhes > Consultar sozinho.
async function garantirCabecalhos() {
  if ((await aprendidos()).expedicao) return;
  log('Cabeçalhos do site ainda não vistos: acionando a tela de Monitoramento no JMS...');
  let tabs = await chrome.tabs.query({ url: 'https://jmsbr.jtjms-br.com/*' });
  let tab = tabs.find(t => /TrackRealTimeMonitoringNew/i.test(t.url || '')), abriu = false;
  if (!tab) {
    tab = await chrome.tabs.create({ url: URL_MONITOR, active: false }); abriu = true;
    for (let i = 0; i < 60; i++) { const t = await chrome.tabs.get(tab.id); if (t.status === 'complete') break; await sleep(500); }
    await sleep(6000); // a tela do JMS monta depois de carregar
  }
  const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: async () => {
    const vis = el => !!(el && el.offsetParent !== null && el.getClientRects().length);
    const sl = ms => new Promise(r => setTimeout(r, ms));
    let det = null; for (const el of document.querySelectorAll('div, span, a, li')) if ((el.textContent || '').trim() === 'Detalhes' && vis(el)) { det = el; break; }
    if (det) { det.click(); await sl(700); }
    let btn = null; for (const b of document.querySelectorAll('button')) if ((b.textContent || '').trim() === 'Consultar' && vis(b)) { btn = b; break; }
    if (!btn) return { ok: false, det: !!det };
    btn.click(); return { ok: true, det: !!det };
  } }).catch(e => [{ result: { ok: false, erro: String(e) } }]);
  const r = res && res.result || {};
  if (!r.ok) log(`Não achei o botão Consultar na tela (aba Detalhes: ${r.det ? 'ok' : 'não encontrada'}${r.erro ? '; ' + r.erro : ''}). Faça login no JMS e clique em Consultar na aba Detalhes uma vez.`);
  for (let i = 0; i < 40; i++) { await sleep(500); if ((await aprendidos()).expedicao) break; }
  if (abriu) { try { await chrome.tabs.remove(tab.id); } catch (_) {} }
  if ((await aprendidos()).expedicao) log('Cabeçalhos do site capturados.');
  else log('Não consegui capturar os cabeçalhos do site; vou tentar com os padrões.');
}

async function garantirCabecalhosVarr() {
  if ((await aprendidos()).recebimento) return;
  log('Cabeçalhos do relatório ainda não vistos: acionando a tela do relatório no JMS...');
  const tabs = await chrome.tabs.query({ url: 'https://jmsbr.jtjms-br.com/*' });
  let tab = tabs.find(t => /BuildSideLeakageNewNew/i.test(t.url || '')), abriu = false;
  if (!tab) {
    tab = await chrome.tabs.create({ url: URL_REC, active: false }); abriu = true;
    for (let i = 0; i < 60; i++) { const t = await chrome.tabs.get(tab.id); if (t.status === 'complete') break; await sleep(500); }
    await sleep(6000);
  }
  const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: async () => {
    const vis = el => !!(el && el.offsetParent !== null && el.getClientRects().length); const sl = ms => new Promise(r => setTimeout(r, ms));
    let det = null; for (const el of document.querySelectorAll('div, span, a, li')) if ((el.textContent || '').trim() === 'Detalhes' && vis(el)) { det = el; break; }
    if (det) { det.click(); await sl(700); }
    let btn = null; for (const b of document.querySelectorAll('button')) if ((b.textContent || '').trim() === 'Consultar' && vis(b)) { btn = b; break; }
    if (!btn) return { ok: false, det: !!det }; btn.click(); return { ok: true, det: !!det };
  } }).catch(e => [{ result: { ok: false, erro: String(e) } }]);
  const r = (res && res.result) || {};
  if (!r.ok) log('Não achei o botão Consultar no relatório. Abra o relatório no JMS, aba Detalhes, e clique em Consultar uma vez.');
  for (let i = 0; i < 40; i++) { await sleep(500); if ((await aprendidos()).recebimento) break; }
  if (abriu) { try { await chrome.tabs.remove(tab.id); } catch (_) {} }
  log((await aprendidos()).recebimento ? 'Cabeçalhos do relatório capturados.' : 'Não consegui capturar os cabeçalhos do site; vou tentar com os padrões.');
}

// ---------- análise pela viagem de saída (vale para D-2, varredura e lista) ----------
async function analisarViagens(flagged) {
  let cfg = {}; try { cfg = (await chrome.storage.local.get('cfg')).cfg || {};; if (cfg.base && /[\/:@]|\d+\.\d+\.\d+/.test(cfg.base)) delete cfg.base; /* o sorter guarda o endereço dele na mesma chave 'cfg' */ } catch (_) {}
  log(`Analisando a viagem de saída de ${flagged.length} remessas (histórico de bipes, sacas, carga, lacre e saída das viagens)...`);
  const det = await C.gerarExpDetalhe(token, flagged, { base: cfg.base, scanSite: cfg.scanSite, janelaDias: cfg.janela, signal: ctrl.signal, fetch: fetchJms, aprendidos: await aprendidos() }, { log, progresso });
  det.linhas.forEach(l => { l['Passagem no CGE'] = /Erro na consulta/i.test(l['Diagnóstico'] || '') ? 'Erro' : (/Sem passagem|Sem histórico/i.test(l['Diagnóstico'] || '') || l['Situação da saca'] === 'Sem passagem no CGE' ? 'Não' : 'Sim'); });
  dados.det = det; dados.viagens = true;
  const sem = det.linhas.filter(l => l['Remessa bipada no carregamento?'] === 'Não');
  log(`Viagem de saída: ${det.linhas.filter(l => l['Viagem de saída (usada)']).length} de ${det.linhas.length} remessas com viagem identificada · ${det.linhas.filter(l => /DEPOIS do lacre/.test(l['Remessa x janela da viagem'] || '')).length} prontas só depois do lacre · ${sem.length} sem bipe de carregamento.`);
}
function tentarAnalise(flagged) {
  return analisarViagens(flagged).catch(e => { if (e instanceof C.Cancelado || e instanceof C.TokenInvalido) throw e; dados.det = null; dados.viagens = false; log('Análise da viagem de saída falhou (' + e.message + '). A tabela mostra só os dados do relatório; o botão de detalhado tenta de novo.'); });
}

// ---------- EM QUAL CAMINHÃO SAIU (e onde se perdeu o bipe) ----------
let CAM = null, abaExp = 'vis';   // vis = painel visual · cam = por caminhão · lista = dados completos
const escH = s => String(s == null ? '' : s).replace(/[&<>"]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
const dhc = s => (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(s || '') ? s.slice(8, 10) + '/' + s.slice(5, 7) + ' ' + s.slice(11, 16) : s || '—');
async function rastrearCaminhao(remessas, historico) {
  CAM = null; $('expCaminhao').disabled = true; mostrarCaminhao();
  try {
    let cfg = {}; try { cfg = (await chrome.storage.local.get('cfg')).cfg || {};; if (cfg.base && /[\/:@]|\d+\.\d+\.\d+/.test(cfg.base)) delete cfg.base; /* o sorter guarda o endereço dele na mesma chave 'cfg' */ } catch (_) {}
    const base = cfg.base || C.CFG.BASE, baseCod = cfg.cge || C.CFG.CGE_COD;
    const ids = Array.from(new Set(remessas.map(x => String(x).trim().toUpperCase()).filter(Boolean)));
    log(`Procurando em qual caminhão saiu cada uma das ${ids.length} remessas (lê o que cada caminhão do CGE carregou)...`);
    const op = { signal: ctrl.signal, fetch: fetchJms, log, aprendidos: await aprendidos(), pausa: 0, esperas: [3, 8], scanSite: cfg.scanSite, janelaDias: cfg.janela || 30 };
    // o histórico já consultado pela análise é reaproveitado quando vem completo
    const hist = historico && historico.length && historico[0].billNo ? historico : null;
    const col = await ExpRota.coletar(C, token, op, ids, base, baseCod, { log, progresso, historico: hist });
    const planoDe = window.SAIDAX && SAIDAX.planoPacote ? SAIDAX.planoPacote : null;
    const linhas = ids.map(id => ExpRota.analisar(id, col.por.get(id) || [], col.viagens, base, planoDe));
    CAM = { linhas, resumo: ExpRota.resumir(linhas), lidas: col.lidas, falhas: col.falhas, quando: new Date() };
    const R = CAM.resumo;
    log(`Por caminhão: ${R.turnos.map(t => t.turno + ' ' + t.n).join(' · ')}${R.semTurno ? ' · sem turno ' + R.semTurno : ''} · ${linhas.filter(l => l.codigo === 'PROVA').length} provados.` + (col.falhas.length ? ` ${col.falhas.length} viagem(ns) com falha de leitura: o resultado pode mudar.` : ''));
    $('expCaminhao').disabled = false;
  } catch (e) {
    if (e instanceof C.Cancelado || e instanceof C.TokenInvalido) throw e;
    log('Não consegui rastrear o caminhão: ' + e.message);
    CAM = { erro: e.message };
  }
  mostrarCaminhao();
}
// Painel visual: só redesenha quando os dados ou o rastreio mudam, para não fechar a lista que a pessoa abriu
let visDe = '', visDados;
function mostrarVisual() {
  const v = abaExp === 'vis', chave = (CAM && CAM.quando ? CAM.quando.getTime() : '') + '|' + (dados && dados.det ? 'det' : '');
  $('faltaView').hidden = !v; $('faltaXlsx').disabled = !(dados && dados.flagged && dados.flagged.length) || !!ctrl;
  if (!v) { FALTAVIS.fechar(); return; }
  if (visDados !== dados || visDe !== chave) { visDados = dados; visDe = chave; FALTAVIS.mostrar($('faltaView'), dados && dados.flagged ? FALTA.expedicao(dados, CAM) : null); }
}
function mostrarCaminhao() {
  const el = $('camView'); if (!el) return;
  const tbl = document.querySelector('#saida .tbl'), lista = abaExp === 'lista';
  el.hidden = abaExp !== 'cam'; if (tbl) tbl.style.display = lista ? '' : 'none'; for (const k of ['kpis', 'filtro', 'rodape']) $(k).style.display = lista ? '' : 'none';
  for (const [id, a] of [['tabVis', 'vis'], ['tabCam', 'cam'], ['tabLista', 'lista']]) $(id).classList.toggle('on', abaExp === a);
  mostrarVisual();
  if (abaExp !== 'cam') return;
  if (!CAM) { el.innerHTML = '<div class="xrvazio">Use <b>Gerar sem bipe expedição</b> (ou cole as remessas). No fim aparece, para cada pacote: o turno e o caminhão em que saiu, o último ponto no CGE e como se sabe.</div>'; return; }
  if (CAM.erro) { el.innerHTML = '<div class="xrvazio">Não consegui rastrear o caminhão: ' + escH(CAM.erro) + '</div>'; return; }
  const R = CAM.resumo, L = CAM.linhas, n = c => L.filter(l => l.codigo === c).length;
  const prov = n('UNICO') + n('DESTINO') + n('PRIMEIRO');
  const k = (r, v, s, c) => `<div class="xrk ${c || ''}"><span>${r}</span><b>${v}</b><em>${s}</em></div>`;
  const cor = c => (c === 'PROVA' ? 'ok' : c === 'NO_CGE' || c === 'NAO' || c === 'BIPADO' || c === 'SEM_CGE' || c === 'SEM_HIST' ? 'no' : 'meio');
  const mx = Math.max(1, ...R.turnos.map(t => t.n));
  const turnos = R.turnos.map(t => `<div class="xrt"><b class="t${t.turno}">${t.turno}</b><i><u class="ok" style="width:${100 * t.provados / mx}%"></u><u class="meio" style="width:${100 * t.provaveis / mx}%"></u><u class="no" style="width:${100 * t.semSaida / mx}%"></u></i><strong>${t.n}</strong></div>`).join('');
  const cams = R.caminhoes.map(c => `<tr><td><b>${escH(c.id)}</b></td><td>${escH(c.rota)}</td><td><b class="xrtg t${c.turno}">${c.turno}</b></td><td>${dhc(c.cargaIni)} → ${dhc(c.cargaFim)}</td><td><b>${dhc(c.saida)}</b><small>${escH(c.saidaFonte)}</small></td><td><b>${c.pacotes.length}</b></td><td>${c.provados}</td></tr>`).join('');
  const linha = l => {
    const v = l.levou, p = l.previsto;
    return `<tr><td><b>${escH(l.remessa)}</b><small>${escH(l.destino)}</small></td>
      <td>${l.turnoCaminhao ? `<b class="xrtg g t${l.turnoCaminhao}">${l.turnoCaminhao}</b><small>${l.codigo === 'NO_CGE' ? 'não saiu: turno de quando deveria' : l.turnoCerto ? 'turno certo' : 'pode ser ' + escH(l.turnosPossiveis)}</small>` : '—'}</td>
      <td>${v ? `<b>${escH(v.id)}</b><small>${escH(v.rota)} · saiu ${dhc(v.saida)}</small>` : l.codigo === 'NO_CGE' ? `<span class="xrmu">não saiu</span><small>${p ? 'deveria ir no ' + escH(p.id) + ' (' + dhc(p.saida) + ')' : 'sem caminhão da rota lido depois do último bipe'}</small>` : '—'}</td>
      <td><b>${escH(l.ultimoTipo || '—')}</b><small>${dhc(l.ultimoHora)} · ${escH(l.ultimoTurno || '')}${l.saca ? ' · saca ' + escH(l.saca) : ''}</small></td>
      <td><span class="xrsit ${cor(l.codigo)}">${escH(l.situacao)}</span><small>${escH(l.comoSoube || '')}</small>${l.alertas ? `<small class="xral">⚠ ${escH(l.alertas)}</small>` : ''}</td></tr>`;
  };
  el.innerHTML = `${CAM.falhas.length ? `<div class="xraviso"><b>${CAM.falhas.length} viagem(ns) não foram lidas por completo:</b> o resultado pode mudar. ${escH(CAM.falhas.slice(0, 3).join(' | '))}</div>` : ''}
    <div class="xrks">${k('Remessas', L.length, CAM.lidas + ' caminhões do CGE conferidos', '')}${k('Provado', n('PROVA'), 'visto fora na viagem que saiu do CGE', 'ok')}${k('Provável', prov, 'pela rota e janela de carregamento', 'meio')}${k('Sem saída', n('NO_CGE'), 'nunca visto fora do CGE', 'no')}${k('Não identificado / outros', L.length - n('PROVA') - prov - n('NO_CGE'), 'ver situação na lista', '')}</div>
    <div class="xrduo"><section><h3>Em qual turno o caminhão saiu</h3>${turnos}<p class="xrleg"><span><i class="ok"></i>provado</span><span><i class="meio"></i>provável</span><span><i class="no"></i>sem saída (turno de quando deveria)</span></p></section>
    <section><h3>Caminhões que levaram sem o bipe</h3><div class="xrrol"><table><thead><tr><th>Viagem</th><th>Rota</th><th>Turno</th><th>Carregamento</th><th>Saída</th><th>Pacotes</th><th>Provados</th></tr></thead><tbody>${cams || '<tr><td colspan="7">Nenhum caminhão identificado.</td></tr>'}</tbody></table></div></section></div>
    <section><h3>Pacote a pacote</h3><div class="xrrol alto"><table><thead><tr><th>Remessa / destino</th><th>Turno do caminhão</th><th>Caminhão</th><th>Onde se perdeu (último bipe no CGE)</th><th>Como se sabe</th></tr></thead><tbody>${L.slice(0, limCam).map(linha).join('')}</tbody></table>${L.length > limCam ? `<button type="button" class="ghost" data-maiscam="1">Mostrar mais pacotes (${limCam} de ${L.length}; as planilhas levam todos)</button>` : ''}</div></section>`;
}
$('tabVis').onclick = () => { abaExp = 'vis'; mostrarCaminhao(); };
$('tabCam').onclick = () => { abaExp = 'cam'; mostrarCaminhao(); };
$('tabLista').onclick = () => { abaExp = 'lista'; mostrarCaminhao(); if (listaPendente && dados) desenhar(); };
$('faltaXlsx').onclick = async () => {
  if (!dados || !dados.flagged || !dados.flagged.length) return;
  $('faltaXlsx').disabled = true;
  try {
    status('Montando a planilha visual...');
    const per = (dados.fonte === 'lista' ? 'remessas informadas' : dados.fonte === 'varr' ? 'varredura de ' + X.toBR(dados.tgt) : 'data-alvo D-2 ' + X.toBR(dados.tgt)) + (CAM && CAM.falhas && CAM.falhas.length ? ' · rastreio INCOMPLETO' : '');
    const { buf } = await FALTAXLSX.gerar(ExcelJS, JSZip, FALTA.expedicao(dados, CAM), { quando: new Date().toLocaleString('pt-BR'), periodo: per });
    const nome = 'Sem_Bipe_Expedicao_Painel_' + dados.tgt.replace(/-/g, '') + '.xlsx';
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); a.download = nome; a.click();
    status('Planilha ' + nome + ' exportada.'); log('Exportado: ' + nome);
  } catch (e) { status('Não consegui exportar: ' + e.message, true); log('ERRO export: ' + e.message); }
  $('faltaXlsx').disabled = false;
};
$('expCaminhao').onclick = async () => {
  if (!CAM || !CAM.linhas) return;
  try {
    const wb = ExpRota.planilha(ExcelJS, CAM.linhas, 'gerado em ' + CAM.quando.toLocaleString('pt-BR') + (CAM.falhas.length ? ' · INCOMPLETO' : ''));
    const nome = 'Sem_Bipe_Por_Caminhao_' + CAM.quando.toISOString().slice(0, 10).replace(/-/g, '') + (CAM.falhas.length ? '_INCOMPLETO' : '') + '.xlsx';
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); a.download = nome; a.click(); status('Planilha ' + nome + ' exportada.');
  } catch (e) { status('Não consegui exportar: ' + e.message, true); }
};
setTimeout(mostrarCaminhao, 0);

// ---------- execução ----------
$('expGerar').onclick = async () => {
  await lerToken();
  if (!token) return alert('Sem token. Abra o JMS (e navegue em alguma tela) e clique em Atualizar.');
  if ($('expFonte').value === 'varr') return gerarVarredura();
  if ($('expFonte').value === 'lista') return gerarLista();
  COLSV = false;
  const tgt = $('expTgt').value, ref = $('expRef').value, ped = Number($('expPed').value) || null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tgt)) return alert('Informe a data-alvo (D-2).');
  try { await chrome.storage.local.set({ expCfg: { ped } }); } catch (_) {}
  try { await chrome.runtime.sendMessage({ tipo: 'regras' }); } catch (_) {}
  ctrl = new AbortController(); $('expGerar').disabled = true; $('expCancelar').disabled = false; $('expExportar').disabled = true; $('expDetalhado').disabled = true; $('log').textContent = '';
  progresso(0.02, 'Iniciando...');
  try {
    await garantirCabecalhos();
    progresso(0.1, 'Baixando pedidos sem movimentação...');
    const api = new C.ExpedicaoApi(token, { aprendidos: await aprendidos(), signal: ctrl.signal, fetch: fetchJms, log });
    const regs = await api.loteCompleto(null, r => String(r.billcode));
    const vistos = new Set(), unicos = [];
    regs.forEach(r => { if (!vistos.has(r.billcode)) { vistos.add(r.billcode); unicos.push(r); } });
    log(`${unicos.length} remessas lidas (total informado pelo JMS: ${api.total}).`);
    if (api.total && unicos.length !== api.total) log('Aviso: a quantidade lida difere do total do JMS (os dados mudaram durante a leitura).');
    const flagged = unicos.filter(r => X.isFlagged(r, tgt));
    flagged.forEach(r => { r._turno = X.turnoOf(X.parseTime(r.operateTime)); });
    dados = { records: unicos, flagged, tgt, ref, ped, refresh: new Date() };
    const byT = { 'Turno 1': 0, 'Turno 2': 0, 'Turno 3': 0 }; flagged.forEach(r => byT[r._turno]++);
    log(`Sem bipe na expedição em ${X.toBR(tgt)}: ${flagged.length} (T1 ${byT['Turno 1']} · T2 ${byT['Turno 2']} · T3 ${byT['Turno 3']}).`);
    if (flagged.length) await tentarAnalise(flagged);
    if (flagged.length) await rastrearCaminhao(flagged.map(r => r.billcode), dados.det && dados.det.historico);
    progresso(1, 'Concluído! Gerando a planilha detalhada...'); $('expExportar').disabled = false; $('expDetalhado').disabled = !flagged.length; ord = { col: null, dir: 1 }; desenhar();
    if (flagged.length) await exportarDetalhado(true);
  } catch (e) {
    if (e instanceof C.Cancelado) { status('Cancelado pelo usuário.'); log('Processo cancelado.'); }
    else if (e instanceof C.TokenInvalido) { status('Token inválido ou expirado.', true); log('Token recusado: ' + e.message); alert('O JMS recusou o token.\nMotivo: ' + e.message + '\n\nRecarregue (F5) a aba do JMS, clique em Atualizar aqui e tente de novo.'); }
    else { status('Erro no processamento.', true); log('ERRO: ' + e.message); alert(e.message); }
  } finally { $('expGerar').disabled = false; $('expCancelar').disabled = true; ctrl = null; mostrarCaminhao(); }
};

// ---------- remessas específicas: busca direto no JMS o histórico de cada uma ----------
async function gerarLista() {
  const rem = C.parseLista($('expLista').value);
  if (!rem.length) return alert('Cole pelo menos uma remessa.');
  let cfg = {}; try { cfg = (await chrome.storage.local.get('cfg')).cfg || {};; if (cfg.base && /[\/:@]|\d+\.\d+\.\d+/.test(cfg.base)) delete cfg.base; /* o sorter guarda o endereço dele na mesma chave 'cfg' */ } catch (_) {}
  try { await chrome.runtime.sendMessage({ tipo: 'regras' }); } catch (_) {}
  ctrl = new AbortController(); $('expGerar').disabled = true; $('expCancelar').disabled = false; $('expDetalhado').disabled = true; $('log').textContent = '';
  progresso(0.02, 'Iniciando...');
  try {
    log(`${rem.length} remessas informadas. Buscando o histórico de bipes de cada uma no JMS...`);
    const stubs = rem.map(b => ({ billcode: b }));
    const det = await C.gerarExpDetalhe(token, stubs, { base: cfg.base, scanSite: cfg.scanSite, janelaDias: cfg.janela, signal: ctrl.signal, fetch: fetchJms, aprendidos: await aprendidos() }, { log, progresso });
    const hoje = new Date(), iso = hoje.getFullYear() + '-' + String(hoje.getMonth() + 1).padStart(2, '0') + '-' + String(hoje.getDate()).padStart(2, '0');
    det.linhas.forEach(l => {
      l['Passagem no CGE'] = /Erro na consulta/i.test(l['Diagnóstico'] || '') ? 'Erro' : (/Sem passagem|Sem histórico/i.test(l['Diagnóstico'] || '') || l['Situação da saca'] === 'Sem passagem no CGE' ? 'Não' : 'Sim');
      l._turno = l['Turno descarga'] || l['Turno ensacamento'] || '';
    });
    // ordem da lista colada
    const pos = new Map(rem.map((r, i) => [r, i])); det.linhas.sort((a, b) => (pos.get(a['Remessa']) ?? 1e9) - (pos.get(b['Remessa']) ?? 1e9));
    COLSV = 'lista';
    dados = { fonte: 'lista', records: stubs, flagged: det.linhas, tgt: iso, ref: iso, ped: null, refresh: new Date(), det, pedidas: rem.length, falhas: det.falhas ? det.falhas.size : 0 };
    const n = det.linhas.length, sem = det.linhas.filter(l => l['Passagem no CGE'] === 'Sim' && l['Remessa bipada no carregamento?'] === 'Não').length;
    log(`Concluído: ${n} remessas · ${det.linhas.filter(l => l['Passagem no CGE'] === 'Sim').length} passaram pelo CGE · ${sem} sem bipe de carregamento na expedição.` + (dados.falhas ? ` ${dados.falhas} com erro na consulta.` : ''));
    await rastrearCaminhao(rem, det.historico);
    progresso(1, 'Concluído! Gerando a planilha detalhada...'); $('expDetalhado').disabled = false; ord = { col: null, dir: 1 }; desenhar();
    await exportarDetalhado(true);
  } catch (e) {
    if (e instanceof C.Cancelado) { status('Cancelado pelo usuário.'); log('Processo cancelado.'); }
    else if (e instanceof C.TokenInvalido) { status('Token inválido ou expirado.', true); log('Token recusado: ' + e.message); alert('O JMS recusou o token.\nMotivo: ' + e.message + '\n\nRecarregue (F5) a aba do JMS, clique em Atualizar aqui e tente de novo.'); }
    else { status('Erro no processamento.', true); log('ERRO: ' + e.message); alert(e.message); }
  } finally { $('expGerar').disabled = false; $('expCancelar').disabled = true; ctrl = null; mostrarCaminhao(); }
}
async function gerarVarredura() {
  const dia = $('expDia').value;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) return alert('Informe o dia considerado.');
  let cfg = {}; try { cfg = (await chrome.storage.local.get('cfg')).cfg || {};; if (cfg.base && /[\/:@]|\d+\.\d+\.\d+/.test(cfg.base)) delete cfg.base; /* o sorter guarda o endereço dele na mesma chave 'cfg' */ } catch (_) {}
  try { await chrome.runtime.sendMessage({ tipo: 'regras' }); } catch (_) {}
  ctrl = new AbortController(); $('expGerar').disabled = true; $('expCancelar').disabled = false; $('expExportar').disabled = true; $('expDetalhado').disabled = true; $('log').textContent = '';
  progresso(0.02, 'Iniciando...');
  try {
    await garantirCabecalhosVarr();
    progresso(0.1, 'Lendo o relatório de varredura do JMS...');
    const nDias = Math.max(1, Number($('expDias') && $('expDias').value) || 1), vistos = new Set(), unicos = [], porDia = [], coletas = [];
    for (let k = 0; k < nDias; k++) {
      const d = new Date(dia + 'T12:00:00'); d.setDate(d.getDate() - k);
      const di = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      progresso(0.1 + 0.2 * (k / nDias), `Lendo o relatório de varredura de ${di} (${k + 1}/${nDias})...`);
      const api = new C.RecebimentoApi(token, { aprendidos: { recebimento: (await aprendidos()).recebimento }, signal: ctrl.signal, fetch: fetchJms, log, ini: di + ' 00:00:00', fim: di + ' 23:59:59', centro: cfg.cge });
      const { regs, coleta } = await api.dia(di);
      coletas.push(coleta);
      let novos = 0;
      regs.forEach(r => { if (!vistos.has(r.billcode)) { vistos.add(r.billcode); r._diaRel = di; unicos.push(r); novos++; } });
      porDia.push(`${di}: ${regs.length} de ${coleta.total} linhas, ${novos} novas; expedição ${coleta.exp}${coleta.confere === true ? ' (igual ao oficial)' : coleta.confere === false ? ' (oficial do JMS: ' + coleta.oficial.exp + ' — NÃO BATEU)' : ' (sem total oficial)'}`);
      if (!regs.length) log(`O relatório de ${di} veio vazio. O JMS só fecha o relatório no dia seguinte; para o dia de hoje use ontem ou antes.`);
    }
    log('Relatório por dia: ' + porDia.join(' · '));
    const flagged = unicos.filter(C.naoBipadoExpedicao);
    const semRec = unicos.filter(C.semBipeRecebimento).length;
    flagged.forEach(r => { r._turno = X.turnoOf(X.parseTime(r.unloadArriveTime)); });
    COLSV = true;
    dados = { fonte: 'varr', records: unicos, flagged, tgt: dia, ref: dia, ped: null, refresh: new Date(), semRec, coletas };
    log(`${unicos.length} remessas únicas no relatório (${nDias} dia(s) até ${dia}): ${flagged.length} não bipados na expedição e ${semRec} sem bipe no recebimento.`);
    const dd = {}; flagged.forEach(r => { const d = String(r.unloadArriveTime).slice(0, 10); dd[d] = (dd[d] || 0) + 1; });
    log('Dia da descarga dessas remessas: ' + Object.entries(dd).map(([d, n]) => d + ' (' + n + ')').join(', ') + '. O relatório considera o dia da consulta, não o da descarga.');
    if (flagged.length) await tentarAnalise(flagged);
    if (flagged.length) await rastrearCaminhao(flagged.map(r => r.billcode), dados.det && dados.det.historico);
    progresso(1, 'Concluído! Gerando a planilha detalhada...'); $('expDetalhado').disabled = !flagged.length; ord = { col: null, dir: 1 }; desenhar();
    if (flagged.length) await exportarDetalhado(true);
  } catch (e) {
    if (e instanceof C.Cancelado) { status('Cancelado pelo usuário.'); log('Processo cancelado.'); }
    else if (e instanceof C.TokenInvalido) { status('Token inválido ou expirado.', true); log('Token recusado: ' + e.message); alert('O JMS recusou o token.\nMotivo: ' + e.message + '\n\nRecarregue (F5) a aba do JMS, clique em Atualizar aqui e tente de novo.'); }
    else { status('Erro no processamento.', true); log('ERRO: ' + e.message); alert(e.message); }
  } finally { $('expGerar').disabled = false; $('expCancelar').disabled = true; ctrl = null; mostrarCaminhao(); }
}
$('expCancelar').onclick = () => { if (ctrl) { ctrl.abort(); status('Cancelando...'); } };

// ---------- tabela ----------
const BLOCO_LISTA = 300, BLOCO_CAM = 200;
let limLista = BLOCO_LISTA, limCam = BLOCO_CAM, listaPendente = true, esperaFiltro = 0;
$('filtro').addEventListener('input', () => { clearTimeout(esperaFiltro); esperaFiltro = setTimeout(() => { limLista = BLOCO_LISTA; desenhar(); }, 250); });
$('rodape').addEventListener('click', e => { if (e.target.closest('[data-mais]')) { limLista += BLOCO_LISTA * 3; desenhar(); } });
$('camView').addEventListener('click', e => { if (e.target.closest('[data-maiscam]')) { limCam += BLOCO_CAM * 3; mostrarCaminhao(); } });
function desenhar() {
  const T = $('tabela'), th = T.tHead, tb = T.tBodies[0]; th.innerHTML = ''; tb.innerHTML = '';
  if (!dados) { $('kpis').innerHTML = ''; return; }
  const l = dados.flagged, byT = { 'Turno 1': 0, 'Turno 2': 0, 'Turno 3': 0 }; l.forEach(r => byT[r._turno]++);
  const sh = dados.fonte !== 'd2' ? null : X.turnoShares(l), pc = t => (sh[t].pctGestor * 100).toFixed(2).replace('.', ',') + '%';
  if (dados.fonte === 'lista') {
    const pass = l.filter(r => r['Passagem no CGE'] === 'Sim'), semB = pass.filter(r => r['Remessa bipada no carregamento?'] === 'Não'), dsc = pass.filter(r => r['Descarga CGE (bipou?)'] === 'Sim');
    const vg = {}; semB.forEach(r => { const k = r['Viagem de saída (usada)'] || '(sem viagem)'; vg[k] = (vg[k] || 0) + 1; }); const top = Object.entries(vg).filter(x => x[0] !== '(sem viagem)').sort((a, b) => b[1] - a[1])[0];
    const kv = [['Remessas consultadas', l.length], ['Passaram pelo CGE', pass.length], ['Sem bipe na expedição', semB.length], ['Viagem de saída identificada', semB.filter(r => r['Viagem de saída (usada)']).length],
      ['Pronta só depois do lacre', semB.filter(r => /DEPOIS do lacre/.test(r['Remessa x janela da viagem'] || '')).length], ['Pronta antes/durante a carga', semB.filter(r => /ANTES|DURANTE/.test(r['Remessa x janela da viagem'] || '')).length],
      ['Sem viagem de saída', semB.filter(r => !r['Viagem de saída (usada)']).length], ['Sem passagem / sem histórico', l.filter(r => r['Passagem no CGE'] === 'Não').length], ['Erro na consulta', dados.falhas], ['Viagem com mais remessas', top ? top[1] + ' · ' + top[0] : '—']];
    $('kpis').innerHTML = kv.map(([n, v]) => `<div class="kpi"><b>${v}</b><span>${n}</span></div>`).join('');
  } else if (dados.fonte === 'varr') {
    const un = {}, vi = {}; l.forEach(r => { un[r.unloadPackageEmp || '(sem)'] = (un[r.unloadPackageEmp || '(sem)'] || 0) + 1; vi[r.arriveOrder || '(sem)'] = (vi[r.arriveOrder || '(sem)'] || 0) + 1; });
    const top = Object.entries(un).sort((a, b) => b[1] - a[1])[0];
    const kv = [['Não bipados na expedição', l.length], ['Sem bipe no recebimento (fora desta lista)', dados.semRec], ['Turno 1', byT['Turno 1']], ['Turno 2', byT['Turno 2']], ['Turno 3', byT['Turno 3']], ['Viagens recebidas', Object.keys(vi).length], ['Colaboradores de descarga', Object.keys(un).length], ['Maior concentração', top ? top[1] + ' · ' + top[0] : '—']];
    $('kpis').innerHTML = kv.map(([n, v]) => `<div class="kpi"><b>${v}</b><span>${n}</span></div>`).join('');
  } else {
  const k = [['Sem bipe na expedição', l.length], ['Turno 1 · ' + pc('Turno 1'), byT['Turno 1']], ['Turno 2 · ' + pc('Turno 2'), byT['Turno 2']], ['Turno 3 · ' + pc('Turno 3'), byT['Turno 3']], ['Pedidos lidos', dados.records.length]];
  if (dados.ped) k.push(['% s/ pedidos recebidos', (l.length / dados.ped * 100).toFixed(2).replace('.', ',') + '%']);
  $('kpis').innerHTML = k.map(([n, v]) => `<div class="kpi"><b>${v}</b><span>${n}</span></div>`).join('');
  }
  const V = !!(dados.viagens && dados.det && dados.fonte !== 'lista');
  if (V) {
    const dl = dados.det.linhas, semB = dl.filter(r => r['Remessa bipada no carregamento?'] === 'Não'), vg = {};
    semB.forEach(r => { const k = r['Viagem de saída (usada)']; if (k) vg[k] = (vg[k] || 0) + 1; });
    const top = Object.entries(vg).sort((a, b) => b[1] - a[1])[0];
    const kv = [['Viagem de saída identificada', dl.filter(r => r['Viagem de saída (usada)']).length], ['Pronta só depois do lacre', dl.filter(r => /DEPOIS do lacre/.test(r['Remessa x janela da viagem'] || '')).length],
      ['Pronta antes/durante a carga', dl.filter(r => /ANTES|DURANTE/.test(r['Remessa x janela da viagem'] || '')).length], ['Sem viagem de saída', dl.filter(r => !r['Viagem de saída (usada)']).length],
      ['Viagem com mais remessas', top ? top[1] + ' · ' + top[0] : '—']];
    const tr = n => dl.filter(r => r['Turno última movimentação'] === n).length, hist = dl.filter(r => r['Fonte da última movimentação'] === 'Histórico de bipes (JMS)').length;
    kv.unshift(['Último bipe real · Turno 1', tr('Turno 1')], ['Último bipe real · Turno 2', tr('Turno 2')], ['Último bipe real · Turno 3', tr('Turno 3')], ['Com histórico de bipes no JMS', hist + ' de ' + dl.length], ['Histórico ≠ relatório', dl.filter(r => /mais novo/.test(r['Histórico x relatório'] || '')).length]);
    $('kpis').innerHTML = [...$('kpis').querySelectorAll('.kpi')].filter(e => !/Maior concentração|Colaboradores de descarga|Viagens recebidas/.test(e.textContent)).map(e => e.outerHTML).join('') + kv.map(([n, v]) => `<div class="kpi"><b>${v}</b><span>${n}</span></div>`).join('');
  }
  // a lista completa só é montada com a aba aberta: montar escondida travava a tela
  listaPendente = abaExp !== 'lista';
  if (listaPendente) { $('rodape').textContent = ''; return; }
  let rows = V ? dados.det.linhas : l;
  const f = $('filtro').value.trim().toLowerCase();
  const CL = V || COLSV === 'lista' ? COLS_L : COLSV ? COLS_V : COLS;
  if (f) rows = rows.filter(r => CL.some(([c]) => String(r[c] ?? '').toLowerCase().includes(f)));
  if (ord.col) rows = [...rows].sort((a, b) => String(a[ord.col] ?? '').localeCompare(String(b[ord.col] ?? ''), 'pt-BR', { numeric: true }) * ord.dir);
  const tr = document.createElement('tr');
  CL.forEach(([c, t]) => { const h = document.createElement('th'); h.textContent = t + (ord.col === c ? (ord.dir > 0 ? ' ▲' : ' ▼') : '');
    h.onclick = () => { ord = { col: c, dir: ord.col === c ? -ord.dir : 1 }; desenhar(); }; tr.appendChild(h); });
  th.appendChild(tr);
  const LIM = limLista, frag = document.createDocumentFragment();
  rows.slice(0, LIM).forEach(r => { const x = document.createElement('tr'); CL.forEach(([c]) => { const d = document.createElement('td'); d.textContent = r[c] ?? ''; x.appendChild(d); }); frag.appendChild(x); });
  tb.appendChild(frag);
  $('rodape').textContent = `${rows.length} linhas` + (rows.length > LIM ? ` (mostrando ${LIM}; a exportação leva todas)` : '') +
    (dados.fonte === 'lista' ? ` · ${dados.pedidas} remessas informadas` : dados.fonte === 'varr' ? ` · relatório de varredura de ${X.toBR(dados.tgt)}` : ` · data-alvo D-2 = ${X.toBR(dados.tgt)}`);
  if (rows.length > LIM) { const m = document.createElement('button'); m.type = 'button'; m.className = 'ghost'; m.dataset.mais = '1'; m.textContent = 'Mostrar mais linhas'; $('rodape').append(' ', m); }
}

// ---------- exportação ----------
$('expExportar').onclick = async () => {
  if (!dados) return;
  try {
    const out = X.buildWorkbook(ExcelJS, dados.records, { targetISO: dados.tgt, refISO: dados.ref, pedidosRecebidos: dados.ped,
      refreshTime: '', generatedAtText: dados.refresh.toLocaleString('pt-BR') });
    const buf = await out.wb.xlsx.writeBuffer();
    const nome = 'Sem_Bipe_Expedicao_D-2_' + dados.tgt.replace(/-/g, '') + '.xlsx';
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    a.download = nome; a.click(); status('Planilha ' + nome + ' exportada.'); log('Exportado: ' + nome + ' (' + out.flaggedCount + ' remessas).');
  } catch (e) { status('Não consegui exportar: ' + e.message, true); log('ERRO export: ' + e.message); }
};

// ---------- exportação detalhada (histórico por remessa + resumo com tabelas e gráficos) ----------
// O Excel é montado em outra linha de execução (expworker.js): a tela e as outras abas da extensão não travam. Cancelar encerra na hora.
const HIST_CAMPOS = ['billNo', 'scanDate', 'scanType', 'inputDept', 'scanEmp', 'belongNo', 'transferCode', 'upOrNextStation'];
function montarForaDaTela(det, opts, sinal) {
  return new Promise((resolve, reject) => {
    const w = new Worker('expworker.js');
    const fim = () => { w.terminate(); if (sinal) sinal.removeEventListener('abort', parar); };
    const parar = () => { fim(); reject(new C.Cancelado('Cancelado')); };
    if (sinal) { if (sinal.aborted) return parar(); sinal.addEventListener('abort', parar); }
    w.onmessage = e => { const m = e.data; if (m.passo) { status('Planilha detalhada: ' + m.passo + '... (a tela continua liberada)'); return; } fim(); m.ok ? resolve(m) : reject(new Error('planilha detalhada: ' + m.erro)); };
    w.onerror = e => { fim(); reject(new Error('não consegui montar a planilha detalhada (' + (e.message || 'o gerador parou, provavelmente por falta de memória: gere com menos dias') + ')')); };
    // só os campos que a planilha usa seguem para o gerador
    w.postMessage({ linhas: det.linhas, historico: det.historico.map(h => { const o = {}; for (const k of HIST_CAMPOS) o[k] = h[k]; return o; }), opts });
  });
}
async function exportarDetalhado(auto) {
  if (!dados || !dados.flagged.length) return;
  await lerToken();
  if (!token) return alert('Sem token. Abra o JMS (e navegue em alguma tela) e clique em Atualizar.');
  let cfg = {}; try { cfg = (await chrome.storage.local.get('cfg')).cfg || {};; if (cfg.base && /[\/:@]|\d+\.\d+\.\d+/.test(cfg.base)) delete cfg.base; /* o sorter guarda o endereço dele na mesma chave 'cfg' */ } catch (_) {}
  const proprio = !ctrl; if (proprio) ctrl = new AbortController(); $('expGerar').disabled = true; $('expDetalhado').disabled = true; $('expCancelar').disabled = false;
  try {
    log(dados.det ? 'Usando o histórico já consultado...' : `Detalhando ${dados.flagged.length} remessas (histórico de bipes e viagens)...`);
    const det = dados.det || await C.gerarExpDetalhe(token, dados.flagged, { base: cfg.base, scanSite: cfg.scanSite, janelaDias: cfg.janela, signal: ctrl.signal, fetch: fetchJms, aprendidos: await aprendidos() }, { log, progresso });
    if (det.falhas && det.falhas.size) log(`${det.falhas.size} remessas ficaram como "Erro na consulta".`);
    status('Montando a planilha (' + det.linhas.length + ' remessas)...'); progresso(0.99, 'Montando a planilha...');
    log(`Montando a planilha: ${det.linhas.length.toLocaleString('pt-BR')} remessas e ${det.historico.length.toLocaleString('pt-BR')} bipes. A tela continua liberada enquanto isso.`);
    const out = await montarForaDaTela(det, { targetISO: dados.tgt, pedidosRecebidos: dados.ped, fonte: dados.fonte, generatedAtText: new Date().toLocaleString('pt-BR') }, ctrl.signal);
    const buf = out.buf;
    const nome = (dados.fonte === 'lista' ? 'Remessas_Especificas_Detalhado_' : dados.fonte === 'varr' ? 'Sem_Bipe_Expedicao_Varredura_Detalhado_' : 'Sem_Bipe_Expedicao_Detalhado_D-2_') + dados.tgt.replace(/-/g, '') + '.xlsx';
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    a.download = nome; a.click(); status('Planilha ' + nome + (auto ? ' baixada automaticamente.' : ' exportada.')); log('Exportado: ' + nome + ' (' + out.count + ' remessas, ' + det.historico.length + ' bipes).');
  } catch (e) {
    if (e instanceof C.Cancelado) { status('Cancelado pelo usuário.'); log('Processo cancelado.'); }
    else if (e instanceof C.TokenInvalido) { status('Token inválido ou expirado.', true); log('Token recusado: ' + e.message); alert('O JMS recusou o token.\nMotivo: ' + e.message + '\n\nRecarregue (F5) a aba do JMS, clique em Atualizar aqui e tente de novo.'); }
    else { status('Erro ao detalhar.', true); log('ERRO: ' + e.message); alert(e.message); }
  } finally { $('expGerar').disabled = false; $('expDetalhado').disabled = false; if (proprio) { $('expCancelar').disabled = true; ctrl = null; } }
}
$('expDetalhado').onclick = () => exportarDetalhado(false);


// ---------- início ----------
(async () => {
  const d = X.defaultDates(new Date()); $('expRef').value = d.refISO; $('expTgt').value = d.targetISO;
  { const y = new Date(Date.now() - 86400000); $('expDia').value = y.getFullYear() + '-' + String(y.getMonth() + 1).padStart(2, '0') + '-' + String(y.getDate()).padStart(2, '0'); }
  const troca = () => { const f = $('expFonte').value, v = f === 'varr', L = f === 'lista'; $('secD2').style.display = f === 'd2' ? '' : 'none'; $('secLista').style.display = L ? '' : 'none'; $('expDia').style.display = v ? '' : 'none'; $('lbDia').style.display = v ? '' : 'none'; $('expDias').style.display = v ? '' : 'none'; $('lbDias').style.display = v ? '' : 'none'; $('hintVarr').style.display = v ? '' : 'none'; $('expExportar').style.display = f === 'd2' ? '' : 'none'; $('expGerar').textContent = L ? 'Buscar remessas' : 'Gerar sem bipe expedição'; }; $('expFonte').addEventListener('change', troca); troca();
  $('expRef').addEventListener('change', function () { if (this.value) $('expTgt').value = X.addDaysISO(this.value, -2); });
  try { const { expCfg } = await chrome.storage.local.get('expCfg'); if (expCfg && expCfg.ped) $('expPed').value = expCfg.ped; } catch (_) {}
  $('expLista').addEventListener('input', () => { $('expListaQtd').textContent = C.parseLista($('expLista').value).length + ' remessas'; });
  $('expListaLimpar').onclick = e => { e.preventDefault(); $('expLista').value = ''; $('expListaQtd').textContent = '0 remessas'; };
  $('expListaArq').onchange = async e => { const f = e.target.files[0]; if (!f) return; $('expLista').value = await f.text(); $('expLista').dispatchEvent(new Event('input')); e.target.value = ''; };
  lerToken();
})();
