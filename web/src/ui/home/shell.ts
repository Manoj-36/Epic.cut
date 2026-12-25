// The page's side of the phone apps (android/, ios/). There the page runs in the system's web view, which has no downloads, no
// share sheet, no wish to keep the screen on and (Android) no Back button of its own. The app hands this page one end of a private
// line and this file puts the usual browser functions on it, so nothing else in Epic Cut knows about phones.
// Anywhere else than in the app this file does nothing. Words on the line: see android/src/app/epiccut/Bridge.java and ios/Sources/EpicCut/Phone.swift.
import { learnFrom } from '../panels/fx/lessons.ts';
import { get, importFiles, player, set, toast } from '../store.ts';
import { nativeSave } from './save.ts';
import { createProject, getShelf } from './storage.ts';
import { HOME, inShell, onApple } from './where.ts';

const HELLO = 'epic-cut-shell-1';

let line: MessagePort | null = null, count = 0, last: File | null = null;
const open = new Map<string, { ok(v: string): void; no(e: Error): void }>();
const ask = (word: string, rest = '') => new Promise<string>((ok, no) => { if (!line) { no(new Error('The app is not ready yet. Try again.')); return; } const id = String(++count); open.set(id, { ok, no }); line.postMessage(`${id}|${word}|${rest}`); });

const heard = (e: MessageEvent) => {
  const s = String(e.data), a = s.indexOf('|'), b = s.indexOf('|', a + 1); if (b < 0) return;
  const id = s.slice(0, a), word = s.slice(a + 1, b), rest = s.slice(b + 1);
  if (id === '0') { if (word === 'back') void back(); else if (word === 'shared') void takeShared(); return; }
  const o = open.get(id); open.delete(id); if (word === 'ok') o?.ok(rest); else o?.no(new Error(rest));
};

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** What is open right now, in a few words, to see whether a press of Escape did something. */
const seen = () => { const s = get(); return [s.view, s.sheet, s.mode, s.space, s.exportOpen, s.sel.length, document.querySelectorAll('[role=dialog],[role=alertdialog],[role=menu],[aria-expanded=true],.fullbar').length, document.querySelector<HTMLElement>('.shelf')?.dataset.at].join(); };
const escape = async () => {
  const was = seen(), top = [...document.querySelectorAll<HTMLElement>('[role=dialog]')].at(-1), at = document.activeElement;
  (top && !top.contains(at) ? top : at ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
  for (let i = 0; i < 6; i++) { await wait(25); if (seen() !== was) return true; }
  return false;
};
let going = false;
/** Back: closes the topmost thing that is open, then the sheet, then the project, and only then leaves the app. */
export const back = async () => {
  if (going) return; going = true;
  try {
    const over = !!document.querySelector('[aria-modal=true],[role=menu],.fullbar');
    if (over) { if (await escape()) return; if (get().exportOpen) { toast('The export is still running. Press Stop to end it.'); return; } }
    if (get().sheet) { set({ sheet: null }); return; }
    if (await escape()) return;
    if (get().view === 'editor') { player.pause(); learnFrom(get().project, false); set({ view: 'home', sheet: null }); return; }
    line?.postMessage('0|leave|');
  } finally { going = false; }
};

/** Files another app shared to Epic Cut: into the project that is open, or a new one. */
const takeShared = async () => {
  try {
    const list = JSON.parse(await ask('shared')) as { at: string; name: string; type: string }[]; if (!list.length) return;
    while (!getShelf().ready || getShelf().opening) await wait(100); // the last project may still be opening
    toast(list.length > 1 ? `Getting ${list.length} files` : 'Getting your file');
    const files: File[] = [];
    // One after the other: several long videos at once would be too much for a small phone.
    for (const f of list) try { const r = await fetch(`./${f.at}`); if (!r.ok) throw new Error(String(r.status)); files.push(new File([await r.blob()], f.name, { type: f.type })); } catch { toast(`${f.name} could not be opened. Save it to this phone first, then add it here.`, { bad: true }); }
    if (!files.length) return;
    if (get().view === 'editor') { const n = (await importFiles(files)).length; if (n) toast(n > 1 ? `${n} files are in your media now.` : 'It is in your media now.'); } else await createProject('auto', files);
  } catch (e) { console.warn('shared files', e); }
};

/** Puts the phone's functions where the page looks for them. */
const install = () => {
  let name = '', size = 0, sharing = false;
  // On an iPhone a file that was saved has moved into Photos, and one that is only shared does not go there first: its share sheet offers that.
  const apple = onApple();
  window.EpicNative = {
    begin: (n, mime, s) => { name = n; size = s; last = null; return ask('begin', JSON.stringify({ name: n, mime, size: s, ...(sharing && { share: true }) })); },
    chunk: (b) => ask('piece', b),
    end: async () => { await ask('end'); last = apple && !sharing ? null : new File([], name, { lastModified: size }); },
  };
  // Sharing needs a file other apps can read, so it goes to the album first, unless it is there already.
  const share = async (d?: ShareData) => { const f = d?.files?.[0]; if (!f) throw new TypeError('no file'); if (last?.name !== f.name || last.lastModified !== f.size) { sharing = apple; try { await nativeSave(f, f.name); } finally { sharing = false; } } await ask('share'); };
  const put = (k: string, value: unknown) => Object.defineProperty(navigator, k, { value, configurable: true });
  put('canShare', (d?: ShareData) => d?.files?.length === 1); put('share', share);
  if (apple) put('vibrate', () => { line?.postMessage('0|tap|'); return true; }); // WebKit has none of its own
  // One wish at a time is enough: the only thing that asks is the export.
  put('wakeLock', { request: async () => { await ask('awake', '1'); return { release: async () => { await ask('awake', '0'); } }; } });
};

if (inShell()) addEventListener('message', (e) => {
  if (e.data !== HELLO || !e.ports[0] || (e.source && e.source !== window)) return;
  e.stopImmediatePropagation();
  for (const o of open.values()) o.no(new Error('The app was started anew.')); open.clear();
  line?.close(); line = e.ports[0]; line.onmessage = heard; install(); void takeShared();
});
