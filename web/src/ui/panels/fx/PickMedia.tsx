// Choose pictures and videos in order, from the project or from the device.
import { useEffect, useRef, useState } from 'react';
import { type Asset, fmtTime } from '../../../core/model.ts';
import { Btn } from '../../kit.tsx';
import { importFiles, player, useStore } from '../../store.ts';

const pics = new Map<string, ImageBitmap>();
/** A small picture of a file. */
export const Pic = ({ a }: { a: Asset }) => {
  const r = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let on = true; const cv = r.current!;
    const show = (b: ImageBitmap) => { if (!on) return; cv.width = b.width; cv.height = b.height; cv.getContext('2d')!.drawImage(b, 0, 0); };
    const hit = pics.get(a.id); if (hit) show(hit); else void player.remote.call<ImageBitmap | null>('frame', [a.id, Math.min(a.duration * 0.2, 2), 144]).then((b) => { if (b) { pics.set(a.id, b); show(b); } }, () => {});
    return () => { on = false; };
  }, [a.id, a.duration]);
  return <canvas ref={r} width={8} height={8} />;
};
export const FileBtn = ({ accept, multiple, onFiles, children, icon = 'plus', kind }: { accept: string; multiple?: boolean; onFiles: (f: File[]) => void; children: string; icon?: string; kind?: 'plain' | 'primary' | 'ghost' }) => {
  const r = useRef<HTMLInputElement>(null);
  return <><Btn icon={icon} kind={kind} onClick={() => r.current!.click()}>{children}</Btn><input ref={r} type="file" hidden accept={accept} multiple={multiple} onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; if (f.length) onFiles(f); }} /></>;
};

export const PickMedia = ({ value, onChange, hint }: { value: Asset[]; onChange: (a: Asset[]) => void; hint?: string }) => {
  const all = useStore((s) => s.project.assets), as = all.filter((a) => a.kind !== 'audio'), [busy, setBusy] = useState(false);
  const add = async (f: File[]) => { setBusy(true); const got = (await importFiles(f)).filter((a) => a.kind !== 'audio'); setBusy(false); onChange([...value, ...got]); };
  return (
    <div className="fx-pick">
      <div className="fx-pick-top"><FileBtn accept="video/*,image/*" multiple onFiles={(f) => void add(f)}>{busy ? 'Adding…' : 'Add files'}</FileBtn>{as.length > 1 && <Btn onClick={() => onChange(value.length === as.length ? [] : as)}>{value.length === as.length ? 'Clear' : 'Choose all'}</Btn>}</div>
      {hint && <p className="fx-small">{hint}</p>}
      {as.length > 0 && <div className="grid fx-media">{as.map((a) => { const i = value.findIndex((v) => v.id === a.id); return <button type="button" key={a.id} className={`tile${i >= 0 ? ' on' : ''}`} aria-pressed={i >= 0} title={a.name} onClick={() => onChange(i >= 0 ? value.filter((v) => v.id !== a.id) : [...value, a])}><span className="tile-pic"><Pic a={a} />{i >= 0 && <i className="fx-num">{i + 1}</i>}{a.kind === 'video' && <b>{fmtTime(a.duration)}</b>}</span></button>; })}</div>}
    </div>
  );
};
