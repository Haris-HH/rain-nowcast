const V = 'rain-v5';
const SHELL = ['./', 'index.html', 'style.css', 'app.js', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'core.js', 'radar.js'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL))); self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V).map(x => caches.delete(x)))));
  self.clients.claim();
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  e.respondWith(
    fetch(e.request).then(r => { const cp = r.clone(); caches.open(V).then(c => c.put(e.request, cp)); return r; })
      .catch(() => caches.match(e.request).then(r => r || caches.match('index.html')))
  );
});

/* ---- Web Push ---- */
self.addEventListener('push', e => {
  let d = {}; try { d = e.data.json(); } catch {}
  e.waitUntil(self.registration.showNotification(d.title || 'แจ้งเตือนฝน', {
    body: d.body || '', icon: 'icon-192.png', badge: 'icon-192.png', tag: d.tag || 'rain', renotify: true, vibrate: [120, 60, 120]
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const w = list.find(c => 'focus' in c); return w ? w.focus() : clients.openWindow('./');
  }));
});

/* ---- Widget (Edge / Windows 11 Widgets board) ---- */
const LOC_KEY = '/__loc';
const getLoc = async () => { const r = await (await caches.open('rain-meta')).match(LOC_KEY); return r ? r.json() : { lat: 13.756, lon: 100.502 }; };
self.addEventListener('message', e => {
  if (e.data && e.data.type === 'loc' && e.data.loc) e.waitUntil(caches.open('rain-meta').then(c => c.put(LOC_KEY, new Response(JSON.stringify(e.data.loc)))));
});
async function pushWidget(w) {
  if (!self.widgets) return;
  const { lat, lon } = await getLoc();
  try {
    const [tpl, data] = await Promise.all([fetch(w.definition.msAcTemplate).then(r => r.text()), fetch('/api/widget?lat=' + lat + '&lon=' + lon).then(r => r.text())]);
    await self.widgets.updateByTag(w.definition.tag, { template: tpl, data });
  } catch {}
}
self.addEventListener('widgetinstall', e => e.waitUntil(pushWidget(e.widget)));
self.addEventListener('widgetresume', e => e.waitUntil(pushWidget(e.widget)));
self.addEventListener('periodicsync', e => {
  if (e.tag === 'rain-now' && self.widgets) e.waitUntil(self.widgets.getByTag('rain-now').then(w => w && pushWidget(w)));
});
self.addEventListener('widgetclick', e => { if (e.action === 'open') e.waitUntil(clients.openWindow('./')); });
