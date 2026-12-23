/// <reference lib="webworker" />
// The tracking worker. It looks once at every picture of a clip, or every second one on a slow phone, and answers with
// places over time. It is apart from the preview's worker, and ending it stops the work and gives all memory back.
// Nothing is stored and nothing is sent anywhere: the models know where a face is, not whose it is.
import cpuFile from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import { Media } from '../../engine/media.ts';
import type { Found, Person, Spot } from '../../core/follow.ts';
import type { Ort } from '../speech/graphs.ts';
import { NoNetwork, NoRoom, Shelf } from '../speech/shelf.ts';
import { BodyTracker } from './lib/body-track.js';
import { FaceTracker } from './lib/face-track.js';
import { ObjectTracker, type Seen, joinTracks } from './lib/object-track.js';
import type { Box, Frame } from './lib/track-common.js';
import type { CutSize, Footage, FromTrack, Taps, ToTrack } from './protocol.ts';
import { cellsOf, packMatte, solid } from '../../engine/matte.ts';
import { CutoutTracker } from './lib/cutout-track.js';
import { type Stretch, Reader, plan } from './reader.ts';
import { bodySpots, faceSpots, steady } from './spots.ts';
declare const self: DedicatedWorkerGlobalScope;

const post = (m: FromTrack) => self.postMessage(m);
const SIZE: Record<string, number> = { 'face-finder.onnx': 131289, 'face-points.onnx': 2551406, 'body-finder.onnx': 3224386, 'body-points.onnx': 2830304, 'object-box.onnx': 227041 };
const NEEDS = { face: ['face-finder.onnx', 'face-points.onnx'], body: ['body-finder.onnx', 'body-points.onnx'], object: ['object-box.onnx'] };
let base = '';

const load = async (name: string) => {
  let r: Response;
  try { r = await fetch(new URL(`models/tracking/${name}`, base), { credentials: 'same-origin' }); } catch { throw new Error('This tool could not be loaded. Check the connection and try again.'); }
  if (!r.ok) throw new Error('This tool could not be loaded. Check the connection and try again.');
  const b = new Uint8Array(await r.arrayBuffer()); if (b.length !== SIZE[name]) throw new Error('This tool arrived incomplete. Try again.');
  return b;
};
let runtime: Promise<Ort> | null = null;
const engine = () => (runtime ??= (async () => {
  // The same file as the captions use, kept in the same place.
  const bytes = await new Shelf(base).file(cpuFile, () => {}), ort = (await import('onnxruntime-web/wasm')) as unknown as Ort;
  ort.env.logLevel = 'error'; ort.env.wasm.wasmBinary = bytes.buffer as ArrayBuffer;
  ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.max(1, Math.min(2, (navigator.hardwareConcurrency || 2) - 1)) : 1; // more than two brought nothing
  return ort;
})().catch((e) => { runtime = null; throw e; }));
const TOOLS = { face: FaceTracker, body: BodyTracker, object: ObjectTracker };
type Tools = { face: FaceTracker; body: BodyTracker; object: ObjectTracker };
const open: { [K in keyof Tools]?: Promise<Tools[K]> } = {};
const tool = <K extends keyof Tools>(k: K, id: number): Promise<Tools[K]> => {
  let t = open[k] as Promise<Tools[K]> | undefined;
  if (!t) {
    post({ type: 'stage', id, stage: 'fetch', done: 0, total: NEEDS[k].reduce((n, f) => n + SIZE[f], 0) });
    t = engine().then((ort) => TOOLS[k].create(ort, load, { executionProviders: ['wasm'] }) as Promise<unknown>) as Promise<Tools[K]>;
    t.catch(() => { delete open[k]; }); (open as Record<string, unknown>)[k] = t;
  }
  return t;
};

let held: { id: string; m: Media } | null = null;
const media = async (f: Footage) => { if (held?.id !== f.id) { held?.m.close(); held = null; held = { id: f.id, m: await Media.open(f.file, f.info.name, f.id, f.info) }; } if (!held.m.packets) throw new Error('Only a video can be followed.'); return held.m; };

const find = async (m: Extract<ToTrack, { type: 'find' }>) => {
  const t = m.what === 'object' ? null : await tool(m.what, m.id), v = await media(m.from), s = await plan(v, m.t, m.t + 0.05, 1), r = new Reader(v, { t: s.t.slice(0, 1), use: [0] }, m.side), out: Box[] = [];
  for await (const p of r.forward(0, 0)) {
    if (t instanceof FaceTracker) for (const f of await t.find(p, { side: 640 })) out.push(f.box);
    // A body is found by its hips and its height; the frame shown is a standing person's.
    if (t instanceof BodyTracker) for (const b of (await t.find(p)).slice(0, 8)) { const h = b.roi.size / 2.5; out.push([b.roi.cx - h * 0.45, b.roi.cy - h, b.roi.cx + h * 0.45, b.roi.cy + h]); }
  }
  return out.map((b) => b.map((x) => x / r.k) as Box);
};

/** The first pictures of a shot can be too rough to find anything in. Up to three at its start and end take the place next to them. */
const edges = (l: (Spot | null)[]) => { const a = l.findIndex(Boolean), b = l.findLastIndex(Boolean); if (a > 0 && a <= 3) l.fill(l[a], 0, a); if (b >= 0 && l.length - 1 - b <= 3) l.fill(l[b], b + 1); return l; };
/** Samples where each shot begins. */
const shotsOf = (t: number[], cuts: number[]) => { const half = t.length > 1 ? (t[t.length - 1] - t[0]) / (t.length - 1) / 2 : 0, out = [0]; for (const c of cuts) { const i = t.findIndex((x) => x > c - half); if (i > out[out.length - 1] && i < t.length) out.push(i); } return out; };

const track = async (m: Extract<ToTrack, { type: 'track' }>): Promise<{ found: Found; ms: number }> => {
  const v = await media(m.from), s: Stretch = await plan(v, m.a, m.b, m.effort.every), shots = shotsOf(s.t, m.cuts), dt = s.t.length > 1 ? ((s.t[s.t.length - 1] - s.t[0]) / (s.t.length - 1)) * m.effort.every : 1 / 30;
  if (!s.t.length) throw new Error('There is nothing to follow in this clip.');
  const people: Person[] = [], crowds: number[] = [], weak: number[] = [], marks = m.marks.map((q) => { let i = 0; for (const u of s.use) if (Math.abs(s.t[u] - q.t) < Math.abs(s.t[i] - q.t)) i = u; return { i, box: q.box }; }).sort((a, b) => a.i - b.i);
  let total = s.use.length, done = 0, t0 = 0, n0 = 0, told = 0;
  const tick = () => { const now = performance.now(); done++; if (done === 4) { t0 = now; n0 = done; } if (now - told > 120) { told = now; post({ type: 'stage', id: m.id, stage: 'track', done, total, ms: done > n0 + 3 && t0 ? (now - t0) / (done - n0) : undefined }); } };
  const last = (k: number) => (shots[k + 1] ?? s.t.length) - 1, inShot = (k: number) => marks.filter((q) => q.i >= shots[k] && q.i <= last(k));
  const add = (shot: number, from: number, parts: Record<string, (Spot | null)[]>) => { for (const k in parts) parts[k] = edges(steady(parts[k])); people.push({ shot, from, parts }); };
  const scaled = (q: Spot, k: number): Spot => [q[0] / k, q[1] / k, q[2] / k, q[3] / k, q[4]];

  if (m.what === 'face') {
    const f = await tool('face', m.id), r = new Reader(v, s, m.effort.side);
    for (let k = 0; k < shots.length; k++) {
      f.cut();
      const a = shots[k], n = last(k) - a + 1; let who = new Map<number, Record<string, (Spot | null)[]>>();
      for await (const p of r.forward(a, last(k))) {
        for (const x of await f.next(p, { maxFaces: 6, dt, smooth: false })) {
          let l = who.get(x.id); if (!l) who.set(x.id, (l = {}));
          for (const [part, q] of Object.entries(faceSpots(x))) (l[part] ??= new Array(n).fill(null))[p.i - a] = scaled(q, r.k);
        }
        tick();
      }
      // One person who comes and goes gets new numbers. When there were never two at once, all of it is that person.
      const all = [...who.values()], busy = new Array(n).fill(0); for (const l of all) l.face.forEach((q, i) => { if (q) busy[i]++; });
      if (all.length > 1 && Math.max(...busy) < 2) { const one = all[0]; for (const l of all.slice(1)) for (const part in l) l[part].forEach((q, i) => { if (q) one[part][i] = q; }); who = new Map([[0, one]]); }
      for (const l of who.values()) if (l.face.filter(Boolean).length > 1 || n < 3) add(k, a, l);
    }
  } else if (m.what === 'body') {
    const b = await tool('body', m.id), r = new Reader(v, s, m.effort.side);
    for (let k = 0; k < shots.length; k++) {
      const a = shots[k], e = last(k), n = e - a + 1, l: Record<string, (Spot | null)[]> = { body: new Array(n).fill(null), head: new Array(n).fill(null), left: new Array(n).fill(null), right: new Array(n).fill(null) }, here = inShot(k), at = here[0]?.i ?? a;
      const see = async (p: Frame & { i: number }) => { const x = await b.next(p, { dt, smooth: false }); if (x) for (const [part, q] of Object.entries(bodySpots(x))) l[part][p.i - a] = q && scaled(q, r.k); tick(); };
      const begin = () => { b.reset(); if (here.length) b.start(here[0].box.map((x) => x * r.k) as Box); };
      begin(); let first = true;
      for await (const p of r.forward(at, e)) {
        if (first && !here.length && (await b.find(p)).length > 1) crowds.push(k);
        first = false; const again = here.find((q) => q.i === p.i); if (again) { b.reset(); b.start(again.box.map((x) => x * r.k) as Box); }
        await see(p);
      }
      if (at > a) { begin(); for await (const p of r.backward(a, at - 1)) await see(p); }
      if (l.body.some(Boolean)) add(k, a, l);
    }
  } else {
    const o = await tool('object', m.id), size = marks.map((q) => Math.sqrt((q.box[2] - q.box[0]) * (q.box[3] - q.box[1]))), long = Math.max(m.from.info.width, m.from.info.height);
    if (!marks.length) throw new Error('Mark the object first.');
    // The network sees the object about 64 pixels large. A copy in which it is a little larger than that loses nothing.
    const r = new Reader(v, s, Math.min(1280, Math.max(256, (long * 88) / Math.min(...size))));
    const run = async (from: { i: number; box: Box }, to: number): Promise<Map<number, Seen>> => {
      const out = new Map<number, Seen>(), up = to >= from.i, put = (i: number, q: Seen) => out.set(i, { ...q, box: q.box.map((x) => x / r.k) as Box });
      let first = true;
      for await (const p of up ? r.forward(from.i, to) : r.backward(to, from.i)) { if (first) { first = false; const box = from.box.map((x) => x * r.k) as Box; o.start(p, box); put(p.i, { box, score: 1, lost: false }); } else { put(p.i, await o.next(p, { dt, smooth: false })); tick(); } }
      return out;
    };
    total = shots.reduce((n, a, k) => { const h = inShot(k); return n + (h.length ? s.use.filter((i) => i >= a && i <= last(k)).length + s.use.filter((i) => i > h[0].i && i < h[h.length - 1].i).length : 0); }, 0);
    for (let k = 0; k < shots.length; k++) {
      const here = inShot(k).map((q) => ({ i: q.i, box: q.box as Box })), a = shots[k], e = last(k); if (!here.length) continue;
      const all = new Map<number, Seen>(), take = (x: Map<number, Seen>) => { for (const [i, q] of x) all.set(i, q); };
      if (here[0].i > a) take(await run(here[0], a));
      for (let j = 0; j + 1 < here.length; j++) {
        if (here[j].i === here[j + 1].i) continue;
        const f = await run(here[j], here[j + 1].i), b = await run(here[j + 1], here[j].i), ix = [...f.keys()].filter((i) => b.has(i)).sort((x, y) => x - y);
        joinTracks(ix.map((i) => f.get(i)!), ix.map((i) => b.get(i)!)).forEach((q, n) => { all.set(ix[n], q); if ((q.agree ?? 1) < 0.35) weak.push(ix[n]); });
      }
      take(await run(here[here.length - 1], e));
      const l: (Spot | null)[] = new Array(e - a + 1).fill(null);
      for (const [i, q] of all) if (!q.lost) l[i - a] = [(q.box[0] + q.box[2]) / 2, (q.box[1] + q.box[3]) / 2, q.box[2] - q.box[0], q.box[3] - q.box[1], 0];
      add(k, a, { object: l });
    }
  }
  return { found: { what: m.what, t: s.t, shots, people, crowds, weak: weak.sort((a, b) => a - b) }, ms: done > n0 + 3 && t0 ? (performance.now() - t0) / (done - n0) : 0 };
};

// ---------- cutting out an object ----------

let knife: { size: CutSize; t: Promise<CutoutTracker> } | null = null;
const cutter = (size: CutSize, id: number): Promise<CutoutTracker> => {
  if (knife?.size === size) return knife.t;
  const t = (async () => {
    const shelf = new Shelf(base, 'epic-cutout-1', 'models/cutout'), r = await fetch(new URL('models/cutout/manifest.json', base), { credentials: 'same-origin' }).catch(() => null); if (!r?.ok) throw new Error('This tool could not be loaded. Check the connection and try again.');
    const parts = ((await r.json()) as { sizes: Record<string, { path: string; size: number; sha256: string }[]> }).sizes[size], total = parts.reduce((n, p) => n + p.size, 0);
    try { await shelf.fetch(parts, (done) => post({ type: 'stage', id, stage: 'fetch', done, total })); } catch (e) { throw e instanceof NoRoom ? new Error('There is not enough free space on this device for this tool (21 MB).') : e instanceof NoNetwork ? new Error('This tool could not be loaded. Check the connection and try again.') : e; }
    const k = await CutoutTracker.create(await engine(), (n) => shelf.read({ parts: parts.filter((p) => p.path.endsWith(`/${n}`)) }), { executionProviders: ['wasm'] });
    // More taps on the same picture need no new look at it.
    const see = k.encode.bind(k); let px: unknown = null, last: Promise<unknown> | null = null; k.encode = (p, ch) => (p === px ? last! : ((px = p), (last = see(p, ch))));
    return k;
  })();
  t.catch(() => { knife = null; }); knife = { size, t }; return t;
};
/** The pictures of a video or a photo, pressed into the model's square. */
let still: { key: string; pic: Frame } | null = null;
const square = async (f: Footage, t: number, size: number): Promise<Frame> => {
  const key = `${f.id}|${t}|${size}`; if (still?.key === key) return still.pic; let pic: Frame | null = null;
  if (f.info.kind === 'image') { const b = await createImageBitmap(f.file), x = new OffscreenCanvas(size, size).getContext('2d', { willReadFrequently: true })!; x.imageSmoothingQuality = 'medium'; x.fillRect(0, 0, size, size); x.drawImage(b, 0, 0, size, size); b.close(); pic = x.getImageData(0, 0, size, size); } else { const v = await media(f), s = await plan(v, t, t + 0.05, 1); for await (const p of new Reader(v, { t: s.t.slice(0, 1), use: [0] }, size, true).forward(0, 0)) pic = p; }
  if (!pic) throw new Error('This picture could not be read.'); still = { key, pic }; return pic;
};
const begin = (k: CutoutTracker, p: Frame, f: Footage, m: Taps) => k.start(p.data as Uint8ClampedArray, m.taps.map(([x, y]) => [(x / f.info.width) * k.size, (y / f.info.height) * k.size]), m.taps.map((q) => q[2]));
/** The main person without any tap. */
const suggest = async (m: Extract<ToTrack, { type: 'suggest' }>) => {
  if (m.from.info.kind !== 'video') return { box: null, taps: [] };
  const W = m.from.info.width, H = m.from.info.height, all = (await find({ type: 'find', id: m.id, from: m.from, what: 'body', t: m.t, side: 640 })).map(([a, b, c, d]) => [Math.max(0, a), Math.max(0, b), Math.min(W, c), Math.min(H, d)] as Box).sort((a, b) => (b[2] - b[0]) * (b[3] - b[1]) - (a[2] - a[0]) * (a[3] - a[1])), box = all[0] ?? null;
  return { box, taps: (box ? [[box[0], box[1], 2], [box[2], box[3], 3]] : []) as Taps['taps'] };
};
const peek = async (m: Extract<ToTrack, { type: 'peek' }>) => { const p = await square(m.from, m.at.t, m.size), k = await cutter(m.size, m.id), r = await begin(k, p, m.from, m.at); let n = 0; for (const v of r.mask) if (v > 0) n++; return { side: r.side, cells: cellsOf(solid(r.mask, r.side)), share: n / r.mask.length }; };
const cut = async (m: Extract<ToTrack, { type: 'cut' }>) => {
  const k = await cutter(m.size, m.id), marks = [...m.marks].sort((a, b) => a.t - b.t); still = null;
  if (m.from.info.kind === 'image') { const r = await begin(k, await square(m.from, 0, m.size), m.from, marks[0]); return { matte: await packMatte({ side: r.side, t: Float32Array.of(0), cells: cellsOf(solid(r.mask, r.side)) }), ms: 0, gone: r.visible ? 0 : 1, looked: 1 }; }
  const v = await media(m.from), s = await plan(v, m.a, m.b, m.every || 3), r = new Reader(v, s, m.size, true), at = (t: number) => { let i = 0; for (const u of s.use) if (Math.abs(s.t[u] - t) < Math.abs(s.t[i] - t)) i = u; return i; }, from = new Map(marks.map((q) => [at(q.t), q])), first = Math.min(...from.keys()), out = new Map<number, Uint8Array>();
  let done = 0, t0 = 0, side = 0, gone = 0;
  const put = (i: number, x: Awaited<ReturnType<CutoutTracker['next']>>) => { side = x.side; if (!x.visible) { gone++; x.mask.fill(-12); } out.set(i, cellsOf(solid(x.mask, x.side))); if (++done === 1) t0 = performance.now(); post({ type: 'stage', id: m.id, stage: 'track', done, total: s.use.length, ms: done > 2 ? (performance.now() - t0) / (done - 1) : undefined }); };
  // The model remembers the object, so it also finds it again after a cut or behind something. Every further mark starts it afresh.
  let start: Frame | null = null;
  for await (const p of r.forward(first, s.t.length - 1)) { const q = from.get(p.i); if (p.i === first) start = p; put(p.i, q ? await begin(k, p, m.from, q) : await k.next(p.data as Uint8ClampedArray)); }
  if (first > 0 && start) { await begin(k, start, m.from, from.get(first)!); for await (const p of r.backward(0, first - 1)) put(p.i, await k.next(p.data as Uint8ClampedArray)); }
  const ix = [...out.keys()].sort((a, b) => a - b), n = (side * side) >> 1, cells = new Uint8Array(n * ix.length); ix.forEach((i, q) => cells.set(out.get(i)!, q * n));
  return { matte: await packMatte({ side, t: Float32Array.from(ix, (i) => s.t[i]), cells }), ms: done > 2 ? (performance.now() - t0) / (done - 1) : 0, gone, looked: done };
};

self.onmessage = async (ev: MessageEvent<ToTrack>) => {
  const m = ev.data;
  if (m.type === 'look') { base = m.base; return; }
  try {
    if (m.type === 'find') post({ type: 'found', id: m.id, boxes: await find(m) });
    else if (m.type === 'suggest') post({ type: 'suggested', id: m.id, ...(await suggest(m)) });
    else if (m.type === 'peek') post({ type: 'peeked', id: m.id, ...(await peek(m)) });
    else if (m.type === 'cut') post({ type: 'cut', id: m.id, ...(await cut(m)) });
    else post({ type: 'done', id: m.id, ...(await track(m)) });
  } catch (e) { console.warn('track', e); post({ type: 'failed', id: m.id, message: /out of memory|allocat|bad_alloc/i.test(String(e)) ? 'This device ran out of memory. Close other apps and tabs, then try again.' : String((e as Error)?.message ?? e) }); }
};
