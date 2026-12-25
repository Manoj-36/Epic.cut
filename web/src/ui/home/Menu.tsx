import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Icon } from '../icons.tsx';

export interface Item { name: string; icon: string; run: () => void; hint?: string; danger?: boolean; on?: boolean }
/** A button that opens a short list of actions. Closes on a tap elsewhere or Escape, and works with the arrow keys. */
export const Menu = ({ items, label, children, side = 'end', className = '', foot }: { className?: string; foot?: ReactNode; items: Item[]; label: string; children: ReactNode; side?: 'start' | 'end' }) => {
  const [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); box.current?.querySelector('button')?.focus(); }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault(); e.stopPropagation();
      const b = [...box.current!.querySelectorAll<HTMLButtonElement>('[role=menuitem]')], i = b.indexOf(document.activeElement as HTMLButtonElement);
      b[(i + (e.key === 'ArrowDown' ? 1 : -1) + b.length) % b.length]?.focus();
    };
    addEventListener('pointerdown', away, true); addEventListener('keydown', key, true);
    return () => { removeEventListener('pointerdown', away, true); removeEventListener('keydown', key, true); };
  }, [open]);
  return (
    <div className={`menu from-${side} ${className}`} ref={box}>
      <button type="button" className="menu-open" aria-haspopup="menu" aria-expanded={open} aria-label={label} title={label} onClick={() => setOpen(!open)}>{children}</button>
      {open && <div className="menu-list" role="menu">{items.map((i) => <button type="button" role="menuitem" aria-current={i.on} key={i.name} className={i.danger ? 'danger' : ''} onClick={() => { setOpen(false); i.run(); }}><Icon n={i.icon} s={19} />{i.name}{i.hint && <small>{i.hint}</small>}</button>)}{foot && <p className="menu-foot">{foot}</p>}</div>}
    </div>
  );
};
