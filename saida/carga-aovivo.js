// CARREGAMENTO AO VIVO, veículo por veículo, e o que entrou para cada rota. SOMENTE LEITURA no JMS (consultas GET).
// Medido em 27/11/2026: o bipe de carregamento aparece em cerca de 30 s; cada bipe traz a base final do pacote (destsite) e,
// no carregamento, a rota (nextStation). Em 95 mil bipes, cada base final foi sempre para a mesma rota.
// Não guarda nomes de pessoas: dos bipes só saem horário, pacote, saca, base final e rota.
(function (root) {
  const INTERVALOS = [10, 15, 30, 60];
  const PARADO_MIN = 5;            // sem bipe há tantos minutos = bipagem parada
  const VISIVEL_SAIU_MIN = 60;     // veículo que saiu continua na lista por este tempo
  const DIAS_LISTA = 3;            // viagens criadas nos últimos dias (inclui a linha de ontem, usada como referência)

  /* ---------- roda DENTRO da aba do JMS ---------- */
  async function jmsCarga(o) {
    const token = localStorage.YL_TOKEN;
    if (!token) return { erro: 'sem sessão na aba do JMS: faça login e recarregue a aba' };
    const get = async (caminho, q, rota) => {
      const c = new AbortController(), t = setTimeout(() => c.abort(), 40000);
      try {
        const r = await fetch('https://gw.jtjms-br.com/transportation/' + caminho + '?' + new URLSearchParams(q), { headers: { authToken: token, lang: 'PT', langType: 'PT', timezone: 'GMT-0300', routeName: rota || 'monitoringSearch' }, signal: c.signal });
        const j = await r.json(); if (j.code !== 1) throw new Error(j.msg || ('código ' + j.code));
        return j.data || {};
      } finally { clearTimeout(t); }
    };
    const emLotes = async (l, f) => { const s = []; for (let i = 0; i < l.length; i += 4) s.push(...await Promise.all(l.slice(i, i + 4).map(f))); return s; };
    const saida = { listas: null, cargas: [], descargas: [], situacoes: [] };
    // 1) lista de viagens (só quando pedido: a cada poucos ciclos)
    if (o.listar) {
      const todas = [];
      for (let p = 1; p <= 12; p++) {
        const d = await get('tmsShipment/page', { current: p, size: 100, startDateTime: o.de + ' 00:00:00', endDateTime: o.ate + ' 23:59:59', searchType: 'manage' });
        const r = d.records || []; todas.push(...r); if (r.length < 100) break;
      }
      const semCancel = todas.filter((r) => Number(r.shipmentState) !== 5);
      saida.listas = {
        saem: semCancel.filter((r) => String(r.endCode) !== o.base && (String(r.startCode) === o.base || String(r.shipmentName || '').toUpperCase().includes(o.sigla))).map((r) => ({ id: r.shipmentNo, nome: r.shipmentName, de: r.startName, para: r.endName, passa: String(r.startCode) !== o.base, plano: r.plannedDepartureTime || null, estado: r.shipmentState, placa: r.plateNumber || '' })),
        chegam: semCancel.filter((r) => String(r.endCode) === o.base && String(r.actualArrivalTime || '').slice(0, 10) === o.ate).map((r) => ({ id: r.shipmentNo })),
      };
    }
    // 2) bipes: primeiro o total (consulta leve); a lista só é relida quando o total muda
    const bipes = async (tipo, v) => {
      const rota = tipo === 'loading' ? 'monitoringSearchView' : 'monitoringSearchUnLoading', caminho = 'trackingDeatil/' + tipo + '/scan/page';
      try {
        const total = Number((await get(caminho, { current: 1, size: 1, shipmentNo: v.id, scanNetworkCode: o.base }, rota)).total) || 0;
        if (total === v.total) return { id: v.id, total, igual: true };
        let d = { records: [] }, tam = Math.min(60000, total + 2000);
        for (let k = 0; k < 3 && total; k++) { d = await get(caminho, { current: 1, size: tam, shipmentNo: v.id, scanNetworkCode: o.base }, rota); if (!(Number(d.pages) > 1)) break; tam = Number(d.total) + 2000; }
        return { id: v.id, total, regs: (d.records || []).filter((x) => x.billCode && x.scanTime).map((x) => [x.billCode, x.scanTime, x.destsite || '', tipo === 'loading' ? x.nextStation || '' : '', x.packageCode || '']) };
      } catch (e) { return { id: v.id, erro: e && e.name === 'AbortError' ? 'o JMS não respondeu em 40 s' : String((e && e.message) || e) }; }
    };
    saida.cargas = await emLotes(o.cargas || (saida.listas ? saida.listas.saem.map((v) => ({ id: v.id, total: -1 })) : []), (v) => bipes('loading', v));
    saida.descargas = await emLotes(o.descargas || (saida.listas ? saida.listas.chegam.map((v) => ({ id: v.id, total: -1 })) : []), (v) => bipes('unloading', v));
    // 3) situação na parada da base: lacre, fim do carregamento registrado, saída, chegada à parada seguinte
    saida.situacoes = await emLotes(o.situacoes || [], async (id) => {
      try {
        const d = (await get('tmsShipment/traceDetail', { shipmentNo: id })).shipmentDetail || {}, p = d.tmsShipmentStopVOList || [], i = p.findIndex((s) => String(s.networkCode) === o.base);
        if (i < 0) return { id, foraDaBase: true };
        const a = p[i], n = p[i + 1] || {};
        return { id, destino: n.networkName || d.endName || '', lacre: a.lockTime || null, saiu: a.actualDepartureTime || a.appDepartureTime || null, fimCarga: a.optLoadEndTime || null, chegouDestino: n.actualArrivalTime || null, checkin: a.actualArrivalTime || null };
      } catch (e) { return { id, erro: String((e && e.message) || e) }; }
    });
    return saida;
  }

  /* ---------- contas (puras) ---------- */
  const seg = (s) => { if (!s) return null; const t = Date.parse(String(s).replace(' ', 'T') + 'Z'); return isNaN(t) ? null : t / 1000; };
  const texto = (s) => (s === null || s === undefined ? '' : new Date(s * 1000).toISOString().slice(0, 19).replace('T', ' '));
  // saca = bipe com lote BR…; BATIDO = volume solto/grande, bipado sem saca
  const ehSaca = (c) => /^BR/i.test(String(c || ''));
  /** resumo dos bipes de carga de um veículo: 1º bipe de cada pacote */
  function resumo(regs, agora) {
    const m = new Map(), sacas = new Set(), ensacados = new Set();
    for (const r of regs || []) { if (!m.has(r[0]) || r[1] < m.get(r[0])) m.set(r[0], r[1]); if (ehSaca(r[4])) { sacas.add(r[4]); ensacados.add(r[0]); } }
    const t = Array.from(m.values(), seg).sort((a, b) => a - b), porMinuto = new Array(30).fill(0); let u10 = 0, u1 = 0;
    for (const x of t) { const i = agora - x; if (i < 600) u10++; if (i < 60) u1++; const k = Math.floor(i / 60); if (k >= 0 && k < 30) porMinuto[29 - k]++; }
    return { n: t.length, sacas: sacas.size, emSaca: ensacados.size, batidos: t.length - ensacados.size, ini: t.length ? t[0] : null, fim: t.length ? t[t.length - 1] : null, u10, u1, porMinuto };
  }
  function pacotes(regs) {
    const m = new Map(), vezes = new Map();
    for (const r of regs || []) { vezes.set(r[0], (vezes.get(r[0]) || 0) + 1); const a = m.get(r[0]); if (!a || r[1] < a[1]) m.set(r[0], r); }
    return Array.from(m.values(), (r) => ({ pacote: r[0], hora: r[1], base: r[2] || '', rota: r[3] || '', saca: r[4] || '', bipes: vezes.get(r[0]) })).sort((a, b) => (a.hora < b.hora ? 1 : a.hora > b.hora ? -1 : a.pacote < b.pacote ? -1 : 1));
  }

  /**
   * E = {viagens:[lista], cargas: Map(id -> regs), situacoes: Map(id -> situação), descargas: Map(id -> regs)}
   * hoje = 'aaaa-mm-dd'; agora = segundos no relógio de Brasília
   */
  function calcular(E, hoje, agora) {
    const todos = E.viagens.map((v) => {
      const s = E.situacoes.get(v.id) || {}, regs = E.cargas.get(v.id) || [], r = resumo(regs, agora);
      const rotas = new Map(); for (const x of regs) if (x[3]) rotas.set(x[3], (rotas.get(x[3]) || 0) + 1);
      const rota = Array.from(rotas).sort((a, b) => b[1] - a[1])[0];
      const saiuEm = seg(s.saiu) || (s.chegouDestino && (!r.fim || seg(s.chegouDestino) > r.fim) ? seg(s.chegouDestino) : null);
      return Object.assign({}, v, { s, r, destino: s.destino || (rota && rota[0]) || v.para || '', saiuEm, foraDaBase: !!s.foraDaBase });
    }).filter((v) => !v.foraDaBase);
    // referência de cada linha: a última viagem da MESMA linha já encerrada com carga (saída OU lacre: o JMS nem sempre registra a hora da saída)
    for (const v of todos) v.encerrou = v.saiuEm || seg(v.s.lacre);
    const anteriores = todos.filter((v) => v.encerrou && v.r.n > 0);
    const referencia = (v) => anteriores.filter((a) => a.nome === v.nome && a.id !== v.id && a.encerrou < (v.encerrou || agora)).sort((a, b) => b.encerrou - a.encerrou)[0] || null;
    const veiculos = [];
    for (const v of todos) {
      const planoHoje = String(v.plano || '').slice(0, 10) === hoje, bipouHoje = v.r.fim !== null && texto(v.r.fim).slice(0, 10) === hoje;
      let tipo = null;
      if (v.saiuEm) { if (agora - v.saiuEm < VISIVEL_SAIU_MIN * 60 || (v.r.n && texto(v.saiuEm).slice(0, 10) === hoje)) tipo = 'saiu'; }
      else if (v.s.lacre) tipo = bipouHoje || planoHoje ? 'lacrada' : null;
      else if (v.r.n) { if (bipouHoje) tipo = (agora - v.r.fim) / 60 >= PARADO_MIN ? 'parada' : 'carregando'; }
      else if (planoHoje && Number(v.estado) !== 4 && (!v.passa || v.s.checkin)) tipo = 'aguardando';
      if (!tipo) continue;
      const ref = referencia(v), janela = v.r.ini ? Math.max(60, Math.min(600, agora - v.r.ini)) : 600;
      const porMin = tipo === 'carregando' ? v.r.u10 / (janela / 60) : 0, base = ref ? ref.r.n : 0, falta = base ? Math.max(0, base - v.r.n) : null;
      const atraso = v.plano && !v.saiuEm ? Math.max(0, Math.round((agora - seg(v.plano)) / 60)) : null;
      veiculos.push({ id: v.id, nome: v.nome, destino: v.destino, placa: v.placa, passa: v.passa, plano: v.plano, tipo, atraso, n: v.r.n, sacas: v.r.sacas, emSaca: v.r.emSaca, batidos: v.r.batidos, ini: v.r.ini, fim: v.r.fim, u1: v.r.u1, porMinuto: v.r.porMinuto, porMin,
        ref: base || null, refId: ref ? ref.id : null, refDia: ref ? texto(ref.encerrou).slice(0, 10) : null, pct: base ? v.r.n / base : null, falta, termina: porMin >= 1 && falta > 0 ? agora + (falta / porMin) * 60 : null, lacre: v.s.lacre || null, saiuEm: v.saiuEm, fimCarga: v.s.fimCarga || null });
    }
    const ordem = { carregando: 0, parada: 1, lacrada: 2, aguardando: 3, saiu: 4 };
    veiculos.sort((a, b) => ordem[a.tipo] - ordem[b.tipo] || (a.ini || seg(a.plano) || 0) - (b.ini || seg(b.plano) || 0) || (a.id < b.id ? -1 : 1));
    // o que entrou para cada rota: base final -> rota pelo que foi carregado
    const voto = new Map(); const carregados = new Map();   // pacote -> rota em que embarcou
    for (const v of todos) for (const x of E.cargas.get(v.id) || []) { if (x[2] && x[3]) { let m = voto.get(x[2]); if (!m) voto.set(x[2], m = new Map()); m.set(x[3], (m.get(x[3]) || 0) + 1); } carregados.set(x[0], x[3] || v.destino); }
    const rotaDe = new Map(Array.from(voto, ([d, m]) => [d, Array.from(m).sort((a, b) => b[1] - a[1])[0][0]]));
    const rotas = new Map(), visto = new Set(); let semRota = 0, entrou = 0;
    const pegar = (nome) => { let r = rotas.get(nome); if (!r) rotas.set(nome, r = { rota: nome, entrou: 0, embarcou: 0, carregadoHoje: 0, batidosHoje: 0, bases: new Map() }); return r; };
    for (const regs of E.descargas.values()) for (const x of regs) {
      if (String(x[1]).slice(0, 10) !== hoje || visto.has(x[0])) continue; visto.add(x[0]); entrou++;
      const nome = carregados.get(x[0]) || rotaDe.get(x[2]); if (!nome) { semRota++; continue; }
      const r = pegar(nome), foi = carregados.has(x[0]); r.entrou++; if (foi) r.embarcou++;
      let b = r.bases.get(x[2]); if (!b) r.bases.set(x[2], b = { base: x[2], entrou: 0, embarcou: 0 }); b.entrou++; if (foi) b.embarcou++;
    }
    const jaContou = new Set();
    for (const v of todos) for (const x of E.cargas.get(v.id) || []) if (String(x[1]).slice(0, 10) === hoje && !jaContou.has(x[0])) { jaContou.add(x[0]); const g = pegar(x[3] || v.destino || '(sem rota)'); g.carregadoHoje++; if (!ehSaca(x[4])) g.batidosHoje++; }
    return { veiculos, entrou, semRota, rotas: Array.from(rotas.values()).map((r) => ({ rota: r.rota, entrou: r.entrou, embarcou: r.embarcou, falta: r.entrou - r.embarcou, carregadoHoje: r.carregadoHoje, batidosHoje: r.batidosHoje, pct: r.entrou ? r.embarcou / r.entrou : null, bases: Array.from(r.bases.values()).sort((a, b) => (b.entrou - b.embarcou) - (a.entrou - a.embarcou)).slice(0, 12), veiculos: veiculos.filter((v) => v.destino === r.rota && (v.tipo === 'carregando' || v.tipo === 'parada')).length })).sort((a, b) => b.entrou - a.entrou || b.carregadoHoje - a.carregadoHoje) };
  }

  /* ---------- controle e tela (só no navegador) ---------- */
  const E = { viagens: [], chegam: [], cargas: new Map(), descargas: new Map(), situacoes: new Map(), totais: new Map() };
  const POR_PAGINA = 100, det = { id: null, busca: '', base: '', pag: 0, vistos: new Set(), novos: new Set() };
  let intervalo = 10, pausado = false, ocupado = false, proximo = 0, ultima = 0, ciclo = 0, falha = '', base = '53102', sigla = 'CGE', pronto = false, falhas = new Map();
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s === null || s === undefined ? '' : s).replace(/[&<>"]/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
  const nf = (n) => Math.round(Number(n) || 0).toLocaleString('pt-BR');
  const pc = (v) => (v === null ? '—' : (100 * v).toFixed(1).replace('.', ',') + '%');
  const relogioBR = () => { const p = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(new Date()); return { texto: p, dia: p.slice(0, 10), seg: seg(p) }; };
  const diaMais = (d, n) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  const hora = (s) => (s === null || s === undefined ? '—' : texto(s).slice(11, 16));
  const dur = (s) => { if (s === null || s === undefined || !isFinite(s)) return '—'; const m = Math.round(s / 60); return s < 90 ? Math.max(0, Math.round(s)) + ' s' : m < 60 ? m + ' min' : Math.floor(m / 60) + 'h' + String(m % 60).padStart(2, '0'); };

  async function lerNoJms(pedido) {
    if (root.__cargaDemo) return root.__cargaDemo(pedido);
    const abas = await chrome.tabs.query({ url: 'https://jmsbr.jtjms-br.com/*' });
    if (!abas.length) throw new Error('abra o JMS neste Chrome e faça login');
    const [inj] = await chrome.scripting.executeScript({ target: { tabId: (abas.find((t) => t.active) || abas[0]).id }, world: 'MAIN', func: jmsCarga, args: [pedido] });
    if (!inj || !inj.result) throw new Error('o JMS não respondeu; recarregue a aba do JMS');
    if (inj.result.erro) throw new Error(inj.result.erro);
    return inj.result;
  }
  function guardar(res) {
    for (const [lista, mapa, chave] of [[res.cargas, E.cargas, 'c'], [res.descargas, E.descargas, 'd']]) for (const x of lista || []) {
      if (x.erro) { falhas.set(chave + x.id, x.erro); continue; }
      falhas.delete(chave + x.id);
      if (!x.igual) mapa.set(x.id, x.regs);
      E.totais.set(chave + x.id, x.total);
    }
    for (const s of res.situacoes || []) if (!s.erro) E.situacoes.set(s.id, s);
  }
  const total = (k) => (E.totais.has(k) ? E.totais.get(k) : -1);
  async function rodar(forcar) {
    if (ocupado) return; ocupado = true; ciclo++; cabecalho();
    try {
      const hoje = relogioBR().dia, comum = { base, sigla, de: diaMais(hoje, -DIAS_LISTA), ate: hoje };
      if (!pronto || forcar || ciclo % 8 === 0) {
        // lista de viagens: quem sai pela base e quem chegou hoje
        const r = await lerNoJms(Object.assign({ listar: true, cargas: [], descargas: [] }, comum));
        E.viagens = r.listas.saem; E.chegam = r.listas.chegam.map((v) => v.id);
      }
      const antes = pronto ? calcular(E, hoje, relogioBR().seg).veiculos : [];
      const ativos = new Set(antes.filter((v) => v.tipo !== 'saiu').map((v) => v.id));
      // quentes em todo ciclo (carregando, parada, lacrada, aguardando); o resto a cada 8
      const todas = !pronto || forcar || ciclo % 8 === 0;
      const cargas = E.viagens.filter((v) => todas || ativos.has(v.id) || !E.totais.has('c' + v.id)).map((v) => ({ id: v.id, total: total('c' + v.id) }));
      const descargas = E.chegam.map((id) => ({ id, total: total('d' + id) }));
      const situacoes = E.viagens.filter((v) => !E.situacoes.has(v.id) || (ativos.has(v.id) && (ciclo % 2 === 0 || forcar)) || todas).map((v) => v.id);
      guardar(await lerNoJms(Object.assign({ cargas, descargas, situacoes }, comum)));
      pronto = true; falha = ''; ultima = Date.now();
      marcarNovos();
      if (root.PAINELSAIDA) root.PAINELSAIDA.aplicarVivo(E.cargas, E.situacoes);
    } catch (e) { falha = (e && e.message) || String(e); }
    finally { ocupado = false; proximo = Date.now() + intervalo * 1000; desenhar(); }
  }
  function cabecalho() {
    const el = $('cvInfo'); if (!el) return;
    el.innerHTML = falha ? `<b class="ruim">Não consegui ler: ${esc(falha)}</b>` : pausado ? 'pausado · clique em Continuar' : ocupado ? `<i class="cvdot lendo"></i>${pronto ? 'lendo os bipes…' : 'primeira leitura: pode levar um minuto…'}` : ultima ? `<i class="cvdot"></i>lido há ${dur((Date.now() - ultima) / 1000)} · próxima em ${Math.max(0, Math.round((proximo - Date.now()) / 1000))} s` : 'aguardando a primeira leitura';
  }
  const NOMES = { carregando: 'Carregando', parada: 'Parada', lacrada: 'Lacrada', aguardando: 'Sem bipe', saiu: 'Saiu' };
  function linha(v, agora) {
    const rot = v.tipo === 'parada' ? 'Parada há ' + dur(agora - v.fim) : NOMES[v.tipo];
    const p = v.pct === null ? null : Math.min(1, v.pct);
    const quebraTxt = v.n ? `<small class="cvquebra"><b>${nf(v.emSaca)}</b> em ${nf(v.sacas)} sacas · <b>${nf(v.batidos)}</b> batidos</small>` : '';
    const barra = v.ref ? `<div class="cvbar"><i class="${v.tipo}" style="width:${(100 * p).toFixed(1)}%"></i></div><small>referência ${nf(v.ref)} (última da linha, ${v.refDia.slice(8, 10)}/${v.refDia.slice(5, 7)}) · ${v.falta ? 'faltariam <b>' + nf(v.falta) + '</b>' : '<b>passou a referência</b>'}</small>${quebraTxt}` : `<div class="cvbar sem"></div><small>sem viagem anterior desta linha para comparar</small>${quebraTxt}`;
    const mx = Math.max(1, ...v.porMinuto);
    const plano = v.plano ? `<b>${String(v.plano).slice(11, 16)}</b><small>${String(v.plano).slice(8, 10)}/${String(v.plano).slice(5, 7)}${v.atraso ? ' · <em class="ruim">passou ' + dur(v.atraso * 60) + '</em>' : ''}</small>` : '<b>—</b>';
    const fimCol = v.tipo === 'saiu' ? `<b>${hora(v.saiuEm)}</b><small>saiu</small>` : v.tipo === 'lacrada' ? `<b>${String(v.lacre).slice(11, 16)}</b><small>lacre</small>` : v.termina ? `<b>${hora(v.termina)}</b><small>em ${dur(v.termina - agora)} · pela referência</small>` : `<b>—</b><small>${v.fimCarga ? 'fim de carga registrado ' + String(v.fimCarga).slice(11, 16) : v.tipo === 'parada' ? 'sem ritmo para prever' : ''}</small>`;
    return `<tr class="${v.tipo} cvlin ${v.id === det.id ? 'sel' : ''}" data-vid="${esc(v.id)}" tabindex="0" title="clique para ver cada pacote carregado"><td class="cvv"><span class="cvtag ${v.tipo}">${rot}</span><b>${esc(v.nome)}</b><small>${esc([v.id, v.destino && 'para ' + v.destino, v.placa].filter(Boolean).join(' · '))}${v.passa ? ' · rota de passagem' : ''}</small></td>
      <td class="cvp"><div class="cvnum"><b>${nf(v.n)}</b><span>pacotes · ${v.id === det.id ? 'fechar ▲' : 'ver ▼'}</span><strong>${pc(v.pct)}</strong></div>${barra}</td>
      <td class="cvc"><b>${nf(v.porMin)}</b><small>por minuto · ${nf(v.u1)} no último</small></td>
      <td class="cvg"><span class="cvmini" title="bipes por minuto, últimos 30 minutos">${v.porMinuto.map((q, i) => `<i style="height:${q ? Math.max(8, 100 * q / mx) : 0}%" title="há ${29 - i} min: ${q}"></i>`).join('')}</span></td>
      <td class="cvc">${fimCol}</td><td class="cvc">${v.fim ? `<b>${texto(v.fim).slice(11)}</b><small>há <span data-desde="${v.fim}">${dur(agora - v.fim)}</span></small>` : '<b>—</b><small>sem bipe</small>'}</td>
      <td class="cvc"><b>${hora(v.ini)}</b><small>${v.ini ? 'há ' + dur((v.saiuEm || agora) - v.ini) : 'início'}</small></td><td class="cvc">${plano}</td></tr>`;
  }
  function filtrarPacotes(L) {
    const q = det.busca.trim().toUpperCase();
    return L.filter((p) => (!det.base || p.base === det.base) && (!q || p.pacote.toUpperCase().includes(q) || p.saca.toUpperCase().includes(q) || p.base.toUpperCase().includes(q)));
  }
  function tabelaPacotes(L, total) {
    const paginas = Math.max(1, Math.ceil(L.length / POR_PAGINA)); det.pag = Math.min(Math.max(0, det.pag), paginas - 1);
    const ini = det.pag * POR_PAGINA, t = L.slice(ini, ini + POR_PAGINA), seta = (p, txt, off) => `<button type="button" data-pg="${p}" ${off ? 'disabled' : ''}>${txt}</button>`;
    return `<table class="cvpt"><thead><tr><th>#</th><th>Hora do bipe</th><th>Pacote</th><th>Saca</th><th>Base final</th><th>Rota</th></tr></thead><tbody>${t.map((p, i) => `<tr class="${det.novos.has(p.pacote) ? 'novo' : ''}"><td>${nf(L.length - ini - i)}</td><td>${esc(p.hora.slice(11))}<small> ${p.hora.slice(8, 10)}/${p.hora.slice(5, 7)}</small></td><td><b>${esc(p.pacote)}</b>${p.bipes > 1 ? `<small> · bipado ${p.bipes}x</small>` : ''}</td><td>${p.saca ? esc(p.saca) : '<em>batido</em>'}</td><td>${esc(p.base) || '—'}</td><td>${esc(p.rota) || '—'}</td></tr>`).join('') || '<tr><td colspan="6">Nenhum pacote com esse filtro.</td></tr>'}</tbody></table>
      <div class="cvpag"><span>${L.length ? `${nf(ini + 1)} a ${nf(ini + t.length)} de ${nf(L.length)}${L.length !== total ? ' filtrados (de ' + nf(total) + ')' : ''}` : '0 pacotes'} · do bipe mais novo para o mais antigo</span>${paginas > 1 ? `<div>${seta(0, '« Início', det.pag === 0)}${seta(det.pag - 1, '‹ Anterior', det.pag === 0)}<b>Página ${nf(det.pag + 1)} de ${nf(paginas)}</b>${seta(det.pag + 1, 'Próxima ›', det.pag >= paginas - 1)}${seta(paginas - 1, 'Fim »', det.pag >= paginas - 1)}</div>` : ''}</div>`;
  }
  function detalhe(v) {
    const todos = pacotes(E.cargas.get(v.id)), porBase = new Map(), sacas = new Set(); let soltos = 0;
    for (const p of todos) { porBase.set(p.base, (porBase.get(p.base) || 0) + 1); if (ehSaca(p.saca)) sacas.add(p.saca); else soltos++; }
    const bases = Array.from(porBase).sort((a, b) => b[1] - a[1]);
    return `<tr class="cvdet"><td colspan="8"><div class="cvdcab"><div><b>${esc(v.nome)}</b> · ${esc(v.id)} · <b>${nf(todos.length)}</b> pacotes · <b>${nf(todos.length - soltos)}</b> em ${nf(sacas.size)} sacas · <b>${nf(soltos)}</b> batidos · ${nf(bases.length)} bases finais${det.novos.size ? ` · <span class="cvnovos">${nf(det.novos.size)} novos nesta leitura</span>` : ''}</div><div><input id="cvBusca" type="search" placeholder="Buscar pacote, saca ou base" value="${esc(det.busca)}" aria-label="Buscar pacote, saca ou base"><button type="button" data-csv="${esc(v.id)}" ${todos.length ? '' : 'disabled'}>Baixar lista (CSV)</button><button type="button" data-fechar="1">Fechar</button></div></div>
      <div class="cvbases">${bases.slice(0, 24).map(([b, n]) => `<button type="button" class="${det.base === b ? 'on' : ''}" data-base="${esc(b)}">${esc(b) || '(sem base)'} <b>${nf(n)}</b></button>`).join('')}${bases.length > 24 ? `<small>+ ${nf(bases.length - 24)} bases: use a busca</small>` : ''}${det.base ? '<button type="button" class="limpa" data-base="">limpar filtro ×</button>' : ''}</div>
      <div id="cvPacotes">${tabelaPacotes(filtrarPacotes(todos), todos.length)}</div></td></tr>`;
  }
  function baixarCsv(id) {
    const v = E.viagens.find((x) => x.id === id), L = filtrarPacotes(pacotes(E.cargas.get(id)));
    const limpa = (s) => '"' + String(s).replace(/"/g, '""').replace(/^[=+\-@]/, "'$&") + '"';
    const txt = '\ufeff' + [['Viagem', 'Linha', 'Hora do bipe', 'Pacote', 'Saca', 'Base final', 'Rota', 'Vezes bipado']].concat(L.map((p) => [id, (v && v.nome) || '', p.hora, p.pacote, p.saca, p.base, p.rota, p.bipes])).map((l) => l.map(limpa).join(';')).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'text/csv;charset=utf-8' })); a.download = 'pacotes_' + id + '.csv'; a.click();
  }
  /** marca o que entrou no veículo aberto desde o desenho anterior */
  function marcarNovos() {
    if (!det.id) return;
    const ids = pacotes(E.cargas.get(det.id)).map((p) => p.pacote);
    det.novos = new Set(det.vistos.size ? ids.filter((x) => !det.vistos.has(x)) : []); det.vistos = new Set(ids);
  }

  function desenhar() {
    const el = $('cvCorpo'); if (!el) return;
    const foco = document.activeElement && document.activeElement.id === 'cvBusca' ? document.activeElement.selectionStart : null;
    cabecalho();
    if (!pronto) { el.innerHTML = `<p class="cvvazio">${falha ? 'Sem leitura ainda.' : 'Lendo o JMS: o quadro aparece aqui sozinho.'}</p>`; return; }
    const r = relogioBR(), M = calcular(E, r.dia, r.seg), V = M.veiculos;
    const em = V.filter((v) => v.tipo === 'carregando' || v.tipo === 'parada'), cont = (t) => V.filter((v) => v.tipo === t).length;
    $('cvResumo').innerHTML = `<span><b>${cont('carregando')}</b> carregando</span><span><b>${cont('parada')}</b> parados</span><span><b>${nf(em.reduce((s, v) => s + v.n, 0))}</b> bipados neles: ${nf(em.reduce((s, v) => s + v.emSaca, 0))} em ${nf(em.reduce((s, v) => s + v.sacas, 0))} sacas + <b>${nf(em.reduce((s, v) => s + v.batidos, 0))}</b> batidos</span><span>ritmo somado <b>${nf(em.reduce((s, v) => s + v.porMin, 0))}</b> por minuto</span><span><b>${cont('lacrada')}</b> lacrados</span>`;
    const aberto = new Set(Array.from(el.querySelectorAll('details[open]')).map((d) => d.dataset.rota));
    const erro = falhas.size ? `<p class="cvaviso"><b>${falhas.size} leitura(s) falharam</b> neste ciclo (${esc(Array.from(falhas.values())[0])}); os números desses veículos podem estar atrasados.</p>` : '';
    const tab = V.length ? `<table class="cvt"><thead><tr><th>Veículo</th><th>Carregado</th><th>Ritmo</th><th>Últimos 30 min</th><th>Término</th><th>Último bipe</th><th>Início</th><th>Saída planejada</th></tr></thead><tbody>${V.map((v) => linha(v, r.seg) + (v.id === det.id ? detalhe(v) : '')).join('')}</tbody></table>` : '<p class="cvvazio">Nenhum veículo carregando, lacrado, previsto para hoje ou que saiu na última hora.</p>';
    const rotas = `<h3>O que entrou para cada rota hoje</h3><p class="cvsub">Pacotes <b>descarregados hoje na base</b> (recebimento, bipe a bipe) pela rota do destino final, e quantos deles já embarcaram. Entraram ${nf(M.entrou)}${M.semRota ? `; ${nf(M.semRota)} ainda sem rota conhecida` : ''}.</p>
      <table class="cvt rotas"><thead><tr><th>Rota</th><th>Entrou hoje</th><th>Já embarcou (desses)</th><th>Falta embarcar</th><th>Progresso</th><th>Carregado hoje na rota (inclui estoque anterior)</th><th>Veículos carregando</th></tr></thead><tbody>${M.rotas.map((x) => `<tr><td class="cvv"><details data-rota="${esc(x.rota)}" ${aberto.has(x.rota) ? 'open' : ''}><summary><b>${esc(x.rota)}</b></summary>${x.bases.length ? `<ul>${x.bases.map((b) => `<li>${esc(b.base || '(sem base)')}: faltam <b>${nf(b.entrou - b.embarcou)}</b> de ${nf(b.entrou)}</li>`).join('')}</ul><small>12 bases com mais pacotes faltando</small>` : '<small>nada entrou hoje para esta rota</small>'}</details></td><td class="cvc"><b>${nf(x.entrou)}</b></td><td class="cvc"><b>${nf(x.embarcou)}</b></td><td class="cvc"><b>${nf(x.falta)}</b></td><td class="cvp"><div class="cvnum"><strong>${pc(x.pct)}</strong></div><div class="cvbar"><i class="carregando" style="width:${(100 * (x.pct || 0)).toFixed(1)}%"></i></div></td><td class="cvc"><b>${nf(x.carregadoHoje)}</b><small>${nf(x.carregadoHoje - x.batidosHoje)} em saca · ${nf(x.batidosHoje)} batidos</small></td><td class="cvc"><b>${nf(x.veiculos)}</b></td></tr>`).join('') || '<tr><td colspan="7">Nada entrou nem foi carregado hoje.</td></tr>'}</tbody></table>`;
    el.innerHTML = erro + tab + rotas;
    if (foco !== null && $('cvBusca')) { $('cvBusca').focus({ preventScroll: true }); $('cvBusca').setSelectionRange(foco, foco); }
  }
  function relogio() {
    cabecalho();
    const agora = relogioBR().seg;
    document.querySelectorAll('#cargaVivo [data-desde]').forEach((e) => { e.textContent = dur(agora - Number(e.dataset.desde)); });
    if (!pausado && !ocupado && !document.hidden && Date.now() >= proximo) rodar(false);
  }
  function iniciar() {
    if (!$('cargaVivo')) return;
    const sel = $('cvSeg'); sel.value = String(intervalo); sel.addEventListener('change', () => { if (INTERVALOS.includes(Number(sel.value))) intervalo = Number(sel.value); proximo = Date.now(); });
    $('cvPausa').addEventListener('click', (e) => { pausado = !pausado; e.target.textContent = pausado ? 'Continuar' : 'Pausar'; proximo = Date.now(); cabecalho(); });
    $('cvAgora').addEventListener('click', () => { pausado = false; $('cvPausa').textContent = 'Pausar'; rodar(true); });
    const caixa = $('cargaVivo');
    const abrir = (id) => { if (det.id === id) det.id = null; else Object.assign(det, { id, busca: '', base: '', pag: 0, vistos: new Set(), novos: new Set() }); marcarNovos(); desenhar(); };
    caixa.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b && b.dataset.fechar) { det.id = null; desenhar(); return; }
      if (b && b.dataset.csv) { baixarCsv(b.dataset.csv); return; }
      if (b && b.dataset.base !== undefined) { det.base = det.base === b.dataset.base ? '' : b.dataset.base; det.pag = 0; desenhar(); return; }
      if (b && b.dataset.pg !== undefined) { det.pag = Number(b.dataset.pg); desenhar(); return; }
      const tr = e.target.closest('tr[data-vid]'); if (tr) { e.stopPropagation(); abrir(tr.dataset.vid); }
    });
    caixa.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('tr[data-vid]')) abrir(e.target.dataset.vid); });
    caixa.addEventListener('input', (e) => { if (e.target.id !== 'cvBusca') return; det.busca = e.target.value; det.pag = 0; const todos = pacotes(E.cargas.get(det.id)); $('cvPacotes').innerHTML = tabelaPacotes(filtrarPacotes(todos), todos.length); });
    setInterval(relogio, 1000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) proximo = Date.now(); });
    desenhar();
  }

  const api = { jmsCarga, calcular, resumo, pacotes, seg, texto, iniciar, rodar };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else { root.CARGAVIVO = api; if (root.document) iniciar(); }
})(typeof globalThis !== 'undefined' ? globalThis : this);
