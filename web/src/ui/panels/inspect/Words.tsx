// Everything about a text clip: the words, ready styles, font, colours and spacing.
import { useEffect, useMemo, useState } from 'react';
import { type Clip, type KfProp, type TextStyle } from '../../../core/model.ts';
import { wantFont } from '../../../engine/morefonts.ts';
import { FONTS, HAS_KANNADA, TEXT_PRESETS } from '../../../core/catalog.ts';
import { Btn, Chips, Slider, Swatch, Toggle } from '../../kit.tsx';
import { usePhone } from '../../phone.ts';
import { addExtra, edit, get, player, set, settle, toast, useStore } from '../../store.ts';
import { fontId, onFonts, ownFont } from '../../../engine/fonts.ts';
import { forgetLetters, lacking } from '../../../engine/fontfile.ts';
import { FilePick } from './FilePick.tsx';
import { GBtn, KeyBar, KeySlider, KeySwatch, change, once } from './shared.tsx';
import { TextPreview } from './TextPreview.tsx';

const only = (c: Clip) => c.kind === 'text';
/** Fetches a font when its name in the list comes into sight. */
const look = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { wantFont((e.target as HTMLElement).dataset.font!); look!.unobserve(e.target); } }, { rootMargin: '40px' });
const shownFont = (e: HTMLElement | null) => { if (e) look?.observe(e); };

export const setText = (o: Partial<TextStyle>, merge = '') => { change((q) => Object.assign(q.text!, o), merge && `t-${merge}`, only); if (!merge) settle(); };

/** Puts a ready style on a clip but keeps its words. Words that need their own script keep a font that has it. */
export const applyPreset = (q: Clip, id: string) => {
  const p = TEXT_PRESETS.find((x) => x.id === id);
  if (!p || !q.text) return;
  const { text, font } = q.text;
  Object.assign(q.text, p.style, { text });
  for (const k of Object.keys(q.kf)) if (k.startsWith('text.')) delete q.kf[k as KfProp];
  if (/[\u0c80-\u0cff]/.test(text) && !HAS_KANNADA.test(q.text.font)) q.text.font = HAS_KANNADA.test(font) ? font : 'Baloo Tamma 2';
  q.animIn = p.animIn ?? ''; q.animLoop = p.animLoop ?? '';
};

/** What a person should know about the font in use: that it is gone from this device, or that it lacks letters of the text. */
const FontNote = ({ font, text, own }: { font: string; text: string; own: { id: string; name: string }[] }) => {
  const [n, again] = useState(0); useEffect(() => onFonts(() => { forgetLetters(); again((v) => v + 1); }), []);
  const id = fontId(font), mine = own.find((x) => x.id === id), gone = !!id && !(mine && player.blobs.has(id));
  const none = useMemo(() => (gone ? [] : lacking(font, text)), [font, text, gone, n]);
  const replace = async (fs: File[]) => { const x = await addExtra('font', fs[0]); if (!x) return; edit((p) => { for (const t of p.tracks) for (const c of t.clips) if (c.text?.font === font) c.text.font = ownFont(x.id); }); settle(); toast('The font is back in every text that uses it'); };
  if (gone) return <div className="px-hint" role="status"><p>The font {mine ? `“${mine.name}”` : 'of this text'} is not on this device. Another one stands in, here and in the export.</p><FilePick icon="plus" small accept=".ttf,.otf,.woff,.woff2,font/*" onFiles={(f) => void replace(f)}>Choose the font file again</FilePick></div>;
  if (!none.length) return null;
  return <p className="px-hint" role="status">{`This font has no ${none.slice(0, 6).join(' ')}${none.length > 6 ? ' …' : ''}. Another font draws ${none.length > 1 ? 'those letters' : 'that letter'}.`}</p>;
};

type Part = 'style' | 'font' | 'colour' | 'space';
export const Words = ({ c }: { c: Clip }) => {
  const files = useStore((q) => q.project.files), own = files.filter((x) => x.kind === 'font');
  const bringFont = async (fs: File[]) => { let last = ''; for (const f of fs) { const x = await addExtra('font', f); if (x) last = x.id; } if (last) setText({ font: ownFont(last) }); };
  const t = c.text!, phone = usePhone(), [at, setPart] = useState<Part>(phone ? 'style' : 'font'), part = !phone && at === 'style' ? 'font' : at;
  const styles = () => set({ panel: 'text', texts: false, onClip: { ...get().onClip, text: true } }); // on a computer they are in the library on the left, once
  const sung = c.animLoop === 'karaoke' || c.animLoop === 'wordpop', hollow = /^#[0-9a-f]{6}00$/i.test(t.color);
  return (
    <>
      <textarea className="px-area" rows={2} aria-label="Text" value={t.text} placeholder="Type your words" dir="auto" onChange={(e) => setText({ text: e.target.value }, 'words')} onBlur={settle} onFocus={(e) => { if (t.text === 'Add your words') e.currentTarget.select(); }} />
      <div className="px-stick"><Chips items={[{ id: 'style', name: 'Styles' }, { id: 'font', name: 'Font' }, { id: 'colour', name: 'Colour' }, { id: 'space', name: 'Layout' }]} value={part} onChange={(v) => (v === 'style' && !phone ? styles() : setPart(v as Part))} /></div>
      {part === 'style' && <div className="px-styles">{TEXT_PRESETS.map((p) => <button type="button" key={p.id} title={p.name} aria-label={`${p.name} style`} onClick={() => once((q) => applyPreset(q, p.id), only)}><TextPreview style={{ ...p.style, text: p.style.text === 'Add your words' ? p.name : p.style.text }} loop={p.animLoop} w={96} h={54} /></button>)}</div>}
      {part === 'font' && <>
        <div className="px-line">
          <GBtn n="italic" title="Italic" on={t.italic} onClick={() => setText({ italic: !t.italic })} />
          <GBtn n="caps" title="Capitals" on={t.upper} onClick={() => setText({ upper: !t.upper })} />
          <span className="grow" />
          {(['left', 'center', 'right'] as const).map((a) => <GBtn key={a} n={`align${a}`} title={`Line up ${a === 'center' ? 'in the middle' : a}`} on={t.align === a} onClick={() => setText({ align: a })} />)}
        </div>
        <FontNote font={t.font} text={t.text} own={own} />
        <div className="px-fonts">{[...own.map((x) => ({ id: ownFont(x.id), name: x.name })), ...FONTS].map((f) => <button type="button" key={f.id} ref={shownFont} data-font={f.id} className={t.font === f.id ? 'on' : ''} aria-pressed={t.font === f.id} style={{ fontFamily: `"${f.id}"`, fontWeight: 700 }} onClick={() => setText({ font: f.id })}>{f.name}{fontId(f.id) && <small style={{ display: 'block', fontWeight: 400, overflow: 'hidden', whiteSpace: 'nowrap' }} aria-hidden="true">{t.text.trim().slice(0, 14)}</small>}</button>)}</div>
        <div className="px-line"><FilePick icon="plus" small accept=".ttf,.otf,.woff,.woff2,font/*" multiple onFiles={(f) => void bringFont(f)}>Add a font file</FilePick></div>
        <KeySlider c={c} prop="text.size" label="Size" min={16} max={400} step={1} reset={88} fmt={(v) => String(Math.round(v))} parse={parseFloat} />
        <Slider label="Weight" value={t.weight} min={100} max={900} step={100} reset={700} fmt={String} parse={(v) => Math.round(parseFloat(v) / 100) * 100} onChange={(v) => setText({ weight: v }, 'weight')} />
      </>}
      {part !== 'style' && <KeyBar c={c} />}
      {part === 'colour' && <>
        {hollow ? <Swatch label="Colour" value={t.color} onChange={(v) => setText({ color: v }, 'color')} /> : <KeySwatch c={c} prop="text.color" label="Colour" />}
        {hollow && <Btn small kind="ghost" onClick={() => setText({ color: t.color.slice(0, 7) === '#000000' ? '#ffffff' : t.color.slice(0, 7) })}>Fill the letters</Btn>}
        {sung && <Swatch label="Spoken word" value={t.highlight} onChange={(v) => setText({ highlight: v }, 'hi')} />}
        <Toggle label="Two colours" value={!!t.gradient} onChange={(v) => setText({ gradient: v ? '#ff6a3d' : '' })} />
        {t.gradient && <KeySwatch c={c} prop="text.gradient" label="Lower colour" />}
        <KeySlider c={c} prop="text.stroke" label="Outline" min={0} max={0.4} step={0.005} reset={0} fmt={(v) => String(Math.round(v * 250))} parse={(s) => parseFloat(s) / 250} />
        {(t.stroke > 0 || c.kf['text.stroke']) && <KeySwatch c={c} prop="text.strokeColor" label="Outline colour" />}
        <KeySlider c={c} prop="text.shadow" label="Shadow" min={0} max={1} reset={0.35} />
        {(t.shadow > 0 || c.kf['text.shadow']) && <Swatch label="Shadow colour" value={t.shadowColor} onChange={(v) => setText({ shadowColor: v }, 'shadowc')} />}
        <Toggle label="Box behind the text" value={t.bgOn} onChange={(v) => setText({ bgOn: v })} />
        {t.bgOn && <><KeySwatch c={c} prop="text.bg" label="Box colour" /><Toggle label="Fill the whole picture" value={!!t.bgFull} onChange={(v) => setText({ bgFull: v || undefined })} /><Slider label="Round corners" value={t.bgRadius} min={0} max={1} reset={0.25} onChange={(v) => setText({ bgRadius: v }, 'bgr')} /></>}
      </>}
      {part === 'space' && <>
        <KeySlider c={c} prop="text.spacing" label="Letter spacing" min={-0.1} max={0.6} step={0.005} reset={0} />
        <KeySlider c={c} prop="text.lineHeight" label="Line height" min={0.7} max={2.2} step={0.01} reset={1.15} fmt={(v) => v.toFixed(2)} parse={parseFloat} />
        <Toggle label="Keep its place" hint="Longer words get smaller instead of growing over what is around them." value={!!t.keep} onChange={(v) => setText({ keep: v ? t.text : '' })} />
      </>}
    </>
  );
};
