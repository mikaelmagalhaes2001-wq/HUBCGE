// Tela de TV do Recebimento: uma tela só, sem rolagem. As contas são as mesmas do Hub (core, dash-data, aovivo, semana).
(function (root) {
  'use strict';
  const { $, esc, fmtN, volH, pct1, hhmm, compact, dur, span, hm, dm, p2, parseTs, MIN } = root.U;
  const D = root.D, S = D.S, MAP = root.MAP, JC = root.JMS_CORE;
  const PAGINA_MS = 12000;
  const pc = (v) => (Number.isFinite(v) ? root.U.pc(v) : '—');   // sem volume no período não há percentual
  const UI = { scope: 'DIA', busy: false, nextAt: 0, gpsNextAt: 0, theme: 'dark', frota: '', fitAt: 0, seguirHoje: true };
  const COR = { DESC: 'var(--c-desc)', DESCG: 'var(--c-descg)', PATIO: 'var(--c-patio)', TRANS: 'var(--c-trans)', CARGA: 'var(--c-carga)' };
  const NOMES = { DESC: 'descarregado', DESCG: 'descarregando', PATIO: 'no pátio', TRANS: 'em trânsito', CARGA: 'na origem' };
  const LBL = (s) => ({ 'NO PATIO': 'no pátio', 'EM TRANSITO': 'em trânsito', 'SEM CARREGAMENTO': 'sem carga', CARREGADA: 'carregada', DESCARREGADO: 'descarregado', DESCARREGANDO: 'descarregando' }[s] || String(s).toLowerCase());
  const pl = (n, a, b) => `${fmtN(n)} ${n === 1 ? a : b}`;
  const base = () => S.cfg.baseSimple;
  const A = () => S.A;
  const ts = () => (S.A ? S.A.trips.filter((t) => UI.scope === 'DIA' || t.turno === UI.scope) : []);
  const sumV = (l) => l.reduce((s, t) => s + t.vol, 0);
  const etaTxt = (t) => { const e = t.x && t.x.eta; if (!e) return '—'; return (root.U.dayStr(e.when) === S.day ? '' : dm(e.when) + ' ') + hm(e.when); };
  const quando = (t) => (t.chegou ? parseTs(t.aarr) || t.parrDate : t.x.eta.when);
  const falta = (t) => (t.chegou ? 'chegou' : !t.x.eta ? '—' : t.x.eta.vencida ? 'atrasada' : t.x.etaMin <= 1 ? 'agora' : 'em ' + span(t.x.etaMin));
  const onde = (t) => {
    const x = t.x;
    if (x.pos) return (x.where || `${x.pos.lat.toFixed(3)}, ${x.pos.lng.toFixed(3)}`) + (x.stale ? ' · sinal antigo' : '');
    return t.grp === 'CARGA' ? `na origem (${t.origin})` : 'sem sinal de rastreio';
  };

  /* ---------- a tela inteira cabe em qualquer TV: o palco tem 1920 de largura e é reduzido ou ampliado ---------- */
  function encaixar() {
    const vw = window.innerWidth, vh = window.innerHeight; if (!vw || !vh) return;
    const W = 1920, H = Math.round(Math.max(1040, Math.min(1320, W * vh / vw)));
    const k = Math.min(vw / W, vh / H), p = $('palco');
    p.style.height = H + 'px';
    p.style.transform = `translate(${Math.max(0, (vw - W * k) / 2)}px,${Math.max(0, (vh - H * k) / 2)}px) scale(${k})`;
    if (MAP.map) setTimeout(() => { MAP.map.invalidateSize(); UI.fitAt = 0; }, 120);
  }
  /* listas longas viram páginas que se alternam sozinhas: nada fica escondido atrás de rolagem */
  function paginar(corpo, itens, alturaLinha, marcador, desconto) {
    const por = Math.max(1, Math.floor((corpo.clientHeight - (desconto || 0)) / alturaLinha));
    const paginas = Math.max(1, Math.ceil(itens.length / por));
    const i = Math.floor(Date.now() / PAGINA_MS) % paginas;
    $(marcador).innerHTML = paginas > 1 ? `${i * por + 1}–${Math.min(itens.length, (i + 1) * por)} de ${itens.length} ${Array.from({ length: paginas }, (_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}` : '';
    return itens.slice(i * por, (i + 1) * por);
  }
  const por = (el, html) => { if (el.__h !== html) { el.innerHTML = html; el.__h = html; } };

  /* ---------- contas dos cartões (as mesmas da aba Operação) ---------- */
  function grupos(l) {
    const g = { DESC: { n: 0, vol: 0 }, DESCG: { n: 0, vol: 0 }, PATIO: { n: 0, vol: 0 }, TRANS: { n: 0, vol: 0 }, CARREGADA: { n: 0, vol: 0 }, SEM: { n: 0, vol: 0 } };
    for (const t of l) { const k = t.grp === 'CARGA' ? (t.status === 'CARREGADA' ? 'CARREGADA' : 'SEM') : t.grp; g[k].n++; g[k].vol += t.vol; }
    return g;
  }
  const proximas = () => ts().filter((t) => !t.chegou).sort((a, b) => a.x.eta.when - b.x.eta.when);

  function renderKpis() {
    const S0 = A().scopes[UI.scope], l = ts(), g = grupos(l), pend = proximas();
    const comPos = pend.filter((t) => t.x.pos && t.x.kmLeft != null && isFinite(t.x.kmLeft)).sort((a, b) => a.x.kmLeft - b.x.kmLeft || a.x.eta.when - b.x.eta.when);
    const prox = comPos[0] || pend[0];
    const fim = pend.length ? pend.reduce((m, t) => (t.x.eta.when > m.x.eta.when ? t : m), pend[0]) : null;
    const pendTodos = l.filter((t) => t.status !== 'DESCARREGADO');
    const patioMax = l.filter((t) => t.x.yardMin != null && t.grp === 'PATIO').reduce((m, t) => Math.max(m, t.x.yardMin), 0);
    const bat = (f) => l.filter(f).reduce((s, t) => s + (t.emSaca != null ? t.batida : 0), 0);
    const temQuebra = S0.emSaca + S0.batida > 0;
    const batTxt = (f) => (temQuebra ? ` · <b>${fmtN(bat(f))}</b> batidos` : '');
    const pendVol = S0.vol - S0.descBipe, faltaDescg = Math.max(0, g.DESCG.vol - S0.dgFeito);
    const origN = g.CARREGADA.n + g.SEM.n, origVol = g.CARREGADA.vol + g.SEM.vol;
    // conta do dia, a mesma do Painel de Recebimento: previsto = descarregado (bipe a bipe) + pendente
    const RT = root.RECEBTELA, C = RT.carteira(UI.scope), lendo = !C && RT.carregando(), rec = RT.resumo();
    const barra = (v) => `<div class="barra"><i style="width:${Math.max(0, Math.min(100, v || 0))}%"></i></div>`;
    const pontCls = !S0.comDado ? '' : S0.pontProj >= 80 ? 'bom' : S0.pontProj >= 50 ? 'medio' : 'ruim';
    const ESPERA = '<p>aguarde o carregamento</p>';
    let cVol, cDesc, cPatio, cPend;
    if (C) {
      const r = rec.r, o = C.onde, naBase = o.descarregando.falta + o.patio.falta + o.diferenca.falta, pct = pct1(C.recebido, C.previsto);
      const nomes = { hoje: 'planejadas', atrasada: 'atrasadas', adiantada: 'adiantadas', anterior: 'de antes' };
      const comp = Object.keys(nomes).filter((k) => C.grupos[k].total).map((k) => `${nomes[k]} <b>${curto(C.grupos[k].total)}</b>`);
      cVol = `<div class="k vol"><h3>Volume previsto</h3><div class="n">${fmtN(C.previsto)}</div><p>descarregado <b>${fmtN(C.recebido)}</b></p><p>+ pendente <b>${fmtN(C.falta)}</b></p><p class="f">${comp.join(' · ') || pl(C.veiculos, 'veículo', 'veículos')}</p></div>`;
      cDesc = `<div class="k desc"><h3>Descarregado · bipe a bipe</h3><div class="linha"><div class="n">${rec.exato ? '' : '≥ '}${fmtN(C.recebido)}</div><div class="pc">${pc(pct)}</div></div>${barra(pct)}<p>${UI.scope === 'DIA' ? `T1 <b>${fmtN(r.turnos.T1)}</b> · T2 <b>${fmtN(r.turnos.T2)}</b> · T3 <b>${fmtN(r.turnos.T3)}</b>` : `bipados no <b>${UI.scope}</b>`}</p><p class="f">último bipe <b>${root.RECEBIDO.hhmmss(r.ultimo)}</b> · ${rec.conferindo ? 'conferindo' : rec.falhas ? '⚠ ' + rec.falhas + ' sem leitura' : 'conferido'}</p></div>`;
      cPatio = `<div class="k patio"><h3>No pátio ${esc(base())}</h3><div class="n gig">${fmtN(o.patio.veiculos)}<small>${o.patio.veiculos === 1 ? 'veículo' : 'veículos'}</small></div><p><b>${fmtN(o.patio.falta)}</b> sem descarga</p><p class="f">${o.patio.veiculos && patioMax ? `o mais antigo há <b>${span(patioMax)}</b>` : o.patio.veiculos ? 'aguardando descarga' : 'ninguém aguardando'}</p></div>`;
      cPend = `<div class="k pend"><div><h3>Pendentes</h3><div class="n">${fmtN(C.falta)}</div><p><b>${pl(C.linhas.filter((x) => x.faltaEscopo > 0).length, 'veículo', 'veículos')}</b> · ${pc(pct1(C.falta, C.previsto))}</p><p class="dg">Na base <b>${fmtN(naBase)}</b></p><p class="f">Doca ${curto(o.descarregando.falta)} · Pátio ${curto(o.patio.falta)} · Dif. ${curto(o.diferenca.falta)}</p></div>
        <div class="tr"><h3>Em trânsito</h3><div class="n">${fmtN(o.transito.falta)}</div><p><b>${pl(o.transito.veiculos, 'veículo', 'veículos')}</b></p><p>com chegada no dia</p><p class="f">Na origem ${fmtN(o.origem.falta)} (${fmtN(o.origem.veiculos)})</p></div></div>`;
    } else if (lendo) {
      const q = rec && rec.r ? (UI.scope === 'DIA' ? rec.r.total : rec.r.turnos[UI.scope]) : 0, pct = rec && rec.candidatos ? pct1(rec.feitos, rec.candidatos) : 0;
      cVol = `<div class="k vol"><h3>Volume previsto</h3><div class="n">…</div>${ESPERA}</div>`;
      cDesc = `<div class="k desc"><h3>Descarregado · bipe a bipe</h3><div class="linha"><div class="n">${q ? '≥ ' + fmtN(q) : '…'}</div><div class="pc"></div></div>${barra(pct)}<p><b>ainda contando</b>: não é o final</p><p class="f">${rec && rec.candidatos ? `${fmtN(rec.feitos)} de ${fmtN(rec.candidatos)} veículos lidos` : rec && rec.erro ? esc(rec.erro) : 'procurando os veículos'}</p></div>`;
      cPatio = `<div class="k patio"><h3>No pátio ${esc(base())}</h3><div class="n gig">${fmtN(g.PATIO.n)}<small>${g.PATIO.n === 1 ? 'veículo' : 'veículos'}</small></div>${ESPERA}</div>`;
      cPend = `<div class="k pend"><div><h3>Pendentes</h3><div class="n">…</div>${ESPERA}</div><div class="tr"><h3>Em trânsito</h3><div class="n">…</div></div></div>`;
    } else {                       // demonstração e dias futuros: contas do plano
      cVol = `<div class="k vol"><h3>Volume previsto</h3><div class="n">${fmtN(S0.vol)}</div><p><b>${pl(S0.n, 'viagem', 'viagens')}</b> · <b>${fmtN(S0.sacas)}</b> sacas</p><p>${temQuebra ? `<b>${fmtN(S0.emSaca)}</b> em saca · <b>${fmtN(S0.batida)}</b> batidos` : 'sem divisão saca/batido'}</p><p class="f">média de ${fmtN(S0.n ? Math.round(S0.vol / S0.n) : 0)} por viagem${S0.adiantados && S0.adiantados.n ? ` · ${S0.adiantados.n} adiantada(s)` : ''}</p></div>`;
      cDesc = `<div class="k desc"><h3>Descarregado · veículos do dia</h3><div class="linha"><div class="n">${fmtN(S0.descBipe)}</div><div class="pc">${pc(S0.pctDescBipe)}</div></div>${barra(S0.pctDescBipe)}<p><b>${pl(g.DESC.n, 'concluída', 'concluídas')}</b>${g.DESCG.n ? ` · <b>${g.DESCG.n}</b> bipando (${fmtN(S0.dgFeito)})` : ''}</p><p class="f">${S0.difN ? `⚠ <b>${fmtN(S0.difN)}</b> com diferença: ${fmtN(S0.difVol)} sem bipe` : `${fmtN(S0.sacasDesc)} sacas descarregadas`}${temQuebra ? ` · ${fmtN(bat((t) => t.status === 'DESCARREGADO'))} batidos` : ''}</p></div>`;
      cPatio = `<div class="k patio"><h3>No pátio ${esc(base())}</h3><div class="n gig">${fmtN(g.PATIO.n)}<small>${g.PATIO.n === 1 ? 'veículo' : 'veículos'}</small></div><p><b>${fmtN(g.PATIO.vol)}</b> pacotes${batTxt((t) => t.grp === 'PATIO')}</p><p class="f">${g.PATIO.n && patioMax ? `o mais antigo há <b>${span(patioMax)}</b>` : 'ninguém aguardando'}</p></div>`;
      cPend = `<div class="k pend"><div><h3>Pendentes</h3><div class="n">${fmtN(pendVol)}</div><p><b>${pl(pendTodos.length, 'viagem', 'viagens')}</b> · ${pc(pct1(pendVol, S0.vol))} do volume</p><p class="dg">Na doca <b>${g.DESCG.n}</b> · falta <b>${fmtN(faltaDescg)}</b></p><p class="f">Pátio ${fmtN(g.PATIO.vol)} · Diferença ${fmtN(S0.difVol)}</p></div>
        <div class="tr"><h3>Em trânsito</h3><div class="n">${fmtN(g.TRANS.vol)}</div><p><b>${pl(g.TRANS.n, 'viagem', 'viagens')}</b> no JMS</p><p>${temQuebra ? `<b>${fmtN(bat((t) => t.grp === 'TRANS'))}</b> batidos` : '&nbsp;'}</p><p class="f">Na origem ${fmtN(origVol)} (${fmtN(origN)})</p></div></div>`;
    }
    por($('kpis'), `
      ${cVol}
      ${cDesc}
      ${cPatio}
      ${cPend}
      <div class="k pont ${pontCls}"><h3>Pontualidade</h3><div class="n">${S0.comDado ? pc(S0.pontProj) : '—'}</div><p>real <b>${S0.chegComDado ? pc(S0.pontReal) : '—'}</b> · ${pl(S0.chegComDado, 'chegada', 'chegadas')}</p><p>${pl(S0.atrasadas, 'atrasada', 'atrasadas')} · médio <b>${S0.atrasoMedio ? dur(S0.atrasoMedio) : '0min'}</b></p><p class="f ${S0.emRisco.n ? 'alerta' : ''}">Em risco: <b>${fmtN(S0.emRisco.n)}</b> · ${fmtN(S0.emRisco.vol)} pacotes</p></div>
      <div class="k prox ${prox && prox.x.eta.vencida ? 'ruim' : ''}"><h3>Próxima chegada</h3><div class="linha"><div class="n">${prox ? etaTxt(prox) : '—'}</div><div class="pc">${prox ? falta(prox) : ''}</div></div><p class="um"><b>${prox ? esc(prox.name) : 'nada a chegar'}</b></p><p class="um">${prox ? `${fmtN(prox.vol)} pacotes${prox.x.pos && prox.x.kmLeft != null ? ` · a <b>${fmtN(Math.round(prox.x.kmLeft))} km</b>` : ' · sem sinal'}` : ''}</p><p class="f">Término previsto <b>${fim ? etaTxt(fim) : '—'}</b> · ${pl(pend.length, 'a chegar', 'a chegar')}</p></div>`);
  }

  /* ---------- descarga ao vivo ---------- */
  const paraSeg = (s) => root.AOVIVO.paraSeg(s);
  const paraTxt = (s) => root.AOVIVO.paraTexto(s);
  const duracao = (seg) => { if (seg === null || seg === undefined || !isFinite(seg)) return '—'; const m = Math.round(seg / 60); return seg < 90 ? Math.max(0, Math.round(seg)) + ' s' : m < 60 ? m + ' min' : Math.floor(m / 60) + 'h' + p2(m % 60); };
  function linhaVivo(v) {
    const agora = D.now().getTime() / 1000, r = v.r, R = v.R, dx = v.t.dx || {};
    const bip = v.bip !== undefined ? v.bip : r ? r.n : Number(dx.feito) || 0, carga = v.carga, p = carga ? Math.min(100, 100 * bip / carga) : 0;
    let estado, cls, term = '—', termSub = '';
    if (v.tipo === 'feito') { estado = 'Concluída'; cls = 'ok'; term = dx.fim ? paraTxt(dx.fim.getTime() / 1000).slice(11, 16) : '—'; termSub = 'terminou'; }
    else if (!bip) { estado = 'No pátio'; cls = 'espera'; const ch = paraSeg(v.chegada); termSub = ch ? 'há ' + duracao(agora - ch) : 'sem bipe'; }
    else if (R && R.paradoMin !== null && R.paradoMin >= root.AOVIVO.PARADO_MIN) { estado = 'Parada ' + duracao(R.paradoMin * 60); cls = 'parada'; const resta = Math.max(0, (JC.DESC_SEM_BIPAR_MIN || 60) - R.paradoMin); termSub = resta >= 1 ? 'conclui em ' + duracao(resta * 60) : 'concluindo'; }
    else { estado = 'Descarregando'; cls = 'andando'; if (R && R.terminaEm !== null) { term = paraTxt(agora + R.terminaEm).slice(11, 16); termSub = 'em ' + duracao(R.terminaEm); } else if (R && R.falta === 0) termSub = 'tudo bipado'; }
    const veic = [v.it.plate, v.it.origin || v.t.origin, v.t.id].filter(Boolean).join(' · ');
    const vel = R && R.porMin ? Math.round(R.porMin) : 0;
    const quandoTxt = v.tipo === 'feito' ? `terminou <b>${term}</b>` : cls === 'andando' && term !== '—' ? `termina <b>${term}</b> · ${termSub}` : termSub;
    return `<div class="v ${cls}">
      <div class="l1"><span class="tag">${estado}</span><b>${esc(v.it.name || v.t.name || v.t.id)}</b><span class="q">${quandoTxt}</span></div>
      <div class="l2"><div class="barra"><i style="width:${p.toFixed(2)}%"></i></div><strong>${p.toFixed(0)}%</strong></div>
      <div class="l3"><span><b class="g">${fmtN(bip)}</b> / ${fmtN(carga)} · faltam <b>${fmtN(Math.max(0, carga - bip))}</b></span><span class="vel"><b class="g">${fmtN(vel)}</b>/min</span></div>
      <small>${esc(veic)}${v.sacas ? ' · ' + fmtN(v.sacas) + ' sacas' : ''}${v.ultimo ? ' · último bipe ' + paraTxt(v.ultimo).slice(11, 16) : ''}${v.deAntes ? ' · chegou antes' : ''}${v.erro ? ' · leitura falhou' : ''}</small></div>`;
  }
  function renderVivo() {
    if (!S.A || !root.AOVIVO) return;
    const corpo = $('vivoCorpo'), vs = root.AOVIVO.lidos(), est = root.AOVIVO.estado();
    const ordem = { descarregando: 0, patio: 1, feito: 2 };
    const inicio = (v) => (v.tipo === 'patio' ? paraSeg(v.chegada) : v.t.dx && v.t.dx.inicio ? v.t.dx.inicio.getTime() / 1000 : paraSeg(v.it.unlock) || paraSeg(v.chegada)) || 0;
    vs.sort((a, b) => ordem[a.tipo] - ordem[b.tipo] || inicio(a) - inicio(b) || (a.t.id < b.t.id ? -1 : 1));
    const em = vs.filter((v) => v.tipo === 'descarregando');
    let bip = 0, carga = 0, vel = 0;
    for (const v of em) { bip += Math.min(v.carga || Infinity, v.bip); carga += v.carga; if (v.R) vel += v.R.porMin; }
    const ha = est.ultimaLeitura ? duracao((Date.now() - est.ultimaLeitura) / 1000) : null;
    $('vivoResumo').innerHTML = est.falha ? `<b class="ruim">não li agora: ${esc(est.falha)}</b>` : `<div class="chip andando"><b>${em.length}</b><small>descarregando</small></div><div class="chip espera"><b>${vs.filter((v) => v.tipo === 'patio').length}</b><small>no pátio</small></div><div class="chip"><b>${carga ? (100 * bip / carga).toFixed(0) + '%' : '—'}</b><small>da carga na doca</small></div><div class="chip"><b>${fmtN(Math.round(vel))}</b><small>pacotes/min${ha ? ' · há ' + ha : ''}</small></div>`;
    const hoje = S.day === D.now().toISOString().slice(0, 10);
    por(corpo, !hoje ? '<p class="vazio">O acompanhamento ao vivo vale para o dia de hoje.</p>' : !vs.length ? '<p class="vazio">Nenhum veículo descarregando, no pátio ou concluído nos últimos 30 minutos.</p>' : paginar(corpo, vs, 102, 'vivoPag').map(linhaVivo).join(''));
  }

  /* ---------- veículos a caminho: o número do cartão é o mesmo do mapa e da régua ---------- */
  const kmDe = (t) => (t.x.pos && t.x.kmLeft != null && isFinite(t.x.kmLeft) ? Math.round(t.x.kmLeft) : null);
  const situ = (t) => (t.noPrazo === false || (t.x.eta && t.x.eta.vencida) ? 'atr' : t.grp === 'CARGA' ? 'orig' : 'ok');
  function renderVeiculos() {
    const corpo = $('veicCorpo'), l = proximas(), comKm = l.filter((t) => kmDe(t) !== null), perto = comKm.slice().sort((a, b) => kmDe(a) - kmDe(b))[0];
    por($('veicResumo'), `<div class="chip"><b>${l.length}</b><small>a chegar</small></div><div class="chip"><b>${curto(sumV(l))}</b><small>pacotes</small></div><div class="chip perto"><b>${perto ? fmtN(kmDe(perto)) : '—'}</b><small>km o mais perto</small></div><div class="chip ${l.some((t) => situ(t) === 'atr') ? 'atr' : ''}"><b>${l.filter((t) => situ(t) === 'atr').length}</b><small>atrasados</small></div>`);
    if (!l.length) { $('veicPag').innerHTML = ''; UI.naPagina = new Set(); por(corpo, '<p class="vazio">Nenhum veículo a caminho neste período.</p>'); return; }
    const pagina = paginar(corpo, l.map((t, i) => ({ t, n: i + 1 })), 103, 'veicPag');
    const chave = pagina.map((x) => x.n).join();
    UI.naPagina = new Set(pagina.map((x) => x.t.id));
    if (chave !== UI.paginaMapa) { UI.paginaMapa = chave; pinos(); renderRegua(); }
    por(corpo, pagina.map(({ t, n }) => {
      const km = kmDe(t), s = situ(t);
      const prog = km === null ? null : Math.max(3, Math.min(97, t.x.progPct != null ? t.x.progPct : 100 - km / 8));
      const vel = t.x.pos && t.x.pos.vel != null ? (t.x.pos.vel > 5 ? Math.round(t.x.pos.vel) + ' km/h' : 'parado') : '';
      return `<div class="c ${s}"><span class="num">${n}</span>
        <div class="c1"><b class="nome">${esc(t.name)}</b><b class="eta">${etaTxt(t)}</b></div>
        <div class="c2"><div class="km ${km === null ? 'sem' : ''}">${km === null ? 'sem sinal' : `<b>${fmtN(km)}</b><small>km</small>`}</div>
          <div class="trilho ${km === null ? 'sem' : ''}"><i style="width:${prog || 0}%"></i>${prog === null ? '' : `<span style="left:${prog}%">🚚</span>`}<em>🏭</em></div>
          <span class="falta">${s === 'atr' && t.delay > 0 ? 'atraso ' + dur(t.delay) : falta(t)}</span></div>
        <div class="c3"><b>${volH(t)}</b> pacotes${t.sacas ? ` · <b>${fmtN(t.sacas)}</b> sacas` : ''}<span>${vel ? vel + ' · ' : ''}${esc(onde(t))}</span></div></div>`;
    }).join(''));
  }

  /* régua: todos os caminhões na mesma estrada, pela distância que falta até a base (à esquerda) */
  function renderRegua() {
    const el = $('regua'), W = el.clientWidth, H = el.clientHeight; if (!W || !H) return;
    const l = proximas().map((t, i) => ({ t, n: i + 1, km: kmDe(t) })).filter((x) => x.km !== null).sort((a, b) => a.km - b.km);
    const max = Math.max(200, Math.ceil(Math.max(0, ...l.map((x) => x.km)) / 100) * 100);
    // escala que abre espaço perto da base, onde os caminhões se juntam e a hora importa mais
    const x0 = 60, x1 = W - 24, y = H - 26, X = (km) => x0 + (x1 - x0) * Math.sqrt(Math.min(km, max) / max);
    let s = `<line x1="${x0}" x2="${x1}" y1="${y}" y2="${y}" class="estrada"/>` + txt(26, y + 6, '🏭', 'sede') + txt(26, y + 22, esc(base()), 'eixo forte');
    let ult = -99;
    for (const k of [0, 25, 50, 100, 200, 300, 500, 750, 1000, 1500, 2000, 3000].filter((k) => k < max).concat(max)) {
      if (X(k) - ult < 48 || (k !== max && X(max) - X(k) < 52)) continue; ult = X(k);
      s += `<line x1="${X(k)}" x2="${X(k)}" y1="${y - 4}" y2="${y + 4}" class="marco"/>` + txt(X(k), H - 5, k + ' km', 'eixo', k === max ? 'end' : 'middle');
    }
    const na = UI.naPagina || new Set();
    for (const v of l) if (!na.has(v.t.id)) s += `<circle cx="${X(v.km)}" cy="${y}" r="5" class="pt ${situ(v.t)}"/>`;
    // destaques lado a lado, sem se cobrirem; a haste aponta o lugar exato na estrada
    const alto = l.filter((x) => na.has(x.t.id)).map((v) => ({ v, cx: X(v.km), bx: X(v.km) }));
    const vao = 96, min = x0 + 6, lim = W - 82;
    alto.forEach((a, i) => { a.bx = Math.max(a.cx, i ? alto[i - 1].bx + vao : min); });
    for (let i = alto.length - 1; i >= 0; i--) alto[i].bx = Math.min(alto[i].bx, i === alto.length - 1 ? lim : alto[i + 1].bx - vao);
    for (const { v, cx, bx } of alto) {
      const cy = 20;
      s += `<path d="M${bx} ${cy + 13} L${cx} ${y}" class="haste"/><circle cx="${cx}" cy="${y}" r="6" class="pt ${situ(v.t)}"/><circle cx="${bx}" cy="${cy}" r="14" class="bola ${situ(v.t)}"/>` + txt(bx, cy + 5, v.n, 'bn') + txt(bx + 18, cy + 6, v.km + ' km', 'kmr', 'start');
    }
    if (!l.length) s += txt(W / 2, y - 18, 'sem posição de caminhão para marcar a distância', 'leg');
    svg(el, W, H, s);
  }

  /* ---------- alertas ---------- */
  function alertas() {
    const out = [], tol = A().tol;
    for (const x of (S.A.seguiram || [])) out.push({ sev: 1, t: { id: x.id, delay: 0 }, ic: '↪', ti: `${x.name} seguiu sem descarregar`, d: `chegou ${String(x.chegada || '').slice(11, 16)} · carga ${fmtN(x.qtd)}: confirmar` });
    for (const t of ts()) {
      if (!t.chegou && t.noPrazo === false) out.push({ sev: 1, t, ic: '⏰', ti: `${t.name} · ${dur(t.delay)}`, d: `${volH(t)} pacotes · ${LBL(t.status)}` });
      if (t.status === 'EM TRANSITO' && t.x.stale) out.push({ sev: 3, t, ic: '📡', ti: `${t.name} · sem sinal há ${span(t.x.pos.age)}`, d: 'sinal da Techis desatualizado' });
      if (t.x.yardMin != null && t.x.yardMin > 180 && t.grp === 'PATIO') out.push({ sev: 2, t, ic: '🏁', ti: `${t.name} · no pátio há ${span(t.x.yardMin)}`, d: 'sem deslacre registrado' });
      for (const c of t.checks) if (c.sev === 'err') out.push({ sev: 1, t, ic: '⛔', ti: t.name, d: c.m });
    }
    const f = (S.falhas || []).length;
    const visto = new Set();
    const l = out.filter((a) => { const k = a.t.id + a.ic + a.d; return visto.has(k) ? false : visto.add(k); }).sort((a, b) => a.sev - b.sev || (b.t.delay || 0) - (a.t.delay || 0));
    return { l, falhas: f, tol };
  }
  function renderAlertas() {
    const corpo = $('alCorpo'), { l } = alertas();
    $('alResumo').innerHTML = l.length ? `<b>${l.length}</b>` : '';
    if (!l.length) { $('alPag').innerHTML = ''; por(corpo, '<p class="vazio ok">✔ Nenhum alerta neste período.</p>'); return; }
    por(corpo, paginar(corpo, l, 48, 'alPag').map((a) => `<div class="al s${a.sev}"><span>${a.ic}</span><div><b>${esc(a.ti)}</b><small>${esc(a.d)}</small></div></div>`).join(''));
  }

  /* ---------- gráficos desenhados no tamanho exato do quadro ---------- */
  const svg = (el, w, h, corpo) => por(el, `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${corpo}</svg>`);
  const txt = (x, y, t, cls, anc) => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" class="${cls || ''}" text-anchor="${anc || 'middle'}">${t}</text>`;
  const ret = (x, y, w, h, cor, extra) => `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${Math.max(0, w).toFixed(1)}" height="${Math.max(0, h).toFixed(1)}" fill="${cor}" ${extra || ''}/>`;
  const curto = (n) => (n >= 1000 ? (n / 1000).toFixed(n >= 99500 ? 0 : 1).replace('.', ',') + 'k' : String(Math.round(n || 0)));
  function legenda(itens, x, y) { let s = ''; for (const [nome, cor] of itens) { s += ret(x, y - 9, 10, 10, cor) + txt(x + 14, y, nome, 'leg', 'start'); x += 22 + nome.length * 6.3; } return s; }

  function renderHoras() {
    const el = $('horas'), W = el.clientWidth, H = el.clientHeight; if (!W || !H) return;
    const S0 = A().scopes[UI.scope], cols = S0.hours.map((h) => ({ h, g: { DESC: 0, DESCG: 0, PATIO: 0, TRANS: 0, CARGA: 0 }, tot: 0, n: 0 }));
    for (const t of ts()) { const c = cols.find((x) => x.h === t.parrDate.getUTCHours()); if (!c) continue; c.g[t.grp] += t.vol; c.tot += t.vol; c.n++; }
    const ideal = Math.round(A().totalVol / 24), mx = Math.max(1, ideal * 1.1, ...cols.map((c) => c.tot));
    const topo = 34, pe = 36, alt = H - topo - pe, passo = W / cols.length, agora = D.now().getUTCHours(), hoje = S.day === D.now().toISOString().slice(0, 10);
    let s = legenda(Object.keys(COR).map((k) => [NOMES[k], COR[k]]), 4, 14);
    cols.forEach((c, i) => {
      const x = i * passo + passo * 0.14, w = passo * 0.72; let y = topo + alt;
      if (hoje && agora === c.h) s += ret(i * passo, topo - 8, passo, alt + 8 + pe, 'var(--agora)');
      for (const k of Object.keys(COR)) { const h = alt * c.g[k] / mx; if (h) { y -= h; s += ret(x, y, w, h, COR[k]); } }
      if (c.tot) { const cx = x + w / 2; s += passo >= 40 ? txt(cx, y - 5, curto(c.tot), 'val') : `<text class="val" transform="translate(${(cx + 4).toFixed(1)},${(y - 4).toFixed(1)}) rotate(-90)">${curto(c.tot)}</text>`; }
      s += txt(i * passo + passo / 2, H - 20, p2(c.h), 'eixo') + (c.n ? txt(i * passo + passo / 2, H - 4, c.n, 'eixo fraco') : '');
    });
    const yi = topo + alt - alt * ideal / mx;
    s += `<line x1="0" x2="${W}" y1="${yi}" y2="${yi}" class="ideal"/>`;
    $('horaSub').textContent = `ideal ${fmtN(ideal)}/h · embaixo: viagens`;
    svg(el, W, H, s);
  }
  function renderAcum() {
    const el = $('acum'), W = el.clientWidth, H = el.clientHeight; if (!W || !H) return;
    const l = ts(), [y, m, d] = S.day.split('-').map(Number), d0 = Date.UTC(y, m - 1, d);
    const j = UI.scope === 'DIA' ? { ini: 0, fim: 1440 } : JC.JANELAS[UI.scope];
    const a = d0 + j.ini * MIN, b = d0 + j.fim * MIN, agora = D.now().getTime(), total = sumV(l);
    if (!total) { por(el, '<p class="vazio">Sem volume no período.</p>'); $('acumSub').textContent = ''; return; }
    const mL = 36, mR = 6, topo = 56, pe = 18, X = (t) => mL + ((Math.min(b, Math.max(a, t)) - a) / (b - a)) * (W - mL - mR), Y = (v) => topo + (H - topo - pe) * (1 - v / total);
    const plano = l.map((t) => ({ t: t.parrDate.getTime(), v: t.vol })).sort((p, q) => p.t - q.t);
    const real = l.filter((t) => t.chegou).map((t) => ({ t: quando(t).getTime(), v: t.vol })).sort((p, q) => p.t - q.t);
    const prev = l.filter((t) => !t.chegou).map((t) => ({ t: Math.max(quando(t).getTime(), agora), v: t.vol })).sort((p, q) => p.t - q.t);
    const soma = (ev, ate) => ev.reduce((s, e) => (e.t <= ate ? s + e.v : s), 0);
    const degrau = (ev, v0, t0, t1) => { let v = v0, pts = [[X(t0), Y(v)]]; for (const e of ev) { if (e.t < t0 || e.t > t1) continue; pts.push([X(e.t), Y(v)]); v += e.v; pts.push([X(e.t), Y(v)]); } pts.push([X(t1), Y(v)]); return pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' '); };
    const tn = Math.min(Math.max(agora, a), b), rn = soma(real, agora), pn = soma(plano, agora), dif = rn - pn;
    let s = txt(2, 20, curto(pn), 'big', 'start') + txt(2, 35, 'plano agora', 'leg', 'start') + txt(W * 0.37, 20, curto(rn), 'big verde', 'start') + txt(W * 0.37, 35, 'chegou', 'leg', 'start') + txt(W * 0.7, 20, (dif > 0 ? '+' : dif < 0 ? '−' : '') + curto(Math.abs(dif)), 'big ' + (dif < 0 ? 'vermelho' : 'verde'), 'start') + txt(W * 0.7, 35, dif < 0 ? 'abaixo' : 'acima', 'leg', 'start');
    for (const f of [0, 0.5, 1]) s += `<line x1="${mL}" x2="${W - mR}" y1="${Y(total * f)}" y2="${Y(total * f)}" class="grade"/>` + txt(mL - 5, Y(total * f) + 4, curto(total * f), 'eixo', 'end');
    for (let k = 0; k <= 4; k++) { const t = a + (b - a) * k / 4, q = new Date(t); s += txt(X(t), H - 5, p2(q.getUTCHours()) + 'h', 'eixo', k === 4 ? 'end' : 'middle'); }
    s += `<path d="${degrau(plano, 0, a, b)}" class="ln plano"/><path d="${degrau(prev, rn, tn, b)}" class="ln prev"/><path d="${degrau(real, 0, a, tn)}" class="ln real"/>`;
    if (agora >= a && agora <= b) s += `<line x1="${X(agora)}" x2="${X(agora)}" y1="${topo - 6}" y2="${H - pe}" class="agora"/>`;
    s += legenda([['chegou', 'var(--c-desc)'], ['previsto', 'var(--c-trans)'], ['plano', 'var(--muted)']], 2, 50);
    $('acumSub').textContent = `total ${fmtN(total)}`;
    svg(el, W, H, s);
  }
  function renderSemana() {
    const el = $('sem'), W = el.clientWidth, H = el.clientHeight; if (!W || !H || !root.SEMANA) return;
    const M = root.SEMANA.dados();
    if (!M) { $('semResumo').textContent = ''; por(el, `<p class="vazio">${S.demo ? 'Sem este quadro na demonstração.' : 'Lendo 15 dias no JMS: a primeira vez leva cerca de um minuto.'}</p>`); return; }
    const total = (d) => (d.rel < 0 ? d.recebido : d.recebido + d.confirmado + d.estimado);
    const soRef = (d) => d.rel > 0 && !total(d) && d.referencia;
    const mx = Math.max(1, ...M.dias.map((d) => Math.max(total(d), d.rel < 0 ? d.planejado : d.referencia || 0)));
    const topo = 46, pe = 34, alt = H - topo - pe, passo = W / M.dias.length;
    let s = legenda([['recebido', 'var(--c-desc)'], ['falta hoje', 'var(--c-trans)'], ['no JMS', 'var(--c-patio)'], ['estimado', 'var(--c-est)']], 0, 10);
    const valor = (cx, y, t, cls) => (passo >= 38 ? txt(cx, y - 4, t, cls) : `<text class="${cls}" transform="translate(${(cx + 4).toFixed(1)},${(y - 3).toFixed(1)}) rotate(-90)">${t}</text>`);
    M.dias.forEach((d, i) => {
      const x = i * passo + passo * 0.13, w = passo * 0.74, cx = i * passo + passo / 2; let y = topo + alt;
      if (d.rel === 0) s += ret(i * passo, topo - 16, passo, H - topo + 16, 'var(--agora)');
      const parte = (v, cor) => { const h = alt * v / mx; if (h) { y -= h; s += ret(x, y, w, h, cor); } };
      if (soRef(d)) parte(d.referencia, 'var(--c-ref)');
      else { if (d.rel <= 0) parte(d.recebido, 'var(--c-desc)'); if (d.rel >= 0) { parte(d.confirmado, d.rel === 0 ? 'var(--c-trans)' : 'var(--c-patio)'); parte(d.estimado, 'var(--c-est)'); } }
      if (d.rel < 0 && d.planejado) { const yp = topo + alt - alt * d.planejado / mx; s += `<line x1="${x}" x2="${x + w}" y1="${yp}" y2="${yp}" class="traco"/>`; y = Math.min(y, yp); }
      const v = soRef(d) ? d.referencia : total(d);
      s += valor(cx, y, v ? curto(v) : '—', soRef(d) ? 'val fraco' : 'val');
      s += txt(cx, H - 19, d.dia.slice(8, 10), d.rel === 0 ? 'eixo forte' : 'eixo') + (d.atrasadas ? txt(cx, H - 4, d.atrasadas, 'eixo vermelho') : '');
    });
    const am = M.dias.find((d) => d.rel === 1);
    $('semResumo').innerHTML = `média ${curto(M.media7)}/dia · amanhã <b>${curto(am.confirmado + am.estimado)}</b> · <span class="ruim">nº = atrasados</span>`;
    svg(el, W, H, s);
  }

  /* ---------- mapa ---------- */
  let camada = null;
  /* destaque (número, km, pacotes e hora) para os veículos dos cartões na tela; os demais são pontos, para o mapa não embolar */
  function pinos() {
    if (!MAP.ready || !S.A || !root.L) return;
    if (!camada) camada = root.L.layerGroup().addTo(MAP.map);
    camada.clearLayers();
    if (!MAP.map._loaded) return;
    const lista = proximas().map((t, i) => ({ t, n: i + 1 })).filter((x) => x.t.x.pos);
    const ocupados = [], dst = D.dest(), na = UI.naPagina || new Set(), tam = MAP.map.getSize();
    const cor = (s) => (s === 'atr' ? '#FF3B52' : s === 'orig' ? '#A78BFA' : '#F59E0B');
    for (const { t } of lista) if (!na.has(t.id)) root.L.circleMarker([t.x.pos.lat, t.x.pos.lng], { radius: 5.5, color: '#fff', weight: 1.5, fillColor: cor(situ(t)), fillOpacity: 0.95, interactive: false }).addTo(camada);
    if (dst) { const q = MAP.map.latLngToContainerPoint([dst.lat, dst.lng]); ocupados.push({ x: q.x, y: q.y - 8, w: 96, h: 62 }); }
    const w = 150, h = 46;
    const fora = (a) => a.x - a.w / 2 < 2 || a.x + a.w / 2 > tam.x - 2 || a.y - a.h / 2 < 66 || a.y + a.h / 2 > tam.y - 2;
    const bate = (a) => fora(a) || ocupados.some((o) => Math.abs(a.x - o.x) < (a.w + o.w) / 2 && Math.abs(a.y - o.y) < (a.h + o.h) / 2);
    const DES = [[0, -38], [0, 38], [100, 0], [-100, 0], [90, -48], [-90, -48], [90, 48], [-90, 48], [0, -90], [0, 90], [180, -20], [-180, -20], [180, 50], [-180, 50], [0, -140], [0, 140], [250, 0], [-250, 0]];
    for (const { t, n } of lista.filter((x) => na.has(x.t.id))) {
      const p = t.x.pos, q = MAP.map.latLngToContainerPoint([p.lat, p.lng]), km = kmDe(t), s = situ(t);
      const d = DES.find((o) => !bate({ x: q.x + o[0], y: q.y + o[1], w, h })) || DES[0];
      ocupados.push({ x: q.x + d[0], y: q.y + d[1], w, h });
      const alvo = MAP.map.containerPointToLatLng([q.x + d[0], q.y + d[1]]);
      root.L.polyline([[p.lat, p.lng], alvo], { color: '#fff', weight: 2.5, opacity: 0.85, interactive: false }).addTo(camada);
      root.L.circleMarker([p.lat, p.lng], { radius: 7, color: '#fff', weight: 2.5, fillColor: cor(s), fillOpacity: 1, interactive: false }).addTo(camada);
      const html = `<div class="tvpin ${s}" style="width:${w - 6}px;height:${h - 4}px"><i>${n}</i><div><b>${km === null ? '—' : fmtN(km) + ' km'}</b><small>${t.vol ? curto(t.vol) + ' pct' : 'sem volume'} · ${etaTxt(t)}</small></div></div>`;
      root.L.marker(alvo, { icon: root.L.divIcon({ className: 'pinwrap', iconSize: [w - 6, h - 4], iconAnchor: [(w - 6) / 2, (h - 4) / 2], html }), zIndexOffset: 3000 - n, interactive: false }).addTo(camada);
    }
  }
  function enquadrar() {
    const dst = D.dest(), pts = proximas().filter((t) => t.x.pos).map((t) => [t.x.pos.lat, t.x.pos.lng]);
    if (dst) pts.push([dst.lat, dst.lng]);
    if (pts.length > 1) MAP.map.fitBounds(root.L.latLngBounds(pts), { paddingTopLeft: [95, 100], paddingBottomRight: [95, 45], maxZoom: 9, animate: false });
    else if (dst) MAP.map.setView([dst.lat, dst.lng], 7, { animate: false });
  }
  function renderMapa() {
    const l = ts(), dst = D.dest(), cam = proximas(), cs = cam.filter((t) => t.x.pos);
    const mov = cs.filter((t) => t.x.pos.vel > 5).length, km = Math.round(cs.reduce((s, t) => s + (t.x.kmLeft || 0), 0));
    const ate100 = cs.filter((t) => kmDe(t) !== null && kmDe(t) <= 100);
    por($('frota'), `<div><b>${fmtN(cam.length)}</b><small>veículos a chegar</small></div><div class="am"><b>${curto(sumV(cam))}</b><small>pacotes a caminho</small></div><div class="vd"><b>${fmtN(ate100.length)}</b><small>a menos de 100 km${ate100.length ? ' · ' + curto(sumV(ate100)) + ' pct' : ''}</small></div><div><b>${fmtN(mov)}<s>/${fmtN(cs.length)}</s></b><small>andando / com sinal</small></div><div><b>${km ? fmtN(km) : '—'}</b><small>km a rodar somados</small></div>`);
    const avisoMapa = UI.gpsProg || (!S.demo && !(S.cfg.tUser && S.cfg.tPass) ? 'sem Techis: informe em ⚙ para ver os caminhões' : UI.gpsMsg);
    por($('mapSub'), avisoMapa ? esc(avisoMapa) : '<span class="cores"><i class="cam"></i>a caminho <i class="orig"></i>na origem <i class="atr"></i>atrasado</span>');
    renderRegua();
    if (!MAP.ready) { $('noMap').hidden = false; $('noMap').textContent = 'Mapa indisponível.'; return; }
    const patio = l.filter((t) => t.grp === 'PATIO').length, descg = l.filter((t) => t.grp === 'DESCG').length;
    MAP.setDest(dst, base(), `${patio} no pátio · ${descg} descarregando`);
    const chave = cs.map((t) => t.id).sort().join() + UI.scope;
    if (chave !== UI.frota || Date.now() - UI.fitAt > 5 * 60e3) { UI.frota = chave; UI.fitAt = Date.now(); enquadrar(); }
    pinos();
  }

  /* ---------- desenho geral ---------- */
  function renderScopes() {
    por($('scopes'), ['DIA', 'T1', 'T2', 'T3'].map((k) => { const s = A().scopes[k], c = root.RECEBTELA.carteira(k), lendo = !c && root.RECEBTELA.carregando(); return `<button data-s="${k}" class="${UI.scope === k ? 'on' : ''} ${k}"><b>${k === 'DIA' ? 'Dia todo' : k} · ${lendo ? '…' : curto(c ? c.previsto : s.vol)}</b><small>${lendo ? 'carregando' : pc(c ? pct1(c.recebido, c.previsto) : s.pctDescBipe) + ' desc.'} · ${s.comDado ? pc(s.pontProj) : '—'} prazo</small></button>`; }).join(''));
  }
  function desenhar() {
    if (!S.A) return;
    renderScopes(); renderKpis(); renderVivo(); renderVeiculos(); renderAlertas(); renderHoras(); renderAcum(); renderSemana(); renderMapa();
    $('baseLbl').textContent = `MG ${base()}${S.demo ? ' · DEMONSTRAÇÃO com dados fictícios' : ''}`;
    estado(); barraCarga();
  }
  const barraCarga = () => root.RECEBTELA.desenharCarga({ ocupado: UI.busy, buscaEm: UI.buscaEm });
  const renderLive = () => { if (!S.A) return; D.derive(); desenhar(); };
  function estado() {
    if (!S.loadedAt) return;
    const min = Math.max(0, Math.round((Date.now() - S.loadedAt.getTime()) / 60000));
    $('updTxt').textContent = UI.busy ? 'atualizando…' : min ? `JMS lido há ${min} min` : 'JMS lido agora';
  }
  function aviso(t, erro) { const el = $('msg'); el.hidden = !t; el.className = erro ? 'erro' : ''; el.textContent = t || ''; }

  /* ---------- leitura ---------- */
  async function atualizar() {
    if (UI.busy) return;
    UI.busy = true; UI.buscaEm = Date.now(); $('updTxt').textContent = 'atualizando…'; barraCarga();
    try {
      if (!S.A) aviso('Buscando as viagens no JMS…');
      await D.load();
      D.falhas && D.falhas();
      aviso(S.A.trips.length ? '' : 'Nenhuma viagem com chegada planejada nesse dia.');
      desenhar();
      gps(true);
    } catch (e) { aviso((e && e.message) || String(e), true); }
    finally { UI.busy = false; UI.nextAt = Date.now() + Math.max(60, Number(S.cfg.auto) || 300) * 1000; estado(); barraCarga(); }
  }
  async function gps(comRotas) {
    try {
      let ult = 0;
      const r = await D.syncGps((n, tot) => { UI.gpsProg = n < tot ? `rastreio ${n} de ${tot}` : null; if (n === tot || n - ult >= 5) { ult = n; try { renderLive(); } catch (_) { /* segue */ } } });
      UI.gpsProg = null; UI.gpsMsg = r && r.skipped ? r.skipped : null;
      renderLive();
      if (await D.reverseAll()) renderLive();
      if (comRotas && S.cfg.osrm) { await D.routesForFleet(() => {}); renderLive(); }
    } catch (e) { UI.gpsMsg = 'Rastreio Techis: ' + ((e && e.message) || e); renderLive(); }
    UI.gpsNextAt = Date.now() + 60000;
  }
  let seg = 0;
  function relogio() {
    const n = D.now(); seg++;
    $('clock').textContent = `${p2(n.getUTCHours())}:${p2(n.getUTCMinutes())}:${p2(n.getUTCSeconds())}`;
    barraCarga();
    // virou o dia com a TV ligada: passa sozinho para o dia novo
    if (!S.demo && UI.seguirHoje && S.day !== root.U.todayWall()) { S.day = root.U.todayWall(); $('day').value = S.day; S.A = null; atualizar(); return; }
    if (UI.nextAt && Date.now() >= UI.nextAt && !UI.busy && !document.hidden) atualizar();
    else if (S.A && UI.gpsNextAt && Date.now() > UI.gpsNextAt && !UI.busy && !document.hidden) { UI.gpsNextAt = Date.now() + 60000; gps(false); }
    if (!S.A) return;
    if (seg % 30 === 0) renderLive();
    else if (seg % 2 === 0) { renderVivo(); renderVeiculos(); renderAlertas(); estado(); }
    if (seg % 10 === 0) renderSemana();
  }
  const trocarDia = (d) => { S.day = d; $('day').value = d; UI.seguirHoje = d === root.U.todayWall(); S.A = null; atualizar(); };
  function tema(t) { UI.theme = t; document.documentElement.setAttribute('data-theme', t); root.U.store.set({ tvTema: t }); if (MAP.setTheme) MAP.setTheme(t); UI.frota = ''; if (S.A) desenhar(); }

  async function iniciar() {
    S.demo = /[?&]demo=1/.test(location.search);
    await D.loadCfg();
    const sv = await root.U.store.get(['tvTema']);
    UI.theme = sv.tvTema || 'dark'; document.documentElement.setAttribute('data-theme', UI.theme);
    S.day = root.U.todayWall(); $('day').value = S.day;
    encaixar(); window.addEventListener('resize', () => { encaixar(); if (S.A) setTimeout(desenhar, 160); });
    if (!MAP.init($('map'), () => {})) { $('noMap').hidden = false; $('noMap').textContent = 'Biblioteca do mapa não carregou.'; }
    else MAP.setTheme(UI.theme);
    $('scopes').addEventListener('click', (e) => { const b = e.target.closest('[data-s]'); if (!b) return; UI.scope = b.dataset.s; UI.frota = ''; desenhar(); });
    $('day').addEventListener('change', (e) => { if (e.target.value) trocarDia(e.target.value); });
    $('dPrev').onclick = () => trocarDia(root.U.addDays(S.day, -1));
    $('dNext').onclick = () => trocarDia(root.U.addDays(S.day, 1));
    $('dToday').onclick = () => trocarDia(root.U.todayWall());
    $('btnRefresh').onclick = () => atualizar();
    $('btnTheme').onclick = () => tema(UI.theme === 'dark' ? 'light' : 'dark');
    $('btnTv').onclick = async () => {
      try { if (root.top !== root) throw new Error('dentro do Hub'); const w = await chrome.windows.getCurrent(); await chrome.windows.update(w.id, { state: w.state === 'fullscreen' ? 'maximized' : 'fullscreen' }); }
      catch (_) { if (document.fullscreenElement) document.exitFullscreen(); else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen(); }
    };
    $('btnCfg').onclick = () => {
      const c = S.cfg;
      $('cBaseCode').value = c.baseCode; $('cBaseSimple').value = c.baseSimple; $('cBack').value = c.back; $('cTol').value = c.tol; $('cDest').value = c.dest; $('cAuto').value = String(c.auto || 300);
      $('cTUser').value = c.tUser; $('cTPass').value = c.tPass; $('cOsrm').checked = c.osrm; $('cGeo').checked = c.geo;
      $('cfg').showModal();
    };
    $('cfgForm').addEventListener('submit', async (e) => {
      if (e.submitter && e.submitter.value !== 'ok') return;
      const c = S.cfg;
      c.baseCode = $('cBaseCode').value.trim() || c.baseCode; c.baseSimple = $('cBaseSimple').value.trim() || c.baseSimple;
      c.back = Math.max(1, Math.min(10, Number($('cBack').value) || 4)); c.tol = Math.max(0, Math.min(120, Number($('cTol').value) || 0));
      c.auto = Number($('cAuto').value) || 300; c.dest = $('cDest').value.trim(); c.tUser = $('cTUser').value.trim(); c.tPass = $('cTPass').value; c.osrm = $('cOsrm').checked; c.geo = $('cGeo').checked;
      await D.saveCfg(); S.gpsCache = {}; S.routes = {};
      atualizar();
    });
    setInterval(relogio, 1000); relogio();
    if (root.AOVIVO) await root.AOVIVO.iniciar({ renderLive });
    // recebido bipe a bipe, em todos os veículos: o mesmo contador do Painel de Recebimento
    if (root.RECEBIDO && !S.demo) root.RECEBIDO.iniciar({ dia: () => S.day, base: () => S.cfg.baseCode, mudou: () => { if (S.A) desenhar(); else barraCarga(); }, noPainel: () => (S.A && S.items && S.A.day === S.day ? new Set(S.A.trips.map((t) => t.id)) : null) });
    await atualizar();
  }
  root.TV = { UI, desenhar, atualizar };
  iniciar();
})(window);
