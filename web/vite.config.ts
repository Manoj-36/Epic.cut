import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { gzipSync } from 'node:zlib';
import { type Plugin, defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// What the built page may do. No address outside the app is allowed, so even a mistake in the code cannot send a file away.
// The one frame it may open is its own link.html, which reads a video from a pasted link and has no access to the app.
const POLICY = [
  "default-src 'none'", "script-src 'self' 'wasm-unsafe-eval' blob:", "worker-src 'self' blob:", "connect-src 'self' blob: data:",
  "img-src 'self' blob: data:", "media-src 'self' blob: data:", "font-src 'self' data:", "style-src 'self' 'unsafe-inline'",
  "manifest-src 'self'", "base-uri 'none'", "form-action 'none'", "frame-src 'self'", "object-src 'none'",
].join('; ');

/** Big files that only captions, the text reader and following need, and fonts for scripts beyond the app's own. Fetched when someone uses them, not in advance. */
const LATER = /^previews\/loop-|^models\/speech\/(?!manifest\.json$)|^models\/cutout\/(?!manifest\.json$)|^models\/tracking\/.*\.(onnx|bin)$|ort-wasm-.*\.bin$|tesseract-core-.*\.bin$|\.traineddata.*\.gz$|PP-OCR.*\.onnx$|finder5.*\.onnx$|ppocr_keys.*\.txt$|more-[^/]*\.woff2$|noto-sans-(?!kannada|tamil|telugu|malayalam)[a-z-]+-wght-normal.*\.woff2$/;
/** The script side of the runtime they share. The service worker keeps it from its first use on. */
const GLUE = /\/ort\.[^/]*\.js$/;
const walk = (d: string): string[] => readdirSync(d).flatMap((n) => { const f = join(d, n); return statSync(f).isDirectory() ? walk(f) : [f]; });

/**
 * Starts every worker with one tiny first file that fetches the real one, whose name the worker is given as its own name.
 * The name stands behind the # of the address too, but Safari gives two workers that start in the same moment one and the same
 * address when the file comes from the copy on the device: the sound worker ran the picture engine then.
 * Later parts of a worker import shared code from its main file, and Safari runs that file a second time then, because it knows
 * a worker's own first file under no address: the copy takes over the messages and knows nothing of what was said before.
 * Messages that come before the real file is there wait and are handed over in their order.
 */
const START = `const f=self.name||self.location.hash.slice(1),q=[],h=e=>{e.stopImmediatePropagation();q.push(e)};addEventListener("message",h);(/^[\\w.-]*worker-[\\w-]+\\.js$/.test(f)?import("./"+f):Promise.reject(Error("no such worker"))).then(()=>{removeEventListener("message",h);for(const e of q)dispatchEvent(new MessageEvent("message",{data:e.data,ports:[...e.ports]}))},e=>setTimeout(()=>{throw e}));`;
const START_FILE = `start-${createHash('sha256').update(START).digest('hex').slice(0, 8)}.js`; // a changed one gets a new name, or a phone may go on with the old copy
const once = (): Plugin => ({
  name: 'epic-workers-once', apply: 'build', enforce: 'post',
  generateBundle: {
    order: 'post',
    handler(_o, bundle) {
      const files = Object.keys(bundle).filter((n) => /worker-[\w-]+\.js$/.test(n)), seen = new Set<string>();
      for (const b of Object.values(bundle)) {
        const was = b.type === 'chunk' ? b.code : b.fileName.endsWith('.js') ? String(typeof b.source === 'string' ? b.source : new TextDecoder().decode(b.source)) : ''; let now = was;
        for (const f of files) { const n = f.split('/').pop()!; now = now.replace(new RegExp(`(new URL\\((?:new URL\\()?[\`"'](?:[^\`"']*/)?)(${n.replaceAll('.', '\\.')})([\`"'][^{}]{0,120}?\\{type:[\`"']module[\`"'])`, 'g'), (_m, a: string, c: string, z: string) => { seen.add(f); return `${a}${START_FILE}#${c}${z},name:"${c}"`; }); }
        if (now !== was) { if (b.type === 'chunk') b.code = now; else b.source = now; }
      }
      for (const f of files) if (!seen.has(f)) this.error(`Nothing starts ${f}: look at how the bundler writes the address of a worker now.`);
      if (files.length) this.emitFile({ type: 'asset', fileName: `${files[0].split('/').slice(0, -1).join('/')}/${START_FILE}`, source: START });
    },
  },
});

/** Adds the policy to the page and writes the service worker with the list of every built file. */
const offline = (): Plugin => {
  let pub = '';
  return {
    name: 'epic-offline', apply: 'build', enforce: 'post',
    configResolved(c) { pub = c.publicDir; },
    transformIndexHtml: { order: 'post', handler: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: POLICY }, injectTo: 'head-prepend' }] },
    generateBundle: {
      order: 'post',
      handler(_o, bundle) {
        const hash = createHash('sha256'), own = walk(pub).map((f) => relative(pub, f).replaceAll('\\', '/')).filter((name) => !LATER.test(name)).map((name) => ({ name, data: readFileSync(join(pub, name)) }));
        const built = Object.values(bundle).filter((b) => !b.fileName.endsWith('.map') && !LATER.test(b.fileName));
        for (const b of built.sort((x, y) => (x.fileName < y.fileName ? -1 : 1))) hash.update(b.fileName).update(b.type === 'chunk' ? b.code : b.source);
        for (const f of own) hash.update(f.name).update(f.data);
        const sw = readFileSync(join(import.meta.dirname, 'sw.js'), 'utf8'); hash.update(sw);
        const files = ['./', ...built.map((b) => b.fileName).filter((n) => n !== 'index.html' && !GLUE.test(n)), ...own.map((f) => f.name)];
        this.emitFile({ type: 'asset', fileName: 'sw.js', source: sw.replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace('__LATER__', JSON.stringify([...Object.values(bundle).map((b) => b.fileName), ...walk(pub).map((f) => relative(pub, f).replaceAll('\\', '/')).filter((n) => n.startsWith('models/tracking/'))].filter((n) => GLUE.test(n) || LATER.test(n)))).replace('__FILES__', JSON.stringify([...new Set(files)])) });
      },
    },
  };
};

/** The big programs that the tools share travel zipped, whatever the server does: 15 MB are 4 then, and 29 are 7. The app unzips what begins like a zipped file (src/ai/pack.ts). */
const PROGRAMS = ['onnxruntime-web/ort-wasm-simd-threaded.wasm', 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm', 'tesseract.js-core/tesseract-core-simd-lstm.wasm'];
const zipped = (): Plugin => ({
  name: 'epic-zipped', enforce: 'pre',
  config() {
    const mods = join(import.meta.dirname, 'node_modules'), dir = join(mods, '.epic'); mkdirSync(dir, { recursive: true });
    return { resolve: { alias: PROGRAMS.map((p) => { const [pack, file] = p.split('/'), from = [join(mods, pack, 'dist', file), join(mods, pack, file)].find((f) => existsSync(f))!, to = join(dir, file.replace(/\.wasm$/, '.bin')); if (!existsSync(to) || statSync(to).mtimeMs < statSync(from).mtimeMs) writeFileSync(to, gzipSync(readFileSync(from), { level: 9 })); return { find: `${p}?url`, replacement: `${to}?url` }; }) } };
  },
  // The runtime names its own copy of the program, which would then lie beside the zipped one. It always gets it from the app.
  transform: (code, id) => (id.includes('onnxruntime-web') && code.includes('new URL("ort-wasm') ? { code: code.replace(/new URL\("ort-wasm[\w.-]+",import\.meta\.url\)\.href/g, '"ort"'), map: null } : null),
});

/** Packs the pictures of the pickers, so that what is served is always what lies in previews/. */
const cards = (): Plugin => ({ name: 'epic-cards', config() { execFileSync(process.execPath, ['--no-warnings', join(import.meta.dirname, 'tools/cards.mjs')], { stdio: 'pipe' }); } });

const ABOUT = 'A video editor that runs entirely on the viewer\'s own device: a preview, a timeline with several tracks, cuts, trims, transitions, effects, filters, text, stickers, music, templates, background removal and export to MP4. Dark, touch-friendly screens for phones and computers. Also known as a mobile-style video editor, clip maker or reel maker.';
/** For claude.ai pages: words the page can be found by, and none of the files that only an installed app needs. */
const page = (): Plugin => ({
  name: 'epic-page', apply: 'build', enforce: 'post',
  transformIndexHtml: { order: 'post', handler: (html) => html.replace('</title>', `</title>\n<meta name="claude:search" content="${ABOUT}">`).replace(/<link rel="(manifest|apple-touch-icon)"[^>]*>\n?/g, '') },
});

/** Every page and worker of that build reads its large files as text, see src/core/wrapped.ts. */
const wrapped = (): Plugin => ({ name: 'epic-wrapped', transform: (code, id) => (/\/src\/(main\.tsx|.*worker\.ts)$/.test(id.split('?')[0]) ? { code: `import ${JSON.stringify(join(import.meta.dirname, 'src/core/wrapped.ts'))};\n${code}`, map: null } : null) });

// `vite build --mode page` leaves out the policy and the service worker, for hosts that bring their own.
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [cards(), react(), zipped(), once(), ...(mode === 'page' ? [page(), wrapped()] : [offline()])],
  worker: { format: 'es', plugins: () => [zipped(), ...(mode === 'page' ? [wrapped()] : [])] },
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 1200 },
  server: { host: '127.0.0.1', port: 5173 },
}));
