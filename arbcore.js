'use strict';
/* Arbitragem de avarias: a avaria só é válida se o pacote problemático for registrado em até N horas (padrão 6)
   contadas do deslacre da viagem, do recebimento no SC ou do mais cedo dos dois. Lógica pura (sem rede). */
(function (root) {
  const R = typeof module !== 'undefined' && module.exports ? require('./regcore.js') : root.RegCore;
  const txt = v => (v == null ? '' : String(v).trim());
  const up = v => txt(v).toUpperCase();
  const R_PROBLEMA = /problem|avaria|danific|violad|extravi/i;
  const pad = n => String(n).padStart(2, '0');
  const hm = h => { if (h == null || !isFinite(h)) return ''; const neg = h < 0, a = Math.abs(h) * 60, hh = Math.floor(a / 60), mm = Math.round(a % 60); return (neg ? '-' : '') + hh + 'h' + pad(mm === 60 ? 0 : mm); };
  const horas = (a, b) => (a && b ? (b - a) / 3600000 : null);

  /** hist: bipes da remessa; viagem: {deslacre, actualArrivalTime}; ticket: registro de avaria do JMS (declareTime...) ou null.
      o: { limiteH, inicio: 'deslacre'|'recebimento'|'cedo', fonte: 'bipe'|'ticket'|'cedo', agora } */
  function analisar(rem, hist, carr, viagem, base, o, ticket) {
    o = Object.assign({ limiteH: 6, inicio: 'deslacre', fonte: 'bipe', agora: new Date() }, o || {});
    const noBase = (hist || []).filter(h => up(h.inputDept) === up(base)).sort((a, b) => ((R.parse(a.scanDate) || 0) - (R.parse(b.scanDate) || 0)));
    const recs = noBase.filter(h => /chegada|descarga/i.test(txt(h.scanType)));
    const rec = recs.length ? recs[0] : null;               // 1º bipe de recebimento no SC
    const dRec = rec ? R.parse(rec.scanDate) : null;
    const dDesl = viagem ? R.parse(viagem.deslacre) : null;
    const dCheck = viagem ? R.parse(viagem.actualArrivalTime) : null;
    const probs = noBase.filter(h => R_PROBLEMA.test(txt(h.scanType)));
    const pb = probs.length ? probs[0] : null;               // 1º registro de pacote problemático
    const dBipe = pb ? R.parse(pb.scanDate) : null;
    const dTk = ticket ? R.parse(ticket.declareTime) : null;
    let dReg = null, regFonte = '';
    if (o.fonte === 'ticket') { dReg = dTk; regFonte = dTk ? 'ticket de avaria' : ''; }
    else if (o.fonte === 'cedo') { const c = [[dBipe, 'bipe problemático'], [dTk, 'ticket de avaria']].filter(x => x[0]).sort((a, b) => a[0] - b[0])[0]; if (c) { dReg = c[0]; regFonte = c[1]; } }
    else { dReg = dBipe; regFonte = dBipe ? 'bipe problemático' : ''; }
    let dIni = null, ini = '';
    if (o.inicio === 'recebimento') { dIni = dRec; ini = dRec ? 'recebimento' : ''; }
    else if (o.inicio === 'cedo') { const c = [[dDesl, 'deslacre'], [dRec, 'recebimento']].filter(x => x[0]).sort((a, b) => a[0] - b[0])[0]; if (c) { dIni = c[0]; ini = c[1]; } }
    else { dIni = dDesl || dRec; ini = dDesl ? 'deslacre' : (dRec ? 'recebimento' : ''); }
    const h = horas(dIni, dReg);
    let sit;
    if (!(hist && hist.length)) sit = 'Sem histórico';
    else if (!dIni) sit = 'Sem recebimento/deslacre';
    else if (!dReg) sit = (o.agora - dIni) / 3600000 > o.limiteH ? 'Sem registro e prazo vencido' : 'Sem registro (ainda no prazo)';
    else if (h < 0) sit = 'Registro antes do início (revisar)';
    else if (h <= o.limiteH) sit = 'Válida';
    else sit = 'Inválida (fora do prazo)';
    return {
      remessa: rem, situacao: sit, limite: o.limiteH + 'h',
      recebimento: R.fmt(dRec), deslacre: R.fmt(dDesl), checkin: R.fmt(dCheck), inicioUsado: ini, inicio: R.fmt(dIni),
      registro: R.fmt(dReg), registroFonte: regFonte, tipoRegistro: pb ? txt(pb.scanType) : '', quemRegistrou: pb ? txt(pb.scanEmp) : '',
      nRegistros: probs.length, ticket: ticket ? txt(ticket.workOrderNum) : '', ticketDeclaracao: R.fmt(dTk),
      desdeRecebimento: hm(horas(dRec, dReg)), desdeDeslacre: hm(horas(dDesl, dReg)), tempo: hm(h), excedente: h != null && h > o.limiteH ? hm(h - o.limiteH) : '',
      vencimento: dIni ? R.fmt(new Date(dIni.getTime() + o.limiteH * 3600000)) : '', _h: h
    };
  }
  const ORDEM = ['Válida', 'Inválida (fora do prazo)', 'Sem registro e prazo vencido', 'Sem registro (ainda no prazo)', 'Registro antes do início (revisar)', 'Sem recebimento/deslacre', 'Sem histórico'];
  const API = { analisar, hm, ORDEM, R_PROBLEMA };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.ArbCore = API;
})(typeof self !== 'undefined' ? self : globalThis);
