// Veículo a veículo: filtros globais, tabela com colunas escolhíveis, cartões, gaveta com TODOS os dados,
// consolidados (origem / faixa de atraso), atividade ao vivo, avisos e atalhos de teclado.
(function (root) {
  const { $, esc, fmtN, volH, pc, pct1, hhmm, ddhh, dur, span, hm, dm, p2, parseTs, wallStr, MIN } = root.U;
  const D = root.D, S = D.S;
  const H = () => root.UI.h;
  const VEH = { sort: { k: 'plan', dir: 1 }, view: 'table', order: [], drawerId: null, dtab: 'resumo', snap: null, log: [], cols: null };

  // ---------- filtros ----------
  const F = VEH.f = { q: '', status: 'TODAS', atraso: false, gps: false, dados: false, hour: null, tipo: null, origem: null, band: null, kpi: null };
  const KPI_PRED = {
    desc: (t) => t.status === 'DESCARREGADO', descg: (t) => t.status === 'DESCARREGANDO', patio: (t) => t.status === 'NO PATIO', trans: (t) => t.status === 'EM TRANSITO', carga: (t) => t.grp === 'CARGA',
    pend: (t) => t.status !== 'DESCARREGADO' || !!(t.dx && t.dx.comDiferenca), risco: (t) => !t.chegou && t.noPrazo === false, pont: (t) => t.noPrazo === false, atraso: (t) => t.chegou && t.noPrazo === false,
    adi: (t) => !!t.adiantado, ritmo: (t) => (t.bucketDate || t.parrDate) <= D.now(), prox: (t) => !t.chegou, fim: (t) => !t.chegou,
  };
  const KPI_NAME = { adi: 'Adiantados (dias seguintes)', desc: 'Descarregado', descg: 'Descarregando', patio: 'No pátio', trans: 'Em trânsito', carga: 'Ainda na origem', pend: 'Pendente de descarga', risco: 'Em risco', pont: 'Atrasadas (pontualidade)', atraso: 'Chegadas atrasadas', ritmo: 'Previstas até agora', prox: 'A chegar', fim: 'A chegar' };
  const BANDS = {
    ok: { l: 'No prazo', f: (t) => t.delay !== null && t.noPrazo, c: 'var(--c-desc)' },
    b1: { l: 'Atraso até 1h', f: (t) => t.delay !== null && !t.noPrazo && t.delay <= 60, c: '#e8930c' },
    b2: { l: 'Atraso de 1h a 2h', f: (t) => t.delay > 60 && t.delay <= 120, c: '#e2571d' },
    b3: { l: 'Atraso acima de 2h', f: (t) => t.delay > 120, c: 'var(--c-late)' },
    nd: { l: 'Sem dado de horário', f: (t) => t.delay === null, c: 'var(--c-sem)' },
  };
  const hourOf = (t) => (root.UI.basis === 'plan' ? t.hour : H().whenOf(t).getUTCHours());
  function pass(t) {
    const q = F.q.trim().toLowerCase();
    return (F.status === 'TODAS' || t.status === F.status) && (!F.atraso || t.noPrazo === false) && (!F.gps || t.x.pos) && (!F.dados || t.checks.some((c) => c.sev !== 'info')) &&
      (F.hour === null || hourOf(t) === F.hour) && (!F.tipo || t.tipo === F.tipo) && (!F.origem || t.origin === F.origem) && (!F.band || BANDS[F.band].f(t)) && (!F.kpi || KPI_PRED[F.kpi](t)) &&
      (!q || [t.id, t.name, t.origin, t.tipo, t.gps && t.gps.placa, t.gps && t.gps.motorista, t.x.pos && t.x.pos.local].some((v) => String(v || '').toLowerCase().includes(q)));
  }
  // com busca ativa, procura no dia inteiro (ignora o turno selecionado)
  const baseList = () => (F.q.trim() && S.A ? S.A.trips : H().ts());
  VEH.filtered = () => baseList().filter(pass);
  const nAtivos = () => ['status', 'hour', 'tipo', 'origem', 'band', 'kpi'].filter((k) => (k === 'status' ? F.status !== 'TODAS' : F[k] !== null)).length + ['atraso', 'gps', 'dados'].filter((k) => F[k]).length + (F.q.trim() ? 1 : 0);
  VEH.setF = (k, v) => {
    if (k === 'kpi') { F.kpi = KPI_PRED[v] ? (F.kpi === v ? null : v) : null; return; }
    if (k === 'hour') v = Number(v);
    if (k === 'status') { F.status = F.status === v ? 'TODAS' : v; F.kpi = null; return; }
    F[k] = F[k] === v ? null : v;
  };
  VEH.clear = () => { Object.assign(F, { q: '', status: 'TODAS', atraso: false, gps: false, dados: false, hour: null, tipo: null, origem: null, band: null, kpi: null }); $('q').value = ''; root.UI.openKpi = null; };

  function renderFbar() {
    const el = $('fbar'), n = nAtivos();
    if (!n) { el.hidden = true; return; }
    const ch = [];
    const c = (lbl, key) => ch.push(`<button class="fc" data-clr="${key}">${lbl} <b>✕</b></button>`);
    if (F.kpi) c('Card: ' + esc(KPI_NAME[F.kpi]), 'kpi');
    if (F.status !== 'TODAS') c('Situação: ' + esc(H().LBL(F.status)), 'status');
    if (F.hour !== null) c(`Hora: ${p2(F.hour)}h`, 'hour');
    if (F.tipo) c('Veículo: ' + esc(F.tipo), 'tipo');
    if (F.origem) c('Origem: ' + esc(F.origem), 'origem');
    if (F.band) c('Faixa: ' + esc(BANDS[F.band].l), 'band');
    if (F.atraso) c('Atrasadas', 'atraso'); if (F.gps) c('Com sinal', 'gps'); if (F.dados) c('Com alerta de dados', 'dados');
    if (F.q.trim()) c('Busca: “' + esc(F.q.trim()) + '”', 'q');
    const l = VEH.filtered();
    el.hidden = false;
    el.innerHTML = `<span class="fl">Filtros ativos</span>${ch.join('')}<span class="fr"><b>${fmtN(l.length)}</b> viagens · <b>${fmtN(H().sumV(l))}</b> pacotes · <b>${fmtN(l.reduce((a, t) => a + (t.sacas || 0), 0))}</b> sacas · <b>${fmtN(l.reduce((a, t) => a + (t.emSaca || 0), 0))}</b> em saca · <b>${fmtN(l.reduce((a, t) => a + (t.batida || 0), 0))}</b> batida</span><button class="fc go" id="fGo">ver lista ↓</button><button class="fc clr" id="fClr">limpar tudo</button>`;
  }

  // ---------- colunas ----------
  const num = (v) => (v == null || isNaN(v) ? '' : v);
  // PREVISÃO REAL x PLANEJADO: real = chegada registrada ou, enquanto não chegou, a melhor previsão baseada em dado real
  // (Techis > sistema JMS > rota do mapa). Só o plano não é previsão real.
  const prevWhen = (t) => (t.chegou ? (parseTs(t.aarr) || t.x.eta.when) : t.x.eta.when);
  const prevReal = (t) => t.chegou || /^(Techis|sistema JMS|rota)/.test(t.x.eta.src);
  const prevBase = (t) => (t.chegou ? 'chegada real' : prevReal(t) ? t.x.eta.src : 'sem previsão real (só o plano)');
  const dPrev = (t) => Math.round((prevWhen(t) - t.parrDate) / MIN);   // negativo = chega antes do plano
  const prevTxt = (t) => { const w = prevWhen(t); return (root.U.dayStr(w) === S.day ? '' : dm(w) + ' ') + hm(w); };
  const planTxt = (t) => { const k = String(t.arrival).slice(0, 10); return (k === S.day ? '' : String(t.arrival).slice(8, 10) + '/' + String(t.arrival).slice(5, 7) + ' ') + hhmm(t.arrival); };
  const dPrevTxt = (t) => { const d = dPrev(t), tol = H().tol(); return d < -tol ? 'adiantada ' + dur(Math.abs(d)).replace(/^[+−-]/, '') : d > tol ? 'atrasada ' + dur(d).replace(/^[+−-]/, '') : 'no prazo'; };
  const pad2 = (n) => String(n).padStart(2, '0');
  const dxTxt = (d) => (d ? `${pad2(d.getUTCDate())}/${pad2(d.getUTCMonth() + 1)} ${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}` : '—');
  const C = (k, l, o) => ({ k, l, ...o });
  const COLS = [
    C('plan', 'Chegada JMS', { d: 1, x: (t) => planTxt(t), s: (t) => t.parrDate.getTime() }),
    C('prevReal', 'Previsão real', { d: 1, x: (t) => prevTxt(t) + ' (' + prevBase(t) + ')', s: (t) => prevWhen(t).getTime(), h: (t) => `<b>${prevTxt(t)}</b><br><small class="${prevReal(t) ? '' : 'bad'}">${esc(prevBase(t))}</small>` }),
    C('dprev', 'Real × plano', { d: 1, n: 1, x: (t) => dPrev(t), s: (t) => dPrev(t), h: (t) => { const d = dPrev(t); return `<span class="dl ${d <= H().tol() ? 'ok' : 'late'}">${dur(d)}</span><br><small>${dPrevTxt(t)}${prevReal(t) ? '' : ' · só plano'}</small>`; } }),
    C('id', 'Viagem / rota', { d: 1, x: (t) => t.id, s: (t) => t.id, h: (t) => `<b>${esc(t.name)}${t.checks.some((c) => c.sev !== 'info') ? '<span class="wn" title="Alertas nos dados">⚠</span>' : ''}</b><small>${esc(t.id)} · ${esc(t.turno)}${t.adiantado ? ' · <span class="badge" style="background:#0e7490;color:#fff" title="Planejada para ' + esc(planTxt(t)) + '; a previsão real chega neste dia">Adiantado ' + (t.adiMin ? dur(t.adiMin).replace(/^[+−-]/, '') : '') + '</span>' : ''}</small>`, cls: 'nm' }),
    C('rota', 'Nome da rota', { x: (t) => t.name, s: (t) => t.name }),
    C('origem', 'Origem', { d: 1, x: (t) => t.origin, s: (t) => t.origin || '' }),
    C('tipo', 'Veículo', { d: 1, x: (t) => t.tipo, s: (t) => t.tipo, h: (t) => `${esc(t.tipo)}${t.gps && t.gps.placa ? `<br><small>${esc(t.gps.placa)}</small>` : ''}` }),
    C('placa', 'Placa', { x: (t) => (t.gps && t.gps.placa) || '', s: (t) => (t.gps && t.gps.placa) || '' }),
    C('mot', 'Motorista', { x: (t) => (t.gps && t.gps.motorista) || '', s: (t) => (t.gps && t.gps.motorista) || '' }),
    C('jt', 'Tipo', { d: 1, x: (t) => (t.jt ? t.jt.nome : ''), s: (t) => (t.jt ? t.jt.nome : ''), h: (t) => `<span class="badge ${t.jt && t.jt.cod === 'EXTRA' ? 'warn' : ''}" title="Regular = plano regular do JMS · Extra = hora extra/overtime">${t.jt ? t.jt.nome : '—'}</span>` }),
    C('sacas', 'Sacas (lotes BR)', { d: 1, n: 1, x: (t) => t.sacas || '', s: (t) => t.sacas, h: (t) => `<b>${t.sacas ? fmtN(t.sacas) : '—'}</b>` }),
    C('emsaca', 'Carga em saca (pedidos)', { d: 1, n: 1, x: (t) => (t.emSaca != null ? t.emSaca : ''), s: (t) => (t.emSaca != null ? t.emSaca : -1), h: (t) => `<b>${t.emSaca != null ? fmtN(t.emSaca) : '—'}</b>` }),
    C('batida', 'Carga batida (pedidos)', { d: 1, n: 1, x: (t) => (t.batida != null ? t.batida : ''), s: (t) => (t.batida != null ? t.batida : -1), h: (t) => (t.batida != null ? `<b>${fmtN(t.batida)}</b> <small>${pc(t.pctBatida * 100)}</small>` : '—') }),
    C('vol', 'Pacotes', { d: 1, n: 1, x: (t) => t.vol || '', s: (t) => t.vol, h: (t) => `<b>${volH(t)}</b>` }),
    C('st', 'Situação', { d: 1, x: (t) => H().LBL(t.status), s: (t) => ['DESCARREGADO', 'DESCARREGANDO', 'NO PATIO', 'EM TRANSITO', 'CARREGADA', 'SEM CARREGAMENTO'].indexOf(t.status), h: (t) => `<span class="badge bg-${H().GK(t)}">${H().LBL(t.status)}</span>${t.dx && t.dx.comDiferenca ? '<br><small class="bad">com diferença</small>' : ''}` }),
    C('ci', 'Check-in', { d: 1, x: (t) => ddhh(t.aarr), s: (t) => t.aarr || '', h: (t) => (t.aarr ? `<b>${ddhh(t.aarr)}</b>` : '—') }),
    C('dini', 'Início descarga', { d: 1, x: (t) => dxTxt(t.dx && t.dx.inicio), s: (t) => (t.dx && t.dx.inicio ? t.dx.inicio.getTime() : 0), h: (t) => (t.dx && t.dx.inicio ? `<b>${dxTxt(t.dx.inicio)}</b>${t.dx.inicioEstimado ? '<br><small>= deslacre</small>' : ''}` : '—') }),
    C('dfim', 'Fim descarga', { d: 1, x: (t) => dxTxt(t.dx && t.dx.fim), s: (t) => (t.dx && t.dx.fim ? t.dx.fim.getTime() : 0), h: (t) => (t.dx && t.dx.fim ? `<b>${dxTxt(t.dx.fim)}</b>` : t.status === 'DESCARREGANDO' ? '<small>em andamento</small>' : '—') }),
    C('dpct', '% descarregado', { d: 1, n: 1, x: (t) => (t.dx && t.dx.pctFeito != null ? Math.round(t.dx.pctFeito * 10) / 10 : ''), s: (t) => (t.dx && t.dx.pctFeito != null ? t.dx.pctFeito : -1), h: (t) => (t.dx && t.dx.pctFeito != null ? `<span class="pg"><i style="width:${Math.min(100, t.dx.pctFeito)}%;background:${t.dx.comDiferenca ? 'var(--c-late)' : 'var(--c-desc)'}"></i></span><span class="pgv">${t.dx.pctFeito.toFixed(1).replace('.', ',')}%</span>${t.dx.falta ? `<br><small>faltam ${fmtN(t.dx.falta)}</small>` : ''}` : '—') }),
    C('prog', 'Trajeto', { d: 1, x: (t) => t.x.progPct + '%', s: (t) => t.x.progPct, h: (t) => `<span class="pg"><i style="width:${t.x.progPct}%;background:${t.chegou ? H().COLV[H().GK(t)] : t.noPrazo === false ? 'var(--c-late)' : H().COLV[H().GK(t)]}"></i></span><span class="pgv">${t.x.progPct}%</span>` }),
    C('pdep', 'Saída plan.', { x: (t) => ddhh(t.pdep), s: (t) => t.pdep || '' }),
    C('adep', 'Saída real', { x: (t) => ddhh(t.adep), s: (t) => t.adep || '' }),
    C('delay', 'Atraso', { d: 1, n: 1, x: (t) => (t.delay === null ? '' : t.delay), s: (t) => (t.delay === null ? -1e9 : t.delay), h: (t) => (t.delay === null ? '<span class="dl nd">s/ dado</span>' : `<span class="dl ${t.noPrazo ? 'ok' : 'late'}">${dur(t.delay)}</span>`) }),
    C('eta', 'Chegada', { n: 1, x: (t) => (t.chegou ? hm(parseTs(t.aarr)) + ' (real)' : H().etaTxt(t) + ' (' + t.x.eta.src + ')'), s: (t) => t.x.eta.when.getTime(), h: (t) => (t.chegou ? `<b>${hm(parseTs(t.aarr))}</b><br><small>real</small>` : `<b>${H().etaTxt(t)}</b><br><small class="${t.x.eta.vencida ? 'bad' : ''}">${H().countdown(t)}</small>`) }),
    C('km', 'Km rest.', { d: 1, n: 1, x: (t) => (t.chegou || t.x.kmLeft == null ? '' : Math.round(t.x.kmLeft)), s: (t) => (t.x.kmLeft == null ? 1e9 : t.x.kmLeft), h: (t) => (t.x.kmLeft != null && !t.chegou ? fmtN(Math.round(t.x.kmLeft)) : '—') }),
    C('vel', 'km/h', { d: 1, n: 1, x: (t) => (t.x.pos && t.x.pos.vel != null ? Math.round(t.x.pos.vel) : ''), s: (t) => (t.x.pos && t.x.pos.vel != null ? t.x.pos.vel : -1), h: (t) => (t.x.pos && t.x.pos.vel != null ? Math.round(t.x.pos.vel) : '—') }),
    C('sig', 'Sinal', { d: 1, n: 1, x: (t) => (t.x.pos && t.x.pos.age != null ? t.x.pos.age + ' min' : ''), s: (t) => (t.x.pos && t.x.pos.age != null ? t.x.pos.age : 1e9), h: (t) => (t.x.pos && t.x.pos.age != null ? `<span class="${t.x.stale ? 'bad' : ''}">${span(t.x.pos.age)}</span>` : '—') }),
    C('local', 'Onde está', { d: 1, x: (t) => H().whereText(t), s: (t) => H().whereText(t), h: (t) => `<span class="loc">📍 ${esc(H().whereText(t))}</span>` }),
    C('rua', 'Endereço (Techis)', { x: (t) => t.x.street || '', s: (t) => t.x.street || '' }),
    C('lock', 'Lacre', { x: (t) => ddhh(t.lock), s: (t) => t.lock || '' }),
    C('unlock', 'Deslacre', { x: (t) => ddhh(t.unlock), s: (t) => t.unlock || '' }),
    C('lim', 'Limite chegada', { x: (t) => ddhh(t.lim), s: (t) => t.lim || '' }),
    C('fonte', 'Base do atraso', { x: (t) => t.fonte || '', s: (t) => t.fonte || '' }),
    C('turno', 'Turno', { x: (t) => t.turno, s: (t) => t.turno }),
  ];
  const visCols = () => COLS.filter((c) => VEH.cols.includes(c.k));
  function colMenu() {
    $('colMenu').innerHTML = COLS.map((c) => `<label><input type="checkbox" data-col="${c.k}" ${VEH.cols.includes(c.k) ? 'checked' : ''}> ${esc(c.l)}</label>`).join('') + '<button class="txtb sm" id="colReset">Padrão</button>';
  }

  // ---------- lista (tabela / cartões) ----------
  function sorted() {
    const col = COLS.find((c) => c.k === VEH.sort.k) || COLS[0];
    return VEH.filtered().sort((a, b) => { const x = col.s(a), y = col.s(b); return (x < y ? -1 : x > y ? 1 : 0) * VEH.sort.dir || a.parrDate - b.parrDate; });
  }
  VEH.renderList = function () {
    const all = baseList(), cnt = (s) => all.filter((t) => t.status === s).length;
    const ORD = ['DESCARREGADO', 'DESCARREGANDO', 'NO PATIO', 'EM TRANSITO', 'CARREGADA', 'SEM CARREGAMENTO'];
    $('fStatus').innerHTML = `<option value="TODAS">todas as situações (${all.length})</option>` + ORD.map((s) => `<option value="${s}" ${F.status === s ? 'selected' : ''}>${H().LBL(s)} (${cnt(s)})</option>`).join('');
    $('fAtraso').textContent = `atrasadas ${all.filter((t) => t.noPrazo === false).length}`;
    $('fGps').textContent = `com sinal ${all.filter((t) => t.x.pos).length}`;
    $('fDados').textContent = `⚠ dados ${all.filter((t) => t.checks.some((c) => c.sev !== 'info')).length}`;
    $('fAtraso').classList.toggle('on', F.atraso); $('fGps').classList.toggle('on', F.gps); $('fDados').classList.toggle('on', F.dados);
    const l = sorted();
    VEH.order = l.map((t) => t.id);
    $('nViagens').textContent = `${fmtN(l.length)} de ${fmtN(all.length)} viagens · ${fmtN(H().sumV(l))} pacotes · ${fmtN(l.reduce((a, t) => a + (t.sacas || 0), 0))} sacas · ${fmtN(l.reduce((a, t) => a + (t.emSaca || 0), 0))} em saca · ${fmtN(l.reduce((a, t) => a + (t.batida || 0), 0))} batida`;
    $('vView').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === VEH.view));
    if (VEH.view !== 'table' && VEH.view !== 'cards') VEH.view = 'table';
    $('twrap').hidden = VEH.view !== 'table'; $('vgrid').hidden = VEH.view !== 'cards'; $('cSortW').hidden = VEH.view !== 'cards';
    $('cSort').innerHTML = COLS.filter((c) => c.s).map((c) => `<option value="${c.k}" ${VEH.sort.k === c.k ? 'selected' : ''}>${esc(c.l)}</option>`).join('');
    const sel = root.UI.sel;
    if (VEH.view === 'table') {
      const cs = visCols();
      const th = (c) => `<th data-sort="${c.k}" class="${c.n ? 'n' : ''} ${VEH.sort.k === c.k ? 's' + (VEH.sort.dir < 0 ? ' d' : '') : ''}">${esc(c.l)}</th>`;
      $('tbl').innerHTML = `<thead><tr>${cs.map(th).join('')}<th></th></tr></thead><tbody>${l.map((t) => `<tr class="r ${sel === t.id ? 'sel' : ''}" data-id="${esc(t.id)}">${cs.map((c) => `<td class="${c.n ? 'n' : ''} ${c.cls || ''}">${c.h ? c.h(t) : esc(c.x(t))}</td>`).join('')}<td class="act"><button class="mapbtn" data-act="map" title="Ver no mapa">🗺</button><button class="mapbtn" data-act="open" title="Ver tudo deste veículo">🔎 tudo</button></td></tr>`).join('') || `<tr><td colspan="${cs.length + 1}" class="empty">Nenhuma viagem nesse filtro.</td></tr>`}</tbody>`;
    } else {
      $('vgrid').innerHTML = l.slice(0, 240).map(card).join('') + (l.length > 240 ? `<div class="note">Mostrando 240 de ${l.length}. Use os filtros.</div>` : '') || '<div class="empty">Nenhuma viagem nesse filtro.</div>';
    }
    renderFbar();
  };
  function card(t) {
    const x = t.x, p = x.pos, late = t.noPrazo === false, g = t.gps, k = H().GK(t);
    const alerts = t.checks.filter((c) => c.sev !== 'info').length;
    return `<article class="vc ${late ? 'late' : ''} ${root.UI.sel === t.id ? 'sel' : ''}" data-id="${esc(t.id)}" style="--vc:${H().COLV[k]}">
      <header><span class="hr">${hhmm(t.arrival)}</span><div class="nm"><b>${esc(t.name)}</b><small>${esc(t.id)} · ${esc(t.tipo)}${g && g.placa ? ' · ' + esc(g.placa) : ''}</small></div><span class="badge bg-${k}">${H().LBL(t.status)}</span></header>
      <div class="vloc">${H().whereLine(t)}</div>
      <div class="vnum"><div><small>Pacotes</small><b>${volH(t)}</b></div><div><small>Sacas</small><b>${t.sacas ? fmtN(t.sacas) : '—'}</b></div><div><small>${t.chegou ? 'Chegou' : 'Chega'}</small><b>${t.chegou ? hm(parseTs(t.aarr)) : H().etaTxt(t)}</b><span class="${!t.chegou && x.eta.vencida ? 'bad' : ''}">${t.chegou ? '' : H().countdown(t)}</span></div><div><small>Atraso</small><b class="${t.delay === null ? 'mut' : late ? 'bad' : 'ok'}">${t.delay === null ? '—' : dur(t.delay)}</b></div></div>
      <div class="vp"><span>${esc(t.origin)}</span><div class="tr"><i style="width:${x.progPct}%;background:${late && !t.chegou ? 'var(--c-late)' : H().COLV[k]}"></i><em style="left:${Math.max(3, Math.min(97, x.progPct))}%">${t.chegou ? '🏁' : t.status === 'EM TRANSITO' ? '🚚' : '📦'}</em></div><span>${esc(H().base())}</span></div>
      <div class="vm"><span><small>Faltam</small>${x.kmLeft != null && !t.chegou ? fmtN(Math.round(x.kmLeft)) + ' km' : '—'}</span><span><small>Veloc.</small>${p && p.vel != null ? Math.round(p.vel) + ' km/h' : '—'}</span><span><small>Sinal</small>${p && p.age != null ? span(p.age) : '—'}</span><span><small>Trajeto</small>${x.progPct}%</span></div>
      <footer><span class="mot">${g && g.motorista ? '👤 ' + esc(g.motorista) : ''}${alerts ? ` <span class="wn">⚠ ${alerts}</span>` : ''}</span><span><button class="mapbtn" data-act="map">🗺 mapa</button><button class="mapbtn" data-act="open">🔎 tudo</button></span></footer></article>`;
  }

  // ---------- CSV ----------
  function csv() {
    const l = sorted(), q = (v) => { v = v == null ? '' : String(v); return /[;"\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    const head = COLS.map((c) => q(c.l)).join(';');
    const rows = l.map((t) => COLS.map((c) => q(c.x(t))).join(';'));
    const blob = new Blob(['﻿' + [head, ...rows].join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `viagens_${S.day}_${root.UI.scope}.csv`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 8000);
    toast('📄', `CSV com ${l.length} viagens e ${COLS.length} colunas baixado.`);
  }

  // ---------- consolidados ----------
  VEH.renderConsol = function () {
    const l = H().ts(), tol = S.A.tol;
    const og = {};
    for (const t of l) { const o = og[t.origin || '—'] || (og[t.origin || '—'] = { n: 0, vol: 0, sacas: 0, tr: 0, trv: 0, atr: 0, ds: 0, dn: 0 }); o.n++; o.vol += t.vol; o.sacas += t.sacas || 0; if (t.status === 'EM TRANSITO') { o.tr++; o.trv += t.vol; } if (t.noPrazo === false) o.atr++; if (t.delay !== null && t.delay > tol) { o.ds += t.delay; o.dn++; } }
    const rows = Object.entries(og).sort((a, b) => b[1].vol - a[1].vol);
    $('byOrigem').innerHTML = `<div class="twrap" style="max-height:560px"><table class="stt" style="margin:0"><tr><th>Origem</th><th>Viagens</th><th>Pacotes</th><th>Sacas</th><th>A caminho</th><th>Atrasadas</th><th>Atraso médio</th></tr>${rows.map(([n, o]) => `<tr class="clk ${F.origem === n ? 'on' : ''}" data-f="origem" data-v="${esc(n)}"><td>${esc(n)}</td><td>${o.n}</td><td class="big">${fmtN(o.vol)}</td><td>${o.sacas ? fmtN(o.sacas) : '—'}</td><td>${o.tr ? `${o.tr} · ${fmtN(o.trv)}` : '—'}</td><td class="${o.atr ? 'bad' : ''}">${o.atr}</td><td>${o.dn ? dur(Math.round(o.ds / o.dn)) : '—'}</td></tr>`).join('')}</table></div><div class="note">Clique numa origem para filtrar o mapa e a lista de veículos.</div>`;
    const tot = l.length || 1, totv = H().sumV(l) || 1;
    $('byBand').innerHTML = Object.entries(BANDS).map(([k, b]) => { const m = l.filter(b.f), v = H().sumV(m); return `<div class="bandr ${F.band === k ? 'on' : ''}" data-f="band" data-v="${k}"><div class="bt"><span><i class="dot" style="background:${b.c}"></i><b>${b.l}</b></span><span><b>${m.length}</b> viagens · <b>${fmtN(v)}</b> pacotes</span></div><div class="tbar"><i style="width:${(m.length / tot) * 100}%;background:${b.c}"></i></div><small>${pc(pct1(m.length, tot))} das viagens · ${pc(pct1(v, totv))} do volume</small></div>`; }).join('') + `<div class="note">Tolerância de ${tol} min. Clique numa faixa para filtrar.</div>`;
  };

  // ---------- atividade ao vivo / avisos ----------
  function toast(ic, text, id) {
    const el = document.createElement('div');
    el.className = 'toast'; el.innerHTML = `<span>${ic}</span><div>${esc(text)}</div>`;
    if (id) { el.style.cursor = 'pointer'; el.onclick = () => { H().selectTrip(id, { scroll: true }); el.remove(); }; }
    $('toasts').appendChild(el);
    while ($('toasts').children.length > 4) $('toasts').firstChild.remove();
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 400); }, 9000);
  }
  VEH.toast = toast;
  VEH.detect = function () {
    const trips = S.A.trips, key = S.day + '|' + S.cfg.baseCode;
    const snap = {}; trips.forEach((t) => { snap[t.id] = { st: t.status, risk: !t.chegou && t.noPrazo === false, vol: t.vol, name: t.name, plate: t.plate || '', driver: t.driver || '', adep: t.adep || '', aarr: t.aarr || '', parr: String(t.arrival || ''), sec: !!t.sec }; });
    VEH.changed = false;
    if (VEH.snap && VEH.snap.key === key) {
      const ev = [];
      const gone = Object.keys(VEH.snap.m).filter((id) => !snap[id]);
      for (const id of gone) { const o = VEH.snap.m[id]; ev.push({ ic: '🗑', t: { id }, tx: `${o.name || id}: saiu da previsão (cancelada ou fora do critério)` }); }
      for (const t of trips) {
        const o = VEH.snap.m[t.id], hhm = hm(D.now());
        if (!o) ev.push({ ic: '🆕', t, tx: `${t.sec ? 'Secundária ' : ''}${t.name}: nova viagem prevista (${volH(t)} pacotes${t.sacas ? ', ' + fmtN(t.sacas) + ' sacas' : ''})` });
        else {
          if (o.st !== t.status) ev.push({ ic: { DESCARREGADO: '✅', DESCARREGANDO: '🔧', 'NO PATIO': '🏁', 'EM TRANSITO': '🚚', CARREGADA: '📦' }[t.status] || '🔄', t, tx: `${t.name}: ${H().LBL(o.st)} → ${H().LBL(t.status)}` });
          if (!o.risk && !t.chegou && t.noPrazo === false) ev.push({ ic: '⏰', t, tx: `${t.name} entrou em risco (${dur(t.delay)})` });
          const sc = t.sec ? 'Secundária ' : '';
          if (!o.plate && t.plate) ev.push({ ic: '🚛', t, tx: `${sc}${t.name}: veículo atribuído (${t.plate}${t.driver ? ' · ' + t.driver : ''})` });
          else if (o.plate && t.plate && o.plate !== t.plate) ev.push({ ic: '🔁', t, tx: `${sc}${t.name}: placa trocada ${o.plate} → ${t.plate}` });
          if (!o.adep && t.adep) ev.push({ ic: '🚚', t, tx: `${sc}${t.name}: saída registrada no JMS` });
          if (!o.aarr && t.aarr) ev.push({ ic: '🏁', t, tx: `${sc}${t.name}: chegada registrada no JMS` });
          if (o.parr && t.arrival && o.parr !== String(t.arrival)) ev.push({ ic: '🕒', t, tx: `${sc}${t.name}: chegada planejada alterada no JMS` });
          if (o.vol !== t.vol && o.vol > 0 && t.vol > 0) ev.push({ ic: '📦', t, tx: `${t.name}: volume ${fmtN(o.vol)} → ${fmtN(t.vol)}` });
        }
      }
      VEH.changed = ev.length > 0;
      VEH.changedSec = ev.some((e) => e.t && e.t.sec);
      ev.forEach((e) => VEH.log.unshift({ at: hm(D.now()), ic: e.ic, tx: e.tx, id: e.t.id }));
      VEH.log = VEH.log.slice(0, 60);
      ev.slice(0, 3).forEach((e) => toast(e.ic, e.tx, e.t.id));
      if (ev.length > 3) toast('🔔', `+ ${ev.length - 3} mudanças. Veja “Atividade ao vivo”.`);
    } else if (VEH.snap) VEH.log = [];
    VEH.snap = { key, m: snap };
  };
  VEH.renderActivity = function () {
    if (!document.getElementById('atividade')) return;
    $('atividade').innerHTML = VEH.log.length ? `<div class="al">${VEH.log.slice(0, 40).map((e) => `<button class="ali" data-id="${esc(e.id)}"><span class="ic">${e.ic}</span><div><b>${esc(e.tx)}</b><small>${e.at}</small></div></button>`).join('')}</div>` : '<div class="empty">Nenhuma mudança desde que o painel abriu.<br><small>Quando uma viagem muda de situação, entra em risco ou muda de volume, aparece aqui e como aviso.</small></div>';
  };

  // ---------- gaveta: tudo do veículo ----------
  const kv = (rows) => `<dl class="kv">${rows.filter((r) => r).map(([k, v, c]) => `<div><dt>${k}</dt><dd class="${c || ''}">${v == null || v === '' ? '—' : v}</dd></div>`).join('')}</dl>`;
  const dt = (s) => (s ? ddhh(s) : '—');
  const pc1 = (v) => (v == null ? '—' : v.toFixed(1).replace('.', ',') + '%');
  // Descarga real: check-in → deslacre → início → fim. O JMS marca a viagem como "finalizada" já no check-in; aqui vale a descarga de verdade.
  VEH.descHtml = function (t) {
    const d = t.dx;
    if (!d || (!d.aarr && !d.estado)) return '';
    const sit = t.status === 'DESCARREGADO' ? (d.comDiferenca ? 'Descarregado COM DIFERENÇA' : 'Descarregado') : t.status === 'DESCARREGANDO' ? 'Descarregando' : t.status === 'NO PATIO' ? 'Aguardando no pátio (check-in sem digitalização de descarga)' : '—';
    return `<div class="sh2">Descarga em ${esc(H().base())}</div>${kv([
      ['Situação', `<b>${sit}</b>${d.concluida ? '<br><small>(Concluída no JMS)</small>' : ''}`, d.comDiferenca ? 'bad' : ''],
      ['1) Check-in (chegada)', dxTxt(d.aarr)],
      ['2) Deslacre', dxTxt(d.unlock) + (d.aarr && d.unlock ? ` <small>(${span(Math.round((d.unlock - d.aarr) / MIN))} após o check-in)</small>` : '')],
      ['3) Início da descarga', d.inicio ? dxTxt(d.inicio) + (d.inicioEstimado ? ' <small>(pelo deslacre: sem bipe depois dele para marcar o início)</small>' : ' <small>(1º bipe depois do deslacre)</small>') : '—'],
      ['4) Último bipe de descarga', d.ultimo ? dxTxt(d.ultimo) : '—'],
      ['5) Fim da descarga', d.fim ? dxTxt(d.fim) + ' <small>(último bipe)</small>' : t.status === 'DESCARREGANDO' ? 'em andamento' : '—'],
      ['Duração da descarga', d.durMin != null ? span(d.durMin) + (t.status === 'DESCARREGANDO' ? ' até agora' : '') : '—'],
      ['Carregado (perna final)', d.carregado ? fmtN(d.carregado) + ' pedidos' : '—'],
      ['Já descarregado', d.feito != null ? fmtN(d.feito) + ' pedidos · ' + pc1(d.pctFeito) : (d.d ? '—' : 'sem dado de bipe')],
      ['Falta descarregar', d.falta != null ? fmtN(d.falta) + ' pedidos' + (d.pctFalta != null ? ' · ' + pc1(d.pctFalta) : '') : '—', d.comDiferenca ? 'bad' : ''],
      ['Bipes na base', d.bipados != null ? fmtN(d.bipados) + ' pedidos' + (d.sacasBip != null ? ' · ' + fmtN(d.sacasBip) + ' sacas' : '') : '—'],
      ['1º bipe registrado (JMS)', d.b1 ? dxTxt(d.b1) + (d.antecipado ? ' <small class="bad">antes do ' + (d.unlock ? 'deslacre' : 'check-in') + ': bipe antecipado, não conta</small>' : '') : '—'],
    ])}`;
  };
  function drawerHtml(t) {
    const x = t.x, p = x.pos, g = t.gps, late = t.noPrazo === false, k = H().GK(t), tab = VEH.dtab;
    const pos = VEH.order.indexOf(t.id);
    const head = `<div class="dh"><div><h3>${esc(t.name)}</h3><small>${esc(t.id)} · ${esc(t.tipo)}${g && g.placa ? ' · ' + esc(g.placa) : ''} · turno ${esc(t.turno)}</small></div>
      <div class="dact"><span class="badge bg-${k}">${H().LBL(t.status)}</span>${pos >= 0 ? `<small class="mut">${pos + 1}/${VEH.order.length}</small>` : ''}<button class="ib2" data-d="prev" title="Anterior (←)">‹</button><button class="ib2" data-d="next" title="Próximo (→)">›</button><button class="ib2" data-d="close" title="Fechar (Esc)">✕</button></div></div>
      <div class="dbtn"><button class="txtb sm" data-d="map">🗺 Ver no mapa</button><button class="txtb sm" data-d="copy">📋 Copiar resumo</button><button class="txtb sm" data-d="gm" ${p ? '' : 'disabled'}>📍 Google Maps</button></div>
      <div class="tabs">${[['resumo', 'Resumo'], ['tempo', 'Linha do tempo'], ['rastreio', 'Rastreio'], ['dados', 'Dados brutos']].map(([a, b]) => `<button data-d="tab" data-t="${a}" class="${tab === a ? 'on' : ''}">${b}</button>`).join('')}</div>`;
    let body = '';
    if (tab === 'resumo') {
      const S0 = S.A.scopes.DIA, S1 = S.A.scopes[t.turno];
      body = `<div class="mg">
        <div><small>Pacotes</small><b>${volH(t)}</b><span>${pc(pct1(t.vol, S.A.totalVol))} do dia · ${pc(pct1(t.vol, S1.vol))} do ${t.turno}</span></div>
        <div><small>${t.chegou ? 'Chegou às' : 'Chega às'}</small><b class="${!t.chegou && x.eta.vencida ? 'bad' : ''}">${t.chegou ? hm(parseTs(t.aarr)) : H().etaTxt(t)}</b><span>${t.chegou ? 'plano ' + hhmm(t.arrival) : H().countdown(t) + ' · ' + esc(x.eta.src)}</span></div>
        <div><small>Atraso vs plano</small><b class="${t.delay === null ? 'mut' : late ? 'bad' : 'ok'}">${t.delay === null ? '—' : dur(t.delay)}</b><span>${esc(t.fonte || 'sem dado')}</span></div>
        <div><small>Km restantes</small><b>${x.kmLeft != null && !t.chegou ? fmtN(Math.round(x.kmLeft)) : t.chegou ? '0' : '—'} <i>km</i></b><span>${x.kmLeft != null && !t.chegou ? esc(x.kmSrc) : ''}</span></div>
        <div><small>Velocidade</small><b>${p && p.vel != null ? Math.round(p.vel) : '—'} <i>km/h</i></b><span>${p ? (p.ign === 0 || p.ign === false ? 'ignição desligada · ' : '') + (p.age != null ? 'sinal há ' + span(p.age) : '') : 'sem sinal'}</span></div>
        <div><small>Trajeto</small><b>${x.progPct}%</b><span>calculado por ${x.progSrc}</span></div></div>
        <div class="sresumo ${late ? 'late' : ''}">${esc(t.resumo)}</div>
        <div class="sh2">Identificação</div>${kv([['ID da viagem', esc(t.id)], ['Nome da rota', esc(t.name)], ['Origem', esc(t.origin)], ['Destino', esc(H().base()) + ' (' + esc(S.cfg.baseCode) + ')'], ['Turno (chegada plan.)', t.turno], ['Veículo (JMS)', esc(t.vclass || '—')], ['Grupo planejado', esc(t.group || '—')], ['Tipo considerado', esc(t.tipo)], ['Placa', esc((g && g.placa) || t.plate)], ['Carreta (placa 2)', esc(t.plate2 || '—')], ['Transportadora', esc(t.carrier || '—')], ['Eixos', esc(t.axle || '—')], ['Linha', esc(t.line || '—')], ['Motorista', esc((g && g.motorista) || t.driver)], ['Status na Techis', esc(g && g.status)]])}
        <div class="sh2">Volume</div>${kv([['Pacotes (bipe de carregamento)', t.vol ? fmtN(t.vol) : '* (sem volume)'], ['Sacas / lotes BR (bipe de carregamento)', t.sacas ? fmtN(t.sacas) : '—'], ['Carga em saca (pedidos dentro das sacas BR)', t.emSaca != null ? fmtN(t.emSaca) : '—'], ['Carga batida (pedidos soltos, sem saca)', t.batida != null ? fmtN(t.batida) + (t.pctBatida != null ? ' · ' + pc(t.pctBatida * 100) : '') : '—'], ['Tipo da viagem (JMS)', t.jt ? t.jt.nome + (t.jt.conflito ? ' (marcas divergentes)' : '') : '—'], ['Valor da lista do JMS', t.qtdLista != null ? fmtN(t.qtdLista) : 'igual ao bipe'], ['% do dia', pc(pct1(t.vol, S.A.totalVol))], ['% do turno ' + t.turno, pc(pct1(t.vol, S1.vol))]])}
        <div class="sh2">Horários</div>${kv([['Chegada JMS (planejada)', dt(t.arrival)], ['Previsão real de chegada', esc(prevTxt(t) + ' · ' + prevBase(t)), prevReal(t) ? '' : 'bad'], ['Real × plano', esc(dur(dPrev(t)) + ' (' + dPrevTxt(t) + ')'), dPrev(t) > H().tol() ? 'bad' : ''],...(t.adiantado ? [['Adiantado', 'Planejada para ' + esc(planTxt(t)) + ' · previsão real neste dia']] : []), ['Saída planejada', dt(t.pdep)], ['Saída real', dt(t.adep), t.saidaAtraso > H().tol() ? 'bad' : ''], ['Atraso na saída', t.saidaAtraso == null ? '—' : dur(t.saidaAtraso)], ['Lacre (carga fechada)', dt(t.lock)], ['Chegada JMS (planejada)', dt(t.arrival)], ['Previsão adotada', x.eta ? `${H().etaTxt(t)} (${esc(x.eta.src)})` : '—'], ['Outras previsões', (x.etaAlt || []).map((c) => `${esc(c.src)} ${H().etaTxt({ x: { eta: { when: c.when } } })}`).join(' · ') || '—'], ['Limite de chegada', dt(t.lim)], ['Chegada real', dt(t.aarr)], ['Deslacre (descarga)', dt(t.unlock)], ['Em trânsito há', x.transitMin != null ? span(x.transitMin) : '—'], ['No pátio há', x.yardMin != null ? span(x.yardMin) : '—']])}
        ${VEH.descHtml(t)}
        <div class="sh2">Cadeia de tempos</div>${kv([['Lacre → saída', t.tempos.carga == null ? '—' : span(t.tempos.carga)], ['Viagem planejada', t.tempos.viagemPlan == null ? '—' : span(t.tempos.viagemPlan)], ['Viagem real', t.tempos.viagem == null ? (t.tempos.emTransito != null ? 'em andamento há ' + span(t.tempos.emTransito) : '—') : span(t.tempos.viagem) + (t.tempos.viagemDesvio != null ? ' (' + dur(t.tempos.viagemDesvio) + ' vs plano)' : '')], ['Chegada → deslacre', t.tempos.descarga == null ? (t.tempos.patio != null ? 'no pátio há ' + span(t.tempos.patio) : t.semDeslacre ? 'sem deslacre no JMS' : '—') : span(t.tempos.descarga)]])}
        ${t.checks.length ? `<div class="sh2">Checagem dos dados</div><ul class="ck">${t.checks.map((c) => `<li class="${c.sev}">${c.sev === 'err' ? '⛔' : c.sev === 'warn' ? '⚠️' : 'ℹ️'} ${esc(c.m)}</li>`).join('')}</ul>` : ''}`;
    } else if (tab === 'tempo') {
      const base = String(S.cfg.baseCode);
      body = t.stops.length ? `<div class="twrap" style="max-height:none"><table class="stt" style="margin:0"><tr><th>Parada</th><th>Plan. chegada</th><th>Previsão</th><th>Chegada real</th><th>Δ</th><th>Plan. saída</th><th>Saída real</th><th>Limite</th><th>Deslacre</th><th>Coord.</th></tr>${t.stops.map((s, i) => {
        const real = parseTs(s.aarr || s.earr), pl = parseTs(s.parr), d = real && pl ? Math.round((real - pl) / MIN) : null, isB = String(s.code) === base;
        return `<tr class="${isB ? 'tot' : ''}"><td>${esc(s.name)}<br><small>${i === 0 ? 'origem' : isB ? 'destino' : 'parada ' + i} · cód. ${esc(s.code)}</small></td><td>${dt(s.parr)}</td><td>${dt(s.earr)}</td><td>${dt(s.aarr)}</td><td class="${d > 0 ? 'bad' : d < 0 ? 'ok' : ''}">${d === null ? '—' : dur(d)}</td><td>${dt(s.pdep)}</td><td>${dt(s.adep)}</td><td>${dt(s.lim)}</td><td>${dt(s.unlock)}</td><td>${isFinite(s.lat) ? `<a href="https://www.google.com/maps?q=${s.lat},${s.lng}" target="_blank" rel="noopener">${s.lat.toFixed(3)}, ${s.lng.toFixed(3)}</a>${s.approx ? '<br><small>aprox.</small>' : ''}` : '—'}</td></tr>`;
      }).join('')}</table></div>` : '<div class="empty">Rota detalhada indisponível para esta viagem.</div>';
    } else if (tab === 'rastreio') {
      const r = S.routes[t.id], tr = D.trailOf(t);
      body = (!S.cfg.tUser && !S.demo ? '<div class="note">Informe usuário e senha da Techis em Ajustes para ver o rastreio.</div>' : '') +
        `<div class="sh2">Posição atual</div>${kv([['Situação do sinal', p ? (x.stale ? 'desatualizado' : 'ok') : g && g.erro ? esc(g.erro) : g ? 'viagem sem posição' : 'não consultado', p && !x.stale ? 'ok' : 'bad'], ['Último sinal', p && p.dt ? ddhh(wallStr(p.dt)) + ` (há ${span(p.age)})` : '—'], ['Latitude / longitude', p ? `<a href="https://www.google.com/maps?q=${p.lat},${p.lng}" target="_blank" rel="noopener">${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}</a>` : '—'], ['Cidade / UF (aprox.)', esc(x.where)], ['Endereço informado pela Techis', esc(x.street)], ['Velocidade', p && p.vel != null ? Math.round(p.vel) + ' km/h' : '—'], ['Ignição', p ? (p.ign === 0 || p.ign === false ? 'desligada' : p.ign == null ? '—' : 'ligada') : '—'], ['Placa', esc(g && g.placa)], ['Motorista', esc(g && g.motorista)], ['Status Techis', esc(g && g.status)], ['Viagem encontrada por', esc(g && g.via)]])}
        <div class="sh2">Distância e previsão</div>${kv([['Km restantes', x.kmLeft != null && !t.chegou ? fmtN(Math.round(x.kmLeft)) + ' km (' + esc(x.kmSrc) + ')' : '—'], ['Km restantes pela Techis', g && g.km != null ? fmtN(Math.round(g.km)) + ' km' : '—'], ['Previsão da Techis', esc(g && g.eta)], ['Rota por estrada (OSRM)', r && !r.fail && r.km != null ? `${fmtN(Math.round(r.km))} km · ~${span(r.durMin)}` : r && r.pending ? 'calculando…' : r && r.fail ? 'falhou' : '—'], ['Previsão adotada', x.eta ? `${H().etaTxt(t)} (${esc(x.eta.src)})` : '—']])}
        <div class="sh2">Chegada em CGE (Techis)</div>${kv([['1º sinal dentro de 2 km da base', x.cgeIn ? esc(x.cgeIn.dt ? ddhh(x.cgeIn.dt) : x.cgeIn.raw) : (g && g.ok ? (x.cgeTrailDt ? 'a trilha da Techis não passou pela base' : 'a trilha da Techis veio sem horário nos pontos') : 'sem consulta à Techis')], ['Posição atual na base', g && g.ok ? (x.cgeNear ? 'sim (até 2 km)' : 'não') : '—']])}
        <div class="sh2">Trilha e pontos</div>${kv([['Trilha', tr.length ? `${fmtN(tr.length)} pontos (${D.trailSource(t)})` : 'ainda sem pontos'], ['Origem conhecida', x.origin ? `${x.origin.lat.toFixed(4)}, ${x.origin.lng.toFixed(4)} (${esc(x.origin.src)})` : '—'], ['Pontos cadastrados na Techis', g && g.pontos ? g.pontos.length : 0]])}
        ${g && g.pontos && g.pontos.length ? `<table class="stt"><tr><th>Ponto</th><th>Coord.</th></tr>${g.pontos.slice(0, 20).map((q) => `<tr><td>${esc(q.nome || '—')}</td><td><a href="https://www.google.com/maps?q=${q.lat},${q.lng}" target="_blank" rel="noopener">${q.lat.toFixed(4)}, ${q.lng.toFixed(4)}</a></td></tr>`).join('')}</table>` : ''}`;
    } else {
      const rep = (k, v) => (v instanceof Date ? wallStr(v) : k === 'parrDate' ? wallStr(v) : v);
      const jms = { id: t.id, name: t.name, origin: t.origin, vclass: t.vclass, group: t.group, qtd: t.qtd, qtdLista: t.qtdLista, arrival: t.arrival, state: t.state, unlock: t.unlock, lock: t.lock, pdep: t.pdep, adep: t.adep, aarr: t.aarr, earr: t.earr, lim: t.lim };
      const calc = { status: t.status, turno: t.turno, atraso_min: t.delay, base_do_atraso: t.fonte, no_prazo: t.noPrazo, vencida: t.vencida, atraso_saida_min: t.saidaAtraso, progresso: t.x.progPct, previsao: t.x.eta && { quando: wallStr(t.x.eta.when), fonte: t.x.eta.src }, km_restantes: t.x.kmLeft, fonte_km: t.x.kmSrc };
      const all = { jms, calculos_do_painel: calc, paradas: t.stops, techis: g, alertas: t.checks, resumo: t.resumo };
      const json = JSON.stringify(all, rep, 2);
      VEH.json = json;
      body = `<div class="sh2">Campos do JMS</div>${kv(Object.entries(jms).map(([a, b]) => [a, esc(b)]))}<div class="sh2">Cálculos do painel</div>${kv(Object.entries(calc).map(([a, b]) => [a, esc(b && typeof b === 'object' ? JSON.stringify(b) : b)]))}<div class="sh2">JSON completo <button class="txtb sm" data-d="json">Copiar</button></div><pre class="json">${esc(json)}</pre>`;
    }
    return head + `<div class="dbody">${body}</div>`;
  }
  VEH.open = function (id, tab) {
    VEH.drawerId = id; if (tab) VEH.dtab = tab;
    const t = H().tripBy(id); if (!t) return;
    $('drawer').hidden = false; document.body.classList.add('dopen');
    $('dpanel').innerHTML = drawerHtml(t);
    $('dpanel').scrollTop = 0;
  };
  VEH.refreshDrawer = function () {
    if (!VEH.drawerId || $('drawer').hidden) return;
    const t = H().tripBy(VEH.drawerId); if (!t) { VEH.close(); return; }
    const st = $('dpanel').scrollTop; $('dpanel').innerHTML = drawerHtml(t); $('dpanel').scrollTop = st;
  };
  VEH.close = function () { VEH.drawerId = null; $('drawer').hidden = true; document.body.classList.remove('dopen'); };
  function nav(dir) {
    if (!VEH.drawerId || !VEH.order.length) return;
    let i = VEH.order.indexOf(VEH.drawerId); i = i < 0 ? 0 : (i + dir + VEH.order.length) % VEH.order.length;
    VEH.open(VEH.order[i]); H().selectTrip(VEH.order[i]);
  }
  function summaryText(t) {
    const g = t.gps, x = t.x;
    return [`🚚 ${t.name} (${t.id})`, `Veículo: ${t.tipo}${g && g.placa ? ' · ' + g.placa : ''}${g && g.motorista ? ' · ' + g.motorista : ''}`, `Pacotes: ${volH(t)}`, `Sacas: ${t.sacas ? fmtN(t.sacas) : '—'}`, `Situação: ${H().LBL(t.status)}`, t.chegou ? `Chegou: ${hm(parseTs(t.aarr))} (plano ${hhmm(t.arrival)})` : `Chegada prevista: ${H().etaTxt(t)} (${x.eta.src}) · plano ${hhmm(t.arrival)}`, `Atraso: ${t.delay === null ? 's/ dado' : dur(t.delay)}`, x.kmLeft != null && !t.chegou ? `Faltam: ${fmtN(Math.round(x.kmLeft))} km` : null, x.pos && x.pos.vel != null ? `Velocidade: ${Math.round(x.pos.vel)} km/h` : null, `Onde está: ${H().whereText(t)}`, x.pos ? `https://www.google.com/maps?q=${x.pos.lat},${x.pos.lng}` : null].filter(Boolean).join('\n');
  }

  // ---------- eventos ----------
  VEH.bind = function () {
    document.addEventListener('click', (e) => {
      const f = e.target.closest('[data-f]');
      if (f) {
        const k = f.dataset.f;
        if (k === 'scope') { root.UI.scope = f.dataset.v; H().render(); return; }
        VEH.setF(k, f.dataset.v); H().render(); return;
      }
      const clr = e.target.closest('[data-clr]');
      if (clr) { const k = clr.dataset.clr; if (k === 'q') { F.q = ''; $('q').value = ''; } else if (k === 'status') F.status = 'TODAS'; else if (k === 'kpi') { F.kpi = null; root.UI.openKpi = null; } else F[k] = typeof F[k] === 'boolean' ? false : null; H().render(); return; }
      if (e.target.closest('#fClr')) { VEH.clear(); H().render(); return; }
      if (e.target.closest('#fGo')) { $('tcard').scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
      const d = e.target.closest('[data-d]');
      if (d && d.closest('#dpanel')) {
        const a = d.dataset.d, t = H().tripBy(VEH.drawerId);
        if (a === 'close') VEH.close(); else if (a === 'prev') nav(-1); else if (a === 'next') nav(1);
        else if (a === 'tab') { VEH.dtab = d.dataset.t; VEH.refreshDrawer(); }
        else if (a === 'map' && t) { VEH.close(); H().selectTrip(t.id, { scroll: true }); }
        else if (a === 'gm' && t && t.x.pos) window.open(`https://www.google.com/maps?q=${t.x.pos.lat},${t.x.pos.lng}`, '_blank', 'noopener');
        else if (a === 'copy' && t) navigator.clipboard.writeText(summaryText(t)).then(() => toast('📋', 'Resumo copiado.'), () => toast('⚠️', 'Não foi possível copiar.'));
        else if (a === 'json') navigator.clipboard.writeText(VEH.json || '').then(() => toast('📋', 'JSON copiado.'), () => {});
        return;
      }
      if (e.target.closest('.dback')) { VEH.close(); return; }
      // lista: tabela e cartões
      const act = e.target.closest('[data-act]'), row = e.target.closest('tr.r,.vc');
      if (row && (row.closest('#tbl') || row.closest('#vgrid'))) {
        const id = row.dataset.id;
        if (act && act.dataset.act === 'map') H().selectTrip(id, { scroll: true });
        else if (act && act.dataset.act === 'open') VEH.open(id);
        else { VEH.open(id); H().selectTrip(id); }
        return;
      }
      const th = e.target.closest('#tbl th[data-sort]');
      if (th) { const k = th.dataset.sort; VEH.sort = { k, dir: VEH.sort.k === k ? -VEH.sort.dir : 1 }; VEH.renderList(); return; }
      if (e.target.closest('#colBtn')) { $('colMenu').hidden = !$('colMenu').hidden; return; }
      if (!e.target.closest('#colMenu')) $('colMenu').hidden = true;
      if (e.target.closest('#colReset')) { VEH.cols = COLS.filter((c) => c.d).map((c) => c.k); root.U.store.set({ dashCols: VEH.cols }); colMenu(); VEH.renderList(); }
    });
    document.addEventListener('dblclick', (e) => { const r = e.target.closest('#tbl tr.r'); if (r) VEH.open(r.dataset.id); });
    document.addEventListener('change', (e) => {
      const c = e.target.closest('[data-col]');
      if (c) { VEH.cols = COLS.filter((x) => (x.k === c.dataset.col ? c.checked : VEH.cols.includes(x.k))).map((x) => x.k); root.U.store.set({ dashCols: VEH.cols }); VEH.renderList(); }
    });
    document.addEventListener('mouseover', (e) => { const r = e.target.closest('tr.r,.vc'); if (r && root.MAP) { if (VEH.hov !== r.dataset.id) { root.MAP.hi(VEH.hov, false); VEH.hov = r.dataset.id; root.MAP.hi(VEH.hov, true); } } else if (VEH.hov && root.MAP) { root.MAP.hi(VEH.hov, false); VEH.hov = null; } });
    $('vView').addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (!b) return; VEH.view = b.dataset.v; root.U.store.set({ dashVeicModo: VEH.view }); VEH.renderList(); });
    $('cSort').addEventListener('change', (e) => { VEH.sort = { k: e.target.value, dir: 1 }; VEH.renderList(); });
    $('q').addEventListener('input', (e) => { F.q = e.target.value; H().render(); });
    $('q').addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      const q = F.q.trim().toLowerCase(), l = VEH.filtered();
      if (!q) return;
      const ex = l.filter((t) => String(t.id).toLowerCase() === q);
      const alvo = ex.length === 1 ? ex[0] : l.length === 1 ? l[0] : null;
      if (alvo) { H().selectTrip(alvo.id); VEH.open(alvo.id); }
      else if (!l.length) toast('🔍', `Nenhuma viagem encontrada para “${F.q.trim()}” neste dia.`);
      else toast('🔍', `${l.length} viagens encontradas. Refine a busca ou escolha na lista.`);
    });
    $('fStatus').addEventListener('change', (e) => { F.status = e.target.value; F.kpi = null; H().render(); });
    [['fAtraso', 'atraso'], ['fGps', 'gps'], ['fDados', 'dados']].forEach(([id, k]) => $(id).addEventListener('click', () => { F[k] = !F[k]; H().render(); }));
    $('btnCsv').addEventListener('click', csv);
    document.addEventListener('keydown', (e) => {
      const typing = /INPUT|SELECT|TEXTAREA/.test((e.target.tagName || '')) || $('cfg').open;
      if (e.key === 'Escape') { if (!$('drawer').hidden) VEH.close(); else if (root.UI.sel) H().selectTrip(null); return; }
      if (typing) return;
      if (e.key === '/') { e.preventDefault(); $('q').focus(); }
      else if (!$('drawer').hidden && e.key === 'ArrowLeft') nav(-1);
      else if (!$('drawer').hidden && e.key === 'ArrowRight') nav(1);
      else if (e.key === 'r') $('btnRefresh').click();
      else if (e.key === 't') $('btnTheme').click();
      else if (e.key === 'f') $('btnTv').click();
      else if (e.key === 'v') { VEH.view = VEH.view === 'table' ? 'cards' : 'table'; root.U.store.set({ dashVeicModo: VEH.view }); VEH.renderList(); }
    });
  };
  VEH.init = async function () {
    const sv = await root.U.store.get(['dashCols', 'dashView', 'dashColsV2']);
    VEH.cols = Array.isArray(sv.dashCols) && sv.dashCols.length ? sv.dashCols : COLS.filter((c) => c.d).map((c) => c.k);
    if (sv.dashVeicModo === 'table' || sv.dashVeicModo === 'cards') VEH.view = sv.dashVeicModo;   /* chave própria: 'dashView' guarda a aba (op/veic/...) e sobrescrevia o modo, escondendo tabela e cartões */
    if (!sv.dashColsV2) {   // v2.26: inclui as colunas Previsão real e Real × plano para quem já tinha colunas salvas
      const i = VEH.cols.indexOf('plan');
      const add = ['prevReal', 'dprev'].filter((k) => !VEH.cols.includes(k));
      VEH.cols.splice(i >= 0 ? i + 1 : 0, 0, ...add);
      root.U.store.set({ dashCols: VEH.cols, dashColsV2: 1 });
    }
    colMenu();
  };
  VEH.F = F; VEH.BANDS = BANDS; VEH.KPI_PRED = KPI_PRED;
  root.VEH = VEH;
})(typeof globalThis !== 'undefined' ? globalThis : this);
