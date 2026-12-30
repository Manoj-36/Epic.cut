// People need to know what to do, not how it works: no names of models, chips or sizes on the screens (docs/brand-and-ui.md, Words).
import { expect, test } from 'vitest';
// @ts-expect-error plain script, no types
import { screenWords, wordsIn } from './screenwords.mjs';
// @ts-expect-error the tests run in Node, whose types the app does not install
import { fileURLToPath } from 'node:url';
import { CREDITS } from '../src/ui/home/credits.ts';
import pack from '../package.json';

const HOW = /\b(models?|neural|AI|machine learning|WebGPU|WebGL|GPU|graphics (chip|feature|card)|video chip|processor|chip|half-float|int8|fp16|quanti[sz]ed|worker|encoders?|decoders?|encode|decode|tensors?|inference|\d+ ?px|px|kHz models)\b/i;
const NAMES = /\b(Segment Anything|SAM ?2?|EdgeTAM|MediaPipe|YuNet|VitTrack|Whisper|Omnilingual|wav2vec|OpenAI|Google|Meta|OpenCV|AI4Bharat|ONNX|Tesseract|PaddleOCR|PP-OCR\w*|Hugging Face|mediabunny|FLEURS)\b/i;
/** The one place for names and licences. */
const OWN = /^ui\/home\/(credits\.ts|About\.tsx)$/;
type W = { file: string; line: number; text: string };
/** A name of a model that is also a plain word: an audio effect. */
const PLAIN = 'core/voices.ts Whisper';
const bad = (l: W[]) => l.filter((w) => !OWN.test(w.file) && `${w.file} ${w.text}` !== PLAIN && (HOW.test(w.text) || NAMES.test(w.text))).map((w) => `${w.file}:${w.line} ${w.text}`);

test('no screen talks about models, chips or how it is done', { timeout: 30000 }, () => {
  const all = screenWords(fileURLToPath(new URL('../src', import.meta.url))) as W[];
  expect(all.length).toBeGreaterThan(1500); // it really reads the screens
  expect(bad(all)).toEqual([]);
});
test('no stopwatch or note to ourselves is left in the code', () => {
  const all = import.meta.glob('../src/**/*.{ts,tsx}', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>;
  expect(Object.entries(all).filter(([, t]) => /\/\*\s*TIMES|TIMES finish|globalThis as any\)\.TT|debugger;/.test(t)).map(([f]) => f)).toEqual([]);
});
test('such words are found wherever they stand', () => {
  const code = 'const A = () => <p title="Works on the graphics chip">Segment Anything by Meta{`, ${n} px`}</p>; toast(`Getting the speech ${x} model ready`); console.warn("the model failed"); const f = "models/speech/a.onnx";';
  expect(bad(wordsIn('a.tsx', code)).length).toBe(3);
});
test('everything the app is built with is named under About and licences', () => {
  const named = CREDITS.flatMap((g) => g.items.flatMap((i) => i.packs ?? []));
  expect(Object.keys(pack.dependencies).filter((d) => !named.some((n) => d === n || (n.endsWith('*') && d.startsWith(n.slice(0, -1)))))).toEqual([]);
  expect(CREDITS.flatMap((g) => g.items).every((i) => i.licence && i.name)).toBe(true);
});
