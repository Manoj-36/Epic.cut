// What a person's own corrections teach: a word that was read wrong, a font or a transition that was taken for another.
// Each lesson keeps the studied video it came from, so one edit counts once however often it is saved. Lessons that the person
// went against are not used. Everything here is plain data; where it is kept is up to src/ui/panels/fx/lessons.ts.
import type { Project } from './model.ts';
import type { Study } from './template.ts';

export type Kind = 'word' | 'font' | 'cut';
/** What one studied video taught. `kept`: read right, or right enough to be left alone in a finished edit. */
export interface Taught { id: string; at: number; fixes: { kind: Kind; from: string; to: string }[]; kept: { kind: Kind; from: string }[] }
/** A rule made of what was taught. `n`: videos it was corrected in; `on`: enough of them to be used. */
export interface Lesson { kind: Kind; from: string; to: string; n: number; on: boolean }

const LAST = 60, letters = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '');
export const keyOf = (l: { kind: Kind; from: string; to: string }) => `${l.kind}|${l.from}|${l.to}`;

/** Letters to change, add or drop to get from one word to the other. */
const apart = (a: string, b: string) => {
  const x = [...a], y = [...b]; let row = y.map((_, i) => i + 1);
  x.forEach((c, i) => { let left = i + 1, up = i; row = row.map((r, j) => { const v = Math.min(left + 1, r + 1, up + (c === y[j] ? 0 : 1)); up = r; left = v; return v; }); });
  return y.length ? row[y.length - 1] : x.length;
};
/** A slip of the reader, not a new text: nearly the same letters. The case alone is a matter of style. */
const slip = (a: string, b: string) => { const x = letters(a), y = letters(b), n = Math.max([...x].length, [...y].length); return !!x && !!y && n > 2 && (x === y ? a.trim().toLowerCase() !== b.trim().toLowerCase() && a.split(/\s+/).length !== b.split(/\s+/).length : apart(x, y) <= Math.max(1, Math.floor(n / 4))); };

/** Pairs of what was read and what it was made, word by word. Null when the text is another one altogether. */
export const wordFixes = (read: string, now: string): { from: string; to: string }[] | null => {
  const a = read.split(/\s+/).filter((w) => letters(w)), b = now.split(/\s+/).filter((w) => letters(w));
  if (!a.length || !b.length || a.length > 60 || b.length > 60) return null;
  // The cheapest way to lay the words side by side: equal ones, one for one, or two that are really one.
  const cost: number[][] = [], from: [number, number][][] = [];
  const pair = (x: string, y: string) => { const p = letters(x), q = letters(y); return p === q ? 0 : slip(x, y) ? 0.4 : 1.4; };
  for (let i = 0; i <= a.length; i++) { cost.push([]); from.push([]); for (let j = 0; j <= b.length; j++) {
    let best = i + j ? Infinity : 0, via: [number, number] = [0, 0];
    const go = (di: number, dj: number, c: number) => { if (i >= di && j >= dj && cost[i - di][j - dj] + c < best) { best = cost[i - di][j - dj] + c; via = [di, dj]; } };
    go(1, 0, 1); go(0, 1, 1); if (i && j) go(1, 1, pair(a[i - 1], b[j - 1]));
    if (i > 1 && j) { const w = a[i - 2] + a[i - 1]; if (letters(w) === letters(b[j - 1])) go(2, 1, 0.3); else if (slip(w, b[j - 1])) go(2, 1, 0.7); }
    if (i && j > 1) { const w = b[j - 2] + b[j - 1]; if (letters(w) === letters(a[i - 1])) go(1, 2, 0.3); else if (slip(a[i - 1], w)) go(1, 2, 0.7); }
    cost[i].push(best); from[i].push(via);
  } }
  if (cost[a.length][b.length] > Math.max(1, Math.max(a.length, b.length) * 0.5)) return null;
  const out: { from: string; to: string }[] = [];
  for (let i = a.length, j = b.length; i || j;) { const [di, dj] = from[i][j], x = a.slice(i - di, i).join(' '), y = b.slice(j - dj, j).join(' '); if (di && dj && x.toLowerCase() !== y.toLowerCase() && slip(x, y)) out.unshift({ from: trim(x).toLowerCase(), to: trim(y) }); i -= di; j -= dj; }
  return out;
};
const trim = (s: string) => s.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{M}\p{N}]+$/gu, '');

/** What the person changed in edits made from a studied video. `done`: the edit was finished, so what was left alone was right. */
export const taughtBy = (p: Project, done: boolean, at: number): Taught[] => {
  const all = new Map<string, Taught>(), clips = p.tracks.flatMap((t) => t.clips);
  for (const c of clips) {
    const r = c.read; if (!r || r.id !== c.id) continue;
    let t = all.get(r.of); if (!t) all.set(r.of, (t = { id: r.of, at, fixes: [], kept: [] }));
    const fix = (kind: Kind, from: string, to: string) => { if (!t.fixes.some((f) => f.kind === kind && f.from === from && f.to === to)) t.fixes.push({ kind, from, to }); };
    const keep = (kind: Kind, from: string) => { if (done && !t.kept.some((f) => f.kind === kind && f.from === from)) t.kept.push({ kind, from }); };
    if (r.text !== undefined && c.text) {
      const w = wordFixes(r.text, c.text.text); if (w) { for (const f of w) fix('word', f.from, f.to); for (const x of r.text.split(/\s+/)) { const k = trim(x).toLowerCase(); if (letters(k) && !w.some((f) => f.from.split(' ').includes(k))) keep('word', k); } }
    }
    if (r.font !== undefined && c.text) { if (c.text.font !== r.font) fix('font', r.font, c.text.font); else keep('font', r.font); }
    if (r.trans !== undefined) { const now = c.trans?.id ?? ''; if (now !== r.trans) fix('cut', r.trans, now); else keep('cut', r.trans); }
  }
  // A look that was changed in some places and left in others was not read wrong.
  for (const t of all.values()) { t.kept = t.kept.filter((k) => k.kind !== 'word' || !t.fixes.some((f) => f.kind === 'word' && f.from === k.from)); }
  return [...all.values()].filter((t) => t.fixes.length || t.kept.length);
};
/** Puts new ones in the place of older ones of the same video, and lets go of the oldest. */
export const mergeTaught = (was: Taught[], more: Taught[]) => [...was.filter((t) => !more.some((m) => m.id === t.id)), ...more.map((m) => { const o = was.find((t) => t.id === m.id); return o && !m.kept.length ? { ...m, kept: o.kept.filter((k) => !m.fixes.some((f) => f.kind === k.kind && f.from === k.from)) } : m; })].sort((a, b) => a.at - b.at).slice(-LAST);

/** Looks and cuts are easily changed for the sake of taste, so they have to be corrected in more videos than a word, and never left alone. */
const NEED = { word: 1, font: 3, cut: 3 };
export const lessonsOf = (all: Taught[]): Lesson[] => {
  const m = new Map<string, Lesson>();
  for (const t of all) for (const f of t.fixes) { const k = keyOf(f), l = m.get(k); if (l) l.n++; else m.set(k, { ...f, n: 1, on: false }); }
  for (const l of m.values()) {
    const against = all.filter((t) => t.kept.some((k) => k.kind === l.kind && k.from === l.from)).length, other = Math.max(0, ...[...m.values()].filter((q) => q !== l && q.kind === l.kind && q.from === l.from).map((q) => q.n));
    l.on = l.n >= NEED[l.kind] && !against && l.n > other;
  }
  return [...m.values()].sort((a, b) => Number(b.on) - Number(a.on) || b.n - a.n || a.from.localeCompare(b.from));
};

/** The case the word had in the picture. */
const dressed = (to: string, like: string) => { const up = like.replace(/[^\p{L}]/gu, ''); return up.length > 1 && up === up.toUpperCase() && up !== up.toLowerCase() ? to.toUpperCase() : up && up === up.toLowerCase() && to === to.toUpperCase() ? to.toLowerCase() : to; };
/**
 * Uses the lessons on a study. A word is only touched when it is no word of the language and was not read surely, or when it was
 * corrected in several videos. What was read stays noted, so a lesson that does harm is found out by the next correction.
 */
export const applyLessons = (s: Study, lessons: Lesson[], isWord: (w: string) => boolean): Study => {
  const on = lessons.filter((l) => l.on), words = new Map(on.filter((l) => l.kind === 'word').map((l) => [l.from, l])), fonts = new Map(on.filter((l) => l.kind === 'font').map((l) => [l.from, l])), cuts = new Map(on.filter((l) => l.kind === 'cut').map((l) => [l.from, l]));
  const used = new Set<string>(), long = Math.max(1, ...[...words.keys()].map((k) => k.split(' ').length));
  const texts = s.texts?.map((x) => {
    const read = { text: x.text, font: x.style.font }; let text = x.text;
    if (words.size) text = x.text.split('\n').map((line) => {
      const w = line.split(' '), out: string[] = [];
      for (let i = 0; i < w.length;) {
        let hit = 0;
        for (let n = Math.min(long, w.length - i); n && !hit; n--) {
          const piece = w.slice(i, i + n).join(' '), l = words.get(trim(piece).toLowerCase()); if (!l || (l.n < 2 && (x.confidence > 0.93 || w.slice(i, i + n).every((q) => isWord(q))))) continue;
          out.push(piece.replace(trim(piece), () => dressed(l.to, trim(piece)))); used.add(`${trim(piece)} is ${dressed(l.to, trim(piece))}`); hit = n;
        }
        if (!hit) { out.push(w[i]); hit = 1; } i += hit;
      }
      return out.join(' ');
    }).join('\n');
    const f = x.style.font ? fonts.get(x.style.font) : undefined; if (f) used.add(`${f.to} in place of ${f.from}`);
    return { ...x, text, read, style: f ? { ...x.style, font: f.to } : x.style };
  });
  const shots = s.shots.map((q, i) => { if (!i) return q; const l = cuts.get(q.trans); if (l) used.add(`cut:${l.from}:${l.to}`); return { ...q, read: q.trans, ...(l ? { trans: l.to, transDur: l.to ? q.transDur || 0.4 : 0 } : {}) }; });
  return { ...s, shots, ...(texts ? { texts } : {}), ...(used.size ? { learned: [...used] } : {}) };
};
