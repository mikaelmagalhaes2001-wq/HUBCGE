'use strict';
/* SemMov · aba "Onde está parado". Lê o Monitoramento (somente leitura; 6 páginas por vez) e mostra a análise por fluxo.
   Usa fetchJms do semmov.js; contas em semmovfluxocore.js. */
(function () {
  const F = SMFLUXO, C = Core;
  const el = id => document.getElementById(id);
  const RELER_MS = 30 * 60e3;
  let A = null, quando = 0, ctrl = null, falhou = 0, sel = null, avisoLeitura = '';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
  const nf = n => Number(n || 0).toLocaleString('pt-BR');
  const pc = (a, b) => (b ? (100 * a / b).toFixed(1).replace('.', ',') + '%' : '—');
  const pct = v => (100 * v).toFixed(1).replace('.', ',') + '%';
  const br = d => (d ? d.slice(8, 10) + '/' + d.slice(5, 7) : '—');
  const hh = h => String(h).padStart(2, '0') + 'h';
  const aviso = (m, erro) => { el('smfStatus').textContent = m; el('smfStatus').className = erro ? 'erro' : ''; };
  const cor = id => F.FLUXOS.find(f => f.id === id).cor;

  /* ---------- andamento: porcentagem, o que está sendo feito, tempo decorrido e quanto falta ---------- */
  let inicio = 0, relogio = null, atual = { p: 0, falta: null };
  const tempo = s => (s >= 60 ? Math.floor(s / 60) + ' min ' + String(Math.round(s % 60)).padStart(2, '0') + ' s' : Math.round(s) + ' s');
  const mostraTempo = () => { el('smfProgTempo').textContent = `${tempo((Date.now() - inicio) / 1000)} decorridos${atual.falta !== null ? ' · faltam cerca de ' + tempo(Math.max(1, atual.falta)) : ''}`; };
  function andamento(p, titulo, detalhe, falta) {
    const caixa = el('smfProg'), v = Math.max(0, Math.min(100, Math.round(p * 100)));
    caixa.hidden = false; caixa.className = 'smprog'; caixa.setAttribute('aria-valuenow', v);
    el('smfProgTitulo').textContent = titulo; el('smfProgDet').textContent = detalhe || ''; el('smfProgPct').textContent = v + '%'; el('smfProgBarra').style.width = v + '%';
    atual = { p, falta: falta === undefined ? null : falta };
    if (!relogio) relogio = setInterval(mostraTempo, 1000);
    mostraTempo();
  }
  const comecar = (titulo, detalhe) => { clearInterval(relogio); relogio = null; inicio = Date.now(); andamento(0, titulo, detalhe); };
  function encerrar(estado, titulo, detalhe) {
    clearInterval(relogio); relogio = null;
    const caixa = el('smfProg'), ok = estado === 'ok';
    caixa.hidden = false; caixa.className = 'smprog ' + estado; el('smfProgTitulo').textContent = titulo; el('smfProgDet').textContent = detalhe || '';
    if (ok) { el('smfProgBarra').style.width = '100%'; el('smfProgPct').textContent = '100%'; caixa.setAttribute('aria-valuenow', 100); }
    el('smfProgTempo').textContent = (ok ? 'em ' : 'parou depois de ') + tempo((Date.now() - inicio) / 1000);
  }
  const respirar = () => new Promise(r => setTimeout(r, 30));   // deixa a tela desenhar a barra

  async function ler() {
    if (ctrl) return;
    const { token: t } = await chrome.storage.session.get(['token']), token = C.limparToken(t || '');
    if (!token) { falhou = Date.now() - 4 * 60e3; aviso('Sem sessão do JMS: abra o JMS e navegue em qualquer tela. Tento de novo sozinho.', true); return; }
    if (ctrl) return;
    ctrl = new AbortController(); el('smfAtualizar').disabled = true; el('smfCancelar').disabled = false;
    try {
      let ap = {}; try { const { aprendidos: a = {} } = await chrome.storage.session.get('aprendidos'); ap = { expedicao: a['/businessindicator/bigdataReport/detail/trajectory_monitor_detail'] }; } catch (_) {}
      const nova = () => new C.ExpedicaoApi(token, { aprendidos: ap, signal: ctrl.signal, fetch: fetchJms, log() {}, pausa: 0, esperas: [3, 8, 20] });
      aviso('Lendo o Monitoramento de movimentação…');
      comecar('Lendo o Monitoramento no JMS', 'Pedindo a primeira página para saber o tamanho da lista…');
      const um = await nova().pagina(null, 1), paginas = Number(um.pages) || 1, total = Number(um.total) || 0;
      const regs = (um.records || []).slice(); let prox = 2, lidas = 1;
      const t2 = Date.now();
      // a leitura vale 95% da barra; os 5% finais são a montagem da análise
      const passo = () => andamento(0.95 * lidas / paginas, 'Lendo o Monitoramento no JMS', `Página ${nf(lidas)} de ${nf(paginas)} · ${nf(Math.min(regs.length, total || regs.length))} de ${nf(total)} pedidos lidos`, lidas > 3 ? (Date.now() - t2) / 1000 / (lidas - 1) * (paginas - lidas) : undefined);
      passo();
      await Promise.all(Array.from({ length: 6 }, async () => { const api = nova(); while (prox <= paginas) { if (ctrl.signal.aborted) throw new C.Cancelado('Cancelado'); const p = prox++; const d = await api.pagina(null, p); if (ctrl.signal.aborted) throw new C.Cancelado('Cancelado'); regs.push(...(d.records || [])); lidas++; passo(); aviso(`Lendo o Monitoramento: página ${lidas} de ${paginas}…`); } }));
      if (!regs.length) throw new Error('o Monitoramento não retornou pedidos');
      let base = C.CFG.BASE; try { const { cfg } = await chrome.storage.local.get('cfg'); if (cfg && cfg.base && !/[\/:@]|\d+\.\d+\.\d+/.test(cfg.base)) base = cfg.base; /* o sorter guarda o endereço dele na mesma chave 'cfg' */ } catch (_) {}
      andamento(0.97, 'Montando a análise', `Organizando ${nf(regs.length)} registros por fluxo, tempo parado e local…`); await respirar();
      A = F.analisar(regs, base); quando = Date.now(); falhou = 0; sel = null;
      avisoLeitura = total && A.linhas.length < total * 0.98 ? `O JMS informa ${nf(total)} registros e a leitura ficou com ${nf(A.linhas.length)} pedidos diferentes (a lista muda enquanto é lida).` : '';
      desenhar(); encerrar('ok', 'Leitura concluída', `${nf(paginas)} páginas lidas · ${nf(A.linhas.length)} pedidos na análise`); aviso(`Atualizado às ${new Date(quando).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} · ${nf(A.linhas.length)} pedidos · relê sozinho a cada 30 minutos.`);
    } catch (e) {
      encerrar('erro', e instanceof C.Cancelado ? 'Leitura cancelada' : 'A leitura não terminou', A ? 'A análise anterior continua na tela.' : 'Nenhum dado foi montado.');
      if (e instanceof C.Cancelado) { falhou = Date.now() + 1e12; aviso('Leitura cancelada. Clique em "Atualizar agora" para ler de novo.'); }
      else { falhou = Date.now(); aviso((e instanceof C.TokenInvalido ? 'O JMS recusou a sessão: recarregue a aba do JMS' : 'Não consegui ler: ' + e.message) + '. Tento de novo sozinho em 5 minutos.', true); }
    } finally { ctrl = null; el('smfAtualizar').disabled = false; el('smfCancelar').disabled = true; el('smfExportar').disabled = !A; }
  }
  const visivel = () => !el('smfArea').hidden && !document.hidden;
  function automatico() { if (ctrl || !visivel() || Date.now() - falhou < 5 * 60e3) return; if (!A || Date.now() - quando > RELER_MS) ler(); }

  /* ---------- seleção: todo número clicável abre a lista de pedidos ---------- */
  const filtroDe = f => l => (!f.fluxo || l.fluxo === f.fluxo) && (!f.fluxos || f.fluxos.includes(l.fluxo)) && (!f.onde || l.onde === f.onde) && (!f.forma || l.forma === f.forma) && (!f.registro || l.registro === f.registro) && (!f.dia || l.dia === f.dia) && (!f.turno || l.turno === f.turno) && (!f.destino || F.destinoDe(l) === f.destino) && (f.d === undefined || l.dias === f.d) && (f.hora === undefined || l.hora === f.hora) && (!f.motivo || (l.motivo || '(sem motivo)') === f.motivo)
    && (!f.idade || (f.idade === 'a7m' ? l.dias !== null && l.dias >= 7 : F.grupoIdade(l.dias) === f.idade)) && (!f.local || (f.local === 'nocge' ? l.fluxo === 'recebido' || l.fluxo === 'ensacado' || l.fluxo === 'probint' : f.local === 'fora' ? l.fluxo === 'probext' : l.fluxo === 'inbound'));
  const num = (n, filtro, titulo, cls) => (n ? `<button type="button" class="smn ${cls || ''}" data-f="${esc(JSON.stringify(filtro))}" data-t="${esc(titulo)}">${nf(n)}</button>` : '<span class="zero">0</span>');
  const selecionadas = () => { if (!sel) return []; const q = sel.busca.toUpperCase(); return A.linhas.filter(filtroDe(sel.f)).filter(l => !q || (l.pedido + ' ' + l.onde + ' ' + l.proxima + ' ' + l.viagem + ' ' + l.motivo).toUpperCase().includes(q)).sort((a, b) => (b.dias || 0) - (a.dias || 0) || a.quando.localeCompare(b.quando)); };
  function painelLista() {
    if (!sel) return '';
    const L = selecionadas(), forma = id => (F.FORMAS.find(f => f.id === id) || {}).nome || '';
    return `<div class="smgaveta" role="dialog" aria-label="Pedidos selecionados"><header><div><h3>${esc(sel.titulo)}</h3><small>${nf(L.length)} pedido(s), do parado há mais tempo para o mais recente</small></div>
      <input id="smfBusca" type="search" placeholder="Buscar pedido, local, viagem ou motivo" value="${esc(sel.busca)}" aria-label="Buscar na lista"><button type="button" data-acao="copiar">Copiar pedidos</button><button type="button" class="pri" data-acao="baixar">Baixar lista</button><button type="button" class="x" data-acao="fechar" aria-label="Fechar">×</button></header>
      <div class="smtb"><table><thead><tr><th>Pedido</th><th>Dias</th><th>Último bipe</th><th>Turno</th><th>Onde</th><th>Status</th><th>Viagem</th><th>Como foi recebido / motivo</th></tr></thead><tbody>${L.slice(0, sel.limite).map(l => `<tr><td><b>${esc(l.pedido)}</b></td><td class="${l.dias >= 7 ? 'v' : ''}">${l.dias === null ? '—' : '+' + l.dias}</td><td>${esc(l.quando.slice(0, 16))}</td><td>${esc(l.turno || '—')}</td><td>${esc(l.onde)}${l.fluxo === 'ensacado' && l.proxima ? ' → ' + esc(l.proxima) : ''}</td><td>${esc(l.status)}</td><td>${l.viagem ? `<a href="enc.html?id=${encodeURIComponent(l.viagem)}" target="_blank" title="Ver o que não foi descarregado nesta viagem">${esc(l.viagem)}</a>` : '—'}</td><td>${esc(l.forma ? forma(l.forma) : l.motivo)}</td></tr>`).join('') || '<tr><td colspan="8">Nada com essa busca.</td></tr>'}</tbody></table>
      ${L.length > sel.limite ? `<button type="button" class="mais" data-acao="mais">Mostrar mais 500 (de ${nf(L.length)})</button>` : ''}</div></div>`;
  }
  function desenharGaveta() { const g = el('smfGaveta'), r = g.querySelector('.smtb'), y = r ? r.scrollTop : 0, p = document.activeElement && document.activeElement.id === 'smfBusca' ? document.activeElement.selectionStart : null; g.innerHTML = painelLista(); if (g.querySelector('.smtb')) g.querySelector('.smtb').scrollTop = y; if (p !== null && el('smfBusca')) { el('smfBusca').focus(); el('smfBusca').setSelectionRange(p, p); } }

  /* ---------- textos calculados ---------- */
  const lista = l => l.map(o => `${esc(o.chave)} (<b>${nf(o.total !== undefined && o.n === undefined ? o.total : o.n)}</b>)`).join(', ').replace(/, ([^,]*)$/, ' e $1');
  const topo = (arr, campo, n) => arr.filter(o => o[campo] > 0).sort((a, b) => b[campo] - a[campo]).slice(0, n).map(o => ({ chave: o.chave, n: o[campo] }));
  function textos() {
    const f = id => A.fluxos.find(x => x.id === id), inb = f('inbound'), rec = f('recebido'), ens = f('ensacado'), pin = f('probint'), pex = f('probext');
    const janelaDe = id => { const j = F.janela(A.horas[id], 0.7); return j ? `${pct(j.pct)} das leituras ficaram entre ${hh(j.de)} e ${hh(j.ate)}59` : ''; };
    const sorter = A.formas.find(x => x.id === 'sorter'), manual = A.formas.find(x => x.id === 'manual');
    const naoChegou = A.motivos.probext.find(m => /expedida.*n[aã]o.*chegou/i.test(m.chave));
    const regBase = A.registros.find(r => r.id === 'base'), regSc = A.registros.find(r => r.id === 'sc');
    const idadeDe = f => `${pct(f.pct7)} está com 7 dias ou mais, e <b class="r">${nf(f.a14)}</b> com 14 ou mais.`;
    return {
      inbound: inb.total ? [`<b>${nf(inb.a1)}</b> (${pc(inb.a1, inb.total)}) têm só +1 dia: é carga em linha das origens ${lista(topo(A.origens, 'a1', 3)) || '—'}. Confira na chegada se os veículos já chegaram e foram descarregados.`,
        inb.mais7 ? `O risco está nas <b class="r">${nf(inb.mais7)}</b> com 7 dias ou mais: ${lista(topo(A.origens, 'mais7', 4))}. Expedição sem chegada há uma semana indica pacote que não embarcou, veio em outra viagem ou foi descarregado sem bipe: confira pela viagem.` : 'Nenhum pedido a caminho há 7 dias ou mais.'] : ['Nenhum pedido a caminho.'],
      recebido: rec.total ? [`<b>${nf(rec.a2)}</b> pedidos parados entre 2 e 6 dias e <b class="r">${nf(rec.mais7)}</b> com 7 dias ou mais, com o último bipe de chegada no próprio CGE.`,
        `<b>${pc(sorter.total, rec.total)}</b> tiveram a chegada lida pela balança do sorter e não receberam bipe de ensacamento depois: verifique rejeito do sorter, saídas sem rota e a área de tratativa manual. <b>${nf(manual.total)}</b> foram recebidos por coletor manual.`,
        janelaDe('recebido') ? `No dia ${br(A.diaOnda)}, ${janelaDe('recebido')}.` : ''] : ['Nada recebido e parado.'],
      ensacado: ens.total ? [`<b>${nf(ens.a1)}</b> (${pc(ens.a1, ens.total)}) têm +1 dia e aguardam o bipe de expedição.${janelaDe('ensacado') ? ' No dia ' + br(A.diaOnda) + ', ' + janelaDe('ensacado') + '.' : ''} É a fila normal da expedição se as sacas ainda vão sair no próximo carregamento.`,
        `Se essas sacas já saíram do prédio, houve carregamento sem bipe de expedição.${ens.mais7 ? ` <b class="r">${nf(ens.mais7)}</b> estão ensacados há 7 dias ou mais: procure as sacas no pátio e nas docas.` : ''}`] : ['Nada ensacado e parado.'],
      probint: pin.total ? [`<b>${nf(pin.total)}</b> pedidos com pacote problemático registrado no próprio CGE: o pedido conta como parado dentro do CGE. ${idadeDe(pin)}`,
        A.motivos.probint.length ? `Motivos mais frequentes: ${lista(A.motivos.probint.slice(0, 3))}.` : ''] : ['Nenhum pedido em tratativa interna.'],
      probext: pex.total ? [naoChegou ? `<b>${nf(naoChegou.total)}</b> dos ${nf(pex.total)} têm o motivo “Encomenda expedida mas não chegou”. ${idadeDe(pex)}` : idadeDe(pex),
        `<b>${nf(regBase.total)}</b> (${pc(regBase.total, pex.total)}) foram registrados em bases e centros de distribuição e <b>${nf(regSc.total)}</b> em outros centros de triagem. Em geral o CGE expediu e o destino acusa a falta, o que aponta para envio errado ou carregamento na viagem errada (confirme no histórico).`] : ['Nenhum pedido em tratativa externa.']
    };
  }
  function prioridades() {
    const f = id => A.fluxos.find(x => x.id === id), inb = f('inbound'), rec = f('recebido'), ens = f('ensacado'), pin = f('probint'), pex = f('probext'), p = [];
    if (rec.a1 + ens.a1) p.push(['Hoje', `Triar o recebido (${num(rec.a1, { fluxo: 'recebido', idade: 'a1' }, 'Recebido, +1 dia')}) e expedir o ensacado (${num(ens.a1, { fluxo: 'ensacado', idade: 'a1' }, 'Ensacado, +1 dia')}) antes que passem para +2 dias.`]);
    const passRec = rec.total - rec.a1, ens7 = ens.mais7;
    if (passRec + ens7) p.push(['Passivo no CGE', `Varredura física de rejeito do sorter, área de tratativa e docas: ${num(rec.a2, { fluxo: 'recebido', idade: 'a2' }, 'Recebido, +2 a +6 dias')} recebidos há 2 a 6 dias, ${num(rec.mais7, { fluxo: 'recebido', idade: 'a7m' }, 'Recebido, 7 dias ou mais')} há 7 ou mais e ${num(ens7, { fluxo: 'ensacado', idade: 'a7m' }, 'Ensacado, 7 dias ou mais')} ensacados há 7 ou mais.`]);
    if (pin.total) p.push(['Tratativa interna', `Encerrar no CGE os ${num(pin.total, { fluxo: 'probint' }, 'Tratativa interna')} pedidos${pin.mais7 ? `, começando pelos ${num(pin.mais7, { fluxo: 'probint', idade: 'a7m' }, 'Tratativa interna, 7 dias ou mais')} com 7 dias ou mais` : ''}.`]);
    if (pex.total) p.push(['Tratativa externa', `Cruzar os registros das outras unidades com as viagens de saída do CGE para confirmar envio errado e encerrar a tratativa${pex.a14 ? ` dos ${num(pex.a14, { fluxo: 'probext', idade: 'a14' }, 'Parado fora, 14 dias ou mais')} com 14 dias ou mais` : ` dos ${num(pex.total, { fluxo: 'probext' }, 'Parado fora')} pedidos`}.`]);
    if (inb.mais7) p.push(['A caminho há 7+ dias', `Cobrar as origens ${lista(topo(A.origens, 'mais7', 4))}. São ${num(inb.mais7, { fluxo: 'inbound', idade: 'a7m' }, 'A caminho, 7 dias ou mais')} pedidos no total.`]);
    return p;
  }

  /* ---------- tela ---------- */
  const bloco = (t, s, corpo, cls) => `<section class="smb ${cls || ''}"><header><h3>${t}</h3>${s ? `<small>${s}</small>` : ''}</header>${corpo}</section>`;
  const texto = l => `<ul class="smtxt">${l.filter(Boolean).map(x => `<li>${x}</li>`).join('')}</ul>`;
  const totalDe = (lista, campos) => ['<b>Total</b>'].concat(campos.map(c => `<b>${nf(lista.reduce((s, o) => s + o[c], 0))}</b>`));
  const tabela = (cab, linhas) => `<div class="smt"><table><thead><tr>${cab.map(c => `<th>${c}</th>`).join('')}</tr></thead><tbody>${linhas.map(l => `<tr>${l.map(c => `<td>${c}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${cab.length}">Nada aqui.</td></tr>`}</tbody></table></div>`;
  const sombra = i => (0.2 + 0.8 * i / (F.AGING.length - 1)).toFixed(2);
  function barrasIdade() {
    const mx = Math.max(1, ...A.fluxos.map(f => f.total));
    return `<div class="smleg">${F.AGING.map((a, i) => `<span><i style="opacity:${sombra(i)}"></i>+${a} dia${a > 1 ? 's' : ''}</span>`).join('')}</div><div class="smhbar">${A.fluxos.map(f => `<div><span title="${esc(f.longo)}">${f.rotulo}</span><i><b style="width:${(100 * f.total / mx).toFixed(2)}%">${F.AGING.map((a, i) => (f.exatos[a] ? `<u style="flex:${f.exatos[a]};opacity:${sombra(i)}" title="${f.nome} · +${a} dia(s): ${nf(f.exatos[a])}"></u>` : '')).join('')}</b></i><em>${nf(f.total)}</em></div>`).join('')}</div>`;
  }
  /* colunas por data do último bipe; serve para o geral e para o recorte do que está dentro do CGE */
  function colunasData(datas, fluxos, extra, onde) {
    let d = datas, antigas = null;
    if (d.length > 21) { antigas = d.slice(0, d.length - 20).reduce((s, o) => { fluxos.forEach(f => { s[f.id] += o[f.id]; }); s.total += o.total; return s; }, Object.assign({ dia: '', total: 0 }, Object.fromEntries(fluxos.map(f => [f.id, 0])))); d = d.slice(-20); }
    const todas = (antigas ? [antigas] : []).concat(d), mx = Math.max(1, ...todas.map(o => o.total));
    return `<div class="smleg">${fluxos.map(f => `<span><i style="background:${f.cor}"></i>${f.rotulo}</span>`).join('')}</div><div class="smcol">${todas.map(o => {
      const partes = fluxos.filter(f => o[f.id]).map(f => `${f.nome}: ${nf(o[f.id])}`).join('\n');
      return `<button type="button" ${o.dia && o.total ? `data-f="${esc(JSON.stringify(Object.assign({ dia: o.dia }, extra)))}" data-t="${onde}último bipe em ${br(o.dia)}"` : 'disabled'} title="${o.dia ? br(o.dia) : 'datas anteriores'}: ${nf(o.total)}${partes ? '\n' + esc(partes) : ''}"><em>${o.total >= 1000 ? (o.total / 1000).toFixed(1).replace('.', ',') + ' mil' : nf(o.total)}</em><i><b style="height:${(100 * o.total / mx).toFixed(1)}%;${o.total ? '' : 'min-height:0'}">${fluxos.map(f => (o[f.id] ? `<u style="flex:${o[f.id]};background:${f.cor}"></u>` : '')).join('')}</b></i><small>${o.dia ? br(o.dia) : 'antes'}</small></button>`;
    }).join('')}</div>`;
  }
  function linhasHora() {
    const ids = ['inbound', 'recebido', 'ensacado'], mx = Math.max(1, ...ids.flatMap(i => A.horas[i])), x = h => 38 + h * (552 / 23), y = v => 150 - v / mx * 138;
    const grade = [0, 0.5, 1].map(p => `<line x1="38" x2="590" y1="${y(mx * p)}" y2="${y(mx * p)}"/><text x="33" y="${y(mx * p) + 3}" text-anchor="end">${mx * p >= 1000 ? (mx * p / 1000).toFixed(1).replace('.', ',') + 'k' : Math.round(mx * p)}</text>`).join('');
    return `<div class="smleg">${ids.map(i => `<span><i style="background:${cor(i)}"></i>${F.FLUXOS.find(f => f.id === i).nome}</span>`).join('')}</div><svg class="smlinha" viewBox="0 0 600 172" role="img" aria-label="Hora do último bipe">${grade}${ids.map(i => `<polyline points="${A.horas[i].map((v, h) => x(h).toFixed(1) + ',' + y(v).toFixed(1)).join(' ')}" style="stroke:${cor(i)}"/>${A.horas[i].map((v, h) => `<circle cx="${x(h)}" cy="${y(v)}" r="3" style="fill:${cor(i)}"><title>${hh(h)}: ${nf(v)}</title></circle>`).join('')}`).join('')}${Array.from({ length: 12 }, (_, k) => `<text x="${x(k * 2)}" y="167" text-anchor="middle">${hh(k * 2)}</text>`).join('')}</svg>`;
  }
  /* ---------- turno a turno (turno do último bipe) ---------- */
  const alfa = (cor, i) => `background:${cor};opacity:${sombra(i)}`;
  const nomeIdade = a => '+' + a + (a > 1 ? ' dias' : ' dia');
  const filtroBase = id => (id === 'interno' ? { local: 'nocge' } : { fluxo: id });
  function cartoesTurno(id, titulo) {
    const t = A.turnos[id], tot = t.lista.reduce((s, o) => s + o.total, 0) + t.semHora;
    return `<div class="smturnos">${t.lista.map(o => { const b = Object.assign({ turno: o.id }, filtroBase(id)); return `<div style="--c:${o.cor}"><header><strong>${o.nome}</strong><span>${o.janela}</span></header><b>${num(o.total, b, titulo + ' · ' + o.nome)}</b><em>${pc(o.total, tot)} do total</em>
      <dl>${[['+1 dia', o.a1, 'a1'], ['+2 a +6', o.a2, 'a2'], ['7 dias ou mais', o.mais7, 'a7m']].map(g => `<div class="${g[2] === 'a7m' && g[1] ? 'v' : ''}"><dt>${g[0]}</dt><dd>${num(g[1], Object.assign({ idade: g[2] }, b), titulo + ' · ' + o.nome + ' · ' + g[0])}</dd></div>`).join('')}</dl></div>`; }).join('')}</div>${t.semHora ? `<p class="smrod">${nf(t.semHora)} pedido(s) sem horário no JMS ficam fora da divisão por turno.</p>` : ''}`;
  }
  /* uma barra por faixa de tempo parado, dividida pelos três turnos; todas na mesma escala */
  function barrasTempo(id, titulo) {
    const t = A.turnos[id].lista, faixas = F.AGING.map(a => ({ a, n: t.reduce((s, o) => s + o.exatos[a], 0) })).filter(f => f.n), mx = Math.max(1, ...faixas.map(f => f.n));
    return `<div class="smleg">${t.map(o => `<span><i style="background:${o.cor}"></i>${o.rotulo}</span>`).join('')}</div><div class="smtempo">${faixas.map(f => `<div><span>${nomeIdade(f.a)}</span><i><b style="width:${(100 * f.n / mx).toFixed(2)}%">${t.map(o => (o.exatos[f.a] ? `<button type="button" style="flex:${o.exatos[f.a]};background:${o.cor}" data-f="${esc(JSON.stringify(Object.assign({ turno: o.id, d: f.a }, filtroBase(id))))}" data-t="${esc(titulo + ' · ' + o.nome + ' · ' + nomeIdade(f.a))}" title="${o.nome} · ${nomeIdade(f.a)}: ${nf(o.exatos[f.a])}" aria-label="${o.nome}, ${nomeIdade(f.a)}: ${nf(o.exatos[f.a])}"></button>` : '')).join('')}</b></i><em>${nf(f.n)}</em><small>${t.map(o => `<u style="color:${o.cor}">${o.nome} ${nf(o.exatos[f.a])}</u>`).join('')}</small></div>`).join('')}</div>`;
  }
  /* em cada turno, como o tempo parado se distribui (mesma ideia do gráfico Status × tempo parado) */
  function barrasPorTurno(id) {
    const t = A.turnos[id].lista, mx = Math.max(1, ...t.map(o => o.total));
    return `<div class="smleg">${F.AGING.map((a, i) => `<span><i style="opacity:${sombra(i)}"></i>${nomeIdade(a)}</span>`).join('')}</div><div class="smhbar">${t.map(o => `<div><span>${o.rotulo}</span><i><b style="width:${(100 * o.total / mx).toFixed(2)}%">${F.AGING.map((a, i) => (o.exatos[a] ? `<u style="flex:${o.exatos[a]};${alfa(o.cor, i)}" title="${o.nome} · ${nomeIdade(a)}: ${nf(o.exatos[a])}"></u>` : '')).join('')}</b></i><em>${nf(o.total)}</em></div>`).join('')}</div>`;
  }
  function tabelaTurno(id, titulo) {
    const t = A.turnos[id].lista, tot = t.reduce((s, o) => s + o.total, 0), soma = c => t.reduce((s, o) => s + o[c], 0);
    return tabela(['Turno do último bipe', '+1 dia', '+2 a +6', '+7 a +13', '+14', 'Total', '% do total', '% com 7+ dias'], t.map(o => { const b = Object.assign({ turno: o.id }, filtroBase(id)); return [`<i class="bola" style="background:${o.cor}"></i>${o.rotulo}`].concat(F.GRUPOS_IDADE.map(g => num(o[g.id], Object.assign({ idade: g.id }, b), titulo + ' · ' + o.nome + ' · ' + g.nome)), [num(o.total, b, titulo + ' · ' + o.nome), pc(o.total, tot), `<span class="${o.pct7 >= 0.25 ? 'r' : ''}">${pct(o.pct7)}</span>`]); }).concat([['<b>Total</b>'].concat(F.GRUPOS_IDADE.map(g => `<b>${nf(soma(g.id))}</b>`), [`<b>${nf(tot)}</b>`, '100,0%', `<b>${pct(tot ? soma('mais7') / tot : 0)}</b>`])]));
  }
  /* hora do último bipe (todas as datas), pintada com a cor do turno */
  function colunasHora(id, titulo) {
    const h = A.turnos[id].horas, mx = Math.max(1, ...h);
    return `<div class="smcol smhoras">${h.map((v, i) => { const t = F.TURNOS.find(x => x.id === F.turnoDaHora(i)); return `<button type="button" ${v ? `data-f="${esc(JSON.stringify(Object.assign({ hora: i }, filtroBase(id))))}" data-t="${esc(titulo + ' · último bipe às ' + hh(i))}"` : 'disabled'} title="${hh(i)} (${t.nome}): ${nf(v)}"><em>${v >= 1000 ? (v / 1000).toFixed(1).replace('.', ',') + 'k' : v ? nf(v) : ''}</em><i><b style="height:${(100 * v / mx).toFixed(1)}%;${v ? '' : 'min-height:0;'}background:${t.cor}"></b></i><small>${String(i).padStart(2, '0')}</small></button>`; }).join('')}</div>`;
  }
  function turnoATurno(id, titulo) {
    const t = A.turnos[id];
    if (!t.lista.some(o => o.total)) return '';
    return `<h4 class="smsub">Turno a turno <small>turno do último bipe registrado · clique nos números e nas barras</small></h4>${cartoesTurno(id, titulo)}
      <div class="smduas"><div><h4>Por tempo parado, dividido por turno</h4>${barrasTempo(id, titulo)}</div><div><h4>Em cada turno, há quanto tempo está parado</h4>${barrasPorTurno(id)}<h4>Hora do último bipe, todas as datas</h4>${colunasHora(id, titulo)}</div></div>
      <h4>Turno × faixa de tempo parado</h4>${tabelaTurno(id, titulo)}
      <h4>Data do último bipe, por turno</h4>${colunasData(t.datas, F.TURNOS, filtroBase(id), titulo + ' · ')}`;
  }
  /* os três fluxos internos lado a lado por turno */
  function quadroInterno() {
    const ids = F.INTERNOS.map(i => A.fluxos.find(f => f.id === i));
    const celula = (n, b, titulo, tot) => `${num(n, b, titulo)}<small class="mu"> ${pc(n, tot)}</small>`;
    const linhas = ids.map(f => [`<i class="bola" style="background:${f.cor}"></i>${f.rotulo}`].concat(A.turnos[f.id].lista.map(o => celula(o.total, { fluxo: f.id, turno: o.id }, f.nome + ' · ' + o.nome, f.total)), [num(f.total, { fluxo: f.id }, f.nome)]));
    linhas.push(['<b>Total no CGE</b>'].concat(A.turnos.interno.lista.map(o => celula(o.total, { local: 'nocge', turno: o.id }, 'Parado no CGE · ' + o.nome, A.onde.noCge.total)), [num(A.onde.noCge.total, { local: 'nocge' }, 'Parado no CGE')]));
    return tabela(['Fluxo interno'].concat(F.TURNOS.map(t => t.rotulo), ['Total']), linhas) + cartoesTurno('interno', 'Parado no CGE');
  }
  /* tabela chave × turno × tempo parado (destino do ensacado, motivo, forma de recebimento) */
  function cruzada(rotulo, itens, base, nomeDe) {
    const mx = Math.max(1, ...itens.map(o => o.total));
    const linhas = itens.map(o => { const b = base(o), n = nomeDe ? nomeDe(o) : o.chave; return [esc(n)].concat(F.TURNOS.map(t => num(o.turnos[t.id], Object.assign({ turno: t.id }, b), n + ' · ' + t.nome)), [num(o.mais7, Object.assign({ idade: 'a7m' }, b), n + ' · 7+ dias', 'r'), num(o.total, b, n), `<i class="smmix" title="${F.TURNOS.map(t => t.nome + ' ' + nf(o.turnos[t.id])).join(' · ')}"><u style="width:${(100 * o.total / mx).toFixed(1)}%">${F.TURNOS.map(t => (o.turnos[t.id] ? `<s style="flex:${o.turnos[t.id]};background:${t.cor}"></s>` : '')).join('')}</u></i>`]); });
    return tabela([rotulo].concat(F.TURNOS.map(t => t.nome), ['7+ dias', 'Total', 'Peso por turno']), linhas);
  }
  function ensacadoDestinos() {
    if (!A.destinos.length) return '';
    const idades = tabela(['Destino (próxima parada)', '+1 dia', '+2 a +6', '+7 a +13', '+14', 'Total', '% com 7+ dias'], A.destinos.map(o => { const b = { fluxo: 'ensacado', destino: o.chave }; return [esc(o.chave)].concat(F.GRUPOS_IDADE.map(g => num(o[g.id], Object.assign({ idade: g.id }, b), o.chave + ' · ' + g.nome)), [num(o.total, b, 'Ensacado para ' + o.chave), `<span class="${o.pct7 >= 0.25 ? 'r' : ''}">${pct(o.pct7)}</span>`]); }).concat([totalDe(A.destinos, ['a1', 'a2', 'a7', 'a14', 'total']).concat([''])]));
    const velhos = A.destinos.filter(o => o.mais7).sort((a, b) => b.mais7 - a.mais7).slice(0, 12), mxv = Math.max(1, ...velhos.map(o => o.mais7));
    const rank = velhos.length ? `<h4>Destinos com mais pedidos parados há 7 dias ou mais${velhos.length === 12 ? ' (12 maiores; a tabela abaixo traz todos)' : ''}</h4><div class="smrank">${velhos.map(o => `<button type="button" data-f="${esc(JSON.stringify({ fluxo: 'ensacado', destino: o.chave, idade: 'a7m' }))}" data-t="${esc('Ensacado para ' + o.chave + ' · 7 dias ou mais')}"><span title="${esc(o.chave)}">${esc(o.chave)}</span><i><u style="width:${(100 * o.mais7 / mxv).toFixed(1)}%;background:#C8102E"></u></i><b>${nf(o.mais7)}</b></button>`).join('')}</div>` : '';
    return `<h4 class="smsub">Para onde o ensacado deveria ter ido <small>${nf(A.destinos.length)} ${A.destinos.length === 1 ? 'destino' : 'destinos'} pela próxima parada do JMS</small></h4>${rank}<h4>Destino × turno do último bipe</h4>${cruzada('Destino (próxima parada)', A.destinos, o => ({ fluxo: 'ensacado', destino: o.chave }))}<h4>Destino × tempo parado</h4>${idades}`;
  }
  const textoTurno = id => {
    const l = A.turnos[id].lista, tot = l.reduce((s, o) => s + o.total, 0); if (!tot) return '';
    const maior = l.slice().sort((a, b) => b.total - a.total)[0], antigo = l.slice().sort((a, b) => b.mais7 - a.mais7)[0];
    return `Por turno do último bipe, o <b>${maior.nome}</b> (${maior.janela}) concentra <b>${nf(maior.total)}</b> (${pc(maior.total, tot)}).${antigo.mais7 ? ` Entre os parados há 7 dias ou mais, o maior é o <b>${antigo.nome}</b>, com <b class="r">${nf(antigo.mais7)}</b>.` : ''}`;
  };

  function desenhar() {
    const corpo = el('smfCorpo');
    if (!A) { corpo.innerHTML = '<div class="smvazio">Lendo o Monitoramento no JMS: a análise aparece aqui <b>sozinha</b>.</div>'; el('smfGaveta').innerHTML = ''; return; }
    const T = A.total.total, txts = textos(), idades = (c, base, titulo) => F.GRUPOS_IDADE.map(g => num(c[g.id], Object.assign({ idade: g.id }, base), titulo + ' · ' + g.nome + ' dias'));
    const local = [
      ['nocge', 'Parado dentro do CGE', A.onde.noCge, 'Último bipe foi aqui. É a soma dos fluxos 2, 3 e 4.', 'principal'],
      ['caminho', 'A caminho do CGE', A.onde.caminho, 'A origem expediu para nós e ainda não há bipe de chegada.', ''],
      ['fora', 'Parado fora, tratativa externa', A.onde.fora, 'Pacote problemático registrado em outra unidade, sob nossa responsabilidade. Não entra na visão por fluxo.', '']
    ];
    const ondeHtml = `<div class="smonde">${local.map(c => `<button type="button" class="${c[4]}" data-f='{"local":"${c[0]}"}' data-t="${c[1]}"><span>${c[1]}</span><b>${nf(c[2].total)}</b><em>${pc(c[2].total, T)} do total · <strong>${nf(c[2].mais7)}</strong> com 7 dias ou mais</em><small>${c[3]}</small></button>`).join('')}</div>`;
    const noFluxo = A.fluxos.filter(f => f.id !== 'probext');    // o externo já está no quadro "Parado fora"
    const cards = `<div class="smfluxos" style="--n:${noFluxo.length}">${noFluxo.map(f => `<button type="button" style="--c:${f.cor}" data-f='{"fluxo":"${f.id}"}' data-t="${f.rotulo}"><span>${f.etapa}</span><strong>${f.nome}</strong><b>${nf(f.total)}</b><small>Último status: ${f.status}</small><em>${pc(f.total, T)} do total · <i class="${f.pct7 >= 0.25 ? 'r' : ''}">${pct(f.pct7)}</i> com 7+ dias</em>${F.INTERNOS.includes(f.id) ? `<span class="smct">${A.turnos[f.id].lista.map(t => `<u><i style="background:${t.cor}"></i>${t.nome} <b>${nf(t.total)}</b></u>`).join('')}</span>` : ''}</button>`).join('')}</div>`;
    const linhasTab = A.fluxos.map(f => [`<i class="bola" style="background:${f.cor}"></i>${f.rotulo}`, `<span class="mu">${f.status}</span>`, num(f.total, { fluxo: f.id }, f.nome), pc(f.total, T)].concat(idades(f, { fluxo: f.id }, f.nome), [`<span class="${f.pct7 >= 0.25 ? 'r' : ''}">${pct(f.pct7)}</span>`]));
    linhasTab.push(['<b>Total</b>', '—', `<b>${nf(T)}</b>`, '100,0%'].concat(F.GRUPOS_IDADE.map(g => `<b>${nf(A.total[g.id])}</b>`), [`<b>${pct(A.total.pct7)}</b>`]));
    const s1 = tabela(['Origem (último bipe)', '+1 dia', '+2 a +6', '7+ dias', 'Total'], A.origens.map(o => { const b = { fluxo: 'inbound', onde: o.chave }; return [esc(o.chave), num(o.a1, Object.assign({ idade: 'a1' }, b), o.chave + ' · +1 dia'), num(o.a2, Object.assign({ idade: 'a2' }, b), o.chave + ' · +2 a +6'), num(o.mais7, Object.assign({ idade: 'a7m' }, b), o.chave + ' · 7+ dias', 'r'), num(o.total, b, 'A caminho de ' + o.chave)]; }).concat([totalDe(A.origens, ['a1', 'a2', 'mais7', 'total'])]));
    const rec = A.fluxos.find(f => f.id === 'recebido');
    const s2 = tabela(['Como foi recebido', '+1 dia', '+2 a +6', '7+ dias', 'Total', '%'], A.formas.map(o => { const b = { fluxo: 'recebido', forma: o.id }; return [o.nome, num(o.a1, Object.assign({ idade: 'a1' }, b), o.nome + ' · +1 dia'), num(o.a2, Object.assign({ idade: 'a2' }, b), o.nome + ' · +2 a +6'), num(o.mais7, Object.assign({ idade: 'a7m' }, b), o.nome + ' · 7+ dias', 'r'), num(o.total, b, o.nome), pc(o.total, rec.total)]; }));
    const mxb = Math.max(1, ...A.bases.map(b => b.total));
    const tabBases = tabela(['Base ou centro de distribuição', '+1 dia', '+2 a +6', '+7 a +13', '+14', 'Total', 'Peso'], A.bases.map(b => { const f = { fluxo: 'probext', registro: 'base', onde: b.chave }; return [esc(b.chave)].concat(idades(b, f, b.chave), [num(b.total, f, 'Parado fora · registrado em ' + b.chave), `<i class="smpeso"><u style="width:${(100 * b.total / mxb).toFixed(1)}%"></u></i>`]); }).concat([totalDe(A.bases, ['a1', 'a2', 'a7', 'a14', 'total']).concat([''])]));
    const tabMotivos = id => { const t = A.fluxos.find(f => f.id === id).total; return tabela(['Motivo', 'Pedidos', '%'], A.motivos[id].map(m => [esc(m.chave), nf(m.total), pc(m.total, t)])); };
    const pin = A.fluxos.find(f => f.id === 'probint');
    const sInt = `<div class="smduas"><div><h4>Tempo parado</h4>${tabela(['Tratativa interna', '+1 dia', '+2 a +6', '+7 a +13', '+14', 'Total'], [['Registrada no ' + esc(A.base)].concat(idades(pin, { fluxo: 'probint' }, 'Tratativa interna'), [num(pin.total, { fluxo: 'probint' }, 'Tratativa interna')])])}</div>
      <div><h4>Motivo registrado</h4>${tabMotivos('probint')}</div></div>`;
    const sExt = `<div class="smduas"><div><h4>Onde foi registrado</h4>${tabela(['Onde foi registrado', '+1 dia', '+2 a +6', '+7 a +13', '+14', 'Total'], A.registros.map(r => { const b = { fluxo: 'probext', registro: r.id }; return [esc(r.nome)].concat(idades(r, b, r.nome), [num(r.total, b, 'Parado fora · ' + r.nome)]); }))}</div>
      <div><h4>Motivo registrado</h4>${tabMotivos('probext')}</div></div>
      <h4>Registros por base (${nf(A.bases.length)} ${A.bases.length === 1 ? 'base' : 'bases'}, todas)</h4>${A.bases.length ? tabBases : '<p class="smrod">Nenhum registro em bases.</p>'}`;
    corpo.innerHTML = (avisoLeitura ? `<p class="smaviso">${esc(avisoLeitura)}</p>` : '') +
      bloco('Onde está parado', `${nf(T)} pedidos sob responsabilidade do ${esc(A.base)} sem movimentação · clique para ver os pedidos`, ondeHtml) +
      bloco('Visão por fluxo de processo', `o último status no JMS diz em que etapa o pedido travou · os ${nf(A.onde.fora.total)} parados fora estão no quadro acima`, cards) +
      bloco('Parado no CGE, turno a turno', 'cada fluxo interno pelo turno do último bipe · T1 06h–14h, T2 14h–22h, T3 22h–06h', quadroInterno(), 'cge') +
      bloco('Status × tempo parado', 'faixas do próprio JMS, sem repetir: “+2 dias” = entre 2 e 3 dias', barrasIdade() + tabela(['Fluxo', 'Último status no JMS', 'Total', '% total', '+1 dia', '+2 a +6', '+7 a +13', '+14', '% com 7+ dias'], linhasTab)) +
      bloco('Data da última operação · geral', `quando cada pedido recebeu o último bipe · o dia ${br(A.diaOnda)} concentra a onda mais recente`, colunasData(A.datas, A.fluxos, {}, '')) +
      bloco('Data da última operação · só o que está parado no CGE', `${nf(A.onde.noCge.total)} pedidos: recebidos, ensacados e em tratativa interna · escala própria, mesmas datas do gráfico de cima`, colunasData(A.datasCge, A.fluxos.filter(f => ['recebido', 'ensacado', 'probint'].includes(f.id)), { local: 'nocge' }, 'Parado no CGE · '), 'cge') +
      bloco('1 · A caminho: expedido pela origem e não chegou ao CGE', '', texto(txts.inbound) + s1, 'f1') +
      bloco('2 · Recebido no CGE e não triado/ensacado', '', texto(txts.recebido.concat(textoTurno('recebido'))) + `<div class="smduas"><div>${s2}</div><div><h4>Hora do último bipe em ${br(A.diaOnda)}</h4>${linhasHora()}</div></div>` + turnoATurno('recebido', 'Recebido') + (rec.total ? `<h4>Como foi recebido × turno</h4>${cruzada('Como foi recebido', A.formasTurno, o => ({ fluxo: 'recebido', forma: o.chave }), o => (F.FORMAS.find(f => f.id === o.chave) || {}).nome || o.chave)}` : ''), 'f2') +
      bloco('3 · Ensacado no CGE e não expedido', '', texto(txts.ensacado.concat(textoTurno('ensacado'))) + turnoATurno('ensacado', 'Ensacado') + ensacadoDestinos(), 'f3') +
      bloco('4 · Tratativa interna: problemático no CGE', '', texto(txts.probint.concat(textoTurno('probint'))) + sInt + turnoATurno('probint', 'Tratativa interna') + (pin.total ? `<h4>Motivo × turno</h4>${cruzada('Motivo', A.motivosTurno, o => ({ fluxo: 'probint', motivo: o.chave }))}` : ''), 'f4') +
      bloco('Tratativa externa: problemático parado fora do CGE', '', texto(txts.probext) + sExt, 'f5') +
      bloco('Prioridades sugeridas', 'montadas a partir dos números acima', `<ol class="smprio">${prioridades().map(p => `<li><b>${p[0]}:</b> ${p[1]}</li>`).join('')}</ol>`) +
      '<p class="smrod nota">O “onde” vem do último bipe registrado no JMS: mostra onde o processo parou, e não garante onde o pacote está fisicamente. A forma de recebimento é identificada pelo tipo de leitor (balança do sorter, equipamento ou coletor); nomes de pessoas não são guardados.</p>';
    desenharGaveta();
  }

  /* ---------- planilhas ---------- */
  function baixar(buf, nome) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); a.download = nome; a.click(); }
  function folha(wb, nome, titulo, cab, larg, linhas) {
    const ws = wb.addWorksheet(nome, { views: [{ state: 'frozen', ySplit: 3, showGridLines: false }] });
    larg.forEach((w, i) => { ws.getColumn(i + 1).width = w; });
    ws.getCell('A1').value = titulo; ws.getCell('A1').font = { bold: true, size: 13 };
    cab.forEach((h, i) => { const c = ws.getCell(3, i + 1); c.value = h; c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFC8102E' } }; });
    linhas.forEach(l => ws.addRow(l));
    if (linhas.length) ws.autoFilter = { from: { row: 3, column: 1 }, to: { row: 3 + linhas.length, column: cab.length } };
    return ws;
  }
  const CAB = ['Pedido', 'Fluxo', 'Dias parado', 'Último bipe', 'Turno', 'Onde', 'Próxima parada', 'Status', 'Viagem', 'Como foi recebido', 'Motivo'], LARG = [20, 30, 12, 20, 8, 22, 16, 30, 20, 24, 38];
  const linhaX = l => [l.pedido, F.FLUXOS.find(f => f.id === l.fluxo).nome, l.dias === null ? '' : l.dias, l.quando, l.turno, l.onde, l.proxima, l.status, l.viagem, (F.FORMAS.find(f => f.id === l.forma) || {}).nome || '', l.motivo];
  const limpo = h => h.replace(/<[^>]+>/g, '');
  async function exportar() {
    if (!A) return;
    aviso('Montando a planilha da análise…');
    el('smfExportar').disabled = true;
    const totalLinhas = A.linhas.length; let gravadas = 0;
    comecar('Gerando a planilha', 'Montando o resumo e as tabelas…'); await respirar();
    const wb = new ExcelJS.Workbook(); wb.creator = 'Painel CGE';
    const quandoTxt = new Date(quando).toLocaleString('pt-BR'), idade = c => F.GRUPOS_IDADE.map(g => c[g.id]);
    // primeira aba: a tela, com a mesma ordem, cores, cartões, tabelas, textos e gráficos
    const tx = textos(), txtLimpo = l => l.filter(Boolean).map(limpo);
    SMFLUXOXLSX.painel(wb, { A, F, quando: quandoTxt, aviso: avisoLeitura, textos: { inbound: txtLimpo(tx.inbound), recebido: txtLimpo(tx.recebido), ensacado: txtLimpo(tx.ensacado), probint: txtLimpo(tx.probint), probext: txtLimpo(tx.probext) }, prioridades: prioridades().map(p => [p[0], limpo(p[1])]) });
    await respirar();
    folha(wb, 'Por fluxo', `Sem movimentação por fluxo · ${A.base} · ${quandoTxt}`, ['Fluxo', 'Último status', 'Total', '% total', '+1 dia', '+2 a +6', '+7 a +13', '+14', '% com 7+ dias'], [34, 48, 10, 10, 10, 10, 10, 10, 14], A.fluxos.map(f => [f.rotulo, f.status, f.total, pc(f.total, A.total.total)].concat(idade(f), [pct(f.pct7)])).concat([['Total', '', A.total.total, '100,0%'].concat(idade(A.total), [pct(A.total.pct7)])]));
    folha(wb, 'Onde está parado', 'Pelo último bipe', ['Onde', 'Pedidos', 'Com 7 dias ou mais'], [36, 12, 20], [['Parado dentro do CGE', A.onde.noCge.total, A.onde.noCge.mais7], ['A caminho do CGE', A.onde.caminho.total, A.onde.caminho.mais7], ['Parado fora, tratativa externa', A.onde.fora.total, A.onde.fora.mais7]].concat(A.onde.outro.total ? [['Outro status', A.onde.outro.total, A.onde.outro.mais7]] : []));
    const porData = (nome, titulo, datas) => folha(wb, nome, titulo, ['Data do último bipe', 'A caminho', 'Recebido', 'Ensacado', 'Tratativa interna', 'Tratativa externa', 'Outro', 'Total'], [20, 12, 12, 12, 21, 14, 10, 10], datas.filter(o => o.total).map(o => [o.dia.split('-').reverse().join('/'), o.inbound, o.recebido, o.ensacado, o.probint, o.probext, o.outro, o.total]));
    porData('Por data (geral)', 'Pedidos por data do último bipe', A.datas);
    porData('Por data (no CGE)', 'Só o que está parado dentro do CGE', A.datasCge);
    const nomeFluxo = id => (id === 'interno' ? 'Total no CGE' : F.FLUXOS.find(f => f.id === id).nome);
    folha(wb, 'Turno a turno no CGE', 'Fluxos internos pelo turno do último bipe', ['Fluxo', 'Turno', 'Horário', '+1 dia', '+2 a +6', '+7 a +13', '+14', 'Total', '% com 7+ dias'], [34, 8, 14, 10, 10, 10, 10, 10, 14], [].concat(...F.INTERNOS.concat('interno').map(id => A.turnos[id].lista.map(o => [nomeFluxo(id), o.nome, o.janela].concat(idade(o), [o.total, pct(o.pct7)])))));
    folha(wb, 'Tempo parado x turno', 'Fluxos internos: faixas de dias do JMS divididas por turno', ['Fluxo', 'Tempo parado', 'T1', 'T2', 'T3', 'Total'], [34, 16, 10, 10, 10, 10], [].concat(...F.INTERNOS.concat('interno').map(id => F.AGING.map(a => { const v = A.turnos[id].lista.map(o => o.exatos[a]); return [nomeFluxo(id), '+' + a + (a > 1 ? ' dias' : ' dia')].concat(v, [v[0] + v[1] + v[2]]); }))));
    folha(wb, 'Ensacado por destino', 'Etapa 3: ensacado e não expedido, pela próxima parada', ['Destino (próxima parada)', 'T1', 'T2', 'T3', '+1 dia', '+2 a +6', '+7 a +13', '+14', 'Total', '% com 7+ dias'], [34, 9, 9, 9, 10, 10, 10, 10, 10, 14], A.destinos.map(o => [o.chave, o.turnos.T1, o.turnos.T2, o.turnos.T3].concat(idade(o), [o.total, pct(o.pct7)])));
    folha(wb, 'Origens a caminho', 'Etapa 1: expedido pela origem e não recebido', ['Origem', '+1 dia', '+2 a +6', '7+ dias', 'Total'], [28, 10, 10, 10, 10], A.origens.map(o => [o.chave, o.a1, o.a2, o.mais7, o.total]));
    folha(wb, 'Como foi recebido', 'Etapa 2: recebido e não ensacado', ['Forma', '+1 dia', '+2 a +6', '7+ dias', 'Total'], [28, 10, 10, 10, 10], A.formas.map(o => [o.nome, o.a1, o.a2, o.mais7, o.total]));
    const pinX = A.fluxos.find(f => f.id === 'probint');
    folha(wb, 'Resumo trat. interna', 'Tratativa interna: problemático no CGE', ['Motivo', 'Pedidos', '+1 dia', '+2 a +6', '+7 a +13', '+14'], [60, 12, 10, 10, 10, 10], A.motivos.probint.map(m => [m.chave, m.total].concat(idade(m))).concat([['Total', pinX.total].concat(idade(pinX))]));
    folha(wb, 'Resumo trat. externa', 'Parado fora, tratativa externa: onde foi registrado e bases', ['Local', '+1 dia', '+2 a +6', '+7 a +13', '+14', 'Total'], [36, 10, 10, 10, 10, 10], A.registros.map(r => [r.nome].concat(idade(r), [r.total])).concat([['', '', '', '', '', '']], A.bases.map(b => [b.chave].concat(idade(b), [b.total]))));
    const t = textos();
    folha(wb, 'Leitura e prioridades', 'Textos calculados a partir dos números', ['Parte', 'Texto'], [28, 150], [].concat(...[['A caminho', t.inbound], ['Recebido', t.recebido], ['Ensacado', t.ensacado], ['Tratativa interna', t.probint], ['Tratativa externa', t.probext]].map(p => p[1].filter(Boolean).map(x => [p[0], limpo(x)])), prioridades().map(p => ['Prioridade: ' + p[0], limpo(p[1])]))).eachRow(r => { r.getCell(2).alignment = { wrapText: true, vertical: 'top' }; });
    for (const f of A.fluxos) {
      const L = A.linhas.filter(l => l.fluxo === f.id).sort((a, b) => (b.dias || 0) - (a.dias || 0));
      const ws = folha(wb, f.rotulo.replace('.', '').slice(0, 31).replace(/[\\/?*\[\]:]/g, ''), `${f.longo} · ${nf(f.total)} pedidos`, CAB, LARG, []);
      for (let i = 0; i < L.length; i += 2000) {
        ws.addRows(L.slice(i, i + 2000).map(linhaX)); gravadas += Math.min(2000, L.length - i);
        andamento(0.05 + 0.75 * gravadas / totalLinhas, 'Gerando a planilha', `Aba “${f.nome}” · ${nf(gravadas)} de ${nf(totalLinhas)} pedidos gravados`); await respirar();
      }
      if (L.length) ws.autoFilter = { from: { row: 3, column: 1 }, to: { row: 3 + L.length, column: CAB.length } };
    }
    andamento(0.85, 'Fechando o arquivo Excel', 'Esta última parte pode levar alguns segundos em listas grandes…'); await respirar();
    baixar(await wb.xlsx.writeBuffer(), `SemMov_onde_esta_parado_${new Date(quando).toISOString().slice(0, 10)}.xlsx`); aviso('Planilha da análise exportada.');
    encerrar('ok', 'Planilha gerada', `${nf(totalLinhas)} pedidos no arquivo, que está nos downloads`); el('smfExportar').disabled = false;
  }
  async function acao(a) {
    const L = selecionadas();
    if (a === 'fechar') { sel = null; desenharGaveta(); }
    else if (a === 'mais') { sel.limite += 500; desenharGaveta(); }
    else if (a === 'copiar') { const t = L.map(l => l.pedido).join('\n'); try { await navigator.clipboard.writeText(t); } catch (_) { const x = document.createElement('textarea'); x.value = t; document.body.appendChild(x); x.select(); document.execCommand('copy'); x.remove(); } aviso(`${nf(L.length)} pedido(s) copiado(s).`); }
    else if (a === 'baixar') { const wb = new ExcelJS.Workbook(); folha(wb, 'Pedidos', `${sel.titulo} · ${nf(L.length)} pedidos`, CAB, LARG, L.map(linhaX)); baixar(await wb.xlsx.writeBuffer(), 'SemMov_lista.xlsx'); aviso(`Lista exportada: ${nf(L.length)} pedidos.`); }
  }

  el('smfArea').addEventListener('click', e => {
    const a = e.target.closest('[data-acao]'); if (a) { acao(a.dataset.acao); return; }
    const b = e.target.closest('[data-f]'); if (b && A) { sel = { f: JSON.parse(b.dataset.f), titulo: b.dataset.t, busca: '', limite: 200 }; desenharGaveta(); }
  });
  el('smfArea').addEventListener('input', e => { if (e.target.id === 'smfBusca') { sel.busca = e.target.value.trim(); sel.limite = 200; desenharGaveta(); } });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && sel) { sel = null; desenharGaveta(); } });
  el('smfAtualizar').onclick = () => { falhou = 0; ler(); };
  el('smfCancelar').onclick = () => { if (ctrl) ctrl.abort(); };
  el('smfExportar').onclick = () => exportar().catch(e => { aviso('Não consegui exportar: ' + e.message, true); encerrar('erro', 'A planilha não foi gerada', e.message); el('smfExportar').disabled = false; });
  const modo = m => { document.querySelectorAll('[data-smmodo]').forEach(b => b.classList.toggle('on', b.dataset.smmodo === m)); el('smfArea').hidden = m !== 'fluxo'; el('smAntigo').hidden = m === 'fluxo'; automatico(); };
  document.querySelectorAll('[data-smmodo]').forEach(b => { b.onclick = () => modo(b.dataset.smmodo); });
  desenhar(); modo('fluxo');
  setInterval(automatico, 30e3); document.addEventListener('visibilitychange', automatico);
})();
