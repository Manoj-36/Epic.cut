// "Copy an edit", step by step: a finished video, what to copy from it, the person's own shots, their sound, and the edit is
// on the timeline. What will be done is decided in core/copy.ts and shown here before it happens. See docs/copy-an-edit.md.
import { type PointerEvent as Press, useEffect, useMemo, useRef, useState } from 'react';
import { type Asset, fmtTime, mainTrack } from '../../core/model.ts';
import { type Choices, type Marks, type Need, PARTS, type PartId, type Plan, buildCopy, many, needsOf, only, partsOf, planOf, swap, toBeats, wholeShots } from '../../core/copy.ts';
import type { Template } from '../../core/template.ts';
import { deleteProject, createProject } from '../home/storage.ts';
import { Icon } from '../icons.tsx';
import { Btn, Chips, Slider, Toggle } from '../kit.tsx';
import { isPhone } from '../phone.ts';
import { edit, get, importFiles, listen, player, set, settle, toast, undo, useStore } from '../store.ts';
import { scan } from '../panels/fx/auto.ts';
import { closeMaker, stopMaking, useMake, useMakeOpen } from '../panels/fx/make.ts';
import { Maker } from '../panels/fx/Maker.tsx';
import { FileBtn, Pic } from '../panels/fx/PickMedia.tsx';
import { usePreview } from '../panels/fx/preview.ts';
import { countTexts, openTexts } from '../panels/Texts.tsx';
import '../panels/fx.css';
import './copy.css';

const secs = (v: number) => `${v < 0.95 ? v.toFixed(2).replace(/0$/, '') : v.toFixed(1)} s`;
const STEPS = ['The video', 'What to copy', 'Your shots', 'Your sound'];

// ---------- small pictures of single moments ----------

const kept = new Map<string, ImageBitmap>();
let asked = 0; // pictures on their way: they come before the look through the shots, which takes much longer
/** The picture a place starts with. It waits a moment, so a moving slider does not ask for every one on its way. */
const Moment = ({ a, t }: { a: Asset; t: number }) => {
  const r = useRef<HTMLCanvasElement>(null), at = Math.round(t * 10) / 10, key = `${a.id}@${at}`;
  useEffect(() => {
    let on = true; const show = (b: ImageBitmap) => { const cv = r.current; if (!on || !cv) return; cv.width = b.width; cv.height = b.height; cv.getContext('2d')!.drawImage(b, 0, 0); }, hit = kept.get(key);
    if (hit) { show(hit); return; }
    asked++; let waits = true; const done = () => { if (waits) { waits = false; asked--; } };
    let wait = 0, tries = 0;
    // A busy device may give nothing at first, then it is asked again.
    const ask = () => void player.remote.call<ImageBitmap | null>('frame', [a.id, at, 160]).catch(() => null).then((b) => {
      if (!b) { if (on && tries++ < 5) wait = window.setTimeout(ask, 400); else done(); return; }
      if (kept.size > 80) { const [k, old] = kept.entries().next().value!; kept.delete(k); old.close(); }
      kept.set(key, b); show(b); done();
    });
    wait = window.setTimeout(ask, 90);
    return () => { on = false; clearTimeout(wait); done(); };
  }, [a.id, at, key]);
  return <canvas ref={r} width={8} height={8} />;
};

// ---------- step 2 ----------

const Look = ({ t }: { t: Template }) => { const r = useRef<HTMLCanvasElement>(null); usePreview(r, 'template', t.id, true, t); return <div className="ce-look" style={{ aspectRatio: t.ratio.replace(':', '/') }}><canvas ref={r} width={8} height={8} aria-label="The edit with stand-in pictures" /></div>; };
const What = ({ on, setOn }: { on: ReadonlySet<PartId>; setOn: (s: ReadonlySet<PartId>) => void }) => {
  const m = useMake(), found = m.step === 'found' ? m : null, parts = useMemo(() => (found ? partsOf(found.t, found.s) : []), [found]);
  const key = PARTS.filter((p) => on.has(p)).join('-'), shown = useMemo(() => (found ? { ...only(found.t, on), id: `copy-${found.t.made}-${key}` } : null), [found, key]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!found || !shown) return null;
  const real = parts.filter((p) => p.count || p.id === 'cuts'), all = real.every((p) => on.has(p.id)), flip = (id: PartId) => { const n = new Set(on); if (!n.delete(id)) n.add(id); setOn(n); };
  return (
    <div className="ce-what">
      <Look t={shown} />
      <div className="ce-parts">
        <label className="ce-part ce-all"><input type="checkbox" checked={all} onChange={() => setOn(new Set(all ? [] : PARTS))} /><span><b>Copy everything</b></span></label>
        {parts.map((p) => { const none = !p.count && p.id !== 'cuts'; return (
          <label key={p.id} className={`ce-part${none ? ' off' : ''}`}>
            <input type="checkbox" checked={!none && on.has(p.id)} disabled={none} onChange={() => flip(p.id)} />
            <span><b><Icon n={p.icon} s={17} />{p.name}</b>{p.lines.map((x) => <small key={x}>{x}</small>)}{p.id === 'cuts' && !on.has('cuts') && <small>Your shots will play whole, one after the other.</small>}
              {p.unsure.length > 0 && <span className="ce-unsure"><em><Icon n="info" s={15} />Not sure</em>{p.unsure.slice(0, 5).map((x) => <small key={x}>{x}</small>)}{p.unsure.length > 5 && <small>{`and ${p.unsure.length - 5} more`}</small>}</span>}</span>
          </label>); })}
        <div className="ce-part ce-sound"><Icon n="audio" s={18} /><span><b>Music and voice</b><small>{found.s.bpm ? `Music with about ${Math.round(found.s.bpm)} beats a minute.` : 'No clear beat was heard.'} The sound of the video is not copied. You add your own.</small></span></div>
      </div>
    </div>
  );
};

// ---------- step 3 ----------

/** Dragging one place onto another: at once with a mouse, after a short hold with a finger, because the strip itself scrolls. */
const useDrag = (drop: (a: number, b: number) => void) => {
  const [from, setFrom] = useState(0), [over, setOver] = useState(0), moved = useRef(false), box = useRef<HTMLDivElement>(null), live = useRef(0);
  useEffect(() => { const e = box.current, stop = (x: TouchEvent) => { if (live.current) x.preventDefault(); }; e?.addEventListener('touchmove', stop, { passive: false }); return () => e?.removeEventListener('touchmove', stop); });
  const start = (e: Press, n: number) => {
    if (e.button) return; moved.current = false; const x0 = e.clientX, y0 = e.clientY, mouse = e.pointerType === 'mouse'; let timer = 0, to = 0;
    const go = () => { live.current = n; moved.current = true; setFrom(n); navigator.vibrate?.(12); };
    const move = (q: PointerEvent) => {
      if (!live.current) { if (Math.hypot(q.clientX - x0, q.clientY - y0) < 7) return; if (mouse) go(); else { end(); return; } }
      to = +((document.elementFromPoint(q.clientX, q.clientY)?.closest('[data-place]') as HTMLElement | null)?.dataset.place ?? 0); setOver(to === n ? 0 : to);
      const b = box.current; if (b) { const r = b.getBoundingClientRect(); if (q.clientX > r.right - 36) b.scrollLeft += 12; else if (q.clientX < r.left + 36) b.scrollLeft -= 12; }
    };
    const end = () => { clearTimeout(timer); removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', end); live.current = 0; setFrom(0); setOver(0); };
    const up = () => { const a = live.current; end(); if (a && to && to !== a) drop(a, to); };
    if (!mouse) timer = window.setTimeout(go, 320);
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', end);
  };
  return { box, from, over, start, dragged: () => moved.current };
};

const Shots = ({ needs, plan, pics, choices, setChoices, use, setUse, busy }: { needs: Need[]; plan: Plan; pics: Asset[]; choices: Choices; setChoices: (c: Choices) => void; use: string[]; setUse: (f: (v: string[]) => string[]) => void; busy: (on: boolean) => void }) => {
  const [on, setOn] = useState(0), [swapping, setSwapping] = useState(false), [adding, setAdding] = useState(false);
  const exchange = (a: number, b: number) => { setChoices(swap(plan, choices, a, b)); setSwapping(false); setOn(b); }, drag = useDrag(exchange);
  const add = async (f: File[], n = 0) => {
    setAdding(true); busy(true); const got = (await importFiles(n ? f.slice(0, 1) : f)).filter((a) => a.kind !== 'audio'); setAdding(false); busy(false); if (!got.length) return;
    setUse((v) => [...v, ...got.map((a) => a.id)]); if (n) setChoices({ ...choices, put: { ...choices.put, [n]: got[0].id } });
  };
  const by = new Map(pics.map((a) => [a.id, a])), need = needs.find((q) => q.n === on), fill = plan.fills.find((f) => f.n === on), a = fill && by.get(fill.shot), spare = pics.filter((x) => !use.includes(x.id));
  const tap = (n: number) => { if (drag.dragged()) return; if (swapping && on && n !== on) exchange(on, n); else setOn(n === on && !swapping ? 0 : n); };
  return (
    <div className="ce-shots">
      <div className="ce-row"><FileBtn accept="video/*,image/*" multiple icon="plus" kind={use.length ? 'plain' : 'primary'} onFiles={(f) => void add(f)}>{adding ? 'Adding…' : use.length ? 'Add more shots' : 'Choose your shots'}</FileBtn><span>{use.length ? `${many(use.length, 'shot')} for ${many(needs.length, 'place')}` : `${many(needs.length, 'place')} to fill`}</span></div>
      {!use.length && spare.length > 0 && <div className="ce-row"><Btn onClick={() => setUse(() => spare.map((x) => x.id))}>{`Use ${many(spare.length, 'file')} of this project`}</Btn></div>}
      <p className="fx-small">{use.length ? 'They went in by order. Tap a place to change it, or hold it and drag it onto another.' : 'Choose several at once, videos or photos. Each place says what stood there in the video.'}</p>
      <div className={`ce-places${swapping ? ' swapping' : ''}`} role="group" aria-label="Places" ref={drag.box}>
        {needs.map((q) => { const f = plan.fills.find((x) => x.n === q.n), pic = f && by.get(f.shot); return (
          <button type="button" key={q.n} data-place={q.n} className={`${q.n === on ? 'on' : ''}${drag.from === q.n ? ' held' : ''}${drag.over === q.n ? ' over' : ''}`} aria-pressed={q.n === on} aria-label={`Place ${q.n}, ${secs(q.dur)}, ${pic ? pic.name : `empty. ${q.say.join(', ')}`}`} onPointerDown={(e) => f && drag.start(e, q.n)} onClick={() => tap(q.n)} onContextMenu={(e) => e.preventDefault()}>
            <span className="ce-pic">{pic ? <Moment key={pic.id} a={pic} t={f.from + f.use * 0.3} /> : <small>{q.say.length ? q.say.join(', ') : 'Any shot'}</small>}<i>{q.n}</i>{f && (f.hold > 0 || f.speed < 0.995 || f.again > 0) && <em>{f.hold ? 'held' : f.speed < 0.995 ? 'slower' : 'again'}</em>}</span><b>{secs(q.dur)}</b>
          </button>); })}
      </div>
      {need && (
        <div className="ce-choose">
          <header><b>Place {need.n}</b><span>{[secs(need.dur), ...need.say].join(', ')}</span></header>
          {a && fill && a.kind === 'video' && a.duration - fill.use > 0.1 && <Slider label="Part of the shot" value={fill.from} min={0} max={a.duration - fill.use} step={0.05} fmt={(v) => fmtTime(v)} parse={(s) => s.split(':').reduce((x, y) => x * 60 + (parseFloat(y) || 0), 0)} onChange={(v) => setChoices({ put: { ...choices.put, [need.n]: a.id }, from: { ...choices.from, [need.n]: v } })} />}
          <div className="fx-strip"><FileBtn accept="video/*,image/*" icon="upload" onFiles={(f) => void add(f, need.n)}>From this device</FileBtn>{pics.map((x) => <button type="button" key={x.id} title={x.name} aria-label={`Put ${x.name} in place ${need.n}`} aria-pressed={a?.id === x.id} className={a?.id === x.id ? 'on' : ''} onClick={() => { const from = { ...choices.from }; delete from[need.n]; if (!use.includes(x.id)) setUse((v) => [...v, x.id]); setChoices({ put: { ...choices.put, [need.n]: x.id }, from }); }}><Pic a={x} /></button>)}</div>
          {fill && needs.length > 1 && <Btn on={swapping} onClick={() => setSwapping(!swapping)}>{swapping ? 'Now tap the other place' : 'Swap with another place'}</Btn>}
        </div>
      )}
      {plan.notes.length > 0 && <ul className="ce-notes" aria-live="polite">{plan.notes.map((x) => <li key={x}><Icon n="info" s={17} />{x}</li>)}</ul>}
    </div>
  );
};

// ---------- step 4 ----------

const Sound = ({ songs, picked, setPicked, fit, setFit, keep, setKeep, bpm, late }: { songs: Asset[]; picked: string[]; setPicked: (v: string[]) => void; fit: boolean; setFit: (v: boolean) => void; keep: boolean; setKeep: (v: boolean) => void; bpm: number; late: boolean }) => {
  const [adding, setAdding] = useState(false), sound = useStore((s) => s.sound), lead = picked.map((id) => sound[id]).find((s) => s && s.beats.length > 3), waiting = picked.some((id) => !sound[id] || !sound[id].peaks.length);
  const add = async (f: File[]) => { setAdding(true); const got = await importFiles(f), ok = got.filter((a) => a.kind === 'audio'); setAdding(false); if (ok.length) setPicked([...picked, ...ok.map((a) => a.id)]); else if (got.length) toast('Choose a song or a recording. That was a video or a picture.', { bad: true }); };
  return (
    <div className="ce-song">
      <div className="ce-row"><FileBtn accept="audio/*,.mp3,.m4a,.wav,.aac,.ogg,.flac" multiple icon="plus" kind={picked.length ? 'plain' : 'primary'} onFiles={(f) => void add(f)}>{adding ? 'Adding…' : 'Add a song or a voice'}</FileBtn></div>
      <p className="fx-small">The sound of the video you showed is not used. You can also go on without any.</p>
      {songs.map((a) => <label key={a.id} className="ce-part"><input type="checkbox" checked={picked.includes(a.id)} onChange={() => setPicked(picked.includes(a.id) ? picked.filter((x) => x !== a.id) : [...picked, a.id])} /><span><b>{a.name.replace(/\.\w+$/, '')}</b><small>{fmtTime(a.duration)}{sound[a.id]?.bpm ? `, ${Math.round(sound[a.id].bpm)} beats a minute` : ''}</small></span></label>)}
      {waiting && <p className="fx-small" role="status">Listening for the beat…</p>}
      {lead && <div className="ce-fit"><h4>When does the picture cut?</h4><Chips value={fit ? 'song' : 'video'} onChange={(v) => setFit(v === 'song')} items={[{ id: 'video', name: 'Like the video' }, { id: 'song', name: 'On the beats of my song' }]} />
        <p className="fx-small">{fit ? 'Every cut moves to a beat of your song. Texts and pictures on top move along.' : `The timing stays as it was${bpm && Math.abs(bpm - lead.bpm) > 3 ? `. Your song has another tempo (${Math.round(lead.bpm)} beats a minute, the video about ${Math.round(bpm)}), so cuts may miss its beats` : ''}.`}</p></div>}
      <Toggle label="Keep the sound of my shots" hint="Voices and noises in your own videos" value={keep} onChange={setKeep} />
      {late && <p className="ce-warn"><Icon n="info" s={17} />This takes the place of what is on the timeline now. Undo brings it back.</p>}
    </div>
  );
};

// ---------- all together ----------

const Flow = () => {
  const m = useMake(), found = m.step === 'found' ? m : null, box = useRef<HTMLDivElement>(null), body = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(1), [on, setOn] = useState<ReadonlySet<PartId>>(new Set(PARTS)), [use, setUse] = useState<string[]>([]), [choices, setChoices] = useState<Choices>({}), [picked, setPicked] = useState<string[]>([]), [fit, setFit] = useState(false), [keep, setKeep] = useState(false), [busy, setBusy] = useState(false), [marks, setMarks] = useState<Record<string, Marks | null>>({}), [ours, setOurs] = useState('');
  const assets = useStore((s) => (s.view === 'editor' ? s.project.assets : null)) ?? [], sound = useStore((s) => s.sound), late = useStore((s) => s.view === 'editor' && s.project.id !== ours && mainTrack(s.project).clips.length > 0);
  const pics = assets.filter((a) => a.kind !== 'audio'), songs = assets.filter((a) => a.kind === 'audio'), step = found ? at : 0;
  const shots = useMemo(() => use.flatMap((id) => { const a = assets.find((x) => x.id === id); return a ? [{ id, name: a.name, dur: a.kind === 'video' ? a.duration : 0, marks: marks[id] ?? undefined }] : []; }), [use, assets, marks]);
  const lead = picked.map((id) => sound[id]).find((s) => s && s.beats.length > 3);
  // Everything that is shown comes from here, and exactly this is built.
  const [recipe, needs] = useMemo((): [Template | null, Need[]] => {
    if (!found) return [null, []];
    const some = only(found.t, on), cut = on.has('cuts') ? some : wholeShots(some, shots), t = fit && lead ? toBeats(cut, lead.beats, lead.bpm) : cut;
    return [t, on.has('cuts') ? needsOf(t, found.s, found.seen ?? undefined) : needsOf(t)];
  }, [found, on, shots, fit, lead]);
  const plan = useMemo(() => planOf(needs, shots, choices), [needs, shots, choices]);

  useEffect(() => { const was = document.activeElement as HTMLElement | null; box.current?.focus(); return () => was?.focus?.(); }, []);
  useEffect(() => { body.current?.scrollTo(0, 0); }, [step]);
  useEffect(() => { for (const id of picked) { const a = assets.find((x) => x.id === id); if (a) listen(a); } }, [picked, assets]);
  // One look through each video, one after the other, for its best part. Nothing waits for it.
  const next = step >= 2 ? shots.find((a) => a.dur > 0.5 && marks[a.id] === undefined)?.id : undefined;
  useEffect(() => {
    const a = next && get().project.assets.find((x) => x.id === next); if (!a) return;
    let on = true, job: ReturnType<typeof scan> | null = null, timer = 0, tries = 0;
    const go = () => { if (asked > 0 && tries++ < 60) { timer = window.setTimeout(go, 300); return; } job = scan(a); job.then((s) => { if (on) setMarks((v) => ({ ...v, [a.id]: s })); }, () => { if (on) setMarks((v) => ({ ...v, [a.id]: null })); }); };
    timer = window.setTimeout(go, 200);
    return () => { on = false; clearTimeout(timer); if (job) void player.remote.call('cancel', [(job as Promise<unknown> & { id: number }).id]); };
  }, [next]);

  const close = () => { const p = get().project; closeMaker(); if (ours && p.id === ours && !p.assets.length && !mainTrack(p).clips.length) void deleteProject(ours); };
  const forward = async () => {
    if (step === 1 && get().view === 'home') { setBusy(true); try { const p = await createProject(found!.t.ratio); setOurs(p.id); edit((q) => { q.name = found!.t.name.replace(/ style$/, ', my version'); }); } finally { setBusy(false); } }
    setAt(step + 1);
  };
  const make = () => {
    const t = { ...recipe!, name: found!.t.name }, words = on.has('texts'), old = late;
    player.pause(); edit((p) => { buildCopy(p, t, plan, { sounds: picked.flatMap((id) => songs.filter((a) => a.id === id)), keep }); }); settle(); player.seek(0);
    stopMaking(); closeMaker(); set({ sel: [], ...(isPhone() ? { sheet: null } : { panel: 'templates' }) });
    const n = words ? countTexts(get().project) : 0; if (n) openTexts();
    toast(n ? `Your edit is ready. Now put your own words in ${many(n, 'text')}.` : 'Your edit is ready.', old ? { action: { label: 'Undo', run: undo } } : {});
  };
  const nothing = !PARTS.some((p) => on.has(p)), last = step === 3;
  return (
    <div className="xback ce-back" onPointerDown={(e) => { if (e.target === e.currentTarget && step < 2 && m.step !== 'work') close(); }}>
      <div className="fx-over ce" role="dialog" aria-modal="true" aria-labelledby="ce-h" tabIndex={-1} ref={box} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape' && step < 2) close(); }}>
        <header>{step > 0 ? <Btn icon="back" title="One step back" onClick={() => { if (step > 1) { setAt(step - 1); return; } stopMaking(); setOn(new Set(PARTS)); setChoices({}); }} /> : <i />}<div><h2 id="ce-h">{step ? STEPS[step] : 'Copy an edit'}</h2><p>{`Step ${step + 1} of 4`}</p></div><Btn icon="close" title="Close" onClick={close} /></header>
        <i className="ce-steps" aria-hidden="true">{STEPS.map((s, i) => <i key={s} className={i <= step ? 'on' : ''} />)}</i>
        <div className="fx-over-in" ref={body}>
          {step === 0 && m.step === 'idle' && <p className="fx-small">Choose a finished video whose edit you like. Epic Cut takes it apart, you add your own shots, and get the same edit with them.</p>}
          {step === 0 && <Maker found={<i />} />}
          {step === 1 && <What on={on} setOn={(s) => { setOn(s); setChoices({}); }} />}
          {step === 2 && <Shots {...{ needs, plan, pics, choices, setChoices, use, setUse }} busy={setBusy} />}
          {step === 3 && <Sound {...{ songs, picked, setPicked, fit, setFit, keep, setKeep, late }} bpm={found!.s.bpm} />}
        </div>
        {step > 0 && <footer>{last ? <Btn kind="accent" disabled={!plan.fills.length} onClick={make}>Make my edit</Btn> : <Btn kind="primary" disabled={busy || (step === 1 ? nothing : !shots.length)} onClick={() => void forward()}>{step === 1 ? 'Next: my shots' : 'Next: sound'}</Btn>}</footer>}
      </div>
    </div>
  );
};
export const CopyEdit = () => (useMakeOpen() === 'copy' ? <Flow /> : null);
