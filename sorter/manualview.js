// Desenho do rejeito manual (balanças do JMS): cartões do mapa, linha por hora e quadro da visão geral.
import { MAN, resumoManual } from './manual.js';
import * as A from './analysis.js';

const fmt = (n) => Number(n || 0).toLocaleString('pt-BR');
const dec = (n, d = 1) => Number(n).toFixed(d).replace('.', ',');
const pc = (a, b) => (b ? dec((a / b) * 100, 2) + '%' : '—');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const p2 = (n) => String(n).padStart(2, '0');
const hhmm = (ms) => { const d = new Date(ms); return p2(d.getHours()) + ':' + p2(d.getMinutes()); };

function contas(range, linhas, now) {
  const r = resumoManual(range[0], range[1], linhas, now);
  r.nada = r.blocos > 0 && r.faltam === r.blocos;       // nada lido ainda: não mostrar zero
  r.valor = r.nada ? '—' : (r.completo ? '' : '≥ ') + fmt(r.n);
  r.situacao = r.erro ? r.erro : !r.completo ? `lendo o JMS: faltam ${r.faltam} de ${r.blocos} blocos de 10 min` : r.lidoEm ? `ao vivo · lido ${hhmm(r.lidoEm)}` : 'aguardando o JMS';
  return r;
}

/** cada tipo de rejeito com a sua quantidade, do maior para o menor: a soma é o total do cartão */
function porTipo(linhas) {
  const m = new Map(); for (const r of linhas) if (r.ex) m.set(r.ex, (m.get(r.ex) || 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1]).map(([ex, n]) => `${A.reasonLabel(ex)}: ${fmt(n)}`);
}

/** os dois cartões do mapa (rejeitos do sorter e rejeito manual do JMS), no mesmo período */
export function cartoesRejeito({ range, texto, fall, linhas, now, horaRej, horaN }) {
  const RL = A.getRejectMode() === 'all' ? 'todos os motivos' : 'Chute block';
  const doPeriodo = fall.filter((r) => r.t >= range[0] && r.t < range[1]);
  // todos os tipos de exceção do sorter contam como rejeito
  const total = doPeriodo.length, rej = doPeriodo.reduce((n, r) => n + (r.ex ? 1 : 0), 0), tipos = porTipo(doPeriodo);
  const m = contas(range, linhas, now);
  // um número só no cartão: embaixo dele só aparece texto quando há leitura em andamento ou erro
  const linha2 = m.erro ? esc(m.situacao) : m.nada ? 'lendo o JMS…' : m.completo ? 'balanças 23, 24 e 25' : 'ainda lendo o JMS';
  const dica = m.nada ? m.situacao : [`Pacotes pesados nas balanças de rejeito manual do JMS, 23, 24 e 25 (${texto}); cada pacote conta uma vez.`,
    `${fmt(m.direto)} nunca passaram no sorter · ${fmt(m.depoisRej)} depois de rejeito no sorter · ${fmt(m.passou)} já tinham passado sem erro · ${fmt(m.voltou)} foram para o sorter depois de pesados.`,
    `Hora atual: ${fmt(m.horaAtual)} · últimos 15 min: ${fmt(m.ult15)}`,
    ...m.balancas.map((b) => `${b.curto}: ${fmt(b.n)}${b.fora ? ' (fora da soma)' : ''}`), m.situacao].join('\n');
  // rejeito total = sorter + manual; a taxa é sobre as peças do sorter + o manual
  const soma = m.nada ? null : rej + m.n, base = total + m.n, taxa = soma === null ? 0 : base ? soma / base : 0;
  return `<div class="kpi rejk meio ${taxa > 0.05 ? 'warn' : ''}" title="${esc([`Rejeito total (${texto}) = sorter ${fmt(rej)} + manual ${m.valor}. No sorter: ${fmt(rej)} em ${fmt(total)} peças.`, ...tipos, `Rejeito manual (balanças 23, 24 e 25): ${m.valor}`, `Hora atual, ${RL}: ${fmt(horaRej)} (${dec(horaN ? (horaRej / horaN) * 100 : 0, 1)}%).`].join('\n'))}"><label>Rejeito total</label><b>${soma === null ? '—' : (m.completo ? '' : '≥ ') + fmt(soma)}</b><span>${soma === null ? 'lendo o manual…' : `${pc(soma, base)} · sorter + manual`}</span><span class="per">${esc(texto)}</span></div>` +
    `<div class="kpi manu meio ${m.erro ? 'warn' : ''}" title="${esc(dica)}"><label>Rejeito manual</label><b>${m.valor}</b><span>${linha2}</span><span class="per">${esc(texto)}</span></div>`;
}

/** pacotes das balanças por hora, para o gráfico de rejeito do mapa */
export function horasManual(d0, now, linhas) {
  const m = contas([d0, now + 60000], linhas, now);
  return { horas: m.nada ? null : m.horas, completo: m.completo, situacao: m.situacao };
}

/** quadro da visão geral */
export function renderManual(el, { range, texto, linhas, fall, now }) {
  if (!el) return;
  const m = contas(range, linhas, now);
  const rejTodos = fall.reduce((n, r) => n + (r.ex ? 1 : 0), 0);
  const num = (v, rot, sub, cls = '', dica = '') => `<div class="mn ${cls}"${dica ? ` title="${esc(dica)}"` : ''}><b>${v}</b><span>${rot}</span><small>${sub}</small></div>`;
  const q = (v) => (m.nada ? '—' : fmt(v));
  const horas = [...m.horas.keys()].sort((a, b) => a - b), mx = Math.max(1, ...m.horas.values());
  el.innerHTML = `<h2>Rejeito manual · balanças 23, 24 e 25 <small>${esc(texto)} · cada pacote conta uma vez, na 1ª pesagem</small><em class="${m.erro ? 'ruim' : ''}">${esc(m.situacao)}</em></h2>` +
    `<div class="mnums">` +
    num(m.valor, 'Rejeito manual', 'pacotes', 'forte') +
    num(q(m.direto), 'Nunca passaram no sorter', 'direto para a balança') +
    num(q(m.depoisRej), 'Depois de rejeito no sorter', 'o sorter rejeitou antes') +
    num(q(m.passou + m.voltou), 'Também no sorter', m.nada ? '&nbsp;' : `${fmt(m.passou)} antes sem erro · ${fmt(m.voltou)} depois`) +
    num(q(m.horaAtual), 'Hora atual', `${q(m.ult15)} nos últimos 15 min`) +
    num(m.nada ? '—' : (m.completo ? '' : '≥ ') + fmt(rejTodos + m.n), 'Rejeito total', 'sorter + manual', 'forte', [`Sorter: ${fmt(rejTodos)}`, ...porTipo(fall), `Rejeito manual: ${m.valor}`].join('\n')) +
    `</div>` +
    (m.balancas.length ? `<div class="mbal"><span>Balanças (clique para tirar ou pôr na soma):</span>${m.balancas.map((b) => `<button type="button" data-balanca="${esc(b.nome)}" class="${b.fora ? 'off' : ''}" title="${esc(b.nome)} · ${fmt(b.bipes)} pesagens · última ${hhmm(b.ultimo)}">${esc(b.curto)} <b>${fmt(b.n)}</b></button>`).join('')}</div>` : '') +
    (horas.length ? `<div class="mhh">${horas.map((h) => `<div title="${p2(new Date(h).getHours())}h: ${fmt(m.horas.get(h))}"><em>${fmt(m.horas.get(h))}</em><i style="height:${Math.max(3, (m.horas.get(h) / mx) * 100)}%"></i><span>${p2(new Date(h).getHours())}h</span></div>`).join('')}</div><p class="muted">Em cima: pacotes pesados · Embaixo: hora${m.inexatos ? ` · ${m.inexatos} bloco(s) em que o JMS não entregou todas as linhas` : ''}</p>` : '');
}
export { MAN };
