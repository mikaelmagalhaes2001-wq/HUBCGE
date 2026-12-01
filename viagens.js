'use strict';
/* Viagens por destino: lista as viagens que SAÍRAM de uma origem (padrão CGE) para um destino (texto, ex.: IPN) em um dia, com
   placa, motorista, transportadora, horários e paradas. Somente leitura no JMS, com a sessão (token) do próprio usuário. */
const $ = (id) => document.getElementById(id);
const C = Core;
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
const p2 = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const somaDia = (dia, n) => { const d = new Date(dia + 'T00:00:00'); d.setDate(d.getDate() + n); return iso(d); };
const dh = (s) => (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(s || '') ? s.slice(8, 10) + '/' + s.slice(5, 7) + ' ' + s.slice(11, 16) : (s || '—'));
const semAcento = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const ST = { 0: 'Planejado', 1: 'Programado', 2: 'Carregando', 3: 'Em trânsito', 4: 'Concluído', 5: 'Cancelado' };
// colunas: [título, função que lê o registro do JMS]
const COLS = [
  ['Tarefa', (r) => r.shipmentNo], ['Rota', (r) => r.shipmentSimpleName || r.shipmentName || r.lineSimpleName],
  ['Origem', (r) => [r.startCode, r.startName].filter(Boolean).join(' · ')], ['Destino', (r) => [r.endCode, r.endName].filter(Boolean).join(' · ')],
  ['Placa', (r) => r.plateNumber], ['Semirreboque', (r) => [r.trailerNumber, r.plateNumberTwo, r.plateNumberTwo2].filter(Boolean).join(' / ')],
  ['Motorista', (r) => r.driverName], ['Contato', (r) => r.driverContact], ['Transportadora', (r) => r.carrierName],
  ['Status', (r) => ST[Number(r.shipmentState)] || r.shipmentState], ['Pedidos', (r) => r.scanMainWaybillNum], ['Km', (r) => r.totalGoogleMileage],
  ['Partida planejada', (r) => dh(r.plannedDepartureTime)], ['Check-in', (r) => dh(r.startSignTime)], ['Lacre', (r) => dh(r.actuallockTime)],
  ['Saída real', (r) => dh(r.actualDepartureTime)], ['Chegada planejada', (r) => dh(r.plannedArrivalTime)], ['Chegada real', (r) => dh(r.actualArrivalTime)],
];
let ctrl = null, lista = [], selecionada = null;

const log = (t) => { const l = $('vgLog'); l.hidden = false; l.textContent += new Date().toLocaleTimeString('pt-BR') + '  ' + t + '\n'; l.scrollTop = 1e9; };
async function lerToken() { const { token: t } = await chrome.storage.session.get(['token']); return C.limparToken(t || ''); }
async function fetchJms(url, init) {
  let tabs = [];
  try { tabs = await chrome.tabs.query({ url: 'https://jmsbr.jtjms-br.com/*' }); } catch (_) {}
  if (!tabs.length) return fetch(url, init);
  if (init.signal && init.signal.aborted) throw new C.Cancelado('Cancelado');
  const { signal, ...ini } = init;
  const [res] = await chrome.scripting.executeScript({ target: { tabId: tabs[0].id }, args: [url, ini], func: async (u, i) => { try { const r = await fetch(u, i); return { status: r.status, ok: r.ok, texto: await r.text() }; } catch (e) { return { erro: String(e) }; } } });
  const r = res && res.result;
  if (!r) throw new TypeError('sem resposta da aba do JMS');
  if (r.erro) throw new TypeError(r.erro);
  return { status: r.status, ok: r.ok, text: async () => r.texto, json: async () => JSON.parse(r.texto) };
}
const opApi = () => ({ fetch: fetchJms, signal: ctrl && ctrl.signal, log: () => {}, pausa: 150 });

// em que dia a viagem "carregou/saiu": qualquer um destes horários caindo no dia escolhido
const CAMPOS_DIA = [['actualDepartureTime', 'saída real'], ['actuallockTime', 'lacre'], ['startSignTime', 'check-in'], ['plannedDepartureTime', 'partida planejada']];
const noDia = (r, dia) => { for (const [k, nome] of CAMPOS_DIA) if (String(r[k] || '').slice(0, 10) === dia) return nome; return ''; };

async function consultar() {
  const token = await lerToken();
  if (!token) { alert('Sem token do JMS\nCole o token do JMS (módulo Token) e tente de novo.'); return; }
  const dia = $('vgDia').value, base = $('vgOrigem').value.trim() || C.CFG.CGE_COD, dest = semAcento($('vgDest').value.trim());
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) { alert('Informe o dia.'); return; }
  ctrl = new AbortController(); $('vgIr').disabled = true; $('vgParar').disabled = false; $('vgErro').textContent = ''; $('vgLog').textContent = ''; selecionada = null; $('vgDet').hidden = true;
  $('vgStatus').textContent = 'Consultando o JMS…';
  try {
    const ini = somaDia(dia, -1) + ' 00:00:00', fim = somaDia(dia, 1) + ' 23:59:59';
    log(`Viagens com origem ${base}, ${ini.slice(0, 10)} a ${fim.slice(0, 10)} (o dia escolhido fica no meio).`);
    const api = new C.SaidaListaApi(token, opApi());
    const regs = await api.lote({ ini, fim, startCode: base });
    const unicas = [...new Map(regs.map((r) => [r.shipmentNo, r])).values()];
    log(`${unicas.length} viagem(ns) da origem no período.`);
    const mostrarCanc = $('vgCanc').checked;
    lista = unicas.filter((r) => {
      if (!mostrarCanc && Number(r.shipmentState) === 5) return false;
      if (dest) { const alvo = semAcento([r.endCode, r.endName, r.shipmentName, r.shipmentSimpleName, r.lineSimpleName].join(' ')); if (!alvo.includes(dest)) return false; }
      r.__dia = noDia(r, dia); return !!r.__dia;
    }).sort((a, b) => String(a.actualDepartureTime || a.actuallockTime || a.plannedDepartureTime).localeCompare(String(b.actualDepartureTime || b.actuallockTime || b.plannedDepartureTime)));
    $('vgStatus').textContent = '';
    desenhar(dia, base, $('vgDest').value.trim(), unicas.length);
  } catch (e) {
    const msg = e instanceof C.TokenInvalido ? 'O JMS recusou o token (sessão expirada?). Atualize o token no módulo Token e tente de novo.' : e instanceof C.Cancelado ? 'Consulta cancelada.' : String((e && e.message) || e);
    $('vgErro').textContent = msg; $('vgStatus').textContent = '';
  } finally { $('vgIr').disabled = false; $('vgParar').disabled = true; }
}

function desenhar(dia, base, dest, totalOrigem) {
  const q = (dest ? ` para “${esc(dest)}”` : '') + ` · ${dia.slice(8, 10)}/${dia.slice(5, 7)}/${dia.slice(0, 4)}`;
  $('vgResumo').innerHTML = `<span><b>${lista.length}</b> viagem(ns) saindo de ${esc(base)}${q}</span><span class="vgmu">(de ${totalOrigem} no período consultado)</span>` +
    (lista.length ? `<span class="acoes"><button id="vgCsv">Baixar CSV (Excel)</button><button id="vgCopia">Copiar tabela</button></span>` : '');
  if (!lista.length) { $('vgTab').innerHTML = '<p style="padding:16px;margin:0">Nenhuma viagem encontrada com esses filtros. Confira o texto do destino (tente só “IPN”), a origem e o dia. Se a viagem existe no JMS, marque também “mostrar canceladas”.</p>'; return; }
  $('vgTab').innerHTML = '<table><thead><tr>' + COLS.map((c) => `<th>${esc(c[0])}</th>`).join('') + '<th>No dia por</th><th></th></tr></thead><tbody>' +
    lista.map((r, i) => '<tr data-i="' + i + '">' + COLS.map(([t, f]) => {
      const v = f(r), cls = (t === 'Pedidos' || t === 'Km') ? ' class="n"' : '';
      if (t === 'Status') return `<td><span class="tg s${Number(r.shipmentState)}">${esc(v)}</span></td>`;
      return `<td${cls}>${esc(v == null || v === '' ? '—' : v)}</td>`;
    }).join('') + `<td>${esc(r.__dia)}</td><td><button data-v="${i}">Detalhes</button></td></tr>`).join('') + '</tbody></table>';
  $('vgCsv').onclick = baixarCsv; $('vgCopia').onclick = copiar;
}
const tabela = () => [COLS.map((c) => c[0])].concat(lista.map((r) => COLS.map(([, f]) => { const v = f(r); return v == null ? '' : String(v); })));
function baixarCsv() {
  const csv = '﻿' + tabela().map((l) => l.map((c) => '"' + c.replace(/"/g, '""') + '"').join(';')).join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = `viagens_${($('vgOrigem').value.trim() || 'origem')}_${($('vgDest').value.trim() || 'todas').replace(/\W+/g, '')}_${$('vgDia').value}.csv`;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
async function copiar() {
  const t = tabela().map((l) => l.join('\t')).join('\n');
  try { await navigator.clipboard.writeText(t); $('vgStatus').textContent = 'Tabela copiada: cole no Excel.'; } catch (_) { $('vgStatus').textContent = 'Não consegui copiar; use o CSV.'; }
  setTimeout(() => { $('vgStatus').textContent = ''; }, 4000);
}

// detalhes de uma viagem: todos os campos da lista + as paradas (carregamento, lacre, saída) da rota
async function detalhes(i) {
  const r = lista[i]; selecionada = i;
  document.querySelectorAll('#vgTab tr').forEach((t) => t.classList.toggle('sel', t.dataset.i === String(i)));
  const campos = Object.entries(r).filter(([k, v]) => k !== '__dia' && v !== null && v !== '' && typeof v !== 'object');
  $('vgDet').hidden = false;
  $('vgDet').innerHTML = `<h2>Viagem ${esc(r.shipmentNo)} · ${esc(r.plateNumber || '')}</h2><h3>Todos os dados da viagem no JMS</h3><dl>` + campos.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('') + '</dl><h3>Paradas e horários da rota</h3><div id="vgParadas">Lendo as paradas…</div>';
  $('vgDet').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  try {
    const token = await lerToken(); ctrl = new AbortController();
    const d = await new C.SaidaDetalheApi(token, { ...opApi(), esperas: [2] }).pagina(r.shipmentNo, 1);
    const ps = ((d.shipmentDetail || {}).tmsShipmentStopVOList || []).slice().sort((a, b) => (a.sortNum || 0) - (b.sortNum || 0));
    if (selecionada !== i) return;
    const H = [['sortNum', '#'], ['networkCode', 'Unidade'], ['plannedArrivalTime', 'Chegada plan.'], ['actualArrivalTime', 'Chegada real'], ['plannedDepartureTime', 'Saída plan.'], ['actualDepartureTime', 'Saída real'], ['loadStartTime', 'Início carga'], ['loadEndTime', 'Fim carga'], ['lockTime', 'Lacre'], ['unlockTime', 'Deslacre'], ['mileage', 'Km']];
    $('vgParadas').innerHTML = ps.length ? '<div class="rolar"><table><thead><tr>' + H.map((h) => `<th>${h[1]}</th>`).join('') + '</tr></thead><tbody>' +
      ps.map((p) => '<tr>' + H.map(([k]) => `<td>${esc(/Time$/.test(k) ? dh(p[k]) : (p[k] == null || p[k] === '' ? '—' : p[k]))}</td>`).join('') + '</tr>').join('') + '</tbody></table></div>' : 'O JMS não devolveu paradas para esta viagem.';
  } catch (e) { if (selecionada === i) $('vgParadas').textContent = 'Não consegui ler as paradas: ' + String((e && e.message) || e); }
}

$('vgDia').value = iso(new Date(Date.now() - 86400000));   // ontem
$('vgOrigem').value = C.CFG.CGE_COD;
$('vgIr').addEventListener('click', consultar);
$('vgParar').addEventListener('click', () => { if (ctrl) ctrl.abort(); });
$('vgTab').addEventListener('click', (e) => { const b = e.target.closest('button[data-v]'); if (b) detalhes(Number(b.dataset.v)); });
['vgDest', 'vgOrigem'].forEach((id) => $(id).addEventListener('keydown', (e) => { if (e.key === 'Enter') consultar(); }));
