'use strict';
/* SACAS AO VIVO (lógica pura, sem tela e sem rede): a formação das sacas de HOJE cruzada com a tabela de sacas
   vermelhas (inventário, pela chave RFID) e com as bases autorizadas (nome exato da planilha). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(); else root.SACASVIVO = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const META = 0.95;
  // o que cada saca montada é. A % oficial = com chip ÷ total para base autorizada.
  const TIPOS = {
    rafia: { nome: 'Ráfia em base autorizada', curto: 'RÁFIA em autorizada', alerta: true },
    desvio: { nome: 'Vermelha para base não autorizada', curto: 'VERMELHA fora da lista', alerta: true },
    ok: { nome: 'Chip em base autorizada', curto: 'Certo', alerta: false },
    liberada: { nome: 'Vermelha em unidade confirmada com outro nome (fora da conta da utilização)', curto: 'Vermelha liberada', alerta: false },
    outra: { nome: 'Outras (base não autorizada, sem saca vermelha deste armazém)', curto: 'Outra', alerta: false }
  };
  // autorizada = regra do módulo Utilização de Sacas (é a que faz a %). permitida = pode receber saca vermelha (inclui os nomes confirmados do JMS)
  const tipoDe = (autorizada, rfid, naTabela, permitida) => (autorizada ? (rfid ? 'ok' : 'rafia') : rfid && naTabela ? (permitida ? 'liberada' : 'desvio') : 'outra');

  /**
   * linhas = SACAS.linha() de hoje ({hm, h, dest, saca, rfid, itens, turno}); tabela = Map rfid -> saca do inventário (ou null se ainda não lida)
   */
  function analisar(linhas, tabela, autorizadas, permitidas) {
    const podeVermelha = permitidas || autorizadas;
    const itens = (linhas || []).map(l => {
      const rfid = String(l.rfid || '').trim(), reg = rfid && tabela ? tabela.get(rfid) || null : null, aut = autorizadas.has(l.dest), permitida = podeVermelha.has(l.dest);
      return { fonte: l.fonte === 'inv' ? 'inv' : 'rel', hm: l.hm, h: l.h, turno: l.turno, saca: l.saca, destino: l.dest, itens: l.itens, rfid, autorizada: aut, permitida, vermelha: !!reg, estado: reg ? reg.estado : null, tipo: tipoDe(aut, rfid, !!reg, permitida) };
    }).sort((a, b) => (a.hm < b.hm ? 1 : a.hm > b.hm ? -1 : a.saca < b.saca ? 1 : -1));
    const zero = () => ({ total: 0, ok: 0, rafia: 0, desvio: 0, liberada: 0, outra: 0 });
    const tot = zero(), horas = Array.from({ length: 24 }, (_, h) => Object.assign({ h }, zero())), destinos = new Map();
    for (const x of itens) {
      tot.total++; tot[x.tipo]++;
      if (horas[x.h]) { horas[x.h].total++; horas[x.h][x.tipo]++; }
      let d = destinos.get(x.destino); if (!d) destinos.set(x.destino, d = Object.assign({ destino: x.destino, autorizada: x.autorizada, permitida: x.permitida, vermelhas: 0, ultima: '' }, zero()));
      d.total++; d[x.tipo]++; if (x.vermelha) d.vermelhas++; if (x.hm > d.ultima) d.ultima = x.hm;
    }
    const rel = itens.filter(x => x.fonte === 'rel'), inv = itens.filter(x => x.fonte === 'inv');
    const conta = (l, t) => l.reduce((s, x) => s + (x.tipo === t ? 1 : 0), 0), ultimaDe = l => l.reduce((m, x) => (x.hm > m ? x.hm : m), '');
    const okRel = conta(rel, 'ok'), rafRel = conta(rel, 'rafia'), aut = okRel + rafRel;
    const depois = { total: inv.length, autorizada: conta(inv, 'ok'), liberada: conta(inv, 'liberada'), desvio: conta(inv, 'desvio'), outra: conta(inv, 'outra'), ultima: ultimaDe(inv) };
    return { itens, relatorio: { total: rel.length, ok: okRel, rafia: rafRel, ultima: ultimaDe(rel) }, depois, total: tot.total, ok: tot.ok, rafia: tot.rafia, desvio: tot.desvio, liberada: tot.liberada, outra: tot.outra, autorizadas: aut, pct: aut ? okRel / aut : null,
      faltamParaMeta: aut && okRel / aut < META - 1e-12 ? Math.ceil((META * aut - okRel) / (1 - META) - 1e-9) : 0,
      horas, ultima: itens.length ? itens[0].hm : '', semTabela: !tabela,
      destinos: Array.from(destinos.values()).sort((a, b) => (b.rafia + b.desvio) - (a.rafia + a.desvio) || b.total - a.total || a.destino.localeCompare(b.destino)) };
  }
  /* MONTAGEM PELO INVENTÁRIO. Medido em 27/11/2026: o tipo de bipagem 建包 do inventário é a montagem da saca (mesmo RFID,
     mesmo horário e mesmo destino do relatório em 173 de 173) e chega em minutos, enquanto o relatório parava às 05:29.
     Só enxerga saca COM CHIP: ráfia continua dependendo do relatório. */
  const MONTAGEM = '建包', ENVIO = '发件';
  /** acumula as montagens do dia: o registro do inventário é sobrescrito no envio, então o que já foi visto fica guardado */
  function montagens(guardadas, tabela, dia) {
    const m = new Map(guardadas || []);
    for (const s of tabela ? tabela.values() : []) {
      if (s.bipe !== MONTAGEM || !s.numero || String(s.lida).slice(0, 10) !== dia) continue;
      const hm = String(s.lida).slice(11, 16);
      m.set(s.numero, { hm, h: Number(hm.slice(0, 2)), dest: s.destino, saca: s.numero, rfid: s.chip, itens: null, fonte: 'inv' });
    }
    return m;
  }
  /** junta duas coletas do mesmo dia (tela e motor em segundo plano); nada que já foi visto se perde */
  const unir = (a, b) => { const m = new Map(a || []); for (const [k, v] of b || []) if (!m.has(k) || v.hm > m.get(k).hm) m.set(k, v); return m; };
  /** o relatório vale para o que ele já tem; do inventário entram só as sacas que o relatório ainda não trouxe */
  function juntar(relatorio, doInventario) {
    const tem = new Set((relatorio || []).map(l => l.saca));
    const extra = Array.from(doInventario ? doInventario.values() : []).filter(l => !tem.has(l.saca)).map(l => Object.assign({ turno: l.h >= 6 && l.h < 14 ? 'T1' : l.h >= 14 && l.h < 22 ? 'T2' : 'T3' }, l));
    return (relatorio || []).concat(extra);
  }
  /** sacas com chip já enviadas hoje cuja montagem não foi vista (o envio apagou o horário dela): só para informar */
  function enviadasSemMontagem(tabela, dia, conhecidas) {
    let n = 0; for (const s of tabela ? tabela.values() : []) if (s.bipe === ENVIO && s.numero && String(s.lida).slice(0, 10) === dia && !conhecidas.has(s.numero)) n++;
    return n;
  }
  /** sacas novas desde a leitura anterior (nada é novo na primeira) */
  function novas(antes, itens) { return antes ? itens.filter(x => !antes.has(x.saca)) : []; }
  /** minutos entre a última saca do relatório e agora (relógio HH:MM de Brasília) */
  const atrasoMin = (ultima, agora) => (ultima ? Math.max(0, (Number(agora.slice(0, 2)) * 60 + Number(agora.slice(3, 5))) - (Number(ultima.slice(0, 2)) * 60 + Number(ultima.slice(3, 5)))) : null);
  return { META, TIPOS, tipoDe, montagens, unir, juntar, enviadasSemMontagem, analisar, novas, atrasoMin };
});
