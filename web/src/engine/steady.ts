// Words that lie still over a view that travels. The reader loses them and finds them again as the picture behind them changes,
// and hands over pieces. The points of their letters never change while everything round them does, so it is plain that they stayed.
import type { FoundText } from '../ai/text/types.ts';
import type { Moment, Size } from './frames.ts';
import { stillOn } from './travel.ts';

const letters = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '');
const side = (t: FoundText) => ({ a: t.x - t.w / 2, b: t.x + t.w / 2 });

/** Puts the pieces of such words together. `runs`: the stretches of travel, in seconds. */
export const steady = (texts: FoundText[], runs: { start: number; end: number }[], f: Moment[], z: Size): FoundText[] => {
  let all = texts;
  for (const run of runs) {
    const on = f.filter((m) => m.t >= run.start - 0.01 && m.t <= run.end + 0.01), mask = stillOn(on, z); if (!mask) continue;
    const share = (t: FoundText) => { let n = 0, k = 0; for (let y = Math.max(0, Math.floor((t.y - t.h / 2) * z.h)); y < Math.min(z.h, Math.ceil((t.y + t.h / 2) * z.h)); y++) for (let x = Math.max(0, Math.floor((t.x - t.w / 2) * z.w)); x < Math.min(z.w, Math.ceil((t.x + t.w / 2) * z.w)); x++) { n++; k += mask[y * z.w + x]; } return n ? k / n : 0; };
    const mine = all.filter((t) => !t.path && Math.min(t.end, run.end) - Math.max(t.start, run.start) > (t.end - t.start) * 0.7 && share(t) > 0.35); if (!mine.length) continue;
    // The longest reading of a place wins; shorter ones there are pieces of it.
    const whole: FoundText[] = [];
    for (const t of [...mine].sort((p, q) => letters(q.text).length - letters(p.text).length || q.end - q.start - (p.end - p.start))) {
      const w = whole.find((q) => { const p = side(q), r = side(t); return Math.abs(q.y - t.y) < Math.max(q.h, t.h) * 0.6 && Math.min(p.b, r.b) - Math.max(p.a, r.a) > (r.b - r.a) * 0.6; });
      if (!w) whole.push({ ...t, style: { ...t.style } });
    }
    for (const w of whole) { w.start = Math.min(run.start, w.start); w.end = Math.max(run.end, w.end); w.animLoop = ''; if (w.start <= run.start + 0.01) w.animIn = ''; if (w.end >= run.end - 0.01) w.animOut = ''; }
    // Words of one line stand a space apart.
    whole.sort((p, q) => p.x - q.x);
    for (let i = whole.length - 1; i > 0; i--) {
      const p = whole[i - 1], q = whole[i], gap = (side(q).a - side(p).b) * z.w, tall = Math.max(p.h, q.h) * z.h; if (Math.abs(p.y - q.y) > Math.max(p.h, q.h) * 0.6 || gap < -tall * 0.2 || gap > tall * 0.8) continue;
      const a = side(p).a, b = side(q).b, style = letters(p.text).length > letters(q.text).length ? p : q, text = `${p.text} ${q.text}`;
      whole.splice(i - 1, 2, { ...style, text, x: (a + b) / 2, w: b - a, y: (p.y + q.y) / 2, h: Math.max(p.h, q.h), start: Math.min(p.start, q.start), end: Math.max(p.end, q.end), style: { ...style.style, text }, confidence: Math.min(p.confidence, q.confidence), ...(style.read ? { read: { ...style.read, text } } : {}) });
    }
    all = [...all.filter((t) => !mine.includes(t)), ...whole].sort((p, q) => p.start - q.start || p.x - q.x);
  }
  return all;
};
