// Utilidades de formatação e tempo para o dashboard (sem rede, sem DOM pesado).
(function (root) {
  const $ = (id) => document.getElementById(id);
  const p2 = (n) => String(n).padStart(2, '0');
  const fmtN = (n) => Number(n || 0).toLocaleString('pt-BR');
  const volH = (t) => (t.volEst ? `<span class="est" title="Estimativa: sem carga informada no JMS (${esc(t.tipo)})">~${fmtN(t.vol)}</span>` : t.vol ? fmtN(t.vol) : '*');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pc = (n) => String(n).replace('.', ',') + '%';
  const sg = (n) => (n > 0 ? '+' : '') + n + '%';
  const pct1 = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);
  const hhmm = (s) => (s ? String(s).slice(11, 16) : '—');
  const ddhh = (s) => (s ? String(s).slice(8, 10) + '/' + String(s).slice(5, 7) + ' ' + String(s).slice(11, 16) : '—');
  const MIN = 60000;

  // 29965 -> 30k ; 7949 -> 7,9k ; 820 -> 820
  function compact(n) {
    n = Math.round(n);
    if (n >= 10000) return Math.round(n / 1000) + 'k';
    if (n >= 1000) return (Math.round(n / 100) / 10).toString().replace('.', ',') + 'k';
    return String(n);
  }
  // minutos -> "+1h05" / "−12min" (com sinal)
  function dur(min) {
    if (min === null || min === undefined || isNaN(min)) return '—';
    const a = Math.abs(Math.round(min));
    const t = a >= 60 ? `${Math.floor(a / 60)}h${p2(a % 60)}` : `${a}min`;
    return (min > 0 ? '+' : min < 0 ? '−' : '') + t;
  }
  // minutos -> "1h05" / "12min" (sem sinal)
  function span(min) {
    if (min === null || min === undefined || isNaN(min)) return '—';
    const a = Math.max(0, Math.round(min));
    if (a >= 1440) return `${Math.floor(a / 1440)}d ${Math.floor((a % 1440) / 60)}h`;
    return a >= 60 ? `${Math.floor(a / 60)}h${p2(a % 60)}` : `${a}min`;
  }

  // Horário de parede de Brasília como Date em UTC (mesma convenção do core.js).
  const BR_OFFSET = -3 * 3600e3;
  const wallNow = () => new Date(Date.now() + BR_OFFSET);
  const dayStr = (d) => `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`;
  const todayWall = () => dayStr(wallNow());
  const addDays = (day, n) => { const [y, m, d] = day.split('-').map(Number); return dayStr(new Date(Date.UTC(y, m - 1, d + n))); };
  const wallStr = (d) => (d ? `${dayStr(d)} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:00` : null);

  // Aceita 'YYYY-MM-DD HH:mm[:ss]', ISO com fuso, 'dd/MM/yyyy HH:mm' e epoch (ms). Devolve horário de parede ou null.
  function parseTs(s) {
    if (s === null || s === undefined || s === '') return null;
    if (typeof s === 'number') return new Date(s + BR_OFFSET);
    s = String(s).trim();
    let m = /^(\d{2})\/(\d{2})\/(\d{4})[ T](\d{2}):(\d{2})/.exec(s);
    if (m) return new Date(Date.UTC(+m[3], +m[2] - 1, +m[1], +m[4], +m[5]));
    m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?(.*)$/.exec(s);
    if (m) {
      if (/(Z|[+-]\d{2}:?\d{2})\s*$/.test(m[7])) {
        const t = Date.parse(s.replace(' ', 'T'));
        return isNaN(t) ? null : new Date(t + BR_OFFSET);
      }
      return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]));
    }
    return null;
  }
  const hm = (d) => (d ? `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}` : '—');
  const dm = (d) => (d ? `${p2(d.getUTCDate())}/${p2(d.getUTCMonth() + 1)}` : '—');

  function kmReta(a, b, c, d) {
    const r = (x) => (x * Math.PI) / 180;
    const h = Math.sin(r(c - a) / 2) ** 2 + Math.cos(r(a)) * Math.cos(r(c)) * Math.sin(r(d - b) / 2) ** 2;
    return 12742 * Math.asin(Math.sqrt(h));
  }

  // armazenamento: chrome.storage.local quando é extensão; localStorage em teste
  const store = {
    async get(keys) {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) return chrome.storage.local.get(keys);
      const out = {};
      for (const k of [].concat(keys)) { try { const v = localStorage.getItem('jmsdash_' + k); if (v !== null) out[k] = JSON.parse(v); } catch (e) { /* ignore */ } }
      return out;
    },
    async set(obj) {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) return chrome.storage.local.set(obj);
      for (const [k, v] of Object.entries(obj)) { try { localStorage.setItem('jmsdash_' + k, JSON.stringify(v)); } catch (e) { /* ignore */ } }
    },
  };

  // Token público do Mapbox (mapas e nome da cidade onde o veículo está).
  root.MAPBOX_TOKEN = 'pk.eyJ1IjoibWlrYWVsb2YiLCJhIjoiY21xYjFqc2VzMGFpZDJxb2RiYmNyYm9sMCJ9.rPn4EfcmJMES2VufecE7Vg';
  root.U = { $, p2, fmtN, volH, esc, pc, sg, pct1, hhmm, ddhh, compact, dur, span, wallNow, dayStr, todayWall, addDays, wallStr, parseTs, hm, dm, kmReta, store, MIN, BR_OFFSET };
})(typeof globalThis !== 'undefined' ? globalThis : this);
