/* Cinesavings — app logic (Home, What/When/Where I Watch, Movies, Screens, Settings).
   Data: window.CS_DATA (emails, see boot.js) + local edits/manual entries in localStorage. */
'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } }
};
const sum = (a, f) => a.reduce((t, x) => t + (f(x) || 0), 0);
const usd = n => (n < 0 ? '-' : '') + '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const usd0 = n => (n < 0 ? '-' : '') + '$' + Math.round(Math.abs(n)).toLocaleString('en-US');
const pad = n => String(n).padStart(2, '0');
const audKey = (t, a) => t + '|' + a;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const SLOTS = ['Morning', 'Afternoon', 'Evening', 'Night'];
const slotOf = h => h < 12 ? 0 : h < 17 ? 1 : h < 21 ? 2 : 3;
const FORMATS = ['Standard', 'IMAX', 'Dolby Cinema', 'Premium (PLF)', 'Other'];
const EXTRAS = ['3D', 'HFR', 'Laser', '70mm', 'Dome', 'D-BOX', '4DX', 'ScreenX', 'Dine-In'];
const FMT_COLOR = { 'Standard': 'var(--f-std)', 'IMAX': 'var(--f-imax)', 'Dolby Cinema': 'var(--f-dolby)', 'Premium (PLF)': 'var(--f-plf)', 'Other': 'var(--f-other)' };
const fmtShort = f => f === 'Dolby Cinema' ? 'Dolby' : f === 'Premium (PLF)' ? 'PLF' : f;
const KNOWN_AUDS = (window.CS_CONFIG && window.CS_CONFIG.premiumAuditoriums) || {};
const FMT_SOURCE = { you: 'You set this', screen: 'Set on the Screens tab for this auditorium', learned: 'Learned from a format you set for this auditorium', auditorium: 'Known premium auditorium', title: 'From the ticket title', ticket: 'From the ticket', price: 'Guessed from the ticket price', default: 'Standard, no premium screen matched' };
const ICON = {
  ticket: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2"><path d="M3 8a2 2 0 0 0 0 4v4h18v-4a2 2 0 0 1 0-4V4H3z" transform="translate(0 2)"/></svg>',
  card: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18"/></svg>',
  film: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M4 8h16M4 16h16M9 3v18"/></svg>',
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  dollar: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M15 9.5c-.5-1-1.6-1.5-3-1.5-1.7 0-3 .8-3 2s1.3 1.7 3 2 3 .8 3 2-1.3 2-3 2c-1.4 0-2.5-.5-3-1.5M12 6v12"/></svg>',
  glass: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2"><path d="M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9s8 4 8 9"/></svg>',
  chev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M9 5l7 7-7 7"/></svg>',
  chevL: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M15 5l-7 7 7 7"/></svg>',
  down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 9l6 6 6-6"/></svg>',
  filter: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M4 6h16M7 12h10M10 18h4"/></svg>',
  cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>'
};

/* ---------------- state ---------------- */
const CS = window.CS = {
  base: window.CS_DATA,
  extra: Object.assign({ rows: [], cancels: [], other: [], threads: [], lastEmail: (window.CS_DATA || {}).lastEmail || '2000-01-01', syncedAt: null }, store.get('cs-extra', {}) || {}),
  user: Object.assign({ manual: [], edits: {}, auds: {}, theaters: {}, fees: [], tmdbKey: '', filter: 'alist', movieFilter: 'all', audSort: 'number' }, store.get('cs-user', {}) || {}),
  tmdb: store.get('cs-tmdb', {}) || {},
  period: 'all', tab: 'home', detail: null, showUpcoming: false, screenTheater: null, pct: { fmt: false }, movieLimit: 60,
  movies: []
};
(function migrate() { // settings from v0.1
  if (!CS.user.fees.length) {
    try {
      const fee = parseFloat(localStorage.getItem('fee')); const since = localStorage.getItem('since');
      if (fee) CS.user.fees.push({ from: since || '', fee });
    } catch (e) { }
  }
  CS.legacyFmt = store.get('cs-fmt-overrides', {}) || {};
})();
CS.save = function () {
  store.set('cs-user', CS.user); store.set('cs-extra', CS.extra);
  if (!CS.base.demo) store.set('cs-data', CS.base);
};
CS.status = t => { $('status').textContent = t || ''; };

/* ---------------- titles & TMDB ---------------- */
function cleanTitle(t) {
  return String(t || '').replace(/\s*\((?:[^)]*)\)/g, '')
    .replace(/\s*[-–:]\s*(the\s+)?imax(\s+experience)?\b.*$/i, '')
    .replace(/\b(IMAX|RealD|Early Access|Fan Event|Fan First|Opening Night|Advance Screening|Sneak Peek|Insider Screenings?|Encore|Re-?release)\b.*$/i, '')
    .replace(/\b\d+(st|nd|rd|th) Anniversary\b.*$/i, '')
    .replace(/\s*\((?:[^)]*)\)/g, '').replace(/\s*\b3D\b/i, '')
    .replace(/[\s\-–:]+$/, '').replace(/\s+/g, ' ').trim();
}
const normTitle = t => cleanTitle(t).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const EVENT_RX = /\b(IMAX|Early Access|Fan Event|Fan First|Opening Night|Advance Screening|Sneak Peek|Insider Screenings?|Anniversary|Premiere|Day)\b/i;
/* Event showings like "Godzilla Minus Zero - Godzilla Day IMAX Early Access" count as the same movie as
   "Godzilla Minus Zero", but only when the part before the dash is exactly another movie you watched. */
function buildTitleAliases(list) {
  const names = new Set(list.map(m => normTitle(m.title))), alias = {};
  list.forEach(m => {
    const parts = String(m.title).split(/\s+[-–]\s+/); if (parts.length < 2 || !EVENT_RX.test(parts.slice(1).join(' '))) return;
    const base = normTitle(parts[0]), full = normTitle(m.title);
    if (base !== full && names.has(base)) alias[full] = base;
  });
  CS.titleAlias = alias;
}
const groupRep = v => v.find(m => normTitle(m.title) === movieKey(m)) || v[0];
const movieKey = m => { const k = normTitle(m.title); return (CS.titleAlias || {})[k] || k; };
const tkey = m => m.tmdbId ? 'id:' + m.tmdbId : normTitle(m.title) + '|' + String(m.showtime || '').slice(0, 4);
const info = m => CS.tmdb[tkey(m)] || null;
const posterUrl = (m, size) => { const i = info(m); return i && i.poster ? `https://image.tmdb.org/t/p/${size || 'w342'}${i.poster}` : ''; };
const runtime = m => (info(m) || {}).runtime || 0;

const TMDB = {
  async req(path) {
    const k = (CS.user.tmdbKey || '').trim(); if (!k) throw new Error('no_key');
    const bearer = k.length > 40;
    const url = 'https://api.themoviedb.org/3/' + path + (bearer ? '' : (path.includes('?') ? '&' : '?') + 'api_key=' + encodeURIComponent(k));
    const r = await fetch(url, bearer ? { headers: { Authorization: 'Bearer ' + k, accept: 'application/json' } } : {});
    if (r.status === 401) throw new Error('bad_key');
    if (!r.ok) throw new Error('tmdb_' + r.status);
    return r.json();
  },
  search(q) { return this.req('search/movie?include_adult=false&query=' + encodeURIComponent(q)).then(j => j.results || []); },
  pick(results, year) {
    if (!results.length) return null;
    const near = results.slice(0, 10).filter(r => { const y = +(r.release_date || '').slice(0, 4); return y && y >= year - 1 && y <= year; });
    return (near.sort((a, b) => (b.popularity || 0) - (a.popularity || 0))[0]) || results[0];
  },
  async lookup(m) {
    const year = +String(m.showtime || '').slice(0, 4) || new Date().getFullYear();
    let id = m.tmdbId;
    if (!id) {
      const t = cleanTitle(m.title);
      let res = await this.search(t);
      if (!res.length && t.includes(' - ')) res = await this.search(t.split(' - ')[0]);
      if (!res.length && t.includes(':')) res = await this.search(t.split(':')[0]);
      const best = this.pick(res, year); if (!best) return { none: true };
      id = best.id;
    }
    const d = await this.req('movie/' + id);
    return { id: d.id, title: d.title, poster: d.poster_path || '', runtime: d.runtime || 0, genres: (d.genres || []).map(g => g.name), imdb: d.imdb_id || '', year: (d.release_date || '').slice(0, 4) };
  },
  async enrich(onProgress) {
    const todo = new Map();
    CS.movies.forEach(m => { const k = tkey(m); if (!CS.tmdb[k] && !todo.has(k)) todo.set(k, m); });
    const list = [...todo.entries()]; let done = 0, found = 0;
    const worker = async () => {
      while (list.length) {
        const [k, m] = list.shift();
        try { const r = await TMDB.lookup(m); CS.tmdb[k] = r; if (!r.none) found++; }
        catch (e) { if (e.message === 'bad_key' || e.message === 'no_key') throw e; }
        done++; onProgress && onProgress(done, todo.size);
        if (done % 10 === 0) store.set('cs-tmdb', CS.tmdb);
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    store.set('cs-tmdb', CS.tmdb);
    return { total: todo.size, found };
  }
};

/* ---------------- movies model ---------------- */
function emailMovie(r) {
  const mine = r.mine !== false, alist = mine && r.alist_tickets > 0;
  const access = !mine ? 'friends' : alist ? 'alist' : 'paid';
  let myPaid = 0, friendPaid = 0;
  if (access === 'paid') { myPaid = r.qty ? r.paid / r.qty : r.paid; friendPaid = r.paid - myPaid; }
  else friendPaid = r.friend_paid != null ? r.friend_paid : r.paid;
  const m = {
    id: 'e:' + r.order + '|' + r.title + '|' + r.showtime, source: 'email', order: r.order, title: r.title, showtime: r.showtime,
    theatre: r.theatre, auditorium: r.auditorium || '', seats: r.seats || '', format: r.format || 'Standard', formatSource: r.format_source || '',
    extras: r.extras || (/\b3D\b/i.test(r.title) ? ['3D'] : []), chain: r.chain || (/^AMC\b/.test(r.theatre || '') ? 'AMC' : ''), language: r.language || 'English', mine, access, qty: r.qty || 1,
    price: r.ticket_price || 0, alistValue: alist ? (r.alist_savings || r.ticket_price || 0) : 0, feeWaived: alist ? (r.waived_fee || 0) : 0,
    myPaid, friendPaid: friendPaid || 0, friendSeats: r.friend_seats != null ? r.friend_seats : (r.qty || 1) - (r.alist_tickets || 0),
    concessions: 0, notes: ''
  };
  const lf = CS.legacyFmt[r.order + '|' + r.title]; if (lf) { m.format = lf; m.formatSource = 'you'; }
  return m;
}
function manualMovie(x) {
  return Object.assign({ source: 'manual', mine: true, qty: 1, extras: [], language: 'English', feeWaived: 0, friendPaid: 0, friendSeats: 0, concessions: 0, notes: '', format: 'Standard', formatSource: 'you' }, x,
    { alistValue: x.access === 'alist' ? (x.price || 0) : 0, myPaid: x.access === 'paid' ? (x.myPaid != null ? x.myPaid : x.price || 0) : 0 });
}
function buildMovies() {
  const cancels = new Set(CS.extra.cancels || []), baseOrders = new Set(CS.base.rows.map(r => r.order)), seen = new Set();
  const rows = CS.base.rows.concat((CS.extra.rows || []).filter(r => !baseOrders.has(r.order)))
    .filter(r => r.status !== 'cancelled' && !cancels.has(r.order))
    .filter(r => { const k = r.order + '|' + r.title + '|' + r.showtime; if (seen.has(k)) return false; seen.add(k); return true; });
  const now = new Date();
  CS.movies = rows.map(emailMovie).concat(CS.user.manual.map(manualMovie)).map(m => {
    m.autoFormat = m.format;
    const e = CS.user.edits[m.id]; if (e) { const f = e.format; Object.assign(m, e); delete m.format; m.format = m.autoFormat; if (f) m.userFormat = f; }
    if (m.source === 'manual') m.userFormat = m.format;
    m.date = new Date(m.showtime); m.status = m.date > now ? 'upcoming' : 'watched';
    return m;
  }).filter(m => !m.hidden && !isNaN(m.date)).sort((a, b) => b.date - a.date);
  buildTitleAliases(CS.movies);
  CS.movies = dedupeShowings(CS.movies);
  resolveFormats(CS.movies);
  window.CS_STD = CS.base.std || {};
}
/* The same showing can arrive twice: once from AMC account history (order "amc-site-…") and once from the
   order email. Keep one per title + showtime (within 30 min), preferring the email, which has seats and prices. */
function dedupeShowings(list) {
  const keep = [], idx = new Map();
  const rank = m => (m.source === 'manual' ? 1 : String(m.order).startsWith('amc-site') ? 0 : 2);
  list.forEach(m => {
    if (!m.mine) { keep.push(m); return; }
    const site = x => String(x.order).startsWith('amc-site');
    const sameDay = (a, b) => a.date.toDateString() === b.date.toDateString() && a.theatre === b.theatre;
    // same showing: within 30 minutes, or an AMC-history entry on the same day and theater as an order
    // email (the ticket was exchanged for another time, which AMC doesn't email about)
    const k = movieKey(m), prev = (idx.get(k) || []).find(o => Math.abs(o.date - m.date) <= 30 * 6e4 || (site(o) !== site(m) && sameDay(o, m)));
    if (!prev) { keep.push(m); idx.set(k, (idx.get(k) || []).concat(m)); return; }
    const asFriends = x => Object.assign(x, { mine: false, access: 'friends', friendPaid: (x.friendPaid || 0) + (x.myPaid || 0), myPaid: 0, alistValue: 0, feeWaived: 0, friendSeats: x.qty || 1 });
    let drop = m;
    if (rank(m) > rank(prev)) { keep[keep.indexOf(prev)] = m; idx.set(k, idx.get(k).map(o => o === prev ? m : o)); drop = prev; }
    const kept = drop === m ? prev : m;
    if (site(drop) && !site(kept) && Math.abs(drop.date - kept.date) > 30 * 6e4) { kept.date = drop.date; kept.showtime = drop.showtime; kept.exchanged = true; } // history has the time you went
    // two real orders for the same showing: you sat in one, the other was for friends
    if (rank(drop) === 2 && drop.access !== 'alist') keep.push(asFriends(drop));
  });
  return keep;
}
/* Format: emails never name it. Order of trust: your edit on this movie, the title (e.g. "IMAX"),
   a format you set for the auditorium on the Screens tab, a format you corrected on another movie in the
   same auditorium (learned), the built-in premium-auditorium list, then the parser's price guess. */
function resolveFormats(list) {
  const learned = {};
  list.slice().sort((a, b) => a.date - b.date).forEach(m => {
    if (m.userFormat && m.auditorium && m.source !== 'manual' && m.userFormat !== m.autoFormat) learned[audKey(m.theatre, m.auditorium)] = m.userFormat;
  });
  CS.learnedAuds = learned;
  list.forEach(m => {
    if (m.userFormat) { m.format = m.userFormat; m.formatSource = 'you'; return; }
    if (m.formatSource === 'title' || m.formatSource === 'ticket') return;
    if (!m.auditorium) return;
    const k = audKey(m.theatre, m.auditorium), set = (CS.user.auds[k] || {}).format;
    if (set) { m.format = set; m.formatSource = 'screen'; }
    else if (learned[k]) { m.format = learned[k]; m.formatSource = 'learned'; }
    else if (KNOWN_AUDS[k]) { m.format = KNOWN_AUDS[k]; m.formatSource = 'auditorium'; }
    else if (m.formatSource === 'auditorium') { m.format = 'Standard'; m.formatSource = 'default'; } // dropped from the list
  });
}
const years = () => [...new Set(CS.movies.filter(m => m.mine).map(m => m.date.getFullYear()))].sort();
const inPeriod = m => CS.period === 'all' || m.date.getFullYear() === CS.period;
const shown = () => CS.movies.filter(m => m.mine && m.status === 'watched' && inPeriod(m) && (CS.user.filter === 'all' || m.access === 'alist'));
const alistWatched = () => CS.movies.filter(m => m.access === 'alist' && m.status === 'watched' && inPeriod(m));
const fmtLabel = m => [m.format === 'Premium (PLF)' ? 'PLF' : m.format, ...(m.extras || [])].join(' • ').replace(/^(Dolby Cinema|IMAX|PLF|Standard) • 3D/, '$1 3D');

function feeTotal() { // membership cost for the selected period
  const fees = (CS.user.fees || []).filter(f => f.from && f.fee > 0).sort((a, b) => a.from.localeCompare(b.from));
  if (!fees.length) return { total: 0, months: 0, set: false };
  const now = new Date(); let end = `${now.getFullYear()}-${pad(now.getMonth() + 1)}`, start = fees[0].from;
  if (CS.period !== 'all') { const ys = CS.period + '-01', ye = CS.period + '-12'; if (ys > start) start = ys; if (ye < end) end = ye; }
  let total = 0, months = 0, [y, mo] = start.split('-').map(Number);
  while (`${y}-${pad(mo)}` <= end) {
    const k = `${y}-${pad(mo)}`; const f = fees.filter(x => x.from <= k).pop(); if (f) { total += f.fee; months++; }
    mo++; if (mo > 12) { mo = 1; y++; }
  }
  // months in the period where you were watching with A-List but no price is saved yet
  const al = CS.movies.filter(m => m.access === 'alist' && m.status === 'watched' && inPeriod(m));
  const firstUse = al.length ? al.reduce((a, m) => m.date < a ? m.date : a, al[0].date) : null;
  const missingFrom = firstUse ? `${firstUse.getFullYear()}-${pad(firstUse.getMonth() + 1)}` : null;
  const incomplete = !!missingFrom && missingFrom < fees[0].from;
  return { total, months, set: true, incomplete, missingFrom, from: fees[0].from };
}
const weekStart = d => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - (x.getDay() + 2) % 7); return x; }; // A-List weeks start Friday
const dayKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
// A-List weekly reservation limit, from the plan history in config.js (a week counts by its Friday start)
const PLAN = (window.CS_CONFIG && window.CS_CONFIG.alistPlan) || { prices: [], weeklyLimit: [{ from: '2000-01-01', limit: 3 }] };
const LIMITS = PLAN.weeklyLimit.map(l => ({ t: new Date(l.from + 'T00:00:00').getTime(), limit: l.limit, from: l.from })).sort((a, b) => a.t - b.t);
const weekLimit = t => (LIMITS.filter(l => l.t <= t).pop() || LIMITS[0]).limit;
const limitText = () => LIMITS.length > 1 ? LIMITS.map((l, i) => i ? `${l.limit} from ${new Date(l.t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}` : `${l.limit} a week`).join(', ') : `${LIMITS[0].limit} a week`;
function countBy(a, f) { const m = new Map(); a.forEach(x => { const k = f(x); if (k == null || k === '') return; m.set(k, (m.get(k) || 0) + 1); }); return [...m.entries()].sort((x, y) => y[1] - x[1]); }
function longestRun(sortedTimes, step) { let best = 0, cur = 0, prev = null; sortedTimes.forEach(t => { cur = prev != null && Math.round((t - prev) / step) === 1 ? cur + 1 : 1; best = Math.max(best, cur); prev = t; }); return best; }
function habits(ms) {
  const days = countBy(ms, m => dayKey(m.date));
  const dayTimes = [...new Set(ms.map(m => { const d = m.date; return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); }))].sort((a, b) => a - b);
  const weekTimes = [...new Set(ms.map(m => weekStart(m.date).getTime()))].sort((a, b) => a - b);
  const dow = countBy(ms, m => m.date.getDay()), slot = countBy(ms, m => slotOf(m.date.getHours()));
  return {
    weeklyStreak: longestRun(weekTimes, 7 * 864e5), daysInRow: longestRun(dayTimes, 864e5),
    mostInDay: days.length ? days[0][1] : 0, doubles: days.filter(d => d[1] >= 2).length,
    favDay: dow.length ? DOW[dow[0][0]] : '—', favSlot: slot.length ? SLOTS[slot[0][0]] : '—'
  };
}

/* ---------------- charts ---------------- */
const tip = $('tip');
function bindTips(root) {
  root.querySelectorAll('[data-tip]').forEach(el => {
    el.onmousemove = e => { tip.innerHTML = el.dataset.tip; tip.style.opacity = 1; tip.style.left = Math.min(e.clientX + 12, innerWidth - 240) + 'px'; tip.style.top = (e.clientY + 12) + 'px'; };
    el.onmouseleave = () => { tip.style.opacity = 0; };
  });
}
function vbars(entries, asPct, colorFn) {
  if (!entries.length) return '<div class="empty">No movies in this period</div>';
  const tot = sum(entries, e => e[1]), mx = Math.max(...entries.map(e => e[1]));
  return `<div class="vbars">${entries.map(([k, v]) => `<div class="vbar" data-tip="<b>${esc(k)}</b><br>${v} movies · ${Math.round(v / tot * 100)}%">
    <div class="b" style="height:${Math.max(v / mx * 100, 8)}%;background:${colorFn(k)}">${asPct ? Math.round(v / tot * 100) + '%' : v}</div><div class="l">${esc(fmtShort(k))}</div></div>`).join('')}</div>`;
}
function hbars(entries, fmt) {
  if (!entries.length) return '<div class="empty">Nothing here yet</div>';
  const mx = Math.max(...entries.map(e => e[1]));
  return `<div class="hbars">${entries.map(([k, v]) => `<div class="row"><div class="nm" title="${esc(k)}">${esc(k)}</div><span class="n">${fmt ? fmt(v) : v}</span><div class="ln"><div class="bar" style="width:${Math.max(v / mx * 100, 2)}%"></div></div></div>`).join('')}</div>`;
}
function monotonePath(pts) { // Fritsch–Carlson monotone cubic, no overshoot below the baseline
  const n = pts.length; if (n < 2) return '';
  const dx = [], dy = [], m = [], t = [];
  for (let i = 0; i < n - 1; i++) { dx[i] = pts[i + 1][0] - pts[i][0]; dy[i] = pts[i + 1][1] - pts[i][1]; m[i] = dy[i] / dx[i]; }
  t[0] = m[0]; t[n - 1] = m[n - 2];
  for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2;
  for (let i = 0; i < n - 1; i++) { if (m[i] === 0) { t[i] = t[i + 1] = 0; continue; } const a = t[i] / m[i], b = t[i + 1] / m[i], s = a * a + b * b; if (s > 9) { const k = 3 / Math.sqrt(s); t[i] = k * a * m[i]; t[i + 1] = k * b * m[i]; } }
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < n - 1; i++) d += ` C${pts[i][0] + dx[i] / 3},${pts[i][1] + t[i] * dx[i] / 3} ${pts[i + 1][0] - dx[i] / 3},${pts[i + 1][1] - t[i + 1] * dx[i] / 3} ${pts[i + 1][0]},${pts[i + 1][1]}`;
  return d;
}
function drawLine(el, labels, values, tips) {
  const W = el.clientWidth || 340, H = 230, L = 18, R = 18, T = 30, B = 30, n = labels.length;
  const mx = Math.max(1, ...values), x = i => L + (n === 1 ? (W - L - R) / 2 : i * (W - L - R) / (n - 1)), y = v => T + (H - T - B) * (1 - v / mx);
  const pts = values.map((v, i) => [x(i), y(v)]);
  const line = monotonePath(pts), area = line ? line + ` L${x(n - 1)},${H - B} L${x(0)},${H - B} Z` : '';
  const every = Math.ceil(n / Math.floor(W / 44));
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" height="${H}">${[0, .5, 1].map(f => `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(mx * f)}" y2="${y(mx * f)}"/>`).join('')}<path d="${area}" fill="#a8464f" fill-opacity=".22"/><path d="${line}" fill="none" stroke="var(--bar-hi)" stroke-width="2"/>
    ${pts.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="${n > 30 ? 0 : 4}" fill="var(--bar-hi)" stroke="var(--panel)" stroke-width="2"/>${values[i] && (n <= 14 || i === values.indexOf(mx) || i === n - 1) ? `<text class="val" x="${p[0]}" y="${p[1] - 12}" text-anchor="middle">${values[i]}</text>` : ''}
    ${i % every === 0 ? `<text x="${p[0]}" y="${H - 8}" text-anchor="middle">${labels[i]}</text>` : ''}<rect x="${p[0] - (W / n) / 2}" y="0" width="${W / n}" height="${H}" fill="transparent" data-tip="${esc(tips ? tips[i] : labels[i] + ': ' + values[i])}"/>`).join('')}</svg>`;
  bindTips(el);
}
function drawBars(el, labels, values, tips) {
  const W = el.clientWidth || 340, H = 240, L = 28, R = 6, T = 22, B = 28, n = labels.length; if (!n) { el.innerHTML = '<div class="empty">No movies in this period</div>'; return; }
  const mx = Math.max(1, ...values), step = mx <= 5 ? 1 : mx <= 12 ? 2 : 5, top = Math.ceil(mx / step) * step;
  const bw = (W - L - R) / n, gap = Math.min(6, bw * .22), y = v => T + (H - T - B) * (1 - v / top);
  const every = Math.ceil(n / Math.floor((W - L) / 40)), cur = new Date(), curKey = `${MONTHS[cur.getMonth()]} ${cur.getFullYear()}`;
  let g = '';
  g += `<defs><linearGradient id="bg1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ef5566"/><stop offset="1" stop-color="#9e2b3a"/></linearGradient><linearGradient id="bg2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb0ba"/><stop offset="1" stop-color="#ff6b7d"/></linearGradient></defs>`;
  for (let v = 0; v <= top; v += step) g += `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
  values.forEach((v, i) => {
    const x = L + i * bw + gap / 2, w = Math.max(bw - gap, 1), h = (H - T - B) * v / top, isNow = tips && tips[i] && tips[i].startsWith(curKey);
    if (v) g += `<path d="M${x},${y(0)}V${y(v) + Math.min(3, h)}Q${x},${y(v)} ${x + Math.min(3, w / 2)},${y(v)}H${x + w - Math.min(3, w / 2)}Q${x + w},${y(v)} ${x + w},${y(v) + Math.min(3, h)}V${y(0)}Z" fill="url(#${isNow ? 'bg2' : 'bg1'})"/>`;
    if (v && n <= 24) g += `<text class="val" x="${x + w / 2}" y="${y(v) - 6}" text-anchor="middle">${v}</text>`;
    if (i % every === 0) g += `<text x="${x + w / 2}" y="${H - 8}" text-anchor="middle">${labels[i]}</text>`;
    g += `<rect x="${L + i * bw}" y="${T}" width="${bw}" height="${H - T - B}" fill="transparent" data-tip="${esc(tips ? tips[i] : labels[i] + ': ' + v)}"/>`;
  });
  const nz = values.filter(v => v > 0), avg = nz.length ? sum(nz, v => v) / nz.length : 0;
  if (avg && n > 2) g += `<line class="avg" x1="${L}" x2="${W - R}" y1="${y(avg)}" y2="${y(avg)}"/><text class="avgt" x="${W - R}" y="${y(avg) - 6}" text-anchor="end">avg ${avg.toFixed(1)}/month</text>`;
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" height="${H}">${g}</svg>`; bindTips(el);
}
function monthSeries(ms) {
  if (CS.period !== 'all') { const v = Array(12).fill(0); ms.forEach(m => v[m.date.getMonth()]++); return { labels: MONTHS, values: v, keys: MONTHS.map((_, i) => `${MONTHS[i]} ${CS.period}`) }; }
  if (!ms.length) return { labels: [], values: [], keys: [] };
  const first = new Date(Math.min(...ms.map(m => m.date))), last = new Date(Math.max(...ms.map(m => m.date)));
  const labels = [], values = [], keys = []; let y = first.getFullYear(), mo = first.getMonth();
  while (y < last.getFullYear() || (y === last.getFullYear() && mo <= last.getMonth())) {
    labels.push(mo === 0 || !labels.length ? `${MONTHS[mo]} '${String(y).slice(2)}` : MONTHS[mo]); keys.push(`${MONTHS[mo]} ${y}`);
    values.push(ms.filter(m => m.date.getFullYear() === y && m.date.getMonth() === mo).length); mo++; if (mo > 11) { mo = 0; y++; }
  }
  return { labels, values, keys };
}
function heatmap(ms) {
  const g = SLOTS.map(() => Array(7).fill(0)); ms.forEach(m => g[slotOf(m.date.getHours())][m.date.getDay()]++);
  const mx = Math.max(1, ...g.flat());
  return `<div class="heat">${SLOTS.map((s, i) => `<div class="rl">${s}</div><div class="cells">${g[i].map((v, d) => `<div class="c" data-tip="${DOW[d]} ${s.toLowerCase()}: ${v}" style="background:rgba(217,132,140,${v ? .12 + .6 * v / mx : .05})">${v || ''}</div>`).join('')}</div>`).join('')}
    <div class="days">${DOW.map(d => `<span>${d.slice(0, 3)}</span>`).join('')}</div></div>`;
}

/* ---------------- shared bits ---------------- */
function poster(m, cls) {
  const u = m ? posterUrl(m) : '';
  if (u) return `<div class="poster ${cls || ''}" style="background-image:url('${u}')"></div>`;
  const t = m ? cleanTitle(m.title) : '?'; let h = 0; for (const c of t) h = (h * 31 + c.charCodeAt(0)) % 360;
  const ini = t.replace(/[^A-Za-z0-9 ]/g, '').split(' ').filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
  return `<div class="poster ${cls || ''}" style="background:linear-gradient(160deg,hsl(${h} 55% 55%),hsl(${(h + 40) % 360} 50% 30%))">${esc(ini)}</div>`;
}
const periodLabel = () => CS.period === 'all' ? 'All Time' : String(CS.period);
function periodList() { return [...years(), 'all']; }
function stepPeriod(dir) { const l = periodList(); let i = l.indexOf(CS.period); i = Math.max(0, Math.min(l.length - 1, i + dir)); CS.period = l[i]; render(); }
function stepperHTML(cls) {
  const l = periodList(), i = l.indexOf(CS.period);
  return `<div class="${cls || 'stepper'}"><button class="step-btn" data-step="-1" ${i <= 0 ? 'disabled' : ''} aria-label="Previous period">${ICON.chevL}</button><span class="lab">${periodLabel()}</span><button class="step-btn" data-step="1" ${i >= l.length - 1 ? 'disabled' : ''} aria-label="Next period">${ICON.chev}</button></div>`;
}
function bindStepper(root) { root.querySelectorAll('[data-step]').forEach(b => b.onclick = () => stepPeriod(+b.dataset.step)); }
const filterLabel = () => CS.user.filter === 'all' ? 'All Movies' : 'A-List Only';
function tileHTML(icon, k, v) { return `<div class="tile"><div class="ic">${ICON[icon]}</div><div style="min-width:0"><div class="k">${k}</div><div class="v">${v}</div></div></div>`; }
const stat = (k, v, wide) => `<div class="stat${wide ? ' wide' : ''}"><div class="k">${k}</div><div class="v">${esc(v)}</div></div>`;
function secHead(title, go, seg) { return `<div class="sec"><h3>${title}</h3>${go ? `<button class="go" data-go="${go}" aria-label="Open ${title}">${ICON.chev}</button>` : ''}<span class="sp"></span>${seg || ''}</div>`; }
const segHTML = key => `<div class="seg" data-seg="${key}"><button aria-pressed="${!CS.pct[key]}">#</button><button aria-pressed="${!!CS.pct[key]}">%</button></div>`;
function bindCommon(root) {
  bindStepper(root); bindTips(root);
  root.querySelectorAll('[data-go]').forEach(b => b.onclick = () => openDetail(b.dataset.go));
  root.querySelectorAll('[data-seg]').forEach(s => s.querySelectorAll('button').forEach((b, i) => b.onclick = () => { CS.pct[s.dataset.seg] = i === 1; render(); }));
  root.querySelectorAll('[data-movie]').forEach(c => c.onclick = () => openMovie(c.dataset.movie));
}

/* ---------------- HOME ---------------- */
const plural = (n, w, ws) => `${n} ${n === 1 ? w : (ws || w + 's')}`;
const shortDate = d => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
function insights(ms, al) {
  const asc = ms.slice().sort((a, b) => a.date - b.date);
  const byTitle = new Map(); ms.forEach(m => { const k = movieKey(m); if (!byTitle.has(k)) byTitle.set(k, []); byTitle.get(k).push(m); });
  const rewatch = [...byTitle.values()].filter(v => v.length > 1).sort((a, b) => b.length - a.length || b[0].date - a[0].date);
  const months = countBy(ms, m => m.date.getFullYear() * 12 + m.date.getMonth());
  const best = al.reduce((x, m) => (m.alistValue + m.feeWaived) > (x ? x.alistValue + x.feeWaived : -1) ? m : x, null);
  const seats = countBy(ms, m => (m.seats || '').split(',')[0].trim());
  const auds = countBy(ms.filter(m => m.auditorium), m => audKey(m.theatre, m.auditorium));
  const gap = asc.length > 1 ? (asc[asc.length - 1].date - asc[0].date) / 864e5 / (asc.length - 1) : 0;
  return { asc, rewatch, unique: byTitle.size, langs: countBy(ms, m => m.language || 'English'), theaters: countBy(ms, m => m.theatre),
    busiest: months[0] ? { label: `${MONTHS[months[0][0] % 12]} ${Math.floor(months[0][0] / 12)}`, n: months[0][1] } : null,
    best, seat: seats[0], aud: auds[0], gap, premium: ms.filter(m => m.format !== 'Standard').length, hb: habits(ms) };
}
function stackHTML(entries, colorFn, labelFn, tipUnit) {
  const tot = sum(entries, e => e[1]) || 1;
  return `<div class="stack">${entries.map(([k, v]) => `<i style="flex:${v};background:${colorFn(k)}" data-tip="<b>${esc(labelFn ? labelFn(k) : k)}</b><br>${v} ${tipUnit || 'movies'} · ${Math.round(v / tot * 100)}%"></i>`).join('')}</div>
    <div class="lgd">${entries.map(([k, v]) => `<div class="r"><i class="sw" style="background:${colorFn(k)}"></i><span class="nm">${esc(labelFn ? labelFn(k) : k)}</span><span class="n">${v}</span><span class="p">${Math.round(v / tot * 100)}%</span></div>`).join('')}</div>`;
}
function dowHTML(ms) {
  const c = Array(7).fill(0); ms.forEach(m => c[m.date.getDay()]++);
  const order = [5, 6, 0, 1, 2, 3, 4], mx = Math.max(1, ...c), top = c.indexOf(Math.max(...c)); // A-List week order: Fri → Thu
  return `<div class="dow">${order.map(d => `<div class="d${c[d] && d === top ? ' top' : ''}" data-tip="${DOW[d]}: ${plural(c[d], 'movie')}"><span class="n">${c[d] || ''}</span><div class="b" style="height:${c[d] / mx * 100}%"></div><span class="l">${DOW[d].slice(0, 3)}</span></div>`).join('')}</div>`;
}
function panelHead(title, go) { return `<div class="ph"><h3>${title}</h3>${go ? `<button class="go" data-go="${go}">More ${ICON.chev}</button>` : ''}</div>`; }
function renderHome() {
  const ms = shown(), al = alistWatched(), fees = feeTotal();
  const covered = sum(al, m => m.alistValue + m.feeWaived), savings = covered - fees.total, feeOk = fees.set && !fees.incomplete;
  const pct = covered ? Math.max(0, Math.min(100, Math.round(savings / covered * 100))) : 0;
  const ticketValue = sum(ms, m => m.access === 'alist' ? m.alistValue : m.price);
  const maxWeeks = countBy(al, m => weekStart(m.date).getTime()).filter(w => w[1] >= weekLimit(w[0])).length;
  const mins = sum(ms, runtime), withRt = ms.filter(m => runtime(m)).length;
  const spent = fees.total + sum(ms, m => m.myPaid + (m.concessions || 0)) + sum((CS.base.other || []).concat(CS.extra.other || []).filter(o => o.kind === 'marcus_club' && (CS.period === 'all' || String(o.date || '').endsWith(CS.period))), o => o.paid);
  const hrs = mins / 60;
  const I = insights(ms, al);
  const fmt = countBy(ms, m => m.format), ser = monthSeries(ms);
  const friends = CS.movies.filter(m => m.status === 'watched' && inPeriod(m) && m.friendPaid > 0);
  const other = (CS.base.other || []).concat(CS.extra.other || []).filter(o => CS.period === 'all' || String(o.date || '').endsWith(CS.period));
  const clubs = other.filter(o => o.kind === 'marcus_club'), club = sum(clubs, o => o.paid);
  const conc = sum(CS.movies.filter(m => m.status === 'watched' && inPeriod(m)), m => m.concessions || 0) + sum(other.filter(o => o.kind !== 'marcus_club'), o => o.paid);
  const parts = [['A-List membership', fees.total, 'var(--f-imax)'], ['Tickets you paid for', sum(ms.filter(m => m.access !== 'alist'), m => m.myPaid), 'var(--f-plf)'],
    ['Tickets for friends', sum(friends, m => m.friendPaid), 'var(--f-other)'], ['Concessions and food', conc, 'var(--f-dolby)']];
  if (club) parts.splice(1, 0, ['Marcus Movie Club', club, 'var(--velvet-hi)']);
  const ptotal = sum(parts, p => p[1]);
  const pIdx = periodList().indexOf(CS.period);
  const keep = Math.max(savings, 0), memb = Math.min(fees.total, covered);
  const nonEng = ms.filter(m => (m.language || 'English') !== 'English').length;
  const hl = [
    ['Maxed-out A-List weeks', `${maxWeeks}`, limitText()],
    ['Favorite theater', I.theaters[0] ? esc(I.theaters[0][0].replace(/^AMC /, '')) : '—', I.theaters[0] ? plural(I.theaters[0][1], 'visit') : ''],
    ['Busiest month', I.busiest ? I.busiest.label : '—', I.busiest ? plural(I.busiest.n, 'movie') : ''],
    ['Longest weekly streak', I.hb.weeklyStreak ? plural(I.hb.weeklyStreak, 'week') : '—', 'A movie every A-List week'],
    ['Biggest single saving', I.best ? usd(I.best.alistValue + I.best.feeWaived) : '—', I.best ? esc(cleanTitle(I.best.title)) : ''],
    ['Premium screens', ms.length ? `${Math.round(I.premium / ms.length * 100)}%` : '—', ms.length ? `${I.premium} in IMAX, Dolby or PLF` : ''],
    ['Go-to day and time', I.hb.favDay !== '—' ? `${I.hb.favDay}` : '—', I.hb.favSlot !== '—' ? `${I.hb.favSlot} shows` : ''],
    ['Favorite seat', I.seat ? esc(I.seat[0]) : '—', I.seat ? plural(I.seat[1], 'time') : ''],
    ['Watched in another language', ms.length ? `${nonEng}` : '—', I.langs.length > 1 ? plural(I.langs.length, 'language') : 'All in English'],
    ['Movie every', I.gap ? `${I.gap < 1.5 ? I.gap.toFixed(1) : Math.round(I.gap)} days` : '—', 'On average'],
    ['First movie', I.asc[0] ? esc(cleanTitle(I.asc[0].title)) : '—', I.asc[0] ? shortDate(I.asc[0].date) : ''],
    ['Latest movie', I.asc.length ? esc(cleanTitle(I.asc[I.asc.length - 1].title)) : '—', I.asc.length ? shortDate(I.asc[I.asc.length - 1].date) : '']
  ];
  const kv = [
    ['Movies watched', `${ms.length}`, I.unique < ms.length ? `${I.unique} different titles` : ''],
    ['Total spent', usd(ptotal), 'Membership, tickets, friends and food'],
    feeOk ? ['Cost per movie', ms.length ? usd(spent / ms.length) : '—', 'What each movie really cost you'] : ['Average ticket value', ms.length ? usd(ticketValue / ms.length) : '—', 'Per movie you watched'],
    ['Ticket value', usd0(ticketValue), 'What these tickets would have cost']
  ];
  if (withRt) kv.push(['Hours watched', `${Math.floor(mins / 60)}h ${Math.round(mins % 60)}m`, withRt < ms.length ? `Runtimes for ${withRt} of ${ms.length} movies` : '']);
  if (withRt && feeOk) kv.push(['Cost per hour', usd(spent / hrs), '']);
  const thisYear = new Date().getFullYear();
  $('home').innerHTML = `
    <section class="summary">
      <div class="sum-main">
        <p class="lbl">Saved with A-List${CS.period === 'all' ? ', all time' : ' in ' + CS.period}</p>
        <div class="big" data-tip="Ticket value and waived fees on your A-List tickets, minus membership">${usd(savings)}${feeOk ? '' : '<sup>*</sup>'}</div>
        <p class="sub">${usd(covered)} covered on ${plural(al.length, 'A-List movie')}, minus ${usd(fees.total)} in membership${feeOk && covered ? `. You kept ${pct}%.` : '.'}</p>
        ${feeOk && fees.total > 0 && covered ? `<div class="payback" data-tip="Ticket value and waived fees ÷ membership paid"><b>${(covered / fees.total).toFixed(1)}×</b><span>A-List paid for itself</span><div class="track"><div class="fill" style="width:${Math.min(100, pct)}%"></div></div></div>` : ''}
        ${feeOk ? '' : `<p class="note warn">* ${fees.set ? `Membership is only entered from ${MONTHS[+fees.from.slice(5) - 1]} ${fees.from.slice(0, 4)}, so earlier months aren't subtracted. ` : ''}<a href="#" id="setFee">Add your price in Settings</a></p>`}
      </div>
      <div class="sum-kv">${kv.map(([k, v, sm]) => `<div class="c"><div class="k">${k}</div><div class="v">${v}</div>${sm ? `<div class="s">${sm}</div>` : ''}</div>`).join('')}</div>
    </section>
    <div class="board">
    <section class="panel mw w7">${panelHead('Most watched')}
      ${I.rewatch.length ? `<div class="reel">${I.rewatch.slice(0, 5).map(v => { const r = groupRep(v); return `<div class="it" data-movie="${esc(r.id)}" data-tip="${esc(v.map(m => shortDate(m.date) + ', ' + m.theatre.replace(/^AMC /, '')).join('<br>'))}">${poster(r).replace('</div>', `<span class="x">${v.length}×</span></div>`)}<div class="t">${esc(cleanTitle(r.title))}</div><div class="c">${plural(v.length, 'time')}</div></div>`; }).join('')}</div>
        `
        : `<div class="empty">No repeat viewings${CS.period === 'all' ? '' : ' in ' + CS.period}.</div>`}
    </section>
      <section class="panel w5">${panelHead('Money spent')}
        <div class="stack">${parts.filter(p => p[1] > 0).map(p => `<i data-tip="${esc(p[0])}: ${usd(p[1])}" style="flex:${p[1]};background:${p[2]}"></i>`).join('')}</div>
        <div class="lgd">${parts.map(p => `<div class="r"><i class="sw" style="background:${p[2]}"></i><span class="nm">${p[0]}</span><span class="n">${p[0] === 'A-List membership' && !fees.set ? '—' : usd(p[1])}</span><span class="p">${ptotal ? Math.round(p[1] / ptotal * 100) + '%' : ''}</span></div>`).join('')}
        <div class="r"><span class="nm" style="color:var(--text);font-weight:700">Total</span><span class="n">${usd(ptotal)}</span></div></div></section>
      <section class="panel w12">${panelHead('Movies per month', 'when')}<div class="line" id="homeLine"></div></section>
      <section class="panel w6">${panelHead('Formats', 'what')}${fmt.length ? stackHTML(fmt, k => FMT_COLOR[k] || 'var(--f-other)', fmtShort) : '<div class="empty">No movies in this period</div>'}</section>
      <section class="panel w6">${panelHead('Where I watch', 'where')}${hbars(I.theaters.slice(0, 5).map(([k, v]) => [k.replace(/^AMC /, ''), v]))}</section>
      <section class="panel w12">${panelHead('Languages', 'what')}${I.langs.length ? hbars(I.langs.slice(0, 5), v => `${v} <span class="muted" style="font-weight:400">${Math.round(v / ms.length * 100)}%</span>`) : '<div class="empty">No movies in this period</div>'}</section>
      <section class="panel w12">${panelHead('Highlights')}<div class="hl">${hl.map(([k, v, sm]) => `<div class="r"><span class="k">${k}</span><span class="v">${v}${sm ? `<small>${sm}</small>` : ''}</span></div>`).join('')}</div></section>
    </div>
    ${!withRt && ms.length ? `<p class="note" style="margin:8px 2px 0">Add a free TMDB key in <a href="#" class="toSettings">Settings</a> to see hours watched, posters and genres.</p>` : ''}`;
  $('homeYears').innerHTML = `${[...years()].reverse().map(y => `<button role="tab" data-year="${y}" aria-selected="${CS.period === y}" class="${y === thisYear ? 'now' : ''}">${y}${y === thisYear ? '<i>This year</i>' : ''}</button>`).join('')}<button role="tab" data-year="all" aria-selected="${CS.period === 'all'}">All time</button>`;
  bindCommon($('home'));
  $('homeYears').querySelectorAll('[data-year]').forEach(b => b.onclick = () => { CS.period = b.dataset.year === 'all' ? 'all' : +b.dataset.year; render(); countUp(); });
  const sf = $('setFee'); if (sf) sf.onclick = e => { e.preventDefault(); openSettings(); };
  $('home').querySelectorAll('.toSettings').forEach(a => a.onclick = e => { e.preventDefault(); openSettings(); });
  drawBars($('homeLine'), ser.labels, ser.values, ser.keys.map((k, i) => `${k}: ${plural(ser.values[i], 'movie')}`));
}

function countUp() {
  const el = document.querySelector('.sum-main .big'); if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const txt = el.firstChild && el.firstChild.nodeType === 3 ? el.firstChild : null; if (!txt) return;
  const target = Math.abs(parseFloat(txt.textContent.replace(/[^\d.-]/g, '')) || 0), neg = /^-/.test(txt.textContent), t0 = performance.now();
  const step = t => { const k = Math.min(1, (t - t0) / 450), e = 1 - Math.pow(1 - k, 3); txt.textContent = usd((neg ? -1 : 1) * target * e); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
/* ---------------- DETAIL PAGES ---------------- */
function openDetail(kind) { CS.detail = kind; showView('detail'); window.scrollTo(0, 0); }
function renderDetail() {
  const ms = shown(), k = CS.detail;
  $('detailTitle').textContent = { what: 'What I Watch', when: 'When I Watched', where: 'Where I Watch' }[k];
  let h = stepperHTML();
  if (k === 'what') {
    const fmt = countBy(ms, m => m.format), genres = countBy(ms.flatMap(m => (info(m) || {}).genres || []), g => g);
    const langs = countBy(ms, m => m.language || 'English');
    h += `<div class="tiles">${stat('Unique Formats', fmt.length)}${stat('3D Movies', ms.filter(m => (m.extras || []).includes('3D')).length)}
      ${stat('Movies Watched', ms.length)}${stat('Premium Screens', ms.filter(m => m.format !== 'Standard').length)}
      ${stat('Favorite Genre', genres.length ? genres[0][0] : '—', true)}</div>
      ${secHead('Format mix', '', segHTML('fmt'))}<div class="card">${vbars(fmt, CS.pct.fmt, x => FMT_COLOR[x] || 'var(--f-other)')}</div>
      ${secHead('How each format was found')}<div class="card">${stackHTML(countBy(ms, m => m.formatSource || 'default'), k => ({ you: 'var(--velvet-hi)', screen: 'var(--bulb)', learned: 'var(--f-plf)', auditorium: 'var(--f-imax)', title: 'var(--f-dolby)', price: 'var(--f-other)' }[k] || 'var(--f-std)'), k => FMT_SOURCE[k] || k)}
        <p class="note" style="margin-top:10px">AMC emails don't name the format. Set it on a movie or on the Screens tab, and every other showing in that auditorium follows.</p></div>
      ${secHead('Top genres')}<div class="card">${genres.length ? hbars(genres.slice(0, 10)) : '<div class="empty">Add a TMDB key in Settings to see genres</div>'}</div>
      ${secHead('Languages')}<div class="card">${hbars(langs)}</div>
      ${secHead('Most rewatched')}<div class="card">${hbars(countBy(ms, movieKey).filter(x => x[1] > 1).slice(0, 10).map(([k, v]) => [cleanTitle((ms.find(m => normTitle(m.title) === k) || ms.find(m => movieKey(m) === k)).title), v]))}</div>`;
  } else if (k === 'when') {
    const hb = habits(ms), ser = monthSeries(ms);
    h += `<div class="tiles">${stat('Weekly Streak', hb.weeklyStreak)}${stat('Most Days in a Row', hb.daysInRow)}
      ${stat('Most Frequent Day', hb.favDay)}${stat('Most Frequent Time', hb.favSlot)}${stat('Most in a Day', hb.mostInDay)}${stat('Double Features', hb.doubles)}</div>
      ${secHead('Movies Per Month')}<div class="card line" id="detLine"></div>
      ${secHead('When I Go')}<div class="card">${heatmap(ms)}</div>
      <p class="note" style="margin:10px 4px">Weeks follow A-List weeks (Friday–Thursday).</p>`;
    $('detail').innerHTML = h; bindCommon($('detail'));
    drawBars($('detLine'), ser.labels, ser.values, ser.keys.map((x, i) => `${x}: ${ser.values[i]} movies`)); return;
  } else {
    const th = countBy(ms, m => m.theatre);
    h += `<div class="tiles">${stat('Theaters', th.length)}${stat('Auditoriums', new Set(ms.filter(m => m.auditorium).map(m => m.theatre + '|' + m.auditorium)).size)}
      ${stat('Favorite Seat', (countBy(ms, m => (m.seats || '').split(',')[0].trim())[0] || ['—'])[0])}${stat('Premium Screens', ms.filter(m => m.format !== 'Standard').length)}</div>
      ${secHead('Theaters')}<div class="card">${hbars(th)}</div>
      ${secHead('Favorite Auditoriums')}<div class="card">${hbars(countBy(ms.filter(m => m.auditorium), m => m.theatre.replace(/^AMC /, '') + ' · Aud ' + m.auditorium).slice(0, 8))}</div>
      <div style="margin-top:16px"><button class="btn" id="toScreens" style="width:100%">Open Screens for auditorium notes</button></div>`;
  }
  $('detail').innerHTML = h; bindCommon($('detail'));
  const ts = $('toScreens'); if (ts) ts.onclick = () => showView('screens');
}

/* ---------------- MOVIES ---------------- */
const MOVIE_FILTERS = [['all', 'All Movies'], ['alist', 'A-List'], ['paid', 'Paid'], ['friends', 'For Friends']];
function movieCard(m) {
  const d = m.date, rt = runtime(m);
  const badge = m.access === 'alist' ? 'A-List' : m.access === 'paid' ? 'Paid' : m.access === 'free' ? 'Free' : 'For friends';
  return `<div class="mcard" data-movie="${esc(m.id)}">${poster(m)}<div class="body"><h4>${esc(cleanTitle(m.title) || m.title)}</h4>
    ${rt ? `<div class="rt">${Math.floor(rt / 60)}h ${rt % 60}m</div>` : ''}<div class="th">${esc(m.theatre)}${m.auditorium ? `, auditorium ${esc(m.auditorium)}` : ''}</div>
    <div class="dt">${d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })} at <b>${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</b></div>
    <div class="ft"><span class="fmt" title="${esc(FMT_SOURCE[m.formatSource] || '')}"><i style="background:${FMT_COLOR[m.format] || 'var(--f-other)'}"></i>${esc(fmtLabel(m))}</span><span class="sp" style="flex:1"></span><span class="badge ${m.access === 'alist' ? 'red' : ''}">${badge}</span>${m.language && m.language !== 'English' ? `<span class="badge">${esc(m.language)}</span>` : ''}${m.chain && m.chain !== 'AMC' ? `<span class="badge chain">${esc(m.chain)}</span>` : ''}${m.source === 'manual' ? '<span class="badge">Added by you</span>' : ''}</div></div></div>`;
}
function renderMovies() {
  const q = $('q').value.trim().toLowerCase(), f = CS.user.movieFilter;
  $('movieFilterBtn').innerHTML = ICON.filter + (MOVIE_FILTERS.find(x => x[0] === f) || MOVIE_FILTERS[0])[1];
  const up = CS.movies.filter(m => m.status === 'upcoming' && m.mine).sort((a, b) => a.date - b.date);
  let list = CS.showUpcoming ? up : CS.movies.filter(m => m.status === 'watched' && (f === 'friends' ? m.access === 'friends' : m.mine && (f === 'all' || m.access === f)));
  if (q) list = list.filter(m => (m.title + ' ' + m.theatre + ' ' + fmtLabel(m)).toLowerCase().includes(q));
  $('movies').innerHTML = (CS.showUpcoming
    ? `<div class="rowlink" id="upToggle">${ICON.chevL}<span>Back to all movies</span><span class="sp"></span></div><h3 style="margin:0 4px 12px">Upcoming (${up.length})</h3>`
    : `<div class="rowlink" id="upToggle">${ICON.cal}<span>Upcoming Movies (${up.length})</span><span class="sp"></span>${ICON.chev}</div>`)
    + (list.length ? '<div class="mgrid">' + list.slice(0, CS.movieLimit).map(movieCard).join('') + '</div>' : '<div class="empty">No movies match</div>')
    + (list.length > CS.movieLimit ? `<button class="btn" id="more" style="width:100%">Show more (${list.length - CS.movieLimit})</button>` : '');
  bindCommon($('movies'));
  $('upToggle').onclick = () => { CS.showUpcoming = !CS.showUpcoming; renderMovies(); };
  const more = $('more'); if (more) more.onclick = () => { CS.movieLimit += 60; renderMovies(); };
}
function openMovie(id) {
  const m = CS.movies.find(x => x.id === id); if (!m) return;
  const i = info(m) || {}, d = m.date, q = encodeURIComponent(cleanTitle(m.title));
  sheet(`<div class="sheet-head"><h3>${esc(cleanTitle(m.title) || m.title)}</h3><button class="btn ghost" data-close aria-label="Close">✕</button></div>
    <div style="display:flex;gap:14px">${poster(m, 'big')}<div style="min-width:0">
      <div class="muted">${[i.year, i.runtime ? i.runtime + ' min' : '', (i.genres || []).slice(0, 3).join(', ')].filter(Boolean).join(' · ') || '&nbsp;'}</div>
      <div style="margin-top:10px;font-weight:600">${d.toLocaleDateString('en-US', { weekday: 'short', month: 'long', day: 'numeric', year: 'numeric' })}</div>
      <div class="muted">${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })} · ${esc(m.theatre)}</div>
      <div style="margin-top:10px;font-weight:700"><span class="fmt" style="font-size:15px"><i style="background:${FMT_COLOR[m.format] || 'var(--f-other)'}"></i>${esc(fmtLabel(m))}</span></div>
      <div class="note">${esc(FMT_SOURCE[m.formatSource] || '')}</div>
      <span class="badge ${m.access === 'alist' ? 'red' : ''}">${{ alist: 'A-List', paid: 'Paid', free: 'Free', friends: 'Bought for friends' }[m.access]}</span>${m.status === 'upcoming' ? '<span class="badge">Upcoming</span>' : ''}</div></div>
    <div class="kv"><div><div class="k">Auditorium · Seat</div><div class="v">${m.auditorium ? 'Aud ' + esc(m.auditorium) : '—'}${m.seats ? ' · ' + esc(m.seats) : ''}</div></div>
      <div><div class="k">Ticket value</div><div class="v">${usd(m.price)}</div></div>
      <div><div class="k">A-List saved</div><div class="v" style="color:var(--good)">${usd(m.alistValue + m.feeWaived)}</div></div>
      <div><div class="k">You paid</div><div class="v">${usd(m.myPaid)}</div></div>
      ${m.friendPaid ? `<div><div class="k">For friends</div><div class="v">${usd(m.friendPaid)} · ${m.friendSeats} seat${m.friendSeats === 1 ? '' : 's'}</div></div>` : ''}
      <div><div class="k">Concessions</div><div class="v">${usd(m.concessions || 0)}</div></div>
      <div><div class="k">Language</div><div class="v">${esc(m.language)}</div></div></div>
    ${m.notes ? `<div class="notes" style="cursor:default"><div class="k">Notes</div><div class="v">${esc(m.notes)}</div></div>` : ''}
    <div class="links">${i.id ? `<a href="https://www.themoviedb.org/movie/${i.id}" target="_blank" rel="noopener">TMDB ↗</a>` : ''}<a href="${i.imdb ? 'https://www.imdb.com/title/' + i.imdb : 'https://www.imdb.com/find/?q=' + q}" target="_blank" rel="noopener">IMDb ↗</a><a href="https://letterboxd.com/search/${q}/" target="_blank" rel="noopener">Letterboxd ↗</a></div>
    <div style="display:flex;gap:10px;margin-top:16px"><button class="btn red" id="mEdit" style="flex:1">Edit</button>${m.order ? '' : ''}</div>
    ${m.order ? `<p class="note">From AMC order #${esc(m.order)}</p>` : ''}`);
  $('mEdit').onclick = () => openMovieForm(m);
}

/* auto-decimal money input: typing 1599 gives 15.99 */
function moneyInput(el) {
  let fresh = false; // first keystroke after focusing replaces the old amount
  el.addEventListener('focus', () => { fresh = true; });
  el.addEventListener('beforeinput', e => { if (fresh && e.inputType && e.inputType.startsWith('insert')) el.value = ''; fresh = false; });
  el.addEventListener('input', () => { const dgt = el.value.replace(/\D/g, '').replace(/^0+/, ''); el.value = dgt ? (parseInt(dgt, 10) / 100).toFixed(2) : ''; });
}
function openMovieForm(m) {
  const isNew = !m, manual = !m || m.source === 'manual';
  const x = m || { title: '', showtime: '', theatre: (CS.movies.find(z => z.mine) || {}).theatre || '', auditorium: '', seats: '', format: 'Standard', extras: [], access: 'alist', price: 0, myPaid: 0, concessions: 0, language: 'English', notes: '' };
  const dt = x.showtime ? new Date(x.showtime) : new Date();
  const theaters = [...new Set(CS.movies.map(z => z.theatre))].sort();
  const money = v => v ? Number(v).toFixed(2) : '';
  sheet(`<div class="sheet-head"><h3>${isNew ? 'Add a movie' : 'Edit movie'}</h3><button class="btn ghost" data-close aria-label="Close">✕</button></div>
    <div class="form">
      <div class="field"><label>Movie</label><input id="fTitle" value="${esc(x.title)}" ${manual ? '' : 'readonly'} autocomplete="off" placeholder="Movie title"><div id="fSuggest"></div></div>
      <div class="two"><div class="field"><label>Date</label><input type="date" id="fDate" value="${dayKey(dt)}" ${manual ? '' : 'disabled'}></div>
        <div class="field"><label>Time</label><input type="time" id="fTime" value="${pad(dt.getHours())}:${pad(dt.getMinutes())}" ${manual ? '' : 'disabled'}></div></div>
      <div class="field"><label>Theater</label><input id="fTheatre" list="thList" value="${esc(x.theatre)}" ${manual ? '' : 'readonly'}><datalist id="thList">${theaters.map(t => `<option value="${esc(t)}">`).join('')}</datalist></div>
      <div class="two"><div class="field"><label>Auditorium</label><input id="fAud" value="${esc(x.auditorium)}" inputmode="numeric"></div>
        <div class="field"><label>Seat(s)</label><input id="fSeats" value="${esc(x.seats)}" placeholder="G10"></div></div>
      <div class="field"><label>Format</label><select id="fFormat">${FORMATS.map(f => `<option ${f === x.format ? 'selected' : ''}>${f}</option>`).join('')}</select></div>
      <div class="field"><label>Extras</label><div class="chips" id="fExtras">${EXTRAS.map(e => `<button type="button" class="chip-t" aria-pressed="${(x.extras || []).includes(e)}">${e}</button>`).join('')}</div></div>
      ${manual ? `<div class="field"><label>How you got in</label><div class="chips" id="fAccess">${[['alist', 'A-List'], ['paid', 'Paid'], ['free', 'Free / gift']].map(([k, l]) => `<button type="button" class="chip-t" data-k="${k}" aria-pressed="${x.access === k}">${l}</button>`).join('')}</div></div>
      <div class="two"><div class="field"><label>Ticket value ($)</label><input id="fPrice" inputmode="numeric" value="${money(x.price)}" placeholder="15.99"></div>
        <div class="field"><label>You paid ($)</label><input id="fPaid" inputmode="numeric" value="${money(x.myPaid)}" placeholder="0.00"></div></div>` : ''}
      <div class="two"><div class="field"><label>Concessions ($)</label><input id="fConc" inputmode="numeric" value="${money(x.concessions)}" placeholder="0.00"></div>
        <div class="field"><label>Language</label><input id="fLang" value="${esc(x.language)}"></div></div>
      <div class="field"><label>Notes</label><textarea id="fNotes">${esc(x.notes)}</textarea></div>
      <button class="btn red" id="fSave">${isNew ? 'Add movie' : 'Save changes'}</button>
      ${isNew ? '' : `<button class="btn danger" id="fDel">${manual ? 'Delete movie' : 'Hide this movie'}</button>`}
      ${!isNew && !manual && CS.user.edits[m.id] ? '<button class="btn ghost" id="fReset">Undo my edits</button>' : ''}
    </div>`);
  ['fPrice', 'fPaid', 'fConc'].forEach(id => $(id) && moneyInput($(id)));
  $('fExtras').querySelectorAll('button').forEach(b => b.onclick = () => b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'));
  if ($('fAccess')) $('fAccess').querySelectorAll('button').forEach(b => b.onclick = () => $('fAccess').querySelectorAll('button').forEach(o => o.setAttribute('aria-pressed', o === b)));
  let pickedId = x.tmdbId || null, timer = null;
  if (manual && CS.user.tmdbKey) $('fTitle').oninput = () => {
    pickedId = null; clearTimeout(timer); const v = $('fTitle').value.trim(); if (v.length < 2) { $('fSuggest').innerHTML = ''; return; }
    timer = setTimeout(async () => {
      try {
        const res = (await TMDB.search(v)).slice(0, 6);
        $('fSuggest').innerHTML = res.length ? `<div class="suggest">${res.map(r => `<div data-id="${r.id}" data-t="${esc(r.title)}">${esc(r.title)} <span class="muted">${(r.release_date || '').slice(0, 4)}</span></div>`).join('')}</div>` : '';
        $('fSuggest').querySelectorAll('[data-id]').forEach(d => d.onclick = () => { $('fTitle').value = d.dataset.t; pickedId = +d.dataset.id; $('fSuggest').innerHTML = ''; });
      } catch (e) { $('fSuggest').innerHTML = ''; }
    }, 300);
  };
  const num = id => $(id) ? parseFloat($(id).value) || 0 : 0;
  $('fSave').onclick = () => {
    const extras = [...$('fExtras').querySelectorAll('button')].filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.textContent);
    const common = { auditorium: $('fAud').value.trim(), seats: $('fSeats').value.trim(), format: $('fFormat').value, extras, concessions: num('fConc'), language: $('fLang').value.trim() || 'English', notes: $('fNotes').value.trim() };
    if (manual) {
      const title = $('fTitle').value.trim(); if (!title) { $('fTitle').focus(); return; }
      const access = ($('fAccess').querySelector('[aria-pressed=true]') || {}).dataset?.k || 'alist';
      const rec = Object.assign({ id: isNew ? 'm:' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) : m.id, title, showtime: `${$('fDate').value}T${$('fTime').value || '19:00'}:00`, theatre: $('fTheatre').value.trim() || 'Unknown theater', access, price: num('fPrice'), myPaid: access === 'paid' ? (num('fPaid') || num('fPrice')) : 0, tmdbId: pickedId || undefined }, common);
      if (isNew) CS.user.manual.push(rec); else CS.user.manual = CS.user.manual.map(z => z.id === rec.id ? rec : z);
    } else {
      if (common.format === x.format && !(CS.user.edits[m.id] || {}).format) delete common.format; // only keep a format you actually changed
      CS.user.edits[m.id] = Object.assign({}, CS.user.edits[m.id], common);
    }
    CS.save(); refresh(); closeSheet();
    if (CS.user.tmdbKey) TMDB.enrich().then(refresh).catch(() => { });
  };
  const del = $('fDel'); if (del) del.onclick = () => {
    if (del.dataset.armed !== '1') { del.dataset.armed = '1'; del.textContent = manual ? 'Tap again to delete' : 'Tap again to hide'; return; }
    if (manual) CS.user.manual = CS.user.manual.filter(z => z.id !== m.id); else CS.user.edits[m.id] = Object.assign({}, CS.user.edits[m.id], { hidden: true });
    CS.save(); refresh(); closeSheet();
  };
  const rs = $('fReset'); if (rs) rs.onclick = () => { delete CS.user.edits[m.id]; CS.save(); refresh(); closeSheet(); };
}

/* ---------------- SCREENS ---------------- */
function renderScreens() {
  const mine = CS.movies.filter(m => m.mine && m.status === 'watched');
  const visits = countBy(mine, m => m.theatre);
  const extraTh = Object.keys(CS.user.theaters).concat(Object.keys(CS.user.auds).map(k => k.split('|')[0]));
  const theaters = [...new Set(visits.map(v => v[0]).concat(extraTh))];
  if (!CS.screenTheater || !theaters.includes(CS.screenTheater)) CS.screenTheater = theaters[0] || null;
  $('screenSortBtn').innerHTML = ICON.filter + (CS.user.audSort === 'visits' ? 'By Visits' : 'By Number');
  if (!CS.screenTheater) { $('screens').innerHTML = '<div class="empty">No theaters yet. Add a movie to get started.</div>'; return; }
  const T = CS.screenTheater, tn = (CS.user.theaters[T] || {}).notes || '';
  const here = mine.filter(m => m.theatre === T);
  const auds = [...new Set(here.filter(m => m.auditorium).map(m => m.auditorium).concat(Object.keys(CS.user.auds).filter(k => k.startsWith(T + '|')).map(k => k.split('|')[1])))];
  const rows = auds.map(a => {
    const ms = here.filter(m => m.auditorium === a), u = CS.user.auds[audKey(T, a)] || {};
    return { a, ms, u, fmt: u.format || (countBy(ms, m => m.format)[0] || ['Standard'])[0], seat: u.seat || (countBy(ms, m => (m.seats || '').split(',')[0].trim())[0] || [''])[0] };
  }).sort((x, y) => CS.user.audSort === 'visits' ? y.ms.length - x.ms.length : (parseInt(x.a) || 0) - (parseInt(y.a) || 0) || x.a.localeCompare(y.a));
  $('screens').innerHTML = `<div class="th-picker"><span>${esc(T)}</span>${ICON.down}<select id="thSel" aria-label="Choose theater">${theaters.map(t => `<option ${t === T ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div>
    <div class="notes" id="thNotes"><div class="k">Notes</div><div class="v">${tn ? esc(tn) : '<span class="muted">Tap to add notes about this theater</span>'}</div></div>
    <p class="note" style="margin:-8px 4px 16px">${here.length} visit${here.length === 1 ? '' : 's'} · ${rows.length} auditorium${rows.length === 1 ? '' : 's'}</p>
    <div class="agrid">${rows.map(r => `<div class="acard" data-aud="${esc(r.a)}">${poster(r.ms[0])}<div class="body"><h4>Auditorium ${esc(r.a)}<span class="fmt"><i style="background:${FMT_COLOR[r.fmt] || 'var(--f-other)'}"></i>${esc(fmtShort(r.fmt))}</span></h4>
      ${r.u.projector ? `<div class="ln">${esc(r.u.projector)}</div>` : ''}
      ${r.u.w && r.u.h ? `<div class="ln">Screen Size: ${(+r.u.w).toFixed(1)} ft × ${(+r.u.h).toFixed(1)} ft${r.u.ar ? ' · AR ' + esc(r.u.ar) : ''}</div>` : (r.u.ar ? `<div class="ln">AR ${esc(r.u.ar)}</div>` : '')}
      ${r.seat ? `<div class="fav">Favorite Seat: ${esc(r.seat)}</div>` : ''}<div class="ln">${r.ms.length} movie${r.ms.length === 1 ? '' : 's'} here${r.u.notes ? ' · ' + esc(r.u.notes) : ''}</div></div><div class="chev">${ICON.chev.replace('<svg', '<svg width="18" height="18"')}</div></div>`).join('') || '<div class="empty">No auditoriums recorded yet. Tap + to add one.</div>'}</div>`;
  $('thSel').onchange = e => { CS.screenTheater = e.target.value; renderScreens(); };
  $('thNotes').onclick = () => {
    sheet(`<div class="sheet-head"><h3>Theater notes</h3><button class="btn ghost" data-close aria-label="Close">✕</button></div><div class="form"><div class="field"><label>${esc(T)}</label><textarea id="tnText" placeholder="e.g. Auditoriums 17–24 are Dine-In">${esc(tn)}</textarea></div><button class="btn red" id="tnSave">Save</button></div>`);
    $('tnSave').onclick = () => { CS.user.theaters[T] = Object.assign({}, CS.user.theaters[T], { notes: $('tnText').value.trim() }); CS.save(); closeSheet(); renderScreens(); };
  };
  $('screens').querySelectorAll('[data-aud]').forEach(c => c.onclick = () => openAud(T, c.dataset.aud));
}
function openAud(T, a) {
  const isNew = a == null, key = isNew ? null : audKey(T, a), u = isNew ? {} : (CS.user.auds[key] || {});
  const ms = isNew ? [] : CS.movies.filter(m => m.mine && m.status === 'watched' && m.theatre === T && m.auditorium === a);
  const seat = (countBy(ms, m => (m.seats || '').split(',')[0].trim())[0] || [''])[0];
  sheet(`<div class="sheet-head"><h3>${isNew ? 'Add auditorium' : 'Auditorium ' + esc(a)}</h3><button class="btn ghost" data-close aria-label="Close">✕</button></div>
    <p class="note" style="margin:-6px 0 12px">${esc(T)}</p>
    <div class="form">
      ${isNew ? `<div class="field"><label>Theater</label><input id="aTh" value="${esc(T || '')}"></div><div class="field"><label>Auditorium number</label><input id="aNum" inputmode="numeric"></div>` : ''}
      <div class="two"><div class="field"><label>Format</label><select id="aFmt"><option value="">Auto (from your movies)</option>${FORMATS.map(f => `<option ${u.format === f ? 'selected' : ''}>${f}</option>`).join('')}</select></div>
        <div class="field"><label>Projector / sound</label><input id="aProj" value="${esc(u.projector || '')}" placeholder="Laser"></div></div>
      <div class="two"><div class="field"><label>Screen width (ft)</label><input id="aW" inputmode="decimal" value="${esc(u.w || '')}"></div><div class="field"><label>Screen height (ft)</label><input id="aH" inputmode="decimal" value="${esc(u.h || '')}"></div></div>
      <div class="two"><div class="field"><label>Aspect ratio</label><input id="aAR" value="${esc(u.ar || '')}" placeholder="1.85"></div><div class="field"><label>Favorite seat</label><input id="aSeat" value="${esc(u.seat || '')}" placeholder="${esc(seat || 'G10')}"></div></div>
      <div class="field"><label>Notes</label><textarea id="aNotes" placeholder="N is the first balcony row…">${esc(u.notes || '')}</textarea></div>
      <button class="btn red" id="aSave">Save</button>
    </div>
    ${ms.length ? `<div class="sec" style="margin-top:20px"><h3 style="font-size:17px">Movies watched here (${ms.length})</h3></div>${ms.slice(0, 40).map(movieCard).join('')}` : ''}`);
  $('aSave').onclick = () => {
    const T2 = isNew ? $('aTh').value.trim() : T, a2 = isNew ? $('aNum').value.trim() : a; if (!T2 || !a2) return;
    CS.user.auds[audKey(T2, a2)] = { format: $('aFmt').value, projector: $('aProj').value.trim(), w: $('aW').value.trim(), h: $('aH').value.trim(), ar: $('aAR').value.trim(), seat: $('aSeat').value.trim(), notes: $('aNotes').value.trim() };
    CS.screenTheater = T2; CS.save(); closeSheet(); renderScreens();
  };
  bindCommon($('sheet'));
}

/* ---------------- SETTINGS ---------------- */
function openSettings() {
  const fees = (CS.user.fees.length ? CS.user.fees : [{ from: '', fee: 0 }]);
  const cached = Object.values(CS.tmdb).filter(v => !v.none).length;
  const G = window.CS_GMAIL || {};
  sheet(`<div class="sheet-head"><h3>Settings</h3><button class="btn ghost" data-close aria-label="Close">✕</button></div>
    <div class="card"><h3 style="margin:0 0 4px;font-size:17px">A-List membership</h3><p class="note">Your monthly price, and when it changed. Used for subscription fees and net savings.</p>
      <div id="feeRows" class="form" style="margin-top:12px">${fees.map((f, i) => `<div class="two" data-fee="${i}"><div class="field"><label>From month</label><input type="month" value="${esc(f.from)}"></div><div class="field"><label>Monthly fee ($)</label><input inputmode="numeric" value="${f.fee ? f.fee.toFixed(2) : ''}" placeholder="22.99"></div></div>`).join('')}</div>
      <div style="display:flex;gap:8px;margin-top:10px"><button class="btn" id="feeAdd">+ Price change</button><button class="btn red" id="feeSave" style="flex:1">Save</button></div></div>
    <div class="card" style="margin-top:12px"><h3 style="margin:0 0 4px;font-size:17px">Posters, runtimes &amp; genres</h3><p class="note">Uses a free TMDB API key (themoviedb.org › Settings › API). Stored only on this device.</p>
      <div class="field" style="margin-top:10px"><input id="tmdbKey" value="${esc(CS.user.tmdbKey)}" placeholder="TMDB API key or read access token" autocomplete="off"></div>
      <div style="display:flex;gap:8px;margin-top:10px"><button class="btn red" id="tmdbGo" style="flex:1">Save &amp; fetch details</button></div>
      <div class="status" id="tmdbStatus">${cached ? cached + ' movies matched so far.' : ''}</div>
      <p class="note" style="font-size:11px">This product uses the TMDB API but is not endorsed or certified by TMDB.</p></div>
    <div class="card" style="margin-top:12px"><h3 style="margin:0 0 4px;font-size:17px">Google account</h3><p class="note">${G.configured ? 'Sign in on each device to see the same data everywhere. Your data is saved in a private app folder in your Google Drive, and the app reads only AMC and Marcus ticket emails.' : 'Not configured in this build (config.js).'}</p>
      <button class="btn red" id="gSync" style="margin-top:10px;width:100%" ${G.configured ? '' : 'disabled'}>${G.linked && G.linked() ? 'Sync now' : 'Sign in with Google'}</button>
      ${CS.extra.syncedAt ? `<p class="note">Last synced ${new Date(CS.extra.syncedAt).toLocaleString()}</p>` : ''}</div>
    <div class="card" style="margin-top:12px"><h3 style="margin:0 0 4px;font-size:17px">Your data</h3><p class="note">${CS.base.demo ? 'You are viewing demo data.' : CS.movies.filter(m => m.mine).length + ' of your movies saved on this device.'} Nothing is uploaded.</p>
      <div class="chips" style="margin-top:10px"><label class="chip-t" style="cursor:pointer">Import file<input type="file" id="dImport" accept="application/json,.json" hidden></label><button class="chip-t" id="dExport">Export file</button><button class="chip-t" id="dReset">Reset to demo</button></div></div>`);
  $('feeAdd').onclick = () => { CS.user.fees = readFees().concat([{ from: '', fee: 0 }]); openSettings(); };
  $('feeRows').querySelectorAll('input[inputmode=numeric]').forEach(moneyInput);
  $('feeSave').onclick = () => { CS.user.fees = readFees().filter(f => f.from && f.fee > 0); CS.save(); refresh(); closeSheet(); };
  $('tmdbGo').onclick = async () => {
    CS.user.tmdbKey = $('tmdbKey').value.trim(); CS.save();
    if (!CS.user.tmdbKey) { $('tmdbStatus').textContent = 'Enter a key first.'; return; }
    $('tmdbGo').disabled = true;
    try {
      const r = await TMDB.enrich((d, t) => { $('tmdbStatus').textContent = `Looking up movie ${d} of ${t}…`; });
      $('tmdbStatus').textContent = r.total ? `Matched ${r.found} of ${r.total} new titles.` : 'Everything is already up to date.'; refresh();
    } catch (e) { $('tmdbStatus').textContent = e.message === 'bad_key' ? 'TMDB rejected that key — check it and try again.' : 'Couldn’t reach TMDB right now.'; }
    $('tmdbGo').disabled = false;
  };
  $('gSync').onclick = () => { closeSheet(); if (window.CS_CLOUD) window.CS_CLOUD.sync(true); else if (G.sync) G.sync(); };
  $('dExport').onclick = exportData;
  $('dImport').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { importData(JSON.parse(await f.text())); closeSheet(); } catch (err) { CS.status('That file couldn’t be imported: ' + err.message); closeSheet(); } };
  $('dReset').onclick = () => {
    const b = $('dReset'); if (b.dataset.armed !== '1') { b.dataset.armed = '1'; b.textContent = 'Tap again to erase'; return; }
    ['cs-data', 'cs-extra', 'cs-user', 'cs-gmail-linked'].forEach(k => { try { localStorage.removeItem(k); } catch (e) { } }); location.reload();
  };
}
function readFees() { return [...document.querySelectorAll('[data-fee]')].map(r => { const [m, f] = r.querySelectorAll('input'); return { from: m.value, fee: parseFloat(f.value) || 0 }; }); }
function exportData() {
  const out = { app: 'cinesavings', version: 2, generated: dayKey(new Date()), base: CS.base, extra: CS.extra, user: Object.assign({}, CS.user, { tmdbKey: '' }) };
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(out)], { type: 'application/json' }));
  a.download = `cinesavings-${dayKey(new Date())}.json`; document.body.appendChild(a); a.click(); a.remove();
}
function importData(j) {
  if (j.app === 'cinesavings' && j.base) { CS.base = Object.assign({}, j.base, { demo: false }); CS.extra = j.extra || CS.extra; CS.user = Object.assign(CS.user, j.user, { tmdbKey: CS.user.tmdbKey }); }
  else if (Array.isArray(j.rows)) { CS.base = Object.assign({ other: [], knownThreads: [], lastEmail: '2000-01-01', std: {} }, j, { demo: false }); CS.extra = { rows: [], cancels: [], other: [], threads: [], lastEmail: CS.base.lastEmail, syncedAt: null }; }
  else if (Array.isArray(j.showings)) {
    CS.base = { generated: j.generated, rows: j.showings.filter(r => r.status !== 'cancelled'), other: j.other_purchases || [], knownThreads: [], std: {}, demo: false,
      lastEmail: j.showings.reduce((m, r) => (r.showtime || '').slice(0, 10) > m ? r.showtime.slice(0, 10) : m, '2000-01-01') };
    CS.extra = { rows: [], cancels: [], other: [], threads: [], lastEmail: CS.base.lastEmail, syncedAt: null };
  } else throw new Error('Unrecognised file');
  CS.save(); refresh(); CS.status(`Imported ${CS.movies.filter(m => m.mine).length} of your movies.`);
}

/* ---------------- sheet, navigation ---------------- */
function sheet(html) { $('sheet').innerHTML = '<div class="grab"></div>' + html; $('sheetBg').classList.add('on'); $('sheet').scrollTop = 0; $('sheet').querySelectorAll('[data-close]').forEach(b => b.onclick = closeSheet); }
function closeSheet() { $('sheetBg').classList.remove('on'); }
$('sheetBg').onclick = e => { if (e.target.id === 'sheetBg') closeSheet(); };
addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });
function showView(v) {
  CS.tab = v;
  document.querySelectorAll('.view').forEach(s => s.classList.toggle('on', s.id === 'v-' + v));
  const tab = v === 'detail' ? 'home' : v;
  document.querySelectorAll('nav.tabs button').forEach(b => b.toggleAttribute('aria-current', b.dataset.tab === tab) || b.removeAttribute('aria-current'));
  document.querySelectorAll('nav.tabs button').forEach(b => { if (b.dataset.tab === tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  render();
}
document.querySelectorAll('nav.tabs button[data-tab]').forEach(b => b.onclick = () => { if (b.dataset.tab === 'movies') CS.showUpcoming = false; showView(b.dataset.tab); window.scrollTo(0, 0); });
$('btnBack').onclick = () => showView('home');
$('btnSettings').onclick = openSettings;
$('btnSettingsNav').onclick = openSettings;
document.querySelectorAll('.addBtn').forEach(b => b.onclick = () => openMovieForm(null));
$('addAudBtn').onclick = () => openAud(CS.screenTheater, null);
$('screenSortBtn').onclick = () => { CS.user.audSort = CS.user.audSort === 'visits' ? 'number' : 'visits'; CS.save(); renderScreens(); };
document.querySelectorAll('.filterBtn').forEach(b => b.onclick = () => {
  sheet(`<div class="sheet-head"><h3>Show</h3><button class="btn ghost" data-close aria-label="Close">✕</button></div><div class="menu">
    <button data-f="alist" aria-pressed="${CS.user.filter === 'alist'}">A-List Only<div class="note">Movies you saw with your A-List reservation</div></button>
    <button data-f="all" aria-pressed="${CS.user.filter === 'all'}">All Movies<div class="note">Also paid and free movies you logged</div></button></div>`);
  $('sheet').querySelectorAll('[data-f]').forEach(o => o.onclick = () => { CS.user.filter = o.dataset.f; CS.save(); closeSheet(); render(); });
});
$('movieFilterBtn').onclick = () => {
  sheet(`<div class="sheet-head"><h3>Movies</h3><button class="btn ghost" data-close aria-label="Close">✕</button></div><div class="menu">${MOVIE_FILTERS.map(([k, l]) => `<button data-f="${k}" aria-pressed="${CS.user.movieFilter === k}">${l}</button>`).join('')}</div>`);
  $('sheet').querySelectorAll('[data-f]').forEach(o => o.onclick = () => { CS.user.movieFilter = o.dataset.f; CS.showUpcoming = false; CS.movieLimit = 60; CS.save(); closeSheet(); renderMovies(); });
};
$('q').oninput = () => { CS.movieLimit = 60; renderMovies(); };
addEventListener('resize', () => { clearTimeout(window._rt); window._rt = setTimeout(render, 150); });

function render() {
  document.querySelectorAll('.filterBtn').forEach(b => b.innerHTML = ICON.filter + filterLabel());
  if (CS.tab === 'home') renderHome();
  else if (CS.tab === 'detail') renderDetail();
  else if (CS.tab === 'movies') renderMovies();
  else renderScreens();
  $('foot').innerHTML = (CS.base.demo ? 'Demo data — open Settings to connect Gmail or import your history.<br>' : '') + (CS.user.tmdbKey ? 'Movie data from TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB.<br>' : '') + 'Cinesavings is not affiliated with AMC Theatres or Marcus Theatres.<span class="brand-credit">Product of M7 FOUNDRY</span>';
}
function refresh() { buildMovies(); render(); }
CS.refresh = refresh;
buildMovies();
(function pinYear() { const y = new Date().getFullYear(), ys = years(); CS.period = ys.includes(y) ? y : (ys[ys.length - 1] || 'all'); })();
if (!CS.user.v3) { CS.user.filter = 'all'; CS.user.v3 = 1; CS.save(); } // count paid and non-AMC movies too
if (!(CS.user.fees || []).length && CS.base.demo) CS.user.fees = [{ from: '2025-01', fee: 22.99 }];
// Your A-List price history (config.js) is saved as your membership prices once, on every device.
if (!CS.base.demo && PLAN.prices.length && CS.user.planV !== 1) {
  const mine = (CS.user.fees || []).filter(f => f.from && f.fee > 0);
  const known = PLAN.prices.map(p => ({ from: p.from, fee: p.fee }));
  if (!mine.length || mine[0].from > known[0].from || mine.every(f => known.some(k => k.from === f.from && k.fee === f.fee))) CS.user.fees = known;
  CS.user.planV = 1; CS.save();
}
render();
if (CS.user.tmdbKey) TMDB.enrich().then(r => { if (r.found) refresh(); }).catch(() => { });
