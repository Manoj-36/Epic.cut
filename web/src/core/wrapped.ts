// Some places that serve the app give text files and pictures to everybody, but nothing that they do not know. There the model files, the big
// programs and the packed pictures travel as text (`name.onnx.txt`), zipped and spread over plain 7 bit characters, 8 for every 7 bytes. This makes
// every fetch() of such a file read its text instead, piece by piece as it comes, so nothing else in the app has to know. Only the build for such a
// place takes it in (vite.config.ts, mode page); tools/page-wrap.mjs makes the files.
const KIND = /\.(onnx|bin|gz)$/;
/** 8 characters of 7 bits into 7 bytes, for pieces of any length. */
export const narrower = (): TransformStream<Uint8Array, Uint8Array<ArrayBuffer>> => {
  let held = 0, bits = 0;
  return new TransformStream({
    transform(t, c) {
      const out = new Uint8Array(Math.floor((bits + t.length * 7) / 8)); let o = 0, i = 0;
      for (; i < t.length && bits; i++) { held = (held << 7) | t[i]; bits += 7; if (bits >= 8) { bits -= 8; out[o++] = held >> bits; held &= (1 << bits) - 1; } }
      for (; i + 8 <= t.length; i += 8) {
        const a = t[i], b = t[i + 1], d = t[i + 2], e = t[i + 3], f = t[i + 4], g = t[i + 5], h = t[i + 6], k = t[i + 7];
        out[o++] = (a << 1) | (b >> 6); out[o++] = (b << 2) | (d >> 5); out[o++] = (d << 3) | (e >> 4); out[o++] = (e << 4) | (f >> 3); out[o++] = (f << 5) | (g >> 2); out[o++] = (g << 6) | (h >> 1); out[o++] = (h << 7) | k;
      }
      for (; i < t.length; i++) { held = (held << 7) | t[i]; bits += 7; if (bits >= 8) { bits -= 8; out[o++] = held >> bits; held &= (1 << bits) - 1; } }
      if (o) c.enqueue(o === out.length ? out : out.slice(0, o));
    },
  });
};
/** Another fetch() that knows such files. */
export const knowing = (plain: typeof fetch, base: string): typeof fetch => async (what, how) => {
  const u = what instanceof Request ? null : new URL(String(what), base); if (!u || !/^https?:$/.test(u.protocol) || u.origin !== new URL(base).origin || !KIND.test(u.pathname)) return plain(what, how);
  u.pathname += '.txt'; const r = await plain(u.href, how); if (!r.ok || !r.body || /html/.test(r.headers.get('content-type') ?? '')) return r.ok || r.status === 404 ? plain(what, how) : r;
  return new Response(r.body.pipeThrough(narrower()).pipeThrough(new DecompressionStream('gzip')), { status: 200, headers: { 'content-type': 'application/octet-stream' } });
};
if (typeof location !== 'undefined' && import.meta.env?.MODE === 'page') globalThis.fetch = knowing(globalThis.fetch.bind(globalThis), typeof document === 'undefined' ? location.href : document.baseURI);
