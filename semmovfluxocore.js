'use strict';
/* SemMov · ONDE ESTÁ PARADO, por fluxo de processo (lógica pura, sem tela e sem rede).
   Entrada: o Monitoramento de movimentação do JMS (tudo que está sob responsabilidade do CGE). Não guarda nome de pessoa:
   do operador sai só a FORMA de leitura (balança do sorter, equipamento ou coletor manual). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(); else root.SMFLUXO = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const txt = v => (v === null || v === undefined ? '' : String(v).trim());
  const up = v => txt(v).toUpperCase().replace(/\s+/g, ' ');
  const semPrefixo = v => txt(v).replace(/^[^/]*\//, '');
  const FLUXOS = [
    { id: 'inbound', n: 1, nome: 'A caminho do CGE', longo: 'Expedido pela origem e ainda não recebido no CGE', etapa: 'Etapa 1 · origem → CGE', status: 'Bipe de expedição na origem, próxima parada MG CGE', cor: '#2563EB' },
    { id: 'recebido', n: 2, nome: 'Recebido, aguardando triagem', longo: 'Recebido no CGE e não triado/ensacado', etapa: 'Etapa 2 · no CGE', status: 'Chegadas ao centro', cor: '#E8710A' },
    { id: 'ensacado', n: 3, nome: 'Ensacado, aguardando expedição', longo: 'Ensacado no CGE e não expedido', etapa: 'Etapa 3 · no CGE', status: 'Encomenda inserida em lote', cor: '#0F9D75' },
    { id: 'probint', n: 4, nome: 'Tratativa interna (CGE)', longo: 'Pacote problemático registrado no próprio CGE', etapa: 'Pacote problemático · no CGE', status: 'Pacote problemático registrado no CGE', cor: '#D9A006' },
    { id: 'probext', n: 0, nome: 'Parado fora, tratativa externa', longo: 'Pacote problemático registrado fora do CGE', etapa: 'Externo', status: 'Pacote problemático registrado em outra unidade', cor: '#7C4FD0' },
    { id: 'outro', n: 5, nome: 'Outro status', longo: 'Status que não se encaixa nos outros fluxos', etapa: 'Outros', status: 'diversos', cor: '#5F6E7C' }
  ];
  FLUXOS.forEach(f => { f.rotulo = f.n ? f.n + '. ' + f.nome : f.nome; });    // o externo não é etapa do fluxo: sem número
  const AGING = [1, 2, 3, 4, 5, 6, 7, 10, 14];                       // faixas exclusivas do próprio JMS
  const GRUPOS_IDADE = [{ id: 'a1', nome: '+1 dia', de: 0, ate: 1 }, { id: 'a2', nome: '+2 a +6', de: 2, ate: 6 }, { id: 'a7', nome: '+7 a +13', de: 7, ate: 13 }, { id: 'a14', nome: '+14', de: 14, ate: 9999 }];
  const FORMAS = [{ id: 'sorter', nome: 'Sorter (balanças CGE)' }, { id: 'equip', nome: 'Equipamento CGE' }, { id: 'manual', nome: 'Manual (coletor)' }];
  // turno do ÚLTIMO bipe (mesmos horários do módulo SemMov)
  const TURNOS = [{ id: 'T1', nome: 'T1', janela: '06h às 14h', cor: '#2563EB' }, { id: 'T2', nome: 'T2', janela: '14h às 22h', cor: '#0F9D75' }, { id: 'T3', nome: 'T3', janela: '22h às 06h', cor: '#7C4FD0' }];
  TURNOS.forEach(t => { t.rotulo = t.nome + ' (' + t.janela + ')'; });
  const INTERNOS = ['recebido', 'ensacado', 'probint'];
  const turnoDaHora = h => (h === null ? '' : h >= 6 && h < 14 ? 'T1' : h >= 14 && h < 22 ? 'T2' : 'T3');
  const destinoDe = l => l.proxima || '(sem próxima parada no JMS)';
  const diasDe = s => { const m = /Exceed (\d+) day/i.exec(txt(s)); return m ? +m[1] : null; };
  const formaDe = operador => (/balan/i.test(txt(operador)) ? 'sorter' : /equip/i.test(txt(operador)) ? 'equip' : 'manual');
  const ehSC = nome => /^[A-Z]{2} [A-Z]{3}$/.test(up(nome));           // "SP BRE", "MG CHV"; bases e centros de distribuição têm hífen ou "DC "
  const ondeRegistrado = (nome, base) => (up(nome) === up(base) ? 'cge' : ehSC(nome) ? 'sc' : 'base');

  function fluxoDe(r, base) {
    const op = txt(r.operateType), noCge = up(r.scanName) === up(base);
    if (/problem/i.test(op)) return noCge ? 'probint' : 'probext';
    if (/expedi/i.test(op) && !noCge && up(r.nextStation) === up(base)) return 'inbound';
    if (noCge && /chegada|descarga/i.test(op)) return 'recebido';
    if (noCge && /lote/i.test(op)) return 'ensacado';
    return 'outro';
  }
  /** registro do Monitoramento → linha compacta, sem nome de pessoa */
  function linha(r, base) {
    const f = fluxoDe(r, base), quando = txt(r.operateTime);
    return { pedido: txt(r.billcode), fluxo: f, dias: diasDe(r.overType), onde: txt(r.scanName) || '(sem registro)', proxima: txt(r.nextStation), quando, dia: quando.slice(0, 10), hora: quando.length > 12 ? +quando.slice(11, 13) : null, turno: turnoDaHora(quando.length > 12 ? +quando.slice(11, 13) : null),
      status: semPrefixo(r.operateType), motivo: txt(r.problemName).replace(/\./g, ' ').replace(/\s*[　-鿿]+.*$/, '').trim(), viagem: txt(r.transfercode), forma: f === 'recebido' ? formaDe(r.operateUser) : '', origem: txt(r.orderSourceName),
      registro: ondeRegistrado(r.scanName, base) };
  }
  const grupoIdade = d => { if (d === null) return 'a1'; const g = GRUPOS_IDADE.find(x => d >= x.de && d <= x.ate); return g ? g.id : 'a1'; };
  const velho = l => l.dias !== null && l.dias >= 7;
  function contagem(lista) {
    const o = { total: lista.length, a1: 0, a2: 0, a7: 0, a14: 0, mais7: 0, exatos: {} };
    AGING.forEach(a => { o.exatos[a] = 0; });
    for (const l of lista) { o[grupoIdade(l.dias)]++; if (velho(l)) o.mais7++; if (o.exatos[l.dias] !== undefined) o.exatos[l.dias]++; }
    o.pct7 = o.total ? o.mais7 / o.total : 0;
    return o;
  }
  const agrupar = (lista, f) => { const m = new Map(); for (const l of lista) { const k = f(l); let g = m.get(k); if (!g) m.set(k, g = []); g.push(l); } return m; };
  const porChave = (lista, f) => Array.from(agrupar(lista, f), ([k, l]) => Object.assign({ chave: k }, contagem(l))).sort((a, b) => b.total - a.total);
  /** menor janela de horas seguidas que reúne pelo menos 'alvo' das leituras do dia */
  function janela(horas, alvo) {
    const tot = horas.reduce((a, b) => a + b, 0); if (!tot) return null;
    for (let larg = 1; larg <= 24; larg++) {
      let melhor = null;
      for (let i = 0; i + larg <= 24; i++) { const s = horas.slice(i, i + larg).reduce((a, b) => a + b, 0); if (!melhor || s > melhor.s) melhor = { de: i, ate: i + larg - 1, s }; }
      if (melhor.s >= tot * alvo) return { de: melhor.de, ate: melhor.ate, pct: melhor.s / tot };
    }
    return { de: 0, ate: 23, pct: 1 };
  }

  /** registros do Monitoramento → análise completa */
  function analisar(regs, base) {
    const vistos = new Set(), L = [];
    for (const r of regs || []) { const l = linha(r, base); if (l.pedido && !vistos.has(l.pedido)) { vistos.add(l.pedido); L.push(l); } }
    const de = id => L.filter(l => l.fluxo === id);
    const fluxos = FLUXOS.map(f => Object.assign({}, f, contagem(de(f.id)))).filter(f => f.id !== 'outro' || f.total);
    const total = contagem(L);
    const interna = de('probint'), externa = de('probext');
    // cada pedido entra em um lugar só: dentro do CGE (com a tratativa de problemático), a caminho ou parado fora
    const onde = {
      noCge: L.filter(l => l.fluxo === 'recebido' || l.fluxo === 'ensacado' || l.fluxo === 'probint'),
      caminho: de('inbound'),
      fora: externa,
      outro: de('outro')
    };
    const datas = Array.from(new Set(L.map(l => l.dia).filter(Boolean))).sort();
    // "dia da onda" = o dia de último bipe com mais pedidos entre os três mais recentes
    const recentes = datas.slice(-3), nDia = d => L.filter(l => l.dia === d).length;
    const diaOnda = recentes.slice().sort((a, b) => nDia(b) - nDia(a))[0] || '';
    const horas = {}; ['inbound', 'recebido', 'ensacado'].forEach(id => { const h = new Array(24).fill(0); de(id).filter(l => l.dia === diaOnda && l.hora !== null).forEach(l => { h[l.hora]++; }); horas[id] = h; });
    // por data do último bipe: o geral e só o que está dentro do CGE (as mesmas datas nos dois, para comparar)
    const contarDatas = lista => { const saida = datas.map(d => { const o = { dia: d, total: 0 }; FLUXOS.forEach(f => { o[f.id] = 0; }); return o; }), idx = new Map(saida.map(o => [o.dia, o])); for (const l of lista) { const o = idx.get(l.dia); if (o) { o[l.fluxo]++; o.total++; } } return saida; };
    const porData = contarDatas(L);
    const formas = FORMAS.map(f => Object.assign({}, f, contagem(de('recebido').filter(l => l.forma === f.id))));
    const registros = [{ id: 'sc', nome: 'Outros centros de triagem' }, { id: 'base', nome: 'Bases e centros de distribuição' }].map(r => Object.assign({}, r, contagem(externa.filter(l => l.registro === r.id))));
    const bases = porChave(externa.filter(l => l.registro === 'base'), l => l.onde);
    const porMotivo = lista => porChave(lista, l => l.motivo || '(sem motivo)');
    const motivos = { probint: porMotivo(interna), probext: porMotivo(externa) };
    // cada fluxo interno aberto por turno do último bipe ('interno' = os três juntos)
    const comTurno = lista => TURNOS.map(t => Object.assign({}, t, contagem(lista.filter(l => l.turno === t.id))));
    const datasPorTurno = lista => { const saida = datas.map(d => ({ dia: d, total: 0, T1: 0, T2: 0, T3: 0 })), idx = new Map(saida.map(o => [o.dia, o])); for (const l of lista) { const o = idx.get(l.dia); if (o && l.turno) { o[l.turno]++; o.total++; } } return saida.filter(o => o.total); };
    const turnos = {};
    for (const id of INTERNOS.concat('interno')) {
      const lista = id === 'interno' ? onde.noCge : de(id), porHora = new Array(24).fill(0); lista.forEach(l => { if (l.hora !== null) porHora[l.hora]++; });
      turnos[id] = { lista: comTurno(lista), semHora: lista.filter(l => !l.turno).length, datas: datasPorTurno(lista), horas: porHora };
    }
    // para onde vai o que está ensacado: destino (próxima parada) × tempo parado × turno
    const destinos = Array.from(agrupar(de('ensacado'), destinoDe), ([chave, l]) => Object.assign({ chave, turnos: Object.fromEntries(TURNOS.map(t => [t.id, l.filter(x => x.turno === t.id).length])) }, contagem(l))).sort((a, b) => b.total - a.total || a.chave.localeCompare(b.chave));
    const cruzar = (lista, f) => Array.from(agrupar(lista, f), ([chave, l]) => ({ chave, total: l.length, turnos: Object.fromEntries(TURNOS.map(t => [t.id, l.filter(x => x.turno === t.id).length])), mais7: l.filter(velho).length })).sort((a, b) => b.total - a.total);
    const motivosTurno = cruzar(de('probint'), l => l.motivo || '(sem motivo)');
    const formasTurno = cruzar(de('recebido'), l => l.forma);
    return { turnos, destinos, motivosTurno, formasTurno, base, linhas: L, total, fluxos, onde: { noCge: contagem(onde.noCge), caminho: contagem(onde.caminho), fora: contagem(onde.fora), outro: contagem(onde.outro) }, datas: porData, datasCge: contarDatas(onde.noCge), diaOnda, horas, origens: porChave(de('inbound'), l => l.onde), formas, registros, bases, motivos };
  }
  return { TURNOS, INTERNOS, turnoDaHora, destinoDe, FLUXOS, AGING, GRUPOS_IDADE, FORMAS, diasDe, formaDe, ehSC, fluxoDe, linha, grupoIdade, contagem, porChave, janela, analisar };
});
