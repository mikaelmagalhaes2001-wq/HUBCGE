'use strict';
/* FALTA DE BIPE (recebimento e expedição): contas do Painel visual e da planilha (lógica pura, sem tela e sem rede).
   Cada módulo entrega as linhas que já lê; aqui elas viram um formato único. Nenhum nome de pessoa entra nas análises:
   as listas por colaborador continuam só nas abas que os módulos já tinham. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(); else root.FALTA = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const CORES = ['#2563EB', '#0F9D75', '#7C4FD0', '#E8710A', '#0E7490', '#B45309'];
  const SEM = '(sem informação)';
  const txt = v => (v === null || v === undefined ? '' : String(v).trim());
  const p2 = n => String(n).padStart(2, '0');
  /** Date ou texto -> "AAAA-MM-DD HH:MM:SS" (hora local, como o JMS mostra) */
  function quandoTxt(v) {
    if (v instanceof Date) return isNaN(v) ? '' : `${v.getFullYear()}-${p2(v.getMonth() + 1)}-${p2(v.getDate())} ${p2(v.getHours())}:${p2(v.getMinutes())}:${p2(v.getSeconds())}`;
    const s = txt(v); let m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(:\d{2})?)/.exec(s);
    if (m) return m[1] + ' ' + (m[3] ? m[2] : m[2] + ':00');
    m = /^(\d{2})\/(\d{2})\/(\d{4})[ ,]+(\d{2}:\d{2}(:\d{2})?)/.exec(s);
    return m ? `${m[3]}-${m[2]}-${m[1]} ${m[5] ? m[4] : m[4] + ':00'}` : '';
  }
  const ms = s => (s ? Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10), +s.slice(11, 13), +s.slice(14, 16), +s.slice(17, 19) || 0) : null);
  /** horas entre dois momentos; negativo ou ausente vira null (não entra na média) */
  const horasEntre = (a, b) => { const x = ms(quandoTxt(a)), y = ms(quandoTxt(b)); return x === null || y === null || y < x ? null : (y - x) / 3600000; };
  const numero = v => { if (v === '' || v === null || v === undefined) return null; const n = Number(String(v).replace(',', '.')); return isFinite(n) && n >= 0 ? n : null; };

  const FAIXAS = [{ id: 'f0', nome: 'até 1 h', ate: 1 }, { id: 'f1', nome: '1 a 3 h', ate: 3 }, { id: 'f2', nome: '3 a 6 h', ate: 6 }, { id: 'f3', nome: '6 a 12 h', ate: 12 }, { id: 'f4', nome: '12 a 24 h', ate: 24 }, { id: 'f5', nome: '1 a 2 dias', ate: 48 }, { id: 'f6', nome: 'mais de 2 dias', ate: Infinity }];
  const faixaDe = h => (h === null || h === undefined ? '' : FAIXAS.find(f => h <= f.ate).id);
  const mediana = l => { if (!l.length) return null; const s = l.slice().sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

  /* ---------- conferência da coleta: cada dia lido do relatório x o total oficial do próprio JMS ---------- */
  function conferencia(coletas, campo) {
    if (!coletas || !coletas.length) return null;
    const outro = campo === 'rec' ? 'exp' : 'rec', nomes = { rec: 'sem bipe no recebimento', exp: 'sem bipe na expedição' };
    const dias = coletas.map(c => ({ dia: c.dia, lidas: c.lidas, total: c.total, nosso: c[campo], oficial: c.oficial ? c.oficial[campo] : null, fora: c[outro], releituras: c.releituras,
      ok: !c.fechou || (c.oficial && c.oficial[campo] !== c[campo]) ? false : c.oficial ? true : null }));
    const ok = dias.some(d => d.ok === false) ? false : dias.every(d => d.ok === true) ? true : null;
    return { ok, nome: nomes[campo], nomeFora: nomes[outro], dias,
      titulo: ok === true ? 'Coleta conferida com o total oficial do JMS' : ok === false ? 'ATENÇÃO: a coleta não fechou com o total oficial do JMS' : 'Coleta sem conferência: o total oficial do JMS não respondeu' };
  }

  const contar = l => { const m = new Map(); for (const k of l) if (k) m.set(k, (m.get(k) || 0) + 1); return Array.from(m.entries()).map(e => ({ nome: e[0], n: e[1] })).sort((a, b) => b.n - a.n); };
  const maisComum = l => { const c = contar(l)[0]; return c ? c.nome + ' (' + c.n + ')' : ''; };

  /* ---------- recebimento ---------- */
  const COLS_REC = [['Remessa', 'id'], ['Horário que define o turno', 'quando'], ['Turno', 'turno'], ['De onde veio o turno', 'fonte'], ['Por que não tem turno', 'motivo'], ['Origem do trecho', 'origem'], ['Linha da viagem', 'linha'], ['ID da viagem (origem)', 'viagem'], ['ID da viagem que chegou ao CGE', 'viagemCge'], ['Placa', 'placa'], ['Teve bipe de recebimento depois?', 'descarga'],
    ['Saída do CGE (bipe de carregamento)', 'saidaHora'], ['Turno dessa saída', 'tsaida'], ['Saiu para', 'destino'], ['Cruzamento', 'cruz'], ['Situação', 'status']];
  /* Regra da planilha FBR: o turno vem do deslacre no CGE; sem ele, do fim da descarga, da chegada ou do bipe de descarga, nesta ordem.
     A viagem é a que chegou ao CGE: direta ou, quando o ID de carregamento termina num hub, a do hub cruzada por horário. */
  const FONTES = [[26, 'Deslacre no CGE'], [28, 'Fim da descarga no CGE'], [27, 'Chegada no CGE'], [7, 'Bipe de descarga']];
  const TURNOS_PADRAO = [{ nome: 'T1', inicio: '06:00' }, { nome: 'T2', inicio: '14:00' }, { nome: 'T3', inicio: '22:00' }];
  function turnoDaHora(q, turnos) {
    if (!q) return '';
    const l = (turnos && turnos.length ? turnos : TURNOS_PADRAO).map(t => { const p = String(t.inicio).split(':').map(Number); return { nome: t.nome, min: (p[0] || 0) * 60 + (p[1] || 0) }; }).sort((x, y) => x.min - y.min);
    const m = +q.slice(11, 13) * 60 + +q.slice(14, 16); let nome = l[l.length - 1].nome;
    for (const t of l) if (t.min <= m) nome = t.nome;
    return nome;
  }
  /* cada motivo: o que aconteceu e o que fazer para resolver */
  const MOTIVOS = {
    erro: ['A consulta ao JMS falhou para este pacote', 'Não é dado do pacote: gere de novo só essas remessas.'],
    semCarga: ['Nenhum bipe de carregamento na origem com destino ao CGE', 'Sem esse bipe não há viagem onde procurar deslacre. Conferir na origem como o pacote foi enviado.'],
    semId: ['Bipe de carregamento sem ID de viagem', 'A origem carregou sem vincular viagem. Cobrar a origem pelo número da viagem.'],
    semDados: ['O JMS não devolveu os dados da viagem informada', 'Conferir o ID na tela de viagens; aumentar a janela de busca nas Configurações.'],
    hubSemChegada: ['A viagem vai até um hub e ainda não tem chegada lá', 'O pacote ainda está no primeiro trecho, ou o hub não registrou a chegada.'],
    semHubCge: ['Chegou ao hub, mas nenhuma viagem do hub ao CGE cabe no horário', 'Não dá para saber qual veículo trouxe. Conferir a saída do hub (bipe ou lacre).'],
    semTrecho: ['A viagem informada não tem trecho que termine no CGE', 'O ID do carregamento é de outra rota. Conferir como o pacote chegou ao CGE.'],
    semRegistro: ['A viagem chega ao CGE, mas sem deslacre, fim de descarga nem chegada registrados', 'Falta o lançamento do veículo no JMS (ou ele ainda está em trânsito).']
  };
  function motivoSemTurno(l, cruz, id) {
    if (cruz === 'Erro na consulta' || txt(l['Status']) === 'Erro na consulta') return 'erro';
    if (!id) return txt(l['Status']) === 'Sem ID' ? 'semId' : 'semCarga';
    if (/^ID sem dados/.test(cruz)) return 'semDados';
    if (/hub ainda sem chegada/.test(cruz)) return 'hubSemChegada';
    if (/^Sem viagem hub/.test(cruz)) return 'semHubCge';
    if (cruz === 'ID sem trecho para o CGE') return 'semTrecho';
    return 'semRegistro';
  }
  function recebimento(dados) {
    const fbr = new Map((dados.fbrRows || []).map(r => [txt(r[0]), r]));
    const linhas = (dados.linhas || []).map(l => {
      const r = fbr.get(txt(l['Remessa'])) || [], id = txt(l['ID - Origem p/ CGE']), cruz = txt(r[32]);
      const direto = { 26: l['Deslacre CGE'], 28: l['Fim Descarga CGE'], 27: l['Chegada CGE'], 7: l['Hora Descarga'] };
      const v = i => quandoTxt(r[i]) || quandoTxt(direto[i]);
      const f = FONTES.find(x => v(x[0])), ref = f ? v(f[0]) : '', viaHub = !!txt(r[34]);
      const turno = turnoDaHora(ref, dados.turnos), mot = turno ? '' : motivoSemTurno(l, cruz, id);
      const bip = txt(l['Descarga CGE (bipou?)']) === 'Sim' || !!quandoTxt(r[7]), saida = quandoTxt(r[11]);
      return {
        id: txt(l['Remessa']), quando: ref, turno, critico: !bip,
        d: { fonte: f ? f[1] + (viaHub ? ' (viagem do hub, cruzada por horário)' : '') : '', motivo: mot ? MOTIVOS[mot][0] : '', origem: txt(r[30]) || txt(l['Origem do Trecho']) || txt(l['Base Origem (carregamento)']), carreg: txt(l['Base Origem (carregamento)']),
          linha: txt(r[29]) || txt(l['Linha da Viagem']), viagem: id, viagemCge: viaHub ? txt(r[34]) : (v(26) || v(27) || v(28) ? id : ''), placa: txt(r[31]) || txt(l['Placa']), tcarreg: txt(l['Turno Carregamento']), descarga: bip ? 'Sim, depois' : 'Não',
          saidaHora: saida, tsaida: turnoDaHora(saida, dados.turnos), destino: txt(r[12]), cruz, classe: txt(l['Classificação ID']), status: txt(l['Status']) },
        t: { estrada: horasEntre(l['Data/Hora Carregamento Origem'], v(27) || v(26)), patio: horasEntre(v(27), v(26)), bipe: horasEntre(v(26), v(7)), ficou: horasEntre(ref, saida) },
        motivo: mot
      };
    });
    const semTurno = linhas.filter(l => !l.turno);
    const motivos = Object.keys(MOTIVOS).map(k => { const q = semTurno.filter(l => l.motivo === k); return { chave: k, nome: MOTIVOS[k][0], oQueFazer: MOTIVOS[k][1], n: q.length, comSaida: q.filter(l => l.d.saidaHora).length, destino: maisComum(q.map(l => l.d.destino)), origem: maisComum(q.map(l => l.d.origem)) }; }).filter(m => m.n).sort((x, y) => y.n - x.n);
    const comTurno = linhas.filter(l => l.turno), fontes = contar(comTurno.map(l => l.d.fonte));
    const n = f => linhas.filter(f).length, distintos = k => new Set(linhas.map(l => l.d[k]).filter(Boolean)).size;
    return {
      modulo: 'recebimento', titulo: 'Sem bipe no recebimento', referencia: 'deslacre no CGE; sem ele, fim da descarga, chegada ou bipe de descarga', semTurno: { total: semTurno.length, de: linhas.length, motivos, fontes }, criticoNome: 'ainda sem bipe de recebimento', linhas, conferencia: conferencia(dados.coletas, 'rec'), colunas: COLS_REC,
      cartoes: [
        { nome: 'Sem bipe no recebimento', n: linhas.length, nota: 'remessas analisadas', cor: '#1E2A38' },
        { nome: 'Ainda sem bipe de recebimento', n: n(l => l.critico), nota: 'nenhum bipe de descarga no CGE até agora', cor: '#C8102E', filtro: { critico: true } },
        { nome: 'Receberam o bipe depois', n: n(l => !l.critico), nota: 'o histórico já mostra o bipe de recebimento', cor: '#0F9D75', filtro: { critico: false } },
        { nome: 'Com viagem de origem', n: n(l => l.d.viagem), nota: distintos('viagem') + ' viagens diferentes', cor: '#2563EB' },
        { nome: 'Sem turno identificado', n: semTurno.length, nota: 'o motivo de cada um está no quadro abaixo', cor: '#B45309', filtro: { semQuando: true } },
        { nome: 'Origens envolvidas', n: distintos('origem'), nota: 'bases que mandaram', cor: '#7C4FD0' }
      ],
      dims: [
        { id: 'origem', nome: 'Origem do trecho', titulo: 'De onde veio', grafico: true },
        { id: 'destino', nome: 'Saiu do CGE para', titulo: 'Para onde saiu sem o bipe de recebimento' },
        { id: 'tsaida', nome: 'Turno da saída do CGE', titulo: 'Turno em que saiu do CGE (não é o turno do recebimento)' },
        { id: 'viagem', nome: 'Viagem', titulo: 'Viagens que concentram a falta', grafico: true, extra: 'linha' },
        { id: 'linha', nome: 'Linha da viagem', titulo: 'Linhas (rotas)' },
        { id: 'placa', nome: 'Placa', titulo: 'Placas' },
        { id: 'tcarreg', nome: 'Turno do carregamento na origem', titulo: 'Turno em que a origem carregou' },
        { id: 'carreg', nome: 'Base do carregamento', titulo: 'Quem carregou na origem (base)' },
        { id: 'cruz', nome: 'Cruzamento viagem × CGE', titulo: 'Como a viagem foi identificada' },
        { id: 'classe', nome: 'Classificação do ID', titulo: 'Classificação do ID' },
        { id: 'status', nome: 'Situação da consulta', titulo: 'Situação' }
      ],
      tempos: [
        { id: 'estrada', nome: 'Carregamento na origem → chegada no CGE' },
        { id: 'patio', nome: 'Chegada → deslacre' },
        { id: 'bipe', nome: 'Deslacre → bipe de recebimento (quando houve)' },
        { id: 'ficou', nome: 'Horário do turno → saída do CGE' }
      ]
    };
  }

  /* ---------- expedição ---------- */
  const COLS_EXP = [['Remessa', 'id'], ['Referência', 'quando'], ['Turno', 'turno'], ['Último bipe (tipo)', 'ultimo'], ['Viagem de saída', 'saida'], ['Destino', 'destino'], ['Viagem recebida', 'viagem'], ['Situação da saca', 'saca'], ['Janela da viagem', 'janela'], ['Conclusão', 'conclusao'], ['Caminhão (rastreio)', 'caminhao'], ['Como saiu', 'comoSaiu']];
  function expedicao(dados, cam) {
    const rastreio = new Map(((cam && cam.linhas) || []).map(l => [txt(l.remessa).toUpperCase(), l]));
    const det = dados.det && dados.det.linhas && dados.det.linhas.length ? dados.det.linhas : null;
    const doRastreio = id => { const c = rastreio.get(txt(id).toUpperCase()); return c ? { caminhao: c.levou ? txt(c.levou.id) : '', comoSaiu: txt(c.situacao), tcam: txt(c.turnoCaminhao) } : { caminhao: '', comoSaiu: '', tcam: '' }; };
    const linhas = det ? det.map(l => {
      const c = doRastreio(l['Remessa']), saida = txt(l['Viagem de saída (usada)']);
      return {
        id: txt(l['Remessa']), quando: quandoTxt(l['Última movimentação (real)']) || quandoTxt(l['Hora último bipe CGE']), turno: txt(l['Turno última movimentação']), critico: !saida,
        d: Object.assign({ ultimo: txt(l['Último bipe sistema (tipo)']), saida, destino: txt(l['Destino da saída']), viagem: txt(l['ID origem p/ CGE']), linha: txt(l['Linha da viagem']), saca: txt(l['Situação da saca']), janela: txt(l['Remessa x janela da viagem']), conclusao: txt(l['Conclusão']), diag: txt(l['Diagnóstico']), carregou: txt(l['Remessa bipada no carregamento?']), vinculo: txt(l['Vínculo com a viagem']), papel: txt(l['Papel do responsável']), fonte: txt(l['Fonte da última movimentação']) }, c),
        t: { parado: numero(l['Parado há (h)']), cge: horasEntre(l['Deslacre CGE'], l['Hora bipe da saca']), lacre: horasEntre(l['Hora bipe da saca'], l['Saída real']) }
      };
    }) : (dados.flagged || []).map(r => {
      const q = quandoTxt(r.unloadArriveTime) || quandoTxt(r.operateTime), id = txt(r.billcode), c = doRastreio(id);
      return { id, quando: q, turno: txt(r._turno), critico: !c.caminhao, d: Object.assign({ ultimo: txt(r.operateType), saida: '', destino: txt(r.dispatchNetworkName), viagem: txt(r.arriveOrder || r.transfercode), linha: '', saca: '', janela: '', conclusao: '', diag: '', carregou: '', vinculo: '', papel: '', fonte: '' }, c), t: {} };
    });
    const n = f => linhas.filter(f).length, distintos = k => new Set(linhas.map(l => l.d[k]).filter(Boolean)).size;
    const cartoes = [{ nome: 'Sem bipe na expedição', n: linhas.length, nota: 'remessas analisadas', cor: '#1E2A38' }];
    if (det) cartoes.push(
      { nome: 'Com viagem de saída', n: n(l => l.d.saida), nota: distintos('saida') + ' viagens de saída', cor: '#0F9D75', filtro: { critico: false } },
      { nome: 'Sem viagem de saída', n: n(l => l.critico), nota: 'procurar no pátio e no estoque', cor: '#C8102E', filtro: { critico: true } },
      { nome: 'Pronta só depois do lacre', n: n(l => /DEPOIS do lacre/.test(l.d.janela)), nota: 'não dava para ir nesse caminhão', cor: '#B45309', filtro: { texto: ['janela', 'DEPOIS do lacre'] } },
      { nome: 'Pronta antes ou durante a carga', n: n(l => /ANTES|DURANTE/.test(l.d.janela)), nota: 'dava para ter sido bipada', cor: '#E8710A', filtro: { texto: ['janela', 'ANTES|DURANTE'] } });
    else cartoes.push({ nome: 'Com caminhão no rastreio', n: n(l => l.d.caminhao), nota: 'análise detalhada indisponível', cor: '#0F9D75', filtro: { critico: false } }, { nome: 'Sem caminhão identificado', n: n(l => l.critico), nota: '', cor: '#C8102E', filtro: { critico: true } });
    cartoes.push({ nome: 'Parados há mais de 24 h', n: n(l => (l.t.parado || 0) > 24), nota: 'desde a última movimentação', cor: '#7C4FD0', filtro: { paradoMais: 24 } });
    return {
      modulo: 'expedicao', titulo: 'Sem bipe na expedição', conferencia: conferencia(dados.coletas, 'exp'), referencia: det ? 'última movimentação real da remessa' : 'descarga no CGE (ou última operação)', criticoNome: det ? 'sem viagem de saída' : 'sem caminhão identificado', linhas, colunas: COLS_EXP, cartoes: cartoes.filter(c => c.n || !c.filtro || c.filtro.critico !== undefined),
      dims: [
        { id: 'saida', nome: 'Viagem de saída', titulo: 'Viagens de saída que levaram sem o bipe', grafico: true, extra: 'destino' },
        { id: 'destino', nome: 'Destino', titulo: 'Para onde foi (ou deveria ir)', grafico: true },
        { id: 'viagem', nome: 'Viagem recebida', titulo: 'Viagem em que chegou ao CGE' },
        { id: 'ultimo', nome: 'Tipo do último bipe', titulo: 'Onde o processo parou' },
        { id: 'saca', nome: 'Situação da saca', titulo: 'Saca' },
        { id: 'janela', nome: 'Remessa × janela da viagem', titulo: 'Ficou pronta antes ou depois da carga?' },
        { id: 'diag', nome: 'Diagnóstico', titulo: 'Diagnóstico' },
        { id: 'conclusao', nome: 'Conclusão', titulo: 'Conclusão' },
        { id: 'comoSaiu', nome: 'Rastreio por caminhão', titulo: 'O que o rastreio dos caminhões mostrou' },
        { id: 'caminhao', nome: 'Caminhão que levou', titulo: 'Caminhões no rastreio', extra: 'comoSaiu' },
        { id: 'papel', nome: 'Etapa responsável', titulo: 'Etapa do provável responsável' },
        { id: 'linha', nome: 'Linha da viagem recebida', titulo: 'Linhas (rotas) de chegada' }
      ],
      tempos: [
        { id: 'parado', nome: 'Parado desde a última movimentação' },
        { id: 'cge', nome: 'Deslacre → bipe da saca' },
        { id: 'lacre', nome: 'Bipe da saca → saída do caminhão' }
      ]
    };
  }

  /* o que significa cada coluna (aba "Como ler" das planilhas) */
  const EXPLICA = {
    id: 'Número da remessa.', quando: 'O horário usado para dizer o turno, a hora e o dia.', turno: 'Turno do horário de referência. Em branco: nenhum horário da regra existe.',
    fonte: 'Qual horário definiu o turno, e se a viagem foi a direta ou a do hub cruzada por horário.', motivo: 'Preenchido só quando não há turno: por que nenhum horário da regra foi encontrado.',
    origem: 'Base de onde a viagem saiu.', linha: 'Rota da viagem.', viagem: 'Viagem informada no bipe de carregamento.', viagemCge: 'Viagem que de fato chegou ao CGE (muda quando há hub no meio).', placa: 'Placa do veículo.',
    descarga: 'Se, depois do relatório, o histórico já mostra o bipe de recebimento (descarga no CGE).', saidaHora: 'Bipe de carregamento no CGE: prova que o pacote saiu. É cruzamento, não define o turno do recebimento.',
    tsaida: 'Turno em que saiu do CGE.', destino: 'Para onde o pacote seguiu.', cruz: 'Como a viagem foi cruzada com o CGE.', status: 'Resultado da consulta ao JMS para a remessa.',
    ultimo: 'Tipo do último bipe registrado: mostra onde o processo parou.', saida: 'Viagem de saída ligada à remessa (confirmada pela saca ou provável).', saca: 'Se a saca foi bipada no carregamento e a remessa não.',
    janela: 'Se o pacote ficou pronto antes, durante ou depois do carregamento da viagem. Depois do lacre: não dava para ter ido nela.', conclusao: 'Frase com o que os registros mostram para a remessa.',
    caminhao: 'Caminhão apontado pelo rastreio.', comoSaiu: 'Força da prova do rastreio: provado, provável, sem saída ou não identificado.'
  };

  /* ---------- filtro (todo número da tela abre a lista) ---------- */
  function filtrar(A, f) {
    return A.linhas.filter(l => (f.turno === undefined || l.turno === f.turno) && (f.critico === undefined || l.critico === f.critico) && (!f.semQuando || !l.quando)
      && (f.dim === undefined || (l.d[f.dim] || SEM) === f.valor) && (f.hora === undefined || (l.quando && +l.quando.slice(11, 13) === f.hora)) && (f.dia === undefined || l.quando.slice(0, 10) === f.dia)
      && (!f.tempo || faixaDe(l.t[f.tempo]) === f.faixa) && (!f.texto || new RegExp(f.texto[1]).test(l.d[f.texto[0]] || '')) && (f.paradoMais === undefined || (l.t.parado || 0) > f.paradoMais));
  }

  /* ---------- análise ---------- */
  function analisar(M) {
    const L = M.linhas;
    const nomes = Array.from(new Set(L.map(l => l.turno))).sort((a, b) => (a === '') - (b === '') || a.localeCompare(b, 'pt-BR', { numeric: true }));
    const turnos = nomes.map((nome, i) => { const l = L.filter(x => x.turno === nome); return { id: nome, nome: nome || 'Sem turno', cor: nome ? CORES[i % CORES.length] : '#8595A8', total: l.length, criticos: l.filter(x => x.critico).length }; });
    const zero = () => turnos.map(() => 0), it = new Map(nomes.map((n, i) => [n, i]));
    const horas = Array.from({ length: 24 }, zero), dias = new Map();
    for (const l of L) {
      if (!l.quando) continue;
      const h = +l.quando.slice(11, 13), d = l.quando.slice(0, 10); horas[h][it.get(l.turno)]++;
      let g = dias.get(d); if (!g) dias.set(d, g = { dia: d, total: 0, t: zero(), h: new Array(24).fill(0) }); g.total++; g.t[it.get(l.turno)]++; g.h[h]++;
    }
    const dims = M.dims.map(def => {
      const m = new Map();
      for (const l of L) {
        const k = l.d[def.id] || SEM; let g = m.get(k); if (!g) m.set(k, g = { chave: k, total: 0, criticos: 0, t: zero(), extra: '' });
        g.total++; if (l.critico) g.criticos++; g.t[it.get(l.turno)]++; if (def.extra && !g.extra) g.extra = l.d[def.extra] || '';
      }
      const itens = Array.from(m.values()).sort((a, b) => (a.chave === SEM) - (b.chave === SEM) || b.total - a.total || a.chave.localeCompare(b.chave, 'pt-BR'));
      // concentração: quantos grupos identificados somam 80% das remessas identificadas
      const ident = itens.filter(g => g.chave !== SEM), soma = ident.reduce((s, g) => s + g.total, 0); let ac = 0, k80 = 0;
      while (k80 < ident.length && ac < 0.8 * soma) ac += ident[k80++].total;
      return Object.assign({}, def, { itens, grupos: ident.length, identificadas: soma, k80 });
    }).filter(d => d.grupos > 0);
    const tempos = M.tempos.map(def => {
      const com = L.filter(l => l.t[def.id] !== null && l.t[def.id] !== undefined), v = com.map(l => l.t[def.id]);
      return Object.assign({}, def, { n: com.length, mediana: mediana(v), media: v.length ? v.reduce((a, b) => a + b, 0) / v.length : null, maior: v.length ? v.reduce((a, b) => Math.max(a, b), 0) : null,
        faixas: FAIXAS.map(f => { const l = com.filter(x => faixaDe(x.t[def.id]) === f.id); const t = zero(); l.forEach(x => t[it.get(x.turno)]++); return { id: f.id, nome: f.nome, total: l.length, t }; }) });
    }).filter(t => t.n > 0);
    return Object.assign({}, M, { total: L.length, criticos: L.filter(l => l.critico).length, turnos, horas, dias: Array.from(dias.values()).sort((a, b) => a.dia.localeCompare(b.dia)), semQuando: L.filter(l => !l.quando).length, dims, tempos });
  }
  const br = d => (d ? d.slice(8, 10) + '/' + d.slice(5, 7) : '—');
  const nf = n => Number(n || 0).toLocaleString('pt-BR');
  const pc = (a, b) => (b ? (100 * a / b).toFixed(1).replace('.', ',') + '%' : '—');
  const dur = h => (h === null || h === undefined ? '—' : h >= 48 ? (h / 24).toFixed(1).replace('.', ',') + ' dias' : h >= 1 ? Math.floor(h) + ' h ' + p2(Math.floor((h % 1) * 60)) + ' min' : Math.round(h * 60) + ' min');

  /** frases calculadas, iguais na tela e na planilha */
  function leitura(A) {
    if (!A.total) return ['Nenhuma remessa nesta consulta.'];
    const s = [`<b>${nf(A.total)}</b> remessas; <b>${nf(A.criticos)}</b> (${pc(A.criticos, A.total)}) estão ${A.criticoNome}.`];
    const comTurno = A.turnos.filter(t => t.id);
    if (comTurno.length) { const m = comTurno.slice().sort((a, b) => b.total - a.total)[0]; s.push(`O <b>${m.nome}</b> concentra <b>${nf(m.total)}</b> (${pc(m.total, A.total)}).`); }
    const hs = A.horas.map((v, h) => [h, v.reduce((a, b) => a + b, 0)]).sort((a, b) => b[1] - a[1])[0];
    if (hs && hs[1]) s.push(`A hora com mais remessas é <b>${p2(hs[0])}h</b> (${nf(hs[1])}).`);
    for (const d of A.dims.filter(x => x.grafico)) {
      const m = d.itens[0];
      s.push(`${d.nome}: <b>${nf(d.k80)}</b> de ${nf(d.grupos)} somam 80% das identificadas; o maior é <b>${m.chave.replace(/[&<>]/g, '')}</b> com ${nf(m.total)} (${pc(m.total, A.total)}).`);
    }
    const t = A.tempos[0]; if (t) s.push(`${t.nome}: metade em até <b>${dur(t.mediana)}</b>; o maior caso, ${dur(t.maior)}.`);
    if (A.semQuando) s.push(`${nf(A.semQuando)} remessa(s) sem horário de referência ficam fora dos gráficos por hora e por dia.`);
    return s;
  }
  return { CORES, SEM, FAIXAS, EXPLICA, turnoDaHora, MOTIVOS, conferencia, quandoTxt, horasEntre, faixaDe, mediana, recebimento, expedicao, analisar, filtrar, leitura, br, nf, pc, dur };
});
