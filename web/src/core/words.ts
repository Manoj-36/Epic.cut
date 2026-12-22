// Words of a caption with the moment each one is spoken. Times count from the start of the text clip, so moving or
// copying the clip needs no work, and cutting its front only shifts them. They may lie outside the clip: a caption
// that was trimmed and is pulled open again gets its words back at the right moments.
import type { Clip } from './model.ts';
import { letters } from './script.ts';

/** `p`: how sure the speech model was, 0..1. Missing when a person wrote or corrected the word. */
export interface Word { text: string; start: number; end: number; p?: number }

export const tokens = (s: string): string[] => s.match(/\S+/g) ?? [];
const weight = (s: string) => letters(s).length + 1;
const round = (t: number) => Math.round(t * 1000) / 1000;

/** Shares a stretch of time among words by their length. */
export const spread = (ts: string[], from: number, to: number): Word[] => {
  const all = ts.reduce((n, t) => n + weight(t), 0) || 1;
  let at = 0;
  return ts.map((text) => { const a = from + ((to - from) * at) / all; at += weight(text); return { text, start: round(a), end: round(from + ((to - from) * at) / all) }; });
};

/** Gives new text the times of the old words. Words that stayed keep theirs, corrected ones take over the times of what they replace. */
export const realign = (old: Word[], ts: string[]): Word[] => {
  if (!old.length) return [];
  const n = old.length, m = ts.length, L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = old[i].text === ts[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out: Word[] = [];
  let i = 0, j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && old[i].text === ts[j]) { out.push(old[i++]); j++; continue; }
    const a = i, b = j;
    while (i < n || j < m) { if (i < n && j < m && old[i].text === ts[j]) break; if (j >= m || (i < n && L[i + 1][j] >= L[i][j + 1])) i++; else j++; }
    const fresh = ts.slice(b, j);
    if (!fresh.length) continue;
    if (i - a === fresh.length) fresh.forEach((text, k) => out.push({ text, start: old[a + k].start, end: old[a + k].end }));
    else if (i > a) out.push(...spread(fresh, old[a].start, old[i - 1].end));
    else {
      // Nothing was replaced: use the pause here, or share the time of the word before (or after).
      const prev = out[out.length - 1], next = old[i], from = prev?.end ?? Math.min(0, next?.start ?? 0), to = next?.start ?? from;
      if (to - from >= 0.12 * fresh.length) out.push(...spread(fresh, from, to));
      else if (prev) { out.pop(); const s = spread([prev.text, ...fresh], prev.start, prev.end); out.push({ ...prev, end: s[0].end }, ...s.slice(1)); }
      else if (next) { const s = spread([...fresh, next.text], next.start, next.end); out.push(...s.slice(0, -1)); old = old.slice(); old[i] = { ...next, start: s[s.length - 1].start }; }
    }
  }
  return out;
};

const seen = new WeakMap<Word[], { text: string; out: Word[] }>();
/** The timed words of a text clip, in step with its text however that was changed. Null when it has none. */
export const wordsOf = (c: Pick<Clip, 'words' | 'text'>): Word[] | null => {
  const ws = c.words, text = c.text?.text ?? '';
  if (!ws?.length) return null;
  const hit = seen.get(ws);
  if (hit?.text === text) return hit.out;
  const ts = tokens(text), out = ts.length === ws.length && ts.every((t, i) => t === ws[i].text) ? ws : realign(ws, ts);
  seen.set(ws, { text, out });
  return out;
};

/** The word being spoken at a moment of the clip: it stays lit until the next begins. -1 before the first. */
export const spokenAt = (ws: Word[], local: number) => { let k = -1; while (k + 1 < ws.length && ws[k + 1].start <= local + 1e-3) k++; return k; };

export const shiftWords = (ws: Word[], d: number): Word[] => ws.map((w) => ({ ...w, start: round(w.start + d), end: round(w.end + d) }));
/** Two lists that would look and sound the same. Edits copy the whole project, so being the same list says little. */
export const sameWords = (a?: Word[], b?: Word[]) => a === b || (!!a && !!b && a.length === b.length && a.every((w, i) => w.text === b[i].text && w.start === b[i].start && w.p === b[i].p));
/** For anything that stretches a caption in time. */
export const stretchWords = (ws: Word[], k: number): Word[] => ws.map((w) => ({ ...w, start: round(w.start * k), end: round(w.end * k) }));

/** Where in the text each word begins. */
export const offsets = (text: string) => [...text.matchAll(/\S+/g)].map((x) => x.index);

/** Shares the words of a caption between its two halves after a cut. A cut before the first or after the last word leaves the text whole on both. */
export const divide = (a: Clip, b: Clip, local: number) => {
  const ws = wordsOf(a);
  if (!ws || !a.text || !b.text) return;
  const k = ws.filter((w) => (w.start + w.end) / 2 < local).length;
  if (k === 0 || k === ws.length) { b.words = shiftWords(ws, -local); return; }
  const text = a.text.text, at = offsets(text)[k];
  a.text.text = text.slice(0, at).trimEnd(); b.text.text = text.slice(at);
  a.words = ws.slice(0, k); b.words = shiftWords(ws.slice(k), -local);
};

// ---------- lines ----------

/** Times here are on the timeline, or in the source, whichever the words were in. */
export interface Line { start: number; end: number; text: string; words?: Word[] }
export interface Fit { chars: number; min: number; max: number; pause: number }
/** 42 characters is about two lines on a tall picture. */
export const FIT: Fit = { chars: 42, min: 1, max: 6, pause: 0.9 };

/** Room a word takes, in Latin letters. An akshara is about one and a half times as wide. */
const room = (s: string) => letters(s).length * (/[\u0900-\u0d7f]/.test(s) ? 1.5 : 1);

/** Groups words into captions: short enough to read, broken where the speaker pauses or a sentence ends. */
export const linesOf = (ws: Word[], fit: Fit = FIT): Line[] => {
  const n = ws.length, len = ws.map((w) => room(w.text));
  // best[j]: cheapest way to have broken everything before word j into lines.
  const best = new Float64Array(n + 1).fill(Infinity), from = new Int32Array(n + 1);
  best[0] = 0;
  for (let j = 1; j <= n; j++) {
    const gap = j < n ? ws[j].start - ws[j - 1].end : 9, t = ws[j - 1].text;
    const end = /[.?!…।॥][”"')\]]*$/.test(t) ? 0.9 : /[,;:،][”"')\]]*$/.test(t) ? 0.35 : 0;
    const cut = 1 - Math.max(end, Math.min(0.85, Math.max(0, gap) * 2));
    let chars = -1;
    for (let i = j - 1; i >= 0; i--) {
      chars += len[i] + 1;
      const dur = ws[j - 1].end - ws[i].start;
      if (i < j - 1 && (chars > fit.chars || dur > fit.max || ws[i + 1].start - ws[i].end >= fit.pause)) break;
      const empty = Math.max(0, 1 - chars / fit.chars), c = best[i] + cut + empty * empty * 0.8 + Math.max(0, fit.min - dur) * 0.6;
      if (c < best[j]) { best[j] = c; from[j] = i; }
    }
  }
  const cuts: [number, number][] = [];
  for (let j = n; j > 0; j = from[j]) cuts.unshift([from[j], j]);
  const out = cuts.map(([i, j]): Line => ({ start: ws[i].start, end: ws[j - 1].end, text: ws.slice(i, j).map((w) => w.text).join(' '), words: ws.slice(i, j) }));
  // Stay on screen a little after the last word, and close small gaps so captions do not blink.
  out.forEach((l, i) => {
    const next = out[i + 1]?.start ?? Infinity;
    l.end = Math.min(next, Math.max(l.end + 0.3, l.start + fit.min));
    if (next - l.end < 0.3) l.end = next;
  });
  return out;
};
