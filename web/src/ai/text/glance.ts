// Quick words. Where words fly by, each for a few pictures only, every picture is read on its own, and the readings are
// joined to words that come, change and go. What one picture gets wrong the next one mostly gets right.
import { kin, plain } from './words.ts';

/** One line of writing in one picture. Places and sizes are shares of the picture's width, so both directions count alike. */
export interface Sight { t: number; x: number; y: number; w: number; h: number; a: number; text: string; conf: number }
export interface Glance { text: string; conf: number; from: number; to: number; sights: Sight[]; best: Sight[]; parts?: Glance[] } // parts: the words it was put together from; to: the end of the last picture; best: the sights that read as the text does, plainest first

/** A small grey picture. */
export interface Still { t: number; w: number; h: number; y: Uint8Array; c?: Uint8Array } // c: its two colour parts one after the other, half as wide and high

/** Where the marks of `s` in picture `a` are in picture `b`, looked for around `near`, or null if they are not there. */
export const spot = (a: Still, s: Sight, b: Still, near: Sight, like = 0.76): Sight | null => {
  const k = a.w, x0 = Math.max(0, Math.round((s.x - s.w / 2) * k)), x1 = Math.min(a.w, Math.round((s.x + s.w / 2) * k)), y0 = Math.max(0, Math.round((s.y - s.h / 2) * k)), y1 = Math.min(a.h, Math.round((s.y + s.h / 2) * k)), hop = (x1 - x0) * (y1 - y0) > 2400 ? 2 : 1; if (x1 - x0 < 5 || y1 - y0 < 5) return null;
  const R = Math.max(2, Math.min(6, Math.round(s.h * k * 0.25))); const ox = Math.round((near.x - s.x) * k), oy = Math.round((near.y - s.y) * k); let best = 0, bx = 0, by = 0;
  const at = (dx: number, dy: number) => { let n = 0, p = 0, q = 0, pp = 0, qq = 0, pq = 0; for (let y = y0; y < y1; y += hop) { const Y = y + dy; if (Y < 0 || Y >= b.h) continue; for (let x = x0; x < x1; x += hop) { const X = x + dx; if (X < 0 || X >= b.w) continue; const u = a.y[y * a.w + x], v = b.y[Y * b.w + X]; n++; p += u; q += v; pp += u * u; qq += v * v; pq += u * v; } } const U = pp - (p * p) / n, V = qq - (q * q) / n; if (n * hop * hop < (x1 - x0) * (y1 - y0) * 0.5 || U < n * 90 || V < U * 0.12 || V > U * 5) return 0; return (pq - (p * q) / n) / Math.sqrt(U * V); };
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { const v = at(ox + dx, oy + dy); if (v > best) { best = v; bx = ox + dx; by = oy + dy; } }
  // Red letters on green leaves are hardly there in grey: the leaves alone would pass for them. With colour the two are told apart.
  if (best > like && a.c && b.c) {
    const W = a.w >> 1, H = a.h >> 1, V2 = b.w >> 1, N = W * H, M = V2 * (b.h >> 1); let uu = 0, vv = 0, uv = 0;
    const add = (p: Uint8Array, q: Uint8Array, po: number, qo: number, pw: number, qw: number, ph: number, qh: number, k2: number, f: number) => { let n = 0, sp = 0, sq = 0, pp = 0, qq = 0, pq = 0; const X0 = Math.floor(x0 / k2), X1 = Math.ceil(x1 / k2), Y0 = Math.floor(y0 / k2), Y1 = Math.ceil(y1 / k2), dx = Math.round(bx / k2), dy = Math.round(by / k2); for (let y = Y0; y < Y1; y++) for (let x = X0; x < X1; x++) { const X = x + dx, Y = y + dy; if (x >= pw || y >= ph || X < 0 || Y < 0 || X >= qw || Y >= qh) continue; const g = p[po + y * pw + x], h = q[qo + Y * qw + X]; n++; sp += g; sq += h; pp += g * g; qq += h * h; pq += g * h; } if (!n) return; uu += (f * (pp - (sp * sp) / n)) / n; vv += (f * (qq - (sq * sq) / n)) / n; uv += (f * (pq - (sp * sq) / n)) / n; };
    add(a.y, b.y, 0, 0, a.w, b.w, a.h, b.h, 1, 1); add(a.c, b.c, 0, 0, W, V2, H, b.h >> 1, 2, 2.25); add(a.c, b.c, N, M, W, V2, H, b.h >> 1, 2, 2.25);
    if (uv / Math.sqrt(uu * vv + 1e-6) < like - 0.08) return null;
  }
  return best > like ? { ...s, t: b.t, x: s.x + bx / k, y: s.y + by / k } : null;
};

/** `step`: seconds from one picture to the next. */
export const glances = (all: Sight[], step: number, spell: (s: string) => string = (s) => s, known: (s: string) => number = () => 0, stills: Still[] = []): Glance[] => {
  const k24 = Math.max(1, step * 24), cnt = (n: number) => Math.max(2, Math.ceil(n / k24)); // the counts below are for 24 pictures a second
  interface G { s: Sight[]; at: Sight; sure: Sight | null } // sure: the last one that was read well
  const live: G[] = [], done: G[] = [], times = [...new Set(all.map((s) => s.t))].sort((a, b) => a - b), by = new Map<number, Sight[]>(); for (const s of all) { const l = by.get(s.t); if (l) l.push(s); else by.set(s.t, [s]); }
  for (const t of times) {
    for (let i = live.length - 1; i >= 0; i--) if (t - live[i].at.t > Math.max(0.17, step * 3.5)) done.push(...live.splice(i, 1));
    const now = by.get(t)!.filter((s) => plain(s.text).length > 0 && s.conf > 0.35).flatMap((s) => {
      // A word that stood here already, and another one that came up on its left: lines are not written backwards, so these are two.
      const o = live.map((g) => g.sure).find((o) => o && plain(o.text).length > 2 && plain(s.text).length > plain(o.text).length + 1 && plain(s.text).endsWith(plain(o.text)) && Math.abs(s.x + s.w / 2 - (o.x + o.w / 2)) < o.h * 0.7 && s.w > o.w * 1.25 && Math.abs(s.y - o.y) < o.h * 1.1); if (!o) return [s];
      const w = s.w - o.w, cut = [...s.text.trimEnd()], k = plain(o.text).length; return [{ ...s, x: o.x, y: o.y, w: o.w, h: o.h, text: o.text }, { ...s, x: s.x - s.w / 2 + w / 2, w, text: cut.slice(0, cut.length - k).join('').trim() }];
    }), pairs: { g: G; s: Sight; v: number }[] = [];
    for (const g of live) for (const s of now) {
      const o = g.at, k = Math.abs(Math.log(s.h / o.h)), dy = Math.abs(s.y - o.y), left = Math.abs(s.x - s.w / 2 - (o.x - o.w / 2)), far = Math.min(Math.abs(s.x - o.x), left, Math.abs(s.x + s.w / 2 - (o.x + o.w / 2)));
      if (k > 0.6 || dy > Math.max(s.h, o.h) * 0.9 || far > Math.max(s.h, o.h) * 1.6 || Math.abs(s.a - o.a) > 0.25) continue;
      // It jumps although it stood still, or has another size at once: the words were set anew.
      const o2 = g.s[g.s.length - 2], calm = !o2 || Math.hypot(o.x - o2.x, o.y - o2.y) < o.h * 0.12; if (g.s.length > 2 && calm && s.conf > 0.8 && o.conf > 0.8 && (far + dy > s.h * 0.9 || k > 0.45)) continue;
      const a = plain(s.text), b = plain(g.at.text), like = kin(s.text, g.at.text), part = a.length > 1 && b.length > 1 && (a.startsWith(b) || b.startsWith(a) || a.endsWith(b) || b.endsWith(a)), poor = s.conf < 0.7 || g.at.conf < 0.7;
      const still = dy < s.h * 0.25 && Math.abs(s.x - o.x) < s.h * 0.35 && Math.abs(s.w - o.w) < s.h * 0.5;
      if (g.sure && s.conf > 0.8 && (kin(s.text, g.sure.text) < 0.66 || (s.conf > 0.9 && known(s.text) > 0.95 && known(g.sure.text) > 0.95)) && !plain(s.text).includes(plain(g.sure.text)) && !plain(g.sure.text).includes(plain(s.text))) continue; // another word in the same place
      if (g.sure && s.conf > 0.8 && plain(s.text).length < plain(g.sure.text).length * 0.6 && !plain(g.sure.text).startsWith(plain(s.text)) && !plain(g.sure.text).endsWith(plain(s.text))) continue; // a short word that only happens to be inside the longer one
      if (like < 0.55 && !part && !(poor && still)) continue;
      pairs.push({ g, s, v: like + (still ? 0.6 : 0) + (part ? 0.2 : 0) - (dy + far) / s.h * 0.3 });
    }
    const gs = new Set<G>(), ss = new Set<Sight>(); for (const { g, s } of pairs.sort((a, b) => b.v - a.v)) if (!gs.has(g) && !ss.has(s)) { gs.add(g); ss.add(s); g.s.push(s); g.at = s; if (s.conf > 0.8) g.sure = s; }
    for (const s of now) if (!ss.has(s)) live.push({ s: [s], at: s, sure: s.conf > 0.8 ? s : null });
  }
  done.push(...live); const out: Glance[] = [];
  for (const { s } of done) {
    // The reading with the most weight. Longer ones that hold it win when they were seen more than in passing: words are typed one after the other.
    const say = new Map<string, { text: string; v: number; n: number; best: Sight[]; ways: Map<string, number> }>(); for (const q of s) { const text = spell(q.text), key = plain(text), e = say.get(key) ?? { text, v: 0, n: 0, best: [], ways: new Map<string, number>() }, v = q.conf ** 3 * (0.7 + 0.3 * known(text)); e.v += v; e.n++; e.ways.set(text, (e.ways.get(text) ?? 0) + v * (0.5 + known(text))); e.best.push(q); say.set(key, e); }
    for (const e of say.values()) e.text = [...e.ways].sort((a, b) => b[1] - a[1])[0][0]; // with or without a space: as it was read most
    const top = [...say.values()].sort((a, b) => b.v - a.v); let win = top[0]; for (const e of top) if (plain(e.text).length > plain(win.text).length && plain(e.text).includes(plain(win.text)) && e.v > win.v * 0.3) win = e;
    const n = plain(win.text).length, conf = Math.max(...win.best.map((q) => q.conf)); win.best.sort((a, b) => b.conf - a.conf);
    if (!/[\p{L}\p{N}]/u.test(win.text)) continue;
    const word = known(win.text), size = win.best[0].h, seen = s.length;
    // Letters can be seen before and after the pictures in which they could be read: half covered, blurred or faint.
    const shot = (t: number) => stills.findIndex((q) => Math.abs(q.t - t) < step * 0.4); for (const dir of [-1, 1]) for (let q = dir < 0 ? s[0] : s[s.length - 1], i = shot(q.t), q0 = q, i0 = i; i >= 0 && stills[i + dir] && Math.abs(stills[i + dir].t - q.t) < step * 1.5;) { const o = spot(stills[i0], q0, stills[i + dir], q); if (!o) break; o.text = ''; o.conf = 0; if (dir < 0) s.unshift(o); else s.push(o); q = o; i += dir; }
    // Few letters or few pictures ask for a surer reading.
    if (conf < (n < 2 ? 0.9 : n < 3 ? 0.85 : 0.75) || seen < (n > 4 && conf > 0.9 && word > 0.95 && (s.length > 1 || n > 5) ? 1 : n < 3 ? cnt(4) : win.v > 0.9 ? 2 : cnt(3))) continue;
    if (word < 0.6 && !/\d/.test(win.text) && (seen < cnt(5) || conf < 0.9 || (seen < cnt(8) && conf < 0.95))) continue;
    if (size < 0.035 && word < 0.8 && !/\d/.test(win.text) && (seen < cnt(15) || conf < 0.95 || n > 24)) continue; // small print
    const from = Math.max(0, s[0].t - (step > 0.05 ? step / 2 : 0)), to = s[s.length - 1].t + (step > 0.05 ? step / 2 : step); out.push({ text: win.text, conf, from, to, sights: s, best: win.best });
  }
  // A second look at the same word in the same place, and pieces of a longer line that was read as a whole meanwhile.
  const lap = (a: Glance, b: Glance) => (Math.min(a.to, b.to) - Math.max(a.from, b.from)) / (b.to - b.from), near = (a: Glance, b: Glance) => { const p = a.best[0], q = b.best[0]; return Math.abs(p.y - q.y) < Math.max(p.h, q.h) * 0.8 && Math.abs(p.x - q.x) < (p.w + q.w) / 2; };
  // Covered for a moment, by another word or the person: it is the same one when it shows again in its place.
  out.sort((a, b) => a.from - b.from); for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) { const a = out[i], b = out[j]; if (b.from - a.to > 0.45) continue; if (b.from > a.to - 0.1 && b.to > a.to && plain(a.text) === plain(b.text) && Math.hypot(a.sights[a.sights.length - 1].x - b.sights[0].x, a.sights[a.sights.length - 1].y - b.sights[0].y) < a.best[0].h * 0.7 && Math.abs(Math.log(a.best[0].h / b.best[0].h)) < 0.3) { a.to = b.to; a.sights.push(...b.sights); a.best = [...a.best, ...b.best].sort((p, q) => q.conf - p.conf); a.conf = Math.max(a.conf, b.conf); out.splice(j, 1); j = i; } }
  return out.filter((b) => !out.some((a) => a !== b && near(a, b) && lap(a, b) > 0.6 && (plain(a.text).includes(plain(b.text)) || (Math.min(plain(a.text).length, plain(b.text).length) > 3 && kin(a.text, b.text) > 0.7 && Math.abs(Math.log(a.best[0].h / b.best[0].h)) < 0.4 && Math.abs(a.best[0].x - b.best[0].x) < b.best[0].w * 0.3)) && (a.to - a.from) * plain(a.text).length > (b.to - b.from) * plain(b.text).length)).sort((a, b) => a.from - b.from);
};
