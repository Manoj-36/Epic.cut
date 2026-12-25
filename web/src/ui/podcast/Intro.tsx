// "Make an intro": the best moments of a finished podcast, about a minute long. Two steps: how long, then the moments that
// were found, each of which can be heard and changed for another one. See docs/podcast-mode.md, "One-minute intro".
import { useEffect, useRef, useState } from 'react';
import { type Project, clipEnd, fmtTime, twin } from '../../core/model.ts';
import { type Heard, type Moment, type Why, dropIntro, hearEdit, introAlone, introInFront, introNow, pickIntro } from '../../core/podcast/intro.ts';
import { addProject, flush, openProject } from '../home/storage.ts';
import { Icon } from '../icons.tsx';
import { Btn, Chips } from '../kit.tsx';
import { edit, get, listen, listening, player, set, settle, toast } from '../store.ts';
import { closePodcast, useIntroOpen } from './open.ts';
import '../panels/fx.css';
import '../copy/copy.css';
import './podcast.css';

const LENGTHS = [{ id: '30', name: '30 s' }, { id: '45', name: '45 s' }, { id: '60', name: '1 min' }, { id: '90', name: '1 min 30 s' }];
const WHY: Record<Why, string> = { laugh: 'Everybody laughs', loud: 'Said with energy', question: 'Ends with a question', calm: 'A complete thought' };
const pause = () => new Promise((ok) => setTimeout(ok, 30));

const Flow = () => {
  const [secs, setSecs] = useState('60'), [work, setWork] = useState(''), [found, setFound] = useState<Moment[] | null>(null), [not, setNot] = useState<[number, number][]>([]), [plays, setPlays] = useState(-1);
  const box = useRef<HTMLDivElement>(null), base = useRef<{ p: Project; h: Heard; lead: number } | null>(null), stop = useRef(0), alive = useRef(true);
  useEffect(() => { const was = document.activeElement as HTMLElement | null; box.current?.focus(); alive.current = true; return () => { alive.current = false; clearInterval(stop.current); player.pause(); was?.focus?.(); }; }, []);

  const quiet = () => { clearInterval(stop.current); player.pause(); setPlays(-1); };
  const find = async (without: [number, number][]) => {
    quiet(); setWork('Looking for the best moments'); await pause();
    try {
      if (!base.current) {
        const now = get().project, p = twin(now), lead = introNow(p); dropIntro(p);
        const ids = new Set(p.tracks.flatMap((t) => t.clips.filter((c) => c.kind === 'audio' || t.kind === 'main').map((c) => c.assetId))), ears = p.assets.filter((a) => ids.has(a.id) && (a.hasAudio || a.kind === 'audio')); for (const a of ears) listen(a);
        await Promise.all(ears.map((a) => listening.get(a.id))); if (!alive.current) return;
        const h = hearEdit(p, (id) => get().sound[id]?.peaks); if (!h) { toast('Nobody can be heard on this timeline, so there are no moments to choose from.', { bad: true }); return; } base.current = { p, h, lead };
      }
      const ms = pickIntro(base.current.h, { length: Number(secs), not: without }); if (!alive.current) return;
      if (!ms.length) { toast(without.length ? 'There is no other moment that fits.' : 'This talk is too short for an intro.', { bad: true }); return; } setNot(without); setFound(ms);
    } finally { if (alive.current) setWork(''); }
  };
  const hear = (i: number) => {
    const m = found![i], b = base.current!; if (plays === i) { quiet(); return; } quiet(); setPlays(i); player.seek(b.lead + m.a); void player.play();
    stop.current = window.setInterval(() => { if (player.now() >= b.lead + m.b || !player.playing) quiet(); }, 60);
  };
  const front = () => { quiet(); let len = 0; edit((p) => { len = introInFront(p, found!); }); settle(); closePodcast(); player.seek(0); set({ sel: [] }); toast(`The intro is in front of the episode, ${Math.round(len)} s long.`); };
  const alone = async () => {
    quiet(); setWork('Making the project');
    try { const { p } = base.current!, q = introAlone(p, found!, `${p.name} intro`); q.from = 'podcast'; await flush(); await addProject(q); closePodcast(); await openProject(q.id); toast(`This is "${q.name}". The episode is still among your projects.`); } catch (e) { console.error(e); if (alive.current) setWork(''); toast('The project could not be made. Try it again.', { bad: true }); }
  };
  const total = found?.reduce((s, m) => s + m.b - m.a, 0) ?? 0, p = base.current?.p;
  const says = (m: Moment) => p?.tracks.flatMap((t) => t.clips.filter((c) => c.caption && c.text && c.start < m.b - 0.3 && clipEnd(c) > m.a + 0.3)).sort((a, b) => a.start - b.start).map((c) => c.text!.text).join(' ') ?? '';
  return (
    <div className="xback ce-back">
      <div className="fx-over ce pod" role="dialog" aria-modal="true" aria-labelledby="pod-h" tabIndex={-1} ref={box} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape' && !work) closePodcast(); }}>
        <header><i /><div><h2 id="pod-h">{found ? 'Your intro' : 'Make an intro'}</h2></div><Btn icon="close" title="Close" onClick={closePodcast} /></header>
        <div className="fx-over-in">
          {work ? <div className="pod-work" role="status"><i className="pod-busy" /><p>{work}</p></div>
            : !found ? <>
              <p className="pod-say">A short intro makes people want to hear the rest. Epic Cut picks strong moments from all over the episode: laughter, raised voices, questions, whole thoughts. You can change every one of them.</p>
              <h3 className="pod-h">How long should it be?</h3><Chips items={LENGTHS} value={secs} onChange={setSecs} /></>
            : <>
              <p className="pod-say">{`${found.length} moments, ${Math.round(total)} s. The strongest one comes first.`}</p>
              <ol className="pod-moments">{found.map((m, i) => { const said = says(m); return (
                <li key={m.a}><Btn icon={plays === i ? 'pause' : 'play'} title={plays === i ? 'Stop' : `Listen to moment ${i + 1}`} onClick={() => hear(i)} /><span><b>{said || WHY[m.why]}</b><small>{`${said ? `${WHY[m.why]}, ` : ''}at ${fmtTime(m.a)}, ${Math.round(m.b - m.a)} s`}</small></span><Btn onClick={() => void find([...not, [m.a, m.b]])}>Another one</Btn></li>); })}</ol>
              {Number(secs) > total * 1.15 && <p className="pod-note"><Icon n="info" s={17} />The episode is short, so the intro is shorter too.</p>}</>}
        </div>
        {!work && <footer>{!found ? <Btn kind="accent" onClick={() => void find([])}>Find the moments</Btn> : <div className="pod-end"><Btn onClick={() => { quiet(); setFound(null); setNot([]); }}>Change the length</Btn><Btn onClick={() => void alone()}>Make it a project of its own</Btn><Btn kind="accent" onClick={front}>Put it in front</Btn></div>}</footer>}
      </div>
    </div>
  );
};
export const Intro = () => (useIntroOpen() ? <Flow /> : null);
