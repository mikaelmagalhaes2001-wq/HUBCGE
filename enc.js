'use strict';
/* Módulo "Gerador ENC" (Expedido, mas não chegou): lista as viagens do dia, lê o "carregado mas não descarregado" de cada uma no JMS,
   baixa os IDs e gera as planilhas no formato do gerador de bases (5.000 por arquivo). Só leitura no JMS: consultas GET pela aba aberta. */
const $ = id => document.getElementById(id);
const BASE = '53102'; // CGE
const ESTADOS = { 0: 'Planejado', 1: 'Programado', 2: 'Carregando', 3: 'Em trânsito', 4: 'Concluído', 5: 'Cancelado' };
let viagens = [];          // {codigo, nome, estado, saidaPlan, tela, total, ids, msg, sel}
let rodando = false, cancelar = false;

const status = (m, erro) => { $('status').textContent = m; $('status').style.color = erro ? '#b00020' : ''; };
const progresso = p => { $('barra').style.width = Math.round(p * 100) + '%'; };
const log = m => { const p = $('log'); p.textContent += `[${new Date().toLocaleTimeString('pt-BR')}] ${m}\n`; p.scrollTop = p.scrollHeight; };
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const fmt = n => n == null ? '—' : Number(n).toLocaleString('pt-BR');

/* ---------- funções que rodam DENTRO da aba do JMS (mesma origem e sessão do site) ---------- */
async function jmsListar(a) {
  const T = localStorage.YL_TOKEN;
  if (!T) return { erro: 'sem token na aba do JMS: faça login e recarregue a aba' };
  const H = r => ({ 'Content-Type': 'application/json', authToken: T, lang: 'PT', langType: 'PT', timezone: 'GMT-0300', routeName: r });
  const get = async (p, o, r) => (await fetch('https://gw.jtjms-br.com' + p + '?' + new URLSearchParams(o), { headers: H(r) })).json();
  const out = [];
  for (let cur = 1; cur <= 50; cur++) {
    const j = await get('/transportation/tmsShipment/page', { current: cur, size: 200, searchType: 'manage', startDateTime: a.ini, endDateTime: a.fim }, 'monitoringSearch');
    if (j.code !== 1) return { erro: j.msg || ('código ' + j.code) };
    const rc = (j.data && j.data.records) || [];
    rc.forEach(x => out.push({ codigo: x.shipmentNo, nome: x.shipmentName, estado: x.shipmentState, saidaPlan: x.plannedDepartureTime, ini: x.startCode }));
    if (rc.length < 200 || out.length >= (j.data.total || 0)) break;
  }
  return { viagens: out };
}
async function jmsResumo(a) { // carregado mas não descarregado (número da tela) por viagem, na base
  const T = localStorage.YL_TOKEN;
  const H = { 'Content-Type': 'application/json', authToken: T, lang: 'PT', langType: 'PT', timezone: 'GMT-0300', routeName: 'monitoringSearchView' };
  const um = async c => {
    try {
      const r = await fetch('https://gw.jtjms-br.com/transportation/trackingDeatil/loading/scan/list?' + new URLSearchParams({ shipmentNo: c }), { headers: H });
      const j = await r.json();
      if (j.code !== 1 || !Array.isArray(j.data)) return { codigo: c, erro: j.msg || ('código ' + j.code) };
      const l = j.data.find(x => String(x.scanNetworkCode) === String(a.base));
      return { codigo: c, tela: l ? l.onlyLoadCount : null, total: l ? l.scanWaybillNum : null };
    } catch (e) { return { codigo: c, erro: String(e) }; }
  };
  const res = [];
  for (let i = 0; i < a.codigos.length; i += 6) res.push(...await Promise.all(a.codigos.slice(i, i + 6).map(um)));
  return res;
}
async function jmsIds(a) { // IDs "carregado e não descarregado" da viagem na base (from=1)
  const T = localStorage.YL_TOKEN;
  const sec = /^SRTR/i.test(a.codigo); // tarefa de linha secundária usa outra rota do JMS
  const path = sec ? '/transportation/tmsBranchTrackingDetail/loading/scan/page' : '/transportation/trackingDeatil/loading/scan/page';
  const H = { 'Content-Type': 'application/json', authToken: T, lang: 'PT', langType: 'PT', timezone: 'GMT-0300', routeName: sec ? 'brancTaskTrackSearchLoading' : 'monitoringSearchView' };
  const size = 60000, seen = new Set(), ids = [];   // página única: paginando, o JMS repete uns bipes e pula outros
  let total = null;
  for (let cur = 1; cur <= 20; cur++) {
    const r = await fetch('https://gw.jtjms-br.com' + path + '?' + new URLSearchParams({ current: cur, size, shipmentNo: a.codigo, scanNetworkCode: a.base, from: 1 }), { headers: H });
    const j = await r.json();
    if (j.code !== 1) return { erro: j.msg || ('código ' + j.code) };
    const rc = (j.data && j.data.records) || [];
    total = Number(j.data && j.data.total) || 0;
    const antes = seen.size;
    rc.forEach(x => { const b = String(x.billCode || '').trim(); if (b && !seen.has(b)) { seen.add(b); ids.push(b); } });
    if (rc.length < size || seen.size >= total || seen.size === antes) break;
  }
  return { total, ids };
}

/* ---------- aba do JMS ---------- */
async function abaJms() {
  const tabs = await chrome.tabs.query({ url: 'https://jmsbr.jtjms-br.com/*' });
  if (!tabs.length) throw new Error('Abra o JMS (jmsbr.jtjms-br.com) neste Chrome, faça login e tente de novo.');
  return tabs.find(t => t.active) || tabs[0];
}
async function noJms(func, args) {
  const tab = await abaJms();
  const [r] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, world: 'MAIN', func, args: [args] });
  if (!r || r.result == null) throw new Error('O JMS não respondeu. Recarregue a aba do JMS e tente de novo.');
  return r.result;
}

/* ---------- tabela ---------- */
function situacao(v) {
  if (v.msg) return `<span style="color:#b00020">${esc(v.msg)}</span>`;
  if (!v.ids) return v.tela === 0 ? 'Nada a gerar' : 'Aguardando';
  const d = v.tela != null ? v.tela - v.ids.length : null;
  if (d === 0) return '<span style="color:#15803d">Confere com a tela</span>';
  if (d != null) return `<span style="color:#b45309">Tela ${fmt(v.tela)} · baixados ${fmt(v.ids.length)} (diferença ${fmt(d)})</span>`;
  return 'Baixado';
}
function desenhar() {
  const tb = $('tabela').querySelector('tbody');
  $('tabela').querySelector('thead').innerHTML = '<tr><th></th><th>Viagem</th><th>Rota</th><th>Saída planejada</th><th>Estado</th><th style="text-align:right">Carregado, não descarregado (tela)</th><th style="text-align:right">IDs baixados</th><th>Conferência</th></tr>';
  tb.innerHTML = viagens.map((v, i) => `<tr><td><input type="checkbox" data-i="${i}" ${v.sel ? 'checked' : ''} ${rodando ? 'disabled' : ''}></td><td>${esc(v.codigo)}</td><td>${esc(v.nome || '')}</td><td>${esc(v.saidaPlan || '')}</td><td>${esc(ESTADOS[v.estado] || (v.estado == null ? '' : v.estado))}</td><td style="text-align:right">${fmt(v.tela)}</td><td style="text-align:right">${v.ids ? fmt(v.ids.length) : '—'}</td><td>${situacao(v)}</td></tr>`).join('');
  tb.querySelectorAll('input[type=checkbox]').forEach(c => c.onchange = () => { viagens[+c.dataset.i].sel = c.checked; kpis(); });
  kpis();
}
function unicos() { const s = new Set(); viagens.forEach(v => { if (v.sel && v.ids) v.ids.forEach(x => s.add(x)); }); return [...s]; }
function kpis() {
  const sel = viagens.filter(v => v.sel), baix = sel.filter(v => v.ids);
  const todos = baix.reduce((n, v) => n + v.ids.length, 0), u = unicos();
  const tam = Math.max(1, parseInt($('encTam').value, 10) || 5000);
  $('kpis').innerHTML = `<div class="kpi"><b>${fmt(viagens.length)}</b><span>viagens no período</span></div><div class="kpi"><b>${fmt(sel.length)}</b><span>selecionadas</span></div>` +
    `<div class="kpi"><b>${fmt(sel.reduce((n, v) => n + (v.tela || 0), 0))}</b><span>carregado, não descarregado (tela)</span></div><div class="kpi"><b>${fmt(u.length)}</b><span>IDs únicos baixados${todos > u.length ? ' (' + fmt(todos - u.length) + ' repetidos entre viagens)' : ''}</span></div><div class="kpi"><b>${u.length ? Math.ceil(u.length / tam) : 0}</b><span>arquivo(s) de até ${fmt(tam)}</span></div>`;
  $('encBaixar').disabled = rodando || !sel.length;
  $('encGerar').disabled = rodando || !u.length;
}

/* ---------- ações ---------- */
function intervalo() {
  const a = $('encDe').value, b = $('encAte').value || a;
  if (!a) throw new Error('Escolha o dia.');
  if ((new Date(b) - new Date(a)) / 864e5 > 30) throw new Error('O JMS aceita no máximo 31 dias.');
  return { ini: a + ' 00:00:00', fim: b + ' 23:59:59' };
}
async function listar() {
  if (rodando) return; rodando = true; cancelar = false; $('encListar').disabled = true; progresso(0);
  try {
    const { ini, fim } = intervalo();
    status('Listando as viagens do período no JMS…'); log(`Período ${ini} a ${fim} (saída planejada).`);
    const l = await noJms(jmsListar, { ini, fim });
    if (l.erro) throw new Error(l.erro);
    const manual = ($('encExtra').value.match(/[A-Za-z0-9-]{8,40}/g) || []).map(s => s.toUpperCase());
    const mapa = new Map(l.viagens.map(v => [v.codigo, v]));
    manual.forEach(c => { if (!mapa.has(c)) mapa.set(c, { codigo: c, nome: '(informada)', estado: null, saidaPlan: '' }); });
    viagens = [...mapa.values()].filter(v => v.estado !== 5).map(v => ({ ...v, tela: null, total: null, ids: null, msg: '', sel: false }));
    log(`${l.viagens.length} viagens no período; ${viagens.length} sem as canceladas.`);
    status('Lendo o “carregado mas não descarregado” de cada viagem…');
    const prin = viagens.filter(v => !/^SRTR/i.test(v.codigo));
    const res = prin.length ? await noJms(jmsResumo, { codigos: prin.map(v => v.codigo), base: BASE }) : [];
    const pm = new Map(res.map(r => [r.codigo, r]));
    viagens.forEach(v => {
      const r = pm.get(v.codigo);
      if (r) { if (r.erro) v.msg = r.erro; else { v.tela = r.tela; v.total = r.total; } }
      v.sel = /^SRTR/i.test(v.codigo) ? true : (v.tela || 0) > 0;
    });
    // só ficam na lista as viagens com algo carregado no CGE (ou as informadas à mão)
    viagens = viagens.filter(v => v.nome === '(informada)' || (v.tela || 0) > 0 || v.msg);
    viagens.sort((a, b) => String(a.saidaPlan).localeCompare(String(b.saidaPlan)));
    log(`${viagens.length} viagem(ns) com volume carregado no CGE e não descarregado.`);
    status(viagens.length ? 'Viagens listadas. Confira a seleção e clique em Baixar IDs.' : 'Nenhuma viagem com carregado e não descarregado neste período.');
  } catch (e) { status(e.message || String(e), true); log('ERRO: ' + (e.message || e)); }
  rodando = false; $('encListar').disabled = false; desenhar(); progresso(1);
}
async function baixar() {
  if (rodando) return; const sel = viagens.filter(v => v.sel); if (!sel.length) return;
  rodando = true; cancelar = false; $('encCancelar').disabled = false; $('encListar').disabled = true; desenhar();
  let ok = 0;
  try {
    for (let i = 0; i < sel.length; i++) {
      if (cancelar) { log('Cancelado.'); break; }
      const v = sel[i]; status(`Baixando IDs ${i + 1}/${sel.length}: ${v.codigo}…`); progresso(i / sel.length);
      v.msg = '';
      try {
        const r = await noJms(jmsIds, { codigo: v.codigo, base: BASE });
        if (r.erro) { v.msg = r.erro; log(`${v.codigo}: ${r.erro}`); }
        else { v.ids = r.ids; if (v.tela == null) v.tela = r.total; ok++; log(`${v.codigo}: ${fmt(r.ids.length)} IDs únicos (JMS informa ${fmt(r.total)}; tela ${fmt(v.tela)}).`); }
      } catch (e) { v.msg = e.message || String(e); log(`${v.codigo}: ${v.msg}`); }
      desenhar();
    }
    status(cancelar ? 'Cancelado.' : `Pronto: ${ok} de ${sel.length} viagem(ns) baixadas.`);
  } finally { rodando = false; $('encCancelar').disabled = true; $('encListar').disabled = false; progresso(1); desenhar(); }
}
function salvar(nome, bytes, tipo) {
  const url = URL.createObjectURL(new Blob([bytes], { type: tipo }));
  const a = document.createElement('a'); a.href = url; a.download = nome; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
function gerar() {
  const u = unicos(); if (!u.length) return;
  const tam = Math.max(1, parseInt($('encTam').value, 10) || 5000), st = EncXlsx.stamp(), ch = EncXlsx.chunks(u, tam);
  const X = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  if (ch.length === 1) salvar(EncXlsx.fileName(0, 1, st), EncXlsx.buildXlsx(ch[0]), X);
  else salvar(st + '.zip', EncXlsx.zip(ch.map((c, i) => [EncXlsx.fileName(i, ch.length, st), EncXlsx.buildXlsx(c)])), 'application/zip');
  log(`Gerado: ${fmt(u.length)} IDs únicos em ${ch.length} arquivo(s) (${st}).`); status(`Planilha(s) gerada(s): ${fmt(u.length)} IDs em ${ch.length} arquivo(s).`);
}

/* ---------- início ---------- */
(function () {
  const hoje = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  $('encDe').value = hoje; $('encAte').value = hoje;
  $('encListar').onclick = listar; $('encBaixar').onclick = baixar; $('encGerar').onclick = gerar;
  $('encCancelar').onclick = () => { cancelar = true; };
  $('encTam').oninput = kpis;
  $('encTodas').onclick = () => { viagens.forEach(v => v.sel = true); desenhar(); };
  $('encNenhuma').onclick = () => { viagens.forEach(v => v.sel = false); desenhar(); };
  desenhar();
})();
