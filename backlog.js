'use strict';
/* Tela "Backlog": coleta no JMS (somente leitura) e mostra recebimento, processamento e expedição pendentes em cada virada de turno. */
const $ = id => document.getElementById(id);
const C = Core, PX = PISOX, B = BKLG;
const TURNOS_PADRAO = [{ nome: 'T1', inicio: '06:00' }, { nome: 'T2', inicio: '14:00' }, { nome: 'T3', inicio: '22:00' }];
let ctrl = null, token = '', U = null, R = null;

const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
const status = (m, erro) => { $('status').textContent = m; $('status').style.color = erro ? '#b00020' : ''; };
const progresso = (p, m) => { $('barra').style.width = Math.round(p * 100) + '%'; if (m) status(m); };
const n0 = v => (v === null || v === undefined ? '—' : Number(v).toLocaleString('pt-BR'));
// "agora" no relógio de parede do JMS (Brasília), no mesmo formato dos horários dos bipes
const agora = () => PX.W(new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'medium' }).format(new Date()));
const jmsData = t => new Date(t).toISOString().slice(0, 10);

async function lerToken() { const { token: t } = await chrome.storage.session.get(['token']); token = C.limparToken(t || ''); return token; }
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
// poucas tentativas: uma viagem que estoura o limite do JMS não pode segurar a tela (medido: com as 5 tentativas padrão foram mais de 10 min numa só);
// o que falhar aparece listado e os números são marcados como incompletos
const opcoes = () => ({ signal: ctrl.signal, fetch: fetchJms, log() {}, pausa: 120, esperas: [5] });
const parar = e => e instanceof C.TokenInvalido || e instanceof C.Cancelado;
async function pool(lista, n, fn) { let i = 0; await Promise.all(Array.from({ length: Math.min(n, lista.length) }, async () => { while (i < lista.length) { const k = i++; await fn(lista[k], k); } })); }

async function listaSec(extra, ini, fim) {
  const out = [];
  for (let p = 1; p <= 60; p++) {
    const res = await fetchJms('https://gw.jtjms-br.com/transportation/tmsBranchTrackingDetail/page', { method: 'POST', signal: ctrl.signal,
      headers: { authToken: token, lang: 'PT', langType: 'PT', timezone: 'GMT-0300', routeName: 'brancTaskTrackSearch', 'Content-Type': 'application/json;charset=utf-8' },
      body: JSON.stringify({ current: p, size: 100, startDepartureTime: ini, endDepartureTime: fim, countryId: '1', ...extra }) });
    const j = await res.json(); if (j.code !== 1) throw new Error('lista de secundárias: ' + (j.msg || j.code));
    const rs = (j.data && j.data.records) || []; out.push(...rs); if (rs.length < 100) break;
  }
  return out;
}

async function bipes(tipo, base, id, sec) {
  if (tipo === 'carga') return (await C.saidaBipesViagem(token, base, id, sec, opcoes())).regs;
  let r = await new C.SaidaBipesApi(token, base, { ...opcoes(), tipo: 'descarga' }).todos(id);
  if (sec) { const b = await new C.SaidaBipesApi(token, base, { ...opcoes(), tipo: 'descarga', sec: true }).todos(id); if (b.regs.length > r.regs.length) r = b; }
  if (r.cortado) U.falhas.push(id + ' · leitura incompleta');
  return r.regs;
}

function turnosDaTela() {
  return [['T1', $('blT1').value], ['T2', $('blT2').value], ['T3', $('blT3').value]].filter(t => t[1]).map(t => ({ nome: t[0], inicio: t[1] }));
}

// o mesmo cálculo do motor em segundo plano (backlogcore.montar)
function calcular() {
  if (!U) return;
  const r = B.montar(U.P, U.proc, U.chegadas, { turnos: U.turnos, n: U.nCortes, t: U.t0, tol: 20 * 60000, falhas: U.falhas, completo: U.completo });
  r.sel = R && R.sel; R = r;
}

async function gerar() {
  if (ctrl) return;
  if (!(await lerToken())) { alert('Sem token do JMS\nAbra o JMS, navegue em qualquer tela e tente de novo.'); return; }
  const turnos = turnosDaTela(); if (turnos.length < 2) { alert('Informe o início de pelo menos dois turnos.'); return; }
  try { await chrome.storage.local.set({ backlogCfg: { turnos, n: $('blN').value, sc: $('blSc').value } }); } catch (_) {}
  ctrl = new AbortController(); $('blGerar').disabled = true; $('blCancelar').disabled = false;
  const sc = $('blSc').value.trim() || C.CFG.CGE_COD, nCortes = Number($('blN').value) || 3, t0 = agora();
  const primeiraVirada = B.cortes(turnos, t0, nCortes)[0].t, inicio = primeiraVirada - (B.JANELA_H + 3) * 3600000;
  U = { t0, P: PX.criar(C.CFG.BASE), proc: new Map(), chegadas: new Map(), falhas: [], turnos, nCortes, completo: false };
  R = null;
  try {
    progresso(0.01, 'lendo as listas de viagens…');
    const ini = jmsData(inicio - 3 * 86400000) + ' 00:00:00', fim = jmsData(t0 + 86400000) + ' 23:59:59';
    const prim = await new C.SaidaListaApi(token, opcoes()).lote({ startCode: '', ini, fim });
    const secIn = await listaSec({ endCode: sc }, ini, fim), secOut = await listaSec({ startCode: sc }, ini, fim);
    const andou = r => Number(r.shipmentState) >= 3 || !!(r.actualDepartureTime || r.appDepartureTime || r.actualUnlockTime || r.unlockTime || r.actualArrivalTime);
    const antes = s => !!s && PX.W(s) < inicio;
    const ent = [], sai = [], vistos = new Set();
    const junta = (r, sec) => {
      if (Number(r.shipmentState) === 5) return;
      const chega = String(r.startCode) !== sc && (sec ? String(r.endCode) === sc : true), sairia = String(r.endCode) !== sc && (sec ? String(r.startCode) === sc : true);
      if (chega && andou(r) && !antes(r.actualUnlockTime || r.unlockTime || r.actualArrivalTime) && !vistos.has('E' + r.shipmentNo)) { vistos.add('E' + r.shipmentNo); ent.push({ r, sec }); }
      if (sairia && !antes(r.actualDepartureTime || r.appDepartureTime) && (andou(r) || Number(r.shipmentState) === 2 || Number(r.scanMainWaybillNum) > 0 || r.loadStartTime) && !vistos.has('S' + r.shipmentNo)) { vistos.add('S' + r.shipmentNo); sai.push({ r, sec }); }
    };
    secIn.forEach(r => junta(r, true)); secOut.forEach(r => junta(r, true)); prim.forEach(r => junta(r, false));
    const nome = (secOut[0] && secOut[0].startName) || (prim.find(r => String(r.startCode) === sc) || {}).startName; if (nome) U.P.base = nome;
    const doDestino = ent.filter(({ r }) => String(r.endCode) === sc);
    const total = sai.length + ent.length + doDestino.length; let feito = 0;
    const anda = txt => { progresso(0.02 + 0.58 * (++feito) / Math.max(1, total), txt + ' (' + feito + ' de ' + total + ')'); };
    const morto = () => ctrl.signal.aborted;

    // 1) cargas primeiro: assim o backlog nunca aparece maior do que é por falta de leitura de carga
    await pool(sai, 3, async ({ r, sec }) => {
      if (morto()) return;
      try { PX.addCarga(U.P, r.shipmentNo, await bipes('carga', sc, r.shipmentNo, sec)); }
      catch (e) { if (parar(e)) throw e; U.falhas.push(r.shipmentNo + ' · carga: ' + e.message); }
      anda('lendo o que foi carregado');
    });
    await pool(ent, 3, async ({ r, sec }) => {
      if (morto()) return;
      try { PX.addDescarga(U.P, r.shipmentNo, await bipes('descarga', sc, r.shipmentNo, sec)); }
      catch (e) { if (parar(e)) throw e; U.falhas.push(r.shipmentNo + ' · descarga: ' + e.message); }
      anda('lendo o que foi recebido');
    });
    // 2) o que cada veículo com destino na base trouxe da origem (backlog de recebimento)
    await pool(doDestino, 3, async ({ r, sec }) => {
      if (morto()) return;
      const id = r.shipmentNo;
      try {
        PX.addOrigem(U.P, id, await bipes('carga', String(r.startCode), id, sec));
        U.chegadas.set(id, { chegouEm: PX.W(r.actualArrivalTime || r.actualUnlockTime || r.unlockTime), destinoBase: true, linha: r.shipmentName || r.lineName || '', origem: r.startName || String(r.startCode) });
      } catch (e) { if (parar(e)) throw e; U.falhas.push(id + ' · origem: ' + e.message); }
      anda('lendo o que os veículos trouxeram');
    });
    calcular(); desenhar();

    // 3) horário de processamento: esteira (500 por consulta) e, para quem ela não confirma, o histórico "inserida em lote"
    const marcos = B.instantesDe(turnos, t0, nCortes);
    const lista = B.candidatos(U.P, U.proc, marcos);
    const blocos = []; for (let i = 0; i < lista.length; i += 500) blocos.push(lista.slice(i, i + 500));
    const resto = []; let n = 0, errosEsteira = 0, ultimo = Date.now();
    const redesenhar = () => { if (Date.now() - ultimo > 90000) { ultimo = Date.now(); calcular(); desenhar(); } };
    await pool(blocos, 3, async l => {
      if (morto()) return;
      let sobra = l;
      if (errosEsteira < 3) try {
        sobra = B.aplicarEsteira(U.P, U.proc, l, await new C.EsteiraApi(token, { ...opcoes(), pausa: 0, esperas: [3] }).lote(l), agora());
      } catch (e) { if (parar(e)) throw e; if (++errosEsteira === 3) U.falhas.push('esteira: ' + e.message); }
      for (const b of sobra) resto.push(b);
      n += l.length; progresso(0.6 + 0.2 * n / Math.max(1, lista.length), 'horário de processamento pela esteira: ' + n0(n) + ' de ' + n0(lista.length)); redesenhar();
    });
    const lotes = []; for (let i = 0; i < resto.length; i += 200) lotes.push(resto.slice(i, i + 200));
    n = 0; const dias = Math.ceil((agora() - inicio) / 86400000) + 1;
    await pool(lotes, 6, async l => {
      if (morto()) return;
      try {
        const api = new C.ScanApi(token, { ...opcoes(), pausa: 0, janelaDias: dias, tipoBipe: '建包扫描' });
        const quando = agora(), regs = await api.lote(l);
        if (api.total != null && regs.length < Number(api.total)) throw new Error('resposta incompleta');
        B.aplicarHistorico(U.P, U.proc, l, regs, quando);
      } catch (e) { if (parar(e)) throw e; U.falhas.push('inserida em lote: ' + e.message); }
      n += l.length; progresso(0.8 + 0.2 * n / Math.max(1, resto.length), 'conferindo no histórico: ' + n0(n) + ' de ' + n0(resto.length)); redesenhar();
    });
    if (morto()) throw new C.Cancelado('Cancelado');
    U.completo = true; calcular(); R.salvoEm = Date.now(); desenhar();
    progresso(1, U.falhas.length ? 'Concluído com ' + U.falhas.length + ' leitura(s) com erro: os números podem estar incompletos.' : 'Concluído.');
    try { await chrome.storage.local.set({ backlogFoto: Object.assign({}, R, { salvoEm: Date.now() }) }); } catch (e) { console.warn('[Backlog] não salvou:', e.message); }
  } catch (e) {
    status(e instanceof C.Cancelado ? 'Cancelado. O que está na tela é parcial.' : 'Erro: ' + e.message, !(e instanceof C.Cancelado));
  } finally { ctrl = null; $('blGerar').disabled = false; $('blCancelar').disabled = true; $('blExcel').disabled = !R; }
}

/* ---------- TELA: o que cada número significa, o dia em andamento e a passagem entre turnos ---------- */
const FILAS = [
  { k: 'recebimento', nome: 'Recebimento', curto: 'chegou e não foi bipado na descarga', oque: 'O veículo já fez check-in no CGE, mas o pacote que veio nele ainda não teve o bipe de descarga.', fazer: 'Descarregar e bipar a descarga.', some: 'Sai desta fila quando recebe o bipe de descarga.' },
  { k: 'processamento', nome: 'Processamento', curto: 'recebido, ainda sem saca e sem carga', oque: 'O pacote já foi bipado na descarga, mas ainda não entrou em saca nem foi carregado. Volume solto ou volumoso, que não vai em saca, fica aqui até ser carregado.', fazer: 'Triar e colocar em saca (ou carregar, se for solto).', some: 'Sai desta fila quando entra em saca ou é carregado.' },
  { k: 'expedicao', nome: 'Expedição', curto: 'em saca, ainda não carregado', oque: 'O pacote já foi processado (está em saca), mas ainda não teve o bipe de carregamento.', fazer: 'Carregar no veículo e bipar a carga.', some: 'Sai desta fila quando recebe o bipe de carga.' }
];
const pctTxt = (a, b) => (b ? (100 * a / b).toFixed(1).replace('.', ',') + '%' : '—');
const horaDe = t => B.rotulo(t).slice(6);
const nomeMarco = m => (m.agora ? 'Agora · ' + m.rotulo : m.rotulo + ' · virada ' + m.sai + ' → ' + m.entra);
const somaF = l => l.recebimento + l.processamento + l.expedicao + l.aClassificar;
const visual = (titulo, sub, corpo, classe) => `<section class="bv ${classe || ''}"><header><h3>${titulo}</h3>${sub ? `<small>${sub}</small>` : ''}</header><div class="bvc">${corpo}</div></section>`;
function delta(agoraV, antes, rotulo) {
  if (antes === null || antes === undefined) return '';
  const d = agoraV - antes; if (!d) return `<span class="bd">= igual ${rotulo}</span>`;
  return `<span class="bd ${d < 0 ? 'bom' : 'ruim'}">${d > 0 ? '▲ subiu ' : '▼ caiu '}${n0(Math.abs(d))} ${rotulo}</span>`;
}
const legenda = '<p class="bleg"><span><i class="f-recebimento"></i>recebimento</span><span><i class="f-processamento"></i>processamento</span><span><i class="f-expedicao"></i>expedição</span><span><i class="f-aClassificar"></i>ainda conferindo</span></p>';
// barra horizontal dividida pelas filas
const barraFilas = (l, mx) => `<span class="bstack" style="width:${Math.max(2, 100 * somaF(l) / (mx || 1)).toFixed(1)}%">${['recebimento', 'processamento', 'expedicao', 'aClassificar'].map(k => (l[k] ? `<i class="f-${k}" style="flex:${l[k]}" data-tip="${k === 'aClassificar' ? 'ainda conferindo' : FILAS.find(f => f.k === k).nome}: ${n0(l[k])}"></i>` : '')).join('')}</span>`;

function fluxoVisual(atual, ant) {
  const passo = (nome) => `<div class="bseta"><span>${nome}</span><b>→</b></div>`;
  const caixa = f => `<article class="bfila c-${f.k}"><h4>${f.nome}</h4><b>${n0(atual[f.k])}</b><p>${f.curto}</p>${ant ? delta(atual[f.k], ant[f.k], 'desde a virada') : ''}<small>${n0(atual.herdado[f.k])} já estavam antes da virada</small></article>`;
  return `<div class="bfluxo"><div class="bponta"><b>🚚</b><span>veículo faz check-in</span></div>${passo('')}${caixa(FILAS[0])}${passo('bipe de descarga')}${caixa(FILAS[1])}${passo('entra em saca')}${caixa(FILAS[2])}${passo('bipe de carga')}<div class="bponta"><b>✓</b><span>saiu do CGE</span></div></div>`;
}

// turno em andamento: o que ele recebeu pendente na última virada e quanto já resolveu
function turnoAgora() {
  const n = R.linhas.length; if (n < 2) return '';
  const v = R.linhas[n - 2], p = v.passagem; if (!p) return '';
  const tinha = p.recebimento.tinha + p.processamento.tinha + p.expedicao.tinha, feito = p.recebimento.resolvido + p.processamento.resolvido + p.expedicao.resolvido;
  const linhas = FILAS.map(f => { const x = p[f.k]; return `<div class="bprog"><span>${f.nome}</span><i><b class="f-${f.k}" style="width:${x.tinha ? 100 * x.resolvido / x.tinha : 0}%"></b></i><em><b>${pctTxt(x.resolvido, x.tinha)}</b> resolvido · ${n0(x.resolvido)} de ${n0(x.tinha)} · <strong>faltam ${n0(x.ficou)}</strong></em></div>`; }).join('');
  return visual(`Turno em andamento: ${esc(v.marco.entra)} (desde ${horaDe(v.marco.t)})`, `quanto o ${esc(v.marco.entra)} já resolveu do que o ${esc(v.marco.sai)} deixou pendente`,
    `<div class="bturno"><div class="bgrande"><b>${pctTxt(feito, tinha)}</b><span>do backlog herdado já resolvido</span><small>${n0(feito)} de ${n0(tinha)} pacotes · faltam ${n0(tinha - feito)}</small></div><div class="bprogs">${linhas}</div></div>`, 'larga');
}

function hojeVisual() {
  const H = R.hoje; if (!H || !H.horas.length) return '';
  const mx = Math.max(1, ...H.horas.map(somaF)), mf = Math.max(1, ...H.fluxo.map(x => Math.max(x.recebidos, x.expedidos)));
  const ini = H.horas[0], fim = H.horas[H.horas.length - 1];
  const rot = (x, i) => (i === H.horas.length - 1 ? 'agora' : horaDe(x.t).slice(0, 2) + 'h');
  const colunas = `<div class="bcols" style="grid-template-columns:repeat(${H.horas.length},minmax(0,1fr))">${H.horas.map((x, i) => `<div class="bcol" data-tip="${B.rotulo(x.t)} · total ${n0(x.total)} · recebimento ${n0(x.recebimento)} · processamento ${n0(x.processamento)} · expedição ${n0(x.expedicao)}${x.aClassificar ? ' · conferindo ' + n0(x.aClassificar) : ''}"><strong>${i === 0 || i === H.horas.length - 1 || x.total === mx || H.horas.length <= 12 ? curtoN(x.total) : ''}</strong><span class="bpil">${['aClassificar', 'expedicao', 'processamento', 'recebimento'].map(k => (x[k] ? `<i class="f-${k}" style="height:${100 * x[k] / mx}%"></i>` : '')).join('')}</span><small>${rot(x, i)}</small></div>`).join('')}</div>`;
  const entra = `<div class="bcols baixo" style="grid-template-columns:repeat(${H.fluxo.length},minmax(0,1fr))">${H.fluxo.map(x => `<div class="bcol duplo" data-tip="das ${horaDe(x.t)} em diante (1 h) · entraram ${n0(x.recebidos)} · saíram ${n0(x.expedidos)}"><span class="bpar"><i class="ent" style="height:${100 * x.recebidos / mf}%"></i><i class="sai" style="height:${100 * x.expedidos / mf}%"></i></span><small>${horaDe(x.t).slice(0, 2)}h</small></div>`).join('')}</div><p class="bleg"><span><i class="ent"></i>entrou (bipe de descarga)</span><span><i class="sai"></i>saiu (bipe de carga)</span></p>`;
  const saldo = H.recebidos - H.expedidos;
  const k = (r, v, s, c) => `<div class="bk ${c || ''}"><span>${r}</span><b>${v}</b><em>${s}</em></div>`;
  return `<h2 class="bsec">Hoje, ${B.rotulo(H.de).slice(0, 5)} — dia em andamento <small>das 00:00 até ${horaDe(H.ate)} · os números ainda vão mudar</small></h2>
    <div class="bkpis">${k('Entrou hoje', n0(H.recebidos), 'pacotes com bipe de descarga')}${k('Saiu hoje', n0(H.expedidos), 'pacotes com bipe de carga')}${k('Entrou − saiu', (saldo > 0 ? '+' : '') + n0(saldo), saldo > 0 ? 'entrou mais do que saiu' : saldo < 0 ? 'saiu mais do que entrou' : 'empatado', saldo > 0 ? 'ruim' : 'bom')}${k('Backlog à 00:00', n0(ini.total), 'como o dia começou')}${k('Backlog agora', n0(fim.total), delta(fim.total, ini.total, 'desde 00:00'), 'destaque')}</div>
    <div class="bgrid g2">${visual('Backlog hora a hora', 'quanto havia pendente em cada hora de hoje', colunas + legenda)}${visual('O que entrou e o que saiu em cada hora', 'quando a entrada passa a saída, o backlog cresce', entra)}</div>`;
}
const curtoN = v => (v >= 1000 ? (v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: v >= 100000 ? 0 : 1 }) + ' mil' : n0(v));

function viradas() {
  const mx = Math.max(1, ...R.linhas.map(somaF));
  return visual('De um turno para o outro', 'o que cada turno deixou pendente para o seguinte · clique numa linha para ver o detalhe abaixo',
    `<div class="bviradas">${R.linhas.map((l, i) => `<button type="button" data-corte="${i}" class="${i === R.sel ? 'on' : ''}"><span>${l.marco.agora ? '<b>Agora</b> ' + esc(l.marco.rotulo) : '<b>' + esc(l.marco.sai) + ' → ' + esc(l.marco.entra) + '</b> ' + esc(l.marco.rotulo)}</span><span class="btrilho">${barraFilas(l, mx)}</span><strong>${n0(somaF(l))}</strong><small>${l.marco.agora ? 'em andamento' : n0(l.herdado.recebimento + l.herdado.processamento + l.herdado.expedicao + l.herdado.aClassificar) + ' já vinham de antes'}</small></button>`).join('')}</div>${legenda}
    <div class="btab"><table><thead><tr><th>Momento</th><th>Recebimento</th><th>Processamento</th><th>Expedição</th><th>Conferindo</th><th>Total</th></tr></thead><tbody>${R.linhas.map((l, i) => `<tr data-corte="${i}" class="${i === R.sel ? 'sel' : ''}"><td>${esc(nomeMarco(l.marco))}</td><td>${n0(l.recebimento)}</td><td>${n0(l.processamento)}</td><td>${n0(l.expedicao)}</td><td>${n0(l.aClassificar)}</td><td><b>${n0(l.total)}</b></td></tr>`).join('')}</tbody></table></div>`, 'larga');
}

function detalhe() {
  const f = R.linhas[R.sel], quando = f.marco.agora ? 'agora' : 'na virada ' + f.marco.rotulo;
  const idades = ['até 8 h', '8 a 16 h', '16 a 24 h', 'mais de 24 h'], mi = Math.max(1, ...f.idade);
  const idade = visual('Há quanto tempo está parado', 'processamento + expedição ' + quando + ', contando desde o recebimento', `<div class="bidade">${f.idade.map((v, i) => `<div><span>${idades[i]}</span><i><b class="a${i}" style="width:${100 * v / mi}%"></b></i><strong>${n0(v)}</strong></div>`).join('')}</div><p class="bnota">Quanto mais embaixo, mais antigo: comece por eles.</p>`);
  const rotas = f.rotas.slice(0, verRotas ? 60 : 12), mr = Math.max(1, ...f.rotas.map(g => g.total));
  const porRota = visual('Onde está o backlog: por rota', 'próxima parada ' + quando + ' · do maior para o menor', rotas.length ? `<div class="brotas">${rotas.map(g => `<div><span>${esc(g.chave)}</span><span class="btrilho">${barraFilas(g, mr)}</span><strong>${n0(g.total)}</strong></div>`).join('')}</div>${legenda}${f.rotas.length > 12 ? `<button type="button" class="bmais" id="blRotas">${verRotas ? 'mostrar menos' : 'mostrar as ' + f.rotas.length + ' rotas'}</button>` : ''}` : '<p class="bnota">Nada pendente.</p>');
  const veics = visual('Veículos com carga ainda sem descarga', quando + ' · de onde vem a fila de recebimento', f.viagens.length ? `<div class="btab alto"><table><thead><tr><th>Viagem</th><th>Origem</th><th>Check-in</th><th>Falta descarregar</th><th>Quanto já foi descarregado</th><th>Sem bipe até agora</th></tr></thead><tbody>${f.viagens.map(v => { const feito = v.total - v.pendente; return `<tr><td><b>${esc(v.linha || v.id)}</b><small>${esc(v.id)}</small></td><td>${esc(v.origem)}</td><td>${B.rotulo(v.chegouEm)}</td><td><b>${n0(v.pendente)}</b> de ${n0(v.total)}</td><td><span class="bmini"><i style="width:${v.total ? 100 * feito / v.total : 0}%"></i></span> ${pctTxt(feito, v.total)}</td><td>${n0(v.nuncaBipado)}</td></tr>`; }).join('')}</tbody></table></div><p class="bnota">“Sem bipe até agora” pode ser carga ainda não descarregada ou pacote que entrou sem bipe: o JMS não diferencia os dois.</p>` : '<p class="bnota">Nenhum veículo com carga pendente de descarga.</p>', 'larga');
  let passou = '';
  if (f.passagem && !(R.sel === R.linhas.length - 2)) {
    const prox = R.linhas[R.sel + 1].marco;
    passou = visual(`O que o turno ${esc(f.marco.entra)} fez com esse backlog`, 'até ' + prox.rotulo, `<div class="bprogs">${FILAS.map(q => { const x = f.passagem[q.k]; return `<div class="bprog"><span>${q.nome}</span><i><b class="f-${q.k}" style="width:${x.tinha ? 100 * x.resolvido / x.tinha : 0}%"></b></i><em><b>${pctTxt(x.resolvido, x.tinha)}</b> resolvido · ${n0(x.resolvido)} de ${n0(x.tinha)} · <strong>continuaram ${n0(x.ficou)}</strong></em></div>`; }).join('')}</div>`, 'larga');
  }
  return `<h2 class="bsec">Detalhe: ${esc(nomeMarco(f.marco))} <small>troque o momento na lista acima</small></h2>${passou}<div class="bgrid g2">${porRota}${idade}</div>${veics}`;
}

function dicionario() {
  return visual('O que cada coisa significa', '', `<div class="bdic">${FILAS.map(f => `<article class="c-${f.k}"><h4>${f.nome}</h4><dl><dt>O que é</dt><dd>${f.oque}</dd><dt>O que fazer</dt><dd>${f.fazer}</dd><dt>Quando some</dt><dd>${f.some}</dd></dl></article>`).join('')}</div>
    <dl class="bglos"><dt>Backlog total</dt><dd>Soma das três filas, mais o que ainda está sendo conferido.</dd><dt>Ainda conferindo</dt><dd>O sistema ainda está perguntando ao JMS se o pacote já entrou em saca. Depois vai para processamento ou expedição.</dd><dt>Virada</dt><dd>O horário em que um turno entrega para o outro. O número da virada é a “foto” do que estava pendente naquele instante.</dd><dt>Já vinha de antes</dt><dd>Pendente que já estava parado na virada anterior: nenhum dos turnos resolveu.</dd><dt>Resolveu</dt><dd>Recebimento: foi bipado na descarga ou carregado. Processamento: entrou em saca ou foi carregado. Expedição: foi carregado.</dd></dl>
    <p class="bnota"><b>Limites:</b> recebimento considera veículos com destino no CGE que chegaram há no máximo ${B.CHEGADA_H} h. Processamento e expedição consideram o que foi recebido nas ${B.JANELA_H} h antes do momento. Pacote que saiu sem bipe de carga continua contando até sair dessa janela. O que está parado há mais tempo aparece em Saída de veículos › Piso e estimativas.</p>`, 'larga');
}

let verRotas = false, status2 = { piso: null, bkl: null };
// "ao vivo": há quanto tempo os bipes foram lidos
function seloVivo() {
  if (!R) return { cl: 'cinza', txt: 'aguardando a primeira leitura' };
  const min = Math.max(0, Math.round((agora() - R.quando) / 60000));
  const idade = min < 1 ? 'agora há pouco' : min < 60 ? 'há ' + min + ' min' : 'há ' + Math.floor(min / 60) + 'h' + String(min % 60).padStart(2, '0');
  return { cl: min <= 20 ? 'vivo' : min <= 45 ? 'atraso' : 'velho', txt: (min <= 20 ? 'Ao vivo' : min <= 45 ? 'Atrasado' : 'PARADO') + ' · bipes lidos ' + idade + ' (às ' + horaDe(R.quando) + ')' };
}
function andamento() {
  const p = status2.piso, b = status2.bkl, L = [];
  if (p && p.ocupado) L.push('lendo o JMS: ' + (p.msg || '') + ' ' + Math.round((p.prog || 0) * 100) + '%');
  if (b && b.rodando) L.push((b.msg || 'conferindo') + ' ' + Math.round((b.prog || 0) * 100) + '%');
  if (p && p.erro) L.push(p.erro);
  if (b && b.erro) L.push(b.erro);
  if (p && Date.now() - p.vivo > 180000) L.push('o motor em segundo plano não responde há ' + Math.round((Date.now() - p.vivo) / 60000) + ' min');
  return L.join(' · ');
}
function pintarTopo() {
  const s = seloVivo(), el = $('blVivo'); if (el) { el.className = 'bvivo ' + s.cl; el.textContent = s.txt; }
  const a = $('blAndamento'); if (a) a.textContent = modoMotor ? andamento() || 'atualiza sozinho em segundo plano, mesmo com esta tela fechada' : '';
}

function desenhar() {
  if (!R) { $('blCorpo').innerHTML = `<div class="bespera"><b>Preparando o primeiro número…</b><p>${modoMotor ? 'O motor em segundo plano está lendo o JMS. A primeira leitura pode levar vários minutos; depois a tela abre na hora.' : 'Lendo o JMS.'}</p></div>${dicionario()}`; pintarTopo(); return; }
  $('blExcel').disabled = false;
  if (R.sel === undefined || R.sel === null || !R.linhas[R.sel]) R.sel = R.linhas.length - 1;
  const atual = R.linhas[R.linhas.length - 1], ant = R.linhas.length > 1 ? R.linhas[R.linhas.length - 2] : null;
  const avisos = [];
  if (!R.completo) avisos.push('A conferência desta leitura ainda está em andamento: processamento e expedição vão se ajustar.');
  if (atual.aClassificar) avisos.push(`${n0(atual.aClassificar)} pacote(s) ainda sendo conferidos.`);
  if (R.nFalhas) avisos.push(`<b>${n0(R.nFalhas)} leitura(s) do JMS falharam: os números podem estar incompletos.</b>`);
  if (R.janelaDias && R.janelaDias < 3) avisos.push('<b>A janela do piso está em ' + R.janelaDias + ' dias.</b> Para o Backlog ficar completo, deixe 3 dias ou mais em Saída de veículos › Piso.');
  const total = `<section class="btotal"><div><span>BACKLOG TOTAL AGORA</span><b>${n0(atual.total)}</b>${ant ? delta(atual.total, somaF(ant), 'desde a virada das ' + horaDe(ant.marco.t)) : ''}</div><p>pacotes que estão no CGE (ou em veículo que já chegou) e <strong>ainda não saíram</strong>, divididos nas três etapas abaixo</p></section>`;
  const falhas = R.nFalhas ? `<details class="bfalhas"><summary>Ver as leituras que falharam</summary><ul>${R.falhas.slice(0, 15).map(x => `<li>${esc(x)}</li>`).join('')}</ul></details>` : '';
  const rol = document.querySelector('.content'), topo = rol ? rol.scrollTop : 0;
  $('blCorpo').innerHTML = (avisos.length ? `<div class="baviso">${avisos.join(' ')}</div>` : '') + total + fluxoVisual(atual, ant) + turnoAgora() + hojeVisual() + `<h2 class="bsec">Turnos <small>comparação entre as viradas</small></h2>` + viradas() + detalhe() + dicionario() + falhas;
  if (rol) rol.scrollTop = topo;
  pintarTopo();
}

async function exportar() {
  if (!R) return;
  const wb = new ExcelJS.Workbook();
  const aba = (nome, cab, linhas) => { const s = wb.addWorksheet(nome, { views: [{ state: 'frozen', ySplit: 1 }] }); s.addRow(cab).font = { bold: true }; linhas.forEach(l => s.addRow(l)); s.columns.forEach((c, i) => { c.width = i ? 18 : 36; }); };
  aba('Viradas', ['Virada', 'Turno que entra', 'Recebimento', 'Processamento', 'Expedição', 'A classificar', 'Total', 'Receb. herdado', 'Proc. herdado', 'Exped. herdado'],
    R.linhas.map(l => [nomeMarco(l.marco), l.marco.entra || '', l.recebimento, l.processamento, l.expedicao, l.aClassificar, l.total, l.herdado.recebimento, l.herdado.processamento, l.herdado.expedicao]));
  aba('Passagem de turno', ['Virada', 'Fila', 'Tinha', 'Resolvido', 'Continuou pendente'],
    R.linhas.filter(l => l.passagem).flatMap(l => ['recebimento', 'processamento', 'expedicao'].map(k => [nomeMarco(l.marco), k, l.passagem[k].tinha, l.passagem[k].resolvido, l.passagem[k].ficou])));
  aba('Por rota', ['Virada', 'Rota', 'Recebimento', 'Processamento', 'Expedição', 'A classificar', 'Total'],
    R.linhas.flatMap(l => l.rotas.map(g => [nomeMarco(l.marco), g.chave, g.recebimento, g.processamento, g.expedicao, g.aClassificar, g.total])));
  aba('Veículos', ['Virada', 'Viagem', 'Linha', 'Origem', 'Chegou', 'Carregado na origem', 'Pendente', 'Sem bipe até agora'],
    R.linhas.flatMap(l => l.viagens.map(v => [nomeMarco(l.marco), v.id, v.linha, v.origem, B.rotulo(v.chegouEm), v.total, v.pendente, v.nuncaBipado])));
  const url = URL.createObjectURL(new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const a = document.createElement('a'); a.href = url; a.download = 'Backlog_turnos_' + jmsData(R.quando) + (R.completo ? '' : '_PARCIAL') + '.xlsx'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/* ---------- ABERTURA: com o motor em segundo plano a tela só mostra o que ele calcula; sem motor, calcula aqui e repete sozinha ---------- */
let modoMotor = false;
const guardarCfg = async () => { const turnos = turnosDaTela(); if (turnos.length < 2) { alert('Informe o início de pelo menos dois turnos.'); return false; } try { await chrome.storage.local.set({ backlogCfg: { turnos, n: $('blN').value, sc: $('blSc').value } }); } catch (_) {} return true; };
const comando = (nome, arg) => chrome.runtime.sendMessage({ para: 'sw', tipo: 'piso:comando', comando: nome, arg });
function receber(f) { if (!f || !f.linhas || !f.hoje) return; const sel = R && R.sel !== null && R.linhas && R.sel !== R.linhas.length - 1 ? R.sel : null; R = Object.assign(f, { sel }); desenhar(); }

$('blGerar').onclick = async () => { if (!(await guardarCfg())) return; if (modoMotor) { try { await comando('atualizar'); } catch (e) { status('Não consegui falar com o motor: ' + e.message, true); } return; } gerar(); };
$('blCancelar').onclick = () => { if (ctrl) ctrl.abort(); };
$('blExcel').onclick = () => exportar().catch(e => alert('Não foi possível gerar a planilha\n' + e.message));
['blT1', 'blT2', 'blT3', 'blN'].forEach(id => { $(id).addEventListener('change', async () => { if (await guardarCfg()) { if (modoMotor) comando('atualizar').catch(() => {}); } }); });
$('blCorpo').addEventListener('click', e => {
  if (e.target.id === 'blRotas') { verRotas = !verRotas; desenhar(); return; }
  const c = e.target.closest('[data-corte]'); if (c && R) { R.sel = Number(c.dataset.corte); desenhar(); }
});
(function balao() {
  const tip = document.createElement('div'); tip.className = 'btip'; tip.hidden = true; document.body.appendChild(tip);
  $('blCorpo').addEventListener('mousemove', e => { const el = e.target.closest('[data-tip]'); if (!el) { tip.hidden = true; return; } tip.textContent = el.getAttribute('data-tip'); tip.hidden = false; tip.style.left = Math.min(e.clientX + 12, window.innerWidth - tip.offsetWidth - 8) + 'px'; tip.style.top = Math.max(8, e.clientY - tip.offsetHeight - 10) + 'px'; });
  $('blCorpo').addEventListener('mouseleave', () => { tip.hidden = true; });
})();

(async () => {
  $('blSc').value = C.CFG.CGE_COD; TURNOS_PADRAO.forEach((t, i) => { $('blT' + (i + 1)).value = t.inicio; });
  let foto = null;
  try {
    const v = await chrome.storage.local.get(['backlogCfg', 'backlogFoto', 'pisoStatus', 'backlogStatus']);
    const c = v.backlogCfg; if (c) { (c.turnos || []).forEach((t, i) => { $('blT' + (i + 1)).value = t.inicio; }); if (c.n) $('blN').value = c.n; }
    foto = v.backlogFoto; status2.piso = v.pisoStatus || null; status2.bkl = v.backlogStatus || null;
  } catch (_) {}
  try { if (chrome.runtime && chrome.runtime.sendMessage && chrome.storage.onChanged) { const r = await chrome.runtime.sendMessage({ para: 'sw', tipo: 'piso:estado' }); modoMotor = !!(r && r.motor); } } catch (_) {}
  document.body.classList.toggle('bmotor', modoMotor);
  if (foto && foto.hoje && Date.now() - foto.salvoEm < 24 * 3600000) { R = foto; R.sel = null; }
  desenhar();
  if (modoMotor) {
    $('blSc').disabled = true; $('blSc').title = 'a unidade é a mesma da Saída de veículos'; $('blCancelar').hidden = true;
    status('Atualização automática ligada.');
    chrome.storage.onChanged.addListener((c, area) => {
      if (area !== 'local') return;
      if (c.pisoStatus) status2.piso = c.pisoStatus.newValue;
      if (c.backlogStatus) status2.bkl = c.backlogStatus.newValue;
      if (c.backlogFoto) receber(c.backlogFoto.newValue); else pintarTopo();
    });
    if (!R) comando('atualizar').catch(() => {});
  } else {
    // sem motor: lê ao abrir e repete a cada 10 minutos enquanto a tela estiver aberta
    gerar(); setInterval(() => { if (!ctrl) gerar(); }, 10 * 60000);
  }
  setInterval(pintarTopo, 15000); // o "há X minutos" anda sozinho
})();
