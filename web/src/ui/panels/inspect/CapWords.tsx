// The words of one caption as buttons. Tapping one opens it for correction in place; its time does not change.
import { type RefObject, useEffect, useRef, useState } from 'react';
import type { Clip } from '../../../core/model.ts';
import { type Word, spokenAt, tokens, wordsOf } from '../../../core/words.ts';
import { editClip, player, settle, usePlaying, useTime } from '../../store.ts';
import { setWord } from './captions.ts';

const UNSURE = 0.55;

/** Marks the word being spoken. It changes the element itself, so nothing is drawn anew while the video plays. */
const Lit = ({ box, ws, start }: { box: RefObject<HTMLDivElement | null>; ws: Word[]; start: number }) => {
  const t = useTime(), playing = usePlaying();
  useEffect(() => {
    let h = 0, last: Element | null = null;
    const f = () => { const e = box.current?.querySelector(`[data-w="${spokenAt(ws, player.now() - start)}"]`) ?? null; if (e !== last) { last?.classList.remove('lit'); e?.classList.add('lit'); last = e; } if (player.playing) h = requestAnimationFrame(f); };
    f(); return () => { cancelAnimationFrame(h); last?.classList.remove('lit'); };
  }, [playing, t, ws, start]);
  return null;
};

export const CapWords = ({ c, now, pick }: { c: Clip; now: boolean; pick: () => void }) => {
  const ws = wordsOf(c)!, [open, setOpen] = useState(-1), [draft, setDraft] = useState(''), box = useRef<HTMLDivElement>(null), live = useRef(-1);
  const show = (i: number) => { live.current = i; setOpen(i); };
  const start = (i: number) => { pick(); if (!player.playing) player.seek(c.start + Math.max(0, ws[i].start) + 0.01); setDraft(ws[i].text); show(i); };
  const save = (next = false) => {
    // Closing the field makes it lose focus, which would save a second time.
    const i = live.current, ts = tokens(draft); if (i < 0) return;
    show(-1);
    if (ts.join(' ') !== ws[i].text) { editClip(c.id, (q) => setWord(q, i, draft)); settle(); }
    // Words may have been added or taken away, so the next one is counted from what was typed.
    if (next) requestAnimationFrame(() => box.current?.querySelector<HTMLButtonElement>(`[data-w="${i + ts.length}"]`)?.click());
  };
  return (
    <div className="px-words" ref={box} dir="auto">
      {now && <Lit box={box} ws={ws} start={c.start} />}
      {ws.map((w, i) => (i === open
        ? <input key="open" className="px-word" autoFocus value={draft} dir="auto" size={Math.max(3, draft.length + 1)} aria-label={`Correct the word ${w.text}`} enterKeyHint="next" autoCapitalize="off" onFocus={(e) => e.target.select()} onChange={(e) => setDraft(e.target.value)} onBlur={() => save()}
            onKeyDown={(e) => { e.stopPropagation(); if (e.nativeEvent.isComposing) return; if (e.key === 'Enter' || (e.key === 'Tab' && !e.shiftKey)) { e.preventDefault(); save(true); } else if (e.key === 'Escape') show(-1); }} />
        : <button type="button" key={i} data-w={i} className={`px-word${(w.p ?? 1) < UNSURE ? ' unsure' : ''}`} title={(w.p ?? 1) < UNSURE ? 'Not sure about this word. Tap to correct it.' : 'Tap to correct this word'} aria-label={(w.p ?? 1) < UNSURE ? `${w.text}, not sure` : undefined} onClick={() => start(i)}>{w.text}</button>))}
    </div>
  );
};
