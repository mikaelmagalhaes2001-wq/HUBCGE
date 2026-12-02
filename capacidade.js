// CAPACIDADE E CAUSA REAL dos prazos (SC→HUB e SC→SC). Lógica pura, sem DOM.
// 1) tempo de relógio por pacote em cada etapa (do relatório);
// 2) por janela e processo: o ritmo que precisava (sozinha e com a fila das janelas anteriores) contra o ritmo que a operação fez;
// 3) com o TEMPO IDEAL medido no rastreio do JMS (ritmo por posto de bipagem; um tempo informado vale mais): postos necessários por
//    turno e postos ao mesmo tempo para vencer cada janela, atividade por atividade, inclusive as manuais com bipe (ensacamento manual
//    com a criação da saca, e rejeito nas balanças 23, 24 e 25). Pela tela só se digita a quantidade de pessoas;
// 4) o veredito de cada janela: sem tempo, efeito dominó, ritmo, gente, distribuição de gente, ordem ou saída.
// O JMS NÃO traz pessoas (as contas são compartilhadas). O número calculado é o MÍNIMO de postos de bipagem no ritmo ideal: quem só
// movimenta carga, troca saca ou carrega sem bipar não aparece no rastreio. Presença nunca é presumida.
(function (root) {
  'use strict';
  const CR = () => root.CausaRaiz || (typeof require === 'function' ? require('./causaraiz.js') : null);
  const H = 3600000, M = 60000, PASSO = 5 * M, MIN_PISO = 15, MIN_REF = 30;
  const U = () => CR().util;
  const nf = v => U().nf(v);
  const dur = v => U().dur(v);
  const pc = (n, d) => U().pc(n, d);
  const med = a => U().mediana(a);
  const q = (a, p) => U().quantil(a, p);
  const dif = (a, b) => (a != null && b != null ? (a - b) / M : null);
  const saidaDe = x => (x.bipeSaida != null ? x.bipeSaida : x.saida);
  const dec = (v, c) => (v == null || !isFinite(v) ? '—' : v.toFixed(c == null ? 1 : c).replace('.', ','));
  const rit = v => (v == null || !isFinite(v) ? '—' : nf(Math.round(v)) + '/h');
  const calc = v => (v > 0 && v < 0.1 ? 'menos de 0,1' : dec(v));

  // processos que dá para medir; "interno" = triagem + ensacamento + carregamento (do pacote descarregado até o bipe de saída)
  const PROCESSOS = [
    { id: 'descarga', nome: 'Descarga', de: 'chegada do veículo', ate: 'pacote descarregado' },
    { id: 'interno', nome: 'Triagem, ensacamento e carregamento', de: 'pacote descarregado', ate: 'bipe de saída' }
  ];
  // linhas do quadro que o usuário preenche. volume = de onde sai o volume automático (null = só informado);
  // base = sobre qual volume a atividade é proporcional dentro do processo (para dimensionar a janela)
  // base = sobre qual volume a atividade é uma PARTE dentro do processo; ritmo = qual medida do rastreio dá o tempo ideal (null = só informado)
  const QUADRO = [
    { id: 'descarga', nome: 'Descarga com coletor e balança', processo: 'descarga', volume: 'descarga', base: 'entrada', ritmo: 'descarga', unidade: 'pacotes' },
    { id: 'inducao', nome: 'Alimentação da esteira (entradas do sorter)', processo: 'descarga', volume: 'inducao', base: 'entrada', ritmo: 'inducao', unidade: 'pacotes', seHouver: true },
    { id: 'triagem', nome: 'Triagem e ensacamento manual (com a criação da saca)', processo: 'interno', volume: 'ensacamento', base: 'ensacTotal', ritmo: 'ensacamento', unidade: 'pacotes' },
    { id: 'carga', nome: 'Carregamento', processo: 'interno', volume: 'carga', base: 'cargaTotal', ritmo: 'carga', unidade: 'pacotes' },
    { id: 'rejman', nome: 'Rejeito manual (balanças 23, 24 e 25)', processo: 'interno', volume: 'manual', base: 'ensacTotal', ritmo: 'rejman', unidade: 'pacotes', manual: true },
  ];
  const HORAS_TURNO = 7.33;   // turno de 8 h menos o intervalo; editável no painel
  const turnoDe = t => { const h = new Date(t).getUTCHours(); return h >= 6 && h < 14 ? 'T1' : h >= 14 && h < 22 ? 'T2' : 'T3'; };
  const chaveTurno = t => new Date(t).toISOString().slice(0, 10) + '|' + turnoDe(t);
  const numero = v => (v === '' || v == null || !isFinite(Number(v)) ? null : Number(v));

  // ------------------------------------------------------------------ 1) tempo de relógio por pacote, por etapa
  const ETAPAS = [
    ['chegDesc', 'Chegada do veículo → pacote descarregado', x => dif(x.pronto, x.cheg)],
    ['descBipe', 'Descarregado → bipe de saída (triagem, ensacamento e carregamento)', x => dif(x.bipeSaida, x.pronto)],
    ['bipeSai', 'Bipe de saída → caminhão sair', x => dif(x.saida, x.bipeSaida)],
    ['descSai', 'Descarregado → caminhão sair', x => dif(x.saida, x.pronto)],
    ['total', 'Chegada do veículo → caminhão sair (total no CGE)', x => dif(x.saida, x.cheg)]
  ];
  function estat(l, f) {
    let s = 0, p = 0; const v = [];
    for (const x of l) { const t = f(x); if (t == null || !isFinite(t) || t < 0) continue; const k = x.pk || 1; s += t * k; p += k; v.push(t); }
    return { n: v.length, pacotes: p, media: p ? s / p : null, mediana: med(v), p90: q(v, 0.9) };
  }
  function tempos(todas) {
    const ok = todas.filter(x => x.st === 'ok'), fora = todas.filter(x => x.st === 'fora');
    return ETAPAS.map(([id, nome, f]) => ({ id, nome, todos: estat(todas.filter(x => x.st !== 'sr'), f), ok: estat(ok, f), fora: estat(fora, f),
      turnos: ['T1', 'T2', 'T3'].map(t => Object.assign({ turno: t }, estat(todas.filter(x => x.st !== 'sr' && x.pronto != null && turnoDe(x.pronto) === t), f))) })).filter(e => e.todos.n);
  }

  // ------------------------------------------------------------------ 2) ritmo necessário (limite exato de capacidade)
  /** referências medidas em quem saiu no prazo (1 em cada 10 mais rápidos = o que a operação já demonstrou conseguir) */
  function referencias(todas) {
    const ok = todas.filter(x => x.st === 'ok');
    const p10 = f => { const v = ok.map(f).filter(t => t != null && t > 0); return v.length >= MIN_REF ? q(v, 0.1) : null; };
    const cd = p10(x => dif(x.pronto, x.cheg)), db = p10(x => dif(saidaDe(x), x.pronto)), bs = p10(x => dif(x.saida, x.bipeSaida));
    return {
      minimo: { descarga: Math.max(MIN_PISO, cd == null ? MIN_PISO : cd), interno: Math.max(MIN_PISO, db == null ? MIN_PISO : db) },
      depois: { descarga: (db || 0) + (bs || 0), interno: bs || 0 },     // tempo que ainda falta depois do fim do processo
      medido: { chegDesc: cd, descBipe: db, bipeSai: bs }, amostra: ok.length
    };
  }
  /** cada pacote vira uma tarefa: quando ficou disponível para o processo, até quando precisava terminar e quando terminou */
  function tarefas(todas, proc, ref) {
    const l = [];
    for (const x of todas) {
      if (x.st === 'sr' || x.corte == null) continue;
      const libera = proc === 'descarga' ? x.cheg : x.pronto;
      if (libera == null) continue;
      const prazo = x.corte - ref.depois[proc] * M, fim = proc === 'descarga' ? x.pronto : saidaDe(x);
      l.push({ libera, prazo, fim, corte: x.corte, w: x.pk || 1, fora: x.st === 'fora', semTempo: (prazo - libera) / M < ref.minimo[proc] });
    }
    return l;
  }
  /** maior ritmo (pacotes por hora) exigido em algum intervalo [a, prazo]: soma do que só ficou disponível depois de `a` e vence até o prazo.
      É o mínimo matemático: com menos que isso, alguma coisa atrasa, em qualquer ordem. `ordenadas` = por liberação, da mais nova para a mais velha */
  function ritmoMinimo(ordenadas, prazo, serve) {
    let soma = 0, melhor = null;
    for (let i = 0; i < ordenadas.length; i++) {
      const t = ordenadas[i];
      if (t.prazo > prazo || !serve(t)) continue;
      soma += t.w;
      const a = Math.floor(t.libera / PASSO) * PASSO;
      const horas = (prazo - a) / H;
      if (horas <= 0) continue;
      const r = soma / horas;
      if (!melhor || r > melhor.ritmo) melhor = { ritmo: r, de: a, ate: prazo, pacotes: soma, horas };
    }
    return melhor;
  }
  function capacidadeJanela(T, corte, ref, proc) {
    const prazo = corte - ref.depois[proc] * M;
    const minhas = T.filter(t => t.corte === corte);
    if (!minhas.length) return null;
    const soma = l => l.reduce((s, t) => s + t.w, 0);
    const viaveis = t => !t.semTempo;
    const so = ritmoMinimo(T, prazo, t => !t.semTempo && t.corte === corte);
    const comFila = ritmoMinimo(T, prazo, viaveis);
    // ritmo que a operação de fato fez no mesmo intervalo (volume deste relatório, de qualquer janela, terminado dentro dele)
    const base = comFila || so;
    let feito = 0, deAnteriores = 0, pendentes = 0, vencidos = 0, ritmoReal = null, inicio = null, deAnterioresDesde = 0, feitoDaJanela = 0;
    if (base) {
      inicio = base.de;
      for (const t of T) {
        const dentro = t.fim != null && t.fim > base.de && t.fim <= base.ate;
        if (dentro) { feito += t.w; if (t.corte < corte) deAnteriores += t.w; }
      }
      ritmoReal = feito / base.horas;
    }
    // fila na hora em que o volume desta janela começou a chegar (10% já disponível)
    const libs = minhas.filter(viaveis).map(t => t.libera);
    const t0 = libs.length ? q(libs, 0.1) : null;
    if (t0 != null) {
      for (const t of T) {
        if (t.corte >= corte) continue;
        if (t.libera <= t0 && (t.fim == null || t.fim > t0)) { pendentes += t.w; if (t.corte < t0) vencidos += t.w; }
        if (t.fim != null && t.fim > t0 && t.fim <= prazo) deAnterioresDesde += t.w;
      }
      for (const t of minhas) if (t.fim != null && t.fim > t0 && t.fim <= prazo) feitoDaJanela += t.w;
    }
    const perdidas = minhas.filter(t => t.fora && (t.fim == null || t.fim > prazo));
    return {
      processo: proc, prazo, volume: soma(minhas), semTempo: soma(minhas.filter(t => t.semTempo)),
      perdidoNoProcesso: soma(perdidas.filter(viaveis)), perdidoSemTempo: soma(perdidas.filter(t => t.semTempo)),
      ritmoSozinha: so ? so.ritmo : null, intervaloSozinha: so, ritmoComFila: comFila ? comFila.ritmo : null, intervalo: comFila,
      ritmoReal, feitoNoIntervalo: feito, deAnterioresNoIntervalo: deAnteriores, inicio,
      volumeComecou: t0, filaPendente: pendentes, filaVencida: vencidos, deAnterioresDesde, feitoDaJanela,
      vezes: comFila && ritmoReal ? comFila.ritmo / ritmoReal : null
    };
  }

  // ------------------------------------------------------------------ 3) quadro, tempo padrão e pessoas necessárias
  /** quadro = { 'AAAA-MM-DD|T1': { descarga: {programado, presente, volume}, ... } }. volume informado vale mais que o automático.
      Só entra o volume que passa por gente: o que a máquina bipa sozinha (ensacamento automático) fica fora */
  function turnosDaOperacao(op, quadro, par) {
    const horasTurno = par.horasTurno || HORAS_TURNO, m = new Map(), FONTES = ['descarga', 'inducao', 'ensacamento', 'carga', 'manual'];
    const zero = () => ({ descarga: 0, inducao: 0, ensacamento: 0, carga: 0, manual: 0 });
    const ent = k => { let e = m.get(k); if (!e) m.set(k, (e = { chave: k, dia: k.slice(0, 10), turno: k.slice(11), horasLidas: 0, volume: zero(), lidas: zero(), base: { entrada: 0, ensacTotal: 0, cargaTotal: 0 } })); return e; };
    const parte = (op && op.parteColetor) || {};
    const soma = (e, k, v) => { if (v != null) { e.volume[k] += v; e.lidas[k]++; } };
    if (op) for (const h of op.horas) {
      const e = ent(chaveTurno(h.t)); e.horasLidas++;
      const T = h.total || {}, d = h.descarga;
      if (d) {
        const esteira = d.esteira || 0, coletor = d.coletor != null ? d.coletor : d.bipes - esteira;
        soma(e, 'descarga', coletor); soma(e, 'inducao', esteira); e.base.entrada += coletor + esteira;
      }
      if (T.ensacamento != null) { e.base.ensacTotal += T.ensacamento; soma(e, 'ensacamento', parte.ensacamento != null ? T.ensacamento * parte.ensacamento : null); }
      if (T.carga != null) { e.base.cargaTotal += T.carga; soma(e, 'carga', parte.carga != null ? T.carga * parte.carga : null); }
      soma(e, 'manual', T.manual);
    }
    for (const k of Object.keys(quadro || {})) if (/^\d{4}-\d{2}-\d{2}\|T[123]$/.test(k) && m.has(k)) ent(k);
    return Array.from(m.values()).sort((a, b) => a.chave.localeCompare(b.chave)).map(e => {
      for (const k of FONTES) e.volume[k] = Math.round(e.volume[k]);
      e.processos = QUADRO.map(p => {
        const x = ((quadro || {})[e.chave] || {})[p.id] || {};
        const programado = numero(x.programado), presente = numero(x.presente), digitado = numero(x.volume);
        const lidas = p.volume ? e.lidas[p.volume] : 0;
        const auto = p.volume && lidas ? e.volume[p.volume] : null;
        const volume = digitado != null ? digitado : auto;
        // o volume automático só vale como volume do turno inteiro com pelo menos 7 horas do turno lidas
        const completo = digitado != null || lidas >= 7;
        // atividade manual só entra na conta quando existe: volume, gente ou valor informado
        const ativo = !(p.manual || p.seHouver) || programado != null || presente != null || volume > 0;
        return { id: p.id, nome: p.nome, processo: p.processo, unidade: p.unidade, manual: !!p.manual, ativo, programado, presente, volume, volumeOrigem: digitado != null ? 'informado' : auto != null ? 'lido no JMS' : '',
          horasLidas: lidas, completo, horasTurno, ausentes: programado != null && presente != null ? Math.max(0, programado - presente) : null };
      });
      return e;
    });
  }
  const NOME_POSTO = { descarga: 'coletor', inducao: 'entrada da esteira', triagem: 'coletor', carga: 'coletor', rejman: 'balança' };
  /** TEMPO PADRÃO: o informado vale mais; sem ele, o TEMPO IDEAL do rastreio (o ritmo por posto em atividade que 1 em cada 4 postos-hora
      já sustenta hoje). Não sai de "presentes × horas ÷ volume", que seria circular. Sem rastro no JMS (lote, rejeito do sorter) só informado */
  function tempoPadrao(turnos, par, op) {
    const o = {};
    for (const p of QUADRO) {
      const informado = numero((par.padrao || {})[p.id]);
      const r = p.ritmo && op && op.ritmos ? op.ritmos[p.ritmo] : null;
      const rastreio = r && r.seg > 0 ? { seg: r.seg, ideal: r.ideal, comum: r.comum, baixo: r.baixo, n: r.n, postos: r.postos,
        texto: `${r.porLeitura > 1.05 ? `${nf(Math.round(r.leiturasIdeal))} leituras por hora × ${dec(r.porLeitura)} ${p.unidade} por leitura = ` : ''}${nf(Math.round(r.ideal))} ${p.unidade} por hora em cada ${NOME_POSTO[p.id]} em atividade (1 em cada 4 já sustenta isso; o comum hoje é ${nf(Math.round(r.comum))}), medido em ${nf(r.n)} horas de posto` } : null;
      let amostra = '';
      if (!p.ritmo) amostra = 'o JMS não registra o tempo desta atividade';
      else if (!r) amostra = 'sem leitura da operação';
      else if (!rastreio) amostra = `amostra pequena no rastreio (${nf(r.n)} horas de posto)`;
      o[p.id] = informado > 0 ? { seg: informado, fonte: 'informado', origem: 'informado por você', rastreio }
        : rastreio ? { seg: rastreio.seg, fonte: 'rastreio', origem: 'tempo ideal pelo rastreio do JMS', rastreio }
        : { seg: null, fonte: null, origem: amostra, rastreio: null };
    }
    return o;
  }
  /** pessoas por turno: volume × tempo padrão (com tolerância) ÷ horas produtivas. O total soma as HORAS de todas as atividades */
  function necessidadePorTurno(turnos, padrao, par) {
    const tol = par.tolerancia != null ? par.tolerancia : 0;
    for (const t of turnos) {
      const horasTurno = par.horasTurno || HORAS_TURNO;
      let horasCarga = 0; const semPadrao = [], semVolume = [];
      for (const p of t.processos) {
        const s = padrao[p.id].seg;
        p.horasDeTrabalho = p.ativo && s != null && p.completo && p.volume != null ? p.volume * s * (1 + tol) / 3600 : null;
        p.necessario = p.horasDeTrabalho != null ? Math.ceil(p.horasDeTrabalho / p.horasTurno - 1e-9) : null;
        p.saldo = p.necessario != null && p.presente != null ? p.presente - p.necessario : null;
        if (!p.ativo) continue;
        if (s == null) semPadrao.push(p.nome); else if (p.volume == null || !p.completo) semVolume.push(p.nome);
        if (p.horasDeTrabalho != null) horasCarga += p.horasDeTrabalho;
      }
      const ativos = t.processos.filter(p => p.ativo);
      t.semPadrao = semPadrao; t.semVolume = semVolume; t.completa = !semPadrao.length && !semVolume.length && ativos.length > 0;
      t.horasDeTrabalho = horasCarga || null;
      t.pessoasTotal = horasCarga ? Math.ceil(horasCarga / horasTurno - 1e-9) : null;   // incompleto = é o MÍNIMO
      t.presentesTotal = ativos.length && ativos.every(p => p.presente != null) ? ativos.reduce((s, p) => s + p.presente, 0) : null;
      t.saldoTotal = t.completa && t.presentesTotal != null ? t.presentesTotal - t.pessoasTotal : null;
      const com = ativos.filter(p => p.saldo != null);
      t.faltaEm = com.filter(p => p.saldo < 0).map(p => p.id); t.sobraEm = com.filter(p => p.saldo > 0).map(p => p.id);
    }
    return turnos;
  }
  /** PESSOAS PARA VENCER A JANELA: ritmo que a janela exigia (pacotes/h) × tempo de cada atividade. São pessoas trabalhando ao
      mesmo tempo durante o intervalo crítico. A atividade manual entra na proporção do volume dela sobre o ensacado no turno */
  function pessoasDaJanela(c, proc, turnos, padrao, par) {
    if (!c || c.ritmoComFila == null || !c.intervalo) return null;
    const tol = par.tolerancia != null ? par.tolerancia : 0;
    const chaves = new Set(); for (let t = Math.floor(c.intervalo.de / H) * H; t < c.intervalo.ate; t += H) chaves.add(chaveTurno(t));
    const dos = turnos.filter(t => chaves.has(t.chave));
    const linhas = [];
    for (const p of QUADRO) {
      if (p.processo !== proc) continue;
      let vol = 0, base = 0;
      for (const t of dos) {
        const a = t.processos.find(x => x.id === p.id), b = (t.base || {})[p.base] || 0;
        // volume digitado vale para o turno inteiro; o lido vale para as horas lidas, que são as mesmas da base
        if (a.ativo && a.volume != null && b > 0 && (a.volumeOrigem !== 'informado' || a.completo)) { vol += a.volume; base += b; }
      }
      let parte, ativa;
      if (base > 0) { parte = Math.min(1, vol / base); ativa = vol > 0; }
      else { parte = null; ativa = !p.manual; }   // sem volume lido: não dá para repartir
      if (!ativa) continue;
      const seg = padrao[p.id].seg, exato = seg != null && parte != null ? c.ritmoComFila * parte * seg * (1 + tol) / 3600 : null;
      const presentes = dos.map(t => t.processos.find(x => x.id === p.id).presente).filter(v => v != null);
      linhas.push({ unidade: p.unidade, id: p.id, nome: p.nome, parte, seg, fonte: padrao[p.id].fonte, exato, pessoas: exato == null ? null : Math.ceil(exato - 1e-9), presentes: presentes.length === dos.length && dos.length ? Math.min(...presentes) : null });
    }
    if (!linhas.length) return null;
    const com = linhas.filter(l => l.exato != null);
    return { ritmo: c.ritmoComFila, de: c.intervalo.de, ate: c.intervalo.ate, linhas, completa: com.length === linhas.length,
      total: com.length ? Math.ceil(com.reduce((s, l) => s + l.exato, 0) - 1e-9) : null, falta: linhas.filter(l => l.exato == null).map(l => l.nome) };
  }

  const umaCasa = v => v.toFixed(1).replace('.', ',');
  const LIMITE = 'É o mínimo de postos bipando no ritmo ideal: quem só movimenta carga, troca saca ou carrega sem bipar não aparece no rastreio';
  /** "para vencer a janela": postos ao mesmo tempo no intervalo crítico, atividade por atividade */
  function textoPessoas(pj) {
    if (!pj) return '';
    const l = pj.linhas.map(a => `${a.nome.toLowerCase()} ${a.pessoas == null ? '? (sem tempo)' : a.pessoas + ' (' + calc(a.exato) + ' pelo cálculo, ' + dec(a.seg) + ' s por ' + (a.unidade || 'unidade').replace(/s$/, '') + (a.fonte === 'informado' ? ' informado' : ' pelo rastreio') + (a.parte != null && a.parte < 0.995 ? ', ' + pc(Math.round(a.parte * 1000), 1000) + ' do volume' : '') + ')'}${a.presentes == null ? '' : ', presentes ' + a.presentes}`);
    const dedicadas = pj.linhas.reduce((s, a) => s + (a.pessoas || 0), 0);
    const soma = dedicadas > pj.total ? `${dedicadas} com gente fixa em cada atividade (cada uma arredondada para cima), ou ${pj.total} se a mesma pessoa puder cobrir mais de uma` : `${pj.total} pessoas ao mesmo tempo`;
    const fim = pj.total == null ? 'sem tempo medido ou informado não há número de pessoas' : pj.completa ? `total: ${soma}` : `no MÍNIMO ${soma} (sem tempo para ${pj.falta.join(', ').toLowerCase()})`;
    return `ritmo exigido ${rit(pj.ritmo)} (só o volume deste relatório): ${l.join('; ')}; ${fim}`;
  }
  /** a mesma conta em uma linha, para o relatório de envio (os tempos por pacote vão uma vez só, no resumo) */
  function textoPessoasCurto(pj) {
    if (!pj) return '';
    const l = pj.linhas.map(a => `${a.nome.replace(/ \(.*\)$/, '').toLowerCase()} ${a.pessoas == null ? '?' : a.pessoas}${a.presentes == null ? '' : ' (presentes ' + a.presentes + ')'}`);
    const dedicadas = pj.linhas.reduce((s, a) => s + (a.pessoas || 0), 0);
    const fim = pj.total == null ? 'sem tempo medido não há número' : `${pj.completa ? '' : 'no mínimo '}${dedicadas} com gente fixa${dedicadas > pj.total ? `, ${pj.total} se a mesma pessoa cobrir mais de uma` : ''}${pj.completa ? '' : ` (sem tempo para ${pj.falta.join(', ').toLowerCase()})`}`;
    return `Para ${rit(pj.ritmo)}, postos ao mesmo tempo: ${l.join(' · ')}. Total: ${fim}.`;
  }
  /** necessário × presentes de um turno inteiro, somando as horas de todas as atividades */
  function textoTurno(t) {
    const l = t.processos.filter(p => p.ativo).map(p => `${p.nome.toLowerCase()}: ${p.volume == null ? 'volume não informado' : nf(p.volume) + ' ' + p.unidade}${p.completo || p.volume == null ? '' : ' (turno incompleto)'}, necessário ${p.necessario == null ? '—' : p.necessario}${p.programado == null ? '' : ', programado ' + p.programado}${p.presente == null ? '' : ', presente ' + p.presente}`);
    const total = t.pessoasTotal == null ? 'Total do turno: sem cálculo' : t.completa ? `Total do turno: ${t.pessoasTotal} pessoas (${umaCasa(t.horasDeTrabalho)} horas de trabalho)${t.presentesTotal == null ? '' : `, presentes ${t.presentesTotal} (saldo ${t.saldoTotal > 0 ? '+' : ''}${t.saldoTotal})`}` : `Total do turno: no MÍNIMO ${t.pessoasTotal} pessoas; fora da conta: ${t.semPadrao.concat(t.semVolume).join(', ').toLowerCase()}`;
    return `${l.join('; ')}. ${total}.`;
  }

  // ------------------------------------------------------------------ 4) o que o quadro diz sobre as horas de uma janela
  function gente(turnos, de, ate, proc) {
    if (de == null || ate == null) return null;
    const chaves = new Set(); for (let t = Math.floor(de / H) * H; t < ate; t += H) chaves.add(chaveTurno(t));
    const l = turnos.filter(t => chaves.has(t.chave));
    const linhas = [];
    for (const t of l) for (const p of t.processos) if (p.processo === proc && p.ativo) linhas.push(Object.assign({ dia: t.dia, turno: t.turno, redistribuir: p.saldo != null && p.saldo < 0 ? t.processos.filter(o => o.id !== p.id && o.ativo && o.saldo > 0).map(o => ({ nome: o.nome, sobra: o.saldo })) : [] }, p));
    const comInfo = linhas.filter(p => p.presente != null);
    if (!comInfo.length) return { informado: false, turnos: Array.from(chaves) };
    const ausencia = comInfo.filter(p => p.ausentes > 0), escala = comInfo.filter(p => p.necessario != null && p.programado != null && p.programado < p.necessario);
    const falta = comInfo.filter(p => p.saldo != null && p.saldo < 0), redis = falta.filter(p => p.redistribuir.length);
    const medivel = comInfo.filter(p => p.saldo != null);
    return { informado: true, turnos: Array.from(chaves), linhas, ausencia, escala, falta, redistribuir: redis, medivel: medivel.length,
      completo: comInfo.length === linhas.length && linhas.length > 0 };
  }

  // ------------------------------------------------------------------ 5) veredito de cada janela: o motivo real
  const FATOR = {
    SEM_TEMPO: 'Chegou sem tempo de processar',
    PLANO: 'Planejamento da linha',
    DOMINO: 'Efeito dominó: fila de janelas anteriores',
    RITMO: 'Ritmo do processo não bastava',
    ORDEM: 'Havia ritmo; perdeu pela ordem do processamento',
    GENTE: 'Falta de pessoas',
    ESCALA: 'Escala programada menor que a necessária',
    DISTRIBUICAO: 'Pessoas mal distribuídas entre os processos',
    GESTAO: 'Havia pessoas suficientes: gestão do processo',
    SAIDA: 'Caminhão saiu tarde',
    DADOS: 'Sem dado'
  };
  const nomeProc = id => PROCESSOS.find(p => p.id === id).nome.toLowerCase();
  const nomeLinha = id => QUADRO.find(p => p.id === id).nome.toLowerCase();

  function vereditoJanela(J, perdas, caps, turnos, un, padrao) {
    const n = perdas.length, de = f => perdas.filter(f).length;
    const fam = { transporte: de(x => x.fam === 'transporte'), planejamento: de(x => x.fam === 'planejamento'), patio: de(x => x.fam === 'patio'), interno: de(x => x.fam === 'interno'), saida: de(x => x.fam === 'saida'), dados: de(x => x.fam === 'dados') };
    const blocos = [], passos = [];
    const add = (fator, qtd, prova, frase) => blocos.push({ fator, nome: FATOR[fator], n: qtd, parte: n ? qtd / n : 0, prova, frase });
    if (fam.transporte) add('SEM_TEMPO', fam.transporte, 'comprovado', `o veículo que trouxe atrasou e tirou o tempo de processar`);
    if (fam.planejamento) add('PLANO', fam.planejamento, de(x => x.fam === 'planejamento' && x.final === 'PLANO_CURTO') ? 'indício' : 'comprovado', 'o plano da linha não deixava tempo ou não tinha viagem de saída');
    if (fam.saida) add('SAIDA', fam.saida, 'comprovado', 'a carga ficou pronta e o caminhão saiu depois');
    if (fam.dados) add('DADOS', fam.dados, 'sem dado', 'faltam bipes ou horários para explicar');
    for (const [proc, qtd] of [['descarga', fam.patio], ['interno', fam.interno]]) {
      const soInformado = padrao ? QUADRO.filter(p => p.processo === proc).every(p => !padrao[p.id] || padrao[p.id].fonte !== 'rastreio') : true;
      const c = caps[proc];
      if (!qtd) continue;
      if (!c || c.ritmoComFila == null) { add('DADOS', qtd, 'sem dado', `sem horários suficientes para medir o ritmo da ${nomeProc(proc)}`); continue; }
      const g = c.gente = gente(turnos, c.intervalo.de, c.intervalo.ate, proc);
      const faltaRitmo = c.ritmoReal != null && c.ritmoComFila > c.ritmoReal * 1.005;
      const sozinhaCabia = c.ritmoSozinha != null && c.ritmoReal != null && c.ritmoSozinha <= c.ritmoReal;
      let tipo, frase;
      if (!faltaRitmo) {
        tipo = 'ORDEM';
        frase = `na ${nomeProc(proc)} a operação fez ${rit(c.ritmoReal)} e bastavam ${rit(c.ritmoComFila)}: a quantidade cabia, então a perda veio da ordem em que o volume foi tratado (ou de pausas dentro do intervalo)`;
      } else if (sozinhaCabia && c.deAnterioresNoIntervalo > 0) {
        tipo = 'DOMINO';
        frase = `sozinha, a janela pedia ${rit(c.ritmoSozinha)} na ${nomeProc(proc)} e a operação fez ${rit(c.ritmoReal)}; mas ${nf(c.deAnterioresNoIntervalo)} ${un} de janelas anteriores ocuparam o mesmo intervalo e o necessário subiu para ${rit(c.ritmoComFila)}`;
      } else {
        tipo = 'RITMO';
        frase = `a ${nomeProc(proc)} precisava de ${rit(c.ritmoComFila)} e fez ${rit(c.ritmoReal)} (${dec(c.vezes)} vez(es) mais rápido era o necessário)${c.ritmoSozinha != null && c.ritmoReal != null && c.ritmoSozinha > c.ritmoReal ? `; mesmo sem a fila anterior não bastava (${rit(c.ritmoSozinha)})` : ''}`;
      }
      c.leitura = tipo;
      add(tipo, qtd, tipo === 'ORDEM' ? 'indício' : 'comprovado', frase);
      // gente: só com o quadro informado
      let p;
      if (!g || !g.informado) p = { fator: null, frase: `Quadro não informado para ${(g ? g.turnos : []).map(k => U().dm(k.slice(0, 10)) + ' ' + k.slice(11)).join(', ') || 'este intervalo'}: não dá para afirmar nem descartar falta de pessoas na ${nomeProc(proc)}.` };
      else if (g.falta.length && g.redistribuir.length) p = { fator: 'DISTRIBUICAO', frase: `Pessoas mal distribuídas: ${g.redistribuir.map(x => `${U().dm(x.dia)} ${x.turno} faltaram ${nf(-x.saldo)} em ${x.nome.toLowerCase()} (necessário ${x.necessario}, presentes ${x.presente}) enquanto sobravam ${x.redistribuir.map(o => `${nf(o.sobra)} em ${o.nome.toLowerCase()}`).join(' e ')}`).join('; ')}.` };
      else if (g.falta.length) {
        const porAusencia = g.falta.filter(x => x.programado != null && x.programado >= x.necessario);
        p = porAusencia.length
          ? { fator: 'GENTE', frase: `Falta de pessoas por ausência: ${porAusencia.map(x => `${U().dm(x.dia)} ${x.turno} em ${x.nome.toLowerCase()}: necessário ${x.necessario}, programado ${x.programado}, presentes ${x.presente}`).join('; ')}.` }
          : { fator: 'ESCALA', frase: `A escala não cobria o volume: ${g.falta.map(x => `${U().dm(x.dia)} ${x.turno} em ${x.nome.toLowerCase()}: necessário ${x.necessario}, programado ${x.programado == null ? 'não informado' : x.programado}, presentes ${x.presente}`).join('; ')}.` };
      } else if (g.medivel && g.linhas.every(x => x.saldo != null) && !soInformado) p = { fator: null, frase: `O quadro informado cobre o mínimo de postos de bipagem da ${nomeProc(proc)}. Como o tempo veio do rastreio, quem movimenta carga sem bipar não está na conta: isso não prova que havia gente suficiente.` };
      else if (g.medivel && g.linhas.every(x => x.saldo != null)) p = { fator: 'GESTAO', frase: `Pelo quadro, havia pessoas suficientes na ${nomeProc(proc)} nos turnos medidos: a perda é de organização do processo (ordem, posto, parada), não de quantidade.` };
      else p = { fator: null, frase: `Há quadro informado${g.ausencia.length ? ` (ausências: ${g.ausencia.map(x => `${nf(x.ausentes)} em ${x.nome.toLowerCase()} ${x.turno}`).join(', ')})` : ''}, mas falta o tempo ou o volume do turno inteiro em alguma atividade: não dá para afirmar nem descartar falta de pessoas na ${nomeProc(proc)}.` };
      c.pessoas = p;
      passos.push(p);
    }
    blocos.sort((a, b) => b.n - a.n);
    const principal = blocos[0] || null;
    const interno = fam.patio + fam.interno;
    const frases = [];
    if (principal) frases.push(`Motivo real principal: ${principal.nome.toLowerCase()} (${nf(principal.n)} de ${nf(n)}, ${pc(principal.n, n)}): ${principal.frase}.`);
    for (const b of blocos.slice(1)) frases.push(`${b.nome} (${nf(b.n)}): ${b.frase}.`);
    for (const p of passos) frases.push(p.frase);
    if (!interno) frases.push('Quantidade de pessoas não mudaria o resultado das perdas desta janela: nenhuma nasceu na descarga ou no processo interno.');
    return { corte: J.corte, dia: J.dia, hora: J.hora, total: J.total, noPrazo: J.noPrazo, atrasados: J.atrasados, blocos, principal, passos, fam, dependeDeGente: interno, texto: frases.join(' ') };
  }

  /** R = CausaRaiz.analisar(...); D = Janela.analisar(R, op); par = { quadro, horasTurno, tolerancia, padrao:{descarga,triagem,carga} em segundos } */
  function analisar(R, D, op, par) {
    par = par || {};
    const todas = R.todas || [], atras = R.linhas || [];
    const ref = referencias(todas);
    const T = {}; for (const p of PROCESSOS) T[p.id] = tarefas(todas, p.id, ref).sort((a, b) => b.libera - a.libera);
    const turnos = turnosDaOperacao(op, par.quadro, par);
    const padrao = tempoPadrao(turnos, par, op);
    necessidadePorTurno(turnos, padrao, par);
    const porCorte = new Map(); for (const x of atras) { if (x.corte == null || x.st === 'sr') continue; let l = porCorte.get(x.corte); if (!l) porCorte.set(x.corte, (l = [])); l.push(x); }
    const janelas = (D.janelas || []).map(J => {
      const caps = {}; for (const p of PROCESSOS) caps[p.id] = capacidadeJanela(T[p.id], J.corte, ref, p.id);
      const v = vereditoJanela(J, porCorte.get(J.corte) || [], caps, turnos, R.unidade, padrao);
      v.pessoas = {}; for (const p of PROCESSOS) v.pessoas[p.id] = pessoasDaJanela(caps[p.id], p.id, turnos, padrao, par);
      v.processos = caps;
      return v;
    });
    // consolidado: cada perda das janelas num fator só
    const soma = new Map();
    for (const j of janelas) for (const b of j.blocos) { const a = soma.get(b.fator) || { fator: b.fator, nome: b.nome, n: 0, janelas: 0, comprovado: 0 }; a.n += b.n; a.janelas++; if (b.prova === 'comprovado') a.comprovado += b.n; soma.set(b.fator, a); }
    const total = janelas.reduce((s, j) => s + j.atrasados, 0);
    const fatores = Array.from(soma.values()).sort((a, b) => b.n - a.n).map(a => Object.assign(a, { parte: total ? a.n / total : 0 }));
    const pes = new Map(); for (const j of janelas) for (const p of j.passos) if (p.fator) pes.set(p.fator, (pes.get(p.fator) || 0) + 1);
    const informados = turnos.filter(t => t.processos.some(p => p.presente != null)).length;
    return { referencias: ref, tempos: tempos(todas), turnos, padrao, janelas, fatores, total, porPessoas: Array.from(pes).sort((a, b) => b[1] - a[1]).map(([fator, k]) => ({ fator, nome: FATOR[fator], janelas: k })),
      quadroInformado: informados, temOperacao: !!op, limite: LIMITE, ritmos: (op && op.ritmos) || null, parametros: { horasTurno: par.horasTurno || HORAS_TURNO, tolerancia: par.tolerancia || 0, padrao: par.padrao || {} } };
  }

  const API = { LIMITE, textoPessoasCurto, textoPessoas, textoTurno, PROCESSOS, QUADRO, FATOR, HORAS_TURNO, analisar, pessoasDaJanela, ritmoMinimo, tarefas, referencias, tempos, turnosDaOperacao, chaveTurno, rit, dec, nomeLinha };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Capacidade = API;
})(typeof self !== 'undefined' ? self : globalThis);
