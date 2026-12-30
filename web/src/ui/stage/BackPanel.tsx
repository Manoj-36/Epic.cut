// What shows around a clip that does not fill the frame: a colour, a soft copy of it, two colours or a picture.
// It is set for the clip under the playhead, or for all of them at once.
import { type Background, backOf, clipEnd, mainTrack } from '../../core/model.ts';
import { BackPicture } from '../edit/BackPicture.tsx';
import { Btn, Swatch } from '../kit.tsx';
import { Icon } from '../icons.tsx';
import { player } from '../store.ts';
import { edit, editClip, get, primary, settle, useStore } from '../store.ts';
import { AssetPic } from '../panels/inspect/AssetPic.tsx';
import { assetOf } from '../../core/model.ts';
import { useState } from 'react';
import { pickColour } from './ui.ts';

/** Greys, then eight hues in six tones each. */
export const COLOURS = ['#000000', '#3a3d42', '#85898f', '#d3d5d8', '#ffffff', ...[4, 28, 47, 95, 158, 198, 226, 292].flatMap((h) => [[88, 86], [82, 72], [78, 58], [74, 45], [66, 31], [52, 18]].map(([s, l]) => hex(h, s, l)))];
function hex(h: number, s: number, l: number) { const a = (s / 100) * Math.min(l / 100, 1 - l / 100), f = (n: number) => { const k = (n + h / 30) % 12; return Math.round(255 * (l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); }; return `#${f(0)}${f(8)}${f(4)}`; }
const PAIRS: [string, string][] = [['#1b2735', '#456a86'], ['#3a1c2f', '#c25b56'], ['#20313a', '#8fb8a8'], ['#f1e3cf', '#c98f6b'], ['#2a2350', '#7f6ad0'], ['#0f1113', '#4a4f57'], ['#ffd9c2', '#ff7a8a'], ['#bfe9ff', '#5b8dff'], ['#d9ffd6', '#37b58b'], ['#ffe98a', '#ff8a3c']];
const KINDS = [['color', 'Color'], ['blur', 'Blur'], ['gradient', 'Gradient'], ['image', 'Picture']] as const;
const clipNow = () => { const cs = mainTrack(get().project).clips, c = primary(), t = player.now(); return cs.find((x) => x.id === c?.id) ?? cs.find((x) => t >= x.start && t < clipEnd(x)) ?? cs.at(-1) ?? null; };

export const BackPanel = () => {
  const p = useStore((s) => s.project); useStore((s) => s.sel);
  const c = clipNow(), many = mainTrack(p).clips.length > 1, bg = backOf(p, c), [tab, setTab] = useState<Background['type']>(bg.type), a = c && assetOf(p, c);
  const put = (b: Partial<Background>, merge = '') => {
    const next = { ...bg, type: tab, ...b };
    if (c && many) editClip(c.id, (k) => { k.bg = next; }, merge); else edit((q) => { q.bg = next; for (const k of mainTrack(q).clips) delete k.bg; }, merge);
    if (!merge) settle();
  };
  const all = () => { edit((q) => { q.bg = { ...bg }; for (const k of mainTrack(q).clips) delete k.bg; }); settle(); };
  const none = bg.type === 'color' && bg.color === '#000000', on = (t: Background['type']) => bg.type === t;
  return (
    <div className="back">
      <div className="row back-top"><div className="chips" role="group" aria-label="Kind of background">{KINDS.map(([id, name]) => <button type="button" key={id} className={tab === id ? 'on' : ''} aria-pressed={tab === id} onClick={() => setTab(id)}>{name}</button>)}</div></div>
      {tab === 'color' && <div className="dabs back-dabs">
        <button type="button" className={`back-none${none ? ' on' : ''}`} aria-label="No background" aria-pressed={none} onClick={() => put({ color: '#000000' })}><Icon n="ban" s={20} /></button>
        <button type="button" className="back-none" aria-label="Pick a color from the picture" onClick={() => { const at = bg; pickColour((color) => { const k = clipNow(); if (k && many) editClip(k.id, (q) => { q.bg = { ...at, type: 'color', color }; }); else edit((q) => { q.bg = { ...at, type: 'color', color }; }); settle(); }); }}><Icon n="dropper" s={20} /></button>
        {COLOURS.map((x) => <button type="button" key={x} aria-label={`Background ${x}`} aria-pressed={on('color') && bg.color === x} className={on('color') && bg.color === x && !none ? 'on' : ''} style={{ background: x }} onClick={() => put({ color: x })} />)}
      </div>}
      {tab === 'color' && <Swatch label="Any color" value={bg.color} onChange={(color) => put({ color }, 'bg')} />}
      {tab === 'blur' && <div className="back-soft">
        <button type="button" className={on('blur') ? '' : 'on'} aria-pressed={!on('blur')} aria-label="No blur" onClick={() => put({ type: 'color' })}><Icon n="ban" s={24} /></button>
        {[1, 2, 3, 4].map((n) => <button type="button" key={n} className={on('blur') && (bg.soft ?? 3) === n ? 'on' : ''} aria-pressed={on('blur') && (bg.soft ?? 3) === n} aria-label={`Blur ${n} of 4`} onClick={() => put({ soft: n })}>{a ? <span style={{ filter: `blur(${[1.5, 3.5, 6, 10][n - 1]}px) brightness(.72)` }}><AssetPic a={a} /></span> : <span className="back-n">{n}</span>}</button>)}
      </div>}
      {tab === 'gradient' && <><div className="dabs back-dabs">{PAIRS.map(([x, y]) => <button type="button" key={x} aria-label={`Gradient ${x} to ${y}`} aria-pressed={on('gradient') && bg.color === x && bg.color2 === y} className={on('gradient') && bg.color === x && bg.color2 === y ? 'on' : ''} style={{ background: `linear-gradient(${x}, ${y})` }} onClick={() => put({ color: x, color2: y })} />)}</div><Swatch label="Top" value={bg.color} onChange={(color) => put({ color }, 'bg')} /><Swatch label="Bottom" value={bg.color2} onChange={(color2) => put({ color2 }, 'bg')} /></>}
      {tab === 'image' && <BackPicture bg={bg} use={(assetId) => put({ assetId })} />}
      {many && <div className="row px-gap"><Btn icon="check" onClick={all}>Apply to all</Btn></div>}
    </div>
  );
};
