// Rastreio Techis (mesma API do painel de frota). Usuário/senha ficam só no chrome.storage deste navegador.
(function (root) {
  const BASE = 'https://portal.techis.com.br/SosFirstWebService/rest';
  let tok = null, tokAt = 0, loginP = null;

  async function jf(url, opts, ms) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms || 30000);
    try {
      const r = await fetch(url, { ...opts, signal: ctl.signal });
      const text = await r.text(); let body; try { body = JSON.parse(text); } catch { body = text; }
      return { ok: r.ok, status: r.status, body };
    } catch (e) { throw new Error(e.name === 'AbortError' ? 'Techis: tempo esgotado' : 'Techis: sem conexão'); }
    finally { clearTimeout(t); }
  }
  async function auth(cred, force) {
    if (!force && tok && Date.now() - tokAt < 23 * 3600e3) return tok;
    if (!cred.user || !cred.pass) throw new Error('Informe usuário e senha da Techis em Ajustes.');
    if (!loginP) loginP = (async () => {
      const r = await jf(BASE + '/autenticacao/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ user: cred.user, password: cred.pass }) }, 45000);
      if (!r.ok) throw new Error('Login na Techis recusado (HTTP ' + r.status + ')');
      tok = String(typeof r.body === 'string' ? r.body : (r.body.token || r.body.authorization || JSON.stringify(r.body))).replace(/^"|"$/g, '');
      tokAt = Date.now(); return tok;
    })().finally(() => { loginP = null; });
    return loginP;
  }
  async function get(cred, p) {
    for (let i = 0; i < 2; i++) {
      const t = await auth(cred, i === 1);
      const r = await jf(BASE + p, { headers: { authorization: t, Accept: 'application/json' } });
      if (r.status === 401 || r.status === 403) continue;
      return r;
    }
    throw new Error('A Techis recusou o token');
  }
  const lista = (r) => (r && r.ok && r.body && Array.isArray(r.body.viagens)) ? r.body.viagens : [];

  // Varre a resposta procurando pontos com latitude/longitude (origem, destino, paradas, trilha).
  const inBR = (la, lo) => isFinite(la) && isFinite(lo) && la > -34 && la < 6 && lo > -74 && lo < -34;
  function geoScan(v) {
    const pontos = [], trilhas = [];
    const ptOf = (o, path) => {
      const la = o.latitude != null ? +o.latitude : o.lat != null ? +o.lat : NaN;
      const lo = o.longitude != null ? +o.longitude : o.lng != null ? +o.lng : o.lon != null ? +o.lon : NaN;
      if (!inBR(la, lo)) return null;
      return { lat: la, lng: lo, nome: o.nome || o.descricao || o.nomeLocal || o.razaoSocial || o.endereco || '', dt: o.data || o.dataHora || o.dataPosicao || null, path };
    };
    (function walk(o, path, d) {
      if (!o || typeof o !== 'object' || d > 6) return;
      if (Array.isArray(o)) {
        const pts = o.map((x) => (x && typeof x === 'object' ? ptOf(x, path) : null)).filter(Boolean);
        if (pts.length >= 3 && pts.length >= o.length * 0.8) { trilhas.push({ path, pts }); return; }
        if (pts.length) { pontos.push(...pts); return; }
        o.forEach((x, i) => walk(x, path + '[' + i + ']', d + 1));
        return;
      }
      if (path && !/posicaoAtualVeiculo/.test(path)) { const p = ptOf(o, path); if (p) pontos.push(p); }
      for (const k of Object.keys(o)) if (k !== 'posicaoAtualVeiculo') walk(o[k], path + '.' + k, d + 1);
    })(v, '', 0);
    // remove duplicados exatos
    const seen = new Set();
    const uniq = pontos.filter((p) => { const k = p.lat.toFixed(5) + ',' + p.lng.toFixed(5); return seen.has(k) ? false : seen.add(k); });
    const tr = trilhas.sort((a, b) => b.pts.length - a.pts.length)[0];
    return { pontos: uniq.slice(0, 60), trilha: tr ? tr.pts.slice(-1500) : [] };
  }

  // só o que a conferência "rastreamento x Techis" usa: situação, rota, placas e horários das paradas (nada de pessoas)
  const marcos = (v) => ({
    status: (v.status && v.status.descricao) || '', rota: (v.rota && v.rota.nomeRota) || '', destino: v.dataChegadaNoDestino || '', inicio: v.dataInicio || '',
    placas: [v.veiculo && v.veiculo.placaVeiculo, v.carreta && v.carreta.placaVeiculo].filter(Boolean),
    cps: (Array.isArray(v.checkpointsExecutados) ? v.checkpointsExecutados : []).map((p) => ({ t: p.tipo || '', l: p.local || '', c: p.chegadaExecutada || '', s: p.saidaExecutada || '' })),
  });
  function parse(v) {
    const p = v.posicaoAtualVeiculo || {}, lat = +p.latitude, lng = +p.longitude;
    const ok = p.latitude != null && isFinite(lat) && isFinite(lng) && !(lat === 0 && lng === 0);
    return {
      ok, lat, lng,
      vel: p.velocidade != null ? +p.velocidade : null,
      ign: p.stIgnicao != null ? p.stIgnicao : null,
      dt: p.data || null,
      local: p.endereco || [p.rua, p.municipio, p.uf].filter(Boolean).join(', '),
      placa: v.veiculo && v.veiculo.placaVeiculo || null,
      motorista: v.motorista && v.motorista.nomeMotorista || null,
      status: v.status && v.status.descricao || null,
      km: v.distanciaRestanteEmKM != null && isFinite(+v.distanciaRestanteEmKM) ? +v.distanciaRestanteEmKM : null,
      eta: v.previsaoDeChegadaCalculada || null,
      ...geoScan(v),
    };
  }
  // Procura a viagem pelo número (shipmentNo) e, se não achar, pelo nome da rota.
  async function viagem(cred, trip) {
    const ids = [trip.id, trip.name].filter(Boolean);
    for (const id of ids) {
      for (const path of ['/v1/viagens/', '/v1/viagens/sm/']) {
        const l = lista(await get(cred, path + encodeURIComponent(id)));
        if (l.length) return { ...parse(l[0]), registros: l.map(marcos), via: id };
      }
    }
    return { erro: 'viagem não encontrada na Techis' };
  }
  // Consulta em paralelo limitado; chama onUpdate a cada resposta.
  async function sync(cred, trips, onUpdate, par) {
    const fila = trips.slice(); let n = 0;
    await auth(cred, true); // falha cedo (credencial errada) com mensagem clara
    async function w() {
      while (fila.length) {
        const t = fila.shift();
        try { t.gps = await viagem(cred, t); } catch (e) { t.gps = { erro: e.message }; }
        n++; onUpdate && onUpdate(n, trips.length);
      }
    }
    await Promise.all(Array.from({ length: par || 4 }, w));
  }
  // Credenciais padrão embutidas (podem ser trocadas em Ajustes; o valor salvo no navegador tem prioridade).
  root.TECHIS_DEFAULT = { user: 'getuliopereira.MG', pass: 'smart2025' };
  root.TECHIS = { sync, viagem, auth, parse };
})(typeof window !== 'undefined' ? window : globalThis);
