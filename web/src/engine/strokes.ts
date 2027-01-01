// Finds lines that somebody drew over a video: rings round a word, underlines, curves that grow across the picture.
// How: thin ridges of one colour are looked for ten times a second, joined into pieces, and followed. What grows from a point into a long
// line and then stands still was drawn; edges of things in the picture neither grow nor stand.
import type { StrokeSlot } from '../core/strokes.ts';

interface Piece { gap: number; mess: number; px: Int32Array; on: Uint8Array; rgb: Uint8Array; col: [number, number, number]; x0: number; y0: number; x1: number; y1: number }
interface Moment { t: number; pieces: Piece[]; on: Uint8Array | null }
interface Chain { from: number; to: number; seen: { i: number; p: Piece }[]; miss: number }
const REACH = 4;
/** Ink is one full colour, near white, or near black on something bright. Hair, twigs and flames come in many shades. */
const inked = (p: Piece) => { const hi = Math.max(...p.col), lo = Math.min(...p.col), sat = hi - lo; if (sat > 105 && lo < hi * 0.25 && (p.gap > 145 ? p.mess <= 20 : p.gap > 128 && p.mess <= 14)) return true; if (sat > 110 && p.gap > 140 && p.mess <= (p.gap > 200 ? 20 : 12)) return true; if (lo > 200 && p.gap > 220 && p.mess <= 26) return true; if (sat > 80 && p.gap > 150 && p.mess <= 32 && p.px.length > 220) return true; /* a long line over film that shimmers through it */ return lo > 225 ? p.gap > 145 && p.mess <= (p.gap > 240 ? 35 : 14) : hi < 60 && p.gap > 300 && p.mess <= 8; };
/** A piece from its pixels, how much each stands out, and their colours. */
const pieceOf = (px: Int32Array, on: Uint8Array, rgb: Uint8Array, w: number): Piece => {
  let x0 = 1e9, y0 = 1e9, x1 = 0, y1 = 0; for (const c of px) { const cx = c % w, cy = (c / w) | 0; if (cx < x0) x0 = cx; if (cx > x1) x1 = cx; if (cy < y0) y0 = cy; if (cy > y1) y1 = cy; }
  // Thin lines are blended with what is behind them: the pixels that stand out most have the colour of the ink.
  const top = [...px.keys()].sort((p, q) => on[q] - on[p]).slice(0, Math.max(3, px.length >> 2)), med = (k: number) => top.map((q) => rgb[q * 3 + k]).sort((p, q) => p - q)[top.length >> 1], col: [number, number, number] = [med(0), med(1), med(2)];
  const off = top.map((q) => Math.max(Math.abs(rgb[q * 3] - col[0]), Math.abs(rgb[q * 3 + 1] - col[1]), Math.abs(rgb[q * 3 + 2] - col[2]))).sort((p, q) => p - q);
  return { mess: off[Math.floor(off.length * 0.7)], gap: on[top[top.length >> 1]] * 4, px, on, rgb, col, x0, y0, x1, y1 };
};
/** What is left of a piece without the pixels `cut` says are letters, in as many parts as that makes, or `whole`. */
const without = (p: Piece, cut: (n: number, k: number) => boolean, w: number, whole = false): Piece[] => {
  const at = new Map<number, number>(); p.px.forEach((n, k) => { if (!cut(n, k)) at.set(n, k); }); if (at.size === p.px.length) return [p]; const out: Piece[] = [];
  const made = (part: number[]) => { const rgb = new Uint8Array(part.length * 3); part.forEach((k, i) => { for (let c = 0; c < 3; c++) rgb[i * 3 + c] = p.rgb[k * 3 + c]; }); return pieceOf(Int32Array.from(part, (k) => p.px[k]), Uint8Array.from(part, (k) => p.on[k]), rgb, w); };
  if (whole && at.size > p.px.length * 0.45) return [made([...at.values()])];
  while (at.size) { const k0 = at.values().next().value as number, part: number[] = [k0], n0 = p.px[k0]; at.delete(n0); for (let i = 0; i < part.length; i++) { const n = p.px[part[i]]; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const m = n + dy * w + dx, k = at.get(m); if (k !== undefined) { at.delete(m); part.push(k); } } } if (part.length >= 7) out.push(made(part)); }
  return out;
};
const span = (p: Piece) => Math.hypot(p.x1 - p.x0, p.y1 - p.y0);

/** How much of a line lies outside words of its own colour. */
const quality = new WeakMap<StrokeSlot, number>();
export class Strokes {
  readonly w: number; readonly h: number; private f: Moment[] = []; next = 0; static readonly STEP = 0.1;
  /** `long`: the longer side of the pictures that are searched. Thick lines are found in small ones, thin ones only in larger ones. */
  constructor(W: number, H: number, long = 320) { const k = long / Math.max(W, H); this.w = Math.round((W * k) / 2) * 2; this.h = Math.round((H * k) / 2) * 2; }

  /** One moment, as the pixels of a picture of this.w by this.h. */
  push(d: ArrayLike<number>, t: number) {
    const { w, h } = this, on = new Uint8Array(w * h), cv = new Float32Array(w * h * 3), R = REACH, dirs = [[R, 0], [0, R], [3, 3], [3, -3]];
    for (let y = R; y < h - R; y++) for (let x = R; x < w - R; x++) {
      const i = (y * w + x) * 4, r = d[i], g = d[i + 1], b = d[i + 2];
      for (const [dx, dy] of dirs) {
        const p = ((y - dy) * w + x - dx) * 4, q = ((y + dy) * w + x + dx) * 4, ar = r - d[p], ag = g - d[p + 1], ab = b - d[p + 2], A = ar * ar + ag * ag + ab * ab; if (A < 3000) continue;
        const br = r - d[q], bg = g - d[q + 1], bb = b - d[q + 2], B = br * br + bg * bg + bb * bb; if (B < 3000) continue;
        const dot = ar * br + ag * bg + ab * bb; if (dot <= 0 || dot * dot < 0.62 * A * B) continue;
        const n = y * w + x, v = Math.min(A, B); if (v > on[n] * on[n] * 16) { on[n] = Math.min(255, Math.sqrt(v) / 4); cv[n * 3] = (ar + br) / 2; cv[n * 3 + 1] = (ag + bg) / 2; cv[n * 3 + 2] = (ab + bb) / 2; }
      }
    }
    // Pieces: neighbours that stand out from what is beside them in the same way and about as much.
    const seen = new Uint8Array(w * h), pieces: Piece[] = [], stack: number[] = [];
    for (let s = 0; s < on.length; s++) {
      if (!on[s] || seen[s]) continue; stack.length = 0; stack.push(s); seen[s] = 1; const px: number[] = [];
      while (stack.length) {
        const c = stack.pop()!, cx = c % w, cy = (c / w) | 0; px.push(c);
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const X = cx + dx, Y = cy + dy, n = Y * w + X; if (X < 0 || Y < 0 || X >= w || Y >= h || !on[n] || seen[n]) continue; const a = c * 3, b = n * 3, u = on[c], v = on[n]; if (u > v * 1.7 || v > u * 1.7) continue; const la = Math.hypot(cv[a], cv[a + 1], cv[a + 2]), lb = Math.hypot(cv[b], cv[b + 1], cv[b + 2]); if (cv[a] * cv[b] + cv[a + 1] * cv[b + 1] + cv[a + 2] * cv[b + 2] < 0.93 * la * lb) continue; seen[n] = 1; stack.push(n); }
      }
      if (px.length < 7 || px.length > w * h * 0.06) continue;
      const rgb = new Uint8Array(px.length * 3); px.forEach((q, k) => { for (let c = 0; c < 3; c++) rgb[k * 3 + c] = d[q * 4 + c]; });
      pieces.push(pieceOf(Int32Array.from(px), Uint8Array.from(px, (q) => on[q]), rgb, w));
    }
    this.f.push({ t, pieces: pieces.sort((a, b) => b.px.length - a.px.length).slice(0, 90), on: null }); this.next = t + Strokes.STEP * 0.98;
  }

  /** `cuts`: moments where the picture changes; `texts`: where words stand. */
  find(cuts: number[], texts: { text?: string; start: number; end: number; x: number; y: number; w: number; h: number; style?: { color?: string } }[], end: number, trace?: (...x: unknown[]) => void): StrokeSlot[] {
    const { w, h, f } = this, chains: Chain[] = []; let live: Chain[] = []; const mark = new Int32Array(w * h).fill(-1);
    // Small print of the colour of a line hangs on to it where it runs through.
    const small = texts.filter((q) => q.h / (q.text?.split('\n').length ?? 1) < 0.055);
    for (const m of f) { const near = small.filter((q) => q.start < m.t + 0.05 && q.end > m.t - 0.05); if (near.length) m.pieces = m.pieces.flatMap((p) => { const l = near.filter((q) => (q.x - q.w / 2) * w < p.x1 && (q.x + q.w / 2) * w > p.x0 && (q.y - q.h / 2) * h < p.y1 && (q.y + q.h / 2) * h > p.y0); return l.length ? without(p, (n, k) => { if (p.gap > 230 && p.on[k] * 4 > p.gap * 0.72) return false; /* far stronger than the thin letters: the line itself */ const x = ((n % w) + 0.5) / w, y = (((n / w) | 0) + 0.5) / h; return l.some((q) => Math.abs(x - q.x) < q.w * 0.5 && Math.abs(y - q.y) < q.h * 0.5); }, w) : [p]; }).sort((a, b) => b.px.length - a.px.length).slice(0, 99); }
    // A ring round a word of its own colour runs into the letters: what lies outside the word is followed as one line.
    const tint = texts.map((q) => { const c = q.style?.color ?? ''; return /^#[0-9a-f]{6}$/i.test(c) ? [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) : null; }), alike = (i: number, col: number[]) => !tint[i] || Math.max(...col.map((v, k) => Math.abs(v - tint[i]![k]))) < 100;
    for (const m of f) { const near = texts.flatMap((q, i) => (small.includes(q) || !tint[i] || q.start > m.t + 0.05 || q.end < m.t - 0.05 ? [] : [{ q, i }])); if (near.length) m.pieces = m.pieces.flatMap((p) => { const l = near.filter(({ q, i }) => alike(i, p.col) && (q.x - q.w / 2) * w < p.x1 && (q.x + q.w / 2) * w > p.x0 && (q.y - q.h / 2) * h < p.y1 && (q.y + q.h / 2) * h > p.y0); return l.length ? without(p, (n) => { const x = ((n % w) + 0.5) / w, y = (((n / w) | 0) + 0.5) / h; return l.some(({ q }) => Math.abs(x - q.x) < q.w * 0.5 + 0.004 && Math.abs(y - q.y) < q.h * 0.5 + 0.004); }, w, true) : [p]; }).sort((a, b) => b.px.length - a.px.length).slice(0, 99); }
    const cutBetween = (a: number, b: number) => cuts.some((c) => c > a + 0.02 && c <= b + 0.02);
    for (let i = 0; i < f.length; i++) {
      if (i && cutBetween(f[i - 1].t, f[i].t)) { chains.push(...live); live = []; }
      const used = new Set<Chain>();
      for (let k = 0; k < f[i].pieces.length; k++) for (const n of f[i].pieces[k].px) { const x = n % w, y = (n / w) | 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (x + dx >= 0 && x + dx < w && y + dy >= 0 && y + dy < h) mark[(y + dy) * w + x + dx] = i * 100 + k; }
      const taken = new Set<number>();
      for (const c of live.sort((a, b) => b.seen[b.seen.length - 1].p.px.length - a.seen[a.seen.length - 1].p.px.length)) {
        const last = c.seen[c.seen.length - 1].p, hits = new Map<number, number>(); for (const n of last.px) { const m = mark[n]; if (m >= i * 100) hits.set(m - i * 100, (hits.get(m - i * 100) ?? 0) + 1); }
        const best = [...hits].sort((a, b) => b[1] - a[1])[0];
        if (best && best[1] > last.px.length * 0.55 && !taken.has(best[0])) { const p = f[i].pieces[best[0]]; if (Math.max(...p.col.map((v, q) => Math.abs(v - last.col[q]))) < 90) { taken.add(best[0]); used.add(c); c.seen.push({ i, p }); c.to = i; c.miss = 0; } }
      }
      live = live.filter((c) => { if (used.has(c) || ++c.miss < 3) return true; chains.push(c); return false; });
      f[i].pieces.forEach((p, k) => { if (!taken.has(k)) live.push({ from: i, to: i, seen: [{ i, p }], miss: 0 }); });
    }
    chains.push(...live);
    const out: StrokeSlot[] = [], diag = Math.hypot(w, h);
    for (const c of chains) {
      if (c.seen.length < 2) continue;
      // A speck that happened to be there before is not the line yet.
      { const most = Math.max(...c.seen.map((q) => q.p.px.length)); while (c.seen.length > 2 && c.seen[0].p.px.length < most * 0.03) { c.seen.shift(); c.from = c.seen[0].i; }
        // A pen does not rest at its first dot: what stood there without growing was something else.
        while (c.seen.length > 3 && c.seen[0].p.px.length < most * 0.35 && c.seen[1].p.px.length < c.seen[0].p.px.length * 1.2 && c.seen[1].p.px.length > c.seen[0].p.px.length * 0.8) { c.seen.shift(); c.from = c.seen[0].i; } }
      const full = c.seen.reduce((a, b) => (b.p.px.length > a.p.px.length * 1.04 ? b : a)), p = full.p, first = c.seen[0].p, life = f[c.to].t - f[c.from].t + Strokes.STEP;
      const done = c.to >= f.length - 2 || cuts.some((q) => q > f[c.to].t - 0.02 && q < f[c.to].t + 0.25);
      if (span(p) < diag * (Math.min(...p.col) > 200 ? (p.mess <= 10 && p.gap > 270 ? 0.095 : 0.12) : 0.07) || life < (done ? 0.28 : 0.36) || !inked(p)) continue;
      const grown = first.px.length < p.px.length * 0.76 && (span(first) < span(p) * 0.88 || first.px.length < p.px.length * 0.5 || (Math.max(...p.col) - Math.min(...p.col) > 120 && p.mess <= 14 && p.px.length > 300)); // the last: loops in a full colour, whose first turn is already as large as all of them
      // Or it was drawn within the first blink after a cut: a long, clean line of one colour that then keeps perfectly still.
      const early = !grown && f[c.from].t > 0.3 && cuts.some((q) => q > f[c.from].t - 0.32 && q <= f[c.from].t + 0.02) && p.mess <= 9 && p.gap > 240 && p.px.length > 250 && span(p) > diag * 0.22 && life > 0.7;
      // Or in one go under a word: long, clean, of one bright colour, and not a moment after a cut.
      const sudden = !grown && !early && p.mess <= 7 && p.gap > 280 && p.px.length > 150 && span(p) > diag * 0.12 && life > 0.45;
      if (!grown && !early && !sudden) continue;
      // Drawn things keep still: what was there a moment ago is there now.
      const kept = c.seen.slice(1).map((s, k) => { const was = c.seen[k].p, now = new Set<number>(); for (const n of s.p.px) { now.add(n); now.add(n + 1); now.add(n - 1); now.add(n + w); now.add(n - w); } let q = 0; for (const n of was.px) if (now.has(n)) q++; return q / was.px.length; }).sort((a, b) => a - b);
      const inside = (n: number, any = false) => { const x = ((n % w) + 0.5) / w, y = (((n / w) | 0) + 0.5) / h; return texts.some((t, i) => (any || alike(i, p.col)) && t.start < f[c.to].t && t.end > f[c.from].t && Math.abs(x - t.x) < t.w * 0.53 && Math.abs(y - t.y) < t.h * 0.56); }; let own = 0, bare = 0; for (const n of p.px) { if (!inside(n)) own++; if (!inside(n, true)) bare++; }
      const line = pathOf(c, full.i, w), len = line.reduce((a, q, k) => (k ? a + Math.hypot(q[0] - line[k - 1][0], q[1] - line[k - 1][1]) : 0), 0), thick = p.px.length / Math.max(1, len);
            trace?.('stroke', +f[c.from].t.toFixed(2), +f[c.to].t.toFixed(2), first.px.length, p.px.length, [p.x0, p.y0, p.x1, p.y1].join(), 'kept', +kept[kept.length >> 2].toFixed(2), 'own', +(own / p.px.length).toFixed(2), 'bare', +(bare / p.px.length).toFixed(2), 'len', Math.round(len), 'thick', +thick.toFixed(1), p.col.join(), 'gap', Math.round(p.gap), 'mess', p.mess);
      if (kept[kept.length >> 2] < (p.px.length > 300 && Math.max(...p.col) - Math.min(...p.col) > 105 ? (own > p.px.length * 0.95 ? 0.62 : 0.75) : sudden && p.px.length > 500 && own > p.px.length * 0.9 ? 0.78 /* a word that comes up inside a ring touches it */ : 0.85) || (!early && !sudden && first.px.length > p.px.length * 0.75) || own < p.px.length * 0.6 || (Math.min(...p.col) > 200 && span(p) < diag * 0.12 && bare < p.px.length * 0.85) || bare < p.px.length * (sudden && p.px.length > 500 && own > p.px.length * 0.9 ? 0.15 /* a ring keeps close to its word */ : 0.35) || p.px.length < 75 || line.length < 2 || len < span(p) * 0.8 || len < diag * 0.055 || thick > 4.8 || thick < (Math.max(...p.col) - Math.min(...p.col) > 105 && p.mess <= 6 ? 1.5 : 1.75)) continue;
      // Words set over a line break it into pieces: it is there as long as enough of its places have its colour.
      // The picture behind may change under it; then more of it has to be there again.
      const mine = new Set(p.px), there = (i: number) => { let n = 0; for (const q of f[i].pieces) if (Math.max(...q.col.map((v, k) => Math.abs(v - p.col[k]))) < 60) for (const k of q.px) if (mine.has(k)) n++; return n / p.px.length; };
      while (c.to < f.length - 1) { if (there(c.to + 1) >= (cutBetween(f[c.to].t, f[c.to + 1].t) ? 0.55 : 0.2)) { c.to++; continue; } let k = c.to + 2; while (k < f.length && k <= c.to + 4 && !cutBetween(f[c.to].t, f[k].t) && there(k) < 0.45) k++; if (k >= f.length || k > c.to + 4 || cutBetween(f[c.to].t, f[k].t)) break; c.to = k; }
      const drawn = c.seen.find((s) => s.p.px.length > p.px.length * 0.93)!, cut = cuts.find((q) => q > f[c.to].t - 0.02 && q < f[c.to].t + 0.3), grows = (c.seen[1].p.px.length - first.px.length) / Math.max(1, c.seen[1].i - c.seen[0].i), before = grows > first.px.length * 0.1 ? Math.min(0.08, (first.px.length / grows) * Strokes.STEP) : first.px.length > p.px.length * 0.25 ? 0.08 : 0.03;
      // The pen started a little before the first moment that shows it, by what it had drawn by then. What was on the screen together fades away together: the last, pale pictures of a line are not found.
      const gone = f[c.to].t + Strokes.STEP, with_ = texts.filter((q) => q.start < gone - 0.3 && q.end > gone - 0.12 && q.end < gone + 0.2 && !cutBetween(gone, q.end)).map((q) => q.end), start = Math.max(0, f[c.from].t - before), stop = c.to >= f.length - 1 ? end : cut ?? (with_.length ? with_.reduce((a, b) => (Math.abs(b - gone + 0.05) < Math.abs(a - gone + 0.05) ? b : a)) : gone);
      // A line that runs up to the edge of the search goes on to the edge of the picture.
      for (const [q, r] of [[0, 1], [line.length - 1, line.length - 2]]) { const [x, y] = line[q], [u, v] = line[r], d = Math.hypot(x - u, y - v) || 1; if (x < REACH + 3 || y < REACH + 3 || x > w - REACH - 3 || y > h - REACH - 3) line[q] = [x + ((x - u) / d) * 6, y + ((y - v) / d) * 6]; }
      const xs = line.map((q) => q[0] / w), ys = line.map((q) => q[1] / h), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      const slot: StrokeSlot = { start, end: stop, draw: Math.max(0.1, Math.min(f[drawn.i].t - start, stop - start)), color: '#' + p.col.map((v) => Math.round(v).toString(16).padStart(2, '0')).join(''), width: Math.max(0.003, Math.min(0.05, (thick * 0.8) / Math.min(w, h))), pts: xs.map((x, k) => [+x.toFixed(4), +ys[k].toFixed(4)]), box: { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: Math.max(0.004, x1 - x0), h: Math.max(0.004, y1 - y0) } }; quality.set(slot, own / p.px.length); out.push(slot);
    }
    // Pieces of one line that were followed apart: the longer one stays.
    out.sort((a, b) => b.pts.length - a.pts.length);
    // The upright of a letter that was not read: pale, short, and as straight as only a machine draws.
    const stem = (s: StrokeSlot) => s.box.w * w < s.box.h * h * 0.12 && s.box.h < 0.3 && [1, 3, 5].every((i) => parseInt(s.color.slice(i, i + 2), 16) > 190);
    const same = (s: StrokeSlot, q: StrokeSlot) => { const u = Math.min(s.box.x + s.box.w / 2, q.box.x + q.box.w / 2) - Math.max(s.box.x - s.box.w / 2, q.box.x - q.box.w / 2), v = Math.min(s.box.y + s.box.h / 2, q.box.y + q.box.h / 2) - Math.max(s.box.y - s.box.h / 2, q.box.y - q.box.h / 2); return u > 0 && v > 0 && (u * v) / Math.max(s.box.w * s.box.h, q.box.w * q.box.h) > 0.75; };
    const kept = (s: StrokeSlot, q: StrokeSlot) => { if (s.box.w * s.box.h > q.box.w * q.box.h * 0.6 && Math.max(...[1, 3, 5].map((i) => Math.abs(parseInt(s.color.slice(i, i + 2), 16) - parseInt(q.color.slice(i, i + 2), 16)))) < 50) { q.start = Math.min(q.start, s.start); q.end = Math.max(q.end, s.end); } return true; }; // the same line seen in two stretches
    return out.filter((s, i) => !stem(s) && !out.slice(0, i).some((q) => q.start < s.end && q.end > s.start && (same(s, q) || (s.box.x - s.box.w / 2 > q.box.x - q.box.w / 2 - 0.01 && s.box.x + s.box.w / 2 < q.box.x + q.box.w / 2 + 0.01 && s.box.y - s.box.h / 2 > q.box.y - q.box.h / 2 - 0.01 && s.box.y + s.box.h / 2 < q.box.y + q.box.h / 2 + 0.01)) && kept(s, q))).slice(0, 60).sort((a, b) => a.start - b.start);
  }
}

/** A picture made smaller: each point is the mean of all that lies in its place, parts of points counted as parts. */
export const averaged = (d: ArrayLike<number>, W: number, H: number, w: number, h: number): Uint8ClampedArray => {
  if (W % w === 0 && H % h === 0) { // whole blocks, as nearly always
    const kx = W / w, ky = H / h, n = kx * ky, o = new Uint8ClampedArray(w * h * 4), l = new Uint32Array(w * 3);
    for (let y = 0, q = 0; y < h; y++) { l.fill(0); for (let v = 0, p = y * ky * W * 4; v < ky; v++) for (let x = 0, c = 0; x < w; x++, c += 3) { let r = 0, g = 0, b = 0; for (let u = 0; u < kx; u++, p += 4) { r += d[p]; g += d[p + 1]; b += d[p + 2]; } l[c] += r; l[c + 1] += g; l[c + 2] += b; }
      for (let c = 0; c < w * 3; c += 3, q += 4) { o[q] = l[c] / n; o[q + 1] = l[c + 1] / n; o[q + 2] = l[c + 2] / n; o[q + 3] = 255; } }
    return o;
  }
  const parts = (A: number, a: number) => { const k = A / a, from = new Int32Array(a), n = Math.ceil(k) + 1, part = new Float32Array(a * n); for (let i = 0; i < a; i++) { const lo = i * k, hi = lo + k; from[i] = Math.floor(lo + 1e-6); for (let j = 0; j < n; j++) part[i * n + j] = Math.max(0, Math.min(hi, from[i] + j + 1) - Math.max(lo, from[i] + j)) / k; } return { from, n, part }; };
  const X = parts(W, w), Y = parts(H, h), row = new Float32Array(w * H * 3), o = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < H; y++) for (let x = 0, q = y * w * 3; x < w; x++, q += 3) for (let j = 0; j < X.n; j++) { const v = X.part[x * X.n + j]; if (v < 1e-4) continue; const p = (y * W + X.from[x] + j) * 4; row[q] += d[p] * v; row[q + 1] += d[p + 1] * v; row[q + 2] += d[p + 2] * v; }
  for (let y = 0, q = 0; y < h; y++) for (let x = 0; x < w; x++, q += 4) { let r = 0, g = 0, b = 0; for (let j = 0; j < Y.n; j++) { const v = Y.part[y * Y.n + j]; if (v < 1e-4) continue; const p = ((Y.from[y] + j) * w + x) * 3; r += row[p] * v; g += row[p + 1] * v; b += row[p + 2] * v; } o[q] = r; o[q + 1] = g; o[q + 2] = b; o[q + 3] = 255; }
  return o;
};
/** Without the pieces of letters: what lies all within a word, or right at its end in its own colour, is no larger than a letter and came with it. */
export const noLetters = (l: StrokeSlot[], texts: { text?: string; start: number; end: number; x: number; y: number; w: number; h: number; style?: { color?: string } }[], asp: number) => l.filter((s) => !texts.some((q) => {
  const n = q.text?.split('\n').length || 1, H = q.h / n, gap = Math.abs(s.box.x - q.x) - q.w / 2 - s.box.w / 2, c = q.style?.color ?? ''; if (n > 2 && s.box.w < q.w * 0.35 && Math.abs(s.box.x - q.x) + s.box.w / 2 < q.w / 2 + 0.01 && Math.abs(s.box.y - q.y) + s.box.h / 2 < q.h / 2 + H * 0.3 && s.start > q.start - 0.3 && s.start < q.end) return true; // in a paragraph
  if (Math.abs(s.start - q.start) > 0.55 || s.box.h > H * 1.15 || s.box.w * asp > H * 1.3 || s.box.w > q.w * 0.4 && gap < 0) return false;
  if (Math.abs(s.box.x - q.x) + s.box.w / 2 < q.w / 2 + 0.005 && Math.abs(s.box.y - q.y) + s.box.h / 2 < q.h / 2 + H * 0.12) return true;
  const over = Math.min(s.box.y + s.box.h / 2, q.y + q.h / 2) - Math.max(s.box.y - s.box.h / 2, q.y - q.h / 2); return s.draw < 0.2 && Math.abs(s.start - q.start) < 0.16 && gap * asp < H * 0.5 && over > s.box.h * 0.6 && /^#[0-9a-f]{6}$/i.test(c) && [1, 3, 5].every((i) => Math.abs(parseInt(c.slice(i, i + 2), 16) - parseInt(s.color.slice(i, i + 2), 16)) < 90);
}));
/** What was found in small pictures, and what only larger ones show. */
export const joinStrokes = (a: StrokeSlot[], b: StrokeSlot[]): StrokeSlot[] => {
  const over = (p: StrokeSlot, q: StrokeSlot) => { const w = Math.min(p.box.x + p.box.w / 2, q.box.x + q.box.w / 2) - Math.max(p.box.x - p.box.w / 2, q.box.x - q.box.w / 2) + 0.01, h = Math.min(p.box.y + p.box.h / 2, q.box.y + q.box.h / 2) - Math.max(p.box.y - p.box.h / 2, q.box.y - q.box.h / 2) + 0.01; return p.start < q.end && q.start < p.end && w > 0 && h > 0 ? (w * h) / Math.min((p.box.w + 0.01) * (p.box.h + 0.01), (q.box.w + 0.01) * (q.box.h + 0.01)) : 0; };
  // The same line in both: the one that shows more of it, but not one that is half letters.
  const apart = (p: string, q: string) => Math.max(...[1, 3, 5].map((i) => Math.abs(parseInt(p.slice(i, i + 2), 16) - parseInt(q.slice(i, i + 2), 16))));
  const out = [...a]; for (const q of b) { const i = out.findIndex((p) => over(p, q) > 0.5); if (i < 0) { out.push(q); continue; } const u = quality.get(out[i]) ?? 1, v = quality.get(q) ?? 1; if (apart(out[i].color, q.color) > 70 && Math.abs(u - v) > 0.15) { if (v > u) out[i] = q; } else if (q.box.w * q.box.h > out[i].box.w * out[i].box.h * 1.3) out[i] = q; }
  return out.sort((p, q) => p.start - q.start).slice(0, 60);
};

/** The way the pen went: from where the line was seen first, always on to the nearest part that is not yet passed, straight ahead rather than back. */
const pathOf = (c: Chain, full: number, w: number): [number, number][] => {
  const last = c.seen.find((s) => s.i === full)!.p, born = new Map<number, number>(), all = [...last.px]; for (const n of all) born.set(n, 99);
  for (let k = c.seen.length - 1; k >= 0; k--) { const s = c.seen[k]; if (s.i > full) continue; const now = new Set(s.p.px); for (const n of all) if (now.has(n) || now.has(n + 1) || now.has(n - 1) || now.has(n + w) || now.has(n - w)) born.set(n, k); }
  const left = new Map(all.map((n) => [n, [n % w, (n / w) | 0] as [number, number]])), early = all.filter((n) => born.get(n) === 0), later = all.filter((n) => born.get(n) === 1), mean = (v: number[]) => [v.reduce((a, n) => a + (n % w), 0) / v.length, v.reduce((a, n) => a + ((n / w) | 0), 0) / v.length], to = later.length ? mean(later) : mean(all), from = early.length ? early : all;
  let cur = from.reduce((a, n) => (Math.hypot((n % w) - to[0], ((n / w) | 0) - to[1]) > Math.hypot((a % w) - to[0], ((a / w) | 0) - to[1]) ? n : a)), dx = 0, dy = 0; const out: [number, number][] = [];
  for (let n = 0; n < 600; n++) {
    const x = cur % w, y = (cur / w) | 0, b0 = born.get(cur)!; let sx = 0, sy = 0, k = 0;
    for (const [q, [X, Y]] of left) if (Math.abs(X - x) < 3 && Math.abs(Y - y) < 3) { if (Math.hypot(X - x, Y - y) < 2.6) { sx += X; sy += Y; k++; left.delete(q); } }
    out.push(k ? [sx / k + 0.5, sy / k + 0.5] : [x + 0.5, y + 0.5]);
    let best = -1, cost = 1e9; for (const [q, [X, Y]] of left) { const ux = X - x, uy = Y - y, d = Math.hypot(ux, uy); if (d > 16) continue; const turn = dx || dy ? 1 - (ux * dx + uy * dy) / (d * Math.hypot(dx, dy) + 1e-6) : 0, v = d + turn * 4 + Math.max(0, born.get(q)! - b0 - 1) * 2; if (v < cost) { cost = v; best = q; } }
    if (best < 0) break; const nx = (best % w) - x, ny = ((best / w) | 0) - y; dx = dx * 0.5 + nx; dy = dy * 0.5 + ny; cur = best;
  }
  return thin(out, 0.7);
};
/** Leaves out points that lie on the way between their neighbours. */
const thin = (p: [number, number][], tol: number): [number, number][] => {
  if (p.length < 3) return p; const [a, b] = [p[0], p[p.length - 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]); let k = 0, far = 0;
  for (let i = 1; i < p.length - 1; i++) { const d = L < 1 ? Math.hypot(p[i][0] - a[0], p[i][1] - a[1]) : Math.abs((b[0] - a[0]) * (a[1] - p[i][1]) - (a[0] - p[i][0]) * (b[1] - a[1])) / L; if (d > far) { far = d; k = i; } }
  return far > tol ? [...thin(p.slice(0, k + 1), tol).slice(0, -1), ...thin(p.slice(k), tol)] : [a, b];
};
