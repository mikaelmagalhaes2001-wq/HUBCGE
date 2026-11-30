// Hub CGE · proxy do site (Vercel Function).
// O navegador não pode chamar o gateway do JMS (e alguns serviços) de outro domínio: falta CORS e o JMS confere Origin/Referer.
// Esta função repassa a chamada como a extensão fazia (Origin/Referer do JMS), só para os destinos da lista abaixo.
// O token vai no cabeçalho "authtoken" da própria chamada; nada é guardado aqui.
import { bancoOk, segredoOk, sessaoDe } from '../lib-server/auth.mjs';

const DESTINOS = [
  { re: /(^|\.)jtjms-br\.com$/i, origem: 'https://jmsbr.jtjms-br.com' },
  { re: /^consultadanfe\.com$/i },
  { re: /^portal\.techis\.com\.br$/i },
  { re: /^open\.(feishu\.cn|larksuite\.com)$/i },
  { re: /^hooks\.slack\.com$/i },
  { re: /^discord\.com$/i },
  { re: /(^|\.)webhook\.office\.com$/i },
  { re: /(^|\.)logic\.azure\.com$/i },
];
const NAO_REPASSAR = new Set(['host', 'origin', 'referer', 'cookie', 'content-length', 'connection', 'accept-encoding', 'forwarded',
  'x-real-ip', 'x-forwarded-for', 'x-forwarded-host', 'x-forwarded-proto', 'x-forwarded-port', 'transfer-encoding', 'te', 'upgrade']);
const NAO_DEVOLVER = new Set(['content-encoding', 'content-length', 'transfer-encoding', 'connection', 'set-cookie', 'strict-transport-security',
  'access-control-allow-origin', 'access-control-allow-credentials', 'access-control-allow-headers', 'access-control-allow-methods', 'access-control-expose-headers']);

const erro = (status, msg) => new Response(JSON.stringify({ code: status, msg }), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

async function repassar(request) {
  const aqui = new URL(request.url);
  // só usuários logados no Hub usam o proxy (sem isso ele seria um repassador aberto para o JMS e demais serviços)
  if (!bancoOk() || !segredoOk()) return new Response(JSON.stringify({ code: 503, msg: 'Sistema de usuários não configurado.' }), { status: 503, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
  if (!(await sessaoDe(request).catch(() => null))) return new Response(JSON.stringify({ code: 401, msg: 'Faça login no Hub CGE.' }), { status: 401, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-hub-auth': 'required' } });
  const bruto = aqui.searchParams.get('u');
  if (!bruto) return erro(400, 'Falta o parâmetro u (endereço de destino).');
  let alvo; try { alvo = new URL(bruto); } catch { return erro(400, 'Endereço de destino inválido.'); }
  if (alvo.protocol !== 'https:') return erro(400, 'Só destinos https.');
  const destino = DESTINOS.find((d) => d.re.test(alvo.hostname));
  if (!destino) return erro(403, 'Destino não permitido: ' + alvo.hostname);
  // só aceita chamadas feitas pelas páginas deste mesmo site
  const org = request.headers.get('origin'), sfs = request.headers.get('sec-fetch-site');
  if (org && org !== aqui.origin) return erro(403, 'Origem não permitida.');
  if (sfs && !['same-origin', 'none'].includes(sfs)) return erro(403, 'Origem não permitida.');

  const h = new Headers();
  for (const [k, v] of request.headers) {
    const n = k.toLowerCase();
    if (NAO_REPASSAR.has(n) || n.startsWith('x-vercel-') || n.startsWith('sec-') || n.startsWith('cf-')) continue;
    h.set(k, v);
  }
  if (destino.origem) { h.set('origin', destino.origem); h.set('referer', destino.origem + '/'); }
  if (!h.has('user-agent')) h.set('user-agent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36');
  const metodo = request.method.toUpperCase();
  const init = { method: metodo, headers: h, redirect: 'follow' };
  if (!['GET', 'HEAD'].includes(metodo)) init.body = await request.arrayBuffer();

  let r;
  try { r = await fetch(alvo, init); }
  catch (e) { return erro(502, 'Falha ao falar com ' + alvo.hostname + ': ' + (e && e.message || e)); }
  const out = new Headers();
  for (const [k, v] of r.headers) if (!NAO_DEVOLVER.has(k.toLowerCase())) out.set(k, v);
  out.set('cache-control', 'no-store');
  return new Response(r.body, { status: r.status, statusText: r.statusText, headers: out });
}

export const GET = repassar, POST = repassar, PUT = repassar, PATCH = repassar, DELETE = repassar, HEAD = repassar;
export const OPTIONS = () => new Response(null, { status: 204 });
