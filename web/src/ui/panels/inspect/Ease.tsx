// How a value gets from one key to the next: ready shapes, and a curve with two handles to drag.
import { type PointerEvent, useEffect, useRef } from 'react';
import { clamp } from '../../../core/model.ts';
import { CURVE_OF, EASES, type EaseId, type Handles, PLAIN_CURVE, shape } from '../../../core/ease.ts';
import { hold, settle } from '../../store.ts';

const W = 300, H = 176, L = 44, T = 40, S = W - L * 2, V = H - T * 2; // the square from 0,0 to 1,1 leaves room for shapes that go too far
const px = (x: number) => L + x * S, py = (y: number) => H - T - y * V;
const path = (e: EaseId, b?: Handles) => (e === 'hold' ? `M${px(0)} ${py(0)}H${px(1)}V${py(1)}` : Array.from({ length: 97 }, (_, i) => `${i ? 'L' : 'M'}${px(i / 96).toFixed(1)} ${py(clamp(shape(e, i / 96, b), -0.4, 1.4)).toFixed(1)}`).join(''));
const PATHS = new Map(EASES.map((k) => [k.id, path(k.id, k.id === 'curve' ? [0.7, -0.25, 0.3, 1.25] : undefined)]));
const LOW = -T / V, HIGH = 1 + T / V;

/** `e` is null when the chosen movements have different shapes. */
export const Ease = ({ e, b, onChange }: { e: EaseId | null; b?: Handles; onChange: (e: EaseId, b: Handles | undefined, merge: string) => void }) => {
  const box = useRef<SVGSVGElement>(null), drag = useRef(-1), strip = useRef<HTMLDivElement>(null);
  const h: Handles = e === 'curve' ? b ?? PLAIN_CURVE : (e && CURVE_OF[e]) || PLAIN_CURVE;
  useEffect(() => { const s = strip.current, on = s?.querySelector<HTMLElement>('.on'); if (s && on && (on.offsetLeft < s.scrollLeft || on.offsetLeft + on.offsetWidth > s.scrollLeft + s.clientWidth)) s.scrollLeft = on.offsetLeft - s.clientWidth / 2 + on.offsetWidth / 2; }, [e]);
  const read = (ev: PointerEvent): [number, number] => { const r = box.current!.getBoundingClientRect(); return [((ev.clientX - r.left) / r.width) * W, ((ev.clientY - r.top) / r.height) * H]; };
  const move = (ev: PointerEvent) => {
    const i = drag.current; if (i < 0) return;
    const [x, y] = read(ev), n = [...h] as Handles; n[i] = clamp((x - L) / S, 0, 1); n[i + 1] = clamp((H - T - y) / V, LOW, HIGH);
    for (const [k, v] of [[i + 1, 0], [i + 1, 1]]) if (Math.abs(n[k] - v) < 0.035) n[k] = v;
    onChange('curve', n, 'ease');
  };
  const down = (ev: PointerEvent) => { const [x, y] = read(ev), d = (i: number) => Math.hypot(px(h[i]) - x, py(h[i + 1]) - y), i = d(0) < d(2) ? 0 : 2; if (d(i) > 60) return; box.current!.setPointerCapture(ev.pointerId); drag.current = i; hold(); };
  const up = () => { if (drag.current >= 0) { drag.current = -1; settle(); } };
  /** With a keyboard the arrows move a handle in steps. */
  const press = (i: number) => (ev: React.KeyboardEvent) => { const [x, y] = { ArrowLeft: [-0.05, 0], ArrowRight: [0.05, 0], ArrowUp: [0, 0.05], ArrowDown: [0, -0.05] }[ev.key] ?? [0, 0]; if (!x && !y) return; ev.preventDefault(); ev.stopPropagation(); const n = [...h] as Handles; n[i] = clamp(n[i] + x, 0, 1); n[i + 1] = clamp(n[i + 1] + y, LOW, HIGH); onChange('curve', n, ''); };
  const dot = (i: 0 | 2, name: string) => <circle tabIndex={0} role="slider" aria-label={name} aria-valuenow={Math.round(h[i] * 100)} aria-valuetext={`${Math.round(h[i] * 100)} along, ${Math.round(h[i + 1] * 100)} up`} cx={px(h[i])} cy={py(clamp(h[i + 1], LOW, HIGH))} r={9} onKeyDown={press(i)} />;
  return (
    <>
      <div className="kf-shapes" ref={strip} role="group" aria-label="Shapes">{EASES.map((k) => <button type="button" key={k.id} title={k.hint} aria-pressed={e === k.id} className={e === k.id ? 'on' : ''} onClick={() => onChange(k.id, k.id === 'curve' ? [...h] as Handles : undefined, '')}><svg viewBox={`${L - 8} 0 ${S + 16} ${H}`} aria-hidden="true"><path d={PATHS.get(k.id)} /></svg>{k.name}</button>)}</div>
      <svg ref={box} className={`kf-curve${e === 'curve' ? ' own' : ''}`} viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Curve of the movement. Drag the two handles." onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <path className="sq" d={`M${px(0)} ${py(0)}H${px(1)}V${py(1)}H${px(0)}Z`} />
        <path className="arm" d={`M${px(0)} ${py(0)}L${px(h[0])} ${py(clamp(h[1], LOW, HIGH))}M${px(1)} ${py(1)}L${px(h[2])} ${py(clamp(h[3], LOW, HIGH))}`} />
        {e && <path className="go" d={path(e, b)} />}
        <circle className="end" cx={px(0)} cy={py(0)} r={3.5} /><circle className="end" cx={px(1)} cy={py(1)} r={3.5} />
        {dot(0, 'Start handle')}{dot(2, 'End handle')}
      </svg>
    </>
  );
};
