/// <reference lib="webworker" />
// The tracking worker. It looks once at every picture of a clip, or every second one on a slow phone, and answers with
// places over time. It is apart from the preview's worker, and ending it stops the work and gives all memory back.
// Nothing is stored and nothing is sent anywhere: the models know where a face is, not whose it is.
import { unpack } from '../pack.ts';
import { type Figures, figures } from './net/figure.ts';
import cpuFile from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import { Media } from '../../engine/media.ts';
import type { Found, Person, Spot } from '../../core/follow.ts';
import { makeRoom } from '../room.ts';
import type { Ort } from '../speech/graphs.ts';
import { NoNetwork, NoRoom, Shelf } from '../speech/shelf.ts';
import { type Body, BodyTracker } from './lib/body-track.js';
import { FaceTracker } from './lib/face-track.js';
import { type Wrist, HandShot, HandTracker, boxOf, wristsOf } from './hands.ts';
import { ObjectTracker, type Seen, joinTracks } from './lib/object-track.js';
import type { Box, Frame } from './lib/track-common.js';
import type { CutSize, Footage, FromTrack, Held, Ran, Tap, Taps, ToTrack } from './protocol.ts';
import { matteAt, outlinesOf, packCells, packMatte, readMatte } from '../../engine/matte.ts';
import { TIGHT, type Grid, type Rect, boundsOf, overlap, resample, spread, squareAround, trim, windowFor } from './crop.ts';
import { type Chip, graphicsHere, note, noted, onGraphics, settle } from './chip.ts';
import { Cutter, type Line, type Marked, type Rest, doubts, join, line, opened } from './cut.ts';
import { alone as one, shared, team } from './net/hands.ts';
import { program } from './net/program.ts';
import { Cutout } from './lib/cutout.js';
import { lapsClear, lapsSay } from './laps.ts';
import { Close, type Stretch, type View, type Walk, Reader, plan } from './reader.ts';
import { Brush, NO_BRUSH } from './net/brush.ts';
import { PointTracker, betterSpot, gripOf } from './point.ts';
import { Dots, Trace, squeeze } from './dots.ts';
import { followThing, frameTaps, shapeOf } from './thing.ts';
import { type Hand as Grip, type Hold, between, calm, filled, freeEnd, gripped, gripsAt, guide, handAt, heldBy, heldEnd, holdOf, look, onward, pieces, place as exact, rim, spotsOf, stickAt, tipAt, withEnd } from './stick.ts';
import { type Bar, type Lane, type Look, type Pic, type Strip, lane, strip } from './bar.ts';
import { bodySpots, faceSpots, steady } from './spots.ts';
import { HANDS, Ride, boneAt, boneOf, skin } from './ride.ts';
import { gunzip } from '../../core/unzip.ts';
declare const self: DedicatedWorkerGlobalScope;

const post = (m: FromTrack) => self.postMessage(m);
const SIZE: Record<string, number> = { 'face-finder.onnx': 131289, 'face-points.onnx': 2551406, 'body-finder.onnx': 3224386, 'body-points.onnx': 2830304, 'object-box.onnx': 227041, 'hand-finder.onnx': 2333141, 'hand-points.onnx': 5478604, 'body-points-full.bin': 4697518, 'dots.bin': 7191916 };
const NEEDS = { face: ['face-finder.onnx', 'face-points.onnx'], body: ['body-finder.onnx', 'body-points.onnx'], hands: ['hand-finder.onnx', 'hand-points.onnx'], object: ['object-box.onnx'] } as const;
/** Files that get much smaller when packed. Sizes above are those of the unpacked ones. */
const PACKED = new Set(['body-finder.onnx', 'hand-points.onnx']);
let base = '';

const load = async (name: string) => {
  const late = new Error('This tool could not be loaded. Check the connection and try again.'); let b = new Uint8Array();
  // A file that arrives short is asked for once more before anybody hears of it.
  for (let i = 0; i < 2 && b.length !== SIZE[name]; i++) {
    let r: Response; try { r = await fetch(new URL(`models/tracking/${name}${PACKED.has(name) ? '.gz' : ''}`, base), { credentials: 'same-origin' }); } catch { if (i) throw late; continue; }
    if (!r.ok) throw late; const raw = new Uint8Array(await r.arrayBuffer()); b = new Uint8Array(await gunzip(raw).catch(() => new Uint8Array())); if (b.length !== SIZE[name]) console.info(`track: ${name} came with ${raw.length} bytes, ${b.length} of ${SIZE[name]} inside, ${r.headers.get('content-length')} said, begins ${[...raw.slice(0, 4)].join(' ')}`);
  }
  if (b.length !== SIZE[name]) throw new Error('This tool arrived incomplete. Try again.');
  return unpack(b);
};
let runtime: Promise<Ort> | null = null;
const engine = () => (runtime ??= (async () => {
  // The same file as the captions use, kept in the same place.
  const bytes = await new Shelf(base).file(cpuFile, () => {}), ort = (await import('onnxruntime-web/wasm')) as unknown as Ort;
  makeRoom(); ort.env.logLevel = 'error'; ort.env.wasm.wasmBinary = bytes.buffer as ArrayBuffer;
  ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.max(1, Math.min(2, (navigator.hardwareConcurrency || 2) - 1)) : 1; // more than two brought nothing
  return ort;
})().catch((e) => { runtime = null; throw e; }));
const TOOLS = { face: FaceTracker, body: BodyTracker, hands: HandTracker, object: ObjectTracker };
type Tools = { face: FaceTracker; body: BodyTracker; hands: HandTracker; object: ObjectTracker };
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

/** The network that knows a marked spot again. Without it, the follower does the work alone. */
let dots: Promise<Dots> | null = null;
const dotsOf = async (id: number): Promise<Dots | null> => { if (!dots) { post({ type: 'stage', id, stage: 'fetch', done: 0, total: SIZE['dots.bin'] }); dots = load('dots.bin').then((b) => Dots.create(b)); } try { return await dots; } catch (e) { dots = null; console.info('point: without the network:', String(e).slice(0, 200)); return null; } };

/** Closes a tool, so that its room in the engine's memory, which never shrinks, serves the next one. */
const letGo = async (k: keyof Tools) => { const t = open[k]; delete open[k]; try { const x = (await t) as unknown as Record<string, { release?: () => Promise<void> }>; for (const s of Object.values(x)) await s?.release?.(); } catch { /* it never opened */ } };

const handsOf = (b: Body): Grip[] => HANDS.map((n) => boneOf(b, n)).filter((h) => h.seen > 0.15);
let held: { id: string; m: Media } | null = null;
/** The larger body model finds wrists better. Only for hands, and not on weak devices. */
let strong: Promise<BodyTracker> | null = null;
const wristTool = async (fine: boolean, id: number) => { if (!fine) return tool('body', id); strong ??= engine().then((ort) => BodyTracker.create(ort, (n) => load(n === 'body-points.onnx' ? 'body-points-full.bin' : n), { executionProviders: ['wasm'] })); strong.catch(() => { strong = null; }); return strong; };
const media = async (f: Footage) => { if (held?.id !== f.id) { held?.m.close(); held = null; held = { id: f.id, m: await Media.open(f.file, f.info.name, f.id, f.info) }; } if (!held.m.packets) throw new Error('Only a video can be followed.'); return held.m; };

const find = async (m: Extract<ToTrack, { type: 'find' }>) => {
  const t = m.what === 'object' || m.what === 'point' ? null : await tool(m.what, m.id), v = await media(m.from), s = await plan(v, m.t, m.t + 0.05, 1), r = new Reader(v, { t: s.t.slice(0, 1), use: [0] }, m.side), out: Box[] = [];
  for await (const p of r.forward(0, 0)) {
    if (t instanceof HandTracker) out.push(...await hands(t, p, m.id, m.side >= 960));
    if (t instanceof FaceTracker) for (const f of await t.find(p, { side: 640 })) out.push(f.box);
    // A body is found by its hips and its height; the frame shown is a standing person's.
    if (t instanceof BodyTracker) for (const b of (await t.find(p, m.near ? { at: { cx: m.near[0] * r.k, cy: m.near[1] * r.k, size: Math.max(m.near[2] * 2.6, 60) * r.k } } : {})).slice(0, m.sure ? 4 : 8)) {
      if (!m.sure) { const h = b.roi.size / 2.5; out.push([b.roi.cx - h * 0.45, b.roi.cy - h, b.roi.cx + h * 0.45, b.roi.cy + h]); continue; }
      t.reset(); t.roi = b.roi; const q = await t.next(p, { smooth: false }); t.reset(); if (!q || q.score < 0.7) continue; const X: number[] = [], Y: number[] = []; for (let i = 0; i < 33; i++) if (q.seen[i] > 0.4) { X.push(q.points[3 * i]); Y.push(q.points[3 * i + 1]); } if (X.length < 9) continue;
      const x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y), h = Math.max(y1 - y0, (x1 - x0) * 0.6), box: Box = [x0 - h * 0.08, y0 - h * 0.1, x1 + h * 0.08, y1 + h * 0.03]; /* the joints end at the eyes and the ankles */
      if (!out.some((o) => Math.abs(o[0] + o[2] - box[0] - box[2]) < h * 0.4 && Math.abs(o[1] + o[3] - box[1] - box[3]) < h * 0.4)) out.push(box);
    }
  }
  return out.map((b) => b.map((x) => x / r.k) as Box);
};
/** Hands in one picture: those with points, and the wrists of a person whose hands are too small or dark to read. */
const hands = async (t: HandTracker, p: Frame, id: number, fine: boolean): Promise<Box[]> => {
  let l = await t.look(p); const out: Box[] = [], add = (x: number, y: number, z: number) => out.push([x - z, y - z, x + z, y + z]);
  if (l.length < 2) { const b = await wristTool(fine, id); b.reset(); const w = await b.next(p, { smooth: false }), h: Wrist[] = w ? Object.values(wristsOf(w)) : []; if (h.length) l = await t.look(p, h); for (const { roi: q, seen } of h) if (seen > 0.15 && l.every((x) => Math.hypot(x.roi.cx - q.cx, x.roi.cy - q.cy) > q.size * 0.5)) add(q.cx, q.cy, q.size * 0.24); }
  for (const h of l) { const [x, y, w, k] = boxOf(h.points); add(x, y, Math.max(w, k) * 0.55); }
  return out;
};

/** The first pictures of a shot can be too rough to find anything in. Up to three at its start and end take the place next to them. */
const edges = (l: (Spot | null)[]) => { const a = l.findIndex(Boolean), b = l.findLastIndex(Boolean); if (a > 0 && a <= 3) l.fill(l[a], 0, a); if (b >= 0 && l.length - 1 - b <= 3) l.fill(l[b], b + 1); return l; };
/** Samples where each shot begins. */
const shotsOf = (t: number[], cuts: number[]) => { const half = t.length > 1 ? (t[t.length - 1] - t[0]) / (t.length - 1) / 2 : 0, out = [0]; for (const c of cuts) { const i = t.findIndex((x) => x > c - half); if (i > out[out.length - 1] && i < t.length) out.push(i); } return out; };

/** The longer side of the copy that points are followed in: `short` is wanted for the shorter one. */
const sideFor = (w: number, h: number, short: number) => Math.round((short * Math.max(w, h)) / Math.min(w, h));
/** How many pictures of the follower one look of the network takes as long as. */
const LOOK = 20;
/** A device that needs longer than this many ms for a look follows without the network: ten seconds of video would take a minute. */
const PATIENCE = 700; let slow = false;
/** How good a spot is, and where a better one is close by. */
const spotAt = async (m: Extract<ToTrack, { type: 'spot' }>): Promise<{ grip: number; better: [number, number] | null }> => {
  const v = await media(m.from), s = await plan(v, m.t, m.t + 0.05, 1), r = new Reader(v, { t: s.t.slice(0, 1), use: [0] }, sideFor(m.from.info.width, m.from.info.height, 480));
  for await (const p of r.forward(0, 0)) { const pic = { w: p.width, h: p.height, d: p.data }, x = m.x * r.k, y = m.y * r.k, grip = gripOf(pic, x, y), b = grip < 1 ? betterSpot(pic, x, y) : null; return { grip, better: b && [b[0] / r.k, b[1] / r.k] }; }
  return { grip: 1, better: null };
};
const track = async (m: Extract<ToTrack, { type: 'track' }>): Promise<{ found: Found; ms: number }> => {
  const v = await media(m.from), s: Stretch = await plan(v, m.a, m.b, m.effort.every), shots = shotsOf(s.t, m.cuts), dt = s.t.length > 1 ? ((s.t[s.t.length - 1] - s.t[0]) / (s.t.length - 1)) * m.effort.every : 1 / 30;
  if (!s.t.length) throw new Error('There is nothing to follow in this clip.');
  const people: Person[] = [], crowds: number[] = [], weak: number[] = [], marks = m.marks.map((q) => { let i = 0; for (const u of s.use) if (Math.abs(s.t[u] - q.t) < Math.abs(s.t[i] - q.t)) i = u; return { i, box: q.box, two: q.two }; }).sort((a, b) => a.i - b.i);
  let total = s.use.length, done = 0, t0 = 0, n0 = 0, told = 0;
  const tick = (n = 1) => { const now = performance.now(); done += n; if (!t0 && done >= 4) { t0 = now; n0 = done; } if (now - told > 120) { told = now; post({ type: 'stage', id: m.id, stage: 'track', done, total, ms: done > n0 + 3 && t0 ? (now - t0) / (done - n0) : undefined }); } };
  const last = (k: number) => (shots[k + 1] ?? s.t.length) - 1, inShot = (k: number) => marks.filter((q) => q.i >= shots[k] && q.i <= last(k));
  const add = (shot: number, from: number, parts: Record<string, (Spot | null)[]>) => { for (const k in parts) parts[k] = edges(steady(parts[k])); people.push({ shot, from, parts }); };
  const scaled = (q: Spot, k: number): Spot => [q[0] / k, q[1] / k, q[2] / k, q[3] / k, q[4]];

  const long = Math.max(m.from.info.width, m.from.info.height);
  /** The person that something belongs to: of those in the picture the one with the smallest `far`, under 1. The tracker stays with that one. */
  const whose = async (b: BodyTracker, p: Frame, far: (y: Body) => number): Promise<Body | null> => {
    let best: Body | null = null, off = 1, roi = b.roi; for (const d of (await b.find(p)).slice(0, 4)) { b.reset(); b.roi = d.roi; let y = await b.next(p, { dt, smooth: false }); y = (await b.next(p, { dt, smooth: false })) ?? y; const f = y ? far(y) : 1; if (f < off) { off = f; best = y; roi = b.roi; } } b.roi = roi; return best;
  };
  // A stick is only a few cells wide in an outline, and lost easily; but it is straight, and is looked for as that.
  // `start` finds it in the first picture, `rimOf` says where the marked end is there. `strong`: with the better body model.
  const thin = async (q: { i: number; box: Box }, end: number, start: (p: Pic, k: number) => Bar | null, rimOf: (b: Bar, last: boolean, k: number) => [number, number] | undefined, strong: boolean, l: (Spot | null)[], upper: (Spot | null)[], lower: (Spot | null)[], a: number): Promise<boolean> => {
    const pace = dt / m.effort.every, every = Math.max(m.effort.every, Math.round(0.1 / pace)), each = Math.max(m.effort.every, Math.round(1 / 15 / pace)), /* fifteen exact places a second, whatever is followed */ side = Math.min(long, 854), up = end >= q.i, n = Math.abs(end - q.i) + 1, no = (i: number) => (up ? q.i + i : q.i - i), use = (l: number[]) => new Reader(v, { t: s.t, use: [...l].sort((x, y) => x - y) }, side), steps = Array.from({ length: n }, (_, i) => i);
    const pic = (p: Frame) => ({ w: p.width, h: p.height, d: p.data }), run = (r: Reader) => (up ? r.forward(q.i, end) : r.backward(end, q.i)); let first: Bar | null = null; const looks: Look[] = [], short: { i: number; p: ReturnType<typeof pieces> }[] = [];
    const r1 = use(steps.filter((i) => i % every === 0 || i === n - 1).map(no));
    const body = await wristTool(strong, m.id).catch(() => null), hands = new Map<number, Grip[]>(); let owner = false;
    for await (const p of run(r1)) {
      if (!first) { first = start(pic(p), r1.k); if (!first) return false; looks.push({ i: p.i, bars: [first] }); total += Math.ceil(n / every); } else looks.push(look(pic(p), first, p.i));
      const f = first, y = !body ? null : p.i === q.i ? await whose(body, p, (y) => Math.min(...handsOf(y).map((h) => handAt(f, h)))) : owner ? await body.next(p, { dt: every * pace, smooth: false }) : null; if (y) { owner = true; const h = handsOf(y); hands.set(p.i, h); short.push({ i: p.i, p: pieces(pic(p), h) }); } tick();
    }
    if (!first) return false; const way = guide(first, looks.map((x) => gripped(x, hands.get(x.i) ?? [])), r1.w, pace), holder = (at: typeof way) => heldBy(looks.flatMap(({ i }) => { const b = at(i)?.at, h = hands.get(i); return b && h ? [{ b, h }] : []; })), g = filled(first, onward(way, looks, short, r1.w, pace, holder(way)), short, pace), got: (Bar | null)[] = new Array(n).fill(null), near = steps.filter((i) => i % each === 0 || i === n - 1); total -= Math.ceil(n / m.effort.every) - near.length;
    // The end near the hand that holds it is looked for beyond the arm.
    const held = holder(g), strips: ({ s: Strip; hold: Hold | null } | null)[] = [], free: (Lane | null)[][] = [[], []];
    for await (const p of run(use(near.map(no)))) {
      const w = g(p.i), b = w && (exact(pic(p), w, first.thick) ?? (w.room <= 6 ? w.at : null)); if (b) got[Math.abs(p.i - q.i)] = b;
      for (const n of [0, 1]) if (held !== n) free[n].push(b && lane(pic(p), b, !!n)); else { const s = b && strip(pic(p), b, !!n); strips.push(s && b ? { s, hold: holdOf(s, Math.hypot(b.x1 - b.x0, b.y1 - b.y0), gripsAt(hands, p.i, every)) } : null); } tick();
    }
    for (const n of [0, 1]) { const mark = rimOf(first, !!n, r1.k), way = each * pace, l = held === n ? heldEnd(strips, way, mark) : freeEnd(free[n], way, mark); for (const [j, e] of l.entries()) { const b = got[near[j]]; if (b && e) got[near[j]] = withEnd(b, !!n, e); } }
    for (let k = 1; k < near.length; k++) { const x = got[near[k - 1]], y = got[near[k]]; if (x && y) for (let i = near[k - 1] + 1; i < near[k]; i++) got[i] = between(x, y, (i - near[k - 1]) / (near[k] - near[k - 1])); }
    const o = spotsOf(calm(got, Math.max(2, Math.round(0.17 / pace))), first, r1.k, q.box); for (let i = 0; i < n; i++) { const j = no(i) - a; l[j] = o.object[i]; upper[j] = o.upper[i]; lower[j] = o.lower[i]; } return true;
  };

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
  } else if (m.what === 'hands') {
    const h = await tool('hands', m.id), r = new Reader(v, s, m.effort.side);
    for (let k = 0; k < shots.length; k++) {
      const a = shots[k], e = last(k), shot = new HandShot(h, async () => { const l = [await tool('body', m.id)]; if (m.effort.side >= 960) l.push(await wristTool(true, m.id)); for (const b of l) b.reset(); return l; }, e - a + 1);
      for await (const p of r.forward(a, e)) { await shot.see(p, p.i - a, dt); tick(); }
      for (const { side, parts } of shot.done()) { for (const q in parts) parts[q] = parts[q].map((x) => x && scaled(x, r.k)); add(k, a, parts); people[people.length - 1].side = side; }
    }
  } else if (m.what === 'point') {
    if (!marks.length) throw new Error('Point at a spot first.');
    const { width: W, height: H } = m.from.info, S = Math.min(W, H), r = new Reader(v, s, sideFor(W, H, m.effort.side)), z = S * 0.1; let pair = false;
    const spots = (q: (typeof marks)[0]): [number, number][] => [[(q.box[0] + q.box[2]) / 2, (q.box[1] + q.box[3]) / 2], ...(q.two ? [q.two] : [])];
    // The end of a stick has nothing to hold on to: the ground behind it changes all the time. The whole stick is followed instead.
    const ends = async (q: (typeof marks)[0], a: number, e: number, at: [number, number][], out: ({ x: number; y: number; k: number; turn: number } | null)[][]): Promise<boolean[]> => { const held = at.map(() => false); // for each spot: is it followed with its stick?
      const other: { l: (Spot | null)[]; x: number; y: number }[] = []; // the other end of the one followed first
      for (const [j, [x, y]] of at.entries()) {
        let l: (Spot | null)[] | null = other.find((f) => Math.hypot(f.x - x, f.y - y) < S * 0.06)?.l ?? null;
        if (!l) {
          const none = () => new Array<Spot | null>(e - a + 1).fill(null), upper = none(), lower = none(); let up: boolean | null = null, tip: ReturnType<typeof tipAt> = null;
          const start = (p: Pic, k: number) => { tip ??= tipAt(p, x * k, y * k); if (!tip) return null; const b = tip.bar; up = tip.last !== b.y0 <= b.y1; other[0] = { l: up ? lower : upper, x: (tip.last ? b.x0 : b.x1) / k, y: (tip.last ? b.y0 : b.y1) / k }; return b; }, rimOf = (_: Bar, last: boolean, k: number): [number, number] | undefined => (tip?.last === last ? [x * k, y * k] : undefined);
          if (!await thin(q, e, start, rimOf, true, none(), upper, lower, a) || (q.i > a && !await thin(q, a, start, rimOf, true, none(), upper, lower, a))) continue; l = up ? upper : lower;
        }
        const here = l[q.i - a]; if (!here || Math.hypot(here[0] - x, here[1] - y) > S * 0.08 || l.filter(Boolean).length < l.length * 0.4) continue; held[j] = true; out[j].splice(0, l.length, ...l.map((s) => s && { x: s[0], y: s[1], k: 1, turn: s[4] }));
      }
      return held;
    };
    total = shots.reduce((n, a, k) => n + (inShot(k).length ? s.use.filter((i) => i >= a && i <= last(k)).length : 0), 0);
    for (let k = 0; k < shots.length; k++) {
      const here = inShot(k), a = shots[k], e = last(k); if (!here.length) continue; const n = Math.max(...here.map((q) => spots(q).length)), l: ({ x: number; y: number; k: number; turn: number } | null)[][] = Array.from({ length: n }, () => new Array(e - a + 1).fill(null)); if (n > 1) pair = true;
      const free = (held: boolean[]) => Array.from({ length: n }, (_, j) => j).filter((j) => !held[j]);
      // First a few looks a second that are compared with the mark itself: they say where the spot is even after it was hidden, blurred or turned.
      const known = async (from: number, to: number, js: number[]): Promise<Trace | null> => {
        const d = m.effort.looks && !slow ? await dotsOf(m.id) : null; if (!d) return null;
        const pace = dt / m.effort.every, step = m.effort.every * Math.max(1, Math.round(1 / m.effort.looks! / dt)), at = here.filter((q) => (to < from ? q.i === from : q.i >= from) && spots(q).length === n), use = s.use.filter((i) => i >= Math.min(from, to) && i <= Math.max(from, to) && (Math.abs(i - from) % step === 0 || i === to || at.some((q) => q.i === i))); if (use.length < 3 || pace <= 0) return null;
        const c = new Reader(v, { t: s.t, use }, r.w > r.h ? r.w : r.h), way = new Trace(d, new Map(at.map((q) => [q.i, js.map((j) => [(spots(q)[j][0] * c.k) / c.w, (spots(q)[j][1] * c.k) / c.h])]))); total += use.length * LOOK; let looks = 0, best = Infinity; if (to < from) use.reverse();
        // A stretch of pictures is read first and looked at then: a video that stays open for long while the processor is busy with other things can break off.
        for (let k = 0; k < use.length; k += 48) {
          const part = use.slice(k, k + 48), a = part[0], b = part[part.length - 1], pics: { i: number; x: Uint8ClampedArray }[] = [];
          for await (const p of c.forward(Math.min(a, b), Math.max(a, b))) pics.push({ i: p.i, x: squeeze({ w: p.width, h: p.height, d: p.data }) }); if (to < from) pics.reverse();
          for (const { i, x } of pics) {
            const was = performance.now(), l = d.see(x); best = Math.min(best, performance.now() - was); if (!looks++) way.begin(l, i);
            if (looks === 3 && best > PATIENCE) { slow = true; total -= (use.length - 2) * LOOK; console.info(`point: a look takes ${Math.round(best)} ms here, without the network`); return null; }
            way.take(l, i); tick(LOOK); await new Promise((r) => setTimeout(r));
          }
        }
        way.settle(); return way;
      };
      const go = async (from: number, to: number, held: boolean[] = []) => {
        const all: PointTracker[] = [], js = free(held), way = await known(from, to, js).catch((e) => { console.info('point: without the network:', String(e).slice(0, 200)); return null; });
        for await (const p of to >= from ? r.forward(from, to) : r.backward(to, from)) {
          const pic = { w: p.width, h: p.height, d: p.data }, fix = here.find((q) => q.i === p.i);
          for (let j = 0; j < n; j++) { if (held[j]) continue; const at = fix && spots(fix)[j]; if (at) { const x = at[0] * r.k, y = at[1] * r.k; if (all[j]) all[j].again(pic, x, y); else (all[j] = new PointTracker()).start(pic, x, y); l[j][p.i - a] = { x: at[0], y: at[1], k: 1, turn: 0 }; } else if (all[j]) { 
            const q = all[j].next(pic), g = way?.where(p.i, js.indexOf(j)); if (!g) { l[j][p.i - a] = q.sure ? { x: q.x / r.k, y: q.y / r.k, k: q.k, turn: q.turn } : null; continue; }
            // Where both agree, the follower is the finer one. Where they do not, it was led away, and starts again from the look. The network
            // calls a spot hidden too soon, when it only turned or became small: a follower that sees it at about the same place is right then.
            const x = g.x * r.w, y = g.y * r.h, off = q.sure ? Math.hypot(q.x / r.w - g.x, q.y / r.h - g.y) : 1, there = g.seen > 0.5, near = off < (there ? 0.025 : 0.06); if (!there && !near) { l[j][p.i - a] = null; continue; }
            if (!near && way!.found.has(p.i)) all[j].again(pic, Math.max(2, Math.min(r.w - 3, x)), Math.max(2, Math.min(r.h - 3, y)));
            l[j][p.i - a] = { x: (near ? q.x : x) / r.k, y: (near ? q.y : y) / r.k, k: q.k, turn: q.turn };
          } }
          if (p.i !== from || to >= from) tick();
        }
      };
      const held = here.length > 1 || m.effort.side < 480 ? [] : await ends(here[0], a, e, spots(here[0]), l);
      if (l.some((_, j) => !held[j])) { total = Math.max(total, done + s.use.filter((i) => i >= a && i <= e).length); await go(here[0].i, e, held); if (here[0].i > a) await go(here[0].i, a, held); }
      add(k, a, { point: l[0].map((p, i): Spot | null => { if (!p) return null; const q = n > 1 ? l[1][i] : null; if (n > 1 && !q) return null; if (!q) return [p.x, p.y, z * p.k, z * p.k, p.turn]; const d = Math.max(4, Math.hypot(q.x - p.x, q.y - p.y)); return [(p.x + q.x) / 2, (p.y + q.y) / 2, d, d, Math.atan2(q.y - p.y, q.x - p.x)]; }) });
    }
    return { found: { what: m.what, t: s.t, shots, people, crowds, weak, ...(pair ? { pair } : {}) }, ms: done > n0 + 3 && t0 ? (performance.now() - t0) / (done - n0) : 0 };
  } else {
    const o = await tool('object', m.id), size = marks.map((q) => Math.sqrt((q.box[2] - q.box[0]) * (q.box[3] - q.box[1])));
    if (!marks.length) throw new Error('Mark the object first.');
    // The network sees the object about 64 pixels large. A copy in which it is a little larger than that loses nothing.
    const r = new Reader(v, s, Math.min(1280, Math.max(256, (long * 88) / Math.min(...size))));
    const { width: W, height: H } = m.from.info, near = Math.round(Math.min(960, Math.max(256, (long * 88) / Math.min(...size)))), step = Math.max(1, Math.round(1 / (m.effort.looks || 1) / (dt / m.effort.every)));
    // The outline model is a large file. Without it, or on a device that cannot run it, the light tracker does the work alone.
    let fine: Cutter | null = null; if (m.effort.looks) try { const p = await picture(m.from, s.t[marks[0].i]), n = await cutter(512, m.id); await chooseChip(n, () => p.v.grab([0, 0, W, H], n.k.size), m.id); work = null; n.k.memory = 4; fine = new Cutter(n.k, W, H); fine.fine = 96; } catch (e) { console.info('follow: without the outline model:', String(e).slice(0, 200)); }
    // Is it on a person? Then its bone is followed too, from the mark to `end`.
    const rider = async (q: { i: number; box: Box }, end: number): Promise<Ride | null> => {
      let b: BodyTracker; try { b = await wristTool(m.effort.side >= 720, m.id); } catch { return null; }
      const pace = dt / m.effort.every, every = Math.max(m.effort.every, Math.round(0.066 / pace)), up = end >= q.i, use: number[] = []; for (let i = q.i; up ? i <= end : i >= end; i += up ? every : -every) use.push(i); if (use[use.length - 1] !== end) use.push(end); use.sort((x, y) => x - y);
      const r = new Reader(v, { t: s.t, use }, m.effort.side), x = ((q.box[0] + q.box[2]) / 2) * r.k, y = ((q.box[1] + q.box[3]) / 2) * r.k; let ride: Ride | null = null, n = -1, gone = 0;
      for await (const p of up ? r.forward(q.i, end) : r.backward(end, q.i)) {
        if (!ride) { const y0 = await whose(b, p, (y1) => boneAt(y1, x, y)?.off ?? 1); if (!y0) return null; n = boneAt(y0, x, y)!.n; ride = new Ride(n, boneOf(y0, n, r.k), q.box, every); ride.put(p.i, boneOf(y0, n, r.k)); total += use.length; continue; }
        const y1 = await b.next(p, { dt: dt * (every / m.effort.every), smooth: false }); if (y1) { ride.put(p.i, boneOf(y1, n, r.k)); gone = 0; } else if (++gone * every * pace > 0.8) b.reset(); /* who comes back may be anywhere */ tick();
      }
      return ride;
    };
    /** Is the marked thing a hand itself? Read where it is large enough for that, else by the colour of what the outline holds. */
    const isHand = async (p: View, g: Grid, b: Box): Promise<boolean> => {
      const x = (b[0] + b[2]) / 2, y = (b[1] + b[3]) / 2, z = Math.max(b[2] - b[0], b[3] - b[1]), S = 320, near = await (await tool('hands', m.id)).look({ data: p.grab([x - z * 1.5, y - z * 1.5, z * 3, z * 3], S), width: S, height: S });
      if (near.length) return near.some((h) => { const [u, v] = boxOf(h.points); return Math.hypot(u - S / 2, v - S / 2) < S / 5; });
      const d = p.grab(g.rect, g.n); return skin(d, (i) => { const u = g.rect[0] + (((i % g.n) + 0.5) / g.n) * g.rect[2], w = g.rect[1] + ((((i / g.n) | 0) + 0.5) / g.n) * g.rect[3]; return g.v[i] > 0.5 && u > b[0] && u < b[2] && w > b[1] && w < b[3]; }) > 0.4;
    };
    /** Where the marked hand is all through a shot, and how the frame that was drawn lies on it. Hands are looked for once a shot. */
    let palms: { k: number; l: (Spot | null)[][] } | null = null;
    const inHand = async (k: number, a: number, e: number, q: { i: number; box: Box }): Promise<{ at: (Spot | null)[]; dx: number; dy: number } | null> => {
      if (palms?.k !== k) {
        const h = await tool('hands', m.id), every = m.effort.side >= 720 ? 1 : 2, use = s.use.filter((i, n) => i >= a && i <= e && (n % every === 0 || i === q.i)), r = new Reader(v, { t: s.t, use }, 960), shot = new HandShot(h, async () => { const l = [await tool('body', m.id), await wristTool(true, m.id)]; for (const b of l) b.reset(); return l; }, e - a + 1);
        for await (const p of r.forward(a, e)) { await shot.see(p, p.i - a, dt * every); tick(); } palms = { k, l: shot.done().map(({ parts }) => parts.hand.map((x) => x && scaled(x, r.k))) };
      }
      const x = (q.box[0] + q.box[2]) / 2, y = (q.box[1] + q.box[3]) / 2, z = Math.max(q.box[2] - q.box[0], q.box[3] - q.box[1]); let best: { at: (Spot | null)[]; dx: number; dy: number } | null = null, off = z;
      for (const at of palms.l) for (let j = -3; j <= 3; j++) { const p = at[q.i - a + j]; if (p && Math.hypot(x - p[0], y - p[1]) + Math.abs(j) < off) { off = Math.hypot(x - p[0], y - p[1]) + Math.abs(j); best = { at, dx: x - p[0], dy: y - p[1] }; } }
      if (best && Math.abs(best.dx) < (q.box[2] - q.box[0]) / 2 && Math.abs(best.dy) < (q.box[3] - q.box[1]) / 2) best.dx = best.dy = 0; // drawn around the hand: its middle counts. Drawn beside it, as around a watch: it keeps that distance
      return best && best.at.filter(Boolean).length > best.at.length * 0.3 ? best : null;
    };
    /** How much of an outline lies outside the frame that was drawn. */
    const beyond = (g: Grid, [x0, y0, x1, y1]: Box) => { let all = 0, out = 0; const dx = (x1 - x0) * 0.15, dy = (y1 - y0) * 0.15; for (let j = 0, i = 0; j < g.n; j++) for (let k = 0; k < g.n; k++, i++) { if (g.v[i] < 0.5) continue; all++; const x = g.rect[0] + ((k + 0.5) / g.n) * g.rect[2], y = g.rect[1] + ((j + 0.5) / g.n) * g.rect[3]; if (x < x0 - dx || x > x1 + dx || y < y0 - dy || y > y1 + dy) out++; } return all ? out / all : 0; };
    const outlined = async (c: Cutter, k: number, here: { i: number; box: Box }[], a: number, e: number) => {
      const none = () => new Array<Spot | null>(e - a + 1).fill(null), l = none(), upper = none(), lower = none(), src = new Close(v, s.t), put = (x: Map<number, Spot | null>) => { for (const [i, q] of x) if (q) l[i - a] = q; }; let place: Rect = [0, 0, W, H];
      const go = async (q: { i: number; box: Box }, end: number, fresh: boolean) => { const p = await picture(m.from, s.t[q.i]), mark = await c.mark(p.v, `f${q.i}`, frameTaps(q.box), null); const shape = shapeOf(mark.grid), at = ([x, y]: [number, number], z: number): [number, number] => [x * z, y * z]; if (shape && shape.long >= 7 && await thin(q, end, (p, z) => stickAt(p, at(shape.tips[0], z), at(shape.tips[1], z)), (b, last, z) => rim(b, q.box.map((x) => x * z) as Box, last), m.effort.side >= 720, l, upper, lower, a)) return; const ride = await rider(q, end);
        // A bare hand: the outline runs over to the sleeve and what the hand holds. The hand finder knows better.
        if (ride?.hand && await isHand(p.v, mark.grid, q.box)) { const h = await inHand(k, a, e, q); if (h) { let z = 1; for (let i = q.i; ; i += end > q.i ? 1 : -1) { const x = h.at[i - a]; z = (ride.spot(i)?.size ?? ride.spot(q.i)!.size * z) / ride.spot(q.i)!.size; if (x) l[i - a] = [x[0] + h.dx * z, x[1] + h.dy * z, (q.box[2] - q.box[0]) * z, (q.box[3] - q.box[1]) * z, 0]; if (i === end) break; } return; } }
        // A trunk or a thigh has no outline of its own: sooner or later all of the person is taken for it. Its bone alone says where it is.
        if (ride && (ride.whole || beyond(mark.grid, q.box) > 0.45)) { for (let i = q.i; ; i += end > q.i ? 1 : -1) { const x = ride.spot(i); if (x) l[i - a] = x.q; if (i === end) break; } return; }
        await mark.learn(); c.forget(); c.begin(mark, fresh); place = mark.crop; const tips = new Map<number, [Spot, Spot]>(); const went = await followThing({ ride, tips, cutter: c, light: o, views: end > q.i ? src.forward(q.i, end) : src.backward(end, q.i, () => place), mark, box: q.box, W, H, end, every: step, side: near, place: (r) => { place = r; }, tick }); ride?.fill(went, Math.round(1.5 / (dt / m.effort.every))); put(went); const t0 = tips.get(q.i), up = t0 && t0[0][1] > t0[1][1] ? 1 : 0; for (const [i, x] of tips) { upper[i - a] = x[up]; lower[i - a] = x[1 - up]; } };
      if (here[0].i > a) await go(here[0], a, true);
      for (const [j, q] of here.entries()) await go(q, here[j + 1]?.i ?? e, !j);
      // Something long, such as a stick, also has two ends to hold on to.
      const n = l.filter(Boolean).length; add(k, a, { object: l, ...(upper.filter(Boolean).length > n * 0.5 ? { upper, lower } : {}) });
    };
    const run = async (from: { i: number; box: Box }, to: number): Promise<Map<number, Seen>> => {
      const out = new Map<number, Seen>(), up = to >= from.i, put = (i: number, q: Seen) => out.set(i, { ...q, box: q.box.map((x) => x / r.k) as Box });
      let first = true;
      for await (const p of up ? r.forward(from.i, to) : r.backward(to, from.i)) { if (first) { first = false; const box = from.box.map((x) => x * r.k) as Box; o.start(p, box); put(p.i, { box, score: 1, lost: false }); } else { put(p.i, await o.next(p, { dt, smooth: false })); tick(); } }
      return out;
    };
    total = shots.reduce((n, a, k) => { const h = inShot(k); return n + (h.length ? s.use.filter((i) => i >= a && i <= last(k)).length + s.use.filter((i) => i > h[0].i && i < h[h.length - 1].i).length : 0); }, 0);
    for (let k = 0; k < shots.length; k++) {
      const here = inShot(k).map((q) => ({ i: q.i, box: q.box as Box })), a = shots[k], e = last(k); if (!here.length) continue;
      if (fine) { await outlined(fine, k, here, a, e); continue; }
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

/** The model, ready to work, and which chip it runs on. `chip` null: the graphics chip is there but has not been tried yet. */
interface Knife { size: CutSize; k: Cutout; ran: Ran; id: string; chip: Chip | null; make: () => Promise<Cutout> }
type Files = { path: string; size: number; sha256: string }[];
const shelfOf = () => new Shelf(base, 'epic-cutout-2', 'models/cutout');
const NONE = /no available backend/; // the engine itself found no memory: nothing else will work in this worker
const PHONE = /iPhone|iPad|Android|Mobile/i.test(navigator.userAgent) || navigator.maxTouchPoints > 1;
const TEAM = ((n) => (PHONE ? 0 : n >= 16 ? 4 : n >= 12 ? 3 : n >= 6 ? 2 : n >= 4 ? 1 : 0))(navigator.hardwareConcurrency || 2); // parts that remember, besides this one
const NOT_HERE = 'no-chip'; // the page then starts again without it
/** Said by the page: a phone or tablet that closes pages at a fixed amount of memory. There the graphics chip is left alone: trying
 *  it means two engines and all models twice in memory at the same moment, which is where an iPhone closed the page. */
let careful = false, alone = false, two = false, plain = false; // plain: only the general program
let knife: { size: CutSize; t: Promise<Knife> } | null = null, graphics: Promise<{ half: boolean } | null> | null = null;
const cutter = (size: Exclude<CutSize, 0>, id: number) => {
  if (knife?.size === size) return knife.t; const was = knife;
  const t = (async (): Promise<Knife> => {
    void was?.t.then((n) => n.k.release(), () => {}); // one size at a time
    const shelf = shelfOf(), r = await fetch(new URL('models/cutout/manifest.json', base), { credentials: 'same-origin' }).catch(() => null); if (!r?.ok) throw new Error('This tool could not be loaded. Check the connection and try again.');
    const list = (await r.json()) as { shared: Files; sizes: Record<string, Files> }, gpu = careful && !alone ? null : await (graphics ??= graphicsHere()), all = [...list.shared, ...list.sizes[size]], named = (n: string) => all.find((p) => p.path.endsWith(`/${n.replace('.onnx', '.bin')}`))!;
    const get = async (parts: Files) => { const total = parts.reduce((n, p) => n + p.size, 0); try { await shelf.fetch(parts, (done) => post({ type: 'stage', id, stage: 'fetch', done, total })); } catch (e) { throw e instanceof NoRoom ? new Error('There is not enough free space on this device for this tool (25 MB).') : e instanceof NoNetwork ? new Error('This tool could not be loaded. Check the connection and try again.') : e; } };
    const read = (eye: string) => (n: string) => shelf.read({ parts: [named(n === 'encoder.onnx' ? eye : n)] }).then(unpack), key = `${size}|${all.map((p) => p.sha256.slice(0, 6)).join('')}|${navigator.userAgent}`, eye = gpu?.half ? 'encoder-f16.onnx' : 'encoder.onnx';
    if (alone) { if (!gpu) throw new Error(NOT_HERE); const eye = gpu.half ? 'encoder-f16.onnx' : 'encoder.onnx'; await get([named(eye), ...list.sizes[size]]); return { size, k: await onGraphics(shelf, (n) => shelf.read({ parts: [named(n === 'encoder.onnx' ? eye : n)] }).then(unpack)), ran: { model: 'EdgeTAM', size, on: 'webgpu' }, id: '', chip: 'webgpu', make: () => Promise.reject(new Error(NOT_HERE)) }; }
    const make = async () => { await get([named(eye), ...list.sizes[size]]); return onGraphics(shelf, read(eye)); };
    let chip = gpu ? await noted(key) : 'wasm', k: Cutout | null = null;
    if (chip === 'webgpu') try { k = await make(); } catch { chip = 'wasm'; void note(key, 'wasm'); }
    if (!k) { await get([named('encoder.onnx'), ...list.sizes[size]]); const open = async (kind?: typeof shared) => Cutout.create(kind ? null : await engine(), read('encoder.onnx'), { executionProviders: ['wasm'] }, 4, kind && (async (load, n) => kind({ program: program(), eyes: await load('encoder.onnx'), mind: await load('memory-attention.onnx'), keep: await load('memory-encoder.onnx'), draw: await load('decoder.onnx'), size: n })));
      // A computer with four processors or more remembers in several parts and looks in one of its own. On a phone each part is memory it does not have.
      const more = careful ? 0 : TEAM; if (two && more) try { k = await open(team(more)); } catch (e) { if (NONE.test(String(e))) throw e; console.info('cut-out: two parts do the work:', String(e).slice(0, 160)); }
      if (two) try { k ??= await open(shared); } catch (e) { if (NONE.test(String(e))) throw e; two = false; console.info('cut-out: one part alone does the work:', String(e).slice(0, 160)); }
      if (!plain) try { k ??= await open(one); } catch (e) { if (NONE.test(String(e))) throw e; console.info('cut-out: the general program does the work:', String(e).slice(0, 160)); } k ??= await open(); } // four earlier pictures in mind instead of seven: a processor spends most of its time on them
    return { size, k, ran: { model: 'EdgeTAM', size, on: chip ?? 'wasm' }, id: key, chip, make };
  })();
  t.catch(() => { knife = null; }); knife = { size, t }; work = null; return t;
};
/** The one that cuts, kept with what it saw last, so that one more point on the same picture is quick. */
let body: Figures | null = null;
let work: { id: string; c: Cutter; n: Knife } | null = null;
/** Reads and draws beside the cut-out, where two are at work. */
let brush: Brush | null = null, brushes = true;
const cutting = async (f: Footage, size: CutSize, id: number) => { const n = await cutter(size || (!careful && f.info.kind === 'image' ? 768 : 512), id); if (work?.id !== f.id || work.n !== n) { work = { id: f.id, c: new Cutter(n.k, f.info.width, f.info.height), n }; work.c.close = TIGHT; work.c.again = true; }
  if (n.chip === 'wasm') { n.k.memory = 3; work.c.rests = 1; } // the processor remembers fewer pictures, and not each calm one
  if (fine) work.c.fine = fine; return { c: work.c, n, ran: n.ran }; };
/** Found out once: how many pictures a second get an outline of their own, and in how many cells movement is looked for. */
let most: 0 | 62 | 31 = 0, fine = 0;
/** Before a long run: is the graphics chip better at this? Tried once per device, on a picture with the object in its middle. */
const chooseChip = async (n: Knife, px: () => Uint8ClampedArray, id: number) => {
  if (n.chip) return; post({ type: 'stage', id, stage: 'open', done: 0, total: 1, ran: { ...n.ran, on: 'webgpu' } });
  const s = await settle(n.id, n.k, n.make, px()); n.chip = s.chip; n.ran.on = s.chip; if (s.ms) console.info(`cut-out: ${s.chip}, a picture takes ${s.ms.map((v) => Math.round(v)).join(' ms on the graphics chip, ')} ms on the processor`);
  if (n.k !== s.k) { n.k = s.k; work = null; }
};
/** One picture that stays open: the frame shown at a moment, or a photo. */
let still: { key: string; t: number; img: ImageBitmap; v: View } | null = null;
const picture = async (f: Footage, t: number) => {
  const key = `${f.id}|${f.info.kind === 'image' ? 0 : t.toFixed(4)}`; if (still?.key === key) return still;
  still?.img.close(); still = null; const m = f.info.kind === 'image' ? null : await media(f); let at = 0, img: ImageBitmap | null = null;
  if (m) { const s = await plan(m, t, t + 0.12, 1, 240); /* one the decoder skips is stood in for by its neighbour */ for (const x of s.t.slice(0, 5)) { at = x; for await (const v of new Close(m, [x]).forward(0, 0)) img = await v.copy(); if (img) break; } } else img = await createImageBitmap(f.file);
  if (!img) throw new Error('This picture could not be read.');
  const { width: W, height: H } = f.info; return (still = { key, t: at, img, v: new Close({ info: { ...f.info, rotation: 0 } } as Media, []).view(0, img, [0, 0, W, H]) });
};
/** The outline of a file at a moment, as the model's own kind of grid. */
const earlier = async (b: Blob, f: Footage, t: number): Promise<Grid | null> => { const m = await readMatte(b), { i } = matteAt(m, t), { width: W, height: H } = f.info, [x, y, w, h] = m.rect.subarray(4 * i, 4 * i + 4), rect: Rect = [x * W, y * H, w * W, h * H], c = m.get(i); return c.some((v) => v > 127) ? spread({ rect, w: m.size[2 * i], h: m.size[2 * i + 1], cells: c }, squareAround(rect[0], rect[1], rect[0] + rect[2], rect[1] + rect[3], 1.2, 32), 192) : null; };
/** Where the thing marked on another picture is in this one: found from the first mark alone. Kept for the next point. */
let found: { key: string; grid: Grid | null } | null = null;
const fromMark = async (f: Footage, mark: Taps, c: Cutter, t: number, id: number): Promise<Grid | null> => {
  const key = JSON.stringify([f.id, mark, t]); if (found?.key === key) return found.grid; const taps = await meaning(f, mark.t, mark.taps, id), a = await picture(f, mark.t), r = await c.mark(a.v, a.key, taps, null); await r.learn(); c.begin(r, true);
  const p = await picture(f, t), all: Rect = [0, 0, f.info.width, f.info.height]; let x = await c.next(p.v, { ...r, seen: false }, all); const b = x.seen ? boundsOf(x.grid) : null; if (b) { c.begin(r, true); const y = await c.next(p.v, { ...r, seen: false }, windowFor(b, f.info.width, f.info.height)); if (y.seen) x = y; }
  found = { key, grid: b ? x.grid : null }; return found.grid;
};
const peek = async (m: Extract<ToTrack, { type: 'peek' }>) => {
  const { c, ran } = await cutting(m.from, m.size, m.id), other = m.prior?.marks?.[0], prior = m.prior?.matte ? await earlier(m.prior.matte, m.from, m.at.t) : other && Math.abs(other.t - m.at.t) > 1e-3 && !m.at.taps.some((q) => q[2] > 1) ? await fromMark(m.from, other, c, m.at.t, m.id) : null, p = await picture(m.from, m.at.t), meant = prior || other ? m.at.taps : await meaning(m.from, m.at.t, m.at.taps, m.id), r = await c.mark(p.v, p.key, meant, prior, undefined, stem(meant)), o = trim(r.grid); let n = 0; for (const v of o.cells) if (v > 127) n++;
  return { w: o.w, h: o.h, rect: o.rect, cells: o.cells, share: n ? (n / o.cells.length) * ((o.rect[2] * o.rect[3]) / (m.from.info.width * m.from.info.height)) : 0, ran, meant, one: stem(meant) };
};
const framed = (b: Box): Tap[] => [[b[0], b[1], 2], [b[2], b[3], 3], [(b[0] + b[2]) / 2, b[1] * 0.55 + b[3] * 0.45, 1]];
/** The body finder knows how tall somebody is, not how far the arms reach, and the model leaves out what lies outside a frame. So the first answer is asked for once more by points deep inside it, without a frame; if that is the same thing and only reaches further, its frame counts. */
const wide = async (m: Extract<ToTrack, { type: 'suggest' }>, b: Box): Promise<{ box: Box; taps: Tap[] }> => {
  const old = { box: b, taps: framed(b) }, { width: W, height: H } = m.from.info, { c } = await cutting(m.from, 0, m.id), p = await picture(m.from, m.t), all: Rect = [0, 0, W, H], n = 128;
  const a = (await c.mark(p.v, p.key, framed(b), null)).grid; const e = boundsOf(a); if (!e) return old; const taps = c.deep(a); if (taps.length < 2) return old;
  const g = (await c.mark(p.v, p.key, taps, null)).grid, f = boundsOf(g); if (!f) return old;
  const x = resample(a, all, n).v, y = resample(g, all, n).v; let was = 0, is = 0, both = 0; for (let i = 0; i < x.length; i++) { was += x[i]; is += y[i]; both += Math.min(x[i], y[i]); }
  if (both < was * 0.85 || is > was * 1.5) return old; const r = Math.max(f[2] - f[0], f[3] - f[1]) * 0.02, box: Box = [Math.max(0, f[0] - r), Math.max(0, f[1] - r), Math.min(W, f[2] + r), Math.min(H, f[3] + r)];
  return { box, taps: [[box[0], box[1], 2], [box[2], box[3], 3], ...c.deep(g)] };
};
/** The people in a picture: frames around bodies, and of who shows only the upper part, a point on the face and one on the chest. Kept for the picture that is open. */
let folk: { key: string; bodies: Box[]; faces: { box: Box; taps: Tap[] }[] | null } | null = null;
const people = async (f: Footage, t: number, faces: boolean, id: number) => {
  const { width: W, height: H } = f.info, p = await picture(f, t), n = 640, s = Math.max(W, H), all: Rect = [(W - s) / 2, (H - s) / 2, s, s], k = s / n, inside = (b: Box): Box => [Math.max(0, all[0] + b[0] * k), Math.max(0, all[1] + b[1] * k), Math.min(W, all[0] + b[2] * k), Math.min(H, all[1] + b[3] * k)];
  const pic = folk?.key === p.key && (!faces || folk.faces) ? null : { data: p.v.grab(all, n), width: n, height: n };
  if (folk?.key !== p.key) { folk = { key: p.key, bodies: (await (await tool('body', id)).find(pic!)).map(({ roi: q }): Box => { const h = q.size / 2.5; return inside([q.cx - h * 0.5, q.cy - h * 1.05, q.cx + h * 0.5, q.cy + h * 1.05]); }), faces: null }; if (careful) await letGo('body'); }
  if (faces && !folk.faces) {
    folk.faces = (await (await tool('face', id)).find(pic!, { side: 640 })).map((q) => { const b = inside(q.box), w = b[2] - b[0], h = b[3] - b[1], x = (b[0] + b[2]) / 2; return { box: [Math.max(0, x - w * 1.8), Math.max(0, b[1] - h * 0.6), Math.min(W, x + w * 1.8), Math.min(H, b[3] + h * 4)], taps: [[x, (b[1] + b[3]) / 2, 1], ...(b[3] + h * 0.9 < H ? [[x, b[3] + h * 0.9, 1]] : [])] as Tap[] }; }); if (careful) await letGo('face');
  }
  return folk;
};
/** Who or what the picture is most likely about, so that the tool can open with something already chosen. */
const suggest = async (m: Extract<ToTrack, { type: 'suggest' }>) => {
  const W = m.from.info.width, worth = (b: Box) => Math.sqrt(Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1])) * (1 - Math.abs((b[0] + b[2]) / 2 / W - 0.5)); // the largest one near the middle counts
  const box = [...(await people(m.from, m.t, false, m.id)).bodies].sort((x, y) => worth(y) - worth(x))[0]; if (box) return await wide(m, box);
  return [...(await people(m.from, m.t, true, m.id)).faces!].sort((x, y) => worth(y.box) - worth(x.box))[0] ?? { box: null, taps: [] };
};
/** A first tap on somebody means all of them. The model alone answers a single point with what lies nearest around it: the shirt, or one arm. Whoever wants only that draws a frame, or takes the rest away. */
let meant: { key: string; taps: Tap[] } | null = null;
const meaning = async (f: Footage, t: number, taps: Tap[], id: number): Promise<Tap[]> => {
  const one = taps[0]; if (!one || one[2] !== 1 || taps.some((q) => q[2] > 1)) return taps;
  const key = `${f.id}|${t.toFixed(4)}|${one}`; if (meant?.key !== key) {
    let to: Tap[] = [one]; try {
      const { c } = await cutting(f, knife?.size ?? 0, id) /* the size at work: another one would close it under the hands of whoever asks */, p = await picture(f, t), on = (g: Grid) => { // on it, or a finger's breadth beside it
        const r = Math.max(f.info.width, f.info.height) * 0.018, at = (u: number, w: number) => { const x = Math.floor(((u - g.rect[0]) / g.rect[2]) * g.n), y = Math.floor(((w - g.rect[1]) / g.rect[3]) * g.n); return x >= 0 && y >= 0 && x < g.n && y < g.n && g.v[y * g.n + x] > 0.5; };
        return at(one[0], one[1]) || [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]].some(([x, y]) => at(one[0] + x * r, one[1] + y * r)); };
      const own = (await c.mark(p.v, p.key, [one], null)).grid, all: Rect = [0, 0, f.info.width, f.info.height], a = resample(own, all, 128).v; let size = 0; for (const v of a) if (v > 0.5) size++;
      const near = (b: Box) => { const w = (b[2] - b[0]) * 0.2, h = (b[3] - b[1]) * 0.1; return one[0] > b[0] - w && one[0] < b[2] + w && one[1] > b[1] - h && one[1] < b[3] + h; };
      // The person counts when the tap is on them and what the point alone found is a part of them.
      const fits = async (taps: Tap[]) => { const g = (await c.mark(p.v, p.key, taps, null)).grid; if (!on(g)) return false; const b = resample(g, all, 128).v; let both = 0, is = 0; for (let i = 0; i < b.length; i++) if (b[i] > 0.5) { is++; if (a[i] > 0.5) both++; } return both > size * 0.6 && is > size * 1.1; };
      const who = await people(f, t, false, id); let got: Tap[] | null = null;
      for (const b of who.bodies.filter(near).sort((x, y) => (x[2] - x[0]) * (x[3] - x[1]) - (y[2] - y[0]) * (y[3] - y[1])).slice(0, 2)) { const w = await wide({ type: 'suggest', id, from: f, t }, b); if (await fits(w.taps)) { got = w.taps; break; } }
      if (!got && !who.bodies.some(near)) for (const q of (await people(f, t, true, id)).faces!.filter((x) => near(x.box)).slice(0, 2)) if (await fits(q.taps)) { got = q.taps; break; }
      if (!got) { const g = await c.around(p.v, p.key, one, own), b = g && boundsOf(g); if (b) { const r = Math.max(b[2] - b[0], b[3] - b[1]) * 0.04; got = [[Math.max(0, b[0] - r), Math.max(0, b[1] - r), 2], [Math.min(f.info.width, b[2] + r), Math.min(f.info.height, b[3] + r), 3], ...c.deep(g)]; } }
      if (got) to = got;
    } catch (e) { console.info('cut-out: the tap stays what it was:', String(e).slice(0, 120)); }
    meant = { key, taps: to };
  }
  return [...meant.taps, ...taps.slice(1)];
};
/** How many points at the start were put there for the first tap, and mean one thing together. */
const stem = (taps: Tap[]) => (meant && meant.taps.length <= taps.length && meant.taps.every((q, i) => q.every((v, k) => v === taps[i][k])) ? meant.taps.length : 1);
const SLOW = 5; // looks a second below which a swinging arm would be lost
const cut = async (m: Extract<ToTrack, { type: 'cut' }>) => {
  let { c, n, ran } = await cutting(m.from, m.size || m.back?.size || 0, m.id); const { width: W, height: H } = m.from.info, begin = await meaning(m.from, m.from.info.kind === 'image' ? 0 : m.marks[0].t, m.marks[0].taps, m.id), whole = m.one ?? stem(begin);
  if (m.from.info.kind === 'image') { const p = await picture(m.from, 0), r = await c.mark(p.v, p.key, begin, null, undefined, whole), o = trim(r.grid); return { matte: packMatte(W, H, [{ t: 0, ...o, bytes: packCells(o.cells, o.w, o.h) }]), ms: 0, gone: r.seen ? 0 : 1, looked: 1, weak: [], ran }; }
  const p0 = await picture(m.from, m.marks[0].t); most ||= c.pace(p0.v); most = 62; fine = c.fine; let r0: Marked | null = await c.mark(p0.v, p0.key, begin, null, undefined, whole); const b0 = boundsOf(r0.grid), close = () => p0.v.grab(b0 ? windowFor(b0, W, H) : [0, 0, W, H], n.k.size), used = n.k;
  await chooseChip(n, close, m.id);
  if (n.k !== used) r0 = null;
  if (alone && m.proof) {
    // The first run on this graphics chip: it must see what the processor saw, and be worth it.
    const p = m.proof, box = squareAround(p.rect[0], p.rect[1], p.rect[0] + p.rect[2], p.rect[1] + p.rect[3], 1.2, 32), like = r0 ? overlap(spread(p, box, 128), r0.grid) : 0; let ms = 0; for (let i = 0; i < 2; i++) { const a = performance.now(), f = await n.k.see(close()); await (f.feats2 as { getData?: () => Promise<unknown> }).getData?.(); n.k.free(f); ms = performance.now() - a; }
    console.info(`cut-out: the graphics chip agrees to ${(like * 100).toFixed(1)}% and looks in ${Math.round(ms)} ms`); if (like < 0.9 || ms > 700) throw new Error(NOT_HERE);
  }
  ({ c, n, ran } = await cutting(m.from, n.size, m.id));
  still?.img.close(); still = null;
  const v = await media(m.from), { t } = await plan(v, m.a, m.b, 1, most), near = new Close(v, t), N = t.length - 1, at = (x: number) => { let i = 0; for (let k = 1; k <= N; k++) if (Math.abs(t[k] - x) < Math.abs(t[i] - x)) i = k; return i; };
  if (N < 0) throw new Error('There is nothing to cut out in this clip.');
  const way = brushes ? n.k.own?.eyes?.() : undefined; brush?.close(); brush = way ? await Brush.open(m.from.file, m.from.info, m.from.id, t, way.port, way.lost) : null; const src: { forward: (a: number, b: number) => Walk; backward: (a: number, b: number, where: (n: number) => readonly number[]) => Walk } = brush ?? near;
  const marks = m.marks.map((q) => ({ i: at(q.t), taps: q.taps })), dt = N ? (t[N] - t[0]) / N : 1, fixes = new Map(marks.slice(1).map((q) => [q.i, q.taps])), order = [...new Set(marks.map((q) => q.i))].sort((a, b) => a - b);
  let base = new Map<number, Line>(); const newest = m.keepBefore ? at(m.keepBefore.t) : -1;
  if (m.keepBefore) for (const o of await outlinesOf(m.keepBefore.matte).catch(() => [])) { const i = at(o.t); if (Math.abs(t[i] - o.t) < dt) base.set(i, { ...o, t: t[i], sure: 1 }); }
  const redo = m.keepBefore && t.filter((_, i) => base.has(i) || (base.has(i - 1) && base.has(i + 1))).length > N * 0.9 && marks.some((q) => q.i === newest) && marks[0].i !== newest;
  if (!redo) base = new Map();
  // How often to look: as often as keeps the wait to a few times the clip's length, but never so seldom that a swinging arm is lost.
  // A processor looks equally often however quick it happens to be: on the 10 second clip more looks (6 to 10 a second) were no better, only slower.
  // Whoever took a foot away does not want it back: with such a point the shape of a person says nothing.
  c.left.clear(); body?.close(); body = m.marks.some((q) => q.taps.some((x) => !x[2])) ? null : await load('body-points-full.bin').then((f) => figures(f, two ? (careful ? 1 : 2) : 0)).catch(() => null); c.figure = body && body.see; c.known = (person) => { if (person) body?.more((to, port) => brush?.link(to, port)); else { body?.close(); body = null; } };
  let begun = 0, done = 0, told = 0; c.looks = c.spent = c.hits = 0; lapsClear(); const step = () => { if (m.every) return Math.max(1, Math.round((m.every * (1 / 30)) / dt)); const ms = c.looks > 2 ? c.spent / c.looks : 0, rate = !ms ? 10 : n.chip === 'wasm' ? SLOW / (c.person && !c.lost ? 1.15 : 1) : Math.max(SLOW, Math.min(careful ? 15 : 10, 4500 / ms)); return Math.max(1, Math.round(1 / rate / dt)); };
  const first = marks[0].i, after = (i: number) => order.find((x) => x > i) ?? N, before = (i: number) => [...order].reverse().find((x) => x < i) ?? 0;
  const total = redo ? after(newest) - before(newest) + 2 : N + 2 + order.reduce((n, i) => n + (i > first ? i - before(i) : i < first ? after(i) - i : 0), 0);
  const tick = () => { const now = performance.now(); if (!begun) begun = now; done++; if (now - told > 120) { told = now; post({ type: 'stage', id: m.id, stage: 'track', done: Math.min(done, total), total, ms: done > 8 ? (now - begun) / (done - 1) : undefined }); } };
  // What is finished so far can be looked at while the rest is still being worked on.
  let shown = 0; const lay = (to: Map<number, Line>) => (n: number, l: Line | null) => { if (l) to.set(n, l); else to.delete(n); }, put = (n: number, l: Line | null) => { lay(base)(n, l); if ((base.size - shown) * dt < 1.4) return; shown = base.size; let a = n, b = n; const has = (i: number) => base.has(i) || c.left.has(i); while (has(a - 1)) a--; while (has(b + 1)) b++; while (!base.has(a)) a++; while (!base.has(b)) b--; post({ type: 'part', id: m.id, from: t[a], to: t[b], matte: packMatte(W, H, Array.from({ length: b - a + 1 }, (_, k) => base.get(a + k)!).filter(Boolean)) }); };
  const mend = (not: number) => async (p: View, now: { grid: Grid; seen: boolean; crop: Rect; parts: Float32Array[] }) => { const q = p.i !== not ? fixes.get(p.i) : undefined; if (!q) return null; const x = await c.mark(p, `run${p.i}`, q, now.seen ? now.grid : null, { crop: now.crop, m: now.parts }); await x.learn(); c.forget(); c.begin(x, false); marked.set(p.i, x); return x; };
  const one = async (i: number) => { for (const k of [i, i + 1, i - 1, i + 2]) if (k >= 0 && k <= N) for await (const p of near.forward(k, k)) return { v: p, img: await p.copy() }; throw new Error('This picture could not be read.'); };
  /** From a marked picture to another one, into `to`. Corrections on the way are taken in when `fix` is set. */
  const go = async (i: number, end: number, taps: Tap[], prior: Grid | null, to: Map<number, Line>, fresh: boolean, fix: boolean, safe?: (r: () => Rest, ready: Promise<unknown>) => void) => {
    let r = r0; if (!r || prior || i !== first) { const { img } = await one(i); r = await c.mark(new Close({ info: { ...m.from.info, rotation: 0 } } as Media, []).view(i, img, [0, 0, W, H]), `run${i}`, taps, prior, undefined, stem(taps)); img.close(); }
    await r.learn(); c.forget(); c.begin(r, fresh); marked.set(i, r); if (fresh) c.back = [];
    if (end === i) { to.set(i, line(r, t[i])); return; }
    await c.run(end > i ? src.forward(i, end) : src.backward(end, i, (n) => c.coming(n)), r, t, end, step, to === base ? put : lay(to), tick, fix ? mend(i) : undefined, fix ? order : [], safe);
  };
  const marked = new Map<number, Awaited<ReturnType<Cutter['mark']>>>(), weak: number[] = [];
  /** From a correction back to the mark next to it on the other side. */
  const back = async (i: number, end: number) => { const r = marked.get(i)!, side = new Map<number, Line>(); if (i === end) return; c.begin(r, true); const views = end > i ? src.forward(i, end) : src.backward(end, i, (n) => c.coming(n)); await c.run(views, r, t, end, step, lay(side), tick); const { worst } = join(base, side, i, end); if (worst < 0.75) weak.push(t[Math.round((i + end) / 2)]); };
  if (redo) {
    const p = base.get(newest)!, prior = opened(p, squareAround(p.rect[0], p.rect[1], p.rect[0] + p.rect[2], p.rect[1] + p.rect[3], 1.2, 32), 192), taps = marks.find((q) => q.i === newest)!.taps, right = after(newest), left = before(newest), side = new Map<number, Line>();
    await go(newest, right, taps, boundsOf(prior) ? prior : null, side, true, false); if (right === N && !order.includes(N)) for (const [i, l] of side) base.set(i, l); else join(base, side, newest, right);
    await back(newest, left);
  } else {
    // A phone's browser may close the page at any moment. What is needed to go on from here is handed out every few seconds.
    let kept = performance.now(); const safe = (way: 1 | -1) => (order.length > 1 || m.keepBefore ? undefined : (r: () => Rest, ready: Promise<unknown>) => { const now = performance.now(); if (now - kept < 6000) return; kept = now; const at = done / total, rest = r(); void ready.then(() => post({ type: 'held', id: m.id, held: { key: '', way, at, size: n.size, rest, lines: [...base] } }), () => {}); });
    const old = order.length === 1 && !m.keepBefore ? m.back : undefined, rest = old?.rest as Rest | undefined; let r = null as Marked | null;
    const way = old?.way ?? 1; if (old && rest) {
      for (const [i, l] of old.lines as [number, Line][]) base.set(i, l); done = shown = base.size;
      if (way === 1 && first > 0) { r = r0; if (!r) { const p = await picture(m.from, m.marks[0].t); r = await c.mark(p.v, p.key, begin, null, undefined, whole); } await r.learn(); marked.set(first, r); } c.forget(); c.resume(rest);
      await c.run(way === 1 ? src.forward(rest.i, N) : src.backward(0, rest.i, (n) => c.coming(n)), rest.last, t, way === 1 ? N : 0, step, put, tick, undefined, [], safe(way), rest);
    } else await go(first, N, begin, null, base, true, true, safe(1));
    if (first > 0 && way === 1) { c.begin(marked.get(first)!, true); await c.run(src.backward(0, first, (n) => c.coming(n)), marked.get(first)!, t, 0, step, put, tick, mend(first), [...order].reverse(), safe(-1)); }
    if (order.length === 1) await c.returns((x, y) => (y > x ? src.forward(x, y) : src.backward(y, x, (n) => c.coming(n))), t, step, put, () => {});
    for (const i of order) if (i !== first) await back(i, i > first ? before(i) : after(i));
  }
  near.end(); brush?.close(); brush = null; c.forget(); c.figure = c.known = null; body?.close(); body = null; console.info(`cut-out: ${c.looks} looks at ${base.size} pictures, ${Math.round(c.spent / Math.max(1, c.looks))} ms each, ${ran.size} on ${ran.on}${n.k.own?.two ? `, two at work, ${c.hits} guesses right` : ''}; ${lapsSay(c.looks)}`);
  // A picture that the decoder never handed out takes the outline of its neighbour, or the thing would be gone there.
  const never = t.map((_, i) => i).filter((i) => !base.has(i) && !c.left.has(i)); if (never.length) console.info(`cut-out: ${never.length} of ${N + 1} pictures never came: ${never.slice(0, 12).join(' ')}`);
  if (!m.keepBefore) for (const i of never) for (const k of [i + 1, i - 1, i + 2, i - 2, i + 3]) { const l = base.get(k); if (l) { base.set(i, { ...l, t: t[i] }); break; } }
  const lines = [...base.keys()].sort((a, b) => a - b).map((i) => base.get(i)!);
  return { matte: packMatte(W, H, lines), ms: done > 8 ? ((performance.now() - begun) / (done - 1)) * Math.max(1, 1 / dt / 31) : 0, gone: lines.filter((l) => l.sure < 0).length, looked: c.looks + 1, weak: [...weak, ...doubts(lines)].sort((a, b) => a - b), ran };
};

self.onmessage = async (ev: MessageEvent<ToTrack>) => {
  const m = ev.data;
  if (m.type === 'look') { base = m.base; careful = !!m.careful; alone = !!m.alone; two = !!m.two; plain = !!m.plain; return; }
  /** Work that fails is done again in the next plainer way, now and from now on: two parts at once, one part, the general program; from the graphics chip to the processor. What is wrong with the video itself is not tried again. */
  const safe = async <T,>(f: () => Promise<T>): Promise<T> => {
    for (;;) try { return await f(); } catch (e) {
      const n = await knife?.t.catch(() => null), own = n?.k.own, why = String((e as Error)?.message ?? e).slice(0, 200); brush?.close(); brush = null; if (/^(This (video|picture|tool)|There is n|Only a)/.test(why)) throw e;
      if (why.startsWith(NO_BRUSH)) { brushes = false; console.info('cut-out: goes on without', why); continue; } if (own?.two) { two = false; console.info('cut-out: goes on with one part:', why); } else if (own) { plain = true; console.info('cut-out: goes on with the general program:', why); } else if (alone || n?.ran.on !== 'webgpu') throw e; else { console.info('cut-out goes back to the processor:', why); await note(n.id, 'wasm'); }
      void n!.k.release().catch(() => {}); knife = work = null; found = meant = null; still?.img.close(); still = null;
    }
  };
  try {
    if (m.type === 'find') post({ type: 'found', id: m.id, boxes: await find(m) });
    else if (m.type === 'faces') { const t = await tool('face', m.id), faces: Box[][] = []; for (const q of m.pics) faces.push((await t.find(q, { side: 640 })).map((f) => f.box)); post({ type: 'faced', id: m.id, faces }); }
    else if (m.type === 'spot') post({ type: 'spotted', id: m.id, ...(await spotAt(m)) });
    else if (m.type === 'peek') post({ type: 'peeked', id: m.id, ...(await safe(() => peek(m))) });
    else if (m.type === 'suggest') post({ type: 'suggested', id: m.id, ...(await safe(() => suggest(m))) });
    else if (m.type === 'cut') post({ type: 'cut', id: m.id, ...(await safe(() => cut(m))) });
    else post({ type: 'done', id: m.id, ...(await track(m)) });
  } catch (e) { console.warn('track', e); post({ type: 'failed', id: m.id, message: /out of memory|allocat|bad_alloc/i.test(String(e)) ? 'This device ran out of memory. Close other apps and tabs, then try again.' : String((e as Error)?.message ?? e) }); }
};
