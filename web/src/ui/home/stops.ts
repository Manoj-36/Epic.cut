// When the browser closes the page by itself, nothing in the page hears of it. So the page keeps a small note of what it is
// doing while it is in view. If that note is still there at the next start, the page was closed in the middle of it: the
// person is told what it was, can go on with a cut-out where it stopped, and the last five are listed under "About and
// licences". Everything stays on this device.
import type { Held } from '../../ai/track/protocol.ts';
import { get, player, subscribe, toast } from '../store.ts';
import { erase, read, write } from './db.ts';

export interface Stop { when: number; doing: string }
const NOW = 'epic.now', LIST = 'epic.stops', TRIED = 'epic.stops.look';
const local = { get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* blocked */ } } };
const parse = <T,>(s: string | null): T | null => { try { return s ? (JSON.parse(s) as T) : null; } catch { return null; } };
export const stops = () => parse<Stop[]>(local.get(LIST)) ?? [];
const add = (s: Stop) => local.set(LIST, JSON.stringify([s, ...stops()].slice(0, 5)));

// ---------- what is going on ----------
let work = '', last = ''; // work: a long job, in words, with how far it is
/** A long job says what it is at. Empty when it is over. */
export const doing = (w: string) => { if (work === w) return; work = w; mark(); };
const words = () => { const s = get(); return work || (s.view !== 'editor' ? 'Home' : player.playing ? 'playing' : s.sheet ? `the ${s.sheet.replace(/^i:/, '')} panel` : 'editing'); };
const mark = () => { if (document.hidden) return; const w = words(); if (w === last) return; last = w; local.set(NOW, JSON.stringify({ doing: w, when: Date.now() } satisfies Stop)); };
const calm = () => { last = ''; local.set(NOW, null); };

// ---------- a cut-out that was not finished ----------
interface Open { project: string; clip: string; held: Held }
const KEY = 'cut-held'; let line: Promise<unknown> = Promise.resolve();
export const holdCut = (o: Open) => { line = line.then(() => write('blobs', KEY, o)).catch(() => {}); };
export const dropCut = () => { line = line.then(() => erase('blobs', KEY)).catch(() => {}); };
export const heldCut = () => read<Open>('blobs', KEY).catch(() => undefined);

/** At the start, once the last project is open again. `resume` goes on with a cut-out. */
export const lookBack = async (resume: (clip: string, held: Held) => void) => {
  const was = parse<Stop>(local.get(NOW)); calm();
  // Until now a phone tried the graphics chip for the cut-out first. Its file here without an answer: the page was closed during that try.
  if (!local.get(TRIED)) { local.set(TRIED, '1'); try { const files = await (await caches.open('epic-cutout-2')).keys(), gpu = files.filter((r) => /asyncify/.test(r.url)), said = await (await caches.open('epic-cutout-chip')).keys(); if (gpu.length && !said.length) add({ when: 0, doing: 'Cut out, in its first seconds' }); } catch { /* nothing is known */ } }
  if (was) add(was);
  document.addEventListener('visibilitychange', () => { if (document.hidden) calm(); else mark(); }); addEventListener('pagehide', calm); subscribe(mark); player.subscribe(mark); mark();
  if (!was) return; const h = await heldCut(), here = h && get().view === 'editor' && get().project.id === h.project;
  const who = () => (matchMedia('(pointer: coarse)').matches ? 'phone' : 'browser');
  if (here) toast(`Your ${who()} closed Epic Cut at ${Math.round(h.held.at * 100)}% of the cut-out. Nothing is lost.`, { action: { label: 'Carry on', run: () => resume(h.clip, h.held) } });
  else if (/^Cut out/.test(was.doing)) toast(`Your ${who()} closed Epic Cut during ${was.doing}. Your project is safe.`, {});
};
