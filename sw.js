// Keeps a copy of the site on the device, so it opens fast and works offline.
// Pages always come from the network when there is one. Files stamped with a release never change, so those come from the copy.
const V = 'dev', CORE = []; // both filled in when the site is published
const NOW = 'atlas-' + V, KEEP = 'atlas-art', root = new URL('./', self.location).href;
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(NOW).then(c => Promise.allSettled(CORE.map(u => u === '404.html' ? fetch(u).then(r => r.text()).then(t => c.put(root + u, new Response(t, { headers: { 'content-type': 'text/html; charset=utf-8' } }))) : c.add(u))))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('atlas-') && n !== NOW && n !== KEEP).map(n => caches.delete(n)))).then(() => self.clients.claim())));
const put = (name, req, res) => { if (res.ok && res.status === 200) { const copy = res.clone(); caches.open(name).then(c => c.put(req, copy)).catch(() => { }); } return res; };
self.addEventListener('fetch', e => {
  const r = e.request, u = r.url; if (r.method !== 'GET' || !u.startsWith(root) || u.startsWith(root + 'api/') || r.headers.has('range')) return;
  if (r.mode === 'navigate') { e.respondWith(fetch(r).catch(async () => (await caches.match(root + '404.html')) || Response.error())); return; }
  if (u.includes('?v=' + V) || u.startsWith(root + 'v/' + V + '/')) { e.respondWith(caches.match(r).then(h => h || fetch(r).then(x => put(NOW, r, x)))); return; }
  if (/\/(fonts|snd|icons)\/|\/tex\/[a-z0-9]+\.jpg/.test(u)) { e.respondWith(caches.match(r).then(h => h || fetch(r).then(x => put(KEEP, r, x)))); return; }
  e.respondWith(fetch(r).then(x => /\/share\//.test(u) ? x : put(NOW, r, x)).catch(async () => (await caches.match(r, { ignoreSearch: true })) || Response.error()));
});
