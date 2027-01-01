// The text sheet: the words on top, then six tabs: Templates, Fonts, Styles, Effects, Animations, Bubbles. On a phone the tick beside the words closes it.
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { type Clip, DEFAULT_TEXT, type TextStyle } from '../../../core/model.ts';
import { Toggle } from '../../kit.tsx';
import { Icon } from '../../icons.tsx';
import { openWrite } from '../../type/WritePage.tsx';
import { addExtra, edit, editClip, player, settle, toast } from '../../store.ts';
import { fontId, onFonts, ownFont } from '../../../engine/fonts.ts';
import { forgetLetters, lacking } from '../../../engine/fontfile.ts';
import { Animate } from './Anim.tsx';
import { FilePick } from './FilePick.tsx';
import { capsOf } from './captions.ts';
import { change, openTab, reach } from './shared.tsx';
import { ArtWall, BubbleWall, FontWall, TemplateWall } from './TextShelf.tsx';
import { Styles } from './TextStyles.tsx';
import './text.css';

export { applyPreset } from './TextShelf.tsx';
const only = (c: Clip) => c.kind === 'text';
export const setText = (o: Partial<TextStyle>, merge = '') => { change((q) => Object.assign(q.text!, o), merge && `t-${merge}`, only); if (!merge) settle(); };

/** What a person should know about the font in use: that it is gone from this device, or that it lacks letters of the text. */
export const FontNote = ({ font, text, own }: { font: string; text: string; own: { id: string; name: string }[] }) => {
  const [n, again] = useState(0); useEffect(() => onFonts(() => { forgetLetters(); again((v) => v + 1); }), []);
  const id = fontId(font), mine = own.find((x) => x.id === id), gone = !!id && !(mine && player.blobs.has(id));
  const none = useMemo(() => (gone ? [] : lacking(font, text)), [font, text, gone, n]);
  const replace = async (fs: File[]) => { const x = await addExtra('font', fs[0]); if (!x) return; edit((p) => { for (const t of p.tracks) for (const c of t.clips) if (c.text?.font === font) c.text.font = ownFont(x.id); }); settle(); toast('The font is back in every text that uses it'); };
  if (gone) return <div className="px-hint" role="status"><p>The font {mine ? `“${mine.name}”` : 'of this text'} is not on this device. Another one stands in, here and in the export.</p><FilePick icon="plus" small accept=".ttf,.otf,.woff,.woff2,font/*" onFiles={(f) => void replace(f)}>Choose the font file again</FilePick></div>;
  if (!none.length) return null;
  return <p className="px-hint" role="status">{`This font has no ${none.slice(0, 6).join(' ')}${none.length > 6 ? ' …' : ''}. Another font draws ${none.length > 1 ? 'those letters' : 'that letter'}.`}</p>;
};

export type TextTab = 'templates' | 'fonts' | 'styles' | 'effects' | 'anims' | 'bubbles';
const TABS: { id: TextTab; name: string }[] = [{ id: 'templates', name: 'Templates' }, { id: 'fonts', name: 'Fonts' }, { id: 'styles', name: 'Styles' }, { id: 'effects', name: 'Effects' }, { id: 'anims', name: 'Animations' }, { id: 'bubbles', name: 'Bubbles' }];
// Which tab is open and whether a change goes to all captions; both outlive the sheet.
let now: { tab: TextTab; all: boolean; spots: boolean } = { tab: 'styles', all: true, spots: false }; /* spots: captions in changing places each have letters of their own */ const subs = new Set<() => void>(), put = (o: Partial<typeof now>) => { now = { ...now, ...o }; for (const f of subs) f(); };
const useNow = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => now);
/** Opens the text sheet on one of its tabs. */
export const openWords = (tab: TextTab) => { put({ tab }); openTab('text'); };

export const Words = ({ c }: { c: Clip }) => {
  const t = c.text!, state = useNow(), { tab } = state, all = c.spot ? state.spots : state.all, wide = !!c.caption && all, [rows, setRows] = useState(1);
  reach.of = wide ? capsOf : null; useEffect(() => () => { reach.of = null; }, []);
  return (
    <div className="tx">
      <div className="fx-top">
        <div className="fx-line1 tx-words"><textarea className="px-area" rows={Math.max(rows, Math.min(2, t.text.split('\n').length))} aria-label="Text" value={t.text} placeholder="Type your words" dir="auto" onChange={(e) => editClip(c.id, (q) => { q.text!.text = e.target.value; }, 'words')} onBlur={() => { setRows(1); settle(); }} onFocus={(e) => { setRows(2); if (t.text === DEFAULT_TEXT.text) e.currentTarget.select(); }} /><button type="button" className="tx-whole" aria-label="Write on a full page" title="Write on a full page" onClick={() => openWrite({ title: 'Text', text: t.text === DEFAULT_TEXT.text ? '' : t.text, done: (v) => { if (v.trim()) { editClip(c.id, (q) => { q.text!.text = v; }); settle(); } } })}><Icon n="full" s={17} /></button></div>
        <div className="tx-tabs" role="tablist" aria-label="Text">{TABS.map((x) => <button type="button" role="tab" key={x.id} aria-selected={x.id === tab} className={x.id === tab ? 'on' : ''} onClick={(e) => { put({ tab: x.id }); for (const q of ['.sheet-body', '.px-in-side', '.insp']) e.currentTarget.closest(q)?.scrollTo(0, 0); const r = e.currentTarget.parentElement!; r.scrollTo({ left: e.currentTarget.offsetLeft - (r.clientWidth - e.currentTarget.offsetWidth) / 2, behavior: 'smooth' }); }} ref={(e) => { if (e && x.id === tab) { const r = e.parentElement!; if (e.offsetLeft < r.scrollLeft || e.offsetLeft + e.offsetWidth > r.scrollLeft + r.clientWidth) r.scrollLeft = e.offsetLeft - (r.clientWidth - e.offsetWidth) / 2; } }}>{x.name}</button>)}</div>
      </div>
      {c.caption && <Toggle label="Apply to all captions" value={all} onChange={(v) => put(c.spot ? { spots: v } : { all: v })} />}
      {tab === 'templates' && <TemplateWall c={c} />}
      {tab === 'fonts' && <FontWall c={c} />}
      {tab === 'styles' && <Styles c={c} />}
      {tab === 'effects' && <ArtWall c={c} />}
      {tab === 'anims' && <Animate c={c} />}
      {tab === 'bubbles' && <BubbleWall c={c} />}
    </div>
  );
};
