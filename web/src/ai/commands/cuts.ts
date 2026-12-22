// Taking stretches out of the video: quiet parts, noise, hums, said words, times. Works out what would go first, so that
// it can be shown, and cuts afterwards.
import { type Clip, type Project, clipEnd, findClip, isTimed, mainTrack, timelineTime } from '../../core/model.ts';
import { normalize, split } from '../../core/ops.ts';
import { type Word, offsets, tokens, wordsOf } from '../../core/words.ts';
import { type Stretch, findSaid, noisy, quiet, quietLevel, spare } from './listen.ts';
import { type Env, No, audible, isMusic, ofKind, pick } from './pick.ts';
import type { Op } from './plan.ts';

/** One stretch of one clip, in seconds of the timeline. `label`: the word that goes, when it is one. */
export interface Cut { id: string; a: number; b: number; label?: string }
export type CutOp = Extract<Op, { do: 'cutSilence' | 'cutNoise' | 'cutWords' | 'word' }>;
const EDGE = 0.03;

/** Cuts that touch each other become one. */
const merged = (cuts: Cut[]): Cut[] => {
  const out: Cut[] = [];
  for (const c of [...cuts].sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : x.a - y.a))) { const l = out.at(-1); if (l && l.id === c.id && c.a <= l.b + 0.02) { l.b = Math.max(l.b, c.b); if (c.label) l.label = l.label ? `${l.label} ${c.label}` : c.label; } else out.push({ ...c }); }
  return out;
};
/** The words of captions move with the picture; words that are cut away leave the caption. `relink` then moves the captions themselves. */
const fixWords = (p: Project, cuts: Cut[]) => {
  const xs = cuts.map((c) => [c.a, c.b]).sort((x, y) => x[0] - y[0]), gone = (t: number) => { let s = 0; for (const [a, b] of xs) if (t > a) s += Math.min(t, b) - a; return s; }, cut = (t: number) => xs.some(([a, b]) => t >= a - 0.01 && t <= b + 0.01);
  for (const tr of p.tracks) {
    if (tr.kind === 'main') continue;
    tr.clips = tr.clips.map((c) => {
      const ws = c.caption && c.words?.length ? wordsOf(c) : null; if (!ws || !xs.some(([a, b]) => b > c.start && a < clipEnd(c))) return c;
      const from = c.start - gone(c.start), words: Word[] = [], at = offsets(c.text!.text), text: string[] = [];
      ws.forEach((w, i) => { const s = c.start + w.start, e = c.start + w.end; if (cut((s + e) / 2)) return; const S = s - gone(s) - from; words.push({ ...w, start: S, end: Math.max(S + 0.02, e - gone(e) - from) }); text.push(c.text!.text.slice(at[i], at[i + 1] ?? undefined)); });
      return { ...c, words, text: { ...c.text!, text: text.join('').trim() || c.text!.text } };
    });
  }
};
/** Cuts the stretches out and closes up behind them. Returns the seconds that went. */
export const cutOut = (p: Project, list: Cut[]): number => {
  const main = mainTrack(p), cuts = merged(list.map((c) => { const k = findClip(p, c.id)?.clip; return k ? { ...c, a: Math.max(c.a, k.start), b: Math.min(c.b, clipEnd(k)) } : c; })).filter((c) => findClip(p, c.id) && c.b - c.a > EDGE), onMain = cuts.filter((c) => main.clips.some((k) => k.id === c.id));
  if (!cuts.length) return 0;
  if (p.linked && onMain.length) fixWords(p, onMain);
  let sum = 0; const kin = new Map<string, string[]>(), away: string[] = [];
  for (const c of [...cuts].sort((x, y) => y.a - x.a)) {
    const f = findClip(p, c.id)!, mine = kin.get(c.id) ?? [], a = Math.abs(c.a - f.clip.start) <= EDGE ? f.clip.start : c.a, b = Math.abs(c.b - clipEnd(f.clip)) <= EDGE ? clipEnd(f.clip) : c.b;
    const right = b < clipEnd(f.clip) ? split(p, c.id, b) : null, middle = a > f.clip.start ? split(p, c.id, a) : c.id;
    if (right) mine.push(right); kin.set(c.id, mine);
    if (middle) away.push(middle); sum += b - a;
    // Without a track that closes up by itself, what comes later is moved here.
    if (f.track.kind !== 'main' || p.gaps) for (const q of f.track.clips) if (q.start >= b - 1e-3 && (f.track.kind === 'main' || mine.includes(q.id))) q.start -= b - a;
  }
  for (const t of p.tracks) t.clips = t.clips.filter((c) => !away.includes(c.id));
  normalize(p);
  return sum;
};
/** Stretches of the video as cuts of the main clips they lie on. */
export const across = (p: Project, a: number, b: number, clips = mainTrack(p).clips): Cut[] => clips.filter((c) => c.start < b - EDGE && clipEnd(c) > a + EDGE).map((c) => ({ id: c.id, a: Math.max(a, c.start), b: Math.min(b, clipEnd(c)) }));

const onTimeline = (c: Clip, [s, e]: Stretch): Cut => { const x = timelineTime(c, Math.max(c.in, s)), y = timelineTime(c, Math.min(c.in + c.span, e)); return { id: c.id, a: Math.min(x, y), b: Math.max(x, y) }; };
const heard = (p: Project, c: Clip, e: Env) => { const v = e.peaks(c.assetId!); if (!v?.length) throw new No('Still listening to the sound. Try again in a moment.'); void p; return v; };
/** Clips with a voice in them: the chosen one, or everything on the main track, or else sounds of their own. */
const voiced = (p: Project, o: Extract<Op, { do: 'cutSilence' | 'cutNoise' | 'reduceNoise' }>, e: Env) => {
  const fits = (c: Clip) => isTimed(c) && audible(p, c) && !c.muted && !isMusic(p, c); let cs = pick(p, o.on, e, 'all', fits);
  if (!cs.length && o.on.who === 'it') cs = ofKind(p, 'sound').filter(fits);
  if (!cs.length) throw new No(mainTrack(p).clips.length ? 'There is no sound to go by in this clip.' : 'Add a video first.', mainTrack(p).clips.length ? ['unmute'] : ['open media']);
  return cs;
};
/** Leaves a breath of silence so words are not clipped. */
const PAD = 0.09;
/** What an order would cut out. Nothing is changed. */
export const cutsFor = (p: Project, o: CutOp, e: Env): Cut[] => {
  if (o.do === 'cutSilence') return voiced(p, o, e).flatMap((c) => {
    const v = heard(p, c, e), least = o.longer ?? 0.4, lv = quietLevel(v, c.in, c.in + c.span);
    return quiet(v, c.in, c.in + c.span, lv, Math.max(0.2, least)).map(([a, b]): Stretch => [a <= c.in + 0.03 ? a : a + PAD, b >= c.in + c.span - 0.03 ? b : b - PAD]).filter(([a, b]) => b - a > 0.08).map((s) => onTimeline(c, s));
  });
  if (o.do === 'cutNoise') return voiced(p, o, e).flatMap((c) => {
    const said = ofKind(p, 'caption').filter((q) => q.words?.length).flatMap((q) => wordsOf(q)!.map((w): [number, number] => [q.start + w.start - 0.1, q.start + w.end + 0.1]));
    // With captions, nothing in which a word is spoken counts as noise.
    return noisy(heard(p, c, e), c.in, c.in + c.span).map((s) => onTimeline(c, s)).flatMap((x) => { let left: Cut[] = [x]; for (const [a, b] of said) left = left.flatMap((q) => (b <= q.a || a >= q.b ? [q] : [{ ...q, b: a }, { ...q, a: b }].filter((r) => r.b - r.a > 0.25))); return left; });
  });
  const caps = ofKind(p, 'caption'), ws = caps.flatMap((c) => (wordsOf(c) ?? []).map((w, i) => ({ text: w.text, start: c.start + w.start, end: c.start + w.end, c, i })));
  if (!caps.length) throw new No('This goes by the captions, and there are none yet.', o.do === 'cutWords' ? ['add captions and remove the ums and repeated words'] : ['add captions']);
  if (!ws.length) {
    if (o.do === 'word') { const hits = caps.filter((c) => c.text!.text.toLowerCase().includes(o.word.toLowerCase())); if (hits.length && (o.act === 'go' || o.act === 'line' || o.act === 'mark' || o.act === 'split')) return hits.flatMap((c) => across(p, c.start, clipEnd(c)).map((x) => ({ ...x, label: tokens(c.text!.text).slice(0, 6).join(' ') }))); }
    throw new No('These captions do not tell when each word is said. Captions made from speech do.', ['add captions']);
  }
  const range = (i: number, j: number, label: string) => {
    // Up to the next word, but never into it. A repeated word takes the pause behind it along.
    const before = ws[i - 1]?.end ?? -1, next = ws[j + 1]?.start ?? Infinity, a = Math.max(before, ws[i].start - 0.04), b = Math.min(next, ws[j].end + (o.do === 'cutWords' ? Math.min(0.3, Math.max(0, next - ws[j].end - 0.03)) : 0.04));
    return across(p, a, Math.max(a + 0.05, b)).map((x) => ({ ...x, label }));
  };
  if (o.do === 'cutWords') { const out = spare(ws, o.what).flatMap((i) => range(i, i, ws[i].text)); if (!out.length) throw new No(o.what === 'fillers' ? 'No “um” or “uh” was found in the captions. The speech reader often leaves them out, so cutting the pauses may help more.' : 'No repeated words were found in the captions.', ['cut the silent parts']); return out; }
  const hits = findSaid(ws, o.word); if (!hits.length) throw new No(`“${o.word}” was not found in the captions.`, ['open captions']);
  return hits.flatMap(([i, j]) => (o.act === 'line' ? across(p, ws[i].c.start, clipEnd(ws[i].c)).map((x) => ({ ...x, label: tokens(ws[i].c.text!.text).slice(0, 6).join(' ') })) : range(i, j, ws.slice(i, j + 1).map((w) => w.text).join(' '))));
};
