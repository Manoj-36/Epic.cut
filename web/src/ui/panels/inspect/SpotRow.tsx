// Where the words of captions go: all in one place, each somewhere else on the picture, or in a ready style; and in which
// letters and colours. The samples move as the captions will, laid out by the same rules.
import { useEffect, useRef } from 'react';
import { clamp, newClip } from '../../../core/model.ts';
import { pose } from '../../../core/geometry.ts';
import { type Piece, SPOT_SETS, SPOT_TONES, type SpotLook } from '../../../core/spots.ts';
import { READY, isReady, layAll } from '../../../core/readystyles.ts';
import { spread } from '../../../core/words.ts';
import { type TextLayout, drawText, layoutText } from '../../../engine/text.ts';
import { allFonts, onFonts } from '../../../engine/fonts.ts';
import { wantFont } from '../../../engine/morefonts.ts';
import { appBase } from '../../player.ts';
import { Chips } from '../../kit.tsx';
import { DPR, calm, onTick, useSeen } from './shared.tsx';

const HELLO: Record<string, string[]> = {
  kn: ['ನಮಸ್ಕಾರ', 'ಇವತ್ತು', 'ಹೊಸ', 'ವಿಷಯ'], hi: ['नमस्ते', 'आज', 'कुछ', 'नया'], ta: ['வணக்கம்', 'இன்று', 'புதிய', 'கதை'], te: ['నమస్తే', 'ఈరోజు', 'కొత్త', 'కథ'], ml: ['നമസ്കാരം', 'ഇന്ന്', 'പുതിയ', 'കഥ'], en: ['Hello', 'today', 'brand', 'new'] };
/** How large the sample is laid out, how much larger its letters are than on a video, and which throw looks well. */
const HOW: Record<string, [W: number, H: number, zoom: number, seed: number, words: number]> = { stack: [620, 400, 2.3, 9, 4], steps: [620, 400, 2.9, 4, 4], cinema: [620, 400, 4.6, 3, 4] }, ANY: [number, number, number] = [620, 400, 1.95];
const SEEDS = [26, 4, 11, 7, 5], LONG = 3.4;
let work: HTMLCanvasElement | null = null;
type Laid = { q: Piece; L: TextLayout; c: ReturnType<typeof newClip> }[];
const lay = (cv: HTMLCanvasElement, look: SpotLook, lang: string, seed: number): Laid => {
  const [W, H, zoom, own, n] = HOW[look.set] ?? [...ANY, seed, 4], k = cv.width / W, ws = (HELLO[lang] ?? HELLO.en).slice(0, n);
  const ps = layAll([{ of: 'a', words: spread(ws, 0.15, 2) }], look, own, { width: W, height: H, zoom }, (st, w) => { const l = layoutText(st, w); return { w: l.w, h: l.h, lines: l.lines.length }; });
  for (const q of ps) wantFont(q.style.font);
  return ps.map((q) => { const from = q.phrase.start, c = newClip('text', { text: q.style, animIn: q.come ?? 'type', animInDur: q.move, animOut: 'fade', animOutDur: 0.2 }); c.dur = Math.max(0.3, LONG - 0.3 - from); return { q, L: layoutText(q.style, W, k), c }; });
};
const paint = (cv: HTMLCanvasElement, laid: Laid, t: number) => {
  const x = cv.getContext('2d')!; x.clearRect(0, 0, cv.width, cv.height); work ??= document.createElement('canvas');
  // Groups that follow each other are shown one after the other, each from its own first word on.
  for (const { q, L, c } of laid) {
    const at = t - q.phrase.start; if (at < 0 || t > Math.max(q.end, LONG - 0.3) || (q.end < 2 && t >= q.end)) continue; const local = clamp(at, 0, c.dur - 0.001), p = pose(c, local);
    work.width = Math.ceil(L.w + L.pad * 2); work.height = Math.ceil(L.h + L.pad * 2); drawText(work.getContext('2d')!, L, q.style, c, p, local);
    x.globalAlpha = clamp(p.opacity, 0, 1); x.drawImage(work, (q.x + 0.5) * cv.width - work.width / 2, (q.y + 0.5) * cv.height - work.height / 2); x.globalAlpha = 1;
  }
};
const Tile = ({ look, lang, seed }: { look: SpotLook; lang: string; seed: number }) => {
  const on = useRef(false), laid = useRef<Laid | null>(null), off = useRef<() => void>(() => {}), here = useRef(false);
  const again = useRef(() => {}); again.current = () => { if (!here.current || !r.current) return; laid.current = lay(r.current, look, lang, seed); paint(r.current, laid.current, 2.4); };
  const r = useSeen((v) => {
    off.current(); off.current = () => {}; on.current = v; if (!v) return;
    if (!here.current) { here.current = true; again.current(); void allFonts(appBase()).then(() => again.current()); }
    if (!calm()) { let n = 0; off.current = onTick((t) => { if (++n % 2 && r.current && laid.current) paint(r.current, laid.current, (t + seed * 0.37) % LONG); }); }
  });
  useEffect(() => again.current(), [look.set, look.tones, lang]); useEffect(() => { let h = 0; const stop = onFonts(() => { cancelAnimationFrame(h); h = requestAnimationFrame(() => again.current()); }); return () => { stop(); cancelAnimationFrame(h); }; }, []);
  return <canvas ref={r} width={96 * DPR()} height={62 * DPR()} style={{ aspectRatio: '96/62' }} aria-hidden="true" />;
};

export const SpotRow = ({ value, lang, onChange }: { value: SpotLook; lang: string; onChange: (v: SpotLook) => void }) => {
  const ready = isReady(value.set), sets = ready ? READY : SPOT_SETS, tones = ready ? READY.find((s) => s.id === value.set)!.tones : SPOT_TONES;
  /** A ready style begins with its own colour. */
  const to = (id: string): SpotLook => ({ set: id, tones: ready && id !== value.set ? READY.find((x) => x.id === id)!.tones[0].id : value.tones });
  return <>
    <div className={`px-styles px-styles-row px-spots${ready ? ' px-ready' : ''}`} role="group" aria-label={ready ? 'Ready style' : 'Font style'}>{sets.map((s, i) => (
      <button type="button" key={s.id} aria-label={ready ? `${s.name} style` : `${s.name} fonts`} aria-pressed={value.set === s.id} className={value.set === s.id ? 'on' : ''} onClick={() => onChange(to(s.id))}><Tile look={to(s.id)} lang={lang} seed={SEEDS[i]} /><small>{s.name}</small></button>
    ))}</div>
    <div className="px-wrap px-gap"><Chips items={tones.map(({ id, name }) => ({ id, name }))} value={value.tones} onChange={(t) => onChange({ ...value, tones: t })} /></div>
  </>;
};
export type Where = 'one' | 'many' | 'ready';
export const whereOf = (v: SpotLook | null): Where => (!v ? 'one' : isReady(v.set) ? 'ready' : 'many');
export const PlaceChips = ({ value, onChange }: { value: Where; onChange: (v: Where) => void }) => <div className="px-wrap px-gap px-places"><Chips items={[{ id: 'one', name: 'One place' }, { id: 'many', name: 'Random places' }, { id: 'ready', name: 'Ready styles' }]} value={value} onChange={(v) => onChange(v as Where)} /></div>;
