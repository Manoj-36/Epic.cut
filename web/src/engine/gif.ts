// Moving GIFs from pictures: one table of colours for the whole film, a calm ordered dither that does not crawl, and only what
// changed from one picture to the next is written. Our own writer, after the public GIF89a description.

/** Up to `most` colours that stand for all of `px` (RGBA, several pictures one after the other): the box with the widest spread is split at its middle again and again. */
export const tableOf = (px: Uint8ClampedArray[], most = 255): Uint8Array => {
  // Counted in steps of 8 first: a film has millions of points and only some thousand colours that differ.
  const n = new Uint32Array(32768), sum = new Float64Array(32768 * 3);
  for (const d of px) for (let i = 0; i < d.length; i += 4) { const k = ((d[i] >> 3) << 10) | ((d[i + 1] >> 3) << 5) | (d[i + 2] >> 3); n[k]++; sum[k * 3] += d[i]; sum[k * 3 + 1] += d[i + 1]; sum[k * 3 + 2] += d[i + 2]; }
  type P = [number, number, number, number]; const all: P[] = []; for (let k = 0; k < 32768; k++) if (n[k]) all.push([sum[k * 3] / n[k], sum[k * 3 + 1] / n[k], sum[k * 3 + 2] / n[k], n[k]]);
  const W = [0.55, 0.75, 0.35]; interface Box { l: P[]; axis: number; cost: number }
  const box = (l: P[]): Box => { let axis = 0, cost = 0; for (let a = 0; a < 3; a++) { let m = 0, w = 0, v = 0; for (const p of l) { m += p[a] * p[3]; w += p[3]; } m /= w; for (const p of l) v += p[3] * (p[a] - m) ** 2; v *= W[a]; if (v > cost) { cost = v; axis = a; } } return { l, axis, cost }; };
  const boxes: Box[] = all.length ? [box(all)] : [];
  while (boxes.length < most) {
    let b = -1; boxes.forEach((x, i) => { if (x.l.length > 1 && x.cost > 0 && (b < 0 || x.cost > boxes[b].cost)) b = i; }); if (b < 0) break;
    const { l, axis } = boxes[b]; l.sort((p, q) => p[axis] - q[axis]); let m = 0, w = 0; for (const p of l) { m += p[axis] * p[3]; w += p[3]; } m /= w; let cut = l.findIndex((p) => p[axis] > m); cut = Math.max(1, Math.min(l.length - 1, cut < 0 ? l.length >> 1 : cut)); boxes.splice(b, 1, box(l.slice(0, cut)), box(l.slice(cut)));
  }
  const out = new Uint8Array(boxes.length * 3); boxes.forEach(({ l }, i) => { let w = 0; const s = [0, 0, 0]; for (const p of l) { w += p[3]; for (let a = 0; a < 3; a++) s[a] += p[a] * p[3]; } for (let a = 0; a < 3; a++) out[i * 3 + a] = Math.round(s[a] / w); }); return out;
};
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16 - 0.5);
class Bytes { b = new Uint8Array(1 << 16); n = 0; put(...v: number[]) { for (const x of v) { if (this.n === this.b.length) { const c = new Uint8Array(this.b.length * 2); c.set(this.b); this.b = c; } this.b[this.n++] = x; } } two(v: number) { this.put(v & 255, v >> 8); } text(s: string) { this.put(...[...s].map((c) => c.charCodeAt(0))); } }
/** The codes of a picture, packed in blocks of 255 bytes. */
const pack = (o: Bytes, d: Uint8Array, bits: number) => {
  const clear = 1 << bits, end = clear + 1; let size = bits + 1, next = end + 1, cur = 0, have = 0; const block = new Uint8Array(255); let bn = 0;
  const HS = 16381, keys = new Int32Array(HS).fill(-1), vals = new Int16Array(HS); o.put(bits);
  const byte = (v: number) => { block[bn++] = v; if (bn === 255) { o.put(255); for (let i = 0; i < 255; i++) o.put(block[i]); bn = 0; } }, code = (c: number) => { cur |= c << have; have += size; while (have >= 8) { byte(cur & 255); cur >>>= 8; have -= 8; } };
  code(clear); let p = d[0];
  for (let i = 1; i < d.length; i++) {
    const c = d[i], key = (p << 8) | c; let h = (key * 40503) % HS; if (h < 0) h += HS; while (keys[h] !== -1 && keys[h] !== key) h = h + 1 === HS ? 0 : h + 1;
    if (keys[h] === key) { p = vals[h]; continue; }
    code(p); if (next < 4096) { keys[h] = key; vals[h] = next; if (next === 1 << size && size < 12) size++; next++; } else { code(clear); keys.fill(-1); size = bits + 1; next = end + 1; } p = c;
  }
  code(p); code(end); if (have > 0) byte(cur & 255); if (bn) { o.put(bn); for (let i = 0; i < bn; i++) o.put(block[i]); } o.put(0);
};
export class GifMaker {
  private readonly o = new Bytes(); private readonly table: Uint8Array; private readonly near = new Int16Array(32768).fill(-1); private was: Uint8ClampedArray | null = null; private bits: number; private readonly none: number; private readonly spread: number;
  constructor(private readonly w: number, private readonly h: number, sample: Uint8ClampedArray[]) {
    this.table = tableOf(sample, 255); const n = this.table.length / 3; this.none = n; this.bits = Math.max(2, Math.ceil(Math.log2(n + 1))); this.spread = n < 200 ? 0 : 11;
    const { o } = this; o.text('GIF89a'); o.two(w); o.two(h); o.put(0x80 | 0x70 | (this.bits - 1), 0, 0); for (let i = 0; i < 1 << this.bits; i++) o.put(this.table[i * 3] ?? 0, this.table[i * 3 + 1] ?? 0, this.table[i * 3 + 2] ?? 0);
    o.put(0x21, 0xff, 11); o.text('NETSCAPE2.0'); o.put(3, 1, 0, 0, 0); // round and round
  }
  private find(r: number, g: number, b: number) {
    const k = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3), had = this.near[k]; if (had >= 0) return had; let best = 0, d = Infinity; const t = this.table;
    for (let i = 0; i < t.length; i += 3) { const x = t[i] - r, y = t[i + 1] - g, z = t[i + 2] - b, e = x * x * 0.55 + y * y * 0.75 + z * z * 0.35; if (e < d) { d = e; best = i / 3; } } return (this.near[k] = best);
  }
  /** One picture (RGBA), shown for so many hundredths of a second. */
  add(d: Uint8ClampedArray, hundredths: number) {
    const { w, h, was, o } = this; let x0 = w, y0 = h, x1 = -1, y1 = -1;
    if (was) { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; if (Math.abs(d[i] - was[i]) + Math.abs(d[i + 1] - was[i + 1]) + Math.abs(d[i + 2] - was[i + 2]) > 9) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } } if (x1 < 0) { x0 = y0 = 0; x1 = y1 = 0; } } else { x0 = y0 = 0; x1 = w - 1; y1 = h - 1; }
    const W = x1 - x0 + 1, H = y1 - y0 + 1, out = new Uint8Array(W * H), kept = was ?? new Uint8ClampedArray(d.length), c = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = ((y + y0) * w + x + x0) * 4; if (was && Math.abs(d[i] - was[i]) + Math.abs(d[i + 1] - was[i + 1]) + Math.abs(d[i + 2] - was[i + 2]) <= 9) { out[y * W + x] = this.none; continue; }
      const e = BAYER[((y + y0) & 3) * 4 + ((x + x0) & 3)] * this.spread; out[y * W + x] = this.find(c(d[i] + e) | 0, c(d[i + 1] + e) | 0, c(d[i + 2] + e) | 0); kept[i] = d[i]; kept[i + 1] = d[i + 1]; kept[i + 2] = d[i + 2];
    }
    this.was = kept; o.put(0x21, 0xf9, 4, was ? 0x05 : 0x04); o.two(Math.max(2, Math.round(hundredths))); o.put(was ? this.none : 0, 0); o.put(0x2c); o.two(x0); o.two(y0); o.two(W); o.two(H); o.put(0); pack(o, out, this.bits);
  }
  end(): Uint8Array<ArrayBuffer> { this.o.put(0x3b); return this.o.b.slice(0, this.o.n) as Uint8Array<ArrayBuffer>; }
}
