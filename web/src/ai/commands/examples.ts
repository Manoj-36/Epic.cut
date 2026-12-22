// Sentences that work. They are the suggestions while typing, the nearest meanings when something was not understood,
// the help, and the list in docs/commands.md. A test checks that each one is understood without doubt.
import type { Choice, Facts, Kind } from './plan.ts';
import { type Tok, read } from './read.ts';
import { FILLER, norm } from './words.ts';

export interface Example { say: string; group: string; for?: Kind[]; needs?: 'music' | 'captions' | 'text' | 'many' | 'stickers' }
const G = (group: string, list: string, o: Omit<Example, 'say' | 'group'> = {}): Example[] => list.trim().split('\n').map((s) => ({ say: s.trim(), group, ...o }));
export const EXAMPLES: Example[] = [
  ...G('Cut', `cut the silent parts
    cut the noisy parts
    cut the first 5 seconds
    cut the last 3 seconds
    cut from 0:10 to 0:15
    keep only 0:05 to 0:20
    split here
    split into 3 equal parts
    split at the scene changes
    delete this clip
    delete everything after the playhead
    trim 2 seconds from the start
    remove pauses longer than 1 second`, { for: ['clip', 'video'] }),
  ...G('Cut', `delete the last clip
    keep only this clip
    move the last clip to the start
    swap clip 1 and 2
    reverse the order of the clips
    shuffle the clips`, { needs: 'many' }),
  ...G('Cut', 'close the gaps between clips\nduplicate this clip\nset every photo to 2 seconds'),
  ...G('Words', `remove the ums and repeated words
    cut the word "basically"
    go to where I say "hello"
    delete all captions
    make the captions yellow
    move the captions to the top
    make the captions bigger
    hide the captions`, { needs: 'captions', for: ['caption'] }),
  ...G('Words', `add captions
    add Kannada captions
    add Hindi captions with karaoke style
    add English captions in yellow`),
  ...G('Time', `make it 2x speed
    slow motion
    make it a bit faster
    add a speed ramp
    reverse the clip
    freeze this frame for 2 seconds
    normal speed
    speed it up to fit 30 seconds`, { for: ['clip', 'video'] }),
  ...G('Sound', `add happy music
    add energetic music
    add calm music
    add a whoosh sound at 0:03
    make it louder
    set the volume to 50%
    mute the video
    mute from 0:05 to 0:10
    reduce the background noise
    make my voice deep
    detach the sound`, { for: ['sound', 'video', 'clip'] }),
  ...G('Sound', `lower the music when someone speaks
    make the music quieter
    fade out the music
    cut to the beat
    mark the beats
    remove the music`, { needs: 'music', for: ['music'] }),
  ...G('Shape', `make it vertical
    make it square
    make it 16:9
    fill the screen
    fill the empty space with blur
    show the whole picture
    follow the person and make it vertical
    crop the top by 10%`),
  ...G('Look', `make it cinematic
    make it brighter
    make it warmer
    more contrast
    black and white
    make it look like night
    make it look vintage
    fix the colours
    add the golden hour filter
    add the VHS effect
    add the glitch effect from 0:02 to 0:04
    add snow
    sharpen it
    remove the filter
    apply this look to all clips`, { for: ['clip', 'video', 'photo', 'overlay'] }),
  ...G('Look', 'add smooth transitions everywhere\nadd zoom transitions\nremove all transitions', { needs: 'many' }),
  ...G('Move', `slowly zoom in
    zoom in here
    slowly zoom out
    rotate it 90 degrees
    mirror it
    make it smaller
    put it in the top right corner
    make it 50% transparent
    move it from left to right
    add motion blur`, { for: ['clip', 'video', 'photo', 'overlay', 'sticker'] }),
  ...G('People', `remove the background
    blur the background
    blur my face
    blur all faces
    put a spotlight on the person
    zoom in on my face
    put sunglasses on my face`, { for: ['clip', 'video', 'photo'] }),
  ...G('Text', `add text "Hello" at the top
    add a big yellow title "My trip"
    write "Thank you" at the end
    add a heart sticker
    add a red arrow in the top left corner`),
  ...G('Text', `make the text bigger
    make the text red
    make the text bold
    change the text to "Welcome"
    animate the text with typewriter
    move the text to the bottom
    make the text follow the face
    delete the text`, { needs: 'text', for: ['text'] }),
  ...G('Finish', `make a 15 second reel
    save as a template
    export in 1080p
    save as 4K
    save this picture
    set 30 fps
    undo`),
];

const ideasOf = (ts: Tok[]) => { const out = new Set<string>(); for (const t of ts) { for (const c of t.c) out.add(c); if (!FILLER.has(t.w) && t.w.length > 1) out.add(`=${t.w}`); } return out; };
const DULL = new Set(['please', 'it', 'this', 'to', 'at', 'and', 'from', 'all', 'in_', 'clip', 'video', 'make', 'add', 'cut', 'remove', 'how']);
let known: { e: Example; ideas: Set<string>; words: string[] }[] | null = null;
const table = () => (known ??= EXAMPLES.map((e) => ({ e, ideas: ideasOf(read(e.say).toks), words: norm(e.say).split(/[^\p{L}\p{M}\p{N}%:]+/u).filter(Boolean) })));
const fits = (e: Example, f: Facts) => (e.needs === 'music' ? f.music : e.needs === 'captions' ? f.captions : e.needs === 'text' ? f.text : e.needs === 'many' ? f.clips > 1 : e.needs === 'stickers' ? f.stickers : true);
const suits = (e: Example, f: Facts) => (f.sel ? (e.for?.includes(f.sel) ? 1 : 0) : 0);

/** What to offer for the letters typed so far. With nothing typed: what is most useful for the selected clip. */
export const suggest = (typed: string, f: Facts, most = 6, recent: string[] = []): string[] => {
  const text = norm(typed).trim(), words = text.split(/[^\p{L}\p{M}\p{N}%:]+/u).filter(Boolean);
  if (!words.length) {
    const start = f.sel && f.sel !== 'clip' && f.sel !== 'video' ? table().filter(({ e }) => suits(e, f) && fits(e, f)).map(({ e }) => e.say) : [f.sound && 'cut the silent parts', f.sound && !f.captions && 'add captions', !f.music && 'add happy music', f.music && 'cut to the beat', f.captions && 'remove the ums and repeated words', !f.tall && 'make it vertical', f.bars && 'fill the screen', f.clips > 1 && !f.transitions && 'add smooth transitions everywhere', 'make it cinematic', 'add text "Hello" at the top', 'make a 15 second reel'].filter((x): x is string => !!x);
    return start.slice(0, most);
  }
  const last = words.at(-1)!, whole = new Set(words.slice(0, -1)), toks = read(text).toks, idea = ideasOf(toks.at(-1)?.fixed ? toks.slice(0, -1) : toks); for (const d of DULL) idea.delete(d);
  const old = recent.filter((r) => norm(r).startsWith(text) && norm(r) !== text).slice(0, 2);
  const list = table().filter(({ e }) => fits(e, f)).map(({ e, ideas, words: ws }) => {
    let s = 0, n = 0; for (const w of whole) if (ws.includes(w)) { s += DULL.has(w) || FILLER.has(w) ? 0.4 : 2; n++; }
    if (ws.some((w) => w.startsWith(last))) { s += last.length > 1 ? 1.6 : 0.8; n++; }
    if (norm(e.say).startsWith(text)) s += 3;
    for (const i of idea) if (ideas.has(i)) { s += i[0] === '=' ? 0.6 : 1.4; n++; }
    return { say: e.say, s: n ? s + suits(e, f) * 0.5 : 0 };
  }).filter((x) => x.s >= 1.2 && norm(x.say) !== text).sort((a, b) => b.s - a.s).filter((x, _i, a) => x.s >= a[0].s * 0.45).map((x) => x.say);
  return [...new Set([...old, ...list])].slice(0, most);
};
/** The two or three sentences that come closest to one that was not understood. */
export const nearest = (sentence: string, f: Facts, most = 3): Choice[] => {
  const idea = ideasOf(read(sentence).toks), light = new Set([...idea].filter((i) => DULL.has(i)));
  const list = table().map(({ e, ideas }) => { let s = 0; for (const i of idea) if (ideas.has(i)) s += light.has(i) ? 0.3 : i[0] === '=' ? 0.8 : 1.5; return { say: e.say, s: s ? s + suits(e, f) * 0.2 + (fits(e, f) ? 0.2 : -0.4) : 0 }; }).filter((x) => x.s > 0.6).sort((a, b) => b.s - a.s).slice(0, most).map((x) => x.say);
  return (list.length ? list : suggest('', f, most)).map((s) => ({ label: s[0].toUpperCase() + s.slice(1), say: s }));
};
