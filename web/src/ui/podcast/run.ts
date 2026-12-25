// What the Podcast window does: takes a folder in, listens to everything, has the cut worked out and puts it on the timeline.
import { type Asset, projectDuration } from '../../core/model.ts';
import { buildPodcast } from '../../core/podcast/build.ts';
import type { Source } from '../../core/podcast/index.ts';
import type { Cut, Wish } from '../../core/podcast/plan.ts';
import type { Role, Understood } from '../../core/podcast/roles.ts';
import type { Ready } from '../../core/podcast/index.ts';
import type { Piece, Told } from '../../core/podcast/worker.ts';
import { askNewer } from '../newer.ts';
import { cameFrom } from '../home/storage.ts';
import { edit, get, listen, listening, player, settle } from '../store.ts';

const MEDIA = /\.(mp4|mov|m4v|webm|mkv|avi|mts|mp3|m4a|wav|aac|flac|ogg|opus|png|jpe?g|webp|heic)$/i;
type Dir = FileSystemDirectoryHandle & { values(): AsyncIterable<FileSystemHandle> };
export const remembers = () => 'showDirectoryPicker' in window;
const HUGE = 2e9; // larger ones are not copied into the browser

/** The media files of a folder, with one level of folders in it. Null when the person changed their mind. */
export const pickFolder = async (): Promise<File[] | null> => {
  const ask = (window as unknown as { showDirectoryPicker?: (o: object) => Promise<Dir> }).showDirectoryPicker;
  if (ask) {
    let dir: Dir | null = null;
    try { dir = await ask.call(window, { id: 'podcast', mode: 'read' }); } catch (e) { if ((e as Error).name === 'AbortError') return null; }
    if (dir) {
      const out: File[] = [], look = async (d: Dir, deep: number) => { for await (const h of d.values()) { if (h.name.startsWith('.')) continue; if (h.kind === 'directory') { if (deep) await look(h as Dir, deep - 1); } else if (MEDIA.test(h.name)) { const file = h as FileSystemFileHandle, f = await file.getFile(); cameFrom.set(f, { dir: dir!, file }); out.push(f); } } };
      await look(dir, 1); return out;
    }
  }
  return new Promise((ok) => {
    const i = document.createElement('input'); i.type = 'file'; i.multiple = true; i.webkitdirectory = true; i.style.display = 'none'; document.body.append(i);
    const end = (f: File[] | null) => { i.remove(); ok(f); };
    i.onchange = () => { const fs = [...(i.files ?? [])].filter((f) => MEDIA.test(f.name) && !f.name.startsWith('.') && f.webkitRelativePath.split('/').length <= 3); for (const f of fs) if (f.size > HUGE) cameFrom.set(f, null); end(fs); };
    i.addEventListener('cancel', () => end(null)); i.click();
  });
};

export interface Row extends Understood { asset: Asset }
const sounds = (r: Role) => r === 'mic' || r === 'camera' || r === 'wide';
export class Stopped extends Error {}

/** Listens to all files that need it, then works out the cut. `at` runs from 0 to 1. */
export const firstCut = async (rows: Row[], wish: Wish, say: (what: string, at: number) => void, stopped: (f: () => void) => void): Promise<{ ready: Ready; cut: Cut }> => {
  let over = false, end: (() => void) | null = null; stopped(() => { over = true; end?.(); });
  const ears = rows.filter((r) => sounds(r.role) && (r.asset.hasAudio || r.asset.kind === 'audio')), all = ears.reduce((s, r) => s + r.asset.duration, 0) || 1; for (const r of ears) listen(r.asset);
  const waits = Promise.all(ears.map((r) => listening.get(r.asset.id))); let heard = false; void waits.then(() => { heard = true; });
  while (!heard) {
    if (over) throw new Stopped(); const done = ears.reduce((s, r) => s + Math.min(r.asset.duration, (get().sound[r.asset.id]?.peaks.length ?? 0) / 50), 0) / all; say('Listening to the files', done * 0.8);
    await Promise.race([waits, new Promise((ok) => setTimeout(ok, 250))]);
  }
  if (over) throw new Stopped(); say('Lining up cameras and microphones', 0.8);
  const job: Source[] = rows.filter((r) => sounds(r.role)).map((r) => ({ id: r.asset.id, role: r.role, who: r.who, source: r.source, dur: r.asset.duration, peaks: get().sound[r.asset.id]?.peaks ?? null }));
  return new Promise((ok, no) => {
    const w = new Worker(new URL('../../core/podcast/worker.ts', import.meta.url), { type: 'module' }), stop = () => { w.terminate(); end = null; }; end = () => { stop(); no(new Stopped()); };
    w.onmessage = (e: MessageEvent<Told>) => { const m = e.data; if ('need' in m) void player.piece(m.id, m.from, m.to).catch(() => null).then((x) => w.postMessage({ n: m.need, x: x?.x ?? null, rate: x?.rate ?? 48000, skip: x?.skip ?? 0 } satisfies Piece, x ? [x.x.buffer] : [])); else if ('step' in m) say(m.step < 0.9 ? 'Lining up cameras and microphones' : 'Choosing the pictures', 0.8 + m.step * 0.2); else { stop(); if ('done' in m) ok(m.done); else no(new Error(m.bad)); } };
    w.onerror = () => { void askNewer(); stop(); no(new Error('The cut could not be worked out. Try it again.')); }; w.postMessage({ all: job, wish });
  });
};

/** Puts the cut on the timeline of the open project. */
export const putCut = (rows: Row[], r: { ready: Ready; cut: Cut }): number => {
  const parts = rows.filter((x) => x.role !== 'skip' && (!sounds(x.role) || r.ready.placed.has(x.asset.id))).map((x) => ({ asset: x.asset, role: x.role, who: x.who, source: x.source, line: r.ready.placed.get(x.asset.id) ?? { at: 0, k: 1 } }));
  edit((p) => { const cam = parts.find((x) => x.role === 'camera' || x.role === 'wide')?.asset; if (cam && cam.width && cam.height) { const up = cam.height > cam.width; p.width = up ? 1080 : 1920; p.height = up ? 1920 : 1080; } buildPodcast(p, parts, r.cut, r.ready.talk); }); settle();
  return projectDuration(get().project);
};
