import type { Asset } from '../../../core/model.ts';
import { Icon } from '../../icons.tsx';
import { usePoster } from './poster.ts';
/** A file's still picture, or an icon when it has none. */
export const AssetPic = ({ a }: { a: Asset }) => {
  const p = usePoster(a);
  return p ? <img src={p} alt="" draggable={false} /> : <span className={p === undefined ? 'px-wait' : 'px-nopic'}><Icon n={a.kind === 'audio' ? 'audio' : 'media'} s={26} /></span>;
};
