// Leitura da OPERAÇÃO do CGE para os módulos de prazo (SC→HUB e SC→SC). SOMENTE LEITURA no JMS.
// Lê os bipes de descarga da base hora a hora (tela "Consulta das bipagens"), uma amostra de 10 min por hora do carregamento e do ensacamento e, para cada veículo que apareceu,
// a chegada e o deslacre. Também pede o TOTAL de bipes de ensacamento e de carregamento de cada hora (uma consulta por hora). Só
// ficam somas, horários e quantidades de coletores: nenhum nome, telefone ou cliente é lido. Da conta do bipe sai SÓ o número
// da balança de rejeito manual (23, 24 ou 25, contas de equipamento "BALANCA CGE NN"), para medir o volume e o ciclo dela.
// Gente não vem do JMS (as contas são compartilhadas). O que o rastreio mostra é o RITMO DE CADA POSTO DE BIPAGEM (coletor, balança ou
// entrada da esteira) enquanto está em atividade: é daí que sai o tempo ideal por pacote.
(function (root) {
  'use strict';
  const URL_BIP = 'https://gw.jtjms-br.com/operatingplatform/scanRecordQuery/listPage';
  const TIPOS = { descarga: '卸车扫描', carga: '装车扫描', ensacamento: '建包扫描' };
  const H = 3600000, M = 60000;
  const ts = s => { if (!s) return null; const v = Date.parse(String(s).replace(' ', 'T') + 'Z'); return isNaN(v) ? null : v; };
  const sql = t => new Date(t).toISOString().slice(0, 19).replace('T', ' ');
  const ehSorter = f => /triagem autom|sorting|分拣/i.test(String(f || ''));
  const dorme = ms => new Promise(r => setTimeout(r, ms));
  // a consulta pela aba do JMS não tem limite próprio: sem resposta em 60 s conta como falha e entra na nova tentativa
  const LIMITE_CONSULTA = 60000;
  function comLimite(promessa) {
    let relogio;
    const estouro = new Promise((_, f) => { relogio = setTimeout(() => f(new TypeError('o JMS não respondeu em ' + LIMITE_CONSULTA / 1000 + ' segundos')), LIMITE_CONSULTA); });
    return Promise.race([promessa, estouro]).finally(() => clearTimeout(relogio));
  }
  const balancaDe = conta => { const m = /BALAN[CÇ]A.*?(\d+)\s*$/i.exec(String(conta || '').trim()), n = m ? Number(m[1]) : 0; return n === 23 || n === 24 || n === 25 ? n : 0; };
  const CICLO_MAX = 120;   // intervalo entre dois bipes da mesma balança acima disto é parada, não ciclo
  // uma LEITURA = um segundo com bipe naquele posto (uma saca lida lança todos os pacotes dela no mesmo segundo).
  // posto-hora que entra na medida: minutos em atividade e leituras mínimas (as amostras têm só 10 minutos por hora)
  const REGRA = { descarga: [10, 20], inducao: [10, 20], rejman: [10, 10], ensacamento: [5, 20], carga: [5, 20] };
  const MIN_POSTOS_HORA = 8;
  /** minutos em atividade de um posto: cada minuto com bipe, mais os buracos de até 2 min (pausa maior que isso não conta como trabalho) */
  function minutosAtivos(tempos) {
    const m = Array.from(new Set(tempos.map(t => Math.floor(t / M)))).sort((a, b) => a - b);
    let n = m.length ? 1 : 0; for (let i = 1; i < m.length; i++) n += m[i] - m[i - 1] <= 2 ? m[i] - m[i - 1] : 1;
    return n;
  }
  /** linhas de UMA hora já filtradas para uma atividade -> ritmo (leituras por hora em atividade) de cada posto que passou da regra */
  function postosDaHora(linhas, chave, regra) {
    const g = new Map();
    for (const x of linhas) {
      const id = chave(x), t = ts(x.q); if (!id || t == null) continue;
      let p = g.get(id); if (!p) g.set(id, (p = { pk: new Set(), t: [] }));
      p.pk.add(x.b || x.q + '|' + p.t.length); p.t.push(t);
    }
    const saida = [];
    for (const [id, p] of g) { const min = minutosAtivos(p.t), leituras = new Set(p.t.map(t => Math.floor(t / 1000))).size; if (min >= regra[0] && leituras >= regra[1]) saida.push({ id, taxa: leituras / min * 60, leituras, pacotes: p.pk.size, min }); }
    return saida;
  }
  /** TEMPO IDEAL = as leituras por hora que 1 em cada 4 postos-hora já sustenta (percentil 75) × os pacotes por leitura de todos os
      postos medidos. "comum" é o posto do meio. Assim uma leitura de saca grande não faz o posto parecer centenas de vezes mais rápido */
  function resumoRitmo(l) {
    const v = l.map(x => x.taxa).sort((a, b) => a - b), q = p => { const i = (v.length - 1) * p, a = Math.floor(i), b = Math.ceil(i); return v[a] + (v[b] - v[a]) * (i - a); };
    const base = { n: v.length, postos: new Set(l.map(x => x.id)).size, pacotes: l.reduce((s, x) => s + x.pacotes, 0), leituras: l.reduce((s, x) => s + x.leituras, 0), minutos: l.reduce((s, x) => s + x.min, 0) };
    base.porLeitura = base.leituras ? base.pacotes / base.leituras : null;
    if (v.length < MIN_POSTOS_HORA || !base.porLeitura) return Object.assign(base, { ideal: null, comum: null, baixo: null, seg: null });
    const k = base.porLeitura;
    return Object.assign(base, { leiturasIdeal: q(0.75), ideal: q(0.75) * k, comum: q(0.5) * k, baixo: q(0.25) * k, seg: 3600 / (q(0.75) * k) });
  }
  async function pool(lista, n, f) {
    let i = 0, erro = null;
    await Promise.all(Array.from({ length: Math.min(n, lista.length) }, async () => { while (i < lista.length && !erro) { const k = i++; try { await f(lista[k], k); } catch (e) { erro = erro || e; } } }));
    if (erro) throw erro;
  }

  async function pagina(C, ctx, tipo, de, ate, p) {
    let ultimo = '';
    for (let t = 0; t < 4; t++) {
      if (t) await dorme([1500, 4000, 9000][t - 1]);
      if (ctx.op.signal && ctx.op.signal.aborted) throw new C.Cancelado('Cancelado');
      try {
        const h = Object.assign({ lang: 'PT', langType: 'PT', timezone: 'GMT-0300', routeName: 'scanQueryConstantlyNew' }, ctx.cab || {}, { authToken: ctx.token, 'Content-Type': 'application/json;charset=UTF-8' });
        const r = await comLimite(ctx.op.fetch(URL_BIP, { method: 'POST', headers: h, signal: ctx.op.signal, body: JSON.stringify({ current: p, size: 100, startDates: de, endDates: ate, scanSite: ctx.base, scanType: TIPOS[tipo], bilNos: [], sendSites: [], reachAddressList: [], querySub: '', countryId: '1' }) }));
        if (r.status === 401 || r.status === 403) throw new C.TokenInvalido('o JMS recusou a sessão');
        if (!r.ok) { ultimo = 'HTTP ' + r.status; continue; }
        const j = await r.json();
        if (j.code !== 1) { if (/token|login|expir|登录/i.test(String(j.msg || ''))) throw new C.TokenInvalido(String(j.msg)); ultimo = 'código ' + j.code + ' ' + (j.msg || ''); continue; }
        return j.data || {};
      } catch (e) { if (e instanceof C.TokenInvalido || e instanceof C.Cancelado) throw e; if (e && e.name === 'AbortError') throw new C.Cancelado('Cancelado'); ultimo = String((e && e.message) || e); }
    }
    throw new Error('bipagens: ' + ultimo);
  }

  /** todas as linhas de uma faixa de horário, já reduzidas ao que interessa (sem dados de pessoas) */
  async function faixa(C, ctx, tipo, de, ate, m) {
    const guardar = regs => { for (const x of regs || []) m.set([x.billNo, x.scanDate, x.inputDate, x.dataSource, x.baGunId, x.transferCode].join('|'), { b: String(x.billNo || ''), q: String(x.scanDate || ''), v: String(x.transferCode || '').trim().toUpperCase(), s: ehSorter(x.dataSource), a: String(x.baGunId || ''), bl: tipo === 'descarga' ? balancaDe(x.scanEmp) : 0, pc: tipo === 'descarga' && balancaDe(x.scanEmp) ? String(x.billNo || '') : '' }); };
    const a = await pagina(C, ctx, tipo, de, ate, 1), n = Number(a.pages) || 0;
    if (n > 3000) throw new Error('mais de 300.000 bipagens numa faixa só');
    guardar(a.records);
    const resto = []; for (let p = 2; p <= n; p++) resto.push(p);
    await pool(resto, 8, async p => guardar((await pagina(C, ctx, tipo, de, ate, p)).records));
    return Number(a.total) || 0;
  }
  // carregamento e ensacamento: amostra fixa (do minuto 25 ao 35) de cada hora, comparável entre as horas
  const AMOSTRA = [25, 35];
  async function hora(C, ctx, tipo, t, inteira) {
    const [a, b] = inteira || tipo === 'descarga' ? [0, 60] : AMOSTRA;
    const m = new Map(), total = await faixa(C, ctx, tipo, sql(t + a * M), sql(t + b * M - 1000), m);
    if (m.size === total) return { linhas: m, total };
    const passo = (b - a) / 6;
    for (let i = 0; i < 6; i++) await faixa(C, ctx, tipo, sql(t + (a + i * passo) * M), sql(t + (a + (i + 1) * passo) * M - 1000), m);   // a paginação pulou: relê em fatias
    return { linhas: m, total };
  }

  /**
   * o: { base:'53102', baseNome:'MG CGE', de, ate (ms, horário do JMS), idsExtra:[viagens citadas no relatório], carga:true, log, progresso(p, msg) }
   */
  async function coletar(C, token, op, o) {
    const ctx = { token, op, base: o.base, cab: (op.aprendidos && op.aprendidos.scan) || null };
    const log = o.log || (() => {}), prog = o.progresso || (() => {});
    const de = Math.floor(o.de / H) * H, ate = Math.ceil(o.ate / H) * H;
    const faixas = []; for (let t = de; t < ate; t += H) faixas.push(t);
    const tipos = o.carga === false ? ['descarga'] : ['descarga', 'carga', 'ensacamento'];
    const horas = faixas.map(t => ({ t, descarga: null, carga: null, ensacamento: null, total: { descarga: null, ensacamento: null, carga: null } }));
    const postos = { descarga: [], inducao: [], rejman: [], ensacamento: [], carga: [] };
    const porFonte = { ensacamento: { linhas: 0, pessoas: 0 }, carga: { linhas: 0, pessoas: 0 } };   // quanto do volume passa por coletor (o resto é a máquina)
    const bipsViagem = new Map(), minutos = new Set(), divergencias = [];
    const pesados = new Set(), ciclos = [];
    let feitas = 0; const total = faixas.length * tipos.length;
    for (const tipo of tipos) {
      for (let i = 0; i < faixas.length; i++) {
        const t = faixas[i];
        prog(0.8 * feitas / total, `Operação: bipes de ${tipo === 'carga' ? 'carregamento' : tipo} · ${sql(t).slice(8, 10)}/${sql(t).slice(5, 7)} ${sql(t).slice(11, 13)}h (${feitas + 1} de ${total} leituras)…`);
        try {
          const r = await hora(C, ctx, tipo, t);
          if (r.linhas.size !== r.total) divergencias.push(`${tipo} ${sql(t).slice(0, 13)}h: lidas ${r.linhas.size} de ${r.total}`);
          const manuais = new Set(), esteira = new Set(); let nSorter = 0;
          for (const x of r.linhas.values()) {
            const q = ts(x.q); if (q == null) continue;
            if (x.s) { nSorter++; if (x.a) esteira.add(x.a); } else if (x.a) manuais.add(x.a);
            if (tipo === 'descarga') {
              minutos.add(Math.floor(q / M));
              if (x.v) { let l = bipsViagem.get(x.v); if (!l) bipsViagem.set(x.v, (l = [])); l.push(Math.floor(q / M)); }
            }
          }
          horas[i][tipo] = { bipes: r.linhas.size, aparelhos: manuais.size, esteira: nSorter, entradasEsteira: esteira.size };
          const linhas = Array.from(r.linhas.values()), deColetor = linhas.filter(x => !x.s);
          if (tipo === 'descarga') {
            // descarga feita por gente = coletor e balanças fora do rejeito (as 23, 24 e 25 são o rejeito manual, medido à parte)
            horas[i].descarga.coletor = deColetor.filter(x => !x.bl).length;
            postos.descarga.push(...postosDaHora(deColetor.filter(x => !x.bl), x => x.a, REGRA.descarga));
            postos.inducao.push(...postosDaHora(linhas.filter(x => x.s), x => x.a, REGRA.inducao));
            postos.rejman.push(...postosDaHora(linhas.filter(x => x.bl), x => 'balanca ' + x.bl, REGRA.rejman));
          } else {
            porFonte[tipo].linhas += linhas.length; porFonte[tipo].pessoas += deColetor.length;
            postos[tipo].push(...postosDaHora(deColetor, x => x.a, REGRA[tipo]).map(p => Object.assign(p, { h: i })));
          }
          if (tipo === 'descarga') {
            horas[i].total.descarga = r.total;
            const porBalanca = new Map(); let novos = 0;
            for (const x of r.linhas.values()) {
              if (!x.bl) continue;
              if (!pesados.has(x.pc)) { pesados.add(x.pc); novos++; }
              const q = ts(x.q); if (q == null) continue;
              let l = porBalanca.get(x.bl); if (!l) porBalanca.set(x.bl, (l = [])); l.push(q);
            }
            for (const l of porBalanca.values()) { l.sort((a, b) => a - b); for (let k = 1; k < l.length; k++) { const s = (l[k] - l[k - 1]) / 1000; if (s > 0 && s <= CICLO_MAX) ciclos.push(s); } }
            horas[i].total.manual = novos;
          }
        } catch (e) {
          if (e instanceof C.TokenInvalido || e instanceof C.Cancelado) throw e;
          divergencias.push(`${tipo} ${sql(t).slice(0, 13)}h não foi lida (${e.message})`);
        }
        feitas++;
      }
    }

    // volume de cada processo na hora inteira: basta o total que o JMS informa na primeira página
    const volumes = [];
    for (const tipo of o.carga === false ? [] : ['ensacamento', 'carga']) for (let i = 0; i < faixas.length; i++) volumes.push([tipo, i]);
    let nVol = 0;
    await pool(volumes, 4, async ([tipo, i]) => {
      const t = faixas[i];
      try { const r = await pagina(C, ctx, tipo, sql(t), sql(t + H - 1000), 1), v = Number(r.total); horas[i].total[tipo] = isFinite(v) ? v : null; }
      catch (e) { if (e instanceof C.TokenInvalido || e instanceof C.Cancelado) throw e; divergencias.push(`volume de ${tipo} ${sql(t).slice(0, 13)}h não foi lido (${e.message})`); }
      prog(0.8 + 0.02 * (++nVol) / volumes.length, `Operação: volume por hora de ensacamento e carregamento (${nVol} de ${volumes.length})…`);
    });

    // sem horas de posto suficientes na amostra: lê as horas de maior volume por inteiro, até conseguir o tempo ideal (no máximo 6)
    const reforco = {};
    for (const tipo of o.carga === false ? [] : ['carga', 'ensacamento']) {
      if (postos[tipo].length >= MIN_POSTOS_HORA) continue;
      const semAmostra = !porFonte[tipo].linhas;
      const maiores = faixas.map((t, i) => [i, horas[i].total[tipo] || 0]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 6);
      for (const [i] of maiores) {
        if (postos[tipo].length >= MIN_POSTOS_HORA) break;
        prog(0.815, `Operação: lendo uma hora inteira de ${tipo === 'carga' ? 'carregamento' : tipo} para medir o tempo ideal…`);
        try {
          const r = await hora(C, ctx, tipo, faixas[i], true), linhas = Array.from(r.linhas.values()), deColetor = linhas.filter(x => !x.s);
          postos[tipo] = postos[tipo].filter(p => p.h !== i).concat(postosDaHora(deColetor, x => x.a, REGRA.descarga).map(p => Object.assign(p, { h: i })));
          if (semAmostra) { porFonte[tipo].linhas += linhas.length; porFonte[tipo].pessoas += deColetor.length; }
          reforco[tipo] = (reforco[tipo] || 0) + 1;
        } catch (e) { if (e instanceof C.TokenInvalido || e instanceof C.Cancelado) throw e; divergencias.push(`reforço de ${tipo} ${sql(faixas[i]).slice(0, 13)}h não foi lido (${e.message})`); }
      }
    }

    // veículos: chegada e deslacre no CGE de cada viagem bipada (e das citadas no relatório)
    const ids = Array.from(new Set(Array.from(bipsViagem.keys()).concat((o.idsExtra || []).map(x => String(x || '').trim().toUpperCase())).filter(Boolean)));
    prog(0.82, `Operação: chegada e deslacre de ${ids.length} veículos…`);
    const info = new Map();
    if (ids.length) {
      const dias = Math.ceil((Date.now() - de) / 86400000) + 6;
      try {
        const v = await C.consultarEmLotes(new C.ViagemApi(token, Object.assign({}, op, { janelaDias: dias })), ids, C.CFG.LOTE_IDS, 'veículos', { log: () => {}, progresso: p => prog(0.82 + 0.06 * p) });
        C.extrairDeslacre(v.regs, o.baseNome).forEach((x, id) => info.set(id, { chegada: ts(x.actualArrivalTime), deslacre: ts(x.deslacre), nome: x.shipmentName, origem: x.sendNetworkName, plan: ts(x.plannedArrivalTime) }));
      } catch (e) { if (e instanceof C.TokenInvalido || e instanceof C.Cancelado) throw e; log('Operação: não consegui a lista de viagens (' + e.message + ').'); }
    }
    // CGE no meio da rota: a chegada e o deslacre estão na parada da rota
    const faltam = ids.filter(i => { const x = info.get(i); return !x || (x.chegada == null && x.deslacre == null); });
    let n = 0, falhasRota = 0; const api = new C.SaidaDetalheApi(token, Object.assign({}, op, { pausa: 0, esperas: [3, 8] }));
    await pool(faltam, 4, async id => {
      try {
        const d = await api.pagina(id, 1), sh = (d && d.shipmentDetail) || {};
        const p = (sh.tmsShipmentStopVOList || []).find(s => String(s.networkCode) === String(o.base));
        if (p) info.set(id, { chegada: ts(p.actualArrivalTime), deslacre: ts(p.unlockTime), nome: sh.shipmentName || '', origem: '', plan: ts(p.plannedArrivalTime) });
      } catch (e) { if (e instanceof C.TokenInvalido || e instanceof C.Cancelado) throw e; falhasRota++; }
      prog(0.88 + 0.11 * (++n) / (faltam.length || 1), `Operação: rota de ${n} de ${faltam.length} veículos…`);
    });
    if (falhasRota) divergencias.push(falhasRota + ' veículo(s) sem rota lida');

    const veiculos = montarVeiculos(ids, info, bipsViagem, de, ate);
    ciclos.sort((a, b) => a - b);
    const cicloBalanca = ciclos.length >= 30 ? { seg: ciclos[ciclos.length >> 1], n: ciclos.length } : null;
    const ritmos = {}; for (const k of Object.keys(postos)) ritmos[k] = resumoRitmo(postos[k]);
    const parteColetor = {}; for (const k of Object.keys(porFonte)) parteColetor[k] = porFonte[k].linhas ? porFonte[k].pessoas / porFonte[k].linhas : null;
    return { de, ate, horas, minutos: Array.from(minutos).sort((a, b) => a - b), veiculos, divergencias, comCarga: tipos.includes('carga'), cicloBalanca, pesados: pesados.size, ritmos, parteColetor, reforco };
  }

  /** início da descarga = 1º bipe da viagem a partir do deslacre (o campo do JMS conta bipes soltos anteriores). fim = 95% bipado */
  function montarVeiculos(ids, info, bipsViagem, de, ate) {
    const saida = [];
    for (const id of ids) {
      const x = info.get(id); if (!x) continue;
      let chegada = x.chegada, deslacre = x.deslacre;
      if (chegada == null) chegada = deslacre;
      if (chegada == null) continue;                      // sem chegada nem deslacre no CGE: não é veículo que chegou aqui
      if (deslacre != null && deslacre < chegada) chegada = deslacre;
      if (chegada < de - 72 * H || chegada >= ate) continue;
      const todos = (bipsViagem.get(id) || []).slice().sort((a, b) => a - b);
      const marco = Math.floor((deslacre != null ? deslacre : chegada) / M);
      const depois = todos.filter(m => m >= marco);
      const inicio = depois.length ? depois[0] * M : null;
      const fim = depois.length ? depois[Math.min(depois.length - 1, Math.ceil(depois.length * 0.95) - 1)] * M : null;
      // chegou antes da faixa lida e já estava descarregando nela: o início verdadeiro pode ser anterior
      const parcial = marco * M < de;
      saida.push({ id, nome: x.nome || '', origem: x.origem || '', plan: x.plan, chegada, deslacre, inicio: parcial ? null : inicio, fim, pacotes: depois.length, parcial, aguardando: !parcial && inicio == null && chegada >= de });
    }
    return saida.sort((a, b) => a.chegada - b.chegada);
  }

  const API = { coletar, montarVeiculos, ehSorter, postosDaHora, resumoRitmo, minutosAtivos, REGRA };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Operacao = API;
})(typeof self !== 'undefined' ? self : globalThis);
