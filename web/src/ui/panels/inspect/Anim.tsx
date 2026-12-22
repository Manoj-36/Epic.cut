// How a clip arrives, leaves, and moves while it is there. Each choice plays itself in its tile.
import { useEffect, useRef, useState } from 'react';
import { type Clip, type ClipKind, clamp, newClip, DEFAULT_TEXT } from '../../../core/model.ts';
import { type Anim, ANIM_IN, ANIM_LOOP } from '../../../core/catalog.ts';
import { pose } from '../../../core/geometry.ts';
import { drawText, layoutText } from '../../../engine/text.ts';
import { Chips, Slider } from '../../kit.tsx';
import { player } from '../../store.ts';
import { Blur, DPR, calm, change, onTick, once, useSeen } from './shared.tsx';

type Slot = 'in' | 'out' | 'loop';
const S = 68;
let shared: HTMLCanvasElement | null = null;

const paint = (cv: HTMLCanvasElement, c: Clip, t: number) => {
  const x = cv.getContext('2d')!, D = cv.width, p = pose(c, t);
  x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, D, D);
  if (p.opacity <= 0.01) return;
  let w = D * 0.62, h = w * 0.72, pic: HTMLCanvasElement | null = null;
  if (c.kind === 'text') {
    const L = layoutText({ ...c.text!, size: D * 0.27 }, D * 1.1);
    pic = shared ??= document.createElement('canvas'); pic.width = Math.ceil(L.w + L.pad * 2); pic.height = Math.ceil(L.h + L.pad * 2);
    drawText(pic.getContext('2d')!, L, c.text!, c, p, t - c.start); w = pic.width; h = pic.height;
  }
  const n = p.glitch > 0.03 ? 3 : p.blur > 0.03 ? 4 : 1;
  for (let i = 0; i < n; i++) {
    const off = n === 3 ? [-1, 1, 0][i] * p.glitch * D * 0.08 : n === 4 ? (i - 1.5) * p.blur * D * 0.06 : 0;
    x.save();
    x.globalAlpha = p.opacity / (n === 4 ? 2.2 : i < n - 1 ? 2 : 1);
    x.translate(p.cx * D + off, p.cy * D + (n === 4 ? off * 0.4 : 0)); x.rotate((p.rot * Math.PI) / 180); x.scale(p.sx, p.sy);
    const [l, tt, r, b] = p.reveal;
    x.beginPath(); x.rect(-w / 2 + l * w, -h / 2 + tt * h, (r - l) * w, (b - tt) * h); x.clip();
    if (pic) x.drawImage(pic, -w / 2, -h / 2);
    else {
      x.beginPath(); x.roundRect(-w / 2, -h / 2, w, h, D * 0.05); x.clip();
      x.fillStyle = '#d9dde3'; x.fillRect(-w / 2, -h / 2, w, h);
      x.fillStyle = '#ff6a4d'; x.beginPath(); x.arc(w * 0.2, -h * 0.16, h * 0.15, 0, 7); x.fill();
      x.fillStyle = '#6d747e'; x.beginPath(); x.moveTo(-w / 2, h / 2); x.lineTo(-w * 0.14, -h * 0.1); x.lineTo(w * 0.16, h / 2); x.fill();
      x.fillStyle = '#3b4149'; x.beginPath(); x.moveTo(-w * 0.1, h / 2); x.lineTo(w * 0.22, h * 0.06); x.lineTo(w / 2, h * 0.36); x.lineTo(w / 2, h / 2); x.fill();
    }
    x.restore();
  }
};

const AnimTile = ({ a, slot, kind, on, onClick }: { a: Anim | null; slot: Slot; kind: ClipKind; on: boolean; onClick: () => void }) => {
  const stop = useRef<(() => void) | null>(null), born = useRef(0);
  const r = useSeen((seen) => {
    stop.current?.(); stop.current = null;
    if (!seen || !r.current) return;
    const text = kind === 'text', two = a && ['words', 'karaoke', 'wordpop'].includes(a.id);
    const c = newClip(text ? 'text' : 'image', { dur: slot === 'loop' ? 3 : 1.7, animInDur: 0.8, animOutDur: 0.8, animIn: slot === 'in' ? (a?.id ?? '') : '', animOut: slot === 'out' ? (a?.id ?? '') : '', animLoop: slot === 'loop' ? (a?.id ?? '') : '' });
    if (text) c.text = { ...DEFAULT_TEXT, text: two ? 'Go big' : 'Text', shadow: 0, weight: 800 };
    const show = (t: number) => { if (r.current) paint(r.current, c, t); };
    if (!a) { show(1); return; }
    if (calm()) { show(slot === 'in' ? 0.3 : slot === 'out' ? 1.4 : 0.4); return; }
    born.current = performance.now() / 1000; show(slot === 'in' ? 0.79 : 0.2);
    stop.current = onTick((t) => show((t - born.current) % (slot === 'loop' ? 3 : 1.9)));
  });
  useEffect(() => () => stop.current?.(), []);
  return <button type="button" className={`tile${on ? ' on' : ''}`} aria-pressed={on} onClick={onClick}><span className="tile-pic"><canvas ref={r} width={S * DPR()} height={S * DPR()} aria-hidden="true" /></span><span className="tile-name">{a?.name ?? 'None'}</span></button>;
};

export const Animate = ({ c }: { c: Clip }) => {
  const [slot, setSlot] = useState<Slot>('in');
  const isText = c.kind === 'text', list = (slot === 'loop' ? ANIM_LOOP : ANIM_IN).filter((a) => isText || !a.text);
  const cur = slot === 'in' ? c.animIn : slot === 'out' ? c.animOut : c.animLoop;
  const max = clamp(c.dur, 0.1, 5);
  const pick = (id: string) => {
    once((q) => { if (slot === 'in') q.animIn = id; else if (slot === 'out') q.animOut = id; else q.animLoop = id; });
    // Play the part that just changed.
    if (id) { const at = slot === 'out' ? Math.max(c.start, c.start + c.dur - c.animOutDur - 0.3) : c.start; setTimeout(() => player.play(at), 60); }
  };
  const ordered = isText ? [...list.filter((a) => a.text), ...list.filter((a) => !a.text)] : list;
  return (
    <>
      <div className="px-stick"><Chips items={[{ id: 'in', name: `In${c.animIn ? ' ·' : ''}` }, { id: 'out', name: `Out${c.animOut ? ' ·' : ''}` }, { id: 'loop', name: `Loop${c.animLoop ? ' ·' : ''}` }]} value={slot} onChange={(v) => setSlot(v as Slot)} /></div>
      {cur && slot !== 'loop' && <Slider label="Length" value={slot === 'in' ? c.animInDur : c.animOutDur} min={0.1} max={max} step={0.05} reset={0.5} fmt={(v) => `${v.toFixed(2)} s`} parse={parseFloat} onChange={(v) => change((q) => { if (slot === 'in') q.animInDur = v; else q.animOutDur = v; }, 'animdur')} />}
      <div className="grid px-anims" key={`${slot}${isText}`}>
        <AnimTile a={null} slot={slot} kind={c.kind} on={!cur} onClick={() => pick('')} />
        {ordered.map((a) => <AnimTile key={a.id} a={a} slot={slot} kind={c.kind} on={cur === a.id} onClick={() => pick(a.id)} />)}
      </div>
      <Blur c={c} />
    </>
  );
};
