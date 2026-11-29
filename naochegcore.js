'use strict';
/* EXPEDIDO, NÃO CHEGOU: o que a origem CARREGOU para o MG CGE e o CGE NÃO DESCARREGOU, em viagem que o JMS marca como concluída.
   SOMENTE LEITURA no JMS. O número é a lista "carregado sem descarga" de cada viagem, e não o resumo da viagem: medido em 29/11,
   a lista bateu pacote a pacote com (carga da origem − descarga no CGE) em 5 de 5 viagens, e o resumo estava atrasado em 2 delas.
   O JMS marca a viagem como concluída já na chegada; a descarga pode continuar por horas. Por isso cada viagem diz se a
   descarga ainda está se mexendo. Não são lidos nem guardados nomes de pessoas. */
(function (root) {
  const GW = 'https://gw.jtjms-br.com/transportation/';
  const CONCLUIDA = 4, CANCELADA = 5;
  const PARADA_H = 12;             // horas sem bipe de descarga para o número ser tratado como fechado
  const p2 = (n) => String(n).padStart(2, '0');
  const somaDia = (d, n) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  const msBR = (s) => { const m = /(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):?(\d{2})?/.exec(s || ''); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4] + 3, +m[5], +(m[6] || 0)) : null; };
  const agoraBR = (ms) => { const d = new Date((ms === undefined ? Date.now() : ms) - 3 * 3600e3); return d.toISOString().slice(0, 19).replace('T', ' '); };
  const diaDe = (s) => String(s || '').slice(0, 10);
  const chegadaDe = (r) => r.actualArrivalTime || r.appTrackArrivalTime || r.appArrivalTime || r.actualUnlockTime || r.unlockTime || '';

  /** uma lista inteira paginada */
  async function paginas(um, max) {
    const l = [];
    for (let p = 1; p <= (max || 150); p++) { const d = await um(p); const r = (d && d.records) || []; l.push(...r); if (!r.length || l.length >= (Number(d.total) || 0)) break; }
    return [...new Map(l.map((x) => [x.shipmentNo, x])).values()];
  }
  /** viagens para o CGE (principais, secundárias e rotas em que o CGE é parada do meio) criadas ou saídas no intervalo */
  async function listar(api, base, de, ate) {
    const principais = await paginas((p) => api('tmsShipment/page', 'monitoringSearch', { q: { current: p, size: 100, searchType: 'manage', startDateTime: de + ' 00:00:00', endDateTime: ate + ' 23:59:59' } }), 400);
    // a lista de secundárias não aceita mais de 31 dias por consulta: o intervalo vai em partes de 30
    const vistas = new Map();
    for (let ini = de; ini <= ate; ini = somaDia(ini, 30)) {
      const fim = somaDia(ini, 29) < ate ? somaDia(ini, 29) : ate;
      for (const r of await paginas((p) => api('tmsBranchTrackingDetail/page', 'brancTaskTrackSearch', { corpo: { current: p, size: 100, startDepartureTime: ini + ' 00:00:00', endDepartureTime: fim + ' 23:59:59', countryId: '1' } }), 200)) vistas.set(r.shipmentNo, r);
    }
    const secs = [...vistas.values()];
    const l = [], sigla = /\bCGE\b/i;
    for (const r of principais) {
      if (Number(r.shipmentState) === CANCELADA) continue;
      if (String(r.endCode) === base) l.push({ id: r.shipmentNo, tipo: 'principal', r });
      else if (String(r.startCode) !== base && sigla.test(r.shipmentName || '')) l.push({ id: r.shipmentNo, tipo: 'passagem', r });
    }
    for (const r of secs) if (Number(r.shipmentState) !== CANCELADA && String(r.endCode) === base) l.push({ id: r.shipmentNo, tipo: 'secundaria', r });
    return l;
  }
  /** o dia em que a viagem conta: a chegada ao CGE (check-in; sem ele, o deslacre) de viagem concluída. Passagem usa a parada. */
  function candidata(v, base) {
    if (v.tipo === 'passagem') return null;
    if (Number(v.r.shipmentState) !== CONCLUIDA) return null;
    const ch = chegadaDe(v.r); return ch ? diaDe(ch) : null;
  }

  /** lê uma viagem concluída: por origem, quanto foi carregado e a lista do que o CGE não descarregou */
  async function lerViagem(api, base, v) {
    const sec = v.tipo === 'secundaria', r = v.r, prefixo = sec ? 'tmsBranchTrackingDetail/' : 'trackingDeatil/';
    let paradaCge = null;
    if (v.tipo === 'passagem') {
      const det = await api('tmsShipment/traceDetail', 'monitoringSearch', { q: { shipmentNo: v.id } });
      const ps = ((det.shipmentDetail || {}).tmsShipmentStopVOList || []).slice().sort((a, b) => (a.sortNum || 0) - (b.sortNum || 0));
      const i = ps.findIndex((p) => String(p.networkCode) === base);
      // no meio da rota, "concluída para o CGE" = o veículo já saiu daqui
      if (i < 1 || !ps[i].actualDepartureTime) return null;
      paradaCge = Object.assign({ antes: new Set(ps.slice(0, i).map((p) => String(p.networkCode))) }, ps[i]);
    }
    const resumo = await api(prefixo + 'loading/scan/list', 'monitoringSearchView', { q: { shipmentNo: v.id } });
    const linhas = Array.isArray(resumo) ? resumo : [];
    const doCge = linhas.filter((x) => String(x.scanNetworkCode) === base && String(x.loadingTypeName) === '2');
    const origens = linhas.filter((x) => String(x.loadingTypeName) === '1' && String(x.scanNetworkCode) !== base && (!paradaCge || paradaCge.antes.has(String(x.scanNetworkCode))));
    const falta = new Map(), porOrigem = []; let carregados = 0, exato = true;
    // com descarga numa parada do meio, parte da carga das origens nunca era para o CGE: sai da base do percentual
    const noMeio = paradaCge ? 0 : linhas.filter((x) => String(x.loadingTypeName) === '2' && String(x.scanNetworkCode) !== base).reduce((s, x) => s + (Number(x.scanWaybillNum) || 0), 0);
    for (const o of origens) {
      const cod = String(o.scanNetworkCode);
      const d = await api(prefixo + 'loading/scan/page', sec ? 'brancTaskTrackSearchLoading' : 'monitoringSearchLoading', { q: { current: 1, size: 60000, shipmentNo: v.id, scanNetworkCode: cod, from: 1 } });
      let l = (d && d.records) || [];
      if (l.length < (Number(d && d.total) || 0)) exato = false;
      if (paradaCge) l = l.filter((x) => /^MG\s*CGE\b/i.test(String(x.nextStation || '').trim()));   // só o que era para descer aqui
      let n = 0;
      for (const x of l) { const b = String(x.billCode || '').trim(); if (b && !falta.has(b)) { falta.set(b, [b, x.destsite || '', x.packageCode || '', cod]); n++; } }
      // em rota de passagem a carga da parada inclui o que segue viagem: não serve de base para percentual
      if (!paradaCge) carregados += Number(o.scanWaybillNum) || 0;
      porOrigem.push({ codigo: cod, nome: o.scanNetworkName || cod, carregados: paradaCge || noMeio ? null : Number(o.scanWaybillNum) || 0, falta: n });
    }
    if (noMeio) carregados = Math.max(0, carregados - noMeio);
    const chegada = paradaCge ? paradaCge.actualArrivalTime || paradaCge.unlockTime || paradaCge.actualDepartureTime : chegadaDe(r);
    const ultimo = doCge.map((x) => x.scanEndTime || '').sort().pop() || '';
    const principal = porOrigem.slice().sort((a, b) => b.falta - a.falta || (b.carregados || 0) - (a.carregados || 0))[0];
    return { id: v.id, tipo: v.tipo, nome: r.shipmentName || r.lineName || '', placa: r.plateNumber || '', chegada, dia: diaDe(chegada), deslacre: (paradaCge ? paradaCge.unlockTime : r.actualUnlockTime || r.unlockTime) || '',
      origem: principal ? principal.nome : r.startName || '', origens: porOrigem, carregados, bipesCge: doCge.reduce((s, x) => s + (Number(x.scanWaybillNum) || 0), 0), ultimaDescarga: ultimo,
      falta: falta.size, pacotes: [...falta.values()], exato, lidoEm: agoraBR() };
  }

  /** fechada = nenhum bipe de descarga há PARADA_H horas (contadas até a leitura); senão o número ainda pode cair */
  function situacao(t) {
    const ref = msBR(t.ultimaDescarga) || msBR(t.chegada), lido = msBR(t.lidoEm);
    const horas = ref === null || lido === null ? 0 : (lido - ref) / 3600e3;
    const semDescarga = !t.bipesCge;
    const pouco = t.carregados > 0 && t.carregados - t.falta < t.carregados * 0.5;
    if (!t.falta) return { chave: 'ok', texto: 'tudo descarregado', final: true };
    if (horas < PARADA_H) return { chave: 'movimento', texto: semDescarga ? 'sem bipe de descarga ainda' : 'descarga ainda se movendo', final: false };
    if (pouco) return { chave: 'conferir', texto: 'menos da metade bipada: confira antes de cobrar', final: true };
    return { chave: 'fechado', texto: 'fechado', final: true };
  }

  /** precisa reler? número que ainda pode cair é relido; fechado fica como está */
  function precisaReler(t, agora) {
    if (!t) return true;
    if (!t.falta) return false;
    const s = situacao(t), idade = (msBR(agora || agoraBR()) - msBR(t.lidoEm)) / 60000;
    const velha = (msBR(agora || agoraBR()) - msBR(t.chegada)) / 3600e3 > 24 * 4;
    return !s.final && !velha && idade >= 20;
  }

  /** soma de um conjunto de viagens */
  function somar(viagens) {
    const r = { viagens: viagens.length, comFalta: 0, falta: 0, emMovimento: 0, conferir: 0, carregados: 0, faltaComBase: 0, origens: new Map() };
    for (const t of viagens) {
      const s = situacao(t);
      if (t.falta) r.comFalta++;
      r.falta += t.falta;
      if (s.chave === 'movimento') r.emMovimento += t.falta;
      if (s.chave === 'conferir') r.conferir += t.falta;
      if (t.carregados) { r.carregados += t.carregados; r.faltaComBase += t.falta; }
      for (const o of t.origens) {
        let g = r.origens.get(o.nome);
        if (!g) r.origens.set(o.nome, (g = { nome: o.nome, viagens: 0, comFalta: 0, falta: 0, carregados: 0, faltaComBase: 0 }));
        g.viagens++; if (o.falta) g.comFalta++;
        g.falta += o.falta;
        if (o.carregados) { g.carregados += o.carregados; g.faltaComBase += o.falta; }
      }
    }
    r.pct = r.carregados ? (r.faltaComBase / r.carregados) * 100 : null;
    return r;
  }

  const API = { CONCLUIDA, PARADA_H, GW, somaDia, agoraBR, msBR, p2, listar, candidata, lerViagem, situacao, precisaReler, somar, chegadaDe };
  if (typeof module === 'object' && module.exports) module.exports = API;
  root.NAOCHEG = API;
})(typeof window !== 'undefined' ? window : globalThis);
