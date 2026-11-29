'use strict';
/* FALTA DE BIPE: o "Painel visual" na tela (mesmo desenho nos módulos de recebimento e expedição). Usa faltacore.js. */
(function (root) {
  const F = root.FALTA, { nf, pc, br, dur, SEM } = F;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
  const hh = h => String(h).padStart(2, '0') + 'h';
  const LIMITE = 15;
  let A = null, caixa = null, gaveta = null, abertos = new Set(), sel = null;

  const num = (n, f, titulo, cls) => (n ? `<button type="button" class="fvn ${cls || ''}" data-f="${esc(JSON.stringify(f))}" data-t="${esc(titulo)}">${nf(n)}</button>` : '<span class="zero">0</span>');
  const bloco = (t, s, corpo, cls) => `<section class="fvb ${cls || ''}"><header><h3>${t}</h3>${s ? `<small>${s}</small>` : ''}</header>${corpo}</section>`;
  const tabela = (cab, linhas) => `<div class="fvt"><table><thead><tr>${cab.map(c => `<th>${c}</th>`).join('')}</tr></thead><tbody>${linhas.map(l => `<tr>${l.map(c => `<td>${c}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${cab.length}">Nada aqui.</td></tr>`}</tbody></table></div>`;
  const legenda = () => `<div class="fvleg">${A.turnos.map(t => `<span><i style="background:${t.cor}"></i>${esc(t.nome)}</span>`).join('')}</div>`;
  const pilha = (t, filtro, titulo) => A.turnos.map((q, i) => (t[i] ? `<button type="button" style="flex:${t[i]};background:${q.cor}" data-f="${esc(JSON.stringify(Object.assign({ turno: q.id }, filtro)))}" data-t="${esc(titulo + ' · ' + q.nome)}" title="${esc(q.nome)}: ${nf(t[i])}" aria-label="${esc(q.nome)}: ${nf(t[i])}"></button>` : '')).join('');

  function cartoes() {
    return `<div class="fvcards">${A.cartoes.map(c => `<${c.filtro ? `button type="button" data-f="${esc(JSON.stringify(c.filtro))}" data-t="${esc(c.nome)}"` : 'div'} class="fvcard" style="--c:${c.cor}"><span>${c.nome}</span><b>${nf(c.n)}</b><em>${c.n <= A.total && c !== A.cartoes[0] && !/Origens|viagem de origem/.test(c.nome) ? pc(c.n, A.total) + ' do total · ' : ''}${esc(c.nota)}</em></${c.filtro ? 'button' : 'div'}>`).join('')}</div>`;
  }
  function conferido() {
    const c = A.conferencia; if (!c) return '';
    const cls = c.ok === true ? 'ok' : c.ok === false ? 'ruim' : 'meio';
    return `<div class="fvconf ${cls}"><strong>${c.titulo}</strong>${c.dias.map(d => `<span><b>${br(d.dia)}</b> ${nf(d.nosso)} ${c.nome}${d.oficial === null ? '' : ' · JMS ' + nf(d.oficial)} · ${nf(d.lidas)} de ${nf(d.total)} linhas lidas${d.releituras ? ' · relido ' + d.releituras + 'x' : ''} · ficaram de fora ${nf(d.fora)} ${c.nomeFora}</span>`).join('')}</div>`;
  }
  /* por que há pacotes sem turno: motivo, quantidade (clicável), cruzamento com a saída do CGE e o que fazer */
  function semTurno() {
    const s = A.semTurno; if (!s) return '';
    const fontes = s.fontes.map(f => `<span><b>${nf(f.n)}</b> ${esc(f.nome)}</span>`).join('');
    const quem = `<p class="fvfontes"><strong>${nf(s.de - s.total)} com turno</strong> (${pc(s.de - s.total, s.de)}), pelo horário:${fontes || ' <span>nenhum</span>'}</p>`;
    if (!s.total) return bloco('Turno: de onde veio', 'todos os pacotes têm turno', quem);
    const mx = Math.max(1, ...s.motivos.map(m => m.n));
    const linhas = s.motivos.map(m => [`<span class="fvk">${esc(m.nome)}</span><small>${esc(m.oQueFazer)}</small>`, num(m.n, { dim: 'motivo', valor: m.nome }, m.nome, 'r'), pc(m.n, s.total), `<i class="fvmix"><u style="width:${(100 * m.n / mx).toFixed(1)}%"><s style="flex:1;background:#B45309"></s></u></i>`, nf(m.comSaida), esc(m.origem || '—'), esc(m.destino || '—')]);
    return bloco(`Por que ${nf(s.total)} pacote(s) estão sem turno`, 'regra: ' + esc(A.referencia) + ' · nenhum desses horários existe para eles', quem + tabela(['Motivo e o que fazer', 'Pacotes', '% dos sem turno', '', 'Saíram do CGE (cruzamento)', 'Origem mais comum', 'Saída mais comum para'], linhas), 'fvsem');
  }
  function turnoATurno() {
    return `<div class="fvturnos">${A.turnos.map(t => `<div style="--c:${t.cor}"><header><strong>${esc(t.nome)}</strong><span>${pc(t.total, A.total)} do total</span></header><b>${num(t.total, { turno: t.id }, t.nome)}</b>
      <dl><div class="${t.criticos ? 'v' : ''}"><dt>${esc(A.criticoNome)}</dt><dd>${num(t.criticos, { turno: t.id, critico: true }, t.nome + ' · ' + A.criticoNome)}</dd></div><div><dt>demais</dt><dd>${num(t.total - t.criticos, { turno: t.id, critico: false }, t.nome + ' · demais')}</dd></div></dl></div>`).join('')}</div>`;
  }
  function colunas(itens) {
    const mx = Math.max(1, ...itens.map(o => o.total));
    return `<div class="fvcol">${itens.map(o => `<div title="${esc(o.dica)}"><em>${o.total ? (o.total >= 1000 ? (o.total / 1000).toFixed(1).replace('.', ',') + 'k' : nf(o.total)) : ''}</em><i><b style="height:${(100 * o.total / mx).toFixed(1)}%;${o.total ? '' : 'min-height:0'}">${pilha(o.t, o.filtro, o.titulo)}</b></i><small>${o.rotulo}</small></div>`).join('')}</div>`;
  }
  const porHora = () => colunas(A.horas.map((t, h) => ({ total: t.reduce((a, b) => a + b, 0), t, rotulo: String(h).padStart(2, '0'), dica: hh(h), filtro: { hora: h }, titulo: 'Referência às ' + hh(h) })));
  const porDia = () => { const d = A.dias.slice(-31); return colunas(d.map(o => ({ total: o.total, t: o.t, rotulo: br(o.dia), dica: br(o.dia), filtro: { dia: o.dia }, titulo: br(o.dia) }))) + (A.dias.length > 31 ? `<p class="fvrod">Mostrando os 31 dias mais recentes de ${nf(A.dias.length)}; a planilha traz todos.</p>` : ''); };
  /* dia × hora: quanto mais escuro, mais remessas */
  function calor() {
    const d = A.dias.slice(-14); if (!d.length) return '<p class="fvrod">Sem horário de referência.</p>';
    const mx = Math.max(1, ...d.flatMap(o => o.h));
    return `<div class="fvcalor"><table><thead><tr><th>Dia</th>${Array.from({ length: 24 }, (_, h) => `<th>${String(h).padStart(2, '0')}</th>`).join('')}<th>Total</th></tr></thead><tbody>${d.map(o => `<tr><th>${br(o.dia)}</th>${o.h.map((v, h) => (v ? `<td><button type="button" style="background:rgba(200,16,46,${(0.12 + 0.88 * v / mx).toFixed(2)});color:${v / mx > 0.45 ? '#fff' : '#1C2733'}" data-f="${esc(JSON.stringify({ dia: o.dia, hora: h }))}" data-t="${br(o.dia)} às ${hh(h)}" title="${br(o.dia)} ${hh(h)}: ${nf(v)}">${v > 999 ? Math.round(v / 100) / 10 + 'k' : v}</button></td>` : '<td></td>')).join('')}<td class="tt">${nf(o.total)}</td></tr>`).join('')}</tbody></table></div>`;
  }
  function tempoBloco(t) {
    const mx = Math.max(1, ...t.faixas.map(f => f.total));
    return `<div class="fvtempo"><h4>${t.nome}</h4><p><span>Mediana <b>${dur(t.mediana)}</b></span><span>Média <b>${dur(t.media)}</b></span><span>Maior <b>${dur(t.maior)}</b></span><span>${nf(t.n)} com os dois horários</span></p>
      ${t.faixas.map(f => `<div><span>${f.nome}</span><i><b style="width:${(100 * f.total / mx).toFixed(2)}%">${pilha(f.t, { tempo: t.id, faixa: f.id }, t.nome + ' · ' + f.nome)}</b></i><em>${num(f.total, { tempo: t.id, faixa: f.id }, t.nome + ' · ' + f.nome)}</em></div>`).join('')}</div>`;
  }
  function dimensao(d) {
    const todos = abertos.has(d.id), itens = todos ? d.itens : d.itens.slice(0, LIMITE), mx = Math.max(1, ...d.itens.map(o => o.total));
    const linhas = itens.map(o => { const base = { dim: d.id, valor: o.chave }, n = d.nome + ': ' + o.chave; return [`<span class="fvk">${esc(o.chave)}</span>${o.extra ? `<small>${esc(o.extra)}</small>` : ''}`].concat(A.turnos.map((t, i) => num(o.t[i], Object.assign({ turno: t.id }, base), n + ' · ' + t.nome)), [num(o.criticos, Object.assign({ critico: true }, base), n + ' · ' + A.criticoNome, 'r'), num(o.total, base, n), pc(o.total, A.total), `<i class="fvmix"><u style="width:${(100 * o.total / mx).toFixed(1)}%">${A.turnos.map((t, i) => (o.t[i] ? `<s style="flex:${o.t[i]};background:${t.cor}"></s>` : '')).join('')}</u></i>`]); });
    const conc = d.grupos > 3 ? `${nf(d.k80)} de ${nf(d.grupos)} somam 80% das identificadas` : `${nf(d.grupos)} ${d.grupos === 1 ? 'grupo' : 'grupos'}`;
    return bloco(d.titulo, conc, tabela([d.nome].concat(A.turnos.map(t => esc(t.nome)), [esc(A.criticoNome), 'Total', '%', 'Peso por turno']), linhas) + (d.itens.length > LIMITE ? `<button type="button" class="fvmais" data-abrir="${d.id}">${todos ? 'Mostrar só os 15 maiores' : `Mostrar todos (${nf(d.itens.length)})`}</button>` : ''));
  }
  function desenhar() {
    if (!caixa) return;
    if (!A) { caixa.innerHTML = '<div class="fvvazio">Gere o relatório: o painel visual aparece aqui <b>sozinho</b>.</div>'; return; }
    caixa.innerHTML = `${conferido()}${cartoes()}
      ${bloco('Leitura dos números', 'calculada a partir desta consulta', `<ul class="fvtxt">${F.leitura(A).map(x => `<li>${x}</li>`).join('')}</ul>`)}
      ${semTurno()}
      ${bloco('Turno a turno', 'turno pela referência: ' + esc(A.referencia), turnoATurno())}
      ${bloco('Por hora do dia', 'hora da referência: ' + esc(A.referencia) + ' · clique nas barras', legenda() + porHora())}
      ${bloco('Por dia', '', legenda() + porDia())}
      ${bloco('Mapa de calor: dia × hora', A.dias.length > 14 ? 'os 14 dias mais recentes' : '', calor())}
      ${A.tempos.length ? bloco('Tempo entre as etapas', 'cada barra dividida pelos turnos', legenda() + `<div class="fvtempos">${A.tempos.map(tempoBloco).join('')}</div>`) : ''}
      ${A.dims.map(dimensao).join('')}
      <p class="fvrod">Os horários vêm do histórico do JMS: mostram onde o processo parou de ser registrado, não onde o pacote está fisicamente. Este painel não classifica pessoas; as listas por colaborador continuam nas abas do módulo.</p>`;
  }
  /* ---------- lista do número clicado ---------- */
  const listaSel = () => { const q = sel.busca.toUpperCase(); return F.filtrar(A, sel.f).filter(l => !q || (l.id + ' ' + Object.values(l.d).join(' ')).toUpperCase().includes(q)).sort((a, b) => (!a.quando) - (!b.quando) || a.quando.localeCompare(b.quando) || a.id.localeCompare(b.id)); };
  const valorDe = (l, k) => (k === 'id' || k === 'turno' ? l[k] : k === 'quando' ? l.quando.slice(0, 16) : l.d[k]) || '';
  function desenharGaveta() {
    if (!sel) { gaveta.innerHTML = ''; return; }
    const L = listaSel(), cols = A.colunas.filter(c => c[1] === 'id' || L.some(l => valorDe(l, c[1])));
    gaveta.innerHTML = `<div class="fvgaveta" role="dialog" aria-label="Remessas selecionadas"><header><div><h3>${esc(sel.titulo)}</h3><small>${nf(L.length)} remessa(s)</small></div><input type="search" class="fvbusca" placeholder="Buscar nesta lista" aria-label="Buscar na lista" value="${esc(sel.busca)}"><button type="button" data-acao="copiar">Copiar remessas</button><button type="button" class="x" data-acao="fechar" aria-label="Fechar">×</button></header>
      <div class="fvtb"><table><thead><tr>${cols.map(c => `<th>${c[0]}</th>`).join('')}</tr></thead><tbody>${L.slice(0, sel.limite).map(l => `<tr>${cols.map(c => `<td>${esc(valorDe(l, c[1]))}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${cols.length}">Nada com essa busca.</td></tr>`}</tbody></table>${L.length > sel.limite ? `<button type="button" class="fvmais" data-acao="mais">Mostrar mais 300 (de ${nf(L.length)})</button>` : ''}</div></div>`;
  }
  function ligar(el) {
    if (caixa === el) return;
    caixa = el; el.classList.add('fv');
    gaveta = document.createElement('div'); gaveta.className = 'fv fvg'; document.body.appendChild(gaveta);
    const clique = async e => {
      const ab = e.target.closest('[data-abrir]'); if (ab) { const k = ab.dataset.abrir; abertos.has(k) ? abertos.delete(k) : abertos.add(k); desenhar(); return; }
      const ac = e.target.closest('[data-acao]');
      if (ac) {
        if (ac.dataset.acao === 'fechar') sel = null; else if (ac.dataset.acao === 'mais') sel.limite += 300;
        else { const t = listaSel().map(l => l.id).join('\n'); try { await navigator.clipboard.writeText(t); ac.textContent = 'Copiado'; } catch (_) { ac.textContent = 'Não consegui copiar'; } return; }
        desenharGaveta(); return;
      }
      const b = e.target.closest('[data-f]'); if (b && A) { sel = { f: JSON.parse(b.dataset.f), titulo: b.dataset.t, busca: '', limite: 200 }; desenharGaveta(); }
    };
    el.addEventListener('click', clique); gaveta.addEventListener('click', clique);
    gaveta.addEventListener('input', e => { if (e.target.classList.contains('fvbusca')) { const p = e.target.selectionStart; sel.busca = e.target.value; sel.limite = 200; desenharGaveta(); const i = gaveta.querySelector('.fvbusca'); i.focus(); i.setSelectionRange(p, p); } });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && sel) { sel = null; desenharGaveta(); } });
  }
  root.FALTAVIS = {
    /** mostra a análise dentro do elemento */
    mostrar(el, modelo) { ligar(el); A = modelo ? F.analisar(modelo) : null; abertos = new Set(); sel = null; desenhar(); desenharGaveta(); return A; },
    fechar() { sel = null; if (gaveta) desenharGaveta(); }
  };
})(window);
