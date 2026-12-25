// What an effect offers besides its strength: speed, size and colours, as the catalogue says.
import { useState } from 'react';
import { EFFECTS, FX_SIZE, FX_SPEED, OWN_LABELS, OWN_TONES, effectSets } from '../../../core/catalog.ts';
import type { Clip } from '../../../core/model.ts';
import { Btn, Chips, Slider, Swatch } from '../../kit.tsx';
import { isPhone } from '../../phone.ts';
import { LIKES_CUT, lacks, needOf } from '../../../core/wear.ts';
import { useTrack } from '../../track/track.ts';
import { putOn } from '../../track/wear.ts';
import { change } from '../inspect/shared.tsx';
import { Compare } from './Compare.tsx';

const seen = (c: Clip) => c.kind !== 'audio';
const times = (v: number) => `${v.toFixed(2).replace(/\.?0+$/, '')}×`;
export { setEffect } from './set.ts';

export const EffectMore = ({ c, all }: { c: Clip; all?: boolean /* every setting in the open, no button for more */ }) => {
  const [open, setOpen] = useState(() => !isPhone() && innerHeight > 900), s = effectSets(c.effect), own = OWN_TONES[c.effect], tones = c.tones ?? own ?? ['#10241f', '#ffe3a8'], need = lacks(c), likes = !need && LIKES_CUT.has(c.effect) && !c.matte && !c.quickCut && !c.cutout && (c.kind === 'video' || c.kind === 'image'), stray = c.kind === 'fx' && !!needOf(c.effect), busy = useTrack((q) => !!q.job || !!q.wear);
  if (!EFFECTS.some((e) => e.id === c.effect)) return null;
  const some = s.speed || s.size || s.tones || s.one || s.ways, word = OWN_LABELS[c.effect], set = (k: 'effectSpeed' | 'effectSize', v: number) => change((q) => { if (Math.abs(v - 1) < 0.02) delete q[k]; else q[k] = v; }, k, seen);
  const tone = (i: 0 | 1, v: string) => change((q) => { const t: [string, string] = [...(q.tones ?? tones)]; t[i] = v; q.tones = t; }, `tone${i}`, seen);
  return (
    <>
      {stray && <p className="fx-say">This one sits on a person, so it only shows on a clip. Choose it again with the playhead on a video.</p>}
      {c.effect === 'colourground' && <p className="fx-say">This covers the picture with colour, for a title on top.</p>}
      {need && <><p className="fx-say">{need === 'cut' ? 'It is not known yet where the person is in this clip.' : need === 'face' ? 'It is not known yet where the face is in this clip.' : 'It is not known yet where the hands are in this clip.'}</p><Btn icon="track" kind="primary" disabled={busy} onClick={() => void putOn(c, c.effect, c.effectAmount)}>{need === 'cut' ? 'Find the person' : need === 'face' ? 'Find the face' : 'Find the hands'}</Btn></>}
      {likes && <><p className="fx-say">Dark things become the figure. For a person in normal light, let the app find them.</p><Btn icon="track" disabled={busy} onClick={() => void putOn(c, c.effect, c.effectAmount, undefined, 'cut')}>Find the person</Btn></>}
      {some && !all && <Btn icon={open && isPhone() ? 'back' : 'adjust'} title={open ? 'Fewer settings' : 'More settings'} on={open && !isPhone()} onClick={() => { setOpen(!open); if (open && isPhone()) requestAnimationFrame(() => document.querySelector('.sheet .fx-grid .tile.on')?.scrollIntoView({ block: 'center' })); }} />}
      {!all && <Compare id={c.id} part="effect" />}
      {some && (open || all) && <div className="fx-sets">
        {word !== undefined && <label className="px-field"><span>Words</span><input value={c.effectLabel ?? word} maxLength={24} onKeyDown={(e) => e.stopPropagation()} onChange={(e) => { const v = e.target.value; change((q) => { if (v === word) delete q.effectLabel; else q.effectLabel = v; }, 'effectLabel', seen); }} /></label>}
        {s.ways && <Chips items={s.ways.map((name, i) => ({ id: `${i}`, name }))} value={`${c.effectWay ?? 0}`} onChange={(v) => change((q) => { if (v === '0') delete q.effectWay; else q.effectWay = +v; }, '', seen)} />}
        {s.speed && <Slider label="Speed" value={c.effectSpeed ?? 1} min={FX_SPEED[0]} max={FX_SPEED[1]} step={0.05} reset={1} fmt={times} parse={parseFloat} onChange={(v) => set('effectSpeed', v)} />}
        {s.size && <Slider label={s.size} value={c.effectSize ?? 1} min={FX_SIZE[0]} max={FX_SIZE[1]} step={0.05} reset={1} fmt={times} parse={parseFloat} onChange={(v) => set('effectSize', v)} />}
        {s.tones && <><Swatch label={own ? 'First colour' : 'Dark colour'} value={tones[0]} onChange={(v) => tone(0, v)} /><Swatch label={own ? 'Second colour' : 'Light colour'} value={tones[1]} onChange={(v) => tone(1, v)} /></>}
        {s.one && <Swatch label="Colour" value={tones[0]} onChange={(v) => tone(0, v)} />}
      </div>}
    </>
  );
};
