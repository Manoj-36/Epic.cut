// Whether a layer of an effect, a filter or a correction changes everything under it or the main video alone.
import type { Clip } from '../../../core/model.ts';
import { editClip } from '../../store.ts';

export const onMain = (c: Clip, on: boolean) => { if (!!c.mainOnly !== on) editClip(c.id, (q) => { if (on) q.mainOnly = true; else delete q.mainOnly; }); };
export const OnMain = ({ c }: { c: Clip }) => (
  <div className="fx-seg" role="group" aria-label="What the layer changes">
    <button type="button" className={c.mainOnly ? '' : 'on'} aria-pressed={!c.mainOnly} onClick={() => onMain(c, false)}>Over everything</button>
    <button type="button" className={c.mainOnly ? 'on' : ''} aria-pressed={!!c.mainOnly} onClick={() => onMain(c, true)}>Main video</button>
  </div>);
