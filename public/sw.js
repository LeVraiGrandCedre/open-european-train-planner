// Hors ligne d'abord. On ne garde que les réponses signées par notre serveur (en-tête X-App),
// pour qu'un portail Wi-Fi de gare ou d'hôtel ne puisse pas remplacer le carnet.
// Tout changement de l'interface demande de changer VERSION : les téléphones se mettent alors à jour d'un bloc.
const VERSION = '5.6';
const SHELL = 'tp-shell-v1', DATA = 'tp-data-v1';
const STATIC = ['app.js', 'map.js', 'calc.js', 'gare.js', 'carbone.js', 'zip.js', 'app.css', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'vendor/pdf.min.mjs', 'vendor/pdf.worker.min.mjs', 'vendor/maplibre.js', 'vendor/maplibre-worker.js', 'vendor/maplibre.css']
  .map((f) => `/${f}`)
  .concat('/vendor/archivo-latin-wght-normal.woff2');

const OURS = ['app.js', 'map.js', 'calc.js', 'gare.js', 'carbone.js', 'zip.js', 'app.css'].map((f) => `/${f}`);
// A deployment takes a minute to reach every server: a phone refuses a mix of two versions and tries again later.
const same = async (res) => { if (!(await res.clone().text()).includes(`v${VERSION} */`)) throw new Error('version'); };

self.addEventListener('install', (e) => e.waitUntil((async () => {
  const all = await Promise.all(STATIC.map(async (p) => {
    const res = await fetch(p, { cache: 'no-cache' });
    if (!res.ok || !res.headers.get('X-App')) throw new Error(p);
    if (OURS.includes(p)) await same(res);
    return [p, res];
  }));
  const page = await fetch('/', { cache: 'no-store' });
  if (page.ok && page.headers.get('X-App-App')) await same(page);
  const c = await caches.open(SHELL);
  await Promise.all(all.map(([p, res]) => c.put(p, res)));
  if (page.ok && page.headers.get('X-App-App')) await c.put('/', page);
  await self.skipWaiting();
})()));
self.addEventListener('activate', (e) => e.waitUntil(Promise.all([caches.delete('tp-gares-v1'), caches.delete('tp-gares-v2')]).then(() => self.clients.claim())));

async function data(req) {
  const cache = await caches.open(DATA), t = new URL(req.url).searchParams.get('t'), key = `/api/me${t ? `?t=${t}` : ''}`;
  const saved = await cache.match(key);
  try {
    const res = await fetch(req, { signal: AbortSignal.timeout(saved ? 6000 : 20000), cache: 'no-store' });
    const ours = res.headers.get('X-App');
    if (ours && res.status === 401) {
      // Accès retiré : on vide aussi le téléphone.
      await Promise.all([caches.delete(DATA), caches.open(SHELL).then((c) => c.delete('/'))]);
      return res;
    }
    // Plus invité à ce voyage : la copie du téléphone part aussi.
    if (ours && res.status === 404) { await cache.delete(key); return res; }
    if (ours && res.ok) { await cache.put(key, res.clone()); return res; }
    return saved || res;
  } catch (e) { if (saved) return saved; throw e; }
}
async function page(req) {
  const cache = await caches.open(SHELL);
  const saved = await cache.match('/');
  if (saved) return saved;
  const res = await fetch(req);
  if (res.ok && res.headers.get('X-App-App')) await cache.put('/', res.clone());
  return res;
}
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url), p = url.pathname;
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (p === '/') e.respondWith(page(e.request));
  else if (p === '/api/me') e.respondWith(data(e.request));
  else if (p.startsWith('/api/file/')) e.respondWith(caches.match(e.request.url).then((r) => r || fetch(e.request)));
  else if (STATIC.includes(p)) e.respondWith(caches.open(SHELL).then((c) => c.match(p)).then((r) => r || fetch(e.request)));
});

self.addEventListener('push', (e) => {
  let m = {};
  try { m = e.data.json(); } catch {}
  e.waitUntil(self.registration.showNotification(m.title || 'Voyage', { body: m.body || '', tag: m.tag, data: { item: m.item, spot: m.spot }, icon: '/icon-192.png', lang: 'fr' }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const d = e.notification.data || {};
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((all) => { const c = all.find((x) => new URL(x.url).pathname.startsWith('/')); if (!c) return self.clients.openWindow(d.spot ? `/#n/${d.item}/${d.spot}` : '/#n'); c.postMessage({ open: true, ...d }); return c.focus(); }));
});
