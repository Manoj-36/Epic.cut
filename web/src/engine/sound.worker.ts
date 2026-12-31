/// <reference lib="webworker" />
// Sound for the preview, in a worker of its own. Decoding and mixing never wait for a picture, so a slow graphics
// chip, a big shader or a 4K upload cannot break the sound. It always keeps a few seconds mixed ahead; after an edit
// it goes back to just past the playhead and mixes that part again, so a new volume is heard at once.
import { type Clip, type Project, clipEnd, projectDuration } from '../core/model.ts';
import { Peaks } from './analyze.ts';
import { type Device, LIMITS, guess } from './device.ts';
import { type OpenSound, askPage, openSound, tune } from './media.ts';
import { CEILING } from './loud.ts';
import { Mixer, RATE, audible } from './mixer.ts';
import { VoiceFile, voiceFiles } from './parts.ts';
import type { FromWorker, ToWorker } from './protocol.ts';

declare const self: DedicatedWorkerGlobalScope;
const post = (m: FromWorker, tr: Transferable[] = []) => self.postMessage(m, tr);
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const wall = () => performance.timeOrigin + performance.now();

const BLOCK = 4800; // a tenth of a second: the smallest piece an edit can replace
const LEAD = 2.5; // seconds kept mixed ahead
const START = 0.6; // seconds in hand before the clock may start
const JOIN = 480; // samples over which a mix made anew takes over from the old one

// ---- files ----
interface File { blob: Blob; job: Promise<void> | null; sound: OpenSound | null }
const files = new Map<string, File>();
/** Opens a file when its sound is needed for the first time. */
const open = (f: File) => (f.job ??= openSound(f.blob).then((s) => { if (gone.has(f)) s?.close(); else f.sound = s; }, (e) => { console.warn('sound', e); }));
const gone = new WeakSet<File>();
const forget = (id: string) => { const f = files.get(id); if (!f) return; gone.add(f); f.sound?.close(); files.delete(id); };

let project: Project | null = null;
const mixer = new Mixer((id) => files.get(id)?.sound?.reader ?? null);
/** Has the sound of these seconds decoded. */
const ready = async (p: Project, t: number, dur: number) => {
  const jobs: Promise<void>[] = [];
  for (const c of audible(p)) if (clipEnd(c) > t - 0.01 && c.start < t + dur) { const f = files.get(c.assetId!); if (f && !f.sound) jobs.push(open(f)); }
  if (jobs.length) await Promise.all(jobs);
  await mixer.prepare(p, t, dur);
};

// ---- playing ----
let playing = 0; // id of the current play request, 0 when paused
let clock = { t: 0, at: 0 }, running = false;
const now = () => (running ? clock.t + (wall() - clock.at) / 1000 : clock.t);
let next = 0; // the block to mix next, in samples
let far = 0; // end of what the page has been given
let version = 0; // counts edits that can be heard
let edited = -1e9;
let filling = false;
const heads = new Map<number, [Float32Array, Float32Array]>(); // how each block in hand begins, to join a new mix to it

const fill = async (id: number) => {
  if (filling) return;
  filling = true;
  try {
    while (playing === id && project) {
      // While a slider moves, only the near part is mixed anew each time.
      const lead = performance.now() - edited < 400 ? 0.7 : LEAD, p = project, f = next, v = version;
      if (f / RATE >= now() + lead || f >= Math.max((projectDuration(p) + 0.2) * RATE, far)) break;
      await ready(p, f / RATE, BLOCK / RATE);
      if (playing !== id) break;
      if (v !== version) continue; // edited meanwhile
      const [l, r] = mixer.mix(p, f, BLOCK), old = rewound ? heads.get(f) : null;
      rewound = false;
      if (old) for (let i = 0; i < JOIN; i++) { const g = i / JOIN; l[i] = old[0][i] * (1 - g) + l[i] * g; r[i] = old[1][i] * (1 - g) + r[i] * g; }
      heads.set(f, [l.slice(0, JOIN), r.slice(0, JOIN)]);
      next = f + BLOCK; far = Math.max(far, next);
      post({ type: 'audio', id, frame: f, l, r }, [l.buffer, r.buffer]);
      if (!primed && (next / RATE >= clock.t + START || next / RATE >= projectDuration(p))) { primed = true; post({ type: 'primed', id }); }
    }
  } catch (e) { console.warn('sound', e); if (!primed && playing === id) { primed = true; post({ type: 'primed', id }); } } finally { filling = false; }
  for (const k of heads.keys()) if (k < (now() - 0.5) * RATE) heads.delete(k);
};
let primed = false, rewound = false;
let timer: ReturnType<typeof setInterval> | 0 = 0;

const stop = () => { playing = 0; running = false; if (timer) clearInterval(timer); timer = 0; heads.clear(); };
const play = async (t: number, id: number) => {
  stop();
  playing = id; clock = { t, at: wall() }; primed = rewound = false;
  next = far = Math.round(t * RATE);
  while (filling) { await sleep(2); if (playing !== id) return; }
  mixer.reset();
  timer = setInterval(() => void fill(id), 100);
  void fill(id);
};

/** What of a project can be heard. Edits that leave this alone need no new mix. */
const heard = (p: Project) => JSON.stringify(audible(p).map((c: Clip) => [c.id, c.assetId, c.start, c.dur, c.in, c.span, c.speed, c.curve, c.reverse, c.keepPitch, c.volume, c.fadeIn, c.fadeOut, c.voice, c.kf.volume, c.voiceAmount, c.voiceMore, c.clean, c.enhance, c.even, c.parts && [c.parts, voiceFiles.has(c.parts.id)]]));
let sounds = '';
const changed = () => {
  const was = sounds; sounds = project ? heard(project) : '';
  if (was === sounds || !playing || !primed) return;
  version++; edited = performance.now();
  // Back to the first block that has not begun to play by the time its new version arrives.
  const start = Math.round(clock0 * RATE), at = start + Math.ceil((now() + 0.08 - start / RATE) / (BLOCK / RATE)) * BLOCK;
  if (at < next) { next = Math.max(start, at); rewound = true; }
  void fill(playing);
};
let clock0 = 0; // where this playback began: blocks are counted from here

/** Paused: has the sound around the playhead ready, so that Play answers at once. */
let resting: ReturnType<typeof setTimeout> | 0 = 0;
const rest = (t: number) => { if (resting) clearTimeout(resting); resting = setTimeout(() => { resting = 0; if (!playing && project) void ready(project, t, 1).catch(() => {}); }, 250); };
let head = 0;

// ---- calls with an answer ----
const calls: Record<string, (id: number, ...a: never[]) => Promise<unknown>> = {
  add: async (_id, aid: string, blob: Blob) => { forget(aid); files.set(aid, { blob, job: null, sound: null }); if (!playing) rest(head); return true; },
  forget: async (_id, aid: string) => { forget(aid); return true; },
  /** The voice that was found in a recording. */
  voice: async (_id, id: string, b: Blob) => { voiceFiles.set(id, await VoiceFile.open(b)); changed(); return true; },
  clear: async () => { stop(); project = null; sounds = ''; voiceFiles.clear(); for (const id of [...files.keys()]) forget(id); return true; },
  /** The waveform and the beats of a file. */
  peaks: async (id, aid: string, seconds: number) => {
    const f = files.get(aid);
    if (f) await open(f);
    const rd = f?.sound?.reader;
    if (!rd) return { peaks: new Uint8Array(0), bpm: 0, beats: [] };
    // Two seconds at a time through the same reader that playback uses, so every kind of file and browser takes one path.
    const pk = new Peaks(rd.rate), n = rd.rate * 2, l = new Float32Array(n), r = new Float32Array(n);
    let last = performance.now();
    for (let t = 0; t < seconds && !gone.has(f!); t += 2) {
      const k = Math.min(n, Math.max(1, Math.round((seconds - t) * rd.rate)));
      await rd.ensure(t, t + 1.99); rd.sample(t, 1 / rd.rate, k, l, r); pk.push(l.subarray(0, k), r.subarray(0, k));
      if (performance.now() - last > 400) { last = performance.now(); post({ type: 'progress', id, value: Uint8Array.from(pk.peaks) }); while (playing) await sleep(120); }
    }
    return { peaks: Uint8Array.from(pk.peaks), ...pk.beats() };
  },
  /** How loud a clip is with all its effects, and the gain that brings it to `to`. */
  loudness: async (id, cid: string, to: number) => {
    const p = project, c = p?.tracks.flatMap((t) => t.clips).find((x) => x.id === cid), f = c && files.get(c.assetId!); if (!p || !c || !f) return null;
    await open(f); let last = 0; return new Mixer((a) => files.get(a)?.sound?.reader ?? null).loudness(p, c, to, CEILING, (k) => { const t = performance.now(); if (t - last > 200) { last = t; post({ type: 'progress', id, value: k }); } return !gone.has(f); });
  },
  /** A stretch of one file's sound at 48 kHz, both sides, for the finder of voices. */
  sides: async (_id, aid: string, from: number, n: number) => {
    const f = files.get(aid); if (f) await open(f); const rd = f?.sound?.reader; if (!rd) return null; const l = new Float32Array(n), r = new Float32Array(n);
    await rd.ensure(from - 0.01, from + n / RATE + 0.01); rd.sample(from, 1 / RATE, n, l, r); return { l, r };
  },
  /** A stretch of one file's sound as one channel, for the speech worker. Comes with a little extra at both ends, so its resampler has something to lean on. */
  piece: async (_id, aid: string, from: number, to: number) => {
    const f = files.get(aid); if (f) await open(f);
    const rd = f?.sound?.reader;
    if (!rd) return null;
    const pad = 0.01, a = Math.round((from - pad) * rd.rate) / rd.rate, n = Math.round((to - from + pad * 2) * rd.rate), l = new Float32Array(n), r = new Float32Array(n), two = rd.rate * 2;
    for (let i = 0; i < n; i += two) { const k = Math.min(two, n - i), t = a + i / rd.rate; await rd.ensure(t, t + k / rd.rate); rd.sample(t, 1 / rd.rate, k, l, r, i); }
    for (let i = 0; i < n; i++) l[i] = (l[i] + r[i]) / 2;
    return { x: l, rate: rd.rate, skip: from - a };
  },
};

/** Decoding on the page, for browsers whose workers have no sound decoder. */
let answer: ReturnType<typeof askPage> | null = null;
const memory = (d: Device) => { tune.limits = LIMITS[d.tier]; };

self.onmessage = async (ev: MessageEvent<ToWorker>) => {
  const m = ev.data;
  switch (m.type) {
    case 'init':
      for (const k of m.without ?? []) delete (self as unknown as Record<string, unknown>)[k];
      answer = askPage((id, file, rate) => post({ type: 'needPcm', id, file, rate }, [file]));
      memory(m.device ?? guess());
      post({ type: 'ready' });
      break;
    case 'device': memory(m.device); break;
    case 'project': {
      const have = new Map(project?.tracks.flatMap((t) => t.clips.map((c) => [c.id, c] as const)));
      for (const t of m.project.tracks) t.clips = (t.clips as (Clip | string)[]).flatMap((c) => (typeof c === 'string' ? have.get(c) ?? [] : c));
      project = m.project; changed(); if (!playing) rest(head);
      break;
    }
    case 'seek': head = m.t; if (!playing) rest(head); break;
    case 'play': clock0 = head = m.t; void play(m.t, m.id); break;
    case 'sync': if (playing) { clock = { t: m.t, at: m.at }; running = true; } break;
    case 'pause': stop(); head = m.t; rest(head); break;
    case 'pcm': answer?.(m); break;
    case 'rpc':
      try { post({ type: 'reply', id: m.id, ok: true, value: await calls[m.call](m.id, ...(m.args as never[])) }); } catch (e) { post({ type: 'reply', id: m.id, ok: false, value: String((e as Error).message ?? e) }); }
      break;
  }
};
