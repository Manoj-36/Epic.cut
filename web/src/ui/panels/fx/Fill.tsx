// The open places of a template: numbered, with the length each one needs. Fill them one by one or all at once, in any order.
import { useState } from 'react';
import { type Asset, type Project, clipEnd } from '../../../core/model.ts';
import { type PlaceRow, adjustPlace, applyTemplate, emptyPlace, fillPlace, fillPlaces, fitOf, placesOf } from '../../../core/template.ts';
import { Icon } from '../../icons.tsx';
import { Btn, Chips, Section, Slider, Toggle } from '../../kit.tsx';
import { edit, get, importFiles, player, select, toast, undo, useStore } from '../../store.ts';
import { many } from './Maker.tsx';
import { countTexts, openTexts } from '../Texts.tsx';
import { FileBtn, Pic } from './PickMedia.tsx';

const secs = (v: number) => (v < 0.95 ? `${v.toFixed(2).replace(/0$/, '')} s` : `${v.toFixed(1)} s`);
let last: Project | null = null, rows: PlaceRow[] = [];
/** The same list for the same project, so the screen only changes when the places do. */
const placesIn = (p: Project) => { if (p !== last) { last = p; const n = placesOf(p); if (JSON.stringify(n) !== JSON.stringify(rows)) rows = n; } return rows; };

/** Which part of the chosen file is seen in a place, and from which moment on. Its length and shape belong to the template. */
const Look = ({ row }: { row: PlaceRow }) => {
  const p = useStore((s) => s.project), f = fitOf(p, row.n); if (!f) return null;
  const aim = (o: Partial<typeof f.aim>) => edit((q) => adjustPlace(q, row.n, { aim: { ...f.aim, ...o } }), `aim${row.n}`), all = (v: number) => String(Math.round(v * 100));
  return (
    <div className="fx-look">
      {f.last > 0.05 && <Slider label="Starts at" value={f.from} min={0} max={f.last} step={0.05} fmt={(v) => `${v.toFixed(1)} s`} parse={parseFloat} onChange={(v) => edit((q) => adjustPlace(q, row.n, { from: v }), `from${row.n}`)} />}
      <Slider label="Closer" value={f.aim.z} min={1} max={4} step={0.02} reset={1} fmt={(v) => `${v.toFixed(1)}×`} parse={parseFloat} onChange={(v) => aim({ z: v })} />
      {f.wide && <Slider label="Left or right" value={f.aim.x} min={0} max={1} reset={0.5} fmt={all} onChange={(v) => aim({ x: v })} />}
      {f.tall && <Slider label="Up or down" value={f.aim.y} min={0} max={1} reset={0.5} fmt={all} onChange={(v) => aim({ y: v })} />}
      {f.sound !== null && <Toggle label="Sound of this clip" value={f.sound} onChange={(v) => edit((q) => adjustPlace(q, row.n, { sound: v }))} />}
    </div>
  );
};

export const Fill = () => {
  const all = useStore((s) => placesIn(s.project)), assets = useStore((s) => s.project.assets), tpl = useStore((s) => s.project.template), sound = useStore((s) => s.sound), texts = useStore((s) => countTexts(s.project));
  const [on, setOn] = useState(0), [busy, setBusy] = useState(false);
  if (!all.length) return null;
  const open = all.filter((r) => !r.assetId), pics = assets.filter((a) => a.kind !== 'audio'), songs = assets.filter((a) => a.kind === 'audio'), row = all.find((r) => r.n === on), song = get().project.tracks.find((t) => t.kind === 'audio')?.clips[0]?.assetId ?? '';
  const spare = pics.filter((a) => !all.some((r) => r.assetId === a.id));
  const add = async (f: File[], n = 0) => {
    setBusy(true); const all = await importFiles(n ? f.slice(0, 1) : f), got = all.filter((a) => a.kind !== 'audio'); setBusy(false);
    if (all.length > got.length) toast(tpl ? 'Your song is under Music, below the places.' : 'Your song is in Audio.');
    if (got.length) put(got, n);
  };
  const put = (as: Asset[], n = 0) => {
    if (n) { edit((p) => fillPlace(p, n, as[0])); const next = all.find((r) => r.n > n && !r.assetId) ?? all.find((r) => r.n !== n && !r.assetId); setOn(next?.n ?? 0); return; }
    let used = 0; edit((p) => { used = fillPlaces(p, as); });
    if (as.length > used) toast(`${many(used, 'place')} filled. ${many(as.length - used, 'clip')} left over, in Media.`);
  };
  const show = (r: PlaceRow) => { setOn(on === r.n ? 0 : r.n); const c = get().project.tracks.flatMap((t) => t.clips).find((x) => x.id === r.ids[0]); if (c) { player.pause(); player.seek(Math.min(c.start + 0.05 + (c.animIn ? c.animInDur : 0), clipEnd(c) - 0.02)); select(c.id); } };
  /** Lays the template out again on the beats of a song, with the files that are already chosen. */
  const music = (id: string) => {
    const a = songs.find((x) => x.id === id), s = a && sound[a.id]; if (!tpl) return;
    const had = all.filter((r) => r.assetId).map((r) => [r.n, assets.find((x) => x.id === r.assetId)!] as const), moved = !!(tpl.beats && s && s.beats.length > 3);
    edit((p) => { p.tracks = p.tracks.filter((t) => t.kind !== 'audio'); applyTemplate(p, tpl, [], { music: a ?? null, beats: s?.beats, bpm: s?.bpm }); for (const [n, f] of had) if (f) fillPlace(p, n, f); });
    toast(!a ? 'The music is off.' : moved ? `The cuts now follow ${a.name.replace(/\.\w+$/, '')}.` : 'The music is on. Its beats were not clear enough to move the cuts.', { action: { label: 'Undo', run: undo } });
  };
  return (
    <Section title={open.length ? `Fill the template: ${all.length - open.length} of ${all.length}` : 'Every place is filled'}>
      <div className="fx-acts">
        <FileBtn accept="video/*,image/*" multiple icon="plus" kind={open.length ? 'primary' : 'plain'} onFiles={(f) => void add(f)}>{busy ? 'Adding…' : 'Choose clips'}</FileBtn>
        {open.length > 0 && spare.length > 0 && <Btn onClick={() => put(spare)}>{`Use ${many(spare.length, 'clip')} from Media`}</Btn>}
        {open.length > 0 && open.length < all.length && <Btn onClick={() => edit((p) => { const had = placesOf(p).filter((r) => r.assetId).map((r) => p.assets.find((a) => a.id === r.assetId)!); fillPlaces(p, had, true); })}>Repeat mine in the rest</Btn>}
        {texts > 0 && <Btn icon="text" onClick={openTexts}>{`Change the texts (${texts})`}</Btn>}
      </div>
      <p className="fx-small">{open.length ? 'Choose several at once and they go in by number, or tap a place to choose for it alone.' : 'Tap a place to change its clip.'}</p>
      <div className="fx-places" role="group" aria-label="Places">
        {all.map((r) => { const a = assets.find((x) => x.id === r.assetId); return (
          <button type="button" key={r.n} className={`fx-place${r.n === on ? ' on' : ''}${a ? '' : ' open'}`} aria-pressed={r.n === on} aria-label={`Place ${r.n}, ${secs(r.dur)}, ${a ? a.name : 'empty'}`} onClick={() => show(r)}>
            <span>{a ? <Pic key={a.id} a={a} /> : <Icon n={r.box ? 'overlay' : 'plus'} s={18} />}<i className="fx-num">{r.n}</i></span><small>{secs(r.dur)}</small>
          </button>); })}
      </div>
      {row && (
        <div className="fx-choose">
          <header><b>Place {row.n}</b><span>{secs(row.dur)}{row.box ? ', a part of the screen' : ''}</span>{row.assetId && <Btn small onClick={() => edit((p) => emptyPlace(p, row.n))}>Empty it</Btn>}</header>
          <div className="fx-strip"><FileBtn accept="video/*,image/*" icon="upload" onFiles={(f) => void add(f, row.n)}>From this device</FileBtn>{pics.map((a) => <button type="button" key={a.id} title={a.name} aria-label={`Put ${a.name} in place ${row.n}`} aria-pressed={row.assetId === a.id} className={row.assetId === a.id ? 'on' : ''} onClick={() => put([a], row.n)}><Pic a={a} />{a.kind === 'video' && a.duration < row.dur && <i>short</i>}</button>)}</div>
          {row.assetId && <Look key={row.n} row={row} />}
        </div>
      )}
      {tpl && songs.length > 0 && <><p className="fx-small">{tpl.beats ? 'Music. The cuts move onto the beats of the song you choose; changes you made to the layout start over.' : 'Music'}</p><Chips value={song} onChange={music} items={[{ id: '', name: 'No music' }, ...songs.map((a) => ({ id: a.id, name: a.name.replace(/\.\w+$/, '').slice(0, 28) }))]} /></>}
    </Section>
  );
};
