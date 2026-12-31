// Finds lines that somebody drew over a video, by what stays: a point under a pen takes one strong colour at one moment and keeps it, whatever
// moves behind it, and along a drawn line that moment runs on from point to point. Letters come all at once, things in the picture move.
// strokes.ts looks at the shape in single pictures; this file looks at each point over time, so lines that touch words of their own colour,
// very thick lines and lines over a restless picture are found too.
import type { StrokeSlot } from '../core/strokes.ts';

type Word = { text?: string; start: number; end: number; x: number; y: number; w: number; h: number; style?: { color?: string } };
/** Stretches in which one point kept one colour. */
interface Runs { n: number; px: Int32Array; from: Uint16Array; to: Uint16Array; col: Uint8Array; gap: Uint8Array }
const TOL = 34, SHORT = 3, MOST = 5e6, LOOK = 4;
const grown = (r: Runs): Runs => { const k = r.px.length * 2, copy = <T extends Int32Array | Uint16Array | Uint8Array>(a: T, b: T) => { b.set(a); return b; }; return { n: r.n, px: copy(r.px, new Int32Array(k)), from: copy(r.from, new Uint16Array(k)), to: copy(r.to, new Uint16Array(k)), col: copy(r.col, new Uint8Array(k * 3)), gap: copy(r.gap, new Uint8Array(k)) }; };
/** The same stretches, those of one point side by side, oldest first: looking round a point then stays in one place of the memory. */
const byPoint = (r: Runs, points: number): Runs => {
  const at = new Int32Array(points + 1), o: Runs = { n: r.n, px: new Int32Array(r.n), from: new Uint16Array(r.n), to: new Uint16Array(r.n), col: new Uint8Array(r.n * 3), gap: new Uint8Array(r.n) }; for (let i = 0; i < r.n; i++) at[r.px[i] + 1]++; for (let p = 0; p < points; p++) at[p + 1] += at[p];
  for (let i = 0; i < r.n; i++) { const k = at[r.px[i]]++; o.px[k] = r.px[i]; o.from[k] = r.from[i]; o.to[k] = r.to[i]; o.gap[k] = r.gap[i]; o.col[k * 3] = r.col[i * 3]; o.col[k * 3 + 1] = r.col[i * 3 + 1]; o.col[k * 3 + 2] = r.col[i * 3 + 2]; } return o;
};
/** Could this be ink: a full colour, near white, or near black. */
const strong = (r: number, g: number, b: number) => { const hi = Math.max(r, g, b), lo = Math.min(r, g, b); return hi - lo > 62 || lo > 158 || hi < 48; };

const ROUND = [[4, 0], [-4, 0], [0, 4], [0, -4], [3, 3], [3, -3], [-3, 3], [-3, -3]];

export class Ink {
  readonly w: number; readonly h: number; private ts: number[] = []; private views: Uint8Array[] = []; private head = new Int32Array(0); private next = new Int32Array(0); private born: number[] = []; private r: Runs;
  /** Texts that are no words: the tip of a drawn arrow is easily read as a 7. Known after `find`. */
  readonly tips = new Set<Word>(); private texts: Word[] = []; private rims: { box: number[]; a: number; z: number; col: number[] }[] = [];
  private mean: Uint8Array; private was: Uint8Array; private wait: Uint8Array; private from: Uint16Array; private last: Uint16Array; private miss: Uint8Array;
  constructor(w: number, h: number) { this.w = w; this.h = h; const n = w * h, k = 65536; this.mean = new Uint8Array(n * 3); this.was = new Uint8Array(n * 3); this.wait = new Uint8Array(n * 3); this.from = new Uint16Array(n); this.last = new Uint16Array(n); this.miss = new Uint8Array(n); this.r = { n: 0, px: new Int32Array(k), from: new Uint16Array(k), to: new Uint16Array(k), col: new Uint8Array(k * 3), gap: new Uint8Array(k) }; }

  /** One moment, as the pixels of a picture of w by h. Moments come about ten times a second, in order. */
  push(d: ArrayLike<number>, t: number) {
    const { mean, was, wait, from, last, miss } = this, n = this.w * this.h, i = this.ts.length; if (i > 65000) return; this.ts.push(t); this.born.push(0); if (i % LOOK === 0) this.views.push(this.half(d));
    if (!i) { for (let p = 0, q = 0, k = 0; p < n; p++, q += 4, k += 3) { mean[k] = d[q]; mean[k + 1] = d[q + 1]; mean[k + 2] = d[q + 2]; } this.born[0] = n; return; }
    let fresh = 0;
    for (let p = 0, q = 0, k = 0; p < n; p++, q += 4, k += 3) {
      const r = d[q], g = d[q + 1], b = d[q + 2], a = Math.abs(r - mean[k]), e = Math.abs(g - mean[k + 1]), f = Math.abs(b - mean[k + 2]);
      if (a <= TOL && e <= TOL && f <= TOL) { last[p] = i; miss[p] = 0; if (a > 3 || e > 3 || f > 3) { mean[k] += (r - mean[k]) / 3; mean[k + 1] += (g - mean[k + 1]) / 3; mean[k + 2] += (b - mean[k + 2]) / 3; } continue; }
      const again = miss[p] && Math.abs(r - wait[k]) <= TOL && Math.abs(g - wait[k + 1]) <= TOL && Math.abs(b - wait[k + 2]) <= TOL;
      if (miss[p] && (again || miss[p] > 1)) {
        this.keep(p); was[k] = mean[k]; was[k + 1] = mean[k + 1]; was[k + 2] = mean[k + 2]; from[p] = again ? i - 1 : i; last[p] = i; miss[p] = 0; mean[k] = r; mean[k + 1] = g; mean[k + 2] = b; if (again) this.born[i - 1]++; else fresh++; continue;
      }
      miss[p]++; wait[k] = r; wait[k + 1] = g; wait[k + 2] = b;
    }
    this.born[i] += fresh;
  }
  /** A copy at half the size, to look up what lay beside a line. */
  private half(d: ArrayLike<number>) { const { w, h } = this, W = w >> 1, H = h >> 1, o = new Uint8Array(W * H * 3); for (let y = 0, k = 0; y < H; y++) for (let x = 0; x < W; x++, k += 3) { const q = (y * 2 * w + x * 2) * 4, u = q + 4, v = q + w * 4; for (let c = 0; c < 3; c++) o[k + c] = (d[q + c] + d[u + c] + d[v + c] + d[v + 4 + c]) >> 2; } return o; }
  /** The share of the places beside a line that have another colour than the ink. Beside the edge of a thing it is about half, round a line all. */
  private clear(b: Bit) {
    const { w, h, r } = this, W = w >> 1, H = h >> 1, on = new Set<number>(); for (const i of b.all) on.add(r.px[i]); let n = 0, all = 0; const i0 = Math.min(this.views.length - 1, Math.ceil((b.a + (b.z - b.a) * 0.8) / LOOK)), v = this.views[i0], s = Math.max(1, b.all.length >> 9);
    for (let k = 0; k < b.all.length; k += s) { const p = r.px[b.all[k]], x = p % w, y = (p / w) | 0;
      for (const [dx, dy] of ROUND) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w - 1 || Y >= h - 1) continue; const q = Y * w + X; if (on.has(q) || on.has(q + 1) || on.has(q - 1) || on.has(q + w) || on.has(q - w)) continue; const c = (Math.min(H - 1, Y >> 1) * W + Math.min(W - 1, X >> 1)) * 3; all++; if (Math.max(Math.abs(v[c] - b.col[0]), Math.abs(v[c + 1] - b.col[1]), Math.abs(v[c + 2] - b.col[2])) > 55) n++; } }
    return all ? n / all : 0;
  }
  private keep(p: number) {
    const a = this.from[p], b = this.last[p], k = p * 3, m = this.mean, w = this.was; if (b - a < SHORT - 2 || !a || !strong(m[k], m[k + 1], m[k + 2])) return;
    const gap = Math.max(Math.abs(m[k] - w[k]), Math.abs(m[k + 1] - w[k + 1]), Math.abs(m[k + 2] - w[k + 2])); if (gap < 36 || (b - a < SHORT - 1 && gap < 115)) return;
    let r = this.r; if (r.n >= MOST) return; if (r.n === r.px.length) r = this.r = grown(r);
    const i = r.n++; r.px[i] = p; r.from[i] = a; r.to[i] = b; r.col[i * 3] = m[k]; r.col[i * 3 + 1] = m[k + 1]; r.col[i * 3 + 2] = m[k + 2]; r.gap[i] = gap;
  }

  /** Is a white or grey line that was seen in single pictures also one that came and stayed? Letters on the move are taken for lines there. After `find`. */
  backs(s: StrokeSlot): boolean {
    const c = rgb(s.color), { w, h, ts, r } = this; const { x, y, w: bw, h: bh } = s.box; if (s.draw < 0.2 && this.digit({ x0: (x - bw / 2) * w, y0: (y - bh / 2) * h, x1: (x + bw / 2) * w, y1: (y + bh / 2) * h }, lengthOf(s.pts.map(([u, v]) => [u * w, v * h])), s.start)) return false;
    // Looked at here over time it was the rim of a thing.
    if (this.rims.some((q) => { const u = Math.min(q.box[2], x + bw / 2) - Math.max(q.box[0], x - bw / 2), v = Math.min(q.box[3], y + bh / 2) - Math.max(q.box[1], y - bh / 2), A = (q.box[2] - q.box[0]) * (q.box[3] - q.box[1]); return u > 0 && v > 0 && u * v > (A + bw * bh - u * v) * 0.6 && q.a < s.end && q.z > s.start && Math.max(...c.map((k, m) => Math.abs(k - q.col[m]))) < 80; })) return false;
    if (Math.max(...c) - Math.min(...c) > 100 || !this.head.length) return true; if (Math.hypot(s.box.w * w, s.box.h * h) < Math.hypot(w, h) * 0.13) return false; let n = 0, all = 0;
    for (let i = 1; i < s.pts.length; i++) { const [x0, y0] = s.pts[i - 1], [x1, y1] = s.pts[i], k = Math.max(1, Math.round(Math.hypot((x1 - x0) * w, (y1 - y0) * h) / 2)); for (let j = 0; j < k; j++) { const X = Math.round((x0 + ((x1 - x0) * j) / k) * w), Y = Math.round((y0 + ((y1 - y0) * j) / k) * h); all++; let ok = false;
      for (let dy = -1; dy <= 1 && !ok; dy++) for (let dx = -1; dx <= 1 && !ok; dx++) if (X + dx >= 0 && Y + dy >= 0 && X + dx < w && Y + dy < h) for (let q = this.head[(Y + dy) * w + X + dx]; q >= 0 && !ok; q = this.next[q]) ok = this.born[r.from[q]] < w * h * 0.3 && ts[r.from[q]] > s.start - 0.25 && ts[r.from[q]] < s.start + s.draw + 0.3 && Math.max(...c.map((v, m) => Math.abs(v - r.col[q * 3 + m]))) < 70;
      if (ok) n++; } }
    return n > all * 0.5;
  }

  /** A letter or digit nobody read: curled, and in one row with words that came at about that time. It counts when it was there at once. */
  private digit(b: { x0: number; y0: number; x1: number; y1: number }, len: number, t: number) {
    const { w, h } = this, y = (b.y0 + b.y1) / 2; if (this.texts.some((q) => q.w * w > (b.x1 - b.x0) * 0.5 && Math.abs(q.start - t) < 0.8 && Math.abs(q.x * w - (b.x0 + b.x1) / 2) < (b.x1 - b.x0) * 0.2 && Math.abs(q.y * h - y) < (b.y1 - b.y0) * 0.25)) return false; /* a ring with a word in it */ return len > Math.hypot(b.x1 - b.x0, b.y1 - b.y0) * 1.9 && this.texts.some((q) => { const n = q.text?.split('\n').length || 1, H = (q.h * h) / n, off = Math.max(b.x0 - (q.x + q.w / 2) * w, (q.x - q.w / 2) * w - b.x1); return Math.abs(q.start - t) < 0.5 && Math.abs(y - q.y * h) < H * 0.5 * n && off < H * 1.5 && b.y1 - b.y0 < H * 3; });
  }
  /** Is this one letter a piece of a line: do its points go on well beyond it, in the same colour, and were they there first? */
  private tip(q: Word): boolean {
    const c = q.style?.color ?? '', { w, h, ts, r, head, next } = this; if ([...(q.text ?? '').replace(/[^\p{L}\p{N}]/gu, '')].length !== 1 || !/^#[0-9a-f]{6}$/i.test(c)) return false;
    const col = rgb(c), x0 = (q.x - q.w / 2) * w - 2, x1 = (q.x + q.w / 2) * w + 2, y0 = (q.y - q.h / 2) * h - 2, y1 = (q.y + q.h / 2) * h + 2, all: number[] = [], had = new Set<number>(), like = (j: number, k: number[], d: number) => Math.max(...k.map((v, m) => Math.abs(v - r.col[j * 3 + m]))) <= d;
    for (let y = Math.max(0, Math.ceil(y0)); y <= Math.min(h - 1, y1); y++) for (let x = Math.max(0, Math.ceil(x0)); x <= Math.min(w - 1, x1); x++) for (let j = head[y * w + x]; j >= 0; j = next[j]) if (ts[r.from[j]] > q.start - 0.4 && ts[r.from[j]] < q.start + 0.4 && like(j, col, 60)) { all.push(j); had.add(j); }
    const own = all.length; if (own < 6) return false; const born = mid(all.map((j) => r.from[j])); let out = 0, first = 0, far = 0; // the shaft of an arrow is longer than its tip
    for (let k = 0; k < all.length && all.length < own + 4000; k++) { const i = all[k], p = r.px[i], x = p % w, y = (p / w) | 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; for (let j = head[Y * w + X]; j >= 0; j = next[j]) { if (had.has(j) || Math.abs(r.from[j] - r.from[i]) > 2 || !like(j, col, 60)) continue; had.add(j); all.push(j); if (X < x0 || X > x1 || Y < y0 || Y > y1) { out++; far = Math.max(far, x0 - X, X - x1, y0 - Y, Y - y1); if (r.from[j] < born) first++; } } } }
    return out > own * 0.5 && first > out * 0.5 && far > Math.max(x1 - x0, y1 - y0) * 0.8;
  }

  find(cuts: number[], words: Word[], end: number, trace?: (...x: unknown[]) => void): StrokeSlot[] {
    const { w, h, ts } = this, N = w * h; if (ts.length < 4) return []; for (let p = 0; p < N; p++) this.keep(p);
    this.r = byPoint(this.r, N);
    const r = this.r, head = this.head = new Int32Array(N).fill(-1), next = this.next = new Int32Array(r.n), step = (ts[ts.length - 1] - ts[0]) / (ts.length - 1), diag = Math.hypot(w, h), side = Math.min(w, h);
    for (let i = 0; i < r.n; i++) { next[i] = head[r.px[i]]; head[r.px[i]] = i; }
    // Moments between which the picture changes: a line does not run on over a cut unless it is there in full on both sides.
    const cutAt = (i: number) => i > 0 && cuts.some((c) => c > ts[i - 1] + 0.01 && c <= ts[i] + 0.01), done = new Uint8Array(r.n), bits: Bit[] = [], hint = new Uint8Array(ts.length + 1); for (let i = 0; i < ts.length; i++) if (cutAt(i)) hint[i] = 1;
    const texts = words.filter((q) => { const no = this.tip(q); if (no) this.tips.add(q); return !no; }); this.texts = texts;
    // Letters: points that took a word's colour in its place as it came. A ring that touches them must not run on into them.
    const tint = texts.map((q) => { const c = q.style?.color ?? ''; return /^#[0-9a-f]{6}$/i.test(c) ? rgb(c) : null; }), lettered = new Uint8Array(r.n), burst = this.born.map((n) => n > N * 0.3);
    texts.forEach((q, i) => {
      const x0 = Math.max(0, Math.floor((q.x - q.w / 2 - 0.003) * w)), x1 = Math.min(w - 1, Math.ceil((q.x + q.w / 2 + 0.003) * w)), y0 = Math.max(0, Math.floor((q.y - q.h / 2 - 0.003) * h)), y1 = Math.min(h - 1, Math.ceil((q.y + q.h / 2 + 0.003) * h)), mine: number[] = [], at = new Map<number, number>();
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) for (let j = head[y * w + x]; j >= 0; j = next[j]) { const t = ts[r.from[j]]; if (t > q.start - 0.16 && t < q.start + 0.36 && (!tint[i] || Math.max(...tint[i]!.map((v, k) => Math.abs(v - r.col[j * 3 + k]))) < 75)) { mine.push(j); at.set(r.from[j], (at.get(r.from[j]) ?? 0) + 1); } }
      // Most of the letters came at one moment. What follows later under the word is not a letter any more.
      const peak = [...at].reduce((a, b) => (b[1] > a[1] ? b : a), [0, 0])[0]; for (const j of mine) if (r.from[j] <= peak + 1) lettered[j] = done[j] = 1;
    });
    // Points beside each other that took the same colour at nearly the same moment.
    // The strongest points come first: they are ink through and through, those on the rim are mixed with what is behind and could lead astray.
    const many = new Int32Array(257), row = new Int32Array(r.n); for (let i = 0; i < r.n; i++) many[255 - r.gap[i] + 1]++; for (let g = 0; g < 256; g++) many[g + 1] += many[g]; for (let i = 0; i < r.n; i++) row[many[255 - r.gap[i]]++] = i;
    for (const s of row) {
      if (done[s] || burst[r.from[s]]) continue; done[s] = 1; const all = [s], S = s * 3;
      for (let c = 0; c < all.length; c++) {
        const i = all[c], p = r.px[i], x = p % w, y = (p / w) | 0, k = i * 3;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
          for (let j = head[Y * w + X]; j >= 0; j = next[j]) { if (r.to[j] < r.from[i]) break; if (done[j] || burst[r.from[j]] || Math.abs(r.from[j] - r.from[i]) > 2 || r.from[j] > r.to[i] || r.from[i] > r.to[j]) continue; const q = j * 3; if (Math.abs(r.col[q] - r.col[k]) > 46 || Math.abs(r.col[q + 1] - r.col[k + 1]) > 46 || Math.abs(r.col[q + 2] - r.col[k + 2]) > 46 || Math.max(Math.abs(r.col[q] - r.col[S]), Math.abs(r.col[q + 1] - r.col[S + 1]), Math.abs(r.col[q + 2] - r.col[S + 2])) > 80) continue; done[j] = 1; all.push(j); } }
      }
      if (all.length < 9 || all.length > N * 0.07) continue; const b = bitOf(all, r, w); if (Math.hypot(b.x1 - b.x0, b.y1 - b.y0) < 5 || b.fat > side * 0.06 + 2) continue; b.clear = this.clear(b); if (b.clear < 0.55) continue; bits.push(b);
    }
    trace?.('bits', bits.length, 'runs', r.n);
    const near = (a: number[], b: number[], d: number) => Math.abs(a[0] - b[0]) <= d && Math.abs(a[1] - b[1]) <= d && Math.abs(a[2] - b[2]) <= d;
    // Letters: they came together with a word that stands there, in its colour.
    const wordy = (b: Bit) => { let n = 0; for (const i of b.all) { const x = ((r.px[i] % w) + 0.5) / w, y = (((r.px[i] / w) | 0) + 0.5) / h, t = ts[r.from[i]]; if (texts.some((q) => Math.abs(x - q.x) < q.w * 0.5 + 0.012 && Math.abs(y - q.y) < q.h * 0.5 + 0.012 && t > q.start - 0.25 && t < q.start + 0.35)) n++; } return n / b.all.length; };
    // Or a letter that stands out anew because the picture behind it changed: it lies in a word of its colour.
    const letter = (b: Bit) => [0, 1, 2, 3].some((k) => burst[b.a - k] || hint[b.a - k]) && texts.some((q, i) => tint[i] && near(b.col, tint[i]!, 75) && ts[b.a] > q.start - 0.2 && ts[b.a] < q.end && b.x0 / w > q.x - q.w / 2 - 0.012 && b.x1 / w < q.x + q.w / 2 + 0.012 && b.y0 / h > q.y - q.h / 2 - 0.012 && b.y1 / h < q.y + q.h / 2 + 0.012);
    const good = bits.filter((b) => wordy(b) < 0.5 && !letter(b)).sort((a, b) => b.all.length - a.all.length).slice(0, 1500 + Math.round(ts[ts.length - 1] * 40)), out: StrokeSlot[] = [];
    // Bits of one line: one colour, about one width, close to each other in place and time.
    const used = new Set<Bit>(), taken: { px: Uint8Array; a: number; z: number }[] = [];
    for (const b0 of good) {
      if (used.has(b0) || b0.all.length < 14) continue; if (taken.some((q) => { if (q.a > b0.to || q.z < b0.a) return false; let n = 0; for (const i of b0.all) n += q.px[r.px[i]]; return n > b0.all.length * 0.5; })) continue; used.add(b0); const mine = [b0]; let col = b0.col, a = b0.a, z = b0.z, wide = b0.wide;
      // Where the picture changed while the pen was moving, everything is new at once: only points of this colour that go on from the line are its own.
      if (b0.clear > 0.8) { const more = [...b0.all], has = new Set(more.map((i) => r.px[i])), most = b0.all.length * 1.5 + 60, was = more.length; for (let c = 0; c < more.length && more.length < was + most; c++) { const p = r.px[more[c]], x = p % w, y = (p / w) | 0; for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const X = x + dx, Y = y + dy, q = Y * w + X; if (X < 0 || Y < 0 || X >= w || Y >= h || has.has(q)) continue; for (let j = head[q]; j >= 0; j = next[j]) if (r.from[j] >= a - 2 && r.from[j] <= z + 3 && !lettered[j] && Math.abs(r.col[j * 3] - col[0]) <= 42 && Math.abs(r.col[j * 3 + 1] - col[1]) <= 42 && Math.abs(r.col[j * 3 + 2] - col[2]) <= 42) { has.add(q); more.push(j); break; } } }
        if (more.length > was && more.length < was + most) { const b = bitOf(more, r, w); b.clear = this.clear(b); if (b.fat <= b0.wide * 1.45 + 1.5 && b.clear > b0.clear - 0.08) { mine[0] = b; a = Math.min(a, b.a); z = Math.max(z, b.z); } } }
      for (let m = 0; m < mine.length; m++) for (const q of good) { if (q.a > z + 3 || q.z < a - 3 || q.to < a + 1 || !near(q.col, col, 52) || used.has(q) || q.fat > wide * 2.2 + 2) continue; const u = mine[m], reach = Math.max(...col) < 60 ? 4 + wide * 1.5 : 5 + wide * 2.5 + side * 0.03; /* much is dark in any picture */ if (q.x0 > u.x1 + reach || q.x1 < u.x0 - reach || q.y0 > u.y1 + reach || q.y1 < u.y0 - reach || apart(u, q, r, w, reach) > reach) continue; used.add(q); mine.push(q); a = Math.min(a, q.a); z = Math.max(z, q.z); }
      const all = [...new Set(mine.flatMap((q) => q.all))], b = mine.length > 1 ? bitOf(all, r, w) : mine[0]; const span = Math.hypot(b.x1 - b.x0, b.y1 - b.y0); if (all.length < 40 || span < diag * 0.05) continue;
      if (mine.length > 1) b.clear = this.clear(b); const line = way(all, r, w, h), len = lengthOf(line), ink = inkOf(all, r); col = ink.col; wide = ink.area / Math.max(1, len);
      // When it is there: as long as a good part of its points have its colour.
      const has = new Int32Array(ts.length + 1); { const seen = new Set<number>(); for (const i of all) { const p = r.px[i]; if (seen.has(p)) continue; seen.add(p); for (let j = head[p]; j >= 0; j = next[j]) if (r.to[j] >= b.a && Math.max(Math.abs(r.col[j * 3] - col[0]), Math.abs(r.col[j * 3 + 1] - col[1]), Math.abs(r.col[j * 3 + 2] - col[2])) < 80) { has[Math.max(b.a, r.from[j])]++; has[r.to[j] + 1]--; } } for (let k = 1; k <= ts.length; k++) has[k] += has[k - 1]; }
      const top = Math.max(...has); let stop = b.z; for (let k = b.z; k < ts.length; k++) { if (has[k] > top * 0.45) stop = k; else if (k > stop + 1) break; }
      const life = (stop - b.a + 1) * step, grew = (b.z - b.a) * step, up = 1 - line.bad, mess = ink.mess, sat = Math.max(...col) - Math.min(...col);
      const note = (why: string) => trace?.(why, +ts[b.a].toFixed(2), +ts[stop].toFixed(2), [b.x0, b.y0, b.x1, b.y1].join(), 'n', all.length, 'bits', mine.length, 'len', Math.round(len), 'wide', +wide.toFixed(1), 'fat', b.fat, 'grew', +grew.toFixed(2), 'up', +up.toFixed(2), 'col', col.join(), 'mess', mess, 'gap', ink.gap, 'clear', +b.clear.toFixed(2), 'wordy', +wordy(b).toFixed(2));
      // The pen does not stop on its way: some of the line came at every moment. Words that come one by one leave gaps.
      const each = new Int32Array(b.z - b.a + 1); for (const i of all) { const k = r.from[i] - b.a; if (k >= 0 && k < each.length) each[k]++; } if (each.length > 3 && each.filter((n) => n > all.length * 0.03).length < each.length * 0.65) { note('halting'); continue; }
      if (life < 0.26) { note('short'); continue; }
      // A letter or digit nobody read: curled, there at once, and in one row with words that came at about that time.
      if (grew < step * 1.6 && this.digit(b, len, ts[b.a])) { note('digit'); continue; }
      if (b.clear < (len > diag * 0.25 && ink.gap > 150 ? 0.77 : ink.gap < 90 ? 0.92 : 0.8) || b.y1 < 5 || b.x1 < 5 || b.y0 > h - 6 || b.x0 > w - 6) { if (b.clear < 0.75 && ink.gap > 100) this.rims.push({ box: [b.x0 / w, b.y0 / h, b.x1 / w, b.y1 / h], a: ts[b.a], z: ts[stop], col }); note('edge'); continue; } // the rim of a thing: beside it is more of the same
      if (len < diag * 0.055 || len < wide * 4.5 || len < span * 0.75) { note('stub'); continue; }
      if (wide > side * 0.045 + 1.5 || b.fat > wide * 1.45 + 1.5) { note('fat'); continue; }
      const clean = mess <= (wide < 1.7 ? 26 : 12) && b.clear > 0.95 && ink.gap > 80 && mine.length < 3, full = ink.gap > 120 && len > diag * 0.3 && (sat > 130 ? mess <= 14 && b.clear > 0.85 : Math.min(...col) > 185 && b.clear > 0.98 && grew > step * 3); // or a long line in a full colour
      if (Math.max(...col) < 60 && (b.x0 < w * 0.05 || b.x1 > w * 0.95 || b.y0 < h * 0.04 || b.y1 > h * 0.96) && len < diag * 0.2) { note('dark rim'); continue; } // pictures are often dark there
      if (Math.max(...col) < 60 && (ink.gap < (len > diag * 0.2 && mess < 7 && up > 0.8 ? 85 : 105) || mess > 12 || b.clear < 0.9 || up < 0.7 || len < diag * 0.1)) { note('dark'); continue; }
      if (grew < step * 1.6 && mine.length > 2 && mid(mine.map((q) => q.y1 - q.y0)) > (b.y1 - b.y0) * 0.45) { note('letters'); continue; }
      if (grew < step * 0.9 && !(len > diag * 0.12 && clean)) { note('sudden'); continue; }
      if (grew >= step * 0.9 && up < (clean ? (grew < step * 2.6 && len > diag * 0.1 ? 0 : 0.5) : full ? (sat > 130 ? 0.45 : 0.55) : 0.75)) { note('jumbled'); continue; }
      if (ink.gap < (len > diag * 0.3 && up > 0.9 && b.clear > 0.98 ? 45 : 58) || !(sat > (wide < 1.4 && len > diag * 0.2 && up > 0.8 ? 70 : 95) || Math.min(...col) > 185 || Math.max(...col) < 45) || mess > 40) { note('pale'); continue; }
      // Ink is even. Twigs, wires and glints on water that a camera filmed are not: short, of many shades, in many bits, or thinner than a pen when dark.
      if (!(up > 0.95 && b.clear > 0.95) && len < diag * 0.3 && (mess > 18 && ink.gap < 170 || Math.max(...col) < 60 && wide < 1.3 || sat < 112 && sat > 60 && Math.min(...col) < 170 || Math.min(...col) > 170 && mine.length > 5) || wide < 1 && mess > 24) { note('uneven'); continue; }
      // Parts of letters, and the gaps between them, are short and lie among words.
      const among = all.reduce((n, i) => { const x = ((r.px[i] % w) + 0.5) / w, y = (((r.px[i] / w) | 0) + 0.5) / h; return n + Number(texts.some((q) => q.start < ts[stop] && q.end > ts[b.a] - 0.05 && Math.abs(x - q.x) < q.w * 0.5 + 0.004 && Math.abs(y - q.y) < q.h * 0.5 + 0.004)); }, 0) / all.length;
      const tall = Math.max(0, ...texts.filter((q) => q.start < ts[stop] && q.end > ts[b.a] && q.x + q.w / 2 > b.x0 / w && q.x - q.w / 2 < b.x1 / w && q.y + q.h / 2 > b.y0 / h && q.y - q.h / 2 < b.y1 / h).map((q) => (q.h * h) / (q.text?.split('\n').length || 1)));
      if (among > 0.6 && len < diag * 0.2 && !(clean && grew > step * 1.6) && !(b.x1 - b.x0 > tall * 2 && mine.length < 3 && up > 0.8)) { note('among'); continue; }
      if (Math.min(...col) > 170 && (len > span * 3.4 && up < 0.6 && wide < 3 || len > span * 2.8 && up < 0.75 && wide < 1.5)) { note('curly'); continue; }
      // Black that is still there after the picture has changed twice is a dark place in all of them.
      if (Math.max(...col) < 60 && cuts.filter((c) => c > ts[b.z] + 0.05 && c < ts[stop] - 0.2).length > 1) { note('dark on'); continue; }
      note('LINE');
      { const px = new Uint8Array(N); for (const i of all) for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const q = r.px[i] + dy * w + dx; if (q >= 0 && q < N) px[q] = 1; } taken.push({ px, a: b.a, z: stop }); }
      const start = Math.max(0, ts[b.a] - step * 0.5), cut = cuts.find((c) => c > ts[stop] - 0.02 && c < ts[stop] + step * 2.6), over = stop >= ts.length - 2 ? end : cut ?? ts[stop] + step * (has[stop + 1] > top * 0.08 ? 1.1 : 0.5), /* the last of it still fading */ xs = line.map((q) => q[0] / w), ys = line.map((q) => q[1] / h), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      out.push({ start, end: over, draw: Math.max(0.1, Math.min(grew + step * 0.5, over - start)), color: '#' + col.map((v) => Math.round(v).toString(16).padStart(2, '0')).join(''), width: Math.max(0.0025, Math.min(0.06, wide / side)), pts: line.map((q) => [+(q[0] / w).toFixed(4), +(q[1] / h).toFixed(4)]), box: { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: Math.max(0.004, x1 - x0), h: Math.max(0.004, y1 - y0) } });
    }
    // Only where the line itself was found; everything else was a word after all.
    for (const q of this.tips) if (!out.some((s) => s.start < q.end && s.end > q.start && Math.abs(s.box.x - q.x) < s.box.w / 2 + 0.01 && Math.abs(s.box.y - q.y) < s.box.h / 2 + 0.01)) this.tips.delete(q);
    return out.slice(0, 60).sort((a, b) => a.start - b.start);
  }
}

interface Bit { all: number[]; x0: number; y0: number; x1: number; y1: number; a: number; z: number; to: number; col: number[]; fat: number; wide: number; even: number; clear: number }
const mid = (v: number[]) => v.sort((a, b) => a - b)[v.length >> 1];
const bitOf = (all: number[], r: Runs, w: number): Bit => {
  let x0 = 1e9, y0 = 1e9, x1 = 0, y1 = 0; const on = new Set<number>(), fr: number[] = [], to: number[] = []; for (const i of all) { const p = r.px[i], x = p % w, y = (p / w) | 0; on.add(p); fr.push(r.from[i]); to.push(r.to[i]); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  fr.sort((a, b) => a - b); to.sort((a, b) => a - b);
  // How far each point is from the rim, in rings: twice that is the width there.
  let rim = on, k = 0; const deep: number[] = []; for (; rim.size && k < 40; k++) { const inner = new Set<number>(); for (const p of rim) if (rim.has(p - 1) && rim.has(p + 1) && rim.has(p - w) && rim.has(p + w)) inner.add(p); deep.push(rim.size - inner.size); rim = inner; }
  // Of the rings that hold more than a few points, the innermost one says how thick it gets; the mean says how thick it is.
  let left = 0, fat = 1; for (let q = deep.length - 1; q >= 0; q--) { left += deep[q]; if (left > on.size * 0.05) { fat = q * 2 + 1; break; } } const wide = Math.max(1, (on.size / Math.max(1, deep[0])) * 2);
  return { all, x0, y0, x1, y1, a: fr[Math.floor(fr.length * 0.06)], z: fr[Math.floor(fr.length * 0.94)], to: to[Math.floor(to.length * 0.6)], col: inkOf(all, r).col, fat, wide, clear: 0, even: on.size / Math.max(1, (x1 - x0 + 1) * (y1 - y0 + 1)) };
};
/** The colour of the ink is that of the points that changed most: the others are mixed with what is behind them. */
const inkOf = (all: number[], r: Runs) => {
  const gaps = all.map((i) => r.gap[i]).sort((a, b) => a - b), lim = gaps[Math.floor(gaps.length * 0.6)], top = all.filter((i) => r.gap[i] >= lim), col = [0, 1, 2].map((c) => mid(top.map((i) => r.col[i * 3 + c]))), off = top.map((i) => Math.max(...col.map((v, c) => Math.abs(v - r.col[i * 3 + c])))).sort((a, b) => a - b);
  let area = 0; const seen = new Set<number>(); for (const i of all) { if (seen.has(r.px[i])) continue; seen.add(r.px[i]); area += Math.min(1, r.gap[i] / Math.max(1, gaps[Math.floor(gaps.length * 0.7)])); }
  return { col, mess: off[Math.floor(off.length * 0.7)], gap: gaps[gaps.length >> 1], area };
};
const apart = (a: Bit, b: Bit, r: Runs, w: number, reach: number) => { let best = 1e9; const s = a.all.length > 600 ? 2 : 1, q = b.all.length > 600 ? 3 : 1; for (let i = 0; i < a.all.length; i += s) { const p = r.px[a.all[i]], x = p % w, y = (p / w) | 0; if (x < b.x0 - reach || x > b.x1 + reach || y < b.y0 - reach || y > b.y1 + reach) continue; for (let j = 0; j < b.all.length; j += q) { const u = r.px[b.all[j]], d = Math.hypot((u % w) - x, ((u / w) | 0) - y); if (d < best) best = d; } if (best <= 2) return best; } return best; };
const lengthOf = (l: number[][]) => l.reduce((a, q, k) => (k ? a + Math.hypot(q[0] - l[k - 1][0], q[1] - l[k - 1][1]) : 0), 0);

type Spot = { x: number; y: number; b: number };
/** How well a row of moments only goes up: 1 does, 0 is no order at all. */
const ordered = (v: number[]) => { let up = 0, all = 0; for (let i = 0; i < v.length; i++) for (let j = i + 1; j < v.length; j++) if (Math.abs(v[j] - v[i]) >= 1) { all++; if (v[j] > v[i]) up++; } return all ? (up / all) * 2 - 1 : 1; };
/** The way the pen went, with the moment at each place. The points are thinned to a middle line first, then walked from the earliest end on. */
const way = (all: number[], r: Runs, w: number, h: number): [number, number, number][] & { jumps: number; bad: number } => {
  const born = new Map<number, number>(); for (const i of all) { const p = r.px[i], q = born.get(p); if (q === undefined || r.from[i] < q) born.set(p, r.from[i]); }
  const thin = thinned(new Set(born.keys()), w, h), pts: Spot[] = [...thin].map((p) => ({ x: p % w, y: (p / w) | 0, b: born.get(p) ?? 0 })); if (pts.length < 2) return Object.assign([], { jumps: 0, bad: 1 });
  // A single point's moment is rough; the middle of its neighbours' is better.
  const cell = new Map<number, Spot[]>(), key = (x: number, y: number) => Math.floor(y / 8) * 4096 + Math.floor(x / 8); for (const q of pts) { const k = key(q.x, q.y); cell.get(k)?.push(q) ?? cell.set(k, [q]); }
  const about = (x: number, y: number) => { const o: Spot[] = []; for (let dy = -8; dy <= 8; dy += 8) for (let dx = -8; dx <= 8; dx += 8) o.push(...(cell.get(key(x + dx, y + dy)) ?? [])); return o; };
  const calm = pts.map((q) => { const v = about(q.x, q.y).filter((u) => Math.hypot(u.x - q.x, u.y - q.y) < 3.5).map((u) => u.b); return mid(v); }); pts.forEach((q, i) => { q.b = calm[i]; });
  const around = (q: Spot, set: Set<Spot>, far: number) => about(q.x, q.y).filter((u) => u !== q && set.has(u) && Math.hypot(u.x - q.x, u.y - q.y) < far), every = new Set(pts);
  // The pen may have begun at an open end, where the first stretch is farthest from what came next, or in a ring where the oldest meets the newest.
  const ends = pts.filter((q) => { const n = around(q, every, 4.3); if (n.length < 2) return n.length === 1; let sx = 0, sy = 0; for (const u of n) { const d = Math.hypot(u.x - q.x, u.y - q.y); sx += (u.x - q.x) / d; sy += (u.y - q.y) / d; } return Math.hypot(sx, sy) / n.length > 0.8; });
  const old = Math.min(...calm), first = pts.filter((q) => q.b <= old + 1), then = pts.filter((q) => q.b === old + 2), most = <T>(v: T[], f: (q: T) => number) => v.reduce((a, q) => (f(q) > f(a) ? q : a)), far = then.length ? most(first, (q) => Math.min(...then.map((u) => Math.hypot(u.x - q.x, u.y - q.y)))) : first[0], seam = most(first, (q) => Math.max(0, ...around(q, every, 6).map((u) => u.b)) - q.b);
  const starts = [far, seam], step = Math.max(1, Math.floor(ends.length / 6)); ends.sort((a, b) => a.b - b.b).forEach((q, i) => { if (i % step === 0 && starts.every((u) => Math.hypot(u.x - q.x, u.y - q.y) > 3)) starts.push(q); });
  let out: [number, number, number][] = [], least = 1e9;
  for (const from of starts) {
    const left = new Set(pts), go: [number, number, number][] = []; let cur: Spot = from, dx = 0, dy = 0, leap = 0, all = 1;
    for (let n = 0; n < 4000; n++) {
      left.delete(cur); go.push([cur.x + 0.5, cur.y + 0.5, cur.b]); const c = cur;
      let best: Spot | null = null, cost = 1e9; const look = (q: Spot) => { const ux = q.x - c.x, uy = q.y - c.y, d = Math.hypot(ux, uy), turn = dx || dy ? 1 - (ux * dx + uy * dy) / (d * Math.hypot(dx, dy) + 1e-6) : 0, v = d + turn * (d < 2 ? 1.2 : 3) + Math.max(0, q.b - c.b - 1) * 2 + Math.max(0, c.b - q.b); if (v < cost) { cost = v; best = q; } };
      for (const q of around(c, left, 7)) look(q); if (!best) { if (left.size < pts.length * 0.08) break; for (const q of left) look(q); } if (!best) break;
      const b = best as Spot, ux = b.x - c.x, uy = b.y - c.y, d = Math.hypot(ux, uy); all += d; leap += Math.max(0, d - 10); dx = dx * 0.7 + ux; dy = dy * 0.7 + uy; const L = Math.hypot(dx, dy) || 1; if (L > 4) { dx = (dx / L) * 4; dy = (dy / L) * 4; }
      for (const q of around(c, left, 1.1)) if (q !== b) left.delete(q); cur = b;
    }
    const bad = leap / all + (1 - ordered(go.filter((_, i) => i % Math.ceil(go.length / 60) === 0).map((q) => q[2]))) / 2; if (bad < least) { least = bad; out = go; }
  }
  let jumps = 0; for (let i = 1; i < out.length; i++) { const d = Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]); jumps += Math.max(0, d - 10); }
  return Object.assign(simple(smooth(out), 0.6), { jumps, bad: least });
};
const smooth = (p: [number, number, number][]) => p.map((q, i): [number, number, number] => { if (!i || i === p.length - 1) return q; const a = p[i - 1], b = p[i + 1]; return Math.hypot(a[0] - b[0], a[1] - b[1]) > 5 ? q : [(a[0] + q[0] * 2 + b[0]) / 4, (a[1] + q[1] * 2 + b[1]) / 4, q[2]]; });
/** Zhang and Suen: takes points off the rim until a line one point wide is left. */
const thinned = (on: Set<number>, w: number, h: number): Set<number> => {
  // Small holes would become rings: fill them first.
  const add: number[] = []; for (const p of on) for (const q of [p + 1, p - 1, p + w, p - w]) if (!on.has(q) && q >= 0 && q < w * h) { let n = 0; for (const u of [q + 1, q - 1, q + w, q - w]) if (on.has(u)) n++; if (n >= 3) add.push(q); } for (const q of add) on.add(q);
  const whole = [...on]; for (let round = 0; round < 40; round++) { let any = false;
    for (let s = 0; s < 2; s++) { const off: number[] = [];
      for (const p of on) { const v = [p - w, p - w + 1, p + 1, p + w + 1, p + w, p + w - 1, p - 1, p - w - 1].map((q) => (on.has(q) ? 1 : 0)); let n = 0, turn = 0; for (let k = 0; k < 8; k++) { n += v[k]; if (!v[k] && v[(k + 1) % 8]) turn++; } if (n < 2 || n > 6 || turn !== 1) continue; if (s ? v[0] * v[2] * v[6] || v[0] * v[4] * v[6] : v[0] * v[2] * v[4] || v[2] * v[4] * v[6]) continue; off.push(p); }
      for (const p of off) on.delete(p); if (off.length) any = true; }
    if (!any) break; }
  // A slanted line two points wide is eaten up from its end: where nothing is left nearby, points go back in.
  const by = (p: number, d: number) => { for (let y = -d; y <= d; y++) for (let x = -d; x <= d; x++) if (on.has(p + y * w + x)) return true; return false; }, deep = Math.ceil(whole.length / Math.max(1, on.size) / 2) + 1; for (const p of whole) if (!by(p, Math.max(2, deep))) on.add(p);
  return on;
};
const simple = (p: [number, number, number][], tol: number): [number, number, number][] => {
  if (p.length < 3) return p; const a = p[0], b = p[p.length - 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); let k = 0, far = 0;
  for (let i = 1; i < p.length - 1; i++) { const d = L < 1 ? Math.hypot(p[i][0] - a[0], p[i][1] - a[1]) : Math.abs((b[0] - a[0]) * (a[1] - p[i][1]) - (a[0] - p[i][0]) * (b[1] - a[1])) / L; if (d > far) { far = d; k = i; } }
  return far > tol ? [...simple(p.slice(0, k + 1), tol).slice(0, -1), ...simple(p.slice(k), tol)] : [a, b];
};
const rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), rim = (s: StrokeSlot, m = 0.008) => [s.box.x - s.box.w / 2 - m, s.box.y - s.box.h / 2 - m, s.box.x + s.box.w / 2 + m, s.box.y + s.box.h / 2 + m], size = (b: number[]) => (b[2] - b[0]) * (b[3] - b[1]);
/** How far a point is from a line. */
const away = (p: number[], l: number[][]) => { let d = 1e9; for (let i = 1; i < l.length; i++) { const [x, y] = l[i - 1], u = l[i][0] - x, v = l[i][1] - y, k = Math.max(0, Math.min(1, ((p[0] - x) * u + (p[1] - y) * v) / (u * u + v * v || 1))); d = Math.min(d, Math.hypot(p[0] - x - u * k, p[1] - y - v * k)); } return d; };
/** What both ways of looking found, each line once: where they agree on one, the fuller of the two, and the earlier start. */
export const bothWays = (ink: StrokeSlot[], ridge: StrokeSlot[]): StrokeSlot[] => {
  const out = ink.map((s) => ({ ...s }));
  for (const q of ridge) {
    const b = rim(q), same = out.map((s, i) => { const a = rim(s), w = Math.min(a[2], b[2]) - Math.max(a[0], b[0]), h = Math.min(a[3], b[3]) - Math.max(a[1], b[1]); return { i, a, o: w > 0 && h > 0 && s.start < q.end && q.start < s.end && Math.max(...rgb(s.color).map((v, k) => Math.abs(v - rgb(q.color)[k]))) < 90 ? (w * h) / Math.min(size(a), size(b)) : 0 }; }).filter((x) => x.o > 0.5);
    if (!same.length) { out.push(q); continue; }
    const k = same.sort((x, y) => size(y.a) - size(x.a))[0]; if (size(b) <= size(k.a) * 1.12) { const l = out[k.i]; if (q.end > l.end && q.end < l.end + 0.25) l.end = q.end; continue; }
    const early = Math.min(q.start, ...same.map((x) => out[x.i].start)), to = q.end; for (const i of same.map((x) => x.i).sort((x, y) => y - x)) out.splice(i, 1); out.push({ ...q, start: early, draw: Math.min(to - early, q.draw + q.start - early) });
  }
  // A tangle of points that lies on a longer line was a part of it, seen before the words came over it.
  for (const a of [...out].sort((x, y) => x.pts.length - y.pts.length)) {
    const on = out.find((b) => b !== a && size(rim(b)) > size(rim(a)) * 1.5 && b.start < a.end && a.start < b.end && Math.max(...rgb(a.color).map((v, k) => Math.abs(v - rgb(b.color)[k]))) < 60 && a.pts.filter((p) => away(p, b.pts) < 0.014).length > a.pts.length * 0.5);
    if (!on) continue; const to = on.start + on.draw; on.start = Math.min(on.start, a.start); on.draw = to - on.start; on.end = Math.max(on.end, a.end); out.splice(out.indexOf(a), 1);
  }
  // Three and more side by side in one row, of one colour and there from one moment on: the letters of a word nobody read.
  const mate = (a: StrokeSlot, b: StrokeSlot) => Math.abs(a.start - b.start) < 0.12 && Math.abs(a.end - b.end) < 0.2 && Math.max(...rgb(a.color).map((v, k) => Math.abs(v - rgb(b.color)[k]))) < 70 && Math.abs(a.box.y - b.box.y) < Math.min(a.box.h, b.box.h) * 0.5 && (a === b || Math.abs(a.box.x - b.box.x) > (a.box.w + b.box.w) * 0.4) && Math.max(a.box.h, b.box.h) < Math.min(a.box.h, b.box.h) * 2.2;
  return out.filter((a) => out.filter((b) => mate(a, b)).length < 3).sort((a, b) => a.start - b.start).slice(0, 60);
};
