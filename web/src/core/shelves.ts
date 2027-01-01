// The tabs of the pickers, by theme. A look may stand in several tabs. What a tab lists by name comes first, then
// everything of the groups it takes over from the catalogue, so a new look always has a place without a line here.
import { EFFECTS, FILTERS, TRANSITIONS, WAITING } from './catalog.ts';
import { needOf } from './wear.ts';

export type ShelfSet = 'filter' | 'effect' | 'body' | 'transition';
export interface Shelf { name: string; ids: string[] }
interface Item { id: string; group: string }
type Row = [name: string, ids: string, groups?: string[]];

const PEOPLE = new Set(['Tracking', 'Eyes and face', 'Body', 'Clones', 'Staged']), LOOSE = new Set(['detailboxes', 'detailloops']);
/** Effects that sit on a person. They have a picker of their own. */
export const forBody = (e: Item) => !!needOf(e.id) || (PEOPLE.has(e.group) && !LOOSE.has(e.id));

const ROWS: Record<ShelfSet, Row[]> = {
  filter: [
    ['Trending', 'oldmoney tealfire sunkissed darkacademia coppersea golden film90 kindlight matcha daydream slate cyberpunk vintage latte rustsea cotton peachfilm noir moonlight'],
    ['Portrait', 'peachfilm silver', ['Portrait', 'Creamy']],
    ['Life', 'freshair volt bakery cotton linen chai', ['Life']],
    ['Movies', 'nightdrive noir goldennoir reelone goldenhaze', ['Movies']],
    ['Film', 'film90 polaroid', ['Film']],
    ['Retro', 'oldgold lofi sprockets matinee', ['Retro']],
    ['Night', 'thriller duskblue diya cyberpunk', ['Night']],
    ['Food', 'mango lampglow haldi citrus', ['Food']],
    ['Scenery', 'freshair monsoon golden forest dune lagoon meadow overcast', ['Scenery']],
    ['Black & white', 'silver fourposes', ['Black & white']],
    ['Vibe', 'vaporwave candy condensed strawberry', ['Vibe']],
    ['Stylized', 'tealfire ultraviolet neonrain roseneon neonnight', ['Stylized']],
    ['Seasons', 'sakura meadow summer autumn', ['Seasons']],
    ['Festival', 'midnightgold champagne rosecountdown fairylights pinewood gingerbread firecracker marigold rosewater haldi silk diya mandap golden lampglow', ['Festival']],
    ['Digicam', 'polaroid snapshot', ['Digicam']],
    ['Photo booth', 'contact softlead', ['Photo booth']],
    ['Pets', 'kindlight', ['Pets']],
  ],
  effect: [
    ['Trending', 'liquidglass punch retroanime soulout blackhole pixelsort split lightburst dvcam heartbokeh papercut prismsplit goldcracks softleak glitch openshutter'],
    ['Basic', 'slowzoom pullback blur vignette glow shake pulsezoom swing blink spotlight fisheye bars grain crisp smoothskin blackout'],
    ['Intro & Outro', 'fadein fadeout blurin blurout flashin flashout irisin irisout openup closedown zoomout zoomaway bladesopen tvon tvoff riser eyelids countdown'],
    ['Blur', 'blur camfocus zoomblur spinblur streak focusring tiltshift bokeh blurframe dizzy upsmear sidemelt dragshutter openshutter spectre frost double'],
    ['Light', 'lightburst softleak lightsweep leak flare bloompulse corona halation glow anamorphic glints rays rainbow beams spotlight blink whitebloom lightning', ['Light']],
    ['Glitch', 'glitch pixelsort split splitshake datamosh tear static timetrail pull scandrag bits drip hologram code letters scan crt fringe slip', ['Glitch']],
    ['Retro', 'dvcam datestamp tape digicam viewfinder crt tvon scan pocket pixel oldfilm super8 halftone news riso', ['Retro']],
    ['Film', 'filmframe filmburn burnthrough grain super8 oldfilm halation bars slip datestamp filmneg'],
    ['Party', 'discolights mirrorball colourflash strobe beatflash camerapops beams disco confetti fireworks goldrain countdown', ['Party']],
    ['Dreamy', 'dream colorsmoke softleak lights heartbokeh sparkle dust bubbles fireflies fog bokeh rainbow whitebloom foilsweep butterflies'],
    ['Motion', 'punch soulout blurshake shake pulsezoom heartbeat diamondzoom slowzoom pullback swing quake handheld zoomblur spinblur streak echo timetrail timeslice macrodash dizzy vertigo', ['Motion']],
    ['Split', 'tri tiles wall duo nested mirror quadmirror facets diamondzoom', ['Split']],
    ['Mirror', 'mirror quadmirror kaleido water trimirror corridor droste planet facets', ['Mirror worlds']],
    ['Distort', 'blackhole melting liquidglass ripple waterring swirl jelly fisheye wave loupe pull sidemelt fringe planet ribbed vertigo', ['Lens']],
    ['Nature', 'snow icefreeze rain butterflies meteors leaves edgefire petals aurora lightning fog drops fireflies undersea embers rays', ['Nature']],
    ['Love', 'heartbokeh hearts heartbeat petals butterflies sparkle softleak dream'],
    ['Sparkle', 'sparkle glints dust goldrain embers fireflies meteors lights bubbles'],
    ['Neon', 'neon edgeglow neonscan electric rainbowecho hologram code'],
    ['Comic', 'retroanime comicburst comic inkframes focuslines halftone boldink sketch hatch riso news'],
    ['Art', 'spiralart inkdrop papercut retroanime lowpoly inkwash sketch oil watercolour hatch engrave blueprint contour ridges photocopy glasspanes', ['Drawn and printed']],
    ['Color', 'huewave colorsmoke onecolour duotone xray thermal night infra invert solar poster disco colourflash', ['Art']],
    ['Texture', 'photomosaic liquidglass clay goldcracks blockcity paper torn grain foilsweep prismsplit shards chrome frost ribbed', ['Materials']],
    ['Frames', 'filmframe blurframe printframe torn viewfinder bars colourframe garland comicburst electric edgefire', ['Frames and grounds']],
    ['New Year', 'fireworks countdown goldrain confetti sparkle garland discolights'],
    ['Design', 'detailboxes detailloops detailrow detailcurve squaresign colourband colourground'],
  ],
  body: [
    ['Trending', 'portal zoom3d synthsun disintegrate firebody bobblehead motiontail aura bodyblur greyworld lightwings bodytrippy stickeredge livewire bodyglitch mirrortwin'],
    ['Background', 'synthsun galaxysky greenback zoom3d bodyblur greyworld bodydream bodyspot bodycomic bodytrippy bodyglitch heartback spraywall scribbled negaworld halfworld plainground backlit', ['Behind']],
    ['Outline', 'stickeredge chalkline livewire crayonline dotline paperfigure whitefigure', ['Outlines']],
    ['Tracking', 'motiontail bodybox autozoom keepcentre colormask faceblur blurobject censor', ['Tracking']],
    ['Glow', 'aura livewire pulselines runlight eyeglow lightwings handlight handorbs handsparks eyetrails bodyscan lightdisc'],
    ['Clone', 'mirrortwin copyfan crowd copyring sidebyside strobecopies colourechoes oneafterother quickposes', ['Clones']],
    ['Eyes', 'eyeglow eyefire eyestars eyetrails stormeyes bigeyes eyedive eyeband'],
    ['Face', 'bobblehead faceblur pixelshades catdoodle partymask facelight facefocus facelock', ['Eyes and face']],
    ['Graffiti', '', ['Graffiti']],
    ['Power', 'firebody portal disintegrate handorbs stormeyes dashtrail lightwings eyefire handsparks smoulder', ['Superpowers']],
    ['Body', 'heatbody toonbody colormask nightfigure dotbody bodyscan smoulder paperfigure', ['Body']],
    ['Cutout', 'greenback greenbody plainground whitefigure measured closeupbox', ['Staged']],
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
