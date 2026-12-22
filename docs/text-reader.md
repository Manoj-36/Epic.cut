# The text reader

Reads every text on a finished video and turns it into text clips of our own: words, place, size, font, colours, way in, way out, movement. Everything runs on the device. The code is `web/src/ai/text/`.

```ts
import { TextStudy } from './ai/text/index.ts';
import { moreOf } from './ai/text/more.ts';          // single frames of an opened file, inside the engine worker
const more = moreOf(media), s = new TextStudy({ base, duration, width, height, more });
if (s.wants(t)) s.push(frame480, t);                 // for every frame that goes by, about 480 pixels wide
const texts = await s.finish(progress, cancelled);   // FoundText[], see types.ts
more.close();
```

`style.size` is for a project whose shorter side is 1080, as all of ours are. `x - 0.5` and `y - 0.5` are the clip's own `x` and `y`. Without `more` the reader still works, but moves are timed to a sixth of a second and small letters are read less well.

## How it works

1. **Watching** (`study.ts`). Six small frames a second are kept, at most 150; long videos are thinned out. A frame is searched only when strong edges that stay in place turn up in it, when a line is lost, or once a second.
2. **Finding** (`detect.ts`). PP-OCRv4's small text detector marks lines of writing, in any script and on any background.
3. **Following** (`follow`, `hold` in `study.ts`). The same line is recognised from frame to frame by its edges, and across cuts by the colour of its letters against what lies right beside them.
4. **Cutting out** (`look.ts`). Several moments of a line are laid over each other. Letters keep their colour, the picture behind them moves. This gives the letters, their colour, a second colour from top to bottom, a second colour for some words, the outline, the box and the shadow.
5. **Reading** (`read.ts`). Latin letters go through PP-OCRv4's line reader, with everything but Latin letters, digits and signs shut off. For the others `script.ts` compares the shapes of the letters with our own fonts, and only that one language of Tesseract is loaded. Doubtful lines are looked at again where they stand out best, and several readings vote letter by letter.
6. **Font and words together** (`style.ts`). The words are drawn in each of our fonts and laid over the cut-out letters. The best match gives font, weight, slant, size and spacing. It also settles missing spaces and signs that are easily mixed up (O and 0, I and l, E and &).
7. **Moves** (`moves.ts`, `render.ts`). Around the first and last moment, 30 frames a second are fetched. Every way in and out of our catalogue is drawn with our own text engine at many lengths and times, first on tiny maps, then sharper, and compared with where the letters' colour is seen. The same is done for movements while a text stands. Words that light up in turn are told word by word.
8. **Changes** (`changes` in `study.ts`). If the letters of a line change their look for a while, each look becomes a text of its own, cut to the thirtieth of a second.

New ways in or out, movements and fonts added to `core/catalog.ts` are tried by themselves; fonts also need a line in `LATIN` or `OTHER` in `style.ts`.

## Changing and testing

`docs/text-accuracy.md` has the numbers and how they are made. `web/tests/text/lab.html` on the dev server reads a file you pick and draws what was found under the original.

## Limits

- Letters in the same colour as the picture right behind them melt into it. The words are often still read, but font and size are then a guess.
- Words within one line that keep two different colours come back in the main colour.
- See-through letters come back solid. Text on a curve, 3D text and text with a picture inside are not understood.
- A box is only seen as a box if it ends on all sides near the text.
- Signs in the scene are left out only if they move with the picture, are hard to read or tiny. A clear, still sign in a still shot is taken for a text.
- Script and brush fonts that we do not have are read less well than printed ones.

## Parts from others

| Part | Licence | Used for | Size |
| --- | --- | --- | --- |
| `@gutenye/ocr-models` 1.4.2 (PP-OCRv4 detector and line reader, from PaddleOCR) | MIT package, models Apache-2.0 | finding, Latin letters | 4.7 MB, 10.8 MB |
| `onnxruntime-web` 1.31 (one core, no shared memory) | MIT | runs the two nets; shared with captions | 14.8 MB |
| `tesseract.js-core` 6.1 (SIMD, LSTM only) | Apache-2.0 | the Indian scripts | 2.9 MB |
| `@tesseract.js-data/kan`, `hin`, `tam`, `tel`, `mal` 1.0.0 (`4.0.0_best_int`) | MIT package, data Apache-2.0 | one language each | 1.4 to 2.7 MB |
| 16 font families from `@fontsource` | OFL-1.1 | matching and the text panel | 480 KB together |

All are files of the app itself and are fetched only when a video is studied (the fonts after the start). Nothing is loaded from another site. The service worker should not fetch the models and languages in advance: see `LATER` in `vite.config.ts`.
