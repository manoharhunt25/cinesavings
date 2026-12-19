/* Cinesavings — Gmail sync via Google Identity Services + Gmail REST API.
   Needs window.CS_CONFIG.googleClientId (config.js). Exposes window.CS_GMAIL = {configured, linked(), sync()}. */
(function () {
  const cfg = window.CS_CONFIG || {};
  const GMAIL = 'https://www.googleapis.com/auth/gmail.readonly', DRIVE = 'https://www.googleapis.com/auth/drive.appdata';
  const SCOPE = GMAIL + ' ' + DRIVE; // Gmail (read ticket emails) + Drive app folder (sync your data across devices)
  const QUERY = '(from:amctheatres.com (subject:"Order Number" OR subject:Cancelation OR subject:Refund)) OR (from:tickets@marcustheatres.com (subject:"ticket purchase" OR subject:canceled OR subject:"Subscription Confirmation" OR subject:"received your payment"))';
  let token = null, expiry = 0, busy = false, drive = false;
  const linked = () => { try { return localStorage.getItem('cs-gmail-linked') === '1'; } catch (e) { return false; } };

  function loadGis() {
    if (window.google && google.accounts && google.accounts.oauth2) return Promise.resolve();
    return new Promise((ok, fail) => { const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.onload = ok; s.onerror = () => fail(Object.assign(new Error('gis'), { code: 'gis' })); document.head.appendChild(s); });
  }
  async function getToken(interactive) {
    if (token && Date.now() < expiry - 60000) return token;
    await loadGis();
    return new Promise((ok, fail) => {
      const client = google.accounts.oauth2.initTokenClient({
        client_id: cfg.googleClientId, scope: SCOPE,
        callback: r => {
          if (r.error) return fail(Object.assign(new Error(r.error), { code: r.error }));
          token = r.access_token; expiry = Date.now() + (r.expires_in || 3600) * 1000;
          drive = google.accounts.oauth2.hasGrantedAllScopes(r, DRIVE);
          try { localStorage.setItem('cs-gmail-linked', '1'); if (drive) localStorage.setItem('cs-drive-linked', '1'); } catch (e) { }
          if (!drive) return fail(Object.assign(new Error('scope'), { code: 'scope' }));
          ok(token);
        },
        error_callback: e => fail(Object.assign(new Error(e.type || 'popup_failed'), { code: e.type || 'popup_failed' }))
      });
      client.requestAccessToken({ prompt: interactive ? 'consent' : '' });
    });
  }
  async function api(path) {
    const r = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/' + path, { headers: { Authorization: 'Bearer ' + await getToken(false) } });
    if (r.status === 401) { token = null; throw Object.assign(new Error('expired'), { code: 'expired' }); }
    if (!r.ok) throw Object.assign(new Error('gmail_' + r.status), { code: 'gmail_' + r.status });
    return r.json();
  }
  const b64 = d => new TextDecoder('utf-8').decode(Uint8Array.from(atob(d.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));
  function part(p, type) { if (!p) return null; if (p.mimeType === type && p.body && p.body.data) return p; for (const c of p.parts || []) { const f = part(c, type); if (f) return f; } return null; }
  const htmlToText = h => h.replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<(br|\/p|\/div|\/tr|\/h\d|\/li|\/td)[^>]*>/gi, '\n').replace(/<[^>]+>/g, '');
  function simple(m) {
    const h = n => ((m.payload.headers || []).find(x => x.name.toLowerCase() === n) || {}).value || '';
    const pl = part(m.payload, 'text/plain'), ht = part(m.payload, 'text/html');
    return { subject: h('subject'), date: new Date(+m.internalDate).toISOString(), plaintextBody: pl ? b64(pl.body.data) : ht ? htmlToText(b64(ht.body.data)) : '' };
  }

  async function sync(opts = {}) {
    if (busy || !cfg.googleClientId) return; busy = true;
    const CS = window.CS;
    try {
      await getToken(!linked());
      if (CS.base.demo) { // first real sync replaces the demo set with the full history
        CS.base = { generated: new Date().toISOString().slice(0, 10), rows: [], other: [], knownThreads: [], lastEmail: '2000-01-01', std: {}, demo: false };
        CS.extra = { rows: [], cancels: [], other: [], threads: [], lastEmail: '2000-01-01', syncedAt: null };
        if ((CS.user.fees || []).length === 1 && CS.user.fees[0].from === '2025-01' && CS.user.fees[0].fee === 22.99) CS.user.fees = [];
      }
      CS.status('Checking Gmail for new ticket emails…');
      const known = new Set((CS.base.knownThreads || []).concat(CS.extra.threads));
      const since = new Date((CS.extra.lastEmail || '2000-01-01') + 'T00:00:00'); since.setDate(since.getDate() - 2);
      const q = encodeURIComponent(`${QUERY} after:${since.getFullYear()}/${since.getMonth() + 1}/${since.getDate()}`);
      let ids = [], page = '';
      do { const r = await api(`threads?q=${q}&maxResults=100${page ? '&pageToken=' + page : ''}`); (r.threads || []).forEach(t => ids.push(t.id)); page = r.nextPageToken || ''; } while (page);
      const fresh = ids.filter(id => !known.has(id)); let added = 0, canc = 0;
      for (let i = 0; i < fresh.length; i++) {
        CS.status(`Reading ticket email ${i + 1} of ${fresh.length}…`);
        const th = await api(`threads/${fresh[i]}?format=full`);
        (th.messages || []).map(simple).forEach(m => {
          if (m.date.slice(0, 10) > CS.extra.lastEmail) CS.extra.lastEmail = m.date.slice(0, 10);
          const p = parseMessage(m); if (!p) return;
          if (p.type === 'cancel') { if (!CS.extra.cancels.includes(p.order)) { CS.extra.cancels.push(p.order); canc++; } }
          else if (p.type === 'order') { p.rows.forEach(r => CS.extra.rows.push(r)); added += p.rows.length; }
          else if (!CS.extra.other.concat(CS.base.other || []).some(o => o.order && o.order === p.rec.order)) CS.extra.other.push(p.rec);
        });
        CS.extra.threads.push(fresh[i]);
        if (i % 25 === 24) CS.save();
      }
      CS.extra.syncedAt = new Date().toISOString(); CS.save(); CS.refresh();
      if (!opts.quiet || fresh.length) CS.status(fresh.length ? `Synced · ${added} new ticket${added === 1 ? '' : 's'}${canc ? `, ${canc} cancellation${canc === 1 ? '' : 's'} removed` : ''}` : `Up to date · checked ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`);
    } catch (e) {
      console.warn(e);
      const why = { popup_closed: 'Sign-in was closed', access_denied: 'Gmail access was declined', popup_failed: 'Sign-in popup was blocked', expired: 'Google session expired — try again', gis: 'Google sign-in couldn’t load' }[e.code];
      CS.status((why || 'Couldn’t reach Gmail right now') + '.');
    } finally { busy = false; }
  }
  window.CS_GMAIL = { configured: !!cfg.googleClientId, linked, sync };
  window.CS_GOOGLE = {
    configured: !!cfg.googleClientId, linked, getToken,
    hasToken: () => !!token && Date.now() < expiry - 60000,
    hasDrive: () => { try { return localStorage.getItem('cs-drive-linked') === '1'; } catch (e) { return false; } },
    reset: () => { token = null; }
  };
  if (linked() && cfg.googleClientId) loadGis().catch(() => { }); // preload so the sign-in popup opens straight from a tap
  if (linked() && cfg.googleClientId && window.CS.extra.syncedAt) window.CS.status(`Last synced ${new Date(window.CS.extra.syncedAt).toLocaleString()}`);
})();
