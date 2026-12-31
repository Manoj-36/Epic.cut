// The pictures of motion graphics: things and places come out of the packs in public/motion, paper, bursts and white edges are drawn here.
// A picture is asked for by name, made once and handed back as a file that goes into the project like any other.
import { appBase } from '../player.ts';

type Pack = { list: Record<string, [from: number, size: number]>; data: Uint8Array };
const packs = new Map<string, Promise<Pack>>();
interface Shelf { packs: Record<string, string[]> }
let shelf: Promise<Shelf> | null = null;
const take = async (name: string) => { const r = await fetch(new URL(`motion/${name}`, appBase()), { credentials: 'same-origin' }); if (!r.ok) throw new Error('The pictures could not be loaded. Check the connection and try again.'); return r; };
/** What is in which pack. */
const index = () => (shelf ??= take('index.json').then((r) => r.json() as Promise<Shelf>).catch((e) => { shelf = null; throw e; }));
const open = (name: string) => { let p = packs.get(name); if (!p) { p = take(name).then(async (r) => { const b = new Uint8Array(await r.arrayBuffer()), n = new DataView(b.buffer).getUint32(0, true); return { list: JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))) as Pack['list'], data: b.subarray(4 + n) }; }); p.catch(() => packs.delete(name)); packs.set(name, p); } return p; };
const pull = async (key: string): Promise<Blob> => { const x = await index(), name = Object.keys(x.packs).find((k) => x.packs[k].includes(key)); if (!name) throw new Error(`There is no picture for ${key}.`); const p = await open(name), [a, n] = p.list[key]; return new Blob([p.data.slice(a, a + n)], { type: 'image/webp' }); };
/** The names of all pictures there are, such as "thing:camera". */
export const stock = async (): Promise<Set<string>> => new Set(Object.values((await index()).packs).flat());

const dice = (seed: number) => { let s = seed >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
const canvas = (w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!]; };
const file = (c: HTMLCanvasElement, type = 'image/webp') => new Promise<Blob>((ok, no) => c.toBlob((b) => { c.width = c.height = 0; b ? ok(b) : no(new Error('The picture could not be drawn.')); }, type, 0.86));
/** Lighter (above 0) or darker. */
export const tone = (hex: string, k: number) => `#${[1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16); return Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k))).toString(16).padStart(2, '0'); }).join('')}`;

/** The look of printed paper: fibres, speckles and a little shade towards the edges. */
const grain = (x: CanvasRenderingContext2D, w: number, h: number, much = 1) => {
  const n = 128, [t, tx] = canvas(n, n), r = dice(77), d = tx.createImageData(n, n); for (let i = 0; i < d.data.length; i += 4) { const v = r() > 0.5 ? 255 : 0; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = r() * 26 * much; } tx.putImageData(d, 0, 0);
  x.save(); x.fillStyle = x.createPattern(t, 'repeat')!; x.fillRect(0, 0, w, h); x.globalAlpha = 0.05 * much; x.strokeStyle = '#ffffff'; x.lineWidth = 1; for (let i = 0; i < 160; i++) { const a = r() * w, b = r() * h, q = r() * 6; x.beginPath(); x.moveTo(a, b); x.quadraticCurveTo(a + 14 * Math.cos(q), b + 14 * Math.sin(q), a + 26 * Math.cos(q + 0.6), b + 26 * Math.sin(q + 0.6)); x.stroke(); } x.restore();
};
const GROUND: Record<string, (x: CanvasRenderingContext2D, w: number, h: number, c: string, r: () => number) => void> = {
  rays: (x, w, h, c) => { x.fillStyle = tone(c, -0.16); const X = w / 2, Y = h * 0.56, R = Math.hypot(w, h), n = 14; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + 0.1; x.beginPath(); x.moveTo(X, Y); x.lineTo(X + R * Math.cos(a), Y + R * Math.sin(a)); x.lineTo(X + R * Math.cos(a + Math.PI / n), Y + R * Math.sin(a + Math.PI / n)); x.fill(); } },
  dots: (x, w, h, c) => { x.fillStyle = tone(c, -0.2); const s = w / 26; for (let j = 0; j * s * 0.87 < h + s; j++) for (let i = 0; i <= 27; i++) { const X = (i + (j % 2) / 2) * s, Y = j * s * 0.87, k = Math.max(0, Math.hypot(X - w / 2, Y - h * 0.55) / Math.hypot(w / 2, h / 2) - 0.25); x.beginPath(); x.arc(X, Y, s * 0.44 * Math.min(1, k * 1.25), 0, 7); x.fill(); } },
  grid: (x, w, h, c) => { x.strokeStyle = tone(c, 0.2); x.lineWidth = Math.max(1, w / 420); const s = w / 9; x.globalAlpha = 0.55; for (let i = 0; i <= 9; i++) { x.beginPath(); x.moveTo(i * s, 0); x.lineTo(i * s, h); x.stroke(); } for (let y = (h % s) / 2; y < h; y += s) { x.beginPath(); x.moveTo(0, y); x.lineTo(w, y); x.stroke(); } x.globalAlpha = 1; },
  // Torn strips lying over each other.
  strips: (x, w, h, c, r) => { const n = 5; for (let i = 1; i < n; i++) { const Y = (h * i) / n, lean = (r() - 0.5) * h * 0.09; x.beginPath(); x.moveTo(-9, h + 9); for (let k = 0; k <= 40; k++) x.lineTo((w * k) / 40, Y + lean * (k / 20 - 1) + (r() - 0.5) * h * 0.008); x.lineTo(w + 9, h + 9); x.closePath(); x.save(); x.shadowColor = '#00000066'; x.shadowBlur = w * 0.02; x.shadowOffsetY = -w * 0.006; x.fillStyle = tone(c, i % 2 ? -0.14 : 0.07); x.fill(); x.restore(); x.lineWidth = w * 0.007; x.strokeStyle = tone(c, 0.55); x.save(); x.clip(); x.stroke(); x.restore(); } },
};
const ground = (kind: string, color: string, W: number, H: number) => { const k = Math.min(1, 960 / Math.max(W, H)), w = Math.round(W * k), h = Math.round(H * k), [c, x] = canvas(w, h); x.fillStyle = color; x.fillRect(0, 0, w, h); GROUND[kind](x, w, h, color, dice(kind.length * 31 + w)); grain(x, w, h); const g = x.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) / 2); g.addColorStop(0, '#00000000'); g.addColorStop(1, '#00000047'); x.fillStyle = g; x.fillRect(0, 0, w, h); return file(c); };
/** A cut-out star with uneven points. */
const burst = (color: string) => {
  const S = 640, [c, x] = canvas(S, S), r = dice(9), n = 15; const star = (a: number, b: number) => { const q = dice(4); x.beginPath(); for (let i = 0; i < n * 2; i++) { const R = (i % 2 ? b * (0.94 + q() * 0.1) : a * (0.88 + q() * 0.13)), t = (i * Math.PI) / n; x.lineTo(S / 2 + R * Math.cos(t), S / 2 + R * Math.sin(t)); } x.closePath(); };
  x.save(); x.shadowColor = '#00000055'; x.shadowBlur = 14; x.shadowOffsetY = 6; star(300, 218); x.fillStyle = '#fffaf0'; x.fill(); x.restore(); star(284, 204); x.fillStyle = color; x.fill(); x.save(); x.clip(); grain(x, S, S, 1.2); x.restore(); void r; return file(c);
};
/** A thing cut out of paper: a white edge all round and a soft shadow under it. */
const cutOut = async (src: Blob) => {
  const im = await createImageBitmap(src), S = 512, [c, x] = canvas(S, S), k = (S * 0.88) / Math.max(im.width, im.height), w = im.width * k, h = im.height * k, X = (S - w) / 2, Y = (S - h) / 2, [e, ex] = canvas(S, S);
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; ex.drawImage(im, X + 11 * Math.cos(a), Y + 11 * Math.sin(a), w, h); } ex.globalCompositeOperation = 'source-in'; ex.fillStyle = '#fffdf6'; ex.fillRect(0, 0, S, S);
  x.save(); x.shadowColor = '#00000070'; x.shadowBlur = 12; x.shadowOffsetY = 7; x.drawImage(e, 0, 0); x.restore(); x.drawImage(im, X, Y, w, h); e.width = 0; im.close(); return file(c);
};
/** Makes the picture of a name. W and H: the shape of the video, for what fills it. */
export const draw = async (name: string, W: number, H: number): Promise<Blob> => { const [kind, a, b] = name.split(':'); return kind === 'thing' ? cutOut(await pull(name)) : kind === 'place' ? pull(name) : kind === 'ground' ? ground(a, b, W, H) : burst(a); };
