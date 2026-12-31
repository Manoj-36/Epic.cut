// The Follow panel. On a video: point at a face, a body or an object, let it be followed once through the clip, then
// use that for as many things as wanted. On a text, sticker, picture or patch: make it follow what is in the video under it.
// Everything it makes is ordinary keys and layers, changed and undone like any other.
import { useEffect, useState } from 'react';
import { holdMiddle } from './hold.ts';
import { type Clip, type Project, assetOf, clamp, clipEnd, findClip, newClip, twin } from '../../core/model.ts';
import { DEFAULT_TEXT } from '../../core/model.ts';
import { byHand, type Follow, type How, type Patch, type Path, type What, attach, attachMask, attachRegion, everyone, gaps, keepMiddle, patch, pathOf, placeFrom, rowsOf } from '../../core/follow.ts';
import { fitted } from '../../core/geometry.ts';
import * as ops from '../../core/ops.ts';
import { Btn, Chips, Section, Slider, Toggle } from '../kit.tsx';
import { edit, editClip, get, player, select, set, settle, toast, useStore, useTime } from '../store.ts';
import { AssetPic } from '../panels/inspect/AssetPic.tsx';
import { Hint, KeyBar, openTab, secs } from '../panels/inspect/shared.tsx';
import { type Result, canFollow, clipNow, covers, fileTime, follow, guessOf, lookHere, markAgain, onTimeline, otherHand, pathFor, put, resultOf, sideOf, startMarking, stopMarking, trackState, under, useTrack } from './track.ts';
import './track.css';

const WHAT: { id: What; name: string; icon: string }[] = [{ id: 'face', name: 'Face', icon: 'face' }, { id: 'body', name: 'Body', icon: 'body' }, { id: 'hands', name: 'Hands', icon: 'hand' }, { id: 'object', name: 'Object', icon: 'object' }, { id: 'point', name: 'Custom point', icon: 'follow' }];
const PARTS: Record<What, { id: string; name: string }[]> = {
  face: [{ id: 'face', name: 'Whole face' }, { id: 'eyes', name: 'Eyes' }, { id: 'forehead', name: 'Forehead' }, { id: 'mouth', name: 'Mouth' }],
  body: [{ id: 'body', name: 'Whole body' }, { id: 'head', name: 'Head' }, { id: 'left', name: 'Left hand' }, { id: 'right', name: 'Right hand' }],
  hands: [{ id: 'hand', name: 'Whole hand' }, { id: 'pinch', name: 'Between two fingers' }, { id: 'thumb', name: 'Thumb' }, { id: 'index', name: 'First finger' }, { id: 'middle', name: 'Middle finger' }, { id: 'ring', name: 'Ring finger' }, { id: 'little', name: 'Little finger' }], object: [{ id: 'object', name: 'All of it' }, { id: 'upper', name: 'Upper end' }, { id: 'lower', name: 'Lower end' }], point: [{ id: 'point', name: 'Point' }],
};
const nameOf = (c: Clip) => (c.kind === 'text' ? `"${c.text!.text.split('\n')[0].slice(0, 18)}"` : c.kind === 'sticker' ? (c.sticker!.startsWith('shape:') ? 'Shape' : `Sticker ${c.sticker}`) : assetOf(get().project, c)?.name ?? 'Picture');
/** Stickers that belong somewhere: where, how wide against that place, and how far up. */
const WEAR: [string, string, string, number, number][] = [['🕶️', 'Sunglasses', 'eyes', 1.5, 0], ['👓', 'Glasses', 'eyes', 1.5, 0], ['👑', 'Crown', 'forehead', 0.95, 0.62], ['🎩', 'Hat', 'forehead', 1.25, 0.72], ['🥸', 'Disguise', 'face', 1.25, 0.05], ['😎', 'Cool face', 'face', 1.45, 0.06], ['🐶', 'Dog', 'face', 1.55, 0.08], ['💋', 'Kiss', 'mouth', 1, 0]];

const how = (o: Partial<How> = {}): How => { const s = trackState(), what = o.what ?? s.what, all = what !== 'point' || s.pair; /* one point alone knows its place and nothing else */ return { what, part: s.part, size: all, turn: all, hide: true, ...o }; };
const live = (p: Project, id: string) => findClip(p, id)!.clip;

/** Puts something new on the place that is followed and lets it follow. */
const wear = (c: Clip, made: Clip, part: string, wide: number, up: number, o: Partial<How> = {}) => {
  const path = pathFor(c, part); if (!path) return;
  let ok = 0;
  edit((p) => {
    const v = live(p, c.id), rows = rowsOf(p, v, path, v.start, clipEnd(v)); let best = rows.find((r) => r.s); for (const r of rows) if (r.s && Math.abs(r.t - player.time) < Math.abs(best!.t - player.time)) best = r;
    if (!best?.s) return false;
    const [x, y, w, h, r] = best.s, a = assetOf(p, made), base = made.kind === 'image' && a ? fitted(made, a.width, a.height, p.width, p.height)[0] : Math.min(p.width, p.height) * 0.3, lift = (made.kind === 'image' && part === 'eyes' ? 0 : up) * (part === 'forehead' ? w : h), turn = (r * Math.PI) / 180;
    Object.assign(made, { start: v.start, dur: v.dur, x: (x + Math.sin(turn) * lift) / p.width - 0.5, y: (y - Math.cos(turn) * lift) / p.height - 0.5, rotation: o.turn === false ? 0 : r }); if (made.kind !== 'text') made.scale = (w * wide) / base;
    ops.place(p, made); ok = attach(p, made, v, path, how({ part, ...o }), best.t); return ok ? undefined : false;
  });
  settle(); if (ok) { select(made.id); toast(`Placed with ${ok} keys. Drag it on the picture to correct it anywhere.`); } else toast('It is not seen in this clip.');
};
/** What a tool is used on: the chosen person, or everybody. */
const lines = (c: Clip, part: string, all: boolean): Path[] => { const r = resultOf(c); if (!r) return []; return all ? everyone(r.found).map((k) => pathOf(r.found, k, part)) : [pathOf(r.found, r.picks, part)]; };
const putPatch = (c: Clip, kind: Patch, all: boolean, effect?: string) => {
  const st = trackState(), made: string[] = [];
  edit((p) => { for (const l of lines(c, st.part, all && kind !== 'spot')) { const v = live(p, c.id), fx = patch(p, v, l, how(), kind); if (!fx) continue; if (effect) Object.assign(fx, { effect, effectAmount: 0.8 }); if (all) { const ts = fx.kf.maskX!, a = ts[0].t, e = ts[ts.length - 1].t; ops.trim(p, fx.id, 'l', Math.max(0, a - 0.5)); ops.trim(p, fx.id, 'r', Math.min(0, e + 0.5 - v.dur)); } made.push(fx.id); } return made.length ? undefined : false; });
  settle(); if (!made.length) return toast('It is not seen in this clip.');
  select(made[0]); if (effect || kind === 'object') openTab('effect'); else toast(made.length > 1 ? `${made.length} patches placed. Play it once and check every face.` : kind === 'spot' ? 'Spotlight placed.' : 'Placed. Play it once to check that nothing shows.');
};

const Running = () => {
  const j = useTrack((s) => s.job)!;
  return <div className="tk-job" role="status"><div><span>{j.name}</span><b>{Math.round(j.at * 100)}%</b></div><i><i style={{ transform: `scaleX(${Math.max(0.02, j.at)})` }} /></i><div><small>{j.left !== null && j.left > 0.5 ? `About ${secs(Math.max(1, j.left))} left` : 'This runs on your device'}</small></div><Btn onClick={j.stop}>Stop</Btn></div>;
};

/** Choosing what to follow. `done` gets the result. */
const Point = ({ v, done, again }: { v: Clip; done: (r: Result) => void; again?: boolean }) => {
  const { what, marking, boxes, mark, pair, grip } = useTrack((s) => s), t = useTime(), on = marking === v.id, here = v.start <= t && t < clipEnd(v), guess = guessOf(v, what);
  const pick = (w: What) => { put({ what: w, part: PARTS[w][0].id, mark: null, boxes: null }); if (!byHand(w)) void lookHere(clipNow(v.id) ?? v); };
  useEffect(() => { startMarking(v); return stopMarking; }, [v.id]); // eslint-disable-line
  const go = async () => { const m = trackState().mark, c = clipNow(v.id); if (!c) return; const r = again && m ? await markAgain(c, m) : await follow(c, m ? [m] : []); if (r) done(r); };
  const n = boxes?.list.length ?? 0, many = n > 1 && !mark, ready = what === 'point' ? !!mark && (!pair || !!mark.two) : what === 'object' ? !!mark : !boxes?.looking && !many;
  return (
    <>
      {!again && <div className="tk-what"><Chips items={WHAT} value={what} onChange={pick} /></div>}
      <Hint>{!here ? 'Move the playhead over the clip.' : what === 'point' ? (pair ? (mark && !mark.two ? 'Now tap the second point, on the same thing.' : 'Tap two points on the same thing. They also tell how large it is and how it turns.') : 'Tap the exact spot to follow, or hold and drag to place it under the glass.') : what === 'object' ? 'Draw a frame around it on the picture, close to its edges. Or tap it and pull the corners.' : boxes?.looking ? 'Looking at this picture…' : n > 1 ? 'Tap the one to follow on the picture.' : n === 1 ? `Found ${what === 'face' ? 'one face' : what === 'hands' ? 'one hand' : 'one person'} here.` : `${what === 'face' ? 'No face' : what === 'hands' ? 'No hand' : 'Nobody'} found in this picture. Move the playhead to where ${what === 'body' ? 'the person' : 'it'} is seen clearly, or start anyway.`}</Hint>
      {what === 'point' && !again && <div className="px-gap"><Chips items={[{ id: 'one', name: 'One point' }, { id: 'two', name: 'Two points' }]} value={pair ? 'two' : 'one'} onChange={(k) => put({ pair: k === 'two', mark: mark && { t: mark.t, box: mark.box } })} /></div>}
      {what === 'point' && mark && grip && grip.grip < 1 && <div className="tk-plain" role="status"><p>{grip.grip < 0.45 ? 'This spot is almost one color, so it will slip.' : 'This spot has little to hold on to and may slip.'}</p>{grip.better ? <Btn small onClick={() => { const [x, y] = grip.better!, d = (mark.box[2] - mark.box[0]) / 2; put({ mark: { ...mark, box: [x - d, y - d, x + d, y + d] }, grip: null }); }}>Use the better spot beside it</Btn> : <p>Nothing better is close by. Try a corner or an edge with some pattern.</p>}</div>}
      <div className="tk-row">{on ? <Btn kind="primary" icon="follow" disabled={!ready} onClick={() => void go()}>{again ? 'Go on from here' : 'Follow through the clip'}</Btn> : <Btn icon="follow" onClick={() => startMarking(v)}>Show on the picture</Btn>}</div>
      {!again && guess !== null && guess > 2 && <Hint>Takes about {secs(guess)} on this device.</Hint>}
    </>
  );
};

/** The clip as a bar: where the thing was seen, where not, and where to have a look. */
const Course = ({ v, r }: { v: Clip; r: Result }) => {
  const t = useTime(), path = pathFor(v); if (!path) return null;
  const at = (s: number) => clamp((onTimeline(v, s) - v.start) / v.dur, 0, 1) * 100, miss = gaps(path).filter(([a, b]) => b > v.in && a < v.in + v.span && b - a > 0.12), ask = r.unsure.map((k) => r.found.t[r.found.shots[k]]).filter((s) => s >= v.in && s < v.in + v.span), weak = r.found.weak?.length ? r.found.t[r.found.weak[0]] : null;
  const go = (s: number) => player.seek(onTimeline(v, s + 0.02)), lone = byHand(r.found.what) && r.found.shots.some((i, k) => r.found.t[i] >= v.in && r.found.t[i] < v.in + v.span && !r.found.people.some((q) => q.shot === k));
  return (
    <>
      <div className="tk-bar" role="group" aria-label="Where it is seen"><i />{miss.map(([a, b]) => { const x = at(a), y = at(b); return <button type="button" key={a} style={{ left: `${Math.min(x, y)}%`, width: `${Math.abs(y - x)}%` }} aria-label={`Not seen from ${secs(onTimeline(v, a))}`} onClick={() => go(a)} />; })}{[...ask, ...(weak !== null ? [weak] : [])].map((s) => <button type="button" className="ask" key={`a${s}`} style={{ left: `${at(s)}%`, width: 8 }} aria-label={`Check at ${secs(onTimeline(v, s))}`} onClick={() => go(s)} />)}<b style={{ left: `${clamp((t - v.start) / v.dur, 0, 1) * 100}%` }} /></div>
      <Hint>{miss.length ? `Not seen ${miss.length > 1 ? `in ${miss.length} places, first` : ''} from ${secs(onTimeline(v, miss[0][0]) - v.start)} to ${secs(onTimeline(v, miss[0][1]) - v.start)}. Tap a grey part to go there.` : 'Seen all the way through.'}{lone ? ` After a cut ${r.found.what === 'point' ? 'a point' : 'an object'} has to be marked again: go there and press Mark again.` : ''}{ask.length ? <span className="tk-warn"> After a cut there are several people. Check the yellow marks and choose again if it is the wrong one.</span> : null}{weak !== null ? <span className="tk-warn"> It was hard to tell at the yellow mark. Mark it there too.</span> : null}</Hint>
    </>
  );
};

const Pictures = ({ c, done }: { c: Clip; done: () => void }) => {
  const list = useStore((s) => s.project.assets).filter((a) => a.kind === 'image'), part = useTrack((s) => s.part);
  if (!list.length) return <Hint>Add a picture to Media first, best a PNG with a see-through background. Then come back here.</Hint>;
  return <div className="grid px-gap">{list.map((a) => <button type="button" className="tile" key={a.id} onClick={() => { wear(c, newClip('image', { assetId: a.id }), part, part === 'eyes' ? 1.45 : 1.1, 0); done(); }}><span className="tile-pic"><AssetPic a={a} /></span><span className="tile-name">{a.name}</span></button>)}</div>;
};

const OnVideo = ({ c }: { c: Clip }) => {
  const { job, what, part, hide } = useTrack((s) => s); useTrack((s) => s.n);
  const [fresh, setFresh] = useState(false), [fix, setFix] = useState(false), [pics, setPics] = useState(false), [all, setAll] = useState(false), [mid, setMid] = useState({ on: false, zoom: 1, calm: 0.5 }), t = useTime();
  const r = resultOf(c), ok = !!r && covers(c), others = useStore((s) => s.project).tracks.filter((k) => k.kind !== 'main' && k.kind !== 'audio' && k.kind !== 'fx' && !k.locked).flatMap((k) => k.clips).filter((q) => q.id !== c.id && q.kind !== 'video' && t >= q.start && t < clipEnd(q));
  useEffect(() => { if (!holdMiddle.want || !ok || job) return; const path = pathFor(c); if (!path) return; holdMiddle.want = false; setMid({ on: true, zoom: 1.3, calm: 0.5 }); edit((p) => { keepMiddle(p, live(p, c.id), path, 1.3, 0.5); }); settle(); toast('The picture now moves to keep it in the middle.'); }); // eslint-disable-line
  if (job) return <Running />;
  if (hide) return <><Hint>What should be hidden? The blur then stays on it through the clip.</Hint><Point key={`h${c.id}`} v={c} done={() => { put({ hide: false }); putPatch(clipNow(c.id) ?? c, 'object', false); }} /><Btn kind="ghost" onClick={() => put({ hide: false })}>Back</Btn></>;
  if (!ok || fresh) return <><Hint>{holdMiddle.want ? 'Point at what should stay in the middle. The picture then moves with it, as if a camera followed.' : 'Make a sticker, a text or a blur stay on something that moves.'}</Hint><Point key={c.id} v={c} done={() => setFresh(false)} />{ok && <Btn kind="ghost" onClick={() => setFresh(false)}>Back</Btn>}</>;
  if (fix) return <><Hint>Move to the first picture where it is wrong, then point at the right one.</Hint><Point key="fix" v={c} again done={() => { setFix(false); toast('Corrected from here on. Use the tools below again to place things on it.'); }} /><Btn kind="ghost" onClick={() => setFix(false)}>Back</Btn></>;
  const middle = (o: typeof mid) => { setMid(o); const path = pathFor(c); if (!path) return; edit((p) => { keepMiddle(p, live(p, c.id), path, o.zoom, o.calm); }, 'middle'); };
  const several = what === 'face' && everyone(r.found).length > r.found.shots.length;
  return (
    <>
      <div className="px-line"><b>{what === 'face' ? 'Face' : what === 'body' ? 'Body' : what === 'hands' ? 'Hand' : what === 'point' ? 'Point' : 'Object'} followed</b><span className="grow" /><Btn small onClick={() => setFresh(true)}>Follow another</Btn></div>
      <Course v={c} r={r} />
      <div className="tk-row"><Btn small icon="edit" onClick={() => setFix(true)}>Wrong or lost? Mark again</Btn></div>
      {what === 'hands' && new Set(r.found.people.map((q) => q.side)).size > 1 && <div className="px-gap"><Chips items={[{ id: 'left', name: 'Left hand' }, { id: 'right', name: 'Right hand' }]} value={sideOf(r) ?? 'left'} onChange={(k) => otherHand(c, k as 'left')} /></div>}
      {what === 'hands' && part !== 'hand' && !pathFor(c)?.s.some(Boolean) && <Hint>The fingers are too small or too dark to tell apart here. The whole hand can be followed.</Hint>}
      {(!byHand(what) || r.found.people.some((q) => q.parts.upper)) && <div className="px-gap"><Chips items={PARTS[what]} value={part} onChange={(id) => put({ part: id })} /></div>}
      <Section title="Put on it">
        {what === 'face' && <div className="tk-emoji">{WEAR.map(([e, name, where, wide, up]) => <button type="button" key={e} title={name} aria-label={name} onClick={() => wear(c, newClip('sticker', { sticker: e }), where, wide, up)}>{e}</button>)}</div>}
        <div className="tk-go px-gap">
          <Btn icon="media" on={pics} onClick={() => setPics(!pics)}>A picture</Btn>
          <Btn icon="text" onClick={() => wear(c, newClip('text', { text: { ...DEFAULT_TEXT, text: 'Name', size: 64 } }), part, 1, what === 'body' ? 0.68 : 0.95, { turn: false, size: false })}>A text</Btn>
          {what !== 'face' && <Btn icon="stickers" onClick={() => wear(c, newClip('sticker', { sticker: '⭐' }), part, 0.8, 0)}>A star</Btn>}
        </div>
        {pics && <Pictures c={c} done={() => setPics(false)} />}
        {others.map((q) => <Btn key={q.id} onClick={() => { let n = 0; edit((p) => { const v = live(p, c.id), l = pathFor(v); n = l ? attach(p, live(p, q.id), v, l, how(), player.time) : 0; return n ? undefined : false; }); settle(); if (n) { select(q.id); toast('It follows now and keeps the place it has.'); } else toast('It is not seen while that is on screen.'); }}>{`Let ${nameOf(q)} follow`}</Btn>)}
      </Section>
      <Section title="Hide or stress it">
        {several && <Toggle label="Every face" hint="One patch for each person in the clip." value={all} onChange={setAll} />}
        <div className="tk-go"><Btn icon="opacity" onClick={() => putPatch(c, 'blur', several && all)}>Blur</Btn><Btn icon="effects" onClick={() => putPatch(c, 'pixel', several && all)}>Pixels</Btn><Btn icon="wand" onClick={() => putPatch(c, 'spot', false)}>Spotlight</Btn><Btn icon="brush" onClick={() => putPatch(c, 'blur', false, 'glow')}>Other effect</Btn></div>
      </Section>
      <Section title="Move the picture itself">
        <div className="tk-go"><Btn icon="ratio" on={mid.on} onClick={() => middle({ ...mid, on: true })}>Keep in the middle</Btn><Btn icon="mask" onClick={() => { const l = pathFor(c); if (!l) return; edit((p) => { const v = live(p, c.id); if (v.mask.shape === 'none') v.mask = { ...v.mask, shape: 'circle', feather: 0.08 }; attachMask(p, v, l, 1.6); }); settle(); openTab('mask'); }}>Show only this</Btn></div>
        {mid.on && <><Slider label="Closer" value={mid.zoom} min={1} max={3} reset={1} onChange={(v) => middle({ ...mid, zoom: v })} fmt={(v) => `${v.toFixed(1)}x`} parse={parseFloat} /><Slider label="Calm" value={mid.calm} min={0} max={1} reset={0.5} onChange={(v) => middle({ ...mid, calm: v })} /></>}
      </Section>
    </>
  );
};

/** For something that lies over a video. */
const OnItem = ({ c }: { c: Clip }) => {
  const t = useTime(), project = useStore((s) => s.project), v = under(project, clamp(t, c.start, clipEnd(c) - 1e-3), c.id, c.follow?.asset) ?? under(project, c.start + c.dur / 2, c.id), { job, part } = useTrack((s) => s), [fresh, setFresh] = useState(false), f = c.follow;
  if (job) return <Running />;
  if (!v) return <Hint>There is no video under this. Put it over a video, then it can follow a face, a body or an object in it.</Hint>;
  const link = (o: Partial<How> = {}) => { const st = trackState(), h = how({ ...(f && !fresh ? { what: f.what, part: f.part, size: f.size, turn: f.turn, hide: f.hide } : {}), ...o }), l = pathFor(v, h.part, h.what); if (!l) return; void st; let n = 0; edit((p) => { n = attach(p, live(p, c.id), live(p, v.id), l, h, clamp(player.time, c.start, clipEnd(c))); return n ? undefined : false; }); settle(); if (!n) toast('It is not seen while this is on screen.'); setFresh(false); };
  if (!f || fresh) return <><Hint>Point at what this should follow. It keeps the place and size it has now, seen from there.</Hint>{covers(v) && resultOf(v) ? <><Chips items={PARTS[trackState().what]} value={part} onChange={(id) => put({ part: id })} /><div className="tk-row px-gap"><Btn kind="primary" icon="follow" onClick={() => link()}>Follow this</Btn><Btn onClick={() => { put({ part: PARTS[trackState().what][0].id }); void 0; setFresh(true); select(v.id); openTab('track'); }}>Choose something else</Btn></div></> : <Point key={v.id} v={v} done={() => link({ part: trackState().part })} />}</>;
  const path = pathFor(v, f.part, f.what), change = (o: Partial<How>) => (path ? link(o) : toast('First let it be followed again: that is only remembered while the app is open.'));
  const region = c.kind === 'fx';
  return (
    <>
      <div className="px-line"><b>Follows the {PARTS[f.what].find((x) => x.id === f.part)?.name.toLowerCase()}</b><span className="grow" /><Btn small onClick={() => { editClip(c.id, (q) => { delete q.follow; for (const k of region ? ['maskX', 'maskY', 'maskW', 'maskH', 'maskR', 'opacity'] as const : ['x', 'y', 'scale', 'rotation', 'opacity'] as const) if (q.kf[k]) { const s = twin(q.kf[k]!), l = clamp(player.time - q.start, 0, q.dur); const at = s.filter((x) => x.t <= l + 1e-3).at(-1) ?? s[0]; delete q.kf[k]; if (k !== 'opacity') ops.setProp(q, k, at.v, l); } }); settle(); toast('It stays where it is now.'); }}>Stop following</Btn></div>
      <KeyBar c={c} />
      <Hint>Wrong somewhere? Go to the first wrong picture, {region ? 'press Move it' : 'drag it to the right place'}, then follow again from there. Keys before stay as they are.</Hint>
      <div className="tk-row">{region && <Btn icon="mask" onClick={() => set({ mode: 'mask' })}>Move it</Btn>}<Btn icon="follow" onClick={() => void followOn(c.id)}>Follow again from here</Btn></div>
      {region ? <Size c={c} f={f} /> : <Section title="It also">
        {(f.what !== 'point' || f.size || trackState().pair) && <Toggle label="Grows and shrinks" value={f.size} onChange={(x) => change({ size: x })} />}{(f.what !== 'object' && (f.what !== 'point' || f.turn || trackState().pair)) && <Toggle label="Turns" value={f.turn} onChange={(x) => change({ turn: x })} />}<Toggle label="Hides when that is out of sight" value={f.hide} onChange={(x) => change({ hide: x })} />
      </Section>}
    </>
  );
};
/** How large a patch is against what it covers. Works on the keys, so it needs no new look at the video. */
const Size = ({ c, f }: { c: Clip; f: Follow }) => <Slider label="Size" value={f.off[2]} min={0.5} max={4} reset={1.45} fmt={(v) => `${v.toFixed(2)}x`} parse={parseFloat} onChange={(v) => editClip(c.id, (q) => { const k = v / q.follow!.off[2]; q.follow!.off[2] = v; for (const n of ['maskW', 'maskH'] as const) q.kf[n]?.forEach((x) => { x.v = Math.round(x.v * k * 1e5) / 1e5; }); }, 'grow')} />;

/** Takes the place the thing has at the playhead as right and follows from there to its end. */
export const followOn = async (id: string) => {
  const c = clipNow(id), t = player.time, f = c?.follow, v = c && under(get().project, t, id, f?.asset); if (!c || !f || !v) return;
  if (t < c.start || t >= clipEnd(c) - 0.1) return toast('Move the playhead to where it goes wrong.');
  const s = placeFrom(get().project, c, v, t), at = fileTime(v, t); if (!s) return;
  const half = Math.hypot(s[2], s[3]) < 2 ? 8 : 0, r = await follow(v, [{ t: at, box: [s[0] - s[2] / 2 - half, s[1] - s[3] / 2 - half, s[0] + s[2] / 2 + half, s[1] + s[3] / 2 + half] }], { what: f.what, range: v.reverse ? [v.in, at + 0.05] : [at, v.in + v.span] });
  if (!r) return;
  let n = 0; edit((p) => { const q = live(p, id), w = live(p, v.id), l = pathOf(r.found, r.picks, f.part), h: How = f; n = q.kind === 'fx' ? attachRegion(p, q, w, l, h, f.off[2], t - q.start) : attach(p, q, w, l, h, t, t - q.start); return n ? undefined : false; });
  settle(); toast(n ? 'Followed again from here.' : 'It was not found from here on.');
};

export const TrackTab = ({ c }: { c: Clip }) => {
  if (canFollow(c)) return <OnVideo c={c} />;
  if ((c as Clip).kind === 'video') return <Hint>A frozen picture does not move, so there is nothing to follow.</Hint>;
  return <OnItem c={c as Clip} />;
};
