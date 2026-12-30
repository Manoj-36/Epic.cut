// Measures how a clip moves and how its light changes, once, and keeps that with the project. What is made of it (core/steady.ts) is free to change after.
import { type Clip, assetOf, findClip } from '../../core/model.ts';
import { type Steady, type SteadyFile, covers, readSteady, steadyFiles } from '../../core/steady.ts';
import { addExtra, edit, get, player, settle, toast } from '../store.ts';
import { ask, plain, stopWork } from '../space/space.ts';
import { endWork, showWork } from '../work.tsx';
import { footage } from './track.ts';

const reading = new Set<string>();
/** What was measured for a clip, or null while it is read or when there is nothing. */
export const measured = (c: Clip): SteadyFile | null => {
  const id = c.steady?.id; if (!id) return null; const f = steadyFiles.get(id); if (f) return f;
  const b = player.blobs.get(id); if (b && !reading.has(id)) { reading.add(id); void b.text().then((t) => { steadyFiles.set(id, readSteady(t)); }).catch(() => {}).finally(() => reading.delete(id)); }
  return null;
};
/** Another clip of the same footage may have been measured already, over at least as much of it. */
const known = (c: Clip): string | null => { for (const k of get().project.tracks) for (const d of k.clips) { const f = d.assetId === c.assetId && d.steady ? steadyFiles.get(d.steady.id) : undefined; if (f && covers(f, c)) return d.steady!.id; } return null; };
let busy = false;
const measure = async (c: Clip): Promise<string | null> => {
  const a = assetOf(get().project, c); if (!a || busy) return null; const home = get().project.id; busy = true; player.pause(); const box = (at: number) => showWork({ id: 'steady', say: 'Analyzing the video', at, stop: stopWork, hide: true });
  box(0);
  try {
    // A little more than is shown, so that a small change of the ends needs no second look.
    const from = Math.max(0, c.in - 1), to = Math.min(a.duration, c.in + c.span + 1), r = await ask({ type: 'steady', from: footage(a), a: from, b: to, side: player.device?.tier === 'low' ? 480 : 640 }, box);
    if (r.type !== 'steadied' || get().project.id !== home) return null; console.info(`steady: ${(r.ms / 1000).toFixed(1)} s for ${(to - from).toFixed(1)} s`);
    const x = await addExtra('steady', new File([JSON.stringify(r.file)], `Motion of ${a.name}`)); if (!x) return null; steadyFiles.set(x.id, r.file); return x.id;
  } catch (e) { if ((e as Error).message !== 'cancelled') { console.warn('steady', e); toast((e as Error).message === 'busy' ? 'One thing at a time. Wait for the other job or stop it.' : plain(e as Error)); } return null; } finally { busy = false; endWork('steady'); }
};
/** Changes how the chosen clips are held; what is not known of one yet is measured first. */
export const setSteady = async (ids: string[], v: Partial<Pick<Steady, 'level' | 'calm'>>) => {
  for (const id of ids) {
    let c = findClip(get().project, id)?.clip; if (!c || c.kind !== 'video' || c.still) continue; const next = { level: c.steady?.level ?? 0, calm: c.steady?.calm, ...v }, off = !next.level && !next.calm; let file = c.steady?.id ?? '';
    if (!off) { const f = measured(c); if (!f || !covers(f, c)) { const got = known(c) ?? (await measure(c)); if (!got) return; file = got; } c = findClip(get().project, id)?.clip; if (!c) continue; }
    edit((p) => { const q = findClip(p, id)?.clip; if (!q) return false; if (off) delete q.steady; else { q.steady = { id: file, level: next.level as Steady['level'], ...(next.calm ? { calm: next.calm } : {}) }; } return undefined; }, 'steady');
  }
  settle();
};
