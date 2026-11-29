'use strict';
/* Página Indicadores: catálogo dos 13 indicadores (regra, fonte no JMS, meta, leitura, peso) e simulador do Ranking de SCs
   (pontuação 0–120 por indicador e nota final ponderada). As metas vêm de metas.js. O que se digita fica salvo neste navegador. */
const $ = id => document.getElementById(id);
const M = Metas, CHAVE = 'ind_estado_v1';
const PRINC = M.IND.filter(i => i.grupo === 'principal'), COMP = M.IND.filter(i => i.grupo === 'complementar');
let est = { grupo: 'A', res: {}, min: {}, des: {} };
try { est = Object.assign(est, JSON.parse(localStorage.getItem(CHAVE)) || {}); } catch (_) {}
Object.entries(M.ESCALA_CONHECIDA).forEach(([id, e]) => { if (est.min[id] == null || est.min[id] === '') est.min[id] = String(e.min * 100).replace('.', ','); if (est.des[id] == null || est.des[id] === '') est.des[id] = String(e.desafio * 100).replace('.', ','); });
const salvar = () => { try { localStorage.setItem(CHAVE, JSON.stringify(est)); } catch (_) {} };
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// o que se digita: percentual em número (83,64 = 83,64%); os demais, o valor na unidade do indicador
const lerNum = (t, i) => { const s = String(t == null ? '' : t).trim().replace(/\./g, '').replace(',', '.'); if (s === '' || isNaN(Number(s))) return null; const n = Number(s); return i.un === '%' ? n / 100 : n; };
const mostrar = (v, i) => v == null ? '' : String(i.un === '%' ? +(v * 100).toFixed(4) : v).replace('.', ',');
const nf = (v, d = 1) => v == null ? '—' : v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const un = i => i.un === '%' ? '%' : (i.un || '');

function calc(i) {
  const v = lerNum(est.res[i.id], i), mn = lerNum(est.min[i.id], i), ds = lerNum(est.des[i.id], i), meta = M.metaDe(i.id, est.grupo);
  const pts = M.pontuar(v, { min: mn, meta, desafio: ds });
  return { v, mn, ds, meta, pts, ok: M.atingiu(i.id, v, est.grupo) };
}
function selo(c) {
  if (c.v == null) return '<span class="ixbadge na">sem resultado</span>';
  if (c.pts != null) return c.pts >= 120 ? '<span class="ixbadge ok">Desafio atingido</span>' : c.pts >= 100 ? '<span class="ixbadge ok">Dentro da meta</span>' : c.pts > 0 ? '<span class="ixbadge mid">Meta mínima</span>' : '<span class="ixbadge no">Abaixo da mínima</span>';
  return c.ok == null ? '<span class="ixbadge na">—</span>' : c.ok ? '<span class="ixbadge ok">Dentro da meta</span>' : '<span class="ixbadge no">Fora da meta</span>';
}
function desenhar() {
  const foco = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.k + '|' + document.activeElement.dataset.i : null;
  const pontos = {}; let linhas = '';
  PRINC.forEach(i => {
    const c = calc(i); pontos[i.id] = c.pts;
    const lim = (k, val) => `<input data-k="${k}" data-i="${i.id}" inputmode="decimal" value="${esc(val == null ? '' : val)}" placeholder="${k === 'min' ? 'mínima' : 'desafio'}">`;
    linhas += `<tr><td><b>${esc(i.nome)}</b><div class="mu">${i.prazo} · ${i.dir === 'max' ? 'quanto maior, melhor' : 'quanto menor, melhor'}</div></td><td class="c">${i.peso}%</td>
      <td class="r"><input data-k="res" data-i="${i.id}" inputmode="decimal" value="${esc(est.res[i.id] == null ? '' : est.res[i.id])}" placeholder="resultado ${un(i)}"></td>
      <td class="r">${lim('min', est.min[i.id])}</td><td class="r"><b>${esc(M.metaTxt(i.id, est.grupo).replace('Meta ', ''))}</b></td><td class="r">${lim('des', est.des[i.id])}</td>
      <td class="r pts">${c.pts == null ? '—' : nf(c.pts, 2)}</td><td class="c">${selo(c)}</td></tr>`;
  });
  const R = M.ranking(pontos);
  $('ixRank').innerHTML = linhas;
  $('ixTot').innerHTML = `<b>${R.pesoUsado ? nf(R.total, 2) : '—'}</b><span>pontos${R.completo ? '' : ` (parcial: ${R.pesoUsado}% do peso preenchido)`} · máximo 120</span>` +
    (R.completo ? '' : `<span>Faltam: ${R.pendentes.map(id => M.POR_ID[id].nome).join(', ')}</span>`) +
    `<span>Premiação: ≥ 70 pontos e Top 3 do grupo · pontos extras (até +7) e deduções não entram aqui.</span>`;
  let comp = '';
  COMP.forEach(i => {
    const v = lerNum(est.res[i.id], i), ok = M.atingiu(i.id, v, est.grupo);
    comp += `<tr><td><b>${esc(i.nome)}</b></td><td class="c">${i.meta == null ? '—' : esc(M.metaTxt(i.id))}</td><td class="c">${i.dir ? (i.dir === 'max' ? 'maior é melhor' : 'menor é melhor') : '—'}</td>
      <td class="r">${i.meta == null ? '<span class="mu">sem meta definida</span>' : `<input data-k="res" data-i="${i.id}" inputmode="decimal" value="${esc(est.res[i.id] == null ? '' : est.res[i.id])}" placeholder="resultado ${un(i)}">`}</td>
      <td class="c">${i.meta == null ? '<span class="ixbadge na">acompanhar</span>' : v == null ? '<span class="ixbadge na">sem resultado</span>' : ok ? '<span class="ixbadge ok">Dentro da meta</span>' : '<span class="ixbadge no">Fora da meta</span>'}</td></tr>`;
  });
  $('ixComp').innerHTML = comp;
  if (foco) { const [k, id] = foco.split('|'); const el = document.querySelector(`input[data-k="${k}"][data-i="${id}"]`); if (el) { el.focus(); const n = el.value.length; try { el.setSelectionRange(n, n); } catch (_) {} } }
}
function catalogo() {
  const linha = i => `<tr><td><b>${esc(i.nome)}</b>${i.prazo ? `<div class="mu">${i.prazo}</div>` : ''}</td><td class="c">${i.meta == null ? '—' : esc(M.metaTxt(i.id))}${i.id === 'eficiencia' ? '<div class="mu">grupo B: ≥ 800</div>' : ''}</td><td class="c">${i.peso ? i.peso + '%' : '—'}</td>
    <td class="mu">${esc(i.regra)}</td><td class="mu">${esc(i.jms)}</td><td class="c">${i.modulo ? `<a href="${i.modulo}">abrir</a>` : '<span class="mu">não há na extensão</span>'}</td></tr>`;
  $('ixCat').innerHTML = '<tr><td colspan="6" style="background:#f4f6f9"><b>Principais · compõem o Ranking</b></td></tr>' + PRINC.map(linha).join('') + '<tr><td colspan="6" style="background:#f4f6f9"><b>Complementares · não pesam no Ranking, mas influenciam os principais</b></td></tr>' + COMP.map(linha).join('');
}
document.addEventListener('input', e => {
  const t = e.target; if (!t.dataset || !t.dataset.k) return;
  est[t.dataset.k][t.dataset.i] = t.value; salvar(); desenhar();
});
$('ixGrupo').addEventListener('change', e => { est.grupo = e.target.value; salvar(); desenhar(); });
$('ixLimpar').addEventListener('click', () => { est = { grupo: est.grupo, res: {}, min: {}, des: {} }; Object.entries(M.ESCALA_CONHECIDA).forEach(([id, e]) => { est.min[id] = String(e.min * 100).replace('.', ','); est.des[id] = String(e.desafio * 100).replace('.', ','); }); salvar(); desenhar(); });
$('ixGrupo').value = est.grupo; catalogo(); desenhar();
