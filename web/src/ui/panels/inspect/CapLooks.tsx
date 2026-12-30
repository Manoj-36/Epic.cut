// The ready looks for captions, as small moving samples. Shown before captions are made and after.
import { TextPreview } from './TextPreview.tsx';
import { CAP_STYLES } from './captions.ts';

export const CapLooks = ({ value, row, onPick }: { value?: string; row?: boolean; onPick: (id: string) => void }) => (
  <div className={row ? 'px-styles px-styles-row' : 'px-styles'} role="group" aria-label="Caption style">{CAP_STYLES.map((s) => (
    <button type="button" key={s.id} aria-label={`${s.name} captions`} title={s.name} aria-pressed={value === undefined ? undefined : value === s.id} className={value === s.id ? 'on' : ''} onClick={() => onPick(s.id)}><TextPreview style={{ ...s.style, text: s.name }} loop={s.animLoop} w={96} h={54} /></button>
  ))}</div>
);
