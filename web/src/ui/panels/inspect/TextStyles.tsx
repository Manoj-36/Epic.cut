// The Styles tab: a row of ready looks, then the parts of a text one at a time, each with a row of colours and its sliders.
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { type Clip, type KfProp, type TextStyle, clamp, hasProp, keyed } from '../../../core/model.ts';
import * as ops from '../../../core/ops.ts';
import { TEXT_STYLES, dress, wears } from '../../../core/textlooks.ts';
import { Icon } from '../../icons.tsx';
import { Btn, Slider, Toggle } from '../../kit.tsx';
import { usePhone } from '../../phone.ts';
import { settle } from '../../store.ts';
import { setText } from './Words.tsx';
import { Diamond, GBtn, Hint, KeyBar, KeySlider, change, localOf, once, useLocal } from './shared.tsx';
import { TextPreview } from './TextPreview.tsx';
import { lastingText, splitText } from './textacts.ts';

const only = (c: Clip) => c.kind === 'text';
const TONES = ['#ffffff', '#c8ccd2', '#7d838c', '#3a3f47', '#000000', '#ff3b30', '#ff2d6f', '#ff7ab0', '#ffc2d8', '#ff7a1a', '#ffb02e', '#ffd91a', '#fff3a8', '#b7f03a', '#3ddc6b', '#0f9d58', '#0b5d3b', '#5cf2c4', '#22d3ee', '#7cc8ff', '#1f7aff', '#12265e', '#4338ca', '#9a4dff', '#d9b8ff', '#c026d3', '#6d1f2f', '#7a4a21', '#d9a066', '#f4e6c8'];
type Dropper = new () => { open(): Promise<{ sRGBHex: string }> };
/** A row of colours: none, one of your own, one from the screen where the browser can, and the ready ones. */
export const Tones = ({ label, value, onChange, none, extra }: { label: string; value: string /* '' for none */; onChange: (v: string, live?: boolean) => void; none?: () => void; extra?: ReactNode }) => {
  const now = value.slice(0, 7).toLowerCase(), Drop = (globalThis as { EyeDropper?: Dropper }).EyeDropper, row = useRef<HTMLDivElement>(null), own = !!now && !TONES.includes(now);
  useEffect(() => { const r = row.current, e = r?.querySelector<HTMLElement>('.on'); if (r && e) r.scrollLeft = e.offsetLeft - r.clientWidth / 2 + e.offsetWidth / 2; }, []);
  return (
    <div className="tx-tones" role="group" aria-label={label}>
      <div className="tx-label"><span>{label}</span>{extra}</div>
      <div className="tx-dots" ref={row} onWheel={(e) => { if (!e.deltaX) e.currentTarget.scrollLeft += e.deltaY; }}>
        {none && <button type="button" className={`tx-dot tx-no${now ? '' : ' on'}`} aria-label={`No ${label.toLowerCase()}`} title="None" aria-pressed={!now} onClick={none}><Icon n="ban" s={22} /></button>}
        <label className={`tx-dot tx-mix${own ? ' on' : ''}`} title="Your own color"><i style={own ? { background: now } : undefined} /><input type="color" aria-label={`${label}, your own`} value={now || '#ffffff'} onChange={(e) => onChange(e.target.value, true)} onBlur={settle} /></label>
        {Drop && <button type="button" className="tx-dot" aria-label={`${label} from the screen`} title="Pick a color from the screen" onClick={() => void new Drop().open().then((r) => onChange(r.sRGBHex)).catch(() => { /* closed without a color */ })}><Icon n="dropper" s={20} /></button>}
        {TONES.map((x) => <button type="button" key={x} className={`tx-dot${x === now ? ' on' : ''}`} aria-label={`${label} ${x}`} aria-pressed={x === now} onClick={() => onChange(x)}><i style={{ background: x }} /></button>)}
      </div>
    </div>
  );
};
/** A row of colours for a value that can change over time. */
const KeyTones = ({ c, prop, label, none, off, also }: { c: Clip; prop: KfProp; label: string; none?: () => void; off?: boolean; also?: (q: Clip) => void }) => {
  const l = useLocal(c), v = off ? '' : `#${Math.round(keyed(c, prop, l)).toString(16).padStart(6, '0')}`;
  return <Tones label={label} value={v} none={none} extra={off ? undefined : <Diamond c={c} prop={prop} label={label} />} onChange={(x, live) => { change((q) => { also?.(q); if (hasProp(q, prop)) ops.setProp(q, prop, parseInt(x.slice(1, 7), 16), localOf(q)); }, prop, only); if (!live) settle(); }} />;
};
const pct = (v: number) => String(Math.round(v * 100));
const PARTS = ['Text', 'Stroke', 'Glow', 'Background', 'Shadow', 'Curve', 'Spacing', 'Bold italic', 'Case'] as const;
type Part = (typeof PARTS)[number];
let kept: Part = 'Text';

export const Styles = ({ c }: { c: Clip }) => {
  const t = c.text!, phone = usePhone(), [part, setPart_] = useState<Part>(kept), setPart = (p: Part) => { kept = p; setPart_(p); }, hollow = /^#[0-9a-f]{6}00$/i.test(t.color), sung = ['karaoke', 'wordpop', 'sing'].includes(c.animLoop);
  const put = <K extends 'glow' | 'cast' | 'depth' | 'line2'>(k: K, base: NonNullable<TextStyle[K]>, o: Partial<NonNullable<TextStyle[K]>> | null, live = false) => { change((q) => { if (!o) delete q.text![k]; else q.text![k] = { ...base, ...q.text![k], ...o } as TextStyle[K]; }, live ? `t-${k}` : '', only); if (!live) settle(); };
  const drop = (q: Clip, ...ks: KfProp[]) => { for (const k of ks) delete q.kf[k]; };
  const glow = { color: '#ff2da0', power: 0.6, range: 0.5 }, cast = { color: '#000000', opacity: 0.8, blur: 0.2, far: 0.2, angle: 45 }, depth = { color: '#1f6bff', far: 0.4, angle: 55 }, line2 = { color: '#ffd91a', wide: 0.05 };
  const letters = t.upper ? 'AA' : t.letters === 'lower' ? 'aa' : t.letters === 'title' ? 'Aa' : '-';
  const solid = (q: Clip) => { delete q.text!.fill; delete q.text!.bevel; if (/^#[0-9a-f]{6}00$/i.test(q.text!.color)) q.text!.color = '#ffffff'; };
  return (
    <>
      <div className="tx-ready" role="group" aria-label="Ready styles" onWheel={(e) => { if (!e.deltaX) e.currentTarget.scrollLeft += e.deltaY; }}>
        {[null, ...TEXT_STYLES].map((x) => { const on = x ? wears(t, x.style, 'both') : false; return <button type="button" key={x?.id ?? 'none'} className={on ? 'on' : ''} aria-pressed={on} aria-label={x?.name ?? 'No style'} title={x?.name ?? 'None'} onClick={() => once((q) => { dress(q.text!, x?.style ?? null, 'both'); for (const k of Object.keys(q.kf)) if (/^text\.(color|gradient|stroke|strokeColor|shadow|bg)$/.test(k)) delete q.kf[k as KfProp]; }, only)}>{x ? <TextPreview style={{ weight: 800, text: 'Aa', ...x.style }} w={52} h={47} /> : <Icon n="ban" s={22} />}</button>; })}
      </div>
      <div className="tx-row tx-parts" role="group" aria-label="Parts of the style" onWheel={(e) => { if (!e.deltaX) e.currentTarget.scrollLeft += e.deltaY; }}>{PARTS.map((p) => <button type="button" key={p} className={p === part ? 'on' : ''} aria-pressed={p === part} onClick={(e) => { setPart(p); const b = e.currentTarget, r = b.parentElement!; r.scrollTo({ left: b.offsetLeft - (r.clientWidth - b.offsetWidth) / 2, behavior: 'smooth' }); }}>{p}</button>)}</div>
      <KeyBar c={c} />
      {part === 'Text' && <>
        <KeyTones c={c} prop="text.color" label="Color" off={hollow || !!t.fill} also={solid} />
        {t.fill && <Hint>The letters wear an effect of several colors. Pick a color to take it off.</Hint>}
        {sung && <Tones label="Spoken word" value={t.highlight} onChange={(v, live) => { setText({ highlight: v }, 'hi'); if (!live) settle(); }} />}
        <KeySlider c={c} prop="text.size" label="Size" min={16} max={400} step={1} reset={88} fmt={(v) => String(Math.round(v))} parse={parseFloat} />
        <Slider label="Opacity" value={t.opacity ?? 1} min={0} max={1} reset={1} fmt={pct} onChange={(v) => setText({ opacity: v > 0.995 ? undefined : v }, 'see')} />
        <Toggle label="Two colors" value={!!t.gradient && !t.fill} onChange={(v) => { change((q) => { solid(q); q.text!.gradient = v ? '#ff6a3d' : ''; }, '', only); settle(); }} />
        {t.gradient && !t.fill && <KeyTones c={c} prop="text.gradient" label="Lower color" />}
        {!phone && <div className="px-line px-two"><Btn small icon="lasting" onClick={() => lastingText(c.id)}>Lasting text</Btn><Btn small icon="lines" onClick={() => splitText(c.id)}>Auto split</Btn></div>}
      </>}
      {part === 'Stroke' && <>
        <KeyTones c={c} prop="text.strokeColor" label="Stroke" off={!t.stroke && !c.kf['text.stroke']} none={() => once((q) => { q.text!.stroke = 0; drop(q, 'text.stroke', 'text.strokeColor'); }, only)} also={(q) => { if (!q.text!.stroke) q.text!.stroke = 0.08; }} />
        {(t.stroke > 0 || c.kf['text.stroke']) && <KeySlider c={c} prop="text.stroke" label="Thickness" min={0} max={0.4} step={0.005} reset={0.08} fmt={(v) => String(Math.round(v * 250))} parse={(s) => parseFloat(s) / 250} />}
        <Tones label="Second stroke" value={t.line2?.color ?? ''} none={() => put('line2', line2, null)} onChange={(color, live) => put('line2', line2, { color }, live)} />
        {t.line2 && <Slider label="Second thickness" value={t.line2.wide} min={0.01} max={0.25} step={0.005} reset={0.05} fmt={(v) => String(Math.round(v * 400))} parse={(s) => parseFloat(s) / 400} onChange={(wide) => put('line2', line2, { wide }, true)} />}
        <Slider label="Worn print" value={t.worn ?? 0} min={0} max={1} reset={0} fmt={pct} onChange={(v) => setText({ worn: v < 0.01 ? undefined : v }, 'worn')} />
      </>}
      {part === 'Glow' && <>
        <Tones label="Glow" value={t.glow?.color ?? ''} none={() => put('glow', glow, null)} onChange={(color, live) => put('glow', glow, { color }, live)} />
        {t.glow && <><Slider label="Intensity" value={t.glow.power} min={0} max={1} reset={0.6} onChange={(power) => put('glow', glow, { power }, true)} /><Slider label="Range" value={t.glow.range} min={0} max={1} reset={0.5} onChange={(range) => put('glow', glow, { range }, true)} /></>}
      </>}
      {part === 'Background' && <>
        <KeyTones c={c} prop="text.bg" label="Background" off={!t.bgOn} none={() => once((q) => { dress(q.text!, { color: q.text!.color, gradient: q.text!.gradient }, 'plate'); drop(q, 'text.bg'); }, only)} also={(q) => { q.text!.bgOn = true; }} />
        {t.bgOn && <>
          <Slider label="Opacity" value={t.bgOpacity ?? 1} min={0} max={1} reset={1} fmt={pct} onChange={(v) => setText({ bgOpacity: v > 0.995 ? undefined : v }, 'bgo')} />
          {t.plate ? <div className="px-line"><button type="button" className="btn plain" onClick={() => once((q) => { delete q.text!.plate; }, only)}><span>Plain box instead of the bubble</span></button></div> : <>
            <Slider label="Round corners" value={t.bgRadius} min={0} max={1} reset={0.25} onChange={(v) => setText({ bgRadius: v }, 'bgr')} />
            <Slider label="Width" value={t.bgW ?? 0.32} min={0} max={1} reset={0.32} onChange={(v) => setText({ bgW: v }, 'bgw')} />
            <Slider label="Height" value={t.bgH ?? 0.192} min={0} max={1} reset={0.192} onChange={(v) => setText({ bgH: v }, 'bgh')} />
            <Toggle label="Fill the whole picture" value={!!t.bgFull} onChange={(v) => setText({ bgFull: v || undefined })} /></>}
        </>}
      </>}
      {part === 'Shadow' && <>
        <Tones label="Shadow" value={t.cast?.color ?? ''} none={() => put('cast', cast, null)} onChange={(color, live) => put('cast', cast, { color }, live)} />
        {t.cast && <><Slider label="Opacity" value={t.cast.opacity} min={0} max={1} reset={0.8} fmt={pct} onChange={(opacity) => put('cast', cast, { opacity }, true)} /><Slider label="Blur" value={t.cast.blur} min={0} max={1} reset={0.2} onChange={(blur) => put('cast', cast, { blur }, true)} />
          <Slider label="Distance" value={t.cast.far} min={0} max={1} reset={0.2} onChange={(far) => put('cast', cast, { far }, true)} /><Slider label="Angle" value={t.cast.angle} min={-180} max={180} step={1} reset={45} fmt={(v) => `${Math.round(v)}°`} parse={parseFloat} onChange={(angle) => put('cast', cast, { angle }, true)} /></>}
        <KeySlider c={c} prop="text.shadow" label="Soft shadow all round" min={0} max={1} reset={0.35} />
        {(t.shadow > 0 || c.kf['text.shadow']) && <Tones label="Soft shadow color" value={t.shadowColor} onChange={(v, live) => { setText({ shadowColor: v }, 'shadowc'); if (!live) settle(); }} />}
        <Tones label="3D side" value={t.depth?.color ?? ''} none={() => put('depth', depth, null)} onChange={(color, live) => put('depth', depth, { color }, live)} />
        {t.depth && <><Slider label="Depth" value={t.depth.far} min={0} max={1} reset={0.4} onChange={(far) => put('depth', depth, { far }, true)} /><Slider label="Direction" value={t.depth.angle} min={-180} max={180} step={1} reset={55} fmt={(v) => `${Math.round(v)}°`} parse={parseFloat} onChange={(angle) => put('depth', depth, { angle }, true)} /></>}
      </>}
      {part === 'Curve' && <>
        <Toggle label="Curve" value={!!t.bend} onChange={(v) => setText({ bend: v ? 0.5 : undefined, ...(v ? { upright: undefined } : {}) })} />
        {t.bend !== undefined && t.bend !== 0 && <Slider label="Intensity" value={t.bend} min={-1} max={1} reset={0.5} onChange={(v) => setText({ bend: Math.abs(v) < 0.015 ? 0.015 : v }, 'bend')} />}
        <Hint>To the right the words arch up, to the left they hang down.</Hint>
      </>}
      {part === 'Spacing' && <>
        <div className="px-line">
          {(['left', 'center', 'right'] as const).map((a) => <GBtn key={a} n={`align${a}`} title={`Line up ${a === 'center' ? 'in the middle' : a}`} on={t.align === a} onClick={() => setText({ align: a })} />)}
          <span className="grow" /><button type="button" className={`btn plain${t.upright ? ' on' : ''}`} aria-pressed={!!t.upright} onClick={() => setText({ upright: t.upright ? undefined : true, ...(t.upright ? {} : { bend: undefined }) })}><span>Top to bottom</span></button>
        </div>
        <KeySlider c={c} prop="text.spacing" label="Character" min={-0.1} max={0.6} step={0.005} reset={0} />
        <KeySlider c={c} prop="text.lineHeight" label="Line" min={0.6} max={3} step={0.01} reset={1.15} fmt={(v) => v.toFixed(2)} parse={parseFloat} />
        <Toggle label="Keep its place" hint="Longer words get smaller instead of growing over what is around them." value={!!t.keep} onChange={(v) => setText({ keep: v ? t.text : '' })} />
      </>}
      {part === 'Bold italic' && <>
        <div className="tx-big" role="group" aria-label="Bold, italic, underline">
          <button type="button" className={t.weight >= 600 ? 'on' : ''} aria-label="Bold" aria-pressed={t.weight >= 600} onClick={() => setText({ weight: t.weight >= 600 ? 400 : 700 })}><b>B</b></button>
          <button type="button" className={t.italic ? 'on' : ''} aria-label="Italic" aria-pressed={t.italic} onClick={() => setText({ italic: !t.italic })}><i>I</i></button>
          <button type="button" className={t.underline ? 'on' : ''} aria-label="Underline" aria-pressed={!!t.underline} onClick={() => setText({ underline: !t.underline || undefined })}><u>U</u></button>
        </div>
        <Slider label="Weight" value={t.weight} min={100} max={900} step={100} reset={700} fmt={String} parse={(v) => clamp(Math.round(parseFloat(v) / 100) * 100, 100, 900)} onChange={(v) => setText({ weight: v }, 'weight')} />
      </>}
      {part === 'Case' && <div className="tx-big" role="group" aria-label="Letter case">{([['-', 'As typed'], ['AA', 'All capitals'], ['aa', 'Small letters'], ['Aa', 'First letters large']] as const).map(([k, name]) => <button type="button" key={k} className={letters === k ? 'on' : ''} aria-label={name} title={name} aria-pressed={letters === k} onClick={() => setText({ upper: k === 'AA', letters: k === 'aa' ? 'lower' : k === 'Aa' ? 'title' : undefined })}>{k === '-' ? '—' : k}</button>)}</div>}
    </>
  );
};
