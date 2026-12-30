// What an effect offers besides its strength: speed, size and colours, as the catalogue says.
import { EFFECTS, FX_SIZE, FX_SPEED, OWN_LABELS, OWN_TONES, effectSets } from '../../../core/catalog.ts';
import type { Clip } from '../../../core/model.ts';
import { Btn, Chips, Slider, Swatch } from '../../kit.tsx';
import { isPhone } from '../../phone.ts';
import { clipEnd, mainTrack, newClip } from '../../../core/model.ts';
import { act, addClip, asOne, editClip, get, player, set as put, toast } from '../../store.ts';
import { useOpen } from './Grid.tsx';
import { setEffect } from './set.ts';
import { LIKES_CUT, lacks, needOf } from '../../../core/wear.ts';
import { useTrack } from '../../track/track.ts';
import { putOn } from '../../track/wear.ts';
import { change } from '../inspect/shared.tsx';
import { Compare } from './Compare.tsx';
import { onMain } from './OnMain.tsx';

const seen = (c: Clip) => c.kind !== 'audio';
const times = (v: number) => `${v.toFixed(2).replace(/\.?0+$/, '')}×`;
export { setEffect } from './set.ts';

/** Moves an effect between a layer over everything and the clip in the picture, as one step to undo. */
const move = (c: Clip, over: boolean, mainOnly?: boolean) => {
  const wear: Partial<Clip> = {}; for (const k of ['effect', 'effectAmount', 'effectSpeed', 'effectSize', 'effectWay', 'effectLabel', 'tones'] as const) if (c[k] !== undefined) (wear as Record<string, unknown>)[k] = structuredClone(c[k]);
  if (over) void asOne(async () => { editClip(c.id, (q) => setEffect(q, '', q.effectAmount)); addClip(newClip('fx', { dur: Math.min(3, c.dur), ...wear, ...(mainOnly ? { mainOnly } : {}) })); put({ sheet: 'effects', panel: 'effects', onClip: { ...get().onClip, effect: false } }); });
  else {
    const t = Math.min(Math.max(player.now(), c.start), clipEnd(c) - 0.01), on = mainTrack(get().project).clips.find((x) => t >= x.start && t < clipEnd(x)); if (!on) { toast('There is no clip under this effect.'); return; }
    void asOne(async () => { if (c.filter || c.grade || Object.values(c.adjust).some(Boolean)) editClip(c.id, (q) => setEffect(q, '', q.effectAmount)); else act.remove(); editClip(on.id, (q) => { setEffect(q, c.effect, c.effectAmount); Object.assign(q, wear); }); put({ sel: [on.id], sheet: 'i:effect', inspect: 'effect', onClip: { ...get().onClip, effect: true } }); });
  }
};
const Where = ({ c }: { c: Clip }) => { const layer = c.kind === 'fx'; return (
  <div className="fx-seg" role="group" aria-label="Where the effect goes">
    <button type="button" className={layer && !c.mainOnly ? 'on' : ''} aria-pressed={layer && !c.mainOnly} onClick={() => { if (layer) onMain(c, false); else move(c, true); }}>Over everything</button>
    <button type="button" className={layer && c.mainOnly ? 'on' : ''} aria-pressed={!!(layer && c.mainOnly)} onClick={() => { if (layer) onMain(c, true); else move(c, true, true); }}>Main video</button>
    <button type="button" className={layer ? '' : 'on'} aria-pressed={!layer} onClick={() => { if (layer) move(c, false); }}>This clip</button>
  </div>); };

export const EffectMore = ({ c, all }: { c: Clip; all?: boolean /* every setting in the open, no button for more */ }) => {
  const [open, setOpen] = useOpen(() => !isPhone() && innerHeight > 900), s = effectSets(c.effect), own = OWN_TONES[c.effect], tones = c.tones ?? own ?? ['#10241f', '#ffe3a8'], need = lacks(c), likes = !need && LIKES_CUT.has(c.effect) && !c.matte && !c.quickCut && !c.cutout && (c.kind === 'video' || c.kind === 'image'), stray = c.kind === 'fx' && !!needOf(c.effect), busy = useTrack((q) => !!q.job || !!q.wear);
  if (!EFFECTS.some((e) => e.id === c.effect)) return null;
  const phone = isPhone(), some = s.speed || s.size || s.tones || s.one || s.ways, word = OWN_LABELS[c.effect], set = (k: 'effectSpeed' | 'effectSize', v: number) => change((q) => { if (Math.abs(v - 1) < 0.02) delete q[k]; else q[k] = v; }, k, seen);
  const tone = (i: 0 | 1, v: string) => change((q) => { const t: [string, string] = [...(q.tones ?? tones)]; t[i] = v; q.tones = t; }, `tone${i}`, seen);
  return (
    <>
      {stray && <p className="fx-say">This one sits on a person, so it only shows on a clip. Choose it again with the playhead on a video.</p>}
      {c.effect === 'colourground' && <p className="fx-say">This covers the picture with color, for a title on top.</p>}
      {need && <><p className="fx-say">{need === 'cut' ? 'It is not known yet where the person is in this clip.' : need === 'face' ? 'It is not known yet where the face is in this clip.' : 'It is not known yet where the hands are in this clip.'}</p><Btn icon="track" kind="primary" disabled={busy} onClick={() => void putOn(c, c.effect, c.effectAmount)}>{need === 'cut' ? 'Find the person' : need === 'face' ? 'Find the face' : 'Find the hands'}</Btn></>}
      {likes && <><p className="fx-say">Dark things become the figure. For a person in normal light, let the app find them.</p><Btn icon="track" disabled={busy} onClick={() => void putOn(c, c.effect, c.effectAmount, undefined, 'cut')}>Find the person</Btn></>}
      {(some || phone) && !all && <Btn icon="adjust" title={open ? 'Fewer settings' : 'More settings'} on={open} onClick={() => setOpen(!open)} />}
      {!all && <Compare id={c.id} part="effect" />}
      {(some || phone) && (open || all) && <div className="fx-sets">
        {phone && !needOf(c.effect) && <Where c={c} />}
        {word !== undefined && <label className="px-field"><span>Words</span><input value={c.effectLabel ?? word} maxLength={24} onKeyDown={(e) => e.stopPropagation()} onChange={(e) => { const v = e.target.value; change((q) => { if (v === word) delete q.effectLabel; else q.effectLabel = v; }, 'effectLabel', seen); }} /></label>}
        {s.ways && <Chips items={s.ways.map((name, i) => ({ id: `${i}`, name }))} value={`${c.effectWay ?? 0}`} onChange={(v) => change((q) => { if (v === '0') delete q.effectWay; else q.effectWay = +v; }, '', seen)} />}
        {s.speed && <Slider label="Speed" value={c.effectSpeed ?? 1} min={FX_SPEED[0]} max={FX_SPEED[1]} step={0.05} reset={1} fmt={times} parse={parseFloat} onChange={(v) => set('effectSpeed', v)} />}
        {s.size && <Slider label={s.size} value={c.effectSize ?? 1} min={FX_SIZE[0]} max={FX_SIZE[1]} step={0.05} reset={1} fmt={times} parse={parseFloat} onChange={(v) => set('effectSize', v)} />}
        {s.tones && <><Swatch label={own ? 'First color' : 'Dark color'} value={tones[0]} onChange={(v) => tone(0, v)} /><Swatch label={own ? 'Second color' : 'Light color'} value={tones[1]} onChange={(v) => tone(1, v)} /></>}
        {s.one && <Swatch label="Color" value={tones[0]} onChange={(v) => tone(0, v)} />}
      </div>}
    </>
  );
};
