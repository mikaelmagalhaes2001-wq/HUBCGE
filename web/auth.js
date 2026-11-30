'use strict';
/* Hub CGE · acesso por usuário e grupo (lado do navegador).
   - Sem login: leva para login.html. Com login: só mostra as telas que o grupo do usuário pode ver.
   - A verificação de verdade (sessão, proxy, administração) é feita no servidor (/api/auth e /api/proxy); aqui é a parte visual.
   - window.HubAuth: { pronto (Promise), me, permite(href), sair(), trocarSenha() }. Quadros embutidos (iframes) não repetem a verificação. */
(function () {
  if (window.HubAuth) return;
  const SCRIPT = document.currentScript && document.currentScript.src;
  const ROOT = new URL('../', SCRIPT || location.href).href;
  const API = ROOT + 'api/auth';
  let ehTopo = true; try { ehTopo = window === window.top; } catch (_) { ehTopo = false; }
  const arquivo = (location.pathname.split('/').pop() || 'hub.html').replace(/\.html$/, '') || 'hub';
  const SUB = { previsao: 'previsao', saida: 'saida', sorter: 'sorter' };   // telas dentro de pastas pertencem ao módulo da pasta
  const idDe = (href) => {
    try {
      const u = new URL(href, location.href); if (u.origin !== location.origin) return null;
      const rel = u.pathname.slice(new URL(ROOT).pathname.length), partes = rel.split('/');
      if (partes.length > 1) return SUB[partes[0]] || null;
      const m = /^([a-z0-9]+)\.html$/.exec(partes[0]); return m ? m[1] : null;
    } catch (_) { return null; }
  };
  const A = window.HubAuth = { me: null, ROOT, permite: () => true, pronto: null, aplicado: null };

  if (!ehTopo || arquivo === 'login') { A.pronto = Promise.resolve(); A.aplicado = Promise.resolve(); return; }
  let fimAplicar; A.aplicado = new Promise((r) => { fimAplicar = r; });   // resolve depois de tirar do menu/Hub o que o grupo não vê

  // esconde a página até saber quem é o usuário (sem "piscar" telas proibidas)
  const oculta = document.createElement('style'); oculta.id = 'hubOcultar'; oculta.textContent = 'html{visibility:hidden}';
  (document.head || document.documentElement).appendChild(oculta);
  const mostrar = () => { const o = document.getElementById('hubOcultar'); if (o) o.remove(); };
  const irLogin = () => { const dest = location.pathname.slice(new URL(ROOT).pathname.length) + location.search; location.replace(ROOT + 'login.html?next=' + encodeURIComponent(dest)); };
  A.irLogin = irLogin;

  async function carregar() {
    const r = await fetch(API + '?a=me', { credentials: 'same-origin', cache: 'no-store' });
    if (r.status === 401) return null;
    const j = await r.json().catch(() => null);
    if (!r.ok || !j || !j.ok) throw new Error((j && j.msg) || 'HTTP ' + r.status);
    return j;
  }
  function erroRede(e) {
    mostrar();
    const d = document.createElement('div');
    d.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:#0f1720;color:#fff;display:flex;align-items:center;justify-content:center;padding:24px;font:15px/1.5 system-ui,sans-serif;text-align:center';
    d.innerHTML = '<div><h2 style="margin:0 0 8px">Não consegui falar com o servidor</h2><p style="opacity:.8;margin:0 0 14px">' + String(e && e.message || e).replace(/</g, '&lt;') + '</p><button style="padding:10px 18px;border:0;border-radius:8px;background:#c8102e;color:#fff;font-weight:600;cursor:pointer" onclick="location.reload()">Tentar de novo</button></div>';
    document.body ? document.body.appendChild(d) : document.documentElement.appendChild(d);
  }

  A.pronto = (async () => {
    let me;
    try { me = await carregar(); } catch (e) { erroRede(e); return new Promise(() => {}); }
    if (!me) { irLogin(); return new Promise(() => {}); }
    A.me = me;
    const ok = new Set(me.modulos);
    A.permite = (href) => { const id = idDe(href); return id === null || ok.has(id); };
    const meuId = arquivo === 'index' ? 'hub' : arquivo;
    if (!['admin', 'hub', 'login'].includes(meuId) && !ok.has(meuId) && !SUB[meuId]) {
      location.replace(ROOT + 'hub.html?negado=' + encodeURIComponent(meuId)); return new Promise(() => {});
    }
    if (meuId === 'admin' && me.user.grupo !== 'admin') { location.replace(ROOT + 'hub.html?negado=admin'); return new Promise(() => {}); }
    return me;
  })();

  // depois que a página existe: tira do menu/Hub o que o grupo não vê, mostra o usuário e o botão Sair
  function aplicar() {
    const me = A.me; if (!me) return;
    // menu lateral
    document.querySelectorAll('.rail .nav a[href], .nav a[href]').forEach((a) => { if (!A.permite(a.getAttribute('href'))) a.remove(); });
    document.querySelectorAll('.nav .grp').forEach((g) => { let n = g.nextElementSibling, tem = false; while (n && !n.classList.contains('grp')) { if (n.matches('a')) tem = true; n = n.nextElementSibling; } if (!tem) g.remove(); });
    // cartões do Hub
    document.querySelectorAll('.hm').forEach((c) => { const a = c.querySelector('a[href]'); if (a && !A.permite(a.getAttribute('href'))) c.remove(); });
    document.querySelectorAll('.hg').forEach((g) => { const n = g.querySelectorAll('.hm').length; if (!n) { g.remove(); return; } const sm = g.querySelector('h2 small'); if (sm) sm.textContent = String(n); g.style.setProperty('--n', String(n)); });
    document.querySelectorAll('.hcol').forEach((c) => { if (!c.children.length) c.remove(); });
    // administração (só admin)
    if (me.user.grupo === 'admin') {
      const nav = document.querySelector('.rail .nav');
      if (nav && !nav.querySelector('a[href$="admin.html"]')) {
        const a = document.createElement('a'); a.href = ROOT + 'admin.html'; a.title = 'Usuários e telas por grupo';
        a.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.2"/><path d="M3 19c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5M16.5 5.5a3 3 0 0 1 0 5.8M18 14c2 .6 3.5 2.3 3.5 5"/></svg><div>Administração<small>Usuários e telas por grupo</small></div>';
        if (arquivo === 'admin') a.setAttribute('aria-current', 'page');
        const grp = document.createElement('div'); grp.className = 'grp'; grp.textContent = 'Sistema';
        nav.appendChild(grp); nav.appendChild(a);
      }
    }
    // caixa do usuário
    const foot = document.querySelector('.rail-foot');
    if (foot && !document.getElementById('hubUsuario')) {
      const d = document.createElement('div'); d.id = 'hubUsuario'; d.className = 'hub-usuario';
      d.innerHTML = '<div class="u"><b></b><span></span></div><div class="b"><button type="button" class="ghost" data-a="senha">Trocar senha</button><button type="button" class="ghost" data-a="sair">Sair</button></div>';
      d.querySelector('b').textContent = me.user.nome; d.querySelector('span').textContent = me.user.grupoNome;
      d.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.a === 'sair') A.sair(); else A.trocarSenha(false); });
      foot.insertBefore(d, foot.firstChild);
    }
    // aviso de tela sem permissão
    const neg = new URLSearchParams(location.search).get('negado');
    if (neg) {
      const t = document.createElement('div'); t.className = 'hub-aviso'; t.textContent = 'Seu grupo (' + me.user.grupoNome + ') não tem acesso à tela "' + neg + '".';
      document.body.appendChild(t); setTimeout(() => t.remove(), 7000);
      history.replaceState(null, '', location.pathname);
    }
  }

  A.sair = async () => { try { await fetch(API + '?a=logout', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}', credentials: 'same-origin' }); } catch (_) {} irLogin(); };

  A.trocarSenha = (forcar) => new Promise((ok) => {
    if (document.getElementById('hubSenhaDlg')) return ok(false);
    const w = document.createElement('div'); w.id = 'hubSenhaDlg';
    w.innerHTML = '<div class="bx" role="dialog" aria-modal="true"><h2>' + (forcar ? 'Crie a sua senha' : 'Trocar senha') + '</h2>' +
      (forcar ? '<p>Esta é a sua primeira entrada: troque a senha provisória por uma só sua.</p>' : '') +
      '<label>Senha atual<input type="password" id="sAt" autocomplete="current-password"></label>' +
      '<label>Nova senha (8 ou mais caracteres)<input type="password" id="sNv" autocomplete="new-password"></label>' +
      '<label>Repita a nova senha<input type="password" id="sRp" autocomplete="new-password"></label>' +
      '<div class="er" id="sEr"></div><div class="f">' + (forcar ? '' : '<button type="button" id="sCancel">Cancelar</button>') + '<button type="button" class="p" id="sOk">Salvar</button></div></div>';
    document.body.appendChild(w);
    const $ = (i) => w.querySelector('#' + i), er = (m) => { $('sEr').textContent = m; };
    $('sAt').focus();
    const c = $('sCancel'); if (c) c.onclick = () => { w.remove(); ok(false); };
    $('sOk').onclick = async () => {
      if ($('sNv').value !== $('sRp').value) return er('As senhas novas não são iguais.');
      $('sOk').disabled = true; er('');
      try {
        const r = await fetch(API + '?a=senha', { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ atual: $('sAt').value, nova: $('sNv').value }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) { er(j.msg || 'Não foi possível trocar a senha.'); $('sOk').disabled = false; return; }
        w.remove(); ok(true);
      } catch (e) { er('Sem conexão com o servidor.'); $('sOk').disabled = false; }
    };
    w.addEventListener('keydown', (e) => { if (e.key === 'Enter') $('sOk').click(); });
  });

  const estilo = document.createElement('style');
  estilo.textContent = '.hub-usuario{margin:0 0 10px;padding-bottom:10px;border-bottom:1px solid var(--rail-2,#3d5066)}.hub-usuario .u{display:flex;flex-direction:column;gap:1px;margin-bottom:8px}.hub-usuario .u b{color:#fff;font-size:13px;word-break:break-word}.hub-usuario .u span{color:var(--rail-mute,#9fb0c3);font-size:11.5px}' +
    '.hub-usuario .b{display:flex;gap:6px;flex-wrap:wrap}.hub-usuario button{background:transparent;color:var(--rail-ink,#fff);border:1px solid #3d5066;border-radius:6px;padding:4px 9px;font-size:12px;cursor:pointer}.hub-usuario button:hover{background:var(--rail-2,#2a3a4d)}' +
    '.hub-aviso{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:2147483000;background:#1d2733;color:#fff;border-left:4px solid #c8102e;padding:12px 18px;border-radius:8px;box-shadow:0 10px 30px rgba(0,0,0,.35);font:14px system-ui,sans-serif;max-width:92vw}' +
    '#hubSenhaDlg{position:fixed;inset:0;z-index:2147483647;background:rgba(15,23,32,.72);display:flex;align-items:center;justify-content:center;padding:16px;font:14px/1.45 system-ui,sans-serif}#hubSenhaDlg .bx{background:#fff;color:#1d2733;border-radius:12px;max-width:420px;width:100%;padding:22px;box-shadow:0 20px 60px rgba(0,0,0,.35)}' +
    '#hubSenhaDlg h2{margin:0 0 8px;font-size:18px}#hubSenhaDlg p{margin:0 0 10px;color:#4a5866}#hubSenhaDlg label{display:block;margin:10px 0 0;font-weight:600;font-size:13px}#hubSenhaDlg input{display:block;width:100%;box-sizing:border-box;margin-top:4px;padding:9px;border:1px solid #c9d2db;border-radius:8px;font-size:15px}' +
    '#hubSenhaDlg .er{color:#b00020;min-height:1.2em;margin-top:8px}#hubSenhaDlg .f{display:flex;gap:8px;justify-content:flex-end;margin-top:10px}#hubSenhaDlg button{border:0;border-radius:8px;padding:9px 16px;font-weight:600;cursor:pointer;background:#e7ecf1;color:#1d2733}#hubSenhaDlg button.p{background:#c8102e;color:#fff}' +
    '@media (prefers-color-scheme:dark){#hubSenhaDlg .bx{background:#1d2733;color:#eef2f5}#hubSenhaDlg p{color:#b9c4cf}#hubSenhaDlg input{background:#121a22;color:#eef2f5;border-color:#3a4856}#hubSenhaDlg button{background:#2c3a48;color:#eef2f5}}';
  (document.head || document.documentElement).appendChild(estilo);

  const depois = () => A.pronto.then((me) => {
    if (!me) return;
    const go = () => { aplicar(); mostrar(); fimAplicar(); if (me.trocarSenha) A.trocarSenha(true); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go, { once: true }); else go();
  });
  depois();
  setTimeout(() => { if (document.getElementById('hubOcultar') && !A.me) erroRede(new Error('O servidor demorou para responder.')); }, 12000);
})();
