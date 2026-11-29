// Telas do painel: navegação por abas, Turnos, Transportadoras, Qualidade dos dados e Histórico.
(function (root) {
  const { $, esc, fmtN, pc, sg, pct1, hm, dm, p2, span, dur, parseTs } = root.U;
  const D = root.D, S = D.S;
  const V = { view: 'op' };
  const A = () => S.A;
  const H = () => root.UI.h;
  const pl = (n, a, b) => `${fmtN(n)} ${n === 1 ? a : b}`;
  const avg = (a) => { const v = a.filter((x) => x != null && isFinite(x)); return v.length ? Math.round(v.reduce((s, x) => s + x, 0) / v.length) : null; };
  const mm = (m) => (m == null ? '—' : span(Math.abs(m)));
  const sgm = (m) => (m == null ? '—' : (m > 0 ? '+' : m < 0 ? '−' : '') + span(Math.abs(m)));
  const COR = { DESCARREGADO: 'var(--c-desc)', DESCARREGANDO: 'var(--c-descg)', 'NO PATIO': 'var(--c-patio)', 'EM TRANSITO': 'var(--c-trans)', CARREGADA: 'var(--c-carga)', 'SEM CARREGAMENTO': 'var(--c-sem)' };
  const NOME = { DESCARREGADO: 'Descarregado', DESCARREGANDO: 'Descarregando', 'NO PATIO': 'No pátio', 'EM TRANSITO': 'Em trânsito', CARREGADA: 'Ainda na origem', 'SEM CARREGAMENTO': 'Sem carga' };
  const dirty = {}; // views já desenhadas para os dados atuais

  // ---------- abas ----------
  V.show = function (v) {
    if (!/^(op|veic|turnos|orig|falha|qual|hist)$/.test(v)) v = 'op';
    V.view = v;
    document.querySelectorAll('[data-view]').forEach((el) => { el.hidden = el.dataset.view !== v; });
    document.querySelectorAll('#tabs [data-t]').forEach((b) => { b.classList.toggle('on', b.dataset.t === v); b.setAttribute('aria-selected', b.dataset.t === v); });
    $('scopes').hidden = v === 'hist' || v === 'turnos';
    root.U.store.set({ dashView: v });
    if (S.A && root.UI && root.UI.h && root.UI.h.paint) root.UI.h.paint(false); else V.render();
    if (v === 'op' && root.MAP.map) setTimeout(() => root.MAP.invalidate(), 30);
  };
  V.render = function () {
    if (!S.A) return;
    const fn = { turnos: V.turnos, orig: V.transp, falha: V.falha, qual: V.qual, hist: V.hist }[V.view];
    if (fn) fn();
    V.badges();
  };
  V.badges = function () {
    const t = S.A.trips;
    $('tbVeic').textContent = t.length;
    const q = t.filter((x) => x.checks.some((c) => c.sev !== 'info')).length;
    $('tbQual').textContent = q || '';
    $('tbQual').className = q ? 'bd warn' : '';
    const fl = V.falhasEscopo(), fc = fl.filter((f) => f.sev === 'critica').length;
    $('tbFalha').textContent = fl.length || '';
    $('tbFalha').className = fc ? 'bd err' : fl.length ? 'bd warn' : '';
  };

  // ---------- turnos ----------
  V.turnos = function () {
    const a = A();
    $('vTurnos').innerHTML = ['T1', 'T2', 'T3'].map((k) => {
      const s = a.scopes[k], ts = a.trips.filter((t) => t.turno === k);
      const bar = Object.keys(COR).map((st) => { const v = s.byStatus[st].vol; return v ? `<i style="width:${(v / (s.vol || 1)) * 100}%;background:${COR[st]}" title="${NOME[st]}: ${fmtN(v)} pacotes"></i>` : ''; }).join('');
      const leg = Object.keys(COR).filter((st) => s.byStatus[st].n).map((st) => `<span><i class="dot" style="background:${COR[st]}"></i>${NOME[st]} <b>${s.byStatus[st].n}</b> · ${fmtN(s.byStatus[st].vol)}</span>`).join('');
      const tViagem = avg(ts.map((t) => t.tempos.viagem)), tPlan = avg(ts.filter((t) => t.tempos.viagem != null).map((t) => t.tempos.viagemPlan));
      const tDesc = avg(ts.map((t) => t.tempos.descarga)), tCarga = avg(ts.map((t) => t.tempos.carga));
      const sai = avg(ts.filter((t) => t.adep).map((t) => t.saidaAtraso));
      const patio = ts.filter((t) => t.status === 'NO PATIO').map((t) => t.tempos.patio);
      const mx = Math.max(1, ...s.hourly.map((h) => Math.max(h.vol, 0)));
      const hrs = s.hourly.filter((h) => h.n).map((h) => `<tr><td>${p2(h.h)}h</td><td>${h.n}</td><td class="r">${fmtN(h.vol)}</td><td class="r">${fmtN(h.chegou)}</td><td class="r">${fmtN(h.descBipe || 0)}</td><td class="bc"><u><i style="width:${(h.vol / mx) * 100}%"></i><b style="width:${(h.chegou / mx) * 100}%"></b></u></td></tr>`).join('');
      const kv = (l, v, sub) => `<div class="mt"><small>${l}</small><b>${v}</b>${sub ? `<em>${sub}</em>` : ''}</div>`;
      const dd = s.desvio > 10 ? 'bad' : s.desvio < -10 ? 'info' : 'ok';
      return `<div class="card tcol" data-f="scope" data-v="${k}" title="Filtrar tudo pelo ${k}">
        <div class="ch"><div><h2>Turno ${k}</h2><small>${s.janela} · ${pl(s.n, 'viagem', 'viagens')}</small></div><span class="chipx ${dd}">${sg(s.desvio)} vs ideal</span></div>
        <div class="big2"><b>${fmtN(s.vol)}</b><span>pacotes · ${pc(s.shareVol)} do dia <small>(ideal ${pc(s.idealPct)})</small></span></div>
        <div class="note" style="margin:2px 0 6px"><b>${fmtN(s.sacas)}</b> sacas · ${fmtN(s.sacasDesc)} descarregadas · <b>${fmtN(s.emSaca)}</b> pedidos em saca · <b>${fmtN(s.batida)}</b> carga batida (${s.pctBatida}%)</div>
        <div class="prop">${bar}</div><div class="leg">${leg}</div>
        <div class="mtg">
          ${kv('Descarregado (bipe a bipe)', pc(s.pctDescBipe), fmtN(s.descBipe) + ' pacotes bipados')}
          ${kv('Já na base', pc(s.pctChegou), fmtN(s.chegouVol) + ' pacotes')}
          ${kv('Pontualidade projetada', s.comDado ? pc(s.pontProj) : '—', 'real ' + (s.chegComDado ? pc(s.pontReal) : '—'))}
          ${kv('Em risco', s.emRisco.n, fmtN(s.emRisco.vol) + ' pacotes')}
          ${kv('Atraso médio', s.atrasoMedio ? dur(s.atrasoMedio) : '0min', pl(s.atrasadas, 'atrasada', 'atrasadas'))}
          ${kv('Ritmo', s.ritmo == null ? '—' : pc(s.ritmo), 'do previsto até agora')}
        </div>
        <div class="sh2">Cadeia de tempos (média das viagens do turno)</div>
        <table class="stt tm"><tr><td>Lacre → saída</td><td class="r"><b>${mm(tCarga)}</b></td></tr>
        <tr><td>Atraso médio de saída</td><td class="r"><b>${sgm(sai)}</b></td></tr>
        <tr><td>Viagem real <small>(plano ${mm(tPlan)})</small></td><td class="r"><b>${mm(tViagem)}</b>${tViagem != null && tPlan != null ? ` <small class="${tViagem - tPlan > 30 ? 'bad' : ''}">${sgm(tViagem - tPlan)}</small>` : ''}</td></tr>
        <tr><td>Chegada → deslacre</td><td class="r"><b>${mm(tDesc)}</b></td></tr>
        <tr><td>No pátio agora</td><td class="r"><b>${patio.length ? pl(patio.length, 'viagem', 'viagens') + ' · máx ' + mm(Math.max(...patio)) : 'vazio'}</b></td></tr></table>
        <div class="sh2">Hora a hora <small>planejado ▭ · já chegou ▮</small></div>
        <table class="stt hh"><tr><th>Hora</th><th>Viag.</th><th class="r">Plan.</th><th class="r">Chegou</th><th class="r">Desc.</th><th></th></tr>${hrs || '<tr><td colspan="6">sem viagens</td></tr>'}</table>
      </div>`;
    }).join('');
  };

  // ---------- transportadoras ----------
  V.transp = function () {
    const tol = A().tol, l = H().ts(), g = {};
    for (const t of l) {
      const k = t.carrier || 'Não informada', o = g[k] || (g[k] = { n: 0, vol: 0, sacas: 0, ok: 0, cd: 0, atr: [], via: [], desc: [], pl: new Set() });
      o.n++; o.vol += t.vol; o.sacas += t.sacas || 0; if (t.noPrazo !== null) { o.cd++; if (t.noPrazo) o.ok++; }
      if (t.delay != null && t.delay > tol) o.atr.push(t.delay);
      if (t.tempos.viagem != null) o.via.push(t.tempos.viagem);
      if (t.tempos.descarga != null) o.desc.push(t.tempos.descarga);
      if (t.plate) o.pl.add(t.plate);
    }
    const rows = Object.entries(g).sort((a, b) => b[1].vol - a[1].vol);
    $('byTransp').innerHTML = rows.length ? `<div class="twrap" style="max-height:520px"><table class="stt"><tr><th>Transportadora</th><th class="r">Viagens</th><th class="r">Pacotes</th><th class="r">Sacas</th><th class="r">Veículos</th><th class="r">Pontualidade</th><th class="r">Atrasadas</th><th class="r">Atraso médio</th><th class="r">Viagem média</th><th class="r">Descarga média</th></tr>${rows.map(([n, o]) => `<tr><td><b>${esc(n)}</b></td><td class="r">${o.n}</td><td class="r">${fmtN(o.vol)}</td><td class="r">${o.sacas ? fmtN(o.sacas) : '—'}</td><td class="r">${o.pl.size || '—'}</td><td class="r"><b>${o.cd ? pc(pct1(o.ok, o.cd)) : '—'}</b></td><td class="r">${o.atr.length || '—'}</td><td class="r">${o.atr.length ? dur(avg(o.atr)) : '—'}</td><td class="r">${mm(avg(o.via))}</td><td class="r">${mm(avg(o.desc))}</td></tr>`).join('')}</table></div>` : '<p class="empty">Sem viagens no período.</p>';
  };


  // ---------- falha operacional ----------
  const FSEV = { critica: ['Crítica', 'var(--c-late)'], alta: ['Alta', 'var(--c-trans)'], media: ['Média', 'var(--c-patio)'] };
  V.fFiltro = V.fFiltro || { grupo: 'Todas', sev: 'Todas' };
  V.falhasEscopo = function () {
    const ids = new Set(H().ts().map((t) => t.id));
    return (S.falhas || []).filter((f) => ids.has(f.id));
  };
  V.falha = function () {
    const base = V.falhasEscopo(), F = V.fFiltro;
    const lista = base.filter((f) => (F.grupo === 'Todas' || f.grupo === F.grupo) && (F.sev === 'Todas' || f.sev === F.sev));
    const viagens = new Set(base.map((f) => f.id)).size, total = H().ts().length;
    const n = (s) => base.filter((f) => f.sev === s).length;
    const kp = (cor, ic, lb, val, sub, k) => `<div class="kpi" data-fsev="${k || ''}" style="--kc:${cor}"><div class="l">${ic} ${lb}</div><div class="big"><b>${val}</b></div><div class="s">${sub}</div></div>`;
    $('fKpis').innerHTML = kp('var(--c-late)', '🔴', 'Críticas', n('critica'), 'check-in antes da hora, descarga antes da chegada', 'critica') + kp('var(--c-trans)', '🟠', 'Altas', n('alta'), 'lacre, deslacre, descarga e saída fora de ordem', 'alta') + kp('var(--c-patio)', '🟡', 'Médias', n('media'), 'saída duplicada, descarga longa, cadastro', 'media') + kp('var(--c-desc)', '🚚', 'Viagens com falha', viagens, `de ${fmtN(total)} no escopo (${total ? Math.round((viagens / total) * 100) : 0}%)`, '');
    const grupos = ['Todas', ...new Set(base.map((f) => f.grupo))];
    $('fFilt').innerHTML = grupos.map((g) => `<button class="fc ${F.grupo === g ? 'on' : ''}" data-fgrupo="${esc(g)}">${esc(g)}${g === 'Todas' ? '' : ' ' + base.filter((f) => f.grupo === g).length}</button>`).join('') + (F.sev !== 'Todas' ? `<button class="fc on" data-fsev="Todas">Gravidade: ${FSEV[F.sev][0]} ✕</button>` : '');
    if (!lista.length) { $('vFalha').innerHTML = `<p class="empty">${base.length ? 'Nenhuma falha neste filtro.' : 'Nenhuma falha operacional detectada nas viagens do escopo. 👏'}</p>`; }
    else {
      $('vFalha').innerHTML = `<div class="tw"><table class="ft"><thead><tr><th>Gravidade</th><th>Viagem</th><th>Falha</th><th>O que aconteceu</th><th>Quem</th><th>Placa</th><th>Origem</th></tr></thead><tbody>${lista.slice(0, 400).map((f) => `<tr><td><span class="sv" style="--sc:${FSEV[f.sev][1]}">${FSEV[f.sev][0]}</span></td><td><button class="chip" data-open="${esc(f.id)}">${esc(f.it.name || f.id)} <small>${esc(String(f.id).slice(-6))}</small></button></td><td><b>${esc(f.nome)}</b><small class="gp">${esc(f.grupo)}</small></td><td>${esc(f.detalhe)}</td><td>${esc(f.quem || '—')}</td><td>${esc(f.it.plate || '—')}</td><td>${esc(f.it.origin || '—')}</td></tr>`).join('')}</tbody></table></div>${lista.length > 400 ? `<p class="empty">Mostrando 400 de ${lista.length}. Todas saem na planilha (aba Falha operacional).</p>` : ''}`;
    }
    const rank = (f) => { const m = {}; base.forEach((x) => { const k = f(x); if (!k) return; (m[k] = m[k] || { n: 0, c: 0, ids: new Set() }); m[k].n++; if (x.sev === 'critica') m[k].c++; m[k].ids.add(x.id); }); return Object.entries(m).sort((a, b) => b[1].c - a[1].c || b[1].n - a[1].n).slice(0, 8); };
    const box = (tt, l) => `<section class="card"><div class="ch"><h2>${tt}</h2></div>${l.length ? `<table class="ft"><tbody>${l.map(([k, o]) => `<tr><td>${esc(k)}</td><td class="r"><b>${o.n}</b> falha${o.n > 1 ? 's' : ''}${o.c ? ` · <span style="color:var(--c-late)">${o.c} crítica${o.c > 1 ? 's' : ''}</span>` : ''}</td><td class="r">${o.ids.size} viagem${o.ids.size > 1 ? 's' : ''}</td></tr>`).join('')}</tbody></table>` : '<p class="empty">—</p>'}</section>`;
    $('fRank').innerHTML = box('Por tipo de falha', rank((f) => f.nome)) + box('Motoristas com mais falhas de check-in', rank((f) => (f.grupo === 'Check-in' && f.it.driver) || '')) + box('Origens com mais falhas', rank((f) => f.it.origin));
  };

  // ---------- qualidade dos dados ----------
  const norm = (m) => m.replace(/^(.*?): .*$/, '$1').replace(/\b(Placa|placa) [A-Z0-9]{6,8}/g, '$1 …').replace(/[+−-]?\d[\d.,]*(h\d+|min)?/g, '…');
  V.qual = function () {
    const l = H().ts(), groups = {};
    let err = 0, warn = 0, info = 0;
    for (const t of l) for (const c of t.checks) {
      const k = c.sev + '|' + norm(c.m), o = groups[k] || (groups[k] = { sev: c.sev, m: norm(c.m), ex: c.m, trips: [] });
      o.trips.push(t); if (c.sev === 'err') err++; else if (c.sev === 'warn') warn++; else info++;
    }
    const comProb = l.filter((t) => t.checks.some((c) => c.sev !== 'info')).length;
    const kp = (cor, ic, lb, v, sub) => `<div class="kpi" style="--kc:${cor}"><div class="l">${ic} ${lb}</div><div class="big"><b>${v}</b></div><div class="s">${sub}</div></div>`;
    $('qKpis').innerHTML = kp('var(--c-late)', '⛔', 'Erros', err, 'dados contraditórios') + kp('var(--c-trans)', '⚠️', 'Avisos', warn, 'dados incompletos ou suspeitos') + kp('var(--c-patio)', 'ℹ️', 'Informativos', info, 'diferenças a observar') + kp('var(--c-desc)', '✔', 'Viagens sem problemas', l.length - comProb, `${pc(pct1(l.length - comProb, l.length))} das ${l.length}`);
    const ord = { err: 0, warn: 1, info: 2 }, ic = { err: '⛔', warn: '⚠️', info: 'ℹ️' };
    const rows = Object.values(groups).sort((a, b) => ord[a.sev] - ord[b.sev] || b.trips.length - a.trips.length);
    const cm = (S.stats && S.stats.canceladasMov) || [];
    const cmHtml = cm.length ? `<div class="qg warn"><div class="qh"><span>⚠️</span><b>Canceladas no JMS que tinham movimento (saída, lacre ou volume bipado). Não entram nos números; confirme se foram reemitidas</b><em>${pl(cm.length, 'viagem', 'viagens')}</em></div><div class="qv">${cm.map((c) => `<span class="chip">${esc(c.name)} · ${esc(c.id)} · ${fmtN(c.qtd)} pacotes${c.saiu ? ' · já saiu' : ''}</span>`).join('')}</div></div>` : '';
    $('vQual').innerHTML = cmHtml + (rows.length ? rows.map((g) => `<div class="qg ${g.sev}"><div class="qh"><span>${ic[g.sev]}</span><b>${esc(g.trips.length === 1 ? g.ex : g.m)}</b><em>${pl(g.trips.length, 'viagem', 'viagens')}</em></div><div class="qv">${g.trips.slice(0, 40).map((t) => `<button class="chip" data-open="${esc(t.id)}" title="${esc(t.checks.filter((c) => norm(c.m) === g.m).map((c) => c.m).join(' · '))}">${esc(t.name)} <small>${esc(t.id.slice(-6))}</small></button>`).join('')}${g.trips.length > 40 ? `<small>+${g.trips.length - 40}</small>` : ''}</div></div>`).join('') : '<p class="empty">Nenhuma inconsistência encontrada nos dados do período. 👏</p>');
  };

  // ---------- histórico ----------
  const HKEY = 'hist';
  V.save = async function () {
    if (!S.A || S.demo || !S.A.trips.length) return;
    const a = S.A, s = a.scopes.DIA;
    const cur = (await root.U.store.get([HKEY]))[HKEY] || {};
    const tt = {}; ['T1', 'T2', 'T3'].forEach((k) => { const x = a.scopes[k]; tt[k] = { n: x.n, vol: x.vol, pd: x.pctDesc, pp: x.comDado ? x.pontProj : null }; });
    cur[S.day + '|' + S.cfg.baseSimple] = { day: S.day, base: S.cfg.baseSimple, n: s.n, vol: s.vol, desc: s.desc, pd: s.pctDesc, pp: s.comDado ? s.pontProj : null, pr: s.chegComDado ? s.pontReal : null, am: s.atrasoMedio, risco: s.emRisco.n, at: new Date().toISOString(), tt };
    const keys = Object.keys(cur).sort().slice(-90);
    const out = {}; keys.forEach((k) => { out[k] = cur[k]; });
    await root.U.store.set({ [HKEY]: out });
  };
  function fakeHist() {
    const out = []; const base = S.day;
    for (let i = 1; i <= 6; i++) { const d = root.U.addDays(base, -i), r = 0.8 + ((i * 37) % 30) / 100; out.push({ day: d, base: 'CGE', n: Math.round(70 * r), vol: Math.round(130000 * r), desc: Math.round(130000 * r), pd: 100, pp: Math.round(62 + ((i * 17) % 30)), pr: Math.round(60 + ((i * 13) % 30)), am: 60 + i * 9, risco: 0, tt: {} }); }
    return out;
  }
  V.hist = async function () {
    const cur = S.demo ? fakeHist() : Object.values(((await root.U.store.get([HKEY]))[HKEY]) || {});
    const rows = cur.sort((a, b) => (a.day < b.day ? 1 : -1));
    if (!rows.length) { $('vHist').innerHTML = '<p class="empty">Ainda não há dias gravados. Cada atualização do painel grava o resumo do dia consultado.</p>'; return; }
    const mxv = Math.max(1, ...rows.map((r) => r.vol));
    const wd = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
    const dd = (d) => { const [y, m, dd2] = d.split('-').map(Number); return `${wd[new Date(Date.UTC(y, m - 1, dd2)).getUTCDay()]} ${p2(dd2)}/${p2(m)}`; };
    const pcl = (v) => (v == null ? '—' : v >= 90 ? 'ok' : v >= 70 ? 'mid' : 'bad');
    const desc = rows.slice().reverse().slice(-14);
    const w = 100 / Math.max(desc.length, 1);
    const svgBars = `<svg viewBox="0 0 ${Math.max(desc.length, 6) * 64} 130" class="hbars" role="img" aria-label="Volume por dia">${desc.map((r, i) => { const h = (r.vol / mxv) * 86; const pp = r.pp == null ? 0 : (r.pp / 100) * 86; return `<g><rect x="${i * 64 + 8}" y="${100 - h}" width="48" height="${h}" rx="4" fill="var(--c-patio)" opacity=".28"/><rect x="${i * 64 + 20}" y="${100 - pp}" width="24" height="${pp}" rx="3" fill="var(--c-desc)"/><text x="${i * 64 + 32}" y="118" text-anchor="middle" font-size="11" fill="var(--muted)">${dd(r.day).slice(-5)}</text></g>`; }).join('')}</svg>`;
    $('vHist').innerHTML = `<div class="hleg"><span><i class="dot" style="background:var(--c-patio);opacity:.4"></i>volume do dia</span><span><i class="dot" style="background:var(--c-desc)"></i>pontualidade projetada</span></div>${svgBars}
      <div class="twrap"><table class="stt"><tr><th>Dia</th><th class="r">Viagens</th><th class="r">Pacotes</th><th class="r">Descarregado</th><th class="r">Pontualidade proj.</th><th class="r">Pontualidade real</th><th class="r">Atraso médio</th><th class="r">Em risco</th><th>Turnos (pacotes · pont.)</th></tr>
      ${rows.map((r) => `<tr class="clk" data-day="${r.day}"><td><b>${dd(r.day)}</b> <small>${r.day.slice(0, 4)}</small></td><td class="r">${r.n}</td><td class="r">${fmtN(r.vol)}</td><td class="r">${pc(r.pd)}</td><td class="r"><span class="pp ${pcl(r.pp)}">${r.pp == null ? '—' : pc(r.pp)}</span></td><td class="r">${r.pr == null ? '—' : pc(r.pr)}</td><td class="r">${r.am ? dur(r.am) : '—'}</td><td class="r">${r.risco || '—'}</td><td><small>${['T1', 'T2', 'T3'].map((k) => (r.tt && r.tt[k] ? `${k} ${fmtN(r.tt[k].vol)}${r.tt[k].pp != null ? ' · ' + pc(r.tt[k].pp) : ''}` : '')).filter(Boolean).join(' &nbsp;|&nbsp; ') || '—'}</small></td></tr>`).join('')}</table></div>`;
  };

  V.measure = function () { const t = document.querySelector('.top'); if (t) document.documentElement.style.setProperty('--htop', t.offsetHeight + 'px'); };
  V.bind = function () {
    V.measure(); window.addEventListener('resize', V.measure);
    $('vFalha') && document.addEventListener('click', (e) => { const g = e.target.closest('[data-fgrupo]'); if (g) { V.fFiltro.grupo = g.dataset.fgrupo; V.falha(); return; } const k = e.target.closest('#fKpis [data-fsev], #fFilt [data-fsev]'); if (k && k.dataset.fsev !== undefined && V.view === 'falha') { V.fFiltro.sev = k.dataset.fsev && V.fFiltro.sev !== k.dataset.fsev ? k.dataset.fsev : 'Todas'; V.falha(); } });
    $('tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-t]'); if (b) V.show(b.dataset.t); });
    $('vHist').addEventListener('click', (e) => { const r = e.target.closest('tr[data-day]'); if (!r || S.demo) return; S.day = r.dataset.day; $('day').value = S.day; V.show('op'); root.UI.h.refresh(); });
  };
  root.VIEWS = V;
})(typeof globalThis !== 'undefined' ? globalThis : this);
