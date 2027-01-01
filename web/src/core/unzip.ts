import { gunzipSync, unzlibSync } from 'fflate';

/**
 * Unpacks zipped bytes. The browser's own way is faster, but Safari now and then hands over less than all of it without a word.
 * So what comes out is counted, and the bytes are unpacked once more in plain code if any are missing.
 */
const own = async (b: Uint8Array, kind: 'gzip' | 'deflate'): Promise<Uint8Array> => {
  const s = new DecompressionStream(kind), w = s.writable.getWriter(), r = s.readable.getReader(), parts: Uint8Array[] = []; let n = 0;
  const fed = (async () => { for (let i = 0; i < b.length; i += 1 << 18) await w.write(b.subarray(i, i + (1 << 18)) as Uint8Array<ArrayBuffer>); await w.close(); })(); fed.catch(() => {});
  for (;;) { const { done, value } = await r.read(); if (done) break; parts.push(value); n += value.length; }
  await fed; const out = new Uint8Array(n); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out;
};
export const zipped = (b: Uint8Array) => b[0] === 0x1f && b[1] === 0x8b;
/** The length a zipped file says it has inside: its last four bytes. */
const inside = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength).getUint32(b.length - 4, true);
/** Bytes that are not zipped go through as they came: some servers unpack a .gz on the way. */
export const gunzip = async (b: Uint8Array): Promise<Uint8Array> => {
  if (!zipped(b)) return b; const want = inside(b); let out: Uint8Array | null = null; try { out = await own(b, 'gzip'); } catch { /* the plain way says what is wrong */ }
  return out && out.length === want ? out : gunzipSync(b);
};
export const inflate = async (b: Uint8Array, want: number): Promise<Uint8Array> => {
  let out: Uint8Array | null = null; try { out = await own(b, 'deflate'); } catch { /* the plain way says what is wrong */ } return out && out.length === want ? out : unzlibSync(b);
};
