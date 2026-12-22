// The last look at what was read: lines are judged by their neighbours. A title of several lines comes and goes as one and has
// one colour, which small print between large letters is too fine to show by itself.
import type { FoundText } from './types.ts';

/** Share of letters that differ between two texts, 0 to 1. */
export const unlike = (a: string, b: string): number => {
  const p = [...a.toLowerCase().replace(/\s+/g, '')], q = [...b.toLowerCase().replace(/\s+/g, '')];
  if (!p.length || !q.length) return 1;
  let row = q.map((_, i) => i + 1);
  for (let i = 0; i < p.length; i++) { let left = i + 1, diag = i; row = row.map((up, j) => { const v = Math.min(up + 1, left + 1, diag + (p[i] === q[j] ? 0 : 1)); diag = up; left = v; return v; }); }
  return row[q.length - 1] / Math.max(p.length, q.length);
};
const shared = (a: FoundText, b: FoundText) => Math.min(a.end, b.end) - Math.max(a.start, b.start);
const rgb = (c = '') => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) || 0);
const hue = (c?: string) => { const [r, g, b] = rgb(c), m = Math.max(r, g, b), d = m - Math.min(r, g, b); return d < 40 ? null : ((m === r ? ((g - b) / d + 6) % 6 : m === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60); };
const near = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b)) < 28;
/** Lines right above or below, on screen at the same time. */
const beside = (a: FoundText, b: FoundText) => a !== b && Math.abs(a.rot - b.rot) < 4 && Math.abs(a.y - b.y) < (a.h + b.h) / 2 + Math.max(a.h, b.h) * 0.9 && Math.abs(a.x - b.x) < (a.w + b.w) / 2 && shared(a, b) > 0.25 * Math.min(a.end - a.start, b.end - b.start);

export const tidy = (found: FoundText[]): FoundText[] => {
  let out = found.map((x) => ({ ...x }));
  // The same line read twice: the surer reading stays, for as long as either was seen.
  out.sort((a, b) => b.confidence - a.confidence);
  out = out.filter((x, i) => {
    const y = out.slice(0, i).find((q) => q.confidence > 0 && Math.abs(q.x - x.x) < 0.06 && Math.abs(q.y - x.y) < Math.max(0.012, q.h * 0.5) && shared(q, x) > Math.min(q.end - q.start, x.end - x.start) * 0.5 && unlike(q.text, x.text) < 0.45);
    if (y) { y.start = Math.min(y.start, x.start); y.end = Math.max(y.end, x.end); x.confidence = 0; }
    return !y;
  });
  // Half of a line, read a moment before or after the whole of it, is that line.
  const bare = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  out = out.filter((x) => {
    const s = bare(x.text), y = s.length > 1 && out.find((q) => q !== x && q.confidence >= x.confidence && bare(q.text).length > s.length && bare(q.text).includes(s) && Math.abs(q.y - x.y) < q.h * 0.6 && Math.abs(Math.log(q.h / x.h)) < 0.5 && Math.abs(q.x - x.x) < (q.w - x.w) / 2 + 0.03 && shared(q, x) > -0.5 && !out.some((o) => o !== q && o !== x && Math.abs(o.y - x.y) < q.h * 0.6 && Math.abs(o.x - x.x) < (o.w + x.w) / 2 && o.start >= Math.min(x.end, q.end) - 0.05 && o.end <= Math.max(x.start, q.start) + 0.05));
    if (y) { y.start = Math.min(y.start, x.start); y.end = Math.max(y.end, x.end); }
    return !y;
  });
  const tall = Math.max(0, ...out.map((x) => x.h));
  for (const x of out) {
    const by = out.filter((q) => beside(x, q)); if (!by.length || x.h > tall * 0.6) continue;
    const big = by.reduce((a, b) => (b.h > a.h ? b : a)); if (big.h < x.h * 1.5) continue;
    // Small print follows the moment most of its title leaves or arrives.
    const block = out.filter((q) => q !== x && q.h > x.h * 1.4 && Math.abs(q.y - x.y) < tall * 4), ends = block.map((q) => q.end), last = Math.max(...ends), first = Math.min(...block.map((q) => q.start));
    if (ends.filter((e) => Math.abs(e - last) < 0.08).length > 1 && x.end > last + 0.25) x.end = last;
    if (x.start < first && first - x.start < 0.4) x.start = first;
    const hues = block.map((q) => hue(q.style.color)), h0 = hue(big.style.color);
    if (h0 !== null && hues.every((h) => h !== null && near(h, h0)) && hue(x.style.color) !== null && x.h < big.h * 0.62) x.style = { ...x.style, color: big.style.color };
    // Letters this small do not show their font: it is that of the line that stands longest.
    const lead = block.reduce((p, q) => (q.end - q.start > p.end - p.start ? q : p), block[0]);
    if (lead && x.h < 0.02 && x.style.font !== lead.style.font && /^[\x20-\x7e]*$/.test(x.text + lead.text)) x.style = { ...x.style, font: lead.style.font, weight: Math.min(lead.style.weight ?? 400, 600), italic: lead.style.italic };
    if (x.animLoop === 'flicker' && block.every((q) => !q.animLoop)) x.animLoop = '';
  }
  // One line of a title with a coloured outline while the line beside it has none: that is the picture shining through.
  for (const x of out) { const e = x.style; if (e.stroke && hue(e.strokeColor) !== null && out.some((q) => beside(x, q) && !q.style.stroke && q.h > x.h * 0.8)) x.style = { ...e, stroke: 0 }; }
  // A short, doubtful reading that stands alone is far more often a pattern in the picture than a word.
  out = out.filter((x) => x.end - x.start > 0.03 && !(x.confidence < 0.72 && [...x.text.replace(/\s/g, '')].length <= 3 && !out.some((q) => beside(x, q))));
  return out.sort((a, b) => a.start - b.start || a.y - b.y);
};
