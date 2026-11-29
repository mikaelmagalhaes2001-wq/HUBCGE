'use strict';
const $ = id => document.getElementById(id);
const C = Core;
let ctrl = null, token = '', tokenManual = false, dados = null, aba = 'vis', ord = { col: null, dir: 1 }, baseRows = null;

const COLS_REL = ['Remessa', 'ID - Origem p/ CGE', 'Classificação ID', 'Base Origem (carregamento)', 'Data/Hora Carregamento Origem', 'Turno Carregamento',
  'Data Turno Carregamento', 'Lote Origem', 'Operador Carregamento Origem', 'Origem do Trecho', 'Linha da Viagem', 'Placa', 'Chegada CGE', 'Turno Chegada',
  'Deslacre CGE', 'Turno Deslacre', 'Data Turno Deslacre', 'Fim Descarga CGE', 'Descarga CGE (bipou?)', 'Colaborador Descarga', 'Hora Descarga', 'Turno Descarga', 'Status'];
const COLS_VIA = [['viagem', 'ID Viagem'], ['colab', 'Colaborador'], ['tipo', 'Tipo de bipagem'], ['qtd', 'Qtd bipagens'], ['ini', 'Primeira bipagem'], ['fim', 'Última bipagem']];
const COLS_COL = [['colab', 'Colaborador'], ['nv', 'Viagens'], ['qtd', 'Qtd bipagens'], ['tipo', 'Tipos de bipagem'], ['viagens', 'IDs das viagens']];

// ---------- chamadas ao JMS ----------
// Se houver uma aba do JMS aberta, a consulta sai por ela (mesma origem, cookies e cabeçalhos do site). Senão, direto do painel.
async function fetchJms(url, init) {
  let tabs = [];
  if (tokenManual) return fetch(url, init); // token colado: consulta direta, sem depender da aba do JMS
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

const PATHS = { scan: '/operatingplatform/scanRecordQuery/listPage', viagem: '/transportation/tmsShipment/page', descarga: '/transportation/trackingDeatil/unloading/scan/page' };
async function aprendidos() {
  const { aprendidos: a = {} } = await chrome.storage.session.get('aprendidos');
  return { scan: a[PATHS.scan], viagem: a[PATHS.viagem], descarga: a[PATHS.descarga] };
}

// ---------- token ----------
async function lerToken() {
  const { token: t, quando, manual } = await chrome.storage.session.get(['token', 'quando', 'manual']);
  token = C.limparToken(t || ''); tokenManual = !!manual && !!token;
  $('tkBox').textContent = token ? token.slice(0, 18) + '…' + token.slice(-6) : 'sem token';
  const min = quando ? Math.round((Date.now() - quando) / 60000) : 0;
  const orig = tokenManual ? 'colado' : 'capturado';
  $('tkEstado').textContent = token ? (min < 1 ? `● ${orig} agora há pouco` : `● ${orig} há ${min} min`) : '';
  $('tkEstado').style.color = token ? '#2e9d5b' : '';
}
chrome.storage.onChanged.addListener((c, area) => { if (area === 'session' && c.token) lerToken(); });
$('tkAtualizar').onclick = lerToken;
// Token colado à mão: guarda na sessão do navegador (mesmo lugar do capturado), mostra o estado e inicia se já há remessas.
async function aplicarToken() {
  const t = C.limparToken($('tkCole').value);
  if (!t) return;
  if (t.length < 16) { status('Token muito curto: confira se copiou o valor inteiro do authToken.', true); return; }
  await chrome.storage.session.set({ token: t, quando: Date.now(), manual: true });
  $('tkCole').value = ''; await lerToken();
  const temRem = baseRows ? baseRows.size : C.parseLista($('remessas').value).length;
  if (temRem && !ctrl) { status('Token aceito. Iniciando...'); $('gerar').click(); }
  else status('Token aceito. Cole as remessas e clique em Gerar.');
}
$('tkUsar').onclick = aplicarToken;
$('tkCole').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); aplicarToken(); } });
$('tkCole').addEventListener('paste', () => setTimeout(aplicarToken, 60));
$('tkAbrir').onclick = () => chrome.tabs.create({ url: 'https://jmsbr.jtjms-br.com/' });

// ---------- configurações ----------
let cfg = { base: C.CFG.BASE, cge: C.CFG.CGE_COD, regional: C.CFG.REGIONAL, scanSite: C.CFG.SCAN_SITE, janela: C.CFG.JANELA_DIAS, turnos: C.CFG.TURNOS };
function desenharTurnos() {
  const box = $('turnos'); box.innerHTML = '';
  cfg.turnos.forEach((t, i) => {
    const d = document.createElement('div'); d.className = 'turno';
    d.innerHTML = '<input class="tn"><input class="ti" type="time"><button class="ghost" title="remover">×</button>';
    d.querySelector('.tn').value = t.nome; d.querySelector('.ti').value = t.inicio;
    d.querySelector('button').onclick = () => { lerTurnosUI(); cfg.turnos.splice(i, 1); desenharTurnos(); };
    box.appendChild(d);
  });
}
function lerTurnosUI() {
  cfg.turnos = [...document.querySelectorAll('#turnos .turno')].map(d => ({ nome: d.querySelector('.tn').value.trim() || 'Turno', inicio: d.querySelector('.ti').value || '00:00' }));
}
function lerCfgUI() {
  cfg.base = baseOk($('base').value.trim()) ? $('base').value.trim() : C.CFG.BASE; cfg.cge = cgeOk($('cge').value.trim()) ? $('cge').value.trim() : C.CFG.CGE_COD;
  $('base').value = cfg.base; $('cge').value = cfg.cge;
  cfg.regional = $('regional').value.trim(); cfg.scanSite = $('scanSite').value.trim() || C.CFG.SCAN_SITE; cfg.janela = parseInt($('janela').value, 10) || C.CFG.JANELA_DIAS; lerTurnosUI();
}
const baseOk = v => !!v && !/^[a-z]+:\/\//i.test(v) && !/\d+\.\d+\.\d+/.test(v) && !/[\/:@]/.test(v);
const cgeOk = v => /^\d{3,6}$/.test(v || '');
async function carregarCfg() {
  const { cfg: c } = await chrome.storage.local.get('cfg'); if (c) cfg = { ...cfg, ...c };
  // config corrompida (ex.: autofill do Chrome gravou um endereço no campo "Base destino") -> volta ao padrão
  if (!baseOk(cfg.base)) cfg.base = C.CFG.BASE;
  if (!cgeOk(cfg.cge)) cfg.cge = C.CFG.CGE_COD;
  $('base').value = cfg.base; $('cge').value = cfg.cge; $('regional').value = cfg.regional ?? 'MG'; $('scanSite').value = cfg.scanSite; $('janela').value = cfg.janela; desenharTurnos();
}
$('addTurno').onclick = () => { lerTurnosUI(); cfg.turnos.push({ nome: 'Turno ' + (cfg.turnos.length + 1), inicio: '00:00' }); desenharTurnos(); };
$('salvarCfg').onclick = async () => { lerCfgUI(); await chrome.storage.local.set({ cfg }); status('Configurações salvas.'); };

// ---------- util UI ----------
const log = m => { const p = $('log'); p.textContent += `[${new Date().toLocaleTimeString('pt-BR')}] ${m}\n`; p.scrollTop = p.scrollHeight; };
const status = (m, erro) => { $('status').textContent = m; $('status').style.color = erro ? '#b00020' : ''; };
const progresso = (p, m) => { $('barra').style.width = Math.round(p * 100) + '%'; if (m) status(m); };
const fmtCel = v => v instanceof Date ? C.t2(v) : (v ?? '');
$('remessas').addEventListener('input', () => { $('qtd').textContent = C.parseLista($('remessas').value).length + ' remessas'; });
$('limpar').onclick = () => { $('remessas').value = ''; $('qtd').textContent = '0 remessas'; };

// ---------- base FBR (opcional) ----------
$('arqBase').addEventListener('change', async e => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const wb = new ExcelJS.Workbook(); await wb.xlsx.load(await f.arrayBuffer());
    const ws = wb.getWorksheet('Resultado') || wb.worksheets[0]; const m = new Map();
    ws.eachRow({ includeEmpty: false }, (row, n) => {
      if (n === 1) return;
      const r = []; for (let i = 1; i <= 20; i++) r.push(Fbr.celulaTexto(row.getCell(i).value));
      r[0] = r[0].replace(/\.0$/, ''); if (r[0] && !m.has(r[0])) m.set(r[0], r);
    });
    if (!m.size) throw new Error('Não encontrei remessas na coluna A.');
    baseRows = m; $('baseInfo').textContent = `${f.name}: ${m.size} remessas (colunas A–T mantidas).`;
    $('remessas').disabled = true; $('qtd').textContent = m.size + ' remessas (da base)';
  } catch (err) { baseRows = null; e.target.value = ''; alert('Não consegui ler a base: ' + err.message); }
});
$('limparBase').onclick = () => { baseRows = null; $('arqBase').value = ''; $('remessas').disabled = false; $('baseInfo').textContent = 'Opcional: traz as colunas A–T da planilha (as remessas vêm da coluna A).';
  $('qtd').textContent = C.parseLista($('remessas').value).length + ' remessas'; };

// ---------- execução ----------
$('gerar').onclick = async () => {
  await lerToken(); lerCfgUI();
  const rem = baseRows ? [...baseRows.keys()] : C.parseLista($('remessas').value);
  if (!token) return alert('Sem token. Cole o token no campo "Colar token" (menu da esquerda) ou abra o JMS e clique em Atualizar.');
  if (!rem.length) return alert('Cole pelo menos um número de remessa.');
  try { await chrome.runtime.sendMessage({ tipo: 'regras' }); } catch (e) {}
  ctrl = new AbortController(); $('gerar').disabled = true; $('cancelar').disabled = false; $('exportar').disabled = true; $('exportarFbr').disabled = true; $('faltaXlsx').disabled = true; $('log').textContent = '';
  progresso(0, 'Iniciando...');
  try {
    dados = await C.gerarRelatorio(token, rem, { base: cfg.base, cge: cfg.cge, scanSite: cfg.scanSite, janelaDias: cfg.janela, turnos: cfg.turnos, signal: ctrl.signal, fetch: fetchJms, aprendidos: await aprendidos() }, { log, progresso });
    const l = dados.linhas;
    log(`Resumo: ${l.filter(x => x['ID - Origem p/ CGE']).length} com ID, ${l.filter(x => x['Deslacre CGE']).length} com deslacre, ${l.filter(x => x['Descarga CGE (bipou?)'] === 'Sim').length} com bipe de descarga.`);
    dados.coletas = window.coletaRec && baseRows === window.coletaRec.base ? [window.coletaRec] : null;
    dados.turnos = cfg.turnos;
    dados.fbrRows = Fbr.montarLinhas({ remessas: rem, baseRows, resultado: dados, cfg });
    { const c = {}; for (const r of dados.fbrRows) c[r[32] || '—'] = (c[r[32] || '—'] || 0) + 1; log('Cruzamento: ' + Object.entries(c).map(([k, n]) => `${k}: ${n}`).join(' · ')); }
    status('Concluído! Confira a tabela e exporte.'); $('exportar').disabled = false; $('exportarFbr').disabled = false; $('faltaXlsx').disabled = false; ord = { col: null, dir: 1 };
    abrirAba('vis');
  } catch (e) {
    if (e instanceof C.Cancelado) { status('Cancelado pelo usuário.'); log('Processo cancelado.'); }
    else if (e instanceof C.TokenInvalido) { status('Token inválido ou expirado.', true); log('Token recusado: ' + e.message); alert('O JMS recusou o token.\nMotivo informado: ' + e.message + '\n\nCopie um token novo do JMS, cole em "Colar token" e tente de novo.'); }
    else { status('Erro no processamento.', true); log('ERRO: ' + e.message); alert(e.message); }
  } finally { $('gerar').disabled = false; $('cancelar').disabled = true; ctrl = null; }
};
$('diag').onclick = async () => {
  await lerToken(); lerCfgUI(); $('log').textContent = '';
  if (!token) return alert('Sem token. Cole o token no campo "Colar token" (menu da esquerda).');
  const ap = await aprendidos(); const op = { fetch: fetchJms, aprendidos: ap, scanSite: cfg.scanSite, janelaDias: 1 };
  const abas = await chrome.tabs.query({ url: 'https://jmsbr.jtjms-br.com/*' }).catch(() => []);
  log(`Aba do JMS aberta: ${abas.length ? 'sim' : 'NÃO (consulta direta)'}`);
  const testes = [['bipagens (scan)', 'scan', new C.ScanApi(token, op), ['0']], ['viagens', 'viagem', new C.ViagemApi(token, op), ['TESTE']], ['descarga', 'descarga', new C.DescargaApi(token, cfg.cge, op), 'TESTE']];
  for (const [nome, kind, api, itens] of testes) {
    log(`— ${nome}: cabeçalhos do site ${ap[kind] ? 'APRENDIDOS: ' + JSON.stringify(ap[kind]) : 'ainda não vistos (usando os do exe)'}`);
    try { const r = await api._req(1, itens); const t = await r.text(); log(`   HTTP ${r.status}: ${t.slice(0, 220)}`); } catch (e) { log('   ERRO: ' + e.message); }
  }
  log('Fim do teste. Se algum retornar "página não configurada", abra essa tela no JMS, faça uma busca e rode o teste de novo.');
};
$('cancelar').onclick = () => { if (ctrl) { ctrl.abort(); status('Cancelando...'); } };

// ---------- tabelas ----------
function abrirAba(nome) {
  aba = nome; document.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('on', x.dataset.aba === nome)); ord = { col: null, dir: 1 }; desenhar();
}
document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => abrirAba(b.dataset.aba));
// Painel visual: só redesenha quando os dados mudam, para não fechar a lista que a pessoa abriu
let visDe;
function mostrarVisual() {
  const v = aba === 'vis';
  $('faltaView').hidden = !v;
  for (const el of [document.querySelector('#saida .tbl'), $('kpis'), $('filtro'), $('rodape')]) el.style.display = v ? 'none' : '';
  if (!v) { FALTAVIS.fechar(); return v; }
  if (visDe !== dados) { visDe = dados; FALTAVIS.mostrar($('faltaView'), dados ? FALTA.recebimento(dados) : null); }
  return v;
}
$('filtro').addEventListener('input', desenhar);
function desenhar() {
  if (mostrarVisual()) return;
  const T = $('tabela'), th = T.tHead, tb = T.tBodies[0]; th.innerHTML = ''; tb.innerHTML = '';
  if (!dados) { $('kpis').innerHTML = ''; return; }
  const l = dados.linhas;
  const k = [['Remessas', l.length], ['Com ID', l.filter(x => x['ID - Origem p/ CGE']).length], ['Com deslacre', l.filter(x => x['Deslacre CGE']).length],
    ['Bipadas na descarga', l.filter(x => x['Descarga CGE (bipou?)'] === 'Sim').length], ['Sem ID / erro', l.filter(x => !x['ID - Origem p/ CGE'] || x['Classificação ID'] === 'Erro na consulta').length]];
  $('kpis').innerHTML = k.map(([n, v]) => `<div class="kpi"><b>${v}</b><span>${n}</span></div>`).join('');
  let cols, rows;
  if (aba === 'rel') { cols = COLS_REL.map(c => [c, c]); rows = l; }
  else if (aba === 'via') { cols = COLS_VIA; rows = dados.resumo; }
  else { cols = COLS_COL; rows = dados.colaboradores; }
  const f = $('filtro').value.trim().toLowerCase();
  if (f) rows = rows.filter(r => cols.some(([c]) => String(fmtCel(r[c])).toLowerCase().includes(f)));
  if (ord.col) rows = [...rows].sort((a, b) => { const x = a[ord.col], y = b[ord.col]; const r = (x instanceof Date && y instanceof Date) ? x - y : (typeof x === 'number' && typeof y === 'number') ? x - y : String(fmtCel(x)).localeCompare(String(fmtCel(y)), 'pt-BR', { numeric: true }); return r * ord.dir; });
  const tr = document.createElement('tr');
  cols.forEach(([c, t]) => { const h = document.createElement('th'); h.textContent = t + (ord.col === c ? (ord.dir > 0 ? ' ▲' : ' ▼') : ''); h.onclick = () => { ord = { col: c, dir: ord.col === c ? -ord.dir : 1 }; desenhar(); }; tr.appendChild(h); });
  th.appendChild(tr);
  const LIM = 5000, frag = document.createDocumentFragment();
  rows.slice(0, LIM).forEach(r => {
    const x = document.createElement('tr');
    if (aba === 'rel' && (r['Status'] === 'Erro na consulta')) x.className = 'err';
    else if (aba === 'rel' && r['Status'] !== 'OK') x.className = 'none'; else if (r.flag) x.className = r.flag;
    cols.forEach(([c]) => { const d = document.createElement('td'); d.textContent = fmtCel(r[c]); x.appendChild(d); });
    frag.appendChild(x);
  });
  tb.appendChild(frag);
  $('rodape').textContent = `${rows.length} linhas` + (rows.length > LIM ? ` (mostrando ${LIM}; a exportação leva todas)` : '');
}

// ---------- exportação ----------
// ExcelJS grava Date em UTC; cria-se a data "de parede" para a planilha mostrar o mesmo horário do JMS.
const paraExcel = d => d instanceof Date ? new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds())) : d;
function folha(wb, nome, cabecalho, linhas, larguras) {
  const ws = wb.addWorksheet(nome); ws.addRow(cabecalho);
  linhas.forEach(r => ws.addRow(r.map(paraExcel)));
  const h = ws.getRow(1); h.font = { bold: true, color: { argb: 'FFFFFFFF' } }; h.alignment = { vertical: 'center' };
  h.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFC8102E' } };
  ws.views = [{ state: 'frozen', ySplit: 1 }]; ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cabecalho.length } };
  cabecalho.forEach((c, i) => { const col = ws.getColumn(i + 1); col.width = larguras ? larguras[i] || 16 : Math.max(12, Math.min(40, c.length + 4));
    if (/Data\/Hora|Chegada|Deslacre CGE|Fim Descarga|Hora Descarga|bipagem$/i.test(c) && linhas.some(r => r[i] instanceof Date)) col.numFmt = 'dd/mm/yyyy hh:mm:ss'; });
  return ws;
}
$('exportar').onclick = async () => {
  if (!dados) return;
  try {
    const wb = new ExcelJS.Workbook(); const l = dados.linhas;
    folha(wb, 'Resultado', COLS_REL, l.map(r => COLS_REL.map(c => r[c])));
    folha(wb, 'Resumo por viagem', COLS_VIA.map(c => c[1]), dados.resumo.map(r => COLS_VIA.map(([c]) => r[c])));
    folha(wb, 'Por colaborador', COLS_COL.map(c => c[1]), dados.colaboradores.map(r => COLS_COL.map(([c]) => r[c])));
    folha(wb, 'Detalhe descarga', ['ID Viagem', 'Waybill', 'Saca/Pacote', 'Colaborador', 'Tipo de bipagem', 'Hora bipagem', 'Base', 'Destino', 'Cidade destino'],
      dados.detalhe.map(d => [d.viagem, d.billCode, d.packageCode, d.colab, d.tipo, d.hora, d.base, d.destino, d.cidade]));
    const buf = await wb.xlsx.writeBuffer();
    const a = document.createElement('a'); const n = new Date(); const p = x => String(x).padStart(2, '0');
    a.href = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    a.download = `Painel_CGE_${n.getFullYear()}${p(n.getMonth() + 1)}${p(n.getDate())}_${p(n.getHours())}${p(n.getMinutes())}.xlsx`; a.click();
    status('Planilha exportada.');
  } catch (e) { status('Não consegui exportar: ' + e.message, true); }
};

$('exportarFbr').onclick = async () => {
  if (!dados || !dados.fbrRows) return;
  try {
    const nome = Fbr.nomeArquivoPadrao(dados.fbrRows);
    const buf = await Fbr.gerarXlsx(JSZip, { rows: dados.fbrRows, colaboradores: dados.colaboradores, turnos: cfg.turnos, nomeArquivo: nome });
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    a.download = nome; a.click(); status('Planilha ' + nome + ' exportada.'); log('Exportado: ' + nome + ' (TDG com 2 tabelas dinâmicas + gráfico, Resultado, Por colaborador).');
  } catch (e) { status('Não consegui exportar: ' + e.message, true); log('ERRO export: ' + e.message); }
};

$('faltaXlsx').onclick = async () => {
  if (!dados) return;
  $('faltaXlsx').disabled = true;
  try {
    status('Montando a planilha visual...');
    const dia = $('recData') && $('recData').value, n = new Date(), p = x => String(x).padStart(2, '0');
    const { buf } = await FALTAXLSX.gerar(ExcelJS, JSZip, FALTA.recebimento(dados), { quando: n.toLocaleString('pt-BR'), periodo: baseRows && dia && /JMS/.test($('baseInfo').textContent) ? 'data-alvo ' + dia.split('-').reverse().join('/') : '' });
    const nome = `Sem_Bipe_Recebimento_Painel_${n.getFullYear()}${p(n.getMonth() + 1)}${p(n.getDate())}_${p(n.getHours())}${p(n.getMinutes())}.xlsx`;
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); a.download = nome; a.click();
    status('Planilha ' + nome + ' exportada.'); log('Exportado: ' + nome);
  } catch (e) { status('Não consegui exportar: ' + e.message, true); log('ERRO export: ' + e.message); }
  $('faltaXlsx').disabled = false;
};

mostrarVisual(); carregarCfg(); lerToken();
