'use strict';
/* Tela "Indicadores teste Mikael": lê os relatórios oficiais do JMS para o dia escolhido e os 6 anteriores. Somente leitura. */
const $ = id => document.getElementById(id);
const C = Core, X = INDT;
let ctrl = null, token = '', D = null;

const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
const status = (m, erro) => { $('status').textContent = m; $('status').style.color = erro ? '#b00020' : ''; };
const progresso = (p, m) => { $('barra').style.width = Math.round(p * 100) + '%'; if (m) status(m); };
const n0 = v => (v === null || v === undefined ? '—' : Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 2 }));
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const mesNome = m => MESES[Number(m.slice(5, 7)) - 1] + '/' + m.slice(0, 4);
const faixaNome = () => D.faixa.ini.slice(8, 10) + '/' + D.faixa.ini.slice(5, 7) + ' a ' + D.faixa.fim.slice(8, 10) + '/' + D.faixa.fim.slice(5, 7);
const nomePer = () => (D.faixa ? faixaNome() : D.mes ? mesNome(D.mes) : 'últimos 30 dias');
const br = d => (d === 'MES' ? (D.faixa ? faixaNome() : D.mes ? mesNome(D.mes) : '30 dias') : d.slice(8, 10) + '/' + d.slice(5, 7));
const longo = () => !!(D && (D.mes || D.longo));   // mês ou 30 dias: tem consolidado e visão do período
const curtoDia = d => (D.dias.length > 10 ? d.slice(8, 10) : br(d));   // rótulo estreito quando há muitos dias
const periodo = () => (D.faixa ? 'período escolhido' : D.mes ? 'mês' : longo() ? 'período de 30 dias' : 'semana');
const nosDias = () => (D.faixa ? 'nos ' + D.dias.length + ' dias da janela escolhida' : D.mes ? 'nos dias de ' + mesNome(D.mes) : 'nos ' + D.dias.length + ' dias');
const hojeJms = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
const duracao = m => (m === null || m === undefined ? '—' : (m < 0 ? '-' : '') + (Math.abs(m) >= 60 ? Math.floor(Math.abs(m) / 60) + 'h' + String(Math.round(Math.abs(m) % 60)).padStart(2, '0') : Math.round(Math.abs(m)) + ' min'));

async function lerToken() {
  const { token: t } = await chrome.storage.session.get(['token']);
  token = C.limparToken(t || ''); return token;
}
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
const opcoes = () => ({ signal: ctrl.signal, fetch: fetchJms, log() {}, pausa: 150, esperas: [3, 10] });
const parar = e => e instanceof C.TokenInvalido || e instanceof C.Cancelado;
async function pool(lista, n, fn) { let i = 0; await Promise.all(Array.from({ length: Math.min(n, lista.length) }, async () => { while (i < lista.length) { const k = i++; await fn(lista[k], k); } })); }

// uma consulta de um indicador em um dia; indicadores que usam a mesma consulta dividem o resultado
async function consultar(ind, dia, cfg, memo) {
  let regs;
  if (ind.api) {
    const k = ind.api + dia;
    if (!memo.has(k)) memo.set(k, new C[ind.api](token, { ...opcoes(), ini: dia, fim: dia, centro: cfg.centro }).lote([]));
    regs = await memo.get(k);
  } else {
    const corpo = ind.corpo(dia, cfg), k = ind.caminho + JSON.stringify(corpo);
    if (!memo.has(k)) memo.set(k, new C.RelatorioApi(token, ind.caminho, ind.rota, opcoes()).linhas(corpo));
    regs = await memo.get(k);
  }
  return ind.ler(regs, cfg, dia);
}

// períodos longos são lidos em blocos de 7 dias (o JMS limita a janela das listas de viagens)
async function listaViagensPeriodo(centro, ini, fim, avisar) {
  const todos = [];
  for (let a = ini; a <= fim; a = X.soma(a, 7)) { const b = X.soma(a, 6) > fim ? fim : X.soma(a, 6); todos.push(...await listaViagens(centro, a, b, avisar)); }
  return todos;
}
async function listaViagens(centro, ini, fim, avisar) {
  const jan = { ini: ini + ' 00:00:00', fim: fim + ' 23:59:59' };
  const out = (await new C.SaidaListaApi(token, opcoes()).lote({ startCode: centro, ...jan }));
  const chegam = await new C.ViagemParaBaseApi(token, centro, opcoes()).lote(jan);
  const todos = out.concat(chegam);
  for (const extra of [{ startCode: centro }, { endCode: centro }]) {
    for (let p = 1; p <= 60; p++) {
      const res = await fetchJms('https://gw.jtjms-br.com/transportation/tmsBranchTrackingDetail/page', { method: 'POST', signal: ctrl.signal,
        headers: { authToken: token, lang: 'PT', langType: 'PT', timezone: 'GMT-0300', routeName: 'brancTaskTrackSearch', 'Content-Type': 'application/json;charset=utf-8' },
        body: JSON.stringify({ current: p, size: 100, startDepartureTime: jan.ini, endDepartureTime: jan.fim, countryId: '1', ...extra }) });
      const j = await res.json(); if (j.code !== 1) throw new Error('lista de secundárias: ' + (j.msg || j.code));
      const rs = (j.data && j.data.records) || []; todos.push(...rs); if (rs.length < 100) break;
      if (p === 60 && avisar) avisar('veículos ' + br(ini) + ' a ' + br(fim) + ': lista de secundárias cortada em 6.000 viagens');
    }
  }
  return todos;
}

async function gerar() {
  if (ctrl) return;
  const modo = $('itModo').value, modoMes = modo === 'mes', modoFaixa = modo === 'faixa', mes = modoMes ? $('itMes').value : null, centro = $('itSc').value.trim() || C.CFG.CGE_COD;
  if (modoFaixa && !(CAL.ini && CAL.fim)) { alert('Escolha a janela no calendário (dia inicial e final).'); return; }
  if (modoMes && !/^\d{4}-\d{2}$/.test(mes)) { alert('Escolha o mês.'); return; }
  const diasMes = modoMes ? X.diasDoMes(mes, hojeJms()) : null;
  if (modoMes && !diasMes.length) { alert('Esse mês ainda não começou.'); return; }
  const dia = modoFaixa ? CAL.fim : modoMes ? diasMes[diasMes.length - 1] : $('itDia').value;
  if (!dia) { alert('Escolha o dia.'); return; }
  if (!(await lerToken())) { alert('Sem token do JMS\nAbra o JMS, navegue em qualquer tela e tente de novo.'); return; }
  ctrl = new AbortController(); $('itGerar').disabled = true; $('itCancelar').disabled = false;
  const cfg = { centro, regional: $('itReg').value.trim() || C.CFG.SCAN_SITE, nome: C.CFG.BASE, idInterno: null };
  const nDias = modo === '30' ? 30 : 7, dias = diasMes || [];
  if (modoFaixa) for (let d = CAL.ini; d <= CAL.fim; d = X.soma(d, 1)) dias.push(d);
  else if (!diasMes) for (let i = nDias - 1; i >= 0; i--) dias.push(X.soma(dia, -i));
  const faixa = modoFaixa ? { ini: CAL.ini, fim: CAL.fim } : null;
  D = { dia, dias, mes, faixa, longo: modo !== 'semana', cfg, res: {}, veic: {}, falhas: [], quando: new Date(), lendo: true }; diaSel = null;
  const memo = new Map(), tarefas = [];
  // o dia escolhido primeiro, para a tela já mostrar o número principal
  for (const d of dias.slice().reverse()) for (const ind of X.LISTA) tarefas.push({ d, ind });
  let feito = 0;
  try {
    await pool(tarefas, 3, async ({ d, ind }) => {
      if (ctrl.signal.aborted) return;
      (D.res[ind.id] = D.res[ind.id] || {});
      try { D.res[ind.id][d] = await consultar(ind, d, cfg, memo); }
      catch (e) { if (parar(e)) throw e; D.res[ind.id][d] = { valor: null, erro: e.message }; D.falhas.push(ind.nome + ' ' + br(d) + ': ' + e.message); }
      progresso(++feito / (tarefas.length + 4), 'consultando o JMS: ' + feito + ' de ' + tarefas.length);
      if (feito % (X.LISTA.length * (modo !== 'semana' ? 3 : 1)) === 0) desenhar();
    });
    desenhar(); progresso(0.95, 'lendo as viagens para os indicadores de veículos…');
    try { const v = await listaViagensPeriodo(centro, X.soma(dias[0], -2), X.soma(dia, 1), m => D.falhas.push(m)); for (const d of dias) D.veic[d] = X.veiculos(v, d, centro); }
    catch (e) { if (parar(e)) throw e; D.falhas.push('veículos: ' + e.message); }
    D.lendo = false; desenhar();
    progresso(1, D.falhas.length ? 'Concluído com ' + D.falhas.length + ' consulta(s) com erro.' : 'Concluído.');
    try { await chrome.storage.local.set({ [CHAVE[modo]]: { dia, dias, mes, faixa, longo: modo !== 'semana', cfg, res: D.res, veic: D.veic, falhas: D.falhas, quando: D.quando.getTime() } }); } catch (_) {}
  } catch (e) {
    status(e instanceof C.Cancelado ? 'Cancelado.' : 'Erro: ' + e.message, !(e instanceof C.Cancelado));
    if (D && D.lendo) { D.lendo = false; D.parcial = true; desenhar(); }
  } finally { ctrl = null; $('itGerar').disabled = false; $('itCancelar').disabled = true; }
}

/* ---------- VISÃO: placar, atenção, mapa dos 7 dias e cartões. Só desenha o que já foi lido; as consultas e contas ficam no indtestecore.js ---------- */
// indicador desta tela -> meta oficial (metas.js). Quem não está aqui não tem meta e não recebe cor de bom/ruim.
const META_DE = { prazoScSc: 'sc_sc', prazoHub: 'sc_dc', envioErrado: 'erro_envio', triagemErrada: 'erro_triagem', avaria: 'avaria', extravio: 'extravio', faltaRec: 'falta_bip', faltaExp: 'falta_bip', sacas: 'lotes' };
const VEIC = [
  { id: 'vSaida', chave: 'saida', grupo: 'veiculos', nome: 'Saída no prazo · todas as linhas', tipo: 'pct', melhor: 'alto', formula: () => `saídas com até ${X.TOLERANCIA_MIN} min de atraso ÷ saídas com horário real` },
  { id: 'vChegada', chave: 'chegada', grupo: 'veiculos', nome: 'Chegada no prazo · todas as linhas', tipo: 'pct', melhor: 'alto', formula: () => `chegadas com até ${X.TOLERANCIA_MIN} min de atraso ÷ chegadas com horário real` },
  { id: 'vEspera', chave: 'espera', grupo: 'veiculos', nome: 'Espera: chegada até o deslacre', tipo: 'min', melhor: 'baixo', formula: () => 'mediana do tempo entre a chegada real e o deslacre dos veículos previstos para o dia' }
];
const GRUPOS_TELA = () => X.GRUPOS.concat({ id: 'veiculos', nome: 'Veículos · cálculo deste painel (principais e secundárias)' });
// dia escolhido no fatiador da tela; sem escolha, o último dia lido
let diaSel = null;
const sel = () => diaSel || (longo() ? 'MES' : D.dia);

const fmtV = (tipo, v) => (v === null || v === undefined ? '—' : tipo === 'min' ? duracao(v) : X.formatar(tipo, v));
// versão curta para caber nas células e nos rótulos dos gráficos
const curto = (tipo, v) => {
  if (v === null || v === undefined) return '—';
  if (tipo === 'pct') return (v * 100).toLocaleString('pt-BR', { minimumFractionDigits: v < 0.1 ? 2 : 1, maximumFractionDigits: v < 0.1 ? 2 : 1 }) + '%';
  if (tipo === 'ppm') return Math.round(v * 1e6).toLocaleString('pt-BR');
  if (tipo === 'min') return duracao(v);
  return v >= 10000 ? (v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: v >= 100000 ? 0 : 1 }) + ' mil' : Math.round(v).toLocaleString('pt-BR');
};
const inteiro = v => Math.round(v).toLocaleString('pt-BR');

function todos() { return X.LISTA.concat(VEIC); }
function leitura(ind, dia) {
  if (dia === 'MES') return X.consolidar(ind, D.dias.filter(d => d < hojeJms() || D.dias.length === 1).map(d => leitura(ind, d)));
  if (ind.chave) { const v = D.veic[dia] && D.veic[dia][ind.chave]; return v || null; }
  return (D.res[ind.id] || {})[dia] || null;
}
// meta na mesma unidade do valor (ppm vem como razão)
function metaDo(ind) {
  const id = META_DE[ind.id]; if (!id) return null;
  const i = Metas.POR_ID[id]; if (!i || i.meta === null) return null;
  return { id, valor: i.un === 'ppm' ? i.meta / 1e6 : i.meta, dir: i.dir, texto: Metas.metaTxt(id) };
}
const dentro = (m, v) => (!m || v === null || v === undefined ? null : m.dir === 'max' ? v >= m.valor - 1e-12 : v <= m.valor + 1e-12);

// tudo o que a tela precisa saber de um indicador no dia escolhido
function avaliar(ind) {
  const serie = D.dias.map(d => { const x = leitura(ind, d); return x && x.valor !== undefined ? x.valor : null; });
  let usado = sel(), r = leitura(ind, sel());
  // relatório atrasado (ex.: Backlog 24H): mostra o último dia publicado, dizendo qual é
  if (!r || r.valor === null) for (let i = D.dias.indexOf(sel()) - 1; i >= 0; i--) { const x = leitura(ind, D.dias[i]); if (x && x.valor !== null) { usado = D.dias[i]; r = x; break; } }
  const valor = r && r.valor !== undefined ? r.valor : null, m = metaDo(ind), ok = dentro(m, valor);
  const doMes = usado === 'MES';
  const aviso = doMes ? (r ? r.como : '') : ind.chave ? (usado >= hojeJms() ? 'dia em andamento' : '') : X.selo(ind, usado, hojeJms(), r);
  // quantos pedidos separam o resultado da meta (só quando há numerador e denominador)
  let pacotes = null;
  if (m && valor !== null && r.den) pacotes = m.dir === 'max' ? (ok ? Math.floor(r.num - m.valor * r.den + 1e-6) : Math.ceil(m.valor * r.den - r.num - 1e-6)) : (ok ? Math.floor(m.valor * r.den - r.num + 1e-6) : Math.ceil(r.num - m.valor * r.den - 1e-6));
  // gravidade: quantas vezes a distância à meta cabe na própria meta (para ordenar a lista de atenção)
  let gravidade = 0;
  if (ok === false) gravidade = m.dir === 'max' ? (m.valor - valor) / Math.max(1e-9, 1 - m.valor) : (valor - m.valor) / m.valor;
  const ant = serie.slice(0, Math.max(0, D.dias.indexOf(usado))).filter(v => v !== null);
  const mediana = ant.length >= 3 ? ant.slice().sort((a, b) => a - b)[ant.length >> 1] : null;
  const vespera = D.dias.indexOf(usado) > 0 ? serie[D.dias.indexOf(usado) - 1] : null;
  const noAlvo = m ? serie.filter(v => v !== null && dentro(m, v)).length : null;
  return { ind, serie, usado, r, valor, meta: m, ok, aviso, pacotes, gravidade, mediana, nAnt: ant.length, vespera, noAlvo, comDado: serie.filter(v => v !== null).length };
}

function difTxt(tipo, d) {
  const a = Math.abs(d);
  if (tipo === 'pct') return (a * 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + (a.toFixed(4) === '0.0100' ? ' ponto percentual' : ' pontos percentuais');
  if (tipo === 'ppm') return inteiro(a * 1e6) + ' por milhão';
  if (tipo === 'min') return duracao(a);
  return inteiro(a);
}
function variacao(a, base, rotulo) {
  if (a.valor === null || base === null || base === undefined) return '';
  const d = a.valor - base, quase = Math.abs(d) < (a.ind.tipo === 'pct' ? 5e-5 : a.ind.tipo === 'ppm' ? 5e-7 : 0.5);
  if (quase) return `<span class="itcmp">= igual ${rotulo}</span>`;
  const bom = (d > 0) === (a.ind.melhor === 'alto'), neutro = a.ind.tipo === 'qtd' && !a.meta && a.ind.id === 'volEquip';
  return `<span class="itcmp ${neutro ? '' : bom ? 'bom' : 'ruim'}">${d > 0 ? '▲' : '▼'} ${difTxt(a.ind.tipo, d)} vs. ${rotulo}${neutro ? '' : bom ? ' (melhorou)' : ' (piorou)'}</span>`;
}
function pacotesTxt(a) {
  if (a.pacotes === null) return '';
  const n = inteiro(Math.max(0, a.pacotes)), um = a.pacotes === 1;
  if (a.ok) return `folga de <b>${n}</b> ${um ? 'pedido' : 'pedidos'}`;
  return a.meta.dir === 'max' ? `faltaram <b>${n}</b> ${um ? 'pedido' : 'pedidos'} para a meta` : `<b>${n}</b> ${um ? 'pedido' : 'pedidos'} acima do limite`;
}
const selo = a => (a.ok === true ? '<span class="itst ok">✓ Dentro da meta</span>' : a.ok === false ? '<span class="itst no">✕ Fora da meta</span>' : a.meta ? '<span class="itst na">sem dado</span>' : '<span class="itst livre">sem meta</span>');
const dica = (dia, a, v) => `${br(dia)} · ${a.ind.nome}: ${fmtV(a.ind.tipo, v)}${a.meta && v !== null ? (dentro(a.meta, v) ? ' · dentro da meta' : ' · fora da meta') : ''}`;

// gráfico dos 7 dias: linha (taxas) ou colunas a partir do zero (quantidades), com a linha da meta
function grafico(a, grande) {
  const pts = a.serie.map((v, i) => ({ v, i })).filter(p => p.v !== null);
  if (!pts.length) return '<div class="itgraf vazio">sem dados ' + nosDias() + '</div>';
  const L = grande ? 920 : 340, T = grande ? 250 : 118, esq = 8, dir = 8, topo = grande ? 28 : 18, base = T - 22, colunas = a.ind.tipo === 'qtd' || a.ind.tipo === 'min';
  const vals = pts.map(p => p.v).concat(a.meta ? [a.meta.valor] : []);
  let min = colunas ? 0 : Math.min(...vals), max = Math.max(...vals);
  if (!colunas) { const folga = (max - min) * 0.15 || Math.abs(max) * 0.05 || 0.001; min = Math.max(0, min - folga); max += folga; if (a.ind.tipo === 'pct') max = Math.min(Math.max(max, ...vals), 1.0005); }
  if (max <= min) max = min + 1;
  const passo = (L - esq - dir) / a.serie.length, cx = i => esq + passo * (i + 0.5), y = v => base - (v - min) / (max - min) * (base - topo);
  const cor = v => { const ok = dentro(a.meta, v); return ok === null ? 'neutro' : ok ? 'ok' : 'no'; };
  let s = `<line class="eixo" x1="${esq}" y1="${base}" x2="${L - dir}" y2="${base}"/>`;
  if (colunas) s += pts.map(p => `<rect class="col ${cor(p.v)}${D.dias[p.i] === a.usado ? ' sel' : ''}" x="${(cx(p.i) - Math.min(grande ? 28 : 13, passo * 0.36)).toFixed(1)}" y="${Math.min(y(p.v), base - 2).toFixed(1)}" width="${Math.min(grande ? 56 : 26, passo * 0.72).toFixed(1)}" height="${Math.max(2, base - y(p.v)).toFixed(1)}" rx="3"/>`).join('');
  else {
    // a linha só liga dias seguidos: dia sem número fica em branco
    const trechos = []; let t = [];
    a.serie.forEach((v, i) => { if (v === null) { if (t.length) trechos.push(t); t = []; } else t.push(cx(i).toFixed(1) + ',' + y(v).toFixed(1)); }); if (t.length) trechos.push(t);
    s += trechos.map(q => `<polyline class="linha" points="${q.join(' ')}"/>`).join('');
    s += pts.map(p => `<circle class="pt ${cor(p.v)}" cx="${cx(p.i).toFixed(1)}" cy="${y(p.v).toFixed(1)}" r="${D.dias[p.i] === a.usado ? 6 : 4}"/>`).join('');
  }
  if (a.meta) s += `<line class="metal" x1="${esq}" y1="${y(a.meta.valor).toFixed(1)}" x2="${L - dir}" y2="${y(a.meta.valor).toFixed(1)}"/>`;
  const iu = D.dias.indexOf(a.usado);
  // no cartão só o dia em análise leva o número; na ficha, todos os dias
  // com muitos dias, só o dia em análise, o maior e o menor levam número
  const extremos = a.serie.length > 10 ? [pts.reduce((x, y) => (y.v > x.v ? y : x)).i, pts.reduce((x, y) => (y.v < x.v ? y : x)).i] : null;
  pts.filter(p => (grande && (!extremos || extremos.includes(p.i))) || p.i === iu).forEach(p => { s += `<text class="rot" x="${Math.min(L - 24, Math.max(24, cx(p.i))).toFixed(1)}" y="${Math.max(11, y(p.v) - 10).toFixed(1)}">${curto(a.ind.tipo, p.v)}</text>`; });
  s += a.serie.map((v, i) => `<text class="dia${i === iu ? ' sel' : ''}" x="${cx(i).toFixed(1)}" y="${T - 6}">${a.serie.length > 10 && !grande && i % 4 ? '' : curtoDia(D.dias[i])}</text>`).join('');
  s += a.serie.map((v, i) => `<rect class="alvo" x="${(esq + passo * i).toFixed(1)}" y="0" width="${passo.toFixed(1)}" height="${T}" data-tip="${esc(dica(D.dias[i], a, v))}"/>`).join('');
  return `<svg class="itgraf${grande ? ' g' : ''}" viewBox="0 0 ${L} ${T}" role="img" aria-label="${esc(a.ind.nome)} ${nosDias()}">${s}</svg>${a.meta ? `<div class="itleg"><i></i>linha tracejada = ${esc(a.meta.texto.toLowerCase())}${a.comDado ? ` · dentro em <b>${a.noAlvo}</b> de ${a.comDado} dias` : ''}</div>` : ''}`;
}

// barras de composição (uma cor só: é tamanho, não categoria)
function barras(titulo, linhas) {
  const L = linhas.filter(l => l[1] !== null && l[1] !== undefined); if (!L.length) return '';
  const mx = Math.max(1, ...L.map(l => l[1]));
  return `<div class="itcomp"><small>${esc(titulo)}</small>${L.map(l => `<div data-tip="${esc(l[0] + ': ' + n0(l[1]))}"><span>${esc(l[0])}</span><i><b style="width:${(l[1] / mx * 100).toFixed(1)}%"></b></i><em>${n0(l[1])}</em></div>`).join('')}</div>`;
}
// barra inteira dividida em partes (as partes somam o total)
function partes(titulo, lista) {
  const L = lista.filter(l => l[1] > 0), tot = L.reduce((s, l) => s + l[1], 0); if (!tot) return '';
  return `<div class="itpartes"><small>${esc(titulo)} · ${inteiro(tot)}</small><div>${L.map(l => `<i class="${l[2]}" style="flex:${l[1]}" data-tip="${esc(l[0] + ': ' + inteiro(l[1]) + ' (' + (l[1] / tot * 100).toFixed(1).replace('.', ',') + '%)')}"></i>`).join('')}</div><p>${L.map(l => `<span><i class="${l[2]}"></i>${esc(l[0])} <b>${inteiro(l[1])}</b></span>`).join('')}</p></div>`;
}
const pegar = (r, rotulo) => { const l = (r.detalhe || []).find(x => x[0] === rotulo); return l ? l[1] : null; };
function composicao(a) {
  const r = a.r; if (!r || a.valor === null) return '';
  const id = a.ind.id;
  if (id === 'volEquip') return barras('Volume por equipamento', (r.detalhe || []).filter(l => /: volumes$/.test(l[0])).map(l => [l[0].replace(': volumes', ''), l[1]])) + barras('Média por hora (JMS)', (r.detalhe || []).filter(l => /média por hora/.test(l[0])).map(l => [l[0].split(':')[0], l[1]]));
  if (id === 'backlog24') return barras('Onde está o backlog (volumes)', ['SC → HUB', 'SC → SC', 'Erros operacionais'].map(k => [k, pegar(r, k)]));
  if (id === 'naoDespachado') return barras('Composição', [['Entrada: recebido, não despachado', pegar(r, 'Entrada: recebido, não despachado')], ['Saída: recebido, não despachado', pegar(r, 'Saída: recebido, não despachado')]]);
  if (id === 'previstoNaoChegou') return barras('Previstos x chegaram', ['Previstos: peças avulsas', 'Chegaram: peças avulsas', 'Previstos: sacos de transbordo', 'Chegaram: sacos de transbordo'].map(k => [k, pegar(r, k)]));
  if (a.ind.chave === 'espera') return '';
  if (a.ind.chave) return partes('Viagens do dia', [['No prazo', r.num || 0, 'ok'], ['Atrasadas', Math.max(0, (r.den || 0) - (r.num || 0)), 'no'], ['Sem horário real', r.semHorario || 0, 'na']]);
  if (a.ind.tipo === 'pct' && r.den && r.num !== null && r.num <= r.den) {
    const positivo = a.ind.melhor === 'alto';
    return partes('Pedidos da conta', positivo ? [['Certos', r.num, 'ok'], ['Fora', r.den - r.num, 'no']] : [['Com problema', r.num, 'no'], ['Sem problema', r.den - r.num, 'ok']]);
  }
  return '';
}

/* ---------- RELATÓRIO EM PÁGINAS (estilo Power BI, paleta padrão do projeto): filtro de dia que vale para tudo,
   Visão geral · Ponto a ponto · Matriz 7 dias · Por área. Só desenha o que já foi lido. ---------- */
const PAGINAS = [['geral', 'Visão geral'], ['ponto', 'Ponto a ponto'], ['matriz', 'Matriz 7 dias'], ['areas', 'Por área'], ['phillipe', 'Phillipe']];
let pagina = 'geral', indSel = null, soFora = false;

const visual = (titulo, sub, corpo, classe) => `<section class="pv ${classe || ''}"><header><h3>${titulo}</h3>${sub ? `<small>${sub}</small>` : ''}</header><div class="pvc">${corpo}</div></section>`;
const nomeCurto = g => (g.id === 'veicOficial' ? 'Veículos (relatórios do JMS)' : g.id === 'veiculos' ? 'Veículos (cálculo do painel)' : g.nome);

// situação das metas em cada um dos 7 dias (só o número do próprio dia, sem emprestar de outro)
function porDia(A) {
  return D.dias.map((d, i) => { const com = A.filter(a => a.meta && a.serie[i] !== null); const ok = com.filter(a => dentro(a.meta, a.serie[i])).length; return { dia: d, ok, no: com.length - ok, total: com.length }; });
}
// distância da meta em "folgas": +1 = sobrou o equivalente a toda a margem que a meta permite; -1 = estourou o mesmo tanto
function indice(a, v) {
  if (!a.meta || v === null) return null;
  const margem = a.meta.dir === 'max' ? Math.max(1e-9, 1 - a.meta.valor) : Math.max(1e-9, a.meta.valor);
  return (a.meta.dir === 'max' ? v - a.meta.valor : a.meta.valor - v) / margem;
}
const faixaDias = a => `<span class="pdots${a.serie.length > 10 ? ' mes' : ''}">${a.serie.map((v, i) => { const ok = dentro(a.meta, v); return `<i class="${v === null ? 'vz' : ok === null ? 'lv' : ok ? 'ok' : 'no'}${D.dias[i] === sel() ? ' sel' : ''}" data-tip="${esc(dica(D.dias[i], a, v))}"></i>`; }).join('')}</span>`;
// linha mínima para tabelas e blocos: só a forma da semana
function mini(a) {
  const pts = a.serie.map((v, i) => ({ v, i })).filter(p => p.v !== null); if (pts.length < 2) return '<svg class="pmini" viewBox="0 0 120 30"></svg>';
  const vals = pts.map(p => p.v).concat(a.meta ? [a.meta.valor] : []), mn = Math.min(...vals), mx = Math.max(...vals), x = i => 4 + i * 112 / (a.serie.length - 1), y = v => (mx === mn ? 15 : 26 - (v - mn) * 22 / (mx - mn));
  const iu = a.usado === 'MES' ? a.serie.reduce((u, v, i) => (v === null ? u : i), -1) : D.dias.indexOf(a.usado), cor = a.ok === true ? 'ok' : a.ok === false ? 'no' : '';
  return `<svg class="pmini" viewBox="0 0 120 30">${a.meta ? `<line class="m" x1="4" x2="116" y1="${y(a.meta.valor).toFixed(1)}" y2="${y(a.meta.valor).toFixed(1)}"/>` : ''}<polyline points="${pts.map(p => x(p.i).toFixed(1) + ',' + y(p.v).toFixed(1)).join(' ')}"/>${iu >= 0 && a.serie[iu] !== null ? `<circle class="${cor}" cx="${x(iu).toFixed(1)}" cy="${y(a.serie[iu]).toFixed(1)}" r="3.5"/>` : ''}</svg>`;
}

/* ===== PÁGINA 1 · VISÃO GERAL ===== */
function cartaoKpi(rot, valor, sub, classe, extra) { return `<div class="pk ${classe || ''}"><span>${rot}</span><b>${valor}</b><em>${sub || ''}</em>${extra || ''}</div>`; }
function graficoDias(P) {
  const mx = Math.max(1, ...P.map(p => p.total));
  return `<div class="pcols${P.length > 10 ? ' mes' : ''}" style="grid-template-columns:repeat(${P.length},minmax(0,1fr))">${P.map(p => `<button type="button" class="pcol${p.dia === sel() ? ' sel' : ''}" data-dia="${p.dia}" data-tip="${esc(br(p.dia) + ': ' + p.ok + ' dentro e ' + p.no + ' fora, de ' + p.total + ' com dado')}"><strong>${p.total ? Math.round(p.ok / p.total * 100) + '%' : '—'}</strong><span class="pilha">${p.no ? `<i class="no" style="height:${p.no / mx * 100}%">${p.no}</i>` : ''}${p.ok ? `<i class="ok" style="height:${p.ok / mx * 100}%">${p.ok}</i>` : ''}</span><small>${curtoDia(p.dia)}</small></button>`).join('')}</div><p class="pleg"><span><i class="ok"></i>dentro da meta</span><span><i class="no"></i>fora da meta</span><span>clique num dia para filtrar o relatório</span></p>`;
}
function graficoDistancia(A) {
  const L = A.filter(a => a.meta && a.valor !== null).map(a => ({ a, k: indice(a, a.valor) })).sort((x, y) => x.k - y.k);
  if (!L.length) return '<p class="pvazio">Sem indicadores com meta e dado.</p>';
  const mx = Math.min(1, Math.max(0.15, ...L.map(l => Math.abs(l.k))));
  return `<div class="pdiv">${L.map(({ a, k }) => { const w = Math.min(1, Math.abs(k) / mx) * 50; return `<button type="button" data-ind="${a.ind.id}" data-tip="${esc(a.ind.nome + ': ' + fmtV(a.ind.tipo, a.valor) + ' · ' + a.meta.texto)}"><span>${esc(a.ind.nome)}</span><i><b class="${k >= 0 ? 'ok' : 'no'}" style="${k >= 0 ? 'left:50%' : 'right:50%'};width:${Math.max(0.8, w).toFixed(1)}%"></b></i><em class="${k >= 0 ? 'ok' : 'no'}">${k >= 0 ? '✓' : '✕'} ${difTxt(a.ind.tipo, a.valor - a.meta.valor)}</em></button>`; }).join('')}</div><p class="pleg"><span>a linha do meio é a meta · barra à esquerda = fora · à direita = com folga</span></p>`;
}
function tabelaMetas(A) {
  const L = A.filter(a => a.meta).sort((x, y) => (x.ok === false ? 0 : x.ok === null ? 1 : 2) - (y.ok === false ? 0 : y.ok === null ? 1 : 2) || y.gravidade - x.gravidade);
  return `<div class="ptab"><table><thead><tr><th>#</th><th>Indicador</th><th>Resultado</th><th>Meta</th><th>Situação</th><th>Distância</th><th>Pedidos vs. meta</th><th>${longo() ? 'Dia a dia' : '7 dias'}</th><th>Dias na meta</th></tr></thead><tbody>${L.map((a, i) => `<tr data-ind="${a.ind.id}" tabindex="0" class="${a.ok === false ? 'no' : ''}"><td>${i + 1}</td><td class="nm">${esc(a.ind.nome)}${a.usado !== sel() || a.aviso ? `<small>${a.usado !== sel() ? 'dado de ' + br(a.usado) : ''}${a.usado !== sel() && a.aviso ? ' · ' : ''}${esc(a.aviso || '')}</small>` : ''}</td><td class="v">${fmtV(a.ind.tipo, a.valor)}</td><td>${esc(a.meta.texto.replace('Meta ', ''))}</td><td>${selo(a)}</td><td class="${a.ok === false ? 'tno' : a.ok ? 'tok' : ''}">${a.valor === null ? '—' : difTxt(a.ind.tipo, a.valor - a.meta.valor)}</td><td>${pacotesTxt(a) || '—'}</td><td>${faixaDias(a)}</td><td>${a.comDado ? a.noAlvo + '/' + a.comDado : '—'}</td></tr>`).join('')}</tbody></table></div>`;
}
function paginaGeral(A) {
  const com = A.filter(a => a.meta), ok = com.filter(a => a.ok === true), no = com.filter(a => a.ok === false), sem = com.filter(a => a.ok === null), med = ok.length + no.length;
  const P = porDia(A), i = D.dias.indexOf(sel()), ant = i > 0 ? P[i - 1] : null, ad = med ? ok.length / med : null;
  const vsAnt = sel() === 'MES' ? 'indicadores dentro da meta no consolidado' : ad !== null && ant && ant.total ? (() => { const d = Math.round((ad - ant.ok / ant.total) * 100); return d === 0 ? '= igual ao dia anterior' : (d > 0 ? '▲ ' : '▼ ') + Math.abs(d) + (Math.abs(d) === 1 ? ' ponto percentual' : ' pontos percentuais') + ' vs. dia anterior'; })() : 'dos indicadores com meta e dado';
  const pior = no.slice().sort((x, y) => y.gravidade - x.gravidade)[0], velho = com.filter(a => a.ok !== null && a.usado !== sel()).length;
  const mesInteiro = sel() === 'MES';
  const kpis = `<div class="pkpis">${cartaoKpi('Aderência às metas', ad === null ? '—' : Math.round(ad * 100) + '%', vsAnt, 'destaque', `<div class="pbarra2"><i style="width:${ad === null ? 0 : ad * 100}%"></i></div>`)}${cartaoKpi('✓ Dentro da meta', ok.length, 'de ' + com.length + ' com meta', 'ok')}${cartaoKpi('✕ Fora da meta', no.length, no.length ? 'detalhados abaixo' : 'nenhum', 'no')}${cartaoKpi('Maior desvio', pior ? fmtV(pior.ind.tipo, pior.valor) : '—', pior ? esc(pior.ind.nome) + ' · ' + esc(pior.meta.texto) : 'nenhum fora da meta', pior ? 'no' : '')}${cartaoKpi('Sem dado', sem.length, velho ? velho + ' usa(m) o último dia publicado' : 'indicadores com meta', sem.length ? 'na' : '')}${cartaoKpi('Só acompanhamento', A.length - com.length, 'sem meta definida', '')}</div>`;
  if (mesInteiro) return kpis + painelMes(A, P) + visual('Painel de metas · ' + nomePer() + ' · ponto a ponto', 'resultado consolidado do período · fora da meta primeiro · clique numa linha para abrir o indicador', tabelaMetas(A), 'larga');
  return kpis + `<div class="pgrid g2">${visual('Aderência por dia', 'quantos indicadores com meta ficaram dentro e fora', graficoDias(P))}${visual('Distância da meta em ' + br(sel()), 'ordenado do pior para o melhor · clique para abrir o ponto a ponto', graficoDistancia(A))}</div>` +
    visual('Painel de metas · ponto a ponto', 'fora da meta primeiro · clique numa linha para abrir o indicador', tabelaMetas(A), 'larga');
}

/* ----- visão geral do mês inteiro ----- */
const faixaAd = v => (v === null ? 'vz' : v >= 0.8 ? 'a' : v >= 0.6 ? 'b' : v >= 0.4 ? 'c' : 'd');
const pct0 = v => (v === null ? '—' : Math.round(v * 100) + '%');
// aderência de um conjunto de dias = dentro ÷ (dentro + fora), somando indicador por dia
const aderir = P => { const t = P.reduce((s, p) => s + p.total, 0); return t ? P.reduce((s, p) => s + p.ok, 0) / t : null; };
function painelMes(A, P) {
  const com = P.filter(p => p.total), media = aderir(com);
  if (!com.length) return visual('O período', '', '<p class="pvazio">Nenhum dia do período com dado ainda.</p>', 'larga');
  const ordem = com.slice().sort((x, y) => y.ok / y.total - x.ok / x.total || y.total - x.total), melhor = ordem[0], pior = ordem[ordem.length - 1];
  const S = X.semanas(D.dias).map((dias, i) => ({ i: i + 1, dias, ad: aderir(P.filter(p => dias.includes(p.dia))) }));
  const comSem = S.filter(s => s.ad !== null), meio = Math.ceil(com.length / 2), a1 = aderir(com.slice(0, meio)), a2 = aderir(com.slice(meio));
  const resumo = `<div class="pkpis">${cartaoKpi('Aderência média dos dias', pct0(media), 'metas cumpridas dia a dia: ' + inteiro(com.reduce((s, p) => s + p.ok, 0)) + ' de ' + inteiro(com.reduce((s, p) => s + p.total, 0)), 'destaque')}${cartaoKpi('Dias lidos', com.length, 'de ' + D.dias.length + ' dias do período', '')}${cartaoKpi('Melhor dia', pct0(melhor.ok / melhor.total), br(melhor.dia) + ' · ' + melhor.ok + ' de ' + melhor.total + ' metas', 'ok')}${cartaoKpi('Pior dia', pct0(pior.ok / pior.total), br(pior.dia) + ' · ' + pior.ok + ' de ' + pior.total + ' metas', 'no')}${a2 === null ? cartaoKpi('Tendência', '—', 'poucos dias', '') : cartaoKpi('Tendência', (a2 >= a1 ? '▲ ' : '▼ ') + Math.abs(Math.round((a2 - a1) * 100)) + ' pontos percentuais', '2ª metade ' + pct0(a2) + ' × 1ª metade ' + pct0(a1), a2 >= a1 ? 'ok' : 'no')}</div>`;
  // calendário (segunda a domingo): o mês inteiro, ou os dias do período
  let todosDias = D.dias.slice();
  if (D.mes) { const [ano, mm] = D.mes.split('-').map(Number), ult = new Date(Date.UTC(ano, mm, 0)).getUTCDate(); todosDias = Array.from({ length: ult }, (_, i) => D.mes + '-' + String(i + 1).padStart(2, '0')); }
  const vazios = (new Date(todosDias[0] + 'T00:00:00Z').getUTCDay() + 6) % 7;
  let cel = '<span class="nada"></span>'.repeat(vazios);
  for (const d of todosDias) {
    const p = P.find(x => x.dia === d), v = p && p.total ? p.ok / p.total : null, num = D.mes ? Number(d.slice(8)) : br(d);
    cel += p ? `<button type="button" class="ad-${faixaAd(v)}" data-dia="${d}" data-tip="${esc(br(d) + (p.total ? ': ' + p.ok + ' dentro e ' + p.no + ' fora' : ': sem dado'))}"><small>${num}</small><b>${pct0(v)}</b><em>${p.total ? p.ok + '/' + p.total : ''}</em></button>` : `<span class="fut"><small>${num}</small></span>`;
  }
  const calendario = `<div class="pcal">${['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'].map(x => `<h5>${x}</h5>`).join('')}${cel}</div><p class="pleg"><span><i class="ad-a"></i>80% ou mais</span><span><i class="ad-b"></i>60 a 79%</span><span><i class="ad-c"></i>40 a 59%</span><span><i class="ad-d"></i>abaixo de 40%</span><span>clique num dia para abrir só ele</span></p>`;
  const porSemana = `<div class="psem">${S.map(s => `<div><span>Semana ${s.i}<small>${br(s.dias[0])} a ${br(s.dias[s.dias.length - 1])}</small></span><i><b class="ad-${faixaAd(s.ad)}" style="width:${s.ad === null ? 0 : Math.max(2, s.ad * 100)}%"></b></i><em>${pct0(s.ad)}</em></div>`).join('')}</div>${comSem.length > 1 ? `<p class="pleg"><span>melhor semana: ${comSem.slice().sort((x, y) => y.ad - x.ad)[0].i} · pior: ${comSem.slice().sort((x, y) => x.ad - y.ad)[0].i}</span></p>` : ''}`;
  // constância: em quantos dias cada indicador ficou na meta
  const K = A.filter(a => a.meta && a.comDado).map(a => ({ a, k: a.noAlvo / a.comDado })).sort((x, y) => x.k - y.k || x.a.ind.nome.localeCompare(y.a.ind.nome));
  const constancia = `<div class="pconst">${K.map(({ a, k }) => `<button type="button" data-ind="${a.ind.id}"><span>${esc(a.ind.nome)}</span>${faixaDias(a)}<i><b class="ad-${faixaAd(k)}" style="width:${Math.max(1.5, k * 100)}%"></b></i><em>${a.noAlvo}/${a.comDado} dias · ${pct0(k)}</em><strong class="${a.ok === true ? 'tok' : a.ok === false ? 'tno' : ''}">${curto(a.ind.tipo, a.valor)} ${a.ok === true ? '✓' : a.ok === false ? '✕' : ''}</strong></button>`).join('')}</div><p class="pleg"><span>ordenado de quem menos ficou na meta para quem mais ficou</span><span>à direita: resultado consolidado do período</span></p>`;
  const porArea = `<div class="psem">${GRUPOS_TELA().map(g => { const L = A.filter(a => a.ind.grupo === g.id && a.meta); if (!L.length) return ''; const t = L.reduce((s, a) => s + a.comDado, 0), v = t ? L.reduce((s, a) => s + a.noAlvo, 0) / t : null, noMes = L.filter(a => a.ok !== null); return `<div><span>${esc(nomeCurto(g))}<small>no consolidado: ${noMes.filter(a => a.ok).length} de ${noMes.length} na meta</small></span><i><b class="ad-${faixaAd(v)}" style="width:${v === null ? 0 : Math.max(2, v * 100)}%"></b></i><em>${pct0(v)}</em></div>`; }).join('')}</div><p class="pleg"><span>barra: aderência dia a dia dos indicadores com meta de cada área</span></p>`;
  return resumo + `<div class="pgrid g2">${visual('Calendário de aderência', nomePer() + ' · metas cumpridas em cada dia', calendario)}<div class="pgrid g1">${visual('Aderência por semana', 'segunda a domingo', porSemana)}${visual('Aderência por área', '', porArea)}</div></div>` +
    visual('Aderência por dia', 'quantos indicadores ficaram dentro e fora em cada dia', graficoDias(P), 'larga') +
    visual('Constância: dias dentro da meta por indicador', 'clique para abrir o ponto a ponto', constancia, 'larga') +
    visual('Distância da meta no consolidado · ' + nomePer(), 'ordenado do pior para o melhor', graficoDistancia(A), 'larga');
}

/* ===== PÁGINA 2 · PONTO A PONTO ===== */
const consolidado = a => (longo() ? leitura(a.ind, 'MES') : X.consolidar(a.ind, D.dias.map(d => leitura(a.ind, d))));
// todos os campos que o JMS devolveu, um por linha, com um dia por coluna
function camposPorDia(a) {
  const R = D.dias.map(d => leitura(a.ind, d)), linhas = [];
  const add = (rotulo, vals, f) => { if (vals.some(v => v !== null && v !== undefined)) linhas.push([rotulo, vals.map(v => (v === null || v === undefined ? '—' : (f || n0)(v)))]); };
  if (R.some(r => r && r.den !== undefined && r.den !== null)) { if (a.ind.chave !== 'espera') add('Numerador da conta', R.map(r => (r ? r.num : null))); add(a.ind.chave === 'espera' ? 'Veículos na conta' : 'Denominador da conta', R.map(r => (r ? r.den : null))); }
  if (a.ind.chave && a.ind.chave !== 'espera') { add('Viagens planejadas', R.map(r => (r ? r.planejadas : null))); add('No horário exato ou antes', R.map(r => (r ? r.noHorario : null))); add('Sem horário real', R.map(r => (r ? r.semHorario : null))); add('Diferença mediana (real − plano)', R.map(r => (r ? r.medianaAtraso : null)), duracao); }
  const nomes = []; R.forEach(r => ((r && r.detalhe) || []).forEach(l => { if (nomes.indexOf(l[0]) < 0) nomes.push(l[0]); }));
  nomes.forEach(n => add(n, R.map(r => (r ? pegar(r, n) : null))));
  return linhas;
}
// velocímetro: onde o resultado está em relação à meta (o traço é a meta)
function velocimetro(a) {
  if (a.valor === null) return '<p class="pvazio">Sem dado para o dia.</p>';
  const m = a.meta, vals = a.serie.filter(v => v !== null);
  let mn = 0, mx;
  if (a.ind.tipo === 'pct') { if (m && m.dir === 'max') { mn = Math.max(0, Math.min(...vals, m.valor) - (1 - m.valor)); mx = 1; } else mx = Math.min(1, Math.max(...vals, m ? m.valor * 2 : 0) * 1.15 || 1); if (!m) { mn = 0; mx = 1; } }
  else mx = Math.max(...vals, m ? m.valor * 2 : 0) * 1.1 || 1;
  const f = v => Math.max(0, Math.min(1, (v - mn) / (mx - mn || 1))), ponto = (p, r) => [(110 - r * Math.cos(Math.PI * p)).toFixed(1), (112 - r * Math.sin(Math.PI * p)).toFixed(1)];
  const arco = (p, cl) => { const [x0, y0] = ponto(0, 86), [x1, y1] = ponto(p, 86); return p > 0.003 ? `<path class="${cl}" d="M${x0} ${y0} A86 86 0 0 1 ${x1} ${y1}"/>` : ''; };
  let marca = '';
  if (m) { const p = f(m.valor), [x0, y0] = ponto(p, 70), [x1, y1] = ponto(p, 102), [tx, ty] = ponto(p, 112); marca = `<line class="vm" x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}"/><text class="vt" x="${Math.max(22, Math.min(198, +tx))}" y="${Math.max(9, +ty)}">meta ${curto(a.ind.tipo, m.valor)}</text>`; }
  return `<svg class="pvel" viewBox="0 0 220 140" role="img" aria-label="${esc(a.ind.nome + ' ' + fmtV(a.ind.tipo, a.valor))}">${arco(1, 'fundo')}${arco(f(a.valor), 'val ' + (a.ok === true ? 'ok' : a.ok === false ? 'no' : ''))}${marca}<text class="vv" x="110" y="106">${curto(a.ind.tipo, a.valor)}</text><text class="vl" x="24" y="132">${curto(a.ind.tipo, mn)}</text><text class="vl" x="196" y="132">${curto(a.ind.tipo, mx)}</text></svg>`;
}
function tabelaDiaria(a) {
  const ind = a.ind, m = a.meta, temPed = m && D.dias.some(d => { const r = leitura(ind, d); return r && r.den; });
  const linhas = D.dias.map((d, i) => {
    const r = leitura(ind, d), v = a.serie[i], ant = i ? a.serie[i - 1] : null, ok = dentro(m, v);
    let ped = '—';
    if (m && v !== null && r.den) { const n = m.dir === 'max' ? (ok ? r.num - m.valor * r.den : m.valor * r.den - r.num) : (ok ? m.valor * r.den - r.num : r.num - m.valor * r.den); ped = (ok ? 'folga ' : (m.dir === 'max' ? 'faltaram ' : 'excesso ')) + inteiro(Math.max(0, ok ? Math.floor(n + 1e-6) : Math.ceil(n - 1e-6))); }
    const sit = !r || v === null ? (ind.chave ? 'sem dado' : esc(X.selo(ind, d, hojeJms(), r) || 'sem dado')) : esc(ind.chave ? (d >= hojeJms() ? 'dia em andamento' : '') : X.selo(ind, d, hojeJms(), r));
    const dif = v === null || ant === null ? '—' : (Math.abs(v - ant) < 1e-12 ? '=' : (v > ant ? '▲ ' : '▼ ') + difTxt(ind.tipo, v - ant));
    return `<tr data-dia="${d}" class="${d === a.usado ? 'sel' : ''}"><td class="nm">${br(d)}</td><td class="v">${fmtV(ind.tipo, v)}</td>${m ? `<td class="${ok === null ? '' : ok ? 'cok' : 'cno'}">${ok === null ? '—' : ok ? '✓ dentro' : '✕ fora'}</td><td>${v === null ? '—' : difTxt(ind.tipo, v - m.valor)}</td>` : ''}${temPed ? `<td>${ped}</td>` : ''}<td>${dif}</td><td class="obs">${sit}</td></tr>`;
  }).join('');
  return `<div class="ptab"><table><thead><tr><th>Dia</th><th>Resultado</th>${m ? '<th>Meta</th><th>Distância</th>' : ''}${temPed ? '<th>Pedidos vs. meta</th>' : ''}<th>vs. dia anterior</th><th>Observação</th></tr></thead><tbody>${linhas}</tbody></table></div>`;
}
// o raciocínio do número em passos, na ordem em que se lê
function passos(a) {
  const ind = a.ind, r = a.r, m = a.meta, L = [];
  L.push(['O que é medido', typeof ind.formula === 'function' ? ind.formula() : esc(ind.formula)]);
  L.push([(a.usado === 'MES' ? 'A conta de ' : 'A conta do dia ') + br(a.usado), !r || a.valor === null ? 'o JMS não devolveu o número' : r.den !== undefined && r.den !== null && ind.chave !== 'espera' ? `${n0(r.num)} ÷ ${n0(r.den)} = <b>${fmtV(ind.tipo, a.valor)}</b>` : ind.chave === 'espera' ? `mediana de ${n0(r.den)} veículo(s) = <b>${fmtV(ind.tipo, a.valor)}</b>` : `<b>${fmtV(ind.tipo, a.valor)}</b>`]);
  L.push(['Comparação com a meta', !m ? 'este indicador não tem meta definida: é só acompanhamento' : a.valor === null ? esc(m.texto) : `${esc(m.texto)} → ${a.ok ? '<b class="tok">✓ dentro</b>' : '<b class="tno">✕ fora</b>'} por ${difTxt(ind.tipo, a.valor - m.valor)}`]);
  if (m && a.pacotes !== null) L.push([a.ok ? 'Quanto sobrou' : 'Quanto faltou', pacotesTxt(a)]);
  L.push(['Dia a dia', !a.comDado ? 'sem dias com dado' : m ? `dentro da meta em <b>${a.noAlvo}</b> de ${a.comDado} dias com dado` : `${a.comDado} de ${D.dias.length} dias com dado`]);
  if (a.mediana !== null && a.valor !== null) L.push(['Contra o normal dos dias anteriores', variacao(a, a.mediana, 'mediana de ' + a.nAnt + ' dias')]);
  L.push(['De onde vem', ind.chave ? 'listas de viagens do JMS (principais e secundárias). Definição deste painel, não é um relatório oficial.' : esc(ind.tela) + (ind.amadurece ? ' · os últimos 2 dias ainda podem mudar no JMS' : '')]);
  return `<ol class="ppassos">${L.map(l => `<li><small>${l[0]}</small><span>${l[1]}</span></li>`).join('')}</ol>`;
}
function paginaPonto(A) {
  let lista = soFora ? A.filter(a => a.ok === false) : A;
  if (!indSel || !A.some(a => a.ind.id === indSel)) { const pior = A.filter(a => a.ok === false).sort((x, y) => y.gravidade - x.gravidade)[0]; indSel = (pior || A[0]).ind.id; }
  const a = A.find(x => x.ind.id === indSel), ind = a.ind, m = a.meta;
  const lateral = `<aside class="plista"><label class="pcheck"><input type="checkbox" id="pSoFora" ${soFora ? 'checked' : ''}> mostrar só fora da meta</label>${GRUPOS_TELA().map(g => { const L = lista.filter(x => x.ind.grupo === g.id); return L.length ? `<h4>${esc(nomeCurto(g))}</h4>${L.map(x => `<button type="button" data-ind="${x.ind.id}" class="${x.ind.id === indSel ? 'on' : ''}"><i class="${x.ok === true ? 'ok' : x.ok === false ? 'no' : x.meta ? 'vz' : 'lv'}"></i><span>${esc(x.ind.nome)}</span><b>${curto(x.ind.tipo, x.valor)}</b></button>`).join('')}` : ''; }).join('') || '<p class="pvazio">Nenhum fora da meta.</p>'}</aside>`;
  const c = consolidado(a), com = a.serie.map((v, i) => ({ v, i })).filter(p => p.v !== null), ordem = com.slice().sort((x, y) => (ind.melhor === 'alto' ? y.v - x.v : x.v - y.v)), julga = ind.id !== 'volEquip';
  const kpis = `<div class="pkpis cinco">${cartaoKpi('Resultado em ' + br(a.usado), fmtV(ind.tipo, a.valor), a.aviso ? esc(a.aviso) : a.usado !== sel() ? 'último dia publicado' : a.usado === 'MES' ? 'período inteiro' : 'dia selecionado', a.ok === true ? 'ok' : a.ok === false ? 'no' : '')}${cartaoKpi('Meta', m ? esc(m.texto.replace('Meta ', '')) : 'sem meta', m && a.valor !== null ? difTxt(ind.tipo, a.valor - m.valor) + (a.ok ? ' de folga' : ' fora') : 'só acompanhamento')}${cartaoKpi(D.mes ? 'Consolidado do mês' : longo() ? 'Consolidado dos 30 dias' : 'Consolidado da semana', c ? fmtV(ind.tipo, c.valor) : '—', c ? c.como : 'sem dado', c && m ? (dentro(m, c.valor) ? 'ok' : 'no') : '')}${cartaoKpi(julga ? 'Melhor dia' : 'Maior dia', ordem.length ? fmtV(ind.tipo, ordem[0].v) : '—', ordem.length ? br(D.dias[ordem[0].i]) : '')}${cartaoKpi(julga ? 'Pior dia' : 'Menor dia', ordem.length > 1 ? fmtV(ind.tipo, ordem[ordem.length - 1].v) : '—', ordem.length > 1 ? br(D.dias[ordem[ordem.length - 1].i]) : '')}</div>`;
  const campos = camposPorDia(a), comp = composicao(a), ids = A.map(x => x.ind.id), pos = ids.indexOf(indSel);
  const cab = `<div class="pcabind"><div><small>${esc(nomeCurto(GRUPOS_TELA().find(g => g.id === ind.grupo) || { nome: '' }))} · ${pos + 1} de ${ids.length}</small><h2>${esc(ind.nome)}</h2></div>${selo(a)}<div class="pnav"><button type="button" data-ind="${ids[(pos + ids.length - 1) % ids.length]}">← anterior</button><button type="button" data-ind="${ids[(pos + 1) % ids.length]}">próximo →</button></div></div>`;
  return `<div class="pponto">${lateral}<div class="pdet">${cab}${kpis}
    <div class="pgrid g31">${visual('1 · Evolução dia a dia', m ? 'linha tracejada = meta · verde dentro, vermelho fora' : 'sem meta: acompanhamento', grafico(a, true))}${visual('2 · Onde está em relação à meta', br(a.usado), velocimetro(a))}</div>
    <div class="pgrid g2">${visual('3 · Como se chega no número', 'ponto a ponto', passos(a))}${visual('4 · Do que é feito', 'composição em ' + br(a.usado), comp || '<p class="pvazio">Este indicador não tem composição para mostrar.</p>')}</div>
    ${visual('5 · Cada dia do ' + (D.mes ? 'mês' : 'período'), 'clique num dia para filtrar o relatório', tabelaDiaria(a), 'larga')}
    ${visual('6 · Todos os números do JMS, por dia', '', campos.length ? `<div class="ptab"><table><thead><tr><th>Campo</th>${D.dias.map(d => `<th class="${d === a.usado ? 'sel' : ''}">${br(d)}</th>`).join('')}</tr></thead><tbody>${campos.map(l => `<tr><td class="nm">${esc(l[0])}</td>${l[1].map((v, i) => `<td class="${D.dias[i] === a.usado ? 'selc' : ''}">${v}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : '<p class="pvazio">Este indicador não traz campos de detalhe.</p>', 'larga')}
  </div></div>`;
}

/* ===== PÁGINA 3 · MATRIZ ===== */
function celulaMes(ind) { const r = leitura(ind, 'MES'), v = r ? r.valor : null, ok = dentro(metaDo(ind), v); return `<td class="c ${v === null ? 'vz' : ok === null ? '' : ok ? 'cok' : 'cno'}"><b>${ok === null ? '' : ok ? '✓ ' : '✕ '}${curto(ind.tipo, v)}</b></td>`; }
function paginaMatriz(A) {
  const cab = D.dias.map(d => `<th data-dia="${d}" class="${d === sel() ? 'sel' : ''}">${curtoDia(d)}</th>`).join('');
  const corpo = GRUPOS_TELA().map(g => {
    const L = A.filter(a => a.ind.grupo === g.id); if (!L.length) return '';
    return `<tr class="grp"><td colspan="${D.dias.length + (longo() ? 5 : 4)}">${esc(nomeCurto(g))}</td></tr>` + L.map(a => {
      const mx = Math.max(...a.serie.filter(v => v !== null), 0) || 1;
      return `<tr data-ind="${a.ind.id}" tabindex="0"><td class="nm">${esc(a.ind.nome)}</td><td class="meta">${a.meta ? esc(a.meta.texto.replace('Meta ', '')) : '—'}</td>${longo() ? celulaMes(a.ind) : ''}${a.serie.map((v, i) => {
        const ok = dentro(a.meta, v), cl = v === null ? 'vz' : ok === null ? 'lv' : ok ? 'cok' : 'cno';
        return `<td class="c ${cl}${D.dias[i] === sel() ? ' selc' : ''}"${cl === 'lv' ? ` style="--tom:${(0.1 + 0.55 * v / mx).toFixed(2)}"` : ''} data-tip="${esc(dica(D.dias[i], a, v))}">${ok === null ? '' : ok ? '✓ ' : '✕ '}${curto(a.ind.tipo, v)}</td>`;
      }).join('')}<td class="meta">${a.meta && a.comDado ? a.noAlvo + '/' + a.comDado : ''}</td><td>${mini(a)}</td></tr>`;
    }).join('');
  }).join('');
  return visual(D.faixa ? 'Matriz de ' + faixaNome() : D.mes ? 'Matriz de ' + mesNome(D.mes) : 'Matriz dos ' + D.dias.length + ' dias', 'clique numa linha para o ponto a ponto · clique numa data para filtrar · avaria e extravio em quantidade por milhão', `<div class="ptab matriz"><table><thead><tr><th>Indicador</th><th>Meta</th>${longo() ? '<th data-dia="MES">' + (D.faixa ? 'Janela' : D.mes ? 'Mês' : '30 dias') + '</th>' : ''}${cab}<th>Na meta</th><th>Tendência</th></tr></thead><tbody>${corpo}</tbody></table></div><p class="pleg"><span><i class="cok"></i>dentro da meta</span><span><i class="cno"></i>fora da meta</span><span><i class="lv"></i>sem meta (mais escuro = valor maior na linha)</span></p>`, 'larga');
}

/* ===== PÁGINA 4 · POR ÁREA ===== */
function paginaAreas(A) {
  return GRUPOS_TELA().map(g => {
    const L = A.filter(a => a.ind.grupo === g.id); if (!L.length) return '';
    const ok = L.filter(a => a.ok === true).length, no = L.filter(a => a.ok === false).length;
    return `<div class="parea"><h2>${esc(nomeCurto(g))}<span>${ok ? `<i class="ok">✓ ${ok} na meta</i>` : ''}${no ? `<i class="no">✕ ${no} fora</i>` : ''}</span></h2><div class="pblocos">${L.map(a => `<button type="button" class="pbloco ${a.ok === true ? 'ok' : a.ok === false ? 'no' : ''}" data-ind="${a.ind.id}"><span>${esc(a.ind.nome)}</span><b>${fmtV(a.ind.tipo, a.valor)}</b><em>${a.meta ? esc(a.meta.texto) + (a.valor === null ? '' : a.ok ? ' · ✓' : ' · ✕') : 'sem meta'}${a.usado !== sel() ? ' · ' + br(a.usado) : ''}</em>${mini(a)}${variacao(a, a.vespera, 'dia anterior')}</button>`).join('')}</div></div>`;
  }).join('');
}

/* ===== ABA PHILLIPE: o usuário escolhe, num calendário, a janela de tempo (dia inicial e final) dos indicadores ===== */
const CAL = { ini: null, fim: null, mes: null };   // seleção e mês exibido; fica fora do DOM porque a tela é redesenhada durante a leitura
const MESES_EXT = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const LIMITE_JANELA = 62;
const mesMais = (m, n) => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1 + n, 1)).toISOString().slice(0, 7);
const diasEntre = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000) + 1;
function calIniciar() { if (CAL.ini) return; const ontem = X.soma(hojeJms(), -1); CAL.fim = ontem; CAL.ini = X.soma(ontem, -6); CAL.mes = mesMais(ontem.slice(0, 7), -1); }
function calMes(m) {
  const [a, mm] = m.split('-').map(Number), n = new Date(Date.UTC(a, mm, 0)).getUTCDate(), pad = new Date(Date.UTC(a, mm - 1, 1)).getUTCDay(), hoje = hojeJms();
  let h = `<div class="cal-mes"><div class="cal-tit">${MESES_EXT[mm - 1]} ${a}</div><div class="cal-sem">${['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((x, i) => `<span>${x}</span>`).join('')}</div><div class="cal-gr">`;
  for (let i = 0; i < pad; i++) h += '<i></i>';
  for (let d = 1; d <= n; d++) {
    const dia = m + '-' + String(d).padStart(2, '0'), fora = dia > hoje, ini = dia === CAL.ini, fim = dia === CAL.fim, dentro = CAL.ini && CAL.fim && dia > CAL.ini && dia < CAL.fim;
    h += `<button type="button" data-cd="${dia}" class="${[fora ? 'fora' : '', ini ? 'ini' : '', fim ? 'fim' : '', dentro ? 'dentro' : '', dia === hoje ? 'hoje' : ''].filter(Boolean).join(' ')}"${fora ? ' disabled' : ''}>${d}</button>`;
  }
  return h + '</div></div>';
}
function calDia(dia) {
  if (!CAL.ini || (CAL.ini && CAL.fim)) { CAL.ini = dia; CAL.fim = null; }            // 1º toque: início
  else if (dia < CAL.ini) { CAL.fim = CAL.ini; CAL.ini = dia; }                        // 2º toque antes do início: inverte
  else CAL.fim = dia;                                                                  // 2º toque: fim
  desenhar();
}
function calPreset(k) {
  const y = X.soma(hojeJms(), -1), mesY = y.slice(0, 7);
  if (k === 'ontem') { CAL.ini = y; CAL.fim = y; }
  else if (k === '7') { CAL.ini = X.soma(y, -6); CAL.fim = y; }
  else if (k === '14') { CAL.ini = X.soma(y, -13); CAL.fim = y; }
  else if (k === '30') { CAL.ini = X.soma(y, -29); CAL.fim = y; }
  else if (k === 'mes') { CAL.ini = mesY + '-01'; CAL.fim = y; }
  else if (k === 'ant') { const m = mesMais(mesY, -1); CAL.ini = m + '-01'; CAL.fim = X.soma(mesMais(m, 1) + '-01', -1); }
  CAL.mes = mesMais(CAL.fim.slice(0, 7), -1); desenhar();
}
async function aplicarFaixa() {
  if (ctrl) { status('Aguarde a leitura atual terminar (ou cancele) para aplicar outra janela.'); return; }
  if (!(CAL.ini && CAL.fim)) { alert('Toque no dia inicial e no dia final no calendário.'); return; }
  const n = diasEntre(CAL.ini, CAL.fim);
  if (n > LIMITE_JANELA) { alert('Escolha no máximo ' + LIMITE_JANELA + ' dias: cada dia exige dezenas de consultas ao JMS.'); return; }
  $('itModo').value = 'faixa'; mostrarCampos();
  if (await abrirSalva()) { pagina = 'phillipe'; desenhar(); return; }
  pagina = 'phillipe'; status('Lendo ' + n + ' dia(s) no JMS (' + br2(CAL.ini) + ' a ' + br2(CAL.fim) + '): a matriz vai sendo preenchida.');
  gerar();
}
const br2 = d => d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4);
/* ---- tabelas de números da aba Phillipe: (1) por dia, (2) dias × indicadores, (3) completa ---- */
const DSEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const diaSem = d => DSEM[new Date(d + 'T12:00:00').getDay()];
const brFull = d => d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4);
const exato = (tipo, v) => (v === null || v === undefined ? '—' : tipo === 'pct' ? (v * 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%' : tipo === 'ppm' ? Math.round(v * 1e6).toLocaleString('pt-BR') : tipo === 'min' ? duracao(v) : Math.round(v).toLocaleString('pt-BR'));
const brutoNum = (tipo, v) => (v === null || v === undefined ? '' : String(tipo === 'pct' ? +(v * 100).toFixed(4) : tipo === 'ppm' ? Math.round(v * 1e6) : tipo === 'min' ? +v.toFixed(2) : Math.round(v * 100) / 100).replace('.', ','));
const nomeGrupo = ind => (GRUPOS_TELA().find(g => g.id === ind.grupo) || { nome: ind.grupo }).nome;
const unidade = tipo => (tipo === 'pct' ? '%' : tipo === 'ppm' ? 'por milhão' : tipo === 'min' ? 'tempo' : 'quantidade');
const situ = (m, v) => { if (v === null || v === undefined) return 'sem dado'; const ok = dentro(m, v); return ok === null ? 'sem meta' : ok ? 'na meta' : 'fora da meta'; };
const PHF = { q: '', sit: '' };   // filtros da tabela completa (ficam fora do DOM: a tela é redesenhada durante a leitura)
function valorDe(ind, d) { const r = leitura(ind, d); return { r, v: r && r.valor !== undefined ? r.valor : null }; }
// uma linha por indicador × dia (e por indicador × janela consolidada)
function linhasCompletas() {
  const L = [];
  for (const ind of todos()) {
    const m = metaDo(ind);
    for (const d of D.dias.concat('MES')) {
      const { r, v } = valorDe(ind, d);
      L.push({ d, ind, m, r, v, sit: situ(m, v), area: nomeGrupo(ind) });
    }
  }
  return L;
}
function tabelaPorDia() {
  const I = todos(), vol = I.filter(i => i.tipo === 'qtd'), cab = ['Dia', 'Semana', ...vol.map(i => i.nome), 'Indicadores com número', 'Na meta', 'Fora da meta', 'Sem meta', 'Sem dado', 'Aderência às metas'];
  const linha = d => {
    let na = 0, fora = 0, sm = 0, sd = 0, com = 0;
    I.forEach(ind => { const { v } = valorDe(ind, d), m = metaDo(ind); if (v === null) { sd++; return; } com++; const ok = dentro(m, v); if (ok === null) sm++; else if (ok) na++; else fora++; });
    return { d, tex: [d === 'MES' ? 'Janela (consolidado)' : brFull(d), d === 'MES' ? D.dias.length + ' dias' : diaSem(d), ...vol.map(i => exato(i.tipo, valorDe(i, d).v)), com, na, fora, sm, sd, na + fora ? exato('pct', na / (na + fora)) : '—'],
      csv: [d === 'MES' ? 'Janela' : brFull(d), d === 'MES' ? D.dias.length + ' dias' : diaSem(d), ...vol.map(i => brutoNum(i.tipo, valorDe(i, d).v)), com, na, fora, sm, sd, na + fora ? brutoNum('pct', na / (na + fora)) : ''] };
  };
  return { cab, linhas: D.dias.map(linha).concat(linha('MES')) };
}
function tabelaCruzada() {
  const cab = ['Área', 'Indicador', 'Meta', ...D.dias.map(brFull), 'Janela (consolidado)'], linhas = [];
  for (const ind of todos()) {
    const m = metaDo(ind), cel = d => { const { v } = valorDe(ind, d); return { t: exato(ind.tipo, v), c: v === null ? 'vz' : dentro(m, v) === null ? '' : dentro(m, v) ? 'cok' : 'cno', csv: brutoNum(ind.tipo, v) }; };
    const dias = D.dias.map(cel), mes = cel('MES');
    linhas.push({ area: nomeGrupo(ind), ind: ind.nome, meta: m ? m.texto.replace('Meta ', '') : '—', dias, mes });
  }
  return { cab, linhas };
}
const csvDe = rows => '\ufeff' + rows.map(l => l.map(c => '"' + String(c == null ? '' : c).replace(/"/g, '""') + '"').join(';')).join('\r\n');
function baixarCsv(nome, rows) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csvDe(rows)], { type: 'text/csv;charset=utf-8' }));
  a.download = `indicadores_${D.faixa ? D.faixa.ini + '_' + D.faixa.fim : D.dia}_${nome}.csv`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
const MAX_LINHAS_TELA = 600;
function completaFiltrada() { const q = semAcento(PHF.q.trim()); return linhasCompletas().filter(l => (!PHF.sit || l.sit === PHF.sit) && (!q || semAcento([l.ind.nome, l.area, l.d === 'MES' ? 'janela consolidado' : brFull(l.d)].join(' ')).includes(q))); }
const semAcento = t => String(t == null ? '' : t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function corpoCompleta() {
  const F = completaFiltrada(), mostra = F.slice(0, MAX_LINHAS_TELA);
  return `<p class="phn">${F.length.toLocaleString('pt-BR')} linha(s)${F.length > MAX_LINHAS_TELA ? ` · mostrando as ${MAX_LINHAS_TELA} primeiras (o CSV leva todas)` : ''}</p><div class="phtab"><table><thead><tr><th>Dia</th><th>Sem.</th><th>Área</th><th>Indicador</th><th>Resultado</th><th>Número</th><th>Unidade</th><th>Numerador</th><th>Denominador</th><th>Meta</th><th>Situação</th><th>Observação</th></tr></thead><tbody>` +
    mostra.map(l => { const r = l.r || {}; return `<tr class="${l.d === 'MES' ? 'cons' : ''}"><td>${l.d === 'MES' ? 'Janela' : brFull(l.d)}</td><td>${l.d === 'MES' ? '' : diaSem(l.d)}</td><td>${esc(l.area)}</td><td>${esc(l.ind.nome)}</td><td class="n ${l.sit === 'na meta' ? 'cok' : l.sit === 'fora da meta' ? 'cno' : ''}">${esc(exato(l.ind.tipo, l.v))}</td><td class="n">${esc(brutoNum(l.ind.tipo, l.v) || '—')}</td><td>${unidade(l.ind.tipo)}</td><td class="n">${r.num !== undefined && r.num !== null ? Math.round(r.num).toLocaleString('pt-BR') : ''}</td><td class="n">${r.den !== undefined && r.den !== null ? Math.round(r.den).toLocaleString('pt-BR') : ''}</td><td>${l.m ? esc(l.m.texto.replace('Meta ', '')) : '—'}</td><td>${l.sit}</td><td>${esc(l.d === 'MES' ? (r.como || '') : (r.erro ? 'erro: ' + r.erro : ''))}</td></tr>`; }).join('') + '</tbody></table></div>';
}
function csvCompleta() {
  return [['Dia', 'Semana', 'Área', 'Indicador', 'Resultado', 'Número', 'Unidade', 'Numerador', 'Denominador', 'Meta', 'Situação', 'Observação']].concat(completaFiltrada().map(l => { const r = l.r || {}; return [l.d === 'MES' ? 'Janela' : brFull(l.d), l.d === 'MES' ? '' : diaSem(l.d), l.area, l.ind.nome, exato(l.ind.tipo, l.v), brutoNum(l.ind.tipo, l.v), unidade(l.ind.tipo), r.num != null ? Math.round(r.num) : '', r.den != null ? Math.round(r.den) : '', l.m ? l.m.texto.replace('Meta ', '') : '', l.sit, l.d === 'MES' ? (r.como || '') : (r.erro ? 'erro: ' + r.erro : '')]; }));
}
function tabelasPhillipe() {
  const T1 = tabelaPorDia(), T2 = tabelaCruzada();
  const bt = (k, t) => `<button type="button" class="phb" data-phcsv="${k}">${t}</button>`;
  const t1 = `<section class="phsec"><header><h3>1 · Números por dia</h3>${bt('dia', 'Baixar CSV')}</header><p class="phn">Uma linha por dia da janela: volumes e quantos indicadores ficaram na meta, fora da meta, sem meta e sem dado.</p><div class="phtab"><table><thead><tr>${T1.cab.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${T1.linhas.map(l => `<tr class="${l.d === 'MES' ? 'cons' : ''}">${l.tex.map((c, i) => `<td class="${i > 1 ? 'n' : ''}">${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></section>`;
  let ult = '';
  const t2 = `<section class="phsec"><header><h3>2 · Dias × indicadores</h3>${bt('cruz', 'Baixar CSV')}</header><p class="phn">Cada indicador numa linha e cada dia da janela numa coluna, com o número exato. Verde = na meta, vermelho = fora da meta, cinza = sem dado.</p><div class="phtab cruz"><table><thead><tr><th class="fx">Indicador</th><th>Meta</th>${D.dias.map(d => `<th>${d.slice(8, 10)}/${d.slice(5, 7)}<small>${diaSem(d)}</small></th>`).join('')}<th>Janela</th></tr></thead><tbody>` +
    T2.linhas.map(l => { const g = l.area !== ult ? `<tr class="grp"><td colspan="${D.dias.length + 3}">${esc(l.area)}</td></tr>` : ''; ult = l.area; return g + `<tr><td class="fx">${esc(l.ind)}</td><td>${esc(l.meta)}</td>${l.dias.map(c => `<td class="n ${c.c}">${esc(c.t)}</td>`).join('')}<td class="n cons ${l.mes.c}">${esc(l.mes.t)}</td></tr>`; }).join('') + '</tbody></table></div></section>';
  const t3 = `<section class="phsec"><header><h3>3 · Tabela completa</h3>${bt('completa', 'Baixar CSV')}</header><p class="phn">Todas as linhas (indicador × dia, mais a janela consolidada) com resultado, número, numerador, denominador, meta e situação. Serve para filtrar e montar tabela dinâmica no Excel.</p>` +
    `<div class="phfil"><input id="phQ" type="search" placeholder="Filtrar por indicador, área ou dia (ex.: avaria, 25/11)" value="${esc(PHF.q)}"><select id="phSit"><option value="">Todas as situações</option>${['na meta', 'fora da meta', 'sem meta', 'sem dado'].map(x => `<option value="${x}"${PHF.sit === x ? ' selected' : ''}>${x}</option>`).join('')}</select></div><div id="phCompleta">${corpoCompleta()}</div></section>`;
  return `<div class="phtabelas">${t1}${t2}${t3}</div>`;
}

function paginaPhillipe(A) {
  calIniciar();
  const n = CAL.ini && CAL.fim ? diasEntre(CAL.ini, CAL.fim) : 0, m2 = mesMais(CAL.mes, 1), hoje = hojeJms();
  const sel = CAL.ini && CAL.fim ? `<b>${br2(CAL.ini)}</b> a <b>${br2(CAL.fim)}</b> · ${n} dia${n > 1 ? 's' : ''} · cerca de ${n * X.LISTA.length} consultas ao JMS` : CAL.ini ? `Início em <b>${br2(CAL.ini)}</b>: toque no dia final` : 'Toque no dia inicial';
  const barra = `<div class="phbar"><div class="phpre">${[['ontem', 'Ontem'], ['7', '7 dias'], ['14', '14 dias'], ['30', '30 dias'], ['mes', 'Este mês'], ['ant', 'Mês passado']].map(([k, t]) => `<button type="button" data-cp="${k}">${t}</button>`).join('')}</div>` +
    `<div class="phsel">${sel}${n > LIMITE_JANELA ? ` <em>(máximo ${LIMITE_JANELA} dias)</em>` : ''}</div><button type="button" class="primary" data-ca="1"${(!(CAL.ini && CAL.fim) || n > LIMITE_JANELA) ? ' disabled' : ''}>Aplicar janela</button></div>`;
  const cal = `<div class="phcal"><button type="button" class="phnav" data-cn="-1" aria-label="Mês anterior">‹</button>${calMes(CAL.mes)}${calMes(m2)}<button type="button" class="phnav" data-cn="1" aria-label="Próximo mês"${m2 >= hoje.slice(0, 7) ? ' disabled' : ''}>›</button></div>`;
  const cab = `<div class="phtop"><h2>Janela de tempo dos indicadores</h2><p>Escolha no calendário o dia inicial e o dia final. Os indicadores são lidos no JMS para todos os dias da janela e mostrados consolidados, com a matriz dia a dia logo abaixo. O dia de hoje ainda está em andamento e fica fora do consolidado.</p></div>`;
  let res = '';
  if (D && D.faixa) res = `<div class="phres"><h3>Resultado da janela ${esc(faixaNome())} <small>${D.dias.length} dia(s)${D.lendo ? ' · lendo…' : ''}</small></h3>${tabelasPhillipe()}<details class="phdet"><summary>Painel de metas e matriz colorida da janela</summary>${paginaGeral(A)}${paginaMatriz(A)}</details></div>`;
  else res = '<p class="pnota">Nenhuma janela aplicada ainda. Escolha o período e clique em <b>Aplicar janela</b>.</p>';
  return `<div class="ph">${cab}${barra}${cal}${res}</div>`;
}

/* ===== MONTAGEM ===== */
function desenhar() {
  if (!D) return;
  if (diaSel && D.dias.indexOf(diaSel) < 0 && !(diaSel === 'MES' && longo())) diaSel = null;
  const A = todos().map(avaliar), nFora = A.filter(a => a.ok === false).length;
  // as matrizes são abas próprias: 7 e 30 dias sempre visíveis (no modo mês, também a do mês)
  const botao = (id, n, rotulo, on, attr, extra) => `<button type="button" role="tab" aria-selected="${on}" class="${on ? 'on' : ''}" ${attr}>${n} · ${rotulo}${extra || ''}</button>`;
  const modoAtual = D.faixa ? 'faixa' : D.mes ? 'mes' : longo() ? '30' : 'semana';
  const matrizes = (D.faixa ? [['faixa', 'Matriz da janela']] : D.mes ? [['mes', 'Matriz do mês']] : []).concat([['semana', 'Matriz 7 dias'], ['30', 'Matriz 30 dias']]);
  let n = 0;
  const abas = `<nav class="pabas" role="tablist">${PAGINAS.map(p => (p[0] !== 'matriz'
    ? botao(p[0], ++n, p[1], p[0] === pagina, `data-pag="${p[0]}"`, p[0] === 'geral' && nFora ? `<i>${nFora}</i>` : '')
    : matrizes.map(m => botao(m[0], ++n, m[1], pagina === 'matriz' && m[0] === modoAtual, m[0] === modoAtual ? 'data-pag="matriz"' : `data-matriz="${m[0]}"`)).join(''))).join('')}</nav>`;
  const fatiador = `<div class="pfatia"><span>${longo() ? 'Em análise' : 'Dia em análise'}</span>${longo() ? `<button type="button" data-dia="MES" class="${sel() === 'MES' ? 'on' : ''}"><b>${D.faixa ? 'Janela · ' + faixaNome() + ' consolidada' : D.mes ? 'Mês inteiro · ' + mesNome(D.mes) : '30 dias consolidados'}</b></button>` : ''}${D.dias.map(d => `<button type="button" data-dia="${d}" class="${d === sel() ? 'on' : ''}">${curtoDia(d)}</button>`).join('')}<em>unidade ${esc(D.cfg.centro)} · lido às ${new Date(D.quando).toLocaleTimeString('pt-BR')} · metas da página <a href="indicadores.html">Indicadores</a> · “—” = o JMS não devolveu o dado</em></div>`;
  const aviso = longo() ? `<p class="pnota">${D.lendo ? '<b>Lendo o período… os números ainda estão incompletos.</b> ' : D.parcial ? '<b>Leitura interrompida: o período está incompleto.</b> ' : ''}Consolidado do período calculado por este painel a partir dos dias fechados (o de hoje fica de fora): taxas = soma ÷ soma; volume triado = total; backlog e pendências = média diária; espera = mediana. O número mensal oficial do JMS pode diferir; os últimos 2 dias ainda podem mudar.</p>` : '';
  const corpo = pagina === 'ponto' ? paginaPonto(A) : pagina === 'matriz' ? paginaMatriz(A) : pagina === 'areas' ? paginaAreas(A) : pagina === 'phillipe' ? paginaPhillipe(A) : paginaGeral(A);
  const falhas = D.falhas.length ? `<div class="itfalhas"><b>Consultas que falharam (${D.falhas.length}):</b><ul>${D.falhas.slice(0, 12).map(f => `<li>${esc(f)}</li>`).join('')}</ul></div>` : '';
  const rolLista = document.querySelector('#itCorpo .plista'), topoLista = rolLista ? rolLista.scrollTop : 0;
  $('itCorpo').innerHTML = abas + fatiador + aviso + `<div class="ppag">${corpo}</div>` + falhas;
  const novaLista = document.querySelector('#itCorpo .plista'); if (novaLista) novaLista.scrollTop = topoLista;
}
const rolar = () => { const c = document.querySelector('.content'); if (c) c.scrollTop = 0; };
function abrirIndicador(id) { indSel = id; const mudou = pagina !== 'ponto'; pagina = 'ponto'; soFora = soFora && mudou === false; desenhar(); if (mudou) rolar(); }

(function ligar() {
  const tip = document.createElement('div'); tip.className = 'ittip'; tip.hidden = true; document.body.appendChild(tip);
  const corpo = $('itCorpo');
  corpo.addEventListener('mousemove', e => {
    const el = e.target.closest('[data-tip]'); if (!el) { tip.hidden = true; return; }
    tip.textContent = el.getAttribute('data-tip'); tip.hidden = false;
    tip.style.left = Math.min(e.clientX + 12, window.innerWidth - tip.offsetWidth - 8) + 'px'; tip.style.top = Math.max(8, e.clientY - tip.offsetHeight - 10) + 'px';
  });
  corpo.addEventListener('mouseleave', () => { tip.hidden = true; });
  corpo.addEventListener('click', e => {
    tip.hidden = true;
    const pc = e.target.closest('[data-phcsv]');
    if (pc) { const k = pc.dataset.phcsv; if (k === 'dia') { const T = tabelaPorDia(); baixarCsv('por_dia', [T.cab].concat(T.linhas.map(l => l.csv))); } else if (k === 'cruz') { const T = tabelaCruzada(); baixarCsv('dias_x_indicadores', [T.cab].concat(T.linhas.map(l => [l.area, l.ind, l.meta, ...l.dias.map(c => c.csv), l.mes.csv]))); } else baixarCsv('completa', csvCompleta()); return; }
    const cd = e.target.closest('[data-cd]'); if (cd) { calDia(cd.dataset.cd); return; }
    const cn = e.target.closest('[data-cn]'); if (cn) { CAL.mes = mesMais(CAL.mes, Number(cn.dataset.cn)); desenhar(); return; }
    const cp = e.target.closest('[data-cp]'); if (cp) { calPreset(cp.dataset.cp); return; }
    if (e.target.closest('[data-ca]')) { aplicarFaixa(); return; }
    const pg = e.target.closest('[data-pag]'); if (pg) { pagina = pg.dataset.pag; desenhar(); rolar(); return; }
    const mz = e.target.closest('[data-matriz]'); if (mz) { if (ctrl) { status('Aguarde a leitura terminar para trocar a matriz.'); return; } pagina = 'matriz'; trocarMatriz(mz.dataset.matriz); rolar(); return; }
    const dia = e.target.closest('[data-dia]'); if (dia) { diaSel = dia.dataset.dia; desenhar(); return; }
    const ind = e.target.closest('[data-ind]'); if (ind) abrirIndicador(ind.dataset.ind);
  });
  corpo.addEventListener('input', e => { if (e.target.id === 'phQ') { PHF.q = e.target.value; const c = document.getElementById('phCompleta'); if (c) c.innerHTML = corpoCompleta(); } });
  corpo.addEventListener('change', e => {
    if (e.target.id === 'phSit') { PHF.sit = e.target.value; const c = document.getElementById('phCompleta'); if (c) c.innerHTML = corpoCompleta(); return; } if (e.target.id === 'pSoFora') { soFora = e.target.checked; if (soFora) { const A = todos().map(avaliar), f = A.filter(a => a.ok === false); if (f.length && !f.some(a => a.ind.id === indSel)) indSel = f.sort((x, y) => y.gravidade - x.gravidade)[0].ind.id; } desenhar(); } });
  document.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.matches && e.target.matches('tr[data-ind]')) { abrirIndicador(e.target.dataset.ind); return; }
    if (pagina !== 'ponto' || !D || /INPUT|SELECT|TEXTAREA/.test((document.activeElement || {}).tagName || '')) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { const ids = todos().map(i => i.id), p = Math.max(0, ids.indexOf(indSel)); abrirIndicador(ids[(p + (e.key === 'ArrowRight' ? 1 : ids.length - 1)) % ids.length]); }
  });
})();

$('itGerar').onclick = gerar;
const CHAVE = { semana: 'indTesteFoto', 30: 'indTesteFoto30', mes: 'indTesteFotoMes', faixa: 'indTesteFotoFaixa' };
// botões da página Matriz: usa a leitura guardada ou lê o período
async function trocarMatriz(modo) {
  $('itModo').value = modo; mostrarCampos();
  if (await abrirSalva()) return;
  status('Lendo ' + (modo === '30' ? 'os 30 dias' : modo === 'mes' ? 'o mês' : 'os 7 dias') + ' no JMS: são centenas de consultas e leva alguns minutos. A matriz vai sendo preenchida.');
  gerar();
}
function mostrarCampos() { const v = $('itModo').value, m = v === 'mes'; $('itMes').parentElement.hidden = !m; $('itDia').parentElement.hidden = m || v === 'faixa'; }
// mostra a última leitura guardada do modo escolhido (7 dias: até 12 h; mês: o mesmo mês)
async function abrirSalva() {
  try {
    const modoMes = $('itModo').value === 'mes', modoFaixa = $('itModo').value === 'faixa', k = CHAVE[$('itModo').value];
    const f = (await chrome.storage.local.get(k))[k];
    if (!f || (modoFaixa ? !(f.faixa && f.faixa.ini === CAL.ini && f.faixa.fim === CAL.fim) || Date.now() - f.quando >= 12 * 3600000 : modoMes ? f.mes !== $('itMes').value : Date.now() - f.quando >= 12 * 3600000)) return false;
    D = Object.assign({}, f, { quando: new Date(f.quando) }); diaSel = null; if (!modoMes) $('itDia').value = f.dia; desenhar();
    status('Última leitura salva (' + D.quando.toLocaleString('pt-BR') + '). Use Atualizar para reler.'); return true;
  } catch (_) { return false; }
}
$('itCancelar').onclick = () => { if (ctrl) ctrl.abort(); };
(async () => {
  $('itDia').value = X.soma(hojeJms(), -1); $('itDia').max = hojeJms();
  $('itSc').value = C.CFG.CGE_COD; $('itReg').value = C.CFG.SCAN_SITE;
  $('itMes').value = X.soma(hojeJms(), -1).slice(0, 7); $('itMes').max = hojeJms().slice(0, 7);
  $('itModo').onchange = async () => { mostrarCampos(); if (!ctrl && !(await abrirSalva())) status($('itModo').value === 'mes' ? 'Escolha o mês e clique em Atualizar. A leitura de um mês inteiro leva alguns minutos.' : $('itModo').value === '30' ? 'Escolha o dia final e clique em Atualizar. A leitura de 30 dias leva alguns minutos.' : 'Escolha o dia e clique em Atualizar.'); };
  $('itMes').onchange = async () => { if (!ctrl && !(await abrirSalva())) status('Clique em Atualizar para ler ' + $('itMes').value + '.'); };
  mostrarCampos();
  if (!(await abrirSalva())) gerar();
})();
