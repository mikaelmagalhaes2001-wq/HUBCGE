// O que o Painel de Recebimento e a tela de TV têm em comum: a conta do dia (previsto = descarregado + pendente),
// o "ainda carregando" e o texto da barra de carregamento. Um lugar só, para as duas telas mostrarem sempre o mesmo número.
(function (root) {
  const nf = (n) => Number(n || 0).toLocaleString('pt-BR');
  const pl = (n, a, b) => `${nf(n)} ${n === 1 ? a : b}`;
  const p2 = (n) => String(n).padStart(2, '0');
  const parte = (a, b) => (b ? Math.min(100, (100 * a) / b) : 0);
  const relogioBR = (ms) => new Date(ms).toLocaleTimeString('pt-BR');
  const decorrido = (ms) => { const s = Math.max(0, Math.round((Date.now() - ms) / 1000)); return s < 60 ? s + ' s' : Math.floor(s / 60) + ' min ' + p2(s % 60) + ' s'; };
  const resumo = () => (root.RECEBIDO ? root.RECEBIDO.resumo(root.D.S.day) : null);

  /** a conta do dia; null enquanto a primeira leitura bipe a bipe não terminou */
  function carteira(escopo) {
    const D = root.D, S = D.S, rec = resumo();
    if (!rec || !rec.completo || !rec.r || !S.A || S.A.day !== S.day || !root.CARTEIRA) return null;
    const n = D.now(), hoje = S.day === root.U.todayWall();
    return root.CARTEIRA.montar({ trips: S.A.trips, r: rec.r, veiculos: rec.veiculos, dia: S.day, agoraSeg: hoje ? n.getUTCHours() * 3600 + n.getUTCMinutes() * 60 + n.getUTCSeconds() : 86399, escopo });
  }
  /** a tela depende do contador neste dia? (dia futuro não: ainda não há o que receber) */
  const conta = () => !!root.RECEBIDO && root.D.S.day <= root.U.todayWall() && (!!resumo() || !root.D.S.demo);
  /** enquanto o contador não fecha, a tela diz "carregando" em vez de mostrar a soma parcial como se fosse o total */
  function carregando() {
    if (!conta()) return false;
    const rec = resumo();
    return !rec || !rec.completo;
  }
  const ocupadoLendo = () => { const rec = resumo(); return carregando() || !!(rec && rec.conferindo); };

  /** barra de carregamento. ui = { ocupado: lendo as viagens agora, buscaEm: desde quando (ms) } → {cls, pct, t, d} ou null */
  function estadoCarga(ui) {
    const S = root.D.S, rec = resumo(), usa = conta();
    if (S.demo && !rec) return null;
    if (!S.A) return ui.ocupado ? { cls: 'lendo', pct: null, t: usa ? 'Carregando · passo 1 de 2: viagens do dia no JMS' : 'Carregando as viagens no JMS', d: decorrido(ui.buscaEm || Date.now()) } : null;
    if (usa) {
      if (!rec || !rec.completo) {
        if (rec && rec.erro) return { cls: 'alerta', pct: rec.candidatos ? parte(rec.feitos, rec.candidatos) : null, t: 'Carregamento parado', d: rec.erro + ' · nova tentativa automática' };
        if (!rec || !rec.candidatos) return { cls: 'lendo', pct: null, t: 'Carregando · passo 2 de 2: procurando os veículos no JMS', d: rec ? decorrido(rec.inicioEm) : '' };
        return { cls: 'lendo', pct: parte(rec.feitos, rec.candidatos), t: 'Carregando · passo 2 de 2: bipes de cada veículo', d: `${nf(rec.feitos)} de ${nf(rec.candidatos)} veículos · ${nf(rec.r ? rec.r.total : 0)} pacotes contados até agora · ${decorrido(rec.inicioEm)}` };
      }
      if (rec.erro) return { cls: 'alerta', pct: 100, t: 'Atualização parada', d: `${rec.erro} · números da leitura das ${relogioBR(rec.lidoEm)} · nova tentativa automática` };
      if (rec.conferindo) return { cls: 'lendo', pct: parte(rec.reconferidos, rec.candidatos), t: 'Conferindo a leitura guardada', d: `${nf(rec.reconferidos)} de ${nf(rec.candidatos)} veículos relidos` };
    }
    if (ui.ocupado) return { cls: 'lendo', pct: null, t: 'Atualizando as viagens no JMS', d: decorrido(ui.buscaEm || Date.now()) + ' · os números continuam na tela' };
    const jms = S.loadedAt ? 'viagens lidas às ' + relogioBR(S.loadedAt.getTime()) : '';
    if (!usa) return { cls: 'ok', pct: 100, t: '✓ Carregamento concluído', d: jms };
    if (rec.falhas || rec.cortado) return { cls: 'alerta', pct: 100, t: 'Carregamento concluído com ressalva', d: rec.falhas ? pl(rec.falhas, 'veículo sem leitura', 'veículos sem leitura') + ' · nova tentativa automática' : 'a lista de viagens do JMS passou do limite' };
    if (rec.semCarga) return { cls: 'lendo', pct: null, t: 'Atualizando', d: 'lendo a carga de ' + pl(rec.semCarga, 'veículo', 'veículos') };
    const hoje = S.day === root.U.todayWall();
    return { cls: 'ok', pct: 100, t: '✓ Carregamento concluído', d: [pl(rec.candidatos, 'veículo lido', 'veículos lidos'), jms, 'bipes conferidos às ' + relogioBR(rec.lidoEm), rec.r && rec.r.ultimo !== null ? 'último bipe ' + root.RECEBIDO.hhmmss(rec.r.ultimo) : '', hoje ? 'atualiza sozinho a cada bipe' : ''].filter(Boolean).join(' · ') };
  }

  /** desenha a barra nos elementos #carga, #cargaT, #cargaD, #cargaP, #cargaB, #cargaI */
  function desenharCarga(ui) {
    const $ = (id) => root.document.getElementById(id), el = $('carga'); if (!el) return;
    const x = estadoCarga(ui);
    el.hidden = !x; if (!x) return;
    el.className = 'carga ' + x.cls + (x.pct === null ? ' solta' : '');
    $('cargaT').textContent = x.t; $('cargaD').textContent = x.d;
    $('cargaP').textContent = x.pct === null ? '' : Math.floor(x.pct) + '%';
    $('cargaI').style.width = x.pct === null ? '' : Math.min(100, x.pct) + '%';
    const trilho = $('cargaB'); if (x.pct === null) trilho.removeAttribute('aria-valuenow'); else trilho.setAttribute('aria-valuenow', String(Math.floor(x.pct)));
  }

  root.carteiraDoPainel = carteira;   // semana, descarga ao vivo e Feishu usam a mesma conta dos cartões
  root.recebimentoCarregando = ocupadoLendo;
  root.RECEBTELA = { resumo, carteira, conta, carregando, estadoCarga, desenharCarga };
})(typeof globalThis !== 'undefined' ? globalThis : this);
