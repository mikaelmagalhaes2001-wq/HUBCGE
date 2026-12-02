'use strict';
/* Tela "Visão Neto": os veículos que chegam em MG CGE (adiantados, no prazo, atrasados) cruzados com as janelas de expedição
   (plano de docas + saídas de CGE no JMS), com a posição da Techis para antecipar a chegada. Somente leitura. */
(function () {
  const $ = (id) => document.getElementById(id), K = RWCORE, COL = RWCOLETA, N = NETOCORE, BASE = '53102';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
  const n0 = (v) => (v == null ? '—' : Number(v).toLocaleString('pt-BR'));
  const agoraBR = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date()).replace(/\s+/g, ' ');
  const hoje = () => agoraBR().slice(0, 10);
  const fh = (s) => (s ? s.slice(8, 10) + '/' + s.slice(5, 7) + ' ' + s.slice(11, 16) : '');
  const fj = (t) => (t ? (t.slice(0, 10) === P.dia ? t.slice(11, 16) : fh(t)) : '—');
  const fdia = (d) => d.split('-').reverse().join('/');
  const hm = (min) => { if (min == null || !isFinite(min)) return ''; const a = Math.abs(Math.round(min)), h = Math.floor(a / 60), m = a % 60; return (min < 0 ? '-' : '+') + (h ? h + ' h ' : '') + (m || !h ? m + ' min' : ''); };
  const status = (m, erro) => { $('status').textContent = m; $('status').style.color = erro ? '#ff8a92' : ''; };
  let ultMsg = '';
  const progresso = (p, m) => {
    const pc = Math.max(0, Math.min(100, Math.round(p * 100))); $('barra').style.width = pc + '%'; if (m) ultMsg = m;
    const pi = $('pbarI'), pt = $('pbarT'); if (pi) pi.style.width = pc + '%'; if (pt) pt.textContent = pc + '%';
    if (m || pc) status((pc ? pc + '% · ' : '') + (ultMsg || ''));
  };

  const MAPA = K.mapaGrupos(self.RW_GRUPOS || []);
  const grupoDe = (b) => { const m = MAPA.base.get(K.chave(b)); return m ? m.g : ''; };
  const salvo = (() => { try { return JSON.parse(localStorage.getItem('neto') || '{}'); } catch (_) { return {}; } })();
  const P = { dia: hoje(), tempo: Number(salvo.tempo) || 120, tol: Number(salvo.tol) || 30, cls: '', grupo: '', busca: '', status: '', impacto: '', jan: '' };
  let mexeuDia = false, V = [], SAIDAS = [], lendo = false, token = '', ultimo = 0, quandoLeu = '', semCarga = 0, avisos = [];
  const cacheJms = new Map(), mixCache = new Map(), techCache = new Map();

  // ---------- acesso ao JMS (mesma ponte do Recebimento Wesley) ----------
  async function lerToken() { try { const r = await chrome.storage.session.get(['token']); token = String(r.token || '').replace(/^\s*(authtoken:?)\s*/i, '').trim(); } catch (_) { token = ''; } return token; }
  async function fetchJms(url, init) {
    let tabs = []; try { tabs = await chrome.tabs.query({ url: 'https://jmsbr.jtjms-br.com/*' }); } catch (_) {}
    if (!tabs.length) return fetch(url, init);
    const [res] = await chrome.scripting.executeScript({ target: { tabId: tabs[0].id }, args: [url, init], func: async (u, i) => {
      try { const r = await fetch(u, i); return { status: r.status, ok: r.ok, texto: await r.text() }; } catch (e) { return { erro: String(e) }; } } });
    const r = res && res.result; if (!r) throw new TypeError('sem resposta da aba do JMS'); if (r.erro) throw new TypeError(r.erro);
    return { status: r.status, ok: r.ok, text: async () => r.texto, json: async () => JSON.parse(r.texto) };
  }
  let faixa = [0, 1];
  const prog = (p, m) => progresso(faixa[0] + p * (faixa[1] - faixa[0]), m), etapa = (a, b, m) => { faixa = [a, b]; progresso(a, m); };
  const ctx = () => ({ token, base: BASE, fetch: fetchJms, progresso: prog, parar: () => false });

  // ---------- saídas de CGE (janelas já criadas no JMS): primária e secundária ----------
  async function lerSaidas() {
    const api = COL.cliente(ctx()), a = N.somaDias(P.dia, -1), b = N.somaDias(P.dia, 1), t = (x) => (x == null ? '' : String(x)), L = [];
    const prim = await api.paginas((p) => api.req('transportation/tmsShipment/page', 'monitoringSearch', { q: { current: p, size: 100, pointNetworkCode: BASE, startDateTime: a + ' 00:00:00', endDateTime: b + ' 23:59:59', searchType: 'manage' } }), 40);
    for (const r of prim.linhas) {
      if (String(r.startCode) !== BASE || Number(r.shipmentState) === 5) continue;
      const fim = t(r.endName), g = /CHV/i.test(fim) ? 'MG CHV' : grupoDe(fim);
      L.push({ id: t(r.shipmentNo), tipo: 'Primária', linha: t(r.shipmentName), destino: fim, grupo: g, t: t(r.plannedDepartureTime), saiu: t(r.actualDepartureTime), estado: Number(r.shipmentState), pac: Number(r.scanMainWaybillNum) || 0 });
    }
    try {
      const sec = await api.paginas((p) => api.req('transportation/tmsBranchTrackingDetail/page', 'brancTaskTrackSearch', { corpo: { current: p, size: 100, startDepartureTime: a + ' 00:00:00', endDepartureTime: b + ' 23:59:59', countryId: '1', startCode: BASE } }), 40);
      for (const r of sec.linhas) {
        if (String(r.startCode) !== BASE || Number(r.shipmentState) === 5) continue;
        const fim = t(r.endName);
        L.push({ id: t(r.shipmentNo), tipo: 'Secundária', linha: t(r.shipmentName || r.lineName), destino: fim, grupo: grupoDe(fim), t: t(r.plannedDepartureTime), saiu: t(r.actualDepartureTime || r.appDepartureTime), estado: Number(r.shipmentState), pac: Number(r.scanMainWaybillNum) || 0 });
      }
    } catch (e) { if (e instanceof COL.SemSessao) throw e; avisos.push('Saídas secundárias não lidas: ' + e.message); }
    SAIDAS = L;
  }

  // ---------- destino dos pacotes de cada viagem: carga no JMS (ainda não chegou) ou descarga (já chegou) ----------
  async function lerMix(v) {
    const api = COL.cliente(ctx());
    if (v.desc && v.desc.lido && v.desc.destinos && Object.keys(v.desc.destinos).length) return v.desc.destinos;
    const pre = v.sec ? 'transportation/tmsBranchTrackingDetail/' : 'transportation/trackingDeatil/';
    const lista = await api.req(pre + 'loading/scan/list', v.sec ? 'brancTaskTrackSearchView' : 'monitoringSearchView', { q: { shipmentNo: v.id }, tentativas: 2 }).catch(() => []);
    const reg = Array.isArray(lista) ? lista : (lista.records || []);
    let sites = Array.from(new Set(reg.filter((x) => String(x.loadingTypeName) === '1').map((x) => String(x.scanNetworkCode)))); if (!sites.length && v.origemCod) sites = [String(v.origemCod)];
    const bills = new Map();
    for (const s of sites) {
      const d = await api.req(pre + 'loading/scan/page', v.sec ? 'brancTaskTrackSearchLoading' : 'monitoringSearchLoading', { q: { current: 1, size: 60000, shipmentNo: v.id, scanNetworkCode: s, from: 1 }, tentativas: 1, limiteMs: 60000 });
      for (const x of (d.records || [])) if (x.billCode && !bills.has(x.billCode)) bills.set(x.billCode, String(x.destsite || x.nextStation || '').trim());
    }
    const out = {}; for (const b of bills.values()) out[b || '—'] = (out[b || '—'] || 0) + 1;
    return out;
  }
  async function lerMixes(rel) {
    const precisa = rel.filter((v) => { const c = mixCache.get(v.id); return !c || (v.desc && v.desc.lido && c.fonte !== 'descarga') || (v.estado <= 2 && Date.now() - c.em > 180000) || (c.vazio && Date.now() - c.em > 120000); })
      .sort((a, b) => (b.estado >= 3) - (a.estado >= 3) || (a.plano < b.plano ? -1 : 1)).slice(0, 30);
    let n = 0;
    await COL.pool(precisa, 3, async (v) => {
      try {
        if ((v.estado === 4 || v.deslacre) && !(v.desc && v.desc.lido)) { try { await COL.lerDescarga(ctx(), v); } catch (e) { if (e instanceof COL.SemSessao) throw e; } }
        const d = await lerMix(v); mixCache.set(v.id, { destinos: d, em: Date.now(), vazio: !Object.keys(d).length, fonte: v.desc && v.desc.lido ? 'descarga' : 'carga' });
      } catch (e) { if (e instanceof COL.SemSessao) throw e; }
      if (++n % 3 === 0 || n === precisa.length) { prog(n / precisa.length, `Lendo o destino dos pacotes (${n} de ${precisa.length})…`); desenhar(); }
    });
  }

  // ---------- Techis: previsão de chegada dos veículos em trânsito ----------
  async function lerTechis(rel) {
    if (!self.TECHIS) return;
    const cred = { user: (self.TECHIS_DEFAULT || {}).user || '', pass: (self.TECHIS_DEFAULT || {}).pass || '' };
    const alvo = rel.filter((v) => v.estado === 3 && !v.chegada && !v.deslacre && (!techCache.has(v.id) || Date.now() - techCache.get(v.id).em > 60000)).slice(0, 40);
    let n = 0;
    await COL.pool(alvo, 3, async (v) => {
      try { const r = await self.TECHIS.viagem(cred, { id: v.id, name: v.linha }); techCache.set(v.id, { em: Date.now(), eta: N.horaTechis(r.eta), km: r.km, local: r.local || '', erro: r.erro || '' }); }
      catch (e) { techCache.set(v.id, { em: Date.now(), eta: '', km: null, local: '', erro: String(e.message || e) }); }
      n++; progresso(0.62 + 0.23 * (n / alvo.length), `Techis: ${n} de ${alvo.length} veículos em trânsito sincronizados`); if (n % 5 === 0) desenhar();
    });
  }
  function resumoTechis(rel) {
    const em = rel.filter((v) => v.estado === 3 && !v.chegada && !v.deslacre), ok = em.filter((v) => { const c = techCache.get(v.id); return c && !c.erro && c.eta; }).length;
    sync.tec = 'sincronizado às ' + agoraBR().slice(11, 16) + ' · ' + n0(ok) + ' de ' + n0(em.length) + ' em trânsito com previsão';
  }

  // ---------- conta: um veículo = uma linha ----------
  function viagensDoDia() {
    const d = P.dia; let sem = 0;
    const rel = V.filter((v) => v.estado !== 5 && (K.dia(v.plano) === d || K.dia(v.chegada) === d || K.dia(v.deslacre) === d));
    for (const v of rel) if (!(Number(v.pacotes) > 0)) sem++;
    semCarga = sem;
    return rel.filter((v) => Number(v.pacotes) > 0);
  }
  let jmsPadrao = null, padraoVivo = null, padraoEm = 0;
  // padrão de saída lido ao vivo do JMS: horários planejados de saída de CGE que se repetem em pelo menos 3 dos últimos 15 dias
  async function lerPadrao() {
    if (padraoVivo && Date.now() - padraoEm < 3600000) return;
    const api = COL.cliente(ctx()), t = (x) => (x == null ? '' : String(x)), a = N.somaDias(hoje(), -15), b = hoje(), reg = [];
    const prim = await api.paginas((p) => api.req('transportation/tmsShipment/page', 'monitoringSearch', { q: { current: p, size: 100, pointNetworkCode: BASE, startDateTime: a + ' 00:00:00', endDateTime: b + ' 23:59:59', searchType: 'manage' } }), 40);
    for (const r of prim.linhas) if (String(r.startCode) === BASE && Number(r.shipmentState) !== 5) reg.push({ fim: t(r.endName), t: t(r.plannedDepartureTime) });
    try {
      const sec = await api.paginas((p) => api.req('transportation/tmsBranchTrackingDetail/page', 'brancTaskTrackSearch', { corpo: { current: p, size: 100, startDepartureTime: a + ' 00:00:00', endDepartureTime: b + ' 23:59:59', countryId: '1', startCode: BASE } }), 40);
      for (const r of sec.linhas) if (String(r.startCode) === BASE && Number(r.shipmentState) !== 5) reg.push({ fim: t(r.endName), t: t(r.plannedDepartureTime) });
    } catch (e) { if (e instanceof COL.SemSessao) throw e; }
    const m = {};
    for (const x of reg) { if (!x.t) continue; const g = /CHV/i.test(x.fim) ? 'MG CHV' : (grupoDe(x.fim) || x.fim), h = x.t.slice(11, 16); ((m[g] = m[g] || {})[h] = m[g][h] || new Set()).add(x.t.slice(0, 10)); }
    const o = {}; for (const [g, hs] of Object.entries(m)) { const l = Object.entries(hs).filter(([, s]) => s.size >= 3).map(([h]) => h).sort(); if (l.length) o[g] = l; }
    if (Object.keys(o).length) { padraoVivo = o; padraoEm = Date.now(); jmsPadrao = null; }
  }
  function padraoJms() {
    if (jmsPadrao) return jmsPadrao;
    if (padraoVivo) return (jmsPadrao = Object.assign({}, padraoJms0(), padraoVivo));
    return (jmsPadrao = padraoJms0());
  }
  function padraoJms0() {
    const o = {};
    for (const [b, hs] of Object.entries(self.NETO_JMS || {})) { const g = /CHV/i.test(b) ? 'MG CHV' : (grupoDe(b) || b); o[g] = Array.from(new Set((o[g] || []).concat(hs))).sort(); }
    return o;
  }
  const janelasDe = (g) => N.janelasDo(g, P.dia, self.NETO_JANELAS, SAIDAS, padraoJms(), true);
  function calcular() {
    const agora = agoraBR(), rel = viagensDoDia();
    return rel.map((v) => {
      const mix = mixCache.get(v.id), t = techCache.get(v.id);
      const grupos = mix ? (N.porGrupo(mix.destinos, v.pacotes, grupoDe) || []) : [];
      return Object.assign(N.linha(v, { agora, eta: t && t.eta, km: t && t.km, tol: P.tol, tempo: P.tempo, grupos, janelas: janelasDe }), { tech: t || null, semMix: !grupos.length });
    }).sort((a, b) => (a.v.plano < b.v.plano ? -1 : 1));
  }

  // ---------- tela (mesmo padrão dos módulos Avarias e Extravios: parâmetros à esquerda, KPIs, abas e tabelas) ----------
  const CLS = { adiantado: ['Adiantado', 'ad'], noprazo: ['No prazo', 'np'], atrasado: ['Atrasado', 'at'] }, PL = { adiantado: 'Adiantados', noprazo: 'No prazo', atrasado: 'Atrasados' };
  const TIPO = { antecipa: ['Antecipa janela', 'ad'], mantem: ['Mantém janela', 'np'], perde: ['Perde janela', 'at'], sem: ['Sem janela', 'at'], fora: ['Sem janela no dia', 'cz'], semcad: ['Grupo sem janela cadastrada', 'cz'] };
  const ABAS = [['resumo', '1 · Resumo rápido'], ['prim', '2 · Veículos primários'], ['sec', '3 · Veículos secundários'], ['jan', '4 · Janelas de expedição'], ['como', '5 · Como calcula']];
  let aba = 'prim'; const sync = { jms: '', tec: '', jmsErro: false };
  const box = (tit, corpo, sub, exp) => `<div class="dvbx"><h3>${tit}${sub ? `<small>${sub}</small>` : ''}</h3>${exp ? `<p class="exp">${exp}</p>` : ''}${corpo}</div>`;
  const pill = (c, t) => `<span class="pill ${c}">${t}</span>`;
  function kpis(r, L) {
    const k = (t, n, sub, kp) => `<div class="kpi" data-kp="${kp}" role="button" tabindex="0" title="Clique para ver o que compõe este número"><b>${n}</b><span>${t}</span><em>${sub}</em></div>`;
    const cc = (c, kp) => k(PL[c], n0(r[c][0]), n0(r[c][1]) + ' pacotes', kp);
    const ch = L.filter((x) => !x.v.chegada && !x.v.deslacre && x.cls === 'adiantado');
    return cc('adiantado', 'ad') + cc('noprazo', 'np') + cc('atrasado', 'at') + k('Todos do dia', n0(r.total[0]), n0(r.total[1]) + ' pacotes', 'todos') +
      k('Chegarão adiantados (previsão)', n0(ch.length), n0(ch.reduce((s, x) => s + (x.v.pacotes || 0), 0)) + ' pacotes · Techis', 'chega') + k('Pacotes que antecipam janela', n0(r.antecipa), 'chegam a tempo de janela anterior', 'ant') + k('Pacotes que perdem janela', n0(r.perde + r.sem), 'a janela prevista não será alcançada', 'per');
  }  function resumoRapido(L) {
    const ag = agoraBR(), pc = (x, g) => `<li><b>${esc(x.v.id)}</b> · ${esc(x.v.origem)} · ${pill(CLS[x.cls][1], CLS[x.cls][0])} · <b>${n0(g.q)}</b> pac. para <b>${esc(g.g)}</b>: janela ${esc(fj(g.prev && g.prev.t))} → ${g.pos ? '<b>' + esc(fj(g.pos.t)) + '</b>' : 'sem janela'}</li>`;
    const flat = (tipos) => L.flatMap((x) => x.grupos.filter((g) => tipos.includes(g.tipo)).map((g) => ({ x, g }))).sort((a, b) => b.g.q - a.g.q);
    const ant = flat(['antecipa']), per = flat(['perde', 'sem']);
    const grupos = Array.from(new Set(L.flatMap((x) => x.grupos.map((g) => g.g))));
    const J = N.porJanela(L, grupos, janelasDe).filter((x) => N.ms(x.j.t) >= N.ms(ag) - 30 * 60000 && N.ms(x.j.t) <= N.ms(ag) + 12 * 3600000 && (x.agora || x.previsto)).sort((a, b) => N.ms(a.j.t) - N.ms(b.j.t)).slice(0, 14);
    const jl = J.map((x) => { const s = x.agora - x.previsto; return `<li><b>${esc(fj(x.j.t))}</b> · ${esc(x.g)}: <b>${n0(x.agora)}</b> pac. cabem ${s ? `(<span class="${s > 0 ? 'bom' : 'ruim'}">${s > 0 ? '+' : ''}${n0(s)} vs plano</span>)` : '(igual ao plano)'}</li>`; }).join('');
    const lista = (a, vazio) => a.length ? '<ul>' + a.slice(0, 10).map((e) => pc(e.x, e.g)).join('') + (a.length > 10 ? `<li class="mut">+${a.length - 10} outros nas abas de veículos</li>` : '') + '</ul>' : `<p class="mut">${vazio}</p>`;
    return `<div class="dvhead"><h2>Resumo do dia ${fdia(P.dia)}</h2><small>${semCarga ? n0(semCarga) + ' viagens do dia ainda sem carga ficam fora' : 'leitura simples: o que ganha e o que perde janela'}</small></div><div class="dvduo">` +
      box('Adiantados que ganham janela <small>' + n0(ant.reduce((s, e) => s + e.g.q, 0)) + ' pac.</small>', lista(ant, 'Nenhum pacote antecipa janela agora.')) +
      box('Atrasados que perdem janela <small>' + n0(per.reduce((s, e) => s + e.g.q, 0)) + ' pac.</small>', lista(per, 'Nenhum pacote perde janela agora.')) + '</div>' +
      box('Próximas janelas <small>12 horas</small>', jl ? '<ul>' + jl + '</ul>' : '<p class="mut">Sem janelas com carga nas próximas 12 h.</p>');
  }
  function tabVeic(L0, nome, nota) {
    const f = P.busca.trim().toLowerCase();
    const l = L0.filter((x) => (!P.cls || x.cls === P.cls) && (!P.grupo || x.grupos.some((g) => g.g === P.grupo)) && (!P.status || K.statusDe(x.v) === P.status) && (!P.impacto || x.grupos.some((g) => g.tipo === P.impacto)) && (!f || [x.v.id, x.v.origem, x.v.linha, K.statusDe(x.v)].join(' ').toLowerCase().includes(f)));
    const rows = l.map((x) => {
      const v = x.v, c = CLS[x.cls], t = x.tech, previsto = !v.chegada && !v.deslacre;
      const gs = x.grupos.length ? x.grupos.slice(0, 4).map((g) => `${esc(g.g)} <b>${n0(g.q)}</b>`).join('<br>') + (x.grupos.length > 4 ? `<br>+${x.grupos.length - 4}` : '') : '<span class="mut">lendo destino…</span>';
      const jan = x.grupos.length ? x.grupos.slice(0, 4).map((g) => { const T = TIPO[g.tipo]; return `${pill(T[1], esc(fj(g.prev && g.prev.t)) + ' → ' + esc(fj(g.pos && g.pos.t)))} ${T[0]}${g.delta ? ' (' + hm(g.delta * 60) + ')' : ''}`; }).join('<br>') : '';
      const prev = previsto ? `<b>${fh(x.ref)}</b><br><small>${esc(x.fonte)}${t && !t.erro && t.km > 0 ? ' · ' + n0(Math.round(t.km)) + ' km' : ''}</small>` : '<span class="mut">—</span>';
      return `<tr><td>${pill(c[1], c[0] + (previsto ? ' · previsão' : ''))}</td><td><b>${esc(v.id)}</b></td><td>${esc(v.origem)}<br><small>${esc(v.linha)}</small></td><td>${esc(K.statusDe(v))}</td><td>${fh(v.plano)}</td><td>${fh(v.chegada) || '<span class="mut">—</span>'}</td><td>${prev}</td><td>${fh(v.deslacre) || '<span class="mut">—</span>'}</td><td class="${x.dif > 0 ? 'ruim' : x.dif < 0 ? 'bom' : ''}">${hm(x.dif)}</td><td class="r"><b>${n0(v.pacotes)}</b></td><td>${gs}</td><td>${fh(x.disp)}</td><td>${jan}</td></tr>`;
    });
    return box('Veículos ' + nome + 's do dia <small>' + n0(l.length) + ' de ' + n0(L0.length) + ' veículos · ' + nota + '</small>',
      `<div class="dvscroll"><table class="dvt neto"><thead><tr><th>Classe</th><th>Viagem (ID)</th><th>Origem / linha</th><th>Status</th><th>Planejado</th><th>Real (chegada)</th><th>Previsão</th><th>Deslacre</th><th>Desvio</th><th>Pacotes</th><th>Grupos de embarque (pacotes)</th><th>Carga disponível</th><th>Janela: prevista → possível</th></tr></thead><tbody>${rows.join('') || '<tr><td colspan="13" class="mut">Nenhum veículo para este filtro.</td></tr>'}</tbody></table></div>`);
  }
  function tabJanelas(L, tipoJ, nota) {
    const grupos = Array.from(new Set(L.flatMap((x) => x.grupos.map((g) => g.g)).concat(SAIDAS.filter((s) => s.grupo && N.dia(s.t) === P.dia).map((s) => s.grupo)))).sort();
    const tj = (x) => (x.j.saidas.length ? x.j.saidas[0].tipo : x.g === 'MG CHV' ? 'Primária' : 'Secundária');
    const fb = P.busca.trim().toLowerCase();
    const J = N.porJanela(L, grupos, janelasDe).filter((x) => tj(x) === tipoJ && (N.dia(x.j.t) === P.dia || x.agora || x.previsto) && (!P.grupo || x.g === P.grupo) && (P.jan !== 'carga' || x.agora || x.previsto) && (P.jan !== 'saldo' || x.agora !== x.previsto) && (!fb || (x.g + ' ' + x.j.saidas.map((s) => s.id + ' ' + s.destino).join(' ')).toLowerCase().includes(fb)));
    const rows = J.map((x) => {
      const s = x.j.saidas.map((s) => `${esc(s.id.slice(-8))} · ${esc(s.destino)} · ${s.saiu ? 'saiu ' + fh(s.saiu).slice(6) : 'ainda não saiu'} · ${n0(s.pac)} pac.`).join('<br>');
      const saldo = x.agora - x.previsto;
      return `<tr><td class="lb">${esc(x.g)}</td><td><b>${fh(x.j.t)}</b></td><td>${esc(x.j.fontes.join(' + '))}</td><td>${s || '<span class="mut">sem viagem criada</span>'}</td><td class="r">${n0(x.previsto)}</td><td class="r bom">${n0(x.ganha)}</td><td class="r ruim">${n0(x.perde)}</td><td class="r"><b>${n0(x.agora)}</b></td><td class="r ${saldo < 0 ? 'ruim' : saldo > 0 ? 'bom' : ''}">${saldo ? (saldo > 0 ? '+' : '') + n0(saldo) : ''}</td></tr>`;
    });
    return box('Janelas ' + (tipoJ === 'Primária' ? 'primárias' : 'secundárias') + ' de expedição <small>' + nota + '</small>',
      `<div class="dvscroll"><table class="dvt neto"><thead><tr><th>Grupo de embarque</th><th>Janela</th><th>Origem da janela</th><th>Saída real no JMS</th><th>Previsto no plano</th><th>Entra por adiantamento</th><th>Sai por atraso</th><th>Previsto agora</th><th>Saldo</th></tr></thead><tbody>${rows.join('') || '<tr><td colspan="9" class="mut">Sem janelas para o dia (aguarde a leitura do destino dos pacotes).</td></tr>'}</tbody></table></div>`);
  }
  const NOTAS = `<div class="dvbx"><h3>Como a conciliação é calculada</h3><ul class="notas">
    <li><b>Sincronização</b>: JMS (viagens, deslacre, saídas de CGE e destino dos pacotes) e Techis (posição e previsão de chegada dos veículos em trânsito) são lidos de novo a cada minuto, só leitura. O painel à esquerda mostra a hora da última leitura de cada um.</li>
    <li><b>Planejado, real e previsão</b>: planejado = horário do plano; real = chegada e deslacre registrados no JMS; previsão = para quem ainda não chegou, Techis (com km restantes) ou, sem Techis, o plano.</li>
    <li><b>Veículo do dia</b>: viagem com destino MG CGE (ou parada em CGE) com carga, planejada, chegada ou deslacrada no dia escolhido. Canceladas e viagens ainda sem pacote carregado ficam fora.</li>
    <li><b>Adiantado / no prazo / atrasado</b>: chegada real (ou deslacre) contra o horário planejado, com a tolerância escolhida. Sem chegada vale a previsão; se o horário planejado já passou e o veículo não chegou, conta como atrasado até chegar.</li>
    <li><b>Carga disponível</b>: deslacre (ou chegada, ou previsão) + o tempo de descarga e triagem. É o primeiro momento em que os pacotes podem entrar numa expedição.</li>
    <li><b>Grupo de embarque</b>: destino de cada pedido (carga no JMS antes de chegar, descarga depois) ligado ao grupo pelo plano de docas. Bases fora do plano ficam em “Sem grupo de embarque”.</li>
    <li><b>Primárias e secundárias</b>: primárias = JMS, Consulta de viagens; secundárias = JMS, Consulta de viagens secundária.</li>
    <li><b>Janela de expedição</b>: o padrão de saída que se repete no JMS (lido ao vivo: horários planejados de saída de CGE que aparecem em pelo menos 3 dos últimos 15 dias, todas as bases; a tabela fixa só serve de reserva se a leitura falhar) e as saídas já criadas no JMS, por grupo. O JMS manda: o H EXPED do plano de docas só entra em grupo sem padrão no JMS. Janelas a menos de 20 min uma da outra são unidas.</li>
    <li><b>Janela prevista → possível</b>: prevista = primeira janela depois da carga disponível se o veículo viesse no horário planejado; possível = primeira janela depois da carga disponível real.</li>
    <li>Aproximação: o destino dos pacotes de um veículo ainda a caminho vem da carga na origem e pode incluir pacotes que descem em parada antes de CGE.</li></ul></div>`;

  // ---------- análise de impacto (usada pelo dashboard e pela planilha) ----------
  function motivo(x, g) {
    const disp = fh(x.disp), prev = fj(g.prev && g.prev.t), pos = g.pos ? fj(g.pos.t) : '';
    if (g.tipo === 'antecipa') return ['Veículo adiantado', `Adiantado ${hm(x.dif)} (${x.fonte}); carga disponível ${disp}, cabe na janela ${pos} em vez de ${prev}`];
    if (g.tipo === 'mantem') return [x.cls === 'noprazo' ? 'Veículo no prazo' : x.cls === 'adiantado' ? 'Veículo adiantado, janela mantida' : 'Janela mantida', `No prazo (${hm(x.dif)}); carga disponível ${disp} a tempo da janela prevista ${prev}`];
    if (g.tipo === 'fora') return ['Sem janela no dia', `Carga disponível ${disp} e não há janela do grupo neste dia (nem na prevista)`];
    if (g.tipo === 'sem') return ['Sem janela restante', `Carga disponível ${disp} e não há janela depois dela neste dia`];
    if (x.cls === 'atrasado') return ['Veículo atrasado', `Atrasado ${hm(x.dif)} (${x.fonte}); carga disponível ${disp} depois da janela ${prev}${pos ? ', passa para ' + pos : ', sem janela restante'}`];
    return ['Descarga e triagem', `Carga disponível ${disp} (inclui ${P.tempo} min de descarga e triagem) depois da janela ${prev}${pos ? ', passa para ' + pos : ', sem janela restante'}`];
  }
  function analise(L) {
    const imp = [];
    for (const x of L) for (const g of x.grupos) { if (g.tipo === 'mantem' || g.tipo === 'semcad' || g.tipo === 'fora') continue; const m = motivo(x, g); imp.push({ x, g, cat: m[0], motivo: m[1] }); }
    const mant = []; for (const x of L) for (const g of x.grupos) if (g.tipo === 'mantem' && g.pos) { const m = motivo(x, g); mant.push({ x, g, cat: m[0], motivo: m[1] }); }
    const grupos = Array.from(new Set(L.flatMap((x) => x.grupos.map((g) => g.g))));
    const J = N.porJanela(L, grupos, janelasDe).filter((j) => N.dia(j.j.t) === P.dia || j.agora || j.previsto);
    return { imp, mant, J, grupos };
  }
  const tipoJanela = (j) => (j.j.saidas.length ? j.j.saidas[0].tipo : j.g === 'MG CHV' ? 'Primária' : 'Secundária');

  // ---------- painel compacto: quem ganha, quem perde e por quê (clicável) ----------
  let ULT = [];
  let BK = [];
  function compacto(Lt, nome) {
    const A = analise(Lt); BK = [];
    const mk = (tipos, vazio, cls) => {
      const m = new Map();
      for (const e of A.imp.concat(A.mant)) {
        if (!tipos.includes(e.g.tipo)) continue;
        const j = cls === 'bom' ? e.g.pos : e.g.prev, k = e.g.g + '|' + (j ? j.t : 'sem');
        let o = m.get(k); if (!o) m.set(k, (o = { g: e.g.g, j, q: 0, itens: [], cls })); o.q += e.g.q; o.itens.push(e);
      }
      const L2 = Array.from(m.values()).sort((x, y) => y.q - x.q), mx = Math.max(1, ...L2.map((o) => o.q)), tot = L2.reduce((s, o) => s + o.q, 0);
      const li = L2.slice(0, 60).map((o) => { BK.push(o); const veic = new Set(o.itens.map((e) => e.x.v.id)).size; return `<li class="clk bk" data-b="${BK.length - 1}" style="--i:${(o.q / mx).toFixed(2)}" title="Clique para ver quem e por quê"><span class="bkh">${o.j ? esc(fj(o.j.t)) : 'sem janela'}</span><span class="bkg">${esc(o.g)}</span><span class="bkq">${cls === 'bom' ? '+' : '−'}${n0(o.q)}</span><small>pac. · ${n0(veic)} ${veic === 1 ? 'veículo' : 'veículos'}</small></li>`; }).join('');
      return `<div class="cp ${cls}"><div class="cph">${cls === 'bom' ? 'Quem ganha' : 'Quem perde'} <b>${n0(tot)}</b> pac. <small>${n0(L2.length)} ${L2.length === 1 ? 'janela' : 'janelas'}</small></div>${L2.length ? `<ul class="cpl">${li}</ul>` : `<p class="mut">${vazio}</p>`}</div>`;
    };
    const foraQ = Lt.reduce((s, x) => s + x.grupos.filter((g) => g.tipo === 'fora').reduce((a, g) => a + g.q, 0), 0);
    return `<div class="dvduo">${mk(['antecipa', 'mantem'], 'Nenhum pacote garante janela agora.', 'bom')}${mk(['perde', 'sem'], 'Nenhum pacote perde janela agora.', 'ruim')}</div><p class="hint cph2">Quem ganha = pacotes de veículos adiantados (janela anterior à prevista) e de veículos no prazo (janela prevista garantida). Quem perde = pacotes que não alcançam a janela prevista. Só entram as janelas do dia ${fdia(P.dia)}. Sem janela no dia (carga pronta depois da última janela, fora das duas contas): ${n0(foraQ)} pacotes. Clique numa janela para ver os veículos e o motivo.</p>`;
  }
  function abrirModal(h) {
    let m = $('nModal'); if (!m) { m = document.createElement('div'); m.id = 'nModal'; document.body.appendChild(m); m.addEventListener('click', (e) => { if (e.target === m || e.target.id === 'mdX') m.style.display = 'none'; }); document.addEventListener('keydown', (e) => { if (e.key === 'Escape') m.style.display = 'none'; }); }
    m.innerHTML = `<div class="mdc">${h}</div>`; m.style.display = 'flex';
  }
  function detalheJanela(i) {
    const o = BK[i]; if (!o) return;
    const rows = o.itens.sort((x, y) => y.g.q - x.g.q).map((e) => `<tr class="clk" data-id="${esc(e.x.v.id)}" data-g="${esc(e.g.g)}"><td><b>${esc(e.x.v.id)}</b><br><small>${esc(e.x.v.origem)}</small></td><td>${pill(CLS[e.x.cls][1], CLS[e.x.cls][0])}</td><td class="r"><b>${n0(e.g.q)}</b></td><td>${esc(fj(e.g.prev && e.g.prev.t))} → ${e.g.pos ? esc(fj(e.g.pos.t)) : 'sem janela'}</td><td style="white-space:normal"><b>${esc(e.cat)}</b><br>${esc(e.motivo)}</td></tr>`).join('');
    const pc = {}; for (const e of o.itens) { const c = (pc[e.cat] = pc[e.cat] || { q: 0, v: new Set(), d: [] }); c.q += e.g.q; c.v.add(e.x.v.id); c.d.push(Math.abs(e.x.dif)); }
    const med = (a) => a.reduce((s, x) => s + x, 0) / (a.length || 1), veic = new Set(o.itens.map((e) => e.x.v.id)).size, hr = o.j ? fj(o.j.t) : 'sem janela';
    const qAd = o.itens.filter((e) => e.g.tipo === 'antecipa').reduce((s, e) => s + e.g.q, 0), qNp = o.q - qAd;
    const intro = o.cls === 'bom'
      ? `A janela das <b>${esc(hr)}</b> de <b>${esc(o.g)}</b> recebe <b>${n0(o.q)} pacotes</b> de ${n0(veic)} ${veic === 1 ? 'veículo' : 'veículos'}: <b>${n0(qAd)}</b> de veículos adiantados (a carga fica pronta antes do previsto, então entra numa janela mais cedo) e <b>${n0(qNp)}</b> de veículos no prazo (a carga fica pronta a tempo da janela prevista). Carga disponível = deslacre ou chegada + ${P.tempo} min de descarga e triagem.`
      : `<b>${n0(o.q)} pacotes</b> de ${n0(veic)} ${veic === 1 ? 'veículo' : 'veículos'} estavam previstos na janela das <b>${esc(hr)}</b> de <b>${esc(o.g)}</b> e não vão alcançá-la: a carga só fica disponível depois dela, e os pacotes passam para uma janela mais tarde (ou ficam sem janela).`;
    const motivos = Object.entries(pc).sort((a, b) => b[1].q - a[1].q).map(([k, c]) => `<li><b>${esc(k)}</b>: ${n0(c.q)} pac. em ${n0(c.v.size)} ${c.v.size === 1 ? 'veículo' : 'veículos'}${/adiantado|atrasado/i.test(k) ? ` (desvio médio ${hm(med(c.d)).replace(/^[+-]/, '')})` : ''}</li>`).join('');
    abrirModal(`<div class="mdh"><b>${o.cls === 'bom' ? 'Quem ganha' : 'Quem perde'} · ${esc(o.g)} · ${esc(hr)}</b><button id="mdX" class="ghost">Fechar</button></div><p class="mdi">${intro}</p><h4>Por que ${o.cls === 'bom' ? 'ganha' : 'perde'}</h4><ul class="mdm">${motivos}</ul><p class="hint">Clique num veículo para ver tudo dele.</p><table class="dvt"><thead><tr><th>Veículo</th><th>Classe</th><th class="r">Pacotes</th><th>Janela: prevista → possível</th><th>Por quê</th></tr></thead><tbody>${rows}</tbody></table>`);
  }  function detalhe(id, grupo) {
    const x = ULT.find((e) => e.v.id === id); if (!x) return;
    const v = x.v, t = x.tech, previsto = !v.chegada && !v.deslacre, ln = (k, val) => (val ? `<tr><th>${k}</th><td>${val}</td></tr>` : '');
    const gs = x.grupos.map((g) => { const m = g.tipo === 'mantem' || g.tipo === 'semcad' ? ['', TIPO[g.tipo][0]] : motivo(x, g); return `<tr class="${g.g === grupo ? 'sel' : ''}"><td>${esc(g.g)}</td><td class="r">${n0(g.q)}</td><td>${esc(fj(g.prev && g.prev.t))} → ${g.pos ? esc(fj(g.pos.t)) : 'sem janela'}</td><td>${pill(TIPO[g.tipo][1], TIPO[g.tipo][0])}</td><td style="white-space:normal">${esc(m[1])}</td></tr>`; }).join('');
    const h = `<div class="mdh"><b>${esc(v.id)}</b> ${pill(CLS[x.cls][1], CLS[x.cls][0] + (previsto ? ' · previsão' : ''))}<button id="mdX" class="ghost">Fechar</button></div><table class="md">` +
      ln('Origem / linha', esc(v.origem) + ' · ' + esc(v.linha)) + ln('Tipo', v.sec ? 'Secundária (Consulta de viagens secundária)' : 'Primária (Consulta de viagens)') + ln('Situação no JMS', esc(K.statusDe(v))) +
      ln('Planejado (chegada)', fh(v.plano)) + ln('Real (chegada)', fh(v.chegada) || '—') + ln('Deslacre', fh(v.deslacre) || '—') +
      ln('Previsão', previsto ? `<b>${fh(x.ref)}</b> (${esc(x.fonte)})` : '—') + ln('Techis', t ? (t.erro ? 'sem dados: ' + esc(t.erro) : `previsão ${t.eta ? fh(t.eta) : '—'}${t.km > 0 ? ' · ' + n0(Math.round(t.km)) + ' km restantes' : ''}${t.local ? '<br>' + esc(t.local) : ''}`) : '') +
      ln('Desvio contra o planejado', hm(x.dif)) + ln('Pacotes', n0(v.pacotes)) + ln('Carga disponível', fh(x.disp) + ` (inclui ${P.tempo} min de descarga e triagem)`) + `</table>` +
      `<h4>Destino dos pacotes e janelas</h4><table class="dvt"><thead><tr><th>Grupo de embarque</th><th class="r">Pacotes</th><th>Janela: prevista → possível</th><th>Impacto</th><th>Motivo</th></tr></thead><tbody>${gs || '<tr><td colspan="5" class="mut">Destino dos pacotes ainda sendo lido.</td></tr>'}</tbody></table>`;
    abrirModal(h);

  }
  // ---------- ID por ID: onde cada veículo ganha e onde perde ----------
  const chipDe = (x, g, cls) => `<span class="chip ${cls}" data-id="${esc(x.v.id)}" data-g="${esc(g.g)}"><b>${esc(g.g)}</b> ${esc(fj(g.prev && g.prev.t))}→${g.pos ? esc(fj(g.pos.t)) : 'sem janela'} <i>${cls === 'bom' ? '+' : '−'}${n0(g.q)}</i></span>`;
  const ondeDe = (x) => ({ ganha: x.grupos.filter((g) => g.tipo === 'antecipa').map((g) => chipDe(x, g, 'bom')).join('') || '<span class="mut">—</span>', perde: x.grupos.filter((g) => g.tipo === 'perde' || g.tipo === 'sem').map((g) => chipDe(x, g, 'ruim')).join('') || '<span class="mut">—</span>' });
  function tabIds(Lt, nome) {
    const f = P.busca.trim().toLowerCase();
    const l = Lt.filter((x) => (!P.cls || x.cls === P.cls) && (!P.grupo || x.grupos.some((g) => g.g === P.grupo)) && (!P.status || K.statusDe(x.v) === P.status) && (!P.impacto || x.grupos.some((g) => g.tipo === P.impacto)) && (!f || [x.v.id, x.v.origem, x.v.linha, K.statusDe(x.v), x.grupos.map((g) => g.g).join(' ')].join(' ').toLowerCase().includes(f)));
    const chip = (x, g, cls) => `<span class="chip ${cls}" data-id="${esc(x.v.id)}" data-g="${esc(g.g)}"><b>${esc(g.g)}</b> ${esc(fj(g.prev && g.prev.t))}→${g.pos ? esc(fj(g.pos.t)) : 'sem janela'} <i>${cls === 'bom' ? '+' : '−'}${n0(g.q)}</i></span>`;
    const dados = l.map((x) => ({ x, ganha: x.grupos.filter((g) => g.tipo === 'antecipa' || g.tipo === 'mantem'), perde: x.grupos.filter((g) => g.tipo === 'perde' || g.tipo === 'sem'), mantem: x.grupos.filter((g) => g.tipo === 'semcad') }));
    dados.forEach((d) => { d.g = d.ganha.reduce((s, g) => s + g.q, 0); d.p = d.perde.reduce((s, g) => s + g.q, 0); });
    dados.sort((a, b) => (b.g + b.p) - (a.g + a.p));
    const rows = dados.map((d) => { const x = d.x, v = x.v, previsto = !v.chegada && !v.deslacre;
      return `<tr class="clk" data-id="${esc(v.id)}"><td><b>${esc(v.id)}</b><br><small>${esc(v.origem)}</small></td><td>${pill(CLS[x.cls][1], CLS[x.cls][0] + (previsto ? ' · previsão' : ''))}<br><small>${hm(x.dif)}</small></td><td>${fh(v.plano)}<br><small>${v.chegada ? 'chegou ' + fh(v.chegada) : previsto ? 'previsão ' + fh(x.ref) : 'deslacre ' + fh(v.deslacre)}</small></td><td class="r"><b>${n0(v.pacotes)}</b></td><td class="chips">${d.ganha.map((g) => chip(x, g, 'bom')).join('') || '<span class="mut">—</span>'}</td><td class="chips">${d.perde.map((g) => chip(x, g, 'ruim')).join('') || '<span class="mut">—</span>'}</td><td class="r"><span class="bom">+${n0(d.g)}</span> / <span class="ruim">−${n0(d.p)}</span></td></tr>`; }).join('');
    return box('ID por ID · viagens ' + nome + ' <small>' + n0(l.length) + ' de ' + n0(Lt.length) + ' veículos · onde cada um ganha e onde perde janela</small>',
      `<div class="dvscroll"><table class="dvt neto"><thead><tr><th>Viagem (ID)</th><th>Classe</th><th>Planejado / real</th><th class="r">Pacotes</th><th>Onde ganha (grupo, janela prevista→possível, pacotes)</th><th>Onde perde</th><th class="r">Ganha / perde</th></tr></thead><tbody>${rows || '<tr><td colspan="7" class="mut">Nenhum veículo para este filtro.</td></tr>'}</tbody></table></div>`, '', 'Ordenado pelo maior impacto. Verde = a carga fica pronta a tempo da janela prevista (veículo no prazo) ou de uma anterior (adiantado); vermelho = a janela prevista não é alcançada. Clique no veículo (ou numa etiqueta) para ver o motivo e todos os detalhes.');
  }
  // ---------- dashboard ----------
  function dashTipo(L, nome) {
    const A = analise(L), r = N.resumo(L), tot = (a, f) => a.reduce((s, e) => s + f(e), 0);
    const barra = (partes) => { const t = partes.reduce((s, p) => s + p[1], 0) || 1; return `<div class="dvbar">${partes.map((p) => `<span style="flex:${Math.max(p[1], 0.0001)};background:${p[2]}" title="${p[0]}: ${n0(p[1])}"></span>`).join('')}</div><div class="dvlg">${partes.map((p) => `<span><i style="background:${p[2]}"></i>${p[0]} <b>${n0(p[1])}</b> (${Math.round(p[1] / t * 100)}%)</span>`).join('')}</div>`; };
    const hb = (rows) => { const mx = Math.max(1, ...rows.map((x) => x[1])); return rows.length ? rows.map((x) => `<div class="hb"><span class="l" title="${esc(x[0])}">${esc(x[0])}</span><div class="t"><i style="width:${Math.round(x[1] / mx * 100)}%;background:${x[2]}"></i></div><b>${n0(x[1])}</b>${x[3] ? `<small>${esc(x[3])}</small>` : ''}</div>`).join('') : '<p class="mut">Sem dados.</p>'; };
    const cor = { ad: '#2e9b5b', np: '#8aa0b6', at: '#d33a3a', ant: '#2e9b5b', man: '#8aa0b6', per: '#d33a3a', sem: '#7a1f1f' };
    const veic = barra([['Adiantados', r.adiantado[0], cor.ad], ['No prazo', r.noprazo[0], cor.np], ['Atrasados', r.atrasado[0], cor.at]]);
    const pacs = barra([['Adiantados', r.adiantado[1], cor.ad], ['No prazo', r.noprazo[1], cor.np], ['Atrasados', r.atrasado[1], cor.at]]);
    const imp = barra([['Antecipam janela', r.antecipa, cor.ant], ['Mantêm janela', r.mantem, cor.man], ['Perdem janela', r.perde, cor.per], ['Sem janela no dia', r.fora, '#b9c2cc']]);
    const mot = {}; for (const e of A.imp) mot[e.cat] = (mot[e.cat] || 0) + e.g.q;
    const motRows = Object.entries(mot).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, v, k === 'Veículo adiantado' ? cor.ad : k === 'Veículo atrasado' ? cor.at : k === 'Sem janela restante' ? cor.sem : '#d98a2b']);
    const jTop = A.J.filter((j) => j.ganha || j.perde).sort((a, b) => (b.ganha + b.perde) - (a.ganha + a.perde)).slice(0, 12);
    const jRows = jTop.flatMap((j) => { const nome = fj(j.j.t) + ' · ' + j.g; return [[nome + ' (entra)', j.ganha, cor.ad], [nome + ' (sai)', j.perde, cor.at]].filter((e) => e[1]); });
    const faixas = [['até 1 h', 0, 60], ['1 a 3 h', 60, 180], ['3 a 6 h', 180, 360], ['mais de 6 h', 360, 1e9]];
    const ad = L.filter((x) => x.cls === 'adiantado'), fRows = faixas.map(([n, a, b]) => { const s = ad.filter((x) => -x.dif >= a && -x.dif < b); return [n, tot(s, (x) => x.v.pacotes || 0), cor.ad, n0(s.length) + ' veículos']; });
    const gm = {}; for (const x of L) for (const g of x.grupos) { const o = (gm[g.g] = gm[g.g] || { ant: 0, man: 0, per: 0 }); if (g.tipo === 'antecipa') o.ant += g.q; else if (g.tipo === 'perde' || g.tipo === 'sem') o.per += g.q; else o.man += g.q; }
    const gRows = Object.entries(gm).sort((a, b) => (b[1].ant + b[1].per) - (a[1].ant + a[1].per)).map(([g, o]) => `<tr><td class="lb">${esc(g)}</td><td class="r bom">${n0(o.ant)}</td><td class="r">${n0(o.man)}</td><td class="r ruim">${n0(o.per)}</td><td>${barra([['', o.ant, cor.ant], ['', o.man, cor.man], ['', o.per, cor.per]]).split('<div class="dvlg">')[0]}</td></tr>`).join('');
    return `<div class="dvhead"><h2>Dashboard · viagens ${nome}</h2><small>${n0(L.length)} veículos · ${n0(L.reduce((s, x) => s + (x.v.pacotes || 0), 0))} pacotes · ${nome === 'primárias' ? 'JMS, Consulta de viagens' : 'JMS, Consulta de viagens secundária'}</small></div>` + `<div class="dvduo">` + box('Veículos por classe', veic, '', 'Adiantado: chega (ou deve chegar) antes do horário planejado além da tolerância. No prazo: dentro da tolerância. Atrasado: depois do planejado além da tolerância. Quem ainda não chegou usa a previsão da Techis; sem Techis, o plano.') + box('Pacotes por classe', pacs, '', 'Os mesmos veículos, contados em pacotes carregados com destino a MG CGE.') + `</div>` +
      box('Impacto nos pacotes em relação à janela prevista', imp, '', 'Janela prevista = primeira janela depois da carga disponível se o veículo viesse no horário planejado. Possível = a mesma conta com a chegada real ou prevista. Antecipa = possível antes da prevista; perde = depois; sem janela = nenhuma restante no dia. Carga disponível = deslacre (ou chegada) + tempo de descarga e triagem.') +
      `<div class="dvduo">` + box('Motivos do impacto <small>pacotes</small>', hb(motRows), '', 'Por que a janela mudou: veículo adiantado, veículo atrasado, descarga e triagem (carga só fica pronta depois da janela) ou sem janela restante.') + box('Adiantados: quanto antes chegam <small>pacotes</small>', hb(fRows), '', 'Antecedência da chegada em relação ao planejado. Quanto maior, mais cedo a carga pode ser expedida, se houver janela.') + `</div>` +
      box('Janelas mais impactadas <small>pacotes que entram (verde) e saem (vermelho)</small>', hb(jRows), '', 'Entra = pacotes de veículos adiantados que passam a caber na janela. Sai = pacotes previstos nela que não chegam a tempo.') +
      box('Grupos de embarque <small>pacotes que antecipam, mantêm e perdem janela</small>', `<div class="dvscroll"><table class="dvt"><thead><tr><th>Grupo</th><th class="r">Antecipam</th><th class="r">Mantêm</th><th class="r">Perdem</th><th style="width:40%">Proporção</th></tr></thead><tbody>${gRows || '<tr><td colspan="5" class="mut">Sem dados.</td></tr>'}</tbody></table></div>`);
  }
  // aba de janelas impactadas com motivo
  function tabImpactos(L, nome) {
    const A = analise(L), f = P.busca.trim().toLowerCase();
    const l = A.imp.filter((e) => (!P.cls || e.x.cls === P.cls) && (!P.grupo || e.g.g === P.grupo) && (!P.impacto || e.g.tipo === P.impacto) && (!P.status || K.statusDe(e.x.v) === P.status) && (!f || [e.x.v.id, e.x.v.origem, e.g.g, e.motivo].join(' ').toLowerCase().includes(f)));
    const rows = l.sort((a, b) => b.g.q - a.g.q).map((e) => { const T = TIPO[e.g.tipo]; return `<tr><td>${pill(T[1], T[0])}</td><td class="lb">${esc(e.g.g)}</td><td>${esc(fj(e.g.prev && e.g.prev.t))} → ${e.g.pos ? '<b>' + esc(fj(e.g.pos.t)) + '</b>' : 'sem janela'}</td><td class="r"><b>${n0(e.g.q)}</b></td><td><b>${esc(e.x.v.id)}</b><br><small>${esc(e.x.v.origem)}</small></td><td>${pill(CLS[e.x.cls][1], CLS[e.x.cls][0])}</td><td>${esc(e.cat)}</td><td style="white-space:normal;min-width:320px">${esc(e.motivo)}</td></tr>`; });
    return box('Janelas impactadas e o motivo · viagens ' + nome + ' <small>' + n0(l.length) + ' de ' + n0(A.imp.length) + ' ocorrências · um veículo pode afetar mais de um grupo</small>',
      `<div class="dvscroll"><table class="dvt neto"><thead><tr><th>Impacto</th><th>Grupo de embarque</th><th>Janela: prevista → possível</th><th>Pacotes</th><th>Veículo</th><th>Classe</th><th>Motivo (categoria)</th><th>Motivo (detalhe)</th></tr></thead><tbody>${rows.join('') || '<tr><td colspan="8" class="mut">Nenhuma janela impactada para este filtro.</td></tr>'}</tbody></table></div>`);
  }

  // ---------- planilha: 3 abas (Dashboard explicado, Janelas impactadas, Veículos) ----------
  async function exportar() {
    if (typeof ExcelJS === 'undefined') { status('A biblioteca de planilha não carregou.', true); return; }
    const L = calcular(), A = analise(L), wb = new ExcelJS.Workbook(); wb.creator = 'Hub CGE';
    const dh = (s) => (s ? s.slice(0, 16) : ''), g1 = (g) => (g.prev ? dh(g.prev.t) : ''), g2 = (g) => (g.pos ? dh(g.pos.t) : '');
    const soma = (a, f) => a.reduce((s, x) => s + f(x), 0), pac = (x) => x.v.pacotes || 0;
    const LP = L.filter((x) => !x.v.sec), LS = L.filter((x) => x.v.sec), rp = N.resumo(LP), rs = N.resumo(LS), rt = N.resumo(L);
    const FILL = (c) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb: c } });

    // ===== Aba 1: Dashboard, cada bloco com a sua explicação =====
    const ws = wb.addWorksheet('Dashboard', { views: [{ showGridLines: false }] });
    ws.columns = [{ width: 44 }, { width: 16 }, { width: 16 }, { width: 16 }, { width: 16 }, { width: 16 }, { width: 16 }, { width: 16 }];
    let lin = 1;
    const linhaTxt = (t, o) => { const r = ws.getRow(lin); ws.mergeCells(lin, 1, lin, 8); const c = ws.getCell(lin, 1); c.value = t; c.alignment = { wrapText: true, vertical: 'top' }; if (o) Object.assign(c, o); lin++; return r; };
    const titulo = (t) => { const c = ws.getCell(lin, 1); ws.mergeCells(lin, 1, lin, 8); c.value = t; c.font = { bold: true, size: 12, color: { argb: 'FFFFFFFF' } }; c.fill = FILL('FFD71920'); ws.getRow(lin).height = 20; lin++; };
    const explica = (t) => { const r = linhaTxt(t, { font: { italic: true, color: { argb: 'FF555555' } } }); r.height = Math.max(18, Math.ceil(t.length / 120) * 15); };
    const tabela = (cab, linhas) => {
      cab.forEach((h, i) => { const c = ws.getCell(lin, i + 1); c.value = h; c.font = { bold: true }; c.fill = FILL('FFE9EDF1'); c.alignment = { horizontal: i ? 'right' : 'left', wrapText: true }; }); lin++;
      linhas.forEach((l) => { l.forEach((v, i) => { const c = ws.getCell(lin, i + 1); c.value = v; if (i && typeof v === 'number') c.numFmt = '#,##0'; if (i) c.alignment = { horizontal: 'right' }; }); lin++; });
      lin++;
    };
    const bloco = (tit, exp, cab, linhas) => { titulo(tit); explica(exp); tabela(cab, linhas); };

    const t0 = ws.getCell(lin, 1); ws.mergeCells(lin, 1, lin, 8); t0.value = 'Visão Neto · MG CGE · dia ' + fdia(P.dia); t0.font = { bold: true, size: 16 }; lin++;
    linhaTxt(`Gerado em ${agoraBR()} · JMS: ${sync.jms || '—'} · Techis: ${sync.tec || '—'} · tempo de descarga e triagem ${P.tempo} min · tolerância ±${P.tol} min`, { font: { color: { argb: 'FF555555' } } }); lin++;
    const pg = (r, k) => [r[k][0], r[k][1]];
    bloco('1. Recebimento: veículos e pacotes por classe', 'Classe = chegada real (ou deslacre) contra o horário planejado, com a tolerância acima. Quem ainda não chegou usa a previsão da Techis ou, sem Techis, o plano; se o horário planejado já passou e o veículo não chegou, conta como atrasado. Primárias = JMS, Consulta de viagens; secundárias = Consulta de viagens secundária.',
      ['Classe', 'Primárias: veículos', 'Primárias: pacotes', 'Secundárias: veículos', 'Secundárias: pacotes', 'Total: veículos', 'Total: pacotes'],
      [['Adiantados', 'adiantado'], ['No prazo', 'noprazo'], ['Atrasados', 'atrasado'], ['Todos do dia', 'total']].map(([n, k]) => [n, ...pg(rp, k), ...pg(rs, k), ...pg(rt, k)]));
    const real = L.filter((x) => x.v.chegada || x.v.deslacre), prev = L.filter((x) => !x.v.chegada && !x.v.deslacre);
    const S = SAIDAS.filter((s) => N.dia(s.t) === P.dia), saiu = S.filter((s) => s.saiu);
    const jd = A.J.filter((x) => N.dia(x.j.t) === P.dia), pPlano = soma(jd, (x) => x.previsto), pAgora = soma(jd, (x) => x.agora);
    bloco('2. Recebimento x expedição: planejado, real e previsão', 'Recebimento: planejado = veículos do dia; real = já chegaram ou foram deslacrados; previsão = ainda a caminho. Expedição: planejado = pacotes que o plano punha em cada janela do dia; real = saídas de CGE já feitas no JMS; previsão = pacotes que cabem nas janelas com as chegadas de agora.',
      ['', 'Planejado', 'Real', 'Previsão'],
      [['Recebimento (veículos)', L.length, real.length, prev.length], ['Recebimento (pacotes)', soma(L, pac), soma(real, pac), soma(prev, pac)], ['Expedição (pacotes nas janelas do dia)', pPlano, soma(saiu, (s) => s.pac), pAgora], ['Expedição (saídas)', S.length, saiu.length, S.length - saiu.length]]);
    bloco('3. Impacto nos pacotes em relação à janela prevista', 'Janela prevista = primeira janela depois da carga disponível se o veículo viesse no horário planejado. Possível = primeira janela depois da carga disponível real (deslacre ou chegada + tempo de descarga e triagem). Antecipa = possível antes da prevista; perde = depois; sem janela = nenhuma janela restante no dia.',
      ['Impacto', 'Primárias', 'Secundárias', 'Total'], [['Antecipam janela', 'antecipa'], ['Mantêm janela', 'mantem'], ['Perdem janela', 'perde'], ['Sem janela no dia', 'fora'], ['Grupo sem janela cadastrada', 'semcad']].map(([n, k]) => [n, rp[k], rs[k], rt[k]]));
    const imp = (a) => { const m = {}; for (const e of a) m[e.cat] = (m[e.cat] || 0) + e.g.q; return m; };
    const ip = imp(A.imp.filter((e) => !e.x.v.sec)), is = imp(A.imp.filter((e) => e.x.v.sec)), cats = Array.from(new Set(Object.keys(ip).concat(Object.keys(is))));
    bloco('4. Motivos do impacto (pacotes)', 'Veículo adiantado: chegou antes e a carga cabe numa janela anterior. Veículo atrasado: chegou depois e perdeu a janela prevista. Descarga e triagem: mesmo no prazo, a carga só fica disponível depois da janela. Sem janela restante: não há janela depois da carga disponível.',
      ['Motivo', 'Primárias', 'Secundárias', 'Total'], cats.map((k) => [k, ip[k] || 0, is[k] || 0, (ip[k] || 0) + (is[k] || 0)]).sort((a, b) => b[3] - a[3]));
    const faixas = [['até 1 h', 0, 60], ['1 a 3 h', 60, 180], ['3 a 6 h', 180, 360], ['mais de 6 h', 360, 1e9]];
    const fa = (a, [, x, y]) => a.filter((v) => v.cls === 'adiantado' && -v.dif >= x && -v.dif < y);
    bloco('5. Adiantados: quanto antes chegam', 'Antecedência da chegada (real ou prevista) em relação ao horário planejado. Quanto maior, mais cedo a carga pode ser expedida, se houver janela.',
      ['Antecedência', 'Primárias: veículos', 'Primárias: pacotes', 'Secundárias: veículos', 'Secundárias: pacotes'], faixas.map((f) => [f[0], fa(LP, f).length, soma(fa(LP, f), pac), fa(LS, f).length, soma(fa(LS, f), pac)]));
    bloco('6. Janelas mais impactadas (15 maiores)', 'Entra = pacotes de veículos adiantados que passam a caber na janela; Sai = pacotes previstos nela que não chegam a tempo; Saldo = previsto agora − previsto no plano. Tipo da janela segue o JMS (primária ou secundária).',
      ['Grupo de embarque · janela', 'Tipo da janela', 'Previsto no plano', 'Entra', 'Sai', 'Previsto agora', 'Saldo'],
      A.J.filter((j) => j.ganha || j.perde).sort((a, b) => (b.ganha + b.perde) - (a.ganha + a.perde)).slice(0, 15).map((j) => [j.g + ' · ' + dh(j.j.t), tipoJanela(j), j.previsto, j.ganha, j.perde, j.agora, j.agora - j.previsto]));
    const gm = {}; for (const e of A.imp) { const o = (gm[e.g.g] = gm[e.g.g] || { ap: 0, as: 0, pp: 0, ps: 0 }); const s = e.x.v.sec; if (e.g.tipo === 'antecipa') o[s ? 'as' : 'ap'] += e.g.q; else o[s ? 'ps' : 'pp'] += e.g.q; }
    bloco('7. Grupos de embarque (pacotes)', 'Grupo de embarque = grupo do plano de docas (aba DOCAS E ROTAS) ao qual pertence a base de destino de cada pedido.',
      ['Grupo de embarque', 'Antecipam: primárias', 'Antecipam: secundárias', 'Perdem: primárias', 'Perdem: secundárias'], Object.entries(gm).sort((a, b) => (b[1].ap + b[1].as + b[1].pp + b[1].ps) - (a[1].ap + a[1].as + a[1].pp + a[1].ps)).map(([g, o]) => [g, o.ap, o.as, o.pp, o.ps]));
    linhaTxt('As abas "Janelas impactadas" e "Veículos" trazem o detalhe por ID, com filtro em todas as colunas (Tipo, Classe, Grupo, Motivo).', { font: { italic: true, color: { argb: 'FF555555' } } });

    // ===== Abas 2 e 3: detalhe por ID, uma aba cada, com filtro =====
    const aba = (nome, cab, linhas, larg) => {
      const w = wb.addWorksheet(nome, { views: [{ state: 'frozen', ySplit: 1 }] }); w.addRow(cab);
      const h = w.getRow(1); h.font = { bold: true, color: { argb: 'FFFFFFFF' } }; h.fill = FILL('FFD71920'); h.alignment = { vertical: 'middle', wrapText: true };
      linhas.forEach((l) => w.addRow(l)); w.columns.forEach((c, i) => { c.width = (larg && larg[i]) || 16; });
      if (linhas.length) w.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cab.length } };
    };
    aba('Janelas impactadas', ['Tipo da viagem', 'Impacto', 'Grupo de embarque', 'Janela prevista', 'Janela possível', 'Diferença (h)', 'Pacotes', 'Viagem (ID)', 'Origem', 'Classe do veículo', 'Desvio (min)', 'Categoria do motivo', 'Motivo'],
      A.imp.slice().sort((a, b) => (a.x.v.sec - b.x.v.sec) || (b.g.q - a.g.q)).map((e) => [e.x.v.sec ? 'Secundária' : 'Primária', TIPO[e.g.tipo][0], e.g.g, g1(e.g), g2(e.g), e.g.delta == null ? '' : Math.round(e.g.delta * 10) / 10, e.g.q, e.x.v.id, e.x.v.origem, CLS[e.x.cls][0], Math.round(e.x.dif), e.cat, e.motivo]),
      [14, 18, 22, 17, 17, 12, 10, 24, 20, 16, 12, 22, 90]);
    aba('Veículos', ['Tipo da viagem', 'Classe', 'Viagem (ID)', 'Origem', 'Linha', 'Status', 'Planejado (chegada)', 'Real (chegada)', 'Previsão', 'Fonte da previsão', 'Techis: previsão', 'Techis: km restantes', 'Deslacre', 'Desvio (min)', 'Pacotes', 'Carga disponível', 'Grupos de embarque (pacotes)', 'Janela prevista → possível', 'Onde ganha', 'Onde perde'],
      L.slice().sort((a, b) => (a.v.sec - b.v.sec) || (a.v.plano < b.v.plano ? -1 : 1)).map((x) => [x.v.sec ? 'Secundária' : 'Primária', CLS[x.cls][0], x.v.id, x.v.origem, x.v.linha, K.statusDe(x.v), dh(x.v.plano), dh(x.v.chegada), (!x.v.chegada && !x.v.deslacre) ? dh(x.ref) : '', x.fonte, x.tech && !x.tech.erro ? dh(x.tech.eta) : '', x.tech && x.tech.km > 0 ? Math.round(x.tech.km) : '', dh(x.v.deslacre), Math.round(x.dif), x.v.pacotes || 0, dh(x.disp), x.grupos.map((g) => `${g.g} ${g.q}`).join(' | '), x.grupos.map((g) => `${g1(g)} → ${g2(g) || 'sem janela'} (${TIPO[g.tipo][0]})`).join(' | '), x.grupos.filter((g) => g.tipo === 'antecipa' || g.tipo === 'mantem').map((g) => `  →  (+${g.q})`).join(' | '), x.grupos.filter((g) => g.tipo === 'perde' || g.tipo === 'sem').map((g) => `  → ${g2(g) || 'sem janela'} (−${g.q})`).join(' | ')]),
      [14, 14, 24, 22, 24, 18, 17, 17, 17, 18, 17, 12, 17, 12, 10, 17, 50, 60, 50, 50]);

    const buf = await wb.xlsx.writeBuffer(), nome = 'VisaoNeto_' + P.dia.replace(/-/g, '') + '.xlsx';
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); a.download = nome; a.click();
    status('Planilha ' + nome + ' exportada: Dashboard explicado, ' + n0(A.imp.length) + ' janelas impactadas e ' + n0(L.length) + ' veículos.');
  }

  // ---------- janela flutuante com o que compõe cada indicador ----------
  function abrirKpi(kp) {
    const L = ULT, A = analise(L), fim = (a, f) => a.reduce((s, x) => s + f(x), 0), pc = (x) => x.v.pacotes || 0;
    const cab = (tit, exp) => `<div class="mdh"><b>${tit}</b><button id="mdX" class="ghost">Fechar</button></div><p class="mdi">${exp}</p>`;
    const veic = (a) => `<table class="dvt"><thead><tr><th>Viagem</th><th>Tipo</th><th>Origem</th><th>Planejado</th><th>Real (chegada)</th><th>Previsão</th><th>Desvio</th><th class="r">Pacotes</th></tr></thead><tbody>${a.map((x) => `<tr class="clk" data-id="${esc(x.v.id)}"><td><b>${esc(x.v.id)}</b></td><td>${x.v.sec ? 'Secundária' : 'Primária'}</td><td>${esc(x.v.origem)}</td><td>${fh(x.v.plano)}</td><td>${fh(x.v.chegada) || '—'}</td><td>${!x.v.chegada && !x.v.deslacre ? fh(x.ref) + ' <small>' + esc(x.fonte) + '</small>' : '—'}</td><td>${hm(x.dif)}</td><td class="r"><b>${n0(pc(x))}</b></td></tr>`).join('') || '<tr><td colspan="8" class="mut">Nenhum veículo.</td></tr>'}</tbody><tfoot><tr><td colspan="7"><b>Total · ${n0(a.length)} veículos</b></td><td class="r"><b>${n0(fim(a, pc))}</b></td></tr></tfoot></table>`;
    const impl = (a) => `<table class="dvt"><thead><tr><th>Grupo</th><th>Janela: prevista → possível</th><th class="r">Pacotes</th><th>Veículo</th><th>Motivo</th></tr></thead><tbody>${a.sort((x, y) => y.g.q - x.g.q).map((e) => `<tr class="clk" data-id="${esc(e.x.v.id)}" data-g="${esc(e.g.g)}"><td>${esc(e.g.g)}</td><td>${esc(fj(e.g.prev && e.g.prev.t))} → ${e.g.pos ? esc(fj(e.g.pos.t)) : 'sem janela'}</td><td class="r"><b>${n0(e.g.q)}</b></td><td><b>${esc(e.x.v.id)}</b><br><small>${esc(e.x.v.origem)}</small></td><td style="white-space:normal"><b>${esc(e.cat)}</b><br>${esc(e.motivo)}</td></tr>`).join('') || '<tr><td colspan="5" class="mut">Nada.</td></tr>'}</tbody><tfoot><tr><td colspan="2"><b>Total · ${n0(a.length)} ocorrências</b></td><td class="r"><b>${n0(fim(a, (e) => e.g.q))}</b></td><td colspan="2"></td></tr></tfoot></table>`;
    const jan = (a, campo) => `<table class="dvt"><thead><tr><th>Grupo de embarque</th><th>Janela</th><th>Tipo</th><th>Origem da janela</th><th class="r">Previsto no plano</th><th class="r">Entra</th><th class="r">Sai</th><th class="r">Previsto agora</th></tr></thead><tbody>${a.map((j) => `<tr><td>${esc(j.g)}</td><td><b>${fh(j.j.t)}</b></td><td>${tipoJanela(j)}</td><td>${esc(j.j.fontes.join(' + '))}</td><td class="r">${n0(j.previsto)}</td><td class="r bom">${n0(j.ganha)}</td><td class="r ruim">${n0(j.perde)}</td><td class="r"><b>${n0(j.agora)}</b></td></tr>`).join('') || '<tr><td colspan="8" class="mut">Nenhuma janela.</td></tr>'}</tbody><tfoot><tr><td colspan="4"><b>Total · ${n0(a.length)} janelas</b></td><td class="r"><b>${n0(fim(a, (j) => j.previsto))}</b></td><td class="r"><b>${n0(fim(a, (j) => j.ganha))}</b></td><td class="r"><b>${n0(fim(a, (j) => j.perde))}</b></td><td class="r"><b>${n0(fim(a, (j) => j.agora))}</b></td></tr></tfoot></table>`;
    const hoje2 = A.J.filter((j) => N.dia(j.j.t) === P.dia), real = L.filter((x) => x.v.chegada || x.v.deslacre), prev = L.filter((x) => !x.v.chegada && !x.v.deslacre), S = SAIDAS.filter((s) => N.dia(s.t) === P.dia && s.saiu);
    const C = {
      ad: ['Adiantados', 'Veículos que chegam (ou devem chegar) antes do horário planejado, além da tolerância de ±' + P.tol + ' min.', () => veic(L.filter((x) => x.cls === 'adiantado'))],
      np: ['No prazo', 'Veículos dentro da tolerância de ±' + P.tol + ' min do horário planejado.', () => veic(L.filter((x) => x.cls === 'noprazo'))],
      at: ['Atrasados', 'Veículos que chegam (ou devem chegar) depois do horário planejado, além da tolerância. Quem já passou do horário e não chegou também conta aqui.', () => veic(L.filter((x) => x.cls === 'atrasado'))],
      todos: ['Todos do dia', 'Todas as viagens com carga que chegam em MG CGE no dia (planejadas, chegadas ou deslacradas nele). Canceladas e viagens sem pacote carregado ficam de fora.', () => veic(L)],
      chega: ['Chegarão adiantados (previsão)', 'Veículos que ainda não chegaram e, pela posição na Techis (ou pelo plano), devem chegar antes do planejado.', () => veic(L.filter((x) => !x.v.chegada && !x.v.deslacre && x.cls === 'adiantado'))],
      ant: ['Pacotes que antecipam janela', 'Pacotes cuja carga fica disponível a tempo de uma janela anterior à prevista. Cada linha é um veículo e um grupo de embarque; clique para ver tudo do veículo.', () => impl(A.imp.filter((e) => e.g.tipo === 'antecipa'))],
      per: ['Pacotes que perdem janela', 'Pacotes cuja carga só fica disponível depois da janela prevista (ou sem janela restante). Cada linha é um veículo e um grupo de embarque.', () => impl(A.imp.filter((e) => e.g.tipo === 'perde' || e.g.tipo === 'sem'))],
      'c-plan': ['Recebimento · planejado', 'Todos os veículos do dia, com os pacotes carregados.', () => veic(L)],
      'c-real': ['Recebimento · real', 'Veículos que já chegaram ou foram deslacrados em MG CGE.', () => veic(real)],
      'c-prev': ['Recebimento · previsão', 'Veículos ainda a caminho, com a previsão da Techis (ou do plano).', () => veic(prev)],
      'e-plan': ['Expedição · planejado', 'Janelas de expedição do dia e o que o plano previa colocar em cada uma (veículos no horário planejado).', () => jan(hoje2.slice().sort((a, b) => N.ms(a.j.t) - N.ms(b.j.t)))],
      'e-real': ['Expedição · real', 'Saídas de CGE do dia que já saíram, segundo o JMS (Consulta de viagens e Consulta de viagens secundária).', () => `<table class="dvt"><thead><tr><th>Viagem</th><th>Tipo</th><th>Destino</th><th>Grupo</th><th>Planejado de saída</th><th>Saiu</th><th class="r">Pacotes</th></tr></thead><tbody>${S.map((s) => `<tr><td><b>${esc(s.id)}</b></td><td>${esc(s.tipo)}</td><td>${esc(s.destino)}</td><td>${esc(s.grupo)}</td><td>${fh(s.t)}</td><td>${fh(s.saiu)}</td><td class="r"><b>${n0(s.pac)}</b></td></tr>`).join('') || '<tr><td colspan="7" class="mut">Nenhuma saída ainda.</td></tr>'}</tbody><tfoot><tr><td colspan="6"><b>Total · ${n0(S.length)} saídas</b></td><td class="r"><b>${n0(fim(S, (s) => s.pac))}</b></td></tr></tfoot></table>`],
      'e-prev': ['Expedição · previsão (cabe agora)', 'Pacotes que cabem em cada janela do dia com as chegadas de agora: o previsto no plano, mais o que entra por adiantamento, menos o que sai por atraso.', () => jan(hoje2.slice().sort((a, b) => b.agora - a.agora))]
    };
    const d = C[kp]; if (!d) return; abrirModal(cab(d[0], d[1]) + d[2]());
  }
  // faixa fixa: recebimento x expedição, sempre visível
  function comparativo(L) {
    const soma = (a, f) => a.reduce((s, x) => s + f(x), 0), pac = (x) => x.v.pacotes || 0;
    const real = L.filter((x) => x.v.chegada || x.v.deslacre), prev = L.filter((x) => !x.v.chegada && !x.v.deslacre);
    const S = SAIDAS.filter((s) => N.dia(s.t) === P.dia), saiu = S.filter((s) => s.saiu), falta = S.filter((s) => !s.saiu);
    const grupos = Array.from(new Set(L.flatMap((x) => x.grupos.map((g) => g.g)))), J = N.porJanela(L, grupos, janelasDe).filter((x) => N.dia(x.j.t) === P.dia);
    const pPlano = soma(J, (x) => x.previsto), pAgora = soma(J, (x) => x.agora), sd = pAgora - pPlano;
    const c = (t, v, s, k, kp) => `<div class="cmp-c ${k || ''}" data-kp="${kp}" role="button" tabindex="0" title="Clique para ver o que compõe este número"><span>${t}</span><b>${v}</b><small>${s}</small></div>`;
    return `<div class="cmp"><div class="cmp-g"><h4>Recebimento em MG CGE <small>veículos · pacotes</small></h4><div class="cmp-l">` +
      c('Planejado', n0(L.length), n0(soma(L, pac)) + ' pac.', '', 'c-plan') + c('Real (chegou / deslacrou)', n0(real.length), n0(soma(real, pac)) + ' pac.', 'ok', 'c-real') + c('Previsão (a caminho)', n0(prev.length), n0(soma(prev, pac)) + ' pac. · Techis/plano', '', 'c-prev') + `</div></div>` +
      `<div class="cmp-g"><h4>Expedição de MG CGE <small>saídas e pacotes nas janelas do dia</small></h4><div class="cmp-l">` +
      c('Planejado (plano das janelas)', n0(pPlano), 'pac. previstos nas janelas', '', 'e-plan') + c('Real (saídas no JMS)', n0(saiu.length) + ' saídas', n0(soma(saiu, (s) => s.pac)) + ' pac. já saíram', 'ok', 'e-real') + c('Previsão (cabe agora)', n0(pAgora), (sd ? (sd > 0 ? '+' : '') + n0(sd) + ' vs plano · ' : '') + n0(falta.length) + ' saídas por sair', sd < 0 ? 'ruim' : sd > 0 ? 'bom' : '', 'e-prev') + `</div></div></div>`;
  }
  function desenhar() {
    const corpo = $('rwCorpo'), y = corpo.scrollTop, sx = Array.from(corpo.querySelectorAll('.dvscroll')).map((e) => [e.scrollLeft, e.scrollTop]);
    const L = calcular(), r = N.resumo(L);
    $('kpis').innerHTML = kpis(r, L); $('comp').innerHTML = comparativo(L);
    const sts = Array.from(new Set(L.map((x) => K.statusDe(x.v)).filter(Boolean))).sort(), fs = $('fStatus');
    if (fs.dataset.op !== sts.join('|')) { fs.dataset.op = sts.join('|'); fs.innerHTML = '<option value="">Todas</option>' + sts.map((s) => `<option${P.status === s ? ' selected' : ''}>${esc(s)}</option>`).join(''); }
    document.querySelectorAll('.tabs button[data-aba]').forEach((b) => b.classList.toggle('on', b.dataset.aba === aba));
    const sec2 = aba === 'sec', Lt = L.filter((x) => !!x.v.sec === sec2), nm = sec2 ? 'secundárias' : 'primárias';
    ULT = L; const det = (tit, corpo, aberto) => `<details class="dvd"${aberto ? ' open' : ''}><summary>${tit}</summary>${corpo}</details>`;
    const h = compacto(Lt, nm) + det('ID por ID: onde ganha e onde perde', tabIds(Lt, nm), true) + det('Dashboard explicado', dashTipo(Lt, nm)) + det('Janelas impactadas e o motivo (tabela)', tabImpactos(Lt, nm)) + det('Veículos por ID', tabVeic(Lt, sec2 ? 'secundário' : 'primário', sec2 ? 'JMS, Consulta de viagens secundária' : 'JMS, Consulta de viagens')) + det('Janelas de expedição', tabJanelas(L, sec2 ? 'Secundária' : 'Primária', sec2 ? 'saídas de CGE pelas viagens secundárias' : 'saídas de CGE pelas viagens primárias (ex.: CGE → MG CHV)')) + det('Como a conciliação é calculada', NOTAS);
    corpo.innerHTML = h;
    Array.from(corpo.querySelectorAll('.dvscroll')).forEach((e, i) => { if (sx[i]) { e.scrollLeft = sx[i][0]; e.scrollTop = sx[i][1]; } });
    corpo.scrollTop = y;
    $('sincJms').textContent = sync.jms || '—'; $('sincJms').className = sync.jmsErro ? 'ruim' : '';
    $('sincTec').textContent = sync.tec || '—';
    $('rwInfo').textContent = semCarga ? n0(semCarga) + ' viagens do dia ainda sem carga ficam fora.' : '';
    aplicarDicas(document);
  }

  // ---------- dicas ----------
  const DICAS = {
    'classe': 'Adiantado: chegou (ou deve chegar) antes do horário planejado além da tolerância. No prazo: dentro da tolerância. Atrasado: depois do horário planejado além da tolerância.',
    'viagem (id)': 'Número da viagem no JMS.', 'origem / linha': 'Unidade de origem e linha da viagem.', 'status': 'Situação da viagem no JMS (Descarregando = já deslacrada, ainda não concluída).',
    'planejado': 'Horário planejado de chegada em MG CGE.', 'chegada real / techis': 'Chegada real em MG CGE; se ainda não chegou, a previsão da Techis (com km restantes).',
    'deslacre': 'Horário real do deslacre (início da descarga) em MG CGE.', 'desvio': 'Diferença entre a chegada (real, Techis ou plano) e o planejado. Verde = adiantado, vermelho = atrasado. Embaixo, de onde veio a previsão.',
    'pacotes': 'Pacotes carregados na viagem com destino a MG CGE.', 'grupos de embarque (pacotes)': 'Como os pacotes se dividem pelos grupos de embarque do plano de docas, pelo destino de cada pedido.',
    'carga disponível': 'Primeiro momento em que a carga pode entrar numa expedição: deslacre (ou chegada/previsão) + tempo de descarga e triagem.',
    'janela: prevista → possível': 'Prevista: janela que o plano esperava para esta carga. Possível: janela que a chegada real ou prevista permite. Verde antecipa, vermelho perde.',
    'grupo de embarque': 'Grupo de embarque do plano de docas.', 'janela': 'Horário da janela de expedição.', 'origem da janela': 'Plano (H EXPED) e/ou viagem de saída já criada no JMS.',
    'viagem de saída no jms': 'Viagem saindo de MG CGE nessa janela (primária ou secundária), com situação e pacotes carregados.', 'previsto no plano': 'Pacotes que o plano esperava colocar nesta janela (veículos no horário planejado).',
    'entra por adiantamento': 'Pacotes de veículos adiantados que passam a caber nesta janela, antes da que estava prevista.', 'sai por atraso': 'Pacotes que estavam previstos nesta janela e não chegam a tempo (atraso).',
    'previsto agora': 'Pacotes que cabem nesta janela com as chegadas de agora.', 'saldo': 'Previsto agora − previsto no plano.',
    'adiantados': 'Veículos que chegam antes do horário planejado.', 'no prazo': 'Veículos dentro da tolerância do horário planejado.', 'atrasados': 'Veículos depois do horário planejado.',
    'todos do dia': 'Todos os veículos do dia com carga.', 'pacotes que antecipam janela': 'Pacotes cuja janela possível é anterior à prevista: dá para expedir mais cedo.', 'pacotes que perdem janela': 'Pacotes que não chegam a tempo da janela prevista (ou sem janela restante).'
  };
  const nz = (s) => String(s || '').replace(/\s+/g, ' ').trim().toLowerCase();
  function aplicarDicas(raiz) {
    raiz.querySelectorAll('th, .kpi span').forEach((e) => { const d = DICAS[nz(e.textContent)]; if (d) e.setAttribute('data-tip', d); });
    raiz.querySelectorAll('.kpi[data-kp]').forEach((c) => { const d = DICAS[nz(c.querySelector('span').textContent)]; c.setAttribute('data-tip', (d ? d + ' ' : '') + 'Clique para ver o que compõe este número.'); });
  }
  function ligarDicas() {
    let tip = null, tm = 0; const esconde = () => { clearTimeout(tm); if (tip) tip.style.display = 'none'; };
    document.addEventListener('mouseover', (e) => {
      const el = e.target.closest && e.target.closest('[data-tip]'); if (!el) return; clearTimeout(tm);
      tm = setTimeout(() => {
        if (!tip) { tip = document.createElement('div'); tip.id = 'rwTip'; document.body.appendChild(tip); }
        tip.textContent = el.getAttribute('data-tip'); tip.style.display = 'block';
        const r = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
        const x = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), window.innerWidth - w - 8); let y = r.bottom + 8; if (y + h > window.innerHeight - 8) y = Math.max(8, r.top - h - 8);
        tip.style.left = x + 'px'; tip.style.top = y + 'px';
      }, 120);
    });
    document.addEventListener('mouseout', (e) => { if (e.target.closest && e.target.closest('[data-tip]')) esconde(); });
    document.addEventListener('scroll', esconde, true); document.addEventListener('click', esconde, true);
  }

  // ---------- ciclo de leitura (JMS + Techis a cada minuto) ----------
  async function ciclo(forcar) {
    if (lendo) return; if (!forcar && document.hidden) return;
    if (!mexeuDia && hoje() !== P.dia) P.dia = hoje();
    if (!(await lerToken())) { sync.jms = 'sem token do JMS'; sync.jmsErro = true; desenhar(); status('Sem token do JMS: abra o JMS, navegue em qualquer tela e clique em Atualizar.', true); return; }
    lendo = true; avisos = []; sync.jms = 'lendo…'; sync.jmsErro = false; $('rwLer').disabled = true; desenhar();
    try {
      etapa(0, 0.5, 'Lendo as viagens do JMS…'); const r = await COL.coletar(ctx(), { de: P.dia, ate: P.dia, cache: cacheJms, antes: 1, depois: 1 }); V = r.viagens; avisos = avisos.concat(r.avisos || []);
      etapa(0.5, 0.6, 'Lendo as saídas de CGE no JMS…'); await lerSaidas(); try { await lerPadrao(); } catch (e) { if (e instanceof COL.SemSessao) throw e; avisos.push('Padrão de saídas do JMS não lido: ' + e.message); } quandoLeu = agoraBR().slice(11, 16); sync.jms = 'sincronizado às ' + quandoLeu + ' · ' + n0(V.length) + ' viagens, ' + n0(SAIDAS.length) + ' saídas'; desenhar();
      const rel = viagensDoDia();
      sync.tec = 'lendo…'; progresso(0.62, 'Sincronizando com a Techis…'); desenhar(); await lerTechis(rel); resumoTechis(rel); desenhar();
      etapa(0.85, 1, 'Lendo o destino dos pacotes…'); await lerMixes(rel); progresso(1, 'Sincronização concluída.'); ultimo = Date.now(); desenhar();
      $('rwAviso').textContent = avisos.slice(0, 3).join(' · ');
      status(`${V.length} viagens lidas · ${SAIDAS.length} saídas de CGE · ${techCache.size} veículos consultados na Techis.`);
    } catch (e) {
      const sem = e instanceof COL.SemSessao; sync.jms = sem ? 'sessão expirada' : 'falha na leitura'; sync.jmsErro = true; desenhar();
      status((sem ? 'O JMS recusou a sessão: abra o JMS e clique em Atualizar. ' : 'Falha: ') + (e.message || e), true);
    } finally { lendo = false; $('rwLer').disabled = false; setTimeout(() => { if (!lendo) progresso(0); }, 2500); }
  }

  function iniciar() {
    $('nDia').value = P.dia; $('nTempo').value = P.tempo; $('nTol').value = P.tol;
    $('fCls').innerHTML = '<option value="">Todas</option>' + Object.keys(CLS).map((k) => `<option value="${k}">${PL[k]}</option>`).join('');
    $('fGrupo').innerHTML = '<option value="">Todos</option>' + MAPA.grupos.map((g) => `<option>${esc(g)}</option>`).join('');
    document.addEventListener('change', (e) => {
      const t = e.target;
      if (t.id === 'nDia' && t.value) { P.dia = t.value; mexeuDia = P.dia !== hoje(); desenhar(); ciclo(true); }
      else if (t.id === 'nTempo') { P.tempo = Math.max(0, Number(t.value) || 0); guardar(); desenhar(); }
      else if (t.id === 'nTol') { P.tol = Math.max(0, Number(t.value) || 0); guardar(); desenhar(); }
      else if (t.id === 'fCls') { P.cls = t.value; desenhar(); }
      else if (t.id === 'fGrupo') { P.grupo = t.value; desenhar(); }
      else if (t.id === 'fStatus') { P.status = t.value; desenhar(); }
      else if (t.id === 'fImpacto') { P.impacto = t.value; desenhar(); }
      else if (t.id === 'fJan') { P.jan = t.value; desenhar(); }
    });
    $('fBusca').addEventListener('input', (e) => { P.busca = e.target.value; desenhar(); });
    document.addEventListener('click', (e) => {
      const kk = e.target.closest && e.target.closest('[data-kp]'); if (kk) { abrirKpi(kk.dataset.kp); return; }
      const bk = e.target.closest && e.target.closest('.bk[data-b]'); if (bk) { detalheJanela(Number(bk.dataset.b)); return; }
      const c = e.target.closest && e.target.closest('.chip[data-id], .clk[data-id]'); if (c) { detalhe(c.dataset.id, c.dataset.g); return; }
      const b = e.target.closest && e.target.closest('.tabs button[data-aba]'); if (b) { aba = b.dataset.aba; desenhar(); }
    });
    $('nHoje').onclick = () => { P.dia = hoje(); mexeuDia = false; $('nDia').value = P.dia; desenhar(); ciclo(true); };
    $('nOntem').onclick = () => { P.dia = N.somaDias(hoje(), -1); mexeuDia = true; $('nDia').value = P.dia; desenhar(); ciclo(true); };
    $('fLimpar').onclick = () => { Object.assign(P, { cls: '', grupo: '', busca: '', status: '', impacto: '', jan: '' }); ['fCls', 'fGrupo', 'fStatus', 'fImpacto', 'fJan', 'fBusca'].forEach((i) => { $(i).value = ''; }); desenhar(); };
    $('rwLer').onclick = () => ciclo(true);
    $('nExp').onclick = async () => { try { await exportar(); } catch (e) { status('Não consegui exportar: ' + (e.message || e), true); } };
    setInterval(() => { if (Date.now() - ultimo > 60000) ciclo(false); }, 15000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - ultimo > 60000) ciclo(false); });
    ligarDicas(); desenhar(); ciclo(true);
  }
  function guardar() { try { localStorage.setItem('neto', JSON.stringify({ tempo: P.tempo, tol: P.tol })); } catch (_) {} }
  iniciar();
})();
