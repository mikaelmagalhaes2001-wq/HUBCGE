'use strict';
/* Módulo "Atraso SC→SC": lê o relatório "Taxa de expedição no prazo SC->SC (Novo)" do JMS (aba Detalhes), cruza cada remessa fora do prazo
   com as viagens de chegada e de saída (transporte) e entrega causa, janela perdida, turno e justificativa, com planilha completa. */
const $ = id => document.getElementById(id);
const C = Core, J = JMSX, X = SCSC;
let ctrl = null, token = '', dados = null, aba = 0, pag = 0;
const PATH_SCSC = '/businessindicator/bigdataReport/detail/departure_transport_timely_rate_verification';
const URL_RELATORIO = 'https://jmsbr.jtjms-br.com/app/businessIndicatorIndex/OutboundTransshipmentNew?title=Taxa%20de%20expedi%C3%A7%C3%A3o%20no%20prazo%20SC-%3ESC%28Novo%29&moduleCode=&fineUrl=';
const log = m => { const p = $('log'); p.textContent += `[${new Date().toLocaleTimeString('pt-BR')}] ${m}\n`; p.scrollTop = p.scrollHeight; };
const status = (m, erro) => { $('status').textContent = m; $('status').style.color = erro ? '#b00020' : ''; };
const progresso = (p, m) => { $('barra').style.width = Math.round(p * 100) + '%'; if (m) status(m); };
const pad2 = n => (n < 10 ? '0' : '') + n;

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
$('tkAbrir').onclick = () => chrome.tabs.create({ url: URL_RELATORIO });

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
  return { scsc: a[PATH_SCSC], viagem: a['/transportation/tmsShipment/page'], scan: a['/operatingplatform/scanRecordQuery/listPage'] };
}

// ---------- período ----------
const dtl = (d, h) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${h}`;
function diaPadrao(n) { const d = new Date(); d.setDate(d.getDate() - n); $('scIni').value = dtl(d, '00:00:00'); $('scFim').value = dtl(d, '23:59:59'); }
$('scHoje').onclick = () => diaPadrao(0); $('scOntem').onclick = () => diaPadrao(1); $('scAnt').onclick = () => diaPadrao(2);
const sqlDt = v => String(v || '').replace('T', ' ').slice(0, 19).replace(/^(\S+ \d\d:\d\d)$/, '$1:00');
(async () => { diaPadrao(1); const l = await chrome.storage.local.get('scscCfg'); $('scSc').value = (l.scscCfg && l.scscCfg.sc) || C.CFG.CGE_COD; })();

// ---------- comparação e operação ----------
const MIN_JANELA = 50, MAX_DIAS_EXTRA = 4;
const sqlMs = t => new Date(t).toISOString().slice(0, 19).replace('T', ' ');
/** lê as partidas das 24 h anteriores a cada corte com perda relevante, fora do período; devolve só as remessas NO PRAZO dessas janelas */
async function lerComparacao(op, sc, ini, fim, regs, avisos) {
  const porCorte = new Map();
  regs.forEach(r => { if (/^Fora/i.test(r.arrivalTimely || '') && r.startTime) porCorte.set(r.startTime, (porCorte.get(r.startTime) || 0) + 1); });
  const alvo = [...porCorte].filter(([, n]) => n >= MIN_JANELA).sort((a, b) => b[1] - a[1]);
  const tIni = X.ts(ini), tFim = X.ts(fim);
  const faixas = [], janelas = new Set(), semComp = [];
  let horas = 0;
  for (const [corte] of alvo) {
    const t = X.ts(corte); if (t == null) continue;
    let de = t - 86400000, ate = t;
    // o que já está no período não precisa ser lido de novo
    for (const f of faixas.concat([{ de: tIni, ate: tFim }])) { if (de >= f.de && de < f.ate) de = f.ate; if (ate > f.de && ate <= f.ate) ate = f.de; }
    if (ate - de > 60000) {
      if (horas + (ate - de) / 3600000 > MAX_DIAS_EXTRA * 24) { semComp.push(corte); continue; }
      horas += (ate - de) / 3600000; faixas.push({ de, ate });
    }
    janelas.add(corte);
  }
  if (semComp.length) avisos.push(`${semComp.length} janela(s) menores ficaram sem os pedidos no prazo anteriores ao período (limite de ${MAX_DIAS_EXTRA} dias extras de leitura).`);
  const chave = r => [r.billCode, r.sendShipmentNo, r.arriveShipmentNo, r.packageCode, r.startTime].join('|');
  const vistos = new Set(regs.map(chave)), saida = [];
  for (let i = 0; i < faixas.length; i++) {
    const f = faixas[i], de = sqlMs(f.de), ate = sqlMs(f.ate - 1000);
    log(`Comparação: lendo partidas de ${de} a ${ate}…`);
    const api = new C.ScScApi(token, { ...op, ini: de, fim: ate, centro: sc, aoPagina: (n, t) => progresso(0.43 + 0.07 * (i + n / (t || 1)) / faixas.length, `Quem saiu no prazo (${i + 1}/${faixas.length}): página ${n}/${t}...`) });
    const lidas = await api.lote({});
    if (lidas.length < api.total) avisos.push(`Comparação incompleta: ${lidas.length} de ${api.total} linhas entre ${de} e ${ate}.`);
    for (const r of lidas) {
      if (!janelas.has(r.startTime) || !/^No prazo/i.test(r.arrivalTimely || '')) continue;
      const k = chave(r); if (vistos.has(k)) continue; vistos.add(k); saida.push(r);
    }
  }
  if (saida.length) {
    log(`Comparação: ${saida.length} remessas no prazo das mesmas janelas, que partiram antes do período.`);
    avisos.push(`${saida.length.toLocaleString('pt-BR')} remessas no prazo das mesmas janelas partiram fora do período escolhido e entraram só para comparar (os números do topo continuam sendo os do período). O “fora do prazo” de cada janela conta as partidas do período.`);
  }
  return saida;
}
async function lerOperacao(op, sc, baseNome, previa, maxH, avisos, p0, p1) {
  const f = Janela.faixaOperacao(previa.todas, maxH);
  if (!f) { avisos.push('Sem horários de chegada nos atrasados: não há trecho de operação para ler.'); return null; }
  log(`Operação: lendo bipes de ${sqlMs(f.de)} a ${sqlMs(f.ate)} (pode levar alguns minutos).`);
  if (f.cortado) avisos.push(`A operação foi lida só nas ${maxH} horas que concentram mais perdas (${sqlMs(f.de).slice(0, 16)} a ${sqlMs(f.ate).slice(0, 16)}). Fora desse trecho não há FIFO de descarga nem equipe.`);
  try {
    const o = await Operacao.coletar(C, token, op, { base: sc, baseNome, de: f.de, ate: f.ate, idsExtra: previa.linhas.map(x => x.viagemCheg), log, progresso: (p, m) => progresso(p0 + (p1 - p0) * p, m) });
    log(`Operação: ${o.veiculos.length} veículos e ${o.horas.filter(h => h.descarga).length} horas de bipes lidas.`);
    if (o.divergencias.length) { o.divergencias.forEach(d => log('  aviso: ' + d)); avisos.push(`A leitura da operação teve ${o.divergencias.length} diferença(s); veja o registro da execução.`); }
    return o;
  } catch (e) {
    if (e instanceof C.TokenInvalido || e instanceof C.Cancelado) throw e;
    log('Não consegui ler a operação (' + e.message + ').'); avisos.push('A leitura da operação falhou: sem FIFO de descarga e sem equipe nesta análise.'); return null;
  }
}

// ---------- execução ----------
async function rodar() {
  await lerToken();
  if (!token) return alert('Sem token. Abra o JMS (e navegue em alguma tela) e clique em Atualizar.');
  const sc = $('scSc').value.trim(), ini = sqlDt($('scIni').value), fim = sqlDt($('scFim').value);
  if (!/^\d+$/.test(sc)) return alert('Informe o código do SC (ex.: 53102).');
  if (!ini || !fim || fim < ini) return alert('Período inválido.');
  try { chrome.storage.local.set({ scscCfg: { sc } }); } catch (_) {}
  ctrl = new AbortController(); $('scGerar').disabled = true; $('scCancelar').disabled = false; $('scExportar').disabled = true; $('log').textContent = '';
  const ap = await aprendidos();
  if (!ap.scsc) log('Ainda não vi a consulta do JMS desta tela; vou usar cabeçalhos padrão. Se falhar, clique em Consultar uma vez no relatório SC->SC (aba Detalhes) e tente de novo.');
  const op = { aprendidos: ap, signal: ctrl.signal, fetch: fetchJms, log, pausa: 150 };
  const t0 = Date.now();
  try {
    progresso(0.03, 'Lendo o relatório SC→SC...');
    const api = new C.ScScApi(token, { ...op, ini, fim, centro: sc, aoPagina: (n, t) => progresso(0.03 + 0.4 * n / (t || 1), `Relatório: página ${n}/${t}...`) });
    const brutos = await api.lote({});
    log(`Relatório: ${brutos.length} de ${api.total} linhas lidas${brutos.length < api.total ? ' (INCOMPLETO)' : ''}.`);
    if (!brutos.length) throw new Error('O JMS não devolveu linhas para esse período. Confira o intervalo (é o horário de partida do veículo) e o código do SC.');
    // remove duplicadas por remessa+viagem+lote
    const vistos = new Set(), regs = brutos.filter(r => { const k = [r.billCode, r.sendShipmentNo, r.arriveShipmentNo, r.packageCode, r.startTime].join('|'); if (vistos.has(k)) return false; vistos.add(k); return true; });
    if (regs.length !== brutos.length) log(`${brutos.length - regs.length} linhas repetidas removidas.`);
    const fora = regs.filter(r => /^Fora/i.test(r.arrivalTimely || ''));
    log(`${fora.length} remessas fora do prazo; ${regs.filter(r => /Sem rota/i.test(r.arrivalTimely || '')).length} sem rota cadastrada; ${regs.filter(r => /^No prazo/i.test(r.arrivalTimely || '')).length} no prazo.`);
    const trips = { porId: new Map(), chegada: new Map(), saida: [] };
    const avisos = brutos.length < api.total ? [`Relatório incompleto: ${brutos.length} de ${api.total} linhas.`] : [];
    // quem saiu NO PRAZO numa janela perdida partiu antes do corte, muitas vezes antes do período escolhido: lê esse trecho só para comparar
    let comparacao = [];
    if ($('scComp').checked && fora.length) {
      try {
        comparacao = await lerComparacao(op, sc, ini, fim, regs, avisos);
      } catch (e) { if (e instanceof C.TokenInvalido || e instanceof C.Cancelado) throw e; log('Não consegui ler os pedidos no prazo anteriores ao período (' + e.message + ').'); avisos.push('A leitura dos pedidos no prazo anteriores ao período falhou: a comparação das janelas fica incompleta.'); }
    }
    const comTudo = regs.concat(comparacao);
    if ($('scTrans').checked && fora.length) {
      // chegadas de todas as linhas: o painel compara os tempos de quem atrasou com os de quem saiu no prazo
      const idsCh = [...new Set(comTudo.map(r => String(r.arriveShipmentNo || '').trim().toUpperCase()).filter(Boolean))];
      const idsSa = [...new Set(fora.map(r => String(r.sendShipmentNo || '').trim().toUpperCase()).filter(Boolean))];
      const t = fora.flatMap(r => [X.ts(r.startTime), X.ts(r.plannedArrivalTime), X.ts(r.actualArrivalTime)]).filter(Boolean);
      const tmin = Math.min(...t), tmax = Math.max(...fora.map(r => X.ts(r.actualDispatchTime)).filter(Boolean), Date.now());
      const dias0 = Math.ceil((Date.now() - tmin) / 86400000) + 5;
      try {
        progresso(0.5, `Cruzando ${idsCh.length} viagens de chegada e ${idsSa.length} de saída com o transporte...`);
        const v = await C.consultarEmLotes(new C.ViagemApi(token, { ...op, janelaDias: dias0 }), [...new Set([...idsCh, ...idsSa])], C.CFG.LOTE_IDS, 'viagens', { log, progresso: (p, m) => progresso(0.5 + p * 0.15, m) });
        v.regs.forEach(r => { const id = String(r.shipmentNo || '').trim().toUpperCase(); const a = trips.porId.get(id); if (!a || (!a.actualDepartureTime && r.actualDepartureTime)) trips.porId.set(id, r); });
        const baseNome = (fora.find(r => r.startName) || {}).startName || C.CFG.BASE;
        trips.chegada = C.extrairDeslacre(v.regs, baseNome);
        log(`Transporte: ${trips.porId.size} viagens encontradas (${idsCh.length + idsSa.length} pedidas); ${trips.chegada.size} chegadas com deslacre.`);
      } catch (e) { if (e instanceof C.TokenInvalido || e instanceof C.Cancelado) throw e; log('Não consegui cruzar as viagens (' + e.message + '). Sigo só com os horários do relatório.'); avisos.push('O cruzamento com o transporte falhou: sem deslacre e sem a fase do atraso do veículo.'); }
      try {
        progresso(0.68, 'Listando as viagens de saída do SC no período (janelas e canceladas)...');
        const d1 = new Date(tmin - 86400000), d2 = new Date(tmax + 86400000), f = d => d.toISOString().slice(0, 10);
        const lista = await new C.SaidaListaApi(token, { ...op, aoPagina: (n, tt) => progresso(0.68 + 0.1 * n / (tt || 1)) }).lote({ startCode: sc, ini: f(d1) + ' 00:00:00', fim: f(d2) + ' 23:59:59' });
        trips.saida = lista; log(`Viagens de saída do SC no período: ${lista.length} (${lista.filter(t => Number(t.shipmentState) === 5).length} canceladas).`);
        lista.forEach(r => { const id = String(r.shipmentNo || '').trim().toUpperCase(); if (!trips.porId.has(id)) trips.porId.set(id, r); });
      } catch (e) { if (e instanceof C.TokenInvalido || e instanceof C.Cancelado) throw e; log('Não consegui listar as viagens de saída (' + e.message + '). A causa "perdeu viagens" fica limitada.'); avisos.push('A lista de viagens de saída falhou: "sem viagem de saída" pode estar superestimado.'); }
    }
    progresso(0.85, 'Classificando e montando as análises...');
    const A = X.analisar(regs, trips, { tolMin: +$('scTol').value || 30 });
    const periodo = ini.slice(0, 16).replace('T', ' ') + ' a ' + fim.slice(0, 16).replace('T', ' ');
    const sheets = X.sheets(A, { periodo });
    // conferência da taxa: o que o JMS marcou, linha a linha, contra o que entrou na conta
    const marcados = regs.filter(r => /^No prazo/i.test(r.arrivalTimely || '')).length, semMarca = A.noPrazo - marcados;
    const info = { total: A.total, noPrazo: A.noPrazo, fora: A.fora, semRota: A.semRota, taxa: A.taxa, conferencia: [
      ['Linhas do relatório lidas', brutos.length, brutos.length >= api.total ? `CONFERE: o JMS informa ${api.total.toLocaleString('pt-BR')}.` : `NÃO CONFERE: o JMS informa ${api.total.toLocaleString('pt-BR')}; a taxa abaixo é parcial.`],
      ['Linhas repetidas retiradas', brutos.length - regs.length, 'Mesma remessa, viagem, lote e janela conta uma vez.'],
      ['No prazo + fora + sem rota', A.noPrazo + A.fora + A.semRota, A.noPrazo + A.fora + A.semRota === A.total ? 'CONFERE com as linhas que ficaram.' : 'NÃO CONFERE com as linhas que ficaram.'],
      ['Contadas no prazo sem a marca “No prazo” do JMS', semMarca, semMarca ? 'ATENÇÃO: linhas sem marca de prazo entram como no prazo.' : 'CONFERE: toda linha no prazo tem a marca do JMS.']] };
    dados = { A, sheets, sc, ini, fim, periodo, info };
    aba = -1; pag = 0;
    if (!$('scTrans').checked) avisos.push('Cruzamento com o transporte desligado: não dá para saber se havia viagem de saída nem a fase do atraso do veículo.');
    const linhas = CausaRaiz.deScsc(A, comTudo, trips), tolMin = +$('scTol').value || 30;
    let operacao = null;
    if ($('scOper').checked && fora.length) {
      const previa = CausaRaiz.analisar(linhas, { unidade: 'remessas', tolMin });
      operacao = await lerOperacao(op, sc, (fora.find(r => r.startName) || {}).startName || C.CFG.BASE, previa, +$('scHoras').value || 24, avisos, 0.87, 0.99);
    }
    dados.painel = await CausaDash.montar($('crView'), { linhas, unidade: 'remessas', tolMin, aviso: avisos.join(' '), operacao, taxa: info });
    log(`Pronto em ${((Date.now() - t0) / 1000).toFixed(0)}s: ${A.fora} remessas fora do prazo analisadas.`);
    progresso(1, 'Concluído!'); $('scExportar').disabled = false; desenhar();
  } catch (e) {
    if (e instanceof C.Cancelado) status('Cancelado pelo usuário.');
    else if (e instanceof C.TokenInvalido) { status('Token inválido ou expirado.', true); alert('O JMS recusou o token.\nMotivo: ' + e.message + '\n\nRecarregue (F5) a aba do JMS, clique em Atualizar aqui e tente de novo.'); }
    else { status('Erro no processamento.', true); log('ERRO: ' + e.message); alert(e.message); }
  } finally { $('scGerar').disabled = false; $('scCancelar').disabled = true; ctrl = null; }
}
$('scGerar').onclick = rodar;
$('scCancelar').onclick = () => { if (ctrl) { ctrl.abort(); status('Cancelando...'); } };
$('filtro').addEventListener('input', () => { pag = 0; desenhar(); });

const fmtCel = (v, pct) => v == null || v === '' ? '' : (typeof v === 'number' ? (pct ? (v * 100).toFixed(1) + '%' : v.toLocaleString('pt-BR')) : String(v));
function desenhar() {
  const T = $('tabela'), th = T.tHead, tb = T.tBodies[0]; th.innerHTML = ''; tb.innerHTML = ''; $('rodape').textContent = '';
  if (!dados) { $('kpis').innerHTML = ''; $('scTabs').innerHTML = ''; $('crView').hidden = true; T.parentElement.hidden = false; return; }
  const A = dados.A;
  const kp = ([a, v]) => `<div class="kpi"><b>${typeof v === 'number' ? v.toLocaleString('pt-BR') : v}</b><span>${a}</span></div>`;
  $('kpis').innerHTML = [['Lidas', A.total], ['No prazo', A.noPrazo], ['Fora do prazo', A.fora]].map(kp).join('') + Metas.cartao('sc_sc', A.taxa, 'Taxa de Expedição SC–SC (D-2)', 'A', 1) +
    [['Janelas perdidas', A.janelas.length], ['Veículos de saída', A.veicSaida.length]].map(kp).join('');
  const sheets = dados.sheets;
  $('scTabs').innerHTML = `<button class="${aba < 0 ? 'on' : ''}" data-i="-1">★ Causa raiz</button>` + sheets.map((s, i) => `<button class="${i === aba ? 'on' : ''}" data-i="${i}">${s.name}</button>`).join('');
  $('scTabs').querySelectorAll('button').forEach(b => b.onclick = () => { aba = +b.dataset.i; pag = 0; desenhar(); });
  const painel = aba < 0;
  $('crView').hidden = !painel; T.parentElement.hidden = painel; $('filtro').hidden = painel; $('rodape').hidden = painel;
  if (painel) return;
  const sh = sheets[aba]; const f = $('filtro').value.trim().toLowerCase();
  let rows = sh.rows; if (f) rows = rows.filter(r => r.some(c => String(c ?? '').toLowerCase().includes(f)));
  const MAX = 200, pct = new Set(sh.pct || []); const np = Math.max(1, Math.ceil(rows.length / MAX)); if (pag >= np) pag = np - 1; if (pag < 0) pag = 0;
  const tr = document.createElement('tr'); sh.head.forEach(t => { const h = document.createElement('th'); h.textContent = t; tr.appendChild(h); }); th.appendChild(tr);
  rows.slice(pag * MAX, (pag + 1) * MAX).forEach(r => { const x = document.createElement('tr'); sh.head.forEach((_, c) => { const d = document.createElement('td'); d.textContent = fmtCel(r[c], pct.has(c)); if (sh.name === 'Leitura' || String(sh.head[c]).startsWith('Justificativa')) d.style.whiteSpace = 'normal'; x.appendChild(d); }); tb.appendChild(x); });
  if (rows.length > MAX) {
    const R = $('rodape'); R.innerHTML = `<button class="ghost" id="scAntP">‹ Anterior</button> Linhas ${(pag * MAX + 1).toLocaleString('pt-BR')} a ${Math.min(rows.length, (pag + 1) * MAX).toLocaleString('pt-BR')} de ${rows.length.toLocaleString('pt-BR')} <button class="ghost" id="scProxP">Próxima ›</button>`;
    $('scAntP').onclick = () => { pag--; desenhar(); }; $('scProxP').onclick = () => { pag++; desenhar(); }; $('scAntP').disabled = pag === 0; $('scProxP').disabled = pag >= np - 1;
  }
}
$('scExportar').onclick = async () => {
  if (!dados) return;
  // um arquivo só e poucas abas: o painel primeiro, depois viagem por viagem, os parados, o pátio e cada atraso
  const R = dados.painel.resultado, titulo = 'Atraso SC→SC ' + dados.periodo;
  const bytes = await J.buildXlsx(Dossie.sheets(R, titulo, dados.info));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  a.download = 'atraso_SC-SC_' + dados.sc + '_' + dados.ini.slice(0, 10) + (dados.fim.slice(0, 10) !== dados.ini.slice(0, 10) ? '_a_' + dados.fim.slice(0, 10) : '') + '.xlsx';
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
};
lerToken();
