/* Cinesavings — loads the user's saved data (or the demo set), then starts the app. */
(function () {
  const loadScript = src => new Promise((ok, fail) => {
    const s = document.createElement('script');
    s.src = src; s.onload = ok; s.onerror = () => fail(new Error('Could not load ' + src));
    document.body.appendChild(s);
  });

  async function loadData() {
    try {
      const saved = localStorage.getItem('cs-data');
      if (saved) return JSON.parse(saved);
    } catch (e) { /* storage unavailable — fall through to demo */ }
    const res = await fetch('data/demo-data.json');
    return res.json();
  }

  loadData()
    .then(data => { window.CS_DATA = data; })
    .then(() => loadScript('js/parser.js'))
    .then(() => loadScript('js/app.js'))
    .then(() => loadScript('js/gmail.js'))
    .catch(err => {
      document.body.insertAdjacentHTML('afterbegin',
        `<p style="color:#fff;padding:20px">Cinesavings couldn't start: ${err.message}</p>`);
    });

  // Offline support when served over https (GitHub Pages / installed PWA).
  if ('serviceWorker' in navigator && location.protocol === 'https:' && !window.Capacitor && !window.__TAURI__) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
