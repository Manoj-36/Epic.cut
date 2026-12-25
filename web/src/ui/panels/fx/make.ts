// The way from a finished video to a template: pick, share or link a video, study it, keep only the edit.
// The video is read where it lies. It never joins the project, is never copied to storage, and is let go when the study ends.
import { useSyncExternalStore } from 'react';
import type { Asset } from '../../../core/model.ts';
import { type Study, type Template, applyTemplate, templateFrom } from '../../../core/template.ts';
import { cubeOf } from '../../../core/carry.ts';
import { reelOf } from '../../../core/reel.ts';
import type { Seen } from '../../../core/copy.ts';
import { lessons } from './lessons.ts';
import { createProject } from '../../home/storage.ts';
import { isPhone } from '../../phone.ts';
import { appBase } from '../../player.ts';
import { endWork, showWork } from '../../work.tsx';
import { addExtra, edit, get, player, set, toast } from '../../store.ts';

export type Make =
  | { step: 'idle' }
  | { step: 'work'; name: string; at: number; how: 'study' | 'fetch' }
  | { step: 'found'; s: Study; t: Template; seen?: (Seen | null)[] | null } // seen: what kind of shot stood in each place, only for "Match edit"
  | { step: 'away'; site: string; href: string; went: boolean } // the video has to be saved in its own app first
  | { step: 'stopped'; title: string; text: string; pick: boolean }; // pick: choosing a file is the way on
type Flow = 'template' | 'copy';
let state: Make = { step: 'idle' }, open: Flow | null = null, run = 0, stopNow: (() => void) | null = null;
const subs = new Set<() => void>(), tell = () => { for (const f of subs) f(); }, sub = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
const AWAY = 'epic-away', forget = () => { try { sessionStorage.removeItem(AWAY); } catch { /* no storage, nothing to forget */ } };
/** Minimized: the window of the study steps aside, a chip says how far it is, and a tap on it, or on the word at the end, brings the window back. */
let tucked = false; const seen = new Set<object>(); // seen: places on the screen that show the study
export const useTucked = () => useSyncExternalStore(sub, () => tucked);
export const tuck = (on: boolean) => { tucked = on; tell(); chip(); };
/** A panel shows the study while it is open. Without one the chip does. */
export const shows = () => { const me = {}; seen.add(me); chip(); return () => { seen.delete(me); chip(); }; };
const back = () => { if (open) tuck(false); else { tucked = false; if (get().view === 'editor') set(isPhone() ? { sheet: 'templates' } : { panel: 'templates' }); else openMaker(); tell(); chip(); } };
const chip = () => { if (state.step === 'work' && (tucked || !seen.size)) showWork({ id: 'study', say: state.how === 'fetch' ? 'Reading the video' : 'Studying the video', at: state.at, stop: stopMaking, hide: true, open: back }, true); else endWork('study'); };
const put = (m: Make) => {
  if (state.step === 'away' && m.step !== 'away') forget(); const was = state.step, away = tucked || !seen.size; state = m;
  if (was === 'work' && m.step !== 'work' && away) { if (m.step === 'found' || m.step === 'stopped') toast(m.step === 'found' ? 'The video is studied.' : m.title, { action: { label: 'Go on', run: back } }); else tucked = false; }
  tell(); chip();
};
/** Leaves for another app. A phone may close this page meanwhile, so where the person was is noted until they are back. */
export const goAway = (site: string, href: string, went = true) => { if (went) try { sessionStorage.setItem(AWAY, JSON.stringify({ site, href, at: Date.now(), flow: open })); } catch { /* the page may still be there */ } put({ step: 'away', site, href, went }); };
/** After a reload: opens the same screen again, one tap from choosing the saved video. */
export const comeBack = () => { try { const x = JSON.parse(sessionStorage.getItem(AWAY) ?? 'null') as { site: string; href: string; at: number; flow?: Flow } | null; if (!x) return; if (Date.now() - x.at > 36e5 || !/^https:\/\/www\.instagram\.com\//.test(x.href)) { forget(); return; } put({ step: 'away', site: x.site, href: x.href, went: true }); openMaker(x.flow === 'copy' ? 'copy' : 'template'); } catch { /* nothing noted */ } };
export const useMake = () => useSyncExternalStore(sub, () => state);
/** The same flow shown over the home screen. */
export const useMakeOpen = () => useSyncExternalStore(sub, () => open);
export const openMaker = (flow: Flow = 'template') => { open = flow; tucked = false; tell(); };
export const closeMaker = () => { stopMaking(); open = null; tell(); };
/** "Match edit" (ui/copy) takes the same way in and goes on by itself from what was found. */
export const openCopy = () => { if (state.step !== 'idle') stopMaking(); openMaker('copy'); };
export const stopMaking = () => { run++; stopNow?.(); stopNow = null; put({ step: 'idle' }); };
export const rename = (name: string) => { if (state.step === 'found') put({ ...state, t: { ...state.t, name } }); };

const study = async (name: string, start: (progress: (at: number) => void) => Promise<Study> & { id: number }, look?: (s: Study) => Promise<(Seen | null)[] | null> & { id: number }) => {
  stopNow?.(); const mine = ++run; player.pause();
  put({ step: 'work', name, at: 0, how: 'study' });
  try {
    await player.ready;
    if (mine !== run) return;
    const job = start((at) => { if (mine === run) put({ step: 'work', name, at, how: 'study' }); });
    stopNow = () => void player.remote.call('cancel', [job.id]);
    const s = await job; let seen: (Seen | null)[] | null = null;
    if (mine === run && look && open === 'copy') { const j = look(s); stopNow = () => void player.remote.call('cancel', [j.id]); seen = await j.catch(() => null); } // a hint only: without it the edit is the same
    if (mine === run) put({ step: 'found', s, t: templateFrom(s, `${name} style`, ''), seen });
  } catch (e) {
    if (mine !== run) return;
    const m = (e as Error).message; if (m === 'cancelled') put({ step: 'idle' }); else put({ step: 'stopped', title: 'This video could not be studied', text: /[.!]$/.test(m) ? m : `${m}.`, pick: true });
  } finally { if (mine === run) stopNow = null; }
};
/** Names made by a machine, such as "lv_7575832895592369413_20261127", are of no use to anybody. */
const bare = (n: string) => { const s = n.replace(/\.\w{2,4}$/, ''); return !s || /\d{6}|^(img|vid|video|mov|dsc)?[\W_\d]*$/i.test(s) ? 'My reel' : s.slice(0, 40); };
/** The middle of every shot, then of every picture on top: the order in which core/copy.ts reads what was seen. */
const spotsOf = (s: Study) => { let at = 0; return [...s.shots.map((q) => ({ t: (at += q.dur) - q.dur / 2 })), ...(s.layers ?? []).map((l) => ({ t: l.start + l.dur / 2, box: l.box }))].slice(0, 80); };
/** A file from the device. It is not added to the project. */
export const studyFile = (f: File) => {
  if (f.type && !f.type.startsWith('video/')) { put({ step: 'stopped', title: 'That is not a video', text: 'Choose the finished video whose edit you like.', pick: true }); return; }
  void study(bare(f.name), (p) => player.remote.call<Study>('studyFile', [f, f.name, appBase(), lessons()], p as never), (s) => player.remote.call('seenFile', [f, f.name, spotsOf(s)]));
};
/** A video that is already in the project. */
export const studyAsset = (a: Asset) => void study(bare(a.name), (p) => player.remote.call<Study>('study', [a.id, appBase(), lessons()], p as never), (s) => player.remote.call('seenFile', [player.blobs.get(a.id), a.name, spotsOf(s)]));

// ---------- links ----------

/** Sites that show videos but do not hand the file to other pages. For these nothing is asked of the network. */
const SITES: [RegExp, string][] = [[/(^|\.)instagram\.com$/, 'Instagram'], [/(^|\.)(youtube\.com|youtu\.be)$/, 'YouTube'], [/(^|\.)tiktok\.com$/, 'TikTok'], [/(^|\.)(facebook\.com|fb\.watch)$/, 'Facebook'], [/(^|\.)(x\.com|twitter\.com)$/, 'X'], [/(^|\.)snapchat\.com$/, 'Snapchat'], [/(^|\.)vimeo\.com$/, 'Vimeo'], [/(^|\.)(sharechat\.com|mojapp\.in)$/, 'ShareChat'], [/(^|\.)pinterest\.\w+$|(^|\.)pin\.it$/, 'Pinterest']];
const save = () => `Save the video to your ${matchMedia('(pointer: coarse)').matches ? 'phone' : 'computer'} first, with the app's own save or download button. Then choose the file here.`;
const LIMIT = 400 * 2 ** 20;
/** Reads a pasted link. Only a link straight to a video file can be fetched, and only when its site lets web pages read it. */
export const studyLink = async (text: string) => {
  let url: URL; try { url = new URL(/^[a-z]+:\/\//i.test(text.trim()) ? text.trim() : `https://${text.trim()}`); if (!/^https?:$/.test(url.protocol) || !url.hostname.includes('.')) throw 0; } catch { put({ step: 'stopped', title: 'That is not a link', text: 'Paste a whole address, or choose a file.', pick: true }); return; }
  const reel = reelOf(url); if (reel) { goAway('Instagram', reel, false); return; }
  const site = SITES.find(([r]) => r.test(url.hostname))?.[1];
  if (site) { put({ step: 'stopped', title: `${site} does not hand its videos to other apps`, text: save(), pick: true }); return; }
  stopNow?.(); const mine = ++run; put({ step: 'work', name: url.hostname, at: 0, how: 'fetch' });
  const r = await fetchFile(url.href, (at) => { if (mine === run) put({ step: 'work', name: url.hostname, at, how: 'fetch' }); });
  if (mine !== run) return;
  if (r instanceof Blob) { const n = decodeURIComponent(url.pathname.split('/').pop() || 'video.mp4'); studyFile(new File([r], n, { type: r.type.startsWith('video/') ? r.type : 'video/mp4' })); return; }
  put({
    host: { step: 'stopped', title: 'Links cannot be opened on this page', text: 'The page Epic Cut runs in here does not let it read from other addresses. Save the video first, then choose the file.', pick: true },
    page: { step: 'stopped', title: 'This link opens a page, not a video file', text: save(), pick: true },
    big: { step: 'stopped', title: 'This video is too large to read from a link', text: 'Save it on this device, then choose the file.', pick: true },
    closed: { step: 'stopped', title: 'The video could not be read from this link', text: 'Its site does not let other web pages read it, or there is no connection. Save the video first, then choose the file.', pick: true },
  }[r] as Make);
};
/**
 * The app itself may only talk to its own address (see vite.config.ts), and that stays so. A link is read by link.html, a tiny page with
 * its own rules in a closed frame: it can reach the web but not the app, its storage or any file of the person. It gets
 * the address and hands back bytes, nothing else.
 */
const fetchFile = (href: string, progress: (v: number) => void) => new Promise<Blob | 'host' | 'page' | 'big' | 'closed'>((ok) => {
  const fr = document.createElement('iframe'); fr.setAttribute('sandbox', 'allow-scripts'); fr.hidden = true; fr.title = 'Reads one video from a link'; fr.referrerPolicy = 'no-referrer';
  let up = false;
  const end = (v: Blob | 'host' | 'page' | 'big' | 'closed') => { clearTimeout(timer); removeEventListener('message', hear); fr.remove(); if (stopNow === stop) stopNow = null; ok(v); };
  const stop = () => end('closed'), timer = setTimeout(() => { if (!up) end('host'); }, 6000);
  const hear = (e: MessageEvent) => {
    if (e.source !== fr.contentWindow) return; const m = e.data as { ready?: boolean; at?: number; blob?: Blob; why?: string };
    if (m.ready) { up = true; fr.contentWindow!.postMessage({ url: href, limit: LIMIT }, '*'); } else if (typeof m.at === 'number') progress(m.at); else if (m.blob instanceof Blob) end(m.blob); else end(m.why === 'host' || m.why === 'page' || m.why === 'big' ? m.why : 'closed');
  };
  addEventListener('message', hear); stopNow = stop;
  fr.src = new URL('link.html', document.baseURI).href; document.body.append(fr);
});

// ---------- shared from another app ----------

const SHARED = 'epic-share', SLOT = 'shared-video';
/** The service worker puts a video that was shared to the installed app here for a moment. It is taken out before anything else happens. */
export const takeShared = async () => {
  if (!('caches' in globalThis)) return;
  const asked = new URLSearchParams(location.search).has('shared');
  if (asked) history.replaceState(null, '', location.pathname);
  try {
    if (!(await caches.has(SHARED))) return;
    const hit = asked ? await (await caches.open(SHARED)).match(new URL(SLOT, document.baseURI).href) : undefined;
    const blob = await hit?.blob(), name = decodeURIComponent(hit?.headers.get('x-name') ?? 'video.mp4'), text = hit?.headers.get('x-text');
    await caches.delete(SHARED); // also clears what a closed page left behind
    if (!asked) return;
    set({ view: 'home' }); openMaker();
    if (blob?.size) studyFile(new File([blob], name, { type: blob.type || 'video/mp4' })); else if (text) void studyLink(decodeURIComponent(text));
  } catch { /* private window without storage */ }
};

// ---------- using it ----------

/** Adds the colour tables a template brings to this project, unless they are there already. */
export const bringTables = async (t: Template) => {
  const to = new Map<string, string>();
  for (const x of t.tables ?? []) { if (get().project.files.some((f) => f.id === x.id)) continue; const made = await addExtra('lut', new File([cubeOf(x)], `${x.name}.cube`)); if (made) to.set(x.id, made.id); }
  return to;
};
/** Puts the template on the timeline with open places, in this project or in a new one when started from the home screen. */
export const layOut = async (t: Template) => {
  player.pause();
  const fresh = get().view === 'home'; if (fresh) await createProject(t.ratio, [], t.name, 'template');
  const tables = await bringTables(t);
  edit((p) => { applyTemplate(p, t, [], { tables }); p.template = t; });
  if (fresh) set({ past: [] }); // the project begins with its template: undoing it would leave an empty one
  player.seek(0); run++; put({ step: 'idle' }); open = null; tell();
  set(isPhone() ? { sheet: 'templates' } : { panel: 'templates' });
};
