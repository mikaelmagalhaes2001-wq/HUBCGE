// CARTEIRA DO DIA (pedido do usuário, 29/11/2026): tudo que é recebimento do dia, numa conta só que FECHA:
//     VOLUME PREVISTO = DESCARREGADO (bipe a bipe) + PENDENTE
// Entra: o que já foi bipado hoje (qualquer veículo, inclusive o que chegou antes ou sem chegada registrada no JMS),
// o que está na base sem terminar, as viagens planejadas para o dia, as atrasadas e as adiantadas que o Techis / JMS / rota
// dizem que chegam no dia (quem decide isso é previsao/dash-data.js).
// Não entra: viagem cuja previsão real caiu em outro dia (futuro), nem o que falta de veículo que já parou de descarregar
// ou que ainda não chegou (chegada prevista no futuro).
// Contas puras: sem rede, sem tela.
(function (root) {
  const PARADA_S = 3600;        // regra do usuário: 1 hora sem bipar = descarga concluída
  const SOLTO = 0.01;           // menos de 1% da carga bipada = bipes avulsos, o veículo segue aguardando
  const GRUPOS = [
    ['hoje', 'Planejadas para o dia'],
    ['atrasada', 'Atrasadas de dias anteriores (chegaram ou chegam no dia)'],
    ['adiantada', 'Adiantadas (planejadas para depois, chegaram ou chegam no dia)'],
    ['anterior', 'Chegaram antes ou sem chegada registrada, com descarga no dia']
  ];
  const ONDE = [
    ['descarregando', 'Descarregando'], ['patio', 'No pátio, sem descarga'], ['diferenca', 'Encerradas com diferença'],
    ['transito', 'Em trânsito'], ['origem', 'Ainda na origem']
  ];
  const turnoDaHora = (h) => (h >= 6 && h < 14 ? 'T1' : h >= 14 && h < 22 ? 'T2' : 'T3');
  const previsaoReal = (e) => !!e && /^(Techis|sistema JMS|rota)/.test(e.src || '');
  const zero = () => ({ veiculos: 0, recebido: 0, falta: 0, total: 0 });

  /** o: { trips: viagens do painel, r: RECEBIDO.contar(), veiculos: todos os lidos pelo contador, dia, agoraSeg (segundo do dia; 86399 num dia passado), escopo: 'DIA'|'T1'|'T2'|'T3' } */
  function montar(o) {
    const r = o.r; if (!r || !r.porId) return null;
    const escopo = o.escopo || 'DIA', dia = o.dia, agora = o.agoraSeg == null ? 86399 : o.agoraSeg;
    const doTurno = (x) => (!x ? 0 : escopo === 'DIA' ? x.n : x.turnos[escopo]);
    const linhas = [], noPainel = new Set();

    for (const t of o.trips || []) {
      noPainel.add(t.id);
      const x = r.porId[t.id], carga = Number(t.vol) || 0;
      // sem leitura do contador para o veículo, vale o que o painel já leu
      const bipado = x ? x.bip : Number(t.dx && t.dx.feito) || 0;
      const falta = Math.max(0, carga - bipado);
      const plano = String(t.arrival || '').slice(0, 10);
      const grupo = t.descPassada ? 'anterior' : plano === dia ? 'hoje' : plano && plano < dia ? 'atrasada' : 'adiantada';
      let onde;
      if (t.chegou) onde = t.status === 'DESCARREGADO' ? 'diferenca' : t.status === 'NO PATIO' ? 'patio' : 'descarregando';
      else onde = t.status === 'EM TRANSITO' ? 'transito' : 'origem';
      // regra do usuário (02/12/2026): veículo que chegou, já bipou e está há 1 hora ou mais sem bipar sai de "descarregando" e do pendente
      // (concluído com diferença); se voltar a bipar, volta a ser considerado recebendo no ciclo seguinte
      const parada = !!(t.chegou && x && x.ultimo != null && agora - x.ultimo >= PARADA_S && x.bip >= carga * SOLTO && (onde === 'descarregando' || onde === 'patio'));
      if (parada) onde = 'diferenca';
      const faltaFinal = parada ? 0 : falta;
      const eta = t.x && t.x.eta;
      linhas.push({ id: t.id, nome: t.name, origem: t.origin, grupo, onde, parada, turno: t.turno, carga, recebido: doTurno(x), recebidoDia: x ? x.n : 0, falta: faltaFinal, chegou: !!t.chegou,
        previsao: !t.chegou && eta ? eta.when : null, fonte: !t.chegou && eta ? eta.src : '', semPrevisao: !t.chegou && !previsaoReal(eta), plano: t.arrival, noPainel: true });
    }

    // veículos fora da lista do dia: entram pelo que biparam hoje e pelo que ainda têm a descarregar — chegado hoje, antes
    // (atraso de descarga) ou sem chegada registrada no JMS; só NÃO entra quem tem chegada no futuro (ainda não é carga do dia)
    for (const v of o.veiculos || []) {
      if (noPainel.has(v.id)) continue;
      const x = r.porId[v.id]; if (!x) continue;
      const chegadaDia = String(v.chegada || '').slice(0, 10);
      const carga = Number(v.carga) || 0, parado = x.ultimo == null ? null : agora - x.ultimo;
      const avulsos = carga > 0 && x.bip < carga * SOLTO;
      let onde = '', falta = 0;
      // a carga que falta (pendente) só soma de veículo que já devia estar aqui: chegada até o dia alvo, ou sem chegada registrada
      if (carga > 0 && !v.saiu && chegadaDia <= dia) {
        if (avulsos && v.chegada) { onde = 'patio'; falta = carga - x.bip; }
        else if (!avulsos && x.n > 0 && parado !== null && parado < PARADA_S) { onde = 'descarregando'; falta = Math.max(0, carga - x.bip); }
      }
      if (!x.n && !falta) continue;
      const turno = turnoDaHora(Math.floor((onde ? agora : x.ultimo || 0) / 3600));
      linhas.push({ id: v.id, nome: v.nome || v.id, origem: v.origem, grupo: 'anterior', onde: falta ? onde : '', turno, carga, recebido: doTurno(x), recebidoDia: x.n, falta, chegou: true,
        previsao: null, fonte: '', semPrevisao: false, plano: '', chegada: v.chegada || '', noPainel: false });
    }

    // num turno: o recebido é o que foi bipado nele; o que falta é o das viagens daquele turno
    for (const l of linhas) { l.faltaEscopo = escopo === 'DIA' || l.turno === escopo ? l.falta : 0; l.total = l.recebido + l.faltaEscopo; }
    const dentro = linhas.filter((l) => l.recebido > 0 || l.faltaEscopo > 0 || (l.noPainel && (escopo === 'DIA' || l.turno === escopo)));

    const grupos = {}, onde = {};
    for (const [k] of GRUPOS) grupos[k] = zero();
    for (const [k] of ONDE) onde[k] = { veiculos: 0, falta: 0 };
    const T = zero(), semPrev = { veiculos: 0, falta: 0 };
    for (const l of dentro) {
      for (const a of [grupos[l.grupo], T]) { a.veiculos++; a.recebido += l.recebido; a.falta += l.faltaEscopo; a.total += l.total; }
      if (l.faltaEscopo > 0 && onde[l.onde]) { onde[l.onde].veiculos++; onde[l.onde].falta += l.faltaEscopo; }
      if (l.faltaEscopo > 0 && l.semPrevisao) { semPrev.veiculos++; semPrev.falta += l.faltaEscopo; }
    }
    // o recebido tem de ser o mesmo do contador, sem sobra: é o que garante a conta fechada
    const recebidoContador = escopo === 'DIA' ? r.total : r.turnos[escopo];
    return { escopo, previsto: T.total, recebido: T.recebido, falta: T.falta, veiculos: T.veiculos, grupos, onde, semPrevisao: semPrev, linhas: dentro, confere: T.recebido === recebidoContador && T.total === T.recebido + T.falta };
  }

  const api = { montar, GRUPOS, ONDE, turnoDaHora, previsaoReal };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CARTEIRA = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
