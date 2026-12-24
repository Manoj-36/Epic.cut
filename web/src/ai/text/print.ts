// Small print: whole sentences in tiny, often very narrow letters. One look at a small picture loses letters there, so the lines
// are found once more in the sharpest picture there is, pulled apart sideways, read at several moments, and put to the vote.
import { kin, plain } from './words.ts';
import type { Sight } from './glance.ts';

export interface Print { from: number; to: number; text: string; lines: Sight[]; x: number; y: number; w: number; h: number; pitch: number } // lines: from top to bottom, each at the moment it was read best; pitch: from one line to the next
export interface Said { text: string; conf: number }

/** What several readings of the same line say together, letter by letter, and where most of them saw a space. */
export const agree = (all: Said[]): string => {
  const l = all.map((q) => { const s: string[] = [], sp: boolean[] = []; let gap = false; for (const c of q.text) if (/\s/.test(c)) gap = s.length > 0; else { s.push(c); sp.push(gap); gap = false; } return { s, sp, v: q.conf ** 4 }; }).filter((q) => q.s.length).sort((a, b) => b.v - a.v); if (!l.length) return '';
  // The one that is most like all the others gives the frame.
  const base = l.map((q) => ({ q, v: l.reduce((a, o) => a + (o === q ? 0 : kin(o.s.join(''), q.s.join('')) * Math.min(o.s.length, q.s.length) * o.v), 0) + q.v })).sort((a, b) => b.v - a.v)[0].q, n = base.s.length;
  const at = Array.from({ length: n }, () => new Map<string, number>()), more = Array.from({ length: n + 1 }, () => new Map<string, number>()), add = (m: Map<string, number>, c: string, v: number) => m.set(c, (m.get(c) ?? 0) + v), wide = new Float64Array(n + 1); let sum = 0;
  for (const { s, sp, v } of l) {
    const m = s.length, W = m + 1, d = new Uint16Array((n + 1) * W); for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) d[i * W + j] = !i ? j : !j ? i : Math.min(d[(i - 1) * W + j - 1] + (base.s[i - 1] === s[j - 1] ? 0 : 1), d[(i - 1) * W + j] + 1, d[i * W + j - 1] + 1);
    if (d[n * W + m] > n * 0.4) continue; sum += v; let i = n, j = m, plus = '';
    while (i || j) {
      const here = d[i * W + j], same = i && j && here === d[(i - 1) * W + j - 1] + (base.s[i - 1] === s[j - 1] ? 0 : 1);
      if (!same && j && here === d[i * W + j - 1] + 1) { plus = s[--j] + plus; continue; }
      if (plus) add(more[i], plus, v); plus = ''; add(at[i - 1], same ? s[j - 1] : '', v); i--; if (same) { j--; if (sp[j]) wide[i] += v; }
    }
    if (plus) add(more[0], plus, v);
  }
  const top = (m: Map<string, number>): [string, number] => [...m].sort((a, b) => b[1] - a[1])[0] ?? ['', 0]; let out = '';
  for (let i = 0; i <= n; i++) { const [c, v] = top(more[i]); if (wide[i] > sum * 0.4 && out) out += ' '; if (v > sum * 0.5) out += c; if (i < n) out += top(at[i])[0]; } return out;
};

/** The same words in the same place, found in several stretches, are one: the longest look counts. */
export const settlePrint = (all: Print[]): Print[] => {
  const out: Print[] = []; for (const p of [...all].sort((a, b) => b.to - b.from - (a.to - a.from))) { const o = out.find((o) => Math.min(o.to, p.to) - Math.max(o.from, p.from) > -0.35 && Math.abs(o.x - p.x) < Math.min(o.w, p.w) / 2 && Math.abs(o.y - p.y) < Math.max(o.h, p.h) / 2 && kin(o.text, p.text) > 0.7); if (o) { o.from = Math.min(o.from, p.from); o.to = Math.max(o.to, p.to); } else out.push(p); } return out;
};

/** Stretches in which the same long rows of tiny letters stand. `all`: what quick looks saw. */
export const printSpans = (all: Sight[], step: number): { from: number; to: number; seen: Sight[] }[] => {
  const rows: { s: Sight[] }[] = [];
  for (const q of all) if (q.h < 0.055 && q.w > q.h * 7 && plain(q.text).length > 16 && Math.abs(q.a) < 0.1) { const r = rows.find((r) => { const o = r.s[r.s.length - 1]; return q.t - o.t < step * 4.5 && Math.abs(q.y - o.y) < q.h * 0.45 && Math.abs(q.x - o.x) < q.w * 0.3 && kin(q.text, o.text) > 0.5; }); if (r) r.s.push(q); else rows.push({ s: [q] }); }
  const out: { from: number; to: number; seen: Sight[] }[] = [];
  for (const { s } of rows.filter((r) => r.s.length > 3).sort((a, b) => a.s[0].t - b.s[0].t)) { const from = s[0].t, to = s[s.length - 1].t, o = out.find((o) => Math.min(o.to, to) - Math.max(o.from, from) > Math.min(o.to - o.from, to - from) * 0.5); if (o) { o.from = Math.min(o.from, from); o.to = Math.max(o.to, to); o.seen.push(...s); } else out.push({ from, to, seen: [...s] }); }
  return out;
};

/**
 * Reads one such stretch. `look`: lines at a moment, found in a sharp picture and read at several widths. Rows that lie close under each other become one text.
 */
export const readPrint = async (span: { from: number; to: number; seen: Sight[] }, step: number, look: (t: number) => Promise<{ at: Sight; said: Said[] }[]>, spell: (s: string) => string, known: (s: string) => number, prose: (s: string) => string | null = () => null): Promise<Print[]> => {
  const len = span.to - span.from, when = [0.35, 0.6, 0.85].map((k) => span.from + Math.round((len * k) / step) * step), rows: { at: Sight[]; said: Said[] }[] = [], mid = span.seen;
  for (const t of [...new Set(when)]) for (const { at, said } of await look(t)) {
    if (!mid.some((o) => Math.abs(o.y - at.y) < Math.max(o.h, at.h) * 2.2 && Math.abs(o.x - at.x) < (o.w + at.w) / 2)) continue;
    const r = rows.find((r) => r.at.some((o) => Math.abs(o.y - at.y) < at.h * 0.4 && Math.abs(o.x - at.x) < Math.max(o.w, at.w) * 0.25)); if (r) { r.at.push(at); r.said.push(...said); } else rows.push({ at: [at], said: [...said] });
  }
  const full = new Map<string, string>(), lines = rows.filter((r) => r.at.length > 1 || when.length < 3).map((r) => { const best = r.at.sort((a, b) => b.conf - a.conf)[0], raw = agree(r.said), text = spell(raw); full.set(text, raw); return { ...best, text }; }).filter((l) => plain(l.text).length > 3).sort((a, b) => a.y - b.y), blocks: Sight[][] = [];
  for (const l of lines) { const b = blocks.find((b) => { const o = b[b.length - 1]; return l.y - o.y < Math.max(l.h, o.h) * 1.9 && l.y > o.y + l.h * 0.4 && Math.abs(Math.log(l.h / o.h)) < 0.45 && Math.min(l.x + l.w / 2, o.x + o.w / 2) - Math.max(l.x - l.w / 2, o.x - o.w / 2) > Math.min(l.w, o.w) * 0.5; }); if (b) b.push(l); else blocks.push([l]); }
  return blocks.map((b): Print => {
    const x0 = Math.min(...b.map((l) => l.x - l.w / 2)), x1 = Math.max(...b.map((l) => l.x + l.w / 2)), y0 = b[0].y - b[0].h / 2, y1 = b[b.length - 1].y + b[b.length - 1].h / 2, mine = span.seen.filter((q) => q.y > y0 && q.y < y1 && q.x > x0 && q.x < x1);
    return { from: Math.min(...mine.map((q) => q.t), span.to) - step / 2, to: Math.max(...mine.map((q) => q.t), span.from) + step / 2, text: b.map((l) => l.text).join('\n'), lines: b, x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0, pitch: b.length > 1 ? (b[b.length - 1].y - b[0].y) / (b.length - 1) : b[0].h };
    // Read well or left out as a whole: half right sentences are worse than none.
  }).filter((p) => plain(p.text).length > 14 && known(p.text.replace(/\n/g, ' ')) > 0.72)
    // Plainly sentences: now slips of a letter and lost spaces are put right word by word.
    .map((p) => { const lines = p.lines.map((l) => ({ ...l, text: prose(full.get(l.text) ?? l.text) ?? l.text })); return { ...p, lines, text: lines.map((l) => l.text).join('\n') }; });
};
