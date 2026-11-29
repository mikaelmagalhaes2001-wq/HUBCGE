'use strict';
/* ESTOQUE DE SACAS COM CHIP (lógica pura, sem tela e sem rede).
   Fonte: JMS "Inventário do armazém SC" (saca de trânsito reciclável com chip) e o detalhe saca por saca.
   O JMS NÃO informa a cor, e a série do chip é a mesma nos destinos do comunicado e nas bases de MG (medido em 27/11/2026):
   por isso o painel não afirma que o estoque é só de sacas vermelhas. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(); else root.ESTOQUE = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const ESTADOS = { 1: 'Em estoque', 2: 'Em circulação', 3: 'Em transferência', 5: 'Aguardando entrada', 8: 'Descartada', 9: 'Perdida', 11: 'Tempo excedido' };
  // mesma unidade escrita de outro jeito no JMS, CONFIRMADA pelo usuário. Só entra nome confirmado: dúvida se pergunta, não se deduz.
  const PARECIDOS = { 'GVR -MG': 'DC GVR 001', 'MTC -MG': 'DC MTC-MG', 'QDF -MG': 'DC QDF 001', 'TFL -MG': 'DC TFL 001', 'CUV -MG': 'DC CUV', 'VAG -MG': 'DC VAG 001', 'EXT -MG': 'DC EXT-MG', 'F NSR-MG': 'DC NSR 001-MG' };
  /** lista da planilha + os nomes do JMS confirmados como a mesma unidade */
  const autorizadasCom = lista => { const s = new Set(lista); for (const [jms, planilha] of Object.entries(PARECIDOS)) if (s.has(planilha)) s.add(jms); return s; };
  const classeDestino = (dest, autorizadas) => (autorizadas.has(dest) ? 'aut' : 'nao');
  // faixas de "há quantos dias a saca não é lida" (limite superior em dias)
  const FAIXAS = [{ id: 'd1', nome: 'até 1 dia', ate: 1 }, { id: 'd3', nome: '2 a 3 dias', ate: 3 }, { id: 'd7', nome: '4 a 7 dias', ate: 7 }, { id: 'd15', nome: '8 a 15 dias', ate: 15 }, { id: 'd30', nome: '16 a 30 dias', ate: 30 }, { id: 'd90', nome: '31 a 90 dias', ate: 90 }, { id: 'mais', nome: 'mais de 90 dias', ate: Infinity }];
  const PARADA_DIAS = 7;
  const txt = v => (v === null || v === undefined || v === 'null' ? '' : String(v).trim());
  const quando = t => { const d = new Date(txt(t).replace(' ', 'T') + '-03:00'); return isNaN(d) ? null : d.getTime(); };
  const faixaDe = dias => (dias === null ? 'mais' : FAIXAS.find(f => dias <= f.ate).id);

  /** registro do JMS → saca compacta; não guarda nenhum nome de pessoa */
  function saca(r, agora) {
    const t = quando(r.scanTime), dias = t === null ? null : Math.max(0, (agora - t) / 864e5);
    return { chip: txt(r.rfid), estado: Number(r.status), lida: txt(r.scanTime), dias, faixa: faixaDe(dias), numero: txt(r.packageCode), destino: txt(r.destNetworkName), bipe: txt(r.scanTypeName), onde: txt(r.scanNetworkName) };
  }
  const contar = (l, f) => { const m = new Map(); for (const x of l) { const k = f(x) || '(sem registro)'; m.set(k, (m.get(k) || 0) + 1); } return Array.from(m.entries()).sort((a, b) => b[1] - a[1]); };
  function porFaixa(l) { const o = FAIXAS.map(f => ({ id: f.id, nome: f.nome, ate: f.ate, n: 0 })); const m = new Map(o.map(x => [x.id, x])); for (const x of l) m.get(x.faixa).n++; return o; }
  function resumoEstado(l) {
    const paradas = l.filter(x => x.dias === null || x.dias > PARADA_DIAS).length;
    return { n: l.length, recentes: l.length - paradas, paradas, faixas: porFaixa(l), destinos: contar(l, x => x.destino), maisNova: l.reduce((m, x) => (x.lida > m ? x.lida : m), ''), maisAntiga: l.reduce((m, x) => (x.lida && (!m || x.lida < m) ? x.lida : m), '') };
  }
  /** consumo de um dia a partir das linhas do relatório de montagem de sacas (sacas.linha) */
  const consumoDoDia = linhas => ({ sacas: linhas.length, comChip: linhas.filter(l => l.chip).length, obrig: linhas.filter(l => l.obrig).length, obrigComChip: linhas.filter(l => l.obrig && l.chip).length });
  /** o que cada saca montada com chip usou: [rfid, hora, destino] (sem nomes de pessoas) */
  const usosDoDia = linhas => linhas.filter(l => l.rfid).map(l => [String(l.rfid).trim(), l.hm, l.dest]);
  /** último ensacamento de cada RFID nos dias lidos: Map rfid -> {quando, dia, hm, dest, autorizada, vezes} */
  function ultimoUso(porDia, autorizadas) {
    const m = new Map();
    for (const dia of Object.keys(porDia || {}).sort()) for (const [rfid, hm, dest] of (porDia[dia] && porDia[dia].usos) || []) {
      const a = m.get(rfid), quando = dia + ' ' + hm;
      if (!a || quando >= a.quando) m.set(rfid, { quando, dia, hm, dest, classe: classeDestino(dest, autorizadas), vezes: (a ? a.vezes : 0) + 1 }); else a.vezes++;
    }
    return m;
  }
  /** liga cada saca da tabela ao último ensacamento pelo RFID */
  function cruzar(sacas, usos) {
    const o = { aut: 0, nao: 0, sem: 0 };
    for (const x of sacas) { const u = usos.get(x.chip) || null; x.uso = u; o[u ? u.classe : 'sem']++; }
    return o;
  }
  /** cada RFID da tabela conta UMA vez, no dia e no destino do ÚLTIMO envio (a saca pode ter passado por outras bases antes) */
  function envios(usos, naTabela, diasLidos) {
    const dias = new Map((diasLidos || []).map(d => [d, { dia: d, aut: 0, nao: 0 }])), destinos = new Map();
    for (const [rfid, u] of usos) {
      if (!naTabela.has(rfid)) continue;
      let d = dias.get(u.dia); if (!d) dias.set(u.dia, d = { dia: u.dia, aut: 0, nao: 0 });
      d[u.classe]++;
      if (u.classe === 'nao') { let x = destinos.get(u.dest); if (!x) destinos.set(u.dest, x = { dest: u.dest, classe: 'nao', n: 0, parecido: PARECIDOS[u.dest] || '' }); x.n++; }
    }
    return { dias: Array.from(dias.values()).sort((a, b) => a.dia.localeCompare(b.dia)), destinos: Array.from(destinos.values()).sort((a, b) => b.n - a.n || a.dest.localeCompare(b.dest)) };
  }
  /** junta no mapa o que veio na leitura incremental; devolve quantas sacas mudaram */
  function mesclar(mapa, novas) {
    let mudou = 0;
    for (const s of novas) { if (!s.chip) continue; const a = mapa.get(s.chip); if (!a || a.estado !== s.estado || a.lida !== s.lida || a.numero !== s.numero) { if (!a || s.lida >= a.lida) { mapa.set(s.chip, s); mudou++; } } }
    return mudou;
  }
  function porEstado(mapa) { const o = {}; for (const e of Object.keys(ESTADOS)) o[e] = []; for (const s of mapa.values()) (o[s.estado] || (o[s.estado] = [])).push(s); return o; }
  /** para onde vão as sacas com chip: quanto do que foi montado seguiu para destino do comunicado de saca vermelha */
  function usoDoChip(porDia) {
    const l = Object.values(porDia || {}), s = k => l.reduce((a, d) => a + (d[k] || 0), 0), comChip = s('comChip'), lista = s('obrigComChip');
    return comChip ? { comChip, lista, fora: comChip - lista, pct: lista / comChip, dias: l.length } : null;
  }
  /** média dos dias com movimento e quantos dias o estoque cobre */
  function cobertura(porDia, estoque, recentes) {
    const dias = Object.keys(porDia || {}).sort().filter(d => porDia[d] && porDia[d].sacas > 0);
    if (!dias.length) return null;
    const media = k => dias.reduce((s, d) => s + porDia[d][k], 0) / dias.length;
    const comChip = media('comChip'), obrig = media('obrig');
    const div = (a, b) => (b > 0 ? a / b : null);
    return { dias, comChip, obrig, rafias: Math.max(0, obrig - media('obrigComChip')), peloConsumo: div(estoque, comChip), recentesPeloConsumo: div(recentes, comChip), recentesPelaNecessidade: div(recentes, obrig) };
  }
  const NUMEROS = { total: 'available', atual: 'stock', transferencia: 'inAllocation', chegando: 'soonArrive', aguardando: 'waitAllocationEnter', perdidas: 'alreadyLose', descartadas: 'alreadyBroken', realocacao: 'waitAllocation', reparo: 'inRepair', esperandoReparo: 'waitRepairEnter', aEmitir: 'waitGrant' };
  function numerosDoResumo(r) { const o = {}; for (const [k, c] of Object.entries(NUMEROS)) o[k] = Number(r && r[c]) || 0; o.armazem = txt(r && r.centerWarehouseName); o.sc = txt(r && r.appertainCenterName); return o; }
  /** histórico de um ponto por dia (a última leitura do dia vale), no máximo 60 dias */
  function guardarHistorico(hist, ponto) { return (hist || []).filter(x => x.dia !== ponto.dia).concat(ponto).sort((a, b) => a.dia.localeCompare(b.dia)).slice(-60); }
  return { ESTADOS, FAIXAS, PARADA_DIAS, saca, porFaixa, resumoEstado, consumoDoDia, usosDoDia, ultimoUso, cruzar, envios, mesclar, porEstado, classeDestino, autorizadasCom, PARECIDOS, usoDoChip, cobertura, numerosDoResumo, guardarHistorico, contar };
});
