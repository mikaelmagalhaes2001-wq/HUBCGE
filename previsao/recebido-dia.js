// RECEBIDO NO DIA, BIPE A BIPE (pedido do usuário, 29/11/2026). SOMENTE LEITURA no JMS.
// Conta os bipes de descarga na base lidos na lista de CADA veículo, não importa o dia em que ele chegou: o pacote entra no
// dia e no turno do bipe de recebimento dele e conta uma vez no dia (em dois veículos, fica no do 1º bipe).
// Por que existe: os cartões do painel somam só os veículos do dia. Em 29/11 às 18:28 isso dava 65.597, e o recebido real
// era 117.179: 50.411 vinham de veículos que chegaram antes e 1.171 de veículos sem chegada registrada.
// Ao vivo: a cada ciclo pergunta o TOTAL de bipes de cada veículo (consulta leve) e só relê a lista quando ele muda.
(function (root) {
  const CICLO_S = 15, DESCOBRIR_S = 300, LOTE = 12, CALMA_MIN = 20, VOLTA_CALMOS = 4, CHAVE = 'recebidoDia1', PRAZO_ABA = 150000;

  /* ---------- roda DENTRO da aba do JMS (não usa nada de fora da função) ---------- */
  async function jmsRecebidos(o) {
    const token = String(localStorage.getItem('YL_TOKEN') || '').replace(/^"|"$/g, '').replace(/^\s*(authtoken:?)\s*/i, '').trim();
    if (!token) return { erro: 'sem sessão na aba do JMS: faça login e recarregue a aba' };
    const base = String(o.base), dia = o.dia;
    const dorme = (t) => new Promise((r) => setTimeout(r, t));
    const req = async (caminho, rota, q, corpo) => {
      let ultimo = '';
      for (let t = 0; t < 3; t++) {
        if (t) await dorme(1200 * t);
        const c = new AbortController(), relogio = setTimeout(() => c.abort(), 40000);
        try {
          const init = { method: corpo ? 'POST' : 'GET', headers: { authToken: token, lang: 'PT', langType: 'PT', timezone: 'GMT-0300', routeName: rota, 'Content-Type': 'application/json;charset=UTF-8' }, signal: c.signal };
          if (corpo) init.body = JSON.stringify(corpo);
          const r = await fetch('https://gw.jtjms-br.com/transportation/' + caminho + (q ? '?' + new URLSearchParams(q) : ''), init);
          if (r.status === 401) return Promise.reject(new Error('sessão do JMS expirada'));
          const j = await r.json();
          if (j.code !== 1) { ultimo = 'JMS respondeu código ' + j.code; continue; }
          return j.data || {};
        } catch (e) { ultimo = e && e.name === 'AbortError' ? 'o JMS não respondeu em 40 s' : String((e && e.message) || e); }
        finally { clearTimeout(relogio); }
      }
      throw new Error(ultimo);
    };
    const emLotes = async (lista, n, f) => { let i = 0; await Promise.all(Array.from({ length: Math.min(n, lista.length) }, async () => { while (i < lista.length) { const k = i++; await f(lista[k], k); } })); };
    const soma = (d, n) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
    const entre = (s, a, b) => { const d = String(s || '').slice(0, 10); return !!d && d >= a && d <= b; };

    // 1) quais veículos podem ter bipe de descarga na base neste dia
    if (o.descobrir) {
      try {
        const paginas = async (um) => {
          const a = await um(1), n = Math.min(Number(a.pages) || 1, 150), saida = [a.records || []];
          const resto = []; for (let p = 2; p <= n; p++) resto.push(p);
          await emLotes(resto, 4, async (p) => { saida[p - 1] = (await um(p)).records || []; });
          return { linhas: [].concat.apply([], saida), cortado: (Number(a.pages) || 1) > n };
        };
        const faixa = (de, ate) => paginas((p) => req('tmsShipment/page', 'monitoringSearch', { current: p, size: 100, startDateTime: de + ' 00:00:00', endDateTime: ate + ' 23:59:59', searchType: 'manage' }));
        const a = await faixa(soma(dia, -6), soma(dia, 2)), b = await faixa(soma(dia, -30), soma(dia, -7));
        const s = await paginas((p) => req('tmsBranchTrackingDetail/page', 'brancTaskTrackSearch', null, { current: p, size: 100, startDepartureTime: soma(dia, -4) + ' 00:00:00', endDepartureTime: soma(dia, 1) + ' 23:59:59', countryId: '1' }));
        const m = new Map();
        for (const r of a.linhas.concat(b.linhas)) {
          if (Number(r.shipmentState) === 5 || m.has(r.shipmentNo)) continue;
          const aqui = String(r.endCode) === base, saiDaqui = String(r.startCode) === base;
          const chegada = r.actualArrivalTime || r.actualUnlockTime || '';
          if (aqui) { if (!entre(chegada || r.plannedArrivalTime, soma(dia, -3), soma(dia, 1))) continue; }
          else if (saiDaqui || !entre(r.actualDepartureTime || r.plannedDepartureTime, soma(dia, -4), soma(dia, 1))) continue;
          m.set(r.shipmentNo, { id: r.shipmentNo, sec: false, passa: !aqui, nome: r.shipmentName || '', origem: r.startName || '', placa: r.plateNumber || '', chegada: aqui ? chegada : '' });
        }
        for (const r of s.linhas) {
          if (Number(r.shipmentState) === 5 || String(r.endCode) !== base || m.has(r.shipmentNo)) continue;
          const chegada = r.actualArrivalTime || r.appArrivalTime || r.unlockTime || '';
          if (!entre(chegada || r.plannedArrivalTime, soma(dia, -3), soma(dia, 1))) continue;
          m.set(r.shipmentNo, { id: r.shipmentNo, sec: true, passa: false, nome: r.shipmentName || r.lineName || '', origem: r.startName || '', placa: r.plateNumber || '', chegada });
        }
        return { candidatos: Array.from(m.values()), cortado: a.cortado || b.cortado || s.cortado };
      } catch (e) { return { erro: 'lista de viagens: ' + String((e && e.message) || e) }; }
    }

    // 2) bipes de descarga de cada veículo do lote
    const pedir = (ramo, id, tamanho) => req((ramo ? 'tmsBranchTrackingDetail' : 'trackingDeatil') + '/unloading/scan/page', ramo ? 'brancTaskTrackSearchView' : 'monitoringSearchUnLoading', { current: 1, size: tamanho, shipmentNo: id, scanNetworkCode: base });
    const inteira = async (ramo, id) => {
      let tam = 50000, d = null;
      for (let k = 0; k < 3; k++) { d = await pedir(ramo, id, tam); if (!(Number(d.pages) > 1)) break; tam = Number(d.total) + 2000; }
      const regs = d.records || [];
      if (regs.length < (Number(d.total) || 0)) throw new Error('bipes lidos pela metade');
      return regs;
    };
    const saida = [];
    await emLotes(o.lista, 4, async (v) => {
      try {
        let total = Number((await pedir(false, v.id, 1)).total) || 0;
        if (v.sec) total += Number((await pedir(true, v.id, 1)).total) || 0;   // secundária: um endereço traz só parte
        const r = { id: v.id, total };
        if (total === v.total) r.igual = true;
        else {
          let regs = total ? await inteira(false, v.id) : [];
          if (total && v.sec) regs = regs.concat(await inteira(true, v.id));
          const primeiro = new Map();
          for (const x of regs) { const q = x.scanTime, b = x.billCode; if (!q || !b) continue; const a = primeiro.get(b); if (!a || q < a) primeiro.set(b, q); }
          const codigos = [], horas = [];
          let antes = 0, depois = 0;
          for (const [b, q] of primeiro) {
            if (/^BR\d{11}$/.test(b)) continue;                    // etiqueta de saca não é pacote
            const d = String(q).slice(0, 10);
            if (d < dia) antes++; else if (d > dia) depois++;
            else { codigos.push(b); horas.push(Number(q.slice(11, 13)) * 3600 + Number(q.slice(14, 16)) * 60 + Number(q.slice(17, 19))); }
          }
          r.codigos = codigos.join(','); r.horas = horas; r.antes = antes; r.depois = depois;
        }
        // parada da base: dá a chegada AQUI (rota que passa) e se o veículo já seguiu viagem; com ela, a carga a descarregar aqui
        const querCarga = v.verCarga && (total > 0 || !!v.chegada);
        if ((v.verChegada && total) || querCarga) {
          const det = await req('tmsShipment/traceDetail', 'monitoringSearch', { shipmentNo: v.id });
          const paradas = ((det.shipmentDetail || {}).tmsShipmentStopVOList || []).slice().sort((a, b) => (a.sortNum || 0) - (b.sortNum || 0));
          const i = paradas.findIndex((x) => String(x.networkCode) === base), p = paradas[i] || {};
          const aqui = p.actualArrivalTime || p.unlockTime || '';
          if (aqui) r.chegada = aqui;
          if (querCarga) {
            r.saiu = !!aqui && paradas.slice(i + 1).some((x) => x.actualArrivalTime && x.actualArrivalTime > aqui);
            // carga que vem para a base, a MESMA conta do Análises Wesley: tudo carregado antes, menos o que desceu no caminho
            // (e, com a base no meio da rota, menos o que desceu depois dela)
            const linhas = await req('trackingDeatil/loading/scan/list', 'monitoringSearchView', { shipmentNo: v.id });
            const L = Array.isArray(linhas) ? linhas : [], pos = new Map(paradas.map((x, k) => [String(x.networkCode), k]));
            const soma = (tipo, quais) => L.filter((x) => String(x.loadingTypeName) === tipo && quais(String(x.scanNetworkCode))).reduce((n, x) => n + (Number(x.scanWaybillNum) || 0), 0);
            let n = 0;
            if (i > 0) { const antes = (c) => pos.has(c) && pos.get(c) < i, depois = (c) => pos.has(c) && pos.get(c) > i; n = soma('1', antes) - soma('2', antes) - soma('2', depois); }
            r.carga = n > 0 ? n : soma('1', (c) => c !== base);
          }
        }
        saida.push(r);
      } catch (e) { saida.push({ id: v.id, erro: String((e && e.message) || e) }); }
    });
    return { veiculos: saida };
  }

  /* ---------- contas (puras) ---------- */
  const turnoDaHora = (h) => (h >= 6 && h < 14 ? 'T1' : h >= 14 && h < 22 ? 'T2' : 'T3');
  /** veiculos = [{id, nome, origem, placa, sec, chegada, codigos, horas, antes, depois}] */
  function contar(veiculos, dia) {
    const todos = [];
    veiculos.forEach((v, k) => { if (!v.codigos) return; const c = v.codigos.split(','); for (let i = 0; i < c.length; i++) todos.push([v.horas[i], c[i], k]); });
    todos.sort((a, b) => a[0] - b[0]);
    const vistos = new Set(), por = new Map();
    const R = { dia, total: 0, repetidos: 0, ultimo: null, turnos: { T1: 0, T2: 0, T3: 0 }, horas: new Array(24).fill(0), grupos: { hoje: 0, antes: 0, sem: 0 }, veiculos: [], porId: {} };
    // porId, de TODOS os veículos lidos: n = contados no dia; bip = tudo que o veículo já teve bipado até o dia (é o que sai do pendente dele)
    for (const v of veiculos) R.porId[v.id] = { n: 0, bip: (v.codigos ? v.codigos.split(',').length : 0) + (v.antes || 0), turnos: { T1: 0, T2: 0, T3: 0 }, ultimo: null };
    for (const [seg, codigo, k] of todos) {
      let x = por.get(k); if (!x) por.set(k, (x = { n: 0, rep: 0, turnos: { T1: 0, T2: 0, T3: 0 }, ini: seg, fim: seg }));
      if (vistos.has(codigo)) { x.rep++; R.repetidos++; continue; }
      vistos.add(codigo);
      const h = Math.floor(seg / 3600), t = turnoDaHora(h);
      x.n++; x.turnos[t]++; x.fim = seg; R.total++; R.turnos[t]++; R.horas[h]++;
      if (R.ultimo === null || seg > R.ultimo) R.ultimo = seg;
    }
    for (const [k, x] of por) {
      Object.assign(R.porId[veiculos[k].id], { n: x.n, turnos: x.turnos, ultimo: x.fim });
      if (!x.n) continue;
      const v = veiculos[k], d = String(v.chegada || '').slice(0, 10);
      // chegada registrada depois do dia (check-in atrasado) fica junto de "sem chegada": no dia do bipe ela ainda não existia
      const grupo = d === dia ? 'hoje' : d && d < dia ? 'antes' : 'sem';
      R.grupos[grupo] += x.n;
      R.veiculos.push(Object.assign({ id: v.id, nome: v.nome, origem: v.origem, placa: v.placa, sec: v.sec, chegada: v.chegada || '', grupo, antes: v.antes || 0, depois: v.depois || 0 }, x));
    }
    R.veiculos.sort((a, b) => b.n - a.n);
    return R;
  }
  const hhmmss = (s) => (s === null || s === undefined ? '—' : [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((n) => String(n).padStart(2, '0')).join(':'));

  /* ---------- controle (só no navegador) ---------- */
  // completo = o dia já foi lido por inteiro uma vez. Depois disso NÃO volta a falso: veículo novo ou falha de leitura só marcam
  // o número como incompleto (≥); os cartões nunca voltam para a soma só dos veículos do dia (era isso que fazia "voltar a 60 mil").
  const E = { dia: '', base: '', cand: new Map(), lidos: new Map(), ruins: new Set(), resultado: null, descobertoEm: 0, ciclo: 0, ocupado: false, erro: '', feitos: 0, aLer: 0, completo: false, retomado: false, inicioEm: 0, concluidoEm: 0, lidoEm: 0, mudou: false, gravadoEm: 0, cortado: false };
  let ctx = null, relogio = null, proximo = 0;
  const abasRuins = new Map();
  const hojeBR = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());

  async function noJms(pedido) {
    const abas = await root.chrome.tabs.query({ url: 'https://jmsbr.jtjms-br.com/*' });
    if (!abas.length) throw new Error('abra o JMS neste Chrome e faça login');
    const boas = abas.filter((t) => !t.discarded && !(abasRuins.get(t.id) > Date.now())).sort((a, b) => (b.active ? 1 : 0) - (a.active ? 1 : 0));
    let ultimo = new Error('as abas do JMS não responderam: recarregue a aba do JMS');
    for (const aba of boas.slice(0, 2)) {
      let prazo;
      try {
        const s = await Promise.race([root.chrome.scripting.executeScript({ target: { tabId: aba.id }, world: 'MAIN', func: jmsRecebidos, args: [pedido] }),
          new Promise((_, no) => { prazo = setTimeout(() => no(new Error('a aba do JMS não respondeu')), PRAZO_ABA); })]);
        const r = s && s[0] && s[0].result;
        if (!r) throw new Error('a aba do JMS não respondeu');
        if (r.erro) { ultimo = new Error(r.erro); continue; }
        return r;
      } catch (e) { ultimo = e; abasRuins.set(aba.id, Date.now() + 3 * 60000); }
      finally { clearTimeout(prazo); }
    }
    throw ultimo;
  }

  function zerar(dia, base) { Object.assign(E, { dia, base, cand: new Map(), lidos: new Map(), ruins: new Set(), resultado: null, descobertoEm: 0, ciclo: 0, erro: '', feitos: 0, aLer: 0, completo: false, retomado: false, inicioEm: Date.now(), concluidoEm: 0, lidoEm: 0, mudou: false, gravadoEm: 0, cortado: false }); }
  const semLeitura = () => Array.from(E.ruins).filter((id) => E.cand.has(id)).length;
  const tentados = () => Array.from(E.cand.keys()).filter((id) => E.lidos.has(id) || E.ruins.has(id)).length;
  /** primeira leitura terminou: todos tentados e no máximo 1 em cada 10 sem resposta (os que faltam são tentados de novo) */
  const fechou = () => E.cand.size > 0 && tentados() >= E.cand.size && semLeitura() <= Math.max(3, Math.floor(E.cand.size / 10));
  function recontar() {
    E.resultado = contar(Array.from(E.lidos.entries()).map(([id, l]) => Object.assign({}, E.cand.get(id) || l.info || { id }, l)), E.dia);
  }
  async function guardar() {
    // grava também no meio da primeira leitura: reabrir a tela continua de onde parou
    if (!E.mudou || E.dia !== hojeBR() || Date.now() - E.gravadoEm < (E.completo ? 60000 : 20000)) return;
    E.mudou = false; E.gravadoEm = Date.now();
    try { await root.chrome.storage.local.set({ [CHAVE]: { dia: E.dia, base: E.base, completo: E.completo, cand: Array.from(E.cand.values()), lidos: Array.from(E.lidos.entries()), lidoEm: E.lidoEm } }); } catch (_) { /* sem armazenamento: relê ao reabrir */ }
  }
  async function retomar() {
    try {
      const g = (await root.chrome.storage.local.get(CHAVE))[CHAVE];
      if (!g || g.dia !== E.dia || g.base !== E.base) return;
      E.cand = new Map(g.cand.map((c) => [c.id, c])); E.lidos = new Map(g.lidos.map(([id, l]) => [id, Object.assign(l, { visto: 0 })])); E.lidoEm = g.lidoEm; E.completo = g.completo !== false;
      E.retomado = true;   // leitura guardada: os números aparecem, marcados como "conferindo" até todos serem relidos
      recontar();
    } catch (_) { /* sem armazenamento */ }
  }

  // veículo FORA da lista do dia do painel: precisa da carga e de saber se seguiu viagem, para o pendente dele entrar na conta.
  // Relê a cada 5 min enquanto ele não seguiu.
  function faltaCarga(c, l, painel, agora) {
    if (!painel || painel.has(c.id) || c.sec) return false;
    if (!(c.chegada || (l && l.total > 0))) return false;
    return !l || !l.cargaEm || (!l.saiu && E.dia === hojeBR() && agora - l.cargaEm > DESCOBRIR_S * 1000);
  }
  const noPainel = () => (ctx && ctx.noPainel ? ctx.noPainel() : null);
  const semCarga = () => { const p = noPainel(); return p ? Array.from(E.cand.values()).filter((c) => { const l = E.lidos.get(c.id); return faltaCarga(c, l, p, Date.now()) && !(l && l.cargaEm); }).length : 0; };

  /** veículos a consultar neste ciclo: novos, com bipe recente ou sem a carga sempre; parados há mais de 20 min, um a cada 4 ciclos */
  function fila(agora) {
    const painel = noPainel();
    return Array.from(E.cand.values()).filter((c, k) => {
      const l = E.lidos.get(c.id);
      if (!l || !l.visto || faltaCarga(c, l, painel, agora)) return true;
      if (E.dia !== hojeBR()) return false;
      return (l.mudouEm && agora - l.mudouEm < CALMA_MIN * 60000) || (E.ciclo + k) % VOLTA_CALMOS === 0;
    }).map((c) => { const l = E.lidos.get(c.id); return { id: c.id, sec: c.sec, total: l ? l.total : -1, chegada: c.chegada || '', verChegada: c.passa && !c.chegada, verCarga: faltaCarga(c, l, painel, agora) || (!l && !!painel && !painel.has(c.id) && !c.sec) }; });
  }

  async function rodar() {
    if (E.ocupado || !ctx) return;
    const dia = String(ctx.dia()), base = String(ctx.base()).trim();
    if (!dia || dia > hojeBR()) { if (E.dia !== dia) { zerar(dia, base); ctx.mudou(); } return; }
    if (E.dia !== dia || E.base !== base) { zerar(dia, base); await retomar(); ctx.mudou(); }
    if (ctx.noPainel && !ctx.noPainel()) return;                          // espera a lista do dia do painel, para saber quem está fora dela
    if (E.completo && !E.retomado && dia !== hojeBR() && !semLeitura() && !semCarga()) return; // dia fechado e lido: não muda mais
    E.ocupado = true; E.ciclo++;
    try {
      if (!E.cand.size || Date.now() - E.descobertoEm > DESCOBRIR_S * 1000) {
        const d = await noJms({ base, dia, descobrir: true });
        if (E.dia !== dia) return;
        for (const c of d.candidatos) { const a = E.cand.get(c.id); E.cand.set(c.id, a && a.chegada && !c.chegada ? Object.assign(c, { chegada: a.chegada }) : c); }
        E.cortado = d.cortado; E.descobertoEm = Date.now();
      }
      const lista = fila(Date.now()), primeira = !E.completo;
      E.aLer = E.cand.size; E.feitos = tentados();
      if (primeira) ctx.mudou();
      for (let i = 0; i < lista.length; i += LOTE) {
        const r = await noJms({ base, dia, lista: lista.slice(i, i + LOTE) });
        if (String(ctx.dia()) !== dia) return;
        let mudou = false;
        for (const v of r.veiculos) {
          if (v.erro) { E.ruins.add(v.id); continue; }
          E.ruins.delete(v.id);
          const c = E.cand.get(v.id), a = E.lidos.get(v.id);
          if (v.chegada && c && c.chegada !== v.chegada) { c.chegada = v.chegada; mudou = true; }
          const carga = v.carga === undefined ? null : { carga: v.carga, saiu: !!v.saiu, cargaEm: Date.now() };
          if (v.igual && a) {
            a.visto = Date.now();
            if (carga) { if (a.carga !== carga.carga || a.saiu !== carga.saiu) mudou = true; Object.assign(a, carga); }
            continue;
          }
          // "mudou" só quando já havia leitura: na primeira, todos pareceriam ativos
          E.lidos.set(v.id, Object.assign({ carga: a ? a.carga : undefined, saiu: a ? a.saiu : undefined, cargaEm: a ? a.cargaEm : 0 }, { total: v.total, codigos: v.codigos || '', horas: v.horas || [], antes: v.antes || 0, depois: v.depois || 0, visto: Date.now(), mudouEm: a ? Date.now() : (v.horas && v.horas.length && dia === hojeBR() ? Date.now() : 0), info: c }, carga || {}));
          mudou = true;
        }
        E.feitos = tentados();
        if (mudou) { E.mudou = true; recontar(); }
        E.erro = '';
        if (primeira || E.retomado) { await guardar(); ctx.mudou(); }
        else if (mudou) ctx.mudou();
      }
      E.erro = ''; E.retomado = false;
      if (!E.completo && fechou()) { E.completo = true; E.mudou = true; }
      if (E.completo && !E.concluidoEm) E.concluidoEm = Date.now();
      E.lidoEm = Date.now();
      if (!E.resultado) recontar();
      await guardar();
      ctx.mudou();
    } catch (e) { E.erro = String((e && e.message) || e); ctx.mudou(); }
    finally { E.ocupado = false; proximo = Date.now() + CICLO_S * 1000; }
  }

  /** c = { dia: () => 'aaaa-mm-dd', base: () => '53102', mudou: () => redesenha } */
  function iniciar(c) {
    ctx = c;
    if (relogio) return;
    relogio = setInterval(() => { if (!E.ocupado && (E.dia !== String(ctx.dia()) || (!root.document.hidden && Date.now() >= proximo))) rodar(); }, 1000);
    rodar();
  }
  /** o que a tela mostra para um dia. exato = todos os veículos lidos e nenhum com falha */
  function resumo(dia) {
    if (!ctx || E.dia !== dia) return null;
    const falta = semCarga();
    const veiculos = Array.from(E.lidos.entries()).map(([id, l]) => { const c = E.cand.get(id) || l.info || {}; return { id, nome: c.nome, origem: c.origem, placa: c.placa, sec: c.sec, chegada: c.chegada || '', carga: l.carga, saiu: l.saiu }; });
    const falhas = semLeitura();
    // reconferidos: depois de reabrir, quantos da leitura guardada já foram relidos
    const reconferidos = E.retomado ? Array.from(E.lidos.values()).filter((l) => l.visto).length : null;
    return { r: E.resultado, veiculos, semCarga: falta, completo: E.completo, conferindo: E.retomado, reconferidos, exato: E.completo && !E.retomado && !falhas && !E.cortado, falhas, cortado: E.cortado, erro: E.erro, feitos: E.feitos, candidatos: E.cand.size, inicioEm: E.inicioEm, concluidoEm: E.concluidoEm, lidoEm: E.lidoEm, ocupado: E.ocupado };
  }

  const api = { jmsRecebidos, contar, turnoDaHora, hhmmss, iniciar, resumo, rodar, _estado: E };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.RECEBIDO = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
