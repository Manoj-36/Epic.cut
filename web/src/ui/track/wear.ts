// Putting an effect on somebody: finds the face, the hands or the outline first when the clip does not know them yet, once,
// then sets both in one step. When nobody is there, or it is stopped, nothing is changed.
import { type Found, pathOf, pickSide } from '../../core/follow.ts';
import { type Clip, type Taps, assetOf, findClip, isTimed, mainTrack } from '../../core/model.ts';
import { type Need, type Worn, lacks, needOf, stretches } from '../../core/wear.ts';
import { EFFECTS } from '../../core/catalog.ts';
import { edit, get, player, settle, toast } from '../store.ts';
import { cutByItself } from './cutting.ts';
import { type Result, ask, canFollow, clipNow, covers, footage, follow, put, resultOf, trackState, under } from './track.ts';
import { setEffect } from '../panels/fx/set.ts';

export const FINDING: Record<Need, string> = { face: 'Finding the face first, once for this clip', hands: 'Finding the hands first, once for this clip', cut: 'Finding the person first, once for this clip' };
export const NOBODY: Record<Need, string> = { face: 'No face was found in this clip, so nothing was changed.', hands: 'No hands were found in this clip, so nothing was changed.', cut: 'Nobody was found in this clip, so nothing was changed.' };
const NEEDS: Record<Need, string> = { face: 'a video with a face in it', hands: 'a video with hands in it', cut: 'a video or a photo of a person' };
const can = (c: Clip | null | undefined, n: Need): c is Clip => { if (!c || c.off || !c.assetId) return false; const film: boolean = canFollow(c); return film || (n === 'cut' && (c.kind === 'image' || c.kind === 'video')); };
/** The clip an effect goes on: the chosen one, else the video under the playhead. */
export const wearer = (id: string, chosen: Clip | null | undefined): Clip | null => { const n = needOf(id); if (!n) return null; if (can(chosen, n)) return chosen; const t = player.now(), u = under(get().project, t); if (can(u, n)) return u; const m = mainTrack(get().project).clips.find((c) => t >= c.start && t < c.start + c.dur); return can(m, n) ? m : null; };
export const wantsClip = (id: string) => `“${EFFECTS.find((e) => e.id === id)?.name}” needs ${NEEDS[needOf(id)!]}. Put the playhead on one.`;

/** The places found by a run, as the clip keeps them. Both hands are followed at once. */
export const wornFrom = (f: Found, r: Pick<Result, 'picks'>, W: number, H: number): Worn => {
  const w: Worn = { from: f.t[0] ?? 0, to: f.t.at(-1) ?? 0 }, line = (picks: Result['picks'], part: string) => { const l = stretches(pathOf(f, picks, part), W, H); return l.length ? l : undefined; };
  if (f.what === 'hands') { const l = line(pickSide(f, 'left'), 'hand'), q = line(pickSide(f, 'right'), 'hand'), any = l || q ? undefined : line(r.picks, 'hand'); if (l || any) w.left = l ?? any; if (q) w.right = q; }
  else { w.eyes = line(r.picks, 'eyes'); w.face = line(r.picks, 'face'); if (!w.eyes || !w.face) { delete w.eyes; delete w.face; } }
  return w;
};
const some = (w: Worn) => !!(w.eyes || w.left || w.right);

let wish = 0;
/** Another effect was chosen meanwhile: what is still being looked for is not put on any more. */
export const forgetWish = () => { if (trackState().wear) { wish++; trackState().job?.stop(); put({ wear: null }); } };
type Got = { worn?: Worn; matte?: string; marks?: Taps[]; quick?: boolean; why?: 'nobody' | 'stopped'; say?: string };
/** Looks for what an effect needs. `why` says what went wrong. */
const look = async (c: Clip, n: Need): Promise<Got> => {
  const a = assetOf(get().project, c); if (!a) return { why: 'stopped' };
  if (n !== 'cut') {
    let r = covers(c, n) ? resultOf(c, n) : null, quiet = false; if (!r) { r = await follow(c, [], { what: n, quiet: (m) => { quiet = m; } }); if (!r) return { why: quiet ? 'nobody' : 'stopped' }; }
    const w = wornFrom(r.found, r, a.width, a.height); return some(w) ? { worn: w } : { why: 'nobody' };
  }
  // The careful outline takes minutes on a weak phone: there the quick finder draws it as it plays, once it is known that somebody is there.
  const seen = async () => { const ts = c.kind === 'image' ? [0] : [0.05, 0.35, 0.65, 0.95].map((u) => c.in + c.span * u); for (const t of ts) { const r = await ask({ type: 'find', from: footage(a), what: 'body', t, side: 640 }); if (r.type === 'found' && r.boxes.length) return true; } return false; };
  if (player.device?.tier === 'low' && isTimed(c)) return (await seen()) ? { quick: true } : { why: 'nobody' };
  let ran = false; const tick = setInterval(() => { ran ||= !!trackState().job; }, 40);
  try { const m = await cutByItself(c); return m ? (m.gone >= m.looked && m.looked > 0 ? { why: 'nobody' } : { matte: m.id, marks: m.marks }) : { why: ran ? 'stopped' : 'nobody' }; }
  catch (e) { if ((e as Error).message === 'cancelled') return { why: 'stopped' }; if (c.kind !== 'image' && (await seen())) return { quick: true, say: 'The careful outline could not be made here, so a quicker, rougher one is used.' }; throw e; } finally { clearInterval(tick); }
};
/** Puts an effect on a clip, after finding what it needs. True when it is on. `tell` false: the caller says what went wrong. */
export const putOn = async (c: Clip, id: string, amount: number, tell?: (why: string) => void): Promise<boolean> => {
  const n = lacks(c, id), say = tell ?? ((m: string) => toast(m)), mine = ++wish;
  const on = (g: Got) => { settle(); edit((p) => { const q = findClip(p, c.id)?.clip; if (!q) return false; setEffect(q, id, amount); if (g.worn) q.worn = { ...g.worn, ...(q.worn && Math.abs(q.worn.from - g.worn.from) < 0.3 && Math.abs(q.worn.to - g.worn.to) < 0.3 ? { ...q.worn, ...g.worn, from: g.worn.from, to: g.worn.to } : {}) }; if (g.matte) { q.matte = g.matte; q.cutMarks = g.marks; } if (g.quick) q.quickCut = true; return undefined; }); settle(); return true; };
  if (!n) return on({});
  if (trackState().job) { say('One thing at a time. Wait for the other job or stop it.'); return false; }
  player.pause(); put({ wear: { id: c.id, say: FINDING[n] } });
  try {
    const g = await look(c, n); if (wish !== mine || !clipNow(c.id)) return false;
    if (g.why) { if (g.why === 'nobody') say(NOBODY[n]); return false; }
    if (g.say) toast(g.say); return on(g);
  } catch (e) { if ((e as Error).message !== 'cancelled' && wish === mine) { console.error('wear', e); say('That did not work, so nothing was changed. Please try again.'); } return false; } finally { if (wish === mine) put({ wear: null }); }
};
