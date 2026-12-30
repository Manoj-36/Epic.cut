// Whole-text tools of the text bar: a text that lasts as long as the video, and one text for each of its lines.
import { type Clip, type Project, findClip, projectDuration, uid } from './model.ts';
import { place } from './ops.ts';

const out = (p: Project, id: string): Clip | null => { const f = findClip(p, id); if (!f || f.track.locked) return null; f.track.clips = f.track.clips.filter((c) => c.id !== id); return f.clip; };
const tidy = (p: Project) => { p.tracks = p.tracks.filter((t) => t.clips.length || t.kind === 'main'); };
const later = (c: Clip, by: number) => { for (const k of Object.values(c.kf)) for (const q of k) q.t += by; for (const w of c.words ?? []) { w.start += by; w.end += by; } };

/** Stretches a text over the whole video. Its keys and spoken words stay at their moments. False when it already does. */
export const lasting = (p: Project, id: string): boolean => {
  const f = findClip(p, id); if (!f || f.track.locked) return false;
  const rest = projectDuration({ ...p, tracks: p.tracks.map((t) => ({ ...t, clips: t.clips.filter((c) => c.id !== id) })) }), end = rest > 0.05 ? rest : f.clip.start + f.clip.dur, was = f.clip;
  if (was.start < 1e-3 && Math.abs(was.dur - end) < 1e-3) return false;
  const from = f.track.id, c = out(p, id)!; later(c, c.start); c.start = 0; c.dur = end; place(p, c, from); tidy(p); return true;
};
/** The lines of a text, or its sentences when it has only one line. */
export const partsOf = (text: string) => { const l = text.split('\n').map((x) => x.trim()).filter(Boolean); return l.length > 1 ? l : (text.match(/[^.!?\u0964\u0965]+[.!?\u0964\u0965]*\s*/g) ?? []).map((x) => x.trim()).filter(Boolean); };
/** One text for each part, one after the other, sharing the time by how much there is to read. Returns their ids. */
export const autoSplit = (p: Project, id: string): string[] => {
  const f = findClip(p, id); if (!f || f.track.locked || !f.clip.text) return [];
  const parts = partsOf(f.clip.text.text); if (parts.length < 2) return [];
  const c = f.clip, at = f.track.clips.indexOf(c), weigh = parts.map((s) => s.length + 6), all = weigh.reduce((a, b) => a + b, 0); let t = c.start;
  const made = parts.map((text, i): Clip => { const dur = (c.dur * weigh[i]) / all, n = structuredClone(c); delete n.words; delete n.text!.small; if (n.text!.keep) n.text!.keep = undefined; Object.assign(n, { id: i ? uid() : c.id, start: t, dur, kf: {}, animInDur: Math.min(c.animInDur, dur / 2), animOutDur: Math.min(c.animOutDur, dur / 2) }); n.text!.text = text; t += dur; return n; });
  f.track.clips.splice(at, 1, ...made); return made.map((n) => n.id);
};
