// Hub CGE · usuários, senhas, sessões e grupos (Vercel Functions + Neon Postgres).
// - Senhas: scrypt com sal próprio (nunca guardadas em texto).
// - Sessão: cookie httpOnly assinado com HMAC-SHA256 (AUTH_SECRET), 12 h; trocar a senha ou desativar o usuário derruba as sessões (campo ver).
// - Banco: Neon (Vercel > Storage > Neon). Usa DATABASE_URL (ou POSTGRES_URL), que a Vercel cria ao conectar o banco ao projeto.
//   As tabelas são criadas sozinhas no primeiro uso.
import crypto from 'node:crypto';
import { GRUPOS, SEMPRE, IDS, MODULOS, PADRAO } from './modulos.mjs';

export { GRUPOS, SEMPRE, IDS, MODULOS, PADRAO };
export const COOKIE = 'hub_sess';
const DURACAO = 12 * 3600;

// ---------------------------------------------------------------- banco (Neon Postgres)
const urlBanco = () => process.env.DATABASE_URL || process.env.POSTGRES_URL || '';
export const bancoOk = () => !!urlBanco() || !!adaptador;
export const segredoOk = () => String(process.env.AUTH_SECRET || '').length >= 32;
let adaptador = null, sqlNeon = null, esquema = null;
export const usarAdaptador = (fn) => { adaptador = fn; esquema = null; };   // testes: fn(texto, parametros) -> linhas
export async function sql(texto, params = []) {
  if (adaptador) return adaptador(texto, params);
  if (!sqlNeon) { const { neon } = await import('@neondatabase/serverless'); sqlNeon = neon(urlBanco()); }
  return sqlNeon.query(texto, params);
}
export function garantirEsquema() {
  if (!esquema) esquema = (async () => {
    await sql(`create table if not exists hub_usuarios (login text primary key, nome text not null, grupo text not null, hash text not null, ativo boolean not null default true, ver integer not null default 0, trocar_senha boolean not null default false, criado timestamptz not null default now())`);
    await sql(`create table if not exists hub_grupos (grupo text primary key, telas text not null)`);
    await sql(`create table if not exists hub_limite (chave text primary key, n integer not null, ate timestamptz not null)`);
    await sql(`create table if not exists hub_config (k text primary key, v text)`);
  })().catch((e) => { esquema = null; throw e; });
  return esquema;
}

// ---------------------------------------------------------------- senhas
const scrypt = (senha, sal) => new Promise((ok, erro) => crypto.scrypt(senha, sal, 32, { N: 16384, r: 8, p: 1 }, (e, k) => (e ? erro(e) : ok(k))));
export async function hashSenha(senha) {
  const sal = crypto.randomBytes(16);
  return 'scrypt$16384$8$1$' + sal.toString('base64') + '$' + (await scrypt(senha, sal)).toString('base64');
}
const FALSO = 'scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=';
export async function confereSenha(senha, hash) {
  try {
    const p = String(hash || FALSO).split('$');
    const sal = Buffer.from(p[4], 'base64'), esperado = Buffer.from(p[5], 'base64');
    const k = await scrypt(String(senha), sal);
    return k.length === esperado.length && crypto.timingSafeEqual(k, esperado) && !!hash;
  } catch (_) { return false; }
}
export const senhaForte = (s) => typeof s === 'string' && s.length >= 8 && s.length <= 128;
export const loginOk = (l) => typeof l === 'string' && /^[a-z0-9._-]{3,32}$/.test(l);
export const normLogin = (l) => String(l || '').trim().toLowerCase();

// ---------------------------------------------------------------- sessão (cookie assinado)
const b64u = (b) => Buffer.from(b).toString('base64url');
const hmac = (txt) => crypto.createHmac('sha256', String(process.env.AUTH_SECRET || '')).update(txt).digest();
export function assinar(p) { const corpo = b64u(JSON.stringify(p)); return corpo + '.' + b64u(hmac(corpo)); }
export function verificar(tok) {
  try {
    if (!segredoOk() || !tok) return null;
    const [corpo, ass] = String(tok).split('.'); if (!corpo || !ass) return null;
    const esperado = hmac(corpo), dado = Buffer.from(ass, 'base64url');
    if (dado.length !== esperado.length || !crypto.timingSafeEqual(dado, esperado)) return null;
    const p = JSON.parse(Buffer.from(corpo, 'base64url').toString());
    return p && p.e > Date.now() / 1000 ? p : null;
  } catch (_) { return null; }
}
export function cookieDe(request, nome = COOKIE) {
  const h = request.headers.get('cookie') || '';
  for (const parte of h.split(/;\s*/)) { const i = parte.indexOf('='); if (i > 0 && parte.slice(0, i) === nome) return decodeURIComponent(parte.slice(i + 1)); }
  return '';
}
const local = (request) => /^(localhost|127\.0\.0\.1)(:|$)/.test(new URL(request.url).host);
export function setCookie(request, valor, maxAge = DURACAO) {
  return `${COOKIE}=${encodeURIComponent(valor)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${local(request) ? '' : '; Secure'}`;
}
export const ipDe = (request) => (request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'ip').split(',')[0].trim();

// ---------------------------------------------------------------- usuários e grupos
const cache = { user: new Map(), grupos: null };
export const limparCache = () => { cache.user.clear(); cache.grupos = null; };
const deLinha = (r) => (r ? { login: r.login, nome: r.nome, grupo: r.grupo, hash: r.hash, ativo: r.ativo !== false, ver: Number(r.ver) || 0, trocarSenha: !!r.trocar_senha, criado: r.criado ? new Date(r.criado).getTime() : 0 } : null);
export async function getUser(login, fresco = false) {
  const c = cache.user.get(login);
  if (!fresco && c && Date.now() - c.t < 30000) return c.v;
  await garantirEsquema();
  const v = deLinha((await sql('select * from hub_usuarios where login = $1', [login]))[0]);
  cache.user.set(login, { t: Date.now(), v });
  return v;
}
export async function salvarUser(u) {
  await garantirEsquema();
  await sql(`insert into hub_usuarios (login, nome, grupo, hash, ativo, ver, trocar_senha) values ($1,$2,$3,$4,$5,$6,$7)
    on conflict (login) do update set nome = $2, grupo = $3, hash = $4, ativo = $5, ver = $6, trocar_senha = $7`,
  [u.login, u.nome, u.grupo, u.hash, u.ativo !== false, u.ver || 0, !!u.trocarSenha]);
  cache.user.delete(u.login);
}
export async function apagarUser(login) { await garantirEsquema(); await sql('delete from hub_usuarios where login = $1', [login]); cache.user.delete(login); }
export const totalUsers = async () => { await garantirEsquema(); return Number((await sql('select count(*)::int as n from hub_usuarios'))[0].n) || 0; };
export async function listarUsers() { await garantirEsquema(); return (await sql('select * from hub_usuarios order by login')).map(deLinha); }
export const publico = (u) => ({ login: u.login, nome: u.nome, grupo: u.grupo, ativo: u.ativo !== false, trocarSenha: !!u.trocarSenha, criado: u.criado || 0 });
// Primeiro administrador criado sozinho a partir das variáveis ADMIN_USER / ADMIN_PASSWORD (secretas, só na Vercel; nada disso fica no código).
// Só age enquanto não existe nenhum usuário; depois de criado, trocar a senha no sistema vale e a variável pode ser apagada.
let ja = false;
export async function semearAdmin() {
  if (ja) return false;
  const login = normLogin(process.env.ADMIN_USER), senha = String(process.env.ADMIN_PASSWORD || '');
  if (!loginOk(login) || !senhaForte(senha)) return false;
  if ((await totalUsers()) > 0) { ja = true; return false; }
  if (!(await reservarSetup())) return false;
  try {
    await salvarUser({ login, nome: String(process.env.ADMIN_NAME || login).slice(0, 80), grupo: 'admin', hash: await hashSenha(senha), ativo: true, ver: 0, trocarSenha: false });
    ja = true; return true;
  } catch (e) { await liberarSetup(); throw e; }
}
// primeiro acesso: só uma instância consegue "reservar" a criação do administrador
export async function reservarSetup() { await garantirEsquema(); return (await sql(`insert into hub_config (k, v) values ('setup', '1') on conflict (k) do nothing returning k`)).length > 0; }
export async function liberarSetup() { await garantirEsquema(); await sql(`delete from hub_config where k = 'setup'`); }

export async function getGrupos() {
  if (cache.grupos && Date.now() - cache.grupos.t < 30000) return cache.grupos.v;
  await garantirEsquema();
  const salvo = {}; for (const r of await sql('select * from hub_grupos')) { try { salvo[r.grupo] = JSON.parse(r.telas); } catch (_) {} }
  const v = {}; for (const g of Object.keys(GRUPOS)) if (g !== 'admin') v[g] = (Array.isArray(salvo[g]) ? salvo[g] : PADRAO[g]).filter((id) => IDS.includes(id));
  cache.grupos = { t: Date.now(), v };
  return v;
}
export async function salvarGrupos(novo) {
  await garantirEsquema();
  const v = {};
  for (const g of Object.keys(GRUPOS)) if (g !== 'admin') {
    v[g] = [...new Set((novo[g] || []).filter((id) => IDS.includes(id)))];
    await sql(`insert into hub_grupos (grupo, telas) values ($1,$2) on conflict (grupo) do update set telas = $2`, [g, JSON.stringify(v[g])]);
  }
  cache.grupos = null; return v;
}
export async function modulosDe(grupo) {
  if (grupo === 'admin') return IDS.concat(SEMPRE);
  const g = await getGrupos();
  return [...new Set((g[grupo] || []).concat(SEMPRE))];
}

// ---------------------------------------------------------------- sessão atual (cookie + usuário ainda ativo)
export async function sessaoDe(request) {
  const p = verificar(cookieDe(request)); if (!p) return null;
  const u = await getUser(p.u).catch(() => null);
  if (!u || u.ativo === false || (u.ver || 0) !== p.v) return null;
  return { login: u.login, nome: u.nome, grupo: u.grupo, trocarSenha: !!u.trocarSenha };
}
export async function limitar(chave, max, janela) {
  await garantirEsquema();
  const r = await sql(`insert into hub_limite (chave, n, ate) values ($1, 1, now() + ($2 || ' seconds')::interval)
    on conflict (chave) do update set
      n = case when hub_limite.ate < now() then 1 else hub_limite.n + 1 end,
      ate = case when hub_limite.ate < now() then now() + ($2 || ' seconds')::interval else hub_limite.ate end
    returning n`, [chave, String(janela)]);
  return Number(r[0].n) <= max;
}
export const novaSessao = (u) => assinar({ u: u.login, g: u.grupo, v: u.ver || 0, e: Math.floor(Date.now() / 1000) + DURACAO });
