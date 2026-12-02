'use strict';
/* ANÁLISES WESLEY: desenho dos PNGs (um por indicador, com os 3 turnos, e um resumo geral).
   Recebe os mesmos textos e listas que a tela mostra; nada é recalculado aqui. As listas saem inteiras, sem corte. */
(function () {
  const LARG = 3200, M = 40, VAO = 24, COL = (LARG - 2 * M - 3 * VAO) / 4;   // T1, T2, T3 e o Total
  const COR = { T1: '#1D4ED8', T2: '#0F766E', T3: '#5B3FB5', DIA: '#1E2A38' };
  const TINTA = '#17212E', CINZA = '#667385', LINHA = '#E4E8EE', FUNDO = '#F7F8FA', VERM = '#C8102E', VERDE = '#15803D';
  const tom = (c) => (c === 'ok' ? VERDE : c === 'ruim' ? VERM : TINTA);
  const fonte = (g, px, peso) => { g.font = `${peso || 400} ${px}px "Segoe UI", system-ui, sans-serif`; };

  /** quebra o texto em linhas que cabem na largura (palavra grande demais é partida: nada some) */
  function quebrar(g, texto, larg) {
    const saida = []; let atual = '';
    for (let p of String(texto).split(/\s+/).filter(Boolean)) {
      const junto = atual ? atual + ' ' + p : p;
      if (g.measureText(junto).width <= larg) { atual = junto; continue; }
      if (atual) saida.push(atual);
      while (g.measureText(p).width > larg && p.length > 1) { let n = p.length - 1; while (n > 1 && g.measureText(p.slice(0, n)).width > larg) n--; saida.push(p.slice(0, n)); p = p.slice(n); }
      atual = p;
    }
    if (atual) saida.push(atual);
    return saida;
  }
  function texto(g, t, x, y, larg, px, cor, peso, alt) {
    fonte(g, px, peso); g.fillStyle = cor;
    const l = quebrar(g, t, larg); l.forEach((s, i) => g.fillText(s, x, y + i * (alt || px * 1.35)));
    return l.length * (alt || px * 1.35);
  }
  function caixa(g, x, y, w, h, cor, borda, r) {
    g.beginPath(); g.roundRect(x, y, w, h, r === undefined ? 14 : r);
    if (cor) { g.fillStyle = cor; g.fill(); }
    if (borda) { g.strokeStyle = borda; g.lineWidth = 1.5; g.stroke(); }
  }

  // ---------- listas ----------
  /** larguras: colunas de números pegam o que precisam; a primeira fica com o resto */
  function larguras(g, t, total) {
    const nat = t.cab.map((c, i) => {
      fonte(g, 15, 700); let m = Math.max(g.measureText(String(c)).width / 2 + 8, ...String(c).split(/\s+/).map((p) => g.measureText(p).width));
      for (const l of t.linhas) { const z = l[i]; fonte(g, 17, z.forte ? 700 : 400); m = Math.max(m, g.measureText(z.a).width); if (z.b) { fonte(g, 13.5); m = Math.max(m, Math.min(185, g.measureText(z.b).width)); } }
      return m + 18;
    });
    if (nat.length === 1) return [total];
    const resto = nat.slice(1).map((v) => Math.min(v, 190)), soma = resto.reduce((a, b) => a + b, 0);
    const minimo = Math.min(240, nat[0]), cabe = total - minimo, f = soma > cabe ? cabe / soma : 1;
    const piso = t.cab.slice(1).map((c) => { fonte(g, 15, 700); return Math.max(...String(c).split(/\s+/).map((p) => g.measureText(p).width)) + 14; });
    const outras = resto.map((v, i) => Math.max(piso[i], v * f));
    return [total - outras.reduce((a, b) => a + b, 0)].concat(outras);
  }
  /** desenha (ou, com pintar = false, só mede) uma lista; devolve a altura usada */
  function lista(g, t, x, y, w, pintar) {
    let h = 0;
    fonte(g, 18, 700);
    const tit = quebrar(g, t.titulo, w - 24);
    if (pintar) { g.fillStyle = TINTA; tit.forEach((s, i) => g.fillText(s, x + 12, y + 22 + i * 24)); }
    h += tit.length * 24 + 12;
    if (!t.linhas.length) { if (pintar) { fonte(g, 17); g.fillStyle = CINZA; g.fillText('Nenhuma linha neste turno.', x + 12, y + h + 20); } return h + 36; }
    const ws = larguras(g, t, w - 8);
    fonte(g, 15, 700);
    const cabs = t.cab.map((c, i) => quebrar(g, c, ws[i] - 10)), hc = Math.max(...cabs.map((c) => c.length)) * 19 + 14;
    if (pintar) {
      g.fillStyle = '#CBD3DD'; g.fillRect(x + 4, y + h + hc - 2, w - 8, 2); g.fillStyle = CINZA;
      let cx = x + 4; cabs.forEach((c, i) => { c.forEach((s, k) => g.fillText(s, cx + 6, y + h + 21 + k * 19)); cx += ws[i]; });
    }
    h += hc;
    t.linhas.forEach((l, n) => {
      const cel = l.map((z, i) => { fonte(g, 17, z.forte ? 700 : 400); const a = quebrar(g, z.a, ws[i] - 10); fonte(g, 13.5); const b = z.b ? quebrar(g, z.b, ws[i] - 10) : []; return { a, b, z }; });
      const hl = Math.max(...cel.map((c) => c.a.length * 22 + c.b.length * 17)) + 10;
      if (pintar) {
        let cx = x + 4;
        cel.forEach((c, i) => {
          fonte(g, 17, c.z.forte || c.z.cls ? 700 : 400); g.fillStyle = tom(c.z.cls); c.a.forEach((s, k) => g.fillText(s, cx + 6, y + h + 21 + k * 22));
          fonte(g, 13.5); g.fillStyle = CINZA; c.b.forEach((s, k) => g.fillText(s, cx + 6, y + h + 20 + c.a.length * 22 + k * 17 - 3));
          cx += ws[i];
        });
        g.fillStyle = LINHA; g.fillRect(x + 4, y + h + hl - 1, w - 8, 1);
      }
      h += hl;
    });
    return h;
  }

  // ---------- partes comuns ----------
  function cabecalho(g, titulo, m) {
    caixa(g, M, M, LARG - 2 * M, 132, '#fff', LINHA, 14);
    fonte(g, 22, 600); g.fillStyle = CINZA; g.fillText('J&T Express · MG CGE · Análises Wesley', M + 32, M + 42);
    fonte(g, 48, 700); g.fillStyle = TINTA; g.fillText(titulo, M + 30, M + 102);
    g.textAlign = 'right';
    fonte(g, 36, 700); g.fillText(m.dia, LARG - M - 32, M + 64);
    fonte(g, 20); g.fillStyle = CINZA; g.fillText(m.lido, LARG - M - 32, M + 100);
    g.textAlign = 'left';
    return M + 132 + 20;
  }
  /** avisos do dia (leitura ainda se fechando, diferença na conferência...): vão junto na imagem */
  function avisos(g, y, m, pintar) {
    let h = 0;
    for (const a of m.avisos) {
      fonte(g, 19, 600); const l = quebrar(g, '⚠ ' + a, LARG - 2 * M - 40), alt = l.length * 26 + 16;
      if (pintar) { caixa(g, M, y + h, LARG - 2 * M, alt, '#FFF7E8', '#F0D3A5', 10); g.fillStyle = '#8A4207'; fonte(g, 19, 600); l.forEach((s, i) => g.fillText(s, M + 20, y + h + 28 + i * 26)); }
      h += alt + 10;
    }
    return h;
  }
  function tela(h) {
    const c = document.createElement('canvas'); c.width = LARG; c.height = Math.ceil(h);
    const g = c.getContext('2d'); g.textBaseline = 'alphabetic';
    return { c, g };
  }
  const medidor = () => tela(10).g;
  const xDe = (i) => M + i * (COL + VAO);

  /** números de apoio e barra fina de composição (os mesmos da tela); com pintar = false só mede. Devolve a altura */
  const PALETA = { verde: '#1F9D55', vermelho: '#C8102E', laranja: '#E07B16', amarelo: '#D9A400', azul: '#3B6FE0', roxo: '#7C5CD0', teal: '#12907F', cinza: '#A7B1BF' };
  const ponto = (g, x, y, r, cor) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = cor; g.fill(); };
  function barraFina(g, v, x, y, w, alt) {
    const tot = v.barra.reduce((n, q) => n + q[0], 0);
    if (!tot) return false;
    g.save(); g.beginPath(); g.roundRect(x, y, w, alt, alt / 2); g.clip(); let bx = x;
    for (const q of v.barra) { const bw = (w * q[0]) / tot; g.fillStyle = PALETA[q[1]]; g.fillRect(bx, y, Math.max(3, bw - 2), alt); bx += bw; }
    g.restore(); return true;
  }
  /** neutro = no rejeito as cores só separam as causas, então nenhum número fica vermelho */
  function quadros(g, v, x, y, w, pintar, neutro) {
    if (!v) return 0;
    let h = 0;
    if (v.barra.length) { if (pintar) barraFina(g, v, x, y, w, 10); h += 26; }
    for (const l of v.linhas || []) {
      const px = l.sub ? 19 : 23, ind = l.sub ? 24 : 0, alt = l.sub ? 31 : 40;
      if (pintar) {
        if (!l.sub) { g.fillStyle = LINHA; g.fillRect(x, y + h, w, 1); }
        const base = y + h + alt - 10;
        ponto(g, x + ind + 7, base - px * 0.32, l.sub ? 4 : 6, PALETA[l.cor]);
        fonte(g, px, l.sub ? 400 : 700); g.fillStyle = l.sub ? CINZA : TINTA; g.fillText(l.r, x + ind + 22, base, w - ind - 22 - 220);
        g.textAlign = 'right';
        fonte(g, l.sub ? 21 : 28, l.sub ? 600 : 700); g.fillStyle = TINTA; g.fillText(l.v, x + w - 90, base);
        fonte(g, 17); g.fillStyle = CINZA; g.fillText(l.p, x + w, base);
        g.textAlign = 'left';
      }
      h += alt;
    }
    if (v.linhas) h += 8;
    if (v.linhas && v.nota) { if (pintar) { fonte(g, 18); g.fillStyle = CINZA; g.fillText(v.nota, x, y + h + 18, w); } h += 32; }
    const cols = 3, vao = 16, bw = (w - vao * (cols - 1)) / cols;
    for (let i = 0; i < v.blocos.length; i += cols) {
      const linha = v.blocos.slice(i, i + cols);
      const textos = linha.map((q) => { fonte(g, 18); return quebrar(g, q[1], bw - 22); });
      const alt = 44 + Math.max(...textos.map((l) => l.length)) * 22;
      if (pintar) linha.forEach((q, k) => {
        const cx = x + k * (bw + vao);
        fonte(g, 32, 700); g.fillStyle = q[2] === 'vermelho' && !neutro ? VERM : TINTA; g.fillText(q[0], cx, y + h + 32, bw);
        ponto(g, cx + 6, y + h + 52, 5, PALETA[q[2]]);
        fonte(g, 18); g.fillStyle = CINZA; textos[k].forEach((s, n) => g.fillText(s, cx + 18, y + h + 58 + n * 22));
      });
      h += alt + 14;
    }
    return h;
  }

  // ---------- um indicador, três turnos ----------
  function indicador(d, m) {
    const g0 = medidor();
    const altVis = Math.max(...d.turnos.map((t) => quadros(g0, t.visual, 0, 0, COL - 48, false)));
    const altApoio = Math.max(...d.turnos.map((t) => t.apoio.reduce((s, a) => { fonte(g0, 21); return s + quebrar(g0, a, COL - 48).length * 29; }, 0)), 58);
    const hCartao = 252 + altVis + altApoio;
    const altListas = d.turnos.map((t) => (t.listas.length ? t.listas.reduce((s, q) => s + lista(g0, q, 0, 0, COL, false) + 22, 14) : 0));
    const hListas = Math.max(...altListas);
    fonte(g0, 19); const regra = quebrar(g0, 'Como é calculado: ' + d.regra, LARG - 2 * M - 40), hRegra = regra.length * 28 + 28;
    const yIni = M + 132 + 20 + avisos(g0, 0, m, false);
    const total = yIni + hCartao + (hListas ? hListas + 18 : 0) + 18 + hRegra + M;
    const { c, g } = tela(total);
    g.fillStyle = FUNDO; g.fillRect(0, 0, LARG, c.height);
    let y = cabecalho(g, d.nome, m);
    y += avisos(g, y, m, true);
    d.turnos.forEach((t, i) => {
      const x = xDe(i);
      caixa(g, x, y, COL, hCartao, t.t === 'DIA' ? '#FDFDFE' : '#fff', LINHA);
      ponto(g, x + 31, y + 36, 9, COR[t.t]);
      fonte(g, 36, 700); g.fillStyle = TINTA; g.fillText(t.nome, x + 52, y + 48);
      g.textAlign = 'right'; fonte(g, 19); g.fillStyle = CINZA; g.fillText(t.janela, x + COL - 24, y + 44); g.textAlign = 'left';
      fonte(g, 76, 700); g.fillStyle = tom(t.cls); g.fillText(t.valor, x + 22, y + 160);
      fonte(g, 22); g.fillStyle = CINZA; const sub = quebrar(g, t.unid, COL - 260); sub.slice(0, 2).forEach((s, k) => g.fillText(s, x + 24, y + 196 + k * 26));
      quadros(g, t.visual, x + 24, y + 232, COL - 48, true, /rejeito/i.test(d.nome));
      let ya = y + 252 + altVis;
      t.apoio.forEach((a, k) => { ya += texto(g, a, x + 24, ya, COL - 48, 21, k ? CINZA : TINTA, k ? 400 : 600, 29); });
    });
    y += hCartao + 18;
    if (hListas) {
      d.turnos.forEach((t, i) => {
        if (!t.listas.length) { caixa(g, xDe(i), y, COL, hListas, '#fff', LINHA); texto(g, t.semLista, xDe(i) + 20, y + 36, COL - 40, 19, CINZA); return; }
        caixa(g, xDe(i), y, COL, hListas, '#fff', LINHA);
        let yl = y + 8; for (const q of t.listas) yl += lista(g, q, xDe(i), yl, COL, true) + 22;
      });
      y += hListas + 18;
    }
    caixa(g, M, y, LARG - 2 * M, hRegra, '#fff', LINHA, 12);
    fonte(g, 19); g.fillStyle = TINTA; regra.forEach((s, k) => g.fillText(s, M + 20, y + 33 + k * 28));
    return c;
  }

  // ---------- resumo geral ----------
  function resumo(dados, m) {
    const HL = 192, g0 = medidor();
    const yIni = M + 132 + 20 + avisos(g0, 0, m, false);
    const { c, g } = tela(yIni + 70 + dados.length * HL + M);
    g.fillStyle = FUNDO; g.fillRect(0, 0, LARG, c.height);
    let y = cabecalho(g, 'Resumo geral: turnos e total', m);
    y += avisos(g, y, m, true);
    dados[0].turnos.forEach((t, i) => {
      const x = xDe(i); caixa(g, x, y, COL, 60, '#fff', LINHA, 10);
      ponto(g, x + 28, y + 31, 9, COR[t.t]);
      fonte(g, 32, 700); g.fillStyle = TINTA; g.fillText(t.nome, x + 48, y + 42);
      g.textAlign = 'right'; fonte(g, 20); g.fillStyle = CINZA; g.fillText(t.janela, x + COL - 24, y + 39); g.textAlign = 'left';
    });
    y += 70;
    for (const d of dados) {
      const larg = LARG - 2 * M, alt = HL - 14;
      caixa(g, M, y, larg, alt, '#fff', LINHA, 12);
      fonte(g, 22, 700); g.fillStyle = TINTA; g.fillText(d.nome, M + 18, y + 28);
      g.fillStyle = LINHA; g.fillRect(M + 12, y + 40, larg - 24, 1.5);
      d.turnos.forEach((t, i) => {
        const x = xDe(i), meio = 340;
        if (i) { g.fillStyle = LINHA; g.fillRect(x - VAO / 2, y + 48, 1.5, alt - 56); }
        ponto(g, x + 24, y + 62, 6, COR[t.t]); fonte(g, 18, 600); g.fillStyle = CINZA; g.fillText(t.nome + ' · ' + t.janela, x + 38, y + 68);
        fonte(g, 50, 700); g.fillStyle = tom(t.cls); g.fillText(t.valor, x + 16, y + 126);
        const v = t.visual, xv = x + meio, yv = y + 56, lv = COL - meio - 18;
        if (v && v.resumo) {
          const tem = barraFina(g, v, xv, yv, lv, 6);
          v.resumo.slice(0, 4).forEach((l, k) => {
            const base = yv + (tem ? 16 : 0) + k * 23 + 18;
            ponto(g, xv + 4 + (l.sub ? 12 : 0), base - 5, l.sub ? 3 : 4, PALETA[l.cor]);
            fonte(g, 15, l.sub ? 400 : 700); g.fillStyle = l.sub ? CINZA : TINTA; g.fillText(l.r, xv + 14 + (l.sub ? 12 : 0), base, lv - 118 - (l.sub ? 12 : 0));
            g.textAlign = 'right'; fonte(g, 17, 700); g.fillStyle = TINTA; g.fillText(l.v, xv + lv, base); g.textAlign = 'left';
          });
        } else if (v && v.blocos.length) {
          const tem = barraFina(g, v, xv, yv, lv, 6);
          // os quatro primeiros números diferentes de zero
          v.blocos.filter((q) => q[0] !== '0').slice(0, 4).forEach((q, k) => {
            const cx = xv + (k % 2) * (lv / 2 + 4), cy = yv + (tem ? 16 : 0) + Math.floor(k / 2) * 46, bw = lv / 2 - 4;
            fonte(g, 20, 700); g.fillStyle = q[2] === 'vermelho' && !/rejeito/i.test(d.nome) ? VERM : TINTA; g.fillText(q[0], cx, cy + 20, bw);
            ponto(g, cx + 4, cy + 32, 4, PALETA[q[2]]);
            fonte(g, 13); g.fillStyle = CINZA; g.fillText(q[1], cx + 13, cy + 36, bw - 14);
          });
        } else {
          fonte(g, 16); g.fillStyle = CINZA;
          quebrar(g, t.apoio[0] || t.unid, lv).slice(0, 4).forEach((s, k) => g.fillText(s, xv, yv + 18 + k * 20));
        }
      });
      y += HL;
    }
    return c;
  }

  const paraPng = (c) => new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('o navegador não conseguiu gerar a imagem (' + c.width + '×' + c.height + ')'))), 'image/png'));
  window.AWPNG = { indicador, resumo, paraPng };
})();
