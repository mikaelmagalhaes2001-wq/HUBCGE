'use strict';
/* Módulo "Token": mostra o token capturado pelo background (o mesmo usado pelos outros módulos) e copia para a área de transferência. */
const $ = id => document.getElementById(id);
async function carregar() {
  const { token, quando } = await chrome.storage.session.get(['token', 'quando']);
  $('tok').value = token || '';
  $('copiar').disabled = !token;
  const e = $('estado');
  if (!token) { e.textContent = window.HUB_WEB ? 'Nenhum token informado. Clique em "Inserir token" e cole o token do JMS.' : 'Nenhum token capturado. Entre no JMS, navegue em qualquer tela e clique em Atualizar.'; e.style.color = '#b45309'; return; }
  const min = quando ? Math.round((Date.now() - quando) / 60000) : null;
  e.textContent = 'Token capturado' + (min === null ? '' : min < 1 ? ' agora há pouco' : ' há ' + min + ' min') + '.'; e.style.color = '#15803d';
}
$('copiar').onclick = async () => {
  const t = $('tok').value; if (!t) return;
  try { await navigator.clipboard.writeText(t); } catch (err) { $('tok').select(); document.execCommand('copy'); }
  $('copiar').textContent = 'Copiado!'; setTimeout(() => { $('copiar').textContent = 'Copiar token'; }, 1500);
};
$('atualizar').onclick = carregar;
$('abrirJms').onclick = () => chrome.tabs.create({ url: 'https://jmsbr.jtjms-br.com/' });
if (window.HUB_WEB) { $('abrirJms').textContent = 'Inserir / trocar token'; $('abrirJms').onclick = async () => { await window.HubWeb.pedirToken(); carregar(); }; }
$('tok').onclick = () => $('tok').select();
chrome.storage.onChanged.addListener((c, area) => { if (area === 'session' && c.token) carregar(); });
carregar();

/* Site: ponte do sorter (Tailscale). Endereço https://<maquina>.<tailnet>.ts.net e a chave mostrada pela ponte na máquina da empresa. */
if (window.HUB_WEB) (function () {
  const caixa = document.querySelector('#saida .ledger'); if (!caixa) return;
  const pt = window.HubWeb.ponte();
  const d = document.createElement('div'); d.style.cssText = 'margin-top:26px;padding-top:18px;border-top:1px solid rgba(127,127,127,.25)';
  d.innerHTML = '<h3 style="margin:0 0 4px">Ponte do sorter (Tailscale)</h3>'
    + '<p style="margin:0 0 10px;opacity:.8">Para os módulos Sorter e Análises Wesley lerem o sorter pelo Tailscale. Neste computador, deixe aberto o app <b>Ponte do Sorter - Casa</b> (1.3 ou mais nova), clique em <b>Copiar chave do site</b> e cole a chave abaixo.</p>'
    + '<label style="display:block;margin-bottom:8px">Endereço da ponte<br><input id="ptUrl" type="url" placeholder="http://127.0.0.1:8791" style="width:100%"></label>'
    + '<label style="display:block;margin-bottom:8px">Chave da ponte<br><input id="ptChave" type="text" autocomplete="off" spellcheck="false" style="width:100%;font-family:ui-monospace,Consolas,monospace"></label>'
    + '<div class="actions"><button id="ptSalvar" class="primary">Salvar e testar</button></div><p id="ptEstado" style="margin:8px 0 0"></p>';
  caixa.appendChild(d);
  $('ptUrl').value = pt.url || 'http://127.0.0.1:8791'; $('ptChave').value = pt.chave;
  const est = (m, ok) => { $('ptEstado').textContent = m; $('ptEstado').style.color = ok ? '#15803d' : '#b00020'; };
  $('ptSalvar').onclick = async () => {
    const o = { url: $('ptUrl').value, chave: $('ptChave').value };
    window.HubWeb.salvarPonte(o); est('Testando…', true);
    const r = await window.HubWeb.testarPonte(window.HubWeb.ponte()); est(r.msg, r.ok);
  };
  if (pt.url && pt.chave) window.HubWeb.testarPonte(pt).then((r) => est(r.msg, r.ok));
})();
