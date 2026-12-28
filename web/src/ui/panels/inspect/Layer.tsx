// What lies in front of what: the layers seen together with the chosen one, the front one on top, and four ways to move it.
// A row can be dragged by its grip as well. The main video lies under everything.
import { useState } from 'react';
import { type Clip, assetOf, findClip } from '../../../core/model.ts';
import { type Layer, layersWith, stack } from '../../../core/ops.ts';
import { isSurface } from '../../../core/surface.ts';
import { Icon } from '../../icons.tsx';
import { tick } from '../../phone.ts';
import { act, edit, get, select, settle, useStore } from '../../store.ts';
import { clipName } from '../../timeline/paint.ts';
import { AssetPic } from './AssetPic.tsx';
import './layer.css';

const ROW = 52;
const what = ({ track, clip: c }: Layer): [string, string] => (track.kind === 'main' ? ['media', 'Main video, always at the back'] : isSurface(c) ? ['surface', 'Surface'] : c.caption ? ['captions', 'Captions'] : c.kind === 'text' ? ['text', c.space ? '3D text' : 'Text'] : c.kind === 'sticker' ? ['stickers', 'Sticker'] : c.kind === 'fx' ? ['effects', 'Over everything below it'] : ['overlay', c.cutout ? 'Overlay, cut out' : 'Overlay']);
export const LayerTab = ({ c }: { c: Clip }) => {
  const p = useStore((s) => s.project), f = findClip(p, c.id), all = f ? layersWith(p, f.clip) : [], at = all.findIndex((l) => l.clip.id === c.id), last = all.filter((l) => l.track.kind !== 'main').length - 1;
  const [drag, setDrag] = useState<{ from: number; y0: number; dy: number } | null>(null);
  if (!f || f.track.kind === 'audio') return null;
  if (last < 0 || (last === 0 && at === 0)) return <p className="px-hint">{at === 0 && last === 0 ? 'Nothing else lies over the video at this moment. Add a text or an overlay, then say here which one is in front.' : 'Texts, stickers and overlays that lie over this clip show here, so you can say which one is in front.'}</p>;
  const to = drag ? Math.max(0, Math.min(last, drag.from + Math.round(drag.dy / ROW))) : 0;
  const drop = () => {
    const d = drag; setDrag(null); if (!d || to === d.from) return; const rest = all.filter((_, i) => i !== d.from), id = all[d.from].clip.id, by = to === 0 ? rest[0].track.id : rest[to - 1].track.id;
    settle(); edit((q) => (stack(q, id, by, to === 0) ? undefined : false)); settle(); if (id !== get().sel.at(-1)) select(id);
  };
  const row = (l: Layer, i: number) => {
    const [icon, kind] = what(l), a = assetOf(p, l.clip), main = l.track.kind === 'main', mine = i === at, moved = drag?.from === i, by = !drag || main ? 0 : moved ? Math.max(-drag.from * ROW, Math.min((last - drag.from) * ROW, drag.dy)) : i > drag.from && i <= to ? -ROW : i < drag.from && i >= to ? ROW : 0;
    return <div key={l.track.id} className={`ly-row${mine ? ' on' : ''}${moved ? ' held' : ''}${main ? ' base' : ''}`} style={{ transform: by ? `translateY(${by}px)` : undefined }}>
      <button type="button" className="ly-name" aria-pressed={mine} onClick={() => select(l.clip.id)}><span className="ly-pic">{a && l.clip.kind !== 'text' ? <AssetPic a={a} /> : <Icon n={icon} s={20} />}</span><span><b>{l.clip.caption ? 'Captions' : clipName(p, l.clip)}</b><small>{kind}{l.clip.off || l.track.hidden ? ', hidden' : ''}</small></span></button>
      {!main && <span className="ly-grip" role="presentation" onPointerDown={(e) => { if (e.button) return; e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); tick(); setDrag({ from: i, y0: e.clientY, dy: 0 }); }} onPointerMove={(e) => { if (drag) setDrag({ ...drag, dy: e.clientY - drag.y0 }); }} onPointerUp={drop} onPointerCancel={() => setDrag(null)}><Icon n="grip" s={20} /></span>}
    </div>;
  };
  const go = (way: 'up' | 'down' | 'top' | 'bottom', name: string, icon: string, off: boolean) => <button type="button" disabled={off} onClick={() => act.restack(way)}><Icon n={icon} s={21} /><span>{name}</span></button>;
  return <div className="ly">
    {f.track.kind !== 'main' && <div className="ly-go" role="group" aria-label="Move this layer">{go('up', 'Up', 'arrowUp', at <= 0)}{go('down', 'Down', 'arrowDown', at >= last)}{go('top', 'To front', 'toTop', at <= 0)}{go('bottom', 'To back', 'toBottom', at >= last)}</div>}
    <div className="ly-list" role="group" aria-label="Layers, the front one first">{all.map(row)}</div>
  </div>;
};
