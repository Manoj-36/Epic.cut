// Draws a text style with the same code the video uses, so a preview never lies.
import { useEffect, useRef } from 'react';
import { type TextStyle, DEFAULT_TEXT, newClip } from '../../../core/model.ts';
import { pose } from '../../../core/geometry.ts';
import { drawText, layoutText } from '../../../engine/text.ts';
import { loadFonts, onFonts } from '../../../engine/fonts.ts';
import { appBase } from '../../player.ts';
import { DPR, useSeen } from './shared.tsx';

let work: HTMLCanvasElement | null = null;
/** Paints styled text centred in a canvas, as large as fits. */
export const paintText = (cv: HTMLCanvasElement, st: TextStyle, loop = '', local = loop === 'wordpop' ? 2.9 : 1.2, W = 1080) => {
  const w = cv.width, h = cv.height, x = cv.getContext('2d')!;
  const L1 = layoutText({ ...st, size: 100 }, W), k = Math.min((w * 0.98) / (L1.w + L1.pad), (h * 0.96) / (L1.h + L1.pad), (h * 0.5) / 100);
  const L = layoutText({ ...st, size: 100 }, W, k), c = newClip('text', { text: st, animLoop: loop, dur: 3 });
  work ??= document.createElement('canvas');
  work.width = Math.ceil(L.w + L.pad * 2); work.height = Math.ceil(L.h + L.pad * 2);
  drawText(work.getContext('2d')!, L, st, c, pose(c, local), local);
  x.clearRect(0, 0, w, h);
  x.drawImage(work, (w - work.width) / 2, (h - work.height) / 2);
};

// Tiles are painted a few at a time between two pictures of the screen, so that a wall of them never holds up a finger.
const line = new Set<() => void>(); let going = false;
const turn = () => { const t0 = performance.now(); for (const f of line) { line.delete(f); f(); if (performance.now() - t0 > 7) break; } if (line.size) requestAnimationFrame(turn); else going = false; };
const soon = (f: () => void) => { line.add(f); if (!going) { going = true; requestAnimationFrame(turn); } };

export const TextPreview = ({ style, loop = '', w = 104, h = 64 }: { style: Partial<TextStyle>; loop?: string; w?: number; h?: number }) => {
  const seen = useRef(false), had = useRef(''), st = { ...DEFAULT_TEXT, ...style }, key = JSON.stringify(st) + loop, names = [st.font, st.small?.font ?? st.font];
  /** Which of its fonts are here: it is painted anew only when one of them has come. */
  const here = () => { try { return names.map((n) => +document.fonts.check(`${st.italic ? 'italic ' : ''}${st.weight} 20px "${n}"`)).join('') + [...document.fonts].filter((f) => f.status === 'loaded' && names.includes(f.family.replace(/"/g, ''))).length; } catch { return ''; } };
  const now = useRef((_?: boolean) => {}); now.current = (heard) => { const cv = r.current; if (!cv || !seen.current) return; const k = key + here(); if (heard && k === had.current) return; had.current = k; paintText(cv, st, loop); };
  const paint = useRef(() => now.current()), again = useRef(() => now.current(true));
  const r = useSeen((on) => { if (on && !seen.current) { seen.current = true; soon(paint.current); void loadFonts(appBase()).then(() => soon(again.current)); } });
  useEffect(() => { soon(paint.current); }, [key]); useEffect(() => { const off = onFonts(() => soon(again.current)); return () => { off(); line.delete(paint.current); line.delete(again.current); }; }, []);
  return <canvas ref={r} width={w * DPR()} height={h * DPR()} style={{ aspectRatio: `${w}/${h}` }} aria-hidden="true" />;
};
