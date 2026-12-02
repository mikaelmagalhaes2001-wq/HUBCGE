// Análise JANELA A JANELA dos prazos (SC→HUB e SC→SC). Lógica pura, sem DOM.
// Para cada janela de corte compara quem saiu NO PRAZO com quem ficou FORA, cruza com o FIFO de descarga, o FIFO do piso e a
// equipe (aparelhos bipando) e dá o motivo final de cada pacote, com a conclusão em português direto.
// Regra de honestidade: o que sai dos horários é "comprovado"; o que depende de quantidade de aparelhos ou fila é "indício".
(function (root) {
  'use strict';
  const CR = () => root.CausaRaiz || (typeof require === 'function' ? require('./causaraiz.js') : null);
  const H = 3600000, M = 60000;
  const PISO_MARGEM = 30, PISO_MIN = 3, PISO_MAX = 20;
  const FOLGA_FILA = 5, ADIANTE_MIN = 15, ESPERA_MIN = 30, PARADA_MIN = 20, POUCOS = 0.7, MIN_COMPARA = 10;

  const U = () => CR().util;
  const dif = (a, b) => (a != null && b != null ? (a - b) / M : null);
  const med = a => U().mediana(a);
  const q = (a, p) => U().quantil(a, p);
  const dur = v => U().dur(v);
  const nf = v => U().nf(v);
  const pc = (n, d) => U().pc(n, d);
  const quando = t => (t == null ? '—' : U().dm(U().dia(t)) + ' ' + U().hm(t));
  const turno = t => U().turno(t);
  const o_ = un => (un === 'remessas' ? 'a' : 'o');          // concordância: remessas descarregadas, pedidos descarregados
  const minus = s => (/^FIFO/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));
  const contar = (l, f) => { const o = new Map(); for (const x of l) { const k = f(x); if (k != null && k !== '') o.set(k, (o.get(k) || 0) + 1); } return Array.from(o).sort((a, b) => b[1] - a[1]); };
  const soma = (l, f) => l.reduce((s, x) => s + (f(x) || 0), 0);
  /** primeiro índice de lista ordenada com valor > v */
  const acima = (o, v) => { let a = 0, b = o.length; while (a < b) { const m = (a + b) >> 1; if (o[m] > v) b = m; else a = m + 1; } return a; };
  const saidaDe = x => (x.bipeSaida != null ? x.bipeSaida : x.saida);

  // ------------------------------------------------------------------ FIFO DE DESCARGA (veículos)
  /** cortes = Map(viagem -> menor corte dos pacotes dela no relatório); prontos = Map(viagem -> 1º pacote dela descarregado, no relatório) */
  function fifoDescarga(op, cortes, prontos) {
    if (!op) return null;
    const fimLeitura = op.ate;
    // sem bipe com o ID da viagem: só conta como "ainda esperando" se o relatório confirma que nada dela foi descarregado até o fim da leitura
    const esperaProvada = v => v.aguardando && cortes.has(v.id) && !(prontos && prontos.has(v.id) && prontos.get(v.id) < fimLeitura);
    const V = op.veiculos.filter(v => !v.parcial && (v.inicio != null || esperaProvada(v))).map(v => Object.assign({}, v, { corte: cortes.get(v.id) != null ? cortes.get(v.id) : null }));
    const iniciados = V.filter(v => v.inicio != null);
    const ativos = t => { let n = 0; for (const v of iniciados) if (v.inicio <= t && t < Math.max(v.fim, v.inicio + 5 * M)) n++; return n; };
    const esperando = t => { let n = 0; for (const v of V) if (v.chegada <= t && t < (v.inicio != null ? v.inicio : fimLeitura)) n++; return n; };
    // capacidade observada: quantos veículos o CGE já descarregou ao mesmo tempo (percentil 90 nos inícios)
    const capacidade = q(iniciados.map(v => ativos(v.inicio)), 0.9);
    for (const a of V) {
      const ini = a.inicio != null ? a.inicio : fimLeitura;
      a.espera = dif(ini, a.chegada);
      a.esperaDeslacre = dif(a.deslacre, a.chegada);
      a.deslacreInicio = dif(a.inicio, a.deslacre);
      a.duracao = dif(a.fim, a.inicio);
      a.filaNaChegada = Math.max(0, esperando(a.chegada) - 1);
      a.ativosNaChegada = ativos(a.chegada);
      // furou a fila: chegou DEPOIS e começou a descarregar ANTES, enquanto este já esperava
      const furaram = a.espera >= ESPERA_MIN ? iniciados.filter(b => b.id !== a.id && b.chegada > a.chegada + FOLGA_FILA * M && b.inicio < ini - ADIANTE_MIN * M && b.inicio >= a.chegada) : [];
      a.furaram = furaram.sort((x, y) => x.inicio - y.inicio).map(b => ({ id: b.id, chegada: b.chegada, inicio: b.inicio, corte: b.corte, pacotes: b.pacotes,
        // justificado = o que passou na frente tinha corte mais cedo
        motivo: a.corte != null && b.corte != null ? (b.corte < a.corte ? 'corte mais cedo' : 'sem motivo no corte') : 'corte desconhecido' }));
      const semMotivo = a.furaram.filter(b => b.motivo !== 'corte mais cedo');
      a.nFuraram = a.furaram.length;
      a.nSemMotivo = semMotivo.length;
      // se tivesse sido atendido na vez, começaria quando o primeiro que passou na frente sem motivo começou
      a.ganho = semMotivo.length ? Math.max(0, dif(ini, semMotivo[0].inicio)) : 0;
      a.presoNoLacre = a.esperaDeslacre != null && a.espera >= ESPERA_MIN && a.esperaDeslacre >= a.espera * 0.7;   // a espera foi antes de abrir o lacre
      a.turnoChegada = turno(a.chegada);
    }
    const medidos = V.filter(v => v.inicio != null);
    const fora = medidos.filter(v => v.nSemMotivo > 0), naVez = medidos.filter(v => !v.nSemMotivo);
    const porTurno = ['T1', 'T2', 'T3'].map(t => { const l = medidos.filter(v => v.turnoChegada === t), f = l.filter(v => v.nSemMotivo); return { turno: t, veiculos: l.length, furados: f.length, parte: l.length ? f.length / l.length : null, espera: med(l.map(v => v.espera)), deslacre: med(l.map(v => v.esperaDeslacre)), duracao: med(l.map(v => v.duracao)) }; });
    return {
      veiculos: V, medidos: medidos.length, aguardando: V.length - medidos.length, ignorados: op.veiculos.length - V.length, capacidade,
      furados: fora.length, parteFurados: medidos.length ? fora.length / medidos.length : null, justificados: medidos.filter(v => v.nFuraram && !v.nSemMotivo).length,
      esperaFurados: med(fora.map(v => v.espera)), esperaNaVez: med(naVez.map(v => v.espera)), espera: med(medidos.map(v => v.espera)), esperaP90: q(medidos.map(v => v.espera), 0.9),
      chegadaDeslacre: med(medidos.map(v => v.esperaDeslacre)), deslacreInicio: med(medidos.map(v => v.deslacreInicio)), duracao: med(medidos.map(v => v.duracao)),
      filaTipica: q(V.map(v => v.filaNaChegada), 0.75), porTurno
    };
  }

  // ------------------------------------------------------------------ EQUIPE (aparelhos bipando) E PARADAS
  function equipe(op, F) {
    if (!op) return null;
    const V = F ? F.veiculos : [];
    const fimDe = v => (v.inicio != null ? v.inicio : op.ate);
    const horas = op.horas.map(h => {
      const meio = h.t + H / 2;
      const fila = V.filter(v => v.chegada <= meio && meio < fimDe(v)).length;
      const d = h.descarga, c = h.carga;
      return { t: h.t, hora: new Date(h.t).getUTCHours(), turno: turno(h.t + M), fila, volEnsac: h.total ? h.total.ensacamento : null, volCarga: h.total ? h.total.carga : null, bipesDesc: d ? d.bipes : null, aparelhosDesc: d ? d.aparelhos : null, esteira: d ? d.esteira : null,
        porAparelho: d && d.aparelhos ? Math.round((d.bipes - d.esteira) / d.aparelhos) : null, bipesCarga: c ? c.bipes : null, aparelhosCarga: c ? c.aparelhos : null };
    });
    const comFila = horas.filter(h => h.aparelhosDesc != null && h.fila > 0);
    const tipicoDesc = med(comFila.map(h => h.aparelhosDesc));
    const tipicoCarga = med(horas.filter(h => h.bipesCarga > 0).map(h => h.aparelhosCarga));
    const ritmoTipico = med(horas.filter(h => h.porAparelho > 0).map(h => h.porAparelho));
    for (const h of horas) {
      h.poucosDesc = h.fila > 0 && h.aparelhosDesc != null && tipicoDesc ? h.aparelhosDesc < tipicoDesc * POUCOS : false;
      h.poucosCarga = h.aparelhosCarga != null && tipicoCarga ? h.aparelhosCarga < tipicoCarga * POUCOS : false;
    }
    // paradas: intervalo sem NENHUM bipe de descarga na base enquanto havia veículo esperando
    const paradas = [];
    const minutos = op.minutos, ini = Math.floor(op.de / M), fim = Math.floor(Math.min(op.ate, minutos.length ? (minutos[minutos.length - 1] + 1) * M : op.de) / M);
    const lidas = new Set(op.horas.filter(h => h.descarga).map(h => Math.floor(h.t / H)));
    let ant = ini;
    for (const m of minutos.concat([fim])) {
      if (m - ant > PARADA_MIN) {
        const a = (ant + 1) * M, b = m * M;
        let inteira = true; for (let h = Math.floor(a / H); h <= Math.floor((b - 1) / H); h++) if (!lidas.has(h)) inteira = false;
        const esp = V.filter(v => v.chegada <= a + 5 * M && fimDe(v) >= b - 5 * M);
        if (inteira && esp.length) paradas.push({ de: a, ate: b, min: Math.round(dif(b, a)), veiculos: esp.length, ids: esp.map(v => v.id), turno: turno(a), trocaTurno: [6, 14, 22].some(t => { const d = new Date(a); const alvo = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), t); return a <= alvo + 30 * M && b >= alvo - 30 * M; }) });
      }
      ant = m;
    }
    const porTurno = ['T1', 'T2', 'T3'].map(t => { const l = horas.filter(h => h.turno === t && h.aparelhosDesc != null), p = paradas.filter(x => x.turno === t);
      return { turno: t, horas: l.length, aparelhosDesc: med(l.map(h => h.aparelhosDesc)), porAparelho: med(l.map(h => h.porAparelho).filter(v => v > 0)), aparelhosCarga: med(l.map(h => h.aparelhosCarga).filter(v => v != null)), fila: med(l.map(h => h.fila)), horasPoucos: l.filter(h => h.poucosDesc).length, minParado: soma(p, x => x.min) }; });
    return { horas, tipicoDesc, tipicoCarga, ritmoTipico, paradas, minParado: soma(paradas, p => p.min), paradasTroca: paradas.filter(p => p.trocaTurno).length, porTurno };
  }
  /** o que a equipe e a esteira estavam fazendo entre dois horários */
  function noIntervalo(E, de, ate) {
    if (!E || de == null || ate == null || ate <= de) return null;
    const l = E.horas.filter(h => h.t + H > de && h.t < ate && h.aparelhosDesc != null); if (!l.length) return null;
    let parado = 0; for (const p of E.paradas) parado += Math.max(0, Math.min(p.ate, ate) - Math.max(p.de, de)) / M;
    const media = f => { const v = l.map(f).filter(x => x != null); return v.length ? soma(v, x => x) / v.length : null; };
    return { horas: l.length, aparelhosDesc: media(h => h.aparelhosDesc), aparelhosCarga: media(h => h.aparelhosCarga), porAparelho: media(h => h.porAparelho), fila: media(h => h.fila), parado: Math.round(parado), horasPoucos: l.filter(h => h.poucosDesc).length };
  }

  // ------------------------------------------------------------------ FIFO DO PISO (pacotes)
  /** pacote que já estava descarregado antes do corte e ficou enquanto um GRUPO descarregado pelo menos 30 min DEPOIS, do mesmo destino e corte,
   *  saiu no prazo. Grupo = 5% do que cumpriu (no mínimo 3, no máximo 20): um bipe solto fora de ordem não conta. */
  function fifoPiso(todas) {
    const grupos = new Map();
    for (const x of todas) if (x.st === 'ok' && x.pronto != null && x.corte != null) { const k = x.destino + '|' + x.corte; let g = grupos.get(k); if (!g) grupos.set(k, (g = [])); g.push(x.pronto); }
    for (const g of grupos.values()) g.sort((a, b) => a - b);
    for (const x of todas) {
      if (x.st !== 'fora' || x.pronto == null || x.corte == null || x.pronto > x.corte) { if (x.st === 'fora') x.passaram = null; continue; }
      const g = grupos.get(x.destino + '|' + x.corte);
      if (!g) { x.passaram = null; continue; }                                   // não há no prazo para comparar
      const novos = g.length - acima(g, x.pronto + PISO_MARGEM * M);
      x.passaram = novos >= Math.min(PISO_MAX, Math.max(PISO_MIN, Math.ceil(g.length * 0.05))) ? novos : 0;
    }
    const alvo = todas.filter(x => x.st === 'fora' && x.passaram != null), furados = alvo.filter(x => x.passaram > 0);
    const porDestino = contar(furados, x => x.destino).slice(0, 30).map(([destino, n]) => { const l = furados.filter(x => x.destino === destino); return { destino, n, comparaveis: alvo.filter(x => x.destino === destino).length, antecedencia: med(l.map(x => dif(x.corte, x.pronto))), espera: med(l.map(x => dif(saidaDe(x), x.pronto))) }; });
    const porTurno = ['T1', 'T2', 'T3'].map(t => { const l = alvo.filter(x => turno(x.pronto) === t), f = l.filter(x => x.passaram > 0); return { turno: t, comparaveis: l.length, furados: f.length, parte: l.length ? f.length / l.length : null }; });
    return { comparaveis: alvo.length, furados: furados.length, parte: alvo.length ? furados.length / alvo.length : null, antecedencia: med(furados.map(x => dif(x.corte, x.pronto))), porDestino, porTurno };
  }

  // ------------------------------------------------------------------ MOTIVO FINAL de cada pacote
  const FINAL = {
    VEICULO: { nome: 'Veículo que trouxe chegou atrasado', quem: 'Transporte', acao: 'Cobrar o transporte nestas viagens e antecipar a saída na origem.', prova: 'comprovado' },
    PLANO_DEPOIS: { nome: 'Planejamento: chegada planejada para depois do corte', quem: 'Planejamento de linhas', acao: 'Antecipar a chegada planejada destas linhas ou levar o destino para um corte posterior.', prova: 'comprovado' },
    PLANO_CURTO: { nome: 'Planejamento: entre a chegada planejada e o corte sobrava menos que o tempo de processamento', quem: 'Planejamento de linhas', acao: 'Antecipar a chegada planejada ou atrasar o corte destas linhas; ver a conta em “Por que não dava tempo”.', prova: 'indício' },
    SEM_VIAGEM: { nome: 'Não havia viagem de saída para o destino', quem: 'Planejamento de saída', acao: 'Garantir viagem de saída ativa antes do corte.', prova: 'comprovado' },
    FIFO_DESCARGA: { nome: 'FIFO de descarga quebrado: veículo que chegou depois descarregou antes', quem: 'Pátio e descarga', acao: 'Chamar a doca pela ordem de chegada e só inverter quando o corte do outro for mais cedo.', prova: 'comprovado' },
    DESCARGA_PARADA: { nome: 'Descarga parada com veículo esperando', quem: 'Liderança da descarga', acao: 'Eliminar o intervalo sem descarga: escalonar pausa e troca de turno.', prova: 'comprovado' },
    FILA: { nome: 'Fila de descarga acima do normal', quem: 'Pátio e planejamento de docas', acao: 'Distribuir as chegadas ou abrir doca nos horários de pico.', prova: 'indício' },
    ESPERA: { nome: 'Veículo esperou para descarregar sem fila nem parada que explique', quem: 'Liderança da descarga', acao: 'Verificar doca, deslacre e chamada deste veículo.', prova: 'indício' },
    DESCARGA_LENTA: { nome: 'Descarga do veículo lenta', quem: 'Equipe de descarga', acao: 'Dar prioridade e mais gente ao veículo com corte próximo.', prova: 'indício' },
    PATIO: { nome: 'Pátio e descarga demoraram (operação desse veículo fora das horas lidas)', quem: 'Pátio e descarga', acao: 'Ler a operação com mais horas para separar fila, FIFO e equipe.', prova: 'comprovado' },
    FIFO_PISO: { nome: 'FIFO do piso quebrado: pacote descarregado depois saiu antes', quem: 'Triagem e carregamento', acao: 'Expedir por ordem de descarga: conferir o piso do destino antes de fechar a carga.', prova: 'comprovado' },
    LOTE_PICO: { nome: 'Processo interno: o lote inteiro ficou em pico de volume', quem: 'Triagem e carregamento', acao: 'Reforçar triagem e carregamento nas horas de pico.', prova: 'indício' },
    LOTE_NORMAL: { nome: 'Processo interno demorado com volume normal (equipe ou organização)', quem: 'Liderança do turno', acao: 'Conferir quadro, postos abertos e ordem de processamento.', prova: 'indício' },
    LOTE_PONTUAL: { nome: 'Ficou para trás: o resto do mesmo veículo saiu no prazo', quem: 'Triagem e carregamento', acao: 'Conferir sobra de piso e bipe antes de fechar a carga.', prova: 'comprovado' },
    INTERNO: { nome: 'Chegou a tempo e ficou retido no processo interno', quem: 'Triagem e carregamento', acao: 'Acompanhar o tempo entre a descarga e a expedição.', prova: 'comprovado' },
    SAIDA: { nome: 'Carregado a tempo, caminhão saiu atrasado', quem: 'Saída de veículos', acao: 'Liberar o caminhão no horário ideal.', prova: 'comprovado' },
    DADOS: { nome: 'Sem bipe, horário ou rota para explicar', quem: 'Cadastro e bipagem', acao: 'Corrigir rota e bipes que faltam.', prova: 'sem dado' }
  };

  function motivoFinal(x, F, E, veic) {
    const v = veic && veic.get(String(x.viagemCheg || '').toUpperCase());
    if (v) { x.vInicio = v.inicio; x.vEspera = v.espera; x.vFuraram = v.nSemMotivo; x.vGanho = v.ganho; }
    if (x.fam === 'transporte') return 'VEICULO';
    if (x.fam === 'planejamento') return x.cod === 'SEM_VIAGEM' ? 'SEM_VIAGEM' : x.cod === 'JANELA_CURTA' ? 'PLANO_CURTO' : 'PLANO_DEPOIS';
    if (x.fam === 'saida') return 'SAIDA';
    if (x.fam === 'dados') return 'DADOS';
    if (x.fam === 'patio') {
      if (!v || v.parcial) return 'PATIO';
      const cheg = x.cheg != null ? x.cheg : v.chegada;
      const ini = v.inicio != null ? v.inicio : x.pronto;
      const espera = dif(ini, cheg), descarregando = dif(x.pronto, ini);
      const I = noIntervalo(E, cheg, ini);
      if (espera != null && (descarregando == null || espera >= descarregando)) {
        if (v.nSemMotivo > 0) return 'FIFO_DESCARGA';
        if (I && I.parado >= PARADA_MIN) return 'DESCARGA_PARADA';
        if (F && F.filaTipica != null && v.filaNaChegada > F.filaTipica) return 'FILA';
        return 'ESPERA';
      }
      return 'DESCARGA_LENTA';
    }
    // dentro do SC
    if (x.passaram > 0) return 'FIFO_PISO';
    if (x.diag === 'PICO') return 'LOTE_PICO';
    if (x.diag === 'NORMAL') return 'LOTE_NORMAL';
    if (x.diag === 'PONTUAL') return 'LOTE_PONTUAL';
    return 'INTERNO';
  }

  // ------------------------------------------------------------------ JANELA A JANELA
  function medidas(l) {
    const folga = l.map(x => dif(x.corte, x.cheg)), pronto = l.map(x => dif(x.corte, x.pronto));
    return {
      n: l.length,
      chegada: med(l.map(x => x.cheg)),
      folgaChegada: med(folga),                                   // quanto antes do corte o veículo chegou
      atrasoVeiculo: med(l.map(x => dif(x.cheg, x.plan))),
      noHorario: (() => { const v = l.filter(x => x.cheg != null && x.plan != null); return v.length ? v.filter(x => dif(x.cheg, x.plan) <= 30).length / v.length : null; })(),
      chegadaDescarga: med(l.map(x => dif(x.pronto, x.cheg))),
      esperaVeiculo: med(l.map(x => x.vEspera)),
      descargaSaida: med(l.map(x => dif(saidaDe(x), x.pronto))),
      bipeSaida: med(l.map(x => dif(x.saida, x.bipeSaida))),
      folgaPronto: med(pronto),                                   // quanto antes do corte ficou descarregado
      folgaProntoP10: q(pronto, 0.1),
      folgaChegadaP10: q(folga, 0.1),
      prontoAntesCorte: (() => { const v = pronto.filter(x => x != null); return v.length ? v.filter(x => x >= 0).length / v.length : null; })(),
      veiculos: contar(l, x => x.viagemCheg).slice(0, 5),
      saidas: contar(l, x => x.viagemSaida).slice(0, 4),
      turnos: contar(l, x => (x.pronto != null ? turno(x.pronto) : null))
    };
  }
  const METRICAS = [
    ['folgaChegada', 'Chegou quanto antes do corte', 'dur'], ['noHorario', 'Veículo no horário (até 30 min)', 'pct'], ['atrasoVeiculo', 'Chegada em relação ao planejado', 'dur'],
    ['chegadaDescarga', 'Da chegada até o pacote descarregado', 'dur'], ['esperaVeiculo', 'Veículo esperando para começar a descarga', 'dur'], ['descargaSaida', 'Da descarga até o bipe de saída', 'dur'],
    ['bipeSaida', 'Do bipe de saída até o caminhão sair', 'dur'], ['folgaPronto', 'Descarregado quanto antes do corte', 'dur'], ['prontoAntesCorte', 'Descarregado antes do corte', 'pct']
  ];
  const formato = (v, t) => (v == null ? '—' : t === 'pct' ? Math.round(v * 100) + '%' : dur(v));

  /** a etapa em que quem perdeu mais se afastou de quem cumpriu */
  function decisiva(ok, fora) {
    const d = [
      ['chegada', 'a chegada do veículo', ok.folgaChegada != null && fora.folgaChegada != null ? ok.folgaChegada - fora.folgaChegada : null, m => `quem perdeu chegou ${dur(m)} mais perto do corte (ou depois dele)`],
      ['descarga', 'a descarga', ok.chegadaDescarga != null && fora.chegadaDescarga != null ? fora.chegadaDescarga - ok.chegadaDescarga : null, m => `quem perdeu demorou ${dur(m)} a mais da chegada até ser descarregado`],
      ['interno', 'o processo interno', ok.descargaSaida != null && fora.descargaSaida != null ? fora.descargaSaida - ok.descargaSaida : null, m => `quem perdeu ficou ${dur(m)} a mais entre a descarga e a saída`],
      ['saida', 'a liberação do caminhão', ok.bipeSaida != null && fora.bipeSaida != null ? fora.bipeSaida - ok.bipeSaida : null, m => `depois do bipe, o caminhão de quem perdeu demorou ${dur(m)} a mais para sair`]
    ].filter(x => x[2] != null && x[2] >= 15).sort((a, b) => b[2] - a[2]);
    if (!d.length) return null;
    return { etapa: d[0][0], nome: d[0][1], min: d[0][2], frase: d[0][3](d[0][2]), outras: d.slice(1).map(x => ({ nome: x[1], min: x[2], frase: x[3](x[2]) })) };
  }

  function concluir(J, E, un) {
    const m = J.motivos[0], ok = J.ok, fora = J.fora, T = [];
    const resumo = `Perdeu ${nf(J.atrasados)} de ${nf(J.total)} ${un} (${pc(J.atrasados, J.total)}). Motivo principal: ${minus(m.nome)} (${nf(m.n)}, ${pc(m.n, J.atrasados)} das perdas).`;
    T.push(resumo);
    const tem = J.noPrazo >= MIN_COMPARA;
    let comparacao = '', aderencia = '', decidiu = '';
    const frase = g => [g.folgaChegada == null ? '' : (g.folgaChegada >= 0 ? `chegou ${dur(g.folgaChegada)} antes do corte` : `chegou ${dur(-g.folgaChegada)} depois do corte`),
        g.chegadaDescarga == null ? '' : `levou ${dur(g.chegadaDescarga)} até ser descarregado`, g.descargaSaida == null ? '' : `e ${dur(g.descargaSaida)} da descarga até a saída`].filter(Boolean).join(', ');
    if (!tem) {
      const caminho = frase(J.fora);
      comparacao = (J.noPrazo ? `Só ${nf(J.noPrazo)} no prazo nesta janela: pouco para comparar.` : `Ninguém no prazo foi lido nesta janela: não há com quem comparar.`) + (caminho ? ` Quem perdeu (valores do meio): ${caminho}.` : '');
    } else {
      comparacao = `No prazo (${nf(J.noPrazo)}): ${frase(ok)}. Fora (${nf(J.atrasados)}): ${frase(fora)}. (valores do meio de cada grupo)`;
      const a = [];
      if (ok.prontoAntesCorte != null && ok.folgaProntoP10 != null && ok.folgaProntoP10 > 0) a.push(`9 em cada 10 dos que cumpriram já estavam descarregados pelo menos ${dur(ok.folgaProntoP10)} antes do corte`);
      else if (ok.folgaPronto != null && ok.folgaPronto > 0) a.push(`metade dos que cumpriram estava descarregada pelo menos ${dur(ok.folgaPronto)} antes do corte`);
      if (ok.noHorario != null && fora.noHorario != null && ok.noHorario - fora.noHorario >= 0.1) a.push(`${Math.round(ok.noHorario * 100)}% vieram em veículo no horário (em quem perdeu, ${Math.round(fora.noHorario * 100)}%)`);
      if (ok.esperaVeiculo != null && fora.esperaVeiculo != null && fora.esperaVeiculo - ok.esperaVeiculo >= 20) a.push(`o veículo deles esperou ${dur(ok.esperaVeiculo)} para descarregar (em quem perdeu, ${dur(fora.esperaVeiculo)})`);
      if (ok.descargaSaida != null && fora.descargaSaida != null && fora.descargaSaida - ok.descargaSaida >= 30) a.push(`saíram ${dur(ok.descargaSaida)} depois de descarregados (em quem perdeu, ${dur(fora.descargaSaida)})`);
      if (ok.veiculos.length) a.push(`os veículos que mais entregaram no prazo foram ${ok.veiculos.slice(0, 3).map(v => `${v[0]} (${nf(v[1])})`).join(', ')}`);
      aderencia = a.length ? 'O que garantiu o prazo: ' + a.join('; ') + '.' : 'Os horários não mostram o que diferenciou quem cumpriu.';
      const D = J.decisiva;
      decidiu = D ? `O que decidiu a janela: ${D.nome}: ${D.frase}.${D.outras.length ? ' Também pesou: ' + D.outras[0].frase + '.' : ''}` : 'Nenhuma etapa se afastou 15 min ou mais entre os dois grupos: a diferença está caso a caso.';
    }
    if (comparacao) T.push(comparacao);
    if (decidiu) T.push(decidiu);
    if (aderencia) T.push(aderencia);
    const outros = J.motivos.slice(1, 4);
    if (outros.length) T.push('Também contribuiu: ' + outros.map(x => `${minus(x.nome)} (${nf(x.n)})`).join('; ') + '.');
    const fifo = [];
    if (J.veicFurados.length) fifo.push(`FIFO de descarga: ${nf(J.veicFurados.length)} veículo(s) desta janela foram passados na frente; ${nf(J.pkFurados)} ${un} fora do prazo vieram neles${J.pkSalvaveis ? `, e ${nf(J.pkSalvaveis)} teriam sido descarregad${o_(un)}s antes do corte se a ordem fosse respeitada (estimativa)` : ''}.`);
    if (J.passados) fifo.push(`FIFO do piso: ${nf(J.passados)} ${un} já estavam descarregad${o_(un)}s antes do corte e ficaram, enquanto um grupo descarregado pelo menos 30 min depois, para o mesmo destino, saiu no prazo.`);
    let eq = '';
    if (J.equipe && E) {
      const e = J.equipe;
      eq = `Equipe nas 6 h antes do corte: ${e.aparelhosDesc == null ? '—' : Math.round(e.aparelhosDesc)} aparelhos bipando descarga por hora (normal ${E.tipicoDesc == null ? '—' : Math.round(E.tipicoDesc)})${e.aparelhosCarga == null ? '' : `, ${Math.round(e.aparelhosCarga)} no carregamento (normal ${E.tipicoCarga == null ? '—' : Math.round(E.tipicoCarga)}; amostra de 10 min por hora)`}, ${e.fila == null ? '—' : e.fila.toFixed(1).replace('.', ',')} veículos na fila em média e ${e.parado ? dur(e.parado) + ' sem nenhum bipe de descarga com veículo esperando' : 'sem parada com fila'}. (indício: aparelho não é pessoa)`;
    }
    J.conclusao = { resumo, comparacao, decidiu, aderencia, fifo: fifo.join(' '), equipe: eq, motivos: J.motivos.map(x => `${x.nome}: ${nf(x.n)} (${pc(x.n, J.atrasados)}, ${x.prova})`).join('; '), acao: `${m.quem}: ${m.acao}` };
    J.conclusao.texto = T.concat(fifo, eq ? [eq] : []).join(' ');
  }

  /**
   * R = CausaRaiz.analisar(...) (com R.todas e R.linhas); op = Operacao.coletar(...) ou null
   */
  function analisar(R, op, par) {
    const un = R.unidade, todas = R.todas || [], atras = R.linhas || [];
    const cortes = new Map(), prontos = new Map();
    const menor = (m, k, v) => { if (v != null && (!m.has(k) || v < m.get(k))) m.set(k, v); };
    for (const x of todas) { const id = String(x.viagemCheg || '').toUpperCase(); if (!id) continue; menor(cortes, id, x.corte); menor(prontos, id, x.pronto); }
    const F = fifoDescarga(op, cortes, prontos), E = equipe(op, F);
    const veic = new Map(); if (F) for (const v of F.veiculos) veic.set(v.id, v);
    const piso = fifoPiso(todas);
    // linhas atrasadas são cópias dentro de "todas": o passaram fica no mesmo objeto
    for (const x of todas) { const v = veic.get(String(x.viagemCheg || '').toUpperCase()); if (v) x.vEspera = v.espera; }
    for (const x of atras) x.final = motivoFinal(x, F, E, veic);

    const finais = contar(atras, x => x.final).map(([id, n]) => ({ id, n, parte: atras.length ? n / atras.length : 0, nome: FINAL[id].nome, quem: FINAL[id].quem, acao: FINAL[id].acao, prova: FINAL[id].prova,
      turnos: ['T1', 'T2', 'T3'].map(t => atras.filter(x => x.final === id && x.turnoResp === t).length), destinos: contar(atras.filter(x => x.final === id), x => x.destino).slice(0, 3), veiculos: contar(atras.filter(x => x.final === id), x => x.viagemCheg).slice(0, 3) }));

    // pacotes que teriam feito a janela se o veículo fosse atendido na vez (estimativa)
    const salvavel = x => x.vFuraram > 0 && x.vGanho > 0 && x.pronto != null && x.corte != null && x.pronto > x.corte && x.pronto - x.vGanho * M <= x.corte;
    if (F) {
      for (const v of F.veiculos) { v.pkAtrasados = 0; v.pkSalvaveis = 0; v.pkNoPrazo = 0; }
      for (const x of todas) { const v = veic.get(String(x.viagemCheg || '').toUpperCase()); if (!v) continue; if (x.st === 'ok') v.pkNoPrazo++; else v.pkAtrasados++; }
      for (const x of atras) if (salvavel(x)) { const v = veic.get(String(x.viagemCheg || '').toUpperCase()); if (v) v.pkSalvaveis++; }
      F.pkEmFurados = soma(F.veiculos.filter(v => v.nSemMotivo), v => v.pkAtrasados);
      F.pkSalvaveis = soma(F.veiculos, v => v.pkSalvaveis);
    }

    const grupos = new Map();
    for (const x of todas) { if (x.corte == null || x.st === 'sr') continue; let g = grupos.get(x.corte); if (!g) grupos.set(x.corte, (g = { ok: [], fora: [] })); (x.st === 'ok' ? g.ok : g.fora).push(x); }
    const janelas = [];
    for (const [corte, g] of grupos) {
      if (!g.fora.length) continue;
      const J = { corte, dia: U().dia(corte), hora: U().hm(corte), total: g.ok.length + g.fora.length, noPrazo: g.ok.length, atrasados: g.fora.length, ok: medidas(g.ok), fora: medidas(g.fora) };
      J.decisiva = J.noPrazo >= MIN_COMPARA ? decisiva(J.ok, J.fora) : null;
      J.motivos = contar(g.fora, x => x.final).map(([id, n]) => ({ id, n, nome: FINAL[id].nome, quem: FINAL[id].quem, acao: FINAL[id].acao, prova: FINAL[id].prova }));
      J.destinos = contar(g.fora, x => x.destino).slice(0, 8).map(([d, n]) => ({ destino: d, fora: n, noPrazo: g.ok.filter(x => x.destino === d).length }));
      const furados = new Set(g.fora.filter(x => x.vFuraram > 0).map(x => x.viagemCheg));
      J.veicFurados = Array.from(furados);
      J.pkFurados = g.fora.filter(x => x.vFuraram > 0).length;
      J.pkSalvaveis = g.fora.filter(salvavel).length;
      J.passados = g.fora.filter(x => x.passaram > 0).length;
      J.equipe = E ? noIntervalo(E, corte - 6 * H, corte) : null;
      concluir(J, E, un);
      janelas.push(J);
    }
    janelas.sort((a, b) => b.atrasados - a.atrasados);
    const nOrdem = soma(finais.filter(f => ['FIFO_DESCARGA', 'FIFO_PISO', 'DESCARGA_PARADA'].includes(f.id)), f => f.n);
    const perg = (R.perguntas || []).find(p => p.id === 'operacao');
    if (perg && nOrdem && atras.length) {
      const parte = nOrdem / atras.length, nivel = { 'SIM': 3, 'EM PARTE': 2, 'POUCO': 1 };
      const nova = parte >= 0.3 ? 'SIM' : parte >= 0.1 ? 'EM PARTE' : 'POUCO';
      if ((nivel[nova] || 0) > (nivel[perg.resposta] || 0)) { perg.resposta = nova; perg.confianca = 'Comprovado pelos horários'; }
      perg.prova = `${nf(nOrdem)} ${un} (${pc(nOrdem, atras.length)}) perderam por ordem quebrada ou descarga parada: ${finais.filter(f => ['FIFO_DESCARGA', 'FIFO_PISO', 'DESCARGA_PARADA'].includes(f.id)).map(f => `${minus(f.nome)} (${nf(f.n)})`).join('; ')}. Além disso: ${perg.prova}`;
    }

    const saida = { unidade: un, nLinhas: atras.length, abaPacotes: 'Cada atraso', janelas, finais, fifo: F, piso, equipe: E, temOperacao: !!op, divergencias: op ? op.divergencias : [], leitura: op ? { de: op.de, ate: op.ate } : null };
    const Ds = root.Dossie || (typeof require === 'function' ? require('./dossie.js') : null);
    saida.dossie = Ds ? Ds.analisar(R, saida, op) : null;
    const Cp = root.Capacidade || (typeof require === 'function' ? require('./capacidade.js') : null);
    saida.capacidade = Cp ? Cp.analisar(R, saida, op, par) : null;
    return saida;
  }

  // ------------------------------------------------------------------ abas da planilha (mesmo formato do JMSX.buildXlsx; {f, v} = fórmula)
  function sheets(D, titulo) {
    const S = [], un = D.unidade, Un = un[0].toUpperCase() + un.slice(1);
    const ordem = D.janelas.slice().sort((a, b) => a.corte - b.corte);
    S.push({ name: 'Conclusão por janela', title: titulo + ' · conclusão de cada janela perdida', wrap: true,
      head: ['Janela (corte)', 'Total', 'No prazo', 'Fora do prazo', '% fora', 'Motivo principal', 'Resultado', 'No prazo × fora do prazo', 'O que decidiu', 'O que garantiu o prazo de quem cumpriu', 'Motivos consolidados', 'FIFO', 'Equipe', 'O que fazer'],
      widths: [15, 10, 10, 11, 9, 34, 44, 56, 46, 56, 60, 46, 46, 44], pct: [4],
      rows: ordem.map((J, i) => [quando(J.corte), J.total, J.noPrazo, J.atrasados, { f: `IFERROR(D${i + 3}/B${i + 3},0)`, v: J.total ? J.atrasados / J.total : 0 }, J.motivos[0].nome, J.conclusao.resumo, J.conclusao.comparacao, J.conclusao.decidiu, J.conclusao.aderencia, J.conclusao.motivos, J.conclusao.fifo || (D.temOperacao ? 'Sem quebra de FIFO medida nesta janela.' : 'Operação não lida.'), J.conclusao.equipe || (D.temOperacao ? 'Fora das horas lidas.' : 'Operação não lida.'), J.conclusao.acao]) });
    const comp = [];
    ordem.forEach(J => {
      METRICAS.forEach(([k, nome, t]) => {
        const a = J.ok[k], b = J.fora[k], r = comp.length + 3, num = v => (v == null ? '' : t === 'pct' ? v : Math.round(v));
        comp.push([quando(J.corte), nome, t === 'pct' ? '%' : 'minutos', J.noPrazo, J.atrasados, num(a), num(b), a == null || b == null ? '' : { f: `G${r}-F${r}`, v: (t === 'pct' ? b - a : Math.round(b) - Math.round(a)) }, formato(a, t), formato(b, t)]);
      });
    });
    S.push({ name: 'No prazo x fora', title: titulo + ' · cada janela: quem cumpriu comparado com quem perdeu (valor do meio de cada grupo)', head: ['Janela (corte)', 'Medida', 'Unidade', Un + ' no prazo', Un + ' fora', 'No prazo', 'Fora', 'Diferença (fora − prazo)', 'No prazo (leitura)', 'Fora (leitura)'], widths: [15, 42, 10, 14, 12, 11, 11, 16, 16, 14], rows: comp });
    S.push({ name: 'Motivo final', title: titulo + ' · motivo final de cada perda (cada ' + (un === 'remessas' ? 'remessa' : 'pedido') + ' em um só)', head: ['Motivo final', Un, '% das perdas', 'Prova', 'Responsável', 'T1', 'T2', 'T3', 'Destinos mais atingidos', 'Veículos de chegada', 'O que fazer'],
      widths: [62, 12, 12, 12, 28, 9, 9, 9, 44, 54, 80], pct: [2],
      rows: D.finais.map((f, i) => [f.nome, D.nLinhas <= 200000 ? { f: `COUNTIF('${D.abaPacotes}'!$N:$N,A${i + 3})`, v: f.n } : f.n, { f: `IFERROR(B${i + 3}/SUM($B$3:$B$${D.finais.length + 2}),0)`, v: f.parte }, f.prova, f.quem, f.turnos[0], f.turnos[1], f.turnos[2], f.destinos.map(d => `${d[0]} (${d[1]})`).join('; '), f.veiculos.map(d => `${d[0]} (${d[1]})`).join('; '), f.acao]) });
    const F = D.fifo;
    if (F) {
      S.push({ name: 'FIFO descarga', title: titulo + ' · cada veículo na ordem de chegada ao CGE (esperas em minutos)', head: ['Chegada', 'ID da viagem', 'Linha', 'Turno da chegada', 'Deslacre', 'Início da descarga', 'Fim (95%)', 'Chegada → deslacre', 'Deslacre → início', 'Chegada → início', 'Duração da descarga', 'Pacotes bipados', 'Veículos na fila ao chegar', 'Descarregando ao chegar', 'Passaram na frente', 'Sem motivo no corte', 'Minutos perdidos na fila furada', Un + ' no prazo', Un + ' fora', 'Teriam feito a janela (estimativa)', 'Corte mais cedo da carga', 'Situação'],
        widths: [15, 18, 30, 9, 15, 15, 15, 11, 11, 11, 11, 10, 11, 11, 10, 10, 13, 10, 10, 15, 15, 44],
        rows: F.veiculos.slice().sort((a, b) => a.chegada - b.chegada).map(v => { const n = x => (x == null ? '' : Math.round(x)); return [quando(v.chegada), v.id, v.nome, v.turnoChegada, quando(v.deslacre), quando(v.inicio), quando(v.fim), n(v.esperaDeslacre), n(v.deslacreInicio), n(v.espera), n(v.duracao), v.pacotes, v.filaNaChegada, v.ativosNaChegada, v.nFuraram, v.nSemMotivo, n(v.ganho), v.pkNoPrazo, v.pkAtrasados, v.pkSalvaveis, quando(v.corte), v.inicio == null ? 'Ainda esperando no fim da leitura' : v.nSemMotivo ? (v.presoNoLacre ? 'FIFO quebrado: a espera foi antes do deslacre' : 'FIFO quebrado') : v.nFuraram ? 'Passado na frente por corte mais cedo' : 'Na ordem']; }) });
      const quem = [];
      F.veiculos.filter(v => v.nFuraram).sort((a, b) => b.ganho - a.ganho).forEach(v => v.furaram.forEach(b => quem.push([v.id, quando(v.chegada), quando(v.inicio), b.id, quando(b.chegada), quando(b.inicio), Math.round(dif(b.chegada, v.chegada)), v.inicio == null ? '' : Math.round(dif(v.inicio, b.inicio)), quando(v.corte), quando(b.corte), b.motivo])));
      S.push({ name: 'Quem passou na frente', title: titulo + ' · FIFO de descarga: veículo prejudicado e quem descarregou antes dele', head: ['Veículo prejudicado', 'Chegou', 'Começou a descarregar', 'Passou na frente', 'Chegou', 'Começou a descarregar', 'Chegou quantos min depois', 'Descarregou quantos min antes', 'Corte do prejudicado', 'Corte de quem passou', 'Justificativa'], widths: [18, 15, 15, 18, 15, 15, 14, 16, 15, 15, 24], rows: quem.slice(0, 20000) });
    }
    const P = D.piso;
    S.push({ name: 'FIFO piso', title: titulo + ' · FIFO do piso: já descarregado antes do corte e ficou enquanto outro mais novo saiu no prazo', head: ['Recorte', 'Nome', Un + ' comparáveis', 'Passados para trás', '% passados', 'Antecedência típica da descarga', 'Espera típica até sair'], widths: [12, 30, 16, 16, 12, 24, 22], pct: [4],
      rows: [['Total', 'Todos', P.comparaveis, P.furados, P.parte == null ? '' : P.parte, dur(P.antecedencia), '']].concat(P.porTurno.map(t => ['Turno', t.turno, t.comparaveis, t.furados, t.parte == null ? '' : t.parte, '', '']), P.porDestino.map(d => ['Destino', d.destino, d.comparaveis, d.n, d.comparaveis ? d.n / d.comparaveis : '', dur(d.antecedencia), dur(d.espera)])).map((l, i) => { l[4] = { f: `IFERROR(D${i + 3}/C${i + 3},0)`, v: l[2] ? l[3] / l[2] : 0 }; return l; }) });
    const E = D.equipe;
    if (E) {
      S.push({ name: 'Equipe por hora', title: titulo + ' · aparelhos bipando por hora no CGE (aparelho não é pessoa; nenhum nome é guardado)', head: ['Hora', 'Turno', 'Veículos na fila', 'Bipes de descarga', 'dos quais na esteira', 'Aparelhos na descarga', 'Bipes por aparelho', 'Bipes de carregamento (amostra 10 min)', 'Aparelhos no carregamento (amostra 10 min)', 'Alerta'], widths: [15, 8, 12, 14, 14, 14, 13, 15, 16, 52],
        rows: E.horas.map(h => [quando(h.t), h.turno, h.fila, h.bipesDesc == null ? '' : h.bipesDesc, h.esteira == null ? '' : h.esteira, h.aparelhosDesc == null ? '' : h.aparelhosDesc, h.porAparelho == null ? '' : h.porAparelho, h.bipesCarga == null ? '' : h.bipesCarga, h.aparelhosCarga == null ? '' : h.aparelhosCarga, [h.poucosDesc ? 'Poucos coletores na descarga com fila' : '', h.poucosCarga ? 'Poucos coletores no carregamento' : '', h.bipesDesc == null ? 'Hora não lida' : ''].filter(Boolean).join(' · ')]) });
      S.push({ name: 'Descarga parada', title: titulo + ' · intervalos sem nenhum bipe de descarga com veículo esperando', head: ['De', 'Até', 'Minutos', 'Turno', 'Troca de turno', 'Veículos esperando', 'IDs'], widths: [15, 15, 10, 8, 14, 16, 90], rows: E.paradas.map(p => [quando(p.de), quando(p.ate), p.min, p.turno, p.trocaTurno ? 'Sim' : 'Não', p.veiculos, p.ids.slice(0, 12).join(', ')]) });
    }
    return S;
  }

  /** cada perda, um por linha, com o motivo final (aba grande: vai no fim da planilha) */
  function sheetPacotes(R, titulo, nomeAba) {
    const Ds = root.Dossie || (typeof require === 'function' ? require('./dossie.js') : null);
    const just = Ds && R.janela ? Ds.justificador(R, R.janela) : () => '';
    const etapa = x => { const p = Ds && x.etapaPior ? Ds.PASSOS.find(q => q[0] === x.etapaPior) : null; return p ? p[1] : x.etapas ? 'Nenhuma etapa 15 min acima de quem cumpriu' : ''; };
    return { name: nomeAba || 'Cada atraso', title: titulo + ' · cada perda com o motivo final', head: [R.unidade === 'remessas' ? 'Remessa' : 'Pedido', 'Janela (corte)', 'Destino', 'Veículo de chegada', 'Chegada planejada', 'Chegada real', 'Veículo começou a descarregar', 'Espera do veículo (min)', 'Pacote descarregado', 'Bipe de saída', 'Saída', 'Passados na frente no piso', 'Veículos que furaram a fila do dele', 'Motivo final', 'Prova', 'Responsável', 'Justificativa do atraso', 'Origem', 'Saída da origem (plano)', 'Saída da origem (real)', 'Viagem de saída', 'Horas no CGE até sair', 'Etapa que mais atrasou este pacote', 'Minutos a mais que quem cumpriu', 'Comparado com'],
      widths: [18, 15, 20, 18, 15, 15, 15, 12, 15, 15, 15, 14, 14, 62, 12, 28, 140, 22, 15, 15, 18, 12, 60, 14, 24],
      rows: (R.linhas || []).slice(0, 200000).map(x => [String(x.id), quando(x.corte), x.destino, x.viagemCheg, quando(x.plan), quando(x.cheg), quando(x.vInicio), x.vEspera == null ? '' : Math.round(x.vEspera), quando(x.pronto), quando(x.bipeSaida), quando(x.saida), x.passaram == null ? '' : x.passaram, x.vFuraram == null ? '' : x.vFuraram, FINAL[x.final] ? FINAL[x.final].nome : '', FINAL[x.final] ? FINAL[x.final].prova : '', FINAL[x.final] ? FINAL[x.final].quem : '', just(x), x.origem || '', quando(x.saidaOrigemPlan), quando(x.saidaOrigem), x.viagemSaida || '', x.pronto != null && saidaDe(x) != null ? Math.round((saidaDe(x) - x.pronto) / H * 10) / 10 : '', etapa(x), x.etapaExcesso == null ? '' : Math.round(x.etapaExcesso), x.etapas ? x.etapaRef : '']) };
  }

  /** faixa de horas a ler da operação: do começo das chegadas dos atrasados até depois do último corte relevante, no máximo `maxH` */
  function faixaOperacao(linhas, maxH) {
    const at = linhas.filter(x => x.st === 'fora' && x.cheg != null); if (!at.length) return null;
    let de = q(at.map(x => x.cheg), 0.05) - 2 * H;
    const fins = at.map(x => (x.pronto != null ? x.pronto : x.corte)).filter(x => x != null);
    let ate = Math.max(q(fins, 0.95), q(at.map(x => x.corte).filter(x => x != null), 0.9) || 0) + 2 * H;
    ate = Math.min(ate, Date.now() - 3 * H - 10 * M);              // horário do JMS (Brasília)
    const limite = (maxH || 48) * H;
    let cortado = false;
    if (ate - de > limite) {
      // fica com as `maxH` horas que terminam logo depois da janela que mais perdeu (o antes e o depois do corte dela)
      const maior = contar(at, x => x.corte)[0];
      if (maior) {
        const dela = at.filter(x => x.corte === maior[0]);
        const fimDela = Math.min(maior[0] + 12 * H, Math.max(maior[0] + 2 * H, (q(dela.map(x => x.pronto), 0.9) || 0) + H));
        ate = Math.min(ate, fimDela);
      }
      de = Math.max(de, ate - limite); cortado = true;
    }
    if (!(ate > de)) return null;
    // começa e termina na virada de turno (00, 06, 14 e 22 h), para o volume de cada turno vir inteiro; nunca passa da hora atual do JMS
    const agora = Date.now() - 3 * H - 10 * M, VIRADAS = [0, 6, 14, 22, 24];
    const virada = (t, sobe) => { const dia = Math.floor(t / (24 * H)) * 24 * H, h = (t - dia) / H; return dia + (sobe ? VIRADAS.find(v => v >= h) : VIRADAS.filter(v => v <= h).pop()) * H; };
    return { de: virada(de, false), ate: Math.max(ate, Math.min(virada(ate, true), agora)), cortado };
  }

  const API = { FINAL, METRICAS, formato, analisar, sheets, sheetPacotes, fifoDescarga, fifoPiso, equipe, noIntervalo, faixaOperacao, decisiva };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Janela = API;
})(typeof self !== 'undefined' ? self : globalThis);
