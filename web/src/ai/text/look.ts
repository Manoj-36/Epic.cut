// Separates letters from whatever is behind them, and reads off their colours, outline, box and shadow.
// Letters keep their colour from frame to frame while the picture behind them moves, so several moments of the same line are laid over each other.
import { type Patch, type Shape, distance, median, shapesOf } from './pixels.ts';

export type Yuv = [number, number, number];
export interface Look {
  w: number; h: number; // pixels of the masks
  letters: Float32Array; // 0..1, the fill of the letters
  solid: Float32Array; // letters with their outline
  fill: Yuv; fill2: Yuv | null; // second colour of a top to bottom gradient
  tint: Yuv; // the colour the letters were given: thin ones never quite show it, because they mix with what lies behind
  accent: Yuv | null; // another colour that some of the words have, or have at times
  hollow: boolean; // only an outline, see-through inside
  edge: Yuv | null; edgeW: number; // outline colour and width in pixels
  box: { colour: Yuv; x0: number; y0: number; x1: number; y1: number; round: number } | null; // round: corner radius in pixels
  shadow: number; shadowColour: Yuv; // 0..1
  score: number; // how letter-like the mask is
}

const far = (d: Float32Array, n: number, i: number, c: Yuv) => { const a = d[i] - c[0], b = (d[n + i] - c[1]) * 1.5, e = (d[2 * n + i] - c[2]) * 1.5; return Math.sqrt(a * a + b * b + e * e); };
const gap = (a: Yuv, b: Yuv) => Math.hypot(a[0] - b[0], (a[1] - b[1]) * 1.5, (a[2] - b[2]) * 1.5);
const lerp = (a: Yuv, b: Yuv, k: number): Yuv => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

/** Main colours among the given pixels. */
const palette = (d: Float32Array, n: number, at: number[], k = 6): { c: Yuv; n: number }[] => {
  const step = Math.max(1, Math.floor(at.length / 2500)), s = at.filter((_, i) => i % step === 0);
  if (!s.length) return [];
  const P = (i: number): Yuv => [d[i], d[n + i], d[2 * n + i]];
  let cs: Yuv[] = [P(s[s.length >> 1])];
  while (cs.length < k) { let b = 0, bi = -1; for (const i of s) { let m = Infinity; for (const c of cs) m = Math.min(m, far(d, n, i, c)); if (m > b) { b = m; bi = i; } } if (b < 30) break; cs.push(P(bi)); }
  let num: number[] = [];
  for (let r = 0; r < 7; r++) {
    const sum = cs.map(() => [0, 0, 0, 0]);
    for (const i of s) { let m = Infinity, j = 0; cs.forEach((c, q) => { const v = far(d, n, i, c); if (v < m) { m = v; j = q; } }); if (m < 60) { const t = sum[j]; t[0] += d[i]; t[1] += d[n + i]; t[2] += d[2 * n + i]; t[3]++; } }
    num = sum.map((t) => t[3]); cs = cs.map((c, j) => (sum[j][3] ? [sum[j][0] / sum[j][3], sum[j][1] / sum[j][3], sum[j][2] / sum[j][3]] : c));
  }
  const out: { c: Yuv; n: number }[] = [];
  cs.map((c, j) => ({ c, n: num[j] })).sort((a, b) => b.n - a.n).forEach((q) => { const o = out.find((x) => gap(x.c, q.c) < 20); if (o) o.n += q.n; else if (q.n) out.push({ ...q }); });
  return out;
};

interface Trial { m: Uint8Array; score: number; rim: number; good: Shape[]; sx: number }
const tallOf = (ok: Shape[]) => median(ok.map((s) => s.y1 - s.y0), 0.8);
/** How much a mask looks like one line of letters inside the patch, whose own margin is `pad` on every side. */
const judge = (m: Uint8Array, w: number, h: number, pad: number): Trial => {
  const { shapes, label } = shapesOf(m, w, h), H = h - 2 * pad, W = w - 2 * pad, keep = new Uint8Array(shapes.length + 1);
  let rim = 0; for (let x = 0; x < w; x++) rim += (m[x] ? 1 : 0) + (m[(h - 1) * w + x] ? 1 : 0); for (let y = 0; y < h; y++) rim += (m[y * w] ? 1 : 0) + (m[y * w + w - 1] ? 1 : 0); rim /= 2 * (w + h);
  let good = 0, bad = 0; const ok: Shape[] = [];
  for (const s of shapes) {
    const sh = s.y1 - s.y0, sw = s.x1 - s.x0, touch = s.x0 === 0 || s.y0 === 0 || s.x1 === w || s.y1 === h;
    if (s.n < 4) continue;
    if (touch || sh > H * 1.25 || (sh < H * 0.12 && sw < H * 0.12 && s.n < 9) || (s.n > sh * sw * 0.93 && sh > H * 0.55 && sw > H * 0.5)) { bad += s.n; continue; }
    good += s.n; ok.push(s); keep[s.id] = 1;
  }
  // Shapes wholly above or below where the others stand.
  { const main = ok.filter((s) => s.y1 - s.y0 > tallOf(ok) * 0.6), t0 = median(main.map((s) => s.y0), 0.15), t1 = median(main.map((s) => s.y1), 0.85); if (main.length > 2) for (let k = ok.length - 1; k >= 0; k--) { const s = ok[k], my = (s.y0 + s.y1) / 2; if (my < t0 - H * 0.28 || my > t1 + H * 0.28) { good -= s.n; bad += s.n * 0.3; keep[s.id] = 0; ok.splice(k, 1); } } }
  // Bits of the line above or below, and specks past the ends, are not part of this line.
  const big = median(ok.map((s) => s.n), 0.6);
  for (let k = ok.length - 1; k >= 0; k--) {
    const s = ok[k], my = (s.y0 + s.y1) / 2, small = s.n < big * 0.3; let gapX = Infinity;
    if (small) for (const o of ok) if (o !== s && o.n >= big * 0.3) gapX = Math.min(gapX, Math.max(o.x0 - s.x1, s.x0 - o.x1, 0));
    if (my < pad - H * 0.1 || my > h - pad + H * 0.1 || (small && ok.length > 2 && gapX > H * 0.55)) { good -= s.n; bad += s.n * 0.3; keep[s.id] = 0; ok.splice(k, 1); }
  }
  if (!ok.length) return { m, score: 0, rim, good: ok, sx: 0 };
  const x0 = Math.min(...ok.map((s) => s.x0)), x1 = Math.max(...ok.map((s) => s.x1)), tall = median(ok.map((s) => s.y1 - s.y0), 0.8), used = Math.max(...ok.map((s) => s.y1)) - Math.min(...ok.map((s) => s.y0));
  const own = new Uint8Array(m.length); for (let i = 0; i < own.length; i++) own[i] = keep[label[i]];
  const span = Math.min(1, (x1 - x0) / (W * 0.85)), cover = good / (W * H), first = span * Math.min(1, used / (H * 0.6)) * Math.min(1, tall / (H * 0.35)) * (good / (good + bad)) * Math.max(0, 1 - rim * 4) * Math.min(1, cover / 0.08) * (cover > 0.7 ? 0.4 : 1);
  // Letters are thin everywhere.
  let thick = 0; if (first > 0.12) { const inv = new Uint8Array(own.length); for (let i = 0; i < inv.length; i++) inv[i] = own[i] ? 0 : 1; const d = distance(inv, w, h); for (let i = 0; i < d.length; i++) if (own[i] && d[i] > thick) thick = d[i]; }
  const score = first * (thick > H * 0.24 ? 0.5 : 1);
  return { m: own, score, rim, good: ok, sx: span };
};

/** `ps`: the same line at several moments, all the same size, with `pad` pixels of surroundings. `known`: the letters' colour, if it is. `skip`: marks places that belong to other lines. */
export const lookOf = (ps: Patch[], pad: number, known?: Yuv, skip?: Uint8Array): Look[] => {
  const { w, h } = ps[0], n = w * h, mean = new Float32Array(n * 3), move = new Float32Array(n);
  for (const p of ps) for (let i = 0; i < mean.length; i++) mean[i] += p.d[i] / ps.length;
  for (const p of ps) for (let i = 0; i < n; i++) move[i] = Math.max(move[i], far(p.d, n, i, [mean[i], mean[n + i], mean[2 * n + i]]));
  const inner: number[] = [];
  for (let y = pad; y < h - pad; y++) for (let x = pad; x < w - pad; x++) { const i = y * w + x; if (move[i] < 26 && !skip?.[i]) inner.push(i); }
  const card = known ? null : onCard(ps, mean, w, h, pad, skip); if (card) return [card];
  const cols = palette(mean, n, inner);
  const maskOf = (c: (y: number) => Yuv, tol: number) => { const m = new Uint8Array(n), row = Array.from({ length: h }, (_, y) => c(y)); for (let i = 0; i < n; i++) { const k = row[(i / w) | 0]; let q = 0; for (const p of ps) { const v = far(p.d, n, i, k); if (v > q) q = v; } m[i] = q < tol && !skip?.[i] ? 1 : 0; } return m; };
  const tolOf = (c: Yuv, but: Yuv[] = []) => { let g = 90; for (const o of cols) if (o.n > inner.length * 0.03 && !but.includes(o.c)) { const q = gap(o.c, c); if (q > 1) g = Math.min(g, q); } return Math.max(16, Math.min(44, g * 0.5)); };
  const tries: (Trial & { c: Yuv; c2: Yuv | null; also?: Yuv })[] = cols.slice(0, 6).map(({ c }) => ({ c, c2: null, ...judge(maskOf(() => c, tolOf(c)), w, h, pad) }));
  if (known) { const j = judge(maskOf(() => known, 38), w, h, pad); return j.good.length ? [finish(ps, mean, move, { c: known, c2: null, ...j }, null, false, pad)] : []; }
  // A colour that runs from top to bottom shows up as two or more colours, one above the other.
  const y0 = pad, y1 = h - pad, mids = new Map(cols.slice(0, 6).map((c) => [c, heart(maskOf(() => c.c, 26), w, h)]));
  for (const a of cols.slice(0, 6)) for (const b of cols.slice(0, 6)) {
    if (a === b || gap(a.c, b.c) > 190) continue;
    const ya = mids.get(a)!, yb = mids.get(b)!;
    if (!(yb - ya > (y1 - y0) * 0.22)) continue;
    const at = (y: number) => lerp(a.c, b.c, Math.max(-0.35, Math.min(1.35, (y - ya) / (yb - ya)))), j = judge(maskOf(at, 30), w, h, pad);
    const one = Math.max(...tries.filter((t) => t.c === a.c || t.c === b.c).map((t) => t.score));
    if (j.score > one * 1.12 + 0.03) tries.push({ c: at(y0), c2: at(y1), ...j });
  }
  tries.sort((a, b) => b.score - a.score);
  const out: Look[] = [];
  const area = (m: Uint8Array) => { let k = 0; for (const v of m) k += v; return k; }, masks = new Map<Yuv, Uint8Array>(), plainMask = (c: Yuv) => { let m = masks.get(c); if (!m) masks.set(c, (m = maskOf(() => c, Math.max(30, tolOf(c))))); return m; }, H = h - 2 * pad;
  /** An outline is one colour all the way around the letters, a little way out, and not simply what lies behind them. */
  const outlineOf = (t: Trial & { c: Yuv }): { c: Yuv; m: Uint8Array } | null => {
    const near = distance(t.m, w, h); let best: { c: Yuv; m: Uint8Array } | null = null, top = 0.5;
    for (const { c } of cols) {
      if (gap(c, t.c) < 45) continue;
      const m = plainMask(c), a = [0, 0, 0], an = [1, 1, 1]; let b = 0, bn = 0;
      for (let i = 0; i < n; i++) { const d = near[i]; for (let q = 0; q < 3; q++) if (d >= 1.6 + q * 0.7 && d < 2.7 + q * 0.75) { an[q]++; a[q] += m[i]; } if (d > H * 0.24 && d < H * 0.34) { bn++; b += m[i]; } }
      const share = Math.max(...a.map((v, q) => v / an[q])); const beyond = b / Math.max(1, bn), sure = share > 0.72 ? beyond < share * 0.55 : share > 0.5 && beyond < share * 0.08; if (share > top && sure) { top = share; best = { c, m }; }
    }
    return best;
  };
  // Words in two colours, or words that change colour as they are sung: each colour alone leaves gaps in the line, both together fill it.
  // Where one colour fills the line without a hole as wide as a word, there is no second one to look for.
  const hole = (t: Trial) => { const s = [...t.good].sort((a, b) => a.x0 - b.x0); let x = s[0]?.x1 ?? 0, g = 0; for (const q of s) { g = Math.max(g, q.x0 - x); x = Math.max(x, q.x1); } return g; };
  if (!(tries[0] && tries[0].score > 0.8 && tries[0].sx > 0.95 && hole(tries[0]) < H * 0.5)) { const mid = Array.from({ length: (h - 2 * pad) * (w - 2 * pad) }, (_, i) => (pad + ((i / (w - 2 * pad)) | 0)) * w + pad + (i % (w - 2 * pad))), more = [...cols.slice(0, 6).map((q) => q.c), ...ps.slice(0, 3).flatMap((p) => palette(p.d, n, mid, 6)).map((q) => q.c)].filter((c, i, all) => all.findIndex((o) => gap(o, c) < 25) === i);
    const one = tries.filter((t) => !t.c2).sort((a, b) => b.score - a.score).slice(0, 3); let best: (typeof tries)[number] | null = null;
    for (const a of one) { let own: ReturnType<typeof outlineOf> | undefined; for (const c of more) {
      if (gap(a.c, c) < 60 || (own === undefined ? (own = outlineOf(a)) : own)?.c === c) continue;
      const m = new Uint8Array(n), ta = tolOf(a.c), tb = tolOf(c); for (let i = 0; i < n; i++) { let on = 1; for (const p of ps) if (far(p.d, n, i, a.c) >= ta && far(p.d, n, i, c) >= tb) { on = 0; break; } m[i] = on; }
      const j = judge(m, w, h, pad); if ((j.score > a.score * 1.12 && j.sx > a.sx * 1.12 || (j.score > a.score * 0.97 && area(j.m) > area(a.m) * 1.15)) && j.score > 0.45 && j.score > (best?.score ?? 0)) best = { c: a.c, c2: null, also: c, ...j };
    } }
    if (best) { tries.push(best); tries.sort((a, b) => b.score - a.score); } }
  /** What an outline encloses, in one colour or two, if that is more than the holes of plain letters. */
  const insideOf = (t: Trial & { c: Yuv }): (typeof tries)[number] | null => {
    const out = new Uint8Array(n), st: number[] = []; for (let x = 0; x < w; x++) st.push(x, (h - 1) * w + x); for (let y = 0; y < h; y++) st.push(y * w, y * w + w - 1);
    while (st.length) { const i = st.pop()!; if (out[i] || t.m[i]) continue; out[i] = 1; const x = i % w; if (x) st.push(i - 1); if (x < w - 1) st.push(i + 1); if (i >= w) st.push(i - w); if (i < n - w) st.push(i + w); }
    const holes: number[] = []; for (let i = 0; i < n; i++) if (!out[i] && !t.m[i]) holes.push(i);
    if (holes.length < area(t.m) * 0.45) return null;
    // Its own colours, away from the soft rims, at the first and the last moment.
    const rimOff = distance(t.m, w, h), core = holes.filter((i) => rimOff[i] >= 2); if (core.length < 40) return null;
    const cs = [...new Set([ps[0], ps[ps.length - 1]])].flatMap((p) => palette(p.d, n, core, 4)).filter((q) => q.n > 8 && gap(q.c, t.c) > 45).map((q) => q.c).slice(0, 7), fits = (i: number, a: Yuv, b: Yuv) => { for (const p of ps) if (far(p.d, n, i, a) > 58 && far(p.d, n, i, b) > 58) return false; return true; }, some = core.filter((_, i) => i % Math.max(1, core.length >> 9) === 0), share = (a: Yuv, b: Yuv) => some.reduce((k, i) => k + (fits(i, a, b) ? 1 : 0), 0) / some.length;
    let one: Yuv | null = null, two: Yuv | undefined, top = 0; for (const c of cs) { const k = share(c, c); if (k > top) { top = k; one = c; } }
    if (!one) return null; let pair = top + 0.08; for (const a of cs) for (const b of cs) if (a !== b && gap(a, b) > 50) { const k = share(a, b) + Math.min(0.1, gap(a, b) / 2500); if (k > pair) { pair = k; one = a; two = b; } }
    if ((two ? pair : top) < 0.6) return null;
    const m = new Uint8Array(n); for (const i of holes) m[i] = fits(i, one, two ?? one) ? 1 : 0;
    const j = judge(m, w, h, pad); return j.sx > 0.6 && j.score > t.score * 0.3 ? { c: one, c2: null, ...(two ? { also: two } : {}), ...j } : null;
  };
  for (const t of tries.slice(0, 3)) {
    if (t.score < 0.12) continue;
    // The colour wrapped around this one, if there is one: then this is the inside and that is the outline.
    const add = (fill: typeof t, edge: { c: Yuv; m: Uint8Array } | null) => { if (!out.some((q) => gap(q.fill, fill.c) < 12 && !q.accent === !fill.also)) out.push(finish(ps, mean, move, fill, edge, false, pad)); };
    // What looks like letters may be the outline of the real ones. Both go on; reading them tells.
    const o = t.c2 || t.also ? null : insideOf(t); if (o) add(o, { c: t.c, m: t.m });
    add(t, outlineOf(t));
  }
  return out;
};
/** Letters on a plain or lightly textured ground: everything that is not the ground is a letter, whatever its colour, however thin or faint. Null when the ground is not plain, or when it is more than letters that stand on it. */
const onCard = (ps: Patch[], mean: Float32Array, w: number, h: number, pad: number, skip?: Uint8Array): Look | null => {
  const n = w * h, H = h - 2 * pad, all: number[] = []; for (let i = 0; i < n; i += 3) if (!skip?.[i]) all.push(i);
  const top = palette(mean, n, all, 4)[0]; if (!top || top.n < all.length / Math.max(1, Math.floor(all.length / 2500)) * 0.5) return null;
  const B = top.c, off = new Float32Array(n); for (let i = 0; i < n; i++) { let q = Infinity; for (const p of ps) q = Math.min(q, far(p.d, n, i, B)); off[i] = q; }
  const calm = all.map((i) => off[i]).filter((v) => v < 60), rough = median(calm), line = Math.max(15, rough * 3.2); if (rough > 14) return null;
  const m = new Uint8Array(n); let rim = 0, rims = 0; for (let i = 0; i < n; i++) { const on = off[i] > line && !skip?.[i]; if (on) m[i] = 1; const x = i % w, y = (i / w) | 0; if (y < 4 || y >= h - 4 || x < 4 || x >= w - 4) { rims++; if (on) rim++; } } if (rim > rims * 0.12) return null;
  const j = judge(m, w, h, pad); if (j.score < 0.45 || !j.good.length) return null;
  // Each shape by its own strength; one that holds two colours is a letter with an outline, which is another matter.
  const { shapes, label } = shapesOf(j.m, w, h), letters = new Float32Array(n), of = shapes.map((): number[] => []); for (let i = 0; i < n; i++) if (label[i]) of[label[i] - 1].push(i);
  const tall = of.map((is) => median(is.map((i) => off[i]), 0.85)), deep = distance(j.m.map((v) => 1 - v), w, h); let mixed = 0, sum = 0;
  const near = distance(j.m, w, h), usual = median(tall), P = (i: number): Yuv => [mean[i], mean[n + i], mean[2 * n + i]];
  const hue = of.map((is) => { const most = median(is.map((i) => deep[i]), 0.7), core = is.filter((i) => deep[i] >= most); return [0, 1, 2].map((q) => median(core.map((i) => mean[q * n + i]))) as Yuv; });
  of.forEach((is, k) => { let odd = 0, on = 0; for (const i of is) if (deep[i] > 1.5) { on++; const c = P(i), u = lerp(B, hue[k], 1); if (gap(c, u) > 70 && off[i] > tall[k] * 0.6) odd++; } sum += is.length; if (on > 8 && odd > on * 0.25) mixed += is.length; }); if (mixed > sum * 0.25) return null;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (near[i] > 1.6) continue; let k = label[i]; if (!k) for (const q of [i - 1, i + 1, i - w, i + w]) if (q >= 0 && q < n && label[q]) k = label[q]; if (k) letters[i] = Math.min(1, off[i] / Math.max(line, tall[k - 1], usual * 0.35)); }
  // The colour most letters have.
  const big = hue.map((c, k) => ({ c, n: of[k].length })), main = big.map((a) => ({ c: a.c, n: big.reduce((q, b) => q + (gap(a.c, b.c) < 45 ? b.n : 0), 0) })).sort((a, b) => b.n - a.n)[0].c, fill = [0, 1, 2].map((q) => median(big.filter((b) => gap(b.c, main) < 45).map((b) => b.c[q]))) as Yuv;
  const other = big.filter((b) => gap(b.c, fill) > 70), accent = other.reduce((q, b) => q + b.n, 0) > sum * 0.08 ? other.sort((a, b) => b.n - a.n)[0].c : null;
  return { w, h, letters, solid: letters.slice(), fill, fill2: null, tint: tintOf(mean, j.m, near, w, h, H, fill), accent, hollow: false, edge: null, edgeW: 0, box: null, shadow: 0, shadowColour: [0, 128, 128], score: j.score };
};
const heart = (m: Uint8Array, w: number, h: number) => { let s = 0, k = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (m[y * w + x]) { s += y; k++; } return k > 8 ? s / k : NaN; };
const finish = (ps: Patch[], mean: Float32Array, move: Float32Array, t: Trial & { c: Yuv; c2: Yuv | null; also?: Yuv }, e: { c: Yuv; m: Uint8Array } | null, hollow: boolean, pad: number): Look => {
  const { w, h } = ps[0], n = w * h, H = h - 2 * pad, near = distance(t.m, w, h);
  const at = (i: number): Yuv => (t.c2 ? lerp(t.c, t.c2, Math.max(0, Math.min(1, ((i / w | 0) - pad) / H))) : t.c);
  // What the letters stand on, close by: the outline if there is one, else the picture around each place.
  const letters = new Float32Array(n), R = Math.max(3, Math.round(H * 0.14));
  const around = e ? null : blurOut(mean, near, w, h, R);
  for (let i = 0; i < n; i++) {
    if (near[i] > 2.5) continue;
    const F = t.also && gap([mean[i], mean[n + i], mean[2 * n + i]], t.also) < gap([mean[i], mean[n + i], mean[2 * n + i]], t.c) ? t.also : at(i), B: Yuv = e ? e.c : [around![i], around![n + i], around![2 * n + i]], D = Math.max(24, gap(F, B));
    // Brightness is sharper than colour in video, so it decides the rims wherever the two differ enough in it.
    const lum = F[0] - B[0], bright = Math.abs(lum) > 55; let sum = 0, low = 1;
    if (t.also) { letters[i] = t.m[i] ? 1 : Math.max(0, 1 - near[i] / 1.6) * 0.5; continue; }
    for (const p of ps) { const v = bright ? Math.max(0, Math.min(1, (p.d[i] - B[0]) / lum)) : Math.max(0, Math.min(1, 1.04 - far(p.d, n, i, F) / D)); sum += v; if (v < low) low = v; }
    const a = Math.min(sum / ps.length, low + 0.3);
    letters[i] = t.m[i] ? Math.max(0.55, a) : near[i] > 1.6 ? 0 : a;
  }
  // Something of the same colour that only passed by behind is fainter than the letters over all moments.
  if (ps.length > 1) {
    const { shapes, label } = shapesOf(t.m, w, h), sum = new Float32Array(shapes.length + 1); for (let i = 0; i < n; i++) if (label[i]) { let v = 0; const F = at(i); for (const p of ps) v += Math.min(1, far(p.d, n, i, F) / 60) / ps.length; sum[label[i]] += v; }
    const mean1 = shapes.map((q) => sum[q.id] / q.n), usual = median(mean1.flatMap((v, k) => (shapes[k].n > 20 ? [v] : []))), bad = new Set(shapes.filter((q, k) => mean1[k] > usual + 0.14 && mean1[k] > usual * 1.8).map((q) => q.id));
    if (bad.size && bad.size < shapes.length * 0.4) { for (let i = 0; i < n; i++) if (bad.has(label[i])) t.m[i] = 0; const d2 = distance(t.m, w, h); for (let i = 0; i < n; i++) { near[i] = d2[i]; if (d2[i] > 1.6) letters[i] = 0; } }
  }
  const solid = letters.slice(); let edgeW = 0;
  if (e) {
    // Outline width: how far its colour reaches out from the letters.
    const reach: number[] = []; const all = new Uint8Array(n);
    for (let i = 0; i < n; i++) all[i] = t.m[i] || (e.m[i] && near[i] < H * 0.3) ? 1 : 0;
    for (let i = 0; i < n; i++) if (all[i] && near[i] > 0) { const x = i % w, y = (i / w) | 0; if (x && y && x < w - 1 && y < h - 1 && (!all[i - 1] || !all[i + 1] || !all[i - w] || !all[i + w])) reach.push(near[i]); }
    edgeW = median(reach, 0.6) + 0.35;
    for (let i = 0; i < n; i++) if (all[i] || (near[i] < edgeW)) solid[i] = Math.max(solid[i], near[i] < edgeW + 1 ? 1 : 0);
  }
  const lo = new Uint8Array(n); for (let i = 0; i < n; i++) lo[i] = solid[i] > 0.4 ? 1 : 0;
  let box = e ? boxOf(mean, move, t.m, w, h, pad) : null;
  // A tight box around small letters is the same colour all around them too, but it is no outline.
  if (box && e && gap(box.colour, e.c) < 40) { e = null; edgeW = 0; solid.set(letters); for (let i = 0; i < n; i++) lo[i] = solid[i] > 0.4 ? 1 : 0; } else box = boxOf(mean, move, lo, w, h, pad);
  const sh = shadowOf(ps, lo, w, h, H, !!box);
  // With two colours, each one's own pixels at one moment.
  const pure = (c: Yuv, o: Yuv) => { const d = ps[0].d, m = new Uint8Array(n); for (let i = 0; i < n; i++) m[i] = t.m[i] && far(d, n, i, c) < Math.min(70, far(d, n, i, o)) ? 1 : 0; return colourOf(d, m, near, w, h, c); };
  if (t.also) { const a = pure(t.c, t.also), b = pure(t.also, t.c); t = { ...t, c: a, also: b }; }
  const c1 = t.c2 || t.also ? t.c : colourOf(mean, t.m, near, w, h, t.c);
  const tint = t.c2 || t.also || hollow ? c1 : tintOf(mean, t.m, near, w, h, H, c1);
  return { w, h, letters, solid, fill: c1, tint, fill2: t.c2, accent: t.also ?? null, hollow, edge: e ? e.c : null, edgeW, box, ...sh, score: t.score };
};
/** Colour deep inside the letters, away from their soft rims. */
const colourOf = (mean: Float32Array, m: Uint8Array, _near: Float32Array, w: number, h: number, c: Yuv): Yuv => {
  const n = w * h, inv = new Uint8Array(n); for (let i = 0; i < n; i++) inv[i] = m[i] ? 0 : 1;
  const d = distance(inv, w, h), top = median(Array.from(d).filter((x) => x > 0), 0.75), a: number[][] = [[], [], []];
  for (let i = 0; i < n; i++) if (d[i] >= top && d[i] > 0) for (let q = 0; q < 3; q++) a[q].push(mean[q * n + i]);
  return a[0].length > 6 ? (a.map((x) => median(x)) as Yuv) : c;
};
/** Letters that are close to white or black, but for what shows through at their rims, are white or black. */
const tintOf = (mean: Float32Array, m: Uint8Array, near: Float32Array, w: number, h: number, H: number, c: Yuv): Yuv => {
  const n = w * h, back: number[] = []; let area = 0, rim = 0; for (let i = w; i < n - w; i++) { if (m[i]) { area++; for (const j of [i - 1, i + 1, i - w, i + w]) if (!m[j]) rim++; } else if (near[i] > 3 && near[i] < H * 0.3) back.push(i); }
  if (area < 20 || back.length < 20) return c; const B = [0, 1, 2].map((q) => median(back.map((i) => mean[q * n + i]))) as Yuv, up = c[0] > B[0], thin = area / Math.max(1, rim) < H * 0.05, most = thin ? 1.9 : 1.2;
  // The purest tenth of the letters.
  const lum: number[] = []; for (let i = 0; i < n; i++) if (m[i]) lum.push(mean[i]); const y = median(lum, up ? 0.9 : 0.1), line = lum.length ? [...Array(n).keys()].filter((i) => m[i] && (up ? mean[i] >= y : mean[i] <= y)) : [], C = [0, 1, 2].map((q) => median(line.map((i) => mean[q * n + i]))) as Yuv;
  if (Math.abs(C[0] - B[0]) < 25) return c; const k = ((up ? 250 : 14) - B[0]) / (C[0] - B[0]), u = B[1] + (C[1] - B[1]) * k - 128, v = B[2] + (C[2] - B[2]) * k - 128;
  if (k < most && Math.hypot(u, v) < 26) return up ? [250, 128, 128] : [14, 128, 128]; return thin ? C : c;
};
/** Mean colour of the pixels away from the letters, spread over the whole patch. */
const blurOut = (mean: Float32Array, near: Float32Array, w: number, h: number, R: number) => {
  const n = w * h, out = new Float32Array(n * 3), S = R * 2;
  const W2 = w + 1, sum = [0, 1, 2, 3].map(() => new Float64Array(W2 * (h + 1)));
  for (let y = 0; y < h; y++) { const row = [0, 0, 0, 0]; for (let x = 0; x < w; x++) { const i = y * w + x; if (near[i] > 2.5) { for (let q = 0; q < 3; q++) row[q] += mean[q * n + i]; row[3]++; } for (let q = 0; q < 4; q++) sum[q][(y + 1) * W2 + x + 1] = sum[q][y * W2 + x + 1] + row[q]; } }
  const get = (q: number, a: number, b: number, c: number, d: number) => sum[q][d * W2 + c] - sum[q][b * W2 + c] - sum[q][d * W2 + a] + sum[q][b * W2 + a];
  const all = [0, 1, 2].map((q) => get(q, 0, 0, w, h) / Math.max(1, get(3, 0, 0, w, h)));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const a = Math.max(0, x - S), b = Math.max(0, y - S), c = Math.min(w, x + S + 1), d = Math.min(h, y + S + 1), k = get(3, a, b, c, d); for (let q = 0; q < 3; q++) out[q * n + y * w + x] = k > 4 ? get(q, a, b, c, d) / k : all[q]; }
  return out;
};

/** A plain area behind the letters that ends inside the patch on every side. */
const boxOf = (mean: Float32Array, move: Float32Array, text: Uint8Array, w: number, h: number, pad: number): Look['box'] => {
  const n = w * h, near = distance(text, w, h), H = h - 2 * pad, ring: number[] = [];
  for (let i = 0; i < n; i++) if (near[i] > 1.8 && near[i] < Math.max(4, H * 0.12) && move[i] < 30) ring.push(i);
  if (ring.length < 30) return null;
  const c: Yuv = [median(ring.map((i) => mean[i])), median(ring.map((i) => mean[n + i])), median(ring.map((i) => mean[2 * n + i]))];
  const m = new Uint8Array(n); let same = 0; for (const i of ring) if (far(mean, n, i, c) < 22) same++;
  if (same < ring.length * 0.75) return null;
  for (let i = 0; i < n; i++) m[i] = near[i] < 2 || (far(mean, n, i, c) < 26 && move[i] < 34) ? 1 : 0;
  const { shapes, label } = shapesOf(m, w, h, false), s = shapes.reduce((a, b) => (b.n > a.n ? b : a), shapes[0]);
  if (!s || s.x0 < 1 || s.y0 < 1 || s.x1 > w - 1 || s.y1 > h - 1) return null;
  const area = (s.x1 - s.x0) * (s.y1 - s.y0);
  let ty0 = h, ty1 = 0, tx0 = w, tx1 = 0; for (let i = 0; i < n; i++) if (text[i]) { const y = (i / w) | 0, x = i % w; if (y < ty0) ty0 = y; if (y >= ty1) ty1 = y + 1; if (x < tx0) tx0 = x; if (x >= tx1) tx1 = x + 1; }
  // An outline also lies all around the letters, but only just.
  if (Math.min(tx0 - s.x0, s.x1 - tx1) < (ty1 - ty0) * 0.19 || s.n < area * 0.86 || s.y0 > ty0 - 1 || s.y1 < ty1 + 1) return null;
  // Corner radius from the area missing at the corners: (4 - pi) r^2 for four of them.
  let miss = 0; const q = Math.floor((s.y1 - s.y0) / 2);
  for (let y = s.y0; y < s.y1; y++) for (let x = s.x0; x < s.x1; x++) if ((x < s.x0 + q || x >= s.x1 - q) && label[y * w + x] !== s.id && Math.min(x - s.x0, s.x1 - 1 - x) + Math.min(y - s.y0, s.y1 - 1 - y) < q) miss++;
  return { colour: c, x0: s.x0, y0: s.y0, x1: s.x1, y1: s.y1, round: Math.min(q, Math.sqrt(Math.max(0, miss - 4) / 0.858)) };
};

/** The two colours of a line whose words are known: what is right around it, and what stands out from that most. */
export const inkIn = (p: Patch, pad: number): { ink: Yuv; ground: Yuv; gap: number } | null => {
  const { w, h, d } = p, n = w * h, rim: number[] = [], core: number[] = [], P = (at: number[]): Yuv => [median(at.map((i) => d[i])), median(at.map((i) => d[n + i])), median(at.map((i) => d[2 * n + i]))];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (x >= pad && x < w - pad && y >= pad && y < h - pad) core.push(i); else if (x >= pad * 0.5 && x < w - pad * 0.5 && y >= pad * 0.5 && y < h - pad * 0.5) rim.push(i); }
  if (!rim.length || core.length < 100) return null; const ground = P(rim), off = core.map((i) => ({ i, v: far(d, n, i, ground) })).sort((a, b) => a.v - b.v), some = off.slice(Math.floor(off.length * 0.86), Math.ceil(off.length * 0.97)).map((q) => q.i); if (!some.length) return null;
  const ink = P(some); return { ink, ground, gap: gap(ink, ground) };
};
/** The letters taken simply as what is not the ground: two colours, no outline, no box. Null where hardly anything stands out. */
export const plainLook = (p: Patch, pad: number): Look | null => {
  const two = inkIn(p, pad), { w, h, d } = p, n = w * h; if (!two || two.gap < 45) return null; const { ink, ground, gap: g } = two;
  const k = [ink[0] - ground[0], (ink[1] - ground[1]) * 2.25, (ink[2] - ground[2]) * 2.25], letters = new Float32Array(n), edge = Math.round(pad * 0.7);
  for (let y = edge; y < h - edge; y++) for (let x = edge; x < w - edge; x++) { const i = y * w + x; letters[i] = Math.max(0, Math.min(1, (((d[i] - ground[0]) * k[0] + (d[n + i] - ground[1]) * k[1] + (d[2 * n + i] - ground[2]) * k[2]) / (g * g) - 0.2) / 0.6)); }
  return { w, h, letters, solid: letters, fill: ink, fill2: null, tint: ink, accent: null, hollow: false, edge: null, edgeW: 0, box: null, shadow: 0, shadowColour: [0, 128, 128], score: 0.3 };
};
/** The colour of a line that fades, blurs or is covered now and then: that of the moment at which it stood out most. Thin letters mix with what lies behind them; what would soon be white or black without that, is. */
export const truest = (c: Yuv, seen: { ink: Yuv; ground: Yuv; gap: number }[]): Yuv => {
  const top = [...seen].sort((a, b) => b.gap - a.gap)[0]; if (!top || top.gap < 45) return c; const g = top.ground, dir = (a: Yuv) => [a[0] - g[0], (a[1] - g[1]) * 1.5, (a[2] - g[2]) * 1.5];
  // Every look at it says the same, and it is quite another colour: what was measured belonged to its neighbours.
  const agree = seen.filter((q) => q.gap > 80 && gap(q.ink, top.ink) < 40); if (agree.length > 1 && agree.length === seen.length && gap(top.ink, c) > 70 && gap(c, g) > 40) c = top.ink;
  const u = dir(c), v = dir(top.ink), U = Math.hypot(...u), V = Math.hypot(...v), same = U > 1 && (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (U * V) > 0.85, best = same && V > U * 1.08 ? top.ink : c, k = ((best[0] > g[0] ? 250 : 14) - g[0]) / (best[0] - g[0]);
  if (k > 0 && k < 1.6 && Math.hypot(g[1] + (best[1] - g[1]) * k - 128, g[2] + (best[2] - g[2]) * k - 128) < 22) return best[0] > g[0] ? [250, 128, 128] : [14, 128, 128]; return best;
};

/** The same place with and without the text: how much light is missing close around the letters, against a little further out. NaN if the picture changed too much to say. */
export const dimOf = (l: Look, on: Patch, off: Patch, pad: number): number => {
  const { w, h } = l, n = w * h, H = h - 2 * pad, lo = new Uint8Array(n); for (let i = 0; i < n; i++) lo[i] = l.solid[i] > 0.4 ? 1 : 0;
  const near = distance(lo, w, h), s = [0, 0, 0, 0], k = [0, 0]; let rough = 0;
  for (let i = 0; i < n; i++) { const d = near[i] / H, q = d > 0.08 && d < 0.17 ? 0 : d > 0.4 ? 1 : -1; if (q < 0) continue; s[q * 2] += on.d[i]; s[q * 2 + 1] += off.d[i]; k[q]++; if (q) rough += Math.abs(on.d[i] - off.d[i]); }
  if (k[0] < 30 || k[1] < 30 || s[1] / k[0] < 18 || rough / k[1] > 38) return NaN;
  return 1 - s[0] / s[1] / (s[2] / Math.max(1, s[3]));
};
/** Darker (or coloured) light close around the letters than further out. */
const shadowOf = (ps: Patch[], text: Uint8Array, w: number, h: number, H: number, boxed: boolean): { shadow: number; shadowColour: Yuv } => {
  const none = { shadow: 0, shadowColour: [0, 128, 128] as Yuv };
  if (boxed) return none;
  const n = w * h, near = distance(text, w, h), a = [0, 0, 0, 0], b = [0, 0, 0, 0], mid = [0, 0, 0, 0];
  for (const p of ps) for (let i = 0; i < n; i++) { const d = near[i] / H, q = d > 0.05 && d < 0.13 ? a : d > 0.17 && d < 0.27 ? mid : d > 0.36 && d < 0.6 ? b : null; if (q) { q[0] += p.d[i]; q[1] += p.d[n + i]; q[2] += p.d[2 * n + i]; q[3]++; } }
  if (a[3] < 20 || b[3] < 20) return none;
  const A = a.map((x) => x / a[3]), B = b.map((x) => x / b[3]), M = mid.map((x) => x / Math.max(1, mid[3]));
  const dark = 1 - A[0] / Math.max(8, B[0]), tint = Math.hypot(A[1] - B[1], A[2] - B[2]), wide = 1 - M[0] / Math.max(8, B[0]);
  // A coloured glow is the same colour all the way around; a coloured picture is not.
  let vu = 0, vv = 0; for (const p of ps) for (let i = 0; i < n; i++) { const d = near[i] / H; if (d > 0.05 && d < 0.13) { vu += (p.d[n + i] - A[1]) ** 2; vv += (p.d[2 * n + i] - A[2]) ** 2; } } const even = Math.sqrt((vu + vv) / a[3]) < Math.max(12, tint * 0.5);
  if (even && tint > 14 && Math.hypot(M[1] - B[1], M[2] - B[2]) > tint * 0.25) { const k = 1.9; return { shadow: 1, shadowColour: [Math.min(235, Math.max(20, B[0] + (A[0] - B[0]) * k)), 128 + Math.max(-110, Math.min(110, (B[1] - 128) + (A[1] - B[1]) * k)), 128 + Math.max(-110, Math.min(110, (B[2] - 128) + (A[2] - B[2]) * k))] }; }
  if (dark < 0.2) return none; // less could be anything
  return { shadow: Math.max(0.2, Math.min(1, dark * 0.9 + Math.max(0, wide) * 0.9)), shadowColour: [0, 128, 128] };
};
