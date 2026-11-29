// Mapa (Leaflet local): frota inteira e acompanhamento de uma rota até o destino.
(function (root) {
  const { esc, fmtN, compact, hm, dm, span } = root.U;
  const mb = (style) => `https://api.mapbox.com/styles/v1/mapbox/${style}/tiles/512/{z}/{x}/{y}@2x?access_token=${root.MAPBOX_TOKEN}`;
  const TILES = { light: mb('streets-v12'), dark: mb('dark-v11'), sat: mb('satellite-streets-v12') };
  const ATTR = '&copy; <a href="https://www.mapbox.com/about/maps/" target="_blank" rel="noopener">Mapbox</a> &copy; OpenStreetMap';
  const M = { map: null, tile: null, theme: 'light', sat: false, rings: true, g: {}, onPick: null, ready: false };
  const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim() || '#888';
  const ICON = { DESC: '✅', DESCG: '🔧', PATIO: '🏁', TRANS: '🚚', CARGA: '📦' };

  M.init = function (el, onPick) {
    if (!root.L) return false;
    M.onPick = onPick;
    M.map = L.map(el, { zoomControl: true, preferCanvas: false, attributionControl: true, zoomSnap: 0.25, worldCopyJump: false }).setView([-19.9, -44.1], 6);
    // o mapa acompanha qualquer mudança de tamanho do quadro (ex.: painel lateral aparecendo/sumindo)
    try { new ResizeObserver(() => { if (M.map) M.map.invalidateSize(); }).observe(el); } catch (e) { }
    M.map.attributionControl.setPrefix(false);
    M.g.rings = L.layerGroup().addTo(M.map);
    M.g.trails = L.layerGroup().addTo(M.map);
    M.g.fleet = L.layerGroup().addTo(M.map);
    M.g.focus = L.layerGroup().addTo(M.map);
    M.g.dest = L.layerGroup().addTo(M.map);
    M.setTiles();
    M.ready = true;
    return true;
  };
  M.setTiles = function () {
    if (!M.map) return;
    if (M.tile) M.map.removeLayer(M.tile);
    const url = M.sat ? TILES.sat : M.theme === 'dark' ? TILES.dark : TILES.light;
    M.tile = L.tileLayer(url, { maxZoom: 19, tileSize: 512, zoomOffset: -1, attribution: ATTR }).addTo(M.map);
    M.tile.bringToBack && M.tile.bringToBack();
  };
  M.setTheme = function (t) { M.theme = t; M.setTiles(); };
  M.setSat = function (on) { M.sat = on; M.setTiles(); };
  M.invalidate = function () { if (M.map) setTimeout(() => M.map.invalidateSize(), 60); };

  const pinIcon = (t, sel, label, dim) => {
    const late = t.noPrazo === false ? ' late' : '';
    const stale = t.x && t.x.stale ? ' stale' : '';
    return L.divIcon({
      className: 'pinwrap',
      iconSize: [40, 44], iconAnchor: [20, 18],
      html: `<div class="pin g-${t.grp}${late}${stale}${sel ? ' sel' : ''}${dim ? ' dim' : ''}"><span class="ic">${ICON[t.grp]}</span><b>${label}</b></div>`,
    });
  };

  // Destino (base) + anéis de distância
  M.setDest = function (dst, nome, resumo) {
    M.g.dest.clearLayers(); M.g.rings.clearLayers();
    if (!dst || !M.map) return;
    L.marker([dst.lat, dst.lng], { icon: L.divIcon({ className: 'pinwrap', iconSize: [120, 60], iconAnchor: [60, 40], html: `<div class="destpin"><span class="flag">🏭</span><b>${esc(nome)}</b><small>${resumo}</small></div>` }), zIndexOffset: 2000, interactive: false }).addTo(M.g.dest);
    L.circle([dst.lat, dst.lng], { radius: 2500, color: css('--accent'), weight: 2, fillColor: css('--accent'), fillOpacity: 0.18, interactive: false }).addTo(M.g.dest);
    if (M.rings) [100, 250, 500].forEach((km) => {
      L.circle([dst.lat, dst.lng], { radius: km * 1000, color: css('--muted'), weight: 1, dashArray: '4 6', fill: false, opacity: 0.6, interactive: false }).addTo(M.g.rings);
      const lat = dst.lat + km / 111.0;
      L.marker([lat, dst.lng], { icon: L.divIcon({ className: 'pinwrap', iconSize: [50, 14], iconAnchor: [25, 7], html: `<div class="ringlbl">${km} km</div>` }), interactive: false }).addTo(M.g.rings);
    });
  };
  M.toggleRings = function (on) { M.rings = on; if (on) M.g.rings.addTo(M.map); else M.map.removeLayer(M.g.rings); return M.rings; };

  // Frota: um pino por viagem com posição conhecida
  M.renderFleet = function (trips, selId, dst, dimOthers) {
    M.g.fleet.clearLayers();
    M.fleetPts = []; M.mk = {};
    if (!M.map) return 0;
    let n = 0;
    for (const t of trips) {
      const p = t.x && t.x.pos; if (!p) continue;
      n++;
      M.fleetPts.push([p.lat, p.lng]);
      const sel = t.id === selId;
      const mk = L.marker([p.lat, p.lng], { icon: pinIcon(t, sel, t.vol ? compact(t.vol) : '*', dimOthers && !sel), zIndexOffset: sel ? 3000 : t.noPrazo === false ? 500 : 0, riseOnHover: true });
      const eta = t.x.eta;
      mk.bindTooltip(
        `<b>${esc(t.name)}</b><br><span class="tt-id">${esc(t.id)}</span><br>${t.vol ? fmtN(t.vol) + ' pacotes' + (t.sacas ? ' · ' + fmtN(t.sacas) + ' sacas' : '') : 'sem volume'} · ${esc(t.tipo)}<br>` +
        (eta && !eta.real ? `chega ~<b>${hm(eta.when)}</b> (${t.x.etaMin <= 0 ? 'agora' : 'em ' + span(t.x.etaMin)})<br>` : '') +
        (t.x.where ? `📍 ${esc(t.x.where)}<br>` : '') +
        (t.x.kmLeft != null ? `${fmtN(Math.round(t.x.kmLeft))} km restantes<br>` : '') +
        (p.vel != null ? `${Math.round(p.vel)} km/h` : ''),
        { direction: 'top', offset: [0, -16], className: 'tt' });
      mk.on('click', () => M.onPick && M.onPick(t.id));
      mk.addTo(M.g.fleet);
      M.mk[t.id] = mk;
    }
    return n;
  };
  M.hi = function (id, on) {
    const m = id && M.mk && M.mk[id]; if (!m) return;
    const el = m.getElement && m.getElement(); const pin = el && el.querySelector('.pin');
    if (pin) pin.classList.toggle('hi', !!on);
  };
  // rastros de toda a frota: caminho já feito + linha até o destino
  M.renderTrails = function (trips, dst, on) {
    M.g.trails.clearLayers();
    if (!M.map || !on) return;
    const colors = { TRANS: css('--c-trans'), CARGA: css('--c-carga') };
    for (const t of trips) {
      const p = t.x && t.x.pos; if (!p) continue;
      const tr = root.D.trailOf(t), col = colors[t.grp] || css('--muted');
      if (tr.length > 1) L.polyline(tr.concat([[p.lat, p.lng]]), { color: col, weight: 2.5, opacity: 0.6, interactive: false }).addTo(M.g.trails);
      if (dst && !t.chegou) L.polyline([[p.lat, p.lng], [dst.lat, dst.lng]], { color: css('--c-patio'), weight: 1.5, opacity: 0.28, dashArray: '4 6', interactive: false }).addTo(M.g.trails);
    }
  };
  M.fitFleet = function (dst) {
    if (!M.map) return;
    const pts = (M.fleetPts || []).slice();
    if (dst) pts.push([dst.lat, dst.lng]);
    if (pts.length > 1) M.map.fitBounds(L.latLngBounds(pts), { padding: [50, 50], maxZoom: 9 });
    else if (dst) M.map.setView([dst.lat, dst.lng], 9);
  };

  // Rota em foco
  // ctx: { t, dst, trail:[[lat,lng]], route:[[lat,lng]]|null, noFit }
  M.focus = function (ctx) {
    M.g.focus.clearLayers();
    if (!M.map || !ctx) return;
    const { t, dst } = ctx, x = t.x, bounds = [];
    const acc = css('--accent'), gc = css('--c-trans'), mut = css('--muted');
    const stops = t.stops.filter((s) => isFinite(s.lat) && isFinite(s.lng));
    // corredor planejado (origem → paradas → destino)
    const corr = stops.map((s) => [s.lat, s.lng]);
    if (dst && !stops.some((s) => String(s.code) === String(root.D.S.cfg.baseCode))) corr.push([dst.lat, dst.lng]);
    if (corr.length > 1) L.polyline(corr, { color: mut, weight: 3, dashArray: '2 8', opacity: 0.7, interactive: false }).addTo(M.g.focus);
    corr.forEach((c) => bounds.push(c));
    // caminho percorrido
    const col = gc;
    if (ctx.trail && ctx.trail.length > 1) {
      L.polyline(ctx.trail, { color: '#000', weight: 8, opacity: 0.08, interactive: false }).addTo(M.g.focus);
      L.polyline(ctx.trail, { color: col, weight: 4.5, opacity: 0.95, lineCap: 'round', interactive: false }).addTo(M.g.focus);
      ctx.trail.forEach((c) => bounds.push(c));
    }
    // percurso restante
    const pos = x.pos;
    if (pos && dst) {
      const rem = ctx.route && ctx.route.length > 1 ? ctx.route : [[pos.lat, pos.lng], [dst.lat, dst.lng]];
      L.polyline(rem, { color: css('--c-patio'), weight: 4, dashArray: ctx.route ? '10 8' : '3 9', opacity: 0.9, interactive: false, className: 'route-rem' }).addTo(M.g.focus);
      rem.forEach((c) => bounds.push(c));
    }
    // pontos da Techis (origem/destino/paradas cadastrados na viagem)
    (t.gps && t.gps.pontos || []).forEach((p) => {
      L.marker([p.lat, p.lng], { icon: L.divIcon({ className: 'pinwrap', iconSize: [14, 14], iconAnchor: [7, 7], html: '<div class="tpt"></div>' }), zIndexOffset: 100 })
        .bindTooltip(`Techis${p.nome ? ': ' + esc(p.nome) : ''}`, { direction: 'top', className: 'tt' }).addTo(M.g.focus);
      bounds.push([p.lat, p.lng]);
    });
    // paradas
    const lastIdx = t.last ? t.stops.indexOf(t.last) : -1;
    t.stops.forEach((s, i) => {
      if (!(isFinite(s.lat) && isFinite(s.lng))) return;
      const isBase = String(s.code) === String(root.D.S.cfg.baseCode);
      if (isBase) return; // o destino já tem marcador próprio
      const st = s.aarr || s.adep ? 'done' : i === lastIdx + 1 && t.status === 'EM TRANSITO' ? 'next' : 'pend';
      const real = s.aarr || s.earr;
      L.marker([s.lat, s.lng], { icon: L.divIcon({ className: 'pinwrap', iconSize: [22, 22], iconAnchor: [11, 11], html: `<div class="stp ${st}${s.approx ? ' ap' : ''}">${i === 0 ? 'O' : i}</div>` }), zIndexOffset: 400 })
        .bindTooltip(`<b>${esc(s.name)}</b>${i === 0 ? ' · origem' : ''}<br>Plan. ${root.U.ddhh(s.parr)}${real ? `<br>${s.aarr ? 'Real' : 'Prev.'} ${root.U.ddhh(real)}` : ''}${s.approx ? '<br><i>posição aproximada (pelo nome)</i>' : ''}`, { direction: 'top', className: 'tt' }).addTo(M.g.focus);
    });
    // origem sem parada com coordenada: primeiro sinal
    if (x.origin && x.origin.src === 'primeiro sinal') {
      L.marker([x.origin.lat, x.origin.lng], { icon: L.divIcon({ className: 'pinwrap', iconSize: [22, 22], iconAnchor: [11, 11], html: '<div class="stp done">O</div>' }) })
        .bindTooltip('Primeiro sinal registrado', { direction: 'top', className: 'tt' }).addTo(M.g.focus);
      bounds.push([x.origin.lat, x.origin.lng]);
    }
    // caminhão
    if (pos) {
      L.marker([pos.lat, pos.lng], { icon: pinIcon(t, true, (t.gps && t.gps.placa) || (t.vol ? compact(t.vol) : '*')), zIndexOffset: 5000 }).addTo(M.g.focus);
      bounds.push([pos.lat, pos.lng]);
    }
    if (!ctx.noFit && bounds.length) M.map.fitBounds(L.latLngBounds(bounds), { padding: [60, 60], maxZoom: 11 });
  };
  M.clearFocus = function () { if (M.g.focus) M.g.focus.clearLayers(); };

  root.MAP = M;
})(typeof globalThis !== 'undefined' ? globalThis : this);
