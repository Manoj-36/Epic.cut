// Everything about the keys of a clip: a lane for each thing that moves, the shape of each movement, and motion blur.
import { useEffect, useRef, useState } from 'react';
import { type Clip, type KfProp, KF_PROPS, PROPS, clamp, clipEnd, hasProp, keyed } from '../../../core/model.ts';
import { EASES } from '../../../core/ease.ts';
import * as K from '../../../core/keys.ts';
import { Btn, Chips, Section, Toggle } from '../../kit.tsx';
import { tick, usePhone } from '../../phone.ts';
import { player, useStore } from '../../store.ts';
import { useHead } from '../../stage/ticker.ts';
import { toggleKey } from '../../timeline/actions.ts';
import { C } from '../../timeline/paint.ts';
import { type KeyDrag, addKey, allOf, chooseKeys, chosenOf, clearKeys, copyChosen, deleteChosen, dragKeys, dropKeys, grabKeys, jumpKey, keySel, leading, pasteChosen, setKeySel, shapeKeys, useKeySel } from '../../keysel.ts';
import { Ease } from './Ease.tsx';
import { WHAT, hex } from './props.ts';
import { Blur, Hint, KeySlider, KeySwatch, secs, useLocal } from './shared.tsx';
import './keys.css';

const PAD = 14, named = (p: KfProp, v: number) => (PROPS[p].colour ? hex(v) : (WHAT[p].fmt ?? ((x) => String(Math.round(x * 100))))(v));
type Grip = { m: 'press'; x: number; y: number; row: number; hit: number | null; add: boolean } | { m: 'keys'; x: number; d: KeyDrag } | { m: 'scrub' } | { m: 'box'; x: number; y: number; keep: K.Pick[] };

/** One row for all keys together and one for each thing that moves. The whole clip fits the width; `zoom` shows the part round the playhead larger. */
const Lanes = ({ c, props, high, zoom, said }: { c: Clip; props: KfProp[]; high: number; zoom: number; said: string }) => {
  const cv = useRef<HTMLCanvasElement>(null), head = useRef<HTMLElement>(null), g = useRef<Grip | null>(null), end = useRef({ x: 0, y: 0 }), [w, setW] = useState(0), l = useLocal(c), sel = useKeySel(), win = useRef<[number, number]>([0, 1]);
  const rows: (KfProp | '')[] = ['', ...props], h = rows.length * high, len = c.dur / zoom;
  if (!g.current) { const a = clamp(l - len / 2, 0, c.dur - len); win.current = [a, len]; } // the view rests while a finger is on it
  const X = (t: number) => PAD + ((t - win.current[0]) / win.current[1]) * (w - PAD * 2), T = (x: number) => win.current[0] + ((x - PAD) / (w - PAD * 2)) * win.current[1];
  const now = useRef({ c, rows, X }); now.current = { c, rows, X };
  const draw = () => {
    const x = cv.current?.getContext('2d'); if (!x || !w) return;
    const d = Math.min(2, devicePixelRatio || 1), W = Math.round(w * d), H = Math.round(h * d), { c } = now.current; if (cv.current!.width !== W || cv.current!.height !== H) { cv.current!.width = W; cv.current!.height = H; }
    x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, w, h);
    const picks = chosenOf(c), on = (p: KfProp | '', t: number) => picks.some((q) => (!p || q.prop === p) && Math.abs(q.t - t) < K.NEAR);
    rows.forEach((p, i) => {
      const y = i * high, cy = y + high / 2, ts = K.keyTimes(c, p || undefined);
      x.fillStyle = sel.lane && sel.lane === p ? 'rgba(255,255,255,.07)' : i ? 'rgba(255,255,255,.028)' : 'rgba(255,255,255,.06)'; x.fillRect(0, y, w, high - 2);
      if (ts.length > 1) { x.strokeStyle = 'rgba(255,255,255,.22)'; x.lineWidth = 2; x.beginPath(); x.moveTo(X(ts[0]), cy - 1); x.lineTo(X(ts[ts.length - 1]), cy - 1); x.stroke(); }
      for (const t of ts) { const q = X(t); if (q < -8 || q > w + 8) continue; const hot = on(p, t), r = i ? 6 : 6.5; x.beginPath(); x.moveTo(q, cy - 1 - r); x.lineTo(q + r, cy - 1); x.lineTo(q, cy - 1 + r); x.lineTo(q - r, cy - 1); x.closePath(); x.fillStyle = hot ? C.hot : '#e6e9ed'; x.strokeStyle = hot ? '#fff' : 'rgba(0,0,0,.65)'; x.lineWidth = 1.5; x.fill(); x.stroke(); }
    });
    const b = g.current; if (b?.m === 'box') { x.fillStyle = 'rgba(255,106,77,.14)'; x.strokeStyle = C.hot; x.lineWidth = 1; x.beginPath(); x.rect(Math.min(b.x, end.current.x), Math.min(b.y, end.current.y), Math.abs(end.current.x - b.x), Math.abs(end.current.y - b.y)); x.fill(); x.stroke(); }
  };
  useEffect(draw);
  useEffect(() => { const o = new ResizeObserver(([e]) => setW(e.contentRect.width)); o.observe(cv.current!); return () => o.disconnect(); }, []);
  useHead((t) => { const n = now.current, q = n.X(t - n.c.start); if (head.current) head.current.style.transform = `translateX(${clamp(q, 0, w)}px)`; }, [w, zoom, c.id]);

  const at = (e: { clientX: number; clientY: number }) => { const r = cv.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const seek = (x: number) => { const fps = 30; player.seek(c.start + clamp(Math.round(T(x) * fps * 4) / (fps * 4), 0, Math.max(0, c.dur - 0.001))); };
  const down = (e: React.PointerEvent) => {
    if (g.current || e.button) return;
    const { x, y } = at(e), row = clamp(Math.floor(y / high), 0, rows.length - 1), reach = e.pointerType === 'mouse' ? 9 : 20; let hit: number | null = null, best = reach;
    for (const t of K.keyTimes(c, rows[row] || undefined)) { const d = Math.abs(X(t) - x); if (d < best) { best = d; hit = t; } }
    cv.current!.setPointerCapture(e.pointerId); g.current = { m: 'press', x, y, row, hit, add: sel.several || e.shiftKey || e.ctrlKey || e.metaKey };
  };
  const move = (e: React.PointerEvent) => {
    const s = g.current; if (!s) return; const { x, y } = at(e); end.current = { x, y };
    if (s.m === 'press') {
      if (Math.hypot(x - s.x, y - s.y) < 5) return;
      if (s.hit !== null) {
        const mine = K.picksAt(c, s.hit, rows[s.row] || undefined), was = chosenOf(c); if (!mine.every((q) => was.some((r) => r.prop === q.prop && Math.abs(r.t - q.t) < K.NEAR))) chooseKeys(c, mine, s.add);
        const d = grabKeys(c, s.hit); g.current = d ? { m: 'keys', x: s.x, d } : null; if (d) tick();
      } else if (s.add) g.current = { m: 'box', x: s.x, y: s.y, keep: chosenOf(c) };
      else { g.current = { m: 'scrub' }; if (player.playing) player.pause(); }
    }
    const n = g.current;
    if (n?.m === 'keys') { const was = n.d.snap; dragKeys(n.d, ((x - n.x) / (w - PAD * 2)) * win.current[1], (7 / (w - PAD * 2)) * win.current[1]); if (n.d.snap !== null && n.d.snap !== was) tick(); } else if (n?.m === 'scrub') seek(x);
    else if (n?.m === 'box') {
      const a = T(Math.min(x, n.x)), b = T(Math.max(x, n.x)), y0 = Math.min(y, n.y), y1 = Math.max(y, n.y), took = rows.flatMap((p, i) => ((i + 1) * high > y0 && i * high < y1 ? K.allPicks(c, p || undefined).filter((q) => q.t >= a && q.t <= b) : []));
      setKeySel({ clip: c.id, picks: [...n.keep, ...took.filter((q, i) => !n.keep.some((r) => r.prop === q.prop && r.t === q.t) && took.findIndex((r) => r.prop === q.prop && r.t === q.t) === i)] });
    }
  };
  const up = (e: React.PointerEvent) => {
    const s = g.current; g.current = null; if (!s) return;
    if (s.m === 'press') { if (s.hit !== null) { tick(); chooseKeys(c, K.picksAt(c, s.hit, rows[s.row] || undefined), s.add); if (!s.add) player.seek(c.start + s.hit); } else { if (!s.add) clearKeys(); seek(at(e).x); } } else if (s.m === 'keys') dropKeys(s.d);
    draw();
  };
  const cancel = () => { const s = g.current; g.current = null; if (s?.m === 'keys') dropKeys(s.d, false); draw(); };
  return (
    <div className="kf-lanes">
      <div className="kf-names">{rows.map((p) => <button type="button" key={p} style={{ height: high }} className={sel.lane === p ? 'on' : ''} aria-pressed={sel.lane === p} onClick={() => setKeySel({ lane: p, clip: c.id, picks: [] })}><b>{p ? WHAT[p].name : 'All together'}</b>{!p && <small>{said}</small>}{p && <small>{PROPS[p].colour && <i style={{ background: hex(keyed(c, p, l)) }} />}{named(p, keyed(c, p, l))}</small>}</button>)}</div>
      <div className="kf-track" style={{ height: h, touchAction: sel.several ? 'none' : 'pan-y' }}><canvas ref={cv} aria-label="Keys along the clip. Tap one to go to it, drag to move it." role="img" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel} /><em ref={head} /></div>
    </div>
  );
};

const PARTS = [{ id: 'keys', name: 'Keys' }, { id: 'shape', name: 'Movement' }, { id: 'blur', name: 'Motion blur' }];
let part0 = 'keys';
export const showPart = (id: string) => { part0 = id; };
export const Keys = ({ c }: { c: Clip }) => {
  const phone = usePhone(), sel = useKeySel(), l = useLocal(c), [part, setPart] = useState(part0), [zoom, setZoom] = useState(1), props = K.movingProps(c), at = player.now(), inside = at > c.start - 0.01 && at < clipEnd(c) + 0.01, many = useStore((s) => s.sel.length > 1);
  const lane = sel.lane && hasProp(c, sel.lane) ? sel.lane : '', ts = K.keyTimes(c, lane || undefined), here = ts.findIndex((t) => Math.abs(t - l) < K.NEAR), picks = chosenOf(c), prev = ts.some((t) => t < l - K.NEAR), next = ts.some((t) => t > l + K.NEAR);
  useEffect(() => { if (sel.lane !== lane) setKeySel({ lane }); }, [sel.lane, lane]);
  useEffect(() => () => { if (keySel().several) setKeySel({ several: false }); }, []);
  const lead = leading(c, l, lane), ks = lead.map((q) => K.keyOf(c, q.prop, q.t)!), one = ks.length > 0 && ks.every((k) => k.e === ks[0].e && k.b?.join() === ks[0].b?.join()) ? ks[0] : null;
  const left = KF_PROPS.filter((p) => hasProp(c, p) && !c.kf[p]?.length), show = (id: string) => !phone || part === id, move = c.kind !== 'audio' && c.kind !== 'fx';
  const said = picks.length ? `${picks.length} chosen` : ts.length ? (here >= 0 ? `Key ${here + 1} of ${ts.length}` : `${ts.length} ${ts.length > 1 ? 'keys' : 'key'}`) : 'No keys yet';
  const put = () => { tick(); if (!lane) return toggleKey(); if (here >= 0) { chooseKeys(c, K.picksAt(c, ts[here], lane)); deleteChosen(c); } else addKey(c, lane); };
  return (
    <>
      <div className={`kf-bar${phone ? '' : ' px-stick'}`}>
        <Btn icon="back" title="Previous key" disabled={!prev} onClick={() => jumpKey(-1)} />
        <Btn icon={here >= 0 ? 'key' : 'keyAdd'} title={here >= 0 ? 'Remove the key here' : 'Add a key here'} on={here >= 0} disabled={!inside || many} onClick={put} />
        <Btn icon="next" title="Next key" disabled={!next} onClick={() => jumpKey(1)} />
        <span className="px-cut px-num" role="status">{phone && said}</span>
        <Btn icon="copy" title="Copy the chosen keys" disabled={!picks.length} onClick={() => copyChosen(c)} />
        <Btn icon="replace" title="Paste keys at the playhead" disabled={!sel.copied} onClick={pasteChosen} />
        <Btn icon="trash" title="Delete the chosen keys" disabled={!picks.length} onClick={() => deleteChosen(c)} />
      </div>
      {phone && <div className="px-line"><Chips items={PARTS.slice(0, move ? 3 : 2)} value={part} onChange={(v) => { part0 = v; setPart(v); }} /></div>}
      {show('keys') && <>
        {props.length > 0 ? <Lanes c={c} props={props} high={phone ? 40 : 32} zoom={zoom} said={said} /> : <Hint>Put the playhead where a movement should start and add a key. Go to where it should end and change the size, place or anything else: the clip moves in between.</Hint>}
        {props.length > 0 && <div className="kf-acts"><Btn small on={sel.several} onClick={() => setKeySel({ several: !sel.several })}>Choose several</Btn><Btn small onClick={() => chooseKeys(c, allOf(c, lane))}>Choose all</Btn><Btn small icon="zoomIn" onClick={() => setZoom(zoom >= 16 ? 1 : zoom * 4)}>{zoom > 1 ? `${zoom}x` : 'Closer'}</Btn></div>}
        {lane && (PROPS[lane].colour ? <KeySwatch c={c} prop={lane} label={WHAT[lane].name} /> : <KeySlider c={c} prop={lane} label={WHAT[lane].name} {...WHAT[lane]} />)}
        {left.length > 0 && <label className="kf-more"><span>Add a lane for</span><select value="" disabled={!inside || many} onChange={(e) => { const p = e.target.value as KfProp; if (!p) return; addKey(c, p); setKeySel({ lane: p }); }}><option value="">Choose</option>{left.map((p) => <option key={p} value={p}>{WHAT[p].name}</option>)}</select></label>}
        <Toggle label="Set keys by themselves" hint="Every change of a value adds a key at the playhead." value={sel.auto} onChange={(v) => setKeySel({ auto: v })} />
      </>}
      {show('shape') && <Section title={phone ? undefined : 'Movement'}>
        {ks.length > 0 ? <>
          <Ease e={one ? one.e : null} b={one?.b} onChange={(e, b, merge) => { shapeKeys(c, lead, e, b, merge); }} />
          <div className="kf-say"><span>{picks.length ? `After ${picks.length > 1 ? `the ${picks.length} chosen keys` : 'the chosen key'}` : `After the key at ${secs(Math.max(0, ks[0].t))}`}, <b>{one ? EASES.find((q) => q.id === one.e)!.name : 'mixed'}</b></span><Btn small disabled={!one || !props.length} onClick={() => { shapeKeys(c, allOf(c, lane), one!.e, one!.b); tick(); }}>{lane ? 'Use on this lane' : 'Use on all'}</Btn></div>
        </> : <Hint>{props.length ? 'Nothing moves after this point. Go back between two keys, or choose a key.' : 'Add two keys first. Then this shows how the clip gets from one to the other.'}</Hint>}
      </Section>}
      {show('blur') && move && <Section title={phone ? undefined : 'Motion blur'}><Blur c={c} /></Section>}
    </>
  );
};
