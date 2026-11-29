'use strict';
/* Módulo "Registro inteligente": para cada remessa diz se foi recebida no SC, se a viagem foi deslacrada
   e quanto falta do prazo de 6 h para registrar avaria. O prazo conta do deslacre; sem deslacre, do check-in da viagem.
   Lógica pura (sem rede), usada por registro.js e pelos testes. */
(function (root) {
  const txt = v => (v == null ? '' : String(v).trim());
  const up = v => txt(v).toUpperCase();
  const PRAZO_H = 6;
  function parse(s) {
    s = txt(s); if (!s) return null;
    let m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/);
    if (m) return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
    m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/);
    if (m) return new Date(+m[3], +m[2] - 1, +m[1], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
    const d = new Date(s); return isNaN(d) ? null : d;
  }
  const pad = n => String(n).padStart(2, '0');
  const fmt = d => d ? `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}` : '';
  function restante(ms) {
    const neg = ms < 0, a = Math.abs(ms), h = Math.floor(a / 3600000), m = Math.floor((a % 3600000) / 60000);
    return (neg ? '-' : '') + `${h}h${pad(m)}`;
  }
  // hist: bipes da remessa; carr: {transferCode} do carregamento p/ a base; viagem: {deslacre, actualArrivalTime, shipmentName}
  function analisarRemessa(rem, hist, carr, viagem, base, agora) {
    const noBase = (hist || []).filter(h => up(h.inputDept) === up(base))
      .sort((a, b) => ((parse(a.scanDate) || 0) - (parse(b.scanDate) || 0)));
    const ult = a => (a.length ? a[a.length - 1] : null);
    const cheg = ult(noBase.filter(h => /chegada/i.test(txt(h.scanType))));
    const desc = ult(noBase.filter(h => /descarga/i.test(txt(h.scanType))));
    const rec = cheg || desc;
    const dDesl = viagem ? parse(viagem.deslacre) : null;
    const dCheck = viagem ? parse(viagem.actualArrivalTime) : null;
    const dRec = rec ? parse(rec.scanDate) : null;
    const inicio = dDesl || dCheck || dRec; // mesma prioridade do site de referência: deslacre, check-in, recebimento
    const origem = dDesl ? 'deslacre' : (dCheck ? 'check-in' : (dRec ? 'recebimento' : ''));
    let prazo = '', sit;
    if (inicio) {
      const ms = PRAZO_H * 3600000 - (agora - inicio);
      prazo = restante(ms);
      sit = ms >= 0 ? 'Dentro do prazo' : 'Prazo vencido';
      if (!rec) sit = 'Sem bipe de recebimento';
    } else sit = (hist && hist.length) ? 'Sem viagem para o SC' : 'Sem histórico';
    return {
      remessa: rem, recebido: rec ? 'Sim' : 'Não', bipeRecebimento: rec ? txt(rec.scanDate) : '', operador: rec ? txt(rec.scanEmp) : '',
      idViagem: carr ? txt(carr.transferCode) : '', linha: viagem ? txt(viagem.shipmentName) : '',
      deslacre: dDesl ? fmt(dDesl) : '', checkin: dCheck ? fmt(dCheck) : '', contagem: origem,
      venceEm: inicio ? fmt(new Date(inicio.getTime() + PRAZO_H * 3600000)) : '', prazoRestante: prazo, situacao: sit, ultimoBipe: noBase.length ? `${txt(ult(noBase).scanType)} · ${txt(ult(noBase).scanDate)}` : ''
    };
  }

  // "Expedido, mas não chegou" (N29a): saiu da origem para o SC (carregamento p/ a base) e não tem bipe de chegada/descarga no SC.
  // Descarta quem teve bipe depois em outro local (outra base) ou em outro ID: já seguiu viagem.
  function classificarNaoChegou(rem, hist, carr, viagem, base) {
    const U = up(base);
    const todos = (hist || []).slice().sort((a, b) => ((parse(a.scanDate) || 0) - (parse(b.scanDate) || 0)));
    const noBase = todos.filter(h => up(h.inputDept) === U);
    const carga = todos.filter(h => /carregamento/i.test(txt(h.scanType)) && up(h.upOrNextStation) === U && up(h.inputDept) !== U);
    const c = carga.length ? carga[carga.length - 1] : null;
    const tCarga = c ? parse(c.scanDate) : null;
    const rec = noBase.filter(h => /chegada|descarga/i.test(txt(h.scanType)) && (!tCarga || (parse(h.scanDate) || 0) >= tCarga)).pop() || null;
    const depois = tCarga ? todos.filter(h => (parse(h.scanDate) || 0) > tCarga && up(h.inputDept) !== U && up(h.inputDept) !== up(c.inputDept)) : [];
    const outro = depois.length ? depois[depois.length - 1] : null;
    const dDesl = viagem ? parse(viagem.deslacre) : null;
    let sit;
    if (!todos.length) sit = 'Sem histórico';
    else if (!c) sit = 'Sem carregamento para o SC';
    else if (rec) sit = 'Chegou';
    else if (outro) sit = 'Descartar: bipado depois em outro local';
    else if (dDesl) sit = 'Expedido, mas não chegou (viagem deslacrada)';
    else sit = 'Expedido, mas não chegou';
    return { remessa: rem, situacao: sit, nIdsN29a: sit.startsWith('Expedido'), origem: c ? txt(c.inputDept) : '', idViagem: c ? txt(c.transferCode) : '',
      carregadoEm: c ? txt(c.scanDate) : '', operadorCarga: c ? txt(c.scanEmp) : '', linha: viagem ? txt(viagem.shipmentName) : '',
      deslacre: dDesl ? fmt(dDesl) : '', checkin: viagem && parse(viagem.actualArrivalTime) ? fmt(parse(viagem.actualArrivalTime)) : '',
      chegadaSC: rec ? txt(rec.scanDate) : '', bipeDepois: outro ? `${txt(outro.inputDept)} · ${txt(outro.scanType)} · ${txt(outro.scanDate)}` : '' };
  }
  const API = { classificarNaoChegou, PRAZO_H, parse, fmt, restante, analisarRemessa };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.RegCore = API;
})(typeof self !== 'undefined' ? self : globalThis);
