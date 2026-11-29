/* Classificação oficial do transporte do JMS, levantada com dados reais (757 viagens do CGE em 30 dias, 14/10–13/11/2026).
   Tudo aqui é regra CONFIRMADA nos dados; o que não foi confirmado fica marcado como tal.

   shipmentState (estado da viagem)
     0 Planejado · 1 Programado · 2 Carregando (volume bipado, sem saída) · 3 Em trânsito (saiu, lacrada, sem chegada)
     4 Concluído (chegou) · 5 Cancelado. Confirmado: estado 3 = 19 de 20 com saída+lacre e nenhuma com chegada;
     estado 4 = 97% com chegada; estado 5 = 97% sem nenhum horário real.
   shipmentType (tipo da viagem)
     2 = Regular (plano regular: transportType 'GX', businessAttribute 1, ID DKG…/DBG…/WFG…, sem overtimeType)
     4 = Extra / hora extra (plano de overtime: transportType 1, businessAttribute 2, ID JBG…, overtimeType preenchido)
     null = só viagens canceladas/rascunho (151 de 154 nulos eram estado 5, 3 eram estado 0).
     As três marcas (tipo, transportType e prefixo do ID) coincidiram em 100% das viagens ativas.
   Parada (tmsShipmentStopVOList.handlingType)
     1 = só carrega (origem) · 2 = só descarrega (destino) · 3 = descarrega E carrega (parada intermediária).
     Viagens que PASSAM pelo CGE têm handlingType 3 nele: recebem e expedem no mesmo hub.
   Posição em relação à base: ENTRA (termina na base), SAI (começa na base), PASSA (a base é parada intermediária).
   Fora do que os dados mostram: o JMS não traz campo "primária/troncal" no módulo de transporte. */
(function (root) {
  'use strict';
  const ESTADOS = {
    0: { nome: 'Planejado', fase: 'PLANEJADO' }, 1: { nome: 'Programado', fase: 'PROGRAMADO' }, 2: { nome: 'Carregando', fase: 'CARREGANDO' },
    3: { nome: 'Em trânsito', fase: 'TRANSITO' }, 4: { nome: 'Concluído', fase: 'CONCLUIDO' }, 5: { nome: 'Cancelado', fase: 'CANCELADO' },
  };
  const estado = (n) => ESTADOS[Number(n)] || { nome: 'Estado ' + n + ' (desconhecido)', fase: 'DESCONHECIDO' };

  // Regular × Extra: o tipo do JMS manda; se faltar, usa as outras duas marcas (que coincidem nos dados reais)
  function tipo(it) {
    const t = it.jtype != null ? Number(it.jtype) : null, id = String(it.id || it.shipmentNo || '').toUpperCase();
    const porId = /^JBG/.test(id) ? 'EXTRA' : /^(DKG|DBG|WFG)/.test(id) ? 'REG' : null;
    const porTr = it.jtrans != null ? (String(it.jtrans).toUpperCase() === 'GX' ? 'REG' : String(it.jtrans) === '1' ? 'EXTRA' : null) : null;
    const porTipo = t === 2 ? 'REG' : t === 4 ? 'EXTRA' : null;
    const cod = porTipo || porId || porTr || 'NA';
    const marcas = [porTipo, porId, porTr].filter(Boolean);
    return { cod, nome: cod === 'REG' ? 'Regular' : cod === 'EXTRA' ? 'Extra' : 'Sem tipo', conflito: new Set(marcas).size > 1, fonte: porTipo ? 'tipo' : porId ? 'ID' : porTr ? 'transporte' : '' };
  }
  const HANDLING = { 1: 'carrega', 2: 'descarrega', 3: 'descarrega e carrega' };
  const handling = (n) => HANDLING[Number(n)] || '';

  // Papel da base na viagem, pelas paradas (ordenadas) ou, sem paradas, pelos códigos de início/fim
  function papel(it, baseCode, stops) {
    const b = String(baseCode);
    if (stops && stops.length) {
      const i = stops.findIndex((s) => String(s.code != null ? s.code : s.networkCode) === b);
      if (i < 0) return 'FORA';
      return i === 0 ? 'SAI' : i === stops.length - 1 ? 'ENTRA' : 'PASSA';
    }
    if (String(it.endCode) === b) return 'ENTRA';
    if (String(it.startCode) === b) return 'SAI';
    return 'FORA';
  }

  // Inconsistências entre campos do JMS (viram avisos de "qualidade dos dados" em ambos os módulos)
  function anomalias(it) {
    const out = [], st = Number(it.state);
    const t = tipo(it);
    if (t.conflito) out.push({ sev: 'warn', m: 'Tipo da viagem diverge entre tipo, ID e transporte no JMS' });
    if (st === 5 && (it.adep || Number(it.qtdLista != null ? it.qtdLista : it.qtd) > 0 || it.lock)) out.push({ sev: 'warn', m: 'Viagem CANCELADA no JMS com movimento (' + (it.adep ? 'já saiu' : 'volume bipado') + '): confirme se foi reemitida' });
    if (st === 4 && !it.aarr && !it.adep) out.push({ sev: 'err', m: 'Concluída no JMS sem saída nem chegada registradas' });
    if (st === 3 && it.aarr) out.push({ sev: 'warn', m: 'Em trânsito no JMS mas já tem chegada registrada' });
    if ((st === 0 || st === 1) && it.adep) out.push({ sev: 'warn', m: 'Estado "' + estado(st).nome + '" no JMS mas já tem saída real' });
    return out;
  }

  const API = { ESTADOS, estado, tipo, handling, papel, anomalias, HANDLING };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.JMSCLASS = API;
})(typeof self !== 'undefined' ? self : this);
