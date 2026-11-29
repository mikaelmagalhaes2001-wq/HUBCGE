'use strict';
/* EM QUAL CAMINHÃO O PACOTE DEVERIA TER SAÍDO (e onde se perdeu o bipe). Somente leitura no JMS.
   Para cada remessa sem bipe de carregamento:
    1) ÚLTIMO PONTO NO CGE: último bipe da passagem pelo CGE que não teve bipe de carregamento ("pronto" = a partir daí podia ser carregado);
    2) PROVA: a base seguinte leu o pacote numa viagem que SAIU DO CGE -> foi nesse caminhão;
    3) sem prova: caminhões da ROTA daquele destino (a rota que o CGE de fato usa, medida nos bipes de carga) que ainda carregavam depois
       de o pacote ficar pronto e que saíram ANTES de ele aparecer fora;
    4) nunca visto fora do CGE: consta como ainda no CGE; o caminhão perdido é o 1º da rota depois da CHEGADA.
   Medido em 26/11/2026 com 15 remessas: onde há prova, "1º caminhão da rota ainda aberto" acertou 7 de 8 (o outro foi no caminhão seguinte, mesmo turno). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(); else root.ExpRota = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const H = 3600000;
  const txt = v => (v === null || v === undefined ? '' : String(v).trim());
  const up = v => txt(v).toUpperCase();
  const ms = s => { const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(txt(s)); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)) : null; };
  const dataDe = t => new Date(t).toISOString().slice(0, 10);
  const turno = s => { const t = ms(s); if (t === null) return ''; const h = new Date(t).getUTCHours(); return h >= 6 && h < 14 ? 'T1' : h >= 14 && h < 22 ? 'T2' : 'T3'; };
  const ehCarga = x => /digitaliza[cç][aã]o de carregamento/i.test(txt(x.scanType));
  const ordenar = l => l.slice().sort((a, b) => txt(a.scanDate).localeCompare(txt(b.scanDate)));

  const SITUACAO = { PROVA: 'PROVADO', UNICO: 'PROVÁVEL · único caminhão possível', DESTINO: 'PROVÁVEL · único com carga deste destino', PRIMEIRO: 'PROVÁVEL · 1º caminhão da rota após ficar pronto',
    NO_CGE: 'SEM SAÍDA · não foi visto fora do CGE', NAO: 'NÃO IDENTIFICADO', BIPADO: 'TEM BIPE DE CARREGAMENTO NO CGE', SEM_CGE: 'SEM PASSAGEM PELO CGE', SEM_HIST: 'SEM HISTÓRICO NO JMS' };

  /** A passagem pelo CGE em que o bipe faltou, e o que veio depois dela. */
  function passagem(regs, base) {
    const L = ordenar(regs), B = up(base), noCge = x => up(x.inputDept) === B;
    if (!L.length) return { motivo: 'SEM_HIST', L };
    const grupos = []; let g = null;
    L.forEach((x, i) => { if (noCge(x)) { if (!g) grupos.push(g = { ini: i, fim: i }); g.fim = i; } else g = null; });
    if (!grupos.length) return { motivo: 'SEM_CGE', L };
    // a passagem MAIS RECENTE sem bipe de carregamento no CGE
    let alvo = null;
    for (let k = grupos.length - 1; k >= 0 && !alvo; k--) if (!L.slice(grupos[k].ini, grupos[k].fim + 1).some(ehCarga)) alvo = { k, g: grupos[k] };
    if (!alvo) return { motivo: 'BIPADO', L, grupos };
    const dentro = L.slice(alvo.g.ini, alvo.g.fim + 1), prox = grupos[alvo.k + 1], depois = L.slice(alvo.g.fim + 1, prox ? prox.ini : L.length);
    return { L, entrada: dentro[0], ultimo: dentro[dentro.length - 1], dentro, depois, fora: depois[0] || null, comViagem: depois.find(x => txt(x.transferCode)) || null };
  }

  // hora em que o caminhão saiu do CGE: a saída registrada; sem ela, o lacre; sem os dois, o último bipe de carga
  const saidaDe = v => (v.saida ? { hora: v.saida, fonte: 'saída registrada' } : v.lacre ? { hora: v.lacre, fonte: 'lacre (saída não registrada)' } : v.fim ? { hora: v.fim, fonte: 'último bipe de carga (sem saída nem lacre)' } : { hora: '', fonte: '' });
  function viagemInfo(v, dest) {
    const s = saidaDe(v);
    return { id: v.id, rota: v.destino, sec: v.sec, placa: v.placa, linha: v.linha, planejada: v.planejada, cargaIni: v.ini, cargaFim: v.fim, lacre: v.lacre, saida: s.hora, saidaFonte: s.fonte, turno: turno(s.hora), comDestino: (v.dest && v.dest[dest]) || 0 };
  }

  /** Rota que o CGE usa para um destino = a viagem-destino que mais carregou pacotes daquela base de entrega. */
  function rotaDoDestino(viagens, dest) {
    const vol = new Map(); let total = 0;
    for (const v of viagens) { const n = (v.dest && v.dest[dest]) || 0; if (n) { vol.set(v.destino, (vol.get(v.destino) || 0) + n); total += n; } }
    const m = Array.from(vol.entries()).sort((a, b) => b[1] - a[1])[0];
    return m ? { rota: m[0], pct: m[1] / total, pacotes: m[1] } : null;
  }

  /** viagens = saídas do CGE já com os bipes de carga resumidos. planoDe(dest) vem do plano de docas (opcional). */
  function analisar(id, regs, viagens, base, planoDe) {
    const p = passagem(regs, base), dest = txt((regs.find(x => txt(x.dispatchNetworkName)) || {}).dispatchNetworkName);
    const plano = planoDe && dest ? planoDe(dest) : null;
    const r = { remessa: id, destino: dest, planoSegmento: plano ? [].concat(plano.segs || []).join(' / ') + (plano.rota && plano.rota.length ? ' · rota ' + plano.rota.join('/') : '') : '', planoDoca: plano ? (plano.docas || []).join(' / ') : '', planoJanela: plano ? (plano.janelas || []).join(' · ') : '' };
    const bipado = viagens.filter(v => v.bills && v.bills.has(id));
    if (p.motivo) return Object.assign(r, { situacao: SITUACAO[p.motivo], codigo: p.motivo, candidatos: [] });
    const u = p.ultimo, pronto = txt(u.scanDate), saca = txt((p.dentro.slice().reverse().find(x => /^BR/i.test(txt(x.belongNo))) || {}).belongNo);
    Object.assign(r, { chegadaCGE: txt(p.entrada.scanDate), turnoChegada: turno(p.entrada.scanDate), ultimoTipo: txt(u.scanType), ultimoHora: pronto, ultimoTurno: turno(pronto), saca,
      foraBase: p.fora ? txt(p.fora.inputDept) : '', foraHora: p.fora ? txt(p.fora.scanDate) : '', foraTipo: p.fora ? txt(p.fora.scanType) : '', alertas: [] });
    const horaFora = r.foraHora ? ms(r.foraHora) : null, saiuAntes = v => { const s = saidaDe(v).hora; return horaFora === null || (!!s && ms(s) < horaFora); };
    // ----- rota -----
    let rt = rotaDoDestino(viagens, dest);
    if (!rt && p.fora) { const hub = [p.fora.inputDept, p.fora.upOrNextStation].map(up).find(h => viagens.some(v => up(v.destino) === h)); if (hub) rt = { rota: viagens.find(v => up(v.destino) === hub).destino, pct: null, pacotes: 0 }; }
    r.rota = rt ? rt.rota : ''; r.rotaPct = rt ? rt.pct : null;
    // quem nunca saiu perdeu o 1º caminhão depois de CHEGAR (releituras de descarga dias depois não mudam isso)
    const desde = p.fora ? pronto : txt(p.entrada.scanDate);
    const daRota = viagens.filter(v => v.destino === r.rota && v.fim && v.fim > desde).sort((a, b) => String(a.ini).localeCompare(String(b.ini)));
    // CAMINHÃO PREVISTO (onde deveria ter ido): o 1º da rota ainda carregando depois de o pacote ficar pronto; entre eles, o 1º que levou carga do mesmo destino
    const prev = daRota.find(v => v.dest && v.dest[dest]) || daRota[0] || null;
    r.previsto = prev ? viagemInfo(prev, dest) : null;
    // ----- prova: lido fora numa viagem que saiu do CGE -----
    const idFora = p.comViagem ? up(p.comViagem.transferCode) : '';
    const prova = idFora ? viagens.find(v => up(v.id) === idFora) : null;
    // quem PODIA ter levado: da rota, aberto depois de pronto e que saiu antes de o pacote aparecer fora
    const cand = p.fora ? daRota.filter(saiuAntes) : [];
    r.candidatos = cand.map(v => viagemInfo(v, dest));
    let esc = null, cod = '';
    if (prova) { esc = prova; cod = 'PROVA'; r.comoSoube = 'lido em ' + txt(p.comViagem.inputDept) + ' em ' + txt(p.comViagem.scanDate) + ' na viagem ' + up(prova.id) + ', que saiu do CGE'; }
    else if (!p.fora) { cod = 'NO_CGE'; r.comoSoube = 'nenhum registro em outra base depois do último bipe no CGE'; }
    else {
      const comDest = cand.filter(v => v.dest && v.dest[dest]);
      if (cand.length === 1) { esc = cand[0]; cod = 'UNICO'; r.comoSoube = 'único caminhão da rota ' + r.rota + ' que carregou depois de o pacote ficar pronto e saiu antes de ele aparecer em ' + r.foraBase; }
      else if (comDest.length === 1) { esc = comDest[0]; cod = 'DESTINO'; r.comoSoube = 'de ' + cand.length + ' caminhões possíveis, só este levou carga para ' + dest; }
      else if (cand.length) { esc = comDest[0] || cand[0]; cod = 'PRIMEIRO'; r.comoSoube = 'o 1º dos ' + cand.length + ' caminhões possíveis da rota ' + r.rota + (comDest.length ? ' que levou carga para ' + dest : ''); }
      else { cod = 'NAO'; r.comoSoube = 'nenhuma saída do CGE na rota entre o último bipe no CGE e o registro em ' + r.foraBase; }
    }
    r.codigo = cod; r.situacao = SITUACAO[cod];
    r.levou = esc ? viagemInfo(esc, dest) : null;
    // TURNO: do caminhão em que foi (ou, sem saída, do que deveria ter levado)
    const ref = r.levou || (cod === 'NO_CGE' ? r.previsto : null);
    r.turnoCaminhao = ref ? ref.turno : ''; r.saidaCaminhao = ref ? ref.saida : '';
    r.turnosPossiveis = Array.from(new Set(r.candidatos.map(c => c.turno).filter(Boolean))).sort().join(' ou ');
    r.turnoCerto = cod === 'PROVA' || cod === 'UNICO' || (r.candidatos.length > 0 && r.turnosPossiveis === r.turnoCaminhao);
    if (r.previsto && r.levou && r.previsto.id !== r.levou.id) r.alertas.push('o 1º caminhão aberto da rota era ' + r.previsto.id + ' (' + r.previsto.turno + '); o pacote foi em outro');
    if (bipado.length) r.alertas.push('há bipe de carga deste pacote na(s) viagem(ns) ' + bipado.map(v => v.id).join(', ') + ' (outra passagem pelo CGE)');
    if (p.fora && r.rota && up(r.foraBase) !== up(r.rota) && up(p.fora.upOrNextStation) !== up(base) && !prova) r.alertas.push('apareceu em ' + r.foraBase + ' sem nenhum bipe no caminho: confira se o pacote esteve mesmo no CGE');
    r.alertas = r.alertas.join(' · ');
    return r;
  }

  /** Coleta no JMS: histórico das remessas, saídas do CGE no período e os bipes de carga de cada uma. */
  async function coletar(C, token, op, ids, base, baseCod, cb) {
    const diz = (p, m) => cb && cb.progresso && cb.progresso(p, m);
    const log = m => cb && cb.log && cb.log(m);
    let regs = cb && cb.historico;
    if (!regs) { diz(0.05, 'lendo o histórico das remessas…'); const s = await C.consultarEmLotes(new C.ScanApi(token, Object.assign({}, op, { janelaDias: op.janelaDias || 30, soCarga: false })), ids, 100, 'bipagens', { log, progresso() {} }); regs = s.regs; }
    const por = new Map(); for (const x of regs) { const k = up(x.billNo); if (!por.has(k)) por.set(k, []); por.get(k).push(x); }
    // janela de saídas que precisa ser lida: de quando cada pacote ficou pronto até aparecer fora (sem aparecer: +36 h)
    const janelas = [];
    for (const id of ids) { const p = passagem(por.get(up(id)) || [], base); if (p.motivo) continue; const a = ms((p.fora ? p.ultimo : p.entrada).scanDate), z = p.fora ? ms(p.fora.scanDate) : a + 36 * H; janelas.push([a, Math.min(z, a + 72 * H)]); }
    if (!janelas.length) return { por, viagens: [], lidas: 0, falhas: [] };
    const ini = Math.min(...janelas.map(j => j[0])), fim = Math.max(...janelas.map(j => j[1]));
    diz(0.15, 'lendo as saídas do CGE de ' + dataDe(ini) + ' a ' + dataDe(fim) + '…');
    const periodo = { ini: dataDe(ini - 72 * H) + ' 00:00:00', fim: dataDe(fim + 24 * H) + ' 23:59:59' };
    const prim = await new C.SaidaListaApi(token, op).lote(Object.assign({ startCode: String(baseCod) }, periodo));
    const sec = (await new C.SecundariaListaApi(token, op).lote(periodo)).filter(r => String(r.startCode) === String(baseCod));
    const vistos = new Set(), todas = [];
    const entra = (r, ehSec) => {
      if (Number(r.shipmentState) === 5 || vistos.has(r.shipmentNo)) return; vistos.add(r.shipmentNo);
      todas.push({ id: r.shipmentNo, sec: ehSec, destino: txt(r.endName), linha: txt(r.shipmentName || r.lineName), placa: txt(r.plateNumber), planejada: txt(r.plannedDepartureTime), saida: txt(r.actualDepartureTime || r.appDepartureTime), lacre: txt(r.actuallockTime || r.lockTime), estado: r.shipmentState });
    };
    prim.forEach(r => entra(r, false)); sec.forEach(r => entra(r, true));
    // só as que poderiam estar carregando em alguma das janelas (planejada de 24 h antes a 24 h depois), mais as vistas fora nas remessas
    const citadas = new Set(); por.forEach(l => l.forEach(x => { if (x.transferCode) citadas.add(up(x.transferCode)); }));
    const alvo = todas.filter(v => { if (citadas.has(up(v.id))) return true; const t = ms(v.saida || v.lacre || v.planejada); return t !== null && janelas.some(j => t >= j[0] - 24 * H && t <= j[1] + 24 * H); });
    log(`Saídas do CGE no período: ${todas.length}; vou ler os bipes de carga de ${alvo.length}.`);
    const falhas = [], viagens = [], querem = new Set(ids.map(up)); let i = 0, feitas = 0;
    const trabalha = async () => {
      while (i < alvo.length) {
        const v = alvo[i++];
        try {
          const b = await C.saidaBipesViagem(token, String(baseCod), v.id, v.sec, op);   // a consulta pede o CÓDIGO da base: com o nome o JMS devolve zero sem erro
          v.ini = ''; v.fim = ''; v.dest = {}; v.bills = new Set(); v.n = b.regs.length;
          for (const x of b.regs) { const t = txt(x.scanTime); if (t) { if (!v.ini || t < v.ini) v.ini = t; if (t > v.fim) v.fim = t; } const d = txt(x.destsite); if (d) v.dest[d] = (v.dest[d] || 0) + 1; if (querem.has(up(x.billCode))) v.bills.add(up(x.billCode)); }
          if (b.cortado) falhas.push(v.id + ': leitura incompleta dos bipes de carga');
          viagens.push(v);
        } catch (e) { if (e instanceof C.TokenInvalido || e instanceof C.Cancelado) throw e; falhas.push(v.id + ': ' + e.message); }
        diz(0.2 + 0.75 * (++feitas) / alvo.length, 'lendo o que cada caminhão carregou: ' + feitas + ' de ' + alvo.length);
      }
    };
    await Promise.all([trabalha(), trabalha(), trabalha(), trabalha()]);
    // nenhum bipe em nenhum caminhão é falha de leitura, não um resultado
    if (viagens.length && !viagens.some(v => v.n)) throw new Error('o JMS não devolveu bipes de carga em nenhuma das ' + viagens.length + ' viagens: confira o código da base e tente de novo');
    return { por, viagens, lidas: alvo.length, falhas };
  }

  function resumir(L) {
    const T = ['T1', 'T2', 'T3'].map(t => { const q = L.filter(r => r.turnoCaminhao === t); return { turno: t, n: q.length, provados: q.filter(r => r.codigo === 'PROVA').length, provaveis: q.filter(r => ['UNICO', 'DESTINO', 'PRIMEIRO'].includes(r.codigo)).length, semSaida: q.filter(r => r.codigo === 'NO_CGE').length }; });
    const m = new Map();
    for (const r of L) { const v = r.levou || (r.codigo === 'NO_CGE' ? r.previsto : null); if (!v) continue; let g = m.get(v.id); if (!g) m.set(v.id, g = Object.assign({ pacotes: [], provados: 0, semSaida: 0 }, v)); g.pacotes.push(r.remessa); if (r.codigo === 'PROVA') g.provados++; if (r.codigo === 'NO_CGE') g.semSaida++; }
    const cont = campo => { const c = new Map(); for (const r of L) { const k = r[campo] || '(sem informação)'; c.set(k, (c.get(k) || 0) + 1); } return Array.from(c.entries()).map(e => ({ nome: e[0], n: e[1] })).sort((a, b) => b.n - a.n); };
    return { total: L.length, turnos: T, semTurno: L.filter(r => !r.turnoCaminhao).length, caminhoes: Array.from(m.values()).sort((a, b) => b.pacotes.length - a.pacotes.length || String(a.saida).localeCompare(String(b.saida))), situacoes: cont('situacao'), ultimos: cont('ultimoTipo') };
  }

  const COLS = [
    ['Remessa', 20, r => r.remessa], ['Base de entrega', 18, r => r.destino], ['Situação', 40, r => r.situacao], ['TURNO do caminhão', 11, r => r.turnoCaminhao], ['Turno é certo?', 11, r => (r.turnoCaminhao ? (r.codigo === 'NO_CGE' ? 'não saiu: turno de quando deveria' : r.turnoCerto ? 'sim' : 'pode ser ' + r.turnosPossiveis) : '')],
    ['Caminhão em que foi (ID viagem)', 20, r => (r.levou ? r.levou.id : '')], ['Rota do caminhão', 20, r => (r.levou ? r.levou.rota : r.rota)], ['Placa', 11, r => (r.levou ? r.levou.placa : '')],
    ['Carga: 1º bipe', 18, r => (r.levou ? r.levou.cargaIni : '')], ['Carga: último bipe', 18, r => (r.levou ? r.levou.cargaFim : '')], ['Saída do CGE', 18, r => (r.levou ? r.levou.saida : '')], ['Fonte da saída', 28, r => (r.levou ? r.levou.saidaFonte : '')],
    ['Chegada no CGE (1º bipe)', 18, r => r.chegadaCGE], ['ONDE SE PERDEU: último bipe no CGE', 30, r => r.ultimoTipo], ['Hora do último bipe no CGE', 18, r => r.ultimoHora], ['Turno do último bipe', 9, r => r.ultimoTurno], ['Saca', 16, r => r.saca],
    ['1º registro fora do CGE', 22, r => r.foraBase], ['Hora fora', 18, r => r.foraHora], ['Como se sabe', 70, r => r.comoSoube],
    ['Deveria ir no (1º aberto da rota)', 20, r => (r.previsto ? r.previsto.id : '')], ['Turno do previsto', 9, r => (r.previsto ? r.previsto.turno : '')], ['Saída do previsto', 18, r => (r.previsto ? r.previsto.saida : '')],
    ['Plano de docas: segmento', 24, r => r.planoSegmento], ['Plano de docas: doca', 16, r => r.planoDoca], ['Plano de docas: janela', 18, r => r.planoJanela], ['Outros caminhões possíveis', 60, r => (r.candidatos || []).filter(c => !r.levou || c.id !== r.levou.id).map(c => c.id + ' ' + c.turno + ' ' + c.saida.slice(5, 16)).join(' | ')], ['Alertas', 60, r => r.alertas]
  ];

  function planilha(ExcelJS, L, info) {
    const wb = new ExcelJS.Workbook(); wb.creator = 'Hub CGE';
    const INK = 'FF1E2A38', RED = 'FFC8102E', F = 'Segoe UI';
    const cab = (ws, linha, tit) => { tit.forEach((t, i) => { const c = ws.getCell(linha, i + 1); c.value = t; c.font = { name: F, bold: true, size: 10, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: INK } }; c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }; }); ws.getRow(linha).height = 30; };
    const poe = (ws, linha, vals, extra) => vals.forEach((v, i) => { const c = ws.getCell(linha, i + 1); c.value = v === undefined || v === null ? '' : v; c.font = Object.assign({ name: F, size: 10 }, extra || {}); c.alignment = { vertical: 'middle' }; });
    const titulo = (ws, linha, t) => { const c = ws.getCell(linha, 1); c.value = t; c.font = { name: F, bold: true, size: 13, color: { argb: RED } }; };
    const R = resumir(L);
    const s = wb.addWorksheet('Por caminhão', { views: [{ showGridLines: false }] });
    [24, 20, 14, 18, 18, 30, 10, 12, 70].forEach((w, i) => { s.getColumn(i + 1).width = w; });
    titulo(s, 1, 'PACOTES SEM BIPE DE CARREGAMENTO: EM QUAL TURNO E CAMINHÃO SAÍRAM' + (info ? ' · ' + info : ''));
    cab(s, 3, ['Turno do caminhão', 'Pacotes', 'Provados', 'Prováveis', 'Sem saída (deveriam ter ido)']);
    let l = 4; R.turnos.forEach(t => { poe(s, l++, [t.turno, t.n, t.provados, t.provaveis, t.semSaida]); });
    if (R.semTurno) poe(s, l++, ['sem turno identificado', R.semTurno]);
    poe(s, l++, ['Total', R.total], { bold: true });
    l += 1; titulo(s, l++, 'CAMINHÕES');
    cab(s, l++, ['ID viagem', 'Rota', 'Turno', 'Carga: 1º bipe', 'Saída do CGE', 'Fonte da saída', 'Pacotes', 'Provados', 'Remessas']);
    R.caminhoes.forEach(c => { poe(s, l++, [c.id, c.rota, c.turno, c.cargaIni, c.saida, c.saidaFonte, c.pacotes.length, c.provados, c.pacotes.join(', ')]); });
    const d = wb.addWorksheet('Pacote a pacote', { views: [{ state: 'frozen', xSplit: 1, ySplit: 1 }] });
    COLS.forEach((c, i) => { d.getColumn(i + 1).width = c[1]; });
    cab(d, 1, COLS.map(c => c[0]));
    L.forEach((r, k) => { poe(d, k + 2, COLS.map(c => c[2](r))); d.getCell(k + 2, 4).font = { name: F, size: 12, bold: true }; d.getCell(k + 2, 3).font = { name: F, size: 10, bold: true, color: { argb: r.codigo === 'PROVA' ? 'FF15803D' : r.codigo === 'NO_CGE' || r.codigo === 'NAO' ? RED : 'FFB45309' } }; });
    d.autoFilter = { from: { row: 1, column: 1 }, to: { row: Math.max(1, L.length + 1), column: COLS.length } };
    return wb;
  }

  return { passagem, rotaDoDestino, analisar, coletar, resumir, planilha, SITUACAO, COLS, turno };
});
