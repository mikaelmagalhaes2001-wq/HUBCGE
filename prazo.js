'use strict';
/* Módulo "Prazo SC→HUB": taxa de expedição no prazo por dia operacional e causa do atraso por pedido.
   Origem: extensão "JMS Prazo SC→HUB" (lógica de causas e planilha em prazocore.js), agora usando o token e os cabeçalhos do hub. */
const $ = id => document.getElementById(id);
const C = Core, J = JMSX;
let ctrl = null, token = '', dados = null, aba = 0, pag = 0;
const PATHS = ['total', 'sum', 'detailed'].map(t => '/businessindicator/bigdataReport/detail/inward_transport_timely_rate_' + t);
const URL_MONITOR = 'https://jmsbr.jtjms-br.com/app/businessIndicatorIndex/TrackRealTimeMonitoringNew?title=Monitoramento%20de%20movimenta%C3%A7%C3%A3o%20em%20tempo%20real%20%28novo%29&moduleCode=&fineUrl=';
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
  const h = PATHS.map(p => a[p]).find(Boolean);
  return { prazo: h, viagem: a['/transportation/tmsShipment/page'], scan: a['/operatingplatform/scanRecordQuery/listPage'] };
}
async function lerCtx() {
  const { prazoCtx = {} } = await chrome.storage.session.get('prazoCtx');
  const loc = await chrome.storage.local.get('prazoCfg'); const c = loc.prazoCfg || {};
  if (!$('pzSc').value) $('pzSc').value = prazoCtx.centro || c.sc || C.CFG.CGE_COD;
  if (!$('pzFin').value) $('pzFin').value = prazoCtx.fin || c.fin || '';
  return prazoCtx;
}
chrome.storage.onChanged.addListener((c, area) => { if (area === 'session' && c.prazoCtx) lerCtx(); });
const pad2 = n => (n < 10 ? '0' : '') + n;
const addDays = (d, n) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.getUTCFullYear() + '-' + pad2(t.getUTCMonth() + 1) + '-' + pad2(t.getUTCDate()); };
const janela = d => ({ s: d + ' 14:00:00', e: addDays(d, 1) + ' 13:59:59' });
const eachDay = (a, b) => { const o = []; for (let d = a; d <= b && o.length < 62; d = addDays(d, 1)) o.push(d); return o; };
(function () { const h = new Date(); h.setDate(h.getDate() - 2); /* o JMS só fecha o dia D no fim do D+1: o último dia disponível é D-2 (padrão da tela do JMS) */ const iso = h.getFullYear() + '-' + pad2(h.getMonth() + 1) + '-' + pad2(h.getDate()); $('pzD1').value = iso; $('pzD2').value = iso; })();

// ---------- operação do SC (FIFO de descarga e equipe) ----------
const sqlMs = t => new Date(t).toISOString().slice(0, 19).replace('T', ' ');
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

async function rodar(comDetalhe) {
  await lerToken();
  if (!token) return alert('Sem token. Abra o JMS (e navegue em alguma tela) e clique em Atualizar.');
  const sc = $('pzSc').value.trim(), d1 = $('pzD1').value, d2 = $('pzD2').value || d1;
  if (!sc) return alert('Informe o código do SC (ex.: 53102).');
  let fin = /^\d+$/.test($('pzFin').value.trim()) ? $('pzFin').value.trim() : '';   // a regional é lida da resposta do JMS; só vale código numérico
  if (!d1 || d2 < d1) return alert('Período inválido.');
  const { prazoCtx = {} } = await chrome.storage.session.get('prazoCtx'); const country = prazoCtx.countryId || '1';
  const dias = eachDay(d1, d2); if (dias.length >= 62) log('Limitado a 62 dias.');
  ctrl = new AbortController(); ['pzGerar', 'pzResumo'].forEach(i => $(i).disabled = true); $('pzCancelar').disabled = false; $('pzExportar').disabled = true; $('log').textContent = '';
  const ap = await aprendidos();
  if (!ap.prazo) log('Atenção: ainda não vi a consulta do JMS desta tela. Vou tentar com cabeçalhos padrão; se falhar, clique em Consultar na tela "Taxa de expedição no prazo SC->HUB" do JMS e tente de novo.');
  const op = { aprendidos: ap, signal: ctrl.signal, fetch: fetchJms, log, pausa: 150 };
  const t0 = Date.now(); const out = []; const avisos = [];
  try {
    for (let i = 0; i < dias.length; i++) {
      const day = dias[i], w = janela(day);
      progresso(i / dias.length, `Dia ${day} (${i + 1}/${dias.length})...`);
      const rs = await new C.PrazoApi(token, 'total', op).lote({ dateType: 'day', centerCode: sc, startTime: w.s, endTime: w.e, countryId: country });
      const r = rs[0] || {};
      if (!r.totalNum) { log(`${day}: o JMS ainda não tem dados consolidados deste dia (a própria tela do JMS mostra até D-2). Pulando.`); continue; }
      if (r.financeCode) { fin = String(r.financeCode); $('pzFin').value = fin; chrome.storage.local.set({ prazoCfg: { sc, fin } }); }
      if (!fin) { fin = String(C.CFG.SCAN_SITE || '310000'); $('pzFin').value = fin; log('O resumo não trouxe a regional; usando ' + fin + ' (MG).'); }
      const resumo = { totalNum: r.totalNum || 0, inTimelyNum: r.inTimelyNum || 0, inTimelyRate: r.inTimelyRate || '', noTimelyNum: r.noTimelyNum || 0, noShiftCount: r.noShiftCount || 0 };
      log(`${day}: processada ${resumo.totalNum} · fora ${resumo.noTimelyNum} · sem rota ${resumo.noShiftCount} · taxa ${resumo.inTimelyRate}`);
      let atrasos = [];
      const esc = $('pzEsc').value;
      const lerDet = async (extra, rot) => {
        const corpo = { startTime1: w.s, endTime1: w.e, destinationFinanceCode: fin, destinationCenterCode: sc, ...extra, isOrderSourceCodeNull: 1, countryId: country };
        let regs = null, api = null, ultimoErro = null;
        for (const tam of [1000, 500, 200, 100, 50, 20]) {          // o servidor às vezes limita o tamanho da página
          api = new C.PrazoApi(token, 'detailed', { ...op, aoPagina: (n, tot) => progresso((i + n / (tot || 1)) / dias.length, `Dia ${day}: ${rot}, página ${n}/${tot}...`) });
          api.tamanho = tam;
          try { regs = await api.lote(corpo); break; } catch (e) { if (e instanceof C.TokenInvalido || e instanceof C.Cancelado) throw e; ultimoErro = e; log(`  página de ${tam} falhou (${e.message}); tentando menor.`); }
        }
        if (!regs) throw ultimoErro || new Error('Falha ao ler o detalhe de ' + day);
        log(`  detalhe ${rot}: ${regs.length}/${api.total}` + (regs.length < api.total ? ' (incompleto)' : ''));
        if (regs.length < api.total) avisos.push(`Dia ${day}: só ${regs.length} de ${api.total} linhas lidas (${rot}).`);
        return regs;
      };
      if (comDetalhe) {
        if (esc === 'todos' && (resumo.totalNum)) atrasos = await lerDet({}, 'todas as linhas');
        else for (const flag of [2, 3]) {
          if ((flag === 2 && !resumo.noTimelyNum) || (flag === 3 && !resumo.noShiftCount)) continue;
          atrasos = atrasos.concat(await lerDet({ isTimely: flag }, flag === 2 ? 'fora do prazo' : 'sem rota'));
        }
      }
      out.push({ day, resumo, atrasos });
    }
    if (!out.length) throw new Error('O JMS ainda não tem dados consolidados para o período escolhido. O último dia disponível costuma ser o D-2 (' + addDays(new Date().toISOString().slice(0, 10), -2) + ' se hoje é ' + new Date().toISOString().slice(0, 10) + '). Escolha um dia anterior e tente de novo.');
    if (comDetalhe && $('pzTrans').checked) {
      const ids = [...new Set(out.flatMap(d => d.atrasos.map(r => String(r.arrivalShipmentNo || '').trim().toUpperCase())).filter(Boolean))];
      if (ids.length) {
        progresso(0.9, `Cruzando ${ids.length} viagens de chegada com o transporte...`);
        const baseNome = (out.flatMap(d => d.atrasos).find(r => r.destiontionCenterName) || {}).destiontionCenterName || C.CFG.BASE;
        const dias0 = Math.ceil((Date.now() - new Date(d1 + 'T00:00:00').getTime()) / 86400000) + 5;
        try {
          const v = await C.consultarEmLotes(new C.ViagemApi(token, { ...op, janelaDias: dias0 }), ids, C.CFG.LOTE_IDS, 'viagens de chegada', { log, progresso: (p, m) => progresso(0.9 + p * 0.07, m) });
          const mapa = C.extrairDeslacre(v.regs, baseNome);
          let achou = 0;
          out.forEach(d => d.atrasos.forEach(r => {
            const t = mapa.get(String(r.arrivalShipmentNo || '').trim().toUpperCase());
            if (t) { achou++; r._t = { checkin: t.actualArrivalTime, deslacre: t.deslacre, fimDescarga: t.unLoadingScanEndTime, placa: t.plateNumber, linha: t.shipmentName, planSaida: t.plannedDepartureTime, realSaida: t.actualDepartureTime, planChegada: t.plannedArrivalTime, lacreOrigem: t.lacreOrigem, origem: t.sendNetworkName }; }
          }));
          log(`Transporte: ${mapa.size} viagens encontradas; ${achou} linhas cruzadas.`);
        } catch (e) { if (e instanceof C.TokenInvalido || e instanceof C.Cancelado) throw e; log('Não consegui cruzar com o transporte (' + e.message + '). Seguindo com os horários da própria tela.'); avisos.push('O cruzamento com o transporte falhou: sem deslacre e sem a fase do atraso do veículo.'); }
      }
    }
    progresso(0.97, 'Montando análises...');
    const wb = await J.buildWorkbook(out, { toleranciaChegadaMin: +$('pzTol').value || 30, incluirDetalhe: comDetalhe && $('pzDet').checked });
    // conferência da taxa: resumo oficial do JMS contra a conta e contra as linhas de detalhe lidas
    const somaR = k => out.reduce((s, x) => s + (x.resumo[k] || 0), 0);
    const tot = somaR('totalNum'), noP = somaR('inTimelyNum'), foraP = somaR('noTimelyNum'), semR = somaR('noShiftCount');
    const todosDet = out.flatMap(d => d.atrasos), detFora = todosDet.filter(r => /^Fora/i.test(r.isTimely || '')).length;
    const taxasDia = out.map(d => { const b = d.resumo.totalNum - (d.resumo.noShiftCount || 0), nossa = b > 0 ? 100 * d.resumo.inTimelyNum / b : null, jms = parseFloat(String(d.resumo.inTimelyRate).replace('%', '').replace(',', '.')); return { dia: d.day, nossa, jms }; });
    const info = { total: tot, noPrazo: noP, fora: foraP, semRota: semR, taxa: tot - semR > 0 ? noP / (tot - semR) : null, conferencia: [
      ['No prazo + fora + sem rota do resumo', noP + foraP + semR, noP + foraP + semR === tot ? 'CONFERE com os processados.' : `NÃO FECHA com os ${tot.toLocaleString('pt-BR')} processados (diferença de ${(tot - noP - foraP - semR).toLocaleString('pt-BR')}).`]]
      .concat(taxasDia.map(t => ['Taxa de ' + t.dia + ' contra a do JMS', t.nossa == null ? '' : Math.round(t.nossa * 100) / 100, t.nossa != null && isFinite(t.jms) ? (Math.abs(t.nossa - t.jms) <= 0.011 ? `CONFERE: o JMS mostra ${t.jms.toFixed(2).replace('.', ',')}%.` : `NÃO CONFERE: o JMS mostra ${t.jms.toFixed(2).replace('.', ',')}%.`) : 'O JMS não mandou a taxa para comparar.']),
        comDetalhe ? [['Linhas “fora do prazo” lidas no detalhe', detFora, detFora === foraP ? 'CONFERE com o resumo.' : `NÃO CONFERE: o resumo mostra ${foraP.toLocaleString('pt-BR')}; as causas cobrem só as linhas lidas.`]] : []) };
    dados = { out, wb, sc, d1, d2, info }; aba = -1; pag = 0;
    const linhas = CausaRaiz.deHub(wb.analysis.every), tolMin = +$('pzTol').value || 30;
    let operacao = null;
    if (comDetalhe && $('pzEsc').value !== 'todos') avisos.push('Só os atrasados foram lidos: sem os pedidos no prazo não há comparação por janela nem FIFO do piso. Escolha “Todas as linhas”.');
    if (comDetalhe && $('pzOper').checked) {
      const baseNome = (out.flatMap(d => d.atrasos).find(r => r.destiontionCenterName) || {}).destiontionCenterName || C.CFG.BASE;
      operacao = await lerOperacao(op, sc, baseNome, CausaRaiz.analisar(linhas, { unidade: 'pedidos', tolMin }), +$('pzHoras').value || 24, avisos, 0.97, 0.995);
    }
    dados.painel = await CausaDash.montar($('crView'), { linhas, unidade: 'pedidos', tolMin, aviso: avisos.join(' '), operacao, taxa: info });
    log(`Pronto em ${((Date.now() - t0) / 1000).toFixed(0)}s: ${wb.analysis.total} pedidos analisados.`);
    progresso(1, 'Concluído!'); $('pzExportar').disabled = false; desenhar();
  } catch (e) {
    if (e instanceof C.Cancelado) status('Cancelado pelo usuário.');
    else if (e instanceof C.TokenInvalido) { status('Token inválido ou expirado.', true); alert('O JMS recusou o token.\nMotivo: ' + e.message + '\n\nRecarregue (F5) a aba do JMS, clique em Atualizar aqui e tente de novo.'); }
    else { status('Erro no processamento.', true); log('ERRO: ' + e.message); alert(e.message); }
  } finally { ['pzGerar', 'pzResumo'].forEach(i => $(i).disabled = false); $('pzCancelar').disabled = true; ctrl = null; }
}
$('pzGerar').onclick = () => rodar(true);
$('pzResumo').onclick = () => rodar(false);
$('pzCancelar').onclick = () => { if (ctrl) { ctrl.abort(); status('Cancelando...'); } };
$('filtro').addEventListener('input', () => { pag = 0; desenhar(); });

const fmtCel = (v, pct) => v == null || v === '' ? '' : (typeof v === 'number' ? (pct ? (v * 100).toFixed(1) + '%' : v.toLocaleString('pt-BR')) : String(v));
function desenhar() {
  const T = $('tabela'), th = T.tHead, tb = T.tBodies[0]; th.innerHTML = ''; tb.innerHTML = ''; $('rodape').textContent = '';
  if (!dados) { $('kpis').innerHTML = ''; $('pzTabs').innerHTML = ''; $('crView').hidden = true; T.parentElement.hidden = false; return; }
  const days = dados.out, S = days.map(d => d.resumo);
  const tot = S.reduce((s, x) => s + x.totalNum, 0), ok = S.reduce((s, x) => s + x.inTimelyNum, 0), fora = S.reduce((s, x) => s + x.noTimelyNum, 0), sr = S.reduce((s, x) => s + x.noShiftCount, 0);
  const taxa = tot - sr > 0 ? ok / (tot - sr) : null;
  const kp = ([a, v]) => `<div class="kpi"><b>${typeof v === 'number' ? v.toLocaleString('pt-BR') : v}</b><span>${a}</span></div>`;
  $('kpis').innerHTML = [['Processados', tot], ['No prazo', ok]].map(kp).join('') + Metas.cartao('sc_dc', taxa, 'Taxa de Expedição SC–DC (D-2)', 'A', 2) + [['Fora do prazo', fora], ['Sem rota secundária', sr]].map(kp).join('');
  const sheets = dados.wb.sheets;
  $('pzTabs').innerHTML = `<button class="${aba < 0 ? 'on' : ''}" data-i="-1">★ Causa raiz</button>` + sheets.map((s, i) => `<button class="${i === aba ? 'on' : ''}" data-i="${i}">${s.name}</button>`).join('');
  $('pzTabs').querySelectorAll('button').forEach(b => b.onclick = () => { aba = +b.dataset.i; pag = 0; desenhar(); });
  const painel = aba < 0;
  $('crView').hidden = !painel; T.parentElement.hidden = painel; $('filtro').hidden = painel; $('rodape').hidden = painel;
  if (painel) return;
  const sh = sheets[aba]; const f = $('filtro').value.trim().toLowerCase();
  let rows = sh.rows; if (f) rows = rows.filter(r => r.some(c => String(c ?? '').toLowerCase().includes(f)));
  const MAX = 200, pct = new Set(sh.pct || []); const np = Math.max(1, Math.ceil(rows.length / MAX)); if (pag >= np) pag = np - 1; if (pag < 0) pag = 0;
  const tr = document.createElement('tr'); sh.head.forEach(t => { const h = document.createElement('th'); h.textContent = t; tr.appendChild(h); }); th.appendChild(tr);
  rows.slice(pag * MAX, (pag + 1) * MAX).forEach(r => { const x = document.createElement('tr'); sh.head.forEach((_, c) => { const d = document.createElement('td'); d.textContent = fmtCel(r[c], pct.has(c)); if (sh.name === 'Leitura') d.style.whiteSpace = 'normal'; x.appendChild(d); }); tb.appendChild(x); });
  if (rows.length > MAX) {
    const R = $('rodape'); R.innerHTML = `<button class="ghost" id="pzAnt">‹ Anterior</button> Linhas ${(pag * MAX + 1).toLocaleString('pt-BR')} a ${Math.min(rows.length, (pag + 1) * MAX).toLocaleString('pt-BR')} de ${rows.length.toLocaleString('pt-BR')} · página ${pag + 1}/${np} <button class="ghost" id="pzProx">Próxima ›</button>`;
    $('pzAnt').onclick = () => { pag--; desenhar(); }; $('pzProx').onclick = () => { pag++; desenhar(); }; $('pzAnt').disabled = pag === 0; $('pzProx').disabled = pag >= np - 1;
  }
}
$('pzExportar').onclick = async () => {
  if (!dados) return;
  // montada na hora, para levar o quadro de pessoas informado no painel
  // um arquivo só e poucas abas: o painel primeiro, depois viagem por viagem, os parados, o pátio e cada atraso
  const R = dados.painel.resultado, titulo = 'Prazo SC→HUB ' + dados.d1 + (dados.d2 !== dados.d1 ? ' a ' + dados.d2 : '');
  const bytes = await J.buildXlsx(Dossie.sheets(R, titulo, dados.info));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  a.download = 'prazo_SC-HUB_' + dados.sc + '_' + dados.d1 + (dados.d2 !== dados.d1 ? '_a_' + dados.d2 : '') + '.xlsx';
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
};
lerToken(); lerCtx();
