// Where the person's corrections are kept: on this device, for this browser, and nowhere else.
import { useSyncExternalStore } from 'react';
import { type Lesson, type Taught, keyOf, lessonsOf, mergeTaught, taughtBy } from '../../../core/learned.ts';
import type { Project } from '../../../core/model.ts';

interface Kept { v: 1; learn: boolean; taught: Taught[]; off: string[] } // off: marks of corrections that were taken out, so that an old project does not bring them back; no words in them
const KEY = 'epic-learned', NONE: Kept = { v: 1, learn: true, taught: [], off: [] };
let kept: Kept = (() => { try { const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Kept | null; return v?.v === 1 && Array.isArray(v.taught) && Array.isArray(v.off) && v.taught.every((t) => Array.isArray(t.fixes) && Array.isArray(t.kept)) ? v : NONE; } catch { return NONE; } })(), list = lessonsOf(kept.taught);
const subs = new Set<() => void>();
const put = (k: Kept) => { kept = k; list = lessonsOf(k.taught); for (const f of subs) f(); try { if (!k.taught.length && !k.off.length && k.learn) localStorage.removeItem(KEY); else localStorage.setItem(KEY, JSON.stringify(k)); } catch { /* lasts until the page closes */ } };
const sub = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };

export const useLessons = () => useSyncExternalStore(sub, () => list);
export const useLearning = () => useSyncExternalStore(sub, () => kept.learn);
/** What the next study may use. */
export const lessons = (): Lesson[] => (kept.learn ? list.filter((l) => l.on) : []);
export const setLearning = (learn: boolean) => put({ ...kept, learn });
const mark = (id: string, f: { kind: Lesson['kind']; from: string; to: string }) => { let h = 5381; for (const c of `${id}|${keyOf(f)}`) h = (Math.imul(h, 33) ^ c.codePointAt(0)!) >>> 0; return h.toString(36); };
const marks = (gone: (k: string) => boolean) => [...kept.off, ...kept.taught.flatMap((t) => t.fixes.filter((f) => gone(keyOf(f))).map((f) => mark(t.id, f)))].slice(-400);
export const dropLesson = (l: Lesson) => put({ ...kept, off: marks((k) => k === keyOf(l)), taught: kept.taught.map((t) => ({ ...t, fixes: t.fixes.filter((f) => keyOf(f) !== keyOf(l)) })) });
/** Forgets everything, and hands back what it takes to undo that. */
export const forgetAll = () => { const was = kept; put({ ...NONE, learn: kept.learn, off: marks(() => true) }); return () => put(was); };
/** Looks for corrections in an edit made from a studied video. `done`: it was exported, so what was left alone was right. */
export const learnFrom = (p: Project, done: boolean) => { if (!kept.learn) return; const t = taughtBy(p, done, Date.now()).map((x) => ({ ...x, fixes: x.fixes.filter((f) => !kept.off.includes(mark(x.id, f))) })).filter((x) => x.fixes.length || x.kept.length); if (t.length) put({ ...kept, taught: mergeTaught(kept.taught, t) }); };
