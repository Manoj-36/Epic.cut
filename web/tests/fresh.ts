// The second batch of looks (24 December). The tests and the contact sheets go through these lists; each line says what sets a
// new one apart from the closest older one, whose id stands behind it. [id, closest, difference]
export const EFFECTS_2 = [
  ['facets', 'echo', 'a clear six-sided middle with six cut faces round it, each showing its own shifted copy, light split at the edges; echo stacks copies towards the middle'],
  ['pull', 'drip', 'one upright line of the picture is stretched into a band of streaks and wanders; drip lets columns run down'],
  ['scandrag', 'tape', 'the page was moved while a flatbed scanned it: held and torn rows, colours apart, a lamp passing'],
  ['rainbowecho', 'neon', 'only the outlines travel outwards in changing colours, over the picture itself'],
  ['trimirror', 'kaleido', 'an endless triangle pattern across the frame, without a middle; kaleido is one star round the middle'],
  ['droste', 'nested', 'the picture winds into itself along an endless spiral; nested stands frames inside each other'],
  ['planet', 'fisheye', 'the ground closes into a small ball with the sky around it'],
  ['corridor', 'quadmirror', 'the picture at the end of a corridor whose four walls mirror it and stream past'],
  ['photocopy', 'news', 'hard toner, pale middles of large blacks, specks and drum lines; news prints lines of dots'],
  ['hatch', 'sketch', 'up to four layers of crossing ink strokes by darkness, redrawn five times a second; sketch is grey pencil shading'],
  ['watercolour', 'oil', 'washes with darker rims, grain of the paper and a ragged white border; oil has thick strokes'],
  ['blueprint', 'neon', 'white drafting lines on blue squared paper'],
  ['contour', 'poster', 'height lines and map colours by brightness'],
  ['ridges', 'engrave', 'rows of lines pushed up by brightness that hide each other, on black'],
  ['knit', 'leds', 'every point is a V stitch of wool'],
  ['bricks', 'pixel', 'every point is a building brick with a lit knob'],
  ['glassblocks', 'ribbed', 'a wall of square glass blocks, each bending its own part of the picture'],
  ['chrome', 'relief', 'the light and dark of the picture becomes a polished metal surface with a horizon in it'],
];
export const TRANSITIONS_2 = [
  ['morph', 'mix', 'both pictures are bent towards each other along matched light and dark parts while one turns into the other'],
  ['matchmelt', 'liquid', 'the matched way is overshot and what is alike changes first; liquid pushes by noise'],
  ['drops', 'ink', 'round drops of the next picture swell and run together, with bent, lit rims'],
  ['pullacross', 'slideL', 'the edge column of a picture is drawn out over the whole frame, then the next one springs back from its own'],
  ['bow', 'slideL', 'the middle of the picture leads and the top and bottom trail behind'],
  ['lightspeed', 'zoomin', 'the picture stretches into rays of light from the middle'],
  ['flood', 'wipeU', 'the next picture rises as water, with waves, foam and bent light'],
  ['crystalball', 'iris', 'a glass ball grows; it bends the next picture inside and the old one around it'],
  ['pane', 'wipe', 'a pane of ribbed glass is drawn across and the change happens behind it'],
  ['foldmirror', 'kaleido', 'the picture folds into a turning triangle pattern and out again'],
  ['crumple', 'shatter', 'the sheet is crumpled, with creases in light and shade, and flattens as the next one'],
  ['redrawn', 'mix', 'the colour drains to a line drawing, the drawing changes, the colour comes back'],
  ['filmroll', 'slideU', 'a strip of film runs past the gate, with holes, frame lines and warm light, and stops on the next picture'],
  ['typedover', 'pixelate', 'the picture is typed over with letters from top to bottom'],
  ['foil', 'leak', 'a sheet of shiny foil in all colours passes and bends the picture; leak is a warm glow'],
  ['dustaway', 'grainmix', 'the picture crumbles and is blown away by the wind'],
  ['wetpaint', 'columns', 'the next picture runs down over the old one like thick paint, with drips, a lit edge and a shadow'],
];
export const PICTURE_IN_2 = [
  ['m-slices', 'left', 'nine level slices shoot in from both sides, one after the other'], ['m-tiles', 'flip', 'small tiles turn over into place across the picture'],
  ['m-develop', 'fade', 'an instant photo: milky, then brown, then in colour, unevenly'], ['m-folds', 'unfoldH', 'a sheet folded in six opens, with shaded folds'],
  ['m-soak', 'grow', 'soaks into paper from the middle with a dark wet rim'], ['m-unroll', 'wipeD', 'a poster unrolls, with the roll at its foot'],
  ['m-dust', 'glitch', 'thousands of grains fly together'], ['m-pulled', 'wipe', 'the edge of what is there is stretched over the rest'],
  ['m-door', 'flip', 'swings open round one side, in true depth'], ['m-drawn', 'wipe', 'white outlines first, then the colour is brushed in'],
];
export const PICTURE_LOOP_2 = [
  ['m-boil', 'jelly', 'trembles like hand-drawn film, seven drawings a second'], ['m-cloth', 'sway', 'waves with folds in light and shade'], ['m-card', 'float', 'tips in depth while light moves over it'],
  ['m-rings', 'jelly', 'drops fall and rings run across'], ['m-shine', 'blink', 'a band of light passes'],
];
export const TEXT_IN_2 = [
  ['p-halves', 'p-lanes', 'the upper and the lower half of each word come from opposite sides'], ['p-shred', 'p-glide', 'seven strips of the line slide together'], ['p-stack', 'p-dawn', 'outlined copies open above and below and close again'],
  ['p-blot', 'p-swell', 'a blot of ink draws together into sharp letters'], ['p-meet', 'p-trail', 'a red and a blue copy meet in the middle'], ['p-marker', 'p-slit', 'a coloured block covers the word and uncovers it'],
  ['p-rule', 'p-hem', 'a line is drawn and the text rises out of it'], ['p-ring', 'p-whirl', 'the letters leave a turning ring and line up'], ['p-flap', 'p-reel', 'letters flap over like on a departure board'],
];
export const TEXT_LOOP_2 = [
  ['p-rope', 'wave', 'the whole line swings up and down like a skipping rope, ends still'], ['p-outline', 'p-shine', 'a gap of bare outlines runs through the letters'], ['p-echo', 'p-lungs', 'rows of outlined copies breathe above and below'],
  ['p-under', 'p-shiver', 'the line sways in soft waves, as under water'], ['p-sundial', 'shake', 'a long shadow walks round the text'],
];
/** The third batch: effects that sit on somebody. */
export const WORN_3 = [
  ['eyeglow', 'glow', 'only the two eyes shine, with a flat streak across each'], ['eyetrails', 'streak', 'two comet tails leave the eyes and stream aside'], ['eyestars', 'sparkle', 'a star sits in each eye, turns and swells'],
  ['eyefire', 'embers', 'a flame rises out of each eye'], ['bigeyes', 'loupe', 'just the eyes grow, everything round them stays'], ['eyedive', 'pulsezoom', 'the picture falls into one eye and starts again at the other'],
  ['eyeband', 'tri', 'three slanted panels with the eyes close up over the darkened picture'], ['facelock', 'handheld', 'the face stands still, upright and at one size while the world swings around it'],
  ['facelight', 'spotlight', 'a beam from above falls on the face with dust in it, all else goes dark'], ['facefocus', 'focusring', 'the sharp part follows and fits the face'],
  ['aura', 'neon', 'light streams off the outline of the person and changes colour'], ['chalkline', 'sketch', 'two trembling chalk lines are drawn round the person, seven drawings a second'], ['livewire', 'lightning', 'three sparks run round the person along the outline'],
  ['colourechoes', 'rainbowecho', 'flat coloured shadows of where the person just was, one behind the other'], ['dotbody', 'halftone', 'the person is printed in dots, the world stays'], ['greyworld', 'onecolour', 'the world is grey, the person in full colour'],
  ['nightfigure', 'aurora', 'the person is filled with stars and coloured mist, shaded like before'], ['bodyscan', 'scan', 'a line of light passes over the person and leaves a wire figure'], ['paperfigure', 'torn', 'the person cut from paper with a white rim and a shadow, on a print in two inks'],
  ['smoulder', 'fog', 'smoke rises from the person'], ['handlight', 'lights', 'both hands draw with light in the dusk, as in a long exposure'], ['handsparks', 'embers', 'sparks spray from both hands and fall'],
  ['sidebyside', 'echo', 'three copies step out to each side'], ['mirrortwin', 'mirror', 'one mirrored copy beside the person, the world stays whole'], ['copyring', 'kaleido', 'eight small copies turn round the person'],
  ['vanishing', 'nested', 'ever smaller copies go off into the distance'], ['crowd', 'wall', 'eighteen copies stand in three rows behind the person'], ['copyfan', 'echo', 'tinted copies open like a fan from the feet'],
  ['strobecopies', 'echo', 'four earlier moments of the person stay and fade, as if lit by flashes in the dark'], ['leftbehind', 'strobecopies', 'whole copies stay standing where the person was a second ago'],
];
/** Flashes, colour blocks, frames and grounds between and round shots (engine/shaders.fxframe.ts). */
export const FRAME_TRANS_4 = [
  ['hardflash', 'white', 'a veil of light that is there at once, for three pictures, over a hard cut; white fades up and down'],
  ['negcut', 'flashcut', 'the last picture of the old shot, or the first of the new one, is a negative'],
  ['colourblock', 'growbox', 'a flat block of one colour stands over the flash, drops to a band and is gone'],
  ['blocksin', 'mosaic', 'black, then the next picture in grey with slipped strips, then in colour with patterned blocks'],
  ['coloursmash', 'checker', 'square blocks of one colour hit from the middle and fill the picture'],
  ['groundflip', 'black', 'three flat grounds follow each other by hard cuts: a colour, black and a last colour'],
];
export const FRAME_FX_4 = [
  ['colourframe', 'printframe', 'the whole shot stands smaller on a flat colour, comes in and goes out moving, or with a flash'],
  ['colourbars', 'bars', 'bars of any colour that close and open, or go one after the other with a flash'],
  ['colourground', 'blackout', 'the picture is replaced by a ground that changes its colour twice, for titles'],
];
// Effects from creators' videos on the whole picture (24 December, evening), see docs/effects-from-videos.md. [id, closest, difference]
export const LENS_4 = [
  ['openshutter', 'echo', 'what moves smears over its own last third of a second, what stands still stays sharp'], ['dragshutter', 'streak', 'the whole picture dragged sideways, nothing sharp in the middle, there within two pictures'],
  ['macrodash', 'pulsezoom', 'one slow push, then a dash into a close-up that stays'], ['sidemelt', 'tiltshift', 'one side is pulled outward and melts sideways, the other stays sharp'], ['upsmear', 'blur', 'dark things smear upwards only, their lower edges stay sharp'],
  ['tintneg', 'invert', 'a negative in two colours of its own'], ['filmneg', 'invert', 'a grey negative with lifted blacks'], ['boldink', 'duotone', 'black, one ink and its pale tone, with a flash of its negative first'], ['colourband', 'duotone', 'grey, with one band in two inks that slides in'],
  ['backlit', 'spotlight', 'a flat dark figure before a round light'], ['whitebloom', 'glow', 'hard black and white whose light bleeds over the edges'],
];
/** Drawings, lights and masks round somebody, and party effects (25 December): engine/shaders.drawn.ts. */
export const DRAWN_5 = [
  ['crayonline', 'chalkline', 'two thick wax lines with gaps in the wax, redrawn six times a second'], ['dotline', 'chalkline', 'dots or stitches of one size walk along the outline'], ['stickeredge', 'paperfigure', 'the person in full colour with a thick white rim, a coloured one and a shadow'],
  ['pulselines', 'aura', 'thin lines of light leave the outline one after the other'], ['runlight', 'livewire', 'two bright heads with tails run round the outline'], ['heartback', 'plainground', 'hearts in hearts grow behind the person'],
  ['spraywall', 'doodles', 'three sprayed lines with drips are drawn behind the person'], ['doodles', 'hearts', 'small line drawings pop up behind the person and tremble'], ['scribbled', 'chalkline', 'marker strokes fill the space round the person'],
  ['negaworld', 'invert', 'the world is a negative, and a slanted stripe swaps the two'], ['paperstars', 'paperfigure', 'the person in black and white paper on coloured paper with torn stars'],
  ['lightwings', 'aura', 'two wings with feathers of light beat behind the person'], ['dashtrail', 'streak', 'the person drags torn stripes of light to one side'], ['stormeyes', 'eyeglow', 'sparks jump out of both eyes'], ['handorbs', 'handlight', 'a ball of light with small ones round it floats at each hand'],
  ['pixelshades', 'eyeband', 'blocky dark glasses drop onto the eyes'], ['partymask', 'eyeband', 'a gilded mask sits on the face and turns with it'],
  ['catdoodle', 'eyestars', 'cat ears, nose and whiskers in a trembling line sit on the face'],
  ['fireworks', 'confetti', 'rockets burst in the upper half, their trails fall'], ['goldrain', 'sparkle', 'gold dust, glints and soft round lights fall'], ['countdown', 'confetti', 'three, two, one, then a burst of paper'], ['garland', 'printframe', 'fir twigs, red balls and blinking lights along all edges'],
];
// Light, lens and rhythm (26 December): engine/shaders.light.ts. [id, closest, difference]
export const LIGHT_6 = [
  ['punch', 'pulsezoom', 'a hard push in on the beat with blur along the way, a knock and a turn, after a small draw back'], ['timetrail', 'split', 'red and green come from earlier moments, so only what moves pulls colours behind it'],
  ['spectre', 'zoomblur', 'the picture is spread into its spectrum outwards while the middle stays whole'], ['camerapops', 'beatflash', 'every flash is a new shot, closer or from the side, blown out first and then hard and cool'],
  ['lightburst', 'rays', 'beams thrown by what is bright, from a point near the top'], ['mirrorball', 'disco', 'slow spots of light over a dark room'], ['neonscan', 'neon', 'a line of light sweeps and leaves the shapes glowing behind it'],
  ['foilsweep', 'rainbow', 'colours of a foil that follow light and dark, with a bright sweep'], ['prismsplit', 'ribbed', 'slanted panes that each show the picture from beside itself'], ['burnthrough', 'filmburn', 'a hole with a glowing rim opens in the picture'], ['inkframes', 'comic', 'two inks on paper that change with every panel, and lines rushing in'],
];
/** Done with somebody once they are picked (31 December): engine/shaders.picked.ts. */
export const PICKED_9 = [
  ['motiontail', 'dashtrail', 'ribbons of light lie along the way the person took'], ['bodybox', 'detailboxes', 'one box round the whole person, close at every moment, with a word on it'], ['autozoom', 'slowzoom', 'the camera goes to the person and stays with them'], ['keepcentre', 'facelock', 'the person stays in the middle, upright and at their size'],
  ['colormask', 'nightfigure', 'a clear colour over the person with a thin pale outline'], ['heatbody', 'thermal', 'only the person in the colours of a heat picture, the place dark and blue'], ['toonbody', 'comic', 'the person in flat colours with ink lines, the place as it was'], ['highlight', 'greyworld', 'the world is dark, then its colours open from the person outwards'],
  ['greenback', 'plainground', 'the person stays where and as large as they are'], ['greenbody', 'whitefigure', 'the person is one flat green, the place as it was'], ['bobblehead', 'bigeyes', 'the whole head is larger and nods'], ['faceblur', 'facefocus', 'every face is hidden, the rest stays sharp'], ['censor', 'pixel', 'only the person or the thing cut out is hidden'],
];
/** New on 1 January (engine/shaders.fresh.ts), each with the closest older one. */
export const FRESH_10 = [
  ['lowpoly', 'glasspanes', 'the whole picture folded from triangles that touch, each with its own light; stained glass has round panes in lead'], ['papercut', 'contour', 'sheets of coloured card with soft shadows; contour has thin lines and map colours'],
  ['retroanime', 'comic', 'flat light and violet shade with a breathing glow, no dots'], ['inkwash', 'photocopy', 'washes with dark rims on rice paper'], ['clay', 'oil', 'round soft shapes with finger marks, moved nine times a second'],
  ['liquidglass', 'waterring', 'drops of clear glass with a rim float, join and part'], ['goldcracks', 'shards', 'golden seams run out from one point and shine'], ['icefreeze', 'frost', 'feathers of ice grow in from the edges, the middle stays clear'],
  ['colorsmoke', 'fog', 'two colours of smoke with a lit and a dark side'], ['pixelsort', 'drip', 'pieces of many columns put in order from light to dark'], ['timeslice', 'timetrail', 'upright strips, each a little later than the one before'],
  ['blockcity', 'bricks', 'blocks of different height seen at a slant, with a swell'], ['zoom3d', 'slowzoom', 'the person comes closer while the ground falls back and blurs'], ['disintegrate', 'smoulder', 'one side of the person breaks into grains that fly off'],
];
/** The second round of that day. */
export const FRESH_11 = [
  ['spiralart', 'engrave', 'one single line winds out from the middle and draws the picture by its thickness'], ['photomosaic', 'wall', 'hundreds of tiny copies, toned so that together they make the picture'], ['blackhole', 'swirl', 'a dark ball with a ring of glowing dust that bends the picture round itself'],
  ['feathers', 'petals', 'white feathers rock down, some close and soft'], ['melting', 'drip', 'the picture itself runs down in soft drops with lit sides, then draws back'], ['inkdrop', 'icefreeze', 'ink opens in water over paper and the picture lies in the ink'],
  ['firebody', 'smoulder', 'tall flames stand on the outline of the person'], ['portal', 'aura', 'a ring of flying sparks behind the person with another sky inside'], ['synthsun', 'greenback', 'a striped sun and a running grid behind the person'], ['galaxysky', 'nightfigure', 'a turning galaxy behind the person; the other one fills the person with stars'],
];
/** Drawn again on that day, under the ids they always had. */
export const FRESH_AGAIN_2 = 'lights kaleido trimirror frost chrome rainbowecho code'.split(' '), FRESH_AGAIN_BODY = 'smoulder lightwings spraywall edgefire rainbow'.split(' ');

export const FRESH_AGAIN = 'datamosh tear bits letters poster digicam dust sparkle snow lightning undersea confetti hearts glow oil glasspanes leds'.split(' ');
/** Filters of that day. */
export const FILTERS_10 = 'oldmoney darkacademia sunkissed bluehour cherrycola honey kyoto dreamcore'.split(' ');
/** Drawn again on the same day, with the ids they always had. */
export const LIGHT_AGAIN = 'glints halation echo dream rainbow flare leak neon tape lights'.split(' ');
/** Transitions people know by name from other editors, ours (engine/shaders.cuts.ts) and chosen ones of gl-transitions (engine/shaders.glt.ts), each with the closest one there was. */
export const TRANSITIONS_7: [id: string, near: string][] = `flashzoom:zoomin rollzoom:spin pullin:growbox rgbsplit:colourtear wavewarp:daydream squeezein:doors splitapart:doors rgbshake:shakecut swingin:cornerslide stepzoom:zoomin
jolt:shakecut snapshot:flashcut clapper:black countin:black crosszoom:zoomin starwarp:lightspeed eyezoom:iris filmburn:flare lensflare:flare godrays:bright lightstreaks:flare lightsweep:wipeR lightning:flashcut sparkledust:mix prismflash:flashcut bokehmix:blurmix fire:burn burncracks:burn
glitchwarp:glitch tapeglitch:signal tvroll:slideU holocut:signal datamosh:blocks coderain:columns swirl:spin blackhole:iris liquidwarp:liquid waterdrop:ripple crosswarp:wipe liquidmetal:drops brokenglass:shatter rainglass:pane rainbowswirl:spin frost:smoke
bookpage:curl shredder:strips paperplane:curl watercolorwash:ink comicpages:mosaic splash:ink dooropen:doors insidecube:cube puzzlecube:mosaic ringspin:spin slash:diag sliceslide:strips aperture:iris keyhole:iris blinkeye:black puzzle:mosaic snowflake:star colorrings:iris impactframes:hardflash speedlines:lightspeed photostack:growbox photowall:carousel
clouddive:smoke petals:dustaway butterfly:growbox`.split(/\s+/).map((x) => x.split(':') as [string, string]);
export const MOVES_7: [slot: 'in' | 'loop', id: string][] = [...'swipe rotate spring shakein popup wigglein floatin tumble'.split(' ').map((x): ['in', string] => ['in', x]), ...'jump c-pulse c-fadezoom c-inout c-rushthrough c-rushup c-spin c-flip c-pop c-snap c-shakezoom c-rotate c-tiltpan c-tilt c-pendulum'.split(' ').map((x): ['loop', string] => ['loop', x])];
