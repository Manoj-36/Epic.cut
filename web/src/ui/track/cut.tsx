// The Cut out panel. It opens on the points: something is already kept, taps correct it, then it runs through the clip.
// Afterwards the edges, what stands behind, and the moments worth a look. CutStage.tsx is the picture with the points.
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { CUT_EDGE, type Clip, type CutEdge, assetOf, clamp } from '../../core/model.ts';
import { Icon } from '../icons.tsx';
import { Btn, Section, Slider, Toggle } from '../kit.tsx';
import { Hint, change, once, secs } from '../panels/inspect/shared.tsx';
import { tick } from '../phone.ts';
import { get, player, useStore, useTime } from '../store.ts';
import { type Tool, cutState, goTo, guessOf, hereOf, isStill, marksIn, plan, run, say, setPoints, startCut, stepPoints, stopCut, timeIn, tolOf, useCut, weakOf } from './cutting.ts';
import { type Ground, lighter } from './outline.ts';
import { clearAll, nextTo, numbered, redoPoints, undoPoints } from './points.ts';
import { useTrack } from './track.ts';
import './track.css';
import './cut.css';

const TOOLS: { id: Tool; name: string; icon: string }[] = [{ id: 'keep', name: 'Keep', icon: 'plus' }, { id: 'drop', name: 'Remove', icon: 'minus' }, { id: 'frame', name: 'Frame', icon: 'crop' }];
const GROUNDS: { id: Ground; name: string }[] = [{ id: 'dim', name: 'Darken the rest' }, { id: 'check', name: 'Show on a checker' }, { id: 'black', name: 'Show on black' }, { id: 'white', name: 'Show on white' }];
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`, on = (c: Clip, t: number) => clock(Math.max(0, t - c.in));
const Small = () => { const ran = useCut((q) => q.ran); return <p className="tk-by">Segment Anything by Meta (EdgeTAM), on this device{ran ? `, ${ran.size} px, ${ran.on === 'webgpu' ? 'graphics chip' : 'processor'}` : ''}. Nothing is uploaded.</p>; };
/** When this device gets by with a lighter look than the best one, it says so. */
const Light = () => { const ran = useCut((q) => q.ran), word = ran && lighter(ran.size); return word ? <p className="tk-by ct-light" role="note">{word}</p> : null; };
const quick = () => { stopCut(); once((q) => { q.cutout = true; delete q.matte; delete q.cutMarks; }, (q) => q.kind === 'video' || q.kind === 'image'); };
const Quick = () => <div className="ct-quick"><Btn small kind="ghost" onClick={quick}>Quick, people only</Btn><small>Ready at once, but rougher: hands, hair and gaps can be wrong.</small></div>;

/** A few pictures of the clip. The timeline asks for its own the same way and a new wish replaces the one before, so this asks again until all are there. */
const Film = ({ c }: { c: Clip }) => {
  const cv = useRef<HTMLCanvasElement>(null), still = useCut((q) => q.still); // the picture to set points on comes first
  useEffect(() => {
    if (!still) return; const e = cv.current!, w = (e.width = e.clientWidth * 2), h = (e.height = 60), x = e.getContext('2d')!, n = clamp(Math.round(w / 90), 3, 9), lv = Math.round(Math.log2(Math.max(0.05, c.span / n))), gap = 2 ** lv, want = Array.from({ length: n }, (_, i) => Math.round((c.in + ((c.reverse ? n - 1 - i : i) + 0.5) * (c.span / n)) / gap));
    const got = new Set<number>(), was = player.onThumb, mine: typeof was = (asset, s, i, img) => { if (asset === c.assetId && s === gap) want.forEach((q, k) => { if (q !== i) return; got.add(i); const W = w / n, z = Math.max(W / img.width, h / img.height); x.drawImage(img, (img.width - W / z) / 2, (img.height - h / z) / 2, W / z, h / z, k * W, 0, W, h); }); was(asset, s, i, img); };
    player.onThumb = mine; let tries = 0; const ask = () => { const l = want.filter((i) => !got.has(i)); if (l.length && ++tries < 90) { if (tries < 12 || tries % 4 === 0) player.remote.send({ type: 'thumbs', want: l.map((i) => ({ asset: c.assetId!, step: gap, i })) }); } else clearInterval(again); }, again = setInterval(ask, 600); ask();
    return () => { clearInterval(again); if (player.onThumb === mine) player.onThumb = was; };
  }, [c.id, c.in, c.span, c.assetId, c.reverse, still]);
  return <canvas ref={cv} aria-hidden="true" />;
};
/** The clip from end to end: drag to any picture, dots are pictures with points, yellow ones are worth a check. */
const Strip = ({ c }: { c: Clip }) => {
  const ref = useRef<HTMLDivElement>(null), marks = useCut((q) => q.pts.marks), t = timeIn(c, useTime()), tol = tolOf(c), at = (v: number) => { const u = clamp((v - c.in) / Math.max(1e-3, c.span), 0, 1); return (c.reverse ? 1 - u : u) * 100; };
  const pts = marksIn(c, marks).map((m) => m.t), weak = weakOf(c).filter((w) => !pts.some((p) => Math.abs(p - w) < 0.05)), all = [...pts, ...weak], prev = nextTo(all, t, c.reverse ? 1 : -1, tol), next = nextTo(all, t, c.reverse ? -1 : 1, tol);
  const go = (x: number) => { const r = ref.current!.getBoundingClientRect(), u = clamp((x - r.left) / r.width, 0, 1), v = c.in + (c.reverse ? 1 - u : u) * c.span, reach = (9 / r.width) * c.span, near = all.filter((q) => Math.abs(q - v) < reach).sort((a, b) => Math.abs(a - v) - Math.abs(b - v))[0]; if (cutState().sel !== null) say({ sel: null }); if (near !== undefined && Math.abs(near - timeIn(c)) > tol) tick(); goTo(c, near ?? v); };
  const fps = assetOf(get().project, c)?.fps || 30;
  return (
    <div className="ct-strip">
      <Btn icon="back" title="Previous picture with points" disabled={prev === null} onClick={() => goTo(c, prev!)} />
      <div ref={ref} className="ct-film" role="slider" tabIndex={0} aria-label="Place in the clip" aria-valuemin={0} aria-valuemax={Math.round(c.span * 10) / 10} aria-valuenow={Math.round((t - c.in) * 10) / 10} aria-valuetext={`${on(c, t)} of ${clock(c.span)}`}
        onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); go(e.clientX); }} onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) go(e.clientX); }}
        onKeyDown={(e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); goTo(c, clamp(t + ((c.reverse ? -d : d) * (e.shiftKey ? 10 : 1)) / fps, c.in, c.in + c.span - 1e-3)); }}>
        <Film c={c} />{weak.map((w) => <i key={`w${w}`} className="weak" style={{ left: `${at(w)}%` }} />)}{pts.map((p) => <i key={p} style={{ left: `${at(p)}%` }} />)}<b style={{ left: `${at(t)}%` }} />
      </div>
      <Btn icon="next" title="Next picture with points" disabled={next === null} onClick={() => goTo(c, next!)} />
    </div>
  );
};

/** The first question, as soon as something is found: take that, or say it with points. A tap on the picture answers it too. */
const Way = ({ c }: { c: Clip }) => {
  const { guess, pts, seen } = useCut((q) => q), ready = !!pts.marks.length && !!seen, none = guess === 'none';
  return (
    <div className="ct-pick">
      <div className="ct-way">
        <button type="button" disabled={!ready} onClick={() => void run(c)}><Icon n="wand" s={24} /><b>Auto</b><small>{ready ? 'Cut out what is lit up now' : none ? 'Nothing stands out here' : 'Looking for the main person or thing'}</small></button>
        <button type="button" onClick={() => say({ way: false })}><Icon n="cutout" s={24} /><b>Custom</b><small>Tap what to keep, and what not</small></button>
      </div>
      <div className="ct-go"><Btn kind="ghost" onClick={() => stopCut(true)}>Cancel</Btn></div>
      <Quick />
    </div>
  );
};

const Pick = ({ c }: { c: Clip }) => {
  const { pts, tool, ground, busy, seen } = useCut((q) => q); useTime(); useStore((q) => q.project);
  const here = numbered(hereOf(c)).length, n = pts.marks.reduce((k, m) => k + numbered(m).length, 0), p = plan(c), none = !marksIn(c, pts.marks).length, left = guessOf(c, p.part ? p.from! : undefined);
  return (
    <div className="ct-pick">
      <div className="ct-tools"><div role="radiogroup" aria-label="What a tap does">{TOOLS.map((t) => <button type="button" key={t.id} role="radio" aria-checked={tool === t.id} className={`${t.id}${tool === t.id ? ' on' : ''}`} onClick={() => say({ tool: t.id, sel: null })}><Icon n={t.icon} s={18} />{t.name}</button>)}</div>
        <Btn icon="undo" title="Undo the last point" disabled={!pts.past.length} onClick={() => stepPoints(c, undoPoints(pts))} /><Btn icon="redo" title="Redo the point" disabled={!pts.future.length} onClick={() => stepPoints(c, redoPoints(pts))} /></div>
      {!isStill(c) && <Strip c={c} />}
      <div className="ct-views"><div role="radiogroup" aria-label="Look at it">{GROUNDS.map((g) => <button type="button" key={g.id} role="radio" aria-checked={ground === g.id} aria-label={g.name} title={g.name} className={`${g.id}${ground === g.id ? ' on' : ''}`} onClick={() => say({ ground: g.id })}><i /></button>)}</div>
        <span className="grow" /><Btn small kind="ghost" disabled={!pts.marks.length} onClick={() => { setPoints(clearAll(pts), { sel: null, tool: 'keep' }); }}>Clear all</Btn></div>
      <div className="ct-go">
        {p.part ? <><Btn kind="primary" onClick={() => void run(c, p.from!)}>{p.from! < timeIn(c) - tolOf(c) || p.from! > timeIn(c) + tolOf(c) ? `Fix from ${on(c, p.from!)}` : 'Fix from here'}</Btn>{p.whole && <Btn onClick={() => void run(c)}>Fix the whole clip</Btn>}</>
          : <Btn kind="primary" icon="cutout" disabled={none || !p.whole} onClick={() => void run(c)}>{isStill(c) ? (c.matte ? 'Cut out again' : 'Cut out') : c.matte ? 'Track again' : 'Track object'}</Btn>}
        {p.part && p.whole ? <Btn icon="close" title="Cancel" onClick={() => stopCut(true)} /> : <Btn kind="ghost" onClick={() => stopCut(true)}>Cancel</Btn>}
      </div>
      <p className="ct-sr" role="status">{busy ? '' : `${n} ${n === 1 ? 'point' : 'points'}, ${here} on this picture.${seen ? ` ${Math.round(seen.share * 100)}% of the picture is kept.` : ''}`}</p>
      <Hint>{p.part ? 'Fix from here keeps everything before this picture as it is.' : 'Two fingers zoom. Tap a dot to turn it round or delete it, drag it to move it.'}{left !== null && left > 2 ? ` Takes about ${secs(left)} on this device.` : ''}</Hint>
      <Quick /><Light /><Small />
    </div>
  );
};
const Job = () => { const job = useTrack((q) => q.job)!; return <div className="tk-job" role="status"><div><span>{job.name}</span><b>{Math.round(job.at * 100)}%</b></div><i><i style={{ transform: `scaleX(${Math.max(0.02, job.at)})` }} /></i><div><small>{job.left !== null && job.left > 0.5 ? `About ${secs(Math.max(1, job.left))} left` : 'This runs on your device'}{job.cut ? '. You can go on editing.' : ''}</small></div><Btn onClick={job.stop}>Stop</Btn></div>; };

const Edges = ({ c }: { c: Clip }) => {
  const e = { ...CUT_EDGE, ...c.cutEdge }, to = (k: keyof CutEdge) => (v: number) => change((q) => { q.cutEdge = { ...CUT_EDGE, ...q.cutEdge, [k]: v }; }, `cutedge-${k}`, (q) => !!q.matte);
  return (
    <Section title="Edges" right={c.cutEdge && <Btn small kind="ghost" onClick={() => once((q) => { delete q.cutEdge; })}>Reset</Btn>}>
      <Slider label="Soft" value={e.soft} min={0} max={1} reset={CUT_EDGE.soft} onChange={to('soft')} />
      <Slider label="Tighter or wider" value={e.grow} min={-1} max={1} reset={0} onChange={to('grow')} />
      <Slider label="Clean colour edges" value={e.clean} min={0} max={1} reset={CUT_EDGE.clean} onChange={to('clean')} />
    </Section>
  );
};

let left = -1e9; // when the panel was last taken away, to tell opening it from choosing another clip while it is open
/** `behind`: what can stand in the place of the background. */
export const CutTool = ({ c, behind, own }: { c: Clip; behind: ReactNode; own: () => void }) => {
  const picking = useCut((q) => q.id === c.id), way = useCut((q) => q.way), fresh = useCut((q) => q.fresh === c.id), job = useTrack((q) => q.job), t = timeIn(c, useTime()), weak = weakOf(c), [far, setFar] = useState(false);
  useEffect(() => { if (!c.cutout && performance.now() - left > 120) startCut(c); return () => { left = performance.now(); stopCut(); }; }, [c.id]);
  if (job) return <Job />;
  if (picking) return way ? <Way c={c} /> : <Pick c={c} />;
  const layer = () => { say({ fresh: null }); own(); };
  if (!c.cutout) return (
    <>
      <Hint>Keep a person or a thing and take away everything around it.</Hint>
      <div className="px-stack"><Btn kind="primary" icon="cutout" onClick={() => startCut(c)}>Choose what to keep</Btn>{c.matte && <Btn onClick={() => once((q) => { q.cutout = true; })}>Use the last cut-out again</Btn>}</div>
      <Quick /><Light /><Small />
    </>
  );
  return (
    <>
      {fresh && c.matte ? (
        <>
          <Hint>{isStill(c) ? 'Look at the edges.' : 'Play it and look at the edges.'} Done puts it on a layer of its own above the clip. Or take the background away right here.</Hint>
          <div className="px-stack"><Btn kind="primary" icon="overlay" onClick={layer}>Done, as its own layer</Btn><Btn icon="cutout" onClick={() => say({ fresh: null })}>Remove the background here</Btn><Btn icon="edit" onClick={() => startCut(c)}>Correct with points</Btn></div>
        </>
      ) : (
        <>
          <Toggle label="Remove background" hint={c.matte ? 'What you chose is cut out.' : 'Quick, people only. Rougher than choosing with points.'} value onChange={() => once((q) => { q.cutout = false; })} />
          <div className="px-stack"><Btn icon="edit" kind={c.matte ? 'plain' : 'primary'} onClick={() => startCut(c)}>{c.matte ? 'Correct with points' : 'Choose with points instead'}</Btn>{c.matte && <Btn icon="overlay" onClick={layer}>Put it on its own layer</Btn>}</div>
        </>
      )}
      {weak.length > 0 && <Section title="Check these moments"><Hint>Here the tool was not sure. Look, and correct with points where it is wrong.</Hint><div className="ct-times">{(far ? weak : weak.slice(0, 8)).map((w) => <Btn key={w} small on={Math.abs(w - t) < tolOf(c)} title={`Go to ${on(c, w)}`} onClick={() => goTo(c, w)}>{on(c, w)}</Btn>)}{weak.length > 8 && !far && <Btn small kind="ghost" onClick={() => setFar(true)}>{`${weak.length - 8} more`}</Btn>}</div></Section>}
      {c.matte && <Edges c={c} />}
      {fresh && c.matte ? null : behind}{c.matte ? <><Light /><Small /></> : null}
    </>
  );
};
