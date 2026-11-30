'use strict';
(function () {
  const e = document.getElementById('estado');
  async function desenhar() {
    try {
      const { token, quando } = await chrome.storage.session.get(['token', 'quando']);
      const min = quando ? Math.round((Date.now() - quando) / 60000) : 0;
      e.classList.toggle('sem', !token);
      if (window.HUB_WEB) { e.textContent = token ? 'Token do JMS informado ' + (min < 1 ? 'agora há pouco' : 'há ' + min + ' min') + '. Os módulos já podem consultar.' : 'Sem token. Clique em "Trocar token" no menu e cole o token do JMS.'; e.style.color = token ? '#15803d' : '#b45309'; }
      else if (token) { e.textContent = 'Sessão do JMS capturada ' + (min < 1 ? 'agora há pouco' : 'há ' + min + ' min') + '. Os módulos já podem consultar.'; e.style.color = '#15803d'; }
      else { e.textContent = 'Sem token. Abra o JMS, navegue em qualquer tela e volte aqui: o Hub captura a sessão sozinho.'; e.style.color = '#b45309'; }
    } catch (_) { e.textContent = ''; }
  }
  desenhar();
  try { chrome.storage.onChanged.addListener((c, a) => { if (a === 'session' && (c.token || c.quando)) desenhar(); }); } catch (_) {}
})();

/* menu inicial: ícones (os mesmos do menu lateral), busca, favoritos e usados há pouco */
(window.HubAuth ? window.HubAuth.aplicado : Promise.resolve()).then(function () {   // site: espera tirar os módulos que o grupo não vê
  const cartoes = Array.from(document.querySelectorAll('.hm'));
  if (!cartoes.length) return;
  const ler = k => { try { const v = JSON.parse(localStorage.getItem(k) || '[]'); return Array.isArray(v) ? v : []; } catch (_) { return []; } };
  const gravar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} };
  const semAcento = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const reserva = '<svg viewBox="0 0 24 24"><path d="M12 7v6m0 3v.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z"/></svg>';
  const info = new Map();
  cartoes.forEach(c => {
    const a = c.querySelector('a'), href = a.getAttribute('href'), nav = document.querySelector('.nav a[href="' + href + '"] svg');
    a.querySelector('.hic').innerHTML = nav ? nav.outerHTML : reserva;
    info.set(href, { nome: a.querySelector('b').textContent, icone: a.querySelector('.hic').innerHTML });
  });
  function atalhos() {
    const fav = ler('hubFavoritos').filter(h => info.has(h)), rec = ler('hubRecentes').filter(h => info.has(h) && !fav.includes(h)).slice(0, 4);
    const chip = h => '<a class="hchip" href="' + h + '"><i class="hic" aria-hidden="true">' + info.get(h).icone + '</i>' + info.get(h).nome + '</a>';
    const el = document.getElementById('hatalhos');
    el.innerHTML = (fav.length ? '<div><strong>★ Favoritos</strong>' + fav.map(chip).join('') + '</div>' : '') + (rec.length ? '<div><strong>Usados há pouco</strong>' + rec.map(chip).join('') + '</div>' : '');
    el.hidden = !(fav.length || rec.length) || !!document.getElementById('hbusca').value.trim();
    document.querySelectorAll('.hfav').forEach(b => { const sim = fav.includes(b.dataset.fav); b.textContent = sim ? '★' : '☆'; b.setAttribute('aria-pressed', String(sim)); b.title = sim ? 'Tirar dos favoritos' : 'Favoritar'; });
  }
  function filtrar() {
    const q = semAcento(document.getElementById('hbusca').value.trim());
    cartoes.forEach(c => { c.hidden = !!q && !semAcento(c.querySelector('a').textContent).includes(q); });
    document.querySelectorAll('.hg').forEach(g => { g.hidden = !g.querySelector('.hm:not([hidden])'); });
    document.getElementById('hvazio').hidden = cartoes.some(c => !c.hidden);
    atalhos();
  }
  document.addEventListener('click', e => {
    const f = e.target.closest('.hfav');
    if (f) { const l = ler('hubFavoritos'), h = f.dataset.fav; gravar('hubFavoritos', l.includes(h) ? l.filter(x => x !== h) : l.concat(h)); atalhos(); return; }
    const a = e.target.closest('a.hubcard, a.hchip');
    if (a) { const h = a.getAttribute('href'); gravar('hubRecentes', [h].concat(ler('hubRecentes').filter(x => x !== h)).slice(0, 8)); }
  });
  const busca = document.getElementById('hbusca');
  busca.addEventListener('input', filtrar);
  busca.addEventListener('keydown', e => {
    if (e.key === 'Enter') { const a = document.querySelector('.hm:not([hidden]) a.hubcard'); if (a) a.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); }
    if (e.key === 'Escape') { busca.value = ''; filtrar(); }
  });
  window.addEventListener('pageshow', atalhos);
  atalhos(); busca.focus({ preventScroll: true });
});
