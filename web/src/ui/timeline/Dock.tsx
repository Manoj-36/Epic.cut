// The phone's bottom bar: one row of tools that follows what is chosen and scrolls sideways to the rest, and the blue piece that adds something.
import { useEffect, useLayoutEffect, useRef } from 'react';
import { type Clip, clipEnd, findClip } from '../../core/model.ts';
import { EFFECTS } from '../../core/catalog.ts';
import { forBody } from '../../core/shelves.ts';
import { Icon } from '../icons.tsx';
import { groupOf } from '../../core/groups.ts';
import { followers } from '../../core/link.ts';
import { soundsOff } from '../../core/ops.ts';
import { act, askLook, copyLook, edit, editClip, get, primary, set, settle, splitScenes, toast, useStore } from '../store.ts';
import { BackSheet, CanvasSheet } from '../stage/CanvasSheet.tsx';
import { startDetail } from '../stage/framing.ts';
import { ModeBar } from '../stage/ModeBar.tsx';
import { addMedia, canKey, hasPicture, openTab, replaceClip, replaceSound, seekInto, selectNear, soundOf, toggleKey, toggleMarker } from './actions.ts';
import { chosenOf, deleteChosen, useKeySel } from '../keysel.ts';
import { showPart } from '../panels/inspect/Keys.tsx';
import { startAuto } from '../panels/fx/AutoTools.tsx';
import { holdMiddle } from '../track/hold.ts';
import { countTexts, openTexts } from '../panels/Texts.tsx';
import { addText } from '../panels/Text.tsx';
import { openWords } from '../panels/inspect/Words.tsx';
import { lastingText, splitText } from '../panels/inspect/textacts.ts';
import { openSpace } from '../space/space.ts';
import { ProjectSheet } from '../home/ProjectMenu.tsx';
import { startWith } from '../panels/Audio.tsx';
import { isPhone } from '../phone.ts';
import './timeline.css';

type Item = [id: string, icon: string, name: string, run: () => void, bad?: boolean];
const sheet = (id: string) => () => set({ sheet: id, panel: id });
/** Cuts at the playhead. With nothing chosen before, nothing is chosen after. */
const cut = () => { const had = get().sel.length; act.split(); if (!had) set({ sel: [] }); };
/** Everything there is while nothing is chosen, the most used first. */
const TOOLS: Item[] = [
  ['split', 'split', 'Split', () => { set({ sheet: null }); cut(); }],
  ['captions', 'captions', 'Captions', sheet('captions')], ['filters', 'filters', 'Filters', sheet('filters')], ['adjust', 'adjust', 'Adjust', sheet('adjust')], ['canvas', 'ratio', 'Aspect ratio', () => set({ sheet: 'canvas' })],
  ['effects', 'effects', 'Effects', sheet('fx')], ['text', 'text', 'Text', () => set({ sheet: 'tx', panel: 'text', texts: false })], ['audio', 'audio', 'Audio', sheet('audio')], ['transitions', 'transitions', 'Transitions', sheet('transitions')], ['stickers', 'stickers', 'Stickers', sheet('stickers')], ['overlay', 'overlay', 'Overlay', () => { set({ sheet: null }); addMedia('overlay'); }], ['transcript', 'captions', 'Transcript', () => set({ sheet: 'transcript' })], ['motion', 'motion', 'Motion graphics', () => set({ sheet: 'motion' })],
  ['background', 'background', 'Background', () => set({ sheet: 'background' })], ['type', 'typed', 'Type to edit', () => set({ sheet: 'type' })], ['space', 'space', '3D text', () => { set({ sheet: null }); openSpace(); }], ['templates', 'templates', 'Templates', sheet('templates')],
  ['layer', 'raise', 'Layers', () => set({ sheet: 'i:layer', inspect: 'layer' })], ['quiet', 'mute', 'Mute clips', () => { set({ sheet: null }); flipSound(); }], ['marker', 'marker', 'Marker', () => { set({ sheet: null }); toggleMarker(); }], ['rows', 'rows', 'Hide, lock', () => set({ sheet: 'rows' })], ['edit', 'clip', 'Edit', () => { set({ sheet: null }); selectNear(); }],
  ['cover', 'cover', 'Cover', () => set({ sheet: 'cover' })], ['find', 'search', 'Search', () => set({ sheet: 'find' })], ['project', 'folder', 'Project', () => set({ sheet: 'project' })],
];
export const flipSound = () => { edit((p) => { const t = p.tracks.find((q) => q.kind === 'main')!; t.muted = !t.muted; }); settle(); };

/** What matters most for what is chosen comes first, Delete as the third, then all the rest. */
const FIRST: Record<string, string[]> = {
  video: ['split', 'speed', 'audio', 'filter', 'anim'], image: ['split', 'anim', 'filter', 'adjust', 'effect'], sticker: ['addsticker', 'anim', 'layer', 'basic', 'split'],
  audio: ['audio', 'fade', 'split', 'speed'], fx: ['effect', 'layer', 'filter', 'adjust', 'mask', 'dup'], over: ['addover', 'split', 'blend', 'layer', 'audio', 'anim'], many: ['more', 'split', 'group', 'ungroup', 'dup'],
};
/** What a sound can be given, on its own or in a video. */
const sounds = (tab: (id: string) => () => void): Item[] => [['isolate', 'isolate', 'Isolate voice', tab('isolate')], ['voice', 'voice', 'Audio effects', tab('voice')], ['clean', 'clean', 'Reduce noise', tab('clean')], ['enhance', 'enhance', 'Enhance voice', tab('enhance')], ['loud', 'loud', 'Loudness', tab('loud')]];
/** The row of a text, in the order people know it. */
const TEXT_ROW = ['addtext', 'text', 'anim', 'del', 'split', 'dup', 'say', 'lasting', 'art', 'fonts', 'bubbles', 'track', 'lines', 'layer', 'basic', 'many', 'texts', 'caplines', 'key', 'kf'];
const textTools = (c: Clip, tab: (id: string) => () => void): Item[] => {
  const on = (f: () => void) => () => { tab('text')(); f(); }, fresh = () => { set({ sel: [] }); addText(); };
  return [['addtext', 'addText', 'Add text', fresh], ['text', 'edit', 'Style', on(() => openWords('styles'))], ['anim', 'anim', 'Animations', on(() => openWords('anims'))],
    ['say', 'say', 'Text to speech', tab('say')], ['lasting', 'lasting', 'Lasting text', () => lastingText(c.id)],
    ['art', 'effects', 'Effects', on(() => openWords('effects'))], ['fonts', 'text', 'Fonts', on(() => openWords('fonts'))], ['bubbles', 'bubble', 'Bubbles', on(() => openWords('bubbles'))],
    ...(c.caption ? [['caplines', 'captions', 'Edit captions', sheet('captions')] as Item] : [['texts', 'rows', 'All texts', openTexts] as Item]),
    ['lines', 'lines', 'Auto split', () => splitText(c.id)]];
};
/** Effects opens a short row of its own: on the picture, or on the person in it. For the chosen clip, or over everything. */
const kinds = (own: boolean): Item[] => ([['video', 'effects', 'Video effects', false], ['body', 'body', 'Body effects', true]] as const).map(([id, icon, name, fxBody]) => [id, icon, name, () => { set({ fxBody, ...(own ? { sheet: 'i:effect', inspect: 'effect' } : { sheet: 'effects', panel: 'effects' }) }); }]);

/** Text opens one too: a new one, words from speech, pictures, and looks to begin with. */
const textKinds = (): Item[] => [['new', 'addText', 'Add text', () => addText()], ['captions', 'captions', 'Captions', sheet('captions')], ['stickers', 'stickers', 'Stickers', sheet('stickers')], ['text', 'templates', 'Text templates', () => set({ sheet: 'text', panel: 'text', texts: false })],
  ...(countTexts(get().project) ? [['texts', 'rows', 'All texts', openTexts] as Item] : []), ['space', 'space', '3D text', () => { set({ sheet: null }); openSpace(); }]];

/** Everything a clip can be given, in the order of the row. */
/** Two keys or more: there is a way between them to shape. */
const KEYED = (c: Clip) => Object.values(c.kf).some((l) => (l?.length ?? 0) > 1);
export const clipTools = (clip: Clip, many = 1, adding = false, picked = 0, looks = get().looks): Item[] => {
  const main = findClip(get().project, clip.id)?.track.kind === 'main';
  const links = followers(get().project, clip.id), c = clip, pic = hasPicture(c), video = c.kind === 'video', moves = video && !c.still, snd = soundOf(c), tab = (id: string) => () => { if (c.kind !== 'audio' && !['audio', 'isolate', 'voice', 'clean', 'enhance', 'loud', 'fade', 'beats'].includes(id)) seekInto(primary() ?? c); /* what is changed has to be in the picture */ openTab(id); };
  const with_ = (m: 'crop' | 'mask', id?: string) => () => { seekInto(primary() ?? c); set({ mode: m, sheet: id ? `i:${id}` : null, ...(id ? { inspect: id } : {}) }); };
  const all: (Item | false)[] = many > 1 || adding ? [
    ['more', adding ? 'check' : 'plus', adding ? `Done, ${many}` : 'Select more', () => set({ adding: !adding })],
    ['split', 'split', 'Split', act.split], groupOf(get().project, get().sel) ? ['ungroup', 'ungroup', 'Ungroup', act.ungroup] : ['group', 'group', 'Group', act.group],
    looks > 0 && ['paste', 'lookOn', 'Paste look', askLook], c.kind === 'video' || c.kind === 'image' || c.kind === 'fx' ? ['adjust', 'adjust', 'Adjust', tab('adjust')] : false, c.kind === 'text' && ['text', 'edit', 'Text style', tab('text')],
    ['off', c.off ? 'eye' : 'eyeOff', c.off ? 'Switch on' : 'Switch off', act.toggleOff], ['dup', 'duplicate', 'Duplicate', act.duplicate], ['del', 'trash', 'Delete', act.remove, true],
  ] : [
    picked > 0 && ['unkey', 'trash', picked > 1 ? 'Delete keys' : 'Delete key', () => deleteChosen(primary()!), true],
    ...(c.kind === 'text' ? textTools(c, tab) : []),
    !main && pic && ['addover', 'plus', 'Add overlay', () => { set({ sel: [], sheet: null }); addMedia('overlay'); }], c.kind === 'sticker' && ['addsticker', 'plus', 'Add sticker', () => set({ sel: [], sheet: 'stickers', panel: 'stickers' })],
    ['split', 'split', 'Split', act.split], !main && pic && ['blend', 'blend', 'Blend', tab('blend')], !main && c.kind !== 'audio' && ['layer', 'raise', 'Layers', tab('layer')],
    c.kind === 'fx' && !!c.effect && ['effect', 'effects', 'Effect', () => { set({ fxBody: forBody(EFFECTS.find((e) => e.id === c.effect) ?? { id: '', group: '' }) }); tab('effect')(); }],
    c.kind === 'fx' && ['filter', 'filters', 'Filter', tab('filter')],
    c.kind === 'fx' && ['adjust', 'adjust', 'Adjust', tab('adjust')], c.kind === 'fx' && ['mask', 'mask', 'Mask', with_('mask', 'mask')],
    (moves || c.kind === 'audio') && ['speed', 'speed', 'Speed', tab('speed')],
    (pic || c.kind === 'sticker') && ['anim', 'anim', 'Animations', tab('anim')],
    snd && ['audio', 'volume', 'Volume', tab('audio')], c.kind === 'audio' && ['fade', 'fade', 'Fade', tab('fade')],
    ...(c.kind === 'audio' ? sounds(tab) : []), c.kind === 'audio' && ['beats', 'beats', 'Beats', tab('beats')], c.kind === 'audio' && ['replace', 'replace', 'Replace', () => replaceSound(c)],
    ['del', 'trash', 'Delete', act.remove, true],
    pic && ['effect', 'effects', 'Effects', () => { seekInto(primary() ?? c); set({ fxBody: false, sheet: 'i:effect', inspect: 'effect' }); }], pic && ['body', 'body', 'Body effects', () => { seekInto(primary() ?? c); set({ fxBody: true, sheet: 'i:effect', inspect: 'effect' }); }], pic && ['filter', 'filters', 'Filters', tab('filter')], pic && ['adjust', 'adjust', 'Adjust', tab('adjust')],
    moves && ['retouch', 'retouch', 'Retouch', tab('retouch')], pic && ['quality', 'quality', 'Video quality', tab('quality')], pic && ['cutout', 'cutout', 'Remove BG', tab('cutout')], pic && ['relight', 'relight', 'Relight', tab('relight')], moves && ['steady', 'steady', 'Stabilize', tab('steady')], ['dup', 'duplicate', 'Duplicate', act.duplicate],
    c.kind !== 'audio' && ['track', 'follow', 'Tracking', tab('track')], moves && ['camera', 'camera', 'Camera tracking', () => { holdMiddle.want = true; tab('track')(); }], pic && ['crop', 'crop', 'Crop', with_('crop')], pic && ['detail', 'zoomIn', 'Close-up', () => startDetail(primary() ?? c)], pic && ['mask', 'mask', 'Mask', with_('mask', 'mask')], pic && ['chroma', 'chroma', 'Chroma key', tab('chroma')],
    c.kind !== 'audio' && c.kind !== 'fx' && ['basic', c.kind === 'text' ? 'canvas' : 'opacity', c.kind === 'text' ? 'Basic' : 'Opacity', tab('basic')], (pic || c.kind === 'sticker') && ['move', 'move', 'Transform', tab('basic')], pic && ['reframe', 'ratio', 'Auto reframe', () => { startAuto('frame'); set({ sheet: 'templates', panel: 'templates' }); }],
    c.kind !== 'audio' && c.kind !== 'fx' && ['blur', 'motion', 'Motion blur', () => { showPart('blur'); tab('kf')(); }], canKey(c) && KEYED(c) && ['graphs', 'curve', 'Graphs', () => { showPart('shape'); tab('kf')(); }],
    pic && ['replace', 'replace', 'Replace', () => replaceClip(c)],
    moves && ['reverse', 'reverse', c.reverse ? 'Forwards' : 'Reverse', act.reverse], video && ['freeze', 'freeze', 'Freeze', act.freeze],
    moves && ['scenes', 'wand', 'Split scenes', () => void splitScenes()],
    video && snd && !c.muted && ['detach', 'detach', 'Extract audio', act.detach], video && soundsOff(get().project, c.id).length > 0 && ['recover', 'detach', 'Recover audio', act.recover], get().project.linked && links.length > 0 && ['link', 'link', links.every((q) => q.free) ? 'Link' : 'Unlink', act.link], ...(video && snd ? sounds(tab) : []), video && snd && ['fade', 'fade', 'Fade', tab('fade')], video && snd && ['beats', 'beats', 'Beats', tab('beats')],
    video && snd && ['mute', c.muted ? 'mute' : 'volume', c.muted ? 'Unmute' : 'Mute', () => editClip(c.id, (q) => { q.muted = !q.muted; })],
    pic && ['over', 'overlay', main ? 'Overlay' : 'Main track', act.toOverlay],
    canKey(c) && ['key', 'keyAdd', 'Keyframe', toggleKey], canKey(c) && ['kf', 'key', 'Keyframes', () => { showPart('keys'); tab('kf')(); }],
    ['look', 'brush', 'Copy look', copyLook], looks > 0 && ['paste', 'lookOn', 'Paste look', askLook],
    ['many', 'group', 'Select more', () => { set({ adding: true }); toast('Tap more clips to choose them too.'); }], ['off', c.off ? 'eye' : 'eyeOff', c.off ? 'Switch on' : 'Switch off', act.toggleOff],
    ['type', 'typed', 'Type to edit', () => set({ sheet: 'type' })],
  ];
  return all.filter((x): x is Item => !!x);
};
export const rootTools = (): Item[] => (get().project.collage ? [['collage', 'collage', 'Layout', () => set({ sheet: 'collage' })], ...TOOLS] : TOOLS);

export const Dock = () => {
  // Only what the buttons depend on, as one string: dragging a clip edits it every frame and must not redraw this.
  useStore((s) => { const c = findClip(s.project, s.sel.at(-1))?.clip; return !c ? (s.project.collage ? 'layout' : '') : `${c.id}${c.kind}${c.assetId}${+c.still}${+c.reverse}${+c.muted}${c.effect}${+!!c.off}${c.group ?? ''}${s.project.linked && c.kind !== 'audio' ? followers(s.project, c.id).map((x) => +!!x.free).join('') : ''}${KEYED(c)}${c.muted ? soundsOff(s.project, c.id).length : ''}`; });
  const clip = primary(), on = useStore((s) => s.sheet), mode = useStore((s) => s.mode), many = useStore((s) => s.sel.length), looks = useStore((s) => s.looks), adding = useStore((s) => s.adding), row = useRef<HTMLDivElement>(null);
  useKeySel(); const picked = chosenOf(clip).length;
  const main = useStore((s) => findClip(s.project, s.sel.at(-1))?.track.kind === 'main');
  const kind = many > 1 || adding ? 'many' : clip?.kind ?? '';
  useEffect(() => { row.current?.scrollTo({ left: 0 }); }, [kind]);
  let items = rootTools();
  if (clip) {
    const pic = hasPicture(clip), have0 = clipTools(clip, many, adding, picked, looks);
    const have = have0, first = [...(picked ? ['unkey'] : []), ...(FIRST[kind !== 'many' && pic && !main ? 'over' : kind] ?? [])].map((id) => have.find((i) => i[0] === id)).filter((x): x is Item => !!x).slice(0, 4);
    first.splice(2, 0, have.find((i) => i[0] === 'del')!); /* third: never the half sign beside Add */ items = [...first, ...have.filter((i) => !first.includes(i))];
    if (kind === 'text') { const layered = !!clip.space || get().project.tracks.some((k) => k.kind === 'overlay' && k.clips.some((x) => x.start < clipEnd(clip) && clipEnd(x) > clip.start)); // with something it can go behind, Layers stands in sight
      const o = [...(picked ? ['unkey'] : []), ...(layered ? [...TEXT_ROW.slice(0, 4), 'layer', ...TEXT_ROW.slice(4).filter((x) => x !== 'layer')] : TEXT_ROW)], at = (i: Item) => (o.includes(i[0]) ? o.indexOf(i[0]) : 99); items = [...have].sort((a, b) => at(a) - at(b)); }
  }
  const words = on === 'tx' || (on === 'text' && !clip), fx = words || on === 'fx' || on === 'i:fx' || on === 'effects' || (on === 'i:effect' && clip?.kind !== 'fx');
  if (fx) items = words ? textKinds() : kinds(on!.startsWith('i:'));
  const line = items.map((i) => i[2]).join();
  // Where a sign happens to end just at the edge, the row would look as if there were no more: a little more room for each cuts one in half.
  useLayoutEffect(() => { const r = row.current; if (!r) return; const fit = () => { const end = r.getBoundingClientRect().right - r.scrollLeft; for (let k = 0; k <= 16; k += 2) { r.style.setProperty('--more', `${k}px`); if (r.scrollWidth <= r.clientWidth + 1 || [...r.children].some((e) => { const b = e.getBoundingClientRect(); return b.left < end - 12 && b.right > end + 8; })) return; } r.style.setProperty('--more', '0px'); }; fit(); const o = new ResizeObserver(fit); o.observe(r); return () => o.disconnect(); }, [line, mode, on]);
  const back = fx ? 'Back to all tools' : clip ? 'Done' : '';
  return (
    <>
      {mode !== 'none' && !on ? <div className={`dock${mode === 'detail' || mode === 'match' || mode === 'crop' ? ' fr' : ''}`}><ModeBar /></div> : (
        <nav className={`dock${back ? ' has' : ''}${fx ? ' few' : ''}`} aria-label={words ? 'Kinds of text' : fx ? 'Kinds of effects' : clip ? 'Clip tools' : 'Tools'}>
          {back && <button type="button" className="dock-back" aria-label={back} title={back} onClick={() => set(fx ? { sheet: null } : { sel: [], sheet: null, mode: 'none', adding: false })}><Icon n="back" s={22} /></button>}
          <div className="dock-row" ref={row} onWheel={(e) => { if (!e.deltaX) e.currentTarget.scrollLeft += e.deltaY; }}>
            {items.map(([id, icon, name, run, bad]) => <button type="button" key={id} className={`${on === id || on === `i:${id}` ? 'on' : ''}${bad ? ' bad' : ''}`} aria-label={SHORT[name] ? name : undefined} onClick={run}><Icon n={icon} s={24} /><span>{SHORT[name] ?? name}</span></button>)}
          </div>
        </nav>
      )}
      {on === 'canvas' && <CanvasSheet />}
      {on === 'background' && <BackSheet />}
      {on === 'project' && <ProjectSheet />}
    </>
  );
};
/** Names that would not fit under a sign in the row. */
const SHORT: Record<string, string> = { 'Switch off': 'Off', 'Switch on': 'On', 'Select more': 'Select' };
