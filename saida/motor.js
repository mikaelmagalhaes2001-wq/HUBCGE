'use strict';
/* MOTOR DO PISO (página invisível). Roda o painel e o piso sem ninguém olhando: decide quando ler de novo, publica o andamento
   para as telas e atende os botões (Atualizar, Parar e planilhas). Só existe com ?motor=1. */
(function () {
  if (!window.__MOTOR) return;
  const PAINEL_MIN = 5, SEM_SUCESSO_MIN = 1, RECICLAR_H = 24, TRAVADO_MIN = 20;
  let marca = '', marcaEm = Date.now();
  const U = window.PISOUI.estado, ligadoEm = Date.now();
  let ultima = Date.now(), reciclando = false, assinatura = '', publicadoEm = 0;

  // o painel da tela tem o próprio relógio de atualização (escolha do usuário); no motor quem decide é o toque abaixo
  window.auto = function () {};
  window.rastrear = async function () {}; // o rastreio por GPS (Techis) é da tela: o motor não entra em site de rastreio
  const direto = window.fetch.bind(window);
  window.fetchJms = async function (url, init) {
    if (init.signal && init.signal.aborted) throw new C.Cancelado('Cancelado');
    const { signal, ...ini } = init;
    const r = await window.__pedirSW({ tipo: 'jmsFetch', url, init: ini }).catch(e => ({ erro: String(e.message || e) }));
    if (signal && signal.aborted) throw new C.Cancelado('Cancelado');
    if (r.semAba) return direto(url, init);
    if (r.erro) throw new TypeError(r.erro);
    return { status: r.status, ok: r.ok, text: async () => r.texto, json: async () => JSON.parse(r.texto) };
  };

  // um ciclo = ler as viagens do dia (painel) e, no fim dela, o piso (o painel chama PISOUI.auto, que respeita o intervalo do piso)
  function toque() {
    const agoraMs = Date.now();
    // trava de segurança: uma consulta que nunca responde deixaria o motor "ocupado" para sempre. Sem nenhum avanço por TRAVADO_MIN, religa.
    const agoraMarca = [S.busy, U.busy, U.msg, U.prog, U.quando, S.quando && S.quando.getTime(), $('refBarI') && $('refBarI').style.width].join('|');
    if (agoraMarca !== marca) { marca = agoraMarca; marcaEm = agoraMs; }
    else if ((S.busy || U.busy) && agoraMs - marcaEm > TRAVADO_MIN * 60000 && !reciclando) { reciclando = true; window.__pedirSW({ tipo: 'piso:reciclar' }).catch(() => { reciclando = false; }); return; }
    if (!U.busy && !S.busy && !(window.BacklogMotor && window.BacklogMotor.ocupado()) && agoraMs - ligadoEm > RECICLAR_H * 3600000 && !reciclando) { reciclando = true; window.__pedirSW({ tipo: 'piso:reciclar' }).catch(() => { reciclando = false; }); return; }
    if (S.busy) return;
    const espera = (!S.items || S.err ? SEM_SUCESSO_MIN : PAINEL_MIN) * 60000;
    if (agoraMs - ultima < espera - 5000) return;
    ultima = agoraMs;
    S.cfg.gps = false; // o rastreio por GPS é da tela; o motor não precisa dele
    const hoje = opDayStr(wallNow()); if (S.day !== hoje) { S.day = hoje; S.items = null; S.A = null; S.quando = null; }
    coletar();
  }
  setInterval(toque, 60000);

  function situacao() {
    return { ligadoEm, dias: U.dias, sc: String(S.cfg.sc), ocupado: !!U.busy, msg: U.msg || '', prog: Math.round((U.prog || 0) * 100) / 100, quando: U.quando || null,
      temDados: !!(U.R && U.P && !U.antigo), falhas: U.falhas.length, exemplos: U.falhas.slice(0, 3), erro: S.err || '', erroFoto: U.erroFoto || '' };
  }
  async function publicar(forcar) {
    const s = situacao(), a = JSON.stringify(s), t = Date.now();
    if (!forcar && a === assinatura && t - publicadoEm < 30000) return; // sem novidade: só um sinal de vida a cada 30 s
    assinatura = a; publicadoEm = t;
    try { await chrome.storage.local.set({ pisoStatus: Object.assign(s, { vivo: t }) }); } catch (_) {}
  }
  setInterval(() => publicar(false), 2000);

  const emBase64 = bytes => { const u = new Uint8Array(bytes); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); };
  async function planilha(qual) {
    if (!(U.R && U.P && !U.antigo)) return { erro: 'o motor ainda está lendo; tente de novo quando a primeira leitura terminar' };
    if (qual !== 'lista' && !U.busy) window.PISOUI.recalcular(false);
    const specs = qual === 'lista' ? window.PISOUI.listaPacotes() : window.PISOUI.abas();
    const wb = new ExcelJS.Workbook(); wb.creator = 'Painel CGE'; abasEmWb(wb, specs);
    const b64 = emBase64(await wb.xlsx.writeBuffer());
    if (b64.length > 60000000) return { erro: 'planilha grande demais para transferir (' + Math.round(b64.length / 1e6) + ' MB)' };
    return { nome: (qual === 'lista' ? 'piso_pacotes_' : 'piso_') + S.cfg.sc + '_' + dayStr(wallNow()) + '.xlsx', b64 };
  }

  chrome.runtime.onMessage.addListener((m, sender, resp) => {
    if (!m || m.para !== 'motor' || !sender || sender.id !== chrome.runtime.id) return false;
    if (m.tipo === 'toque') { toque(); publicar(false); resp({ ok: true }); return false; }
    if (m.tipo === 'atualizar') {
      const d = m.arg && Number(m.arg.dias); if (d && d !== U.dias && !U.busy) { U.dias = d; U.R = null; U.antigo = null; }
      if (!U.busy) { if (!S.items) { ultima = 0; toque(); } else window.PISOUI.coletar(); }
      publicar(true); resp({ ok: true }); return false;
    }
    if (m.tipo === 'parar') { if (U.ctrl) U.ctrl.abort(); resp({ ok: true }); return false; }
    if (m.tipo === 'planilha') { planilha(m.arg && m.arg.qual).then(resp, e => resp({ erro: String(e.message || e) })); return true; }
    return false;
  });
  // janela de dias escolhida numa tela continua valendo depois que o motor religa
  chrome.storage.local.get(['pisoDias']).then(v => { if (v.pisoDias && !U.busy) U.dias = Number(v.pisoDias) || U.dias; publicar(true); }).catch(() => {});
})();
