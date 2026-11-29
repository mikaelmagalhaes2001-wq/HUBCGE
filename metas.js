'use strict';
/* Indicadores operacionais do SC: regra de cálculo, fonte no JMS, meta, leitura (maior/menor é melhor), prazo (D-1/D-2) e peso no ranking.
   Fonte: "Onboarding – Indicadores v1" (Operações). Um só lugar para as metas: os módulos e a página Indicadores leem daqui.
   Valores em fração (0,94 = 94%) quando un = '%'; ppm, pontos, horas ou dias nos demais. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(); else root.Metas = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  // dir: 'max' = quanto maior, melhor (meta é um piso) · 'min' = quanto menor, melhor (meta é um teto)
  var IND = [
    { id: 'sc_sc', nome: 'Taxa de Expedição SC–SC', grupo: 'principal', prazo: 'D-2', un: '%', dir: 'max', meta: 0.94, peso: 10,
      regra: 'Qtd expedida no prazo ÷ (Qtd de expedições processadas SC − sem rota primária − sem rota planejada)',
      jms: 'Indicadores de Negócios → Prazo → Taxa de Expedição SC–SC', modulo: 'scsc.html' },
    { id: 'sc_dc', nome: 'Taxa de Expedição SC–DC', grupo: 'principal', prazo: 'D-2', un: '%', dir: 'max', meta: 0.93, peso: 10,
      regra: 'Qtd expedida no prazo DC ÷ (Qtd processada DC − sem rota secundária)',
      jms: 'Indicadores de Negócios → Prazo → Taxa de Expedição SC–DC', modulo: 'prazo.html' },
    { id: 'erro_envio', nome: 'Erro de Envio', grupo: 'principal', prazo: 'D-1', un: '%', dir: 'min', meta: 0.01, peso: 10,
      regra: 'Qtd de envio errado ÷ (Qtd processada SC − sem roteirização SC − anomalia de 1º segmento)',
      jms: 'Indicadores de Negócios → Prazo → Taxa de Erro de Envio', modulo: null },
    { id: 'erro_triagem', nome: 'Erro de Triagem', grupo: 'principal', prazo: 'D-1', un: '%', dir: 'min', meta: 0.005, peso: 10,
      regra: 'Qtd de envio errado DC ÷ Qtd processada DC',
      jms: 'Indicadores de Negócios → Operação → Taxa de Triagem Errada', modulo: null },
    { id: 'eficiencia', nome: 'Eficiência', grupo: 'principal', prazo: 'D-1', un: 'pac/pessoa', dir: 'max', meta: 900, metaB: 800, peso: 30,
      regra: 'Qtd total processada ÷ Qtd de empregados operacionais (só auxiliares operacionais CLT J&T, diaristas e temporários)',
      jms: 'Cabine de dados → Categoria de Transferência → Análise de entrada e saída de transbordo novo (funcionários: RH da unidade)', modulo: 'previsao.html' },
    { id: 'avaria', nome: 'Avaria', grupo: 'principal', prazo: 'D-1', un: 'ppm', dir: 'min', meta: 120, peso: 10,
      regra: '(Qtd de avarias ÷ Qtd processada) × 1.000.000',
      jms: 'Qualidade de serviço → Gerenciamento de Relatórios → Relatório de Taxa de Avaria', modulo: 'avaria.html' },
    { id: 'extravio', nome: 'Extravio', grupo: 'principal', prazo: 'D-1', un: 'ppm', dir: 'min', meta: 800, peso: 20,
      regra: '(Qtd de extravios ÷ Qtd processada) × 1.000.000',
      jms: 'Qualidade de serviço → Gerenciamento de Relatórios → Relatório de Taxa de Extravio', modulo: 'extravio.html' },
    // complementares (sem peso no ranking)
    { id: 'falta_bip', nome: 'Falta de Bip', grupo: 'complementar', un: '%', dir: 'min', meta: 0.01, peso: 0,
      regra: 'Pacotes sem o registro operacional de recebimento e expedição esperado no sistema',
      jms: 'Indicadores de Negócios → Operação → Relatório de Falta de bipagem → Varredura perdida de chegada e partida do Centro novo', modulo: 'painel.html' },
    { id: 'shipping', nome: 'Shipping Time', grupo: 'complementar', un: 'h', dir: 'min', meta: 20, peso: 0,
      regra: 'Tempo médio entre o recebimento e a expedição dos pacotes no SC',
      jms: 'Indicadores de Negócios → Prazo → Shipping Time', modulo: null },
    { id: 'lotes', nome: 'Criação de Lotes', grupo: 'complementar', un: '%', dir: 'max', meta: 0.90, peso: 0,
      regra: 'Pacotes corretamente inseridos nos lotes necessários para continuidade do fluxo',
      jms: 'Indicadores de Negócios → Operação → Relatório de Falta de bipagem → Taxa de formação de sacos na Saída', modulo: null },
    { id: 'sem_mov', nome: 'Pacotes Sem Movimentação', grupo: 'complementar', un: 'dias', dir: 'min', meta: 3, peso: 0,
      regra: 'Pacotes que ficam por períodos prolongados sem novos registros operacionais (aging)',
      jms: 'Indicadores de Negócios → Operação → Monitoramento de Movimentação em tempo real', modulo: 'semmov.html' },
    { id: 'exp_nao_chegou', nome: 'Expedido, mas não chegou', grupo: 'complementar', un: '', dir: null, meta: null, peso: 0,
      regra: 'Pacotes com saída registrada e sem evidência de recebimento (validar antes de confirmar extravio)',
      jms: 'Qualidade de serviço → Gestão de anormalidades → Gestão de pacote problemático → Monitoramento', modulo: 'radar.html' },
    { id: 'sem_id', nome: 'Pacotes Sem Identificação', grupo: 'complementar', un: '', dir: null, meta: null, peso: 0,
      regra: 'Pacotes com problemas na etiqueta (sem identificação confiável)',
      jms: 'Qualidade de serviço → Gestão de anormalidades → Gestão de pedidos com falta de informação', modulo: null }
  ];
  var POR_ID = {}; IND.forEach(function (i) { POR_ID[i.id] = i; });

  var pct = function (v, d) { return (v * 100).toLocaleString('pt-BR', { minimumFractionDigits: d == null ? 1 : d, maximumFractionDigits: d == null ? 1 : d }) + '%'; };
  var num = function (v, d) { return Number(v).toLocaleString('pt-BR', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }); };
  function fmt(i, v, d) {
    if (v == null || v === '' || isNaN(v)) return '—';
    if (i.un === '%') return pct(v, d == null ? (i.meta < 0.02 ? 2 : 1) : d);
    return num(v, d == null ? (i.un === 'h' || i.un === 'dias' ? 1 : 0) : d) + (i.un === 'ppm' ? ' por milhão' : i.un === 'h' ? ' h' : i.un === 'dias' ? ' dias' : '');
  }
  function metaDe(id, grupoSC) { var i = POR_ID[id]; return id === 'eficiencia' && grupoSC === 'B' ? i.metaB : i.meta; }
  function metaTxt(id, grupoSC) {
    var i = POR_ID[id], m = metaDe(id, grupoSC); if (m == null) return '';
    var d = i.un === '%' ? (m < 0.02 ? 2 : 0) : 0;
    return 'Meta ' + (i.dir === 'max' ? '≥ ' : '≤ ') + fmt(i, m, d).replace(/,00(?=%)/, '').replace(/^(\d+),0%$/, '$1%');
  }
  /** Atingiu a meta? null se o indicador não tem meta ou o valor não é número. */
  function atingiu(id, v, grupoSC) {
    var i = POR_ID[id], m = metaDe(id, grupoSC);
    if (!i || m == null || v == null || v === '' || isNaN(v)) return null;
    return i.dir === 'max' ? v >= m : v <= m;
  }
  /** Pontuação do ranking (0 a 120). mínima = limite abaixo do qual é 0; meta = 100 pontos; desafio = 120 pontos.
   *  Entre mínima e meta: 100 × (resultado − mínima) ÷ (meta − mínima). Entre meta e desafio: 100 + 20 × (resultado − meta) ÷ (desafio − meta).
   *  Funciona nas duas leituras (maior ou menor é melhor) trabalhando com a distância "boa". Devolve null se faltar dado. */
  function pontuar(v, p) {
    if (v == null || v === '' || isNaN(v) || p.min == null || p.meta == null || p.desafio == null || p.min === '' || p.desafio === '') return null;
    var s = p.meta >= p.min ? 1 : -1; // s = 1 → maior é melhor
    var r = (v - p.min) * s, m = (p.meta - p.min) * s, d = (p.desafio - p.min) * s;
    if (m <= 0 || d <= m) return null;
    if (r < 0) return 0;
    if (r >= d) return 120;
    if (r >= m) return 100 + 20 * (r - m) / (d - m);
    return 100 * r / m;
  }
  /** Ranking = soma de (peso/100 × pontos). pontos: {id: número|null}. Se algum indicador não tiver pontos, devolve parcial e a lista de pendentes. */
  function ranking(pontos) {
    var tot = 0, pend = [], usado = 0;
    IND.filter(function (i) { return i.peso > 0; }).forEach(function (i) {
      var p = pontos[i.id]; if (p == null) { pend.push(i.id); return; }
      tot += i.peso / 100 * p; usado += i.peso;
    });
    return { total: tot, pesoUsado: usado, pendentes: pend, completo: !pend.length };
  }
  /** Cartão de KPI com a meta e o status (verde = atingiu, vermelho = não atingiu). Mesmo formato dos cartões .kpi das páginas. */
  function cartao(id, valor, rotulo, grupoSC, casas) {
    var i = POR_ID[id], ok = atingiu(id, valor, grupoSC), cl = ok == null ? '' : ok ? ' mk-ok' : ' mk-no';
    var st = ok == null ? '' : ok ? ' · dentro da meta' : ' · fora da meta';
    return '<div class="kpi' + cl + '"><b>' + fmt(i, valor, casas) + '</b><span>' + (rotulo || i.nome) + '</span><em>' + metaTxt(id, grupoSC) + st + '</em></div>';
  }
  return { IND: IND, POR_ID: POR_ID, fmt: fmt, metaDe: metaDe, metaTxt: metaTxt, atingiu: atingiu, pontuar: pontuar, ranking: ranking, cartao: cartao,
    /* mínima e desafio só aparecem no deck para a Expedição SC–SC (exemplo: 75,2% / 94% / 100%); os demais são preenchidos na página Indicadores */
    ESCALA_CONHECIDA: { sc_sc: { min: 0.752, desafio: 1 } } };
});
