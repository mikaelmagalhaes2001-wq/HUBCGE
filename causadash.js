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

  // ------------------------------------------------------------------ janela a janela, FIFO e equipe (janela.js)
  const COR_FINAL = { VEICULO: '#C8102E', PLANO_DEPOIS: '#7C4DFF', PLANO_CURTO: '#9F7AEA', SEM_VIAGEM: '#7C4DFF', FIFO_DESCARGA: '#B45309', DESCARGA_PARADA: '#B45309', FILA: '#E8930C', POUCOS: '#E8930C', ESPERA: '#E8930C', DESCARGA_LENTA: '#E8930C', PATIO: '#E8930C', FIFO_PISO: '#2563EB', LOTE_PICO: '#1D6FA5', LOTE_NORMAL: '#1D6FA5', LOTE_PONTUAL: '#1D6FA5', INTERNO: '#1D6FA5', SAIDA: '#0F766E', DADOS: '#94A3B8' };
  const dh = t => (t == null ? '—' : dm(CR.util.dia(t)) + ' ' + hm(t));
  const inteiro = v => (v == null ? '—' : nf(Math.round(v)));
  const num = (v, rot, cls) => `<div class="cr-n ${cls || ''}"><b>${v}</b><span>${rot}</span></div>`;

  function motivosFinais(D, atrasados, U) {
    const max = Math.max(1, ...D.finais.map(f => f.n));
    return `<div class="cr-finais">${D.finais.map(f => `<div class="cr-final" style="--c:${COR_FINAL[f.id]}"><div class="cr-ft"><b>${esc(f.nome)}</b><strong>${nf(f.n)}</strong><span>${pc(f.n, atrasados)}</span></div>
      <div class="cr-trilho"><u style="width:${w(f.n, max)};background:${COR_FINAL[f.id]}"></u></div>
      <p><em class="cr-prova ${f.prova === 'comprovado' ? 'sim' : ''}">${esc(f.prova)}</em> ${esc(f.quem)} · ${esc(f.acao)}</p></div>`).join('')}</div>`;
  }

  function cartaoJanela(J, D, U, aberta) {
    const m = J.motivos[0], C = J.conclusao;
    const k = D.capacidade ? D.capacidade.janelas.find(x => x.corte === J.corte) : null;
    const real = k && k.principal ? `<div class="cr-conc"><b>Motivo real pelo ritmo</b><p>${esc(k.texto)}</p>${['descarga', 'interno'].map(p => (k.pessoas && k.pessoas[p] && (p === 'descarga' ? k.fam.patio : k.fam.interno) && k.pessoas[p].total != null ? `<p><b>Pessoas para vencer (${p === 'descarga' ? 'descarga' : 'processo interno'}):</b> ${esc(root.Capacidade.textoPessoas(k.pessoas[p]))}.</p>` : '')).join('')}</div>` : '';
    const tabelaComp = J.noPrazo ? tabela(['O que foi medido (valor do meio do grupo)', `No prazo (${nf(J.noPrazo)})`, `Fora do prazo (${nf(J.atrasados)})`], root.Janela.METRICAS.filter(([k]) => J.ok[k] != null || J.fora[k] != null).map(([k, nome, t]) => `<tr><td>${nome}</td><td><b class="cr-pos">${root.Janela.formato(J.ok[k], t)}</b></td><td><b class="cr-neg">${root.Janela.formato(J.fora[k], t)}</b></td></tr>`), 'Sem horários para comparar.') : '';
    const maxM = Math.max(1, ...J.motivos.map(x => x.n));
    const mot = J.motivos.map(x => `<div class="cr-rank larga"><span title="${esc(x.nome)}">${esc(x.nome)}</span><i><u style="width:${w(x.n, maxM)};background:${COR_FINAL[x.id]}"></u></i><b>${nf(x.n)} <small>${pc(x.n, J.atrasados)} · ${esc(x.prova)}</small></b></div>`).join('');
    const bloco = (t, v) => (v ? `<div class="cr-conc"><b>${t}</b><p>${esc(v)}</p></div>` : '');
    const sem = s => { const t = String(s || '').replace(/^(O que decidiu a janela|O que garantiu o prazo|FIFO de descarga|Equipe nas 6 h antes do corte): /, ''); return t.charAt(0).toUpperCase() + t.slice(1); };
    return `<details class="cr-jc" data-aberta="${J.corte}" ${aberta ? 'open' : ''}><summary><b class="cr-quando">${dm(J.dia)} · corte ${J.hora}</b><span class="cr-perdeu"><b>${nf(J.atrasados)}</b> de ${nf(J.total)} ${U} perderam (${pc(J.atrasados, J.total)})</span><span class="cr-tag" style="--c:${COR_FINAL[m.id]}">${esc(m.nome)}</span></summary>
      <div class="cr-jcorpo">
        <div class="cr-veredito" style="--c:${COR_FINAL[m.id]}"><b>Por que perdeu</b><p>${esc(m.nome)}: ${nf(m.n)} de ${nf(J.atrasados)} (${pc(m.n, J.atrasados)}). ${esc(sem(C.decidiu))}</p><p><b>O que fazer:</b> ${esc(C.acao)}</p></div>
        ${real}
        ${tabelaComp || `<p class="cr-mu">${esc(C.comparacao)}</p>`}
        ${bloco('O que permitiu cumprir (quem saiu no prazo)', sem(C.aderencia))}
        <div class="cr-conc"><b>Motivos das perdas desta janela</b>${mot}</div>
        ${bloco('FIFO', C.fifo)}
        ${bloco('Equipe e paradas antes do corte', sem(C.equipe))}
        ${bloco('Destinos', J.destinos.map(d => `${d.destino}: ${nf(d.fora)} fora e ${nf(d.noPrazo)} no prazo`).join(' · '))}
      </div></details>`;
  }

  function secaoDescarga(D, U) {
    const F = D.fifo;
    if (!F) return '<div class="cr-mu">A operação não foi lida: marque “Ler a operação do SC” para ter o FIFO de descarga, veículo por veículo.</div>';
    const piores = F.veiculos.filter(v => v.nSemMotivo).sort((a, b) => b.pkSalvaveis - a.pkSalvaveis || b.pkAtrasados - a.pkAtrasados || b.ganho - a.ganho);
    return `<div class="cr-ns">${num(nf(F.medidos), 'veículos com descarga medida')}${num(nf(F.furados), `passados na frente sem motivo (${F.parteFurados == null ? '—' : Math.round(F.parteFurados * 100) + '%'})`, F.furados ? 'ruim' : '')}${num(dur(F.esperaNaVez), 'espera de quem foi atendido na vez', 'bom')}${num(dur(F.esperaFurados), 'espera de quem foi passado na frente', 'ruim')}${num(nf(F.pkEmFurados), `${U} fora do prazo que vieram nesses veículos`)}${num(nf(F.pkSalvaveis), 'teriam sido descarregados antes do corte na ordem certa (estimativa)', F.pkSalvaveis ? 'ruim' : '')}</div>
      <p class="cr-mu">Chegada → deslacre: <b>${dur(F.chegadaDeslacre)}</b> · deslacre → 1º bipe: <b>${dur(F.deslacreInicio)}</b> · descarga (95% bipado): <b>${dur(F.duracao)}</b> · 9 em cada 10 veículos esperaram até <b>${dur(F.esperaP90)}</b> · descargas simultâneas já alcançadas: <b>${inteiro(F.capacidade)}</b>${F.aguardando ? ` · <b>${nf(F.aguardando)}</b> ainda esperando no fim da leitura` : ''}${F.justificados ? ` · ${nf(F.justificados)} passados na frente com motivo (o outro tinha corte mais cedo)` : ''}</p>
      ${tabela(['Turno da chegada', 'Veículos', 'Passados na frente sem motivo', 'Espera até descarregar', 'Chegada → deslacre', 'Duração da descarga'], F.porTurno.filter(t => t.veiculos).map(t => `<tr><td><b class="cr-t ${t.turno}">${t.turno}</b></td><td>${nf(t.veiculos)}</td><td><b>${nf(t.furados)}</b> <small>${t.parte == null ? '' : Math.round(t.parte * 100) + '%'}</small></td><td>${dur(t.espera)}</td><td>${dur(t.deslacre)}</td><td>${dur(t.duracao)}</td></tr>`), 'Sem veículos.')}
      <h4 class="cr-h4">Veículos prejudicados (primeiro os que mais custaram janela)</h4>
      ${tabela(['Veículo', 'Chegou', 'Deslacrado', 'Começou a descarregar', 'Esperou', 'Passaram na frente', 'Quem passou primeiro', 'Minutos perdidos', U[0].toUpperCase() + U.slice(1) + ' fora', 'Fariam a janela'], piores.slice(0, 25).map(v => { const b = v.furaram.find(x => x.motivo !== 'corte mais cedo') || v.furaram[0]; return `<tr><td><b>${esc(v.id)}</b><br><small>${esc(v.nome)}</small></td><td>${dh(v.chegada)}</td><td>${dh(v.deslacre)}${v.presoNoLacre ? `<br><small class="cr-neg">${dur(v.esperaDeslacre)} lacrado</small>` : ''}</td><td>${v.inicio == null ? '<b class="cr-neg">ainda esperando</b>' : dh(v.inicio)}</td><td><b>${dur(v.espera)}</b></td><td>${nf(v.nSemMotivo)}</td><td>${esc(b.id)}<br><small>chegou ${dh(b.chegada)} · começou ${hm(b.inicio)}</small></td><td><b class="cr-neg">${dur(v.ganho)}</b></td><td>${nf(v.pkAtrasados)}</td><td><b>${nf(v.pkSalvaveis)}</b></td></tr>`; }), 'Nenhum veículo foi passado na frente sem motivo.')}
      ${piores.length > 25 ? `<p class="cr-mu">Mostrando 25 de ${nf(piores.length)}; a planilha traz todos os veículos e quem passou na frente de cada um.</p>` : ''}`;
  }

  function secaoPiso(D, U) {
    const P = D.piso;
    if (!P.comparaveis) return '<div class="cr-mu">Não há pedidos descarregados antes do corte com um grupo no prazo para comparar.</div>';
    return `<div class="cr-ns">${num(nf(P.furados), `${U} já tinham passado pela descarga antes do corte e ficaram, enquanto um grupo descarregado 30 min ou mais depois saiu no prazo`, P.furados ? 'ruim' : 'bom')}${num(Math.round((P.parte || 0) * 100) + '%', `das ${nf(P.comparaveis)} perdas com descarga antes do corte`)}${num(dur(P.antecedencia), 'antes do corte eles já estavam descarregados (meio do grupo)')}</div>
      ${P.furados ? tabela(['Destino', 'Passados para trás', 'De quantos comparáveis', 'Descarregados antes do corte', 'Da descarga até sair'], P.porDestino.slice(0, 15).map(d => `<tr><td><b>${esc(d.destino)}</b></td><td><b class="cr-neg">${nf(d.n)}</b></td><td>${nf(d.comparaveis)}</td><td>${dur(d.antecedencia)}</td><td>${dur(d.espera)}</td></tr>`), '') : ''}`;
  }

  function secaoEquipe(D) {
    const E = D.equipe;
    if (!E) return '<div class="cr-mu">A operação não foi lida: sem ela não há aparelhos por hora nem paradas.</div>';
    const maxA = Math.max(1, ...E.horas.map(h => h.aparelhosDesc || 0)), maxV = Math.max(1, ...E.horas.map(h => h.fila));
    const barras = `<div class="cr-rol"><div class="cr-eq" style="grid-template-columns:repeat(${E.horas.length},minmax(26px,1fr))">${E.horas.map(h => `<div class="${h.poucosDesc ? 'pouco' : ''}" title="${dh(h.t)} · ${h.aparelhosDesc == null ? 'não lida' : h.aparelhosDesc + ' aparelhos na descarga'} · ${h.aparelhosCarga == null ? '—' : h.aparelhosCarga} no carregamento · ${h.fila} veículo(s) na fila · ${inteiro(h.bipesDesc)} bipes de descarga"><small>${h.aparelhosDesc == null ? '?' : h.aparelhosDesc}</small><i><u class="a" style="height:${w(h.aparelhosDesc || 0, maxA)}"></u><u class="f" style="height:${w(h.fila, maxV)}"></u></i><small class="vf">${h.fila || ''}</small><span>${String(h.hora).padStart(2, '0')}</span><span class="d">${h.hora === 0 || h === E.horas[0] ? dm(CR.util.dia(h.t)) : '&nbsp;'}</span></div>`).join('')}</div></div>
      <p class="cr-leg"><span><i style="background:#1E2A38"></i>aparelhos na descarga (número em cima)</span><span><i style="background:#C8102E"></i>veículos esperando (número embaixo)</span><span><i style="background:#FFF3B0;border:1px solid #D5DCE5"></i>hora com fila e menos coletores que o normal</span></p>`;
    return `<div class="cr-ns">${num(inteiro(E.tipicoDesc), 'aparelhos na descarga numa hora normal com fila')}${num(inteiro(E.tipicoCarga), 'aparelhos no carregamento num momento normal (amostra de 10 min por hora)')}${num(nf(E.horas.filter(h => h.poucosDesc).length), 'horas com fila e poucos coletores', E.horas.some(h => h.poucosDesc) ? 'ruim' : 'bom')}${num(E.minParado ? dur(E.minParado) : '0min', `sem nenhum bipe de descarga com veículo esperando (${E.paradas.length} parada(s), ${E.paradasTroca} em troca de turno)`, E.minParado ? 'ruim' : 'bom')}</div>
      ${barras}
      ${tabela(['Turno', 'Horas lidas', 'Aparelhos na descarga', 'Bipes por aparelho/hora', 'Aparelhos no carregamento (amostra)', 'Veículos na fila', 'Horas com poucos coletores', 'Tempo parado com fila'], E.porTurno.filter(t => t.horas).map(t => `<tr><td><b class="cr-t ${t.turno}">${t.turno}</b></td><td>${t.horas}</td><td><b>${inteiro(t.aparelhosDesc)}</b></td><td>${inteiro(t.porAparelho)}</td><td>${inteiro(t.aparelhosCarga)}</td><td>${t.fila == null ? '—' : String(Math.round(t.fila * 10) / 10).replace('.', ',')}</td><td>${t.horasPoucos}</td><td>${t.minParado ? dur(t.minParado) : '—'}</td></tr>`), 'Sem horas.')}
      ${E.paradas.length ? '<h4 class="cr-h4">Paradas de descarga com veículo esperando</h4>' + tabela(['De', 'Até', 'Duração', 'Turno', 'Troca de turno', 'Veículos esperando'], E.paradas.slice().sort((a, b) => b.min - a.min).slice(0, 15).map(p => `<tr><td>${dh(p.de)}</td><td>${dh(p.ate)}</td><td><b class="cr-neg">${dur(p.min)}</b></td><td>${p.turno}</td><td>${p.trocaTurno ? 'Sim' : 'Não'}</td><td>${p.veiculos}</td></tr>`), '') : ''}
      <p class="cr-mu">Coletor não é pessoa: um coletor pode ser dividido e há trabalho sem coletor. Gente só se afirma pelo quadro informado na seção de pessoas.</p>`;
  }

  // ------------------------------------------------------------------ taxa conferida e quanto dá para confiar
  function secaoCerteza(D, T, U) {
    const C = D.dossie.certeza;
    const taxa = T ? `<div class="cr-ns">${num(T.taxa == null ? '—' : (100 * T.taxa).toFixed(2).replace('.', ',') + '%', 'taxa de expedição no prazo')}${num(nf(T.total), 'processados no relatório')}${num(nf(T.noPrazo), 'no prazo', 'bom')}${num(nf(T.fora), 'fora do prazo', 'ruim')}${num(nf(T.semRota || 0), 'sem rota')}</div>
      ${tabela(['Conferência', 'Número', 'Resultado'], (T.conferencia || []).map(c => `<tr><td>${esc(c[0])}</td><td><b>${typeof c[1] === 'number' ? nf(c[1]) : esc(c[1])}</b></td><td class="${/^(NÃO|ATENÇÃO)/.test(c[2]) ? 'cr-neg' : ''}">${esc(c[2])}</td></tr>`), '')}` : '';
    return taxa + `<div class="cr-ns">${num(C.nivel, 'nível de certeza dos motivos', C.nivel === 'ALTA' ? 'bom' : C.nivel === 'BAIXA' ? 'ruim' : '')}${num(pc(C.comprovado, C.n), `${nf(C.comprovado)} ${U} com motivo provado pelos horários`, 'bom')}${num(pc(C.indicio, C.n), `${nf(C.indicio)} são indício: falta confirmar`)}${num(pc(C.semDado, C.n), `${nf(C.semDado)} sem dado`, C.semDado ? 'ruim' : '')}</div>
      ${tabela(['Dado disponível nas perdas', 'Quantas', '%'], C.campos.map(c => `<tr><td>${esc(c.nome)}</td><td><b>${nf(c.n)}</b> de ${nf(c.total)}</td><td>${pc(c.n, c.total)}</td></tr>`), '')}
      ${C.avisos.map(a => `<div class="cr-aviso">${esc(a)}</div>`).join('')}`;
  }

  // ------------------------------------------------------------------ viagem por viagem
  function cartaoViagem(v, U, aberta) {
    const m = v.principal;
    const linhaT = (rot, a, b) => (a == null && b == null ? '' : `<tr><td>${rot}</td><td><b class="cr-neg">${dur(a)}</b></td><td><b class="cr-pos">${dur(b)}</b></td></tr>`);
    const tempos = linhaT('Chegada → descarga', v.tFora.chegadaDescarga, v.tOk.chegadaDescarga) + linhaT('Descarga → bipe de saída', v.tFora.descargaBipe, v.tOk.descargaBipe) + linhaT('Bipe → caminhão sair', v.tFora.bipeSaida, v.tOk.bipeSaida) + linhaT('Total no CGE', v.tFora.total, v.tOk.total);
    return `<details class="cr-jc cr-vg" data-aberta="v:${esc(v.id)}" ${aberta ? 'open' : ''}><summary><b class="cr-quando">${esc(v.id)}</b><small>${esc(v.linha || v.origem)}</small><span class="cr-perdeu"><b>${nf(v.atrasados)}</b> fora de ${nf(v.total)} ${U}</span><span class="cr-tag" style="--c:${COR_FINAL[m.id]}">${esc(m.nome)}</span></summary>
      <div class="cr-jcorpo">
        <div class="cr-veredito" style="--c:${COR_FINAL[m.id]}"><b>O que aconteceu</b><p>${esc(v.veredito)}</p><p><b>Responsável:</b> ${esc(v.responsavel)} · <b>Certeza:</b> ${esc(v.certeza)}${v.falta.length ? ` · <b>Falta confirmar:</b> ${esc(v.falta.join('; '))}` : ''}</p></div>
        <div class="cr-conc"><b>O que deu certo com quem passou no horário</b><p>${esc(v.deuCerto.texto)}</p></div>
        <div class="cr-conc"><b>A viagem em ordem</b><ol class="cr-fatos">${v.fatos.map(f => `<li>${esc(f)}</li>`).join('')}</ol></div>
        ${v.porEtapa && v.porEtapa.length ? `<div class="cr-conc"><b>Cada pacote desta viagem: em que etapa ficou preso</b>${v.porEtapa.map(e => `<p><b>${nf(e.n)}</b> (${pc(e.n, v.atrasados)}): ${esc(e.nome)}${e.excesso ? ` · ${dur(e.excesso)} a mais que quem cumpriu` : ''}</p>`).join('')}</div>` : ''}
        ${tempos ? tabela(['Tempo (valor do meio)', 'Quem perdeu', 'Quem cumpriu nesta viagem'], [tempos], '') : ''}
        <div class="cr-conc"><b>Cada motivo desta viagem</b>${v.motivos.map(x => `<p><em class="cr-prova ${x.prova === 'comprovado' ? 'sim' : ''}">${esc(x.prova)}</em> <b>${nf(x.n)}</b> (${pc(x.n, v.atrasados)}): ${esc(x.frase)}.</p>`).join('')}</div>
      </div></details>`;
  }
  function secaoViagens(D, U, o) {
    const l = D.dossie.viagens, MAX = o.todasViagens ? Math.min(l.length, 400) : 15;
    return (l.slice(0, MAX).map((v, i) => cartaoViagem(v, U, o.abertas ? o.abertas.has('v:' + v.id) : i === 0)).join('') || '<div class="cr-mu">Nenhuma viagem com perda.</div>')
      + (l.length > MAX && !o.todasViagens ? `<button class="cr-mais" data-mais="v">Mostrar mais viagens (são ${nf(l.length)})</button>` : '') + (l.length > MAX && o.todasViagens ? `<p class="cr-mu">Mostrando ${nf(MAX)} de ${nf(l.length)}; a planilha traz todas.</p>` : '');
  }
  function secaoPlano(D, U) {
    const P = D.dossie.plano;
    if (!P.grupos.length) return '<div class="cr-mu">Nenhuma perda por falta de tempo no planejamento.</div>';
    return `<div class="cr-ns">${num(dur(P.minimo), 'processamento de referência (chegada → saída)')}${num(dur(P.meio), 'metade de quem cumpriu leva até')}${num(dur(P.lentos), '9 em cada 10 que cumpriram levam até')}${num(nf(P.depois), `${U}: chegada planejada depois do corte (comprovado)`, P.depois ? 'ruim' : '')}${num(nf(P.curto), `${U}: plano com menos tempo que a referência (indício)`)}</div>
      <p class="cr-mu">A referência é o tempo em que 1 em cada 10 volumes que cumpriram foi da chegada à saída, medido em ${nf(P.amostra)} no prazo. Quando alguém da mesma linha cumpriu com o mesmo plano, a linha avisa.</p>
      ${tabela(['Linha', 'Corte', 'Chegada planejada', U[0].toUpperCase() + U.slice(1), 'Por que não dava tempo'], P.grupos.slice(0, 20).map(g => `<tr><td><b>${esc(g.linha)}</b><br><small>${esc(g.destinos.map(d => d[0]).join(', '))}</small></td><td>${g.corte}</td><td>${g.planejada}</td><td><b>${nf(g.n)}</b></td><td class="cr-txtlongo">${esc(g.explica)}</td></tr>`), '')}${P.grupos.length > 20 ? `<p class="cr-mu">Mostrando 20 de ${nf(P.grupos.length)}.</p>` : ''}`;
  }
  function secaoParados(D, U) {
    const P = D.dossie.parados;
    if (!P.total) return '<div class="cr-mu">Nenhuma perda ficou mais de 24 horas no CGE.</div>';
    return `<div class="cr-ns">${num(nf(P.total), `${U} fora do prazo ficaram mais de 24 h no CGE (${Math.round(100 * P.parte)}% das perdas)`, 'ruim')}</div>
      ${tabela(['Por que ficou', U[0].toUpperCase() + U.slice(1), 'Tempo típico', 'O que os registros mostram', 'O caso mais longo'], P.grupos.map(g => `<tr><td><b>${esc(g.nome)}</b></td><td><b class="cr-neg">${nf(g.n)}</b></td><td>${Math.round(g.horas)} h</td><td>${esc(g.leitura)}<br><small>${esc(g.destinos.map(d => `${d[0]} (${nf(d[1])})`).join(', '))}</small></td><td><b>${esc(g.exemplo.id)}</b><br><small>${esc(g.exemplo.paradoTexto)}</small></td></tr>`), '')}`;
  }
  function secaoTrajeto(D, U) {
    const l = D.dossie.trajetos.filter(t => t.fora).slice(0, 20);
    const par = (a, b) => `<b class="cr-neg">${dur(a)}</b><br><small class="cr-pos">${dur(b)}</small>`;
    return tabela(['Trajeto (origem → CGE → destino)', U[0].toUpperCase() + U.slice(1), 'Fora do prazo', 'Pacotes', 'Viagens (chegada / saída)', 'Chegada → descarga', 'Descarga → bipe', 'Total no CGE'], l.map(t => `<tr><td><b>${esc(t.origem)}</b> → <b>${esc(t.destino)}</b></td><td>${nf(t.total)}</td><td><b class="cr-neg">${nf(t.fora)}</b></td><td>${nf(t.pacotes)}</td><td>${nf(t.viagensChegada)} / ${nf(t.viagensSaida)}</td><td>${par(t.tFora.chegadaDescarga, t.tOk.chegadaDescarga)}</td><td>${par(t.tFora.descargaBipe, t.tOk.descargaBipe)}</td><td>${par(t.tFora.total, t.tOk.total)}</td></tr>`), 'Sem perdas.')
      + '<p class="cr-mu">Em cada tempo: em cima quem perdeu, embaixo quem cumpriu (valor do meio). A planilha traz o trajeto volume a volume.</p>';
  }
  // ------------------------------------------------------------------ motivo real, pessoas por processo e tempo por pacote
  const Cap = () => root.Capacidade;
  const virg = (v, c) => (v == null || !isFinite(v) ? '—' : v.toFixed(c == null ? 1 : c).replace('.', ','));
  const nomeTurno = chave => `${dm(chave.slice(0, 10))} ${chave.slice(11)}`;

  function secaoMotivoReal(D, U) {
    const K = D.capacidade;
    const fat = tabela(['Motivo real', U[0].toUpperCase() + U.slice(1), '% das perdas', 'Janelas', 'Provado pelos horários'], K.fatores.map(f => `<tr><td><b>${esc(f.nome)}</b></td><td><b class="cr-neg">${nf(f.n)}</b></td><td>${pc(f.n, K.total)}</td><td>${nf(f.janelas)}</td><td>${pc(f.comprovado, f.n)}</td></tr>`), 'Sem perdas.');
    const jan = tabela(['Janela', 'Perderam', 'Motivo real principal', 'O que os números mostram'], K.janelas.slice().sort((a, b) => a.corte - b.corte).map(j => `<tr><td><b>${dm(j.dia)} ${j.hora}</b></td><td><b>${nf(j.atrasados)}</b> <small>de ${nf(j.total)}</small></td><td><b>${esc(j.principal ? j.principal.nome : '—')}</b></td><td class="cr-txtlongo">${esc(j.texto)}</td></tr>`), 'Nenhuma janela com perda.');
    return fat + '<h4 class="cr-h4">Janela por janela</h4>' + jan;
  }

  function secaoPessoas(D, U, par) {
    const K = D.capacidade;
    const un1 = p => p.unidade.replace(/s$/, '');
    const linhasPadrao = Cap().QUADRO.map(p => {
      const x = K.padrao[p.id], r = x.rastreio;
      return `<tr><td><b>${esc(p.nome)}</b></td><td>${x.seg == null ? '<span class="cr-neg">sem tempo neste período</span>' : `<b>${virg(x.seg)} s</b> <small>por ${esc(un1(p))}</small>`}</td><td class="cr-txtlongo">${esc(r ? r.texto : x.origem)}</td></tr>`;
    });
    const faltaPadrao = Cap().QUADRO.filter(p => !p.manual && !p.seHouver && K.padrao[p.id].seg == null).map(p => p.nome.toLowerCase());
    const aviso = `<div class="cr-aviso"><b>Você só digita pessoas.</b> Tempo por pacote, volume de cada turno e o necessário saem do cruzamento dos bipes do JMS. ${esc(K.limite)}.${faltaPadrao.length ? ` Sem tempo medido para <b>${esc(faltaPadrao.join(', '))}</b>${K.temOperacao ? ': o JMS não teve bipes de coletor suficientes neste período' : ': a operação não foi lida'}.` : ''}</div>`;
    const turnos = K.turnos.map(t => {
      const linhas = t.processos.map(p => {
        const val = ((par.quadro || {})[t.chave] || {})[p.id] || {};
        const campo = (c, ph, rot) => `<input type="number" min="0" step="1" class="cr-in" data-k="quadro|${t.chave}|${p.id}|${c}" value="${esc(val[c] == null ? '' : val[c])}" placeholder="${ph}" aria-label="${rot} · ${esc(p.nome)} · ${nomeTurno(t.chave)}">`;
        return `<tr class="${p.ativo ? '' : 'cr-inativo'}"><td>${esc(p.nome)}</td><td>${p.volume == null ? '<small>sem leitura</small>' : `<b>${nf(p.volume)}</b> <small>${esc(p.unidade)}${p.completo ? '' : ` · só ${p.horasLidas} h lidas`}</small>`}</td><td>${campo('programado', '—', 'Programados')}</td><td>${campo('presente', '—', 'Presentes')}</td><td><b>${p.necessario == null ? '—' : nf(p.necessario)}</b></td><td>${p.saldo == null ? '—' : p.saldo < 0 ? `<b class="cr-neg">faltam ${nf(-p.saldo)}</b>` : `<b class="cr-pos">${p.saldo ? 'sobram ' + nf(p.saldo) : 'exato'}</b>`}</td></tr>`;
      }).join('');
      const resumo = t.pessoasTotal == null ? (t.semPadrao.length ? 'sem cálculo: sem tempo medido' : `sem total: turno lido só em parte (${nf(t.horasLidas)} h)`) : `${t.completa ? '' : 'no mínimo '}${nf(t.pessoasTotal)} pessoas (${virg(t.horasDeTrabalho)} h de trabalho)${t.presentesTotal == null || !t.completa ? '' : ` · presentes ${nf(t.presentesTotal)} · ${t.saldoTotal < 0 ? 'faltam ' + nf(-t.saldoTotal) : 'sobram ' + nf(t.saldoTotal)}`}${t.completa ? '' : ` · fora da conta: ${esc(t.semPadrao.concat(t.semVolume).join(', ').toLowerCase())}`}`;
      return `<details class="cr-jc" data-aberta="t:${t.chave}" ${par._abertas && par._abertas.has('t:' + t.chave) ? 'open' : ''}><summary><b class="cr-quando">${nomeTurno(t.chave)}</b><span class="cr-perdeu">${resumo}</span></summary><div class="cr-jcorpo">${tabela(['Atividade', 'Volume do turno', 'Programados', 'Presentes', 'Necessários', 'Saldo'], [linhas], '')}</div></details>`;
    }).join('') || '<div class="cr-mu">A operação não foi lida: marque “Ler a operação do SC” para ter o volume de cada processo por turno.</div>';
    const venc = [];
    for (const j of K.janelas.slice().sort((a, b) => a.corte - b.corte)) for (const proc of ['descarga', 'interno']) {
      const p = j.pessoas && j.pessoas[proc]; if (!p || !(proc === 'descarga' ? j.fam.patio : j.fam.interno)) continue;
      venc.push(`<tr><td><b>${dm(j.dia)} ${j.hora}</b></td><td>${proc === 'descarga' ? 'Descarga' : 'Processo interno'}</td><td><b>${nf(Math.round(p.ritmo))}/h</b><br><small>de ${dh(p.de)} a ${dh(p.ate)}</small></td><td>${p.linhas.map(a => `<div>${esc(a.nome)}: ${a.pessoas == null ? '<span class="cr-neg">sem tempo</span>' : `<b>${nf(a.pessoas)}</b> <small>(${virg(a.exato)} pelo cálculo${a.presentes == null ? '' : ', presentes ' + nf(a.presentes)})</small>`}</div>`).join('')}</td><td>${p.total == null ? '—' : `<b>${p.completa ? '' : 'mín. '}${nf(p.linhas.reduce((s, a) => s + (a.pessoas || 0), 0))}</b> com gente fixa<br><small>${nf(p.total)} se a mesma pessoa cobrir mais de uma</small>`}</td></tr>`);
    }
    return aviso + '<h4 class="cr-h4">1. Tempo ideal de cada atividade, medido no rastreio do JMS</h4>' + tabela(['Atividade', 'Tempo ideal', 'De onde saiu'], linhasPadrao, '')
      + '<h4 class="cr-h4">2. Pessoas de cada turno: digite programados e presentes (o resto vem do JMS)</h4>' + turnos
      + '<h4 class="cr-h4">3. Pessoas ao mesmo tempo para vencer cada janela perdida dentro do SC</h4>' + tabela(['Janela', 'Onde perdeu', 'Ritmo que precisava', 'Pessoas por atividade', 'Total'], venc, 'Nenhuma janela perdida na descarga ou no processo interno.')
      + '<p class="cr-mu">Tempo ideal = 3.600 ÷ ritmo por hora que 1 em cada 4 horas de posto já sustenta (conta o tempo com bipes; pausa acima de 2 min fica fora). Necessário no turno = volume que passa por gente × tempo ÷ 7,33 h produtivas por pessoa no turno (8 h menos o intervalo). Para vencer a janela = ritmo exigido × parte do volume da atividade × tempo ÷ 3.600. A criação manual de saca não tem relógio próprio no JMS: acontece no posto do ensacamento manual e entra no tempo dele.</p>';
  }

  function secaoTempos(D) {
    const K = D.capacidade;
    return tabela(['Etapa do caminho do pacote', 'Média por pacote', 'Metade leva até', '9 em cada 10 até', 'No prazo (meio)', 'Fora do prazo (meio)', 'T1 (meio)', 'T2 (meio)', 'T3 (meio)'],
      K.tempos.map(t => `<tr><td><b>${esc(t.nome)}</b><br><small>${nf(t.todos.n)} medidos</small></td><td>${dur(t.todos.media)}</td><td><b>${dur(t.todos.mediana)}</b></td><td>${dur(t.todos.p90)}</td><td><b class="cr-pos">${dur(t.ok.mediana)}</b></td><td><b class="cr-neg">${dur(t.fora.mediana)}</b></td>${t.turnos.map(x => `<td>${dur(x.mediana)}</td>`).join('')}</tr>`), 'Sem horários suficientes.')
      + '<p class="cr-mu">É tempo de relógio do pacote (inclui espera em fila), medido pelos bipes e horários. Não é o tempo de trabalho: esse é o tempo ideal por posto, na seção de pessoas.</p>';
  }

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
    const O = R.ofensores;
    const vc = tabela(['Viagem', 'Linha / origem', 'Chegada atrasada', 'Saída na origem', 'Onde perdeu o tempo', U[0].toUpperCase() + U.slice(1)], O.viagensAtraso.slice(0, 25).map(v => `<tr><td><b>${esc(v.id)}</b></td><td>${esc(v.rota || v.origem)}</td><td><b class="cr-neg">+${dur(v.atrasoCheg)}</b></td><td>${v.saidaOrigem == null ? '—' : (v.saidaOrigem > 0 ? '+' : '') + dur(v.saidaOrigem)}</td><td>${esc(v.fase || '—')}</td><td><b>${nf(v.n)}</b></td></tr>`), 'Nenhum veículo atrasado explicou perdas.');
    const lst = (itens, extra) => { const m = Math.max(1, ...itens.map(i => i.n)); return itens.slice(0, 10).map(i => `<div class="cr-rank"><span title="${esc(i.id)}">${esc(i.id)}</span><i><u style="width:${w(i.n, m)};background:${CR.FAM[i.fam || 'saida'].cor}"></u></i><b>${nf(i.n)}${extra ? extra(i) : ''}</b></div>`).join('') || '<div class="cr-mu">Nada.</div>'; };

    const acoes = R.acoes.slice(0, 7).map((a, i) => `<li style="--c:${a.cor}"><i>${i + 1}</i><div><b>${esc(a.oque)}</b><p>${esc(a.onde || '')}</p><em>${esc(a.quem)} · resolve até ${nf(a.n)} ${U} (${pc(a.n, R.atrasados)})</em></div></li>`).join('');

    const D = R.janela;
    const sec = (titulo, explica, corpo) => secao('#', titulo, explica, corpo);
    let porJanela = '', porque = '', fifos = '', certeza = '', viagem = '', extras = '', real = '', gente = '';
    if (D && D.dossie) certeza = sec('A taxa e o quanto dá para confiar', 'Conferência da taxa com o que o JMS mostra, e quanto das perdas tem o motivo provado.', secaoCerteza(D, o.taxa, U));
    if (D && R.atrasados) {
      porque = sec('Por que atrasou: o motivo de cada perda', `Cada perda (${nf(R.atrasados)} ${U}) entra em um único motivo, cruzando horários, quem saiu no prazo, FIFO de descarga, FIFO do piso e operação. “Comprovado” sai dos horários; “indício” precisa de confirmação.`, motivosFinais(D, R.atrasados, U));
      const ordem = D.janelas, MAXJ = o.todasJanelas ? ordem.length : 12;
      porJanela = sec('Janela a janela: quem cumpriu × quem perdeu', 'Da janela que mais perdeu para a que menos perdeu. Clique para abrir ou fechar: conclusão, comparação com os que saíram no prazo na mesma janela, FIFO, equipe e o que fazer.', ordem.slice(0, MAXJ).map((J, i) => cartaoJanela(J, D, U, o.abertas ? o.abertas.has(String(J.corte)) : i === 0)).join('') + (ordem.length > MAXJ ? `<button class="cr-mais" data-mais="1">Mostrar as outras ${ordem.length - MAXJ} janelas</button>` : '') || '<div class="cr-mu">Nenhuma janela com perda.</div>');
      fifos = sec('FIFO de descarga: quem chegou primeiro descarregou primeiro?', 'Cada veículo na ordem de chegada. “Passado na frente” = outro chegou depois e começou a descarregar antes, enquanto este já esperava. O início é o 1º bipe depois do deslacre.', secaoDescarga(D, U))
        + sec('FIFO do piso: o mais antigo saiu primeiro?', 'Mesmo destino e mesmo corte: carga já descarregada que ficou, enquanto um grupo descarregado pelo menos 30 min depois saiu no prazo.', secaoPiso(D, U))
        + sec('Fila, coletores e paradas, hora a hora', 'Quantos coletores biparam (não é número de pessoas), quantos veículos esperavam e quando a descarga parou.', secaoEquipe(D));
      if (D.capacidade) {
        real = sec('Motivo real: janela a janela', 'Cada perda entra em um fator só, comparando o ritmo que a janela exigia com o ritmo que a operação fez, com e sem a fila das janelas anteriores.', secaoMotivoReal(D, U));
        gente = sec('Pessoas por processo: quantas precisava para vencer cada janela', 'Tudo sai do JMS. A única coisa que você digita é a quantidade de pessoas de cada turno.', secaoPessoas(D, U, o.par))
          + sec('Tempo de cada pacote, etapa por etapa', 'Do veículo chegar até o caminhão sair.', secaoTempos(D));
      }
      if (D.dossie) {
        viagem = sec('Viagem por viagem: o que aconteceu', 'Da que mais perdeu para a que menos perdeu. Cada uma com o veredito, o que deu certo com quem cumpriu, a história em ordem e o que ainda falta confirmar.', secaoViagens(D, U, o));
        extras = sec('Por que a janela não dava tempo', 'A conta, linha por linha: quando o plano mandava chegar, quando era o corte e quanto tempo o processamento precisa.', secaoPlano(D, U))
          + sec('Parados há mais de 24 horas: por quê', 'O que aconteceu com o destino enquanto o volume estava no CGE.', secaoParados(D, U))
          + sec('Trajeto, volume e tempo de processamento', 'Por origem e destino: quantos, quantas viagens e quanto tempo em cada etapa.', secaoTrajeto(D, U));
      }
    }

    const P = o.prontidao;
    const envio = P ? `<div class="cr-envio ${P.pronto ? 'ok' : 'nao'}"><div><b>${P.pronto ? 'Relatório conferido: pronto para enviar' : 'Relatório ainda não está pronto para enviar'}</b>${P.bloqueios.map(b => `<p>Impede o envio: ${esc(b)}</p>`).join('')}${P.avisos.map(a => `<p>Atenção (vai escrito no relatório): ${esc(a)}</p>`).join('')}</div><button type="button" data-relatorio>Relatório para enviar</button></div>` : '';
    let ordemNaTela = 0;
    return `${envio}${R.temOk ? '' : '<div class="cr-aviso">Os pedidos no prazo não foram lidos: escolha <b>“Todas as linhas”</b> para medir falha pontual, janela curta e comparar os tempos.</div>'}
      ${o.aviso ? `<div class="cr-aviso">${esc(o.aviso)}</div>` : ''}
      ${certeza}
      <div class="cr-hero" style="--c:${R.raiz.cor}"><div class="cr-num"><b>${R.atrasados ? pc(R.raiz.n, R.atrasados) : '—'}</b><span>dos atrasados</span></div>
        <div class="cr-txt"><small>CAUSA RAIZ · ${esc(R.raiz.area || '')}</small><h2>${esc(R.raiz.titulo)}</h2><ol>${R.raiz.cadeia.map(c => `<li>${esc(c)}</li>`).join('')}</ol><em>${esc(R.raiz.confianca)}</em></div></div>
      <div class="cr-qs">${perg}</div>
      ${porque}
      ${real}
      ${gente}
      ${viagem}
      ${porJanela}
      ${extras}
      ${fifos}
      ${sec('Para onde foram os atrasos', 'Cada atraso entra em um único grupo. Clique num grupo para filtrar o mapa de janelas.', `<div class="cr-barra">${barraTotal}</div><div class="cr-fams">${motivos}</div>`)}
      ${sec('O que fazer primeiro', 'Do maior impacto para o menor, com onde agir.', `<ol class="cr-acoes">${acoes || '<li class="cr-mu">Sem ações.</li>'}</ol>`)}
      ${sec('Mapa das janelas perdidas' + (filtro ? ` · só ${esc(CR.FAM[filtro].curto)} <button class="cr-limpar" data-fam="">limpar filtro</button>` : ''), 'Linha = horário de corte, coluna = dia. O número é quanto perdeu aquela janela.', mapa + detalheJanela)}
      ${sec('Onde o tempo se perde', 'Tempo típico (mediana) de cada etapa: quem atrasou comparado com quem saiu no prazo. A maior diferença mostra o gargalo.', `<div class="cr-etapas">${etapas}</div>`)}
      <div class="cr-duo">${sec('Dentro do SC: que tipo de falha', 'Compara cada atraso com o resto do mesmo veículo de chegada na mesma janela.', diags)}
      ${sec('Turno do evento', 'Turno em que aconteceu o fato que explica o atraso (T1 06–14, T2 14–22h20, T3 noite).', turnos + horas)}</div>
      ${sec('Veículos que trouxeram atraso', 'Tinham plano para chegar a tempo, atrasaram e tiraram o tempo de processar.', vc)}
      <div class="cr-tres">${sec('Linhas de chegada', 'Onde o atraso se concentra.', lst(O.rotas))}${sec('Destinos mais atingidos', 'Para onde ia o que atrasou.', lst(O.destinos, i => i.total ? ` <small>${pc(i.n, i.total)}</small>` : ''))}${sec('Saídas que partiram tarde', 'Carga pronta a tempo, caminhão não.', lst(O.saidas.map(s => ({ id: s.id + ' → ' + s.destino, n: s.n, fam: 'saida' }))))}</div>`
      .replace(/<header><i>#<\/i>/g, () => `<header><i>${++ordemNaTela}</i>`);
  }

  /** quadro das perguntas do causaraiz (previsto × presente do turno) = soma das três atividades principais, só quando completas */
  function quadroDoCausaRaiz(quadro) {
    const o = {};
    for (const [k, v] of Object.entries(quadro || {})) {
      const soma = campo => { const l = ['descarga', 'triagem', 'carga'].map(id => (v[id] || {})[campo]), extra = Number((v.inducao || {})[campo] || 0); return l.every(x => x !== '' && x != null) ? l.reduce((s, x) => s + Number(x), extra) : ''; };
      o[k] = { previsto: soma('programado'), presente: soma('presente') };
    }
    return o;
  }
  function baixarBlob(blob, nome) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  /** prévia das páginas do relatório, com copiar e baixar */
  function abrirRelatorio(R, opt) {
    const titulo = opt.unidade === 'remessas' ? 'MG CGE · Expedição SC→SC no prazo' : 'MG CGE · Expedição SC→HUB no prazo';
    const modelo = root.Relatorio.montar(R, opt.taxa, { titulo });
    const paginas = root.Relatorio.desenhar(modelo, (larg, alt) => { const c = document.createElement('canvas'); c.width = larg; c.height = alt; return c; });
    const png = c => new Promise((ok, no) => c.toBlob(b => (b ? ok(b) : no(new Error('não consegui gerar a imagem'))), 'image/png'));
    const arq = (n, i) => `Relatorio_${opt.unidade === 'remessas' ? 'SC-SC' : 'SC-HUB'}_${String(i + 1).padStart(2, '0')}_${n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '')}${modelo.prontidao.pronto ? '' : '_PREVIA'}.png`;
    const tela = document.createElement('div'); tela.className = 'cr-rel';
    tela.innerHTML = `<div class="cr-rel-topo"><b>${modelo.prontidao.pronto ? 'Relatório conferido' : 'PRÉVIA: não enviar (veja o que impede no painel)'}</b><span>${paginas.length} imagem(ns)</span><button type="button" data-zip>Baixar todas (ZIP)</button><button type="button" data-fechar>Fechar</button></div><div class="cr-rel-corpo"></div>`;
    const corpo = tela.querySelector('.cr-rel-corpo');
    paginas.forEach((p, i) => {
      const f = document.createElement('figure');
      f.innerHTML = `<figcaption><span>${esc(p.nome)}</span><button type="button" data-copiar="${i}">Copiar imagem</button><button type="button" data-baixar="${i}">Baixar</button></figcaption>`;
      f.appendChild(p.canvas); corpo.appendChild(f);
    });
    tela.onclick = async e => {
      const b = e.target.closest('button'); if (!b) return;
      try {
        if (b.hasAttribute('data-fechar')) tela.remove();
        else if (b.dataset.copiar != null) { await navigator.clipboard.write([new ClipboardItem({ 'image/png': png(paginas[+b.dataset.copiar].canvas) })]); b.textContent = '✓ Copiada'; }
        else if (b.dataset.baixar != null) { const i = +b.dataset.baixar; baixarBlob(await png(paginas[i].canvas), arq(paginas[i].nome, i)); }
        else if (b.hasAttribute('data-zip')) {
          const arquivos = [];
          for (let i = 0; i < paginas.length; i++) arquivos.push({ name: arq(paginas[i].nome, i), data: new Uint8Array(await (await png(paginas[i].canvas)).arrayBuffer()) });
          const bytes = await root.JMSX.zip(arquivos);
          baixarBlob(new Blob([bytes], { type: 'application/zip' }), arq('todas', 0).replace(/_01_todas/, '').replace('.png', '.zip'));
        }
      } catch (er) { b.textContent = 'Não deu: ' + ((er && er.message) || er); }
    };
    document.body.appendChild(tela);
  }

  /** opt: { linhas, unidade, tolMin, aviso, operacao, taxa, aoMudar(R) } */
  async function montar(el, opt) {
    const estado = { filtro: '', janela: '', abertas: null, todasJanelas: false, todasViagens: false };
    // do que ficou guardado só valem as quantidades de pessoas: tempo, volume, horas e tolerância são sempre os do JMS e da regra fixa
    const par = { quadro: {} };
    try {
      const g = ((await chrome.storage.local.get('quadroProc')).quadroProc || {}).quadro || {};
      for (const [t, linhas] of Object.entries(g)) for (const [id, v] of Object.entries(linhas || {})) for (const c of ['programado', 'presente']) if (v && v[c] != null && v[c] !== '') ((par.quadro[t] || (par.quadro[t] = {}))[id] || (par.quadro[t][id] = {}))[c] = v[c];
    } catch (_) {}
    const calc = () => {
      const r = CR.analisar(opt.linhas, { unidade: opt.unidade, tolMin: opt.tolMin, quadro: quadroDoCausaRaiz(par.quadro) });
      if (root.Janela) r.janela = root.Janela.analisar(r, opt.operacao || null, par);
      return r;
    };
    let R = calc();
    // o que está aberto continua aberto quando a tela é redesenhada
    const desenhar = () => {
      const cartoes = el.querySelectorAll('details[data-aberta]');
      if (cartoes.length) estado.abertas = new Set(Array.from(cartoes).filter(d => d.open).map(d => d.dataset.aberta));
      let prontidao = null; if (root.Relatorio && R.janela && R.janela.dossie) prontidao = root.Relatorio.prontidao(R, R.janela, opt.taxa);
      el.innerHTML = html(R, { filtro: estado.filtro, janela: estado.janela, aviso: opt.aviso, abertas: estado.abertas, todasJanelas: estado.todasJanelas, todasViagens: estado.todasViagens, taxa: opt.taxa, prontidao,
        par: Object.assign({}, par, { _abertas: estado.abertas }) });
    };
    const recalcular = () => {
      try { chrome.storage.local.set({ quadroProc: par }); } catch (_) {}
      const y = el.scrollTop; R = calc(); desenhar(); el.scrollTop = y;
      if (opt.aoMudar) opt.aoMudar(R);
    };
    el.onclick = e => {
      if (e.target.closest('[data-relatorio]')) { try { abrirRelatorio(R, opt); } catch (er) { window.alert('Não consegui montar o relatório: ' + ((er && er.message) || er)); } return; }
      const f = e.target.closest('[data-fam]'), j = e.target.closest('[data-jan]');
      const mais = e.target.closest('[data-mais]');
      if (mais) { if (mais.dataset.mais === 'v') estado.todasViagens = true; else estado.todasJanelas = true; const y = el.scrollTop; desenhar(); el.scrollTop = y; }
      else if (f) { estado.filtro = estado.filtro === f.dataset.fam ? '' : f.dataset.fam; desenhar(); }
      else if (j) { estado.janela = estado.janela === j.dataset.jan ? '' : j.dataset.jan; desenhar(); }
    };
    el.onchange = e => {
      const i = e.target.closest('input[data-k]'); if (!i) return;
      const p = i.dataset.k.split('|'), v = i.value.trim();
      { const chave = p[1] + '|' + p[2], at = p[3], campo = p[4]; const q = par.quadro[chave] || (par.quadro[chave] = {}), a = q[at] || (q[at] = {}); if (v === '') delete a[campo]; else a[campo] = v; }
      // espera o foco passar para o próximo campo antes de redesenhar, e devolve o foco a ele
      setTimeout(() => { const foco = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.k : ''; recalcular(); if (foco) { const n = el.querySelector(`input[data-k="${CSS.escape(foco)}"]`); if (n) n.focus({ preventScroll: true }); } }, 0);
    };
    el.innerHTML = '';   // análise nova: nada fica aberto da anterior
    desenhar();
    return { get resultado() { return R; }, redesenhar: desenhar };
  }

  root.CausaDash = { montar, html };
})(typeof self !== 'undefined' ? self : globalThis);
