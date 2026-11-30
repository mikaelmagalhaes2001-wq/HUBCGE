'use strict';
/* Hub CGE · tela adaptativa (celular, tablet, notebook, PC e TV).
   1) Zoom automático pela largura da janela: notebooks (Windows em 125%/150% deixam a janela com ~1280 px) ficam menores; telas grandes e TVs, maiores.
      O próprio usuário pode fixar outro valor: menu lateral > "Tela", ou Ctrl+Alt+= / Ctrl+Alt+- / Ctrl+Alt+0 (automático).
   2) As unidades vh/vw das folhas de estilo são recalculadas para o zoom (sem isso, com zoom 80% o painel só ocupa 80% da altura).
   3) Celular (< 700 px): menu lateral vira botão ☰ e as tabelas rolam para o lado.
   Quadros embutidos (iframes) não aplicam zoom: já herdam o da página que os contém. */
(function () {
  if (window.__hubAdapt) return; window.__hubAdapt = true;
  let ehTopo = true; try { ehTopo = window === window.top; } catch (_) { ehTopo = false; }

  // folha de estilo própria (uma vez por página)
  try {
    const css = document.createElement('link'); css.rel = 'stylesheet';
    css.href = new URL('adapt.css', document.currentScript && document.currentScript.src || location.href).href;
    (document.head || document.documentElement).appendChild(css);
  } catch (_) {}
  if (!ehTopo) return;

  const K = 'hubZoom', raiz = document.documentElement;
  const lim = (v, a, b) => Math.min(b, Math.max(a, v));
  const ler = () => { try { const v = localStorage.getItem(K); if (!v || v === 'auto') return 'auto'; const n = parseFloat(v); return n > 0 ? lim(n, 0.5, 1.8) : 'auto'; } catch (_) { return 'auto'; } };
  const gravar = (v) => { try { localStorage.setItem(K, v === 'auto' ? 'auto' : String(v)); } catch (_) {} };
  // as telas foram desenhadas para ~1920 px de largura. Notebook com Windows em 125%/150% fica com 1536/1280 px: encolhe na mesma proporção
  // (1536 px -> 80%, 1280 px -> 67%), no mínimo 65%; acima de 1920 px aumenta (até 160%, TV); celular não muda.
  const auto = (W) => W < 700 ? 1 : W <= 1920 ? lim(W / 1920, 0.65, 1) : lim(W / 1920, 1, 1.6);
  let z = 1;
  function aplicar() {
    const W = window.innerWidth, pref = ler();
    z = Math.round((pref === 'auto' ? auto(W) : pref) * 100) / 100;
    raiz.style.setProperty('--z', String(z));
    raiz.style.zoom = z === 1 ? '' : String(z);
    raiz.classList.toggle('is-phone', W < 700);
    raiz.classList.toggle('is-tablet', W >= 700 && W < 1100);
    atualizarSeletor();
  }
  aplicar();
  let tm = null;
  window.addEventListener('resize', () => { clearTimeout(tm); tm = setTimeout(aplicar, 120); });

  // ---------- seletor "Tela" no menu lateral + atalhos
  const OPCOES = [0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75];
  function atualizarSeletor() {
    const s = document.getElementById('hubZoomSel'); if (!s) return;
    const pref = ler();
    s.options[0].textContent = 'Automático (' + Math.round(auto(window.innerWidth) * 100) + '%)';
    s.value = pref === 'auto' ? 'auto' : String(OPCOES.reduce((a, b) => (Math.abs(b - pref) < Math.abs(a - pref) ? b : a)));
  }
  function montarSeletor() {
    const foot = document.querySelector('.rail-foot'); if (!foot || document.getElementById('hubZoomSel')) return;
    const d = document.createElement('div'); d.className = 'hub-zoom';
    d.innerHTML = '<label>Tela <select id="hubZoomSel" title="Tamanho da interface (também: Ctrl+Alt+= / Ctrl+Alt+- / Ctrl+Alt+0)"><option value="auto">Automático</option>' +
      OPCOES.map((o) => '<option value="' + o + '">' + Math.round(o * 100) + '%</option>').join('') + '</select></label>';
    foot.appendChild(d);
    d.querySelector('select').addEventListener('change', (e) => { gravar(e.target.value === 'auto' ? 'auto' : parseFloat(e.target.value)); aplicar(); });
    atualizarSeletor();
  }
  document.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey && e.altKey)) return;
    const k = e.key;
    if (k === '0') { gravar('auto'); aplicar(); e.preventDefault(); }
    else if (k === '=' || k === '+' || k === '-') { gravar(lim(Math.round((z + (k === '-' ? -0.05 : 0.05)) * 100) / 100, 0.5, 1.8)); aplicar(); e.preventDefault(); }
  });

  // ---------- celular: botão ☰ que abre o menu
  function montarMenuCelular() {
    const rail = document.querySelector('.rail'), marca = rail && rail.querySelector('.brand');
    if (!rail || !marca || marca.querySelector('.hub-menu')) return;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'hub-menu'; b.setAttribute('aria-label', 'Abrir o menu'); b.setAttribute('aria-expanded', 'false');
    b.innerHTML = '<svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true"><path d="M2 4h12M2 8h12M2 12h12" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"/></svg>';
    b.addEventListener('click', (e) => { e.stopPropagation(); const a = rail.classList.toggle('aberto'); b.setAttribute('aria-expanded', String(a)); });
    marca.appendChild(b);
    rail.addEventListener('click', (e) => { if (e.target.closest('.nav a')) rail.classList.remove('aberto'); });
  }
  const iniciar = () => { montarSeletor(); montarMenuCelular(); reescreverTudo(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
  // o menu lateral é montado por outros scripts (ui.js): tenta de novo quando a página termina de carregar
  window.addEventListener('load', () => { montarSeletor(); montarMenuCelular(); reescreverTudo(); });

  reescreverTudo();

  // ---------- vh/vw compensados pelo zoom: 90vh -> calc(90 * var(--zvh)); --zvh = 1vh / zoom (definido em adapt.css)
  function reescreverTudo() {
    if (reescreverTudo.pronto) return reescreverTudo.rodar();
    const feitas = new WeakSet();
    const RX = /(-?\d*\.?\d+)(?:d|s|l)?v([hw])\b/gi;
    function regras(lista) {
      for (const r of lista) {
        if (r.style) {
          for (let i = r.style.length - 1; i >= 0; i--) {
            const n = r.style[i], v = r.style.getPropertyValue(n);
            if (!v || !/v[hw]\b/i.test(v)) continue;
            const nv = v.replace(RX, (m, num, eixo) => 'calc(' + num + ' * var(--zv' + eixo.toLowerCase() + '))');
            if (nv !== v) { try { r.style.setProperty(n, nv, r.style.getPropertyPriority(n)); } catch (_) {} }
          }
        }
        if (r.cssRules) regras(r.cssRules);
      }
    }
    reescreverTudo.rodar = function () {
      for (const sh of Array.from(document.styleSheets)) {
        if (feitas.has(sh)) continue;
        feitas.add(sh);
        if (sh.href && /adapt\.css/.test(sh.href)) continue;
        try { regras(sh.cssRules); } catch (_) { /* folha de outro site: não dá para ler */ }
      }
    };
    reescreverTudo.pronto = true;
    document.addEventListener('load', () => reescreverTudo.rodar(), true);   // cada <link> que termina de carregar
    let espera = null;
    try { new MutationObserver(() => { if (espera) return; espera = setTimeout(() => { espera = null; reescreverTudo.rodar(); }, 250); }).observe(document.head || document.documentElement, { childList: true }); } catch (_) {}
    reescreverTudo.rodar();
  }
})();
