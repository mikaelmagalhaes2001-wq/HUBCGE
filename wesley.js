'use strict';
/* ANÁLISES WESLEY (tela). Mostra o que o motor guardou (wesley-bg.js); não consulta o JMS por conta própria. O sorter, que é
   leitura obrigatória, a própria tela lê assim que abre, sem depender do motor de fundo (ocupado com o JMS ou desatualizado). */
(function () {
  const W = window.WESLEY, $ = (id) => document.getElementById(id);
  const DEMO = !(window.chrome && chrome.storage && chrome.storage.local);
  const S = { dia: '', dias: {}, bip: {}, bat: {}, cons: {}, srv: {}, tec: {}, tecErro: '', srvEstado: null, motor: null, cfg: {}, aut: new Set(), resumos: {}, aberto: null, pagina: 0 };
  const esc = (s) => String(s === null || s === undefined ? '' : s).replace(/[&<>"]/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
  const nf = (n) => Math.round(Number(n) || 0).toLocaleString('pt-BR');
  const curto = (n) => (n >= 100000 ? Math.round(n / 1000) + ' mil' : n >= 10000 ? (n / 1000).toFixed(1).replace('.', ',') + ' mil' : nf(n));
  const pc = (v, c) => (v === null || v === undefined ? '—' : (100 * v).toFixed(c === undefined ? 1 : c).replace('.', ',') + '%');
  const dur = (m) => { if (m === null || m === undefined) return '—'; const a = Math.round(Math.abs(m)), s = m < 0 ? '−' : ''; return s + (a >= 60 ? Math.floor(a / 60) + 'h' + String(a % 60).padStart(2, '0') : a + ' min'); };
  const hm = (s) => (s ? String(s).slice(11, 16) : '—');
  const dh = (s, dia) => (!s ? '—' : String(s).slice(0, 10) === dia ? hm(s) : String(s).slice(8, 10) + '/' + String(s).slice(5, 7) + ' ' + hm(s));
  const br = (d) => d.slice(8, 10) + '/' + d.slice(5, 7);
  const SEM = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  const semana = (d) => SEM[new Date(d + 'T00:00:00Z').getUTCDay()];
  const hojeBR = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  const ontem = () => W.somaDia(hojeBR(), -1);
  const valor = (ind, v) => (v === null || v === undefined ? '—' : ind.tipo === 'pct' ? pc(v) : ind.tipo === 'min' ? dur(v) : nf(v));

  /** o que há guardado do dia: leitura do JMS + produção lida direto no sorter (qualquer uma das duas já aparece) */
  function registro(dia) {
    const j = S.dias[dia], srv = S.srv[dia] || (j && j.srv), bip = S.bip[dia] || (j && j.bip), bat = S.bat[dia] || (j && j.bat), cons = S.cons[dia] || (j && j.cons);
    if (!j && !srv) return null;
    // o manual (bipagens) pode ficar pronto antes das viagens e dos relatórios: vai junto mesmo sem a leitura do JMS do dia
    return j ? Object.assign({}, j, { srv, bip, bat, cons }) : { dia, lidoEm: srv.lidoEm, avisos: [], falhas: 0, soSorter: true, srv, bip, bat, cons };
  }
  function resumo(dia) {
    const r = registro(dia); if (!r) return null;
    const chave = dia + '|' + r.lidoEm + '|' + (r.srv ? r.srv.lidoEm : '') + '|' + (r.bip ? r.bip.lidoEm + r.bip.completa + (r.bip.feitas || []).length : '') + (r.bat ? r.bat.lidoEm : '') + (r.cons ? r.cons.lidoEm : '') + '|' + (r.esteira ? r.esteira.feitas.length : 0) + '|' + S.aut.size;
    const c = S.resumos[dia]; if (c && c.chave === chave) return c.v;
    const v = W.resumir(r, S.aut); S.resumos[dia] = { chave, v }; return v;
  }

  /** o porquê de um número não estar disponível: nunca mostrar zero no lugar de dado que falta */
  function motivo(ind, dia) {
    const r = registro(dia);
    if (!r) return 'dia ainda não lido';
    if (ind.id === 'receb' && r.receb && r.receb.some((v) => !v.rec)) return 'falta reler as viagens do dia para contar veículo a veículo';
    if ((ind.id === 'receb' && r.receb) || (ind.id === 'exped' && r.exped)) return `lendo as bipagens do dia: ${lidasBip(dia)} de 48 horas`;
    if (['receb', 'chegadas', 'deslacre', 'tdesc'].includes(ind.id)) return r.receb ? 'sem veículo com esse dado no turno' : 'viagens não lidas';
    if (ind.id === 'aderencia' && r.exped) return 'nenhuma saída com horário para medir';
    if (ind.id === 'aderlacre' && r.exped) return 'nenhuma saída com lacre para medir';
    if (['exped', 'aderencia', 'aderlacre', 'tcarga'].includes(ind.id)) return r.exped ? 'sem veículo com esse dado no turno' : 'viagens não lidas';
    if (ind.id === 'rejeito' && r.srv) { const x = resumo(dia).DIA.sorter; if (x && x.manual === null) return motivoManual(dia); }
    if (ind.id === 'sorter' && r.srv) { const x = resumo(dia).DIA.sorter; if (x && x.manual === null) return motivoManual(dia); if (x && x.batidos === null) return motivoBatidos(dia); if (x && !x.proc) return motivoUnicos(dia); }
    if (['sorter', 'rejeito'].includes(ind.id)) return r.srv ? 'sem volume no turno' : sorterVazio(dia) ? 'o servidor do sorter não tem produção neste dia' : 'leitura obrigatória do sorter pendente';
    if (ind.id === 'chip') return r.sacas ? 'nenhuma saca para base autorizada' : 'relatório de sacas não lido';
    if (!r.sacas) return 'relatório de sacas não lido';
    return r.esteira && !r.esteira.completa ? `cruzando com a esteira: ${r.esteira.feitas.length} de ${r.esteira.total} horas` : 'aguardando o cruzamento com a esteira';
  }

  /** o processamento só fecha com o manual: enquanto ele não é lido, não há número (nunca o automático sozinho como total) */
  function motivoManual(dia) {
    const m = S.motor || {};
    if (S.semMotor || S.motorAntigo) return 'recarregue a extensão para o motor ler o manual';
    if (m.estado === 'lendo' && m.etapa === 'bipagem' && m.dia === dia) return `lendo o manual: ${Math.min(m.feitas, 24)} de 24 horas`;
    if (m.estado === 'sem-sessao') return 'falta o manual: sem sessão do JMS';
    if (m.estado === 'erro') return `o manual parou numa falha do JMS: ${m.msg}`;
    if (m.estado === 'desligado') return 'falta o manual: a coleta automática está desligada';
    if (m.estado === 'lendo') return `o manual está na fila: antes o motor lê ${m.etapa === 'rapida' ? 'as viagens e os relatórios' : NOME_ETAPA[m.etapa] || m.etapa} de ${br(m.dia)}`;
    return 'falta ler o manual no JMS';
  }
  const NOME_ETAPA = { bipagem: 'as bipagens', batidos: 'os batidos', esteira: 'a esteira', consolidar: 'a conferência de repetidos', extras: 'as viagens das bipagens' };

  function motivoBatidos(dia) {
    const m = S.motor || {}, r = registro(dia);
    if (m.estado === 'lendo' && m.etapa === 'batidos' && m.dia === dia) return m.fase === 'batidosSorter' ? `cruzando os batidos com o sorter: ${m.feitas} de ${m.total}` : `lendo os batidos: ${m.feitas} de ${m.total} viagens`;
    if (m.estado === 'sem-sessao') return 'faltam os batidos: sem sessão do JMS';
    if (r && r.bat && r.bat.falhas) return `faltam os batidos de ${r.bat.falhas} viagem(ns)`;
    return 'falta ler os batidos no JMS';
  }

  /** sem a conferência pacote a pacote não há processado real: nunca sai número com repetição */
  function motivoUnicos(dia) {
    const m = S.motor || {};
    if (m.estado === 'lendo' && m.etapa === 'esteira' && m.dia === dia) return `conferindo repetidos: ${m.feitas} de ${m.total} horas`;
    if (m.estado === 'sem-sessao') return 'falta conferir repetidos: sem sessão do JMS';
    return 'falta conferir os repetidos pacote a pacote';
  }

  /** o servidor respondeu e não tem nada guardado do dia: a leitura foi feita, só não há produção */
  const sorterVazio = (dia) => !!(S.srvEstado && S.srvEstado.vazio && S.srvEstado.vazio.includes(dia));
  const sorterPendente = (dia) => { const r = registro(dia); return !(r && r.srv) && !sorterVazio(dia); };
  const podeExportar = () => !!resumo(S.dia) && !sorterPendente(S.dia);

  const milhar = (n) => (n > 0 ? '+' : '−') + nf(Math.abs(n));
  /** o sorter contra o relatório do JMS no mesmo período */
  const contraJms = (s) => (!s.jms ? 'sem leitura do JMS para conferir' : s.passagens === s.jms.passagens && s.rejeitos === s.jms.rejeitos ? 'JMS confere: igual' : `JMS: ${nf(s.jms.passagens)} (${s.passagens === s.jms.passagens ? 'igual' : milhar(s.passagens - s.jms.passagens) + ' no sorter'})${s.rejeitos === s.jms.rejeitos ? '' : ' · rejeito ' + nf(s.jms.rejeitos)}`);

  const SIT = Object.fromEntries(W.SITUACOES);
  const emAcao = (f) => ['ficou', 'segue', 'veio', 'atravessa'].reduce((n, k) => n + f.grupos[k].n, 0);
  const ate = (v) => (v.fimOnde === 'dia seguinte' ? 'não terminou até 23:59' : v.fimOnde);
  /** veículos do turno por situação, com o ID de cada um: é a mesma contagem em todos os cartões */
  function movimentos(f, verbo) {
    if (!f) return [];
    const G = f.grupos, l = [];
    if (G.ficou.n) l.push({ t: `Começaram e terminaram aqui: ${G.ficou.n}`, ids: G.ficou.itens.map((v) => v.id) });
    if (G.segue.n) l.push({ t: `Começaram aqui e terminaram depois: ${G.segue.n}`, ids: G.segue.itens.map((v) => `${v.id} → ${ate(v)}`) });
    if (G.veio.n) l.push({ t: `Vieram de antes e terminaram aqui: ${G.veio.n}`, ids: G.veio.itens.map((v) => `${v.id} ← ${v.iniOnde === 'dia anterior' ? 'véspera' : v.iniOnde}`) });
    if (G.atravessa.n) l.push({ t: `Vieram de antes e seguem ${verbo}: ${G.atravessa.n}`, ids: G.atravessa.itens.map((v) => `${v.id} ← ${v.iniOnde === 'dia anterior' ? 'véspera' : v.iniOnde} → ${ate(v)}`) });
    return l;
  }
  /** dos que chegaram no turno, quando cada um começou a descarregar */
  function destinoDasChegadas(R, turno) {
    const I = R.chegadas.itens, aqui = I.filter((v) => v.inicio && (turno === 'DIA' ? v.comecou === 'T1' || v.comecou === 'T2' || v.comecou === 'T3' : v.comecou === turno)), sem = I.filter((v) => !v.inicio), depois = I.filter((v) => v.inicio && !aqui.includes(v));
    const l = [];
    if (aqui.length) l.push({ t: `Começaram a descarregar ${turno === 'DIA' ? 'no dia' : 'neste turno'}: ${aqui.length}`, ids: [] });
    if (depois.length) l.push({ t: `Começaram em outro momento: ${depois.length}`, ids: depois.map((v) => `${v.id} → ${v.comecou === 'dia seguinte' ? 'não começou até 23:59' : v.comecou === 'dia anterior' ? 'véspera' : v.comecou}`) });
    if (sem.length) l.push({ t: `Ainda sem bipe de descarga: ${sem.length}`, ids: sem.map((v) => v.id) });
    return l;
  }
  // ---------- rastreamento: JMS x Techis ----------
  const tecDe = (id) => { const t = S.tec[S.dia]; return t && t.v ? t.v[id] : null; };
  const veiculosTec = (id, x) => (id === 'chegadas' && x.receb ? x.receb.chegadas.itens : id === 'aderencia' && x.exped ? x.exped.aderencia.itens : null);
  /** compara um veículo da chegada (hora da parada no CGE) ou da saída (hora em que saiu) */
  function rastreio(v, tipo) {
    const chegada = tipo === 'chegada';
    return window.WESLEYTEC.comparar({ jms: chegada ? v.chegada : v.saida, fonte: chegada ? (v.peloDeslacre ? 'deslacre' : 'check-in') : 'saída', placa: v.placa }, tecDe(v.id), tipo);
  }
  function resumoTec(id, x) {
    const l = window.WESLEYTEC && veiculosTec(id, x);
    if (!l || !l.length) return null;
    const r = { n: l.length, ok: [], diverge: [], sem: [], lidos: 0 };
    for (const v of l) { const c = rastreio(v, id === 'chegadas' ? 'chegada' : 'saida'); if (tecDe(v.id)) r.lidos++; r[c.sit].push({ v, c }); }
    return r;
  }
  const curtoTec = (q) => q.v.id + (q.c.min === null || q.c.min === undefined || /^placa/.test(q.c.texto) ? (/^placa/.test(q.c.texto) ? ' placa' : ' JMS sem hora') : ` JMS ${dur(Math.abs(q.c.min))} ${q.c.min < 0 ? 'antes' : 'depois'}`);
  const celulaTec = (v, tipo) => { const c = rastreio(v, tipo); return c.sit === 'ok' ? `<span class="ok">OK</span><small>${esc(c.texto.replace(/^OK: /, ''))}</small>` : c.sit === 'diverge' ? `<span class="ruim">Divergência</span><small>${esc(c.texto)}</small>` : `Sem rastreio<small>${esc(c.texto)}</small>`; };
  /** consulta na Techis (integração do Hub) os veículos do dia que ainda não têm rastreio; só horários, situação e placa ficam guardados */
  async function lerTechis() {
    if (DEMO || !window.TECHIS || !window.WESLEYTEC) return;
    if (S.lendoTec) return;
    const dia = S.dia, r = resumo(dia); if (!r) return;
    const lista = [].concat(veiculosTec('chegadas', r.DIA) || [], veiculosTec('aderencia', r.DIA) || []);
    if (!lista.length) return;
    const chave = 'awTec:' + dia, guard = (await chrome.storage.local.get(chave))[chave] || { v: {} };
    S.tec[dia] = guard;
    // sem horário na Techis: num dia recente pergunta de novo depois de 30 minutos (a viagem pode ainda não ter fechado lá)
    const recente = dia >= W.somaDia(hojeBR(), -3), velho = (t) => Date.now() - t.em > 30 * 60e3;
    const faltam = Array.from(new Set(lista.map((v) => v.id))).filter((id) => { const t = guard.v[id]; return !t || (t.erro && !/não encontrada/i.test(t.erro) && Date.now() - t.em > 60e3) || (recente && velho(t) && (t.erro || !(t.registros || []).some((q) => q.destino))); });
    if (!faltam.length) return;
    S.lendoTec = true;
    try {
      const padrao = window.TECHIS_DEFAULT || {}, lote = faltam.map((id) => ({ id }));
      await window.TECHIS.sync({ user: padrao.user, pass: padrao.pass }, lote, null, 4);
      for (const t of lote) { const g = t.gps || {}; guard.v[t.id] = g.registros ? { registros: g.registros, em: Date.now() } : { erro: String(g.erro || 'viagem não encontrada na Techis').slice(0, 120), em: Date.now() }; }
      S.tecErro = '';
      await chrome.storage.local.set({ [chave]: guard });
    } catch (e) { S.tecErro = String((e && e.message) || e).slice(0, 120); }
    S.lendoTec = false; S.resumos = {}; desenhar();
    if (S.dia !== dia) lerTechis();
  }

  function listaDoCartao(id, x) {
    const t = resumoTec(id, x);
    const difs = t && t.diverge.length ? [{ t: `Divergem da Techis: ${t.diverge.length}`, ids: t.diverge.map(curtoTec) }] : [];
    return listaBase(id, x).concat(difs);
  }
  function listaBase(id, x) {
    if (id === 'chegadas' && x.receb) return destinoDasChegadas(x.receb, x.turno);
    if (id === 'tdesc' && x.receb) {
      const f = x.receb.fluxo, l = movimentos(f, 'descarregando');
      if (f) {
        // liga com o cartão de chegadas: quantos dos que começaram aqui chegaram neste período e quais chegaram antes
        const comecaram = f.grupos.ficou.itens.concat(f.grupos.segue.itens), chegaramAqui = new Set(x.receb.chegadas.itens.map((v) => v.id)), antes = comecaram.filter((v) => !chegaramAqui.has(v.id));
        if (comecaram.length) l.unshift({ t: `Dos ${comecaram.length} que começaram aqui, ${comecaram.length - antes.length} estão em “chegaram”${antes.length ? ` e ${antes.length} ${antes.length === 1 ? 'chegou' : 'chegaram'} antes:` : ''}`, ids: antes.map((v) => v.id) });
      }
      return l;
    }
    if (id === 'tcarga' && x.exped) return movimentos(x.exped.fluxo, 'carregando');
    return [];
  }

  /** andamento da leitura das bipagens do dia (24 horas de descarga e 24 de carregamento) */
  function lidasBip(dia) {
    const r = registro(dia), b = r && r.bip;
    return b && !b.refazer ? b.feitas.length : 0;
  }

  /** as duas informações de apoio de cada indicador */
  function apoio(id, x) {
    const R = x.receb, E = x.exped;
    if (id === 'receb' && R) return ['', ''];
    if (id === 'chegadas' && R) return [`${nf(R.chegadas.volume)} pacotes nesses veículos`, R.chegadas.comPlano ? `${pc(R.chegadas.pct, 0)} no prazo (${R.chegadas.noPrazo} de ${R.chegadas.comPlano})` : 'sem horário planejado'];
    if (id === 'deslacre' && R) { const t = R.deslacre; return [`${t.n} de ${R.chegadas.veiculos} que chegaram · mediana ${dur(t.mediana)} · maior ${dur(t.maior)}`, [t.semCheckin ? t.semCheckin + ' sem check-in' : '', t.semDeslacre ? t.semDeslacre + ' sem deslacre' : '', t.invertidos ? t.invertidos + ' com horário invertido' : ''].filter(Boolean).join(' · ') || 'todos com os dois horários']; }
    if (id === 'tdesc' && R) { const t = R.descarga; return [`Média de ${t.n} veículos que começaram aqui · mediana ${dur(t.mediana)} · ${t.pph ? nf(t.pph) + ' pct/h' : '—'}`, [t.emAndamento ? t.emAndamento + ' em andamento (fora da média)' : '', t.viraram ? t.viraram + ' não terminaram até 23:59 (fora da média)' : '', t.semDuracao ? t.semDuracao + ' com bipe único (fora da média)' : ''].filter(Boolean).join(' · ') || 'do 1º bipe até 95% dos pacotes lidos']; }
    if (id === 'manual' && x.sacas) { const s = x.sacas; return s.manuais === null ? [`${nf(s.total)} sacas criadas no turno`, 'esteira + manuais'] : [`${pc(s.pctManual)} das ${nf(s.total)} sacas · ${nf(s.itensManuais)} pacotes`, `${nf(s.daEsteira)} sacas saíram da esteira`]; }
    if (id === 'chip' && x.sacas) { const c = x.sacas.chip; return [`${nf(c.comChip)} de ${nf(c.autorizadas)} com chip`, `${nf(c.rafia)} em ráfia · meta 95%`]; }
    if (id === 'exped' && E) return [`${E.fluxo ? nf(E.fluxo.sacas) + ' sacas · ' + nf(E.bipes) + ' bipagens · ' + nf(emAcao(E.fluxo)) + ' veículos carregando no turno' : nf(E.veiculosBipados) + ' viagens com bipe (parcial)'}`, `${E.saidas.veiculos === 1 ? '1 veículo saiu' : nf(E.saidas.veiculos) + ' veículos saíram'} no turno, com ${nf(E.saidas.volume)} pacotes`];
    if (id === 'aderencia' && E) { const a = E.aderencia; return [`${a.dentro} de ${a.medidas} saídas planejadas no turno (pela saída/checkout)${a.lacre ? ' · pelo lacre ' + a.lacre.dentro + ' de ' + a.lacre.medidas : ''}`, [a.atrasadas ? a.atrasadas + ' atrasadas' : '', a.naoSairam ? a.naoSairam + ' não saíram' : '', a.adiantadas ? a.adiantadas + ' adiantadas (contam na janela)' : '', a.semHora ? a.semHora + ' sem horário (fora da conta)' : ''].filter(Boolean).join(' · ') || 'todas na janela']; }
    if (id === 'aderlacre' && E && E.aderencia.lacre) { const a = E.aderencia.lacre; return [`${a.dentro} de ${a.medidas} saídas planejadas no turno (pelo lacre)`, [a.atrasadas ? a.atrasadas + ' atrasadas' : '', a.adiantadas ? a.adiantadas + ' adiantadas (contam na janela)' : '', a.semLacre ? a.semLacre + ' sem horário de lacre (fora da conta)' : ''].filter(Boolean).join(' · ') || 'todas na janela']; }
    if (id === 'tcarga' && E) { const t = E.carga; return [`Média de ${t.n} veículos que começaram aqui · mediana ${dur(t.mediana)} · ${t.pph ? nf(t.pph) + ' pct/h' : '—'}`, [t.emAndamento ? t.emAndamento + ' em andamento' : '', t.viraram ? t.viraram + ' não terminaram até 23:59 (fora da média)' : '', t.semDuracao ? t.semDuracao + ' com bipe único (fora da média)' : ''].filter(Boolean).join(' · ') || 'do 1º bipe até 95% dos pacotes lidos']; }
    return ['', ''];
  }

  /** os números de apoio como blocos coloridos: blocos = [valor, rótulo, cor]; barra = [quantidade, cor, nome] (composição do total).
      A mesma lista vai para a tela e para o PNG. O Recebimento mostra só o volume (pedido do usuário). */
  const COR_CAUSA = { manual: 'teal', 'voltas sem descer': 'vermelho', 'código não configurado': 'laranja', 'barrado': 'roxo' };   // a causa tem sempre a mesma cor
  const corDaCausa = (m) => COR_CAUSA[m.curto] || 'amarelo';
  const NOME_TIPO = { 'voltas sem descer': 'Chute block (voltas sem descer)', 'código não configurado': 'Sem plano (código não configurado)', 'barrado': 'Intercept (pedido barrado)', 'sem informação': 'Sem informação de triagem', 'não lido': 'Código não lido', 'leitura múltipla': 'Leitura de vários códigos', 'outros': 'Outros motivos' };
  /** linha da composição: n = null mostra "—" (parte ainda não lida); sub = tipo dentro do grupo */
  const linha = (rotulo, n, todo, cor, sub) => ({ r: rotulo, v: n === null || n === undefined ? '—' : nf(n), p: n === null || n === undefined || !todo ? '' : pc(n / todo), cor, sub: !!sub });
  function composicao(id, s) {
    if (id === 'sorter') {
      const p = s.proc, T = s.processados, v = (k) => (p ? p[k] : null);
      const l = [linha('No sorter', v('sorter'), T, 'azul'), linha('Batidos fora do sorter', v('batidos'), T, 'roxo'), linha('Rejeito manual fora do sorter', v('manual'), T, 'teal')];
      return { linhas: l, resumo: l, barra: p ? [[p.sorter, 'azul', 'no sorter'], [p.batidos, 'roxo', 'batidos fora do sorter'], [p.manual, 'teal', 'rejeito manual fora do sorter']] : [], nota: p ? `Cada pacote uma vez no dia · ${nf(s.pph)} por hora em ${s.horasComVolume} h` : '' };
    }
    const T = s.rejTotal, tipos = s.causasSorter.filter((m) => m.n).map((m) => linha(NOME_TIPO[m.curto] || m.motivo, m.n, T, corDaCausa(m), true));
    const doSorter = linha('Rejeitos do sorter', s.rejeitos, T, 'vermelho'), manual = linha('Rejeito manual', s.manual, T, 'teal');
    const balancas = s.balancas ? Object.entries(s.balancas).sort().map(([k, n]) => linha('Balança ' + k, n, T, 'teal', true)) : [];
    return { linhas: [doSorter].concat(tipos, [manual], balancas), resumo: [doSorter].concat(tipos.slice(0, 2), [manual]), barra: T === null ? [] : [[s.rejeitos, 'vermelho', 'sorter'], [s.manual, 'teal', 'manual']], nota: T === null ? '' : `${nf(T)} rejeitos no total` };
  }
  const temComposicao = (ind, x) => (ind.id === 'sorter' || ind.id === 'rejeito') && !!(x && x.sorter);
  function visual(id, x) {
    if ((id === 'sorter' || id === 'rejeito') && x.sorter) { const c = composicao(id, x.sorter); return { blocos: [], linhas: c.linhas, resumo: c.resumo, barra: c.barra.filter((q) => q[0] > 0), nota: c.nota }; }
    const R = x.receb, E = x.exped, b = [], nota = [];
    let barra = [];
    const um = (v, r, c) => b.push([String(v), r, c]);
    const se = (n, r, c) => { if (n) um(nf(n), r, c); };
    if (id === 'chegadas' && R) {
      const C = R.chegadas, fora = C.comPlano - C.noPrazo, sem = C.veiculos - C.comPlano;
      if (C.comPlano) { um(nf(C.noPrazo), `no prazo (${pc(C.pct, 0)})`, 'verde'); um(nf(fora), 'fora do prazo', fora ? 'vermelho' : 'cinza'); }
      se(sem, 'sem horário planejado', 'cinza');
      um(nf(C.volume), 'pacotes nesses veículos', 'azul');
      barra = [[C.noPrazo, 'verde', 'no prazo'], [fora, 'vermelho', 'fora do prazo'], [sem, 'cinza', 'sem horário']];
    } else if (id === 'deslacre' && R) {
      const T = R.deslacre;
      um(`${T.n} de ${R.chegadas.veiculos}`, 'veículos medidos', 'teal'); um(dur(T.mediana), 'mediana', 'azul'); um(dur(T.maior), 'maior tempo', 'laranja');
      se(T.semCheckin, 'sem check-in', 'amarelo'); se(T.semDeslacre, 'sem deslacre', 'amarelo'); se(T.invertidos, 'horário invertido', 'vermelho');
    } else if ((id === 'tdesc' && R) || (id === 'tcarga' && E)) {
      const T = id === 'tdesc' ? R.descarga : E.carga;
      um(nf(T.n), 'veículos na média', 'teal'); um(dur(T.mediana), 'mediana', 'azul'); um(dur(T.maior), 'maior tempo', 'laranja'); um(T.pph ? nf(T.pph) : '—', 'pacotes por hora', 'verde');
      se(T.emAndamento, 'em andamento (fora da média)', 'amarelo'); se(T.semDuracao, 'bipe único (fora da média)', 'cinza');
      nota.push('Do 1º bipe até 95% dos pacotes lidos.');
    } else if (id === 'manual' && x.sacas) {
      const s = x.sacas;
      if (s.manuais === null) { um(nf(s.total), 'sacas criadas no turno', 'azul'); nota.push('Esteira + manuais: o cruzamento ainda não terminou.'); }
      else {
        um(pc(s.pctManual), `manuais, de ${nf(s.total)} sacas`, 'laranja'); um(nf(s.daEsteira), 'sacas da esteira', 'verde'); um(nf(s.itensManuais), 'pacotes em sacas manuais', 'roxo');
        barra = [[s.daEsteira, 'verde', 'da esteira'], [s.manuais, 'laranja', 'manuais']];
      }
    } else if (id === 'chip' && x.sacas) {
      const c = x.sacas.chip;
      um(nf(c.comChip), 'com chip', 'verde'); um(nf(c.rafia), 'em ráfia', c.rafia ? 'vermelho' : 'cinza'); um(nf(c.autorizadas), 'sacas autorizadas', 'azul');
      barra = [[c.comChip, 'verde', 'com chip'], [c.rafia, 'vermelho', 'ráfia']];
      nota.push('Meta: 95% com chip.');
    } else if (id === 'exped' && E) {
      if (E.fluxo) { um(nf(E.fluxo.sacas), 'sacas', 'roxo'); um(nf(E.bipes), 'bipagens', 'azul'); um(nf(emAcao(E.fluxo)), 'veículos carregando no turno', 'teal'); }
      else { um(nf(E.veiculosBipados), 'viagens com bipe (parcial)', 'amarelo'); }
      um(nf(E.saidas.veiculos), E.saidas.veiculos === 1 ? 'veículo saiu no turno' : 'veículos saíram no turno', 'verde'); um(nf(E.saidas.volume), 'pacotes nos que saíram', 'laranja');
    } else if (id === 'aderencia' && E) {
      const a = E.aderencia;
      um(`${a.dentro} de ${a.medidas}`, 'saíram na janela', 'cinza');
      um(nf(a.noHorario), 'no horário', 'verde'); um(nf(a.adiantadas), 'adiantadas (contam na janela)', 'azul');
      um(nf(a.atrasadas), 'atrasadas', a.atrasadas ? 'laranja' : 'cinza'); um(nf(a.naoSairam), 'não saíram', a.naoSairam ? 'vermelho' : 'cinza');
      se(a.semHora, 'saíram sem horário (fora da conta)', 'amarelo');
      if (a.lacre) { um(`${a.lacre.dentro} de ${a.lacre.medidas}`, `pelo lacre: ${a.lacre.pct == null ? '—' : pc(a.lacre.pct)} na janela`, 'azul'); se(a.lacre.semLacre, 'sem horário de lacre (fora da conta pelo lacre)', 'amarelo'); }
      barra = [[a.noHorario, 'verde', 'no horário'], [a.adiantadas, 'azul', 'adiantadas'], [a.atrasadas, 'laranja', 'atrasadas'], [a.naoSairam, 'vermelho', 'não saíram']];
    } else if (id === 'aderlacre' && E && E.aderencia.lacre) {
      const a = E.aderencia.lacre;
      um(`${a.dentro} de ${a.medidas}`, 'lacradas na janela', 'cinza');
      um(nf(a.noHorario), 'no horário', 'verde'); um(nf(a.adiantadas), 'adiantadas (contam na janela)', 'azul'); um(nf(a.atrasadas), 'atrasadas', a.atrasadas ? 'laranja' : 'cinza');
      se(a.semLacre, 'sem horário de lacre (fora da conta)', 'amarelo');
      barra = [[a.noHorario, 'verde', 'no horário'], [a.adiantadas, 'azul', 'adiantadas'], [a.atrasadas, 'laranja', 'atrasadas']];
    } else { const ap = apoio(id, x).filter(Boolean); if (ap.length) nota.push(ap.join(' · ')); }
    return { blocos: b, barra: barra.filter((q) => q[0] > 0), nota: nota.join(' ') };
  }
  const temJanela = (ind, x) => (ind.id === 'aderencia' || ind.id === 'aderlacre') && !!(x && x.exped && x.exped.aderencia.previstas);
  function visualHtml(v) {
    const tot = v.barra.reduce((n, q) => n + q[0], 0);
    return `${tot ? `<span class="aw-comp-barra" role="img" aria-label="${esc(v.barra.map((q) => q[2] + ' ' + nf(q[0])).join(', '))}">${v.barra.map((q) => `<i class="c-${q[1]}" style="flex:${q[0]} 1 0" title="${esc(q[2])}: ${nf(q[0])} (${pc(q[0] / tot)})"></i>`).join('')}</span>` : ''}${v.linhas ? `<span class="aw-comps">${v.linhas.map((l) => `<span class="aw-lin c-${l.cor}${l.sub ? ' sub' : ''}"><small>${esc(l.r)}</small><b>${l.v}</b><em>${l.p}</em></span>`).join('')}</span>` : ''}<span class="aw-blocos">${v.blocos.map((q) => `<span class="c-${q[2]}"><b>${esc(q[0])}</b><small>${esc(q[1])}</small></span>`).join('')}</span>${v.nota ? `<span class="aw-nota">${esc(v.nota)}</span>` : ''}`;
  }

  function bloco(ind, x, turno) {
    const v = x ? ind.ler(x) : null, ha = v !== null && v !== undefined, ap = x ? apoio(ind.id, x) : ['', ''];
    let cls = '';
    if (ha && ind.meta) cls = v >= ind.meta ? 'ok' : 'ruim';
    const aberto = S.aberto && S.aberto.id === ind.id && S.aberto.turno === turno;
    return `<button type="button" class="aw-ind ${turno.toLowerCase()} ${aberto ? 'aberto' : ''}" data-id="${ind.id}" data-turno="${turno}" aria-expanded="${aberto}" aria-label="${esc(ind.nome)}, ${turno === 'DIA' ? 'total do dia' : turno}">
      <span class="aw-turnocab"><b>${W.NOME[turno]}</b><small>${W.JANELA[turno]}</small></span>
      <span class="aw-val"><strong class="${cls}">${valor(ind, v)}</strong><small>${ha ? esc(ind.unid) : esc(motivo(ind, S.dia))}</small></span>
      <span class="aw-vis">${x && (ha || temJanela(ind, x) || temComposicao(ind, x)) ? visualHtml(visual(ind.id, x)) : ap[0] ? `<span class="aw-nota">${esc(ap[0])}</span>` : ''}</span>
      <span class="aw-mov">${x ? listaDoCartao(ind.id, x).map((m) => `<span><b>${esc(m.t)}</b>${m.ids.slice(0, 6).map((i) => `<code>${esc(i)}</code>`).join('')}${m.ids.length > 6 ? `<code>+${m.ids.length - 6} no detalhe</code>` : ''}</span>`).join('') : ''}</span></button>`;
  }

  // ---------- detalhe ----------
  const veic = (v) => `<b>${esc(v.nome || v.id)}</b><small>${esc(v.id)}${v.placa ? ' · ' + esc(v.placa) : ''}${v.sec ? ' · secundária' : ''}</small>`;
  function tabelas(id, x) {
    const d = S.dia, R = x.receb, E = x.exped, T = [];
    const t = (titulo, cab, linhas) => T.push({ titulo, cab, linhas });
    const fluxoTabela = (f, titulo, carga) => {
      if (!f) return;
      const resto = (v) => v.cat === 'sobra' || v.cat === 'avulso', fora = f.lista.filter(resto), reais = W.SITUACOES.filter(([k]) => k !== 'sobra' && k !== 'avulso');
      const linhas = f.lista.filter((v) => !resto(v)).map((v) => [`<b>${esc(v.id)}</b><small>${esc([v.nome, v.rota].filter(Boolean).join(' · '))}${!carga && v.antecipados >= 100 ? ' · ' + nf(v.antecipados) + ' bipes antes do check-in/deslacre registrado (não valem para o início)' : ''}</small>`, esc(SIT[v.cat]), carga ? dh(v.saida, d) : dh(v.chegada, d), dh(v.ini, d), v.aberto ? 'em andamento' : dh(v.fim, d), `${nf(v.pacotes)}<small>${nf(v.sacas)} sacas · ${nf(v.bipes)} bipagens</small>`]);
      if (f.semViagem.bipes) linhas.push(['<b>Sem viagem</b><small>bipe sem número da tarefa</small>', 'Não dá para ligar a um veículo', '—', '—', '—', `${nf(f.semViagem.pacotes)}<small>${nf(f.semViagem.sacas)} sacas · ${nf(f.semViagem.bipes)} bipagens</small>`]);
      t(titulo, ['Viagem e rota', 'Situação no turno', carga ? 'Saída' : 'Chegada ao CGE', '1º bipe', '95% lido', 'Pacotes no turno'], linhas);
      t('Resumo por situação (a soma fecha com o cartão)', ['Situação', 'Veículos', 'Pacotes', 'Sacas'], reais.map(([k, n]) => [esc(n), nf(f.grupos[k].n), nf(f.grupos[k].pacotes), nf(f.grupos[k].sacas)]).concat([['Sobras e bipes avulsos (não contam como veículo do turno)', '—', nf(fora.reduce((n, v) => n + v.pacotes, 0)), nf(fora.reduce((n, v) => n + v.sacas, 0))], ['Sem viagem (bipe sem número da tarefa)', '—', nf(f.semViagem.pacotes), nf(f.semViagem.sacas)], ['<b>Total do cartão</b>', '<b>' + nf(f.lista.length - fora.length) + '</b>', '<b>' + nf(f.pacotes) + '</b>', '<b>' + nf(f.sacas) + '</b>']]));
      if (f.difer.length) t('Viagens com diferença entre a tela de bipagens e a lista da própria viagem', ['Viagem', 'Pacotes na tela', 'Pacotes na lista da viagem'], f.difer.map((q) => ['<b>' + esc(q.id) + '</b>', nf(q.tela), nf(q.lista)]));
      t('De onde saíram as bipagens', ['Equipamento', 'Bipagens'], Object.entries(f.fontes).sort((a, b) => b[1] - a[1]).map(([k, n]) => [esc(k), nf(n)]));
    };
    if (id === 'receb' && R && R.veiculos) {
      const f = R.veiculos, dia = x.turno === 'DIA', hora = (q) => (q ? dh(q, d) : '—');
      const usados = f.grupos.filter((g) => g.veiculos);
      t('De quais veículos veio o volume', ['Veículos', 'Quantidade', 'Pacotes bipados'], usados.map((g) => [esc(g.nome), nf(g.veiculos), nf(g.pacotes)]).concat([['<b>Total do cartão</b>', '<b>' + nf(f.comBipe) + '</b>', '<b>' + nf(f.pacotes) + '</b>']]));
      if (dia) t('Pacotes por turno', ['Turno', 'Pacotes', 'Veículos descarregando'], W.TURNOS.map((q) => ['<b>' + q + '</b>', nf(f.itens.reduce((n, v) => n + v.porTurno[q], 0)), nf(f.itens.filter((v) => v.porTurno[q]).length)]).concat([['<b>Total</b>', '<b>' + nf(f.pacotes) + '</b>', '<b>' + nf(f.comBipe) + '</b>']]));
      const chegou = (v) => (v.chegada ? dh(v.chegada, d) + (v.peloDeslacre ? ' <small>(deslacre)</small>' : '') : 'sem registro');
      const fora = (v) => [v.antes ? nf(v.antes) + ' antes do dia' : '', v.depois ? nf(v.depois) + ' depois das 23:59' : '', v.rep ? nf(v.rep) + ' já contados em outro veículo' : ''].filter(Boolean).join(' · ');
      t(`Descarga veículo a veículo ${dia ? 'no dia' : 'no turno'}`, ['Veículo', 'Chegada ao CGE', dia ? 'Bipados no dia' : 'Bipados no turno', '1º e último bipe no dia', 'Descarregados no veículo', 'Carga que vinha'],
        f.itens.map((v) => [veic(v), chegou(v), '<b>' + nf(v.q) + '</b>' + (dia && v.q ? `<small>T1 ${nf(v.porTurno.T1)} · T2 ${nf(v.porTurno.T2)} · T3 ${nf(v.porTurno.T3)}</small>` : ''), v.de ? `${hora(v.de)} → ${hora(v.ate)}` : 'sem bipe no dia', nf(v.total) + (fora(v) ? `<small>${fora(v)}</small>` : ''), v.carga ? nf(v.carga) : '—']));
      t('Pacotes hora a hora (pela hora do bipe de cada pacote)', ['Hora', 'Pacotes', 'Veículos descarregando'], f.horas.map((h) => [String(h.h).padStart(2, '0') + ':00', nf(h.pacotes), nf(h.veiculos)]).concat([['<b>Total</b>', '<b>' + nf(f.pacotes) + '</b>', '<b>' + nf(f.comBipe) + '</b>']]));
    }
    if (id === 'exped' && E && E.fluxo) fluxoTabela(E.fluxo, 'Carregamento: cada viagem bipada no turno', true);
    if (id === 'chegadas' && R) t('Veículos que chegaram no turno', ['Veículo', 'Planejado', 'Chegada', 'Diferença', 'Pacotes', 'Rastreamento JMS x Techis'], R.chegadas.itens.map((v) => [veic(v), dh(v.plano, d), dh(v.chegada, d) + (v.peloDeslacre ? ' <small>(deslacre)</small>' : ''), v.atraso === null ? '—' : `<span class="${v.atraso > W.TOL ? 'ruim' : 'ok'}">${v.atraso > 0 ? '+' : ''}${dur(v.atraso)}</span>`, v.carga ? nf(v.carga) : '—', celulaTec(v, 'chegada')]));
    if (id === 'deslacre' && R) t('Do check-in até o deslacre, por veículo (maior primeiro)', ['Veículo', 'Check-in', 'Deslacre', 'Tempo', 'Pacotes'], R.deslacre.itens.map((v) => [veic(v), dh(v.de, d), dh(v.ate, d), '<b>' + dur(v.min) + '</b>', v.carga ? nf(v.carga) : '—']));
    if (id === 'tdesc' && R) t('Tempo de descarregamento por veículo (maior primeiro)', ['Veículo', '1º bipe', '95% lido', 'Tempo', 'Pacotes bipados', 'Última sobra bipada'], R.descarga.itens.map((v) => [veic(v), dh(v.de, d), dh(v.ate, d), '<b>' + dur(v.min) + '</b>', nf(v.bipes) + (v.carga ? `<small>de ${nf(v.carga)} da carga (${pc(Math.min(1, v.bipes / v.carga), 0)})</small>` : ''), dh(v.ultimo, d)]));
    const s = x.sorter, qt = (n) => (n === null || n === undefined ? '—' : nf(n)), H2 = (h) => String(h).padStart(2, '0') + ':00';
    const porTurno = s && s.turnos ? W.TURNOS.map((q, i) => [q, s.turnos[i]]).concat([['Total', s]]).filter((p) => p[1]) : null;
    const contra = (v, k) => (!v.jms ? 'sem as duas leituras' : v[k] === v.jms[k] ? '<span class="ok">igual</span>' : `<span class="ruim">${milhar(v[k] - v.jms[k])}</span>`);
    const NOTA_HORAS = ' (o sorter fecha cada período em separado: a soma das horas pode passar um pouco do total)';
    const causasPorTurno = (titulo, campo) => {
      if (!porTurno || !s.turnos.every((v) => v)) return;
      const de = (v) => (campo === 'causasSorter' ? v.causasSorter : v.causas.lista);
      t(titulo, ['Motivo', 'T1', 'T2', 'T3', 'Total', '% do rejeito'], de(s).map((m) => [esc(m.motivo), ...s.turnos.map((v) => { const q = de(v).find((z) => z.motivo === m.motivo); return nf(q ? q.n : 0); }), '<b>' + nf(m.n) + '</b>', pc(m.pct)]));
    };
    const p = x.prod;
    const balancas = () => { if (p && p.rej) t('Rejeito manual por balança', ['Balança', 'Pacotes'], Object.entries(p.rej.balancas).sort().map(([k, n]) => ['<b>Balança ' + esc(k) + '</b>', nf(n)]).concat([['<b>Total</b>', '<b>' + nf(p.rej.n) + '</b>']])); };
    if (id === 'sorter' && s) {
      const pr = (v, k) => (v.proc ? nf(v.proc[k]) : '—');
      if (porTurno) t('Turno a turno: cada pacote uma vez no dia', ['Turno', 'No sorter', 'Batidos fora do sorter', 'Rejeito manual fora do sorter', 'Processado real'], porTurno.map(([q, v]) => ['<b>' + q + '</b>', pr(v, 'sorter'), pr(v, 'batidos'), pr(v, 'manual'), '<b>' + qt(v.processados) + '</b>']));
      if (s.proc && x.turno === 'DIA') {
        const R = s.proc.repetidos, lidas = s.proc.passagensLidas;
        t('Sem repetição: o que foi lido e o que saiu por já estar contado (dia inteiro)', ['Parte', 'Lido', 'Já contado (sai)', 'Entra no processado real'], [
          ['No sorter (passagens)', nf(lidas), nf(R.sorter) + (s.proc.semCodigo ? `<small>e ${nf(s.proc.semCodigo)} sem código</small>` : ''), '<b>' + nf(s.proc.sorter) + '</b>'],
          ['Rejeito manual (balanças 23, 24 e 25)', nf(s.proc.manual + R.manual), nf(R.manual), '<b>' + nf(s.proc.manual) + '</b>'],
          ['Batidos fora do sorter', nf(s.proc.batidos + R.batidos), nf(R.batidos), '<b>' + nf(s.proc.batidos) + '</b>'],
          ['<b>Total</b>', nf(lidas + s.proc.manual + R.manual + s.proc.batidos + R.batidos), nf(R.sorter + R.manual + R.batidos), '<b>' + nf(s.proc.total) + '</b>']]);
      }
      t('Hora a hora: cada pacote na hora em que foi contado', ['Hora', 'No sorter', 'Batidos fora do sorter', 'Rejeito manual fora do sorter', 'Total'], s.horas.map((h) => [H2(h.h), h.proc ? nf(h.proc.sorter) : '—', h.proc ? nf(h.proc.batidos) : '—', h.proc ? nf(h.proc.manual) : '—', h.proc ? '<b>' + nf(h.proc.sorter + h.proc.batidos + h.proc.manual) + '</b>' : '—']));
      if (porTurno) t('Passagens no sorter: sorter e JMS lado a lado', ['Turno', 'Passagens no sorter', 'JMS: passagens', 'Diferença'], porTurno.map(([q, v]) => ['<b>' + q + '</b>', nf(v.passagens), v.jms ? nf(v.jms.passagens) : '—', contra(v, 'passagens')]));
      if (p && p.bat && p.dia) {
        t('Batidos fora do sorter: como se chega ao número (dia inteiro)', ['Etapa', 'Pacotes'], [['Carregados no dia (cada um uma vez)', nf(p.dia.carregados)], ['Carregados soltos, sem saca', nf(p.dia.soltos)], ['− passaram no sorter nos 3 dias até o dia', nf(p.dia.noSorter)], ['− estão no rejeito manual (balanças 23, 24 e 25)', nf(p.dia.noManual)], ['<b>Batidos processados fora do sorter</b>', '<b>' + nf(p.bat.n) + '</b>']]);
        t('Batidos fora do sorter por destino (dia inteiro)', ['Destino', 'Batidos', '% dos batidos'], p.bat.destinos.map(([k, n]) => [esc(k), nf(n), pc(n / p.bat.n)]));
      }
      balancas();
      if (s.inducoes) t('Alimentação por indução (cruzamento no JMS)', ['Indução', 'Passagens'], Object.entries(s.inducoes).sort((p, q) => q[1] - p[1]).map(([k, n]) => [esc(k), nf(n)]));
    }
    if (id === 'rejeito' && s) {
      if (porTurno) t('Turno a turno: sorter + manual', ['Turno', 'Rejeitos do sorter', 'Rejeito manual', 'Total de rejeitos', '% rejeito total'], porTurno.map(([q, v]) => ['<b>' + q + '</b>', nf(v.rejeitos), qt(v.manual), '<b>' + qt(v.rejTotal) + '</b>', v.pctTotal === null ? '—' : pc(v.pctTotal, 2)]));
      causasPorTurno('Rejeito total por tipo, turno a turno', 'causas');
      if (!porTurno || !s.turnos.every((v) => v)) t('Rejeito total por tipo', ['Motivo', 'Rejeitos', '% do rejeito'], s.causas.lista.map((m) => [esc(m.motivo), nf(m.n), pc(m.pct)]));
      t('Rejeito total hora a hora: sorter + manual' + NOTA_HORAS, ['Hora', 'Peças no sorter', 'Rejeitos do sorter', 'Rejeito manual', 'Total de rejeitos', '% rejeito total'], s.horas.map((h) => [H2(h.h), nf(h.total), nf(h.anormal), qt(h.manual), h.manual === null ? '—' : '<b>' + nf(h.anormal + h.manual) + '</b>', h.manual === null || !(h.total + h.manual) ? '—' : pc((h.anormal + h.manual) / (h.total + h.manual))]));
      balancas();
      const c = s.causas;
      if (c.saidas.length) t('Deu voltas e não desceu: em qual saída deveria cair (cruzamento no JMS)', ['Saída pretendida', 'Rota', 'Rejeitos', 'Desceram depois', 'Pior hora'], c.saidas.map((q) => [q[0] ? `<b>Saída ${esc(q[0])}</b><small>${esc(q[2] || 'base não identificada')}</small>` : '<b>Não identificada</b>', esc(q[1]), nf(q[3]), nf(q[4]), q[5] ? `${q[5]}h <small>${nf(q[6])} rejeitos</small>` : '—']));
      if (c.codigos.length) t('Código de três segmentos não configurado: quais códigos (JMS)', ['Código', 'Rejeitos', 'No mesmo dia'], c.codigos.map((k) => [`<b>${esc(k[0] || '(vazio)')}</b>`, nf(k[2]), k[3] ? `o mesmo código desceu na saída ${esc(k[3])}` : k[4] ? `outro código de ${esc(k[1])} desceu na saída ${esc(k[4])}` : 'nenhuma saída entre os pedidos rejeitados']));
      if (porTurno) t('Rejeitos do sorter: sorter e JMS lado a lado', ['Turno', 'Processados', 'Rejeitos', '% rejeito', 'JMS: rejeitos', 'Diferença'], porTurno.map(([q, v]) => ['<b>' + q + '</b>', nf(v.passagens), nf(v.rejeitos), pc(v.pctRejeito, 2), v.jms ? nf(v.jms.rejeitos) : '—', contra(v, 'rejeitos')]));
    }
    if (id === 'manual' && x.sacas && x.sacas.manuais !== null) {
      t('Sacas manuais por destino', ['Destino', 'Sacas manuais', 'Pacotes', 'Em ráfia'], x.sacas.porDestino.map((g) => [esc(g.destino || '(sem destino)'), nf(g.sacas), nf(g.itens), nf(g.rafia)]));
      t('Cada saca manual', ['Hora', 'Saca', 'Destino', 'Pacotes', 'Tipo'], x.sacas.listaManual.map((s) => [s.hm, esc(s.saca), esc(s.destino || '(sem destino)'), nf(s.itens), s.chip ? 'com chip' : 'ráfia']));
    }
    if (id === 'chip' && x.sacas) t('Sacas em ráfia para base autorizada', ['Hora', 'Saca', 'Destino', 'Pacotes'], x.sacas.chip.listaRafia.map((s) => [s.hm, esc(s.saca), esc(s.destino), nf(s.itens)]));
    if (id === 'exped' && E && !E.fluxo) t('Pacotes carregados no turno, por veículo', ['Veículo', 'Destino', 'Carregados no turno', 'Total do veículo'], E.porVeiculo.map((v) => [veic(v), esc(v.destino), nf(v.pacotes), nf(v.total)]));
    if (id === 'aderencia' && E) t(`Janelas de expedição do turno (no horário = até ${W.TOL} min depois do planejado)`, ['Veículo', 'Destino', 'Saída planejada', 'Saída real (checkout)', 'Diferença', 'Situação', 'Lacre', 'Diferença pelo lacre', 'Situação pelo lacre', 'Rastreamento JMS x Techis'], E.aderencia.itens.map((v) => [veic(v), esc(v.destino), dh(v.plano, d), dh(v.saida, d), v.atraso === null ? '—' : (v.atraso > 0 ? '+' : '') + dur(v.atraso), `<span class="${v.sit === 'no horário' || v.sit === 'adiantada' ? 'ok' : v.sit === 'saiu sem horário no JMS' ? '' : 'ruim'}">${v.sit}</span>`, dh(v.lacre, d), v.atrasoLacre === null ? '—' : (v.atrasoLacre > 0 ? '+' : '') + dur(v.atrasoLacre), `<span class="${v.sitLacre === 'no horário' || v.sitLacre === 'adiantada' ? 'ok' : v.sitLacre === 'sem lacre' ? '' : 'ruim'}">${v.sitLacre}</span>`, celulaTec(v, 'saida')]));
    if (id === 'aderlacre' && E) t(`Janelas de expedição do turno pelo lacre (no horário = até ${W.TOL} min depois do planejado)`, ['Veículo', 'Destino', 'Saída planejada', 'Lacre', 'Diferença', 'Situação', 'Saída real (checkout)'], E.aderencia.itens.map((v) => [veic(v), esc(v.destino), dh(v.plano, d), dh(v.lacre, d), v.atrasoLacre === null ? '—' : (v.atrasoLacre > 0 ? '+' : '') + dur(v.atrasoLacre), `<span class="${v.sitLacre === 'no horário' || v.sitLacre === 'adiantada' ? 'ok' : v.sitLacre === 'sem lacre' ? '' : 'ruim'}">${v.sitLacre}</span>`, dh(v.saida, d)]));
    if (id === 'tcarga' && E) t('Tempo de carregamento por veículo (maior primeiro)', ['Veículo', 'Destino', '1º bipe', '95% lido', 'Tempo', 'Pacotes', 'Último bipe'], E.carga.itens.map((v) => [veic(v), esc(v.destino), dh(v.de, d), dh(v.ate, d), '<b>' + dur(v.min) + '</b>', nf(v.bipes), dh(v.ultimo, d)]));
    if (id === 'tdesc' && R && R.fluxo) fluxoTabela(R.fluxo, 'Situação de cada veículo no turno (a média acima usa só os que começaram aqui)', false);
    if (id === 'tcarga' && E && E.fluxo) fluxoTabela(E.fluxo, 'Situação de cada veículo no turno (a média acima usa só os que começaram aqui)', true);
    return T;
  }
  // ---------- exportar PNG ----------
  const REGRAS = {
    receb: 'bipes de descarga na base MG CGE lidos na lista de cada veículo. O pacote conta no dia e no turno do bipe de recebimento dele, uma vez no dia (em dois veículos, fica no do 1º bipe). Veículo que chegou antes e ainda descarregou no dia entra; bipe depois das 23:59 conta no dia seguinte. Bipe sem viagem não entra.',
    chegadas: `veículos pela hora do check-in; sem check-in, pela do deslacre. No prazo = até ${W.TOL} min depois do planejado. Rastreamento: a mesma hora contra a chegada ao CGE marcada pela Techis; OK com até ${W.TOL} min de diferença.`,
    deslacre: 'por veículo que chegou no turno. Quem não tem um dos dois horários fica fora da média e é contado à parte.',
    tdesc: 'do 1º bipe até o bipe que completa 95% dos pacotes bipados no veículo; pausas no meio contam. Entra no turno em que começou. Descarga em andamento ou terminada depois das 23:59 fica fora.',
    sorter: 'processado real = pacotes DIFERENTES processados no dia: cada um conta uma única vez, por mais etapas que tenha passado. Ordem: no sorter (na hora da 1ª passagem; JMS, pacote a pacote), depois rejeito manual das balanças 23, 24 e 25 que não passou no sorter no dia, depois batidos (carregados soltos, sem saca, que não passaram no sorter nos 3 dias até o dia nem no rejeito manual). Quem já foi contado não entra de novo; sem essa conferência o número não aparece.',
    rejeito: 'rejeito total = rejeitos do sorter + rejeito manual (pacotes pesados nas balanças 23, 24 e 25). A taxa é sobre as peças do sorter + o rejeito manual. Tipos do sorter: resumo do próprio sorter. Saída pretendida de quem deu voltas: onde desceu depois; se não voltou, onde o mesmo código desceu (JMS).',
    manual: 'sacas do relatório de ensacamento cujo número não aparece em nenhum resultado da esteira. Saca mista (a esteira começou e o resto entrou fora dela) conta como da esteira.',
    chip: 'mesma regra e lista do módulo Utilização de Sacas: com chip sobre o total das bases autorizadas, meta 95%. Aqui o turno segue os horários acima.',
    exped: 'tela Consulta das bipagens do JMS (digitalização de carregamento, base MG CGE), hora a hora; cada pacote conta uma vez no dia. Veículos que saíram: pela hora de saída.',
    aderencia: `Medida em DOIS momentos contra a mesma saída planejada: (1) a saída registrada do veículo (checkout, é o número principal) e (2) o lacre da carga, mostrado ao lado. Viagens com saída planejada no turno que saíram até ${W.TOL} min depois do planejado (adiantada conta na janela). Não saiu conta contra. Saiu sem horário (o JMS mostra chegada ou deslacre numa parada seguinte, mas não a hora da saída) fica fora da conta.`,
    aderlacre: `a mesma saída planejada da aderência, medida pelo horário do LACRE da carga (fechamento) em vez da saída registrada do veículo. No horário = lacrada até ${W.TOL} min depois do planejado (adiantada conta na janela). Sem horário de lacre fica fora da conta.`,
    tcarga: 'do 1º bipe até o bipe que completa 95% dos pacotes carregados no veículo; pausas no meio contam. Entra no turno em que começou. Carga em andamento fica fora.'
  };
  REGRAS.aderencia += ` Rastreamento: a saída do JMS contra a saída do CGE marcada pela Techis; OK com até ${W.TOL} min de diferença.`;
  const solto = (h) => String(h).replace(/<[^>]*>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&').trim();
  /** a célula da tela (HTML) vira texto principal + texto miúdo + cor */
  function celula(h) {
    const miudos = [], resto = String(h).replace(/<small>([\s\S]*?)<\/small>/g, (_, s) => { miudos.push(solto(s)); return ''; });
    const c = /class="(ok|ruim)"/.exec(h);
    return { a: solto(resto), b: miudos.join(' '), cls: c ? c[1] : '', forte: resto.includes('<b>') };
  }
  /** as listas que vão no PNG. As de saca a saca (centenas de linhas) saem agrupadas por destino; o saca a saca fica na tela. */
  function listasPng(id, x) {
    let T = tabelas(id, x);
    // no papel os horários vão numa coluna só, para não quebrar no meio
    T = T.map((q) => (/cada viagem bipada|cada veículo no turno/.test(q.titulo) ? { titulo: q.titulo + ' · sobras e avulsos só somados no resumo abaixo', cab: ['Viagem e rota', 'Situação', '1º bipe → 95%', 'Pacotes'], linhas: q.linhas.filter((l) => l[1] !== SIT.sobra && l[1] !== SIT.avulso).map((l) => [l[0], l[1], l[3] === '—' ? '—' : `${l[3]} → ${l[4]}<small>${q.cab[2] === 'Saída' ? 'saída' : 'chegada'} ${l[2]}</small>`, l[5]]) } : q));
    if (id === 'manual') T = T.slice(0, 1);
    // rejeito: no papel vão os 15 maiores de cada quadro e o restante somado numa linha (a lista inteira fica na tela)
    if (id === 'rejeito' || id === 'sorter') T = T.map((q) => {
      const col = /em qual saída/.test(q.titulo) ? [2, 3] : /quais códigos|por destino/.test(q.titulo) ? [1] : null;
      if (!col || q.linhas.length <= 16) return q;
      const resto = q.linhas.slice(15), soma = (i) => nf(resto.reduce((n, l) => n + (Number(solto(l[i]).replace(/\./g, '')) || 0), 0));
      const ultima = q.cab.map((_, i) => (i === 0 ? `<b>Outros ${nf(resto.length)}, somados</b><small>lista inteira na tela do módulo</small>` : col.includes(i) ? soma(i) : '—'));
      return { titulo: q.titulo + ' · 15 maiores', cab: q.cab, linhas: q.linhas.slice(0, 15).concat([ultima]) };
    });
    if (id === 'chip' && x.sacas) {
      const m = new Map(); for (const s of x.sacas.chip.listaRafia) { const g = m.get(s.destino) || { sacas: 0, itens: 0 }; g.sacas++; g.itens += s.itens; m.set(s.destino, g); }
      T = [{ titulo: 'Sacas em ráfia para base autorizada, por destino', cab: ['Destino', 'Sacas em ráfia', 'Pacotes'], linhas: Array.from(m).sort((a, b) => b[1].sacas - a[1].sacas || a[0].localeCompare(b[0])).map(([d, g]) => [esc(d), nf(g.sacas), nf(g.itens)]) }];
    }
    return T.map((t) => ({ titulo: t.titulo, cab: t.cab, linhas: t.linhas.map((l) => l.map(celula)) }));
  }
  // no Total vão só os quadros que consolidam; as listas veículo a veículo já estão inteiras nos três turnos ao lado
  const NO_TOTAL = ['sorter', 'rejeito', 'manual', 'chip'];
  function modeloPng(ind) {
    const r = resumo(S.dia);
    return { nome: ind.nome, regra: REGRAS[ind.id], turnos: W.COLUNAS.map((t) => {
      const x = r[t], v = ind.ler(x), ha = v !== null && v !== undefined;
      // nos indicadores de veículo o Total leva os quadros consolidados (por situação e por equipamento)
      const todas = listasPng(ind.id, x), consolidadas = todas.filter((q) => /Resumo por situação|Pacotes por turno|De onde saíram|De quais veículos/.test(q.titulo));
      const doTotal = t !== 'DIA' || NO_TOTAL.includes(ind.id) ? todas : consolidadas, comLista = doTotal.length > 0;
      return { t, nome: W.NOME[t], janela: W.JANELA[t], valor: valor(ind, v), unid: ha ? ind.unid : motivo(ind, S.dia), cls: ha && ind.meta ? (v >= ind.meta ? 'ok' : 'ruim') : '',
        visual: ha || temJanela(ind, x) || temComposicao(ind, x) ? visual(ind.id, x) : null, apoio: listaDoCartao(ind.id, x).map((m) => (m.ids.length ? m.t.replace(/:$/, '') + ': ' + m.ids.join(', ') : m.t)),
        listas: doTotal, semLista: !ha ? motivo(ind, S.dia) : comLista ? '' : 'A lista do dia inteiro é a soma das listas dos três turnos ao lado.' };
    }) };
  }
  function metaPng() {
    const r = registro(S.dia), avisos = Array.from($('awAvisos').querySelectorAll('p')).map((p) => p.textContent.replace(/^⚠\s*/, ''));
    return { dia: `${semana(S.dia)}, ${br(S.dia)}/${S.dia.slice(0, 4)}`, lido: [r.soSorter ? '' : `JMS lido em ${br(r.lidoEm.slice(0, 10))} às ${r.lidoEm.slice(11, 16)}`, r.srv ? `sorter lido em ${br(r.srv.lidoEm.slice(0, 10))} às ${r.srv.lidoEm.slice(11, 16)}` : 'sorter sem produção neste dia'].filter(Boolean).join(' · '), avisos };
  }
  const arquivo = (n, nome) => `Analises_Wesley_${S.dia}_${String(n).padStart(2, '0')}_${nome.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '')}.png`;
  function baixar(blob, nome) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  /** todas as imagens do dia: [nome do arquivo, PNG] */
  async function gerarPngs(passo) {
    const modelos = W.INDICADORES.map(modeloPng), m = metaPng(), saida = [];
    const um = async (nome, desenharCanvas) => { if (passo) passo(saida.length + 1, modelos.length + 1); await new Promise((r) => setTimeout(r, 20)); saida.push([nome, await window.AWPNG.paraPng(desenharCanvas())]); };
    await um(arquivo(0, 'Resumo geral'), () => window.AWPNG.resumo(modelos, m));
    for (let i = 0; i < modelos.length; i++) await um(arquivo(i + 1, modelos[i].nome), () => window.AWPNG.indicador(modelos[i], m));
    const reg = registro(S.dia), B = reg && reg.cons && reg.cons.backlog;
    if (B) saida.push([arquivo(modelos.length + 1, 'Backlog de turno'), await new Promise((ok) => imagemBacklog(B).toBlob(ok, 'image/png'))]);
    return saida;
  }
  async function exportarTudo() {
    const b = $('awExportar'), rotulo = b.textContent;
    if (!podeExportar()) return;
    b.disabled = true; S.exportando = true;
    try {
      const dia = S.dia, zip = new window.JSZip();
      for (const [nome, blob] of await gerarPngs((n, total) => { b.textContent = `Gerando ${n} de ${total}…`; })) zip.file(nome, blob);
      baixar(await zip.generateAsync({ type: 'blob' }), `Analises_Wesley_${dia}_PNG.zip`);
      b.textContent = '✓ ZIP baixado';
    } catch (e) { b.textContent = rotulo; window.alert('Não consegui gerar as imagens: ' + ((e && e.message) || e)); }
    S.exportando = false;
    setTimeout(() => { b.textContent = rotulo; b.disabled = !podeExportar(); }, 2500);
  }
  window.AWEXPORTAR = { gerarPngs };   // usado na conferência das imagens

  const POR_PAGINA = 15;
  function desenharDetalhe() {
    const el = $('awDetalhe'), a = S.aberto, r = resumo(S.dia);
    if (!a || !r) { el.hidden = true; el.innerHTML = ''; return; }
    const ind = W.INDICADORES.find((i) => i.id === a.id), x = r[a.turno], T = tabelas(a.id, x);
    const aba = Math.min(a.aba || 0, Math.max(0, T.length - 1)), t = T[aba];
    const paginas = t ? Math.max(1, Math.ceil(t.linhas.length / POR_PAGINA)) : 1, p = Math.min(S.pagina, paginas - 1);
    el.hidden = false;
    el.innerHTML = `<header><div><h2>${esc(ind.nome)} · ${a.turno === 'DIA' ? 'Total do dia' : a.turno} <small>${W.JANELA[a.turno]} · ${br(S.dia)}</small></h2>${t ? `<p>${esc(t.titulo)}</p>` : ''}</div><button type="button" data-fechar aria-label="Fechar o detalhe">Fechar ✕</button></header>
      ${T.length > 1 ? `<nav>${T.map((q, i) => `<button type="button" class="${i === aba ? 'on' : ''}" data-aba="${i}">${esc(q.titulo)}</button>`).join('')}</nav>` : ''}
      ${t && t.linhas.length ? `<table><thead><tr>${t.cab.map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${t.linhas.slice(p * POR_PAGINA, (p + 1) * POR_PAGINA).map((l) => `<tr>${l.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>
      <footer><span>${nf(p * POR_PAGINA + 1)} a ${nf(Math.min(t.linhas.length, (p + 1) * POR_PAGINA))} de ${nf(t.linhas.length)}</span><button type="button" data-pag="-1" ${p ? '' : 'disabled'}>‹ Anterior</button><b>${p + 1} / ${paginas}</b><button type="button" data-pag="1" ${p < paginas - 1 ? '' : 'disabled'}>Próxima ›</button></footer>` : `<p class="aw-vazio">${t ? 'Nenhuma linha neste turno.' : esc(motivo(ind, S.dia))}</p>`}`;
  }

  /** versão que o Chrome carregou (a do motor); a tela é lida direto da pasta e pode estar na frente */
  const VERSAO_TELA = '2.122.0';
  const versaoRodando = () => { try { return chrome.runtime.getManifest().version || ''; } catch (_) { return ''; } };
  /** o motor lê em segundo plano: a barra de leitura do JMS acompanha o que ele informa */
  function barraDoMotor() {
    const P = window.JMSProg, m = S.motor || {}; if (!P) return;
    if (m.estado === 'lendo' && !S.semMotor && !S.motorAntigo) P.etapa(m.total > 1 ? m.feitas : 0, m.total > 1 ? m.total : 0, `Lendo ${(m.fase === 'manual' ? 'o manual' : NOME_ETAPA[m.etapa]) || (m.etapa === 'rapida' ? 'as viagens e os relatórios' : 'o JMS')} de ${br(m.dia)}`);
    else P.fim();
  }
  function situacao() {
    barraDoMotor();
    const m = S.motor || {}, r = registro(S.dia), p = [];
    let barra = null, cls = 'espera';
    if (m.estado === 'lendo') {
      cls = 'lendo';
      const nomes = { sorter: 'relatório da esteira', sacas: 'relatório de sacas', causas: 'causa do rejeito', viagens: 'viagens e bipes', bipagem: 'bipagens da base, hora a hora', manual: 'o manual do dia (balanças), hora a hora', batidos: 'batidos carregados, viagem a viagem', batidosSorter: 'batidos: quais passaram no sorter', extras: 'viagens que só aparecem nas bipagens', esteira: 'cruzando pacotes com a esteira' };
      p.push(`Lendo o dia ${br(m.dia)}: ${nomes[m.fase] || m.fase}${m.total > 1 ? ` (${m.feitas} de ${m.total}${['esteira', 'bipagem', 'manual'].includes(m.fase) ? ' horas' : ''})` : ''}`);
      if (m.total > 1) barra = m.feitas / m.total;
      if (Date.now() - m.em > 3 * 60e3) p.push('sem avanço há alguns minutos; o motor retoma sozinho');
    } else if (m.estado === 'sem-sessao') { cls = 'erro'; p.push(m.msg); }
    else if (m.estado === 'erro') { cls = 'erro'; p.push(`Falha ao ler ${m.dia ? br(m.dia) : ''}: ${m.msg}. Tento de novo em 1 minuto.`); }
    else if (m.estado === 'desligado') p.push('Coleta automática desligada.');
    else if (m.estado === 'em-dia') {
      const falta = sorterPendente(S.dia);
      cls = falta ? 'erro' : 'ok';
      p.push(falta ? 'JMS em dia, mas falta a leitura obrigatória do sorter deste dia.' : 'Dia lido e guardado.');
    }
    const pedido = S.releitura && S.releitura.dia === S.dia ? S.releitura : null;
    const hora = (t) => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    if (pedido) p.unshift(pedido.fim ? `Releitura concluída às ${hora(pedido.fim)}` : `Releitura pedida às ${hora(pedido.pedidoEm)}: os números anteriores ficam na tela até cada parte ser relida`);
    if (r) p.push(`Dia ${br(S.dia)}: ${r.soSorter ? 'só o sorter foi lido' : 'JMS lido em ' + br(r.lidoEm.slice(0, 10)) + ' às ' + r.lidoEm.slice(11, 16)}${r.srv ? ' · sorter lido em ' + br(r.srv.lidoEm.slice(0, 10)) + ' às ' + r.srv.lidoEm.slice(11, 16) : ''}`);
    // o Chrome lê as telas direto da pasta, mas o motor só muda quando a extensão é recarregada
    S.motorAntigo = versaoRodando() !== '' && versaoRodando() !== VERSAO_TELA;
    if (S.motorAntigo) { cls = 'erro'; barra = null; p.length = 0; p.push(`A extensão em uso é a ${versaoRodando()} e os arquivos são da ${VERSAO_TELA}: o motor antigo não lê o manual. Clique em "Recarregar a extensão" e abra o Hub de novo pelo ícone.`); }
    if (S.semMotor) { cls = 'erro'; barra = null; p.length = 0; p.push('O motor deste módulo ainda não está ligado porque a extensão não foi recarregada depois da atualização. Clique em "Recarregar a extensão" e abra o Hub de novo pelo ícone.'); }
    $('awEstado').className = 'aw-estado ' + cls;
    $('awEstado').innerHTML = `<i></i><span>${esc(p.join(' · ') || 'aguardando o motor começar…')}</span>${barra === null ? '' : `<progress max="1" value="${barra}"></progress>`}${S.semMotor || S.motorAntigo ? '<button type="button" data-recarregar>Recarregar a extensão</button>' : ''}`;
    const avisos = [];
    const cob = r && r.bip && r.bip.completa && r.bip.cobertura;
    const coberto = !!cob && !cob.descarga.fora.length && !cob.carga.fora.length;
    if (r) {
      // veículo que falhou na 1ª etapa e foi lido pelas bipagens deixa de ser aviso
      avisos.push(...(r.avisos || []).filter((a) => !(coberto && /sem a lista de bipes após/.test(a))));
      if (cob) for (const [nome, c] of [['descarga', cob.descarga], ['carregamento', cob.carga]]) {
        if (c.fora.length) avisos.push(`${c.fora.length} viagem(ns) com bipe de ${nome} no dia sem os dados do veículo: ${c.fora.slice(0, 5).map((v) => v.id + ' (' + nf(v.bipes) + ' bipes)').join(', ')}. Clique em “Reler o dia”.`);
        if (c.parciais.length && !(r.parciais || []).length) avisos.push(`${c.parciais.length} viagem(ns) com a lista de ${nome} incompleta no JMS: ${c.parciais.slice(0, 5).map((v) => v.id + ' (' + nf(v.lidas) + ' de ' + nf(v.total) + ')').join(', ')}.`);
      }
      if (r.sacas && r.sacas.ultima && r.sacas.ultima < '23:00') avisos.push(`O relatório de sacas do JMS vai só até ${r.sacas.ultima} neste dia: confira se houve montagem depois disso.`);
      if (r.esteira && r.esteira.divergencias.length) avisos.push('Conferência da esteira com diferença em ' + r.esteira.divergencias.length + ' hora(s): ' + r.esteira.divergencias.slice(0, 3).join('; ') + (r.esteira.divergencias.length > 3 ? '…' : ''));
      if (r.srv && r.srv.problemas.length) avisos.push('Servidor do sorter com diferença interna: ' + r.srv.problemas.slice(0, 3).join('; '));
    }
    if (!(r && r.srv) && sorterVazio(S.dia)) avisos.push('O servidor do sorter não tem produção guardada neste dia.');
    let obrigatorio = '';
    if (sorterPendente(S.dia)) {
      const e = S.srvEstado, porque = e && !e.ok && e.msg ? `Último erro: ${e.msg}.` : 'Ainda não houve leitura deste dia.';
      const lendo = S.lendoSorter;
      obrigatorio = `<div class="aw-obrig" role="alert"><span><b>Leitura obrigatória do servidor do sorter pendente (${br(S.dia)})</b>${esc(porque)} Conecte este computador à rede da base (ou à ponte do sorter, fora dela). Processamento e rejeito ficam sem número e a exportação fica bloqueada até a leitura; a tela tenta de novo sozinha a cada minuto.</span><button type="button" data-sorter${lendo ? ' disabled' : ''}>${lendo ? 'Lendo o sorter…' : 'Ler o sorter agora'}</button></div>`;
      if (lendo) obrigatorio = `<div class="aw-obrig" role="status"><span><b>Lendo o servidor do sorter…</b>Dia ${br(lendo.dia)}${lendo.total > 1 ? ` · ${lendo.feitos} de ${lendo.total} dias prontos` : ''}. Os números aparecem sozinhos.</span></div>`;
    }
    $('awAvisos').innerHTML = obrigatorio + avisos.map((a) => `<p>⚠ ${esc(a)}</p>`).join('');
    const selos = [];
    if (sorterPendente(S.dia)) selos.push([false, 'Sorter: leitura obrigatória pendente']);
    if (r && r.srv) {
      const x = resumo(S.dia), cols = W.TURNOS.map((q) => x[q].sorter), com = cols.filter((q) => q && q.fonte === 'sorter' && q.jms);
      selos.push([!r.srv.problemas.length, r.srv.problemas.length ? 'Sorter direto: ver avisos' : `Sorter direto: turnos e motivos somam o dia (${nf(r.srv.periodos.dia.total)})`]);
      if (com.length === 3) {
        const dif = com.reduce((n, q) => n + Math.abs(q.passagens - q.jms.passagens), 0), difR = com.reduce((n, q) => n + Math.abs(q.rejeitos - q.jms.rejeitos), 0), tot = com.reduce((n, q) => n + q.passagens, 0);
        selos.push([dif <= tot * 0.001 && difR <= 5, !dif && !difR ? 'Sorter × JMS: iguais nos três turnos' : `Sorter × JMS: ${nf(dif)} de diferença nos processados e ${nf(difR)} nos rejeitos`]);
      }
    }
    if (r && r.sorter) selos.push([r.sorter.confere, r.sorter.confere ? `Esteira: horas somam o total do dia (${nf(r.sorter.doDia[0])})` : 'Esteira: horas não somam o total do dia']);
    if (r && r.sacas) selos.push([r.sacas.completo, r.sacas.completo ? `Sacas: ${nf(r.sacas.linhas.length)} lidas, relatório completo` : 'Sacas: leitura incompleta']);
    if (r && r.causas) selos.push([!r.causas.divergencias.length, r.causas.divergencias.length ? 'Causa do rejeito: ver avisos' : `Causa do rejeito: ${nf(r.causas.rejeitos)} rejeitos, motivos conferidos nas 24 horas`]);
    if (cob) {
      const ok = coberto && !cob.descarga.parciais.length && !cob.carga.parciais.length;
      selos.push([ok, `Veículos: ${nf(cob.descarga.lidas)} de ${nf(cob.descarga.viagensComBipe)} com bipe de descarga e ${nf(cob.carga.lidas)} de ${nf(cob.carga.viagensComBipe)} com bipe de carga foram lidos${ok ? '' : ' · ver avisos'}`]);
    }
    if (r && r.receb && r.exped) { const x = resumo(S.dia).DIA; selos.push([!r.falhas || coberto, r.falhas && !coberto ? `Viagens: ${r.falhas} falha(s) de leitura` : `Veículos no dia: ${nf(x.receb.chegadas.veiculos)} chegaram ao CGE e ${nf(x.exped.saidas.veiculos)} saíram · leitura sem falha`]); }
    if (r && r.esteira && r.esteira.completa) selos.push([!r.esteira.divergencias.length, r.esteira.divergencias.length ? 'Cruzamento com a esteira: ver avisos' : `Cruzamento: ${nf(r.esteira.passagensLidas)} passagens conferidas hora a hora`]);
    $('awSelos').innerHTML = selos.map(([ok, tx]) => `<span class="${ok ? 'ok' : 'ruim'}">${ok ? '✓' : '!'} ${esc(tx)}</span>`).join('');
  }

  // ---------- backlog de turno para turno ----------
  /** as linhas do quadro, iguais na tela e na imagem: [rótulo, valor de cada bloco, total do dia, tipo] */
  function linhasBacklog(B) {
    const soma = (f) => B.blocos.reduce((n, b) => n + f(b), 0);
    const l = (rotulo, f, total, tipo) => ({ r: rotulo, v: B.blocos.map(f), t: total === undefined ? soma(f) : total, tipo: tipo || '' });
    const linhas = [
      l('Backlog que veio do turno anterior', (b) => b.entrada, 0, 'saldo'),
      l('+ Recebido no turno (1º bipe de descarga)', (b) => b.recebido),
      l('− Processado do que chegou no turno', (b) => b.procDoTurno),
      l('− Processado do backlog', (b) => b.procDoBacklog),
      l('− Carregado direto, sem passar no processo (do turno)', (b) => b.diretoDoTurno),
      l('− Carregado direto, sem passar no processo (do backlog)', (b) => b.diretoDoBacklog),
      l('= Backlog que passa para o turno seguinte', (b) => b.saida, B.total.pendente, 'saldo forte'),
      l('destes, os que chegaram neste turno e não saíram até 23:59', (b) => b.pendenteDoTurno, undefined, 'sub'),
      l('Processado no turno, pela hora do processamento', (b) => b.partes.sorter + b.partes.manual + b.partes.batidos, undefined, 'titulo'),
      l('no sorter', (b) => b.partes.sorter, undefined, 'sub'),
      l('batidos fora do sorter', (b) => b.partes.batidos, undefined, 'sub'),
      l('rejeito manual fora do sorter', (b) => b.partes.manual, undefined, 'sub'),
      l('sem bipe de descarga neste dia (veio de antes ou entrou sem bipe)', (b) => b.semDescarga, undefined, 'sub')
    ];
    if (B.ontem) linhas.push(l('deste, estava parado no fim do dia anterior', (b) => b.semDescargaDeOntem, undefined, 'sub'));
    return linhas;
  }
  function notasBacklog(B) {
    const T = B.total, n = [`Contado pacote a pacote, cada um uma vez. Recebidos no dia ${nf(T.recebido)} = ${nf(T.procDoRecebido)} processados + ${nf(T.diretoDoRecebido)} carregados direto + ${nf(T.pendente)} parados às 23:59.`];
    n.push('O recebido do backlog conta o 1º bipe de descarga de cada pacote NO DIA, de qualquer origem: inclui os bipados sem veículo e os que já tinham sido descarregados em dia anterior e foram bipados de novo. Por isso pode ser maior que o Recebimento, que conta o pacote só no dia em que ele saiu do veículo pela 1ª vez.');
    if (T.antesDoBipe) n.push(`${nf(T.antesDoBipe)} saíram em hora anterior ao próprio bipe de descarga (bipe lançado depois): no backlog entram e saem na hora do bipe.`);
    if (T.processadoDepoisDeSair) n.push(`${nf(T.processadoDepoisDeSair)} foram carregados antes de passar no processo: saem do backlog na hora do carregamento.`);
    if (B.ontem) n.push(`Dos ${nf(B.ontem.pendente)} parados no fim do dia anterior: ${nf(B.ontem.processado)} processados, ${nf(B.ontem.direto)} carregados direto, ${nf(B.ontem.rebipado)} bipados de novo na descarga e ${nf(B.ontem.aindaParado)} continuam sem movimento neste dia.`);
    else n.push('O dia anterior não foi lido com esta versão: o que veio de antes aparece só como “sem bipe de descarga neste dia”.');
    return n;
  }
  function desenharBacklog(r) {
    const el = $('awBacklog'); if (!el) return;
    if (!r) { el.hidden = true; el.innerHTML = ''; return; }
    el.hidden = false;
    const B = r.DIA && registro(S.dia) && registro(S.dia).cons && registro(S.dia).cons.backlog;
    const topo = (sub) => `<header><div><h2>Backlog de turno para turno</h2><p>${esc(sub)}</p></div>${B ? '<button type="button" data-copiar-backlog>Baixar imagem</button>' : ''}</header>`;
    if (!B) {
      const c = registro(S.dia).cons;
      el.innerHTML = topo('Tudo o que foi recebido e processado, com o que sobra em cada virada') + `<p class="aw-vazio">${esc(c ? 'Este dia foi lido com a versão anterior. Clique em “Reler o dia” para calcular o backlog.' : 'Ainda sem número: ' + motivoUnicos(S.dia) + '. O backlog só aparece com a leitura inteira.')}</p>`;
      return;
    }
    el.innerHTML = topo(B.furos.length ? 'ATENÇÃO: as contas não fecharam; não use estes números' : 'Contas conferidas: entrada + recebido − saídas = saída em todos os turnos') +
      (B.furos.length ? `<div class="aw-avisos">${B.furos.map((f) => `<p>⚠ ${esc(f)}</p>`).join('')}</div>` : '') +
      `<table><thead><tr><th>Movimento (pacotes)</th>${B.blocos.map((b) => `<th>${esc(b.nome)}<small>${esc(b.janela)}</small></th>`).join('')}<th>Dia<small>00:00–24:00</small></th></tr></thead><tbody>${linhasBacklog(B).map((l) => `<tr class="${l.tipo}"><td>${esc(l.r)}</td>${l.v.map((v) => `<td>${nf(v)}</td>`).join('')}<td>${nf(l.t)}</td></tr>`).join('')}</tbody></table>` +
      `<ul>${notasBacklog(B).map((n) => `<li>${esc(n)}</li>`).join('')}</ul>`;
  }
  /** a mesma tabela em imagem, para enviar */
  function imagemBacklog(B) {
    const L = linhasBacklog(B), notas = notasBacklog(B), W0 = 1600, cv = document.createElement('canvas'), g = cv.getContext('2d');
    const fonte = (t, p) => { g.font = `${p || 400} ${t}px "Segoe UI", sans-serif`; };
    const quebra = (txt, larg) => { const out = []; let a = ''; for (const w of txt.split(' ')) { if (a && g.measureText(a + ' ' + w).width > larg) { out.push(a); a = w; } else a = a ? a + ' ' + w : w; } if (a) out.push(a); return out; };
    fonte(18); const blocoNotas = notas.map((n) => quebra(n, W0 - 80));
    const H0 = 190 + L.length * 40 + blocoNotas.reduce((n, l) => n + l.length * 26 + 6, 0) + 30;
    cv.width = W0; cv.height = H0;
    g.fillStyle = '#fff'; g.fillRect(0, 0, W0, H0);
    g.fillStyle = '#1E2A38'; g.fillRect(0, 0, W0, 90);
    g.fillStyle = '#fff'; fonte(30, 700); g.fillText('MG CGE · Backlog de turno para turno', 40, 42);
    fonte(18); g.fillText(`${semana(S.dia)}, ${br(S.dia)}/${S.dia.slice(0, 4)} · ${B.furos.length ? 'CONTAS NÃO FECHARAM: NÃO ENVIAR' : 'contas conferidas pacote a pacote'}`, 40, 72);
    const X = [40, 690, 870, 1050, 1230, 1410], LW = 180;
    g.fillStyle = '#1C2733'; fonte(18, 700); g.fillText('Movimento (pacotes)', X[0], 128);
    B.blocos.concat({ nome: 'Dia', janela: '00:00–24:00' }).forEach((b, i) => { g.textAlign = 'right'; fonte(18, 700); g.fillStyle = '#1C2733'; g.fillText(b.nome, X[i + 1] + LW - 30, 122); fonte(14); g.fillStyle = '#667385'; g.fillText(b.janela, X[i + 1] + LW - 30, 142); g.textAlign = 'left'; });
    g.fillStyle = '#1E2A38'; g.fillRect(40, 152, W0 - 80, 2);
    let y = 154;
    for (const l of L) {
      if (/saldo/.test(l.tipo)) { g.fillStyle = /forte/.test(l.tipo) ? '#FDF0DC' : '#F4F6F9'; g.fillRect(40, y, W0 - 80, 40); }
      g.fillStyle = l.tipo === 'sub' ? '#667385' : '#1C2733'; fonte(l.tipo === 'sub' ? 16 : 18, /forte|titulo/.test(l.tipo) ? 700 : 400);
      g.fillText(l.r, l.tipo === 'sub' ? 66 : 48, y + 27);
      g.textAlign = 'right'; l.v.concat(l.t).forEach((v, i) => g.fillText(nf(v), X[i + 1] + LW - 30, y + 27)); g.textAlign = 'left';
      y += 40; g.fillStyle = '#E4E8EE'; g.fillRect(40, y - 1, W0 - 80, 1);
    }
    y += 30; fonte(18); g.fillStyle = '#44515E';
    for (const linhas of blocoNotas) { for (const s of linhas) { g.fillText(s, 40, y); y += 26; } y += 6; }
    return cv;
  }

  const GRUPO = {};
  for (const k of ['receb', 'chegadas', 'deslacre', 'tdesc']) GRUPO[k] = ['receb', 'Recebimento'];
  for (const k of ['sorter', 'rejeito', 'manual', 'chip']) GRUPO[k] = ['sorter', 'Sorter e sacas'];
  for (const k of ['exped', 'aderencia', 'aderlacre', 'tcarga']) GRUPO[k] = ['exped', 'Expedição'];
  function desenhar() {
    $('awTitulo').textContent = `${S.dia === ontem() ? 'Ontem' : 'Dia'}, ${semana(S.dia)} ${br(S.dia)}`;
    $('awData').value = S.dia; $('awData').max = ontem();
    $('awProx').disabled = S.dia >= ontem();
    $('awAuto').checked = S.cfg.auto !== false;
    situacao();
    const r = resumo(S.dia);
    if (!S.exportando) { $('awExportar').disabled = !podeExportar(); $('awExportar').title = r && sorterPendente(S.dia) ? 'Bloqueado: falta a leitura obrigatória do servidor do sorter deste dia' : 'Um PNG por indicador com os três turnos, mais o resumo geral, num arquivo ZIP'; }
    const det = $('awDetalhe');   // o detalhe fica logo abaixo do card clicado
    $('awTurnos').after(det);
    $('awTurnos').innerHTML = W.INDICADORES.map((i) => `<section class="aw-card" data-card="${i.id}" data-grupo="${GRUPO[i.id][0]}" aria-label="${esc(i.nome)}"><header><h2>${esc(i.nome)}</h2><span>${GRUPO[i.id][1]}</span></header><div class="aw-linha">${W.COLUNAS.map((q) => bloco(i, r ? r[q] : null, q)).join('')}</div></section>`).join('');
    const card = S.aberto && r ? $('awTurnos').querySelector(`[data-card="${S.aberto.id}"]`) : null;
    if (card) card.after(det);
    desenharDetalhe();
    desenharBacklog(r);
  }

  // ---------- leitura do sorter feita pela própria tela ----------
  const agoraBR = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'medium', hourCycle: 'h23' }).format(new Date());
  /** lê direto no sorter (somente o resumo, GET) o que ainda falta do dia da tela; nenhum outro dia */
  async function lerSorterAgora() {
    const C = window.WESLEYCOLETA;
    if (DEMO || !C) return;
    if (S.lendoSorter) { S.lerDeNovo = true; return; }
    S.lendoSorter = { dia: S.dia, feitos: 0, total: 0 };
    try {
      const dias = [S.dia];
      const g = await chrome.storage.local.get(dias.map((d) => 'awSrv:' + d).concat('cfg', 'awSrvEstado'));
      const hoje = agoraBR().slice(0, 10);
      // lido antes da 1 h do dia seguinte ainda pode estar recebendo registros
      const faltam = dias.filter((d) => { const s = g['awSrv:' + d]; return d < hoje && (!s || s.refazer || (s.lidoEm < W.somaDia(d, 1) + ' 01:00:00' && agoraBR() >= W.somaDia(d, 1) + ' 01:00:00')); });
      if (!faltam.length) return;
      const ctx = { agora: agoraBR, sorterBase: (g.cfg || {}).base || C.SORTER_BASE };
      const vazio = new Set(((g.awSrvEstado || {}).vazio || []).filter((d) => !faltam.includes(d)));
      let lidos = 0;
      for (const d of faltam) {
        S.lendoSorter = { dia: d, feitos: lidos, total: faltam.length }; desenhar();
        const r = await C.coletarServidor(d, ctx);
        if (r) { await chrome.storage.local.set({ ['awSrv:' + d]: r }); S.srv[d] = r; vazio.delete(d); } else vazio.add(d);
        lidos++;
        S.srvEstado = vazio.size ? { ok: false, em: Date.now(), vazio: Array.from(vazio), msg: '' } : { ok: true, em: Date.now() };
        await chrome.storage.local.set({ awSrvEstado: S.srvEstado });
        desenhar();
      }
    } catch (e) {
      S.srvEstado = { ok: false, em: Date.now(), msg: String((e && e.message) || e), vazio: (S.srvEstado && S.srvEstado.vazio) || [] };
      await chrome.storage.local.set({ awSrvEstado: S.srvEstado });
    } finally {
      S.lendoSorter = null; desenhar();
      if (S.lerDeNovo) { S.lerDeNovo = false; lerSorterAgora(); }
    }
  }

  // ---------- dados ----------
  async function carregar() {
    if (DEMO) { desenhar(); return; }
    const dia = S.dia;
    const g = await chrome.storage.local.get(['awDia:', 'awSrv:', 'awBip:', 'awBat:', 'awCons:'].map((p) => p + dia).concat('awSrvEstado', 'awMotor', 'awCfg', 'awReler', 'sacasListaAutorizados'));
    if (dia !== S.dia) return;   // a tela já mudou de dia: a carga dele é outra
    S.dias = {}; S.srv = {}; S.bip = {}; S.bat = {}; S.cons = {};
    for (const [mapa, p] of [[S.dias, 'awDia:'], [S.srv, 'awSrv:'], [S.bip, 'awBip:'], [S.bat, 'awBat:'], [S.cons, 'awCons:']]) if (g[p + dia]) mapa[dia] = g[p + dia];
    S.srvEstado = g.awSrvEstado || null;
    S.motor = g.awMotor || null; S.cfg = g.awCfg || {}; S.releitura = g.awReler || null;
    S.aut = new Set(g.sacasListaAutorizados && g.sacasListaAutorizados.length ? g.sacasListaAutorizados : window.SACAS.OBRIGATORIAS);
    desenhar();
    lerTechis();
  }
  /** pede algo ao motor; sem resposta dele, o que está rodando em segundo plano é a versão antiga da extensão */
  async function avisarMotor(tipo) {
    if (DEMO) return;
    let r = null; try { r = await chrome.runtime.sendMessage({ tipo }); } catch (_) {}
    const sem = !(r && r.ok);
    if (sem !== !!S.semMotor) { S.semMotor = sem; situacao(); }
  }
  async function irPara(dia) {
    if (!dia || dia > ontem()) return;
    S.dia = dia; S.aberto = null;
    if (!DEMO) await chrome.storage.local.set({ awAlvo: dia });
    await carregar(); lerSorterAgora(); avisarMotor('wesley:rodar');
  }

  async function iniciar() {
    S.dia = ontem();
    $('awTurnos').addEventListener('click', (e) => {
      const b = e.target.closest('.aw-ind'); if (!b) return;
      const mesmo = S.aberto && S.aberto.id === b.dataset.id && S.aberto.turno === b.dataset.turno;
      S.aberto = mesmo ? null : { id: b.dataset.id, turno: b.dataset.turno, aba: 0 }; S.pagina = 0; desenhar();
      if (S.aberto) $('awDetalhe').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    $('awBacklog').addEventListener('click', (e) => {
      if (!e.target.closest('[data-copiar-backlog]')) return;
      const c = registro(S.dia).cons; if (!c || !c.backlog) return;
      imagemBacklog(c.backlog).toBlob((b) => baixar(b, arquivo(11, 'Backlog de turno')), 'image/png');
    });
    $('awDetalhe').addEventListener('click', (e) => {
      if (e.target.closest('[data-fechar]')) { S.aberto = null; desenhar(); return; }
      const a = e.target.closest('[data-aba]'); if (a) { S.aberto.aba = +a.dataset.aba; S.pagina = 0; desenharDetalhe(); return; }
      const p = e.target.closest('[data-pag]'); if (p && !p.disabled) { S.pagina += +p.dataset.pag; desenharDetalhe(); }
    });
    $('awAvisos').addEventListener('click', async (e) => {
      const b = e.target.closest('[data-sorter]'); if (!b || DEMO) return;
      b.disabled = true; b.textContent = 'Lendo o sorter…';
      await chrome.storage.local.remove('awSrvEstado');   // tira a pausa de 5 minutos
      await chrome.storage.local.set({ awAlvo: S.dia });
      lerSorterAgora(); avisarMotor('wesley:rodar');
    });
    $('awAnt').addEventListener('click', () => irPara(W.somaDia(S.dia, -1)));
    $('awProx').addEventListener('click', () => irPara(W.somaDia(S.dia, 1)));
    $('awData').addEventListener('change', (e) => irPara(e.target.value));
    $('awOntem').addEventListener('click', () => irPara(ontem()));
    $('awExportar').addEventListener('click', exportarTudo);
    $('awRefazer').addEventListener('click', async () => {
      if (DEMO) return;
      const botao = $('awRefazer'), texto = botao.textContent, dia = S.dia;
      botao.disabled = true; botao.textContent = 'Parando a leitura atual…';
      let r = null; try { r = await chrome.runtime.sendMessage({ tipo: 'wesley:reler', dia }); } catch (_) {}
      botao.disabled = false; botao.textContent = texto;
      S.semMotor = !(r && r.ok);
      await carregar(); lerSorterAgora();
    });
    $('awAuto').addEventListener('change', async (e) => {
      S.cfg = Object.assign({}, S.cfg, { auto: e.target.checked, pediu: false });
      if (!DEMO) await chrome.storage.local.set({ awCfg: S.cfg });
      avisarMotor(e.target.checked ? 'wesley:rodar' : 'wesley:parar');
    });
    if (DEMO) { if (window.WESLEYDEMO) window.WESLEYDEMO(S, ontem()); desenhar(); return; }
    const { awCfg } = await chrome.storage.local.get('awCfg');
    await chrome.storage.local.set({ awCfg: Object.assign({ auto: true }, awCfg || {}, { ativo: true }), awAlvo: '' });
    let espera = null;
    chrome.storage.onChanged.addListener((c, a) => { if (a !== 'local') return; if (Object.keys(c).some((k) => k.startsWith('awDia:') || k.startsWith('awBip:') || k.startsWith('awBat:') || k.startsWith('awCons:') || k.startsWith('awSrv') || k.startsWith('awTec:') || k === 'awMotor' || k === 'awReler')) { clearTimeout(espera); espera = setTimeout(carregar, 300); } });
    $('awEstado').addEventListener('click', (e) => { if (e.target.closest('[data-recarregar]')) chrome.runtime.reload(); });
    await carregar(); lerSorterAgora(); avisarMotor('wesley:rodar');
    // com a tela aberta e o sorter fora de alcance, tenta de novo a cada minuto
    setInterval(() => { if (!document.hidden) lerSorterAgora(); }, 60000);
    // sem estado nenhum do motor, insiste: ou ele começa, ou a tela explica o motivo
    setInterval(() => { if (S.semMotor || (!S.motor && S.cfg.auto !== false)) avisarMotor('wesley:rodar'); situacao(); }, 15000);
  }
  iniciar();
})();
