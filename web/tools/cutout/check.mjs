// node check.mjs FOLDER EXPECTED.json [threads] : the browser's loop on the made-up clip of expect.py, in Node with WASM.
import { readFile } from 'node:fs/promises';
import * as ort from 'onnxruntime-web';
import { steps } from './steps.js';
const [dir, want, threads = '1'] = process.argv.slice(2);
ort.env.wasm.numThreads = +threads; ort.env.logLevel = 'error';
const bad = await steps(ort, async (n) => new Uint8Array(await readFile(`${dir}/${n}`)), JSON.parse(await readFile(want)), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' }, console.log);
console.log('memory', Math.round(process.memoryUsage().rss / 1e6), 'MB'); process.exit(bad ? 1 : 0);
