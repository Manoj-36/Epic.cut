// Transitions: go on the cut before the selected clip, or on the cut nearest the playhead.
import type { ReactNode } from 'react';
import { FX_SIZE, TRANSITIONS, TRANS_SETS } from '../../core/catalog.ts';
import { fmtTime, mainTrack } from '../../core/model.ts';
import { Btn, Chips, Empty, Slider, Swatch } from '../kit.tsx';
import { edit, editClip, player, select, toast, useStore, useTime } from '../store.ts';
import { startMatch } from '../stage/framing.ts';
import { usePhone } from '../phone.ts';
import { Grid, useOpen } from './fx/Grid.tsx';

/** What only some transitions offer, and motion blur. On a phone behind a button, so that the pictures stay in sight. */
const Rest = ({ children }: { children: ReactNode }) => {
  const phone = usePhone(), [open, setOpen] = useOpen(() => !phone);
  return <>{phone && <Btn icon="adjust" title={open ? 'Fewer settings' : 'More settings'} on={open} onClick={() => setOpen(!open)} />}{(open || !phone) && children}</>;
};
let stop = 0;
/** Plays just the change, so the choice can be seen at once. */
const show = (at: number, dur: number) => { clearTimeout(stop); const was = at - dur / 2 - 0.25; player.pause(); player.seek(Math.max(0, was)); requestAnimationFrame(() => { player.play(Math.max(0, was)); stop = window.setTimeout(() => { if (player.playing) player.pause(); }, (dur + 0.7) * 1000); }); };

export const Transitions = () => {
  const phone = usePhone(); // with a single cut there is nothing to choose, and a phone needs the room
  useTime();
  const cs = useStore((s) => mainTrack(s.project).clips), many = useStore((s) => s.sel), sel = many.at(-1);
  if (cs.length < 2) return <Empty icon="transitions">A transition joins two clips. Add another clip, or split this one, and choose how one becomes the next.</Empty>;
  let i = cs.findIndex((c) => c.id === sel);
  if (i < 1) { const t = i === 0 ? cs[1].start : player.now(); i = 1; for (let k = 2; k < cs.length; k++) if (Math.abs(cs[k].start - t) < Math.abs(cs[i].start - t)) i = k; }
  const c = cs[i], dur = c.trans?.dur ?? 0.6, max = Math.min(3, Math.min(cs[i - 1].dur, c.dur) * 0.9);
  const set = TRANS_SETS[c.trans?.id ?? ''], change = (o: Partial<NonNullable<typeof c.trans>>, key: string) => editClip(c.id, (x) => { if (x.trans) x.trans = { ...x.trans, ...o }; }, key);
  const pick = (id: string) => { const dur = id === c.trans?.id ? c.trans.dur : TRANS_SETS[id]?.dur ?? (set?.dur ? 0.6 : c.trans?.dur ?? 0.6); /* some are made for a certain length */ editClip(c.id, (x) => { x.trans = id ? { id, dur: Math.min(dur, max), ...(c.trans?.blur ? { blur: c.trans.blur } : {}) } : null; }); if (id) show(c.start, Math.min(dur, max)); };
  const go = (d: number) => { const k = Math.min(cs.length - 1, Math.max(1, i + d)); select(cs[k].id); player.seek(cs[k].start); };
  const all = () => { const q = c.trans; edit((p) => { mainTrack(p).clips.forEach((x, k) => { if (k) x.trans = q && { ...q }; }); }); toast(q ? 'Every cut now has this transition.' : 'All transitions removed.'); };
  return (
    <>
      <Grid kind="transition" items={TRANSITIONS} value={c.trans?.id ?? ''} none onPick={pick} lead={<>
      {(cs.length > 2 || !phone) && <div className="fx-where"><span>Cut {i} of {cs.length - 1} at <b>{fmtTime(c.start)}</b></span><Btn icon="back" title="Cut before" disabled={i <= 1} onClick={() => go(-1)} /><Btn icon="next" title="Next cut" disabled={i >= cs.length - 1} onClick={() => go(1)} /></div>}
      <div className="fx-match"><Btn icon="overlay" onClick={() => startMatch(c, many)}>Match the two shots</Btn>{cs.length > 2 && <Btn icon="overlay" onClick={() => startMatch(c, many, true)}>Match several shots</Btn>}</div>
      </>}>
        {c.trans && <Slider label="Length" value={dur} min={0.1} max={Math.max(0.2, max)} step={0.05} reset={set?.dur ?? 0.6} fmt={(v) => `${v.toFixed(2)}s`} parse={parseFloat} onChange={(v) => editClip(c.id, (x) => { if (x.trans) x.trans.dur = v; }, 'trans')} />}
        {c.trans && cs.length > 2 && <Btn icon="copy" onClick={all}>Apply to all</Btn>}
        {c.trans && <Rest>{set && <div className="fx-own">
          {set.ways && <Chips items={set.ways.map((name, k) => ({ id: `${k}`, name }))} value={`${c.trans.way ?? 0}`} onChange={(v) => { change({ way: +v }, ''); show(c.start, dur); }} />}
          {set.amount !== undefined && <Slider label="Strength" value={c.trans.amount ?? set.amount} min={0} max={1} reset={set.amount} onChange={(v) => change({ amount: v }, 'transamount')} />}
          {set.size && <Slider label={set.size} value={c.trans.size ?? 1} min={FX_SIZE[0]} max={FX_SIZE[1]} step={0.05} reset={1} fmt={(v) => `${v.toFixed(2).replace(/\.?0+$/, '')}×`} parse={parseFloat} onChange={(v) => change({ size: v }, 'transsize')} />}
          {set.names?.map((name, k) => { const two = c.trans!.tones ?? set.tones!; return <Swatch key={name} label={name} value={two[k]} onChange={(v) => change({ tones: k ? [two[0], v] : [v, two[1]] }, `transtone${k}`)} />; })}
        </div>}
        <Slider label="Motion blur" value={c.trans.blur ?? 0} min={0} max={1} reset={0} onChange={(v) => editClip(c.id, (x) => { if (x.trans) { if (v < 0.01) delete x.trans.blur; else x.trans.blur = v; } }, 'transblur')} />
        </Rest>}
      </Grid>
      {!c.trans && cs.some((x, k) => k && x.trans) && <div className="fx-acts"><Btn icon="copy" onClick={all}>Remove from all cuts</Btn></div>}
    </>
  );
};
