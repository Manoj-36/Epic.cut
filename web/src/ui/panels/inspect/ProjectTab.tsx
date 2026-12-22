// Settings of the whole edit, shown when no clip is selected.
import { RATIOS } from '../../../core/model.ts';
import { Chips, Section, Swatch } from '../../kit.tsx';
import { BackPicture } from '../../edit/BackPicture.tsx';
import { edit, settle, useStore } from '../../store.ts';
import { Hint } from './shared.tsx';

export const ProjectTab = () => {
  const name = useStore((s) => s.project.name), w = useStore((s) => s.project.width), h = useStore((s) => s.project.height), fps = useStore((s) => s.project.fps), bg = useStore((s) => s.project.bg);
  const now = RATIOS.find((r) => Math.abs(r.w / r.h - w / h) < 0.005)?.id;
  return (
    <>
      <label className="px-field"><span>Name</span><input value={name} maxLength={80} onChange={(e) => { const v = e.target.value; edit((p) => { p.name = v; }, 'pname'); }} onBlur={(e) => { if (!e.target.value.trim()) edit((p) => { p.name = 'Untitled'; }, 'pname'); settle(); }} /></label>
      <Section title="Shape" right={<span className="px-dim px-num">{w} x {h}</span>}>
        <div className="px-ratios">{RATIOS.map((r) => <button type="button" key={r.id} className={r.id === now ? 'on' : ''} aria-pressed={r.id === now} aria-label={`${r.id}, ${r.hint}`} onClick={() => { edit((p) => { p.width = r.w; p.height = r.h; }); settle(); }}><i style={{ aspectRatio: `${r.w}/${r.h}`, [r.w > r.h ? 'width' : 'height']: 26 }} /><b>{r.id}</b><small>{r.hint}</small></button>)}</div>
      </Section>
      <Section title="Frames a second"><Chips items={[24, 25, 30, 50, 60].map((f) => ({ id: String(f), name: String(f) }))} value={String(fps)} onChange={(v) => { edit((p) => { p.fps = +v; }); settle(); }} /></Section>
      <Section title="Background">
        <Chips items={[{ id: 'color', name: 'Colour' }, { id: 'blur', name: 'Blur' }, { id: 'gradient', name: 'Two colours' }, { id: 'image', name: 'Picture' }]} value={bg.type} onChange={(v) => { edit((p) => { p.bg.type = v; }); settle(); }} />
        {bg.type === 'image' ? <BackPicture bg={bg} use={(assetId) => { edit((p) => { p.bg.assetId = assetId; }); settle(); }} /> : bg.type === 'blur' ? <Hint>Fills the empty space with a soft copy of the clip.</Hint> : <Swatch label={bg.type === 'gradient' ? 'First colour' : 'Colour'} value={bg.color} onChange={(v) => edit((p) => { p.bg.color = v; }, 'bg1')} />}
        {bg.type === 'gradient' && <Swatch label="Second colour" value={bg.color2} onChange={(v) => edit((p) => { p.bg.color2 = v; }, 'bg2')} />}
      </Section>
    </>
  );
};
