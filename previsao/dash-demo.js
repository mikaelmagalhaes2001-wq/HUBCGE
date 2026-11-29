// Modo demonstração (?demo=1): gera viagens, posições e trilhas fictícias para visualizar o painel sem JMS/Techis.
(function (root) {
  const { p2, wallStr, kmReta } = root.U;
  const CIDADES = [
    ['SP SAO PAULO', -23.55, -46.63], ['SP CAMPINAS', -22.91, -47.06], ['RJ RIO DE JANEIRO', -22.9, -43.17], ['ES VITORIA', -20.32, -40.34],
    ['MG UBERLANDIA', -18.92, -48.28], ['MG JUIZ DE FORA', -21.76, -43.35], ['GO GOIANIA', -16.68, -49.25], ['DF BRASILIA', -15.79, -47.88],
    ['BA SALVADOR', -12.97, -38.5], ['PR CURITIBA', -25.43, -49.27], ['MG MONTES CLAROS', -16.73, -43.86], ['SP RIBEIRAO PRETO', -21.17, -47.81],
    ['MG VARGINHA', -21.55, -45.43], ['MG GOVERNADOR VALADARES', -18.85, -41.95],
  ];
  const PLACAS = 'ABC1D23 FGH4J56 KLM7N89 OPQ2R34 STU5V67 WXY8Z90 BRA2E19 QRS3T45'.split(' ');
  const MOTOR = ['Carlos Souza', 'João Pereira', 'Marcos Lima', 'Ricardo Alves', 'Paulo Ramos', 'André Costa', 'Fábio Dias', 'Sérgio Rocha'];
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const wall = (ms) => wallStr(new Date(ms));

  function items(S) {
    seed = 7;
    const [y, m, d] = S.day.split('-').map(Number);
    const day0 = Date.UTC(y, m - 1, d);
    S.demoBase = new Date(day0 + (14 * 60 + 20) * 60000);
    S.demoT0 = Date.now();
    const now = S.demoBase.getTime();
    const dst = { lat: -19.9167, lng: -44.087 };
    const out = [];
    S.gpsCache = {}; S.trails = {};
    const W = [1, 1, 1, 1, 2, 3, 4, 5, 6, 6, 6, 5, 5, 5, 6, 7, 7, 6, 6, 5, 4, 3, 2, 1];
    let k = 0;
    for (let h = 0; h < 24; h++) {
      const cnt = Math.round(W[h] * 0.7);
      for (let j = 0; j < cnt; j++) {
        k++;
        const c = CIDADES[Math.floor(rnd() * CIDADES.length)];
        const reta = kmReta(c[1], c[2], dst.lat, dst.lng), km = reta * 1.25, travel = Math.max(90, (km / 64) * 60);
        const parrMs = day0 + (h * 60 + Math.floor(rnd() * 60)) * 60000;
        const pdepMs = parrMs - travel * 60000;
        const jitter = (rnd() < 0.34 ? 20 + rnd() * 120 : rnd() * 12 - 4) * 60000;
        const carreta = rnd() < 0.7;
        const volume = Math.round(carreta ? 900 + rnd() * 3300 : 300 + rnd() * 1100);
        const id = 'ST' + String(2611070000 + k * 17);
        const origin = c[0];
        const it = { id, name: `${origin}-MG CGE`, origin, vclass: carreta ? (rnd() < 0.5 ? 'CARRETA' : 'CAVALO') : 'TRUCK', group: carreta ? 'CARRETA' : 'TRUCK', jtype: rnd() < 0.15 ? 4 : 2, qtd: volume, sacas: Math.max(1, Math.round(volume / (14 + rnd() * 10))), arrival: wall(parrMs), state: 2, unlock: null, lock: null, pdep: wall(pdepMs), adep: null, aarr: null, earr: null, lim: wall(parrMs + 90 * 60000), stops: [] };
        const adepMs = pdepMs + (rnd() < 0.3 ? 15 + rnd() * 60 : rnd() * 10 - 3) * 60000;
        const earrMs = parrMs + jitter;
        // paradas
        const mids = [0.38, 0.7].map((f, i) => {
          const la = c[1] + (dst.lat - c[1]) * f + Math.sin(f * 7 + k) * 0.25, lo = c[2] + (dst.lng - c[2]) * f + Math.cos(f * 5 + k) * 0.25;
          return { name: `HUB ${i + 1} ${origin.slice(3, 9)}`, code: String(80000 + i + k), lat: la, lng: lo, f };
        });
        const mkStops = (arrived) => [{ name: origin, code: String(70000 + k), lat: c[1], lng: c[2], f: 0 }, ...mids, { name: 'MG CGE', code: '53102', lat: dst.lat, lng: dst.lng, f: 1 }].map((s, i, arr) => {
          const planArr = pdepMs + travel * 60000 * s.f;
          const real = adepMs + (earrMs - adepMs) * s.f;
          const past = arrived || (it.adep && real < now && i < arr.length - 1);
          return { name: s.name, code: s.code, lat: s.lat, lng: s.lng, parr: wall(i === 0 ? pdepMs : planArr), earr: i === 0 ? null : wall(real), aarr: past && i > 0 ? wall(real) : null, pdep: wall(planArr + 5 * 60000), adep: past ? wall(real + 5 * 60000) : null, lim: null, unlock: null };
        });
        if (parrMs + jitter < now - 25 * 60000 && true) {
          // chegou
          it.adep = wall(adepMs); it.lock = wall(pdepMs - 20 * 60000); it.aarr = wall(earrMs); it.stops = mkStops(true);
          if (earrMs < now - 55 * 60000 || rnd() < 0.3) { it.state = 4; it.unlock = wall(earrMs + 35 * 60000); }
        } else if (adepMs < now - 5 * 60000) {
          it.adep = wall(adepMs); it.lock = wall(pdepMs - 20 * 60000); it.earr = wall(Math.max(earrMs, now + 8 * 60000)); it.stops = mkStops(false);
          // posição
          const f = Math.max(0.03, Math.min(0.97, (now - adepMs) / Math.max(1, Math.max(earrMs, now + 8 * 60000) - adepMs)));
          const curve = (u) => [c[1] + (dst.lat - c[1]) * u + Math.sin(u * Math.PI) * 0.18 * (k % 2 ? 1 : -1), c[2] + (dst.lng - c[2]) * u + Math.sin(u * Math.PI) * 0.12];
          const [la, lo] = curve(f);
          const trilha = []; for (let u = 0; u <= f; u += 0.012) { const q = curve(u); trilha.push({ lat: q[0], lng: q[1], dt: null }); }
          const g = { ok: true, lat: la, lng: lo, vel: rnd() < 0.1 ? 0 : 58 + Math.round(rnd() * 26), ign: 1, dt: wall(now - Math.round(rnd() * 6) * 60000), local: 'BR-381, km ' + Math.round(100 + rnd() * 400), placa: PLACAS[k % PLACAS.length], motorista: MOTOR[k % MOTOR.length], status: 'Em viagem', km: Math.round(km * (1 - f)), eta: wall(Math.max(earrMs, now + 8 * 60000)).replace(' ', 'T'), pontos: [], trilha: k % 2 ? trilha : [] };
          S.gpsCache[id] = g;
          if (!(k % 2)) S.trails[id] = trilha.map((p, i) => [now - (trilha.length - i) * 4 * 60000, p.lat, p.lng]);
        } else if (pdepMs < now + 70 * 60000) {
          it.lock = rnd() < 0.6 ? wall(now - 10 * 60000) : null; it.stops = mkStops(false);
          if (rnd() < 0.3) it.qtd = 0;
          if (it.lock || it.qtd) S.gpsCache[id] = { ok: true, lat: c[1] + 0.02, lng: c[2] + 0.02, vel: 0, ign: 0, dt: wall(now - 4 * 60000), local: origin, placa: PLACAS[k % PLACAS.length], motorista: MOTOR[k % MOTOR.length], km: Math.round(km), eta: null, pontos: [], trilha: [] };
        } else { it.qtd = rnd() < 0.5 ? 0 : volume; if (!it.qtd) it.sacas = 0; it.stops = mkStops(false); }
        it.carrier = ['TRANSPORTES ALFA LTDA', 'RODOVIARIO BETA', 'LOGISTICA GAMA', 'EXPRESSO DELTA'][k % 4];
        it.plate = 'DMO' + (1000 + k * 7); it.driver = MOTOR[k % MOTOR.length]; it.axle = carreta ? 3 : 2;
        out.push(it);
      }
    }
    // casos para o painel inteligente: concluída sem deslacre, possível duplicidade e placa repetida
    const conc = out.find((x) => x.aarr && !x.unlock && x.state !== 4);
    if (conc) conc.state = 4;
    const alvo = out.find((x) => x.adep && !x.aarr && x.qtd > 0);
    if (alvo) { const dup = JSON.parse(JSON.stringify(alvo)); dup.id = alvo.id.slice(0, -1) + '9'; out.push(dup); const outro = out.find((x) => x.adep && !x.aarr && x !== alvo && x !== dup); if (outro) outro.plate = alvo.plate; }
    // eventos do JMS (lacre, saída, deslacre, bipes) para o módulo Falha operacional; alguns casos com falha de propósito
    const base = '53102';
    out.forEach((x, i) => {
      const sc = x.stops && x.stops[0] ? x.stops[0].code : '70000', ev = [];
      if (x.lock) ev.push({ t: 3, d: x.lock, c: sc, u: 'LACRADOR ' + (i % 5 + 1) });
      if (x.adep) ev.push({ t: 5, d: x.adep, c: sc, u: 'PONTO ' + (i % 4 + 1) });
      if (x.unlock) ev.push({ t: 4, d: x.unlock, c: base, u: 'EQUIPAMENTOCGE' });
      x.startCode = sc; x.ev = ev;
      if (x.qtd) x.scanC = { n: x.qtd, sacas: x.sacas || 0, ini: x.lock ? x.lock.replace(/\d\d:\d\d:/, (m) => m) : null, fim: x.lock || null, min: 60, pend: x.aarr ? Math.round(x.qtd * 0.02) : 0 };
      if (x.qtd) x.legC = { n: x.qtd, sacas: x.sacas || 0, ini: x.lock || null, fim: x.lock || null, min: 60, pend: i % 4 === 0 ? Math.round(x.qtd * 0.06) : i % 3 === 0 ? Math.round(x.qtd * 0.3) : 0 };
      if (x.aarr && x.unlock) { const u = new Date(x.unlock.replace(' ', 'T') + 'Z'), f = new Date(u.getTime() + (30 + (i % 7) * 25) * 60000); x.scanD = { n: Math.round(x.qtd * (1 - x.legC.pend / Math.max(1, x.qtd))), sacas: x.sacas || 0, ini: x.unlock, fim: f.toISOString().slice(0, 19).replace('T', ' '), min: 80, pend: 0, semCarga: 0 }; }
    });
    const chegou = out.filter((x) => x.aarr && x.adep);
    if (chegou[1]) { chegou[1].aarr = chegou[1].lock; chegou[1].ev.push({ t: 2, d: chegou[1].lock, c: base, u: 'EQUIPAMENTOCGE' }); }
    if (chegou[2]) { chegou[2].unlock = chegou[2].lock; chegou[2].ev = chegou[2].ev.filter((e) => e.t !== 4).concat([{ t: 4, d: chegou[2].lock, c: base, u: 'EQUIPAMENTOCGE' }]); }
    if (chegou[3]) { chegou[3].ev.push({ t: 5, d: chegou[3].adep.replace(/ (\d\d):/, (m, h) => ' ' + String((+h + 2) % 24).padStart(2, '0') + ':'), c: chegou[3].startCode, u: 'PONTO 9' }); }
    return out;
  }
  root.DEMO = { items };
})(typeof globalThis !== 'undefined' ? globalThis : this);
