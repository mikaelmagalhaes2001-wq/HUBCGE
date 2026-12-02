'use strict';
/* Aba "Arbitragem": a avaria só vale se o pacote problemático for registrado em até N horas (padrão 6)
   do deslacre/recebimento no SC. Mesmo fluxo de consulta do Registro inteligente (bipes + viagem), com a regra em arbcore.js. */
const $ = id => document.getElementById(id);
const C = Core, R = RegCore, A = ArbCore;
let ctrl = null, token = '', dados = null, ord = { col: null, dir: 1 }, filtroSit = '';
const COLS = [['remessa', 'Remessa'], ['situacao', 'Situação'], ['tempo', 'Tempo até o registro'], ['excedente', 'Excedente'], ['limite', 'Limite'],
  ['recebimento', 'Recebimento no SC'], ['deslacre', 'Deslacre'], ['checkin', 'Check-in'], ['inicioUsado', 'Prazo conta do'], ['vencimento', 'Prazo vence em'],
  ['registro', 'Registro da avaria'], ['registroFonte', 'Fonte do registro'], ['tipoRegistro', 'Tipo do bipe'], ['quemRegistrou', 'Quem registrou'], ['nRegistros', 'Bipes problemáticos'],
  ['ticket', 'Ticket de avaria'], ['ticketDeclaracao', 'Declaração do ticket'], ['desdeRecebimento', 'Desde o recebimento'], ['desdeDeslacre', 'Desde o deslacre']];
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
  return { scan: a['/operatingplatform/scanRecordQuery/listPage'], viagem: a['/transportation/tmsShipment/page'] };
}


const num = v => { const n = parseFloat(String(v).replace(',', '.')); return isFinite(n) && n > 0 ? n : 6; };
$('arConsultar').onclick = async () => {
  await lerToken();
  if (!token) return alert('Sem token. Abra o JMS (e navegue em alguma tela) e clique em Atualizar.');
  const rems = C.parseLista($('arLista').value);
  if (!rems.length) return alert('Cole ao menos uma remessa.');
  const base = $('arBase').value.trim() || C.CFG.BASE;
  const regra = { limiteH: num($('arLimite').value), inicio: $('arInicio').value, fonte: $('arFonte').value, agora: new Date() };
  const comTicket = $('arTicket').checked || regra.fonte !== 'bipe';
  ctrl = new AbortController(); $('arConsultar').disabled = true; $('arCancelar').disabled = false; $('arExportar').disabled = true; $('log').textContent = '';
  const cb = { log, progresso };
  try {
    const ap = await aprendidos();
    const op = { aprendidos: ap, signal: ctrl.signal, fetch: fetchJms, log };
    progresso(0.05, 'Consultando bipagens...');
    const scan = await C.consultarEmLotes(new C.ScanApi(token, op), rems, C.CFG.LOTE_REMESSAS, 'bipagens', { ...cb, progresso: (p, m) => progresso(0.05 + p * 0.45, m) });
    if (scan.falhas.size === rems.length) throw new Error('Todas as consultas de histórico falharam. Tente de novo em alguns minutos.');
    const carr = C.extrairCarregamento(scan.regs, base);
    const ids = [...new Set([...carr.values()].map(c => String(c.transferCode).toUpperCase()).filter(x => x && x !== 'NAN' && x !== 'NONE'))];
    let desl = new Map();
    if (ids.length) {
      progresso(0.55, 'Buscando viagens...');
      const v = await C.consultarEmLotes(new C.ViagemApi(token, op), ids, C.CFG.LOTE_IDS, 'trechos de viagem', { ...cb, progresso: (p, m) => progresso(0.55 + p * 0.25, m) });
      desl = C.extrairDeslacre(v.regs, base);
    }
    const tickets = new Map();
    if (comTicket) {
      progresso(0.82, 'Buscando tickets de avaria...');
      try {
        const hoje = new Date(), p2 = n => String(n).padStart(2, '0'), iso = d => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
        const fim = new Date(hoje.getTime() + 86400000), ini = new Date(hoje.getTime() - 60 * 86400000);
        const tk = await C.consultarEmLotes(new C.AvariaDetalheApi(token, { ...op, ini: iso(ini), fim: iso(fim), pedidos: '' }), rems, C.CFG.LOTE_REMESSAS, 'tickets de avaria', { ...cb, progresso: () => {} });
        tk.regs.forEach(t => { const k = String(t.waybillNo || '').trim(); const a = tickets.get(k); if (!a || String(t.declareTime) < String(a.declareTime)) tickets.set(k, t); });
        log(`${tickets.size} remessa(s) com ticket de avaria encontrado.`);
      } catch (e) { if (e instanceof C.TokenInvalido || e instanceof C.Cancelado) throw e; log('Não consegui buscar os tickets de avaria (' + e.message + '). Seguindo só com os bipes.'); }
    }
    const por = new Map();
    for (const h of scan.regs) { const k = String(h.billNo).trim(); if (!por.has(k)) por.set(k, []); por.get(k).push(h); }
    const linhas = rems.map(r => {
      const c = carr.get(r); const v = c ? desl.get(String(c.transferCode).toUpperCase()) : null;
      const x = A.analisar(r, por.get(r) || [], c, v, base, regra, tickets.get(r) || null);
      if (scan.falhas.has(r)) x.situacao = 'Erro na consulta';
      return x;
    });
    dados = { linhas, base, regra };
    log(`${linhas.length} remessas analisadas com limite de ${regra.limiteH} h.`);
    progresso(1, 'Concluído!'); $('arExportar').disabled = false; desenhar();
  } catch (e) {
    if (e instanceof C.Cancelado) { status('Cancelado pelo usuário.'); }
    else if (e instanceof C.TokenInvalido) { status('Token inválido ou expirado.', true); alert('O JMS recusou o token.\nMotivo: ' + e.message + '\n\nRecarregue (F5) a aba do JMS, clique em Atualizar aqui e tente de novo.'); }
    else { status('Erro no processamento.', true); log('ERRO: ' + e.message); alert(e.message); }
  } finally { $('arConsultar').disabled = false; $('arCancelar').disabled = true; ctrl = null; }
};
$('arCancelar').onclick = () => { if (ctrl) { ctrl.abort(); status('Cancelando...'); } };
$('filtro').addEventListener('input', desenhar);
document.querySelectorAll('.toolbar .tabs button').forEach(b => b.onclick = () => {
  document.querySelectorAll('.toolbar .tabs button').forEach(x => x.classList.toggle('on', x === b)); filtroSit = b.dataset.f || ''; desenhar();
});
const cor = s => /^Válida/.test(s) ? '#1b7f4b' : /^Inválida|vencido/.test(s) ? '#c8102e' : /revisar|Sem rec|Erro/.test(s) ? '#b26a00' : '';
function desenhar() {
  const T = $('tabela'), th = T.tHead, tb = T.tBodies[0]; th.innerHTML = ''; tb.innerHTML = '';
  if (!dados) { $('kpis').innerHTML = ''; return; }
  const l = dados.linhas, n = re => l.filter(r => re.test(r.situacao)).length;
  const val = n(/^Válida/), inv = n(/^Inválida/), sem = n(/^Sem registro/);
  const k = [['Remessas', l.length], ['Válidas (≤ ' + dados.regra.limiteH + 'h)', val], ['Inválidas', inv], ['Sem registro', sem], ['Revisar', n(/revisar|Sem recebimento|Sem histórico|Erro/)]];
  $('kpis').innerHTML = k.map(([a, v]) => `<div class="kpi"><b>${v}</b><span>${a}</span></div>`).join('');
  let rows = l; const f = $('filtro').value.trim().toLowerCase();
  if (filtroSit) rows = rows.filter(r => r.situacao.startsWith(filtroSit));
  if (f) rows = rows.filter(r => COLS.some(([c]) => String(r[c] ?? '').toLowerCase().includes(f)));
  if (ord.col) rows = [...rows].sort((a, b) => String(a[ord.col] ?? '').localeCompare(String(b[ord.col] ?? ''), 'pt-BR', { numeric: true }) * ord.dir);
  const tr = document.createElement('tr');
  COLS.forEach(([c, t]) => { const h = document.createElement('th'); h.textContent = t + (ord.col === c ? (ord.dir > 0 ? ' ▲' : ' ▼') : ''); h.onclick = () => { ord = { col: c, dir: ord.col === c ? -ord.dir : 1 }; desenhar(); }; tr.appendChild(h); });
  th.appendChild(tr);
  rows.forEach(r => { const x = document.createElement('tr'); COLS.forEach(([c]) => { const d = document.createElement('td'); d.textContent = r[c] ?? ''; if (c === 'situacao') { d.style.color = cor(r.situacao); d.style.fontWeight = '700'; } x.appendChild(d); }); tb.appendChild(x); });
}
$('arExportar').onclick = async () => {
  if (!dados) return;
  const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet('Arbitragem');
  ws.columns = COLS.map(([c, t]) => ({ header: t, key: c, width: Math.max(14, t.length + 4) }));
  dados.linhas.forEach(r => { const x = ws.addRow(r); const c = cor(r.situacao).replace('#', 'FF'); if (c) x.getCell(2).font = { bold: true, color: { argb: c } }; });
  ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }; ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E2A38' } };
  ws.views = [{ state: 'frozen', ySplit: 1, xSplit: 2 }]; ws.autoFilter = { from: 'A1', to: { row: 1, column: COLS.length } };
  const rs = wb.addWorksheet('Resumo'); rs.getColumn(1).width = 38; rs.getColumn(2).width = 12;
  rs.addRow(['Arbitragem de avarias · limite de ' + dados.regra.limiteH + ' h']).font = { bold: true, size: 14 };
  rs.addRow(['Prazo conta do', { deslacre: 'deslacre (sem deslacre, recebimento)', recebimento: 'recebimento no SC', cedo: 'mais cedo entre deslacre e recebimento' }[dados.regra.inicio]]);
  rs.addRow([]);
  rs.addRow(['Situação', 'Qtd']).font = { bold: true };
  A.ORDEM.concat(['Erro na consulta']).forEach(s => { const q = dados.linhas.filter(r => r.situacao === s).length; if (q) rs.addRow([s, q]); });
  rs.addRow(['Total', dados.linhas.length]).font = { bold: true };
  const buf = await wb.xlsx.writeBuffer(); const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const d = new Date(), p = n => String(n).padStart(2, '0'); a.download = `Arbitragem_${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}.xlsx`; a.click();
};
let tAuto = null;
lerToken();
