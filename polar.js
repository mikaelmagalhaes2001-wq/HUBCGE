'use strict';
/* Módulo "Sorter · Polar": lê os relatórios do Sistema Polar no JMS, mede a demanda do sorter e propõe a programação ideal.
   SOMENTE LEITURA: não grava nada no JMS nem no sorter. Contas em polarcore.js. */
const $ = id => document.getElementById(id);
const C = Core, P = POLAR, M = POLARMAPA;
const URL_BD = 'detail/';
let ctrl = null, token = '', dem = null, rec = null, planSnap = null, planQuando = null, R = null, G = null, D = null, mapa = null;
let aba = 'mapa', verDepois = true, filtroTab = '', realce = 'todas', buscaMapa = '', escolhida = null, visao = 'mapa', zoom = 'inteiro';
let obrigatorias = self.SACAS.COMUNICADO.slice();   // comunicado de sacas vermelhas

const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
const nf = n => Math.round(Number(n || 0)).toLocaleString('pt-BR');
const br = d => d.slice(8, 10) + '/' + d.slice(5, 7);
const p3 = k => String(k).padStart(3, '0');
const status = (m, erro) => { $('status').textContent = m; $('status').style.color = erro ? '#b00020' : ''; };
const progresso = (p, m) => { $('barra').style.width = Math.round(p * 100) + '%'; if (m) status(m); };
const hoje = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
const soma = (d, n) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const diasEntre = (a, b) => { const l = []; for (let d = a; d <= b && l.length < 31; d = soma(d, 1)) l.push(d); return l; };

async function lerToken() { const { token: t } = await chrome.storage.session.get(['token']); token = C.limparToken(t || ''); return token; }
/* nenhuma consulta pode ficar pendurada: depois do limite ela falha, é repetida e, se insistir, vira aviso na tela */
const LIMITE_MS = 45000;
function fetchJms(url, init) {
  let relogio;
  const estouro = new Promise((_, falha) => { relogio = setTimeout(() => falha(new TypeError('o JMS não respondeu em ' + LIMITE_MS / 1000 + ' segundos')), LIMITE_MS); });
  const parar = new Promise((_, falha) => { if (init.signal) init.signal.addEventListener('abort', () => falha(new C.Cancelado('Cancelado')), { once: true }); });
  return Promise.race([buscar(url, init), estouro, parar]).finally(() => clearTimeout(relogio));
}
async function buscar(url, init) {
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
const opcoes = () => ({ signal: ctrl.signal, fetch: fetchJms, log() {}, pausa: 0, esperas: [3, 8, 20] });
const pool = async (lista, n, fn) => { let i = 0; await Promise.all(Array.from({ length: Math.min(n, lista.length) }, async () => { while (i < lista.length) { const k = i++; await fn(lista[k], k); } })); };
const fatal = e => e instanceof C.TokenInvalido || e instanceof C.Cancelado;

/** lê todas as páginas de um relatório do Polar */
async function relatorio(nome, rota, corpo) {
  const api = new C.RelatorioApi(token, URL_BD + nome, rota, opcoes()), out = [];
  for (let p = 1; p <= 200; p++) {
    const d = await api.pagina(Object.assign({ current: p, size: 1000, countryId: '1' }, corpo), p);
    const regs = Array.isArray(d) ? d : d.records || [];
    out.push(...regs);
    if (regs.length < 1000 || (d.total && out.length >= d.total)) return { regs: out, total: d.total || out.length };
  }
  return { regs: out, total: out.length, cortado: true };
}

/* ---------- demanda de processamento: volume por saída, hora a hora ---------- */
async function lerProcessamento(dias, centro) {
  const jobs = []; dias.forEach(d => { for (let h = 0; h < 24; h++) jobs.push([d, h]); });
  const leituras = [], falhas = []; let feito = 0;
  await pool(jobs, 6, async ([d, h]) => {
    const hh = String(h).padStart(2, '0');
    try {
      const r = await relatorio('sdp_latticehole_total', 'GridDropQuantity', { startTime: d + ' ' + hh + ':00:00', endTime: d + ' ' + hh + ':59:59' });
      leituras.push({ dia: d, hora: h, regs: r.regs.filter(x => !x.networkCode || String(x.networkCode) === centro).map(x => ({ gridNo: x.gridNo, pallCount: x.pallCount, plano: x.sortingPlanCode })) });
    } catch (e) { if (fatal(e)) throw e; falhas.push(br(d) + ' ' + hh + 'h: ' + e.message); }
    progresso(0.05 + 0.55 * (++feito / jobs.length), `Volume por saída: ${feito} de ${jobs.length} horas...`);
  });
  // fica o plano de triagem com mais volume (o que está valendo)
  const porPlano = {}; leituras.forEach(l => l.regs.forEach(r => { porPlano[r.plano] = (porPlano[r.plano] || 0) + (Number(r.pallCount) || 0); }));
  const plano = Object.keys(porPlano).sort((a, b) => porPlano[b] - porPlano[a])[0] || '';
  leituras.forEach(l => { l.regs = l.regs.filter(r => r.plano === plano).map(r => ({ gridNo: r.gridNo, pallCount: r.pallCount })); });
  const porDia = {}; leituras.forEach(l => { porDia[l.dia] = (porDia[l.dia] || 0) + l.regs.reduce((s, r) => s + Number(r.pallCount || 0), 0); });
  const comVolume = dias.filter(d => porDia[d] > 0);
  return { leituras: leituras.filter(l => comVolume.includes(l.dia)), porDia, plano, falhas, outrosPlanos: Object.keys(porPlano).filter(k => k !== plano).map(k => k + ' (' + nf(porPlano[k]) + ')') };
}

/* ---------- demanda de recebimento: destino final do que está para chegar hoje ---------- */
async function lerRecebimento(dia, centro) {
  progresso(0.62, 'Listando as viagens que chegam hoje...');
  const jan = { ini: soma(dia, -3) + ' 00:00:00', fim: dia + ' 23:59:59' };
  const prim = await new C.ViagemParaBaseApi(token, centro, opcoes()).lote(jan);
  let sec = []; try { sec = await new C.SecundariaListaApi(token, opcoes()).lote(jan); } catch (e) { if (fatal(e)) throw e; }
  const vistos = new Set();
  const viagens = prim.map(r => [r, false]).concat(sec.map(r => [r, true])).filter(([r]) => String(r.endCode) === centro && String(r.plannedArrivalTime || '').slice(0, 10) === dia && Number(r.shipmentState) !== 5 && r.startCode && !vistos.has(r.shipmentNo) && vistos.add(r.shipmentNo));
  const destinos = {}, falhas = []; let feito = 0, comBipe = 0, pacotes = 0;
  await pool(viagens, 4, async ([r, ehSec]) => {
    try {
      const b = await C.saidaBipesViagem(token, String(r.startCode), r.shipmentNo, ehSec || /^S/.test(r.shipmentNo), Object.assign(opcoes(), { esperas: [3] }));   // a consulta pede o CÓDIGO da base de origem
      // numa viagem com mais de uma parada, só conta o que foi carregado para nós
      const nossos = b.regs.filter(x => !x.nextStation || String(x.nextStation).toUpperCase().includes('CGE'));
      const usar = nossos.length ? nossos : b.regs;
      if (usar.length) comBipe++;
      usar.forEach(x => { const d = String(x.destsite || '').trim(); if (d) { destinos[d] = (destinos[d] || 0) + 1; pacotes++; } });
      if (b.cortado) falhas.push(r.shipmentNo + ': leitura incompleta');
    } catch (e) { if (fatal(e)) throw e; falhas.push(r.shipmentNo + ': ' + e.message); }
    progresso(0.65 + 0.33 * (++feito / Math.max(1, viagens.length)), `O que está para chegar: viagem ${feito} de ${viagens.length}...`);
  });
  return { dia, destinos, viagens: viagens.length, comBipe, pacotes, falhas, quando: Date.now() };
}

/* ---------- leitura automática: lê quando falta ou quando envelhece; o botão só força a releitura ---------- */
const RELER_MS = 15 * 60e3, APOS_FALHA_MS = 5 * 60e3;
let datasNaMao = false, pausado = false, reiniciar = false, falhouEm = 0, espera = null;
const hora = t => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const janela = () => { const ontem = soma(hoje(), -1); return [soma(ontem, -6), ontem]; };
const centroAtual = () => $('poSc').value.trim() || C.CFG.CGE_COD;

function oQueFalta() {
  const ini = $('poIni').value, fim = $('poFim').value, centro = centroAtual(), agora = Date.now();
  if (!ini || !fim || fim < ini) return { proc: false, rec: false, invalido: true };
  const velho = x => agora - x.quando > RELER_MS;
  // dias fechados não mudam: só relê se mudou o pedido, se faltou hora ou se o período inclui hoje
  const proc = !dem || dem.ini !== ini || dem.fim !== fim || dem.centro !== centro || ((fim >= hoje() || dem.falhas.length > 0) && velho(dem));
  const rc = $('poPeso').value !== '0' && (!rec || rec.dia !== hoje() || rec.centro !== centro || velho(rec));
  return { proc, rec: rc };
}
function situacao() {
  if (!dem) return;
  const partes = ['Atualizado às ' + hora(Math.max(dem.quando, (rec && $('poPeso').value !== '0' && rec.quando) || 0))];
  if (pausado) partes.push('leitura automática pausada: clique em "Atualizar agora" para retomar');
  else if ($('poPeso').value !== '0' && rec) partes.push('o que chega hoje é relido às ' + hora(rec.quando + RELER_MS));
  else partes.push('relê sozinho quando virar o dia');
  const falhas = dem.falhas.length + ((rec && $('poPeso').value !== '0' && rec.falhas.length) || 0);
  if (falhas) partes.push(falhas + ' falha(s) de leitura, veja o aviso');
  progresso(1, partes.join(' · ') + '.');
}
function automatico() {
  if (ctrl || pausado || document.hidden || Date.now() - falhouEm < APOS_FALHA_MS) return;
  if (!datasNaMao) { const [a, b] = janela(); $('poIni').value = a; $('poFim').value = b; $('poIni').max = $('poFim').max = hoje(); }
  const f = oQueFalta();
  if (f.proc || f.rec) ler(f);
}
/* o pedido mudou (datas, centro ou divisão): interrompe a leitura em curso e recomeça com o novo */
function pedidoMudou() {
  falhouEm = 0; clearTimeout(espera);
  espera = setTimeout(() => { if (ctrl) { reiniciar = true; ctrl.abort(); } else automatico(); }, 1200);
}

async function ler(f) {
  if (ctrl) return;
  const ini = $('poIni').value, fim = $('poFim').value, centro = centroAtual();
  if (!(await lerToken())) { falhouEm = Date.now() - APOS_FALHA_MS + 60e3; status('Sem sessão do JMS: abra o JMS e navegue em qualquer tela. Tento de novo sozinho em 1 minuto.', true); return; }
  if (ctrl) return;
  ctrl = new AbortController(); $('poGerar').disabled = true; $('poCancelar').disabled = false;
  try {
    if (f.proc) {
      const d = await lerProcessamento(diasEntre(ini, fim), centro);
      if (!d.leituras.length) throw new Error('o JMS não devolveu volume por saída no período escolhido');
      const mesmoPedido = dem && dem.ini === ini && dem.fim === fim && dem.centro === centro;
      d.quando = Date.now(); d.ini = ini; d.fim = fim; d.centro = centro;
      // releitura pior que a anterior não substitui a boa
      if (mesmoPedido && d.falhas.length > dem.falhas.length) dem.quando = d.quando; else dem = d;
      calcular(); await guardar();
    }
    if (f.rec) {
      const r = await lerRecebimento(hoje(), centro); r.centro = centro;
      rec = r; calcular(); await guardar();
    }
    falhouEm = 0; ctrl = null; situacao();
  } catch (e) {
    if (e instanceof C.Cancelado) { if (!reiniciar) { status('Leitura cancelada. A atualização automática está pausada: clique em "Atualizar agora" para retomar.'); } }
    else { falhouEm = Date.now(); status((e instanceof C.TokenInvalido ? 'O JMS recusou a sessão: recarregue a aba do JMS' : 'Não consegui ler: ' + e.message) + '. Tento de novo sozinho às ' + hora(falhouEm + APOS_FALHA_MS) + '.', true); }
  } finally {
    ctrl = null; $('poGerar').disabled = false; $('poCancelar').disabled = true;
    if (reiniciar) { reiniciar = false; automatico(); }
  }
}
const guardar = async () => { try { await chrome.storage.local.set({ polarFoto: { dem, rec } }); } catch (_) {} };
function atualizarAgora() {
  if (ctrl) return;
  if (oQueFalta().invalido) { alert('Período inválido.'); return; }
  pausado = false; falhouEm = 0;
  ler({ proc: true, rec: $('poPeso').value !== '0' });
}

/* ---------- cálculo (instantâneo: muda a opção, recalcula sem consultar de novo) ---------- */
function calcular() {
  mapa = P.mapaAtual($('poFonte').value === 'etiquetas' ? null : planSnap, M.v57, M.redOutlets, M.redRoutes, obrigatorias);
  if (!dem) { desenhar(); return; }
  G = P.grupos(mapa);
  const bruto = P.demandaPorSaida(dem.leituras), proc = P.demandaProcessamento(G, bruto);
  const peso = Number($('poPeso').value) || 0;
  const rc = rec && peso ? P.demandaRecebimento(G, rec.destinos, self.PLANO_DOCAS) : null;
  D = P.demandaFinal(G, proc, rc, peso);
  R = P.programar(mapa, G, D, { modo: $('poModo').value, maxTrocas: Math.max(0, Number($('poTrocas').value) || 0), maxPorGrupo: Math.max(1, Number($('poMax').value) || 4), ladoVermelhas: $('poLado').value });
  R.proc = proc; R.rec = rc; R.peso = rc ? peso : 0; R.pesoPedido = peso;
  // volume que cai em saídas sem destino no mapa (não entram na redistribuição)
  const conhecidas = new Set(Object.keys(mapa.saidas)), fora = {};
  bruto.porSaida.forEach((s, k) => { if (!conhecidas.has(k)) fora[k] = Object.values(s).reduce((a, x) => a + x.total, 0) / Math.max(1, bruto.dias.length); });
  R.semMapa = Object.entries(fora).sort((a, b) => b[1] - a[1]);
  R.dias = bruto.dias;
  $('poExportar').disabled = false; desenhar();
}

/* ---------- mapa do sorter em blocos: cada coluna é um par de saídas (par em cima = fora; ímpar embaixo = dentro) ---------- */
const TRECHOS = [['Saídas 001 a 008', 'ponta direita', 1, 8], ['Saídas 009 a 070', 'Trecho A', 9, 70], ['Saídas 071 a 132', 'Trecho A', 71, 132], ['Saídas 133 a 140', 'ponta esquerda', 133, 140], ['Saídas 141 a 208', 'Trecho B', 141, 208]];
const curto = v => (v >= 1000 ? (v / 1000).toFixed(1).replace('.', ',') + ' mil' : nf(v));
function dadosSaida(k, lado) {
  const s = R && (lado === 'depois' ? R.depois : R.antes).saidas.find(x => x.k === k), m = mapa.saidas[k];
  const antes = R && R.antes.saidas.find(x => x.k === k);
  return { s, nome: s ? s.id : m ? P.nomeGrupo(m) : 'sem destino', cor: s ? s.cor : m ? m.cor : '', era: antes ? antes.id : '' };
}
function pecasMapa(lado, trocadas) {
  const por = new Map((lado === 'depois' ? R.depois : R.antes).saidas.map(s => [s.k, s])), mx = Math.max(1, ...Array.from(por.values()).map(s => s.dia));
  const q = buscaMapa.trim().toUpperCase();
  const bloco1 = n => {
    const k = String(n), s = por.get(k), d = s ? { nome: s.id, cor: s.cor } : dadosSaida(k, lado), muda = trocadas.has(k);
    const casa = (!q || p3(k).includes(q) || d.nome.toUpperCase().includes(q)) && (realce === 'todas' || (realce === 'mudam' ? muda : d.cor === realce));
    return `<button type="button" class="so ${d.cor || 'x'}${muda ? ' muda' : ''}${casa ? '' : ' apaga'}${escolhida === k ? ' sel' : ''}" data-saida="${k}" title="${esc('Saída ' + p3(k) + ' · ' + d.nome + (s ? ' · ' + nf(s.dia) + ' peças/dia' : ''))}"><span><b>${p3(k)}</b>${s ? `<em>${curto(s.dia)}</em>` : ''}</span><strong>${esc(d.nome)}</strong>${s ? `<i><u style="width:${Math.max(3, 100 * s.dia / mx).toFixed(0)}%"></u></i>` : ''}</button>`;
  };
  return bloco1;
}
function mapaBlocos(lado, trocadas) {
  const bloco1 = pecasMapa(lado, trocadas);
  return TRECHOS.map(t => {
    const cols = []; for (let n = t[2]; n <= t[3]; n += 2) cols.push(`<div class="par">${bloco1(n + 1)}${bloco1(n)}</div>`);
    return `<div class="trecho"><h4>${t[0]} <small>${t[1]}</small></h4><div class="pares">${cols.join('')}</div></div>`;
  }).join('');
}
/* o desenho do sorter como ele é: Trecho A em cima, Trecho B embaixo à esquerda, as duas pontas; par por fora, ímpar por dentro */
const ZOOMS = { inteiro: 0, ler: 30, grande: 42 };
function mapaFisico(lado, trocadas) {
  const peca = pecasMapa(lado, trocadas);
  const seq = (ini, passo, n) => Array.from({ length: n }, (_, i) => ini + passo * i);
  const fila = ks => `<div class="fila">${ks.map(peca).join('')}</div>`;
  const ponta = (pares, rot) => `<div class="ponta"><h5>${rot}</h5>${pares.map(p => `<div>${p.map(peca).join('')}</div>`).join('')}</div>`;
  const esquerda = ponta([0, 1, 2, 3].map(j => [134 + 2 * j, 133 + 2 * j]), 'Ponta esquerda');
  const direita = ponta([3, 2, 1, 0].map(j => [1 + 2 * j, 2 + 2 * j]), 'Ponta direita');
  return `<div class="fisrol"><div class="fis">${esquerda}<div class="meio">
    <p class="fora">LADO DE FORA · saídas pares</p>${fila(seq(132, -2, 62))}<div class="esteira"><span>Trecho A · 009 a 132</span></div>${fila(seq(131, -2, 62))}<p>lado de dentro · saídas ímpares</p>
    <div class="vao"></div>
    <p>lado de dentro · saídas ímpares</p>${fila(seq(141, 2, 34))}<div class="esteira b"><span>Trecho B · 141 a 208</span></div>${fila(seq(142, 2, 34))}<p class="fora">LADO DE FORA · saídas pares</p>
  </div>${direita}</div></div>`;
}
/** tamanho de cada saída. "Sorter inteiro": a largura e a altura que fazem o mapa todo caber na janela, sem rolagem */
function ajustarMapa() {
  const rol = document.querySelector('.fisrol'); if (!rol) return;
  const fis = rol.firstElementChild, inteiro = zoom === 'inteiro';
  fis.classList.toggle('inteiro', inteiro);
  let w = ZOOMS[zoom];
  if (inteiro) {
    const pontas = Array.from(fis.querySelectorAll('.ponta'), p => p.offsetWidth).reduce((a, b) => a + b, 0);
    w = Math.max(12, Math.floor((rol.clientWidth - pontas - 2 * 8 - 14) / 62 - 1));
  }
  fis.style.setProperty('--w', w + 'px'); fis.classList.toggle('mini', w < 15); fis.classList.toggle('fino', w < 22);
  // altura: reparte entre as 4 filas o que sobra (ou falta) até o fim da janela
  fis.style.removeProperty('--h');
  const fila = fis.querySelector('.fila .so'); if (!fila || !document.querySelector('.mapatela')) return;
  for (let volta = 0; volta < 2; volta++) {
    const caixa = rol.getBoundingClientRect(), escala = caixa.height / (rol.offsetHeight || 1) || 1;
    const topo = caixa.top + document.querySelector('.content').scrollTop + (window.scrollY || 0);
    const sobra = (window.innerHeight - 6 - (topo + caixa.height)) / escala;
    fis.style.setProperty('--h', Math.max(58, Math.min(190, Math.floor(fila.offsetHeight + sobra / 4))) + 'px');
  }
}
function mostrarNoMapa(el) {
  const rol = document.querySelector('.fisrol'); if (!rol || !el) return;
  const a = rol.getBoundingClientRect(), b = el.getBoundingClientRect();
  if (b.left < a.left + 8 || b.right > a.right - 8) rol.scrollLeft += (b.left - a.left - a.width / 2 + b.width / 2) / (a.width / rol.offsetWidth || 1);
}
function detalheSaida(lado) {
  if (!escolhida) return '<div class="sdet vazio">Clique numa saída para ver os detalhes.</div>';
  
  const d = dadosSaida(escolhida, lado), g = G.get(d.nome);
  return `<div class="sdet ${d.cor}"><b>Saída ${p3(escolhida)}</b><span>lado de ${P.lado(escolhida)}</span><strong>${esc(d.nome)}</strong>${d.cor ? `<span>saca ${d.cor === 'R' ? 'VERMELHA' : 'VERDE'}</span>` : ''}${d.s ? `<span><b>${nf(d.s.dia)}</b> peças/dia</span><span>pico <b>${nf(d.s.pico)}</b> por hora</span>` : ''}${lado === 'depois' && d.era && d.era !== d.nome ? `<span class="era">hoje atende: <b>${esc(d.era)}</b></span>` : ''}${g && g.codigos.size ? `<span class="pmu">${esc(Array.from(g.codigos).slice(0, 8).join(' '))}</span>` : ''}</div>`;
}
function painelMapa(trocadas) {
  const lado = verDepois ? 'depois' : 'antes';
  const chips = [['todas', 'Todas'], ['mudam', 'Só o que muda'], ['R', 'Só vermelhas'], ['G', 'Só verdes']];
  return `<div class="mferr"><span class="seg"><button type="button" data-ver="antes" class="${verDepois ? '' : 'on'}">Como está hoje</button><button type="button" data-ver="depois" class="${verDepois ? 'on' : ''}">Proposta</button></span><span class="seg">${chips.map(c => `<button type="button" data-realce="${c[0]}" class="${realce === c[0] ? 'on' : ''}">${c[1]}</button>`).join('')}</span><span class="seg">${[['mapa', 'Mapa do sorter'], ['blocos', 'Em blocos']].map(c => `<button type="button" data-visao="${c[0]}" class="${visao === c[0] ? 'on' : ''}">${c[1]}</button>`).join('')}</span>${visao === 'mapa' ? `<span class="seg">${[['inteiro', 'Sorter inteiro'], ['ler', 'Ler nomes'], ['grande', 'Ampliar']].map(c => `<button type="button" data-zoom="${c[0]}" class="${zoom === c[0] ? 'on' : ''}">${c[1]}</button>`).join('')}</span><span class="seg" ${zoom === 'inteiro' ? 'hidden' : ''}><button type="button" data-ir="0" title="Ir para a ponta esquerda">◀ Esquerda</button><button type="button" data-ir="0.5">Meio</button><button type="button" data-ir="1" title="Ir para a ponta direita">Direita ▶</button></span>` : ''}<input id="poBuscaMapa" type="search" placeholder="Achar destino ou saída" value="${esc(buscaMapa)}" aria-label="Achar destino ou saída no mapa"></div>
  <div class="mleg"><span><i class="R"></i>saca vermelha (obrigatória)</span><span><i class="G"></i>saca verde</span><span><i class="m"></i>muda na proposta</span><span><i class="x"></i>sem destino no mapa</span><span>barra branca = volume${visao === 'mapa' ? (zoom === 'inteiro' ? '' : ' · arraste o mapa para o lado') : ' · em cada coluna: em cima = fora (par), embaixo = dentro (ímpar)'}</span></div>
  ${detalheSaida(lado)}${visao === 'mapa' ? mapaFisico(lado, trocadas) : `<div class="mapab">${mapaBlocos(lado, trocadas)}</div>`}`;
}
function painelObrigatorias() {
  const sem = P.obrigatoriasSemSaida(mapa, obrigatorias, 'MG CGE');
  const chegando = new Map(); if (R.rec && rec) Object.entries(rec.destinos).forEach(([b, n]) => { const k = P.canon(b); chegando.set(k, (chegando.get(k) || 0) + n); });
  const L = sem.map(o => [o, chegando.get(P.canon(o)) || 0]).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  if (!L.length) return '';
  return bloco(`Destinos de saca vermelha sem saída no mapa (${L.length} de ${obrigatorias.length})`, 'obrigatórios pelo comunicado, mas nenhuma saída deste mapa atende', `<div class="chips">${L.map(x => `<span class="${x[1] ? 'vem' : ''}">${esc(x[0])}${x[1] ? ` <b>${nf(x[1])} a chegar</b>` : ''}</span>`).join('')}</div>`);
}

/* ---------- páginas ---------- */
const bloco = (t, s, corpo) => `<section class="pb"><header><h3>${t}</h3>${s ? `<small>${s}</small>` : ''}</header>${corpo}</section>`;
const tabela = (cab, linhas, alto) => `<div class="ptb ${alto ? 'alto' : ''}"><table><thead><tr>${cab.map(c => `<th>${c}</th>`).join('')}</tr></thead><tbody>${linhas.join('') || `<tr><td colspan="${cab.length}">Nada para mostrar.</td></tr>`}</tbody></table></div>`;
const bola = c => `<i class="saco ${c}" title="saca ${c === 'R' ? 'vermelha' : 'verde'}"></i>`;
function comparativo(rot, a, d, melhorMenor, fmt, ajuda) {
  const f = fmt || nf, igual = Math.abs(d - a) < 1e-9, bom = melhorMenor ? d < a : d > a;
  return `<div class="pk ${igual ? '' : bom ? 'bom' : 'ruim'}" title="${esc(ajuda || '')}"><span>${rot}</span><b><s>${f(a)}</s> → ${f(d)}</b><em>${igual ? 'sem mudança' : bom ? 'melhora' : 'piora'}</em></div>`;
}
function paginaProg() {
  const a = R.antes, d = R.depois, trocadas = new Set(R.trocas.map(t => t.saida));
  const pct = v => Math.round(v * 100) + '%';
  const kpis = `<div class="pks">${comparativo('Saída mais carregada (peças/dia)', a.maior, d.maior, true)}${comparativo('Maior hora de pico numa saída', a.maiorPico, d.maiorPico, true)}${comparativo('Blocos de saca vermelha', a.blocosVermelhos, d.blocosVermelhos, true, nf, 'quantas sequências separadas de vermelhas existem nos dois lados')}${comparativo('Equilíbrio entre as 4 áreas', a.equilibrio, d.equilibrio, false, pct, 'área menos carregada ÷ área mais carregada')}${comparativo('Saídas pesadas lado a lado', a.vizinhasPesadas, d.vizinhasPesadas, true)}<div class="pk"><span>Saídas que mudam</span><b>${R.trocas.length}</b><em>${R.trocas.filter(t => t.corAntes !== t.corDepois).length} mudam a cor da saca</em></div></div>`;
  const motivo = new Map(R.motivos.map(m => [m.saida, m]));
  const linhas = R.trocas.map((t, i) => { const m = motivo.get(t.saida); return `<tr><td>${i + 1}</td><td><b>${p3(t.saida)}</b></td><td>${t.lado}</td><td class="e">${bola(t.corAntes)}${esc(t.sai)}</td><td class="seta">→</td><td class="e">${bola(t.corDepois)}<b>${esc(t.entra)}</b></td><td>${t.corAntes === t.corDepois ? '<span class="pmu">mantém</span>' : `<b class="${t.corDepois}">trocar para ${t.corDepois === 'R' ? 'VERMELHA' : 'VERDE'}</b>`}</td><td>${nf(t.cargaAntes)} → <b>${nf(t.cargaDepois)}</b></td><td class="e">${m ? `${esc(m.entra)} ganha uma saída: de ${nf(m.antes)} para ${nf(m.depois)} por saída (índice com o pico)` : 'redistribuição para agrupar cores e equilibrar'}</td></tr>`; });
  const areas = P.SETORES.map((n, i) => { const mx = Math.max(1, ...a.porSetor, ...d.porSetor); return `<div class="parea"><span>${n}</span><i><u class="a" style="width:${100 * a.porSetor[i] / mx}%"></u><u class="d" style="width:${100 * d.porSetor[i] / mx}%"></u></i><em>${nf(a.porSetor[i])} → <b>${nf(d.porSetor[i])}</b></em></div>`; }).join('');
  return kpis + 
    bloco(`Programação: o que mudar (${R.trocas.length})`, R.opcoes.modo === 'ideal' ? 'redistribuição completa com cores agrupadas' : `ajuste mínimo, até ${R.opcoes.maxTrocas} trocas, sem mexer na cor das sacas`, tabela(['#', 'Saída', 'Lado', 'Sai', '', 'Entra', 'Saca', 'Peças/dia na saída', 'Por quê'], linhas, true)) +
    bloco('Carga por área do sorter', 'cinza = hoje · escuro = proposta', areas) + painelObrigatorias();
}
function paginaMapa() { return `<div class="mapatela">${painelMapa(new Set(R.trocas.map(t => t.saida)))}</div>`; }
function paginaSaidas() {
  const antes = new Map(R.antes.saidas.map(s => [s.k, s])), q = filtroTab.trim().toUpperCase();
  const L = R.depois.saidas.filter(s => !q || (p3(s.k) + ' ' + s.id + ' ' + antes.get(s.k).id).toUpperCase().includes(q));
  const col = lado => { const x = L.filter(s => s.lado === lado); return bloco(`Lado de ${lado} · ${lado === 'fora' ? 'pares' : 'ímpares'}`, nf(x.length) + ' saídas, na ordem do anel', tabela(['Saída', 'Saca', 'Destino na proposta', 'Códigos / segmentos', 'Peças/dia', 'Pico/h', 'Hoje era'], x.map(s => { const a = antes.get(s.k), g = G.get(s.id); return `<tr class="${a.id !== s.id ? 'mudou' : ''}"><td><b>${p3(s.k)}</b></td><td>${bola(s.cor)}</td><td class="e"><b>${esc(s.id)}</b></td><td class="e pmu">${esc(Array.from(g.codigos).slice(0, 6).join(' '))}${g.codigos.size > 6 ? ' …' : ''}</td><td>${nf(s.dia)}</td><td>${nf(s.pico)}</td><td class="e pmu">${a.id !== s.id ? esc(a.id) : 'igual'}</td></tr>`; }), true)); };
  return col('dentro') + col('fora');
}
function paginaDemanda() {
  const horas = new Array(24).fill(0); D.forEach(x => (x.horas || []).forEach((v, i) => { horas[i] += v; }));
  const mh = Math.max(1, ...horas), md = Math.max(1, ...Object.values(dem.porDia));
  const graf = `<div class="phoras">${horas.map((v, h) => `<div title="${h}h: ${nf(v)} peças (média dos dias)"><em>${v >= 1000 ? (v / 1000).toFixed(1).replace('.', ',') + 'k' : nf(v)}</em><i><u style="height:${100 * v / mh}%"></u></i><small>${String(h).padStart(2, '0')}</small></div>`).join('')}</div>`;
  const dias = `<div class="pdias">${Object.keys(dem.porDia).sort().map(d => `<div><span>${br(d)}</span><i><u style="width:${100 * dem.porDia[d] / md}%"></u></i><b>${nf(dem.porDia[d])}</b></div>`).join('')}</div>`;
  const q = filtroTab.trim().toUpperCase(), L = R.porGrupo.filter(g => !q || g.id.toUpperCase().includes(q));
  let recHtml = '';
  if (R.rec) {
    const sem = Object.entries(R.rec.sem).sort((a, b) => b[1] - a[1]);
    recHtml = bloco('O que está para chegar hoje', `${nf(rec.viagens)} viagens previstas, ${nf(rec.comBipe)} com bipe de carga · ${nf(R.rec.total)} pacotes`, `<div class="pks"><div class="pk"><span>Casou pelo nome da saída</span><b>${nf(R.rec.como.nome)}</b></div><div class="pk"><span>Pelo 2º segmento (plano de docas)</span><b>${nf(R.rec.como.segmento)}</b></div><div class="pk"><span>Pela rota (antecessor)</span><b>${nf(R.rec.como.rota)}</b></div><div class="pk ruim"><span>Sem saída no mapa</span><b>${nf(R.rec.como.sem)}</b><em>${R.rec.total ? Math.round(100 * R.rec.como.sem / R.rec.total) : 0}% · não entra na divisão</em></div></div>` + tabela(['Base de entrega sem saída no mapa', 'Pacotes a chegar'], sem.slice(0, 80).map(([b, n]) => `<tr><td class="e">${esc(b)}</td><td>${nf(n)}</td></tr>`), true));
  }
  return bloco('Triado por hora (média dos dias lidos)', 'a hora de pico é o que aperta a saída', graf) + bloco('Volume triado por dia', 'plano ' + esc(dem.plano), dias) +
    bloco(`Demanda por destino · ${nf(L.length)}`, 'peças/dia usadas no cálculo, saídas hoje e na proposta', tabela(['Destino', 'Saca', 'Peças/dia no cálculo', 'Pico/h', 'Triado (mediana)', 'A chegar hoje', 'Saídas hoje', 'Saídas na proposta', 'Por saída: hoje → proposta'], L.map(g => `<tr class="${g.antes.join() !== g.depois.join() ? 'mudou' : ''}"><td class="e"><b>${esc(g.id)}</b></td><td>${bola(g.cor)}</td><td>${nf(g.dia)}</td><td>${nf(g.pico)}</td><td>${nf(g.processado)}</td><td>${R.rec ? nf(g.aReceber) : '—'}</td><td class="pmu">${g.antes.map(p3).join(' ')}</td><td><b>${g.depois.map(p3).join(' ')}</b></td><td>${nf(g.cargaAntes)} → ${nf(g.cargaDepois)}</td></tr>`), true)) + recHtml;
}
const RELATORIOS = [
  { id: 'saida', nome: 'Volume por saída', desc: 'Total triado em cada saída, por equipamento e plano.', api: 'sdp_latticehole_total', rota: 'GridDropQuantity' },
  { id: 'estacao', nome: 'Volume por estação de alimentação', desc: 'Peças colocadas em cada estação de fornecimento e o pico.', api: 'sdp_desk_sorting_total_day', rota: 'SupplyDeskVolumeSupply' },
  { id: 'equip', nome: 'Triagem por equipamento', desc: 'Total, triagem normal, anormal e volume de pico.', api: 'sdp_equipment_sorting_total', rota: 'CenterEquipmentSortingVolume', extra: c => ({ dateType: '1', dataType: '1', netCode: c }) },
  { id: 'centro', nome: 'Volume de triagem do centro', desc: 'Triagens normais e exceções do SC.', api: 'sdp_center_distribution_sum', rota: 'CenterSortingVolume', extra: c => ({ networkCode: c }) },
  { id: 'efic', nome: 'Relatório de eficiência', desc: 'Horas efetivas, média por hora e pico por equipamento.', api: 'sdp_eq_efficiency_statistics_total', rota: 'efficiencyReport', extra: c => ({ agencyAreaCode: C.CFG.SCAN_SITE, agencyCenterCode: c, dateType: '2', levelType: 1 }) }
];
const paginaRel = () => bloco('Relatórios do Sistema Polar', 'baixam direto do JMS em Excel, para o período escolhido no topo (somente leitura)', `<div class="prels">${RELATORIOS.map(r => `<article><b>${r.nome}</b><p>${r.desc}</p><button type="button" class="primary" data-rel="${r.id}">Baixar Excel</button></article>`).join('')}</div>`);

function desenhar() {
  const el = $('poCorpo'), cx = document.querySelector('.content'), y = cx.scrollTop;
  const rolagens = Array.from(el.querySelectorAll('.ptb'), t => t.scrollTop), ativo = document.activeElement && /^poBusca/.test(document.activeElement.id) ? [document.activeElement.id, document.activeElement.selectionStart] : null;
  const lateral = el.querySelector('.fisrol') ? el.querySelector('.fisrol').scrollLeft : 0;
  const abaIgual = el.dataset.pagina === aba; el.dataset.pagina = aba;
  const abas = [['mapa', 'Mapa do sorter'], ['prog', 'Programação'], ['saidas', 'Saída por saída'], ['demanda', 'Demanda'], ['rel', 'Relatórios Polar']];
  $('poAbas').innerHTML = abas.map(a => `<button type="button" class="${aba === a[0] ? 'on' : ''}" data-aba="${a[0]}">${a[1]}</button>`).join('');
  const fonte = mapa && mapa.fonte === 'sorter' ? `plano real do sorter${planQuando ? ' (foto de ' + new Date(planQuando).toLocaleString('pt-BR') + ')' : ''}, com os códigos de rota` : 'mapa de etiquetas que está no código (versão 57)';
  const avisos = [];
  if (mapa && mapa.fonte !== 'sorter') avisos.push('<b>Usando o mapa de etiquetas do código.</b> Ele pode estar desatualizado. Abra o módulo Sorter uma vez na rede da operação: o Hub guarda a foto do plano real e este módulo passa a usá-la.');
  if (R && R.semMapa.length) avisos.push(`<b>${nf(R.semMapa.reduce((s, x) => s + x[1], 0))} peças/dia caem em ${R.semMapa.length} saídas sem destino no mapa</b> (${R.semMapa.slice(0, 8).map(x => p3(x[0]) + ': ' + nf(x[1])).join(' · ')}${R.semMapa.length > 8 ? ' …' : ''}). Elas ficam como estão.`);
  if (R && R.pesoPedido && !R.peso) avisos.push('<b>O que chega hoje ainda está sendo lido.</b> Por enquanto o cálculo usa só o processamento; a tela se atualiza sozinha.');
  if (R && R.peso && R.rec.total < 10000) avisos.push(`<b>Amostra pequena do que está para chegar: ${nf(R.rec.total)} pacotes.</b> Com pouco bipe de carga a divisão fica instável; prefira "do processamento" ou leia de novo mais tarde.`);
  if (dem && dem.falhas.length) avisos.push(`<b>${dem.falhas.length} hora(s) não foram lidas:</b> ${esc(dem.falhas.slice(0, 3).join(' · '))}`);
  if (rec && rec.falhas.length && R && R.peso) avisos.push(`<b>${rec.falhas.length} viagem(ns) a chegar não foram lidas por completo.</b>`);
  if (dem && dem.outrosPlanos.length) avisos.push('Há volume em outros planos de triagem, que ficou de fora: ' + esc(dem.outrosPlanos.join(', ')));
  let corpo;
  if (aba === 'rel') corpo = paginaRel();
  else if (!R) corpo = '<div class="pvazio">Lendo o JMS: a programação aparece aqui <b>sozinha</b>.<br>Nada é gravado no JMS nem no sorter: o módulo só lê e propõe a programação.</div>';
  else corpo = aba === 'mapa' ? paginaMapa() : aba === 'saidas' ? paginaSaidas() : aba === 'demanda' ? paginaDemanda() : paginaProg();
  const base = R ? `<p class="pbase">Mapa atual: ${fonte} · demanda: ${R.dias.map(br).join(', ')} (mediana)${R.peso ? ` · divisão ${Math.round(R.peso * 100)}% pelo que chega hoje` : ' · divisão pelo processamento'} · lido em ${new Date(dem.quando).toLocaleString('pt-BR')}</p>` : '';
  const busca = R && (aba === 'saidas' || aba === 'demanda') ? `<input id="poBusca" type="search" placeholder="Buscar destino ou saída" value="${esc(filtroTab)}" aria-label="Buscar destino ou saída">` : '';
  document.querySelector('.popag').style.setProperty('--topo', document.querySelector('.potopo').offsetHeight + 'px');
  const noMapa = aba === 'mapa' && !!R;
  document.querySelector('.popag').classList.toggle('so-mapa', noMapa);
  const atencao = noMapa && avisos.length ? `<button type="button" class="mavisos" data-aba="prog" title="Ver os avisos e o resultado da proposta">⚠ ${avisos.length} aviso(s)</button>` : '';
  $('poAbas').innerHTML += atencao + (noMapa ? `<span class="mresumo"><b>${R.trocas.length}</b> saídas mudam · maior hora de pico <b>${nf(R.antes.maiorPico)} → ${nf(R.depois.maiorPico)}</b></span>` : '');
  el.innerHTML = (noMapa ? '' : base) + (aba === 'rel' || noMapa ? '' : avisos.map(a => `<div class="paviso">${a}</div>`).join('')) + busca + corpo;
  ajustarMapa();
  if (abaIgual && el.querySelector('.fisrol')) el.querySelector('.fisrol').scrollLeft = lateral;
  if (abaIgual) el.querySelectorAll('.ptb').forEach((t, i) => { t.scrollTop = rolagens[i] || 0; });
  if (ativo && $(ativo[0])) { $(ativo[0]).focus({ preventScroll: true }); $(ativo[0]).setSelectionRange(ativo[1], ativo[1]); }
  cx.scrollTop = y;
}

/* ---------- planilhas ---------- */
function baixar(buf, nome) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); a.download = nome; a.click(); }
async function baixarRelatorio(id) {
  const def = RELATORIOS.find(r => r.id === id), ini = $('poIni').value, fim = $('poFim').value, centro = $('poSc').value.trim() || C.CFG.CGE_COD;
  if (ctrl) { status('Aguarde a leitura em andamento.'); return; }
  if (!(await lerToken())) { alert('Sem token do JMS.'); return; }
  ctrl = new AbortController(); $('poCancelar').disabled = false;
  try {
    const regs = [], dias = diasEntre(ini, fim);
    for (let i = 0; i < dias.length; i++) {
      progresso(i / dias.length, `${def.nome}: ${br(dias[i])}...`);
      const r = await relatorio(def.api, def.rota, Object.assign({ startTime: dias[i] + ' 00:00:00', endTime: dias[i] + ' 23:59:59' }, def.extra ? def.extra(centro) : {}));
      r.regs.forEach(x => regs.push(Object.assign({ dia: dias[i] }, x)));
    }
    if (!regs.length) { status('O JMS não devolveu linhas para esse período.'); return; }
    const wb = POLARXLSX.relatorio(ExcelJS, def.nome, regs, ini, fim);
    baixar(await wb.xlsx.writeBuffer(), `Polar_${def.id}_${ini}_a_${fim}.xlsx`); progresso(1, `${def.nome}: ${nf(regs.length)} linhas baixadas.`);
  } catch (e) { status(e instanceof C.Cancelado ? 'Cancelado.' : 'Não consegui baixar: ' + e.message, true); }
  finally { ctrl = null; $('poCancelar').disabled = true; if (reiniciar) { reiniciar = false; } setTimeout(automatico, 4000); }
}

window.addEventListener('resize', () => { document.querySelector('.popag').style.setProperty('--topo', document.querySelector('.potopo').offsetHeight + 'px'); ajustarMapa(); });
$('poGerar').onclick = atualizarAgora;
$('poCancelar').onclick = () => { if (ctrl) { pausado = true; ctrl.abort(); } };
['poIni', 'poFim', 'poSc'].forEach(i => { $(i).onchange = () => { const [a, b] = janela(); datasNaMao = $('poIni').value !== a || $('poFim').value !== b; pausado = false; pedidoMudou(); }; });
['poModo', 'poTrocas', 'poMax', 'poLado', 'poPeso', 'poFonte'].forEach(i => { $(i).onchange = () => { $('poTrocas').disabled = $('poModo').value === 'ideal'; $('poLado').disabled = $('poModo').value !== 'ideal'; try { chrome.storage.local.set({ polarCfg: { modo: $('poModo').value, trocas: $('poTrocas').value, max: $('poMax').value, lado: $('poLado').value, peso: $('poPeso').value, fonte: $('poFonte').value } }); } catch (_) {} calcular(); if (i === 'poPeso') { if (!ctrl) situacao(); pedidoMudou(); } }; });
$('poExportar').onclick = async () => {
  if (!R) return;
  try { status('Montando a planilha...'); const wb = POLARXLSX.programacao(ExcelJS, { R, G, dem, rec, fonte: mapa.fonte }); baixar(await wb.xlsx.writeBuffer(), `Programacao_Sorter_${hoje()}_${R.opcoes.modo}.xlsx`); status('Planilha da programação exportada.'); }
  catch (e) { status('Não consegui exportar: ' + e.message, true); }
};
document.addEventListener('click', e => {
  const a = e.target.closest('[data-aba]'); if (a) { aba = a.dataset.aba; filtroTab = ''; desenhar(); document.querySelector('.content').scrollTop = 0; return; }
  const so = e.target.closest('[data-saida]'); if (so) { escolhida = escolhida === so.dataset.saida ? null : so.dataset.saida; desenhar(); return; }
  const vs = e.target.closest('[data-visao]'); if (vs) { visao = vs.dataset.visao; guardarVisao(); desenhar(); return; }
  const zm = e.target.closest('[data-zoom]'); if (zm) { zoom = zm.dataset.zoom; guardarVisao(); desenhar(); return; }
  const ir = e.target.closest('[data-ir]'); if (ir) { const r = document.querySelector('.fisrol'); if (r) r.scrollLeft = (r.scrollWidth - r.clientWidth) * Number(ir.dataset.ir); return; }
  const rl = e.target.closest('[data-realce]'); if (rl) { realce = rl.dataset.realce; desenhar(); return; }
  const v = e.target.closest('[data-ver]'); if (v) { verDepois = v.dataset.ver === 'depois'; desenhar(); return; }
  const r = e.target.closest('[data-rel]'); if (r) baixarRelatorio(r.dataset.rel);
});
document.addEventListener('input', e => { if (e.target.id === 'poBusca') filtroTab = e.target.value; else if (e.target.id === 'poBuscaMapa') buscaMapa = e.target.value; else return; desenhar(); if (e.target.id === 'poBuscaMapa' && buscaMapa.trim().length > 1) mostrarNoMapa(document.querySelector('.fisrol .so:not(.apaga)')); });
const guardarVisao = () => { try { chrome.storage.local.set({ polarVisao: { visao, zoom } }); } catch (_) {} };
/* arrastar o mapa com o mouse (um arrasto não conta como clique numa saída) */
let arrasto = null, arrastou = false;
document.addEventListener('pointerdown', e => { const r = e.target.closest('.fisrol'); arrastou = false; if (r && e.button === 0 && e.pointerType === 'mouse') arrasto = { r, x: e.clientX, s: r.scrollLeft }; });
document.addEventListener('pointermove', e => { if (!arrasto) return; const d = e.clientX - arrasto.x; if (Math.abs(d) > 5) { arrastou = true; arrasto.r.classList.add('puxando'); arrasto.r.scrollLeft = arrasto.s - d; } });
document.addEventListener('pointerup', () => { if (arrasto) arrasto.r.classList.remove('puxando'); arrasto = null; });
document.addEventListener('click', e => { if (arrastou && e.target.closest('.fisrol')) { e.stopPropagation(); e.preventDefault(); } arrastou = false; }, true);
(async () => {
  const [de, ate] = janela();
  $('poIni').value = de; $('poFim').value = ate; $('poIni').max = $('poFim').max = hoje(); $('poSc').value = C.CFG.CGE_COD;
  try {
    const g = await chrome.storage.local.get(['polarCfg', 'polarFoto', 'planHist', 'polarVisao']);
    if (g.polarVisao) { visao = g.polarVisao.visao || visao; zoom = g.polarVisao.zoom in ZOOMS ? g.polarVisao.zoom : zoom; }
    const c = g.polarCfg || {}; if (c.modo) { $('poModo').value = c.modo; $('poTrocas').value = c.trocas; $('poMax').value = c.max; $('poLado').value = c.lado; $('poPeso').value = c.peso; $('poFonte').value = c.fonte || 'auto'; }
    if (g.planHist && g.planHist.snap) { planSnap = g.planHist.snap; planQuando = g.planHist.since || null; }
    if (g.polarFoto && g.polarFoto.dem) { dem = g.polarFoto.dem; rec = g.polarFoto.rec || null; }
  } catch (_) {}
  $('poTrocas').disabled = $('poModo').value === 'ideal'; $('poLado').disabled = $('poModo').value !== 'ideal';
  calcular();
  if (dem) situacao();
  automatico();
  setInterval(automatico, 30e3);
  document.addEventListener('visibilitychange', automatico);
  // o módulo Sorter guardou um plano novo: recalcula na hora
  try { chrome.storage.onChanged.addListener((m, area) => {
    if (area === 'local' && m.planHist && m.planHist.newValue && m.planHist.newValue.snap) { planSnap = m.planHist.newValue.snap; planQuando = m.planHist.newValue.since || null; calcular(); } }); } catch (_) {}
})();
