// Emoji and drawn shapes.
import { useEffect, useMemo, useState } from 'react';
import { newClip } from '../../core/model.ts';
import { SHAPES, STICKERS } from '../../core/catalog.ts';
import { drawSticker } from '../../engine/text.ts';
import { Empty, Swatch } from '../kit.tsx';
import { Icon } from '../icons.tsx';
import { addClip, set } from '../store.ts';
import { DPR, useSeen } from './inspect/shared.tsx';

const add = (sticker: string) => { addClip(newClip('sticker', { sticker, ...(sticker.startsWith('shape:d-') ? { animIn: 'draw', animInDur: 0.6 } : {}) })); set({ inspect: 'basic' }); };

const Shape = ({ id, color }: { id: string; color: string }) => {
  const [on, setOn] = useState(false), r = useSeen((v) => v && setOn(true));
  useEffect(() => { if (!on || !r.current) return; const S = 160, w = document.createElement('canvas'); w.width = w.height = S; drawSticker(w.getContext('2d')!, `shape:${id}:${color}`, S); const x = r.current.getContext('2d')!; x.clearRect(0, 0, r.current.width, r.current.height); x.drawImage(w, 0, 0, r.current.width, r.current.height); }, [on, id, color]);
  return <canvas ref={r} width={46 * DPR()} height={46 * DPR()} aria-hidden="true" />;
};
const COLORS = ['#ffffff', '#141414', '#ff6a3d', '#ffd23f', '#3fcf8e', '#4d8be0', '#c64c84'];
let lastColor = COLORS[0], lastCat = 'shapes';

export const Stickers = () => {
  const [cat, setCat] = useState(lastCat), [q, setQ] = useState(''), [color, setC] = useState(lastColor);
  const setColor = (c: string) => { lastColor = c; setC(c); };
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean), hit = (s: string) => words.every((w) => s.toLowerCase().includes(w));
  const emoji = useMemo(() => (words.length ? STICKERS.flatMap((g) => g.items.filter(([, k]) => hit(k))) : (STICKERS.find((g) => g.id === cat)?.items ?? [])), [cat, q]);
  const shapes = words.length ? SHAPES.filter((s) => hit(`${s.name} ${s.words ?? ''}`)) : cat === 'shapes' ? SHAPES : [];
  const pick = (id: string) => { lastCat = id; setCat(id); setQ(''); };
  return (
    <div className="px">
      <label className="px-find"><Icon n="search" s={18} /><input type="search" value={q} placeholder="Find a sticker" aria-label="Find a sticker" onChange={(e) => setQ(e.target.value)} /></label>
      {!words.length && <div className="px-cats" role="tablist"><button type="button" role="tab" aria-selected={cat === 'shapes'} className={cat === 'shapes' ? 'on' : ''} onClick={() => pick('shapes')}>Shapes</button>{STICKERS.map((g) => <button type="button" role="tab" key={g.id} aria-selected={cat === g.id} className={cat === g.id ? 'on' : ''} onClick={() => pick(g.id)}>{g.name}</button>)}</div>}
      {shapes.length > 0 && <>
        <div className="px-colors">{COLORS.map((c) => <button type="button" key={c} className={`px-dot${c === color ? ' on' : ''}`} style={{ background: c }} aria-label={`Colour ${c}`} aria-pressed={c === color} onClick={() => setColor(c)} />)}<Swatch label="" value={color} onChange={setColor} /></div>
        <div className={`px-stk${color === '#141414' ? ' light' : ''}`}>{shapes.map((s) => <button type="button" key={s.id} title={s.name} aria-label={`Add ${s.name}`} onClick={() => add(`shape:${s.id}:${color}`)}><Shape id={s.id} color={color} /></button>)}</div>
      </>}
      {emoji.length > 0 && <div className="px-stk emoji">{emoji.map(([e, k]) => <button type="button" key={e} title={k.split(' ')[0]} aria-label={`Add ${k}`} onClick={() => add(e)}>{e}</button>)}</div>}
      {!shapes.length && !emoji.length && <Empty icon="search">Nothing matches. Try a simpler word, such as heart, car or arrow.</Empty>}
    </div>
  );
};
