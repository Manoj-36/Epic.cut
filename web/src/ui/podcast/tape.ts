// Records several cameras and microphones of one computer to its disk, in files of a few minutes, and has every finished
// stretch edited while the next one is being recorded. It goes on when no window shows it. See docs/podcast-mode.md, "Live".
import { useSyncExternalStore } from 'react';
import type { Asset } from '../../core/model.ts';
import { clipEnd, mainTrack } from '../../core/model.ts';
import type { Part } from '../../core/podcast/build.ts';
import { type Grown, type LiveFile, addStretch } from '../../core/podcast/live.ts';
import type { LiveJob, LiveTold } from '../../core/podcast/live.worker.ts';
import { DELAY, type Switch, Switcher } from '../../core/podcast/switch.ts';
import type { Piece } from '../../core/podcast/worker.ts';
import type { ReelAsk, ReelTold } from '../../engine/reel.worker.ts';
import type { TapeJob } from '../../engine/tape.worker.ts';
import { cameFrom, createProject, flush } from '../home/storage.ts';
import { edit, get, importFiles, listen, listening, player, settle } from '../store.ts';

/** A camera or a microphone and whom it belongs to. */
export interface Seat { source: string; role: 'camera' | 'wide' | 'mic'; who: string; device: string; label: string }
interface Kept { id: string; at: number; seats: Seat[]; every: number; /** Seconds by which a file began sooner than planned. */ soon: Record<string, number>; /** Seconds of a pause that stay; all of them when it is large. */ pause?: number }
type Files = { seat: number; name: string; began: number }[]; // one stretch
export interface Tape {
  state: 'off' | 'on' | 'ending' | 'done'; seats: Seat[]; since: number;
  /** Seconds recorded and already edited, and how long the edited programme is. */
  edited: number; programme: number; shots: number; gone: string[]; bad: string; unsure: boolean; late: boolean /* the computer is too slow for all pictures */; /** Seconds of recording for which there is room. */ room: number; project: string;
}
const OFF: Tape = { state: 'off', seats: [], since: 0, edited: 0, programme: 0, shots: 0, gone: [], bad: '', unsure: false, late: false, room: Infinity, project: '' };
let tape = OFF; const subs = new Set<() => void>(), put = (p: Partial<Tape>) => { tape = { ...tape, ...p }; for (const f of subs) f(); };
export const useTape = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => tape);
export const forgetTape = () => { if (tape.state === 'done') put(OFF); };

const STRETCH = () => Math.max(20, Number(localStorage.getItem('epic-live-stretch')) || 300), LAP = 3, FOLDER = 'live';
type Taker = new (o: { track: MediaStreamTrack; maxBufferSize: number }) => { readable: ReadableStream<VideoFrame | AudioData> };
const taker = () => (globalThis as unknown as { MediaStreamTrackProcessor?: Taker }).MediaStreamTrackProcessor;
export const canRecord = () => !!navigator.mediaDevices?.getUserMedia && !!taker() && typeof VideoEncoder !== 'undefined' && !!navigator.storage?.getDirectory && 'locks' in navigator;

// ---------- the disk ----------
let disk: Worker | null = null, jobs = 0; const waits = new Map<number, { ok: () => void; no: (e: Error) => void }>();
type Job<T> = T extends unknown ? Omit<T, 'id'> : never;
const write = (m: Job<TapeJob>) => new Promise<void>((ok, no) => {
  if (!disk) { disk = new Worker(new URL('../../engine/tape.worker.ts', import.meta.url), { type: 'module' }); disk.onmessage = (e: MessageEvent<{ id: number; bad?: string }>) => { const w = waits.get(e.data.id); waits.delete(e.data.id); if (e.data.bad) { const x = new Error(e.data.bad); x.name = e.data.bad; w?.no(x); } else w?.ok(); }; }
  const id = ++jobs; waits.set(id, { ok, no }); disk.postMessage({ ...m, id });
});
const folder = async (id: string) => (await (await navigator.storage.getDirectory()).getDirectoryHandle(FOLDER)).getDirectoryHandle(id);

/** The cameras chosen so far lie in a file of their own beside the recording, so that a closed tab costs none of them. */
const noteLog = (k: Kept, log: Switch[]) => write({ path: `${FOLDER}/${k.id}/switches.json`, text: JSON.stringify(log) });
const note = (k: Kept) => write({ path: `${FOLDER}/${k.id}/about.json`, text: JSON.stringify(k) });

// ---------- editing in the background ----------
interface Desk { job: Worker; parts: Part[]; tracks: Map<string, string>; kept: Kept; line: Promise<void>; log: () => Switch[] }
let desk: Desk | null = null;
const newDesk = (kept: Kept, log: () => Switch[]): Desk => ({ job: new Worker(new URL('../../core/podcast/live.worker.ts', import.meta.url), { type: 'module' }), parts: [], tracks: new Map(), kept, line: Promise.resolve(), log });
const askDesk = (d: Desk, m: LiveJob) => new Promise<Grown>((ok, no) => {
  d.job.onmessage = (e: MessageEvent<LiveTold>) => { const x = e.data; if ('need' in x) void player.piece(x.id, x.from, x.to).catch(() => null).then((r) => d.job.postMessage({ n: x.need, x: r?.x ?? null, rate: r?.rate ?? 48000, skip: r?.skip ?? 0 } satisfies Piece, r ? [r.x.buffer] : [])); else if ('done' in x) ok(x.done); else no(new Error(x.bad)); };
  d.job.onerror = () => no(new Error('The editing stopped.')); d.job.postMessage(m);
});
/** Takes the files of one stretch into the project and lets the programme grow. */
const editStretch = async (d: Desk, list: Files, last: boolean) => {
  const dir = await folder(d.kept.id), files: LiveFile[] = [];
  for (const f of list) {
    const seat = d.kept.seats[f.seat]; let a: Asset | undefined;
    try { const h = await dir.getFileHandle(f.name), raw = await h.getFile(); if (raw.size < 2000) continue; const file = new File([raw], f.name, { type: raw.type || (seat.role === 'mic' ? 'audio/mp4' : 'video/mp4') }); cameFrom.set(file, { dir, file: h }); [a] = await importFiles([file]); } catch (e) { console.error(e); }
    if (!a || a.duration < 0.5) continue; listen(a); await listening.get(a.id);
    files.push({ id: a.id, role: seat.role, who: seat.who, source: seat.source, dur: a.duration, peaks: get().sound[a.id]?.peaks ?? null, began: f.began }); d.parts.push({ asset: a, role: seat.role, who: seat.who, source: seat.source, line: { at: f.began, k: 1 } });
  }
  if (!files.length && !last) return;
  const g = await askDesk(d, { files, last, wait: Math.min(100, STRETCH() * 0.5), log: d.log(), pause: d.kept.pause }); for (const p of d.parts) p.line = g.lines.get(p.asset.id) ?? p.line;
  if (g.cut?.keep.length) { const cut = g.cut; edit((p) => { const c = d.parts.find((x) => x.role !== 'mic')?.asset; if (c?.width && c.height && !mainTrack(p).clips.length) { const up = c.height > c.width; p.width = up ? 1080 : 1920; p.height = up ? 1920 : 1080; } addStretch(p, d.parts, cut, g.talk, d.tracks); }); settle(); const cs = mainTrack(get().project).clips; put({ edited: cut.to, programme: cs.length ? clipEnd(cs.at(-1)!) : 0, shots: cs.length, unsure: g.talk.people.length > 1 && g.talk.sure < 0.25 }); }
  if (d.parts.length > 60) d.parts.splice(0, d.parts.length - 60); // files of long ago take no part any more
};
const queue = (d: Desk, list: Files, last: boolean) => (d.line = d.line.then(() => editStretch(d, list, last)).catch((e: Error) => { console.error(e); put({ bad: last ? 'The last minutes could not be edited. The recording is complete: open it as a folder edit.' : tape.bad }); }));
const finish = async (d: Desk) => { d.job.terminate(); await flush(); for (const n of ['about', 'about.bak', 'switches', 'switches.bak']) await write({ path: `${FOLDER}/${d.kept.id}/${n}.json`, drop: true }).catch(() => {}); if (desk === d) desk = null; put({ state: 'done' }); };

// ---------- recording ----------
interface Reel { seat: number; stream: MediaStream; work: Worker; files: string[]; over: boolean }
let reels: Reel[] = [], sent = 0, unlock: (() => void) | null = null, awake: WakeLockSentinel | null = null;
/** Opens a device for looking and listening. The sound stays as it is: no noise filter, no automatic loudness, which would hide who talks. */
export const openDevice = (kind: 'video' | 'audio', device: string): Promise<MediaStream> => navigator.mediaDevices.getUserMedia(kind === 'video' ? { video: { ...(device ? { deviceId: { exact: device } } : {}), width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } } } : { audio: { ...(device ? { deviceId: { exact: device } } : {}), echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
/** Room on the disk in seconds of recording, as far as the browser tells. */
export const roomFor = async (seats: Seat[]) => { const e = await navigator.storage.estimate().catch(() => null), n = seats.reduce((s, x) => s + (x.role === 'mic' ? 20000 : 1.02e6), 0); return e?.quota ? ((e.quota - (e.usage ?? 0)) * 0.95) / Math.max(1, n) : Infinity; };

// ---------- which camera is on ----------
const BEHIND = DELAY + 0.35; let sw: Switcher | null = null, begun = 0; const loud: number[] = [];
/** The switches so far, second by second of the recording, and the hand on them. `take(null)` hands back to Epic Cut. */
export const mixer = { now: () => (clock() - begun) / 1000, /** The moment the programme shows: never one that is not decided yet. */ shown: () => Math.max(0, Math.min((clock() - begun) / 1000 - BEHIND, sw?.shown ?? 0)), on: (t: number) => sw?.on(t) ?? '', hand: () => !!sw?.hand, take: (source: string | null) => { if (!sw || !desk) return; sw.take(source); void noteLog(desk.kept, sw.log).catch(() => {}); }, stream: (source: string) => reels.find((r) => tape.seats[r.seat]?.source === source)?.stream ?? null, loud: (source: string) => loud[tape.seats.findIndex((s) => s.source === source)] ?? 0 };
const nap = (ms: number) => new Promise((ok) => setTimeout(ok, ms)), clock = () => performance.timeOrigin + performance.now();
const nameOf = (s: Seat, i: number) => `${s.role === 'mic' ? 'mic' : s.role === 'wide' ? 'wide' : 'cam'}${i + 1}${s.who ? `-${s.who.replace(/[^\p{L}\p{M}\p{N}]+/gu, '_')}` : ''}`;
/** Hands over every stretch of which all devices have finished their file. */
const hand = (d: Desk) => {
  const every = d.kept.every, most = Math.max(0, ...reels.map((r) => r.files.length)), done = reels.every((r) => r.over);
  for (; sent < most && (done || (tape.state === 'on' && reels.every((r) => r.over || r.files[sent]))); sent++) queue(d, reels.flatMap((r) => (r.files[sent] ? [{ seat: r.seat, name: r.files[sent], began: sent * every - (d.kept.soon[r.files[sent]] ?? 0) }] : [])), done && sent === most - 1);
};

export const startTape = async (seats: Seat[], pause?: number): Promise<void> => {
  const open: { seat: number; stream: MediaStream }[] = [], shut = () => { for (const o of open) for (const t of o.stream.getTracks()) t.stop(); };
  try { for (const [i, s] of seats.entries()) open.push({ seat: i, stream: await openDevice(s.role === 'mic' ? 'audio' : 'video', s.device) }); } catch (e) { shut(); throw e; }
  const p = await createProject('16:9'); edit((q) => { q.name = `Live ${new Date().toLocaleDateString()}`; });
  const kept: Kept = { id: Date.now().toString(36), at: Date.now(), seats, every: STRETCH(), soon: {}, pause }, eyes = seats.filter((s) => s.role !== 'mic'), ears = seats.filter((s) => s.role === 'mic'), mine = (sw = new Switcher(ears.map((s) => s.who), eyes.map((s) => ({ source: s.source, who: s.who, wide: s.role === 'wide' })))), d = (desk = newDesk(kept, () => mine.log)); loud.length = 0; sent = 0; put({ ...OFF, seats, project: p.id });
  void navigator.locks.request(`epic-live-${kept.id}`, () => new Promise<void>((ok) => { unlock = ok; })); void navigator.storage.persist?.().catch(() => false); void navigator.wakeLock?.request('screen').then((l) => { awake = l; }, () => {});
  await note(kept); await noteLog(kept, mine.log);
  const warm: Promise<void>[] = []; reels = open.map(({ seat, stream }) => {
    const track = stream.getTracks()[0], video = seats[seat].role !== 'mic', set = track.getSettings(), r: Reel = { seat, stream, files: [], over: false, work: new Worker(new URL('../../engine/reel.worker.ts', import.meta.url), { type: 'module' }) }, taken = new (taker()!)({ track, maxBufferSize: video ? 5 : 500 /* some seconds of sound: a busy moment must not cost a word */ }).readable;
    warm.push(new Promise<void>((ok, no) => {
      const gone = (s: string) => { r.over = true; no(new Error(s)); if (tape.state === 'on' || tape.state === 'ending') { mine.lose(seats[seat].source); put(s === 'full' ? { bad: 'The disk is full. The recording has stopped; everything until now is kept.' } : { gone: [...tape.gone, seats[seat].label] }); if (s === 'full') void stopTape(); hand(d); } };
      r.work.onmessage = (e: MessageEvent<ReelTold>) => { const m = e.data; if ('warm' in m) ok(); else if ('file' in m) { r.files[m.file] = m.name; kept.soon[m.name] = m.soon; void note(kept).catch(() => {}); hand(d); } else if ('over' in m) { r.over = true; if (tape.state === 'on') { mine.lose(seats[seat].source); put({ gone: [...tape.gone, seats[seat].label] }); } hand(d); if (tape.state === 'on' && reels.every((x) => x.over)) void stopTape(); } else if ('late' in m) put({ late: true }); else if ('loud' in m) { loud[seat] = Math.max(...m.loud) / 255; mine.hear(ears.indexOf(seats[seat]), m.at, m.loud); if (m.since >= 0) mine.sound(ears.indexOf(seats[seat]), m.since, m.sound); if (tape.state === 'on' && mine.step()) void noteLog(kept, mine.log).catch(() => {}); } else gone(m.bad); }; r.work.onerror = () => gone('The recorder stopped.');
    }));
    const ask: ReelAsk = { taken, video, path: `${FOLDER}/${kept.id}/${nameOf(seats[seat], seat)}`, every: kept.every, lap: LAP, width: set.width ?? 1920, height: set.height ?? 1080 }; r.work.postMessage(ask, [taken as unknown as Transferable]); return r;
  });
  try { await Promise.race([Promise.all(warm), nap(8000).then(() => { throw new Error('A camera or microphone sends nothing.'); })]); } catch (e) { shut(); for (const r of reels) r.work.terminate(); reels = []; unlock?.(); d.job.terminate(); desk = null; await throwAway(kept.id).catch(() => {}); put(OFF); throw e; }
  const from = clock() + 150; begun = from; for (const r of reels) r.work.postMessage({ from } satisfies ReelAsk);
  addEventListener('beforeunload', warn); put({ state: 'on', since: Date.now() + 150 }); const left = () => void roomFor(seats).then((room) => put({ room })); left(); let beat = 0;
  watch = window.setInterval(() => { if (++beat % 10 === 0) left(); const now = mixer.now() - 1; if (mine.shown < now - 6 && mine.step(now)) void noteLog(kept, mine.log).catch(() => {}); }, 1000); // also when every microphone is gone
};
let watch = 0;
const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
export const stopTape = async (): Promise<void> => {
  if (tape.state !== 'on' || !desk) return; const d = desk, to = clock(); clearInterval(watch); put({ state: 'ending' }); for (const r of reels) r.work.postMessage({ to } satisfies ReelAsk);
  // What was taken before the tap may still be on its way.
  await nap(400); for (const r of reels) for (const t of r.stream.getTracks()) t.stop(); for (let i = 0; i < 100 && !reels.every((r) => r.over); i++) await nap(100); for (const r of reels) { r.over = true; r.work.terminate(); }
  hand(d); await d.line; reels = []; removeEventListener('beforeunload', warn); unlock?.(); unlock = null; void awake?.release().catch(() => {}); awake = null; await finish(d);
};

// ---------- after a closed tab ----------
/** A note beside a recording; its second copy when the first was cut off in the middle. */
const read = async <T,>(dir: FileSystemDirectoryHandle, name: string): Promise<T> => { const at = async (n: string) => JSON.parse(await (await (await dir.getFileHandle(n)).getFile()).text()) as T; return at(`${name}.json`).catch(() => at(`${name}.bak.json`)); };
export interface Found { id: string; at: number; secs: number }
/** Recordings that were cut off: the tab was closed, or the computer went out. */
export const cutOff = async (): Promise<Found[]> => {
  if (!canRecord()) return []; const out: Found[] = [];
  try {
    const top = await (await navigator.storage.getDirectory()).getDirectoryHandle(FOLDER), held = new Set((await navigator.locks.query()).held?.map((l) => l.name));
    for await (const [id, h] of (top as unknown as { entries(): AsyncIterable<[string, FileSystemHandle]> }).entries()) { if (h.kind !== 'directory' || held.has(`epic-live-${id}`)) continue; try { const k = await read<Kept>(h as FileSystemDirectoryHandle, 'about'); let end = 0; for await (const f of (h as unknown as { values(): AsyncIterable<FileSystemFileHandle> }).values()) if (!f.name.endsWith('.json')) end = Math.max(end, (await f.getFile()).lastModified); if (!end) { void throwAway(id); continue; } out.push({ id, at: k.at, secs: Math.max(0, (end - k.at) / 1000) }); } catch { /* a finished one */ } }
  } catch { /* never recorded here */ }
  return out;
};
/** Edits a recording that was cut off, from its first stretch on, into a new project. */
export const bringBack = async (id: string): Promise<void> => {
  const dir = await folder(id), kept = await read<Kept>(dir, 'about'), all: Files[] = [];
  for await (const n of (dir as unknown as { keys(): AsyncIterable<string> }).keys()) { const m = n.match(/ (\d{3,})\.\w+$/); if (!m) continue; const no = Number(m[1]) - 1, seat = kept.seats.findIndex((s, i) => n.startsWith(`${nameOf(s, i)} `)); if (seat >= 0) (all[no] ??= []).push({ seat, name: n, began: no * kept.every - (kept.soon?.[n] ?? 0) }); }
  const p = await createProject('16:9'); edit((q) => { q.name = `Live ${new Date(kept.at).toLocaleDateString()}`; });
  const log = await read<Switch[]>(dir, 'switches').catch(() => []), d = (desk = newDesk(kept, () => log)); put({ ...OFF, state: 'ending', seats: kept.seats, since: kept.at, project: p.id }); for (let i = 0; i < all.length; i++) queue(d, (all[i] ?? []).sort((a, b) => a.seat - b.seat), i === all.length - 1); await d.line; await finish(d);
};
export const throwAway = (id: string) => write({ path: `${FOLDER}/${id}`, drop: true });
