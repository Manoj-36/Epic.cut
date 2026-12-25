// Lets Node load the app's modules: `?url` imports give the file's address, and packages that are not installed yet come from EPIC_MODULES.
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const places = [path.join(import.meta.dirname, '..', '..', '..'), process.env.EPIC_MODULES].filter(Boolean).map((p) => path.join(p, 'node_modules'));
import fs from 'node:fs';
const DIRECT = { 'onnxruntime-web/wasm': 'onnxruntime-web/dist/ort.wasm.bundle.min.mjs', 'onnxruntime-web/ort-wasm-simd-threaded.wasm': 'onnxruntime-web/dist/ort-wasm-simd-threaded.wasm', '@napi-rs/canvas': '@napi-rs/canvas/index.js' };
export const resolve = (s, c, next) => {
  const url = s.endsWith('?url'), n = url ? s.slice(0, -4) : s;
  if (url || DIRECT[n] || n.startsWith('tesseract.js-core')) for (const p of places) { const f = path.join(p, DIRECT[n] ?? n); if (fs.existsSync(f)) return { url: pathToFileURL(f).href + (url ? '?url' : ''), shortCircuit: true, format: url ? 'module' : undefined }; }
  return next(s, c);
};
// The bundler's list of font files, made by hand.
const glob = () => Object.fromEntries(fs.readdirSync(new URL('../../../src/fonts/', import.meta.url), { recursive: true }).filter((f) => f.endsWith('.woff2')).map((f) => [`../fonts/${f}`, new URL(f, new URL('../../../src/fonts/', import.meta.url)).href]));
export const load = (u, c, next) => (/tesseract-core[\w-]*\.js$/.test(u) ? { format: 'module', shortCircuit: true, source: `import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url'; const f = fileURLToPath(${JSON.stringify(u)}); export default createRequire(f)(f);` } : u.endsWith('/engine/morefonts.ts') ? { format: 'module-typescript', shortCircuit: true, source: fs.readFileSync(new URL(u), 'utf8').replace(/import\.meta\.glob<string>\([^;]*\);/, `${JSON.stringify(glob())} as Record<string, string>;`) } : u.endsWith('?url') ? { format: 'module', shortCircuit: true, source: `export default ${JSON.stringify(u.slice(0, -4))}` } : next(u, c));
void createRequire;
