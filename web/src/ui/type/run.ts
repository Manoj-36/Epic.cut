// Carries out typed edits in the open project. Understanding is in ai/commands, plain edits are in ai/commands/do.ts.
// Here is what needs more: listening, captions, music, following a face, export, and the question before a large cut.
// Every sentence is one step to undo, however many orders are in it.
import { useSyncExternalStore } from 'react';
import { type Clip, type Project, RATIOS, assetOf, clamp, clipEnd, findClip, mainTrack, newClip, twin } from '../../core/model.ts';
import { attach, everyone, keepMiddle, patch, pathOf, rowsOf } from '../../core/follow.ts';
import { MUSIC, SOUNDS, type SoundInfo, render, wav } from '../../core/sounds.ts';
import * as ops from '../../core/ops.ts';
import { followUp } from '../../ai/commands/again.ts';
import { type Cut, type CutOp, cutOut, cutsFor } from '../../ai/commands/cuts.ts';
import { type Done, doOp, endTogether } from '../../ai/commands/do.ts';
import { nearest } from '../../ai/commands/examples.ts';
import { type Env, No, audible, count, factsOf, isMusic, length, moment, ofKind, pick, say, where } from '../../ai/commands/pick.ts';
import { type Choice, type Op, type Plan, SURE, type Step } from '../../ai/commands/plan.ts';
import { understand } from '../../ai/commands/understand.ts';
import { langOf } from '../../ai/speech/languages.ts';
import { asOne, edit, get, importFiles, listen, player, primary, redo, set, settle, splitScenes, undo } from '../store.ts';
import { CAP_STYLES, styleCaps } from '../panels/inspect/captions.ts';
import { generate, lookUp, speechState, stopSpeech, talking } from '../panels/inspect/speech.ts';
import { lastLang } from '../panels/inspect/SpeechMaker.tsx';
import { autoBeat, autoColour, autoReel, autoReframe } from '../panels/fx/auto.ts';
import { type Result, canFollow, follow, trackState } from '../track/track.ts';
import { cutByItself } from '../track/cutting.ts';
import { FINDING, putOn, wantsClip, wearer } from '../track/wear.ts';
import { HIDER, hideThing } from '../track/hide.ts';
import { EFFECTS } from '../../core/catalog.ts';
import { lacks, needOf } from '../../core/wear.ts';
import { keepExport, nextExport } from '../home/ExportDialog.tsx';
import { isPhone } from '../phone.ts';

/** Something to tap. `go` holds steps that need no second reading. */
export interface Offer extends Choice { go?: Step[] }
export interface Answer { said: string; text: string; tone: 'done' | 'ask' | 'no'; offers: Offer[]; undo?: boolean; fill?: string }
export interface Check { title: string; rows: (Cut & { on: boolean })[]; verb: string }
interface S { busy: { name: string; at: number | null } | null; check: Check | null; answer: Answer | null; recent: string[]; draft: string }
const RECENT = 'epic.typed';
const kept = (): string[] => { try { const x = JSON.parse(localStorage.getItem(RECENT) ?? '[]') as unknown; return Array.isArray(x) ? x.filter((q): q is string => typeof q === 'string').slice(0, 12) : []; } catch { return []; } };
let s: S = { busy: null, check: null, answer: null, recent: kept(), draft: '' };
const subs = new Set<() => void>();
export const put = (p: Partial<S>) => { s = { ...s, ...p }; for (const f of subs) f(); };
export const useTyped = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => s);
export const typed = () => s;
/** Keeps the letters for when the field is opened again. Nobody is told. */
export const draftWas = (draft: string) => { s = { ...s, draft }; };
const remember = (x: string) => { const recent = [x, ...s.recent.filter((r) => r.toLowerCase() !== x.toLowerCase())].slice(0, 12); put({ recent }); try { localStorage.setItem(RECENT, JSON.stringify(recent)); } catch { /* private window */ } };

// ---------- stopping and asking ----------

let halt: (() => void) | null = null, stopped = false, answerCheck: ((c: Cut[] | null) => void) | null = null;
class Stopped extends Error {}
export const stop = () => { stopped = true; const h = halt, c = answerCheck; answerCheck = null; h?.(); c?.(null); };
const going = () => { if (stopped) throw new Stopped(); };
const busy = (name: string, at: number | null = null) => put({ busy: { name, at } });
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
/** Shows what a large cut would take out and waits for a yes. */
const ask = async (title: string, cuts: Cut[], verb = 'Cut'): Promise<Cut[]> => {
  put({ busy: null, check: { title, verb, rows: cuts.map((c) => ({ ...c, on: true })) } });
  const r = await new Promise<Cut[] | null>((ok) => { answerCheck = ok; }); put({ check: null }); if (!r) throw new Stopped(); return r;
};
export const flip = (i: number) => { if (s.check) put({ check: { ...s.check, rows: s.check.rows.map((r, k) => (k === i ? { ...r, on: !r.on } : r)) } }); };
export const decide = (yes: boolean) => { const c = s.check, f = answerCheck; if (!c || !f) return; answerCheck = null; f(yes ? c.rows.filter((r) => r.on) : null); };

// ---------- what the pure part needs to know ----------

const env = (): Env => ({ sel: get().sel, head: player.now(), peaks: (id) => get().sound[id]?.peaks, beats: (id) => get().sound[id]?.beats ?? [] });
/** Waits until the loudness of these clips is known. It usually already is. */
const ears = async (cs: Clip[], beats = false) => {
  const p = get().project, ids = [...new Set(cs.map((c) => c.assetId).filter((x): x is string => !!x))], ready = (id: string) => { const x = get().sound[id], a = p.assets.find((q) => q.id === id); return !a || (!!x && x.peaks.length >= Math.max(1, a.duration * 50 - 60) && (!beats || x.beats.length > 0 || x.peaks.length >= a.duration * 50 - 5)); };
  for (const id of ids) { const a = p.assets.find((q) => q.id === id); if (a) listen(a); }
  for (let i = 0; i < 3000 && !ids.every(ready); i++) { if (i === 3) busy('Listening to the sound'); await wait(100); going(); const heard = ids.map((id) => (get().sound[id]?.peaks.length ?? 0) / 50 / (p.assets.find((q) => q.id === id)?.duration || 1)); if (i > 3 && i % 5 === 0) busy('Listening to the sound', Math.min(1, Math.min(...heard))); if (i > 50 && ids.every((id) => get().sound[id] && !get().sound[id].peaks.length)) break; }
};
const change = (f: (p: Project) => Done | string): Done => { let d: Done | string = ''; edit((p) => { d = f(p); }); const r: Done = typeof d === 'string' ? { say: d } : d; if (r.sel?.length) set({ sel: r.sel }); return r; };
const live = (p: Project, id: string) => findClip(p, id)!.clip;

// ---------- longer orders ----------

const LONG = 90, MANY = 24;
const cutting = async (o: CutOp): Promise<Done> => {
  const p = get().project; if (o.do === 'cutSilence' || o.do === 'cutNoise') await ears(p.tracks.flatMap((t) => t.clips).filter((c) => audible(p, c) && !isMusic(p, c)));
  let cuts = cutsFor(p, o, env()).sort((a, b) => a.a - b.a);
  const name = o.do === 'cutSilence' ? 'silent part' : o.do === 'cutNoise' ? 'noisy part' : o.do === 'cutWords' ? 'word' : 'place';
  if (!cuts.length) throw new No(o.do === 'cutSilence' ? (o.longer ? `No pause longer than ${say(o.longer)} was found.` : 'No silent parts were found.') : 'No part with steady noise and no voice was found. For noise under a voice there is Isolate voice.', o.do === 'cutNoise' ? ['reduce the background noise', 'cut the silent parts'] : ['cut the noisy parts', 'remove pauses longer than 0.3 seconds']);
  if (o.do === 'word' && o.act !== 'cut' && o.act !== 'line') {
    const first = cuts[0], n = cuts.length, times = n > 1 ? `It is said ${n} times` : 'It is said once';
    if (o.act === 'go') { const c = cuts.find((x) => x.a > player.now() + 0.1) ?? first; player.pause(); player.seek(c.a + 0.01); return { say: `“${o.word}” at ${say(c.a)}. ${times}` }; }
    if (o.act === 'mark') return change((q) => { q.markers = [...new Set([...q.markers, ...cuts.map((c) => c.a)])].sort((a, b) => a - b); return `${count(n, 'marker')} where “${o.word}” is said`; });
    if (o.act === 'split') return change((q) => { for (const c of [...cuts].reverse()) ops.split(q, c.id, c.a); return `Split at ${count(n, 'place')} where “${o.word}” is said`; });
    return change((q) => { for (const c of [...cuts].reverse()) { ops.split(q, c.id, c.b); const m = ops.split(q, c.id, c.a) ?? c.id; const f = findClip(q, m); if (f) f.clip.muted = true; } return `Silenced “${o.word}” in ${count(n, 'place')}`; });
  }
  const D = length(p), sum = cuts.reduce((n, c) => n + c.b - c.a, 0);
  // Quiet parts are easy to be sure of. Everything else, and every large cut, is shown first.
  if (o.do !== 'cutSilence' || cuts.length > MANY || sum > D * 0.35 || D > LONG) cuts = await ask(o.do === 'cutWords' || o.do === 'word' ? `Found ${count(cuts.length, name)}` : `Found ${count(cuts.length, name)}, ${say(sum)}`, cuts);
  if (!cuts.length) throw new No('Nothing was chosen, so nothing was cut.');
  busy('Cutting'); await wait(16);
  return change((q) => { const was = length(q), n = cutOut(q, cuts); endTogether(q, was); return `Cut ${count(cuts.length, name)}, ${say(n)} shorter`; });
};

const HEAR = { calm: 'stillwater' };
const makeSound = async (i: SoundInfo) => {
  const name = `${i.name}.wav`, have = get().project.assets.find((a) => a.builtin && a.name === name && player.blobs.has(a.id)); if (have) return have;
  busy(`Making “${i.name}”`); const [a] = await importFiles([{ blob: wav(await render(i.id)), name, builtin: true }]); going(); if (!a) throw new No('That sound could not be made on this device.'); return a;
};
const music = async (o: Extract<Op, { do: 'music' }>): Promise<Done> => {
  const p0 = get().project, old = p0.tracks.flatMap((t) => t.clips).filter((c) => isMusic(p0, c)), others = MUSIC.filter((m) => !old.some((c) => assetOf(p0, c)?.name === `${m.name}.wav`));
  const i = MUSIC.find((m) => m.id === (o.id ?? o.mood)) ?? (o.swap ? others[Math.floor(Math.random() * others.length)] : MUSIC.find((m) => m.id === (p0.tracks.some((t) => t.clips.some((c) => c.caption)) ? HEAR.calm : 'sunnyside'))!), a = await makeSound(i);
  return change((p) => {
    const D = Math.max(length(p), 0), from = o.swap && old.length ? Math.min(...old.map((c) => c.start)) : o.at !== undefined ? moment(p, o.at, env()) : 0, to = D > from + 1 ? D : from + a.duration, replace = o.swap || (o.at === undefined && old.length > 0);
    if (replace) ops.remove(p, old.map((c) => c.id));
    let t = from, first = '', trackId: string | undefined; for (let k = 0; t < to - 0.4 && k < 60; k++) { const id = ops.addAsset(p, a, t, 'audio'); const f = findClip(p, id)!; first ||= id; if (trackId && f.track.id !== trackId) ops.move(p, id, t, trackId); trackId ??= f.track.id; const c = live(p, id); if (clipEnd(c) > to) { c.span *= (to - t) / c.dur; c.dur = to - t; c.fadeOut = Math.min(1.2, c.dur / 2); } if (o.quiet) c.volume = 0.3; t = clipEnd(c); }
    return { say: `${replace ? 'Changed the music to' : 'Added'} “${i.name}”${D > from + 1 ? ', as long as the video' : ''}`, sel: [first] };
  });
};
const sfx = async (o: Extract<Op, { do: 'sfx' }>): Promise<Done> => { const i = SOUNDS.find((x) => x.id === o.id)!, t = o.at !== undefined ? moment(get().project, o.at, env()) : player.now(), a = await makeSound(i); return change((p) => ({ say: `Added the sound “${i.name}” at ${say(t)}`, sel: [ops.addAsset(p, a, t, 'audio')] })); };

const captions = async (o: Extract<Op, { do: 'captions' }>): Promise<Done> => {
  const p = get().project, scope = talking(p, 'sel', get().sel).length ? 'sel' : talking(p, 'main', []).length ? 'main' : 'all'; if (!talking(p, scope, get().sel).length) throw new No('There is no speech to write down. Add a video with sound first.', ['open media']);
  const lang = o.language ?? lastLang(), L = langOf(lang); lookUp(); busy('Looking for the speech reader'); halt = stopSpeech; player.pause();
  for (let i = 0; i < 100 && !speechState().langs; i++) { await wait(100); going(); }
  const st = speechState().langs?.find((x) => x.lang === lang); if (st && !st.model) throw new No(st.why === 'none' ? `Epic Cut cannot write ${L.name} captions by itself yet.` : `The ${L.name} speech reader does not run on this device.`, ['add English captions', 'open captions']);
  const tick = setInterval(() => { const j = speechState().job; if (j) busy(j.stage === 'fetch' ? `Getting the ${L.name} speech reader, once` : j.stage === 'open' ? 'Opening the speech reader' : `Writing ${L.name} captions`, j.total ? j.done / j.total : null); }, 200);
  try {
    const r = await generate({ lang, scope, replace: true }); try { localStorage.setItem('epic.captions.lang', lang); } catch { /* private window */ }
    if (!r.made) { going(); throw new No(`No ${L.name} was heard. If another language is spoken, name it.`, ['add English captions', 'add Kannada captions', 'add Hindi captions']); }
    if (o.style) edit((q) => styleCaps(q, o.style!)); return { say: `${r.finished ? 'Made' : 'Stopped early, and kept'} ${count(r.made, 'caption')} in ${L.name}. Read them once before you export` };
  } catch (e) { if (e instanceof No || e instanceof Stopped) throw e; throw new No((e as Error).message); } finally { clearInterval(tick); }
};

/** The video a face is looked for in: the chosen one, or the one at the playhead. */
const filmed = () => { const c = primary(), p = get().project, t = player.now(); if (canFollow(c)) return c; const v = mainTrack(p).clips.find((x) => canFollow(x) && t >= x.start - 1e-3 && t < clipEnd(x)) ?? mainTrack(p).clips.find(canFollow); if (!v) throw new No('This needs a video with a person in it.', ['open media']); return v; };
const track = async (c: Clip, what: 'face' | 'body'): Promise<Result> => {
  const tick = setInterval(() => { const j = trackState().job; if (j) busy(what === 'face' ? 'Following the face' : 'Following the person', j.at); }, 150); busy(what === 'face' ? 'Following the face' : 'Following the person'); halt = () => trackState().job?.stop();
  try { const r = await follow(c, [], { what }); going(); if (!r) throw new No(what === 'face' ? 'No face was found in this clip.' : 'Nobody was found in this clip.', what === 'face' ? ['blur the background'] : []); return r; } finally { clearInterval(tick); }
};
const MISSED = 'It is not seen in this clip.';
const people = async (o: Extract<Op, { do: 'hideFace' | 'spotlight' | 'stick' | 'reframe' }>): Promise<Done> => {
  if (o.do === 'stick') {
    const item = o.sticker ? null : pick(get().project, o.on, env(), 'one')[0]?.id ?? null, over = item ? live(get().project, item) : null, p0 = get().project, sel = primary();
    const c = canFollow(sel) ? sel : over ? mainTrack(p0).clips.find((x) => canFollow(x) && over.start + over.dur / 2 >= x.start && over.start + over.dur / 2 < clipEnd(x)) ?? filmed() : filmed(), body = ['body', 'left', 'right', 'head'].includes(o.part), r = await track(c, body ? 'body' : 'face'), path = pathOf(r.found, r.picks, o.part), how = { what: body ? 'body' : 'face', part: o.part, size: !over || over.kind !== 'text', turn: !over || over.kind !== 'text', hide: true } as const;
    return change((p) => {
      const v = live(p, c.id);
      if (item) { const q = live(p, item), rows = rowsOf(p, v, path, Math.max(v.start, q.start), Math.min(clipEnd(v), clipEnd(q))).filter((x) => x.s), at = rows[Math.floor(rows.length / 2)]; if (!at?.s) throw new No(MISSED); const above = o.part === 'forehead' || o.part === 'body' ? 0.9 : 0; q.x = clamp(at.s[0] / p.width - 0.5, -0.48, 0.48); q.y = clamp((at.s[1] - at.s[3] * above) / p.height - 0.5, -0.46, 0.46); q.kf = Object.fromEntries(Object.entries(q.kf).filter(([k]) => !['x', 'y', 'scale', 'rotation', 'opacity'].includes(k))); if (!attach(p, q, v, path, how, at.t)) throw new No(MISSED); return { say: `It follows the ${({ forehead: 'head', left: 'left hand', right: 'right hand' } as Record<string, string>)[o.part] ?? o.part} now. Play it once to check`, sel: [item] }; }
      const rows = rowsOf(p, v, path, v.start, clipEnd(v)).filter((x) => x.s), now = player.now(), at = rows.reduce((b, x) => (Math.abs(x.t - now) < Math.abs(b.t - now) ? x : b), rows[0]); if (!at?.s) throw new No(MISSED);
      const [x, y, w, h, turn] = at.s, wide = o.part === 'eyes' ? 1.5 : o.part === 'forehead' ? 1.1 : o.part === 'face' ? 1.35 : 0.9, lift = o.part === 'forehead' ? 0.65 * w : 0, a = (turn * Math.PI) / 180;
      const made = newClip('sticker', { sticker: o.sticker, start: v.start, dur: v.dur, x: (x + Math.sin(a) * lift) / p.width - 0.5, y: (y - Math.cos(a) * lift) / p.height - 0.5, rotation: turn, scale: (w * wide) / (Math.min(p.width, p.height) * 0.3) }); void h;
      ops.place(p, made); if (!attach(p, made, v, path, how, at.t)) throw new No(MISSED); return { say: `Put the ${o.name} there, and it follows. Play it once to check`, sel: [made.id] };
    });
  }
  if (o.do === 'reframe') {
    const p = get().project, ratio = o.ratio ?? RATIOS.find((r) => r.w === p.width && r.h === p.height)?.id ?? '9:16'; if (!mainTrack(p).clips.some((c) => c.assetId)) throw new No('Add a video first.', ['open media']);
    if (o.zoom) { const c = filmed(), r = await track(c, 'face'); return change((q) => { const n = keepMiddle(q, live(q, c.id), pathOf(r.found, r.picks, 'face'), o.zoom!, 0.5); if (!n) throw new No(MISSED); return { say: `Closer to the face${where(q, [live(q, c.id)])}, and it stays in the middle`, sel: [c.id] }; }); }
    busy('Looking for the person', 0); const n = await autoReframe(ratio, (v) => { if (!stopped) busy('Looking for the person', v); }); return { say: n ? `The shape is ${ratio}, and the person stays in view in ${count(n, 'clip')}` : `The shape is ${ratio}. No person was found to follow` };
  }
  const c = filmed(), body = o.do === 'spotlight', r = await track(c, body ? 'body' : 'face'), part = body ? 'body' : 'face', all = o.do === 'hideFace' && !!o.all, lines = all ? everyone(r.found).map((k) => pathOf(r.found, k, part)) : [pathOf(r.found, r.picks, part)];
  return change((p) => {
    const made: string[] = []; for (const l of lines) { const v = live(p, c.id), fx = patch(p, v, l, { what: body ? 'body' : 'face', part, size: true, turn: true, hide: true }, body ? 'spot' : o.do === 'hideFace' && o.how === 'pixel' ? 'pixel' : 'blur'); if (!fx) continue; if (all) { const ts = fx.kf.maskX; if (ts?.length) { ops.trim(p, fx.id, 'l', Math.max(0, ts[0].t - 0.5)); ops.trim(p, fx.id, 'r', Math.min(0, ts[ts.length - 1].t + 0.5 - v.dur)); } } made.push(fx.id); }
    if (!made.length) throw new No(MISSED); const several = !all && !body && everyone(r.found).length > 1 && r.found.shots.length < 2;
    return { say: body ? 'A spotlight follows the person' : `Hid ${made.length > 1 ? `${made.length} faces` : 'the face'}${where(p, [live(p, c.id)])}. Play it once to check that nothing shows${several ? '. There are more faces' : ''}`, sel: made.slice(0, 1) };
  });
};
const reel = async (o: Extract<Op, { do: 'reel' }>): Promise<Done> => {
  const p = get().project, used = new Set(mainTrack(p).clips.map((c) => c.assetId)), as = p.assets.filter((a) => a.kind !== 'audio' && (used.size ? used.has(a.id) : true)); if (!as.length) throw new No('Add some videos or photos first.', ['open media']);
  const own = p.tracks.flatMap((t) => t.clips).find((c) => isMusic(p, c)), song = o.music === false ? null : (own && assetOf(p, own)) || (await makeSound(MUSIC.find((m) => m.id === 'rooftop')!)); if (song) await ears([newClip('audio', { assetId: song.id })], true);
  busy('Looking for the best moments', 0); const n = await autoReel(as, song, o.seconds ?? 15, (v) => { if (!stopped) busy('Looking for the best moments', v); }); player.seek(0); return { say: `A reel of ${count(n, 'shot')}, ${say(length(get().project))} long${song ? ', cut to the music' : ''}` };
};
/** An effect that sits on somebody goes on one clip, after finding the face, the hands or the person. */
const dress = async (o: Extract<Op, { do: 'effect' }>): Promise<Done> => {
  const c = wearer(o.id, primary()) ?? mainTrack(get().project).clips.find((x) => !!wearer(o.id, x) && wearer(o.id, x)!.id === x.id); if (!c) throw new No(wantsClip(o.id), ['open media']);
  const n = lacks(c, o.id), tick = setInterval(() => { const j = trackState().job; if (j && n) busy(FINDING[n], j.at); }, 150); let why = ''; if (n) busy(FINDING[n]); halt = () => trackState().job?.stop();
  try { const ok = await putOn(c, o.id, o.amount ?? 0.6, (m) => { why = m; }); going(); if (!ok) throw new No(why || 'Stopped. Nothing was changed.'); } finally { clearInterval(tick); }
  return { say: `Effect “${EFFECTS.find((e) => e.id === o.id)!.name}”${where(get().project, [live(get().project, c.id)])}`, sel: [c.id] };
};
/** The background goes with the good tool: it finds the main person or thing by itself. What it cannot do is left to the quick finder for people, and said so. */
const takeOut = async (o: Extract<Op, { do: 'cutout' }>, part: Step['part']): Promise<Done> => {
  const d = twin(get().project), key = (c: Clip) => `${c.assetId}|${c.kind}|${c.in.toFixed(3)}|${c.span.toFixed(3)}`, had = new Set(d.tracks.flatMap((t) => t.clips).filter((c) => c.cutout).map((c) => c.id)); doOp(d, o, env(), part);
  const all = d.tracks.flatMap((t) => t.clips).filter((c) => c.cutout && !c.matte && c.assetId), fresh = all.filter((c) => !had.has(c.id)), todo = [...new Map((fresh.length ? fresh : all).map((c) => [key(c), c])).values()], got = new Map<string, NonNullable<Awaited<ReturnType<typeof cutByItself>>>>(); player.pause();
  for (const [i, c] of todo.entries()) {
    const name = todo.length > 1 ? `Taking out the background, clip ${i + 1} of ${todo.length}` : 'Taking out the background', tick = setInterval(() => { const j = trackState().job; if (j) busy(name, j.at); }, 150); busy(name); halt = () => trackState().job?.stop();
    try { const r = await cutByItself(c); going(); if (r) got.set(key(c), r); } catch (e) { if (e instanceof Stopped) throw e; } finally { clearInterval(tick); }
  }
  return change((p) => {
    const say = doOp(p, o, env(), part), r: Done = typeof say === 'string' ? { say } : say; let rough = 0;
    for (const c of p.tracks.flatMap((t) => t.clips)) if (c.cutout && !c.matte && c.assetId && todo.some((q) => key(q) === key(c))) { const m = got.get(key(c)); if (m) { c.matte = m.id; c.cutMarks = m.marks; } else rough++; }
    return { ...r, say: `${r.say}${rough ? '. It was done with the quick finder for people. For cleaner edges choose with points under Remove BG' : got.size ? '. Under Remove BG you can correct it with points' : ''}` };
  });
};
const TABS = new Set(['adjust', 'cutout', 'crop', 'mask', 'isolate']);
const open = (panel: string): Done => {
  const phone = isPhone(); if (panel === 'record') panel = 'audio'; const c = primary() ?? mainTrack(get().project).clips.find((x) => player.now() >= x.start && player.now() < clipEnd(x));
  if (panel === 'canvas') set(phone ? { sheet: 'canvas' } : { sel: [] }); else if (TABS.has(panel)) { if (!c) throw new No('Add a video first.', ['open media']); set({ sel: [c.id] }); if (panel === 'crop') set({ mode: 'crop', sheet: null }); else set({ inspect: panel === 'isolate' && !phone ? 'audio' : panel, sheet: phone ? `i:${panel}` : null, ...(panel === 'mask' ? { mode: 'mask' as const } : {}) }); } else set({ panel, sheet: phone ? panel : null });
  return { say: '' };
};

/** Orders that change nothing in the project have no Undo. */
const FREE = new Set<Op['do']>(['undo', 'redo', 'goto', 'play', 'pause', 'select', 'open', 'export', 'help', 'template', 'cannot']);
const step = async (x: Step): Promise<Done> => {
  const o = x.op, p = get().project;
  switch (o.do) {
    case 'cutSilence': case 'cutNoise': case 'cutWords': case 'word': return cutting(o);
    case 'music': return music(o); case 'sfx': return sfx(o); case 'captions': return captions(o); case 'reel': return reel(o);
    case 'hideFace': case 'spotlight': case 'stick': case 'reframe': return people(o);
    case 'split': if (o.scenes) { const c = primary() ?? mainTrack(p).clips.find((q) => player.now() >= q.start && player.now() < clipEnd(q)); if (!c) throw new No('Add a video first.', ['open media']); set({ sel: [c.id] }); const n = mainTrack(p).clips.length; busy('Looking for scene changes'); halt = () => get().work?.stop(); await splitScenes(); going(); const m = mainTrack(get().project).clips.length - n; if (m < 1) throw new No('No scene change was found in this clip.', ['split into 3 equal parts']); return { say: `Split at ${count(m, 'scene change')}` }; } break;
    case 'beatCut': { const m = ofKind(p, 'music'); if (!m.length) throw new No('Add a song first, then the cuts can follow it.', ['add energetic music and cut to the beat']); await ears(m, true); const r = autoBeat(o.every ?? 2); if (typeof r === 'string') throw new No(r, ['split every 2 seconds', 'add energetic music']); return { say: `${count(r, 'cut')} now on the beat` }; }
    case 'cutout': return takeOut(o, x.part);
    case 'effect': if (needOf(o.id)) return dress(o); if (o.id === HIDER) { if (!hideThing(primary())) throw new No('“Blur Object” needs a video. Put the playhead on one.', ['open media']); return { say: 'Draw a frame around what should be hidden, then press Follow through the clip' }; } break;
    case 'markBeats': await ears(ofKind(p, 'music'), true); break;
    case 'duck': case 'reduceNoise': await ears(p.tracks.flatMap((t) => t.clips).filter((c) => audible(p, c) && !isMusic(p, c))); break;
    case 'fixColour': { const cs = pick(p, o.on, env(), 'all', (c) => c.kind === 'video' || c.kind === 'image'); busy('Looking at the colors'); const n = await autoColour(cs.map((c) => c.id)); if (!n) throw new No('Add a video first.', ['open media']); return { say: `Balanced light and color${where(get().project, cs.map((c) => live(get().project, c.id)))}` }; }
    case 'captionStyle': if (o.style) { if (!CAP_STYLES.some((q) => q.id === o.style)) break; return change((q) => { doOp(q, { do: 'captionStyle' }, env()); styleCaps(q, o.style!); return doOp(q, { ...o, style: undefined }, env()); }); } break;
    case 'template': { busy('Making the template'); const [{ saveEdit }, { saveTemplate }] = await Promise.all([import('../panels/Templates.tsx'), import('../panels/fx/saved.ts')]); if (!mainTrack(p).clips.length) throw new No('Add some clips first.', ['open media']); const r = saveTemplate(await saveEdit()); return { say: r.kept ? `“${r.t.name}” is saved in Templates, under Mine` : 'This browser will not keep the template after the page closes. Save it as a file in Templates' }; }
    case 'export': if (!p.tracks.some((t) => t.clips.length)) throw new No('There is nothing to export yet.', ['open media']); if (o.height) keepExport({ height: o.height }); nextExport.what = o.what ?? 'video'; set({ exportOpen: true, sheet: null }); return { say: '' };
    case 'undo': { const n = Math.min(o.times ?? 1, get().past.length); if (!n) throw new No('There is nothing to undo.'); const chosen = n === 1 && canUndo() ? last!.chosen : null; for (let i = 0; i < n; i++) undo(); if (chosen) set({ sel: chosen.filter((id) => findClip(get().project, id)) }); return { say: n > 1 ? `Took back ${n} steps` : 'Took the last change back' }; }
    case 'redo': { if (!get().future.length) throw new No('There is nothing to do again.'); for (let i = 0; i < (o.times ?? 1); i++) redo(); return { say: 'Done again' }; }
    case 'goto': { const t = moment(p, o.at, env()); player.pause(); player.seek(Math.min(t, length(p))); return { say: `At ${say(Math.min(t, length(p)))}` }; }
    case 'play': player.play(o.from !== undefined ? moment(p, o.from, env()) : undefined); return { say: 'Playing' }; case 'pause': player.pause(); return { say: 'Paused' };
    case 'select': { const cs = pick(p, o.on, env()); if (!cs.length) throw new No('There is nothing like that here.'); set({ sel: cs.map((c) => c.id) }); player.seek(cs[0].start + 0.01); return { say: `Chosen${where(p, cs)}` }; }
    case 'open': return open(o.panel); case 'help': return { say: '' }; case 'cannot': throw new No(o.why, o.near?.map((c) => c.say)); default:
  }
  return change((q) => doOp(q, o, env(), x.part));
};

// ---------- one sentence ----------

/** The last typed edit, and what was chosen before it: Undo brings both back. */
let last: { steps: Step[]; past: number; modified: number; chosen: string[] } | null = null;
const HEAVY = new Set<Op['do']>(['delete', 'keep', 'trim', 'length', 'fit', 'order', 'reel', 'clear', 'cutSilence', 'cutNoise', 'cutWords']);
const cap = (x: string) => (x ? x[0].toUpperCase() + x.slice(1) : x);
export const canUndo = () => !!last && !!get().past.length && get().past.length === last.past && get().project.modified === last.modified;

const carry = async (steps: Step[], said: string, instead: boolean, left: string[]) => {
  stopped = false; halt = null; put({ answer: null, busy: { name: 'Working', at: null } }); player.pause(); settle();
  const chosen = instead && last ? last.chosen : get().sel, id0 = get().project.modified, out: string[] = []; let bad: No | null = null, cancelled = false;
  if (instead) { undo(); set({ sel: chosen }); }
  await asOne(async () => {
    for (const x of steps) try { const d = await step(x); if (d.say) out.push(d.say); if (stopped) { cancelled = true; break; } } catch (e) {
      if (e instanceof Stopped) cancelled = true; else bad = e instanceof No ? e : new No((e as Error).message || 'That did not work.'); break;
    }
  });
  const changed = get().project.modified !== id0 && steps.some((x) => !FREE.has(x.op.do)) && !(instead && !out.length), no = bad as No | null;
  if (instead && !out.length) redo(); // the changed order did not work, so the first one stays
  halt = null;
  if (changed && out.length) last = { steps, past: get().past.length, modified: get().project.modified, chosen }; else if (!no && steps.some((x) => x.op.do === 'undo')) last = null;
  const text = [...out, ...(no ? [no.message] : []), ...(cancelled ? [out.length ? 'Stopped there' : 'Stopped. Nothing was changed'] : []), ...(left.length ? [`Did not understand “${left.join('”, “')}”`] : [])].map((t) => t.replace(/[.\s]+$/, '')).join('. ') + (out.length || no || cancelled || left.length ? '.' : '');
  const offers: Offer[] = no ? no.near : out.length && changed && /on all \d+ clips/.test(out.at(-1)!) ? [{ label: 'Only on this clip', say: 'only on this clip' }] : out.length === 1 && changed && steps.length === 1 && / on (the \w+ clip|clip \d+)/.test(out[0]) && 'on' in steps[0].op && steps[0].op.on?.who === 'it' ? [{ label: 'On all clips', say: 'on all clips' }] : [];
  put({ busy: null, check: null, answer: text ? { said, text, tone: no && !out.length ? 'no' : 'done', offers, undo: changed && out.length > 0 } : null });
  // Panels and windows take over; the field steps aside.
  if (steps.some((x) => ['open', 'export'].includes(x.op.do)) && !no && !isPhone()) set({ sheet: null });
};
/** What steps would do, tried on a copy of the project; the words typed when that cannot be told without the engine. */
const wouldBe = (steps: Step[], p: Project) => { const out: string[] = [], q = twin(p); for (const x of steps) try { out.push(doOp(q, x.op, env(), x.part).say); ops.normalize(q); } catch { return `“${steps.map((y) => y.said).filter((y, i, a) => a.indexOf(y) === i).join(', ')}”`; } return `Result: ${out.join('. ')}`; };
/** Reads a sentence and does it, or says what is missing. */
export const run = async (sentence: string, go?: Step[]) => {
  const said = sentence.trim(); if (!said || s.busy || s.check) return;
  const p = get().project, facts = factsOf(p, get().sel); if (get().work || speechState().job || trackState().job) return put({ answer: { said, text: 'Another job is still running. Wait for it or stop it first.', tone: 'no', offers: [] } });
  remember(said);
  if (go) return carry(go, said, false, []);
  const after = last ? followUp(said, last.steps, facts) : null;
  if (after?.instead && !canUndo()) { return put({ answer: { said, text: 'The video was changed since your last typed edit. Type the whole order.', tone: 'no', offers: nearest(last!.steps[0].said, facts, 2) } }); }
  const plan: Plan = after ?? understand(said, facts);
  if (plan.ask) return put({ answer: { said, text: plan.ask.question, tone: 'ask', offers: plan.ask.choices, ...(plan.ask.fill ? { fill: plan.ask.fill } : {}) } });
  if (plan.steps.some((x) => x.op.do === 'help')) return put({ answer: { said, text: 'Type what you want, in your own words. Several wishes in one sentence work too. For example:', tone: 'ask', offers: ['cut the silent parts', 'add Kannada captions', 'make it vertical', 'make it cinematic', 'add happy music', 'blur my face'].map((x) => ({ label: cap(x), say: x })) } });
  if (!plan.steps.length) return put({ answer: { said, text: `Did not understand “${said}”. Did you mean one of these?`, tone: 'ask', offers: nearest(said, facts) } });
  // One doubtful or half-read order stops the sentence before anything is changed.
  const unsure = plan.steps.some((x) => x.sure < SURE), risky = plan.left.length > 0 && plan.steps.some((x) => HEAVY.has(x.op.do));
  if (unsure || risky) {
    const offers: Offer[] = [], known = plan.steps.filter((x) => x.sure >= 0.45); if (known.length) offers.push({ label: `Do it. ${wouldBe(known, p)}`, say: said, go: known });
    return put({ answer: { said, text: risky ? `Did not understand “${plan.left.join('”, “')}”, so nothing was changed.` : `Not sure what is meant by “${plan.steps.find((x) => x.sure < SURE)!.said}”.`, tone: 'ask', offers: [...offers, ...nearest(risky ? plan.left[0] : said, facts, 2)] } });
  }
  await carry(plan.steps, said, !!plan.instead, plan.left);
};
export const takeBack = () => { if (!canUndo()) return; const { chosen } = last!; undo(); set({ sel: chosen.filter((id) => findClip(get().project, id)) }); last = null; put({ answer: { said: '', text: 'Taken back.', tone: 'done', offers: [] } }); };
