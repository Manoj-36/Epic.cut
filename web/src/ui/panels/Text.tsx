// Text: one tap for plain words, ready styles, or a whole script at once.
import { useState } from 'react';
import { type Clip, DEFAULT_TEXT, newClip, newTrack, projectDuration } from '../../core/model.ts';
import { TEXT_PRESETS } from '../../core/catalog.ts';
import { place } from '../../core/ops.ts';
import { BIG, bigTitle } from '../../core/titles.ts';
import { layoutText } from '../../engine/text.ts';
import { Btn, Section } from '../kit.tsx';
import { usePhone } from '../phone.ts';
import { addClip, edit, get, player, select, set, settle, toast, useClip, useStore } from '../store.ts';
import { applyPreset } from './inspect/Words.tsx';
import { Texts, countTexts } from './Texts.tsx';
import { Hint, once, openTab } from './inspect/shared.tsx';
import { TextPreview } from './inspect/TextPreview.tsx';

const make = (p?: (typeof TEXT_PRESETS)[number], o: Partial<Clip> = {}) => newClip('text', { text: { ...DEFAULT_TEXT, ...p?.style }, animIn: p?.animIn ?? '', animLoop: p?.animLoop ?? '', ...(p?.animInDur ? { animInDur: p.animInDur } : {}), ...o });
const add = (p?: (typeof TEXT_PRESETS)[number]) => {
  if (p?.set) { // several texts at once, one step to undo
    const at = Math.max(0, player.now()), made = bigTitle(get().project, at, (st) => { const L = layoutText(st, 1e6); return { w: L.lines[0].w, h: L.h }; });
    edit((q) => { for (const c of made) place(q, c); }); select(made[0].id); player.seek(at + BIG.late + 0.05); openTab('text'); return;
  }
  addClip(make(p)); openTab('text');
};

const Bulk = () => {
  const [v, setV] = useState(''), lines = v.split('\n').map((l) => l.trim()).filter(Boolean);
  const go = () => {
    let first = '';
    edit((p) => {
      // Lines share the time from the playhead to the end of the video, but stay long enough to read.
      const from = player.now(), left = projectDuration(p) - from, each = Math.max(1.2, Math.min(4, left > 1 ? left / lines.length : 2.5)), t = newTrack('text');
      lines.forEach((text, i) => { const c = make(undefined, { start: from + i * each, dur: each, animIn: 'fade', animInDur: 0.3 }); c.text!.text = text; t.clips.push(c); first ||= c.id; });
      p.tracks.push(t);
    });
    settle(); select(first); setV(''); toast(`Added ${lines.length} text clips`);
  };
  return (
    <Section title="Many lines at once">
      <textarea className="px-area" rows={3} dir="auto" value={v} placeholder="One line for each text clip" aria-label="Lines of text" onChange={(e) => setV(e.target.value)} />
      <Btn disabled={!lines.length} icon="plus" onClick={go}>{lines.length > 1 ? `Add ${lines.length} clips` : 'Add clips'}</Btn>
      <Hint>Each line becomes its own clip, one after the other.</Hint>
    </Section>
  );
};
export const Text = () => { const n = useStore((s) => countTexts(s.project)), list = useStore((s) => s.texts); return list && n ? <Texts /> : <Adding n={n} />; };
const Adding = ({ n }: { n: number }) => {
  const c = useClip(), phone = usePhone(), can = !phone && c?.kind === 'text', on = useStore((s) => s.onClip.text) && can, to = (text: boolean) => set({ onClip: { ...get().onClip, text } });
  return (
    <div className="px">
      <div className="px-line px-first px-wide"><Btn kind="primary" icon="plus" onClick={() => add()}>Add text</Btn>{n > 0 && <Btn icon="rows" onClick={() => set({ texts: true })}>{`All texts (${n})`}</Btn>}</div>
      {!phone && <div className="fx-seg" role="group" aria-label="Where a style goes">
        <button type="button" className={on ? '' : 'on'} aria-pressed={!on} onClick={() => to(false)}>New text</button>
        <button type="button" className={on ? 'on' : ''} aria-pressed={on} disabled={!can} onClick={() => to(true)}>Selected text</button>
      </div>}
      <div className="px-presets">{TEXT_PRESETS.slice(on ? 0 : 1).map((p) => <button type="button" className="tile" key={p.id} onClick={() => (on ? once((q) => applyPreset(q, p.id), (q) => q.kind === 'text') : add(p))} aria-label={on ? `${p.name} style` : `Add ${p.name} text`}><span className="tile-pic"><TextPreview style={{ ...p.style, text: p.style.text === 'Add your words' ? p.name : p.style.text }} loop={p.animLoop} w={124} h={70} /></span></button>)}</div>
      {!on && <Bulk />}
    </div>
  );
};
