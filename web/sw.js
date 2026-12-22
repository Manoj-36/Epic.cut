// Epic Cut's service worker. The build fills in the two constants (see vite.config.ts).
// It keeps every file of the app on the device, answers from that copy, and lets nothing else out:
// a request that is not a plain read of the app's own files is refused, whoever makes it.
const VERSION = '__VERSION__';
const FILES = __FILES__;
const CACHE = `epic-cut-${VERSION}`;
const HOME = new URL('./', self.location).href;

self.addEventListener('install', (e) => e.waitUntil((async () => {
  const cache = await caches.open(CACHE), old = (await caches.keys()).filter((k) => k.startsWith('epic-cut-') && k !== CACHE);
  // Built files carry a fingerprint in their name, so an update takes over the ones that did not change.
  await Promise.all(FILES.map(async (f) => {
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

const shared = async (r) => {
  try {
    const d = await r.formData(), f = d.get('video'), text = [d.get('url'), d.get('text')].filter((x) => typeof x === 'string' && x).join(' ').match(/https?:\/\/\S+/)?.[0] ?? '';
    await caches.delete('epic-share');
    const c = await caches.open('epic-share'), file = f instanceof File && f.size ? f : new Blob([]);
    await c.put(`${HOME}shared-video`, new Response(file, { headers: { 'content-type': file.type || 'video/mp4', 'x-name': encodeURIComponent(f?.name || 'video.mp4'), 'x-text': encodeURIComponent(text) } }));
  } catch { /* the app then opens without it */ }
  return Response.redirect(`${HOME}?shared`, 303);
};

self.addEventListener('fetch', (e) => {
  const r = e.request, url = new URL(r.url);
  if (url.protocol === 'blob:' || url.protocol === 'data:') return;
  // A video shared to the installed app from another one. It stays on the device: put down for a moment, then the app picks it up and removes it.
  if (r.method === 'POST' && r.mode === 'navigate' && url.href === `${HOME}share`) { e.respondWith(shared(e.request)); return; }
  if (r.method !== 'GET' || url.origin !== self.location.origin) { e.respondWith(Response.error()); return; }
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(r.mode === 'navigate' && r.destination !== 'iframe' ? HOME : url.origin + url.pathname);
    if (hit) return hit;
    // Only the app's own folder, and only without anything added to the address.
    if (!url.href.startsWith(HOME) || url.search) return Response.error();
    return fetch(url.href, { credentials: 'omit' });
  })());
});
