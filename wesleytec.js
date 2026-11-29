'use strict';
/* ANÁLISES WESLEY: rastreamento do JMS x Techis, veículo a veículo. Só contas (a consulta é a integração do Hub, previsao/techis.js).
   O que é comparado: a hora da parada no CGE registrada no JMS contra a hora que o rastreador registrou na Techis.
   Chegada = parada de destino no CGE; quando a Techis não marca essa parada, o "chegada no destino" dela, que em algumas rotas
   é um ponto de estrada logo antes do CGE (o texto diz qual). Saída = saída da parada de origem no CGE. */
(function (root) {
  const TOL = 15;   // min: a mesma tolerância do módulo
  const CGE = /\bMG CGE\b|VIA VEREADOR JOAQUIM COSTA/i;
  const msT = (s) => { const m = /(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})/.exec(s || ''); return m ? Date.UTC(+m[3], +m[2] - 1, +m[1], +m[4], +m[5]) : null; };
  const msJ = (s) => { const m = /(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(s || ''); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : null; };
  const hora = (ms, ref) => { const d = new Date(ms).toISOString(), r = ref ? new Date(ref).toISOString().slice(0, 10) : ''; return (r && d.slice(0, 10) !== r ? d.slice(8, 10) + '/' + d.slice(5, 7) + ' ' : '') + d.slice(11, 16); };
  const dur = (m) => { const a = Math.abs(m); return a >= 60 ? Math.floor(a / 60) + 'h' + String(a % 60).padStart(2, '0') : a + ' min'; };
  const placa = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const pontas = (nome) => { const p = String(nome || '').toUpperCase().split('-').map((x) => x.trim()).filter(Boolean); return { de: p[0] || '', para: p[p.length - 1] || '' }; };

  /** o que a Techis mostra do trecho que termina (chegada) ou começa (saída) no CGE; entre vários registros vale o do trecho certo */
  function marco(registros, tipo) {
    const chegada = tipo === 'chegada';
    const cand = (registros || []).map((r) => {
      const cps = r.cps || [], rota = pontas(r.rota);
      let quando = null, onde = '', noCge = false;
      if (chegada) {
        const d = cps.filter((p) => msT(p.c) !== null && CGE.test(p.l || '') && p.t !== 'Origem').pop() || (rota.para === 'CGE' ? cps.filter((p) => p.t === 'Destino' && msT(p.c) !== null).pop() : null);
        if (d) { quando = msT(d.c); onde = 'destino no CGE'; noCge = true; }
        else if (rota.para === 'CGE' && msT(r.destino) !== null) {
          quando = msT(r.destino); const p = cps.find((q) => msT(q.c) === quando);
          onde = p ? 'ponto ' + String(p.l).trim() : 'chegada no destino';
        }
      } else {
        const o = cps.find((p) => p.t === 'Origem' && (CGE.test(p.l || '') || rota.de === 'CGE'));
        if (o) { quando = msT(o.s) !== null ? msT(o.s) : null; onde = 'saída da origem no CGE'; noCge = true; }
        if (quando === null && rota.de === 'CGE' && msT(r.inicio) !== null) { quando = msT(r.inicio); onde = 'início da viagem'; }
      }
      const serve = quando !== null || (chegada ? rota.para === 'CGE' : rota.de === 'CGE');
      return { r, quando, onde, noCge, serve };
    });
    return cand.find((c) => c.quando !== null && c.noCge) || cand.find((c) => c.quando !== null) || cand.find((c) => c.serve) || null;
  }

  /** o ponto de estrada mais perto do CGE por onde o GPS passou (ajuda a entender de onde vem a diferença) */
  function pontoAntes(r) {
    const l = ((r && r.cps) || []).filter((p) => p.t === 'Passagem' && msT(p.c) !== null && /CGE|CONTAGEM|IGARAP/i.test(p.l || '') && !CGE.test(p.l || ''));
    return l.length ? l[l.length - 1] : null;
  }

  /**
   * v = { jms: 'AAAA-MM-DD hh:mm:ss', fonte: 'check-in' | 'deslacre' | 'saída', placa }, tec = { erro } | { registros: [...] }
   * devolve { sit: 'ok' | 'diverge' | 'sem', texto, min (JMS − Techis) }
   */
  function comparar(v, tec, tipo) {
    if (!tec) return { sit: 'sem', texto: 'ainda não consultado na Techis' };
    if (tec.erro) return { sit: 'sem', texto: /não encontrada/i.test(tec.erro) ? 'viagem não encontrada na Techis' : 'Techis não respondeu: ' + tec.erro };
    const m = marco(tec.registros, tipo);
    const status = (tec.registros || []).map((r) => r.status).filter(Boolean);
    if (!m || m.quando === null) {
      const st = (m && m.r.status) || status[0] || 'sem situação';
      return { sit: 'sem', texto: `Techis sem o horário de ${tipo === 'chegada' ? 'chegada ao' : 'saída do'} CGE (viagem “${st}” lá${!m ? ', sem trecho ' + (tipo === 'chegada' ? 'que termine' : 'que comece') + ' no CGE' : ''})` };
    }
    const jms = msJ(v.jms);
    if (jms === null) return { sit: 'diverge', texto: `o JMS não tem o horário e a Techis marca ${hora(m.quando)} (${m.onde})`, min: null };
    const min = Math.round((jms - m.quando) / 60000), difs = [];
    const placas = (m.r.placas || []).map(placa).filter(Boolean);
    if (placa(v.placa) && placas.length && !placas.includes(placa(v.placa))) difs.push(`placa: JMS ${v.placa}, Techis ${m.r.placas.filter(Boolean).join(' / ')}`);
    if (Math.abs(min) > TOL) {
      const p = tipo === 'chegada' && m.noCge ? pontoAntes(m.r) : null;
      difs.push(`horário: ${v.fonte} no JMS ${hora(jms)} e Techis ${hora(m.quando, jms)} (${m.onde}); o JMS está ${dur(min)} ${min < 0 ? 'antes' : 'depois'}${p ? `; antes disso o GPS passou em ${String(p.l).trim()} às ${hora(msT(p.c), jms)}` : ''}`);
    }
    if (difs.length) return { sit: 'diverge', texto: difs.join(' · '), min };
    return { sit: 'ok', texto: `OK: Techis ${hora(m.quando, jms)} (${m.onde}), diferença de ${dur(min)}`, min };
  }

  const API = { TOL, comparar, marco };
  if (typeof module === 'object' && module.exports) module.exports = API;
  root.WESLEYTEC = API;
})(typeof window !== 'undefined' ? window : globalThis);
