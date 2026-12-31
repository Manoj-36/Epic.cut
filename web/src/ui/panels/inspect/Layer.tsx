// What lies in front of what: every layer of the whole timeline, the front one on top, the main video at the back. Any row but those of the main
// video is dragged up or down. An effect, a filter or a correction can also be dropped on the row of a clip: then only that clip wears it, and
// stands with it as a row of its own, from where it can be dragged to another clip or back between the rows.
import { type PointerEvent as Press, type ReactNode, useEffect, useRef, useState } from 'react';
import { type Clip, type Project, assetOf, clipEnd, findClip } from '../../../core/model.ts';
import { type Laid, type Layer, laid, lay, layersAll, takeOff, takes, wearOn } from '../../../core/ops.ts';
import { EFFECTS, FILTERS } from '../../../core/catalog.ts';
import { isSurface } from '../../../core/surface.ts';
import { lacks, needOf } from '../../../core/wear.ts';
import { Icon } from '../../icons.tsx';
import { tick } from '../../phone.ts';
import { asOne, edit, get, player, select, set, settle, toast, undo, useStore } from '../../store.ts';
import { clipName } from '../../timeline/paint.ts';
import { putOn } from '../../track/wear.ts';
import { AssetPic } from './AssetPic.tsx';
import './layer.css';

const clock = (t: number) => { const s = Math.round(t * 10) / 10; return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}${s % 1 ? `.${Math.round((s % 1) * 10)}` : ''}`; };
const what = ({ track, clip: c }: Layer): [string, string] => (track.kind === 'main' ? ['media', 'Main video'] : isSurface(c) ? ['surface', 'Surface'] : c.caption ? ['captions', 'Captions'] : c.kind === 'text' ? ['text', c.space ? '3D text' : 'Text'] : c.kind === 'sticker' ? ['stickers', 'Sticker'] : c.kind === 'fx' ? [c.effect ? 'effects' : c.filter ? 'filters' : 'adjust', c.mainOnly ? 'On the main video' : 'On everything below'] : ['overlay', c.cutout ? 'Overlay, cut out' : 'Overlay']);
const SIGN: Record<Laid, string> = { effect: 'effects', filter: 'filters', adjust: 'adjust' };
const nameOf = (c: Clip, k: Laid) => (k === 'effect' ? EFFECTS.find((e) => e.id === c.effect)?.name : k === 'filter' ? FILTERS.find((e) => e.id === c.filter)?.name : null) ?? { effect: 'Effect', filter: 'Filter', adjust: 'Adjust' }[k];
interface Row { key: string; l: Layer; worn?: Laid }
const rowsOf = (p: Project): Row[] => layersAll(p).flatMap((l) => [{ key: l.clip.id, l }, ...(l.clip.kind === 'fx' ? [] : laid(l.clip).map((worn) => ({ key: `${l.clip.id}:${worn}`, l, worn })))]);

/** Puts a row between the others: above row `at` of those that are layers themselves, or behind them all. Returns false when it stands there already. */
const between = (p: Project, r: Row, at: number): boolean => {
  const all = layersAll(p), i = all.findIndex((l) => l.clip.id === r.l.clip.id), rest = r.worn ? all : all.filter((_, k) => k !== i), n = !r.worn && at > i ? at - 1 : at, under = rest[n], main = !under || under.track.kind === 'main';
  // Clips that share a row on the timeline have one height: whoever is let go among them stands over or under all of them, whichever is nearer.
  let by = main ? p.tracks.find((t) => t.kind === 'main')!.id : under.track.id, over = true;
  if (!main) { const own = rest.filter((l) => l.track === under.track).length, first = rest.findIndex((l) => l.track === under.track); if (n - first > own / 2) over = false; }
  if (r.worn) return !!takeOff(p, r.l.clip.id, r.worn, by, over); if (main && !p.tracks.some((t) => t.kind !== 'main' && t.kind !== 'audio' && !t.clips.some((c) => c.id === r.l.clip.id))) return false; return lay(p, r.l.clip.id, by, over);
};

type To = { on: string } | { at: number };
interface Drag { r: Row; y0: number; s0: number; dy: number; to: To | null }

export const LayerTab = ({ c }: { c: Clip | null }) => {
  const p = useStore((s) => s.project), list = useRef<HTMLDivElement>(null), rows = rowsOf(p), solid = rows.filter((r) => !r.worn), tops = solid.filter((r) => r.l.track.kind !== 'main'), at = c ? solid.findIndex((r) => r.l.clip.id === c.id || (!!c.caption && r.l.track.clips.includes(c))) : -1;
  const [drag, setDrag] = useState<Drag | null>(null), now = useRef<Drag | null>(null), y = useRef(0), moved = useRef(false);
  const box = () => list.current?.closest<HTMLElement>('.insp, .sheet-body, .sw-panel, .sheet') ?? null, hold = (d: Drag | null) => { now.current = d; setDrag(d); };
  /** What a row would do if it were let go here: go on the clip in whose middle it is, or between two rows. */
  const aim = (d: Drag): To | null => {
    const els = [...list.current!.querySelectorAll<HTMLElement>('[data-row]')].map((e) => ({ k: e.dataset.row!, b: e.getBoundingClientRect() })), own = (k: string) => k === d.r.key || k.startsWith(`${d.r.key}:`), gives = d.r.worn ? [d.r.worn] : d.r.l.clip.kind === 'fx' ? laid(d.r.l.clip) : [];
    if (gives.length) for (const { k, b } of els) { const r = solid.find((q) => q.key === k); if (!r || own(k) || r.l.clip.kind === 'fx' || y.current < b.top + b.height * 0.22 || y.current > b.bottom - b.height * 0.22) continue; return { on: k }; }
    let n = 0; for (const [i, r] of solid.entries()) { const e = els.find((q) => q.k === r.key)!, last = els.filter((q) => q.k === r.key || q.k.startsWith(`${r.key}:`)).at(-1)!; if (y.current > (e.b.top + last.b.bottom) / 2) n = i + 1; }
    // Clips that share a row on the timeline have one height, so there is no place between them: coming from above the row goes under all of them, from below over all of them, and the line says so.
    n = Math.min(n, tops.length); const rest = tops.filter((r) => r.key !== d.r.key), from = solid.findIndex((r) => r.l.clip.id === d.r.l.clip.id), k = n - (!d.r.worn && from < n ? 1 : 0), t = rest[k]?.l.track;
    if (t && rest[k - 1]?.l.track === t) { const last = rest.findLastIndex((r) => r.l.track === t), first = rest.findIndex((r) => r.l.track === t), down = from < solid.indexOf(rest[first]), up = from > solid.indexOf(rest[last]); if (down) n = solid.indexOf(rest[last]) + 1; else if (up) n = solid.indexOf(rest[first]); }
    return { at: n };
  };
  const drop = (d: Drag) => {
    if (!d.to) return; const id = d.r.l.clip.id, k = d.r.worn; settle();
    if ('at' in d.to) {
      if (k === 'effect' && needOf(d.r.l.clip.effect)) { toast('This effect sits on a person, so it stays on a clip. Drop it on another clip instead.'); return; }
      const n = d.to.at; edit((q) => (between(q, rowsOf(q).find((r) => r.key === d.r.key)!, n) ? undefined : false)); settle(); if (!k) select(id); return;
    }
    const on = d.to.on, g = findClip(p, on)?.clip; if (!g || on === id) return; const gives = (k ? [k] : laid(d.r.l.clip)).filter((x) => takes(g).includes(x)), name = clipName(p, g);
    if (!gives.length) { toast(g.kind === 'text' || g.kind === 'sticker' ? 'Filters and Adjust go on videos and photos.' : 'This cannot go on that clip.'); return; }
    if (d.r.l.clip.kind === 'fx' && d.r.l.clip.mask.shape !== 'none') { toast('This one follows a part of the picture, so it stays a layer.'); return; }
    const put = () => { edit((q) => (wearOn(q, id, on, k).length ? undefined : false)); settle(); set({ sel: [on] }); toast(`${nameOf(d.r.l.clip, gives[0])} is now only on ${name}.`, { action: { label: 'Undo', run: undo } }); };
    const fx = d.r.l.clip.effect; if (gives.includes('effect') && needOf(fx) && lacks(g, fx)) { void asOne(async () => { if (await putOn(g, fx, d.r.l.clip.effectAmount)) put(); }); return; } put();
  };
  const down = (r: Row, e: Press<HTMLElement>, grip: boolean) => {
    if (e.button || (r.l.track.kind === 'main' && !r.worn) || (!grip && e.pointerType !== 'mouse')) return; if (grip) e.preventDefault();
    const el = e.currentTarget, id = e.pointerId, d: Drag = { r, y0: e.clientY, s0: box()?.scrollTop ?? 0, dy: 0, to: null }; y.current = e.clientY; moved.current = false; if (grip) { el.setPointerCapture(id); tick(); hold(d); }
    const step = () => { const q = now.current; if (!q) return; const b = box(), n = { ...q, dy: y.current - q.y0 + (b?.scrollTop ?? 0) - q.s0 }; n.to = Math.abs(n.dy) < 6 ? null : aim(n); hold(n); };
    const move = (f: PointerEvent) => { if (f.pointerId !== id) return; y.current = f.clientY; if (!now.current && Math.abs(f.clientY - d.y0) > 5) { el.setPointerCapture(id); hold(d); } if (now.current) { moved.current ||= Math.abs(f.clientY - d.y0) > 5; step(); } };
    // Held still near the end of a long list, or past it, the list moves on, faster the nearer the edge. Only passing there does not move it, so a row lands where it was aimed, also on a slow phone.
    // It moves only the way the finger went from where it took the row, and leaves time between two steps: Safari hands over no finger while timers fill every moment.
    let from = 0, rest = 0, near = false; const glide = setInterval(() => {
      const b = box(); if (!now.current || !b || !moved.current || (near = !near)) return; const q = b.getBoundingClientRect(), up = y.current < d.y0 ? q.top + 44 - y.current : 0, low = y.current > d.y0 ? y.current - q.bottom + 36 : 0, v = up > 0 ? -Math.min(18, 2 + up / 2) : low > 0 ? Math.min(18, 2 + low / 2) : 0, t = performance.now();
      if (!v || Math.abs(y.current - from) > 8) { from = y.current; rest = t; return; } if (t - rest <= (up > 44 || low > 36 ? 60 : 350)) return; const was = b.scrollTop; b.scrollTop += v; if (b.scrollTop !== was) step(); }, 16);
    const end = (f: PointerEvent) => { if (f.pointerId !== id) return; el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', end); el.removeEventListener('pointercancel', end); clearInterval(glide); stop.current = null; const q = now.current; hold(null); setTimeout(() => { moved.current = false; }, 60); /* the click that ends a drag chooses nothing */ if (q && f.type === 'pointerup') drop(q); };
    el.addEventListener('pointermove', move); el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end); stop.current = () => { clearInterval(glide); now.current = null; };
  };
  const stop = useRef<(() => void) | null>(null); useEffect(() => () => stop.current?.(), []);
  // Older iPhones still scroll the list under a finger that took a grip, when the list has just moved: the touch itself says no.
  const any = rows.length > 0; useEffect(() => { const e = list.current, no = (x: TouchEvent) => { if (now.current || (x.target as Element).closest?.('.ly-grip')) x.preventDefault(); }; e?.addEventListener('touchstart', no, { passive: false }); e?.addEventListener('touchmove', no, { passive: false }); return () => { e?.removeEventListener('touchstart', no); e?.removeEventListener('touchmove', no); }; }, [any]);
  if (c && findClip(p, c.id)?.track.kind === 'audio') return null;
  if (!rows.length) return <p className="px-hint">Nothing is on the timeline yet.</p>;
  const go = (n: number) => { settle(); const r = solid[at]; edit((q) => (between(q, rowsOf(q).find((x) => x.key === r.key)!, n) ? undefined : false)); settle(); };
  // One step means past the next row on the timeline, not past one of several clips that share it.
  const mine = solid[at], up = mine ? tops.findLastIndex((r, i) => i < at && r.l.track !== mine.l.track) : -1, dn = mine ? tops.findIndex((r, i) => i > at && r.l.track !== mine.l.track) : -1, first = (i: number) => tops.findIndex((r) => r.l.track === tops[i].l.track), end = (i: number) => tops.findLastIndex((r) => r.l.track === tops[i].l.track) + 1;
  const button = (name: string, icon: string, off: boolean, run: () => void) => <button type="button" disabled={off} onClick={run}><Icon n={icon} s={21} /><span>{name}</span></button>;
  const row = (r: Row): ReactNode => {
    const { l, worn } = r, [icon, kind] = what(l), a = assetOf(p, l.clip), main = l.track.kind === 'main', on = !worn && r === mine, held = drag && (drag.r.key === r.key || (!drag.r.worn && r.key.startsWith(`${drag.r.key}:`))), goal = !!drag?.to && 'on' in drag.to && drag.to.on === r.key, i = solid.indexOf(r), line = !!drag?.to && 'at' in drag.to && !worn && drag.to.at === i;
    const pic = worn ? <Icon n={SIGN[worn]} s={18} /> : a && l.clip.kind !== 'text' ? <AssetPic a={a} /> : <Icon n={icon} s={20} />, title = worn ? nameOf(l.clip, worn) : l.clip.caption ? 'Captions' : clipName(p, l.clip);
    const till = l.clip.caption ? Math.max(...l.track.clips.map(clipEnd)) : clipEnd(l.clip);
    return <div key={r.key} data-row={r.key} className={`ly-row${on ? ' on' : ''}${held ? ' held' : ''}${main ? ' base' : ''}${worn ? ' worn' : ''}${goal ? (takes(l.clip).some((k) => (drag.r.worn ? [drag.r.worn] : laid(drag.r.l.clip)).includes(k)) ? ' goal' : ' no') : ''}${line ? ' line' : ''}`} style={held ? { transform: `translateY(${drag.dy}px)` } : undefined} onPointerDown={(e) => { if (!(e.target as Element).closest('.ly-grip')) down(r, e, false); }}>
      <button type="button" className="ly-name" aria-pressed={on} onClick={() => { if (moved.current) return; const t = player.now(); if (t < l.clip.start || t >= till) player.seek(l.clip.start + 0.001); set({ sel: [l.clip.id], ...(worn ? { inspect: worn, ...(get().sheet ? { sheet: `i:${worn}` } : {}) } : {}) }); }}><span className="ly-pic">{pic}</span><span><b>{title}</b><small>{worn ? 'Only on this clip' : <>{clock(l.clip.start)} to {clock(till)}<i>·</i>{kind}{l.clip.off || l.track.hidden ? ', hidden' : ''}</>}</small></span></button>
      {(!main || worn) && <span className="ly-grip" role="presentation" onPointerDown={(e) => down(r, e, true)}><Icon n="grip" s={20} /></span>}
    </div>;
  };
  const past = !!drag?.to && 'at' in drag.to && drag.to.at >= solid.length;
  return <div className="ly">
    {mine && mine.l.track.kind !== 'main' && <div className="ly-go" role="group" aria-label="Move this layer">{button('Up', 'arrowUp', up < 0, () => go(first(up)))}{button('Down', 'arrowDown', dn < 0, () => go(end(dn)))}{button('To front', 'toTop', up < 0, () => go(0))}{button('To back', 'toBottom', dn < 0, () => go(tops.length))}</div>}
    <div className={`ly-list${drag ? ' busy' : ''}${past ? ' past' : ''}`} ref={list} role="group" aria-label="Layers, the front one first">{rows.map(row)}</div>
    {rows.some((r) => r.worn || r.l.clip.kind === 'fx') && <p className="px-hint">Drop an effect or a filter on a clip to use it only there. Between two rows it changes everything below it.</p>}
  </div>;
};
