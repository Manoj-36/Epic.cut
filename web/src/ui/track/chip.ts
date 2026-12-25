// The graphics chip of an iPhone or iPad looks at a picture many times faster than its processor. But there the browser
// closes the page when it takes too much memory, so the chip works alone in its own worker, and a note is made before
// every run: if that note is still there at the next start, the page was closed in the middle, and the chip is never tried
// again on this device. The first run is also compared with what the processor saw (ai/track/worker.ts, `proof`).
import { isApple } from '../home/apple.ts';

const NOTE = 'epic.cut.chip';
type Said = 'gpu' | 'cpu' | 'try' | null;
const read = (): Said => { try { return localStorage.getItem(NOTE) as Said; } catch { return 'cpu'; } }; // without a place for the note nothing is risked
const write = (v: Said) => { try { if (v) localStorage.setItem(NOTE, v); else localStorage.removeItem(NOTE); } catch { /* read() says no */ } };
if (read() === 'try') write('cpu');
/** What is known of the chip here: it did well, or it is left alone. */
export const said = (v?: 'gpu' | 'cpu'): Said => { if (v) write(v); return read(); };
let asked: Promise<{ half: boolean } | null> | null = null;
/** The chip, when it may be used for a cut-out on this phone or tablet. half: it can work with 16-bit numbers. Computers choose by themselves in the worker. */
export const chipHere = async (): Promise<{ half: boolean } | null> => {
  if (!isApple() || read() === 'cpu') return null;
  return (asked ??= (async () => { try { const a = await (navigator as { gpu?: { requestAdapter: () => Promise<{ features?: { has: (n: string) => boolean } } | null> } }).gpu?.requestAdapter(); return a ? { half: !!a.features?.has('shader-f16') } : null; } catch { return null; } })());
};
/** A run begins: `now` puts the note down, `back` takes it away. Whoever leaves the page or puts the phone away has not lost it to the run, so then the note is taken back. */
const watched = (now: () => void, back: () => void): (() => void) => {
  const hold = () => (document.hidden ? back() : now()); hold(); document.addEventListener('visibilitychange', hold); addEventListener('pagehide', back);
  return () => { document.removeEventListener('visibilitychange', hold); removeEventListener('pagehide', back); };
};
export const begun = (): (() => void) => { const was = read(), over = watched(() => write('try'), () => write(was)); return () => { over(); if (read() === 'try') write(was); }; };

// Two parts of the processor at work at once take more memory than one. The same note, for that.
const TWO = 'epic.cut.two', two = (v?: string | null): string | null => { try { if (v) localStorage.setItem(TWO, v); else if (v === null) localStorage.removeItem(TWO); return localStorage.getItem(TWO); } catch { return 'one'; } };
if (two() === 'try') two('one');
/** May the cut-out keep two parts of the processor busy here? */
export const twoHere = (): boolean => two() !== 'one' && (navigator.hardwareConcurrency || 1) > 2 && ((navigator as { deviceMemory?: number }).deviceMemory ?? 4) > 2;
export const twoBegun = (): (() => void) => { if (!twoHere()) return () => {}; const over = watched(() => two('try'), () => two(null)); return () => { over(); if (two() === 'try') two(null); }; };

/** How long the last cut-outs took on this device, for "About and licences". */
export interface Took { when: number; clip: number; took: number; fast: boolean } // clip, took: seconds
const TIMES = 'epic.cut.times', WRONG = 'epic.cut.trouble';
/** What went wrong with the last cut-outs, for "About and licences". Stays on this device. */
export interface Trouble { when: number; why: string }
export const troubles = (): Trouble[] => { try { const l = JSON.parse(localStorage.getItem(WRONG) ?? '[]'); return Array.isArray(l) ? l : []; } catch { return []; } };
export const noteTrouble = (why: string) => { try { localStorage.setItem(WRONG, JSON.stringify([{ when: Date.now(), why: why.slice(0, 160) }, ...troubles()].slice(0, 5))); } catch { /* not kept */ } };
export const times = (): Took[] => { try { const l = JSON.parse(localStorage.getItem(TIMES) ?? '[]'); return Array.isArray(l) ? l : []; } catch { return []; } };
export const noteTime = (t: Took) => { try { localStorage.setItem(TIMES, JSON.stringify([t, ...times()].slice(0, 5))); } catch { /* not kept */ } };
