// The person's own files: bring them in, see them, put them on the timeline.
import { useEffect, useRef, useState } from 'react';
import { type Asset, fmtTime } from '../../core/model.ts';
import { Btn, Empty } from '../kit.tsx';
import { Icon } from '../icons.tsx';
import { isPhone, usePhone } from '../phone.ts';
import { addAssets, edit, get, importFiles, onAsset, player, set, settle, toast, useStore } from '../store.ts';
import { AssetPic } from './inspect/AssetPic.tsx';
import { FilePick } from './inspect/FilePick.tsx';

const put = (as: Asset[], to?: 'overlay') => { addAssets(as, to); if (isPhone()) set({ sheet: null }); };
/** Brings files in. On an empty timeline they also go straight onto it, which is what a first import is for. */
const bring = async (files: File[]) => {
  const ok = files.filter((f) => /^(video|image|audio)\//.test(f.type) || /\.(mp4|mov|m4v|webm|mkv|mp3|m4a|wav|aac|ogg|flac|jpe?g|png|webp|gif|heic|avif)$/i.test(f.name));
  if (!ok.length) { if (files.length) toast('Epic Cut opens videos, pictures and sound files.', { bad: true }); return; }
  const empty = !get().project.tracks.some((t) => t.clips.length), as = await importFiles(ok);
  if (empty && as.length) addAssets(as, undefined, 0);
};

const Tile = ({ a, used, missing, relink }: { a: Asset; used: boolean; missing: boolean; relink: (a: Asset) => void }) => (
  <div className={`px-asset${missing ? ' missing' : ''}`} draggable={!missing} onDragStart={(e) => { e.dataTransfer.setData('application/x-epic-asset', a.id); e.dataTransfer.effectAllowed = 'copy'; }}>
    <button type="button" className="tile" title={a.name} aria-label={missing ? `${a.name}, file missing. Choose it again` : `Add ${a.name} to the timeline`} onClick={() => (missing ? relink(a) : put([a]))}>
      <span className="tile-pic"><AssetPic a={a} />{a.kind !== 'image' && <b>{fmtTime(a.duration)}</b>}{used && <i className="px-used" title="Used in this project"><Icon n="check" s={13} /></i>}{missing && <em>Find file</em>}</span>
      <span className="tile-name">{a.name.replace(/\.\w{2,4}$/, '')}</span>
    </button>
    {!missing && a.kind !== 'audio' && <button type="button" className="px-over" title="Add on top of the video" aria-label={`Add ${a.name} on top of the video`} onClick={() => put([a], 'overlay')}><Icon n="overlay" s={17} /></button>}
  </div>
);

export const Media = () => {
  const assets = useStore((s) => s.project.assets), tracks = useStore((s) => s.project.tracks), rows = useStore((s) => s.importing), phone = usePhone();
  const [over, setOver] = useState(0), [demo, setDemo] = useState<number | null>(null), [, bump] = useState(0);
  const lost = useRef<HTMLInputElement>(null), want = useRef<Asset | null>(null);
  const back = useStore((s) => s.project.bg.assetId), used = new Set([back, ...tracks.flatMap((t) => t.clips.map((c) => c.assetId))]);
  const spare = assets.filter((a) => !used.has(a.id)).length, gone = assets.filter((a) => !player.blobs.has(a.id)).length;

  useEffect(() => {
    const f = (e: ClipboardEvent) => { const el = e.target as HTMLElement; if (/^(INPUT|TEXTAREA)$/.test(el.tagName)) return; const fs = [...(e.clipboardData?.files ?? [])]; if (fs.length) { e.preventDefault(); void bring(fs); } };
    addEventListener('paste', f); return () => removeEventListener('paste', f);
  }, []);

  const sample = async () => {
    if (demo !== null) return;
    setDemo(0);
    try {
      const fs = await player.remote.call<{ name: string; blob: Blob }[]>('demo', [], ((v: number) => setDemo(v)) as never);
      const as = await importFiles(fs.map((f) => ({ ...f, builtin: true })));
      if (as.length) { addAssets(as); if (isPhone()) set({ sheet: null }); }
    } catch (e) { toast((e as Error).message || 'The sample clips could not be made here.', { bad: true }); }
    setDemo(null);
  };
  const relink = (a: Asset) => { want.current = a; lost.current!.click(); };
  const found = async (f: File) => {
    const a = want.current!;
    try { await player.restore(a, f); for (const g of onAsset) g(a, f); bump((n) => n + 1); if (f.size !== a.size) toast('This file is not the same as before, so cuts may land in other places.'); } catch (e) { toast((e as Error).message, { bad: true }); }
  };

  const files = (e: React.DragEvent) => e.dataTransfer.types.includes('Files');
  return (
    <div className={`px px-drop${over ? ' over' : ''}`} onDragEnter={(e) => { if (files(e)) { e.preventDefault(); setOver((n) => n + 1); } }} onDragOver={(e) => { if (files(e)) e.preventDefault(); }} onDragLeave={(e) => { if (files(e)) setOver((n) => Math.max(0, n - 1)); }} onDrop={(e) => { if (files(e)) { e.preventDefault(); setOver(0); void bring([...e.dataTransfer.files]); } }}>
      <div className="px-line px-first">
        <FilePick kind="primary" icon="plus" accept="video/*,image/*,audio/*" multiple onFiles={(fs) => void bring(fs)}>Add files</FilePick>
        <Btn icon="wand" disabled={demo !== null} onClick={() => void sample()}>{demo === null ? (assets.length ? 'Samples' : 'Try sample clips') : `Making clips ${Math.round(demo * 100)}%`}</Btn>
      </div>
      {demo !== null && <div className="px-bar"><i style={{ transform: `scaleX(${demo})` }} /></div>}
      {rows.map((r, i) => <div className="px-row" key={i}><span className="px-spin" /><span className="px-cut">{r.name}</span><span className="px-dim">Reading</span></div>)}
      {gone > 0 && <p className="px-hint">{gone === 1 ? 'One file is' : `${gone} files are`} missing on this device. Tap it to choose the file again.</p>}
      {assets.length > 0 ? <div className="px-assets">{assets.map((a) => <Tile key={a.id} a={a} used={used.has(a.id)} missing={!player.blobs.has(a.id)} relink={relink} />)}</div>
        : !rows.length && demo === null && <Empty icon="media">{phone ? 'Add videos, pictures or sound from this phone. They stay on it.' : 'Drop videos, pictures or sound here, paste them, or add files. They stay on this device.'}</Empty>}
      {spare > 0 && <div className="px-line px-gap"><Btn small kind="ghost" onClick={() => { edit((p) => { const u = new Set([p.bg.assetId, ...p.tracks.flatMap((t) => t.clips.map((c) => c.assetId))]); p.assets = p.assets.filter((a) => u.has(a.id)); }); settle(); toast(spare === 1 ? 'Removed 1 file from this project' : `Removed ${spare} files from this project`); }}>Remove {spare} unused</Btn></div>}
      <input ref={lost} type="file" hidden accept="video/*,image/*,audio/*" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void found(f); }} />
    </div>
  );
};
