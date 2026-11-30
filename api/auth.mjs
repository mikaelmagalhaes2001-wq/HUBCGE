// Hub CGE · API de usuários: /api/auth?a=<ação>
//   públicas:  estado, primeiro, login, logout
//   logado:    me, senha
//   admin:     usuarios, usuario, usuario-apagar, grupos, grupos-salvar
import * as A from '../lib-server/auth.mjs';

const json = (status, o, extra) => {
  const h = new Headers({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  if (extra) for (const [k, v] of extra) h.append(k, v);
  return new Response(JSON.stringify(o), { status, headers: h });
};
const erro = (status, msg) => json(status, { ok: false, msg });
const MSG_LOGIN = 'Usuário ou senha inválidos.';

async function handler(request) {
  const url = new URL(request.url), acao = url.searchParams.get('a') || '';
  const post = request.method === 'POST';
  if (post) { // só aceita chamadas feitas pelas páginas deste mesmo site
    const org = request.headers.get('origin');
    if (org && org !== url.origin) return erro(403, 'Origem não permitida.');
    if (!/application\/json/i.test(request.headers.get('content-type') || '')) return erro(415, 'Use JSON.');
  }
  if (acao === 'estado') {
    let configurado = false, banco = A.bancoOk();
    if (banco && A.segredoOk()) { try { await A.semearAdmin(); } catch (_) { /* o erro aparece abaixo, ao contar os usuários */ } }
    if (banco) { try { configurado = (await A.totalUsers()) > 0; } catch (e) { return json(200, { banco: true, segredo: A.segredoOk(), configurado: false, erroBanco: String(e.message || e).slice(0, 200) }); } }
    return json(200, { banco, segredo: A.segredoOk(), configurado, codigo: !!process.env.SETUP_CODE, adminEnv: !!(process.env.ADMIN_USER && process.env.ADMIN_PASSWORD) });
  }
  if (!A.bancoOk() || !A.segredoOk()) return erro(503, 'Sistema de usuários ainda não configurado (banco Neon e AUTH_SECRET). Veja SITE.md.');

  const corpo = post ? await request.json().catch(() => ({})) : {};
  try {
    // ------------------------------------------------ público
    if (acao === 'primeiro' && post) {
      const ip = A.ipDe(request);
      if (!(await A.limitar('setup:' + ip, 10, 900))) return erro(429, 'Muitas tentativas. Espere alguns minutos.');
      const codigo = String(process.env.SETUP_CODE || '');
      if (codigo.length < 8) return erro(503, 'Defina SETUP_CODE (8+ caracteres) nas variáveis da Vercel.');
      const dado = Buffer.from(String(corpo.codigo || '')), esp = Buffer.from(codigo);
      const crypto = await import('node:crypto');
      if (dado.length !== esp.length || !crypto.timingSafeEqual(dado, esp)) return erro(403, 'Código de configuração incorreto.');
      if ((await A.totalUsers()) > 0) return erro(409, 'O administrador já foi criado.');
      const login = A.normLogin(corpo.user);
      if (!A.loginOk(login)) return erro(400, 'Usuário: 3 a 32 letras minúsculas, números, ponto, hífen ou _.');
      if (!A.senhaForte(corpo.senha)) return erro(400, 'A senha precisa ter de 8 a 128 caracteres.');
      if (!(await A.reservarSetup())) return erro(409, 'O administrador já foi criado.');
      try {
        const u = { login, nome: String(corpo.nome || login).trim().slice(0, 80) || login, grupo: 'admin', hash: await A.hashSenha(corpo.senha), ativo: true, ver: 0, trocarSenha: false };
        await A.salvarUser(u);
        return json(200, { ok: true }, [['set-cookie', A.setCookie(request, A.novaSessao(u))]]);
      } catch (e) { await A.liberarSetup(); throw e; }
    }
    if (acao === 'login' && post) {
      await A.semearAdmin().catch(() => {});
      const login = A.normLogin(corpo.user), ip = A.ipDe(request);
      if (!(await A.limitar('ip:' + ip, 20, 900)) || !(await A.limitar('user:' + login, 8, 900))) return erro(429, 'Muitas tentativas. Espere 15 minutos e tente de novo.');
      const u = A.loginOk(login) ? await A.getUser(login, true) : null;
      const certo = await A.confereSenha(corpo.senha, u && u.hash);
      if (!u || !certo || u.ativo === false) return erro(401, MSG_LOGIN);
      return json(200, { ok: true, trocarSenha: !!u.trocarSenha }, [['set-cookie', A.setCookie(request, A.novaSessao(u))]]);
    }
    if (acao === 'logout') return json(200, { ok: true }, [['set-cookie', A.setCookie(request, '', 0)]]);

    // ------------------------------------------------ logado
    const sess = await A.sessaoDe(request);
    if (!sess) return json(401, { ok: false, msg: 'Faça login.' }, [['x-hub-auth', 'required']]);

    if (acao === 'me') {
      const modulos = await A.modulosDe(sess.grupo);
      return json(200, { ok: true, user: { login: sess.login, nome: sess.nome, grupo: sess.grupo, grupoNome: A.GRUPOS[sess.grupo] || sess.grupo }, modulos, trocarSenha: sess.trocarSenha, catalogo: A.MODULOS });
    }
    if (acao === 'senha' && post) {
      const u = await A.getUser(sess.login, true);
      if (!(await A.limitar('senha:' + sess.login, 8, 900))) return erro(429, 'Muitas tentativas. Espere alguns minutos.');
      if (!(await A.confereSenha(corpo.atual, u.hash))) return erro(403, 'A senha atual está errada.');
      if (!A.senhaForte(corpo.nova)) return erro(400, 'A nova senha precisa ter de 8 a 128 caracteres.');
      if (corpo.nova === corpo.atual) return erro(400, 'A nova senha precisa ser diferente da atual.');
      u.hash = await A.hashSenha(corpo.nova); u.ver = (u.ver || 0) + 1; u.trocarSenha = false;
      await A.salvarUser(u);
      return json(200, { ok: true }, [['set-cookie', A.setCookie(request, A.novaSessao(u))]]);
    }

    // ------------------------------------------------ só admin
    if (sess.grupo !== 'admin') return erro(403, 'Só o administrador pode fazer isso.');
    if (acao === 'usuarios') return json(200, { ok: true, usuarios: (await A.listarUsers()).map(A.publico), grupos: A.GRUPOS });
    if (acao === 'usuario' && post) {
      const login = A.normLogin(corpo.login);
      if (!A.loginOk(login)) return erro(400, 'Usuário: 3 a 32 letras minúsculas, números, ponto, hífen ou _.');
      if (!Object.prototype.hasOwnProperty.call(A.GRUPOS, corpo.grupo)) return erro(400, 'Grupo inválido.');
      const atual = await A.getUser(login, true);
      const u = atual || { login, hash: '', ativo: true, ver: 0, trocarSenha: true };
      u.nome = String(corpo.nome || login).trim().slice(0, 80) || login;
      u.grupo = corpo.grupo; u.ativo = corpo.ativo !== false;
      if (corpo.senha) {
        if (!A.senhaForte(corpo.senha)) return erro(400, 'A senha precisa ter de 8 a 128 caracteres.');
        u.hash = await A.hashSenha(corpo.senha); u.trocarSenha = corpo.trocarSenha !== false; u.ver = (u.ver || 0) + 1;
      } else if (!atual) return erro(400, 'Informe a senha inicial do novo usuário.');
      // não deixa o sistema sem administrador ativo (nem o admin se rebaixar/desativar sozinho)
      if (atual && atual.grupo === 'admin' && (u.grupo !== 'admin' || !u.ativo)) {
        const outros = (await A.listarUsers()).filter((x) => x.login !== login && x.grupo === 'admin' && x.ativo !== false);
        if (!outros.length) return erro(409, 'Precisa existir pelo menos um administrador ativo.');
      }
      if (atual && (u.grupo !== atual.grupo || !u.ativo)) u.ver = (u.ver || 0) + 1;   // derruba as sessões abertas
      await A.salvarUser(u);
      return json(200, { ok: true, usuario: A.publico(u) });
    }
    if (acao === 'usuario-apagar' && post) {
      const login = A.normLogin(corpo.login);
      if (login === sess.login) return erro(409, 'Você não pode apagar o próprio usuário.');
      const u = await A.getUser(login, true); if (!u) return erro(404, 'Usuário não encontrado.');
      if (u.grupo === 'admin') {
        const outros = (await A.listarUsers()).filter((x) => x.login !== login && x.grupo === 'admin' && x.ativo !== false);
        if (!outros.length) return erro(409, 'Precisa existir pelo menos um administrador ativo.');
      }
      await A.apagarUser(login);
      return json(200, { ok: true });
    }
    if (acao === 'grupos') return json(200, { ok: true, grupos: await A.getGrupos(), nomes: A.GRUPOS, catalogo: A.MODULOS });
    if (acao === 'grupos-salvar' && post) return json(200, { ok: true, grupos: await A.salvarGrupos(corpo.grupos || {}) });
    return erro(404, 'Ação desconhecida.');
  } catch (e) {
    return erro(500, 'Erro no servidor: ' + String(e && e.message || e).slice(0, 200));
  }
}
export const GET = handler, POST = handler;
