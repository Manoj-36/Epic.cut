// The layout of a collage: where each picture stands, the border between them, round corners, and which picture goes where.
import { LAYOUTS, MOST, addTo, cellsOf, clipsIn, lay } from '../../core/collage.ts';
import type { Project } from '../../core/model.ts';
import { Btn, Slider } from '../kit.tsx';
import { FilePick } from '../panels/inspect/FilePick.tsx';
import { edit, importFiles, set, settle, useStore } from '../store.ts';

const change = (f: (p: Project) => void, merge = '') => { edit((p) => { f(p); lay(p); }, merge); if (!merge) settle(); };
export const CollagePanel = () => {
  const g = useStore((s) => s.project.collage), n = useStore((s) => clipsIn(s.project).length);
  if (!g || n < 2) return <p className="hint">A collage needs two pictures or more.</p>;
  return (
    <div>
      <div className="ed-layouts" role="radiogroup" aria-label="Layouts">{LAYOUTS[n].map((l, i) => <button type="button" role="radio" aria-checked={l === g.layout} aria-label={`Layout ${i + 1}`} key={l} className={l === g.layout ? 'on' : ''} onClick={() => change((p) => { p.collage!.layout = l; })}><svg viewBox="0 0 100 100" aria-hidden="true">{cellsOf(l, 0.06).map(([x, y, w, h]) => <rect key={`${x} ${y}`} x={x * 100} y={y * 100} width={w * 100} height={h * 100} rx="4" />)}</svg></button>)}</div>
      <Slider label="Border" value={g.gap} min={0} max={1} reset={0.25} onChange={(v) => change((p) => { p.collage!.gap = v; }, 'collage')} />
      <Slider label="Round corners" value={g.round} min={0} max={1} reset={0} onChange={(v) => change((p) => { p.collage!.round = v; }, 'collage')} />
      <div className="row px-gap"><Btn icon="replace" onClick={() => change((p) => { const l = p.collage!.ids; l.push(l.shift()!); })}>Swap places</Btn>
        <Btn icon="background" onClick={() => set({ sheet: 'background' })}>Border color</Btn>
        {n < MOST && <FilePick icon="plus" accept="video/*,image/*" onFiles={(f) => void importFiles(f).then((as) => { change((p) => { for (const a of as) { if (!p.assets.some((x) => x.id === a.id)) p.assets.push(a); addTo(p, a.id); } }); })}>Add one</FilePick>}</div>
    </div>
  );
};
