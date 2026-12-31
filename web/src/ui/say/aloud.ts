// Text to speech, the page's side: the voice at work, listening to a try, and putting it on the timeline.
import { useSyncExternalStore } from 'react';
import type { FromSay, SaidWord, ToSay } from '../../ai/say/protocol.ts';
import { type Clip, findClip } from '../../core/model.ts';
import { wav } from '../../core/sounds.ts';
import { linesOf } from '../../core/words.ts';
import { askNewer } from '../newer.ts';
import { addCaps, capsOf } from '../panels/inspect/captions.ts';
import { appBase } from '../player.ts';
import { addAssets, asOne, edit, get, importFiles, player, settle, toast } from '../store.ts';
import { endWork, showWork } from '../work.tsx';

export const SPEAKERS = [{ id: 'charvi', name: 'Charvi', sub: 'Woman' }, { id: 'satvik', name: 'Satvik', sub: 'Man' }], MOST = 600;
interface Said { key: string; sound: Float32Array<ArrayBuffer>; rate: number; words: SaidWord[] }
interface Now { step: 'idle' | 'making' | 'playing'; key: string; dur: number }
let now: Now = { step: 'idle', key: '', dur: 0 }, w: Worker | null = null, ready: Promise<void> | null = null, turn = 0, halt: ((e: Error) => void) | null = null, rest = 0, last: Said | null = null, node: AudioBufferSourceNode | null = null; const subs = new Set<() => void>(), put = (n: Now) => { now = n; for (const f of subs) f(); };
export const useAloud = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => now);
/** The way it is said last time, for the next text. */
const KEEP = 'epic.say'; export const keptWay = (): { voice: string; speed: number; caps: boolean } => { try { const k = JSON.parse(localStorage.getItem(KEEP) ?? '{}'); return { voice: SPEAKERS.some((s) => s.id === k.voice) ? k.voice : SPEAKERS[0].id, speed: k.speed >= 0.6 && k.speed <= 1.6 ? k.speed : 1, caps: !!k.caps }; } catch { return { voice: SPEAKERS[0].id, speed: 1, caps: false }; } }, keepWay = (v: ReturnType<typeof keptWay>) => { try { localStorage.setItem(KEEP, JSON.stringify(v)); } catch { /* private window */ } };

const close = () => { w?.terminate(); w = null; ready = null; }, send = (m: ToSay) => w!.postMessage(m);
const wake = () => { if (w) return; const n = (w = new Worker(new URL('../../ai/say/worker.ts', import.meta.url), { type: 'module' })); ready = new Promise<void>((y, bad) => { n.addEventListener('message', (e: MessageEvent<FromSay>) => { if (e.data.type === 'ready') y(); else if (e.data.type === 'failed') bad(new Error(e.data.message)); }); n.addEventListener('error', () => { void askNewer(); bad(new Error('stopped')); }); }); ready.catch(() => { if (w === n) close(); }); send({ type: 'begin', base: appBase() }); };
/** While somebody types, the voice gets ready, so that Listen answers sooner. */
export const warmAloud = () => { if (w || player.device?.tier === 'low') return; wake(); clearTimeout(rest); rest = window.setTimeout(close, 60e3); };
/** Everything after a text was read; the voice itself stays a minute, because the next try mostly follows soon. */
const read = (text: string, voice: string, speed: number, tell: (part: number) => void): Promise<Said> => {
  const key = JSON.stringify([text, voice, speed]); if (last?.key === key) return Promise.resolve(last); halt?.(new Error('cancelled')); clearTimeout(rest); const id = ++turn;
  return new Promise<Said>((ok, no) => {
    const over = (f: () => void) => { if (halt === stop) halt = null; clearTimeout(rest); rest = window.setTimeout(close, player.device?.tier === 'low' ? 15e3 : 60e3); f(); }, stop = (e: Error) => over(() => { if (e.message === 'cancelled' && turn === id) close(); no(e); }); halt = stop;
    wake();
    const mine = w!; mine.onmessage = (e: MessageEvent<FromSay>) => { const m = e.data; if (m.type === 'part' && m.id === id) tell(m.at); else if (m.type === 'failed' && m.id === id) stop(new Error(m.message)); else if (m.type === 'said' && m.id === id) over(() => ok((last = { key, sound: m.sound, rate: m.rate, words: m.words }))); }; mine.onerror = () => stop(new Error('stopped'));
    ready!.then(() => { if (turn === id && w === mine) send({ type: 'say', id, text, voice, speed }); }, (e) => stop(e as Error));
  });
};
const wrong = (e: unknown) => { const m = (e as Error).message; if (m === 'cancelled') return; console.warn('say', e); toast(/memory|allocat/i.test(m) ? 'This device ran out of memory. Close other apps and tabs, then try again.' : 'That did not work. Please try again.', { bad: true }); };

export const hushAloud = () => { if (node) { node.onended = null; try { node.stop(); } catch { /* already over */ } node.disconnect(); node = null; } if (now.step === 'playing') put({ step: 'idle', key: '', dur: 0 }); };
/** Stops what is being made or played. */
export const stopAloud = () => { halt?.(new Error('cancelled')); hushAloud(); };
/** Plays it once without putting it anywhere. */
export const listenAloud = async (text: string, voice: string, speed: number) => {
  if (now.step !== 'idle') { stopAloud(); return; } player.pause(); const c = player.unlock(), key = JSON.stringify([text, voice, speed]); put({ step: 'making', key, dur: 0 });
  try { const r = await read(text, voice, speed, () => {}); if (!r.sound.length) { put({ step: 'idle', key: '', dur: 0 }); toast('There is nothing to read in this text.'); return; } const b = c.createBuffer(1, r.sound.length, r.rate), s = c.createBufferSource(); b.copyToChannel(r.sound, 0); s.buffer = b; s.connect(c.destination); s.start(); node = s; put({ step: 'playing', key, dur: b.duration }); s.onended = () => { if (node === s) { node = null; put({ step: 'idle', key: '', dur: 0 }); } }; }
  catch (e) { put({ step: 'idle', key: '', dur: 0 }); wrong(e); }
};
const box = (at: number) => showWork({ id: 'say', say: 'Making the voice', at, stop: stopAloud, hide: true });
const nameOf = (text: string) => { const t = text.replace(/\s+/g, ' ').trim(); return `${t.length > 28 ? `${t.slice(0, 27).trim()}…` : t}.wav`; };
const place = async (r: Said, text: string, at: number) => { const [a] = await importFiles([{ blob: wav({ l: r.sound, r: r.sound, rate: r.rate }), name: nameOf(text) }]); if (a) addAssets([a], 'audio', at); return a; };
/** Makes it and puts it at a moment, with its words as captions if wanted. */
export const putAloud = async (text: string, voice: string, speed: number, o: { at?: number; caps?: boolean } = {}): Promise<boolean> => {
  hushAloud(); const home = get().project.id, at = o.at ?? player.now(); box(0);
  try {
    const r = await read(text, voice, speed, box); if (get().project.id !== home) return false; if (!r.sound.length) { toast('There is nothing to read in this text.'); return false; }
    return await asOne(async () => { if (!(await place(r, text, at))) return false; if (o.caps) edit((p) => { addCaps(p, linesOf(r.words).map((l) => ({ ...l, start: l.start + at, end: l.end + at, words: l.words?.map((x) => ({ ...x, start: x.start + at, end: x.end + at })) }))); }); settle(); return true; });
  } catch (e) { wrong(e); return false; } finally { endWork('say'); }
};
/** Reads several texts of the timeline, each where it stands. One that has too little room is said a little faster. */
export const putEach = async (ids: string[], voice: string, speed: number): Promise<number> => {
  hushAloud(); const home = get().project.id, l = ids.map((id) => findClip(get().project, id)?.clip).filter((c): c is Clip => !!c?.text?.text.trim()).sort((a, b) => a.start - b.start); let n = 0; box(0);
  try {
    return await asOne(async () => { for (const [i, c] of l.entries()) {
      const text = c.text!.text, room = (l[i + 1]?.start ?? Infinity) - c.start, tell = (k: number) => box((i + k) / l.length); let r = await read(text, voice, speed, tell); const long = r.sound.length / r.rate; if (long > room + 0.05 && room > 0.3) r = await read(text, voice, Math.min(1.6, (speed * long) / room), tell);
      if (get().project.id !== home) return n; if (r.sound.length && (await place(r, text, c.start))) n++;
    } settle(); return n; });
  } catch (e) { wrong(e); return n; } finally { endWork('say'); }
};
export const captionsLike = (c: Clip): string[] => (c.caption ? capsOf(get().project).map((x) => x.id) : []);
