// Auto motion graphics: reads the spoken words, chooses the moments that matter and lays titles, pictures and small clips over them.
// What comes out are ordinary layers, marked `made`, so they can be changed one by one, made again or taken out together.
import { type Asset, type Clip, type Project, clamp, clipEnd, findClip, mainTrack, newTrack, sourceTime, uid } from '../../core/model.ts';
import { onCanvas } from '../../core/follow.ts';
import { findsIn } from '../../core/motion/read.ts';
import { type Amount, type Room, type Shot, choose } from '../../core/motion/plan.ts';
import { type Box, COLOURS, type Layer, type Stage, build } from '../../core/motion/scenes.ts';
import { remove, split } from '../../core/ops.ts';
import { saidIn } from '../../core/transcript.ts';
import type { Head } from '../../engine/heads.ts';
import { layoutText } from '../../engine/text.ts';
import { edit, get, importFiles, player, settle } from '../store.ts';
import { endWork, showWork } from '../work.tsx';
import { capsOf } from '../panels/inspect/captions.ts';
import { generate, stopSpeech, talking, wholeNow } from '../panels/inspect/speech.ts';
import { draw, stock } from './art.ts';

export type { Amount };
export const madeIn = (p: Project): Clip[] => p.tracks.flatMap((t) => t.clips.filter((c) => c.made === 'motion'));
const ID = 'motion', nameOf = (n: string, p: Project) => `${n.replace(/[:#]/g, ' ').replace(/ +/g, ' ')}${n.startsWith('ground') ? ` ${p.width}x${p.height}` : ''}.webp`;
class Stopped extends Error {}

/** One part of the picture's own clip, with its moves, in place. */
const partOf = (c: Clip, a: number, b: number): Clip | null => {
  const t = newTrack('overlay'); t.clips = [structuredClone(c)]; const p = { ...get().project, tracks: [t] }; let id = c.id; if (a > c.start + 0.03) { const n = split(p, id, a); if (!n) return null; id = n; } if (b < clipEnd(c) - 0.03) split(p, id, b); const x = findClip(p, id)?.clip; return x ? structuredClone(x) : null;
};
/** Where the speaker's head is on the canvas, at moments along the timeline. */
const lookForHeads = async (p: Project, near: number[], on: (v: number) => void): Promise<{ t: number; box: Box | null }[]> => {
  const out: { t: number; box: Box | null }[] = [], clips = mainTrack(p).clips.filter((c) => c.kind === 'video' && c.assetId && !c.off), step = Math.max(0.5, near.length / 90), jobs = new Map<string, { t: number; s: number; c: Clip }[]>();
  for (const c of clips) for (let t = c.start + 0.05; t < clipEnd(c); t += step) if (near.some((n) => t > n - 0.6 && t < n + 4.6)) jobs.set(c.assetId!, [...(jobs.get(c.assetId!) ?? []), { t, s: sourceTime(c, t), c }]);
  const all = [...jobs.values()].reduce((n, l) => n + l.length, 0); let done = 0;
  for (const [id, l] of jobs) {
    const a = p.assets.find((x) => x.id === id)!, job = player.remote.call<(Head | null)[] | null>('heads', [id, l.map((x) => x.s)], ((v: number) => on((done + v * l.length) / all)) as never); halt = () => void player.remote.call('cancel', [job.id]); const hs = await job; halt = null; if (stopping) throw new Stopped();
    l.forEach((x, i) => { const h = hs?.[i], q = h && onCanvas(p, x.c, [h.x * a.width, h.y * a.height, h.w * a.width, h.h * a.height, 0], x.t); out.push({ t: x.t, box: q ? { x: q[0], y: q[1], w: q[2], h: q[3] } : null }); }); done += l.length;
  }
  return out.sort((x, y) => x.t - y.t);
};
let halt: (() => void) | null = null, stopping = false, running = false;
export interface Options { lang: string; amount: Amount; look: string }
export interface Outcome { made: number; captions: number; kinds: Shot[] }

/** Everything in one go. The layers arrive as one step to undo; captions, where there were none, are a step of their own before it. */
export const addMotion = async (o: Options): Promise<Outcome | null> => {
  if (running) return null; running = true; stopping = false; player.pause(); let captions = 0;
  const say = (text: string, at: number | null, live?: () => number) => showWork({ id: ID, say: text, at, live, stop: () => { stopping = true; stopSpeech(); halt?.(); } }), step = () => { if (stopping) throw new Stopped(); };
  try {
    if (!saidIn(capsOf(get().project)).length) {
      if (!talking(get().project, 'main', []).length) throw new Error('Add a video of somebody talking first.');
      say('Listening to the words', 0, () => wholeNow() * 0.7); const r = await generate({ lang: o.lang, scope: 'main', replace: true }); step(); captions = r.made; if (!r.made) throw new Error('No words were heard. Check that the right language is chosen.');
    }
    const from = captions ? 0.7 : 0; say('Choosing the moments', from); await document.fonts?.ready; const had = await stock(); step();
    const p = structuredClone(get().project); remove(p, madeIn(p).map((c) => c.id)); const look = COLOURS.find((x) => x.id === o.look) ?? COLOURS[0], main = mainTrack(p), caps = capsOf(p);
    const finds = findsIn(saidIn(caps)).map((f) => ({ ...f, pics: f.pics.filter((x) => had.has(`thing:${x.id}`) || had.has(`place:${x.id}`)) })).filter((f) => f.pics.length || !['thing', 'around'].includes(f.kind));
    if (!finds.length) throw new Error('Too little is said here for motion graphics. Try a longer video.');
    const heads = await lookForHeads(p, finds.map((f) => f.at), (v) => say('Looking where you are in the picture', from + v * (1 - from) * 0.6)); step();
    const rooms: Room[] = main.clips.filter((c) => !c.off).map((c) => ({ from: c.start + (c.trans ? c.trans.dur : 0), to: clipEnd(c) })), weak = player.device?.tier === 'low';
    const near = (a: number, b: number) => { const l = heads.filter((h) => h.t > a - 0.55 && h.t < b + 0.55); return l.length ? l : heads.filter((h) => h.t > a - 1.6 && h.t < b + 1.6); };
    const stage = (a0: number, turn: number): Stage => ({
      W: p.width, H: p.height, look, turn, captions: caps.some((c) => c.y > 0.1 && c.start < a0 + 3 && clipEnd(c) > a0),
      head: (a, b) => { const l = near(a, b).flatMap((h) => (h.box ? [h.box] : [])); if (!l.length) return null; const x0 = Math.min(...l.map((q) => q.x - q.w / 2)), x1 = Math.max(...l.map((q) => q.x + q.w / 2)), y0 = Math.min(...l.map((q) => q.y - q.h / 2)), y1 = Math.max(...l.map((q) => q.y + q.h / 2)); return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 }; },
      person: (a, b) => {
        const l = near(a, b), c = main.clips.find((x) => a >= x.start - 1e-3 && b <= clipEnd(x) + 1e-3); if (weak || !c || c.kind !== 'video' || c.cutout || !l.length || l.some((h) => !h.box)) return null; const q = partOf(c, a, b); if (!q) return null;
        q.id = uid(); q.trans = null; q.muted = true; q.cutout = true; q.quickCut = true; q.animIn = q.animOut = q.animLoop = ''; delete q.matte; delete q.cutMarks; delete q.group; return q;
      },
      size: (t) => { const L = layoutText(t, p.width); return { w: L.w, h: L.h }; },
    });
    const layers = (x: Shot, turn: number): Layer[] | null => { try { return build(x.scene, stage(x.a, turn), x.find, x.a, x.b); } catch (e) { console.error('scene', x.scene, e); return null; } };
    const has = (l: Layer[]) => l.every(({ clip: c }) => !c.assetId || !/^(thing|place):/.test(c.assetId) || had.has(c.assetId));
    const shots = choose(finds, rooms, o.amount, (x) => { const l = layers(x, 0); return !!l && has(l); }); if (!shots.length) throw new Error('No good place was found for motion graphics in this video.');
    const drawn = shots.flatMap((x, i) => { const l = layers(x, i); return l && has(l) ? [{ x, l }] : []; }), names = [...new Set(drawn.flatMap((d) => d.l.flatMap(({ clip: c }) => (c.assetId && /^(thing|place|ground|burst):/.test(c.assetId) ? [c.assetId] : []))))], files = new Map<string, Asset>();
    for (const [i, n] of names.entries()) {
      say('Drawing the pictures', from + (1 - from) * (0.6 + 0.4 * (i / names.length))); const name = nameOf(n, p), have = get().project.assets.find((a) => a.builtin && a.name === name && player.blobs.has(a.id)) ?? (await importFiles([{ blob: await draw(n, p.width, p.height), name, builtin: true }]))[0]; step(); if (have) files.set(n, have);
    }
    edit((q) => { remove(q, madeIn(q).map((c) => c.id)); lay(q, drawn, files); }); settle(); return { made: drawn.length, captions, kinds: shots };
  } catch (e) { if (e instanceof Stopped || (e as Error).message === 'cancelled' || stopping) return null; throw e; } finally { endWork(ID); running = false; halt = null; }
};
/** Puts the layers on tracks of their own, one for each height: over the video, under what the person has put there. */
const lay = (p: Project, drawn: { x: Shot; l: Layer[] }[], files: Map<string, Asset>) => {
  const tracks = new Map<number, ReturnType<typeof newTrack>>();
  for (const { l } of drawn) {
    const group = uid(), clips = l.map(({ slot, clip }) => ({ slot, c: { ...clip, id: uid(), made: 'motion' as const, ...(l.length > 1 ? { group } : {}) } as Clip }));
    if (clips.some(({ c }) => c.assetId && !p.assets.some((a) => a.id === c.assetId) && !files.has(c.assetId))) continue;
    for (const { slot, c } of clips) {
      const f = c.assetId && files.get(c.assetId); if (f) { c.assetId = f.id; if (f.kind === 'video') c.muted = true; } c.dur = Math.max(0.2, c.dur); c.animInDur = Math.min(c.animInDur, c.dur / 2); c.animOutDur = clamp(c.animOutDur, 0, c.dur / 3);
      const text = c.kind === 'text' || c.kind === 'sticker', key = slot + (text ? 0.5 : 0); let t = tracks.get(key); if (!t) { t = newTrack(text ? 'text' : 'overlay'); t.level = Math.round((0.5 + key * 0.04) * 1000) / 1000; tracks.set(key, t); p.tracks.push(t); } t.clips.push(c);
    }
  }
};
export const dropMotion = () => { let n = 0; edit((p) => { const l = madeIn(p); n = l.length; if (!n) return false; remove(p, l.map((c) => c.id)); }); settle(); return n; };
