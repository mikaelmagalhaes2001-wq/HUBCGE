'use strict';
/* Busca por ID de viagem: mostra na hora o que foi CARREGADO e NÃO FOI DESCARREGADO (base do ENC).
   Somente leitura no JMS (consultas GET pela aba aberta). Usa noJms/salvar do enc.js. Não guarda nem mostra nomes de pessoas. */
(function () {
  const BASE_CGE = '53102';
  const el = id => document.getElementById(id);
  const esc2 = s => String(s == null ? '' : s).replace(/[&<>"]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
  const nf = n => n == null ? '—' : Number(n).toLocaleString('pt-BR');
  /* avisos que impedem tratar a falta como certa: o CGE bipou menos da metade da carga, ou a viagem chegou há pouco */
  const CHEGOU_HA_POUCO_H = 6;
  const poucoBipe = (carregados, bipados) => carregados > 0 && bipados < carregados * 0.5;
  const horasDesde = t => { const d = t ? new Date(String(t).replace(' ', 'T') + '-03:00') : null; return d && !isNaN(d) ? (Date.now() - d) / 3600e3 : null; };
  const haPouco = t => { const h = horasDesde(t); return h !== null && h >= 0 && h < CHEGOU_HA_POUCO_H; };
  let resultados = [], ocupado = false;
  const ESTADO = { 0: 'Planejada', 1: 'Programada', 2: 'Carregando', 3: 'Em trânsito', 4: 'Concluída', 5: 'Cancelada' };

  /* roda DENTRO da aba do JMS: paradas da viagem e, para a parada escolhida, os pacotes carregados sem descarga */
  async function jmsViagemId(a) {
    const T = localStorage.YL_TOKEN;
    if (!T) return { erro: 'sem sessão na aba do JMS: faça login e recarregue a aba' };
    const H = r => ({ authToken: T, lang: 'PT', langType: 'PT', timezone: 'GMT-0300', routeName: r });
    const pedir = async (p, o, r) => {
      const c = new AbortController(), t = setTimeout(() => c.abort(), 60000);
      try { const x = await fetch('https://gw.jtjms-br.com/transportation/' + p + '?' + new URLSearchParams(o), { headers: H(r), signal: c.signal }); return await x.json(); }
      finally { clearTimeout(t); }
    };
    try {
      const sec = /^SRTR/i.test(a.codigo);
      const dia = n => new Date(Date.now() - 3 * 3600e3 + n * 864e5).toISOString().slice(0, 10);
      let viagem = null;
      try {
        const v = await pedir('tmsShipment/page', { current: 1, size: 5, searchType: 'manage', startDateTime: dia(-30) + ' 00:00:00', endDateTime: dia(1) + ' 23:59:59', shipmentNos: a.codigo }, 'monitoringSearch');
        const x = v.code === 1 && v.data && (v.data.records || []).find(y => y.shipmentNo === a.codigo);
        if (x) viagem = { nome: x.shipmentName || '', origemCod: String(x.startCode || ''), origem: x.startName || '', destinoCod: String(x.endCode || ''), destino: x.endName || '', estado: x.shipmentState, chegada: x.actualArrivalTime || x.appTrackArrivalTime || '', deslacre: x.actualUnlockTime || '', saida: x.actualDepartureTime || '' };
      } catch (_) {}
      let paradas = [];
      const s = await pedir('trackingDeatil/loading/scan/list', { shipmentNo: a.codigo }, 'monitoringSearchView');
      if (s.code === 1 && Array.isArray(s.data)) paradas = s.data.map(x => ({ codigo: String(x.scanNetworkCode || ''), nome: x.scanNetworkName || '', pacotes: x.scanWaybillNum, semDescarga: x.onlyLoadCount, semCarga: x.onlyUnloadCount, inicio: x.scanStartTime || '', fim: x.scanEndTime || '' }));
      else if (!sec) return { erro: s.msg || ('o JMS respondeu código ' + s.code) };
      // Viagem com destino ao CGE: a falta fica registrada na ORIGEM (carregou lá e o CGE não descarregou)
      const comFalta = paradas.filter(p => p.semDescarga > 0);
      const cge = paradas.find(p => p.codigo === a.cge);
      const paraCge = viagem ? viagem.destinoCod === a.cge : !!(comFalta.find(p => p.codigo !== a.cge) && !(cge && cge.semDescarga > 0));
      const origem = paraCge && (comFalta.find(p => viagem && p.codigo === viagem.origemCod) || comFalta.find(p => p.codigo !== a.cge));
      const base = a.base || (origem ? origem.codigo : paraCge && viagem ? viagem.origemCod : cge && cge.semDescarga > 0 ? a.cge : comFalta.length ? comFalta[0].codigo : a.cge);
      if (!paradas.length && !sec) return { vazio: true, paradas, base, viagem };
      const caminho = sec ? 'tmsBranchTrackingDetail/loading/scan/page' : 'trackingDeatil/loading/scan/page';
      const regs = [], vistos = new Set(); let total = 0;
      for (let pag = 1; pag <= 5; pag++) {   // página única grande: paginando pequeno, o JMS repete uns bipes e pula outros
        const j = await pedir(caminho, { current: pag, size: 60000, shipmentNo: a.codigo, scanNetworkCode: base, from: 1 }, sec ? 'brancTaskTrackSearchLoading' : 'monitoringSearchView');
        if (j.code !== 1) return { erro: j.msg || ('o JMS respondeu código ' + j.code) };
        const l = (j.data && j.data.records) || []; total = Number(j.data && j.data.total) || 0;
        const antes = vistos.size;
        l.forEach(x => { const p = String(x.billCode || '').trim(); if (p && !vistos.has(p)) { vistos.add(p); regs.push({ pedido: p, saca: x.packageCode || '', destino: x.destsite || '', cidade: x.destsiteCity || '', proxima: x.nextStation || '', hora: x.scanTime || '' }); } });
        if (l.length < 60000 || vistos.size >= total || vistos.size === antes) break;
      }
      // viagem para o CGE com mais de uma parada: só conta o que era para descer aqui
      let regsCge = regs, outraParada = 0;
      if (paraCge && base !== a.cge) { const f = regs.filter(x => !x.proxima || /CGE\b/i.test(x.proxima) && /^MG\s*CGE/i.test(x.proxima.trim())); if (f.length) { outraParada = regs.length - f.length; regsCge = f; } }
      return { viagem, paraCge, paradas, base, total, regs: regsCge, outraParada };
    } catch (e) { return { erro: e && e.name === 'AbortError' ? 'o JMS não respondeu em 60 segundos' : String(e && e.message || e) }; }
  }

  /* roda DENTRO da aba do JMS: viagens concluídas com destino ao CGE e quanto ficou sem descarga */
  async function jmsChegadasComFalta(a) {
    const T = localStorage.YL_TOKEN;
    if (!T) return { erro: 'sem sessão na aba do JMS: faça login e recarregue a aba' };
    const pedir = async (p, o, r) => {
      const c = new AbortController(), t = setTimeout(() => c.abort(), 45000);
      try { return await (await fetch('https://gw.jtjms-br.com/transportation/' + p + '?' + new URLSearchParams(o), { headers: { authToken: T, lang: 'PT', langType: 'PT', timezone: 'GMT-0300', routeName: r }, signal: c.signal })).json(); }
      finally { clearTimeout(t); }
    };
    try {
      const todas = [];
      for (let pag = 1; pag <= 30; pag++) {
        const j = await pedir('tmsShipment/page', { current: pag, size: 100, searchType: 'manage', startDateTime: a.ini, endDateTime: a.fim, endCode: a.cge }, 'monitoringSearch');
        if (j.code !== 1) return { erro: j.msg || ('o JMS respondeu código ' + j.code) };
        const l = (j.data && j.data.records) || []; todas.push(...l);
        if (!l.length || todas.length >= (j.data.total || 0)) break;
      }
      const conc = todas.filter(x => String(x.endCode) === a.cge && x.shipmentState === 4);
      const out = []; let falhas = 0;
      for (let i = 0; i < conc.length; i += 6) await Promise.all(conc.slice(i, i + 6).map(async x => {
        try {
          const j = await pedir('trackingDeatil/loading/scan/list', { shipmentNo: x.shipmentNo }, 'monitoringSearchView');
          if (j.code !== 1 || !Array.isArray(j.data)) { falhas++; return; }
          const orig = j.data.filter(y => String(y.scanNetworkCode) !== a.cge && y.onlyLoadCount > 0);
          if (!orig.length) return;
          const cge = j.data.find(y => String(y.scanNetworkCode) === a.cge);
          out.push({ codigo: x.shipmentNo, origem: x.startName || orig[0].scanNetworkName || '', chegada: x.actualArrivalTime || x.appTrackArrivalTime || '', falta: orig.reduce((s, y) => s + y.onlyLoadCount, 0), carregados: orig.reduce((s, y) => s + (y.scanWaybillNum || 0), 0), bipadosCge: cge ? cge.scanWaybillNum || 0 : 0 });
        } catch (_) { falhas++; }
      }));
      return { total: todas.length, concluidas: conc.length, falhas, lista: out };
    } catch (e) { return { erro: String(e && e.message || e) }; }
  }
  let chegadas = null;
  function desenharChegadas() {
    const c = chegadas, cx = el('ebChegadas');
    if (!c) { cx.innerHTML = ''; return; }
    if (c.lendo) { cx.innerHTML = '<p class="ebinfo">Lendo no JMS as viagens concluídas para o MG CGE…</p>'; return; }
    if (c.erro) { cx.innerHTML = `<p class="ebalerta">Não consegui listar: ${esc2(c.erro)}</p>`; return; }
    const L = c.lista.slice().sort((a, b) => b.falta - a.falta);
    const etiquetas = x => [poucoBipe(x.carregados, x.bipadosCge) ? 'menos da metade bipada' : '', haPouco(x.chegada) ? 'chegou há pouco' : ''].filter(Boolean).map(e => `<span class="ebtag">${e}</span>`).join(' ');
    cx.innerHTML = `<article class="ebc"><header><h4>Concluídas para o MG CGE com carga sem descarga: ${nf(L.length)} de ${nf(c.concluidas)} concluídas</h4><small>${nf(L.reduce((s, x) => s + x.falta, 0))} pacotes${c.falhas ? ' · ' + c.falhas + ' viagem(ns) não lidas' : ''} · clique numa linha para ver os pacotes</small><button type="button" class="ebx" id="ebFecharLista" aria-label="Fechar a lista">×</button></header>
      ${L.length ? `<div class="ebtb curta"><table><thead><tr><th>Viagem</th><th>Origem</th><th>Chegada</th><th>Carregados</th><th>Não descarregados</th><th>Bipes no CGE</th><th>Atenção</th></tr></thead><tbody>${L.map(x => `<tr class="ebclic" tabindex="0" data-ver="${esc2(x.codigo)}"><td><b>${esc2(x.codigo)}</b></td><td>${esc2(x.origem)}</td><td>${esc2(x.chegada)}</td><td>${nf(x.carregados)}</td><td class="falta">${nf(x.falta)}</td><td>${nf(x.bipadosCge)}</td><td>${etiquetas(x) || '<span class="ebconf">pronta para conferir</span>'}</td></tr>`).join('')}</tbody></table></div>` : '<p class="ebok">Nenhuma viagem concluída com carga sem descarga neste período.</p>'}</article>`;
    el('ebFecharLista').onclick = () => { chegadas = null; desenharChegadas(); };
  }
  async function listarChegadas() {
    const a = el('ebDe').value, b = el('ebAte').value || a;
    if (!a || b < a || (new Date(b) - new Date(a)) / 864e5 > 7) { el('ebAviso').textContent = 'Escolha um período de até 8 dias.'; return; }
    chegadas = { lendo: true }; desenharChegadas(); el('ebListar').disabled = true;
    try { chegadas = await noJms(jmsChegadasComFalta, { ini: a + ' 00:00:00', fim: b + ' 23:59:59', cge: BASE_CGE }); }
    catch (e) { chegadas = { erro: e.message || String(e) }; }
    el('ebListar').disabled = false; desenharChegadas();
  }

  const lerIds = t => Array.from(new Set((String(t || '').toUpperCase().match(/[A-Z0-9-]{8,40}/g) || []).filter(x => /\d{6}/.test(x))));
  const nomeParada = (r, cod) => { const p = (r.paradas || []).find(x => x.codigo === cod); return p ? p.nome : cod === BASE_CGE ? 'MG CGE' : cod; };

  async function buscar(ids, base) {
    if (ocupado) return;
    if (!ids.length) { el('ebAviso').textContent = 'Digite ou cole o ID da viagem (exemplo: DKGX26112500211).'; el('ebId').focus(); return; }
    ocupado = true; el('ebBuscar').disabled = true;
    try {
      for (let i = 0; i < ids.length; i++) {
        const codigo = ids[i];
        el('ebAviso').textContent = `Consultando ${codigo} no JMS${ids.length > 1 ? ` (${i + 1} de ${ids.length})` : ''}…`;
        let r;
        try { r = await noJms(jmsViagemId, { codigo, cge: BASE_CGE, base: base || '' }); } catch (e) { r = { erro: e.message || String(e) }; }
        r.codigo = codigo; r.filtro = ''; r.destino = ''; r.limite = 200; r.quando = Date.now();
        const j = resultados.findIndex(x => x.codigo === codigo);
        if (j >= 0) resultados[j] = r; else resultados.unshift(r);
        desenhar();
      }
      el('ebAviso').textContent = '';
    } finally { ocupado = false; el('ebBuscar').disabled = false; }
  }

  const linhasDe = r => (r.regs || []).filter(x => (!r.destino || x.destino === r.destino) && (!r.filtro || (x.pedido + ' ' + x.saca + ' ' + x.destino + ' ' + x.cidade + ' ' + x.proxima).toUpperCase().includes(r.filtro.toUpperCase())));
  function corpoTabela(r) {
    const L = linhasDe(r);
    return `<div class="ebtb"><table><thead><tr><th>#</th><th>Pedido</th><th>Saca</th><th>Base de entrega</th><th>Cidade</th><th>Próxima parada</th><th>Bipe de carga</th></tr></thead><tbody>${L.slice(0, r.limite).map((x, i) => `<tr><td>${i + 1}</td><td><b>${esc2(x.pedido)}</b></td><td>${esc2(x.saca) || '<em>sem saca</em>'}</td><td>${esc2(x.destino)}</td><td>${esc2(x.cidade)}</td><td>${esc2(x.proxima)}</td><td>${esc2(x.hora)}</td></tr>`).join('') || '<tr><td colspan="7">Nada com esse filtro.</td></tr>'}</tbody></table></div>
      <p class="ebrod">Mostrando ${nf(Math.min(r.limite, L.length))} de ${nf(L.length)}${L.length !== r.regs.length ? ` (filtrado de ${nf(r.regs.length)})` : ''}. ${L.length > r.limite ? `<button type="button" data-eb="mais" data-c="${esc2(r.codigo)}">Mostrar mais 500</button>` : ''} As exportações e o copiar levam todos os filtrados.</p>`;
  }
  function cartao(r) {
    const fechar = `<button type="button" class="ebx" data-eb="fechar" data-c="${esc2(r.codigo)}" title="Tirar da tela" aria-label="Fechar ${esc2(r.codigo)}">×</button>`;
    if (r.erro) return `<article class="ebc erro" data-v="${esc2(r.codigo)}"><header><h3>${esc2(r.codigo)}</h3>${fechar}</header><p>Não consegui consultar: ${esc2(r.erro)}. <button type="button" data-eb="repetir" data-c="${esc2(r.codigo)}">Tentar de novo</button></p></article>`;
    if (r.vazio || (!r.paradas.length && !(r.regs || []).length)) return `<article class="ebc erro" data-v="${esc2(r.codigo)}"><header><h3>${esc2(r.codigo)}</h3>${fechar}</header><p>O JMS não tem bipe de carga para este ID. Confira se é o ID da <b>viagem</b> (não o número do pedido).</p></article>`;
    const n = r.regs.length, parada = r.paradas.find(p => p.codigo === r.base);
    const outras = r.paradas.filter(p => p.codigo !== r.base);
    const destinoDescarregou = outras.some(p => (p.pacotes || 0) > 0);
    const v = r.viagem, estado = v ? (ESTADO[v.estado] || String(v.estado)) : '';
    const cgeP = r.paradas.find(p => p.codigo === BASE_CGE), bipCge = cgeP ? cgeP.pacotes || 0 : 0, cargaOrig = parada ? parada.pacotes || 0 : 0;
    let veredito = '';
    if (n && r.paraCge) {
      if (v && v.estado !== 4) veredito = `<p class="ebalerta"><b>Viagem ainda não concluída (${esc2(estado)}).</b> Estes pacotes ainda podem ser descarregados: não gere o ENC antes de concluir.</p>`;
      else if (poucoBipe(cargaOrig, bipCge)) veredito = `<p class="ebalerta forte"><b>Confira antes de gerar o ENC:</b> o MG CGE bipou menos da metade da carga desta viagem (${nf(bipCge)} bipes para ${nf(cargaOrig)} carregados). Pode ser descarga sem bipe ou ainda em andamento, e não falta de pacote.${v && haPouco(v.chegada) ? ' A viagem chegou há menos de ' + CHEGOU_HA_POUCO_H + ' horas.' : ''}</p>`;
      else if (v && haPouco(v.chegada)) veredito = `<p class="ebalerta"><b>A viagem chegou há menos de ${CHEGOU_HA_POUCO_H} horas.</b> A descarga pode não ter terminado: consulte de novo antes de gerar o ENC.</p>`;
      else if (v) veredito = `<p class="ebfalta"><b>Viagem concluída para o MG CGE:</b> ${nf(n)} pacote(s) carregado(s) na origem não têm bipe de descarga aqui.</p>`;
    }
    const semViagem = n && !v ? '<p class="ebalerta">Não achei os dados desta viagem nos últimos 30 dias: confira no JMS se ela está concluída.</p>' : '';
    const outraP = r.outraParada ? `<p class="ebinfo">${nf(r.outraParada)} pacote(s) carregado(s) para outra parada ficaram fora da conta.</p>` : '';
    const rota = v ? `<p class="ebrota"><b>${esc2(v.origem)}</b> → <b>${esc2(v.destino)}</b><span class="ebest e${v.estado}">${esc2(estado)}</span>${v.chegada ? `<span>chegou ${esc2(v.chegada)}</span>` : ''}${v.deslacre ? `<span>deslacre ${esc2(v.deslacre)}</span>` : ''}</p>` : '';
    const alerta = rota + veredito + semViagem + outraP + (n && !r.paraCge && r.paradas.length && !destinoDescarregou ? '<p class="ebalerta"><b>Atenção:</b> nenhuma outra parada bipou esta viagem ainda. Ela pode estar em trânsito ou sem descarga iniciada, então ainda não dá para dizer que estes pacotes não chegaram.</p>' : '');
    const dif = !r.outraParada && parada && parada.semDescarga != null && parada.semDescarga !== n ? `<p class="ebinfo">O resumo do JMS mostra ${nf(parada.semDescarga)} e a lista tem ${nf(n)} pedidos diferentes. A base ENC usa os ${nf(n)} da lista. Se a descarga estiver acontecendo, consulte de novo.</p>` : '';
    const por = {}; r.regs.forEach(x => { const k = x.destino || '(sem destino)'; por[k] = (por[k] || 0) + 1; });
    const destinos = Object.entries(por).sort((a, b) => b[1] - a[1]);
    const sacas = new Set(r.regs.map(x => x.saca).filter(Boolean)).size;
    const paradas = r.paradas.map(p => `<button type="button" class="ebparada${p.codigo === r.base ? ' on' : ''}" data-eb="parada" data-c="${esc2(r.codigo)}" data-b="${esc2(p.codigo)}" title="Ver o que falta nesta parada"><b>${esc2(p.nome || p.codigo)}</b><span>${nf(p.pacotes)} bipados</span><span class="${p.semDescarga ? 'f' : ''}">${nf(p.semDescarga || 0)} carregados sem descarga</span>${p.semCarga ? `<span>${nf(p.semCarga)} descarregados sem carga</span>` : ''}</button>`).join('');
    return `<article class="ebc" data-v="${esc2(r.codigo)}">
      <header><div><h3>${esc2(r.codigo)}</h3><small>consultado às ${new Date(r.quando).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</small></div>
        <div class="ebnum ${n ? 'f' : 'ok'}"><b>${nf(n)}</b><span>carregado(s) em ${esc2(nomeParada(r, r.base))}${r.paraCge ? ' para o MG CGE' : ''} e não descarregado(s)</span></div>
        ${n ? `<div class="ebnum"><b>${nf(sacas)}</b><span>saca(s)</span></div><div class="ebnum"><b>${nf(destinos.length)}</b><span>base(s) de entrega</span></div>` : ''}
        <button type="button" class="ebsec" data-eb="repetir" data-c="${esc2(r.codigo)}">Atualizar</button>${fechar}</header>
      ${paradas ? `<div class="ebparadas">${paradas}</div>` : ''}${alerta}${dif}
      ${n ? `<div class="ebacoes"><input type="search" data-eb="filtro" data-c="${esc2(r.codigo)}" value="${esc2(r.filtro)}" placeholder="Filtrar por pedido, saca, base ou cidade" aria-label="Filtrar pacotes">
          <button type="button" class="ebpri" data-eb="enc" data-c="${esc2(r.codigo)}">Baixar base ENC</button><button type="button" class="ebsec" data-eb="detalhe" data-c="${esc2(r.codigo)}">Baixar Excel detalhado</button><button type="button" class="ebsec" data-eb="copiar" data-c="${esc2(r.codigo)}">Copiar pedidos</button></div>
        <div class="ebdest">${destinos.slice(0, 24).map(d => `<button type="button" class="${r.destino === d[0] ? 'on' : ''}" data-eb="destino" data-c="${esc2(r.codigo)}" data-d="${esc2(d[0])}">${esc2(d[0])} <b>${nf(d[1])}</b></button>`).join('')}${destinos.length > 24 ? `<span>+ ${destinos.length - 24} bases (use o filtro)</span>` : ''}</div>
        <div class="ebcorpo">${corpoTabela(r)}</div>` : '<p class="ebok">Tudo o que foi carregado nesta parada foi descarregado.</p>'}
    </article>`;
  }
  function desenhar() {
    el('ebLista').innerHTML = resultados.map(cartao).join('') || '<div class="ebvazio"><b>Digite o ID da viagem e aperte Enter.</b><br>Para viagens com destino ao MG CGE, o sistema mostra o que foi carregado na origem e não foi descarregado aqui, com saca e base de entrega, e já deixa a base ENC pronta.<br>Não sabe o ID? Clique em <b>Listar concluídas com falta</b>.<br><small>Dá para colar vários IDs de uma vez. Somente leitura no JMS.</small></div>';
  }

  async function detalhado(r, L) {
    const wb = new ExcelJS.Workbook(); wb.creator = 'Painel CGE';
    const ws = wb.addWorksheet('Sem descarga', { views: [{ state: 'frozen', ySplit: 3 }] });
    ws.getCell('A1').value = `Viagem ${r.codigo}: carregado em ${nomeParada(r, r.base)} e não descarregado (${nf(L.length)} pacotes)`; ws.getCell('A1').font = { bold: true, size: 13 };
    ws.getCell('A2').value = 'Consultado no JMS em ' + new Date(r.quando).toLocaleString('pt-BR') + (r.destino ? ' · filtrado pela base ' + r.destino : '') + (r.filtro ? ' · filtro "' + r.filtro + '"' : '');
    const cab = ['Pedido', 'Saca', 'Base de entrega', 'Cidade', 'Próxima parada', 'Bipe de carga'];
    ws.getRow(3).values = cab;
    ws.getRow(3).eachCell(c => { c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFC8102E' } }; });
    L.forEach(x => ws.addRow([x.pedido, x.saca, x.destino, x.cidade, x.proxima, x.hora]));
    [22, 22, 24, 22, 20, 20].forEach((w, i) => { ws.getColumn(i + 1).width = w; });
    ws.autoFilter = { from: { row: 3, column: 1 }, to: { row: 3 + L.length, column: cab.length } };
    salvar(`Sem_descarga_${r.codigo}.xlsx`, await wb.xlsx.writeBuffer(), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  }
  function baseEnc(r, L) {
    const ids = L.map(x => x.pedido), tam = Math.max(1, parseInt(el('encTam').value, 10) || 5000), st = EncXlsx.stamp(), ch = EncXlsx.chunks(ids, tam);
    if (ch.length === 1) salvar(EncXlsx.fileName(0, 1, st), EncXlsx.buildXlsx(ch[0]), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    else salvar(st + '.zip', EncXlsx.zip(ch.map((c, i) => [EncXlsx.fileName(i, ch.length, st), EncXlsx.buildXlsx(c)])), 'application/zip');
    el('ebAviso').textContent = `Base ENC gerada: ${nf(ids.length)} pedidos em ${ch.length} arquivo(s).`;
  }
  async function copiar(texto, n) {
    try { await navigator.clipboard.writeText(texto); }
    catch (_) { const t = document.createElement('textarea'); t.value = texto; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove(); }
    el('ebAviso').textContent = `${nf(n)} pedido(s) copiado(s).`;
  }

  el('ebLista').addEventListener('click', e => {
    const b = e.target.closest('button[data-eb]'); if (!b) return;
    const r = resultados.find(x => x.codigo === b.dataset.c); if (!r) return;
    const a = b.dataset.eb;
    if (a === 'fechar') { resultados = resultados.filter(x => x !== r); desenhar(); }
    else if (a === 'repetir') buscar([r.codigo], r.base);
    else if (a === 'parada') { if (b.dataset.b !== r.base) buscar([r.codigo], b.dataset.b); }
    else if (a === 'destino') { r.destino = r.destino === b.dataset.d ? '' : b.dataset.d; r.limite = 200; desenhar(); }
    else if (a === 'mais') { r.limite += 500; b.closest('.ebcorpo').innerHTML = corpoTabela(r); }
    else if (a === 'enc') baseEnc(r, linhasDe(r));
    else if (a === 'detalhe') detalhado(r, linhasDe(r)).catch(x => { el('ebAviso').textContent = 'Não consegui gerar o Excel: ' + x.message; });
    else if (a === 'copiar') { const L = linhasDe(r); copiar(L.map(x => x.pedido).join('\n'), L.length); }
  });
  el('ebLista').addEventListener('input', e => {
    if (e.target.dataset.eb !== 'filtro') return;
    const r = resultados.find(x => x.codigo === e.target.dataset.c); if (!r) return;
    r.filtro = e.target.value.trim(); r.limite = 200; e.target.closest('.ebc').querySelector('.ebcorpo').innerHTML = corpoTabela(r);
  });
  const ir = () => { const ids = lerIds(el('ebId').value); buscar(ids).then(() => { if (ids.length) el('ebId').select(); }); };
  el('ebBuscar').onclick = ir;
  el('ebListar').onclick = listarChegadas;
  const verLinha = e => { const l = e.target.closest('[data-ver]'); if (l) { el('ebId').value = l.dataset.ver; buscar([l.dataset.ver]).then(() => { const c = el('ebLista').querySelector('[data-v="' + l.dataset.ver + '"]'); if (c) c.scrollIntoView({ block: 'start' }); }); } };
  el('ebChegadas').addEventListener('click', verLinha);
  el('ebChegadas').addEventListener('keydown', e => { if (e.key === 'Enter') verLinha(e); });
  { const d = n => new Date(Date.now() - 3 * 3600e3 + n * 864e5).toISOString().slice(0, 10); el('ebDe').value = d(-1); el('ebAte').value = d(0); }
  el('ebId').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); ir(); } });
  el('ebId').addEventListener('paste', () => setTimeout(() => { if (lerIds(el('ebId').value).length) ir(); }, 0));   // colou o ID: já pesquisa

  const modo = m => {
    document.querySelectorAll('[data-modo]').forEach(b => b.classList.toggle('on', b.dataset.modo === m));
    el('ebArea').hidden = m !== 'busca'; el('encPeriodo').hidden = m !== 'periodo';
    if (m === 'busca') el('ebId').focus();
  };
  document.querySelectorAll('[data-modo]').forEach(b => { b.onclick = () => modo(b.dataset.modo); });
  desenhar();
  const veio = lerIds(new URLSearchParams(location.search).get('id') || '');
  modo('busca');
  if (veio.length) { el('ebId').value = veio.join(' '); buscar(veio); }
})();
