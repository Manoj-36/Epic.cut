// Emoji and drawn shapes.
import { useEffect, useMemo, useRef, useState } from 'react';
import { newClip } from '../../core/model.ts';
import { LABELS, SHAPES, STICKERS } from '../../core/catalog.ts';
import { drawSticker } from '../../engine/text.ts';
import { Empty, Swatch } from '../kit.tsx';
import { Icon } from '../icons.tsx';
import { addAssets, addClip, importFiles, set, toast } from '../store.ts';
import { flipKept, isKept, useKept } from './inspect/favs.ts';
import { FilePick } from './inspect/FilePick.tsx';
import { DPR, useSeen } from './inspect/shared.tsx';

const add = (sticker: string) => { addClip(newClip('sticker', { sticker, ...(sticker.startsWith('shape:d-') ? { animIn: 'draw', animInDur: 0.6 } : {}) })); set({ inspect: 'basic' }); };

/** Held for half a second, a sticker is kept under Favorites, or taken out again. */
const useHold = () => { const h = useRef(0), was = useRef(false); return (id: string, run: () => void) => ({ onPointerDown: () => { was.current = false; h.current = window.setTimeout(() => { was.current = true; flipKept(KEEP + id); navigator.vibrate?.(12); toast(isKept(KEEP + id) ? 'Kept under Favorites.' : 'Taken out of Favorites.'); }, 480); }, onPointerUp: () => clearTimeout(h.current), onPointerLeave: () => clearTimeout(h.current), onPointerCancel: () => clearTimeout(h.current), onContextMenu: (e: React.MouseEvent) => e.preventDefault(), onClick: () => { if (!was.current) run(); } }); };
const KEEP = 'sticker/';
const Shape = ({ id, color, full }: { id: string; color?: string; full?: string }) => {
  const S0 = (full?.startsWith('label:') ? 72 : 46) * DPR(), [on, setOn] = useState(false), r = useSeen((v) => v && setOn(true));
  useEffect(() => { if (!on || !r.current) return; const S = 220, w = document.createElement('canvas'); w.width = w.height = S; drawSticker(w.getContext('2d')!, full ?? `shape:${id}:${color}`, S); const x = r.current.getContext('2d')!; x.clearRect(0, 0, r.current.width, r.current.height); x.drawImage(w, 0, 0, r.current.width, r.current.height); }, [on, id, color, full]);
  return <canvas ref={r} width={S0} height={S0} aria-hidden="true" />;
};
const COLORS = ['#ffffff', '#141414', '#ff6a3d', '#ffd23f', '#3fcf8e', '#4d8be0', '#c64c84'];
let lastColor = COLORS[0], lastCat = 'shapes';

export const Stickers = () => {
  const [cat, setCat] = useState(lastCat), [q, setQ] = useState(''), [color, setC] = useState(lastColor), kept = useKept().filter((x) => x.startsWith(KEEP)).map((x) => x.slice(KEEP.length)), hold = useHold();
  const own = (f: File[]) => void importFiles(f).then((as) => { const a = as.find((x) => x.kind === 'image'); if (!a) return; addAssets([a], 'overlay'); });
  const setColor = (c: string) => { lastColor = c; setC(c); };
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean), hit = (s: string) => words.every((w) => s.toLowerCase().includes(w));
  const emoji = useMemo(() => (words.length ? STICKERS.flatMap((g) => g.items.filter(([, k]) => hit(k))) : (STICKERS.find((g) => g.id === cat)?.items ?? [])), [cat, q]);
  const shapes = words.length ? SHAPES.filter((s) => hit(`${s.name} ${s.words ?? ''}`)) : cat === 'shapes' ? SHAPES : [];
  const labels = words.length ? LABELS.filter((l) => hit(l.words)) : cat === 'labels' ? LABELS : [], favs = !words.length && cat === 'kept' ? kept : [];
  const pick = (id: string) => { lastCat = id; setCat(id); setQ(''); };
  return (
    <div className="px">
      <label className="px-find"><Icon n="search" s={18} /><input type="search" value={q} placeholder="Find a sticker" aria-label="Find a sticker" onChange={(e) => setQ(e.target.value)} /></label>
      {!words.length && <div className="px-cats" role="tablist"><FilePick icon="media" accept="image/*" onFiles={own}>Photo</FilePick><button type="button" role="tab" aria-selected={cat === 'kept'} aria-label="Favorites" title="Favorites" className={cat === 'kept' ? 'on' : ''} onClick={() => pick('kept')}><Icon n="bookmark" s={18} /></button><button type="button" role="tab" aria-selected={cat === 'shapes'} className={cat === 'shapes' ? 'on' : ''} onClick={() => pick('shapes')}>Shapes</button><button type="button" role="tab" aria-selected={cat === 'labels'} className={cat === 'labels' ? 'on' : ''} onClick={() => pick('labels')}>Labels</button>{STICKERS.map((g) => <button type="button" role="tab" key={g.id} aria-selected={cat === g.id} className={cat === g.id ? 'on' : ''} onClick={() => pick(g.id)}>{g.name}</button>)}</div>}
      {shapes.length > 0 && <>
        <div className="px-colors">{COLORS.map((c) => <button type="button" key={c} className={`px-dot${c === color ? ' on' : ''}`} style={{ background: c }} aria-label={`Color ${c}`} aria-pressed={c === color} onClick={() => setColor(c)} />)}<Swatch label="" value={color} onChange={setColor} /></div>
        <div className={`px-stk${color === '#141414' ? ' light' : ''}`}>{shapes.map((s) => <button type="button" key={s.id} title={s.name} aria-label={`Add ${s.name}`} {...hold(`shape:${s.id}:${color}`, () => add(`shape:${s.id}:${color}`))}><Shape id={s.id} color={color} /></button>)}</div>
      </>}
      {emoji.length > 0 && <div className="px-stk emoji">{emoji.map(([e, k]) => <button type="button" key={e} title={k.split(' ')[0]} aria-label={`Add ${k}`} {...hold(e, () => add(e))}>{e}</button>)}</div>}
      {labels.length > 0 && <div className="px-stk labels">{labels.map((l) => { const id = `label:${l.form}:${l.color}:${l.word}`; return <button type="button" key={id} aria-label={`Add ${l.word}`} {...hold(id, () => add(id))}><Shape id={id} full={id} /></button>; })}</div>}
      {favs.length > 0 && <div className="px-stk emoji">{favs.map((id) => <button type="button" key={id} aria-label={`Add ${id.split(':').at(-1)}`} {...hold(id, () => add(id))}>{/^(shape|label):/.test(id) ? <Shape id={id} full={id} /> : id}</button>)}</div>}
      {cat === 'kept' && !words.length && !favs.length && <Empty icon="bookmark">Hold a sticker to keep it here.</Empty>}
      {!shapes.length && !emoji.length && !labels.length && !(cat === 'kept' && !words.length) && <Empty icon="search">Nothing matches. Try a simpler word, such as heart, car or arrow.</Empty>}
    </div>
  );
};
