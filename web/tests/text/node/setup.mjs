// A stand-in for the browser's canvas and fonts, so the text reader can be tested without a browser: same maths, no queue for a Chrome.
import { register } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
register('./hooks.mjs', import.meta.url);
const { GlobalFonts, createCanvas } = await import('@napi-rs/canvas');
// This canvas mixes up the weights of a family, so every file gets a name of its own and the wish for a font is translated.
const faces = new Map();
const add = (family, data, lo, hi, italic) => { const name = `${family} ${lo}${italic ? 'i' : ''} ${faces.get(family)?.length ?? 0}`; GlobalFonts.register(Buffer.from(data), name); faces.set(family, [...(faces.get(family) ?? []), { name, lo, hi, italic }]); };
const translate = (css) => { const m = /^(italic )?(\d+) ([\d.]+px) (.*)$/.exec(css); if (!m) return css; const it = !!m[1], w = +m[2]; return `${m[1] ?? ''}${m[3]} ${m[4].split(',').flatMap((f) => { const all = faces.get(f.trim().replace(/"/g, '')); if (!all) return [f]; const st = all.some((q) => q.italic === it) ? all.filter((q) => q.italic === it) : all, d = (q) => (w < q.lo ? q.lo - w : w > q.hi ? w - q.hi : 0), best = Math.min(...st.map(d)); return st.filter((q) => d(q) === best).map((q) => `"${q.name}"`); }).join(', ')}`; };
let font = null;
globalThis.OffscreenCanvas = class { constructor(w, h) { const c = createCanvas(w, h), get = c.getContext.bind(c); let x = null; c.getContext = (...a) => { if (x) return x; x = get(...a); font ??= Object.getOwnPropertyDescriptor(Object.getPrototypeOf(x), 'font') ?? Object.getOwnPropertyDescriptor(Object.getPrototypeOf(Object.getPrototypeOf(x)), 'font'); Object.defineProperty(x, 'font', { get: () => font.get.call(x), set: (v) => font.set.call(x, translate(v)) }); return x; }; return c; } };
const real = globalThis.fetch;
globalThis.fetch = async (u, o) => (String(u).startsWith('file:') ? new Response(fs.readFileSync(new URL(u))) : real(u, o));
globalThis.self ??= globalThis;
// Fonts with one file for every weight are given as separate files here, because this canvas only knows their middle weight.
const place = process.env.EPIC_MODULES ?? path.join(import.meta.dirname, '..', '..', '..'), fixed = (dir, f) => [200, 300, 400, 500, 600, 700, 800, 900].map((w) => path.join(place, 'node_modules/@fontsource', dir, 'files', `${f}-${w}-normal.woff2`)).filter((x) => fs.existsSync(x));
const weights = (f) => +/-(\d+)-normal/.exec(f)[1];
for (const [n, d, k] of [['Geist', 'geist', 'geist-latin'], ['Noto Sans Kannada', 'noto-sans-kannada', 'noto-sans-kannada-kannada']]) for (const f of fixed(d, k)) add(n, fs.readFileSync(f), weights(f), weights(f), false);
globalThis.FontFace = class { constructor(n, d, o = {}) { this.n = n; this.d = d; this.o = o; } async load() { if (this.n !== 'Geist' && this.n !== 'Noto Sans Kannada') { const [lo, hi = lo] = (this.o.weight ?? '400').split(' ').map(Number); add(this.n, this.d, lo, hi, this.o.style === 'italic'); } return this; } };
globalThis.fonts = { add() {} };
