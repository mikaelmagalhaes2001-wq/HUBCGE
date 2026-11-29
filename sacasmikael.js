'use strict';
/* VISÃO MIKAEL: os quadros no modelo pedido pelo usuário. Contas puras (testáveis no Node) e desenho em HTML/SVG.
   Linhas de entrada: {dia, h, turno, dest, chip, obrig}. Só entram as sacas para unidades autorizadas (obrig).
   Dia alvo = sempre o dia anterior. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(); else root.SACASMIKAEL = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const META = 0.95;
  const TURNOS = [{ id: 'T1', cor: '#E2A100' }, { id: 'T2', cor: '#EC6A32' }, { id: 'T3', cor: '#7C4FD0' }];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
  const nf = n => Number(n || 0).toLocaleString('pt-BR');
  const dm = d => d.slice(8, 10) + '/' + d.slice(5, 7);
  const naMeta = p => p !== null && p >= META - 1e-12;
  /** porcentagem com N casas, sem nunca fazer um número parecer na meta (ou 100%) quando não está */
  function num(p, casas) {
    if (p === null || p === undefined) return '—';
    const f = Math.pow(10, casas), alto = p * 100; let v = Math.round(alto * f) / f;
    if ((v >= META * 100 && !naMeta(p)) || (v >= 100 && p < 1)) v = Math.floor(alto * f) / f;
    return v.toFixed(casas).replace('.', ',');
  }
  const pc = (p, c) => (p === null || p === undefined ? '—' : num(p, c) + '%');

  function soma(l) { const total = l.length, chip = l.reduce((s, x) => s + (x.chip ? 1 : 0), 0); return { total, chip, rafia: total - chip, pct: total ? chip / total : null }; }
  function ofensores(l) {
    const m = new Map(); for (const x of l) { let o = m.get(x.dest); if (!o) m.set(x.dest, o = []); o.push(x); }
    return Array.from(m, ([dest, v]) => Object.assign({ dest }, soma(v))).sort((a, b) => a.pct - b.pct || b.rafia - a.rafia || b.total - a.total || a.dest.localeCompare(b.dest)).slice(0, 10);
  }
  /** dias = [{dia, linhas|null}] do dia 01 até o dia alvo */
  function calcular(dias, alvo) {
    const tudo = [];
    const porDia = dias.map(d => { const l = d.linhas ? d.linhas.filter(x => x.obrig) : null; if (l) for (const x of l) tudo.push(x); return Object.assign({ dia: d.dia, lido: !!l }, soma(l || [])); });
    const geral = soma(tudo), comSaca = porDia.filter(d => d.total);
    const raf = new Map(); for (const x of tudo) if (!x.chip) raf.set(x.dest, (raf.get(x.dest) || 0) + 1);
    const topRafia = Array.from(raf, ([dest, n]) => ({ dest, n, parte: n / geral.rafia })).sort((a, b) => b.n - a.n || a.dest.localeCompare(b.dest)).slice(0, 10);
    const horas = l => Array.from({ length: 24 }, (_, h) => Object.assign({ h }, soma(l.filter(x => x.h === h))));
    const doDia = tudo.filter(x => x.dia === alvo);
    return { alvo, porDia, geral, diasNaMeta: comSaca.filter(d => naMeta(d.pct)).length, diasComSaca: comSaca.length, topRafia, horasMes: horas(tudo),
      faltam: porDia.filter((d, i) => !d.lido || dias[i].incompleto).map(d => d.dia),
      dia: Object.assign(soma(doDia), { horas: horas(doDia), turnos: TURNOS.map(t => Object.assign({ id: t.id }, soma(doDia.filter(x => x.turno === t.id)))), ofensores: ofensores(doDia),
        porTurno: TURNOS.map(t => ({ id: t.id, cor: t.cor, lista: ofensores(doDia.filter(x => x.turno === t.id)) })) }) };
  }

  /* ---------- quadro 1: geral, dia a dia ---------- */
  const tx = (x, y, t, cls, anc) => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" class="${cls || ''}" text-anchor="${anc || 'middle'}">${t}</text>`;
  const ln = (x1, y1, x2, y2, cls) => `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" class="${cls}"/>`;
  function linhaDiaria(M) {
    const W = 1500, H = 330, E = 66, D = 6, T = 14, B = H - 32;
    const vals = M.porDia.filter(d => d.pct !== null).map(d => d.pct * 100);
    const min = Math.min(80, Math.floor((Math.min(100, ...vals) - 2) / 5) * 5), max = 104;
    const passo = (W - E - D) / M.porDia.length, X = i => E + passo * (i + 0.5), Y = v => B - (v - min) / (max - min) * (B - T);
    const salto = Math.max(5, Math.ceil((100 - min) / 8 / 5) * 5);
    let s = '';
    for (let v = 100; v >= min; v -= salto) s += ln(E, Y(v), W - D, Y(v), 'grade') + ln(E - 6, Y(v), E, Y(v), 'eixo') + tx(E - 12, Y(v) + 5, v + '%', 'tick', 'end');
    s += ln(E, T - 8, E, B, 'eixo') + ln(E, B, W - D, B, 'eixo') + ln(E, Y(95), W - D, Y(95), 'meta') + tx(W - D - 8, B - 12, 'meta 95% (tracejado)', 'rot forte', 'end');
    const pts = M.porDia.map((d, i) => (d.pct === null ? null : [X(i), Y(d.pct * 100)]));
    let caminho = '', solto = true; for (const p of pts) { if (!p) { solto = true; continue; } caminho += (solto ? 'M' : 'L') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); solto = false; }
    s += `<path d="${caminho}" class="traco"/>`;
    M.porDia.forEach((d, i) => {
      s += ln(X(i), B, X(i), B + 6, 'eixo') + tx(X(i), B + 24, dm(d.dia), 'tick');
      if (d.pct === null) return;
      const ok = naMeta(d.pct), [x, y] = pts[i];
      s += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="6.5" class="${ok ? 'pok' : 'pno'}"><title>${dm(d.dia)}: ${pc(d.pct, 2)} · ${nf(d.chip)} com chip, ${nf(d.rafia)} ráfia</title></circle>` + tx(x, ok ? y - 13 : y + 27, num(d.pct, 1), 'val');
    });
    return `<svg viewBox="0 0 ${W} ${H}" class="mk-linha" role="img" aria-label="Percentual de chip por dia">${s}</svg>`;
  }
  function barrasRafia(M) {
    if (!M.topRafia.length) return '<p class="mk-nada">Nenhuma ráfia no período.</p>';
    const W = 560, lin = 27, H = M.topRafia.length * lin + 8, E = 150, mx = M.topRafia[0].parte;
    let s = ln(E, 0, E, H, 'eixo');
    M.topRafia.forEach((r, i) => { const y = 6 + i * lin, w = Math.max(3, (W - E - 70) * r.parte / mx); s += tx(E - 12, y + 16, esc(r.dest), 'cat', 'end') + ln(E - 5, y + 11, E, y + 11, 'eixo') + `<rect x="${E}" y="${y}" width="${w.toFixed(1)}" height="21" class="barra"><title>${esc(r.dest)}: ${nf(r.n)} ráfia(s)</title></rect>` + tx(E + w + 7, y + 16, pc(r.parte, 1), 'val', 'start'); });
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Top 10 destinos em ráfias">${s}</svg>`;
  }
  function barrasHora(M) {
    const W = 560, H = 290, B = H - 24, T = 18, passo = (W - 20) / 24, mx = Math.max(0.01, ...M.horasMes.map(x => (x.total ? x.rafia / x.total : 0)));
    let s = ln(2, B, W - 2, B, 'eixo');
    M.horasMes.forEach((x, i) => { const v = x.total ? x.rafia / x.total : null, cx = 10 + passo * (i + 0.5), a = v ? Math.max(2, (B - T) * v / mx) : 0; s += (a ? `<rect x="${(cx - 7.5).toFixed(1)}" y="${(B - a).toFixed(1)}" width="15" height="${a.toFixed(1)}" class="barra"><title>${i}h: ${nf(x.rafia)} ráfia(s) em ${nf(x.total)} sacas</title></rect>` : '') + (v === null ? '' : tx(cx, B - a - 5, Math.round(v * 100) + '%', 'mini')) + ln(cx, B, cx, B + 4, 'eixo') + tx(cx, B + 18, String(i), 'tick peq'); });
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Percentual de ráfia por hora de ensacamento">${s}</svg>`;
  }
  const selo = p => (p === null ? '<span class="mk-st vz">sem sacas</span>' : naMeta(p) ? '<span class="mk-st ok">✔ meta</span>' : '<span class="mk-st no">✖ abaixo</span>');
  const fundo = p => (p === null ? '' : naMeta(p) ? 'ok' : 'no');
  function quadroGeral(M) {
    const g = M.geral, dentro = naMeta(g.pct);
    const linhas = M.porDia.map(d => `<tr><td class="d">${dm(d.dia)}</td>${d.lido ? `<td class="c ${fundo(d.pct)}">${pc(d.pct, 1)}</td><td>${d.pct === null ? '—' : pc(1 - d.pct, 1)}</td><td>${selo(d.pct)}</td>` : '<td colspan="3">não lido</td>'}</tr>`).join('');
    return `<section class="mk mk1">
      <h2>Geral (todos os turnos) | sacas com chip nas unidades obrigatórias, dia a dia</h2>
      <div class="mk-kpis"><div class="${fundo(g.pct)}"><span>% chip geral</span><b>${pc(g.pct, 2)}</b></div><div><span>Dias dentro da meta</span><b>${M.diasNaMeta} de ${M.diasComSaca}</b></div><div><span>% rafia</span><b>${g.pct === null ? '—' : pc(1 - g.pct, 2)}</b></div></div>
      <h4>Assertividade diária geral · verde = dentro da meta, azul = abaixo</h4>
      ${linhaDiaria(M)}
      <div class="mk-baixo">
        <div><h4>Quadro dia a dia – Geral (todos os turnos)</h4>
          <table class="mk-tab"><thead><tr><th>Dia</th><th>% chip</th><th>% rafia</th><th>Status</th></tr></thead><tbody>${linhas}</tbody>
          <tfoot><tr><td>TOTAL</td><td>${pc(g.pct, 2)}</td><td>${g.pct === null ? '—' : pc(1 - g.pct, 2)}</td><td>${M.diasNaMeta} de ${M.diasComSaca} dias</td></tr></tfoot></table></div>
        <div class="mk-lado"><div><h4>Top 10 destinos · % das rafias</h4>${barrasRafia(M)}</div><div><h4>% de rafia por hora de ensacamento</h4>${barrasHora(M)}</div></div>
      </div>
    </section>`;
  }

  /* ---------- quadro 2: o dia alvo, hora a hora ---------- */
  function quadroHora(M) {
    const d = M.dia, W = 1500, H = 430, E = 70, T = 12, B = H - 50;
    const vals = d.horas.filter(x => x.pct !== null).map(x => x.pct * 100);
    const menor = Math.min(100, ...vals), base = menor >= 40 ? 35 : 0, max = 110;
    const passo = (W - E - 90) / 24, X = i => E + 45 + passo * (i + 0.5), Y = v => B - (v - base) / (max - base) * (B - T);
    let s = ln(E, T, E, B, 'eixo') + ln(E, B, W - 6, B, 'eixo');
    for (let v = base === 0 ? 0 : 40; v <= 110; v += 10) s += ln(E - 6, Y(v), E, Y(v), 'eixo') + tx(E - 12, Y(v) + 6, v + '%', 'tick', 'end');
    d.horas.forEach((x, i) => {
      const cx = X(i), larg = passo * 0.72, turno = i >= 6 && i < 14 ? TURNOS[0] : i >= 14 && i < 22 ? TURNOS[1] : TURNOS[2];
      if (x.pct === null) s += tx(cx, Y(base) - 58, 'sem', 'semsaca') + tx(cx, Y(base) - 42, 'sacas', 'semsaca');
      else { const topo = Y(Math.max(base, x.pct * 100)); s += `<rect x="${(cx - larg / 2).toFixed(1)}" y="${topo.toFixed(1)}" width="${larg.toFixed(1)}" height="${Math.max(2, B - topo).toFixed(1)}" class="${naMeta(x.pct) ? 'hok' : 'hno'}"><title>${i}h: ${nf(x.chip)} com chip, ${nf(x.rafia)} ráfia</title></rect>` + tx(cx, topo - 7, (x.pct === 1 ? '100' : num(x.pct, 0)) + '%', 'val'); }
      s += `<rect x="${(cx - passo * 0.41).toFixed(1)}" y="${B - 16}" width="${(passo * 0.82).toFixed(1)}" height="16" fill="${turno.cor}"/>` + ln(cx, B, cx, B + 6, 'eixo') + tx(cx, B + 28, i + 'h', 'tick');
    });
    s += `<line x1="${E}" y1="${Y(95)}" x2="${W - 6}" y2="${Y(95)}" class="meta"/>`;
    return `<section class="mk mk2">
      <h2>${dm(M.alvo)} · hora a hora · ${pc(d.pct, 2)} de chip &nbsp;|&nbsp; ${d.turnos.map(t => `${t.id} ${pc(t.pct, 1)}`).join('&nbsp; ')}</h2>
      <svg viewBox="0 0 ${W} ${H}" class="mk-hora" role="img" aria-label="Percentual de chip hora a hora">${s}</svg>
      <p class="mk-rodape">Barra verde = na meta (95%) · vermelha = abaixo · faixa inferior: amarelo T1, laranja T2, roxo T3${base ? ' · eixo a partir de ' + base + '%' : ''}</p>
    </section>`;
  }

  /* ---------- quadro 3: bases ofensoras (o que enviamos errado) ---------- */
  function graficoOfensores(L) {
    if (!L.length) return '';
    const menor = Math.min(...L.map(o => o.pct * 100)), ini = menor >= 50 ? 50 : 0, W = 620, lin = 25, topo = 50, H = topo + L.length * lin + 8, E = 140, X = v => E + (W - E - 24) * (v - ini) / (100 - ini);
    let s = tx(W / 2, 17, '10 destinos com menor % de chip', 'tit');
    for (let v = ini; v <= 100; v += ini ? 5 : 10) s += ln(X(v), topo - 6, X(v), H - 6, 'grade') + tx(X(v), topo - 11, v + '%', 'tick peq');
    s += ln(E, topo - 6, E, H - 6, 'eixo');
    L.forEach((o, i) => { const y = topo + i * lin; s += tx(E - 10, y + 15, esc(o.dest), 'cat', 'end') + `<rect x="${E}" y="${y + 2}" width="${Math.max(2, X(o.pct * 100) - E).toFixed(1)}" height="17" class="hof"><title>${esc(o.dest)}: ${pc(o.pct, 2)} · ${nf(o.rafia)} ráfia em ${nf(o.total)}</title></rect>`; });
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="10 destinos com menor percentual de chip">${s}</svg>`;
  }
  const linhaOf = (o, comNumero, i) => `<tr title="${nf(o.rafia)} ráfia em ${nf(o.total)} sacas">${comNumero ? `<td class="n">${i + 1}</td>` : ''}<td class="d">${esc(o.dest)}</td><td class="c ${fundo(o.pct)}">${pc(o.pct, 1)}</td><td>${selo(o.pct)}</td></tr>`;
  function quadroOfensores(M) {
    const L = M.dia.ofensores, vazio = c => `<tr><td colspan="${c}">Sem sacas neste ${c === 4 ? 'dia' : 'turno'}.</td></tr>`;
    return `<section class="mk mk3">
      <h3 class="mk-faixa">Maiores ofensores: quanto menor o % de chip, maior a ofensa (dia ${dm(M.alvo)}, todos os turnos)</h3>
      <div class="mk-ofdia"><table class="mk-of"><thead><tr><th>#</th><th>Destino</th><th>% chip</th><th>Status</th></tr></thead><tbody>${L.map((o, i) => linhaOf(o, true, i)).join('') || vazio(4)}</tbody></table><div class="mk-ofgraf">${graficoOfensores(L)}</div></div>
      <h3 class="mk-faixa">Maiores ofensores por turno (menor % de chip) · dia ${dm(M.alvo)}</h3>
      <div class="mk-turnos">${M.dia.porTurno.map(t => `<table class="mk-of" style="--t:${t.cor}"><thead><tr class="tn"><th colspan="3">${t.id}</th></tr><tr><th>Destino</th><th>% chip</th><th>Status</th></tr></thead><tbody>${t.lista.map(o => linhaOf(o, false)).join('') || vazio(3)}</tbody></table>`).join('')}</div>
    </section>`;
  }
  const quadros = M => quadroGeral(M) + quadroHora(M) + quadroOfensores(M);
  return { META, TURNOS, num, pc, calcular, quadros };
});
