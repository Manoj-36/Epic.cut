// Chooses the picture behind the video, from the project's own pictures or from the device.
import type { Background } from '../../core/model.ts';
import { importFiles, useStore } from '../store.ts';
import { AssetPic } from '../panels/inspect/AssetPic.tsx';
import { FilePick } from '../panels/inspect/FilePick.tsx';

export const BackPicture = ({ bg, use }: { bg: Background; use: (id: string) => void }) => {
  const assets = useStore((s) => s.project.assets), list = assets.filter((a) => a.kind === 'image');
  return (
    <>
      <div className="px-line"><FilePick icon="plus" accept="image/*" onFiles={(f) => void importFiles(f).then((as) => { const a = as.find((x) => x.kind === 'image'); if (a) use(a.id); })}>{list.length ? 'Another picture' : 'Choose a picture'}</FilePick></div>
      {list.length > 0 && <div className="grid px-gap">{list.map((a) => <button type="button" className={`tile${bg.assetId === a.id ? ' on' : ''}`} key={a.id} aria-pressed={bg.assetId === a.id} onClick={() => use(a.id)}><span className="tile-pic"><AssetPic a={a} /></span><span className="tile-name">{a.name}</span></button>)}</div>}
    </>
  );
};
