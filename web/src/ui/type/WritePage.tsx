// A page of its own for long words: the text of one clip, or all captions at once, one to a line.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Btn } from '../kit.tsx';
import './write.css';

export interface Write { title: string; text: string; hint?: string; most?: number; example?: string; go?: string; done: (v: string) => void }
let ask: Write | null = null; const subs = new Set<() => void>();
export const openWrite = (w: Write | null) => { ask = w; for (const f of subs) f(); };
export const WritePage = () => { const w = useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => ask); return w ? <Page key={w.title} w={w} /> : null; };

const Page = ({ w }: { w: Write }) => {
  const [l, setL] = useState([w.text]), [at, setAt] = useState(0), v = l[at], last = useRef(0), box = useRef<HTMLTextAreaElement>(null), [h, setH] = useState(0), most = w.most ?? 0;
  /** Letters typed in one go are one step to undo; a pause or a new line begins the next. */
  const put = (x: string, step = false) => { const s = most ? x.slice(0, most) : x, now = performance.now(), on = !step && at > 0 && now - last.current < 700 && !s.endsWith('\n'); last.current = step ? 0 : now; setL([...l.slice(0, on ? at : at + 1), s]); setAt(on ? at : at + 1); };
  const go = (k: 1 | -1) => { last.current = 0; setAt(Math.min(l.length - 1, Math.max(0, at + k))); }, shut = () => openWrite(null), done = () => { if (v !== w.text || w.go) w.done(v); shut(); };
  useEffect(() => { const e = box.current!; e.focus({ preventScroll: true }); if (w.text) e.setSelectionRange(w.text.length, w.text.length); }, []); // eslint-disable-line
  // The keyboard takes the lower part of the screen: the page ends above it.
  useEffect(() => { const q = window.visualViewport; if (!q) return; const f = () => setH(q.height < innerHeight - 60 ? q.height : 0); f(); q.addEventListener('resize', f); return () => q.removeEventListener('resize', f); }, []);
  return (
    <div className="wr-back" onPointerDown={(e) => { if (e.target === e.currentTarget) done(); }}>
      <div className="wr" role="dialog" aria-modal="true" aria-labelledby="wr-h" style={h ? { height: h, bottom: 'auto' } : undefined} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') shut(); if ((e.metaKey || e.ctrlKey) && e.key === 'z') { e.preventDefault(); go(e.shiftKey ? 1 : -1); } if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') done(); }}>
        <header><Btn icon="close" title="Close without keeping" onClick={shut} /><h2 id="wr-h">{w.title}</h2><Btn icon="undo" title="Undo" disabled={!at} onClick={() => go(-1)} /><Btn icon="redo" title="Redo" disabled={at >= l.length - 1} onClick={() => go(1)} /><Btn kind="primary" disabled={!!w.go && !v.trim()} onClick={done}>{w.go ?? 'Done'}</Btn></header>
        <textarea ref={box} value={v} dir="auto" placeholder="Type your words" aria-label="Words" onChange={(e) => put(e.target.value)} />
        {(w.hint || most > 0) && <footer><span>{w.hint}</span>{w.example && !v && <Btn small onClick={() => put(w.example!, true)}>Try an example</Btn>}{most > 0 && <b>{v.length} / {most}</b>}</footer>}
      </div>
    </div>
  );
};
