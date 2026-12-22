// Epic Cut's service worker. The build fills in the two constants (see vite.config.ts).
// It keeps every file of the app on the device, answers from that copy, and lets nothing else out:
// a request that is not a plain read of the app's own files is refused, whoever makes it.
const VERSION = '__VERSION__';
const FILES = __FILES__;
const LATER = __LATER__; // only wanted once captions are made from speech; kept from then on
const CACHE = `epic-cut-${VERSION}`;
const HOME = new URL('./', self.location).href;

self.addEventListener('install', (e) => e.waitUntil((async () => {
  const cache = await caches.open(CACHE), old = (await caches.keys()).filter((k) => k.startsWith('epic-cut-') && k !== CACHE);
  const used = (await Promise.all(old.map(async (k) => (await (await caches.open(k)).keys()).some((r) => /\/ort\.[^/]*\.js$/.test(r.url))))).some(Boolean);
  // Built files carry a fingerprint in their name, so an update takes over the ones that did not change.
  await Promise.all([...FILES, ...(used ? LATER : [])].map(async (f) => {
    const url = new URL(f, HOME).href;
    if (/-[\w-]{8}\.\w+$/.test(f)) for (const k of old) { const hit = await (await caches.open(k)).match(url); if (hit) return cache.put(url, hit); }
    const r = await fetch(url, { cache: 'reload' });
    if (!r.ok) throw new Error(`${f}: ${r.status}`);
    // A copy without redirect marks: Safari refuses redirected answers for page loads.
    return cache.put(url, new Response(await r.blob(), { headers: r.headers }));
  }));
})()));

self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('epic-cut-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('message', (e) => { if (e.data === 'update') self.skipWaiting(); });

self.addEventListener('fetch', (e) => {
  const r = e.request, url = new URL(r.url);
  if (url.protocol === 'blob:' || url.protocol === 'data:') return;
  if (r.method !== 'GET' || url.origin !== self.location.origin) { e.respondWith(Response.error()); return; }
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(r.mode === 'navigate' ? HOME : url.origin + url.pathname);
    if (hit) return hit;
    // Only the app's own folder, and only without anything added to the address.
    if (!url.href.startsWith(HOME) || url.search) return Response.error();
    const got = await fetch(url.href, { credentials: 'omit' });
    if (got.ok && LATER.some((f) => url.href === HOME + f)) await cache.put(url.href, got.clone()).catch(() => {});
    return got;
  })());
});
