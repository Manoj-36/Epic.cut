# Picker pictures: footage, tool, groups

The tiles of effects, filters and transitions show a short loop of the real thing on real people and real places, instead of painted scenes. First batch: 12. All others keep the live picture (`ui/panels/fx/preview.ts`). Nothing in these pictures is made by an image model.

## Where the pictures come from
Looked up and fetched on 24 December 2026. The licence was read on the page or in the list named here; every one allows use in an app, free or paid, and changing, if the author is named. The names are also in the app: About and licences, "Pictures in the pickers" (`ui/home/credits.ts`).

| Shot | What it is | Author, title | Licence | Source |
| --- | --- | --- | --- | --- |
| `woman`, `glow` | Film, a woman before a white wall, smiling, leaning her head | Intel, head-pose-face-detection-female.mp4 | CC BY 4.0 (LICENSE of that repository) | github.com/intel-iot-devkit/sample-videos |
| `man`, `face` | Film, a man before a white wall, starting to smile | Intel, head-pose-face-detection-male.mp4 | CC BY 4.0 (same) | same |
| `wave` | Photo, surfer in the sea | João Trindade, "Surfer girl" | CC BY 2.0 | flickr.com/photos/joao_trindade/6779110862 |
| `peaks` | Photo, two hikers from behind before snowy mountains | Frank Kovalchek, "Two lovely hikerettes checking out Twin Peaks" | CC BY 2.0 | flickr.com/photos/72213316@N00/3200967764 |
| `kite` | Photo, kite surfer in the air | andy_c, "Squamish Kite Surfers 2" | CC BY 2.0 | flickr.com/photos/andycpics/227713486 |
| `dusk` | Photo, a city by the river at blue hour | mrdoubtfire, "Palace of Westminster at night" | CC BY 2.0 | flickr.com/photos/mrdoubtfire/3842219473 |
| `latte` | Photo, coffee from above | Joanna Bourne, "Latte with a dsign" | CC BY 2.0 | flickr.com/photos/66992990@N00/8381412852 |
| `crepes` | Photo, pancakes with strawberries | Rain Rannu, "Strawberry Pancakes" | CC BY 2.0 | flickr.com/photos/rainrannu/3150896686 |
| `sunset` | Photo, a man against the sun | Pratik Kadam (long title, begins "God could not be everywhere") | CC BY 2.0 | flickr.com/photos/pratikpower/17240787308 |
| `fruit` | Photo, an orange and two green fruits on a branch (a matabuey, not a mango: it only stands for the colours, and is not one to eat) | U.S. Fish and Wildlife Service Southeast Region, "Matabuey, flower and fruit and various stages of ripeness" | CC BY 2.0 | flickr.com/photos/usfwssoutheast/5840519346 |

The photos were fetched from Open Images (open-images-dataset.s3.amazonaws.com, the validation and test parts), whose own list gives author, title, address and licence of each. The Flickr pages themselves could not be opened from this computer, so before the app is offered to the public somebody should open the eight addresses once and see that the licence still stands there.

What was changed: the two films are cut to a loop, brightened, and their white wall is exchanged for a plain coloured studio backdrop (`face`: only brightened). Faces and bodies are as filmed. The photos are cropped and moved a little like a camera would, nothing is added.

A licence covers the picture, not the wishes of the people in it. In the photos people are seen from behind, against the light or in sport; the two people in the films look into the camera and were published by Intel as a public sample. No release signed by any of them was seen. All look like adults in ordinary scenes, nobody is known, no brand is in the picture.

### Asked and refused by this computer's network settings
pexels.com, pixabay.com, mixkit.co, coverr.co, videvo.net, videezy.com, dareful.com, lifeofvids.com, isorepublic.com, unsplash.com, stocksnap.io, rawpixel.com, commons.wikimedia.org, openverse.org, archive.org, loc.gov, si.edu, nps.gov, images.nasa.gov, dvidshub.net, download.blender.org, media.xiph.org, opencontent.netflix.com, vimeo.com, kaggle.com, zenodo.org. No copies of their clips on other sites were used.

Looked at and left out: the sample clips of Meta's SAM 2 (a man juggling a football, the best whole body found): the licence there names the code, not the clips. "Street videos" and stock collections re-uploaded to Hugging Face: where the clips come from is not said.

### Still wanted
A whole person walking or dancing, a night street, food being made, all filmed. Put a clip of 576 x 720, at least 3.7 s, under the shot's name into the shots folder and draw again. Take only CC0, public domain, CC BY or a stock licence you have read, and write it into the table and `credits.ts`.

## How they are made
1. `python3 -I tools/previews_shots.py tools/previews_shots.json OUT` with the source files beside the list: loops of 22 pictures at 12 a second without a seam (films run forwards and back). The person's outline before the wall is written too.
2. `node tools/previews_pack.mjs OUT` packs the outlines the way the app keeps them.
3. `EPIC_MEDIA=OUT node tools/previews.mjs [--only=effect-aura]` with the development server running: the app's own engine draws the real effect, filter or transition into `public/previews`. What is drawn on which shot: `tools/previews.json`.

A loop is one WebP of 22 pictures, 144 by 180, 6 in a row, 1.8 s, at most 40 KB (busy pictures get a coarser grain); and one still of 2 to 8 KB. The first twelve weigh 0.5 MB together.

Weak in the first batch: the three effects on people show head and shoulders, not a whole body; the photos only drift; two people and eight photos will repeat too often once all 342 looks have a loop, so more footage is needed first. A filter with a ready loop no longer shows the user's own clip in its tile, as the others do: decide which of the two is better before more filters are drawn.

### Readable at 90 pixels
A tile on a phone is about 90 pixels wide, so look at every loop at that size before it goes in.
- **Filters** all go the same way: plain, the look wiped across, held, wiped back; the still is half plain, half with the look. The shot is one the filter really changes: in the held pictures the mean difference to the plain shot must be at least 14 of 255; Teal and fire is just under it, 13.8, but plain to see (`"split"` does the same for an effect).
- **VHS tape** shows full strength, three times its speed (so the tear runs through), on a clip that stands twice as close. At its normal strength (0.6) lines and colour edges are finer than a pixel of the tile. That is honest about what it does, not about how strong it is at first.

## How they play (`ui/panels/fx/loops.ts`)
The still comes when its tile is near the screen, the loop only when it is about to play. With a mouse the tile under it plays; on a touch screen those in sight, four at once, two on a weak phone. No video decoder is used, a step puts one small picture, on the processor (from the graphics chip it held a weak phone up for seconds). While the big preview plays, and when the system asks for less motion, the tiles stand still. The service worker keeps the files, so they work offline. If a file cannot be read, the live picture takes over. Test: `tests/e2e/scenarios/37-picker-loops.mjs`.

## Proposal: groups by theme
Not in the app yet. Today's groups say how a look is made (Lens, Digital); people look for what it is for. The ids stay, so old projects and typed edits are not touched; one look may stand in two groups; Recent and Favourites stay in front. Every look that exists is placed below, new ones go to the closest group.

**Effects (163)**

| Group | What stands in it |
| --- | --- |
| Clones | the eight of today's Clones, Ghost trail, Double vision, Rainbow echo |
| Body | the twelve of today's Body |
| Eyes and face | the ten of today's Eyes and face, Smooth skin |
| Movie | Cinema bars, Red halo, Blue streaks, Night bokeh, Focus ring, Tilt shift, Spotlight, Fade to black, Rising black, Vertigo, Handheld, Blur, Waking up |
| Retro | VHS tape, Old film, Home movie, Film grain, Film burn, Film slip, Pocket camera, Viewfinder, Print frame, Torn paper, Tube screen, Scan lines, Newsprint, Pocket game |
| Party | Beat zoom, Beat flash, Strobe, Colour cycle, Stage beams, Confetti, Neon edges, Camera shake, Quake hits, Zoom rush, Speed streaks, Negative flash, Floating lights, Light board, Focus lines |
| Lifestyle | Glow, Dreamy, Sparkle, Star glints, Light leak, Prism, Golden dust, Floating hearts, Bubbles, Petals, Crisp detail |
| Travel and nature | Sun rays, Sun flare, Snow, Rain, Wet window, Fog, Lightning, Northern lights, Fireflies, Embers, Under water, Water mirror, Little planet, Heat wave |
| Glitch | the fifteen of today's Glitch, without Tube screen; Faulty bulb |
| Mirrors and frames | today's Mirror worlds without Water mirror and Little planet; today's Split; Magnifier, Crystal copies |
| Drawn | today's Drawn and printed; Halftone, Two-ink print, Poster |
| Colour and material | today's Art without Neon edges; today's Materials without Light board; Fisheye, Lens fringe, Spin blur, Jelly, Swirl |

**Transitions (101)**

| Group | What stands in it |
| --- | --- |
| Everyday | today's Basic; Slide left, right, up, down; Wipe left |
| Movie | Iris open, Iris close, Clock, Film roll, Burn, Light leak, Light flash, Smoke, Ink bleed, Daydream |
| Travel | today's Camera without Fisheye pop and Impact; Light speed, Pulled across, Fly through |
| Party | Impact, Fisheye pop, Elastic push, Bounce in, Heart, Star, Colour tear, Spiral, Kaleidoscope |
| Lifestyle | Cover left, Cover up, Uncover, Two halves, Strips, Corner, Foil sweep, Bowed slide, Brush stroke, Wet paint |
| Morph | today's Morph; Into dust, Shatter, Liquid, Ripple, Rising water, Crystal ball, Ribbed pane, Folding mirrors |
| 3D | today's 3D without Fly through |
| Paper | today's Paper and print without Film roll |
| Shapes | today's Shape without what is named above |
| Glitch | today's Digital without Colour tear |

**Filters (78)**

| Group | What stands in it |
| --- | --- |
| Movie | today's Cinema |
| Lifestyle | today's Everyday and Soft |
| Portrait | today's Portrait |
| Travel | today's Travel |
| Food | today's Food |
| Night | today's Night |
| Festival | today's Festival |
| Film | today's Film |
| Black and white | today's Black and white |
| Bold | today's Bold |
