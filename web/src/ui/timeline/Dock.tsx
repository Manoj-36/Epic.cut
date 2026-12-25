// The phone's bottom toolbar: tools when nothing is selected, actions for the clip when one is.
import { useEffect, useRef } from 'react';
import { findClip } from '../../core/model.ts';
import { EFFECTS } from '../../core/catalog.ts';
import { forBody } from '../../core/shelves.ts';
import { Icon } from '../icons.tsx';
import { groupOf } from '../../core/groups.ts';
import { act, askLook, copyLook, editClip, get, primary, set, splitScenes, toast, useStore } from '../store.ts';
import { CanvasSheet } from '../stage/CanvasSheet.tsx';
import { startDetail } from '../stage/framing.ts';
import { ModeBar } from '../stage/ModeBar.tsx';
import { addMedia, canKey, hasPicture, openTab, replaceClip, seekInto, selectNear, soundOf, toggleKey, toggleMarker } from './actions.ts';
import { chosenOf, deleteChosen, useKeySel } from '../keysel.ts';
import { openTexts } from '../panels/Texts.tsx';
import { openSpace } from '../space/space.ts';
import './timeline.css';

type Item = [id: string, icon: string, name: string, run: () => void, bad?: boolean];
const sheet = (id: string) => () => set({ sheet: id, panel: id });
/** In the order of the editors most people know, so that nobody has to look for a tool. */
const TOOLS: Item[] = [
  ['edit', 'clip', 'Edit', selectNear], ['audio', 'audio', 'Audio', sheet('audio')], ['text', 'text', 'Text', () => set({ sheet: 'text', panel: 'text', texts: false })], ['effects', 'effects', 'Effects', sheet('fx')], ['overlay', 'overlay', 'Overlay', () => void addMedia('overlay', 'video/*,image/*')],
  ['captions', 'captions', 'Captions', sheet('captions')], ['filters', 'filters', 'Filters', sheet('filters')], ['adjust', 'adjust', 'Adjust', sheet('adjust')], ['stickers', 'stickers', 'Stickers', sheet('stickers')], ['transitions', 'transitions', 'Transitions', sheet('transitions')],
  ['canvas', 'ratio', 'Canvas', () => set({ sheet: 'canvas' })], ['space', 'space', '3D space', openSpace], ['templates', 'templates', 'Templates', sheet('templates')], ['type', 'typed', 'Type to edit', () => set({ sheet: 'type' })], ['marker', 'marker', 'Marker', toggleMarker], ['rows', 'rows', 'Timeline', () => set({ sheet: 'rows' })],
];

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
      ['del', 'trash', 'Delete', act.remove],
      pic && ['effect', 'effects', 'Effects', () => { seekInto(primary() ?? c); set({ sheet: 'i:fx' }); }], pic && ['filter', 'filters', 'Filters', tab('filter')], pic && ['adjust', 'adjust', 'Adjust', tab('adjust')],
      pic && ['cutout', 'cutout', 'Cutout', tab('cutout')], ['dup', 'duplicate', 'Duplicate', act.duplicate],
      c.kind !== 'audio' && ['track', 'follow', 'Follow', tab('track')], pic && ['crop', 'crop', 'Crop', with_('crop')], pic && ['detail', 'zoomIn', 'Close-up', () => startDetail(primary() ?? c)], pic && ['mask', 'mask', 'Mask', with_('mask', 'mask')], pic && ['chroma', 'chroma', 'Green screen', tab('chroma')],
      c.kind !== 'audio' && c.kind !== 'fx' && ['basic', 'opacity', 'Opacity', tab('basic')],
      pic && ['replace', 'replace', 'Replace', () => void replaceClip(c)],
      moves && ['reverse', 'reverse', c.reverse ? 'Forwards' : 'Reverse', act.reverse], video && ['freeze', 'freeze', 'Freeze', act.freeze],
      moves && ['scenes', 'wand', 'Split scenes', () => void splitScenes()],
      video && snd && !c.muted && ['detach', 'detach', 'Detach audio', act.detach],
      video && snd && ['mute', c.muted ? 'mute' : 'volume', c.muted ? 'Unmute' : 'Mute', () => editClip(c.id, (q) => { q.muted = !q.muted; })],
      pic && ['over', 'overlay', main ? 'To overlay' : 'To main', act.toOverlay],
      canKey(c) && ['key', 'keyAdd', 'Add keyframe', toggleKey], canKey(c) && ['kf', 'key', 'Keyframes', tab('kf')],
      ['look', 'brush', 'Copy look', copyLook], looks > 0 && ['paste', 'lookOn', 'Paste look', askLook],
      ['many', 'group', 'Select more', () => { set({ adding: true }); toast('Tap more clips to choose them too.'); }], ['off', c.off ? 'eye' : 'eyeOff', c.off ? 'Switch on' : 'Switch off', act.toggleOff],
      ['type', 'typed', 'Type to edit', () => set({ sheet: 'type' })],
    ];
    items = all.filter((x): x is Item => !!x);
  }
  const fx = on === 'fx' || on === 'i:fx' || on === 'effects' || (on === 'i:effect' && clip?.kind !== 'fx');
  if (fx) items = kinds(on!.startsWith('i:'));
  return (
    <>
      {mode !== 'none' && !on ? <div className={`dock${mode === 'detail' || mode === 'match' ? ' fr' : ''}`}><ModeBar /></div> : (
        <nav className={`dock${clip ? ' has' : ''}${fx ? ' few' : ''}`} aria-label={fx ? 'Kinds of effects' : clip ? 'Clip tools' : 'Tools'}>
          {(clip || fx) && <button type="button" className="dock-back" aria-label="Back to all tools" onClick={() => set(fx ? { sheet: null } : { sel: [], sheet: null, mode: 'none', adding: false })}><Icon n="back" s={22} /></button>}
          <div className="dock-row" ref={row}>{items.map(([id, icon, name, run, bad]) => <button type="button" key={id} aria-label={id === 'type' ? 'Type an edit' : undefined} className={`${on === id || on === `i:${id}` ? 'on' : ''}${bad ? ' bad' : ''}`} onClick={run}><Icon n={icon} s={23} /><span>{name}</span></button>)}</div>
        </nav>
      )}
      {on === 'canvas' && <CanvasSheet />}
    </>
  );
};
