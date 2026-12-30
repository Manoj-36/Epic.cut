// The spoken words as text. What is taken out here goes out of the video too, with its sound and what lies over it.
import { useEffect, useMemo, useRef, useState } from 'react';
import { type Clip, clipEnd, fmtTime, mainTrack, sourceTime } from '../../core/model.ts';
import { type Range, around, cutOut, fillersIn, merged, pausesIn, saidIn } from '../../core/transcript.ts';
import { spokenAt, wordsOf } from '../../core/words.ts';
import { Btn, Slider, Toggle } from '../kit.tsx';
import { Icon } from '../icons.tsx';
import { edit, get, player, settle, toast, undo, usePlaying, useStore, useTime } from '../store.ts';
import { capsOf } from '../panels/inspect/captions.ts';
import { SpeechMaker } from '../panels/inspect/SpeechMaker.tsx';

const secs = (v: number) => `${v < 10 ? v.toFixed(1) : Math.round(v)} s`, long = (rs: Range[]) => rs.reduce((n, [a, b]) => n + b - a, 0);
/** Narrows a pause to where the main clips really are quiet, so a word that was heard too short is not cut into. */
const quiet = ([a, b]: Range): Range | null => {
  const { project, sound } = get(), cs = mainTrack(project).clips, STEP = 0.02; let best: Range | null = null, from = a;
  const loud = (t: number) => { const c = cs.find((x) => t >= x.start && t < clipEnd(x)), s = c?.assetId ? sound[c.assetId]?.peaks : null; return !!s?.length && (s[Math.round(sourceTime(c!, t) * 50)] ?? 0) / 255 > 0.09; };
  for (let t = a; t <= b + 1e-6; t += STEP) if (loud(t) || t + STEP > b) { const to = loud(t) ? t - 0.04 : b; if (to > from && (!best || to - from > best[1] - best[0])) best = [from, to]; from = t + 0.06; }
  return best;
};
const cut = (rs: Range[], what: string) => { let gone = 0; edit((p) => { gone = cutOut(p, rs); }); settle(); if (gone) toast(`${what}. The video is ${secs(gone)} shorter.`, { action: { label: 'Undo', run: undo } }); };

/** Marks the word being spoken, on the element itself: nothing is drawn anew while the video plays. */
const useLit = (box: React.RefObject<HTMLDivElement | null>, caps: Clip[]) => {
  const t = useTime(), playing = usePlaying();
  useEffect(() => {
    let h = 0, last: Element | null = null;
    const f = () => { const x = player.now(), c = caps.find((k) => x >= k.start && x < clipEnd(k)), ws = c && wordsOf(c), e = c ? box.current?.querySelector(ws ? `[data-at="${c.id}/${spokenAt(ws, x - c.start)}"]` : `[data-line="${c.id}"]`) ?? null : null; if (e !== last) { last?.classList.remove('lit'); e?.classList.add('lit'); if (e && player.playing) e.scrollIntoView({ block: 'nearest' }); last = e; } if (player.playing) h = requestAnimationFrame(f); };
    f(); return () => { cancelAnimationFrame(h); last?.classList.remove('lit'); };
  }, [playing, t, caps]);
};

export const Transcript = () => {
  const project = useStore((s) => s.project), caps = useMemo(() => capsOf(project), [project]), said = useMemo(() => saidIn(caps), [caps]);
  const [pick, setPick] = useState<[number, number] | null>(null) /* first word tapped and last */, [least, setLeast] = useState(0.5), [more, setMore] = useState(false), box = useRef<HTMLDivElement>(null); useLit(box, caps);
  useEffect(() => setPick(null), [said]);
  const ums = useMemo(() => merged(fillersIn(said), 1e9), [said]), pauses = useMemo(() => (more ? pausesIn(said, least, quiet) : []), [said, least, more]);
  const at = useMemo(() => new Map(said.map((w, i) => [`${w.id}/${w.i}`, i])), [said]), a = pick ? Math.min(...pick) : -1, b = pick ? Math.max(...pick) : -1;
  if (!caps.length) return <div className="ed-said"><p className="hint">First the words are heard. Then you delete words here, and that part of the video goes with them.</p><SpeechMaker made={() => {}} /></div>;
  const tap = (i: number) => { if (pick && pick[0] === pick[1] && pick[0] === i) setPick(null); else setPick(pick && i !== pick[0] ? [pick[0], i] : [i, i]); if (!player.playing) player.seek(said[i].start + 0.01); };
  const line = (c: Clip): Range => { const ws = said.filter((w) => w.id === c.id); if (!ws.length) return [c.start, clipEnd(c)]; const i = said.indexOf(ws[0]); return around(said, i, i + ws.length - 1); };
  const shown = !project.tracks.some((t) => t.hidden && t.clips.some((c) => c.caption)), n = b - a + 1;
  return (
    <div className="ed-said">
      <div className="ed-saidtop"><Btn small icon="silence" on={more} onClick={() => setMore(!more)}>Pauses</Btn>{ums.length > 0 && <Btn small onClick={() => cut(ums, ums.length === 1 ? 'Took out one "um"' : `Took out ${ums.length} times "um"`)}>Remove "um" ({ums.length})</Btn>}</div>
      {more && <div className="ed-pauses"><Slider label="Longer than" value={least} min={0.2} max={2} step={0.1} reset={0.5} fmt={(v) => `${v.toFixed(1)} s`} parse={parseFloat} onChange={setLeast} />
        <Btn kind="accent" disabled={!pauses.length} onClick={() => cut(pauses, pauses.length === 1 ? 'Took out one pause' : `Took out ${pauses.length} pauses`)}>{pauses.length ? `Remove ${pauses.length === 1 ? 'one pause' : `${pauses.length} pauses`}, ${secs(long(pauses))}` : 'No pauses that long'}</Btn></div>}
      <div className="ed-lines" ref={box}>{caps.map((c) => { const ws = wordsOf(c); return (
        <div className="ed-line" key={c.id} data-line={c.id}>
          <button type="button" className="px-time" aria-label={`Go to ${fmtTime(c.start)}`} onClick={() => player.seek(c.start + 0.01)}>{fmtTime(c.start)}</button>
          <p dir="auto">{ws?.length ? ws.map((w, i) => { const k = at.get(`${c.id}/${i}`); return k === undefined ? null : <button type="button" key={i} data-at={`${c.id}/${i}`} className={k >= a && k <= b ? 'on' : ''} aria-pressed={k >= a && k <= b} onClick={() => tap(k)}>{w.text}</button>; }) : <span>{c.text!.text}</span>}</p>
          <button type="button" className="ed-bin" title="Delete this line and its part of the video" aria-label="Delete this line and its part of the video" onClick={() => cut([line(c)], 'Took out that line')}><Icon n="trash" s={18} /></button>
        </div>); })}</div>
      <Toggle label="Show the words on the video" value={shown} onChange={(v) => { edit((p) => { for (const t of p.tracks) if (t.clips.some((c) => c.caption)) t.hidden = !v; }); settle(); }} />
      {pick && <div className="ed-pick"><Btn small icon="play" title="Play from here" onClick={() => player.play(said[a].start)} /><span>{n === 1 ? 'Tap another word to choose up to there' : `${n} words`}</span><Btn kind="accent" icon="trash" onClick={() => { const r = around(said, a, b); setPick(null); cut([r], n === 1 ? `Took out "${said[a].text}"` : `Took out ${n} words`); }}>Delete</Btn></div>}
    </div>
  );
};
