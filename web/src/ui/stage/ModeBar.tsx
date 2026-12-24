// What to do while the stage crops, masks or picks a colour. Takes the place of the transport or the phone dock.
import { assetOf } from '../../core/model.ts';
import { Btn } from '../kit.tsx';
import { get, primary, set, settle, useStore } from '../store.ts';
import { FramingBar } from './Framing.tsx';
import { setStageUi, useStageUi } from './ui.ts';
import { setCrop } from './view.ts';

const SHAPES: [string, number][] = [['Free', 0], ['Original', -1], ['9:16', 9 / 16], ['4:5', 4 / 5], ['1:1', 1], ['4:3', 4 / 3], ['16:9', 16 / 9], ['21:9', 21 / 9]];
export const ModeBar = () => {
  const mode = useStore((s) => s.mode), ratio = useStageUi((s) => s.ratio);
  const c = primary(), done = () => { settle(); set({ mode: 'none' }); };
  const shape = (r: number) => {
    const a = c && assetOf(get().project, c); if (!c || !a) return;
    const pa = a.width / a.height, want = r === -1 ? pa : r; setStageUi({ ratio: want });
    if (!want) return;
    const w = Math.min(1, want / pa), h = Math.min(1, pa / want);
    setCrop(c.id, [(1 - w) / 2, (1 - h) / 2, (1 + w) / 2, (1 + h) / 2]); settle();
  };
  if (mode === 'detail' || mode === 'match') return <FramingBar />;
  return (
    <div className="modebar">
      {mode === 'crop' ? <div className="chips" role="group" aria-label="Crop shape">{SHAPES.map(([n, r]) => <button type="button" key={n} className={r === ratio ? 'on' : ''} aria-pressed={r === ratio} onClick={() => shape(r)}>{n}</button>)}</div>
        : <p>{mode === 'mask' ? 'Drag the shape to place it' : 'Tap the colour to remove'}</p>}
      {mode === 'crop' && <Btn icon="undo" title="Reset the crop" onClick={() => { if (c) { setStageUi({ ratio: 0 }); setCrop(c.id, [0, 0, 1, 1]); settle(); } }} />}
      <Btn kind={mode === 'pick' ? 'plain' : 'primary'} onClick={done}>{mode === 'pick' ? 'Cancel' : 'Done'}</Btn>
    </div>
  );
};
