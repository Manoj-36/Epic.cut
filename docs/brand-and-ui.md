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

**Phone** (up to 860 px, or a phone on its side). The owner chose this design on 25 December. Top to bottom:
- **The picture.** An upright one has nothing over it: the way back and Export stand beside it, Full screen below them, and Keyframe at the left while something is chosen. A wide or square one gets a slim line on top with the name of the project (`PhoneTop` in `App.tsx`). Export opens the settings; its button then starts.
- **One row that never moves:** undo, redo, play, the time.
- **Ruler and strip.** Folded, only the clips are tall. Text, effects and overlays above them and sounds below are thin lines in their colours, each piece at its true place and length, one line for a kind and two for sounds. A tap anywhere on the lines, or **Layers**, opens them into full rows; a tap on a piece also chooses it. Opened, the picture is smaller, and many rows scroll. **Fold layers** closes them. The choice is kept for every project (`timeline/layers.ts`). While a text, effect, overlay or sound is chosen the rows are open in any case.
- **The scissors** on the playhead cut at that moment: what is chosen, else the clip there. Beside them stands Layers, or what is chosen, how long it is, and Done.
- **The bottom bar:** at most five tools and More, and at the right, always in the same place, the blue piece **Add**.

How it moves: opening or folding lays the page out once. The picture and the rows then glide with transforms (`useGlide`), and the rows change height on the canvas (`fold` in `timeline/view.ts`). The signs at the left are a small canvas of their own that stands still while the big one is pushed along.

A panel is a sheet as tall as strip, scissors and bar together, with a tick at the right to close it, so the picture never gets covered. On its side the picture stands left and the strip right.

White pill (`.go`) = go on. Blue slanted piece (`.piece`) = make or add something. Blue outline or handles = what is chosen. Nothing else is blue.

### Where every tool is (phone)
Every tool of the former bar, timeline, play row and top bar, ticked off. `98-places`, `95-screen` and `96-reach` press them.

| Tool | Now | |
| --- | --- | --- |
| Captions, Filters, Adjust, Canvas (now Format) | bar | ✓ |
| Text, Audio, Effects (video, body), Stickers, Overlay, Templates | Add, and More | ✓ |
| Videos and photos (white plus) | Add | ✓ |
| Voice recording | Add, Your voice; Audio, Record | ✓ |
| Transitions | the mark between two clips; More | ✓ |
| Type to edit, 3D space, Marker | More | ✓ |
| Edit (choose the clip at the playhead) | a tap on it; More, Edit clip | ✓ |
| Timeline (hide, lock, linked, gaps, snapping) | More, Hide, lock | ✓ |
| Mute clips | More | ✓ |
| Switch a hidden, silent or locked row back | its sign at the left, rows open | ✓ |
| Lanes Add audio, Add text | gone, Add does it | ✓ |
| Undo, redo, play, time | the row under the picture | ✓ |
| Full screen, keyframe | beside the picture; on the line of a wide one | ✓ |
| Project name and its menu, saved or not | the line on top; upright: More, top right. A warning always shows beside the way back | ✓ |
| Export size | the settings that Export opens | ✓ |
| Back from a clip | Done, or a tap beside the clips | ✓ |
| Clip: Split, Speed, Volume, Filters, Delete | bar | ✓ |
| Clip: Effects, Body effects, Adjust, Animation, Cutout, Mask, Green screen, Opacity, Copy look, Paste look | More, Look | ✓ |
| Clip: Crop, Close-up, Follow, Replace, Duplicate, To overlay or main | More, Picture | ✓ |
| Clip: Reverse, Freeze, Split scenes, Mute, Detach audio, Keyframe, Keyframes | More, Time and sound | ✓ |
| Clip: Select more, Group, Ungroup, Switch off, Type to edit | More, This clip | ✓ |
| Text: Add text, Style, Animations, Delete, Split, Duplicate, Lasting text, Effects, Fonts, Bubbles, Tracking, Auto split, Layers, Basic | bar; one sheet with six tabs | ✓ |
| Sound: Volume, Speed, Split, Duplicate, Delete | bar | ✓ |
| Effect: Effect, Filter, Adjust, Mask, Delete | bar; the rest in More | ✓ |

**Computer and tablet:** tools down the left edge, library, picture, settings, timeline across the bottom. The same piece Add stands in the corner of the timeline, and Fold layers at the left of its tools; the rows start open there and carry their names. The gaps between panes can be dragged (`Grip.tsx`), or focused and moved with the arrow keys; a double click resets. Sizes are kept on the device; the picture keeps at least 340 px.

**Fingers:** `--tap` is 44 px on touch screens. Chips and small buttons look 40 px and answer to 44 px through an unseen edge.

**Icons** (`icons.tsx`): 24-unit grid, one line weight, round ends, square frames, nothing filled but Play. The line is a little heavier in its own grid at small sizes, so it looks the same everywhere. One icon, one meaning: a diamond is always a keyframe, a pin is always a marker.

### The tools over the timeline (computer)

Manoj, 31 December: the clip's tools stand next to each other over the timeline, as people know it from CapCut on a computer, not in a strip at the right edge, and nothing hides behind three dots. `timeline/ClipBar.tsx`: first the quick ones as signs (split, delete left and right, delete, duplicate, copy, freeze, reverse, split scenes, detach, overlay, group, look, off), then the tools with settings: Basic, Speed, Tracking, Remove BG, Animations, Sound, Adjust, Mask, Chroma key, Retouch, Quality, Relight, Keyframes, Layers. Names stand under the signs where the window has room for them (about 1600 and wider), below that a sign tells its name under the mouse; under about 1100 the row scrolls sideways with an arrow at that end. With nothing chosen a tool takes the clip under the playhead. The settings open at the right, without a strip of their own. Effects and filters are only in the bar at the left; what a clip wears stands over its Basic settings, one tap from its strength. `tests/e2e/scenarios/98-desk.mjs` holds this at seven window widths.

### Layers: the whole timeline in one list

Layers (over the timeline of a computer, in the bottom bar of a phone, also with nothing chosen) lists every overlay, text, sticker, effect, filter and correction of the whole edit, the front one first and the main video last, each with the time it plays (`inspect/Layer.tsx`, `layersAll` in `core/ops.ts`). A blue line shows where a row in hand would go. An effect or a filter dropped on the middle of a clip's row is on that clip alone (blue ring) and then stands under it as a small row, "Only on this clip"; dragged between two rows it is a layer again and changes everything below. Clips that share a row on the timeline have one height, so whoever is let go among them stands over or under all of them. Effects that need a person can move from clip to clip but are no layers.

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
