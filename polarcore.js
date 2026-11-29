'use strict';
/* POLAR · PROGRAMAÇÃO IDEAL DO SORTER (lógica pura, sem tela e sem rede). Nada é gravado no JMS nem no sorter.
   Entradas: mapa atual (o que cada saída atende) + demanda (volume por saída do JMS, por hora; e o que está para chegar).
   Regras do usuário: sacas vermelhas agrupadas e verdes agrupadas; saída PAR fica do lado de FORA e ÍMPAR do lado de DENTRO.
   Em cada lado a numeração segue o anel, então "agrupado" = números do mesmo lado em sequência. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(); else root.POLAR = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const EXCECAO = ['208', '888'];
  const txt = v => (v === null || v === undefined ? '' : String(v).trim());
  const nrm = v => txt(v).toUpperCase().replace(/\s+/g, '');
  const num = k => parseInt(k, 10);
  const lado = k => (num(k) % 2 ? 'dentro' : 'fora');
  const soma = a => a.reduce((s, x) => s + x, 0);
  const mediana = a => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  // quatro setores do anel (para equilibrar o trabalho entre as áreas)
  const SETORES = ['Trecho A · 009 a 070', 'Trecho A · 071 a 132', 'Ponta esquerda e Trecho B · 133 a 170', 'Trecho B e ponta direita · 171 a 208 e 001 a 008'];
  const setor = k => { const n = num(k); return n >= 9 && n <= 70 ? 0 : n >= 71 && n <= 132 ? 1 : n >= 133 && n <= 170 ? 2 : 3; };

  /* ---------- sacas obrigatórias ---------- */
  // nome usado no mapa do sorter → nome escrito no comunicado
  const NO_COMUNICADO = { 'BYE -PB': 'PB BYE', 'DC RBR-AC': 'AC RBR', 'DC MOO': 'DC S-MOO-SP', 'DC JPN': 'DC JPN-RO', 'DC CAC': 'DC CAC-PR', 'DC SNS-PE': 'PE SNS', 'DC SBA-BA': 'BA SBA', 'DC MAO-AM': 'AM MAO', 'DC BJE-PI': 'PI BJE', 'DC MGF-PR': 'PR MGF', 'DC SLZ-MA': 'MA SLZ', 'DC SOD-SP': 'DC SOD 02-SP', 'CUV -MG': 'DC CUV', 'MTC -MG': 'DC MTC-MG', 'QDF -MG': 'DC QDF 001', 'TFL -MG': 'DC TFL 001', 'NSR -MG': 'DC NSR-MG', 'DC ITJ 001': 'ITJ-SC', 'DC S-VLANA-SP': 'F DC S-VLANA-SP', 'PI THI': 'PI THE' };
  const chave = v => nrm(v).replace(/\/$/, '');
  const APELIDO = new Map(Object.entries(NO_COMUNICADO).map(([a, b]) => [chave(a), chave(b)]));
  const canon = v => APELIDO.get(chave(v)) || chave(v);
  /** destinos obrigatórios que nenhuma saída do mapa atende (o próprio SC não conta) */
  function obrigatoriasSemSaida(mapa, obrigatorias, proprio) {
    const tem = new Set(); Object.values(mapa.saidas).forEach(s => s.dest.forEach(d => tem.add(canon(d))));
    // nas etiquetas, o SC "SP GRU" sai pela mesma saída do DC GRU-SP
    if (tem.has(canon('DC GRU-SP'))) tem.add(canon('SP GRU'));
    return (obrigatorias || []).filter(o => !tem.has(canon(o)) && canon(o) !== canon(proprio || 'MG CGE'));
  }

  /* ---------- mapa atual ---------- */
  /** snap = foto do plano do sorter {saida:{b:[bases], c:[códigos]}} (ou null); v57 = mapa das etiquetas; redOutlets = {saida:[rotas]}; redRoutes = [[nome,...]] */
  function mapaAtual(snap, v57, redOutlets, redRoutes, obrigatorias) {
    const lista = obrigatorias && obrigatorias.length ? new Set(obrigatorias.map(canon)) : null;
    const rotas = new Set((redRoutes || []).map(r => nrm(r[0])));
    const doSorter = !!(snap && Object.keys(snap).length > 50);
    const fonte = doSorter ? snap : v57;
    const saidas = {};
    for (const k of Object.keys(fonte)) {
      const e = fonte[k], n = String(num(k));
      const dest = (doSorter ? e.b : e.d || []).map(txt).filter(Boolean);
      const codigos = (doSorter ? e.c : e.l || []).map(txt).filter(Boolean);
      if (!dest.length) continue;
      // com a lista do comunicado, quem decide a cor é o destino; sem ela, valem as marcações das etiquetas
      const vermelha = lista ? dest.some(d => lista.has(canon(d))) : !!(redOutlets && redOutlets[n]) || dest.some(d => rotas.has(nrm(d)));
      saidas[n] = { k: n, dest, codigos, cor: vermelha ? 'R' : 'G', excecao: EXCECAO.includes(n) || dest.some(d => /exce|异常/i.test(d)) };
    }
    return { fonte: doSorter ? 'sorter' : 'etiquetas', saidas };
  }
  const nomeGrupo = s => { const vistos = new Set(); return s.dest.filter(d => { const k = nrm(d).replace(/\/$/, ''); if (vistos.has(k)) return false; vistos.add(k); return true; }).map(d => d.replace(/\/$/, '')).sort().join(' + '); };
  /** grupo = conjunto de destinos que uma saída atende hoje; várias saídas podem atender o mesmo grupo */
  function grupos(mapa) {
    const g = new Map();
    for (const s of Object.values(mapa.saidas)) {
      if (s.excecao) continue;
      const id = nomeGrupo(s);
      let x = g.get(id); if (!x) g.set(id, x = { id, dest: new Set(), codigos: new Set(), saidas: [], cor: 'G' });
      s.dest.forEach(d => x.dest.add(d)); s.codigos.forEach(c => x.codigos.add(c)); x.saidas.push(s.k); if (s.cor === 'R') x.cor = 'R';
    }
    g.forEach(x => x.saidas.sort((a, b) => num(a) - num(b)));
    return g;
  }

  /* ---------- demanda de PROCESSAMENTO: volume por saída do JMS, hora a hora ---------- */
  /** leituras = [{dia, hora, regs:[{gridNo, pallCount}]}] → por saída: por dia {total, horas[24]} */
  function demandaPorSaida(leituras) {
    const m = new Map(), dias = new Set();
    for (const l of leituras) {
      for (const r of l.regs || []) {
        const k = String(num(r.gridNo)), v = Number(r.pallCount) || 0; if (k === 'NaN') continue;
        let s = m.get(k); if (!s) m.set(k, s = {});
        const d = s[l.dia] || (s[l.dia] = { total: 0, horas: new Array(24).fill(0) });
        d.total += v; d.horas[l.hora] += v; dias.add(l.dia);
      }
    }
    return { porSaida: m, dias: Array.from(dias).sort() };
  }
  /** demanda de cada grupo: mediana (entre os dias) do total do dia e da hora de pico */
  function demandaProcessamento(G, dem) {
    const out = new Map(); let semGrupo = 0;
    const usadas = new Set();
    for (const g of G.values()) {
      const porDia = [], picos = [], horas = new Array(24).fill(0);
      for (const d of dem.dias) {
        const h = new Array(24).fill(0); let t = 0;
        for (const k of g.saidas) { const s = dem.porSaida.get(k); if (s && s[d]) { t += s[d].total; s[d].horas.forEach((v, i) => { h[i] += v; }); } }
        porDia.push(t); picos.push(Math.max(...h)); h.forEach((v, i) => { horas[i] += v / dem.dias.length; });
      }
      g.saidas.forEach(k => usadas.add(k));
      out.set(g.id, { dia: mediana(porDia), pico: mediana(picos), horas });
    }
    dem.porSaida.forEach((s, k) => { if (!usadas.has(k)) semGrupo += soma(Object.values(s).map(x => x.total)) / Math.max(1, dem.dias.length); });
    return { grupos: out, semGrupo };
  }

  /* ---------- demanda de RECEBIMENTO: destino final dos pacotes que estão para chegar ---------- */
  /** destinos = {nome da base de entrega: quantidade}; planoDocas = {segmento:{base, ant}} */
  function demandaRecebimento(G, destinos, planoDocas) {
    const porNome = new Map(), porCodigo = new Map();
    for (const g of G.values()) { g.dest.forEach(d => { const k = nrm(d).replace(/\/$/, ''); if (!porNome.has(k)) porNome.set(k, g.id); }); g.codigos.forEach(c => { if (!porCodigo.has(c)) porCodigo.set(c, g.id); }); }
    const segDaBase = new Map();
    for (const seg of Object.keys(planoDocas || {})) { const r = planoDocas[seg]; if (!r.base) continue; const k = nrm(r.base); if (!segDaBase.has(k)) segDaBase.set(k, []); segDaBase.get(k).push({ seg, ant: r.ant }); }
    const out = new Map(), sem = {}, como = { nome: 0, segmento: 0, rota: 0, sem: 0 };
    for (const base of Object.keys(destinos || {})) {
      const n = Number(destinos[base]) || 0, k = nrm(base);
      let id = porNome.get(k), via = 'nome';
      if (!id) {
        const segs = segDaBase.get(k) || [];
        const s = segs.find(x => porCodigo.has(x.seg)); if (s) { id = porCodigo.get(s.seg); via = 'segmento'; }
        if (!id) { const a = segs.find(x => x.ant && porNome.has(nrm(x.ant))); if (a) { id = porNome.get(nrm(a.ant)); via = 'rota'; } }
      }
      if (!id) { sem[base] = n; como.sem += n; continue; }
      como[via] += n; out.set(id, (out.get(id) || 0) + n);
    }
    return { grupos: out, sem, como, total: soma(Object.values(como)) };
  }

  /** junta as duas: a quantidade esperada no sorter vem do processamento; a divisão entre destinos segue o critério escolhido.
      peso = quanto da divisão vem do recebimento (0 = só processamento, 1 = só recebimento) */
  function demandaFinal(G, proc, rec, peso) {
    const tp = soma(Array.from(proc.grupos.values()).map(x => x.dia)) || 1;
    const tr = rec ? soma(Array.from(rec.grupos.values())) : 0;
    const p = rec && tr ? Math.max(0, Math.min(1, peso)) : 0;
    const out = new Map();
    for (const id of G.keys()) {
      const a = proc.grupos.get(id) || { dia: 0, pico: 0, horas: [] };
      const partP = a.dia / tp, partR = tr ? (rec.grupos.get(id) || 0) / tr : 0;
      const dia = tp * ((1 - p) * partP + p * partR);
      const fatorPico = a.dia ? a.pico / a.dia : 0.1;
      out.set(id, { dia, pico: dia * fatorPico, processado: a.dia, aReceber: rec ? rec.grupos.get(id) || 0 : 0, horas: a.horas });
    }
    return out;
  }

  /* ---------- quantas saídas cada grupo deve ter ---------- */
  function dhondt(G, D, vagas, maxPorGrupo) {
    const n = new Map(); G.forEach((g, id) => n.set(id, 1));
    let sobra = vagas - G.size;
    while (sobra > 0) {
      let melhor = null, q = -1;
      for (const id of G.keys()) { if (n.get(id) >= maxPorGrupo) continue; const v = (D.get(id).dia) / n.get(id); if (v > q) { q = v; melhor = id; } }
      if (melhor === null) break;
      n.set(melhor, n.get(melhor) + 1); sobra--;
    }
    return n;
  }

  /* ---------- medidas de um arranjo {saida: idGrupo} ---------- */
  function medir(arranjo, G, D) {
    const cont = new Map(); Object.values(arranjo).forEach(id => cont.set(id, (cont.get(id) || 0) + 1));
    const saidas = Object.keys(arranjo).sort((a, b) => num(a) - num(b)).map(k => {
      const id = arranjo[k], d = D.get(id) || { dia: 0, pico: 0 }, c = cont.get(id) || 1;
      return { k, id, cor: G.get(id).cor, lado: lado(k), setor: setor(k), dia: d.dia / c, pico: d.pico / c };
    });
    const cargas = saidas.map(s => s.dia), media = cargas.length ? soma(cargas) / cargas.length : 0;
    const dp = cargas.length ? Math.sqrt(soma(cargas.map(v => (v - media) ** 2)) / cargas.length) : 0;
    const porSetor = [0, 1, 2, 3].map(i => soma(saidas.filter(s => s.setor === i).map(s => s.dia)));
    // blocos de cor: em cada lado, quantas sequências contínuas de vermelhas existem
    let blocos = 0;
    for (const l of ['dentro', 'fora']) { let antes = 'G'; saidas.filter(s => s.lado === l).forEach(s => { if (s.cor === 'R' && antes !== 'R') blocos++; antes = s.cor; }); }
    // vizinhas pesadas: duas saídas do topo (20% mais carregadas) lado a lado no mesmo lado
    const corte = cargas.slice().sort((a, b) => b - a)[Math.floor(cargas.length * 0.2)] || Infinity;
    let vizinhas = 0;
    for (const l of ['dentro', 'fora']) { const f = saidas.filter(s => s.lado === l); for (let i = 1; i < f.length; i++) if (f[i].dia > corte && f[i - 1].dia > corte && num(f[i].k) - num(f[i - 1].k) === 2) vizinhas++; }
    return { saidas, maior: Math.max(0, ...cargas), maiorPico: Math.max(0, ...saidas.map(s => s.pico)), media, desvio: media ? dp / media : 0, porSetor, equilibrio: Math.max(...porSetor) ? Math.min(...porSetor) / Math.max(...porSetor) : 1, blocosVermelhos: blocos, vizinhasPesadas: vizinhas, vermelhas: saidas.filter(s => s.cor === 'R').length };
  }

  /* ---------- programação 1: AJUSTE MÍNIMO (poucas trocas, sem mexer nas cores) ---------- */
  function ajustar(atual, G, D, o) {
    const arranjo = Object.assign({}, atual), cont = new Map(); Object.values(arranjo).forEach(id => cont.set(id, (cont.get(id) || 0) + 1));
    const trocas = [];
    while (trocas.length < o.maxTrocas) {
      const carga = id => D.get(id).dia / cont.get(id);
      const recebem = Array.from(cont.keys()).filter(id => cont.get(id) < o.maxPorGrupo).sort((a, b) => carga(b) - carga(a));
      let feito = null;
      for (const r of recebem.slice(0, 12)) {
        // só cede quem tem 2+ saídas e é da MESMA cor: assim o agrupamento de cores não muda
        const doa = Array.from(cont.keys()).filter(id => id !== r && cont.get(id) >= 2 && G.get(id).cor === G.get(r).cor).sort((a, b) => D.get(a).dia / (cont.get(a) - 1) - D.get(b).dia / (cont.get(b) - 1))[0];
        if (!doa) continue;
        const depois = D.get(doa).dia / (cont.get(doa) - 1);
        if (depois > carga(r) * (1 - o.ganhoMinimo)) continue;
        const alvo = Object.keys(arranjo).filter(k => arranjo[k] === doa).sort((a, b) => num(b) - num(a))[0];
        feito = { saida: alvo, sai: doa, entra: r, antes: carga(r), depois: D.get(r).dia / (cont.get(r) + 1) };
        break;
      }
      if (!feito) break;
      arranjo[feito.saida] = feito.entra; cont.set(feito.sai, cont.get(feito.sai) - 1); cont.set(feito.entra, cont.get(feito.entra) + 1); trocas.push(feito);
    }
    return { arranjo, motivos: trocas };
  }

  /* ---------- programação 2: IDEAL (redistribui as saídas respeitando cores agrupadas) ---------- */
  function idealizar(atual, G, D, o) {
    const vagas = Object.keys(atual).sort((a, b) => num(a) - num(b));
    const n = dhondt(G, D, vagas.length, o.maxPorGrupo);
    const unidades = cor => { const u = []; G.forEach((g, id) => { if (g.cor !== cor) return; for (let i = 0; i < n.get(id); i++) u.push({ id, carga: D.get(id).dia / n.get(id) }); }); return u.sort((a, b) => b.carga - a.carga || a.id.localeCompare(b.id)); };
    const verm = unidades('R'), verdes = unidades('G');
    const prefer = o.ladoVermelhas === 'fora' ? 'fora' : 'dentro';
    const doLado = l => vagas.filter(k => lado(k) === l);
    const principal = doLado(prefer), outro = doLado(prefer === 'dentro' ? 'fora' : 'dentro');
    // bloco vermelho: sequência contínua no lado preferido que reaproveita mais saídas que já são vermelhas
    const quanto = Math.min(verm.length, principal.length);
    let melhorIni = 0, melhorPts = -1;
    for (let i = 0; i + quanto <= principal.length; i++) {
      const pts = principal.slice(i, i + quanto).reduce((s, k) => s + (G.get(atual[k]).cor === 'R' ? 1 : 0), 0);
      if (pts > melhorPts) { melhorPts = pts; melhorIni = i; }
    }
    let blocoR = principal.slice(melhorIni, melhorIni + quanto);
    if (verm.length > blocoR.length) blocoR = blocoR.concat(outro.slice(0, verm.length - blocoR.length));
    const emR = new Set(blocoR), blocoG = vagas.filter(k => !emR.has(k));
    const arranjo = {}, cargaSetor = [0, 0, 0, 0];
    const alvoMedio = soma(verm.concat(verdes).map(u => u.carga)) / 4 || 1;
    function distribuir(unid, livres) {
      const resto = new Set(livres);
      for (const u of unid) {
        let melhor = null, nota = Infinity;
        for (const k of resto) {
          const viz = [String(num(k) - 2), String(num(k) + 2)].reduce((s, v) => s + (arranjo[v] ? D.get(arranjo[v]).dia / n.get(arranjo[v]) : 0), 0);
          const mesma = atual[k] === u.id ? o.apegoAtual : 0;
          const v = cargaSetor[setor(k)] / alvoMedio + viz / alvoMedio * 4 - mesma;
          if (v < nota - 1e-12) { nota = v; melhor = k; }
        }
        if (melhor === null) break;
        arranjo[melhor] = u.id; resto.delete(melhor); cargaSetor[setor(melhor)] += u.carga;
      }
    }
    distribuir(verm, blocoR); distribuir(verdes, blocoG);
    vagas.forEach(k => { if (!arranjo[k]) arranjo[k] = atual[k]; });
    return { arranjo, blocoVermelho: blocoR, quantidades: n };
  }

  /** monta a programação completa. o = { modo: 'ajuste'|'ideal', maxTrocas, ganhoMinimo, maxPorGrupo, ladoVermelhas, apegoAtual } */
  function programar(mapa, G, D, o) {
    o = Object.assign({ modo: 'ajuste', maxTrocas: 10, ganhoMinimo: 0.1, maxPorGrupo: 4, ladoVermelhas: 'dentro', apegoAtual: 0.35 }, o);
    const atual = {}; G.forEach((g, id) => g.saidas.forEach(k => { atual[k] = id; }));
    const maxAtual = Math.max(1, ...Array.from(G.values()).map(g => g.saidas.length));
    o.maxPorGrupo = Math.max(o.maxPorGrupo, maxAtual);
    // para repartir as saídas pesam as duas coisas: o total do dia E a hora de pico (só o total deixava o pico dobrar numa saída)
    const media = f => soma(Array.from(D.values()).map(f)) / Math.max(1, D.size) || 1, md = media(d => d.dia), mp = media(d => d.pico);
    const peso = new Map(Array.from(D.entries()).map(([id, d]) => [id, { dia: md * (d.dia / md + d.pico / mp) / 2 }]));
    const r = o.modo === 'ideal' ? idealizar(atual, G, peso, o) : ajustar(atual, G, peso, o);
    const antes = medir(atual, G, D), depois = medir(r.arranjo, G, D);
    const trocas = Object.keys(atual).filter(k => atual[k] !== r.arranjo[k]).sort((a, b) => num(a) - num(b)).map(k => {
      const s = depois.saidas.find(x => x.k === k), a = antes.saidas.find(x => x.k === k);
      return { saida: k, lado: lado(k), sai: atual[k], entra: r.arranjo[k], corAntes: G.get(atual[k]).cor, corDepois: G.get(r.arranjo[k]).cor, cargaAntes: a.dia, cargaDepois: s.dia };
    });
    const porGrupo = Array.from(G.values()).map(g => {
      const novas = Object.keys(r.arranjo).filter(k => r.arranjo[k] === g.id).sort((a, b) => num(a) - num(b)), d = D.get(g.id);
      return { id: g.id, cor: g.cor, dia: d.dia, pico: d.pico, processado: d.processado, aReceber: d.aReceber, antes: g.saidas, depois: novas, cargaAntes: d.dia / g.saidas.length, cargaDepois: novas.length ? d.dia / novas.length : d.dia };
    }).sort((a, b) => b.dia - a.dia);
    return { opcoes: o, atual, arranjo: r.arranjo, antes, depois, trocas, motivos: r.motivos || [], porGrupo };
  }

  return { EXCECAO, SETORES, canon, obrigatoriasSemSaida, nrm, lado, setor, nomeGrupo, mapaAtual, grupos, demandaPorSaida, demandaProcessamento, demandaRecebimento, demandaFinal, dhondt, medir, programar };
});
