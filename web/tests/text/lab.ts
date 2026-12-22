// Runs the text reader by itself: on a file picked by hand, or from score.mjs.
import { newClip, DEFAULT_TEXT } from '../../src/core/model.ts';
import { TextPainter } from '../../src/ai/text/render.ts';
import { type FoundText, TextStudy } from '../../src/ai/text/index.ts';
import { VideoReader } from '../../src/ai/text/source.ts';

const read = async (file: Blob, note = false) => {
  const r = await VideoReader.open(file), t0 = performance.now(), log: unknown[] = []; let asked = 0;
  const s = new TextStudy({ base: location.href, duration: r.duration, width: r.w, height: r.h, more: (t, w) => { asked++; return r.frame(t, w); }, log: note ? (a, b) => { log.push([a, b]); if (/found|lines|done/.test(a)) console.log(a, JSON.stringify(b)); } : undefined });
  (globalThis as any).NOTE = note ? (a: string, b: string) => log.push([a, b]) : undefined;
  await r.walk(480, (t) => s.wants(t), (c, t) => s.push(c, t));
  const walk = performance.now() - t0; if (note) console.log('walk', walk); const texts = await s.finish(), ms = performance.now() - t0; await r.close();
  return { texts, ms: Math.round(ms), walk: Math.round(walk), asked, log, seconds: r.duration };
};
/** The original beside our own drawing of what was found. */
const show = async (file: Blob, texts: FoundText[], times: number[], width = 200) => {
  const r = await VideoReader.open(file), H = Math.round((width * r.h) / r.w), cv = document.createElement('canvas'); cv.width = times.length * width; cv.height = H * 2; const x = cv.getContext('2d')!;
  const PH = Math.round((1080 * r.h) / r.w), ps = texts.map((f) => new TextPainter(newClip('text', { text: { ...DEFAULT_TEXT, ...f.style, text: f.text }, start: f.start, dur: f.end - f.start, x: f.x - 0.5, y: f.y - 0.5, rotation: f.rot, animIn: f.animIn, animInDur: f.animInDur, animOut: f.animOut, animOutDur: f.animOutDur, animLoop: f.animLoop }), 1080, PH, width / 1080));
  for (const [i, t] of times.entries()) { const f = await r.frame(t, 480); if (f) x.drawImage(f, i * width, 0, width, H); x.fillStyle = '#456'; x.fillRect(i * width, H, width, H); x.save(); x.beginPath(); x.rect(i * width, H, width, H); x.clip(); for (const p of ps) p.draw(x as never, t, i * width, H); x.restore(); }
  await r.close(); return cv;
};
const blob = async (u: string) => (await fetch(u)).blob();
Object.assign(window, { read: async (u: string, note: boolean) => read(await blob(u), note), show: async (u: string, texts: FoundText[], times: number[], w?: number) => (await show(await blob(u), texts, times, w)).toDataURL('image/jpeg', 0.75), ready: true });

document.querySelector('input')!.addEventListener('change', async (e) => {
  const f = (e.target as HTMLInputElement).files?.[0], out = document.getElementById('out')!, pics = document.getElementById('pics')!; if (!f) return;
  out.textContent = 'Reading…'; pics.replaceChildren();
  const r = await read(f); out.textContent = `${r.seconds.toFixed(1)} s of video read in ${(r.ms / 1000).toFixed(1)} s\n\n${r.texts.map((t) => `${t.start.toFixed(2)} to ${t.end.toFixed(2)}  ${t.text.replace(/\n/g, ' / ')}   ${t.style.font} ${t.style.weight}, in: ${t.animIn || 'none'}, out: ${t.animOut || 'none'}, loop: ${t.animLoop || 'none'}, sure: ${Math.round(t.confidence * 100)}%${t.note ? ` (${t.note})` : ''}`).join('\n') || 'No text found.'}`;
  pics.append(await show(f, r.texts, [...new Set(r.texts.flatMap((t) => [t.start + 0.1, (t.start + t.end) / 2]))].sort((a, b) => a - b).slice(0, 12)));
});
