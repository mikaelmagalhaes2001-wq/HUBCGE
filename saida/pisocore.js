'use strict';
/* Saldo de piso e estimativa de saída (lógica pura: sem DOM e sem rede).
   PISO = bipe de DESCARGA na base e nenhum bipe de CARREGAMENTO na base depois dele.
   Medido no JMS real em 25/11/2026 (700 pacotes do saldo conferidos no histórico individual, nenhum tinha saída bipada na base):
   recebidos no dia 100% e na véspera 97% ainda com último registro na base; 2 dias 76%; 3 a 4 dias 20-25%; 5 a 6 dias 7-13%
   (o resto já está em outra base sem bipe de saída). Por isso saldo antigo só conta depois de conferido no histórico. */
(function (root) {
  const H = 3600000, MIN = 60000;
  const W = function (s) { const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(s || ''); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)) : null; };
  const med = function (a) { const v = a.filter(function (x) { return x != null && isFinite(x); }).sort(function (x, y) { return x - y; }); return v.length ? v[v.length >> 1] : null; };
  const quantil = function (a, q) { const v = a.filter(function (x) { return x != null && isFinite(x); }).sort(function (x, y) { return x - y; }); return v.length ? v[Math.min(v.length - 1, Math.floor(v.length * q))] : null; };
  const nomeLinha = function (s) { return String(s || '').replace(/\(\d+\)\s*$/, '').trim().toUpperCase(); };
  const chave = function (s) { return String(s || '').toUpperCase().replace(/[\s\-]+/g, ''); };

  // o JMS escreve "F PPY 05-MG"; o plano de docas, muitas vezes, "F PPY 05"
  const chaveBase = function (x) { return chave(x).replace(/MG$/, ''); };

  function criar(baseNome) {
    return { base: baseNome, batido: new Set(), saiV: new Map(), mon: null, lote: new Map(), rec: new Map(), sai: new Map(), orig: new Map(), rota: new Map(), hist: new Map(), entradas: new Map(), saidas: new Map() };
  }

  // Bipes de descarga na base de UMA viagem de chegada. Reprocessar a mesma viagem não duplica.
  function addDescarga(P, viagem, regs) {
    let ultimo = P.entradas.has(viagem) ? P.entradas.get(viagem).ultimo : 0, n = 0;
    for (const r of regs) {
      const b = r.billCode, t = W(r.scanTime); if (!b || t == null) continue; n++;
      if (t > ultimo) ultimo = t;
      const o = P.rec.get(b);
      if (!o) P.rec.set(b, { t: t, d: r.destsite || '', v: viagem });
      else if (o.v === viagem) { if (t < o.t) o.t = t; }
      else if (t > o.t) { o.t = t; o.v = viagem; if (r.destsite) o.d = r.destsite; }   // voltou à base em outra viagem: vale o recebimento mais novo
    }
    const e = P.entradas.get(viagem) || {}; e.ultimo = ultimo; e.bipados = Math.max(e.bipados || 0, n); P.entradas.set(viagem, e);
  }

  // Bipes de carregamento na base de UMA viagem de saída: marca o que saiu do piso e aprende a rota (base de entrega → próxima parada).
  function addCarga(P, viagem, regs) {
    const nova = !P.saidas.has(viagem), s = P.saidas.get(viagem) || { nexts: {}, qtd: 0, ini: 0, fim: 0 };
    const conta = {}; let q = 0, ini = s.ini, fim = s.fim; const vistos = new Set();
    const horas = [], sacas = new Map(), operadores = new Map(); let nSaca = 0, nBatido = 0; const horasBatido = [];
    for (const r of regs) {
      const b = r.billCode, t = W(r.scanTime); if (!b || t == null || vistos.has(b)) continue; vistos.add(b); q++;
      if (!ini || t < ini) ini = t; if (t > fim) fim = t;
      horas.push(t);
      const quem = String(r.scanUser || '').trim() || '(sem nome no bipe)'; let op = operadores.get(quem); if (!op) operadores.set(quem, op = { horas: [], sacas: new Set(), nSaca: 0, nBatido: 0 }); op.horas.push(t);
      if (/^BR/i.test(String(r.packageCode || ''))) { op.nSaca++; op.sacas.add(String(r.packageCode)); } else op.nBatido++;
      // SACARIA = bipe com lote BR… (a hora da saca é a do primeiro pacote dela); BATIDO = sem lote
      const lote = String(r.packageCode || ''), ehSaca = /^BR/i.test(lote);
      if (ehSaca) { nSaca++; const h = sacas.get(lote); if (h == null || t < h) sacas.set(lote, t); } else { nBatido++; horasBatido.push(t); }
      const a = P.sai.get(b); if (a == null || t > a) { P.sai.set(b, t); P.saiV.set(b, viagem); if (ehSaca) P.batido.delete(b); else P.batido.add(b); }
      const nx = r.nextStation || ''; if (!nx) continue; conta[nx] = (conta[nx] || 0) + 1;
      if (nova && r.destsite) { let m = P.rota.get(r.destsite); if (!m) P.rota.set(r.destsite, m = {}); m[nx] = (m[nx] || 0) + 1; }
    }
    s.nexts = conta; s.qtd = q; s.ini = ini; s.fim = fim; s.ritmo = ritmo(horas, Array.from(sacas.values()), horasBatido, nSaca, nBatido, operadores.size);
    s.colab = Array.from(operadores.entries()).map(function (e) { const o = e[1], k = intervalos(o.horas); let at = 0; k.d.forEach(function (x) { if (x <= PAUSA_MIN * 60) at += x; });
      return { nome: e[0], pacotes: o.horas.length, nSaca: o.nSaca, nBatido: o.nBatido, sacas: o.sacas.size, ini: k.o[0], fim: k.o[k.o.length - 1], ativoMin: at / 60 }; }).sort(function (a, b) { return b.pacotes - a.pacotes; });
    P.saidas.set(viagem, s);
  }

  // Ritmo de UM carregamento. "Ativo" = soma dos intervalos entre bipes de até PAUSA_MIN; intervalos maiores são pausas.
  const PAUSA_MIN = 10;
  function intervalos(v) { const o = v.slice().sort(function (a, b) { return a - b; }), d = []; for (let i = 1; i < o.length; i++) d.push((o[i] - o[i - 1]) / 1000); return { o: o, d: d }; }
  function ritmo(horas, horasSaca, horasBatido, nSaca, nBatido, operadores) {
    if (!horas.length) return null;
    const t = intervalos(horas); let ativo = 0, pausas = 0, maior = 0;
    t.d.forEach(function (s) { if (s <= PAUSA_MIN * 60) ativo += s; else { pausas++; if (s > maior) maior = s; } });
    const sc = intervalos(horasSaca), bt = intervalos(horasBatido), dentro = function (v) { return v.filter(function (s) { return s <= PAUSA_MIN * 60; }); };
    const dur = (t.o[t.o.length - 1] - t.o[0]) / MIN, ativoMin = ativo / 60;
    return { ini: t.o[0], fim: t.o[t.o.length - 1], durMin: dur, ativoMin: ativoMin, pausas: pausas, maiorPausaMin: maior / 60, pacotes: horas.length, nSaca: nSaca, nBatido: nBatido, sacas: horasSaca.length,
      segEntreSacas: med(dentro(sc.d)), segEntreBatidos: med(dentro(bt.d)), pacotesPorHoraAtiva: ativoMin > 0 ? horas.length / (ativoMin / 60) : null, sacasPorHoraAtiva: ativoMin > 0 && horasSaca.length ? horasSaca.length / (ativoMin / 60) : null, operadores: operadores };
  }

  // Espera de cada pacote: do bipe de DESCARGA na base ao bipe de CARGA na base, separado em sacaria e batido; e o ritmo por viagem/rota.
  // infoViagem(id) -> { linha, destino, pdep, lock } ; desde = só cargas feitas a partir desta hora
  function kpiCarga(P, desde, infoViagem) {
    const novo = function () { return { n: 0, soma: 0, h: new Uint32Array(4321) }; };   // histograma em minutos (até 72h)
    const add = function (g, m) { g.n++; g.soma += m; g.h[Math.min(4320, Math.max(0, Math.round(m)))]++; };
    const quant = function (g, q) { if (!g.n) return null; let a = 0; for (let i = 0; i < g.h.length; i++) { a += g.h[i]; if (a >= g.n * q) return i; } return 4320; };
    const fecha = function (g) { return { n: g.n, mediaMin: g.n ? g.soma / g.n : null, medianaMin: quant(g, 0.5), p90Min: quant(g, 0.9) }; };
    const geral = { saca: novo(), batido: novo(), todos: novo() }, linhas = new Map(), viagens = new Map();
    const grupo = function (m, k) { let g = m.get(k); if (!g) m.set(k, g = { saca: novo(), batido: novo(), todos: novo() }); return g; };
    P.sai.forEach(function (t, b) {
      if (t < desde) return; const r = P.rec.get(b); if (!r || t < r.t) return; const m = (t - r.t) / MIN; if (m > 4320) return;
      const v = P.saiV.get(b), s = P.saidas.get(v), tipo = P.batido.has(b) ? 'batido' : 'saca';
      [geral, grupo(linhas, (s && s.linha) || '(sem linha)'), grupo(viagens, v)].forEach(function (g) { add(g[tipo], m); add(g.todos, m); });
    });
    const esp = function (g) { return g ? { saca: fecha(g.saca), batido: fecha(g.batido), todos: fecha(g.todos) } : { saca: fecha(novo()), batido: fecha(novo()), todos: fecha(novo()) }; };
    const lista = [];
    P.saidas.forEach(function (s, id) {
      const k = s.ritmo; if (!k || k.fim < desde || k.pacotes < 1) return; const i = (infoViagem && infoViagem(id)) || {}, lk = W(i.lock);
      lista.push(Object.assign({ id: id, linha: s.linha || PX_nome(i.linha), destino: i.destino || '', pdep: i.pdep || '', encerrada: lk != null, ultimoAteLacreMin: lk != null && lk >= k.fim ? (lk - k.fim) / MIN : null, espera: esp(viagens.get(id)) }, k));
    });
    const resumo = function (arr) {
      const enc = arr.filter(function (v) { return v.encerrada; }), f = function (k) { return med(enc.map(function (v) { return v[k]; })); }, soma = function (k) { return arr.reduce(function (a, v) { return a + (v[k] || 0); }, 0); };
      const pac = soma('pacotes');
      return { viagens: arr.length, encerradas: enc.length, pacotes: pac, nSaca: soma('nSaca'), nBatido: soma('nBatido'), sacas: soma('sacas'), pctBatido: pac ? soma('nBatido') / pac : null,
        durMin: f('durMin'), ativoMin: f('ativoMin'), maiorPausaMin: f('maiorPausaMin'), pacotesPorHoraAtiva: f('pacotesPorHoraAtiva'), sacasPorHoraAtiva: f('sacasPorHoraAtiva'), segEntreSacas: f('segEntreSacas'), segEntreBatidos: f('segEntreBatidos'), ultimoAteLacreMin: f('ultimoAteLacreMin') };
    };
    const porLinha = new Map(); lista.forEach(function (v) { const k = v.linha || '(sem linha)'; (porLinha.get(k) || porLinha.set(k, []).get(k)).push(v); });
    // por colaborador (todas as viagens) e por ID x colaborador
    const gente = new Map(), porIdColab = [];
    const taxa = function (n, min) { return min >= 1 ? n / (min / 60) : null; };
    lista.forEach(function (v) {
      const s = P.saidas.get(v.id) || {}, cs = s.colab || [];
      cs.forEach(function (c) {
        porIdColab.push({ id: v.id, linha: v.linha, nome: c.nome, pacotes: c.pacotes, parte: v.pacotes ? c.pacotes / v.pacotes : null, nSaca: c.nSaca, nBatido: c.nBatido, sacas: c.sacas, ini: c.ini, fim: c.fim, ativoMin: c.ativoMin, pacotesPorHoraAtiva: taxa(c.pacotes, c.ativoMin), equipe: cs.length });
        let g = gente.get(c.nome); if (!g) gente.set(c.nome, g = { nome: c.nome, ids: new Set(), linhas: new Set(), pacotes: 0, nSaca: 0, nBatido: 0, sacas: 0, ativoMin: 0, ini: c.ini, fim: c.fim });
        g.ids.add(v.id); if (v.linha) g.linhas.add(v.linha); g.pacotes += c.pacotes; g.nSaca += c.nSaca; g.nBatido += c.nBatido; g.sacas += c.sacas; g.ativoMin += c.ativoMin; if (c.ini < g.ini) g.ini = c.ini; if (c.fim > g.fim) g.fim = c.fim;
      });
    });
    const colaboradores = Array.from(gente.values()).map(function (g) { return Object.assign(g, { viagens: g.ids.size, ids: Array.from(g.ids), linhas: Array.from(g.linhas), pacotesPorHoraAtiva: taxa(g.pacotes, g.ativoMin), pctBatido: g.pacotes ? g.nBatido / g.pacotes : null }); }).sort(function (a, b) { return b.pacotes - a.pacotes; });
    porIdColab.sort(function (a, b) { return a.id === b.id ? b.pacotes - a.pacotes : (a.id < b.id ? -1 : 1); });
    return { colaboradores: colaboradores, porIdColab: porIdColab, geral: Object.assign(resumo(lista), { espera: esp(geral) }), linhas: Array.from(porLinha.entries()).map(function (e) { return Object.assign({ linha: e[0], destino: e[1][0].destino, espera: esp(linhas.get(e[0])) }, resumo(e[1])); }).sort(function (a, b) { return b.pacotes - a.pacotes; }),
      viagens: lista.sort(function (a, b) { return b.fim - a.fim; }) };
  }
  function PX_nome(s) { return nomeLinha(s); }

  // Bipes de carregamento na ORIGEM das viagens que vêm para a base (só o que tem a base como próxima parada)
  function addOrigem(P, viagem, regs) {
    const l = [], b0 = chave(P.base);
    for (const r of regs) if (r.billCode && chave(r.nextStation) === b0) l.push([r.billCode, r.destsite || '']);
    P.orig.set(viagem, l);
  }

  function rotaDe(P, destino) {
    const m = P.rota.get(destino); if (!m) return null;
    let tot = 0, melhor = '', n = 0; for (const k in m) { tot += m[k]; if (m[k] > n) { n = m[k]; melhor = k; } }
    return { proxima: melhor, pct: tot ? n / tot : 0, amostra: tot };
  }

  let SEG = null;
  function segmentoDe(destino) {
    if (!SEG) { SEG = new Map(); const PL = root.PLANO_DOCAS || {}; Object.keys(PL).forEach(function (seg) { const r = PL[seg], k = chaveBase(r.base); if (!k) return; const o = SEG.get(k) || { segs: [], docas: {}, ant: r.ant || '', linha: r.linha || '' }; o.segs.push(seg); if (r.doca) o.docas[r.doca] = 1; SEG.set(k, o); }); }
    const o = SEG.get(chaveBase(destino)); return o ? { seg: o.segs.join(' / '), doca: Object.keys(o.docas).join(' / '), ant: o.ant, linha: o.linha } : { seg: 'SEM SEGMENTO NO PLANO', doca: '', ant: '', linha: '' };
  }

  // Histórico individual (scanRecordQuery) de um pacote do saldo: o que aconteceu depois do recebimento
  const RX_SAIDA = /Digitaliza[cç][aã]o de carregamento|bipe de expedi[cç][aã]o|bipe de sa[ií]da para entrega|assinatura/i;
  function classificar(base, recT, linhas) {
    if (!linhas.length) return 'SEM HISTÓRICO';
    const dep = linhas.filter(function (x) { const t = W(x.scanDate); return t != null && t >= recT; });
    const naBase = function (x) { return String(x.inputDept || '').trim() === base; };
    if (dep.some(function (x) { return naBase(x) && RX_SAIDA.test(x.scanType || ''); })) return 'SAIU DA BASE';
    if (dep.some(function (x) { return String(x.inputDept || '').trim() && !naBase(x) && (W(x.scanDate) > recT); })) return 'EM OUTRA BASE';
    if (dep.some(function (x) { return naBase(x) && /problem/i.test(x.scanType || ''); })) return 'NA BASE · PROBLEMÁTICO';
    if (dep.some(function (x) { return naBase(x) && /inserida em lote/i.test(x.scanType || ''); })) return 'NA BASE · PROCESSADO (EM LOTE)';
    return 'NA BASE · SÓ RECEBIDO';
  }
  function aplicarHistorico(P, bills, regs) {
    const por = new Map(); for (const x of regs) { const k = x.billNo; if (!por.has(k)) por.set(k, []); por.get(k).push(x); }
    for (const b of bills) { const r = P.rec.get(b); if (r) P.hist.set(b, { c: classificar(P.base, r.t, por.get(b) || []), em: r.t }); }
  }

  const noSaldo = function (P, b, r) { const s = P.sai.get(b); return s == null || s < r.t; };
  // pacotes do saldo mais velhos que o limite e ainda sem conferência no histórico
  function aConferir(P, agora, horas, janelaH) {
    const out = [];
    P.rec.forEach(function (r, b) { if (!noSaldo(P, b, r) || (agora - r.t) / H <= horas || (janelaH && agora - r.t > janelaH * H)) return; const h = P.hist.get(b); if (!h || h.em !== r.t) out.push(b); });
    return out.sort(function (a, b) { return P.rec.get(b).t - P.rec.get(a).t; });
  }

  const IDADES = [['até 6h', 6], ['6 a 12h', 12], ['12 a 24h', 24], ['24 a 48h', 48], ['2 a 4 dias', 96], ['mais de 4 dias', Infinity]];

  function calcular(P, agora, o) {
    o = Object.assign({ confiavelH: 24, desdeCobertura: null, janelaH: null }, o || {});
    const por = function (destino, sit, t, recente) {
      const idade = (agora - t) / H;
      out.total++; if (recente) out.recente++; else out.parado++;
      if (sit === 'EM LOTE') out.emLote++; else if (sit === 'SEM LOTE') out.semLote++; else if (sit === 'PROBLEMÁTICO') out.problema++; else out.aClassificar++;
      const fx = IDADES.findIndex(function (i) { return idade <= i[1]; }); out.porIdade[fx < 0 ? IDADES.length - 1 : fx].n++;
      const rt = rotaDe(P, destino), k = destino + '|' + sit;
      let g = grupos.get(k);
      if (!g) { const s = segmentoDe(destino); grupos.set(k, g = { destino: destino || '(sem base de entrega)', situacao: sit, rota: rt ? rt.proxima : (s.ant || 'ROTA NÃO IDENTIFICADA'), rotaPct: rt ? rt.pct : null, seg: s.seg, doca: s.doca, n: 0, h24: 0, maisAntigo: t }); }
      g.n++; if (idade > 24) g.h24++; if (t < g.maisAntigo) g.maisAntigo = t;
    };
    const grupos = new Map(), out = { agora: agora, fonteJms: !!P.mon, problemaSemRec: 0, parado: 0, emLote: 0, semLote: 0, aClassificar: 0, confiavelH: o.confiavelH, total: 0, recente: 0, conferido: 0, naoConferido: 0, processado: 0, soRecebido: 0, problema: 0,
      excluidos: { 'SAIU DA BASE': 0, 'EM OUTRA BASE': 0, 'SEM HISTÓRICO': 0 }, recebidos: P.rec.size, carregados: 0, porIdade: IDADES.map(function (i) { return { faixa: i[0], n: 0, naoConf: 0 }; }), linhas: [] };
    P.rec.forEach(function (r, b) {
      if (o.janelaH && agora - r.t > o.janelaH * H) return;           // fora da janela de recebimento do piso
      if (!noSaldo(P, b, r)) { out.carregados++; return; }
      // com o monitoramento do JMS: dele vem tudo o que está parado há mais de 24h; daqui, só o recebido há até 24h
      if (P.mon) { if ((agora - r.t) / H <= o.confiavelH && !P.mon.has(b)) { const l = P.lote.get(b); por(r.d, !l || l.rec !== r.t ? 'A CLASSIFICAR' : l.v ? 'EM LOTE' : 'SEM LOTE', r.t, true); } return; }
      const idade = (agora - r.t) / H, h = P.hist.get(b), c = h && h.em === r.t ? h.c : null;
      let sit;
      if (c && Object.prototype.hasOwnProperty.call(out.excluidos, c)) { out.excluidos[c]++; return; }
      if (c) { sit = c; out.conferido++; if (c.indexOf('PROCESSADO') >= 0) out.processado++; else if (c.indexOf('PROBLEM') >= 0) out.problema++; else out.soRecebido++; }
      else if (idade <= o.confiavelH) { sit = 'RECENTE'; out.recente++; }
      else sit = 'ANTIGO NÃO CONFERIDO';
      const fx = IDADES.findIndex(function (i) { return idade <= i[1]; }); const F = out.porIdade[fx < 0 ? IDADES.length - 1 : fx];
      if (sit === 'ANTIGO NÃO CONFERIDO') { out.naoConferido++; F.naoConf++; } else { out.total++; F.n++; }
      const rt = rotaDe(P, r.d), k = r.d + '|' + sit;
      let g = grupos.get(k);
      if (!g) { const s = segmentoDe(r.d); grupos.set(k, g = { destino: r.d, situacao: sit, rota: rt ? rt.proxima : (s.ant || 'ROTA NÃO IDENTIFICADA'), rotaPct: rt ? rt.pct : null, seg: s.seg, doca: s.doca, n: 0, h24: 0, maisAntigo: r.t }); }
      g.n++; if (idade > 24) g.h24++; if (r.t < g.maisAntigo) g.maisAntigo = r.t;
    });
    // PISO = só o que foi RECEBIDO e não carregado. "Chegada ao centro", "descarga" e "inserida em lote" provam o recebimento;
    // "pacote problemático" sozinho não prova: entra apenas se houver bipe de descarga na base.
    if (P.mon) P.mon.forEach(function (x, b) { const s = P.sai.get(b); if (s != null && s >= x.t - MIN) return; const sit = sitMonitor(x.op); if (sit === 'PROBLEMÁTICO' && !P.rec.has(b)) { out.problemaSemRec++; return; } por(x.d, sit, x.t, false); });
    out.linhas = Array.from(grupos.values()).sort(function (a, b) { return b.n - a.n; });
    out.porRota = somar(out.linhas, function (l) { return l.rota; });
    out.porSegmento = somar(out.linhas, function (l) { return l.seg + '|' + l.destino; });
    out.porDoca = somar(out.linhas, function (l) { return l.doca || 'sem doca no plano'; });
    // cobertura: dos pacotes carregados desde a data, quantos tinham bipe de descarga (o que falta entrou sem bipe e pode haver igual parado, invisível aqui)
    if (o.desdeCobertura != null) { let tot = 0, ok = 0; P.sai.forEach(function (t, b) { if (t >= o.desdeCobertura) { tot++; if (P.rec.has(b)) ok++; } }); out.cobertura = tot ? ok / tot : null; out.coberturaBase = tot; }
    return out;
  }
  // só entra na conta o que é piso (não conferido fica em coluna própria)
  function somar(linhas, fk) {
    const m = new Map();
    linhas.forEach(function (l) { const k = fk(l); let g = m.get(k); if (!g) m.set(k, g = { chave: k, n: 0, h24: 0, naoConf: 0, emLote: 0, semLote: 0, problema: 0, aClass: 0, destinos: new Set(), rota: l.rota, seg: l.seg, doca: l.doca, destino: l.destino, maisAntigo: null });
      if (l.situacao === 'ANTIGO NÃO CONFERIDO') g.naoConf += l.n; else { if (l.situacao === 'EM LOTE') g.emLote += l.n; else if (l.situacao === 'SEM LOTE') g.semLote += l.n; else if (l.situacao === 'PROBLEMÁTICO') g.problema += l.n; else if (l.situacao === 'A CLASSIFICAR') g.aClass += l.n; g.n += l.n; g.h24 += l.h24; g.destinos.add(l.destino); if (g.maisAntigo == null || l.maisAntigo < g.maisAntigo) g.maisAntigo = l.maisAntigo; } });
    return Array.from(m.values()).map(function (g) { g.destinos = g.destinos.size; return g; }).sort(function (a, b) { return b.n - a.n || b.naoConf - a.naoConf; });
  }

  // Cargas que vêm para a base e ainda não têm bipe de descarga. situacaoViagem(id) -> 'rota' | 'descarregando' | 'encerrada'
  function aCaminho(P, situacaoViagem) {
    const res = { rota: new Map(), descarregando: new Map(), encerrada: new Map(), totais: { rota: 0, descarregando: 0, encerrada: 0 }, porViagem: [] };
    P.orig.forEach(function (lista, viagem) {
      const st = situacaoViagem(viagem); if (!res[st]) return; let n = 0;
      for (const x of lista) { const b = x[0]; if (P.rec.has(b) || P.sai.has(b)) continue; n++; const rt = rotaDe(P, x[1]), k = rt ? rt.proxima : (segmentoDe(x[1]).ant || 'ROTA NÃO IDENTIFICADA'); res[st].set(k, (res[st].get(k) || 0) + 1); }
      if (n) { res.totais[st] += n; res.porViagem.push({ id: viagem, situacao: st, n: n }); }
    });
    return res;
  }

  // ---------- Estimativa de saída ----------
  // Método escolhido por teste em viagens já saídas (cada uma prevista só com as outras): plano + (lacre − plano) típico + (saída − lacre) típico.
  // Com esta regra: 130 de 153 viagens com estimativa, erro mediano 9 min, 86% até 30 min, 95% até 60 min. Volume ÷ ritmo deu 41 min de mediana e somar volume ao horário piorou: o volume NÃO entra no horário.
  function historicoLinhas(viagens) {   // viagens: [{id,linha,destino,pdep,adep,lock,qtd}]
    const prep = viagens.map(function (v) { const pd = W(v.pdep), ad = W(v.adep), lk = W(v.lock); return { id: v.id, pd: String(v.pdep || ''), ln: nomeLinha(v.linha), ds: chave(v.destino), hora: String(v.pdep || '').slice(11, 16), qtd: v.qtd || null, lacre: lk != null && pd != null ? (lk - pd) / MIN : null, solta: ad != null && lk != null ? (ad - lk) / MIN : null, atraso: ad != null && pd != null ? (ad - pd) / MIN : null }; })
      .filter(function (v) { return v.lacre != null && v.solta != null && Math.abs(v.lacre) < 1440 && v.solta >= 0 && v.solta < 720; });
    return prep.sort(function (a, b) { return a.pd < b.pd ? -1 : a.pd > b.pd ? 1 : 0; });
  }
  function estimar(prep, viagem, agora) {
    const pd = W(viagem.pdep); if (pd == null) return null;
    let base = prep.filter(function (v) { return v.id !== viagem.id && v.ln === nomeLinha(viagem.linha); }), de = 'mesma linha';
    // sem 3 viagens da linha: só vale o mesmo destino NO MESMO HORÁRIO planejado (misturar horários dava saída das 22h prevista para 19h)
    if (base.length < 3) { const hora = String(viagem.pdep).slice(11, 16); base = prep.filter(function (v) { return v.id !== viagem.id && v.ds === chave(viagem.destino) && v.hora === hora; }); de = 'mesmo destino e horário'; }
    if (base.length < 3) { const vols = prep.filter(function (v) { return v.id !== viagem.id && v.ds === chave(viagem.destino); }); return { saida: null, base: base.length, de: 'histórico insuficiente (menos de 3 viagens)', volTipico: med(vols.map(function (v) { return v.qtd; })), volAlto: quantil(vols.map(function (v) { return v.qtd; }), 0.8) }; }
    const lac = med(base.map(function (v) { return v.lacre; })), sol = med(base.map(function (v) { return v.solta; }));
    const saida = pd + (lac + sol) * MIN, p20 = quantil(base.map(function (v) { return v.atraso; }), 0.2), p80 = quantil(base.map(function (v) { return v.atraso; }), 0.8);
    return { saida: saida, lacre: pd + lac * MIN, de: de, base: base.length, cedo: pd + p20 * MIN, tarde: pd + p80 * MIN, vencida: saida < agora, volTipico: med(base.slice(-7).map(function (v) { return v.qtd; })), volAlto: quantil(base.map(function (v) { return v.qtd; }), 0.8) };
  }

  // ---------- Estimativa de CARGA ----------
  // = já carregado + piso da rota (dado do sistema). Teste com 66 viagens secundárias de 22 a 25/11, piso medido no início da carga:
  // erro mediano 10% (482 pacotes), 46 até 20%, 51 até 30%; soma prevista 299.342 x real 312.602. Histórico nas mesmas: 39% de erro mediano
  // (segunda-feira: 139%), por isso NÃO se mistura; ele só entra quando não há nada no piso da rota. CHV (12 viagens): 47% e 27% abaixo no total.
  function estimarCarga(qtd, doPiso, est) {
    const tipico = est && est.volTipico ? est.volTipico : null, q = qtd || 0;
    if (doPiso > 0) return { vol: q + doPiso, piso: doPiso, tipico: tipico, fonte: 'piso' };
    if (tipico != null && tipico > q) return { vol: tipico, piso: doPiso, tipico: tipico, fonte: 'histórico' };
    if (q > 0) return { vol: q, piso: doPiso, tipico: tipico, fonte: 'já bipado' };
    return null;
  }

  // saldo por rota de quem foi recebido nas últimas h horas e não foi carregado (definição usada no teste da estimativa)
  function saldoRotas(P, agora, horas) {
    const m = new Map();
    P.rec.forEach(function (r, b) { if (agora - r.t > horas * H || !noSaldo(P, b, r)) return; const rt = rotaDe(P, r.d), k = rt ? rt.proxima : (segmentoDe(r.d).ant || 'ROTA NÃO IDENTIFICADA');
      let g = m.get(k); if (!g) m.set(k, g = { chave: k, n: 0, saca: 0, batido: 0, outros: 0 }); g.n++;
      // em saca, batido (solto/volumoso) ou ainda sem classificação/problemático
      const x = P.mon && P.mon.get(b), l = P.lote.get(b), sit = x ? sitMonitor(x.op) : !l || l.rec !== r.t ? '' : l.v ? 'EM LOTE' : 'SEM LOTE';
      if (sit === 'EM LOTE') g.saca++; else if (sit === 'SEM LOTE') g.batido++; else g.outros++; });
    return Array.from(m.values());
  }

  // ---------- Monitoramento em tempo real do JMS (trajectory_monitor_detail) ----------
  // Lista do próprio JMS com a ÚLTIMA operação de cada pacote parado (medido em 25/11: o mais novo tinha 24,7h; o mais antigo 21 dias).
  // Dos 4.938 "inserida em lote" na base, nenhum tinha bipe de carga depois. 37.805 linhas = 37.805 pacotes, em páginas de 1.000.
  const RX_SAIU = /发件|expedi|装车|carregamento|签收|assinatura|派件|entrega/i;
  function definirMonitor(P, linhas) {
    const m = new Map(), b0 = chave(P.base);
    for (const x of linhas) { if (chave(x.scanName) !== b0 || RX_SAIU.test(x.operateType || '')) continue; const t = W(x.operateTime); if (x.billcode && t != null) m.set(x.billcode, { t: t, d: x.dispatchNetworkName || '', op: String(x.operateType || '') }); }
    P.mon = m; return m.size;
  }
  const sitMonitor = function (op) { return /problem|问题/i.test(op) ? 'PROBLEMÁTICO' : /inserida em lote|建包/i.test(op) ? 'EM LOTE' : 'SEM LOTE'; };

  // ---------- Em lote x solto no recebido há até 24h: histórico filtrado no bipe "inserida em lote" (equipamento da base ou pessoa) ----------
  function aClassificar(P, agora, horas, renovarMin) {
    const out = [];
    P.rec.forEach(function (r, b) { if (!noSaldo(P, b, r) || agora - r.t > horas * H || (P.mon && P.mon.has(b))) return; const l = P.lote.get(b); if (!l || l.rec !== r.t || (!l.v && agora - l.em > renovarMin * MIN)) out.push(b); });
    return out;
  }
  function aplicarLote(P, bills, regs, agora) {
    const com = new Map(); for (const x of regs) if (String(x.inputDept || '').trim() === P.base && /inserida em lote|建包/i.test(x.scanType || '')) { const t = W(x.scanDate); if (t != null && (!com.has(x.billNo) || t > com.get(x.billNo))) com.set(x.billNo, t); }
    for (const b of bills) { const r = P.rec.get(b); if (r) P.lote.set(b, { v: com.has(b) && com.get(b) >= r.t - 5 * MIN, rec: r.t, em: agora }); }
  }

  // Atalho pela esteira cruzada: só CONFIRMA "em lote" (passou na esteira da base depois do recebimento e saiu com saca).
  // Quem não é confirmado aqui fica sem classificação e segue para o histórico (saca feita à mão, volume que não vai para a esteira).
  // Devolve os que continuam pendentes.
  function aplicarEsteira(P, bills, regs, agora) {
    const com = new Map();
    for (const x of regs) {
      if (chave(x.networkName) !== chave(P.base) || !/^BR/i.test(String(x.packageNo || '').trim())) continue;
      const t = W(x.scanTime), r = P.rec.get(x.waybillNo);
      if (t != null && r && t >= r.t - 5 * MIN) com.set(x.waybillNo, 1);
    }
    return bills.filter(function (b) { const r = P.rec.get(b); if (!r) return false; if (!com.has(b)) return true; P.lote.set(b, { v: true, rec: r.t, em: agora }); return false; });
  }

  // Divide o piso de cada rota entre as saídas ainda abertas dela, pela saída planejada. Teto por viagem = volume alto (p80) da linha. É hipótese de alocação.
  function alocar(P, piso, caminho, abertas) {   // abertas: [{id,linha,destino,pdep,qtd,status}] ; qtd = já carregado nela
    const saldo = new Map(); piso.porRota.forEach(function (r) { saldo.set(r.chave, r.n); });
    const prox = function (v) {
      const m = {}; let tot = 0;
      P.saidas.forEach(function (s, id) { if (s.linha && s.linha === nomeLinha(v.linha) && id !== v.id) for (const k in s.nexts) { m[k] = (m[k] || 0) + s.nexts[k]; tot += s.nexts[k]; } });
      const l = Object.keys(m).filter(function (k) { return m[k] / tot >= 0.05; });
      return l.length ? l : [v.destino];
    };
    const ordem = abertas.slice().sort(function (a, b) { return (W(a.pdep) || 0) - (W(b.pdep) || 0); }), res = new Map(), usado = new Map();
    const rotasDe = ordem.map(prox);
    ordem.forEach(function (v, i) {
      const rotas = rotasDe[i], est = v.est || {};
      // teto só quando outra saída posterior divide a mesma rota; sozinha na rota, fica com todo o piso dela
      const depois = rotasDe.slice(i + 1).some(function (l) { return l.some(function (r) { return rotas.indexOf(r) >= 0; }); });
      const varias = depois || rotasDe.slice(0, i).some(function (l) { return l.some(function (r) { return rotas.indexOf(r) >= 0; }); });
      const teto = depois && est.volAlto ? Math.max(0, est.volAlto - (v.qtd || 0)) : Infinity;
      let falta = teto, pegou = 0, disponivel = 0, vem = 0;
      rotas.forEach(function (r) { const s = saldo.get(r) || 0; disponivel += s; const p = Math.min(s, falta); saldo.set(r, s - p); falta -= p; pegou += p;
        if (!usado.has(r)) vem += (caminho.rota.get(r) || 0) + (caminho.descarregando.get(r) || 0); usado.set(r, 1); });
      res.set(v.id, { rotas: rotas, doPiso: pegou, disponivel: disponivel, aCaminho: vem, varias: varias });
    });
    return { porViagem: res, sobra: saldo };
  }

  const API = { criar: criar, addDescarga: addDescarga, addCarga: addCarga, addOrigem: addOrigem, rotaDe: rotaDe, segmentoDe: segmentoDe, classificar: classificar, aplicarHistorico: aplicarHistorico, aConferir: aConferir, calcular: calcular, aCaminho: aCaminho, historicoLinhas: historicoLinhas, estimar: estimar, estimarCarga: estimarCarga, kpiCarga: kpiCarga, saldoRotas: saldoRotas, definirMonitor: definirMonitor, aClassificar: aClassificar, aplicarLote: aplicarLote, aplicarEsteira: aplicarEsteira, alocar: alocar, nomeLinha: nomeLinha, W: W };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.PISOX = API;
})(typeof self !== 'undefined' ? self : this);
