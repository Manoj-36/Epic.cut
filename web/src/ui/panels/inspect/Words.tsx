// Everything about a text clip: the words, ready styles, font, colours and spacing.
import { useState } from 'react';
import { type Clip, type KfProp, type TextStyle } from '../../../core/model.ts';
import { FONTS, TEXT_PRESETS } from '../../../core/catalog.ts';
import { Btn, Chips, Slider, Swatch, Toggle } from '../../kit.tsx';
import { addExtra, settle, useStore } from '../../store.ts';
import { ownFont } from '../../../engine/fonts.ts';
import { FilePick } from './FilePick.tsx';
import { GBtn, KeyBar, KeySlider, KeySwatch, change, once } from './shared.tsx';
import { TextPreview } from './TextPreview.tsx';

const only = (c: Clip) => c.kind === 'text';
export const setText = (o: Partial<TextStyle>, merge = '') => { change((q) => Object.assign(q.text!, o), merge && `t-${merge}`, only); if (!merge) settle(); };

/** Puts a ready style on a clip but keeps its words. Words that need their own script keep a font that has it. */
export const applyPreset = (q: Clip, id: string) => {
  const p = TEXT_PRESETS.find((x) => x.id === id);
  if (!p || !q.text) return;
  const { text, font } = q.text;
  Object.assign(q.text, p.style, { text });
  for (const k of Object.keys(q.kf)) if (k.startsWith('text.')) delete q.kf[k as KfProp];
  if (/[\u0c80-\u0cff]/.test(text) && !/Kannada|Baloo/.test(q.text.font)) q.text.font = /Kannada|Baloo/.test(font) ? font : 'Baloo Tamma 2';
  q.animIn = p.animIn ?? ''; q.animLoop = p.animLoop ?? '';
};

type Part = 'style' | 'font' | 'colour' | 'space';
export const Words = ({ c }: { c: Clip }) => {
  const files = useStore((q) => q.project.files), own = files.filter((x) => x.kind === 'font');
  const bringFont = async (fs: File[]) => { let last = ''; for (const f of fs) { const x = await addExtra('font', f); if (x) last = x.id; } if (last) setText({ font: ownFont(last) }); };
  const t = c.text!, [part, setPart] = useState<Part>('style');
  const sung = c.animLoop === 'karaoke' || c.animLoop === 'wordpop', hollow = /^#[0-9a-f]{6}00$/i.test(t.color);
  return (
    <>
      <textarea className="px-area" rows={2} aria-label="Text" value={t.text} placeholder="Type your words" dir="auto" onChange={(e) => setText({ text: e.target.value }, 'words')} onBlur={settle} onFocus={(e) => { if (t.text === 'Add your words') e.currentTarget.select(); }} />
      <div className="px-stick"><Chips items={[{ id: 'style', name: 'Styles' }, { id: 'font', name: 'Font' }, { id: 'colour', name: 'Colour' }, { id: 'space', name: 'Layout' }]} value={part} onChange={(v) => setPart(v as Part)} /></div>
      {part === 'style' && <div className="px-styles">{TEXT_PRESETS.map((p) => <button type="button" key={p.id} title={p.name} aria-label={`${p.name} style`} onClick={() => once((q) => applyPreset(q, p.id), only)}><TextPreview style={{ ...p.style, text: p.style.text === 'Add your words' ? p.name : p.style.text }} loop={p.animLoop} w={96} h={54} /></button>)}</div>}
      {part === 'font' && <>
        <div className="px-line">
          <GBtn n="italic" title="Italic" on={t.italic} onClick={() => setText({ italic: !t.italic })} />
          <GBtn n="caps" title="Capitals" on={t.upper} onClick={() => setText({ upper: !t.upper })} />
          <span className="grow" />
          {(['left', 'center', 'right'] as const).map((a) => <GBtn key={a} n={`align${a}`} title={`Line up ${a === 'center' ? 'in the middle' : a}`} on={t.align === a} onClick={() => setText({ align: a })} />)}
        </div>
        <div className="px-fonts">{[...own.map((x) => ({ id: ownFont(x.id), name: x.name })), ...FONTS].map((f) => <button type="button" key={f.id} className={t.font === f.id ? 'on' : ''} aria-pressed={t.font === f.id} style={{ fontFamily: `"${f.id}"`, fontWeight: 700 }} onClick={() => setText({ font: f.id })}>{f.name}</button>)}</div>
        <div className="px-line"><FilePick icon="plus" small accept=".ttf,.otf,.woff,.woff2,font/*" multiple onFiles={(f) => void bringFont(f)}>Add a font file</FilePick></div>
        <KeySlider c={c} prop="text.size" label="Size" min={16} max={400} step={1} reset={88} fmt={(v) => String(Math.round(v))} parse={parseFloat} />
        <Slider label="Weight" value={t.weight} min={100} max={900} step={100} reset={700} fmt={String} parse={(v) => Math.round(parseFloat(v) / 100) * 100} onChange={(v) => setText({ weight: v }, 'weight')} />
      </>}
      {part !== 'style' && <KeyBar c={c} />}
      {part === 'colour' && <>
        {hollow ? <Swatch label="Colour" value={t.color} onChange={(v) => setText({ color: v }, 'color')} /> : <KeySwatch c={c} prop="text.color" label="Colour" />}
        {hollow && <Btn small kind="ghost" onClick={() => setText({ color: t.color.slice(0, 7) === '#000000' ? '#ffffff' : t.color.slice(0, 7) })}>Fill the letters</Btn>}
        {sung && <Swatch label="Spoken word" value={t.highlight} onChange={(v) => setText({ highlight: v }, 'hi')} />}
        <Toggle label="Two colours" value={!!t.gradient} onChange={(v) => setText({ gradient: v ? '#ff6a4d' : '' })} />
        {t.gradient && <KeySwatch c={c} prop="text.gradient" label="Lower colour" />}
        <KeySlider c={c} prop="text.stroke" label="Outline" min={0} max={0.4} step={0.005} reset={0} fmt={(v) => String(Math.round(v * 250))} parse={(s) => parseFloat(s) / 250} />
        {(t.stroke > 0 || c.kf['text.stroke']) && <KeySwatch c={c} prop="text.strokeColor" label="Outline colour" />}
        <KeySlider c={c} prop="text.shadow" label="Shadow" min={0} max={1} reset={0.35} />
        {(t.shadow > 0 || c.kf['text.shadow']) && <Swatch label="Shadow colour" value={t.shadowColor} onChange={(v) => setText({ shadowColor: v }, 'shadowc')} />}
        <Toggle label="Box behind the text" value={t.bgOn} onChange={(v) => setText({ bgOn: v })} />
        {t.bgOn && <><KeySwatch c={c} prop="text.bg" label="Box colour" /><Slider label="Round corners" value={t.bgRadius} min={0} max={1} reset={0.25} onChange={(v) => setText({ bgRadius: v }, 'bgr')} /></>}
      </>}
      {part === 'space' && <>
        <KeySlider c={c} prop="text.spacing" label="Letter spacing" min={-0.1} max={0.6} step={0.005} reset={0} />
        <KeySlider c={c} prop="text.lineHeight" label="Line height" min={0.7} max={2.2} step={0.01} reset={1.15} fmt={(v) => v.toFixed(2)} parse={parseFloat} />
      </>}
    </>
  );
};
