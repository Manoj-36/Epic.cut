# Text in the editor

| File | What it does |
| --- | --- |
| `web/src/engine/text.ts` | lays text out, cuts it into pieces, draws it |
| `web/src/core/pieces.ts` | the moves of pieces: names, timing, order, shape of each move |
| `web/src/core/script.ts` | letters of every script, Arabic joins, mixed directions |
| `web/src/engine/standins.ts` | a font for each script the app's own fonts lack, fetched on first use |
| `web/src/engine/fonts.ts`, `fontfile.ts` | the app's fonts, fonts from the device, what is wrong with a font file |
| `web/src/ui/panels/inspect/Anim.tsx`, `Words.tsx` | the panels |

## Moves

47 ways in (each played backwards is a way out) and 18 loops, besides the older ones in `core/catalog.ts`. All are plain functions of time, so preview and export agree. A clip keeps the id in `animIn`, `animOut` or `animLoop`. Under **Fine-tune** a person can change what moves (letters, words, lines, all at once), the order (start to end, end to start, from the middle, from both ends, mixed), the delay between pieces and the strength. Only then does the clip get `pieces: { in, out, loop }`; it travels with copied looks and templates. "Mixed" is always the same for the same text.

A new move: one entry in `PIECE_IN` or `PIECE_LOOP` one `case` in `entering` or `standing`, and a place in `MOVE_GROUPS` (`core/catalog.ts`), which are the chips Soft, Slide, Turn and so on above the tiles; its room outside the block goes into `reachOf`. At `k` = 1 it must be at rest. `tests/pieces.test.ts` and `41-letters` pick it up by themselves. The text reader does not look for these moves.

## Letters stay whole

- Text is cut only between letters as readers see them: aksharas with their joined consonants and signs, emoji with all their parts, stacked Khmer and Burmese.
- Arabic letters are drawn with invisible joiners, so each keeps the shape it has inside the word. Lam-alef stays one shape. Letter spacing is off for joined writing.
- Words and lines that move as one are drawn in one go.
- Lines with both directions follow a short form of the Unicode rules (`levels`, `visual`). Marks that force a direction are not supported. A paragraph starts at the side of its first letter.
- `41-letters/whole` draws 16 scripts cut and uncut and compares the pictures.

## Sharp edges

A text is laid out once, at the project's size (`layoutText(st, project.width)`). `textLayer` in `compositor.ts` decides how it gets onto the picture:

- **It stands still, or the picture is a single one (paused, a still):** it is painted at exactly the size, turn and place it is shown at, only the part inside the picture, and laid on point for point. With an effect, a mask or a blend that needs the whole block, this holds while it is not turned.
- **It moves in one piece while playing or in an export:** one painting, up to twice as fine as shown (1.25 times on slow phones), is moved about. A growing text gets a new painting in steps of a quarter, not for every picture.

Until 24 December it was painted at steps of half its size and stretched or shrunk into place between points: edges 40 to 50% wider than they need to be, 70 to 87% on texts scaled above 2. New texts also had a soft shadow, which looked like blur on bright videos; now they have none unless chosen.

Test: `42-sharp-text`, edge width from 10 to 90% against the same words painted by a canvas straight at the final size. For a PC set to 125%: `EPIC_ARGS=--force-device-scale-factor=1.25`.

## Fonts

The display fonts and further Kannada fonts are in `docs/fonts.md`.

Bengali, Punjabi, Gujarati, Odia, Sinhala, Arabic, Hebrew, Thai, Lao, Khmer, Burmese, Cyrillic, Greek, Vietnamese and further Latin letters each have a Noto font (12 to 168 KB, `@fontsource-variable/noto-sans-*`, OFL-1.1). It is fetched when a text first needs it and kept by the service worker (`LATER` in `vite.config.ts`); without a network before that, the device's own font stands in. (Checked with the built app: used once, then reloaded without a network.) Kannada, Hindi, Tamil, Telugu and Malayalam come with the app. Chinese, Japanese and Korean use the device's font, because theirs are many megabytes.

Own fonts: TTF, OTF, WOFF and WOFF2. Broken, cut-off, zipped, PostScript and collection files are refused with the reason. The panel says when a font lacks letters of the text, or is gone from the device, and offers to choose the file again for every text that uses it.

## Limits

- Letters of a script font (Great Vibes) can lie a hair differently while they move one by one.
- Text on a curve and in columns is not there.
- Checked in Chrome only, also with its iPhone profile. Not on a real iPhone.
