// Cutting a video by what is said in it: words that are taken out take their piece of the video with them, and everything
// after moves up. Captions hold the words and their times.
import { type Clip, type Key, type Project, clipEnd, isTimed, mainTrack, projectDuration } from './model.ts';
import { split } from './ops.ts';
import { wordsOf } from './words.ts';

export type Range = [number, number];
const LEAST = 0.05;

/** Stretches in order, those that touch made one, nothing outside the video. */
export const merged = (rs: Range[], total: number): Range[] => {
  const out: Range[] = [];
  for (const [x, y] of rs.map(([a, b]): Range => [Math.max(0, a), Math.min(total, b)]).filter(([a, b]) => b - a >= LEAST).sort((a, b) => a[0] - b[0])) { const l = out.at(-1); if (l && x <= l[1] + 1e-3) l[1] = Math.max(l[1], y); else out.push([x, y]); }
  return out;
};

const sounds = (p: Project, c: Clip) => c.kind === 'audio' || (c.kind === 'video' && !!p.assets.find((a) => a.id === c.assetId)?.hasAudio);

/** Takes stretches of time out of the whole video: main clips, what lies over them, their sound. Music under spoken video plays on. Returns the seconds taken out. */
export const cutOut = (p: Project, ranges: Range[]): number => {
  let gone = 0;
  for (const [a, b] of merged(ranges, projectDuration(p)).reverse()) {
    const len = b - a, end = projectDuration(p), m = (t: number) => (t <= a ? t : t >= b ? t - len : a);
    const speech = mainTrack(p).clips.some((c) => c.start < b && clipEnd(c) > a && sounds(p, c) && c.volume > 0 && !mainTrack(p).muted);
    for (const t of p.tracks) {
      if (t.locked && t.kind !== 'main') continue;
      const stays = (c: Clip) => t.kind === 'audio' && speech && c.start < a - LEAST && clipEnd(c) > b + LEAST;
      for (const c of [...t.clips]) {
        if (clipEnd(c) <= a + 1e-6) continue;
        if (c.start >= b - 1e-6) { c.start -= len; continue; }
        if (isTimed(c)) {
          // Music goes on without a jump. Where it ended with the video, it still does.
          if (stays(c)) { if (clipEnd(c) >= end - LEAST) { const id = split(p, c.id, clipEnd(c) - len); if (id) t.clips = t.clips.filter((x) => x.id !== id); } continue; }
          const right = split(p, c.id, b), mid = split(p, c.id, a), cutAway = c.start >= a - 0.03 ? c.id : mid;
          t.clips = t.clips.filter((x) => x.id !== cutAway); const r = right && t.clips.find((x) => x.id === right); if (r) r.start = a;
          continue;
        }
        const s = c.start, from = m(s), to = m(s + c.dur), words = wordsOf(c), inside = (x: number) => x > a && x < b;
        for (const k of Object.keys(c.kf) as (keyof typeof c.kf)[]) { const ks = c.kf[k] as Key[] | undefined; if (ks) c.kf[k] = ks.filter((q) => !inside(s + q.t)).map((q) => ({ ...q, t: m(s + q.t) - from })) as never; }
        if (c.caption && words) {
          const left = words.filter((w) => !inside(s + (w.start + w.end) / 2)).map((w) => ({ ...w, start: m(s + w.start) - from, end: m(s + w.end) - from }));
          c.words = left; c.text!.text = left.map((w) => w.text).join(' ');
        }
        c.start = from; c.dur = to - from;
        if (c.dur < 0.06 || (c.caption && words && !c.words!.length) || (c.caption && !words && c.dur < 0.35)) t.clips = t.clips.filter((x) => x !== c);
      }
    }
    p.markers = p.markers.filter((t) => t <= a || t >= b).map(m); if (p.cover?.t !== undefined) p.cover.t = m(p.cover.t);
    gone += len;
  }
  return gone;
};

/** Every spoken word on the timeline, in order, with the caption it stands in. */
export interface Said { id: string; i: number; text: string; start: number; end: number }
export const saidIn = (caps: Clip[]): Said[] => caps.flatMap((c) => (wordsOf(c) ?? []).map((w, i) => ({ id: c.id, i, text: w.text, start: c.start + w.start, end: c.start + w.end }))).filter((w) => w.end > w.start).sort((a, b) => a.start - b.start);

/** Where to cut for the words `i` to `j`: half way into the short pauses around them, so neither neighbour loses its edge. */
export const around = (ws: Said[], i: number, j: number): Range => {
  const p = ws[i - 1], n = ws[j + 1], first = ws[i].start, last = ws[j].end;
  return [p ? Math.max(Math.min((p.end + first) / 2, first), first - 0.15) : first - 0.1, n ? Math.max(last, Math.min((last + n.start) / 2, last + 0.15)) : last + 0.15];
};

/** The silences between words that are at least `least` seconds long, with a breath left on both sides. `quiet` narrows each to where really nothing is heard. */
export const pausesIn = (ws: Said[], least: number, quiet: (r: Range) => Range | null = (r) => r): Range[] => {
  const out: Range[] = [];
  let end = ws.length ? ws[0].end : 0;
  for (const w of ws.slice(1)) { if (w.start - end >= least) { const r = quiet([end + 0.08, w.start - 0.08]); if (r && r[1] - r[0] >= Math.max(LEAST, least - 0.2)) out.push(r); } end = Math.max(end, w.end); }
  return out;
};

const FILLER = /^(u+m+|u+h+|u+h+m+|e+r+m?|h+m+|m{2,}|a+h+|a{2,}|ಅ+ಂ+|ಉಂ+|ಹ್?ಮ್+|ಆಂ+|अ+ं+|उ+ं+|ह+म्+|हम्म+)[.,…!?]*$/iu;
/** Um, uh and the like. */
export const fillersIn = (ws: Said[]): Range[] => ws.flatMap((w, i) => (FILLER.test(w.text) ? [around(ws, i, i)] : []));
