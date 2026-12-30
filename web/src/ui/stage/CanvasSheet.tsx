// Shape of the frame and frame rate; the background has a sheet of its own. A sheet on the phone, a popover on the desktop.
import { assetOf, mainTrack, RATIOS } from '../../core/model.ts';
import { Btn, Chips, Section } from '../kit.tsx';
import { BackPanel } from './BackPanel.tsx';
import { edit, set, settle, useStore } from '../store.ts';

const even = (n: number) => Math.round(n / 2) * 2;

export const CanvasPanel = ({ back }: { back?: boolean }) => {
  const size = useStore((s) => `${s.project.width}x${s.project.height}`), fps = useStore((s) => s.project.fps);
  const src = useStore((s) => { const c = mainTrack(s.project).clips.find((q) => q.assetId), a = c && assetOf(s.project, c); return a ? `${a.width}x${a.height}` : ''; });
  const [sw, sh] = src.split('x').map(Number), k = src ? 1080 / Math.min(sw, sh) : 0;
  const all = [...(src ? [{ id: 'Original', w: even(sw * k), h: even(sh * k), hint: 'First clip' }] : []), ...RATIOS];
  const at = RATIOS.find((r) => `${r.w}x${r.h}` === size)?.id ?? (all[0].id === 'Original' && `${all[0].w}x${all[0].h}` === size ? 'Original' : '');
  return (
    <>
      <Section>
        <div className="ratios">{all.map((r) => { const z = 26 / Math.max(r.w, r.h); return <button type="button" key={r.id} className={r.id === at ? 'on' : ''} aria-pressed={r.id === at} onClick={() => { edit((p) => { p.width = r.w; p.height = r.h; }); settle(); }}><i style={{ width: r.w * z, height: r.h * z }} /><b>{r.id}</b><small>{r.hint}</small></button>; })}</div>
      </Section>
      {back && <Section title="Background"><BackPanel /></Section>}
      <Section title="Frame rate"><Chips items={[24, 25, 30, 50, 60].map((n) => ({ id: String(n), name: `${n} fps` }))} value={String(fps)} onChange={(v) => { edit((p) => { p.fps = +v; }); settle(); }} /></Section>
    </>
  );
};
export const CanvasSheet = () => (
  <div className="sheet" role="dialog" aria-label="Aspect ratio"><header><h2>Aspect ratio</h2><Btn icon="check" title="Done" onClick={() => set({ sheet: null })} /></header><div className="sheet-body"><CanvasPanel /></div></div>
);
export const BackSheet = () => (
  <div className="sheet" role="dialog" aria-label="Background"><header><h2>Background</h2><Btn icon="check" title="Done" onClick={() => set({ sheet: null })} /></header><div className="sheet-body"><BackPanel /></div></div>
);
