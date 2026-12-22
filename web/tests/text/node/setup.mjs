// A stand-in for the browser's canvas and fonts, so the text reader can be tested without a browser: same maths, no queue for a Chrome.
import { register } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
register('./hooks.mjs', import.meta.url);
const { GlobalFonts, createCanvas } = await import('@napi-rs/canvas');
globalThis.OffscreenCanvas = class { constructor(w, h) { return createCanvas(w, h); } };
const real = globalThis.fetch;
globalThis.fetch = async (u, o) => (String(u).startsWith('file:') ? new Response(fs.readFileSync(new URL(u))) : real(u, o));
globalThis.self ??= globalThis;
// Fonts with one file for every weight are given as separate files here, because this canvas only knows their middle weight.
const place = process.env.EPIC_MODULES ?? path.join(import.meta.dirname, '..', '..', '..'), fixed = (dir, f) => [300, 400, 500, 600, 700, 800, 900].map((w) => path.join(place, 'node_modules/@fontsource', dir, 'files', `${f}-${w}-normal.woff2`)).filter((x) => fs.existsSync(x));
for (const f of fixed('geist', 'geist-latin')) GlobalFonts.register(fs.readFileSync(f), 'Geist');
for (const f of fixed('noto-sans-kannada', 'noto-sans-kannada-kannada')) GlobalFonts.register(fs.readFileSync(f), 'Noto Sans Kannada');
globalThis.FontFace = class { constructor(n, d) { this.n = n; this.d = d; } async load() { if (this.n !== 'Geist' && this.n !== 'Noto Sans Kannada') GlobalFonts.register(Buffer.from(this.d), this.n); return this; } };
globalThis.fonts = { add() {} };
