'use strict';
/* ANÁLISES WESLEY: contas por turno de um dia (lógica pura, sem tela e sem rede).
   Entrada = o "dia" guardado pelo motor (wesleycoleta.js). Saída = indicadores de T1, T2 e T3.
   TURNOS (regra do usuário, 28/11/2026), todos dentro do MESMO dia do calendário:
   T1 06:00–14:00 · T2 14:00–22:00 · T3 00:00–06:00 + 22:00–24:00.
   Os cortes são em hora cheia de propósito: o relatório oficial da esteira no JMS só agrupa por hora cheia. */
(function (root) {
  const TURNOS = ['T1', 'T2', 'T3'];
  const COLUNAS = TURNOS.concat('DIA');   // DIA = os três turnos juntos (o mesmo dia, 00:00–24:00)
  const NOME = { T1: 'T1', T2: 'T2', T3: 'T3', DIA: 'Total' };
  const JANELA = { T1: '06:00–14:00', T2: '14:00–22:00', T3: '00:00–06:00 e 22:00–24:00', DIA: '3 turnos · 00:00–24:00' };
  const TOL = 15;            // min de tolerância de chegada e de saída (mesma dos módulos Recebimento e Saída)
  const SOLTO_PCT = 1;       // sem deslacre, menos que isso da carga são bipes avulsos (regra do Recebimento)
  const ABERTA_MIN = 60;     // com bipe há menos de 1 hora na hora da leitura, ainda está em andamento
  const FIM_PCT = 95;        // regra do usuário (28/11): descarga/carga TERMINA no bipe em que 95% dos pacotes do veículo foram lidos (ignora as sobras)

  const turnoDaHora = (h) => (h >= 6 && h < 14 ? 'T1' : h >= 14 && h < 22 ? 'T2' : 'T3');
  const ms = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(s || ''); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)) : null; };
  const minutos = (a, b) => { const x = ms(a), y = ms(b); return x == null || y == null ? null : (y - x) / 60000; };
  /** turno do horário, só se ele cair no dia analisado */
  const turnoDe = (s, dia) => (s && String(s).slice(0, 10) === dia ? turnoDaHora(Number(String(s).slice(11, 13))) : null);
  const doTurno = (h, turno) => turno === 'DIA' || turnoDaHora(h) === turno;
  const noTurno = (s, dia, turno) => { const t = turnoDe(s, dia); return !!t && (turno === 'DIA' || t === turno); };
  const somaDia = (d, n) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  const media = (l) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null);
  const mediana = (l) => { if (!l.length) return null; const s = l.slice().sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const pct = (a, b) => (b ? a / b : null);
  const porTurno = (f) => ({ T1: f('T1'), T2: f('T2'), T3: f('T3') });

  // ---------- bipes de uma viagem ----------
  /** lista de bipes do JMS -> 1º bipe de cada pacote, em ordem (o mesmo pacote bipado de novo não conta) */
  function primeirosBipes(regs) {
    const m = new Map();
    for (const x of regs || []) { const t = x.scanTime, b = x.billCode; if (!t || !b) continue; const a = m.get(b); if (!a || t < a) m.set(b, t); }
    return Array.from(m.values()).sort();
  }
  /** horário do bipe que completa FIM_PCT% dos pacotes (lista em ordem) */
  const fimPct = (t) => (t.length ? t[Math.ceil((t.length * FIM_PCT) / 100 - 1e-9) - 1] : null);
  /** conta por hora (chave "AAAA-MM-DD HH") */
  function porHora(tempos) { const o = {}; for (const t of tempos) { const k = String(t).slice(0, 13); o[k] = (o[k] || 0) + 1; } return o; }

  /** descarga de uma viagem: mesmas regras do Recebimento (bipe antes do check-in/deslacre é antecipado, salvo se for metade da carga ou mais) */
  function resumirDescarga(v, regs) {
    const todos = primeirosBipes(regs), carga = Number(v.carga) || 0;
    let piso = [v.checkin, v.deslacre].filter(Boolean).sort().pop() || null;
    let antes = piso ? todos.filter((t) => t < piso).length : 0;
    const registroAtrasado = carga > 0 && antes >= carga / 2;
    if (registroAtrasado) { piso = null; antes = 0; }
    let tempos = piso ? todos.filter((t) => t >= piso) : todos;
    const avulsos = !v.deslacre && tempos.length > 0 && carga > 0 && (tempos.length / carga) * 100 < SOLTO_PCT;
    if (avulsos) tempos = [];
    return { n: tempos.length, ini: tempos[0] || null, fim: tempos[tempos.length - 1] || null, fim95: fimPct(tempos), antecipados: antes, avulsos: !!avulsos, registroAtrasado, horas: porHora(tempos) };
  }
  /* RECEBIMENTO (pedido do usuário, 29/11/2026): sai da lista de bipes de descarga de CADA veículo. O pacote conta no dia e no
     turno do bipe de recebimento dele (o 1º no veículo), mesmo que o veículo tenha chegado antes; cada pacote uma vez no dia. */
  /** remessa → 1º bipe no veículo, só as que têm esse 1º bipe no dia */
  function bipesDoDia(regs, dia) {
    const m = new Map();
    for (const x of regs || []) { const t = x.scanTime, b = x.billCode; if (!t || !b) continue; const a = m.get(b); if (!a || t < a) m.set(b, t); }
    // etiqueta de saca (BR + 11 dígitos) não é pacote: a mesma regra do Painel de Recebimento
    for (const [b, t] of m) if (String(t).slice(0, 10) !== dia || /^BR\d{11}$/.test(b)) m.delete(b);
    return m;
  }
  /** o veículo inteiro, em todos os dias */
  function totalDaDescarga(regs, dia) {
    const t = primeirosBipes(regs);
    return { n: t.length, ini: t[0] || null, fim: t[t.length - 1] || null, antes: t.filter((q) => q.slice(0, 10) < dia).length, depois: t.filter((q) => q.slice(0, 10) > dia).length };
  }
  /** pares = [[veículo, bipesDoDia]]; um pacote que está em dois veículos fica no do 1º bipe. contados = remessas já usadas (é atualizado) */
  function distribuirDia(pares, contados) {
    const todos = [];
    for (const [v, m] of pares) { v.rec = { n: 0, rep: 0, de: null, ate: null, horas: {} }; for (const [b, t] of m) todos.push([t, b, v]); }
    todos.sort((a, c) => (a[0] < c[0] ? -1 : a[0] > c[0] ? 1 : 0));
    for (const [t, b, v] of todos) {
      const r = v.rec;
      if (contados.has(b)) { r.rep++; continue; }
      contados.add(b); r.n++; if (!r.de) r.de = t; r.ate = t;
      const k = String(t).slice(0, 13); r.horas[k] = (r.horas[k] || 0) + 1;
    }
  }
  const GRUPOS_RECEB = [['dia', 'Chegaram no dia'], ['antes', 'Chegaram antes e ainda descarregaram no dia'], ['sem', 'Sem chegada registrada no JMS (sem check-in e sem deslacre)'], ['depois', 'Chegada registrada só depois do dia']];
  function recebimentoPorVeiculo(d, turno, lista) {
    if (!d.bip || !d.bip.completa) return null;                       // falta procurar veículo que só aparece nas bipagens
    if (lista.some((v) => !v.rec || !v.tot)) return null;             // leitura antiga: sem os bipes do dia por veículo
    const dia = d.dia, horas = [];
    for (let h = 0; h < 24; h++) if (doTurno(h, turno)) horas.push({ h, pacotes: 0, veiculos: 0 });
    const itens = [];
    let repetidos = 0, depois = 0;
    for (const v of lista) {
      const chegada = v.checkin || v.deslacre || null, diaChegada = chegada ? chegada.slice(0, 10) : '';
      const grupo = !chegada ? 'sem' : diaChegada === dia ? 'dia' : diaChegada < dia ? 'antes' : 'depois';
      const q = bipesNoTurno(v.rec.horas, dia, turno);
      if (turno === 'DIA') { repetidos += v.rec.rep; if (grupo === 'dia') depois += v.tot.depois; }
      if (!q && !(grupo === 'dia' && noTurno(chegada, dia, turno))) continue;   // quem chegou no período aparece mesmo sem bipe nele
      for (const x of horas) { const n = v.rec.horas[dia + ' ' + String(x.h).padStart(2, '0')]; if (n) { x.pacotes += n; x.veiculos++; } }
      itens.push({ id: v.id, nome: v.nome, placa: v.placa, sec: !!v.sec, rota: v.rota || '', grupo, chegada, peloDeslacre: !v.checkin && !!v.deslacre, carga: Number(v.carga) || 0, q,
        porTurno: { T1: bipesNoTurno(v.rec.horas, dia, 'T1'), T2: bipesNoTurno(v.rec.horas, dia, 'T2'), T3: bipesNoTurno(v.rec.horas, dia, 'T3') },
        de: v.rec.de, ate: v.rec.ate, total: v.tot.n, ini: v.tot.ini, fim: v.tot.fim, antes: v.tot.antes, depois: v.tot.depois, rep: v.rec.rep });
    }
    itens.sort((a, c) => c.q - a.q || (a.chegada || '') .localeCompare(c.chegada || ''));
    const grupos = GRUPOS_RECEB.map(([k, nome]) => { const g = itens.filter((x) => x.grupo === k && x.q > 0); return { k, nome, veiculos: g.length, pacotes: g.reduce((n, x) => n + x.q, 0) }; });
    return { pacotes: itens.reduce((n, x) => n + x.q, 0), comBipe: itens.filter((x) => x.q > 0).length, semBipe: itens.filter((x) => !x.q).length,
      itens, grupos, horas, repetidos, depois, falhas: (d.falhas || 0) + (d.bip.extras ? d.bip.extras.falhas.length : 0) };
  }
  function resumirCarga(regs) {
    const t = primeirosBipes(regs);
    return { n: t.length, ini: t[0] || null, fim: t[t.length - 1] || null, fim95: fimPct(t), horas: porHora(t) };
  }
  /** pacotes bipados dentro do turno do dia (pela hora do bipe) */
  function bipesNoTurno(horas, dia, turno) {
    let n = 0; for (const k in horas || {}) if (k.slice(0, 10) === dia && doTurno(Number(k.slice(11, 13)), turno)) n += horas[k];
    return n;
  }

  // ---------- tempos por veículo ----------
  function tempos(lista) {
    const v = lista.map((x) => x.min);
    return { n: lista.length, media: media(v), mediana: mediana(v), maior: v.length ? Math.max.apply(null, v) : null, itens: lista.slice().sort((a, b) => b.min - a.min) };
  }

  // ---------- bipagens da base e situação de cada veículo no turno ----------
  /** viagens lidas + as que só apareceram nas bipagens (sem repetir) */
  function comExtras(d, campo) {
    const base = d[campo] || [], extra = d.bip && d.bip.extras ? d.bip.extras[campo] || [] : [];
    const tem = new Set(base.map((v) => v.id));
    return base.concat(extra.filter((v) => !tem.has(v.id)));
  }
  const SITUACOES = [
    ['ficou', 'Começou e terminou no turno'],
    ['segue', 'Começou no turno e terminou depois'],
    ['veio', 'Veio de antes e terminou no turno'],
    ['atravessa', 'Veio de antes e terminou depois'],
    ['sobra', 'Só sobras: já tinha terminado antes do turno'],
    ['avulso', 'Bipes avulsos: sem chegada registrada ou feitos antes do início no CGE']
  ];
  const onde = (s, dia) => (!s ? '' : s.slice(0, 10) === dia ? turnoDaHora(Number(s.slice(11, 13))) : s.slice(0, 10) < dia ? 'dia anterior' : 'dia seguinte');

  /** volume do turno pelas bipagens da base (a mesma tela do JMS), separado por viagem e pela situação de cada veículo.
      Início = 1º bipe do veículo no CGE; fim = bipe que completa 95% dele. */
  function pelaBipagem(d, turno, tipo, veiculos) {
    const b = d.bip; if (!b || !b.completa || !b[tipo]) return null;
    const dia = d.dia, horas = []; for (let h = 0; h < 24; h++) if (doTurno(h, turno)) horas.push(h);
    let pacotes = 0, sacas = 0, bipes = 0, semJms = 0; const fontes = {};
    for (const h of horas) {
      const x = b[tipo].horas[h]; if (!x) return null;
      pacotes += x.novos; sacas += x.sacas || 0; bipes += x.bipes; if (x.bipes !== x.jms) semJms++;
      for (const f in x.fontes) fontes[f] = (fontes[f] || 0) + x.fontes[f];
    }
    const porId = new Map(veiculos.map((v) => [v.id, v])), lista = [], semViagem = { pacotes: 0, sacas: 0, bipes: 0 };
    for (const id in b[tipo].viagens) {
      let qb = 0, q = 0, qs = 0; for (const h of horas) { const x = b[tipo].viagens[id][h]; if (x) { qb += x[0]; q += x[1]; qs += x[2] || 0; } }
      if (!qb) continue;
      if (!id) { semViagem.pacotes = q; semViagem.sacas = qs; semViagem.bipes = qb; continue; }
      const v = porId.get(id) || { id }, w = (tipo === 'descarga' ? v.d : v.c) || {};
      const ini = w.ini || null, fim = w.fim95 || w.fim || null, chegada = tipo === 'descarga' ? v.checkin || v.deslacre || null : null;
      let cat = 'avulso', aberto = false;
      if (ini && fim && (tipo !== 'descarga' || chegada)) {
        aberto = !!(d.lidoEm && minutos(fim, d.lidoEm) < ABERTA_MIN && (tipo === 'descarga' || (!v.saida && !v.lacre)));
        const de = ini.slice(0, 13), ate = aberto ? '9999' : fim.slice(0, 13);
        const ativo = horas.some((h) => { const k = dia + ' ' + String(h).padStart(2, '0'); return k >= de && k <= ate; });
        const aqui = noTurno(ini, dia, turno), acaba = !aberto && noTurno(fim, dia, turno);
        // fora do intervalo do veículo: se todos os bipes do turno são de antes do início, não é sobra
        const soAntes = !ativo && horas.filter((h) => b[tipo].viagens[id][h]).every((h) => dia + ' ' + String(h).padStart(2, '0') < de);
        cat = !ativo ? (soAntes ? 'avulso' : 'sobra') : aqui ? (acaba ? 'ficou' : 'segue') : acaba ? 'veio' : 'atravessa';
      }
      lista.push({ id, cat, pacotes: q, sacas: qs, bipes: qb, antecipados: w.antecipados || 0, nome: v.nome || '', rota: v.rota || '', placa: v.placa || '', sec: !!v.sec, destino: v.destino || '', chegada, saida: v.saida || null, ini, fim, aberto, iniOnde: onde(ini, dia), fimOnde: aberto ? 'em andamento' : onde(fim, dia), total: w.n || 0, carga: v.carga || 0 });
    }
    const ordem = SITUACOES.map((s) => s[0]);
    lista.sort((a, c) => ordem.indexOf(a.cat) - ordem.indexOf(c.cat) || c.pacotes - a.pacotes);
    const grupos = {}; for (const k of ordem) { const g = lista.filter((x) => x.cat === k); grupos[k] = { n: g.length, pacotes: g.reduce((n, x) => n + x.pacotes, 0), sacas: g.reduce((n, x) => n + x.sacas, 0), itens: g }; }
    // conferência veículo a veículo: pacotes do dia na tela x lista de bipes da própria viagem (só quem começou e acabou no dia)
    let comparados = 0, iguais = 0; const difer = [];
    for (const x of lista) {
      if (x.cat === 'sobra' || x.cat === 'avulso' || x.total < 100) continue;
      const v = porId.get(x.id), w = tipo === 'descarga' ? v.d : v.c, doDia = Object.entries(w.horas || {}).filter(([k]) => k.slice(0, 10) === dia).reduce((n, [, q]) => n + q, 0);
      const tela = Object.values(b[tipo].viagens[x.id]).reduce((n, p) => n + p[1], 0);
      if (!doDia) continue;
      // a tela conta também os bipes anteriores ao check-in/deslacre, que a lista da viagem separa como antecipados
      const folga = Math.max(3, doDia * 0.02), antes = tipo === 'descarga' ? w.antecipados || 0 : 0;
      comparados++; if (tela >= doDia - folga && tela <= doDia + antes + folga) iguais++; else difer.push({ id: x.id, tela, lista: doDia });
    }
    return { porHora: horas.map((h) => ({ h, pacotes: b[tipo].horas[h].novos, sacas: b[tipo].horas[h].sacas || 0, bipes: b[tipo].horas[h].bipes })), pacotes, sacas, bipes, difer, fontes, horas: horas.length, horasDiferentes: semJms, lista, grupos, semViagem, comparados, iguais, falhas: b.extras ? b.extras.falhas.length : 0 };
  }

  function recebimento(d, turno) {
    const dia = d.dia, R = comExtras(d, 'receb');
    // pacotes descarregados NO TURNO (hora do bipe)
    const comBipe = R.map((v) => ({ v, q: bipesNoTurno(v.d && v.d.horas, dia, turno) })).filter((x) => x.q > 0);
    const pacotes = comBipe.reduce((s, x) => s + x.q, 0);
    // veículos que CHEGARAM no turno: check-in; sem check-in, vale o deslacre
    const chegaram = R.filter((v) => noTurno(v.checkin || v.deslacre, dia, turno));
    const comPlano = chegaram.filter((v) => v.plano);
    const noPrazo = comPlano.filter((v) => minutos(v.plano, v.checkin || v.deslacre) <= TOL);
    const volume = chegaram.reduce((s, v) => s + (Number(v.carga) || 0), 0);
    // check-in -> deslacre, por veículo
    const lista = [], semCheckin = [], semDeslacre = [], invertidos = [];
    for (const v of chegaram) {
      if (!v.checkin) { semCheckin.push(v.id); continue; }
      if (!v.deslacre) { semDeslacre.push(v.id); continue; }
      const m = minutos(v.checkin, v.deslacre);
      if (m < 0) { invertidos.push(v.id); continue; }
      lista.push({ id: v.id, nome: v.nome, placa: v.placa, sec: v.sec, de: v.checkin, ate: v.deslacre, min: m, carga: v.carga });
    }
    // descarregamento: veículos que COMEÇARAM a descarregar no turno
    const desc = [], abertas = [], umBipe = [], viraram = [];
    let semChegada = 0;
    for (const v of R) {
      const x = v.d; if (!x || !x.ini || !noTurno(x.ini, dia, turno)) continue;
      if (!v.checkin && !v.deslacre) { semChegada++; continue; }   // bipes soltos de viagem que não chegou ao CGE
      // em andamento = o ponto dos 95% ainda é recente; sobra bipada horas depois não reabre uma descarga já feita
      if (d.lidoEm && minutos(x.fim95 || x.fim, d.lidoEm) < ABERTA_MIN) { abertas.push(v.id); continue; }
      const fim = x.fim95 || x.fim, m = minutos(x.ini, fim);
      if (fim.slice(0, 10) > dia) { viraram.push(v.id); continue; }   // o dia analisado acaba às 23:59:59
      if (m <= 0 || x.n < 2) { umBipe.push(v.id); continue; }
      desc.push({ id: v.id, nome: v.nome, placa: v.placa, sec: v.sec, de: x.ini, ate: fim, min: m, bipes: x.n, carga: v.carga, ultimo: x.fim });
    }
    const fluxo = pelaBipagem(d, turno, 'descarga', R);   // situação de cada veículo (usada no tempo de descarregamento)
    const veiculos = recebimentoPorVeiculo(d, turno, R);
    return {
      fonte: veiculos ? 'veiculos' : 'viagens', veiculos, fluxo, bipes: fluxo ? fluxo.bipes : null, semChegada,
      pacotes: veiculos ? veiculos.pacotes : pacotes, veiculosBipados: veiculos ? veiculos.comBipe : comBipe.length,
      porVeiculo: comBipe.map((x) => ({ id: x.v.id, nome: x.v.nome, placa: x.v.placa, sec: x.v.sec, pacotes: x.q, carga: x.v.carga })).sort((a, b) => b.pacotes - a.pacotes),
      chegadas: { veiculos: chegaram.length, volume, comPlano: comPlano.length, noPrazo: noPrazo.length, pct: pct(noPrazo.length, comPlano.length),
        itens: chegaram.map((v) => ({ id: v.id, nome: v.nome, placa: v.placa, sec: v.sec, plano: v.plano, chegada: v.checkin || v.deslacre, peloDeslacre: !v.checkin, rota: v.rota || '', inicio: v.d && v.d.ini ? v.d.ini : null, comecou: v.d && v.d.ini ? onde(v.d.ini, dia) : '', atraso: v.plano ? minutos(v.plano, v.checkin || v.deslacre) : null, carga: v.carga })).sort((a, b) => (a.chegada < b.chegada ? -1 : 1)) },
      deslacre: Object.assign(tempos(lista), { semCheckin: semCheckin.length, semDeslacre: semDeslacre.length, invertidos: invertidos.length }),
      descarga: Object.assign(tempos(desc), { emAndamento: abertas.length, viraram: viraram.length, semDuracao: umBipe.length,
        pph: pct(desc.reduce((s, x) => s + x.bipes * FIM_PCT / 100, 0), desc.reduce((s, x) => s + x.min, 0) / 60) })
    };
  }

  function expedicao(d, turno) {
    const dia = d.dia, E = comExtras(d, 'exped');
    const comBipe = E.map((v) => ({ v, q: bipesNoTurno(v.c && v.c.horas, dia, turno) })).filter((x) => x.q > 0);
    const sairam = E.filter((v) => noTurno(v.saida, dia, turno));
    // ADERÊNCIA: janela = saída planejada da viagem; no horário = saiu até TOL min depois dela (mesma regra do módulo Saída)
    const plan = E.filter((v) => noTurno(v.planoSaida, dia, turno));
    const linhas = plan.map((v) => {
      const atraso = v.saida ? minutos(v.planoSaida, v.saida) : null;
      const sit = v.saida ? (atraso > TOL ? 'atrasada' : atraso < -TOL ? 'adiantada' : 'no horário') : v.saiuSemHora ? 'saiu sem horário no JMS' : 'não saiu';
      // segundo momento: o LACRE do veículo (fechamento da carga) contra a mesma saída planejada
      const atrasoLacre = v.lacre ? minutos(v.planoSaida, v.lacre) : null;
      const sitLacre = v.lacre ? (atrasoLacre > TOL ? 'atrasada' : atrasoLacre < -TOL ? 'adiantada' : 'no horário') : 'sem lacre';
      return { id: v.id, nome: v.nome, destino: v.destino, placa: v.placa, sec: v.sec, plano: v.planoSaida, saida: v.saida, atraso, sit, lacre: v.lacre || null, atrasoLacre, sitLacre, pacotes: v.c ? v.c.n : 0 };
    }).sort((a, b) => (a.plano < b.plano ? -1 : 1));
    const conta = (s) => linhas.filter((x) => x.sit === s).length;
    const contaL = (s) => linhas.filter((x) => x.sitLacre === s).length;
    const medidasL = linhas.filter((x) => x.sitLacre !== 'sem lacre'), dentroL = contaL('no horário') + contaL('adiantada');
    const medidas = linhas.filter((x) => x.sit !== 'saiu sem horário no JMS');
    const dentro = conta('no horário') + conta('adiantada');
    // carregamento: veículos que COMEÇARAM a carregar no turno (1º ao último bipe de carga na base)
    const lista = [], abertas = [], umBipe = [], viraram = [];
    for (const v of E) {
      const x = v.c; if (!x || !x.ini || !noTurno(x.ini, dia, turno)) continue;
      if (!v.saida && !v.lacre && !v.saiuSemHora && d.lidoEm && minutos(x.fim95 || x.fim, d.lidoEm) < ABERTA_MIN) { abertas.push(v.id); continue; }
      const fim = x.fim95 || x.fim, m = minutos(x.ini, fim);
      if (fim.slice(0, 10) > dia) { viraram.push(v.id); continue; }
      if (m <= 0 || x.n < 2) { umBipe.push(v.id); continue; }
      lista.push({ id: v.id, nome: v.nome, destino: v.destino, placa: v.placa, sec: v.sec, de: x.ini, ate: fim, min: m, bipes: x.n, ultimo: x.fim });
    }
    const fluxo = pelaBipagem(d, turno, 'carga', E);
    return {
      fonte: fluxo ? 'bipagem' : 'viagens', fluxo, bipes: fluxo ? fluxo.bipes : null,
      pacotes: fluxo ? fluxo.pacotes : comBipe.reduce((s, x) => s + x.q, 0), veiculosBipados: fluxo ? fluxo.lista.length : comBipe.length,
      porVeiculo: comBipe.map((x) => ({ id: x.v.id, nome: x.v.nome, destino: x.v.destino, placa: x.v.placa, sec: x.v.sec, pacotes: x.q, total: x.v.c.n })).sort((a, b) => b.pacotes - a.pacotes),
      saidas: { veiculos: sairam.length, volume: sairam.reduce((s, v) => s + (v.c ? v.c.n : 0), 0), semBipe: sairam.filter((v) => !v.c || !v.c.n).length },
      aderencia: { previstas: plan.length, medidas: medidas.length, dentro, noHorario: conta('no horário'), adiantadas: conta('adiantada'), atrasadas: conta('atrasada'), naoSairam: conta('não saiu'), semHora: conta('saiu sem horário no JMS'), pct: pct(dentro, medidas.length), itens: linhas,
        lacre: { medidas: medidasL.length, dentro: dentroL, noHorario: contaL('no horário'), adiantadas: contaL('adiantada'), atrasadas: contaL('atrasada'), semLacre: contaL('sem lacre'), pct: pct(dentroL, medidasL.length) } },
      carga: Object.assign(tempos(lista), { emAndamento: abertas.length, viraram: viraram.length, semDuracao: umBipe.length, pph: pct(lista.reduce((s, x) => s + x.bipes * FIM_PCT / 100, 0), lista.reduce((s, x) => s + x.min, 0) / 60) })
    };
  }

  /** nomes das colunas da tela "Estatísticas anormais" do JMS */
  const MOTIVOS = { allAbnormalVotes: 'Compartimento de exceções gerais', interceptVotes: 'Pedido barrado', cancelVotes: 'Pacote cancelado', overLoopVotes: 'Ciclo máximo excedido (deu voltas e não desceu)',
    threeConfigVotes: 'Código de três segmentos não configurado', threeConfigTimeVotes: 'Tempo excedido ao pedir o código de três segmentos', multipleBarcodesVotes: 'Múltiplos códigos de barras',
    unrecognizedBarcodesVotes: 'Código de barras não reconhecido', noneEtcVotes: 'Sem CTe', abnormalOrderVotes: 'Encomenda anormal', drugVotes: 'Medicamentos' };
  const CURTOS = { overLoopVotes: 'voltas sem descer', threeConfigVotes: 'código não configurado', interceptVotes: 'barrado', threeConfigTimeVotes: 'demora no código' };

  const partesDe = (turno) => (turno === 'DIA' ? TURNOS : [turno]);
  /** causas e detalhes do JMS no turno (no DIA, junta os três turnos) */
  function causasJms(d, turno) {
    const c = d.causas && d.causas.turnos; if (!c) return null;
    const motivos = {}, saidas = new Map(), codigos = new Map();
    for (const t of partesDe(turno)) {
      const x = c[t]; if (!x) return null;
      for (const k in x.motivos) motivos[k] = (motivos[k] || 0) + x.motivos[k];
      // [saída, rota, base, rejeitos, voltaram a descer, pior hora, rejeitos na pior hora]
      for (const s of x.saidas) {
        const g = saidas.get(s[0]); if (!g) { saidas.set(s[0], { l: s.slice(), maiorParte: s[3] }); continue; }
        if (s[3] > g.maiorParte) { g.maiorParte = s[3]; g.l[1] = s[1]; }
        g.l[2] = g.l[2] || s[2]; g.l[3] += s[3]; g.l[4] += s[4];
        if (s[6] > g.l[6]) { g.l[5] = s[5]; g.l[6] = s[6]; }
      }
      for (const k of x.codigos) { const g = codigos.get(k[0]); if (!g) codigos.set(k[0], k.slice()); else { g[2] += k[2]; g[3] = g[3] || k[3]; g[4] = g[4] || k[4]; } }
    }
    return { motivos, saidas: Array.from(saidas.values()).map((g) => g.l).sort((x, y) => y[3] - x[3]), codigos: Array.from(codigos.values()).sort((x, y) => y[2] - x[2] || x[0].localeCompare(y[0])), divergencias: d.causas.divergencias.length };
  }
  const listaDeCausas = (pares, total) => pares.filter((m) => m[1] > 0).map(([motivo, n, curto]) => ({ motivo, curto: curto || motivo, n, pct: pct(n, total) })).sort((a, b) => b.n - a.n);

  /** relatório oficial da esteira no JMS, hora a hora: horas[h] = [total, normal, anormal] */
  function sorterJms(d, turno) {
    const s = d.sorter; if (!s || !s.horas) return null;
    let total = 0, normal = 0, anormal = 0, ativas = 0; const horas = [];
    for (let h = 0; h < 24; h++) {
      if (!doTurno(h, turno)) continue;
      const x = s.horas[h]; if (!x) return null;   // hora sem leitura: melhor não mostrar do que mostrar a menos
      total += x[0]; normal += x[1]; anormal += x[2]; if (x[0] > 0) ativas++; horas.push({ h, total: x[0], anormal: x[2] });
    }
    return { passagens: total, normais: normal, rejeitos: anormal, horasComVolume: ativas, horas };
  }

  /** motivos como o SERVIDOR DO SORTER os separa; entre parênteses o nome que o JMS dá ao mesmo grupo */
  const MOTIVOS_SORTER = [
    ['block', 'Chute block: deu voltas e não desceu (JMS: ciclo máximo excedido)', 'voltas sem descer'],
    ['noplan', 'Sem plano (JMS: código de três segmentos não configurado)', 'código não configurado'],
    ['intercept', 'Intercept (JMS: pedido barrado)', 'barrado'],
    ['noinfo', 'Sem informação de triagem', 'sem informação'],
    ['noread', 'Código não lido', 'não lido'],
    ['multi', 'Leitura de múltiplos códigos', 'leitura múltipla'],
    ['outro', 'Outros motivos', 'outros']
  ];
  /** períodos consultados direto no sorter. Cada turno é uma consulta própria: o sorter fecha cada período em separado,
      por isso somar horas dá um pouco a mais. O T3 são as consultas 00–06 e 22–24. */
  function sorterServidor(d, turno) {
    const s = d.srv; if (!s || !s.periodos) return null;
    const ps = (turno === 'DIA' ? ['dia'] : turno === 'T3' ? ['T3a', 'T3b'] : [turno]).map((k) => s.periodos[k]);
    if (ps.some((p) => !p)) return null;
    const r = {}; for (const p of ps) for (const k in p) r[k] = (r[k] || 0) + p[k];
    const horas = []; let ativas = 0;
    for (let h = 0; h < 24; h++) { if (!doTurno(h, turno)) continue; const x = s.horas[h] || [0, 0]; if (x[0] > 0) ativas++; horas.push({ h, total: x[0], anormal: x[1] }); }
    return { passagens: r.total, normais: r.validos, rejeitos: r.rejeitos, horasComVolume: ativas, horas, motivos: r };
  }

  /** manual do turno: pacotes pesados nas balanças 23, 24 e 25. Hora sem leitura = sem número (nunca a menos). */
  function manualDe(d, turno) {
    const b = d.bip; if (!b || !b.descarga) return null;
    let n = 0; const horas = {}, balancas = {};
    for (let h = 0; h < 24; h++) {
      if (!doTurno(h, turno)) continue;
      const x = b.descarga.horas[h]; if (!x || x.manual === undefined) return null;
      n += x.manual; horas[h] = x.manual;
      for (const k in x.balancas) balancas[k] = (balancas[k] || 0) + x.balancas[k];
    }
    return { n, horas, balancas };
  }

  /** batidos fora do sorter do turno, pela hora do 1º bipe de carga. Leitura com viagem faltando = sem número. */
  function batidosDe(d, turno) {
    const b = d.bat; if (!b || b.falhas || !b.horas) return null;
    let n = 0; for (let h = 0; h < 24; h++) if (doTurno(h, turno)) n += b.horas[h];
    return { n, horas: b.horas, destinos: b.destinos || [] };
  }

  /** processado real do turno: sai SÓ da consolidação sem repetição, feita com as mesmas leituras que estão na tela */
  function consolidadoDe(d, turno) {
    const c = d.cons, b = d.bip, t = d.bat;
    if (!c || !b || !t || t.falhas || c.de.bip !== b.lidoEm || c.de.bat !== t.lidoEm) return null;
    const r = { sorter: 0, manual: 0, batidos: 0 };
    for (let h = 0; h < 24; h++) if (doTurno(h, turno)) for (const k in r) r[k] += c.horas[k][h];
    r.total = r.sorter + r.manual + r.batidos;
    return Object.assign(r, { horas: c.horas, repetidos: c.repetidos, semCodigo: c.semCodigo, passagensLidas: c.passagens });
  }

  /** a leitura do servidor do sorter é obrigatória: sem ela não há número. O relatório do JMS só aparece ao lado, para conferência. */
  function sorter(d, turno) {
    const jms = sorterJms(d, turno), srv = sorterServidor(d, turno);
    if (!srv) return null;
    const cj = causasJms(d, turno);
    const soSorter = listaDeCausas(MOTIVOS_SORTER.map(([k, nome, curto]) => [nome, srv.motivos[k] || 0, curto]), srv.rejeitos);
    // rejeito total = rejeitos do sorter + rejeito manual (balanças); o manual é mais uma categoria da lista
    const man = manualDe(d, turno), rejTotal = man ? srv.rejeitos + man.n : null;
    const lista = listaDeCausas(MOTIVOS_SORTER.map(([k, nome, curto]) => [nome, srv.motivos[k] || 0, curto]).concat(man ? [['Rejeito manual (balanças 23, 24 e 25)', man.n, 'manual']] : []), man ? rejTotal : srv.rejeitos);
    const e = d.esteira, un = e && e.completa && e.turnos ? partesDe(turno).map((t) => e.turnos[t]) : null;
    const inducoes = un ? {} : null; if (un) for (const u of un) for (const k in u.inducoes) inducoes[k] = (inducoes[k] || 0) + u.inducoes[k];
    // processado real = pacotes DIFERENTES (cada um uma vez no dia). O rejeito segue contando cada ocorrência.
    const bat = batidosDe(d, turno), proc = consolidadoDe(d, turno);
    const horas = srv.horas.map((h) => Object.assign({}, h, { manual: man ? man.horas[h.h] : null, batidos: bat ? bat.horas[h.h] : null, proc: proc ? { sorter: proc.horas.sorter[h.h], manual: proc.horas.manual[h.h], batidos: proc.horas.batidos[h.h] } : null }));
    const processados = proc ? proc.total : null, comVolume = proc ? horas.filter((h) => h.proc.sorter + h.proc.manual + h.proc.batidos > 0).length : srv.horasComVolume;
    return {
      fonte: 'sorter', passagens: srv.passagens, normais: srv.normais, rejeitos: srv.rejeitos, pctRejeito: pct(srv.rejeitos, srv.passagens),
      rejTotal, pctTotal: man ? pct(rejTotal, srv.passagens + man.n) : null,
      manual: man ? man.n : null, balancas: man ? man.balancas : null, batidos: bat ? bat.n : null, batidosDestinos: bat && turno === 'DIA' ? bat.destinos : null, processados, proc,
      horasComVolume: comVolume, pph: proc ? pct(processados, comVolume) : null, horas,
      jms: jms ? { passagens: jms.passagens, rejeitos: jms.rejeitos } : null,
      causasSorter: soSorter,
      causas: { lista, saidas: cj ? cj.saidas : [], codigos: cj ? cj.codigos : [], divergencias: cj ? cj.divergencias : 0 },
      // pacotes diferentes não se somam entre turnos (o mesmo pacote pode passar em dois)
      unicos: un && turno !== 'DIA' ? un[0].unicos : null, inducoes,
      entrada: un ? un.reduce((n, u) => n + u.entrada, 0) : null, saida: un ? un.reduce((n, u) => n + u.saida, 0) : null
    };
  }

  /** o que foi feito fora do sorter no turno (vale mesmo sem a leitura do servidor do sorter) */
  function producaoManual(d, turno) {
    const rej = manualDe(d, turno), bat = batidosDe(d, turno), b = d.bat;
    return { rej, bat, dia: turno === 'DIA' && bat && b ? { carregados: b.carregados, soltos: b.soltos, noSorter: b.noSorter, noManual: b.noManual, viagens: b.viagens } : null };
  }

  /** sacas do relatório de ensacamento: [hm, destino, itens, chip 0/1, número da saca] */
  function sacas(d, turno, autorizadas) {
    if (!d.sacas) return null;
    const minhas = d.sacas.linhas.filter((l) => doTurno(Number(l[0].slice(0, 2)), turno));
    const aut = autorizadas ? minhas.filter((l) => autorizadas.has(l[1])) : [];
    const comChip = aut.filter((l) => l[3]).length;
    const e = d.esteira, pronta = !!(e && e.completa), daEsteira = pronta ? new Set(e.sacas) : null;
    const manuais = pronta ? minhas.filter((l) => !daEsteira.has(l[4])) : null;
    const destinos = new Map();
    if (manuais) for (const l of manuais) { let g = destinos.get(l[1]); if (!g) destinos.set(l[1], (g = { destino: l[1], sacas: 0, itens: 0, rafia: 0 })); g.sacas++; g.itens += l[2]; if (!l[3]) g.rafia++; }
    return {
      total: minhas.length, itens: minhas.reduce((s, l) => s + l[2], 0),
      manuais: manuais ? manuais.length : null, daEsteira: manuais ? minhas.length - manuais.length : null,
      pctManual: manuais ? pct(manuais.length, minhas.length) : null,
      itensManuais: manuais ? manuais.reduce((s, l) => s + l[2], 0) : null,
      porDestino: Array.from(destinos.values()).sort((a, b) => b.sacas - a.sacas || a.destino.localeCompare(b.destino)),
      listaManual: manuais ? manuais.map((l) => ({ hm: l[0], destino: l[1], itens: l[2], chip: !!l[3], saca: l[4] })).sort((a, b) => (a.hm < b.hm ? -1 : 1)) : [],
      chip: { autorizadas: aut.length, comChip, pct: pct(comChip, aut.length), rafia: aut.length - comChip,
        listaRafia: aut.filter((l) => !l[3]).map((l) => ({ hm: l[0], destino: l[1], itens: l[2], saca: l[4] })).sort((a, b) => (a.hm < b.hm ? -1 : 1)) }
    };
  }

  /** autorizadas = Set com os destinos da lista da Utilização de Sacas (grafia exata) */
  function resumir(d, autorizadas) {
    const temVeic = !!d.receb, temExp = !!d.exped;
    const um = (t) => ({
      turno: t, janela: JANELA[t],
      receb: temVeic ? recebimento(d, t) : null,
      exped: temExp ? expedicao(d, t) : null,
      sorter: sorter(d, t),
      prod: producaoManual(d, t),
      sacas: sacas(d, t, autorizadas)
    });
    const r = Object.assign(porTurno(um), { DIA: um('DIA') });
    r.DIA.prod.turnos = TURNOS.map((t) => r[t].prod);
    if (r.DIA.sorter) r.DIA.sorter.turnos = TURNOS.map((t) => r[t].sorter);   // para abrir o total turno a turno
    return r;
  }

  /** os indicadores dos cartões: [id, título, tipo, melhor, leitura(turno)] */
  const INDICADORES = [
    { id: 'receb', nome: 'Recebimento', unid: 'pacotes descarregados', tipo: 'qtd', ler: (x) => (x.receb && x.receb.fonte === 'veiculos' ? x.receb.pacotes : null) },
    { id: 'chegadas', nome: 'Veículos que chegaram', unid: 'veículos', tipo: 'qtd', ler: (x) => (x.receb ? x.receb.chegadas.veiculos : null) },
    { id: 'deslacre', nome: 'Check-in até o deslacre', unid: 'média por veículo', tipo: 'min', menor: true, ler: (x) => (x.receb ? x.receb.deslacre.media : null) },
    { id: 'tdesc', nome: 'Tempo de descarregamento', unid: 'média por veículo', tipo: 'min', menor: true, ler: (x) => (x.receb ? x.receb.descarga.media : null) },
    { id: 'sorter', nome: 'Processado real', unid: 'pacotes diferentes processados', tipo: 'qtd', ler: (x) => (x.sorter ? x.sorter.processados : null) },
    { id: 'rejeito', nome: 'Rejeito total', unid: 'sorter + manual', tipo: 'pct', menor: true, ler: (x) => (x.sorter ? x.sorter.pctTotal : null) },
    { id: 'manual', nome: 'Criação manual de sacas', unid: 'sacas manuais', tipo: 'qtd', ler: (x) => (x.sacas ? x.sacas.manuais : null) },
    { id: 'chip', nome: 'Utilização de sacas com chip', unid: 'nas bases autorizadas', tipo: 'pct', meta: 0.95, ler: (x) => (x.sacas ? x.sacas.chip.pct : null) },
    { id: 'exped', nome: 'Expedição', unid: 'pacotes carregados', tipo: 'qtd', ler: (x) => (x.exped && x.exped.fonte === 'bipagem' ? x.exped.pacotes : null) },
    { id: 'aderencia', nome: 'Aderência às janelas de expedição', unid: 'saíram na janela', tipo: 'pct', ler: (x) => (x.exped ? x.exped.aderencia.pct : null) },
    { id: 'aderlacre', nome: 'Aderência às janelas pelo lacre', unid: 'lacradas na janela', tipo: 'pct', ler: (x) => (x.exped && x.exped.aderencia.lacre ? x.exped.aderencia.lacre.pct : null) },
    { id: 'tcarga', nome: 'Tempo de carregamento', unid: 'média por veículo', tipo: 'min', menor: true, ler: (x) => (x.exped ? x.exped.carga.media : null) }
  ];

  const API = { bipesDoDia, totalDaDescarga, distribuirDia, SITUACOES, comExtras, pelaBipagem, FIM_PCT, TURNOS, COLUNAS, NOME, JANELA, TOL, INDICADORES, turnoDaHora, turnoDe, ms, minutos, somaDia, primeirosBipes, porHora, resumirDescarga, resumirCarga, bipesNoTurno, recebimento, expedicao, sorter, sacas, resumir, media, mediana };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.WESLEY = API;
})(typeof self !== 'undefined' ? self : this);
