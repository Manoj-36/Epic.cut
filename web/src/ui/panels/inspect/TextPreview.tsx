// Draws a text style with the same code the video uses, so a preview never lies.
import { useEffect, useRef } from 'react';
import { type TextStyle, DEFAULT_TEXT, newClip } from '../../../core/model.ts';
import { pose } from '../../../core/geometry.ts';
import { drawText, layoutText } from '../../../engine/text.ts';
import { loadFonts } from '../../../engine/fonts.ts';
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

export const TextPreview = ({ style, loop = '', w = 104, h = 64 }: { style: Partial<TextStyle>; loop?: string; w?: number; h?: number }) => {
  const seen = useRef(false), st = { ...DEFAULT_TEXT, ...style }, key = JSON.stringify(st) + loop;
  const now = useRef(() => {}); now.current = () => { const cv = r.current; if (cv && seen.current) paintText(cv, st, loop); };
  const r = useSeen((on) => { if (on && !seen.current) { seen.current = true; now.current(); void loadFonts(appBase()).then(() => now.current()); } });
  useEffect(() => now.current(), [key]);
  return <canvas ref={r} width={w * DPR()} height={h * DPR()} style={{ aspectRatio: `${w}/${h}` }} aria-hidden="true" />;
};
