// Runs in the page for make.mjs: draws the words of a test case frame by frame and hands the pictures to Node.
import { newClip, type Clip, type TextStyle } from '../../src/core/model.ts';
import { allFonts } from '../../src/engine/fonts.ts';
import { drawText, layoutText } from '../../src/engine/text.ts';
import { TextPainter, canvas } from '../../src/ai/text/render.ts';

type T = Partial<Clip> & { style: TextStyle; rot: number };
const clip = (x: T): Clip => newClip('text', { start: x.start, dur: x.dur, text: x.style, x: x.x, y: x.y, rotation: x.rot, animIn: x.animIn, animInDur: x.animInDur, animOut: x.animOut, animOutDur: x.animOutDur, animLoop: x.animLoop });
/** Where the letters really are, outline included, before any movement. */
const ink = (k: Clip) => {
  const L = layoutText(k.text!, 1080), x = canvas(L.w + L.pad * 2, L.h + L.pad * 2, true), { width: W, height: H } = x.canvas;
  drawText(x, L, { ...k.text!, shadow: 0, bgOn: false }, { ...k, animLoop: '' }, { letters: null } as never, 0);
  const d = x.getImageData(0, 0, W, H).data; let a = 1e9, b = 0, l = 1e9, r = 0;
  for (let y = 0; y < H; y++) for (let q = 0; q < W; q++) if (d[(y * W + q) * 4 + 3] > 100) { a = Math.min(a, y); b = Math.max(b, y + 1); l = Math.min(l, q); r = Math.max(r, q + 1); }
  const s = (k.rotation * Math.PI) / 180, dx = (l + r) / 2 - W / 2, dy = (a + b) / 2 - H / 2;
  return { x: k.x + 0.5 + (dx * Math.cos(s) - dy * Math.sin(s)) / 1080, y: k.y + 0.5 + (dx * Math.sin(s) + dy * Math.cos(s)) / 1920, w: (r - l) / 1080, h: (b - a) / 1920, lines: L.lines.map((q) => q.s) };
};
Object.assign(window, { draw: async (c: { texts: T[]; dur: number; fps: number }, to: string) => {
  await allFonts(location.href);
  const W = 720, H = 1280, cs = c.texts.map(clip), ps = cs.map((k) => new TextPainter(k, 1080, 1920, W / 1080)), x = canvas(W, H, true);
  for (let i = 0; i < c.dur * c.fps; i++) {
    x.clearRect(0, 0, W, H); for (const p of ps) p.draw(x, i / c.fps);
    await fetch(to, { method: 'POST', mode: 'no-cors', body: new Blob([x.getImageData(0, 0, W, H).data]) });
  }
  return cs.map(ink);
}, ready: true });
