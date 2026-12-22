// Several clips handled as one. A group is only a shared mark on its clips, so every other edit keeps working on them.
import { type Clip, type Project, clipEnd, findClip, mainTrack, uid } from './model.ts';
import { MIN, move, normalize, place, trim } from './ops.ts';

const all = (p: Project) => p.tracks.flatMap((t) => t.clips);
const of = (p: Project, ids: string[]) => ids.map((id) => findClip(p, id)?.clip).filter((c): c is Clip => !!c);

/** The clips of `ids` and everyone grouped with them. The order given stays, so the last one is still the main choice. */
export const withGroups = (p: Project, ids: string[]): string[] => {
  const marks = new Set(of(p, ids).map((c) => c.group).filter(Boolean));
  if (!marks.size) return ids;
  const have = new Set(ids);
  return [...all(p).filter((c) => c.group && marks.has(c.group) && !have.has(c.id)).map((c) => c.id), ...ids];
};
/** The group these clips are, if they are exactly one whole group. */
export const groupOf = (p: Project, ids: string[]): string => {
  const g = findClip(p, ids[0])?.clip.group;
  return g && ids.length > 1 && of(p, ids).every((c) => c.group === g) ? g : '';
};
export const group = (p: Project, ids: string[]) => { const cs = of(p, ids); if (cs.length < 2) return false; const g = uid('g'); for (const c of cs) c.group = g; };
export const ungroup = (p: Project, ids: string[]) => { let n = 0; for (const c of of(p, withGroups(p, ids))) if (c.group) { delete c.group; n++; } return n > 0 ? undefined : false; };
/** Copies stand for themselves: they get group marks of their own. */
export const remark = (cs: Clip[]) => { const to = new Map<string, string>(); for (const c of cs) if (c.group) { let g = to.get(c.group); if (!g) to.set(c.group, (g = uid('g'))); c.group = g; } };

/** Moves clips by the same amount of time. Clips on a main track that closes up have no time of their own and stay. */
export const moveAll = (p: Project, ids: string[], dt: number) => {
  const cs = ids.map((id) => findClip(p, id)).filter((f) => !!f && (f.track.kind !== 'main' || p.gaps)).map((f) => f!.clip);
  dt = Math.max(dt, -Math.min(...cs.map((c) => c.start)));
  if (!dt || !cs.length) return;
  for (const c of cs.sort((a, b) => (dt > 0 ? b.start - a.start : a.start - b.start))) { const t = findClip(p, c.id)!.track; move(p, c.id, c.start + dt, t.kind === 'main' ? 'main' : undefined); }
};

/** Puts main clips at another place in the order, and takes the rest of the group along. */
export const reorder = (p: Project, ids: string[], index: number) => {
  const m = mainTrack(p), held = m.clips.filter((c) => ids.includes(c.id)), was = held[0]?.start ?? 0;
  m.clips = m.clips.filter((c) => !ids.includes(c.id)); m.clips.splice(index, 0, ...held);
  normalize(p);
  if (held.length) moveAll(p, ids, findClip(p, held[0].id)!.clip.start - was);
};

/** Trims the ends of a group as if it were one clip. Returns how far the edge went. */
export const trimAll = (p: Project, ids: string[], edge: 'l' | 'r', d: number): number => {
  const cs = of(p, ids), a = Math.min(...cs.map((c) => c.start)), b = Math.max(...cs.map(clipEnd));
  if (!cs.length) return 0;
  if (edge === 'r') {
    const to = Math.max(b + d, Math.max(...cs.map((c) => c.start)) + MIN);
    // From the back, so clips in a row on the main track do not move while they are measured.
    for (const c of [...cs].sort((x, y) => y.start - x.start)) { const e = clipEnd(c); if (e > to || (to > b && e > b - 0.02)) trim(p, c.id, 'r', to - e); }
    normalize(p);
    return Math.max(...of(p, ids).map(clipEnd)) - b;
  }
  const to = Math.min(a + d, Math.min(...cs.map(clipEnd)) - MIN); let slid = 0;
  const main = new Set(p.gaps ? [] : mainTrack(p).clips.map((c) => c.id));
  for (const c of cs) if (c.start < to || (to < a && c.start < a + 0.02)) { const got = trim(p, c.id, 'l', to - c.start); if (main.has(c.id)) slid += got; }
  // The main track closed the gap by itself. The others keep their place over it.
  if (slid) moveAll(p, ids.filter((id) => !main.has(id)), -slid);
  return slid || Math.min(...of(p, ids).map((c) => c.start)) - a;
};

/** Copies several clips as one block right behind them. Returns the new ids. */
export const duplicateAll = (p: Project, ids: string[]): string[] => {
  const src = ids.map((id) => findClip(p, id)).filter((f) => !!f), out: Clip[] = [];
  if (!src.length) return [];
  const len = Math.max(...src.map((f) => clipEnd(f!.clip))) - Math.min(...src.map((f) => f!.clip.start)), m = mainTrack(p), late: [Clip, string][] = [];
  const mains = src.filter((f) => f!.track.kind === 'main').sort((x, y) => x!.index - y!.index);
  const twin = (c: Clip) => { const n = structuredClone(c); n.id = uid(); n.trans = null; out.push(n); return n; };
  if (mains.length) {
    const last = mains.at(-1)!, end = clipEnd(last.clip), made = mains.map((f) => { const n = twin(f!.clip); n.start += end - mains[0]!.clip.start; return n; });
    m.clips.splice(last.index + 1, 0, ...made);
    const by = end - mains[0]!.clip.start;
    normalize(p);
    // Room was made on the main track; what lies over it is moved by the same length.
    for (const f of src) if (f!.track.kind !== 'main') { const n = twin(f!.clip); n.start += by; late.push([n, f!.track.id]); }
  } else for (const f of src) { const n = twin(f!.clip); n.start += len; late.push([n, f!.track.id]); }
  for (const [n, t] of late) place(p, n, t);
  remark(out);
  return out.map((c) => c.id);
};
