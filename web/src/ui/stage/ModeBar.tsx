// What to do while the stage crops, masks or picks a colour. Takes the place of the transport or the phone dock.
import { useRef, useState } from 'react';
import { type Clip, assetOf, clipEnd } from '../../core/model.ts';
import { Btn, Slider } from '../kit.tsx';
import { player } from '../store.ts';
import { editClip, get, primary, set, settle, useStore } from '../store.ts';
import { FramingBar } from './Framing.tsx';
import { useHead } from './ticker.ts';
import { endPick, setStageUi, useStageUi } from './ui.ts';
import { setCrop } from './view.ts';

const SHAPES: [string, number][] = [['Custom', 0], ['Original', -1], ['9:16', 9 / 16], ['16:9', 16 / 9], ['1:1', 1], ['4:3', 4 / 3], ['2:1', 2], ['5.8"', 6 / 13], ['2.35:1', 2.35], ['3:4', 3 / 4], ['1.85:1', 1.85], ['4:5', 4 / 5], ['21:9', 21 / 9]];
const MOST = 45;
/** Turns the picture until it stands straight: a scale under a fixed mark, dragged, or moved with the arrow keys. */
const Lean = ({ c }: { c: Clip }) => {
  // A clip that is mirrored one way shows its picture turned the other way.
  const way = c.flipH !== c.flipV ? -1 : 1, a = (c.crop.a ?? 0) * way || 0, from = useRef<{ x: number; a: number } | null>(null);
  const put = (v: number) => { let q = Math.round(Math.min(MOST, Math.max(-MOST, v)) * 10) / 10; if (Math.abs(q) < 0.4) q = 0; editClip(c.id, (k) => { if (q) k.crop.a = q * way; else delete k.crop.a; }, 'lean'); };
  const end = () => { if (from.current) { from.current = null; settle(); } };
  return (
    <div className="lean">
      <button type="button" className="lean-now" title="Straight again" aria-label={`Turned ${a} degrees. Tap to set it straight again`} onClick={() => { put(0); settle(); }}>{a > 0 ? '+' : ''}{a.toFixed(1)}°</button>
      <div className="lean-rule" role="slider" tabIndex={0} aria-label="Straighten" aria-valuemin={-MOST} aria-valuemax={MOST} aria-valuenow={a} aria-valuetext={`${a} degrees`}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); from.current = { x: e.clientX, a }; }} onPointerMove={(e) => { if (from.current) put(from.current.a - (e.clientX - from.current.x) / 6); }} onPointerUp={end} onPointerCancel={end}
        onKeyDown={(e) => { const d = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); put(a + d * (e.shiftKey ? 5 : 0.5)); settle(); } }}>
        <svg viewBox="-160 0 320 40" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g transform={`translate(${-a * 6} 0)`}>{Array.from({ length: MOST * 2 + 1 }, (_, i) => i - MOST).map((d) => <g key={d}><line x1={d * 6} x2={d * 6} y1={d % 5 ? 16 : 12} y2={24} className={d === 0 ? 'zero' : d % 5 ? '' : 'five'} />{d % 15 === 0 && <text x={d * 6} y={36}>{d}</text>}</g>)}</g></svg>
      </div>
    </div>
  );
};
/** Another moment of the clip, to see that everything stays inside the frame. */
const When = ({ c }: { c: Clip }) => {
  const [t, setT] = useState(() => player.now() - c.start);
  useHead((v) => setT(v - c.start), [c.start]);
  return <Slider label="Moment" value={Math.min(c.dur, Math.max(0, t))} min={0} max={c.dur} step={0.01} fmt={(v) => v.toFixed(1)} parse={parseFloat} onChange={(v) => { setT(v); player.seek(Math.min(c.start + v, clipEnd(c) - 0.02)); }} />;
};
export const ModeBar = () => {
  const mode = useStore((s) => s.mode), ratio = useStageUi((s) => s.ratio), pick = useStageUi((s) => s.pick);
  const c = primary(), done = () => { settle(); if (mode === 'pick' && pick) endPick(); else set({ mode: 'none' }); };
  useStore((s) => (mode === 'crop' ? s.project : null));
  const shape = (r: number) => {
    const a = c && assetOf(get().project, c); if (!c || !a) return;
    const pa = a.width / a.height, want = r === -1 ? pa : r; setStageUi({ ratio: want });
    if (!want) return;
    const w = Math.min(1, want / pa), h = Math.min(1, pa / want);
    setCrop(c.id, [(1 - w) / 2, (1 - h) / 2, (1 + w) / 2, (1 + h) / 2]); settle();
  };
  if (mode === 'detail' || mode === 'match') return <FramingBar />;
  if (mode === 'crop' && c) return (
    <div className="fr-bar crop-bar">
      {c.kind === 'video' && !c.still && <When c={c} />}
      <Lean c={c} />
      <div className="chips" role="group" aria-label="Crop shape">{SHAPES.map(([n, r]) => <button type="button" key={n} className={r === ratio ? 'on' : ''} aria-pressed={r === ratio} onClick={() => shape(r)}>{n}</button>)}</div>
      <div className="fr-row">
        <Btn icon="flipH" title="Flip left to right" on={c.flipH} onClick={() => { editClip(c.id, (k) => { k.flipH = !k.flipH; }); settle(); }} />
        <Btn icon="flipV" title="Flip top to bottom" on={c.flipV} onClick={() => { editClip(c.id, (k) => { k.flipV = !k.flipV; }); settle(); }} />
        <Btn icon="undo" title="Reset the crop" onClick={() => { setStageUi({ ratio: 0 }); setCrop(c.id, [0, 0, 1, 1]); editClip(c.id, (k) => { delete k.crop.a; }, 'crop'); settle(); }}>Reset</Btn>
        <span className="grow" /><Btn kind="primary" onClick={done}>Done</Btn>
      </div>
    </div>
  );
  return (
    <div className="modebar">
      <p>{mode === 'mask' ? 'Drag the shape to place it' : pick ? 'Tap the color you want' : 'Tap the color to remove'}</p>
      <Btn kind={mode === 'pick' ? 'plain' : 'primary'} onClick={done}>{mode === 'pick' ? 'Cancel' : 'Done'}</Btn>
    </div>
  );
};
