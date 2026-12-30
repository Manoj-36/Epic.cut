// The cover: a moment of the video, or a photo. It is the first picture of the exported file and the picture of the project at home.
import { useEffect, useState } from 'react';
import { projectDuration } from '../../core/model.ts';
import type { CoverPic } from '../../core/cover.ts';
import { Btn, Chips, Slider } from '../kit.tsx';
import { saveFile } from '../home/save.ts';
import { edit, get, importFiles, player, settle, toast, useStore } from '../store.ts';
import { AssetPic } from '../panels/inspect/AssetPic.tsx';
import { FilePick } from '../panels/inspect/FilePick.tsx';

export const CoverPanel = () => {
  const cover = useStore((s) => s.project.cover), total = useStore((s) => projectDuration(s.project)), photos = useStore((s) => s.project.assets).filter((a) => a.kind === 'image'), [tab, setTab] = useState<'video' | 'photo'>(cover?.assetId ? 'photo' : 'video'), [pic, setPic] = useState(''), [busy, setBusy] = useState(false);
  const put = (c?: CoverPic, merge = '') => { edit((p) => { if (c) p.cover = c; else delete p.cover; }, merge); if (!merge) settle(); };
  useEffect(() => { let off = false; const h = setTimeout(() => void player.remote.call<Blob>('coverAs', [320]).then((b) => { if (!off) setPic(URL.createObjectURL(b)); }, () => {}), 120); return () => { off = true; clearTimeout(h); }; }, [cover?.t, cover?.assetId]);
  useEffect(() => () => { if (pic) setTimeout(() => URL.revokeObjectURL(pic), 1000); }, [pic]); // only once the next one stands there
  const save = async () => { setBusy(true); try { const p = get().project, b = await player.remote.call<Blob>('coverAs', [Math.min(p.width, p.height)]); await saveFile(b, `${p.name.replace(/[^\p{L}\p{N} _-]+/gu, '').trim() || 'Epic Cut'} cover.png`); toast('The cover is saved as a picture.'); } catch (e) { toast((e as Error).message, { bad: true }); } finally { setBusy(false); } };
  if (total <= 0) return <p className="hint">Add a clip first.</p>;
  return (
    <div className="ed-cover">
      <div className="ed-cover-pic">{pic ? <img src={pic} alt="The cover" /> : <span />}</div>
      <div className="ed-cover-set">
        <Chips items={[{ id: 'video', name: 'From the video' }, { id: 'photo', name: 'From a photo' }]} value={tab} onChange={setTab} />
        {tab === 'video' && <Slider label="Moment" value={cover?.t ?? 0} min={0} max={Math.max(0.01, total - 0.04)} step={0.01} reset={0} fmt={(v) => v.toFixed(1)} parse={parseFloat} onChange={(t) => { put({ t }, 'cover'); player.seek(t); }} />}
        {tab === 'photo' && <><div className="px-line"><FilePick icon="plus" accept="image/*" onFiles={(f) => void importFiles(f).then((as) => { const a = as.find((x) => x.kind === 'image'); if (a) put({ assetId: a.id }); })}>{photos.length ? 'Another photo' : 'Choose a photo'}</FilePick></div>
          {photos.length > 0 && <div className="grid px-gap">{photos.map((a) => <button type="button" className={`tile${cover?.assetId === a.id ? ' on' : ''}`} key={a.id} aria-pressed={cover?.assetId === a.id} aria-label={a.name} onClick={() => put({ assetId: a.id })}><span className="tile-pic"><AssetPic a={a} /></span></button>)}</div>}</>}
      </div>
      <div className="row px-gap"><Btn icon="undo" disabled={!cover} onClick={() => put()}>Reset</Btn><Btn icon="download" disabled={busy} onClick={() => void save()}>Save as a picture</Btn></div>
    </div>
  );
};
