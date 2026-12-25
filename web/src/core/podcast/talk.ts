// Who talks when, where nobody does, and where the real talk begins and ends. All from loudness readings that already lie
// on one clock (core/podcast/sync.ts). A voice is loudest in the microphone of the one who speaks; how much louder is
// learned from the recording itself, so it does not matter how loud each device was set.
import { type Stretch, quiet, quietLevel } from '../../ai/commands/listen.ts';
import { type Line, RATE } from './sync.ts';

export interface Lane { who: string; files: { peaks: ArrayLike<number>; line: Line }[] }
/** `who` is a number of the people, -1 for nobody yet. `both`: several talk at once. */
export interface Turn { who: number; a: number; b: number; both?: boolean }
export interface Talk {
  people: string[]; from: number; to: number;
  turns: Turn[]; // one after the other, without holes
  pauses: Stretch[]; // nobody talks, 0.2 s or longer
  claps: number[];
  loud: Uint8Array; // everybody together, as loud as each other, 50 a second from `from`
  sure: number; // 0 to 1: whether the sound tells who talks
  known?: Known;
}
/** What was learned from a long stretch about how loud everybody is in every microphone. With it, a few seconds can be judged. */
export interface Known { floors: number[]; tops: number[][]; at: number[][]; gap: number[][]; clear: number[][] /* how sure for each pair */; sure: number }

/** One device's readings on the common clock. */
const laid = (l: Lane, from: number, n: number): Uint8Array => {
  const o = new Uint8Array(n);
  for (const f of l.files) { const a = Math.max(0, Math.ceil((f.line.at - from) * RATE)), b = Math.min(n, Math.floor((f.line.at - from + (f.peaks.length / RATE) * f.line.k) * RATE)); for (let i = a; i < b; i++) o[i] = Math.max(o[i], f.peaks[Math.min(f.peaks.length - 1, Math.round(((i / RATE + from - f.line.at) / f.line.k) * RATE))]); }
  return o;
};
const share = (v: ArrayLike<number>, p: number, use?: (i: number) => boolean) => { const h = new Uint32Array(256); let n = 0; for (let i = 0; i < v.length; i++) if (!use || use(i)) { h[v[i]]++; n++; } let c = 0, k = 0; for (; k < 255; k++) if ((c += h[k]) >= n * p) break; return k; };

const HOP = 5; // who talks is asked ten times a second
/** Loudness in decibels, a third of a second at a time. */
const levels = (v: Uint8Array, floor: number): Float32Array => {
  const n = Math.floor(v.length / HOP), o = new Float32Array(n), q = new Float32Array(n); for (let i = 0; i < n; i++) { let s = 0; for (let k = 0; k < HOP; k++) { const x = Math.max(0, v[i * HOP + k] - floor); s += x * x; } q[i] = s / HOP; }
  for (let i = 0; i < n; i++) o[i] = 10 * Math.log10(((q[i - 1] ?? q[i]) + q[i] + (q[i + 1] ?? q[i])) / 3 + 0.3); return o;
};
/** The two heights around which values gather, and the middle between them. `apart`: how clearly they are two; a single heap gives about 2.3. */
const twoHeaps = (d: Float32Array, use: Uint8Array) => {
  const s = d.filter((_, i) => use[i]).sort(); let lo = s[Math.floor(s.length * 0.05)] ?? 0, hi = s[Math.floor(s.length * 0.95)] ?? 0; const least = lo - (hi - lo) / 2, most = hi + (hi - lo) / 2; // a clap or a knock is no heap
  for (let r = 0; r < 12; r++) { const m = (lo + hi) / 2; let a = 0, an = 0, b = 0, bn = 0; for (let i = 0; i < d.length; i++) if (use[i] && d[i] >= least && d[i] <= most) { if (d[i] < m) { a += d[i]; an++; } else { b += d[i]; bn++; } } lo = an ? a / an : lo; hi = bn ? b / bn : hi; }
  const m = (lo + hi) / 2; let v = 0, c = 0; for (let i = 0; i < d.length; i++) if (use[i] && d[i] >= least && d[i] <= most) { v += (d[i] - (d[i] < m ? lo : hi)) ** 2; c++; }
  return { at: m, gap: hi - lo, apart: (hi - lo) / (Math.sqrt(v / Math.max(1, c)) + 0.05) };
};

/** Whose microphone is the loudest one at each moment, after everybody's own voice was made equally loud. */
const whoseMic = (L: Float32Array[], live: Uint8Array): Int8Array => {
  const o = new Int8Array(live.length).fill(-1), g = L.map(() => 0);
  for (let r = 0; r < 4; r++) {
    const s = L.map(() => [0, 0]); for (let i = 0; i < o.length; i++) { if (!live[i]) continue; let w = 0; for (let k = 1; k < L.length; k++) if (L[k][i] - g[k] > L[w][i] - g[w]) w = k; o[i] = w; s[w][0] += L[w][i]; s[w][1]++; }
    const known = s.filter((x) => x[1] > 30), usual = known.reduce((q, x) => q + x[0] / x[1], 0) / Math.max(1, known.length); s.forEach((x, w) => { g[w] = x[1] > 30 ? x[0] / x[1] : usual; });
  }
  return o;
};

/** Listens to the lanes: one for each person, best their own microphone, otherwise the camera in front of them. `extra` lanes are only heard for pauses. */
export const talkOf = (lanes: Lane[], from: number, to: number, extra: Lane[] = [], known?: Known, near = false /* every lane is that person's own microphone, and somebody may not have spoken yet */, first?: (a: number, b: number, t: number) => number /* who hears it before whom, 1 to -1, in place of loudness */): Talk => {
  const n = Math.max(1, Math.floor((to - from) * RATE)), vs = lanes.map((l) => laid(l, from, n)), P = lanes.length, floors = known?.floors ?? vs.map((v) => share(v, 0.1)), L = vs.map((v, w) => levels(v, floors[w])), m = L[0]?.length ?? 0;
  // When anybody talks: well over the quiet of at least one device.
  const live = new Uint8Array(m), tops = known?.tops ?? L.map((l) => { const s = Float32Array.from(l).sort(); return [s[Math.floor(m * 0.1)], s[Math.floor(m * 0.95)]]; });
  for (let i = 0; i < m; i++) for (let w = 0; w < P; w++) if (L[w][i] > tops[w][0] + Math.max(5, (tops[w][1] - tops[w][0]) * 0.4)) live[i] = 1;
  const top = near && !known ? whoseMic(L, live) : null;
  const at: number[][] = known?.at ?? [], gap: number[][] = known?.gap ?? [], pair: number[][] = known?.clear ?? lanes.map(() => []); let sure = known?.sure ?? (P > 1 ? 1 : 0);
  for (let a = 0; a < P && !known; a++) { at.push([]); gap.push([]); for (let b = 0; b < P; b++) { if (b === a) { at[a].push(0); gap[a].push(1); continue; } if (b < a) { at[a].push(-at[b][a]); gap[a].push(gap[b][a]); continue; } const d = new Float32Array(m); for (let i = 0; i < m; i++) d[i] = L[a][i] - L[b][i]; const h = twoHeaps(d, top ? live.map((v, i) => (v && (top[i] === a || top[i] === b) ? 1 : 0)) : live); at[a].push(h.at); gap[a].push(h.gap); pair[a][b] = pair[b][a] = h.gap < 1.5 ? 0 : Math.max(0, Math.min(1, (h.apart - 2.4) / 1.2)); sure = Math.min(sure, pair[a][b]); } }
  // The likeliest way through: staying with one person is free, changing costs as much as 0.8 s of clear voice, so a listener's "mm" is no turn.
  const cost = 8, score = new Float32Array(Math.max(1, P)), back = new Int8Array(m * Math.max(1, P)), who = new Int8Array(m);
  for (let i = 0; i < m && P > 1; i++) {
    let top = 0; for (let w = 1; w < P; w++) if (score[w] > score[top]) top = w;
    const best = score[top];
    for (let w = 0; w < P; w++) {
      let e = 0; if (live[i]) { e = 1; for (let b = 0; b < P; b++) if (b !== w) e = Math.min(e, first ? first(w, b, from + ((i + 0.5) * HOP) / RATE) : (L[w][i] - L[b][i] - at[w][b]) / Math.max(1, gap[w][b] / 2)); e = Math.max(-1, e); }
      const stay = score[w] >= best - cost; back[i * P + w] = stay ? w : top; score[w] = (stay ? score[w] : best - cost) + e;
    }
    for (let w = 0; w < P; w++) score[w] -= best;
  }
  if (P > 1) { let w = 0; for (let k = 1; k < P; k++) if (score[k] > score[w]) w = k; for (let i = m - 1; i >= 0; i--) { who[i] = w; w = back[i * P + w]; } }
  // Several at once: each as loud as when speaking alone, for a second and a half. Only microphones that hear the others softly can tell.
  const own = L.map((l, w) => { const s: number[] = []; for (let i = 0; i < m; i += 3) if (live[i] && who[i] === w) s.push(l[i]); s.sort((a, b) => a - b); return s.length > 20 ? s[Math.floor(s.length * 0.4)] : Infinity; });
  const many = new Uint8Array(m); const clear = Math.min(...gap.flatMap((g, a) => g.filter((_, b) => b !== a))); if (P > 1 && clear > 14 && !first) { const W = 15; for (let i = 0; i + W <= m; i += 2) { let k = 0; for (let w = 0; w < P; w++) { let c = 0; for (let j = i; j < i + W; j++) if (L[w][j] > own[w] - 4) c++; if (c >= W * 0.65) k++; } if (k > 1) many.fill(1, i, i + W); } }
  const turns: Turn[] = []; for (let i = 0; i < m; i++) { const l = turns.at(-1), both = !!many[i]; if (l && l.who === who[i] && !!l.both === both) l.b = from + ((i + 1) * HOP) / RATE; else turns.push({ who: P ? who[i] : -1, a: from + (i * HOP) / RATE, b: from + ((i + 1) * HOP) / RATE, ...(both ? { both } : {}) }); }
  if (turns.length) turns[turns.length - 1].b = to;
  // Everybody equally loud on one track; the pauses are found there with the same rules as "cut the silent parts".
  const all = [...vs, ...extra.map((l) => laid(l, from, n))], gain = all.map((v, w) => 170 / Math.max(6, share(v, 0.9, w < P && P > 1 ? (i) => { const k = Math.min(m - 1, Math.floor(i / HOP)); return !!live[k] && who[k] === w; } : undefined))), loud = new Uint8Array(n);
  all.forEach((v, w) => { const floor = share(v, 0.1); for (let i = 0; i < n; i++) { const x = Math.max(0, v[i] - floor) * gain[w]; if (x > loud[i]) loud[i] = Math.min(255, x); } });
  const pauses: Stretch[] = [], D = n / RATE, S = 120;
  for (let t = 0; t < D; t += S) {
    const e = Math.min(D, t + S), lv = quietLevel(loud, Math.max(0, t - S / 2), Math.min(D, e + S / 2));
    for (const [a, b] of quiet(loud, t, e, lv, 0.2)) { const l = pauses.at(-1); if (l && from + a - l[1] < 0.05) l[1] = from + b; else pauses.push([from + a, from + b]); }
  }
  // Claps: far louder than any voice in most devices, and gone at once.
  const claps: number[] = [], loudest = all.map((v) => share(v, 0.985));
  for (let i = 2; i < n - 8; i++) { let k = 0; for (let w = 0; w < all.length; w++) if (all[w][i] > Math.max(90, loudest[w] * 1.35) && all[w][i + 6] < all[w][i] * 0.3 && all[w][i - 2] < all[w][i] * 0.4) k++; if (k > all.length / 2) { claps.push(from + i / RATE); i += 10; } }
  return { people: lanes.map((l) => l.who), from, to, turns, pauses: pauses.filter(([a, b]) => b - a >= 0.2), claps, loud, sure, known: known ?? { floors, tops, at, gap, clear: pair, sure } };
};
export const whoAt = (k: Talk, t: number): Turn | undefined => { let lo = 0, hi = k.turns.length; while (lo < hi) { const m = (lo + hi) >> 1; if (k.turns[m].a <= t) lo = m + 1; else hi = m; } return k.turns[lo - 1]; };

/** Seconds of pause in [a, b], quick to ask. */
export const still = (k: Talk) => {
  const ends: number[] = [], sum: number[] = []; let s = 0; for (const [a, b] of k.pauses) { ends.push(b); sum.push(s); s += b - a; }
  const upTo = (t: number) => { let lo = 0, hi = ends.length; while (lo < hi) { const m = (lo + hi) >> 1; if (ends[m] <= t) lo = m + 1; else hi = m; } return lo < ends.length ? sum[lo] + Math.max(0, t - k.pauses[lo][0]) : s; };
  return (a: number, b: number) => upTo(b) - upTo(a);
};

const HELLO = /\b(welcome|hello|hi everyone|good (morning|evening|afternoon)|namaste|namaskara)\b|ನಮಸ್ಕಾರ|ಸ್ವಾಗತ|नमस्ते|नमस्कार|स्वागत|வணக்கம்|నమస్కారం|నమస్తే|സ്വാഗതം|നമസ്കാരം/i;
/**
 * Where the talk begins and ends. Chatter, sound checks and claps have long holes and are said away from the microphone;
 * a talk has few holes and is as loud as the middle of the recording. Every moment counts for or against it, and the
 * place is taken from which on (seen from the edge) the talk outweighs most. A long pause, a clap or a greeting help.
 */
export const bounds = (k: Talk, said?: { a: number; text: string }[]): [number, number] => {
  const len = k.to - k.from, S = 5, n = Math.floor(k.loud.length / S), quietIn = still(k), v = new Float32Array(n), on = new Uint8Array(n);
  for (let i = 0; i < n; i++) { let x = 0; for (let q = 0; q < S; q++) x += k.loud[i * S + q]; v[i] = x / S; const t = k.from + (i * S) / RATE; on[i] = quietIn(t, t + S / RATE) < 0.05 ? 1 : 0; }
  let u = 0, c = 0; for (let i = Math.floor(n * 0.25); i < n * 0.75; i++) if (on[i]) { u += v[i]; c++; } const usual = u / Math.max(1, c) || 1;
  // Loudness of about three seconds around, so single words do not count.
  const near = new Float32Array(n); { let x = 0, m = 0, a = 0, b = 0; for (let i = 0; i < n; i++) { while (b < Math.min(n, i + 15)) { if (on[b]) { x += v[b]; m++; } b++; } while (a < i - 15) { if (on[a]) { x -= v[a]; m--; } a++; } near[i] = m ? x / m : 0; } }
  // A long hole counts as three seconds at most: a talk has a break now and then.
  const sum = new Float64Array(n + 1); for (let i = 0, hole = 0; i < n; i++) { hole = on[i] ? 0 : hole + S / RATE; sum[i + 1] = sum[i] + (S / RATE) * (on[i] ? 0.55 + Math.max(-0.8, Math.min(0.4, (near[i] / usual - 0.78) * 2)) : hole > 3 ? 0 : -1.2); }
  const upTo = (t: number) => sum[Math.max(0, Math.min(n, Math.round(((t - k.from) * RATE) / S)))], reach = Math.min(len * 0.45, 1800);
  const pick = (dir: 1 | -1) => {
    const edge = dir > 0 ? k.from : k.to; let best = edge, top = 0;
    for (const [a, b] of k.pauses) {
      const t = dir > 0 ? b : a, gap = b - a; if (Math.abs(t - edge) > reach || gap < 0.5 || k.claps.some((x) => Math.abs(x - t) < 0.3)) continue;
      const clap = k.claps.some((x) => (t - x) * dir > 0 && Math.abs(t - x) < 25) ? 4 : 0, hello = dir > 0 && said?.some((s) => Math.abs(s.a - t) < 2.5 && HELLO.test(s.text)) ? 15 : 0;
      const w = (upTo(edge) - upTo(t)) * dir + 0.7 * Math.min(3, gap) + clap + hello; if (w > top) { top = w; best = t; }
    }
    return best;
  };
  const a = pick(1), b = pick(-1); return b - a > len * 0.2 ? [a, b] : [k.from, k.to];
};
