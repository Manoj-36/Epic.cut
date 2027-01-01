// Where the words of captions go: all in one place, or each somewhere else on the picture, and in which letters and colours.
import { useEffect, useRef } from 'react';
import { newClip } from '../../../core/model.ts';
import { pose } from '../../../core/geometry.ts';
import { SPOT_SETS, SPOT_TONES, type SpotLook, layOut } from '../../../core/spots.ts';
import { spread } from '../../../core/words.ts';
import { drawText, layoutText } from '../../../engine/text.ts';
import { allFonts, onFonts } from '../../../engine/fonts.ts';
import { appBase } from '../../player.ts';
import { Chips } from '../../kit.tsx';
import { DPR, useSeen } from './shared.tsx';

const HELLO: Record<string, [string, string]> = { kn: ['ನಮಸ್ಕಾರ', 'ಹೇಗಿದ್ದೀರಿ'], hi: ['नमस्ते', 'कैसे हैं'], ta: ['வணக்கம்', 'நலமா'], te: ['నమస్తే', 'బాగున్నారా'], ml: ['നമസ്കാരം', 'സുഖമാണോ'], en: ['Hello', 'there'] };
let work: HTMLCanvasElement | null = null;
const W = 620, H = 400;
/** The first words of a talk, laid out by the same rules as on the video. */
const paint = (cv: HTMLCanvasElement, look: SpotLook, lang: string, seed: number) => {
  const x = cv.getContext('2d')!, k = cv.width / W, [a, b] = HELLO[lang] ?? HELLO.en, ps = layOut([{ of: 'a', words: [...spread([a], 0, 0.7), ...spread([b], 0.8, 1.5)] }], look, seed, { width: W, height: H }, (st) => { const l = layoutText(st, W * 2); return { w: l.w, h: l.h, lines: l.lines.length }; });
  x.clearRect(0, 0, cv.width, cv.height); work ??= document.createElement('canvas');
  for (const [i, q] of ps.slice(0, 2).entries()) {
    const st = { ...q.style, size: Math.min(132, (W * 0.62) / (layoutText({ ...q.style, size: 100 }, 9999).w / 100)) }, L = layoutText(st, 9999, k), c = newClip('text', { text: st, dur: 3 }); work.width = Math.ceil(L.w + L.pad * 2); work.height = Math.ceil(L.h + L.pad * 2); drawText(work.getContext('2d')!, L, st, c, pose(c, 1), 1);
    x.drawImage(work, (i ? 0.66 : 0.35) * cv.width - work.width / 2, (i ? 0.71 : 0.3) * cv.height - work.height / 2);
  }
};
const Tile = ({ look, lang, seed }: { look: SpotLook; lang: string; seed: number }) => {
  const seen = useRef(false), now = useRef(() => {}), r = useSeen((on) => { if (on && !seen.current) { seen.current = true; now.current(); void allFonts(appBase()).then(() => now.current()); } });
  now.current = () => { if (seen.current && r.current) paint(r.current, look, lang, seed); };
  useEffect(() => now.current(), [look.set, look.tones, lang]); useEffect(() => { let h = 0; const off = onFonts(() => { cancelAnimationFrame(h); h = requestAnimationFrame(() => now.current()); }); return () => { off(); cancelAnimationFrame(h); }; }, []);
  return <canvas ref={r} width={96 * DPR()} height={62 * DPR()} style={{ aspectRatio: '96/62' }} aria-hidden="true" />;
};

export const SpotRow = ({ value, lang, onChange }: { value: SpotLook | null; lang: string; onChange: (v: SpotLook | null, what: 'place' | 'look') => void; }) => <>
  {value && <>
    <div className="px-styles px-styles-row px-spots" role="group" aria-label="Font style">{SPOT_SETS.map((s, i) => (
      <button type="button" key={s.id} aria-label={`${s.name} fonts`} aria-pressed={value.set === s.id} className={value.set === s.id ? 'on' : ''} onClick={() => onChange({ ...value, set: s.id }, 'look')}><Tile look={{ set: s.id, tones: value.tones }} lang={lang} seed={[26, 4, 11, 7, 5][i]} /><small>{s.name}</small></button>
    ))}</div>
    <div className="px-wrap px-gap"><Chips items={SPOT_TONES.map(({ id, name }) => ({ id, name }))} value={value.tones} onChange={(tones) => onChange({ ...value, tones }, 'look')} /></div>
  </>}
</>;
export const PlaceChips = ({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) => <div className="px-wrap px-gap px-places"><Chips items={[{ id: 'one', name: 'One place' }, { id: 'many', name: 'Random places' }]} value={on ? 'many' : 'one'} onChange={(v) => onChange(v === 'many')} /></div>;
