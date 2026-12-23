// Every text of the video in order of time, each in a field of its own: to go through a template and put in your own words.
import type { Project } from '../../core/model.ts';
import { place } from '../../core/ops.ts';
import { type TextRow, likeNeighbour, setWords, textRows } from '../../core/texts.ts';
import { Icon } from '../icons.tsx';
import { Btn } from '../kit.tsx';
import { isPhone } from '../phone.ts';
import { edit, get, player, set, settle, toast, undo, useStore, useTime } from '../store.ts';

let last: Project | null = null, rows: TextRow[] = [];
const rowsIn = (p: Project) => { if (p !== last) { last = p; const n = textRows(p); if (JSON.stringify(n) !== JSON.stringify(rows)) rows = n; } return rows; };
export const countTexts = (p: Project) => rowsIn(p).length;
export const openTexts = () => set({ texts: true, panel: 'text', ...(isPhone() ? { sheet: 'text' } : {}) });

const clock = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
const go = (r: TextRow) => { player.pause(); player.seek(r.at); const p = get().sel; if (p.length !== 1 || p[0] !== r.long) set({ sel: [r.long] }); };
const add = () => {
  const c = likeNeighbour(get().project, player.now()); player.pause(); edit((p) => { place(p, c); }); settle(); set({ sel: [c.id] }); player.seek(c.start + Math.min(c.dur / 2, (c.animIn ? c.animInDur : 0) + 0.02));
  setTimeout(() => { const e = document.querySelector<HTMLTextAreaElement>(`textarea[data-text="${c.id}"]`); e?.scrollIntoView({ block: 'center' }); e?.focus(); e?.select(); }, 60);
};

const Row = ({ r, on }: { r: TextRow; on: boolean }) => (
  <li className={`px-text${on ? ' on' : ''}`}>
    <button type="button" aria-label={`Show ${r.text} at ${clock(r.start)}`} onClick={() => go(r)}><Icon n="play" s={14} /><span>{clock(r.start)}</span></button>
    <textarea data-text={r.ids[0]} rows={Math.min(4, r.text.split('\n').length)} dir="auto" aria-label={`Words at ${clock(r.start)}`} value={r.text} onFocus={() => go(r)} onBlur={settle} onChange={(e) => { const v = e.target.value; edit((p) => setWords(p, r.ids, v), `words-${r.ids[0]}`); }} />
    <Btn icon="trash" title={`Delete ${r.text}`} onClick={() => { edit((p) => { for (const t of p.tracks) t.clips = t.clips.filter((c) => !r.ids.includes(c.id)); p.tracks = p.tracks.filter((t) => t.clips.length || t.kind === 'main'); }); settle(); set({ sel: [] }); toast('Text deleted', { action: { label: 'Undo', run: undo } }); }} />
  </li>
);
/** Which row the playhead stands in. Only this part follows the time. */
const Now = ({ all, children }: { all: TextRow[]; children: (at: string) => React.JSX.Element }) => { const t = useTime(), sel = useStore((s) => s.sel[0] ?? ''), r = all.find((q) => q.ids.includes(sel)) ?? all.filter((q) => t >= q.start && t < q.end).at(-1); return children(r?.ids[0] ?? ''); };
export const Texts = () => {
  const all = useStore((s) => rowsIn(s.project));
  return (
    <div className="px">
      <div className="px-top px-line"><Btn icon="back" title="Back to adding text" onClick={() => set({ texts: false })} /><b className="grow">{all.length === 1 ? '1 text' : `${all.length} texts`}</b><Btn icon="plus" onClick={add}>Add one here</Btn></div>
      <p className="px-hint">Type your own words. Longer ones get smaller, so they stay in their place.</p>
      <Now all={all}>{(at) => <ul className="px-texts">{all.map((r) => <Row key={r.ids[0]} r={r} on={r.ids[0] === at} />)}</ul>}</Now>
    </div>
  );
};
