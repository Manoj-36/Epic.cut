# Keys, speed curves and motion blur

## Keys

A key is a value at a moment of a clip, in seconds from the clip's start, and the shape of the way to the next key: `clip.kf[property] = [{ t, v, e, b? }]`.

| File | Does |
| --- | --- |
| `core/ease.ts` | the seventeen shapes, the free curve, what a shape is called backwards |
| `core/model.ts` | `PROPS` (all 34 properties, their ranges, where the plain value lives), `keyed`, `live`, `cutKeys` |
| `core/keys.ts` | set, remove, move, copy, paste; `followPicture` and `sliceKeys` for edits of the clip |
| `ui/keysel.ts` | which keys are chosen, dragging with snapping, the keyboard |
| `ui/panels/inspect/Keys.tsx`, `Ease.tsx`, `props.ts` | the Keys tab: lanes, curve editor, names and slider ranges |
| `ui/timeline/view.ts` | the diamonds on the selected clip |

**On the timeline.** Tap a diamond to go to it and choose it. Drag it to move it; with a finger it must be chosen first or held for a moment, so that a swipe still scrolls. Tap twice for the Keys tab. Shift adds to the choice.

**In the Keys tab.** One lane for each thing that moves, and "All together" on top. Tap a lane's name to work on that property alone. "Choose several" makes taps add up, and a drag draws a box. The shape is given to the chosen keys, or to the movement under the playhead when none is chosen. "Set keys by themselves" turns every change of a value into a key.

**Keyboard.** `K` key here, `Shift K` keys by themselves, `[` `]` key before and next. While keys are chosen, Delete, Ctrl C, Ctrl X, Alt and the arrows work on them and not on the clip. Ctrl V pastes keys when keys were copied last.

**Edits of the clip.** Splitting or trimming inside a movement keeps it exactly: the key then holds `part` (from where to where in the shape) and `of` (between which values the whole went). Reversing mirrors the shapes. After a change of speed every key stays with its picture. Keys after an end that was trimmed are kept, so that pulling it out again brings them back; those before a trimmed start are cut off.

**A new property.** Add it to `KfProp` and `PROPS`, to `hasProp` if only some clips have it, and to `WHAT` in `props.ts`. Use `KeySlider` or `KeySwatch` for its control: a plain slider would change a value the keys then hide. `everythingMoves` in `26-keys.mjs` checks that it moves the picture.

## Speed curves

`clip.curve` is a list of `[place in the footage 0..1, speed]`. The presets are `SPEED_CURVES` in `core/catalog.ts`. The study of a video compares against the first ten only, so new ones go to the end. The graph takes up to ten points between 0.1x and 10x. Sound follows the same table as the picture.

## Motion blur

`clip.motion` (0 to 1) opens a shutter for up to two pictures of the project. A layer is drawn once and then read along its way in one pass (`engine/smear.ts`), so keys, ways in and out and loops all blur alike. Footage that runs faster is a mix of the pictures that went by. `clip.trans.blur` does the same for a change between clips. `CARE` holds how much work goes in: least on a weak device while playing, more elsewhere, most for a still picture and an export. What does not move costs nothing.

**Templates.** `slotFrom` in `core/template.ts` sets `trans.blur` to 0.6 when a change that throws the picture across the screen lasts under 0.34 s. To blur the clip itself, for example when the study finds smeared frames inside a shot, set `more: { motion: 0.5 }` on the slot. Templates keep and check both values.

## Limits

- Blur of rushed footage mixes 1, 2 or 5 pictures (weak device, preview, export), so very fast footage shows steps in the preview that the file does not have.
- Motion blur does not see movement inside the footage itself.
- A path for x and y together cannot be bent on the picture; use a curve for each lane.
- Keys are chosen on one clip at a time. Pasting works on several.
