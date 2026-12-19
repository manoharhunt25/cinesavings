/* Cinesavings — keeps the same data on every device.
   Your data (movies, edits, settings, TMDB key) is saved as one file in the hidden app folder of
   your own Google Drive (drive.appdata scope: only this app can see it). Newest copy wins. */
(function () {
  const CS = window.CS, G = window.CS_GOOGLE, FILE = 'cinesavings.json';
  if (!G || !G.configured) return;
  let fileId = null, timer = null, busy = false, pulled = false, lastOk = null;
  const meta = () => { try { return JSON.parse(localStorage.getItem('cs-meta')) || {}; } catch (e) { return {}; } };
  const setMeta = m => { try { localStorage.setItem('cs-meta', JSON.stringify(Object.assign(meta(), m))); } catch (e) { } };
  const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } };

  async function drive(path, opts = {}) {
    const t = await G.getToken(false);
    const r = await fetch('https://www.googleapis.com/' + path, Object.assign({}, opts, { headers: Object.assign({ Authorization: 'Bearer ' + t }, opts.headers || {}) }));
    if (r.status === 401) { G.reset(); throw Object.assign(new Error('expired'), { code: 'expired' }); }
    if (!r.ok) { const detail = await r.text(); throw Object.assign(new Error('drive_' + r.status), { code: /accessNotConfigured|has not been used|is disabled/.test(detail) ? 'drive_off' : 'drive_' + r.status, detail }); }
    return r;
  }
  async function find() {
    if (fileId) return fileId;
    const r = await drive('drive/v3/files?spaces=appDataFolder&fields=files(id,modifiedTime)&q=' + encodeURIComponent(`name='${FILE}'`));
    const j = await r.json(); fileId = ((j.files || [])[0] || {}).id || null; return fileId;
  }
  async function push() {
    if (CS.base.demo) return;
    const body = JSON.stringify({ app: 'cinesavings', version: 3, updatedAt: meta().updatedAt || Date.now(), base: CS.base, extra: CS.extra, user: CS.user });
    const id = await find();
    if (id) await drive(`upload/drive/v3/files/${id}?uploadType=media`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body });
    else {
      const b = 'cs' + Date.now();
      const mp = `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name: FILE, parents: ['appDataFolder'] })}\r\n--${b}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${b}--`;
      const r = await drive('upload/drive/v3/files?uploadType=multipart&fields=id', { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + b }, body: mp });
      fileId = (await r.json()).id;
    }
    setMeta({ dirty: false, pushedAt: Date.now() }); lastOk = Date.now(); paint();
  }
  /* Merge the cloud copy with this device's copy. Movie records are combined (a showing is never lost),
     cancellations are combined, and for settings the copy that was changed most recently wins.
     Demo data is never merged in. */
  const rowKey = r => r.order + '|' + r.title + '|' + r.showtime;
  const union = (a, b, k) => { const m = new Map(); (a || []).forEach(x => m.set(k(x), x)); (b || []).forEach(x => { if (!m.has(k(x))) m.set(k(x), x); }); return [...m.values()]; };
  const isDemoFees = f => !f || !f.length || (f.length === 1 && f[0].from === '2025-01' && f[0].fee === 22.99);
  function merge(L, R) {
    const lb = L.base && !L.base.demo ? L.base : null, rb = R.base && !R.base.demo ? R.base : null;
    const base = Object.assign({}, rb || {}, lb || {}, { demo: false });
    base.rows = union(lb ? lb.rows : [], rb ? rb.rows : [], rowKey);
    base.other = union(lb ? lb.other : [], rb ? rb.other : [], o => o.order || JSON.stringify(o));
    base.knownThreads = [...new Set([].concat(lb && lb.knownThreads || [], rb && rb.knownThreads || []))];
    base.std = Object.assign({}, rb && rb.std, lb && lb.std);
    base.lastEmail = [lb && lb.lastEmail, rb && rb.lastEmail].filter(Boolean).sort().pop() || '2000-01-01';
    const le = (lb && L.extra) || {}, re = (rb && R.extra) || {};
    const extra = {
      rows: union(le.rows, re.rows, rowKey), cancels: [...new Set([].concat(le.cancels || [], re.cancels || []))],
      other: union(le.other, re.other, o => o.order || JSON.stringify(o)), threads: [...new Set([].concat(le.threads || [], re.threads || []))],
      lastEmail: [le.lastEmail, re.lastEmail, base.lastEmail].filter(Boolean).sort().pop(), syncedAt: [le.syncedAt, re.syncedAt].filter(Boolean).sort().pop() || null
    };
    const rNewer = (R.updatedAt || 0) > (L.updatedAt || 0);
    const nu = (rNewer ? R.user : L.user) || {}, ou = (rNewer ? L.user : R.user) || {};
    const user = Object.assign({}, ou, nu);
    user.edits = Object.assign({}, ou.edits, nu.edits);
    user.manual = union(nu.manual, ou.manual, x => x.id);
    user.auds = Object.assign({}, ou.auds, nu.auds); user.theaters = Object.assign({}, ou.theaters, nu.theaters);
    user.fees = !isDemoFees(nu.fees) ? nu.fees : !isDemoFees(ou.fees) ? ou.fees : (nu.fees || []);
    user.tmdbKey = nu.tmdbKey || ou.tmdbKey || '';
    return { base, extra, user };
  }
  async function pull() {
    const id = await find(); if (!id) return 'none';
    const j = await (await drive(`drive/v3/files/${id}?alt=media`)).json();
    const m = meta();
    const out = merge({ base: CS.base, extra: CS.extra, user: CS.user, updatedAt: m.updatedAt || 0 }, j);
    const before = JSON.stringify([CS.base.rows.length, CS.extra.rows.length, CS.extra.cancels.length, CS.user]);
    CS.base = out.base; CS.extra = out.extra; CS.user = Object.assign(CS.user, out.user);
    put('cs-data', CS.base); put('cs-extra', CS.extra); put('cs-user', CS.user);
    setMeta({ updatedAt: Math.max(m.updatedAt || 0, j.updatedAt || 0), dirty: true }); lastOk = Date.now();
    CS.refresh();
    if (CS.user.tmdbKey && typeof TMDB !== 'undefined') TMDB.enrich().then(r => { if (r.found) CS.refresh(); }).catch(() => { });
    return before === JSON.stringify([CS.base.rows.length, CS.extra.rows.length, CS.extra.cancels.length, CS.user]) ? 'same' : 'pulled';
  }

  // Every save marks the data changed; once this device has pulled, changes upload a few seconds later.
  const save = CS.save;
  CS.save = function () {
    save();
    if (CS.base.demo) return;
    setMeta({ updatedAt: Date.now(), dirty: true }); paint();
    clearTimeout(timer);
    timer = setTimeout(() => { if (pulled && G.hasToken()) push().catch(e => { console.warn(e); paint(); }); }, 2500);
  };

  async function syncAll(interactive) {
    if (busy) return; busy = true; paint();
    try {
      await G.getToken(interactive);
      CS.status('Syncing your data…');
      const r = await pull(); pulled = true;
      if (window.CS_GMAIL) await window.CS_GMAIL.sync({ quiet: true });
      if (!CS.base.demo) await push(); // upload the merged copy
      lastOk = Date.now();
      CS.status(r === 'pulled' ? 'Synced with your other device.' : 'Synced.');
      setTimeout(() => CS.status(''), 4000);
    } catch (e) {
      console.warn(e);
      const why = { drive_off: 'Cloud sync isn’t switched on for this app yet (Google Drive API)', popup_closed: 'Sign-in was closed', popup_failed: 'Sign-in popup was blocked — tap sync again', access_denied: 'Google access was declined', scope: 'Allow Google Drive app storage to sync across devices', expired: 'Google session expired — tap sync again' }[e.code];
      CS.status((why || 'Couldn’t sync right now') + '.');
    } finally { busy = false; paint(); }
  }

  const ago = t => { const s = Math.round((Date.now() - t) / 1000); return s < 60 ? 'just now' : s < 3600 ? Math.round(s / 60) + ' min ago' : new Date(t).toLocaleString(); };
  function paint() {
    const b = document.getElementById('btnSync'); if (!b) return;
    const m = meta(), need = !G.linked() || !lastOk || m.dirty;
    b.classList.toggle('spin', busy); b.classList.toggle('need', need);
    b.title = busy ? 'Syncing…' : !G.linked() ? 'Sign in with Google to sync across devices' : lastOk ? `Synced ${ago(lastOk)}${m.dirty ? ' · changes waiting' : ''}` : 'Tap to sync';
    b.setAttribute('aria-label', b.title);
  }
  const btn = document.getElementById('btnSync');
  if (btn) btn.onclick = () => syncAll(!G.linked() || !G.hasDrive());
  // On a device that is already signed in, sync on the first tap (browsers only allow the Google popup after a tap).
  if (G.linked()) {
    const first = () => { removeEventListener('pointerdown', first, true); if (!pulled) syncAll(false); };
    addEventListener('pointerdown', first, true);
  }
  paint(); setInterval(paint, 30000);
  window.CS_CLOUD = { sync: syncAll, push, pull };
})();
