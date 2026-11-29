// Roda DENTRO da página do JMS (world MAIN), com a sessão e o token do próprio usuário.
// Precisa ser autocontida: é serializada pelo chrome.scripting.executeScript.
async function jmsCollect(opts) {
  const { day, back, baseCode, baseSimple } = opts;
  const token = localStorage.getItem('YL_TOKEN');
  if (!token) throw new Error('Sessão do JMS não encontrada. Faça login no JMS e tente de novo.');

  async function api(path, params, route) {
    const q = new URLSearchParams(params).toString();
    const res = await fetch('https://gw.jtjms-br.com' + path + (q ? '?' + q : ''), {
      headers: {
        authToken: token,
        lang: 'PT',
        langType: 'PT',
        timezone: 'GMT-0300',
        routeName: route || 'monitoringSearch',
        'Content-Type': 'application/json;charset=utf-8',
      },
    });
    if (res.status === 401) throw new Error('Sessão do JMS expirou por inatividade. Recarregue a aba do JMS, faça login e tente de novo.');
    if (!res.ok) throw new Error(`JMS respondeu HTTP ${res.status} em ${path}`);
    const j = await res.json();
    if (j.code === 401) throw new Error('Sessão do JMS expirou por inatividade. Recarregue a aba do JMS, faça login e tente de novo.');
    if (j.code !== 1) throw new Error(`JMS recusou ${path}: ${j.msg || 'código ' + j.code}. Se a sessão expirou, recarregue o JMS.`);
    return j.data;
  }


  // páginas em paralelo (a 1ª define o total; as demais saem 4 por vez) — antes eram em fila, uma por vez
  async function allPages(fn, max) {
    const first = await fn(1), pages = Math.min(first.pages || 1, max || 999), out = { 1: first.records || [] };
    const rest = []; for (let c = 2; c <= pages; c++) rest.push(c);
    let i = 0;
    await Promise.all(Array.from({ length: Math.min(4, rest.length) }, async () => { while (i < rest.length) { const c = rest[i++]; out[c] = (await fn(c)).records || []; } }));
    const all = []; for (let c = 1; c <= pages; c++) all.push(...(out[c] || []));
    return all;
  }

  // janela de saída: [dia - back, dia] (a chegada em CGE ocorre dias depois da saída)
  const [y, m, d] = day.split('-').map(Number);
  const fmt = (dt) => dt.toISOString().slice(0, 10);
  const startDay = fmt(new Date(Date.UTC(y, m - 1, d - back)));

  // 1) lista completa (todas as páginas)
  const records = await allPages((current) => api('/transportation/tmsShipment/page', {
    current, size: 100, startDateTime: `${startDay} 00:00:00`, endDateTime: `${day} 23:59:59`, searchType: 'manage',
  }));

  // 1b) viagens criadas há semanas (ex.: JBGX26101800005) não aparecem na janela curta: o filtro do JMS considera a CRIAÇÃO.
  //     Segunda varredura larga (limite do JMS: 31 dias), guardando só o que chega à base no dia alvo (plano ou real) ou segue pendente.
  try {
    const old0 = fmt(new Date(Date.UTC(y, m - 1, d - 30))), old1 = day;
    if (old1 >= old0) {
      const wide = await allPages((c2) => api('/transportation/tmsShipment/page', { current: c2, size: 100, startDateTime: `${old0} 00:00:00`, endDateTime: `${old1} 23:59:59`, searchType: 'manage' }), 12);
      for (const r of wide) {
          if (String(r.endCode) !== String(baseCode)) continue;
          const pa = (r.plannedArrivalTime || '').slice(0, 10), aa = (r.actualArrivalTime || '').slice(0, 10);
          if (pa === day || aa === day || (!aa && (r.actualUnlockTime || '').slice(0, 10) === day) || (pa < day && Number(r.shipmentState) !== 4 && !r.actualArrivalTime && !r.actualUnlockTime)) records.push(r);
      }
    }
  } catch (e) { /* complemento: se falhar, segue com a janela principal */ }

  // 1c) v2.45: o filtro do JMS não traz, na janela até o dia alvo, a viagem com saída planejada para depois dele que saiu e chegou ADIANTADA
  //     (conferido: GRU-CGE-0000-1, saída planejada 26/11 00:00, saiu 25/11 08:08 e chegou 25/11 22:11). Sem isto ela sumiria dos dois dias.
  try {
    const mais = (n) => fmt(new Date(Date.UTC(y, m - 1, d + n)));
    const frente = await allPages((c3) => api('/transportation/tmsShipment/page', { current: c3, size: 100, startDateTime: `${mais(1)} 00:00:00`, endDateTime: `${mais(2)} 23:59:59`, searchType: 'manage' }), 12);
    for (const r of frente) {
      const noFim = String(r.endCode) === String(baseCode);
      const chegouNoDia = (r.actualArrivalTime || r.actualUnlockTime || '').slice(0, 10) === day;
      const passaPelaBase = !noFim && String(r.shipmentName || '').toUpperCase().includes(baseSimple.toUpperCase()) && !!r.actualDepartureTime && r.actualDepartureTime.slice(0, 10) <= day; // o detalhe confirma a chegada na base
      if ((noFim && chegouNoDia) || passaPelaBase) records.push(r);
    }
  } catch (e) { /* complemento: se falhar, segue com a lista até o dia alvo */ }

  const seen = new Set();
  const uniq =records.filter((r) => (seen.has(r.shipmentNo) ? false : seen.add(r.shipmentNo)));
  const stats = { listadas: uniq.length, canceladas: 0, viaDetalhe: 0, falhasDetalhe: 0 };

  const base = [];
  const need = [];
  const outras = [];
  for (const r of uniq) {
    if (Number(r.shipmentState) === 5) { // estado 5 = Cancelado: fora do modelo, mas com movimento (saiu/volume/lacre) vira aviso, nunca some em silêncio
      stats.canceladas++;
      if (r.actualDepartureTime || r.actuallockTime || Number(r.scanMainWaybillNum) > 0) (stats.canceladasMov = stats.canceladasMov || []).push({ id: r.shipmentNo, name: r.shipmentName, qtd: Number(r.scanMainWaybillNum) || 0, saiu: !!r.actualDepartureTime, pdep: r.plannedDepartureTime || '', arr: r.plannedArrivalTime || '' });
      continue;
    }
    if (String(r.endCode) === String(baseCode)) base.push(r);
    else if (String(r.shipmentName || '').toUpperCase().includes(baseSimple.toUpperCase())) need.push(r);
    else if (String(r.startCode) !== String(baseCode)) outras.push(r);
  }
  // rotas que passam pela base sem ter o nome dela (troncais/primárias com outro rótulo): confere a lista de paradas, até 200 viagens
  need.push(...outras.slice(0, Math.max(0, 200 - need.length)));
  stats.semNomeBase = Math.min(outras.length, 200);

  // coordenadas (se a API do JMS trouxer): procura chaves terminadas em lat/lng com valor numérico válido
  const coordOf = (o) => {
    let lat = null, lng = null;
    for (const k of Object.keys(o || {})) {
      const v = o[k];
      if (v === null || v === '' || typeof v === 'object' || !isFinite(Number(v)) || Number(v) === 0) continue;
      if (lat === null && /lat(itude)?$/i.test(k)) lat = Number(v);
      else if (lng === null && /(lng|lon|long|longitude)$/i.test(k)) lng = Number(v);
    }
    return lat !== null && lng !== null && lat > -34 && lat < 6 && lng > -74 && lng < -34 ? { lat, lng } : {};
  };
  const stopOf = (s) => ({
    ...coordOf(s),
    name: s.networkName,
    code: s.networkCode,
    parr: s.plannedArrivalTime || null,
    earr: s.estimateArrivalTime || null,
    aarr: s.actualArrivalTime || null,
    pdep: s.plannedDepartureTime || null,
    adep: s.actualDepartureTime || null,
    lim: s.latestArrivalTime || null,
    unlock: s.unlockTime || null,
    optUnloadEnd: s.optUnloadEndTime || null, // INDICADOR de descarga finalizada: coluna 'hora de término do descarregamento (operação)' da tela de detalhe do JMS; só vem preenchida quando a operação finaliza a descarga do veículo
    unloadEnd: s.unloadEndTime || null, unloadStart: s.unloadStartTime || null, // fim/início de descarga que o próprio JMS calcula (pode ser mais novo que a lista de bipes)
    lockT: s.lockTime || null,
    srcArr: s.actualArrivalTimeSource || null,
    appArr: s.appArrivalTime || null,
    gpsArr: s.gpsArrivalTime || null,
    netW: Number(s.arrivalNetWeight) > 0 ? Number(s.arrivalNetWeight) : null,
  });

  const toItem = (r, arrival, stops) => {
    const cge = stops.find((s) => String(s.code) === String(baseCode) && s.parr);
    return {
      id: r.shipmentNo,
      name: r.shipmentName,
      origin: r.startName,
      vclass: r.vehicleClassName,
      group: r.vehicleTypegroup,
      jtype: r.shipmentType != null ? r.shipmentType : null, jtrans: r.transportType != null ? r.transportType : null, ovt: r.overtimeType != null ? r.overtimeType : null, startCode: r.startCode, endCode: r.endCode,
      qtd: r.scanMainWaybillNum,
      arrival,
      state: r.shipmentState,
      // o deslacre decide 'descarregando', então só vale o do CGE; o da lista é do fim da rota (só serve quando ela termina no CGE)
      unlock: (cge && cge.unlock) || (String(r.endCode) === String(baseCode) ? r.actualUnlockTime : null) || null,
      lock: r.actuallockTime || null,
      pdep: r.plannedDepartureTime || null,
      adep: r.actualDepartureTime || null,
      aarr: (cge && cge.aarr) || (String(r.endCode) === String(baseCode) ? r.actualArrivalTime : null) || null,
      earr: (cge && cge.earr) || null,
      lim: (cge && cge.lim) || null,
      appArr: (cge && cge.appArr) || null, gpsArr: (cge && cge.gpsArr) || null, srcArr: (cge && cge.srcArr) || null,
      stops,
      // rota que continua depois da base: quando o veículo chegou a uma parada seguinte, DEPOIS de passar pela base (então já saiu daqui)
      chegouDepois: (() => { const i = stops.findIndex((s) => String(s.code) === String(baseCode)); if (i < 0) return null; const aqui = stops[i].aarr || stops[i].unlock; return aqui ? stops.slice(i + 1).map((s) => s.aarr).filter((x) => x && x > aqui).sort()[0] || null : null; })(),
    };
  };

  // 2) detalhe de cada viagem candidata (rota completa); rotas que passam pela base sem terminar nela
  //    também dependem dele para saber a chegada planejada
  // ADIANTADOS: viagens planejadas para os dias seguintes (até FUT_DIAS) que já saíram e podem chegar no dia alvo.
  // Entram como candidatas (it.fut); o painel confirma pela previsão real (Techis / sistema JMS / rota) antes de contar no dia.
  const FUT_DIAS = 2;
  const addD = (n) => fmt(new Date(Date.UTC(y, m - 1, d + n)));
  const dFut = (s) => { const k = (s || '').slice(0, 10); return k > day && k <= addD(FUT_DIAS); };
  const emRota = (r) => !r.actualArrivalTime && Number(r.shipmentState) !== 4 && Number(r.shipmentState) !== 5 && (!!r.actualDepartureTime || Number(r.shipmentState) === 3);
  // quem decide se a adiantada chega no dia é a previsão real (Techis primeiro), no painel: a previsão do JMS não descarta ninguém aqui
  const futCand = (r) => dFut(r.plannedArrivalTime) && emRota(r);
  const pendenteAnterior = (r) => (r.plannedArrivalTime || '').slice(0, 10) < day && Number(r.shipmentState) !== 4 && !r.actualArrivalTime && !r.actualUnlockTime;
  // chegou em dia anterior (plano de dia anterior) e ainda não tinha deslacre antes de hoje: a descarga corre hoje, então é recebimento de hoje (até 3 dias atrás, para não arrastar viagem esquecida)
  const descPassadaR = (r) => !!r.actualArrivalTime && (r.plannedArrivalTime || '').slice(0, 10) < day && r.actualArrivalTime.slice(0, 10) < day && r.actualArrivalTime.slice(0, 10) >= addD(-3) && (!r.actualUnlockTime || r.actualUnlockTime.slice(0, 10) >= day) && Number(r.shipmentState) !== 5 && Number(r.shipmentState) !== 4; // v2.30: Concluída (estado 4) já é DESCARREGADO no dia da chegada; não volta a contar em outro dia
  const queue = [
    // dia alvo + veículos planejados para dias anteriores que AINDA não chegaram (atrasados que entram no dia alvo)
    ...base.filter((r) => (r.plannedArrivalTime || '').startsWith(day) || (r.actualArrivalTime || '').startsWith(day) || (!r.actualArrivalTime && (r.actualUnlockTime || '').startsWith(day)) ||pendenteAnterior(r) || descPassadaR(r) || futCand(r) || (dFut(r.plannedArrivalTime) && Number(r.shipmentState) === 4 && !!r.actualDepartureTime && r.actualDepartureTime.slice(0, 10) <= day)),
    ...need.filter((r) => (r.plannedDepartureTime || '').slice(0, 10) <= day || (!!r.actualDepartureTime && r.actualDepartureTime.slice(0, 10) <= day)),
  ];
  const items = [];
  let idx = 0;
  async function worker() {
    while (idx < queue.length) {
      const r = queue[idx++];
      const isBase = String(r.endCode) === String(baseCode);
      let stops = [], sh = {}, evs = [];
      try {
        const data = await api('/transportation/tmsShipment/traceDetail', { shipmentNo: r.shipmentNo });
        sh = data.shipmentDetail || {};
        stops = ((data.shipmentDetail && data.shipmentDetail.tmsShipmentStopVOList) || []).map(stopOf);
        evs = (Array.isArray(data.eventList) ? data.eventList : []).map((e) => ({ t: Number(e.eventType), d: e.eventDate || null, c: e.networkCode != null ? String(e.networkCode) : null, n: e.networkName || null, u: e.createByName || null, ph: e.phone || null }));
        stats.viaDetalhe++;
      } catch (e) {
        stats.falhasDetalhe++;
      }
      const cge = stops.find((s) => String(s.code) === String(baseCode) && s.parr);
      const arrival = cge ? cge.parr : isBase ? r.plannedArrivalTime : null;
      const chegouCge = !!((cge && cge.aarr) || (isBase && r.actualArrivalTime) || Number(r.shipmentState) === 4);
      const carry = !!arrival && arrival.slice(0, 10) < day && !chegouCge && (!cge || !cge.unlock);
      // critério da matriz: chegada planejada OU real no dia (quem chegou hoje com plano de ontem também conta)
      const aarrReal = String((cge && cge.aarr) || (isBase && r.actualArrivalTime) || '');
      const _d = (v) => String(v || '').slice(0, 10);
      // v2.45 (regra do usuário): planejada para o dia alvo, mas chegou à base em dia ANTERIOR = pertence ao dia em que chegou (lá entra por 'porChegada') e sai do dia alvo.
      // Vale a data da chegada real na base; sem ela, a do deslacre. Fica listada em stats.chegouAntes para conferência.
      let chegadaBase = aarrReal || String((cge && cge.unlock) || (isBase && r.actualUnlockTime) || '');
      // quem tem sinal de que chegou (check-in, deslacre ou 'Concluída') tem os bipes conferidos: se a descarga foi em dia anterior, vale esse dia
      let descReal = null;
      if (arrival && (chegadaBase || Number(r.shipmentState) === 4)) {
        descReal = await descarregouEm(r.shipmentNo, false, Number(r.scanMainWaybillNum) || 0);
        if (descReal && (!chegadaBase || _d(descReal) < _d(chegadaBase))) chegadaBase = descReal;
      }
      const porChegada = !!arrival && !arrival.startsWith(day) && !carry && chegadaBase.startsWith(day);
      if (arrival && arrival.startsWith(day) && chegadaBase && _d(chegadaBase) < day) {
        (stats.chegouAntes = stats.chegouAntes || []).push({ id: r.shipmentNo, name: r.shipmentName, origem: r.startName, plano: arrival, chegada: chegadaBase, qtd: Number(r.scanMainWaybillNum) || 0, porDescarga: !!descReal && descReal === chegadaBase });
        continue;
      }
      // o mesmo vale no outro sentido: chegou à base DEPOIS do dia alvo, pertence ao dia em que chegou
      if (arrival && arrival.startsWith(day) && chegadaBase && _d(chegadaBase) > day) {
        (stats.chegouDepoisDia = stats.chegouDepoisDia || []).push({ id: r.shipmentNo, name: r.shipmentName, origem: r.startName, plano: arrival, chegada: chegadaBase, qtd: Number(r.scanMainWaybillNum) || 0 });
        continue;
      }
      if (arrival && !arrival.startsWith(day) && descReal && _d(descReal) < day) continue;
      const descPassada = !!(cge && arrival && _d(arrival) < day && !carry && !porChegada && chegouCge && Number(r.shipmentState) !== 4 && aarrReal && _d(aarrReal) < day && _d(aarrReal) >= addD(-3) && (!cge.unlock || _d(cge.unlock) >= day || _d(cge.optUnloadEnd) >= day));
      const saiu = !!(r.actualDepartureTime || Number(r.shipmentState) === 3);
      const futArr = !!arrival && dFut(arrival) && !chegouCge && saiu;
      // "fantasma": atrasada de dia anterior que nunca saiu (sem saída real nem lacre) — não é veículo a receber, fica fora
      if (carry && !r.actualDepartureTime && !r.actuallockTime && (r.plannedDepartureTime || '').slice(0, 10) < day) { (stats.fantasmas = stats.fantasmas || []).push({ id: r.shipmentNo, name: r.shipmentName, arr: arrival }); continue; }
      if (arrival && (arrival.startsWith(day) || carry || porChegada || descPassada || futArr)) {
        const it = toItem(r, arrival, stops);
        if (futArr && !arrival.startsWith(day) && !carry && !porChegada && !descPassada) { it.fut = true; stats.futCand = (stats.futCand || 0) + 1; }
        if (porChegada) { it.porChegada = true; stats.porChegada = (stats.porChegada || 0) + 1; }
        if (descPassada) { it.descPassada = true; stats.descPassada = (stats.descPassada || 0) + 1; }
        if (carry) { it.carry = true; stats.carry = (stats.carry || 0) + 1; }
        it.carrier = sh.carrierName || r.carrierName || null;
        it.ev = evs; it.runtime = Number(sh.totalRuntime) > 0 ? Number(sh.totalRuntime) : null;
        it.plate = sh.plateNumber || r.plateNumber || null;
        it.plate2 = sh.plateNumberTwo || r.plateNumberTwo || null;
        it.driver = sh.driverName || r.driverName || null;
        it.axle = sh.axleNumber || r.axleNumber || null;
        it.line = sh.lineSimpleName || r.lineSimpleName || null;
        { const cs = stops.find((s) => String(s.code) === String(baseCode)); it.unloadStart = (cs && cs.unloadStart) || null; it.unloadEnd = (cs && cs.unloadEnd) || null; it.optUnloadEnd = (cs && cs.optUnloadEnd) || null; }
        it.audit = r.auditStatus === undefined ? null : r.auditStatus;
        // "Número de digitalizações" da tela de detalhe = soma do bipe de carregamento (tipo 1), não o campo da lista
        try {
          const rows = await api('/transportation/trackingDeatil/loading/scan/list', { shipmentNo: r.shipmentNo }, 'monitoringSearchView');
          const R = Array.isArray(rows) ? rows : [];
          const carga = R.filter((x) => String(x.loadingTypeName) === '1');
          const noBase = (x) => String(x.scanNetworkCode) === String(baseCode);
          const resumo = (l) => { if (!l.length) return null; const ini = l.map((x) => x.scanStartTime).filter(Boolean).sort()[0] || null, fim = l.map((x) => x.scanEndTime).filter(Boolean).sort().pop() || null; return { n: l.reduce((a, x) => a + (Number(x.scanWaybillNum) || 0), 0), sacas: l.reduce((a, x) => a + (Number(x.scanPackageNum) || 0), 0), ini, fim, min: l.reduce((a, x) => a + (Number(x.scanTotalTime) || 0), 0), batida: l.reduce((a, x) => a + (Number(x.scanWaybillSingleNum) || 0), 0), pend: l.reduce((a, x) => a + (Number(x.onlyLoadCount) || 0), 0), semCarga: l.reduce((a, x) => a + (Number(x.onlyUnloadCount) || 0), 0) }; };
          // carga: todas as linhas de carregamento (mantém o volume previsto); descarga: SÓ as linhas da base (bipe de descarga em paradas intermediárias não conta)
          it.scanC = resumo(carga); it.scanD = resumo(R.filter((x) => String(x.loadingTypeName) === '2' && noBase(x)));
          // perna final: carregamento feito na parada imediatamente anterior à base (é o que precisa ser descarregado aqui); "pend" = carregado e ainda sem bipe de descarga, calculado pelo próprio JMS
          const ib = stops.findIndex((s) => String(s.code) === String(baseCode)), ant = ib > 0 ? stops[ib - 1] : null;
          let perna = ant ? carga.filter((x) => String(x.scanNetworkCode) === String(ant.code)) : [];
          if (!perna.length) perna = carga.filter((x) => !noBase(x));
          it.legC = resumo(perna);
          if (carga.length) {
            it.qtdLista = it.qtd;
            it.qtd = carga.reduce((a, x) => a + (Number(x.scanWaybillNum) || 0), 0);
            it.sacas = carga.reduce((a, x) => a + (Number(x.scanPackageNum) || 0), 0); // sacas (lotes com ID BR…) bipadas no carregamento
            // carga BATIDA = pedidos bipados soltos, sem saca (scanWaybillSingleNum); o resto (qtd − batida) está dentro das sacas BR. Conferido nos bipes: FEC-CGE-0235-1 = 262 sem pacote + 2.021 em sacas BR = 2.283
            it.batida = carga.reduce((a, x) => a + (Number(x.scanWaybillSingleNum) || 0), 0);
            stats.viaBipe = (stats.viaBipe || 0) + 1;
          }
        } catch (e) { stats.falhasBipe = (stats.falhasBipe || 0) + 1; }
        await lerDescarga(it);
        items.push(it);
      }
    }
  }
  // a lista de bipes de descarga de uma viagem na base (uma vez só por viagem; PÁGINA ÚNICA)
  const cacheDesc = new Map();
  function listaDescarga(id, sec) {
    if (!cacheDesc.has(id)) cacheDesc.set(id, (async () => {
      const ler = async (s) => {
        const path = '/transportation/' + (s ? 'tmsBranchTrackingDetail' : 'trackingDeatil') + '/unloading/scan/page', rota = s ? 'brancTaskTrackSearchView' : 'monitoringSearchUnLoading';
        let tam = 50000, d = null;
        for (let k = 0; k < 3; k++) { d = await api(path, { current: 1, size: tam, shipmentNo: id, scanNetworkCode: String(baseCode) }, rota); if (!(Number(d && d.pages) > 1)) break; tam = Number(d.total) + 2000; }
        return (d && d.records) || [];
      };
      let regs = await ler(false);
      if (sec) { const b = await ler(true); if (b.length > regs.length) regs = b; }
      return regs;
    })());
    return cacheDesc.get(id);
  }
  // 1º bipe de cada pacote, em ordem
  const primeirosBipes = (regs) => { const m = new Map(); for (const x of regs) { const tm = x.scanTime, bc = x.billCode; if (!tm || !bc) continue; if (!m.has(bc) || tm < m.get(bc)) m.set(bc, tm); } return Array.from(m.values()).sort(); };
  // QUANDO O VEÍCULO DESCARREGOU DE VERDADE (v2.64): o dia em que a descarga passou da METADE da carga. Devolve o 1º bipe daquele dia.
  // Serve para a regra do dia: quem descarregou antes não é do dia alvo, mesmo que o check-in/deslacre tenha sido registrado depois (ou nem registrado).
  // Bipes avulsos (poucos, antes da hora) não chegam à metade e não mudam o dia.
  function descargaReal(tempos, carga) {
    const meta = carga > 0 ? Math.ceil(carga / 2) : 20; if (tempos.length < meta) return null;
    const dia = tempos[meta - 1].slice(0, 10);
    return tempos.find((x) => x.slice(0, 10) === dia);
  }
  async function descarregouEm(id, sec, carga) {
    try { return descargaReal(primeirosBipes(await listaDescarga(id, sec)), carga); }
    catch (e) { stats.falhasDescarga = (stats.falhasDescarga || 0) + 1; return null; }
  }

  // BIPES DE DESCARGA UM A UM (v2.63). O resumo do JMS (loading/scan/list) chega muito atrasado: medido em 26/11 11:58, mostrava 8.714 bipes
  // numa viagem que já tinha 27.283, e 171 em outra com 2.782. A situação do veículo sai da lista de bipes, lida em PÁGINA ÚNICA
  // (a paginação do JMS repete e pula linhas). Só vale bipe DEPOIS do check-in (e do deslacre, quando há): antes disso é bipe antecipado.
  async function lerDescarga(it) {
    const cs = (it.stops || []).find((s) => String(s.code) === String(baseCode));
    const chegada = it.aarr || (cs && cs.aarr) || null, deslacre = it.unlock || null;
    if (!chegada && !deslacre) return;
    try {
      const regs = await listaDescarga(it.id, it.sec);
      const todos = primeirosBipes(regs), carga = (it.legC && Number(it.legC.n)) || Number(it.qtd) || 0;
      let piso = [chegada, deslacre].filter(Boolean).sort().pop(); // o mais tarde dos dois
      let antes = piso ? todos.filter((x) => x < piso).length : 0;
      // se METADE da carga ou mais foi bipada antes do check-in/deslacre, não é bipe antecipado: foi o registro que atrasou
      const checkinAtrasado = carga > 0 && antes >= carga / 2;
      if (checkinAtrasado) { piso = null; antes = 0; }
      const tempos = piso ? todos.filter((x) => x >= piso) : todos;
      it.scanD = { n: tempos.length, ini: tempos[0] || null, fim: tempos[tempos.length - 1] || null, antes, checkinAtrasado, total: regs.length, sacas: it.scanD ? it.scanD.sacas : 0, semCarga: it.scanD ? it.scanD.semCarga : 0, pend: 0, min: 0, lista: true };
      stats.bipesDescarga = (stats.bipesDescarga || 0) + 1;
    } catch (e) { stats.falhasDescarga = (stats.falhasDescarga || 0) + 1; if (it.scanD) it.scanD.lista = false; else it.descargaNaoLida = true; }
  }
  await Promise.all(Array.from({ length: Math.min(10, queue.length) }, worker));

  // 3) Rotas secundárias (tarefas SRTR…, tela "Consulta de Viagens Secundárias"): recebimento = as que terminam na base.
  //    Consulta própria (POST /transportation/tmsBranchTrackingDetail/page, campos descobertos na tela do JMS).
  try {
    const prev = fmt(new Date(Date.UTC(y, m - 1, d - 1)));
    const secRecs = await allPages(async (cs) => {
      const res = await fetch('https://gw.jtjms-br.com/transportation/tmsBranchTrackingDetail/page', {
        method: 'POST',
        headers: { authToken: token, lang: 'PT', langType: 'PT', timezone: 'GMT-0300', routeName: 'brancTaskTrackSearch', 'Content-Type': 'application/json;charset=utf-8' },
        body: JSON.stringify({ current: cs, size: 100, startDepartureTime: `${prev} 00:00:00`, endDepartureTime: `${day} 23:59:59`, countryId: '1' }),
      });
      const j = await res.json();
      if (j.code !== 1) throw new Error(j.msg || ('código ' + j.code));
      return j.data || {};
    }, 10);
    stats.secListadas = secRecs.length; stats.sec = 0;
    for (const r of secRecs) {
      if (String(r.endCode) !== String(baseCode) || Number(r.shipmentState) === 5) continue;
      const pa = r.plannedArrivalTime || '', aa = r.actualArrivalTime || r.appArrivalTime || '';
      const pend = pa.slice(0, 10) < day && Number(r.shipmentState) !== 4 && !aa && !r.unlockTime;
      const futS = dFut(pa) && !aa && Number(r.shipmentState) !== 4 && !!(r.actualDepartureTime || r.appDepartureTime);
      let chS = String(aa || r.unlockTime || '');
      if (chS || Number(r.shipmentState) === 4) {
        // só consulta quem pode ser do dia (evita ler a lista de todas as secundárias)
        if (pa.startsWith(day) || chS.startsWith(day)) { const dr = await descarregouEm(r.shipmentNo, true, 0); if (dr && (!chS || dr.slice(0, 10) < chS.slice(0, 10))) chS = dr; }
      }
      if (!(pa.startsWith(day) || chS.startsWith(day) || pend || futS)) continue;
      if (!pa.startsWith(day) && chS && chS.slice(0, 10) < day) continue; // chegou/descarregou antes: não é do dia alvo
      if (pa.startsWith(day) && chS && chS.slice(0, 10) > day) { // chegou depois: conta no dia da chegada
        (stats.chegouDepoisDia = stats.chegouDepoisDia || []).push({ id: r.shipmentNo, name: r.shipmentName, origem: r.startName, plano: pa, chegada: chS, qtd: 0, sec: true });
        continue;
      }
      if (pa.startsWith(day) && chS && chS.slice(0, 10) < day) { // mesma regra das principais: chegou antes, conta no dia da chegada
        (stats.chegouAntes = stats.chegouAntes || []).push({ id: r.shipmentNo, name: r.shipmentName, origem: r.startName, plano: pa, chegada: chS, qtd: 0, sec: true });
        continue;
      }
      if (futS) stats.futCand = (stats.futCand || 0) + 1;
      const itemSec = {
        id: r.shipmentNo, name: r.shipmentName, origin: r.startName, vclass: r.vehicleTypegroup || null, group: r.vehicleTypegroup || null,
        jtype: null, jtrans: null, ovt: r.overtimeType != null ? r.overtimeType : null, startCode: r.startCode, endCode: r.endCode,
        qtd: 0, km: Number(r.mileage) > 0 ? Number(r.mileage) : null, plate0: r.plateNumber || null, plate: r.plateNumber || null,
        arrival: pa, state: r.shipmentState, unlock: r.unlockTime || null, lock: r.lockTime || null,
        pdep: r.plannedDepartureTime || null, adep: r.actualDepartureTime || r.appDepartureTime || null, aarr: aa || null, earr: r.estimateArrivalTime || null, lim: null, stops: [],
        carrier: r.carrierName || null, driver: r.driverName || null, line: r.lineSimpleName || r.lineName || null,
        sec: true, fut: futS, carry: pend && !aa, porChegada: !pa.startsWith(day) && !pend && chS.startsWith(day),
      };
      await lerDescarga(itemSec);
      items.push(itemSec);
      stats.sec++;
    }
  } catch (e) { stats.secErro = e.message; }

  return { items, stats };
}
if (typeof module !== 'undefined' && module.exports) module.exports = { jmsCollect };
