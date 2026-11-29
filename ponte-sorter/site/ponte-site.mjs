// Hub CGE · Ponte do sorter para o SITE.
// Roda na máquina da empresa (a mesma do PonteSorterEmpresa, na rede do sorter) e atende só em 127.0.0.1.
// O Tailscale publica esta porta em https://<maquina>.<tailnet>.ts.net (tailscale serve), visível só para quem está na sua tailnet.
// O site chama essa ponte com a chave (cabeçalho x-hub-chave); a ponte repassa ao sorter guardando o cookie/CSRF da sessão.
// Somente consulta: comandos do sorter (/sortercmd) são recusados.
// Uso:  node ponte-site.mjs          (na 1ª vez cria ponte-site.json com uma chave nova e mostra na tela)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const VERSAO = '1.0.0';
const AQUI = path.dirname(fileURLToPath(import.meta.url));
const ARQ = path.join(AQUI, 'ponte-site.json');
const PADRAO = { porta: 8790, sorter: 'http://10.1.164.9', chave: '', origens: ['*'], esperaMs: 30000 };

let cfg = { ...PADRAO };
try { cfg = { ...PADRAO, ...JSON.parse(fs.readFileSync(ARQ, 'utf8')) }; } catch (_) { /* primeira vez */ }
if (!cfg.chave) { cfg.chave = crypto.randomBytes(18).toString('base64url'); }
fs.writeFileSync(ARQ, JSON.stringify(cfg, null, 2));
const SORTER = cfg.sorter.replace(/\/+$/, '');

// ---- cookie da sessão do sorter (um só para todos: a sessão é da ponte) ----
const jarra = new Map();
function guardarCookies(res) {
  const lista = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
  for (const c of lista) {
    const [par] = c.split(';'); const i = par.indexOf('=');
    if (i > 0) { const k = par.slice(0, i).trim(), v = par.slice(i + 1).trim(); if (/max-age=0|expires=thu, 01 jan 1970/i.test(c)) jarra.delete(k); else jarra.set(k, v); }
  }
}
const cookieHeader = () => Array.from(jarra, ([k, v]) => k + '=' + v).join('; ');

function cors(req, res) {
  const org = req.headers.origin || '';
  const ok = !org || cfg.origens.includes('*') || cfg.origens.includes(org); // sem Origin: chamada fora do navegador (a chave continua obrigatória)
  if (org && ok) {
    res.setHeader('Access-Control-Allow-Origin', org);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'content-type, x-requested-with, x-hub-chave, x-sorter-base');
    res.setHeader('Access-Control-Allow-Private-Network', 'true');
    res.setHeader('Access-Control-Max-Age', '600');
  }
  return ok;
}
const json = (res, status, o) => { res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
const chaveOk = (req) => {
  const a = Buffer.from(String(req.headers['x-hub-chave'] || '')), b = Buffer.from(cfg.chave);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};
const lerCorpo = (req) => new Promise((ok, erro) => { const p = []; req.on('data', (c) => p.push(c)); req.on('end', () => ok(Buffer.concat(p))); req.on('error', erro); });

const servidor = http.createServer(async (req, res) => {
  const permitido = cors(req, res);
  if (req.method === 'OPTIONS') { res.writeHead(permitido ? 204 : 403); res.end(); return; }
  if (!permitido) return json(res, 403, { code: 403, msg: 'Origem não permitida na ponte (ponte-site.json → origens).' });
  if (!chaveOk(req)) return json(res, 401, { code: 401, msg: 'Chave da ponte do sorter errada ou ausente. Confira no site (Token → Ponte do sorter).' });

  const u = new URL(req.url, 'http://ponte');
  if (u.pathname === '/__ping') {
    let sorter = 'sem resposta';
    try { const r = await fetch(SORTER + '/', { signal: AbortSignal.timeout(6000) }); sorter = 'HTTP ' + r.status; } catch (e) { sorter = String(e && e.cause && e.cause.code || e.message || e); }
    return json(res, 200, { ok: true, versao: VERSAO, sorter: SORTER, respostaSorter: sorter });
  }
  if (!u.pathname.startsWith('/__s/')) return json(res, 404, { code: 404, msg: 'Caminho desconhecido.' });
  const caminho = u.pathname.slice(4) + u.search; // mantém a barra inicial
  if (/^\/sortercmd/i.test(caminho)) return json(res, 403, { code: 403, msg: 'A ponte só consulta: comandos do sorter são bloqueados.' });
  if (!['GET', 'POST'].includes(req.method)) return json(res, 405, { code: 405, msg: 'Só GET e POST.' });

  const h = { 'X-Requested-With': req.headers['x-requested-with'] || 'XMLHttpRequest', Accept: req.headers.accept || '*/*' };
  if (req.headers['content-type']) h['Content-Type'] = req.headers['content-type'];
  const ck = cookieHeader(); if (ck) h.Cookie = ck;
  try {
    const r = await fetch(SORTER + caminho, { method: req.method, headers: h, body: req.method === 'POST' ? await lerCorpo(req) : undefined, redirect: 'manual', signal: AbortSignal.timeout(cfg.esperaMs) });
    guardarCookies(r);
    const corpo = Buffer.from(await r.arrayBuffer());
    res.writeHead(r.status, { 'content-type': r.headers.get('content-type') || 'text/plain', 'cache-control': 'no-store' });
    res.end(corpo);
  } catch (e) {
    json(res, 502, { code: 502, msg: 'A ponte não alcançou o sorter (' + SORTER + '): ' + (e && e.cause && e.cause.code || e.message || e) });
  }
});

servidor.listen(cfg.porta, '127.0.0.1', () => {
  console.log('Ponte do sorter para o site · v' + VERSAO);
  console.log('Ouvindo em http://127.0.0.1:' + cfg.porta + '  →  ' + SORTER);
  console.log('');
  console.log('CHAVE DA PONTE (cole no site, em Token → Ponte do sorter):');
  console.log('   ' + cfg.chave);
  console.log('');
  console.log('Deixe esta janela aberta. Para publicar na tailnet: tailscale serve --bg ' + cfg.porta);
});
