# Brand and screens

## Brand

**Mark.** The letter E built from three clips on a timeline, with one slanted cut through all of them. What lies behind the cut is "selected", so it carries the accent. The paths live in `web/src/ui/Brand.tsx`. `node tools/brand.mjs` (from `web/`) makes every other file from them:

| File | For |
| --- | --- |
| `web/public/icons/icon.svg`, `icon-16` to `icon-512.png` | browser tab, installed app |
| `web/public/icons/apple-180.png` | iPhone home screen (iOS rounds the corners) |
| `web/public/icons/maskable-192.png`, `-512.png` | Android, mark inside the safe circle |
| `docs/brand/icon-1024.png` | app stores |
| `docs/brand/mark.svg`, `mark-one-colour.svg` | print, stamps, engraving |
| `docs/brand/wordmark-on-dark.svg`, `-on-light.svg`, `.png` | mark and name (Geist, weight 680, inside the file) |

Leave a third of the mark's height free around it. Smallest size 16 px. Do not tilt it, outline it, or recolour the cut part. The one-colour version is for places without colour.

The mark was compared with the marks of the well-known video editors as we know them, plus one web search for app logos. That is not a trademark search; do one before the stores.

## Colour

Video editors judge colour by eye, so the room around the picture must have none. All greys have equal red, green and blue. There is no coloured glow around the preview any more (it also cost a read-back from the graphics chip).

| Token | Value | Use |
| --- | --- | --- |
| `--bg` `--panel` `--raised` `--hover` `--pop` | `#000000` `#101010` `#1d1d1d` `#2a2a2a` `#1f1f1f` | surfaces, back to front; `--pop` for menus |
| `--ink` `--dim` `--faint` | `#f2f2f2` `#b5b5b5` `#979797` | text; at least 4.5:1 on every surface |
| `--paper` `--on-paper` | `#ededed` `#101010` | main button of a panel, chosen chip, switch that is on |
| `--hot` `--hot-ink` | `#266ff0` `#ffffff` | the accent, blue |
| `--brand` | `#3a55ff` to `#0a74e6` | the same accent as a mix of blues, for the one last step of a screen; white text on it is at least 4.5:1 |
| `--bad` `--warn` `--good` `--star` | | delete and errors, notes, level meter, favourites |

**The accent means two things:** this is selected (clip, tile, keyframe; a cut with a transition is not selected, so its button is white), or this is the one last step (Export, starting a project). Use `kind="accent"` for the second, `kind="primary"` (white) for the main button of a panel. Never two accent buttons on one screen.

**Clips** have one depth and different hues, with light text: video slate, sound green, text ochre, effect violet, sticker plum (`--c-*`). `--i-*` are the light versions for small icons. The canvas cannot read CSS cheaply, so `timeline/paint.ts` repeats the values in `C`; change both.

## Type, space, corners, motion

- Geist. Sizes `--f1` 11.5 (labels under icons), `--f2` 12.5 (notes), `--f3` 13.5 (14 on phones, body), `--f4` 15 (titles in a panel), `--f5` 18, `--f6` 24. Fields are 16 px on phones, or iOS zooms in.
- Steps of 2 and 4 px. Panes 8 px apart, panel edge 14 px, phone edge 16 px.
- Corners: `--r1` 6 fields, `--r2` 8 buttons, `--r` 12 panes, `--r4` 18 sheets and cards.
- Motion: `--quick` .12s for a press, `--calm` .2s for something arriving. Only `transform` and `opacity` move. With "reduce motion" nothing does.
- The focus ring is white, 2 px, on keyboard use only.

## Layout

**Phone** (up to 860 px, or a phone on its side). Rule of the owner: the timeline page stands like CapCut's and VN's, since most people come from there and get lost when a tool sits elsewhere. The places are theirs, the icons, names, colours and drawings are ours. The same goes for every phone screen to come. Top to bottom:
- close, project name, export size, Export;
- the picture on black;
- full screen at the left, play in the middle, keyframe, undo and redo at the right;
- the time now and in all at the left end of the ruler;
- the timeline on black, the playhead in the middle from under the ruler down, **Mute clips** left of the main clips, a white plus at the right edge, and under the clips the lanes **Add audio** and **Add text** until there is some;
- the tools, seven at a time: Edit, Audio, Text, Effects, Overlay, Captions, Filters, then Adjust, Stickers, Transitions, Canvas, Templates, Type, Marker, Timeline.

When a clip is selected its own tools take their place, with a back button that stays put: Split, Speed, Animation, Volume, Delete, then the looks and the rest. Hiding and locking a track is in Timeline; a row shows a switch beside it only while it is off or locked. A panel is a sheet as tall as timeline and tools together, with a tick at the right to close it, so the picture never moves or gets covered. In a picker the groups stay on top while the tiles scroll, and it opens at the tile in use. On its side the picture stands left and the timeline right.

**Computer and tablet:** tools down the left edge, library, picture, settings, timeline across the bottom. The gaps between panes can be dragged (`Grip.tsx`), or focused and moved with the arrow keys; a double click resets. Sizes are kept on the device; the picture keeps at least 340 px.

**Fingers:** `--tap` is 44 px on touch screens. Chips and small buttons look 40 px and answer to 44 px through an unseen edge.

**Icons** (`icons.tsx`): 24-unit grid, one line weight, round ends, square frames, nothing filled but Play. The line is a little heavier in its own grid at small sizes, so it looks the same everywhere. One icon, one meaning: a diamond is always a keyframe, a pin is always a marker.

### One place to choose, one place to change (computer)

The library on the left is where things are chosen: effects, filters, transitions, ready text styles, stickers. The right side holds only what the selected clip has: the picture and name of its effect or filter, Change (goes to the library), Compare, Remove, and its settings. Nothing may be offered on both sides at once: `tests/e2e/scenarios/94-panels.mjs` goes through every kind of clip, every panel and every tab. A phone shows one sheet at a time, so there both live in the same sheet (`usePhone`).

Four or more keys that stand closer than 11 points are drawn as one thin line (`crowd` in `timeline/layout.ts`), as following something makes hundreds. Zoom in to take a single one.

## Words

Say what happens, in plain words: "Choose clips", "Open a sample", "Everything stays on this device". No exclamation marks, no "oops".

**What to do, not how it works.** The owner's rule of 24 December: people do not need to know about models. No screen, hint, progress line, message, tooltip or spoken label names a model, a library or its maker, a chip, WebGPU, sizes in px, bits, or how something is worked out. `web/tests/plainwords.test.ts` reads all strings in `web/src` and fails when such words come back. What belongs there:

- before a big first download, one line: how many MB, only once, it stays on this device. While it runs: "Downloading 40 of 270 MB";
- when something fails: what to do now. The technical words go to the console;
- where accuracy is limited: "Read every line before you export", with one plain number if it was measured.

Names and licences have one place, **About and licences** behind the three dots of the first screen (`About.tsx`). The list is `credits.ts`; a new package or model needs a line there (the same test checks packages), then `node tools/licences.mjs` gathers the full texts into `public/licences.txt`.

## Pictures of the screens

`web/tests/e2e/shots.mjs` takes the main screens on every device profile. Look at them after each change to a shared colour or control: home, a selected clip, a picker with its strength bar, export, 360 px wide, and a phone on its side.

## Limits

- Tested in Chrome with an iPhone's size and missing features, not in Safari on a real iPhone.
- The export size in the top bar lists every size. The export window drops the ones this device cannot make.

## Files on their way in

`ui/importing.tsx` shows one card from the tap on "Add files" until the clips are on the timeline, wherever the chooser was opened. It watches every file field for footage by itself, so a new one needs nothing. Three states: "Getting your files" (the device is still making them ready: iOS turns a video from Photos into a file before the page hears of it, which takes seconds for long ones and cannot be skipped), "Importing", and "Importing 2 of 3" with a bar. Sounds and samples the app makes itself come without a card. Test: `46-importing`.
