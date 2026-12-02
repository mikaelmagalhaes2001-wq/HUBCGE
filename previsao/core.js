// Regras de negócio + montagem da planilha (sem acesso à rede).
(function (root) {
  const HEADERS = ['ID VIAGEM', 'VEICULOS', 'ORIGEM', 'TIPO', 'QTD PREVISTA', 'CHEGADA JMS', 'CHEGADA REAL OU PREVISTA', 'TURNO', 'SITUAÇÃO', 'DESCARREGADO'];
  const PATIO = 'NO PATIO (AGUARDANDO)'; // só check-in no CGE: sem deslacre e não concluída no JMS
  const TURNOS = ['DESCARREGADO', 'DESCARREGANDO', PATIO, 'T1', 'T2', 'T3'];
  const FONT = 'Segoe UI';

  // 'YYYY-MM-DD HH:mm:ss' -> Date cujo horário UTC é o horário de parede (sem deslocar fuso)
  function wallDate(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(s || '');
    if (!m) return null;
    return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]));
  }

  // T1 06:00-14:00 | T2 14:01-22:20 | T3 22:21-05:59  (regra do usuário, valendo por minuto)
  const JANELAS = {
    T1: { ini: 360, fim: 841, txt: '06:00–14:00' },
    T2: { ini: 841, fim: 1341, txt: '14:01–22:20' },
    T3: { ini: 1341, fim: 1800, txt: '22:21–05:59' }, // 1800 = 06:00 do dia seguinte
  };
  function turnoDe(date) {
    const m = date.getUTCHours() * 60 + date.getUTCMinutes();
    if (m >= 360 && m < 841) return 'T1';
    if (m >= 841 && m < 1341) return 'T2';
    return 'T3';
  }

  // CONTA ÚNICA DE VOLUME (painel, planilha do dia e deslocamentos): só a carga informada pelo JMS, sem estimativa.
  const volumeDe = (it) => (Number(it.qtd) > 0 ? Number(it.qtd) : 0);
  // v2.47 (regra do usuário): veículo planejado e ainda sem carga no sistema não entra em número nenhum (nem na contagem de viagens);
  // passa a valer sozinho na atualização em que o JMS trouxer a carga. Rota secundária nunca tem pacotes no JMS: vale quando já tem movimento.
  // v2.63: quem já fez check-in (ou foi deslacrado) está fisicamente na base e CONTA como veículo do dia, mesmo sem carga no sistema (volume 0)
  const temNumeros = (it) => (it.sec ? !!(it.adep || it.aarr || it.unlock || it.lock) : Number(it.qtd) > 0 || !!(it.aarr || it.unlock));
  // pedidos sem bipe de descarga nas viagens encerradas com diferença: não contam como descarregados em lugar nenhum
  const semBipeDe = (dx, volume) => (dx && dx.estado === 'DESCARREGADO' && dx.comDiferenca ? Math.min(volume, Math.round(dx.falta || 0)) : 0);
  const ROTULO_SEM_BIPE = 'SEM BIPE (viagens encerradas)';
  // DESCARREGADO BIPE A BIPE: a mesma conta no cartão do painel, na planilha e no hora a hora
  const feitoBipe = (situacao, volume, semBipe, dx) => (situacao === 'DESCARREGADO' ? Math.max(0, volume - semBipe) : situacao === 'DESCARREGANDO' ? Math.min(volume, (dx && dx.feito) || 0) : 0);
  // Vale o veículo real (Cavalo/Carreta = CARRETA, Truck = TRUCK); sem veículo, vale o grupo planejado.
  function tipoVeiculo(vclass, group) {
    const c = String(vclass || '').trim().toUpperCase();
    if (c === 'CAVALO' || c === 'CARRETA') return 'CARRETA';
    if (c) return c;
    return String(group || '').trim().toUpperCase();
  }

  // ---------- CRITÉRIO DE DESCARGA ----------
  // O JMS põe a viagem em "finalizada" (estado 4) no instante do check-in; isso NÃO quer dizer que a descarga terminou.
  // Etapas reais:  CHECK-IN (chegada real) → DESLACRE (veículo aberto) → DESCARREGANDO (bipes de descarga na base) → DESCARREGADO.
  //  · início da descarga = 1º bipe de descarga da base, mas nunca antes do deslacre (bipe anterior = bipe antecipado, não vale);
  //  · pendente = pedidos carregados na perna final e ainda sem bipe de descarga (o próprio JMS calcula: "só carregado");
  //  · DESCARREGADO = deslacre feito e (pendente ≤ DESC_TOL_PCT do carregado  OU  nenhum bipe novo há DESC_PARADA_MIN min);
  //    se terminou parando com pendência, fica DESCARREGADO "com diferença" e a pendência continua contada como pendente;
  //  · fim da descarga = último bipe de descarga (só quando DESCARREGADO).
  const DESC_MODO_JMS = true;     // true (v2.56, regra do usuário): Concluída no JMS = DESCARREGADO; não concluída com DESLACRE = DESCARREGANDO; só check-in = NO PATIO; 'em trânsito' no JMS = EM TRANSITO. false = regra anterior por bipe
  // em trânsito é o que o JMS diz (estado 3); sem estado na resposta, vale a saída registrada
  const emTransito = (it) => (it.state != null && it.state !== '' ? Number(it.state) === 3 : !!it.adep);
  const DESC_JMS_PCT = 90;       // viagem 'Concluída' no JMS só vira DESCARREGADO com pelo menos isso do carregado bipado (ou parada há DESC_PARADA_MIN)
  const DESC_USAR_ESTADO_JMS = true; // true: usa o estado 'Concluída' do JMS junto com a prova de descarga (regra do usuário). false volta à regra antiga só por bipe.
  const DESC_TOL_PCT = 1;        // % do carregado que pode faltar e ainda assim considerar concluída
  const DESC_RAPIDO_MIN = 30;    // quase tudo bipado (>= DESC_RAPIDO_PCT) e nenhum bipe novo há tantos minutos = descarga encerrada
  const DESC_RAPIDO_PCT = 90;
  const DESC_SEM_BIPAR_MIN = 60;   // regra do usuário: descarga que fica 1 hora sem bipar está concluída
  const DESC_PARADA_MIN = 90;    // minutos sem bipe novo para considerar a descarga encerrada
  const DESC_SEM_DESLACRE_PCT = 50; // sem deslacre: só é 'descarregando' se pelo menos isso do carregado já foi bipado
  const DESC_SOLTO_PCT = 1;      // sem deslacre, menos que isso da carga bipada são bipes avulsos: o veículo segue aguardando no pátio
  const DESC_SEM_BIPE_MIN = 180; // sem nenhum dado de bipe: deslacre há mais que isso = concluída (não confirmada por bipe)
  const _mins = (a, b) => Math.round((a - b) / 60000);

  // devolve null enquanto não houve deslacre nem bipe de descarga depois do check-in
  function descarga(it, now) {
    const aarr = wallDate(it.aarr), unlock = wallDate(it.unlock);
    const d = it.scanD || null, L = it.legC || null;
    const b1 = d ? wallDate(d.ini) : null;
    // último bipe = o mais novo entre a lista de bipes e o 'fim de descarga' que o JMS informa na viagem (a lista pode vir atrasada: medido em FEC-CGE-0235-1, lista 15:39 x JMS 18:27)
    const ueJ = d ? wallDate(it.unloadEnd) : null; const bN0 = d ? wallDate(d.fim) : null; const bN = d && d.lista ? bN0 : bN0 && ueJ ? new Date(Math.max(+bN0, +ueJ)) : bN0 || ueJ; // com a lista bipe a bipe, vale o último bipe DELA (o 'fim' do JMS andava 17 a 45 min à frente)
    const carregado = L && Number(L.n) > 0 ? Number(L.n) : Number(it.qtd) > 0 ? Number(it.qtd) : 0;
    const pend = L && Number(L.n) > 0 ? Math.min(carregado, Number(L.pend) || 0) : null;
    const piso = unlock || aarr; // nenhum bipe antes disso vale como descarga
    const ultimo = bN && piso && bN > piso ? bN : null; // último bipe já depois do deslacre/check-in
    const bipeIni = b1 && piso && b1 > piso ? b1 : null; // 1º bipe só vale como início se for depois do deslacre/check-in
    const primeiro = ultimo ? (bipeIni || piso) : null;
    const antecipado = !!(b1 && piso && b1 < piso);
    // REGRA (definida pelo usuário, conferida com o JMS e com os bipes reais de 22 e 23/11):
    //  · INDICADOR DE DESCARGA FINALIZADA = 'hora de término do descarregamento (operação)' da parada do CGE (optUnloadEndTime): a operação finalizou a descarga do veículo.
    //    Com ele a viagem é DESCARREGADA, sem discussão (se faltou bipe, fica 'com diferença').
    //  · 'Concluída' (shipmentState 4) é só INDÍCIO: o JMS marca no CHECK-IN (BRE-CGE-0000-4 ficou Concluída às 10:40 com 8 de 16.695 bipados). Só check-in NÃO é descarregado.
    //    Concluída + descarga feita (>= DESC_JMS_PCT do carregado bipado, ou parada há DESC_PARADA_MIN min) = DESCARREGADO.
    //  (v2.56, regra do usuário, vale no DESC_MODO_JMS)
    //  · DESCARREGADO = Concluída no JMS.  · DESCARREGANDO = deslacre no CGE e ainda não concluída.
    //  · NO PATIO (AGUARDANDO) = só check-in, sem deslacre.  · EM TRANSITO = em trânsito no JMS (estado 3) sem check-in.
    // Rota secundária não traz dado de bipe nem o indicador: nela o deslacre faz o papel do bipe e 'Concluída' basta.
    if (DESC_MODO_JMS) {
      // ---- v2.63 · A SITUAÇÃO SAI DOS BIPES DE DESCARGA (regra do usuário) ----
      // 'Concluída' (estado 4) NÃO serve: em 26/11 as 10 viagens com check-in estavam Concluídas, até uma com 12 de 18.875 bipados e sem deslacre.
      //  · NO PATIO (AGUARDANDO) = check-in sem digitalização de descarga;
      //  · DESCARREGANDO = tem digitalização de descarga e a descarga ainda não terminou;
      //  · DESCARREGADO = término registrado pela operação, ou >= 99% bipado, ou 1 HORA sem bipar (DESC_SEM_BIPAR_MIN, regra do
      //    usuário de 27/11/2026), com qualquer percentual: se faltou bipe, fica 'com diferença'.
      const concl = Number(it.state) === 4;
      const chegada = aarr || unlock;
      const brutos = d ? Number(d.n) || 0 : 0;
      // sem deslacre, o veículo está fechado: menos de DESC_SOLTO_PCT% da carga são bipes avulsos (medido: DKGX26112600123, 9 de 18.875)
      const avulsos = !unlock && brutos > 0 && carregado > 0 && (brutos / carregado) * 100 < DESC_SOLTO_PCT;
      const feitoN = avulsos ? 0 : carregado ? Math.min(carregado, brutos) : brutos;
      const faltaJ = carregado ? Math.max(0, carregado - feitoN) : null;
      const pctFeitoN = carregado ? (feitoN / carregado) * 100 : null;
      const optFim0 = wallDate(it.optUnloadEnd), optFim = optFim0 && (!piso || optFim0 >= piso) ? optFim0 : null;
      // JÁ SAIU DA BASE: chegou à parada seguinte. Sem descarga aqui (nada ou só bipe avulso) não é pátio nem recebimento; com descarga, ela acabou.
      const saiuEm = chegada && it.chegouDepois ? wallDate(it.chegouDepois) : null;
      const semDescarga = !!saiuEm && (carregado ? (brutos / carregado) * 100 < DESC_SOLTO_PCT : brutos === 0);
      const ultimoBipe = feitoN > 0 ? bN || ultimo : null;
      const parado = ultimoBipe ? _mins(now, ultimoBipe) : null;
      const base0 = { aarr, unlock, b1, bN, antecipado: !!(d && d.antes > 0), carregado, pend: faltaJ, d: !!d, concluida: concl, avulsos: avulsos ? brutos : 0, semLeitura: !!it.descargaNaoLida || !!(d && d.lista === false) };
      let est = null, mot = null;
      if (semDescarga) return { ...base0, estado: null, seguiu: it.chegouDepois, bipados: brutos, etapa: 'SEGUIU SEM DESCARREGAR' };
      if (chegada && optFim) { est = 'DESCARREGADO'; mot = 'término do descarregamento registrado pela operação'; }
      else if (chegada && feitoN > 0 && saiuEm) { est = 'DESCARREGADO'; mot = 'o veículo já chegou à parada seguinte'; }
      else if (chegada && feitoN > 0) {
        if (pctFeitoN != null && 100 - pctFeitoN <= DESC_TOL_PCT) { est = 'DESCARREGADO'; mot = 'descarga completa'; }
        else if (parado != null && parado >= DESC_SEM_BIPAR_MIN) { est = 'DESCARREGADO'; mot = '1 hora sem bipar (último bipe há ' + parado + ' min)'; }
        else { est = 'DESCARREGANDO'; mot = parado != null && parado >= DESC_RAPIDO_MIN ? 'bipagem parada há ' + parado + ' min' : 'bipando descarga'; }
      } else if (concl && !chegada) { est = 'DESCARREGADO'; mot = 'concluída no JMS sem horário de chegada'; }
      // sem regra por tempo de espera: veículo com check-in e sem bipe continua no pátio, por mais que passe (pode estar esperando mesmo)
      if (!est) return { ...base0, estado: null, etapa: chegada ? 'CHECK-IN SEM DIGITALIZAÇÃO DE DESCARGA' : null };
      const bIni = feitoN > 0 ? b1 : null, refIni = bIni || unlock || aarr;
      const fimC = est === 'DESCARREGADO' ? optFim || ultimoBipe || wallDate(it.unloadEnd) || null : null;
      return {
        ...base0, estado: est, motivo: mot,
        inicio: refIni || null, inicioEstimado: !bIni, ultimo: ultimoBipe, fim: fimC,
        feito: feitoN, falta: faltaJ, pctFalta: carregado ? (faltaJ / carregado) * 100 : null, pctFeito: pctFeitoN,
        comDiferenca: est === 'DESCARREGADO' && faltaJ != null && carregado > 0 && (faltaJ / carregado) * 100 > DESC_TOL_PCT,
        bipados: d ? brutos : null, sacasBip: d ? Number(d.sacas) || 0 : null, extra: d ? Number(d.semCarga) || 0 : null,
        ociosoMin: parado,
        durMin: est === 'DESCARREGANDO' ? (refIni ? _mins(now, refIni) : null) : fimC && refIni ? _mins(fimC, refIni) : null,
      };
    }
    const usaJms = DESC_USAR_ESTADO_JMS;
    const concluida = Number(it.state) === 4;
    const feito0 = pend != null ? carregado - pend : d ? Math.min(carregado || Infinity, Number(d.n) || 0) : null;
    const pct0 = carregado && feito0 != null && isFinite(feito0) ? (feito0 / carregado) * 100 : null;
    // sem deslacre, poucos bipes soltos = veículo ainda aguardando (medido: GRU-CGE com 70 de 22.178 bipes e sem deslacre estava no pátio)
    const optFim0 = wallDate(it.optUnloadEnd); // indicador de descarga finalizada
    const optFim = optFim0 && (!piso || optFim0 >= piso) ? optFim0 : null; // v2.30: indicador anterior ao check-in/deslacre é de outra viagem/dado velho: ignora
    const comecou = (aarr || unlock) ? (d ? !!ultimo && (!!unlock || (pct0 != null && pct0 >= DESC_SEM_DESLACRE_PCT)) : !!(it.sec && unlock)) : (usaJms && concluida && !!ultimo && !!unlock);
    if (!comecou && !(usaJms && optFim)) return { estado: null, aarr, unlock, b1, bN, antecipado, carregado, pend, d: !!d, concluida };
    let feito = pend != null ? carregado - pend : d ? Math.min(carregado || Infinity, Number(d.n) || 0) : null;
    if (feito != null && !isFinite(feito)) feito = Number(d.n) || 0;
    const falta = pend != null ? pend : feito != null && carregado ? Math.max(0, carregado - feito) : null;
    const pctFalta = carregado && falta != null ? (falta / carregado) * 100 : null;
    const ocioso = ultimo ? _mins(now, ultimo) : unlock ? _mins(now, unlock) : aarr ? _mins(now, aarr) : null;
    let estado, motivo;
    if (!usaJms) { // regra antiga, só por bipe
      if (!d) { estado = unlock && _mins(now, unlock) >= DESC_SEM_BIPE_MIN ? 'DESCARREGADO' : 'DESCARREGANDO'; motivo = 'sem bipe de descarga no JMS'; }
      else if (ultimo && pctFalta != null && pctFalta <= DESC_TOL_PCT) { estado = 'DESCARREGADO'; motivo = 'completa'; }
      else if (ultimo && ocioso >= DESC_RAPIDO_MIN && pctFalta != null && 100 - pctFalta >= DESC_RAPIDO_PCT) { estado = 'DESCARREGADO'; motivo = 'parou com diferença'; }
      else if (ultimo && ocioso >= DESC_PARADA_MIN) { estado = 'DESCARREGADO'; motivo = 'parou com diferença'; }
      else { estado = 'DESCARREGANDO'; motivo = ultimo ? 'bipando' : 'aguardando 1º bipe'; }
    } else if (optFim) { estado = 'DESCARREGADO'; motivo = 'descarga finalizada (indicador do JMS)'; }
    else if (!concluida) { estado = 'DESCARREGANDO'; motivo = 'check-in + bipe; o JMS ainda não concluiu'; }
    else if (!d) { estado = 'DESCARREGADO'; motivo = 'concluída no JMS (rota sem dado de bipe)'; }
    else if (pctFalta != null && 100 - pctFalta >= DESC_JMS_PCT) { estado = 'DESCARREGADO'; motivo = pctFalta <= DESC_TOL_PCT ? 'completa' : 'concluída no JMS, com diferença'; }
    else if (ultimo && ocioso >= DESC_PARADA_MIN) { estado = 'DESCARREGADO'; motivo = 'concluída no JMS, parou com diferença'; }
    else { estado = 'DESCARREGANDO'; motivo = 'concluída no JMS, mas ainda bipando'; }
    const fimJms = wallDate(it.unloadEnd);
    const fim = estado === 'DESCARREGADO' ? optFim || ultimo || fimJms || null : null; // fim = último bipe (ou o fim de descarga que o próprio JMS informa)
    return {
      estado, motivo, aarr, unlock, b1, bN, antecipado,
      inicio: primeiro || unlock || null, inicioEstimado: !bipeIni, // sem como saber o 1º bipe depois do deslacre (o JMS só dá o 1º geral), o início é o próprio deslacre
      ultimo, fim, carregado, feito, falta, pctFalta, pctFeito: carregado && feito != null ? (feito / carregado) * 100 : null,
      comDiferenca: estado === 'DESCARREGADO' && falta != null && pctFalta > DESC_TOL_PCT, concluida,
      bipados: d ? Number(d.n) || 0 : null, sacasBip: d ? Number(d.sacas) || 0 : null, extra: d ? Number(d.semCarga) || 0 : null,
      ociosoMin: ocioso, d: !!d,
      durMin: estado === 'DESCARREGANDO' ? _mins(now, primeiro || unlock || aarr) : fim && (primeiro || unlock || aarr) ? _mins(fim, primeiro || unlock || aarr) : null,
    };
  }
  const situacaoDesc = (it, now) => { const x = descarga(it, now); return x && x.estado; };
  const isDesc = (it, now) => situacaoDesc(it, now || new Date()) === 'DESCARREGADO';

  // item: {id,name,origin,vclass,group,qtd,arrival,state,unlock}
  // veículo que passou pela base e seguiu viagem sem descarregar: fica fora dos números do recebimento (e é listado à parte)
  const seguiuDireto = (it, now) => { const d = it.chegouDepois ? descarga(it, now) : null; return d && d.seguiu ? { id: it.id, name: it.name, origem: it.origin, chegada: it.aarr || it.unlock, seguinte: d.seguiu, qtd: (it.legC && Number(it.legC.n)) || Number(it.qtd) || 0, bipes: d.bipados || 0 } : null; };
  function buildRows(items, now) {
    now = now || new Date(Date.now() - 3 * 3600e3); // 'now' = horário de parede (UTC = local); sem ele usa o horário de Brasília
    const rows = items.filter((it) => !seguiuDireto(it, now)).map((it) => {
      const when = wallDate(it.arrival);
      const dx = descarga(it, now);
      const sit = (dx && dx.estado) || (it.aarr || it.unlock ? PATIO : null); // 'DESCARREGADO' (JMS concluída) | 'DESCARREGANDO' (deslacrada, não concluída) | PATIO (só check-in) | null (ainda não chegou)
      const tp = tipoVeiculo(it.vclass, it.group);
      const qtd = volumeDe(it) || '*';
      return {
        sitTexto: sit || (emTransito(it) ? 'EM TRANSITO' : 'AINDA NA ORIGEM'), // o que a planilha mostra
        semBipe: sit === 'DESCARREGADO' && typeof qtd === 'number' ? semBipeDe(dx, qtd) : 0,
        id: it.id,
        name: it.name,
        origin: it.origin,
        tipo: tp,
        qtd,
        when,
        turno: sit || turnoDe(when),
        sit, dx,
        sec: !!it.sec,
        state: it.state != null ? Number(it.state) : null, aarr: it.aarr || it.unlock || null,
      };
    });
    rows.sort((a, b) => a.when - b.when || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    return rows;
  }

  // turno da linha: o do painel; sem ele (lista solta), o do horário conhecido
  const turnoLinha = (r) => r.turnoPainel || turnoDe(r.refDia || r.when);
  // o que já foi descarregado: viagens encerradas (sem o que ficou sem bipe) + o já bipado nas que estão descarregando
  const descLinha = (r) => (typeof r.qtd === 'number' ? feitoBipe(r.sit, r.qtd, r.semBipe || 0, r.dx) : 0);
  function totals(rows) {
    const turnos = { T1: { vol: 0, desc: 0 }, T2: { vol: 0, desc: 0 }, T3: { vol: 0, desc: 0 } };
    for (const r of rows) { const g = turnos[turnoLinha(r)]; g.vol += typeof r.qtd === 'number' ? r.qtd : 0; g.desc += descLinha(r); }
    let total = 0, desc = 0;
    for (const g of Object.values(turnos)) { g.pend = g.vol - g.desc; total += g.vol; desc += g.desc; }
    return { turnos, total, DESCARREGADO: desc, pendente: total - desc };
  }

  // linhas da planilha = as MESMAS viagens do painel (inclui as adiantadas de dias seguintes que o painel conta no dia)
  function linhasDoDia(items, A, now) {
    const doPainel = new Map(A.trips.map((x) => [x.id, x]));
    return buildRows(items.filter((i) => doPainel.has(i.id)), now).map((r) => {
      const t = doPainel.get(r.id);
      return Object.assign(r, { noDia: true, turnoPainel: t.turno, refDia: t.refDia, refFonte: t.refFonte, turno: r.sit || t.turno });
    });
  }

  function ddmm(day) {
    const [y, m, d] = day.split('-');
    return `${d}/${m}`;
  }

  function buildWorkbook(ExcelJS, rows, day, painel) {
    if (!rows.length) throw new Error('Nenhuma viagem com chegada planejada nesse dia.');
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Planilha1', { views: [{ showGridLines: false, zoomScale: 130 }] });
    const widths = { A: 8.43, B: 15.1, C: 17.7, D: 12.3, E: 13, F: 13.6, G: 21, H: 26, I: 10, J: 24, K: 17.3, L: 3.6, M: 16, N: 18, O: 18, P: 24 };
    for (const [k, w] of Object.entries(widths)) ws.getColumn(k).width = w;

    const thin = { style: 'thin' };
    const box = { top: thin, left: thin, bottom: thin, right: thin };
    const center = { horizontal: 'center', vertical: 'middle' };

    // título
    ws.mergeCells('M1:P1');
    const title = ws.getCell('M1');
    title.value = `Previsão de recebimento - ${ddmm(day)}`;
    title.font = { name: FONT, size: 12, bold: true, color: { argb: 'FFFFFFFF' } };
    title.alignment = center;
    title.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFC8102E' } };

    // tabela principal
    const last = rows.length + 2;
    ws.addTable({
      name: 'Tabela1',
      ref: 'B2',
      headerRow: true,
      totalsRow: false,
      style: { theme: 'TableStyleLight1', showRowStripes: true },
      columns: HEADERS.map((n) => ({ name: n })),
      rows: rows.map((r) => [r.id, r.name, r.origin, r.tipo, r.qtd, r.when, r.refDia || r.when, turnoLinha(r), r.sitTexto, descLinha(r)]),
    });
    for (let c = 2; c <= 11; c++) {
      const h = ws.getCell(2, c);
      h.font = { name: FONT, size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
      h.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E2A38' } };
      h.alignment = center;
      h.border = box;
    }
    for (let r = 3; r <= last; r++) {
      for (let c = 2; c <= 11; c++) {
        const cell = ws.getCell(r, c);
        cell.font = { name: FONT, size: 10 };
        cell.alignment = center;
        cell.border = box;
        if (c === 6) cell.numFmt = '#,##0';
        if (c === 7 || c === 8) cell.numFmt = 'dd/mm/yyyy hh:mm'; // JMS e chegada real/prevista
        if (c === 11) cell.numFmt = '#,##0';
      }
    }

    // resumo: TURNO · VOLUME REAL · DESCARREGADO · PENDENTE DE RECEBIMENTO (tudo por fórmula sobre a tabela)
    const t = totals(rows);
    ['TURNO', 'VOLUME REAL', 'DESCARREGADO', 'PENDENTE DE RECEBIMENTO'].forEach((h, i) => {
      const c = ws.getCell(2, 13 + i);
      c.value = h; c.font = { name: FONT, size: 11, bold: true }; c.border = box; c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    });
    const faixa = (col) => `$${col}$3:$${col}$${last}`;
    ['T1', 'T2', 'T3'].forEach((tn, i) => {
      const r = 3 + i, g = t.turnos[tn];
      ws.getCell(`M${r}`).value = tn;
      ws.getCell(`N${r}`).value = { formula: `SUMIF(${faixa('I')},M${r},${faixa('F')})`, result: g.vol };
      ws.getCell(`O${r}`).value = { formula: `SUMIF(${faixa('I')},M${r},${faixa('K')})`, result: g.desc };
      ws.getCell(`P${r}`).value = { formula: `N${r}-O${r}`, result: g.pend };
    });
    ws.getCell('M6').value = 'Total Geral';
    ws.getCell('N6').value = { formula: 'SUM(N3:N5)', result: t.total };
    ws.getCell('O6').value = { formula: 'SUM(O3:O5)', result: t.DESCARREGADO };
    ws.getCell('P6').value = { formula: 'SUM(P3:P5)', result: t.pendente };
    for (let r = 3; r <= 6; r++) for (let c = 13; c <= 16; c++) {
      const x = ws.getCell(r, c);
      x.font = { name: FONT, size: 11, bold: c > 13 || r === 6 }; x.alignment = { horizontal: c === 13 ? 'left' : 'center' }; x.border = box; if (c > 13) x.numFmt = '#,##0';
    }

    // PAINEL: o que os cartões da tela mostram (carteira do dia), no mesmo formato do resumo acima, e de onde vem a diferença
    if (painel && painel.DIA) {
      ws.mergeCells('M8:P8');
      const t2 = ws.getCell('M8'); t2.value = 'Painel (o que a tela mostra)';
      t2.font = { name: FONT, size: 12, bold: true, color: { argb: 'FFFFFFFF' } }; t2.alignment = center; t2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E2A38' } };
      ['TURNO', 'VOLUME PREVISTO', 'DESCARREGADO', 'PENDENTE DE RECEBIMENTO'].forEach((h, i) => {
        const c = ws.getCell(9, 13 + i); c.value = h; c.font = { name: FONT, size: 11, bold: true }; c.border = box; c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      });
      const ord = [['T1', 10], ['T2', 11], ['T3', 12], ['DIA', 13]];
      for (const [k, r] of ord) {
        const c = painel[k] || { previsto: 0, recebido: 0, falta: 0 };
        ws.getCell(`M${r}`).value = k === 'DIA' ? 'Total Geral' : k;
        if (k === 'DIA') { ws.getCell(`N${r}`).value = { formula: 'SUM(N10:N12)', result: c.previsto }; ws.getCell(`O${r}`).value = { formula: 'SUM(O10:O12)', result: c.recebido }; }
        else { ws.getCell(`N${r}`).value = c.previsto; ws.getCell(`O${r}`).value = c.recebido; }
        ws.getCell(`P${r}`).value = { formula: `N${r}-O${r}`, result: c.falta };
        for (let cc = 13; cc <= 16; cc++) { const x = ws.getCell(r, cc); x.font = { name: FONT, size: 11, bold: cc > 13 || k === 'DIA' }; x.alignment = { horizontal: cc === 13 ? 'left' : 'center' }; x.border = box; if (cc > 13) x.numFmt = '#,##0'; }
      }
      // diferença para a tabela da esquerda (Total Geral)
      const dd = [
        ['Painel − planilha (previsto)', 'N13-N6', painel.DIA.previsto - t.total],
        ['Painel − planilha (descarregado)', 'O13-O6', painel.DIA.recebido - t.DESCARREGADO],
        ['Painel − planilha (pendente)', 'P13-P6', painel.DIA.falta - t.pendente],
      ];
      dd.forEach(([n, f, v], i) => {
        const r = 15 + i; ws.mergeCells(`M${r}:O${r}`);
        const a = ws.getCell(`M${r}`); a.value = n; a.font = { name: FONT, size: 10, bold: true }; a.border = box;
        const b = ws.getCell(`P${r}`); b.value = { formula: f, result: v }; b.numFmt = '#,##0;-#,##0;0'; b.font = { name: FONT, size: 10, bold: true }; b.alignment = { horizontal: 'center' }; b.border = box;
        if (v !== 0) b.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF3B0' } };
      });
      const L = (painel.DIA.linhas || []), fora = L.filter((x) => !x.noPainel), dentro = L.filter((x) => x.noPainel);
      const sm = (l, f) => l.reduce((a, x) => a + f(x), 0);
      const ex = [
        `Origem da diferença (dia todo): ${fora.length} veículo(s) fora desta lista somam ${sm(fora, (x) => x.total).toLocaleString('pt-BR')} pacotes previstos e ${sm(fora, (x) => x.recebido).toLocaleString('pt-BR')} já descarregados (atrasados, adiantados ou antigos que descarregaram hoje).`,
        `Nos veículos desta lista, o previsto do painel difere da carga em ${sm(dentro, (x) => x.total - x.carga).toLocaleString('pt-BR')} pacotes (bipe acima da carga ou em outro turno) e o descarregado em ${(sm(dentro, (x) => x.recebido) - t.DESCARREGADO).toLocaleString('pt-BR')} (bipe a bipe do dia × situação da viagem).`,
        'Painel: VOLUME PREVISTO = DESCARREGADO (bipe a bipe do dia, em qualquer veículo) + PENDENTE (o que falta dos veículos da carteira). Detalhe por veículo e conciliação completa: abas "Painel" e "Painel · veículos".',
      ];
      ex.forEach((txt, i) => { const r = 19 + i; ws.mergeCells(`M${r}:P${r + 0}`); const c = ws.getCell(`M${r}`); c.value = txt; c.font = { name: FONT, size: 8 }; c.alignment = { wrapText: true, vertical: 'top' }; ws.getRow(r).height = 48; });
    } else if (painel) {
      ws.mergeCells('M8:P8');
      const c = ws.getCell('M8'); c.value = 'Painel: ainda lendo os bipes de descarga; esta planilha usa a conta por viagem. Baixe de novo quando o painel terminar de carregar.';
      c.font = { name: FONT, size: 8, bold: true }; c.alignment = { wrapText: true, vertical: 'top' }; ws.getRow(8).height = 40;
    }

    // legenda
    const note = ws.getCell(last + 3, 2);
    note.value = 'Viagem planejada ainda sem carga no sistema não entra: passa a contar quando o JMS tiver os números. * = rota secundária (o JMS não informa pacotes).';
    const n2 = ws.getCell(last + 4, 2);
    n2.value = 'Turno: pela chegada real de quem já chegou e pela previsão de chegada de quem ainda vem (sem previsão, pelo horário planejado). DESCARREGADO = bipe a bipe, igual ao painel (viagens concluídas + já bipado nas que estão descarregando). PENDENTE = volume real - descarregado.';
    n2.font = { name: FONT, size: 6, bold: true };
    note.font = { name: FONT, size: 6, bold: true };

    return wb;
  }


  // ---------- análise (KPIs) ----------
  const MIN = 60000;
  const mins = (a, b) => Math.round((a - b) / MIN);
  const p2 = (n) => String(n).padStart(2, '0');
  const hhmm = (s) => (s ? String(s).slice(11, 16) : '—');
  function dur(min) {
    if (min === null || min === undefined) return '—';
    const a = Math.abs(min);
    const t = a >= 60 ? `${Math.floor(a / 60)}h${p2(a % 60)}` : `${a}min`;
    return (min > 0 ? '+' : min < 0 ? '−' : '') + t;
  }
  const vol = volumeDe;
  const sac = (t) => (Number(t.sacas) > 0 ? Number(t.sacas) : 0);

  // horas de cada escopo (por hora da chegada planejada), na ordem do relógio do turno
  const SCOPES = {
    DIA: Array.from({ length: 24 }, (_, h) => h),
    T1: [6, 7, 8, 9, 10, 11, 12, 13, 14],
    T2: [14, 15, 16, 17, 18, 19, 20, 21, 22],
    T3: [22, 23, 0, 1, 2, 3, 4, 5],
  };

  // Situação ponto a ponto de uma viagem em relação à base + checagem dos dados.
  // now: Date com o horário de parede atual (UTC = horário local do JMS)
  function analyzeTrip(it, now, tol) {
    const parr = wallDate(it.arrival);
    const aarr = wallDate(it.aarr);
    const earr = wallDate(it.earr);
    const adep = wallDate(it.adep);
    const pdep = wallDate(it.pdep);
    const lock = wallDate(it.lock);
    const unlock = wallDate(it.unlock);
    const lim = wallDate(it.lim);
    const dx = descarga(it, now);
    const descarregado = dx.estado === 'DESCARREGADO';
    const descarregando = dx.estado === 'DESCARREGANDO';
    const semDeslacre = !!dx.estado && !unlock; // descarga bipada sem deslacre registrado
    const stops = (it.stops || []).map((s) => ({ ...s }));

    let status;
    if (descarregado) status = 'DESCARREGADO';
    else if (descarregando) status = 'DESCARREGANDO';
    else if (aarr || unlock) status = 'NO PATIO';
    else if (emTransito(it)) status = 'EM TRANSITO';
    else if (lock || Number(it.qtd) > 0) status = 'CARREGADA'; // volume bipado = carregamento iniciado, mesmo sem lacre
    else status = 'SEM CARREGAMENTO';

    let lastIdx = -1;
    stops.forEach((s, i) => { if (s.aarr || s.adep) lastIdx = i; });
    const last = lastIdx >= 0 ? stops[lastIdx] : null;
    const next = status === 'EM TRANSITO' ? stops.slice(lastIdx + 1).find((s) => s.parr) || null : null;

    // saída
    let saidaAtraso = null;
    if (!adep && pdep && now > pdep) saidaAtraso = mins(now, pdep);
    else if (adep && pdep) saidaAtraso = mins(adep, pdep);

    // atraso (min) na chegada à base: real > previsão do sistema > atraso da última parada > atraso da saída
    let delay = null;
    let fonte = null;
    if (aarr) { delay = mins(aarr, parr); fonte = 'chegada real'; }
    else if (earr) { delay = mins(earr, parr); fonte = 'previsão do sistema'; }
    else if (next && next.earr && next.parr) { delay = mins(wallDate(next.earr), wallDate(next.parr)); fonte = 'previsão da próxima parada'; }
    else if (last && last.aarr && last.parr) { delay = mins(wallDate(last.aarr), wallDate(last.parr)); fonte = 'atraso da última parada'; }
    else if (adep && pdep) { delay = mins(adep, pdep); fonte = 'atraso da saída'; }
    const vencida = !aarr && !dx.estado && now > parr;
    if (vencida) {
      const atual = mins(now, parr);
      if (delay === null || atual > delay) { delay = atual; fonte = 'horário planejado já passou'; }
    }
    if (delay === null && !dx.estado && saidaAtraso !== null && saidaAtraso > 0) { delay = saidaAtraso; fonte = 'saída atrasada'; }
    const noPrazo = delay === null ? null : delay <= tol;

    let prog = 0;
    if (dx.estado || aarr) prog = 1;
    else if (adep) { const fim = earr || parr; prog = Math.max(0.04, Math.min(0.97, (now - adep) / Math.max(1, fim - adep))); }

    // ---- checagem dos dados ----
    const checks = [];
    const add = (sev, m) => checks.push({ sev, m });
    if (aarr && adep && aarr < adep) add('err', 'Chegada registrada antes da saída');
    if (adep && lock && adep < lock) add('warn', 'Saída registrada antes do lacre');
    if (semDeslacre) add('warn', 'Há bipe de descarga, mas sem horário de deslacre registrado (início da descarga estimado pelo check-in)');
    if (unlock && !aarr) add('warn', 'Deslacre sem horário de chegada registrado');
    if (unlock && aarr && unlock < aarr) add('err', 'Deslacre registrado antes da chegada');
    if (aarr && !adep) add('warn', 'Chegada registrada sem horário de saída');
    if (adep && !aarr && !dx.estado && Number(it.state) === 4) add('warn', 'Concluída no JMS sem horário de chegada');
    // descarga real x "finalizada" do JMS
    if (dx.antecipado) add('info', `Bipe de descarga ${dur(mins(dx.unlock || aarr, dx.b1)).replace(/^[+−-]/, '')} antes do ${dx.unlock ? 'deslacre' : 'check-in'} (bipe antecipado: não conta como início da descarga)`);
    if (dx.estado && Number(it.state) === 4 && descarregando) add('info', 'O JMS já marca a viagem como finalizada (isso ocorre no check-in), mas a descarga ainda está em andamento');
    if (descarregado && dx.concluida && dx.ociosoMin != null && dx.ociosoMin < 30 && dx.pctFalta != null && dx.pctFalta > DESC_TOL_PCT) add('info', `Concluída no JMS, mas a descarga ainda corre: ${dx.pctFeito.toFixed(1).replace('.', ',')}% bipado, último bipe há ${dx.ociosoMin} min`);
    if (dx.comDiferenca) add('warn', `Descarga encerrada com diferença: ${Number(dx.falta).toLocaleString('pt-BR')} de ${Number(dx.carregado).toLocaleString('pt-BR')} pedidos (${dx.pctFalta.toFixed(1).replace('.', ',')}%) carregados e sem bipe de descarga`);
    if (descarregando && dx.ultimo && dx.pctFalta != null && dx.pctFalta > DESC_TOL_PCT) add('info', `Descarregando: ${dx.pctFeito.toFixed(1).replace('.', ',')}% (${Number(dx.feito).toLocaleString('pt-BR')} de ${Number(dx.carregado).toLocaleString('pt-BR')} pedidos), último bipe ${hhmm(dx.ultimo.toISOString().replace('T', ' '))}`);
    if (!dx.estado && aarr && dx.d && unlock && now - unlock > 60 * MIN) add('warn', `Deslacrado há ${dur(mins(now, unlock)).slice(1)} e ainda sem bipe de descarga (aguardando)`);
    if (status === 'NO PATIO' && it.scanD && Number(it.scanD.n) > 0) add('warn', 'Há ' + Number(it.scanD.n) + ' bipe(s) de descarga sem deslacre (menos de 1% da carga): tratado como aguardando no pátio, confira');
    if (dx.semLeitura) add('err', 'Não consegui ler os bipes de descarga deste veículo: a situação pode estar errada');
    if (dx.estado && !dx.d) add('info', 'Sem dados de bipe de descarga no JMS: situação definida só pelo deslacre');
    if (status === 'EM TRANSITO' && !it.driver && !it.plate) add('info', 'Sem placa/motorista informados no JMS');
    if (adep && !(Number(it.qtd) > 0)) add('warn', 'Saiu sem volume bipado');
    if (!adep && !lock && Number(it.qtd) > 0 && pdep && now - pdep > 30 * MIN) add('warn', `Volume bipado e ainda sem lacre, ${dur(mins(now, pdep)).slice(1)} após a saída planejada`);
    else if (!adep && !lock && pdep && now - pdep > 30 * MIN) add('warn', `Saída planejada há ${dur(mins(now, pdep)).slice(1)} sem carregamento`);
    if (aarr && !unlock && !dx.estado && now - aarr > 180 * MIN) add('warn', `No pátio há ${dur(mins(now, aarr)).slice(1)} sem deslacre`);
    if (lim && !aarr && now > lim) add('err', 'Passou do limite de chegada');
    if (lim && aarr && aarr > lim) add('err', 'Chegou depois do limite de chegada');
    if (root.JMSCLASS) root.JMSCLASS.anomalias(it).forEach((x) => add(x.sev, x.m));
    if (earr && Math.abs(mins(earr, parr)) > 120 && !aarr) add('info', `Previsão do sistema difere ${dur(mins(earr, parr))} do plano`);
    if (pdep && parr && pdep >= parr) add('warn', 'Plano inconsistente: saída planejada depois da chegada');
    if (!it.vclass && (adep || lock)) add('warn', 'Sem veículo atribuído');
    if (adep && pdep && mins(adep, pdep) > tol && !aarr) add('info', `Saiu ${dur(mins(adep, pdep))} do planejado`);

    if (it.carry) add('warn', `Planejada para ${String(it.arrival).slice(8, 10)}/${String(it.arrival).slice(5, 7)} ${hhmm(it.arrival)} e ainda não chegou ao CGE — atrasada de dia anterior`);
    // ---- leitura em uma frase ----
    let resumo;
    const ts_ = (d) => (d ? `${p2(d.getUTCDate())}/${p2(d.getUTCMonth() + 1)} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}` : '—');
    if (status === 'DESCARREGADO') resumo = `Descarregado${dx.comDiferenca ? ' COM DIFERENÇA (' + Number(dx.falta).toLocaleString('pt-BR') + ' pedidos sem bipe)' : ''}: check-in ${ts_(aarr)}, deslacre ${ts_(unlock)}, início ${ts_(dx.inicio)}, fim ${ts_(dx.fim)}.`;
    else if (status === 'DESCARREGANDO') resumo = `Descarregando${dx.pctFeito != null ? ' ' + dx.pctFeito.toFixed(1).replace('.', ',') + '%' : ''}: check-in ${ts_(aarr)}, deslacre ${ts_(unlock)}, início ${ts_(dx.inicio)}${dx.ultimo ? ', último bipe ' + ts_(dx.ultimo) : ''}.`;
    else if (status === 'NO PATIO') resumo = `No pátio aguardando desde ${hhmm(it.aarr)} (${dur(delay)}); deslacre pendente.`;
    else if (status === 'EM TRANSITO') resumo = `Saiu ${hhmm(it.adep)}` + (last && last.name ? `, última parada ${last.name}` : '') + `; chega ~${hhmm(it.earr || it.arrival)} (${dur(delay)} · ${fonte || 'sem estimativa'}).`;
    else if (status === 'CARREGADA') resumo = (lock ? 'Carregada' : `Carregando (${Number(it.qtd).toLocaleString('pt-BR')} bipados, ainda sem lacre)`) + `, saída planejada ${hhmm(it.pdep)}` + (saidaAtraso > 0 ? ` (${dur(saidaAtraso)} sem sair).` : '.');
    else resumo = `Sem carregamento; saída planejada ${hhmm(it.pdep)}` + (saidaAtraso > 0 ? ` (${dur(saidaAtraso)}).` : '.');
    if (it.carry) resumo = `ATRASADA DE DIA ANTERIOR (plano ${String(it.arrival).slice(8, 10)}/${String(it.arrival).slice(5, 7)} ${hhmm(it.arrival)}). ` + resumo;

    // cadeia de tempos (minutos)
    const dur_ = (a, b) => (a && b ? mins(b, a) : null);
    const tempos = {
      carga: dur_(lock, adep),                       // lacre → saída
      viagem: dur_(adep, aarr || null),              // saída → chegada real
      viagemPlan: dur_(pdep, parr),                  // planejada
      descarga: dur_(aarr, unlock),                  // chegada → deslacre
      espera: dur_(aarr, unlock),
      descDur: dx.durMin,                            // início → fim (ou até agora, se ainda descarregando)
      checkinFim: dur_(aarr, dx.fim),                // check-in → fim da descarga
      patio: status === 'NO PATIO' && aarr ? mins(now, aarr) : null,
      emTransito: status === 'EM TRANSITO' && adep ? mins(now, adep) : null,
    };
    tempos.viagemDesvio = tempos.viagem != null && tempos.viagemPlan != null ? tempos.viagem - tempos.viagemPlan : null;

    // carga em saca (ID BR…) x carga batida (pedidos soltos, sem saca), por viagem
    const batida = it.batida != null && isFinite(Number(it.batida)) ? Number(it.batida) : null;
    const emSaca = batida != null && Number(it.qtd) > 0 ? Math.max(0, Number(it.qtd) - batida) : null;
    const pctBatida = emSaca != null ? batida / Number(it.qtd) : null;
    return {
      ...it, batida, emSaca, pctBatida, jt: root.JMSCLASS ? root.JMSCLASS.tipo(it) : { cod: 'NA', nome: '—' }, tempos, semDeslacre, prog, parrDate: parr, turno: turnoDe(parr), hour: parr.getUTCHours(),
      status, delay, fonte, noPrazo, vencida, saidaAtraso, last, next, stops, descarregado, descarregando, dx, checks, resumo,
      chegou: status === 'DESCARREGADO' || status === 'DESCARREGANDO' || status === 'NO PATIO',
    };
  }


  // ---------- análise entre viagens (duplicidades e padrões fora do normal) ----------
  const median = (a) => { const v = a.filter((x) => x != null && isFinite(x)).sort((x, y) => x - y); if (!v.length) return null; const m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
  function crossCheck(trips, now) {
    const add = (t, sev, m) => { if (!t.checks.some((c) => c.m === m)) t.checks.push({ sev, m }); };
    const by = (f) => { const g = new Map(); for (const t of trips) { const k = f(t); if (k) (g.get(k) || g.set(k, []).get(k)).push(t); } return [...g.values()].filter((a) => a.length > 1); };
    const nm = (t) => `${t.name} (${String(t.id).slice(-6)})`;
    // 1) mesmo ID repetido
    by((t) => t.id).forEach((g) => g.forEach((t) => add(t, 'err', 'ID de viagem duplicado na lista')));
    // 2) mesma rota + mesma chegada planejada + mesmo volume = provável duplicidade
    by((t) => (t.origin && t.qtd > 0 ? [t.origin, t.name, t.arrival, t.qtd].join('|') : null)).forEach((g) => g.forEach((t) => add(t, 'warn', `Possível duplicidade: mesma rota, horário e volume de ${g.filter((x) => x !== t).map(nm).join(', ')}`)));
    // 3) mesma rota e mesmo horário planejado com ids diferentes (ex.: duas viagens iguais, uma sem carga)
    by((t) => (t.name && t.arrival ? t.name + '|' + t.arrival : null)).forEach((g) => { if (g.length > 1) g.forEach((t) => add(t, 'info', `Outra viagem com a mesma rota e horário: ${g.filter((x) => x !== t).map(nm).join(', ')}`)); });
    // 4) mesma placa em duas viagens ativas ao mesmo tempo (saiu e ainda não chegou)
    const ativa = (t) => t.status === 'EM TRANSITO' || t.status === 'NO PATIO' || t.status === 'DESCARREGANDO';
    by((t) => (ativa(t) && t.plate ? t.plate : null)).forEach((g) => g.forEach((t) => add(t, 'err', `Mesma placa ${t.plate} em mais de uma viagem ativa: ${g.filter((x) => x !== t).map(nm).join(', ')}`)));
    // 5) mesmo motorista em duas viagens em trânsito
    by((t) => (t.status === 'EM TRANSITO' && t.driver ? t.driver : null)).forEach((g) => g.forEach((t) => add(t, 'warn', `Mesmo motorista em mais de uma viagem em trânsito: ${g.filter((x) => x !== t).map(nm).join(', ')}`)));
    // 6) mesma placa com janelas de viagem sobrepostas (saída de uma antes da chegada da outra)
    const porPlaca = new Map();
    for (const t of trips) if (t.plate && wallDate(t.adep)) (porPlaca.get(t.plate) || porPlaca.set(t.plate, []).get(t.plate)).push(t);
    for (const g of porPlaca.values()) {
      g.sort((a, b) => wallDate(a.adep) - wallDate(b.adep));
      for (let i = 1; i < g.length; i++) { const ant = g[i - 1], cur = g[i], fim = wallDate(ant.aarr); if (fim && wallDate(cur.adep) < fim) { add(cur, 'warn', `Placa ${cur.plate} saiu antes de ${nm(ant)} chegar`); add(ant, 'warn', `Placa ${ant.plate} usada em ${nm(cur)} antes desta chegar`); } }
    }
    // 7) volume fora do padrão da própria rota (outlier) e viagem muito mais longa/curta que o normal da origem
    const porRota = new Map();
    for (const t of trips) if (t.name) (porRota.get(t.name.replace(/\(\d+\)$/, '')) || porRota.set(t.name.replace(/\(\d+\)$/, ''), []).get(t.name.replace(/\(\d+\)$/, ''))).push(t);
    for (const g of porRota.values()) {
      const v = median(g.map((t) => (Number(t.qtd) > 0 ? Number(t.qtd) : null)));
      if (v && g.length >= 3) for (const t of g) { const q = Number(t.qtd); if (q > 0 && (q > v * 2.2 || q < v * 0.25)) add(t, 'info', `Volume ${q.toLocaleString('pt-BR')} muito diferente do normal desta rota (mediana ${Math.round(v).toLocaleString('pt-BR')})`); }
    }
    const medViag = median(trips.map((t) => t.tempos.viagem));
    for (const t of trips) {
      const v = t.tempos.viagem, p = t.tempos.viagemPlan;
      if (v != null && p != null && p > 0 && (v > p * 1.8 + 120 || v < p * 0.4)) add(t, 'warn', `Tempo de viagem ${dur(v).replace(/^[+−-]/, '')} muito fora do planejado (${dur(p).replace(/^[+−-]/, '')})`);
      if (t.status === 'EM TRANSITO' && t.tempos.emTransito != null && p != null && t.tempos.emTransito > p * 2 + 180) add(t, 'warn', `Em trânsito há ${dur(t.tempos.emTransito).replace(/^[+−-]/, '')}, mais que o dobro do planejado`);
      const d = t.tempos.descarga; if (d != null && d > 600) add(t, 'warn', `Deslacre demorou ${dur(d).replace(/^[+−-]/, '')} após a chegada`);
      const dd_ = t.tempos.descDur; if (t.status === 'DESCARREGADO' && dd_ != null && dd_ > 720) add(t, 'warn', `Descarga durou ${dur(dd_).replace(/^[+−-]/, '')} (início → fim)`);
    }
    // 8) carga sem volume e já em andamento; volume bipado muito diferente do da lista
    for (const t of trips) if (t.qtdLista != null && Number(t.qtdLista) > 0 && Number(t.qtd) > 0 && Math.abs(t.qtd - t.qtdLista) / t.qtdLista > 0.15) add(t, 'info', `Bipe de carga (${Number(t.qtd).toLocaleString('pt-BR')}) difere ${Math.round((Math.abs(t.qtd - t.qtdLista) / t.qtdLista) * 100)}% do volume da lista (${Number(t.qtdLista).toLocaleString('pt-BR')})`);
    return trips;
  }

  const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);

  // minutos do dia pertencentes a cada escopo: [início, fim) em minutos desde 00:00
  const INTERVALOS = {
    DIA: [[0, 1440]],
    T1: [[360, 841]],
    T2: [[841, 1341]],
    T3: [[1341, 1440], [0, 360]],
  };
  const minutosEscopo = (k) => INTERVALOS[k].reduce((s, [a, b]) => s + (b - a), 0);

  // fração do escopo já decorrida no dia analisado (ideal uniforme por minuto)
  function fracaoDecorrida(key, day, now) {
    const [y, m, d] = day.split('-').map(Number);
    const m0 = (now - Date.UTC(y, m - 1, d)) / MIN;
    const feito = INTERVALOS[key].reduce((s, [a, b]) => s + Math.max(0, Math.min(b, m0) - a), 0);
    return feito / minutosEscopo(key);
  }

  function summarizeScope(key, trips, totalVol, day, now) {
    const hours = SCOPES[key];
    const ts = key === 'DIA' ? trips : trips.filter((t) => t.turno === key);
    const v = ts.reduce((s, t) => s + vol(t), 0);
    const byStatus = {};
    for (const s of ['DESCARREGADO', 'DESCARREGANDO', 'NO PATIO', 'EM TRANSITO', 'CARREGADA', 'SEM CARREGAMENTO']) byStatus[s] = { n: 0, vol: 0 };
    for (const t of ts) { byStatus[t.status].n++; byStatus[t.status].vol += vol(t); }
    const sacas = ts.reduce((s, t) => s + sac(t), 0);
    const batida = ts.reduce((s, t) => s + (t.emSaca != null ? t.batida : 0), 0); // só viagens com dado de carga batida
    const emSaca = ts.reduce((s, t) => s + (t.emSaca != null ? t.emSaca : 0), 0);
    const sacasDesc = ts.filter((t) => t.descarregado).reduce((s, t) => s + sac(t), 0);
    const sacasChegou = ts.filter((t) => t.chegou).reduce((s, t) => s + sac(t), 0);
    const descTrips = byStatus.DESCARREGADO.vol; // volume das viagens com descarga encerrada
    const chegouVol = descTrips + byStatus.DESCARREGANDO.vol + byStatus['NO PATIO'].vol; // já na base (inclui as com diferença)
    const dif = ts.filter((t) => t.status === 'DESCARREGADO' && t.dx && t.dx.comDiferenca);
    const difVol = dif.reduce((s, t) => s + semBipeDe(t.dx, vol(t)), 0);
    const desc = Math.max(0, descTrips - difVol); // descarregado de verdade = encerradas menos o que ficou com diferença
    const dgVol = ts.filter((t) => t.status === 'DESCARREGANDO').reduce((s, t) => s + Math.min(vol(t), (t.dx && t.dx.feito) || 0), 0); // já bipado das que ainda estão descarregando
    const chegadas = ts.filter((t) => t.chegou);
    const cd = chegadas.filter((t) => t.noPrazo !== null);
    const comDado = ts.filter((t) => t.noPrazo !== null);
    const atrasadas = ts.filter((t) => t.noPrazo === false);
    const atrasadasReais = chegadas.filter((t) => t.noPrazo === false);
    const risco = ts.filter((t) => !t.chegou && t.noPrazo === false);
    const wv = atrasadasReais.reduce((s, t) => s + vol(t), 0);
    const atrasoMedio = atrasadasReais.length
      ? Math.round(wv ? atrasadasReais.reduce((s, t) => s + t.delay * vol(t), 0) / wv : atrasadasReais.reduce((s, t) => s + t.delay, 0) / atrasadasReais.length)
      : 0;
    const share = minutosEscopo(key) / 1440;
    const ideal = Math.round(totalVol * share);
    const frac = fracaoDecorrida(key, day, now);
    const previstoAteAgora = ts.filter((t) => (t.bucketDate || t.parrDate) <= now).reduce((s, t) => s + vol(t), 0);
    const hourly = hours.map((h) => {
      const hs = ts.filter((t) => t.hour === h);
      return { h, n: hs.length, sacas: hs.reduce((s, t) => s + sac(t), 0), vol: hs.reduce((s, t) => s + vol(t), 0), desc: hs.filter((t) => t.descarregado).reduce((s, t) => s + vol(t) - semBipeDe(t.dx, vol(t)), 0), chegou: hs.filter((t) => t.chegou).reduce((s, t) => s + vol(t), 0), descBipe: hs.reduce((s, t) => s + feitoBipe(t.status, vol(t), semBipeDe(t.dx, vol(t)), t.dx), 0) };
    });
    return {
      key, hours, n: ts.length, vol: v, sacas, batida, emSaca, pctBatida: pct(batida, batida + emSaca), sacasDesc, sacasChegou,
      shareVol: pct(v, totalVol), idealPct: Math.round(share * 1000) / 10, janela: key === 'DIA' ? '00:00–23:59' : JANELAS[key].txt, ideal, desvio: ideal ? Math.round(((v - ideal) / ideal) * 100) : 0,
      byStatus, desc, descTrips, chegouVol, difN: dif.length, difVol, dgFeito: dgVol,
      descBipe: desc + dgVol, pctDescBipe: pct(desc + dgVol, v), // bipe a bipe: encerradas + o que já foi bipado nas que estão descarregando
      adiantados: { n: ts.filter((t) => t.adiantado).length, vol: ts.filter((t) => t.adiantado).reduce((s, t) => s + vol(t), 0) },
      pctDesc: pct(desc, v), pctChegou: pct(chegouVol, v),
      chegadas: chegadas.length, chegComDado: cd.length,
      pontReal: pct(cd.filter((t) => t.noPrazo).length, cd.length),
      pontProj: pct(comDado.filter((t) => t.noPrazo).length, comDado.length),
      comDado: comDado.length,
      atrasadas: atrasadas.length, atrasoMedio,
      emRisco: { n: risco.length, vol: risco.reduce((s, t) => s + vol(t), 0), pct: pct(risco.reduce((s, t) => s + vol(t), 0), v) },
      semCarga: byStatus['SEM CARREGAMENTO'].n,
      alertas: ts.filter((t) => t.checks.some((c) => c.sev !== 'info')).length,
      // ritmo: do que o plano previa chegar até agora, quanto já chegou
      previstoAteAgora, ritmo: previstoAteAgora ? pct(Math.min(chegouVol, previstoAteAgora), previstoAteAgora) : null,
      idealAteAgora: Math.round(v * frac), frac: Math.round(frac * 1000) / 10,
      hourly,
    };
  }

  // pool = todas as viagens analisadas (inclui candidatas "fut": planejadas para dias seguintes).
  // trips = as que contam no dia: as do dia + as candidatas confirmadas como ADIANTADAS pela previsão real.
  function analyze(items, now, tol, day) {
    tol = Number.isFinite(tol) ? tol : 15;
    const seguiram = items.map((it) => seguiuDireto(it, now)).filter(Boolean), fora = new Set(seguiram.map((x) => x.id));
    const pool = items.filter((it) => !fora.has(it.id)).map((it) => analyzeTrip(it, now, tol)).sort((a, b) => a.parrDate - b.parrDate || (a.id < b.id ? -1 : 1));
    crossCheck(pool.filter((t) => !t.fut), now);
    return rescope({ pool, tol, seguiram, day: day || (pool[0] && pool[0].arrival.slice(0, 10)) }, now);
  }
  function rescope(A, now, day) {
    const pool = A.pool, d = day || A.day;
    const doDia = pool.filter((t) => (!t.fut || t.adiantado) && !t.foraDoDia);
    const semNumeros = doDia.filter((t) => !temNumeros(t)); // ficam guardadas só para listar; entram quando o JMS trouxer a carga
    const trips = doDia.filter(temNumeros).sort((a, b) => (a.bucketDate || a.parrDate) - (b.bucketDate || b.parrDate) || (a.id < b.id ? -1 : 1));
    // HORÁRIO QUE VALE NO DIA (o mesmo para painel, planilhas e deslocamentos): quem já chegou neste dia, a chegada real;
    // quem ainda vem para este dia, a previsão de chegada; sem uma nem outra (inclui quem chegou em outro dia), o planejado.
    const noDiaD = (dt) => !!dt && dt.toISOString().slice(0, 10) === d;
    for (const t of trips) {
      const real = t.chegou ? wallDate(t.aarr) || wallDate(t.unlock) : null;
      const prevista = !t.chegou ? t.bucketDate || t.prevChegada || null : null;
      const ref = noDiaD(real) ? real : noDiaD(prevista) ? prevista : t.parrDate;
      t.refDia = ref;
      t.refFonte = ref === real ? 'Real (chegou)' : ref === prevista ? 'Prevista (movimentação)' : 'Planejada (JMS)';
      t.turno = turnoDe(ref); t.hour = ref.getUTCHours();
    }
    const totalVol = trips.reduce((s, t) => s + vol(t), 0);
    const scopes = {};
    for (const k of Object.keys(SCOPES)) scopes[k] = summarizeScope(k, trips, totalVol, d, now);
    return { trips, pool, semNumeros, scopes, totalVol, day: d, tol: A.tol, seguiram: A.seguiram || [] };
  }

  const api = { DESC_SEM_BIPAR_MIN, seguiuDireto, emTransito, volumeDe, temNumeros, linhasDoDia, ROTULO_SEM_BIPE,DESC_MODO_JMS, DESC_USAR_ESTADO_JMS, DESC_JMS_PCT, isDesc, descarga, situacaoDesc, DESC_TOL_PCT, DESC_PARADA_MIN, minutosEscopo, analyze, rescope, analyzeTrip, SCOPES, JANELAS, turnoDe, dur, hhmm, HEADERS, TURNOS, wallDate, turnoDe, buildRows, totals, buildWorkbook, ddmm, feitoBipe, semBipeDe };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.JMS_CORE = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
