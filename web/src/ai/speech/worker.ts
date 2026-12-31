/// <reference lib="webworker" />
// The speech worker. It is apart from the preview's worker, so the picture keeps moving while it listens, and
// ending it gives all of its memory back at once. It asks the page for sound, which reads it the way playback does.
import cpuFile from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import gpuFile from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url';
import { to16k } from './dsp.ts';
import { Graphs, type Ort } from './graphs.ts';
import { LANGS } from './languages.ts';
import { hearing, listen, longest } from './listen.ts';
import { type Manifest, RUNTIME, type SpeechModel, partsOf, pick, readManifest, sizeOf } from './manifest.ts';
import type { FromSpeech, LangState, ToSpeech } from './protocol.ts';
import { makeRoom } from '../room.ts';
import { NoNetwork, NoRoom, Shelf } from './shelf.ts';
import type { Hearing } from './whisper.ts';
declare const self: DedicatedWorkerGlobalScope;

const FILES = { cpu: cpuFile, gpu: gpuFile };
const post = (m: FromSpeech) => self.postMessage(m);
let shelf!: Shelf, list: Manifest = { v: 1, models: [] }, reach = { webgpu: false, memoryMB: 600 }, tight = true;
let ready: Promise<void> = Promise.resolve();
/** Models that failed on this graphics chip. */
const noChip = new Set<string>();
/** Models that this device could not hold after all. The next best one takes over. */
const tooBig = new Set<string>();
const best = (lang: string) => pick({ ...list, models: list.models.filter((m) => !tooBig.has(m.id)) }, lang, reach);
let kept: { key: string; graphs: Graphs } | null = null, tiny: { key: string; h: Hearing } | null = null;

const useGpu = (m: SpeechModel) => reach.webgpu && m.webgpu !== 'no';
const state = async (lang: string): Promise<LangState> => {
  const c = best(lang);
  if (!c.model) return { lang, why: c.why };
  const m = c.model, rt = useGpu(m) ? 'gpu' : 'cpu', left = (await shelf.missing(partsOf(m, lang))).reduce((n, p) => n + p.size, 0) + (m.type === 'tinyasr' || (await shelf.has(FILES[rt].split('/').pop()!)) ? 0 : RUNTIME[rt]);
  return { lang, model: { id: m.id, name: m.name, licence: m.licence, precision: m.precision, size: sizeOf(m, lang), left, score: m.scores?.[lang] } };
};
const tell = async () => post({ type: 'seen', gpu: reach.webgpu, langs: await Promise.all([...new Set([...LANGS.map((l) => l.id), ...list.models.flatMap((m) => m.languages)])].map(state)) });

const look = async (base: string, memoryMB: number, small: boolean) => {
  shelf = new Shelf(base); tight = small;
  let webgpu = false;
  try { webgpu = !!(await (navigator as { gpu?: { requestAdapter(): Promise<unknown> } }).gpu?.requestAdapter()); } catch { /* none */ }
  reach = { webgpu, memoryMB };
  try { const r = await fetch(new URL('models/speech/manifest.json', base)); if (r.ok) list = readManifest(await r.json()); } catch (e) { console.warn('speech models', e); }
  await shelf.tidy(list, [cpuFile, gpuFile]);
};

let runtime: Promise<Ort> | null = null;
const load = (gpu: boolean, got: (n: number) => void) => (runtime ??= (async () => {
  const bytes = await shelf.file(FILES[gpu ? 'gpu' : 'cpu'], got);
  const ort = (gpu ? await import('onnxruntime-web/webgpu') : await import('onnxruntime-web/wasm')) as unknown as Ort;
  ort.env.logLevel = 'error';
  makeRoom(); ort.env.wasm.wasmBinary = bytes.buffer as ArrayBuffer;
  // More threads need memory that several workers share, which browsers only give to isolated pages.
  ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1)) : 1;
  return ort;
})().catch((e) => { runtime = null; throw e; }));

const waiting = new Map<number, (m: Extract<ToSpeech, { type: 'sound' }>) => void>();
let asks = 0;
const sound = async (asset: string, from: number, to: number) => {
  const n = ++asks, m = await new Promise<Extract<ToSpeech, { type: 'sound' }>>((ok) => { waiting.set(n, ok); post({ type: 'need', n, asset, from, to }); });
  if (!m.x) throw new Error('The sound of this clip could not be read.');
  return to16k(m.x, m.rate, m.skip, Math.round((to - from) * 16000));
};

let spoke = false; // words were written in this run
let short = 0; // bytes that have to be free
/** Takes a model off the device. Models can share a part, such as the alphabet: one that another model here needs stays. */
const drop = async (m: SpeechModel) => {
  const keep = new Set<string>(); for (const x of list.models) if (x.id !== m.id) for (const l of x.languages) { const ps = partsOf(x, l); if (!(await shelf.missing(ps)).length) for (const p of ps) keep.add(p.sha256); }
  await shelf.remove(partsOf(m).map((p) => p.sha256).filter((id) => !keep.has(id)));
};
/** An older model that was only brought in for this language makes room. One that speaks another language used here stays: its spelling file tells. */
const outgrown = async (now: SpeechModel, lang: string) => {
  for (const m of list.models) if (m.id !== now.id && m.languages.includes(lang)) {
    const others = m.languages.filter((l) => l !== lang && m.files[`spelling.${l}`]); if (!others.length) continue;
    const used = await Promise.all(others.map((l) => shelf.has(m.files[`spelling.${l}`].parts[0].sha256))); if (!used.some(Boolean)) await drop(m);
  }
};

const start = async (m: Extract<ToSpeech, { type: 'start' }>) => {
  const c = best(m.lang);
  if (!c.model) throw new Error('Captions for this language are not in this version of Epic Cut.');
  const model = c.model, gpu = useGpu(model), all = (await state(m.lang)).model!.left;
  let got = 0, said = 0;
  const step = (n: number) => { got = n; if (performance.now() - said > 120) { said = performance.now(); post({ type: 'stage', id: m.id, stage: 'fetch', done: got, total: all }); } };
  if (all) post({ type: 'stage', id: m.id, stage: 'fetch', done: 0, total: all });
  short = all * 1.1; const room = await navigator.storage?.estimate?.().catch(() => null); if (all && room?.quota && room.quota - (room.usage ?? 0) < all) throw new NoRoom();
  await shelf.fetch(partsOf(model, m.lang), step); await outgrown(model, m.lang);
  const before = got; let rt = 0;
  // TinyASR brings its own engine with its files.
  const ort = model.type === 'tinyasr' ? null : await load(gpu, (n) => { rt += n; step(before + rt); });
  post({ type: 'stage', id: m.id, stage: 'open', done: 0, total: 1 });
  const read = (f: string) => shelf.read(model.files[f]), total = m.stretches.reduce((n, s) => n + s.to - s.from, 0);
  let written = false;
  const hear = async (chip: boolean) => {
    const key = `${model.id}|${chip}`;
    if (ort && kept?.key !== key) { await kept?.graphs.close(); kept = { key, graphs: new Graphs(ort, model, read, chip, tight) }; }
    if (!ort && tiny && tiny.key !== `${model.id}|${m.lang}`) { tiny.h.close?.(); tiny = null; }
    const h = tiny && !ort ? tiny.h : await hearing(model, ort ? kept!.graphs : null, read, m.lang); tiny = null; // kept only when it ends well
    let done = 0;
    post({ type: 'stage', id: m.id, stage: 'hear', done, total });
    for (const [i, s] of m.stretches.entries()) {
      for await (const b of listen(h, { from: s.from, to: s.to, lang: m.lang, longest: longest(model, m.lang), careful: m.careful, sound: (a, z) => sound(s.asset, a, z) })) {
        if (b.words.length) { written = spoke = true; post({ type: 'words', id: m.id, stretch: i, words: b.words }); }
        post({ type: 'stage', id: m.id, stage: 'hear', done: done + b.upTo - s.from, total });
      }
      done += s.to - s.from;
    }
    if (!ort) tiny = { key: `${model.id}|${m.lang}`, h };
  };
  try { await hear(gpu && !noChip.has(model.id)); } catch (e) {
    // Some graphics chips open a model and then fail in the middle of it. The processor is slower and always works.
    if (!ort || !kept?.graphs.gpu || written || model.webgpu === 'needed') throw e;
    console.warn('speech: the graphics chip failed, using the processor', e); noChip.add(model.id); await hear(false);
  }
};

const full = (e: unknown) => /out of memory|allocat|bad_alloc/i.test(String(e));
/** The large kinds are not for every computer. One without the room for them gets the next best, and is not asked again when it was the memory. */
const begin = async (m: Extract<ToSpeech, { type: 'start' }>): Promise<void> => {
  const model = best(m.lang).model; spoke = false;
  try { await start(m); } catch (e) {
    if (!model || spoke || !(e instanceof NoRoom || full(e))) throw e;
    tooBig.add(model.id); if (!best(m.lang).model) { tooBig.delete(model.id); throw e; }
    console.warn('speech: too large for this device, using the next best', model.id, e); if (full(e)) post({ type: 'less' });
    await kept?.graphs.close().catch(() => {}); kept = null; await drop(model); return begin(m);
  }
};

const plainly = (e: unknown) =>
  e instanceof NoNetwork ? 'The internet connection dropped. Check it and try again. It goes on where it stopped.'
    : e instanceof NoRoom ? `There is not enough free space on this device for these captions. Free about ${Math.max(1, Math.ceil(short / 1e8)) * 100} MB, then try again.`
      : full(e) ? 'This device ran out of memory while listening. Close other apps and tabs, then try again.' : (e as Error)?.message ?? String(e);

self.onmessage = async (ev: MessageEvent<ToSpeech>) => {
  const m = ev.data;
  switch (m.type) {
    case 'look': ready = look(m.base, m.memoryMB, m.tight); await ready; await tell(); break;
    case 'sound': { const f = waiting.get(m.n); waiting.delete(m.n); f?.(m); break; }
    case 'forget': { await ready; const x = list.models.find((q) => q.id === m.model); if (x) await drop(x); await tell(); break; }
    case 'start':
      await ready;
      try { await begin(m); post({ type: 'end', id: m.id }); } catch (e) { console.warn('speech', e); post({ type: 'failed', id: m.id, message: plainly(e) }); }
      await tell();
  }
};
