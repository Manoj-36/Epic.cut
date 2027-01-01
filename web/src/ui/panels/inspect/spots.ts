// The page's side of captions in changing places: brings the fonts, measures, looks where faces are, and puts it all down as one step.
import { type Project, clipEnd, findClip } from '../../../core/model.ts';
import { type Box, type Measure, type Piece, type SpotLook, SPOT_TONES, SPOT_SETS, dressPieces, faceRoom, gathered, layOut, placeScene, putPieces, roomOf, spokenIn, dice } from '../../../core/spots.ts';
import type { Line } from '../../../core/words.ts';
import { spread, tokens } from '../../../core/words.ts';
import { layoutText } from '../../../engine/text.ts';
import { allFonts } from '../../../engine/fonts.ts';
import { wantFont } from '../../../engine/morefonts.ts';
import { standInsFor } from '../../../engine/standins.ts';
import { ask, idle } from '../../track/track.ts';
import { appBase } from '../../player.ts';
import { edit, get, player, settle } from '../../store.ts';
import { endWork, showWork } from '../../work.tsx';
import { capsOf } from './captions.ts';

export { SPOT_SETS, SPOT_TONES, type SpotLook };
const LAST = 'epic.captions.spots';
/** The fonts and colours chosen the last time. */
export const lastSpots = (): SpotLook => { try { const v = JSON.parse(localStorage.getItem(LAST) ?? '') as SpotLook; if (SPOT_SETS.some((s) => s.id === v.set) && SPOT_TONES.some((t) => t.id === v.tones)) return { set: v.set, tones: v.tones }; } catch { /* none yet, or a private window */ } return { set: 'mixed', tones: 'bright' }; };
export const keepSpots = (v: SpotLook) => { try { localStorage.setItem(LAST, JSON.stringify(v)); } catch { /* private window */ } };

const measure: Measure = (st, W) => { const l = layoutText(st, W); return { w: l.w + st.stroke * st.size * 2, h: l.h, lines: l.lines.length }; };
const rough: Measure = (st) => ({ w: st.text.length * st.size * 0.6, h: st.size * st.lineHeight, lines: 1 });
/** Waits for fonts, but never long: another one stands in, and the picture is laid out a little differently. */
const bring = async (names: string[], texts: string[]) => { for (const n of new Set(names)) wantFont(n); await Promise.race([Promise.all([allFonts(appBase()), standInsFor(texts)]), new Promise((r) => setTimeout(r, 9000))]).catch(() => {}); };

// ---------- faces ----------

const SIDE = 640; let known: { key: string; at: Map<string, Box[]> } = { key: '', at: new Map() };
/** What the filmed picture hangs on. The words over it do not count. */
const filmOf = (p: Project) => JSON.stringify([p.width, p.height, p.tracks.filter((t) => t.kind !== 'text' && t.kind !== 'audio' && !t.hidden).map((t) => t.clips.map((c) => [c.assetId, c.start, c.dur, c.in, c.speed, c.x, c.y, c.scale, c.rotation, c.crop, c.fit]))]);
/** Looks for faces at some moments. What fails is left out: the words then only keep inside the picture. */
const facesAt = async (p: Project, times: number[], step: (k: number) => void) => {
  const key = filmOf(p); if (known.key !== key) known = { key, at: new Map() };
  const at = known.at, want = [...new Set(times.map((t) => t.toFixed(1)))].filter((t) => !at.has(t)), began = performance.now();
  for (let i = 0; i < want.length; i += 4) {
    if (performance.now() - began > 40000) break; // a slow phone: the rest goes without
    try {
      const some = want.slice(i, i + 4), pics: { data: Uint8ClampedArray; width: number; height: number }[] = [];
      for (const t of some) pics.push(await player.remote.call('bare', [Number(t), SIDE]));
      await idle(); const r = await ask({ type: 'faces', pics }); if (r.type !== 'faced') break;
      some.forEach((t, k) => at.set(t, r.faces[k].map(([a, b, c, d]): Box => [a / pics[k].width, b / pics[k].height, c / pics[k].width, d / pics[k].height])));
    } catch (e) { console.info('spots: no look at faces', String((e as Error)?.message ?? e).slice(0, 120)); break; }
    step(Math.min(1, (i + 4) / want.length));
  }
  return (a: number, b: number): Box[] => [...at].filter(([t]) => Number(t) >= a - 0.11 && Number(t) <= b + 0.11).flatMap(([, f]) => f);
};
const moments = (ps: Piece[]) => { const out: number[] = []; for (const q of ps) if (!q.row) { const a = q.phrase.start, d = q.end - a; out.push(a + d * 0.12, ...(d > 0.9 ? [a + d * 0.5] : []), a + d * 0.9); } return out; };

// ---------- the work ----------

let roll = Math.floor(Math.random() * 1e9);
/** Everything that takes time: fonts, a look at the film, and where each word goes. */
export const prepare = async (lines: (Line & { of?: string })[], look: SpotLook, seed = ++roll): Promise<Piece[]> => {
  const p = get().project, list = lines.map((l, i) => ({ of: l.of ?? `line-${seed.toString(36)}-${i}`, words: l.words?.length ? l.words : spread(tokens(l.text), l.start, l.end) })).filter((l) => l.words.length);
  let k = 0; const t = window.setTimeout(() => showWork({ id: 'spots', say: 'Placing the words', at: null, live: () => k, hide: true }), 350);
  try {
    const first = layOut(list, look, seed, p, rough); await bring(first.map((q) => q.style.font), first.map((q) => q.style.text)); k = 0.15;
    const faces = p.tracks.some((t) => t.kind !== 'text' && t.kind !== 'audio' && t.clips.some((c) => c.kind === 'video' || c.kind === 'image')) ? await facesAt(p, moments(first), (v) => { k = 0.15 + v * 0.8; }) : undefined;
    return layOut(list, look, seed, p, measure, faces);
  } finally { clearTimeout(t); endWork('spots'); }
};
/** Gives all captions new places and letters. */
export const scatter = async (look: SpotLook): Promise<number> => {
  const caps = capsOf(get().project).filter((c) => c.text!.text.trim()); if (!caps.length) return 0;
  const pieces = await prepare(gathered(caps).map((c) => ({ of: c.id, start: c.start, end: clipEnd(c), text: c.text!.text, words: spokenIn(c) })), look), gone = new Set(caps.map((c) => c.id)); let n = 0;
  edit((p) => { n = putPieces(p, pieces, look, gone).length; p.tracks = p.tracks.filter((t) => t.clips.length || t.kind !== 'text'); }); settle(); return n;
};
/** Other letters and colours; the places stay, also those somebody chose by hand. */
export const redress = async (look: SpotLook) => {
  const seed = ++roll, p = get().project, cs = structuredClone(capsOf(p).filter((c) => c.spot)); dressPieces(cs, look, seed, p, rough); await bring(cs.map((c) => c.text!.font), cs.map((c) => c.text!.text));
  edit((q) => { dressPieces(capsOf(q).filter((c) => c.spot), look, seed, q, measure); }); settle();
};
/** Another place for one caption, clear of the others that show with it. */
export const reroll = async (id: string) => {
  const p = get().project, c = findClip(p, id)?.clip; if (!c?.text) return; const d = c.dur, faces = await facesAt(p, [c.start + d * 0.12, c.start + d * 0.5, c.start + d * 0.9], () => {});
  const size = (st = c.text!) => { const m = measure(st, p.width); return [m.w / p.width, m.h / p.height] as [number, number]; }, others = capsOf(p).filter((q) => q.id !== id && q.start < clipEnd(c) - 0.05 && clipEnd(q) > c.start + 0.05).map((q): Box => { const [w, h] = size(q.text!); return [q.x + 0.5 - w / 2, q.y + 0.5 - h / 2, q.x + 0.5 + w / 2, q.y + 0.5 + h / 2]; });
  const { at } = placeScene([size()], [...faces(c.start, clipEnd(c)).map(faceRoom), ...others], roomOf(p.width, p.height), [c.x + 0.5, c.y + 0.5], dice(++roll));
  edit((q) => { const k = findClip(q, id)?.clip; if (k) { k.x = at[0][0] - 0.5; k.y = at[0][1] - 0.5; delete k.kf.x; delete k.kf.y; k.spot ??= { of: k.id, ...lastSpots() }; } }); settle();
};
