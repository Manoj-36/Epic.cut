import { Detector } from '../../src/ai/text/detect.ts';
import { FILES, fetchFile, runtimeOf } from '../../src/ai/text/files.ts';
import { frameOf } from '../../src/ai/text/pixels.ts';
import { VideoReader } from '../../src/ai/text/source.ts';

const base = location.href;
const file = async (u: string) => (await fetch(u)).blob();
Object.assign(window, {
  /** Only the finder, on one moment, for a look at its boxes. */
  peek: async (u: string, t: number, side = 480) => {
    const ort = await runtimeOf(base), d = await Detector.open(ort, await fetchFile(base, FILES.finder)), r = await VideoReader.open(await file(u)), c = (await r.frame(t, 480))!, f = frameOf(c, t);
    await d.find(f, side); const t0 = performance.now(), b = await d.find(f, side), ms = performance.now() - t0, x = c.getContext('2d')! as OffscreenCanvasRenderingContext2D;
    x.strokeStyle = '#0f0'; x.lineWidth = 2; for (const q of b) { x.save(); x.translate(q.cx, q.cy); x.rotate(q.a); x.strokeRect(-q.w / 2, -q.h / 2, q.w, q.h); x.restore(); }
    const cv = document.createElement('canvas'); cv.width = c.width; cv.height = c.height; cv.getContext('2d')!.drawImage(c, 0, 0);
    return { ms, b: b.map((q) => [q.cx, q.cy, q.w, q.h, (q.a * 57.3), q.score * 100].map(Math.round)), png: cv.toDataURL('image/jpeg', 0.7) };
  },
  ready: true,
});
