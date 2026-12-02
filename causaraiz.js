// Motor de CAUSA RAIZ dos prazos (SC→HUB e SC→SC). Lógica pura, sem DOM.
// Recebe linhas normalizadas (atrasadas E no prazo) e responde: foi o veículo que trouxe? o planejamento? o pátio?
// a operação interna? faltou gente? Cada resposta diz se está COMPROVADA pelos horários ou se é só INDÍCIO.
(function (root) {
  'use strict';
  const FAM = {
    transporte: { nome: 'Veículo que trouxe atrasou', curto: 'Veículo de chegada', area: 'Transporte', cor: '#2563EB', nosso: false },
    planejamento: { nome: 'Planejamento da linha / janela', curto: 'Planejamento', area: 'Planejamento de linhas', cor: '#7C4DFF', nosso: false },
    patio: { nome: 'Pátio e descarga demoraram', curto: 'Pátio / descarga', area: 'Descarga e pátio', cor: '#E8930C', nosso: true },
    interno: { nome: 'Chegou a tempo e perdeu a janela dentro do SC', curto: 'Dentro do SC', area: 'Triagem e carregamento', cor: '#C8102E', nosso: true },
    saida: { nome: 'Veículo de saída partiu tarde', curto: 'Veículo de saída', area: 'Saída de veículos', cor: '#0F766E', nosso: true },
    dados: { nome: 'Sem bipe, sem horário ou sem rota', curto: 'Sem dado', area: 'Cadastro e bipagem', cor: '#94A3B8', nosso: false }
  };
  const ORDEM = ['transporte', 'planejamento', 'patio', 'interno', 'saida', 'dados'];
  const DETALHE = {
    VEIC_ATRASADO: 'Veículo chegou depois do corte (estava planejado para antes)',
    VEIC_COMEU_FOLGA: 'Veículo atrasado chegou antes do corte, mas sem tempo para processar (o plano dava tempo)',
    CHEG_APOS_CORTE: 'A chegada planejada já era depois do corte',
    JANELA_CURTA: 'Veículo no horário, mas o plano dava menos tempo que o mínimo que o SC já demonstrou',
    SEM_VIAGEM: 'Não havia viagem de saída ativa para o destino',
    DESLACRE_TARDE: 'Chegou antes do corte, deslacre só depois',
    DESCARGA_TARDE: 'Chegou antes do corte, descarga/bipe terminou depois',
    PERDEU_VIAGEM: 'Descarregado a tempo, bipe de saída depois do corte (viagens saíram sem ele)',
    RETIDO: 'Descarregado a tempo e expedido depois do corte',
    PARADO_24H: 'Parado no SC por mais de 24h',
    SAIDA_ATRASADA: 'Carregado a tempo, caminhão saiu depois do ideal',
    SEM_ROTA: 'Sem rota secundária cadastrada',
    SEM_CHEGADA: 'Sem viagem de chegada nem bipe de entrada',
    SEM_HORARIO: 'Relatório sem horário para medir',
    OUTRA: 'Horários não explicam o atraso'
  };
  const FAM_DE = {
    VEIC_ATRASADO: 'transporte', VEIC_COMEU_FOLGA: 'transporte', CHEG_APOS_CORTE: 'planejamento', JANELA_CURTA: 'planejamento', SEM_VIAGEM: 'planejamento', DESLACRE_TARDE: 'patio', DESCARGA_TARDE: 'patio',
    PERDEU_VIAGEM: 'interno', RETIDO: 'interno', PARADO_24H: 'interno', SAIDA_ATRASADA: 'saida', SEM_ROTA: 'dados', SEM_CHEGADA: 'dados', SEM_HORARIO: 'dados', OUTRA: 'dados'
  };
  // diagnóstico das perdas que são do SC (pátio + dentro do SC)
  const DIAG = {
    PONTUAL: { nome: 'Falha pontual: o resto do mesmo lote saiu no prazo', leitura: 'Falha operacional (volume separado errado, esquecido ou sem bipe). Não é falta de gente: a equipe expediu o restante do mesmo veículo na mesma janela.', cor: '#C8102E' },
    PICO: { nome: 'Lote inteiro atrasou em horário de pico de volume', leitura: 'Indício de capacidade: chegou mais volume que o normal e o lote inteiro ficou para trás.', cor: '#E8930C' },
    NORMAL: { nome: 'Lote inteiro atrasou com volume normal', leitura: 'O volume não explica. Pode ser equipe reduzida ou desorganização do turno: só o quadro de presença separa as duas.', cor: '#7C4DFF' },
    INCONCLUSIVO: { nome: 'Sem grupo para comparar', leitura: 'Poucos pedidos no mesmo veículo e janela, ou os pedidos no prazo não foram lidos.', cor: '#94A3B8' }
  };
  const MIN_LOTE = 5, PONTUAL_ATE = 0.2, PICO_VEZES = 1.3;

  const ts = s => { if (!s) return null; const v = Date.parse(String(s).replace(' ', 'T') + 'Z'); return isNaN(v) ? null : v; };
  const pad = n => (n < 10 ? '0' : '') + n;
  const hm = t => (t == null ? '' : pad(new Date(t).getUTCHours()) + ':' + pad(new Date(t).getUTCMinutes()));
  const dia = t => (t == null ? '' : new Date(t).toISOString().slice(0, 10));
  const dm = d => (d ? d.slice(8, 10) + '/' + d.slice(5, 7) : '—');
  const turno = t => { if (t == null) return '—'; const d = new Date(t), m = d.getUTCHours() * 60 + d.getUTCMinutes(); return m >= 360 && m < 841 ? 'T1' : m >= 841 && m < 1341 ? 'T2' : 'T3'; };
  const dif = (a, b) => (a != null && b != null ? (a - b) / 60000 : null);
  const quantil = (a, q) => { const v = a.filter(x => x != null && isFinite(x)).sort((p, r) => p - r); if (!v.length) return null; const i = (v.length - 1) * q, b = Math.floor(i); return v[b] + ((v[Math.min(b + 1, v.length - 1)] - v[b]) * (i - b)); };
  const mediana = a => quantil(a, 0.5);
  const dur = min => { if (min == null || !isFinite(min)) return '—'; const s = min < 0 ? '-' : '', m = Math.round(Math.abs(min)); return m < 60 ? s + m + 'min' : s + Math.floor(m / 60) + 'h' + pad(m % 60); };
  const nf = v => Number(v || 0).toLocaleString('pt-BR');
  const pc = (n, d) => (d ? (100 * n / d).toFixed(d && n / d < 0.1 ? 1 : 0).replace('.', ',') + '%' : '—');

  // ------------------------------------------------------------------ adaptadores
  const HUB_COD = [[/Sem rota/i, 'SEM_ROTA'], [/Sem viagem de chegada/i, 'SEM_CHEGADA'], [/Sem horário ideal/i, 'SEM_HORARIO'], [/Veículo de chegada atrasado/i, 'VEIC_ATRASADO'], [/Chegada planejada já/i, 'CHEG_APOS_CORTE'],
    [/^Descarga concluída/i, 'DESCARGA_TARDE'], [/Parado no SC/i, 'PARADO_24H'], [/Deslacre da viagem/i, 'DESLACRE_TARDE'], [/Retenção no SC/i, 'RETIDO']];
  /** every = JMSX.analyze(...).every */
  function deHub(every) {
    return (every || []).map(x => {
      const r = x.r, T = r._t || {}, c = x.c;
      const achou = HUB_COD.find(([re]) => re.test(c.causa));
      return {
        id: r.waybillNo || '', pk: 1, st: c.st, cod: c.st === 'ok' ? '' : (achou ? achou[1] : 'OUTRA'), diaOp: x.day,
        corte: ts(r.bulkTime), plan: ts(r.plannedArrivalTime), cheg: ts(T.checkin) != null ? ts(T.checkin) : ts(r.actualArrivalTime), deslacre: ts(T.deslacre),
        pronto: ts(r.arrivalScanTime) != null ? ts(r.arrivalScanTime) : ts(r.systemArrivalTime), bipeSaida: null, saida: ts(r.dispatchTime),
        saidaOrigem: ts(T.realSaida), saidaOrigemPlan: ts(T.planSaida), fase: c.faseVeiculo || '',
        viagemCheg: String(r.arrivalShipmentNo || '').trim(), rotaCheg: T.linha || r.arrivalShipmentName || '', origem: r.lastCenterName || '', destino: r.sendNextStation || '', viagemSaida: String(r.sendPackageCode || ''), perdidas: 0, just: ''
      };
    });
  }
  const SC_COD = { SEM_HORARIO: 'SEM_HORARIO', VEIC_ATRASADO: 'VEIC_ATRASADO', CHEG_APOS_CORTE: 'CHEG_APOS_CORTE', DESCARGA_TARDE: 'DESCARGA_TARDE', RETIDA_PERDEU_VIAGEM: 'PERDEU_VIAGEM', RETIDA_SEM_VIAGEM: 'SEM_VIAGEM', SAIDA_ATRASADA: 'SAIDA_ATRASADA', OUTRA: 'OUTRA' };
  /** A = SCSC.analisar(regs, trips); regs = todas as linhas lidas; trips = o mesmo cruzamento */
  function deScsc(A, regs, trips) {
    const por = new Map(A.linhas.map(l => [l.r, l.c]));
    return (regs || []).map(r => {
      const c = por.get(r), s = String(r.arrivalTimely || '');
      const st = c ? 'fora' : (/Sem rota/i.test(s) ? 'sr' : 'ok');
      const id = String(r.arriveShipmentNo || '').trim().toUpperCase();
      const ar = (trips && trips.chegada && trips.chegada.get(id)) || null, bruto = (trips && trips.porId && trips.porId.get(id)) || null;
      let cod = st === 'sr' ? 'SEM_ROTA' : c ? (SC_COD[c.causa.cod] || 'OUTRA') : '';
      // sem a lista das viagens de saída não dá para afirmar que não havia viagem
      if (cod === 'SEM_VIAGEM' && !(trips && trips.saida && trips.saida.length)) cod = 'RETIDO';
      if (cod === 'DESCARGA_TARDE' && c.desl != null && c.ideal != null && c.desl > c.ideal) cod = 'DESLACRE_TARDE';
      const vs = (ar && ar.actualDepartureTime) ? ar : bruto;
      const sPlan = vs ? ts(vs.plannedDepartureTime) : null, sReal = vs ? ts(vs.actualDepartureTime) : null;
      const plan = ts(r.plannedArrivalTime), cheg = c ? c.real : ts(r.actualArrivalTime);
      let fase = '';
      if (cod === 'VEIC_ATRASADO' && sPlan != null && sReal != null && cheg != null && plan != null) {
        const sai = (sReal - sPlan) / 60000, extra = ((cheg - sReal) - (plan - sPlan)) / 60000;
        fase = sai > 30 && extra <= 30 ? 'Saiu atrasado da origem' : extra > 30 && sai <= 30 ? 'Atraso no trânsito' : sai > 30 ? 'Saída atrasada + trânsito' : 'Sem fase clara';
      }
      return {
        id: String(r.billCode || ''), pk: Number(r.packageNumber) > 0 ? Number(r.packageNumber) : 1, st, cod, diaOp: dia(ts(r.startTime)),
        corte: ts(r.startTime), plan, cheg, deslacre: c ? c.desl : (ar ? ts(ar.deslacre) : null), pronto: ts(r.arrivalScanTime), bipeSaida: ts(r.sendTime), saida: ts(r.actualDispatchTime),
        saidaOrigem: sReal, saidaOrigemPlan: sPlan, fase,
        viagemCheg: String(r.arriveShipmentNo || '').trim(), rotaCheg: (ar && ar.shipmentName) || '', origem: r.lastName || '', destino: r.nextStation || '', viagemSaida: String(r.sendShipmentNo || ''),
        perdidas: c && c.perdidas ? c.perdidas.length : 0, just: c ? c.just : ''
      };
    });
  }

  // ------------------------------------------------------------------ análise
  function agrupar(itens, chave) {
    const m = new Map();
    itens.forEach(x => { const k = chave(x); if (!k) return; let g = m.get(k); if (!g) { g = { chave: k, n: 0, itens: [] }; m.set(k, g); } g.n++; g.itens.push(x); });
    return Array.from(m.values()).sort((a, b) => b.n - a.n);
  }
  const contar = (itens, f) => { const o = {}; itens.forEach(x => { const k = f(x); if (k) o[k] = (o[k] || 0) + 1; }); return o; };
  const maior = o => Object.keys(o).sort((a, b) => o[b] - o[a])[0] || '';

  /**
   * opt: { tolMin: 30, unidade: 'pedidos'|'remessas', quadro: { 'AAAA-MM-DD|T1': {previsto, presente} } }
   */
  function analisar(linhas, opt) {
    opt = opt || {};
    const tol = opt.tolMin != null ? opt.tolMin : 30, un = opt.unidade || 'pedidos', quadro = opt.quadro || {};
    const todas = (linhas || []).map(x => Object.assign({}, x));
    const ok = todas.filter(x => x.st === 'ok'), atras = todas.filter(x => x.st !== 'ok');
    const temOk = ok.length > 0;

    // 0) "a chegada planejada já era depois do corte" só vale quando o plano é de fato depois do corte; os relatórios também
    // caem nessa regra quando o plano era antes do corte (veículo dentro da tolerância, ou bipe do sistema depois do corte)
    atras.forEach(x => {
      if (x.cod !== 'CHEG_APOS_CORTE' || x.corte == null || (x.plan != null && x.plan > x.corte)) return;
      x.codOriginal = x.cod;
      if (x.cheg != null && x.cheg <= x.corte) x.cod = x.deslacre != null && x.deslacre > x.corte ? 'DESLACRE_TARDE' : (x.pronto != null && x.pronto <= x.corte ? 'RETIDO' : 'DESCARGA_TARDE');
      else if (x.plan != null && x.cheg != null) x.cod = dif(x.cheg, x.plan) > tol ? 'VEIC_ATRASADO' : 'JANELA_CURTA';
      else x.cod = 'SEM_HORARIO';
    });

    // 1) janela curta: menor tempo chegada→expedição que o SC já demonstrou (10% mais rápidos do que saiu no prazo)
    const tempos = ok.map(x => dif(x.saida, x.cheg)).filter(v => v != null && v > 0);
    const minimo = tempos.length >= 30 ? quantil(tempos, 0.1) : null;
    // veículo atrasado: se o plano dava o tempo mínimo e o atraso tirou esse tempo, a perda é do transporte (mesmo chegando antes do corte);
    // se mesmo atrasado ainda sobrou o mínimo, a perda é de dentro do SC
    atras.forEach(x => {
      if (minimo == null || x.cheg == null || x.plan == null || x.corte == null || x.cheg > x.corte) return;
      const interna = ['RETIDO', 'PERDEU_VIAGEM', 'DESCARGA_TARDE', 'DESLACRE_TARDE'].includes(x.cod);
      if (!interna && x.cod !== 'VEIC_ATRASADO') return;
      const atraso = dif(x.cheg, x.plan), sobrou = dif(x.corte, x.cheg), dava = dif(x.corte, x.plan);
      if (atraso > tol && sobrou < minimo && dava >= minimo) { x.codOriginal = x.cod; x.cod = 'VEIC_COMEU_FOLGA'; }
      else if (x.cod === 'VEIC_ATRASADO' && sobrou >= minimo) { x.codOriginal = x.cod; x.cod = x.pronto != null && x.pronto > x.corte ? 'DESCARGA_TARDE' : 'RETIDO'; }
    });
    atras.forEach(x => {
      if (minimo == null || !['RETIDO', 'PERDEU_VIAGEM', 'DESCARGA_TARDE', 'DESLACRE_TARDE'].includes(x.cod)) return;
      const folga = dif(x.corte, x.plan), atrasoCheg = dif(x.cheg, x.plan);
      if (folga != null && atrasoCheg != null && atrasoCheg <= tol && folga >= 0 && folga < minimo) { x.codOriginal = x.cod; x.cod = 'JANELA_CURTA'; }
    });
    atras.forEach(x => { x.fam = FAM_DE[x.cod] || 'dados'; });

    // 2) pico de volume: o que ficou pronto em cada bloco de 3h, comparado com o bloco típico
    const bloco = t => (t == null ? null : Math.floor(t / 10800000));
    const vol = new Map();
    todas.forEach(x => { const b = bloco(x.pronto != null ? x.pronto : x.cheg); if (b != null) vol.set(b, (vol.get(b) || 0) + 1); });
    const tipico = mediana(Array.from(vol.values()));
    const lote = x => (x.viagemCheg && x.corte != null ? x.viagemCheg + '|' + x.corte : '');
    const grupos = new Map();
    todas.forEach(x => { const k = lote(x); if (!k) return; let g = grupos.get(k); if (!g) { g = { n: 0, ok: 0, nosso: 0 }; grupos.set(k, g); } if (x.st === 'ok') { g.ok++; g.n++; } else if (x.fam === 'patio' || x.fam === 'interno') { g.nosso++; g.n++; } });
    atras.forEach(x => {
      if (x.fam !== 'patio' && x.fam !== 'interno') return;
      const g = grupos.get(lote(x));
      const b = bloco(x.pronto != null ? x.pronto : x.cheg), v = b == null ? null : vol.get(b);
      x.volumeVezes = v != null && tipico ? v / tipico : null;
      if (!temOk || !g || g.n < MIN_LOTE) x.diag = 'INCONCLUSIVO';
      else { x.loteTotal = g.n; x.loteAtraso = g.nosso; x.diag = g.nosso / g.n <= PONTUAL_ATE ? 'PONTUAL' : (x.volumeVezes != null && x.volumeVezes >= PICO_VEZES ? 'PICO' : 'NORMAL'); }
    });
    atras.forEach(x => { x.turnoResp = turno(x.fam === 'transporte' || x.fam === 'planejamento' ? x.cheg : x.fam === 'saida' ? x.saida : (x.corte != null ? x.corte : x.saida)); });

    const tot = todas.length, nA = atras.length;
    const familias = ORDEM.map(f => {
      const it = atras.filter(x => x.fam === f);
      return { id: f, nome: FAM[f].nome, curto: FAM[f].curto, area: FAM[f].area, cor: FAM[f].cor, n: it.length, pk: it.reduce((s, x) => s + x.pk, 0), parte: nA ? it.length / nA : 0,
        detalhes: Object.entries(contar(it, x => x.cod)).sort((a, b) => b[1] - a[1]).map(([cod, n]) => ({ cod, nome: DETALHE[cod] || cod, n })) };
    });
    const nDe = f => familias.find(x => x.id === f).n;
    const nCod = c => atras.filter(x => x.cod === c).length;

    // 3) quem ofende
    const resumoViagem = g => {
      const f = g.itens[0];
      return { id: g.chave, rota: f.rotaCheg, origem: f.origem, n: g.n, atrasoCheg: dif(f.cheg, f.plan), saidaOrigem: dif(f.saidaOrigem, f.saidaOrigemPlan), fase: maior(contar(g.itens, x => x.fase)), fam: maior(contar(g.itens, x => x.fam)), cheg: f.cheg, plan: f.plan };
    };
    const viagensAtraso = agrupar(atras.filter(x => x.fam === 'transporte'), x => x.viagemCheg).map(resumoViagem);
    const ofensores = {
      viagensAtraso,
      rotas: agrupar(atras.filter(x => x.fam !== 'dados'), x => x.rotaCheg || x.origem).map(g => ({ id: g.chave, n: g.n, fam: maior(contar(g.itens, x => x.fam)) })),
      destinos: agrupar(atras.filter(x => x.fam !== 'dados'), x => x.destino).map(g => ({ id: g.chave, n: g.n, fam: maior(contar(g.itens, x => x.fam)), total: todas.filter(x => x.destino === g.chave).length })),
      saidas: agrupar(atras.filter(x => x.fam === 'saida'), x => x.viagemSaida || x.destino).map(g => ({ id: g.chave, destino: g.itens[0].destino, n: g.n, saida: g.itens[0].saida, corte: g.itens[0].corte }))
    };

    // 4) janelas (dia x horário de corte)
    const janelas = agrupar(todas.filter(x => x.corte != null), x => dia(x.corte) + '|' + hm(x.corte)).map(g => {
      const a = g.itens.filter(x => x.st !== 'ok'), fs = contar(a, x => x.fam);
      return { dia: g.chave.slice(0, 10), hora: g.chave.slice(11), total: g.n, atrasados: a.length, taxa: g.n ? a.length / g.n : 0, fam: maior(fs), fams: fs,
        destinos: Object.entries(contar(a, x => x.destino)).sort((p, q) => q[1] - p[1]).slice(0, 4), viagens: Object.entries(contar(a.filter(x => x.fam === 'transporte'), x => x.viagemCheg)).sort((p, q) => q[1] - p[1]).slice(0, 4) };
    }).sort((a, b) => a.dia.localeCompare(b.dia) || a.hora.localeCompare(b.hora));

    // 5) onde o tempo se perde: mediana por etapa, atrasados x no prazo
    const ETAPAS = [
      ['Chegada em relação ao planejado', x => dif(x.cheg, x.plan)],
      ['Check-in → deslacre', x => dif(x.deslacre, x.cheg)],
      ['Chegada → descarga bipada', x => dif(x.pronto, x.cheg)],
      ['Descarga → expedição', x => dif(x.bipeSaida != null ? x.bipeSaida : x.saida, x.pronto)],
      ['Bipe de saída → caminhão sair', x => dif(x.saida, x.bipeSaida)],
      ['Folga entre descarga e corte', x => dif(x.corte, x.pronto)]
    ];
    const comAtraso = atras.filter(x => x.st === 'fora');
    const etapas = ETAPAS.map(([nome, f]) => ({ nome, atrasados: mediana(comAtraso.map(f)), noPrazo: mediana(ok.map(f)), nA: comAtraso.map(f).filter(v => v != null).length, nOk: ok.map(f).filter(v => v != null).length }));

    // 6) hora a hora: chegou, expediu, atrasou
    const horas = Array.from({ length: 24 }, (_, h) => ({ h, chegou: 0, expediu: 0, atrasou: 0 }));
    todas.forEach(x => {
      if (x.pronto != null) horas[new Date(x.pronto).getUTCHours()].chegou++;
      if (x.saida != null) horas[new Date(x.saida).getUTCHours()].expediu++;
      if (x.st !== 'ok' && x.corte != null) horas[new Date(x.corte).getUTCHours()].atrasou++;
    });
    const turnos = ['T1', 'T2', 'T3'].map(t => { const it = atras.filter(x => x.turnoResp === t); return { turno: t, n: it.length, fams: contar(it, x => x.fam), diags: contar(it, x => x.diag) }; });

    // 7) diagnóstico operacional + quadro de pessoas
    const doSC = atras.filter(x => x.fam === 'patio' || x.fam === 'interno');
    const diags = ['PONTUAL', 'PICO', 'NORMAL', 'INCONCLUSIVO'].map(k => ({ id: k, nome: DIAG[k].nome, leitura: DIAG[k].leitura, cor: DIAG[k].cor, n: doSC.filter(x => x.diag === k).length }));
    const nDiag = k => diags.find(d => d.id === k).n;
    const lotes = doSC.filter(x => x.diag === 'PICO' || x.diag === 'NORMAL');
    const celulas = agrupar(lotes, x => dia(x.corte) + '|' + x.turnoResp).map(g => {
      const q = quadro[g.chave] || {}, prev = Number(q.previsto) || 0, pres = q.presente === '' || q.presente == null ? null : Number(q.presente);
      const info = prev > 0 && pres != null && isFinite(pres);
      return { chave: g.chave, dia: g.chave.slice(0, 10), turno: g.chave.slice(11), n: g.n, pico: g.itens.filter(x => x.diag === 'PICO').length, previsto: prev || '', presente: pres == null ? '' : pres, informado: info, falta: info ? pres < prev * 0.95 : null };
    });
    const loteInfo = celulas.filter(c => c.informado), comFalta = loteInfo.filter(c => c.falta).reduce((s, c) => s + c.n, 0), semFalta = loteInfo.filter(c => !c.falta).reduce((s, c) => s + c.n, 0);
    const semInfo = lotes.length - comFalta - semFalta;

    // 8) as quatro perguntas
    const perguntas = [];
    const nT = nDe('transporte');
    const fases = contar(atras.filter(x => x.fam === 'transporte'), x => x.fase);
    const grau = p => (p >= 0.4 ? 'SIM' : p >= 0.15 ? 'EM PARTE' : p > 0 ? 'POUCO' : 'NÃO');
    const semChegada = !atras.some(x => x.plan != null && x.cheg != null);
    perguntas.push({ id: 'veiculo', pergunta: 'Foi atraso do veículo que trouxe os pacotes?', resposta: semChegada ? 'SEM DADO' : grau(nA ? nT / nA : 0), n: nT, parte: nA ? nT / nA : 0,
      prova: semChegada ? 'Nenhuma linha atrasada tem chegada planejada e real: ligue o cruzamento com o transporte.' : `${nf(nT)} de ${nf(nA)} ${un} ${un === 'remessas' ? 'atrasadas' : 'atrasados'} (${pc(nT, nA)}) perderam o prazo por atraso do veículo: chegou depois do corte, ou tão atrasado que não sobrou o tempo mínimo para processar. ${nf(viagensAtraso.length)} viagem(ns).${maior(fases) ? ' Fase mais comum: ' + maior(fases).toLowerCase() + '.' : ''}`,
      confianca: 'Comprovado pelos horários' });
    const nPont = nDiag('PONTUAL'), nSaida = nDe('saida'), nOper = nPont + nSaida + semFalta;
    perguntas.push({ id: 'operacao', pergunta: 'Foi falha operacional?', resposta: !temOk && !nSaida ? 'SEM DADO' : grau(nA ? nOper / nA : 0), n: nOper, parte: nA ? nOper / nA : 0,
      prova: `${nf(nPont)} ficaram para trás enquanto o resto do mesmo veículo e janela saiu no prazo; ${nf(nSaida)} foram carregados a tempo e o caminhão saiu tarde${semFalta ? '; ' + nf(semFalta) + ' em turnos com quadro completo' : ''}.` + (!temOk ? ' Os pedidos no prazo não foram lidos, então a falha pontual não pôde ser medida.' : ''),
      confianca: 'Comprovado pelos horários' });
    let rP, provaP, confP;
    if (!lotes.length) { rP = temOk || !doSC.length ? 'SEM SINAL' : 'SEM DADO'; provaP = temOk || !doSC.length ? 'Nenhum lote inteiro ficou para trás por motivo interno: não há sinal de falta de gente no período.' : 'Sem os pedidos no prazo não dá para ver se o lote inteiro atrasou.'; confP = temOk || !doSC.length ? 'Indício' : 'Sem dado'; }
    else if (comFalta + semFalta === 0) { rP = 'NÃO DÁ PARA PROVAR'; provaP = `O JMS não traz quadro de pessoas. ${nf(lotes.length)} ${un} (${pc(lotes.length, nA)}) estão em lotes que atrasaram inteiros (${nf(nDiag('PICO'))} em pico de volume, ${nf(nDiag('NORMAL'))} com volume normal). Informe o quadro por turno abaixo para confirmar ou descartar.`; confP = 'Indício'; }
    else { rP = comFalta > semFalta ? (semInfo > comFalta ? 'EM PARTE' : 'SIM') : comFalta ? 'EM PARTE' : (semInfo > semFalta ? 'NÃO NOS TURNOS INFORMADOS' : 'NÃO'); provaP = `Pelo quadro informado: ${nf(comFalta)} ${un} atrasaram em turno com menos gente que o previsto e ${nf(semFalta)} em turno com quadro completo.${semInfo ? ' ' + nf(semInfo) + ' em turnos sem quadro informado.' : ''}`; confP = 'Confirmado pelo quadro informado'; }
    perguntas.push({ id: 'pessoas', pergunta: 'Foi falta de pessoas?', resposta: rP, n: comFalta, parte: nA ? comFalta / nA : 0, prova: provaP, confianca: confP });
    const nPl = nDe('planejamento');
    perguntas.push({ id: 'planejamento', pergunta: 'Foi planejamento de linha ou janela?', resposta: grau(nA ? nPl / nA : 0), n: nPl, parte: nA ? nPl / nA : 0,
      prova: `${nf(nCod('CHEG_APOS_CORTE'))} com chegada planejada já depois do corte; ${nf(nCod('JANELA_CURTA'))} com janela curta demais${minimo != null ? ' (o SC precisa de pelo menos ' + dur(minimo) + ' da chegada até expedir)' : ''}; ${nf(nCod('SEM_VIAGEM'))} sem viagem de saída.`,
      confianca: nCod('JANELA_CURTA') ? 'Comprovado, com mínimo medido no período' : 'Comprovado pelos horários' });

    // 9) causa raiz
    const rank = familias.filter(f => f.n && f.id !== 'dados').sort((a, b) => b.n - a.n);
    const top = rank[0] || familias.find(f => f.id === 'dados');
    const raiz = { fam: top.id, titulo: nA ? top.nome : 'Nenhum atraso no período', n: top.n, parte: top.parte, cor: top.cor, area: top.area, cadeia: [], confianca: 'Comprovado pelos horários' };
    if (nA) {
      raiz.cadeia.push(`${nf(nA)} ${un} perderam o prazo (${pc(nA, tot)} do que foi lido).`);
      raiz.cadeia.push(`A maior parte, ${nf(top.n)} (${pc(top.n, nA)}), está em: ${top.nome.toLowerCase()}.`);
      if (top.detalhes[0]) raiz.cadeia.push(`Dentro disso o que mais pesa é: ${top.detalhes[0].nome.toLowerCase()} (${nf(top.detalhes[0].n)}).`);
      if (top.id === 'transporte') {
        if (maior(fases)) raiz.cadeia.push(`Onde o veículo perdeu o tempo: ${maior(fases).toLowerCase()} (${nf(fases[maior(fases)])} ${un}).`);
        if (viagensAtraso[0]) raiz.cadeia.push(`Maior ofensor: viagem ${viagensAtraso[0].id}${viagensAtraso[0].rota ? ' (' + viagensAtraso[0].rota + ')' : ''}, chegou ${dur(viagensAtraso[0].atrasoCheg)} depois do plano e levou ${nf(viagensAtraso[0].n)} ${un} ao atraso.`);
      } else if (top.id === 'patio' || top.id === 'interno') {
        const d = diags.filter(x => x.n && x.id !== 'INCONCLUSIVO').sort((a, b) => b.n - a.n)[0];
        if (d) { raiz.cadeia.push(`Padrão do lote: ${d.nome.toLowerCase()} (${nf(d.n)}). ${d.leitura}`); if (d.id !== 'PONTUAL' && !(comFalta + semFalta)) raiz.confianca = 'Local comprovado; motivo (gente x organização) é indício'; }
        else raiz.confianca = 'Local comprovado; motivo não pôde ser medido';
      } else if (top.id === 'saida' && ofensores.saidas[0]) raiz.cadeia.push(`Maior ofensor: saída ${ofensores.saidas[0].id} para ${ofensores.saidas[0].destino}, com ${nf(ofensores.saidas[0].n)} ${un}.`);
      else if (top.id === 'planejamento' && ofensores.destinos.length) { const d = agrupar(atras.filter(x => x.fam === 'planejamento'), x => x.destino)[0]; if (d) raiz.cadeia.push(`Destino mais atingido pelo plano: ${d.chave} (${nf(d.n)} ${un}).`); }
      const pior = janelas.filter(j => j.atrasados).sort((a, b) => b.atrasados - a.atrasados)[0];
      if (pior) raiz.cadeia.push(`Janela que mais perdeu: corte de ${dm(pior.dia)} às ${pior.hora}, ${nf(pior.atrasados)} de ${nf(pior.total)} ${un} (${pc(pior.atrasados, pior.total)}).`);
      if (nDe('dados') / nA >= 0.2) raiz.cadeia.push(`Atenção: ${pc(nDe('dados'), nA)} dos atrasados não têm dado para explicar; corrigir isso muda o quadro.`);
    }

    // 10) plano de ação, do maior impacto para o menor
    const acoes = [];
    const add = (n, fam, oque, onde, quem) => { if (n > 0) acoes.push({ n, parte: nA ? n / nA : 0, fam, cor: FAM[fam].cor, oque, onde, quem }); };
    const lista = (a, f) => a.slice(0, 3).map(f).join('; ');
    add(nT, 'transporte', 'Cobrar o transporte nas viagens que chegaram depois do corte e tratar a fase onde o tempo se perdeu.', lista(viagensAtraso, v => `${v.id} ${v.rota || v.origem} (${nf(v.n)}, +${dur(v.atrasoCheg)})`), 'Transporte');
    add(nCod('CHEG_APOS_CORTE') + nCod('JANELA_CURTA'), 'planejamento', 'Rever horário planejado de chegada ou o horário de corte destas linhas: mesmo no horário não há como cumprir.', lista(agrupar(atras.filter(x => x.cod === 'CHEG_APOS_CORTE' || x.cod === 'JANELA_CURTA'), x => (x.rotaCheg || x.origem) + ' → ' + x.destino), g => `${g.chave} (${nf(g.n)})`), 'Planejamento de linhas');
    add(nCod('SEM_VIAGEM'), 'planejamento', 'Garantir viagem de saída ativa para os destinos que ficaram sem opção.', lista(agrupar(atras.filter(x => x.cod === 'SEM_VIAGEM'), x => x.destino), g => `${g.chave} (${nf(g.n)})`), 'Planejamento de saída');
    add(nPont, 'interno', 'Tratar o que fica para trás do lote: conferência de piso antes do fechamento da carga e bipe obrigatório.', lista(agrupar(doSC.filter(x => x.diag === 'PONTUAL'), x => x.destino + ' · ' + x.turnoResp), g => `${g.chave} (${nf(g.n)})`), 'Liderança de triagem e carregamento');
    add(nDe('patio') - doSC.filter(x => x.fam === 'patio' && x.diag === 'PONTUAL').length, 'patio', 'Priorizar no pátio o veículo com corte mais próximo (deslacre e doca por horário de corte, não por ordem de chegada).', lista(agrupar(atras.filter(x => x.fam === 'patio'), x => x.viagemCheg), g => `${g.chave} (${nf(g.n)})`), 'Descarga e pátio');
    add(lotes.filter(x => x.fam === 'interno').length, 'interno', 'Lotes inteiros atrasaram dentro do SC: conferir quadro, postos abertos e ordem de processamento nestes turnos.', lista(celulas.slice().sort((a, b) => b.n - a.n), c => `${dm(c.dia)} ${c.turno} (${nf(c.n)})`), 'Liderança do turno');
    add(nSaida, 'saida', 'Liberar o caminhão no horário ideal: acompanhar lacre e saída das linhas abaixo.', lista(ofensores.saidas, s => `${s.id} → ${s.destino} (${nf(s.n)})`), 'Saída de veículos');
    add(nDe('dados'), 'dados', 'Corrigir cadastro de rota e bipes que faltam: sem eles o atraso não tem explicação.', Object.entries(contar(atras.filter(x => x.fam === 'dados'), x => DETALHE[x.cod])).map(([k, n]) => `${k} (${nf(n)})`).join('; '), 'Cadastro e bipagem');
    acoes.sort((a, b) => b.n - a.n);

    return { unidade: un, total: tot, noPrazo: ok.length, atrasados: nA, semRota: atras.filter(x => x.st === 'sr').length, temOk, minimo, volumeTipico: tipico,
      raiz, familias, perguntas, diags, celulas, janelas, etapas, horas, turnos, ofensores, acoes, linhas: atras, todas };
  }

  // ------------------------------------------------------------------ abas da planilha (formato {name,title,head,rows,widths,pct})
  function sheets(R, titulo) {
    const U = R.unidade, S = [];
    const r = [['CAUSA RAIZ', R.raiz.titulo], ['Peso', `${nf(R.raiz.n)} ${U} (${pc(R.raiz.n, R.atrasados)} dos atrasados)`], ['Área', R.raiz.area], ['Certeza', R.raiz.confianca]];
    R.raiz.cadeia.forEach((c, i) => r.push([i === 0 ? 'Como se chega nela' : '', (i + 1) + '. ' + c]));
    R.perguntas.forEach(p => r.push([p.pergunta, `${p.resposta} — ${p.prova} [${p.confianca}]`]));
    S.push({ name: 'Causa raiz', title: titulo + ' · causa raiz', head: ['Ponto', 'Resposta'], widths: [46, 150], rows: r, filter: false });
    S.push({ name: 'Plano de ação', title: titulo + ' · onde agir (maior impacto primeiro)', head: ['Prioridade', 'O que fazer', 'Quem', 'Onde', U[0].toUpperCase() + U.slice(1), '% dos atrasados'], widths: [11, 80, 30, 90, 12, 16], pct: [5], rows: R.acoes.map((a, i) => [i + 1, a.oque, a.quem, a.onde, a.n, a.parte]) });
    const fr = []; R.familias.filter(f => f.n).sort((a, b) => b.n - a.n).forEach(f => f.detalhes.forEach(d => fr.push([f.nome, d.nome, d.n, R.atrasados ? d.n / R.atrasados : 0, f.area])));
    S.push({ name: 'Motivos', title: titulo + ' · motivos', head: ['Grupo', 'Motivo', U, '% dos atrasados', 'Área'], widths: [48, 84, 12, 16, 28], pct: [3], rows: fr });
    S.push({ name: 'Janelas x causa', title: titulo + ' · cada janela de corte', head: ['Dia', 'Corte', 'Total', 'Atrasados', '% atrasado', 'Causa que mais pesa'].concat(ORDEM.map(f => FAM[f].curto), ['Destinos mais atingidos']), widths: [12, 8, 10, 11, 11, 40].concat(ORDEM.map(() => 14), [60]), pct: [4],
      rows: R.janelas.map(j => [dm(j.dia), j.hora, j.total, j.atrasados, j.taxa, j.fam ? FAM[j.fam].nome : '—'].concat(ORDEM.map(f => j.fams[f] || 0), [j.destinos.map(d => `${d[0]} (${d[1]})`).join('; ')])) });
    S.push({ name: 'Diagnóstico operacional', title: titulo + ' · perdas dentro do SC', head: ['Padrão', U, 'O que significa'], widths: [58, 12, 130], rows: R.diags.map(d => [d.nome, d.n, d.leitura]) });
    if (R.celulas.length) S.push({ name: 'Quadro por turno', title: titulo + ' · lotes inteiros atrasados x quadro informado', head: ['Dia', 'Turno', U + ' em lote atrasado', 'Em pico de volume', 'Quadro previsto', 'Presentes', 'Conclusão'], widths: [12, 8, 22, 18, 16, 12, 50],
      rows: R.celulas.slice().sort((a, b) => a.chave.localeCompare(b.chave)).map(c => [dm(c.dia), c.turno, c.n, c.pico, c.previsto, c.presente, !c.informado ? 'Quadro não informado' : c.falta ? 'Faltou gente neste turno' : 'Quadro completo: não foi falta de gente']) });
    S.push({ name: 'Onde o tempo se perde', title: titulo + ' · tempo típico (mediana) por etapa', head: ['Etapa', 'Atrasados', 'No prazo'], widths: [44, 16, 16], rows: R.etapas.map(e => [e.nome, dur(e.atrasados), dur(e.noPrazo)]) });
    return S;
  }

  const API = { FAM, ORDEM, DETALHE, DIAG, deHub, deScsc, analisar, sheets, util: { ts, hm, dia, dm, dur, turno, nf, pc, mediana, quantil } };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.CausaRaiz = API;
})(typeof self !== 'undefined' ? self : globalThis);
