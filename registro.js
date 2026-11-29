'use strict';
/* Módulo "Sem bipe na expedição (D-2)" — página própria, independente do FBR (painel.js não é usado nem alterado).
   Fluxo: token (capturado pelo background) -> cabeçalhos do site -> baixa a lista de pedidos sem movimentação (1000/página)
          -> aplica a regra do gestor (data D-2 + 3 ocorrências excluídas) -> tabela na tela e planilha .xlsx. */
const $ = id => document.getElementById(id);
const C = Core, R = RegCore;
let ctrl = null, token = '', dados = null, ord = { col: null, dir: 1 };
const COLS = [['remessa','Remessa'],['recebido','Recebido no SC'],['bipeRecebimento','Bipe de recebimento'],['operador','Operador'],['idViagem','ID da viagem'],['linha','Linha'],['deslacre','Deslacre'],['checkin','Check-in'],['contagem','Prazo conta do'],['venceEm','Vence em'],['prazoRestante','Prazo restante (6h)'],['situacao','Situação'],['ultimoBipe','Último bipe no SC']];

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


$('regConsultar').onclick = async () => {
  await lerToken();
  if (!token) return alert('Sem token. Abra o JMS (e navegue em alguma tela) e clique em Atualizar.');
  const rems = C.parseLista($('regLista').value);
  if (!rems.length) return alert('Cole ao menos uma remessa.');
  const base = $('regBase').value.trim() || C.CFG.BASE;
  ctrl = new AbortController(); $('regConsultar').disabled = true; $('regCancelar').disabled = false; $('regExportar').disabled = true; $('log').textContent = '';
  const cb = { log, progresso };
  try {
    const ap = await aprendidos();
    const op = { aprendidos: ap, signal: ctrl.signal, fetch: fetchJms, log };
    progresso(0.05, 'Consultando bipagens...');
    const scan = await C.consultarEmLotes(new C.ScanApi(token, op), rems, C.CFG.LOTE_REMESSAS, 'bipagens', { ...cb, progresso: (p, m) => progresso(0.05 + p * 0.55, m) });
    const carr = C.extrairCarregamento(scan.regs, base);
    const ids = [...new Set([...carr.values()].map(c => String(c.transferCode).toUpperCase()).filter(x => x && x !== 'NAN' && x !== 'NONE'))];
    let desl = new Map();
    if (ids.length) {
      progresso(0.65, 'Buscando viagens...');
      const v = await C.consultarEmLotes(new C.ViagemApi(token, op), ids, C.CFG.LOTE_IDS, 'trechos de viagem', { ...cb, progresso: (p, m) => progresso(0.65 + p * 0.3, m) });
      desl = C.extrairDeslacre(v.regs, base);
    }
    const por = new Map();
    for (const h of scan.regs) { const k = String(h.billNo).trim(); if (!por.has(k)) por.set(k, []); por.get(k).push(h); }
    const agora = new Date();
    const linhas = rems.map(r => {
      const c = carr.get(r); const v = c ? desl.get(String(c.transferCode).toUpperCase()) : null;
      const x = R.analisarRemessa(r, por.get(r) || [], c, v, base, agora);
      if (scan.falhas.has(r)) x.situacao = 'Erro na consulta';
      return x;
    });
    dados = { linhas, base, agora };
    log(`${linhas.length} remessas analisadas.`);
    progresso(1, 'Concluído!'); $('regExportar').disabled = false; desenhar();
  } catch (e) {
    if (e instanceof C.Cancelado) { status('Cancelado pelo usuário.'); }
    else if (e instanceof C.TokenInvalido) { status('Token inválido ou expirado.', true); alert('O JMS recusou o token.\nMotivo: ' + e.message + '\n\nRecarregue (F5) a aba do JMS, clique em Atualizar aqui e tente de novo.'); }
    else { status('Erro no processamento.', true); log('ERRO: ' + e.message); alert(e.message); }
  } finally { $('regConsultar').disabled = false; $('regCancelar').disabled = true; ctrl = null; }
};
$('regCancelar').onclick = () => { if (ctrl) { ctrl.abort(); status('Cancelando...'); } };
$('filtro').addEventListener('input', desenhar);
function desenhar() {
  const T = $('tabela'), th = T.tHead, tb = T.tBodies[0]; th.innerHTML = ''; tb.innerHTML = '';
  if (!dados) { $('kpis').innerHTML = ''; return; }
  const l = dados.linhas, n = s => l.filter(r => r.situacao === s).length;
  const k = [['Remessas', l.length], ['Recebidas no SC', l.filter(r => r.recebido === 'Sim').length], ['Dentro do prazo', n('Dentro do prazo')], ['Prazo vencido', n('Prazo vencido')], ['Sem viagem para o SC', n('Sem viagem para o SC')], ['Sem histórico', n('Sem histórico')]];
  $('kpis').innerHTML = k.map(([a, v]) => `<div class="kpi"><b>${v}</b><span>${a}</span></div>`).join('');
  let rows = l; const f = $('filtro').value.trim().toLowerCase();
  if (f) rows = rows.filter(r => COLS.some(([c]) => String(r[c] ?? '').toLowerCase().includes(f)));
  if (ord.col) rows = [...rows].sort((a, b) => String(a[ord.col] ?? '').localeCompare(String(b[ord.col] ?? ''), 'pt-BR', { numeric: true }) * ord.dir);
  const tr = document.createElement('tr');
  COLS.forEach(([c, t]) => { const h = document.createElement('th'); h.textContent = t + (ord.col === c ? (ord.dir > 0 ? ' ▲' : ' ▼') : ''); h.onclick = () => { ord = { col: c, dir: ord.col === c ? -ord.dir : 1 }; desenhar(); }; tr.appendChild(h); });
  th.appendChild(tr);
  rows.forEach(r => { const x = document.createElement('tr'); COLS.forEach(([c]) => { const d = document.createElement('td'); d.textContent = r[c] ?? ''; x.appendChild(d); }); tb.appendChild(x); });
}
$('regExportar').onclick = async () => {
  if (!dados) return;
  const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet('Registro inteligente');
  ws.columns = COLS.map(([c, t]) => ({ header: t, key: c, width: Math.max(14, t.length + 4) }));
  dados.linhas.forEach(r => ws.addRow(r)); ws.getRow(1).font = { bold: true }; ws.views = [{ state: 'frozen', ySplit: 1 }];
  const buf = await wb.xlsx.writeBuffer(); const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const d = new Date(), p = n => String(n).padStart(2, '0'); a.download = `Registro_inteligente_${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}.xlsx`; a.click();
};
let tAuto = null;
$('regLista').addEventListener('input', () => {
  if (!$('regAuto').checked) return; clearTimeout(tAuto);
  tAuto = setTimeout(() => { if (!ctrl && /\d{10,}\s*$/.test($('regLista').value)) $('regConsultar').click(); }, 700);
});
lerToken();
