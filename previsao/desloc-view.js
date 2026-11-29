// Visão "dashboard para print" dos deslocamentos por turno (HC digitado na própria tela; não gera arquivo).
(function (root) {
  const D = () => root.DESLOC;
  const fmt = (n) => Number(n || 0).toLocaleString('pt-BR');
  const f1 = (n) => Number(n || 0).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const TURNOS = ['T1', 'T2', 'T3'], SITS = ['DESCARREGADO', 'DESCARREGANDO', 'NO PATIO', 'EM TRANSITO', 'AINDA NA ORIGEM', 'SEM BIPE'];
  const COR = { T1: '#2563eb', T2: '#e8930c', T3: '#7c4dff', 'SEM BIPE': '#dc2626', DESCARREGADO: '#15a05a',DESCARREGANDO: '#0d9488', 'NO PATIO': '#3b82f6', 'EM TRANSITO': '#d97706', 'AINDA NA ORIGEM': '#9aa4b2' };
  const HCK = 'desloc_hc';
  const lerHC = () => { try { return JSON.parse(localStorage.getItem(HCK)) || {}; } catch (e) { return {}; } };

  function resumir(rows, day) {
    const { turnoDe, diaOp, INI } = D();
    const [y, m, d] = day.split('-').map(Number), D0 = Math.floor(Date.UTC(y, m - 1, d) / 86400000);
    const r = { prev: 0, concl: 0, semP: 0, T: { T1: 0, T2: 0, T3: 0 }, NV: { T1: 0, T2: 0, T3: 0 }, SM: {}, n: rows.length };
    SITS.forEach((s) => { r.SM[s] = { T1: 0, T2: 0, T3: 0 }; });
    for (const x of rows) {
      const v = typeof x.qtd === 'number' ? x.qtd : 0, arr = x.refDia || x.when || null;
      const sit = x.sit === 'DESCARREGADO' ? 'DESCARREGADO' : x.sit === 'DESCARREGANDO' ? 'DESCARREGANDO' : x.sit ? 'NO PATIO' : x.sitTexto === 'EM TRANSITO' ? 'EM TRANSITO' : 'AINDA NA ORIGEM';
      const sb = x.semBipe || 0; // encerrada com diferença: só o que tem bipe conta como descarregado
      r.prev += v; if (sit === 'DESCARREGADO') r.concl += v - sb;
      if (!arr) { r.semP += v; continue; }
      if (!x.noDia && diaOp(arr) !== D0) continue;
      const t = turnoDe(arr, INI); r.T[t] += v; r.NV[t]++; r.SM[sit][t] += v - sb; r.SM['SEM BIPE'][t] += sb;
    }
    r.rec = r.T.T1 + r.T.T2 + r.T.T3;
    r.descDia = r.SM.DESCARREGADO.T1 + r.SM.DESCARREGADO.T2 + r.SM.DESCARREGADO.T3;
    r.pend = r.prev - r.concl; // pendência de descarga = previsto - concluídos (mesma conta da Planilha1)
    return r;
  }

  function barras(vals, cores, alt) {
    const mx = Math.max(1, ...vals.map((v) => v.v)), W = 100 / vals.length;
    return `<div class="dvb" style="height:${alt || 150}px">${vals.map((v, i) => `<div class="dvc" style="width:${W}%"><b>${v.txt}</b><i style="height:${Math.max(2, (v.v / mx) * (alt || 150) * 0.72)}px;background:${cores[i]}"></i><span>${v.l}</span></div>`).join('')}</div>`;
  }

  function html(res, hc, day, quando) {
    const ddmm = day.split('-').reverse().join('/');
    const pes = TURNOS.reduce((a, t) => a + (Number(hc[t]) || 0), 0);
    const ef = (t) => (Number(hc[t]) > 0 ? res.T[t] / Number(hc[t]) : null);
    const efG = pes > 0 ? res.rec / pes : null;
    const cards = [['Previsto', fmt(res.prev), 'volume da lista', '#e8930c'], ['Concluídos até agora', fmt(res.concl), `às ${quando}`, '#15a05a'], ['Pendência de descarga', fmt(res.pend), `de ${fmt(res.prev)} previstos (${res.prev ? Math.round((res.pend / res.prev) * 100) : 0}%)`, '#dc2626'], ['Pessoas (HC)', fmt(pes), 'digite abaixo', '#7c4dff'], ['Eficiência', efG == null ? '—' : f1(efG), 'volume do dia ÷ pessoas', '#0ea5e9']];
    const tr = TURNOS.map((t) => `<tr><td><i class="dvd" style="background:${COR[t]}"></i><b>${t}</b></td><td><input class="dvhc" data-t="${t}" type="number" min="0" inputmode="numeric" value="${hc[t] != null && hc[t] !== '' ? hc[t] : ''}" placeholder="HC"></td><td>${fmt(res.T[t])}</td><td>${fmt(res.NV[t])}</td><td>${res.rec ? Math.round((res.T[t] / res.rec) * 100) : 0}%</td><td class="ef">${ef(t) == null ? '—' : f1(ef(t))}</td></tr>`).join('');
    const empil = TURNOS.map((t) => { const tot = SITS.reduce((a, s) => a + res.SM[s][t], 0) || 1; return `<div class="dvs"><span>${t}</span><div>${SITS.map((s) => (res.SM[s][t] ? `<i style="width:${(res.SM[s][t] / tot) * 100}%;background:${COR[s]}" title="${s}: ${fmt(res.SM[s][t])}"></i>` : '')).join('')}</div><em>${fmt(SITS.reduce((a, s) => a + res.SM[s][t], 0))}</em></div>`; }).join('');
    return `<style>
.dv{font-family:Segoe UI,Calibri,Arial,sans-serif;background:#0f1722;color:#e8edf3;border-radius:14px;padding:22px 26px;width:1100px;max-width:96vw}
.dv h2{margin:0;font-size:22px}.dv small{color:#9aa7b6}.dv .top{display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:16px}
.dv .cards{display:grid;grid-template-columns:repeat(5,1fr);gap:12px;margin-bottom:16px}.dv .cd{background:#182231;border-radius:10px;padding:12px 14px;border-top:4px solid var(--c)}
.dv .cd small{display:block;text-transform:uppercase;font-size:11px;letter-spacing:.4px}.dv .cd b{display:block;font-size:30px;margin:4px 0}.dv .cd em{font-style:normal;color:#9aa7b6;font-size:12px}
.dv .grid{display:grid;grid-template-columns:1.25fr 1fr;gap:14px}.dv .bx{background:#182231;border-radius:10px;padding:14px 16px}.dv .bx h3{margin:0 0 10px;font-size:14px;color:#c6d0dc}
.dv table{width:100%;border-collapse:collapse;font-size:14px}.dv th{color:#9aa7b6;font-weight:600;text-align:center;font-size:12px;padding:4px}.dv td{color:#e8edf3;text-align:center;padding:7px 4px;border-top:1px solid #243247}.dv td:first-child{text-align:left}
.dv .dvd{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:6px}.dv .ef{font-weight:700;color:#4ade80;font-size:16px}
.dv .dvhc{width:70px;background:#fff7c2;border:0;border-radius:6px;padding:5px;text-align:center;font-weight:700;color:#222}
.dv .dvb{display:flex;align-items:flex-end}.dv .dvc{display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%}.dv .dvc i{width:46%;border-radius:5px 5px 0 0;display:block}.dv .dvc b{font-size:13px;margin-bottom:3px}.dv .dvc span{margin-top:5px;font-size:12px;color:#9aa7b6}
.dv .dvs{display:flex;align-items:center;gap:8px;margin:9px 0}.dv .dvs span{width:26px;font-weight:700}.dv .dvs div{flex:1;display:flex;height:20px;border-radius:5px;overflow:hidden;background:#243247}.dv .dvs i{display:block;height:100%}.dv .dvs em{width:70px;text-align:right;font-style:normal;font-size:12px}
.dv .lg{display:flex;gap:12px;flex-wrap:wrap;margin-top:8px;font-size:11px;color:#9aa7b6}.dv .lg i{display:inline-block;width:9px;height:9px;border-radius:2px;margin-right:4px}
.dv .ft{margin-top:10px;font-size:11px;color:#6f7d8e;display:flex;justify-content:space-between}
</style>
<div class="dv" id="dvCard">
 <div class="top"><div><h2>Deslocamentos por turno · Recebimento CGE</h2><small>Dia operacional ${ddmm} · gerado às ${quando}</small></div><small>T1 06:00–14:00 · T2 14:01–22:20 · T3 22:21–05:59 (mesmo dia, turnos e viagens do painel)</small></div>
 <div class="cards">${cards.map(([l, v, s, c]) => `<div class="cd" style="--c:${c}"><small>${l}</small><b>${v}</b><em>${s}</em></div>`).join('')}</div>
 <div class="grid">
  <div class="bx"><h3>Por turno</h3><table><tr><th style="text-align:left">Turno</th><th>HC</th><th>Volume do dia</th><th>Viagens</th><th>%</th><th>Eficiência</th></tr>${tr}</table></div>
  <div class="bx"><h3>Volume por turno</h3>${barras(TURNOS.map((t) => ({ v: res.T[t], txt: fmt(res.T[t]), l: t })), TURNOS.map((t) => COR[t]), 160)}</div>
  <div class="bx"><h3>Situação por turno (volume)</h3>${empil}<div class="lg">${SITS.map((s) => `<span><i style="background:${COR[s]}"></i>${s.toLowerCase()}</span>`).join('')}</div></div>
  <div class="bx"><h3>Eficiência por turno (volume ÷ pessoas)</h3>${barras(TURNOS.map((t) => ({ v: ef(t) || 0, txt: ef(t) == null ? '—' : f1(ef(t)), l: t })), TURNOS.map((t) => COR[t]), 160)}</div>
 </div>
 <div class="ft"><span>${res.semP ? 'Sem horário: ' + fmt(res.semP) + ' · ' : ''}Viagem sem carga no sistema não entra até o JMS trazer os números.</span><span>Painel CGE</span></div>
</div>`;
  }

  function abrir(rows, day, nowWall) {
    const res = resumir(rows, day);
    const quando = String(nowWall.getUTCHours()).padStart(2, '0') + ':' + String(nowWall.getUTCMinutes()).padStart(2, '0');
    let ov = document.getElementById('dvOv'); if (ov) ov.remove();
    ov = document.createElement('div'); ov.id = 'dvOv';
    ov.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.72);overflow:auto;display:flex;justify-content:center;align-items:flex-start;padding:24px 12px';
    ov.innerHTML = '<div style="position:relative"><button id="dvX" style="position:absolute;right:-6px;top:-14px;z-index:2;border:0;border-radius:50%;width:30px;height:30px;font-size:16px;cursor:pointer">✕</button><div id="dvBody"></div><p style="color:#cbd5e1;text-align:center;font-size:12px">Digite o HC nas células amarelas e tire o print (Win+Shift+S). O HC fica salvo neste navegador.</p></div>';
    document.body.appendChild(ov);
    const hc = lerHC();
    const pintar = () => { const foco = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.t : null; document.getElementById('dvBody').innerHTML = html(res, hc, day, quando); if (foco) { const el = document.querySelector(`.dvhc[data-t="${foco}"]`); if (el) { el.focus(); el.setSelectionRange && 0; } } };
    pintar();
    ov.addEventListener('input', (e) => { const t = e.target.dataset && e.target.dataset.t; if (!t) return; hc[t] = e.target.value; try { localStorage.setItem(HCK, JSON.stringify(hc)); } catch (x) {} pintar(); });
    ov.addEventListener('click', (e) => { if (e.target.id === 'dvX' || e.target === ov) ov.remove(); });
  }
  root.DESLOC_VIEW = { abrir, html, resumir };
})(typeof globalThis !== 'undefined' ? globalThis : this);
