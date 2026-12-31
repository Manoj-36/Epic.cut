// Edits shared by the timeline toolbar, the phone dock, the transport and the keyboard.
import { type Asset, type Clip, type KfProp, assetOf, clamp, clipEnd, findClip, keyed, mainTrack, projectDuration, retime } from '../../core/model.ts';
import * as ops from '../../core/ops.ts';
import { NEAR, movingProps } from '../../core/keys.ts';
import { clearKeys } from '../keysel.ts';
import { openPick } from '../media/pick.ts';
import { swapFor } from '../panels/inspect/preview.ts';
import { isPhone } from '../phone.ts';
import { addAssets, edit, editClip, get, player, primary, select, set, settle, toast } from '../store.ts';

/** Opens the system file picker. Resolves with nothing when the person closes it. */
export const pickFiles = (accept: string, multiple = true): Promise<File[]> => new Promise((ok) => {
  const i = document.createElement('input');
  i.type = 'file'; i.accept = accept; i.multiple = multiple; i.style.display = 'none';
  i.onchange = () => { ok([...(i.files ?? [])]); i.remove(); };
  i.addEventListener('cancel', () => { ok([]); i.remove(); });
  document.body.append(i); // iPhone drops the answer of an input that is not in the page
  i.click();
});
export const MEDIA = 'video/*,image/*,audio/*,.mkv,.mov,.m4a';
/** After videos were added a phone shows all tools, not those of the first clip: next comes a sound, a text or an effect. */
export const toTools = () => { if (isPhone()) select(null); };
/** Opens the page for choosing clips. What is chosen goes in at the playhead, `overlay`: on top of the video. */
export const addMedia = (to?: 'overlay') => openPick({ title: to ? 'Add on top' : 'Add clips', go: 'Add', to, at: player.now(), then: to ? undefined : toTools }, !get().project.assets.length);
export const replaceClip = (c: Clip) => openPick({ title: 'Replace the clip', go: 'Replace', one: true, take: (a) => swapMedia(c.id, a) });
/** Opens the sounds to choose another one for this clip. */
export const replaceSound = (c: Clip) => { swapFor(c.id); set({ sheet: 'audio', panel: 'audio' }); };
/** Another sound in the same place, as long as before where it can be, with all that was set. */
export const swapSound = (id: string, a: Asset) => {
  edit((p) => { const f = findClip(p, id); if (!f) return; const c = f.clip, was = c.dur; c.assetId = a.id; c.in = 0; c.span = Math.min(a.duration, was * (c.curve ? 1 : c.speed)); delete c.even; delete c.parts; retime(c); if (c.dur > was + 1e-3) c.dur = was; }); settle();
};
/** Puts other media into a clip and keeps its place, length and look. */
export const swapMedia = (id: string, a: Asset) => {
  if (a.kind === 'audio') return toast('Choose a video or a photo to replace this clip.');
  edit((p) => {
    const f = findClip(p, id); if (!f) return;
    const c = f.clip, dur = c.dur;
    c.assetId = a.id; delete c.matte; delete c.scene; delete c.steady; delete c.parts; delete c.worn; delete c.quickCut; c.kind = a.kind; c.still = false; c.in = 0; c.crop = { l: 0, t: 0, r: 0, b: 0 };
    if (a.kind === 'image') { c.span = 0; c.speed = 1; c.curve = null; c.reverse = false; c.dur = dur; } else { c.span = c.curve ? Math.min(a.duration, c.span || dur) : Math.min(a.duration, dur * c.speed); retime(c); }
  });
};

export const underHead = (): Clip | null => {
  const t = player.now(), cs = mainTrack(get().project).clips;
  return cs.find((c) => t >= c.start && t < clipEnd(c)) ?? (cs.length && t >= clipEnd(cs[cs.length - 1]) ? cs[cs.length - 1] : null);
};

/** Every cut and marker, for jumping between edit points. */
const points = () => { const p = get().project, s = new Set<number>([0, projectDuration(p), ...p.markers]); for (const t of p.tracks) for (const c of t.clips) { s.add(c.start); s.add(clipEnd(c)); } return [...s].sort((a, b) => a - b); };
export const jump = (dir: 1 | -1) => { const t = player.now(), ps = points(), q = dir > 0 ? ps.find((x) => x > t + 0.02) : ps.filter((x) => x < t - 0.02).at(-1); if (q !== undefined) player.seek(q); };

export const toggleMarker = () => {
  const t = Math.round(player.now() * 1000) / 1000;
  edit((p) => { const i = p.markers.findIndex((m) => Math.abs(m - t) < 0.05); if (i >= 0) p.markers.splice(i, 1); else { p.markers.push(t); p.markers.sort((a, b) => a - b); } });
};

// ---------- keyframes ----------
export const canKey = (c: Clip | null) => !!c && (c.kind !== 'fx' || !!c.effect || !!c.filter || movingProps(c).length > 0);
const propsOf = (c: Clip): KfProp[] => (c.kind === 'audio' ? ['volume'] : c.kind === 'fx' ? [...new Set<KfProp>([...(c.effect ? ['effectAmount' as const] : []), ...(c.filter ? ['filterAmount' as const] : []), ...movingProps(c)])] : ['x', 'y', 'scale', 'rotation', 'opacity', ...movingProps(c).filter((k) => !['x', 'y', 'scale', 'rotation', 'opacity', 'volume'].includes(k))]);
export const keyAt = (c: Clip, t: number) => ops.keyTimes(c).find((k) => Math.abs(c.start + k - t) < NEAR);
export const toggleKey = () => {
  const c = primary(), t = player.now();
  if (!c || !canKey(c)) return toast('Select a clip to add a keyframe.');
  if (t < c.start - 0.01 || t > clipEnd(c) + 0.01) return toast('Move the playhead over the selected clip first.');
  const local = clamp(t - c.start, 0, c.dur), hit = keyAt(c, t);
  editClip(c.id, (q) => { if (hit !== undefined) ops.removeKeysAt(q, hit); else for (const k of propsOf(q)) ops.setKey(q, k, local, keyed(q, k, local)); });
  settle(); clearKeys();
};
export { jumpKey } from '../keysel.ts';

export const selectNear = () => { const c = underHead(); if (c) select(c.id); else toast('Add a clip first.'); };
/** Opens an inspector tab as a sheet. The prefix keeps it apart from a library panel with the same name. */
export const openTab = (id: string) => set({ sheet: `i:${id}`, inspect: id });
export const seekInto = (c: Clip) => { const t = player.now(); if (t < c.start || t >= clipEnd(c)) player.seek(clamp(t, c.start + 0.001, Math.max(c.start, clipEnd(c) - 0.02))); };
export const hasPicture = (c: Clip | null) => !!c && (c.kind === 'video' || c.kind === 'image');
export const soundOf = (c: Clip) => c.kind === 'audio' || (c.kind === 'video' && !!assetOf(get().project, c)?.hasAudio && !c.still);
