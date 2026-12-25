// The folder edit while the recording still goes on. Every device writes files of a few minutes that overlap a little. When
// all files of a stretch are there, they are put in place and the programme grows up to the last good pause in it; what lies
// behind that pause waits for the next stretch. The rules are those of the folder edit. See docs/podcast-mode.md, "Live".
import { type Clip, type Project, clipEnd, mainTrack, newProject } from '../model.ts';
import { normalize } from '../ops.ts';
import { type Part, buildPodcast } from './build.ts';
import { type Source, talkIn } from './index.ts';
import { type Read, SOUND, fineTune, lag } from './fine.ts';
import { type Cam, type Cut, type Pick, planPodcast } from './plan.ts';
import { type Line, type Placed, MATCHED, RATE, lineUp } from './sync.ts';
import type { Switch } from './switch.ts';
import { type Talk, bounds } from './talk.ts';

/** A file of one device. `began`: seconds since the recording began, by the computer's clock, right to a tenth or so. */
export interface LiveFile extends Source { began: number }
/** What is remembered between two stretches: files of the last minutes, and how far the programme is. */
export interface LiveState { files: (LiveFile & { line: Line })[]; upTo: number; begun: boolean; /** Where the talk seemed to begin the last time. */ seems: number; people: string[] }
export interface Grown { cut: Cut | null /* nothing to add yet */; talk: Talk; lines: Map<string, Line>; /** The talk may be over and everything is in. */ last: boolean }

export const newLive = (): LiveState => ({ files: [], upTo: 0, begun: false, seems: -1, people: [] });
const BACK = 900 /* seconds that are listened to again, so that every voice is known */, TAIL = 60 /* the join lies in the last minute of a stretch */, EDGE = 2.5, TRUST = 0.6 /* how far the computer's clock may be off */, WAIT = 100;

/** Where a file lies after the one before it of the same device: both hold the same sound for a few seconds. */
const follow = async (was: LiveFile & { line: Line }, now: LiveFile, read?: Read): Promise<number> => {
  const guess = was.line.at + (now.began - was.began), end = was.line.at + was.dur * was.line.k, both = end - guess; if (both < 1) return guess;
  // Loudness first: right to a hundredth of a second.
  const a = was.peaks, b = now.peaks; let at = guess; if (!a || !b) return guess;
  const n = Math.min(b.length, Math.floor((both - TRUST) * RATE)), first = Math.round((guess - was.line.at) * RATE); let top = Infinity; const off: number[] = [], R = Math.round(TRUST * RATE);
  for (let d = -R; d <= R; d++) { let s = 0; for (let i = 0; i < n; i++) s += Math.abs((a[first + d + i] ?? 0) - b[i]); off.push(s); }
  let best = R; off.forEach((s, i) => { if (s < top) { top = s; best = i; } });
  if (best > 0 && best < 2 * R && top < Math.min(off[0], off[2 * R]) * 0.8) { const l = off[best - 1], r = off[best + 1], m = Math.max(l, r) - top; at = was.line.at + (first + best - R + (m > 0 ? (l - r) / (2 * m) : 0)) / RATE; }
  // Then the sound itself: the same samples in both files, so this is as exact as can be.
  if (read && both > 2.4) {
    const from = Math.max(0.05, (both - 2.1) / 2), [x, y] = await Promise.all([read(was.id, at + from - was.line.at, 2.1), read(now.id, from, 2.1)]).catch(() => [null, null]);
    const flat = (r: Awaited<ReturnType<Read>>) => { if (!r) return null; const o = new Float32Array(32768); for (let i = 0; i < o.length; i++) { const p = (r.skip + i / SOUND) * r.rate, j = Math.floor(p), f = p - j; o[i] = (r.x[j] ?? 0) * (1 - f) + (r.x[j + 1] ?? 0) * f; } return o; }, u = flat(x), v = flat(y), l = u && v && lag(u, v);
    if (l && l.clear > 5) at += l.by;
  }
  return at;
};

/** Puts the files of a stretch in place, after everything before them. */
const place = async (s: LiveState, files: LiveFile[], read?: Read): Promise<Map<string, Line>> => {
  const sounds = files.filter((f) => f.peaks?.length), mics = sounds.filter((f) => f.role === 'mic'), known = s.files, before = (f: LiveFile) => known.filter((x) => x.source === f.source).at(-1), out = new Map<string, Line>();
  const pool = mics.length ? mics : sounds, lead = pool.find((f) => before(f)) ?? pool[0]; if (!lead) { for (const f of files) out.set(f.id, { at: f.began, k: 1 }); return out; }
  const was = before(lead), at = was ? await follow(was, lead, read) : lead.began, ears = sounds.map((f) => ({ id: f.id, dur: f.dur, peaks: f.peaks! }));
  const rough = ears.length > 1 ? await lineUp(ears, { first: lead.id }) : [];
  // One laptop started them all, so its clock tells nearly the place. What the sound says must fit to that.
  const near = rough.map((p): Placed => { const f = files.find((x) => x.id === p.id)!, d = f.began - lead.began; return p.id === lead.id ? { ...p, at: 0, k: 1, sure: 1 } : p.sure > MATCHED && Math.abs(p.at - d) < TRUST ? p : { ...p, at: d, k: 1, sure: 1 }; });
  const fine = read && near.length ? await fineTune(ears, near, read) : near, by = new Map(fine.map((p) => [p.id, p])), base = was && known.filter((x) => x.source === was.source).length ? was.line.k : 1;
  for (const f of files) { const p = by.get(f.id) ?? { at: f.began - lead.began, k: 1 }; out.set(f.id, { at: at + p.at * base, k: p.k * base }); }
  return out;
};

/** Takes the files of the next stretch. `last`: the recording has ended. */
export const grow = async (s: LiveState, files: LiveFile[], o: { read?: Read; last?: boolean; wait?: number /* seconds of talk before the programme begins; a fifth of what makes its beginning sure */; log?: Switch[] /* the cameras chosen while it was recorded */; pause?: number } = {}): Promise<Grown> => {
  const lines = await place(s, files, o.read); for (const f of files) s.files.push({ ...f, line: lines.get(f.id)! });
  const end = (f: { line: Line; dur: number }) => f.line.at + f.dur * f.line.k, heard = s.files.filter((f) => f.role === 'mic' || f.role === 'camera' || f.role === 'wide');
  // As far as every microphone has got; a camera that stopped sooner is no reason to wait.
  const now = files.filter((f) => heard.some((h) => h.id === f.id)), ends = (now.filter((f) => f.role === 'mic').length ? now.filter((f) => f.role === 'mic') : now).map((f) => end({ line: lines.get(f.id)!, dur: f.dur })), to = o.last ? Math.max(s.upTo, ...ends) : Math.min(...ends), from = Math.max(Math.min(...heard.map((f) => f.line.at)), Math.min(s.upTo, to) - BACK);
  const placed = new Map(s.files.map((f) => [f.id, f.line])), talk = talkIn(heard, placed, from, to); s.people = talk.people;
  const [a, b] = bounds(talk), start = s.begun ? s.upTo : a; let stop = to;
  if (o.last) stop = Math.max(start, b);
  else { // the best pause of the last minute: long, and best where another person begins
    let top = -1; stop = -1; const real = talk.turns.filter((t) => t.b - t.a > 1.2), turn = real.filter((t, i) => i && t.who !== real[i - 1].who).map((t) => t.a);
    for (const [x, y] of talk.pauses) { const m = (x + y) / 2; if (m < to - TAIL || m > to - EDGE || m <= start) continue; const v = Math.min(2, y - x) + (turn.some((t) => Math.abs(t - m) < 0.6) ? 0.8 : 0); if (v > top) { top = v; stop = m; } }
  }
  // Chatter before the talk can last longer than a stretch. The programme begins when the same
  // beginning was found twice and the talk has gone on for eight minutes since.
  const sure = s.begun || o.last || (Math.abs(a - s.seems) < 1 && to - a > (o.wait ?? WAIT) * 4.8) || to - from > BACK; if (!s.begun) s.seems = a;
  const nothing: Grown = { cut: null, talk, lines, last: !!o.last };
  if (!sure || stop - start < (o.last ? 0.5 : s.begun ? 5 : o.wait ?? WAIT)) return nothing; // before the talk has begun for good, it waits for more
  const cams = heard.filter((f) => f.role !== 'mic').map((f): Cam => ({ id: f.id, who: f.role === 'wide' ? -1 : f.who && talk.people.includes(f.who) ? talk.people.indexOf(f.who) : -2, has: [[f.line.at, end(f)]] }));
  // The switches were made by the computer's clock; the programme follows the first microphone, which may run a little differently.
  const lead = files.find((f) => f.role === 'mic') ?? files[0], shift = lead ? lines.get(lead.id)!.at - lead.began : 0, picks = o.log?.length ? o.log.map((x): Pick => ({ t: x.t + shift, cams: heard.filter((f) => f.source === x.source).map((f) => f.id), hand: x.hand })) : undefined;
  const cut = planPodcast(talk, cams, { from: start, to: stop, pause: o.pause, picks }); s.begun = true; s.upTo = stop;
  s.files = s.files.filter((f) => end(f) > stop - BACK - 5);
  return { cut, talk, lines, last: !!o.last };
};

/** Puts a stretch behind everything that is on the timeline. `tracks` remembers which device lies on which track. */
export const addStretch = (p: Project, parts: Part[], cut: Cut, talk: Talk, tracks: Map<string, string>): void => {
  const q = newProject('', '16:9'), main = mainTrack(p); q.assets = p.assets; buildPodcast(q, parts, cut, talk); const t = main.clips.length ? clipEnd(main.clips.at(-1)!) : 0, move = (c: Clip): Clip => ({ ...c, start: c.start + t });
  main.clips.push(...mainTrack(q).clips.map(move));
  for (const x of q.tracks) { if (x.kind !== 'audio' || !x.clips.length) continue; const source = parts.find((o) => o.asset.id === x.clips[0].assetId)?.source ?? '', on = p.tracks.find((o) => o.id === tracks.get(source)); if (on) on.clips.push(...x.clips.map(move)); else { p.tracks.push({ ...x, clips: x.clips.map(move) }); tracks.set(source, x.id); } }
  const known = new Set(p.angles?.map((g) => g.assetId)); p.angles = [...(p.angles ?? []), ...(q.angles ?? []).filter((g) => !known.has(g.assetId))]; normalize(p);
};
