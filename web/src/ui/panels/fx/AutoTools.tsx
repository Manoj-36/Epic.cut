// A compact set of one-tap helpers. Each says plainly what it did, and each is one undo step.
import { useState } from 'react';
import { RATIOS, type Asset, mainTrack } from '../../../core/model.ts';
import { Btn, Chips, Section } from '../../kit.tsx';
import { Icon } from '../../icons.tsx';
import { player, primary, get, set, toast, undo, useStore } from '../../store.ts';
import { autoBeat, autoColour, autoReel, autoReframe } from './auto.ts';
import { PickMedia } from './PickMedia.tsx';

const back = { label: 'Undo', run: undo };
type Job = { name: string; at: number } | null;
const Row = ({ icon, name, about, open, onClick, busy }: { icon: string; name: string; about: string; open?: boolean; onClick: () => void; busy?: number }) => (
  <button type="button" className={`fx-tool${open ? ' on' : ''}`} aria-expanded={open} onClick={onClick} disabled={busy !== undefined}>
    <Icon n={icon} /><span><b>{name}</b><small>{busy === undefined ? about : `Working, ${Math.round(busy * 100)}%`}</small>{busy !== undefined && <i className="fx-line"><i style={{ width: `${busy * 100}%` }} /></i>}</span>
  </button>
);

let first = '';
/** Which row stands open the next time this is shown. */
export const startAuto = (id: 'beat' | 'reel' | 'frame') => { first = id; };
export const AutoTools = () => {
  const [open, setOpen] = useState(() => first), [job, setJob] = useState<Job>(null), [every, setEvery] = useState<'1' | '2' | '4'>('2'), [secs, setSecs] = useState<'10' | '15' | '30'>('15');
  const [picked, setPicked] = useState<Asset[]>(() => { const o = first; first = ''; return o === 'reel' ? get().project.assets.filter((a) => a.kind !== 'audio' && !a.builtin) : []; }), [song, setSong] = useState('');
  const songs = useStore((s) => s.project.assets).filter((a) => a.kind === 'audio'), ratio = useStore((s) => RATIOS.find((r) => r.w === s.project.width && r.h === s.project.height)?.id ?? '');
  const run = async (name: string, f: (on: (v: number) => void) => Promise<string>) => {
    if (job) return;
    player.pause(); setJob({ name, at: 0 });
    try { toast(await f((at) => setJob({ name, at })), { action: back }); setOpen(''); } catch (e) { toast((e as Error).message, { bad: true }); }
    setJob(null);
  };
  const busy = (n: string) => (job?.name === n ? job.at : undefined), flip = (n: string) => setOpen(open === n ? '' : n);
  const beat = () => { const r = autoBeat(+every); if (typeof r === 'string') toast(r); else toast(r ? `${r} ${r === 1 ? 'cut is' : 'cuts are'} now on the beat.` : 'The cuts were already on the beat.', { action: back }); };
  return (
    <Section title="Do it for me">
      <Row icon="beats" name="Cut to the beat" about="Moves every cut to the music on the timeline" open={open === 'beat'} onClick={() => flip('beat')} />
      {open === 'beat' && <div className="fx-open"><Chips value={every} onChange={setEvery} items={[{ id: '1', name: 'Every beat' }, { id: '2', name: 'Every 2 beats' }, { id: '4', name: 'Every 4 beats' }]} /><Btn kind="primary" onClick={beat}>Move the cuts</Btn></div>}
      <Row icon="motion" name="Auto motion graphics" about="Titles, pictures and small clips on the words you say" onClick={() => set({ sheet: 'motion' })} />
      <Row icon="wand" name="Make a reel" about="Finds the best moments and cuts them to a song" open={open === 'reel'} busy={busy('reel')} onClick={() => flip('reel')} />
      {open === 'reel' && !job && <div className="fx-open">
        <PickMedia value={picked} onChange={setPicked} />
        <Chips value={secs} onChange={setSecs} items={[{ id: '10', name: '10 seconds' }, { id: '15', name: '15 seconds' }, { id: '30', name: '30 seconds' }]} />
        {songs.length > 0 && <Chips value={song} onChange={setSong} items={[{ id: '', name: 'No song' }, ...songs.map((a) => ({ id: a.id, name: a.name.replace(/\.\w+$/, '') }))]} />}
        <Btn kind="primary" disabled={!picked.length} onClick={() => void run('reel', async (on) => { const n = await autoReel(picked, songs.find((a) => a.id === song) ?? null, +secs, on); player.seek(0); return `Your reel is ready: ${n} shots.`; })}>Make the reel</Btn>
        <p className="fx-small">This replaces the clips on the main track. You can undo it.</p>
      </div>}
      <Row icon="adjust" name="Fix the colors" about="Balances light and color, clip by clip" busy={busy('colour')} onClick={() => void run('colour', async () => { const c = primary(), ids = c && c.assetId ? [c.id] : mainTrack(get().project).clips.map((x) => x.id); if (!ids.length) throw new Error('Add a clip first.'); const n = await autoColour(ids); return `Colors fixed on ${n} ${n === 1 ? 'clip' : 'clips'}. Fine-tune them under Adjust.`; })} />
      <Row icon="ratio" name="Auto reframe" about="Keeps people in view in a new shape" open={open === 'frame'} busy={busy('frame')} onClick={() => flip('frame')} />
      {open === 'frame' && !job && <div className="fx-open"><div className="fx-shapes">{RATIOS.map((r) => <button type="button" key={r.id} className={r.id === ratio ? 'on' : ''} onClick={() => void run('frame', async (on) => { if (!mainTrack(get().project).clips.length) throw new Error('Add a clip first.'); const n = await autoReframe(r.id, on); return n ? `Now ${r.id}, following the person in ${n} ${n === 1 ? 'clip' : 'clips'}.` : `Now ${r.id}. No person was found, so the middle is kept.`; })}><i style={{ aspectRatio: `${r.w}/${r.h}` }} />{r.id}</button>)}</div></div>}
    </Section>
  );
};
