// A slider that stands only on named values, for the export settings: name, a short note, a line with dots, the names.
import type { CSSProperties } from 'react';

export const Stops = ({ label, note, items, value, onChange }: { label: string; note: string; items: { v: number; name: string }[]; value: number; onChange: (v: number) => void }) => {
  const at = Math.max(0, items.findIndex((i) => i.v === value)), x = (i: number) => ({ '--x': items.length > 1 ? i / (items.length - 1) : 0 }) as CSSProperties;
  return (
    <div className="stops">
      <div><b>{label}</b><span>{note}</span></div>
      <div className="stops-line" style={{ '--at': items.length > 1 ? at / (items.length - 1) : 0 } as CSSProperties}>
        <input type="range" aria-label={label} aria-valuetext={items[at]?.name} min={0} max={Math.max(1, items.length - 1)} step={1} value={at} disabled={items.length < 2} onChange={(e) => onChange(items[+e.target.value].v)} />
        {items.map((s, i) => <i key={s.v} className={i <= at ? 'on' : ''} style={x(i)} />)}
      </div>
      {/* Phones do not move a slider by a tap on its line, so the names can be tapped too. */}
      <div className="stops-names" aria-hidden="true">{items.map((s, i) => <button type="button" tabIndex={-1} key={s.v} className={i === at ? 'on' : ''} style={x(i)} onClick={() => onChange(s.v)}>{s.name}</button>)}</div>
    </div>
  );
};
