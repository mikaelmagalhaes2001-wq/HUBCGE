// Relatório completo para o bot do Feishu (webhook de grupo): cartões interativos com todos os indicadores,
// frota, turnos, previsões por hora e veículo a veículo. Divide em várias mensagens respeitando o limite do Feishu.
(function (root) {
  const { $, fmtN, pc, pct1, hhmm, ddhh, dur, span, hm, dm, p2, parseTs, store, MIN } = root.U;
  const D = root.D, S = D.S;
  const H = () => root.UI.h;

  const DEFAULT = { url: 'https://open.feishu.cn/open-apis/bot/v2/hook/8b016a3b-ebd9-484a-ae68-6a8442e537bc', secret: '', keyword: '' };
  const SECOES = [['status', '📊 Status dos veículos (texto simples: finalizado, recebendo, atrasado, viajando…)'], ['painel', '⭐ Previsão de chegada — distância, previsto × planejado'], ['resumo', 'Resumo geral e indicadores'], ['turnos', 'Análise detalhada turno a turno (T1, T2, T3)']];
  const FS = { simple: false, sentIds: new Set(), cfg: { ...DEFAULT, auto: 0, sel: { status: true, painel: true, resumo: false, turnos: false } }, busy: false, nextAt: 0, lastAt: null };
  let LIM = 12000;
  const MAX_BYTES = 15500, MAX_EL = 45;
  const enc = new TextEncoder();
  const bytes = (o) => { const j = JSON.stringify(o); return Math.max(enc.encode(j).length, j.replace(/[^\x00-\x7f]/g, (c) => '\\u' + '0000'.slice(c.charCodeAt(0).toString(16).length) + c.charCodeAt(0).toString(16)).length); };

  // ---------- helpers de texto (lark_md) ----------
  const cl = (s) => String(s == null ? '' : s).replace(/[*`<>\[\]]/g, '').replace(/\s+/g, ' ').trim();
  const b = (s) => `**${cl(s)}**`;
  const red = (s) => `<font color='red'>${s}</font>`, grn = (s) => `<font color='green'>${s}</font>`, gry = (s) => `<font color='grey'>${s}</font>`;
  const N = (n) => fmtN(Math.round(n || 0));
  const pl = (n, a, c) => `${N(n)} ${n === 1 ? a : c}`;
  const md = (c) => ({ tag: 'div', text: { tag: 'lark_md', content: c } });
  const fields = (arr) => ({ tag: 'div', fields: arr.map(([k, v]) => ({ is_short: true, text: { tag: 'lark_md', content: `${b(k)}\n${v}` } })) });
  const hr = () => ({ tag: 'hr' });
  const note = (t) => ({ tag: 'note', elements: [{ tag: 'plain_text', content: t }] });
  function card(title, template, elements) {
    const kw = FS.cfg.keyword ? ` [${FS.cfg.keyword}]` : '';
    return { msg_type: 'interactive', card: { config: { wide_screen_mode: true }, header: { title: { tag: 'plain_text', content: title + kw }, template }, elements } };
  }
  const LBL = (s) => ({ DESCARREGANDO: 'descarregando', 'NO PATIO': 'no pátio', 'EM TRANSITO': 'em trânsito', 'SEM CARREGAMENTO': 'sem carga', CARREGADA: 'carregada', DESCARREGADO: 'descarregado' }[s] || String(s).toLowerCase());
  const delayTag = (t) => (t.delay === null ? gry('sem dado') : t.noPrazo ? grn(t.delay <= 0 ? 'no prazo (' + dur(t.delay) + ')' : 'no prazo (' + dur(t.delay) + ')') : red('atraso ' + dur(t.delay)));
  const eta = (t) => H().etaTxt(t);
  const cnt = (t) => H().countdown(t);

  // ---------- consolidados ----------
  function dados() {
    const A = S.A, l = A.trips, S0 = A.scopes.DIA, now = D.now();
    const g = { DESC: [], DESCG: [], PATIO: [], TRANS: [], CARREGADA: [], SEM: [] };
    for (const t of l) g[t.grp === 'CARGA' ? (t.status === 'CARREGADA' ? 'CARREGADA' : 'SEM') : t.grp].push(t);
    const sv = (a) => a.reduce((s, t) => s + t.vol, 0);
    const pend = l.filter((t) => !t.chegou).sort((a, b) => a.x.eta.when - b.x.eta.when);
    const conta = (k) => (root.carteiraDoPainel ? root.carteiraDoPainel(k) : null); // a mesma conta dos cartões (null enquanto o JMS é lido)
    return { A, l, S0, now, g, sv, pend, prox: pend[0], fim: pend.length ? pend[pend.length - 1] : null, conta, C: conta('DIA') };
  }
  const whereOne = (t) => cl(H().whereText(t));

  // ---------- mensagem de texto: status dos veículos ----------
  // Cada veículo cai em UMA categoria (as categorias somam o total). "Aguardando há mais de 1 hora" é um recorte dos aguardando.
  //   FINALIZADO = descarga encerrada (com diferença = terminou parando com pedidos sem bipe) · RECEBENDO = deslacrado, descarga em andamento · AGUARDANDO = no pátio sem deslacre
  //   ATRASADO = ainda não chegou e a previsão passa da tolerância · VIAJANDO = em trânsito · CARREGANDO = estado 2 do JMS
  //   PLANEJADO = estado 0 · PROGRAMADO = estado 1 (os dois últimos só quando ainda não saíram)
  function statusVeiculos(d) {
    const { l, now } = d, tol = d.A.tol;
    const c = { FINALIZADO: 0, FINALIZADO_DIF: 0, RECEBENDO: 0, ATRASADO: 0, AGUARDANDO: 0, VIAJANDO: 0, PLANEJADO: 0, CARREGANDO: 0, PROGRAMADO: 0, AGUARDANDO_1H: 0, vol: 0, atrasadaDiaAnterior: 0 };
    for (const t of l) {
      c.vol += t.vol || 0;
      if (t.status === 'DESCARREGADO') { c.FINALIZADO++; if (t.dx && t.dx.comDiferenca) c.FINALIZADO_DIF++; }
      else if (t.status === 'DESCARREGANDO') c.RECEBENDO++;
      else if (t.status === 'NO PATIO') {
        if (t.unlock) c.RECEBENDO++;
        else { c.AGUARDANDO++; const a = parseTs(t.aarr); if (a && (now - a) / MIN > 60) c.AGUARDANDO_1H++; }
      } else if (t.noPrazo === false && t.delay != null && t.delay > tol) c.ATRASADO++;
      else if (t.status === 'EM TRANSITO') c.VIAJANDO++;
      else if (Number(t.state) === 2) c.CARREGANDO++;
      else if (Number(t.state) === 1) c.PROGRAMADO++;
      else if (Number(t.state) === 0) c.PLANEJADO++;
      else if (t.status === 'CARREGADA') c.CARREGANDO++;
      else c.PLANEJADO++;
      if (t.carry) c.atrasadaDiaAnterior++;
    }
    c.total = l.length; return c;
  }
  FS.statusVeiculos = statusVeiculos;
  function textoStatus(d) {
    const c = statusVeiculos(d), now = d.now, kw = FS.cfg.keyword ? ` [${FS.cfg.keyword}]` : '';
    const dia = S.day.split('-').reverse().join('/');
    const linhas = [
      `📊 STATUS DOS VEÍCULOS — ${dia} | ${hm(now)}${kw}`,
      '🚛 STATUS DOS VEÍCULOS',
      `* 🚚 TOTAL DE VEÍCULOS: ${c.total}`,
      `* ✅ FINALIZADO: ${c.FINALIZADO}${c.FINALIZADO_DIF ? ' (' + c.FINALIZADO_DIF + ' com diferença)' : ''}`,
      `* 📥 RECEBENDO: ${c.RECEBENDO}`,
      `* 🔴 ATRASADO: ${c.ATRASADO}`,
      `* ⏳ AGUARDANDO: ${c.AGUARDANDO}`,
      `* 🚛 VIAJANDO: ${c.VIAJANDO}`,
      `* 🟪 PLANEJADO: ${c.PLANEJADO}`,
      `* 📦 CARREGANDO: ${c.CARREGANDO}`,
      `* 📅 PROGRAMADO: ${c.PROGRAMADO}`,
      `* ⚠️ AGUARDANDO HÁ MAIS DE 1 HORA: ${c.AGUARDANDO_1H}`,
      '📦 VOLUMETRIA GERAL',
      `* 📦 QUANTIDADE PREVISTA: ${N(d.C ? d.C.previsto : c.vol)} volumes`,
    ];
    if (d.C) linhas.push(`* ✅ DESCARREGADO (bipe a bipe): ${N(d.C.recebido)} volumes`, `* ⏳ PENDENTE: ${N(d.C.falta)} volumes`);
    const o = { msg_type: 'text', content: { text: linhas.join('\n') } };
    Object.defineProperty(o, '_ids', { value: [] });
    return o;
  }

  // ---------- cartão 1: resumo ----------
  function cardResumo(d) {
    const { A, l, S0, g, sv, pend, prox, fim, now } = d, base = cl(S.cfg.baseSimple), tol = A.tol;
    const C = d.C, pendVol = C ? C.falta : S0.vol - S0.desc, emRisco = S0.emRisco;
    const tpl = emRisco.n > 0 || (S0.comDado && S0.pontProj < 50) ? 'red' : S0.comDado && S0.pontProj < 80 ? 'orange' : 'green';
    const chL = l.filter((t) => t.chegou && t.noPrazo === false).length;
    const el = [
      md(`${b('Posição às ' + hm(now))} (Brasília) · base ${b(base)} (${cl(S.cfg.baseCode)}) · dia ${b(S.day.split('-').reverse().join('/'))}\n${C ? pl(C.veiculos, 'veículo', 'veículos') + ' · ' + b(N(C.previsto) + ' pacotes') + ' previstos = ' + N(C.recebido) + ' descarregados + ' + N(C.falta) + ' pendentes' : pl(S0.n, 'viagem', 'viagens') + ' · ' + b(N(S0.vol) + ' pacotes') + ' previstos · média ' + N(S0.n ? S0.vol / S0.n : 0) + ' por viagem'}`),
      hr(),
      fields([
        ['📦 Volume previsto', C ? `${b(N(C.previsto))} pacotes\ndescarregado + pendente` : `${b(N(S0.vol))} pacotes · ${b(N(S0.sacas))} sacas\n${pl(S0.n, 'viagem', 'viagens')}`],
        ['✅ Descarregado', C ? `${b(N(C.recebido))} pacotes · ${b(pc(pct1(C.recebido, C.previsto)))}\nbipe a bipe, todos os veículos` : `${b(N(S0.desc))} pacotes · ${b(pc(S0.pctDesc))}\n${pl(g.DESC.length, 'viagem', 'viagens')}${S0.difN ? ' · ' + red(N(S0.difVol) + ' pedidos com diferença') : ''}`],
        ['🔧 Descarregando', `${b(N(sv(g.DESCG)))} pacotes\n${pl(g.DESCG.length, 'viagem', 'viagens')} · já bipado ${N(S0.dgFeito)}`],
        ['🏁 No pátio ' + base, `${b(N(sv(g.PATIO)))} pacotes\n${pl(g.PATIO.length, 'viagem', 'viagens')} aguardando descarga`],
        ['🚚 Em trânsito', `${b(N(sv(g.TRANS)))} pacotes\n${pl(g.TRANS.length, 'viagem', 'viagens')} · ${g.TRANS.filter((t) => t.x.pos).length} com sinal`],
        ['📦 Ainda na origem', `${b(N(sv(g.CARREGADA)))} pacotes\n${pl(g.CARREGADA.length, 'viagem', 'viagens')} carregada(s) + ${g.SEM.length} sem carga`],
        ['⏳ Pendente de descarga', C ? `${b(N(C.falta))} pacotes · ${b(pc(pct1(C.falta, C.previsto)))}\n${pl(C.linhas.filter((x) => x.faltaEscopo > 0).length, 'veículo', 'veículos')}` : `${b(N(pendVol))} pacotes · ${b(pc(pct1(pendVol, S0.vol)))}\n${pl(l.filter((t) => t.status !== 'DESCARREGADO' || (t.dx && t.dx.comDiferenca)).length, 'viagem', 'viagens')}`],
        ['📈 Ritmo de chegada', `${b(S0.ritmo === null ? '—' : pc(S0.ritmo))}\n${N(Math.min(S0.chegouVol, S0.previstoAteAgora))} de ${N(S0.previstoAteAgora)} pacotes previstos até agora`],
        ['🎯 Pontualidade', `projetada ${b(S0.comDado ? pc(S0.pontProj) : '—')}\nreal ${S0.chegComDado ? pc(S0.pontReal) : '—'} (${pl(S0.chegComDado, 'chegada', 'chegadas')}) · tol. ${tol} min`],
        ['⚠️ Em risco', `${emRisco.n ? red(b(emRisco.n + (emRisco.n === 1 ? ' viagem' : ' viagens'))) : grn(b('nenhuma'))}\n${N(emRisco.vol)} pacotes · ${pc(emRisco.pct)} do volume`],
        ['⏱ Atraso médio', `${b(S0.atrasoMedio ? dur(S0.atrasoMedio) : '0min')}\n${pl(chL, 'chegada atrasada', 'chegadas atrasadas')} · ${pl(S0.atrasadas, 'atrasada no total', 'atrasadas no total')}`],
        ['🔜 Próxima chegada', prox ? `${b(eta(prox))} (${cnt(prox)})\n${cl(prox.name)} · ${N(prox.vol)} pacotes` : 'nada a chegar'],
        ['🏁 Previsão de término', fim ? `${b(eta(fim))}\núltima: ${cl(fim.name)} · ${pl(pend.length, 'viagem', 'viagens')} a chegar` : 'todas já chegaram'],
      ]),
      hr(),
      md(`${b('Situação das viagens')}\n` + [['DESC', '✅ Descarregado'], ['DESCG', '🔧 Descarregando'], ['PATIO', '🏁 No pátio'], ['TRANS', '🚚 Em trânsito'], ['CARREGADA', '📦 Carregada (na origem)'], ['SEM', '⬜ Sem carga']].map(([k, n]) => `${n} — ${b(pl(g[k].length, 'viagem', 'viagens'))} · ${k === 'SEM' ? '*' : N(sv(g[k]))} pacotes${k === 'SEM' ? '' : ' (' + pc(pct1(sv(g[k]), S0.vol)) + ')'}`).join('\n') + `\n${b('Total')} — ${pl(S0.n, 'viagem', 'viagens')} · ${N(S0.vol)} pacotes`),
      hr(),
      md(`${b('Turnos')}\n` + ['T1', 'T2', 'T3'].map((k) => { const s = A.scopes[k]; return `${b(k)} ${gry(s.janela)} — ${N(s.vol)} pacotes · ${pl(s.n, 'viagem', 'viagens')} · ${pc(s.shareVol)} do dia (ideal ${pc(s.idealPct)}, ${s.desvio > 10 ? red('+' + s.desvio + '%') : s.desvio < -10 ? '<font color=\'green\'>' + s.desvio + '%</font>' : (s.desvio > 0 ? '+' : '') + s.desvio + '%'})\n   descarregado ${pc(s.pctDesc)} · já em ${base} ${pc(s.pctChegou)} · pontual. ${s.comDado ? pc(s.pontProj) : '—'} · risco ${s.emRisco.n} (${N(s.emRisco.vol)} pacotes)`; }).join('\n')),
      note(`Atualizado ${hm(now)} · extensão Previsão JMS · previsões são estimativas`),
    ];
    return card(`📊 Recebimento ${base} · ${dm(parseTs(S.day + ' 00:00'))} · ${hm(now)}`, tpl, el);
  }

  // ---------- cartão 2: indicadores complementares ----------
  function cardComplementar(d) {
    const { A, l, S0, g, sv, now } = d, base = cl(S.cfg.baseSimple), tol = A.tol;
    // frota
    const em = g.TRANS, cs = em.filter((t) => t.x.pos), mov = cs.filter((t) => t.x.pos.vel > 5).length;
    const vels = cs.filter((t) => t.x.pos.vel != null).map((t) => t.x.pos.vel), vm = vels.length ? Math.round(vels.reduce((s, v) => s + v, 0) / vels.length) : null;
    const km = em.reduce((s, t) => s + (t.x.kmLeft || 0), 0), kmCom = cs.reduce((s, t) => s + (t.x.kmLeft || 0), 0), antigos = cs.filter((t) => t.x.stale).length;
    const frota = `${b('Frota em trânsito')}\n🚚 ${b(pl(em.length, 'veículo', 'veículos'))} · ${N(sv(em))} pacotes\n📡 com sinal ${b(cs.length + ' de ' + em.length)}${antigos ? ' (' + red(antigos + ' com sinal antigo') + ')' : ''} · em movimento ${b(mov)} · parados ${b(cs.length - mov)}\n⚡ velocidade média ${b(vm == null ? '—' : vm + ' km/h')}\n📏 distância restante ${b(N(km) + ' km')}${cs.length < em.length ? ` (${N(kmCom)} km só dos que têm sinal)` : ''}`;
    // tipos
    const tp = {}; for (const t of l) { const o = tp[t.tipo] || (tp[t.tipo] = { n: 0, vol: 0, tr: 0 }); o.n++; o.vol += t.vol; if (t.status === 'EM TRANSITO') o.tr++; }
    const tipos = `${b('Veículos por tipo')}\n` + Object.entries(tp).sort((a, c) => c[1].vol - a[1].vol).map(([n, o]) => `${b(cl(n))} — ${pl(o.n, 'veículo', 'veículos')} · ${N(o.vol)} pacotes${o.tr ? ' · ' + o.tr + ' em trânsito' : ''}`).join('\n');
    // faixas
    const BANDS = [['No prazo', (t) => t.delay !== null && t.noPrazo], ['Atraso até 1h', (t) => t.delay !== null && !t.noPrazo && t.delay <= 60], ['Atraso de 1h a 2h', (t) => t.delay > 60 && t.delay <= 120], ['Atraso acima de 2h', (t) => t.delay > 120], ['Sem dado de horário', (t) => t.delay === null]];
    const faixas = `${b('Faixas de atraso')} ${gry('(tolerância ' + tol + ' min)')}\n` + BANDS.map(([n, f]) => { const m = l.filter(f); return `${n} — ${b(pl(m.length, 'viagem', 'viagens'))} · ${N(sv(m))} pacotes · ${pc(pct1(m.length, l.length))}`; }).join('\n');
    // chegadas previstas por hora (a partir de agora)
    const H0 = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), now.getUTCHours())), buckets = {};
    let vencidas = { n: 0, vol: 0 };
    for (const t of d.pend) {
      if (t.x.eta.vencida) { vencidas.n++; vencidas.vol += t.vol; continue; }
      const k = Math.floor((t.x.eta.when - H0) / 3600e3); const o = buckets[k] || (buckets[k] = { n: 0, vol: 0 }); o.n++; o.vol += t.vol;
    }
    const prev = `${b('Chegadas previstas por hora')} ${gry('(melhor previsão de cada viagem)')}\n` + (vencidas.n ? `${red('Já deveriam ter chegado')} — ${pl(vencidas.n, 'viagem', 'viagens')} · ${N(vencidas.vol)} pacotes\n` : '') +
      (Object.keys(buckets).length ? Object.keys(buckets).map(Number).sort((a, c) => a - c).map((k) => { const h0 = new Date(H0.getTime() + k * 3600e3), o = buckets[k]; return `${p2(h0.getUTCHours())}h${k >= 24 ? ' (' + dm(h0) + ')' : root.U.dayStr(h0) !== S.day ? ' (' + dm(h0) + ')' : ''} — ${pl(o.n, 'viagem', 'viagens')} · ${b(N(o.vol))} pacotes`; }).join('\n') : 'nenhuma chegada pendente');
    // por hora planejada x real
    const hs = A.scopes.DIA.hourly.filter((h) => h.n);
    const porHora = `${b('Chegadas planejadas por hora do dia')}\n` + (hs.map((h) => `${p2(h.h)}h — ${pl(h.n, 'viagem', 'viagens')} · ${N(h.vol)} pacotes (já chegou ${N(h.chegou || 0)})`).join('\n') || '—') + `\nIdeal: ${b(N(A.totalVol / 24) + ' pacotes/h')}`;
    // origem
    const og = {};
    for (const t of l) { const o = og[t.origin || '—'] || (og[t.origin || '—'] = { n: 0, vol: 0, tr: 0, trv: 0, atr: 0, ds: 0, dn: 0 }); o.n++; o.vol += t.vol; if (t.status === 'EM TRANSITO') { o.tr++; o.trv += t.vol; } if (t.noPrazo === false) o.atr++; if (t.delay !== null && t.delay > tol) { o.ds += t.delay; o.dn++; } }
    const orig = `${b('Consolidado por origem')}\n` + Object.entries(og).sort((a, c) => c[1].vol - a[1].vol).slice(0, 15).map(([n, o]) => `${b(cl(n))} — ${o.n} viag. · ${N(o.vol)} pacotes${o.tr ? ' · a caminho ' + o.tr + ' (' + N(o.trv) + ')' : ''}${o.atr ? ' · ' + red(o.atr + ' atrasada(s)') : ''}${o.dn ? ' · atraso médio ' + dur(Math.round(o.ds / o.dn)) : ''}`).join('\n');
    // alertas
    const al = [];
    for (const t of l) {
      if (!t.chegou && t.noPrazo === false) al.push(`⏰ ${b(t.name)} — ${red(dur(t.delay))} · ${N(t.vol)} pacotes · ${LBL(t.status)}`);
      if (t.status === 'EM TRANSITO' && t.x.stale) al.push(`📡 ${b(t.name)} — sem sinal há ${span(t.x.pos.age)}`);
      if (t.x.yardMin != null && t.x.yardMin > 180) al.push(`🏁 ${b(t.name)} — no pátio há ${span(t.x.yardMin)} sem deslacre`);
      for (const c of t.checks) if (c.sev === 'err') al.push(`⛔ ${b(t.name)} — ${cl(c.m)}`);
    }
    const alertas = `${b('Atenção agora')} ${gry('(' + al.length + ')')}\n` + (al.length ? [...new Set(al)].slice(0, 20).join('\n') + (al.length > 20 ? `\n… e mais ${al.length - 20}` : '') : grn('Nenhum alerta.'));
    const el = [md(frota), hr(), md(tipos), hr(), md(faixas), hr(), md(prev), hr(), md(porHora), hr(), md(orig), hr(), md(alertas), note(`Indicadores complementares · ${hm(now)}`)];
    return card(`📈 Indicadores complementares · ${base} · ${hm(now)}`, 'blue', el);
  }

  // ---------- veículo a veículo ----------
  const tmin = (a, c) => { const x = parseTs(a), y = parseTs(c); return x && y ? Math.round((y - x) / MIN) : null; };

  // ---------- análise turno a turno ----------
  const avg = (a) => (a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : null);
  const top = (obj, n, fn) => Object.entries(obj).sort((a, c) => c[1].vol - a[1].vol).slice(0, n).map(fn).join('\n');
  function cardsTurno(d, k) {
    const { A, now, sv } = d, s = A.scopes[k], base = cl(S.cfg.baseSimple), tol = A.tol;
    const ts = d.l.filter((t) => t.turno === k), pend = ts.filter((t) => !t.chegou).sort((a, c) => a.x.eta.when - c.x.eta.when);
    const by = { DESC: [], DESCG: [], PATIO: [], TRANS: [], CARGA: [] };
    ts.forEach((t) => by[t.grp] ? by[t.grp].push(t) : by.CARGA.push(t));
    const dur1 = avg(ts.filter((t) => t.adep && t.aarr).map((t) => tmin(t.adep, t.aarr)).filter((x) => x != null && x >= 0));
    const dsc1 = avg(ts.filter((t) => t.aarr && t.unlock).map((t) => tmin(t.aarr, t.unlock)).filter((x) => x != null && x >= 0));
    const sai = avg(ts.filter((t) => t.saidaAtraso != null && t.adep).map((t) => t.saidaAtraso));
    const yard = by.PATIO.map((t) => t.x.yardMin).filter((x) => x != null), yardMax = yard.length ? Math.max(...yard) : null;
    const atrasos = ts.filter((t) => t.delay !== null && t.delay > tol).sort((a, c) => c.delay - a.delay);
    const tpl = s.emRisco.n > 0 || (s.comDado && s.pontProj < 50) ? 'red' : s.comDado && s.pontProj < 80 ? 'orange' : 'green';
    const fim = pend[pend.length - 1];
    if (!ts.length) return [card(`🕒 Turno ${k} · ${cl(s.janela)} · sem viagens`, 'grey', [md('Nenhuma viagem prevista neste turno.')])];
    const CT = d.conta(k);
    const desv = s.desvio > 10 ? red('+' + s.desvio + '%') : s.desvio < -10 ? grn(s.desvio + '%') : (s.desvio > 0 ? '+' : '') + s.desvio + '%';
    const head = [
      md(`${b('Turno ' + k)} ${gry(s.janela)} · ${pl(s.n, 'viagem', 'viagens')} · ${b(N(s.vol) + ' pacotes')} de carga com chegada no turno · ${pc(s.shareVol)} do dia (ideal ${pc(s.idealPct)}, ${desv})${CT ? `\n📦 No turno: ${b(N(CT.previsto) + ' previstos')} = ${N(CT.recebido)} descarregados (bipe a bipe) + ${N(CT.falta)} pendentes` : ''}`),
      hr(),
      fields([
        ['✅ Descarregado', `${b(N(s.desc))} pacotes · ${b(pc(s.pctDesc))}\n${pl(by.DESC.length, 'viagem', 'viagens')}${s.difN ? ' · ' + red(N(s.difVol) + ' pedidos com diferença') : ''}`],
        ['🔧 Descarregando', `${b(N(sv(by.DESCG)))} pacotes\n${pl(by.DESCG.length, 'viagem', 'viagens')} · já bipado ${N(s.dgFeito)}`],
        ['🏁 No pátio', `${b(N(sv(by.PATIO)))} pacotes\n${pl(by.PATIO.length, 'viagem', 'viagens')}${yardMax != null ? ' · maior espera ' + span(yardMax) : ''}`],
        ['🚚 Em trânsito', `${b(N(sv(by.TRANS)))} pacotes\n${pl(by.TRANS.length, 'viagem', 'viagens')}`],
        ['📦 Ainda na origem', `${b(N(sv(by.CARGA)))} pacotes\n${pl(by.CARGA.length, 'viagem', 'viagens')}`],
        ['📥 Já em ' + base, `${b(pc(s.pctChegou))} do volume\n${N(s.chegouVol)} pacotes`],
        ['📈 Ritmo', `${b(s.ritmo === null ? '—' : pc(s.ritmo))}\n${N(Math.min(s.chegouVol, s.previstoAteAgora))} de ${N(s.previstoAteAgora)} previstos até agora`],
        ['🎯 Pontualidade', `projetada ${b(s.comDado ? pc(s.pontProj) : '—')}\nreal ${s.chegComDado ? pc(s.pontReal) : '—'} (${pl(s.chegComDado, 'chegada', 'chegadas')})`],
        ['⚠️ Em risco', `${s.emRisco.n ? red(b(s.emRisco.n + ' viag.')) : grn(b('nenhuma'))}\n${N(s.emRisco.vol)} pacotes · ${pc(s.emRisco.pct)}`],
        ['⏱ Atraso médio', `${b(s.atrasoMedio ? dur(s.atrasoMedio) : '0min')}\n${pl(s.atrasadas, 'atrasada', 'atrasadas')}`],
        ['🏁 Término previsto', fim ? `${b(eta(fim))}\n${cl(fim.name)} · ${pl(pend.length, 'viagem', 'viagens')} a chegar` : 'todas já chegaram'],
      ]),
      hr(),
      md(`${b('Tempos médios do turno')}\n🚚 duração da viagem (saída → chegada): ${b(dur1 == null ? '—' : span(dur1))}\n🏭 descarga (chegada → deslacre): ${b(dsc1 == null ? '—' : span(dsc1))}\n🚪 atraso médio de saída: ${b(sai == null ? '—' : (sai > 0 ? '+' : '') + sai + ' min')}\n🏁 espera atual no pátio: ${yard.length ? b('média ' + span(avg(yard)) + ' · máx ' + span(yardMax)) : 'pátio vazio'}`),
    ];
    // por hora
    const hs = s.hourly.filter((h) => h.n);
    const porHora = md(`${b('Hora a hora (planejado × realizado)')}\n` + (hs.map((h) => `${p2(h.h)}h — ${pl(h.n, 'viagem', 'viagens')} · ${N(h.vol)} pacotes · chegou ${N(h.chegou || 0)} · descarregado ${N(h.desc || 0)}`).join('\n') || '—') + `\nIdeal: ${b(N(s.ideal / (s.hours.length || 1)) + ' pacotes/h')}`);
    // origens e tipos
    const og = {}, tp = {};
    for (const t of ts) { const o = og[t.origin || '—'] || (og[t.origin || '—'] = { n: 0, vol: 0, atr: 0 }); o.n++; o.vol += t.vol; if (t.noPrazo === false) o.atr++; const q = tp[t.tipo] || (tp[t.tipo] = { n: 0, vol: 0 }); q.n++; q.vol += t.vol; }
    const origs = md(`${b('Principais origens')}\n` + top(og, 8, ([n, o]) => `${b(cl(n))} — ${o.n} viag. · ${N(o.vol)} pacotes${o.atr ? ' · ' + red(o.atr + ' atrasada(s)') : ''}`) + `\n\n${b('Tipos de veículo')}\n` + top(tp, 6, ([n, o]) => `${b(cl(n))} — ${o.n} · ${N(o.vol)} pacotes`));
    const maiores = atrasos.length ? md(`${b('Maiores atrasos')}\n` + atrasos.slice(0, 6).map((t) => `${b(t.name)} ${gry(t.id)} — ${red(dur(t.delay))} · ${N(t.vol)} pacotes · ${LBL(t.status)}`).join('\n')) : md(`${b('Maiores atrasos')}\n${grn('Nenhuma viagem acima da tolerância.')}`);
    const lista = [['✅', by.DESC], ['🔧', by.DESCG], ['🏁', by.PATIO], ['🚚', by.TRANS], ['📦', by.CARGA]].filter(([, a]) => a.length).map(([ic, a]) => `${ic} ` + a.slice().sort((x, y) => x.parrDate - y.parrDate).map((t) => `${cl(t.name)} (${N(t.vol)}${t.noPrazo === false ? ' ' + red('⚠') : ''})`).join(' · ')).join('\n');
    const els = [...head, hr(), porHora, hr(), origs, hr(), maiores, hr(), md(`${b('Veículos do turno')} ${gry('(pacotes · ⚠ = atrasado)')}\n${lista}`)];
    return chunk(`🕒 Turno ${k} · ${cl(s.janela)} · análise detalhada`, tpl, els, `${hm(now)} · turno ${k} · ${pl(s.n, 'viagem', 'viagens')} · ${N(s.vol)} pacotes`);
  }

  // ---------- painel único no layout da planilha, guiado pela previsão ----------
  const bar = (pct, n, on, off) => { const k = Math.max(0, Math.min(n, Math.round((pct || 0) / 100 * n))); return (on || '🟩').repeat(k) + (off || '⬜').repeat(n - k); };
  const dot = (t) => (t.delay === null ? '⚪' : t.noPrazo ? '🟢' : t.delay > 60 ? '🔴' : '🟡');
  function cardPainel(d) {
    const { A, l, S0, g, sv, pend, now } = d, base = cl(S.cfg.baseSimple), tol = A.tol;
    const cut = (x, n) => { x = cl(x); return x.length > n ? x.slice(0, n - 1) + '…' : x; };
    const nm = (t) => cut(String(t.name).replace(/-MG CGE$/, ''), 22);
    const cols = (arr, w) => ({ tag: 'column_set', flex_mode: 'none', background_style: 'default', columns: arr.map((c, i) => ({ tag: 'column', width: 'weighted', weight: w[i], vertical_align: 'top', elements: [md(c)] })) });
    const tpl = S0.emRisco.n > 0 || (S0.comDado && S0.pontProj < 50) ? 'red' : S0.comDado && S0.pontProj < 80 ? 'orange' : 'green';
    const todas = pend.filter((t) => !FS.sentIds.has(t.id)).sort((a, c) => a.x.eta.when - c.x.eta.when);
    const dist = (t) => (t.grp === 'PATIO' ? '🏁 no pátio' : t.x.kmLeft != null ? N(t.x.kmLeft) + ' km' : t.grp === 'CARGA' ? 'na origem' : '—');
    const delta = (t) => { if (t.delay === null || t.delay === undefined) return gry('—'); const m = Math.round((t.x.eta.when - parseTs(t.arrival)) / MIN); const txt = (m > 0 ? '+' : m < 0 ? '−' : '') + dur(Math.abs(m)).replace(/^[+−-]/, ''); return m > tol ? red(txt) : m > 0 ? `<font color='orange'>${txt}</font>` : grn(txt); };
    const pendV = sv(todas);
    const topoFull = [md(`${b('Previsão de chegada · ' + base)} · posição às ${b(hm(now))}\n⏳ ${b(pl(todas.length, 'viagem', 'viagens') + ' a chegar')} · ${b(N(pendV) + ' pacotes')} · 🏁 término previsto ${d.fim ? b(eta(d.fim)) : '—'}\n🎯 pontualidade projetada ${b(S0.comDado ? pc(S0.pontProj) : '—')} · ⚠️ ${S0.emRisco.n ? red(b(S0.emRisco.n + ' em risco')) : grn(b('nenhuma em risco'))}`), hr()];
    const topo = FS.sentIds.size ? [] : topoFull;
    const mark = (c, rows) => { Object.defineProperty(c, '_ids', { value: rows.map((t) => t.id) }); return c; };
    const legenda = note(`Δ = previsto − planejado (tolerância ${tol} min) · 🟢 no prazo · 🟡 atraso até 1h · 🔴 acima de 1h · PREVISTO = melhor estimativa (Techis › JMS › rota › plano) · ${hm(now)}`);
    const titulo = (x) => `🔮 Previsão de chegada ${base} · ${dm(parseTs(S.day + ' 00:00'))} · ${hm(now)}${x || ''}`;
    const tabela = (rows, label) => {
      const col = (f) => rows.map(f).join('\n');
      if (FS.simple) return [md(label), md(rows.map((t) => `${dot(t)} ${b(nm(t))} · ${dist(t)} · plan ${hhmm(t.arrival)} → prev ${b(hm(t.x.eta.when))} (${delta(t)})`).join('\n'))];
      return [md(label), cols([gry('VEÍCULO') + '\n' + col((t) => `${dot(t)} ${nm(t)}`), gry('DISTÂNCIA') + '\n' + col(dist), gry('PLANEJADO') + '\n' + col((t) => hhmm(t.arrival)), gry('PREVISTO') + '\n' + col((t) => b(hm(t.x.eta.when))), gry('Δ') + '\n' + col(delta)], [5, 3, 2, 2, 2])];
    };
    const grupos = ['T1', 'T2', 'T3'].map((k) => [k, todas.filter((t) => t.turno === k)]).filter(([, q]) => q.length);
    const lab = (k, q, parte) => `${b('🕒 ' + k)} ${gry(A.scopes[k].janela)} · ${pl(q.length, 'viagem', 'viagens')} · ${N(sv(q))} pacotes${parte ? gry(' · ' + parte) : ''}`;
    const unico = mark(card(titulo(), tpl, [...topo, ...grupos.flatMap(([k, q]) => [...tabela(q, lab(k, q)), hr()]), legenda]), todas);
    if (!grupos.length) return FS.sentIds.size ? [] : [card(titulo(), 'green', [...topo, md(grn('✔ todas as viagens já chegaram')), legenda])];
    if (bytes(unico) <= LIM) return [unico];
    const out = [];
    for (const [k, q] of grupos) {
      let per = q.length;
      const parts = (m) => { const r = []; for (let i = 0; i < q.length; i += m) r.push(q.slice(i, i + m)); return r; };
      while (per > 1 && parts(per).some((rows, i, arr) => bytes(card(titulo(), tpl, [...(out.length ? [] : topo), ...tabela(rows, lab(k, q, arr.length > 1 ? `parte ${i + 1}/${arr.length}` : '')), legenda])) > LIM)) per = Math.ceil(per / 2);
      const ps = parts(per);
      ps.forEach((rows, i) => out.push(mark(card(titulo(` · ${k}`), tpl, [...(out.length ? [] : topo), ...tabela(rows, lab(k, q, ps.length > 1 ? `parte ${i + 1}/${ps.length}` : '')), legenda]), rows)));
    }
    return out;
  }

  // divide uma lista de elementos em cartões que respeitam tamanho e número de elementos
  function chunk(titulo, tpl, itens, total) {
    const out = [];
    let cur = [];
    const mk = (parte, partes) => card(`${titulo}${partes > 1 ? ` · parte ${parte}/${partes}` : ''}`, tpl, cur.concat([note(total)]));
    const packs = [];
    for (const it of itens) {
      const probe = card(titulo, tpl, cur.concat([it, note(total)]));
      if (cur.length && (cur.length >= MAX_EL || bytes(probe) > MAX_BYTES)) { packs.push(cur); cur = []; }
      cur.push(it);
    }
    if (cur.length) packs.push(cur);
    const n = packs.length;
    packs.forEach((p, i) => { cur = p; out.push(mk(i + 1, n)); });
    return out;
  }

  // ---------- monta todas as mensagens ----------
  FS.setLimit = (v) => { LIM = v; };
  FS.getLimit = () => LIM;
  FS.build = function (sel) {
    sel = sel || FS.cfg.sel;
    const d = dados(), out = [];
    const add = (cs, rot) => cs.forEach((c) => out.push({ rot, payload: c, bytes: bytes(c), ids: c._ids || [] }));
    if (sel.status) add([textoStatus(d)], 'Status dos veículos');
    if (sel.painel) add(cardPainel(d), 'Painel único');
    if (sel.resumo) { add([cardResumo(d)], 'Resumo geral'); add([cardComplementar(d)], 'Indicadores complementares'); }
    if (sel.turnos) ['T1', 'T2', 'T3'].forEach((k) => add(cardsTurno(d, k), 'Turno ' + k));
    return out;
  };

  // ---------- envio ----------
  async function assinar(ts) {
    const key = await crypto.subtle.importKey('raw', enc.encode(ts + '\n' + FS.cfg.secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new Uint8Array(0)));
    let s = ''; sig.forEach((c) => { s += String.fromCharCode(c); });
    return btoa(s);
  }
  const ERROS = { 19001: 'Webhook inválido (verifique o link).', 19002: 'Mensagem sem a palavra-chave exigida ou assinatura ausente.', 19021: 'Assinatura (secret) incorreta.', 19022: 'IP não autorizado no bot.', 19024: 'A palavra-chave do bot não está na mensagem. Informe-a em “Palavra-chave”.', 11232: 'Limite de envios do bot atingido; tente em instantes.', 11246: 'Mensagem grande demais.' };
  async function postar(payload) {
    const body = { ...payload };
    if (FS.cfg.secret) { const ts = String(Math.floor(Date.now() / 1000)); body.timestamp = ts; body.sign = await assinar(ts); }
    let r, j = null;
    try { r = await fetch(FS.cfg.url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); } catch (e) { throw new Error('Sem conexão com o Feishu (' + (e.message || e) + ').'); }
    try { j = await r.json(); } catch (e) { /* ignore */ }
    const code = j && (j.code !== undefined ? j.code : j.StatusCode);
    if (!r.ok || (code !== undefined && code !== 0)) { const raw = j && (j.msg || j.StatusMessage); const dica = code === 11246 ? 'O Feishu rejeitou o conteúdo do card' : ERROS[code]; throw new Error((dica || raw || 'HTTP ' + r.status) + (code !== undefined ? ` (código ${code})` : '') + (raw && raw !== dica ? ' — resposta do Feishu: ' + String(raw).slice(0, 400) : '')); }
    return true;
  }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // atualiza JMS + rastreio antes de enviar
  async function freshen(log) {
    if (!S.loadedAt || Date.now() - S.loadedAt.getTime() > 90000) { log('Atualizando dados do JMS…'); await H().refresh({ noGps: true }); }
    if (!S.demo && S.cfg.tUser) { log('Atualizando posições na Techis…'); try { await D.syncGps(); await D.reverseAll(); await D.routesForFleet(); } catch (e) { log('Rastreio indisponível: ' + (e.message || e)); } }
    D.derive();
  }
  FS.send = async function (sel, log) {
    log = log || (() => {});
    if (FS.busy) return { ok: false, erro: 'Já existe um envio em andamento.' };
    if (!/^https:\/\/open\.(feishu\.cn|larksuite\.com)\/open-apis\/bot\/v2\/hook\//.test(FS.cfg.url)) return { ok: false, erro: 'O link do webhook do Feishu não parece válido.' };
    FS.busy = true;
    try {
      await freshen(log);
      if (!S.A) throw new Error('Sem dados do JMS para enviar.');
      if (lendoRecebimento()) throw new Error('O recebimento ainda está carregando. Espere a barra do painel mostrar "Carregamento concluído" e envie de novo.');
      FS.sentIds = new Set(); const sentKeys = new Set();
      let msgs = FS.build(sel);
      if (!msgs.length) throw new Error('Nada selecionado para enviar.');
      let i = 0, tent = 0, enviadas = 0, total0 = 0;
      while (i < msgs.length) {
        const m = msgs[i], key = m.payload.card ? m.payload.card.header.title.content : m.payload.content.text.slice(0, 80);
        if (!m.ids.length && sentKeys.has(key)) { i++; continue; }
        log(`Enviando ${i + 1}/${msgs.length}: ${m.rot} (${(m.bytes / 1024).toFixed(1)} KB)…`);
        try { await postar(m.payload); } catch (e) {
          // mensagem grande demais: reduz o limite e remonta (só reinicia se nada foi enviado ainda)
          if (/11246/.test(String(e.message)) && !FS.simple && tent < 6) {
            tent++; FS.simple = true; log('↩ Feishu rejeitou o layout em colunas; refazendo em formato simples (' + String(e.message).slice(0, 200) + ')…');
            msgs = FS.build(sel); i = 0; continue;
          }
          if (/11246/.test(String(e.message)) && /size|large|long|limit|exceed|tamanho|KB/i.test(String(e.message).split('resposta do Feishu')[1] || '') && tent < 6 && LIM > 2500) {
            tent++; LIM = Math.max(2500, Math.floor(Math.min(LIM, m.bytes) * 0.6)); log(`↩ Feishu recusou ${(m.bytes / 1024).toFixed(1)} KB; refazendo em cards menores (limite ${(LIM / 1024).toFixed(1)} KB)…`);
            msgs = FS.build(sel); i = 0; total0 = Math.max(total0, 0); continue;
          }
          throw new Error(e.message + ` [mensagem ${i + 1}/${msgs.length}, ${(m.bytes / 1024).toFixed(1)} KB, limite interno ${(LIM / 1024).toFixed(1)} KB]`);
        }
        m.ids.forEach((id) => FS.sentIds.add(id)); if (!m.ids.length) sentKeys.add(key); enviadas++;
        i++;
        if (i < msgs.length) await sleep(800);
      }
      FS.lastAt = new Date();
      log(`✅ ${enviadas} mensagens enviadas ao Feishu às ${hm(D.now())}.`);
      return { ok: true, n: enviadas };
    } catch (e) { log('⛔ ' + (e.message || e)); return { ok: false, erro: e.message || String(e) }; } finally { FS.busy = false; }
  };
  FS.teste = async function (log) {
    log = log || (() => {});
    try { await postar(card('✅ Teste de conexão · Previsão JMS', 'green', [md(`Bot conectado. A extensão enviará o relatório de recebimento da base ${b(S.cfg.baseSimple)} neste grupo.\nHorário: ${b(hm(D.now()))}`)])); log('✅ Mensagem de teste enviada.'); return true; } catch (e) { log('⛔ ' + (e.message || e)); return false; }
  };

  // ---------- configuração e diálogo ----------
  FS.load = async function () {
    const sv = await store.get(['fsUrl', 'fsSecret', 'fsKeyword', 'fsAuto', 'fsSel']);
    if (sv.fsUrl) FS.cfg.url = sv.fsUrl;
    if (sv.fsSecret !== undefined) FS.cfg.secret = sv.fsSecret;
    if (sv.fsKeyword !== undefined) FS.cfg.keyword = sv.fsKeyword;
    if (sv.fsAuto !== undefined) FS.cfg.auto = Number(sv.fsAuto) || 0;
    if (sv.fsSel) FS.cfg.sel = { ...FS.cfg.sel, ...sv.fsSel };
    FS.schedule();
  };
  FS.save = () => store.set({ fsUrl: FS.cfg.url, fsSecret: FS.cfg.secret, fsKeyword: FS.cfg.keyword, fsAuto: FS.cfg.auto, fsSel: FS.cfg.sel });
  FS.schedule = () => { FS.nextAt = FS.cfg.auto > 0 ? Date.now() + FS.cfg.auto * 60000 : 0; };
  const lendoRecebimento = () => !!(root.recebimentoCarregando && root.recebimentoCarregando());
  FS.tick = function () { if (FS.nextAt && Date.now() >= FS.nextAt && lendoRecebimento()) { FS.nextAt = Date.now() + 60000; return; } if (FS.nextAt && Date.now() >= FS.nextAt && !FS.busy && S.A) { FS.schedule(); FS.send(FS.cfg.sel, (m) => { FS.lastLog = m; const el = $('fsLog'); if (el && $('fsDlg').open) { el.textContent += m + '\n'; } if (/^(✅|⛔)/.test(m)) H().toast(m.slice(0, 1), 'Feishu: ' + m.slice(2)); }); } };

  function resumoPrev() {
    if (!S.A) return 'Aguardando dados…';
    const m = FS.build(readSel());
    const kb = m.reduce((s, x) => s + x.bytes, 0) / 1024;
    return `${m.length} mensagens · ${kb.toFixed(1)} KB · ` + m.map((x) => x.rot).filter((v, i, a) => a.indexOf(v) === i).join(', ');
  }
  function readSel() { const sel = {}; SECOES.forEach(([k]) => { const c = $('fs_' + k); sel[k] = c ? c.checked : FS.cfg.sel[k]; }); return sel; }
  FS.open = function () {
    $('fsUrl').value = FS.cfg.url; $('fsSecret').value = FS.cfg.secret; $('fsKw').value = FS.cfg.keyword; $('fsAuto').value = String(FS.cfg.auto);
    $('fsSecoes').innerHTML = SECOES.map(([k, l]) => `<label><input type="checkbox" id="fs_${k}" ${FS.cfg.sel[k] ? 'checked' : ''}> ${l}</label>`).join('');
    $('fsLog').textContent = FS.lastAt ? `Último envio: ${hm(new Date(FS.lastAt.getTime() + root.U.BR_OFFSET))}\n` : '';
    $('fsPrev').textContent = resumoPrev();
    $('fsDlg').showModal();
  };
  FS.bind = function () {
    const gather = () => { FS.cfg.url = $('fsUrl').value.trim(); FS.cfg.secret = $('fsSecret').value.trim(); FS.cfg.keyword = $('fsKw').value.trim(); FS.cfg.auto = Number($('fsAuto').value) || 0; FS.cfg.sel = readSel(); FS.save(); FS.schedule(); };
    const log = (m) => { const el = $('fsLog'); el.textContent += m + '\n'; el.scrollTop = el.scrollHeight; };
    $('btnFs').addEventListener('click', FS.open);
    $('fsClose').addEventListener('click', () => { gather(); $('fsDlg').close(); });
    $('fsSecoes').addEventListener('change', () => { FS.cfg.sel = readSel(); $('fsPrev').textContent = resumoPrev(); });
    $('fsTeste').addEventListener('click', async () => { gather(); $('fsTeste').disabled = true; await FS.teste(log); $('fsTeste').disabled = false; });
    $('fsEnviar').addEventListener('click', async () => { gather(); $('fsEnviar').disabled = true; $('fsEnviar').textContent = 'Enviando…'; await FS.send(FS.cfg.sel, log); $('fsEnviar').disabled = false; $('fsEnviar').textContent = '📨 Enviar relatório agora'; $('fsPrev').textContent = resumoPrev(); });
    $('fsDlg').addEventListener('cancel', gather);
  };
  FS.DEFAULT = DEFAULT;
  root.FS = FS;
})(typeof globalThis !== 'undefined' ? globalThis : this);
