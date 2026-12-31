// The list of speech models that come with the app (public/models/speech/manifest.json) and the choice among them.
// docs/captions.md explains every field; tools/speech-pack.mjs fills them in.
import type { MelRecipe } from './dsp.ts';

/** `wrapped`: the part is served elsewhere on the app's own host, as text (wrap.ts). `size` and `sha256` are always those of the part itself. */
export interface Part { path: string; size: number; sha256: string; wrapped?: { url: string; size: number } }
/** One file of a model, cut into parts so that no single download is large. `external`: the name under which the graph looks for its weights. */
export interface ModelFile { parts: Part[]; external?: string }
export interface Score { wer: number; cer?: number; set?: string; clips?: number }

interface Base {
  id: string;
  name: string; // the original model, shown under "About this model"
  languages: string[];
  files: Record<string, ModelFile>;
  sampleRate: 16000;
  licence: string;
  source?: string; // where the original comes from, as text
  precision: string; // int8, q4, fp16 ...
  /** `needed`: only runs on the graphics chip. `no`: must run on the processor, for example int8 graphs. */
  webgpu: 'needed' | 'yes' | 'no';
  memoryMB: number; // most memory in use while working, measured
  maxSeconds?: number; // longest piece of sound to give at once, by default 28 (whisper) or 20 (ctc)
  scores: Record<string, Score>; // measured on this very file set, by language
  first?: boolean; // chosen for its languages before the measured models, whatever their scores
}
export interface WhisperModel extends Base {
  type: 'whisper';
  /** encoder, decoder, tokenizer (tokenizer.json or vocab.json), and one entry per external weight file. */
  mel: MelRecipe;
  whisper?: {
    languageToken?: Record<string, string>; // when a fine-tuned model reuses another language's token
    plain?: boolean; // English-only models: they are not told a language or a task
    suppress?: number[]; beginSuppress?: number[];
    alignmentHeads?: [number, number][]; // [layer, head], from the model's generation config
    beam?: number;
  };
}
export interface CtcModel extends Base {
  type: 'ctc';
  /** model (or encoder and head), vocab, and if there are any, per language, a spelling file "spelling.kn" a language model "sense.kn" with its "sense.kn.words", and "english.kn" for English words in that language. */
  mel?: MelRecipe; // missing: the graph takes the wave itself
  ctc: {
    blank: number;
    space: string; // what marks a new word: "▁" at its front, or "|" or " " between
    frame: number; // seconds per output step
    even?: boolean; // wave input is brought to mean 0 and deviation 1
    columns?: Record<string, number[] | [number, number][]>; // which outputs belong to a language: [from, to) ranges
    spoken?: boolean; // writes numbers as words, as they are said: figures.ts turns them into figures
    latin?: boolean; // English words inside the language are written in small English letters
    own?: boolean; // one alphabet for all languages: only the letters of the chosen one may be written
    spelling?: { weight: number; bonus: number }; // how much the spelling file counts, by default 0.2 and 0.4
    sense?: { weight: number; readings?: number; beam?: number }; // how much the language model counts, how many readings it is asked about (24), and how widely they are searched for (64)
    beam?: number;
    drop?: string[]; // tokens that are not text, such as "<unk>"
  };
}
/** TinyASR (tinyasr.ts): its WebAssembly engine ("engine" with relaxed SIMD, "engine.simd" without), the file of its
 * family of languages ("model", .tzf, may be gzipped), the speech finder ("vad", Silero), and "english.kn" as for ctc. */
export interface TinyModel extends Base {
  type: 'tinyasr';
  tiny?: {
    beam?: number; // 1: greedy, the engine's own page uses it; 4 was better on read speech and lost words in everyday talk
    codes?: Record<string, string>; // when the file names a language otherwise than the app
  };
}
export type SpeechModel = WhisperModel | CtcModel | TinyModel;
export interface Manifest { v: 1; models: SpeechModel[] }

/** Every part of a model, or only what one language of it needs: what belongs to other languages is left out. */
export const partsOf = (m: SpeechModel, lang?: string) => Object.entries(m.files).filter(([k]) => { const l = k.match(/^(?:spelling|sense|english)\.([a-z]+)/)?.[1]; return !lang || !l || l === lang; }).flatMap(([, f]) => f.parts);
export const sizeOf = (m: SpeechModel, lang?: string) => partsOf(m, lang).reduce((n, p) => n + p.size, 0);

/** Refuses a list that would fail later in a way nobody could explain. */
export const readManifest = (raw: unknown): Manifest => {
  const m = raw as Manifest;
  if (m?.v !== 1 || !Array.isArray(m.models)) throw new Error('Captions could not be loaded. Try again.');
  for (const x of m.models) {
    const bad = (why: string) => new Error(`Captions "${x?.id ?? '?'}": ${why}`);
    if (!x.id || !Array.isArray(x.languages) || !x.languages.length) throw bad('needs an id and languages');
    if (x.type !== 'whisper' && x.type !== 'ctc' && x.type !== 'tinyasr') throw bad('unknown type');
    const need = x.type === 'whisper' ? ['encoder', 'decoder', 'tokenizer'] : x.type === 'tinyasr' ? ['engine.simd', 'model', 'vad'] : x.files?.model ? ['model', 'vocab'] : ['encoder', 'head', 'vocab'];
    for (const f of need) if (!x.files?.[f]?.parts?.length) throw bad(`the file "${f}" is missing`);
    for (const p of partsOf(x)) if (!/^[\w./-]+$/.test(p.path) || p.path.includes('..') || !(p.size > 0) || !/^[0-9a-f]{64}$/.test(p.sha256) || (p.wrapped && (!/^\/?[\w-][\w./-]*$/.test(p.wrapped.url) || p.wrapped.url.includes('..') || !(p.wrapped.size > 0)))) throw bad(`a part is not described properly: ${p.path}`);
    if (x.type === 'tinyasr' ? false : x.type === 'whisper' ? !x.mel : typeof x.ctc?.blank !== 'number' || !(x.ctc.frame > 0) || typeof x.ctc.space !== 'string' || !x.ctc.space) throw bad('its settings are not complete');
    if (x.sampleRate !== 16000) throw bad('only 16 kHz sound works');
  }
  return m;
};

export interface Reach { webgpu: boolean; memoryMB: number }
/** What captions may use, in MB. The large kinds are for computers only: a phone with much memory still gives one page little of it. */
export const roomFor = (d: { apple: boolean; phone: boolean; gb: number }) => (d.apple ? 1000 : d.gb <= 2 ? 500 : d.phone || d.gb <= 4 ? 1200 : 4000);
export type Choice = { model: SpeechModel; why?: undefined } | { model: null; why: 'none' | 'webgpu' | 'memory' };
/** The best measured model for a language that this device can run. A model without a score comes last. */
export const pick = (m: Manifest, lang: string, dev: Reach): Choice => {
  const all = m.models.filter((x) => x.languages.includes(lang));
  if (!all.length) return { model: null, why: 'none' };
  const chip = all.filter((x) => x.webgpu !== 'needed' || dev.webgpu);
  if (!chip.length) return { model: null, why: 'webgpu' };
  const fit = chip.filter((x) => x.memoryMB <= dev.memoryMB);
  if (!fit.length) return { model: null, why: 'memory' };
  const err = (x: SpeechModel) => { const s = x.scores?.[lang]; return s ? (s.cer ?? s.wer / 4) : 9; };
  return { model: fit.sort((a, b) => Number(!!b.first) - Number(!!a.first) || err(a) - err(b) || sizeOf(a, lang) - sizeOf(b, lang))[0] };
};

/** Bytes of the runtime, processor and graphics chip kind, to say what is still to be downloaded. A test compares them with the installed package. */
export const RUNTIME = { cpu: 14848852, gpu: 28747738 };
