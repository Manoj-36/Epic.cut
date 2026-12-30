// Pieces shared by the inspector tabs and the library panels in this folder.
import { type ReactNode, useEffect, useRef } from 'react';
import { type Clip, type KfProp, type Project, clamp, findClip, hasProp, keyed, putBase } from '../../../core/model.ts';
import * as ops from '../../../core/ops.ts';
import { NEAR, dropKey, keyOf } from '../../../core/keys.ts';
import { EASES } from '../../../core/ease.ts';
import { Chips, Btn, Slider, Swatch } from '../../kit.tsx';
import { isPhone, tick } from '../../phone.ts';
import { edit, get, player, set, settle, useTime } from '../../store.ts';
import '../panels.css';

/** While a switch such as "Apply to all captions" is on: the clips that changes go to in place of the chosen ones. */
export const reach: { of: ((p: Project) => Clip[]) | null } = { of: null };
/** Changes every selected clip. Calls with the same `merge` in a row are one undo step. */
export const change = (fn: (c: Clip, p: Project) => void, merge = '', only?: (c: Clip) => boolean, own = false /* never wider than what is chosen */) => {
  const ids = get().sel, wide = own ? null : reach.of;
  if (wide) { edit((p) => { for (const c of wide(p)) if (!only || only(c)) fn(c, p); }, merge && `${merge}:wide`); return; }
  edit((p) => { for (const id of ids) { const f = findClip(p, id); if (f && !f.track.locked && (!only || only(f.clip))) fn(f.clip, p); } }, merge && `${merge}:${ids.join()}`);
};
/** A change that stands alone in the undo list. */
export const once = (fn: (c: Clip, p: Project) => void, only?: (c: Clip) => boolean, own = false) => { change(fn, '', only, own); settle(); };

export const localOf = (c: Clip, t = player.now()) => clamp(t - c.start, 0, c.dur);
export const useLocal = (c: Clip) => localOf(c, useTime());

/** Opens an inspector tab: beside the picture on a computer, as a sheet on a phone. */
export const openTab = (id: string) => (isPhone() ? set({ sheet: `i:${id}`, inspect: id }) : set({ inspect: id }));

export const secs = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : `${s < 10 ? s.toFixed(1) : Math.round(s)} s`);

// ---------- keyframes ----------

export const Diamond = ({ c, prop, label }: { c: Clip; prop: KfProp; label: string }) => {
  const l = useLocal(c), on = !!keyOf(c, prop, l), some = !!c.kf[prop]?.length;
  const say = on ? `Remove the ${label.toLowerCase()} key here` : `Add a ${label.toLowerCase()} key here`;
  return <button type="button" className={`px-key${on ? ' on' : some ? ' some' : ''}`} title={say} aria-label={say} aria-pressed={on} onClick={() => { tick(); once((q) => { const at = localOf(q); if (on) dropKey(q, prop, at); else ops.setKey(q, prop, at, keyed(q, prop, at)); }, undefined, true); }}><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.800 14.200 8 8 14.200 1.800 8z" /></svg></button>;
};

/** A slider whose value can change over time. It shows the value at the playhead. Values nearer to 0 than `still` are 0. */
export const KeySlider = ({ c, prop, label, still = 0, bend, back, ...o }: { c: Clip; prop: KfProp; label: string; still?: number; back?: boolean /* a sign that puts this one back */; /** From value to place on the slider and back, where even steps would not do. */ bend?: [(v: number) => number, (x: number) => number]; min: number; max: number; step?: number; reset: number; fmt?: (v: number) => string; parse?: (s: string) => number }) => {
  const l = useLocal(c), changed = back && (keyed(c, prop, l) !== o.reset || !!c.kf[prop]?.length);
  if (bend) { const [to, from] = bend, { fmt = (v) => String(Math.round(v * 100)), parse = (s) => parseFloat(s) / 100 } = o; return <Slider label={label} value={to(keyed(c, prop, l))} min={to(o.min)} max={to(o.max)} step={0.002} reset={to(o.reset)} fmt={(x) => fmt(from(x))} parse={(s) => to(Math.min(o.max, Math.max(o.min, parse(s))))} extra={<Diamond c={c} prop={prop} label={label} />} onChange={(x) => change((q) => ops.setProp(q, prop, from(x), localOf(q)), prop, (q) => hasProp(q, prop))} />; }
  return <Slider label={label} value={keyed(c, prop, l)} {...o} extra={<>{changed && <button type="button" className="px-key px-back" title={`Reset ${label.toLowerCase()}`} aria-label={`Reset ${label.toLowerCase()}`} onClick={() => once((q) => { delete q.kf[prop]; putBase(q, prop, o.reset); }, (q) => hasProp(q, prop))}><Glyph n="again" s={16} /></button>}<Diamond c={c} prop={prop} label={label} /></>} onChange={(v) => change((q) => ops.setProp(q, prop, Math.abs(v) < still ? 0 : v, localOf(q)), prop, (q) => hasProp(q, prop))} />;
};

/** A colour that can change over time. */
export const KeySwatch = ({ c, prop, label }: { c: Clip; prop: KfProp; label: string }) => {
  const l = useLocal(c);
  return <div className="px-keyed"><Swatch label={label} value={`#${Math.round(keyed(c, prop, l)).toString(16).padStart(6, '0')}`} onChange={(v) => change((q) => ops.setProp(q, prop, parseInt(v.slice(1), 16), localOf(q)), prop, (q) => hasProp(q, prop))} /><Diamond c={c} prop={prop} label={label} /></div>;
};

/** Motion blur of everything that makes the clip move. */
export const Blur = ({ c }: { c: Clip }) => {
  const moves = (q: Clip) => q.kind !== 'audio' && q.kind !== 'fx';
  return (
    <>
      <Slider label="Motion blur" value={c.motion ?? 0} min={0} max={1} reset={0} onChange={(v) => change((q) => { if (v < 0.01) { delete q.motion; delete q.motionWay; delete q.motionTwice; } else q.motion = v; }, 'motion', moves)} />
      {!!c.motion && <>
        <div className="px-line px-pair"><span>Direction</span><Chips items={[{ id: 'both', name: 'Both' }, { id: 'before', name: 'Forward' }, { id: 'after', name: 'Backward' }]} value={c.motionWay ?? 'both'} onChange={(v) => once((q) => { if (v === 'both') delete q.motionWay; else q.motionWay = v as 'before' | 'after'; }, moves)} /></div>
        <div className="px-line px-pair"><span>Times</span><Chips items={[{ id: '1', name: 'Once' }, { id: '2', name: 'Twice' }]} value={c.motionTwice ? '2' : '1'} onChange={(v) => once((q) => { if (v === '2') q.motionTwice = true; else delete q.motionTwice; }, moves)} /></div>
      </>}
      <Hint>Softens fast movement, as a camera does.</Hint>
    </>
  );
};

/** Steps between keys, and how the picture moves on from the key under the playhead. */
export const KeyBar = ({ c }: { c: Clip }) => {
  const l = useLocal(c), ts = ops.keyTimes(c);
  if (!ts.length) return null;
  const prev = ts.filter((t) => t < l - NEAR).at(-1), next = ts.find((t) => t > l + NEAR), here = ts.some((t) => Math.abs(t - l) < NEAR);
  const e = here ? (Object.values(c.kf).flat().find((k) => Math.abs(k.t - l) < NEAR)?.e ?? 'ease') : null;
  return (
    <div className="px-keys">
      <Btn small icon="back" title="Previous key" disabled={prev === undefined} onClick={() => player.seek(c.start + prev!)} />
      <span>{here ? `Key ${ts.findIndex((t) => Math.abs(t - l) < NEAR) + 1} of ${ts.length}` : `${ts.length} ${ts.length > 1 ? 'keys' : 'key'}`}</span>
      <Btn small icon="next" title="Next key" disabled={next === undefined} onClick={() => player.seek(c.start + next!)} />
      <span className="grow" />
      <Btn small title="All keys and how they move" onClick={() => openTab('kf')}>{e ? EASES.find((q) => q.id === e)!.name : 'All keys'}</Btn>
      {here && <Btn small icon="trash" title="Remove this key" onClick={() => once((q) => ops.removeKeysAt(q, localOf(q)), undefined, true)} />}
    </div>
  );
};

// ---------- small pieces ----------

const G: Record<string, string> = {
  alignleft: 'M4.500 6.500h15M4.500 12h9M4.500 17.500h12', aligncenter: 'M4.500 6.500h15M7.500 12h9M6 17.500h12', alignright: 'M4.500 6.500h15M10.500 12h9M7.500 17.500h12',
  italic: 'M10 5.500h7M7 18.500h7M14 5.500l-4 13', caps: 'M3.500 18 8 6l4.500 12M5 14.200h6M14 9h6.500M17.250 9v9',
  stop: 'M7 7h10v10H7z', rec: 'M12 6.500a5.500 5.500 0 1 1 0 11 5.500 5.500 0 0 1 0-11z',
  m_none: 'M12 4.500a7.500 7.500 0 1 1 0 15 7.500 7.500 0 0 1 0-15zM6.800 17.200 17.200 6.800', m_linear: 'M4 12h16M4 5h16v14H4z', m_mirror: 'M4 5h16v14H4zM4 9.500h16M4 14.500h16', m_circle: 'M12 5a7 7 0 1 1 0 14 7 7 0 0 1 0-14z',
  m_rect: 'M5.500 7h13v10h-13z', m_heart: 'M12 19C5 14 4 11 4 9a4 4 0 0 1 8-1.200A4 4 0 0 1 20 9c0 2-1 5-8 10z', m_star: 'M12 4.200l2.300 4.900 5.200.7-3.800 3.700 1 5.300-4.700-2.600-4.700 2.600 1-5.300L4.500 9.800l5.200-.7z',
  again: 'M18.500 9A7 7 0 1 0 19 13M19 5v4.500h-4.500', pen: 'M5 19l.8-3.600L15.600 5.600a1.700 1.700 0 0 1 2.400 0l.4.4a1.700 1.700 0 0 1 0 2.400L8.600 18.200z',
  merge: 'M7 4v4c0 3 5 3 5 6v6M17 4v4c0 3-5 3-5 6', clockin: 'M5 5v14M9 12h10M13 8l-4 4 4 4', clockout: 'M19 5v14M15 12H5M11 8l4 4-4 4',
};
export const Glyph = ({ n, s = 20, solid }: { n: string; s?: number; solid?: boolean }) => <svg className="i" width={s} height={s} viewBox="0 0 24 24" fill={solid ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={G[n]} /></svg>;
export const GBtn = ({ n, title, on, onClick, disabled }: { n: string; title: string; on?: boolean; onClick: () => void; disabled?: boolean }) => <button type="button" className={`btn square plain${on ? ' on' : ''}`} title={title} aria-label={title} aria-pressed={on} disabled={disabled} onClick={onClick}><Glyph n={n} /></button>;
export const Hint = ({ children }: { children: ReactNode }) => <p className="px-hint">{children}</p>;

/** Calls back with true while the element is on screen, so previews only work when someone can see them. */
export const useSeen = (f: (on: boolean) => void) => {
  const r = useRef<HTMLCanvasElement>(null);
  useEffect(() => { const o = new IntersectionObserver((es) => f(es[es.length - 1].isIntersecting), { rootMargin: '60px' }); o.observe(r.current!); return () => { o.disconnect(); f(false); }; // eslint-disable-line
  }, []);
  return r;
};
export const DPR = () => Math.min(2, devicePixelRatio || 1);

/** One shared clock for every small moving preview. It rests while the edit itself is playing. */
const movers = new Set<(t: number) => void>();
let ticking = false, last = 0;
const loop = (t: number) => {
  if (!movers.size) { ticking = false; return; }
  if (t - last > 31 && !player.playing) { last = t; for (const f of movers) f(t / 1000); }
  requestAnimationFrame(loop);
};
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const onTick = (f: (t: number) => void) => { movers.add(f); if (!ticking) { ticking = true; requestAnimationFrame(loop); } return () => { movers.delete(f); }; };
