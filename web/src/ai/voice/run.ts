// A long sound in several stretches at once, each found by a worker of its own that first listens to a few seconds before its
// place. Where two meet, one runs into the other. Without the workers themselves, so that it can be tested.
import { HOP, RATE } from './part.ts';

export type Sides<T> = { l: T; r: T };
export interface Finder { feed(s: Sides<Float32Array>): Promise<Sides<Int16Array<ArrayBuffer>>>; end(): Promise<Sides<Int16Array<ArrayBuffer>>> }
export const PIECE = RATE, SMALL = RATE / 2, WARM = 3 * RATE, JOIN = HOP * 2; // samples: at a time, and where memory is short (58 MB for a worker instead of 83), listened to beforehand, over which two stretches meet
/** Where each stretch begins. Never shorter than twice what has to be heard before it. */
export const stretches = (n: number, most: number): number[] => { const k = Math.max(1, Math.min(most, Math.floor(n / (WARM * 2)))); return Array.from({ length: k }, (_, i) => Math.round((i * n) / k / PIECE) * PIECE); };
/** Finds the voice in n samples; `put` gets it in pieces that say where they belong, `tell` how far it all is. */
export const findVoice = async (n: number, finders: Finder[], read: (at: number, n: number) => Promise<Sides<Float32Array>>, put: (stretch: number, s: Sides<Int16Array<ArrayBuffer>>) => void, tell: (part: number) => void, piece = PIECE) => {
  const starts = stretches(n, finders.length), work = (k: number) => [Math.max(0, starts[k] - (k ? WARM : 0)), Math.min(n, (starts[k + 1] ?? n) + (k + 1 < starts.length ? JOIN : 0))] as const, all = starts.reduce((s, _, k) => s + work(k)[1] - work(k)[0], 0); let done = 0;
  const heads: Sides<Int16Array>[] = [], tails: Sides<Int16Array>[] = [];
  await Promise.all(starts.map(async (from, k) => {
    const f = finders[k], [a, b] = work(k), to = starts[k + 1] ?? n; let out = a, i = a; const cut = (x: Int16Array, p: number, q: number) => x.slice(Math.max(0, p - out), Math.max(0, q - out)) as Int16Array<ArrayBuffer>;
    const take = (s: Sides<Int16Array<ArrayBuffer>>) => {
      const e = Math.min(b, out + s.l.length); if (k) { const h = (heads[k] ??= { l: new Int16Array(JOIN), r: new Int16Array(JOIN) }), p = Math.max(from, out), q = Math.min(from + JOIN, e); if (q > p) { h.l.set(cut(s.l, p, q), p - from); h.r.set(cut(s.r, p, q), p - from); } }
      if (k + 1 < starts.length) { const t = (tails[k] ??= { l: new Int16Array(JOIN), r: new Int16Array(JOIN) }), p = Math.max(to, out), q = Math.min(to + JOIN, e); if (q > p) { t.l.set(cut(s.l, p, q), p - to); t.r.set(cut(s.r, p, q), p - to); } }
      const p = Math.max(from + (k ? JOIN : 0), out), q = Math.min(to, e); if (q > p) put(k, { l: cut(s.l, p, q), r: cut(s.r, p, q) }); out = e;
    };
    let next: Promise<Sides<Float32Array>> | null = read(i, Math.min(piece, b - i));
    while (next) {
      const s: Sides<Float32Array> = await next, m = Math.min(piece, b - i); i += m; next = i < b ? read(i, Math.min(piece, b - i)) : null; next?.catch(() => {});
      if (m % HOP) { const up = Math.ceil(m / HOP) * HOP, l = new Float32Array(up), r = new Float32Array(up); l.set(s.l); r.set(s.r); s.l = l; s.r = r; } take(await f.feed(s)); tell((done += m) / all);
    }
    take(await f.end());
  }));
  return starts.map((_, k) => { if (!k) return null; const o: Sides<Int16Array<ArrayBuffer>> = { l: new Int16Array(JOIN), r: new Int16Array(JOIN) }; for (const s of ['l', 'r'] as const) for (let i = 0; i < JOIN; i++) { const g = (i + 0.5) / JOIN; o[s][i] = Math.round(tails[k - 1][s][i] * (1 - g) + heads[k][s][i] * g); } return o; });
};
