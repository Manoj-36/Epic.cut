// Putting an effect on somebody: finds the face, the hands or the outline first when the clip does not know them yet, once,
// then sets both in one step. When nobody is there, or it is stopped, nothing is changed.
import { type Asset, type Clip, type Taps, assetOf, clipEnd, findClip, isTimed, mainTrack } from '../../core/model.ts';
import { type Need, type Worn, bodyOf, fileAt, lacks, needOf, wornFrom } from '../../core/wear.ts';
import { EFFECTS } from '../../core/catalog.ts';
import { edit, get, learn, player, settle, toast } from '../store.ts';
import { isPhone } from '../phone.ts';
import { cutByItself } from './cutting.ts';
import { ask, canFollow, clipNow, covers, footage, follow, put, resultOf, trackState, under } from './track.ts';
import { setEffect } from '../panels/fx/set.ts';

export const FINDING: Record<Need, string> = { face: 'Finding the face first, once for this clip', hands: 'Finding the hands first, once for this clip', cut: 'Finding the person first, once for this clip' };
export const NOBODY: Record<Need, string> = { face: 'No face was found in this clip, so nothing was changed.', hands: 'No hands were found in this clip, so nothing was changed.', cut: 'Nobody was found in this clip, so nothing was changed.' };
const NEEDS: Record<Need, string> = { face: 'a video with a face in it', hands: 'a video with hands in it', cut: 'a video or a photo of a person' };
const can = (c: Clip | null | undefined, n: Need): c is Clip => { if (!c || c.off || !c.assetId) return false; const film: boolean = canFollow(c); return film || (n === 'cut' && (c.kind === 'image' || c.kind === 'video')); };
/** The clip an effect goes on: the chosen one, else the video under the playhead. */
export const wearer = (id: string, chosen: Clip | null | undefined): Clip | null => { const n = needOf(id); if (!n) return null; if (can(chosen, n)) return chosen; const t = player.now(), u = under(get().project, t); if (can(u, n)) return u; const m = mainTrack(get().project).clips.find((c) => t >= c.start && t < c.start + c.dur); return can(m, n) ? m : null; };
export const wantsClip = (id: string) => `“${EFFECTS.find((e) => e.id === id)?.name}” needs ${NEEDS[needOf(id)!]}. Put the playhead on one.`;

const inOrder = (l: number[]) => { const r: number[][] = []; for (let i = 0; i < l.length; i += 5) r.push(l.slice(i, i + 5)); return r.sort((x, y) => x[0] - y[0]).filter((x, i, q) => !i || x[0] - q[i - 1][0] > 0.02).flat(); };
type Look = [x: number, bottom: number, w: number, h: number];
/** How far two looks at somebody are from each other, in their own heights. */
const apart = (a: Look, b: Look) => Math.hypot((a[0] - b[0]) * 0.8, a[1] - a[3] / 2 - b[1] + b[3] / 2) / Math.max(a[3], b[3]) + Math.abs(Math.log(a[3] / b[3])) / 2;
/** Where the people are at a moment. Somebody small is easily taken for a bush or a hill in the whole picture: so they are looked for from near around where they
 *  were last (`last`), and whoever the whole picture shows is looked at once more from near before they count. */
const lookAt = async (a: Asset, t: number, last: { t: number; at: Look } | null): Promise<Look | null> => {
  const W = a.width, H = a.height, find = async (at?: Look) => { const r = await ask({ type: 'find', from: footage(a), what: 'body', t, side: at ? 960 : 640, sure: true, ...(at ? { near: [at[0] * W, (at[1] - at[3] / 2) * H, at[3] * H] as [number, number, number] } : {}) }); return r.type === 'found' ? r.boxes : []; };
  const nearest = async (at: Look, far: number): Promise<Look | null> => (await find(at)).map((b) => bodyOf([b], W, H)).filter((b): b is Look => !!b && apart(b, at) < far).sort((p, q) => apart(p, at) - apart(q, at))[0] ?? null;
  const gone = last ? Math.abs(t - last.t) : 9; if (last) { const n = await nearest(last.at, 0.35 + gone * 0.5); if (n) return n; }
  const boxes = await find(), all = bodyOf(boxes, W, H); if (!all) return null; const tall = Math.max(...boxes.map((b) => b[3] - b[1])); if (last && gone < 1.2 && apart(all, last.at) > 0.5 + gone * 0.6) return null;
  return boxes.filter((b) => b[3] - b[1] > tall * 0.45).length > 1 ? all : nearest(all, 0.4);
};
let looking = 0;
/** Looks at more moments of a clip that already wears something, two a second, without a word: the better it is known where people are, the cleaner the outline. */
const lookOn = async (id: string) => {
  const mine = ++looking, all: number[] = []; const c0 = clipNow(id), a = c0 && assetOf(get().project, c0); if (!c0 || !a || c0.still || !isTimed(c0)) return; const step = Math.max(0.5, c0.span / 90), first = c0.worn?.body; if (!first?.length) return;
  const keep = (done: boolean) => { if (!all.length) return; learn(id, (q) => { if (!q.worn) return false; q.worn = { ...q.worn, body: inOrder(done ? all.slice() : [...all, ...(q.worn.body ?? [])]) }; return true; }); };
  // From where somebody was seen largest, on to both ends.
  let s = 0; for (let i = 0; i < first.length; i += 5) if (first[i + 4] > first[s + 4]) s = i; const from = { t: first[s], at: first.slice(s + 1, s + 5) as Look }; all.push(from.t, ...from.at); let n = 0;
  for (const way of [1, -1]) {
    let last = from;
    for (let t = from.t + way * step; t > c0.in - 0.01 && t < c0.in + c0.span; t += way * step) {
      while (player.playing || trackState().job || trackState().wear) { await new Promise((r) => setTimeout(r, 400)); if (mine !== looking) return; }
      const c = clipNow(id); if (mine !== looking || !c?.quickCut || c.assetId !== a.id) { if (mine === looking) keep(false); return; }
      try { const q = await lookAt(a, Math.max(c0.in, t), last); if (q) { last = { t, at: q }; all.push(t, ...q); } } catch { await new Promise((r) => setTimeout(r, 600)); }
      if (++n % 10 === 0) keep(false);
    }
  }
  if (mine === looking) keep(true);
};
const some = (w: Worn) => !!(w.eyes || w.left || w.right);

let wish = 0, want = { need: '' as Need | '', id: '', amount: 0 };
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
  // The careful outline takes minutes on a phone, and nobody waits minutes to see an effect: there the quick finder draws it as it plays,
  // from near, because a few looks at the clip say where the people are.
  const seen = async (): Promise<Worn | null> => { const l: number[] = [], still = !isTimed(c) || c.still, now = fileAt(c, Math.min(Math.max(player.now(), c.start), clipEnd(c) - 0.02)); for (const t of still ? [c.kind === 'image' ? 0 : c.in] : [now, ...[0.05, 0.35, 0.65, 0.95].map((u) => c.in + c.span * u)]) { const q = await lookAt(a, t, null); if (q) l.push(t, ...q); } return l.length ? { from: c.in, to: c.in + c.span, body: inOrder(l) } : null; };
  if (isTimed(c) && (isPhone() || player.device?.tier === 'low')) { const w = await seen(); return w ? { quick: true, worn: w } : { why: 'nobody' }; }
  let ran = false; const tick = setInterval(() => { ran ||= !!trackState().job; }, 40);
  try { const m = await cutByItself(c); return m ? (m.gone >= m.looked && m.looked > 0 ? { why: 'nobody' } : { matte: m.id, marks: m.marks }) : { why: ran ? 'stopped' : 'nobody' }; }
  catch (e) { if ((e as Error).message === 'cancelled') return { why: 'stopped' }; const w = c.kind !== 'image' && (await seen()); if (w) return { quick: true, worn: w, say: 'The careful outline could not be made here, so a quicker, rougher one is used.' }; throw e; } finally { clearInterval(tick); }
};
/** Puts an effect on a clip, after finding what it needs. True when it is on. `tell` false: the caller says what went wrong. */
export const putOn = async (c: Clip, id: string, amount: number, tell?: (why: string) => void, also?: Need /* found although the effect works without */): Promise<boolean> => {
  const n = lacks(c, id) ?? also ?? null, say = tell ?? ((m: string) => toast(m)), now = trackState().wear;
  // Looking through the effects while the first look still runs: the last one tapped is put on, nothing starts again.
  if (now && n && now.id === c.id && want.need === n) { want = { need: n, id, amount }; return false; }
  if (now) forgetWish(); const mine = ++wish; want = { need: n ?? '', id, amount };
  const on = (g: Got) => { settle(); edit((p) => { const q = findClip(p, c.id)?.clip; if (!q) return false; setEffect(q, want.id, want.amount); if (g.worn) q.worn = { ...(q.worn && Math.abs(q.worn.from - g.worn.from) < 0.3 && Math.abs(q.worn.to - g.worn.to) < 0.3 ? q.worn : {}), ...g.worn }; if (g.matte) { q.matte = g.matte; q.cutMarks = g.marks; } if (g.quick) q.quickCut = true; return undefined; }); settle(); if (g.quick) void lookOn(c.id); return true; };
  if (!n) return on({});
  if (trackState().job) { say('One thing at a time. Wait for the other job or stop it.'); return false; }
  player.pause(); put({ wear: { id: c.id, say: FINDING[n] } });
  try {
    const g = await look(c, n); if (wish !== mine || !clipNow(c.id)) return false;
    if (g.why) { if (g.why === 'nobody') say(NOBODY[n]); return false; }
    if (g.say) toast(g.say); return on(g);
  } catch (e) { if ((e as Error).message !== 'cancelled' && wish === mine) { console.error('wear', e); say('That did not work, so nothing was changed. Please try again.'); } return false; } finally { if (wish === mine) put({ wear: null }); }
};
/** Learns where the face is, for work on the face that is no effect. True when the clip knows it. */
export const learnFace = async (c: Clip): Promise<boolean> => {
  if (c.worn?.face && c.worn.eyes && covers(c, 'face')) return true; if (c.worn?.face && c.worn.eyes && c.in >= c.worn.from - 0.1 && c.in + c.span <= c.worn.to + 0.1) return true;
  if (!can(c, 'face')) { toast('This needs a video with a face in it.'); return false; } if (trackState().job) { toast('One thing at a time. Wait for the other job or stop it.'); return false; }
  const mine = ++wish; player.pause(); put({ wear: { id: c.id, say: FINDING.face } });
  try {
    const g = await look(c, 'face'); if (wish !== mine || !clipNow(c.id)) return false; if (g.why || !g.worn) { if (g.why === 'nobody') toast('No face was found in this clip.'); return false; }
    learn(c.id, (q) => { q.worn = { ...(q.worn && Math.abs(q.worn.from - g.worn!.from) < 0.3 && Math.abs(q.worn.to - g.worn!.to) < 0.3 ? q.worn : {}), ...g.worn! }; return true; }); return true;
  } catch (e) { if ((e as Error).message !== 'cancelled' && wish === mine) { console.error('face', e); toast('That did not work. Please try again.'); } return false; } finally { if (wish === mine) put({ wear: null }); }
};
