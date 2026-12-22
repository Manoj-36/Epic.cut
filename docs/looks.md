# Filters, colour and effects

78 filters in ten groups, 115 effects in seven, colour tables from files, wheels, curves and single colours. All names, recipes and shaders are our own; nothing was taken from another app or preset pack, so there is no licence to keep.

## Where things are

| What | File |
| --- | --- |
| The lists, which effect has which setting, which are heavy | `web/src/core/catalog.ts` |
| Recipes of the newer filters (light, contrast, tints, single colours, skin) worked out into a 33-step table | `web/src/core/recipes.ts` |
| Curves, wheels, single colours and `.cube` files, baked into one table | `web/src/core/grade.ts` |
| Shaders | `web/src/engine/shaders.ts` (`LAYER` for colour, `FX` for effects) |
| Pickers, compare, further settings | `web/src/ui/panels/fx/Grid.tsx`, `Compare.tsx`, `More.tsx`; `web/src/ui/edit/Grade.tsx` |

However much colour work a clip has, the chip reads one table for the filter and one for the clip's own grade.

## Adding to it

- A filter: one line `C(id, name, group, recipe)` in `FILTERS`.
- An effect: one line `E(...)` in `EFFECTS` and a body of the same id in `FX`. Use `t` for time, `k` for strength, `u_sz` for the size setting and `u_c1`, `u_c2`, `u_two` for two colours, then name the setting in `size`, `still` or `twoTone`. A test fails when list and shader disagree.
- Never rename or remove an id. `tests/looks.test.ts` holds every id a saved project may use; add new ones to it.
- An effect that reads the picture many times goes into `HEAVY`: a weak device then works it out at half size (middle devices 0.7) while playing or dragging. Stills, exports and strong devices always get the full size.
- A clip with any effect never counts as covering what is under it (`fills` in `engine/hidden.ts`), so frames and torn edges need nothing extra there.

## Settings

Every effect has a strength. The ones that move have a speed (0.25 to 3 times), 45 have a size, width or border, and three take two colours. They are the clip's `effectSpeed`, `effectSize` and `tones`, missing when untouched, and they travel with templates and copied looks.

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

Tables of 2 to 65 steps and more, one-dimensional files, other line ends and scientific numbers are read; 17, 33 and 65 steps give the same colours within 1.2 of 255. Broken, cut-off and wrong files are refused in words. The file is saved with the project and goes along in the backup file (tested by closing the page and by opening a backup).

## Cost

@COST@

## Limits

- Not run on a real phone; every number comes from a processor playing the graphics chip.
- Effects see one frame. Real motion trails and a lower frame rate would need earlier frames and are not there.
- The clear area of Focus ring, Tilt shift and Spotlight cannot be dragged to another place yet.
- Smooth skin finds skin by colour, so wood or sand of the same colour is smoothed too.
