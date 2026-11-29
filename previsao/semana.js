// RECEBIMENTO DIA A DIA: 7 dias para trás (realizado), hoje e 7 para frente (projeção). SOMENTE LEITURA no JMS.
// Realizado = bipes de descarga na base, no dia da chegada do veículo. Projeção = viagens que o JMS já tem:
//  · carga no JMS (viagem já carregada) · sem carga: mediana do que a MESMA linha entregou nos últimos 7 dias (estimativa);
//  · dia previsto: previsão de chegada do JMS para quem já saiu; senão o planejado + atraso/adiantamento típico da linha.
// O JMS só tem viagens poucos dias à frente (27/11: 28/11 com 18, 29/11 com 17 sem carga, 30/11 com 3). Nos dias sem viagem
// aparece apenas a REFERÊNCIA do mesmo dia da semana anterior, marcada como tal. Não guarda nomes de pessoas.
(function (root) {
  const ATRAS = 7, FRENTE = 7, RELER_MS = 10 * 60e3, CHAVE = 'semanaCache3';

  /* ---------- roda DENTRO da aba do JMS ---------- */
  async function jmsSemana(o) {
    const token = localStorage.YL_TOKEN;
    if (!token) return { erro: 'sem sessão na aba do JMS: faça login e recarregue a aba' };
    const get = async (caminho, q, rota) => {
      let erro;
      for (let t = 0; t < 3; t++) {
        if (t) await new Promise((r) => setTimeout(r, 1500 * t));
        const c = new AbortController(), to = setTimeout(() => c.abort(), 30000);
        try {
          const r = await fetch('https://gw.jtjms-br.com/transportation/' + caminho + '?' + new URLSearchParams(q), { headers: { authToken: token, lang: 'PT', langType: 'PT', timezone: 'GMT-0300', routeName: rota || 'monitoringSearch' }, signal: c.signal });
          const j = await r.json(); if (j.code !== 1) throw new Error(j.msg || ('código ' + j.code));
          return j.data || {};
        } catch (e) { erro = e; } finally { clearTimeout(to); }
      }
      throw erro;
    };
    const lotes = async (l, f) => { const s = []; for (let i = 0; i < l.length; i += 5) s.push(...await Promise.all(l.slice(i, i + 5).map(f))); return s; };
    const todas = new Map();
    for (let p = 1; p <= 30; p++) {
      const d = await get('tmsShipment/page', { current: p, size: 100, startDateTime: o.de + ' 00:00:00', endDateTime: o.ate + ' 23:59:59', searchType: 'manage' });
      const r = d.records || []; for (const x of r) todas.set(x.shipmentNo, x); if (r.length < 100) break;
    }
    // muitas viagens não têm check-in registrado, só o deslacre: ele vale como chegada, como nos cartões
    const v = Array.from(todas.values()).filter((r) => Number(r.shipmentState) !== 5 && String(r.startCode) !== o.base && (String(r.endCode) === o.base || String(r.shipmentName || '').toUpperCase().includes(o.sigla)))
      .map((r) => ({ id: r.shipmentNo, linha: r.shipmentName || '', origem: r.startName || '', passa: String(r.endCode) !== o.base, plano: r.plannedArrivalTime || null, planoSaida: r.plannedDepartureTime || null, saiu: r.actualDepartureTime || null, chegou: r.actualArrivalTime || r.actualUnlockTime || null, carga: Number(r.scanMainWaybillNum) || 0, previsao: null, recebido: null, semParada: false }));
    // só interessa o que pode cair na janela
    const perto = v.filter((x) => { const d = String(x.chegou || x.plano || '').slice(0, 10); return d >= o.janDe && d <= o.janAte; });
    const erros = [];
    // parada da base: para rota de passagem (horários da própria base) e para quem está a caminho (previsão do JMS)
    await lotes(perto.filter((x) => (x.passa && !o.cache[x.id]) || (!x.passa && x.saiu && !x.chegou)), async (x) => {
      try {
        const p = ((await get('tmsShipment/traceDetail', { shipmentNo: x.id })).shipmentDetail || {}).tmsShipmentStopVOList || [];
        const a = p.find((s) => String(s.networkCode) === o.base);
        if (!a) { x.semParada = true; return; }
        if (x.passa) { x.plano = a.plannedArrivalTime || null; x.chegou = a.actualArrivalTime || a.unlockTime || null; x.carga = 0; }
        x.previsao = a.estimateArrivalTime || null;
      } catch (e) { erros.push('parada ' + x.id); if (x.passa) x.semParada = true; }
    });
    for (const x of perto) if (x.passa && o.cache[x.id]) Object.assign(x, o.cache[x.id]);
    // recebido: bipes de descarga na base de quem chegou nos dias passados e hoje
    await lotes(perto.filter((x) => !x.semParada && x.chegou && x.chegou.slice(0, 10) >= o.janDe), async (x) => {
      const c = o.cache[x.id]; if (c && c.recebido !== null && c.recebido !== undefined) { x.recebido = c.recebido; return; }
      try { x.recebido = Number((await get('trackingDeatil/unloading/scan/page', { current: 1, size: 1, shipmentNo: x.id, scanNetworkCode: o.base }, 'monitoringSearchUnLoading')).total) || 0; } catch (e) { erros.push('bipes ' + x.id); }
    });
    return { viagens: perto.filter((x) => !x.semParada), erros: erros.length };
  }

  /* ---------- contas (puras) ---------- */
  const dia = (s) => String(s || '').slice(0, 10);
  const ms = (s) => (s ? Date.parse(String(s).replace(' ', 'T') + 'Z') : NaN);
  const somaDia = (d, n) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  const mediana = (l) => { if (!l.length) return null; const s = l.slice().sort((a, b) => a - b), m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  /** viagens = saída de jmsSemana; agora = 'aaaa-mm-dd hh:mm:ss' (Brasília); hojePainel = {recebido, falta} do próprio painel, quando houver */
  function calcular(viagens, agora, tol, hojePainel, previsoes) {
    const hoje = dia(agora), tolMin = Number(tol) || 15;
    const dias = []; for (let i = -ATRAS; i <= FRENTE; i++) dias.push({ dia: somaDia(hoje, i), rel: i, planejado: 0, recebido: 0, confirmado: 0, estimado: 0, viagens: 0, noPrazo: 0, atrasadas: 0, adiantadas: 0, deAntes: 0, deDepois: 0, semVolume: 0, noJms: 0, referencia: null });
    const por = new Map(dias.map((d) => [d.dia, d]));
    // histórico por linha: o que entregou e quanto atrasou/adiantou nos últimos 7 dias (só quem já chegou antes de hoje)
    // o JMS escreve a mesma linha de dois jeitos (CGE-0500-1 e CGE0500(1)): compara sem pontuação
    const chaveLinha = (l) => String(l || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const hist = new Map();
    for (const v of viagens) {
      if (!v.chegou || dia(v.chegou) >= hoje || dia(v.chegou) < somaDia(hoje, -ATRAS)) continue;
      let h = hist.get(chaveLinha(v.linha)); if (!h) hist.set(chaveLinha(v.linha), h = { vol: [], atraso: [] });
      if (v.recebido > 0) h.vol.push(v.recebido);
      if (v.plano) h.atraso.push((ms(v.chegou) - ms(v.plano)) / 60000);
    }
    const volLinha = (l) => { const h = hist.get(chaveLinha(l)); return h && h.vol.length ? Math.round(mediana(h.vol)) : null; };
    const atrasoLinha = (l) => { const h = hist.get(chaveLinha(l)); return h && h.atraso.length >= 2 ? mediana(h.atraso) : 0; };
    const classificar = (d, quando, plano) => {
      if (!plano) return;
      const dif = (ms(quando) - ms(plano)) / 60000;
      if (dif > tolMin) d.atrasadas++; else if (dif < -tolMin) d.adiantadas++; else d.noPrazo++;
      if (dia(plano) < d.dia) d.deAntes++; else if (dia(plano) > d.dia) d.deDepois++;
    };
    const futuras = [];
    for (const original of viagens) {
      const doPainelV = previsoes && previsoes.get(original.id);
      // check-in que o painel já viu e esta leitura ainda não: sai da projeção na hora
      const v = !original.chegou && doPainelV && doPainelV.chegou ? Object.assign({}, original, { chegou: doPainelV.chegou }) : original;
      const p = por.get(dia(v.plano));
      if (p) { p.noJms++; if (!v.passa) p.planejado += v.carga; }
      if (v.chegou) {
        const d = por.get(dia(v.chegou)); if (!d || d.rel > 0) continue;
        d.viagens++; d.recebido += v.recebido || 0; classificar(d, v.chegou, v.plano);
        if (d.rel === 0) { const total = !v.passa && v.carga ? v.carga : v.recebido || 0; d.confirmado += Math.max(0, total - (v.recebido || 0)); }
        continue;
      }
      if (!v.plano) continue;
      // ainda não chegou. Planejada há mais de um dia e nunca saiu = viagem esquecida no sistema: não projeta
      const dp = doPainelV && doPainelV.quando ? doPainelV : null;
      if (!v.saiu && !dp && dia(v.plano) < somaDia(hoje, -1)) continue;
      let quando = null, fonte = '';
      if (dp) { quando = dp.quando; fonte = dp.fonte; }
      else if (v.saiu && v.previsao) { quando = v.previsao; fonte = 'previsão do JMS'; }
      else { quando = new Date(ms(v.plano) + atrasoLinha(v.linha) * 60000).toISOString().slice(0, 19).replace('T', ' '); fonte = atrasoLinha(v.linha) ? 'plano + atraso típico da linha' : 'plano'; }
      if (quando < agora) { quando = agora; fonte = 'atrasada: esperada a partir de agora'; }
      const d = por.get(dia(quando)); if (!d) continue;
      d.viagens++; classificar(d, quando, v.plano);
      const est = !v.passa && v.carga > 0 ? null : volLinha(v.linha);
      if (!v.passa && v.carga > 0) d.confirmado += v.carga; else if (est !== null) d.estimado += est; else if (!v.passa) d.semVolume++;
      futuras.push({ id: v.id, linha: v.linha, dia: d.dia, plano: v.plano, quando, fonte });
    }
    const h0 = por.get(hoje);
    if (hojePainel) { h0.recebido = hojePainel.recebido; h0.confirmado = hojePainel.falta; h0.estimado = 0; h0.doPainel = true; }
    for (const d of dias) if (d.rel > 0) { const r = por.get(somaDia(d.dia, -7)); if (r) d.referencia = r.rel < 0 ? r.recebido : r.rel === 0 ? r.recebido + r.confirmado + r.estimado : null; }
    const passados = dias.filter((d) => d.rel < 0), chegadas = passados.reduce((s, d) => s + d.noPrazo + d.atrasadas + d.adiantadas, 0);
    return { hoje, dias, futuras,
      media7: Math.round(passados.reduce((s, d) => s + d.recebido, 0) / (passados.length || 1)),
      recebido7: passados.reduce((s, d) => s + d.recebido, 0), chegadas7: chegadas,
      atrasadas7: passados.reduce((s, d) => s + d.atrasadas, 0), adiantadas7: passados.reduce((s, d) => s + d.adiantadas, 0),
      ultimoComViagem: dias.filter((d) => d.rel > 0 && d.noJms).map((d) => d.dia).pop() || null };
  }

  /* ---------- tela ---------- */
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s === null || s === undefined ? '' : s).replace(/[&<>"]/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
  const nf = (n) => Math.round(Number(n) || 0).toLocaleString('pt-BR');
  const mil = (n) => (n >= 1000 ? (n / 1000).toFixed(n >= 100000 ? 0 : 1).replace('.', ',') + ' mil' : nf(n));
  const br = (d) => d.slice(8, 10) + '/' + d.slice(5, 7);
  const SEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  const sem = (d) => SEM[new Date(d + 'T00:00:00Z').getUTCDay()];
  const agoraBR = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(new Date());
  let dados = null, lidoEm = 0, ocupado = false, falhou = 0, erro = '', aberto = false, assinatura = '';

  function doPainel() {
    const S = root.D && root.D.S, s = S && S.A && S.A.scopes && S.A.scopes.DIA;
    if (!s || S.day !== agoraBR().slice(0, 10) || !s.vol) return null;
    const c = root.carteiraDoPainel && root.carteiraDoPainel('DIA');   // a mesma conta dos cartões
    return c ? { recebido: c.recebido, falta: c.falta } : { recebido: s.descBipe, falta: Math.max(0, s.vol - s.descBipe) };
  }
  // a previsão de chegada de quem o painel já acompanha (movimento rastreado, Techis, JMS, rota): a semana usa a MESMA,
  // para o veículo cair no mesmo dia nas duas telas
  function previsoesDoPainel() {
    const S = root.D && root.D.S, m = new Map(); if (!S || !S.A) return m;
    for (const t of S.A.pool || []) {
      if (t.chegou) { if (t.aarr || t.unlock) m.set(t.id, { chegou: String(t.aarr || t.unlock) }); continue; }
      const p = (t.x && t.x.mov && t.x.mov.when ? t.x.mov : null) || (t.x && t.x.eta);
      if (p && p.when) m.set(t.id, { quando: p.when.toISOString().slice(0, 19).replace('T', ' '), fonte: p.src });
    }
    return m;
  }
  async function lerNoJms(pedido) {
    if (root.__semanaDemo) return root.__semanaDemo(pedido);
    const abas = await chrome.tabs.query({ url: 'https://jmsbr.jtjms-br.com/*' });
    if (!abas.length) throw new Error('abra o JMS neste Chrome e faça login');
    const [inj] = await chrome.scripting.executeScript({ target: { tabId: (abas.find((t) => t.active) || abas[0]).id }, world: 'MAIN', func: jmsSemana, args: [pedido] });
    if (!inj || !inj.result) throw new Error('o JMS não respondeu; recarregue a aba do JMS');
    if (inj.result.erro) throw new Error(inj.result.erro);
    return inj.result;
  }
  async function ler() {
    if (ocupado) return; ocupado = true; desenhar();
    try {
      const hoje = agoraBR().slice(0, 10), cfg = (root.D && root.D.S && root.D.S.cfg) || {};
      let cache = {}; try { cache = (await chrome.storage.local.get(CHAVE))[CHAVE] || {}; } catch (_) { /* sem armazenamento */ }
      const r = await lerNoJms({ base: String(cfg.baseCode || '53102').trim(), sigla: String(cfg.baseSimple || 'CGE').toUpperCase(), de: somaDia(hoje, -ATRAS - 4), ate: somaDia(hoje, FRENTE + 1), janDe: somaDia(hoje, -ATRAS), janAte: somaDia(hoje, FRENTE), cache });
      // guarda só o que chegou há 2 dias ou mais: não muda mais
      const novo = {}; for (const v of r.viagens) if (v.chegou && dia(v.chegou) <= somaDia(hoje, -2) && v.recebido !== null) novo[v.id] = v.passa ? { recebido: v.recebido, plano: v.plano, chegou: v.chegou, carga: 0 } : { recebido: v.recebido };
      try { await chrome.storage.local.set({ [CHAVE]: novo }); } catch (_) { /* sem armazenamento */ }
      dados = r; lidoEm = Date.now(); erro = ''; falhou = 0;
    } catch (e) { erro = (e && e.message) || String(e); falhou = Date.now(); }
    finally { ocupado = false; desenhar(); }
  }

  function colunas(M, tipo) {
    const vals = M.dias.map((d) => (tipo === 'vol' ? Math.max(d.rel < 0 ? Math.max(d.recebido, d.planejado) : d.recebido + d.confirmado + d.estimado, d.rel > 0 ? d.referencia || 0 : 0) : d.noPrazo + d.atrasadas + d.adiantadas));
    const mx = Math.max(1, ...vals), alt = (v) => (v ? Math.max(1.5, 100 * v / mx).toFixed(2) : 0);
    return `<div class="sm-graf ${tipo}">${M.dias.map((d) => {
      const rot = `<span class="sm-dia ${d.rel === 0 ? 'hoje' : ''}"><b>${br(d.dia)}</b>${d.rel === 0 ? 'hoje' : sem(d.dia)}</span>`;
      if (tipo !== 'vol') {
        const t = d.noPrazo + d.atrasadas + d.adiantadas;
        return `<div class="sm-col ${d.rel > 0 ? 'fut' : ''} ${d.rel === 0 ? 'hoje' : ''}" title="${br(d.dia)}: ${t} chegada(s) ${d.rel > 0 ? 'previstas' : ''}\n${d.noPrazo} no prazo · ${d.atrasadas} atrasadas · ${d.adiantadas} adiantadas\n${d.deAntes} planejadas para dia anterior · ${d.deDepois} planejadas para dia seguinte"><em>${t || ''}</em><i><span class="sm-pilha">${[['atr', d.atrasadas], ['adi', d.adiantadas], ['ok', d.noPrazo]].map(([k, q]) => (q ? `<u class="${k}" style="height:${(100 * q / mx).toFixed(2)}%">${q}</u>` : '')).join('')}</span></i>${rot}</div>`;
      }
      if (d.rel < 0) return `<div class="sm-col pas" title="${br(d.dia)} (${sem(d.dia)}): recebido ${nf(d.recebido)} pacotes (bipes de descarga)\nplanejado pelo JMS para o dia: ${nf(d.planejado)}\n${d.viagens} veículo(s) chegaram"><em>${mil(d.recebido)}</em><i>${d.planejado ? `<s style="bottom:${alt(d.planejado)}%"></s>` : ''}<span class="sm-pilha"><u class="rec" style="height:${alt(d.recebido)}%"></u></span></i>${rot}</div>`;
      const total = d.confirmado + d.estimado + (d.rel === 0 ? d.recebido : 0), soRef = d.rel > 0 && !total && d.referencia;
      const dica = d.rel === 0 ? `Hoje: ${nf(d.recebido)} já recebidos · ${nf(d.confirmado + d.estimado)} a receber${d.doPainel ? ' (mesmos números dos cartões)' : ''}` : soRef ? `${br(d.dia)}: o JMS ainda não tem viagem com volume para este dia.\nReferência: o mesmo dia da semana passada teve ${nf(d.referencia)}. NÃO é previsão do JMS.` : `${br(d.dia)} (${sem(d.dia)}): ${nf(total)} projetados\n${nf(d.confirmado)} já carregados no JMS · ${nf(d.estimado)} estimados pela linha\n${d.viagens} viagem(ns)${d.semVolume ? ` · ${d.semVolume} sem volume nem histórico` : ''}\n${d.referencia ? `mesmo dia da semana passada: ${nf(d.referencia)}` : ''}`;
      return `<div class="sm-col ${d.rel === 0 ? 'hoje' : 'fut'} ${soRef ? 'soref' : ''}" title="${esc(dica)}"><em>${soRef ? 'ref. ' + mil(d.referencia) : total ? mil(total) : '—'}</em><i>${d.rel > 0 && d.referencia && !soRef ? `<s class="ref" style="bottom:${alt(d.referencia)}%"></s>` : ''}<span class="sm-pilha">${soRef ? `<u class="sref" style="height:${alt(d.referencia)}%"></u>` : `${d.estimado ? `<u class="est" style="height:${alt(d.estimado)}%"></u>` : ''}${d.confirmado ? `<u class="${d.rel === 0 ? 'falta' : 'conf'}" style="height:${alt(d.confirmado)}%"></u>` : ''}${d.rel === 0 && d.recebido ? `<u class="rec" style="height:${alt(d.recebido)}%"></u>` : ''}`}</span></i>${rot}</div>`;
    }).join('')}</div>`;
  }
  function desenhar() {
    const el = $('semanaCorpo'); if (!el) return;
    const info = $('semanaInfo');
    if (info) info.innerHTML = ocupado ? (dados ? 'atualizando…' : 'lendo 15 dias no JMS: a primeira vez leva cerca de um minuto…') : erro ? `<b class="ruim">Não consegui ler: ${esc(erro)}</b>` : lidoEm ? `lido há ${Math.max(0, Math.round((Date.now() - lidoEm) / 60000))} min · relê a cada 10 min · hoje acompanha os cartões` : '';
    if (!dados) { el.innerHTML = `<p class="sm-vazio">${erro ? 'Sem leitura ainda.' : 'O quadro aparece aqui sozinho.'}</p>`; return; }
    const M = calcular(dados.viagens, agoraBR(), root.D && root.D.S && root.D.S.cfg && root.D.S.cfg.tol, doPainel(), previsoesDoPainel());
    const h = M.dias.find((d) => d.rel === 0), am = M.dias.find((d) => d.rel === 1);
    const k = (rot, v, sub) => `<div><span>${rot}</span><b>${v}</b><em>${sub}</em></div>`;
    const cards = `<div class="sm-cards">${k('Recebido nos 7 dias anteriores', nf(M.recebido7), `média de ${nf(M.media7)} por dia`)}${k('Hoje', nf(h.recebido + h.confirmado + h.estimado), `${nf(h.recebido)} recebidos · ${nf(h.confirmado + h.estimado)} a receber`)}${k('Amanhã (projeção)', nf(am.confirmado + am.estimado), `${nf(am.confirmado)} carregados no JMS · ${nf(am.estimado)} estimados`)}${k('Atrasos nos 7 dias', M.chegadas7 ? Math.round(100 * M.atrasadas7 / M.chegadas7) + '%' : '—', `${M.atrasadas7} de ${M.chegadas7} chegadas · ${M.adiantadas7} adiantadas`)}</div>`;
    const leg = (l) => `<p class="sm-leg">${l.map(([c, t]) => `<span><i class="${c}"></i>${t}</span>`).join('')}</p>`;
    const tab = `<table class="sm-tab"><thead><tr><th>Dia</th><th>Planejado no JMS</th><th>Recebido</th><th>A receber: carregado</th><th>A receber: estimado</th><th>Referência (semana anterior)</th><th>Veículos</th><th>No prazo</th><th>Atrasados</th><th>Adiantados</th><th>Vindos de dia anterior</th></tr></thead><tbody>${M.dias.map((d) => `<tr class="${d.rel === 0 ? 'hoje' : ''}"><td><b>${br(d.dia)}</b> ${sem(d.dia)}</td><td>${d.planejado ? nf(d.planejado) : '—'}</td><td>${d.rel <= 0 ? nf(d.recebido) : '—'}</td><td>${d.rel >= 0 ? nf(d.confirmado) : '—'}</td><td>${d.rel >= 0 ? nf(d.estimado) : '—'}</td><td>${d.referencia ? nf(d.referencia) : '—'}</td><td>${d.viagens}</td><td>${d.noPrazo}</td><td>${d.atrasadas}</td><td>${d.adiantadas}</td><td>${d.deAntes}</td></tr>`).join('')}</tbody></table>`;
    const html = `${dados.erros ? `<p class="sm-aviso">${dados.erros} consulta(s) ao JMS falharam nesta leitura: algum dia pode estar abaixo do real.</p>` : ''}${cards}
      <h3>Pacotes por dia</h3>${colunas(M, 'vol')}${leg([['rec', 'recebido (bipes de descarga)'], ['falta', 'a receber hoje'], ['conf', 'projetado: já carregado no JMS'], ['est', 'projetado: estimado pelo histórico da linha'], ['sref', 'sem viagem no JMS: referência da semana anterior'], ['tr', 'traço: planejado (passado) ou semana anterior (futuro)']])}
      <h3>Veículos por dia: no prazo, atrasados e adiantados <small>à direita de hoje, é previsão</small></h3>${colunas(M, 'veic')}${leg([['ok', 'no prazo'], ['atr', 'atrasado'], ['adi', 'adiantado']])}
      <details class="sm-gav" ${aberto ? 'open' : ''}><summary>Ver os números em tabela</summary>${tab}</details>
      <p class="sm-nota">Recebido = bipes de descarga na base, no dia em que o veículo chegou. Projeção: cada veículo cai em um dia só. Para quem o painel acompanha, vale a mesma previsão dos cartões (Techis, JMS ou rota); para os demais, a previsão do JMS para quem já saiu e, para quem não saiu, o plano mais o atraso ou adiantamento típico da linha nos últimos 7 dias; viagem sem carga usa a mediana da mesma linha. ${M.ultimoComViagem ? `O JMS só tem viagens até ${br(M.ultimoComViagem)}: depois disso aparece apenas a referência do mesmo dia da semana anterior.` : 'O JMS ainda não tem viagens para os próximos dias.'} A projeção muda conforme as viagens são carregadas.</p>`;
    if (html !== assinatura || !el.firstElementChild) { el.innerHTML = html; assinatura = html; }
  }
  function visivel() { const c = $('semana'); return !!c && !document.hidden && c.offsetParent !== null; }
  function relogio() {
    if (!visivel()) return;
    if (!ocupado && (!dados || Date.now() - lidoEm > RELER_MS) && Date.now() - falhou > 2 * 60e3) ler(); else desenhar();
  }
  function iniciar() {
    if (!$('semana')) return;
    $('semanaAgora').addEventListener('click', () => { falhou = 0; ler(); });
    $('semana').addEventListener('toggle', (e) => { if (e.target.classList && e.target.classList.contains('sm-gav')) aberto = e.target.open; }, true);
    desenhar(); setTimeout(relogio, 1500); setInterval(relogio, 20000);
  }

  const api = { jmsSemana, calcular, iniciar, ler, dados: () => (dados ? calcular(dados.viagens, agoraBR(), root.D && root.D.S && root.D.S.cfg && root.D.S.cfg.tol, doPainel(), previsoesDoPainel()) : null) };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else { root.SEMANA = api; if (root.document) iniciar(); }
})(typeof globalThis !== 'undefined' ? globalThis : this);
