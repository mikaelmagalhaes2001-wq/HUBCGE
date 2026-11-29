'use strict';
/* BACKLOG EM SEGUNDO PLANO. Roda dentro do motor do piso e usa os MESMOS bipes (descarga, carga e o que cada veículo trouxe), sem reler o JMS.
   A única consulta a mais é o horário de processamento de cada pacote (esteira e "inserida em lote"). Só existe com ?motor=1. */
(function () {
  if (!window.__MOTOR) return;
  const TURNOS_PADRAO = [{ nome: 'T1', inicio: '06:00' }, { nome: 'T2', inicio: '14:00' }, { nome: 'T3', inicio: '22:00' }];
  const TOL = 20 * 60000; // quem já foi conferido como "sem processamento" só é consultado de novo depois de 20 min
  const proc = new Map();
  let rodando = false, pedidoDeNovo = false, base = '';
  const B = () => window.BKLG, PX = () => window.PISOX;
  const parar = e => e instanceof C.TokenInvalido || e instanceof C.Cancelado;

  async function situacao(o) { try { await chrome.storage.local.set({ backlogStatus: Object.assign({ vivo: Date.now() }, o) }); } catch (_) {} }
  async function config() {
    let c = null; try { c = (await chrome.storage.local.get(['backlogCfg'])).backlogCfg; } catch (_) {}
    const turnos = c && c.turnos && c.turnos.length >= 2 ? c.turnos : TURNOS_PADRAO;
    return { turnos, n: Number(c && c.n) || 3 };
  }
  // veículos com destino na base que chegaram: é o que alimenta a fila de recebimento
  function chegadas(U) {
    const m = new Map();
    U.meta.forEach((v, k) => { if (k.charAt(0) === 'E' && v.destinoBase && v.chegadaVeiculo != null) m.set(k.slice(1), { chegouEm: v.chegadaVeiculo, destinoBase: true, linha: v.linha || '', origem: v.origemNome || '' }); });
    return m;
  }

  async function rodar() {
    const U = window.PISOUI.estado;
    if (rodando) { pedidoDeNovo = true; return; }
    if (!U.P || !U.lidoAte) return;
    rodando = true;
    const t = U.lidoAte, falhas = (U.falhasDaLeitura || []).slice(), ctrl = new AbortController(), limite = setTimeout(() => ctrl.abort(), 20 * 60000);
    try {
      if (base !== U.base) { proc.clear(); base = U.base; }
      const cfg = await config(), P = U.P, cheg = chegadas(U);
      const publicarFoto = async completo => {
        const r = B().montar(P, proc, cheg, { turnos: cfg.turnos, n: cfg.n, t, tol: TOL, falhas, completo });
        r.salvoEm = Date.now(); r.janelaDias = U.dias;
        await chrome.storage.local.set({ backlogFoto: r });
      };
      const marcos = B().instantesDe(cfg.turnos, t, cfg.n);
      const lista = B().candidatos(P, proc, marcos, TOL);
      const op = { signal: ctrl.signal, fetch: window.fetchJms, log() {}, pausa: 0, esperas: [5] };
      let ultima = Date.now(), n = 0, errosEsteira = 0;
      const talvez = async () => { if (Date.now() - ultima > 90000) { ultima = Date.now(); await publicarFoto(false); } };
      await situacao({ rodando: true, msg: 'conferindo o processamento de ' + lista.length.toLocaleString('pt-BR') + ' pacotes', prog: 0 });
      const blocos = []; for (let i = 0; i < lista.length; i += 500) blocos.push(lista.slice(i, i + 500));
      const resto = [];
      await pool(blocos, 3, async l => {
        let sobra = l;
        if (errosEsteira < 3) try { sobra = B().aplicarEsteira(P, proc, l, await new C.EsteiraApi(token0(), { ...op, esperas: [3] }).lote(l), agoraParede()); }
        catch (e) { if (parar(e)) throw e; if (++errosEsteira === 3) falhas.push('esteira: ' + e.message); }
        for (const b of sobra) resto.push(b);
        n += l.length; await situacao({ rodando: true, msg: 'processamento pela esteira', prog: 0.5 * n / Math.max(1, lista.length) });
      });
      const lotes = []; for (let i = 0; i < resto.length; i += 200) lotes.push(resto.slice(i, i + 200));
      n = 0; const dias = (U.dias || 3) + 2;
      await pool(lotes, 6, async l => {
        try {
          const api = new C.ScanApi(token0(), { ...op, janelaDias: dias, tipoBipe: '建包扫描' }), quando = agoraParede(), regs = await api.lote(l);
          if (api.total != null && regs.length < Number(api.total)) throw new Error('resposta incompleta');
          B().aplicarHistorico(P, proc, l, regs, quando);
        } catch (e) { if (parar(e)) throw e; falhas.push('inserida em lote: ' + e.message); }
        n += l.length; await situacao({ rodando: true, msg: 'conferindo no histórico', prog: 0.5 + 0.5 * n / Math.max(1, resto.length) }); await talvez();
      });
      await publicarFoto(true);
      await situacao({ rodando: false, msg: '', prog: 1, falhas: falhas.length });
    } catch (e) {
      await situacao({ rodando: false, msg: '', erro: e instanceof C.Cancelado ? 'a conferência passou de 20 min e foi interrompida' : String(e.message || e), prog: 0 });
    } finally {
      clearTimeout(limite); rodando = false;
      if (pedidoDeNovo) { pedidoDeNovo = false; setTimeout(rodar, 1000); }
    }
  }
  window.BacklogMotor = { rodar, ocupado: () => rodando };
})();
