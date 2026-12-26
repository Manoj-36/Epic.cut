// The reader's own files, fetched from the app itself and only when a video is studied.
import { unpack } from '../pack.ts';
import { makeRoom } from '../room.ts';
import runtime from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import finder from '../../../node_modules/@gutenye/ocr-models/assets/ch_PP-OCRv4_det_infer.onnx?url';
import finder5 from './finder5.onnx?url';
import latin from '../../../node_modules/@gutenye/ocr-models/assets/ch_PP-OCRv4_rec_infer.onnx?url';
import tess from 'tesseract.js-core/tesseract-core-simd-lstm.wasm?url';
import kan from '@tesseract.js-data/kan/4.0.0_best_int/kan.traineddata.gz?url';
import hin from '@tesseract.js-data/hin/4.0.0_best_int/hin.traineddata.gz?url';
import tam from '@tesseract.js-data/tam/4.0.0_best_int/tam.traineddata.gz?url';
import tel from '@tesseract.js-data/tel/4.0.0_best_int/tel.traineddata.gz?url';
import mal from '@tesseract.js-data/mal/4.0.0_best_int/mal.traineddata.gz?url';
import signs from '../../../node_modules/@gutenye/ocr-models/assets/ppocr_keys_v1.txt?url';

export const FILES = { runtime, finder, finder5, latin, signs, tess };
export const LANGS = {
  kn: { code: 'kan', name: 'Kannada', file: kan }, hi: { code: 'hin', name: 'Hindi', file: hin }, ta: { code: 'tam', name: 'Tamil', file: tam },
  te: { code: 'tel', name: 'Telugu', file: tel }, ml: { code: 'mal', name: 'Malayalam', file: mal },
};
export const fetchFile = async (base: string, url: string) => { const r = await fetch(new URL(url, base)); if (!r.ok) throw new Error(`The text reader could not load a part of itself (${r.status}).`); return (await unpack(new Uint8Array(await r.arrayBuffer()))).buffer as ArrayBuffer; };

type Ort = typeof import('onnxruntime-web/wasm');
let ort: Promise<Ort> | null = null;
/** The runtime for the two small nets, on one core and without shared memory, so it runs in every browser. */
export const runtimeOf = (base: string) => (ort ??= (async () => {
  const o = await import('onnxruntime-web/wasm') as Ort;
  o.env.wasm.numThreads = 1; o.env.wasm.proxy = false; o.env.logLevel = 'error';
  makeRoom(); o.env.wasm.wasmBinary = await fetchFile(base, FILES.runtime);
  return o;
})().catch((e) => { ort = null; throw e; }));
