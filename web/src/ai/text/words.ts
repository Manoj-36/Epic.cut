// Small helpers for words: spaces, capitals, likeness.
/** Puts spaces where the letters stand clearly further apart than their neighbours. */
export const spaced = (text: string, at: number[], m: ArrayLike<number>, w: number, h: number, box: [number, number, number, number]): string => {
  const H = box[3] - box[1], cols: { x: number; g: number }[] = []; let run = 0;
  for (let x = box[0]; x < box[2]; x++) { let on = 0; for (let y = box[1]; y < box[3]; y++) if (m[y * w + x] > 0.4) { on = 1; break; } if (!on) run++; else { if (run) cols.push({ x: x - run / 2, g: run }); run = 0; } }
  void h; if (!cols.length) return text;
  const gs = cols.map((c) => c.g).sort((a, b) => a - b), base = gs[Math.floor(gs.length * 0.4)], letters = [...text], out: string[] = [];
  // Every wide gap goes to the pair of letters it lies nearest to: the reader's own idea of where a letter is may be off by half a letter.
  const real = letters.map((c, i) => ({ c, i })).filter((q) => q.c !== ' '), between = real.slice(1).map((q, j) => ({ j, x: ((at[real[j].i] + at[q.i]) / 2) * w, g: 0, said: q.i - real[j].i > 1 }));
  for (const q of cols) { let b = between[0]; for (const o of between) if (Math.abs(o.x - q.x) < Math.abs(b.x - q.x)) b = o; if (b && Math.abs(b.x - q.x) < H * 0.5) b.g = Math.max(b.g, q.g); }
  real.forEach((q, i) => {
    if (i) { const { g, said } = between[i - 1]; if (g > base + H * (said ? 0.07 : 0.2) || (said && g > base * 1.6) || (g > base * 2.3 && g > H * 0.1)) out.push(' '); }
    out.push(q.c);
  });
  return out.join('');
};

/** The reader mixes up small and capital letters of the same shape. A word mostly in capitals is all capitals, and a nought between letters is an O. */
export const caps = (t: string) => t.replace(/(?<![0-9.,])0(?=[A-Za-z])|(?<=[A-Za-z])0(?![0-9])/g, (_, i: number) => (/[a-z]/.test(t[i + 1] ?? '') || /[a-z]/.test(t[i - 1] ?? '') ? 'o' : 'O')).split(' ').map((q) => { const l = q.replace(/[^a-z]/gi, ''), up = l.replace(/[a-z]/g, '').length; return l.length > 2 && up / l.length > 0.55 ? q.toUpperCase() : q; }).join(' ');

export const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '');
/** Share of the shorter word's letters that appear in the same order in the other one. */
export const kin = (a: string, b: string) => { const p = plain(a), q = plain(b); if (!p || !q) return 0; let r = new Uint16Array(q.length + 1); for (const x of p) { const n = new Uint16Array(q.length + 1); for (let j = 0; j < q.length; j++) n[j + 1] = x === q[j] ? r[j] + 1 : Math.max(r[j + 1], n[j]); r = n; } return r[q.length] / Math.min(p.length, q.length); };
