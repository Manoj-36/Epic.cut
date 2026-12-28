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
    ['Trending', 'punch soulout blurshake split diamondzoom lightburst tape dvcam edgeglow camfocus heartbokeh prismsplit filmframe softleak glitch openshutter'],
    ['Basic', 'slowzoom pullback blur vignette glow shake pulsezoom swing blink spotlight fisheye bars grain crisp smoothskin blackout'],
    ['Intro & Outro', 'fadein fadeout blurin blurout flashin flashout irisin irisout openup closedown zoomout zoomaway bladesopen tvon tvoff riser eyelids countdown'],
    ['Blur', 'blur camfocus zoomblur spinblur streak focusring tiltshift bokeh blurframe dizzy upsmear sidemelt dragshutter openshutter spectre frost double'],
    ['Light', 'lightburst softleak lightsweep leak flare bloompulse corona halation glow anamorphic glints rays rainbow beams spotlight blink whitebloom lightning', ['Light']],
    ['Glitch', 'glitch split splitshake datamosh tear static timetrail pull scandrag bits drip hologram code letters scan crt fringe slip', ['Glitch']],
    ['Retro', 'dvcam datestamp tape digicam viewfinder crt tvon scan pocket pixel oldfilm super8 halftone news riso', ['Retro']],
    ['Film', 'filmframe filmburn burnthrough grain super8 oldfilm halation bars slip datestamp filmneg'],
    ['Party', 'discolights mirrorball colourflash strobe beatflash camerapops beams disco confetti fireworks goldrain countdown', ['Party']],
    ['Dreamy', 'dream softleak lights heartbokeh sparkle dust bubbles fireflies fog bokeh rainbow whitebloom foilsweep butterflies'],
    ['Motion', 'punch soulout blurshake shake pulsezoom heartbeat diamondzoom slowzoom pullback swing quake handheld zoomblur spinblur streak echo timetrail macrodash dizzy vertigo', ['Motion']],
    ['Split', 'tri tiles wall duo nested mirror quadmirror facets diamondzoom', ['Split']],
    ['Mirror', 'mirror quadmirror kaleido water trimirror corridor droste planet facets', ['Mirror worlds']],
    ['Distort', 'ripple waterring swirl jelly fisheye wave loupe pull sidemelt fringe planet ribbed vertigo', ['Lens']],
    ['Nature', 'snow rain butterflies meteors leaves edgefire petals aurora lightning fog drops fireflies undersea embers rays', ['Nature']],
    ['Love', 'heartbokeh hearts heartbeat petals butterflies sparkle softleak dream'],
    ['Sparkle', 'sparkle glints dust goldrain embers fireflies meteors lights bubbles'],
    ['Neon', 'neon edgeglow neonscan electric rainbowecho hologram code'],
    ['Comic', 'comicburst comic inkframes focuslines halftone boldink sketch hatch riso news'],
    ['Art', 'sketch oil watercolour hatch engrave blueprint contour ridges photocopy glasspanes', ['Drawn and printed']],
    ['Color', 'huewave onecolour duotone xray thermal night infra invert solar poster disco colourflash', ['Art']],
    ['Texture', 'paper torn grain foilsweep prismsplit shards chrome frost ribbed', ['Materials']],
    ['Frames', 'filmframe blurframe printframe torn viewfinder bars colourframe garland comicburst electric edgefire', ['Frames and grounds']],
    ['New Year', 'fireworks countdown goldrain confetti sparkle garland discolights'],
    ['Design', 'detailboxes detailloops detailrow detailcurve squaresign colourband colourground'],
  ],
  body: [
    ['Trending', 'aura bodyblur greyworld lightwings pulselines bodytrippy stickeredge copyfan livewire eyeglow bodyglitch paperstars colourechoes nightfigure bodyspot mirrortwin'],
    ['Background', 'bodyblur greyworld bodydream bodyspot bodycomic bodytrippy bodyglitch heartback spraywall scribbled negaworld halfworld plainground backlit', ['Behind']],
    ['Outline', 'stickeredge chalkline livewire crayonline dotline paperfigure whitefigure', ['Outlines']],
    ['Glow', 'aura livewire pulselines runlight eyeglow lightwings handlight handorbs handsparks eyetrails bodyscan lightdisc'],
    ['Clone', 'mirrortwin copyfan crowd copyring sidebyside strobecopies colourechoes oneafterother quickposes', ['Clones']],
    ['Eyes', 'eyeglow eyefire eyestars eyetrails stormeyes bigeyes eyedive eyeband'],
    ['Face', 'pixelshades catdoodle partymask facelight facefocus facelock', ['Eyes and face']],
    ['Graffiti', '', ['Graffiti']],
    ['Power', 'handorbs stormeyes dashtrail lightwings eyefire handsparks smoulder', ['Superpowers']],
    ['Body', 'nightfigure dotbody bodyscan smoulder paperfigure', ['Body']],
    ['Cutout', 'plainground whitefigure measured closeupbox', ['Staged']],
  ],
  transition: [
    ['Trending', 'zoomin whipL flashcut mix flare shakecut morph cube glitch burn liquid spin pullacross leak curl passthrough torn hardflash lightspeed blurmix'],
    ['Basic', 'wipe uncover', ['Basic']],
    ['Camera', 'morph lightspeed', ['Camera', 'Morph']],
    ['Light', 'white bright flashcut burn', ['Organic', 'Flash and colour']],
    ['Glitch', 'shakecut negcut', ['Digital']],
    ['Shapes', 'halves', ['Shape']],
    ['Slide', 'pullacross bow', ['Slide']],
    ['3D', 'passthrough fold', ['3D']],
    ['Distortion', 'fishpop twist elastic matchmelt drops', ['Stretch', 'Glass and water']],
    ['Paper', 'foil', ['Paper and print']],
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
