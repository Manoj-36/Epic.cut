/// <reference lib="webworker" />
// Draws the little pictures in the effect, filter, transition and template pickers with the same shaders the
// editor uses, in a worker of its own, so choosing never makes the page or the preview stutter.
import { type Clip, type Project, newClip, newProject, projectDuration } from '../../../core/model.ts';
import { type Template, applyTemplate } from '../../../core/template.ts';
import { Compositor, type Picture } from '../../../engine/compositor.ts';
import { type Worn, needOf } from '../../../core/wear.ts';
import { loadFonts, onFonts } from '../../../engine/fonts.ts';
import { standIn } from '../../../engine/standin.ts';

declare const self: DedicatedWorkerGlobalScope;
export type Kind = 'effect' | 'filter' | 'transition' | 'template' | 'move';
export type Ask =
  | { type: 'pictures'; key: string; imgs: ImageBitmap[]; base: string }
  | { type: 'draw'; n: number; key: string; kind: Kind; id: string; t: number; w: number; h: number; amount: number; template?: Template };

let comp: Compositor | null = null, imgs: ImageBitmap[] = [], art: ImageBitmap[] = [], key = '';
const made = new Map<string, Project>();

/** Two small painted scenes, used until the person has pictures of their own. */
const paint = (n: number) => {
  const S = 360, c = new OffscreenCanvas(S, S), x = c.getContext('2d')!;
  const sky = x.createLinearGradient(0, 0, 0, S), hills = (y: number, a: number, f: number, col: string) => { x.fillStyle = col; x.beginPath(); x.moveTo(0, S); for (let i = 0; i <= S; i += 6) x.lineTo(i, y + Math.sin(i / f + a) * 16 + Math.sin(i / (f * 0.37) + a * 3) * 6); x.lineTo(S, S); x.fill(); };
  if (n === 0) {
    sky.addColorStop(0, '#3f6fae'); sky.addColorStop(0.55, '#f2b48a'); sky.addColorStop(1, '#f7dfae'); x.fillStyle = sky; x.fillRect(0, 0, S, S);
    x.fillStyle = '#fff3cf'; x.beginPath(); x.arc(238, 140, 30, 0, 7); x.fill();
    hills(210, 0.6, 62, '#8a7f9c'); hills(244, 2.2, 48, '#50647a'); hills(284, 4.1, 70, '#2c4a48');
    x.fillStyle = '#c8452f'; x.beginPath(); x.ellipse(120, 300, 30, 46, 0, 0, 7); x.fill(); x.fillStyle = '#e6b391'; x.beginPath(); x.arc(120, 240, 19, 0, 7); x.fill(); x.fillStyle = '#2a1d1a'; x.beginPath(); x.arc(120, 233, 20, Math.PI, 0); x.fill();
  } else if (n === 1) {
    sky.addColorStop(0, '#0e1b3a'); sky.addColorStop(1, '#5b3a6e'); x.fillStyle = sky; x.fillRect(0, 0, S, S);
    for (let i = 0; i < 11; i++) { const h = 90 + ((i * 73) % 130), X = i * 34 - 6; x.fillStyle = i % 2 ? '#141c33' : '#1d2745'; x.fillRect(X, S - 60 - h, 32, h); x.fillStyle = '#ffcf7a'; for (let r = 0; r < h / 18 - 1; r++) for (let q = 0; q < 3; q++) if ((i * 7 + r * 5 + q * 3) % 4) x.fillRect(X + 5 + q * 9, S - 50 - h + r * 18, 5, 8); }
    x.fillStyle = '#0b0f1e'; x.fillRect(0, S - 62, S, 62); x.fillStyle = '#ff7a59'; x.fillRect(40, S - 30, 90, 5); x.fillStyle = '#fff1c4'; x.fillRect(200, S - 34, 120, 5);
  } else if (n === 2) {
    sky.addColorStop(0, '#9fd8e6'); sky.addColorStop(1, '#e9f6f2'); x.fillStyle = sky; x.fillRect(0, 0, S, S);
    x.fillStyle = '#1f8fa3'; x.fillRect(0, 190, S, 90); x.fillStyle = '#e8cf9c'; x.beginPath(); x.moveTo(0, 262); x.quadraticCurveTo(180, 226, S, 280); x.lineTo(S, S); x.lineTo(0, S); x.fill();
    x.fillStyle = '#d9583b'; x.beginPath(); x.moveTo(190, 250); x.arc(190, 250, 62, Math.PI, 0); x.fill(); x.fillStyle = '#fff4e0'; x.beginPath(); x.moveTo(190, 250); x.arc(190, 250, 62, Math.PI * 1.3, Math.PI * 1.6); x.fill(); x.fillStyle = '#6b4a35'; x.fillRect(187, 248, 6, 62);
  } else {
    x.fillStyle = '#f0e6d6'; x.fillRect(0, 0, S, S); x.fillStyle = '#b9805a'; x.fillRect(0, 250, S, 110);
    x.fillStyle = '#ffffff'; x.beginPath(); x.ellipse(180, 262, 104, 30, 0, 0, 7); x.fill(); x.fillStyle = '#2f6d55'; x.beginPath(); x.moveTo(110, 170); x.lineTo(250, 170); x.quadraticCurveTo(246, 260, 180, 262); x.quadraticCurveTo(114, 260, 110, 170); x.fill();
    x.fillStyle = '#5a3420'; x.beginPath(); x.ellipse(180, 171, 70, 17, 0, 0, 7); x.fill(); x.fillStyle = '#e9c9a0'; x.beginPath(); x.ellipse(180, 171, 34, 7, 0.3, 0, 7); x.fill();
  }
  return c.transferToImageBitmap();
};
/** A drawn person on a street for the effects that sit on somebody, 360 by 360, and the same outline for the engine. They show on this figure, not on the person's own picture, where nobody has been looked for yet. */
const figure = (x: OffscreenCanvasRenderingContext2D, flat = false) => {
  const f = (c: string) => { x.fillStyle = x.strokeStyle = flat ? '#ff0000' : c; }, line = (w: number, ...p: number[]) => { x.lineWidth = w; x.lineCap = x.lineJoin = 'round'; x.beginPath(); x.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) x.lineTo(p[i], p[i + 1]); x.stroke(); };
  f('#1f2a44'); line(34, 160, 250, 152, 345); line(34, 200, 250, 210, 345); f('#e0563c'); line(28, 140, 172, 96, 214, 84, 158); line(28, 220, 172, 266, 210, 282, 150); x.beginPath(); x.roundRect(128, 152, 104, 112, 30); x.fill();
  f('#c98f6a'); line(20, 82, 146, 80, 136); line(20, 283, 138, 285, 128); line(30, 180, 146, 180, 130); x.beginPath(); x.ellipse(180, 92, 40, 48, 0, 0, 7); x.fill(); f('#2a1c18'); x.beginPath(); x.ellipse(180, 72, 45, 36, 0, Math.PI * 0.95, Math.PI * 2.05); x.fill(); if (flat) return;
  for (const s of [-1, 1]) { x.fillStyle = '#fff'; x.beginPath(); x.ellipse(180 + s * 16, 94, 8, 5, 0, 0, 7); x.fill(); x.fillStyle = '#2b1a12'; x.beginPath(); x.arc(180 + s * 16, 94, 4, 0, 7); x.fill(); } f('#8d4a3c'); line(3, 170, 119, 180, 122, 190, 119);
};
let person: ImageBitmap | null = null;
const FACE = [0, 0.5, 0.27, 0.225, 0.27, 0, 1], EYE = [0, 0.5, 94 / 360, 0.18, 0.06, 0, 1];
const draw = () => {
  if (person) return person; const c = new OffscreenCanvas(360, 360), x = c.getContext('2d')!, g = x.createLinearGradient(0, 0, 0, 360); g.addColorStop(0, '#5d7f9e'); g.addColorStop(1, '#c9b89a'); x.fillStyle = g; x.fillRect(0, 0, 360, 360);
  for (let i = 0; i < 6; i++) { x.fillStyle = i % 2 ? '#48627c' : '#6f8ca4'; x.fillRect(i * 64 - 10, 70 + ((i * 47) % 80), 60, 240); } x.fillStyle = '#7d776c'; x.fillRect(0, 296, 360, 64); figure(x);
  const m = new OffscreenCanvas(180, 180), y = m.getContext('2d')!; y.scale(0.5, 0.5); figure(y, true); const px = y.getImageData(0, 0, 180, 180).data, cells = Uint8Array.from({ length: 180 * 180 }, (_, i) => px[4 * i + 3]);
  comp!.mattes.set('drawn', { t: Float32Array.of(0), rect: Float32Array.of(0, 0, 1, 1), size: Uint16Array.of(180, 180), get: () => cells }); return (person = c.transferToImageBitmap());
};
/** What a run over a clip would have found: eyes that stay, hands that draw circles. */
const worn = (): Worn => {
  const hand = (s: number) => [Array.from({ length: 160 }, (_, i) => { const t = i * 0.05 - 1, a = t * 3.6; return [t, 0.5 + s * 0.28 + Math.cos(a) * 0.1 * s, 0.4 + Math.sin(a) * 0.13, 0.08, 0.08, 0, 1]; }).flat()];
  return { from: -1, to: 90, face: [[-1, ...FACE.slice(1), 90, ...FACE.slice(1)]], eyes: [[-1, ...EYE.slice(1), 90, ...EYE.slice(1)]], left: hand(1), right: hand(-1) };
};
const pictures = () => { if (imgs.length > 1) return imgs; if (!art.length) art = [0, 1, 2, 3].map(paint); return imgs.length ? [imgs[0], ...art.slice(1)] : art; };
const pics = (c: Clip): Picture | null => { if (!c.assetId) return standIn(c); if (c.assetId === 'drawn') { const b = draw(); return { img: b, w: 360, h: 360, rotation: 0, key: 'drawn' }; } const l = pictures(), i = +c.assetId % l.length, b = l[i]; return { img: b, w: b.width, h: b.height, rotation: 0, key: `${key}${i}` }; };
const pic = (n: number, dur: number, o: Partial<Clip> = {}) => newClip('image', { id: `p${n}`, assetId: String(n), dur, fit: 'cover', ...o });

const project = (m: Extract<Ask, { type: 'draw' }>): [Project, number] => {
  if (m.kind === 'template') {
    let p = made.get(m.id);
    if (!p) {
      p = newProject();
      const l = pictures();
      applyTemplate(p, m.template!, l.map((b, i) => ({ id: String(i), kind: 'image', name: '', size: 0, duration: 0, width: b.width, height: b.height, rotation: 0, fps: 0, hasAudio: false, codec: '' })));
      made.set(m.id, p);
    }
    return [p, m.t % Math.max(0.1, projectDuration(p) - 1e-3)];
  }
  const p = newProject(); p.width = 360; p.height = Math.round((360 * m.h) / m.w);
  const a = pic(0, 60); p.tracks[0].clips = [a];
  if (m.kind === 'effect') { a.effect = m.id; a.effectAmount = m.amount; const n = needOf(m.id); if (n) { a.assetId = 'drawn'; draw(); if (n === 'cut') a.matte = 'drawn'; else a.worn = worn(); if (n === 'face') Object.assign(a, { scale: 1.9, y: 0.43 }); m.t += 1.2; } }
  if (m.kind === 'filter') { a.filter = m.id; a.filterAmount = m.amount; }
  if (m.kind === 'move') { // id: in, out or loop, and which
    const [slot, id] = m.id.split('|'); p.bg.color = '#202329'; Object.assign(a, { dur: slot === 'loop' ? 60 : 1.7, fit: 'cover', scale: 0.72, animInDur: 0.8, animOutDur: 0.8, [slot === 'in' ? 'animIn' : slot === 'out' ? 'animOut' : 'animLoop']: id });
  }
  if (m.kind === 'transition') { a.dur = 2; p.tracks[0].clips.push(pic(1, 2, { start: 2, trans: { id: m.id, dur: 1 } })); return [p, 1.5 + m.t]; }
  return [p, m.t];
};

onFonts(() => { if (comp) comp.fontEpoch++; });
self.onmessage = (e: MessageEvent<Ask>) => {
  const m = e.data;
  if (m.type === 'pictures') { for (const b of imgs) b.close(); imgs = m.imgs; key = m.key; made.clear(); if (m.base) void loadFonts(m.base); return; }
  let img: ImageBitmap | null = null;
  try {
    if (!comp) { comp = new Compositor(new OffscreenCanvas(m.w, m.h)); comp.small = true; }
    const [p, t] = project(m);
    comp.render(p, t, pics, m.w, m.h);
    img = comp.canvas.transferToImageBitmap();
  } catch (x) { console.warn('preview', m.id, x); }
  self.postMessage({ n: m.n, key: m.key, img }, img ? [img] : []);
};
