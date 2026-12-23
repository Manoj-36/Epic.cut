// node check-page.mjs FOLDER EXPECTED.json : the same steps on WebGPU in headless Chrome (software graphics: correctness only, never speed).
// Also prints which operators the runtime left on the processor.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const [dir, want] = process.argv.slice(2), web = path.resolve(import.meta.dirname, '../..');
const { default: puppeteer } = await import(process.env.PUPPETEER ? pathToFileURL(process.env.PUPPETEER) : 'puppeteer-core');

const html = `<script type="module">
import * as ort from '/node_modules/onnxruntime-web/dist/ort.webgpu.min.mjs'; import { steps } from '/tools/cutout/steps.js';
const get = async (u) => new Uint8Array(await (await fetch(u)).arrayBuffer());
ort.env.wasm.numThreads = 1; ort.env.logLevel = 'info';
try { await steps(ort, (n) => get('/model/' + n), await (await fetch('/want')).json(), { executionProviders: ['webgpu'], logSeverityLevel: 1, slow: true }, (...a) => console.log('#', ...a)); } catch (e) { console.log('# failed', String(e).slice(0, 600)); }
console.log('# done');
</script>`;
const kind = { js: 'text/javascript', mjs: 'text/javascript', wasm: 'application/wasm', json: 'application/json' };
const server = createServer(async (q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  if (u === '/') { r.setHeader('content-type', 'text/html'); return r.end(html); }
  const f = u === '/want' ? want : u.startsWith('/model/') ? path.join(dir, path.basename(u)) : path.join(web, path.normalize(u));
  try { r.setHeader('content-type', kind[f.split('.').pop()] ?? 'application/octet-stream'); r.end(await readFile(f)); } catch { r.statusCode = 404; r.end(); }
}).listen(0, '127.0.0.1');
await new Promise((ok) => server.once('listening', ok));
const b = await puppeteer.launch({ headless: 'shell', executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'], protocolTimeout: 600000 });
const p = await b.newPage(), left = {};
console.log('adapter', await p.evaluate(async () => !!(await navigator.gpu?.requestAdapter())));
await new Promise((ok) => {
  p.on('console', (m) => {
    const t = m.text();
    if (t.startsWith('#') || (m.type() === 'error' && /Error|not supported/i.test(t) && !/Shader/.test(t))) console.log(t.slice(0, 400)); if (t === '# done') ok();
    const n = /Node\(s\) placed on \[(\w+)\]\. Number of nodes: (\d+)/.exec(t); if (n) (left[n[1]] ??= []).push(+n[2]);
    for (const c of t.matchAll(/^\s+(\w+) \((?:\/|\w)/gm)) if (/CPUExecutionProvider/.test(t)) (left.names ??= new Set()).add(c[1]);
  });
  p.on('pageerror', (e) => { console.log('# error', String(e).slice(0, 400)); ok(); });
  p.goto(`http://127.0.0.1:${server.address().port}/`);
});
console.log('placed', JSON.stringify(left, (k, v) => (v instanceof Set ? [...v] : v)).slice(0, 600));
await b.close(); server.close();
