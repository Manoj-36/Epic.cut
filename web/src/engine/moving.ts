// Moving GIF and WebP pictures. Browsers only hand out their first picture (Safari has no decoder for the rest), so the
// file is taken apart here: GIF completely, WebP by giving each picture inside it to the browser as a file of its own.
// No library needed. All pictures are kept, made smaller together when they would take more than `room` bytes.

export interface Moving { frames: ImageBitmap[]; ends: number[]; bytes: number } // ends: seconds, from the start
interface Part { ms: number; draw: () => Promise<void> | void; after?: () => void }
interface Film { w: number; h: number; parts: Part[]; cv: OffscreenCanvas }

const MOST = 600, BIGGEST = 60 * 2 ** 20;

/** The picture to show `t` seconds in. It starts over for as long as the clip is. */
export const frameAt = (m: Moving, t: number): number => {
  const all = m.ends[m.ends.length - 1]; t = ((t % all) + all) % all + 1e-6;
  let lo = 0, hi = m.ends.length - 1; while (lo < hi) { const k = (lo + hi) >> 1; if (m.ends[k] <= t) lo = k + 1; else hi = k; }
  return lo;
};

/** Takes the whole film apart, or null when the file holds a single picture or cannot be read. */
export const loadMoving = async (blob: Blob, room: number): Promise<Moving | null> => {
  if (blob.size > BIGGEST || blob.size < 30) return null;
  const top = new Uint8Array(await blob.slice(0, 32).arrayBuffer()), word = (a: number, n: number) => String.fromCharCode(...top.subarray(a, a + n));
  const gif = /^GIF8[79]a/.test(word(0, 6)), webp = word(0, 4) === 'RIFF' && word(8, 8) === 'WEBPVP8X' && (top[20] & 2) > 0;
  if (!gif && !webp) return null;
  const out: Moving = { frames: [], ends: [], bytes: 0 };
  try {
    const b = new Uint8Array(await blob.arrayBuffer()), f = gif ? readGif(b) : readWebp(b);
    if (f.parts.length < 2) return null;
    const s = Math.min(1, Math.sqrt(room / (f.w * f.h * 4 * f.parts.length))), w = Math.max(1, Math.round(f.w * s)), h = Math.max(1, Math.round(f.h * s));
    const small = new OffscreenCanvas(w, h), x = small.getContext('2d')!; let t = 0; x.imageSmoothingQuality = 'high';
    for (const p of f.parts) {
      await p.draw(); x.clearRect(0, 0, w, h); x.drawImage(f.cv, 0, 0, w, h);
      out.frames.push(await createImageBitmap(small)); out.ends.push((t += p.ms / 1000)); p.after?.();
    }
    out.bytes = w * h * 4 * out.frames.length;
    return out;
  } catch (e) { console.warn('moving picture', e); for (const f of out.frames) f.close(); return null; }
};

/** Pictures shown for next to no time are slowed down the way browsers do it. */
const wait = (ms: number) => (ms <= 10 ? 100 : ms);

// ---------- GIF ----------
const readGif = (b: Uint8Array): Film => {
  const u16 = (i: number) => b[i] | (b[i + 1] << 8), w = u16(6), h = u16(8), parts: Part[] = [];
  if (!w || !h || w * h > 5e7) throw new Error('size');
  const cv = new OffscreenCanvas(w, h), x = cv.getContext('2d')!, img = x.createImageData(w, h), px = new Uint32Array(img.data.buffer);
  const colours = (at: number, n: number) => { const c = new Uint32Array(256); for (let i = 0; i < n; i++) c[i] = (255 << 24) | (b[at + i * 3 + 2] << 16) | (b[at + i * 3 + 1] << 8) | b[at + i * 3]; return c; };
  let i = 13, all: Uint32Array | null = null, ms = 100, clear = -1, off = 0;
  if (b[10] & 128) { const n = 2 << (b[10] & 7); all = colours(13, n); i += n * 3; }
  const skip = () => { while (i < b.length && b[i]) i += b[i] + 1; i++; };
  while (i < b.length && b[i] !== 0x3b && parts.length < MOST) {
    if (b[i] === 0x21) { if (b[i + 1] === 0xf9) { off = (b[i + 3] >> 2) & 7; ms = wait(u16(i + 4) * 10); clear = b[i + 3] & 1 ? b[i + 6] : -1; } i += 2; skip(); continue; }
    if (b[i] !== 0x2c) { i++; continue; }
    const fx = u16(i + 1), fy = u16(i + 3), fw = u16(i + 5), fh = u16(i + 7), flags = b[i + 9]; i += 10;
    let pal = all; if (flags & 128) { const n = 2 << (flags & 7); pal = colours(i, n); i += n * 3; }
    const bits = b[i++], from = i, none = clear, how = off, table = pal ?? new Uint32Array(256); skip(); const to = i;
    let kept: Uint32Array | null = null;
    parts.push({
      ms,
      draw: () => {
        if (how === 3) kept = px.slice();
        const v = unpack(b, from, to, bits, fw * fh), rows = flags & 64 ? woven(fh) : null;
        for (let r = 0; r < fh; r++) { const y = fy + (rows ? rows[r] : r); if (y >= h) continue; for (let q = 0, n = Math.min(fw, w - fx), o = y * w + fx, s = r * fw; q < n; q++) { const c = v[s + q]; if (c !== none) px[o + q] = table[c]; } }
        x.putImageData(img, 0, 0);
      },
      after: () => { if (how === 3 && kept) px.set(kept); else if (how === 2) for (let y = fy; y < Math.min(h, fy + fh); y++) px.fill(0, y * w + fx, y * w + Math.min(w, fx + fw)); kept = null; },
    });
    clear = -1; off = 0; ms = 100;
  }
  return { w, h, parts, cv };
};
/** Order of the lines in an interlaced picture. */
const woven = (h: number) => { const o: number[] = []; for (const [a, s] of [[0, 8], [4, 8], [2, 4], [1, 2]]) for (let y = a; y < h; y += s) o.push(y); return o; };
/** LZW, in the blocks of up to 255 bytes that GIF uses. */
const unpack = (b: Uint8Array, i: number, to: number, bits: number, n: number): Uint8Array => {
  const out = new Uint8Array(n), before = new Uint16Array(4096), last = new Uint8Array(4096), stack = new Uint8Array(4097), CLEAR = 1 << bits, END = CLEAR + 1;
  for (let c = 0; c < CLEAR; c++) last[c] = c;
  let size = bits + 1, next = END + 1, old = -1, first = 0, o = 0, acc = 0, have = 0, left = 0;
  while (o < n) {
    while (have < size) { if (!left) { left = b[i++]; if (!left || i >= to) return out; } acc |= b[i++] << have; have += 8; left--; }
    let c = acc & ((1 << size) - 1); acc >>>= size; have -= size;
    if (c === CLEAR) { size = bits + 1; next = END + 1; old = -1; continue; }
    if (c === END) break;
    const it = c; let k = 0;
    if (old < 0) { out[o++] = first = c; old = c; continue; }
    if (c > next) break; // damaged
    if (c === next) { stack[k++] = first; c = old; }
    while (c > END) { stack[k++] = last[c]; c = before[c]; }
    stack[k++] = first = c;
    while (k && o < n) out[o++] = stack[--k];
    if (next < 4096) { before[next] = old; last[next] = first; next++; if (next === 1 << size && size < 12) size++; }
    old = it;
  }
  return out;
};

// ---------- WebP ----------
const readWebp = (b: Uint8Array): Film => {
  const u24 = (i: number) => b[i] | (b[i + 1] << 8) | (b[i + 2] << 16), u32 = (i: number) => (u24(i) | (b[i + 3] << 24)) >>> 0, name = (i: number) => String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]);
  const w = u24(24) + 1, h = u24(27) + 1, parts: Part[] = [], cv = new OffscreenCanvas(w, h), x = cv.getContext('2d')!;
  if (w * h > 5e7) throw new Error('size');
  for (let i = 12; i + 8 <= b.length && parts.length < MOST; i += 8 + u32(i + 4) + (u32(i + 4) & 1)) {
    if (name(i) !== 'ANMF') continue;
    const d = i + 8, end = Math.min(b.length, d + u32(i + 4)), fx = u24(d) * 2, fy = u24(d + 3) * 2, fw = u24(d + 6) + 1, fh = u24(d + 9) + 1, flags = b[d + 15];
    let alpha = false; for (let q = d + 16; q + 8 <= end; q += 8 + u32(q + 4) + (u32(q + 4) & 1)) if (name(q) === 'ALPH') alpha = true;
    parts.push({
      ms: wait(u24(d + 12)),
      draw: async () => { const p = await createImageBitmap(single(b.subarray(d + 16, end), alpha, fw, fh)); if (flags & 2) x.clearRect(fx, fy, fw, fh); x.drawImage(p, fx, fy); p.close(); },
      after: () => { if (flags & 1) x.clearRect(fx, fy, fw, fh); },
    });
  }
  return { w, h, parts, cv };
};
/** One picture of a moving WebP as a WebP file. */
const single = (data: Uint8Array, alpha: boolean, w: number, h: number) => {
  const head = new Uint8Array(alpha ? 30 : 12), v = new DataView(head.buffer), put = (s: string, at: number) => { for (let i = 0; i < s.length; i++) head[at + i] = s.charCodeAt(i); };
  put('RIFF', 0); v.setUint32(4, head.length - 8 + data.length, true); put('WEBP', 8);
  if (alpha) { put('VP8X', 12); v.setUint32(16, 10, true); head[20] = 16; const n = (at: number, x: number) => { head[at] = x; head[at + 1] = x >> 8; head[at + 2] = x >> 16; }; n(24, w - 1); n(27, h - 1); }
  return new Blob([head, data as Uint8Array<ArrayBuffer>], { type: 'image/webp' });
};
