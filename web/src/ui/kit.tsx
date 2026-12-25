// Shared controls. Every panel is made of these, so the app feels like one thing.
import { type CSSProperties, type ReactNode, useEffect, useRef } from 'react';
import { Icon } from './icons.tsx';
import { hold, settle } from './store.ts';

export const Btn = ({ icon, children, onClick, kind = 'plain', on, disabled, title, small }: { icon?: string; children?: ReactNode; onClick?: () => void; kind?: 'plain' | 'primary' | 'accent' | 'ghost' | 'danger'; on?: boolean; disabled?: boolean; title?: string; small?: boolean }) => (
  <button type="button" className={`btn ${kind}${on ? ' on' : ''}${small ? ' small' : ''}${children ? '' : ' square'}`} onClick={onClick} disabled={disabled} title={title} aria-label={children ? undefined : title} aria-pressed={on}>
    {icon && <Icon n={icon} s={small ? 18 : 20} />}{children && <span>{children}</span>}
  </button>
);

/** Slider with a filled track, a centre notch for two-way values, double-tap to reset, and a typed value. */
export const Slider = ({ label, value, min, max, step = 0.01, reset, onChange, fmt = (v) => String(Math.round(v * 100)), parse = (s) => parseFloat(s) / 100, extra }: { label: string; value: number; min: number; max: number; step?: number; reset?: number; onChange: (v: number) => void; fmt?: (v: number) => string; parse?: (s: string) => number; extra?: ReactNode }) => {
  const zero = min < 0 && max > 0 ? -min / (max - min) : 0, at = (Math.min(max, Math.max(min, value)) - min) / (max - min);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (input.current && document.activeElement !== input.current) input.current.value = fmt(value); });
  const commit = () => { const v = parse(input.current!.value); if (Number.isFinite(v)) { onChange(Math.min(max, Math.max(min, v))); settle(); } input.current!.value = fmt(value); };
  return (
    <div className="slider">
      <div className="slider-top"><label onDoubleClick={() => reset !== undefined && (onChange(reset), settle())}>{label}</label>{extra}<input ref={input} className="num" inputMode="decimal" defaultValue={fmt(value)} aria-label={`${label} value`} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); e.stopPropagation(); }} /></div>
      <input type="range" aria-label={label} min={min} max={max} step={step} value={value} style={{ '--a': `${Math.min(zero, at) * 100}%`, '--b': `${Math.max(zero, at) * 100}%` } as CSSProperties}
        onChange={(e) => onChange(+e.target.value)} onPointerDown={hold} onPointerUp={settle} onPointerCancel={settle} onDoubleClick={() => { if (reset !== undefined) { onChange(reset); settle(); } }} />
    </div>
  );
};

export const Tabs = <T extends string>({ items, value, onChange }: { items: { id: T; name: string; icon?: string }[]; value: T; onChange: (v: T) => void }) => (
  <div className="tabs" role="tablist">{items.map((t) => <button type="button" key={t.id} role="tab" aria-selected={t.id === value} className={t.id === value ? 'on' : ''} onClick={() => onChange(t.id)}>{t.icon && <Icon n={t.icon} s={18} />}{t.name}</button>)}</div>
);
export const Chips = <T extends string>({ items, value, onChange }: { items: { id: T; name: string; icon?: string }[]; value: T; onChange: (v: T) => void }) => (
  <div className="chips">{items.map((t) => <button type="button" key={t.id} aria-pressed={t.id === value} className={t.id === value ? 'on' : ''} onClick={() => onChange(t.id)}>{t.icon && <Icon n={t.icon} s={17} />}{t.name}</button>)}</div>
);
export const Toggle = ({ label, hint, value, onChange, disabled }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) => (
  <label className="toggle"><span>{label}{hint && <small>{hint}</small>}</span><input type="checkbox" role="switch" checked={value} disabled={disabled} onChange={(e) => onChange(e.target.checked)} /></label>
);
export const Swatch = ({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) => (
  <label className="swatch"><span>{label}</span><input type="color" value={value.slice(0, 7)} onChange={(e) => onChange(e.target.value)} onBlur={settle} /></label>
);
/** A picture tile in a library grid. */
export const Tile = ({ name, on, onClick, children, badge }: { name: string; on?: boolean; onClick?: () => void; children?: ReactNode; badge?: string }) => (
  <button type="button" className={`tile${on ? ' on' : ''}`} onClick={onClick} aria-pressed={on}><span className="tile-pic">{children}{badge && <b>{badge}</b>}</span><span className="tile-name">{name}</span></button>
);
export const Section = ({ title, children, right }: { title?: string; children: ReactNode; right?: ReactNode }) => (
  <section className="sec">{(title || right) && <header><h3>{title}</h3>{right}</header>}{children}</section>
);
export const Empty = ({ icon, children }: { icon: string; children: ReactNode }) => <div className="empty"><Icon n={icon} s={30} /><p>{children}</p></div>;

/** How long something still takes, as a person would say it. */
export const left = (s: number) => (s < 5 ? 'A few seconds left' : s < 55 ? `About ${Math.ceil(s / 5) * 5} seconds left` : s < 90 ? 'About a minute left' : `About ${Math.round(s / 60)} minutes left`);
