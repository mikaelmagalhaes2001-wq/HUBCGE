// DESCARGA AO VIVO, veículo por veículo. Somente leitura no JMS.
// A cada ciclo pergunta só o TOTAL de bipes de cada veículo (consulta leve) e relê a lista apenas quando o total muda.
// Medido em 27/11/2026: o bipe aparece no JMS em 10 a 20 s; lista de 2.700 bipes em 0,7 s e de 10.000 em 2,7 s.
// O resumo do JMS (loading/scan/list) estava muito atrasado (1.164 quando a lista já tinha 2.764): não é usado aqui.
(function (root) {
  const INTERVALOS = [10, 15, 30, 60];
  const FEITO_VISIVEL_MIN = 30;     // veículo concluído continua na lista por este tempo
  const PARADO_MIN = 5;             // sem bipe novo há tantos minutos = bipagem parada
  // pedido do usuário (02/12/2026, vale também na tela de TV): veículo que já recebeu 90% ou mais da carga sai da
  // descarga ao vivo (conta como concluído); se voltar a bipar um pouco mais depois, isso é ignorado de propósito
  const CONCLUIDO = 0.9;

  /* ---------- roda DENTRO da aba do JMS ---------- */
  async function jmsAoVivo(o) {
    const token = localStorage.YL_TOKEN;
    if (!token) return { erro: 'sem sessão na aba do JMS: faça login e recarregue a aba' };
    const pedir = async (secundaria, id, tamanho) => {
      const caminho = (secundaria ? 'tmsBranchTrackingDetail' : 'trackingDeatil') + '/unloading/scan/page';
      const c = new AbortController(), t = setTimeout(() => c.abort(), 30000);
      try {
        const r = await fetch('https://gw.jtjms-br.com/transportation/' + caminho + '?' + new URLSearchParams({ current: 1, size: tamanho, shipmentNo: id, scanNetworkCode: o.base }), { headers: { authToken: token, lang: 'PT', langType: 'PT', timezone: 'GMT-0300', routeName: secundaria ? 'brancTaskTrackSearchView' : 'monitoringSearchUnLoading' }, signal: c.signal });
        const j = await r.json();
        if (j.code !== 1) throw new Error(j.msg || ('código ' + j.code));
        return j.data || {};
      } finally { clearTimeout(t); }
    };
    // situação da viagem: o que o JMS registrou na parada da base e se o veículo já chegou a uma parada seguinte
    const situacao = async (id) => {
      const c = new AbortController(), t = setTimeout(() => c.abort(), 20000);
      try {
        const r = await fetch('https://gw.jtjms-br.com/transportation/tmsShipment/traceDetail?' + new URLSearchParams({ shipmentNo: id }), { headers: { authToken: token, lang: 'PT', langType: 'PT', timezone: 'GMT-0300', routeName: 'monitoringSearch' }, signal: c.signal });
        const j = await r.json(); if (j.code !== 1) return null;
        const d = (j.data && j.data.shipmentDetail) || {}, p = d.tmsShipmentStopVOList || [], i = p.findIndex((s) => String(s.networkCode) === String(o.base));
        if (i < 0) return null;
        const aqui = p[i], ref = aqui.actualArrivalTime || aqui.unlockTime || null;
        return { state: d.shipmentState, aarr: aqui.actualArrivalTime || null, unlock: aqui.unlockTime || null, optUnloadEnd: aqui.optUnloadEndTime || null, unloadEnd: aqui.unloadEndTime || null, unloadStart: aqui.unloadStartTime || null,
          chegouDepois: ref ? p.slice(i + 1).map((s) => s.actualArrivalTime).filter((x) => x && x > ref).sort()[0] || null : null };
      } catch (_) { return null; } finally { clearTimeout(t); }
    };
    const um = async (v) => {
      try {
        const det = v.det ? await situacao(v.id) : null;
        if (v.soSituacao) return { id: v.id, soSituacao: true, det };
        let total = Number((await pedir(false, v.id, 1)).total) || 0, usarSec = false;
        if (v.sec) { const b = Number((await pedir(true, v.id, 1)).total) || 0; if (b > total) { total = b; usarSec = true; } }
        if (!v.forcar && total === v.total) return { id: v.id, total, igual: true, det };
        let d = null, tam = 50000;
        for (let k = 0; k < 3; k++) { d = await pedir(usarSec, v.id, tam); if (!(Number(d.pages) > 1)) break; tam = Number(d.total) + 2000; }
        // 1º bipe de cada pacote, em segundos (o horário do JMS é o de Brasília, tratado como relógio de parede)
        const primeiro = new Map(), sacas = new Set();
        for (const x of d.records || []) {
          if (!x.scanTime || !x.billCode) continue;
          if (!primeiro.has(x.billCode) || x.scanTime < primeiro.get(x.billCode)) primeiro.set(x.billCode, x.scanTime);
          if (x.packageCode) sacas.add(x.packageCode);
        }
        const tempos = Array.from(primeiro.values(), (s) => Date.parse(String(s).replace(' ', 'T') + 'Z') / 1000).sort((a, b) => a - b);
        return { id: v.id, total: Number(d.total) || total, tempos, sacas: sacas.size, det };
      } catch (e) { return { id: v.id, det: null, erro: e && e.name === 'AbortError' ? 'o JMS não respondeu em 30 s' : String((e && e.message) || e) }; }
    };
    const saida = [];
    for (let i = 0; i < o.lista.length; i += 4) saida.push(...await Promise.all(o.lista.slice(i, i + 4).map(um)));
    return { veiculos: saida };
  }

  /* ---------- contas (puras) ---------- */
  const paraSeg = (s) => { if (!s) return null; const t = Date.parse(String(s).replace(' ', 'T') + 'Z'); return isNaN(t) ? null : t / 1000; };
  const paraTexto = (s) => (s === null || s === undefined ? null : new Date(s * 1000).toISOString().slice(0, 19).replace('T', ' '));
  // mesma regra da coleta completa: só vale bipe depois do check-in/deslacre, a não ser que METADE da carga já tivesse sido bipada antes (registro atrasado)
  function resumir(tempos, chegada, deslacre, carga, agora) {
    let piso = Math.max(paraSeg(chegada) || 0, paraSeg(deslacre) || 0) || null;
    let antes = piso ? tempos.filter((x) => x < piso).length : 0;
    const checkinAtrasado = carga > 0 && antes >= carga / 2;
    if (checkinAtrasado) { piso = null; antes = 0; }
    const l = piso ? tempos.filter((x) => x >= piso) : tempos;
    const porMinuto = new Array(30).fill(0);
    let u10 = 0, u1 = 0;
    for (const x of l) { const idade = agora - x; if (idade < 600) u10++; if (idade < 60) u1++; const m = Math.floor(idade / 60); if (m >= 0 && m < 30) porMinuto[29 - m]++; }
    return { n: l.length, ini: l.length ? l[0] : null, fim: l.length ? l[l.length - 1] : null, antes, checkinAtrasado, u10, u1, porMinuto };
  }
  /** ritmo (pacotes por minuto) dos últimos 10 minutos, previsão de término e há quanto tempo está parado */
  function ritmo(r, carga, agora) {
    const falta = Math.max(0, (carga || 0) - r.n);
    if (!r.n) return { porMin: 0, falta, paradoMin: null, terminaEm: null };
    const janela = Math.max(60, Math.min(600, agora - r.ini));
    const porMin = r.u10 / (janela / 60), paradoMin = Math.max(0, (agora - r.fim) / 60);
    const andando = porMin >= 1 && paradoMin < PARADO_MIN;
    return { porMin: andando ? porMin : 0, falta, paradoMin, terminaEm: andando && falta > 0 ? (falta / porMin) * 60 : null };
  }

  /* ---------- controle e tela (só no navegador) ---------- */
  const cache = new Map();          // id -> {total, tempos, sacas, resumo, lidoEm, erro}
  let ctx = null, intervalo = 10, pausado = false, ocupado = false, proximo = 0, ultimaLeitura = 0, ultimaConta = 0, ciclo = 0, falha = '';

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s === null || s === undefined ? '' : s).replace(/[&<>"]/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
  const nf = (n) => Math.round(Number(n) || 0).toLocaleString('pt-BR');
  const agoraSeg = () => root.D.now().getTime() / 1000;
  const hora = (s) => (s === null || s === undefined ? '—' : paraTexto(s).slice(11, 16));
  const duracao = (seg) => { if (seg === null || seg === undefined || !isFinite(seg)) return '—'; const m = Math.round(seg / 60); return seg < 90 ? Math.max(0, Math.round(seg)) + ' s' : m < 60 ? m + ' min' : Math.floor(m / 60) + 'h' + String(m % 60).padStart(2, '0'); };
  const diaHoje = () => root.D.now().toISOString().slice(0, 10);
  const ehHoje = () => root.D.S.day === diaHoje();

  function veiculos() {
    const S = root.D.S; if (!S.A || !ehHoje()) return [];
    const itens = new Map((S.items || []).map((i) => [i.id, i])), agora = agoraSeg(), mapaC = daCarteira();
    return S.A.trips.map((t) => {
      const it = itens.get(t.id), dx = t.dx || {}; if (!it) return null;
      const LC = mapaC && mapaC.get(t.id); if (LC && LC.parada) return null; // 1 h ou mais sem bipar: sai da descarga ao vivo; volta sozinho se voltar a bipar
      const carga = Number(dx.carregado) || (it.legC && Number(it.legC.n)) || Number(it.qtd) || 0;
      // conta direto aqui (sem depender da carteira, para valer também na tela de TV): 90%+ recebido = concluído, fora da lista
      if (carga > 0 && (Number(dx.feito) || 0) >= carga * CONCLUIDO) return null;
      const recente = t.status === 'DESCARREGADO' && dx.fim && agora - dx.fim.getTime() / 1000 < FEITO_VISIVEL_MIN * 60;
      if (!(t.status === 'DESCARREGANDO' || t.status === 'NO PATIO' || recente)) return null;
      return { t, it, tipo: t.status === 'DESCARREGANDO' ? 'descarregando' : t.status === 'NO PATIO' ? 'patio' : 'feito', carga };
    }).filter(Boolean);
  }
  // a conta dos cartões (previsao/carteira.js), quando já está pronta
  const daCarteira = () => { const c = ehHoje() && root.carteiraDoPainel ? root.carteiraDoPainel('DIA') : null; return c ? new Map(c.linhas.map((l) => [l.id, l])) : null; };
  const lidoPeloContador = (id) => { const rec = root.RECEBIDO && root.RECEBIDO.resumo(root.D.S.day); return (rec && rec.r && rec.r.porId[id]) || null; };
  // veículos que não estão na lista do dia (chegaram antes) e ainda têm descarga: aparecem aqui também
  function deAntes(mapa) {
    if (!mapa) return [];
    return Array.from(mapa.values()).filter((l) => !l.noPainel && l.falta > 0 && (l.onde === 'descarregando' || l.onde === 'patio')).sort((a, b) => (a.onde === b.onde ? b.falta - a.falta : a.onde === 'descarregando' ? -1 : 1));
  }
  function linhaDeAntes(l) {
    const x = lidoPeloContador(l.id), bip = x ? x.bip : 0, p = l.carga ? Math.min(100, 100 * bip / l.carga) : 0;
    const agora = agoraSeg(), meiaNoite = Math.floor(agora / 86400) * 86400, ult = x && x.ultimo !== null ? meiaNoite + x.ultimo : null;
    const cls = l.onde === 'patio' ? 'espera' : 'andando', estado = l.onde === 'patio' ? 'No pátio, sem bipe' : 'Descarregando';
    const chegou = l.chegada ? 'chegou ' + String(l.chegada).slice(8, 10) + '/' + String(l.chegada).slice(5, 7) + ' ' + String(l.chegada).slice(11, 16) : 'chegada não registrada';
    return `<tr class="${cls}">
      <td class="avv"><span class="avtag ${cls}">${estado}</span><b>${esc(l.nome || l.id)}</b><small>${esc([l.id, l.origem].filter(Boolean).join(' · '))} · ${chegou}</small></td>
      <td class="avp"><div class="avnum"><b>${nf(bip)}</b><span>de ${nf(l.carga)}</span><strong>${p.toFixed(1).replace('.', ',')}%</strong></div><div class="avbar"><i class="${cls}" style="width:${p.toFixed(2)}%"></i></div><small>faltam <b>${nf(l.falta)}</b> pacotes</small></td>
      <td class="avc"><b>—</b><small></small></td><td class="avg"></td><td class="avc"><b>—</b><small></small></td>
      <td class="avc">${ult !== null ? `<b>${paraTexto(ult).slice(11)}</b><small>há <span data-desde="${ult}">${duracao(agora - ult)}</span></small>` : '<b>—</b><small>sem bipe hoje</small>'}</td>
      <td class="avc"><b>—</b><small></small></td></tr>`;
  }
  /** as mesmas linhas da descarga ao vivo, em dados (a tela de TV desenha do jeito dela) */
  function lidos() {
    const mapa = daCarteira(), agora = agoraSeg(), meiaNoite = Math.floor(agora / 86400) * 86400;
    const doDia = veiculos().map((v) => {
      const c = cache.get(v.t.id), r = (c && c.resumo) || null, L = mapa && mapa.get(v.t.id), x = L ? lidoPeloContador(v.t.id) : null;
      const carga = x ? L.carga : v.carga;
      return Object.assign(v, { carga, bip: x ? x.bip : r ? r.n : Number((v.t.dx || {}).feito) || 0, r, R: r ? ritmo(r, carga, agora) : null, sacas: c ? c.sacas : 0, erro: c ? c.erro : '', chegada: chegadaDe(v.it), ultimo: r && r.fim ? r.fim : x && x.ultimo !== null ? meiaNoite + x.ultimo : null });
    });
    return doDia.concat(deAntes(mapa).map((l) => {
      const x = lidoPeloContador(l.id);
      return { t: { id: l.id, name: l.nome, origin: l.origem }, it: { name: l.nome, origin: l.origem }, tipo: l.onde === 'patio' ? 'patio' : 'descarregando', deAntes: true, carga: l.carga, bip: x ? x.bip : 0, r: null, R: null, sacas: 0, erro: '', chegada: l.chegada, ultimo: x && x.ultimo !== null ? meiaNoite + x.ultimo : null };
    }));
  }
  const chegadaDe = (it) => { const cs = (it.stops || []).find((s) => String(s.code) === String(root.D.S.cfg.baseCode)); return it.aarr || (cs && cs.aarr) || null; };

  /** aplica na viagem a situação lida ao vivo; devolve true se algo mudou */
  function aplicarSituacao(it, d) {
    if (!it || !d) return false;
    let mudou = false;
    for (const k of ['state', 'aarr', 'unlock', 'optUnloadEnd', 'unloadEnd', 'unloadStart', 'chegouDepois']) if (d[k] !== null && d[k] !== undefined && String(it[k]) !== String(d[k])) { it[k] = d[k]; mudou = true; }
    const cs = (it.stops || []).find((s) => String(s.code) === String(root.D.S.cfg.baseCode));
    if (cs) { if (d.aarr) cs.aarr = d.aarr; if (d.unlock) cs.unlock = d.unlock; }
    return mudou;
  }
  /** viagens que ainda não estão na base (ou sem bipe): só a situação é consultada, para o check-in aparecer sozinho */
  function aCaminho() {
    const S = root.D.S; if (!S.A || !ehHoje()) return [];
    const itens = new Map((S.items || []).map((i) => [i.id, i]));
    // inclui quem a previsão jogou para outro dia: se chegar antes, o check-in é percebido e ele volta para hoje
    return (S.A.pool || S.A.trips).filter((t) => t.status === 'EM TRANSITO' || (t.status === 'CARREGADA' && t.adep)).map((t) => itens.get(t.id)).filter((it) => it && !it.sec);
  }

  /** grava o que foi lido ao vivo na viagem, para o resto do painel (cartões, tabela) usar o mesmo número */
  function aplicar(items) {
    let mudou = false;
    for (const it of items || []) {
      const c = cache.get(it.id); if (!c || !c.tempos) continue;
      const carga = (it.legC && Number(it.legC.n)) || Number(it.qtd) || 0;
      const r = resumir(c.tempos, chegadaDe(it), it.unlock, carga, agoraSeg());
      c.resumo = r;
      if (it.scanD && Number(it.scanD.total) > c.total) continue;      // a coleta completa é mais nova
      const antes = it.scanD ? it.scanD.n + '|' + it.scanD.fim : '';
      it.scanD = { n: r.n, ini: paraTexto(r.ini), fim: paraTexto(r.fim), antes: r.antes, checkinAtrasado: r.checkinAtrasado, total: c.total, sacas: c.sacas, semCarga: it.scanD ? it.scanD.semCarga : 0, pend: 0, min: 0, lista: true, aoVivo: true };
      it.descargaNaoLida = false;
      if (antes !== it.scanD.n + '|' + it.scanD.fim) mudou = true;
    }
    return mudou;
  }

  async function lerNoJms(lista) {
    if (root.D.S.demo) return demonstracao(lista);
    const tabs = await chrome.tabs.query({ url: 'https://jmsbr.jtjms-br.com/*' });
    if (!tabs.length) throw new Error('abra o JMS neste Chrome e faça login');
    const tab = tabs.find((t) => t.active) || tabs[0];
    const [inj] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, world: 'MAIN', func: jmsAoVivo, args: [{ base: String(root.D.S.cfg.baseCode).trim(), lista }] });
    if (!inj || !inj.result) throw new Error('o JMS não respondeu; recarregue a aba do JMS');
    if (inj.result.erro) throw new Error(inj.result.erro);
    return inj.result.veiculos;
  }
  // modo demonstração: simula a bipagem andando, para ver a tela sem o JMS
  function demonstracao(lista) {
    return lista.map((v, k) => {
      if (v.soSituacao) return { id: v.id, soSituacao: true, det: null };
      const x = veiculos().find((y) => y.t.id === v.id); if (!x) return { id: v.id, total: v.total, igual: true };
      const agora = agoraSeg(), c = cache.get(v.id);
      if (x.tipo === 'patio') return { id: v.id, total: 0, tempos: [], sacas: 0 };
      const piso = Math.max(paraSeg(chegadaDe(x.it)) || 0, paraSeg(x.it.unlock) || 0, agora - 2400);
      let tempos = c && c.tempos ? c.tempos.slice() : null;
      if (!tempos) { const n = Math.round(x.carga * (0.25 + (k % 5) * 0.13)); const fim = agora - (k % 4 === 3 ? 700 : 15); tempos = Array.from({ length: n }, (_, i) => piso + (i + 1) * (fim - piso) / n); }
      else if (k % 4 !== 3) { const novos = Math.min(x.carga - tempos.length, 12 + (k * 7) % 40); for (let i = 0; i < novos; i++) tempos.push(agora - 12 + i * 0.1); }
      return { id: v.id, total: tempos.length, tempos, sacas: Math.round(tempos.length / 40) };
    });
  }

  async function rodar(forcar) {
    if (ocupado || !ctx) return;
    const vs = veiculos(), rota = aCaminho();
    if (!vs.length && !rota.length) { proximo = Date.now() + intervalo * 1000; desenhar(); return; }
    ocupado = true; ciclo++; desenharCabecalho();
    try {
      // bipes: TODOS os veículos na base em todo ciclo (o total é uma consulta leve; a lista só é relida quando ele muda).
      // situação (chegada, deslacre, término, parada seguinte): a cada 2 ciclos na base e a cada 3 para quem está a caminho.
      const pedidos = vs.filter((v) => forcar || v.tipo !== 'feito' || !cache.has(v.t.id) || ciclo % 3 === 0).map((v) => { const c = cache.get(v.t.id); return { id: v.t.id, sec: !!v.it.sec, total: c && c.tempos ? c.total : -1, forcar: !(c && c.tempos), det: !v.it.sec && v.tipo !== 'feito' && (forcar || ciclo % 2 === 1) }; });
      if (forcar || ciclo % 3 === 1) for (const it of rota) pedidos.push({ id: it.id, soSituacao: true, det: true });
      const lidos = await lerNoJms(pedidos);
      let mudouSituacao = false;
      const porId = new Map((root.D.S.items || []).map((i) => [i.id, i]));
      for (const r of lidos) {
        if (r.det && aplicarSituacao(porId.get(r.id), r.det)) mudouSituacao = true;
        if (r.soSituacao) continue;
        const c = cache.get(r.id) || {};
        if (r.erro) { c.erro = r.erro; cache.set(r.id, c); continue; }
        c.erro = ''; c.lidoEm = Date.now();
        if (!r.igual) { c.total = r.total; c.tempos = r.tempos; c.sacas = r.sacas; }
        cache.set(r.id, c);
      }
      falha = ''; ultimaLeitura = Date.now();
      const mudouBipes = aplicar(root.D.S.items);
      if (mudouBipes || mudouSituacao || Date.now() - ultimaConta > 60000) { ultimaConta = Date.now(); root.D.recalcular(); ctx.renderLive(); }
    } catch (e) { falha = (e && e.message) || String(e); }
    finally { ocupado = false; proximo = Date.now() + intervalo * 1000; desenhar(); }
  }

  function desenharCabecalho() {
    const el = $('avInfo'); if (!el) return;
    const ha = ultimaLeitura ? duracao((Date.now() - ultimaLeitura) / 1000) : null;
    el.innerHTML = falha ? `<b class="ruim">Não consegui ler agora: ${esc(falha)}</b>` : pausado ? 'pausado · clique em Continuar' : ocupado ? '<i class="avdot lendo"></i>lendo os bipes…' : ha ? `<i class="avdot"></i>lido há ${ha} · próxima em ${Math.max(0, Math.round((proximo - Date.now()) / 1000))} s` : 'aguardando a primeira leitura';
  }
  function barrinhas(porMinuto) {
    const mx = Math.max(1, ...porMinuto);
    return `<span class="avmini" title="bipes por minuto, últimos 30 minutos">${porMinuto.map((v, i) => `<i style="height:${v ? Math.max(8, 100 * v / mx) : 0}%" title="há ${29 - i} min: ${v}"></i>`).join('')}</span>`;
  }
  function linha(v, mapa) {
    const c = cache.get(v.t.id), agora = agoraSeg();
    const r = c && c.resumo ? c.resumo : null, dx = v.t.dx || {};
    const L = mapa && mapa.get(v.t.id), x = L ? lidoPeloContador(v.t.id) : null;
    const bip = x ? x.bip : r ? r.n : Number(dx.feito) || 0, carga = x ? L.carga : v.carga, p = carga ? Math.min(100, 100 * bip / carga) : 0;
    const R = r ? ritmo(r, carga, agora) : null;
    let estado, cls, previsao = '—', previsaoSub = '';
    if (v.tipo === 'feito') { estado = 'Concluída'; cls = 'ok'; previsao = dx.fim ? hora(dx.fim.getTime() / 1000) : '—'; previsaoSub = 'terminou'; }
    else if (!bip) { estado = 'No pátio, sem bipe'; cls = 'espera'; const ch = paraSeg(chegadaDe(v.it)); previsaoSub = ch ? 'chegou há ' + duracao(agora - ch) : ''; }
    else if (R && R.paradoMin !== null && R.paradoMin >= PARADO_MIN) { estado = 'Parada há ' + duracao(R.paradoMin * 60); cls = 'parada'; const resta = Math.max(0, (root.JMS_CORE.DESC_SEM_BIPAR_MIN || 60) - R.paradoMin); previsaoSub = resta >= 1 ? 'sem bipar: conclui em ' + duracao(resta * 60) : 'concluindo'; }
    else { estado = 'Descarregando'; cls = 'andando'; if (R && R.terminaEm !== null) { previsao = hora(agora + R.terminaEm); previsaoSub = 'em ' + duracao(R.terminaEm); } else if (R && R.falta === 0) { previsaoSub = 'tudo bipado'; } }
    const veic = [v.t.id, v.it.origin || v.t.origin, v.it.plate].filter(Boolean).join(' · ');
    const ultimo = r && r.fim ? `<b>${paraTexto(r.fim).slice(11)}</b><small>há <span data-desde="${r.fim}">${duracao(agora - r.fim)}</span></small>` : '<b>—</b><small>sem bipe</small>';
    return `<tr class="${cls}" data-open="${esc(v.t.id)}" tabindex="0">
      <td class="avv"><span class="avtag ${cls}">${estado}</span><b>${esc(v.it.name || v.t.name || v.t.id)}</b><small>${esc(veic)}</small></td>
      <td class="avp"><div class="avnum"><b>${nf(bip)}</b><span>de ${nf(carga)}</span><strong>${p.toFixed(1).replace('.', ',')}%</strong></div><div class="avbar"><i class="${cls}" style="width:${p.toFixed(2)}%"></i></div><small>faltam <b>${nf(Math.max(0, carga - bip))}</b> pacotes${c && c.sacas ? ' · ' + nf(c.sacas) + ' sacas bipadas' : ''}${c && c.erro ? ' · <em class="ruim">leitura falhou: ' + esc(c.erro) + '</em>' : ''}</small></td>
      <td class="avc"><b>${R && R.porMin ? nf(R.porMin) : '0'}</b><small>por minuto${r ? ' · ' + nf(r.u1) + ' no último' : ''}</small></td>
      <td class="avg">${r ? barrinhas(r.porMinuto) : ''}</td>
      <td class="avc"><b>${previsao}</b><small>${previsaoSub}</small></td>
      <td class="avc">${ultimo}</td>
      <td class="avc"><b>${r && r.ini ? hora(r.ini) : dx.inicio ? hora(dx.inicio.getTime() / 1000) : '—'}</b><small>${r && r.ini ? 'há ' + duracao((v.tipo === 'feito' && r.fim ? r.fim : agora) - r.ini) : 'início'}</small></td></tr>`;
  }
  function desenhar() {
    const caixa = $('aoVivo'); if (!caixa) return;
    caixa.hidden = !(root.D.S.A);
    if (!root.D.S.A) return;
    const vs = veiculos(), ordem = { descarregando: 0, patio: 1, feito: 2 };
    // ordem estável (quem começou ou chegou primeiro fica em cima): a linha não troca de lugar a cada leitura
    const quando = (v) => (v.tipo === 'patio' ? paraSeg(chegadaDe(v.it)) : v.t.dx && v.t.dx.inicio ? v.t.dx.inicio.getTime() / 1000 : paraSeg(v.it.unlock) || paraSeg(chegadaDe(v.it))) || 0;
    vs.sort((a, b) => ordem[a.tipo] - ordem[b.tipo] || quando(a) - quando(b) || (a.t.id < b.t.id ? -1 : 1));
    const emDesc = vs.filter((v) => v.tipo === 'descarregando'), agora = agoraSeg();
    const mapa = daCarteira(), antigos = deAntes(mapa), antDesc = antigos.filter((l) => l.onde === 'descarregando');
    let bip = 0, carga = 0, vel = 0;
    for (const v of emDesc) { const c = cache.get(v.t.id), r = c && c.resumo, L = mapa && mapa.get(v.t.id), x = L ? lidoPeloContador(v.t.id) : null, cg = x ? L.carga : v.carga; bip += Math.min(cg || Infinity, x ? x.bip : r ? r.n : Number((v.t.dx || {}).feito) || 0); carga += cg; if (r) vel += ritmo(r, v.carga, agora).porMin; }
    for (const l of antDesc) { bip += l.carga - l.falta; carga += l.carga; }
    $('avResumo').innerHTML = ehHoje() ? `<span><b>${emDesc.length + antDesc.length}</b> descarregando</span><span><b>${nf(bip)}</b> de ${nf(carga)} bipados${carga ? ` (<b>${(100 * bip / carga).toFixed(1).replace('.', ',')}%</b>)` : ''}</span><span>ritmo somado <b>${nf(vel)}</b> por minuto</span><span><b>${vs.filter((v) => v.tipo === 'patio').length + antigos.length - antDesc.length}</b> no pátio</span>` : '';
    const seg = (ehHoje() && root.D.S.A.seguiram) || [];
    const avisoSeg = seg.length ? `<p class="avseguiu"><b>${seg.length === 1 ? 'Passou pela base e seguiu viagem sem descarregar' : seg.length + ' veículos passaram pela base e seguiram sem descarregar'}</b> (fora do pátio e do volume previsto; confirme com a operação): ${seg.map((x) => `${esc(x.name)} · ${esc(x.id)} · chegou aqui ${esc(String(x.chegada || '').slice(11, 16))}, chegou à parada seguinte ${esc(String(x.seguinte).slice(11, 16))} · carga ${nf(x.qtd)}`).join(' | ')}</p>` : '';
    $('avCorpo').innerHTML = avisoSeg + (!ehHoje() ? '<p class="avvazio">O acompanhamento ao vivo vale para o dia de hoje.</p>' : !vs.length && !antigos.length ? '<p class="avvazio">Nenhum veículo descarregando, no pátio ou concluído nos últimos 30 minutos.</p>'
      : `<table class="avt"><thead><tr><th>Veículo</th><th>Descarregado</th><th>Ritmo</th><th>Últimos 30 min</th><th>Previsão de término</th><th>Último bipe</th><th>Início</th></tr></thead><tbody>${vs.map((v) => linha(v, mapa)).join('')}${antigos.map(linhaDeAntes).join('')}</tbody></table>`);
    desenharCabecalho();
  }
  function relogio() {
    if (!ctx) return;
    desenharCabecalho();
    const agora = agoraSeg();
    document.querySelectorAll('#aoVivo [data-desde]').forEach((e) => { e.textContent = duracao(agora - Number(e.dataset.desde)); });
    if (!pausado && !ocupado && !document.hidden && root.D.S.A && Date.now() >= proximo) rodar(false);
  }
  async function iniciar(c) {
    ctx = c;
    try { const g = await root.U.store.get(['avIntervalo2']); if (INTERVALOS.includes(Number(g.avIntervalo2))) intervalo = Number(g.avIntervalo2); } catch (_) { /* sem armazenamento */ }
    const sel = $('avSeg'); if (sel) { sel.value = String(intervalo); sel.addEventListener('change', () => { intervalo = Number(sel.value); proximo = Date.now(); root.U.store.set({ avIntervalo2: intervalo }); }); }
    $('avPausa').addEventListener('click', (e) => { pausado = !pausado; e.target.textContent = pausado ? 'Continuar' : 'Pausar'; proximo = Date.now(); desenharCabecalho(); });
    $('avAgora').addEventListener('click', () => { pausado = false; $('avPausa').textContent = 'Pausar'; rodar(true); });
    setInterval(relogio, 1000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) proximo = Date.now(); });
    desenhar();
  }

  const api = { lidos, estado: () => ({ falha, ultimaLeitura }), iniciar, desenhar, aplicar, aplicarSituacao, rodar, jmsAoVivo, resumir, ritmo, paraSeg, paraTexto, PARADO_MIN };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.AOVIVO = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
