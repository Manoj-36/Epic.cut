// Small helpers for words: spaces, capitals, likeness.
/** Puts spaces where the letters stand clearly further apart than their neighbours. */
export const spaced = (text: string, at: number[], m: ArrayLike<number>, w: number, h: number, box: [number, number, number, number]): string => {
  const H = box[3] - box[1], cols: { x: number; g: number }[] = []; let run = 0;
  for (let x = box[0]; x < box[2]; x++) { let on = 0; for (let y = box[1]; y < box[3]; y++) if (m[y * w + x] > 0.4) { on = 1; break; } if (!on) run++; else { if (run) cols.push({ x: x - run / 2, g: run }); run = 0; } }
  void h; if (!cols.length) return text;
  const gs = cols.map((c) => c.g).sort((a, b) => a - b), base = gs[Math.floor(gs.length * 0.4)], letters = [...text], out: string[] = [];
  letters.forEach((c, i) => {
    if (c === ' ') return;
    if (out.length) {
      let j = i - 1, said = false; while (letters[j] === ' ') { said = true; j--; }
      const a = at[j] * w, b = at[i] * w, g = Math.max(0, ...cols.filter((q) => q.x > a && q.x < b).map((q) => q.g));
      if (g > base + H * (said ? 0.07 : 0.2) || (said && g > base * 1.6) || (g > base * 2.3 && g > H * 0.1)) out.push(' ');
    }
    out.push(c);
  });
  return out.join('');
};

/** The reader mixes up small and capital letters of the same shape. A word mostly in capitals is all capitals. */
export const caps = (t: string) => t.split(' ').map((q) => { const l = q.replace(/[^a-z]/gi, ''), up = l.replace(/[a-z]/g, '').length; return l.length > 2 && up / l.length > 0.55 ? q.toUpperCase() : q; }).join(' ');

export const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '');
/** Share of the shorter word's letters that appear in the same order in the other one. */
export const kin = (a: string, b: string) => { const p = plain(a), q = plain(b); if (!p || !q) return 0; let r = new Uint16Array(q.length + 1); for (const x of p) { const n = new Uint16Array(q.length + 1); for (let j = 0; j < q.length; j++) n[j + 1] = x === q[j] ? r[j] + 1 : Math.max(r[j + 1], n[j]); r = n; } return r[q.length] / Math.min(p.length, q.length); };
