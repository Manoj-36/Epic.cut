// The phone's bottom bar: one row of tools that follows what is chosen and scrolls sideways to the rest, and the blue piece that adds something.
import { useEffect, useRef } from 'react';
import { findClip } from '../../core/model.ts';
import { EFFECTS } from '../../core/catalog.ts';
import { forBody } from '../../core/shelves.ts';
import { Icon } from '../icons.tsx';
import { groupOf } from '../../core/groups.ts';
import { act, askLook, copyLook, edit, editClip, get, primary, set, settle, splitScenes, toast, useStore } from '../store.ts';
import { CanvasSheet } from '../stage/CanvasSheet.tsx';
import { startDetail } from '../stage/framing.ts';
import { ModeBar } from '../stage/ModeBar.tsx';
import { addMedia, canKey, hasPicture, openTab, replaceClip, seekInto, selectNear, soundOf, toggleKey, toggleMarker } from './actions.ts';
import { chosenOf, deleteChosen, useKeySel } from '../keysel.ts';
import { openTexts } from '../panels/Texts.tsx';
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
  ['captions', 'captions', 'Captions', sheet('captions')], ['filters', 'filters', 'Filters', sheet('filters')], ['adjust', 'adjust', 'Adjust', sheet('adjust')], ['canvas', 'ratio', 'Format', () => set({ sheet: 'canvas' })],
  ['effects', 'effects', 'Effects', sheet('fx')], ['text', 'text', 'Text', () => set({ sheet: 'text', panel: 'text', texts: false })], ['audio', 'audio', 'Audio', sheet('audio')], ['transitions', 'transitions', 'Transitions', sheet('transitions')], ['stickers', 'stickers', 'Stickers', sheet('stickers')], ['overlay', 'overlay', 'Overlay', () => { set({ sheet: null }); void addMedia('overlay', 'video/*,image/*'); }],
  ['type', 'typed', 'Type to edit', () => set({ sheet: 'type' })], ['space', 'space', '3D space', () => { set({ sheet: null }); openSpace(); }], ['templates', 'templates', 'Templates', sheet('templates')],
  ['quiet', 'mute', 'Mute clips', () => { set({ sheet: null }); flipSound(); }], ['marker', 'marker', 'Marker', () => { set({ sheet: null }); toggleMarker(); }], ['rows', 'rows', 'Hide, lock', () => set({ sheet: 'rows' })], ['edit', 'clip', 'Edit clip', () => { set({ sheet: null }); selectNear(); }],
  ['project', 'folder', 'Project', () => set({ sheet: 'project' })],
];
const flipSound = () => { edit((p) => { const t = p.tracks.find((q) => q.kind === 'main')!; t.muted = !t.muted; }); settle(); };

/** What matters most for what is chosen comes first, Delete as the third, then all the rest. */
const FIRST: Record<string, string[]> = {
  video: ['split', 'speed', 'audio', 'filter', 'anim'], image: ['split', 'anim', 'filter', 'adjust', 'effect'], text: ['text', 'anim', 'split', 'dup'], sticker: ['anim', 'basic', 'split', 'dup'],
  audio: ['audio', 'speed', 'split', 'dup'], fx: ['effect', 'filter', 'adjust', 'mask', 'dup'], many: ['more', 'split', 'group', 'ungroup', 'dup'],
};
/** What can be put into the video: the blue piece opens it. */
const ADD: Item[] = [
  ['media', 'media', 'Video or photo', () => void addMedia()], ['audio', 'audio', 'Sound', sheet('audio')],
  ['text', 'text', 'Text', () => set({ sheet: 'text', panel: 'text', texts: false })], ['voice', 'mic', 'Your voice', () => { startWith('record'); sheet('audio')(); }],
  ['effects', 'effects', 'Effect', () => set({ fxBody: false, sheet: 'effects', panel: 'effects' })], ['body', 'body', 'Body effect', () => set({ fxBody: true, sheet: 'effects', panel: 'effects' })],
  ['stickers', 'stickers', 'Sticker', sheet('stickers')], ['overlay', 'overlay', 'Picture on top', () => void addMedia('overlay', 'video/*,image/*')],
  ['templates', 'templates', 'Template', sheet('templates')], ['captions', 'captions', 'Captions', sheet('captions')],
];
/** On a computer the chosen panel opens at the left instead. */
const start = (run: () => void) => { set({ sheet: null, sel: [], adding: false, mode: 'none' }); run(); if (!isPhone()) set({ sheet: null }); };
export const Add = () => {
  const open = useStore((s) => s.sheet === 'add'), busy = useStore((s) => s.importing.length > 0), close = () => set({ sheet: null });
  useEffect(() => { if (!open) return; const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } }; addEventListener('keydown', k, true); return () => removeEventListener('keydown', k, true); }, [open]);
  return <>
    {open && <div className="add-veil" onPointerDown={close} />}
    {open && <div className="add-sheet" role="dialog" aria-label="Add">{ADD.map(([id, icon, name, run]) => <button type="button" key={id} onClick={() => start(run)}><Icon n={icon} s={24} /><span>{name}</span></button>)}</div>}
    <button type="button" className={`piece dock-add${busy ? ' busy' : ''}`} aria-expanded={open} aria-label={open ? 'Close' : 'Add'} onClick={() => set({ sheet: open ? null : 'add', mode: 'none' })}><Icon n={open ? 'close' : 'plus'} s={24} /><span>{open ? 'Close' : 'Add'}</span></button>
  </>;
};

/** Effects opens a short row of its own: on the picture, or on the person in it. For the chosen clip, or over everything. */
const kinds = (own: boolean): Item[] => ([['video', 'effects', 'Video effects', false], ['body', 'body', 'Body effects', true]] as const).map(([id, icon, name, fxBody]) => [id, icon, name, () => { set({ fxBody, ...(own ? { sheet: 'i:effect', inspect: 'effect' } : { sheet: 'effects', panel: 'effects' }) }); }]);

export const Dock = () => {
  // Only what the buttons depend on, as one string: dragging a clip edits it every frame and must not redraw this.
  useStore((s) => { const c = findClip(s.project, s.sel.at(-1))?.clip; return c ? `${c.id}${c.kind}${c.assetId}${+c.still}${+c.reverse}${+c.muted}${c.effect}${+!!c.off}${c.group ?? ''}` : ''; });
  const clip = primary(), on = useStore((s) => s.sheet), mode = useStore((s) => s.mode), many = useStore((s) => s.sel.length), looks = useStore((s) => s.looks), adding = useStore((s) => s.adding), row = useRef<HTMLDivElement>(null);
  useKeySel(); const picked = chosenOf(clip).length;
  const main = useStore((s) => findClip(s.project, s.sel.at(-1))?.track.kind === 'main');
  const kind = many > 1 || adding ? 'many' : clip?.kind ?? '';
  useEffect(() => { row.current?.scrollTo({ left: 0 }); }, [kind]);
  let items = TOOLS;
  if (clip) {
    const c = clip, pic = hasPicture(c), video = c.kind === 'video', moves = video && !c.still, snd = soundOf(c), tab = (id: string) => () => { if (c.kind !== 'audio' && id !== 'audio') seekInto(primary() ?? c); /* what is changed has to be in the picture */ openTab(id); };
    const with_ = (m: 'crop' | 'mask', id?: string) => () => { seekInto(primary() ?? c); set({ mode: m, sheet: id ? `i:${id}` : null, ...(id ? { inspect: id } : {}) }); };
    const all: (Item | false)[] = many > 1 || adding ? [
      ['more', adding ? 'check' : 'plus', adding ? `Done, ${many}` : 'Select more', () => set({ adding: !adding })],
      ['split', 'split', 'Split', act.split], groupOf(get().project, get().sel) ? ['ungroup', 'ungroup', 'Ungroup', act.ungroup] : ['group', 'group', 'Group', act.group],
      looks > 0 && ['paste', 'lookOn', 'Paste look', askLook], c.kind === 'video' || c.kind === 'image' || c.kind === 'fx' ? ['adjust', 'adjust', 'Adjust', tab('adjust')] : false, c.kind === 'text' && ['text', 'edit', 'Text style', tab('text')],
      ['off', c.off ? 'eye' : 'eyeOff', c.off ? 'Switch on' : 'Switch off', act.toggleOff], ['dup', 'duplicate', 'Duplicate', act.duplicate], ['del', 'trash', 'Delete', act.remove, true],
    ] : [
      picked > 0 && ['unkey', 'trash', picked > 1 ? 'Delete keys' : 'Delete key', () => deleteChosen(primary()!), true],
      c.kind === 'text' && ['text', 'edit', 'Edit text', tab('text')], c.kind === 'text' && !c.caption && ['texts', 'rows', 'All texts', openTexts],
      ['split', 'split', 'Split', act.split],
      c.kind === 'fx' && !!c.effect && ['effect', 'effects', 'Effect', () => { set({ fxBody: forBody(EFFECTS.find((e) => e.id === c.effect) ?? { id: '', group: '' }) }); tab('effect')(); }],
      c.kind === 'fx' && ['filter', 'filters', 'Filter', tab('filter')],
      c.kind === 'fx' && ['adjust', 'adjust', 'Adjust', tab('adjust')], c.kind === 'fx' && ['mask', 'mask', 'Mask', with_('mask', 'mask')],
      (moves || c.kind === 'audio') && ['speed', 'speed', 'Speed', tab('speed')],
      (pic || c.kind === 'text' || c.kind === 'sticker') && ['anim', 'anim', 'Animation', tab('anim')],
      snd && ['audio', 'volume', 'Volume', tab('audio')],
      ['del', 'trash', 'Delete', act.remove, true],
      pic && ['effect', 'effects', 'Effects', () => { seekInto(primary() ?? c); set({ fxBody: false, sheet: 'i:effect', inspect: 'effect' }); }], pic && ['body', 'body', 'Body effects', () => { seekInto(primary() ?? c); set({ fxBody: true, sheet: 'i:effect', inspect: 'effect' }); }], pic && ['filter', 'filters', 'Filters', tab('filter')], pic && ['adjust', 'adjust', 'Adjust', tab('adjust')],
      pic && ['cutout', 'cutout', 'Cutout', tab('cutout')], ['dup', 'duplicate', 'Duplicate', act.duplicate],
      c.kind !== 'audio' && ['track', 'follow', 'Follow', tab('track')], pic && ['crop', 'crop', 'Crop', with_('crop')], pic && ['detail', 'zoomIn', 'Close-up', () => startDetail(primary() ?? c)], pic && ['mask', 'mask', 'Mask', with_('mask', 'mask')], pic && ['chroma', 'chroma', 'Green screen', tab('chroma')],
      c.kind !== 'audio' && c.kind !== 'fx' && ['basic', 'opacity', 'Opacity', tab('basic')],
      pic && ['replace', 'replace', 'Replace', () => void replaceClip(c)],
      moves && ['reverse', 'reverse', c.reverse ? 'Forwards' : 'Reverse', act.reverse], video && ['freeze', 'freeze', 'Freeze', act.freeze],
      moves && ['scenes', 'wand', 'Split scenes', () => void splitScenes()],
      video && snd && !c.muted && ['detach', 'detach', 'Detach audio', act.detach],
      video && snd && ['mute', c.muted ? 'mute' : 'volume', c.muted ? 'Unmute' : 'Mute', () => editClip(c.id, (q) => { q.muted = !q.muted; })],
      pic && ['over', 'overlay', main ? 'To overlay' : 'To main', act.toOverlay],
      canKey(c) && ['key', 'keyAdd', 'Keyframe', toggleKey], canKey(c) && ['kf', 'key', 'Keyframes', tab('kf')],
      ['look', 'brush', 'Copy look', copyLook], looks > 0 && ['paste', 'lookOn', 'Paste look', askLook],
      ['many', 'group', 'Select more', () => { set({ adding: true }); toast('Tap more clips to choose them too.'); }], ['off', c.off ? 'eye' : 'eyeOff', c.off ? 'Switch on' : 'Switch off', act.toggleOff],
      ['type', 'typed', 'Type to edit', () => set({ sheet: 'type' })],
    ];
    const have = all.filter((x): x is Item => !!x), first = [...(picked ? ['unkey'] : []), ...FIRST[kind]].map((id) => have.find((i) => i[0] === id)).filter((x): x is Item => !!x).slice(0, 4);
    first.splice(2, 0, have.find((i) => i[0] === 'del')!); /* third: never the half sign beside Add */ items = [...first, ...have.filter((i) => !first.includes(i))];
  }
  const fx = on === 'fx' || on === 'i:fx' || on === 'effects' || (on === 'i:effect' && clip?.kind !== 'fx');
  if (fx) items = kinds(on!.startsWith('i:'));
  const back = fx ? 'Back to all tools' : clip ? 'Done' : '';
  return (
    <>
      {mode !== 'none' && !on ? <div className={`dock${mode === 'detail' || mode === 'match' ? ' fr' : ''}`}><ModeBar /></div> : (
        <nav className={`dock${back ? ' has' : ''}${fx ? ' few' : ''}`} aria-label={fx ? 'Kinds of effects' : clip ? 'Clip tools' : 'Tools'}>
          {back && <button type="button" className="dock-back" aria-label={back} title={back} onClick={() => set(fx ? { sheet: null } : { sel: [], sheet: null, mode: 'none', adding: false })}><Icon n="back" s={22} /></button>}
          <div className="dock-row" ref={row} onWheel={(e) => { if (!e.deltaX) e.currentTarget.scrollLeft += e.deltaY; }}>
            {items.map(([id, icon, name, run, bad]) => <button type="button" key={id} className={`${on === id || on === `i:${id}` ? 'on' : ''}${bad ? ' bad' : ''}`} aria-label={SHORT[name] ? name : undefined} onClick={run}><Icon n={icon} s={24} /><span>{SHORT[name] ?? name}</span></button>)}
          </div>
          <Add />
        </nav>
      )}
      {on === 'canvas' && <CanvasSheet />}
      {on === 'project' && <ProjectSheet />}
    </>
  );
};
/** Names that would not fit under a sign in the row. */
const SHORT: Record<string, string> = { Animation: 'Animate', 'Switch off': 'Off', 'Switch on': 'On', 'Select more': 'Select' };
