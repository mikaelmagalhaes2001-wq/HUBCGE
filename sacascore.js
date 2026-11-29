'use strict';
/* UTILIZAÇÃO DE SACAS (lógica pura). Mesmas regras da planilha SACAS.xlsx:
   obrigatória = destino de desembalagem está na lista de unidades obrigatórias · chip = "Chip No." preenchido
   % chip = obrigatórias com chip ÷ obrigatórias · rafia = o restante · meta 95% · saca pequena = até 8 itens
   turno: T1 06–14, T2 14–22, T3 22–06 · dia = data do ensacamento.
   Regra (documento "processo_utilizacao_sacas_chip" + planilha de exemplo, 27/11/2026): todas as sacas do dia, de entrada
   e de saída; Chip No. vazio = ráfia; autorizada = destino escrito EXATAMENTE como na lista; % = chip ÷ total das autorizadas.
   A LISTA da utilização é a da planilha "SCs e Dcs Autorizados" (aba FATO_SCs, enviada em 27/11/2026): 91 unidades
   (DC NSR 001-MG vem repetida), grafia exata. Com ela: 26/11 = 218/1 = 99,54% e 10/11 = 211/9 = 95,91%.
   Fonte: JMS "Estatística de Criação Recorrente de Eco Bag" (aba Detalhes). */
(function (root) {
  const META = 0.95, PEQUENA = 8;
  const OBRIGATORIAS = ('SP BRE;MG CGE;BA FEC;PE JGS;PR SJS;RJ SJM;CE FOR;SN RAO;SP GRU;SC BNU;PA ANA;PI THE;RS NSR;MT CGB;GO GYN;DF BSB;RO PVH;SE AJU;BA VDC;PA STM;PA MRB;TO PMW;MS CGR;SP RBP;ES SRR;DC GRU-SP;DC JDF-MG;DC BAU-SP;DC NOD-SP;F DC S-VLANA;SC BLU;DC JND 02-SP;F DC S-BRFD-SP;MA SLZ;PE SNS;MG CHV;ITJ -SC;DC LDB-PR;DC SJP-SP;DC NSR 001-MG;DC QDF 001;DC MTC-MG;DC TFL 001;DC CUV;DC VAG 001;DC PPY-MG;DC UBA-MG;DC CDG-RJ;DC EXT-MG;AM MAO;BA SBA;DC SOD 02-SP;PA SHEIN-GRU-SP;FRC-SP;VRG-SP;COT-SP;DC S-MOO 02-SP;F DC S-BRAS-SP;DC S-MOO-SP;DC PNS 001;DC XAP-SC;DC MCZ-AL;DC S-BRAS 02-SP;DC PFB-RS;DC CXJ01;DC GPB-PR;DC CAC-PR;DC RIA-RS;DC NHG-RS;DC SSZ-SP;DC MVF-RN;DC AGB-MT;DC JUI-MT;DC CCM-SC;DC TBT-SP;DC GVR 001;DC PEL-RS;DC SQR-RJ;DC JPN-RO;DC STN-MA;DC CPO-RS;CDC -ES;F S-CENTRO-SP;DC SBN-SP;PA RIO 02-RJ;PA RIO-RJ;PR MGF;RN NAT;PB BYE;PI BJE;AC RBR').split(';');
  // comunicado "sacas vermelhas com chip" (grafia do sistema): decide a cor no Sorter·Polar e a necessidade no Estoque
  const COMUNICADO = 'RS NSR;SC BNU;SC BLU;PR SJS;PR MGF;RJ SJM;ES SRR;SN RAO;MG CGE;MG CHV;SP BRE;SP GRU;BA FEC;SE AJU;BA VDC;BA SBA;PI THE;CE FOR;PE JGS;PE SNS;MA SLZ;RN NAT;PB BYE;PI BJE;RO PVH;MS CGR;MT CGB;GO GYN;PA MRB;PA ANA;PA STM;DF BSB;TO PMW;AM MAO;AC RBR;SP RBP;PA SHEIN-GRU-SP;FRC-SP;VRG-SP;COT-SP;DC S-MOO 02-SP;F DC S-BRAS-SP;DC S-MOO-SP;DC PNS 001;DC XAP-SC;DC NAT-RN;DC MCZ-AL;DC S-BRAS 02-SP;DC PFB-RS;DC CXJ01;DC GPB-PR;DC CAC-PR;DC RIA-RS;DC NHG-RS;DC SSZ-SP;DC MVF-RN;DC AGB-MT;DC JUI-MT;DC CCM-SC;DC TBT-SP;DC GVR 001;DC PEL-RS;DC SQR-RJ;DC JPN-RO;DC STN-MA;DC CPO-RS;CDC -ES;ITJ-SC;DC LDB-PR;DC NOD-SP;F DC S-VLANA-SP;DC JND 02-SP;DC SOD 02-SP;DC S-BRFD-SP;F S-CENTRO-SP;DC SBN-SP;DC GRU-SP;DC BAU-SP;DC SJP-SP;EXT -MG;DC JDF-MG;DC QDF 001;DC MTC-MG;DC TFL 001;DC CUV;DC VAG 001;DC PPY-MG;DC UBA-MG;DC CDG-RJ;PA RIO 02-RJ;PA RI-RJ;DC NSR-MG'.split(';');
  const txt = v => (v === null || v === undefined ? '' : String(v).trim());
  // REGRA DO PROCESSO: correspondência EXATA do destino (sem aparar espaços, sem ignorar maiúsculas, sem apelidos)
  const norm = s => (s === null || s === undefined ? '' : String(s));   // como o TRIM + CONT.SE da planilha (não mexe em espaços do meio)
  const lerLista = t => Array.from(new Set(String(t || '').split(/[;\n\r\t,]+/).map(x => x.trim()).filter(Boolean)));
  const turnoDe = h => (h >= 6 && h < 14 ? 'T1' : h >= 14 && h < 22 ? 'T2' : 'T3');

  const portaDe = v => { const t = txt(v); return /进港|entrada|chegada/i.test(t) ? 'Entrada' : /出港|sa[ií]da|partida/i.test(t) ? 'Saída' : ''; };
  /** registro do JMS -> linha compacta (null se não der para ler a data) */
  function linha(r, obrig) {
    const q = txt(r.scanDateTime), m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}):(\d{2})/.exec(q); if (!m) return null;
    const dest = norm(r.openSiteName), h = +m[2];
    return { dia: m[1], h, hm: m[2] + ':' + m[3], turno: turnoDe(h), dest, itens: Number(r.packageQty) || 0, chip: norm(r.chipNo) !== '', rfid: norm(r.chipNo), eco: txt(r.isLoopPag).toUpperCase() === 'Y', obrig: obrig.has(norm(dest)), saca: txt(r.packageCode), porta: portaDe(r.portName) };
  }

  const novo = () => ({ ob: 0, ch: 0, rp: 0 });
  const soma = (a, l) => { a.ob++; if (l.chip) a.ch++; else if (l.itens <= PEQUENA) a.rp++; return a; };
  const pct = a => (a && a.ob ? a.ch / a.ob : null);
  const de = l => l.reduce(soma, novo());
  const fecha = a => Object.assign(a, { pct: pct(a), rafia: a.ob - a.ch });
  const grupo = (l, f) => { const m = new Map(); for (const x of l) { const k = f(x); let g = m.get(k); if (!g) m.set(k, g = []); g.push(x); } return m; };
  const porTurno = l => { const o = {}; ['T1', 'T2', 'T3'].forEach(t => { o[t] = fecha(de(l.filter(x => x.turno === t))); }); return o; };
  const ofensores = (l, n) => Array.from(grupo(l, x => x.dest).entries()).map(([dest, it]) => Object.assign({ dest }, fecha(de(it)))).sort((a, b) => a.pct - b.pct || b.rafia - a.rafia || a.dest.localeCompare(b.dest)).slice(0, n || 10);
  const horasDe = l => { const g = grupo(l, x => x.h); return Array.from({ length: 24 }, (_, h) => Object.assign({ h, turno: turnoDe(h) }, fecha(de(g.get(h) || [])))); };

  /** linhas = todas as sacas lidas; f = { ini, fim, turno: 'Todos'|'T1'.., dia, meta } */
  function analisar(linhas, f) {
    const meta = f.meta || META, turno = f.turno && f.turno !== 'Todos' ? f.turno : '';
    const noPeriodo = linhas.filter(l => l.dia >= f.ini && l.dia <= f.fim);
    const obP = noPeriodo.filter(l => l.obrig), ob = turno ? obP.filter(l => l.turno === turno) : obP;
    const dias = Array.from(grupo(noPeriodo, l => l.dia).keys()).sort().map(d => {
      const todos = obP.filter(l => l.dia === d), meus = turno ? todos.filter(l => l.turno === turno) : todos;
      const geral = noPeriodo.filter(l => l.dia === d && (!turno || l.turno === turno));
      return Object.assign({ dia: d, turnos: porTurno(todos), horas: horasDe(meus), sacas: geral.length, eco: geral.filter(l => l.eco).length, itens: geral.reduce((s, l) => s + l.itens, 0) }, fecha(de(meus)));
    });
    const total = fecha(de(ob)), comDado = dias.filter(d => d.pct !== null), ord = comDado.slice().sort((a, b) => b.pct - a.pct || a.dia.localeCompare(b.dia));
    const horas = horasDe(ob);
    const porOfensor = ofensores(ob, 10);
    const geral = turno ? noPeriodo.filter(l => l.turno === turno) : noPeriodo;
    // dia selecionado (a planilha não aplica o filtro de turno no quadro do dia)
    const dia = f.dia && f.dia >= f.ini && f.dia <= f.fim ? f.dia : (comDado.length ? comDado[comDado.length - 1].dia : f.fim);
    const doDia = obP.filter(l => l.dia === dia), hd = horasDe(doDia), rafias = doDia.filter(l => !l.chip).sort((a, b) => b.hm.localeCompare(a.hm));
    return {
      meta, turno: turno || 'Todos', ini: f.ini, fim: f.fim,
      total, turnos: porTurno(obP), dias, diasNaMeta: comDado.filter(d => d.pct >= meta).length, diasComDado: comDado.length,
      melhor: ord[0] || null, pior: ord.length ? ord[ord.length - 1] : null, ofensor: porOfensor[0] || null, horas,
      horasAbaixo: horas.filter(h => h.pct !== null && h.pct < meta).length, horasComDado: horas.filter(h => h.pct !== null).length,
      pequenasPct: total.rafia ? total.rp / total.rafia : null,
      ofensores: porOfensor, ofensoresTurno: { T1: ofensores(obP.filter(l => l.turno === 'T1'), 10), T2: ofensores(obP.filter(l => l.turno === 'T2'), 10), T3: ofensores(obP.filter(l => l.turno === 'T3'), 10) },
      // volume geral (todas as sacas, obrigatórias ou não): o "Total de pacotes construídos" da tela
      volume: { sacas: geral.length, eco: geral.filter(l => l.eco).length, obrig: ob.length, itens: geral.reduce((s, l) => s + l.itens, 0) },
      doDia: { dia, total: fecha(de(doDia)), turnos: porTurno(doDia), horas: hd, horasAbaixo: hd.filter(h => h.pct !== null && h.pct < meta).length, horasComDado: hd.filter(h => h.pct !== null).length,
        rafias, pequenasPct: rafias.length ? rafias.filter(l => l.itens <= PEQUENA).length / rafias.length : null, destinos: ofensores(doDia, 8), sacas: noPeriodo.filter(l => l.dia === dia).length }
    };
  }

  // ---------- ao vivo ----------
  // guarda compacta (o dia tem ~7 mil sacas e é regravado a cada leitura)
  const compactar = linhas => linhas.map(l => [l.hm, l.dest, l.itens, (l.chip ? 1 : 0) + (l.eco ? 2 : 0) + (l.porta === 'Saída' ? 4 : 0) + (l.porta === 'Entrada' ? 8 : 0), l.saca]);
  function expandir(dia, comp, obrig) {
    return (comp || []).map(c => { const h = +c[0].slice(0, 2); return { dia, h, hm: c[0], turno: turnoDe(h), dest: c[1], itens: c[2], chip: !!(c[3] & 1), eco: !!(c[3] & 2), obrig: obrig.has(norm(c[1])), saca: c[4], porta: c[3] & 4 ? 'Saída' : c[3] & 8 ? 'Entrada' : '' }; });
  }
  /** o que apareceu desde a leitura anterior (ids = Set das sacas já vistas; vazio na primeira leitura = nada é "novo") */
  function novidades(ids, linhas) {
    if (!ids || !ids.size) return { novas: [], rafias: [] };
    const novas = linhas.filter(l => !ids.has(l.saca)).sort((a, b) => b.hm.localeCompare(a.hm));
    return { novas, rafias: novas.filter(l => l.obrig && !l.chip) };
  }
  /** folga: quantas ráfias a mais cabem sem sair da meta; falta: quantas sacas seguidas com chip para voltar à meta */
  function margem(ob, ch, meta) {
    const m = meta || META;
    if (!ob) return { na: null, folga: 0, falta: 0 };
    if (ch / ob >= m - 1e-12) return { na: true, folga: Math.floor(ch / m - ob + 1e-9), falta: 0 };
    return { na: false, folga: 0, falta: Math.ceil((m * ob - ch) / (1 - m) - 1e-9) };
  }

  // ---------- dados completos ----------
  const FAIXAS_TAM = [['1 a 8 (pequena)', 1, 8], ['9 a 20', 9, 20], ['21 a 40', 21, 40], ['41 ou mais', 41, Infinity]];
  /** linhas já filtradas pelo período e turno */
  function completo(linhas) {
    const ob = linhas.filter(l => l.obrig);
    const destinos = Array.from(grupo(linhas, l => l.dest).entries()).map(([dest, it]) => {
      const o = it.filter(l => l.obrig), a = fecha(de(o)), dias = new Set(o.filter(l => !l.chip).map(l => l.dia));
      return { dest, obrig: o.length > 0, sacas: it.length, eco: it.filter(l => l.eco).length, itens: it.reduce((s, l) => s + l.itens, 0), ob: a.ob, ch: a.ch, rafia: a.rafia, rp: a.rp, pct: a.pct, turnos: porTurno(o), diasComRafia: dias.size, ultima: it.reduce((m, l) => (l.dia + ' ' + l.hm > m ? l.dia + ' ' + l.hm : m), '') };
    });
    const parte = (nome, it) => { const o = it.filter(l => l.obrig); return Object.assign({ nome, sacas: it.length, eco: it.filter(l => l.eco).length, itens: it.reduce((s, l) => s + l.itens, 0) }, fecha(de(o))); };
    return {
      destinos,
      portas: ['Entrada', 'Saída', ''].map(p => parte(p || 'Não informado', linhas.filter(l => (l.porta || '') === p))).filter(p => p.sacas),
      tamanhos: FAIXAS_TAM.map(f => parte(f[0], linhas.filter(l => l.itens >= f[1] && l.itens <= f[2]))),
      itensPorSaca: linhas.length ? linhas.reduce((s, l) => s + l.itens, 0) / linhas.length : null,
      obrigatorias: ob.length
    };
  }

  const API = { completo, META, PEQUENA, OBRIGATORIAS, COMUNICADO, lerLista, norm, turnoDe, linha, analisar, compactar, expandir, novidades, margem };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.SACAS = API;
})(typeof self !== 'undefined' ? self : this);
