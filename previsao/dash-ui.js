// Interface do dashboard: KPIs, mapa, gráficos, tabela e painel da rota.
(function (root) {
  const { $, esc, fmtN, volH, pc, sg, pct1, hhmm, ddhh, compact, dur, span, hm, dm, p2, parseTs, MIN } = root.U;
  const D = root.D, S = D.S, MAP = root.MAP, JC = root.JMS_CORE;

  const UI = { scope: 'DIA', sel: null, mode: 'fleet', basis: 'plan', openKpi: null, f: { q: '', status: 'TODAS', atraso: false, gps: false, dados: false }, sort: { k: 'plan', dir: 1 }, busy: false, nextAt: 0, gpsNextAt: 0, theme: 'light' };
  const NOMES = { DESC: 'Descarregado', DESCG: 'Descarregando', PATIO: 'No pátio', TRANS: 'Em trânsito', CARGA: 'Ainda na origem' };
  const COLV = { DESC: 'var(--c-desc)', DESCG: 'var(--c-descg)', PATIO: 'var(--c-patio)', TRANS: 'var(--c-trans)', CARGA: 'var(--c-carga)', SEM: 'var(--c-sem)' };
  const ORDEM = ['DESCARREGADO', 'DESCARREGANDO', 'NO PATIO', 'EM TRANSITO', 'CARREGADA', 'SEM CARREGAMENTO'];
  const LBL = (s) => ({ 'NO PATIO': 'no pátio', 'EM TRANSITO': 'em trânsito', 'SEM CARREGAMENTO': 'sem carga', 'CARREGADA': 'carregada', 'DESCARREGADO': 'descarregado', 'DESCARREGANDO': 'descarregando' }[s] || s.toLowerCase());
  const GK = (t) => (t.status === 'SEM CARREGAMENTO' ? 'SEM' : t.grp);
  const pl = (n, a, b) => `${fmtN(n)} ${n === 1 ? a : b}`;
  const base = () => S.cfg.baseSimple;
  const A = () => S.A;
  const tripBy = (id) => (S.A ? S.A.trips.find((t) => t.id === id) : null);
  const ts = () => (S.A ? S.A.trips.filter((t) => UI.scope === 'DIA' || t.turno === UI.scope) : []);
  const sumV = (l) => l.reduce((s, t) => s + t.vol, 0);

  function setMsg(text, kind, retry) {
    const el = $('msg');
    if (!text) { el.hidden = true; return; }
    el.hidden = false; el.className = 'msg' + (kind ? ' ' + kind : '');
    el.innerHTML = esc(text) + (retry ? ' <button class="retry" id="retryBtn">Tentar de novo</button>' : '');
    if (retry) $('retryBtn').onclick = refresh;
  }
  const etaTxt = (t) => { const e = t.x && t.x.eta; if (!e) return '—'; return (root.U.dayStr(e.when) === S.day ? '' : dm(e.when) + ' ') + hm(e.when); };
  const countdown = (t) => (t.chegou ? 'chegou' : !t.x.eta ? '—' : t.x.eta.vencida ? 'atrasada' : t.x.etaMin <= 1 ? 'agora' : 'em ' + span(t.x.etaMin));
  // onde o veículo está, em texto simples e em linha para os cartões
  function whereText(t) {
    const x = t.x;
    if (t.chegou) return `${t.status === 'NO PATIO' ? 'No pátio de' : t.status === 'DESCARREGANDO' ? 'Descarregando em' : 'Em'} ${base()}`;
    if (x.pos) return (x.where || `${x.pos.lat.toFixed(3)}, ${x.pos.lng.toFixed(3)}`) + (x.kmLeft != null ? ` · a ${fmtN(Math.round(x.kmLeft))} km de ${base()}` : '') + (x.stale ? ' · sinal antigo' : '');
    if (t.grp === 'CARGA') return `Ainda na origem (${t.origin})`;
    return 'Sem sinal de rastreio';
  }
  const whereLine = (t) => `<span class="loc">📍 ${esc(whereText(t))}</span>`;
  const nowDay = () => root.U.dayStr(D.now());

  // ---------- carga ----------
  async function refresh(o) {
    if (UI.busy) return;
    UI.busy = true; UI.buscaEm = Date.now(); $('btnRefresh').disabled = true; $('updTxt').textContent = 'atualizando…'; renderCarga();
    try {
      setMsg('Buscando viagens no JMS…', '');
      await D.load();
      root.VEH.detect();
      setMsg('');
      $('main').hidden = false;
      if (MAP.map) MAP.map.invalidateSize();
      $('btnXlsx').disabled = !S.rows.length;
      if ($('btnDesl')) $('btnDesl').disabled = !S.rows.length;
      if ($('btnDv')) $('btnDv').disabled = !S.rows.length;
      render();
      if (root.AOVIVO) root.AOVIVO.desenhar();
      if (!S.A.trips.length) setMsg('Nenhuma viagem com chegada planejada nesse dia.', '');
      scheduleNext();
      // mudança no JMS (placa, saída, status…) → reconsulta o rastreio já, sem esperar o ciclo de 60 s
      if (!(o && o.noGps === true) || root.VEH.changed) gpsPass(true);
    } catch (e) {
      setMsg(e.message || String(e), 'err', true);
      if (!S.A) $('main').hidden = true;
      $('updTxt').textContent = 'falha ao atualizar';
    } finally { UI.busy = false; $('btnRefresh').disabled = false; renderCarga(); }
  }
  async function gpsPass(withRoutes) {
    try {
      let ult = 0;
      const r = await D.syncGps((n, tot) => { UI.gpsProg = n < tot ? `rastreio ${n}/${tot}` : null; if (n === tot || n - ult >= 3) { ult = n; try { D.derive(); renderLive(); } catch (e) { } } });
      UI.gpsProg = null;
      if (r && r.skipped) { UI.gpsMsg = r.skipped; } else UI.gpsMsg = null;
      D.derive(); renderLive();
      if (await D.reverseAll()) { D.derive(); renderLive(); }
      if (withRoutes && S.cfg.osrm) { await D.routesForFleet(() => {}); renderLive(); }
      if (UI.sel) focusSel(true);
    } catch (e) { UI.gpsMsg = 'Rastreio Techis: ' + (e.message || e); renderLive(); }
    UI.gpsNextAt = Date.now() + 60000;
    updStatus();
  }
  function scheduleNext() { UI.nextAt = S.cfg.auto > 0 ? Date.now() + S.cfg.auto * 1000 : 0; }

  // ---------- render geral ----------
  // desenha só a tela visível (as outras são redesenhadas ao abrir a aba) — mantém o painel fluido
  function paint(live) {
    const v = root.VIEWS.view;
    if (v === 'op') { renderKpis(); renderHoras(); renderAcum(); renderProximas(); renderAlertas(); root.VEH.renderActivity(); renderMap(live); renderSide(); renderStrip(); }
    else if (v === 'veic') renderTable();
    else if (v === 'orig') root.VEH.renderConsol();
    root.VIEWS.render(); root.VEH.refreshDrawer(); updStatus();
  }
  function render() {
    if (!S.A) return;
    renderScopes(); paint(false);
    $('baseLbl').textContent = `Previsão de descarregamento · MG ${base()}${S.demo ? ' · DEMONSTRAÇÃO' : ''}`;
    root.VIEWS.save();
  }
  // atualização leve (sem refazer a consulta): relógios, previsões, mapa
  function renderLive() { if (!S.A) return; D.derive(); paint(true); if (root.AOVIVO) root.AOVIVO.desenhar(); }

  function updStatus() {
    const parts = [];
    if (S.loadedAt) parts.push('JMS ' + hm(new Date(S.loadedAt.getTime() + root.U.BR_OFFSET)));
    if (S.demo) parts.push('dados fictícios');
    else if (S.gpsInfo) parts.push(`rastreio ${S.gpsInfo.ok}/${S.gpsInfo.total}`);
    $('updTxt').textContent = parts.join(' · ') || '—';
  }

  // ---------- escopos ----------
  function renderScopes() {
    $('scopes').innerHTML = ['DIA', 'T1', 'T2', 'T3'].map((k) => {
      const s = A().scopes[k], c = carteira(k), vol = c ? c.previsto : s.vol;
      const volTxt = !c && carregando() ? 'carregando…' : fmtN(vol) + ' pacotes';
      return `<button class="sc ${UI.scope === k ? 'on' : ''}" data-s="${k}"><b>${k === 'DIA' ? 'Dia todo' : 'Turno ' + k}</b><small>${k === 'DIA' ? pl(c ? c.veiculos : s.n, c ? 'veículo' : 'viagem', c ? 'veículos' : 'viagens') + ' · ' + volTxt : s.janela + ' · ' + volTxt}</small></button>`;
    }).join('');
  }

  // ---------- KPIs ----------
  function grupos(l) {
    const g = { DESC: { n: 0, vol: 0 }, DESCG: { n: 0, vol: 0 }, PATIO: { n: 0, vol: 0 }, TRANS: { n: 0, vol: 0 }, CARREGADA: { n: 0, vol: 0 }, SEM: { n: 0, vol: 0 } };
    for (const t of l) { const k = t.grp === 'CARGA' ? (t.status === 'CARREGADA' ? 'CARREGADA' : 'SEM') : t.grp; g[k].n++; g[k].vol += t.vol; }
    return g;
  }
  function kpiData() {
    const S0 = A().scopes[UI.scope], l = ts(), g = grupos(l);
    const pend = l.filter((t) => !t.chegou).sort((a, b) => a.x.eta.when - b.x.eta.when);
    // Próxima chegada = quem está mais perto do destino pela posição do caminhão (Techis); sem sinal, vale a previsão.
    const comPos = pend.filter((t) => t.x.pos && t.x.kmLeft != null && isFinite(t.x.kmLeft)).sort((a, b) => a.x.kmLeft - b.x.kmLeft || a.x.eta.when - b.x.eta.when);
    const porPos = comPos.concat(pend.filter((t) => comPos.indexOf(t) < 0));
    const prox = comPos[0] || pend[0];
    const pendTodos = l.filter((t) => t.status !== 'DESCARREGADO');
    const fim = pend.length ? pend.reduce((m, t) => (t.x.eta.when > m.x.eta.when ? t : m), pend[0]) : null;
    const emRota = l.filter((t) => t.status === 'EM TRANSITO');
    const comSinal = emRota.filter((t) => t.x.pos).length;
    const kmTot = emRota.reduce((s, t) => s + (t.x.kmLeft || 0), 0);
    const patioMax = l.filter((t) => t.x.yardMin != null).reduce((m, t) => Math.max(m, t.x.yardMin), 0);
    return { S0, l, g, pend, porPos, prox, fim, pendTodos, emRota, comSinal, kmTot, patioMax };
  }
  function renderKpis() {
    const K = kpiData(), { S0, g, prox, fim, pendTodos } = K;
    const k = (key, cls, label, big, unit, s, s2, mini) => `<button class="kpi ${cls} ${UI.openKpi === key ? 'sel' : ''}" data-k="${key}"><div class="l">${label}</div><div class="big"><b>${big}</b><em>${unit || ''}</em></div><div class="s">${s || ''}</div>${s2 ? `<div class="s2">${s2}</div>` : ''}${mini != null ? `<div class="mini"><i style="width:${Math.min(100, mini)}%"></i></div>` : ''}</button>`;
    // batidos = pedidos soltos, sem saca (carga batida do JMS)
    const bat = (f) => K.l.filter(f).reduce((s, t) => s + (t.emSaca != null ? t.batida : 0), 0);
    const temQuebra = S0.emSaca + S0.batida > 0, batTxt = (f) => (temQuebra ? ` · <b>${fmtN(bat(f))}</b> batidos` : '');
    const pontCls = !S0.comDado ? '' : S0.pontProj >= 80 ? 'k-good' : S0.pontProj >= 50 ? 'k-mid' : 'k-bad';
    const C = carteira(UI.scope);   // conta única do dia: previsto = descarregado + pendente
    const pendVol = C ? C.falta : S0.vol - S0.descBipe, faltaDescg = Math.max(0, g.DESCG.vol - S0.dgFeito);
    // pendentes e em trânsito num cartão só, na largura de dois; cada metade abre o seu detalhe
    const cartaoPend = () => {
      if (lendo) {
        return `<div class="kpi k-pend k-duplo"><button class="met" data-k="pend"><div class="l">Pendentes</div><div class="big"><b>…</b></div><div class="s">aparece quando o carregamento terminar</div></button><button class="met tr" data-k="trans"><div class="l">Em trânsito</div><div class="big"><b>…</b></div><div class="s">aparece quando o carregamento terminar</div></button></div>`;
      }
      if (C) {
        const o = C.onde, aPend = C.linhas.filter((l) => l.faltaEscopo > 0).length, naBase = o.descarregando.falta + o.patio.falta + o.diferenca.falta;
        return `<div class="kpi k-pend k-duplo ${UI.openKpi === 'pend' || UI.openKpi === 'trans' ? 'sel' : ''}">
        <button class="met" data-k="pend"><div class="l">Pendentes</div><div class="big"><b>${fmtN(C.falta)}</b><em>pacotes</em></div><div class="s">${pl(aPend, 'veículo', 'veículos')} · <b>${pc(pct1(C.falta, C.previsto))}</b> do previsto</div><div class="s2"><span class="dg">Na base <b>${fmtN(naBase)}</b> <small>descarregando ${fmtN(o.descarregando.falta)} (${o.descarregando.veiculos}) · pátio ${fmtN(o.patio.falta)} (${o.patio.veiculos}) · com diferença ${fmtN(o.diferenca.falta)}</small></span></div></button>
        <button class="met tr" data-k="trans"><div class="l">Em trânsito</div><div class="big"><b>${fmtN(o.transito.falta)}</b><em>pacotes</em></div><div class="s">${pl(o.transito.veiculos, 'veículo', 'veículos')} com chegada no dia</div><div class="s2"><span class="kpl"><span>Origem <b>${fmtN(o.origem.falta)}</b> · ${pl(o.origem.veiculos, 'viagem', 'viagens')}</span>${C.semPrevisao.falta ? `<span>Sem previsão real <b>${fmtN(C.semPrevisao.falta)}</b></span>` : ''}</span></div></button>
        <div class="mini"><i style="width:${Math.min(100, pct1(C.falta, C.previsto))}%"></i></div></div>`;
      }
      const origN = g.CARREGADA.n + g.SEM.n, origVol = g.CARREGADA.vol + g.SEM.vol;
      return `<div class="kpi k-pend k-duplo ${UI.openKpi === 'pend' || UI.openKpi === 'trans' ? 'sel' : ''}">
        <button class="met" data-k="pend"><div class="l">Pendentes</div><div class="big"><b>${fmtN(pendVol)}</b><em>pacotes</em></div><div class="s">${pl(pendTodos.length, 'viagem', 'viagens')} · <b>${pc(pct1(pendVol, S0.vol))}</b> do volume</div><div class="s2"><span class="dg">Descarregando <b>${pl(g.DESCG.n, 'veículo', 'veículos')}</b> · falta <b>${fmtN(faltaDescg)}</b>${g.DESCG.n ? ` <small>bipado ${fmtN(S0.dgFeito)} de ${fmtN(g.DESCG.vol)} (${pc(pct1(S0.dgFeito, g.DESCG.vol))})</small>` : ''}</span></div></button>
        <button class="met tr" data-k="trans"><div class="l">Em trânsito</div><div class="big"><b>${fmtN(g.TRANS.vol)}</b><em>pacotes</em></div><div class="s">${pl(g.TRANS.n, 'viagem', 'viagens')} no JMS${batTxt((t) => t.grp === 'TRANS')}</div><div class="s2"><span class="kpl"><span>Pátio <b>${fmtN(g.PATIO.vol)}</b></span><span>Origem <b>${fmtN(origVol)}</b> · ${pl(origN, 'viagem', 'viagens')}</span><span>Diferença <b>${fmtN(S0.difVol)}</b></span></span></div></button>
        <div class="mini"><i style="width:${Math.min(100, pct1(pendVol, S0.vol))}%"></i></div></div>`;
    };
    const rec = recebidoDoDia(), lendo = !C && carregando();   // lendo: nenhum número parcial se passa por final
    $('kpis').innerHTML = [
      C ? cartaoPrevisto(k, C) : lendo ? k('vol', 'k-vol', 'Volume previsto', '…', '', 'aparece quando o carregamento terminar') : k('vol', 'k-vol', 'Volume previsto', fmtN(S0.vol), 'pacotes', pl(S0.n, 'viagem', 'viagens') + ` · <b>${fmtN(S0.sacas)}</b> sacas${temQuebra ? ` (${fmtN(S0.emSaca)} em saca) · <b>${fmtN(S0.batida)}</b> batidos` : ''}`, S0.n ? `média ${fmtN(Math.round(S0.vol / S0.n))} por viagem${UI.scope === 'DIA' ? '' : ' · ' + pc(S0.shareVol) + ' do dia'}${UI.scope === 'DIA' && semCargaFora().length ? ` · fora até ter carga no sistema: ${pl(semCargaFora().length, 'viagem', 'viagens')}` : ''}${UI.scope === 'DIA' && (S.stats.chegouAntes || []).length ? ` · fora do dia: ${pl(S.stats.chegouAntes.length, 'viagem que chegou', 'viagens que chegaram')} antes` : ''}${UI.scope === 'DIA' && atrasadasFora().length ? ` · ${pl(atrasadasFora().length, 'viagem prevista', 'viagens previstas')} para outro dia` : ''}${UI.scope === 'DIA' && (S.A.seguiram || []).length ? ` · ⚠ ${pl(S.A.seguiram.length, 'viagem seguiu', 'viagens seguiram')} sem descarregar aqui` : ''}` : '', null),
      C ? cartaoRecebido(k, rec, C) : lendo ? cartaoLendo(k, rec) : k('desc', 'k-desc', 'Descarregado · veículos do dia', fmtN(S0.descBipe), 'pacotes', `<b>${pc(S0.pctDescBipe)}</b> do volume · ${pl(g.DESC.n, 'viagem concluída', 'viagens concluídas')} <b>${fmtN(S0.desc)}</b>${g.DESCG.n ? ` + <b>${fmtN(S0.dgFeito)}</b> já bipados em ${g.DESCG.n} descarregando` : ''}`, rec ? `Todos os veículos: ${estadoRecebido(rec)}` : S0.difN ? `⚠ ${pl(S0.difN, 'viagem terminou', 'viagens terminaram')} com diferença (<b>${fmtN(S0.difVol)}</b> pedidos sem bipe)` : `${fmtN(S0.sacasDesc)} sacas descarregadas${temQuebra ? ` · ${fmtN(bat((t) => t.status === 'DESCARREGADO'))} batidos nas concluídas` : ''}`, S0.pctDescBipe),
      k('patio', 'k-patio k-vei', `Aguardando no pátio ${esc(base())}`, fmtN(C ? C.onde.patio.veiculos : g.PATIO.n), (C ? C.onde.patio.veiculos : g.PATIO.n) === 1 ? 'veículo' : 'veículos', `<b>${fmtN(C ? C.onde.patio.falta : g.PATIO.vol)}</b> pacotes sem descarga${batTxt((t) => t.grp === 'PATIO')}`, g.PATIO.n && K.patioMax ? `o mais antigo há <b>${span(K.patioMax)}</b>` : 'check-in feito, descarga não começou', C ? pct1(C.onde.patio.falta, C.previsto) : pct1(g.PATIO.vol, S0.vol)),
      cartaoPend(),
      k('pont', pontCls, 'Pontualidade', S0.comDado ? pc(S0.pontProj) : '—', '', S0.chegComDado ? `real ${pc(S0.pontReal)} (${pl(S0.chegComDado, 'chegada', 'chegadas')}) · tolerância ${A().tol} min` : 'sem chegadas ainda', `${pl(S0.atrasadas, 'atrasada', 'atrasadas')} · atraso médio <b>${S0.atrasoMedio ? dur(S0.atrasoMedio) : '0min'}</b>`, S0.comDado ? S0.pontProj : null),
      k('risco', S0.emRisco.n ? 'k-bad' : 'k-good', 'Em risco', fmtN(S0.emRisco.n), S0.emRisco.n === 1 ? 'viagem' : 'viagens', S0.emRisco.n ? `${fmtN(S0.emRisco.vol)} pacotes · <b>${pc(S0.emRisco.pct)}</b> do volume` : 'nenhuma viagem atrasada', '', S0.emRisco.pct),
      k('adi', 'k-blue', 'Adiantados', fmtN(S0.adiantados ? S0.adiantados.n : 0), S0.adiantados && S0.adiantados.n === 1 ? 'viagem' : 'viagens', S0.adiantados && S0.adiantados.n ? `${fmtN(S0.adiantados.vol)} pacotes de dias seguintes` : 'nenhuma de dias seguintes', S0.adiantados && S0.adiantados.n ? 'chegam neste dia pela previsão real' : ''),
      k('prox', prox && prox.x.eta.vencida ? 'k-bad' : 'k-blue', 'Próxima chegada', prox ? (prox.x.pos && prox.x.kmLeft != null ? fmtN(Math.round(prox.x.kmLeft)) : etaTxt(prox)) : '—', prox && prox.x.pos && prox.x.kmLeft != null ? 'km de ' + esc(base()) : '', prox ? `${esc(prox.name)} · ${fmtN(prox.vol)} pacotes` : 'nada a chegar', prox ? `${prox.x.pos && prox.x.kmLeft != null ? 'chega ' + etaTxt(prox) + ' · ' + countdown(prox) + ' · pela posição do caminhão' : 'sem sinal do caminhão · previsão ' + etaTxt(prox) + ' (' + esc(prox.x.eta.src) + ')'}<br>${whereLine(prox)}` : ''),
      k('fim', 'k-blue', 'Previsão de término', fim ? etaTxt(fim) : '—', '', fim ? `última chegada · ${pl(K.pend.length, 'viagem', 'viagens')} a chegar` : 'todas já chegaram', fim ? `${esc(fim.name)} · ${esc(fim.x.eta.src)}` : ''),
    ].join('');
    renderScopes();
    const det = $('kdet');
    det.hidden = !UI.openKpi;
    det.innerHTML = UI.openKpi ? kdetail(UI.openKpi, K) : '';
    renderCarga();
  }

  /* ---------- recebido do dia, bipe a bipe em TODOS os veículos (previsao/recebido-dia.js) ---------- */
  const recebidoDoDia = () => (root.RECEBIDO ? root.RECEBIDO.resumo(S.day) : null);
  const hms = (s) => root.RECEBIDO.hhmmss(s);
  const doEscopo = (v) => (UI.scope === 'DIA' ? v.n : v.turnos[UI.scope]);
  function estadoRecebido(rec) {
    if (rec.erro) return `⚠ ${esc(rec.erro)}${rec.r ? ' · número parado na última leitura' : ''}`;
    if (!rec.completo) return rec.candidatos ? `contando: <b>${fmtN(rec.feitos)}</b> de ${fmtN(rec.candidatos)} veículos lidos, o número ainda vai subir` : 'procurando os veículos no JMS…';
    if (rec.conferindo) return `conferindo a leitura guardada: <b>${fmtN(rec.reconferidos)}</b> de ${fmtN(rec.candidatos)} veículos`;
    if (rec.semCarga) return `lendo a carga de ${pl(rec.semCarga, 'veículo', 'veículos')}`;
    if (rec.falhas) return `⚠ ${pl(rec.falhas, 'veículo sem leitura', 'veículos sem leitura')}: o número pode estar abaixo, nova tentativa no próximo ciclo`;
    if (rec.cortado) return '⚠ a lista de viagens do JMS passou do limite: pode faltar veículo';
    return `conferido às ${new Date(rec.lidoEm).toLocaleTimeString('pt-BR')}`;
  }
  const carteira = (escopo) => root.RECEBTELA.carteira(escopo);
  const carregando = () => root.RECEBTELA.carregando();
  function cartaoLendo(k, rec) {
    const r = rec && rec.r, q = r ? (UI.scope === 'DIA' ? r.total : r.turnos[UI.scope]) : 0;
    const pct = rec && rec.candidatos ? pct1(rec.feitos, rec.candidatos) : 0;
    return k('desc', 'k-desc', 'Descarregado · bipe a bipe', q ? '≥ ' + fmtN(q) : '…', q ? 'pacotes' : '', rec && rec.erro ? 'leitura parada' : '<b>ainda contando</b>: não é o número final', rec ? estadoRecebido(rec) : 'aguardando a lista do dia', pct);
  }
  const renderCarga = () => root.RECEBTELA.desenharCarga({ ocupado: UI.busy, buscaEm: UI.buscaEm });
  const NOME_GRUPO = { hoje: 'planejadas', atrasada: 'atrasadas', adiantada: 'adiantadas', anterior: 'de antes' };
  function cartaoPrevisto(k, C) {
    const comp = Object.keys(NOME_GRUPO).filter((g) => C.grupos[g].total).map((g) => `${NOME_GRUPO[g]} <b>${fmtN(C.grupos[g].total)}</b>`).join(' · ');
    const fora = foraDoDiaLista().length;
    return k('vol', 'k-vol', UI.scope === 'DIA' ? 'Volume previsto' : 'Volume previsto · ' + UI.scope, fmtN(C.previsto), 'pacotes', `descarregado <b>${fmtN(C.recebido)}</b> + pendente <b>${fmtN(C.falta)}</b> · ${pl(C.veiculos, 'veículo', 'veículos')}`, comp + (fora ? ` · fora: ${pl(fora, 'viagem de outro dia', 'viagens de outro dia')}` : ''), null);
  }
  // quem a previsão tirou deste dia (atrasou para depois, ou já chegou / vem antes)
  const foraDoDiaLista = () => ((S.A && S.A.pool) || []).filter((t) => t.foraDoDia && !t.fut);
  const ONDE_TXT = { descarregando: 'Descarregando', patio: 'No pátio', diferenca: 'Com diferença', transito: 'Em trânsito', origem: 'Na origem' };
  const situacaoLinha = (l) => (l.faltaEscopo > 0 && ONDE_TXT[l.onde]) || (l.chegou ? 'Concluído' : 'A caminho');
  function tabelaCarteira(linhas, comPrevisao) {
    const quando = (l) => (l.previsao ? `${p2(l.previsao.getUTCDate())}/${p2(l.previsao.getUTCMonth() + 1)} ${p2(l.previsao.getUTCHours())}:${p2(l.previsao.getUTCMinutes())}<br><small>${esc(l.fonte)}</small>` : l.chegou ? '<small>na base</small>' : '—');
    const grupo = { hoje: 'Planejada', atrasada: 'Atrasada', adiantada: 'Adiantada', anterior: 'De antes' };
    const soma = (f) => linhas.reduce((n, l) => n + f(l), 0);
    return `<div class="twrap" style="max-height:none;min-height:0"><table id="kt" class="stt" style="margin:0"><tr><th>Veículo</th><th style="text-align:left">Entrou como</th><th style="text-align:left">Situação</th>${comPrevisao ? '<th>Previsão de chegada</th>' : ''}<th>Descarregado</th><th>Pendente</th><th>Total</th></tr>${linhas.map((l) => `<tr ${l.noPainel ? `data-id="${esc(l.id)}" class="r"` : ''}><td><b>${esc(l.nome || l.id)}</b><br><small>${esc([l.id, l.origem].filter(Boolean).join(' · '))}</small></td><td style="text-align:left">${grupo[l.grupo]}</td><td style="text-align:left">${situacaoLinha(l)}</td>${comPrevisao ? `<td class="n">${quando(l)}</td>` : ''}<td class="n">${fmtN(l.recebido)}</td><td class="n">${fmtN(l.faltaEscopo)}</td><td class="n"><b>${fmtN(l.total)}</b></td></tr>`).join('')}
      <tr class="tot"><td>Total · ${pl(linhas.length, 'veículo', 'veículos')}</td><td></td><td></td>${comPrevisao ? '<td></td>' : ''}<td class="n">${fmtN(soma((l) => l.recebido))}</td><td class="n">${fmtN(soma((l) => l.faltaEscopo))}</td><td class="n">${fmtN(soma((l) => l.total))}</td></tr></table></div>`;
  }
  function composicao(C) {
    const linha = (r, x) => `<tr><td>${r}</td><td class="n">${fmtN(x.veiculos)}</td><td class="n">${fmtN(x.recebido)}</td><td class="n">${fmtN(x.falta)}</td><td class="n"><b>${fmtN(x.total)}</b></td></tr>`;
    return `<div class="twrap" style="margin-bottom:10px;max-height:none;min-height:0"><table class="stt" style="margin:0"><tr><th>De onde vem o volume</th><th>Veículos</th><th>Descarregado</th><th>Pendente</th><th>Volume previsto</th></tr>${root.CARTEIRA.GRUPOS.map(([g, nome]) => linha(esc(nome), C.grupos[g])).join('')}
      <tr class="tot"><td>Total</td><td class="n">${fmtN(C.veiculos)}</td><td class="n">${fmtN(C.recebido)}</td><td class="n">${fmtN(C.falta)}</td><td class="n">${fmtN(C.previsto)}</td></tr></table></div>`;
  }
  function detalheCarteira(key, C) {
    const ordem = { descarregando: 0, patio: 1, transito: 2, origem: 3, diferenca: 4 };
    const peso = (l) => (l.faltaEscopo > 0 && ordem[l.onde] !== undefined ? ordem[l.onde] : 5);
    const ord = (a, b) => peso(a) - peso(b) || b.total - a.total;
    if (key === 'vol') {
      const fora = foraDoDiaLista(), semCg = semCargaFora(), seguiram = S.A.seguiram || [];
      const dm = (d) => (d ? d.slice(8, 10) + '/' + d.slice(5, 7) : '—');
      const f = `<b>Volume previsto = Descarregado + Pendente.</b> É tudo que se recebe no dia: o que já foi bipado, em qualquer veículo, e o que ainda falta dos que estão na base ou chegam no dia. Cada veículo pertence a <b>um dia só</b>: quem chegou, ao dia da chegada; quem está a caminho, ao dia da <b>previsão de chegada</b> (movimento rastreado, Techis, JMS ou rota; sem nenhuma, o plano com o atraso). Mudou a previsão, ele muda de dia sozinho.${C.semPrevisao.falta ? ` <b>${fmtN(C.semPrevisao.falta)}</b> pacotes em ${pl(C.semPrevisao.veiculos, 'veículo', 'veículos')} ainda não têm previsão real e valem pelo plano.` : ''}`;
      const listaFora = fora.length || semCg.length || seguiram.length ? `<div class="fm" style="margin-top:8px">${fora.length ? `<b>Não somam neste dia</b>: ${fora.map((t) => `${esc(t.name)} · ${t.chegou ? 'já chegou em ' + dm(t.diaPrevisto) : 'previsto para ' + dm(t.diaPrevisto) + (t.fontePrevista ? ' (' + esc(t.fontePrevista) + ')' : '')}${t.vol ? ', ' + fmtN(t.vol) + ' pacotes' : ''}`).join('; ')}. ` : ''}${semCg.length ? `<b>Sem carga no JMS ainda</b>: ${semCg.map((t) => esc(t.name)).join('; ')}. ` : ''}${seguiram.length ? `<b>Seguiram sem descarregar aqui</b>: ${seguiram.map((x) => esc(x.name)).join('; ')}.` : ''}</div>` : '';
      return `<h4>Volume previsto ${UI.scope === 'DIA' ? 'do dia' : 'do ' + UI.scope}</h4><div class="fm">${f}</div>${composicao(C)}${tabelaCarteira(C.linhas.slice().sort(ord), true)}${listaFora}`;
    }
    const filtro = { pend: (l) => l.faltaEscopo > 0, patio: (l) => l.faltaEscopo > 0 && l.onde === 'patio', descg: (l) => l.faltaEscopo > 0 && l.onde === 'descarregando', trans: (l) => l.faltaEscopo > 0 && l.onde === 'transito' }[key];
    if (!filtro) return '';
    const titulo = { pend: 'Pendente de descarga', patio: 'No pátio', descg: 'Descarregando', trans: 'Em trânsito' }[key];
    const texto = { pend: `O que falta do volume previsto: ${fmtN(C.previsto)} − ${fmtN(C.recebido)} descarregados = <b>${fmtN(C.falta)}</b>. Cai a cada bipe lido. "Com diferença" é viagem do dia que terminou sem bipar tudo. De veículo que chegou antes, só entra o que falta enquanto ele está no pátio ou bipando (1 hora sem bipar = concluído). Veículo atrasado, adiantado ou de antes com bipe de HOJE menor que 1% da carga toda dele não entra aqui: é sinal de pacote de outro veículo (bipe errado), não de descarga real — só o que foi bipado de verdade conta, sem pendência inventada.`, patio: 'Na base, com menos de 1% da carga bipada.', descg: 'Na base, bipando a descarga.', trans: 'A caminho, com chegada prevista para o dia.' }[key];
    const linhas = C.linhas.filter(filtro).sort(ord);
    return `<h4>${titulo}</h4><div class="fm">${texto}</div>${linhas.length ? tabelaCarteira(linhas, key === 'pend' || key === 'trans') : '<div class="ok">Nenhum veículo.</div>'}`;
  }
  function cartaoRecebido(k, rec, C) {
    const r = rec.r, titulo = S.day === root.U.todayWall() ? 'Descarregado hoje · bipe a bipe' : 'Descarregado no dia · bipe a bipe';
    // todo bipe de descarga do dia alvo (00:00 a 24:00, ao vivo), em QUALQUER veículo — inclui veículo que chegou antes
    // ou sem chegada registrada e ainda bipa aqui (carteira.js já soma esses no Volume previsto). "soltos" só aparece
    // se sobrar diferença: veículo com chegada prevista no futuro que já tem bipe hoje (anomalia a investigar).
    // menos o que carteira.js ignorou de vez (backlog com carga insignificante, < 50 pacotes: ruído, não é descarga real)
    const ign = (C.ignorados && C.ignorados.pacotes) || 0;
    const q = (UI.scope === 'DIA' ? r.total : r.turnos[UI.scope]) - ign;
    const veic = r.veiculos.filter((v) => doEscopo(v) > 0).length;
    const soltos = Math.max(0, q - C.recebido);
    const linha = UI.scope === 'DIA' ? `T1 <b>${fmtN(r.turnos.T1)}</b> · T2 <b>${fmtN(r.turnos.T2)}</b> · T3 <b>${fmtN(r.turnos.T3)}</b>` : `bipados no ${UI.scope}, em ${pl(veic, 'veículo', 'veículos')}`;
    const ignTxt = ign ? ` · <b>${fmtN(ign)}</b> ignorados (backlog insignificante)` : '';
    const origem = UI.scope === 'DIA' ? `<br>${pl(veic, 'veículo', 'veículos')} bipando${soltos ? ` · <b>${fmtN(soltos)}</b> sem explicação (ver detalhe)` : ''}${ignTxt}` : '';
    // conferência interna (carteira.js): Volume previsto tem de fechar com Descarregado + Pendente, e o Descarregado com o contador bipe a bipe
    const aviso = UI.scope === 'DIA' && C.confere === false ? ' · <b>⚠ ATENÇÃO: a conta não fechou, confira</b>' : '';
    return k('desc', 'k-desc', titulo, (rec.exato ? '' : '≥ ') + fmtN(q), 'pacotes', `<b>${pc(pct1(q, C.previsto))}</b> do previsto · ${linha}${origem}`, `último bipe <b>${hms(r.ultimo)}</b> · ${estadoRecebido(rec)}${aviso}`, pct1(q, C.previsto));
  }
  function detalheRecebido(rec, S0) {
    const r = rec.r, dia = UI.scope === 'DIA';
    if (!r) return `<h4>Descarregado bipe a bipe</h4><div class="fm">${estadoRecebido(rec)}</div>`;
    const chegada = (v) => (v.chegada ? esc(v.chegada.slice(8, 10) + '/' + v.chegada.slice(5, 7) + ' ' + v.chegada.slice(11, 16)) : 'sem registro');
    const Cx = root.RECEBTELA.carteira(UI.scope), idsDia = new Set(Cx ? Cx.linhas.map((l) => l.id) : []);
    const linhas = r.veiculos.filter((v) => doEscopo(v) > 0).sort((a, b) => doEscopo(b) - doEscopo(a));
    const fora = (v) => [v.antes ? fmtN(v.antes) + ' antes do dia' : '', v.depois ? fmtN(v.depois) + ' depois das 23:59' : '', v.rep ? fmtN(v.rep) + ' já contados em outro veículo' : '', idsDia.size && !idsDia.has(v.id) ? 'chegada prevista no futuro (fora do Volume previsto)' : ''].filter(Boolean).join(' · ');
    const horas = r.horas.map((n, h) => ({ n, h })).filter((x) => x.n && (dia || root.RECEBIDO.turnoDaHora(x.h) === UI.scope));
    const f = `Bipes de descarga na base feitos <b>no dia alvo</b>, ao vivo, em QUALQUER veículo (do dia alvo ou de outro dia, ainda bipando aqui). O pacote entra no dia e no turno do <b>bipe de recebimento</b> dele e conta uma vez no dia${r.repetidos ? ` (<b>${fmtN(r.repetidos)}</b> estavam em mais de um veículo)` : ''}. Bipe sem viagem não entra. Veículo que chegou antes ou sem chegada registrada também entra no Volume previsto, enquanto estiver bipando aqui; só fica de fora quem tem chegada prevista no futuro. ${estadoRecebido(rec)}.`;
    return `<h4>Descarregado bipe a bipe ${dia ? 'no dia' : 'no ' + UI.scope}</h4><div class="fm">${f}</div>
      <div class="twrap" style="max-height:none;min-height:0"><table class="stt" style="margin:0"><tr><th>Veículo</th><th>Chegada ao ${esc(base())}</th><th>Bipados ${dia ? 'no dia' : 'no turno'}</th><th>1º e último bipe no dia</th><th style="text-align:left">Do mesmo veículo, fora da conta</th></tr>${linhas.map((v) => `<tr><td><b>${esc(v.nome || v.id)}</b><br><small>${esc([v.id, v.placa, v.origem].filter(Boolean).join(' · '))}</small></td><td class="n">${chegada(v)}</td><td class="n"><b>${fmtN(doEscopo(v))}</b>${dia ? `<br><small>T1 ${fmtN(v.turnos.T1)} · T2 ${fmtN(v.turnos.T2)} · T3 ${fmtN(v.turnos.T3)}</small>` : ''}</td><td class="n">${hms(v.ini).slice(0, 5)} → ${hms(v.fim).slice(0, 5)}</td><td><small>${fora(v) || '—'}</small></td></tr>`).join('')}
      <tr class="tot"><td>Total · ${pl(linhas.length, 'veículo', 'veículos')}</td><td></td><td class="n">${fmtN(linhas.reduce((n, v) => n + doEscopo(v), 0))}</td><td></td><td></td></tr></table></div>
`;
  }

  // atrasadas de dia anterior que a movimentação coloca em outro dia (não somam neste)
  const atrasadasFora = () => ((S.A && S.A.pool) || []).filter((t) => t.foraDoDia && !t.fut);

  const semCargaFora = () => (S.A && S.A.semNumeros) || [];

  function kdetail(key, K) {
    const { S0, l } = K, tol = A().tol;
    const mapT = (t) => `<tr data-id="${esc(t.id)}" class="r"><td><b>${esc(t.name)}</b><br><small>${esc(t.id)} · ${esc(t.turno)} · ${esc(t.tipo)}</small></td><td class="n">${hhmm(t.arrival)}</td><td class="n">${etaTxt(t)}<br><small>${esc(t.x.eta ? t.x.eta.src : '')}</small></td><td class="n">${volH(t)}</td><td class="n">${t.sacas ? fmtN(t.sacas) : '—'}</td><td>${LBL(t.status)}${t.delay === null ? '' : `<br><small class="${t.noPrazo ? 'ok' : 'bad'}">${dur(t.delay)}</small>`}</td></tr>`;
    const tab = (rows, tot) => `<div class="twrap" style="max-height:320px"><table id="kt" class="stt" style="margin:0"><tr><th>Viagem</th><th>Plan.</th><th>Previsão</th><th>Pacotes</th><th>Sacas</th><th style="text-align:left">Situação</th></tr>${rows.map(mapT).join('')}${tot || ''}</table></div>`;
    const tot = (label, v, tsac) => `<tr class="tot"><td>${label}</td><td></td><td></td><td class="n">${fmtN(v)}</td><td class="n">${tsac != null ? fmtN(tsac) : ''}</td><td></td></tr>`;
    const by = (f) => l.filter(f).sort((a, b) => a.parrDate - b.parrDate);
    let t = '', f = '', rows = [];
    const Ck = ['vol', 'pend', 'patio', 'descg', 'trans'].includes(key) ? carteira(UI.scope) : null;
    if (Ck) return detalheCarteira(key, Ck);
    if (['vol', 'pend', 'trans', 'desc'].includes(key) && carregando()) { const r0 = recebidoDoDia(); return key === 'desc' && r0 && r0.r ? detalheRecebido(r0, S0) : `<h4>Carregando o recebimento</h4><div class="fm">${r0 ? estadoRecebido(r0) : 'Aguardando a lista do dia.'} Os números aparecem quando a leitura terminar.</div>`; }
    if (key === 'vol') { t = 'Volume previsto'; f = `Soma do <b>número de digitalizações</b> (bipe de carregamento) das viagens com chegada planejada em ${esc(base())} ${UI.scope === 'DIA' ? 'no dia' : 'no ' + UI.scope}. ${fmtN(S0.vol)} pacotes em ${S0.n} viagens. Veículo planejado e ainda sem carga no sistema <b>não entra</b> (nem como viagem) e passa a contar sozinho quando o JMS trouxer a carga. Rota secundária não tem pacotes no JMS: conta como viagem quando já tem movimento e vale 0. A planilha do dia usa esta mesma conta.${semCargaFora().length ? ` <b>Aguardando carga no sistema</b>: ${semCargaFora().map((t) => `${esc(t.name)} (plano ${esc(String(t.arrival).slice(8, 10))}/${esc(String(t.arrival).slice(5, 7))} ${esc(String(t.arrival).slice(11, 16))}${t.adep || t.aarr ? ', <b>já ' + (t.aarr ? 'chegou' : 'saiu') + ' sem carga no JMS</b>' : ''})`).join('; ')}.` : ''}${(S.stats.chegouAntes || []).length ? ` <b>Fora deste dia</b> (planejadas para ele, mas chegaram antes e contam no dia da chegada): ${S.stats.chegouAntes.map((c) => `${esc(c.name)} (chegou ${esc(String(c.chegada).slice(8, 10))}/${esc(String(c.chegada).slice(5, 7))} ${esc(String(c.chegada).slice(11, 16))}${c.qtd ? ', ' + fmtN(c.qtd) + ' pacotes' : ''})`).join('; ')}.` : ''}${atrasadasFora().length ? ` <b>Atrasadas que não somam neste dia</b> (continuam no dia planejado e entram no dia previsto): ${atrasadasFora().map((t) => `${esc(t.name)} (previsão ${esc(t.diaPrevisto.slice(8, 10))}/${esc(t.diaPrevisto.slice(5, 7))}${t.fontePrevista ? ', ' + esc(t.fontePrevista) : ', sem previsão real'})`).join('; ')}.` : ''}`; if ((S.A.seguiram || []).length) f += ` <b>Seguiram viagem sem descarregar em ${esc(base())}</b> (fora dos números): ${S.A.seguiram.map((x) => `${esc(x.name)} · ${esc(x.id)} (chegou à parada seguinte ${esc(String(x.seguinte).slice(11, 16))}, carga ${fmtN(x.qtd)})`).join('; ')}.`; rows = by(() => true); return `<h4>${t}</h4><div class="fm">${f}</div>${tab(rows, tot('Total', S0.vol))}`; }
    if (key === 'desc' && carteira(UI.scope)) return detalheRecebido(recebidoDoDia(), S0);
    if (key === 'desc') { t = 'Descarregado · veículos do dia'; f = `Pelos <b>bipes de descarga</b>. Viagens encerradas: ${fmtN(S0.descTrips)} − ${fmtN(S0.difVol)} com diferença = <b>${fmtN(S0.desc)}</b>. Mais o já bipado nas que estão descarregando: <b>${fmtN(S0.dgFeito)}</b>. Total <b>${fmtN(S0.descBipe)}</b> ÷ ${fmtN(S0.vol)} = <b>${pc(S0.pctDescBipe)}</b>. Encerrada = término registrado pela operação, 99% bipado, 1 hora sem bipar ou veículo que já chegou à parada seguinte. A marca <b>Concluída</b> do JMS não é usada: ela aparece já no check-in.`; rows = by((x) => x.status === 'DESCARREGADO' || x.status === 'DESCARREGANDO'); return `<h4>${t}</h4><div class="fm">${f}</div>${tab(rows)}`; }
    if (key === 'descg') { t = 'Descarregando'; f = `Veículo em ${esc(base())} <b>com digitalização de descarga</b> e descarga ainda não terminada. Já bipado: <b>${fmtN(S0.dgFeito)}</b> de ${fmtN(S0.byStatus.DESCARREGANDO.vol)} pacotes.`; rows = by((x) => x.status === 'DESCARREGANDO'); return `<h4>${t}</h4><div class="fm">${f}</div>${tab(rows, tot('Descarregando', sumV(rows)))}`; }
    if (key === 'patio') { t = 'No pátio'; f = '<b>Check-in</b> feito e <b>sem digitalização de descarga</b>.'; rows = by((x) => x.status === 'NO PATIO'); return `<h4>${t}</h4><div class="fm">${f}</div>${tab(rows, tot('No pátio', sumV(rows)))}`; }
    if (key === 'trans') { t = 'Em trânsito'; f = 'Viagens <b>em trânsito no JMS</b> e ainda sem check-in. A previsão usa Techis, depois JMS, depois rota no mapa, depois o plano.'; rows = by((x) => x.status === 'EM TRANSITO').sort((a, b) => a.x.eta.when - b.x.eta.when); return `<h4>${t}</h4><div class="fm">${f}</div>${tab(rows, tot('Em trânsito', sumV(rows)))}`; }
    if (key === 'carga') { t = 'Ainda na origem'; f = 'Carregamento iniciado (volume bipado ou lacre) sem saída registrada, e viagens ainda sem carga.'; rows = by((x) => x.grp === 'CARGA'); return `<h4>${t}</h4><div class="fm">${f}</div>${tab(rows, tot('Total', sumV(rows)))}`; }
    if (key === 'pend') { t = 'Pendente de descarga'; f = `Tudo que ainda não foi descarregado: ${fmtN(S0.vol)} − ${fmtN(S0.descBipe)} já bipados = <b>${fmtN(S0.vol - S0.descBipe)}</b>, somando <b>ainda na origem</b> (carregadas e sem carga), <b>em trânsito</b>, <b>no pátio</b>, <b>descarregando</b> e o que ficou <b>com diferença</b> em descargas encerradas.`; rows = by((x) => x.status !== 'DESCARREGADO' || (x.dx && x.dx.comDiferenca)); return `<h4>${t}</h4><div class="fm">${f}</div>${tab(rows, '')}`; }
    if (key === 'ritmo') { t = 'Ritmo de chegada'; f = `Dos <b>${fmtN(S0.previstoAteAgora)}</b> pacotes que o plano previa chegar até agora, <b>${fmtN(Math.min(S0.chegouVol, S0.previstoAteAgora))}</b> já chegaram.`; rows = by((x) => (x.bucketDate || x.parrDate) <= D.now()); return `<h4>${t}</h4><div class="fm">${f}</div>${tab(rows, tot('Previsto até agora', S0.previstoAteAgora))}`; }
    if (key === 'pont') { t = 'Pontualidade'; f = `No prazo = atraso ≤ <b>${tol} min</b> sobre a chegada planejada. Projetada: ${S0.comDado ? pc(S0.pontProj) : '—'} (inclui previsões). Real: ${S0.chegComDado ? pc(S0.pontReal) : '—'} (só quem já chegou).`; rows = by((x) => x.noPrazo !== null); return `<h4>${t}</h4><div class="fm">${f}</div>${tab(rows)}`; }
    if (key === 'adi') { t = 'Adiantados'; f = `Viagens <b>planejadas para os dias seguintes</b> que já saíram e, pela <b>previsão real</b> (Techis, sistema JMS ou rota no mapa), chegam neste dia: ${fmtN(S0.adiantados ? S0.adiantados.vol : 0)} pacotes em ${S0.adiantados ? S0.adiantados.n : 0} viagens. Entram nos totais do dia e saem se a previsão passar para depois dele.`; rows = by((x) => x.adiantado).sort((a, b) => a.x.eta.when - b.x.eta.when); return `<h4>${t}</h4><div class="fm">${f}</div>${tab(rows, tot('Adiantados', sumV(rows)))}`; }
    if (key === 'risco') { t = 'Em risco'; f = `Ainda não chegaram e já estão com atraso &gt; ${tol} min (ou o horário planejado passou): ${fmtN(S0.emRisco.vol)} pacotes.`; rows = by((x) => !x.chegou && x.noPrazo === false); return `<h4>${t}</h4><div class="fm">${f}</div>${rows.length ? tab(rows, tot('Total', S0.emRisco.vol)) : '<div class="ok">Nenhuma viagem em risco.</div>'}`; }
    if (key === 'prox') { t = 'Próximas chegadas'; f = 'Quem vai chegar primeiro: viagens ainda não chegadas ordenadas pela <b>distância do caminhão até o destino</b> (posição da Techis). As sem sinal vêm depois, pela previsão.'; rows = K.porPos.slice(0, 15); return `<h4>${t}</h4><div class="fm">${f}</div>${tab(rows)}`; }
    if (key === 'fim') { t = 'Previsão de término'; f = 'Horário da última chegada prevista entre as viagens pendentes.'; rows = K.pend.slice().reverse().slice(0, 15); return `<h4>${t}</h4><div class="fm">${f}</div>${tab(rows)}`; }
    if (key === 'atraso') { t = 'Atraso médio'; f = `Média ponderada pelo volume das viagens que <b>já chegaram</b> acima da tolerância de ${tol} min: <b>${dur(S0.atrasoMedio)}</b>.`; rows = by((x) => x.chegou && x.noPrazo === false); return `<h4>${t}</h4><div class="fm">${f}</div>${rows.length ? tab(rows) : '<div class="ok">Nenhuma chegada atrasada.</div>'}`; }
    return '';
  }

  // ---------- situação ----------
  // ---------- chegadas por hora ----------
  function whenOf(t) { return t.chegou ? parseTs(t.aarr) || t.parrDate : t.x.eta.when; }
  function renderHoras() {
    const S0 = A().scopes[UI.scope], l = ts(), hours = S0.hours, dia = UI.scope === 'DIA';
    const day = S.day, plan = UI.basis === 'plan';
    let fora = 0;
    const cols = hours.map((h) => ({ h, g: { DESC: 0, DESCG: 0, PATIO: 0, TRANS: 0, CARGA: 0 }, n: 0, tot: 0 }));
    for (const t of l) {
      let h;
      if (plan) h = t.parrDate.getUTCHours();
      else { const w = whenOf(t); if (root.U.dayStr(w) !== day && !(UI.scope === 'T3')) { fora++; continue; } h = w.getUTCHours(); }
      const c = cols.find((x) => x.h === h);
      if (!c) { fora++; continue; }
      c.g[t.grp] += t.vol; c.n++; c.tot += t.vol;
    }
    const idealH = Math.round(A().totalVol / 24);
    const max = Math.max(1, idealH * 1.1, ...cols.map((c) => c.tot));
    const nh = D.now().getUTCHours(), isToday = nowDay() === day;
    $('horaSub').textContent = `linha = ideal ${fmtN(idealH)} pacotes/h (volume do dia ÷ 24)`;
    $('horas').innerHTML = `<div class="plots">` + cols.map((c) => {
      const hh = (c.tot / max) * 100;
      const seg = ['DESC', 'DESCG', 'PATIO', 'TRANS', 'CARGA'].map((k) => (c.g[k] ? `<i style="height:${(c.g[k] / c.tot) * 100}%;background:${COLV[k]}"></i>` : '')).join('');
      const tip = `${p2(c.h)}h · ${pl(c.n, 'viagem', 'viagens')} · ${fmtN(c.tot)} pacotes\nDescarregado ${fmtN(c.g.DESC)} · Descarregando ${fmtN(c.g.DESCG)} · No pátio ${fmtN(c.g.PATIO)}\nEm trânsito ${fmtN(c.g.TRANS)} · Ainda na origem ${fmtN(c.g.CARGA)}`;
      return `<div class="col ${isToday && nh === c.h ? 'now' : ''} ${root.VEH.f.hour === c.h ? 'fsel' : ''}" data-f="hour" data-v="${c.h}" title="${esc(tip)}"><div class="stack" style="height:${hh}%">${seg}${c.tot ? `<span class="v">${dia ? compact(c.tot) : fmtN(c.tot)}</span>` : ''}</div></div>`;
    }).join('') + `<div class="hline" style="bottom:${(idealH / max) * 100}%"><span>ideal ${compact(idealH)}</span></div></div>` +
      `<div class="hlab">${cols.map((c) => `<span class="${isToday && nh === c.h ? 'now' : ''}"><b>${dia ? p2(c.h) : p2(c.h) + 'h'}</b>${c.n ? c.n + (dia ? '' : c.n > 1 ? ' viagens' : ' viagem') : ''}</span>`).join('')}</div>` +
      `<div class="legend">${['DESC', 'DESCG', 'PATIO', 'TRANS', 'CARGA'].map((k) => `<span><i style="background:${COLV[k]}"></i>${NOMES[k].toLowerCase()}</span>`).join('')}<span><i class="dash"></i>ideal/h</span></div>` +
      `<div class="note">${plan ? 'Hora da chegada <b>planejada</b>.' : 'Hora da chegada <b>real</b> (quem já chegou) ou <b>prevista</b> (quem está a caminho).'}${fora ? ` ${pl(fora, 'viagem fica', 'viagens ficam')} fora desta janela.` : ''}</div>`;
  }

  // ---------- acumulado ----------
  function periodo() {
    const [y, m, d] = S.day.split('-').map(Number), d0 = Date.UTC(y, m - 1, d);
    if (UI.scope === 'DIA') return { a: d0, b: d0 + 1440 * MIN };
    const j = JC.JANELAS[UI.scope];
    return { a: d0 + j.ini * MIN, b: d0 + j.fim * MIN };
  }
  function renderAcum() {
    const l = ts(), { a, b } = periodo(), nowT = D.now().getTime();
    const total = sumV(l);
    const W = 560, H = 250, mL = 52, mR = 14, mT = 14, mB = 28, iw = W - mL - mR, ih = H - mT - mB;
    if (!total) { $('acum').innerHTML = '<div class="empty">Sem volume no período.</div>'; return; }
    const X = (t) => mL + ((Math.min(b, Math.max(a, t)) - a) / (b - a)) * iw;
    const Y = (v) => mT + ih - (v / total) * ih;
    const plan = l.map((t) => ({ t: t.parrDate.getTime(), v: t.vol })).sort((p, q) => p.t - q.t);
    const real = l.filter((t) => t.chegou).map((t) => ({ t: whenOf(t).getTime(), v: t.vol })).sort((p, q) => p.t - q.t);
    const prev = l.filter((t) => !t.chegou).map((t) => ({ t: Math.max(whenOf(t).getTime(), nowT), v: t.vol })).sort((p, q) => p.t - q.t);
    const cum = (ev, at) => ev.reduce((s, e) => (e.t <= at ? s + e.v : s), 0);
    const step = (ev, from, startV, t0, t1) => {
      let v = startV, pts = [[X(t0), Y(v)]];
      for (const e of ev) { if (e.t < t0 || e.t > t1) continue; pts.push([X(e.t), Y(v)]); v += e.v; pts.push([X(e.t), Y(v)]); }
      pts.push([X(t1), Y(v)]);
      return pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
    };
    const tn = Math.min(Math.max(nowT, a), b);
    const realNow = cum(real, nowT);
    const planPath = step(plan, 0, 0, a, b);
    const realPath = step(real, 0, 0, a, tn);
    const prevPath = step(prev, 0, realNow, tn, b);
    const yt = [0, 0.25, 0.5, 0.75, 1];
    const hrs = []; for (let t = a; t <= b; t += (b - a) / (UI.scope === 'DIA' ? 8 : 4)) hrs.push(t);
    const svg = `<svg viewBox="0 0 ${W} ${H}" id="acSvg" role="img" aria-label="Acumulado de pacotes">` +
      yt.map((f) => `<line class="gridl" x1="${mL}" x2="${W - mR}" y1="${Y(total * f)}" y2="${Y(total * f)}"/><text class="axl" x="${mL - 6}" y="${Y(total * f) + 3}" text-anchor="end">${compact(total * f)}</text>`).join('') +
      hrs.map((t) => { const d = new Date(t); return `<text class="axl" x="${X(t)}" y="${H - 8}" text-anchor="middle">${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}</text>`; }).join('') +
      `<path d="${planPath}" fill="none" stroke="var(--muted)" stroke-width="2.2" stroke-dasharray="5 4"/>` +
      `<path d="${prevPath}" fill="none" stroke="var(--c-trans)" stroke-width="3" stroke-dasharray="2 5" stroke-linecap="round"/>` +
      `<path d="${realPath}" fill="none" stroke="var(--c-desc)" stroke-width="3.4"/>` +
      (nowT >= a && nowT <= b ? `<line x1="${X(nowT)}" x2="${X(nowT)}" y1="${mT}" y2="${mT + ih}" stroke="var(--accent)" stroke-width="2"/><text x="${X(nowT)}" y="${mT - 3}" text-anchor="middle" font-size="10" font-weight="800" fill="var(--accent)">agora</text>` : '') +
      `<line id="acX" x1="0" x2="0" y1="${mT}" y2="${mT + ih}" stroke="var(--ink)" stroke-width="1" opacity="0"/>` +
      `<rect id="acHit" x="${mL}" y="${mT}" width="${iw}" height="${ih}" fill="transparent"/></svg>`;
    const rdHtml = (lbl, tm, p, r, pr) => `<div><small>${lbl} ${tm}</small><b>${fmtN(p)}</b><br><span class="mut">plano</span></div><div><small>${pr ? 'Real/previsto' : 'Real'}</small><b>${fmtN(r)}</b><br><span class="mut">pacotes</span></div><div><small>Diferença</small><b class="${r - p < 0 ? 'bad' : 'ok'}">${r - p > 0 ? '+' : ''}${fmtN(r - p)}</b><br><span class="mut">${r - p < 0 ? 'abaixo do plano' : 'acima do plano'}</span></div>`;
    const planNow = cum(plan, nowT);
    $('acum').innerHTML = svg +
      `<div class="rd" id="acRd">${rdHtml('Plano até', hm(new Date(nowT)), planNow, realNow, false)}</div>` +
      `<div class="legend"><span><i style="background:var(--c-desc)"></i>real (chegou)</span><span><i style="background:var(--c-trans)"></i>previsto</span><span><i class="dash"></i>plano</span></div>` +
      `<div class="note">Carga dos veículos com chegada no período: <b>${fmtN(total)}</b> pacotes.${(() => { const c = carteira(UI.scope); return c ? ` Este gráfico é de <b>chegada</b>; o Volume previsto (<b>${fmtN(c.previsto)}</b>) é o que se descarrega no período e inclui quem chegou antes.` : ''; })()} Clique numa barra de hora para filtrar a lista e o mapa.</div>`;
    const hit = $('acHit'), xl = $('acX');
    if (hit) {
      hit.onmousemove = (e) => {
        const r = $('acSvg').getBoundingClientRect(), px = ((e.clientX - r.left) / r.width) * W;
        const t = a + ((px - mL) / iw) * (b - a);
        xl.setAttribute('x1', px); xl.setAttribute('x2', px); xl.setAttribute('opacity', '.5');
        const rv = cum(real, Math.min(t, nowT)) + (t > nowT ? cum(prev, t) : 0);
        $('acRd').innerHTML = rdHtml('Plano às', hm(new Date(t)), cum(plan, t), rv, t > nowT);
      };
      hit.onmouseleave = () => { xl.setAttribute('opacity', '0'); $('acRd').innerHTML = rdHtml('Plano até', hm(new Date(nowT)), planNow, realNow, false); };
    }
  }

  // ---------- próximas chegadas ----------
  function renderProximas() {
    if (!$('proximas')) return;
    const l = ts().filter((t) => !t.chegou).sort((a, b) => a.x.eta.when - b.x.eta.when).slice(0, 14);
    $('proximas').innerHTML = l.length ? `<div class="nx">${l.map((t) => `<button class="nxi ${UI.sel === t.id ? 'sel' : ''}" data-id="${esc(t.id)}"><div class="tm"><b>${etaTxt(t)}</b><small class="${t.x.eta.vencida ? 'bad' : ''}">${countdown(t)}</small></div><div class="nm"><b>${esc(t.name)}</b><small>${esc(t.id)} · ${esc(t.tipo)} · ${esc(t.x.eta.src)}</small>${whereLine(t)}</div><div class="vv"><b>${volH(t)}</b><small>pacotes${t.sacas ? ' · ' + fmtN(t.sacas) + ' sacas' : ''}</small></div></button>`).join('')}</div>` : '<div class="empty">Nenhuma viagem a caminho neste período.</div>';
  }

  // ---------- alertas ----------
  function alertas() {
    const out = [], tol = A().tol;
    for (const t of ts()) {
      if (!t.chegou && t.noPrazo === false) out.push({ sev: 1, t, ic: '⏰', ti: `${t.name} · ${dur(t.delay)}`, d: `${volH(t)} pacotes${t.sacas ? ' · ' + fmtN(t.sacas) + ' sacas' : ''} · ${LBL(t.status)} · ${t.fonte || ''}` });
      if (t.status === 'EM TRANSITO' && t.x.stale) out.push({ sev: 2, t, ic: '📡', ti: `${t.name} · sem sinal há ${span(t.x.pos.age)}`, d: 'Último sinal da Techis está desatualizado' });
      if (t.status === 'EM TRANSITO' && !t.x.pos && S.cfg.tUser && !S.demo && t.gps !== null && t.gps && (t.gps.erro || !t.gps.ok)) out.push({ sev: 3, t, ic: '📡', ti: `${t.name} · ${t.sec ? 'secundária sem rastreio' : 'sem posição'}`, d: esc(t.gps.erro || 'viagem sem posição na Techis') });
      if (t.x.yardMin != null && t.x.yardMin > 180) out.push({ sev: 2, t, ic: '🏁', ti: `${t.name} · no pátio há ${span(t.x.yardMin)}`, d: 'Deslacre ainda não registrado' });
      for (const c of t.checks) if (c.sev === 'err') out.push({ sev: 1, t, ic: '⛔', ti: `${t.name}`, d: c.m });
    }
    const seen = new Set();
    return out.filter((a) => { const k = a.t.id + a.ic + a.d; return seen.has(k) ? false : seen.add(k); }).sort((a, b) => a.sev - b.sev || (b.t.delay || 0) - (a.t.delay || 0));
  }
  function renderAlertas() {
    if (!$('alertas')) return;
    const l = alertas();
    $('alertas').innerHTML = l.length ? `<div class="al">${l.slice(0, 30).map((a) => `<button class="ali" data-id="${esc(a.t.id)}"><span class="ic">${a.ic}</span><div><b>${esc(a.ti)}</b><small>${esc(a.d)}</small></div></button>`).join('')}</div>${l.length > 30 ? `<div class="note">+ ${l.length - 30} alertas</div>` : ''}` : '<div class="empty ok">✔ Nenhum alerta neste período.</div>';
  }

  function renderTable() { root.VEH.renderList(); }

  // ---------- mapa ----------
  function renderMap(keepView) {
    const noMap = $('noMap');
    if (!MAP.ready) { noMap.hidden = false; noMap.textContent = 'Biblioteca do mapa indisponível.'; return; }
    const dst = D.dest(), l = ts(), fl = root.VEH.filtered();
    const patio = l.filter((t) => t.grp === 'PATIO').length, descg = l.filter((t) => t.grp === 'DESCG').length, desc = l.filter((t) => t.grp === 'DESC').length;
    MAP.setDest(dst, base(), `${patio} no pátio · ${descg} descarregando · ${desc} desc.`);
    const withPos = fl.filter((t) => t.x.pos);
    const n = MAP.renderFleet(withPos, UI.sel, dst, UI.mode === 'route' && !!UI.sel);
    MAP.renderTrails(withPos, dst, UI.trails);
    const rota = l.filter((t) => t.status === 'EM TRANSITO').length;
    $('mapSub').textContent = S.cfg.tUser || S.demo ? `${n} veículos no mapa${n < l.filter((t) => t.x.pos).length ? ' (filtrados)' : ''} · ${rota} em trânsito · ${l.filter((t) => t.grp === 'CARGA' && t.x.pos).length} na origem · Techis: ${l.filter((t) => t.x.pos).length} de ${l.length} da relação com posição${l.filter((t) => !t.x.pos).length ? ' (sem posição: ' + l.filter((t) => !t.x.pos).slice(0, 6).map((t) => t.name).join(', ') + (l.filter((t) => !t.x.pos).length > 6 ? '…' : '') + ')' : ''}` : 'Configure usuário e senha da Techis em Ajustes para ver os veículos';
    noMap.hidden = !!dst; if (!dst) noMap.textContent = 'Informe o destino (lat, lng) em Ajustes.';
    const t = UI.sel ? tripBy(UI.sel) : null;
    if (t && UI.mode === 'route') MAP.focus(focusCtx(t, true)); else MAP.clearFocus();
    if (!keepView && !(t && UI.mode === 'route')) MAP.fitFleet(dst);
    // seletor de rota
    const opts = l.slice().sort((a, b) => (a.chegou - b.chegou) || a.x.eta.when - b.x.eta.when);
    $('routeSel').innerHTML = `<option value="">— escolher rota (${opts.length}) —</option>` + opts.map((x) => `<option value="${esc(x.id)}" ${UI.sel === x.id ? 'selected' : ''}>${hhmm(x.arrival)} · ${esc(x.name)} · ${esc(x.id)} · ${x.vol ? fmtN(x.vol) : '*'}</option>`).join('');
    $('mapMode').querySelectorAll('button').forEach((b) => { b.classList.toggle('on', b.dataset.m === UI.mode); if (b.dataset.m === 'route') b.disabled = !UI.sel; });
    renderLegend(); renderHud(t);
  }
  function renderLegend() {
    $('mapLegend').innerHTML = UI.mode === 'route' && UI.sel
      ? '<span><i class="ln" style="border-color:var(--c-trans)"></i>percorrido</span><span><i class="dsh" style="border-color:var(--c-patio)"></i>falta até o destino</span><span><i style="background:#15a05a"></i>parada feita</span><span><i style="background:#e8930c"></i>próxima parada</span><span><i style="background:#7a8594"></i>parada futura</span>'
      : ['TRANS', 'CARGA'].map((k) => `<span><i style="background:${k === 'TRANS' ? '#e8930c' : '#7c4dff'}"></i>${NOMES[k].toLowerCase()}</span>`).join('') + '<span><i style="background:#fff;border:3px solid #dc2626;width:12px;height:12px"></i>atrasada</span><span>rótulo = pacotes</span>';
  }
  function renderHud(t) {
    const h = $('hud');
    if (!t || UI.mode !== 'route') { h.hidden = true; return; }
    const x = t.x, p = x.pos;
    h.hidden = false;
    h.innerHTML = `<div class="h1"><div><b>${esc(t.name)}</b><small>${esc(t.id)} · ${esc(t.tipo)}${t.gps && t.gps.placa ? ' · ' + esc(t.gps.placa) : ''}</small></div><button class="x" id="hudX" aria-label="Fechar">✕</button></div>
      <div class="hg"><div><small>Pacotes</small><b>${volH(t)}</b></div><div><small>Chega</small><b>${t.chegou ? hm(parseTs(t.aarr)) : etaTxt(t)}</b></div><div><small>Falta</small><b>${x.kmLeft != null && !t.chegou ? fmtN(Math.round(x.kmLeft)) : '—'} <i>km</i></b></div></div>
      <div class="hloc">${whereLine(t)}</div>
      ${p ? '' : '<div class="note">Sem posição da Techis para esta viagem; mostrando o que se sabe da rota.</div>'}`;
    $('hudX').onclick = () => selectTrip(null);
  }
  function focusCtx(t, noFit) {
    const r = S.routes[t.id];
    return { t, dst: D.dest(), trail: D.trailOf(t), route: r && !r.fail && r.geom ? r.geom : null, noFit };
  }
  function focusSel(noFit) {
    const t = UI.sel ? tripBy(UI.sel) : null;
    if (!t || UI.mode !== 'route' || !MAP.ready) return;
    MAP.focus(focusCtx(t, noFit));
  }
  async function loadRouteDetails(t) {
    const geo = D.geocodeStops(t);
    const rt = D.routeFor(t, true);
    Promise.all([geo, rt]).then(() => { if (UI.sel !== t.id) return; D.derive(); const t2 = tripBy(t.id); if (!t2) return; renderSide(); renderStrip(); renderHud(t2); renderTable(); MAP.focus(focusCtx(t2, true)); });
  }

  // ---------- painel lateral ----------
  function stopDelta(s) { const real = parseTs(s.aarr || s.earr), pl2 = parseTs(s.parr); return real && pl2 ? Math.round((real - pl2) / MIN) : null; }
  function renderSide() {
    const el = $('side'), t = UI.sel ? tripBy(UI.sel) : null;
    const mg = document.querySelector('.mapgrid'); if (mg) mg.classList.toggle('solo', !t); el.hidden = !t; if (MAP.map) setTimeout(() => MAP.map.invalidateSize(), 80);
    if (!t) { el.innerHTML = ''; return; }
    const x = t.x, p = x.pos, g = t.gps, late = t.noPrazo === false;
    const mt = (l, v, u, sub, cls, w2) => `<div class="${w2 ? 'w2' : ''}"><small>${l}</small><b class="${cls || ''}">${v}${u ? ` <i>${u}</i>` : ''}</b>${sub ? `<span>${sub}</span>` : ''}</div>`;
    const baseCode = String(S.cfg.baseCode);
    const lastIdx = t.last ? t.stops.indexOf(t.last) : -1;
    const stops = t.stops.length ? `<ul class="tl">${t.stops.map((s, i) => {
      const isBase = String(s.code) === baseCode, d = stopDelta(s), done = s.aarr || s.adep;
      const cur = t.status === 'EM TRANSITO' && i === lastIdx + 1;
      return `<li class="${isBase ? 'base' : done ? 'done' : cur ? 'cur' : ''}"><div class="n"><span>${esc(s.name)}${isBase ? ' · destino' : i === 0 ? ' · origem' : ''}</span><span class="d ${d > 0 ? 'pos' : d < 0 ? 'neg' : ''}">${d === null ? '' : dur(d)}</span></div><div class="t">plan. ${ddhh(s.parr)}${s.aarr ? ' · real ' + ddhh(s.aarr) : s.earr ? ' · prev. ~' + ddhh(s.earr) : ''}${s.adep ? ' · saiu ' + hhmm(s.adep) : ''}</div></li>`;
    }).join('')}</ul>` : '<div class="note">Rota detalhada indisponível.</div>';
    const cks = t.checks.length ? `<ul class="ck">${t.checks.map((c) => `<li class="${c.sev}">${c.sev === 'err' ? '⛔' : c.sev === 'warn' ? '⚠️' : 'ℹ️'} ${esc(c.m)}</li>`).join('')}</ul>` : '';
    const nStops = t.stops.length, nExact = t.stops.filter((s) => isFinite(s.lat) && !s.approx).length, nAp = t.stops.filter((s) => s.approx).length;
    const tsrc = D.trailSource(t), trailN = D.trailOf(t).length;
    const r = S.routes[t.id];
    const fontes = `<b>Fontes do mapa:</b> posição ${p ? 'Techis' + (p.age != null ? ` (há ${span(p.age)})` : '') : '<span class="bad">indisponível</span>'} · trilha ${tsrc ? `${tsrc}, ${fmtN(trailN)} pontos` : 'ainda sem pontos (cresce a cada atualização)'} · paradas localizadas ${nExact + nAp}/${nStops}${nAp ? ` (${nAp} aproximadas)` : ''} · rota ${r && !r.fail && r.geom ? 'por estrada (OSRM)' : r && r.pending ? 'calculando…' : 'linha reta'}`;
    const alt = x.etaAlt && x.etaAlt.length ? `<div class="fontes">Outras previsões: ${x.etaAlt.map((c) => `${esc(c.src)} <b>${etaTxtD(c.when)}</b>`).join(' · ')}</div>` : '';
    el.innerHTML = `<div class="sh"><div><h3>${esc(t.name)}</h3><small>${esc(t.id)} · origem ${esc(t.origin)} · turno ${esc(t.turno)}</small></div><span class="badge bg-${GK(t)}">${LBL(t.status)}</span></div>
      <div class="mg">
        ${mt('Pacotes', volH(t), '', `${esc(t.tipo)}${g && g.placa ? ' · ' + esc(g.placa) : ''}`)}
        ${mt(t.chegou ? 'Chegou às' : 'Chega às', t.chegou ? hm(parseTs(t.aarr)) : etaTxt(t), '', t.chegou ? `plano ${hhmm(t.arrival)} · ${dur(x.etaVsPlan)}` : `${countdown(t)} · ${esc(x.eta.src)}`, !t.chegou && x.eta.vencida ? 'bad' : '')}
        ${mt('Km restantes', x.kmLeft != null && !t.chegou ? fmtN(Math.round(x.kmLeft)) : t.chegou ? '0' : '—', 'km', x.kmLeft != null && !t.chegou ? esc(x.kmSrc) : '')}
        ${mt('Velocidade', p && p.vel != null ? Math.round(p.vel) : '—', 'km/h', p ? (p.ign === 0 || p.ign === false ? 'ignição desligada · ' : '') + (p.age != null ? `sinal há ${span(p.age)}` : '') : '')}
        ${mt('Atraso vs plano', t.delay === null ? '—' : dur(t.delay), '', esc(t.fonte || 'sem dado'), t.delay === null ? 'mut' : late ? 'bad' : 'ok')}
        ${t.status === 'DESCARREGANDO' || t.status === 'DESCARREGADO' ? mt(t.status === 'DESCARREGANDO' ? 'Descarregando há' : 'Descarga durou', t.dx.durMin != null ? span(t.dx.durMin) : '—', '', t.dx.pctFeito != null ? `${t.dx.pctFeito.toFixed(1).replace('.', ',')}% descarregado` : 'sem dado de bipe', t.dx.comDiferenca ? 'bad' : '') : mt(t.status === 'NO PATIO' ? 'No pátio há' : t.status === 'EM TRANSITO' ? 'Em trânsito há' : 'Saída planejada', t.x.yardMin != null ? span(t.x.yardMin) : t.x.transitMin != null ? span(t.x.transitMin) : hhmm(t.pdep), '', `saída plan. ${hhmm(t.pdep)} · real ${hhmm(t.adep)}`)}
        <div class="w2"><small>Onde está agora</small><b style="font-size:16px">📍 ${esc(x.where || (p ? 'posição ' + p.lat.toFixed(3) + ', ' + p.lng.toFixed(3) : whereText(t)))}</b><span>${esc(x.street && x.street !== x.where ? x.street + ' · ' : '')}${g && g.motorista ? 'motorista ' + esc(g.motorista) : ''}${p ? ` · <a href="https://www.google.com/maps?q=${p.lat},${p.lng}" target="_blank" rel="noopener">abrir no Google Maps</a>` : ''}</span></div>
      </div>
      <button class="txtb sm on" data-open="${esc(t.id)}" style="align-self:flex-start">🔎 Ver tudo deste veículo</button>
      <div class="sresumo ${late ? 'late' : ''}">${esc(t.resumo)}</div>
      ${root.VEH.descHtml ? root.VEH.descHtml(t) : ''}
      ${alt}
      <div class="sh2">Linha do tempo da rota</div>${stops}
      ${cks ? `<div class="sh2">Checagem dos dados</div>${cks}` : ''}
      <div class="fontes">${fontes}</div>`;
  }
  const etaTxtD = (d) => (root.U.dayStr(d) === S.day ? '' : dm(d) + ' ') + hm(d);

  function sideFleet() {
    const l = ts(), emRota = l.filter((t) => t.status === 'EM TRANSITO'), cs = emRota.filter((t) => t.x.pos);
    const mov = cs.filter((t) => t.x.pos.vel > 5).length, par = cs.length - mov, vels = cs.filter((t) => t.x.pos.vel != null).map((t) => t.x.pos.vel);
    const vm = vels.length ? Math.round(vels.reduce((s, v) => s + v, 0) / vels.length) : null;
    const km = emRota.reduce((s, t) => s + (t.x.kmLeft || 0), 0), kmCom = cs.reduce((s, t) => s + (t.x.kmLeft || 0), 0);
    const stale = cs.filter((t) => t.x.stale).length;
    const prox = l.filter((t) => !t.chegou).sort((a, b) => a.x.eta.when - b.x.eta.when).slice(0, 6);
    return `<div class="sh"><div><h3>Visão da frota</h3><small>${UI.gpsMsg ? esc(UI.gpsMsg) : 'Clique num veículo, numa viagem da tabela ou escolha uma rota para acompanhar até o destino.'}</small></div></div>
      <div class="mg">
        <div><small>Em trânsito</small><b>${fmtN(emRota.length)} <i>veíc.</i></b><span>${fmtN(sumV(emRota))} pacotes · ${fmtN(emRota.reduce((a, t) => a + (t.sacas || 0), 0))} sacas</span></div>
        <div><small>Com sinal</small><b>${fmtN(cs.length)} <i>de ${fmtN(emRota.length)}</i></b><span>${stale ? stale + ' com sinal antigo' : 'sinais recentes'}</span></div>
        <div><small>Em movimento</small><b>${fmtN(mov)}</b><span>${fmtN(par)} parados</span></div>
        <div><small>Velocidade média</small><b>${vm == null ? '—' : vm} <i>km/h</i></b><span>dos veículos com sinal</span></div>
        <div class="w2"><small>Distância restante da frota</small><b>${fmtN(Math.round(km))} <i>km</i></b><span>${cs.length < emRota.length ? `${fmtN(Math.round(kmCom))} km só dos ${cs.length} com sinal` : 'todos os veículos com sinal'}</span></div>
      </div>
      <div class="sh2">Próximas a chegar</div>
      <div class="nx">${prox.map((t) => `<button class="nxi" data-id="${esc(t.id)}"><div class="tm"><b>${etaTxt(t)}</b><small class="${t.x.eta.vencida ? 'bad' : ''}">${countdown(t)}</small></div><div class="nm"><b>${esc(t.name)}</b><small>${esc(t.id)} · ${LBL(t.status)}</small>${whereLine(t)}</div><div class="vv"><b>${volH(t)}</b><small>pacotes${t.sacas ? ' · ' + fmtN(t.sacas) + ' sacas' : ''}</small></div></button>`).join('') || '<div class="empty">Nada a chegar.</div>'}</div>`;
  }

  // faixa abaixo do mapa
  function renderStrip() {
    const el = $('strip'), t = UI.sel ? tripBy(UI.sel) : null;
    if (!t) {
      const l = ts().filter((x) => x.status === 'EM TRANSITO');
      el.innerHTML = `<div class="meta"><span>Escopo: <b>${UI.scope === 'DIA' ? 'dia todo' : UI.scope}</b></span><span>Em trânsito: <b>${fmtN(l.length)}</b> veículos · <b>${fmtN(sumV(l))}</b> pacotes · <b>${fmtN(l.reduce((a, t) => a + (t.sacas || 0), 0))}</b> sacas</span><span>Destino: <b>${esc(base())}</b></span></div>`;
      return;
    }
    const x = t.x, pct = x.progPct, late = t.noPrazo === false;
    el.innerHTML = `<div class="sr"><div class="e"><b>${esc(t.origin)}</b>saída ${hhmm(t.adep || t.pdep)}</div>
      <div class="tr"><i class="${t.chegou ? 'ok' : late ? 'late' : ''}" style="width:${pct}%"></i><em style="left:${Math.max(2, Math.min(98, pct))}%">${t.chegou ? '🏁' : t.status === 'EM TRANSITO' ? '🚚' : '📦'}</em></div>
      <div class="e" style="text-align:right"><b>${esc(base())}</b>${t.chegou ? 'chegou ' + hm(parseTs(t.aarr)) : 'prev. ' + etaTxt(t)}</div></div>
      <div class="meta"><span>Trajeto: <b>${pct}%</b> <small>(por ${x.progSrc})</small></span><span>Faltam: <b>${x.kmLeft != null && !t.chegou ? fmtN(Math.round(x.kmLeft)) + ' km' : t.chegou ? '0 km' : '—'}</b></span><span>Chegada: <b>${t.chegou ? 'concluída' : countdown(t)}</b></span><span>Pacotes: <b>${volH(t)}</b></span><span>Atraso: <b class="${late ? 'bad' : 'ok'}">${t.delay === null ? 's/ dado' : dur(t.delay)}</b></span></div>`;
  }

  // ---------- seleção ----------
  function selectTrip(id, o) {
    o = o || {};
    if (o.scroll && id && root.VIEWS.view !== 'op') root.VIEWS.show('op');
    UI.sel = id || null;
    UI.mode = UI.sel ? 'route' : 'fleet';
    try { history.replaceState(null, '', UI.sel ? '#rota=' + encodeURIComponent(UI.sel) : location.pathname + location.search); } catch (e) { /* ignore */ }
    const t = UI.sel ? tripBy(UI.sel) : null;
    if (UI.sel && !t) { UI.sel = null; UI.mode = 'fleet'; }
    renderMap(); renderSide(); renderStrip(); renderTable(); renderProximas();
    if (t) { focusSel(false); loadRouteDetails(t); }
    if (o.scroll && UI.sel) $('map').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  // ---------- tema / tela cheia / relógio ----------
  function applyTheme(t) {
    UI.theme = t; document.documentElement.setAttribute('data-theme', t);
    root.U.store.set({ dashTheme: t });
    MAP.setTheme && MAP.setTheme(t);
    if (S.A) renderMap(true);
  }
  function tick() {
    const n = D.now();
    $('clock').textContent = `${p2(n.getUTCHours())}:${p2(n.getUTCMinutes())}:${p2(n.getUTCSeconds())}`;
    const bar = $('refBarI');
    if (UI.nextAt) {
      const left = UI.nextAt - Date.now(), tot = S.cfg.auto * 1000;
      bar.style.width = Math.max(0, Math.min(100, 100 - (left / tot) * 100)) + '%';
      if (left <= 0 && !UI.busy && !document.hidden) refresh();
    } else bar.style.width = '0';
    if (S.A && UI.gpsNextAt && Date.now() > UI.gpsNextAt && S.cfg.auto > 0 && !UI.busy && !document.hidden) { UI.gpsNextAt = Date.now() + 60000; gpsPass(false); }
    else if (S.A && !document.hidden && Math.floor(Date.now() / 1000) % 30 === 0) renderLive();
  }

  // ---------- planilha ----------
  // as mesmas viagens que o painel está somando agora (inclui as adiantadas)
  const linhasDoPainel = () => (S.A && S.items ? JC.linhasDoDia(S.items, S.A, D.now()) : S.rows);
  async function baixar() {
    try {
      // Planilha1 mantém o modelo original só com as linhas principais; as rotas secundárias (SRTR) ficam segregadas na aba "Secundárias"
      const mv = {}; for (const t of ((S.A && (S.A.pool || S.A.trips)) || [])) if (t.x && t.x.mov) mv[t.id] = t.x.mov.when;
      const todas = linhasDoPainel();
      const prin = todas.filter((r) => !r.sec || typeof r.qtd === 'number').map((r) => Object.assign({}, r, { prev: mv[r.id] || null, prevTxt: 'Sem sinal' }));
      // com o contador bipe a bipe pronto, a planilha usa a MESMA carteira dos cards (Volume previsto = descarregado + pendente)
      const cart = root.RECEBTELA && root.RECEBTELA.carteira('DIA') ? { DIA: root.RECEBTELA.carteira('DIA'), T1: root.RECEBTELA.carteira('T1'), T2: root.RECEBTELA.carteira('T2'), T3: root.RECEBTELA.carteira('T3') } : null;
      const base = prin.length ? prin : todas;
      const wb = JC.buildWorkbook(root.ExcelJS, cart ? JC.linhasDaCarteira(base.concat(todas.filter((r) => !base.includes(r))), cart.DIA) : base, S.day, cart);
      // mesmo contador bipe a bipe dos cards (cart = carteira por escopo, rec = contador cheio com os pacotes soltos de veículo de outro dia)
      if (S.A && root.XLSX_EXTRA) root.XLSX_EXTRA.add(wb, S.A, { day: S.day, base: S.cfg.baseSimple, tol: S.A.tol, now: D.now(), stats: S.stats, falhas: S.falhas, cart, rec: root.RECEBIDO ? root.RECEBIDO.resumo(S.day) : null });
      const buf = await wb.xlsx.writeBuffer();
      const [, m, d] = S.day.split('-');
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); a.download = `Previsao_de_descarregamento_${d}-${m}.xlsx`;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
      setMsg('Planilha baixada.', 'ok'); setTimeout(() => setMsg(''), 3000);
    } catch (e) { setMsg(e.message || String(e), 'err'); }
  }

  // planilha à parte: deslocamentos por turno (HC digitado na própria planilha)
  async function baixarDesloc() {
    try {
      const todas = linhasDoPainel();
      const mv = {}; for (const t of ((S.A && (S.A.pool || S.A.trips)) || [])) if (t.x && t.x.mov) mv[t.id] = t.x.mov.when;
      const rows = todas.map((r) => Object.assign({}, r, { prev: mv[r.id] || null })); // mesmas viagens do painel, secundárias inclusive
      const { buf } = await root.DESLOC.gerar(root.ExcelJS, root.JSZip, rows, S.day);
      const [, m, d] = S.day.split('-');
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); a.download = `Deslocamentos_por_turno_${d}-${m}.xlsx`;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
      setMsg('Planilha de deslocamentos baixada. Preencha o HC na aba Dash.', 'ok'); setTimeout(() => setMsg(''), 4000);
    } catch (e) { setMsg(e.message || String(e), 'err'); }
  }

  // ---------- eventos ----------
  function bind() {
    root.VEH.bind();
    root.FS.bind();
    root.VIEWS.bind();
    $('scopes').addEventListener('click', (e) => { const b = e.target.closest('[data-s]'); if (!b) return; UI.scope = b.dataset.s; render(); });
    $('kpis').addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (!b) return; const k = b.dataset.k; UI.openKpi = UI.openKpi === k ? null : k; root.VEH.f.kpi = UI.openKpi && root.VEH.KPI_PRED[UI.openKpi] ? UI.openKpi : null; render(); });
    $('kdet').addEventListener('click', (e) => { const r = e.target.closest('tr[data-id]'); if (r) selectTrip(r.dataset.id, { scroll: true }); });
    document.addEventListener('click', (e) => { const o = e.target.closest('[data-open]'); if (o) { root.VEH.open(o.dataset.open); return; } const b = e.target.closest('.nxi[data-id],.ali[data-id]'); if (b) selectTrip(b.dataset.id, { scroll: true }); });
    $('hBasis').addEventListener('click', (e) => { const b = e.target.closest('[data-b]'); if (!b) return; UI.basis = b.dataset.b; $('hBasis').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); renderHoras(); });
    $('mapMode').addEventListener('click', (e) => { const b = e.target.closest('[data-m]'); if (!b || b.disabled) return; if (b.dataset.m === 'fleet') selectTrip(null); else if (UI.sel) selectTrip(UI.sel); });
    $('routeSel').addEventListener('change', (e) => selectTrip(e.target.value || null));
    $('btnSat').addEventListener('click', (e) => { const on = !MAP.sat; MAP.setSat(on); e.target.classList.toggle('on', on); e.target.textContent = on ? 'Mapa' : 'Satélite'; });
    $('btnRings').addEventListener('click', (e) => { e.target.classList.toggle('on', MAP.toggleRings(!MAP.rings)); renderMap(true); });
    $('btnTrails').addEventListener('click', (e) => { UI.trails = !UI.trails; e.target.classList.toggle('on', UI.trails); renderMap(true); });
    $('btnFit').addEventListener('click', () => { if (UI.sel && UI.mode === 'route') focusSel(false); else MAP.fitFleet(D.dest()); });
    $('day').addEventListener('change', (e) => { if (!e.target.value) return; S.day = e.target.value; selectTrip(null); refresh(); });
    $('dPrev').addEventListener('click', () => { S.day = root.U.addDays(S.day, -1); $('day').value = S.day; selectTrip(null); refresh(); });
    $('dNext').addEventListener('click', () => { S.day = root.U.addDays(S.day, 1); $('day').value = S.day; selectTrip(null); refresh(); });
    $('dToday').addEventListener('click', () => { S.day = root.U.todayWall(); $('day').value = S.day; selectTrip(null); refresh(); });
    $('btnRefresh').addEventListener('click', refresh);
    $('btnXlsx').addEventListener('click', baixar);
    if ($('btnDesl')) $('btnDesl').addEventListener('click', baixarDesloc);
    if ($('btnDv')) $('btnDv').addEventListener('click', () => { root.DESLOC_VIEW.abrir(linhasDoPainel(), S.day, new Date(Date.now() - 3 * 3600e3)); });
    $('btnTheme').addEventListener('click', () => applyTheme(UI.theme === 'dark' ? 'light' : 'dark'));
    $('btnTv').addEventListener('click', async () => {
      const on = !document.body.classList.contains('tv');
      document.body.classList.toggle('tv', on);
      try { const w = await chrome.windows.getCurrent(); await chrome.windows.update(w.id, { state: on ? 'fullscreen' : 'maximized' }); }
      catch (e) { if (on) document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); else if (document.fullscreenElement) document.exitFullscreen(); }
      setTimeout(() => MAP.invalidate(), 250);
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.body.classList.contains('tv')) $('btnTv').click(); });
    window.addEventListener('resize', () => MAP.invalidate());
    $('auto').addEventListener('change', async (e) => { S.cfg.auto = Number(e.target.value); await D.saveCfg(); scheduleNext(); });
    window.addEventListener('hashchange', () => { const m = /rota=([^&]+)/.exec(location.hash); const id = m ? decodeURIComponent(m[1]) : null; if (id !== UI.sel && S.A) selectTrip(id); });
    $('btnCfg').addEventListener('click', () => {
      const c = S.cfg;
      $('cBaseCode').value = c.baseCode; $('cBaseSimple').value = c.baseSimple; $('cBack').value = c.back; $('cTol').value = c.tol; $('cDest').value = c.dest;
      $('cTUser').value = c.tUser; $('cTPass').value = c.tPass; $('cOsrm').checked = c.osrm; $('cGeo').checked = c.geo;
      $('cfg').showModal();
    });
    $('cfgForm').addEventListener('submit', async (e) => {
      if (e.submitter && e.submitter.value !== 'ok') return;
      const c = S.cfg;
      c.baseCode = $('cBaseCode').value.trim() || c.baseCode; c.baseSimple = $('cBaseSimple').value.trim() || c.baseSimple;
      c.back = Math.max(1, Math.min(10, Number($('cBack').value) || 4)); c.tol = Math.max(0, Math.min(120, Number($('cTol').value) || 0));
      c.dest = $('cDest').value.trim(); c.tUser = $('cTUser').value.trim(); c.tPass = $('cTPass').value; c.osrm = $('cOsrm').checked; c.geo = $('cGeo').checked;
      await D.saveCfg(); S.gpsCache = {}; S.routes = {};
      refresh();
    });
  }

  function montarFalhaPeriodo() {
    const el = $('fPeriodo'); if (!el || !root.FALHA_UI || el.dataset.ok) return; el.dataset.ok = '1';
    const BR = -3 * 3600e3;
    root.FALHA_UI.mount(el, {
      nowWall: () => D.now().getTime(), base: { baseCode: String(S.cfg.baseCode).trim(), baseSimple: String(S.cfg.baseSimple).trim() },
      preload: null,
      fetchDia: async (dia, back) => {
        if (S.demo) return root.DEMO.items(Object.assign({}, S, { day: dia }));
        const tabs = await chrome.tabs.query({ url: 'https://jmsbr.jtjms-br.com/*' });
        if (!tabs.length) throw new Error('Abra o JMS (jmsbr.jtjms-br.com) e faça login neste Chrome; depois clique em Analisar período.');
        const tab = tabs.find((t) => t.active) || tabs[0];
        const [inj] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, world: 'MAIN', func: root.jmsCollect, args: [{ day: dia, back, baseCode: String(S.cfg.baseCode).trim(), baseSimple: String(S.cfg.baseSimple).trim() }] });
        if (!inj || !inj.result) throw new Error('O JMS não devolveu dados. Recarregue a aba do JMS e tente de novo.');
        return inj.result.items;
      },
    });
  }
  async function init() {
    const q = new URLSearchParams(location.search);
    S.demo = q.get('demo') === '1';
    await D.loadCfg();
    await root.VEH.init();
    await root.FS.load();
    const sv = await root.U.store.get(['dashTheme', 'dashView']);
    UI.theme = /embed=1/.test(location.search) ? 'light' : sv.dashTheme || (matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    document.documentElement.setAttribute('data-theme', UI.theme);
    S.day = /^\d{4}-\d{2}-\d{2}$/.test(q.get('day') || '') ? q.get('day') : root.U.todayWall();
    $('day').value = S.day; $('auto').value = String(S.cfg.auto);
    if (!MAP.init($('map'), (id) => selectTrip(id))) { $('noMap').hidden = false; $('noMap').textContent = 'Biblioteca do mapa não carregou.'; }
    MAP.setTheme(UI.theme);
    bind(); montarFalhaPeriodo();
    const m = /rota=([^&]+)/.exec(location.hash); if (m) UI.sel = decodeURIComponent(m[1]);
    setInterval(tick, 1000); tick();
    setInterval(() => root.FS.tick(), 5000);
    if (root.AOVIVO) await root.AOVIVO.iniciar({ renderLive });
    // recebido do dia: lê os bipes de todos os veículos e atualiza só os cartões
    setInterval(renderCarga, 1000);
    if (root.RECEBIDO && !S.demo) root.RECEBIDO.iniciar({ dia: () => S.day, base: () => S.cfg.baseCode, mudou: () => { if (S.A) { renderKpis(); if (root.AOVIVO) root.AOVIVO.desenhar(); } }, noPainel: () => (S.A && S.items && S.A.day === S.day ? new Set(S.A.trips.map((t) => t.id)) : null) });
    root.VIEWS.show(q.get('v') || sv.dashView || 'op');
    await refresh();
    if (q.get('feishu') === '1') root.FS.open();
    if (UI.sel) { if (tripBy(UI.sel)) selectTrip(UI.sel); else UI.sel = null; }
  }
  UI.h = { refresh, toast: (a, b, c) => root.VEH.toast(a, b, c), whereText, whereLine, etaTxt, countdown, LBL, GK, COLV, whenOf, tripBy, ts, sumV, base, selectTrip, render, paint, tol: () => A().tol };
  root.UI = UI;
  init();
})(typeof globalThis !== 'undefined' ? globalThis : this);
