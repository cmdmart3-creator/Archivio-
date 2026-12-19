// Archivio: funziona anche offline. Le pagine dell'app arrivano sempre prima dalla rete,
// saltando la cache del browser, così ogni aggiornamento si vede alla riapertura.
const C = 'archivio-v79';
const LIB = 'archivio-lib';   // librerie e font: non cambiano con le versioni dell'app
const CORE = ['./vendor/jszip.min.js', './vendor/pdf-lib-1.17.1.min.js', './', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png', './fonts/RoundPegs-Regular.woff2', './fonts/Tiny5Mono-CRTBold.woff2'];
self.addEventListener('install', e => {
  // se una parte essenziale non si scarica, l'installazione fallisce e resta la versione precedente
  e.waitUntil(caches.open(C).then(c => Promise.all(CORE.map(u => fetch(u, { cache: 'no-store' }).then(r => { if (!r.ok) throw new Error(u); return c.put(u, r); })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C && /^archivio-v[0-9]+$/.test(k)).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin === location.origin) {
    e.respondWith(fetch(r.url, { cache: 'no-store', credentials: 'same-origin' })
      .then(res => { if (res.ok) { const cp = res.clone(); caches.open(C).then(c => c.put(r, cp)); } return res; })
      .catch(() => caches.match(r, { ignoreSearch: true }).then(m => m || caches.match('./index.html'))));
  } else if (u.hostname === 'cdnjs.cloudflare.com' || u.hostname === 'cdn.jsdelivr.net') {
    e.respondWith(caches.match(r).then(m => m || fetch(r).then(res => {
      if (res.ok) { const cp = res.clone(); caches.open(LIB).then(c => c.put(r, cp)); }   // niente errori in cache
      return res;
    })));
  }
});
