import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { type Plugin, defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// What the built page may do. No address outside the app is allowed, so even a mistake in the code cannot send a file away.
const POLICY = [
  "default-src 'none'", "script-src 'self' 'wasm-unsafe-eval' blob:", "worker-src 'self' blob:", "connect-src 'self' blob: data:",
  "img-src 'self' blob: data:", "media-src 'self' blob: data:", "font-src 'self' data:", "style-src 'self' 'unsafe-inline'",
  "manifest-src 'self'", "base-uri 'none'", "form-action 'none'", "frame-src 'none'", "object-src 'none'",
].join('; ');

const walk = (d: string): string[] => readdirSync(d).flatMap((n) => { const f = join(d, n); return statSync(f).isDirectory() ? walk(f) : [f]; });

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
        const hash = createHash('sha256'), own = walk(pub).map((f) => ({ name: relative(pub, f).replaceAll('\\', '/'), data: readFileSync(f) }));
        const built = Object.values(bundle).filter((b) => !b.fileName.endsWith('.map'));
        for (const b of built.sort((x, y) => (x.fileName < y.fileName ? -1 : 1))) hash.update(b.fileName).update(b.type === 'chunk' ? b.code : b.source);
        for (const f of own) hash.update(f.name).update(f.data);
        const sw = readFileSync(join(import.meta.dirname, 'sw.js'), 'utf8'); hash.update(sw);
        const files = ['./', ...built.map((b) => b.fileName).filter((n) => n !== 'index.html'), ...own.map((f) => f.name)];
        this.emitFile({ type: 'asset', fileName: 'sw.js', source: sw.replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace('__FILES__', JSON.stringify([...new Set(files)])) });
      },
    },
  };
};

// `vite build --mode page` leaves out the policy and the service worker, for hosts that bring their own.
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [react(), ...(mode === 'page' ? [] : [offline()])],
  worker: { format: 'es' },
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 1200 },
  server: { host: '127.0.0.1', port: 5173 },
}));
