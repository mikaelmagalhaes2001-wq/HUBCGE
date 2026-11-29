'use strict';
/* Busca direta do "Sem bipe no recebimento" no JMS (sem colar números de remessa).
   Usa o relatório "Varredura Perdida de Chegada e Partida do Centro" > Detalhes (center_missscan_next_detail) com a data-alvo escolhida,
   mantém só os NÃO BIPADOS NO RECEBIMENTO (têm carregamento, sem bipe de descarga) e entrega as colunas A–T como "base FBR" ao painel.
   Depois é o mesmo fluxo de sempre ("Gerar relatório" preenche U:AG e exporta o FBR). Depende de painel.js (globais: token, baseRows, ctrl, log...). */
(function () {
  const PATH_REC = '/businessindicator/bigdataReport/detail/center_missscan_next_detail';
  const URL_REC = 'https://jmsbr.jtjms-br.com/app/businessIndicatorIndex/BuildSideLeakageNewNew?title=Relat%C3%B3rio%20de%20Varredura%20Perdida%20de%20Chegada%20e%20Partida%20do%20Centro%20novo&moduleCode=&fineUrl=';
  const dorme = ms => new Promise(r => setTimeout(r, ms));
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const ontem = () => { const d = new Date(); return iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1)); };
  const aprendidoRec = async () => { const { aprendidos: a = {} } = await chrome.storage.session.get('aprendidos'); return a[PATH_REC]; };

  // Garante que o background já viu os cabeçalhos que o site manda nesta consulta; se não, abre a tela e aciona Detalhes > Consultar.
  async function garantirCabecalhos() {
    if (await aprendidoRec()) return;
    log('Cabeçalhos do relatório ainda não vistos: acionando a tela do relatório no JMS...');
    const tabs = await chrome.tabs.query({ url: 'https://jmsbr.jtjms-br.com/*' });
    let tab = tabs.find(t => /BuildSideLeakageNewNew/i.test(t.url || '')), abriu = false;
    if (!tab) {
      tab = await chrome.tabs.create({ url: URL_REC, active: false }); abriu = true;
      for (let i = 0; i < 60; i++) { const t = await chrome.tabs.get(tab.id); if (t.status === 'complete') break; await dorme(500); }
      await dorme(6000);
    }
    const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: async () => {
      const vis = el => !!(el && el.offsetParent !== null && el.getClientRects().length); const sl = ms => new Promise(r => setTimeout(r, ms));
      let det = null; for (const el of document.querySelectorAll('div, span, a, li')) if ((el.textContent || '').trim() === 'Detalhes' && vis(el)) { det = el; break; }
      if (det) { det.click(); await sl(700); }
      let btn = null; for (const b of document.querySelectorAll('button')) if ((b.textContent || '').trim() === 'Consultar' && vis(b)) { btn = b; break; }
      if (!btn) return { ok: false, det: !!det }; btn.click(); return { ok: true, det: !!det };
    } }).catch(e => [{ result: { ok: false, erro: String(e) } }]);
    const r = (res && res.result) || {};
    if (!r.ok) log(`Não achei o botão Consultar (aba Detalhes: ${r.det ? 'ok' : 'não encontrada'}${r.erro ? '; ' + r.erro : ''}). Abra o relatório no JMS, aba Detalhes, e clique em Consultar uma vez.`);
    for (let i = 0; i < 40; i++) { await dorme(500); if (await aprendidoRec()) break; }
    if (abriu) { try { await chrome.tabs.remove(tab.id); } catch (_) {} }
    log((await aprendidoRec()) ? 'Cabeçalhos do relatório capturados.' : 'Não consegui capturar os cabeçalhos do site; vou tentar com os padrões.');
  }

  // Busca no JMS e carrega como "base FBR". Retorna true se carregou.
  async function buscar() {
    await lerToken(); lerCfgUI();
    if (!token) { alert('Sem token. Abra o JMS (e navegue em alguma tela) e clique em Atualizar.'); return false; }
    const dia = $('recData').value;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) { alert('Informe a data-alvo.'); return false; }
    try { await chrome.runtime.sendMessage({ tipo: 'regras' }); } catch (_) {}
    ctrl = new AbortController(); $('recBuscar').disabled = true; $('recBuscarGerar').disabled = true; $('gerar').disabled = true; $('cancelar').disabled = false; $('log').textContent = '';
    progresso(0.02, 'Buscando sem bipe no recebimento no JMS...');
    try {
      await garantirCabecalhos();
      const ap = await aprendidoRec();
      const api = new Core.RecebimentoApi(token, { aprendidos: { recebimento: ap }, signal: ctrl.signal, fetch: fetchJms, log, ini: dia + ' 00:00:00', fim: dia + ' 23:59:59', centro: cfg.cge });
      const { regs, coleta } = await api.dia(dia);
      const nao = regs.filter(Core.semBipeRecebimento);
      log(`${regs.length} de ${coleta.total} linhas do relatório de ${dia}: ${coleta.rec} sem bipe no recebimento; ${coleta.exp} sem bipe na expedição (ficam de fora: são do módulo Expedição).`);
      log(coleta.confere === true ? `Conferido com o total oficial do JMS: recebimento ${coleta.oficial.rec}, expedição ${coleta.oficial.exp}.`
        : coleta.confere === false ? `ATENÇÃO: não bateu com o total oficial do JMS (recebimento ${coleta.oficial.rec}, expedição ${coleta.oficial.exp}). Busque de novo.` : 'O total oficial do JMS não respondeu: coleta sem conferência.');
      const m = Core.baseFbrDeRegistros(nao);
      window.coletaRec = { ...coleta, base: m };
      if (!m.size) { status('Nenhum sem bipe no recebimento nessa data.'); baseRows = null; return false; }
      baseRows = m; $('baseInfo').textContent = `JMS · ${dia}: ${m.size} sem bipe no recebimento (colunas A–T do relatório).`;
      $('remessas').disabled = true; $('qtd').textContent = m.size + ' remessas (do JMS)';
      progresso(1, `${m.size} remessas carregadas do JMS. Clique em “Gerar relatório” (ou use “Buscar e gerar”).`);
      return true;
    } catch (e) {
      if (e instanceof Core.Cancelado) { status('Cancelado pelo usuário.'); log('Busca cancelada.'); }
      else if (e instanceof Core.TokenInvalido) { status('Token inválido ou expirado.', true); log('Token recusado: ' + e.message); alert('O JMS recusou o token.\nMotivo: ' + e.message + '\n\nRecarregue (F5) a aba do JMS, clique em Atualizar aqui e tente de novo.'); }
      else { status('Erro na busca.', true); log('ERRO: ' + e.message); alert(e.message); }
      return false;
    } finally { $('recBuscar').disabled = false; $('recBuscarGerar').disabled = false; $('gerar').disabled = false; $('cancelar').disabled = true; ctrl = null; }
  }

  $('recData').value = ontem();
  $('recBuscar').onclick = buscar;
  $('recBuscarGerar').onclick = async () => { if (await buscar()) $('gerar').click(); };
})();
