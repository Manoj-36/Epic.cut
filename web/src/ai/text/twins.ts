// The same letters read twice. Quick words, words that come one by one and words that lie over each other are read more than once, by more than one
// way of looking. Here what was read twice becomes one text again: a piece of a line that was read whole, one letter found inside a longer word,
// a word whose reading was broken off. Words that only follow each other in one place are left alone.
import type { FoundText } from './types.ts';

const bare = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s]/gu, '').trim(), wordsIn = (s: string) => bare(s).split(/\s+/).filter(Boolean);
/** Are these words, in this order and side by side, part of those? */
const partOf = (a: string[], b: string[]) => a.length > 0 && b.some((_, i) => a.every((w, k) => b[i + k] === w));
/** The same letters with one or two lost: `w ote` for `wrote`. */
const worn = (a: string, b: string) => { const p = [...a.replace(/\s/g, '')], q = [...b]; if (p.length < 3 || p.length >= q.length || q.length - p.length > 1 + Number(q.length > 6)) return false; let i = 0; for (const c of q) if (c === p[i]) i++; return i === p.length; };
const latin = (s: string) => !/[^\u0000-\u024f\u2000-\u20bf]/.test(s);

/** Set the same way: nothing says that the letters changed. */
export const alike = (a: FoundText, b: FoundText) => Math.abs(a.w - b.w) < 0.03 * b.w && (a.style?.font ?? '') === (b.style?.font ?? '') && !!a.style?.italic === !!b.style?.italic && Math.abs((a.style?.weight ?? 400) - (b.style?.weight ?? 400)) < 250;

/** Does it go more than half its own width away from its place? */
const roams = (f: FoundText) => !!f.path?.some((p) => Math.abs(p.x - f.x) > f.w / 2 || Math.abs(p.y - f.y) > f.h);

/** `early`: before the words are looked at one by one only what tells when a text comes and goes is put together; the pieces of a line still say when
 *  each word of it came. */
export const twins = (texts: FoundText[], early = false): FoundText[] => {
  const all = texts.map((f) => ({ ...f })), off = new Set<FoundText>(); let changed = false;
  // A line that was also read word by word, each at its own moment: the words say more.
  if (!early) for (const b of all) { const q = wordsIn(b.text); if (q.length < 2 || b.path) continue; const bits = all.filter((a) => a !== b && !off.has(a) && a.w * a.h < b.w * b.h && Math.abs(a.x - b.x) < b.w / 2 && Math.abs(a.y - b.y) < b.h / 2 && Math.min(a.end, b.end) - Math.max(a.start, b.start) > (b.end - b.start) * 0.7).sort((a, c) => a.x - c.x); if (bits.length > 1 && bits.flatMap((a) => wordsIn(a.text)).join(' ') === q.join(' ')) { off.add(b); changed = true; } }
  for (const a of all) for (const b of all) {
    if (a === b || off.has(a) || off.has(b) || a.path || roams(b) || Math.abs(a.rot - b.rot) > 4 || a.w * a.h > b.w * b.h * 1.05) continue;
    const w = Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2), h = Math.min(a.y + a.h / 2, b.y + b.h / 2) - Math.max(a.y - a.h / 2, b.y - b.h / 2); if (w <= 0 || h <= 0) continue;
    const inside = (w * h) / (a.w * a.h), both = Math.min(a.end, b.end) - Math.max(a.start, b.start), share = both / Math.max(0.01, a.end - a.start), p = wordsIn(a.text), q = wordsIn(b.text); if (inside < 0.7 || !p.length || !q.length) continue;
    const drop = () => { off.add(a); changed = true; }, same = p.join(' ') === q.join(' ');
    // One word whose place was seen twice, one time after the other or both at once.
    // Right after each other in another font it is a word that changes its letters: both stay.
    if (same && inside > 0.85 && a.w * a.h > b.w * b.h * 0.6 && (both > 0.05 || (both > -0.05 && alike(a, b)))) { b.start = Math.min(a.start, b.start); b.end = Math.max(a.end, b.end); drop(); continue; }
    // A piece of a line that is there in full.
    if (!early && share > 0.7 && (partOf(p, q) || (p.length < 3 && q.some((u) => worn(p.join(''), u))))) { drop(); continue; }
    // The end of a line that was lost: some of its words were still seen in its place.
    if (p.length > 1 && inside > 0.7 && partOf(p, q) && a.start > b.start && a.start - b.end < 0.1 && a.end > b.end) { b.end = a.end; b.animOut = a.animOut; b.animOutDur = a.animOutDur; drop(); continue; }
    // A single letter or digit inside a word of another script is a part of that word.
    if (!latin(b.text) && latin(a.text) && [...p.join('')].length === 1 && inside > 0.85 && Math.abs(a.start - b.start) < 0.12) { b.end = Math.max(a.end, b.end); drop(); }
  }
  return changed ? all.filter((f) => !off.has(f)) : texts;
};

/** Words of one line that came one by one: when each came, from the same words seen by themselves in their places (`seen`), or null. `at` holds the
 *  middle of each word, in widths of the picture (x) and heights (y). What lies between two known moments is taken evenly from them. */
export const oneByOne = (f: FoundText, ws: { text: string; x: number; y: number }[], seen: FoundText[]): { at: number; alone: boolean }[] | null => {
  if (ws.length < 2 || roams(f)) return null;
  const mine = ws.map((w) => seen.find((g) => g !== f && !g.path && Math.abs(g.x - w.x) < g.w / 2 && Math.abs(g.y - w.y) < g.h / 2 && g.w < f.w * 0.7 && g.start > f.start - 0.05 && Math.abs(g.end - f.end) < 0.15 && (bare(g.text) === bare(w.text) || worn(bare(g.text), bare(w.text))))), own = mine.map((g) => g?.start);
  if (own.filter((t) => t !== undefined).length < 2) return null; own[0] = Math.min(f.start, own[0] ?? f.start);
  const out = own.map((t, i) => { if (t !== undefined) return t; let a = i, b = i; while (own[a] === undefined) a--; while (b < own.length && own[b] === undefined) b++; return b < own.length ? own[a]! + ((own[b]! - own[a]!) * (i - a)) / (b - a) : own[a]!; });
  return out.every((t, i) => !i || t >= out[i - 1] - 0.02) && out[out.length - 1] - out[0] > 0.25 ? out.map((t, i) => ({ at: +t.toFixed(3), alone: !!mine[i] && bare(mine[i]!.text) === bare(ws[i].text) })) : null;
};
