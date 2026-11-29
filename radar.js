'use strict';
/* EXPEDIDO, NÃO CHEGOU (tela). Lê sozinho: o dia escolhido primeiro (hoje ao abrir), depois o resto do mês e o mês anterior,
   para os comparativos. Guarda cada dia no computador e relê sozinho o que ainda pode mudar. Somente leitura no JMS.
   Contas e regra em naochegcore.js. */
(function () {
  const N = window.NAOCHEG, BASE = '53102', PARALELO = 3;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf = (n) => (n == null ? '—' : Number(n).toLocaleString('pt-BR'));
  const pc = (n) => (n == null ? '—' : n.toFixed(n < 1 ? 2 : 1).replace('.', ',') + '%');
  const br = (d) => d.slice(8, 10) + '/' + d.slice(5, 7);
  const hora = (s) => (s ? br(s) + ' ' + s.slice(11, 16) : '—');
  const hoje = () => N.agoraBR().slice(0, 10);
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const nomeMes = (m) => MESES[Number(m.slice(5, 7)) - 1] + '/' + m.slice(0, 4);
  const mesAnterior = (m) => { const d = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 2, 1)); return d.toISOString().slice(0, 7); };
  const diasDoMes = (m) => { const n = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).getUTCDate(); return Array.from({ length: n }, (_, i) => m + '-' + N.p2(i + 1)); };
  const temExtensao = !!(window.chrome && chrome.storage && chrome.storage.local && chrome.scripting);

  const S = { dia: hoje(), base: '', dias: {}, lista: null, listaEm: 0, lendo: false, parar: false, progresso: null, erro: '', semSessao: false, aberto: '', limite: 200 };

  // ---------- JMS (somente consulta) ----------
  class SemSessao extends Error {}
  async function token() {
    try { const r = await chrome.storage.session.get('token'); return String(r.token || '').replace(/^\s*(authtoken:?)\s*/i, '').trim(); } catch (_) { return ''; }
  }
  async function buscar(url, init) {
    let abas = []; try { abas = await chrome.tabs.query({ url: 'https://jmsbr.jtjms-br.com/*' }); } catch (_) {}
    if (abas.length) {
      try {
        const [res] = await chrome.scripting.executeScript({ target: { tabId: abas[0].id }, args: [url, init], func: async (u, i) => { try { const r = await fetch(u, i); return { status: r.status, texto: await r.text() }; } catch (e) { return { erro: String(e) }; } } });
        const r = res && res.result;
        if (r && !r.erro) return { status: r.status, json: JSON.parse(r.texto) };
      } catch (_) {}
    }
    const r = await fetch(url, init);
    return { status: r.status, json: await r.json() };
  }
  async function api(caminho, rota, { q, corpo } = {}) {
    const tk = await token();
    if (!tk) throw new SemSessao('sem sessão do JMS: abra o JMS neste Chrome e entre com o seu usuário');
    let ultimo = '';
    for (let t = 0; t < 3; t++) {
      if (t) await new Promise((r) => setTimeout(r, 2000 * t));
      try {
        const init = { method: corpo ? 'POST' : 'GET', headers: { authToken: tk, lang: 'PT', langType: 'PT', timezone: 'GMT-0300', routeName: rota, 'Content-Type': 'application/json;charset=UTF-8' } };
        if (corpo) init.body = JSON.stringify(corpo);
        let relogio; const limite = new Promise((_, no) => { relogio = setTimeout(() => no(new Error('o JMS não respondeu em 90 s')), 90000); });
        let r; try { r = await Promise.race([buscar(N.GW + caminho + (q ? '?' + new URLSearchParams(q) : ''), init), limite]); } finally { clearTimeout(relogio); }
        const j = r.json || {};
        if (r.status === 401 || r.status === 403 || j.code === 401 || (j.code !== 1 && /token|login|expir|登录/i.test(String(j.msg || '')))) throw new SemSessao('sessão do JMS expirada: entre no JMS de novo');
        if (j.code !== 1) { ultimo = 'o JMS respondeu: ' + String(j.msg || 'sem mensagem').slice(0, 120) + ' (código ' + j.code + ')'; continue; }
        return j.data || {};
      } catch (e) { if (e instanceof SemSessao) throw e; ultimo = String((e && e.message) || e); }
    }
    throw new Error(ultimo);
  }

  // ---------- guarda ----------
  const diaVazio = (d) => ({ dia: d, viagens: {}, previstas: null, completo: false, lidoEm: '' });
  async function carregarGuardado() {
    if (!temExtensao) return;
    const g = await chrome.storage.local.get(null);
    for (const k in g) if (k.startsWith('ncDia:')) S.dias[k.slice(6)] = g[k];
  }
  const gravarDia = (d) => (temExtensao ? chrome.storage.local.set({ ['ncDia:' + d]: S.dias[d] }) : null);

  /** do mais importante para o resto: o dia da tela, o mês dele de trás para a frente e o mês anterior */
  function ordemDosDias() {
    const m = S.dia.slice(0, 7), h = hoje();
    const l = [S.dia].concat(diasDoMes(m).reverse(), diasDoMes(mesAnterior(m)).reverse()).filter((d) => d <= h);
    return [...new Set(l)];
  }

  async function atualizar(forcar) {
    if (!temExtensao || S.lendo) { if (S.lendo) S.denovo = true; return; }
    S.lendo = true; S.erro = ''; S.semSessao = false; S.parar = false;
    try {
      const dias = ordemDosDias(), de = N.somaDia(dias.slice().sort()[0], -10), ate = hoje();
      if (forcar || !S.lista || S.lista.de > de || Date.now() - S.listaEm > 4.5 * 60e3) {
        S.progresso = { texto: 'listando as viagens no JMS…' }; desenhar();
        S.lista = { de, viagens: await N.listar(api, BASE, de, ate) }; S.listaEm = Date.now();
      }
      const porDia = new Map(), passagem = [];
      for (const v of S.lista.viagens) {
        if (v.tipo === 'passagem') { passagem.push(v); continue; }
        const d = N.candidata(v, BASE); if (!d) continue;
        if (!porDia.has(d)) porDia.set(d, []); porDia.get(d).push(v);
      }
      let feitos = 0;
      for (const d of dias) {
        if (S.parar || S.denovo) break;
        const g = S.dias[d] || (S.dias[d] = diaVazio(d)), alvo = porDia.get(d) || [];
        // rota de passagem só se sabe o dia depois de abrir: confere as criadas até 4 dias antes
        const pas = passagem.filter((v) => { const ini = String(v.r.actualDepartureTime || v.r.plannedDepartureTime || '').slice(0, 10); return ini && ini <= d && ini >= N.somaDia(d, -3) && !(g.vistas || {})[v.id] && N.precisaReler(g.viagens[v.id]); });
        const fila = alvo.filter((v) => (forcar && d === S.dia) || N.precisaReler(g.viagens[v.id])).concat(pas);
        g.previstas = alvo.length;
        let n = 0, falhas = 0;
        const um = async () => {
          while (fila.length && !S.parar) {
            const v = fila.shift();
            try {
              const t = await N.lerViagem(api, BASE, v);
              if (t && t.dia === d) g.viagens[v.id] = t;
              // passagem de outro dia (anterior), ou deste dia sem nada faltando, não precisa ser aberta de novo
              if (v.tipo === 'passagem' && t && (t.dia < d || (t.dia === d && !t.falta))) (g.vistas || (g.vistas = {}))[v.id] = 1;
            } catch (e) { if (e instanceof SemSessao) throw e; falhas++; }
            S.progresso = { texto: `lendo ${br(d)}: viagem ${++n} · ${feitos} de ${dias.length} dias prontos`, valor: feitos / dias.length };
            if (d === S.dia) desenharDepois();
          }
        };
        await Promise.all(Array.from({ length: PARALELO }, um));
        g.completo = !falhas && alvo.every((v) => g.viagens[v.id]); g.falhas = falhas; g.lidoEm = N.agoraBR();
        await gravarDia(d); feitos++; desenharDepois();
      }
    } catch (e) { S.semSessao = e instanceof SemSessao; S.erro = String((e && e.message) || e).slice(0, 200); }
    S.lendo = false; S.progresso = null; desenhar();
    if (S.denovo) { S.denovo = false; atualizar(); }
  }

  // ---------- contas da tela ----------
  const viagensDe = (d) => (S.dias[d] ? Object.values(S.dias[d].viagens) : []);
  const filtrar = (l) => (S.base ? l.filter((t) => t.origens.some((o) => o.nome === S.base)) : l);
  const temDia = (d) => !!(S.dias[d] && S.dias[d].lidoEm && (S.dias[d].completo || viagensDe(d).length));
  /** falta de um dia (de uma base, se escolhida): null = dia ainda não lido, nunca zero no lugar do que falta */
  function faltaDoDia(d, base) {
    if (!temDia(d)) return null;
    let total = 0, movimento = 0;
    for (const t of viagensDe(d)) {
      const n = base ? t.origens.filter((o) => o.nome === base).reduce((s, o) => s + o.falta, 0) : t.falta;
      total += n; if (N.situacao(t).chave === 'movimento') movimento += n;
    }
    return { total, movimento, completo: S.dias[d].completo };
  }
  function periodo(dias) {
    const lidos = dias.filter(temDia);
    return { dias: dias.length, lidos: lidos.length, soma: N.somar(lidos.flatMap(viagensDe)) };
  }
  const seta = (a, b) => {
    if (a == null || b == null) return '<span class="nc-var">sem base de comparação</span>';
    if (!b) return a ? '<span class="nc-var ruim">▲ antes era zero</span>' : '<span class="nc-var">igual (zero)</span>';
    const d = ((a - b) / b) * 100;
    if (Math.abs(d) < 0.5) return '<span class="nc-var">igual</span>';
    return `<span class="nc-var ${d > 0 ? 'ruim' : 'bom'}">${d > 0 ? '▲' : '▼'} ${Math.abs(d).toFixed(0)}%</span>`;
  };

  // ---------- desenho ----------
  let adiado = 0;
  function desenharDepois() { if (!adiado) adiado = setTimeout(() => { adiado = 0; desenhar(); }, 600); }
  function estado() {
    const cx = $('ncEstado');
    if (!temExtensao) { cx.className = 'nc-estado erro'; cx.innerHTML = 'Esta tela só lê o JMS dentro da extensão no Chrome.'; return; }
    if (S.erro) { cx.className = 'nc-estado erro'; cx.innerHTML = `<b>${S.semSessao ? 'Sem sessão do JMS.' : 'Não consegui ler o JMS.'}</b> ${esc(S.erro)}. A tela tenta de novo sozinha.`; return; }
    if (S.progresso) { cx.className = 'nc-estado lendo'; cx.innerHTML = `<span>${esc(S.progresso.texto)}</span>${S.progresso.valor == null ? '' : `<progress max="1" value="${S.progresso.valor}"></progress>`}`; return; }
    const g = S.dias[S.dia];
    cx.className = 'nc-estado ok';
    cx.innerHTML = g && g.lidoEm ? `<span>Lido do JMS em ${hora(g.lidoEm)} · atualiza sozinho a cada 5 minutos${g.falhas ? ` · ${g.falhas} viagem(ns) sem leitura` : ''}</span>` : '<span>Aguardando a leitura…</span>';
  }
  function cartoes() {
    const lidas = filtrar(viagensDe(S.dia)), r = N.somar(lidas), sel = S.base ? r.origens.get(S.base) : null;
    const falta = faltaDoDia(S.dia, S.base), ontem = faltaDoDia(N.somaDia(S.dia, -1), S.base);
    const sete = Array.from({ length: 7 }, (_, i) => faltaDoDia(N.somaDia(S.dia, -i - 1), S.base)).filter((x) => x && x.completo);
    const media = sete.length >= 3 ? sete.reduce((s, x) => s + x.total, 0) / sete.length : null;
    const comFalta = lidas.filter((t) => (S.base ? t.origens.some((o) => o.nome === S.base && o.falta) : t.falta));
    const pct = sel ? (sel.carregados ? (sel.faltaComBase / sel.carregados) * 100 : null) : r.pct;
    const card = (cls, rot, v, sub) => `<div class="nc-card ${cls}"><label>${rot}</label><b>${v}</b><span>${sub}</span></div>`;
    $('ncCartoes').innerHTML =
      card('forte', `Expedido e não chegou · ${br(S.dia)}`, falta ? nf(falta.total) : '—', !falta ? 'dia ainda não lido' : falta.movimento ? `${nf(falta.total - falta.movimento)} fechados · ${nf(falta.movimento)} ainda podem descer` : 'pacotes, em viagens concluídas') +
      card('', 'Viagens concluídas com falta', falta ? `${nf(comFalta.length)}<small> de ${nf(lidas.length)}</small>` : '—', r.conferir ? `${nf(r.conferir)} pacotes em viagem para conferir` : 'chegada ao CGE neste dia') +
      card('', 'Sobre o que foi carregado', falta ? pc(pct) : '—', falta ? `${nf(sel ? sel.carregados : r.carregados)} pacotes carregados para cá` : '&nbsp;') +
      card('', 'Contra o dia anterior', ontem && falta ? nf(ontem.total) : '—', ontem && falta ? `${seta(falta.total, ontem.total)} em relação a ${br(N.somaDia(S.dia, -1))}` : 'dia anterior ainda não lido') +
      card('', 'Contra a média de 7 dias', media == null ? '—' : nf(Math.round(media)), media == null || !falta ? 'precisa de pelo menos 3 dias lidos' : `${seta(falta.total, media)} · ${sete.length} dias na média`);
  }
  function graficoDias() {
    const dias = Array.from({ length: 31 }, (_, i) => N.somaDia(S.dia, i - 30));
    const v = dias.map((d) => faltaDoDia(d, S.base)), mx = Math.max(1, ...v.map((x) => (x ? x.total : 0)));
    $('ncDias').innerHTML = dias.map((d, i) => {
      const x = v[i];
      return `<button type="button" class="nc-col ${d === S.dia ? 'sel' : ''} ${x ? '' : 'sem'}" data-dia="${d}" title="${br(d)}: ${x ? nf(x.total) + ' não chegaram' + (x.movimento ? ' (' + nf(x.movimento) + ' ainda podem descer)' : '') + (x.completo ? '' : ' · leitura incompleta') : 'ainda não lido'}">
        <span class="nc-barra"><em style="bottom:${x ? (100 * x.total) / mx : 0}%">${x ? nf(x.total) : '–'}</em><i style="height:${x ? Math.max(x.total ? 2 : 0, (100 * x.total) / mx) : 0}%">${x && x.movimento ? `<u style="height:${(100 * x.movimento) / Math.max(1, x.total)}%"></u>` : ''}</i></span><b>${br(d)}</b></button>`;
    }).join('');
  }
  function graficoMes() {
    const m = S.dia.slice(0, 7), ant = mesAnterior(m), diaN = Number(S.dia.slice(8, 10));
    const atual = diasDoMes(m).filter((d) => d <= S.dia), mesmo = diasDoMes(ant).slice(0, diaN), inteiro = diasDoMes(ant);
    const linhas = [[`${nomeMes(m)} até ${br(S.dia)}`, periodo(atual), 'atual'], [`${nomeMes(ant)} · mesmo período`, periodo(mesmo), ''], [`${nomeMes(ant)} inteiro`, periodo(inteiro), 'claro']];
    const val = (p) => (S.base ? (p.soma.origens.get(S.base) || { falta: 0 }).falta : p.soma.falta);
    const mx = Math.max(1, ...linhas.map((l) => val(l[1])));
    $('ncMes').innerHTML = linhas.map(([rot, p, cls], i) => `<div class="nc-mes ${cls}"><span>${esc(rot)}</span><div><i style="width:${p.lidos ? (100 * val(p)) / mx : 0}%"></i></div><b>${p.lidos ? nf(val(p)) : '—'}</b><small>${p.lidos < p.dias ? `parcial: ${p.lidos} de ${p.dias} dias lidos` : `${p.dias} dias`}</small>${i === 0 ? '' : ''}</div>`).join('') +
      (linhas[0][1].lidos === linhas[0][1].dias && linhas[1][1].lidos === linhas[1][1].dias ? `<p class="nc-nota">Mesmo período: ${seta(val(linhas[0][1]), val(linhas[1][1]))}</p>` : '<p class="nc-nota">A variação aparece quando os dois períodos estiverem lidos por inteiro.</p>');
    return { atual, mesmo, inteiro, m, ant };
  }
  function tabelaBases(p) {
    const A = periodo(p.atual), M = periodo(p.mesmo), I = periodo(p.inteiro), D = N.somar(viagensDe(S.dia));
    const nomes = [...new Set([...A.soma.origens.keys(), ...I.soma.origens.keys()])];
    const de = (per, n) => per.soma.origens.get(n) || { falta: 0, viagens: 0, comFalta: 0, carregados: 0, faltaComBase: 0 };
    nomes.sort((a, b) => de(A, b).falta - de(A, a).falta || de(I, b).falta - de(I, a).falta);
    const mx = Math.max(1, ...nomes.map((n) => Math.max(de(A, n).falta, de(M, n).falta)));
    const comparavel = A.lidos === A.dias && M.lidos === M.dias;
    $('ncBases').innerHTML = !nomes.length ? '<p class="nc-nota">Nenhuma base lida ainda.</p>' : `<table class="nc-tab"><thead><tr><th>Base de origem</th><th class="r">${br(S.dia)}</th><th>${esc(nomeMes(p.m))} × mesmo período de ${esc(nomeMes(p.ant))}</th><th class="r">Variação</th><th class="r">${esc(nomeMes(p.ant))} inteiro</th><th class="r">Viagens com falta no mês</th><th class="r">% da carga no mês</th><th>Dia a dia no mês (em cima a quantidade, embaixo o dia)</th></tr></thead><tbody>${nomes.map((n) => {
      const a = de(A, n), b = de(M, n), c = de(I, n), dia = D.origens.get(n);
      const serie = p.atual.map((d) => faltaDoDia(d, n)), sx = Math.max(1, ...serie.map((x) => (x ? x.total : 0)));
      return `<tr class="${S.base === n ? 'sel' : ''}" data-base="${esc(n)}" tabindex="0"><td><b>${esc(n)}</b></td><td class="r">${temDia(S.dia) ? nf(dia ? dia.falta : 0) : '—'}</td>
        <td class="nc-duo"><span><i class="a" style="width:${(100 * a.falta) / mx}%"></i><em>${nf(a.falta)}</em></span><span><i class="b" style="width:${(100 * b.falta) / mx}%"></i><em>${M.lidos ? nf(b.falta) : '—'}</em></span></td>
        <td class="r">${comparavel ? seta(a.falta, b.falta) : '<span class="nc-var">lendo…</span>'}</td><td class="r">${I.lidos ? nf(c.falta) : '—'}</td><td class="r">${nf(a.comFalta)} de ${nf(a.viagens)}</td><td class="r">${pc(a.carregados ? (a.faltaComBase / a.carregados) * 100 : null)}</td>
        <td><div class="nc-mini">${serie.map((x, i) => `<span title="${br(p.atual[i])}: ${x ? nf(x.total) : 'não lido'}"><em>${x && x.total ? (x.total >= 1000 ? (x.total / 1000).toFixed(1).replace('.', ',') + 'k' : x.total) : ''}</em><i style="height:${x && x.total ? Math.max(2, (26 * x.total) / sx) : 0}px"></i><b>${Number(p.atual[i].slice(8))}</b></span>`).join('')}</div></td></tr>`;
    }).join('')}</tbody></table>`;
  }
  function tabelaViagens() {
    const l = filtrar(viagensDe(S.dia)).sort((a, b) => b.falta - a.falta || a.chegada.localeCompare(b.chegada));
    const g = S.dias[S.dia];
    $('ncViagensTit').textContent = `Viagens concluídas com chegada em ${br(S.dia)}${S.base ? ' · base ' + S.base : ''}`;
    $('ncViagens').innerHTML = !l.length ? `<p class="nc-nota">${g && g.completo ? 'Nenhuma viagem concluída para o MG CGE neste dia (até agora).' : 'Dia ainda sendo lido.'}</p>` : `<table class="nc-tab"><thead><tr><th>Viagem</th><th>Base de origem</th><th>Chegada ao CGE</th><th>Último bipe de descarga</th><th class="r">Carregados</th><th class="r">Não chegaram</th><th class="r">%</th><th>Situação</th></tr></thead><tbody>${l.map((t) => {
      const s = N.situacao(t), aberta = S.aberto === t.id;
      return `<tr class="${t.falta ? 'clic' : ''}" data-viagem="${esc(t.id)}" ${t.falta ? 'tabindex="0"' : ''}><td><b>${esc(t.nome || t.id)}</b><small>${esc(t.id)}${t.placa ? ' · ' + esc(t.placa) : ''}${t.tipo !== 'principal' ? ' · ' + (t.tipo === 'secundaria' ? 'secundária' : 'CGE no meio da rota') : ''}</small></td>
        <td>${t.origens.length > 1 ? t.origens.map((o) => `${esc(o.nome)} <small>${nf(o.falta)}</small>`).join('') : esc(t.origem)}</td><td>${hora(t.chegada)}</td><td>${hora(t.ultimaDescarga)}</td><td class="r">${t.carregados ? nf(t.carregados) : '—'}</td><td class="r"><b class="${t.falta ? 'nc-falta' : 'nc-zero'}">${nf(t.falta)}</b></td><td class="r">${t.carregados ? pc((t.falta / t.carregados) * 100) : '—'}</td>
        <td><span class="nc-sit ${s.chave}">${s.texto}</span>${t.exato ? '' : '<small>o JMS não entregou a lista inteira</small>'}</td></tr>${aberta ? `<tr class="nc-det"><td colspan="8">${pacotes(t)}</td></tr>` : ''}`;
    }).join('')}</tbody></table>`;
  }
  function pacotes(t) {
    const por = new Map(); for (const p of t.pacotes) por.set(p[1] || '(sem base de entrega)', (por.get(p[1] || '(sem base de entrega)') || 0) + 1);
    const sacas = new Set(t.pacotes.map((p) => p[2]).filter(Boolean)).size;
    return `<div class="nc-pac"><p><b>${nf(t.falta)} pacotes carregados e não descarregados</b> · ${nf(sacas)} saca(s) · bases de entrega: ${[...por].sort((a, b) => b[1] - a[1]).slice(0, 12).map((x) => `${esc(x[0])} <b>${nf(x[1])}</b>`).join(' · ')}${por.size > 12 ? ` · mais ${por.size - 12}` : ''}</p>
      <p><button type="button" data-copiar="${esc(t.id)}">Copiar os pedidos</button> <a href="enc.html?id=${encodeURIComponent(t.id)}">Abrir no Gerador ENC</a></p>
      <div class="nc-lista">${t.pacotes.slice(0, S.limite).map((p) => `<span title="Saca ${esc(p[2] || 'sem saca')}"><code>${esc(p[0])}</code> ${esc(p[1])}</span>`).join('')}</div>
      ${t.pacotes.length > S.limite ? `<p><button type="button" data-mais="1">Mostrar mais (${nf(t.pacotes.length - S.limite)} restantes)</button></p>` : ''}</div>`;
  }
  function desenhar() {
    $('ncData').value = S.dia; $('ncData').max = hoje(); $('ncProx').disabled = S.dia >= hoje();
    $('ncFiltro').innerHTML = S.base ? `<button type="button" data-limpar="1">Base: ${esc(S.base)} ✕</button>` : '';
    estado(); cartoes(); graficoDias(); const p = graficoMes(); tabelaBases(p); tabelaViagens();
    const l = filtrar(viagensDe(S.dia)).filter((t) => t.falta);
    $('ncEnc').disabled = !l.some((t) => N.situacao(t).chave === 'fechado'); $('ncExcel').disabled = !l.length;
  }

  // ---------- arquivos (só quando a pessoa clica) ----------
  function salvar(nome, bytes) {
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    const a = document.createElement('a'); a.href = url; a.download = nome; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  /** base ENC do dia: só viagens fechadas (as que ainda podem descer ou pedem conferência ficam de fora) */
  function baseEnc() {
    const l = filtrar(viagensDe(S.dia)).filter((t) => N.situacao(t).chave === 'fechado');
    const ids = [...new Set(l.flatMap((t) => t.pacotes.filter((p) => !S.base || (t.origens.find((o) => o.nome === S.base) || {}).codigo === p[3]).map((p) => p[0])))];
    if (!ids.length) return;
    const st = EncXlsx.stamp(), ch = EncXlsx.chunks(ids, 5000);
    if (ch.length === 1) salvar(EncXlsx.fileName(0, 1, st), EncXlsx.buildXlsx(ch[0]));
    else salvar(st + '.zip', EncXlsx.zip(ch.map((c, i) => [EncXlsx.fileName(i, ch.length, st), EncXlsx.buildXlsx(c)])));
    $('ncAviso').textContent = `Base ENC: ${nf(ids.length)} pedidos de ${l.length} viagem(ns) fechada(s).`;
  }
  async function excel() {
    const wb = new window.ExcelJS.Workbook(); wb.creator = 'Painel CGE';
    const folha = (nome, cab, linhas, larg) => {
      const ws = wb.addWorksheet(nome, { views: [{ state: 'frozen', ySplit: 1, showGridLines: false }] });
      ws.addRow(cab).eachCell((c) => { c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFC8102E' } }; c.alignment = { vertical: 'middle', wrapText: true }; });
      linhas.forEach((x) => ws.addRow(x)); larg.forEach((w, i) => { ws.getColumn(i + 1).width = w; });
      ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: linhas.length + 1, column: cab.length } };
      return ws;
    };
    const dia = filtrar(viagensDe(S.dia)), m = S.dia.slice(0, 7), A = periodo(diasDoMes(m).filter((d) => d <= S.dia)), M = periodo(diasDoMes(mesAnterior(m)));
    folha('Viagens do dia', ['Viagem', 'ID', 'Base de origem', 'Chegada ao CGE', 'Último bipe de descarga', 'Carregados', 'Não chegaram', 'Situação'], dia.map((t) => [t.nome, t.id, t.origens.map((o) => o.nome).join(' / '), t.chegada, t.ultimaDescarga, t.carregados || '', t.falta, N.situacao(t).texto]), [24, 20, 34, 20, 22, 13, 14, 38]);
    folha('Pacotes do dia', ['Pedido', 'Viagem', 'Base de origem', 'Base de entrega', 'Saca', 'Situação da viagem'], dia.flatMap((t) => t.pacotes.map((p) => [p[0], t.id, (t.origens.find((o) => o.codigo === p[3]) || {}).nome || t.origem, p[1], p[2], N.situacao(t).texto])), [22, 20, 28, 24, 22, 38]);
    folha('Dia a dia', ['Dia', 'Não chegaram', 'Ainda podem descer', 'Leitura'], diasDoMes(mesAnterior(m)).concat(diasDoMes(m)).filter((d) => d <= S.dia).map((d) => { const x = faltaDoDia(d, S.base); return [br(d), x ? x.total : '', x ? x.movimento : '', x ? (x.completo ? 'completa' : 'incompleta') : 'não lido']; }), [10, 15, 20, 14]);
    const nomes = [...new Set([...A.soma.origens.keys(), ...M.soma.origens.keys()])];
    folha('Bases por mês', ['Base de origem', nomeMes(m) + ' (até ' + br(S.dia) + ')', nomeMes(mesAnterior(m)), 'Viagens no mês', 'Viagens com falta no mês'], nomes.map((n) => { const a = A.soma.origens.get(n) || {}, b = M.soma.origens.get(n) || {}; return [n, a.falta || 0, b.falta || 0, a.viagens || 0, a.comFalta || 0]; }), [32, 24, 18, 16, 24]);
    folha('Como ler', ['Ponto', 'Explicação'], [['O que conta', 'Pacote carregado na origem para o MG CGE e sem bipe de descarga no CGE, em viagem que o JMS marca como concluída. É a lista "carregado sem descarga" da própria viagem.'], ['Dia', 'Dia da chegada da viagem ao CGE (check-in; sem ele, o deslacre).'], ['Ainda pode descer', 'A viagem teve bipe de descarga há menos de ' + N.PARADA_H + ' horas: o JMS já marca como concluída, mas a descarga continua.'], ['Conferir', 'O CGE bipou menos da metade da carga: pode ser descarga sem bipe, e não falta de pacote.'], ['Leitura dos meses', `${nomeMes(m)}: ${A.lidos} de ${A.dias} dias lidos · ${nomeMes(mesAnterior(m))}: ${M.lidos} de ${M.dias} dias lidos`]], [20, 130]).getColumn(2).alignment = { wrapText: true, vertical: 'top' };
    salvar(`Expedido_nao_chegou_${S.dia}.xlsx`, await wb.xlsx.writeBuffer());
  }

  // ---------- eventos ----------
  function irPara(d) { if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d > hoje()) return; S.dia = d; S.aberto = ''; S.limite = 200; desenhar(); atualizar(); }
  $('ncData').addEventListener('change', (e) => irPara(e.target.value));
  $('ncAnt').addEventListener('click', () => irPara(N.somaDia(S.dia, -1)));
  $('ncProx').addEventListener('click', () => irPara(N.somaDia(S.dia, 1)));
  $('ncHoje').addEventListener('click', () => irPara(hoje()));
  $('ncAtualizar').addEventListener('click', () => atualizar(true));
  $('ncEnc').addEventListener('click', baseEnc);
  $('ncExcel').addEventListener('click', () => excel().catch((e) => { $('ncAviso').textContent = 'Não consegui gerar o Excel: ' + e.message; }));
  document.querySelector('.nc').addEventListener('click', async (e) => {
    const alvo = (s) => e.target.closest(s);
    if (alvo('[data-limpar]')) { S.base = ''; desenhar(); return; }
    if (alvo('[data-dia]')) { irPara(alvo('[data-dia]').dataset.dia); return; }
    if (alvo('[data-copiar]')) { const t = viagensDe(S.dia).find((x) => x.id === alvo('[data-copiar]').dataset.copiar); if (t) { await navigator.clipboard.writeText(t.pacotes.map((p) => p[0]).join('\n')); $('ncAviso').textContent = nf(t.pacotes.length) + ' pedidos copiados.'; } return; }
    if (alvo('[data-mais]')) { S.limite += 800; tabelaViagens(); return; }
    if (alvo('.nc-det') || alvo('a')) return;
    if (alvo('[data-base]')) { const n = alvo('[data-base]').dataset.base; S.base = S.base === n ? '' : n; desenhar(); return; }
    const v = alvo('tr.clic'); if (v) { S.aberto = S.aberto === v.dataset.viagem ? '' : v.dataset.viagem; S.limite = 200; tabelaViagens(); }
  });
  document.querySelector('.nc').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('tr[data-base],tr.clic')) e.target.click(); });

  (async () => {
    await carregarGuardado();
    desenhar();
    atualizar();
    // de 5 em 5 minutos relê a lista e o que ainda pode mudar (com a tela visível)
    setInterval(() => { if (!document.hidden) atualizar(); }, 5 * 60e3);
  })();
})();
