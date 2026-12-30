// The teleprompter: typed words that scroll over the picture while the microphone is on.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const KEY = 'epic.prompter';
type Said = { on: boolean; text: string; pace: number };
export const prompterStart = (): Said => { try { const v = JSON.parse(localStorage.getItem(KEY) ?? ''); if (typeof v?.text === 'string') return { on: !!v.on, text: v.text, pace: +v.pace || 130 }; } catch { /* nothing kept */ } return { on: false, text: '', pace: 130 }; };
export const keepPrompter = (v: Said) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* private window */ } };

/** How far through the words a reader is after so many seconds, 0 to 1. */
export const through = (text: string, pace: number, secs: number) => { const n = text.trim().split(/\s+/).filter(Boolean).length; return n ? Math.min(1, Math.max(0, (secs * pace) / 60 / n)) : 0; };

export const Prompter = ({ text, pace, since }: { text: string; pace: number; since: number | null }) => {
  const [host] = useState(() => document.querySelector<HTMLElement>('.st-frame')), box = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    let h = 0; const f = () => { const e = box.current; if (e) e.style.transform = `translateY(${-through(text, pace, since === null ? 0 : (performance.now() - since) / 1000) * e.offsetHeight}px)`; h = requestAnimationFrame(f); }; f();
    return () => cancelAnimationFrame(h);
  }, [text, pace, since]);
  return host ? createPortal(<div className="px-prompter" aria-label="Teleprompter"><p ref={box}>{text}</p></div>, host) : null;
};
