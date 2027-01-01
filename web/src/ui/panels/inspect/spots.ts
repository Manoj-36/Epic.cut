// The page's side of captions in changing places: brings the fonts, measures, looks where faces are, and puts it all down as one step.
import { type Project, type TextStyle, clipEnd, mainTrack, findClip } from '../../../core/model.ts';
import { type Box, type Measure, type Piece, type SpotLook, SPOT_TONES, SPOT_SETS, dressPieces, faceRoom, gathered, placeScene, putPieces, roomOf, spokenIn, dice } from '../../../core/spots.ts';
import { READY, isReady, layAll, tintPieces } from '../../../core/readystyles.ts';
import { fitted } from '../../../core/geometry.ts';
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

export { READY, SPOT_SETS, SPOT_TONES, isReady, type SpotLook };
const LAST = 'epic.captions.spots';
/** The fonts and colours chosen the last time, in random places or of the ready styles. */
export const lastSpots = (ready = false): SpotLook => { try { const v = JSON.parse(localStorage.getItem(ready ? `${LAST}.ready` : LAST) ?? '') as SpotLook; if (ready ? READY.some((s) => s.id === v.set && s.tones.some((t) => t.id === v.tones)) : SPOT_SETS.some((s) => s.id === v.set) && SPOT_TONES.some((t) => t.id === v.tones)) return { set: v.set, tones: v.tones }; } catch { /* none yet, or a private window */ } return ready ? { set: READY[0].id, tones: READY[0].tones[0].id } : { set: 'mixed', tones: 'bright' }; };
export const keepSpots = (v: SpotLook) => { try { localStorage.setItem(isReady(v.set) ? `${LAST}.ready` : LAST, JSON.stringify(v)); } catch { /* private window */ } };

/** Where the film lies on the picture, when one clip or all of them leave bars. */
const filmIn = (p: Project): Box | null => {
  const out: Box = [1, 1, 0, 0]; for (const c of mainTrack(p).clips) {
    const a = p.assets.find((q) => q.id === c.assetId); if (!a?.width || c.off) continue; if (Math.abs(c.rotation) > 0.5 || c.kf.scale || c.kf.x || c.kf.y || p.bg.type === 'blur') return null;
    const [w, h] = fitted(c, a.width, a.height, p.width, p.height), W = (w * c.scale) / p.width / 2, H = (h * c.scale) / p.height / 2; out[0] = Math.min(out[0], c.x + 0.5 - W); out[1] = Math.min(out[1], c.y + 0.5 - H); out[2] = Math.max(out[2], c.x + 0.5 + W); out[3] = Math.max(out[3], c.y + 0.5 + H);
  }
  const b = out.map((v) => Math.max(0, Math.min(1, v))) as Box; return b[2] > b[0] && b[3] > b[1] && (b[2] - b[0] < 0.97 || b[3] - b[1] < 0.97) ? b : null;
};
const measure: Measure = (st, W) => { const l = layoutText(st, W); return { w: l.w + st.stroke * st.size * 2, h: l.h, lines: l.lines.length }; };
const rough: Measure = (st) => ({ w: st.text.length * st.size * 0.6, h: st.size * st.lineHeight, lines: 1 });
/** Waits for fonts, but never long: another one stands in, and the picture is laid out a little differently. */
const bring = async (names: string[], texts: string[]) => { for (const n of new Set(names)) wantFont(n); await Promise.race([Promise.all([allFonts(appBase()), standInsFor(texts)]), new Promise((r) => setTimeout(r, 9000))]).catch(() => {}); };

// ---------- faces and light ----------

/** What is known of one picture: where faces are, and how bright it is in squares, from the upper left. */
interface Seen { faces: Box[]; cols: number; rows: number; lit: Float32Array }
const SIDE = 640; let known: { key: string; at: Map<string, Seen> } = { key: '', at: new Map() };
const lightOf = ({ data, width: w, height: h }: { data: Uint8ClampedArray; width: number; height: number }): Omit<Seen, 'faces'> => {
  const cols = 24, rows = Math.max(4, Math.round((cols * h) / w)), lit = new Float32Array(cols * rows);
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { let s = 0, n = 0; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const k = (Math.floor(((y + (j + 0.5) / 4) / rows) * h) * w + Math.floor(((x + (i + 0.5) / 4) / cols) * w)) * 4; s += data[k] * 0.299 + data[k + 1] * 0.587 + data[k + 2] * 0.114; n++; } lit[y * cols + x] = s / n / 255; }
  return { cols, rows, lit };
};
/** What the filmed picture hangs on. The words over it do not count. */
const filmOf = (p: Project) => JSON.stringify([p.width, p.height, p.tracks.filter((t) => t.kind !== 'text' && t.kind !== 'audio' && !t.hidden).map((t) => t.clips.map((c) => [c.assetId, c.start, c.dur, c.in, c.speed, c.x, c.y, c.scale, c.rotation, c.crop, c.fit]))]);
const near = (a: number, b: number) => [...known.at].filter(([t]) => Number(t) >= a - 0.11 && Number(t) <= b + 0.11).map(([, v]) => v);
/** Mean and spread of the light in a part of the picture between two moments, as far as it was looked at. */
const litAt = (a: number, b: number, [x0, y0, x1, y1]: Box): [number, number] | null => {
  let s = 0, q = 0, n = 0; for (const { cols, rows, lit } of near(a, b)) for (let y = Math.max(0, Math.floor(y0 * rows)); y < Math.min(rows, Math.ceil(y1 * rows)); y++) for (let x = Math.max(0, Math.floor(x0 * cols)); x < Math.min(cols, Math.ceil(x1 * cols)); x++) { const v = lit[y * cols + x]; s += v; q += v * v; n++; } return n ? [s / n, Math.sqrt(Math.max(0, q / n - (s / n) ** 2))] : null;
};
/** Where light and dark mix it counts as darker, because white letters with a shadow can be read on both. */
const brightAt = (a: number, b: number, at: Box) => { const v = litAt(a, b, at); return v && v[0] - v[1] * 0.8; };
const busyAt = (a: number, b: number, at: Box) => litAt(a, b, at)?.[1] ?? 0;
/** Looks at some moments, for faces and for light. What fails is left out: the words then only keep inside the picture. */
const facesAt = async (p: Project, times: number[], step: (k: number) => void) => {
  const key = filmOf(p); if (known.key !== key) known = { key, at: new Map() };
  const at = known.at, want = [...new Set(times.map((t) => t.toFixed(1)))].filter((t) => !at.has(t)), began = performance.now();
  for (let i = 0; i < want.length; i += 4) {
    if (performance.now() - began > 40000) break; // a slow phone: the rest goes without
    try {
      const some = want.slice(i, i + 4), pics: { data: Uint8ClampedArray; width: number; height: number }[] = [];
      for (const t of some) pics.push(await player.remote.call('bare', [Number(t), SIDE]));
      const dark = pics.map(lightOf); await idle(); const r = await ask({ type: 'faces', pics }); if (r.type !== 'faced') break;
      some.forEach((t, k) => at.set(t, { ...dark[k], faces: r.faces[k].map(([a, b, c, d]): Box => [a / pics[k].width, b / pics[k].height, c / pics[k].width, d / pics[k].height]) }));
    } catch (e) { console.info('spots: no look at faces', String((e as Error)?.message ?? e).slice(0, 120)); break; }
    step(Math.min(1, (i + 4) / want.length));
  }
  return (a: number, b: number): Box[] => near(a, b).flatMap((v) => v.faces);
};
const moments = (ps: Piece[]) => { const out: number[] = []; for (const q of ps) if (!q.row) { const a = q.phrase.start, d = q.end - a; out.push(a + d * 0.12, ...(d > 0.9 ? [a + d * 0.5] : []), a + d * 0.9); } return out; };

// ---------- the work ----------

let roll = Math.floor(Math.random() * 1e9);
/** Everything that takes time: fonts, a look at the film, and where each word goes. */
export const prepare = async (lines: (Line & { of?: string })[], look: SpotLook, seed = ++roll): Promise<Piece[]> => {
  const p = get().project, sheet = { width: p.width, height: p.height, film: filmIn(p) }, list = lines.map((l, i) => ({ of: l.of ?? `line-${seed.toString(36)}-${i}`, words: l.words?.length ? l.words : spread(tokens(l.text), l.start, l.end) })).filter((l) => l.words.length);
  let k = 0; const t = window.setTimeout(() => showWork({ id: 'spots', say: 'Placing the words', at: null, live: () => k, hide: true }), 350);
  try {
    const first = layAll(list, look, seed, sheet, rough); await bring(first.map((q) => q.style.font), first.map((q) => q.style.text)); k = 0.15;
    const faces = p.tracks.some((t) => t.kind !== 'text' && t.kind !== 'audio' && t.clips.some((c) => c.kind === 'video' || c.kind === 'image')) ? await facesAt(p, moments(first), (v) => { k = 0.15 + v * 0.8; }) : undefined;
    return layAll(list, look, seed, sheet, measure, faces, faces && brightAt, faces && busyAt);
  } finally { clearTimeout(t); endWork('spots'); }
};
/** Gives all captions new places and letters. */
export const scatter = async (look: SpotLook): Promise<number> => {
  const caps = capsOf(get().project).filter((c) => c.text!.text.trim()); if (!caps.length) return 0;
  const pieces = await prepare(gathered(caps).map((c) => ({ of: c.id, start: c.start, end: clipEnd(c), text: c.text!.text, words: spokenIn(c) })), look), gone = new Set(caps.map((c) => c.id)); let n = 0;
  edit((p) => { n = putPieces(p, pieces, look, gone).length; p.tracks = p.tracks.filter((t) => t.clips.length || t.kind !== 'text'); }); settle(); return n;
};
const size = (p: Project, st: TextStyle): [number, number] => { const m = measure(st, p.width); return [m.w / p.width, m.h / p.height]; };
/** Other letters and colours; the places stay, also those somebody chose by hand. */
export const redress = async (look: SpotLook) => {
  if (isReady(look.set)) { // only its colour can change without new places
    edit((q) => tintPieces(capsOf(q).filter((c) => c.spot), look, (c) => { const [w, h] = size(q, c.text!); return brightAt(c.start, clipEnd(c), [c.x + 0.5 - w / 2, c.y + 0.5 - h / 2, c.x + 0.5 + w / 2, c.y + 0.5 + h / 2]); })); settle(); return;
  }
  const seed = ++roll, p = get().project, cs = structuredClone(capsOf(p).filter((c) => c.spot)); dressPieces(cs, look, seed, p, rough); await bring(cs.map((c) => c.text!.font), cs.map((c) => c.text!.text));
  edit((q) => { dressPieces(capsOf(q).filter((c) => c.spot), look, seed, q, measure); }); settle();
};
/** Another place for one caption, clear of the others that show with it. */
export const reroll = async (id: string) => {
  const p = get().project, c = findClip(p, id)?.clip; if (!c?.text) return; const d = c.dur, faces = await facesAt(p, [c.start + d * 0.12, c.start + d * 0.5, c.start + d * 0.9], () => {});
  const others = capsOf(p).filter((q) => q.id !== id && q.start < clipEnd(c) - 0.05 && clipEnd(q) > c.start + 0.05).map((q): Box => { const [w, h] = size(p, q.text!); return [q.x + 0.5 - w / 2, q.y + 0.5 - h / 2, q.x + 0.5 + w / 2, q.y + 0.5 + h / 2]; });
  const { at } = placeScene([size(p, c.text)], [...faces(c.start, clipEnd(c)).map(faceRoom), ...others], roomOf(p.width, p.height, filmIn(p)), [c.x + 0.5, c.y + 0.5], dice(++roll));
  edit((q) => { const k = findClip(q, id)?.clip; if (k) { k.x = at[0][0] - 0.5; k.y = at[0][1] - 0.5; delete k.kf.x; delete k.kf.y; k.spot ??= { of: k.id, ...lastSpots() }; } }); settle();
};

Object.assign(window.epic as object, { sizeOf: (st: TextStyle) => { const p = get().project, l = layoutText(st, p.width); return [l.w / p.width, l.h / p.height, l.lines.length]; } }); // for tests
