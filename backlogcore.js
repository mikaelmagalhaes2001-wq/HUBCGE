'use strict';
/* Backlog por virada de turno (lógica pura). Reconstrói, para cada virada, o que estava pendente NAQUELE horário, pelos horários dos bipes:
   RECEBIMENTO   veículo com destino na base já tinha chegado (há até 24h) e o pacote carregado na origem ainda não tinha bipe de descarga;
   PROCESSAMENTO recebido, sem carga e sem prova de processamento (saca) até a virada. Volume solto, que não vai para saca, fica aqui até carregar;
   EXPEDIÇÃO     processado (em saca: esteira ou "inserida em lote") e ainda sem bipe de carga.
   Em processamento e expedição entra só o que foi recebido nas 48h anteriores à virada, para uma virada poder ser comparada com a outra. */
(function (root) {
  const PX = typeof module !== 'undefined' && module.exports ? require('./saida/pisocore.js') : root.PISOX;
  const H = 3600000, MIN = 60000, JANELA_H = 48, CHEGADA_H = 24, FOLGA = 5 * MIN;
  const W = PX.W;
  const chave = s => String(s || '').toUpperCase().replace(/[\s\-]+/g, '');
  const pad = n => (n < 10 ? '0' : '') + n;
  const rotulo = t => { const d = new Date(t); return pad(d.getUTCDate()) + '/' + pad(d.getUTCMonth() + 1) + ' ' + pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()); };

  // turnos: [{nome, inicio:'HH:MM'}]. Cada início de turno é uma virada; quem encerra é o turno anterior.
  function cortes(turnos, agora, n) {
    const l = turnos.map(t => { const [h, m] = String(t.inicio).split(':').map(Number); return { nome: t.nome, min: (h || 0) * 60 + (m || 0) }; }).sort((a, b) => a.min - b.min);
    const hoje = Math.floor(agora / (24 * H)) * 24 * H, todos = [];
    for (let d = -Math.ceil(n / l.length) - 2; d <= 0; d++) l.forEach((t, i) => { const q = hoje + d * 24 * H + t.min * MIN; if (q <= agora) todos.push({ t: q, entra: t.nome, sai: l[(i - 1 + l.length) % l.length].nome }); });
    todos.sort((a, b) => a.t - b.t);
    return todos.slice(-n).map((c, i, a) => Object.assign(c, { anterior: i ? a[i - 1].t : (todos[todos.indexOf(c) - 1] || {}).t || c.t - 8 * H, rotulo: rotulo(c.t) }));
  }

  const carregadoAte = (P, b, desde, ate) => { const s = P.sai.get(b); return s !== undefined && s >= desde - FOLGA && s <= ate; };

  // quem precisa ter o horário de processamento consultado: está no saldo de pelo menos uma das fotos
  function candidatos(P, proc, fotos, tol) {
    const folgaT = tol || 0;
    const out = [];
    P.rec.forEach((r, b) => {
      const p = proc.get(b); if (p && p.rec === r.t && (p.t !== null || !fotos.some(c => c > p.em + folgaT))) return;
      if (fotos.some(c => r.t <= c && c - r.t <= JANELA_H * H && !carregadoAte(P, b, r.t, c))) out.push(b);
    });
    return out.sort((a, b) => P.rec.get(b).t - P.rec.get(a).t);
  }

  // processamento pela esteira: o PRIMEIRO bipe com saca na base depois do recebimento. Devolve quem continua sem horário.
  function aplicarEsteira(P, proc, bills, regs, agora) {
    const t1 = new Map();
    for (const x of regs) {
      if (chave(x.networkName) !== chave(P.base) || !/^BR/i.test(String(x.packageNo || '').trim())) continue;
      const t = W(x.scanTime), r = P.rec.get(x.waybillNo); if (t === null || !r || t < r.t - FOLGA) continue;
      if (!t1.has(x.waybillNo) || t < t1.get(x.waybillNo)) t1.set(x.waybillNo, t);
    }
    return bills.filter(b => { const r = P.rec.get(b); if (!r) return false; if (!t1.has(b)) return true; proc.set(b, { t: t1.get(b), rec: r.t, em: agora }); return false; });
  }
  // histórico filtrado em "inserida em lote": quem não aparece fica marcado como sem processamento até agora
  function aplicarHistorico(P, proc, bills, regs, agora) {
    const t1 = new Map();
    for (const x of regs) {
      if (String(x.inputDept || '').trim() !== P.base || !/inserida em lote|建包/i.test(x.scanType || '')) continue;
      const t = W(x.scanDate), r = P.rec.get(x.billNo); if (t === null || !r || t < r.t - FOLGA) continue;
      if (!t1.has(x.billNo) || t < t1.get(x.billNo)) t1.set(x.billNo, t);
    }
    for (const b of bills) { const r = P.rec.get(b); if (r) proc.set(b, { t: t1.has(b) ? t1.get(b) : null, rec: r.t, em: agora }); }
  }

  const rota = (P, destino) => { const r = PX.rotaDe(P, destino); return r ? r.proxima : (PX.segmentoDe(destino).ant || 'ROTA NÃO IDENTIFICADA'); };
  const soma = (m, k, campo, n) => { let g = m.get(k); if (!g) m.set(k, g = { chave: k, recebimento: 0, processamento: 0, expedicao: 0, aClassificar: 0 }); g[campo] += n || 1; };

  // foto do backlog no instante c. chegadas: Map viagem -> {chegouEm, destinoBase:boolean, linha, origem}
  function foto(P, proc, chegadas, c, anterior, tol) {
    const folgaT = tol || 0;
    const F = { t: c, recebimento: 0, processamento: 0, expedicao: 0, aClassificar: 0, herdado: { recebimento: 0, processamento: 0, expedicao: 0, aClassificar: 0 },
      semBipeAteAgora: 0, viagens: [], rotas: new Map(), idade: [0, 0, 0, 0], itens: { recebimento: [], processamento: [], expedicao: [], aClassificar: [] } };
    chegadas.forEach((v, id) => {
      if (!v.destinoBase || v.chegouEm === null || v.chegouEm === undefined || v.chegouEm > c || c - v.chegouEm > CHEGADA_H * H) return;
      const lista = P.orig.get(id); if (!lista) return;
      let n = 0, nunca = 0;
      for (const x of lista) {
        const b = x[0], r = P.rec.get(b);
        if (r && r.t <= c) continue;                               // já recebido na virada
        if (carregadoAte(P, b, v.chegouEm, c)) continue;           // saiu sem bipe de descarga: não está esperando
        n++; if (!r) nunca++; F.itens.recebimento.push(b); soma(F.rotas, rota(P, x[1]), 'recebimento');
      }
      if (!n) return;
      F.recebimento += n; F.semBipeAteAgora += nunca; if (v.chegouEm < anterior) F.herdado.recebimento += n;
      F.viagens.push({ id, linha: v.linha || '', origem: v.origem || '', chegouEm: v.chegouEm, pendente: n, nuncaBipado: nunca, total: lista.length });
    });
    P.rec.forEach((r, b) => {
      if (r.t > c || c - r.t > JANELA_H * H || carregadoAte(P, b, r.t, c)) return;
      const p = proc.get(b); let k;
      if (p && p.rec === r.t && p.t !== null && p.t <= c) k = 'expedicao';
      else if (p && p.rec === r.t && (p.t !== null || p.em >= c - folgaT)) k = 'processamento';   // sem processamento: só vale se a consulta foi feita depois da virada
      else k = 'aClassificar';
      F[k]++; F.itens[k].push(b); if (r.t < anterior) F.herdado[k]++;
      soma(F.rotas, rota(P, r.d), k);
      if (k !== 'aClassificar') { const h = (c - r.t) / H; F.idade[h <= 8 ? 0 : h <= 16 ? 1 : h <= 24 ? 2 : 3]++; }
    });
    F.total = F.recebimento + F.processamento + F.expedicao + F.aClassificar;
    F.viagens.sort((a, b) => b.pendente - a.pendente);
    F.rotas = Array.from(F.rotas.values()).map(g => Object.assign(g, { total: g.recebimento + g.processamento + g.expedicao + g.aClassificar })).sort((a, b) => b.total - a.total);
    return F;
  }

  // o que aconteceu até o instante seguinte com o backlog de uma foto
  function passagem(P, proc, A, c2) {
    const feito = (b, k) => {
      const r = P.rec.get(b);
      if (k === 'recebimento') return (r && r.t <= c2) || carregadoAte(P, b, A.t - CHEGADA_H * H, c2);
      if (r && carregadoAte(P, b, r.t, c2)) return true;
      if (k === 'expedicao') return false;
      const p = proc.get(b); return !!(p && r && p.rec === r.t && p.t !== null && p.t <= c2);
    };
    const out = {};
    ['recebimento', 'processamento', 'expedicao'].forEach(k => { let ok = 0; for (const b of A.itens[k]) if (feito(b, k)) ok++; out[k] = { tinha: A.itens[k].length, resolvido: ok, ficou: A.itens[k].length - ok }; });
    return out;
  }

  // as filas em vários instantes de uma vez (uma só passada pelos pacotes): é o "hoje, hora a hora"
  function serie(P, proc, chegadas, instantes, tol) {
    const folgaT = tol || 0, N = instantes.length, S = instantes.map(t => ({ t, recebimento: 0, processamento: 0, expedicao: 0, aClassificar: 0 }));
    chegadas.forEach((v, id) => {
      if (!v.destinoBase || v.chegouEm === null || v.chegouEm === undefined) return;
      const lista = P.orig.get(id); if (!lista) return;
      for (const x of lista) {
        const b = x[0], r = P.rec.get(b), s = P.sai.get(b);
        for (let i = 0; i < N; i++) {
          const c = instantes[i]; if (v.chegouEm > c || c - v.chegouEm > CHEGADA_H * H) continue;
          if (r && r.t <= c) continue; if (s !== undefined && s >= v.chegouEm - FOLGA && s <= c) continue;
          S[i].recebimento++;
        }
      }
    });
    P.rec.forEach((r, b) => {
      const s = P.sai.get(b), p = proc.get(b), meu = p && p.rec === r.t ? p : null;
      for (let i = 0; i < N; i++) {
        const c = instantes[i]; if (r.t > c || c - r.t > JANELA_H * H) continue;
        if (s !== undefined && s >= r.t - FOLGA && s <= c) continue;
        if (meu && meu.t !== null && meu.t <= c) S[i].expedicao++;
        else if (meu && (meu.t !== null || meu.em >= c - folgaT)) S[i].processamento++;
        else S[i].aClassificar++;
      }
    });
    S.forEach(x => { x.total = x.recebimento + x.processamento + x.expedicao + x.aClassificar; });
    return S;
  }
  // o que entrou (bipe de descarga) e o que saiu (bipe de carga) em cada hora, direto dos bipes
  function fluxo(P, de, ate) {
    const horas = Math.max(1, Math.ceil((ate - de) / H)), F = Array.from({ length: horas }, (_, i) => ({ t: de + i * H, recebidos: 0, expedidos: 0 }));
    P.rec.forEach(r => { if (r.t >= de && r.t <= ate) F[Math.min(horas - 1, Math.floor((r.t - de) / H))].recebidos++; });
    P.sai.forEach(t => { if (t >= de && t <= ate) F[Math.min(horas - 1, Math.floor((t - de) / H))].expedidos++; });
    return F;
  }

  // instantes em que a situação de cada pacote precisa ser conhecida: as viradas, agora e cada hora de hoje
  const instantesDe = (turnos, t, n) => { const l = marcosDe(turnos, t, n).map(m => m.t); for (let c = Math.floor(t / (24 * H)) * 24 * H; c < t; c += H) l.push(c); return l; };
  const marcosDe = (turnos, t, n) => { const c = cortes(turnos, t, n); return c.concat([{ t, rotulo: rotulo(t), agora: true, anterior: c.length ? c[c.length - 1].t : t - 8 * H }]); };
  /** Monta o resultado que a tela mostra. t = instante da leitura dos bipes (é até ali que o número vale). */
  function montar(P, proc, chegadas, o) {
    const marcos = marcosDe(o.turnos, o.t, o.n), tol = o.tol || 0;
    const fotos = marcos.map(m => Object.assign(foto(P, proc, chegadas, m.t, m.anterior, m.agora ? tol : 0), { marco: m }));
    const linhas = fotos.map((f, i) => ({ marco: f.marco, recebimento: f.recebimento, processamento: f.processamento, expedicao: f.expedicao, aClassificar: f.aClassificar, total: f.total,
      herdado: f.herdado, semBipeAteAgora: f.semBipeAteAgora, idade: f.idade, viagens: f.viagens.slice(0, 40), rotas: f.rotas.slice(0, 60),
      passagem: i + 1 < fotos.length ? passagem(P, proc, f, fotos[i + 1].t) : null }));
    // HOJE (o dia ainda aberto): das 00:00 até a leitura
    const zero = Math.floor(o.t / (24 * H)) * 24 * H, instantes = [];
    for (let c = zero; c < o.t; c += H) instantes.push(c);
    instantes.push(o.t);
    const horas = serie(P, proc, chegadas, instantes, tol), flx = fluxo(P, zero, o.t);
    const hoje = { de: zero, ate: o.t, horas, fluxo: flx, recebidos: flx.reduce((a, x) => a + x.recebidos, 0), expedidos: flx.reduce((a, x) => a + x.expedidos, 0) };
    return { quando: o.t, linhas, hoje, turnos: o.turnos, falhas: (o.falhas || []).slice(0, 40), nFalhas: (o.falhas || []).length, completo: !!o.completo, base: P.base };
  }

  const API = { serie, fluxo, montar, marcosDe, instantesDe, cortes, candidatos, aplicarEsteira, aplicarHistorico, foto, passagem, rotulo, JANELA_H, CHEGADA_H };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.BKLG = API;
})(typeof self !== 'undefined' ? self : this);
