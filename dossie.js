// DOSSIÊ dos prazos (SC→HUB e SC→SC): o que aconteceu com cada viagem, por que a janela não dava tempo, o que ficou mais de 24 h
// parado, o trajeto e o tempo de processamento. Lógica pura, sem DOM. Só usa horários e quantidades.
// Regra de honestidade: o veredito diz o que os horários provam; o que depende de gente, fila ou estatística vai como "falta confirmar".
(function (root) {
  'use strict';
  const CR = () => root.CausaRaiz || (typeof require === 'function' ? require('./causaraiz.js') : null);
  const JN = () => root.Janela || (typeof require === 'function' ? require('./janela.js') : null);
  const H = 3600000, M = 60000;
  const U = () => CR().util;
  const dif = (a, b) => (a != null && b != null ? (a - b) / M : null);
  const med = a => U().mediana(a);
  const q = (a, p) => U().quantil(a, p);
  const dur = v => U().dur(v);
  const nf = v => U().nf(v);
  const pc = (n, d) => U().pc(n, d);
  const hm = t => (t == null ? '—' : U().hm(t));
  const quando = t => (t == null ? '—' : U().dm(U().dia(t)) + ' ' + U().hm(t));
  const saidaDe = x => (x.bipeSaida != null ? x.bipeSaida : x.saida);
  const fimNoCge = x => (x.saida != null ? x.saida : x.bipeSaida);
  const contar = (l, f) => { const o = new Map(); for (const x of l) { const k = f(x); if (k != null && k !== '') o.set(k, (o.get(k) || 0) + 1); } return Array.from(o).sort((a, b) => b[1] - a[1]); };
  const agrupar = (l, f) => { const o = new Map(); for (const x of l) { const k = f(x); let g = o.get(k); if (!g) o.set(k, (g = [])); g.push(x); } return o; };
  const soma = (l, f) => l.reduce((s, x) => s + (f(x) || 0), 0);
  const minimoDe = l => l.reduce((m, x) => (x != null && (m == null || x < m) ? x : m), null);
  const maximoDe = l => l.reduce((m, x) => (x != null && (m == null || x > m) ? x : m), null);
  /** quantos valores de uma lista ordenada são <= v */
  const ate = (o, v) => { let a = 0, b = o.length; while (a < b) { const m = (a + b) >> 1; if (o[m] > v) b = m; else a = m + 1; } return a; };
  const chaveViagem = x => String(x.viagemCheg || '').trim().toUpperCase() || '(sem viagem de chegada)';
  const unid = un => (un === 'remessas' ? { um: 'remessa', Um: 'Remessa', todos: 'remessas', fem: true } : { um: 'pedido', Um: 'Pedido', todos: 'pedidos', fem: false });

  const CONFIRMAR = {
    PLANO_CURTO: 'se o tempo de processamento de referência vale para esta linha (é uma estatística do período, não uma regra fixa)',
    FILA: 'docas abertas e quem decidiu a ordem de chamada neste horário',
    ESPERA: 'o motivo de o veículo não ter sido chamado: doca, lacre, documento ou orientação',
    DESCARGA_LENTA: 'o quadro e a doca usada nesta descarga (volume solto, equipamento ou equipe)',
    LOTE_PICO: 'o quadro do turno e os postos abertos no pico',
    LOTE_NORMAL: 'o quadro do turno, postos abertos e a ordem de processamento',
    PATIO: 'a operação deste veículo: gerar de novo lendo mais horas',
    DADOS: 'os bipes e horários que faltam no relatório'
  };

  // ------------------------------------------------------------------ a frase de cada motivo, para um grupo de perdas (ou uma só)
  function clausula(id, g, c) {
    const mf = f => med(g.map(f));
    const v = c.v, atraso = mf(x => dif(x.cheg, x.plan)), sobra = mf(x => dif(x.corte, x.cheg)), folgaPlano = mf(x => dif(x.corte, x.plan));
    const prontoAntes = mf(x => dif(x.corte, x.pronto)), chegPronto = mf(x => dif(x.pronto, x.cheg)), prontoSai = mf(x => dif(saidaDe(x), x.pronto));
    const saiDepois = mf(x => dif(x.saida, x.corte)), bipeDepois = mf(x => dif(saidaDe(x), x.corte));
    const min = c.minimo;
    const espera = v && v.espera != null ? v.espera : null;
    switch (id) {
      case 'VEICULO': {
        const origem = mf(x => dif(x.saidaOrigem, x.saidaOrigemPlan));
        return `o veículo chegou ${dur(atraso)} depois do planejado` + (sobra == null ? '' : sobra < 0 ? ` e ${dur(-sobra)} depois do corte` : `, sobrando só ${dur(sobra)} até o corte${min != null ? ` (o processamento de referência é ${dur(min)})` : ''}`)
          + (origem != null && origem > 30 ? `; já saiu da origem ${dur(origem)} atrasado` : '');
      }
      case 'PLANO_DEPOIS': return `o planejamento marcava a chegada para ${dur(folgaPlano == null ? null : -folgaPlano)} DEPOIS do corte: mesmo no horário não havia como cumprir`;
      case 'PLANO_CURTO': return `o planejamento deixava só ${dur(folgaPlano)} entre a chegada prevista e o corte, contra ${dur(min)} de processamento de referência (faltavam ${min != null && folgaPlano != null ? dur(Math.max(0, min - folgaPlano)) : '—'})`;
      case 'SEM_VIAGEM': return `a carga estava descarregada${prontoAntes != null && prontoAntes > 0 ? ' ' + dur(prontoAntes) + ' antes do corte' : ''}, mas não havia viagem de saída ativa para o destino`;
      case 'FIFO_DESCARGA': {
        const b = v && v.furaram ? (v.furaram.find(x => x.motivo !== 'corte mais cedo') || v.furaram[0]) : null;
        return `a ordem de descarga não foi respeitada: o veículo esperou ${dur(espera)} e ${v ? nf(v.nSemMotivo) : '—'} veículo(s) que chegaram depois descarregaram antes, sem corte mais cedo${b ? ` (o primeiro: ${b.id}, chegou ${quando(b.chegada)} e começou ${hm(b.inicio)})` : ''}`;
      }
      case 'DESCARGA_PARADA': return `o veículo esperou ${dur(espera)} e nesse intervalo a descarga da base ficou ${c.parado ? dur(c.parado) : 'um período'} sem nenhum bipe`;
      case 'FILA': return `o veículo esperou ${dur(espera)} para descarregar, com ${v ? nf(v.filaNaChegada) : '—'} veículo(s) já na fila quando chegou (o comum é até ${c.filaTipica == null ? '—' : Math.round(c.filaTipica)})`;
      case 'ESPERA': return `o veículo esperou ${dur(espera)} para começar a descarregar sem fila nem parada que explique`;
      case 'DESCARGA_LENTA': return `a descarga do veículo foi demorada: ${v && v.duracao != null ? dur(v.duracao) + ' do 1º bipe até 95%' : dur(chegPronto) + ' da chegada até o bipe'}`;
      case 'PATIO': return `chegou antes do corte, mas só foi descarregado ${dur(chegPronto)} depois da chegada, já fora da janela (a operação deste veículo não está nas horas lidas)`;
      case 'FIFO_PISO': return `já estava descarregado ${dur(prontoAntes)} antes do corte e ficou, enquanto carga descarregada pelo menos 30 min depois, para o mesmo destino, saiu no prazo`;
      case 'LOTE_PICO': return `o lote inteiro ficou retido em horário de pico: ${dur(prontoSai)} da descarga até o bipe de saída${c.okProntoSai != null ? ` (quem cumpre leva ${dur(c.okProntoSai)})` : ''}`;
      case 'LOTE_NORMAL': return `o lote inteiro ficou retido com volume normal: ${dur(prontoSai)} da descarga até o bipe de saída${c.okProntoSai != null ? ` (quem cumpre leva ${dur(c.okProntoSai)})` : ''}`;
      case 'LOTE_PONTUAL': return `ficou para trás enquanto o restante do mesmo veículo saiu no prazo (bipe de saída ${dur(bipeDepois)} depois do corte)`;
      case 'INTERNO': return `estava descarregado ${dur(prontoAntes)} antes do corte, mas o bipe de saída só veio ${dur(bipeDepois)} depois do corte`;
      case 'SAIDA': return `foi carregado a tempo e o caminhão saiu ${dur(saiDepois)} depois do corte`;
      default: return 'o relatório não traz bipe, horário ou rota suficientes para explicar';
    }
  }

  function contexto(R, D) {
    const F = D.fifo, E = D.equipe;
    const veic = new Map(); if (F) for (const v of F.veiculos) veic.set(v.id, v);
    const ok = (R.todas || []).filter(x => x.st === 'ok');
    const okProntoSai = med(ok.map(x => dif(saidaDe(x), x.pronto)));
    return { veic, F, E, ok, okProntoSai, minimo: R.minimo };
  }
  function ctxDe(C, chave, g) {
    const v = C.veic.get(chave) || null;
    const cheg = med(g.map(x => x.cheg));
    const ini = v && v.inicio != null ? v.inicio : med(g.map(x => x.pronto));
    const I = C.E ? JN().noIntervalo(C.E, cheg, ini) : null;
    return { v, minimo: C.minimo, okProntoSai: C.okProntoSai, filaTipica: C.F ? C.F.filaTipica : null, parado: I ? I.parado : null, aparelhos: I ? I.aparelhosDesc : null, tipico: C.E ? C.E.tipicoDesc : null, intervalo: I };
  }

  /** frase de justificativa de UMA perda, com o trajeto e os horários dela */
  function justificador(R, D) {
    const C = contexto(R, D), J = JN(), cache = new Map();
    return x => {
      if (x.st === 'sr') return `Sem rota secundária cadastrada para ${x.destino || 'o destino'}: não há corte para cumprir.`;
      if (x.st === 'ok') return '';
      const k = chaveViagem(x), v = C.veic.get(k) || null;
      let base = cache.get(k); if (!base) { base = { v, minimo: C.minimo, okProntoSai: C.okProntoSai, filaTipica: C.F ? C.F.filaTipica : null, tipico: C.E ? C.E.tipicoDesc : null }; cache.set(k, base); }
      let c = base;
      if (x.final === 'DESCARGA_PARADA') { const I = C.E ? J.noIntervalo(C.E, x.cheg, v && v.inicio != null ? v.inicio : x.pronto) : null; c = Object.assign({}, base, { parado: I ? I.parado : null }); }
      const T = [];
      if (x.cheg != null) T.push(`Chegou ${quando(x.cheg)}${x.plan != null ? ` (plano ${quando(x.plan)})` : ''}`);
      else if (x.plan != null) T.push(`Chegada planejada ${quando(x.plan)}, sem chegada registrada`);
      if (x.corte != null) T.push(`corte ${quando(x.corte)}`);
      if (x.pronto != null) T.push(`descarregado ${quando(x.pronto)}`);
      if (x.bipeSaida != null) T.push(`bipe de saída ${quando(x.bipeSaida)}`);
      T.push(x.saida != null ? `saiu ${quando(x.saida)}${x.viagemSaida ? ' na viagem ' + x.viagemSaida : ''}` : 'sem saída no relatório');
      const motivo = clausula(x.final, [x], c);
      return T.join(', ') + '. Motivo: ' + motivo + '.';
    };
  }

  // ------------------------------------------------------------------ o que deu certo com quem passou no horário
  /** compara as perdas de um veículo com quem cumpriu: primeiro no próprio veículo; sem ninguém, na mesma janela e destino */
  function deuCerto(g, ok, naJanela, un) {
    let base = ok, onde = 'do mesmo veículo';
    if (base.length < 5) {
      const chaves = new Set(g.map(x => x.corte + '|' + x.destino));
      const outros = []; for (const k of chaves) for (const x of naJanela.get(k) || []) outros.push(x);
      if (outros.length >= 5) { base = outros; onde = 'de outros veículos, na mesma janela e destino'; }
    }
    if (!base.length) return { base: 0, onde: '', texto: 'Ninguém desta viagem nem da mesma janela e destino cumpriu o prazo neste relatório: não há com quem comparar.', diferencas: [] };
    const m = (l, f) => med(l.map(f));
    const medidas = [
      ['chegada', 'chegaram', 'antes do corte', x => dif(x.corte, x.cheg), true],
      ['descarga', 'foram descarregados', 'depois da chegada', x => dif(x.pronto, x.cheg), false],
      ['interno', 'receberam o bipe de saída', 'depois da descarga', x => dif(saidaDe(x), x.pronto), false],
      ['saida', 'esperaram o caminhão sair por', 'depois do bipe', x => dif(x.saida, x.bipeSaida), false]
    ];
    const frases = [], diferencas = [];
    for (const [id, verbo, comp, f, maiorMelhor] of medidas) {
      const a = m(base, f), b = m(g, f); if (a == null) continue;
      const diz = v => (id === 'chegada' && v < 0 ? dur(-v) + ' depois do corte' : dur(v));
      frases.push(`${verbo} ${id === 'chegada' && a < 0 ? diz(a) : dur(a) + ' ' + comp}${b == null ? '' : ` (quem perdeu: ${diz(b)})`}`);
      if (b != null) { const d = maiorMelhor ? a - b : b - a; if (d >= 15) diferencas.push({ id, min: d }); }
    }
    diferencas.sort((x, y) => y.min - x.min);
    const corteOk = m(base, x => x.corte), corteFora = m(g, x => x.corte);
    const mesmoCorte = corteOk != null && corteFora != null && Math.abs(dif(corteOk, corteFora)) < 30;
    const sobreCorte = corteOk == null || corteFora == null ? '' : mesmoCorte ? ' O corte era o mesmo: a diferença está no que aconteceu no CGE ou na chegada.' : corteOk > corteFora ? ` Atenção: quem cumpriu tinha corte mais tarde (${quando(corteOk)} contra ${quando(corteFora)}).` : ` Quem cumpriu tinha até corte mais cedo (${quando(corteOk)} contra ${quando(corteFora)}).`;
    const nomes = { chegada: 'chegar com mais antecedência', descarga: 'descarregar mais rápido', interno: 'andar mais rápido da descarga até o bipe de saída', saida: 'o caminhão sair logo depois do bipe' };
    const decisivo = diferencas.length ? ` O que fez a diferença: ${nomes[diferencas[0].id]} (${dur(diferencas[0].min)} a favor).` : ' Nenhuma etapa se diferenciou em 15 minutos ou mais: a diferença está volume a volume.';
    return { base: base.length, onde, diferencas, mesmoCorte, texto: `${nf(base.length)} ${un.todos} ${onde} cumpriram: ${frases.join('; ')}.${sobreCorte}${decisivo}` };
  }

  // ------------------------------------------------------------------ quanto dá para confiar
  function assertividade(R, D) {
    const L = R.linhas || [], n = L.length, J = JN();
    const tipo = x => (J.FINAL[x.final] ? J.FINAL[x.final].prova : 'sem dado');
    const comprovado = L.filter(x => tipo(x) === 'comprovado').length, indicio = L.filter(x => tipo(x) === 'indício').length, semDado = n - comprovado - indicio;
    const veic = new Set(D.fifo ? D.fifo.veiculos.filter(v => !v.parcial).map(v => v.id) : []);
    const campos = [
      ['Perdas com horário de corte', L.filter(x => x.corte != null).length],
      ['Perdas com chegada planejada', L.filter(x => x.plan != null).length],
      ['Perdas com chegada real', L.filter(x => x.cheg != null).length],
      ['Perdas com horário de descarga', L.filter(x => x.pronto != null).length],
      ['Perdas com horário de saída', L.filter(x => x.saida != null || x.bipeSaida != null).length],
      ['Perdas cujo veículo teve a operação lida (fila e FIFO)', L.filter(x => veic.has(String(x.viagemCheg || '').toUpperCase())).length]
    ].map(([nome, q]) => ({ nome, n: q, total: n, parte: n ? q / n : 0 }));
    const parte = n ? comprovado / n : 0;
    const nivel = !n ? 'SEM PERDAS' : !R.temOk ? 'BAIXA' : parte >= 0.8 ? 'ALTA' : parte >= 0.5 ? 'MÉDIA' : 'BAIXA';
    const avisos = [];
    if (!R.temOk) avisos.push('Os pedidos no prazo não foram lidos: escolha “Todas as linhas” para comparar com quem cumpriu.');
    if (!D.temOperacao) avisos.push('A operação do SC não foi lida: sem FIFO de descarga, fila e paradas.');
    else if (n && campos[5].parte < 0.7) avisos.push(`Só ${pc(campos[5].n, n)} das perdas vieram em veículos com a operação lida: leia mais horas para fechar o resto.`);
    if (D.divergencias && D.divergencias.length) avisos.push(`Leitura da operação com ${nf(D.divergencias.length)} aviso(s): ${D.divergencias.slice(0, 3).join('; ')}.`);
    return { n, comprovado, indicio, semDado, parte, nivel, campos, avisos };
  }

  // ------------------------------------------------------------------ viagem por viagem
  function viagens(R, D) {
    const C = contexto(R, D), J = JN(), FINAL = J.FINAL, un = unid(R.unidade);
    const todas = agrupar(R.todas || [], chaveViagem);
    const fora = agrupar(R.linhas || [], chaveViagem);
    const naJanela = agrupar((R.todas || []).filter(x => x.st === 'ok'), x => x.corte + '|' + x.destino);
    const out = [];
    for (const [id, g] of fora) {
      const t = todas.get(id) || g, ok = t.filter(x => x.st === 'ok'), v = C.veic.get(id) || null, semViagem = id.charAt(0) === '(';
      const cheg = v ? v.chegada : med(t.map(x => x.cheg)), plan = med(t.map(x => x.plan));
      const prontos = t.map(x => x.pronto).filter(x => x != null);
      const motivos = contar(g, x => x.final).map(([m, n]) => {
        const sub = g.filter(x => x.final === m);
        return { id: m, n, parte: n / g.length, nome: FINAL[m].nome, quem: FINAL[m].quem, acao: FINAL[m].acao, prova: FINAL[m].prova, frase: clausula(m, sub, ctxDe(C, id, sub)), confirmar: CONFIRMAR[m] || '' };
      });
      const principal = motivos[0];
      const outros = motivos.slice(1).filter(m => m.parte >= 0.1 || m.n >= 100).slice(0, 3);
      const provadas = soma(motivos.filter(m => m.prova === 'comprovado'), m => m.n);
      const certeza = provadas / g.length >= 0.9 ? 'Comprovado pelos horários' : provadas ? `Comprovado em ${pc(provadas, g.length)}; o resto é indício` : 'Indício: falta confirmar';
      const falta = Array.from(new Set(motivos.filter(m => (m.id === principal.id || m.parte >= 0.1) && m.confirmar).map(m => m.confirmar)));
      const ctx = ctxDe(C, id, g);
      const durEntre = (a, b) => (a != null && b != null ? dif(b, a) : null);
      const tempo = l => ({ chegadaDescarga: med(l.map(x => dif(x.pronto, x.cheg))), descargaBipe: med(l.map(x => dif(saidaDe(x), x.pronto))), bipeSaida: med(l.map(x => dif(x.saida, x.bipeSaida))), total: med(l.map(x => dif(fimNoCge(x), x.cheg))) });
      const o = {
        id, semViagem, linha: (t.find(x => x.rotaCheg) || {}).rotaCheg || (v ? v.nome : ''), origem: contar(t, x => x.origem).slice(0, 3).map(a => a[0]).join(', '),
        saidaOrigemPlan: (t.find(x => x.saidaOrigemPlan != null) || {}).saidaOrigemPlan, saidaOrigem: (t.find(x => x.saidaOrigem != null) || {}).saidaOrigem, fase: (contar(g, x => x.fase)[0] || [''])[0],
        plan, cheg, atrasoChegada: dif(cheg, plan), deslacre: v ? v.deslacre : med(t.map(x => x.deslacre)), inicio: v ? v.inicio : null, fim: v ? v.fim : null,
        espera: v ? v.espera : null, duracao: v ? v.duracao : null, lidaNaOperacao: !!v, pacotesBipados: v ? v.pacotes : null,
        fila: v ? v.filaNaChegada : null, nPassaram: v ? v.nSemMotivo : null, passaram: v && v.furaram ? v.furaram.filter(x => x.motivo !== 'corte mais cedo') : [], ganho: v ? v.ganho : null,
        parado: ctx.intervalo ? ctx.intervalo.parado : null,
        primeiroPronto: minimoDe(prontos), medianaPronto: med(prontos), ultimoPronto: maximoDe(prontos),
        total: t.length, noPrazo: ok.length, atrasados: g.length, pacotes: soma(t, x => x.pk), pacotesAtrasados: soma(g, x => x.pk),
        cortes: contar(g, x => x.corte).slice(0, 4).map(([c, n]) => ({ corte: c, n })),
        destinos: contar(g, x => x.destino).slice(0, 5).map(([d, n]) => ({ destino: d, fora: n, noPrazo: ok.filter(x => x.destino === d).length })),
        parados: g.filter(x => x.parado).length, tFora: tempo(g), tOk: tempo(ok), motivos, principal, certeza, falta
      };
      o.deuCerto = deuCerto(g, ok, naJanela, un);
      o.porEtapa = porEtapa(g);
      // o veredito: o que bate o martelo
      const quem = principal.quem;
      o.veredito = `${g.length === 1 ? 'A única perda (1 ' + un.um + ')' : (principal.parte >= 0.995 ? 'Todas as perdas' : pc(principal.n, g.length) + ' das perdas') + ' (' + nf(principal.n) + ' de ' + nf(g.length) + ' ' + un.todos + ')'}: ${principal.frase}.`
        + (outros.length ? ' Também: ' + outros.map(m => `${nf(m.n)} porque ${m.frase}`).join('; ') + '.' : '');
      o.responsavel = quem;
      // a história em ordem
      const f = [];
      if (semViagem) f.push(`Não há viagem de chegada no relatório para ${nf(g.length)} ${un.todos}.`);
      if (o.saidaOrigem != null) f.push(`Saiu da origem ${quando(o.saidaOrigem)}${o.saidaOrigemPlan != null ? ` (plano ${quando(o.saidaOrigemPlan)}${Math.abs(dif(o.saidaOrigem, o.saidaOrigemPlan)) > 15 ? ', ' + (o.saidaOrigem > o.saidaOrigemPlan ? '+' : '') + dur(dif(o.saidaOrigem, o.saidaOrigemPlan)) : ', no horário'})` : ''}.`);
      if (cheg != null) f.push(`Chegou ao CGE ${quando(cheg)}${plan != null ? ` (plano ${quando(plan)}, ${o.atrasoChegada > 15 ? dur(o.atrasoChegada) + ' atrasado' : o.atrasoChegada < -15 ? dur(-o.atrasoChegada) + ' adiantado' : 'no horário'})` : ''}.`);
      for (const c of o.cortes.slice(0, 2)) if (cheg != null) f.push(`Corte de ${quando(c.corte)} (${nf(c.n)} ${un.todos}): o veículo chegou ${dif(c.corte, cheg) >= 0 ? dur(dif(c.corte, cheg)) + ' antes' : dur(-dif(c.corte, cheg)) + ' depois'}.`);
      if (o.deslacre != null) f.push(`Deslacre ${quando(o.deslacre)}${cheg != null && o.deslacre >= cheg ? ` (${dur(durEntre(cheg, o.deslacre))} depois da chegada)` : ''}.`);
      if (o.inicio != null) f.push(`Descarga começou ${quando(o.inicio)}${o.deslacre != null ? ` (${dur(durEntre(o.deslacre, o.inicio))} depois do deslacre)` : ''}${o.fim != null ? ` e levou ${dur(o.duracao)} até 95% bipado (${nf(o.pacotesBipados)} pacotes)` : ''}.`);
      else if (o.primeiroPronto != null) f.push(`Pacotes deste veículo bipados no CGE entre ${quando(o.primeiroPronto)} e ${quando(o.ultimoPronto)} (metade até ${quando(o.medianaPronto)}).`);
      if (v) f.push(o.nPassaram ? `Na fila: ${nf(o.fila)} veículo(s) ao chegar; ${nf(o.nPassaram)} que chegaram depois passaram na frente sem corte mais cedo.` : `Na fila: ${nf(o.fila)} veículo(s) ao chegar; ninguém passou na frente sem motivo.`);
      if (ctx.intervalo && ctx.intervalo.parado) f.push(`Enquanto esperava, a descarga da base ficou ${dur(ctx.intervalo.parado)} sem nenhum bipe.`);
      f.push(`Trouxe ${nf(o.total)} ${un.todos} neste relatório: ${nf(o.noPrazo)} no prazo e ${nf(o.atrasados)} fora. Para ${o.destinos.slice(0, 3).map(d => `${d.destino} (${nf(d.fora)} fora, ${nf(d.noPrazo)} no prazo)`).join(', ')}.`);
      if (o.tFora.descargaBipe != null) f.push(`Tempo no CGE de quem perdeu: ${dur(o.tFora.chegadaDescarga)} da chegada à descarga, ${dur(o.tFora.descargaBipe)} da descarga ao bipe de saída${o.tFora.bipeSaida != null ? `, ${dur(o.tFora.bipeSaida)} do bipe até o caminhão sair` : ''}${o.tOk.descargaBipe != null ? ` (quem cumpriu neste veículo: ${dur(o.tOk.chegadaDescarga)} e ${dur(o.tOk.descargaBipe)})` : ''}.`);
      if (o.porEtapa.length) f.push(`Pacote a pacote (cada perda contra quem cumpriu), a etapa que mais atrasou foi: ${o.porEtapa.map(e => `${e.nome} em ${nf(e.n)} (${dur(e.excesso)} a mais)`).join('; ')}.`);
      if (o.parados) f.push(`${nf(o.parados)} ficaram mais de 24 horas no CGE.`);
      o.fatos = f;
      out.push(o);
    }
    return out.sort((a, b) => b.atrasados - a.atrasados);
  }

  // ------------------------------------------------------------------ por que a janela não dava tempo
  function plano(R, D) {
    const ok = (R.todas || []).filter(x => x.st === 'ok');
    const ref = ok.map(x => dif(x.saida, x.cheg)).filter(v => v != null && v > 0);
    const okPorLinha = agrupar(ok.filter(x => x.corte != null), x => (x.rotaCheg || x.origem) + '|' + hm(x.corte));
    const alvo = (R.linhas || []).filter(x => x.final === 'PLANO_DEPOIS' || x.final === 'PLANO_CURTO');
    const grupos = [];
    for (const [k, g] of agrupar(alvo, x => x.final + '|' + (x.rotaCheg || x.origem) + '|' + (x.corte == null ? '' : hm(x.corte)))) {
      const tipo = k.split('|')[0], linha = g[0].rotaCheg || g[0].origem || '—', corte = g[0].corte == null ? '—' : hm(g[0].corte);
      const folga = med(g.map(x => dif(x.corte, x.plan)));
      const mesmos = okPorLinha.get(linha + '|' + corte) || [];
      const cumpriramIgual = folga == null ? 0 : mesmos.filter(x => { const f = dif(x.corte, x.plan); return f != null && f <= folga + 1; }).length;
      // chegada planejada sugerida: o corte menos o tempo de referência
      const corteEx = g[0].corte, sugerida = R.minimo != null && corteEx != null ? hm(corteEx - R.minimo * M) : '—';
      const antes = med(g.map(x => (x.corte != null && x.plan != null ? x.corte - x.plan : null))), planejada = antes != null && corteEx != null ? corteEx - antes : null;
      const o = { tipo, linha, corte, n: g.length, destinos: contar(g, x => x.destino).slice(0, 3), viagens: contar(g, x => x.viagemCheg).slice(0, 3), folga, planejada: planejada == null ? '—' : hm(planejada),
        falta: tipo === 'PLANO_CURTO' && R.minimo != null && folga != null ? Math.max(0, R.minimo - folga) : null, sugerida, atrasoReal: med(g.map(x => dif(x.cheg, x.plan))), cumpriramIgual, cumpriramLinha: mesmos.length };
      o.explica = tipo === 'PLANO_DEPOIS'
        ? `Chegada planejada às ${o.planejada} para um corte às ${corte}: o plano já nasce ${dur(folga == null ? null : -folga)} atrasado.`
        : `Chegada planejada às ${o.planejada} e corte às ${corte}: sobram ${dur(folga)}. O processamento de referência é ${dur(R.minimo)}, faltam ${dur(o.falta)}.`;
      o.explica += cumpriramIgual ? ` Atenção: ${nf(cumpriramIgual)} desta linha e corte cumpriram com o mesmo plano ou menos, então é apertado, não impossível.` : ' Ninguém desta linha e corte cumpriu com esse plano neste relatório.';
      if (sugerida !== '—') o.explica += ` Para haver folga, a chegada precisa ser planejada até ${sugerida}.`;
      grupos.push(o);
    }
    grupos.sort((a, b) => b.n - a.n);
    return { minimo: R.minimo, amostra: ref.length, rapidos: q(ref, 0.1), meio: med(ref), lentos: q(ref, 0.9), grupos, depois: alvo.filter(x => x.final === 'PLANO_DEPOIS').length, curto: alvo.filter(x => x.final === 'PLANO_CURTO').length };
  }

  // ------------------------------------------------------------------ parados há mais de 24 horas
  const PARADO = {
    SEM_REGISTRO: { nome: 'Sem bipe de saída: não há registro de saída', leitura: 'O relatório não mostra expedição. Os horários não dizem onde o volume ficou: conferir o rastreio e o piso.' },
    SEM_VIAGEM: { nome: 'Nenhuma saída para o destino enquanto esteve parado', leitura: 'No relatório não aparece nenhuma viagem para o destino nesse intervalo.' },
    SOZINHO: { nome: 'Ficou para trás: o resto do lote dele saiu em menos de 24 h', leitura: 'Houve saída para o destino e o restante do mesmo veículo foi embora: separação errada, volume esquecido ou sem bipe.' },
    LOTE: { nome: 'O lote inteiro ficou mais de 24 h, com viagens saindo para o destino', leitura: 'Houve saída para o destino e o lote não embarcou: retenção do lote no processo (fila de triagem ou carregamento).' },
    MISTO: { nome: 'Parte do lote ficou, com viagens saindo para o destino', leitura: 'Houve saída para o destino; só parte do lote embarcou a tempo.' }
  };
  function parados(R) {
    const todas = R.todas || [], un = unid(R.unidade);
    const fimLeitura = maximoDe(todas.map(x => maximoDe([x.saida, x.bipeSaida, x.pronto])));
    for (const x of R.linhas || []) { x.parado = false; x.horasCge = null; }
    const alvo = [];
    for (const x of R.linhas || []) {
      if (x.pronto == null || x.st === 'sr') continue;
      const fim = fimNoCge(x), h = ((fim != null ? fim : fimLeitura) - x.pronto) / H;
      if (h > 24) { x.parado = true; x.horasCge = h; alvo.push(x); }
    }
    const porDestino = agrupar(todas, x => x.destino);
    const info = new Map();
    for (const d of new Set(alvo.map(x => x.destino))) {
      const l = porDestino.get(d) || [];
      const viag = new Map(); for (const x of l) if (x.viagemSaida && x.saida != null && !viag.has(x.viagemSaida)) viag.set(x.viagemSaida, x.saida);
      info.set(d, { saidas: Array.from(viag.values()).sort((a, b) => a - b), cortes: Array.from(new Set(l.map(x => x.corte).filter(v => v != null))).sort((a, b) => a - b),
        itens: l.filter(x => x.pronto != null && fimNoCge(x) != null).map(x => [x.pronto, fimNoCge(x)]) });
    }
    const lote = x => chaveViagem(x) + '|' + x.corte;
    const lotes = new Map();
    for (const x of todas) { if (x.pronto == null) continue; let g = lotes.get(lote(x)); if (!g) lotes.set(lote(x), (g = { n: 0, parados: 0 })); g.n++; const f = fimNoCge(x); if (((f != null ? f : fimLeitura) - x.pronto) / H > 24) g.parados++; }
    const memo = new Map();
    for (const x of alvo) {
      const I = info.get(x.destino), fim = fimNoCge(x), limite = fim != null ? fim : fimLeitura, L = lotes.get(lote(x)) || { n: 1, parados: 1 };
      const saidas = ate(I.saidas, limite - M) - ate(I.saidas, x.pronto);
      const cortes = ate(I.cortes, limite - M) - ate(I.cortes, x.pronto);
      // pacotes descarregados 30 min ou mais depois dele que saíram antes (mesmo destino); calculado uma vez por faixa de 10 min
      const k = x.destino + '|' + Math.floor(x.pronto / (10 * M)) + '|' + Math.floor(limite / (10 * M));
      let passaram = memo.get(k);
      if (passaram == null) { passaram = 0; for (const [p, f] of I.itens) if (p > x.pronto + 30 * M && f < limite) passaram++; memo.set(k, passaram); }
      const parteLote = L.parados / L.n;
      x.paradoCat = fim == null ? 'SEM_REGISTRO' : saidas <= 0 ? 'SEM_VIAGEM' : L.n >= 5 && parteLote <= 0.2 ? 'SOZINHO' : L.n >= 5 && parteLote >= 0.8 ? 'LOTE' : 'MISTO';
      x.paradoInfo = { saidas: Math.max(0, saidas), cortes: Math.max(0, cortes), passaram, loteTotal: L.n, loteParados: L.parados };
      x.paradoTexto = `${Math.round(x.horasCge)} h no CGE (${quando(x.pronto)} até ${fim == null ? 'o fim da leitura, sem saída' : quando(fim)}). Nesse intervalo: ${nf(Math.max(0, saidas))} viagem(ns) para ${x.destino} no relatório, ${nf(passaram)} ${un.todos} descarregad${un.fem ? 'as' : 'os'} depois saíram antes e ${nf(Math.max(0, cortes))} corte(s) do destino passaram. Lote do mesmo veículo: ${nf(L.parados)} de ${nf(L.n)} também passaram de 24 h.`;
    }
    const grupos = contar(alvo, x => x.paradoCat).map(([cat, n]) => {
      const g = alvo.filter(x => x.paradoCat === cat);
      return { cat, n, nome: PARADO[cat].nome, leitura: PARADO[cat].leitura, horas: med(g.map(x => x.horasCge)), maior: maximoDe(g.map(x => x.horasCge)), motivos: contar(g, x => x.final).slice(0, 3), destinos: contar(g, x => x.destino).slice(0, 5), viagens: contar(g, x => x.viagemCheg).slice(0, 4), exemplo: g.slice().sort((a, b) => b.horasCge - a.horasCge)[0] };
    });
    return { total: alvo.length, parte: (R.linhas || []).length ? alvo.length / R.linhas.length : 0, grupos, itens: alvo, fimLeitura };
  }

  // ------------------------------------------------------------------ trajeto e tempo de processamento
  function trajetos(R) {
    const out = [];
    for (const [, g] of agrupar(R.todas || [], x => (x.origem || '—') + '|' + (x.destino || '—'))) {
      const fora = g.filter(x => x.st !== 'ok'), ok = g.filter(x => x.st === 'ok');
      const t = l => ({ chegadaDescarga: med(l.map(x => dif(x.pronto, x.cheg))), descargaBipe: med(l.map(x => dif(saidaDe(x), x.pronto))), bipeSaida: med(l.map(x => dif(x.saida, x.bipeSaida))), total: med(l.map(x => dif(fimNoCge(x), x.cheg))), total90: q(l.map(x => dif(fimNoCge(x), x.cheg)), 0.9) });
      out.push({ origem: g[0].origem || '—', destino: g[0].destino || '—', total: g.length, noPrazo: ok.length, fora: fora.length, pacotes: soma(g, x => x.pk), viagensChegada: new Set(g.map(x => x.viagemCheg).filter(Boolean)).size, viagensSaida: new Set(g.map(x => x.viagemSaida).filter(Boolean)).size, tFora: t(fora), tOk: t(ok), parados: g.filter(x => x.parado).length, motivo: (contar(fora, x => x.final)[0] || [''])[0] });
    }
    return out.sort((a, b) => b.fora - a.fora || b.total - a.total);
  }

  /** R = CausaRaiz.analisar, D = resultado da Janela (finais já atribuídos) */
  function analisar(R, D, op) {
    const P = parados(R);               // primeiro: marca os parados usados no dossiê das viagens
    etapaPorPacote(R);
    return { certeza: assertividade(R, D), viagens: viagens(R, D), plano: plano(R, D), parados: P, trajetos: trajetos(R) };
  }

  // ------------------------------------------------------------------ cada pacote perdido: em que etapa ele ficou para trás
  const PASSOS = [
    ['chegada', 'chegada do veículo (menos tempo até o corte)', x => { const f = dif(x.corte, x.cheg); return f == null ? null : -f; }],
    ['descarga', 'da chegada até ser descarregado', x => dif(x.pronto, x.cheg)],
    ['interno', 'da descarga até o bipe de saída (triagem, ensacamento e carregamento)', x => dif(saidaDe(x), x.pronto)],
    ['saida', 'do bipe de saída até o caminhão sair', x => dif(x.saida, x.bipeSaida)]
  ];
  /** compara cada etapa do pacote com o meio de quem cumpriu: mesma janela e destino; sem 5, a janela; sem 5, o período */
  function etapaPorPacote(R) {
    const ok = (R.todas || []).filter(x => x.st === 'ok');
    const resumo = l => PASSOS.map(([, , f]) => med(l.map(f)));
    const porJD = agrupar(ok, x => x.corte + '|' + x.destino), porJ = agrupar(ok, x => String(x.corte)), geral = resumo(ok), memo = new Map();
    const refDe = x => {
      for (const [m, k, onde] of [[porJD, x.corte + '|' + x.destino, 'mesma janela e destino'], [porJ, String(x.corte), 'mesma janela']]) {
        const l = m.get(k); if (!l || l.length < 5) continue;
        const c = onde + k; if (!memo.has(c)) memo.set(c, { v: resumo(l), onde, n: l.length }); return memo.get(c);
      }
      return { v: geral, onde: 'período inteiro', n: ok.length };
    };
    for (const x of R.linhas || []) {
      x.etapas = null; x.etapaPior = ''; x.etapaExcesso = null;
      if (x.st !== 'fora' || !ok.length) continue;
      const ref = refDe(x);
      x.etapas = PASSOS.map(([id, nome, f], i) => { const v = f(x); return { id, nome, meu: v, ref: ref.v[i], excesso: v == null || ref.v[i] == null ? null : v - ref.v[i] }; });
      x.etapaRef = ref.onde;
      const pior = x.etapas.filter(e => e.excesso != null && e.excesso >= 15).sort((a, b) => b.excesso - a.excesso)[0];
      if (pior) { x.etapaPior = pior.id; x.etapaExcesso = pior.excesso; }
    }
  }
  /** quantos pacotes perdidos de um grupo ficaram para trás em cada etapa */
  function porEtapa(g) {
    return PASSOS.map(([id, nome]) => { const l = g.filter(x => x.etapaPior === id); return { id, nome, n: l.length, excesso: med(l.map(x => x.etapaExcesso)) }; }).filter(e => e.n).sort((a, b) => b.n - a.n);
  }

  // ------------------------------------------------------------------ PLANILHA: poucas abas, cada uma com uma pergunta
  /**
   * info = { total, noPrazo, fora, semRota, taxa, conferencia: [[item, quantidade, texto]] } — números oficiais do relatório
   */
  function sheets(R, titulo, info) {
    const D = R.janela, X = D.dossie, J = JN(), un = unid(R.unidade), Un = un.Um + 's';
    const S = [], abaAtraso = 'Cada atraso';
    const nPk = (R.linhas || []).length, cabe = nPk <= 200000;
    const rows = [], secoes = [];
    const secao = t => { secoes.push(rows.length); rows.push([t, '', '', '', '']); };
    const lin = (a, b, c, d, e) => { rows.push([a, b, c == null ? '' : c, d == null ? '' : d, e == null ? '' : e]); return rows.length + 2; };
    const I = info || {};

    const Ce = X.certeza;
    secao('0. QUANTO DÁ PARA CONFIAR NESTA ANÁLISE');
    lin('Certeza', 'Nível: ' + Ce.nivel, Ce.comprovado, Ce.parte, `${nf(Ce.comprovado)} de ${nf(Ce.n)} perdas têm o motivo provado pelos horários; ${nf(Ce.indicio)} são indício (falta confirmar no pátio ou no quadro) e ${nf(Ce.semDado)} não têm dado.`);
    for (const c of Ce.campos) lin('Dado disponível', c.nome, c.n, c.parte, '');
    for (const a of Ce.avisos) lin('Aviso', 'Limite desta leitura', '', '', a);

    secao('1. TAXA DE EXPEDIÇÃO');
    const lTot = lin('Taxa', un.Um + 's processad' + (un.fem ? 'as' : 'os') + ' (relatório do JMS)', I.total);
    const lOk = lin('Taxa', 'No prazo', I.noPrazo);
    lin('Taxa', 'Fora do prazo', I.fora);
    const lSr = lin('Taxa', 'Sem rota secundária (fora da conta quando o relatório separa)', I.semRota == null ? 0 : I.semRota);
    lin('Taxa', 'Taxa de expedição no prazo = no prazo ÷ (processados − sem rota)', I.taxa == null ? '' : I.taxa, { f: `IFERROR(C${lOk}/(C${lTot}-C${lSr}),0)`, v: I.taxa == null ? 0 : I.taxa }, 'A coluna % é fórmula sobre as três linhas acima.');
    rows[rows.length - 1][2] = '';
    for (const c of I.conferencia || []) lin('Conferência', c[0], c[1], '', c[2]);

    secao('2. CAUSA RAIZ');
    lin('Causa raiz', R.raiz.titulo, R.raiz.n, { f: `IFERROR(C${rows.length + 3}/${nPk || 1},0)`, v: R.raiz.parte }, R.raiz.confianca);
    R.raiz.cadeia.forEach((c, i) => lin('Como se chega', (i + 1) + '.', '', '', c));
    for (const p of R.perguntas) lin('Pergunta', p.pergunta, p.n, '', `${p.resposta}. ${p.prova} [${p.confianca}]`);

    secao('3. POR QUE ATRASOU (cada perda em um único motivo; a quantidade é contada na aba "' + abaAtraso + '")');
    const ini = rows.length + 3, fimF = ini + D.finais.length - 1;
    for (const f of D.finais) { const r = rows.length + 3; lin('Motivo', f.nome, cabe ? { f: `COUNTIF('${abaAtraso}'!$N:$N,B${r})`, v: f.n } : f.n, { f: `IFERROR(C${r}/SUM($C$${ini}:$C$${fimF}),0)`, v: f.parte }, `${f.prova.toUpperCase()} · ${f.quem}: ${f.acao}`); }

    const Pl = X.plano;
    secao('4. POR QUE A JANELA NÃO DAVA TEMPO');
    lin('Referência', 'Processamento de referência (da chegada à saída)', Pl.minimo == null ? '' : dur(Pl.minimo), '', Pl.minimo == null ? 'Não há 30 pedidos no prazo com horários para medir a referência.' : `Medido em ${nf(Pl.amostra)} no prazo: 1 em cada 10 fez em até ${dur(Pl.rapidos)} (esta é a referência), metade em até ${dur(Pl.meio)}, 9 em cada 10 em até ${dur(Pl.lentos)}.`);
    lin('Resumo', 'Chegada planejada para depois do corte', Pl.depois, '', 'Comprovado: o plano marca a chegada depois do corte.');
    lin('Resumo', 'Entre a chegada planejada e o corte sobrava menos que a referência', Pl.curto, '', 'Indício forte: a referência é uma estatística do período; veja em cada linha se alguém cumpriu com o mesmo plano.');
    for (const g of Pl.grupos.slice(0, 40)) lin(g.tipo === 'PLANO_DEPOIS' ? 'Plano depois do corte' : 'Plano sem folga', `${g.linha} · corte ${g.corte}`, g.n, '', g.explica + ' Destinos: ' + g.destinos.map(d => `${d[0]} (${nf(d[1])})`).join(', ') + '.');

    secao('5. JANELA A JANELA (corte): o que aconteceu');
    for (const j of D.janelas.slice().sort((a, b) => a.corte - b.corte)) { const r = rows.length + 3; lin(quando(j.corte), `${nf(j.atrasados)} fora de ${nf(j.total)} · ${j.motivos[0].nome}`, j.atrasados, { f: `IFERROR(C${r}/${j.total || 1},0)`, v: j.total ? j.atrasados / j.total : 0 }, [j.conclusao.comparacao, j.conclusao.decidiu, j.conclusao.aderencia, j.conclusao.fifo, 'O que fazer: ' + j.conclusao.acao].filter(Boolean).join(' ')); }

    secao('6. VIAGENS QUE MAIS PERDERAM (todas estão na aba "Viagens")');
    for (const v of X.viagens.slice(0, 25)) lin(v.id, v.linha || v.origem, v.atrasados, '', v.veredito + ' Responsável: ' + v.responsavel + '. ' + v.certeza + '. O QUE DEU CERTO: ' + v.deuCerto.texto);

    secao('O QUE DEU CERTO: o caminho de quem saiu no prazo');
    for (const e of R.etapas.filter(e => e.nOk)) lin('Etapa', e.nome, e.nOk, '', `No prazo (meio do grupo): ${dur(e.noPrazo)}. Fora do prazo: ${dur(e.atrasados)}.`);

    secao('7. PARADOS HÁ MAIS DE 24 HORAS');
    lin('Total', Un + ' fora do prazo com mais de 24 h no CGE', X.parados.total, X.parados.parte, X.parados.total ? '' : 'Nenhum.');
    for (const g of X.parados.grupos) lin('Parado', g.nome, g.n, X.parados.total ? g.n / X.parados.total : 0, `${g.leitura} Tempo típico ${Math.round(g.horas)} h (maior ${Math.round(g.maior)} h). Destinos: ${g.destinos.map(d => `${d[0]} (${nf(d[1])})`).join(', ')}.`);

    secao('8. TRAJETO E TEMPO DE PROCESSAMENTO (origem → CGE → destino, maiores perdas)');
    for (const t of X.trajetos.filter(t => t.fora).slice(0, 25)) lin('Trajeto', `${t.origem} → CGE → ${t.destino}`, t.fora, t.total ? t.fora / t.total : 0, `${nf(t.total)} ${un.todos} (${nf(t.pacotes)} pacotes), ${nf(t.viagensChegada)} viagem(ns) de chegada e ${nf(t.viagensSaida)} de saída. Fora do prazo: ${dur(t.tFora.chegadaDescarga)} até descarregar, ${dur(t.tFora.descargaBipe)} até o bipe de saída, ${dur(t.tFora.total)} no total.${t.noPrazo ? ` No prazo: ${dur(t.tOk.chegadaDescarga)}, ${dur(t.tOk.descargaBipe)} e ${dur(t.tOk.total)}.` : ''}`);

    const E = D.equipe;
    const K = D.capacidade;
    if (K) {
      secao('9. MOTIVO REAL DE CADA JANELA (ritmo necessário × ritmo feito)');
      for (const f of K.fatores) lin('Consolidado', f.nome, f.n, f.parte, `${nf(f.janelas)} janela(s); ${nf(f.comprovado)} comprovad${un.fem ? 'as' : 'os'} pelos horários.`);
      for (const j of K.janelas.slice().sort((a, b) => a.corte - b.corte)) lin(quando(j.corte), j.principal ? j.principal.nome : '—', j.atrasados, j.total ? j.atrasados / j.total : 0, j.texto);
      secao('10. TEMPO DE RELÓGIO POR PACOTE EM CADA ETAPA (minutos)');
      for (const t of K.tempos) lin('Etapa', t.nome, t.todos.n, '', `Média por pacote ${dur(t.todos.media)}, metade até ${dur(t.todos.mediana)}, 9 em cada 10 até ${dur(t.todos.p90)}. No prazo (meio): ${dur(t.ok.mediana)}. Fora do prazo (meio): ${dur(t.fora.mediana)}.`);
      secao('11. PESSOAS PARA VENCER CADA JANELA (atividade por atividade, inclusive as manuais)');
      const Cap = root.Capacidade || require('./capacidade.js');
      lin('Como se calcula', 'Pessoas ao mesmo tempo', '', '', `Ritmo que a janela exigia no intervalo crítico × parte do volume que passa em cada atividade × tempo por pacote × (1 + tolerância) ÷ 3600. O volume é o deste relatório.`);
      lin('Como se calcula', 'Pessoas no turno', '', '', `Soma de (volume que passa por gente × tempo por pacote × (1 + tolerância)) de todas as atividades ÷ ${String(K.parametros.horasTurno).replace('.', ',')} h produtivas. O ensacamento feito pela máquina fica fora.`);
      lin('Como se calcula', 'Limite do número', '', '', K.limite + '.');
      for (const p of Cap.QUADRO) { const x = K.padrao[p.id]; lin('Tempo por pacote', p.nome, x.seg == null ? '' : Math.round(x.seg * 100) / 100, '', x.seg == null ? 'Fora da conta: ' + x.origem + '.' : (x.fonte === 'informado' ? 'Informado por você (segundos).' : 'Tempo ideal pelo rastreio (segundos): ' + x.rastreio.texto + '.')); }
      for (const j of K.janelas.slice().sort((a, b) => a.corte - b.corte)) for (const proc of ['descarga', 'interno']) if (j.pessoas && j.pessoas[proc] && (proc === 'descarga' ? j.fam.patio : j.fam.interno)) lin(quando(j.corte), proc === 'descarga' ? 'Para vencer na descarga' : 'Para vencer no processo interno', j.pessoas[proc].total == null ? '' : j.pessoas[proc].total, '', Cap.textoPessoas(j.pessoas[proc]) + '.');
      secao('12. PESSOAS POR TURNO: NECESSÁRIO × PROGRAMADO × PRESENTE');
      if (!K.turnos.length) lin('Turno', 'Operação não lida', '', '', 'Sem a leitura da operação não há volume por turno.');
      for (const t of K.turnos) lin(`${t.dia.slice(8, 10)}/${t.dia.slice(5, 7)} ${t.turno}`, 'Todas as atividades', t.pessoasTotal == null ? '' : t.pessoasTotal, '', Cap.textoTurno(t));
      if (!K.quadroInformado) lin('Quadro', 'Não informado', '', '', 'Digite no painel a quantidade de pessoas programadas e presentes e gere de novo: só então a planilha afirma se faltou gente.');
    }
    S.push({ name: 'Painel', title: titulo + ' · painel: taxa, causas e o que aconteceu', head: ['Bloco', 'Item', 'Quantidade', '%', 'O que aconteceu / justificativa / o que fazer'], widths: [20, 62, 14, 10, 150], pct: [3], wrap: true, filter: false, secoes, rows });

    // ---- uma linha por viagem de chegada com perda
    const n = v => (v == null ? '' : Math.round(v));
    S.push({ name: 'Viagens', title: titulo + ' · viagem por viagem: o veredito e tudo que aconteceu (tempos em minutos)', wrap: true,
      head: ['Viagem de chegada', 'Linha', 'Origem', 'VEREDITO: o que aconteceu', 'O que deu certo com quem passou no horário', 'Responsável', 'Certeza', 'Falta confirmar', Un + ' fora', Un + ' no prazo', 'Pacotes fora', 'História em ordem', 'Corte principal', 'Saída da origem (plano)', 'Saída da origem (real)', 'Chegada (plano)', 'Chegada (real)', 'Atraso na chegada', 'Deslacre', 'Início da descarga', 'Fim (95%)', 'Chegada → início', 'Duração da descarga', 'Veículos na fila', 'Passaram na frente', 'Quem passou na frente', 'Etapa que atrasou os pacotes', 'Chegada → descarga (fora)', 'Descarga → bipe de saída (fora)', 'Descarga → bipe de saída (no prazo)', 'Bipe → caminhão sair (fora)', 'Parados +24 h', 'Destinos'],
      widths: [18, 28, 18, 70, 70, 22, 24, 34, 9, 9, 9, 90, 14, 15, 15, 15, 15, 10, 15, 15, 15, 10, 10, 9, 9, 40, 12, 12, 13, 13, 12, 9, 44],
      rows: X.viagens.map(v => [v.id, v.linha, v.origem, v.veredito, v.deuCerto.texto, v.responsavel, v.certeza, v.falta.join('; '), v.atrasados, v.noPrazo, v.pacotesAtrasados, v.fatos.map((f, i) => (i + 1) + ') ' + f).join(' '), v.cortes[0] ? quando(v.cortes[0].corte) : '—', quando(v.saidaOrigemPlan), quando(v.saidaOrigem), quando(v.plan), quando(v.cheg), n(v.atrasoChegada), quando(v.deslacre), quando(v.inicio), quando(v.fim), n(v.espera), n(v.duracao), v.fila == null ? '' : v.fila, v.nPassaram == null ? '' : v.nPassaram, v.passaram.slice(0, 8).map(b => `${b.id} (chegou ${quando(b.chegada)}, começou ${hm(b.inicio)})`).join('; '), v.porEtapa.map(e => `${e.nome}: ${e.n}`).join('; '), n(v.tFora.chegadaDescarga), n(v.tFora.descargaBipe), n(v.tOk.descargaBipe), n(v.tFora.bipeSaida), v.parados, v.destinos.map(d => `${d.destino}: ${d.fora} fora / ${d.noPrazo} no prazo`).join('; ')]) });

    // ---- parados
    const pItens = X.parados.itens.slice().sort((a, b) => b.horasCge - a.horasCge);
    S.push({ name: 'Parados 24h+', title: titulo + ' · cada volume com mais de 24 h no CGE e por quê', head: [un.Um, 'Horas no CGE', 'Por que ficou', 'O que aconteceu no intervalo', 'Destino', 'Viagem de chegada', 'Descarregado', 'Saiu', 'Saídas para o destino no intervalo', 'Descarregados depois que saíram antes', 'Cortes que passaram', 'Motivo da perda da janela'],
      widths: [18, 10, 52, 110, 20, 18, 15, 15, 14, 16, 11, 50],
      rows: pItens.slice(0, 100000).map(x => [String(x.id), Math.round(x.horasCge * 10) / 10, PARADO[x.paradoCat].nome, x.paradoTexto, x.destino, x.viagemCheg, quando(x.pronto), quando(fimNoCge(x)), x.paradoInfo.saidas, x.paradoInfo.passaram, x.paradoInfo.cortes, J.FINAL[x.final] ? J.FINAL[x.final].nome : '']) });

    // ---- pátio, hora a hora
    if (E) S.push({ name: 'Pátio hora a hora', title: titulo + ' · hora a hora: veículos esperando, volume bipado por processo e paradas', head: ['Hora', 'Turno', 'Veículos na fila', 'Bipes de descarga', 'Bipes de ensacamento', 'Bipes de carregamento', 'Coletores na descarga (não é nº de pessoas)', 'Minutos sem descarga com fila', 'Alerta'], widths: [15, 8, 12, 14, 16, 16, 24, 16, 30],
      rows: E.horas.map(h => { const par = Math.round(soma(E.paradas, p => Math.max(0, Math.min(p.ate, h.t + H) - Math.max(p.de, h.t)) / M)); const z = v => (v == null ? '' : v); return [quando(h.t), h.turno, h.fila, z(h.bipesDesc), z(h.volEnsac), z(h.volCarga), z(h.aparelhosDesc), par || '', h.bipesDesc == null ? 'Hora não lida' : par ? 'Descarga parada com fila' : '']; }) });

    // ---- cada atraso, com justificativa e trajeto (a coluna N alimenta o painel)
    S.push(J.sheetPacotes(R, titulo, abaAtraso));
    return S;
  }

  const API = { analisar, sheets, justificador, clausula, parados, plano, viagens, trajetos, deuCerto, assertividade, etapaPorPacote, porEtapa, PARADO, PASSOS };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Dossie = API;
})(typeof self !== 'undefined' ? self : globalThis);
