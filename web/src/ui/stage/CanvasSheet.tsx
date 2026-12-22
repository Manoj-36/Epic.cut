// Project shape, background and frame rate. A sheet on the phone, a popover on the desktop.
import { assetOf, mainTrack, RATIOS, type Background } from '../../core/model.ts';
import { Btn, Chips, Section, Swatch } from '../kit.tsx';
import { BackPicture } from '../edit/BackPicture.tsx';
import { edit, set, settle, useStore } from '../store.ts';

const COLOURS = ['#000000', '#ffffff', '#15171a', '#30343c', '#f2efe9', '#e8d9c5', '#c9472f', '#d9962f', '#3f7d58', '#2b8c91', '#2f5fb3', '#6f55cf', '#b04176'];
const PAIRS: [string, string][] = [['#1b2735', '#456a86'], ['#3a1c2f', '#c25b56'], ['#20313a', '#8fb8a8'], ['#f1e3cf', '#c98f6b'], ['#2a2350', '#7f6ad0'], ['#0f1113', '#4a4f57']];
const even = (n: number) => Math.round(n / 2) * 2;

export const CanvasPanel = () => {
  const size = useStore((s) => `${s.project.width}x${s.project.height}`), bg = useStore((s) => s.project.bg), fps = useStore((s) => s.project.fps);
  const src = useStore((s) => { const c = mainTrack(s.project).clips.find((q) => q.assetId), a = c && assetOf(s.project, c); return a ? `${a.width}x${a.height}` : ''; });
  const [sw, sh] = src.split('x').map(Number), k = src ? 1080 / Math.min(sw, sh) : 0;
  const all = [...(src ? [{ id: 'Original', w: even(sw * k), h: even(sh * k), hint: 'First clip' }] : []), ...RATIOS];
  const at = RATIOS.find((r) => `${r.w}x${r.h}` === size)?.id ?? (all[0].id === 'Original' && `${all[0].w}x${all[0].h}` === size ? 'Original' : '');
  const setBg = (b: Partial<Background>, merge = '') => { edit((p) => { p.bg = { ...p.bg, ...b }; }, merge); if (!merge) settle(); };
  return (
    <>
      <Section title="Shape">
        <div className="ratios">{all.map((r) => { const z = 26 / Math.max(r.w, r.h); return <button type="button" key={r.id} className={r.id === at ? 'on' : ''} aria-pressed={r.id === at} onClick={() => { edit((p) => { p.width = r.w; p.height = r.h; }); settle(); }}><i style={{ width: r.w * z, height: r.h * z }} /><b>{r.id}</b><small>{r.hint}</small></button>; })}</div>
      </Section>
      <Section title="Background">
        <Chips items={[{ id: 'color', name: 'Colour' }, { id: 'blur', name: 'Blurred video' }, { id: 'gradient', name: 'Gradient' }, { id: 'image', name: 'Picture' }]} value={bg.type} onChange={(type) => setBg({ type })} />
        {bg.type === 'color' && <><div className="dabs">{COLOURS.map((c) => <button type="button" key={c} aria-label={`Background ${c}`} aria-pressed={bg.color === c} className={bg.color === c ? 'on' : ''} style={{ background: c }} onClick={() => setBg({ color: c })} />)}</div><Swatch label="Any colour" value={bg.color} onChange={(color) => setBg({ color }, 'bg')} /></>}
        {bg.type === 'gradient' && <><div className="dabs">{PAIRS.map(([a, b]) => <button type="button" key={a} aria-label={`Gradient ${a} to ${b}`} aria-pressed={bg.color === a && bg.color2 === b} className={bg.color === a && bg.color2 === b ? 'on' : ''} style={{ background: `linear-gradient(${a}, ${b})` }} onClick={() => setBg({ color: a, color2: b })} />)}</div><Swatch label="Top" value={bg.color} onChange={(color) => setBg({ color }, 'bg')} /><Swatch label="Bottom" value={bg.color2} onChange={(color2) => setBg({ color2 }, 'bg')} /></>}
        {bg.type === 'image' && <BackPicture bg={bg} use={(assetId) => setBg({ assetId })} />}
        {bg.type === 'blur' && <p className="hint">The space around each clip shows a soft copy of it.</p>}
      </Section>
      <Section title="Frame rate"><Chips items={[24, 25, 30, 50, 60].map((n) => ({ id: String(n), name: `${n} fps` }))} value={String(fps)} onChange={(v) => { edit((p) => { p.fps = +v; }); settle(); }} /></Section>
    </>
  );
};
export const CanvasSheet = () => (
  <div className="sheet" role="dialog" aria-label="Canvas"><header><h2>Canvas</h2><Btn icon="check" title="Done" onClick={() => set({ sheet: null })} /></header><div className="sheet-body"><CanvasPanel /></div></div>
);
