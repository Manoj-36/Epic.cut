// How a clip arrives, leaves, and moves while it is there. Each choice plays itself in its tile.
import { strokeOf } from '../../../core/strokes.ts';
import { useEffect, useMemo, useRef, useState } from 'react';
import { type Clip, type ClipKind, clamp, newClip, DEFAULT_TEXT } from '../../../core/model.ts';
import { ALSO, type Anim, ANIM_IN, ANIM_LOOP, COMBOS, isWarp, MOVE_GROUPS, outName } from '../../../core/catalog.ts';
import { comboGoes, pose } from '../../../core/geometry.ts';
import { type By, type Order, type PieceSet, PIECE_IN, PIECE_LOOP, inPieces, isPieceMove, setOf, partOf } from '../../../core/pieces.ts';
import { drawText, layoutText, roomOf } from '../../../engine/text.ts';
import { MOVE_NAMES, OUT_NAMES } from '../../../core/textlooks.ts';
import { Icon } from '../../icons.tsx';
import { Btn, Chips, Slider } from '../../kit.tsx';
import { player } from '../../store.ts';
import { useStars } from '../fx/Grid.tsx';
import { pictureOf, strip } from '../fx/preview.ts';
import { Blur, DPR, calm, change, onTick, once, useSeen } from './shared.tsx';

type Slot = 'in' | 'out' | 'loop';
const S = 68;
/** The clip's own picture, once it is there; until then a drawn one. */
let own: { id: string; img: ImageBitmap } | null = null;
let shared: HTMLCanvasElement | null = null;

const paint = (cv: HTMLCanvasElement, c: Clip, t: number) => {
  const x = cv.getContext('2d')!, D = cv.width, p = pose(c, t);
  x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, D, D);
  if (p.opacity <= 0.01) return;
  const mine = c.kind !== 'text' ? own?.img : null, r0 = mine ? clamp(mine.width / mine.height, 0.56, 1.6) : 0; let w = mine ? D * (r0 < 1 ? 0.78 * r0 : 0.78) : D * 0.62, h = mine ? w / r0 : w * 0.72, pic: HTMLCanvasElement | null = null;
  if (c.kind === 'text') {
    const L = layoutText({ ...c.text!, size: D * 0.27 }, D * 1.1);
    const [rx, ry] = roomOf(c, L); pic = shared ??= document.createElement('canvas'); pic.width = Math.ceil(L.w + (L.pad + rx) * 2); pic.height = Math.ceil(L.h + (L.pad + ry) * 2);
    drawText(pic.getContext('2d')!, L, c.text!, c, p, t - c.start, [L.pad + rx, L.pad + ry]); w = pic.width; h = pic.height;
  }
  const n = p.glitch > 0.03 ? 3 : p.blur > 0.03 ? 4 : 1;
  for (let i = 0; i < n; i++) {
    const off = n === 3 ? [-1, 1, 0][i] * p.glitch * D * 0.08 : n === 4 ? (i - 1.5) * p.blur * D * 0.06 : 0;
    x.save();
    x.globalAlpha = p.opacity / (n === 4 ? 2.2 : i < n - 1 ? 2 : 1);
    x.translate(p.cx * D + off, p.cy * D + (n === 4 ? off * 0.4 : 0)); x.rotate((p.rot * Math.PI) / 180); x.scale(p.sx, p.sy);
    const [l, tt, r, b] = p.reveal;
    x.beginPath(); x.rect(-w / 2 + l * w, -h / 2 + tt * h, (r - l) * w, (b - tt) * h); x.clip();
    if (pic) x.drawImage(pic, -w / 2, -h / 2);
    else {
      x.beginPath(); x.roundRect(-w / 2, -h / 2, w, h, D * 0.05); x.clip();
      if (mine) { const k = Math.max(w / mine.width, h / mine.height); x.drawImage(mine, (-mine.width * k) / 2, (-mine.height * k) / 2, mine.width * k, mine.height * k); x.restore(); continue; }
      x.fillStyle = '#dcdcdc'; x.fillRect(-w / 2, -h / 2, w, h);
      x.fillStyle = '#8c8c8c'; x.beginPath(); x.arc(w * 0.2, -h * 0.16, h * 0.15, 0, 7); x.fill();
      x.fillStyle = '#757575'; x.beginPath(); x.moveTo(-w / 2, h / 2); x.lineTo(-w * 0.14, -h * 0.1); x.lineTo(w * 0.16, h / 2); x.fill();
      x.fillStyle = '#424242'; x.beginPath(); x.moveTo(-w * 0.1, h / 2); x.lineTo(w * 0.22, h * 0.06); x.lineTo(w / 2, h * 0.36); x.lineTo(w / 2, h / 2); x.fill();
    }
    x.restore();
  }
};

const AnimTile = ({ a, slot, kind, on, kept, name, onClick }: { a: Anim | null; slot: Slot; kind: ClipKind; on: boolean; kept?: boolean; name?: string; onClick: () => void }) => {
  const stop = useRef<(() => void) | null>(null), born = useRef(0);
  const r = useSeen((seen) => {
    stop.current?.(); stop.current = null;
    if (!seen || !r.current) return;
    const text = kind === 'text', two = a && (['words', 'karaoke', 'wordpop'].includes(a.id) || (isPieceMove(a.id) && setOf(a.id).by !== 'letter'));
    const c = newClip(text ? 'text' : 'image', { dur: slot === 'loop' ? 3 : 1.7, animInDur: 0.8, animOutDur: 0.8, animIn: slot === 'in' ? (a?.id ?? '') : '', animOut: slot === 'out' ? (a?.id ?? '') : '', animLoop: slot === 'loop' ? (a?.id ?? '') : '' });
    if (text) c.text = { ...DEFAULT_TEXT, text: two ? 'Go big' : 'Text', shadow: 0, weight: 800 };
    const show = (t: number) => { if (r.current) paint(r.current, c, t); };
    if (!a) { show(1); return; }
    if (isWarp(a.id)) {
      show(1); // the picture at rest until the drawn moments are there
      // Drawn by the real shaders, 12 moments a second, and played from those.
      const long = slot === 'loop' ? 3 : 1.9, still = calm(), n = still ? 1 : Math.round(long * 12), at = Array.from({ length: n }, (_, i) => (still ? (slot === 'in' ? 0.3 : slot === 'out' ? 1.4 : 0.8) : Math.min(slot === 'loop' ? 99 : 1.69, ((i + 0.5) / n) * long))); let on = true, off: (() => void) | null = null, last = -1;
      stop.current = () => { on = false; off?.(); };
      void strip(slot, a.id, at, S * DPR()).then((list) => {
        if (!on || !list.length) return; const put = (i: number) => { const cv = r.current; if (cv && i !== last && list[i]?.width) { last = i; const x = cv.getContext('2d')!; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, cv.width, cv.height); x.drawImage(list[i], 0, 0, cv.width, cv.height); cv.dataset.ok = '1'; } };
        put(0); if (list.length > 1) { const t0 = performance.now() / 1000; off = onTick((t) => put(Math.floor((((t - t0) % long) / long) * list.length))); }
      });
      return;
    }
    if (calm()) { show(slot === 'in' ? 0.3 : slot === 'out' ? 1.4 : 0.4); return; }
    born.current = performance.now() / 1000; show(slot === 'in' ? 0.79 : 0.2);
    stop.current = onTick((t) => show((t - born.current) % (slot === 'loop' ? 3 : 1.9)));
  });
  useEffect(() => () => stop.current?.(), []);
  return <button type="button" className={`tile${on ? ' on' : ''}`} aria-pressed={on} onClick={onClick}><span className="tile-pic"><canvas ref={r} width={S * DPR()} height={S * DPR()} aria-hidden="true" />{kept && <i className="fx-kept"><Icon n="bookmark" s={12} /></i>}</span><span className="tile-name">{!a ? 'None' : name ? name : slot === 'out' ? outName(a) : a.name}</span></button>;
};

const BY: { id: By; name: string }[] = [{ id: 'letter', name: 'Letters' }, { id: 'word', name: 'Words' }, { id: 'line', name: 'Lines' }, { id: 'block', name: 'All at once' }];
const ORDER: { id: Order; name: string }[] = [{ id: 'forward', name: 'Start to end' }, { id: 'backward', name: 'End to start' }, { id: 'middle', name: 'From the middle' }, { id: 'ends', name: 'From both ends' }, { id: 'mixed', name: 'Mixed' }];
/** How a move runs through the lines, words or letters of a text. */
const Pieces = ({ c, slot, id }: { c: Clip; slot: Slot; id: string }) => {
  const [open, setOpen] = useState(false), s = setOf(id, c.pieces?.[slot]), tune = (o: PieceSet, live = false) => (live ? (f: (q: Clip) => void) => change(f, `pieces-${slot}`) : once)((q: Clip) => { q.pieces = { ...q.pieces, [slot]: { ...setOf(id, q.pieces?.[slot]), ...o } }; });
  const last = useMemo(() => layoutText(c.text!, 1080).units(s.by, s.order).last, [c.text, s.by, s.order]), len = slot === 'in' ? c.animInDur : c.animOutDur;
  if (!open) return <div className="px-line"><Btn small icon="adjust" onClick={() => setOpen(true)}>Fine-tune</Btn></div>;
  return (
    <>
      <div className="px-line" role="group" aria-label="Moves by"><Chips items={BY} value={s.by} onChange={(v) => tune({ by: v as By })} /></div>
      {s.by !== 'block' && <div className="px-line" role="group" aria-label="Order"><Chips items={ORDER} value={s.order} onChange={(v) => tune({ order: v as Order })} /></div>}
      {s.by !== 'block' && <Slider label="Delay between pieces" value={s.delay} min={0} max={1} step={0.01} reset={setOf(id).delay} fmt={(v) => (slot === 'loop' ? `${Math.round(v * 100)}%` : `${(v * partOf(last, v) * len).toFixed(2)} s`)} onChange={(v) => tune({ delay: v }, true)} />}
      {!STEADY.test(id) && <Slider label="Strength" value={s.strength} min={0.2} max={2} step={0.05} reset={1} fmt={(v) => `${Math.round(v * 100)}%`} parse={(q) => parseFloat(q) / 100} onChange={(v) => tune({ strength: v }, true)} />}
      {c.pieces?.[slot] && <Btn small kind="ghost" onClick={() => once((q) => { const o = { ...q.pieces }; delete o[slot]; if (Object.keys(o).length) q.pieces = o; else delete q.pieces; })}>As it was made</Btn>}
    </>
  );
};
/** Moves that only come and go: there is nothing to make stronger. */
const STEADY = /^(type|lfade|wfade|p-(cursor|slit|fill|line))$/;

/** Plays from one moment to another and stands still there: it shows what was picked, and must not run on through the whole video. Playing or stopping by hand ends the watch. */
let part = 0; const playPart = (from: number, to: number) => {
  const n = ++part; setTimeout(() => { if (n !== part) return; player.play(from); let on = false; const watch = () => { if (n !== part) return; if (player.playing) { on = true; if (player.now() >= to) { player.pause(); return; } } else if (on) return; requestAnimationFrame(watch); }; watch(); }, 60);
};

type Tab = Slot | 'combo';
const FAV = '\u2606';
/** The kinds of the moves over a whole clip. */
const COMBO_KINDS: [string, string[]][] = [['Basic', 'drift driftout c-pulse c-fadezoom c-inout c-pop panL panR'], ['Motion', 'c-rushthrough c-rushup c-spin c-flip c-snap c-shakezoom c-rotate c-tiltpan c-tilt c-pendulum']].map(([n, l]) => [n, l.split(' ')]);
/** Combo is a move over the whole clip. It is kept where a loop is, so a clip has one or the other. */
export const Animate = ({ c }: { c: Clip }) => {
  const combo = COMBOS.has(c.animLoop), [tab, setTab] = useState<Tab>(() => (!c.animIn && !c.animOut && c.animLoop ? (combo ? 'combo' : 'loop') : 'in')), [group, setGroup] = useState('all'), [q, setQ] = useState(''), [looking, setLooking] = useState(false), row = useRef<HTMLDivElement>(null);
  const slot: Slot = tab === 'combo' ? 'loop' : tab, { stars, toggle } = useStars(`move-${slot === 'loop' ? 'loop' : 'in'}`);
  const [shot, setShot] = useState(own?.id === c.id ? c.id : '');
  useEffect(() => { if (c.kind !== 'video' && c.kind !== 'image') { own = null; return; } if (own?.id === c.id) return; own = null; let on = true; void pictureOf(c)?.then((img) => { if (!on || !img) return; own = { id: c.id, img }; setShot(c.id); }); return () => { on = false; }; }, [c.id, c.kind]);
  const isText = c.kind === 'text', list: Anim[] = (slot === 'loop' ? ANIM_LOOP.filter((a) => COMBOS.has(a.id) === (tab === 'combo')) : ANIM_IN).filter((a) => isText || !a.text);
  if (slot !== 'loop' && c.kind === 'sticker' && strokeOf(c.sticker!)) list.unshift({ id: 'draw', name: 'Draws itself' } as Anim);
  const cur = tab === 'in' ? c.animIn : tab === 'out' ? c.animOut : combo === (tab === 'combo') ? c.animLoop : '';
  const max = clamp(c.dur, 0.1, 5);
  const pick = (id: string) => {
    once((q) => {
      if (slot === 'in') q.animIn = id; else if (slot === 'out') q.animOut = id; else if (id || cur) { q.animLoop = id; delete q.loopSpeed; }
      if (comboGoes(q.animLoop) && id) { if (slot === 'loop') { q.animIn = ''; q.animOut = ''; } else q.animLoop = ''; } // it comes and goes by itself
      if (q.pieces?.[slot]) { const o = { ...q.pieces }; delete o[slot]; q.pieces = o; }
    });
    // Play the part that just changed.
    if (id) { const at = slot === 'out' ? Math.max(c.start, c.start + c.dur - c.animOutDur - 0.3) : c.start; playPart(at, Math.min(c.start + c.dur - 0.05, tab === 'combo' ? at + 8 : slot === 'loop' ? at + 2.5 : slot === 'in' ? at + c.animInDur + 0.5 : Infinity)); }
  };
  const ordered = tab === 'combo' ? list : isText ? [...(slot === 'loop' ? PIECE_LOOP : PIECE_IN), ...list.filter((a) => a.text), ...list.filter((a) => !a.text)] : list;
  const groups = tab === 'combo' ? COMBO_KINDS : MOVE_GROUPS[slot === 'loop' ? 'loop' : 'in'].filter(([, ids]) => ordered.some((a) => ids.includes(a.id))), ids = groups.find(([n]) => n === group)?.[1], find = q.trim().toLowerCase();
  const nameOf = (a: Anim) => (isText ? (slot === 'out' ? OUT_NAMES[a.id] : undefined) ?? MOVE_NAMES[a.id] : undefined) ?? (slot === 'out' ? outName(a) : a.name), other = ALSO[slot === 'loop' ? 'loop' : 'in'], byId = (l: string[]) => l.flatMap((id) => ordered.find((a) => a.id === id) ?? []);
  const shown = find ? ordered.filter((a) => `${nameOf(a)} ${a.name} ${isText ? MOVE_NAMES[a.id] ?? '' : ''} ${other[a.id] ?? ''}`.toLowerCase().includes(find)) : group === FAV ? byId(stars) : ids ? byId(ids) : isText ? [...ordered].sort((a, b) => +(b.id in MOVE_NAMES) - +(a.id in MOVE_NAMES)) : ordered, chosen = cur && ordered.find((a) => a.id === cur), kept = stars.includes(cur);
  useEffect(() => { const r = row.current, e = r?.querySelector<HTMLElement>('.on'); if (r && e) r.scrollLeft = e.offsetLeft - (r.clientWidth - e.offsetWidth) / 2; }, [group, tab, looking]);
  const dot = (on: boolean) => (on ? ' ·' : '');
  return (
    <>
      <div className="px-stick px-four"><Chips items={[{ id: 'in', name: `In${dot(!!c.animIn)}` }, { id: 'out', name: `Out${dot(!!c.animOut)}` }, { id: 'combo', name: `Combo${dot(combo)}` }, { id: 'loop', name: `Loop${dot(!!c.animLoop && !combo)}` }]} value={tab} onChange={(v) => { setTab(v as Tab); setGroup('all'); }} /></div>
      {looking ? <label className="fx-find"><Icon n="search" s={18} /><input type="search" autoFocus placeholder="Search animations" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.stopPropagation()} aria-label="Search animations" /><Btn icon="close" title="Close search" onClick={() => { setLooking(false); setQ(''); }} /></label>
        : <div className="fx-chips">
          <Btn icon="search" title="Search animations" onClick={() => setLooking(true)} />
          <button type="button" className={`fx-mark${group === FAV ? ' on' : ''}`} aria-pressed={group === FAV} title="Favorites" aria-label="Favorites" onClick={() => setGroup(group === FAV ? 'all' : FAV)}><Icon n="bookmark" s={20} /></button>
          <div className="fx-tabs" ref={row} role="group" aria-label="Kinds of moves">{['all', ...groups.map(([n]) => n)].map((n) => <button type="button" key={n} className={n === group ? 'on' : ''} aria-pressed={n === group} onClick={() => setGroup(n)}>{n === 'all' ? 'All' : n}</button>)}</div>
        </div>}
      {chosen && <div className="px-anim"><b>{nameOf(chosen)}</b><button type="button" className={`fx-fav${kept ? ' on' : ''}`} aria-pressed={kept} title={kept ? 'Remove from favorites' : 'Add to favorites'} aria-label="Favorite" onClick={() => toggle(cur)}><Icon n="bookmark" s={20} /></button></div>}
      {cur && slot !== 'loop' && <Slider label={isText ? 'Duration' : 'Length'} value={slot === 'in' ? c.animInDur : c.animOutDur} min={0.1} max={max} step={0.05} reset={0.5} fmt={(v) => `${v.toFixed(2)} s`} parse={parseFloat} onChange={(v) => change((q) => { if (slot === 'in') q.animInDur = v; else q.animOutDur = v; }, 'animdur')} />}
      {isText && cur && slot === 'loop' && !/^(karaoke|sing|wordpop|drift|driftout|panL|panR|c-\w+)$/.test(cur) && !isWarp(cur) && <Slider label="Speed" value={c.loopSpeed ?? 1} min={0.25} max={3} step={0.05} reset={1} fmt={(v) => `${v.toFixed(2)}x`} parse={parseFloat} onChange={(v) => change((q) => { if (Math.abs(v - 1) < 0.01) delete q.loopSpeed; else q.loopSpeed = v; }, 'loopspeed')} />}
      {isText && cur && inPieces(cur) && <Pieces c={c} slot={slot} id={cur} />}
      <div className="grid px-anims" key={`${tab}${isText}${group}${shot}`}>
        {!find && group !== FAV && <AnimTile a={null} slot={slot} kind={c.kind} on={!cur} onClick={() => pick('')} />}
        {shown.map((a) => <AnimTile key={a.id} a={a} name={nameOf(a)} slot={slot} kind={c.kind} on={cur === a.id} kept={stars.includes(a.id)} onClick={() => pick(a.id)} />)}
      </div>
      {!shown.length && <p className="fx-note">{find ? 'Nothing by that name.' : 'Choose one you like, then tap the bookmark to keep it here.'}</p>}
      <Blur c={c} />
    </>
  );
};
