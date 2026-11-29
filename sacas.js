'use strict';
/* UTILIZAÇÃO DE SACAS: duas abas.
   Mês           = mês corrente calculado sozinho: consolidado, dia a dia em gráficos e visão por turno.
   Visão Mikael  = quadros no modelo do usuário, sempre com o dia anterior como dia alvo (sacasmikael.js).
   Regra do processo e lista autorizada em sacascore.js / sacasprocesso.js. SOMENTE LEITURA no JMS. */
const $ = id => document.getElementById(id);
const C = Core, S = SACAS;
const ATUALIZA_MS = 120000, VELHO_MS = 200000, ONTEM_MS = 1800000;
const estado = {
  aba: 'mes', cfg: { ligado: true, avisos: false }, obrig: S.OBRIGATORIAS.slice(),
  dias: new Map(), falhas: new Map(), motor: null, hoje: null, novas: new Set(), mudou: new Set(), diaProcesso: '', abertos: {}
};
let carregando = null, abortar = null, relogio = null, ultimaLeituraDireta = 0, lendoDireto = false, desenhoPendente = false;

const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
const nf = n => Number(n || 0).toLocaleString('pt-BR');
const br = d => d.slice(8, 10) + '/' + d.slice(5, 7);
const SEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const semana = d => SEM[new Date(d + 'T00:00:00Z').getUTCDay()];
const plural = (n, um, mais) => nf(n) + ' ' + (n === 1 ? um : mais);
const pct2 = v => SACASMIKAEL.pc(v, 2);
const status = (m, erro) => { $('status').textContent = m; $('status').style.color = erro ? '#b00020' : ''; };
const progresso = (p, m) => { $('barra').style.width = Math.round(p * 100) + '%'; if (m) status(m); };
const fmtHoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' });
const fmtHora = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const hoje = () => fmtHoje.format(new Date());
const soma = (d, n) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const ontem = () => soma(hoje(), -1);
const diasEntre = (a, b) => { const l = []; for (let d = a; d <= b && l.length < 70; d = soma(d, 1)) l.push(d); return l; };
const diasDoMes = ate => diasEntre(ate.slice(0, 8) + '01', ate);
/** o mês corrente e o mês do dia alvo (no dia 1º, ontem ainda é do mês anterior) */
const diasNecessarios = () => Array.from(new Set(diasDoMes(ontem()).concat(diasDoMes(hoje())))).sort();
const obrigSet = () => new Set(estado.obrig.map(S.norm));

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

/* ---------- dias fechados guardados neste computador (IndexedDB): reabrir é instantâneo ---------- */
const banco = new Promise(res => {
  try { const q = indexedDB.open('hubcge-sacas-2', 1); q.onupgradeneeded = () => q.result.createObjectStore('dias'); q.onsuccess = () => res(q.result); q.onerror = () => res(null); } catch (_) { res(null); }
});
async function guardado(dia) { const db = await banco; if (!db) return null; return new Promise(r => { const q = db.transaction('dias').objectStore('dias').get(dia); q.onsuccess = () => r(q.result || null); q.onerror = () => r(null); }); }
async function guardar(dia, v) { const db = await banco; if (db) db.transaction('dias', 'readwrite').objectStore('dias').put(v, dia); }

/* ---------- leitura ---------- */
async function lerDiaJms(dia, sinal, avisar) {
  const token = await lerToken();
  if (!token) throw new C.TokenInvalido('sem sessão');
  return SACASLER.lerDia(C, token, { signal: sinal, fetch: fetchJms }, dia, obrigSet(), avisar);
}
function porNaMemoria(dia, linhas, quando, incompleto) { estado.dias.set(dia, { linhas, quando, incompleto: incompleto || 0 }); }

/** lê sozinho tudo o que as duas abas precisam; dias fechados vêm do que já foi guardado */
async function carregarDias(forcar) {
  if (abortar) abortar.abort();
  const meu = abortar = new AbortController();
  const h = hoje(), falta = [];
  for (const d of diasNecessarios()) {
    if (!forcar && estado.dias.has(d)) continue;
    if (d === h) { if (estado.hoje && estado.hoje.dia === d) porNaMemoria(d, S.expandir(d, estado.hoje.linhas, obrigSet()), estado.hoje.quando, estado.hoje.incompleto); continue; }
    const g = forcar ? null : await guardado(d);
    if (g) porNaMemoria(d, S.expandir(d, g.comp, obrigSet()), g.quando, 0); else falta.push(d);
  }
  if (meu.signal.aborted) return;
  falta.reverse();   // os mais recentes primeiro: ontem é o dia alvo
  carregando = falta.length ? { total: falta.length, feitos: 0 } : null;
  agendarDesenho();
  for (const d of falta) {
    if (meu.signal.aborted) break;
    progresso(carregando.feitos / falta.length, `Lendo o mês no JMS: ${br(d)} (${carregando.feitos + 1} de ${falta.length})...`);
    try {
      const r = await lerDiaJms(d, meu.signal);
      porNaMemoria(d, r.linhas, Date.now(), r.incompleto);
      estado.falhas.delete(d);
      if (r.incompleto !== undefined) estado.falhas.set(d, `vieram ${nf(r.incompleto)} de ${nf(r.total)} sacas`);
      else if (d <= soma(h, -2)) guardar(d, { comp: S.compactar(r.linhas), quando: Date.now() });
    } catch (e) {
      if (e instanceof C.Cancelado || meu.signal.aborted) break;
      if (e instanceof C.TokenInvalido) { status('Sem sessão do JMS: abra o JMS, navegue em uma tela e clique em Atualizar agora.', true); carregando = null; agendarDesenho(); return; }
      estado.falhas.set(d, e.message);
    }
    carregando.feitos++;
    if (carregando.feitos % 3 === 0) agendarDesenho();
  }
  if (!meu.signal.aborted) { carregando = null; progresso(1, 'Pronto. Os números se atualizam sozinhos.'); agendarDesenho(); }
}
function relerFaltantes() {
  estado.dias.forEach((x, d) => { if (d !== hoje() && (x.incompleto || estado.falhas.has(d))) estado.dias.delete(d); });
  estado.falhas.clear(); carregarDias(false); if (!estado.dias.has(hoje())) pedirAgora();
}

/** aplica uma leitura de hoje (vinda do motor ou da própria tela) */
function aplicarHoje(h) {
  if (!h || h.dia !== hoje()) return;
  const anterior = estado.hoje;
  if (anterior && anterior.dia === h.dia && anterior.quando >= h.quando) return;
  const linhas = S.expandir(h.dia, h.linhas, obrigSet());
  const velhas = estado.dias.get(h.dia);
  const nov = S.novidades(velhas ? new Set(velhas.linhas.map(l => l.saca)) : null, linhas);
  estado.hoje = h; estado.novas = new Set(nov.novas.map(l => l.saca));
  estado.mudou = new Set(nov.novas.filter(l => l.obrig).map(l => l.dest));
  porNaMemoria(h.dia, linhas, h.quando, h.incompleto);
  if (nov.rafias.length) alertarRafias(nov.rafias);
  agendarDesenho();
}
/** reserva: se o motor em segundo plano não estiver gravando (extensão não recarregada, por exemplo), a própria tela lê hoje */
async function lerHojeDireto() {
  if (lendoDireto) return; lendoDireto = true; ultimaLeituraDireta = Date.now();
  try {
    const d = hoje(), r = await lerDiaJms(d);
    aplicarHoje({ dia: d, quando: Date.now(), total: r.total, incompleto: r.incompleto || 0, linhas: S.compactar(r.linhas) });
    estado.motor = { estado: 'ok', em: Date.now(), direto: true, minutos: 2 };
  } catch (e) { estado.motor = { estado: e instanceof C.TokenInvalido ? 'sem-sessao' : 'erro', msg: e instanceof C.TokenInvalido ? 'Sem sessão do JMS: abra o JMS e navegue em uma tela.' : e.message, em: Date.now(), direto: true }; }
  finally { lendoDireto = false; pintarVivo(); agendarDesenho(); }
}
function pedirAgora() {
  let respondeu = false;
  try { chrome.runtime.sendMessage({ tipo: 'sacas:agora' }, r => { void chrome.runtime.lastError; respondeu = !!(r && r.ok); }); } catch (_) {}
  setTimeout(() => { if (!respondeu && !lendoDireto && (!estado.hoje || Date.now() - estado.hoje.quando > 15000)) lerHojeDireto(); }, 6000);
}

/* ---------- avisos ---------- */
function alertarRafias(l) {
  const t = $('saToasts'), el = document.createElement('div'); el.className = 'toast';
  el.innerHTML = `<b>${plural(l.length, 'ráfia nova', 'ráfias novas')} em unidade obrigatória</b>${l.slice(0, 3).map(x => `<span>${x.hm} · ${esc(x.dest)} · ${plural(x.itens, 'item', 'itens')}</span>`).join('')}<button type="button" aria-label="Fechar aviso">×</button>`;
  el.querySelector('button').onclick = () => el.remove(); t.prepend(el); while (t.children.length > 3) t.lastChild.remove(); setTimeout(() => el.remove(), 15000);
}

/* ---------- peças das telas ---------- */
const entrada = dia => { const x = estado.dias.get(dia); return { dia, linhas: x ? x.linhas : null, incompleto: x ? !!(x.incompleto || estado.falhas.has(dia)) : false }; };
const bloco = (titulo, sub, corpo, cls) => `<section class="sv ${cls || ''}"><header><h3>${titulo}</h3>${sub ? `<small>${sub}</small>` : ''}</header><div>${corpo}</div></section>`;
const gaveta = (id, titulo, corpo) => `<details class="sgav" data-gav="${id}" ${estado.abertos[id] ? 'open' : ''}><summary>${titulo}</summary>${corpo}</details>`;
function avisoFalta(faltam, total) {
  if (!faltam.length) return '';
  const motivos = faltam.filter(d => estado.falhas.has(d)).slice(0, 3).map(d => br(d) + ': ' + estado.falhas.get(d));
  return `<div class="saviso"><b>${carregando ? 'Ainda lendo' : 'Leitura incompleta'}:</b> faltam ${nf(faltam.length)} de ${nf(total)} dia(s) (${faltam.slice(0, 10).map(br).join(', ')}${faltam.length > 10 ? '...' : ''}).${motivos.length ? ' ' + esc(motivos.join(' · ')) + '.' : ''} O número só vale com todos os dias lidos.${carregando ? '' : ' <button type="button" data-reler="1">Tentar de novo</button>'}</div>`;
}

/* ---------- ABA MÊS ---------- */
/** colunas por dia, sempre a partir do zero; dia não lido aparece hachurado */
function colunasMes(M, o) {
  const h = hoje(), topo = o.topo || Math.max(1, ...M.dias.filter(d => d.lido).map(o.valor));
  return `<div class="gm ${o.cls}" style="grid-template-columns:repeat(${M.dias.length},minmax(0,1fr))">${M.dias.map(d => {
    const dia = d.dia.slice(8);
    if (!d.lido) return `<div class="nl" title="${br(d.dia)}: ${carregando ? 'carregando' : 'não lido'}"><b>?</b><i></i><span>${dia}</span></div>`;
    const v = o.valor(d), dica = `${br(d.dia)} (${semana(d.dia)})${d.dia === h ? ' · hoje, parcial' : ''}${d.incompleto ? ' · leitura incompleta' : ''}\n${d.total ? `${nf(d.chip)} com chip · ${nf(d.rafia)} ráfia · ${nf(d.total)} sacas\nDia: ${pct2(d.pct)} · acumulado no mês: ${pct2(d.acumulado)}` : 'sem sacas para autorizadas'}`;
    return `<div class="${o.cor(d)} ${d.dia === h ? 'parc' : ''}" title="${esc(dica)}"><b>${v === null ? '—' : o.rotulo(d)}</b><i>${o.meta !== undefined ? `<s style="bottom:${100 * o.meta}%"></s>` : ''}<u style="height:${v === null ? 0 : Math.max(v ? 1.5 : 0, 100 * v / topo).toFixed(1)}%"></u></i><span>${dia}</span></div>`;
  }).join('')}</div>`;
}
const corMeta = d => (d.pct === null ? 'vz' : d.status === 'Dentro da meta' ? 'ok' : 'no');
const graficoPct = (M, cls) => colunasMes(M, { cls: 'pct ' + (cls || ''), topo: 1, meta: SACASPROC.META, valor: d => d.pct, rotulo: d => SACASMIKAEL.num(d.pct, d.pct === 1 ? 0 : 1), cor: corMeta });
const legenda = '<p class="gm-leg"><span><i class="ok"></i>✔ dentro da meta</span><span><i class="no"></i>✖ abaixo da meta</span><span><i class="lm"></i>meta de 95%</span></p>';

function dadosDoMes(turno) {
  return SACASPROC.calcularMes(diasDoMes(hoje()).map(dia => { const e = entrada(dia); if (turno && e.linhas) e.linhas = e.linhas.filter(l => l.turno === turno); return e; }));
}
function paginaMes() {
  const h = hoje(), M = dadosDoMes(), meta = SACASPROC.META, lidos = M.dias.filter(d => d.lido).length;
  if (!estado.diaProcesso) estado.diaProcesso = ontem();
  const nomeMes = new Date(h + 'T12:00:00Z').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const barra = `<div class="ofesc"><b class="ofmes">${nomeMes.charAt(0).toUpperCase() + nomeMes.slice(1)} · de 01 a ${h.slice(8, 10)} (hoje ainda em andamento)</b><span class="ofacoes"><button type="button" id="saMesExcel" ${lidos ? '' : 'disabled'}>Excel do mês</button><label>Planilha do processo de <input type="date" id="saDiaOf" value="${estado.diaProcesso}" max="${h}"></label><button type="button" id="saProcesso" class="ofbaixar">Baixar</button></span></div>`;
  if (!lidos) return barra + `<div class="svazio">${carregando ? '<div class="girando"></div>Lendo o mês no JMS...' : 'O mês ainda não foi lido. Confira a sessão do JMS e clique em <b>Atualizar agora</b>.'}</div>`;
  const completo = !M.faltam.length, lendo = !completo && !!carregando, dentro = M.pct !== null && M.pct >= meta - 1e-12;
  const falta = M.total && !dentro ? Math.ceil((meta * M.total - M.chip) / (1 - meta) - 1e-9) : 0;
  const placar = `<div class="ofplacar ${!completo || M.pct === null ? '' : dentro ? 'ok' : 'no'}"><div class="ofpct"><small>${completo ? 'CONSOLIDADO DO MÊS · % COM CHIP' : `PARCIAL · só ${nf(M.dias.length - M.faltam.length)} de ${nf(M.dias.length)} dias lidos`}</small><b>${lendo ? '…' : pct2(M.pct)}</b><span>${!completo ? (lendo ? 'lendo o mês no JMS...' : 'este NÃO é o número do mês') : M.pct === null ? 'sem sacas para autorizadas' : dentro ? 'Dentro da meta de 95%' : 'Abaixo da meta de 95% · faltam ' + nf(falta) + ' sacas seguidas com chip'}</span></div><div><b>${nf(M.total)}</b><span>sacas para unidades autorizadas</span></div><div><b>${nf(M.chip)}</b><span>com chip</span></div><div class="${M.rafia ? 'r' : ''}"><b>${nf(M.rafia)}</b><span>ráfia</span></div><div><b>${nf(M.diasNaMeta)} de ${nf(M.diasComSaca)}</b><span>dias dentro da meta</span></div></div>`;

  const diaADia = '<h2 class="ssec">Dia a dia</h2>' + bloco('% de utilização por dia', 'passe o mouse para ver os números', graficoPct(M) + legenda) +
    bloco('Ráfias por dia', 'sacas para unidades autorizadas que saíram sem chip', colunasMes(M, { cls: 'raf', valor: d => d.rafia, rotulo: d => nf(d.rafia), cor: d => (d.rafia ? 'no' : 'vz') })) +
    bloco('Volume por dia', 'total de sacas para unidades autorizadas', colunasMes(M, { cls: 'vol', valor: d => d.total, rotulo: d => nf(d.total), cor: () => 'az' }));

  const turnos = '<h2 class="ssec">Visão por turno no mês</h2>' + SACASMIKAEL.TURNOS.map((t, i) => {
    const T = dadosDoMes(t.id), ok = T.pct !== null && T.pct >= meta - 1e-12;
    return `<section class="stn" style="--t:${t.cor}"><header><b>${t.id}</b><small>${['06h às 14h', '14h às 22h', '22h às 06h'][i]}</small></header><div class="stn-corpo"><div class="stn-num ${!completo || T.pct === null ? '' : ok ? 'ok' : 'no'}"><strong>${lendo ? '…' : pct2(T.pct)}</strong><em>${!completo ? 'parcial' : T.pct === null ? 'sem sacas' : ok ? '✔ dentro da meta' : '✖ abaixo da meta'}</em><dl><dt>Sacas</dt><dd>${nf(T.total)}</dd><dt>Com chip</dt><dd>${nf(T.chip)}</dd><dt>Ráfia</dt><dd>${nf(T.rafia)}</dd><dt>Dias na meta</dt><dd>${nf(T.diasNaMeta)} de ${nf(T.diasComSaca)}</dd></dl></div><div class="stn-graf">${graficoPct(T, 'mini')}</div></div></section>`;
  }).join('') + legenda;

  const tabDias = `<table class="oftab"><thead><tr><th>Dia</th><th>Chip</th><th>Rafia</th><th>Total Geral</th><th>% Chip</th></tr></thead><tbody>${M.dias.map(d => (d.lido ? `<tr class="${d.rafia ? 'r' : ''}"><td>${br(d.dia)} <small>${semana(d.dia)}</small></td><td>${nf(d.chip)}</td><td>${d.rafia ? nf(d.rafia) : ''}</td><td>${nf(d.total)}</td><td>${pct2(d.pct)}</td></tr>` : `<tr><td>${br(d.dia)}</td><td colspan="4">não lido</td></tr>`)).join('')}<tr class="t"><td>${completo ? 'Total do mês' : 'Total parcial'}</td><td>${nf(M.chip)}</td><td>${nf(M.rafia)}</td><td>${nf(M.total)}</td><td>${pct2(M.pct)}</td></tr></tbody></table>`;
  const tabUn = `<table class="oftab"><thead><tr><th>Unidade autorizada</th><th>Chip</th><th>Rafia</th><th>Total Geral</th><th>% Chip</th></tr></thead><tbody>${M.unidades.map(u => `<tr class="${u.rafia ? 'r' : ''}"><td>${esc(u.unidade)}</td><td>${nf(u.chip)}</td><td>${u.rafia ? nf(u.rafia) : ''}</td><td>${nf(u.total)}</td><td>${pct2(u.pct)}</td></tr>`).join('')}</tbody></table>`;
  return barra + avisoFalta(M.faltam, M.dias.length) + placar + diaADia + turnos + gaveta('dias', 'Ver o dia a dia em tabela', tabDias) + gaveta('unidades', `Ver o mês por unidade (${nf(M.unidades.length)})`, tabUn);
}
async function baixarMes() {
  try {
    const M = dadosDoMes(), h = hoje(), wb = SACASPROC.planilhaMes(ExcelJS, M, `Utilização de sacas com chip · mês de ${h.slice(5, 7)}/${h.slice(0, 4)} até ${br(h)}`);
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    a.download = `Utilizacao_sacas_chip_mes_${h.slice(0, 7)}${M.faltam.length ? '_INCOMPLETO' : ''}.xlsx`; a.click(); status('Planilha do mês gerada: ' + a.download);
  } catch (e) { status('Não consegui gerar a planilha do mês: ' + e.message, true); }
}

/* ---------- planilha do processo de um dia ---------- */
/** lê o dia direto no JMS e gera a planilha no formato do processo (sheet0 com P e Q, Planilha2 e Planilha1) */
async function baixarProcesso() {
  const dia = estado.diaProcesso || ontem(), botao = $('saProcesso');
  if (botao) botao.disabled = true;
  try {
    const token = await lerToken(); if (!token) { status('Sem sessão do JMS: abra o JMS e navegue em uma tela.'); return; }
    status('Lendo ' + br(dia) + ' no JMS...');
    const r = await SACASLER.lerDia(C, token, { fetch: fetchJms }, dia, obrigSet(), (n, t) => status(`Lendo ${br(dia)}: ${nf(n)} de ${nf(t)} sacas...`), true);
    if (!r || !r.registros || !r.registros.length) throw new Error('o JMS não devolveu sacas para ' + br(dia));
    const out = await SACASPROC.planilha(ExcelJS, r.registros, estado.obrig, dia, async p => { status(`Montando a planilha: ${Math.round(p * 100)}%`); await new Promise(z => setTimeout(z, 20)); });
    status('Fechando o arquivo Excel...'); await new Promise(z => setTimeout(z, 30));
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([await out.wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    a.download = `Utilizacao_sacas_chip_${dia}${r.incompleto !== undefined ? '_INCOMPLETO' : ''}.xlsx`; a.click();
    const R = out.resumo;
    status(`Planilha de ${br(dia)} gerada: ${nf(R.total)} sacas para autorizadas, ${nf(R.chip)} com chip e ${nf(R.rafia)} ráfia (${R.pct === null ? '—' : (100 * R.pct).toFixed(2).replace('.', ',') + '%'}, ${R.status.toLowerCase()})${R.divergencias ? '. Atenção: ' + R.divergencias + ' divergência(s) entre chip e identificador' : ''}${r.incompleto !== undefined ? '. LEITURA INCOMPLETA' : ''}.`);
  } catch (e) { status('Não consegui gerar a planilha: ' + e.message); }
  finally { if ($('saProcesso')) $('saProcesso').disabled = false; }
}

/* ---------- ABA VISÃO MIKAEL: dia alvo = sempre o dia anterior ---------- */
function paginaMikael() {
  const alvo = ontem(), M = SACASMIKAEL.calcular(diasDoMes(alvo).map(entrada), alvo);
  const topo = `<div class="mk-alvo">Dia alvo: <b>${br(alvo)}</b> (ontem) · acumulado de 01/${alvo.slice(5, 7)} a ${br(alvo)}</div>`;
  if (M.faltam.length && carregando) return topo + `<div class="svazio"><div class="girando"></div>Lendo o mês no JMS: faltam ${nf(M.faltam.length)} de ${nf(M.porDia.length)} dia(s). Os quadros aparecem quando a leitura terminar.</div>`;
  if (!M.porDia.some(d => d.lido)) return topo + '<div class="svazio">Nada lido ainda. Confira a sessão do JMS e clique em <b>Atualizar agora</b>.</div>';
  return topo + avisoFalta(M.faltam, M.porDia.length) + SACASMIKAEL.quadros(M);
}

/* ---------- tela ---------- */
const PAGINAS = [['mes', 'Mês'], ['mikael', 'Visão Mikael']];
function agendarDesenho() { if (desenhoPendente) return; desenhoPendente = true; setTimeout(() => { desenhoPendente = false; desenhar(); }, 30); }
function desenhar() {
  const cx = document.querySelector('.content'), y = cx.scrollTop, a = document.activeElement;
  if (a && a.id === 'saDiaOf') return;   // não fecha o calendário enquanto a data é escolhida
  $('saAbas').innerHTML = PAGINAS.map(p => `<button type="button" class="${p[0] === estado.aba ? 'on' : ''}" data-pag="${p[0]}">${p[1]}</button>`).join('');
  $('saCorpo').innerHTML = estado.aba === 'mikael' ? paginaMikael() : paginaMes();
  cx.scrollTop = y;
}
function pintarVivo() {
  const m = estado.motor || {}, h = estado.hoje, idade = h ? Date.now() - h.quando : null;
  const el = $('saVivo'); let cls = 'ok', texto = '';
  if (m.estado === 'sem-sessao') { cls = 'no'; texto = 'Sem sessão do JMS: abra o JMS e navegue em uma tela'; }
  else if (m.estado === 'erro') { cls = 'perto'; texto = 'Falha na última leitura: ' + (m.msg || ''); }
  else if (!h) { cls = 'perto'; texto = 'Conectando ao JMS...'; }
  else if (idade > 360000) { cls = 'perto'; texto = `Hoje lido há ${Math.floor(idade / 60000)} min: tentando atualizar`; }
  else texto = `Hoje lido há ${idade < 60000 ? Math.max(0, Math.round(idade / 1000)) + ' s' : Math.floor(idade / 60000) + ' min'}`;
  // o relatório do JMS pode chegar horas atrasado: mostra até que horas ele já trouxe sacas (ler há pouco não é o mesmo que estar em dia)
  const dh = estado.dias.get(hoje());
  if (cls === 'ok' && dh && dh.linhas.length) {
    const ult = dh.linhas.reduce((m, l) => (l.hm > m ? l.hm : m), ''), agora = fmtHora.format(new Date());
    const atraso = (Number(agora.slice(0, 2)) * 60 + Number(agora.slice(3, 5))) - (Number(ult.slice(0, 2)) * 60 + Number(ult.slice(3, 5)));
    texto += ` · última saca no relatório do JMS: ${ult}`;
    if (atraso > 60) { cls = 'perto'; texto += ' (relatório atrasado ou sem ensacamento desde então)'; }
  }
  el.className = 'vivo ' + cls; el.querySelector('span').textContent = texto;
}

/* ---------- ações ---------- */
const salvarCfg = () => { try { chrome.storage.local.set({ sacasVivo: estado.cfg }); } catch (_) {} pintarCfg(); };
function pintarCfg() { $('saAvisos').classList.toggle('on', !!estado.cfg.avisos); $('saAvisos').textContent = estado.cfg.avisos ? 'Avisos ligados' : 'Avisar ráfia nova'; $('saAvisos').setAttribute('aria-pressed', !!estado.cfg.avisos); }
document.addEventListener('click', e => {
  const alvo = s => e.target.closest(s);
  let el;
  if (!alvo('.sapag')) return;
  if ((el = alvo('[data-pag]'))) { estado.aba = el.dataset.pag; try { chrome.storage.local.set({ sacasAba: estado.aba }); } catch (_) {} desenhar(); document.querySelector('.content').scrollTop = 0; if (!carregando && diasNecessarios().some(d => d !== hoje() && !estado.dias.has(d) && !estado.falhas.has(d))) carregarDias(false); return; }
  if (alvo('#saProcesso')) { baixarProcesso(); return; }
  if (alvo('#saMesExcel')) { baixarMes(); return; }
  if (alvo('[data-reler]')) relerFaltantes();
});
document.addEventListener('change', e => { if (e.target.id === 'saDiaOf' && e.target.value) estado.diaProcesso = e.target.value; });
document.addEventListener('toggle', e => { if (e.target.dataset && e.target.dataset.gav) estado.abertos[e.target.dataset.gav] = e.target.open; }, true);
$('saGerar').onclick = () => { status('Atualizando...'); estado.dias.delete(ontem()); relerFaltantes(); pedirAgora(); };
$('saAvisos').onclick = () => { estado.cfg.avisos = !estado.cfg.avisos; salvarCfg(); status(estado.cfg.avisos ? 'Aviso do Windows ligado: ráfia nova em unidade autorizada, mesmo com o módulo fechado.' : 'Aviso do Windows desligado.'); };

/* ---------- lista de unidades autorizadas ---------- */
function mostrarLista() { $('saLista').value = estado.obrig.join('\n'); $('saListaN').textContent = nf(estado.obrig.length) + ' unidades'; }
async function aplicarLista(nova) {
  estado.obrig = nova; try { await chrome.storage.local.set({ sacasListaAutorizados: nova }); } catch (_) {}
  mostrarLista(); const o = obrigSet(); estado.dias.forEach(x => x.linhas.forEach(l => { l.obrig = o.has(S.norm(l.dest)); })); agendarDesenho(); status('Lista de unidades autorizadas atualizada.');
}
$('saListaSalvar').onclick = () => { const l = S.lerLista($('saLista').value); if (!l.length) { alert('A lista está vazia.'); return; } aplicarLista(l); };
$('saListaPadrao').onclick = () => aplicarLista(S.OBRIGATORIAS.slice());

/* ---------- batida de 1 segundo: relógio, reserva, virada do dia e ontem ---------- */
let diaCorrente = '';
function batida() {
  const h = hoje();
  if (diaCorrente && h !== diaCorrente) { estado.dias.delete(diaCorrente); diaCorrente = h; estado.hoje = null; estado.novas.clear(); estado.diaProcesso = ''; carregarDias(false); pedirAgora(); }
  diaCorrente = h;
  pintarVivo();
  // motor parado: a própria tela assume
  if ((!estado.hoje || Date.now() - estado.hoje.quando > VELHO_MS) && Date.now() - ultimaLeituraDireta > ATUALIZA_MS) lerHojeDireto();
  // ontem (o dia alvo) ainda pode receber sacas atrasadas
  const o = soma(h, -1), x = estado.dias.get(o);
  if (x && !carregando && Date.now() - x.quando > ONTEM_MS) { x.quando = Date.now(); lerDiaJms(o).then(r => { if (r.incompleto === undefined) { porNaMemoria(o, r.linhas, Date.now()); estado.falhas.delete(o); agendarDesenho(); } }).catch(() => {}); }
}

chrome.storage.onChanged.addListener((c, area) => {
  if (area !== 'local') return;
  if (c.sacasHoje && c.sacasHoje.newValue) aplicarHoje(c.sacasHoje.newValue);
  if (c.sacasMotor && c.sacasMotor.newValue) { estado.motor = c.sacasMotor.newValue; pintarVivo(); }
});
(async () => {
  try {
    const g = await chrome.storage.local.get(['sacasListaAutorizados', 'sacasVivo', 'sacasHoje', 'sacasMotor', 'sacasAba']);
    if (Array.isArray(g.sacasListaAutorizados) && g.sacasListaAutorizados.length) estado.obrig = g.sacasListaAutorizados;
    estado.cfg.avisos = !!(g.sacasVivo && g.sacasVivo.avisos); estado.motor = g.sacasMotor || null;
    if (g.sacasAba === 'mikael') estado.aba = 'mikael';
    if (g.sacasVivo && g.sacasVivo.ligado === false) chrome.storage.local.set({ sacasVivo: estado.cfg });   // a pausa antiga não existe mais
    if (g.sacasHoje && g.sacasHoje.dia === hoje()) aplicarHoje(g.sacasHoje);
  } catch (_) {}
  mostrarLista(); pintarCfg(); desenhar();
  relogio = setInterval(batida, 1000);
  if (!estado.hoje || Date.now() - estado.hoje.quando > ATUALIZA_MS) { lerHojeDireto(); pedirAgora(); }
  carregarDias(false);
})();
