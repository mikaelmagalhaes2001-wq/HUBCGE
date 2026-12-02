// RELATÓRIO PRONTO PARA ENVIAR (SC→HUB e SC→SC): páginas em imagem com resumo, janela a janela, veículo a veículo e rota a rota.
// Só repete o que os motores calcularam. Antes de liberar, confere sozinho; se algo não fecha, as páginas saem marcadas como PRÉVIA.
(function (root) {
  'use strict';
  const dep = (nome, arq) => root[nome] || (typeof require === 'function' ? require(arq) : null);
  const CR = () => dep('CausaRaiz', './causaraiz.js');
  const JN = () => dep('Janela', './janela.js');
  const M = 60000;
  const U = () => CR().util;
  const nf = v => U().nf(v);
  const pc = (n, d) => U().pc(n, d);
  const dur = v => U().dur(v);
  const hm = t => (t == null ? '—' : U().hm(t));
  const quando = t => (t == null ? '—' : U().dm(U().dia(t)) + ' ' + U().hm(t));
  const dif = (a, b) => (a != null && b != null ? (a - b) / M : null);
  const med = a => U().mediana(a);
  const contar = (l, f) => { const o = new Map(); for (const x of l) { const k = f(x); if (k != null && k !== '') o.set(k, (o.get(k) || 0) + 1); } return Array.from(o).sort((a, b) => b[1] - a[1]); };
  const agrupar = (l, f) => { const o = new Map(); for (const x of l) { const k = f(x); let g = o.get(k); if (!g) o.set(k, (g = [])); g.push(x); } return o; };
  const taxaTxt = v => (v == null ? '—' : (100 * v).toFixed(2).replace('.', ',') + '%');
  const lista = (l, n) => l.slice(0, n).map(a => `${a[0]} (${nf(a[1])})`).join(', ');
  const MAX_VEICULOS = 60, MAX_ROTAS = 40, MAX_JANELAS = 60;

  // ------------------------------------------------------------------ conferência antes de enviar
  function prontidao(R, D, T) {
    const bloqueios = [], avisos = [], C = D.dossie.certeza;
    for (const c of (T && T.conferencia) || []) if (/^NÃO /.test(c[2])) bloqueios.push(`${c[0]}: ${c[2]}`);
    for (const c of (T && T.conferencia) || []) if (/^ATENÇÃO/.test(c[2])) avisos.push(`${c[0]}: ${c[2]}`);
    if (!T || T.taxa == null) bloqueios.push('A taxa de expedição não foi calculada.');
    if (!R.temOk) bloqueios.push('Os volumes no prazo não foram lidos: gere com “Todas as linhas”.');
    if (!D.temOperacao) bloqueios.push('A operação do SC não foi lida: marque “Ler a operação do SC”.');
    if (C.n && C.semDado / C.n > 0.1) bloqueios.push(`${pc(C.semDado, C.n)} das perdas não têm bipe ou horário para explicar.`);
    if (C.n && C.comprovado / C.n < 0.5) bloqueios.push(`Só ${pc(C.comprovado, C.n)} das perdas têm motivo provado pelos horários.`);
    if (D.divergencias && D.divergencias.length) avisos.push(`A leitura da operação teve ${nf(D.divergencias.length)} aviso(s): ${D.divergencias.slice(0, 2).join('; ')}.`);
    if (C.n && D.dossie.certeza.campos[5] && D.dossie.certeza.campos[5].parte < 0.7 && D.temOperacao) avisos.push(`Fila e ordem de descarga foram medidas em ${pc(D.dossie.certeza.campos[5].n, C.n)} das perdas.`);
    const K = D.capacidade;
    if (K && !K.quadroInformado && K.janelas.some(j => j.dependeDeGente)) avisos.push('Pessoas presentes não digitadas: o relatório mostra os postos necessários e não afirma nem descarta falta de gente.');
    return { pronto: !bloqueios.length, bloqueios, avisos };
  }

  // ------------------------------------------------------------------ diretivas: sempre com onde, quanto e quem
  function diretiva(id, g, D, un) {
    const F = JN().FINAL[id], L = g.length;
    const viagens = contar(g, x => x.viagemCheg), linhas = contar(g, x => x.rotaCheg || x.origem), dest = contar(g, x => x.destino);
    switch (id) {
      case 'VEICULO': return `Cobrar o transporte: ${lista(linhas, 2)}. Viagens: ${lista(viagens, 3)}. Atraso do meio: ${dur(med(g.map(x => dif(x.cheg, x.plan))))}.`;
      case 'PLANO_DEPOIS': case 'PLANO_CURTO': {
        const alvo = D.dossie.plano.grupos.filter(p => p.tipo === id).filter(p => linhas.some(l => l[0] === p.linha)).slice(0, 2);
        return alvo.length ? alvo.map(p => `${p.linha} (corte ${p.corte}): chegada planejada hoje ${p.planejada}${p.sugerida !== '—' ? ', precisa ser até ' + p.sugerida : ''}`).join('; ') + '.' : `Rever a chegada planejada: ${lista(linhas, 3)}.`;
      }
      case 'SEM_VIAGEM': return `Programar saída antes do corte para ${lista(dest, 3)}.`;
      case 'FIFO_DESCARGA': return `Chamar a doca pela ordem de chegada (ou pelo corte mais cedo). Passados para trás: ${lista(viagens, 3)}.`;
      case 'DESCARGA_PARADA': return `Escalonar pausas e troca de turno para a descarga não zerar com veículo esperando. Veículos: ${lista(viagens, 3)}.`;
      case 'FIFO_PISO': return `Conferir o piso do destino antes de fechar a carga e expedir por ordem de descarga: ${lista(dest, 3)}.`;
      case 'LOTE_PONTUAL': return `Conferir sobra de piso e bipe antes de fechar a carga: ${lista(dest, 3)}.`;
      case 'SAIDA': return `Liberar o caminhão no horário ideal: ${lista(contar(g, x => x.viagemSaida), 3)}.`;
      case 'DADOS': return `Corrigir rota, bipe ou horário que falta em ${nf(L)} ${un}.`;
      default: return `${F.acao} Foco: ${lista(viagens, 3)}.`;
    }
  }
  const DIRETIVA_FATOR = {
    SEM_TEMPO: ['Transporte', 'Cobrar a chegada no horário das viagens que mais perderam e avisar o pátio assim que houver atraso.'],
    PLANO: ['Planejamento de linhas', 'Antecipar a chegada planejada ou rever o corte das linhas apontadas na página de rotas.'],
    DOMINO: ['Liderança do turno', 'Zerar a fila da janela anterior antes que a próxima carga chegue e separar posto para o corte mais próximo.'],
    RITMO: ['Liderança do processo', 'Subir o ritmo até o necessário nas horas de cada janela (ver páginas de janela).'],
    ORDEM: ['Descarga, triagem e carregamento', 'Processar por corte e por ordem de chegada: a quantidade cabia, a ordem não.'],
    SAIDA: ['Saída de veículos', 'Liberar o caminhão no horário ideal.'],
    DADOS: ['Cadastro e bipagem', 'Corrigir o que falta para a perda poder ser explicada.']
  };

  /** transforma a análise em páginas de blocos (sem desenhar nada): é o que o teste confere e o que a imagem mostra */
  function montar(R, T, opt) {
    const D = R.janela, X = D.dossie, K = D.capacidade, un = R.unidade, Un = un[0].toUpperCase() + un.slice(1);
    const P = prontidao(R, D, T);
    const paginas = [];
    const pagina = (titulo, blocos) => paginas.push({ titulo, blocos });
    const atras = R.linhas || [];

    // ---- 1) resumo
    const B = [];
    B.push({ tipo: 'numeros', itens: [[taxaTxt(T && T.taxa), 'taxa de expedição no prazo', ''], [nf(T ? T.total : R.total), 'processados no relatório', ''], [nf(T ? T.noPrazo : R.noPrazo), 'no prazo', 'bom'], [nf(T ? T.fora : R.atrasados), 'fora do prazo', 'ruim'], [nf(T ? T.semRota || 0 : R.semRota), 'sem rota', '']] });
    B.push({ tipo: 'destaque', titulo: 'CAUSA RAIZ: ' + R.raiz.titulo, texto: R.raiz.cadeia.join(' ') + ' (' + R.raiz.confianca + ')' });
    if (K && K.fatores.length) B.push({ tipo: 'tabela', titulo: 'Motivo real das perdas das janelas (cada perda uma vez)', colunas: [['Motivo real', 30], ['Perdas', 8], ['%', 7], ['Comprovado', 10], ['Responsável', 15], ['Diretiva', 30]],
      linhas: K.fatores.map(f => { const d = DIRETIVA_FATOR[f.fator] || ['—', '—']; return [f.nome, nf(f.n), pc(f.n, K.total), pc(f.comprovado, f.n), d[0], d[1]]; }) });
    B.push({ tipo: 'tabela', titulo: 'O detalhe de cada motivo e o que fazer', colunas: [['Motivo', 30], ['Perdas', 8], ['%', 7], ['Prova', 10], ['O que fazer, onde e quem', 45]],
      linhas: D.finais.slice(0, 8).map(f => [f.nome, nf(f.n), pc(f.n, R.atrasados), f.prova, f.quem + ': ' + diretiva(f.id, atras.filter(x => x.final === f.id), D, un)]) });
    const Cap = root.Capacidade || require('./capacidade.js');
    if (K) {
      const turnos = K.turnos.filter(t => t.pessoasTotal != null || t.processos.some(p => p.presente != null));
      const ids = Cap.QUADRO.filter(p => turnos.some(t => t.processos.some(x => x.id === p.id && x.ativo && (x.necessario != null || x.presente != null))));
      if (turnos.length && ids.length) {
        const curto = p => p.nome.replace(/ \(.*\)$/, '');
        B.push({ tipo: 'tabela', titulo: 'Pessoas por turno: postos necessários no ritmo ideal' + (K.quadroInformado ? ' (necessário / presente)' : ''),
          colunas: [['Turno', 10]].concat(ids.map(p => [curto(p), 13])).concat([['Total do turno', 17]]),
          linhas: turnos.map(t => [`${U().dm(t.dia)} ${t.turno}`].concat(ids.map(p => { const x = t.processos.find(y => y.id === p.id); if (!x.ativo) return '—'; const n = x.necessario == null ? (x.volume != null && !x.completo ? 'turno incompleto' : '—') : nf(x.necessario); return x.presente == null ? n : `${n} / ${nf(x.presente)}`; }))
            .concat([t.pessoasTotal == null ? 'sem cálculo' : `${t.completa ? '' : 'no mínimo '}${nf(t.pessoasTotal)}${t.completa && t.presentesTotal != null ? ` / ${nf(t.presentesTotal)} (saldo ${t.saldoTotal > 0 ? '+' : ''}${nf(t.saldoTotal)})` : ''}`])) });
      }
      const notas = [];
      const tempos = Cap.QUADRO.filter(p => K.padrao[p.id].seg != null).map(p => `${p.nome.toLowerCase()} ${Cap.dec(K.padrao[p.id].seg)} s (${K.padrao[p.id].fonte === 'informado' ? 'informado' : 'ideal pelo rastreio'})`);
      if (tempos.length) notas.push(`Tempo por pacote usado: ${tempos.join('; ')}.`);
      notas.push(K.limite + '.');
      if (!K.quadroInformado) notas.push('Pessoas presentes não digitadas: o relatório não afirma que faltou gente.');
      else for (const p of K.porPessoas) notas.push(`${p.nome}: ${nf(p.janelas)} ocorrência(s) em janela e processo.`);
      B.push({ tipo: 'texto', titulo: 'Como ler o número de pessoas', linhas: notas });
    }
    const C = X.certeza;
    B.push({ tipo: 'texto', titulo: 'Quanto dá para confiar', linhas: [`${pc(C.comprovado, C.n)} das perdas (${nf(C.comprovado)} de ${nf(C.n)}) têm o motivo provado pelos horários; ${nf(C.indicio)} são indício e ${nf(C.semDado)} sem dado.`]
      .concat(((T && T.conferencia) || []).map(c => `${c[0]}: ${c[2]}`)).concat(P.avisos) });
    pagina('Resumo', B);

    // ---- 2) janela a janela
    const janelas = D.janelas.slice(0, MAX_JANELAS);
    const porJ = new Map((K ? K.janelas : []).map(j => [j.corte, j]));
    const cartoes = janelas.slice().sort((a, b) => a.corte - b.corte).map(J => {
      const k = porJ.get(J.corte), g = atras.filter(x => x.corte === J.corte && x.st !== 'sr'), m = J.motivos[0];
      const linhas = [];
      if (k && k.principal) linhas.push(['Motivo real', `${k.principal.nome}: ${nf(k.principal.n)} de ${nf(J.atrasados)} [${k.principal.prova}]. ${k.principal.frase.charAt(0).toUpperCase() + k.principal.frase.slice(1)}.`]);
      linhas.push(['Motivos das perdas', J.motivos.slice(0, 4).map(x => `${x.nome}: ${nf(x.n)} [${x.prova}]`).join(' · ')]);
      if (k) for (const proc of ['descarga', 'interno']) {
        const c = k.processos[proc]; if (!c || c.ritmoComFila == null || !(proc === 'descarga' ? k.fam.patio : k.fam.interno)) continue;
        linhas.push([proc === 'descarga' ? 'Ritmo da descarga' : 'Ritmo interno', `precisava ${nf(Math.round(c.ritmoComFila))}/h (sozinha ${nf(Math.round(c.ritmoSozinha || 0))}/h), fez ${c.ritmoReal == null ? '—' : nf(Math.round(c.ritmoReal)) + '/h'} entre ${quando(c.intervalo.de)} e ${quando(c.intervalo.ate)}; ${nf(c.deAnterioresNoIntervalo)} de janelas anteriores no mesmo intervalo, ${nf(c.filaPendente)} na fila quando o volume chegou.`]);
        const pj = k.pessoas && k.pessoas[proc];
        if (pj && pj.total != null) linhas.push([proc === 'descarga' ? 'Pessoas · descarga' : 'Pessoas · interno', Cap.textoPessoasCurto(pj)]);
      }
      if (k && K.quadroInformado) for (const p of k.passos) linhas.push(['Quadro informado', p.frase]);
      if (J.noPrazo) linhas.push(['Quem cumpriu', String(J.conclusao.aderencia || J.conclusao.comparacao).replace(/^O que garantiu o prazo: /, '')]);
      linhas.push(['Diretiva', `${m.quem}: ${diretiva(m.id, g.filter(x => x.final === m.id), D, un)}`]);
      return { tipo: 'cartao', titulo: `${U().dm(J.dia)} · corte ${J.hora}`, direita: `${nf(J.atrasados)} fora de ${nf(J.total)} (${pc(J.atrasados, J.total)})`, linhas };
    });
    if (D.janelas.length > MAX_JANELAS) cartoes.push({ tipo: 'texto', titulo: '', linhas: [`Mais ${nf(D.janelas.length - MAX_JANELAS)} janelas com perda menor estão na planilha.`] });
    if (cartoes.length) pagina('Janela a janela', cartoes);

    // ---- 3) veículo a veículo
    const vs = X.viagens.slice(0, MAX_VEICULOS);
    const cv = vs.map(v => {
      const g = atras.filter(x => (String(x.viagemCheg || '').trim().toUpperCase() || '(sem viagem de chegada)') === v.id);
      const linhas = [['O que aconteceu', v.veredito]];
      const tempo = [v.plan != null ? `plano ${quando(v.plan)}` : '', v.cheg != null ? `chegou ${quando(v.cheg)}` : '', v.deslacre != null ? `deslacre ${hm(v.deslacre)}` : '', v.inicio != null ? `descarga ${hm(v.inicio)}${v.fim != null ? ' a ' + hm(v.fim) : ''}` : '', v.cortes[0] ? `corte ${quando(v.cortes[0].corte)}` : ''].filter(Boolean).join(' · ');
      if (tempo) linhas.push(['Horários', tempo]);
      if (v.porEtapa.length) linhas.push(['Onde o pacote ficou', v.porEtapa.map(e => `${e.nome}: ${nf(e.n)} (${dur(e.excesso)} a mais que quem cumpriu)`).join(' · ')]);
      linhas.push(['Destinos', v.destinos.slice(0, 4).map(d => `${d.destino}: ${nf(d.fora)} fora e ${nf(d.noPrazo)} no prazo`).join(' · ')]);
      if (v.noPrazo) linhas.push(['Quem cumpriu', v.deuCerto.texto]);
      linhas.push(['Diretiva', `${v.responsavel}: ${diretiva(v.principal.id, g.filter(x => x.final === v.principal.id), D, un)}`]);
      if (v.falta.length) linhas.push(['A confirmar', v.falta.join('; ')]);
      return { tipo: 'cartao', titulo: `${v.id}${v.linha ? ' · ' + v.linha : ''}`, direita: `${nf(v.atrasados)} fora de ${nf(v.total)} · ${v.certeza}`, linhas };
    });
    if (X.viagens.length > MAX_VEICULOS) { const resto = X.viagens.slice(MAX_VEICULOS); cv.push({ tipo: 'texto', titulo: 'Demais veículos', linhas: [`Mais ${nf(resto.length)} veículos somam ${nf(resto.reduce((s, v) => s + v.atrasados, 0))} perdas (${pc(resto.reduce((s, v) => s + v.atrasados, 0), R.atrasados)}); todos estão na aba “Viagens” da planilha.`] }); }
    if (cv.length) pagina('Veículo a veículo', cv);

    // ---- 4) rota a rota (linha de chegada → CGE → destino)
    const rotas = Array.from(agrupar(R.todas || [], x => (x.rotaCheg || x.origem || '—') + '|' + (x.destino || '—')))
      .map(([k, g]) => { const f = g.filter(x => x.st !== 'ok' && x.st !== 'sr'); return { nome: k.split('|')[0], destino: k.split('|')[1], g, f }; }).filter(r => r.f.length).sort((a, b) => b.f.length - a.f.length);
    const linhasRota = rotas.slice(0, MAX_ROTAS).map(r => {
      const ok = r.g.filter(x => x.st === 'ok'), mot = contar(r.f, x => x.final)[0], F = JN().FINAL[mot[0]];
      const t = l => `${dur(med(l.map(x => dif(x.pronto, x.cheg))))} / ${dur(med(l.map(x => dif(x.bipeSaida != null ? x.bipeSaida : x.saida, x.pronto))))}`;
      return [`${r.nome} → ${r.destino}`, `${nf(r.f.length)} de ${nf(r.g.length)} (${pc(r.f.length, r.g.length)})`, `${F.nome}: ${nf(mot[1])} [${F.prova}]`, `fora ${t(r.f)}${ok.length ? ' · no prazo ' + t(ok) : ''}`, `${F.quem}: ${diretiva(mot[0], r.f.filter(x => x.final === mot[0]), D, un)}`];
    });
    if (linhasRota.length) {
      const b = [{ tipo: 'tabela', titulo: 'Cada rota com perda, da maior para a menor. Tempos: chegada → descarga / descarga → saída (valor do meio)', colunas: [['Rota (chegada → destino)', 22], [Un + ' fora', 12], ['Motivo principal', 22], ['Tempos', 16], ['Diretiva', 28]], linhas: linhasRota }];
      if (rotas.length > MAX_ROTAS) b.push({ tipo: 'texto', titulo: 'Demais rotas', linhas: [`Mais ${nf(rotas.length - MAX_ROTAS)} rotas somam ${nf(rotas.slice(MAX_ROTAS).reduce((s, r) => s + r.f.length, 0))} perdas; a planilha traz volume a volume.`] });
      pagina('Rota a rota', b);
    }
    return { titulo: (opt && opt.titulo) || 'Relatório de expedição', prontidao: P, paginas };
  }

  // ------------------------------------------------------------------ desenho em imagem
  const LARG = 1600, MARG = 36, ALT_MAX = 2200;
  const TINTA = '#17212E', CINZA = '#5F6E7C', LINHA = '#E1E6EC', VERM = '#C8102E', VERDE = '#15803D', FUNDO = '#F6F8FA', NAVY = '#1E2A38';
  const fonte = (g, px, peso) => { g.font = `${peso || 400} ${px}px "Segoe UI", system-ui, sans-serif`; };
  function quebrar(g, texto, larg) {
    const saida = []; let atual = '';
    for (let p of String(texto == null ? '' : texto).split(/\s+/).filter(Boolean)) {
      const junto = atual ? atual + ' ' + p : p;
      if (g.measureText(junto).width <= larg) { atual = junto; continue; }
      if (atual) saida.push(atual);
      while (g.measureText(p).width > larg && p.length > 1) { let n = p.length - 1; while (n > 1 && g.measureText(p.slice(0, n)).width > larg) n--; saida.push(p.slice(0, n)); p = p.slice(n); }
      atual = p;
    }
    if (atual) saida.push(atual);
    return saida.length ? saida : [''];
  }
  function ret(g, x, y, w, h, cor) { g.fillStyle = cor; g.fillRect(x, y, w, h); }
  function escrever(g, linhas, x, y, alt, cor) { g.fillStyle = cor; linhas.forEach((s, i) => g.fillText(s, x, y + i * alt)); }
  const W = LARG - 2 * MARG;

  /** cada bloco vira pedaços indivisíveis {h, desenhar(y), cabecalho}: é o que permite quebrar página sem cortar linha */
  function pedacos(g, b) {
    const l = [];
    if (b.tipo === 'numeros') {
      const w = (W - 14 * (b.itens.length - 1)) / b.itens.length;
      l.push({ h: 108, desenhar: (g, y) => b.itens.forEach((it, i) => { const x = MARG + i * (w + 14); ret(g, x, y, w, 94, FUNDO); fonte(g, 38, 700); g.fillStyle = it[2] === 'ruim' ? VERM : it[2] === 'bom' ? VERDE : TINTA; g.fillText(it[0], x + 16, y + 48); fonte(g, 16); g.fillStyle = CINZA; g.fillText(it[1], x + 16, y + 76); }) });
    } else if (b.tipo === 'destaque') {
      fonte(g, 22, 700); const t = quebrar(g, b.titulo, W - 40); fonte(g, 17); const c = quebrar(g, b.texto, W - 40);
      const h = t.length * 30 + c.length * 24 + 26;
      l.push({ h: h + 14, desenhar: (g, y) => { ret(g, MARG, y, W, h, '#FDF2F3'); ret(g, MARG, y, 6, h, VERM); fonte(g, 22, 700); escrever(g, t, MARG + 22, y + 32, 30, TINTA); fonte(g, 17); escrever(g, c, MARG + 22, y + 32 + t.length * 30, 24, TINTA); } });
    } else if (b.tipo === 'texto') {
      if (b.titulo) { fonte(g, 20, 700); const t = quebrar(g, b.titulo, W); l.push({ h: t.length * 28 + 6, junto: true, desenhar: (g, y) => { fonte(g, 20, 700); escrever(g, t, MARG, y + 22, 28, TINTA); } }); }
      for (const s of b.linhas) { fonte(g, 16.5); const c = quebrar(g, s, W - 22); l.push({ h: c.length * 23 + 5, desenhar: (g, y) => { fonte(g, 16.5); ret(g, MARG + 2, y + 9, 6, 6, CINZA); escrever(g, c, MARG + 18, y + 17, 23, TINTA); } }); }
      l.push({ h: 12, desenhar: () => {} });
    } else if (b.tipo === 'tabela') {
      const soma = b.colunas.reduce((s, c) => s + c[1], 0), larg = b.colunas.map(c => W * c[1] / soma);
      fonte(g, 20, 700); const t = quebrar(g, b.titulo, W);
      fonte(g, 15, 700); const cab = b.colunas.map((c, i) => quebrar(g, c[0], larg[i] - 16)); const hc = Math.max(...cab.map(c => c.length)) * 20 + 14;
      const cabecalho = { h: t.length * 28 + 8 + hc, desenhar: (g, y) => { fonte(g, 20, 700); escrever(g, t, MARG, y + 22, 28, TINTA); const yc = y + t.length * 28 + 8; ret(g, MARG, yc, W, hc, NAVY); fonte(g, 15, 700); let x = MARG; cab.forEach((c, i) => { escrever(g, c, x + 8, yc + 21, 20, '#FFFFFF'); x += larg[i]; }); } };
      l.push(Object.assign({ junto: true }, cabecalho));
      b.linhas.forEach((lin, k) => {
        fonte(g, 15.5); const cel = lin.map((v, i) => quebrar(g, v, larg[i] - 16)); const h = Math.max(...cel.map(c => c.length)) * 21 + 12;
        l.push({ h, cabecalho, desenhar: (g, y) => { if (k % 2) ret(g, MARG, y, W, h, FUNDO); ret(g, MARG, y + h - 1, W, 1, LINHA); fonte(g, 15.5); let x = MARG; cel.forEach((c, i) => { escrever(g, c, x + 8, y + 20, 21, TINTA); x += larg[i]; }); } });
      });
      l.push({ h: 18, desenhar: () => {} });
    } else if (b.tipo === 'cartao') {
      fonte(g, 18, 700); const t = quebrar(g, b.titulo, W * 0.56); fonte(g, 16, 700); const d = quebrar(g, b.direita || '', W * 0.4);
      const ht = Math.max(t.length, d.length) * 24 + 16;
      const corpo = b.linhas.map(([rot, txt]) => { fonte(g, 15.5, rot === 'Diretiva' || rot === 'Motivo real' ? 600 : 400); return { rot, c: quebrar(g, txt, W - 220) }; });
      const h = ht + corpo.reduce((s, c) => s + c.c.length * 21 + 8, 0) + 8;
      l.push({ h: h + 14, desenhar: (g, y) => {
        ret(g, MARG, y, W, h, '#FFFFFF'); g.strokeStyle = LINHA; g.lineWidth = 1.5; g.strokeRect(MARG, y, W, h);
        ret(g, MARG, y, W, ht, FUNDO); fonte(g, 18, 700); escrever(g, t, MARG + 14, y + 25, 24, TINTA);
        fonte(g, 16, 700); g.textAlign = 'right'; escrever(g, d, MARG + W - 14, y + 25, 24, VERM); g.textAlign = 'left';
        let yy = y + ht + 6;
        for (const c of corpo) { const forte = c.rot === 'Diretiva' || c.rot === 'Motivo real'; if (c.rot === 'Diretiva') ret(g, MARG + 8, yy - 1, W - 16, c.c.length * 21 + 6, '#EEF6F0'); fonte(g, 14, 700); g.fillStyle = CINZA; g.fillText(c.rot, MARG + 14, yy + 17); fonte(g, 15.5, forte ? 600 : 400); escrever(g, c.c, MARG + 200, yy + 17, 21, TINTA); yy += c.c.length * 21 + 8; }
      } });
    }
    return l;
  }

  /** modelo → lista de {nome, canvas}. `criar(largura, altura)` devolve um canvas (no navegador, document.createElement) */
  function desenhar(modelo, criar) {
    const medidor = criar(10, 10).getContext('2d'), folhas = [];
    const TOPO = 112, PE = 44;
    for (const pag of modelo.paginas) {
      const todos = []; for (const b of pag.blocos) todos.push(...pedacos(medidor, b));
      const partes = [[]]; let y = TOPO;
      for (let i = 0; i < todos.length; i++) {
        const p = todos[i], junto = p.junto && todos[i + 1] ? todos[i + 1].h : 0;
        if (y + p.h + junto > ALT_MAX - PE && partes[partes.length - 1].length) {
          partes.push([]); y = TOPO;
          if (p.cabecalho) { partes[partes.length - 1].push(p.cabecalho); y += p.cabecalho.h; }
        }
        partes[partes.length - 1].push(p); y += p.h;
      }
      partes.forEach((parte, k) => folhas.push({ pag, parte, k, de: partes.length }));
    }
    return folhas.map((f, n) => {
      const altura = TOPO + f.parte.reduce((s, p) => s + p.h, 0) + PE;
      const cv = criar(LARG, Math.ceil(altura)), g = cv.getContext('2d');
      ret(g, 0, 0, LARG, altura, '#FFFFFF');
      ret(g, 0, 0, LARG, 84, NAVY); g.fillStyle = '#FFFFFF'; fonte(g, 26, 700); g.fillText(modelo.titulo, MARG, 38); fonte(g, 18); g.fillText(f.pag.titulo + (f.de > 1 ? ` (${f.k + 1} de ${f.de})` : ''), MARG, 66);
      const selo = modelo.prontidao.pronto ? 'CONFERIDO' : 'PRÉVIA · NÃO ENVIAR';
      fonte(g, 18, 700); const ws = g.measureText(selo).width + 28; ret(g, LARG - MARG - ws, 24, ws, 36, modelo.prontidao.pronto ? VERDE : VERM); g.fillStyle = '#FFFFFF'; g.fillText(selo, LARG - MARG - ws + 14, 48);
      let y = TOPO;
      for (const p of f.parte) { p.desenhar(g, y); y += p.h; }
      fonte(g, 14); g.fillStyle = CINZA; g.fillText(`Base MG CGE · horários do JMS · “comprovado” sai dos horários; “indício” precisa de confirmação · folha ${n + 1} de ${folhas.length}`, MARG, altura - 18);
      return { nome: `${String(n + 1).padStart(2, '0')} ${f.pag.titulo}${f.de > 1 ? ' ' + (f.k + 1) : ''}.png`, canvas: cv };
    });
  }
  const API = { montar, prontidao, diretiva, desenhar, pedacos, quebrar, DIRETIVA_FATOR, MAX_VEICULOS, MAX_ROTAS };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Relatorio = API;
})(typeof self !== 'undefined' ? self : globalThis);
