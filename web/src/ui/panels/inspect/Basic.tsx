// Position, size, turn, see-through, fit, blend.
import { type Blend, type Clip, findClip } from '../../../core/model.ts';
import { anglesFor, setAngle } from '../../../core/podcast/angles.ts';
import { Btn, Chips, Section, Swatch } from '../../kit.tsx';
import { act, edit, set, settle, useStore } from '../../store.ts';
import { startDetail } from '../../stage/framing.ts';
import { KeyBar, KeySlider, change, once } from './shared.tsx';

const BLENDS: { id: Blend; name: string }[] = [{ id: 'normal', name: 'Normal' }, { id: 'screen', name: 'Screen' }, { id: 'add', name: 'Add' }, { id: 'multiply', name: 'Multiply' }, { id: 'lighten', name: 'Lighten' }, { id: 'darken', name: 'Darken' }, { id: 'overlay', name: 'Overlay' }, { id: 'softlight', name: 'Soft light' }, { id: 'hardlight', name: 'Hard light' }, { id: 'dodge', name: 'Colour dodge' }, { id: 'burn', name: 'Colour burn' }, { id: 'difference', name: 'Difference' }];
const media = (c: Clip) => c.kind === 'video' || c.kind === 'image';
const deg = (v: number) => `${Math.round(v)}°`;

/** The other cameras that recorded this moment. */
const Cameras = ({ c }: { c: Clip }) => {
  const p = useStore((s) => s.project); if (!p.angles?.length) return null; const list = anglesFor(p, c); if (list.length < 2) return null;
  return <Section title="Camera"><div className="px-wrap"><Chips items={list.map((a) => ({ id: a.angle.source, name: a.angle.name }))} value={list.find((a) => a.now)!.angle.source} onChange={(v) => { edit((q) => (setAngle(q, c.id, v) ? undefined : false)); settle(); }} /></div></Section>;
};
export const Basic = ({ c }: { c: Clip }) => {
  const cropping = useStore((s) => s.mode === 'crop');
  const layer = useStore((s) => { const k = findClip(s.project, c.id)?.track.kind; return !!k && k !== 'main' && k !== 'audio'; });
  const cropped = c.crop.l + c.crop.t + c.crop.r + c.crop.b > 0.001;
  const shape = c.kind === 'sticker' && /^(shape|draw):/.test(c.sticker!), nth = c.sticker?.startsWith('draw:') ? 1 : 2;
  return (
    <>
      <Cameras c={c} />
      <KeyBar c={c} />
      {media(c) && <div className="px-line"><Chips items={[{ id: 'contain', name: 'Fit' }, { id: 'cover', name: 'Fill' }]} value={c.fit} onChange={(v) => once((q) => { q.fit = v; }, media)} /><span className="grow" /><Btn icon="crop" on={cropping || cropped} onClick={() => set({ mode: cropping ? 'none' : 'crop' })}>{cropping ? 'Done' : 'Crop'}</Btn></div>}
      {media(c) && <div className="px-line"><Btn icon="zoomIn" onClick={() => startDetail(c)}>Close-up</Btn></div>}
      {shape && <Swatch label="Colour" value={c.sticker!.split(':')[nth] ?? '#ffffff'} onChange={(v) => change((q) => { const s = q.sticker!.split(':'); s[s[0] === 'draw' ? 1 : 2] = v; q.sticker = s.join(':'); }, 'shape', (q) => /^(shape|draw):/.test(q.sticker ?? ''))} />}
      <KeySlider c={c} prop="scale" label="Size" min={0.05} max={4} reset={1} />
      <KeySlider c={c} prop="x" label="Left to right" min={-1} max={1} step={0.002} reset={0} />
      <KeySlider c={c} prop="y" label="Up and down" min={-1} max={1} step={0.002} reset={0} />
      <KeySlider c={c} prop="rotation" label="Rotation" min={-180} max={180} step={1} reset={0} fmt={deg} parse={parseFloat} />
      <KeySlider c={c} prop="opacity" label="Opacity" min={0} max={1} reset={1} />
      <div className="row px-gap">
        <Btn icon="flipH" title="Flip left to right" on={c.flipH} onClick={() => once((q) => { q.flipH = !q.flipH; })} />
        <Btn icon="flipV" title="Flip top to bottom" on={c.flipV} onClick={() => once((q) => { q.flipV = !q.flipV; })} />
        <Btn icon="rotate" title="Turn a quarter" onClick={() => once((q) => { if (q.kf.rotation?.length) for (const k of q.kf.rotation) k.v += 90; else q.rotation = q.rotation + 90 > 180 ? q.rotation - 270 : q.rotation + 90; })} />
        <span className="grow" />
        <Btn kind="ghost" onClick={() => once((q) => { for (const k of ['x', 'y', 'scale', 'rotation', 'opacity'] as const) delete q.kf[k]; q.x = q.y = q.rotation = 0; q.scale = q.opacity = 1; q.flipH = q.flipV = false; q.crop = { l: 0, t: 0, r: 0, b: 0 }; q.blend = 'normal'; })}>Reset</Btn>
      </div>
      {layer && <Section title="Layer"><div className="ed-four"><Btn onClick={() => act.restack('top')}>To front</Btn><Btn onClick={() => act.restack('up')}>Forwards</Btn><Btn onClick={() => act.restack('down')}>Backwards</Btn><Btn onClick={() => act.restack('bottom')}>To back</Btn></div></Section>}
      <Section title="Blend"><div className="px-wrap"><Chips items={BLENDS} value={c.blend} onChange={(v) => once((q) => { q.blend = v; })} /></div></Section>
    </>
  );
};
