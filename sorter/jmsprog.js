'use strict';
/* BARRA DE LEITURA DO JMS, igual em todos os módulos (pedido do usuário, 29/11/2026). Fica na pasta sorter porque os apps
   do sorter (Windows e celular) levam essa pasta inteira.
   Conta as consultas ao JMS que a própria tela faz (direto ou por dentro da aba do JMS). A porcentagem só aparece quando o
   total é conhecido: o módulo informa (JMSProg.etapa) ou já tem a própria barra, que é espelhada. Sem total conhecido, a
   barra fica em movimento e mostra quantas consultas responderam: porcentagem inventada não aparece. */
(function () {
  if (window.JMSProg) return;
  const JMS = 'gw.jtjms-br.com';
  const CALMA = 1500, FICA = 4000, LENTA = 20000;
  // A barra NÃO aparece a cada atualização automática: só na carga inicial da tela, quando ela é grande (GRANDE consultas ou mais de
  // DEMORA ms), ou quando o módulo avisa que está numa tarefa longa (JMSProg.etapa) ou mostra a própria barra de progresso.
  const GRANDE = 12, DEMORA = 6000, JANELA_INICIAL = 25000;
  const carregadoEm = Date.now(), JANELA_RAJADA = 3000;   // "grande" = muitas consultas disparadas nos primeiros 3 s, ou uma consulta que demora
  const BARRAS = ['barra', 'smfProgBarra'];                    // barras próprias dos módulos (largura em %)
  let abertas = new Map(), feitas = 0, falhas = 0, inicio = 0, parouEm = 0, seq = 0;
  let informado = null, caixa = null, relogio = null, dispensado = false, mostrando = false, inicialFeito = false, rajada = 0;

  const nf = (n) => Number(n || 0).toLocaleString('pt-BR');
  const tempo = (ms) => { const s = Math.round(ms / 1000); return s < 60 ? s + ' s' : Math.floor(s / 60) + ' min ' + String(s % 60).padStart(2, '0') + ' s'; };

  function montar() {
    if (caixa || !document.body) return caixa;
    const estilo = document.createElement('style');
    estilo.textContent = '.jmsp{position:fixed;left:50%;bottom:12px;transform:translateX(-50%);z-index:2147483000;width:min(460px,calc(100vw - 24px));box-sizing:border-box;background:#1d2733;color:#fff;border-radius:10px;padding:9px 12px 10px;font:12px/1.35 system-ui,Segoe UI,Roboto,sans-serif;box-shadow:0 6px 22px rgba(0,0,0,.28);pointer-events:none;text-align:left}'
      + '.jmsp[hidden]{display:none}.jmsp-l{display:flex;gap:10px;align-items:baseline;justify-content:space-between}.jmsp-t{font-weight:600;min-width:0}.jmsp-p{font-variant-numeric:tabular-nums;font-weight:700;white-space:nowrap}'
      + '.jmsp-d{color:#b9c4d0;margin-top:1px;font-variant-numeric:tabular-nums}.jmsp-x{pointer-events:auto;background:none;border:0;color:#b9c4d0;font:inherit;cursor:pointer;padding:0 0 0 2px;margin:0;min-width:0;width:auto;height:auto;box-shadow:none}'
      + '.jmsp-b{height:6px;margin-top:7px;border-radius:3px;background:rgba(255,255,255,.16);overflow:hidden}.jmsp-b i{display:block;height:100%;width:0;border-radius:3px;background:#4c8dff;transition:width .25s}'
      + '.jmsp.solta .jmsp-b i{width:35%;animation:jmsp 1.3s ease-in-out infinite;transition:none}.jmsp.ok .jmsp-b i{background:#2e9d5b}.jmsp.falha .jmsp-b i{background:#e0a33a}'
      + '@keyframes jmsp{0%{margin-left:-35%}100%{margin-left:100%}}@media print{.jmsp{display:none}}';
    caixa = document.createElement('div');
    caixa.className = 'jmsp'; caixa.hidden = true; caixa.setAttribute('role', 'status');
    caixa.innerHTML = '<div class="jmsp-l"><span class="jmsp-t"></span><span><span class="jmsp-p"></span> <button type="button" class="jmsp-x" aria-label="Esconder a barra de leitura">✕</button></span></div><div class="jmsp-d"></div><div class="jmsp-b" role="progressbar" aria-valuemin="0" aria-valuemax="100"><i></i></div>';
    caixa.querySelector('.jmsp-x').addEventListener('click', () => { dispensado = true; caixa.hidden = true; });
    document.head.appendChild(estilo); document.body.appendChild(caixa);
    return caixa;
  }

  /** barra própria do módulo em andamento (entre 0 e 100) */
  function daTela() {
    for (const id of BARRAS) {
      const el = document.getElementById(id); if (!el) continue;
      const w = String(el.style.width || ''); if (!w.endsWith('%')) continue;
      const v = parseFloat(w); if (v > 0 && v < 100) return v;
    }
    return null;
  }

  function deveMostrar(agora) {
    if (informado || daTela() !== null) return true;                         // tarefa longa avisada pelo módulo
    if (inicialFeito) return false;                                           // depois da carga inicial: atualizações automáticas não aparecem
    const maisAntiga = abertas.size ? Math.min.apply(null, Array.from(abertas.values())) : agora;
    return rajada >= GRANDE || agora - maisAntiga > DEMORA;                   // carga inicial grande, ou alguma consulta demorando
  }
  function desenhar() {
    // quem informou o total e parou de informar não prende a barra
    if (informado && !abertas.size && Date.now() - informado.em > 60000) { informado = null; talvezParar(); }
    const agora = Date.now(), lendo = abertas.size > 0 || !!informado || (parouEm && agora - parouEm < CALMA);
    if (!inicio) return parar();
    if (!inicialFeito && agora - carregadoEm > JANELA_INICIAL) inicialFeito = true;
    if (!mostrando && deveMostrar(agora)) mostrando = true;
    if (inicialFeito && !informado && daTela() === null) mostrando = false;
    if (!mostrando && !lendo && parouEm && agora - parouEm >= CALMA) inicialFeito = true;   // a 1ª leitura terminou sem ser grande: o resto são atualizações
    if (!mostrando) { if (caixa) caixa.hidden = true; return; }
    if (!montar()) return;
    let texto, detalhe, pct = null, classe = '';
    const contagem = () => [feitas ? nf(feitas) + (feitas === 1 ? ' consulta respondida' : ' consultas respondidas') : '', abertas.size ? nf(abertas.size) + ' aguardando' : '', falhas ? nf(falhas) + (falhas === 1 ? ' falhou' : ' falharam') : ''].filter(Boolean).join(' · ');
    if (lendo) {
      if (informado && informado.total > 0) { pct = Math.min(100, (100 * informado.feitas) / informado.total); texto = informado.texto || 'Lendo o JMS'; detalhe = [informado.emPorcento ? '' : nf(informado.feitas) + ' de ' + nf(informado.total), contagem()].filter(Boolean).join(' · '); }
      else { pct = daTela(); texto = (informado && informado.texto) || 'Lendo o JMS'; detalhe = contagem() || 'consultando'; }
      detalhe += ' · ' + tempo(agora - inicio);
      const maisAntiga = Math.min.apply(null, Array.from(abertas.values()).concat([agora]));
      if (agora - maisAntiga > LENTA) detalhe += ' · o JMS está demorando a responder';
    } else {
      if (agora - parouEm > CALMA + FICA) { inicio = 0; inicialFeito = true; mostrando = false; return parar(); }
      classe = falhas ? 'falha' : 'ok'; pct = 100;
      texto = falhas ? 'Leitura do JMS terminou com consultas que falharam' : 'Leitura do JMS concluída';
      detalhe = contagem() + ' · ' + tempo(parouEm - inicio);
    }
    if (falhas && lendo) classe = 'falha';
    caixa.className = 'jmsp ' + classe + (pct === null ? ' solta' : '');
    caixa.querySelector('.jmsp-t').textContent = texto;
    caixa.querySelector('.jmsp-d').textContent = detalhe;
    caixa.querySelector('.jmsp-p').textContent = pct === null ? '' : Math.floor(pct) + '%';
    const trilho = caixa.querySelector('.jmsp-b'), cheio = trilho.firstChild;
    cheio.style.width = pct === null ? '' : pct + '%';
    if (pct === null) trilho.removeAttribute('aria-valuenow'); else trilho.setAttribute('aria-valuenow', String(Math.floor(pct)));
    // consulta única e rápida não pisca a barra
    caixa.hidden = dispensado || (agora - inicio < 700 && !informado);
  }
  function parar() { if (relogio) { clearInterval(relogio); relogio = null; } if (caixa) caixa.hidden = true; }
  function ligar() {
    const agora = Date.now();
    if (!inicio || (parouEm && agora - parouEm >= CALMA)) { inicio = agora; feitas = 0; falhas = 0; dispensado = false; mostrando = false; rajada = 0; }
    parouEm = 0;
    if (!relogio) relogio = setInterval(desenhar, 300);
  }
  const talvezParar = () => { if (!abertas.size && !informado) parouEm = Date.now(); };
  function abrir() { ligar(); const id = ++seq; abertas.set(id, Date.now()); if (Date.now() - inicio <= JANELA_RAJADA) rajada++; return id; }
  function fechar(id, falhou) { if (!abertas.delete(id)) return; if (falhou === true) falhas++; else if (falhou === false) feitas++; talvezParar(); }

  window.JMSProg = {
    /** o módulo informa o total conhecido: etapa(feitas, total, 'texto'); emPorcento esconde o "x de y" */
    etapa(feitasDaEtapa, total, texto, emPorcento) { ligar(); informado = { feitas: Math.max(0, Number(feitasDaEtapa) || 0), total: Math.max(0, Number(total) || 0), texto: texto || '', emPorcento: !!emPorcento, em: Date.now() }; desenhar(); },
    fim() { if (!informado) return; informado = null; talvezParar(); },
    estado: () => ({ abertas: abertas.size, feitas, falhas, informado: informado && Object.assign({}, informado) })
  };

  const abortou = (e) => !!e && (e.name === 'AbortError' || /abort|interrompid/i.test(String(e.message || e)));

  // consulta direta
  const original = window.fetch;
  if (typeof original === 'function') window.fetch = function (alvo, opcoes) {
    const url = typeof alvo === 'string' ? alvo : (alvo && (alvo.url || alvo.href)) || '';
    const p = original.apply(this, arguments);
    if (!String(url).includes(JMS)) return p;
    const id = abrir();
    p.then((r) => fechar(id, !r.ok), (e) => fechar(id, abortou(e) ? null : true));
    return p;
  };

  // consulta feita por dentro da aba do JMS
  const sc = window.chrome && window.chrome.scripting;
  if (sc && typeof sc.executeScript === 'function') {
    const injetar = sc.executeScript;
    const embrulho = function (pedido, retorno) {
      const p = injetar.apply(sc, arguments);
      let doJms = false;
      try { doJms = !!pedido && (JSON.stringify(pedido.args || []).includes(JMS) || String(pedido.func || '').includes(JMS)); } catch (_) {}
      if (!doJms || retorno || !p || typeof p.then !== 'function') return p;
      const id = abrir();
      p.then((s) => { const r = s && s[0] && s[0].result; fechar(id, !r || !!r.erro || r.ok === false || Number(r.status) >= 400); }, (e) => fechar(id, abortou(e) ? null : true));
      return p;
    };
    try { sc.executeScript = embrulho; } catch (_) {}
  }
})();
