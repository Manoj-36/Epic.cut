// The tabs of the pickers, by theme. A look may stand in several tabs. What a tab lists by name comes first, then
// everything of the groups it takes over from the catalogue, so a new look always has a place without a line here.
import { EFFECTS, FILTERS, TRANSITIONS, WAITING } from './catalog.ts';
import { needOf } from './wear.ts';

export type ShelfSet = 'filter' | 'effect' | 'body' | 'transition';
export interface Shelf { name: string; ids: string[] }
interface Item { id: string; group: string }
type Row = [name: string, ids: string, groups?: string[]];

const PEOPLE = new Set(['Eyes and face', 'Body', 'Clones', 'Staged']), LOOSE = new Set(['detailboxes', 'detailloops']);
/** Effects that sit on a person. They have a picker of their own. */
export const forBody = (e: Item) => !!needOf(e.id) || (PEOPLE.has(e.group) && !LOOSE.has(e.id));

const ROWS: Record<ShelfSet, Row[]> = {
  filter: [
    ['Featured', 'peachfilm goldenhaze tealnight rustsea jadestock golden kindlight clearsky tealfire film90 marigold skin lagoon nightdrive noir daybreak studioday chai coppersea neonrain matinee mango rosewater polaroid firecracker'],
    ['New Year', 'midnightgold champagne rosecountdown firecracker diya volt', ['New Year']],
    ['Christmas', 'fairylights pinewood gingerbread lampglow cocoa', ['Christmas']],
    ['Life', 'daybreak clean monsoon linen cotton bakery streetlamp chai', ['Everyday', 'Soft']],
    ['Portrait', 'skin powder paleshore rosewater silver softlead', ['Portrait']],
    ['Festive', 'golden firecracker lampglow', ['Festival']],
    ['Landscape', 'meadow freshair monsoon golden forest dune coppersea overcast', ['Travel']],
    ['Winter', 'ice slate', ['Winter']],
    ['Movies', 'nightdrive noir reelone', ['Cinema']],
    ['Retro', 'oldgold bleach', ['Film']],
    ['Digital camera', '', ['Digital camera']],
    ['Mono', 'silver', ['Black and white']],
    ['Night', 'thriller duskblue diya', ['Night']],
    ['Food', 'daybreak lampglow haldi citrus', ['Food']],
    ['Natural', '', ['Natural']],
    ['Creamy', '', ['Creamy']],
    ['Photo booth', 'polaroid contact softlead', ['Photo booth']],
    ['Pets', 'kindlight', ['Pets']],
    ['Bold', 'tealfire ultraviolet neonrain', ['Bold']],
  ],
  effect: [
    ['Trending', 'timetrail punch lightburst foilsweep neonscan spectre camerapops prismsplit burnthrough mirrorball inkframes glow split fireworks pulsezoom halation leak tape echo facets glitch sparkle zoomblur dream openshutter comic digicam rainbowecho chrome strobe shake printframe filmburn kaleido hearts blackout neon spinblur super8 glints'],
    ['New Year', 'sparkle dust confetti', ['Party']],
    ['Classic', 'blur dream glow tiltshift focusring shake handheld blackout riser vertigo grain bars mirror crisp smoothskin', ['Lens']],
    ['Light', 'lightburst mirrorball neonscan glow halation anamorphic glints filmburn neon eyelids', ['Light']],
    ['Sparkle', 'sparkle glints dust fireflies lights embers confetti bokeh disco hearts bubbles snow'],
    ['Retro', 'halation pixel crt', ['Retro']],
    ['Glitch', 'timetrail tape fringe slip negflash scan', ['Glitch']],
    ['Distortion', 'fisheye facets sidemelt upsmear pull drip wave swirl jelly loupe ribbed', ['Mirror worlds']],
    ['Motion', 'zoomblur spinblur streak splitshake', ['Motion']],
    ['Split', 'facets split detailboxes detailloops mirror quadmirror', ['Split']],
    ['Texture', 'grain oldfilm halftone', ['Materials']],
    ['Comics', 'comic halftone news riso poster boldink letters focuslines', ['Drawn and printed', 'Art']],
    ['Nature', 'fireflies aurora rays leak', ['Nature']],
    ['Frames', 'printframe viewfinder torn bars nested super8 colourframe', ['Frames and grounds']],
  ],
  body: [
    ['Trending', 'aura eyeglow paperstars mirrortwin livewire lightwings crayonline chalkline copyfan eyestars strobecopies nightfigure greyworld copyring facelight whitefigure eyetrails colourechoes smoulder'],
    ['Clone', 'colourechoes oneafterother quickposes', ['Clones']],
    ['Glowing lines', 'aura livewire eyetrails handlight handsparks bodyscan lightdisc eyeglow smoulder'],
    ['Outline', 'chalkline aura livewire dotbody paperfigure whitefigure measured colourechoes plainground', ['Outlines']],
    ['Graffiti', '', ['Graffiti']],
    ['Superpowers', 'eyeglow handsparks eyefire', ['Superpowers']],
    ['Masks', 'catdoodle partymask pixelshades eyestars eyeband eyefire'],
    ['Eyes', '', ['Eyes and face']],
    ['Mood', 'greyworld nightfigure smoulder backlit', ['Body', 'Staged']],
  ],
  transition: [
    ['Trending', 'mix black flashzoom whipL zoomin glitch rgbsplit leak pullin shakecut swirl filmburn blinkeye wavewarp spin cube snapshot rollzoom photowall eyezoom sparkledust liquid tapeglitch impactframes curl jolt squeezein slash petals fire'],
    ['Basic', 'mix black white wipe slideL', ['Basic']],
    ['Camera', '', ['Camera']],
    ['Zoom', '', ['Zoom']],
    ['Slide', '', ['Slide']],
    ['Light', 'flashcut white', ['Light']],
    ['Glitch', 'rgbshake', ['Glitch']],
    ['Spin', '', ['Spin']],
    ['Distort', '', ['Distort']],
    ['Mask', '', ['Mask']],
    ['Wipe', '', ['Wipe']],
    ['3D', 'fold', ['3D']],
    ['Paper', '', ['Paper']],
    ['Nature', '', ['Nature']],
  ],
};

const fill = (set: ShelfSet, items: Item[]): Shelf[] => {
  const known = new Set(items.map((i) => i.id)), rows = ROWS[set], taken = new Set(rows.flatMap((r) => r[2] ?? []));
  const out = rows.map(([name, ids, groups = []]) => ({ name, ids: [...new Set([...ids.split(' ').filter((x) => known.has(x)), ...items.filter((i) => groups.includes(i.group)).map((i) => i.id)])] }));
  const has = new Set(out.flatMap((s) => s.ids));
  // A group nobody has given a tab yet keeps its own name.
  for (const i of items) if (!has.has(i.id)) { const name = taken.has(i.group) ? rows[0][0] : i.group, s = out.find((q) => q.name === name); if (s) s.ids.push(i.id); else out.push({ name, ids: [i.id] }); }
  return out.filter((s) => s.ids.length);
};
export const SHELVES: Record<ShelfSet, Shelf[]> = {
  filter: fill('filter', FILTERS), effect: fill('effect', EFFECTS.filter((e) => !forBody(e))),
  body: fill('body', EFFECTS.filter((e) => forBody(e) || e.id === 'backlit')), transition: fill('transition', TRANSITIONS),
};
/** Names written in the lists above that the catalogue does not know, for the test. */
export const strangers = () => (Object.keys(ROWS) as ShelfSet[]).flatMap((set) => { const all = new Set((set === 'filter' ? FILTERS : set === 'transition' ? TRANSITIONS : EFFECTS).map((i) => i.id)); return ROWS[set].flatMap((r) => r[1].split(' ')).filter((x) => x && !all.has(x) && !WAITING.has(x)); });
