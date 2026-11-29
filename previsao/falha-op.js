// FALHA OPERACIONAL (recebimento CGE) — detector único, usado pelo Bot (Feishu), pelo Painel/Torre e pela planilha.
// Entrada: uma viagem coletada (it) + "agora" em ms (relógio de Brasília como UTC). Saída: lista de falhas.
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(); else root.FALHA_OP = f(); })(typeof self !== 'undefined' ? self : this, function () {
  const MIN = 60000;
  const T = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(String(s || '')); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6] || 0) : null; };
  const p2 = (n) => String(n).padStart(2, '0');
  const hm = (ms) => { const d = new Date(ms); return `${p2(d.getUTCDate())}/${p2(d.getUTCMonth() + 1)} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`; };
  const dur = (min) => { const a = Math.abs(Math.round(min)); return a >= 2880 ? `${(a / 1440).toFixed(1).replace('.', ',')} dias` : a >= 120 ? `${Math.floor(a / 60)}h${p2(a % 60)}` : `${a} min`; };
  const min1 = (l) => (l.length ? Math.min(...l) : null);

  // grupo = família da falha (aparece como filtro no painel e na planilha)
  const REGRAS = {
    CHEGADA_ANTES_SAIDA: { sev: 'critica', grupo: 'Check-in', nome: 'Check-in de chegada ANTES da saída da origem' },
    CHEGADA_ANTES_LACRE: { sev: 'critica', grupo: 'Check-in', nome: 'Check-in de chegada ANTES do lacre da viagem' },
    PERCURSO_IMPOSSIVEL: { sev: 'critica', grupo: 'Check-in', nome: 'Check-in com tempo de percurso impossível' },
    CHECKIN_VELOCIDADE: { sev: 'alta', grupo: 'Check-in', nome: 'Check-in exige velocidade acima da real da rota' },
    CHECKIN_SEM_ATIVIDADE: { sev: 'media', grupo: 'Check-in', nome: 'Check-in sem descarga/deslacre por muitas horas' },
    CHECKIN_LONGE: { sev: 'critica', grupo: 'Check-in', nome: 'Check-in com o veículo longe do CGE (GPS)' },
    CHEGADA_SEM_SAIDA: { sev: 'alta', grupo: 'Check-in', nome: 'Chegada registrada sem saída da origem' },
    DESCARGA_ANTES_CHEGADA: { sev: 'alta', grupo: 'Descarga', nome: 'Bipe de descarga ANTES da chegada/saída' },
    DESCARGA_LOGO_APOS_CARGA: { sev: 'alta', grupo: 'Descarga', nome: 'Descarga bipada logo após o carregamento' },
    DESCARGA_LONGA: { sev: 'media', grupo: 'Descarga', nome: 'Descarga com duração de dias' },
    SEM_DESCARGA: { sev: 'alta', grupo: 'Descarga', nome: 'Chegou e a descarga não começou' },
    DESCARGA_PENDENTE: { sev: 'alta', grupo: 'Descarga', nome: 'Viagem concluída com itens carregados e não descarregados' },
    DESLACRE_ANTES_CHEGADA: { sev: 'alta', grupo: 'Lacre', nome: 'Deslacre ANTES da chegada' },
    SEM_DESLACRE: { sev: 'alta', grupo: 'Lacre', nome: 'Chegou e não houve deslacre' },
    LACRE_APOS_SAIDA: { sev: 'alta', grupo: 'Lacre', nome: 'Lacre registrado DEPOIS da saída' },
    CELULAR_COMPARTILHADO: { sev: 'media', grupo: 'Check-in', nome: 'Mesmo celular em saída e chegada com nomes diferentes' },
    SAIDA_DUPLICADA: { sev: 'media', grupo: 'Saída', nome: 'Mais de uma saída registrada' },
    SAIDA_NAO_REGISTRADA: { sev: 'media', grupo: 'Saída', nome: 'Hora de sair passou e não há saída nem lacre' },
    SEM_PLACA_MOTORISTA: { sev: 'media', grupo: 'Cadastro', nome: 'Viagem em andamento sem placa ou motorista' },
  };
  const SEV_ORD = { critica: 0, alta: 1, media: 2 };
  const SEV_TXT = { critica: 'Crítica', alta: 'Alta', media: 'Média' };
  const DEF = { velMaxKmh: 100, tolMin: 10, gpsKm: 25, gpsJanelaMin: 120, semDeslacreMin: 60, semDescargaMin: 90, descLongaMin: 7200, velSuspeitaKmh: 80, pctPlanMin: 55, gapAtividadeMin: 360, pendenteHoras: 12, pendentePct: 5, percMinKm: 30, saidaAtrasoMin: 90 };

  function detectar(it, agoraMs, opc) {
    const C = Object.assign({}, DEF, opc || {}), baseCode = String(C.baseCode || '53102');
    const out = [], ev = it.ev || [], orig = String(it.startCode || '');
    const doTipo = (t, f) => ev.filter((e) => e.t === t && T(e.d) != null && (!f || f(e))).map((e) => T(e.d));
    const noBase = (e) => String(e.c) === baseCode, naOrig = (e) => String(e.c) !== baseCode && (!orig || String(e.c) === orig);
    const saidas = doTipo(5, naOrig).sort((a, b) => a - b);
    const saida = saidas.length ? saidas[0] : T(it.adep);
    const l3 = doTipo(3, naOrig), lacre = l3.length ? min1(l3) : T(it.lock);
    const l1 = doTipo(1, naOrig), carga = l1.length ? min1(l1) : (it.scanC ? T(it.scanC.ini) : null);
    const l2 = doTipo(2, noBase), descB = l2.length ? min1(l2) : (it.scanD ? T(it.scanD.ini) : null);
    const l4 = doTipo(4, noBase), deslacre = l4.length ? min1(l4) : T(it.unlock);
    const l6 = doTipo(6, noBase), cheg = T(it.aarr) != null ? T(it.aarr) : (l6.length ? min1(l6) : null), tol = C.tolMin * MIN;
    const km = Number(it.km) > 0 ? Number(it.km) : null;
    const minPerc = Math.max(5, km ? (km / C.velMaxKmh) * 60 : (it.runtime ? it.runtime * 0.4 : 60));
    const add = (regra, detalhe) => out.push({ regra, sev: REGRAS[regra].sev, grupo: REGRAS[regra].grupo, nome: REGRAS[regra].nome, detalhe });
    const origem = saida != null && (cheg == null || saida <= cheg + tol) ? saida : (lacre != null ? lacre : saida);

    if (cheg != null) {
      if (saida != null && cheg < saida - tol) add('CHEGADA_ANTES_SAIDA', `Chegada em ${hm(cheg)}, mas a saída real da origem foi em ${hm(saida)} (${dur((saida - cheg) / MIN)} depois). Origem ${it.origin || orig}.`);
      else if (saida == null && !it.adep) add('CHEGADA_SEM_SAIDA', `Chegada em ${hm(cheg)} sem nenhuma saída registrada na origem.`);
      if (lacre != null && cheg < lacre - tol) add('CHEGADA_ANTES_LACRE', `Chegada em ${hm(cheg)} antes do lacre da viagem (${hm(lacre)}).`);
      if (origem != null && km != null && km >= C.percMinKm && cheg >= origem - tol && (cheg - origem) / MIN < minPerc) add('PERCURSO_IMPOSSIVEL', `${origem === saida ? 'Saída' : 'Lacre'} em ${hm(origem)} e chegada em ${hm(cheg)}: ${dur((cheg - origem) / MIN)} para ${km ? Math.round(km) + ' km' : 'a rota'} (mínimo possível ≈ ${dur(minPerc)}).`);
      if (it.gps && it.gps.ok && it.gps.km != null && Number(it.gps.km) > C.gpsKm && agoraMs - cheg <= C.gpsJanelaMin * MIN) add('CHECKIN_LONGE', `Chegada registrada em ${hm(cheg)}, mas o GPS (Techis) mostra o veículo a ${Math.round(it.gps.km)} km do CGE agora${it.gps.local ? ' — ' + String(it.gps.local).replace(/\s+/g, ' ').trim() : ''}.`);
      if (deslacre != null && deslacre < cheg - tol) add('DESLACRE_ANTES_CHEGADA', `Deslacre em ${hm(deslacre)}, ${dur((cheg - deslacre) / MIN)} antes da chegada (${hm(cheg)}).`);
      if (deslacre == null && agoraMs - cheg > C.semDeslacreMin * MIN && !(it.scanD && it.scanD.fim && agoraMs - T(it.scanD.fim) > 6 * 3600e3)) add('SEM_DESLACRE', `Chegou em ${hm(cheg)} (${dur((agoraMs - cheg) / MIN)} atrás) e ainda não há deslacre.`);
      if (descB == null && agoraMs - cheg > C.semDescargaMin * MIN) add('SEM_DESCARGA', `Chegou em ${hm(cheg)} (${dur((agoraMs - cheg) / MIN)} atrás) e nenhum bipe de descarga foi feito.`);
    }
    if (cheg != null && origem != null && cheg > origem && km != null && km >= C.percMinKm) {
      const el = (cheg - origem) / MIN, vel = km / (el / 60), plan = Number(it.runtime) > 0 ? Number(it.runtime) : null;
      if (el >= minPerc && (vel > C.velSuspeitaKmh || (plan && el < plan * C.pctPlanMin / 100))) add('CHECKIN_VELOCIDADE', `${origem === saida ? 'Saída' : 'Lacre'} em ${hm(origem)} e chegada em ${hm(cheg)}: ${dur(el)} para ${Math.round(km)} km (${Math.round(vel)} km/h${plan ? '; o plano é ' + dur(plan) + ', ' + Math.round(el / plan * 100) + '%' : ''}). O mais rápido visto na operação é ≈ 72 km/h.`);
    }
    if (cheg != null) { const at = [descB, deslacre].filter((v) => v != null && v >= cheg).sort((a, b) => a - b)[0]; if (at != null && (at - cheg) / MIN > C.gapAtividadeMin) add('CHECKIN_SEM_ATIVIDADE', `Chegada em ${hm(cheg)} e a primeira atividade (descarga/deslacre) só em ${hm(at)}, ${dur((at - cheg) / MIN)} depois.`); }
    if (descB != null) {
      if (cheg != null && descB < cheg - tol) add('DESCARGA_ANTES_CHEGADA', `Primeiro bipe de descarga em ${hm(descB)}, ${dur((cheg - descB) / MIN)} antes da chegada (${hm(cheg)}).`);
      else if (saida != null && descB < saida - tol) add('DESCARGA_ANTES_CHEGADA', `Bipe de descarga em ${hm(descB)} antes da saída real da origem (${hm(saida)}).`);
      else if (saida == null && cheg == null && !it.adep && Number(it.state) < 3) add('DESCARGA_ANTES_CHEGADA', `Bipe de descarga em ${hm(descB)} com a viagem ainda sem saída.`);
      if (carga != null && km != null && km >= C.percMinKm && descB >= carga && (descB - carga) / MIN < minPerc && !(saida != null && descB < saida - tol)) add('DESCARGA_LOGO_APOS_CARGA', `Descarga bipada ${dur((descB - carga) / MIN)} depois do carregamento (${hm(carga)}); o percurso leva no mínimo ≈ ${dur(minPerc)}.`);
    }
    if (saida != null && lacre != null && lacre > saida + tol) add('LACRE_APOS_SAIDA', `Saída em ${hm(saida)} e lacre só em ${hm(lacre)} (${dur((lacre - saida) / MIN)} depois): o veículo saiu antes de lacrar.`);
    // mesmo celular registrou a saída na origem e a chegada no CGE com nomes diferentes (check-in feito por outra pessoa / de outro lugar)
    const e5 = ev.filter((e) => e.t === 5 && e.ph && e.u && naOrig(e)), e6 = ev.filter((e) => e.t === 6 && e.ph && e.u && noBase(e));
    for (const a of e6) { const b = e5.find((x) => String(x.ph) === String(a.ph) && String(x.u).trim().toUpperCase() !== String(a.u).trim().toUpperCase()); if (b) { add('CELULAR_COMPARTILHADO', `O mesmo celular (${a.ph}) registrou a saída como "${b.u}" (${hm(T(b.d))}) e a chegada como "${a.u}" (${hm(T(a.d))}).`); break; } }
    if (saidas.length >= 2 && saidas[saidas.length - 1] - saidas[0] > 5 * MIN) add('SAIDA_DUPLICADA', `${saidas.length} saídas registradas: ${saidas.map(hm).join(' e ')}.`);
    if (it.scanD && Number(it.scanD.min) > C.descLongaMin) add('DESCARGA_LONGA', `Descarga com ${dur(it.scanD.min)} entre o primeiro e o último bipe.`);
    if (Number(it.state) === 4 && cheg != null && agoraMs - cheg > C.pendenteHoras * 3600e3 && (it.legC || it.scanC) && Number((it.legC || it.scanC).pend) > 0 && Number((it.legC || it.scanC).pend) >= (Number((it.legC || it.scanC).n) || 0) * C.pendentePct / 100 && it.scanD && Number(it.scanD.n) > 0) add('DESCARGA_PENDENTE', `Viagem concluída há ${dur((agoraMs - cheg) / MIN)} com ${(it.legC || it.scanC).pend} item(ns) carregado(s) e não descarregado(s).`);
    const pdep = T(it.pdep);
    if (saida == null && lacre == null && !it.adep && pdep != null && agoraMs - pdep > C.saidaAtrasoMin * MIN && Number(it.state) < 3 && cheg == null && agoraMs - pdep < 36 * 3600e3 && it.scanC) add('SAIDA_NAO_REGISTRADA', `Saída planejada ${hm(pdep)} (${dur((agoraMs - pdep) / MIN)} atrás); há carregamento bipado e nenhuma saída nem lacre.`);
    if ((saida != null || it.adep) && cheg == null && (!(it.plate || it.plate0) || !it.driver)) add('SEM_PLACA_MOTORISTA', `Viagem em andamento sem ${!(it.plate || it.plate0) ? 'placa' : 'motorista'} no JMS.`);
    return out;
  }

  const quem = (it, a) => {
    const ev = it.ev || [], nomes = (t) => [...new Set(ev.filter((e) => e.t === t && e.u).map((e) => e.u))].join(', ');
    if (a.grupo === 'Check-in') { const c = ev.filter((e) => e.t === 6 && e.u).map((e) => `${e.u}${e.ph ? ' (cel ' + e.ph + ')' : ''}`); const src = it.srcArr || (it.appArr ? 'app do motorista' : ''); return c.length ? `check-in: ${[...new Set(c)].join(', ')}${src ? ' · origem: ' + src : ''}` : (it.driver ? `motorista ${it.driver}` : ''); }
    if (a.regra === 'LACRE_APOS_SAIDA') return nomes(3) ? `lacre: ${nomes(3)}` : '';
    if (a.regra === 'SAIDA_DUPLICADA' || a.regra === 'SAIDA_NAO_REGISTRADA') return nomes(5) ? `saídas: ${nomes(5)}` : '';
    if (a.regra === 'DESLACRE_ANTES_CHEGADA' || a.regra === 'SEM_DESLACRE') return nomes(4) ? `deslacre: ${nomes(4)}` : '';
    if (a.grupo === 'Descarga') return nomes(2) ? `bipe: ${nomes(2)}` : '';
    return '';
  };

  // Perfil de check-in de UMA viagem: pontua a suspeita (0-100) e explica os motivos
  const PESOS = { CHEGADA_ANTES_SAIDA: 60, CHEGADA_ANTES_LACRE: 40, PERCURSO_IMPOSSIVEL: 60, CHECKIN_VELOCIDADE: 30, CHECKIN_LONGE: 50, DESLACRE_ANTES_CHEGADA: 25, CELULAR_COMPARTILHADO: 15, DESCARGA_ANTES_CHEGADA: 10, CHECKIN_SEM_ATIVIDADE: 15, CHEGADA_SEM_SAIDA: 20, SEM_DESCARGA: 10, SEM_DESLACRE: 10 };
  const CLASSES = [[60, 'Confirmado'], [30, 'Provável'], [15, 'Observar'], [0, 'OK']];
  function checkin(it, agoraMs, opc) {
    const C = Object.assign({}, DEF, opc || {}), baseCode = String(C.baseCode || '53102'), ev = it.ev || [], orig = String(it.startCode || '');
    const e6 = ev.filter((e) => e.t === 6 && T(e.d) != null && String(e.c) === baseCode).sort((a, b) => T(a.d) - T(b.d))[0];
    const cheg = T(it.aarr) != null ? T(it.aarr) : (e6 ? T(e6.d) : null);
    if (cheg == null) return null;
    const naOrig = (e) => String(e.c) !== baseCode && (!orig || String(e.c) === orig), noBase = (e) => String(e.c) === baseCode;
    const tp = (t, f) => ev.filter((e) => e.t === t && T(e.d) != null && f(e)).map((e) => T(e.d)).sort((a, b) => a - b);
    const sa = tp(5, naOrig), saida = sa.length ? sa[0] : T(it.adep), l3 = tp(3, naOrig), lacre = l3.length ? l3[0] : T(it.lock);
    const l2 = tp(2, noBase), descB = l2.length ? l2[0] : (it.scanD ? T(it.scanD.ini) : null), l4 = tp(4, noBase), deslacre = l4.length ? l4[0] : T(it.unlock);
    const km = Number(it.km) > 0 ? Number(it.km) : null, plan = Number(it.runtime) > 0 ? Number(it.runtime) : null;
    const ref = saida != null && saida <= cheg + C.tolMin * MIN ? saida : (lacre != null ? lacre : saida);
    const el = ref != null ? (cheg - ref) / MIN : null, vel = el != null && el > 0 && km != null && km >= C.percMinKm ? km / (el / 60) : null;
    const at = [descB, deslacre].filter((v) => v != null && v >= cheg).sort((a, b) => a - b)[0];
    const fa = detectar(it, agoraMs, opc), motivos = [];
    let score = 0; const usados = new Set();
    for (const a of fa) { const w = PESOS[a.regra]; if (w && !usados.has(a.regra)) { usados.add(a.regra); score += w; motivos.push(`${a.nome} (+${w})`); } }
    score = Math.min(100, score);
    const classe = CLASSES.find((c) => score >= c[0])[1];
    const quem = e6 && e6.u ? e6.u : '', cel = e6 && e6.ph ? String(e6.ph) : '';
    const sam = (it.appArr && T(it.appArr) === cheg) ? 'App do motorista' : (it.gpsArr && T(it.gpsArr) === cheg) ? 'GPS' : 'Sistema/manual';
    const diaCheg = String(it.aarr || (e6 && e6.d) || '').slice(0, 10);
    return { id: it.id, dia: diaCheg, rota: it.name || '', origem: it.origin || '', placa: it.plate || '', motorista: it.driver || '', transp: it.carrier || '', km, planMin: plan, chegada: cheg, saida, lacre, descB, deslacre, elapsedMin: el, pctPlano: el != null && plan ? Math.round(el / plan * 100) : null, vel: vel != null ? Math.round(vel) : null, gapAtividadeMin: at != null ? Math.round((at - cheg) / MIN) : null, quem, cel, canal: sam, mesmoCelular: fa.some((a) => a.regra === 'CELULAR_COMPARTILHADO'), score, classe, motivos, regras: fa.map((a) => a.regra) };
  }

  // varre todas as viagens; devolve [{it, id, ...falha, quem}] ordenado por gravidade
  function varrer(items, agoraMs, opc) {
    const r = [];
    for (const it of items || []) for (const a of detectar(it, agoraMs, opc)) r.push(Object.assign({ it, id: it.id, quem: quem(it, a) }, a));
    return r.sort((x, y) => SEV_ORD[x.sev] - SEV_ORD[y.sev] || String(x.id).localeCompare(String(y.id)));
  }
  return { REGRAS, SEV_ORD, SEV_TXT, DEF, T, hm, dur, detectar, quem, varrer, checkin, PESOS, CLASSES };
});
