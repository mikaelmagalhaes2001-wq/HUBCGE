'use strict';
/* ANÁLISES WESLEY: coleta de UM dia no JMS. SOMENTE LEITURA (consultas; nada é gravado, exportado ou alterado).
   Independente dos outros arquivos de rede para rodar igual na tela, no motor em segundo plano e na conferência.
   Duas etapas:
   1) coletarDia: relatório oficial da esteira hora a hora, relatório de ensacamento, viagens que chegam e que saem, bipes um a um.
   2) passoEsteira: UMA hora por vez (retomável) lê pacote a pacote o que passou na esteira e em qual saca ela o colocou.
   Regras medidas em 28/11/2026: o resumo da esteira agrupa por hora cheia; a lista pacote a pacote respeita o minuto e fecha
   exatamente com o resumo; rejeito oficial = linhas que caíram na saída 208; a lista de bipes só é confiável em página única. */
(function (root) {
  const W = () => root.WESLEY || (typeof require === 'function' ? require('./wesleycore.js') : null);
  const VERSAO = 3, GW = 'https://gw.jtjms-br.com/', REL = 'businessindicator/bigdataReport/detail/';
  const SAIDA_REJEITO = '208';
  const HORAS_ANTES = [20, 21, 22, 23];   // passagens da véspera: pacote triado antes da meia-noite pode ter a saca registrada no dia

  class SemSessao extends Error {}
  const dorme = (t) => new Promise((r) => setTimeout(r, t));
  const p2 = (n) => String(n).padStart(2, '0');
  const dataDe = (s) => String(s || '').slice(0, 10);
  const entre = (s, a, b) => { const d = dataDe(s); return !!d && d >= a && d <= b; };

  async function pool(lista, n, f) {
    let i = 0, erro = null;
    await Promise.all(Array.from({ length: Math.min(n, lista.length) }, async () => { while (i < lista.length && !erro) { const k = i++; try { await f(lista[k], k); } catch (e) { erro = erro || e; } } }));
    if (erro) throw erro;
  }

  function cliente(ctx) {
    const f = ctx.fetch || ((u, o) => root.fetch(u, o));
    async function req(caminho, rota, { q, corpo, tentativas = 4, limiteMs = 90000 } = {}) {
      let ultimo = '';
      for (let t = 0; t < tentativas; t++) {
        if (t) await dorme(ctx.semEspera ? 0 : [1500, 4000, 9000][t - 1] || 9000);
        if (ctx.parar && ctx.parar()) throw new Error('interrompido');
        try {
          const init = { method: corpo ? 'POST' : 'GET', headers: { authToken: ctx.token, lang: 'PT', langType: 'PT', timezone: 'GMT-0300', routeName: rota, 'Content-Type': 'application/json;charset=UTF-8' } };
          if (corpo) init.body = JSON.stringify(corpo);
          // tempo limite por consulta (o fetch que passa pela aba do JMS não aceita sinal de cancelamento)
          let relogio;
          const limite = new Promise((_, no) => { relogio = setTimeout(() => no(new Error('sem resposta em ' + Math.round(limiteMs / 1000) + ' s')), ctx.limiteMs || limiteMs); });
          let r, j;
          try {
            r = await Promise.race([f(GW + caminho + (q ? '?' + new URLSearchParams(q) : ''), init), limite]);
            if (r.status === 401 || r.status === 403) throw new SemSessao('o JMS recusou a sessão');
            if (!r.ok) { ultimo = 'HTTP ' + r.status; continue; }
            j = await Promise.race([r.json(), limite]);
          } finally { clearTimeout(relogio); }
          if (j.code !== 1) {
            if (j.code === 401 || /token|login|expir|登录/i.test(String(j.msg || ''))) throw new SemSessao(String(j.msg || 'sessão expirada'));
            ultimo = 'código ' + j.code + ' ' + (j.msg || ''); continue;
          }
          return j.data || {};
        } catch (e) { if (e instanceof SemSessao) throw e; ultimo = String((e && e.message) || e); }
      }
      throw new Error(caminho.split('/').pop() + ': ' + ultimo);
    }
    const registros = (d) => (Array.isArray(d) ? d : d.records || []);
    const rel = (nome, rota, corpo) => req(REL + nome, rota, { corpo: Object.assign({ current: 1, size: 100, countryId: '1' }, corpo) });
    /** todas as páginas de uma lista (4 por vez) */
    async function paginas(um, max) {
      const a = await um(1), n = Math.min(Number(a.pages) || 1, max || 200), saida = [registros(a)];
      const resto = []; for (let p = 2; p <= n; p++) resto.push(p);
      await pool(resto, 4, async (p) => { saida[p - 1] = registros(await um(p)); });
      const linhas = [].concat.apply([], saida);
      return { linhas, total: Number(a.total) || linhas.length, cortado: (Number(a.pages) || 1) > n };
    }
    return { req, rel, registros, paginas };
  }

  // ---------- esteira: relatório oficial por hora ----------
  async function resumoHora(api, ctx, dia, h) {
    const d = await api.rel('sdp_center_distribution_sum', 'CenterSortingVolume', { startTime: `${dia} ${p2(h)}:00:00`, endTime: `${dia} ${p2(h)}:59:59`, networkCode: ctx.base });
    const x = (Array.isArray(d) ? d : d.records ? d.records : [d])[0] || {};
    return [Number(x.disCount) || 0, Number(x.norDisCount) || 0, Number(x.abnorDisCount) || 0];
  }
  async function coletarSorter(api, ctx, dia) {
    const horas = new Array(24);
    await pool(Array.from({ length: 24 }, (_, h) => h), 4, async (h) => { horas[h] = await resumoHora(api, ctx, dia, h); });
    const d = await api.rel('sdp_center_distribution_sum', 'CenterSortingVolume', { startTime: dia + ' 00:00:00', endTime: dia + ' 23:59:59', networkCode: ctx.base });
    const x = (Array.isArray(d) ? d : d.records ? d.records : [d])[0] || {};
    const doDia = [Number(x.disCount) || 0, Number(x.norDisCount) || 0, Number(x.abnorDisCount) || 0];
    const soma = [0, 1, 2].map((i) => horas.reduce((s, h) => s + h[i], 0));
    return { horas, doDia, confere: soma.every((v, i) => v === doDia[i]) };
  }

  // ---------- servidor do sorter (fonte preferida da produção) ----------
  /* Medido em 29/11/2026 (dia 27/11): o resumo do próprio sorter não pede login e fechou com o JMS nos três turnos
     (58.465 · 79.110 · 82.223 contra 82.222), com rejeitos e causas iguais. SOMENTE a consulta do resumo (GET); nunca /sortercmd.
     Cada período é consultado em separado: somar as horas dá um pouco mais que o período (220.051 contra 219.798). */
  const SORTER_BASE = 'http://10.1.164.9';
  const PERIODOS = { dia: ['00:00:00', '23:59:59'], T1: ['06:00:00', '13:59:59'], T2: ['14:00:00', '21:59:59'], T3a: ['00:00:00', '05:59:59'], T3b: ['22:00:00', '23:59:59'] };
  const CAMPOS_SORTER = { total: 'sorter_sorttotal', validos: 'sorter_validtotal', rejeitos: 'sorter_abnormaltotal', block: 'sorter_chuteblocktotal', noplan: 'sorter_noplantotal', intercept: 'intercept', noinfo: 'sorter_noinfototal', noread: 'noread', multi: 'multi', outro: 'sorter_otherreasontotal' };
  async function resumoSorter(ctx, de, ate, grupo) {
    const f = ctx.fetchSorter || ((u, o) => root.fetch(u, o));
    const url = (ctx.sorterBase || SORTER_BASE).replace(/\/+$/, '') + '/statis/summary.data?page=1&limit=1000&start=' + encodeURIComponent(de) + '&end=' + encodeURIComponent(ate) + '&group=' + grupo + '&inductionno=0&layerno=0';
    const corte = new AbortController(), relogio = setTimeout(() => corte.abort(), ctx.sorterEspera || 25000);
    try {
      const r = await f(url, { headers: { 'X-Requested-With': 'XMLHttpRequest' }, signal: corte.signal });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      if (!j || j.code !== 1 || !Array.isArray(j.data)) throw new Error('resposta que não é o resumo do sorter (pode estar pedindo login)');
      return j.data;
    } catch (e) { throw new Error(e && e.name === 'AbortError' ? 'o sorter não respondeu' : String((e && e.message) || e)); }
    finally { clearTimeout(relogio); }
  }
  const linhaSorter = (x) => { const o = {}; for (const k in CAMPOS_SORTER) o[k] = Number(x[CAMPOS_SORTER[k]]) || 0; return o; };

  /** produção do dia direto no sorter. Devolve null se o sorter não tem NADA desse dia (nunca guarda zero no lugar de dado que falta). */
  async function coletarServidor(dia, ctx) {
    const periodos = {};
    for (const k in PERIODOS) { const l = await resumoSorter(ctx, dia + ' ' + PERIODOS[k][0], dia + ' ' + PERIODOS[k][1], 0); periodos[k] = linhaSorter(l[0] || {}); }
    if (!periodos.dia.total) return null;
    const horas = Array.from({ length: 24 }, () => [0, 0]);
    for (const x of await resumoSorter(ctx, dia + ' 00:00:00', dia + ' 23:59:59', 60)) {
      const q = String(x.timearea || ''), h = Number(q.slice(11, 13));
      if (q.slice(0, 10) === dia && h >= 0 && h < 24) horas[h] = [Number(x.sorter_sorttotal) || 0, Number(x.sorter_abnormaltotal) || 0];
    }
    // conferências: os 4 períodos somam o dia, e em cada período os motivos somam o rejeito
    const problemas = [], quatro = ['T1', 'T2', 'T3a', 'T3b'];
    for (const [k, nome] of [['total', 'processados'], ['rejeitos', 'rejeitos']]) {
      const soma = quatro.reduce((n, p) => n + periodos[p][k], 0);
      if (soma !== periodos.dia[k]) problemas.push(`${nome}: os turnos somam ${soma} e o sorter mostra ${periodos.dia[k]} no dia`);
    }
    for (const p in periodos) {
      const x = periodos[p], m = x.block + x.noplan + x.intercept + x.noinfo + x.noread + x.multi + x.outro;
      if (m !== x.rejeitos) problemas.push(`${p}: motivos somam ${m} e os rejeitos são ${x.rejeitos}`);
    }
    return { versao: 1, dia, lidoEm: ctx.agora(), periodos, horas, problemas };
  }

  // ---------- causa do rejeito: tela "Estatísticas anormais" do JMS ----------
  /* Medido em 28/11/2026 (dia 27/11): a soma dos motivos fechou com o rejeito oficial nas 24 horas e a lista pedido a pedido
     (filtro jumpType = motivo) trouxe exatamente a quantidade de cada motivo, todos na saída 208. */
  const MOTIVOS = ['allAbnormalVotes', 'interceptVotes', 'cancelVotes', 'overLoopVotes', 'threeConfigVotes', 'threeConfigTimeVotes', 'multipleBarcodesVotes', 'unrecognizedBarcodesVotes', 'noneEtcVotes', 'abnormalOrderVotes', 'drugVotes'];
  const rotaDe = (tc) => String(tc || '').split(',').slice(0, 2).join(',');   // código de três segmentos sem o último
  const contar = (m, k) => m.set(k, (m.get(k) || 0) + 1);
  const maior = (m) => (m && m.size ? Array.from(m).sort((a, b) => b[1] - a[1])[0][0] : '');

  async function coletarCausas(api, ctx, dia, sorter, sacas) {
    const um = (d) => (Array.isArray(d) ? d : d.records ? d.records : [d])[0] || {};
    const horas = new Array(24), divergencias = [];
    await pool(Array.from({ length: 24 }, (_, h) => h), 4, async (h) => {
      const x = um(await api.rel('sdp_scan_abnormal_sort_sum', 'CenterAnomalyStatistics', { startTime: `${dia} ${p2(h)}:00:00`, endTime: `${dia} ${p2(h)}:59:59`, networkCode: ctx.base }));
      const m = {}; let soma = 0; for (const k of MOTIVOS) { const n = Number(x[k]) || 0; if (n) m[k] = n; soma += n; }
      horas[h] = m;
      const oficial = sorter && sorter.horas && sorter.horas[h] ? sorter.horas[h][2] : null;
      if (soma !== (Number(x.abnormalVotes) || 0) || (oficial !== null && soma !== oficial)) divergencias.push(`${p2(h)}h: motivos somam ${soma} e o relatório da esteira tem ${oficial === null ? Number(x.abnormalVotes) || 0 : oficial} rejeitos`);
    });
    const esperado = {}; for (const m of horas) for (const k in m) esperado[k] = (esperado[k] || 0) + m[k];

    // pedido a pedido, um motivo por vez
    const rej = [];
    for (const motivo in esperado) {
      const ler = (p) => api.rel('sdp_scan_abnormal_sort_detail', 'CenterAnomalyStatistics', { current: p, size: 1000, startTime: dia + ' 00:00:00', endTime: dia + ' 23:59:59', networkCode: ctx.base, networkCodeNew: ctx.base, jumpType: motivo });
      let unicos = null;
      for (let volta = 0; volta < 2; volta++) {
        const r = await api.paginas(ler, 100);
        unicos = new Map(); for (const x of r.linhas) unicos.set(x.waybillNo + '|' + x.scanTime + '|' + x.fallTime, x);
        if (unicos.size === esperado[motivo]) break;
      }
      if (unicos.size !== esperado[motivo]) divergencias.push(`${motivo}: ${unicos.size} pedidos na lista e ${esperado[motivo]} no resumo`);
      for (const x of unicos.values()) rej.push({ motivo, pedido: x.waybillNo, quando: x.scanTime || x.fallTime || '', desceu: x.fallTime || '' });
    }

    // o resultado da esteira de cada pedido traz o código de três segmentos e o que aconteceu depois
    const res = new Map(), pedidos = Array.from(new Set(rej.map((r) => r.pedido))), lotes = [];
    for (let i = 0; i < pedidos.length; i += 500) lotes.push(pedidos.slice(i, i + 500));
    const lerRes = async (lista) => {
      let p = 1, total = 1;
      do {
        const d = await api.rel('sdp_ass_scan_small_upper_detail', 'SortingResultsInfo', { current: p, size: 1000, waybillNo: lista });
        total = Number(d.pages) || 1;
        for (const x of d.records || []) { let a = res.get(x.waybillNo); if (!a) res.set(x.waybillNo, (a = [])); a.push({ saida: String(x.gridNo), codigo: x.thirdCode || '', quando: x.scanTime || x.fallTime || '', desceu: x.fallTime || '', saca: x.packageNo || '' }); }
        p++;
      } while (p <= total);
    };
    await pool(lotes, 4, lerRes);

    // de qual base é cada saída: pela saca (relatório de ensacamento) que a esteira formou nela
    const destinoDaSaca = new Map((sacas && sacas.linhas ? sacas.linhas : []).map((l) => [l[4], l[1]]));
    const baseDaSaida = new Map(), saidaDoCodigo = new Map(), saidaDaRota = new Map();
    const aprende = (mapa, chave, v) => { let m = mapa.get(chave); if (!m) mapa.set(chave, (m = new Map())); contar(m, v); };
    for (const lista of res.values()) for (const x of lista) {
      if (!x.saida || x.saida === SAIDA_REJEITO) continue;
      if (x.codigo) { aprende(saidaDoCodigo, x.codigo, x.saida); aprende(saidaDaRota, rotaDe(x.codigo), x.saida); }
      if (x.saca && destinoDaSaca.has(x.saca)) aprende(baseDaSaida, x.saida, destinoDaSaca.get(x.saca));
    }
    let semRegistro = 0;
    for (const r of rej) {
      const lista = res.get(r.pedido) || [];
      const eu = lista.find((x) => x.saida === SAIDA_REJEITO && x.desceu === r.desceu) || lista.find((x) => x.saida === SAIDA_REJEITO && x.quando === r.quando);
      if (!eu) semRegistro++;
      r.codigo = eu ? eu.codigo : '';
      const depois = lista.filter((x) => x.saida !== SAIDA_REJEITO && x.quando > r.quando).sort((a, b) => a.quando.localeCompare(b.quando))[0];
      r.depois = depois ? depois.saida : '';
      // saída pretendida de quem deu voltas: onde desceu depois; se não voltou, onde o mesmo código desceu no dia
      r.pretendida = r.motivo === 'overLoopVotes' ? r.depois || maior(saidaDoCodigo.get(r.codigo)) || maior(saidaDaRota.get(rotaDe(r.codigo))) : '';
    }

    const turnos = {};
    for (const t of ['T1', 'T2', 'T3']) {
      const meus = rej.filter((r) => W().turnoDaHora(Number(String(r.quando).slice(11, 13))) === t);
      const motivos = {}; for (let h = 0; h < 24; h++) if (W().turnoDaHora(h) === t) for (const k in horas[h]) motivos[k] = (motivos[k] || 0) + horas[h][k];
      const saidas = new Map();
      for (const r of meus) {
        if (r.motivo !== 'overLoopVotes') continue;
        let g = saidas.get(r.pretendida); if (!g) saidas.set(r.pretendida, (g = { n: 0, voltaram: 0, rotas: new Map(), horas: new Map() }));
        g.n++; if (r.depois) g.voltaram++; contar(g.rotas, rotaDe(r.codigo)); contar(g.horas, String(r.quando).slice(11, 13));
      }
      const codigos = new Map();
      for (const r of meus) if (r.motivo === 'threeConfigVotes') contar(codigos, r.codigo);
      turnos[t] = {
        motivos,
        // [saída, rota, base, rejeitos, voltaram a descer, pior hora, rejeitos na pior hora]
        saidas: Array.from(saidas).map(([saida, g]) => { const hp = maior(g.horas); return [saida, maior(g.rotas), saida ? maior(baseDaSaida.get(saida)) : '', g.n, g.voltaram, hp, g.horas.get(hp) || 0]; }).sort((a, b) => b[3] - a[3]),
        // [código completo, rota, rejeitos, o código desceu em alguma saída no dia?, a rota desceu?]
        codigos: Array.from(codigos).map(([c, n]) => [c, rotaDe(c), n, maior(saidaDoCodigo.get(c)), maior(saidaDaRota.get(rotaDe(c)))]).sort((a, b) => b[2] - a[2] || a[0].localeCompare(b[0]))
      };
    }
    return { horas, divergencias, rejeitos: rej.length, semRegistro, turnos };
  }

  // ---------- sacas: relatório de ensacamento ----------
  async function coletarSacas(api, ctx, dia) {
    const um = (p) => api.rel('sdploopbagBuildbagDetail', 'CirculationBagReport', { current: p, size: 1000, startTime: dia + ' 00:00:00', endTime: dia + ' 23:59:59' });
    let melhor = null;
    for (let volta = 0; volta < 2; volta++) {
      const r = await api.paginas(um, 100), vistas = new Map();
      for (const x of r.linhas) vistas.set(x.packageCode + '|' + x.scanDateTime, x);
      const lidas = vistas.size >= r.total ? Array.from(vistas.values()) : r.linhas;
      const linhas = lidas.filter((x) => dataDe(x.scanDateTime) === dia).map((x) => [String(x.scanDateTime).slice(11, 16), x.openSiteName == null ? '' : String(x.openSiteName), Number(x.packageQty) || 0, x.chipNo != null && String(x.chipNo) !== '' ? 1 : 0, String(x.packageCode || '')]);
      melhor = { total: r.total, linhas, completo: !r.cortado && lidas.length >= r.total };
      if (melhor.completo) break;
    }
    melhor.ultima = melhor.linhas.reduce((m, l) => (l[0] > m ? l[0] : m), '');
    return melhor;
  }

  // ---------- viagens ----------
  /* Lista de bipes de uma viagem na base. Primeiro em página única. Viagem grande não responde assim (medido em 30/11:
     38.649 linhas, a consulta de 50.000 estourava o tempo e o veículo ficava de fora). Aí lê em partes: a paginação do JMS
     repete e pula linhas (na 1ª passada vieram 29.947 diferentes), então soma passadas de tamanhos diferentes, descartando
     as repetidas, ATÉ as linhas diferentes fecharem com o total que o próprio JMS informa (fechou na 4ª passada). */
  const TAMANHOS = [5000, 4000, 3000, 7000, 2500, 6000, 3500, 4500, 2000, 8000, 5500, 6500, 1500, 9000, 1000, 7500];
  const fatal = (e) => e instanceof SemSessao || (e && e.message === 'interrompido');
  async function bipes(api, ctx, id, tipo, sec) {
    const ler = async (ramo) => {
      const caminho = 'transportation/' + (ramo ? 'tmsBranchTrackingDetail' : 'trackingDeatil') + '/' + tipo + '/scan/page';
      const rota = ramo ? 'brancTaskTrackSearchView' : tipo === 'loading' ? 'monitoringSearchLoading' : 'monitoringSearchUnLoading';
      const q = (current, size) => ({ current, size, shipmentNo: id, scanNetworkCode: ctx.base });
      let primeiro = '';
      try {
        const d = await api.req(caminho, rota, { q: q(1, 50000), tentativas: 1, limiteMs: 45000 });
        const regs = d.records || [];
        if (!(Number(d.pages) > 1) && regs.length >= (Number(d.total) || 0)) return regs;
        primeiro = 'página única incompleta';
      } catch (e) { if (fatal(e)) throw e; primeiro = e.message; }
      const uniao = new Map(); let total = 0, parada = 0, falhaParte = '';
      for (const tam of TAMANHOS) {
        const antes = uniao.size;
        try {
          const r = await api.paginas((pg) => api.req(caminho, rota, { q: q(pg, tam) }), 400);
          total = Math.max(total, r.total);
          for (const x of r.linhas) uniao.set(JSON.stringify(x), x);
        } catch (e) { if (fatal(e)) throw e; falhaParte = e.message; }
        if (total && uniao.size >= total) return Array.from(uniao.values());
        if (!total && !falhaParte && !uniao.size) return [];
        parada = uniao.size === antes ? parada + 1 : 0;
        if (parada >= 4) break;
      }
      const erro = new Error(total ? `lista de bipes parou em ${uniao.size} de ${total} linhas` : 'lista de bipes não respondeu (' + (falhaParte || primeiro) + ')');
      if (uniao.size) { erro.parcial = Array.from(uniao.values()); erro.total = total; }
      throw erro;
    };
    const a = await ler(false);
    if (!sec) return a;
    return a.concat(await ler(true));   // secundária: um endpoint traz só parte; o 1º bipe de cada pacote já elimina a repetição
  }
  /** na ÚLTIMA rodada, se o JMS não fechar o total, usa o que veio e deixa o veículo marcado como parcial (nunca some) */
  async function bipesDaViagem(api, ctx, v, tipo, sec, ultima) {
    try { return await bipes(api, ctx, v.id, tipo, sec); }
    catch (e) {
      if (!ultima || !e.parcial) throw e;
      v.parcial = { lidas: e.parcial.length, total: e.total };
      return e.parcial;
    }
  }
  /** relê os que falharam, UM por vez e com pausa maior, até 3 rodadas. Devolve só os que continuaram sem leitura */
  async function relerFalhos(ctx, pendentes, tratar) {
    for (let rodada = 1; rodada <= 3 && pendentes.length; rodada++) {
      await dorme(ctx.semEspera ? 0 : [3000, 8000, 15000][rodada - 1]);
      const sobra = [];
      for (const p of pendentes) {
        try { await tratar(p, rodada === 3); }
        catch (e) { if (fatal(e)) throw e; p.erro = String((e && e.message) || e); sobra.push(p); }
        if (ctx.progresso) ctx.progresso('releitura', rodada, 3);
      }
      pendentes = sobra;
    }
    return pendentes;
  }

  async function listarViagens(api, ctx, dia, avisos) {
    const S = W().somaDia;
    const faixa = (de, ate) => api.paginas((p) => api.req('transportation/tmsShipment/page', 'monitoringSearch', { q: { current: p, size: 100, startDateTime: de + ' 00:00:00', endDateTime: ate + ' 23:59:59', searchType: 'manage' } }), 150);
    // o filtro do JMS considera a criação/saída da viagem: a janela longa pega as criadas semanas antes
    const a = await faixa(S(dia, -6), S(dia, 2)), b = await faixa(S(dia, -30), S(dia, -7));
    if (a.cortado || b.cortado) avisos.push('A lista de viagens do JMS passou do limite de páginas: pode faltar viagem.');
    const m = new Map(); for (const r of a.linhas.concat(b.linhas)) if (!m.has(r.shipmentNo)) m.set(r.shipmentNo, r);
    return Array.from(m.values()).filter((r) => Number(r.shipmentState) !== 5);
  }
  async function listarSecundarias(api, ctx, dia) {
    const S = W().somaDia;
    const r = await api.paginas((p) => api.req('transportation/tmsBranchTrackingDetail/page', 'brancTaskTrackSearch', { corpo: { current: p, size: 100, startDepartureTime: S(dia, -4) + ' 00:00:00', endDepartureTime: S(dia, 1) + ' 23:59:59', countryId: '1' } }), 100);
    const m = new Map(); for (const x of r.linhas) if (!m.has(x.shipmentNo)) m.set(x.shipmentNo, x);
    return Array.from(m.values()).filter((x) => Number(x.shipmentState) !== 5);
  }

  const paradasDe = (sh) => (sh.tmsShipmentStopVOList || []).slice().sort((a, b) => (a.sortNum || 0) - (b.sortNum || 0));
  const chegouNa = (p) => !!(p.actualArrivalTime || p.unlockTime);
  const rotaDeParadas = (ps) => ps.map((p) => String(p.networkName || p.networkCode || '').trim()).join(' → ');
  /** pacotes que vinham no veículo para o CGE (parada i). Rota com várias paradas (ex.: NSR → BLU → CGE): tudo o que foi carregado
      ANTES menos o que desceu no caminho. CGE no meio da rota (ex.: RBP → CGE → CHV): tira também o que já desceu depois.
      Medido em 29/11: contar só a parada anterior dava 9.088 numa viagem que descarregou 10.422 no CGE. */
  function cargaParaBase(linhas, ps, i, base) {
    const lista = Array.isArray(linhas) ? linhas : [], pos = new Map(ps.map((p, k) => [String(p.networkCode), k]));
    const soma = (tipo, quais) => lista.filter((x) => String(x.loadingTypeName) === tipo && quais(String(x.scanNetworkCode))).reduce((n, x) => n + (Number(x.scanWaybillNum) || 0), 0);
    if (i > 0) {
      const antes = (c) => pos.has(c) && pos.get(c) < i, depois = (c) => pos.has(c) && pos.get(c) > i;
      const n = soma('1', antes) - soma('2', antes) - soma('2', depois);
      if (n > 0) return n;
    }
    return soma('1', (c) => c !== base);
  }

  async function coletarViagens(api, ctx, dia, avisos, progresso) {
    const S = W().somaDia, base = String(ctx.base), sigla = String(ctx.sigla || 'CGE').toUpperCase();
    const [lista, secs] = [await listarViagens(api, ctx, dia, avisos), await listarSecundarias(api, ctx, dia)];
    // candidatas principais
    const cand = new Map();
    for (const r of lista) {
      const fimAqui = String(r.endCode) === base, saiDaqui = String(r.startCode) === base;
      const chegada = r.actualArrivalTime || r.actualUnlockTime;
      if (fimAqui) { if (chegada ? entre(chegada, S(dia, -3), S(dia, 1)) : entre(r.plannedArrivalTime, S(dia, -3), S(dia, 1))) cand.set(r.shipmentNo, r); }
      else if (saiDaqui) { if (entre(r.plannedDepartureTime, S(dia, -1), S(dia, 1)) || entre(r.actualDepartureTime, dia, S(dia, 1))) cand.set(r.shipmentNo, r); }
      else if (entre(r.actualDepartureTime || r.plannedDepartureTime, S(dia, -4), S(dia, 1))) cand.set(r.shipmentNo, Object.assign({ _passa: true }, r));
    }
    let alvo = Array.from(cand.values());
    const passagem = alvo.filter((r) => r._passa).sort((a, b) => (String(b.shipmentName).toUpperCase().includes(sigla) ? 1 : 0) - (String(a.shipmentName).toUpperCase().includes(sigla) ? 1 : 0));
    if (passagem.length > 3000) { const fora = new Set(passagem.slice(3000).map((r) => r.shipmentNo)); alvo = alvo.filter((r) => !fora.has(r.shipmentNo)); avisos.push(fora.size + ' rota(s) de passagem não conferidas (limite de 3.000).'); }

    const receb = [], exped = [], doDia = new Map(); let feitas = 0;
    const total = () => alvo.length + secs.length;

    async function tratarReceb(v, sec, ultima) {
      const temSinal = v.checkin || v.deslacre || v._saiu || dataDe(v.plano) <= dia;
      delete v._saiu;
      if (!temSinal) return;
      const regs = await bipesDaViagem(api, ctx, v, 'unloading', sec, ultima), d = W().resumirDescarga(v, regs), meus = W().bipesDoDia(regs, dia);
      v.d = d; v.tot = W().totalDaDescarga(regs, dia);
      if (!v.carga && d.n) v.carga = d.n;
      if (meus.size || Object.keys(d.horas).some((k) => k.slice(0, 10) === dia) || dataDe(v.checkin || v.deslacre) === dia) { receb.push(v); doDia.set(v, meus); }
    }
    async function tratarExped(v, sec, ultima) {
      const c = W().resumirCarga(await bipesDaViagem(api, ctx, v, 'loading', sec, ultima));
      v.c = c;
      if (Object.keys(c.horas).some((k) => k.slice(0, 10) === dia) || dataDe(v.planoSaida) === dia || dataDe(v.saida) === dia) exped.push(v);
    }

    // cada lado (chegada e saída) é marcado quando termina: a releitura refaz só o que faltou, sem contar duas vezes
    async function principal({ r, feito }, ultima) {
        const det = await api.req('transportation/tmsShipment/traceDetail', 'monitoringSearch', { q: { shipmentNo: r.shipmentNo } });
        const sh = det.shipmentDetail || {}, ps = paradasDe(sh);
        let i = ps.findIndex((s) => String(s.networkCode) === base);
        const fimAqui = String(r.endCode) === base, saiDaqui = String(r.startCode) === base;
        if (i < 0 && !fimAqui && !saiDaqui) return;   // não passa pela base
        const s = i >= 0 ? ps[i] : {};
        const chega = fimAqui || (i > 0), sai = saiDaqui || (i >= 0 && i < ps.length - 1);
        const placa = sh.plateNumber || r.plateNumber || '';
        if (chega && !feito.rec) {
          const v = { id: r.shipmentNo, nome: r.shipmentName || '', origem: r.startName || '', placa, sec: false, rota: rotaDeParadas(ps), intermediaria: i >= 0 && i < ps.length - 1,
            plano: s.plannedArrivalTime || (fimAqui ? r.plannedArrivalTime : '') || '',
            checkin: s.actualArrivalTime || (fimAqui ? r.actualArrivalTime : '') || '',
            deslacre: s.unlockTime || (fimAqui ? r.actualUnlockTime : '') || '',
            fimOp: s.optUnloadEndTime || '', carga: 0, _saiu: !!r.actualDepartureTime || Number(r.shipmentState) === 3 };
          if (v.checkin || v.deslacre ? entre(v.checkin || v.deslacre, S(dia, -3), S(dia, 1)) : entre(v.plano, S(dia, -3), S(dia, 1))) {
            const linhas = await api.req('transportation/trackingDeatil/loading/scan/list', 'monitoringSearchView', { q: { shipmentNo: r.shipmentNo } });
            v.carga = cargaParaBase(linhas, ps, i, base) || (fimAqui ? Number(r.scanMainWaybillNum) || 0 : 0);
            await tratarReceb(v, false, ultima);
          }
          feito.rec = true;
        }
        if (sai && !feito.exp) {
          const prox = i >= 0 ? ps[i + 1] || {} : {};
          const v = { id: r.shipmentNo, nome: r.shipmentName || '', destino: prox.networkName || r.endName || '', placa, sec: false, rota: rotaDeParadas(ps),
            planoSaida: s.plannedDepartureTime || (saiDaqui ? r.plannedDepartureTime : '') || '',
            saida: s.actualDepartureTime || (saiDaqui ? r.actualDepartureTime : '') || s.appDepartureTime || '',
            lacre: s.lockTime || (saiDaqui ? r.actuallockTime : '') || '' };
          // sem horário de saída, mas com chegada OU deslacre numa parada seguinte = saiu (medido em 29/11: contava como "não saiu")
          v.saiuSemHora = !v.saida && ((i >= 0 && ps.slice(i + 1).some(chegouNa)) || (saiDaqui && (Number(r.shipmentState) === 3 || Number(r.shipmentState) === 4)));
          if (entre(v.planoSaida, S(dia, -1), S(dia, 1)) || entre(v.saida, dia, S(dia, 1))) await tratarExped(v, false, ultima);
          feito.exp = true;
        }
    }

    async function secundaria({ r, feito }, ultima) {
        if (String(r.endCode) === base && !feito.rec) {
          const v = { id: r.shipmentNo, nome: r.shipmentName || r.lineName || '', origem: r.startName || '', placa: r.plateNumber || '', sec: true,
            plano: r.plannedArrivalTime || '', checkin: r.actualArrivalTime || r.appArrivalTime || '', deslacre: r.unlockTime || '', fimOp: r.optUnloadEndTime || '',
            carga: Number(r.scanMainWaybillNum) || 0, _saiu: !!(r.actualDepartureTime || r.appDepartureTime) };
          if (v.checkin || v.deslacre ? entre(v.checkin || v.deslacre, S(dia, -3), S(dia, 1)) : entre(v.plano, S(dia, -3), S(dia, 1))) await tratarReceb(v, true, ultima);
          feito.rec = true;
        }
        if (String(r.startCode) === base && !feito.exp) {
          const v = { id: r.shipmentNo, nome: r.shipmentName || r.lineName || '', destino: r.endName || '', placa: r.plateNumber || '', sec: true,
            planoSaida: r.plannedDepartureTime || '', saida: r.actualDepartureTime || r.appDepartureTime || '', lacre: r.lockTime || r.actuallockTime || '' };
          v.saiuSemHora = !v.saida && (Number(r.shipmentState) === 3 || Number(r.shipmentState) === 4 || chegouNa(r) || !!r.appArrivalTime);   // na secundária, chegada e deslacre são os do destino
          if (entre(v.planoSaida, S(dia, -1), S(dia, 1)) || entre(v.saida, dia, S(dia, 1))) await tratarExped(v, true, ultima);
          feito.exp = true;
        }
    }

    const tratar = (p, ultima) => (p.sec ? secundaria : principal)(p, ultima);
    const pendentes = [];
    const primeira = async (r, sec) => {
      const p = { r, sec, feito: {} };
      try { await tratar(p, false); }
      catch (e) { if (fatal(e)) throw e; p.erro = String((e && e.message) || e); pendentes.push(p); }
      finally { progresso('viagens', ++feitas, total()); }
    };
    await pool(alvo, 5, (r) => primeira(r, false));
    await pool(secs, 4, (r) => primeira(r, true));
    const relidas = pendentes.length;
    const faltando = (await relerFalhos(ctx, pendentes, tratar)).map(({ r, sec, feito, erro }) => ({ id: r.shipmentNo, nome: r.shipmentName || r.lineName || '', placa: r.plateNumber || '', origem: r.startName || '', destino: r.endName || '', sec,
      lado: feito.rec ? 'carga' : 'descarga', plano: r.plannedArrivalTime || r.plannedDepartureTime || '', chegada: r.actualArrivalTime || '', erro }));
    const parciais = receb.concat(exped).filter((v) => v.parcial).map((v) => ({ id: v.id, nome: v.nome, lidas: v.parcial.lidas, total: v.parcial.total }));
    const contados = new Set();
    W().distribuirDia(receb.map((v) => [v, doDia.get(v)]), contados);   // cada pacote uma vez no dia, no veículo do 1º bipe
    return { receb, exped, falhas: faltando.length, faltando, parciais, codigos: Array.from(contados).join(','), lidas: { principais: alvo.length, secundarias: secs.length, relidas } };
  }

  // ---------- bipagens da base: tela "Consulta das bipagens (tempo real)" ----------
  /* Medido em 29/11/2026 (dia 28/11, 06–14 h): 75.253 linhas, todas diferentes, somando hora a hora o total do período;
     numa viagem, os 9.757 pacotes da tela foram exatamente os 9.757 da lista de bipes da viagem. "Número da tarefa"
     (transferCode) é o número da viagem; há bipes SEM viagem, que a lista por viagem nunca mostra.
     Só ficam guardadas somas por hora e por viagem: nomes, telefones e coletores são descartados na leitura. */
  /* a tela lista juntos os pacotes e as etiquetas de SACA (BR + 11 dígitos). Medido: numa viagem, os 472 itens a mais que a
     lista de bipes eram todos sacas, e nenhum pacote da lista faltou na tela. São contados em separado. */
  const ehSaca = (b) => /^BR\d{11}$/.test(b);
  const TIPOS_BIP = { descarga: '卸车扫描', carga: '装车扫描' };
  /* REJEITO MANUAL: bipe de descarga das balanças 23, 24 e 25 (contas "BALANCA CGE NN"), as que processam à mão o que não
     passa pelo sorter (informado pela operação). Do nome da conta só sai o número da balança; nomes de pessoas não são guardados. */
  const MANUAIS = [23, 24, 25], VERSAO_BIP = 4;
  const balancaDe = (conta) => { const m = /BALAN[CÇ]A.*?(\d+)\s*$/i.exec(String(conta || '').trim()); return m && MANUAIS.includes(Number(m[1])) ? Number(m[1]) : 0; };
  async function faixaBip(api, ctx, tipo, de, ate) {
    const um = (p) => api.req('operatingplatform/scanRecordQuery/listPage', 'scanQueryConstantlyNew', { corpo: { current: p, size: 100, startDates: de, endDates: ate, scanSite: ctx.base, scanType: TIPOS_BIP[tipo], bilNos: [], sendSites: [], reachAddressList: [], querySub: '', countryId: '1' } });
    const limpo = (x) => ({ b: String(x.billNo || ''), q: String(x.scanDate || ''), k: [x.billNo, x.scanDate, x.inputDate, x.dataSource, x.baGunId, x.transferCode].join('|'), t: String(x.transferCode || ''), f: String(x.dataSource || ''), bl: balancaDe(x.scanEmp) });
    const a = await um(1), pags = Number(a.pages) || 0, partes = [(a.records || []).map(limpo)];
    if (pags > 3000) throw new Error('mais de 300.000 bipagens numa faixa só');   // a tela entrega no máximo 100 por página
    const resto = []; for (let p = 2; p <= pags; p++) resto.push(p);
    await pool(resto, 8, async (p) => { partes[p - 1] = ((await um(p)).records || []).map(limpo); });
    const unicas = new Map(); for (const x of [].concat.apply([], partes)) unicas.set(x.k, x);
    return { linhas: Array.from(unicas.values()), total: Number(a.total) || 0 };
  }
  async function horaBip(api, ctx, tipo, chave) {
    const r = await faixaBip(api, ctx, tipo, chave + ':00:00', chave + ':59:59');
    if (r.linhas.length === r.total) return Object.assign(r, { exato: true });
    const partes = [];   // a paginação repetiu ou pulou: relê em fatias de 10 minutos
    for (let i = 0; i < 6; i++) partes.push(await faixaBip(api, ctx, tipo, chave + ':' + i + '0:00', chave + ':' + i + '9:59'));
    const m = new Map(); for (const p of partes) for (const x of p.linhas) m.set(x.k, x);
    return { linhas: Array.from(m.values()), total: r.total, exato: m.size === r.total };
  }
  const passosBip = () => Object.keys(TIPOS_BIP).flatMap((t) => Array.from({ length: 24 }, (_, h) => t + ' ' + p2(h)));
  const novaBip = (dia) => ({ versao: VERSAO_BIP, dia, completa: false, feitas: [], total: 48, descarga: { horas: {}, viagens: {} }, carga: { horas: {}, viagens: {} }, extras: null, divergencias: [], lidoEm: '' });
  const novoTmpBip = (dia) => ({ dia, feitas: [], vistos: { descarga: [], carga: [] }, manual: [], manualH: [] });

  /** viagem que apareceu nas bipagens mas não estava na lista de viagens: busca a parada no CGE e os bipes dela */
  async function viagemDaBipagem(api, ctx, id, tipo, dia, ultima) {
    const base = String(ctx.base), desc = tipo === 'descarga';
    let sh = {}, ps = [];
    try { const det = await api.req('transportation/tmsShipment/traceDetail', 'monitoringSearch', { q: { shipmentNo: id } }); sh = det.shipmentDetail || {}; ps = paradasDe(sh); }
    catch (e) { if (e instanceof SemSessao || e.message === 'interrompido') throw e; }
    const i = ps.findIndex((p) => String(p.networkCode) === base), s = i >= 0 ? ps[i] : {}, prox = i >= 0 ? ps[i + 1] || {} : {};
    const comum = { id, nome: sh.shipmentName || '', placa: sh.plateNumber || '', sec: false, rota: rotaDeParadas(ps), fora: i < 0 };
    if (desc) {
      const v = Object.assign(comum, { origem: ps[0] ? ps[0].networkName || '' : '', intermediaria: i >= 0 && i < ps.length - 1, plano: s.plannedArrivalTime || '', checkin: s.actualArrivalTime || '', deslacre: s.unlockTime || '', fimOp: s.optUnloadEndTime || '', carga: 0 });
      if (i > 0) v.carga = cargaParaBase(await api.req('transportation/trackingDeatil/loading/scan/list', 'monitoringSearchView', { q: { shipmentNo: id } }), ps, i, base);
      let regs = await bipesDaViagem(api, ctx, v, 'unloading', false, ultima);
      if (!regs.length) regs = await bipesDaViagem(api, ctx, v, 'unloading', true, ultima);
      v.d = W().resumirDescarga(v, regs); if (!v.carga) v.carga = v.d.n;
      if (ctx.recContados) { v.tot = W().totalDaDescarga(regs, dia); W().distribuirDia([[v, W().bipesDoDia(regs, dia)]], ctx.recContados); }
      return v;
    }
    const v = Object.assign(comum, { destino: prox.networkName || '', planoSaida: s.plannedDepartureTime || '', saida: s.actualDepartureTime || '', lacre: s.lockTime || '' });
    v.saiuSemHora = !v.saida && i >= 0 && ps.slice(i + 1).some(chegouNa);
    let regs = await bipesDaViagem(api, ctx, v, 'loading', false, ultima);
    if (!regs.length) regs = await bipesDaViagem(api, ctx, v, 'loading', true, ultima);
    v.c = W().resumirCarga(regs);
    return v;
  }

  /** processa a PRÓXIMA hora de bipagens (descarga 00–23, depois carregamento 00–23) e, no fim, completa as viagens que faltam.
      Cada pacote conta uma vez no dia, na hora do 1º bipe; "bipes" são todas as linhas, como na tela do JMS. */
  async function passoBipagem(bip, tmp, ctx, reg) {
    const api = cliente(ctx), prox = passosBip().find((k) => !bip.feitas.includes(k));
    if (prox) {
      const [tipo, hh] = prox.split(' '), r = await horaBip(api, ctx, tipo, bip.dia + ' ' + hh), alvo = bip[tipo], h = Number(hh);
      if (!r.exato) bip.divergencias.push(`${tipo} ${hh}h: lidas ${r.linhas.length} de ${r.total} bipagens`);
      const vistos = new Set(tmp.vistos[tipo]), naHora = new Set(), fontes = {};
      let novos = 0, sacasNovas = 0, manual = 0; const daHora = [];
      const pesados = new Set(tmp.manual), horaDe = tmp.manualH || (tmp.manualH = []), balancas = {};
      for (const x of r.linhas.sort((a, b) => a.q.localeCompare(b.q))) {
        // manual: cada pacote conta uma vez no dia, na hora da 1ª pesagem nas balanças
        if (tipo === 'descarga' && x.bl && !pesados.has(x.b)) { pesados.add(x.b); horaDe.push(h); manual++; balancas[x.bl] = (balancas[x.bl] || 0) + 1; }
        const f = x.f || 'sem informação'; fontes[f] = (fontes[f] || 0) + 1;
        const g = alvo.viagens[x.t] || (alvo.viagens[x.t] = {}), q = g[h] || (g[h] = [0, 0, 0]);   // [bipagens, pacotes novos, sacas novas]
        q[0]++; naHora.add(x.b);
        if (!vistos.has(x.b)) { vistos.add(x.b); if (ehSaca(x.b)) { q[2]++; sacasNovas++; } else { q[1]++; novos++; daHora.push(x.b); } }
      }
      const lst = tmp.lst || (tmp.lst = { descarga: new Array(24).fill(''), carga: new Array(24).fill('') }); lst[tipo][h] = daHora.join(',');
      alvo.horas[h] = { bipes: r.linhas.length, jms: r.total, novos, sacas: sacasNovas, distintos: naHora.size, fontes };
      if (tipo === 'descarga') { Object.assign(alvo.horas[h], { manual, balancas, exato: r.exato }); tmp.manual = Array.from(pesados); }
      tmp.vistos[tipo] = Array.from(vistos);
      bip.feitas.push(prox); tmp.feitas = bip.feitas.slice();
    } else if (!bip.extras) {
      const faltam = (tipo, lista) => { const tem = new Set((lista || []).map((v) => v.id)); return Object.keys(bip[tipo].viagens).filter((id) => id && !tem.has(id)); };
      const extras = { receb: [], exped: [], falhas: [], faltando: [] };
      for (const [tipo, lista, saida] of [['descarga', reg && reg.receb, extras.receb], ['carga', reg && reg.exped, extras.exped]]) {
        let n = 0; const ids = faltam(tipo, lista), pendentes = [];
        const tratar = async (p, ultima) => { saida.push(await viagemDaBipagem(api, ctx, p.id, tipo, bip.dia, ultima)); };
        await pool(ids, 4, async (id) => {
          try { await tratar({ id }, false); } catch (e) { if (fatal(e)) throw e; pendentes.push({ id, erro: e.message }); }
          if (ctx.progresso) ctx.progresso('extras', ++n, ids.length);
        });
        for (const p of await relerFalhos(ctx, pendentes, tratar)) { extras.falhas.push(p.id); extras.faltando.push({ id: p.id, lado: tipo, erro: p.erro }); }
      }
      // prova de cobertura: TODA viagem que tem bipe no dia precisa estar na lista de veículos lidos
      bip.cobertura = {};
      for (const [tipo, lista] of [['descarga', [].concat((reg && reg.receb) || [], extras.receb)], ['carga', [].concat((reg && reg.exped) || [], extras.exped)]]) {
        const lidas = new Set(lista.map((v) => v.id)), comBipe = Object.keys(bip[tipo].viagens).filter(Boolean), fora = comBipe.filter((id) => !lidas.has(id));
        const bipesDe = (id) => Object.values(bip[tipo].viagens[id] || {}).reduce((x, q) => x + q[0], 0);
        bip.cobertura[tipo] = { viagensComBipe: comBipe.length, lidas: comBipe.length - fora.length, fora: fora.map((id) => ({ id, bipes: bipesDe(id) })), bipesSemViagem: bipesDe(''),
          parciais: lista.filter((v) => v.parcial).map((v) => ({ id: v.id, lidas: v.parcial.lidas, total: v.parcial.total })) };
        if (fora.length) bip.divergencias.push(`${tipo}: ${fora.length} viagem(ns) com bipe no dia sem os dados do veículo: ${fora.slice(0, 5).join(', ')}`);
      }
      bip.extras = extras;
      bip.extrasDe = reg ? reg.lidoEm : '';   // se as viagens do dia forem relidas, estas são recontadas contra a lista nova
      // conferência do dia em 3 blocos de 8 horas: o JMS trava o total de uma consulta em 200.000, por isso não dá para pedir o dia inteiro
      for (const tipo in TIPOS_BIP) {
        let doDia = 0, travou = false;
        for (const [de, ate] of [['00', '07'], ['08', '15'], ['16', '23']]) {
          const d = await api.req('operatingplatform/scanRecordQuery/listPage', 'scanQueryConstantlyNew', { corpo: { current: 1, size: 20, startDates: bip.dia + ' ' + de + ':00:00', endDates: bip.dia + ' ' + ate + ':59:59', scanSite: ctx.base, scanType: TIPOS_BIP[tipo], bilNos: [], sendSites: [], reachAddressList: [], querySub: '', countryId: '1' } });
          const n = Number(d.total) || 0; if (n >= 200000) travou = true; doDia += n;
        }
        const soma = Object.values(bip[tipo].horas).reduce((n, x) => n + x.bipes, 0);
        bip[tipo].doDia = travou ? null : doDia;
        if (!travou && soma !== doDia) bip.divergencias.push(`${tipo}: as horas somam ${soma} bipagens e o JMS mostra ${doDia} no dia`);
      }
      bip.pesadosH = (tmp.manualH || []).slice();
      bip.pesados = tmp.manual.slice();   // remessas do rejeito manual: não podem contar de novo nos batidos
      if (tmp.lst) bip.listas = tmp.lst;   // o motor guarda à parte (awLst:dia)
      bip.completa = true; bip.lidoEm = ctx.agora();
    }
    return bip.completa;
  }

  // ---------- batidos fora do sorter ----------
  /* Produto recebido que NÃO passa na indução do sorter e é carregado solto (sem saca). Não é rejeito: o das balanças 23, 24 e 25
     já está no rejeito manual e sai daqui. Medido em 28/11/2026 no JMS: 193.770 carregados, 19.656 soltos, 18.100 fora do sorter e
     do rejeito manual (entram na base principalmente pelas balanças 1, 3, 4 e 5). Guarda somas e, de cada batido, só a remessa e a hora (para a consolidação sem repetição): nada de pessoas. */
  const VERSAO_BAT = 2, LOTE_SORTER = 500;
  /** viagens com carregamento no dia: as da expedição e as que só apareceram nas bipagens */
  function viagensDeCarga(reg, bip) {
    const m = new Map();
    for (const v of [].concat((reg && reg.exped) || [], (bip && bip.extras && bip.extras.exped) || [])) if (v && v.id && !m.has(v.id)) m.set(v.id, { id: v.id, sec: !!v.sec });
    return Array.from(m.values());
  }
  /** quais remessas passaram no sorter entre `de` e `ate` (qualquer saída, inclusive a de rejeito) */
  async function passaramNoSorter(api, pedidos, de, ate, achou) {
    const d = await api.rel('sdp_ass_scan_small_upper_detail', 'SortingResultsInfo', { current: 1, size: 1000, waybillNo: pedidos });
    if (Number(d.pages) > 1) {
      if (pedidos.length < 2) { achou.add(pedidos[0]); return; }
      const m = pedidos.length >> 1; await passaramNoSorter(api, pedidos.slice(0, m), de, ate, achou); await passaramNoSorter(api, pedidos.slice(m), de, ate, achou); return;
    }
    const regs = d.records || [];
    if (regs.length < (Number(d.total) || 0)) throw new Error('resultado do sorter lido pela metade');
    for (const x of regs) if (entre(x.scanTime, de, ate)) achou.add(String(x.waybillNo));
  }
  async function coletarBatidos(dia, ctx, reg, bip) {
    const api = cliente(ctx), progresso = ctx.progresso || (() => {}), lista = viagensDeCarga(reg, bip);
    const pac = new Map(); let feitas = 0, falhas = 0;      // remessa → { q: 1º bipe de carga no dia, saca, destino }
    const ler = async (v, ultima) => {
        let regs = await bipesDaViagem(api, ctx, v, 'loading', v.sec, ultima);
        if (!regs.length && !v.sec) regs = await bipesDaViagem(api, ctx, v, 'loading', true, ultima);
        for (const x of regs) {
          const q = String(x.scanTime || ''), b = String(x.billCode || '');
          if (dataDe(q) !== dia || !b || ehSaca(b)) continue;
          let p = pac.get(b); if (!p) pac.set(b, (p = { q, saca: false, destino: String(x.nextStation || '') }));
          if (ehSaca(String(x.packageCode || ''))) p.saca = true;
          if (q < p.q) { p.q = q; p.destino = String(x.nextStation || ''); }
        }
    };
    const pendentes = [];
    await pool(lista, 4, async (v) => {
      try { await ler(v, false); } catch (e) { if (fatal(e)) throw e; pendentes.push({ v, erro: e.message }); }
      progresso('batidos', ++feitas, lista.length);
    });
    falhas = (await relerFalhos(ctx, pendentes, (p, ultima) => ler(p.v, ultima))).length;
    const soltos = []; for (const [b, p] of pac) if (!p.saca) soltos.push(b);
    const noSorter = new Set(), lotes = []; for (let i = 0; i < soltos.length; i += LOTE_SORTER) lotes.push(soltos.slice(i, i + LOTE_SORTER));
    let n = 0;
    await pool(lotes, 3, async (l) => { await passaramNoSorter(api, l, W().somaDia(dia, -2), dia, noSorter); progresso('batidosSorter', ++n, lotes.length); });
    const pesados = new Set(bip.pesados || []), horas = new Array(24).fill(0), destinos = new Map();
    let noManual = 0, fora = 0; const unicos = [];
    for (const b of soltos) {
      if (noSorter.has(b)) continue;
      if (pesados.has(b)) { noManual++; continue; }
      const p = pac.get(b); fora++; horas[Number(p.q.slice(11, 13))]++; unicos.push([b, Number(p.q.slice(11, 13))]); contar(destinos, p.destino || '(sem destino)');
    }
    return { versao: VERSAO_BAT, dia, lidoEm: ctx.agora(), bipLidoEm: bip.lidoEm, viagens: lista.length, falhas, carregados: pac.size, soltos: soltos.length,
      noSorter: noSorter.size, noManual, fora, horas, lista: unicos, destinos: Array.from(destinos).sort((a, b) => b[1] - a[1]) };
  }

  /** etapa 1: tudo do dia, menos o cruzamento de sacas com a esteira. Parte que falhar fica null e vira aviso (nunca zero falso). */
  async function coletarDia(dia, ctx) {
    const api = cliente(ctx), avisos = [], progresso = ctx.progresso || (() => {});
    const reg = { versao: VERSAO, dia, lidoEm: ctx.agora(), avisos, falhas: 0, sorter: null, sacas: null, causas: null, receb: null, exped: null };
    const parte = async (nome, f) => { try { await f(); } catch (e) { if (e instanceof SemSessao || e.message === 'interrompido') throw e; avisos.push(nome + ' não foi lido: ' + e.message); } };
    progresso('sorter', 0, 1);
    await parte('Sorter', async () => { reg.sorter = await coletarSorter(api, ctx, dia); if (!reg.sorter.confere) avisos.push('Sorter: a soma das horas não fechou com o total do dia no JMS.'); });
    progresso('sacas', 0, 1);
    await parte('Relatório de sacas', async () => { reg.sacas = await coletarSacas(api, ctx, dia); if (!reg.sacas.completo) avisos.push('Relatório de sacas lido incompleto (' + reg.sacas.linhas.length + ' de ' + reg.sacas.total + ').'); });
    progresso('causas', 0, 1);
    await parte('Causa do rejeito', async () => { reg.causas = await coletarCausas(api, ctx, dia, reg.sorter, reg.sacas); if (reg.causas.divergencias.length) avisos.push('Causa do rejeito com diferença: ' + reg.causas.divergencias.slice(0, 3).join('; ')); });
    await parte('Viagens', async () => {
      const v = await coletarViagens(api, ctx, dia, avisos, progresso);
      reg.receb = v.receb; reg.exped = v.exped; reg.falhas = v.falhas; reg.viagensLidas = v.lidas;
      reg._codigos = v.codigos;   // o motor guarda à parte (awRec:dia)
      reg.faltando = v.faltando; reg.parciais = v.parciais;
      if (v.faltando.length) avisos.push(v.faltando.length + ' viagem(ns) sem a lista de bipes após 4 tentativas: ' + v.faltando.slice(0, 5).map((x) => `${x.id}${x.nome ? ' (' + x.nome + ')' : ''}, ${x.lado}: ${x.erro}`).join('; ') + '. Elas são buscadas de novo nas bipagens do dia.');
      if (v.parciais.length) avisos.push(v.parciais.length + ' viagem(ns) com a lista de bipes incompleta no JMS: ' + v.parciais.slice(0, 5).map((x) => `${x.id} (${x.lidas} de ${x.total} linhas)`).join('; ') + '.');
    });
    reg.lidoEm = ctx.agora();
    return reg;
  }

  // ---------- consolidação: cada pacote conta UMA vez no dia ----------
  /* Um pacote passa por várias etapas (indução, balança, carregamento) e pode passar mais de uma vez em cada. No processado real
     ele conta uma só vez no dia. Tudo entra numa lista única de "já contados", nesta ordem: sorter, rejeito manual, batidos.
     Quem já está na lista não entra de novo, venha de onde vier. */
  const VERSAO_UNI = 1, VERSAO_CONS = 2;
  const normalizar = (w) => String(w || '').trim().toUpperCase();
  /** o que a esteira deixa guardado: os pacotes diferentes do sorter, hora a hora, como texto (ocupa menos) */
  const unicosDe = (dia, tmp, agora) => ({ versao: VERSAO_UNI, dia, lidoEm: agora, passagens: tmp.passagensDia, semCodigo: tmp.semCodigo, falhas: tmp.inexatas,
    diferentes: tmp.uni.reduce((n, l) => n + l.length, 0), horas: tmp.uni.map((l) => l.join(',')) });
  /* BACKLOG de turno para turno, pacote a pacote, na ordem do relógio.
     ENTRA no 1º bipe de descarga do dia. SAI na hora em que foi processado (sorter, rejeito manual ou batido) ou, se não
     passou por nenhum deles, na hora do 1º bipe de carregamento (saiu direto). O que não saiu é o backlog da virada.
     Processado sem descarga bipada no dia é contado à parte (veio de antes ou não teve bipe de descarga). */
  const BLOCOS = [{ id: 'MAD', nome: 'Madrugada · T3', janela: '00:00–06:00', de: 0, ate: 5 }, { id: 'T1', nome: 'T1', janela: '06:00–14:00', de: 6, ate: 13 },
    { id: 'T2', nome: 'T2', janela: '14:00–22:00', de: 14, ate: 21 }, { id: 'NOI', nome: 'Noite · T3', janela: '22:00–24:00', de: 22, ate: 23 }];
  const blocoDaHora = (h) => BLOCOS.findIndex((b) => h >= b.de && h <= b.ate);
  function calcularBacklog(uni, bip, bat, lst, anterior) {
    if (!lst || !lst.descarga || !lst.carga) return null;
    const mapa = (horas) => { const m = new Map(); horas.forEach((txt, h) => { if (txt) for (const w of txt.split(',')) { const k = normalizar(w); if (k && !m.has(k)) m.set(k, h); } }); return m; };
    const receb = mapa(lst.descarga), carga = mapa(lst.carga), proc = new Map(), parte = new Map();
    const processou = (w, h, de) => { const k = normalizar(w); if (!k) return; if (!parte.has(k)) parte.set(k, de); if (!proc.has(k) || h < proc.get(k)) proc.set(k, h); };
    uni.horas.forEach((txt, h) => { if (txt) for (const w of txt.split(',')) processou(w, h, 'sorter'); });
    bip.pesados.forEach((w, i) => processou(w, bip.pesadosH[i], 'manual'));
    for (const [w, h] of bat.lista) processou(w, h, 'batidos');
    const novo = () => ({ entrada: 0, recebido: 0, procDoTurno: 0, procDoBacklog: 0, diretoDoTurno: 0, diretoDoBacklog: 0, saida: 0, semDescarga: 0, semDescargaDeOntem: 0, partes: { sorter: 0, manual: 0, batidos: 0 }, pendenteDoTurno: 0 });
    const blocos = BLOCOS.map((b) => Object.assign({ id: b.id, nome: b.nome, janela: b.janela }, novo()));
    const horas = Array.from({ length: 24 }, () => ({ recebido: 0, saiu: 0, saldo: 0 }));
    const pendentes = [], antes = anterior ? new Set(String(anterior).split(',').filter(Boolean)) : null;
    let antesDoBipe = 0, depoisDeSair = 0;
    for (const [k, hr] of receb) {
      const p = proc.get(k), c = carga.get(k);
      let tipo = '', hs = 24;
      if (p !== undefined && (c === undefined || p <= c)) { tipo = 'proc'; hs = p; } else if (c !== undefined) { tipo = 'direto'; hs = c; }
      if (tipo && hs < hr) { antesDoBipe++; hs = hr; }          // bipe de descarga lançado depois: sai na própria hora da entrada
      if (tipo === 'direto' && p !== undefined) depoisDeSair++;   // carregado antes de passar pelo processo
      const br = blocoDaHora(hr), bs = tipo ? blocoDaHora(hs) : BLOCOS.length;
      blocos[br].recebido++; horas[hr].recebido++;
      for (let i = br + 1; i <= Math.min(bs, BLOCOS.length - 1); i++) blocos[i].entrada++;
      if (!tipo) { blocos[br].pendenteDoTurno++; pendentes.push(k); continue; }
      horas[hs].saiu++;
      blocos[bs][tipo === 'proc' ? (bs === br ? 'procDoTurno' : 'procDoBacklog') : (bs === br ? 'diretoDoTurno' : 'diretoDoBacklog')]++;
    }
    for (const [k, h] of proc) {
      const b = blocos[blocoDaHora(h)]; b.partes[parte.get(k)]++;
      if (!receb.has(k)) { b.semDescarga++; if (antes && antes.has(k)) b.semDescargaDeOntem++; }
    }
    let saldo = 0; for (const h of horas) { saldo += h.recebido - h.saiu; h.saldo = saldo; }
    const furos = [];
    blocos.forEach((b, i) => {
      b.saida = b.entrada + b.recebido - b.procDoTurno - b.procDoBacklog - b.diretoDoTurno - b.diretoDoBacklog;
      if (i + 1 < blocos.length && b.saida !== blocos[i + 1].entrada) furos.push(`${b.nome}: sai ${b.saida} e o seguinte recebe ${blocos[i + 1].entrada}`);
    });
    const soma = (f) => blocos.reduce((n, b) => n + b[f], 0);
    const total = { recebido: receb.size, procDoRecebido: soma('procDoTurno') + soma('procDoBacklog'), diretoDoRecebido: soma('diretoDoTurno') + soma('diretoDoBacklog'), pendente: pendentes.length, semDescarga: soma('semDescarga'), processado: proc.size, antesDoBipe, processadoDepoisDeSair: depoisDeSair };
    if (total.recebido !== total.procDoRecebido + total.diretoDoRecebido + total.pendente) furos.push('recebido não fecha com processado + direto + pendente');
    if (total.processado !== total.procDoRecebido + total.processadoDepoisDeSair + total.semDescarga) furos.push('processado não fecha com o do recebido + o sem descarga no dia');
    if (blocos[blocos.length - 1].saida !== total.pendente) furos.push('o saldo do último turno não é o pendente do dia');
    const lidos = Object.values(bip.descarga.horas || {}).reduce((n, x) => n + (x.novos || 0), 0);
    if (lidos !== receb.size) furos.push(`a lista de recebidos tem ${receb.size} e as bipagens somam ${lidos}`);
    let ontem = null;
    if (antes) {
      let processadoHoje = 0, direto = 0, rebipado = 0;
      for (const k of antes) { if (receb.has(k)) rebipado++; else if (proc.has(k)) processadoHoje++; else if (carga.has(k)) direto++; }
      ontem = { pendente: antes.size, processado: processadoHoje, direto, rebipado, aindaParado: antes.size - processadoHoje - direto - rebipado };
    }
    return { blocos, horas, total, ontem, furos, pendentes: pendentes.join(',') };
  }

  function consolidar(uni, bip, bat, agora, lst, anterior) {
    if (!uni || uni.versao !== VERSAO_UNI || uni.falhas) throw new Error('lista do sorter incompleta');
    if (!bip || !bip.completa || !bip.pesados || !bip.pesadosH || bip.pesadosH.length !== bip.pesados.length) throw new Error('rejeito manual sem a hora de cada pacote');
    if (!bat || bat.falhas || !bat.lista) throw new Error('batidos incompletos');
    const contado = new Set(), horas = { sorter: new Array(24).fill(0), manual: new Array(24).fill(0), batidos: new Array(24).fill(0) }, repetidos = { sorter: 0, manual: 0, batidos: 0 };
    const entrar = (parte, w, h) => { const k = normalizar(w); if (!k) return; if (contado.has(k)) { repetidos[parte]++; return; } contado.add(k); horas[parte][h]++; };
    uni.horas.forEach((txt, h) => { if (txt) for (const w of txt.split(',')) entrar('sorter', w, h); });
    bip.pesados.forEach((w, i) => entrar('manual', w, bip.pesadosH[i]));
    for (const [w, h] of bat.lista) entrar('batidos', w, h);
    const partes = {}; for (const k in horas) partes[k] = horas[k].reduce((a, b) => a + b, 0);
    const total = partes.sorter + partes.manual + partes.batidos;
    if (total !== contado.size) throw new Error('a soma das partes não bate com os pacotes diferentes');
    // passagens do sorter que repetem um pacote já contado
    repetidos.sorter += uni.passagens - uni.semCodigo - uni.diferentes;
    const backlog = calcularBacklog(uni, bip, bat, lst, anterior);
    if (backlog && backlog.total.processado !== total) backlog.furos.push(`o backlog conta ${backlog.total.processado} processados e a consolidação ${total}`);
    return { versao: VERSAO_CONS, dia: uni.dia, lidoEm: agora, de: { uni: uni.lidoEm, bip: bip.lidoEm, bat: bat.lidoEm }, total, partes, horas, repetidos, passagens: uni.passagens, semCodigo: uni.semCodigo, backlog };
  }

  // ---------- etapa 2: esteira pacote a pacote ----------
  function horasEsteira(dia) {
    const v = W().somaDia(dia, -1);
    return HORAS_ANTES.map((h) => v + ' ' + p2(h)).concat(Array.from({ length: 24 }, (_, h) => dia + ' ' + p2(h)));
  }
  async function detalheHora(api, ctx, chave) {
    const lerFaixa = async (de, ate) => {
      const um = (p) => api.rel('sdp_center_distribution_detail', 'CenterSortingVolume', { current: p, size: 1000, startTime: de, endTime: ate, networkCode: ctx.base });
      const r = await api.paginas(um, 400);
      const m = new Map(); for (const x of r.linhas) m.set(x.waybillNo + '|' + x.scanTime + '|' + x.fallTime + '|' + x.gridNo, x);
      return { linhas: Array.from(m.values()), total: r.total, exato: m.size === r.total };
    };
    let r = await lerFaixa(chave + ':00:00', chave + ':59:59');
    if (r.exato) return r;
    const partes = [];   // a paginação repetiu/pulou: relê em fatias de 10 minutos
    for (let i = 0; i < 6; i++) partes.push(await lerFaixa(`${chave}:${i}0:00`, `${chave}:${i}9:59`));
    const linhas = [].concat.apply([], partes.map((x) => x.linhas));
    return { linhas, total: r.total, exato: linhas.length === r.total && partes.every((x) => x.exato) };
  }
  /** em qual saca a esteira colocou cada pedido (tela "Classificando informações de resultados"), até 500 pedidos por consulta */
  async function sacasDosPedidos(api, pedidos, rede, achou) {
    const d = await api.rel('sdp_ass_scan_small_upper_detail', 'SortingResultsInfo', { current: 1, size: 1000, waybillNo: pedidos });
    if (Number(d.pages) > 1) {
      if (pedidos.length < 2) throw new Error('pedido com mais de 1.000 passagens');
      const m = pedidos.length >> 1; await sacasDosPedidos(api, pedidos.slice(0, m), rede, achou); await sacasDosPedidos(api, pedidos.slice(m), rede, achou); return;
    }
    const regs = d.records || [];
    if (regs.length < (Number(d.total) || 0)) throw new Error('resultado da esteira lido pela metade');
    for (const x of regs) if (x.packageNo && (!rede || !x.networkName || x.networkName === rede)) achou.add(String(x.packageNo));
  }
  /** estado inicial: est = o que fica guardado no dia; tmp = apoio apagado quando termina */
  const novaEsteira = (dia) => ({ completa: false, feitas: [], total: horasEsteira(dia).length, sacas: [], turnos: null, divergencias: [], passagensLidas: 0 });
  const novoTmp = (dia) => ({ dia, feitas: [], uni: Array.from({ length: 24 }, () => []), passagensDia: 0, semCodigo: 0, inexatas: 0, consultados: [], turnos: { T1: { pedidos: [], inducoes: {}, entrada: 0, saida: 0 }, T2: { pedidos: [], inducoes: {}, entrada: 0, saida: 0 }, T3: { pedidos: [], inducoes: {}, entrada: 0, saida: 0 } } });

  /** processa a PRÓXIMA hora. Devolve true quando o dia terminou. reg = registro do dia (etapa 1 pronta) */
  async function passoEsteira(reg, tmp, ctx) {
    const api = cliente(ctx), dia = reg.dia;
    const est = reg.esteira || (reg.esteira = novaEsteira(dia));
    const prox = horasEsteira(dia).find((k) => !est.feitas.includes(k));
    if (!prox) { est.completa = true; return true; }
    const r = await detalheHora(api, ctx, prox);
    const doDia = prox.slice(0, 10) === dia, h = Number(prox.slice(11, 13));
    if (!r.exato) est.divergencias.push(prox + 'h: lidas ' + r.linhas.length + ' de ' + r.total + ' passagens');
    if (doDia && reg.sorter) {
      const [tot, , anormal] = reg.sorter.horas[h], rej = r.linhas.filter((x) => String(x.gridNo) === SAIDA_REJEITO).length;
      if (r.linhas.length !== tot) est.divergencias.push(prox + 'h: lista com ' + r.linhas.length + ' e resumo com ' + tot + ' passagens');
      else if (rej !== anormal) est.divergencias.push(prox + 'h: saída 208 com ' + rej + ' e resumo com ' + anormal + ' rejeitos');
    }
    const ja = new Set(tmp.consultados), novos = [];
    for (const x of r.linhas) { if (String(x.gridNo) === SAIDA_REJEITO || !x.waybillNo || ja.has(x.waybillNo)) continue; ja.add(x.waybillNo); novos.push(x.waybillNo); }
    const lotes = []; for (let i = 0; i < novos.length; i += 500) lotes.push(novos.slice(i, i + 500));
    const achou = new Set(est.sacas), rede = r.linhas.length ? r.linhas[0].networkName : '';
    await pool(lotes, 4, (l) => sacasDosPedidos(api, l, rede, achou));
    // guarda todas: se o relatório de ensacamento for relido com sacas que chegaram atrasadas, elas já estarão aqui
    est.sacas = Array.from(achou);
    tmp.consultados = Array.from(ja);
    if (doDia) {
      // as horas são lidas em ordem: o pacote entra só na hora da 1ª passagem; as seguintes não contam de novo
      const jaNoDia = new Set(); for (const l of tmp.uni) for (const w of l) jaNoDia.add(w);
      for (const x of r.linhas.slice().sort((a, b) => String(a.scanTime || '').localeCompare(String(b.scanTime || '')))) {
        tmp.passagensDia++;
        const w = normalizar(x.waybillNo); if (!w) { tmp.semCodigo++; continue; }
        if (!jaNoDia.has(w)) { jaNoDia.add(w); tmp.uni[h].push(w); }
      }
      if (!r.exato) tmp.inexatas++;
      const t = tmp.turnos[W().turnoDaHora(h)], u = new Set(t.pedidos);
      for (const x of r.linhas) { u.add(x.waybillNo); const i = x.supplyDeskCode || '?'; t.inducoes[i] = (t.inducoes[i] || 0) + 1; if (x.operateType === '进港') t.entrada++; else if (x.operateType === '出港') t.saida++; }
      t.pedidos = Array.from(u);
    }
    est.passagensLidas += r.linhas.length;
    est.feitas.push(prox); tmp.feitas = est.feitas.slice();
    if (est.feitas.length >= est.total) {
      est.completa = true;
      est.turnos = {}; for (const k of ['T1', 'T2', 'T3']) { const t = tmp.turnos[k]; est.turnos[k] = { unicos: t.pedidos.length, inducoes: t.inducoes, entrada: t.entrada, saida: t.saida }; }
    }
    return est.completa;
  }

  const API = { VERSAO, bipes, SemSessao, coletarDia, passoEsteira, novaEsteira, novoTmp, horasEsteira, cliente, coletarSorter, coletarSacas, coletarCausas, coletarServidor, SORTER_BASE, MOTIVOS, passoBipagem, novaBip, novoTmpBip, passosBip, cargaParaBase, VERSAO_BIP, balancaDe, coletarBatidos, VERSAO_BAT, consolidar, calcularBacklog, unicosDe, VERSAO_UNI, VERSAO_CONS };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.WESLEYCOLETA = API;
})(typeof self !== 'undefined' ? self : this);
