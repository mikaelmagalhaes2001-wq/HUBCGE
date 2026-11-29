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
