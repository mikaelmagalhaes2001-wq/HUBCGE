// Painel visual da causa raiz (usado por prazo.html e scsc.html). Só desenha o que o causaraiz.js calculou.
(function (root) {
  'use strict';
  const CR = root.CausaRaiz;
  const { nf, pc, dm, dur, hm } = CR.util;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
  const w = (n, max) => (max ? Math.max(n ? 1.5 : 0, 100 * n / max) : 0).toFixed(2) + '%';
  const COR_RESP = { 'SIM': 'ruim', 'EM PARTE': 'meio', 'POUCO': 'pouco', 'NÃO': 'bom', 'SEM SINAL': 'bom', 'NÃO NOS TURNOS INFORMADOS': 'pouco', 'NÃO DÁ PARA PROVAR': 'duvida', 'SEM DADO': 'duvida' };
  const ICONE = { veiculo: '🚚', pessoas: '👥', operacao: '⚙️', planejamento: '🗓️' };
  const ORDEM_P = ['veiculo', 'pessoas', 'operacao', 'planejamento'];
  const tag = f => `<span class="cr-tag" style="--c:${CR.FAM[f].cor}">${esc(CR.FAM[f].curto)}</span>`;
  const secao = (n, titulo, explica, corpo) => `<section class="cr-sec"><header><i>${n}</i><div><h3>${titulo}</h3><p>${explica}</p></div></header>${corpo}</section>`;
  const tabela = (head, linhas, vazio) => `<div class="cr-rol"><table><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${linhas.length ? linhas.join('') : `<tr><td colspan="${head.length}" class="cr-mu">${vazio}</td></tr>`}</tbody></table></div>`;

  function html(R, o) {
    const U = R.unidade, filtro = o.filtro || '';
    if (!R.total) return '<div class="cr-vazio">Nenhuma linha lida neste período.</div>';
    const maxF = Math.max(1, ...R.familias.map(f => f.n));
    const perg = ORDEM_P.map(id => R.perguntas.find(p => p.id === id)).map(p => `<article class="cr-q ${COR_RESP[p.resposta] || 'duvida'}"><span>${ICONE[p.id]} ${esc(p.pergunta)}</span><b>${esc(p.resposta)}</b><p>${esc(p.prova)}</p><em>${esc(p.confianca)}</em></article>`).join('');

    const barraTotal = R.familias.filter(f => f.n).map(f => `<button class="cr-fatia" data-fam="${f.id}" style="flex:${f.n};background:${f.cor}" title="${esc(f.nome)}: ${nf(f.n)} (${pc(f.n, R.atrasados)})"><span>${f.parte >= 0.07 ? pc(f.n, R.atrasados) : ''}</span></button>`).join('');
    const motivos = R.familias.filter(f => f.n).sort((a, b) => b.n - a.n).map(f => `<div class="cr-fam ${filtro === f.id ? 'on' : ''}"><button data-fam="${f.id}"><i style="background:${f.cor}"></i><b>${esc(f.nome)}</b><strong>${nf(f.n)}</strong><span>${pc(f.n, R.atrasados)}</span></button>
      <div class="cr-trilho"><u style="width:${w(f.n, maxF)};background:${f.cor}"></u></div>
      <ul>${f.detalhes.map(d => `<li><span>${esc(d.nome)}</span><b>${nf(d.n)}</b></li>`).join('')}</ul></div>`).join('');

    // onde o tempo se perde
    const maxE = Math.max(1, ...R.etapas.flatMap(e => [Math.abs(e.atrasados || 0), Math.abs(e.noPrazo || 0)]));
    const etapas = R.etapas.filter(e => e.nA || e.nOk).map(e => {
      const linha = (rot, v, cls) => `<div class="cr-el"><span>${rot}</span><i><u class="${cls}" style="width:${v == null ? 0 : w(Math.abs(v), maxE)}"></u></i><b>${dur(v)}</b></div>`;
      return `<div class="cr-etapa"><h4>${esc(e.nome)}</h4>${linha('Atrasados', e.atrasados, 'ruim')}${linha('No prazo', e.noPrazo, 'bom')}</div>`;
    }).join('') || '<div class="cr-mu">Sem horários suficientes.</div>';

    // mapa de janelas
    const dias = [...new Set(R.janelas.map(j => j.dia))], cortes = [...new Set(R.janelas.map(j => j.hora))].sort();
    const por = new Map(R.janelas.map(j => [j.dia + '|' + j.hora, j]));
    const celula = (d, h) => {
      const j = por.get(d + '|' + h); if (!j) return '<td class="cr-nada"></td>';
      if (!j.atrasados) return `<td><button class="cr-cel limpa" data-jan="${d}|${h}" title="${nf(j.total)} no prazo">✓</button></td>`;
      const n = filtro ? (j.fams[filtro] || 0) : j.atrasados, f = filtro || j.fam, forca = n ? Math.round(18 + 82 * Math.min(1, n / j.total)) : 0;
      return `<td><button class="cr-cel ${forca > 55 ? 'forte' : ''} ${o.janela === d + '|' + h ? 'on' : ''}" data-jan="${d}|${h}" style="background:color-mix(in srgb, ${CR.FAM[f].cor} ${forca}%, #fff)" title="${nf(j.atrasados)} de ${nf(j.total)} atrasados · pesa mais: ${esc(CR.FAM[j.fam].curto)}"><b>${n ? nf(n) : '·'}</b><small>${n ? pc(n, j.total) : ''}</small></button></td>`;
    };
    const mapa = `<div class="cr-rol"><table class="cr-mapa"><thead><tr><th>Corte</th>${dias.map(d => `<th>${dm(d)}</th>`).join('')}</tr></thead><tbody>${cortes.map(h => `<tr><th>${h}</th>${dias.map(d => celula(d, h)).join('')}</tr>`).join('')}</tbody></table></div>
      <p class="cr-leg">${R.familias.filter(f => f.n).map(f => `<span><i style="background:${f.cor}"></i>${esc(f.curto)}</span>`).join('')}<span>cor = causa que mais pesa · mais forte = maior parte da janela perdida · ✓ = nada perdido</span></p>`;
    let detalheJanela = '<div class="cr-mu">Clique numa janela do mapa para ver o que aconteceu nela.</div>';
    const J = o.janela && por.get(o.janela);
    if (J) {
      const ex = R.linhas.filter(x => x.corte != null && CR.util.dia(x.corte) === J.dia && hm(x.corte) === J.hora && (!filtro || x.fam === filtro));
      detalheJanela = `<div class="cr-jan"><h4>Corte de ${dm(J.dia)} às ${J.hora}: ${nf(J.atrasados)} de ${nf(J.total)} ${U} perderam (${pc(J.atrasados, J.total)})</h4>
        <div class="cr-chips">${Object.entries(J.fams).sort((a, b) => b[1] - a[1]).map(([f, n]) => `${tag(f)}<b>${nf(n)}</b>`).join('')}</div>
        <p><b>Destinos:</b> ${esc(J.destinos.map(d => `${d[0]} (${d[1]})`).join(' · ') || '—')}${J.viagens.length ? ' &nbsp; <b>Veículos que chegaram tarde:</b> ' + esc(J.viagens.map(v => `${v[0]} (${v[1]})`).join(' · ')) : ''}</p>
        ${tabela(['Pedido / remessa', 'Motivo', 'Veículo de chegada', 'Chegou (plano)', 'Descarga', 'Saiu', 'Destino'], ex.slice(0, 100).map(x => `<tr><td><b>${esc(x.id)}</b></td><td>${tag(x.fam)} ${esc(CR.DETALHE[x.cod] || x.cod)}</td><td>${esc(x.viagemCheg || '—')}</td><td>${CR.util.dia(x.cheg) ? dm(CR.util.dia(x.cheg)) + ' ' + hm(x.cheg) : '—'} <small>(${x.plan != null ? hm(x.plan) : '—'})</small></td><td>${x.pronto != null ? dm(CR.util.dia(x.pronto)) + ' ' + hm(x.pronto) : '—'}</td><td>${x.saida != null ? dm(CR.util.dia(x.saida)) + ' ' + hm(x.saida) : '—'}</td><td>${esc(x.destino)}</td></tr>`), 'Nada com este filtro.')}${ex.length > 100 ? `<p class="cr-mu">Mostrando 100 de ${nf(ex.length)}; a planilha traz tudo.</p>` : ''}</div>`;
    }

    // hora a hora
    const maxH = Math.max(1, ...R.horas.flatMap(h => [h.chegou, h.expediu, h.atrasou]));
    const horas = `<div class="cr-horas">${R.horas.map(h => `<div title="${String(h.h).padStart(2, '0')}h · descarregou ${nf(h.chegou)} · expediu ${nf(h.expediu)} · corte perdido ${nf(h.atrasou)}"><i><u class="a" style="height:${w(h.chegou, maxH)}"></u><u class="b" style="height:${w(h.expediu, maxH)}"></u><u class="c" style="height:${w(h.atrasou, maxH)}"></u></i><span>${String(h.h).padStart(2, '0')}</span></div>`).join('')}</div>
      <p class="cr-leg"><span><i style="background:#94A3B8"></i>ficou pronto (descarga)</span><span><i style="background:#1E2A38"></i>expedido</span><span><i style="background:#C8102E"></i>corte perdido nesta hora</span></p>`;

    // diagnóstico + turnos + quadro
    const maxD = Math.max(1, ...R.diags.map(d => d.n));
    const diags = R.diags.map(d => `<div class="cr-diag"><div><b>${esc(d.nome)}</b><strong>${nf(d.n)}</strong></div><div class="cr-trilho"><u style="width:${w(d.n, maxD)};background:${d.cor}"></u></div><p>${esc(d.leitura)}</p></div>`).join('');
    const maxT = Math.max(1, ...R.turnos.map(t => t.n));
    const turnos = R.turnos.map(t => `<div class="cr-turno"><b class="${t.turno}">${t.turno}</b><i>${CR.ORDEM.filter(f => t.fams[f]).map(f => `<u style="width:${w(t.fams[f], maxT)};background:${CR.FAM[f].cor}" title="${esc(CR.FAM[f].curto)}: ${nf(t.fams[f])}"></u>`).join('')}</i><strong>${nf(t.n)}</strong></div>`).join('');
    const quadro = R.celulas.length ? tabela(['Dia', 'Turno', U[0].toUpperCase() + U.slice(1) + ' em lote atrasado', 'Em pico', 'Quadro previsto', 'Presentes', 'Conclusão'], R.celulas.slice().sort((a, b) => a.chave.localeCompare(b.chave)).map(c =>
      `<tr><td>${dm(c.dia)}</td><td><b class="cr-t ${c.turno}">${c.turno}</b></td><td><b>${nf(c.n)}</b></td><td>${nf(c.pico)}</td><td><input type="number" min="0" data-q="${c.chave}" data-campo="previsto" value="${esc(c.previsto)}" aria-label="Quadro previsto ${dm(c.dia)} ${c.turno}"></td><td><input type="number" min="0" data-q="${c.chave}" data-campo="presente" value="${esc(c.presente)}" aria-label="Presentes ${dm(c.dia)} ${c.turno}"></td><td>${!c.informado ? '<span class="cr-mu">preencha para concluir</span>' : c.falta ? '<b class="cr-neg">Faltou gente</b>' : '<b class="cr-pos">Quadro completo: não foi falta de gente</b>'}</td></tr>`), '')
      : '<div class="cr-mu">Nenhum lote inteiro atrasou por motivo interno, então não há turno para conferir o quadro.</div>';

    const O = R.ofensores;
    const vc = tabela(['Viagem', 'Linha / origem', 'Chegada atrasada', 'Saída na origem', 'Onde perdeu o tempo', U[0].toUpperCase() + U.slice(1)], O.viagensAtraso.slice(0, 25).map(v => `<tr><td><b>${esc(v.id)}</b></td><td>${esc(v.rota || v.origem)}</td><td><b class="cr-neg">+${dur(v.atrasoCheg)}</b></td><td>${v.saidaOrigem == null ? '—' : (v.saidaOrigem > 0 ? '+' : '') + dur(v.saidaOrigem)}</td><td>${esc(v.fase || '—')}</td><td><b>${nf(v.n)}</b></td></tr>`), 'Nenhum veículo atrasado explicou perdas.');
    const lst = (itens, extra) => { const m = Math.max(1, ...itens.map(i => i.n)); return itens.slice(0, 10).map(i => `<div class="cr-rank"><span title="${esc(i.id)}">${esc(i.id)}</span><i><u style="width:${w(i.n, m)};background:${CR.FAM[i.fam || 'saida'].cor}"></u></i><b>${nf(i.n)}${extra ? extra(i) : ''}</b></div>`).join('') || '<div class="cr-mu">Nada.</div>'; };

    const acoes = R.acoes.slice(0, 7).map((a, i) => `<li style="--c:${a.cor}"><i>${i + 1}</i><div><b>${esc(a.oque)}</b><p>${esc(a.onde || '')}</p><em>${esc(a.quem)} · resolve até ${nf(a.n)} ${U} (${pc(a.n, R.atrasados)})</em></div></li>`).join('');

    return `${R.temOk ? '' : '<div class="cr-aviso">Os pedidos no prazo não foram lidos: escolha <b>“Todas as linhas”</b> para medir falha pontual, janela curta e comparar os tempos.</div>'}
      ${o.aviso ? `<div class="cr-aviso">${esc(o.aviso)}</div>` : ''}
      <div class="cr-hero" style="--c:${R.raiz.cor}"><div class="cr-num"><b>${R.atrasados ? pc(R.raiz.n, R.atrasados) : '—'}</b><span>dos atrasados</span></div>
        <div class="cr-txt"><small>CAUSA RAIZ · ${esc(R.raiz.area || '')}</small><h2>${esc(R.raiz.titulo)}</h2><ol>${R.raiz.cadeia.map(c => `<li>${esc(c)}</li>`).join('')}</ol><em>${esc(R.raiz.confianca)}</em></div></div>
      <div class="cr-qs">${perg}</div>
      ${secao(1, 'Para onde foram os atrasos', 'Cada atraso entra em um único grupo. Clique num grupo para filtrar o mapa de janelas.', `<div class="cr-barra">${barraTotal}</div><div class="cr-fams">${motivos}</div>`)}
      ${secao(2, 'O que fazer primeiro', 'Do maior impacto para o menor, com onde agir.', `<ol class="cr-acoes">${acoes || '<li class="cr-mu">Sem ações.</li>'}</ol>`)}
      ${secao(3, 'Janelas perdidas' + (filtro ? ` · só ${esc(CR.FAM[filtro].curto)} <button class="cr-limpar" data-fam="">limpar filtro</button>` : ''), 'Linha = horário de corte, coluna = dia. O número é quanto perdeu aquela janela.', mapa + detalheJanela)}
      ${secao(4, 'Onde o tempo se perde', 'Tempo típico (mediana) de cada etapa: quem atrasou comparado com quem saiu no prazo. A maior diferença mostra o gargalo.', `<div class="cr-etapas">${etapas}</div>`)}
      <div class="cr-duo">${secao(5, 'Dentro do SC: que tipo de falha', 'Compara cada atraso com o resto do mesmo veículo de chegada na mesma janela.', diags)}
      ${secao(6, 'Turno do evento', 'Turno em que aconteceu o fato que explica o atraso (T1 06–14, T2 14–22h20, T3 noite).', turnos + horas)}</div>
      ${secao(7, 'Foi falta de gente? Confirme com o quadro do turno', 'O JMS não tem presença. Preencha o previsto e os presentes dos turnos abaixo: o painel recalcula na hora e guarda neste computador.', quadro)}
      ${secao(8, 'Veículos que trouxeram atraso', 'Tinham plano para chegar a tempo, atrasaram e tiraram o tempo de processar.', vc)}
      <div class="cr-tres">${secao(9, 'Linhas de chegada', 'Onde o atraso se concentra.', lst(O.rotas))}${secao(10, 'Destinos mais atingidos', 'Para onde ia o que atrasou.', lst(O.destinos, i => i.total ? ` <small>${pc(i.n, i.total)}</small>` : ''))}${secao(11, 'Saídas que partiram tarde', 'Carga pronta a tempo, caminhão não.', lst(O.saidas.map(s => ({ id: s.id + ' → ' + s.destino, n: s.n, fam: 'saida' }))))}</div>`;
  }

  /** opt: { base: CausaRaiz.analisar(linhas, ...) é refeito aqui; linhas, unidade, tolMin, aviso, chave, aoMudar(R) } */
  async function montar(el, opt) {
    const estado = { filtro: '', janela: '' };
    let quadro = {};
    try { quadro = ((await chrome.storage.local.get('quadroTurno')).quadroTurno) || {}; } catch (_) {}
    const calc = () => CR.analisar(opt.linhas, { unidade: opt.unidade, tolMin: opt.tolMin, quadro });
    let R = calc();
    const desenhar = () => { el.innerHTML = html(R, { filtro: estado.filtro, janela: estado.janela, aviso: opt.aviso }); };
    el.onclick = e => {
      const f = e.target.closest('[data-fam]'), j = e.target.closest('[data-jan]');
      if (f) { estado.filtro = estado.filtro === f.dataset.fam ? '' : f.dataset.fam; desenhar(); }
      else if (j) { estado.janela = estado.janela === j.dataset.jan ? '' : j.dataset.jan; desenhar(); }
    };
    el.onchange = e => {
      const i = e.target.closest('input[data-q]'); if (!i) return;
      const k = i.dataset.q; quadro[k] = quadro[k] || {}; quadro[k][i.dataset.campo] = i.value;
      try { chrome.storage.local.set({ quadroTurno: quadro }); } catch (_) {}
      const prox = i.dataset.campo; R = calc(); const y = el.scrollTop; desenhar(); el.scrollTop = y;
      if (prox === 'previsto') { const n = el.querySelector(`input[data-q="${CSS.escape(k)}"][data-campo="presente"]`); if (n) n.focus({ preventScroll: true }); }
      if (opt.aoMudar) opt.aoMudar(R);
    };
    desenhar();
    return { get resultado() { return R; }, redesenhar: desenhar };
  }

  root.CausaDash = { montar, html };
})(typeof self !== 'undefined' ? self : globalThis);
