// Voice and background of a clip apart: finds the voice once, keeps it with the project, and sets how loud each of the two is.
import { type Clip, assetOf, findClip } from '../../core/model.ts';
import { splitParts } from '../../core/ops.ts';
import type { FromVoice, ToVoice } from '../../ai/voice/protocol.ts';
import { type Finder, PIECE, SMALL, type Sides, findVoice, stretches } from '../../ai/voice/run.ts';
import { packVoice, voiceFiles } from '../../engine/parts.ts';
import { askNewer } from '../newer.ts';
import { isPhone } from '../phone.ts';
import { appBase } from '../player.ts';
import { addExtra, edit, get, player, settle, toast } from '../store.ts';
import { endWork, showWork } from '../work.tsx';

const RATE = 48000, MORE = 2, SAY = 'Separating voice and background'; // seconds beyond the ends of the clip, so that a longer end needs no second run
export const hasSound = (c: Clip) => (c.kind === 'audio' || c.kind === 'video') && !c.still && (c.kind === 'audio' || !!assetOf(get().project, c)?.hasAudio);
/** Whether all of what a clip plays was listened to. */
export const heardAll = (c: Clip) => { const f = c.parts && voiceFiles.get(c.parts.id); return !!f && f.covers(c); };

// ---------- finding ----------
/** What was found in this visit, by file, also when no clip uses it at the moment. */
const found = new Map<string, string[]>();
const known = (c: Clip): string | null => { const p = get().project, ids = [...p.tracks.flatMap((t) => t.clips.flatMap((d) => (d.assetId === c.assetId && d.parts ? [d.parts.id] : []))), ...(found.get(c.assetId!) ?? [])]; return ids.find((id) => p.files.some((x) => x.id === id) && voiceFiles.get(id)?.covers(c)) ?? null; };
let halt: ((e: Error) => void) | null = null;
export const stopParting = () => halt?.(new Error('cancelled'));
const lane = (all: Worker[], fail: (e: Error) => void): Promise<Finder> => {
  const w = new Worker(new URL('../../ai/voice/worker.ts', import.meta.url), { type: 'module' }); all.push(w); let ok: ((m: FromVoice) => void) | null = null;
  const ask = (m: ToVoice, tr: Transferable[] = []) => new Promise<Extract<FromVoice, { type: 'voice' }>>((y) => { ok = y as (m: FromVoice) => void; w.postMessage(m, tr); });
  w.onmessage = (e: MessageEvent<FromVoice>) => { if (e.data.type === 'failed') fail(new Error(e.data.message)); else ok?.(e.data); }; w.onerror = (e) => { console.warn('voice', e.message); void askNewer(); fail(new Error('stopped')); };
  return ask({ type: 'begin', base: appBase() }).then(() => ({ feed: ({ l, r }) => ask({ type: 'sound', l, r }, [l.buffer, r.buffer]), end: () => ask({ type: 'end' }) }));
};
const find = async (c: Clip): Promise<string | null> => {
  const a = assetOf(get().project, c); if (!a) return null; if (halt) { toast('One thing at a time. Wait for the other job or stop it.'); return null; }
  const home = get().project.id, begun = performance.now(), all: Worker[] = []; let no!: (e: Error) => void; const stopped = new Promise<never>((_, n) => { no = n; }); stopped.catch(() => {}); halt = no; player.pause(); player.tight('voice', true);
  const box = (at: number) => showWork({ id: 'voice', say: SAY, at, stop: stopParting, hide: true }); box(0);
  try {
    const from = Math.max(0, c.in - MORE), to = Math.min(a.duration + 0.1, c.in + c.span + MORE), n = Math.round((to - from) * RATE), cores = navigator.hardwareConcurrency || 2, many = stretches(n, player.device?.tier === 'low' ? 1 : isPhone() ? Math.min(2, cores - 1) : Math.min(3, cores - 1)).length;
    const run = async () => {
      const lanes = await Promise.all(Array.from({ length: many }, () => lane(all, no))), got = lanes.map((): { l: Blob[]; r: Blob[] } => ({ l: [], r: [] })); let two = false; const box1 = (x: Int16Array<ArrayBuffer>) => new Blob([x]);
      const keep = (k: number, s: Sides<Int16Array<ArrayBuffer>>, first = false) => { if (!two) for (let i = 0; i < s.l.length; i += 3) if (Math.abs(s.l[i] - s.r[i]) > 2) { two = true; break; } if (first) { got[k].l.unshift(box1(s.l)); got[k].r.unshift(box1(s.r)); } else { got[k].l.push(box1(s.l)); got[k].r.push(box1(s.r)); } };
      const joins = await findVoice(n, lanes, async (at, m) => { const s = await player.sides(a.id, from + at / RATE, m); if (!s) throw new Error('no sound'); return s; }, keep, (part) => { if (halt === no) box(part); }, player.device?.tier === 'low' ? SMALL : PIECE);
      joins.forEach((s, k) => { if (s) keep(k, s, true); }); return packVoice(from, n, got.flatMap((g) => g.l), two ? got.flatMap((g) => g.r) : null);
    };
    const file = await Promise.race([run(), stopped]); if (get().project.id !== home) return null; console.info(`voice: ${((performance.now() - begun) / 1000).toFixed(1)} s for ${(to - from).toFixed(1)} s, ${many} at once`);
    const x = await addExtra('voice', new File([file], `Voice of ${a.name}`)); if (!x) return null; found.set(a.id, [...(found.get(a.id) ?? []), x.id]); return x.id;
  } catch (e) { const m = (e as Error).message; if (m !== 'cancelled') { console.warn('voice', e); toast(/memory|allocat/i.test(m) ? 'This device ran out of memory. Close other apps and tabs, then try again.' : m === 'no sound' ? 'This sound could not be read.' : 'That did not work. Please try again.', { bad: true }); } return null; } finally { for (const w of all) w.terminate(); if (halt === no) halt = null; player.tight('voice', false); endWork('voice'); }
};

// ---------- setting ----------
/** Sets how loud voice and background of the chosen clips are, or puts the sound back as it was filmed. True when all of it was done. */
export const setParts = async (ids: string[], v: { voice?: number; back?: number } | null, merge = ''): Promise<boolean> => {
  for (const id of ids) {
    let c = findClip(get().project, id)?.clip; if (!c || !hasSound(c)) continue; let file = c.parts?.id ?? '';
    if (v && !heardAll(c)) { const got = known(c) ?? (await find(c)); if (!got) return false; file = got; c = findClip(get().project, id)?.clip; if (!c) continue; }
    edit((p) => { const q = findClip(p, id)?.clip; if (!q) return false; if (!v) delete q.parts; else { q.parts = { id: file, voice: v.voice ?? q.parts?.voice ?? 1, back: v.back ?? q.parts?.back ?? 0 }; delete q.clean; /* the noise is in the background now */ } return undefined; }, merge && `${merge}:${ids.join()}`);
  }
  if (!merge) settle(); return true;
};
/** Two clips instead of one: the voice stays, the background gets a sound clip of its own, to turn down, move or delete. */
export const twoClips = async (id: string) => { const c = findClip(get().project, id)?.clip; if (!c || (!heardAll(c) && !(await setParts([id], { voice: 1, back: 0 })))) return; edit((p) => (splitParts(p, id) ? undefined : false)); settle(); toast('The background is a sound clip of its own now.'); };
