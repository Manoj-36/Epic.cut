// The whole way from sound to timed words, for any kind of model: read a little, find the speech, hear it, join it.
// Runs in the speech worker and, unchanged, in tools/wer.mjs, so what is measured is what people get.
import type { Word } from '../../core/words.ts';
import { Ctc } from './ctc.ts';
import { Cutter, FPS, LAP, type Piece, voiced, Ear } from './cutter.ts';
import { RATE } from './dsp.ts';
import type { Fetcher, Graphs } from './graphs.ts';
import type { SpeechModel } from './manifest.ts';
import { English } from './english.ts';
import { Pieces, Sense } from './sense.ts';
import { Spelling } from './spelling.ts';
import { stitch } from './stitch.ts';
import { ByteText, readVocab } from './text.ts';
import { TinyAsr } from './tinyasr.ts';
import { type Heard, type Hearing, Whisper } from './whisper.ts';

const DENSE = /^(kn|ta|te|ml|si|bn|or|gu|pa)$/;
/** Whisper spends several tokens on one letter of these scripts and has room for 448, so its pieces must be shorter. */
export const longest = (m: SpeechModel, lang: string) => m.maxSeconds ?? (m.type === 'ctc' ? 20 : DENSE.test(lang) ? 14 : 28);

export const hearing = async (m: SpeechModel, g: Graphs | null, read: Fetcher, lang: string): Promise<Hearing> => {
  const english = async () => m.files[`english.${lang}`] && new English(JSON.parse(new TextDecoder().decode(await read(`english.${lang}`))));
  if (m.type === 'tinyasr') return TinyAsr.open(m, read, lang, await english());
  if (!g) throw new Error('Captions could not be loaded. Try again.');
  const text = new TextDecoder().decode(await read(m.type === 'whisper' ? 'tokenizer' : 'vocab'));
  if (m.type === 'whisper') return new Whisper(g, m, new ByteText(readVocab(text)));
  const spelling = m.files[`spelling.${lang}`] && new Spelling(await read(`spelling.${lang}`)), sense = m.files[`sense.${lang}`] && new Sense(g, `sense.${lang}`, new Pieces(new TextDecoder().decode(await read(`sense.${lang}.words`))));
  return new Ctc(g, m, readVocab(text, lang), lang, spelling, sense, await english());
};

/** Cuts a piece that held too many words into two at its quietest place near the middle. */
const halve = (p: Piece): [Piece, Piece] => {
  const n = Math.floor(p.x.length / 160), db: number[] = [], flat: number[] = [];
  new Ear().look(p.x, n, (d, f) => { db.push(d); flat.push(f); });
  let best = Infinity, at = n >> 1;
  for (let i = Math.round(n * 0.35); i < n * 0.65; i++) { let e = 0; for (let j = -6; j <= 6; j++) e += db[i + j] ?? 0; if (e < best) { best = e; at = i; } }
  const lap = Math.round(LAP * FPS), part = (a: number, b: number): Piece => { const x = p.x.slice(a * 160, b * 160), r = voiced(db, flat, a, b).map(([s, e]): [number, number] => [(s - a) / FPS, (e - a) / FPS]); return { x, at: p.at + a / FPS, from: a ? p.at + at / FPS : p.from, to: a ? p.to : p.at + at / FPS, runs: r.length ? r : [[0, x.length / RATE]], open: !a || p.open }; };
  return [part(0, Math.min(n, at + lap)), part(Math.max(0, at - lap), n)];
};

export interface Batch { words: Word[]; upTo: number; pause: boolean } // words are final and timed in seconds of the source
export interface Job {
  from: number; to: number; lang: string; longest: number; careful?: boolean;
  /** 16 kHz sound of a stretch of the source. */
  sound: (from: number, to: number) => Promise<Float32Array>;
  stop?: () => boolean;
}

const BLOCK = 8; // seconds read at a time
/** Listens to one stretch of a source and hands out words as soon as they are certain. */
export async function* listen(h: Hearing, j: Job): AsyncGenerator<Batch> {
  const cut = new Cutter(j.from, j.longest), stop = j.stop ?? (() => false);
  let at = j.from, held: Word[] = [], edge = 0, ended = false;
  const hear = async (ps: Piece[], depth = 0): Promise<[Piece, Heard][]> => {
    const r = await h.hear(ps, j.lang, { careful: j.careful, stop }), out: [Piece, Heard][] = [];
    for (const [i, p] of ps.entries()) if (r[i].cut && depth < 3 && p.x.length > 2 * RATE) out.push(...await hear(halve(p), depth + 1)); else out.push([p, r[i]]);
    return out;
  };
  while (!stop()) {
    const ps: Piece[] = [];
    while (ps.length < h.batch) {
      const p = cut.next();
      if (p) { ps.push(p); continue; }
      if (ended) break;
      if (at >= j.to - 1e-3) { cut.end(); ended = true; continue; }
      const to = Math.min(j.to, at + BLOCK); cut.push(await j.sound(at, to)); at = to;
      if (stop()) return;
      if (!ps.length) yield { words: [], upTo: Math.max(j.from, at - BLOCK), pause: false };
    }
    if (!ps.length) break;
    for (const [p, r] of await hear(ps)) {
      if (stop()) return;
      const now = r.words.map((w) => ({ ...w, start: w.start + p.at, end: w.end + p.at }));
      const all = edge ? stitch(held, now, edge, LAP) : [...held, ...now];
      // Words near a cut through speech wait until the next piece has been heard.
      const k = p.open ? all.findIndex((w) => w.end >= p.to - LAP - 0.6) : -1, sure = k < 0 ? all.length : k;
      held = all.slice(sure); edge = p.open ? p.to : 0;
      yield { words: all.slice(0, sure), upTo: p.to, pause: !p.open };
    }
  }
  if (!stop()) yield { words: held, upTo: j.to, pause: true };
}
