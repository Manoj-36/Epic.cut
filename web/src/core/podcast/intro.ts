// A short teaser from a finished folder edit. It reads the timeline as it is now (what was moved or taken out by hand
// counts), looks for strong moments that begin and end where a thought does, and builds them as ordinary clips. How it is
// measured: docs/podcast-mode.md, "One-minute intro".
import { type Clip, DEFAULT_TEXT, type Project, clipEnd, mainTrack, newClip, newTrack, twin, uid } from '../model.ts';
import { remark } from '../groups.ts';
import { normalize, split } from '../ops.ts';
import { anglesFor, setAngle } from './angles.ts';
import { RATE } from './sync.ts';
import { type Lane, type Talk, talkOf } from './talk.ts';

type Loud = (assetId: string) => ArrayLike<number> | null | undefined;
/** A place where a moment may begin or end. `end`/`begin`: seconds of the timeline; `sure`: 0 to 1, that a thought ends here; `far`: something was left out of the talk here. */
interface Edge { end: number; begin: number; sure: number; far: boolean }
export interface Heard { talk: Talk; edges: Edge[]; dur: number; asks: number[] /* ends of questions */; blur?: boolean /* one sound for everybody: it is less sure where a sentence ends */ }
export type Why = 'laugh' | 'loud' | 'question' | 'calm';
export interface Moment { a: number; b: number; who: number[]; why: Why; worth: number }

const LEAST = 3, MOST = 16, LONG = 24 /* in a short episode */, USUAL = 9.5, FAR = 6;
// What counts: PULL for a raised voice, LAUGH for everybody laughing; WHOLE is what a beginning or an end costs that may lie in the middle of a sentence; ONE what
// every further moment costs, because a few whole thoughts are better than many bits; HEARD for every person; SKIP is lost for
// a part of the episode without a moment (or, where a few long ones have to do, for a second one from the same part), SHORT for every missing second. LINE: from how much
// more power than usual on a voice counts as raised, TOP: more than this counts no further, FULL: neither does the whole.
const PULL = 7.5, LAUGH = 14, WHOLE = 20, ONE = 20, SKIP = 14, SHORT = 4, HEARD = 30, LINE = 1.3, TOP = 5, FULL = 4;
const mid = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return s[s.length >> 1] ?? 0; };

/** Who talks when on the timeline, and where thoughts end. Null when nobody is heard. */
export const hearEdit = (p: Project, loud: Loud): Heard | null => {
  const main = mainTrack(p).clips, dur = main.length ? clipEnd(main.at(-1)!) : 0, mine = new Set(main.map((c) => c.group).filter(Boolean)); if (dur < 10) return null;
  // The microphones: sound that was cut together with the picture. Music and effects are not.
  const lanes: Lane[] = [];
  for (const t of p.tracks) {
    if (t.kind !== 'audio') continue; const v = new Uint8Array(Math.ceil(dur * RATE)); let any = false;
    for (const c of t.clips) { const x = c.group && mine.has(c.group) && c.assetId && !c.off ? loud(c.assetId) : null; if (!x) continue; any = true; const k = c.span / c.dur; for (let i = Math.max(0, Math.ceil(c.start * RATE)), e = Math.min(v.length, clipEnd(c) * RATE); i < e; i++) v[i] = x[Math.round((c.in + (i / RATE - c.start) * k) * RATE)] ?? 0; }
    if (any) lanes.push({ who: String(lanes.length), files: [{ peaks: v, line: { at: 0, k: 1 } }] });
  }
  if (!lanes.length) { // nothing beside the picture: its own sound
    const v = new Uint8Array(Math.ceil(dur * RATE)); let any = false;
    for (const c of main) { const x = c.assetId && !c.muted ? loud(c.assetId) : null; if (!x) continue; any = true; for (let i = Math.ceil(c.start * RATE), e = Math.min(v.length, clipEnd(c) * RATE); i < e; i++) v[i] = x[Math.round((c.in + (i / RATE - c.start) * (c.span / c.dur)) * RATE)] ?? 0; }
    if (!any) return null; lanes.push({ who: '0', files: [{ peaks: v, line: { at: 0, k: 1 } }] });
  }
  const talk = talkOf(lanes, 0, dur);
  // One sound for everybody tells nothing about who talks. The folder edit showed the one who does, so the pictures tell.
  const blur = lanes.length < 2; // and they turn a little before or after the voice does
  if (blur) {
    const names = [...new Set(p.angles?.map((g) => g.name).filter((n) => n !== 'Everyone'))], seen = new Map(p.angles?.map((g) => [g.assetId, names.indexOf(g.name)])), turns: Talk['turns'] = [];
    for (const c of main) { const who = seen.get(c.assetId ?? '') ?? -1, l = turns.at(-1); if (l && (who < 0 || who === l.who || c.dur < 1)) l.b = clipEnd(c); else turns.push({ who: Math.max(0, who), a: l ? c.start : 0, b: clipEnd(c) }); }
    if (names.length > 1 && new Set(turns.map((t) => t.who)).size > 1) { talk.turns = turns; talk.people = names; }
  }
  // How much of the talk is missing between two shots: a pause that was cut, or a part that was left out.
  const holes: { t: number; gone: number }[] = [], at = (c: Clip, s: number) => { const g = p.angles?.find((x) => x.assetId === c.assetId); return g ? g.at + s * g.k : null; };
  for (let i = 1; i < main.length; i++) { const x = at(main[i - 1], main[i - 1].in + main[i - 1].span), y = at(main[i], main[i].in), gone = x === null || y === null ? 0 : y - x; if (Math.abs(gone) > 0.04) holes.push({ t: main[i].start, gone: gone < 0 ? FAR : gone }); }
  const spots = talk.pauses.map(([a, b]) => ({ a, b, gone: 0 })); let q = 0;
  for (const h of holes) { while (q < spots.length && spots[q].b < h.t - 0.12) q++; const s = spots[q]; if (s && s.a <= h.t + 0.12) s.gone += h.gone; else spots.splice(q, 0, { a: h.t, b: h.t, gone: h.gone }); }
  // Written words tell where sentences end, when they came with full stops.
  const caps = p.tracks.flatMap((t) => t.clips.filter((c) => c.caption && c.text?.text)).sort((a, b) => a.start - b.start), stops = caps.filter((c) => /[.!?।…？。]["')]?\s*$/.test(c.text!.text)), written = stops.length > caps.length * 0.2 && stops.length > 5;
  // Where one person ends and another begins: the one pause that fits best, not every breath around it.
  const real = talk.turns.filter((t) => t.b - t.a >= 1), change = new Set<number>(); let e = 0;
  for (let i = 1; i < real.length; i++) {
    if (real[i].who === real[i - 1].who && !!real[i].both === !!real[i - 1].both) continue; const from = real[i - 1].b - 0.28, to = real[i].a + 0.28; let best = -1, top = -9;
    while (e < spots.length - 1 && spots[e].b < from) e++;
    for (let j = e; j < spots.length && spots[j].a <= to; j++) { const m = (spots[j].a + spots[j].b) / 2, v = spots[j].b - spots[j].a + Math.min(1, spots[j].gone) - Math.max(0, real[i - 1].b - m, m - real[i].a) * 1.2; if (v > top) { top = v; best = j; } }
    if (best >= 0) change.add(best);
  }
  let s = 0; const edges: Edge[] = [{ end: 0, begin: 0, sure: 1, far: true }];
  for (const [i, o] of spots.entries()) {
    const len = o.b - o.a + o.gone, m = (o.a + o.b) / 2; if (len < 0.24) continue;
    while (s < stops.length - 1 && clipEnd(stops[s]) < o.a - 0.3) s++; const stop = written && stops[s] && Math.abs(clipEnd(stops[s]) - m) < Math.max(0.35, (o.b - o.a) / 2 + 0.2);
    edges.push({ end: Math.min(m, o.a + 0.12), begin: Math.max(m, o.b - 0.1), sure: written ? (stop ? 1 : 0) : o.gone >= FAR ? 0.9 : change.has(i) ? (blur ? Math.min(1, 0.6 + len * 0.8) : 1) : Math.max(0, Math.min(0.81, (len - 0.25) / 0.4)), far: o.gone >= FAR });
  }
  edges.push({ end: dur, begin: dur, sure: 1, far: true });
  return { talk, edges, dur, asks: caps.filter((c) => /[?？]\s*$/.test(c.text!.text)).map(clipEnd), blur };
};

export interface IntroWish { length?: number; not?: [number, number][] /* moments the person did not want */ }
/** How long and how clearly a voice is raised between two moments, against what is usual for the one who speaks. */
export const raisedIn = (h: Heard) => {
  const k = h.talk, P = Math.max(1, k.people.length), S = 5, n = Math.floor(k.loud.length / S);
  // Loudness against what is usual for the one who speaks, in steps of a tenth of a second.
  const who = new Int8Array(n), both = new Uint8Array(n), v = new Float32Array(n), talks = new Uint8Array(n);
  for (const t of k.turns) for (let i = Math.round((t.a * RATE) / S), e = Math.min(n, Math.round((t.b * RATE) / S)); i < e; i++) { who[i] = Math.max(0, t.who); both[i] = t.both ? 1 : 0; }
  for (let i = 0; i < n; i++) { let q = 0; for (let j = 0; j < S; j++) q += k.loud[i * S + j]; v[i] = q / S; talks[i] = v[i] > 25 ? 1 : 0; }
  const base = Array.from({ length: P }, (_, w) => { const o: number[] = []; for (let i = 0; i < n; i++) if (talks[i] && who[i] === w && !both[i]) o.push(v[i]); return mid(o) || 1; });
  // A raised voice is one that stays clearly louder than usual for a whole thought: what lies above the middle between the two adds
  // up, what lies below takes away again.
  const power = new Float32Array(n), by = Array.from({ length: P }, () => new Float64Array(n + 1)), usual: number[] = [], W = 40;
  for (let i = 0; i < n; i++) { power[i] = talks[i] && !both[i] ? (v[i] / base[who[i]]) ** 2 : 0; for (let w = 0; w < P; w++) by[w][i + 1] = by[w][i] + (talks[i] && who[i] === w && !both[i] ? S / RATE : 0); }
  for (let i = 0; i + W <= n; i += W / 2) { let q = 0, c = 0; for (let j = i; j < i + W; j++) if (power[j]) { q += power[j]; c++; } if (c > W * 0.6) usual.push(q / c); }
  const calm = mid(usual) || 1; for (let i = 0; i < n; i++) if (power[i]) power[i] = ((Math.min(power[i] / calm, TOP) - LINE) * S) / RATE;
  const raised = (x: number, y: number) => { let q = 0, top = 0; for (let i = x; i < y; i++) { q = Math.max(0, q + power[i]); if (q > top) top = q; } return top; };
  return { raised, by, n };
};
/**
 * The moments of the intro: at least one from each part of the episode, the strongest first, the others in the order they were said.
 * A moment lies inside one small part of the episode. Where the lines between those fall is chance, so a few ways to lay them are tried.
 */
export const pickIntro = (h: Heard, wish: IntroWish = {}): Moment[] => {
  const ear = raisedIn(h), usual = Math.max(2, Math.ceil((Math.min(wish.length ?? 60, h.dur * 0.5) / USUAL / 5) * 1.7)), ways = [usual, 1, 2, 3, 4].filter((e, i, a) => a.indexOf(e) === i && e <= usual).map((e) => pickWith(h, wish, e, ear));
  return ways.reduce((a, b) => (b.val > a.val + 0.5 ? b : a)).ms;
};
const pickWith = (h: Heard, wish: IntroWish, each: number, { raised, by, n }: ReturnType<typeof raisedIn>): { ms: Moment[]; val: number } => {
  const { talk: k, dur } = h, want = Math.min(wish.length ?? 60, dur * 0.5), P = Math.max(1, k.people.length), S = 5;
  const laughs = k.turns.filter((t) => t.both && t.b - t.a >= 1.4), short = dur < want * 12 /* little to choose from: fewer, longer moments may do */, most = short ? LONG : MOST, brief = short || want < USUAL * 4.75 /* too short for all five parts of the episode */, parts = 5 * each, step = 0.25, cap = Math.round((want * 1.06) / step), people = 1 << Math.min(P, 5), masks = people * 2 /* and whether this part of the episode has a moment already */, size = dur / parts;
  interface Pick extends Moment { mask: number; len: number }
  const lists: Pick[][] = Array.from({ length: parts }, () => []), E = h.edges, late = dur > 180 ? 8 : 0; // the hello is no moment
  for (let i = 0; i < E.length - 1; i++) {
    if (E[i].sure < 0.3 || E[i].begin < late) continue;
    for (let j = i + 1; j < E.length; j++) {
      const a = E[i].begin, b = E[j].end, d = b - a; if (d > most) break;
      if (d >= LEAST && E[j].sure >= 0.3 && !(wish.not ?? []).some(([x, y]) => Math.min(b, y) - Math.max(a, x) > Math.min(d, y - x) * 0.3)) {
        const no = Math.min(parts - 1, Math.floor((a + b) / 2 / size)); if (a >= no * size - 1 && b <= (no + 1) * size + 1) {
          const x = Math.floor((a * RATE) / S), y = Math.min(n, Math.ceil((b * RATE) / S)); 
          const loud = Math.min(FULL, raised(x, y)), laugh = laughs.some((t) => t.a >= a - 0.1 && t.b <= b + 0.5 && t.a - a > 1.5), ask = h.asks.some((t) => t > b - 1 && t < b + 0.5), cost = (1 - E[i].sure + 1 - E[j].sure) * (h.blur ? WHOLE * 1.7 : WHOLE);
          let mask = 0; const heard: number[] = []; for (let w = 0; w < P; w++) { const c = by[w][y] - by[w][x]; if (c >= 2.4) { mask |= 1 << Math.min(w, 4); heard.push(w); } }
          lists[no].push({ a, b, len: Math.max(1, Math.round(d / step)), who: heard, mask, worth: loud * PULL + (laugh ? LAUGH : 0) + (ask ? 0.8 : 0) - cost - ONE, why: laugh ? 'laugh' : loud > 1 ? 'loud' : ask ? 'question' : 'calm' });
        }
      }
      if (E[j].far) break; // nothing goes on over a place where a part was left out
    }
  }
  // At most one from each small part and at least one from each large one, together as long as wished, everybody heard, worth as much as can be.
  const none = -1e9, width = (cap + 1) * masks,  back: { pick: Int16Array; prev: Int32Array }[] = []; let now = new Float32Array(width).fill(none); now[0] = 0;
  const few = lists.map((l) => { const n = new Map<string, number>(); return l.sort((x, y) => y.worth - x.worth).filter((m) => { const key = `${m.mask} ${m.len >> 2}`, c = n.get(key) ?? 0; n.set(key, c + 1); return c < 2; }); });
  for (const [no, l] of few.entries()) {
    const first = no % each === 0, last = no % each === each - 1;
    const next = new Float32Array(width).fill(none), pick = new Int16Array(width).fill(-1), prev = new Int32Array(width).fill(-1), put = (to: number, val: number, i: number, was: number) => { if (val > next[to]) { next[to] = val; pick[to] = i; prev[to] = was; } };
    for (let s = 0; s < width; s++) { if (now[s] <= none / 2) continue; const w = Math.floor(s / masks), m = first ? (s % masks) % people : s % masks; put(w * masks + m, now[s] - (last && m < people && !brief ? SKIP : 0), -1, s); for (let i = 0; i < l.length; i++) if (w + l[i].len <= cap) put((w + l[i].len) * masks + (m | l[i].mask | people), now[s] + l[i].worth - (brief && m >= people ? SKIP : 0), i, s); }
    back.push({ pick, prev }); now = next;
  }
  let at = -1, top = none; for (let s = 0; s < width; s++) { if (now[s] <= none / 2) continue; let on = 0; for (let q = (s % masks) % people; q; q >>= 1) on += q & 1; const val = now[s] + on * HEARD - Math.max(0, want * 0.95 - Math.floor(s / masks) * step) * SHORT - (Math.floor(s / masks) * step < want * 0.92 ? HEARD : 0); if (val > top) { top = val; at = s; } }
  const out: Moment[] = [];
  for (let no = parts - 1; no >= 0 && at >= 0; no--) { const i = back[no].pick[at]; if (i >= 0) { const { mask: _, len: __, ...o } = few[no][i]; out.unshift(o); } at = back[no].prev[at]; }
  if (out.length > 2) { let b = 0; out.forEach((m, i) => { if (m.worth > out[b].worth) b = i; }); out.unshift(...out.splice(b, 1)); }
  return { ms: out, val: top };
};

/** Clips of one moment, moved to `to`: picture, microphones and captions, cut at its beginning and end. */
const lift = (p: Project, o: Moment, to: number): { track: string; clip: Clip }[] => {
  // Right beside a cut the cut itself is taken: nothing shorter than 0.03 s can be cut off, and picture and sound have to begin together.
  const main = mainTrack(p), cutAt = (t: number) => { for (const c of main.clips) { if (Math.abs(c.start - t) < 0.05) return c.start; if (Math.abs(clipEnd(c) - t) < 0.05) return clipEnd(c); } return t; }, m = { a: cutAt(o.a), b: cutAt(o.b) }, mine = new Set(main.clips.map((c) => c.group).filter(Boolean)), goes = (c: Clip) => main.clips.includes(c) || c.caption || (c.kind === 'audio' && !!c.group && mine.has(c.group)), cut = p.tracks.map((t) => ({ t, cs: t.clips.filter((c) => goes(c) && c.start < m.b - 0.02 && clipEnd(c) > m.a + 0.02) })).filter((x) => x.cs.length);
  // Only the clips in question are cut, on a small copy: an episode has thousands of them.
  const q: Project = { ...p, tracks: cut.map(({ t, cs }) => ({ ...t, clips: twin(cs) })) };
  for (const t of q.tracks) for (const c of [...t.clips]) { const r = c.start < m.a - 0.03 ? split(q, c.id, m.a) : c.id; if (r) split(q, r, m.b); }
  for (const t of q.tracks) t.clips = t.clips.filter((c) => { const x = (c.start + clipEnd(c)) / 2; return x > m.a && x < m.b && (!c.caption || c.dur > 0.25); });
  // A camera seen for less than a second at either end is only a flicker: its neighbour's picture is shown there too.
  const v = q.tracks.find((t) => t.kind === 'main')?.clips ?? [], like = (a: Clip | undefined, b: Clip | undefined) => { if (!a || !b || a.dur > 1 || a.assetId === b.assetId) return; const g = p.angles?.find((x) => x.assetId === b.assetId); if (g && anglesFor(q, a).some((o) => o.angle.source === g.source)) setAngle(q, a.id, g.source); };
  like(v[0], v[1]); like(v.at(-1), v.at(-2));
  return q.tracks.flatMap((t) => t.clips.map((clip) => ({ track: t.id, clip: { ...clip, id: uid(), start: clip.start - m.a + to, trans: null } })));
};

const NAME = 2.6;
/** The clips of the whole intro, by the track they came from; '' for its own texts. */
const compose = (p: Project, ms: Moment[]): { track: string; clip: Clip }[] => {
  const out: { track: string; clip: Clip }[] = [], main = mainTrack(p).id, named = new Set<string>(); let t = 0;
  for (const [no, m] of ms.entries()) {
    const cs = lift(p, m, t), v = cs.filter((x) => x.track === main).map((x) => x.clip).sort((a, b) => a.start - b.start), len = v.reduce((s, c) => s + c.dur, 0); if (!v.length) continue;
    if (no) v[0].trans = { id: 'flashcut', dur: Math.min(0.3, v[0].dur * 0.5) };
    // A slow move towards the one who talks, through the whole moment.
    for (const c of v) { const grow = (x: number) => 1 + 0.07 * (x / len); c.kf = { ...c.kf, scale: [{ t: 0, v: c.scale * grow(c.start - t), e: 'linear' }, { t: c.dur, v: c.scale * grow(c.start - t + c.dur), e: 'linear' }] }; }
    for (const { clip: c } of cs) if (c.kind === 'audio') { if (c.start < t + 0.02) c.fadeIn = Math.max(c.fadeIn, 0.05); if (clipEnd(c) > t + len - 0.02) c.fadeOut = Math.max(c.fadeOut, 0.08); }
    remark(cs.map((x) => x.clip)); out.push(...cs);
    // The name of a person who is seen for the first time.
    for (const c of v) {
      const g = p.angles?.find((x) => x.assetId === c.assetId); if (!g || g.name === 'Everyone' || /\.\w{2,4}$/.test(g.name) || named.has(g.name) || c.dur < 1.6 || !p.angles!.some((x) => x.name === 'Everyone' || x.name !== g.name)) continue; named.add(g.name);
      out.push({ track: '', clip: newClip('text', { start: c.start + 0.2, dur: Math.min(NAME, c.dur - 0.3), x: -0.3, y: 0.3, text: { ...DEFAULT_TEXT, text: g.name, size: Math.round(Math.min(p.width, p.height) * 0.062), weight: 700, align: 'left', shadow: 0.5 }, animIn: 'nudgeL', animInDur: 0.4, animOut: 'fade', animOutDur: 0.3 }) }); break;
    }
    t += len;
  }
  return out;
};
const put = (p: Project, made: { track: string; clip: Clip }[]) => {
  const names = newTrack('text'); for (const { track, clip } of made) (track ? p.tracks.find((t) => t.id === track)! : names).clips.push(clip);
  if (names.clips.length) p.tracks.push(names); mainTrack(p).clips.sort((a, b) => a.start - b.start); normalize(p);
};
/** Seconds of an intro that was put in front before: what stands before a fade from black and is all heard again later. */
export const introNow = (p: Project): number => {
  const main = mainTrack(p).clips, i = main.findIndex((c) => c.trans?.id === 'black'); if (i < 1) return 0;
  const at = (c: Clip) => { const g = p.angles?.find((x) => x.assetId === c.assetId); return g ? g.at + (c.in + c.span / 2) * g.k : null; }, later = main.slice(i).map((c) => [at(c) ?? -1e9, c.dur / 2 + 0.05]);
  return main.slice(0, i).every((c) => { const t = at(c); return t !== null && later.some(([x, half]) => Math.abs(x - t) < half); }) ? main[i].start : 0;
};
export const dropIntro = (p: Project): void => {
  const len = introNow(p); if (!len) return;
  for (const t of p.tracks) t.clips = t.clips.filter((c) => c.start + c.dur / 2 > len).map((c) => ({ ...c, start: Math.max(0, c.start - len) }));
  p.markers = p.markers.filter((x) => x >= len).map((x) => x - len); normalize(p);
};
/** Puts the intro before everything else on the timeline, in place of an earlier one. The moments are those of the timeline without it. Returns its length. */
export const introInFront = (p: Project, ms: Moment[]): number => {
  dropIntro(p);
  const made = compose(p, ms), main = mainTrack(p).id, len = made.reduce((s, x) => (x.track === main ? s + x.clip.dur : s), 0); if (!len) return 0;
  for (const t of p.tracks) t.clips = t.clips.map((c) => ({ ...c, start: c.start + len }));
  p.markers = p.markers.map((x) => x + len); const first = mainTrack(p).clips[0]; if (first) mainTrack(p).clips[0] = { ...first, trans: { id: 'black', dur: Math.min(0.8, first.dur * 0.5) } };
  put(p, made); return len;
};
/** The intro as a project of its own, with the same files. */
export const introAlone = (from: Project, ms: Moment[], name: string): Project => {
  const p = twin(from), made = compose(from, ms); p.id = uid('p'); p.name = name; p.created = p.modified = Date.now(); p.markers = []; delete p.thumb; for (const t of p.tracks) t.clips = [];
  put(p, made); const used = new Set(p.tracks.flatMap((t) => t.clips.map((c) => c.assetId))), same = new Set(p.angles?.filter((g) => used.has(g.assetId)).map((g) => g.source));
  // The other cameras come along, so that they can still be chosen for a shot.
  p.assets = p.assets.filter((a) => used.has(a.id) || p.angles?.some((g) => g.assetId === a.id)); if (!same.size) delete p.angles; return p;
};
