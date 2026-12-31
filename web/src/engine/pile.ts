// Prints thrown on a table: pictures that lie turned, one over the other, and stay. layers.ts looks for upright boxes only.
// Between two calm moments the points that changed are the new print; the turned box that covers them best is where it lies.
import { CELL, type Moment, type Size } from './frames.ts';

const median = (v: number[]) => { const w = [...v].sort((a, b) => a - b); return w[w.length >> 1] ?? 0; };
/** Middle, size and turn (degrees, clockwise), in points of the small copy. */
export interface Turned { x: number; y: number; w: number; h: number; rot: number }
export interface Print extends Turned { i: number; settled: number; from: number; rim: number; rimColor: string } // from: how large it is when it comes in, 1: just there; rim: width of its plain border as a share of its width
export interface Pile { a: number; b: number; ground: string | null; prints: Print[] }

const inIt = (r: Turned, x: number, y: number) => { const k = (r.rot * Math.PI) / 180, c = Math.cos(k), s = Math.sin(k), dx = x - r.x, dy = y - r.y; return Math.abs(dx * c + dy * s) <= r.w / 2 && Math.abs(dy * c - dx * s) <= r.h / 2; };
/** Points that differ between two moments, without specks. */
const changed = (a: Moment, b: Moment, z: Size) => {
  const { w, h } = z, d = new Uint8Array(w * h); for (let i = 0; i < d.length; i++) d[i] = Math.abs(a.m[i] - b.m[i]) > 11 ? 1 : 0;
  for (let c = 0; c < z.cols * z.rows; c++) { let far = 0; for (let j = 0; j < 3; j++) far = Math.max(far, Math.abs(a.hue[c * 3 + j] - b.hue[c * 3 + j])); if (far > 26) { const X = (c % z.cols) * CELL, Y = ((c / z.cols) | 0) * CELL; for (let y = 1; y < CELL - 1; y++) for (let x = 1; x < CELL - 1; x++) d[(Y + y) * w + X + x] = 1; } } // another colour of the same brightness
  const o = new Uint8Array(w * h); let n = 0; for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; let s = 0; for (const k of [-w - 1, -w, -w + 1, -1, 1, w - 1, w, w + 1]) s += d[i + k]; if (d[i] ? s > 2 : s > 5) { o[i] = 1; n++; } }
  return { o, n };
};
/** The turned box that covers the points best: what lies in it should be marked, what is marked should lie in it. */
const boxFor = (o: Uint8Array, z: Size): { r: Turned; fit: number } | null => {
  const { w, h } = z, px: number[] = [], py: number[] = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (o[y * w + x]) { px.push(x); py.push(y); }
  if (px.length < w * h * 0.03) return null;
  const score = (r: Turned) => { let hit = 0, all = 0; const R = Math.hypot(r.w, r.h) / 2, x0 = Math.max(0, Math.floor(r.x - R)), x1 = Math.min(w - 1, Math.ceil(r.x + R)), y0 = Math.max(0, Math.floor(r.y - R)), y1 = Math.min(h - 1, Math.ceil(r.y + R)); for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (inIt(r, x, y)) { all++; hit += o[y * w + x]; } return hit / (all + px.length - hit); };
  let best: Turned | null = null, top = 0;
  const lay = (rot: number) => {
    const k = (rot * Math.PI) / 180, c = Math.cos(k), s = Math.sin(k), u = px.map((x, i) => x * c + py[i] * s).sort((p, q) => p - q), v = px.map((x, i) => py[i] * c - x * s).sort((p, q) => p - q), e = Math.floor(px.length * 0.004), a = u[e], b = u[u.length - 1 - e], p = v[e], q = v[v.length - 1 - e], mu = (a + b) / 2, mv = (p + q) / 2, r = { x: mu * c - mv * s, y: mu * s + mv * c, w: b - a + 1, h: q - p + 1, rot }, f = score(r); if (f > top) { top = f; best = r; }
  };
  for (let rot = -30; rot <= 30; rot += 2) lay(rot);
  if (!best) return null;
  for (let near = (best as Turned).rot, d = -2.5; d <= 2.5; d += 0.5) lay(near + d);
  let at: Turned = best;
  for (const step of [2, 1, 0.5, 0.25]) for (let go = true, n = 0; go && n < 12; n++) { go = false; for (const key of ['rot', 'x', 'y', 'w', 'h'] as const) for (const d of [-step, step]) { const r: Turned = { ...at, [key]: at[key] + d }, f = score(r); if (f > top + 1e-4) { top = f; at = r; go = true; } } }
  return { r: at, fit: top };
};
/** Width and colour of a plain border, seen in the print's own directions. */
const rimOf = (m: Moment, z: Size, r: Turned): { rim: number; color: string } => {
  const k = (r.rot * Math.PI) / 180, c = Math.cos(k), s = Math.sin(k), at = (u: number, v: number) => { const x = Math.round(r.x + u * c - v * s), y = Math.round(r.y + u * s + v * c); return x < 0 || y < 0 || x >= z.w || y >= z.h ? -1 : m.m[y * z.w + x]; };
  const ring = (d: number) => { const v: number[] = [], W = r.w / 2 - d, H = r.h / 2 - d; for (let q = -0.9; q <= 0.9; q += 0.06) { v.push(at(q * W, -H), at(q * W, H), at(-W, q * H), at(W, q * H)); } return v.filter((x) => x >= 0); };
  const even = (d: number) => { const v = ring(d), m = median(v); return v.filter((x) => Math.abs(x - m) < 26).length / Math.max(1, v.length); }, start = [1.2, 0.6, 1.8, 2.4].reduce((p, q) => (even(q) > even(p) + 0.03 ? q : p)), first = ring(start), mid = median(first); if (even(start) < 0.82 || (mid > 50 && mid < 190)) return { rim: 0, color: '' };
  let d = start; while (d < r.w * 0.14) { const v = ring(d + 0.5); if (v.filter((x) => Math.abs(x - mid) < 40).length < v.length * 0.72) break; d += 0.5; }
  return d >= r.w * 0.14 || d < 1.5 ? { rim: 0, color: '' } : { rim: d / r.w, color: mid > 150 ? '#f8f8f6' : '#101010' };
};
const plainOf = (m: Moment): string | null => { const mid = median([...m.m.filter((_, i) => i % 7 === 0)]); let off = 0; for (const v of m.m) if (Math.abs(v - mid) > 8) off++; if (off > m.m.length * 0.02) return null; const c = [0, 0, 0], n = m.hue.length / 3; for (let i = 0; i < m.hue.length; i++) c[i % 3] += m.hue[i] / n; return '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join(''); };

/** Prints of one pile have the same border. Where it was not seen on one of them (white on snow), or measured a little off, it takes that of the others. */
const likeRims = (all: Print[]) => {
  const seen = all.filter((p) => p.rim); if (seen.length * 2 < all.length || seen.length < 2) return;
  const short = (p: Print) => Math.min(p.w, p.h), wide = median(seen.map((p) => (p.rim * p.w) / short(p))), light = seen.filter((p) => p.rimColor === seen[0].rimColor).length * 2 >= seen.length ? seen[0].rimColor : seen[seen.length - 1].rimColor;
  for (const p of all) { p.rim = (wide * short(p)) / p.w; p.rimColor = light; }
};

/** Stretches in which one print after the other lands on what lay there before. */
export const pilesOf = (f: Moment[], z: Size): Pile[] => {
  // Calm stretches, and what is new in each compared with the one before.
  const calm: { a: number; b: number }[] = []; let from = 0; const busy = (i: number) => { let n = 0; const a = f[i - 1].m, b = f[i].m; for (let k = 0; k < a.length; k += 2) if (Math.abs(a[k] - b[k]) > 7) n++; return n * 2 > a.length * 0.004; };
  for (let i = 1; i <= f.length; i++) if (i === f.length || busy(i)) { if (f[i - 1].t - f[from].t > 0.12) calm.push({ a: from, b: i - 1 }); from = i; }
  const out: Pile[] = []; let now: Pile | null = null;
  const done = () => { if (now && now.prints.length > 1 && now.prints.filter((p) => Math.abs(p.rot) > 1.5).length * 2 >= now.prints.length) { likeRims(now.prints); out.push(now); } now = null; };
  for (let k = 1; k < calm.length; k++) {
    const p = calm[k - 1], q = calm[k], { o, n } = changed(f[p.b], f[q.a], z), got = n < z.w * z.h * 0.8 && f[q.a].t - f[p.b].t < 0.9 ? boxFor(o, z) : null;
    if (!got || got.fit < 0.72 || got.r.w < z.w * 0.2) { done(); continue; }
    now ??= { a: p.a, b: q.b, ground: plainOf(f[p.b]), prints: [] };
    // Its size while it comes in.
    let size = 1; const early = p.b + 1; if (q.a - early > 1) { const e = boxFor(changed(f[p.b], f[Math.min(q.a, early + 1)], z).o, z); if (e && e.fit > 0.5) size = Math.min(3, Math.max(0.2, Math.sqrt((e.r.w * e.r.h) / (got.r.w * got.r.h)))); }
    const rim = rimOf(f[q.a], z, got.r); now.prints.push({ ...got.r, i: early, settled: q.a, from: Math.abs(size - 1) < 0.06 ? 1 : size, rim: rim.rim, rimColor: rim.color }); now.b = q.b;
  }
  done(); return out;
};
/** The prints as layers. A plain border is a sheet of its own under the picture, a little larger. */
export const printLayers = (p: Pile, f: Moment[], z: Size) => p.prints.flatMap((q, k) => {
  const start = f[q.i].t, end = p.b + 1 < f.length ? f[p.b + 1].t : Infinity, dur = Math.max(0.05, f[q.settled].t - start), at = (d: number) => ({ x: (q.x + 0.5) / z.w, y: (q.y + 0.5) / z.h, w: (q.w - 0.5 - 2 * d) / z.w, h: (q.h - 0.5 - 2 * d) / z.h }), rot = Math.abs(q.rot) < 0.3 ? 0 : q.rot;
  const one = (d: number, layer: number, solid?: string) => { const box = at(d), big = { ...box, w: box.w * q.from, h: box.h * q.from }; return { start, end, box, rot, layer, e: q.settled, ...(solid ? { solid } : {}), ...(dur > 0.08 ? { fade: Math.min(0.5, dur * 0.6), ...(q.from !== 1 ? { keys: [{ t: 0, box: big }, { t: dur * 0.5, box: { ...box, w: box.w * (1 + (q.from - 1) * 0.2), h: box.h * (1 + (q.from - 1) * 0.2) } }, { t: dur, box }] } : {}) } : {}) }; };
  return [...(q.rim ? [one(0, 2 * k + 1, q.rimColor)] : []), one(q.rim * q.w, 2 * k + 2)];
});
