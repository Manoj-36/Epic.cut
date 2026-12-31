// Chooses which of the found moments get a graphic, which one, and for how long. The rules: a graphic stands on its word, there is
// air between two of them, the same kind never comes twice in a row (only the steps of a list look alike on purpose), and the
// speaker's face is covered for at most a third of the time.
import { THINGS } from './things.ts';
import type { Find } from './read.ts';
import { COVERS, type Scene } from './scenes.ts';

export type Amount = 'few' | 'some' | 'many';
export interface Shot { scene: Scene; find: Find; a: number; b: number }
const AIR: Record<Amount, number> = { few: 4.2, some: 1.7, many: 0.7 }, LEAST: Record<Amount, number> = { few: 0.7, some: 0.45, many: 0.2 }, COVER: Record<Amount, number> = { few: 0.16, some: 0.28, many: 0.36 };
const LONG: Record<Scene, [number, number]> = { title: [1.2, 2.6], number: [1.6, 2.8], step: [1.6, 3.4], ask: [1.3, 2.6], call: [1.4, 2.8], no: [1.3, 2.4], yes: [1.1, 1.8], around: [1.8, 4.4], object: [1.3, 2.2], clip: [1.5, 2.8], paper: [1.3, 2.4] };
const kinds = new Map(THINGS.map((t) => [t.id, t.kind]));
/** What each kind of find can look like, best first. */
const ways = (f: Find): Scene[] => {
  const k = f.pics.length ? kinds.get(f.pics[0].id) ?? 0 : 0;
  switch (f.kind) { case 'thing': return [...(k & 1 ? ['object' as const] : []), ...(k & 2 ? ['clip' as const] : []), ...(k & 1 ? ['around' as const] : [])]; case 'around': return ['around']; case 'words': return ['title', 'paper']; default: return [f.kind]; }
};
export interface Room { from: number; to: number } // a stretch of one clip in which somebody speaks; a graphic does not run over its end
/** `can`: whether a scene can be drawn there at all (somebody to cut out, room beside the face). */
export const choose = (finds: Find[], rooms: Room[], amount: Amount, can: (s: Shot) => boolean = () => true): Shot[] => {
  const total = rooms.reduce((n, r) => n + r.to - r.from, 0), out: Shot[] = [], used = new Map<string, number>(), made = new Map<Scene, number>(), end = rooms.at(-1)?.to ?? 0; let covered = 0;
  const things = finds.filter((f) => f.pics.every((p) => kinds.get(p.id)));
  const time = (f: Find, s: Scene): [number, number] | null => {
    const r = rooms.find((q) => f.at >= q.from - 0.05 && f.at < q.to - 0.5); if (!r) return null; const [least, most] = LONG[s], a = Math.max(r.from, f.at - 0.07), next = Math.max(f.b + 0.15, a + least), b = Math.min(r.to, a + most, next); return b - a >= Math.min(least, 1.1) ? [a, b] : null;
  };
  const free = (a: number, b: number, scene: Scene) => out.every((o) => b + (scene === 'step' && o.scene === 'step' ? 0.05 : AIR[amount]) <= o.a || a >= o.b + (scene === 'step' && o.scene === 'step' ? 0.05 : AIR[amount]));
  const near = (a: number) => { const l = [...out].sort((p, q) => p.a - q.a), i = l.findIndex((o) => o.a > a); return [l[(i < 0 ? l.length : i) - 1], i < 0 ? undefined : l[i]]; };
  const tryIt = (f: Find, w: number): boolean => {
    let best: { shot: Shot; v: number } | null = null;
    for (const [i, scene] of ways(f).entries()) {
      const t = time(f, scene); if (!t) continue; const [a, b] = t; if (!free(a, b, scene)) continue; const [p, n] = near(a);
      if (scene !== 'step' && (p?.scene === scene || n?.scene === scene)) continue; if (COVERS.has(scene) && (covered + b - a > total * COVER[amount] || a < Math.min(1.2, end * 0.1))) continue;
      const v = w - i * 0.05 - (made.get(scene) ?? 0) * 0.09 - (COVERS.has(scene) && ((p && COVERS.has(p.scene)) || (n && COVERS.has(n.scene))) ? 0.08 : 0), shot = { scene, find: f, a, b }; if ((best && v <= best.v) || !can(shot)) continue; best = { shot, v };
    }
    if (!best) return false; out.push(best.shot); made.set(best.shot.scene, (made.get(best.shot.scene) ?? 0) + 1); if (COVERS.has(best.shot.scene)) covered += best.shot.b - best.shot.a; for (const p of f.pics) if (f.kind === 'thing' || f.kind === 'around') used.set(p.id, (used.get(p.id) ?? 0) + 1); return true;
  };
  // The first words get a title when nothing stronger is said there: it is what stops people.
  const start = rooms[0]?.from ?? 0, hook = things.filter((f) => f.at < start + 2.6 && ['words', 'number', 'ask'].includes(f.kind)).sort((a, b) => b.weight - a.weight)[0]; if (hook) tryIt(hook, 1);
  for (const f of [...things].sort((a, b) => b.weight - a.weight || a.at - b.at)) { if (f.weight < LEAST[amount]) break; if ((f.kind === 'thing' || f.kind === 'around') && f.pics.some((p) => (used.get(p.id) ?? 0) > 0)) continue; tryIt(f, f.weight); }
  return out.sort((a, b) => a.a - b.a);
};
