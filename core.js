'use strict';
/* Lógica do Painel CGE: consultas ao JMS + regras de cruzamento (portadas do PainelCGE.exe) + turnos. */
(function (root) {
  const CFG = {
    SCAN_URL: 'https://gw.jtjms-br.com/operatingplatform/scanRecordQuery/listPage',
    VIAGEM_URL: 'https://gw.jtjms-br.com/transportation/tmsShipment/page',
    DESCARGA_URL: 'https://gw.jtjms-br.com/transportation/trackingDeatil/unloading/scan/page',
    ROTA_SCAN: 'scanQueryConstantlyNew',
    MENU_SCAN: '%E6%93%8D%E4%BD%9C%E5%B9%B3%E5%8F%B0%3E%E5%BF%AB%E4%BB%B6%E6%9F%A5%E8%AF%A2%3E%E6%89%AB%E6%8F%8F%E6%9F%A5%E8%AF%A2%EF%BC%88%E5%AE%9E%E6%97%B6%EF%BC%89',
    ROTA_VIAGEM: 'monitoringSearch',
    MENU_VIAGEM: '%E8%BF%90%E5%8A%9B%E5%B9%B3%E5%8F%B0%3E%E6%95%B0%E6%8D%AE%E5%88%86%E6%9E%90%3E%E7%9B%91%E6%8E%A7%E6%95%B0%E6%8D%AE%3E%E8%BF%90%E8%BE%93%E8%B7%9F%E8%B8%AA%E6%9F%A5%E8%AF%A2',
    ROTA_DESCARGA: 'monitoringSearchUnLoading',
    EXP_URL: 'https://gw.jtjms-br.com/businessindicator/bigdataReport/detail/trajectory_monitor_detail',
    ROTA_EXP: 'TrackRealTimeMonitoringNew', PAG_EXP: 1000,
    PRAZO_URL: 'https://gw.jtjms-br.com/businessindicator/bigdataReport/detail/inward_transport_timely_rate_', ROTA_PRAZO: 'TimelinessRatio',
    SCSC_URL: 'https://gw.jtjms-br.com/businessindicator/bigdataReport/detail/departure_transport_timely_rate_verification', ROTA_SCSC: 'OutboundTransshipmentNew',
    REC_URL: 'https://gw.jtjms-br.com/businessindicator/bigdataReport/detail/center_missscan_next_detail', ROTA_REC: 'BuildSideLeakageNewNew',
    ESTEIRA_URL: 'https://gw.jtjms-br.com/businessindicator/bigdataReport/detail/sdp_ass_scan_small_upper_detail', ROTA_ESTEIRA: 'SortingResultsInfo', ESTEIRA_LOTE: 500,
    AV_DET_URL: 'https://gw.jtjms-br.com/servicequality/breakage/rate/detailBreakageRateData',
    AV_SUM_URL: 'https://gw.jtjms-br.com/servicequality/breakage/rate/getBreakageRateData', ROTA_AV: 'damageRate', PAG_AV: 1000,
    EX_DET_URL: 'https://gw.jtjms-br.com/servicequality/missingStatisticsReport/detailPage',
    EX_SUM_URL: 'https://gw.jtjms-br.com/servicequality/missingStatisticsReport/page', ROTA_EX: 'lossRate',
    // filtro "Pedidos principais/filhos" dos dois relatórios no JMS: '' = Todos, 'MAIN' = Pedido principal, 'SUB' = Pedido secundário
    PEDIDOS_AV_EX: 'MAIN',
    REP_URL: 'https://gw.jtjms-br.com/businessindicator/bigdataReport/detail/consolidated_statements', ROTA_REP: 'MergeBill',
    SCAN_SITE: '310000', REGIONAL: 'MG', BASE: 'MG CGE', CGE_COD: '53102',
    LOTE_REMESSAS: 200, LOTE_IDS: 100, PAG: 100, PAG_DESCARGA: 500, DESCARGA_UNICA: 60000, WORKERS_DESCARGA: 3,
    PAUSA_PAGINAS: 800, ESPERAS: [5, 15, 30, 60, 90], TIMEOUT: 60000, JANELA_DIAS: 30,
    EQUIP_RE: /BALANCA|EQUIP|SORTER|ESTEIRA|AUTOMAT/,
    TURNOS: [{ nome: 'T1', inicio: '06:00' }, { nome: 'T2', inicio: '14:00' }, { nome: 'T3', inicio: '22:00' }]
  };

  class TokenInvalido extends Error {}
  class Cancelado extends Error {}

  // ---------- utilidades ----------
  const txt = v => (v === null || v === undefined || (typeof v === 'number' && isNaN(v))) ? '' : String(v).trim();
  const up = v => txt(v).toUpperCase();
  const dormir = (ms, sig) => new Promise((res, rej) => {
    if (sig && sig.aborted) return rej(new Cancelado('Cancelado'));
    const t = setTimeout(res, ms);
    if (sig) sig.addEventListener('abort', () => { clearTimeout(t); rej(new Cancelado('Cancelado')); }, { once: true });
  });
  const pad = n => String(n).padStart(2, '0');
  const fmtData = (d, fim) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${fim ? '23:59:59' : '00:00:00'}`;
  const addDias = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

  function limparToken(t) {
    return String(t || '').replace(/^\s*authtoken\s*[:=]\s*/i, '').replace(/[\s​-‏⁠﻿"']/g, '');
  }
  // Aceita "2025-01-31 08:15:00", "31/01/2025 08:15" ou ISO. Retorna Date (horário local) ou null.
  function parseData(s) {
    s = txt(s); if (!s) return null;
    let m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/);
    if (m) return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
    m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/);
    if (m) return new Date(+m[3], +m[2] - 1, +m[1], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
    const d = new Date(s); return isNaN(d) ? null : d;
  }
  const t2 = d => d ? `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}` : '';

  // ---------- turno ----------
  // TURNOS = [{nome, inicio:'HH:MM'}]. O turno vai do início até o início do seguinte (o último vira a madrugada).
  function normTurnos(turnos) {
    const l = (turnos && turnos.length ? turnos : CFG.TURNOS).map(t => {
      const [h, m] = String(t.inicio).split(':').map(Number);
      return { nome: t.nome, min: (h || 0) * 60 + (m || 0) };
    });
    return l.sort((a, b) => a.min - b.min);
  }
  function turnoDe(d, turnos) {
    if (!d) return { turno: '', dataTurno: '' };
    const l = normTurnos(turnos); const min = d.getHours() * 60 + d.getMinutes();
    let atual = null;
    for (const t of l) if (t.min <= min) atual = t;
    let dia = d;
    if (!atual) { atual = l[l.length - 1]; dia = addDias(d, -1); } // antes do 1º turno = continuação do último turno do dia anterior
    return { turno: atual.nome, dataTurno: `${pad(dia.getDate())}/${pad(dia.getMonth() + 1)}/${dia.getFullYear()}` };
  }

  // ---------- cliente HTTP do JMS ----------
  class Jms {
    constructor(token, rota, menu, opts = {}) {
      this.token = limparToken(token); this.rota = rota; this.menu = menu;
      this.fetch = opts.fetch || ((...a) => root.fetch(...a));
      this.sig = opts.signal; this.log = opts.log || (() => {});
      this.tamanho = CFG.PAG; this.total = null;
      this.pausa = opts.pausa ?? CFG.PAUSA_PAGINAS; this.esperas = opts.esperas || CFG.ESPERAS;
      this.aprendidos = (opts.aprendidos && opts.aprendidos[opts.kind]) || null; this.nome = opts.nome || ''; this.aoPagina = opts.aoPagina || null;
    }
    cab() {
      const h = { 'Accept': 'application/json, text/plain, */*', 'authToken': this.token, 'lang': 'PT', 'langType': 'PT',
        'routeName': this.rota, 'timezone': 'GMT-0300' };
      if (this.menu) h['routerNameList'] = this.menu;
      if (this.aprendidos) for (const [k, v] of Object.entries(this.aprendidos)) { // o que o site de verdade manda tem prioridade
        for (const x of Object.keys(h)) if (x.toLowerCase() === k.toLowerCase()) delete h[x];
        h[k] = v;
      }
      return h;
    }
    async _req(pagina, itens) { throw new Error('não implementado'); }
    async pagina(itens, n) {
      let ultimo = null;
      for (let t = 0; t <= this.esperas.length; t++) {
        if (t > 0) {
          const e = this.esperas[t - 1];
          this.log(`  Página ${n}: ${ultimo}. Nova tentativa em ${e}s...`);
          await dormir(e * 1000, this.sig);
        }
        try {
          const r = await this._req(n, itens);
          if (r.status === 401 || r.status === 403) {
            let corpo = ''; try { corpo = (await r.text()).slice(0, 200); } catch (_) {}
            throw new TokenInvalido(`[${this.nome}] HTTP ${r.status}` + (corpo ? ' · ' + corpo : ''));
          }
          if (r.status === 405 || r.status === 429 || r.status >= 500) { ultimo = `HTTP ${r.status} (bloqueio/limite do servidor)`; continue; }
          if (!r.ok) { ultimo = 'HTTP ' + r.status; continue; }
          const js = await r.json();
          if (js.code !== 1) {
            const msg = String(js.msg || '');
            if (['token', 'login', 'expir', '登录'].some(p => msg.toLowerCase().includes(p))) throw new TokenInvalido(`[${this.nome}] ${msg}`);
            throw new Error('API retornou code=' + js.code + ': ' + msg);
          }
          return js.data || {};
        } catch (e) {
          if (e instanceof TokenInvalido || e instanceof Cancelado) throw e;
          if (e && e.name === 'AbortError') throw new Cancelado('Cancelado');
          if (e instanceof TypeError && /header|ISO-8859|invalid/i.test(String(e.message))) throw new TokenInvalido('token com caracteres inválidos (' + e.message + ')');
          ultimo = String(e && e.message || e);
        }
      }
      throw new Error(`Falha na página ${n}: ${ultimo}`);
    }
    async lote(itens) {
      let primeira;
      try { primeira = await this.pagina(itens, 1); }
      catch (e) {
        if (e instanceof TokenInvalido || e instanceof Cancelado) throw e;
        if (this.tamanho !== 20) { this.tamanho = 20; primeira = await this.pagina(itens, 1); } else throw e;
      }
      this.total = primeira.total;
      const regs = [...(primeira.records || [])];
      const paginas = parseInt(primeira.pages || 1, 10) || 1;
      for (let p = 2; p <= paginas; p++) {
        await dormir(this.pausa, this.sig);
        const d = await this.pagina(itens, p);
        regs.push(...(d.records || []));
        if (this.aoPagina) this.aoPagina(p, paginas);
        if (p % 10 === 0 || p === paginas) this.log(`  Página ${p}/${paginas}`);
      }
      return regs;
    }
    /** Leitura COMPLETA de uma lista paginada. O JMS às vezes devolve uma página repetida e pula outra (medido em 29/11/2026:
     *  3.743 linhas lidas, 1.000 idênticas, e a lista sem 605 remessas do recebimento). Leitura limpa = todas as linhas diferentes e na
     *  quantidade do total. Se vier repetida, relê com outro tamanho de página e junta pela chave até fechar o total. */
    async loteCompleto(itens, chaveDe, tentativas = 10) {
      const juntas = new Map(), tamanhos = [this.tamanho, 997, 991, 983, 977, 971, 953, 800, 600, 500];
      this.releituras = 0; this.fechou = false;
      for (let t = 0; t < tentativas; t++) {
        this.tamanho = tamanhos[t % tamanhos.length];
        const regs = await this.lote(itens), total = Number(this.total) || regs.length;
        if (t === 0 && regs.length >= total && new Set(regs.map(r => JSON.stringify(r))).size === regs.length) { this.fechou = true; return regs; }
        for (const r of regs) { const k = chaveDe(r); if (!juntas.has(k)) juntas.set(k, r); }
        if (juntas.size >= total) { this.fechou = true; break; }
        this.releituras = t + 1;
        if (t < tentativas - 1) this.log(`O JMS repetiu linhas: ${juntas.size} diferentes de ${total}. Relendo (${t + 2}ª leitura)...`);
      }
      if (!this.fechou) this.log(`ATENÇÃO: depois de ${tentativas} leituras há ${juntas.size} linhas diferentes de ${this.total} informadas pelo JMS.`);
      return [...juntas.values()];
    }
    _signal() {
      const s = AbortSignal.timeout ? AbortSignal.timeout(CFG.TIMEOUT) : undefined;
      if (this.sig && s && AbortSignal.any) return AbortSignal.any([this.sig, s]);
      return this.sig || s;
    }
  }

  class ScanApi extends Jms {
    constructor(token, opts = {}) {
      super(token, CFG.ROTA_SCAN, CFG.MENU_SCAN, { ...opts, kind: 'scan', nome: 'bipagens' });
      const hoje = new Date(); const dias = opts.janelaDias ?? CFG.JANELA_DIAS;
      this.scanSite = opts.scanSite || CFG.SCAN_SITE; this.soCarga = !!opts.soCarga; this.tipoBipe = opts.tipoBipe || '';
      this.ini = fmtData(addDias(hoje, -dias)); this.fim = fmtData(hoje, true);
    }
    _req(pagina, remessas) {
      // soCarga: só os bipes de carregamento (装车扫描). Validado no JMS real: para 200 remessas são 778 registros em vez de 3.776 (8 páginas em vez de 38)
      const body = { current: pagina, size: this.tamanho, startDates: this.ini, endDates: this.fim, scanSite: this.scanSite,
        scanType: this.tipoBipe || (this.soCarga ? '装车扫描' : '全部'), sortName: 'scanDate', sortOrder: 'asc', bilNos: remessas, querySub: '', reachAddressList: [],
        sendSites: [], billType: 1, countryId: '1' };
      return this.fetch(CFG.SCAN_URL, { method: 'POST', headers: { ...this.cab(), 'Content-Type': 'application/json;charset=UTF-8' },
        body: JSON.stringify(body), signal: this._signal() });
    }
  }
  // Carregamento de UMA saca: consulta por saca (billType 2) filtrada em 装车扫描 (= Digitalização de carregamento). Devolve o 1º bipe de carregamento:
  // quem carregou, quando e em qual viagem. Validado no JMS real (a consulta por saca em billType 1 volta vazia).
  class SacaCargaApi extends Jms {
    constructor(token, opts = {}) {
      super(token, CFG.ROTA_SCAN, CFG.MENU_SCAN, { ...opts, kind: 'scan', nome: 'carregamento da saca' });
      this.scanSite = opts.scanSite || CFG.SCAN_SITE; this.tamanho = 5; this.fimD = fmtData(addDias(new Date(), 0), true);
    }
    _req(pagina, saca) {
      const ini = (typeof this.iniDe === 'function' ? this.iniDe(saca) : null) || fmtData(addDias(new Date(), -30));
      const body = { current: pagina, size: this.tamanho, startDates: ini, endDates: this.fimD, scanSite: this.scanSite, scanType: '装车扫描', sortName: 'scanDate', sortOrder: 'asc',
        bilNos: [saca], querySub: '', reachAddressList: [], sendSites: [], billType: 2, countryId: '1' };
      return this.fetch(CFG.SCAN_URL, { method: 'POST', headers: { ...this.cab(), 'Content-Type': 'application/json;charset=UTF-8' }, body: JSON.stringify(body), signal: this._signal() });
    }
  }
  class ViagemApi extends Jms {
    constructor(token, opts = {}) {
      super(token, CFG.ROTA_VIAGEM, CFG.MENU_VIAGEM, { ...opts, kind: 'viagem', nome: 'viagens' });
      const hoje = new Date(); const dias = opts.janelaDias ?? CFG.JANELA_DIAS;
      this.ini = fmtData(addDias(hoje, -dias)); this.fim = fmtData(addDias(hoje, 1), true);
    }
    _req(pagina, ids) {
      const q = new URLSearchParams({ shipmentNos: ids.join(','), current: pagina, size: this.tamanho, searchType: 'manage',
        startDateTime: this.ini, endDateTime: this.fim });
      return this.fetch(CFG.VIAGEM_URL + '?' + q, { method: 'GET', headers: this.cab(), signal: this._signal() });
    }
  }
  class DescargaApi extends Jms {
    constructor(token, cge, opts = {}) {
      super(token, CFG.ROTA_DESCARGA, null, { ...opts, kind: 'descarga', nome: 'descarga' });
      this.cge = cge; this.tamanho = CFG.PAG_DESCARGA;
    }
    _req(pagina, viagem) {
      const p = { current: pagina, size: this.tamanho, shipmentNo: viagem, scanNetworkCode: this.cge };
      return this.fetch(CFG.DESCARGA_URL + '?' + new URLSearchParams(p), { method: 'GET', headers: this.cab(), signal: this._signal() });
    }
    // SEMPRE EM PÁGINA ÚNICA. Medido em 25/11/2026 com este módulo paginando de 500 em 500: o total vinha certo, mas o JMS repetia uns bipes e
    // pulava outros (DBGX26112200242: 11.076 linhas, só 7.446 pacotes diferentes; 3.630 apareciam como "sem bipe" tendo sido bipados).
    async lote(viagem) {
      this.tamanho = CFG.DESCARGA_UNICA;
      let d = await this.pagina(viagem, 1);
      for (let t = 0; t < 3 && Number(d.pages) > 1; t++) { this.tamanho = Number(d.total) + 2000; d = await this.pagina(viagem, 1); }   // bipes ainda entrando: relê maior
      const regs = d.records || []; this.total = Number(d.total) || regs.length;
      if (regs.length < this.total) throw new Error('descarga lida incompleta: ' + regs.length + ' de ' + this.total + ' bipes');
      return regs;
    }
  }

  // Esteira cruzada (sorter) pelo próprio JMS: tela "Classificando informações de resultados". Até 500 pedidos por consulta, sem data nem base
  // (vem todo o histórico de cada pedido, de qualquer passagem). Medido em 25/11: menos de 1 s por consulta; 424 de 500 pacotes carregados
  // numa viagem estavam lá, todos antes da carga, e em 406 de 410 a saca era a mesma do bipe de carregamento.
  class EsteiraApi extends Jms {
    constructor(token, opts = {}) { super(token, CFG.ROTA_ESTEIRA, null, { ...opts, kind: 'viagem', nome: 'esteira cruzada' }); this.tamanho = 1000; }
    _req(pagina, pedidos) {
      return this.fetch(CFG.ESTEIRA_URL, { method: 'POST', headers: { ...this.cab(), 'Content-Type': 'application/json;charset=UTF-8' },
        body: JSON.stringify({ current: pagina, size: this.tamanho, waybillNo: pedidos, countryId: '1' }), signal: this._signal() });
    }
    // em página única, pelo mesmo motivo da descarga (a paginação do JMS repete e pula linhas). O servidor recusa size acima de 1.000:
    // quando um grupo de pedidos tem mais linhas que isso, é dividido ao meio.
    async lote(pedidos) {
      const d = await this.pagina(pedidos, 1), regs = d.records || [], total = Number(d.total) || regs.length;
      if (Number(d.pages) > 1 && pedidos.length > 1) {
        const m = pedidos.length >> 1, a = await this.lote(pedidos.slice(0, m)), b = await this.lote(pedidos.slice(m)), juntos = a.concat(b);
        this.total = juntos.length; return juntos;
      }
      this.total = total;
      if (regs.length < total) throw new Error('esteira lida incompleta: ' + regs.length + ' de ' + total + ' linhas');
      return regs;
    }
  }

  // Relatórios oficiais do JMS (bigdataReport): uma consulta POST por indicador; devolve as linhas da resposta.
  class RelatorioApi extends Jms {
    constructor(token, caminho, rota, opts = {}) { super(token, rota, null, { ...opts, kind: 'relatorio', nome: caminho }); this.caminho = caminho; }
    _req(pagina, corpo) {
      return this.fetch('https://gw.jtjms-br.com/businessindicator/bigdataReport/' + this.caminho, { method: 'POST', headers: { ...this.cab(), 'Content-Type': 'application/json;charset=UTF-8' },
        body: JSON.stringify(corpo), signal: this._signal() });
    }
    async linhas(corpo) { const d = await this.pagina(corpo, 1); return Array.isArray(d) ? d : d.records || (Object.keys(d).length ? [d] : []); }
  }

  // Módulo "Saída de veículos": viagens que SAEM da base (lista por unidade de origem), rota/paradas (janela de carregamento, lacre, saída) e bipes de carregamento.
  class SaidaListaApi extends Jms {
    constructor(token, opts = {}) {
      super(token, CFG.ROTA_VIAGEM, CFG.MENU_VIAGEM, { ...opts, kind: 'viagem', nome: 'viagens de saída' });
      this.tamanho = 100; this.pausa = opts.pausa ?? 150;
    }
    _req(pagina, o) {
      const q = new URLSearchParams({ current: pagina, size: this.tamanho, startDateTime: o.ini, endDateTime: o.fim, searchType: 'manage' }); if (o.startCode) q.set('startCode', o.startCode);
      return this.fetch(CFG.VIAGEM_URL + '?' + q, { method: 'GET', headers: this.cab(), signal: this._signal() });
    }
  }
  class SaidaDetalheApi extends Jms {   // /transportation/tmsShipment/traceDetail: shipmentDetail.tmsShipmentStopVOList (loadStartTime, loadEndTime, batchTime, lockTime...)
    constructor(token, opts = {}) { super(token, CFG.ROTA_VIAGEM, null, { ...opts, kind: 'viagem', nome: 'rota da viagem' }); }
    _req(pagina, no) { return this.fetch('https://gw.jtjms-br.com/transportation/tmsShipment/traceDetail?' + new URLSearchParams({ shipmentNo: no }), { method: 'GET', headers: this.cab(), signal: this._signal() }); }
  }
  class SaidaCargaApi extends Jms {     // /transportation/trackingDeatil/loading/scan/list: bipes de carregamento (tipo 1 = origem, tipo 2 = destino)
    constructor(token, opts = {}) { super(token, 'monitoringSearchView', null, { ...opts, kind: 'viagem', nome: 'bipes de carregamento' }); }
    cab() { const h = super.cab(); for (const k of Object.keys(h)) if (k.toLowerCase() === 'routename') delete h[k]; h.routeName = 'monitoringSearchView'; return h; }
    _req(pagina, no) { return this.fetch('https://gw.jtjms-br.com/transportation/trackingDeatil/loading/scan/list?' + new URLSearchParams({ shipmentNo: no }), { method: 'GET', headers: this.cab(), signal: this._signal() }); }
  }

  // Saída de veículos: consulta GET genérica por viagem (secundárias: bipes/lacre/operações; principais: selo)
  class SaidaGetApi extends Jms {
    constructor(token, caminho, rota, opts = {}) { super(token, rota, null, { ...opts, kind: 'viagem', nome: caminho }); this.caminho = caminho; this.rotaTela = rota; }
    cab() { const h = super.cab(); for (const k of Object.keys(h)) if (k.toLowerCase() === 'routename') delete h[k]; h.routeName = this.rotaTela; return h; }
    _req(pagina, no) { return this.fetch('https://gw.jtjms-br.com/transportation/' + this.caminho + '?' + new URLSearchParams({ shipmentNo: no, current: pagina, size: 50 }), { method: 'GET', headers: this.cab(), signal: this._signal() }); }
  }
  // Bipes de carregamento um a um (hora real do último bipe; o resumo loading/scan/list e o loadEndTime chegam atrasados). A ordem das páginas não é por hora: ler todas.
  // SEMPRE EM PÁGINA ÚNICA: com várias páginas o JMS repete uns bipes e pula outros (medido em 25/11 na DKGX26112400205: 23.028 bipes,
  // paginado em 5.000 vieram 17.202 e 21.550 únicos; em página única vieram os 23.028).
  class SaidaBipesApi extends SaidaGetApi {
    constructor(token, base, opts = {}) {
      const tipo = opts.tipo === 'descarga' ? 'unloading' : 'loading', sec = !!opts.sec;
      super(token, (sec ? 'tmsBranchTrackingDetail/' : 'trackingDeatil/') + tipo + '/scan/page', sec ? 'brancTaskTrackSearchView' : (tipo === 'loading' ? 'monitoringSearchLoading' : 'monitoringSearchUnLoading'), opts);
      this.base = base; this.tamanho = 50000;
    }
    _req(pagina, no) { return this.fetch('https://gw.jtjms-br.com/transportation/' + this.caminho + '?' + new URLSearchParams({ current: 1, size: this.tamanho, shipmentNo: no, scanNetworkCode: this.base }), { method: 'GET', headers: this.cab(), signal: this._signal() }); }
    async todos(no) {
      this.tamanho = 50000; let d = await this.pagina(no, 1);
      for (let t = 0; t < 3 && Number(d.pages) > 1; t++) { this.tamanho = Number(d.total) + 2000; d = await this.pagina(no, 1); }   // bipes ainda entrando: relê maior
      const regs = d.records || [], total = Number(d.total) || regs.length;
      return { total, regs, cortado: regs.length < total };
    }
  }
  // Secundária: o endpoint das principais devolve parte ou nada (SRTR22607388840: 3.756 x 18.577). Lê os dois e junta sem repetir o mesmo pacote.
  async function saidaBipesViagem(token, base, no, secundaria, opts = {}) {
    const a = await new SaidaBipesApi(token, base, { ...opts, sec: false }).todos(no);
    if (!secundaria) return a;
    const b = await new SaidaBipesApi(token, base, { ...opts, sec: true }).todos(no);
    const vistos = new Set(b.regs.map(r => r.billCode)), regs = b.regs.concat(a.regs.filter(r => !vistos.has(r.billCode)));
    return { total: regs.length, regs, cortado: a.cortado || b.cortado };
  }

  // Módulo "Prazo SC→HUB" (Taxa de expedição no prazo SC->HUB): tipo = total | sum | detailed. O corpo é montado por quem chama.
  class PrazoApi extends Jms {
    constructor(token, tipo, opts = {}) {
      super(token, CFG.ROTA_PRAZO, null, { ...opts, kind: 'prazo', nome: 'prazo SC→HUB' });
      this.tipo = tipo; this.tamanho = tipo === 'total' ? 20 : 1000; this.pausa = opts.pausa ?? 200;
    }
    _req(pagina, corpo) {
      const body = { ...corpo, current: pagina, size: this.tamanho };
      return this.fetch(CFG.PRAZO_URL + this.tipo, { method: 'POST', headers: { ...this.cab(), 'Content-Type': 'application/json;charset=UTF-8' },
        body: JSON.stringify(body), signal: this._signal() });
    }
  }

  // Módulo "Sem bipe de expedição": lista de pedidos sem movimentação (Monitoramento em tempo real). Método próprio, independente do FBR.
  // Sem filtro de remessas: baixa a lista toda (até 1000 por página) e o filtro D-2 é aplicado depois (expcore.js).
  class ExpedicaoApi extends Jms {
    constructor(token, opts = {}) {
      super(token, CFG.ROTA_EXP, null, { ...opts, kind: 'expedicao', nome: 'sem movimentação' });
      this.tamanho = CFG.PAG_EXP; this.pausa = opts.pausa ?? 300;
    }
    _req(pagina) {
      const body = { current: pagina, size: this.tamanho, queryType: 2, modleType: 'modern', countryId: '1' };
      return this.fetch(CFG.EXP_URL, { method: 'POST', headers: { ...this.cab(), 'Content-Type': 'application/json;charset=UTF-8' },
        body: JSON.stringify(body), signal: this._signal() });
    }
  }

  // Módulo "Sem bipe no recebimento" direto do JMS (Relatório de Varredura Perdida de Chegada e Partida do Centro > Detalhes).
  // Sem lista de remessas: só data inicial/final + código do centro. Devolve as colunas A–T da base FBR.
  class RecebimentoApi extends Jms {
    constructor(token, opts = {}) {
      super(token, CFG.ROTA_REC, null, { ...opts, kind: 'recebimento', nome: 'sem bipe recebimento' });
      this.tamanho = CFG.PAG_EXP; this.pausa = opts.pausa ?? 300;
      this.ini = opts.ini; this.fim = opts.fim; this.centro = opts.centro || CFG.CGE_COD;
    }
    _req(pagina) {
      const body = { current: pagina, size: this.tamanho, startTime: this.ini, endTime: this.fim, centerCode: String(this.centro), countryId: '1' };
      return this.fetch(CFG.REC_URL, { method: 'POST', headers: { ...this.cab(), 'Content-Type': 'application/json;charset=UTF-8' },
        body: JSON.stringify(body), signal: this._signal() });
    }
    /** Totais oficiais do mesmo relatório (aba Resumo) no período: é a prova de que a coleta do detalhe está inteira. null = não respondeu. */
    async oficial() {
      try {
        const body = { current: 1, size: 20, startTime: this.ini, endTime: this.fim, centerCode: String(this.centro), dateType: 'day', groupKey: 'centerCode', countryId: '1' };
        const r = await this.fetch(CFG.REC_URL.replace(/_detail$/, '_sum'), { method: 'POST', headers: { ...this.cab(), 'Content-Type': 'application/json;charset=UTF-8' }, body: JSON.stringify(body), signal: this._signal() });
        const j = await r.json(); if (j.code !== 1) return null;
        const o = (j.data.records || j.data || [])[0];
        return o && o.billcodeArrive !== undefined ? { rec: Number(o.billcodeArrive), exp: Number(o.billcodeOut), pedidos: Number(o.sumBillcode) } : null;
      } catch (e) { if (e instanceof Cancelado || (e && e.name === 'AbortError')) throw new Cancelado('Cancelado'); return null; }
    }
    /** Um dia do relatório: linhas inteiras + conferência com o total oficial das duas listas. */
    async dia(rotulo) {
      const regs = await this.loteCompleto(null, r => txt(r.billcode));
      const oficial = await this.oficial();
      const c = { dia: rotulo, lidas: regs.length, total: Number(this.total) || regs.length, releituras: this.releituras, fechou: this.fechou, oficial,
        rec: regs.filter(semBipeRecebimento).length, exp: regs.filter(naoBipadoExpedicao).length };
      c.confere = !oficial ? null : c.rec === oficial.rec && c.exp === oficial.exp;
      return { regs, coleta: c };
    }
  }

  // Módulo "Atraso SC→SC": relatório "Taxa de expedição no prazo SC->SC (Novo)" > Detalhes. Filtro de tempo = startTime1/endTime1 (horário de partida do veículo);
  // o filtro "Expedido no prazo" não funciona no corpo da consulta, então a seleção de "Fora do prazo" é feita no painel.
  class ScScApi extends Jms {
    constructor(token, opts = {}) {
      super(token, CFG.ROTA_SCSC, null, { ...opts, kind: 'scsc', nome: 'SC→SC (novo)' });
      this.tamanho = 1000; this.pausa = opts.pausa ?? 200; this.ini = opts.ini; this.fim = opts.fim; this.centro = opts.centro || CFG.CGE_COD;
    }
    _req(pagina) {
      const body = { current: pagina, size: this.tamanho, startCode: String(this.centro), startTime1: this.ini, endTime1: this.fim, countryId: '1' };
      return this.fetch(CFG.SCSC_URL, { method: 'POST', headers: { ...this.cab(), 'Content-Type': 'application/json;charset=UTF-8' }, body: JSON.stringify(body), signal: this._signal() });
    }
  }

  // Relatório de Taxa de Avaria: detalhe por ticket e resumo diário (taxa por milhão de pedidos processados).
  class AvariaDetalheApi extends Jms {
    constructor(token, opts = {}) {
      super(token, CFG.ROTA_AV, null, { ...opts, kind: 'avdet', nome: 'avarias (detalhe)' });
      this.tamanho = CFG.PAG_AV; this.ini = opts.ini; this.fim = opts.fim; this.pedidos = opts.pedidos ?? CFG.PEDIDOS_AV_EX;
    }
    _req(pagina, itens) {
      const body = { current: pagina, size: this.tamanho, organizationType: 3, statisticalStartDate: this.ini, statisticalEndDate: this.fim, waybillNos: Array.isArray(itens) ? itens : [], countryId: '1', mainSubCode: this.pedidos };
      return this.fetch(CFG.AV_DET_URL, { method: 'POST', headers: { ...this.cab(), 'Content-Type': 'application/json;charset=UTF-8' }, body: JSON.stringify(body), signal: this._signal() });
    }
  }
  class AvariaResumoApi extends Jms {
    constructor(token, opts = {}) {
      super(token, CFG.ROTA_AV, null, { ...opts, kind: 'avsum', nome: 'avarias (resumo)' });
      this.tamanho = CFG.PAG_AV; this.ini = opts.ini; this.fim = opts.fim; this.centro = opts.centro || CFG.CGE_COD; this.pedidos = opts.pedidos ?? CFG.PEDIDOS_AV_EX;
    }
    _req(pagina) {
      const body = { current: pagina, size: this.tamanho, organizationCode: this.centro, organizationType: 3, dateType: 1, startDate: this.ini, endDate: this.fim, countryId: '1', mainSubCode: this.pedidos };
      return this.fetch(CFG.AV_SUM_URL, { method: 'POST', headers: { ...this.cab(), 'Content-Type': 'application/json;charset=UTF-8' }, body: JSON.stringify(body), signal: this._signal() });
    }
  }
  // Relatório de Taxa de Extravio: detalhe por ordem e resumo diário (taxa por milhão de pedidos processados).
  class ExtravioDetalheApi extends Jms {
    constructor(token, opts = {}) {
      super(token, CFG.ROTA_EX, null, { ...opts, kind: 'exdet', nome: 'extravios (detalhe)' });
      this.tamanho = CFG.PAG_AV; this.ini = opts.ini; this.fim = opts.fim; this.centro = opts.centro || CFG.CGE_COD; this.pedidos = opts.pedidos ?? CFG.PEDIDOS_AV_EX;
    }
    _req(pagina) {
      const body = { current: pagina, size: this.tamanho, networkCode: String(this.centro), orgType: 3, beginDate: this.ini, endDate: this.fim, waybillNos: [], countryId: '1', mainSubCode: this.pedidos };
      return this.fetch(CFG.EX_DET_URL, { method: 'POST', headers: { ...this.cab(), 'Content-Type': 'application/json;charset=UTF-8' }, body: JSON.stringify(body), signal: this._signal() });
    }
  }
  class ExtravioResumoApi extends Jms {
    constructor(token, opts = {}) {
      super(token, CFG.ROTA_EX, null, { ...opts, kind: 'exsum', nome: 'extravios (resumo)' });
      this.tamanho = CFG.PAG_AV; this.ini = opts.ini; this.fim = opts.fim; this.centro = opts.centro || CFG.CGE_COD; this.pedidos = opts.pedidos ?? CFG.PEDIDOS_AV_EX;
    }
    _req(pagina) {
      const body = { current: pagina, size: this.tamanho, networkCode: String(this.centro), dateType: 1, orgType: 3, startDate: this.ini, endDate: this.fim, countryId: '1', mainSubCode: this.pedidos };
      return this.fetch(CFG.EX_SUM_URL, { method: 'POST', headers: { ...this.cab(), 'Content-Type': 'application/json;charset=UTF-8' }, body: JSON.stringify(body), signal: this._signal() });
    }
  }
  // Report Consolidado (MergeBill): dados do pedido (NF, valor, cliente...) para uma lista de remessas (até 5.000 por consulta).
  class ReportApi extends Jms {
    constructor(token, opts = {}) {
      super(token, CFG.ROTA_REP, null, { ...opts, kind: 'report', nome: 'report consolidado' });
      this.tamanho = CFG.PAG_EXP; this.pausa = opts.pausa ?? 300;
    }
    _req(pagina, remessas) {
      const body = { current: pagina, size: this.tamanho, dateDimension: '1', waybillNo: remessas, countryId: '1' };
      return this.fetch(CFG.REP_URL, { method: 'POST', headers: { ...this.cab(), 'Content-Type': 'application/json;charset=UTF-8' }, body: JSON.stringify(body), signal: this._signal() });
    }
  }
  // Campos do relatório na ordem das colunas A–T da base FBR.
  const CAMPOS_FBR = ['billcode', 'packageNumber', 'threeSegmentCode', 'agentCode', 'agentName', 'centerCode', 'centerName', 'unloadArriveTime',
    'lastStop', 'arriveOrder', 'unloadPackageEmp', 'loadPackageTime', 'nextStop', 'loadPackageEmp', 'customerCode', 'customerName',
    'problemScanTime', 'problemScanCode', 'problemScanName', 'nextStationScanTime'];
  // "Não bipado no recebimento" = saiu do CGE (tem bipe de carregamento) sem bipe de descarga do veículo recebido.
  // (O inverso — descarregado e sem carregamento — é o "não bipado na expedição" do mesmo relatório.)
  const semBipeRecebimento = r => txt(r.unloadArriveTime) === '' && txt(r.loadPackageTime) !== '';
  // "Não bipado na expedição" = descarregado no CGE (tem bipe de descarga) e nunca bipado no carregamento de saída. Validado contra o relatório (12/11: 1.913 = total da tela).
  const naoBipadoExpedicao = r => txt(r.unloadArriveTime) !== '' && txt(r.loadPackageTime) === '';
  // Registros do JMS -> Map(remessa -> [20 textos]) no mesmo formato da base FBR carregada do .xlsx.
  function baseFbrDeRegistros(regs) {
    const m = new Map();
    for (const r of regs) { const rem = limparRemessa(r.billcode); if (rem && !m.has(rem)) m.set(rem, CAMPOS_FBR.map(k => txt(r[k]))); }
    return m;
  }

  // ---------- regras de negócio (iguais às do exe) ----------
  // Carregamento na origem: tipo = "Digitalização de carregamento", próxima parada = base destino, base de bipe != destino.
  // Fica o bipe mais recente por remessa, priorizando os que têm ID (transferCode).
  function extrairCarregamento(registros, baseDestino) {
    const destino = up(baseDestino); const por = new Map();
    for (const r of registros || []) {
      if (txt(r.scanType).toLowerCase() !== 'digitalização de carregamento') continue;
      if (up(r.upOrNextStation) !== destino) continue;
      if (up(r.inputDept) === destino) continue;
      const bill = txt(r.billNo); const tem = txt(r.transferCode) !== '' ? 1 : 0;
      const dt = parseData(r.scanDate); const ts = dt ? dt.getTime() : -Infinity;
      const ant = por.get(bill);
      if (!ant || tem > ant.tem || (tem === ant.tem && ts >= ant.ts)) por.set(bill, { tem, ts, r });
    }
    const m = new Map();
    for (const [bill, { r }] of por) m.set(bill, { billNo: bill, transferCode: txt(r.transferCode), inputDept: txt(r.inputDept),
      scanDate: txt(r.scanDate), belongNo: txt(r.belongNo), scanEmp: txt(r.scanEmp) });
    return m;
  }
  // Todos os trechos devolvidos pela consulta de viagens (não só os que chegam ao CGE): id -> dados do trecho.
  function extrairViagensTodas(registros) {
    const m = new Map();
    for (const r of registros || []) {
      const id = up(r.shipmentNo); if (!id) continue;
      const desl = txt(r.actualUnlockTime) !== '' ? txt(r.actualUnlockTime) : txt(r.unScanTime);
      const reg = { id, ini: txt(r.sendNetworkName || r.startName), fim: txt(r.arriveNetworkName || r.endName), deslacre: desl,
        chegada: txt(r.actualArrivalTime) || txt(r.appTrackArrivalTime), chegadaPlan: txt(r.plannedArrivalTime),
        saida: txt(r.actualDepartureTime), saidaPlan: txt(r.plannedDepartureTime), linha: txt(r.shipmentName), placa: txt(r.plateNumber),
        fimDescarga: txt(r.unLoadingScanEndTime) };
      const ant = m.get(id); if (!ant || (!ant.deslacre && reg.deslacre) || (ant.fim !== up(r.arriveNetworkName || r.endName) && false)) m.set(id, reg);
    }
    return m;
  }
  // Lista de viagens SECUNDÁRIAS (tela "Consulta de Viagens Secundárias") por período de saída planejada: traz deslacre (unlockTime) e destino.
  // O filtro por número da viagem é ignorado pelo JMS (conferido em 26/11), por isso lê o período inteiro e cruza pelo número.
  class SecundariaListaApi extends Jms {
    constructor(token, opts = {}) { super(token, 'brancTaskTrackSearch', null, { ...opts, kind: 'secundaria', nome: 'viagens secundárias' }); this.tamanho = 100; this.pausa = opts.pausa ?? 150; }
    cab() { const h = super.cab(); for (const k of Object.keys(h)) if (k.toLowerCase() === 'routename') delete h[k]; h.routeName = 'brancTaskTrackSearch'; return h; }
    _req(pagina, p) {
      return this.fetch('https://gw.jtjms-br.com/transportation/tmsBranchTrackingDetail/page', { method: 'POST', headers: { ...this.cab(), 'Content-Type': 'application/json;charset=UTF-8' },
        body: JSON.stringify({ current: pagina, size: this.tamanho, startDepartureTime: p.ini, endDepartureTime: p.fim, countryId: '1' }), signal: this._signal() });
    }
  }
  // Viagens que CHEGAM à base (qualquer origem) num intervalo: serve para achar o veículo hub -> CGE que trouxe a remessa.
  class ViagemParaBaseApi extends Jms {
    constructor(token, cgeCod, opts = {}) { super(token, CFG.ROTA_VIAGEM, CFG.MENU_VIAGEM, { ...opts, kind: 'viagem', nome: 'viagens que chegam ao CGE' }); this.cgeCod = cgeCod; }
    _req(pagina, o) {
      const q = new URLSearchParams({ current: pagina, size: this.tamanho, searchType: 'manage', startDateTime: o.ini, endDateTime: o.fim, endCode: this.cgeCod });
      return this.fetch(CFG.VIAGEM_URL + '?' + q, { method: 'GET', headers: this.cab(), signal: this._signal() });
    }
  }
  const MIN = 60000;
  /**
   * Quando o ID de carregamento da remessa é de um trecho que termina num hub (ex.: SN RAO -> MG CHV), o veículo que trouxe a remessa ao CGE
   * é outro (hub -> CGE). Acha por horário: saiu do hub depois da chegada do 1º trecho e chegou ao CGE antes da expedição da remessa.
   * Retorna { metodo, hub, viagem, candidatas, nota }.
   */
  function inferirViagemHub(id, expedicao, viagens, viagensCge, base) {
    const leg = viagens && viagens.get(up(id));
    if (!id) return { metodo: 'Sem ID de carregamento p/ o CGE' };
    if (!leg) return { metodo: 'ID sem dados da viagem' };
    if (up(leg.fim) === up(base)) return { metodo: 'Direto' };
    const hub = leg.fim; const tH = parseData(leg.deslacre) || parseData(leg.chegada) || null;
    if (!tH) return { metodo: 'Trecho até o hub ainda sem chegada', hub, nota: `${leg.ini} -> ${hub} (${leg.id}) sem horário de chegada` };
    const tExp = parseData(expedicao);
    const cand = [];
    for (const t of viagensCge || []) {
      if (up(t.ini) !== up(hub) || up(t.fim) !== up(base)) continue;
      const dep = parseData(t.saida) || parseData(t.saidaPlan); const cheg = parseData(t.deslacre) || parseData(t.chegada);
      if (!dep || dep.getTime() < tH.getTime() - 10 * MIN) continue;      // saiu antes da carga chegar ao hub
      if (!cheg) continue;                                                // ainda não chegou ao CGE
      if (tExp && cheg.getTime() > tExp.getTime()) continue;              // chegou depois da expedição: não pode ser ele
      cand.push({ t, dep, cheg });
    }
    cand.sort((a, b) => a.dep - b.dep);
    if (!cand.length) return { metodo: 'Sem viagem hub -> CGE no intervalo (ficou para trás?)', hub, nota: `chegou em ${hub} ${leg.deslacre || leg.chegada}; nenhuma viagem ${hub}->${base} saiu depois e chegou antes da expedição` };
    return { metodo: 'Inferido por horário', hub, viagem: cand[0].t, candidatas: cand.length,
      nota: `${leg.ini} -> ${hub} (${leg.id}) chegou ${leg.deslacre || leg.chegada}; ${hub} -> ${base} (${cand[0].t.id}) saiu ${txt(cand[0].t.saida || cand[0].t.saidaPlan)}` };
  }
  function classificarId(v) {
    v = up(v);
    if (v === '' || v === 'NAN' || v === 'NONE') return 'Sem Informação';
    if (v.startsWith('D') || v.startsWith('J')) return 'Troncal';
    if (v.startsWith('S')) return 'Coleta/Devolução';
    return 'Outros';
  }
  // Uma viagem pode ter vários trechos; fica o trecho que chega na base destino. Deslacre = actualUnlockTime (ou unScanTime).
  function extrairDeslacre(registros, baseDestino) {
    const destino = up(baseDestino); const por = new Map();
    for (const r of registros || []) {
      if (up(r.arriveNetworkName || r.endName) !== destino) continue;
      const id = up(r.shipmentNo);
      const desl = txt(r.actualUnlockTime) !== '' ? txt(r.actualUnlockTime) : txt(r.unScanTime);
      const tem = desl !== '' ? 1 : 0; const dt = parseData(desl); const ts = dt ? dt.getTime() : -Infinity;
      const ant = por.get(id);
      if (!ant || tem > ant.tem || (tem === ant.tem && ts >= ant.ts)) por.set(id, { tem, ts, r, desl });
    }
    const m = new Map();
    for (const [id, { r, desl }] of por) m.set(id, { shipmentNo: id, deslacre: desl, actualArrivalTime: txt(r.actualArrivalTime) || txt(r.appTrackArrivalTime),
      sendNetworkName: txt(r.sendNetworkName || r.startName), shipmentName: txt(r.shipmentName), plateNumber: txt(r.plateNumber),
      unLoadingScanEndTime: txt(r.unLoadingScanEndTime),
      plannedArrivalTime: txt(r.plannedArrivalTime), plannedDepartureTime: txt(r.plannedDepartureTime), actualDepartureTime: txt(r.actualDepartureTime),
      lacreOrigem: txt(r.actuallockTime), appSaida: txt(r.appTrackDepartureTime) });
    return m;
  }
  function limparRemessa(v) { return txt(v).replace(/\.0$/, ''); }
  function parseLista(texto) {
    const vistos = new Set(); const out = [];
    for (const p of String(texto || '').split(/[\s,;]+/)) {
      const v = limparRemessa(p);
      if (!v || v.toLowerCase() === 'nan' || vistos.has(v)) continue;
      vistos.add(v); out.push(v);
    }
    return out;
  }

  // ---------- agregações da descarga ----------
  function agregarDescarga(porViagem) { // porViagem: Map(id -> {registros, erro})
    const resumo = new Map(); const detalhe = [];
    for (const [id, { registros, erro }] of porViagem) {
      if (erro) { resumo.set(id + '||', { viagem: id, colab: 'Erro na consulta', tipo: '', qtd: 0, ini: '', fim: '', flag: 'err', erro }); continue; }
      if (!registros.length) { resumo.set(id + '||', { viagem: id, colab: 'Sem bipagem neste CGE', tipo: '', qtd: 0, ini: '', fim: '', flag: 'none' }); continue; }
      for (const r of registros) {
        const colab = txt(r.scanUser) || '(sem nome)'; const tp = txt(r.scanType); const t = txt(r.scanTime);
        const k = id + '||' + colab + '||' + tp;
        let s = resumo.get(k);
        if (!s) { s = { viagem: id, colab, tipo: tp, qtd: 0, ini: t, fim: t, flag: CFG.EQUIP_RE.test(up(colab)) ? 'eq' : '' }; resumo.set(k, s); }
        s.qtd++; if (t && (!s.ini || t < s.ini)) s.ini = t; if (t > s.fim) s.fim = t;
        detalhe.push({ viagem: id, billCode: txt(r.billCode), packageCode: txt(r.packageCode), colab, tipo: tp, hora: t,
          base: txt(r.networkName), destino: txt(r.destsite), cidade: txt(r.destsiteCity) });
      }
    }
    return { resumo: [...resumo.values()], detalhe };
  }
  function porColaborador(resumo) {
    const g = new Map();
    for (const r of resumo) {
      if (r.flag === 'none' || r.flag === 'err') continue;
      let x = g.get(r.colab); if (!x) { x = { colab: r.colab, viagens: new Set(), tipos: new Set(), qtd: 0, flag: r.flag }; g.set(r.colab, x); }
      x.viagens.add(r.viagem); if (r.tipo) x.tipos.add(r.tipo); x.qtd += r.qtd;
    }
    return [...g.values()].map(x => ({ colab: x.colab, nv: x.viagens.size, qtd: x.qtd, tipo: [...x.tipos].join(', '),
      viagens: [...x.viagens].join(', '), flag: x.flag })).sort((a, b) => b.qtd - a.qtd);
  }

  // ---------- relatório final (1 linha por remessa) ----------
  function montarRelatorio(remessas, carr, desl, detalhe, errosScan, opts = {}) {
    const turnos = opts.turnos; const porBill = new Map();
    for (const d of detalhe || []) { // último bipe de descarga de cada remessa dentro da própria viagem
      if (!d.billCode) continue;
      const k = d.viagem + '||' + d.billCode; const ant = porBill.get(k);
      if (!ant || d.hora >= ant.hora) porBill.set(k, d);
    }
    return remessas.map(rem => {
      const c = carr.get(rem); const id = c ? c.transferCode : '';
      const classe = errosScan && errosScan.has(rem) ? 'Erro na consulta' : classificarId(id);
      const v = id ? desl.get(up(id)) : null;
      const dCarr = c ? parseData(c.scanDate) : null; const dCheg = v ? parseData(v.actualArrivalTime) : null;
      const dDesl = v ? parseData(v.deslacre) : null;
      const bd = id ? porBill.get(up(id) + '||' + rem) || porBill.get(id + '||' + rem) : null;
      const dDesc = bd ? parseData(bd.hora) : null;
      const tc = turnoDe(dCarr, turnos), th = turnoDe(dCheg, turnos), tl = turnoDe(dDesl, turnos), td = turnoDe(dDesc, turnos);
      let status = 'OK';
      if (classe === 'Erro na consulta') status = 'Erro na consulta';
      else if (!c) status = 'Sem carregamento na origem p/ CGE';
      else if (!id) status = 'Sem ID';
      else if (!v) status = 'ID sem trecho para o CGE';
      else if (!dDesl) status = 'Sem deslacre';
      return {
        'Remessa': rem, 'ID - Origem p/ CGE': id, 'Classificação ID': classe,
        'Base Origem (carregamento)': c ? c.inputDept : '', 'Data/Hora Carregamento Origem': dCarr, 'Turno Carregamento': tc.turno,
        'Data Turno Carregamento': tc.dataTurno, 'Lote Origem': c ? c.belongNo : '', 'Operador Carregamento Origem': c ? c.scanEmp : '',
        'Origem do Trecho': v ? v.sendNetworkName : '', 'Linha da Viagem': v ? v.shipmentName : '', 'Placa': v ? v.plateNumber : '',
        'Chegada CGE': dCheg, 'Turno Chegada': th.turno, 'Deslacre CGE': dDesl, 'Turno Deslacre': tl.turno, 'Data Turno Deslacre': tl.dataTurno,
        'Fim Descarga CGE': v ? parseData(v.unLoadingScanEndTime) : null,
        'Descarga CGE (bipou?)': bd ? 'Sim' : (v ? 'Não' : ''), 'Colaborador Descarga': bd ? bd.colab : '', 'Hora Descarga': dDesc, 'Turno Descarga': td.turno,
        'Status': status
      };
    });
  }

  // ---------- orquestração ----------
  function lotes(arr, n) { const o = []; for (let i = 0; i < arr.length; i += n) o.push(arr.slice(i, i + n)); return o; }
  async function consultarEmLotes(api, itens, tam, rotulo, cb) {
    const ls = lotes(itens, tam); const regs = []; const falhas = new Set(); const falhados = [];
    for (let i = 0; i < ls.length; i++) {
      if (api.sig && api.sig.aborted) throw new Cancelado('Cancelado');
      cb.progresso(i / ls.length, `Consultando ${rotulo}: lote ${i + 1} de ${ls.length}...`);
      try { regs.push(...await api.lote(ls[i])); cb.log(`Lote ${i + 1}/${ls.length} de ${rotulo}: ok.`); }
      catch (e) {
        if (e instanceof TokenInvalido || e instanceof Cancelado) throw e;
        ls[i].forEach(x => falhas.add(x)); falhados.push(i); cb.log(`Lote ${i + 1}/${ls.length} de ${rotulo} FALHOU (${e.message}). Seguindo.`);
      }
    }
    // segunda chance para os que falharam, se a maioria deu certo; na primeira nova falha para (o JMS segue fora)
    if (falhados.length && falhados.length <= ls.length / 2) {
      for (const i of falhados) {
        if (api.sig && api.sig.aborted) throw new Cancelado('Cancelado');
        cb.progresso(0.99, `Tentando de novo ${rotulo}: lote ${i + 1} de ${ls.length}...`);
        try { regs.push(...await api.lote(ls[i])); ls[i].forEach(x => falhas.delete(x)); cb.log(`Lote ${i + 1}/${ls.length} de ${rotulo}: ok na segunda tentativa.`); }
        catch (e) {
          if (e instanceof TokenInvalido || e instanceof Cancelado) throw e;
          cb.log(`Lote ${i + 1}/${ls.length} de ${rotulo} falhou de novo (${e.message}).`); break;
        }
      }
    }
    return { regs, falhas };
  }

  // Pipeline completo: remessas -> carregamento -> deslacre -> descarga -> relatório.
  async function gerarRelatorio(token, remessas, o, cb) {
    const base = o.base || CFG.BASE, cge = o.cge || CFG.CGE_COD;
    const op = { aprendidos: o.aprendidos, signal: o.signal, log: cb.log, fetch: o.fetch, pausa: o.pausa, esperas: o.esperas, janelaDias: o.janelaDias, scanSite: o.scanSite };
    cb.log(`${remessas.length} remessas únicas.`);
    cb.progresso(0.02, 'Consultando bipagens...');
    // Listas grandes (ex.: milhares vindas direto do JMS): só o carregamento basta para o relatório e é ~5x mais rápido.
    const soCarga = o.soCarga != null ? !!o.soCarga : remessas.length > 300;
    if (soCarga) cb.log('Lista grande: consultando só os bipes de carregamento (muito mais rápido).');
    const scanApi = new ScanApi(token, { ...op, soCarga });
    let fracScan = 0.02;
    scanApi.aoPagina = (n, t) => cb.progresso(fracScan, `Bipagens: página ${n}/${t} do lote atual...`);
    const scan = await consultarEmLotes(scanApi, remessas, CFG.LOTE_REMESSAS, 'bipagens', { ...cb, progresso: (p, m) => { fracScan = 0.02 + p * 0.38; cb.progresso(fracScan, m); } });
    if (scan.falhas.size === remessas.length) throw new Error('Todas as consultas falharam. Tente de novo em alguns minutos.');
    const carr = extrairCarregamento(scan.regs, base);
    if (scan.falhas.size) cb.log(`${scan.falhas.size} remessas ficaram como 'Erro na consulta'. Rode só elas de novo depois.`);
    const ids = [...new Set([...carr.values()].map(c => up(c.transferCode)).filter(x => x && x !== 'NAN' && x !== 'NONE'))];
    cb.log(`${carr.size} remessas com carregamento p/ ${base}; ${ids.length} IDs de viagem.`);

    let desl = new Map(), viagens = new Map(), viagensCge = [];
    if (ids.length) {
      cb.progresso(0.4, `Buscando deslacre no ${base}...`);
      const v = await consultarEmLotes(new ViagemApi(token, op), ids, CFG.LOTE_IDS, 'trechos de viagem', { ...cb, progresso: (p, m) => cb.progresso(0.4 + p * 0.25, m) });
      desl = extrairDeslacre(v.regs, base); viagens = extrairViagensTodas(v.regs);
      cb.log(`${v.falhas.size} IDs sem resposta da consulta de viagens.`);
    }

    // IDs que terminam num hub (não no CGE): busca as viagens que chegam ao CGE no período para cruzar por horário
    const semCge = ids.filter(i => !desl.has(i) && viagens.has(i) && up(viagens.get(i).fim) !== up(base));
    if (semCge.length) {
      try {
        let ini = null; for (const i of semCge) { const l = viagens.get(i); const d = parseData(l.deslacre) || parseData(l.chegada); if (d && (!ini || d < ini)) ini = d; }
        ini = addDias(ini || new Date(), -1);
        cb.progresso(0.64, `${semCge.length} IDs terminam num hub; buscando viagens hub -> ${base} para cruzar por horário...`);
        const api = new ViagemParaBaseApi(token, cge, op); api.tamanho = 100;
        viagensCge = [...extrairViagensTodas(await api.lote({ ini: fmtData(ini), fim: fmtData(addDias(new Date(), 1), true) })).values()];
        cb.log(`${semCge.length} IDs terminam num hub; ${viagensCge.length} viagens para o ${base} no período.`);
      } catch (e) { if (e instanceof TokenInvalido || e instanceof Cancelado) throw e; cb.log('Cruzamento por hub: falha ao buscar viagens (' + e.message + ').'); }
    }

    // Horário em que cada remessa foi expedida do CGE (limita qual viagem hub -> CGE pode ter trazido a remessa)
    const expedicao = new Map();
    for (const r of scan.regs || []) {
      if (!R_CARREGA.test(txt(r.scanType)) || up(r.inputDept) !== up(base)) continue;
      const b = txt(r.billNo); const t = txt(r.scanDate); if (b && t && (!expedicao.has(b) || t < expedicao.get(b))) expedicao.set(b, t);
    }
    const inferidas = new Map();
    for (const rem of remessas) {
      const c = carr.get(rem); if (!c) continue; const id = up(c.transferCode);
      if (!id || desl.has(id)) continue;
      const exp = (o.expedicao && o.expedicao(rem)) || expedicao.get(rem) || '';
      inferidas.set(rem, inferirViagemHub(id, exp, viagens, viagensCge, base));
    }
    const escolhidas = new Map(); for (const r of inferidas.values()) if (r.viagem) escolhidas.set(up(r.viagem.id), r.viagem);
    if (escolhidas.size) cb.log(`${[...inferidas.values()].filter(r => r.viagem).length} remessas cruzadas por horário com ${escolhidas.size} viagens hub -> ${base}.`);

    // descarga (só viagens que chegaram ao CGE), 3 consultas em paralelo
    const alvo = o.semDescarga ? [] : [...new Set([...desl.keys(), ...escolhidas.keys()])]; const porViagem = new Map(); let feitas = 0;
    cb.progresso(0.65, `Consultando descarregamento de ${alvo.length} viagens no CGE...`);
    let fila = 0; const abort = { erro: null };
    const trab = async () => {
      while (fila < alvo.length && !abort.erro) {
        if (o.signal && o.signal.aborted) throw new Cancelado('Cancelado');
        const id = alvo[fila++];
        try { porViagem.set(id, { registros: await new DescargaApi(token, cge, op).lote(id) }); }
        catch (e) {
          if (e instanceof TokenInvalido || e instanceof Cancelado) { abort.erro = e; return; }
          porViagem.set(id, { registros: [], erro: e.message });
          cb.log(`Descarga ${id}: ERRO ${e.message}`);
        }
        feitas++; cb.progresso(0.65 + 0.33 * feitas / Math.max(1, alvo.length), `Descarregamento: ${feitas} de ${alvo.length} viagens`);
      }
    };
    await Promise.all(Array.from({ length: CFG.WORKERS_DESCARGA }, trab));
    if (abort.erro) throw abort.erro;

    const { resumo, detalhe } = agregarDescarga(porViagem);
    const ultimo = new Map(); for (const d of detalhe) { const k = up(d.viagem); if (d.hora && d.hora > (ultimo.get(k) || '')) ultimo.set(k, d.hora); }
    for (const [id, v] of desl) if (!v.unLoadingScanEndTime && ultimo.has(id)) v.unLoadingScanEndTime = ultimo.get(id);
    const viagemInf = new Map(); // viagem hub -> CGE escolhida, no mesmo formato de 'desl'
    for (const [id, t] of escolhidas) viagemInf.set(id, { shipmentNo: id, deslacre: t.deslacre, actualArrivalTime: t.chegada, sendNetworkName: t.ini, shipmentName: t.linha, plateNumber: t.placa,
      unLoadingScanEndTime: t.fimDescarga || ultimo.get(id) || '' });
    const linhas = montarRelatorio(remessas, carr, desl, detalhe, scan.falhas, { turnos: o.turnos });
    cb.progresso(1, 'Concluído.');
    return { linhas, resumo, detalhe, colaboradores: porColaborador(resumo), brutos: { scan: scan.regs },
      carr, desl, viagens, viagensCge, inferidas, viagemInf, falhasScan: scan.falhas, scanRegs: scan.regs, classificarId, inferirViagemHub: (id, exp) => inferirViagemHub(id, exp, viagens, viagensCge, base) };
  }


  // ---------- Sem bipe na expedição: detalhamento por remessa (histórico de bipes + viagem de chegada) ----------
  // Entrada: registros "sem movimentação" já filtrados. Saída: { linhas, historico }.

  // ---- Quem ensacou / carregou o veículo que saiu (Sem bipe na expedição) ----
  const R_CARREGA = /carregamento/i;
  const fmtCurto = d => { const x = parseData(d); return x ? String(x.getUTCDate()).padStart(2, '0') + '/' + String(x.getUTCMonth() + 1).padStart(2, '0') + ' ' + String(x.getUTCHours()).padStart(2, '0') + ':' + String(x.getUTCMinutes()).padStart(2, '0') : txt(d); };
  /** Carregamento de SAÍDA do CGE: bipe de carregamento feito na base, com próxima parada diferente da base. */
  function saidaDoCge(regs, base) {
    const b = up(base); let r = null;
    for (const h of regs || []) {
      if (!R_CARREGA.test(txt(h.scanType)) || up(h.inputDept) !== b) continue;
      if (up(h.upOrNextStation) === b) continue;
      if (!r || (parseData(h.scanDate) || 0) >= (parseData(r.scanDate) || 0)) r = h;
    }
    return r ? { scanEmp: txt(r.scanEmp), scanDate: txt(r.scanDate), transferCode: txt(r.transferCode), destino: txt(r.upOrNextStation), belongNo: txt(r.belongNo) } : null;
  }
  /** Viagens que SAEM da base: id -> placa, linha, horário de saída (campos do TMS, com alternativas). */
  function extrairSaida(registros, base) {
    const b = up(base); const m = new Map();
    for (const r of registros || []) {
      if (up(r.sendNetworkName || r.startName) !== b) continue;
      const id = up(r.shipmentNo);
      const ant = m.get(id);
      const saiu = txt(r.actualDepartureTime || r.actualStartTime || r.actualSendTime || r.sendTime || r.actualDepartTime);
      if (!ant || (!ant.saida && saiu)) m.set(id, { shipmentNo: id, shipmentName: txt(r.shipmentName), plateNumber: txt(r.plateNumber), saida: saiu, destino: txt(r.arriveNetworkName || r.endName) });
    }
    return m;
  }

  // Linha do tempo da viagem de SAÍDA a partir do traceDetail: janela de carregamento, lacre, saída e quem fez cada etapa na base.
  const ESTADO_VIAGEM = { 0: 'Planejada', 1: 'Sem saída', 2: 'Carregada', 3: 'Em trânsito', 4: 'Concluída', 5: 'Cancelada' };
  function resumirViagemSaida(d, base) {
    const sh = (d && d.shipmentDetail) || {};
    const ps = (sh.tmsShipmentStopVOList || []).slice().sort((a, b) => (a.sortNum || 0) - (b.sortNum || 0));
    const i0 = ps.findIndex(s => up(s.networkName) === up(base));
    const o = ps[i0 >= 0 ? i0 : 0] || {}, ult = ps.length > 1 ? ps[ps.length - 1] : {};
    const ev = ((d && d.eventList) || []).filter(e => up(e.networkName) === up(base) || (o.networkCode && String(e.networkCode) === String(o.networkCode)));
    const quem = t => { const m = {}; ev.filter(e => Number(e.eventType) === t && txt(e.createByName)).forEach(e => { const k = txt(e.createByName); m[k] = (m[k] || 0) + 1; }); return Object.entries(m).sort((a, b) => b[1] - a[1]).map(([k, n]) => k + (n > 1 ? ' (' + n + ')' : '')).join('; '); };
    const prim = t => { const l = ev.filter(e => Number(e.eventType) === t && txt(e.eventDate)).map(e => txt(e.eventDate)).sort(); return l[0] || ''; };
    return { estado: ESTADO_VIAGEM[sh.shipmentState] || txt(sh.shipmentState), planejSaida: txt(o.plannedDepartureTime), saidaReal: txt(o.actualDepartureTime) || prim(5),
      cargaIni: txt(o.loadStartTime), cargaFim: txt(o.loadEndTime), lacre: txt(o.lockTime) || prim(3), lacrou: quem(3), ponto: quem(5), carregadores: quem(1),
      destino: txt(ult.networkName), chegadaDestino: txt(ult.actualArrivalTime), deslacreDestino: txt(ult.unlockTime) };
  }
  /** A remessa estava pronta antes da carga, durante ela ou depois do lacre? Define se a falha é de quem carregou ou de quem não a deixou pronta a tempo. */
  function janelaViagem(t, tl) {
    if (!t || !tl) return '';
    const ini = parseData(tl.cargaIni), fim = parseData(tl.cargaFim), corte = parseData(tl.lacre) || parseData(tl.saidaReal) || fim;
    if (ini && t < ini) return 'Pronta ANTES da carga (carregadores deveriam ter pegado)';
    if (corte && t > corte) return 'Pronta DEPOIS do lacre (perdeu a viagem)';
    if (ini || corte) return 'Pronta DURANTE a carga (carregada sem bipe?)';
    return 'Viagem sem janela de carga registrada';
  }

  async function gerarExpDetalhe(token, flagged, o, cb) {
    cb = cb || { log() {}, progresso() {} };
    const base = o.base || CFG.BASE;
    const op = { aprendidos: o.aprendidos, signal: o.signal, log: cb.log, fetch: o.fetch, pausa: o.pausa, esperas: o.esperas, janelaDias: o.janelaDias, scanSite: o.scanSite };
    const rems = [...new Set(flagged.map(r => limparRemessa(r.billcode)).filter(Boolean))];
    cb.progresso(0.05, 'Buscando histórico de bipes das remessas...');
    const scan = await consultarEmLotes(new ScanApi(token, op), rems, CFG.LOTE_REMESSAS, 'bipagens', { ...cb, progresso: (p, m) => cb.progresso(0.05 + p * 0.6, m) });
    if (rems.length && scan.falhas.size === rems.length) throw new Error('Todas as consultas de histórico falharam. Tente de novo em alguns minutos.');
    const carr = extrairCarregamento(scan.regs, base);
    const ids = [...new Set([...carr.values()].map(c => up(c.transferCode)).filter(x => x && x !== 'NAN' && x !== 'NONE'))];
    let desl = new Map();
    if (ids.length) {
      cb.progresso(0.68, 'Buscando viagens de chegada ao CGE...');
      const v = await consultarEmLotes(new ViagemApi(token, op), ids, CFG.LOTE_IDS, 'trechos de viagem', { ...cb, progresso: (p, m) => cb.progresso(0.68 + p * 0.27, m) });
      desl = extrairDeslacre(v.regs, base);
    }
    // Sacas (lotes) citadas nos bipes do CGE: consulta o histórico da própria saca para achar quem a carregou na saída.
    const ehCge = h => up(h.inputDept) === up(base);
    const sacasDe = new Map();
    for (const h of scan.regs) { const bn = txt(h.belongNo); if (bn && ehCge(h)) sacasDe.set(bn, 1); }
    const sacas = [...sacasDe.keys()];
    let sacaRegs = []; let sacaFalha = !sacas.length;
    if (sacas.length && o.consultarSacas !== false) {
      cb.progresso(0.9, 'Buscando carregamento das sacas...');
      try {
        const api = new SacaCargaApi(token, { ...op, pausa: 0 });
        // a busca de cada saca começa no dia em que ela foi montada (menos 1 dia): menos dados e mais rápido
        const primeiroDia = new Map();
        for (const h of scan.regs) { const bn = txt(h.belongNo); if (bn && ehCge(h)) { const d = txt(h.scanDate).slice(0, 10); if (!primeiroDia.has(bn) || d < primeiroDia.get(bn)) primeiroDia.set(bn, d); } }
        api.iniDe = sc => { const d = primeiroDia.get(sc); if (!d) return null; const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() - 1); return x.toISOString().slice(0, 10) + ' 00:00:00'; };
        let ok = 0, falhou = 0, i = 0; const tSacas = Date.now();
        await Promise.all(Array.from({ length: Math.min(4, sacas.length) }, async () => {
          while (i < sacas.length) {
            if (op.signal && op.signal.aborted) throw new Cancelado('Cancelado');
            // não trava: se as primeiras consultas só falham ou passou de 5 min, segue com o que já tem
            if ((falhou >= 10 && ok === 0) || Date.now() - tSacas > (o.limiteSacasMs || 300000)) { i = sacas.length; cb.log('Consulta das sacas interrompida (' + (falhou >= 10 && ok === 0 ? 'só falhas' : 'tempo') + '); seguindo com o que foi lido.'); break; }
            const sc = sacas[i++]; cb.progresso(0.9 + 0.09 * (i / sacas.length), `Buscando carregamento das sacas (${i}/${sacas.length})...`);
            try { const d = await api.pagina(sc, 1); (d.records || []).forEach(h => sacaRegs.push({ ...h, belongNo: txt(h.belongNo) || sc })); ok++; }
            catch (e) { if (e instanceof TokenInvalido || e instanceof Cancelado) throw e; falhou++; }
          }
        }));
        sacaFalha = ok === 0; if (falhou) cb.log(`${falhou} sacas sem resposta na consulta de carregamento.`);
      }
      catch (e) { if (e instanceof TokenInvalido || e instanceof Cancelado) throw e; sacaFalha = true; cb.log('Consulta das sacas falhou (' + e.message + '). Seguindo só com o histórico das remessas.'); }
    }
    const porSaca = new Map();
    for (const h of sacaRegs) for (const k of [txt(h.billNo), txt(h.belongNo)]) if (k) { if (!porSaca.has(k)) porSaca.set(k, []); porSaca.get(k).push(h); }
    const saidaSaca = new Map(); const idsSaida = new Set();
    for (const sc of sacas) { const sd = saidaDoCge(porSaca.get(sc), base); if (sd) { saidaSaca.set(sc, sd); const id = up(sd.transferCode); if (id && id !== 'NAN' && id !== 'NONE') idsSaida.add(id); } }
    for (const h of scan.regs) { const sd = saidaDoCge([h], base); if (sd) { const id = up(sd.transferCode); if (id && id !== 'NAN' && id !== 'NONE') idsSaida.add(id); } }
    let viagSaida = new Map();
    if (idsSaida.size) {
      try { const vs = await consultarEmLotes(new ViagemApi(token, op), [...idsSaida], CFG.LOTE_IDS, 'viagens de saída', { ...cb, progresso: () => {} }); viagSaida = extrairSaida(vs.regs, base); }
      catch (e) { if (e instanceof TokenInvalido || e instanceof Cancelado) throw e; cb.log('Consulta das viagens de saída falhou (' + e.message + ').'); }
    }
    // Linha do tempo de cada viagem de saída (carga, lacre, saída, quem fez cada etapa)
    const tlSaida = new Map();
    if (idsSaida.size && o.detalheSaida !== false) {
      cb.progresso(0.97, 'Buscando linha do tempo das viagens de saída...');
      const lista = [...idsSaida]; let ii = 0, falhouTl = 0, okTl = 0, primeiroErro = ''; const t0 = Date.now(), limite = o.limiteLinhaTempoMs || 90000;
      await Promise.all(Array.from({ length: Math.min(6, lista.length) }, async () => {
        while (ii < lista.length) {
          if (op.signal && op.signal.aborted) throw new Cancelado('Cancelado');
          // nunca trava a análise: passou do tempo ou as primeiras consultas só falham -> segue sem a linha do tempo
          if (Date.now() - t0 > limite || (falhouTl >= 8 && okTl === 0)) { ii = lista.length; break; }
          const id = lista[ii++]; cb.progresso(0.97 + 0.02 * ii / lista.length, `Linha do tempo das viagens de saída (${ii}/${lista.length})...`);
          try { tlSaida.set(id, resumirViagemSaida(await new SaidaDetalheApi(token, { ...op, pausa: 0, esperas: o.esperas || [2] }).pagina(id, 1), base)); okTl++; }
          catch (e) { if (e instanceof TokenInvalido || e instanceof Cancelado) throw e; falhouTl++; if (!primeiroErro) primeiroErro = String(e.message || e).slice(0, 160); }
        }
      }));
      cb.log(`Linha do tempo das viagens de saída: ${okTl} de ${lista.length} consultadas` + (falhouTl ? ` · ${falhouTl} falharam (${primeiroErro})` : '') + (Date.now() - t0 > limite ? ' · interrompida por tempo' : '') + '.');
    }
    const porRem = new Map();
    for (const h of scan.regs) { const k = limparRemessa(h.billNo); if (!porRem.has(k)) porRem.set(k, []); porRem.get(k).push(h); }
    const ts = h => { const d = parseData(h.scanDate); return d ? d.getTime() : 0; };
    const ult = a => a.length ? a[a.length - 1] : null;
    const D = s => parseData(s);
    const linhas = flagged.map(r => {
      const rem = limparRemessa(r.billcode);
      const hist = (porRem.get(rem) || []).slice().sort((a, b) => ts(a) - ts(b));
      const noCge = hist.filter(h => up(h.inputDept) === up(base));
      const tipo = h => txt(h.scanType);
      const cheg = ult(noCge.filter(h => /chegada/i.test(tipo(h))));
      const desc = ult(noCge.filter(h => /descarga/i.test(tipo(h))));
      const ultCge = ult(noCge);
      const ultSis = ult(hist); // último bipe de TODO o histórico da remessa no JMS (qualquer base), não só o do CGE
      const c = carr.get(rem); const id = c ? c.transferCode : '';
      const v = id ? desl.get(up(id)) : null;
      const loteEsp = (c && c.belongNo) || txt((noCge.find(h => txt(h.belongNo)) || {}).belongNo);
      const loteUlt = ultCge ? txt(ultCge.belongNo) : '';
      let confere = 'Sem histórico';
      if (ultCge) confere = !loteUlt ? 'Sem lote no último bipe' : (loteEsp && up(loteEsp) !== up(loteUlt) ? 'Divergente' : 'Sim');
      let diag;
      if (scan.falhas.has(rem)) diag = 'Erro na consulta';
      else if (!hist.length) diag = 'Sem histórico no JMS (janela)';
      else if (!noCge.length) diag = 'Sem passagem registrada no CGE';
      else if (/problem/i.test(tipo(ultCge))) diag = 'Último bipe é de pacote problemático';
      else if (confere === 'Divergente') diag = 'Lote do último bipe diferente do esperado';
      else if (confere === 'Sem lote no último bipe') diag = 'Último bipe sem lote';
      else if (cheg && !desc) diag = 'Chegou ao CGE sem bipe de descarga';
      else diag = 'Recebido no CGE e sem bipe de expedição';
      // --- análise de saída: saca, quem bipou, quem carregou ---
      const noCgeAsc = noCge;
      const comSaca = noCgeAsc.filter(h => txt(h.belongNo));
      const saca = comSaca.length ? txt(comSaca[comSaca.length - 1].belongNo) : '';
      const primSaca = saca ? comSaca.find(h => txt(h.belongNo) === saca) : null;
      const proprio = saidaDoCge(noCgeAsc, base);
      const dSaca = saca ? saidaSaca.get(saca) : null;
      const sd = proprio || dSaca;
      const vs = sd && sd.transferCode ? viagSaida.get(up(sd.transferCode)) : null;
      let sitSaca;
      if (!hist.length || !noCge.length) sitSaca = 'Sem passagem no CGE';
      else if (!saca) sitSaca = 'Remessa sem saca (lote)';
      else if (proprio) sitSaca = 'Remessa com bipe de carregamento';
      else if (dSaca) sitSaca = 'Saca carregada; remessa sem bipe';
      else if (sacaFalha) sitSaca = 'Saca não consultada';
      else sitSaca = 'Saca sem carregamento registrado';
      const ultQuem = ultCge ? txt(ultCge.scanEmp) : '';
      const proxLote = primSaca ? txt(primSaca.upOrNextStation) : '';
      let resp = '', respPapel = ''; // definido depois, a partir da viagem de saída (não pelo último bipe)
      const linhaTempo = noCge.map(h => fmtCurto(h.scanDate) + ' ' + txt(h.scanType).replace(/^Digitalização d[eo] /i, '') + ' (' + txt(h.scanEmp) + ')').join(' → ');
      return {
        'Saca (lote)': saca, 'Bipou a saca no CGE': primSaca ? txt(primSaca.scanEmp) : '', 'Hora bipe da saca': primSaca ? txt(primSaca.scanDate) : '',
        'Situação da saca': sitSaca, 'Colaborador carregamento saída': sd ? sd.scanEmp : '', 'Hora carregamento saída': sd ? sd.scanDate : '',
        'ID viagem de saída': sd ? sd.transferCode : '', 'Destino da saída': sd ? sd.destino : '', 'Linha viagem de saída': vs ? vs.shipmentName : '',
        'Placa de saída': vs ? vs.plateNumber : '', 'Saída do veículo': vs ? vs.saida : '', 'Remessa bipada no carregamento?': proprio ? 'Sim' : 'Não',
        'Último bipe (sistema)': ultSis ? txt(ultSis.scanDate) : '', 'Último bipe sistema (quem)': ultSis ? txt(ultSis.scanEmp) : '', 'Último bipe sistema (tipo)': ultSis ? txt(ultSis.scanType).replace(/^Digitalização d[eo] /i, '') : '', 'Último bipe sistema (base)': ultSis ? txt(ultSis.inputDept) : '',
        'Hora último bipe CGE': ultCge ? txt(ultCge.scanDate) : '', 'Último bipe no CGE (quem)': ultQuem, 'Último bipe no CGE (tipo)': ultCge ? txt(ultCge.scanType).replace(/^Digitalização d[eo] /i, '') : '', 'Responsável provável': resp, 'Papel do responsável': respPapel, 'Linha do tempo no CGE': linhaTempo,
        'Remessa': rem, 'Pedidos': r.packageNumber, 'Nome fantasia': txt(r.abbreviation) || txt(r.customerName), 'Origem do pedido': txt(r.orderSourceName),
        'Tipo de produto': txt(r.expressTypeName), 'Base remetente': txt(r.pickNetworkName), 'Regional destino': txt(r.dispatchFinanceName),
        'Estado destino': txt(r.receiverProvinceName), 'Base de entrega': txt(r.dispatchNetworkName), 'Segmento (3 segmentos)': txt(r.threeSegmentCode),
        'Tipo da última operação': txt(r.operateType).replace(/^[^/]*\//, ''), 'Operador do último bipe': txt(r.operateUser), 'Última operação': txt(r.operateTime),
        'Aging': txt(r.overType), 'Pacote problemático': txt(r.problemName), 'Ordem de tarefa (último bipe)': txt(r.transfercode),
        'ID origem p/ CGE': id, 'Classificação do ID': classificarId(id), 'Base origem (carregamento)': c ? c.inputDept : '',
        'Carregamento origem': c ? c.scanDate : '', 'Operador carregamento origem': c ? c.scanEmp : '', 'Lote esperado': loteEsp,
        'Linha da viagem': v ? v.shipmentName : '', 'Placa': v ? v.plateNumber : '', 'Chegada CGE (viagem)': v ? v.actualArrivalTime : '',
        'Deslacre CGE': v ? v.deslacre : '', 'Bipe de chegada CGE': cheg ? txt(cheg.scanDate) : '', 'Operador chegada CGE': cheg ? txt(cheg.scanEmp) : '',
        'Descarga CGE (bipou?)': desc ? 'Sim' : 'Não', 'Colaborador descarga': desc ? txt(desc.scanEmp) : '', 'Hora descarga': desc ? txt(desc.scanDate) : '',
        'Descarga no relatório': txt(r.unloadArriveTime), 'Colaborador descarga (relatório)': txt(r.unloadPackageEmp), 'ID viagem recebida (relatório)': txt(r.arriveOrder), 'Última parada (relatório)': txt(r.lastStop), 'Próxima parada do lote': proxLote, 'Lote no último bipe': loteUlt, 'Lote confere?': confere, 'Bipes no CGE': noCge.length, 'Bipes total': hist.length, 'Diagnóstico': diag
      };
    });
    // Associação provável: para saca/remessa que NUNCA foi carregada, acha a primeira viagem que saiu do CGE para o mesmo destino depois do ensacamento
    // (viagens vistas pelas sacas que foram carregadas) e quem a carregou. É hipótese, não prova: a coluna diz isso.
    const saidas = [];
    for (const [sc, sd] of saidaSaca) saidas.push({ id: up(sd.transferCode), destino: up(sd.destino), t: ts({ scanDate: sd.scanDate }), emp: sd.scanEmp, hora: sd.scanDate });
    for (const l of linhas) {
      if (l['Remessa bipada no carregamento?'] === 'Sim' || l['Situação da saca'] === 'Saca carregada; remessa sem bipe') continue;
      const dest = up(l['Próxima parada do lote'] || '');
      const base0 = parseData(l['Hora bipe da saca']) || parseData(l['Descarga no relatório']);
      if (!dest || !base0) continue;
      const cand = saidas.filter(x => x.destino === dest && x.t >= base0.getTime()).sort((a, b) => a.t - b.t);
      if (!cand.length) continue;
      const v = cand[0].id, mesmas = cand.filter(x => x.id === v), emps = {};
      mesmas.forEach(x => { if (x.emp) emps[x.emp] = (emps[x.emp] || 0) + 1; });
      const vs = viagSaida.get(v);
      l['Viagem candidata (hipótese)'] = v; l['Linha da viagem candidata'] = vs ? vs.shipmentName : ''; l['Placa da viagem candidata'] = vs ? vs.plateNumber : '';
      l['Carregadores da viagem candidata'] = Object.entries(emps).sort((a, b) => b[1] - a[1]).map(([e, n]) => e + ' (' + n + ' sacas)').join('; ');
    }
    // Análise pela VIAGEM DE SAÍDA: primeiro descobre em qual viagem a remessa saiu (ou deveria sair), quando foi carregada, lacrada e despachada,
    // e só então cruza com quem fez cada etapa. Não usa o último bipe como responsável.
    for (const l of linhas) {
      const conf = txt(l['ID viagem de saída']), id = up(conf || l['Viagem candidata (hipótese)']);
      const tl = id ? tlSaida.get(id) : null, bipada = l['Remessa bipada no carregamento?'] === 'Sim';
      l['Viagem de saída (usada)'] = id;
      l['Vínculo com a viagem'] = !id ? 'Sem viagem de saída identificada' : bipada ? 'Bipe próprio de carregamento' : conf ? 'Confirmado pela saca' : 'Hipótese: 1ª viagem ao mesmo destino após o ensacamento';
      Object.assign(l, { 'Estado da viagem de saída': '', 'Saída planejada': '', 'Carga início (viagem)': '', 'Carga fim (viagem)': '', 'Lacre (viagem)': '', 'Quem lacrou': '', 'Quem bateu ponto de saída': '',
        'Carregadores da viagem de saída': '', 'Saída real': '', 'Chegada no destino': '', 'Deslacre no destino': '', 'Remessa x janela da viagem': '' });
      if (tl) Object.assign(l, { 'Estado da viagem de saída': tl.estado, 'Saída planejada': tl.planejSaida, 'Carga início (viagem)': tl.cargaIni, 'Carga fim (viagem)': tl.cargaFim, 'Lacre (viagem)': tl.lacre,
        'Quem lacrou': tl.lacrou, 'Quem bateu ponto de saída': tl.ponto, 'Carregadores da viagem de saída': tl.carregadores, 'Saída real': tl.saidaReal, 'Chegada no destino': tl.chegadaDestino, 'Deslacre no destino': tl.deslacreDestino });
      const t = parseData(l['Hora bipe da saca']) || parseData(l['Hora último bipe CGE']) || parseData(l['Última operação']);
      const janela = tl ? janelaViagem(t, tl) : ''; l['Remessa x janela da viagem'] = janela;
      let resp = '', papel = '';
      if (bipada) { resp = l['Colaborador carregamento saída']; papel = 'Carregou (remessa bipada)'; }
      else if (conf && l['Colaborador carregamento saída']) { resp = l['Colaborador carregamento saída']; papel = 'Carregou a saca na viagem de saída (confirmado)'; }
      else if (tl && /DEPOIS do lacre/.test(janela)) { resp = l['Bipou a saca no CGE'] || ''; papel = 'Pronta só depois do lacre: não foi enviada (perdeu a viagem)'; }
      else if (tl) { resp = tl.lacrou || tl.carregadores || ''; papel = 'Equipe que lacrou/carregou a viagem candidata (hipótese)'; }
      else papel = 'Sem viagem de saída identificada (provavelmente ainda no CGE)';
      l['Responsável provável'] = resp; l['Papel do responsável'] = papel;
      // cruzamento com o último bipe (segundo modo de análise, mantido junto da análise pela viagem)
      const tUb = parseData(l['Hora último bipe CGE']);
      let ubx = '';
      if (!tUb) ubx = 'Sem bipe no CGE';
      else if (!tl) ubx = 'Sem viagem para comparar';
      else if (parseData(tl.saidaReal) && tUb > parseData(tl.saidaReal)) ubx = 'Último bipe DEPOIS da saída da viagem';
      else if (parseData(tl.cargaIni) && tUb < parseData(tl.cargaIni)) ubx = 'Último bipe ANTES da carga da viagem';
      else ubx = 'Último bipe DENTRO da janela da viagem';
      l['Último bipe x viagem'] = ubx;
      const norm = x => up(x).replace(/\s+/g, ' ').trim(), ub = norm(l['Último bipe no CGE (quem)']), rp = norm(resp);
      l['Último bipe = responsável da viagem?'] = !ub || !rp ? '' : (rp.split(';').some(n => norm(n.replace(/\s*\(\d+\)\s*$/, '')) === ub) || rp === ub ? 'Mesma pessoa' : 'Pessoas diferentes');
      const quando = tl && tl.saidaReal ? ' (saída real ' + fmtCurto(tl.saidaReal) + (tl.lacre ? ', lacre ' + fmtCurto(tl.lacre) + (tl.lacrou ? ' por ' + tl.lacrou : '') : '') + ')' : '';
      let concl;
      if (bipada) concl = 'Carregada e bipada na viagem ' + id + '.';
      else if (!id) concl = 'Sem viagem de saída identificada: nenhuma remessa da saca teve carregamento bipado.';
      else if (conf) concl = tl && tl.saidaReal ? 'SAIU na viagem ' + id + quando + ' dentro da saca ' + l['Saca (lote)'] + ', mas a remessa não foi bipada: esquecimento de bipe de carregamento' + (resp ? ' (carregou a saca: ' + resp + ')' : '') + '.'
        : 'Saca carregada na viagem ' + id + ', que ainda não saiu; a remessa não foi bipada' + (resp ? ' (carregou a saca: ' + resp + ')' : '') + '.';
      else concl = tl && tl.saidaReal ? 'Viagem provável ' + id + ' (hipótese, mesmo destino após o ensacamento) já SAIU' + quando + '; ' + (/DEPOIS do lacre/.test(janela) ? 'a remessa ficou pronta só depois do lacre (perdeu a viagem).' : 'se a remessa foi nela, faltou o bipe de carregamento.') : 'Viagem provável ' + id + ' (hipótese) ainda não saiu.';
      l['Conclusão'] = concl + (l['Último bipe no CGE (quem)'] ? ' Último bipe no CGE: ' + l['Último bipe no CGE (quem)'] + ' em ' + fmtCurto(l['Hora último bipe CGE']) + ' (' + (l['Último bipe no CGE (tipo)'] || 'bipe') + ').' : '');
    }
    // Linha do tempo x turno: compara quando a saca/remessa foi carregada com quando foi descarregada no CGE
    // (carregada depois da descarga = foi deixada para trás e recuperada com atraso; antes = carga de ciclo anterior; nunca = ficou no CGE).
    const tn = (d) => { const x = parseData(d); return x ? turnoDe(x, o.turnos).turno : ''; };
    for (const l of linhas) {
      const dDesc = parseData(l['Descarga no relatório']) || parseData(l['Hora descarga']);
      const dCarg = parseData(l['Hora carregamento saída']);
      let st, atraso = '';
      if (!dDesc) st = 'Sem horário de descarga';
      else if (!dCarg) st = l['Situação da saca'] === 'Saca não consultada' ? 'Carregamento não consultado' : 'Nunca carregada no CGE (ficou para trás)';
      else if (dCarg.getTime() >= dDesc.getTime()) { st = 'Carregada depois da descarga (recuperada com atraso)'; atraso = Math.round((dCarg - dDesc) / 60000); }
      else st = 'Carregamento anterior à descarga (ciclo anterior)';
      l['Carregamento x descarga'] = st; l['Atraso descarga→carregamento (min)'] = atraso;
      l['Turno descarga'] = tn(l['Descarga no relatório'] || l['Hora descarga']);
      l['Turno ensacamento'] = tn(l['Hora bipe da saca']);
      l['Turno carregamento saída'] = tn(l['Hora carregamento saída']);
      const tResp = /^Carregou/.test(l['Papel do responsável']) ? l['Turno carregamento saída'] : /^Equipe/.test(l['Papel do responsável']) ? tn(l['Lacre (viagem)'] || l['Carga fim (viagem)']) : tn(l['Hora bipe da saca'] || l['Hora último bipe CGE'] || l['Última operação']);
      l['Turno do responsável'] = tResp;
      l['Turno último bipe CGE'] = tn(l['Hora último bipe CGE']);
      // ÚLTIMA MOVIMENTAÇÃO REAL: último bipe do histórico de cada remessa (qualquer base); sem histórico, cai no horário do relatório
      const dRel = parseData(l['Última operação']), dSis = parseData(l['Último bipe (sistema)']), dReal = dSis || dRel;
      const turno3 = d => !d ? '' : (d.getHours() >= 6 && d.getHours() < 14 ? 'Turno 1' : d.getHours() >= 14 && d.getHours() < 22 ? 'Turno 2' : 'Turno 3');
      const agora = o.agora || new Date();
      l['Última movimentação (real)'] = dReal ? `${dReal.getFullYear()}-${pad(dReal.getMonth() + 1)}-${pad(dReal.getDate())} ${pad(dReal.getHours())}:${pad(dReal.getMinutes())}:${pad(dReal.getSeconds())}` : '';
      l['Fonte da última movimentação'] = dSis ? 'Histórico de bipes (JMS)' : (dRel ? 'Relatório (sem histórico)' : '');
      l['Turno última movimentação'] = turno3(dReal);
      l['Dia da última movimentação'] = dReal ? `${pad(dReal.getDate())}/${pad(dReal.getMonth() + 1)}/${dReal.getFullYear()}` : '';
      const hPar = dReal ? (agora - dReal) / 3600000 : null;
      l['Parado há (h)'] = hPar == null ? '' : Math.max(0, Math.round(hPar * 10) / 10);
      l['Faixa de tempo parado'] = hPar == null ? '' : hPar < 6 ? 'Até 6 h' : hPar < 12 ? '6 a 12 h' : hPar < 24 ? '12 a 24 h' : hPar < 48 ? '1 a 2 dias' : hPar < 72 ? '2 a 3 dias' : 'Mais de 3 dias';
      const difMin = dSis && dRel ? Math.round((dSis - dRel) / 60000) : null;
      l['Histórico x relatório (min)'] = difMin == null ? '' : difMin;
      l['Histórico x relatório'] = difMin == null ? (dSis ? 'Sem horário no relatório' : 'Sem histórico no JMS') : Math.abs(difMin) <= 1 ? 'Confere' : difMin > 0 ? 'Histórico mais novo que o relatório' : 'Relatório mais novo que o histórico';
    }
    const cont = {}; linhas.forEach(l => { if (l['Saca (lote)']) cont[l['Saca (lote)']] = (cont[l['Saca (lote)']] || 0) + 1; });
    linhas.forEach(l => { l['Sem bipe na mesma saca'] = l['Saca (lote)'] ? cont[l['Saca (lote)']] : ''; });
    cb.progresso(1, 'Detalhamento concluído.');
    return { linhas, historico: scan.regs.slice().sort((a, b) => (limparRemessa(a.billNo) + txt(a.scanDate)).localeCompare(limparRemessa(b.billNo) + txt(b.scanDate))), falhas: scan.falhas };
  }

  const API = { CFG, TokenInvalido, Cancelado, limparToken, parseData, t2, turnoDe, normTurnos, ScanApi, SacaCargaApi, ViagemApi, DescargaApi, EsteiraApi, RelatorioApi, ViagemParaBaseApi, SecundariaListaApi,ExpedicaoApi, PrazoApi, ScScApi, SaidaListaApi, SaidaDetalheApi, SaidaCargaApi, SaidaGetApi, SaidaBipesApi, saidaBipesViagem, RecebimentoApi, AvariaDetalheApi, AvariaResumoApi, ExtravioDetalheApi, ExtravioResumoApi, ReportApi, gerarExpDetalhe, semBipeRecebimento, baseFbrDeRegistros, CAMPOS_FBR,
    extrairCarregamento, naoBipadoExpedicao, semBipeRecebimento, classificarId, extrairDeslacre, extrairViagensTodas, inferirViagemHub, saidaDoCge, extrairSaida, parseLista, agregarDescarga, porColaborador, montarRelatorio, gerarRelatorio, consultarEmLotes };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Core = API;
})(typeof self !== 'undefined' ? self : globalThis);
