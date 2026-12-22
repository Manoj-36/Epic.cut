// Joins the words of two pieces that overlap, so that none is lost and none is said twice.
import type { Word } from '../../core/words.ts';

export const plain = (s: string) => s.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '');
/** Letters to change to turn one word into the other. */
export const distance = (a: ArrayLike<unknown>, b: ArrayLike<unknown>) => {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const r = [i]; for (let j = 1; j <= b.length; j++) r[j] = Math.min(r[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = r; }
  return row[b.length];
};
const mid = (w: Word) => (w.start + w.end) / 2;
const alike = (a: Word, b: Word) => { const x = plain(a.text), y = plain(b.text); return x === y || (Math.min(x.length, y.length) > 1 && (x.startsWith(y) || y.startsWith(x) || x.endsWith(y) || y.endsWith(x) || distance([...x], [...y]) <= Math.max(x.length, y.length) / 3)); };

/** `cut`: the moment where the first piece ends and the second begins. Times of both lists run on the same clock. */
export const stitch = (a: Word[], b: Word[], cut: number, lap: number): Word[] => {
  const near = (w: Word) => Math.abs(mid(w) - cut) <= lap + 0.5;
  // The longest row of words heard by both, in the same places. Join in the middle of it, away from both edges.
  let best = 0, ai = -1, bi = -1;
  for (let i = 0; i < a.length; i++) if (near(a[i])) for (let j = 0; j < b.length; j++) {
    let n = 0;
    while (i + n < a.length && j + n < b.length && near(b[j + n]) && Math.abs(mid(a[i + n]) - mid(b[j + n])) < 0.6 && plain(a[i + n].text) === plain(b[j + n].text) && plain(a[i + n].text)) n++;
    if (n > best) { best = n; ai = i; bi = j; }
  }
  if (best) {
    let k = 0; for (let q = 1; q < best; q++) if (Math.abs(mid(a[ai + q]) - cut) < Math.abs(mid(a[ai + k]) - cut)) k = q;
    return [...a.slice(0, ai + k + 1), ...b.slice(bi + k + 1).map((w) => ({ ...w, start: Math.max(w.start, a[ai + k].end) })).map((w) => ({ ...w, end: Math.max(w.end, w.start) }))];
  }
  // Nothing in common: each side keeps its own half.
  const left = a.filter((w) => mid(w) < cut), right = b.filter((w) => mid(w) >= cut);
  const l = left[left.length - 1], r = right[0];
  if (l && r && r.start < l.end + 0.15 && alike(l, r)) { if (plain(l.text).length >= plain(r.text).length) right.shift(); else left.pop(); }
  // A word both sides placed on the other's half would vanish. Put it back when its moment is free.
  const out = [...left, ...right];
  for (const w of [...a.filter((q) => mid(q) >= cut && mid(q) < cut + 0.4), ...b.filter((q) => mid(q) < cut && mid(q) > cut - 0.4)]) {
    if (out.some((o) => Math.min(o.end, w.end) - Math.max(o.start, w.start) > 0.3 * Math.min(o.end - o.start, w.end - w.start) || (Math.abs(mid(o) - mid(w)) < 0.6 && alike(o, w)))) continue;
    out.push(w); out.sort((p, q) => mid(p) - mid(q));
  }
  return out;
};
