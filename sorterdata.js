// CGE SORTER DATA (tela e planilha). Lê o sorter sozinho, somente consulta: produção por hora do mês e do mês anterior,
// e, do dia escolhido, os rejeitos pacote a pacote e o pico por indução. Contas em sorterdata-core.js.
import { getJson } from './sorter/api.js';

const S0 = window.SDCORE, C = S0.C;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = (n) => (n == null ? '—' : Math.round(n).toLocaleString('pt-BR'));
const pc = (n, d = 1) => (n == null ? '—' : (n * 100).toFixed(d).replace('.', ',') + '%');
const p2 = S0.p2;
const br = (d) => d.slice(8, 10) + '/' + d.slice(5, 7);
const iso = (t = new Date()) => `${t.getFullYear()}-${p2(t.getMonth() + 1)}-${p2(t.getDate())}`;
const agora = () => { const t = new Date(); return `${iso(t)} ${p2(t.getHours())}:${p2(t.getMinutes())}`; };
const hora = (s) => (s ? `${br(s)} às ${s.slice(11, 16)}` : '');
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const nomeMes = (m) => `${MESES[+m.slice(5, 7) - 1]}/${m.slice(0, 4)}`;
const mesAnterior = (m) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 2, 1)).toISOString().slice(0, 7);
const diasDoMes = (m) => Array.from({ length: new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).getUTCDate() }, (_, i) => `${m}-${p2(i + 1)}`);
const temExtensao = !!(window.chrome && chrome.storage && chrome.storage.local);
const MAX_REJ = 12; // dias com o detalhe dos rejeitos guardado

const S = { dia: iso(), dias: {}, rej: {}, sel: new Set(), periodos: {}, lendo: false, denovo: false, progresso: '', erro: '', todas: {} };

// ---------- sorter (somente consulta) ----------
const opc = { create: false };
async function resumoDoDia(dia) {
  const u = (g) => `/statis/summary.data?page=1&limit=1000&start=${encodeURIComponent(dia + ' 00:00:00')}&end=${encodeURIComponent(dia + ' 23:59:59')}&group=${g}&inductionno=0&layerno=0`;
  const [h, d] = await Promise.all([getJson(u(60), opc), getJson(u(0), opc)]);
  return { horas: S0.horasDe(h.data, dia), resumo: S0.diaDe((d.data || [])[0]) };
}
async function picosDoDia(dia) {
  const j = await getJson('/statis/outlets', { ...opc, method: 'POST', form: { page: 1, limit: 1000, start: dia + ' 00:00:00', end: dia + ' 23:59:59', group: 60 } });
  return S0.picosDe(j.data, dia);
}
async function rejeitosDoDia(dia, passo) {
  const vistos = new Map(); let total = 0;
  for (let pg = 1; pg <= 60; pg++) {
    const j = await getJson('/query/trace?action=fetchdata', { ...opc, method: 'POST', form: { page: pg, limit: 5000, perPage: 5000, advanced_query: 0, waybillno: '', gongtime: `${dia} 00:00 ~ ${dia} 23:59`, dischargetime: '', dischargechute: '', trayno: '', inductionno: '', containerno: '', exception: '', srflag: 1 } });
    total = Number(j.count) || 0;
    for (const l of j.data || []) vistos.set(l.id, S0.compactar(l));
    if (passo) passo(vistos.size, total);
    if (!(j.data || []).length || vistos.size >= total) break;
  }
  const linhas = [...vistos.values()].sort((a, b) => (a[C.alim] < b[C.alim] ? -1 : 1));
  return { linhas, total, completo: linhas.length >= total, lidoEm: agora() };
}

/** relatório do próprio sorter para os trechos de horas escolhidos */
async function resumoDasHoras(dia, horas) {
  const partes = await Promise.all(S0.blocos(horas).map(async ([a, b]) => {
    const j = await getJson(`/statis/summary.data?page=1&limit=1000&start=${encodeURIComponent(`${dia} ${p2(a)}:00:00`)}&end=${encodeURIComponent(`${dia} ${p2(b)}:59:59`)}&group=0&inductionno=0&layerno=0`, opc);
    return S0.diaDe((j.data || [])[0]);
  }));
  return partes.every(Boolean) ? S0.somaResumos(partes) : null;
}

// ---------- horas escolhidas ----------
const chaveSel = () => `${S.dia}|${[...S.sel].sort((a, b) => a - b).join()}`;
/** só vale hora já fechada nas duas leituras (produção e rejeitos) */
function horasFechadas(dia) {
  const g = S.dias[dia], r = S.rej[dia];
  return g ? S0.fechadas(dia, r && r.lidoEm < g.lidoEm ? r.lidoEm : g.lidoEm) : [];
}
const escolhidas = () => [...S.sel].sort((a, b) => a - b);
/** o que a tela e a planilha mostram: o dia inteiro ou só as horas escolhidas */
function vista() {
  const g = S.dias[S.dia], r = S.rej[S.dia];
  if (!S.sel.size || !g) return { d: g, rej: r, horas: null };
  const horas = escolhidas();
  return { d: S0.recorte(g, horas, S.periodos[chaveSel()]), rej: r && { ...r, linhas: S0.linhasNas(r.linhas, horas) }, horas };
}
async function lerPeriodo() {
  if (!S.sel.size) return;
  const chave = chaveSel(), dia = S.dia;
  if (S.periodos[chave]) return;
  try { const r = await resumoDasHoras(dia, escolhidas()); if (r) { S.periodos[chave] = r; desenhar(); } } catch (e) { /* fica a soma das horas */ }
}
function escolher(horas) {
  const ok = new Set(horasFechadas(S.dia));
  S.sel = new Set(horas.filter((h) => ok.has(h))); S.todas = {}; $('sdAviso').textContent = '';
  desenhar(); lerPeriodo();
}
function desenharFiltro() {
  const ok = new Set(horasFechadas(S.dia)), ult = ok.size ? Math.max(...ok) : null;
  const atalho = (v, t, ligado) => `<button type="button" class="at ${ligado ? 'on' : ''}" data-atalho="${v}" ${v !== 'dia' && !ok.size ? 'disabled' : ''}>${t}</button>`;
  $('sdFiltro').innerHTML = `<span class="rot">Horas fechadas</span>${atalho('dia', 'Dia inteiro', !S.sel.size)}${atalho('todas', 'Todas as fechadas', false)}${atalho('ultima', ult == null ? 'Última fechada' : `Última (${p2(ult)}h)`, false)}${['T1', 'T2', 'T3'].map((t) => atalho(t, t, false)).join('')}
    <span class="chips">${Array.from({ length: 24 }, (_, h) => `<button type="button" class="hc ${S.sel.has(h) ? 'on' : ''}" data-hora="${h}" aria-pressed="${S.sel.has(h)}" ${ok.has(h) ? '' : 'disabled'} title="${ok.has(h) ? `${p2(h)}:00 às ${p2(h)}:59` : 'hora ainda não fechada'}">${p2(h)}</button>`).join('')}</span>
    <span class="txt">${S.sel.size ? `Mostrando <b>${S0.rotuloHoras(escolhidas())}</b> (${S.sel.size} hora${S.sel.size > 1 ? 's' : ''}). A planilha sai com este recorte.` : 'Clique nas horas para ver só elas. Com Shift, marca o intervalo.'}</span>`;
}

// ---------- guarda ----------
async function carregarGuardado() {
  if (!temExtensao) return;
  const g = await chrome.storage.local.get(null);
  for (const k in g) { if (k.startsWith('sdDia:')) S.dias[k.slice(6)] = g[k]; else if (k.startsWith('sdRej:')) S.rej[k.slice(6)] = g[k]; }
}
const gravar = (chave, v) => (temExtensao ? chrome.storage.local.set({ [chave]: v }) : null);
async function podarRejeitos() {
  const velhos = Object.keys(S.rej).filter((d) => d !== S.dia).sort().slice(0, -(MAX_REJ - 1));
  for (const d of velhos) delete S.rej[d];
  if (temExtensao && velhos.length) await chrome.storage.local.remove(velhos.map((d) => 'sdRej:' + d));
}
/** dia fechado = lido depois de 01:00 do dia seguinte */
const fechado = (dia, lidoEm) => !!lidoEm && lidoEm >= `${S0.somaDia(dia, 1)} 01:00`;
const velho = (lidoEm, min) => !lidoEm || (new Date(agora().replace(' ', 'T')) - new Date(lidoEm.replace(' ', 'T'))) / 60000 >= min;

async function lerProducao(dia, forcar) {
  const g = S.dias[dia];
  if (g && !forcar && (fechado(dia, g.lidoEm) || (dia === iso() && !velho(g.lidoEm, 1)))) return;
  const r = await resumoDoDia(dia);
  S.dias[dia] = { ...(g || {}), ...r, lidoEm: agora() };
  await gravar('sdDia:' + dia, S.dias[dia]);
}
async function lerDetalhe(dia, forcar) {
  const g = S.dias[dia];
  if (g && (forcar || !g.picos || (g.picos[0] && !g.picos[0].v) || !fechado(dia, g.picosEm))) { g.picos = await picosDoDia(dia); g.picosEm = agora(); await gravar('sdDia:' + dia, g); }
  const r = S.rej[dia];
  if (r && !forcar && r.completo && (fechado(dia, r.lidoEm) || !velho(r.lidoEm, 5))) return;
  const novo = await rejeitosDoDia(dia, (n, t) => { S.progresso = `lendo os rejeitos de ${br(dia)}: ${nf(n)} de ${nf(t)}`; estado(); });
  S.rej[dia] = novo; await podarRejeitos(); await gravar('sdRej:' + dia, novo);
}

async function atualizar(forcar) {
  if (S.lendo) { S.denovo = true; return; }
  S.lendo = true; S.erro = '';
  const dia = S.dia;
  try {
    S.progresso = `lendo a produção de ${br(dia)}…`; estado();
    await lerProducao(dia, forcar); desenhar();
    await lerDetalhe(dia, forcar); desenhar();
    // histórico: o resto do mês escolhido e o mês anterior, do mais novo para o mais antigo
    const m = dia.slice(0, 7), fila = diasDoMes(m).concat(diasDoMes(mesAnterior(m))).filter((d) => d <= iso() && d !== dia && !(S.dias[d] && fechado(d, S.dias[d].lidoEm))).sort().reverse();
    let n = 0; const total = fila.length; let ultimoDesenho = Date.now();
    await Promise.all(Array.from({ length: 3 }, async () => {
      while (fila.length && !S.denovo) {
        const d = fila.shift(); await lerProducao(d); n++;
        S.progresso = `lendo o histórico: ${n} de ${total} dias`; estado();
        if (Date.now() - ultimoDesenho > 900) { ultimoDesenho = Date.now(); desenhar(); }
      }
    }));
  } catch (e) { S.erro = String((e && e.message) || e).slice(0, 180); }
  S.lendo = false; S.progresso = ''; desenhar();
  if (S.denovo) { S.denovo = false; atualizar(); }
}

// ---------- desenho ----------
function estado() {
  const cx = $('sdEstado');
  if (S.erro) { cx.className = 'sd-estado erro'; cx.innerHTML = `<b>Sem leitura do sorter.</b> ${esc(S.erro)}. O computador precisa alcançar o servidor do sorter (rede da empresa ou acesso remoto). A tela tenta de novo sozinha.`; return; }
  if (S.progresso) { cx.className = 'sd-estado lendo'; cx.textContent = S.progresso; return; }
  const g = S.dias[S.dia], r = S.rej[S.dia];
  cx.className = 'sd-estado ok';
  cx.textContent = g ? `Produção lida em ${hora(g.lidoEm)}${r ? ` · rejeitos em ${hora(r.lidoEm)}${r.completo ? '' : ` (parcial: ${nf(r.linhas.length)} de ${nf(r.total)})`}` : ''} · ${S.dia === iso() ? 'atualiza sozinho' : 'dia anterior'}` : 'Aguardando a leitura…';
}
const temProducao = (d) => !!(S.dias[d] && S.dias[d].resumo && S.dias[d].resumo.total);
const ind = (d) => (temProducao(d) ? S0.indicadores(S.dias[d]) : null);
function variacao(a, b, menorMelhor, pontos) {
  if (a == null || b == null || (!pontos && !b)) return '';
  const d = pontos ? (a - b) * 100 : ((a - b) / b) * 100;
  if (Math.abs(d) < 0.05) return '<i class="sd-var">igual ao dia anterior</i>';
  const bom = menorMelhor ? d < 0 : d > 0;
  return `<i class="sd-var ${bom ? 'bom' : 'ruim'}">${d > 0 ? '▲' : '▼'} ${Math.abs(d).toFixed(pontos ? 2 : 1).replace('.', ',')}${pontos ? ' p.p.' : '%'}</i>`;
}
function cartoes(x, y, rj) {
  // dia ainda correndo: o volume não é comparado com um dia inteiro (com horas escolhidas, compara as mesmas horas)
  const cmp = S.sel.size || S.dia < iso() ? y : null;
  const volume = S.sel.size ? variacao(x && x.somaHoras, y && y.somaHoras) : variacao(x && x.total, cmp && cmp.total);
  const card = (rot, v, sub, cls = '') => `<div class="sd-card ${cls}"><label>${rot}</label><b>${v}</b><span>${sub}</span></div>`;
  $('sdCartoes').innerHTML = !x ? card(`Produção de ${br(S.dia)}`, '—', 'sem produção lida para este dia', 'forte') :
    card(S.sel.size ? 'Processado nas horas' : 'Processado', nf(x.total), volume || `${x.comVolume} horas com volume`, 'forte') +
    card('Aproveitamento', pc(x.pct, 2), `${nf(x.aprov)} aproveitados ${variacao(x.pct, y && y.pct, false, true)}`) +
    card('Rejeitos', nf(x.rej), `${pc(x.pctRej, 2)} do processado ${variacao(x.pctRej, y && y.pctRej, true, true)}`) +
    card('Chute block', rj ? nf(rj.block.length) : '—', rj ? `${pc(x.total ? rj.block.length / x.total : null, 2)} do processado` : 'lendo os rejeitos') +
    card('Rota sem cadastro', rj ? nf(rj.plano.length) : '—', rj ? '996 sem plano + 995 sem código' : 'lendo os rejeitos') +
    card('Pico em uma hora', x.pico ? nf(x.pico.v) : '—', x.pico ? `às ${p2(x.pico.h)}h · média ${nf(x.media)} por hora ativa` : '') +
    card('Linha 1 × Linha 2', `${pc(x.linha1 + x.linha2 ? x.linha1 / (x.linha1 + x.linha2) : null, 0)}<small> × ${pc(x.linha1 + x.linha2 ? x.linha2 / (x.linha1 + x.linha2) : null, 0)}</small>`, `${nf(x.linha1)} × ${nf(x.linha2)}`);
}
function graficoHoras(x) {
  const g = S.dias[S.dia], horas = (g && g.horas) || Array(24).fill(null), mx = Math.max(1, ...horas.map((h) => (h ? h[0] : 0)));
  $('sdHoras').innerHTML = horas.map((h, i) => {
    const p = h && h[0] ? h[1] / h[0] : null;
    return `<div data-barra="${i}" class="sd-h ${S0.turnoDaHora(i)} ${S.sel.size && !S.sel.has(i) ? 'fora' : ''}" title="${p2(i)}h: ${h ? `${nf(h[0])} processados, ${nf(h[1])} aproveitados, ${nf(h[4])} rejeitos` : 'sem leitura'}"><div class="sd-hb"><em style="bottom:${h ? (100 * h[0]) / mx : 0}%">${h ? nf(h[0]) : '–'}</em><i class="tot" style="height:${h ? (100 * h[0]) / mx : 0}%"></i><i class="apr" style="height:${h ? (100 * h[1]) / mx : 0}%"></i></div><b>${p2(i)}h</b><small>${p == null ? '–' : pc(p, 1)}</small></div>`;
  }).join('');
  $('sdTurnos').innerHTML = !x ? '' : `<table class="sd-tab"><thead><tr><th>Turno</th><th class="r">Processado</th><th class="r">Aproveitado</th><th class="r">Aproveitamento</th><th class="r">Rejeitos</th><th class="r">Horas com volume</th><th class="r">Média por hora</th><th class="r">Linha 1</th><th class="r">Linha 2</th></tr></thead><tbody>${x.turnos.filter((t) => !S.sel.size || escolhidas().some((h) => S0.turnoDaHora(h) === t.t)).map((t) => `<tr><td><b>${t.t}</b> <small>${t.t === 'T1' ? '06h–14h' : t.t === 'T2' ? '14h–22h' : '00h–06h e 22h–24h'}${S.sel.size && escolhidas().filter((h) => S0.turnoDaHora(h) === t.t).length < 8 ? ' · só as horas escolhidas' : ''}</small></td><td class="r">${nf(t.total)}</td><td class="r">${nf(t.aprov)}</td><td class="r"><b>${pc(t.pct, 2)}</b></td><td class="r">${nf(t.rej)}</td><td class="r">${t.comVolume}</td><td class="r">${nf(t.media)}</td><td class="r">${nf(t.l1)}</td><td class="r">${nf(t.l2)}</td></tr>`).join('')}</tbody></table>` +
    (x.difHoras ? `<p class="sd-nota">Os turnos somam as horas. ${S.sel.size ? 'Nas horas escolhidas' : 'Neste dia'}, a soma das horas que o sorter devolve é ${nf(x.somaHoras)} e o relatório do ${S.sel.size ? 'período' : 'dia inteiro'} é ${nf(x.total)} (diferença de ${nf(Math.abs(x.difHoras))}, do próprio servidor). Os cartões usam o relatório do ${S.sel.size ? 'período' : 'dia'}; a aba PRODUCAO DATA usa as horas, como na planilha.</p>` : '');
}
function graficoLinhas() {
  const g = S.dias[S.dia], horas = (g && g.horas) || Array(24).fill(null), mx = Math.max(1, ...horas.map((h) => (h ? Math.max(h[2], h[3]) : 0)));
  $('sdLinhas').innerHTML = horas.map((h, i) => `<div class="sd-l ${S.sel.size && !S.sel.has(i) ? 'fora' : ''}" title="${p2(i)}h: linha 1 ${h ? nf(h[2]) : '–'} · linha 2 ${h ? nf(h[3]) : '–'}"><div><i class="a" style="height:${h ? (100 * h[2]) / mx : 0}%"></i><i class="b" style="height:${h ? (100 * h[3]) / mx : 0}%"></i></div><b>${p2(i)}h</b><small class="a">${h ? nf(h[2]) : '–'}</small><small class="b">${h ? nf(h[3]) : '–'}</small></div>`).join('');
}
function graficoMes() {
  const m = S.dia.slice(0, 7), dias = diasDoMes(m), v = dias.map(ind), mx = Math.max(1, ...v.map((x) => (x ? x.total : 0)));
  $('sdMes').innerHTML = dias.map((d, i) => `<button type="button" class="sd-d ${d === S.dia ? 'sel' : ''}" data-dia="${d}" ${d > iso() ? 'disabled' : ''} title="${br(d)}: ${v[i] ? `${nf(v[i].total)} processados · aproveitamento ${pc(v[i].pct, 2)}` : 'sem produção lida'}"><div><em style="bottom:${v[i] ? (100 * v[i].total) / mx : 0}%">${v[i] ? (v[i].total / 1000).toFixed(0) + ' mil' : ''}</em><i style="height:${v[i] ? (100 * v[i].total) / mx : 0}%"></i></div><b>${p2(i + 1)}</b><small>${v[i] ? pc(v[i].pct, 1) : '–'}</small></button>`).join('');
  const soma = (lista) => { const l = lista.map(ind).filter(Boolean); const total = l.reduce((s, x) => s + x.total, 0), aprov = l.reduce((s, x) => s + x.aprov, 0); return { n: l.length, total, aprov, pct: total ? aprov / total : null, media: l.length ? total / l.length : null }; };
  const ant = mesAnterior(m), limite = S.dia < iso() ? +S.dia.slice(8) : +S.dia.slice(8) - 1;
  const A = soma(dias.slice(0, limite)), B = soma(diasDoMes(ant).slice(0, limite));
  $('sdMesTit').textContent = `Mês: ${nomeMes(m)}`;
  $('sdMesResumo').innerHTML = !limite ? '<p class="sd-nota">A comparação com o mês anterior começa quando houver um dia fechado.</p>' :
    `<p class="sd-comp">Do dia 1 ao dia ${limite}: <b>${nf(A.total)}</b> processados (${A.n} dias com produção) · aproveitamento <b>${pc(A.pct, 2)}</b> · média ${nf(A.media)} por dia. Mesmo período de ${nomeMes(ant)}: <b>${nf(B.total)}</b> (${B.n} dias) · ${pc(B.pct, 2)} · média ${nf(B.media)} por dia.</p>`;
}
function quadroPareto(id, titulo, rotulo, pares, total, chave) {
  const l = S0.pareto(pares), mostrar = S.todas[chave] ? l : l.slice(0, 12), mx = l.length ? l[0][1] : 1;
  $(id).innerHTML = `<h3>${titulo}</h3>${!l.length ? '<p class="sd-nota">Nenhum pacote neste dia.</p>' : `<p class="sd-destaque">${rotulo} <b>${esc(l[0][0])}</b> com <b>${nf(l[0][1])}</b> pacotes (${pc(l[0][2])})</p>
    <table class="sd-tab"><thead><tr><th>${chave === 'saidas' ? 'Saída (chute list)' : 'Rota (segmento)'}</th><th></th><th class="r">Pacotes</th><th class="r">%</th><th class="r">Acumulado</th></tr></thead><tbody>${mostrar.map((x) => `<tr><td>${esc(x[0])}</td><td class="barra"><i style="width:${(100 * x[1]) / mx}%"></i></td><td class="r"><b>${nf(x[1])}</b></td><td class="r">${pc(x[2])}</td><td class="r">${pc(x[3])}</td></tr>`).join('')}</tbody><tfoot><tr><td>${nf(l.length)} no total</td><td></td><td class="r"><b>${nf(total)}</b></td><td></td><td></td></tr></tfoot></table>
    ${l.length > 12 ? `<button type="button" class="sd-mais" data-todas="${chave}">${S.todas[chave] ? 'Mostrar só as 12 maiores' : `Mostrar todas (${nf(l.length)})`}</button>` : ''}`}`;
}
function quadrosRejeito(rj) {
  const vazio = '<p class="sd-nota">Lendo os rejeitos do dia…</p>';
  if (!rj) { $('sdRotas').innerHTML = $('sdSaidas').innerHTML = $('sdSemCad').innerHTML = vazio; $('sdTipos').innerHTML = ''; return; }
  quadroPareto('sdRotas', 'Chute block por rota', 'Rota ofensora:', rj.rotas, rj.block.length, 'rotas');
  quadroPareto('sdSaidas', 'Chute block por saída (Pareto)', 'Saída ofensora:', rj.saidas, rj.block.length, 'saidas');
  quadroPareto('sdSemCad', 'Rotas sem cadastro no sorter', 'Maior falta de cadastro:', rj.semCadastro, rj.plano.length, 'semcad');
  $('sdTipos').innerHTML = `<h3>Todos os rejeitos do dia por motivo</h3><table class="sd-tab"><thead><tr><th>Motivo (como o sorter grava)</th><th class="r">Pacotes</th><th class="r">%</th></tr></thead><tbody>${rj.tipos.map((x) => `<tr><td>${esc(x[0])}</td><td class="r"><b>${nf(x[1])}</b></td><td class="r">${pc(rj.total ? x[1] / rj.total : null)}</td></tr>`).join('')}</tbody><tfoot><tr><td>Total</td><td class="r"><b>${nf(rj.total)}</b></td><td></td></tr></tfoot></table>`;
}
function quadroPicos() {
  const v = vista(), p = (v.d && v.d.picos) || [], mx = Math.max(1, ...p.map((x) => x.pico));
  $('sdPicos').innerHTML = !p.length ? '<p class="sd-nota">Sem pico lido para este dia.</p>' : p.map((x) => `<div class="sd-p" title="Indução ${x.inducao}: ${nf(x.total)} no dia em ${x.horas} horas"><div><em style="bottom:${(100 * x.pico) / mx}%">${nf(x.pico)}</em><i style="height:${(100 * x.pico) / mx}%"></i></div><b>Indução ${x.inducao}</b><small>às ${p2(x.hora)}h</small></div>`).join('');
}
const rejDoDia = () => { const r = vista().rej; return r ? S0.rejeitos(r.linhas) : null; };
function desenhar() {
  $('sdData').value = S.dia; $('sdData').max = iso(); $('sdProx').disabled = S.dia >= iso();
  estado();
  const ontem = S0.somaDia(S.dia, -1), v = vista(), rj = rejDoDia();
  const x = temProducao(S.dia) ? S0.indicadores(v.d) : null;
  const y = !v.horas ? ind(ontem) : temProducao(ontem) ? S0.indicadores(S0.recorte(S.dias[ontem], v.horas, null)) : null;
  desenharFiltro(); cartoes(x, y, rj); graficoHoras(x); graficoLinhas(); graficoMes(); quadrosRejeito(rj); quadroPicos();
  $('sdPlanilha').disabled = !x || !S.rej[S.dia] || S.gerando;
}

// ---------- eventos ----------
function irPara(d) { if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d > iso()) return; S.dia = d; S.todas = {}; const jaFechadas = new Set(horasFechadas(d)); if (S.dias[d]) S.sel = new Set([...S.sel].filter((h) => jaFechadas.has(h))); $('sdAviso').textContent = ''; desenhar(); atualizar(); lerPeriodo(); }
$('sdData').addEventListener('change', (e) => irPara(e.target.value));
$('sdAnt').addEventListener('click', () => irPara(S0.somaDia(S.dia, -1)));
$('sdProx').addEventListener('click', () => irPara(S0.somaDia(S.dia, 1)));
$('sdHoje').addEventListener('click', () => irPara(iso()));
$('sdOntem').addEventListener('click', () => irPara(S0.somaDia(iso(), -1)));
$('sdAtualizar').addEventListener('click', () => atualizar(true));
$('sdPlanilha').addEventListener('click', async () => {
  S.gerando = true; $('sdPlanilha').disabled = true; $('sdAviso').textContent = 'Montando a planilha…';
  try { await lerPeriodo(); const v = vista(); const r = await window.SDXLSX.gerar({ dia: S.dia, dias: S.dias, rej: v.rej, recorte: v.horas ? { horas: v.horas, d: v.d } : null }); $('sdAviso').textContent = `Planilha gerada: ${r.nome}`; }
  catch (e) { $('sdAviso').textContent = 'Não consegui gerar a planilha: ' + e.message; }
  S.gerando = false; desenhar();
});
let ultimaHora = null;
function marcarHora(h, intervalo) {
  if (intervalo && ultimaHora != null) { const [a, b] = [Math.min(h, ultimaHora), Math.max(h, ultimaHora)]; escolher([...S.sel, ...Array.from({ length: b - a + 1 }, (_, i) => a + i)]); }
  else escolher(S.sel.has(h) ? [...S.sel].filter((x) => x !== h) : [...S.sel, h]);
  ultimaHora = h;
}
document.querySelector('.sd').addEventListener('click', (e) => {
  const hc = e.target.closest('[data-hora],[data-barra]'); if (hc) { marcarHora(+(hc.dataset.hora ?? hc.dataset.barra), e.shiftKey); return; }
  const at = e.target.closest('[data-atalho]');
  if (at) {
    const v = at.dataset.atalho, ok = horasFechadas(S.dia); ultimaHora = null;
    escolher(v === 'dia' ? [] : v === 'todas' ? ok : v === 'ultima' ? ok.slice(-1) : ok.filter((h) => S0.turnoDaHora(h) === v));
    return;
  }
  const d = e.target.closest('[data-dia]'); if (d) { irPara(d.dataset.dia); window.scrollTo(0, 0); return; }
  const t = e.target.closest('[data-todas]'); if (t) { S.todas[t.dataset.todas] = !S.todas[t.dataset.todas]; quadrosRejeito(rejDoDia()); }
});

(async () => {
  await carregarGuardado();
  desenhar();
  atualizar();
  setInterval(() => { if (!document.hidden && !S.lendo && (S.dia === iso() || S.erro)) atualizar(); }, 60e3);
})();
