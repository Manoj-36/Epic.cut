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

/**
 * Two readings of one line that each miss a piece, "FROMSOCIET" and "SOCIETY", are laid over each other: "FROM SOCIETY".
 * `known`: share of a text's letters that are in words of the language.
 */
export const stitch = (found: FoundText[], known: (s: string) => number): FoundText[] => {
  const out = found.map((x) => ({ ...x })), flat = (s: string) => [...s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')];
  for (let i = 0; i < out.length; i++) for (let j = 0; j < out.length; j++) {
    const a = out[i], b = out[j]; if (!a || !b || i === j || a.path || b.path || Math.abs(a.rot - b.rot) > 3 || Math.abs(a.rot) > 8 || Math.abs(a.y - b.y) > Math.min(a.h, b.h) * 0.5 || Math.abs(Math.log(a.h / b.h)) > 0.3) continue;
    const p = flat(a.text), q = flat(b.text), l0 = a.x - a.w / 2, r0 = a.x + a.w / 2, l1 = b.x - b.w / 2, r1 = b.x + b.w / 2, over = Math.min(r0, r1) - Math.max(l0, l1); if (p.length < q.length || q.length < 4 || over < Math.min(a.w, b.w) * 0.55 || shared(a, b) < Math.min(a.end - a.start, b.end - b.start) * 0.4) continue;
    // Where the second one begins in the first: nearly all letters that lie over each other have to be the same.
    let at = -1, best = 0.2; for (let o = 0; o + 3 < p.length; o++) { const n = Math.min(q.length, p.length - o); if (n < q.length * 0.7) break; let bad = 0; for (let k = 0; k < n; k++) if (p[o + k] !== q[k]) bad++; if (bad / n <= best) { best = bad / n - 1e-6; at = o; } }
    if (at < 0) continue;
    const front = (() => { let n = 0; for (let c = 0; c < a.text.length; c++) { if (n === at) return a.text.slice(0, c).trim(); if (/[\p{L}\p{N}]/u.test(a.text[c])) n++; } return a.text; })(), tail = p.length - at > q.length ? a.text.slice(-(p.length - at - q.length)).trim() : '';
    const whole = [front, b.text, tail].filter(Boolean).join(' '); if (flat(whole).length < p.length || known(whole) < Math.max(0.9, known(a.text))) continue;
    const x0 = Math.min(l0, l1), x1 = Math.max(r0, r1); out[i] = { ...a, text: whole, x: (x0 + x1) / 2, w: x1 - x0, start: Math.min(a.start, b.start), end: Math.max(a.end, b.end), confidence: Math.max(a.confidence, b.confidence), style: { ...a.style, ...('text' in a.style ? { text: whole } : {}) }, ...(a.start <= b.start ? {} : { animIn: b.animIn, animInDur: b.animInDur }), ...(a.end >= b.end ? {} : { animOut: b.animOut, animOutDur: b.animOutDur }) }; out[j] = undefined as unknown as FoundText; j = -1;
  }
  return out.filter(Boolean);
};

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
  const s2 = (x: FoundText) => bare(x.text), bare = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  out = out.filter((x) => {
    const s = bare(x.text), y = s.length > 1 && out.find((q) => q !== x && q.confidence >= x.confidence && bare(q.text).length > s.length && bare(q.text).includes(s) && Math.abs(q.y - x.y) < q.h * 0.6 && Math.abs(Math.log(q.h / x.h)) < 0.5 && Math.abs(q.x - x.x) < (q.w - x.w) / 2 + 0.03 && shared(q, x) > -0.5 && !out.some((o) => o !== q && o !== x && Math.abs(o.y - x.y) < q.h * 0.6 && Math.abs(o.x - x.x) < (o.w + x.w) / 2 && o.start >= Math.min(x.end, q.end) - 0.05 && o.end <= Math.max(x.start, q.start) + 0.05));
    if (y) { y.start = Math.min(y.start, x.start); y.end = Math.max(y.end, x.end); }
    return !y;
  });
  // The same words further on a moment later: they travel, or the camera does. One text that moves.
  out.sort((a, b) => a.start - b.start);
  for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
    const a = out[i], b = out[j], s = bare(a.text); if (s.length < 2 || s !== bare(b.text) || b.start - a.end > 0.35 || b.start - a.end < -0.2 || Math.abs(Math.log(a.h / b.h)) > 0.5 || out.some((q) => q !== a && q !== b && bare(q.text) === s && q.start > a.start + 0.02 && q.start < b.start - 0.02 && Math.abs(q.y - a.y) < a.h)) continue; // it had another look in between
    const at = (x: FoundText) => x.path ?? [{ t: (x.start + x.end) / 2, x: x.x, y: x.y }], l = at(a)[at(a).length - 1]; const far = Math.hypot(b.x - l.x, b.y - l.y); if (far > 0.3 || (far < 0.02 && (a.style.font !== b.style.font || a.style.weight !== b.style.weight))) continue; // in the same place in another font: a look that changes
    const lead = b.end - b.start > a.end - a.start ? b : a, still = far < 0.012; Object.assign(a, { ...lead, start: a.start, end: Math.max(a.end, b.end), animIn: a.animIn, animInDur: a.animInDur, animOut: b.animOut, animOutDur: b.animOutDur, animLoop: '', path: still ? a.path : [...at(a), ...at(b)] }); out.splice(j--, 1);
  }
  // Where new words appear in the very place of others, the others have gone.
  for (const a of out) for (const b of out) if (b.start > a.start + 0.12 && a.end > b.start + 0.12 && b.confidence > 0.85 && s2(a) !== s2(b) && Math.abs(a.y - b.y) < Math.max(a.h, b.h) * 0.4 && Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2) > Math.min(a.w, b.w) * 0.6) { a.end = +(b.start + 0.05).toFixed(3); a.animOut = ''; }
  // Words of one line, and lines right above each other, that come or go within a tenth of a second do so together.
  for (const k of ['start', 'end'] as const) for (const x of out) for (const q of out) if (q !== x && (x.row ? q.row === x.row : !q.row && beside(x, q) && Math.abs(Math.log(x.h / q.h)) < 0.3) && Math.abs(q[k] - x[k]) < (x.row ? 0.2 : 0.09) && x.w * x.confidence > q.w * q.confidence) q[k] = x[k];
  const tall = Math.max(0, ...out.map((x) => x.h));
  // A fine line that seems to lean, right beside two or more level lines of a title, was seen while the picture was smeared.
  for (const x of out) if (x.h < 0.03 && Math.abs(x.rot) > 4 && new Set(out.filter((q) => q !== x && Math.abs(q.rot) < 2 && q.h < 0.12 && Math.abs(q.x - x.x) < (q.w + x.w) / 2 && Math.abs(q.y - x.y) < tall * 4 && shared(q, x) > 0.2).map(s2)).size > 1) x.rot = 0;
  for (const x of out) {
    const by = out.filter((q) => beside(x, q)); if (!by.length || x.h > tall * 0.6) continue;
    const big = by.reduce((a, b) => (b.h > a.h ? b : a)); if (big.h < x.h * 1.5) continue;
    // Small print follows the moment most of its title leaves or arrives.
    const block = out.filter((q) => q !== x && q.h > x.h * 1.4 && Math.abs(q.y - x.y) < tall * 4 && shared(q, x) > 0.3 * Math.min(q.end - q.start, x.end - x.start)), ends = block.map((q) => q.end), last = Math.max(...ends), first = Math.min(...block.map((q) => q.start));
    if (ends.filter((e) => Math.abs(e - last) < 0.08).length > 1 && x.end > last + 0.25) x.end = last;
    if (x.start < first && first - x.start < 0.4) x.start = first;
    // Letters this fine are often seen late. When all lines of the title came at one moment, and are one title with this one, it came then too.
    const looks = out.filter((q) => q !== x && q.start < x.start && shared(q, x) > -0.6 && by.some((p) => s2(p) === s2(q) && Math.abs(p.y - q.y) < p.h)).concat(by), born = [...new Set(by.map(s2))].map((w) => Math.min(...looks.filter((q) => s2(q) === w).map((q) => q.start)));
    if (x.h < 0.03 && by.length && x.start > Math.min(...born) + 0.12 && x.start - Math.min(...born) < 2 && Math.max(...born) - Math.min(...born) < 0.12) { x.start = Math.min(...born); x.animIn = ''; }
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
  out = out.filter((x) => x.end - x.start > 0.07 && !(x.confidence < 0.72 && [...x.text.replace(/\s/g, '')].length <= 3 && !out.some((q) => beside(x, q))));
  // What is still there twice at one time is one text.
  out.sort((a, b) => b.end - b.start - (a.end - a.start));
  out = out.filter((x, i) => !out.slice(0, i).some((q) => s2(q) === s2(x) && Math.abs(q.x - x.x) < 0.06 && Math.abs(q.y - x.y) < q.h * 0.5 && shared(q, x) > (x.end - x.start) * 0.5));
  return out.sort((a, b) => a.start - b.start || a.y - b.y);
};
