// One field that finds every tool, effect, filter, transition, animation, sticker shape and sound, and takes a typed order as well.
import { useEffect, useMemo, useRef, useState } from 'react';
import { ALSO, EFFECTS, FILTERS, SHAPES, TRANSITIONS } from '../../core/catalog.ts';
import { LIGHTS } from '../../core/relight.ts';
import { VOICES } from '../../core/voices.ts';
import { Icon } from '../icons.tsx';
import { find, plain } from './find.ts';
import { player, primary, set } from '../store.ts';
import { mainTrack, clipEnd } from '../../core/model.ts';
import { get } from '../store.ts';
import { clipTools, rootTools } from '../timeline/Dock.tsx';

interface Hit { id: string; name: string; what: string; icon: string; words: string; run: () => void; clip?: boolean /* a tool for a clip */ }
/** The clip a look goes on: the chosen one, else the one under the playhead. */
const clipHere = () => primary() ?? mainTrack(get().project).clips.find((x) => player.now() >= x.start && player.now() < clipEnd(x)) ?? mainTrack(get().project).clips[0];
const choose = () => { const c = clipHere(); if (c && !primary()) set({ sel: [c.id] }); return c; };
const also = (kind: keyof typeof ALSO, id: string) => ALSO[kind][id] ?? '';
const look = (panel: string, kind: string, name: string) => () => { find.want = { kind, name }; set({ sheet: panel, panel }); };
const WORDS: Record<string, string> = { split: 'cut divide scissors', speed: 'slow fast velocity curve smooth slow-mo slowmo optical flow frame blending', cutout: 'remove background bg person', chroma: 'green screen key', canvas: 'ratio size 9:16 square format', background: 'blur color behind', captions: 'subtitles auto words speech', steady: 'shake smooth', quality: 'enhance noise sharp flicker hd', retouch: 'beauty face skin smooth', relight: 'light lamp', track: 'tracking follow', reverse: 'backwards', freeze: 'pause still', detach: 'audio separate', isolate: 'separate vocals background noise remove street traffic wind clean voice only', clean: 'background noise hiss hum', cover: 'thumbnail', transcript: 'words speech delete um filler pause silence cut by text', type: 'order command write', kf: 'keyframe animate', anim: 'animation in out loop', dup: 'copy', del: 'remove bin trash', over: 'layer pip picture in picture', audio: 'volume sound loud quiet', voice: 'voice changer robot echo', space: '3d tracking text space' };
export const FindPanel = () => {
  const [q, setQ] = useState(''), box = useRef<HTMLInputElement>(null); useEffect(() => { const h = setTimeout(() => box.current?.focus(), 60); return () => clearTimeout(h); }, []);
  const all = useMemo<Hit[]>(() => {
    const c = clipHere(), out: Hit[] = []; const seen = new Set<string>();
    const own = c ? clipTools(c) : []; for (const x of [...own, ...rootTools()]) { const [id, icon, name, run] = x; if (id === 'find' || seen.has(name)) continue; seen.add(name); out.push({ id: `tool/${id}/${name}`, name, what: 'Tool', icon, words: WORDS[id] ?? '', run, clip: own.includes(x) }); }
    for (const e of EFFECTS) out.push({ id: `fx/${e.id}`, name: e.name, what: 'Effect', icon: 'effects', words: `${e.group} ${also('effect', e.id)}`, run: look('effects', 'effect', e.name) });
    for (const e of FILTERS) if (e.id) out.push({ id: `fi/${e.id}`, name: e.name, what: 'Filter', icon: 'filters', words: `${e.group} ${also('filter', e.id)}`, run: look('filters', 'filter', e.name) });
    for (const e of TRANSITIONS) out.push({ id: `tr/${e.id}`, name: e.name, what: 'Transition', icon: 'transitions', words: `${e.group} ${also('transition', e.id)}`, run: look('transitions', 'transition', e.name) });
    for (const e of LIGHTS) out.push({ id: `li/${e.id}`, name: e.name, what: 'Relight', icon: 'relight', words: `light ${e.words}`, run: () => { choose(); set({ sheet: 'i:relight', inspect: 'relight' }); } });
    for (const e of VOICES) out.push({ id: `vo/${e.id}`, name: e.name, what: 'Audio effect', icon: 'voice', words: e.words ?? '', run: () => { choose(); set({ sheet: 'i:voice', inspect: 'voice' }); } });
    for (const e of SHAPES) out.push({ id: `sh/${e.id}`, name: e.name, what: 'Sticker', icon: 'stickers', words: e.words ?? '', run: () => set({ sheet: 'stickers', panel: 'stickers' }) });
    return out;
  }, []);
  const ws = plain(q).split(/\s+/).filter(Boolean), rank = (h: Hit) => { const n = plain(h.name), w = plain(h.words); let s = h.what === 'Tool' ? 30 : 0; for (const x of ws) { if (n === x) s += 100; else if (n.startsWith(x)) s += 60; else if (new RegExp(`\\b${x.replace(/[^\p{L}\p{N}]/gu, '\\$&')}`, 'u').test(n)) s += 45; else if (n.includes(x)) s += 25; else if (w.includes(x)) s += 12; else return -1; } return s; };
  const hits = ws.length ? all.map((h) => [rank(h), h] as const).filter(([s]) => s > 0).sort((a, b) => b[0] - a[0]).slice(0, 40).map(([, h]) => h) : all.filter((h) => h.what === 'Tool');
  const open = (h: Hit) => { set({ sheet: null }); if (h.id.startsWith('tool/') && h.clip) choose(); h.run(); };
  return (
    <div className="ed-find">
      <label className="px-find"><Icon n="search" s={18} /><input ref={box} type="search" value={q} placeholder="Find a tool, an effect, a sound" aria-label="Find a tool, an effect, a sound" enterKeyHint="search" onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter' && hits[0]) open(hits[0]); }} /></label>
      <div className="ed-hits">{hits.map((h) => <button type="button" key={h.id} onClick={() => open(h)}><Icon n={h.icon} s={22} /><span>{h.name}</span><small>{h.what}</small></button>)}</div>
      {ws.length > 1 && <button type="button" className="ed-order" onClick={() => set({ sheet: 'type' })}><Icon n="typed" s={20} /><span>Do it for me with Type to edit</span></button>}
      {!hits.length && <p className="hint">Nothing matches. Try another word, such as blur, zoom or text.</p>}
    </div>
  );
};
