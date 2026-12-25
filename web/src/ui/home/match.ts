// Which of the files somebody chose again stands in for which missing one.
import type { Asset } from '../../core/model.ts';

const bare = (n: string) => n.replace(/\.\w{2,5}$/, '').toLowerCase(), far = (a: Asset, b: Asset) => Math.abs(a.duration - b.duration);
/**
 * How well a file stands in for a missing one: 0 is the very same, null is another one. A phone hands a video out under another name
 * and size than last time, and a few pictures longer or shorter, so kind, length and shape count where those do not fit.
 */
export const fitOf = (a: Asset, f: { name: string; size: number }, b: Asset | null): number | null => {
  if (f.size === a.size) return f.name === a.name ? 0 : 0.01; if (!b || a.kind !== b.kind) return null;
  const long = far(a, b), same = bare(f.name) === bare(a.name), shape = a.kind === 'audio' ? 0 : Math.abs(Math.log((a.width / a.height) * (b.height / b.width))); if (shape > 0.03 && !(same && long < 0.2)) return null;
  return a.kind === 'image' ? (same ? 0.02 : a.width === b.width ? 0.1 : 0.3) : long <= Math.max(0.35, a.duration * 0.012) ? 0.02 + long + (same ? 0 : 0.05) : null;
};
/** Which file goes with which missing one: the best pairs first. A file serves twice only for one that was in the project twice. */
export const pairUp = <F extends { name: string; size: number }>(gone: Asset[], files: { f: F; b: Asset | null }[]) => {
  const all = gone.flatMap((a) => files.flatMap((x) => { const n = fitOf(a, x.f, x.b); return n === null ? [] : [{ a, x, n }]; })).sort((p, q) => p.n - q.n), out = new Map<Asset, { f: F; b: Asset | null }>(), used = new Map<F, Asset>();
  for (const { a, x } of all) { if (out.has(a)) continue; const was = used.get(x.f); if (was && !(was.size === a.size && was.duration === a.duration)) continue; out.set(a, x); if (!was) used.set(x.f, a); }
  return out;
};
