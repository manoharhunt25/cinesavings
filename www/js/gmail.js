/* Cinesavings — Gmail sync (Google Identity Services + Gmail REST API) and the Data panel.
   Requires window.CS_CONFIG.googleClientId (see config.js and docs/GMAIL_SETUP.md).
   Uses globals from app.js: BASE, EXTRA, rebuild, render, store, $ ; and parseMessage from parser.js. */

const CS_CONFIG = window.CS_CONFIG || {};
const GMAIL_SCOPE = 'https://www.googleapis.com/auth/gmail.readonly';
const AMC_QUERY = 'from:amctheatres.com (subject:"Order Number" OR subject:Cancelation OR subject:Refund)';
let SYNCING = false, tokenClient = null, accessToken = null, tokenExpiry = 0;

const msg = t => { $('syncMsg').textContent = t; };
const today = () => new Date().toISOString().slice(0, 10);

function saveAll() {
  store.set('cs-data', JSON.stringify(BASE));
  store.set('cs-extra', JSON.stringify(EXTRA));
}

/* ---------- Google sign-in ---------- */
function loadGis() {
  if (window.google && google.accounts && google.accounts.oauth2) return Promise.resolve();
  return new Promise((ok, fail) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.onload = ok; s.onerror = () => fail(new Error('Google sign-in could not load'));
    document.head.appendChild(s);
  });
}
async function getToken(interactive) {
  if (accessToken && Date.now() < tokenExpiry - 60000) return accessToken;
  if (!CS_CONFIG.googleClientId) throw Object.assign(new Error('not_configured'), { code: 'not_configured' });
  await loadGis();
  return new Promise((ok, fail) => {
    tokenClient = google.accounts.oauth2.initTokenClient({
      client_id: CS_CONFIG.googleClientId,
      scope: GMAIL_SCOPE,
      callback: r => {
        if (r.error) return fail(Object.assign(new Error(r.error), { code: r.error }));
        accessToken = r.access_token; tokenExpiry = Date.now() + (r.expires_in || 3600) * 1000;
        store.set('cs-gmail-linked', '1'); ok(accessToken);
      },
      error_callback: e => fail(Object.assign(new Error(e.type || 'popup_failed'), { code: e.type || 'popup_failed' }))
    });
    tokenClient.requestAccessToken({ prompt: interactive ? 'consent' : '' });
  });
}
async function gmail(path) {
  const token = await getToken(false);
  const r = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/' + path, { headers: { Authorization: 'Bearer ' + token } });
  if (r.status === 401) { accessToken = null; throw Object.assign(new Error('expired'), { code: 'expired' }); }
  if (!r.ok) throw Object.assign(new Error('gmail_' + r.status), { code: 'gmail_' + r.status });
  return r.json();
}

/* ---------- Gmail message -> {subject, date, plaintextBody} ---------- */
function b64(data) {
  const bin = atob(data.replace(/-/g, '+').replace(/_/g, '/'));
  return new TextDecoder('utf-8').decode(Uint8Array.from(bin, c => c.charCodeAt(0)));
}
function findPart(p, type) {
  if (!p) return null;
  if (p.mimeType === type && p.body && p.body.data) return p;
  for (const c of p.parts || []) { const f = findPart(c, type); if (f) return f; }
  return null;
}
function htmlToText(html) {
  return html.replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<(br|\/p|\/div|\/tr|\/h\d|\/li|\/td)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, '');
}
function toSimpleMessage(m) {
  const h = n => ((m.payload.headers || []).find(x => x.name.toLowerCase() === n) || {}).value || '';
  const plain = findPart(m.payload, 'text/plain'), html = findPart(m.payload, 'text/html');
  const body = plain ? b64(plain.body.data) : html ? htmlToText(b64(html.body.data)) : '';
  return { id: m.id, subject: h('subject'), date: new Date(+m.internalDate).toISOString(), plaintextBody: body };
}

/* ---------- Sync ---------- */
async function sync(interactive) {
  if (SYNCING) return;
  if (!CS_CONFIG.googleClientId) {
    msg('Gmail sync isn’t set up yet — open ⚙ Data to import a file, or see docs/GMAIL_SETUP.md.');
    return;
  }
  SYNCING = true; $('syncBtn').disabled = true;
  try {
    await getToken(interactive);
    if (BASE.demo) { // first real sync: drop the demo set and read the full history
      BASE = { generated: today(), rows: [], other: [], knownThreads: [], lastEmail: '2000-01-01', std: {}, demo: false };
      EXTRA = { rows: [], cancels: [], other: [], threads: [], lastEmail: BASE.lastEmail, syncedAt: null };
    }
    msg('Checking Gmail for new AMC emails…');
    const known = new Set(BASE.knownThreads.concat(EXTRA.threads));
    const since = new Date(EXTRA.lastEmail + 'T00:00:00'); since.setDate(since.getDate() - 2);
    const q = encodeURIComponent(`${AMC_QUERY} after:${since.getFullYear()}/${since.getMonth() + 1}/${since.getDate()}`);
    let ids = [], page = '';
    do {
      const res = await gmail(`threads?q=${q}&maxResults=100${page ? '&pageToken=' + page : ''}`);
      (res.threads || []).forEach(t => ids.push(t.id));
      page = res.nextPageToken || '';
    } while (page);
    const fresh = ids.filter(id => !known.has(id));
    let added = 0, canc = 0;
    for (let i = 0; i < fresh.length; i++) {
      msg(`Reading AMC email ${i + 1} of ${fresh.length}…`);
      const th = await gmail(`threads/${fresh[i]}?format=full`);
      (th.messages || []).map(toSimpleMessage).forEach(m => {
        if (m.date.slice(0, 10) > EXTRA.lastEmail) EXTRA.lastEmail = m.date.slice(0, 10);
        const p = parseMessage(m); if (!p) return;
        if (p.type === 'cancel') { if (!EXTRA.cancels.includes(p.order)) { EXTRA.cancels.push(p.order); canc++; } }
        else if (p.type === 'order') { p.rows.forEach(r => EXTRA.rows.push(r)); added += p.rows.length; }
        else EXTRA.other.push(p.rec);
      });
      EXTRA.threads.push(fresh[i]);
      if (i % 25 === 24) saveAll(); // keep progress if the app is closed mid-sync
    }
    EXTRA.syncedAt = new Date().toISOString();
    BASE.std = {}; saveAll(); rebuild(); render();
    msg(fresh.length ? `Synced · ${added} new ticket${added === 1 ? '' : 's'}${canc ? `, ${canc} cancellation${canc === 1 ? '' : 's'} removed` : ''}`
      : `Up to date · checked ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`);
  } catch (e) {
    console.warn(e);
    const why = { popup_closed: 'Sign-in was closed', access_denied: 'Gmail access was declined', popup_failed: 'Sign-in popup was blocked', expired: 'Google session expired' }[e.code];
    msg((why || 'Couldn’t reach Gmail right now') + ' — showing saved data.');
  } finally { SYNCING = false; $('syncBtn').disabled = false; }
}

/* ---------- Import / export ---------- */
function normalizeImport(j) {
  if (Array.isArray(j.rows)) return Object.assign({ other: [], knownThreads: [], lastEmail: '2000-01-01', std: {} }, j, { demo: false });
  if (Array.isArray(j.showings)) { // amc_data.json shape
    return { generated: j.generated || today(), rows: j.showings.concat(j.cancelled || []).filter(r => r.status !== 'cancelled'),
      other: j.other_purchases || [], knownThreads: [], lastEmail: j.showings.reduce((m, r) => (r.showtime || '').slice(0, 10) > m ? r.showtime.slice(0, 10) : m, '2000-01-01'), std: {}, demo: false };
  }
  throw new Error('Unrecognised file');
}
function exportData() {
  const merged = Object.assign({}, BASE, {
    rows: D.showings.map(r => { const c = Object.assign({}, r); delete c._id; return c; }),
    other: D.other_purchases, knownThreads: BASE.knownThreads.concat(EXTRA.threads),
    lastEmail: EXTRA.lastEmail > BASE.lastEmail ? EXTRA.lastEmail : BASE.lastEmail, demo: false, generated: today()
  });
  const blob = new Blob([JSON.stringify(merged)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `cinesavings-${today()}.json`;
  document.body.appendChild(a); a.click(); a.remove();
}

function openDataPanel() {
  const linked = store.get('cs-gmail-linked') === '1';
  $('sheet').innerHTML = `<div class="grab"></div>
    <div style="display:flex;justify-content:space-between;align-items:center"><h3>Data</h3><button class="btn" id="sheetClose" aria-label="Close">✕</button></div>
    <p class="muted" style="font-size:13px">${BASE.demo ? 'You’re looking at demo data.' : `${D.showings.length} showings saved on this device.`} Everything stays on your device — nothing is uploaded.</p>
    <div class="card" style="margin-top:10px"><h2>Gmail</h2><p class="note">${CS_CONFIG.googleClientId ? (linked ? 'Connected. Sync reads only AMC ticket emails.' : 'Read your AMC ticket emails to build your history.') : 'Not configured in this build — add a Google OAuth client ID to config.js.'}</p>
      <button class="chip" id="dGmail" aria-pressed="true" ${CS_CONFIG.googleClientId ? '' : 'disabled'}>${linked ? 'Sync now' : 'Connect Gmail'}</button></div>
    <div class="card"><h2>Import / export</h2><p class="note">Move your history between devices, or load a file exported from another Cinesavings app.</p>
      <div class="row"><label class="chip" style="cursor:pointer">Import file<input type="file" id="dImport" accept="application/json,.json" hidden></label>
      <button class="chip" id="dExport">Export file</button><button class="chip" id="dReset">Reset to demo</button></div></div>`;
  $('sheetBg').classList.add('on');
  $('sheetClose').onclick = closeDetail;
  $('dGmail').onclick = () => { closeDetail(); sync(true); };
  $('dExport').onclick = exportData;
  $('dImport').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      BASE = normalizeImport(JSON.parse(await f.text()));
      EXTRA = { rows: [], cancels: [], other: [], threads: [], lastEmail: BASE.lastEmail, syncedAt: null };
      saveAll(); rebuild(); render(); closeDetail(); msg(`Imported ${BASE.rows.length} showings.`);
    } catch (err) { msg('That file couldn’t be imported: ' + err.message); }
  };
  $('dReset').onclick = () => {
    ['cs-data', 'cs-extra', 'cs-gmail-linked'].forEach(k => { try { localStorage.removeItem(k); } catch (e) {} });
    location.reload();
  };
}

$('syncBtn').onclick = () => sync(store.get('cs-gmail-linked') !== '1');
$('dataBtn').onclick = openDataPanel;
if (EXTRA.syncedAt) msg(`Last synced ${new Date(EXTRA.syncedAt).toLocaleString()}`);
else if (BASE.demo) msg('Demo data — tap ⚙ to connect Gmail or import your own history.');
