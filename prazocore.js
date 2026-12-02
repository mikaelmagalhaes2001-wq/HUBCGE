// Lógica pura (sem DOM): classificação da causa, agregações e gerador de .xlsx.
// Funciona no navegador (content script) e no Node (testes).
(function (root) {
  'use strict';

  const COLS = [
    ['scanTime', 'Data'], ['waybillNo', 'Número de pedido JMS'], ['packageNumber', 'Pedidos'],
    ['orderSourceName', 'Origem do Pedido'], ['lastCenterName', 'Última parada'],
    ['lastCenterCode', 'Código da Parada Anterior'], ['lastFinanceCode', 'Código da Regional da Parada Anterior'],
    ['lastFinanceName', 'Regional da Parada Anterior'], ['destiontionFinanceName', 'Regional do SC Destino'],
    ['destiontionCenterName', 'SC Destino'], ['arrivalShipmentName', 'Rota Veículo de Chegada'],
    ['arrivalShipmentNo', 'ID Viagem Veículo de Chegada'], ['plannedArrivalTime', 'Horário planejado de chegada'],
    ['actualArrivalTime', 'Horário real de chegada'], ['arrivalScanTime', 'Horário descarregamento veículo de chegada'],
    ['systemArrivalTime', 'Horário chegada veículo/pedido - cálculo sistema'], ['dispatchTime', 'Horário de expedição'],
    ['sendPackageCode', 'ID Lote Expedido'], ['actualBulkShift', 'Horário de viagem real linha secundária'],
    ['sendNextStation', 'Próxima parada'], ['bulkTime', 'Horário ideal de expedição linha secundária'],
    ['isTimely', 'Expedido no prazo?']
  ];

  const CAUSAS = {
    SEM_ROTA: 'Sem rota secundária cadastrada',
    SEM_CHEGADA: 'Sem viagem de chegada registrada (entrada direta / sem bipe)',
    SEM_IDEAL: 'Sem horário ideal de expedição',
    VEIC_ATRASADO: 'Veículo de chegada atrasado: chegou após o corte da linha',
    CHEG_APOS_CORTE: 'Chegada planejada já após o corte da linha',
    DESCARGA_APOS_CORTE: 'Descarga concluída após o corte da linha',
    PARADO_24H: 'Parado no SC mais de 24h (retido / estoque antigo)',
    DESLACRE_APOS_CORTE: 'Deslacre da viagem após o corte da linha',
    OK: 'Expedido no prazo',
    RETENCAO: 'Retenção no SC: chegou antes do corte, mas expedido depois'
  };

  const ts = function (s) {
    if (!s) return null;
    const v = Date.parse(String(s).replace(' ', 'T') + 'Z');
    return isNaN(v) ? null : v;
  };
  const mins = function (a, b) { return a != null && b != null ? (a - b) / 60000 : null; };

  // Regra de causa (heurística derivada dos campos da própria tela; a regra oficial
  // de "fora do prazo" é calculada no servidor: expedição depois do horário ideal).
  function classify(r, opt) {
    opt = opt || {};
    const tol = opt.toleranciaChegadaMin != null ? opt.toleranciaChegadaMin : 30;
    const T = r._t || {};                                   // dados da viagem de chegada no transporte (check-in, deslacre, fim da descarga)
    const ideal = ts(r.bulkTime), disp = ts(r.dispatchTime), plan = ts(r.plannedArrivalTime),
      act = ts(r.actualArrivalTime), unl = ts(r.arrivalScanTime), sys = ts(r.systemArrivalTime),
      shift = ts(r.actualBulkShift);
    const chk = ts(T.checkin) != null ? ts(T.checkin) : act, desl = ts(T.deslacre), fimD = ts(T.fimDescarga);
    const st = /Sem rota/i.test(r.isTimely || '') ? 'semrota' : (/^Fora/i.test(r.isTimely || '') ? 'fora' : 'ok');
    const out = {
      st: st,
      atrasoMin: mins(disp, ideal),
      chegadaAtrasoMin: mins(chk, plan),
      descargaMin: mins(unl, act),
      noScHoras: sys != null && disp != null ? (disp - sys) / 3600000 : null,
      checkinDeslacreMin: mins(desl, chk),
      deslacreExpedMin: mins(disp, desl),
      checkinCorteMin: mins(chk, ideal),                    // >0: o veículo chegou depois do corte
      deslacreCorteMin: mins(desl, ideal),
      viagemPerdida: shift != null && ideal != null ? shift > ideal : null,
      saidaAtrasoMin: mins(ts(T.realSaida), ts(T.planSaida)),               // >0: veículo saiu da origem depois do planejado
      carregMin: mins(ts(T.realSaida), ts(T.lacreOrigem)),                  // lacre na origem -> saída (pátio da origem)
      transitoMin: (ts(T.realSaida) != null && chk != null && ts(T.planSaida) != null && plan != null)
        ? ((chk - ts(T.realSaida)) - (plan - ts(T.planSaida))) / 60000 : null, // tempo em trânsito além do planejado
      chkTs: chk, causa: ''
    };
    if (st === 'ok') { out.causa = CAUSAS.OK; return out; }
    if (st === 'semrota') { out.causa = CAUSAS.SEM_ROTA; return out; }
    if (chk == null && sys == null && !r.arrivalShipmentNo) { out.causa = CAUSAS.SEM_CHEGADA; return out; }
    if (ideal == null) { out.causa = CAUSAS.SEM_IDEAL; return out; }
    if ((sys != null && sys > ideal) || (chk != null && chk > ideal)) {
      out.causa = (plan != null && plan <= ideal && chk != null && chk - plan > tol * 60000)
        ? CAUSAS.VEIC_ATRASADO : CAUSAS.CHEG_APOS_CORTE;
      out.faseVeiculo = out.saidaAtrasoMin == null ? 'Sem dado de saída'
        : (out.saidaAtrasoMin > tol && (out.transitoMin == null || out.transitoMin <= tol) ? 'Saiu atrasado da origem'
        : (out.transitoMin != null && out.transitoMin > tol && out.saidaAtrasoMin <= tol ? 'Atraso no trânsito'
        : (out.saidaAtrasoMin > tol ? 'Saída atrasada + trânsito' : 'Veículo no horário')));
      return out;
    }
    if (desl != null && desl > ideal) { out.causa = CAUSAS.DESLACRE_APOS_CORTE; return out; }
    if ((fimD != null && fimD > ideal) || (unl != null && unl > ideal)) { out.causa = CAUSAS.DESCARGA_APOS_CORTE; return out; }
    if (out.noScHoras != null && out.noScHoras > 24) { out.causa = CAUSAS.PARADO_24H; return out; }
    out.causa = CAUSAS.RETENCAO;
    return out;
  }

  const FAIXAS = [
    ['Até 1h', 60], ['1h a 3h', 180], ['3h a 6h', 360], ['6h a 12h', 720], ['12h a 24h', 1440], ['Mais de 24h', Infinity]
  ];
  function faixa(min) {
    if (min == null) return 'Sem cálculo';
    if (min <= 0) return 'Até 1h';
    for (let i = 0; i < FAIXAS.length; i++) if (min <= FAIXAS[i][1]) return FAIXAS[i][0];
    return 'Mais de 24h';
  }

  function groupBy(items, keyFn) {
    const m = new Map();
    items.forEach(function (it) {
      const k = keyFn(it) || '(vazio)';
      let g = m.get(k); if (!g) { g = { key: k, n: 0, sum: 0, cnt: 0, max: 0 }; m.set(k, g); }
      g.n++;
      if (it.c.atrasoMin != null) { g.sum += it.c.atrasoMin; g.cnt++; if (it.c.atrasoMin > g.max) g.max = it.c.atrasoMin; }
    });
    return Array.from(m.values()).sort(function (a, b) { return b.n - a.n; });
  }
  function groupRows(groups, total, keyLabel) {
    const head = [keyLabel, 'Pedidos atrasados', '% dos atrasados', 'Atraso médio (h)', 'Atraso máx. (h)'];
    const rows = groups.map(function (g) {
      return [g.key, g.n, total ? g.n / total : 0, g.cnt ? +(g.sum / g.cnt / 60).toFixed(2) : null, +(g.max / 60).toFixed(2)];
    });
    return { head: head, rows: rows };
  }

  // Cruzamento: agrupa TODAS as linhas (no prazo + fora + sem rota) e mostra a taxa de atraso de cada grupo.
  function cruzar(all, keyFn, ord) {
    const m = new Map();
    all.forEach(function (x) {
      const k = keyFn(x) || '(vazio)'; let g = m.get(k);
      if (!g) { g = { key: k, n: 0, ok: 0, fora: 0, sr: 0, sum: 0, cnt: 0, max: 0 }; m.set(k, g); }
      g.n++; if (x.c.st === 'ok') g.ok++; else if (x.c.st === 'fora') g.fora++; else g.sr++;
      if (x.c.st !== 'ok' && x.c.atrasoMin != null) { g.sum += x.c.atrasoMin; g.cnt++; if (x.c.atrasoMin > g.max) g.max = x.c.atrasoMin; }
    });
    const a = Array.from(m.values());
    a.sort(ord === 'chave' ? function (p, q) { return String(p.key).localeCompare(String(q.key)); } : function (p, q) { return (q.fora + q.sr) - (p.fora + p.sr); });
    return a;
  }
  function cruzRows(groups, label) {
    return { head: [label, 'Total de pedidos', 'No prazo', 'Fora do prazo', 'Sem rota', '% fora do prazo', 'Atraso médio (h)', 'Atraso máx. (h)'],
      rows: groups.map(function (g) { return [g.key, g.n, g.ok, g.fora, g.sr, g.n ? (g.fora + g.sr) / g.n : 0, g.cnt ? +(g.sum / g.cnt / 60).toFixed(2) : null, +(g.max / 60).toFixed(2)]; }) };
  }
  const hhmm = function (s) { const m = /(\d{2}):(\d{2})/.exec(String(s || '')); return m ? m[1] + ':' + m[2] : ''; };
  const horaDe = function (v) { return v == null ? '' : String(new Date(v).getUTCHours()).padStart(2, '0') + ':00'; };

  // days: [{day, resumo:{totalNum,inTimelyNum,inTimelyRate,noTimelyNum,noShiftCount}, atrasos:[records]}]  (atrasos = todas as linhas lidas)
  function analyze(days, opt) {
    const every = [];
    days.forEach(function (d) {
      (d.atrasos || []).forEach(function (r) { every.push({ day: d.day, r: r, c: classify(r, opt) }); });
    });
    const all = every.filter(function (x) { return x.c.st !== 'ok'; });          // só os atrasados (fora + sem rota)
    const total = all.length;
    const temOk = every.length > all.length;
    const causasPorDia = {};
    all.forEach(function (x) {
      causasPorDia[x.c.causa] = causasPorDia[x.c.causa] || {};
      causasPorDia[x.c.causa][x.day] = (causasPorDia[x.c.causa][x.day] || 0) + 1;
    });
    const A = {
      all: all, every: every, temOk: temOk, total: total, causasPorDia: causasPorDia,
      porCausa: groupBy(all, function (x) { return x.c.causa; }),
      porRotaChegada: groupBy(all, function (x) { return x.r.arrivalShipmentName; }),
      porViagemChegada: groupBy(all, function (x) { return x.r.arrivalShipmentNo; }),
      porOrigemAnterior: groupBy(all, function (x) { return x.r.lastCenterName; }),
      porProximaParada: groupBy(all, function (x) { return x.r.sendNextStation; }),
      porCorte: groupBy(all, function (x) { return hhmm(x.r.bulkTime); }),
      porOrigemPedido: groupBy(all, function (x) { return x.r.orderSourceName; }),
      porFaixa: groupBy(all, function (x) { return faixa(x.c.atrasoMin); })
    };
    A.xJanela = cruzar(every, function (x) { return hhmm(x.r.bulkTime) || 'Sem horário de corte'; }, 'chave');
    A.xChegada = cruzar(every, function (x) { return horaDe(x.c.chkTs) || 'Sem chegada registrada'; }, 'chave');
    A.xRota = cruzar(every, function (x) { return x.r.arrivalShipmentName; });
    A.xOrigem = cruzar(every, function (x) { return x.r.lastCenterName; });
    A.xProxima = cruzar(every, function (x) { return x.r.sendNextStation; });
    A.xOrigemPedido = cruzar(every, function (x) { return x.r.orderSourceName; });
    A.xViagem = cruzar(every, function (x) { return x.r.arrivalShipmentNo; });
    A.xFase = cruzar(every, function (x) { return x.c.faseVeiculo || (x.c.st === 'ok' ? 'No prazo' : 'Sem dado de saída'); });
    // viagens com veículo atrasado e quantos pacotes atrasados cada uma trouxe (visão "o que aconteceu no dia")
    const mv = new Map();
    A.all.forEach(function (x) {
      const id = x.r.arrivalShipmentNo; if (!id) return;
      let g = mv.get(id); if (!g) { g = { id: id, linha: (x.r._t || {}).linha || x.r.arrivalShipmentName || '', placa: (x.r._t || {}).placa || '', origem: x.r.lastCenterName || '', n: 0, saida: x.c.saidaAtrasoMin, cheg: x.c.chegadaAtrasoMin, trans: x.c.transitoMin, fase: x.c.faseVeiculo || '', causas: {} }; mv.set(id, g); }
      g.n++; g.causas[x.c.causa] = (g.causas[x.c.causa] || 0) + 1;
    });
    A.viagensAtrasadas = Array.from(mv.values()).filter(function (g) { return g.cheg != null && g.cheg > 30; }).sort(function (a, b) { return b.n - a.n; });
    return A;
  }

  const pc1 = function (v) { return (v * 100).toFixed(1) + '%'; };
  const nf = function (v) { return Number(v).toLocaleString('pt-BR'); };
  const hr = function (min) { return min == null ? '—' : (min / 60).toFixed(1) + ' h'; };
  const media = function (arr) { const v = arr.filter(function (x) { return x != null && isFinite(x); }); return v.length ? v.reduce(function (s, x) { return s + x; }, 0) / v.length : null; };

  function leitura(days, A) {
    const L = [];
    const tot = days.reduce(function (s, d) { return s + ((d.resumo && d.resumo.totalNum) || 0); }, 0);
    const fora = days.reduce(function (s, d) { return s + ((d.resumo && d.resumo.noTimelyNum) || 0); }, 0);
    const ok = days.reduce(function (s, d) { return s + ((d.resumo && d.resumo.inTimelyNum) || 0); }, 0);
    const sr = days.reduce(function (s, d) { return s + ((d.resumo && d.resumo.noShiftCount) || 0); }, 0);
    L.push('RESULTADO: ' + days.length + ' dia(s) operacionais (dia D = D 14:00 até D+1 13:59:59).');
    if (tot) L.push('Volume processado ' + nf(tot) + ' | no prazo ' + nf(ok) + ' (' + pc1(ok / Math.max(1, tot - sr)) + ' da base sem os pedidos sem rota) | fora do prazo ' + nf(fora) + ' | sem rota secundária ' + nf(sr) + '.');
    L.push('Linhas lidas e cruzadas: ' + nf(A.every.length) + ' (' + nf(A.total) + ' atrasadas' + (A.temOk ? ', ' + nf(A.every.length - A.total) + ' no prazo para comparação' : '; leia também os no prazo para ver a taxa por janela') + ').');
    const late = A.all.filter(function (x) { return x.c.st === 'fora'; });
    const pick = function (arr, label) {
      if (arr[0] && A.total) L.push(label + ': ' + arr[0].key + ' (' + nf(arr[0].n) + ' pedidos, ' + pc1(arr[0].n / A.total) + ' dos atrasados).');
    };
    L.push('— MOTIVO —');
    A.porCausa.slice(0, 5).forEach(function (g, i) { L.push((i + 1) + '. ' + g.key + ': ' + nf(g.n) + ' pedidos (' + pc1(g.n / Math.max(1, A.total)) + ').'); });
    L.push('— JANELA DE CORTE —');
    const jan = A.xJanela.filter(function (g) { return g.n >= 50 && /^\d/.test(g.key); }).slice().sort(function (a, b) { return (b.fora + b.sr) / b.n - (a.fora + a.sr) / a.n; });
    if (A.temOk && jan[0]) L.push('Pior janela (taxa de atraso): corte ' + jan[0].key + ' com ' + pc1((jan[0].fora + jan[0].sr) / jan[0].n) + ' fora do prazo (' + nf(jan[0].fora + jan[0].sr) + ' de ' + nf(jan[0].n) + ').');
    if (A.temOk && jan.length > 1) L.push('Melhor janela: corte ' + jan[jan.length - 1].key + ' com ' + pc1((jan[jan.length - 1].fora + jan[jan.length - 1].sr) / jan[jan.length - 1].n) + ' fora do prazo.');
    pick(A.porCorte, 'Janela com mais atrasados (volume)');
    L.push('— VEÍCULO (previsão de recebimento x pacotes) —');
    const vt = A.viagensAtrasadas || [];
    if (vt.length) {
      const pv = vt.reduce(function (t, g) { return t + g.n; }, 0);
      L.push(nf(vt.length) + ' viagem(ns) chegaram com mais de 30 min de atraso e trouxeram ' + nf(pv) + ' pedidos atrasados (' + pc1(pv / Math.max(1, A.total)) + ' dos atrasados).');
      L.push('Pior viagem: ' + vt[0].id + ' ' + vt[0].linha + (vt[0].placa ? ' (' + vt[0].placa + ')' : '') + ' com ' + nf(vt[0].n) + ' pedidos atrasados, chegada ' + hr(vt[0].cheg) + ' depois do planejado.');
      const fs = {}; vt.forEach(function (g) { if (g.fase) fs[g.fase] = (fs[g.fase] || 0) + 1; });
      Object.keys(fs).sort(function (a, b) { return fs[b] - fs[a]; }).forEach(function (k) { L.push('Fase do atraso do veículo: ' + k + ' em ' + nf(fs[k]) + ' viagem(ns).'); });
      const sm = media(vt.map(function (g) { return g.saida; })), tm = media(vt.map(function (g) { return g.trans; }));
      if (sm != null) L.push('Atraso médio de saída na origem: ' + hr(sm) + (tm != null ? ' | tempo extra em trânsito: ' + hr(tm) : '') + '.');
    } else L.push('Sem viagem atrasada identificada (verifique se o cruzamento com o transporte está ligado).');
    L.push('— ATRASO —');
    const am = media(late.map(function (x) { return x.c.atrasoMin; }));
    if (am != null) L.push('Atraso médio sobre o corte (fora do prazo): ' + hr(am) + '.');
    const g24 = late.filter(function (x) { return x.c.atrasoMin != null && x.c.atrasoMin > 1440; }).length;
    if (g24) L.push('Pedidos com mais de 24h de atraso: ' + nf(g24) + ' (' + pc1(g24 / Math.max(1, late.length)) + ' dos fora do prazo).');
    const perd = late.filter(function (x) { return x.c.viagemPerdida === true; }).length;
    if (perd) L.push('Perderam a viagem da linha (viagem real depois do corte): ' + nf(perd) + '.');
    L.push('— CHECK NO TRANSPORTE E CHEGADA DO VEÍCULO —');
    const comViagem = late.filter(function (x) { return x.c.chkTs != null; });
    if (comViagem.length) {
      const apos = comViagem.filter(function (x) { return x.c.checkinCorteMin > 0; }).length;
      L.push('Dos atrasados com viagem de chegada identificada (' + nf(comViagem.length) + '), ' + nf(apos) + ' (' + pc1(apos / comViagem.length) + ') vieram em veículo que fez check-in DEPOIS do corte; ' + nf(comViagem.length - apos) + ' chegaram antes do corte e mesmo assim atrasaram (retenção no SC).');
    }
    const dm = media(late.map(function (x) { return x.c.checkinDeslacreMin; })), dok = A.temOk ? media(A.every.filter(function (x) { return x.c.st === 'ok'; }).map(function (x) { return x.c.checkinDeslacreMin; })) : null;
    if (dm != null) L.push('Check-in → deslacre: ' + hr(dm) + ' nos atrasados' + (dok != null ? ' contra ' + hr(dok) + ' nos no prazo' : '') + '.');
    const em = media(late.map(function (x) { return x.c.deslacreExpedMin; })), eok = A.temOk ? media(A.every.filter(function (x) { return x.c.st === 'ok'; }).map(function (x) { return x.c.deslacreExpedMin; })) : null;
    if (em != null) L.push('Deslacre → expedição: ' + hr(em) + ' nos atrasados' + (eok != null ? ' contra ' + hr(eok) + ' nos no prazo' : '') + '.');
    const ch = A.xChegada.filter(function (g) { return g.n >= 50 && /^\d/.test(g.key); }).slice().sort(function (a, b) { return (b.fora + b.sr) / b.n - (a.fora + a.sr) / a.n; });
    if (A.temOk && ch[0]) L.push('Veículos que chegam por volta de ' + ch[0].key + ' concentram a maior taxa de atraso: ' + pc1((ch[0].fora + ch[0].sr) / ch[0].n) + '.');
    L.push('— ONDE ATUAR —');
    pick(A.porRotaChegada, 'Rota de chegada que mais concentra atraso');
    pick(A.porViagemChegada, 'Viagem de chegada com mais atrasados');
    pick(A.porOrigemAnterior, 'Origem anterior que mais concentra atraso');
    pick(A.porProximaParada, 'Linha/próxima parada mais afetada');
    pick(A.porOrigemPedido, 'Origem de pedido mais afetada');
    L.push('Atenção: motivo e janela são uma classificação analítica sobre os horários da própria tela e da viagem no transporte. A regra oficial de prazo é calculada pelo sistema.');
    return L;
  }

  // ---------------- XLSX (zip sem compressão) ----------------
  const CRC = (function () {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return t;
  })();
  function crc32(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  const enc = new TextEncoder();
  async function deflateRaw(data) {
    if (typeof CompressionStream === 'undefined') return null;
    const cs = new CompressionStream('deflate-raw');
    const w = cs.writable.getWriter(); w.write(data); w.close();
    const buf = await new Response(cs.readable).arrayBuffer();
    return new Uint8Array(buf);
  }
  async function zip(files) {
    const parts = [], central = []; let off = 0;
    const u16 = function (v) { return [v & 255, (v >> 8) & 255]; };
    const u32 = function (v) { return [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255]; };
    for (const f of files) {
      const name = enc.encode(f.name), data = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
      const crc = crc32(data);
      let body = data, method = 0;
      if (data.length > 256) { const c = await deflateRaw(data); if (c && c.length < data.length) { body = c; method = 8; } }
      const lh = new Uint8Array([].concat(u32(0x04034b50), u16(20), u16(0x0800), u16(method), u16(0), u16(0x21), u32(crc), u32(body.length), u32(data.length), u16(name.length), u16(0)));
      parts.push(lh, name, body);
      central.push({ name: name, crc: crc, csize: body.length, size: data.length, off: off, method: method });
      off += lh.length + name.length + body.length;
    }
    const cdStart = off; let cdSize = 0;
    central.forEach(function (c) {
      const h = new Uint8Array([].concat(u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(c.method), u16(0), u16(0x21), u32(c.crc), u32(c.csize), u32(c.size), u16(c.name.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(c.off)));
      parts.push(h, c.name); cdSize += h.length + c.name.length;
    });
    parts.push(new Uint8Array([].concat(u32(0x06054b50), u16(0), u16(0), u16(central.length), u16(central.length), u32(cdSize), u32(cdStart), u16(0))));
    let len = 0; parts.forEach(function (p) { len += p.length; });
    const out = new Uint8Array(len); let o = 0; parts.forEach(function (p) { out.set(p, o); o += p.length; });
    return out;
  }
  const esc = function (s) {
    return String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  };
  function colName(i) { let s = ''; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }

  // sheet: {name, head:[...], rows:[[...]], pct:[colIdx], widths:[...], filter:bool}
  function sheetXml(sh) {
    // Mesmo padrão visual do Recebimento: barra de título vermelha, cabeçalho escuro, bordas finas, linhas zebradas, filtro e painel congelado.
    const nCols = sh.head.length, pct = {}; (sh.pct || []).forEach(function (i) { pct[i] = 1; });
    const wrapAll = nCols === 1; // abas de texto corrido (Leitura)
    const x = ['<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><tabColor rgb="FFC8102E"/></sheetPr>'];
    x.push('<sheetViews><sheetView showGridLines="0" workbookViewId="0"><pane ySplit="2" topLeftCell="A3" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>');
    x.push('<cols>' + sh.head.map(function (_, i) { return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + ((sh.widths && sh.widths[i]) || 18) + '" customWidth="1"/>'; }).join('') + '</cols><sheetData>');
    const last = colName(nCols - 1);
    x.push('<row r="1" ht="24" customHeight="1"><c r="A1" s="9" t="inlineStr"><is><t xml:space="preserve">' + esc(sh.title || sh.name) + '</t></is></c>' + sh.head.slice(1).map(function (_, i) { return '<c r="' + colName(i + 1) + '1" s="9"/>'; }).join('') + '</row>');
    x.push('<row r="2" ht="32" customHeight="1">' + sh.head.map(function (h, i) { return '<c r="' + colName(i) + '2" s="1" t="inlineStr"><is><t xml:space="preserve">' + esc(h) + '</t></is></c>'; }).join('') + '</row>');
    for (let r = 0; r < sh.rows.length; r++) {
      const row = sh.rows[r], rn = r + 3, cells = [], z = r % 2 ? 1 : 0;
      const secao = sh.secoes && sh.secoes.indexOf(r) >= 0;
      for (let c = 0; c < nCols; c++) {
        const v = row[c], ref = colName(c) + rn;
        if (secao) { cells.push('<c r="' + ref + '" s="1" t="inlineStr"><is><t xml:space="preserve">' + esc(v == null ? '' : v) + '</t></is></c>'); continue; }
        if (v == null || v === '') { cells.push('<c r="' + ref + '" s="' + (3 + z) + '"/>'); continue; }
        if (typeof v === 'object' && v.f) {                      // fórmula, com o valor já calculado para quem abre sem recalcular
          const num = typeof v.v === 'number' && isFinite(v.v);
          cells.push('<c r="' + ref + '" s="' + (pct[c] ? 7 + z : 5 + z) + '"' + (num ? '' : ' t="str"') + '><f>' + esc(v.f) + '</f><v>' + esc(v.v == null ? '' : v.v) + '</v></c>'); continue;
        }
        if (typeof v === 'number' && isFinite(v)) cells.push('<c r="' + ref + '" s="' + (pct[c] ? 7 + z : 5 + z) + '"><v>' + v + '</v></c>');
        else cells.push('<c r="' + ref + '" s="' + (wrapAll || sh.wrap ? 10 : 3 + z) + '" t="inlineStr"><is><t xml:space="preserve">' + esc(v) + '</t></is></c>');
      }
      x.push('<row r="' + rn + '">' + cells.join('') + '</row>');
    }
    x.push('</sheetData>');
    if (sh.filter !== false && !wrapAll && sh.rows.length) x.push('<autoFilter ref="A2:' + last + (sh.rows.length + 2) + '"/>');
    x.push('<mergeCells count="1"><mergeCell ref="A1:' + last + '1"/></mergeCells>');
    x.push('</worksheet>');
    return x.join('');
  }
  async function buildXlsx(sheets) {
    const names = sheets.map(function (s, i) { return s.name.replace(/[\\\/\?\*\[\]:]/g, ' ').slice(0, 31) || 'Aba' + (i + 1); });
    const files = [];
    files.push({ name: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' + sheets.map(function (_, i) { return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'; }).join('') + '</Types>' });
    files.push({ name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' });
    files.push({ name: 'xl/workbook.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' + names.map(function (n, i) { return '<sheet name="' + esc(n) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>'; }).join('') + '</sheets></workbook>' });
    files.push({ name: 'xl/_rels/workbook.xml.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + sheets.map(function (_, i) { return '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>'; }).join('') + '<Relationship Id="rId' + (sheets.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' });
    files.push({ name: 'xl/styles.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="3"><font><sz val="10"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="10"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="13"/><name val="Calibri"/></font></fonts><fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1E2A38"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF4F6F9"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFC8102E"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFD5DCE5"/></left><right style="thin"><color rgb="FFD5DCE5"/></right><top style="thin"><color rgb="FFD5DCE5"/></top><bottom style="thin"><color rgb="FFD5DCE5"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="11"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"/><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf><xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf numFmtId="10" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf numFmtId="10" fontId="0" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf numFmtId="0" fontId="2" fillId="4" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="left" vertical="center" indent="1"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>' });
    sheets.forEach(function (s, i) { files.push({ name: 'xl/worksheets/sheet' + (i + 1) + '.xml', data: sheetXml(s) }); });
    return await zip(files);
  }

  // Monta todas as abas a partir do resultado da coleta.
  async function buildWorkbook(days, opt) {
    opt = opt || {};
    const A = analyze(days, opt);
    const sheets = [];
    sheets.push({ name: 'Leitura', head: ['Leitura crítica'], widths: [140], rows: leitura(days, A).map(function (l) { return [l]; }) });
    sheets.push({
      name: 'Resumo por dia',
      head: ['Dia', 'Qtd processada', 'Qtd expedidos no prazo', 'Taxa no prazo', 'Qtd fora do prazo', 'Qtd sem rota secundária', 'Detalhados (fora+sem rota)'],
      pct: [3], widths: [14, 16, 20, 14, 18, 22, 24],
      rows: days.map(function (d) {
        const s = d.resumo || {};
        // Taxa oficial: os "sem rota secundária" ficam fora do denominador (61382/(103046-28)=59,58%).
        const base = s.totalNum - (s.noShiftCount || 0);
        const rate = base > 0 ? s.inTimelyNum / base : null;
        return [d.day, s.totalNum, s.inTimelyNum, rate, s.noTimelyNum, s.noShiftCount, (d.atrasos || []).filter(function (r) { return !/^No prazo|^Dentro/i.test(String(r.isTimely || '')) && (/^Fora|Sem rota/i.test(String(r.isTimely || ''))); }).length];
      })
    });
    const dayList = days.map(function (d) { return d.day; });
    sheets.push({
      name: 'Causas por dia', head: ['Causa'].concat(dayList, ['Total', '% dos atrasados']), pct: [dayList.length + 2], widths: [70].concat(dayList.map(function () { return 12; }), [12, 16]),
      rows: A.porCausa.map(function (g) {
        return [g.key].concat(dayList.map(function (d) { return (A.causasPorDia[g.key] || {})[d] || 0; }), [g.n, A.total ? g.n / A.total : 0]);
      })
    });
    if ((A.viagensAtrasadas || []).length) {
      sheets.push({
        name: 'Viagens atrasadas', head: ['ID Viagem', 'Linha', 'Placa', 'Origem', 'Pedidos atrasados', 'Saída atrasada (min)', 'Chegada atrasada (min)', 'Extra em trânsito (min)', 'Fase', 'Causa principal'],
        widths: [20, 30, 12, 24, 12, 12, 12, 12, 24, 40],
        rows: A.viagensAtrasadas.slice(0, 5000).map(function (g) {
          const cp = Object.keys(g.causas).sort(function (a, b) { return g.causas[b] - g.causas[a]; })[0] || '';
          const r1 = function (v) { return v == null ? '' : Math.round(v); };
          return [g.id, g.linha, g.placa, g.origem, g.n, r1(g.saida), r1(g.cheg), r1(g.trans), g.fase, cp];
        })
      });
    }
    if (A.temOk || A.xJanela.length) {
      [['Janela de corte', A.xJanela, 'Horário de corte (janela)'], ['Chegada do veículo', A.xChegada, 'Hora do check-in do veículo'],
       ['Cruz. rota de chegada', A.xRota.slice(0, 5000), 'Rota Veículo de Chegada'], ['Cruz. origem anterior', A.xOrigem.slice(0, 5000), 'Última parada'],
       ['Cruz. próxima parada', A.xProxima.slice(0, 5000), 'Próxima parada'], ['Cruz. origem pedido', A.xOrigemPedido, 'Origem do Pedido'],
       ['Cruz. viagem', A.xViagem.slice(0, 5000), 'ID Viagem Veículo de Chegada'],
       ['Cruz. fase veículo', A.xFase, 'Fase do atraso do veículo']].forEach(function (d) {
        const g = cruzRows(d[1], d[2]);
        sheets.push({ name: d[0], head: g.head, rows: g.rows, pct: [5], widths: [34, 16, 12, 14, 10, 16, 16, 16] });
      });
      // causa × janela
      const jan = Array.from(new Set(A.all.map(function (x) { return hhmm(x.r.bulkTime) || 'Sem corte'; }))).sort();
      sheets.push({ name: 'Causa x janela', head: ['Causa'].concat(jan, ['Total']), widths: [70].concat(jan.map(function () { return 10; }), [10]),
        rows: A.porCausa.map(function (g) { return [g.key].concat(jan.map(function (j) { return A.all.filter(function (x) { return x.c.causa === g.key && (hhmm(x.r.bulkTime) || 'Sem corte') === j; }).length; }), [g.n]); }) });
    }
    const dims = [
      ['Por rota de chegada', A.porRotaChegada, 'Rota Veículo de Chegada'],
      ['Por viagem de chegada', A.porViagemChegada, 'ID Viagem Veículo de Chegada'],
      ['Por origem anterior', A.porOrigemAnterior, 'Última parada'],
      ['Por próxima parada', A.porProximaParada, 'Próxima parada'],
      ['Por horário de corte', A.porCorte, 'Horário ideal de expedição'],
      ['Por origem do pedido', A.porOrigemPedido, 'Origem do Pedido'],
      ['Por faixa de atraso', A.porFaixa, 'Faixa de atraso sobre o corte']
    ];
    dims.forEach(function (d) {
      const g = groupRows(d[1].slice(0, 5000), A.total, d[2]);
      sheets.push({ name: d[0], head: g.head, rows: g.rows, pct: [2], widths: [38, 18, 16, 18, 16] });
    });
    if (opt.incluirDetalhe !== false) {
      const extra = ['Causa (análise)', 'Janela de corte', 'Atraso sobre o corte (min)', 'Atraso chegada vs planejado (min)', 'Check-in do veículo (transporte)', 'Deslacre (transporte)', 'Fim da descarga (transporte)',
        'Placa', 'Saída atrasada na origem (min)', 'Lacre→saída na origem (min)', 'Fase do veículo', 'Check-in vs corte (min)', 'Check-in → deslacre (min)', 'Deslacre → expedição (min)', 'Tempo de descarga (min)', 'Horas no SC (chegada→expedição)', 'Perdeu viagem da linha?'];
      const head = COLS.map(function (c) { return c[1]; }).concat(extra);
      const rows = A.all.map(function (x) {
        const base = COLS.map(function (c) { const v = x.r[c[0]]; return v == null ? '' : v; });
        const r1 = function (v) { return v == null ? '' : +v.toFixed(1); }; const T = x.r._t || {};
        return base.concat([x.c.causa, hhmm(x.r.bulkTime), r1(x.c.atrasoMin), r1(x.c.chegadaAtrasoMin), T.checkin || '', T.deslacre || '', T.fimDescarga || '', T.placa || '',
          r1(x.c.saidaAtrasoMin), r1(x.c.carregMin), x.c.faseVeiculo || '', r1(x.c.checkinCorteMin), r1(x.c.checkinDeslacreMin), r1(x.c.deslacreExpedMin), r1(x.c.descargaMin), r1(x.c.noScHoras), x.c.viagemPerdida == null ? '' : (x.c.viagemPerdida ? 'Sim' : 'Não')]);
      });
      sheets.push({ name: 'Detalhe pedidos', head: head, rows: rows, filter: true, widths: head.map(function (h, i) { return i === 1 ? 20 : (h === 'Causa (análise)' ? 60 : 22); }) });
    }
    return { bytes: await buildXlsx(sheets), analysis: A, sheets: sheets };
  }

  const API = { COLS: COLS, CAUSAS: CAUSAS, classify: classify, analyze: analyze, leitura: leitura, buildXlsx: buildXlsx, buildWorkbook: buildWorkbook, zip: zip, crc32: crc32 };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.JMSX = API;
})(typeof self !== 'undefined' ? self : this);
