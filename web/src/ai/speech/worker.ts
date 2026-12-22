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
import { NoNetwork, NoRoom, Shelf } from './shelf.ts';
declare const self: DedicatedWorkerGlobalScope;

const FILES = { cpu: cpuFile, gpu: gpuFile };
const post = (m: FromSpeech) => self.postMessage(m);
let shelf!: Shelf, list: Manifest = { v: 1, models: [] }, reach = { webgpu: false, memoryMB: 600 }, tight = true;
let ready: Promise<void> = Promise.resolve();
/** Models that failed on this graphics chip. */
const noChip = new Set<string>();
let kept: { key: string; graphs: Graphs } | null = null;

const useGpu = (m: SpeechModel) => reach.webgpu && m.webgpu !== 'no';
const state = async (lang: string): Promise<LangState> => {
  const c = pick(list, lang, reach);
  if (!c.model) return { lang, why: c.why };
  const m = c.model, rt = useGpu(m) ? 'gpu' : 'cpu', left = (await shelf.missing(partsOf(m, lang))).reduce((n, p) => n + p.size, 0) + ((await shelf.has(FILES[rt].split('/').pop()!)) ? 0 : RUNTIME[rt]);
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
  ort.env.wasm.wasmBinary = bytes.buffer as ArrayBuffer;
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

const start = async (m: Extract<ToSpeech, { type: 'start' }>) => {
  const c = pick(list, m.lang, reach);
  if (!c.model) throw new Error('Captions for this language are not in this version of Epic Cut.');
  const model = c.model, gpu = useGpu(model), all = (await state(m.lang)).model!.left;
  let got = 0, said = 0;
  const step = (n: number) => { got = n; if (performance.now() - said > 120) { said = performance.now(); post({ type: 'stage', id: m.id, stage: 'fetch', done: got, total: all }); } };
  if (all) post({ type: 'stage', id: m.id, stage: 'fetch', done: 0, total: all });
  await shelf.fetch(partsOf(model, m.lang), step);
  const before = got; let rt = 0;
  const ort = await load(gpu, (n) => { rt += n; step(before + rt); });
  post({ type: 'stage', id: m.id, stage: 'open', done: 0, total: 1 });
  const read = (f: string) => shelf.read(model.files[f]), total = m.stretches.reduce((n, s) => n + s.to - s.from, 0);
  let written = false;
  const hear = async (chip: boolean) => {
    const key = `${model.id}|${chip}`;
    if (kept?.key !== key) { await kept?.graphs.close(); kept = { key, graphs: new Graphs(ort, model, read, chip, tight) }; }
    const h = await hearing(model, kept.graphs, read, m.lang);
    let done = 0;
    post({ type: 'stage', id: m.id, stage: 'hear', done, total });
    for (const [i, s] of m.stretches.entries()) {
      for await (const b of listen(h, { from: s.from, to: s.to, lang: m.lang, longest: longest(model, m.lang), careful: m.careful, sound: (a, z) => sound(s.asset, a, z) })) {
        if (b.words.length) { written = true; post({ type: 'words', id: m.id, stretch: i, words: b.words }); }
        post({ type: 'stage', id: m.id, stage: 'hear', done: done + b.upTo - s.from, total });
      }
      done += s.to - s.from;
    }
  };
  try { await hear(gpu && !noChip.has(model.id)); } catch (e) {
    // Some graphics chips open a model and then fail in the middle of it. The processor is slower and always works.
    if (!kept?.graphs.gpu || written || model.webgpu === 'needed') throw e;
    console.warn('speech: the graphics chip failed, using the processor', e); noChip.add(model.id); await hear(false);
  }
};

const plainly = (e: unknown) =>
  e instanceof NoNetwork ? 'The speech model could not be downloaded. Check the connection and try again. What has already arrived is kept.'
    : e instanceof NoRoom ? 'There is not enough free space on this device for the speech model.'
      : /out of memory|allocat|bad_alloc/i.test(String(e)) ? 'This device ran out of memory while listening. Close other apps and tabs, then try again.' : (e as Error)?.message ?? String(e);

self.onmessage = async (ev: MessageEvent<ToSpeech>) => {
  const m = ev.data;
  switch (m.type) {
    case 'look': ready = look(m.base, m.memoryMB, m.tight); await ready; await tell(); break;
    case 'sound': { const f = waiting.get(m.n); waiting.delete(m.n); f?.(m); break; }
    case 'forget': { await ready; const x = list.models.find((q) => q.id === m.model); if (x) await shelf.remove(partsOf(x).map((p) => p.sha256)); await tell(); break; }
    case 'start':
      await ready;
      try { await start(m); post({ type: 'end', id: m.id }); } catch (e) { console.warn('speech', e); post({ type: 'failed', id: m.id, message: plainly(e) }); }
      await tell();
  }
};
