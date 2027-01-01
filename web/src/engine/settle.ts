// The exact moment at which words come and go. The reader looks a few times a second; the small copies are there for every frame.
// Where a word stood, the points that had the brightness of its letters lose it when it goes, all at once or over a few frames.
import type { Moment, Size } from './frames.ts';

interface Word { start: number; end: number; x: number; y: number; w: number; h: number; path?: unknown; animIn?: string; animOut?: string }
const REACH = 0.28; // seconds; further than this the reader is not corrected

/** Moves starts and ends of words to the frame where they happen, as far as that can be seen clearly. `cuts`: where shots change. */
export const settle = <T extends Word>(texts: T[], f: Moment[], z: Size, cuts: number[], duration: number, trace?: (...x: unknown[]) => void): T[] => {
  const at = (t: number) => { let a = 0, b = f.length - 1; while (a < b) { const m = (a + b) >> 1; if (f[m].t < t) a = m + 1; else b = m; } return a; };
  const cutNear = (t: number) => cuts.filter((c) => Math.abs(c - t) <= REACH - 0.03).sort((a, b) => Math.abs(a - t) - Math.abs(b - t))[0];
  return texts.map((q) => {
    if (q.path || q.end - q.start < 0.09) return q;
    const x0 = Math.max(0, Math.floor((q.x - q.w / 2) * z.w)), x1 = Math.min(z.w, Math.ceil((q.x + q.w / 2) * z.w)), y0 = Math.max(0, Math.floor((q.y - q.h / 2) * z.h)), y1 = Math.min(z.h, Math.ceil((q.y + q.h / 2) * z.h)); if ((x1 - x0) * (y1 - y0) < 24) return q;
    /** How much of the word is there at each frame around a moment, 0 to 1, going by what it looked like well inside its time. */
    const edge = (t: number, dir: 1 | -1): number | null => {
      const life = q.end - q.start, inn = [0.1, 0.17, 0.24].map((s) => at(t - dir * Math.min(s, life * (0.3 + s)))), a = at(t - REACH), b = at(t + REACH), far = dir > 0 ? b : a;
      // Letters: points that keep their brightness inside the time of the word and differ from what is there beyond it.
      const pts: number[] = [], val: number[] = [], off: number[] = [];
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const k = y * z.w + x, v = inn.map((i) => f[i].m[k]).sort((p, r) => p - r); if (v[2] - v[0] > 26) continue; const d = Math.abs(v[1] - f[far].m[k]); if (d < 45) continue; pts.push(k); val.push(v[1]); off.push(d); }
      if (pts.length < 12) return null;
      // Against what lies round them the letters stand out as before. A flash or a new picture behind may be as bright as they were, but nothing stands out in it in their shape.
      const mean = val.reduce((p, r) => p + r, 0) / val.length, mine = new Set(pts), ground: number[] = []; for (let y = Math.max(0, y0 - 2); y < Math.min(z.h, y1 + 2); y++) for (let x = Math.max(0, x0 - 2); x < Math.min(z.w, x1 + 2); x++) { const k = y * z.w + x; if (!mine.has(k) && Math.abs(f[inn[0]].m[k] - mean) > 40) ground.push(k); } if (ground.length < 12) return null;
      const out = (i: number) => { let p = 0, g = 0; for (const k of pts) p += f[i].m[k]; for (const k of ground) g += f[i].m[k]; return p / pts.length - g / ground.length; }, full = out(inn[0]); if (Math.abs(full) < 30) return null;
      const there = (i: number) => { let s = 0; for (let k = 0; k < pts.length; k++) s += Math.max(0, 1 - Math.abs(f[i].m[pts[k]] - val[k]) / off[k]); return Math.min(s / pts.length, Math.max(0, out(i) / full)); };
      const v: number[] = []; for (let i = a; i <= b; i++) v.push(there(i));
      const on = dir > 0 ? v.slice(0, 3) : v.slice(-3); if (Math.min(...on) < 0.7) return null;
      // The last frame of the word, seen from outside in: beyond it, it never comes back.
      const low = 0.4; let k = dir > 0 ? v.length - 1 : 0; while (k >= 0 && k < v.length && v[k] < low) k -= dir; const i = a + k + (dir > 0 ? 1 : 0); if (k < 0 || k >= v.length || i >= f.length) return null;
      const beyond = dir > 0 ? v.slice(k + 1) : v.slice(0, k); if (beyond.length < 2) return null; const jump = dir > 0 ? v[k] - Math.min(...beyond.slice(0, 3)) : v[k] - Math.min(...beyond.slice(-3)); if (jump < 0.3) return null;
      return f[i].t;
    };
    /** Whether the box looks the same at two frames, letters and all. */
    const same = (i: number, j: number) => { const p = f[i].m, r = f[j].m; let n = 0, a = 0, b = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { a += p[y * z.w + x]; b += r[y * z.w + x]; n++; } a /= n; b /= n; let ab = 0, aa = 0, bb = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const u = p[y * z.w + x] - a, v = r[y * z.w + x] - b; ab += u * v; aa += u * u; bb += v * v; } return aa > n * 150 && ab / Math.sqrt(aa * bb + 1) > 0.9; };
    const o = { ...q }, held = (t: number, to: number) => { const c = cutNear(t); return c !== undefined && Math.abs(c - t) < 0.07 && Math.abs(to - c) < REACH; }; // already on a cut: light or a slow change beside it only hides the word
    if (q.start > 0.05 && q.start < REACH && same(0, at(q.start + Math.min(0.1, (q.end - q.start) / 2)))) o.start = 0;
    if (q.end < duration - 0.05 && q.end > duration - REACH && same(f.length - 1, at(q.end - Math.min(0.1, (q.end - q.start) / 2)))) o.end = duration;
    if (o.start > 0.05) { const t = edge(q.start, -1); if (t !== null && t < q.end - 0.06) { const c = cutNear(t), s = c !== undefined && Math.abs(c - t) < 0.05 ? c : t; if (Math.abs(s - q.start) > 0.045 && !held(q.start, s)) { trace?.('settle start', q.start, s); o.start = s; } } }
    // It ends a little after a change of shot, as it seems. Mostly it went with the shot, and light or a fade after it looked like the last of it.
    const over = cuts.find((c) => q.start < c - 0.25 && q.end > c + 0.1 && q.end < c + 0.5); if (over !== undefined) { const t = edge(over, 1); if (t !== null && Math.abs(t - over) < 0.1) { trace?.('settle cut', q.end, over); return { ...o, end: over, animOut: '' }; } }
    if (o.end < duration - 0.05) { const t = edge(q.end, 1); if (t !== null && t > o.start + 0.06) { const c = cutNear(t), s = c !== undefined && Math.abs(c - t) < 0.05 ? c : t; if (Math.abs(s - q.end) > 0.045 && !held(q.end, s)) { trace?.('settle end', q.end, s); o.end = s; } } }
    return o;
  });
};

interface Part { dur: number; trans: string; transDur: number }
/** Words that come one after another can look like a cut or a wipe. Where they stand nobody can tell what the picture did, but around them it went on as before: then there was no change of shot. Takes such ones out and says how many. */
export const onlyWords = <P extends Part>(shots: P[], texts: Word[], f: Moment[], z: Size, trace?: (...x: unknown[]) => void): number => {
  const at = (t: number) => { let a = 0, b = f.length - 1; while (a < b) { const m = (a + b) >> 1; if (f[m].t < t) a = m + 1; else b = m; } return a; }, fps = (f.length - 1) / Math.max(0.1, f[f.length - 1].t - f[0].t);
  let t = 0, gone = 0; const starts = shots.map((s) => { const q = t; t += s.dur; return q; });
  for (let k = shots.length - 1; k > 0; k--) {
    if (!/^(wipe|slide|whip|cover|uncover|clock|iris|mosaic|glitch|push)/.test(shots[k].trans)) continue;
    const T = starts[k], half = shots[k].trans ? shots[k].transDur / 2 : 0, a = Math.max(0, at(T - half) - 2), b = Math.min(f.length - 1, at(T + half) + 1), gap = Math.max(2, b - a), near = texts.filter((q) => q.start < T + half + 0.4 && q.end > T - half - 0.4 && (Math.abs(q.start - T) < half + 0.25 || Math.abs(q.end - T) < half + 0.25)); if (!near.length || a - gap < 0 || b + gap >= f.length) continue;
    const all = texts.filter((q) => q.start < T + half + 0.5 && q.end > T - half - 0.5), pts: number[] = []; for (let y = 0; y < z.h; y++) for (let x = 0; x < z.w; x++) { const u = (x + 0.5) / z.w, v = (y + 0.5) / z.h; if (!all.some((q) => Math.abs(q.x - u) < q.w / 2 + 0.04 && Math.abs(q.y - v) < q.h / 2 + 0.03)) pts.push(y * z.w + x); } if (pts.length < z.w * z.h * 0.3) continue;
    const off = (i: number, j: number) => { let s = 0; for (const p of pts) s += Math.abs(f[i].m[p] - f[j].m[p]); return s / pts.length; }, now = off(a, b), calm = (p: number, q: number) => !starts.some((c, i) => i && i !== k && c > f[p].t - 0.1 && c < f[q].t + 0.1), sides = [...(calm(a - gap, a) ? [off(a - gap, a)] : []), ...(calm(b, b + gap) ? [off(b, b + gap)] : [])], usual = Math.max(0, ...sides); trace?.('only words', T, shots[k].trans, +now.toFixed(1), +usual.toFixed(1), +fps.toFixed(0));
    if (now < usual * 1.35 + 1.5) { shots[k - 1].dur += shots[k].dur; shots.splice(k, 1); gone++; }
  }
  return gone;
};
