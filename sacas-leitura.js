'use strict';
/* Leitura de UM dia do relatório de Eco Bag (usada pela tela e pelo motor em segundo plano). Somente leitura no JMS.
   Páginas de 1.000 em paralelo; o dia só é considerado completo se fechar com o total do JMS. */
(function (root) {
  const CAMINHO = 'detail/sdploopbagBuildbagDetail', ROTA = 'CirculationBagReport', PAG = 1000;
  async function lerDia(C, token, opcoes, dia, obrig, avisar, comRegistros) {
    const api = new C.RelatorioApi(token, CAMINHO, ROTA, Object.assign({ log() {}, pausa: 0, esperas: [3, 8, 20] }, opcoes));
    const corpo = p => ({ current: p, size: PAG, countryId: '1', startTime: dia + ' 00:00:00', endTime: dia + ' 23:59:59' });
    let melhor = null, unicasAntes = -1;
    for (let volta = 1; volta <= 2; volta++) {
      const um = await api.pagina(corpo(1), 1), total = Number(um.total) || 0, paginas = Math.ceil(total / PAG);
      const regs = (um.records || []).slice(); let prox = 2;
      const trab = async () => { while (prox <= paginas) { const p = prox++; const d = await api.pagina(corpo(p), p); regs.push(...(d.records || [])); if (avisar) avisar(regs.length, total); } };
      await Promise.all([trab(), trab(), trab(), trab()]);
      // chegando saca durante a leitura, uma pode se repetir entre páginas: fica uma só
      const vistas = new Set(), unicos = regs.filter(r => { const k = r.packageCode + '|' + r.scanDateTime; if (vistas.has(k)) return false; vistas.add(k); return true; });
      const monta = l => l.map(r => root.SACAS.linha(r, obrig)).filter(Boolean);
      if (unicos.length >= total) return { total, linhas: monta(unicos), registros: comRegistros ? unicos : undefined };
      // duas leituras com a mesma repetição: o próprio relatório tem linhas repetidas, que contam como na tela do JMS
      if (unicos.length === unicasAntes && regs.length >= total) return { total, linhas: monta(regs), repetidas: regs.length - unicos.length, registros: comRegistros ? regs : undefined };
      unicasAntes = unicos.length;
      melhor = { total, linhas: monta(unicos), incompleto: unicos.length, registros: comRegistros ? unicos : undefined };
    }
    return melhor;
  }
  root.SACASLER = { lerDia, CAMINHO, ROTA };
})(typeof self !== 'undefined' ? self : this);
