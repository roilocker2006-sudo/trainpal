// בקרון – עבודה בלי אינטרנט (במנהרה, ברכבת בלי קליטה).
// האפליקציה: קודם מהרשת (כדי לקבל עדכונים), ואם אין רשת – מהמכשיר.
// (תמיד עוקפים את המטמון של הדפדפן, כדי שעדכון יגיע מיד)
// אריחי מפה: קודם מהמכשיר, ואם אין – מהרשת (ונשמרים להבא, עד 600 אריחים).
const APP = 'karon-app-v1', TILES = 'karon-tiles-v1', MAX_TILES = 600;

self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(APP).then(c => c.add(new Request('./index.html', { cache: 'reload' })).catch(() => {}))); });
self.addEventListener('activate', e => { e.waitUntil(self.clients.claim()); });

const isTile = u => /tile|arcgisonline|maptiler|openstreetmap/.test(u.hostname) && /\/\d+\/\d+\/\d+/.test(u.pathname);

self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (req.mode === 'navigate' || (u.origin === self.location.origin && /index\.html$|\/$/.test(u.pathname))) {
    e.respondWith(fetch(req.url, { cache: 'no-store', credentials: 'same-origin' }).then(r => { if (r.ok) { const cp = r.clone(); caches.open(APP).then(c => c.put('./index.html', cp)); } return r; })
      .catch(() => caches.open(APP).then(c => c.match('./index.html')).then(r => r || Response.error())));
    return;
  }
  if (isTile(u)) {
    e.respondWith(caches.open(TILES).then(async c => {
      const hit = await c.match(req); if (hit) return hit;
      const r = await fetch(req);
      if (r.ok || r.type === 'opaque') { c.put(req, r.clone()); c.keys().then(ks => { if (ks.length > MAX_TILES) ks.slice(0, ks.length - MAX_TILES).forEach(k => c.delete(k)); }); }
      return r;
    }));
    return;
  }
  if (u.hostname === 'raw.githubusercontent.com') { // לוח זמנים / גרסה
    e.respondWith(fetch(req).then(r => { const cp = r.clone(); caches.open(APP).then(c => c.put(req, cp)); return r; }).catch(() => caches.match(req).then(r => r || Response.error())));
  }
});
// לחיצה על התראה – פותחת את האפליקציה
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => (l[0] ? l[0].focus() : self.clients.openWindow('./index.html'))));
});
