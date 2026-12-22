// Captions are ordinary text clips with `caption: true`. These functions edit them as one list.
import { type Clip, type Project, type TextStyle, DEFAULT_TEXT, clamp, clipEnd, findClip, newClip, newTrack } from '../../../core/model.ts';
import { TEXT_PRESETS } from '../../../core/catalog.ts';
import { toSrt } from '../../../core/ops.ts';

export interface Line { start: number; end: number; text: string }
export const SHORT = 0.3;

const from = (id: string, o: Partial<TextStyle> = {}) => ({ ...TEXT_PRESETS.find((p) => p.id === id)?.style, ...o });
/** Styles that stay readable at caption size. */
export const CAP_STYLES: { id: string; name: string; style: Partial<TextStyle>; animIn?: string; animLoop?: string }[] = [
  { id: 'c-clean', name: 'Clean', style: from('plain', { font: 'Poppins', weight: 600, size: 62, stroke: 0.05, shadow: 0.4 }) },
  { id: 'c-bar', name: 'Bar', style: from('caption', { size: 56 }) },
  { id: 'c-karaoke', name: 'Karaoke', style: from('karaoke', { size: 66, upper: false }), animLoop: 'karaoke' },
  { id: 'c-pop', name: 'Word pop', style: from('wordpop', { size: 88 }), animLoop: 'wordpop' },
  { id: 'c-loud', name: 'Loud', style: from('thumbnail', { size: 92 }), animIn: 'pop' },
  { id: 'c-yellow', name: 'Yellow', style: from('plain', { font: 'Poppins', weight: 800, size: 66, color: '#ffe14d', stroke: 0.1, shadow: 0 }) },
  { id: 'c-paper', name: 'Paper', style: from('label', { size: 52, weight: 600 }) },
  { id: 'c-words', name: 'Word by word', style: from('plain', { font: 'Poppins', weight: 800, size: 68, stroke: 0.08, shadow: 0.2 }), animIn: 'words' },
  { id: 'c-typed', name: 'Typed', style: from('typed', { size: 52, align: 'center' }), animIn: 'type' },
  { id: 'c-film', name: 'Subtitle', style: from('quote', { size: 58, shadow: 0.7 }) },
  { id: 'c-kannada', name: 'ಕನ್ನಡ', style: from('kn-karaoke', { size: 68 }), animLoop: 'karaoke' },
];

export const capsOf = (p: Project): Clip[] => p.tracks.flatMap((t) => (t.kind === 'text' ? t.clips.filter((c) => c.caption) : [])).sort((a, b) => a.start - b.start);

const styled = (p: Project, like?: Clip): Clip => {
  if (like) { const c = structuredClone(like); c.kf = {}; return c; }
  const s = CAP_STYLES[0], k = Math.min(p.width, p.height) / 1080;
  return newClip('text', { caption: true, y: 0.3, text: { ...DEFAULT_TEXT, ...s.style, size: Math.round((s.style.size ?? 60) * k) } });
};

/** Adds captions on their own track, in the style of the ones already there. Lines never overlap. */
export const addCaps = (p: Project, lines: Line[]): string[] => {
  const have = capsOf(p), like = have[0], ids: string[] = [];
  const t = p.tracks.find((x) => x.kind === 'text' && !x.locked && x.clips.some((c) => c.caption)) ?? (() => { const n = newTrack('text'); p.tracks.push(n); return n; })();
  const sorted = [...lines].sort((a, b) => a.start - b.start);
  sorted.forEach((l, i) => {
    let a = Math.max(0, l.start), b = Math.max(a + SHORT, l.end);
    if (sorted[i + 1]) b = Math.min(b, Math.max(a + SHORT, sorted[i + 1].start));
    for (const c of t.clips) if (c.start < b - 1e-4 && clipEnd(c) > a + 1e-4) { if (c.start <= a) a = Math.max(a, clipEnd(c)); else b = Math.min(b, c.start); }
    if (b - a < 0.1) return;
    const c = styled(p, like);
    c.id = newClip('text').id; c.start = a; c.dur = b - a; c.text!.text = l.text;
    c.animInDur = Math.min(c.animInDur, c.dur / 2); c.animOutDur = Math.min(c.animOutDur, c.dur / 2);
    t.clips.push(c); ids.push(c.id);
  });
  return ids;
};

/** Moves one edge of a caption, held between its neighbours. */
export const setEdge = (p: Project, id: string, edge: 'start' | 'end', at: number) => {
  const f = findClip(p, id);
  if (!f) return;
  const { clip: c, track } = f, end = clipEnd(c);
  const lo = Math.max(0, ...track.clips.filter((x) => x.id !== id && x.start < c.start).map(clipEnd)), hi = Math.min(Infinity, ...track.clips.filter((x) => x.start > c.start).map((x) => x.start));
  if (edge === 'start') { const s = clamp(at, lo, end - SHORT); c.start = s; c.dur = end - s; } else c.dur = clamp(at, c.start + SHORT, hi) - c.start;
};

/** Splits a caption at a place in its words. Time is shared by the length of each half. */
export const splitCap = (p: Project, id: string, at?: number): string | null => {
  const f = findClip(p, id);
  if (!f || f.clip.dur < SHORT * 2) return null;
  const c = f.clip, text = c.text!.text;
  if (at === undefined || at <= 0 || at >= text.length) { const m = text.length / 2, gaps = [...text.matchAll(/\s+/g)].map((x) => x.index); at = gaps.length ? gaps.reduce((a, b) => (Math.abs(b - m) < Math.abs(a - m) ? b : a)) : text.length; }
  const left = text.slice(0, at).trimEnd(), right = text.slice(at).trimStart();
  const k = text.length ? clamp(at / text.length, 0.15, 0.85) : 0.5, cut = clamp(c.dur * (right ? k : 0.5), SHORT, c.dur - SHORT);
  const b: Clip = structuredClone(c);
  b.id = newClip('text').id; b.start = c.start + cut; b.dur = c.dur - cut; b.text!.text = right; b.kf = {};
  c.dur = cut; c.text!.text = left;
  f.track.clips.splice(f.index + 1, 0, b);
  return b.id;
};

/** Joins a caption with the one after it. */
export const mergeCap = (p: Project, id: string): boolean => {
  const caps = capsOf(p), i = caps.findIndex((c) => c.id === id), a = caps[i], b = caps[i + 1];
  if (!a || !b) return false;
  a.dur = clipEnd(b) - a.start;
  a.text!.text = [a.text!.text, b.text!.text].filter((x) => x.trim()).join(' ');
  for (const t of p.tracks) t.clips = t.clips.filter((c) => c.id !== b.id);
  return true;
};

export const styleCaps = (p: Project, id: string) => {
  const s = CAP_STYLES.find((x) => x.id === id), k = Math.min(p.width, p.height) / 1080;
  if (!s) return;
  for (const c of capsOf(p)) {
    const text = c.text!.text, indic = /[\u0c80-\u0cff]/.test(text);
    c.text = { ...DEFAULT_TEXT, ...s.style, text, size: Math.round((s.style.size ?? 60) * k) };
    if (indic && !/Kannada|Baloo/.test(c.text.font)) c.text.font = c.text.weight > 600 ? 'Baloo Tamma 2' : 'Noto Sans Kannada';
    c.animIn = s.animIn ?? ''; c.animLoop = s.animLoop ?? ''; c.animInDur = Math.min(0.4, c.dur / 2);
  }
};

/** Only the captions with words in them, as a subtitle file. */
export const srtOf = (p: Project) => toSrt({ ...p, tracks: [{ ...newTrack('text'), clips: capsOf(p).filter((c) => c.text!.text.trim()) }] });
