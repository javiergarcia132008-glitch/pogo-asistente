// Service worker: la app (HTML, JS, CSS, fuentes) va a caché para abrir sin conexión;
// los datos en directo van por red primero (la app ya guarda su propia caché en IndexedDB);
// las imágenes, caché primero.
const VERSION = 'pogo-v6';
const SHELL = VERSION + '-shell';
const IMG = VERSION + '-img';

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(['./', './index.html', './manifest.webmanifest', './icon-192.png'])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => !k.startsWith(VERSION)).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const isImg = req.destination === 'image';
  const sameOrigin = url.origin === location.origin;
  if (isImg) {
    e.respondWith(caches.open(IMG).then(async c => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok || res.type === 'opaque') c.put(req, res.clone());
      return res;
    }).catch(() => Response.error()));
    return;
  }
  if (!sameOrigin) return; // datos externos: los gestiona la app
  // Ficheros con hash del build: caché primero. Resto (HTML, promos.json): red primero.
  const hashed = /\/assets\//.test(url.pathname);
  e.respondWith(caches.open(SHELL).then(async c => {
    if (hashed) {
      const hit = await c.match(req);
      if (hit) return hit;
    }
    try {
      const res = await fetch(req);
      if (res.ok) c.put(req, res.clone());
      return res;
    } catch {
      return (await c.match(req)) || (await c.match('./index.html')) || Response.error();
    }
  }));
});

// ---------- Notificaciones push ----------
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Asistente PoGo', {
    body: d.body || '',
    icon: './icon-192.png',
    badge: './icon-192.png',
    tag: d.tag,
    data: { url: d.url || './#hoy' },
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL(e.notification.data && e.notification.data.url || './#hoy', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) if (c.url.startsWith(self.registration.scope)) { c.navigate(url).catch(() => {}); return c.focus(); }
    return self.clients.openWindow(url);
  }));
});
