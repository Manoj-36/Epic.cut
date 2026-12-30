// Speed as one number, or as a curve that changes along the clip.
import { type PointerEvent, useRef, useState } from 'react';
import { type Clip, clamp, curveSpeed, isTimed, spanFraction } from '../../../core/model.ts';
import * as ops from '../../../core/ops.ts';
import { SPEED_CURVES } from '../../../core/catalog.ts';
import { Btn, Chips, Section, Slider, Toggle } from '../../kit.tsx';
import { player, settle } from '../../store.ts';
import { Hint, change, once, secs, useLocal } from './shared.tsx';

type Pts = [number, number][];
const x2 = (v: number) => `${v < 1 ? v.toFixed(2).replace(/0$/, '') : v < 10 ? v.toFixed(1).replace(/\.0$/, '') : Math.round(v)}x`;
const W = 280, H = 132, PAD = 10, LO = Math.log2(0.1), HI = Math.log2(10);
const px = (u: number) => PAD + u * (W - PAD * 2), py = (s: number) => H - PAD - ((Math.log2(clamp(s, 0.1, 10)) - LO) / (HI - LO)) * (H - PAD * 2);
const line = (p: Pts) => Array.from({ length: 81 }, (_, i) => `${i ? 'L' : 'M'}${px(i / 80).toFixed(1)} ${py(curveSpeed(p, i / 80)).toFixed(1)}`).join('');
const same = (a: Pts | null, b: Pts) => !!a && a.length === b.length && a.every((p, i) => Math.abs(p[0] - b[i][0]) < 1e-3 && Math.abs(p[1] - b[i][1]) < 1e-3);

const Curve = ({ c }: { c: Clip }) => {
  const pts = c.curve!, [at, setAt] = useState(0), box = useRef<SVGSVGElement>(null), drag = useRef(-1), l = useLocal(c);
  const put = (p: Pts, merge = 'curve') => change((q, pr) => ops.setSpeed(pr, q.id, 1, p.map(([a, b]) => [a, b])), merge, isTimed);
  const read = (e: PointerEvent): [number, number] => { const r = box.current!.getBoundingClientRect(), u = ((e.clientX - r.left) / r.width) * W, v = ((e.clientY - r.top) / r.height) * H; return [clamp((u - PAD) / (W - PAD * 2), 0, 1), clamp(2 ** (LO + ((H - PAD - v) / (H - PAD * 2)) * (HI - LO)), 0.1, 10)]; };
  const down = (e: PointerEvent) => {
    const [u, s] = read(e), r = box.current!.getBoundingClientRect(), k = W / r.width;
    let hit = -1, best = 26 * k;
    pts.forEach((p, i) => { const d = Math.hypot(px(p[0]) - px(u), py(p[1]) - py(s)); if (d < best) { best = d; hit = i; } });
    box.current!.setPointerCapture(e.pointerId);
    if (hit < 0 && pts.length < 10) { const n: Pts = [...pts, [u, s] as [number, number]].sort((a, b) => a[0] - b[0]); hit = n.findIndex((p) => p[0] === u); settle(); put(n); }
    drag.current = hit; if (hit >= 0) setAt(hit);
  };
  const go = (e: PointerEvent) => {
    const i = drag.current; if (i < 0 || !pts[i]) return;
    const [u, s] = read(e), near = Math.abs(Math.log2(s)) < 0.12 ? 1 : s;
    put(pts.map((p, j) => (j !== i ? p : [i === 0 ? 0 : i === pts.length - 1 ? 1 : clamp(u, pts[i - 1][0] + 0.02, pts[i + 1][0] - 0.02), near])));
  };
  const up = () => { drag.current = -1; settle(); };
  const sel = clamp(at, 0, pts.length - 1), inner = sel > 0 && sel < pts.length - 1;
  return (
    <>
      <svg ref={box} className="px-curve" viewBox={`0 0 ${W} ${H}`} onPointerDown={down} onPointerMove={go} onPointerUp={up} onPointerCancel={up} role="img" aria-label="Speed curve. Drag a point up to go faster, down to go slower.">
        {[0.1, 1, 10].map((s) => <g key={s}><path className={s === 1 ? 'one' : ''} d={`M${PAD} ${py(s)}H${W - PAD}`} /><text x={W - PAD} y={py(s) + (s === 10 ? 11 : -4)}>{x2(s)}</text></g>)}
        <path className="now" d={`M${px(clamp(spanFraction(c, l), 0, 1))} ${PAD}V${H - PAD}`} />
        <path className="area" d={`${line(pts)}L${px(1)} ${H - PAD}L${px(0)} ${H - PAD}Z`} />
        <path className="curve" d={line(pts)} />
        {pts.map((p, i) => <circle key={i} className={i === sel ? 'on' : ''} cx={px(p[0])} cy={py(p[1])} r={i === sel ? 6.500 : 5} />)}
      </svg>
      <div className="px-line"><span className="px-dim">Point {sel + 1}: {x2(pts[sel][1])}</span><span className="grow" /><Btn small disabled={!inner} onClick={() => { put(pts.filter((_, i) => i !== sel), ''); setAt(Math.max(0, sel - 1)); }}>Remove point</Btn></div>
      <Hint>Drag points to change speed. Tap an empty spot to add one.</Hint>
    </>
  );
};

/** The names people know first, then ours. */
const KNOWN = ['montage', 'hero', 'bullet', 'jumpcut', 'dashstart', 'dashend'], SHOWN = [...KNOWN.map((id) => SPEED_CURVES.find((c) => c.id === id)!), ...SPEED_CURVES.filter((c) => !KNOWN.includes(c.id))];
export const Speed = ({ c }: { c: Clip }) => {
  const setAll = (s: number, merge = 'speed') => change((q, p) => ops.setSpeed(p, q.id, s), merge, isTimed);
  const custom = !!c.curve && !SPEED_CURVES.some((k) => same(c.curve, k.pts));
  if (!isTimed(c)) return <Hint>A frozen frame has no speed. Drag its edge on the timeline to make it longer.</Hint>;
  return (
    <>
      <div className="px-line"><Chips items={[{ id: 'even', name: 'Normal' }, { id: 'curve', name: 'Curve' }]} value={c.curve ? 'curve' : 'even'} onChange={(v) => { if (v === 'even') setAll(1, ''); else if (!c.curve) change((q, p) => ops.setSpeed(p, q.id, 1, SPEED_CURVES[0].pts.map(([a, b]) => [a, b])), '', isTimed); }} /><span className="grow" /><span className="px-dim px-num">{secs(c.span)} to {secs(c.dur)}</span></div>
      {!c.curve ? (
        <>
          <Slider label="Speed" value={Math.log2(c.speed)} min={Math.log2(0.1)} max={4} step={0.01} reset={0} fmt={(v) => x2(2 ** v)} parse={(s) => Math.log2(parseFloat(s))} onChange={(v) => setAll(Math.abs(v) < 0.04 ? 1 : 2 ** v)} />
          <div className="px-wrap"><Chips items={[0.25, 0.5, 0.75, 1, 1.5, 2, 4, 8].map((s) => ({ id: String(s), name: x2(s) }))} value={String(c.speed)} onChange={(v) => { setAll(+v, ''); settle(); }} /></div>
        </>
      ) : (
        <>
          <Curve c={c} />
          <div className="px-strip">
            {SHOWN.map((k) => <button type="button" key={k.id} className={same(c.curve, k.pts) ? 'on' : ''} aria-pressed={same(c.curve, k.pts)} onClick={() => once((q, p) => ops.setSpeed(p, q.id, 1, k.pts.map(([a, b]) => [a, b])), isTimed)}><svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true"><path className="curve" d={line(k.pts)} /></svg>{k.name}</button>)}
            {custom && <button type="button" className="on" aria-pressed><svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true"><path className="curve" d={line(c.curve)} /></svg>Yours</button>}
          </div>
        </>
      )}
      {(c.curve ? c.curve.some((p) => p[1] < 0.97) : c.speed < 0.97) && <Section title="Smooth slow-mo">
        <Chips items={[{ id: '', name: 'Off' }, { id: 'blend', name: 'Faster' }, { id: 'flow', name: 'Better' }]} value={c.slowmo ?? ''} onChange={(v) => once((q) => { if (v) q.slowmo = v as 'blend' | 'flow'; else delete q.slowmo; }, isTimed)} />
        <Hint>{!c.slowmo ? 'Fills in the pictures the camera did not take, so slow parts do not stutter.' : c.slowmo === 'blend' ? 'Softens the steps between pictures.' : 'Moves everything on between two pictures. Exporting takes a little longer.'}</Hint>
      </Section>}
      <Section>
        <Toggle label="Keep the voice natural" hint="Off, faster sound gets higher." value={c.keepPitch} onChange={(v) => once((q) => { q.keepPitch = v; }, isTimed)} />
        <Toggle label="Play backwards" value={c.reverse} onChange={(v) => { once((q, p) => { if (q.reverse !== v) ops.reverse(p, q.id); }, isTimed); player.seek(player.now()); }} />
      </Section>
    </>
  );
};
