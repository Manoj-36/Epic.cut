// The walls of the text sheet: templates, fonts, word art and bubbles. One line of kinds with search and favourites, and tiles drawn by the engine itself.
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { type Clip, DEFAULT_TEXT, type TextStyle } from '../../../core/model.ts';
import { BUBBLES, TEXT_KINDS, TEXT_TEMPLATES, WORD_ART, dress, fontsFor, templateOf, wear, wears } from '../../../core/textlooks.ts';
import { fontId, ownFont } from '../../../engine/fonts.ts';
import { wantFont } from '../../../engine/morefonts.ts';
import { Icon } from '../../icons.tsx';
import { addExtra, settle, toast, useStore } from '../../store.ts';
import { useStars } from '../fx/Grid.tsx';
import { FontNote, setText } from './Words.tsx';
import { change, once } from './shared.tsx';
import { TextPreview } from './TextPreview.tsx';

const only = (c: Clip) => c.kind === 'text';
interface Thing { id: string; name: string; kinds: string[]; also?: string }
const ALL = 'All', FAV = '\u2606';
/** The line of kinds and the wall under it. `tile` draws what is inside a tile. */
export function Shelf<T extends Thing>({ store, what, kinds, items, value, onPick, tile, look = '', lead, none, start }: { store: string; what: string; kinds: string[]; items: T[]; value: string; onPick: (x: T) => void; tile: (x: T) => ReactNode; look?: string; lead?: ReactNode; none?: () => void; start?: string }) {
  const { stars, toggle } = useStars(store as never), [kind, setKind] = useState(start ?? (kinds.length ? kinds[0] : ALL)), [q, setQ] = useState(''), [open, setOpen] = useState(false), row = useRef<HTMLDivElement>(null), wall = useRef<HTMLDivElement>(null), find = q.trim().toLowerCase();
  useEffect(() => { const r = row.current, e = r?.querySelector<HTMLElement>('.on'); if (r && e) r.scrollLeft = e.offsetLeft - (r.clientWidth - e.offsetWidth) / 2; }, [kind, open]);
  useEffect(() => { wall.current?.querySelector('.on')?.scrollIntoView({ block: 'nearest' }); }, []);
  const list = find ? items.filter((i) => `${i.name} ${i.kinds.join(' ')} ${i.also ?? ''}`.toLowerCase().includes(find)) : kind === FAV ? stars.map((s) => items.find((i) => i.id === s)).filter((i): i is T => !!i) : kind === ALL ? items : items.filter((i) => i.kinds.includes(kind));
  return (
    <div className="tx-shelf">
      <div className="tx-kinds">
        {open ? <label className="fx-find"><Icon n="search" s={18} /><input type="search" autoFocus placeholder={`Search ${what}`} aria-label={`Search ${what}`} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.stopPropagation()} /><button type="button" className="tx-shut" aria-label="Close search" onClick={() => { setOpen(false); setQ(''); }}><Icon n="close" s={18} /></button></label> : <>
          <button type="button" className="tx-sign" title="Search" aria-label={`Search ${what}`} onClick={() => setOpen(true)}><Icon n="search" s={20} /></button>
          <button type="button" className={`tx-sign${kind === FAV ? ' on' : ''}`} aria-pressed={kind === FAV} title="Favorites" aria-label="Favorites" onClick={() => setKind(FAV)}><Icon n="bookmark" s={20} /></button>
          <div className="tx-row" ref={row} role="group" aria-label={`Kinds of ${what}`} onWheel={(e) => { if (!e.deltaX) e.currentTarget.scrollLeft += e.deltaY; }}>{kinds.map((k) => <button type="button" key={k} className={k === kind ? 'on' : ''} aria-pressed={k === kind} onClick={() => setKind(k)}>{k}</button>)}</div></>}
      </div>
      {!find && kind !== FAV && lead}
      <div className={`tx-wall ${look}`} ref={wall}>
        {none && !find && kind !== FAV && <div className={`tx-tile${value ? '' : ' on'}`}><button type="button" aria-pressed={!value} onClick={none}><span className="tx-pic tx-none"><Icon n="ban" s={24} /></span><span className="tx-name">None</span></button></div>}
        {list.map((i) => { const on = i.id === value, kept = stars.includes(i.id); return (
          <div className={`tx-tile${on ? ' on' : ''}`} key={i.id}>
            <button type="button" aria-pressed={on} aria-label={i.name} title={i.name} onClick={() => onPick(i)}>{tile(i)}</button>
            {(on || kept) && <button type="button" className={`tx-star${kept ? ' on' : ''}`} aria-pressed={kept} aria-label={kept ? `Remove ${i.name} from favorites` : `Add ${i.name} to favorites`} onClick={() => toggle(i.id)}><Icon n="bookmark" s={14} /></button>}
          </div>); })}
      </div>
      {!list.length && <p className="fx-note">{find ? 'Nothing by that name.' : 'Choose one you like, then tap the bookmark on it to keep it here.'}</p>}
    </div>
  );
}

const Pic = ({ st, loop, name, h = 62 }: { st: Partial<TextStyle>; loop?: string; name: string; h?: number }) => <><span className="tx-pic"><TextPreview style={st} loop={loop} w={100} h={h} /></span><span className="tx-name">{name}</span></>;
const plain = (t: string) => !t.trim() || t === DEFAULT_TEXT.text;
/** Puts a template on a text. Words that were typed stay; an empty text gets the sample words. */
export const applyPreset = (q: Clip, id: string) => {
  const p = templateOf(id); if (!p || !q.text) return;
  wear(q.text, p, plain(q.text.text)); for (const k of Object.keys(q.kf)) if (k.startsWith('text.')) delete q.kf[k as 'text.size'];
  q.animIn = p.animIn ?? ''; q.animLoop = p.animLoop ?? ''; if (p.animInDur) q.animInDur = Math.min(p.animInDur, q.dur / 2); delete q.pieces; delete q.loopSpeed;
};
/** For a chosen text, or (with `onPick`) to add a new one. */
export const TemplateWall = ({ c, onPick }: { c?: Clip; onPick?: (id: string) => void }) => {
  const [last, setLast] = useState(''), list = useMemo(() => TEXT_TEMPLATES.filter((x) => (onPick ? x.id !== 'plain' : !x.set)), [!onPick]);
  return <Shelf store="text-templates" what="templates" kinds={TEXT_KINDS.templates} items={list} value={c ? last : ''} look="wide" onPick={(x) => { if (onPick) onPick(x.id); else { setLast(x.id); once((q) => applyPreset(q, x.id), only); } }}
    tile={(x) => <Pic st={{ ...x.style, text: x.style.text === DEFAULT_TEXT.text ? x.name : x.style.text }} loop={x.animLoop} name={x.name} h={64} />} />;
};
export const ArtWall = ({ c }: { c: Clip }) => {
  const t = c.text!, now = WORD_ART.find((x) => wears(t, x.style, 'letters'))?.id ?? '', drop = (q: Clip) => { for (const k of ['text.color', 'text.gradient', 'text.stroke', 'text.strokeColor', 'text.shadow'] as const) delete q.kf[k]; };
  return <Shelf store="text-art" what="effects" kinds={TEXT_KINDS.effects} items={WORD_ART} value={now} look="four" none={() => once((q) => { dress(q.text!, null, 'letters'); drop(q); }, only)} onPick={(x) => once((q) => { dress(q.text!, x.style, 'letters'); drop(q); }, only)}
    tile={(x) => <Pic st={{ ...DEFAULT_TEXT, font: 'Poppins', weight: 800, text: 'Aa', ...x.style }} name={x.name} h={78} />} />;
};
export const BubbleWall = ({ c }: { c: Clip }) => {
  const t = c.text!, now = t.plate ? BUBBLES.find((x) => x.style.plate!.id === t.plate!.id && x.style.bg === t.bg)?.id ?? 'own' : '';
  return <Shelf store="text-bubbles" what="bubbles" kinds={[ALL]} items={BUBBLES} value={now} look="four" none={() => once((q) => { dress(q.text!, null, 'plate'); delete q.kf['text.bg']; }, only)}
    onPick={(x) => once((q) => { const { color, ...o } = x.style; dress(q.text!, o, 'plate'); Object.assign(q.text!, { color, gradient: '' }); delete q.text!.fill; delete q.text!.bevel; delete q.kf['text.bg']; delete q.kf['text.color']; }, only)}
    tile={(x) => <Pic st={{ ...DEFAULT_TEXT, weight: 800, text: 'Hello', ...x.style }} name={x.name} h={78} />} />;
};

/** Fetches a font when its name in the list comes into sight. */
const eye = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { wantFont((e.target as HTMLElement).dataset.font!); eye!.unobserve(e.target); } }, { rootMargin: '40px' });
const INDIAN = /[\u0900-\u0dff]/;
export const FontWall = ({ c }: { c: Clip }) => {
  const t = c.text!, files = useStore((q) => q.project.files), own = files.filter((x) => x.kind === 'font'), indian = INDIAN.test(t.text), pick = useRef<HTMLInputElement>(null);
  const items = useMemo(() => [...own.map((x) => ({ id: ownFont(x.id), name: x.name, kinds: [ALL, 'Yours'], also: 'mine own file' })), ...fontsFor(t.text).map((x) => ({ id: x.id, name: x.name, kinds: [ALL, x.kind], also: `${x.id}${x.kind === 'Indian' ? ' kannada tamil telugu malayalam hindi' : ''}` }))], [own.length, indian]);
  const kinds = [ALL, ...(own.length ? ['Yours'] : []), ...(indian ? ['Indian'] : []), ...TEXT_KINDS.fonts, ...(indian ? [] : ['Indian'])], shown = (e: HTMLElement | null) => { if (e) eye?.observe(e); };
  const bring = async (fs: File[]) => { let last = ''; for (const f of fs) { const x = await addExtra('font', f); if (x) last = x.id; } if (last) { setText({ font: ownFont(last) }); toast('The font is in your list'); } };
  return (
    <>
      <FontNote font={t.font} text={t.text} own={own} />
      <input ref={pick} type="file" hidden multiple accept=".ttf,.otf,.woff,.woff2,font/*" onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; if (f.length) void bring(f); }} />
      <Shelf key={`${indian}`} store="text-fonts" what="fonts" kinds={kinds} items={items} value={t.font} look="fonts" onPick={(x) => { change((q) => { q.text!.font = x.id; }, '', only); settle(); }}
        lead={<button type="button" className="tx-import" onClick={() => pick.current!.click()}><Icon n="plus" s={18} />Import a font file</button>}
        tile={(x) => <span className="tx-font" ref={shown} data-font={x.id} style={{ fontFamily: `"${x.id}"`, fontWeight: 700 }}>{x.name}{fontId(x.id) && <small aria-hidden="true">{t.text.trim().slice(0, 14)}</small>}</span>} />
    </>
  );
};
