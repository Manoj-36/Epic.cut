// The outline of a cut-out object over time, small enough to live in a project. For each picture there is a rectangle,
// which moves with the object, and in it a grid of cells from outside to inside in 16 steps. Outside the rectangle there
// is nothing. Every picture is packed on its own, so any moment opens at once and only a few are ever unpacked.
// As a file, "ECM2": width and height of the video and the number of pictures as 32-bit numbers; for each picture its
// time, x, y, w, h in pixels (floats), the cells across and down (16 bit) and its length in bytes; then the pictures.
// Files of the first kind, "ECM1", still open: one square of cells over the whole picture, packed with deflate.
export interface Matte {
  t: Float32Array;
  rect: Float32Array; // x, y, w, h of each picture as parts of the video's width and height; may reach over its rim
  size: Uint16Array; // cells across and down
  get: (i: number) => Uint8Array; // the cells, 0 outside to 255 inside
}
export interface Outline { t: number; rect: [number, number, number, number]; w: number; h: number; bytes: Uint8Array } // rect in pixels

// ---------- packing one picture ----------
// Blocks of 8 by 8 cells are all outside, all inside or mixed. In mixed ones each cell is guessed from the ones above and
// before it, and only how wrong the guess was costs room. The numbers go through an adaptive arithmetic coder.

const SPOTS = 9 * 2 + 64 * 2 + 16 * 16, B0 = 0, Z0 = 18, M0 = Z0 + 128;
const fresh = () => new Uint16Array(SPOTS).fill(1024);
const near = (v: number) => (v === 0 ? 0 : v === 15 ? 3 : v < 8 ? 1 : 2);

class Writer {
  private low = 0; private range = 0xffffffff; private held = 0; private run = 1; private out: number[] = []; private p = fresh();
  bit(c: number, b: number) {
    const q = this.p[c], bound = (this.range >>> 11) * q;
    if (b) { this.low += bound; this.range = (this.range - bound) >>> 0; this.p[c] = q - (q >> 4); } else { this.range = bound; this.p[c] = q + ((2048 - q) >> 4); }
    while (this.range < 0x1000000) { this.range = (this.range << 8) >>> 0; this.shift(); }
  }
  private shift() {
    if (this.low < 0xff000000 || this.low >= 0x100000000) { const up = this.low >= 0x100000000 ? 1 : 0; let b = this.held; do { this.out.push((b + up) & 255); b = 255; } while (--this.run); this.held = Math.floor(this.low / 0x1000000) & 255; }
    this.run++; this.low = (this.low % 0x1000000) * 256;
  }
  end() { for (let i = 0; i < 5; i++) this.shift(); return Uint8Array.from(this.out.slice(1)); }
}
class Taker {
  private code = 0; private range = 0xffffffff; private at = 0; private p = fresh();
  private d: Uint8Array;
  constructor(d: Uint8Array) { this.d = d; for (let i = 0; i < 4; i++) this.code = ((this.code << 8) | this.next()) >>> 0; }
  private next() { return this.at < this.d.length ? this.d[this.at++] : 0; }
  bit(c: number): number {
    const q = this.p[c], bound = (this.range >>> 11) * q; let b = 0;
    if (this.code < bound) { this.range = bound; this.p[c] = q + ((2048 - q) >> 4); } else { this.code = (this.code - bound) >>> 0; this.range = (this.range - bound) >>> 0; this.p[c] = q - (q >> 4); b = 1; }
    while (this.range < 0x1000000) { this.range = (this.range << 8) >>> 0; this.code = ((this.code << 8) | this.next()) >>> 0; }
    return b;
  }
}
/** Walks over the cells in one and the same way for packing and unpacking: `bit` writes the wish, or reads and answers. */
const walk = (v: Uint8Array, w: number, h: number, bit: (c: number, wish: number) => number) => {
  const bw = Math.ceil(w / 8), bh = Math.ceil(h / 8), kind = new Uint8Array(bw * bh);
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
    const x0 = x * 8, y0 = y * 8, x1 = Math.min(w, x0 + 8), y1 = Math.min(h, y0 + 8), first = v[y0 * w + x0]; let flat = first === 0 || first === 15;
    for (let j = y0; flat && j < y1; j++) for (let i = x0; i < x1; i++) if (v[j * w + i] !== first) { flat = false; break; }
    const c = B0 + ((x ? kind[y * bw + x - 1] : 0) * 3 + (y ? kind[(y - 1) * bw + x] : 0)) * 2;
    if (bit(c, flat ? 0 : 1)) kind[y * bw + x] = 1; else { const full = bit(c + 1, first ? 1 : 0); kind[y * bw + x] = full * 2; if (full) for (let j = y0; j < y1; j++) v.fill(15, j * w + x0, j * w + x1); }
    if (kind[y * bw + x] !== 1) continue;
    for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) {
      const at = j * w + i, W = i ? v[at - 1] : 0, N = j ? v[at - w] : 0, E = j && i + 1 < w && (j === y0 || i + 1 < x1) ? v[at - w + 1] : N, NW = i && j ? v[at - w - 1] : 0, z = Z0 + (near(W) * 16 + near(N) * 4 + near(E)) * 2, q = v[at];
      if (!bit(z, q ? 1 : 0)) { v[at] = 0; continue; }
      if (bit(z + 1, q === 15 ? 1 : 0)) { v[at] = 15; continue; }
      const m = M0 + Math.max(0, Math.min(15, W + N - NW)) * 16; let k = 1; for (let b = 3; b >= 0; b--) k = (k << 1) | bit(m + k, (q >> b) & 1);
      v[at] = k & 15;
    }
  }
};
/** Cells of 0 to 255 as bytes. */
export const packCells = (cells: Uint8Array, w: number, h: number): Uint8Array => { const v = new Uint8Array(w * h), o = new Writer(); for (let i = 0; i < v.length; i++) v[i] = (cells[i] * 15 + 127) / 255; walk(v, w, h, (c, b) => { o.bit(c, b); return b; }); return o.end(); };
export const unpackCells = (d: Uint8Array, w: number, h: number): Uint8Array => { const v = new Uint8Array(w * h), o = new Taker(d); walk(v, w, h, (c) => o.bit(c)); for (let i = 0; i < v.length; i++) v[i] *= 17; return v; };

// ---------- the file ----------

const HEAD = 16, ROW = 28, bad = () => new Error('This outline is damaged.');
export const packMatte = (W: number, H: number, pics: Outline[]): Blob => {
  const head = new Uint8Array(HEAD + ROW * pics.length), v = new DataView(head.buffer); head.set([69, 67, 77, 50]); [W, H, pics.length].forEach((x, i) => v.setUint32(4 + 4 * i, x, true));
  pics.forEach((p, i) => { const o = HEAD + ROW * i; [p.t, ...p.rect].forEach((x, k) => v.setFloat32(o + 4 * k, x, true)); v.setUint16(o + 20, p.w, true); v.setUint16(o + 22, p.h, true); v.setUint32(o + 24, p.bytes.length, true); });
  return new Blob([head, ...pics.map((p) => p.bytes as Uint8Array<ArrayBuffer>)], { type: 'application/octet-stream' });
};
/** The pictures of a new file as they are packed, to take some of them over into another. */
export const outlinesOf = async (b: Blob): Promise<Outline[]> => {
  const a = new Uint8Array(await b.arrayBuffer()), v = new DataView(a.buffer); if (a.length < HEAD + ROW || String.fromCharCode(...a.subarray(0, 4)) !== 'ECM2') throw bad();
  const n = v.getUint32(12, true), out: Outline[] = []; let at = HEAD + ROW * n; if (!n || at > a.length) throw bad();
  for (let i = 0; i < n; i++) {
    const o = HEAD + ROW * i, f = (k: number) => v.getFloat32(o + 4 * k, true), w = v.getUint16(o + 20, true), h = v.getUint16(o + 22, true), len = v.getUint32(o + 24, true);
    if (!w || !h || w > 1024 || h > 1024 || at + len > a.length || !(f(3) > 0 && f(4) > 0)) throw bad();
    out.push({ t: f(0), rect: [f(1), f(2), f(3), f(4)], w, h, bytes: a.subarray(at, at + len) }); at += len;
  }
  return out;
};
/** Keeps the last few pictures that were asked for. */
const few = (make: (i: number) => Uint8Array) => { const m = new Map<number, Uint8Array>(); return (i: number) => { let c = m.get(i); if (c) m.delete(i); else { c = make(i); if (m.size > 3) m.delete(m.keys().next().value!); } m.set(i, c); return c; }; };
export const readMatte = async (b: Blob): Promise<Matte> => {
  const v = new DataView(await b.slice(0, HEAD).arrayBuffer()); if (v.byteLength < 13) throw bad();
  if (v.getUint32(0, false) === 0x45434d31) return readFirst(b);
  const all = await outlinesOf(b), W = v.getUint32(4, true), H = v.getUint32(8, true); if (!W || !H) throw bad();
  return { t: Float32Array.from(all, (p) => p.t), rect: Float32Array.from(all.flatMap((p) => [p.rect[0] / W, p.rect[1] / H, p.rect[2] / W, p.rect[3] / H])), size: Uint16Array.from(all.flatMap((p) => [p.w, p.h])), get: few((i) => unpackCells(all[i].bytes, all[i].w, all[i].h)) };
};
const readFirst = async (b: Blob): Promise<Matte> => {
  const a = new Uint8Array(await b.arrayBuffer()), v = new DataView(a.buffer), side = v.getUint32(4, true), k = v.getUint32(8, true), n = (side * side) >> 1; if (!side || side > 512 || !k || 12 + 4 * k > a.length) throw bad();
  const cells = new Uint8Array(await new Response(new Blob([a.slice(12 + 4 * k)]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()); if (cells.length !== n * k) throw bad();
  for (let i = n; i < cells.length; i++) cells[i] ^= cells[i - n];
  return { t: Float32Array.from({ length: k }, (_, i) => v.getFloat32(12 + 4 * i, true)), rect: Float32Array.from({ length: 4 * k }, (_, i) => (i % 4 > 1 ? 1 : 0)), size: new Uint16Array(2 * k).fill(side), get: few((i) => { const o = new Uint8Array(2 * n); for (let q = 0; q < n; q++) { const c = cells[i * n + q]; o[2 * q] = (c & 15) * 17; o[2 * q + 1] = (c >> 4) * 17; } return o; }) };
};
/** Which two pictures a moment of the file lies between, and how far from the first, in sixteenths. */
export const matteAt = (m: Matte, s: number): { i: number; j: number; u: number } => {
  let i = 0, hi = m.t.length - 1; while (i < hi) { const q = (i + hi + 1) >> 1; if (m.t[q] <= s + 1e-3) i = q; else hi = q - 1; }
  const j = Math.min(i + 1, m.t.length - 1), gap = m.t[j] - m.t[i];
  return { i, j, u: gap > 0 && gap < 0.5 ? Math.max(0, Math.min(1, Math.round(((s - m.t[i]) / gap) * 16) / 16)) : 0 };
};
type Box = [number, number, number, number];
const rectOf = (m: Matte, i: number): Box => [m.rect[4 * i], m.rect[4 * i + 1], m.rect[4 * i + 2], m.rect[4 * i + 3]];
/** How far the thing moved from one picture to another: of a few guesses (not at all, its middle, its upper corners) the one that brings both outlines best together. */
export const moved = (m: Matte, i: number, j: number): [number, number] => {
  const p = rectOf(m, i), q = rectOf(m, j), a = m.get(i), b = m.get(j), aw = m.size[2 * i], ah = m.size[2 * i + 1], bw = m.size[2 * j], bh = m.size[2 * j + 1];
  const on = (c: Uint8Array, w: number, h: number, r: Box, x: number, y: number) => { const X = Math.floor(((x - r[0]) / r[2]) * w), Y = Math.floor(((y - r[1]) / r[3]) * h); return X >= 0 && Y >= 0 && X < w && Y < h && c[Y * w + X] > 127; };
  let best: [number, number] = [0, 0], top = -1;
  for (const d of [[0, 0], [q[0] + q[2] / 2 - p[0] - p[2] / 2, q[1] + q[3] / 2 - p[1] - p[3] / 2], [q[0] - p[0], q[1] - p[1]], [q[0] + q[2] - p[0] - p[2], q[1] - p[1]], [q[0] + q[2] / 2 - p[0] - p[2] / 2, q[1] - p[1]]] as [number, number][]) {
    let both = 0, any = 0; const x0 = Math.min(p[0] + d[0], q[0]), y0 = Math.min(p[1] + d[1], q[1]), w = Math.max(p[0] + d[0] + p[2], q[0] + q[2]) - x0, h = Math.max(p[1] + d[1] + p[3], q[1] + q[3]) - y0;
    for (let k = 0; k < 1024; k++) { const x = x0 + (((k & 31) + 0.5) / 32) * w, y = y0 + (((k >> 5) + 0.5) / 32) * h, u = on(a, aw, ah, p, x - d[0], y - d[1]), v = on(b, bw, bh, q, x, y); if (u && v) both++; if (u || v) any++; }
    const s = any ? both / any : 0; if (s > top + (top < 0 ? 0 : 0.02)) { top = s; best = d; }
  }
  return best;
};
/** Where both outlines lie at a moment between them, each moved towards the other, and the rectangle around the two. */
export const placed = (m: Matte, { i, j, u }: { i: number; j: number; u: number }): { a: Box; b: Box; box: Box } => {
  const a = rectOf(m, i); if (!u || i === j) return { a, b: a, box: a };
  const b = rectOf(m, j), [x, y] = moved(m, i, j); a[0] += x * u; a[1] += y * u; b[0] -= x * (1 - u); b[1] -= y * (1 - u);
  const l = Math.min(a[0], b[0]), t = Math.min(a[1], b[1]); return { a, b, box: [l, t, Math.max(a[0] + a[2], b[0] + b[2]) - l, Math.max(a[1] + a[3], b[1] + b[3]) - t] };
};
