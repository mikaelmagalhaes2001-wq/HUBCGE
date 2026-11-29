'use strict';
// ---- módulo Consulta NF-e (API consultadanfe.com): fila de 1 requisição por ~1,05 s (limite de 60/min) ----
(function () {
  const API = 'https://consultadanfe.com/api/v1';
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  let ultimo = 0, fila = Promise.resolve();
  function naFila(fn) {
    const exec = fila.then(async () => { const e = 1050 - (Date.now() - ultimo); if (e > 0) await sleep(e); ultimo = Date.now(); return fn(); });
    fila = exec.catch(() => {}); return exec;
  }
  async function chamar(caminho, init) {
    for (let i = 0; i < 3; i++) {
      let r;
      try { r = await fetch(API + caminho, init); } catch (e) { if (i === 2) return { ok: false, code: 'rede', status: 0 }; await sleep(1500 * (i + 1)); continue; }
      const code = r.headers.get('X-Error-Code') || '';
      if (r.status === 429) { const ra = parseInt(r.headers.get('Retry-After') || '20', 10); if (ra > 25) return { ok: false, status: 429, code: 'limite', retryAfter: ra }; await sleep((ra + 1) * 1000); continue; }
      if ([500, 502, 503, 504].includes(r.status) && (!code || code === 'servico_indisponivel')) { await sleep(1000 * 2 ** i); continue; }
      let body = null, detalhe = '';
      if ((r.headers.get('content-type') || '').includes('json')) body = await r.json().catch(() => null);
      else if (!r.ok) detalhe = ((await r.text().catch(() => '')) || '').replace(/\s+/g, ' ').slice(0, 160);
      const cod = code || (body && body.error) || '';
      if (!r.ok && !cod && body) detalhe = JSON.stringify(body).slice(0, 160);
      return { ok: r.ok, status: r.status, code: cod, body, detalhe, servidor: r.headers.get('server') || '' };
    }
    return { ok: false, status: 0, code: 'indisponivel' };
  }
  chrome.runtime.onMessage.addListener((msg, _s, responder) => {
    if (msg && msg.type === 'consulta') { naFila(() => chamar('/consulta', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chave: msg.chave }) })).then(responder); return true; }
    if (msg && msg.type === 'danfe') { naFila(() => { const fd = new FormData(); fd.append('xml', new Blob([msg.xml], { type: 'text/xml' }), msg.nome || 'nota.xml'); return chamar('/danfe', { method: 'POST', body: fd }); }).then(responder); return true; }
    return false;
  });
  try {
    chrome.runtime.onInstalled.addListener(() => { try { chrome.contextMenus.create({ id: 'nfe-consultar', title: 'Consultar NF-e: "%s"', contexts: ['selection'] }); } catch (_) {} });
    chrome.contextMenus.onClicked.addListener(info => { if (info.menuItemId === 'nfe-consultar') chrome.tabs.create({ url: chrome.runtime.getURL('nfe.html') + '?q=' + encodeURIComponent(info.selectionText || '') }); });
  } catch (_) {}
})();
