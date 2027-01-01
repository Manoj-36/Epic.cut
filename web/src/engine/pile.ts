// Prints thrown on a table: pictures that lie turned, one over the other, and stay. layers.ts looks for upright boxes only.
// Between two calm moments the points that changed are the new print; the turned box that covers them best is where it lies.
import { CELL, type Moment, type Size } from './frames.ts';

const median = (v: number[]) => { const w = [...v].sort((a, b) => a - b); return w[w.length >> 1] ?? 0; };
/** Middle, size and turn (degrees, clockwise), in points of the small copy. */
export interface Turned { x: number; y: number; w: number; h: number; rot: number }
export interface Print extends Turned { i: number; settled: number; till: number; rim: number; rimColor: string; land?: Landing } // rim: width of its plain border as a share of its width
/** How a print comes in: where it is at first beside where it ends (x, y in points, size as a factor, turn in degrees), how it gets there, from when, and how long until it shows fully. */
export interface Landing { x: number; y: number; size: number; turn: number; ease: number; start: number; dur: number; fade: number }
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
/** How far a point lies outside the sides of a print, below 0 inside. */
const dist = (q: Turned, x: number, y: number) => { const k = (q.rot * Math.PI) / 180, c = Math.cos(k), s = Math.sin(k), dx = x - q.x, dy = y - q.y; return Math.max(Math.abs(dx * c + dy * s) - q.w / 2, Math.abs(dy * c - dx * s) - q.h / 2); };
/** The shade of a border, in the middle of it. */
const shadeOf = (r: Turned, m: Moment, z: Size, rim: number): number => { const v: number[] = []; for (let y = 0; y < z.h; y++) for (let x = 0; x < z.w; x++) { const d = dist(r, x, y); if (d < -0.6 && d > -rim + 0.6) v.push(m.m[y * z.w + x]); } return v.length ? median(v) : 255; };
/** What is moved at a time: the middle, the size, the turn, or one side alone. */
const WAYS = [[1, 0, 0, 0, 0], [0, 1, 0, 0, 0], [0, 0, 1, 0, 0], [0, 0, 0, 1, 0], [0, 0, 0, 0, 1], [0.5, 0, 1, 0, 0], [-0.5, 0, 1, 0, 0], [0, 0.5, 0, 1, 0], [0, -0.5, 0, 1, 0]];
/**
 * Moves the sides of a print with a border to where they are, to a fraction of a point. What lay there before is known and so is the shade of the
 * border, so a point on the edge tells how much of it the print covers. Several calm moments together even out the noise of the file.
 */
const seated = (r: Turned, was: Moment[], now: Moment[], z: Size, rim: number, shade: number): Turned => {
  const mean = (fs: Moment[]) => { const g = new Float32Array(z.w * z.h); for (const m of fs) for (let i = 0; i < g.length; i++) g[i] += m.m[i] / fs.length; return g; };
  const a = mean(was), b = mean(now), deep = Math.min(2.2, rim - 0.6); if (deep < 0.4) return r;
  const px: number[] = [], py: number[] = []; for (let y = 1; y < z.h - 1; y++) for (let x = 1; x < z.w - 1; x++) if (Math.abs(dist(r, x, y)) < 7) { px.push(x); py.push(y); }
  const miss = (q: Turned) => { if (Math.abs(q.w - r.w) > 6 || Math.abs(q.h - r.h) > 6 || Math.abs(q.rot - r.rot) > 4) return 99; let e = 0, n = 0; for (let i = 0; i < px.length; i++) { const d = dist(q, px[i], py[i]); if (d < -deep || d > 2.5) continue; const k = py[i] * z.w + px[i], c = Math.min(1, Math.max(0, 0.5 - d)); e += Math.min(40, Math.abs(c * shade + (1 - c) * a[k] - b[k])); n++; } return e / Math.max(1, n); };
  let best = r, low = miss(r);
  // From a few starts, because a side that is off can hold the turn back and the other way round.
  for (const o of [[0, 0, 0, 0, 0], [0, 0, 0, 0, -1.5], [0, 0, 0, 0, 1.5], [1.2, 0, -2.4, 0, 0], [-1.2, 0, -2.4, 0, 0], [0, 1.2, 0, -2.4, 0], [0, -1.2, 0, -2.4, 0], [2, 0, -4, 0, 0], [-2, 0, -4, 0, 0], [0, 2, 0, -4, 0], [0, -2, 0, -4, 0]]) {
    let at = { x: r.x + o[0], y: r.y + o[1], w: r.w + o[2], h: r.h + o[3], rot: r.rot + o[4] }, e0 = miss(at);
    for (const step of [2, 1, 0.5, 0.25, 0.12]) for (let go = true, n = 0; go && n < 14; n++) { go = false; for (const d of WAYS) for (const s of [-step, step]) { const q = { x: at.x + d[0] * s, y: at.y + d[1] * s, w: at.w + d[2] * s, h: at.h + d[3] * s, rot: at.rot + d[4] * s }, e = miss(q); if (e < e0 - 1e-3) { e0 = e; at = q; go = true; } } }
    if (e0 < low) { low = e0; best = at; }
  }
  return Math.hypot(best.x - r.x, best.y - r.y) > 4 || Math.abs(best.rot - r.rot) > 4 ? r : best;
};
/** How wide the borders of a pile are, in points for each point of their short side: where, going inwards, half of what the picture differs from them by is reached. */
const rimWidth = (ps: Print[], f: Moment[], z: Size): number | null => {
  const got = ps.flatMap((p) => {
    const k = (p.rot * Math.PI) / 180, c = Math.cos(k), s = Math.sin(k), sum = new Float32Array(48), n = new Float32Array(48), m = f[p.settled].m, edge: number[] = [];
    const cells: [number, number][] = []; for (let y = 0; y < z.h; y++) for (let x = 0; x < z.w; x++) { const dx = x - p.x, dy = y - p.y, d = Math.min(p.w / 2 - Math.abs(dx * c + dy * s), p.h / 2 - Math.abs(dy * c - dx * s)); if (d > 0.6 && d < 12) { cells.push([d, m[y * z.w + x]]); if (d < 1.2) edge.push(m[y * z.w + x]); } }
    if (edge.length < 20) return []; const shade = median(edge); for (const [d, v] of cells) { const i = Math.floor(d * 4); sum[i] += Math.min(60, Math.abs(v - shade)); n[i]++; }
    const at = (i: number) => (sum[i - 1] + sum[i] + sum[i + 1]) / Math.max(1, n[i - 1] + n[i] + n[i + 1]), full = (at(26) + at(28) + at(30)) / 3, none = at(3); if (full < none + 15) return [];
    for (let i = 4; i < 26; i++) if (at(i) > (full + none) / 2) { const a = at(i - 1), b = at(i); return [((i - 1 + ((full + none) / 2 - a) / Math.max(1e-3, b - a) + 0.5) / 4) / Math.min(p.w, p.h)]; }
    return [];
  });
  return got.length ? median(got) : null;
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

/** What is left of the way after a share u of the time: a throw that ends gently, more so with a higher power; 1 is even. */
const left = (u: number, ease: number) => (1 - Math.min(1, Math.max(0, u))) ** ease;
/**
 * How a print lands. The picture itself is known from the moment it lies still and so is what lay there before, so the moments in between can be
 * drawn for any way it may have come, and the way that looks most like them is taken. How much of it shows is worked out for each moment on its own.
 */
const landing = (p: Print, f: Moment[], z: Size): Landing | undefined => {
  const js: number[] = []; for (let j = p.i; j < p.settled && js.length < 9; j++) js.push(j); if (!js.length || p.i < 1) return undefined;
  const was = f[p.i - 1].m, own = f[p.settled].m, at0 = f[p.i].t, gap = at0 - f[p.i - 1].t, stop = f[p.settled].t, k0 = (p.rot * Math.PI) / 180, c0 = Math.cos(k0), s0 = Math.sin(k0);
  const draw = (j: number, x: number, y: number, size: number, turn: number) => {
    // For every second point of the screen: what the print would show there, if it covers it.
    const k = ((p.rot + turn) * Math.PI) / 180, c = Math.cos(k), s = Math.sin(k), m = f[j].m, mx = p.x + x, my = p.y + y; let ab = 0, bb = 0; const a: number[] = [], b: number[] = []; let rest = 0, n = 0;
    for (let v = 1; v < z.h - 1; v += 2) for (let u = 1 + ((v >> 1) & 1); u < z.w - 1; u += 2) {
      const i = v * z.w + u, dx = (u - mx) / size, dy = (v - my) / size, px = dx * c + dy * s, py = dy * c - dx * s, d = m[i] - was[i]; n++;
      if (Math.abs(px) > p.w / 2 || Math.abs(py) > p.h / 2) { rest += Math.min(900, d * d); continue; }
      const qx = Math.round(p.x + px * c0 - py * s0), qy = Math.round(p.y + px * s0 + py * c0); if (qx < 0 || qy < 0 || qx >= z.w || qy >= z.h) { n--; continue; }
      const e = own[qy * z.w + qx] - was[i]; a.push(d); b.push(e); ab += d * e; bb += e * e;
    }
    const o = bb ? Math.min(1, Math.max(0, ab / bb)) : 0; for (let i = 0; i < a.length; i++) { const e = a[i] - o * b[i]; rest += Math.min(900, e * e); } return { o, e: rest / Math.max(1, n) };
  };
  const fit = (v: number[], ease: number, start: number) => { let e = 0; const os: number[] = []; for (const j of js) { const w = left((f[j].t - start) / (stop - start), ease), r = draw(j, v[0] * w, v[1] * w, Math.max(0.1, 1 + v[2] * w), v[3] * w); e += r.e; os.push(r.o); } return { e: e / js.length, os }; };
  const still = fit([0, 0, 0, 0], 3, at0 - gap / 2); let best = { v: [0, 0, 0, 0], ease: 3, start: at0 - gap / 2, ...still };
  const climb = (v: number[], ease: number, start: number) => { let at = { v, ease, start, ...fit(v, ease, start) }; for (const step of [1, 0.5, 0.25, 0.12]) for (let go = true, n = 0; go && n < 8; n++) { go = false; [4, 4, 0.16, 6].forEach((d, i) => { for (const sign of [-1, 1]) { const q = [...at.v]; q[i] += sign * d * step; const r = fit(q, ease, start); if (r.e < at.e - 1e-3) { at = { v: q, ease, start, ...r }; go = true; } } }); } return at; };
  // Larger, smaller, from one of the sides, turned either way: the best few of these are followed up.
  const first = [[0, 0, 0.5, 0], [0, 0, 0.5, -p.rot], [0, 0, 1, 0], [0, 0, 0, -p.rot], [0, 0, -0.5, 0], [0, 0, -0.9, 0], [z.w * 0.8, 0, 0, 0], [-z.w * 0.8, 0, 0, 0], [0, z.h * 0.6, 0, 0], [0, -z.h * 0.6, 0, 0], [0, 0, 0.3, 15], [0, 0, 0.3, -15]].map((v) => ({ v, ...fit(v, 3, at0 - gap / 2) })).sort((a, b) => a.e - b.e);
  for (const q of first.slice(0, 2)) { const r = climb(q.v, 3, at0 - gap / 2); if (r.e < best.e) best = r; }
  // How fast it starts to show says when, between two moments, it began.
  const opaque = () => { const k = best.os.findIndex((o) => o > 0.93), n = k < 0 ? best.os.length : k; if (!n) return { start: at0 - gap / 2, fade: 0 }; const a = best.os[0], b = best.os[1] ?? 1, speed = Math.max(0.5, (n > 1 || b > 0.93 ? Math.min(1, b) - a : 1 - a) / (js.length > 1 ? f[js[1]].t - at0 : stop - at0)); return { start: at0 - Math.min(gap * 0.95, a / speed), fade: Math.min(0.6, Math.max(0.03, 1 / speed)) }; };
  let on = opaque(); for (const ease of [3, 2, 1]) { const r = climb(best.v, ease, on.start); if (r.e < best.e * 0.98) best = r; } on = opaque();
  const moved = best.e < still.e * 0.85 && (Math.hypot(best.v[0], best.v[1]) > 2 || Math.abs(best.v[2]) > 0.05 || Math.abs(best.v[3]) > 2), v = moved ? best.v : [0, 0, 0, 0];
  return { x: v[0], y: v[1], size: 1 + v[2], turn: v[3], ease: best.ease, start: on.start, dur: Math.max(0.05, stop - on.start), fade: on.fade };
};

/** Stretches in which one print after the other lands on what lay there before. */
export const pilesOf = (f: Moment[], z: Size): Pile[] => {
  // Calm stretches, and what is new in each compared with the one before.
  const calm: { a: number; b: number }[] = []; let from = 0; const busy = (i: number) => { let n = 0; const a = f[i - 1].m, b = f[i].m; for (let k = 0; k < a.length; k += 2) if (Math.abs(a[k] - b[k]) > 7) n++; return n * 2 > a.length * 0.004; };
  for (let i = 1; i <= f.length; i++) if (i === f.length || busy(i)) { if (f[i - 1].t - f[from].t > 0.12) calm.push({ a: from, b: i - 1 }); from = i; }
  const out: Pile[] = []; let now: Pile | null = null;
  /** What only a whole pile can tell: that its borders are alike, and with that where exactly each print lies and how it came there. */
  const finish = (ps: Print[]) => {
    likeRims(ps); const edged = ps.filter((p) => p.rim);
    if (edged.length) {
      const shade = median(edged.map((p) => shadeOf(p, f[p.settled], z, p.rim * p.w))); // of all together, since one that is a little off takes in what lies beside it
      for (const p of edged) { const rim = p.rim * p.w; Object.assign(p, seated(p, f.slice(Math.max(0, p.i - 5), p.i), f.slice(p.settled, Math.min(p.till, p.settled + 4) + 1), z, rim, shade)); p.rim = rim / p.w; }
      const wide = rimWidth(edged, f, z); if (wide) for (const p of edged) p.rim = (wide * Math.min(p.w, p.h)) / p.w;
    }
    for (const p of ps) p.land = landing(p, f, z);
  };
  const done = () => { if (now && now.prints.length > 1 && now.prints.filter((p) => Math.abs(p.rot) > 1.5).length * 2 >= now.prints.length) { finish(now.prints); out.push(now); } now = null; };
  for (let k = 1; k < calm.length; k++) {
    const p = calm[k - 1], q = calm[k], { o, n } = changed(f[p.b], f[q.a], z), got = n < z.w * z.h * 0.8 && f[q.a].t - f[p.b].t < 0.9 ? boxFor(o, z) : null;
    if (!got || got.fit < 0.72 || got.r.w < z.w * 0.2) { done(); continue; }
    now ??= { a: p.a, b: q.b, ground: plainOf(f[p.b]), prints: [] };
    const rim = rimOf(f[q.a], z, got.r); now.prints.push({ ...got.r, i: p.b + 1, settled: q.a, till: q.b, rim: rim.rim, rimColor: rim.color }); now.b = q.b;
  }
  done(); return out;
};
/** The prints as layers. A plain border is a frame of its own round the picture: hollow, or both together would hide what lies below sooner than one does while they fade in. */
export const printLayers = (p: Pile, f: Moment[], z: Size) => p.prints.flatMap((q, k) => {
  const go = q.land, start = go?.start ?? f[q.i].t, end = p.b + 1 < f.length ? f[p.b + 1].t : Infinity, at = (d: number) => ({ x: (q.x + 0.5) / z.w, y: (q.y + 0.5) / z.h, w: (q.w - 2 * d) / z.w, h: (q.h - 2 * d) / z.h }), rot = Math.abs(q.rot) < 0.3 ? 0 : q.rot;
  const moves = go && (go.x || go.y || go.size !== 1 || go.turn) ? (go.ease === 1 ? [0, 1] : [0, 0.12, 0.25, 0.4, 0.6, 0.8, 1]) : [];
  const inner = at(q.rim * q.w), one = (d: number, layer: number, solid?: string) => { const box = at(d); return { start, end, box, rot, layer, e: q.settled, ...(solid ? { solid, hole: { w: (inner.w / box.w) * 0.99, h: (inner.h / box.h) * 0.99 } } : {}), ...(go?.fade ? { fade: go.fade } : {}), ...(moves.length ? { keys: moves.map((u) => { const w = left(u, go!.ease), k = 1 + (go!.size - 1) * w; return { t: go!.dur * u, box: { x: box.x + (go!.x * w) / z.w, y: box.y + (go!.y * w) / z.h, w: box.w * k, h: box.h * k }, rot: rot + go!.turn * w }; }) } : {}) }; };
  return [...(q.rim ? [one(0, 2 * k + 1, q.rimColor)] : []), one(q.rim * q.w, 2 * k + 2)];
});
