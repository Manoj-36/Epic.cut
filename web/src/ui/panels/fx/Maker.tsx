// "Make a template from a video": pick or link, wait, see what was found, use it. Shown in the Templates panel and over the home screen.
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { EFFECTS, FILTERS, TRANSITIONS } from '../../../core/catalog.ts';
import { many } from '../../../core/copy.ts';
import { fmtTime } from '../../../core/model.ts';
import type { Study, Template } from '../../../core/template.ts';
import { Icon } from '../../icons.tsx';
import { WorkFace, endWork } from '../../work.tsx';
import { isPhone } from '../../phone.ts';
import { Btn, left } from '../../kit.tsx';
import { set, toast, useStore } from '../../store.ts';
import { createProject } from '../../home/storage.ts';
import { FileBtn, Pic } from './PickMedia.tsx';
import { closeMaker, goAway, layOut, rename, shows, stopMaking, studyAsset, studyFile, studyLink, tuck, useMake, useMakeOpen, useTucked } from './make.ts';
import { usePreview } from './preview.ts';
import { saveTemplate } from './saved.ts';
import '../fx.css';
import { here } from '../../home/where.ts';

export { many };
const nameOf = (id: string) => TRANSITIONS.find((t) => t.id === id)?.name ?? id, fxName = (id: string) => EFFECTS.find((t) => t.id === id)?.name ?? id;
const list = (v: string[]) => (v.length > 1 ? `${v.slice(0, -1).join(', ')} and ${v[v.length - 1]}` : v[0] ?? '');
const tally = (v: string[]) => { const m = new Map<string, number>(); for (const x of v) m.set(x, (m.get(x) ?? 0) + 1); return [...m].sort((a, b) => b[1] - a[1]); };

/** A lesson that was used, as a person would say it. */
const saidOf = (x: string) => { const [k, a, b] = x.split(':'); return k === 'cut' && b !== undefined ? `${b ? nameOf(b) : 'a plain cut'} in place of ${a ? nameOf(a) : 'a plain cut'}` : x; };
/** What the study found, in words a person would use. */
export const findings = (s: Study, t: Template): { icon: string; text: string }[] => {
  const out: { icon: string; text: string }[] = [], real = s.shots.filter((q) => !q.solid && q.same === undefined), cuts = s.shots.slice(1).filter((q) => q.same === undefined), runs = s.runs ?? [], layers = (s.layers ?? []).filter((l) => !runs.some((r) => l.layer && l.start >= r.start - 0.1 && l.start < r.end));
  for (const r of runs) out.push({ icon: 'overlay', text: r.kind === 'zoom' ? `One long zoom through ${many(r.pics, 'picture')}, each inside the next` : r.kind === 'row' ? `${many(r.pics, 'picture')} in a row that scrolls by` : `${many(r.pics, 'picture')} thrown on top of each other` });
  if (real.length || !runs.length) out.push({ icon: 'split', text: `${many(real.length, 'shot')} in ${fmtTime(s.duration)}, ${(real.reduce((a, q) => a + q.dur, 0) / Math.max(1, real.length)).toFixed(1)} seconds each on average` });
  const kinds = tally(cuts.map((c) => c.trans)).map(([id, n]) => (id ? `${nameOf(id)}${n > 1 ? ` × ${n}` : ''}` : many(n, 'plain cut')));
  if (kinds.length) out.push({ icon: 'transitions', text: kinds.slice(0, 6).join(', ') + (kinds.length > 6 ? ` and ${many(kinds.length - 6, 'more kind')}` : '') });
  const rushes = s.shots.filter((q) => q.animIn && q.animIn !== 'fade').length; if (rushes) out.push({ icon: 'anim', text: `${many(rushes, 'shot')} sliding in from black` });
  if (layers.length) {
    // Panels fill the screen together; a picture that leaves room on every side stands on top.
    const pip = layers.filter((l) => l.box.x - l.box.w / 2 > 0.02 && l.box.x + l.box.w / 2 < 0.98 && l.box.y - l.box.h / 2 > 0.02 && l.box.y + l.box.h / 2 < 0.98 && l.box.w * l.box.h < 0.92), panels = layers.length - pip.length, grows = pip.some((l, i) => i > 0 && l.box.w > pip[i - 1].box.w * 1.08);
    out.push({ icon: 'overlay', text: list([...(panels ? [`Split screen with ${many(panels, 'panel')}`] : []), ...(pip.length ? [`${many(pip.length, 'picture')} on top of the main one${pip.some((l) => l.round > 0.05) ? ', with round corners' : ''}${grows ? ', growing from one to the next' : ''}`] : [])]) });
  }
  if (s.bpm) { const share = s.beatLock ?? 0; out.push({ icon: 'beats', text: `Music at ${s.bpm} beats a minute. ${share >= 0.6 ? 'The cuts follow the beat, so they can move to the beats of your song' : 'The cuts do not follow the beat'}` }); }
  const moves = s.shots.filter((q) => Math.abs(q.zoom - 1) > 0.055 || Math.abs(q.dx) > 0.06 || Math.abs(q.dy) > 0.06).length, count = (f: (q: Study['shots'][0]) => unknown) => s.shots.filter(f).length, flash = s.shots.reduce((a, q) => a + q.flashes, 0);
  const life = [moves && `${many(moves, 'shot')} with a zoom or pan`, count((q) => q.shaky) && many(count((q) => q.shaky), 'shaky shot'), count((q) => q.ramp) && many(count((q) => q.ramp), 'speed change'), count((q) => q.freeze) && many(count((q) => q.freeze), 'frozen picture'), flash && many(flash, 'flash', 'flashes')].filter((x): x is string => !!x); if (life.length) out.push({ icon: 'anim', text: list(life) });
  const looks = tally([...s.shots, ...layers].flatMap((q) => [q.effect, q.look && 'mono']).concat((s.spans ?? []).map((x) => x.effect)).filter((x): x is string => !!x)).map(([id, n]) => `${id === 'mono' ? 'Black and white' : fxName(id)}${n > 1 ? ` × ${n}` : ''}`); if (looks.length) out.push({ icon: 'effects', text: `Looks: ${list(looks)}` });
  const f = FILTERS.find((x) => x.id === t.filter); out.push({ icon: 'filters', text: f ? `Colors close to our filter ${f.name}` : Object.values(t.adjust).some(Boolean) ? 'A light color change' : 'Natural colors' });
  if (t.texts?.length) out.push({ icon: 'text', text: s.texts ? `${many(t.texts.length, 'text')}, with style and movement: ${list(t.texts.slice(0, 3).map((w) => `“${w.text.replace(/\s+/g, ' ').slice(0, 24)}”`))}${t.texts.length > 3 ? ' and more' : ''}` : `Words in ${many(t.texts.length, 'place')}, ready for yours` });
  if (s.learned?.length) out.push({ icon: 'check', text: `From your earlier corrections: ${list(s.learned.slice(0, 4).map(saidOf))}${s.learned.length > 4 ? ' and more' : ''}` });
  if (s.bars?.kind === 'color') out.push({ icon: 'crop', text: 'Bars along the edges' }); if (s.bars?.kind === 'blur') out.push({ icon: 'background', text: 'A blurred frame round the picture' });
  return out;
};
/** What could not be copied, said plainly. */
export const gaps = (s: Study): string[] => [...(s.notes ?? []), ...(s.texts ?? []).flatMap((x) => (x.note ? [`“${x.text.slice(0, 24)}”: ${x.note}`] : [])), ...((s.full ?? 0) > s.duration + 1 ? ['This video is long, so only the first 3 minutes were studied.'] : [])];

const Screen = ({ t }: { t: Template }) => { const r = useRef<HTMLCanvasElement>(null); usePreview(r, 'template', t.id || 'new', true, t); return <div className="fx-screen" style={{ aspectRatio: t.ratio.replace(':', '/') }}><canvas ref={r} width={8} height={8} aria-label="The template with stand-in pictures" /></div>; };

/** A pasted reel: open it in its own app, save it there, come back with the file. */
const Away = ({ site, href, went }: { site: string; href: string; went: boolean }) => {
  const [back, setBack] = useState(went);
  useEffect(() => { if (!went) return; const f = () => { if (document.visibilityState === 'visible') setBack(true); }; document.addEventListener('visibilitychange', f); addEventListener('focus', f); return () => { document.removeEventListener('visibilitychange', f); removeEventListener('focus', f); }; }, [went]);
  const choose = <FileBtn accept="video/*,.mp4,.mov,.webm,.mkv,.m4v" icon="upload" kind={back ? 'primary' : 'plain'} onFiles={(f) => studyFile(f[0])}>Choose the saved video</FileBtn>;
  return (
    <div className="fx-make fx-away">
      <h3>{back ? 'Saved it? Choose it here' : `Save the reel in ${site} first`}</h3>
      <ol><li>Open the reel in {site}.</li><li>Tap <b>Share</b>, then <b>Download</b>.</li><li>Come back here and choose the saved video.</li></ol>
      {back && choose}
      <a className={`btn ${back ? 'plain' : 'primary'}`} href={href} target="_blank" rel="noopener noreferrer" onClick={() => goAway(site, href)}><Icon n="link" s={18} />{back ? `Open it again` : `Open in ${site}`}</a>
      {!back && choose}
      <Btn kind="ghost" onClick={stopMaking}>Back</Btn>
      <p className="fx-small">No Download button? It shows only on public reels whose maker allows it. You can choose any other saved video instead.</p>
    </div>
  );
};

/** A study takes a minute or more on a phone. After a few seconds its pace is known, and how long it still takes. */
const useLeft = (at: number, on: boolean) => { const from = useRef(0); if (!on) from.current = 0; else from.current ||= performance.now(); const gone = on ? (performance.now() - from.current) / 1000 : 0; return gone > 6 && at > 0.06 && at < 0.9 ? left(gone * (1 / at - 1)) : ''; };

/** `found`: another screen for what was found, in place of saving or using the template. */
export const Maker = ({ found }: { found?: ReactNode }) => {
  const m = useMake(), [link, setLink] = useState(''), videos = useStore((s) => (s.view === 'editor' ? s.project.assets : null))?.filter((a) => a.kind === 'video') ?? [];
  useEffect(() => shows(), []); const over = useMakeOpen(), aside = () => { if (over) tuck(true); else set(isPhone() ? { sheet: null } : { panel: 'media' }); };
  const soon = useLeft(m.step === 'work' ? m.at : 0, m.step === 'work' && m.how === 'study');
  useEffect(() => { if (m.step === 'work') endWork('import'); }, [m.step]); // the box that told the video is coming in makes room for this one
  const keep = (t: Template) => { const r = saveTemplate(t); if (!r.kept) toast(`This ${here()} will not keep the template after Epic Cut closes. Save it as a file too.`); return r.t; };
  if (m.step === 'work') return (
    <div className="fx-work"><WorkFace say={m.how === 'fetch' ? 'Reading the video' : m.at < 0.6 ? 'Looking at every frame' : m.at < 0.9 ? 'Working out the edit' : 'Almost there'} at={m.at} note={m.how === 'study' ? soon ? `${soon}.` : 'This happens on your device.' : m.name} />
      <div className="fx-acts"><Btn onClick={aside}>Minimize</Btn><Btn kind="ghost" onClick={stopMaking}>Stop</Btn></div></div>
  );
  if (m.step === 'found' && found) return found;
  if (m.step === 'found') { const no = gaps(m.s); return (
    <div className="fx-found">
      <Screen t={m.t} />
      <input className="fx-name" value={m.t.name} aria-label="Template name" maxLength={60} onKeyDown={(e) => e.stopPropagation()} onChange={(e) => rename(e.target.value)} />
      <ul>{findings(m.s, m.t).map((x) => <li key={x.text}><Icon n={x.icon} s={18} />{x.text}</li>)}</ul>
      {no.length > 0 && <div className="fx-gaps"><h4>Not quite the same</h4><ul>{no.map((x) => <li key={x}><Icon n="info" s={18} />{x}</li>)}</ul></div>}
      <p className="fx-small">The template holds only the edit, not the video. Grain, glow and dark corners are left out.</p>
      <div className="fx-acts"><Btn kind="primary" onClick={() => void layOut(keep(m.t))}>Use it now</Btn><Btn onClick={() => { const t = keep(m.t); toast(`${t.name} is saved under Mine.`); stopMaking(); }}>Save for later</Btn><Btn icon="close" title="Discard" onClick={stopMaking} /></div>
    </div>
  ); }
  if (m.step === 'away') return <Away site={m.site} href={m.href} went={m.went} />;
  return (
    <div className="fx-make">
      {m.step === 'stopped' && <div className="fx-stopped" role="alert"><b>{m.title}</b><p>{m.text}</p></div>}
      <FileBtn accept="video/*,.mp4,.mov,.webm,.mkv,.m4v" icon="upload" kind="primary" onFiles={(f) => studyFile(f[0])}>{m.step === 'stopped' ? 'Choose the saved video' : 'Choose a video'}</FileBtn>
      {videos.length > 0 && <><p className="fx-small">Or one from this project:</p><div className="fx-strip">{videos.map((a) => <button type="button" key={a.id} title={a.name} aria-label={`Study ${a.name}`} onClick={() => studyAsset(a)}><Pic a={a} /></button>)}</div></>}
      <form className="fx-link" onSubmit={(e) => { e.preventDefault(); if (link.trim()) { void studyLink(link); setLink(''); } }}><Icon n="link" s={18} /><input type="url" inputMode="url" autoComplete="off" placeholder="Or paste the link of a reel" aria-label="Link to a reel or a video file" value={link} onKeyDown={(e) => e.stopPropagation()} onChange={(e) => setLink(e.target.value)} /><button type="submit" disabled={!link.trim()}>Read it</button></form>
      <p className="fx-small">Copy the style of an edit, not somebody's footage, music or words.</p>
    </div>
  );
};

/** From the home screen to the ready templates: they need a project to be laid out in. */
const ready = async () => { await createProject('9:16'); set({ panel: 'templates', sheet: 'templates' }); };
/** The same steps over the home screen. */
export const MakerDialog = () => {
  const open = useMakeOpen() === 'template', hid = useTucked(), { step } = useMake(), box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!open) return; const was = document.activeElement as HTMLElement | null; box.current?.focus(); const k = (e: KeyboardEvent) => { if (e.key === 'Escape') closeMaker(); }; addEventListener('keydown', k); return () => { removeEventListener('keydown', k); was?.focus?.(); }; }, [open]);
  if (!open) return null;
  return <div className="xback" hidden={hid} onPointerDown={(e) => { if (e.target === e.currentTarget) closeMaker(); }}><div className="fx-over" role="dialog" aria-modal="true" aria-labelledby="mk-h" tabIndex={-1} ref={box}><header><h2 id="mk-h">Templates</h2><Btn icon="close" title="Close" onClick={closeMaker} /></header><div className="fx-over-in">{(step === 'idle' || step === 'stopped') && <><button type="button" className="fx-ready" onClick={() => { closeMaker(); void ready(); }}><Icon n="templates" s={22} /><span><b>Use a template</b><small>Ready ones, and yours. Just add your clips.</small></span><Icon n="next" s={18} /></button><h3 className="fx-or">Create a template</h3></>}{step !== 'away' && <p className="fx-small">Choose a finished video. You get its edit, ready for your own clips.</p>}<Maker /></div></div></div>;
};
