# Filters, colour and effects

162 filters, 292 effects, 176 transitions, all in groups, colour tables from files, wheels, curves and single colours. Recipes and shaders are our own, except 58 transitions from gl-transitions (MIT, `web/src/engine/shaders.glt.ts`, whose licence stands in licences.txt). Everything carries the names people know from other editors; ids and old names stay.

## Where things are

| What | File |
| --- | --- |
| The lists, which effect has which setting, which are heavy | `web/src/core/catalog.ts` |
| Recipes of the newer filters (light, contrast, tints, single colours, skin) worked out into a 33-step table | `web/src/core/recipes.ts` |
| Curves, wheels, single colours and `.cube` files, baked into one table | `web/src/core/grade.ts` |
| Shaders | `web/src/engine/shaders.ts` (`LAYER` for colour, `FX` for effects, `TRANS` for transitions), the second batch and the picture moves in `shaders.more.ts` |
| Effects that sit on somebody: what they need and the record of places | `web/src/core/wear.ts` |
| Their shaders | `web/src/engine/shaders.worn.ts`; what they read is put together in `compositor.ts` (`spots`, `stand`, `before`, `ring`) |
| Finding the face, hands or outline first | `web/src/ui/track/wear.ts` |
| Groups of the animations | `MOVE_GROUPS` in `web/src/core/catalog.ts` |
| Pickers, compare, further settings | `web/src/ui/panels/fx/Grid.tsx`, `Compare.tsx`, `More.tsx`; `web/src/ui/edit/Grade.tsx` |

However much colour work a clip has, the chip reads one table for the filter and one for the clip's own grade.

## Adding to it

- A filter: one line `C(id, name, group, recipe)` in `FILTERS`.
- An effect: one line `E(...)` in `EFFECTS` and a body of the same id in `FX`. Use `t` for time, `k` for strength, `u_sz` for the size setting and `u_c1`, `u_c2`, `u_two` for two colours, then name the setting in `size`, `still` or `twoTone`. A test fails when list and shader disagree.
- A transition: one entry in `TRANSITIONS` and a body in `TRANS_MORE`: `p` runs from 0 to 1, `a(q)` and `b(q)` are the two pictures, `m` is 1 in the middle and 0 at both ends. At 0 it must be the first picture and at 1 the second.
- A move of a picture that changes the picture itself: an id that starts with `m-` in `ANIM_IN` or `ANIM_LOOP`, a body in `MOVES`, and a place in `MOVE_GROUPS` (a test fails without).
- Words a look should also be found by, in the search field and in typed edits: `ALSO`.
- Never rename or remove an id. `tests/looks.test.ts` holds every id a saved project may use; add new ones to it.
- An effect that reads the picture many times goes into `HEAVY`: a weak device then works it out at half size (middle devices 0.7) while playing or dragging. Stills, exports and strong devices always get the full size.
- A clip with any effect never counts as covering what is under it (`fills` in `engine/hidden.ts`), so frames and torn edges need nothing extra there.

## Settings

Every effect has a strength. The ones that move have a speed (0.25 to 3 times), 42 have a size, width or border, and three take two colours. They are the clip's `effectSpeed`, `effectSize` and `tones`, missing when untouched, and they travel with templates and copied looks.

## Steps in soft gradients

Colour work adds a fixed pattern of half a screen step before and after the maths. Measured on a dark evening sky (`35-grading/gradients`) as the distance from a smooth run, in steps of 1/255: without a filter 0.01 on average; with filters 0.03 to 0.05, at worst 0.20; with strong exposure and contrast 0.06, at worst 0.26. A step that can be seen would be about 0.5 and more.

## Skin

Seven made-up patches from light to deep brown, each in shade, indoors, good light and sun, at full filter strength. Hue in degrees, strength in percent of what it was, light in points of 100. The test allows 10 degrees and 65 to 135 percent. These are patches, not photographs of people.

| Filter | Group | Hue shift | Colour strength | Light |
| --- | --- | --- | --- | --- |
| Kind light | Portrait | -0.7 to 8.8 | 66 to 113 % | 2 to 8 |
| Lamp glow | Portrait | -1.8 to 6.4 | 100 to 122 % | -1 to 3 |
| Studio day | Portrait | -2.6 to 7.7 | 84 to 120 % | -3 to 4 |
| Dusk portrait | Portrait | -3.8 to 5.1 | 96 to 113 % | -3 to 3 |
| Bronze | Portrait | -4.1 to 8.2 | 97 to 126 % | -4 to 3 |
| Soft skin | Soft | 0.0 to 0.3 | 92 to 100 % | -1 to 7 |
| Linen | Soft | 0.0 to 9.0 | 68 to 100 % | 2 to 9 |
| Cotton | Soft | -2.0 to 2.2 | 82 to 100 % | 1 to 9 |
| Powder | Soft | -4.7 to 1.3 | 82 to 100 % | 1 to 9 |
| Pale shore | Soft | 0.0 to 4.2 | 68 to 100 % | 1 to 6 |
| Lullaby | Soft | -0.4 to 3.1 | 79 to 100 % | -3 to 9 |
| Tadka | Food | -3.0 to 8.3 | 91 to 133 % | -3 to 4 |
| Fresh cut | Food | -1.7 to 7.0 | 88 to 123 % | -1 to 5 |
| Bakery | Food | 0.0 to 7.3 | 97 to 112 % | 2 to 5 |
| Mango season | Food | -2.0 to 6.0 | 95 to 129 % | -2 to 4 |
| Ghat road | Travel | -1.2 to 6.5 | 92 to 113 % | -1 to 3 |
| Blue harbour | Travel | -2.6 to 6.0 | 96 to 117 % | -2 to 3 |
| Red earth | Travel | -3.6 to 6.7 | 100 to 131 % | -3 to 3 |
| Clear sky | Travel | -2.2 to 7.2 | 92 to 126 % | -2 to 4 |
| Backwater | Travel | 0.0 to 8.4 | 71 to 100 % | 1 to 3 |
Tests  1 passed | 11 skipped (12)

## Colour tables (.cube)

Tables of 2 to 129 steps, one-dimensional files, other line ends and scientific numbers are read; 17, 33 and 65 steps give the same colours within 1.2 of 255. Broken, cut-off and wrong files are refused in words. The file is saved with the project and goes along in the backup file (tested by closing the page and by opening a backup).

## Cost

`node tests/e2e/cost.mjs effects|filters --device=low` prints what each adds to a plain 1280 by 720 picture. The graphics chip is played by the processor here, so these are milliseconds of processor time across all cores: good for comparing with each other, not a forecast for a phone. A plain picture is about 95 ms. The middle effect adds 228, the middle filter 265; filters that are only a table add 20 to 90. No WebGL errors in any run.

Heavy effects, in full (exports, stills) and as the preview of a weak device draws them:

| Effect | Full | Preview |
| --- | --- | --- |
| `bokeh` | 2516 | 430 |
| `oil` | 1666 | 439 |
| `spinblur` | 1134 | 635 |
| `glints` | 1075 | 339 |
| `streak` | 971 | 365 |
| `zoomblur` | 834 | 398 |
| `anamorphic` | 650 | 224 |
| `rays` | 523 | 199 |
| `smoothskin` | 164 | 93 |

All, full size, dearest first (differences under about 50 are noise):

- Effects: bokeh 2516, oil 1666, spinblur 1134, glints 1075, streak 971, zoomblur 834, anamorphic 650, bubbles 561, rays 523, comic 511, glow 499, beams 478, confetti 459, petals 439, sparkle 438, glasspanes 426, hearts 419, nested 416, drops 391, filmburn 390, shards 389, aurora 383, fog 381, snow 373, embers 370, lights 365, echo 355, glitch 350, digicam 350, torn 345, dust 345, frost 336, neon 331, fireflies 330, blur 311, undersea 299, focusring 296, loupe 294, pocket 293, relief 289, dream 284, riso 283, static 270, lightning 269, sketch 269, rain 268, crisp 266, ribbed 264, quake 258, halftone 253, tiltshift 249, flare 248, hologram 240, split 238, datamosh 238, scan 230, swirl 230, handheld 228, news 225, halation 220, letters 220, leak 220, double 216, splitshake 213, printframe 210, rainbow 210, night 209, bits 205, infra 204, tear 195, grain 195, shake 195, fringe 194, solar 194, disco 193, invert 191, drip 190, bars 190, vertigo 190, poster 188, viewfinder 185, thermal 184, onecolour 184, tape 183, pulsezoom 183, fisheye 181, pixel 180, super8 180, wave 180, engrave 176, eyelids 174, code 173, duotone 169, quadmirror 166, smoothskin 164, kaleido 161, strobe 160, leds 159, riser 155, beatflash 155, blackout 153, spotlight 153, oldfilm 150, jelly 150, crt 145, water 136, focuslines 131, flicker 129, mirror 126, slip 119, duo 114, tri 111, negflash 106, wall 99, tiles 89
- Filters: freshair 519, oldgold 473, studioday 401, bronze 391, meadow 381, tadka 374, diya 373, clearsky 369, slate 363, overcast 360, fresh 356, contact 355, duskface 354, clean 346, bleach 346, firecracker 346, lampglow 341, polaroid 340, lantern 340, monsoon 334, silver 328, duskblue 325, skin 324, dune 323, expired 318, matinee 315, mist 314, chai 313, volt 311, daybreak 306, hush 301, reelone 300, charcoal 294, forest 293, streetlamp 286, tealfire 278, cassette 275, marigold 271, rosewater 265, terracotta 265, sandal 263, linen 261, attic 260, sepia 253, noir 251, ember 248, thriller 248, highsun 246, nightdrive 244, film90 240, postcard 238, ink 235, citrus 231, neonrain 221, ultraviolet 201, golden 200, bluenote 199, candy 176, platinum 174, lagoon 161, ice 161, mango 91, lullaby 86, haldi 83, laterite 79, silk 75, bakery 71, ghatroad 66, coppersea 65, kindlight 64, cotton 61, harbour 61, afterglow 56, paleshore 54, powder 49, backwater 49, mandap 38, softlead 21

## Limits

- Not run on a real phone; every number comes from a processor playing the graphics chip.
- Effects see one frame. Real motion trails and a lower frame rate would need earlier frames and are not there.
- The clear area of Focus ring, Tilt shift and Spotlight cannot be dragged to another place yet.
- Smooth skin finds skin by colour, so wood or sand of the same colour is smoothed too.

## The second batch and how it is scored

Written down on 24 December before anything was measured. A new look counts as good only if it passes all six:

1. It is drawn without a WebGL or script error as a strong device, a weak one and an iPhone.
2. It begins and ends right. A transition 1/2000 of its length after its start differs from the first picture by at most 1.5 of 255 on average, and as little from the second one just before its end. A way in is as close to the resting picture 1/1000 before it is done, a way out just after it began. An effect or loop is never blank.
3. Preview equals export: the frames of a finished file (every new look in it) differ from what the engine draws for the same moment by at most 8 of 255 on average.
4. On a weak device, at 1280 by 720, it adds at most 1100 ms in full and 640 in the preview, in the measure below (the dearest older effects need 2516 and 635).
5. It differs from its closest older relative (named in `web/tests/fresh.ts`) by at least 8 of 255 on average at one of three moments; for texts, by at least 15% of the text's own ink.
6. On the contact sheet it looks finished: no holes, black borders, hard edges or muddle that was not meant.

The score of a group is the share that passes. `web/tests/e2e/scenarios/34-fresh.mjs` measures 1, 2, 3 and 5, `cost.mjs` measures 4, and 6 is judged by eye on the sheets of `fresh.mjs`.

### Result, 24 December

| Group | Passes all six | Fails |
| --- | --- | --- |
| Effects | 18 of 18 | |
| Transitions | 16 of 17 | Morph, point 6: with pictures that have nothing in common the middle is a muddle. A shorter change in the middle would help |
| Picture animations | 15 of 15 | |
| Text animations | 13 of 14 | Echo rows, point 6: at the narrow end of its breath the outlines run through the words |

- Points 1, 2 and 5 as a strong device, a weak one and an iPhone, all with the same numbers: largest step at an end 0.25 of the allowed 1.5; closest to an older look: Rising water 16.9, Watercolour 33.2, Unrolls 8.2 (just over the 8 asked for), Behind water 40.9% of the ink.
- Point 3 as a strong device: worst Melting match 6.1, Crystal copies 5.0, Rainbow echo 4.9, moves 3.1. The files were not made again as a weak device or an iPhone after the last changes.
- Point 6 was judged by the one who drew them. Six were drawn better on the way, because they looked cheap or muddled: Crystal copies, Watercolour, Glass blocks, Crumpled paper, Behind water, Walking shadow. None was taken out.
- Point 4: the ten dearest, two runs on a busy machine, in full and in the preview of a weak device, beside the dearest older ones of the same runs. The others were measured at least once and need less than these. Texts are counted on top of the same words standing still.

| New look | Full, run 1 / run 2 | Preview, run 1 / run 2 | Share of the dearest older one (`oil` 1848 / 1741) | Runs agree within a quarter |
| --- | --- | --- | --- | --- |
| Ridge lines | 598 / 741 | 191 / 346 | 0.37 | yes |
| Crumpled paper | 800 / 441 | 330 / 75 | 0.35 | no |
| Rainbow echo | 573 / 516 | 366 / 226 | 0.30 | yes |
| Watercolour | 500 / 561 | 229 / 331 | 0.30 | yes |
| Film roll | 543 / 439 | 548 / 133 | 0.27 | yes |
| Liquid chrome | 308 / 611 | 159 / 344 | 0.26 | no |
| Photocopy | 360 / 546 | 436 / 449 | 0.25 | no |
| Pen strokes | 455 / 444 | 259 / 274 | 0.25 | yes |
| Endless spiral | 573 / 326 | 321 / 349 | 0.25 | no |
| Scanner drag | 335 / 549 | 421 / 414 | 0.25 | no |

Older ones in the same runs: `bokeh` 1408 / 1489, `spinblur` 1065 / 1214, `glints` 1140 / 1049, `zoomblur` 793 / 646, `streak` 603 / 674; transitions `shatter` 378 / 669, `kaleido` 388 / 89. The machine was very busy (load about 20 on 4 cores), so where two runs disagree the number is no more than a rough size. No new look went over a limit in any run: the highest were 800 of 1100 in full and 548 of 640 in the preview. Most transitions, picture animations and texts were measured only once here; repeat them on a quiet machine. Dearest picture animations in two runs: Drawn first 364 / 518, Out of dust 439 / 340. Dearest text: Walking shadow 365, once.

## The third batch: effects that sit on somebody

Written down on 24 December before anything was drawn or measured. An effect of the groups Eyes and face, Body and Clones counts as good only if it passes all seven:

1. It is drawn without a WebGL or script error as a strong device, a weak one and an iPhone.
2. It sits where it should, on footage whose truth is known. Eyes and face: the eyes it uses are within 5% of the face's width of the true ones at 95% of the moments. Body: the part of the picture that is changed (or kept) overlaps the true outline by at least 90%. Hands: its source is within 5% of the picture's shorter side of the true hand at 95% of the moments. Clones: the original stays as it is (2 of 255 on average inside its outline), and at least one more figure is there.
3. Preview equals export: the frames of a finished file differ from what the engine draws for the same moment by at most 8 of 255 on average.
4. On a weak device, at 1280 by 720, it adds at most 1100 ms in full and 640 in the preview, in the measure used for the batches before, the outline or the places already known.
5. It differs from its closest relative (named in `web/tests/fresh.ts`) by at least 8 of 255 on average at one of three moments. Effects on the eyes are small on purpose: for them it is the average over the box around the face.
6. On the contact sheet it looks finished: no holes, no hard edges, no muddle that was not meant.
7. Without a face, hand or person the clip stays exactly as it was and the app says so. The same moment looks the same whether one plays up to it, jumps to it or exports it.

The score of a group is the share that passes. `web/tests/e2e/scenarios/36-worn.mjs` measures 1, 2, 3, 5 and 7.

How point 2 is worked out for the body, on a drawn figure whose outline is known everywhere (`tests/track/figure.mjs`): an effect that fills or keeps the person must change (or keep) the same pixels as the true outline, counted as overlap; an effect on the line must show a change within 3% of the picture's height of at least 90% of the outline's length, and at least 90% of all it changes must lie within 12% of it (light, smoke and shadows reach out). Grey world makes the colours of the person a little stronger on purpose: there up to 14 of 255 inside the outline are allowed. This was fixed before the first measurement too.

### Score, 25 December

| Group | Passes all seven |
| --- | --- |
| Eyes and face | **10 of 10** |
| Body, hands included | **12 of 12** |
| Clones | **8 of 8** |

Measured on made-up footage whose truth is known and on public test pictures, as a strong device, a weak one and an iPhone, all on one computer. **Not on his videos and not on a real phone.** Point 6 was judged by the one who made them.

Cost on the weak device at 1280 by 720 on a quiet machine, preview / full, in processor milliseconds on top of the plain picture (limits 640 / 1100): eyestars 555/493, leftbehind 558/395, facelight 550/489, facefocus 548/474, colourechoes 531/494, sidebyside 506/546, eyedive 495/386, dotbody 490/481, eyeglow 483/454, strobecopies 465/443, paperfigure 461/994, facelock 438/431, smoulder 381/775, livewire 328/735, bodyscan 324/364, nightfigure 311/689, crowd 309/890, eyeband 300/496, aura 298/901, mirrortwin 294/331, chalkline 293/580, bigeyes 288/271, greyworld 274/284, handsparks 266/951, eyetrails 239/504, copyring 229/694, copyfan 199/506, handlight 184/594, vanishing 124/266, eyefire 113/350.

Smoulder, Fan of copies, Crowd of one and Vanishing line were over a limit at first. Copies are now laid from the front to the back and stop where nothing shows through; a copy that cannot reach a point is not read there. The same numbers on a busy machine come out up to twice as high, so compare only runs on a quiet one.

### How they work

- **Choosing one.** It goes on the chosen clip, or on the video under the playhead. If the clip does not know its face, hands or outline yet, `putOn` runs Follow or Cut out once, says so on the stage with the percentage and Stop, and then sets the effect and what was found in one step to undo. Tapping other effects of the same kind meanwhile only changes which one is put on. Nobody found, or stopped: nothing is changed.
- **What is kept.** `clip.worn`: places in seconds of the file and shares of its picture, a few hundred numbers for five seconds. The outline is the same file as for Cut out (`clip.matte`), but without `cutout` the background stays. So a clip that was cut out needs no new look, and the other way round Cut out offers the outline again. All of it is missing in older projects, which open unchanged.
- **Weak phones** get the quick people finder (`clip.quickCut`), picture by picture, once a look at four pictures has shown that somebody is there. The dear effects are in `HEAVY`.
- **Earlier moments.** Trails and coloured shadows are read from the record and the outline file, so any moment looks the same however one got there. A copy taken for a small picture is taken again for a large one. Strobe trail and Left behind keep the last four pictures of the person at steady moments of the clip, in one texture. After a jump the engine fetches the missing ones (`Compositor.owes`, `Engine.exact`); under a moving finger they come once it rests.
- **Adding one.** A line in `EFFECTS`, its need in `core/wear.ts`, its body in `WORN`, words in `ALSO`, two colours in `OWN_TONES` if it has any, a line in `WORN_3` of `tests/fresh.ts`.
- On a layer over everything these effects draw nothing, and the panel says why. In a template the effect stays, and the panel offers to find the person in the new clip.

## The pickers and their pictures
- `core/shelves.ts` puts every look into tabs by theme: lists of ids, and the catalogue groups a tab takes over whole. A look may stand in several. A new look appears in the tab of its group without a line there; a group without a tab gets one under its own name. `tests/shelves.test.ts` checks that nothing is missing. What needs a person stands in the body set.
- `panels/fx/Grid.tsx` is the one picker for filters, effects and transitions; `fx.css` holds the sizes (four to a row on a phone; a filter card is 100 by 137 with the name in a band, `previews/bands.json`). A tap chooses and shows the strength, a second tap opens the rest of the settings under the pictures.
- Finished pictures lie in `web/previews/KIND/ID.webp`, a moving one beside it as `ID.loop.webp` (`previews/loops.json`). `tools/cards.mjs` packs them into `public/previews/*.bin`; `vite.config.ts` runs it before every start and build, so restart the development server after adding some. The packs are kept offline, moving ones from their first use on. `panels/fx/tiles.ts` reads them. A look without a picture, or with one that cannot be read, shows the live one from `preview.ts`.
- `tools/filter-tiles.mjs` draws the filter cards, `tools/tiles.mjs` the effects and transitions.
- Moving pictures: give the entry in `tools/tiles.json` a `loop` (seconds between two of its 16 frames; a whole period of the movement divided by 16 joins up without a jump) and run `node tools/tiles.mjs --loops --only=ID`. They play while the mouse is over a tile, and not where the device asks for less movement.
- On a phone, Effects opens a row with Video effects and Body effects. Whether an effect lies over everything or on the clip is changed in its settings, which moves it in one undo step.
## The pictures on the filter cards
- `web/previews/filter/ID.webp` (240 by 240, 11 KB at most) is a free photo with the real filter on it, drawn by the engine: `tools/filter-tiles.mjs`. Which photo stands for which filter, where its subject is and how close the crop goes: `web/previews/tiles.json`. The photos themselves are not in git; `web/previews/sources.json` holds the address and licence (all CC0) of each.
- `web/previews/bands.json`: the colour under the picture, worked out from it, or set by hand in `tiles.json` where that was dull. White letters on it have a contrast of at least 4.5 to 1.
- **A new filter:** choose a photo that suits it (a face, a place or a thing that is clear at 80 pixels), add it to `tiles.json` and `sources.json`, run `node tools/filter-tiles.mjs --only=ID`. `tests/tiles.test.ts` checks the rest.

## Edges of a look, drawings, wings, masks and party (25 December)

- **Filters with edges.** `look.frame` names one of `FRAMES` in `core/catalog.ts`: a worn print, a film strip with holes, a booth picture, an instant print, a rough gate, burnt edges, frost. The layer shader draws it after all colours (`edges()` in `engine/shaders.ts`). `seenOf` in `compositor.ts` says which part of the clip the canvas shows, so the edge is never cut off when a clip fills the canvas, and it does not shrink while a clip slides in. How strong the filter is also says how much the edge covers.
- **Drawn effects.** `engine/shaders.drawn.ts`. `DRAWN` sits on somebody and reads the same as the older ones (`WORN_HEAD`); its needs are `DRAWN_CUT`, `DRAWN_FACE` and `DRAWN_HAND` in `core/wear.ts`. `PARTY` needs nobody and works in what the canvas shows (`u_seen`), so garland and countdown stay whole.
- **Cost of the drawn ones**, processor milliseconds for one picture of 640 by 360 on a busy machine, side by side with known neighbours (`oil` 130, `bokeh` 104, `crowd` 75, `aura` 53): paperstars 89 (193 before, when oil was 125), spraywall 78 (123), doodles 66, fireworks 66, stormeyes 65, dashtrail 58, scribbled 58 (75), heartback 56, pulselines 55, stickeredge 45 (107), handorbs 44, goldrain 40, garland 39, all others 22 or less. Not `cost.mjs`: that needs a free browser. From about 55 up, and stickeredge and garland, they stand in `HEAVY`.
- **Adding one.** A body, a line in `EFFECTS`, two colours in `OWN_TONES`, a word for its size, everyday words in `ALSO`, a line in `DRAWN_5` of `tests/fresh.ts`. Look at it with `node tests/e2e/worn.mjs drawn --ids=…`.
- **Limits.** Spray wall and Doodles are drawn in the first two seconds, Pixel shades drop in the first 0.7: at the very start of a clip little is there. Wings are set by the height of the outline, so half a person gets wings by half a height. What they cost on a weak phone is measured by `cost.mjs`, not here.

## Light, lens and rhythm (26 December)

- **Where.** `engine/shaders.light.ts`: ten older effects drawn again under their old ids (Star glints, Red halo, Ghost trail, Dreamy, Prism, Sun flare, Light leak, Neon edges, VHS tape, Floating lights) and eleven new ones (Beat punch, Colour trail, Spectrum smear, Paparazzi, Light burst, Mirror ball, Neon scan, Rainbow foil, Glass panes, Burning through, Ink panels). Smoulder was drawn again in `shaders.worn.ts`: embers along the outline, sparks and dark smoke.
- **Filters.** Golden haze, Midnight teal, Peach film, Jade film, Silver bath, Sorbet, Rust and sea, Rose neon, Black velvet.
- **Why again.** The older ones passed every test and still looked cheap: too weak to see on daylight footage (Star glints, Red halo), a flat veil (Dreamy), shapes with hard edges (Sun flare, Light leak). None of the tests can see that. Look at a sheet on outdoor footage as well as on portraits before calling a look done.
- **Real earlier moments.** Ghost trail and Colour trail read the last eight pictures of the clip (`PASTS`), the way Low shutter does. On a photo, a frozen picture or a layer over everything there are none, and they move the picture itself instead.
- **Adding one.** Body and, for earlier pictures, a line in `LIGHT_HEAD`; a line in `EFFECTS`, words in `ALSO`, a line in `LIGHT_6` of `tests/fresh.ts`.
- **Cost** on the weak device at 1280 by 720, preview / full, in processor milliseconds on a busy machine (limits 640 / 1100): lightburst 314/905, neonscan 464/503, mirrorball 429/395, foilsweep 341/335, camerapops 326/290, smoulder 234/970, inkframes 291/410, burnthrough 221/353, prismsplit 184/348; punch 70/614, spectre 95/819, flare 395/389, tape 570/561, neon 575/541, glints 178/1344 (over the full limit, in exports and stills only; it was 1049 to 1140 before); oil in the same runs up to 1715. Not measured: halation, echo, dream, rainbow, leak, lights, timetrail.
- **Limits.** Trails show little on a clip in which hardly anything moves. The red halo and the glow of a filter cannot be part of a filter: a filter sees one point at a time. Beats run at two a second and do not listen to the music; Speed sets them.

## The effects people look for by name (28 December)

- **Names.** Every effect now has the short name creators search for (Velocity Zoom, Soul Out, Retro Tape, Color Pop ...), in American spelling and without brands. The ids stay. What an effect was called before, and brands people type (VHS, Polaroid, Super 8, Game Boy), are search words in `ALSO`; `tests/known.test.ts` checks some of them.
- **Tabs.** `core/shelves.ts`: Trending with sixteen, then Basic, Intro & Outro, Blur, Light, Glitch, Retro, Film, Party, Dreamy, Motion, Split, Mirror, Distort, Nature, Love, Sparkle, Neon, Comic, Art, Color, Texture, Frames, New Year, Design. Body: Trending, Background, Outline, Glow, Clone, Eyes, Face, Graffiti, Power, Body, Cutout. The groups in the catalogue stay as they were and only decide what falls into a tab by itself.
- **Where.** `engine/shaders.known.ts`: `KNOWN` (49, the whole picture) and `BEHIND` (6, only what is behind a person, `BEHIND_FX` in `core/wear.ts`). `KNOWN` gets `u_seen`, so bars, circles and frames lie along the canvas and not along what is cut off.
- **In and out.** Fade, Blur, Flash, Iris, Open Up and Close Down, Zoom Out and Zoom Away, TV On and Off, Shutter Open read `t` and `u_left`, the seconds until the end of the clip or the effect layer. They last 0.8 seconds, never more than 45 percent of the length, longer or shorter with Speed. Outside of that they leave the picture untouched to the last bit. Half the strength is already the whole effect: a fade that ends at half black is no fade.
- **Ways.** Motion Blur, Mirror, Split Screen, Wave and Light Sweep have a direction (`WAYS`); missing means as before.
- **Drawn again** under their old ids because they were hard to tell at 80 pixels or looked cheap: Chromatic, Thermal Camera, Code Rain, Hologram, Scan Lines, Aurora, Confetti, Falling Petals, TV Static, Impact Shake, Fog, Bubbles, Old Film, Tilt Shift, Stage Lights, Vertigo, LED Screen, Jelly, Aura, Neon Outline, Glow Lines, Running Light. Projects that use them show the new drawing.
- **Measured** by `tests/e2e/scenarios/39-known.mjs`: each changes the picture by at least 4 of 255 at the usual strength and by at most 4 at a strength of 0.4 percent; a way in or out leaves nothing (0.01 of 255) on clips and layers of 3 and 0.8 seconds, and its last step is under 3; the canvas never shows at an edge; behind a person the person stays within 2 of 255, but for Dream Background and Body Spotlight, which light the person on purpose.
- **Pictures.** `tools/tiles/before.py` sets the people of the shots before places, for the effects behind somebody. In `tools/tiles.json`, `half` keeps the left half as it was and `from` lets a moving picture begin near the end of a clip.

## Effects on who or what was picked (31 December)

The kinds of effects people know from tools that pick somebody in a clip, drawn by our own shaders. Fourteen, under Body effects, tab **Tracking**, and in the tabs beside it.

- **Where.** `engine/shaders.picked.ts`: Motion Trail, Bounding Box, Auto Zoom, Keep Centered, Color Mask, Green Screen, Green Screen Body, Heatmap Body, Cartoon Body, Highlight Reveal, Big Head, Blur Faces, Blur Object, Censor. Those on a person find the outline by themselves (`PICKED_CUT` in `core/wear.ts`), Blur Faces and Big Head the face (`PICKED_FACE`).
- **Everybody's faces.** `Worn.faces` keeps up to eight faces a moment, not only the first one, and closes gaps of up to 1.5 seconds, so that a face does not show while it is looked for again. Reading them: `facesAt`.
- **The reach of a person.** `reach` in `engine/compositor.ts` measures the outline once for each picture of the video: the box round it and the middle of its weight. The box is what Bounding Box draws; the cameras of Auto Zoom and Keep Centered follow the weight, which does not jump when an arm goes out. They count in the part of the clip the canvas shows (`u_seen`).
- **Motion Trail** reads eleven earlier places 0.13 seconds apart and fades out when somebody stands still.
- **Big Head** cuts over cleanly where the clip has an outline. Without one it bends the picture, and straight things right beside the head bend too.
- **Somebody far away** is lost by a finder that looks at the whole picture in 224 points. `lookAt` in `ui/track/wear.ts` goes on from where they were largest to both ends of the clip, looks from near around the last place, and counts nobody whose joints cannot be read there.
- **Blur Object** starts with pointing at the thing (`ui/track/hide.ts`): Tracking opens on Object, a frame is drawn, it is followed, and an effect layer whose mask goes with it is placed (`patch` in `core/follow.ts`). License plates, screens and logos are not found by themselves. Tapped on a layer, it is an ordinary effect.
- **Adding one.** Body and line in `EFFECTS`, `ALSO` and `core/shelves.ts`, a line in `PICKED_9` of `tests/fresh.ts`, a line in `tools/tiles.json`.
- **Measured** by `tests/e2e/scenarios/43-picked.mjs` and `28-follow/hide`, on made-up footage whose truth is known: it sits right in 98.5 to 100 percent (Bounding Box 98.5, Auto Zoom, Keep Centered 99.6, Heatmap Body 99.7, Cartoon Body 99.8, Color Mask, Green Screen, Green Screen Body, Highlight Reveal and Censor 100); Motion Trail 97 (its ribbons lie where the person was, the person is untouched), Big Head 100 (a true copy 1.5 times as large on the same neck, all else as filmed); Blur Faces covers eyes, nose and mouth in 100 percent of 149 and of 142 moments, the second with two faces; Blur Object covers its thing in 100 percent of 73 moments; each is at least 21 of 255 from its closest relative; the file is within 2 of 255 of the preview (limit 8); drawn the same after a jump; nobody there: nothing changes and the app says so. Passed as a computer, an iPhone and a weak Android phone, all played by Chrome. Three checks were corrected after their first run because they measured the wrong thing: a mirrored face, the label counted as part of the box, and the slight brightening of the person in Highlight Reveal. While a new moment is being fetched on a weak phone, the closest picture stands in for a few tenths of a second, and Blur Object may lie beside its thing in it; a finished file has no such moment.
- **Cost** on the weak device at 1280 by 720, preview / full, in processor milliseconds (limits 640 / 1100): faceblur 223/680, highlight 198/573, blurobject 169/519, toonbody 163/523, colormask 455/435, motiontail 140/435, greenbody 428/413, censor 110/363, autozoom 370/355, heatbody 268/265, bodybox 163/170, bobblehead 163/170, greenback 133/130, keepcentre 150/125. Older heavy ones for comparison: oil 1666 in full.
- **Limits.** Not run on a real phone or in Safari yet. A person who is hardly seen or half hidden gets a rough box and mask. Heatmap Body colours light and dark, not warmth. Censor and Blur Faces hide what the finder sees: play the clip once before showing it to others.

## Transitions and clip moves by their known names (28 December)

- **Names.** `TRANSITIONS` in `core/catalog.ts` has the words people search in other editors, in 13 groups that are also the tabs after Trending (`core/shelves.ts`). What a name was before stands in `ALSO.transition`, and so does every brand (vhs, polaroid, matrix, rubik), which is never shown.
- **Ours.** `engine/shaders.cuts.ts`: Flash zoom, Roll, Pull in, RGB split, Wave, Squeeze, Split, RGB shake, Swing, Sparkle, Step zoom.
- **Borrowed.** `engine/shaders.glt.ts`: 58 of the 501 of gl-transitions, chosen by eye from about 200 drawn on the same two pictures; author, name there and licence stand in each entry. `gltSource` hands them the pictures the way they expect and makes the first and last moment the plain pictures. Two were changed to read less often (Film burn, Cross zoom). Not taken: what is close to one of ours, what starts or ends beside the pictures, abstract ones.
- **Settings.** `TRANS_SETS`: strength, size, colors, ways; `dur` only where one is made for a certain length. An older one with a strength looks as it always did at half way, which is where it starts. A borrowed one that begins with `// turn h` or `// turn v` can go four ways: the measuring is turned, not the pictures.
- **Clip moves.** New in and out: Swipe, Rotate, Spring, Shake, Pop up, Wiggle, Float, Tumble; new loop: Jump. `OUT_NAMES` holds what a move is called on its way out. **Combo** (`COMBOS`): 18 moves that run once over the whole clip, 14 of them new; kept in `clip.animLoop`, so a clip has a combo or a loop. Those that come and go by themselves (`comboGoes`) take the place of ways in and out.
- **Adding one.** A transition: also a line in `TRANSITIONS_7` of `tests/fresh.ts`, a line in `tools/tiles.json`, then `node tools/tiles.mjs --kind=transition --only=ID`, and once more with `--loops`.
- **Measured** by `tests/e2e/scenarios/33-cuts.mjs` (ends, shows, new, settings, the panel, the wall) and `tests/cuts.test.ts`.

## Looks that looked cheap, and new ones (1 January)

Every effect was looked at large and in motion at the strength a tap gives (0.6), not only as a small picture. What made the weak ones look cheap: flat shapes without a light side (Hearts, Confetti), squares so large that the picture was gone (Stained Glass, ASCII, 8-Bit), light that burnt skin white (LED Screen, Glow, Digicam), mud instead of colours (Posterize), and steps one could see (Oil Painting, Screen Tear).

- **Where.** `engine/shaders.fresh.ts`: `AGAIN` (17, drawn again under their old ids), `CREATIVE` (12 new ones on the whole picture), `FRESH_BODY` (3D Zoom and Disintegration, which need the person; `FRESH_CUT` in `core/wear.ts`), `FRESH_HEAD` (functions only some of them need, placed after the common helpers). They stand last in `FX`, so they win over what an id drew before.
- **Shared parts.** `FLAT` paints the picture calm and keeps its edges (the calmest of seven directions round a point); `SLOPE` gives shapes a light side; `BARE` is the ground without the person.
- **No lists in a loop.** 8-Bit first looked its 32 colours up in a constant list inside a loop. That took the software chip of the test browser more than 25 seconds to build, and may stall a phone in the same way. They are written out one by one now.
- **Score.** `tests/e2e/scenarios/44-new-looks.mjs` gives nine points, on three pictures: plain to see, no burnt white, one can tell what the picture shows, no flicker, no flat veil, gone at almost no strength, no bare edge, a small preview like a large export, something else than the closest older one. All are at 96 or more: the ones drawn again 97.9 to 100, the new ones 96 to 100. Lowest: Disintegration 96.1, ASCII 97.9, LED Screen 98.3, Color Smoke 98.4. It says nothing about taste: look at the sheets too.
- **Cost** on the weak device at 1280 by 720, preview / full, in processor milliseconds (limits 640 / 1100): datamosh 548/518, zoom3d 481/1754, sparkle 446/466, confetti 439/600, snow 428/431, hearts 389/513, disintegrate 380/1553, icefreeze 365/1260, oil 315/1285 (1715 before), blockcity 313/348, dust 309/425, letters 290/244, glasspanes 284/440, bits 279/276, inkwash 258/799, pixelsort 238/705, retroanime 218/955, goldcracks 205/681, papercut 198/514, undersea 195/686, colorsmoke 191/610, clay 185/1025, lightning 150/446, timeslice 148/185, leds 124/248, liquidglass 113/384, poster 108/1128, lowpoly 86/810. Full size, which only exports and stills use, is over its limit for 3D Zoom, Disintegration, Ice Freeze, Oil Painting and Posterize.
- **Filters.** Old Money, Dark Academia, Sunkissed, Blue Hour, Cherry Cola, Honey, Kyoto, Dreamcore.
- **Adding one.** A body, a line in `EFFECTS`, `ALSO`, `core/shelves.ts`, a line in `FRESH_10` of `tests/fresh.ts`, a line in `tools/tiles.json`, then `tools/tiles.mjs --only=ID`, and once more with `--loops`.

### The second round, the same evening

All groups were looked at large, on four people and places, in a tall picture. Found: seams round Butterflies (a size measured across two cells), dust in blocks (Body Spotlight, Face Light), faces cut off (Split Screen), a dash that ended on a shirt (Macro Dash), copies whose cut off feet stood in the air (Crowd, Vanishing), fire as flat orange.

- **Drawn again** (`AGAIN_BODY` and the last part of `AGAIN`): Smoke Body, Angel Wings, Graffiti, Fire Edges, Prism, Bokeh Lights, Kaleidoscope, Triangle Mirror, Frosted Glass, Liquid Metal, Rainbow Echo, Code Rain; in place: Trippy Background, Eye Fire.
- **New:** Spiral Art, Photo Mosaic, Black Hole, Falling Feathers, Melting, Ink Drop (`CREATIVE`); Fire Aura, Magic Portal, Synthwave, Galaxy (`FRESH_BODY`).
- **Where faces are.** A face in a tall clip sits above the middle. What keeps a spot sharp or goes to one (tilt shift, focus ring, zoom blur, spin blur, loupe, spotlight, Macro Dash, Split Screen) is laid there, not in the middle.
- **B needs a number.** `B()` is only soft when the entry in `EFFECTS` has a last number (how soft). Without one it is the picture itself, and for effects on a person it has no outline in it: Fire Aura burnt the whole ground until it had one.
- **Seen part.** Anything with a middle or a ring must use `u_seen` (`AS_SEEN`, or a line in `FRESH_HEAD`), or it is cut off when a square or wide clip fills a tall picture.
- **Score** (the same nine points): on people 96.8 to 100, new ones 97.8 to 100, drawn again 95.1 (Diamond Zoom) to 100. For effects that change the ground, "one can tell what it shows" looks only at the cells the person fills; for three that lay the picture out anew (Kaleidoscope, Triangle Mirror, Split Screen) that point is left out.
- **Cost**, weak device, preview / full (limits 640 / 1100): feathers 516/541, lightwings 378/1301, spraywall 366/1571, bodyspot 379/359, bodytrippy 371/374, lights 364/319, smoulder 334/899, melting 316/371, rainbow 276/331, spiralart 274/241, firebody 271/736, photomosaic 266/246, rainbowecho 249/661, galaxysky 236/579, code 204/234, kaleido 196/189, trimirror 189/164, portal 181/524, edgefire 156/491, frost 149/466, eyefire 146/476, synthsun 144/271, inkdrop 124/376, chrome 121/251, blackhole 104/256. Two are over the limit in full, which only an export needs.

