// Plays library sounds when tapped, and turns them into project files once.
import { useSyncExternalStore } from 'react';
import { type Asset, findClip } from '../../../core/model.ts';
import { type SoundInfo, render, wav } from '../../../core/sounds.ts';
import { addAssets, get, importFiles, player, set, toast } from '../../store.ts';
import { swapSound } from '../../timeline/actions.ts';
import { here } from '../../home/where.ts';

interface Now { id: string; state: 'making' | 'playing' | 'adding'; dur: number }
let now: Now | null = null, node: AudioBufferSourceNode | null = null, turn = 0;
const subs = new Set<() => void>();
const put = (n: Now | null) => { now = n; for (const f of subs) f(); };
export const usePreview = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => now);

export const hush = () => { turn++; if (node) { node.onended = null; try { node.stop(); } catch { /* already over */ } node.disconnect(); node = null; } if (now) put(null); };

const start = (b: AudioBuffer, id: string) => {
  const c = player.unlock(), s = c.createBufferSource(), g = c.createGain();
  s.buffer = b; s.connect(g); g.connect(c.destination); g.gain.value = 0.85; s.start();
  node = s; put({ id, state: 'playing', dur: b.duration });
  s.onended = () => { if (node === s) { node = null; put(null); } };
};
/** Plays a sound made by the app, or stops it when it is already playing. */
export const hear = async (s: SoundInfo) => {
  const on = now?.id === s.id; hush();
  if (on) return;
  player.pause(); player.unlock();
  const t = turn; put({ id: s.id, state: 'making', dur: s.dur });
  try {
    const r = await render(s.id);
    if (t !== turn) return;
    const b = new AudioBuffer({ length: r.l.length, numberOfChannels: 2, sampleRate: r.rate });
    b.copyToChannel(r.l as Float32Array<ArrayBuffer>, 0); b.copyToChannel(r.r as Float32Array<ArrayBuffer>, 1);
    start(b, s.id);
  } catch { if (t === turn) { put(null); toast('That sound could not be made on this device.', { bad: true }); } }
};
/** Plays one of the person's own files from its start. */
let el: HTMLAudioElement | null = null;
export const hearFile = (a: Asset) => {
  const on = now?.id === a.id; hush(); el?.pause();
  if (el) { URL.revokeObjectURL(el.src); el = null; }
  const blob = player.blobs.get(a.id);
  if (on || !blob) return;
  player.pause(); player.unlock();
  const e = (el = new Audio(URL.createObjectURL(blob)));
  const t = turn, done = () => { if (t === turn) put(null); };
  e.onended = e.onpause = done; e.onerror = () => { done(); toast(`This ${here()} cannot play that file on its own. It still works on the timeline.`); };
  put({ id: a.id, state: 'playing', dur: a.duration }); e.play().catch(done);
};
export const quiet = () => { hush(); el?.pause(); };

/** The clip whose sound is being replaced: the next sound chosen goes there instead of to the playhead. */
let swap: string | null = null;
export const swapFor = (id: string | null) => { swap = id; for (const f of subs) f(); };
export const useSwap = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => swap);
/** Puts a sound at the playhead, or into the clip that waits for one. */
export const putSound = (a: Asset, at?: number) => { const id = swap; if (id && findClip(get().project, id)) { swapFor(null); swapSound(id, a); set({ sheet: null }); toast('The sound was replaced'); } else addAssets([a], 'audio', at); };

/** Adds a sound to the timeline. The same sound is only ever stored once in a project. */
export const placeSound = async (s: SoundInfo) => {
  quiet();
  const name = `${s.name}.wav`, have = get().project.assets.find((a) => a.builtin && a.name === name && player.blobs.has(a.id)), at = player.now();
  if (have) { putSound(have, at); return; }
  put({ id: s.id, state: 'adding', dur: s.dur });
  try { const as = await importFiles([{ blob: wav(await render(s.id)), name, builtin: true }]); if (as.length) putSound(as[0], at); } catch { toast('That sound could not be made on this device.', { bad: true }); }
  if (now?.id === s.id) put(null);
};
