// After the model: which of the parts it found belong to the object, and which holes in it are real. A gap between an arm
// and the body stays open. A hand that the sleeve or the picture's rim cuts off stays. A patch floating somewhere goes.
import type { Grid } from './crop.ts';
import { at } from './crop.ts';

/** Every cell's patch number, patches joined over corners as well when `eight`. */
const patches = (n: number, on: (i: number) => boolean, eight: boolean) => {
  const of = new Int32Array(n * n), size: number[] = [0], rim: boolean[] = [false], todo: number[] = [];
  for (let s = 0; s < of.length; s++) {
    if (of[s] || !on(s)) continue; const id = size.length; let c = 0, r = false; of[s] = id; todo.push(s);
    while (todo.length) { const i = todo.pop()!, x = i % n, y = (i / n) | 0; c++; if (!x || !y || x === n - 1 || y === n - 1) r = true; for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) { if ((!dx && !dy) || (!eight && dx && dy) || x + dx < 0 || y + dy < 0 || x + dx >= n || y + dy >= n) continue; const j = i + dy * n + dx; if (!of[j] && on(j)) { of[j] = id; todo.push(j); } } }
    size.push(c); rim.push(r);
  }
  return { of, size, rim };
};
/**
 * `score`: the model's numbers, 0 is the edge. `before`: the outline a moment ago, moved to where it should be by now.
 * `taps`: places in cells that were tapped to be kept.
 */
export const tidy = (score: Float32Array, n: number, o: { before?: Grid | null; here?: Grid['rect']; taps?: [number, number][] } = {}): Float32Array => {
  const p = patches(n, (i) => score[i] > 0, true); if (p.size.length < 2) return score;
  let main = 1; const known = new Float32Array(p.size.length), near = new Uint8Array(p.size.length), reach = Math.max(3, Math.round(n / 25));
  if (o.before && o.here) { const h = o.here; for (let i = 0; i < score.length; i++) if (p.of[i] && at(o.before, h[0] + (((i % n) + 0.5) / n) * h[2], h[1] + ((((i / n) | 0) + 0.5) / n) * h[3]) > 0.4) known[p.of[i]]++; }
  for (let k = 2; k < p.size.length; k++) if (p.size[k] + 3 * known[k] > p.size[main] + 3 * known[main]) main = k;
  for (let i = 0; i < score.length; i++) if (p.of[i] === main) { const x = i % n, y = (i / n) | 0; for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) { if (x + dx < 0 || y + dy < 0 || x + dx >= n || y + dy >= n) continue; const q = p.of[i + dy * n + dx]; if (q) near[q] = 1; } }
  const keep = p.size.map((s, k) => k === main || known[k] > 0.35 * s || (near[k] === 1 && s >= 4 && s > 0.002 * p.size[main])); for (const [x, y] of o.taps ?? []) { const q = p.of[Math.max(0, Math.min(n - 1, y | 0)) * n + Math.max(0, Math.min(n - 1, x | 0))]; if (q) keep[q] = true; }
  for (let i = 0; i < score.length; i++) if (p.of[i] && !keep[p.of[i]]) score[i] = -12;
  // Around a patch that went, what is only a little outside would leave a faint halo.
  for (let i = 0; i < score.length; i++) if (score[i] > -6 && score[i] <= 0) { const x = i % n, y = (i / n) | 0; let gone = false, side = false; for (let dy = -2; dy < 3; dy++) for (let dx = -2; dx < 3; dx++) if (x + dx >= 0 && y + dy >= 0 && x + dx < n && y + dy < n) { const q = p.of[i + dy * n + dx]; if (q) { if (keep[q]) side = true; else gone = true; } } if (gone && !side) score[i] = -12; }
  // Holes: tiny ones, and those the model nearly took for inside, are closed.
  const h = patches(n, (i) => score[i] <= 0, false), deep = new Float32Array(h.size.length); for (let i = 0; i < score.length; i++) if (h.of[i] && score[i] < deep[h.of[i]]) deep[h.of[i]] = score[i];
  const all = p.size[main], shut = h.size.map((s, k) => k > 0 && !h.rim[k] && (s <= 2 || (s < all * 0.0015 && deep[k] > -5) || (s < all * 0.02 && deep[k] > -1.2)));
  for (let i = 0; i < score.length; i++) if (shut[h.of[i]]) score[i] = 3;
  return score;
};
/** The model's numbers as a share from 0 to 1. Steep: inside a thing the model is often only a little sure, and it must still be solid. */
export const shares = (score: ArrayLike<number>): Float32Array => { const out = new Float32Array(score.length); for (let i = 0; i < out.length; i++) out[i] = Math.max(0, Math.min(1, score[i] / 5 + 0.5)); return out; };
