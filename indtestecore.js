'use strict';
/* "Indicadores teste Mikael": definição de cada indicador (consulta do JMS, conta e leitura). Lógica pura: sem DOM e sem rede.
   Consultas e parâmetros capturados das próprias telas do JMS em 25/11/2026. Conferidos número a número com a tela no mesmo dia:
   falta de bipe, pesagem, triagem na esteira e eficiência dos equipamentos. Não há metas inventadas aqui. */
(function (root) {
  const num = v => { if (v === null || v === undefined || v === '') return null; const n = Number(String(v).replace('%', '').replace(',', '.')); return isFinite(n) ? n : null; };
  const razao = (a, b) => (a === null || b === null || !b ? null : a / b);
  const pad = n => (n < 10 ? '0' : '') + n;
  const soma = (d, n) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.getUTCFullYear() + '-' + pad(t.getUTCMonth() + 1) + '-' + pad(t.getUTCDate()); };
  const diaCheio = d => ({ startTime: d + ' 00:00:00', endTime: d + ' 23:59:59' });
  const diaOperacional = d => ({ startTime: d + ' 14:00:00', endTime: soma(d, 1) + ' 13:59:59' });
  const pg = o => Object.assign({ current: 1, size: 100, countryId: '1' }, o);
  const primeiro = regs => (regs && regs[0]) || {};
  // taxa pronta: valor = a ÷ b ; sem denominador = o JMS ainda não publicou
  const taxa = (a, b, detalhe) => ({ valor: razao(num(a), num(b)), num: num(a), den: num(b), detalhe: detalhe || [] });
  const det = (rotulo, v) => [rotulo, num(v)];

  const GRUPOS = [
    { id: 'triagem', nome: 'Triagem e processamento' },
    { id: 'prazo', nome: 'Prazo de expedição' },
    { id: 'qualidade', nome: 'Qualidade e disciplina de bipe' },
    { id: 'estoque', nome: 'Backlog e pendências (oficial)' },
    { id: 'veicOficial', nome: 'Veículos · relatórios oficiais do JMS' }
  ];

  // relatórios mensais de pontualidade: uma coluna por dia ("24_total", "24_isnotpunctuality")
  const mes = d => { const [a, m] = d.split('-').map(Number); return { startTime: d.slice(0, 8) + '01 00:00:00', endTime: d.slice(0, 8) + pad(new Date(Date.UTC(a, m, 0)).getUTCDate()) + ' 23:59:59' }; };
  const pontualMes = (campoCentro, campoAtraso) => (regs, c, dia) => {
    const r = (regs || []).find(x => String(x[campoCentro]) === String(c.centro)); if (!r) return { valor: null, detalhe: [] };
    const n = Number(dia.slice(8, 10)), total = num(r[n + '_total']), atraso = num(r[n + '_' + campoAtraso]);
    return taxa(total === null || atraso === null ? null : total - atraso, total, [det('Com atraso no dia', atraso), det('No mês: viagens', r.month_total), det('No mês: com atraso', r['month_' + campoAtraso])]);
  };
  const operacao = (d, c) => pg(Object.assign(diaCheio(d), { groupByKey: 'day', centerCode: c.centro }));
  const linhaCentro = (regs, c) => (regs || []).find(x => String(x.centerCode) === String(c.centro)) || {};
  const pesoOrigem = (d, c) => pg(Object.assign(diaCheio(d), { groupByKey: 'center', distributeCode: c.centro, modelName: '始发中心称重率报表-Resumo' }));

  // melhor: 'alto' ou 'baixo' = qual sentido é bom (usado só para a seta da tendência)
  const LISTA = [
    { id: 'volEquip', grupo: 'triagem', nome: 'Volume triado nos equipamentos', tipo: 'qtd', melhor: 'alto',
      formula: 'soma dos volumes de todos os equipamentos da unidade no dia', tela: 'Dispositivo inteligente › Relatório de Eficiência',
      rota: 'efficiencyReport', caminho: 'detail/sdp_eq_efficiency_statistics_total',
      corpo: (d, c) => pg(Object.assign(diaCheio(d), { agencyAreaCode: c.regional, agencyCenterCode: c.centro, dateType: '2', levelType: 1 })),
      ler: (regs, c) => {
        const r = (regs || []).filter(x => String(x.centerCode) === String(c.centro)); if (!r.length) return { valor: null, detalhe: [] };
        const nomes = { '交叉带': 'Esteira cruzada', DWS: 'DWS' }, detalhe = []; let v = 0, horas = 0;
        r.forEach(x => { const n = nomes[x.eqType] || x.eqType; v += num(x.sortVolume) || 0; horas += num(x.effTimes) || 0;
          detalhe.push([n + ': volumes', num(x.sortVolume)], [n + ': horas efetivas', num(x.effTimes)], [n + ': média por hora (JMS)', num(x.avgEffTimes)], [n + ': pico', num(x.peak)]); });
        return { valor: v, horas: horas, detalhe: detalhe };
      } },
    { id: 'esteiraOk', grupo: 'triagem', nome: 'Triagem normal na esteira', tipo: 'pct', melhor: 'alto',
      formula: 'triagens normais ÷ total de triagens (o resto é exceção: sem 3º segmento, ciclo máximo, sem leitura etc.)', tela: 'Dispositivo inteligente › Capacidade de triagem central',
      rota: 'CenterSortingVolume', caminho: 'detail/sdp_center_distribution_sum',
      corpo: (d, c) => pg(Object.assign(diaCheio(d), { networkCode: c.centro })),
      ler: regs => { const r = primeiro(regs); return taxa(r.norDisCount, r.disCount, [det('Exceções (rejeitos)', r.abnorDisCount)]); } },
    { id: 'triagemErrada', grupo: 'triagem', nome: 'Taxa de triagem errada', tipo: 'pct', melhor: 'baixo',
      formula: 'pedidos com erro de triagem ÷ volume expedido pelo centro (data de assinatura)', tela: 'Indicadores de Negócios › Taxa de triagem errada',
      rota: 'ErrorRateStandard', caminho: 'detail/center_error_rate_new_sum', amadurece: true,
      corpo: (d, c) => pg(Object.assign(diaCheio(d), { dateType: 'day', timeType: 'sign', transferCenterType: '1', transferCenterCode: c.centro })),
      ler: regs => { const r = primeiro(regs); return taxa(r.wrongType11Count, r.sendCount, [det('Erros feitos nesta etapa', r.wrongType12Count)]); } },
    { id: 'envioErrado', grupo: 'triagem', nome: 'Taxa de envio errado', tipo: 'pct', melhor: 'baixo',
      formula: 'enviados ao destino errado ÷ volume processado', tela: 'Indicadores de Negócios › Taxa de envio errado',
      rota: 'ErrorSendRate', caminho: 'detail/center_wrong_send_sum', amadurece: true,
      corpo: (d, c) => pg(Object.assign(diaCheio(d), { dateType: 'detail', transferCenterCode: c.centro })),
      ler: regs => { const r = primeiro(regs); return taxa(r.errorCount, r.totalCount, [det('Sem roteirização', r.noPlannerRoute), det('Sem 1º segmento', r.noFirstCode)]); } },
    { id: 'sacas', grupo: 'triagem', nome: 'Formação de sacas na saída', tipo: 'pct', melhor: 'alto',
      formula: 'pequenos pacotes colocados em saca ÷ pequenos pacotes que deveriam ir em saca', tela: 'Cabine de dados › Taxa de formação de sacos na saída',
      rota: 'TransitPackageRateOut', caminho: 'detail/dac_transfer_bagging_out_sum',
      corpo: (d, c) => pg(Object.assign(diaCheio(d), { groupKey: 'distributeCode', networkType: 2, siteCode: c.centro })),
      ler: regs => { const r = primeiro(regs); return taxa(r.realBaggingQty, r.shouldBaggingQty, [det('Sem saca', r.notBaggingQty)]); } },
    { id: 'pesagem', grupo: 'triagem', nome: 'Pesagem na transferência', tipo: 'pct', melhor: 'alto',
      formula: 'pacotes com peso real ÷ pacotes a pesar', tela: 'Indicadores de Negócios › Taxa de pesagem nas transferências',
      rota: 'WeighingRate', caminho: 'detail/transfer_weight_distribute_totalsum',
      corpo: (d, c) => pg(Object.assign(diaCheio(d), { distributionCode: c.centro })),
      ler: regs => { const r = primeiro(regs); return taxa(r.actualWeightCount, r.shouldWeightCount, [det('Sem pesagem', r.noWeightCount)]); } },

    { id: 'semPesoOrigem', grupo: 'triagem', nome: 'Origem: volumes sem pesagem', tipo: 'pct', melhor: 'baixo',
      formula: 'volumes não pesados no centro de origem ÷ volumes de origem', tela: 'Operação › Relatório de Taxa de Pesagem do Centro de Origem',
      rota: 'CenterWeightRate', caminho: 'detail/opt_center_weight_total', corpo: pesoOrigem, amadurece: true,
      ler: regs => { const r = primeiro(regs); return taxa(r.centerNoWeightCnt, r.totalCnt); } },
    { id: 'erroPesoOrigem', grupo: 'triagem', nome: 'Origem: erro de peso acima de 0,5 kg', tipo: 'pct', melhor: 'baixo',
      formula: 'volumes pesados com diferença acima de 0,5 kg ÷ volumes pesados', tela: 'Operação › Relatório de Taxa de Pesagem do Centro de Origem',
      rota: 'CenterWeightRate', caminho: 'detail/opt_center_weight_total', corpo: pesoOrigem, amadurece: true,
      ler: regs => { const r = primeiro(regs); return taxa(r.errorCnt, r.centerWeightCnt); } },

    { id: 'prazoHub', grupo: 'prazo', nome: 'Expedição no prazo SC → HUB', tipo: 'pct', melhor: 'alto',
      formula: 'expedidos no prazo ÷ volume processado · o dia vai das 14:00 às 13:59 do dia seguinte', tela: 'Indicadores de Negócios › Taxa de expedição no prazo SC-> HUB',
      rota: 'TimelinessRatio', caminho: 'detail/inward_transport_timely_rate_sum', amadurece: true,
      corpo: (d, c) => pg(Object.assign(diaOperacional(d), { dateType: 'day', centerCode: c.centro })),
      ler: regs => { const r = primeiro(regs); return taxa(r.inTimelyNum, r.totalNum, [det('Fora do prazo', r.noTimelyNum), det('Sem rota secundária', r.noShiftCount)]); } },
    { id: 'prazoScSc', grupo: 'prazo', nome: 'Expedição no prazo SC → SC', tipo: 'pct', melhor: 'alto',
      formula: 'no prazo ÷ (no prazo + fora do prazo), como o JMS calcula · dia das 14:00 às 13:59', tela: 'Indicadores de Negócios › Taxa de expedição no prazo SC->SC (Novo)',
      rota: 'OutboundTransshipmentNew', caminho: 'detail/departure_transport_timely_sum_verification', amadurece: true,
      corpo: (d, c) => pg(Object.assign(diaOperacional(d), { dateType: 'day', distributeCode: c.centro, distributeName: c.nome }, c.idInterno ? { distributeId: c.idInterno } : {})),
      ler: regs => { const r = primeiro(regs), a = num(r.timelyNum), f = num(r.untimelyNum);
        return taxa(a, a === null || f === null ? null : a + f, [det('Pedidos expedidos', r.sendNum), det('Sem rota principal', r.unrouteNum), det('Sem horário de chegada', r.unarriveNum), det('Destino errado', r.wrongNum)]); } },

    { id: 'faltaRec', grupo: 'qualidade', nome: 'Sem bipe de recebimento', tipo: 'pct', melhor: 'baixo',
      formula: 'pedidos sem bipe no recebimento ÷ pedidos a bipar', tela: 'Indicadores de Negócios › Relatório de Varredura Perdida de Chegada e Partida do Centro novo',
      rota: 'BuildSideLeakageNewNew', caminho: 'detail/center_missscan_next_sum', amadurece: true,
      corpo: (d, c) => pg(Object.assign(diaCheio(d), { centerCode: c.centro, dateType: 'day', groupKey: 'centerCode' })),
      ler: regs => { const r = primeiro(regs); return taxa(r.billcodeArrive, r.sumBillcode); } },
    { id: 'faltaExp', grupo: 'qualidade', nome: 'Sem bipe de expedição', tipo: 'pct', melhor: 'baixo',
      formula: 'pedidos sem bipe na expedição ÷ pedidos a bipar', tela: 'Indicadores de Negócios › Relatório de Varredura Perdida de Chegada e Partida do Centro novo',
      rota: 'BuildSideLeakageNewNew', caminho: 'detail/center_missscan_next_sum', amadurece: true,
      corpo: (d, c) => pg(Object.assign(diaCheio(d), { centerCode: c.centro, dateType: 'day', groupKey: 'centerCode' })),
      ler: regs => { const r = primeiro(regs); return taxa(r.billcodeOut, r.sumBillcode); } },
    { id: 'avaria', grupo: 'qualidade', nome: 'Taxa de avaria', tipo: 'ppm', melhor: 'baixo',
      formula: 'pedidos avariados ÷ volume processado, em partes por milhão', tela: 'Qualidade de serviço › Relatório de Taxa de Avaria',
      api: 'AvariaResumoApi', amadurece: true,
      ler: (regs, c) => { const r = (regs || []).find(x => String(x.networkCode) === String(c.centro)) || primeiro(regs); return taxa(r.breakageTicketNumber, r.operaNumber, [det('Valor avariado (R$)', r.breakageAmount)]); } },
    { id: 'extravio', grupo: 'qualidade', nome: 'Taxa de extravio', tipo: 'ppm', melhor: 'baixo',
      formula: 'pedidos extraviados ÷ volume processado, em partes por milhão', tela: 'Qualidade de serviço › Relatório de Taxa de Extravio',
      api: 'ExtravioResumoApi', amadurece: true,
      ler: (regs, c) => { const r = (regs || []).find(x => String(x.networkCode) === String(c.centro)) || primeiro(regs); return taxa(r.missingTotal, r.operationTotal, [det('Valor extraviado (R$)', r.missingAmount)]); } },

    { id: 'backlog24', grupo: 'estoque', nome: 'Backlog SC 24H', tipo: 'pct', melhor: 'baixo',
      formula: 'backlog total ÷ volume processado · o JMS publica com cerca de 2 dias de atraso', tela: 'Indicadores de Negócios › Backlog SC 24H',
      rota: 'RetentionMonitoring', caminho: 'detailDir/businessin/operate/center_stay_sum', atraso: 2,
      corpo: (d, c) => pg(Object.assign(diaCheio(d), { centerCode: c.centro, dateType: 'day' })),
      ler: regs => { const r = primeiro(regs); return taxa(r.sySum, r.opSum, [det('Backlog total (volumes)', r.sySum), det('SC → HUB', r.inSum), det('SC → SC', r.ouSum), det('Erros operacionais', r.oprateStayTotal), det('Pacotes problemáticos (fora do total)', r.rpCode)]); } },
    { id: 'naoDespachado', grupo: 'estoque', nome: 'Recebido e ainda não despachado', tipo: 'qtd', melhor: 'baixo',
      formula: 'soma de “Entrada” e “Saída – recebido, mas não despachado” do relatório', tela: 'Cabine de dados › Relatório Operacional do Centro',
      rota: 'centerOperationReport', caminho: 'detail/dac_road_waybill_count', corpo: operacao, amadurece: true,
      ler: (regs, c) => { const r = linhaCentro(regs, c), a = num(r.inboundNotSent), b = num(r.outboundNotSent);
        return { valor: a === null || b === null ? null : a + b, detalhe: [det('Entrada: recebido, não despachado', a), det('Saída: recebido, não despachado', b), det('Entrada: despachado, não recebido', r.inboundSentNotArrived), det('Saída: despachado, não recebido', r.outboundSentNotArrived)] }; } },
    { id: 'previstoNaoChegou', grupo: 'estoque', nome: 'Volumes previstos que não chegaram', tipo: 'qtd', melhor: 'baixo',
      formula: 'coluna “Volumes previstos que ainda não chegaram”', tela: 'Cabine de dados › Relatório Operacional do Centro',
      rota: 'centerOperationReport', caminho: 'detail/dac_road_waybill_count', corpo: operacao, amadurece: true,
      ler: (regs, c) => { const r = linhaCentro(regs, c); return { valor: num(r.itemsMissing), detalhe: [det('Previstos: peças avulsas', r.itemsShouldSingle), det('Chegaram: peças avulsas', r.itemsActualSingle), det('Previstos: sacos de transbordo', r.itemsShouldTransitPkg), det('Chegaram: sacos de transbordo', r.itemsActualTransitPkg)] }; } },

    { id: 'saidaTronco', grupo: 'veicOficial', nome: 'Saída no prazo · linha troncal', tipo: 'pct', melhor: 'alto',
      formula: '(partidas − partidas com atraso) ÷ partidas do dia', tela: 'Indicadores de Negócios › Taxa de Ocupação › Taxa de saída no prazo',
      rota: 'SendOnTimeRate', caminho: 'detailDir/businessin/truncLine_rate-total/truncLine_sendOnTime_transfer', amadurece: true,
      corpo: (d, c) => pg(Object.assign(mes(d), { type: '0', distributeCode: c.centro, franCode: c.centro })), ler: pontualMes('startcentercode', 'isnotpunctuality') },
    { id: 'chegadaTronco', grupo: 'veicOficial', nome: 'Chegada no prazo · linha troncal', tipo: 'pct', melhor: 'alto',
      formula: '(chegadas − chegadas com atraso) ÷ chegadas do dia', tela: 'Indicadores de Negócios › Taxa de Ocupação › CHEGADA',
      rota: 'ArriveOnTimeRate', caminho: 'detailDir/businessin/truncLine_rate-total/truncLine_arriveOnTime_transfer', amadurece: true,
      corpo: (d, c) => pg(Object.assign(mes(d), { type: '0', distributeCode: c.centro, franCode: c.centro })), ler: pontualMes('endcentercode', 'arrivenotontime') },
    { id: 'saidaSecundaria', grupo: 'veicOficial', nome: 'Saída no prazo · linha secundária', tipo: 'pct', melhor: 'alto',
      formula: '(previstas − atrasadas − não despachadas) ÷ previstas', tela: 'Cabine de dados › Relatório Operacional do Centro',
      rota: 'centerOperationReport', caminho: 'detail/dac_road_waybill_count', corpo: operacao, amadurece: true,
      ler: (regs, c) => { const r = linhaCentro(regs, c), p = num(r.branchDepShould), a = num(r.branchDepLate), n = num(r.branchDepNotDeparted);
        return taxa(p === null || a === null || n === null ? null : p - a - n, p, [det('Saíram com atraso', a), det('Não despachadas', n), det('Troncal: saídas previstas', r.trunkDepShould), det('Troncal: com atraso', r.trunkDepLate), det('Troncal: não despachadas', r.trunkDepNotDeparted)]); } }
  ];

  // ---------- veículos: calculado pelas listas de viagens do JMS (definição própria, declarada na tela) ----------
  const W = s => { const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(s || ''); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)) : null; };
  const mediana = a => { const v = a.filter(x => x !== null && isFinite(x)).sort((x, y) => x - y); return v.length ? v[v.length >> 1] : null; };
  const TOLERANCIA_MIN = 15;
  function veiculos(viagens, dia, centro) {
    const vistos = new Set(), saidas = [], chegadas = [], espera = [];
    for (const r of viagens) {
      if (!r.shipmentNo || vistos.has(r.shipmentNo) || Number(r.shipmentState) === 5) continue; vistos.add(r.shipmentNo);
      if (String(r.startCode) === String(centro) && String(r.plannedDepartureTime || '').slice(0, 10) === dia) {
        const p = W(r.plannedDepartureTime), a = W(r.actualDepartureTime || r.appDepartureTime); saidas.push(p !== null && a !== null ? (a - p) / 60000 : null);
      }
      if (String(r.endCode) === String(centro) && String(r.plannedArrivalTime || '').slice(0, 10) === dia) {
        const p = W(r.plannedArrivalTime), a = W(r.actualArrivalTime); chegadas.push(p !== null && a !== null ? (a - p) / 60000 : null);
        const u = W(r.actualUnlockTime || r.unlockTime || r.actualUnsealTime); if (a !== null && u !== null && u >= a && u - a < 48 * 3600000) espera.push((u - a) / 60000);
      }
    }
    const pontual = (lista) => { const feitas = lista.filter(x => x !== null); return Object.assign(taxa(feitas.filter(x => x <= TOLERANCIA_MIN).length, feitas.length), { planejadas: lista.length, semHorario: lista.length - feitas.length, medianaAtraso: mediana(feitas), noHorario: feitas.filter(x => x <= 0).length }); };
    return { saida: pontual(saidas), chegada: pontual(chegadas), espera: { valor: mediana(espera), den: espera.length } };
  }

  // situação do número para a data escolhida
  function selo(ind, dia, hoje, r) {
    if (!r || r.erro) return r && r.erro ? 'erro na consulta' : '';
    if (r.valor === null) return 'o JMS não publicou este dia';
    const idade = Math.round((W(hoje + ' 00:00:00') - W(dia + ' 00:00:00')) / 86400000);
    if (idade <= 0) return 'dia em andamento';
    if (ind.amadurece && idade <= 2) return 'ainda pode mudar';
    return '';
  }

  function formatar(tipo, v) {
    if (v === null || v === undefined) return '—';
    if (tipo === 'pct') return (v * 100).toFixed(2).replace('.', ',') + '%';
    if (tipo === 'ppm') return Math.round(v * 1e6).toLocaleString('pt-BR') + ' por milhão';
    return Math.round(v).toLocaleString('pt-BR');
  }

  // ---------- visão do mês ----------
  // dias fechados do mês (o dia de hoje fica de fora; no dia 1º do mês corrente, só ele)
  function diasDoMes(m, hoje) {
    const [a, mm] = m.split('-').map(Number), ult = new Date(Date.UTC(a, mm, 0)).getUTCDate(), out = [];
    for (let d = 1; d <= ult; d++) { const x = m + '-' + pad(d); if (x < hoje) out.push(x); }
    return out.length || m + '-01' > hoje ? out : [hoje];
  }
  const med = v => { const s = v.slice().sort((x, y) => x - y); return s.length % 2 ? s[s.length >> 1] : (s[(s.length >> 1) - 1] + s[s.length >> 1]) / 2; };
  const somaDe = v => v.reduce((s, x) => s + x, 0);
  const cheio = v => v !== null && v !== undefined;
  /** junta as leituras diárias num número do período. Taxa de fluxo = soma dos numeradores ÷ soma dos denominadores;
      volume triado soma; pendência (estoque) é média dos dias; tempo é mediana. Não é um número oficial do JMS. */
  function consolidar(ind, leituras) {
    const R = (leituras || []).filter(r => r && cheio(r.valor));
    if (!R.length) return null;
    const n = R.length, foto = ind.grupo === 'estoque';
    let o;
    if (ind.tipo === 'min') o = { valor: med(R.map(r => r.valor)), den: somaDe(R.map(r => r.den || 0)), como: 'mediana de ' + n + ' dias' };
    else if (ind.tipo !== 'qtd' && !foto && R.every(r => r.den)) { const nu = somaDe(R.map(r => r.num)), de = somaDe(R.map(r => r.den)); o = { valor: nu / de, num: nu, den: de, como: 'soma de ' + n + ' dias: ' + Math.round(nu).toLocaleString('pt-BR') + ' de ' + Math.round(de).toLocaleString('pt-BR') }; }
    else if (ind.id === 'volEquip') o = { valor: somaDe(R.map(r => r.valor)), horas: somaDe(R.map(r => r.horas || 0)), como: 'total de ' + n + ' dias' };
    else o = { valor: somaDe(R.map(r => r.valor)) / n, como: 'média diária de ' + n + ' dias' };
    o.dias = n;
    const nomes = []; R.forEach(r => (r.detalhe || []).forEach(l => { if (nomes.indexOf(l[0]) < 0) nomes.push(l[0]); }));
    o.detalhe = nomes.map(nome => {
      const v = R.map(r => { const l = (r.detalhe || []).find(x => x[0] === nome); return l ? l[1] : null; }).filter(cheio);
      if (!v.length) return [nome, null];
      return [nome, /^No mês/.test(nome) ? v[v.length - 1] : /pico/i.test(nome) ? Math.max.apply(null, v) : (foto || /por hora/i.test(nome)) ? somaDe(v) / v.length : somaDe(v)];
    });
    if (R.some(r => cheio(r.planejadas))) { ['planejadas', 'noHorario', 'semHorario'].forEach(k => { o[k] = somaDe(R.map(r => r[k] || 0)); }); const a = R.map(r => r.medianaAtraso).filter(cheio); o.medianaAtraso = a.length ? med(a) : null; }
    return o;
  }
  // semanas de segunda a domingo, cortadas nas bordas da lista de dias
  function semanas(dias) {
    const out = [];
    dias.forEach(d => { const dow = new Date(d + 'T00:00:00Z').getUTCDay(); if (!out.length || dow === 1) out.push([]); out[out.length - 1].push(d); });
    return out;
  }

  const API = { GRUPOS, LISTA, veiculos, selo, formatar, soma, diaOperacional, diaCheio, TOLERANCIA_MIN, diasDoMes, consolidar, semanas };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.INDT = API;
})(typeof self !== 'undefined' ? self : this);
