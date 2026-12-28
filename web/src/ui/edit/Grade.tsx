// Finer colour: curves, single colours and colour tables from files. Shown inside the Adjust tab.
import { useRef, useState } from 'react';
import { type Clip, type CurveId, type Grade, type WheelId, clamp } from '../../core/model.ts';
import { HUES, curveValues, hasCurves, hasHsl, hasWheels, tidy } from '../../core/grade.ts';
import { Btn, Chips, Slider } from '../kit.tsx';
import { addExtra, hold, player, settle, useStore } from '../store.ts';
import { tick } from '../phone.ts';
import { Hint, change, once } from '../panels/inspect/shared.tsx';
import { FilePick } from '../panels/inspect/FilePick.tsx';
import './edit.css';

const seen = (c: Clip) => c.kind !== 'audio';
const write = (f: (g: Grade) => void) => (c: Clip) => { const g = structuredClone(c.grade ?? {}); f(g); const t = tidy(g); if (t) c.grade = t; else delete c.grade; };

// ---------- curves ----------
type Pts = [number, number][];
const LINE: Pts = [[0, 0], [1, 1]];
const CH: { id: CurveId; name: string; color: string }[] = [{ id: 'm', name: 'All', color: '#f2f2f2' }, { id: 'r', name: 'Red', color: '#ff6b6b' }, { id: 'g', name: 'Green', color: '#5fd38a' }, { id: 'b', name: 'Blue', color: '#6b9bff' }];
const SHAPES: { name: string; pts: Pts }[] = [
  { name: 'Soft contrast', pts: [[0, 0], [0.25, 0.2], [0.75, 0.8], [1, 1]] }, { name: 'Strong', pts: [[0, 0], [0.25, 0.14], [0.75, 0.86], [1, 1]] },
  { name: 'Lifted', pts: [[0, 0.1], [0.3, 0.3], [1, 0.97]] }, { name: 'Brighter', pts: [[0, 0], [0.45, 0.58], [1, 1]] }, { name: 'Darker', pts: [[0, 0], [0.55, 0.43], [1, 1]] },
];
const S = 240, Y = (v: number) => (1 - v) * S;
const path = (pts: Pts) => { const v = curveValues(pts, 61); let d = ''; for (let i = 0; i < 61; i++) d += `${i ? 'L' : 'M'}${((i / 60) * S).toFixed(1)} ${Y(v[i]).toFixed(1)}`; return d; };

export const Curves = ({ c }: { c: Clip }) => {
  const [ch, setCh] = useState<CurveId>('m'), [at, setAt] = useState(-1), box = useRef<SVGSVGElement>(null), drag = useRef(-1);
  const all = c.grade?.curves ?? {}, pts = all[ch] ?? LINE, tint = CH.find((x) => x.id === ch)!.color, on = at < pts.length ? at : -1;
  const put = (next: Pts, merge = '') => { const f = write((g) => { g.curves = { ...g.curves, [ch]: next }; }); if (merge) change(f, merge, seen); else once(f, seen); };
  const spot = (e: React.PointerEvent) => { const r = box.current!.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height] as [number, number]; };
  const place = (list: Pts, i: number, x: number, y: number): Pts => { const lo = i ? list[i - 1][0] + 0.02 : 0, hi = i < list.length - 1 ? list[i + 1][0] - 0.02 : 1; return list.map((p, j) => (j === i ? [clamp(x, lo, hi), clamp(y, 0, 1)] : p)); };
  const down = (e: React.PointerEvent) => {
    e.preventDefault(); const [x, y] = spot(e); box.current!.setPointerCapture(e.pointerId);
    const near = pts.reduce((b, p, i) => { const d = Math.hypot(p[0] - x, p[1] - y); return d < b[1] ? [i, d] : b; }, [-1, e.pointerType === 'touch' ? 0.11 : 0.06]);
    hold();
    if (near[0] >= 0) { drag.current = near[0]; setAt(near[0]); return; }
    if (pts.length >= 12) return;
    let i = pts.findIndex((p) => p[0] > x); if (i < 0) i = pts.length;
    const next = [...pts.slice(0, i), [x, y] as [number, number], ...pts.slice(i)] as Pts; tick();
    drag.current = i; setAt(i); put(place(next, i, x, y), `curve${ch}`);
  };
  const move = (e: React.PointerEvent) => { if (drag.current < 0) return; const [x, y] = spot(e); put(place(pts, drag.current, x, y), `curve${ch}`); };
  const up = () => { drag.current = -1; settle(); };
  const drop = (i: number) => { if (i > 0 && i < pts.length - 1) { put(pts.filter((_, j) => j !== i)); setAt(-1); } };
  const key = (e: React.KeyboardEvent, i: number) => {
    const s = e.shiftKey ? 0.05 : 0.01, d = ({ ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, s], ArrowDown: [0, -s] } as Record<string, [number, number]>)[e.key];
    if (d) put(place(pts, i, pts[i][0] + d[0], pts[i][1] + d[1]), `curve${ch}`); else if (e.key === 'Delete' || e.key === 'Backspace') drop(i); else return;
    e.preventDefault(); e.stopPropagation();
  };
  return (
    <>
      <div className="ed-cv">
      <div className="ed-ch" role="group" aria-label="Which colour">{CH.map((x) => <button type="button" key={x.id} className={ch === x.id ? 'on' : ''} aria-pressed={ch === x.id} onClick={() => { setCh(x.id); setAt(-1); }}><i style={{ background: x.color }} />{x.name}{all[x.id] ? <b aria-label="changed" /> : null}</button>)}</div>
      <svg ref={box} className="ed-curve" viewBox={`0 0 ${S} ${S}`} role="group" aria-label={`${CH.find((x) => x.id === ch)!.name} curve. Tap the line to add a point.`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <path className="grid" d={[1, 2, 3].map((i) => `M${(i * S) / 4} 0V${S}M0 ${(i * S) / 4}H${S}`).join('')} /><path className="grid" d={`M0 ${S}L${S} 0`} />
        {CH.filter((x) => x.id !== ch && all[x.id]).map((x) => <path key={x.id} d={path(all[x.id]!)} stroke={x.color} opacity={0.35} />)}
        <path className="line" d={path(pts)} stroke={tint} />
        {pts.map(([x, y], i) => <g key={i} tabIndex={0} role="slider" aria-label={`Point ${i + 1} of ${pts.length}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(y * 100)} aria-valuetext={`from ${Math.round(x * 100)} to ${Math.round(y * 100)}`} onKeyDown={(e) => key(e, i)} onFocus={() => setAt(i)}><circle cx={x * S} cy={Y(y)} r={7.5} fill={i === on ? tint : '#141619'} stroke={tint} /></g>)}
      </svg>
      </div>
      <div className="px-line"><Btn small disabled={on <= 0 || on >= pts.length - 1} onClick={() => drop(on)}>Remove point</Btn><span className="grow" /><Btn small disabled={!all[ch]} onClick={() => { put(LINE); setAt(-1); }}>Reset this</Btn><Btn small disabled={!hasCurves(c.grade)} onClick={() => { once(write((g) => { delete g.curves; }), seen); setAt(-1); }}>Reset all</Btn></div>
      <div className="px-wrap"><div className="chips">{SHAPES.map((s) => <button type="button" key={s.name} onClick={() => { put(structuredClone(s.pts)); setAt(-1); }}>{s.name}</button>)}</div></div>
    </>
  );
};

// ---------- colour wheels ----------
const WHEELS: { id: WheelId; name: string }[] = [{ id: 'lo', name: 'Shadows' }, { id: 'mid', name: 'Midtones' }, { id: 'hi', name: 'Highlights' }];
let lastWheel: WheelId = 'mid';
export const Wheels = ({ c }: { c: Clip }) => {
  const [on, setOn] = useState(lastWheel), all = c.grade?.wheels ?? {}, now = all[on] ?? [0, 0, 0], name = WHEELS.find((w) => w.id === on)!.name;
  const pick = (id: WheelId) => { lastWheel = id; setOn(id); };
  const put = (id: WheelId, v: [number, number, number]) => change(write((g) => { const far = Math.hypot(v[0], v[1]), k = far > 1 ? 1 / far : far < 0.04 ? 0 : 1; g.wheels = { ...g.wheels, [id]: [v[0] * k, v[1] * k, Math.abs(v[2]) < 0.015 ? 0 : v[2]] }; }), `wheel${id}`, seen);
  const spot = (e: React.PointerEvent, id: WheelId) => { const r = e.currentTarget.getBoundingClientRect(); put(id, [((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1, all[id]?.[2] ?? 0]); };
  const key = (e: React.KeyboardEvent, id: WheelId) => {
    const s = e.shiftKey ? 0.2 : 0.05, d = ({ ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] } as Record<string, [number, number]>)[e.key], v = all[id] ?? [0, 0, 0];
    if (!d) return;
    put(id, [v[0] + d[0], v[1] + d[1], v[2]]); e.preventDefault(); e.stopPropagation();
  };
  return (
    <>
      <div className="ed-wheels">{WHEELS.map((w) => { const v = all[w.id] ?? [0, 0, 0]; return (
        <div key={w.id} className={on === w.id ? 'on' : ''}>
          <div className="ed-wheel" tabIndex={0} role="slider" aria-label={`${w.name}: colour`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(Math.hypot(v[0], v[1]) * 100)} aria-valuetext={v[0] || v[1] ? `${Math.round(Math.hypot(v[0], v[1]) * 100)} percent towards ${HUES.reduce((b, h) => { const d = (x: number) => Math.abs(((x - (Math.atan2(v[1], v[0]) * 180) / Math.PI + 900) % 360) - 180); return d(h.at) < d(b.at) ? h : b; }).name.toLowerCase()}` : 'no change'}
            onFocus={() => pick(w.id)} onKeyDown={(e) => key(e, w.id)} onDoubleClick={() => put(w.id, [0, 0, v[2]])}
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); pick(w.id); hold(); }} onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) spot(e, w.id); }} onPointerUp={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) settle(); }} onPointerCancel={settle}>
            <i style={{ left: `${50 + v[0] * 50}%`, top: `${50 + v[1] * 50}%` }} />
          </div>
          <button type="button" aria-pressed={on === w.id} onClick={() => pick(w.id)}>{w.name}{v.some(Boolean) ? <b aria-label="changed" /> : null}</button>
        </div>); })}</div>
      <Slider label={`${name}: brightness`} value={now[2]} min={-1} max={1} reset={0} onChange={(v) => put(on, [now[0], now[1], v])} />
      <div className="px-line"><Btn small disabled={!now.some(Boolean)} onClick={() => once(write((g) => { if (g.wheels) delete g.wheels[on]; }), seen)}>Reset {name.toLowerCase()}</Btn><span className="grow" /><Btn small disabled={!hasWheels(c.grade)} onClick={() => once(write((g) => { delete g.wheels; }), seen)}>Reset all</Btn></div>
      <Hint>Drag from the middle towards a colour. The further out, the stronger.</Hint>
    </>
  );
};

// ---------- single colours ----------
let lastHue = 0;
export const Colours = ({ c }: { c: Clip }) => {
  const [i, setI] = useState(lastHue), rows = c.grade?.hsl, row = rows?.[i] ?? [0, 0, 0], h = HUES[i];
  const put = (k: 0 | 1 | 2, v: number) => change(write((g) => { const r = g.hsl ?? HUES.map((): [number, number, number] => [0, 0, 0]); r[i][k] = Math.abs(v) < 0.015 ? 0 : v; g.hsl = r; }), `hsl${i}${k}`, seen);
  return (
    <>
      <div className="ed-hues" role="group" aria-label="Which colour">{HUES.map((x, j) => <button type="button" key={x.id} className={j === i ? 'on' : ''} aria-pressed={j === i} aria-label={`${x.name}${rows?.[j].some(Boolean) ? ', changed' : ''}`} title={x.name} onClick={() => { lastHue = j; setI(j); }}><i style={{ background: x.dot }} />{rows?.[j].some(Boolean) && <b />}</button>)}</div>
      <Slider label={`${h.name}: hue`} value={row[0]} min={-1} max={1} reset={0} onChange={(v) => put(0, v)} />
      <Slider label={`${h.name}: saturation`} value={row[1]} min={-1} max={1} reset={0} onChange={(v) => put(1, v)} />
      <Slider label={`${h.name}: brightness`} value={row[2]} min={-1} max={1} reset={0} onChange={(v) => put(2, v)} />
      <div className="px-line"><Btn small disabled={!row.some(Boolean)} onClick={() => once(write((g) => { if (g.hsl) g.hsl[i] = [0, 0, 0]; }), seen)}>Reset {h.name.toLowerCase()}</Btn><span className="grow" /><Btn small disabled={!hasHsl(c.grade)} onClick={() => once(write((g) => { delete g.hsl; }), seen)}>Reset all</Btn></div>
    </>
  );
};

// ---------- colour tables ----------
export const Tables = ({ c }: { c: Clip }) => {
  const files = useStore((s) => s.project.files), list = files.filter((x) => x.kind === 'lut'), now = c.grade?.lut, [busy, setBusy] = useState(false);
  const use = (id: string) => once(write((g) => { if (id) g.lut = { id, amount: g.lut?.amount ?? 1 }; else delete g.lut; }), seen);
  const bring = async (fs: File[]) => { setBusy(true); let last = ''; for (const f of fs) { const x = await addExtra('lut', f); if (x) last = x.id; } setBusy(false); if (last) use(last); };
  return (
    <>
      <div className="px-line"><FilePick icon="plus" accept=".cube,.CUBE,application/octet-stream,text/plain" multiple onFiles={(f) => void bring(f)}>{busy ? 'Reading' : 'Add a .cube file'}</FilePick></div>
      {list.length > 0 && <div className="ed-list" role="radiogroup" aria-label="Colour table">
        {[{ id: '', name: 'None' }, ...list].map((x) => <button type="button" key={x.id} role="radio" aria-checked={(now?.id ?? '') === x.id} className={(now?.id ?? '') === x.id ? 'on' : ''} onClick={() => use(x.id)}><span>{x.name}</span>{x.id && !player.blobs.has(x.id) ? <small>file missing</small> : null}</button>)}
      </div>}
      {now && <Slider label="Strength" value={now.amount} min={0} max={1} reset={1} onChange={(v) => change(write((g) => { if (g.lut) g.lut.amount = v; }), 'lut', seen)} />}
      <Hint>A colour table (LUT) is a look made in another program. The file stays on this device.</Hint>
    </>
  );
};

export type GradeTab = 'basic' | 'colours' | 'curves' | 'wheels' | 'table' | 'presets';
export const GRADE_TABS: { id: GradeTab; name: string }[] = [{ id: 'basic', name: 'Basic' }, { id: 'colours', name: 'HSL' }, { id: 'curves', name: 'Curves' }, { id: 'wheels', name: 'Color wheel' }, { id: 'table', name: 'LUT' }, { id: 'presets', name: 'Presets' }];
export const GradeTabs = ({ value, onChange }: { value: GradeTab; onChange: (t: GradeTab) => void }) => <Chips items={GRADE_TABS} value={value} onChange={onChange} />;
