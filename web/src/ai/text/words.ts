// Small helpers for words: gaps between letters, capitals, likeness.
import type { Sign } from './lexicon.ts';

/** The letters of a reading with the empty space before each, measured in the clean letters `in` (a mask and the area they fill). Leaning letters are stood up first. */
export const signsOf = (text: string, at: number[], each: number[], on: { m: ArrayLike<number>; w: number; h: number; box: [number, number, number, number] } | null): Sign[] => {
  const letters = [...text], real = letters.map((c, i) => ({ c, i })).filter((q) => q.c !== ' '), s: Sign[] = real.map((q, k) => ({ c: q.c, sure: each[q.i] ?? 1, gap: 0, said: k > 0 && q.i - real[k - 1].i > 1, x: k ? ((at[real[k - 1].i] + at[q.i]) / 2) * (on?.w ?? 1) : 0 }));
  if (!on) { for (const q of s) q.gap = q.said ? 0.4 : 0; return s; }
  const { m, w, box } = on, H = box[3] - box[1], mid = (box[1] + box[3]) / 2, wide = box[2] - box[0] + H;
  // The lean at which the most columns are empty.
  const gapsAt = (lean: number) => { const col = new Uint8Array(Math.ceil(wide)), off = H / 2 - box[0]; for (let y = box[1]; y < box[3]; y++) for (let x = box[0]; x < box[2]; x++) if (m[y * w + x] > 0.4) col[Math.max(0, Math.min(col.length - 1, Math.round(x + off + (y - mid) * lean)))] = 1; const a = col.indexOf(1), z = col.lastIndexOf(1), o: { x: number; g: number }[] = []; let run = 0, sum = 0; for (let x = a; x <= z; x++) if (!col[x]) run++; else { if (run) { o.push({ x: x - run / 2 - off, g: run }); sum += run; } run = 0; } return { o, sum }; };
  const up = gapsAt(0), lean = gapsAt(0.2), gaps = lean.sum > up.sum * 1.25 + H * 0.1 ? lean.o : up.o;
  // Every gap goes to the pair of letters it lies nearest to: the reader's own idea of where a letter is may be off by half a letter.
  for (const q of gaps.sort((p, r) => r.g - p.g)) { let b = 0; for (let k = 1; k < s.length; k++) if (!b || Math.abs(s[k].x - q.x) - (s[k].gap ? -H * 0.15 : 0) < Math.abs(s[b].x - q.x) - (s[b].gap ? -H * 0.15 : 0)) b = k; if (b && !s[b].gap && Math.abs(s[b].x - q.x) < H * 0.5) { s[b].gap = q.g / H; if (q.g > H * 0.1) s[b].x = q.x; } }
  return s;
};

/** The reader mixes up small and capital letters of the same shape. A word mostly in capitals is all capitals, and a nought between letters is an O. */
export const caps = (t: string) => t.replace(/(?<![0-9.,])0(?=[A-Za-z])|(?<=[A-Za-z])0(?![0-9])/g, (_, i: number) => (/[a-z]/.test(t[i + 1] ?? '') || /[a-z]/.test(t[i - 1] ?? '') ? 'o' : 'O')).split(' ').map((q) => { const l = q.replace(/[^a-z]/gi, ''), up = l.replace(/[a-z]/g, '').length; return l.length > 2 && up / l.length > 0.55 ? q.toUpperCase() : q; }).join(' ');

export const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '');
/** Share of the shorter word's letters that appear in the same order in the other one. */
export const kin = (a: string, b: string) => { const p = plain(a), q = plain(b); if (!p || !q) return 0; let r = new Uint16Array(q.length + 1); for (const x of p) { const n = new Uint16Array(q.length + 1); for (let j = 0; j < q.length; j++) n[j + 1] = x === q[j] ? r[j] + 1 : Math.max(r[j + 1], n[j]); r = n; } return r[q.length] / Math.min(p.length, q.length); };
