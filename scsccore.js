// Módulo "Atraso SC→SC": lógica pura (sem DOM). Lê o relatório "Taxa de expedição no prazo SC->SC (Novo)" do JMS,
// cruza cada remessa fora do prazo com as viagens de chegada e de saída e dá a causa + justificativa de cada uma.
// Regra oficial de "fora do prazo" = servidor do JMS. A CAUSA aqui é classificação analítica sobre os horários do próprio relatório e do transporte.
(function (root) {
  'use strict';
  const CAUSAS = {
    SEM_HORARIO: { cod: 'SEM_HORARIO', nome: 'Sem horário de chegada/descarga no relatório (dado ausente)', area: 'Dados / Transporte' },
    VEIC_ATRASADO: { cod: 'VEIC_ATRASADO', nome: 'Veículo de chegada atrasado: chegou depois do corte', area: 'Transporte (veículo de chegada)' },
    CHEG_APOS_CORTE: { cod: 'CHEG_APOS_CORTE', nome: 'Chegada planejada já depois do corte da janela', area: 'Planejamento de linhas' },
    DESCARGA_TARDE: { cod: 'DESCARGA_TARDE', nome: 'Veículo chegou antes do corte, mas a descarga/bipe foi depois', area: 'Descarga / pátio' },
    RETIDA_PERDEU_VIAGEM: { cod: 'RETIDA_PERDEU_VIAGEM', nome: 'Descarregada a tempo, mas só bipada na expedição depois do corte: perdeu viagens que saíram', area: 'Expedição / carregamento' },
    RETIDA_SEM_VIAGEM: { cod: 'RETIDA_SEM_VIAGEM', nome: 'Descarregada a tempo, sem viagem de saída disponível até o bipe (cancelada/inexistente)', area: 'Planejamento de saída' },
    SAIDA_ATRASADA: { cod: 'SAIDA_ATRASADA', nome: 'Bipada a tempo, mas o veículo de saída partiu depois do horário ideal', area: 'Saída do veículo' },
    OUTRA: { cod: 'OUTRA', nome: 'Sem causa identificável com os horários disponíveis', area: 'Revisar' },
  };
  const ts = s => { if (!s) return null; const v = Date.parse(String(s).replace(' ', 'T') + 'Z'); return isNaN(v) ? null : v; };
  const pad = n => (n < 10 ? '0' : '') + n;
  const hm = t => (t == null ? '' : pad(new Date(t).getUTCHours()) + ':' + pad(new Date(t).getUTCMinutes()));
  const dm = t => (t == null ? '' : pad(new Date(t).getUTCDate()) + '/' + pad(new Date(t).getUTCMonth() + 1));
  const dh = t => (t == null ? '' : dm(t) + ' ' + hm(t));
  const dur = min => { if (min == null || !isFinite(min)) return ''; const s = min < 0 ? '-' : ''; const m = Math.round(Math.abs(min)); return m < 60 ? s + m + 'min' : s + Math.floor(m / 60) + 'h' + pad(m % 60); };
  const turno = t => { if (t == null) return ''; const d = new Date(t), m = d.getUTCHours() * 60 + d.getUTCMinutes(); return m >= 360 && m < 841 ? 'T1' : m >= 841 && m < 1341 ? 'T2' : 'T3'; };
  const up = v => String(v == null ? '' : v).trim().toUpperCase();
  const min = (a, b) => (a != null && b != null ? (a - b) / 60000 : null);
  const avg = a => { a = a.filter(x => x != null && isFinite(x)); return a.length ? a.reduce((s, x) => s + x, 0) / a.length : null; };
  const top = (obj) => Object.entries(obj).sort((a, b) => b[1] - a[1]);

  // trips: { porId: Map(id -> registro bruto de viagem), saida: [registros brutos de viagens que saem da base], chegada: Map(id -> {deslacre, actualArrivalTime, unLoadingScanEndTime, plateNumber, shipmentName,...}) }
  function viagemDestino(t, r) {
    const cod = String(r.nextStationCode || '');
    return (cod && String(t.endCode) === cod) || up(t.endName || t.arriveNetworkName) === up(r.nextStation);
  }
  const ativa = t => Number(t.shipmentState) !== 5;

  function classificar(r, trips, opt) {
    opt = opt || {}; trips = trips || {};
    const tol = opt.tolMin != null ? opt.tolMin : 30;
    const plan = ts(r.plannedArrivalTime), sys = ts(r.systemArrivalTime), unl = ts(r.arrivalScanTime), ideal = ts(r.startTime),
      send = ts(r.sendTime), disp = ts(r.actualDispatchTime);
    const ar = (trips.chegada && trips.chegada.get(up(r.arriveShipmentNo))) || null;
    const real = ar && ts(ar.actualArrivalTime) != null ? ts(ar.actualArrivalTime) : ts(r.actualArrivalTime);
    const desl = ar ? ts(ar.deslacre) : null, fimD = ar ? ts(ar.unLoadingScanEndTime) : null;
    const so = (trips.porId && trips.porId.get(up(r.sendShipmentNo))) || null;
    const out = { ideal, plan, real, unl, send, disp, desl, fimD, sys };
    out.atrasoChegada = min(real, plan); out.esperaDescarga = min(unl, real); out.atrasoExpedicao = min(disp, ideal); out.atrasoBipe = min(send, ideal);
    out.retencaoH = unl != null && send != null ? (send - unl) / 3600000 : null;
    out.turnoChegada = turno(real); out.turnoDescarga = turno(unl); out.turnoCorte = turno(ideal); out.turnoBipe = turno(send); out.turnoSaida = turno(disp);
    out.viagemSaidaPlan = so ? ts(so.plannedDepartureTime) : null; out.viagemSaidaReal = so ? (ts(so.actualDepartureTime) != null ? ts(so.actualDepartureTime) : disp) : disp;
    out.viagemSaidaNome = so ? so.shipmentName : ''; out.viagemSaidaEstado = so ? so.shipmentState : '';
    out.perdidas = []; out.canceladas = [];

    if (ideal == null || (real == null && unl == null) || /sem hor/i.test(String(r.untimelycause || '')) || unl == null) {
      return Object.assign(out, { causa: CAUSAS.SEM_HORARIO, turnoResp: out.turnoSaida, just: 'O relatório não traz ' + (ideal == null ? 'o horário ideal de expedição' : 'o horário de descarga (bipe)') + '; não dá para medir a janela. Expedida ' + dh(send) + ' (veículo ' + (r.sendShipmentNo || '—') + ').' });
    }
    if (unl != null && unl > ideal) {
      if (real != null && real > ideal) {
        if (out.atrasoChegada != null && out.atrasoChegada > tol) {
          return Object.assign(out, { causa: CAUSAS.VEIC_ATRASADO, turnoResp: out.turnoChegada,
            just: `Veículo ${r.arriveShipmentNo || '—'}${ar && ar.shipmentName ? ' (' + ar.shipmentName + ')' : ''} previsto ${dh(plan)}, chegou ${dh(real)} (${dur(out.atrasoChegada)} de atraso) e o corte da janela era ${dh(ideal)}; descarregou ${dh(unl)}.` });
        }
        return Object.assign(out, { causa: CAUSAS.CHEG_APOS_CORTE, turnoResp: out.turnoChegada,
          just: `Veículo ${r.arriveShipmentNo || '—'} estava planejado para ${dh(plan)}, depois do corte ${dh(ideal)} da janela; chegou ${dh(real)} (${dur(out.atrasoChegada)} vs plano).` });
      }
      const dlx = desl != null && desl > ideal ? ` Deslacre só às ${dh(desl)}.` : '';
      return Object.assign(out, { causa: CAUSAS.DESCARGA_TARDE, turnoResp: out.turnoDescarga,
        just: `Veículo ${r.arriveShipmentNo || '—'} já estava no pátio às ${dh(real)} (antes do corte ${dh(ideal)}), mas a descarga/bipe só foi ${dh(unl)} (${dur(out.esperaDescarga)} depois da chegada).${dlx}` });
    }
    if (send != null && send > ideal) {
      const lista = (trips.saida || []).filter(t => viagemDestino(t, r)).map(t => ({ id: t.shipmentNo, nome: t.shipmentName, plan: ts(t.plannedDepartureTime), real: ts(t.actualDepartureTime), est: Number(t.shipmentState) }))
        .filter(t => t.plan != null && t.plan >= ideal - 3600000 && t.plan <= send + 3600000).sort((a, b) => a.plan - b.plan);
      out.perdidas = lista.filter(t => t.est !== 5 && t.id !== r.sendShipmentNo); out.canceladas = lista.filter(t => t.est === 5);
      const base = `Descarregada ${dh(unl)} (antes do corte ${dh(ideal)}), mas só bipada na expedição ${dh(send)} (${dur(out.atrasoBipe)} depois do corte${out.retencaoH != null ? ', retida ' + Math.round(out.retencaoH) + 'h no SC' : ''}); saiu no veículo ${r.sendShipmentNo || '—'} às ${dh(disp)}.`;
      if (out.perdidas.length) {
        return Object.assign(out, { causa: CAUSAS.RETIDA_PERDEU_VIAGEM, turnoResp: out.turnoCorte,
          just: base + ` Entre o corte e o bipe saíram ${out.perdidas.length} viagem(ns) ao destino ${r.nextStation || '—'} sem a remessa: ` + out.perdidas.slice(0, 4).map(t => `${t.nome || t.id} (plan ${hm(t.plan)}${t.real ? ', saiu ' + dh(t.real) : ''})`).join('; ') + (out.canceladas.length ? `; ${out.canceladas.length} cancelada(s).` : '.') });
      }
      return Object.assign(out, { causa: CAUSAS.RETIDA_SEM_VIAGEM, turnoResp: out.turnoCorte,
        just: base + ` Não há viagem ativa ao destino ${r.nextStation || '—'} entre o corte e o bipe` + (out.canceladas.length ? ` (${out.canceladas.length} cancelada(s): ` + out.canceladas.slice(0, 3).map(t => t.nome || t.id).join(', ') + ').' : '.') });
    }
    if (disp != null && disp > ideal) {
      return Object.assign(out, { causa: CAUSAS.SAIDA_ATRASADA, turnoResp: out.turnoSaida,
        just: `Bipada na expedição ${dh(send)} (antes do corte ${dh(ideal)}), mas o veículo ${r.sendShipmentNo || '—'}${so && so.shipmentName ? ' (' + so.shipmentName + ')' : ''} só partiu ${dh(disp)}${out.viagemSaidaPlan != null ? ' (planejado ' + dh(out.viagemSaidaPlan) + ')' : ''}: ${dur(out.atrasoExpedicao)} depois do ideal.` });
    }
    return Object.assign(out, { causa: CAUSAS.OUTRA, turnoResp: out.turnoSaida, just: 'Os horários não explicam o atraso (conferir no JMS).' });
  }

  function dominante(cont) { const t = top(cont); return t.length ? t[0][0] : ''; }
  function analisar(registros, trips, opt) {
    opt = opt || {};
    const fora = [], sr = [], ok = [];
    for (const r of registros || []) {
      const s = String(r.arrivalTimely || '');
      if (/^Fora/i.test(s)) fora.push(r); else if (/Sem rota/i.test(s)) sr.push(r); else ok.push(r);
    }
    const pk = r => Number(r.packageNumber) > 0 ? Number(r.packageNumber) : 1;
    const linhas = fora.map(r => ({ r, c: classificar(r, trips, opt) }));
    const porCausa = {}, pkCausa = {};
    linhas.forEach(({ r, c }) => { porCausa[c.causa.cod] = (porCausa[c.causa.cod] || 0) + 1; pkCausa[c.causa.cod] = (pkCausa[c.causa.cod] || 0) + pk(r); });
    // janelas perdidas: horário ideal x destino
    const jan = new Map();
    linhas.forEach(({ r, c }) => {
      const k = (r.startTime || 'sem horário') + '|' + (r.nextStation || '');
      if (!jan.has(k)) jan.set(k, { ideal: c.ideal, destino: r.nextStation || '', itens: [] }); jan.get(k).itens.push({ r, c });
    });
    const janelas = [...jan.values()].map(g => {
      const cs = {}; g.itens.forEach(x => { cs[x.c.causa.cod] = (cs[x.c.causa.cod] || 0) + 1; });
      const vs = {}; g.itens.forEach(x => { vs[x.r.sendShipmentNo || '—'] = (vs[x.r.sendShipmentNo || '—'] || 0) + 1; });
      const dom = dominante(cs), ex = (g.itens.find(x => x.c.causa.cod === dom) || g.itens[0]);
      const perd = new Set(); g.itens.forEach(x => x.c.perdidas.forEach(p => perd.add(p.nome || p.id)));
      return { ideal: g.ideal, destino: g.destino, n: g.itens.length, pk: g.itens.reduce((s, x) => s + pk(x.r), 0), atrasoMed: avg(g.itens.map(x => x.c.atrasoExpedicao)), causaDom: dom, causas: cs, viagens: vs, perdidas: [...perd], just: ex.c.just };
    }).sort((a, b) => b.n - a.n);
    // veículos de saída
    const vsm = new Map();
    linhas.forEach(({ r, c }) => { const k = r.sendShipmentNo || '—'; if (!vsm.has(k)) vsm.set(k, []); vsm.get(k).push({ r, c }); });
    const veicSaida = [...vsm.entries()].map(([id, it]) => {
      const cs = {}; it.forEach(x => { cs[x.c.causa.cod] = (cs[x.c.causa.cod] || 0) + 1; });
      const so = (trips && trips.porId && trips.porId.get(up(id))) || null, f = it[0];
      return { id, nome: so ? so.shipmentName : '', tipo: so && so.shipmentType != null ? (Number(so.shipmentType) === 4 ? 'Extra' : Number(so.shipmentType) === 2 ? 'Regular' : String(so.shipmentType)) : '',
        planSaida: so ? ts(so.plannedDepartureTime) : null, realSaida: f.c.disp, destino: f.r.nextStation, n: it.length, pk: it.reduce((s, x) => s + pk(x.r), 0),
        janelas: new Set(it.map(x => x.r.startTime || '')).size, atrasoMed: avg(it.map(x => x.c.atrasoExpedicao)), causaDom: dominante(cs), causas: cs, estado: so ? Number(so.shipmentState) : null };
    }).sort((a, b) => b.n - a.n);
    // veículos de chegada
    const vcm = new Map();
    linhas.forEach(({ r, c }) => { const k = r.arriveShipmentNo || '—'; if (!vcm.has(k)) vcm.set(k, []); vcm.get(k).push({ r, c }); });
    const veicChegada = [...vcm.entries()].map(([id, it]) => {
      const cs = {}; it.forEach(x => { cs[x.c.causa.cod] = (cs[x.c.causa.cod] || 0) + 1; });
      const f = it[0], ar = (trips && trips.chegada && trips.chegada.get(up(id))) || null;
      return { id, nome: ar ? ar.shipmentName : '', origem: f.r.lastName, plan: f.c.plan, real: f.c.real, atrasoCheg: f.c.atrasoChegada, desl: f.c.desl, fimD: f.c.fimD, unl: avg(it.map(x => x.c.unl)),
        n: it.length, pk: it.reduce((s, x) => s + pk(x.r), 0), causaDom: dominante(cs), causas: cs, ideal: f.c.ideal, esperaMed: avg(it.map(x => x.c.esperaDescarga)) };
    }).sort((a, b) => b.n - a.n);
    // turnos
    const turn = {};
    linhas.forEach(({ r, c }) => { const t = c.turnoResp || '—', k = t + '|' + c.causa.cod; turn[k] = (turn[k] || 0) + 1; });
    return { total: (registros || []).length, fora: fora.length, foraPk: fora.reduce((s, r) => s + pk(r), 0), semRota: sr.length, noPrazo: ok.length, linhas, porCausa, pkCausa, janelas, veicSaida, veicChegada, turn,
      taxa: (ok.length + fora.length) ? ok.length / (ok.length + fora.length) : null };
  }

  function leitura(A, ctx) {
    const L = [];
    if (!A.fora) { L.push('Nenhuma remessa fora do prazo no período lido.'); return L; }
    L.push(`${A.fora.toLocaleString('pt-BR')} remessas (${A.foraPk.toLocaleString('pt-BR')} pedidos) fora do prazo SC→SC de ${A.total.toLocaleString('pt-BR')} lidas; no prazo ${A.noPrazo.toLocaleString('pt-BR')}, sem rota cadastrada ${A.semRota.toLocaleString('pt-BR')}. Taxa (no prazo ÷ no prazo+fora) ${A.taxa == null ? '—' : (A.taxa * 100).toFixed(1) + '%'}.`);
    const t = top(A.porCausa);
    t.forEach(([c, n], i) => L.push(`${i === 0 ? 'Causa principal' : 'Depois'}: ${CAUSAS[c].nome} — ${n.toLocaleString('pt-BR')} remessas (${(n / A.fora * 100).toFixed(1)}%), responsável provável: ${CAUSAS[c].area}.`));
    if (A.janelas.length) { const j = A.janelas[0]; L.push(`Janela mais perdida: ${dh(j.ideal)} → ${j.destino || '—'} com ${j.n.toLocaleString('pt-BR')} remessas; expedidas no(s) veículo(s) ${Object.keys(j.viagens).join(', ')}.`); }
    if (A.veicSaida.length) { const v = A.veicSaida[0]; L.push(`Veículo de saída com mais remessas atrasadas: ${v.id}${v.nome ? ' (' + v.nome + ')' : ''}, ${v.n.toLocaleString('pt-BR')} remessas de ${v.janelas} janela(s) diferente(s), atraso médio ${dur(v.atrasoMed)}.`); }
    const retidas = A.linhas.filter(x => x.c.retencaoH != null && x.c.retencaoH > 24).length;
    if (retidas) L.push(`${retidas.toLocaleString('pt-BR')} remessas ficaram retidas mais de 24h no SC entre a descarga e o bipe de expedição.`);
    L.push('Atenção: "fora do prazo" é a regra do JMS. A causa e o responsável são uma classificação analítica sobre os horários do relatório (chegada, descarga, corte, bipe e saída) cruzados com o transporte; nome de colaborador não existe nesse relatório (só turno e área).');
    return L;
  }

  const FMT = { dh, hm, dur, turno };
  function sheets(A, ctx) {
    ctx = ctx || {}; const pc = (n, d) => (d ? n / d : null), S = [];
    S.push({ name: 'Leitura', title: 'Atraso SC→SC · leitura crítica', head: ['Leitura crítica'], widths: [160], rows: leitura(A, ctx).map(l => [l]) });
    const causaRows = Object.keys(CAUSAS).filter(c => A.porCausa[c]).sort((a, b) => A.porCausa[b] - A.porCausa[a]);
    S.push({ name: 'Resumo', title: 'Atraso SC→SC · resumo ' + (ctx.periodo || ''), head: ['Indicador', 'Valor'], widths: [60, 18], rows: [['Remessas lidas', A.total], ['No prazo', A.noPrazo], ['Fora do prazo', A.fora], ['Pedidos fora do prazo', A.foraPk], ['Sem rota cadastrada', A.semRota], ['Taxa no prazo (sem os sem-rota)', A.taxa == null ? '' : (A.taxa * 100).toFixed(1).replace('.', ',') + '%'], ['Viagens de saída envolvidas', A.veicSaida.length], ['Viagens de chegada envolvidas', A.veicChegada.length], ['Janelas perdidas (horário ideal × destino)', A.janelas.length]], pct: [] });
    S.push({ name: 'Causas', title: 'Atraso SC→SC · causas e áreas', head: ['Causa', 'Área provável', 'Remessas', 'Pedidos', '% das fora do prazo'], pct: [4], widths: [90, 34, 12, 12, 16], rows: causaRows.map(c => [CAUSAS[c].nome, CAUSAS[c].area, A.porCausa[c], A.pkCausa[c], pc(A.porCausa[c], A.fora)]) });
    S.push({ name: 'Janelas perdidas', title: 'Atraso SC→SC · cada janela perdida e sua justificativa', head: ['Horário ideal (corte)', 'Destino', 'Remessas', 'Pedidos', 'Atraso médio da saída', 'Causa dominante', 'Todas as causas na janela', 'Veículo(s) em que foi expedida', 'Viagens que saíram sem a remessa', 'Justificativa (exemplo da causa dominante)'], widths: [18, 14, 11, 11, 16, 60, 70, 34, 40, 120],
      rows: A.janelas.map(j => [dh(j.ideal), j.destino, j.n, j.pk, dur(j.atrasoMed), j.causaDom ? CAUSAS[j.causaDom].nome : '', top(j.causas).map(([c, n]) => CAUSAS[c].nome.split(':')[0] + ' (' + n + ')').join('; '), Object.keys(j.viagens).join(', '), j.perdidas.slice(0, 8).join(', '), j.just]) });
    S.push({ name: 'Veículos de saída', title: 'Atraso SC→SC · veículos que levaram remessas fora do prazo', head: ['ID viagem', 'Linha', 'Tipo', 'Destino', 'Saída planejada', 'Saída real', 'Atraso médio vs ideal', 'Remessas', 'Pedidos', 'Janelas perdidas distintas', 'Causa dominante', 'Área provável'], widths: [20, 26, 10, 14, 16, 16, 16, 11, 11, 14, 70, 30],
      rows: A.veicSaida.map(v => [v.id, v.nome, v.tipo, v.destino, dh(v.planSaida), dh(v.realSaida), dur(v.atrasoMed), v.n, v.pk, v.janelas, v.causaDom ? CAUSAS[v.causaDom].nome : '', v.causaDom ? CAUSAS[v.causaDom].area : '']) });
    S.push({ name: 'Veículos de chegada', title: 'Atraso SC→SC · veículos de chegada ligados às remessas fora do prazo', head: ['ID viagem', 'Linha', 'Última parada', 'Chegada planejada', 'Chegada real', 'Atraso chegada', 'Deslacre', 'Fim da descarga', 'Espera p/ descarga (média)', 'Corte da janela', 'Remessas', 'Pedidos', 'Causa dominante'], widths: [20, 26, 18, 16, 16, 14, 16, 16, 18, 16, 11, 11, 70],
      rows: A.veicChegada.map(v => [v.id, v.nome, v.origem, dh(v.plan), dh(v.real), dur(v.atrasoCheg), dh(v.desl), dh(v.fimD), dur(v.esperaMed), dh(v.ideal), v.n, v.pk, v.causaDom ? CAUSAS[v.causaDom].nome : '']) });
    const ts_ = ['T1', 'T2', 'T3', '—'], cs = causaRows;
    S.push({ name: 'Turnos', title: 'Atraso SC→SC · turno responsável por causa (turno do evento que explica o atraso)', head: ['Causa'].concat(ts_, ['Total']), widths: [90, 10, 10, 10, 10, 12],
      rows: cs.map(c => [CAUSAS[c].nome].concat(ts_.map(t => A.turn[t + '|' + c] || 0), [A.porCausa[c]])) });
    S.push({ name: 'Detalhe', title: 'Atraso SC→SC · remessa a remessa', head: ['Remessa', 'Pedidos', 'Origem do pedido', 'Destino', 'Janela perdida (corte)', 'Chegada planejada', 'Chegada real', 'Descarga (bipe)', 'Bipe de expedição', 'Saída do veículo', 'Atraso saída vs corte', 'Retida no SC (h)', 'Veículo de chegada', 'Veículo de saída', 'Causa', 'Área provável', 'Turno responsável', 'Turno descarga', 'Turno bipe expedição', 'Justificativa'],
      widths: [18, 8, 16, 12, 16, 16, 16, 16, 16, 16, 14, 12, 20, 20, 70, 28, 12, 12, 12, 140],
      rows: A.linhas.map(({ r, c }) => [String(r.billCode || ''), Number(r.packageNumber) || 1, r.orderSourceName, r.nextStation, dh(c.ideal), dh(c.plan), dh(c.real), dh(c.unl), dh(c.send), dh(c.disp), dur(c.atrasoExpedicao), c.retencaoH == null ? null : Math.round(c.retencaoH * 10) / 10, r.arriveShipmentNo, r.sendShipmentNo, c.causa.nome, c.causa.area, c.turnoResp, c.turnoDescarga, c.turnoBipe, c.just]) });
    return S;
  }

  const API = { CAUSAS, classificar, analisar, leitura, sheets, FMT, ts, turno };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.SCSC = API;
})(typeof self !== 'undefined' ? self : globalThis);
