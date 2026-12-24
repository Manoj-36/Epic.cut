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

1. **Watching** (`study.ts`). Six small frames a second are kept, up to 280 or 100 MB, whichever comes first; longer videos are thinned out. A frame is searched when strong edges that stay in place turn up in it, when a line is lost, or once a second. For a second and a half after any words were seen, every frame is searched, at two thirds of its size: fast, thin and half faded words are found that way.
2. **Finding** (`detect.ts`). PP-OCRv4's small text detector marks lines of writing, in any script and on any background.
3. **Following** (`follow`, `hold`, `others` in `study.ts`). On a still ground one word after the other in the same place looks like one line; the times at which the letters that were read are not there are read again, as words of their own. The same line is recognised from frame to frame by its edges, and across cuts by the colour of its letters against what lies right beside them.
4. **Cutting out** (`look.ts`). On a plain or lightly textured ground everything that is not the ground is a letter, whatever its colour (`onCard`). Else: Several moments of a line are laid over each other. Letters keep their colour, the picture behind them moves. This gives the letters, their colour, a second colour from top to bottom, a second colour for some words, the outline, the box and the shadow.
5. **Reading** (`read.ts`). Latin letters go through PP-OCRv4's line reader, with everything but Latin letters, digits and signs shut off. For the others `script.ts` compares the shapes of the letters with our own fonts, and only that one language of Tesseract is loaded. Doubtful lines are looked at again where they stand out best, and several readings vote letter by letter. `lexicon.ts` puts the spaces: gaps are measured against the other gaps of the same line, and a list of 40000 English words tips the scale where a gap could be either. It also mends look-alike letters (`cIients`) and proposes a word for a lost thin letter (`movng`), which counts only if it fits the picture. Names, numbers and other languages stay as they were read.
6. **Font and words together** (`style.ts`). Weight comes from how much of the area is ink, which also holds for thin and blurred letters. A font with a character of its own (marker, serif, round) is taken only when it is clearly closer than a plain one; in doubt it is the plain font, no outline, no shadow, no box and no move. The words are drawn in each of our fonts and laid over the cut-out letters. The best match gives font, weight, slant, size and spacing. It also settles missing spaces and signs that are easily mixed up (O and 0, I and l, E and &).
7. **Pieces** (`runs`). A line set in several styles, thin beside bold or white beside red, becomes one text for each style, with the same height and times.
8. **Moves** (`moves.ts`, `render.ts`). Around the first and last moment, 30 frames a second are fetched, for all texts in one go through the video. The usual moves are tried first, the rare ones only for text that is plain to see. Every way in and out of our catalogue is drawn with our own text engine at many lengths and times, first on tiny maps, then sharper, and compared with where the letters' colour is seen. The same is done for movements while a text stands. Words that light up in turn are told word by word.
9. **Changes** (`changes` in `study.ts`). If the letters of a line change their look for a while, each look becomes a text of its own, cut to the thirtieth of a second.

New ways in or out, movements and fonts added to `core/catalog.ts` are tried by themselves; fonts also need a line in `LATIN` or `OTHER` in `style.ts`.

10. **Quick words** (`quick` in `study.ts`, `glance.ts`). Stretches in which words fly by are read again ten times a second, every picture on its own; a line that has not changed since the last picture is not read twice. The readings are joined to words. A word lasts for as long as its letters can be followed in small grey pictures (`spot`), read or not. In these stretches the quick reading leads: words, place and times are its own, and only the kind of letters comes from the steps above. A word that comes up on the left of another one is a word of its own.
    **Following single words** (`join.ts`). What was found in these pictures is not joined line by line but word by word: a word is carried on by its place and its letters, also into pictures in which it could not be read; words already known are taken out of a line that grows; readings vote letter by letter, and the older way's spaces win where the letters are the same. Words that come and go together become one text again at the end.
    **Two finders.** Each of these pictures is searched by the small PP-OCRv4 finder at full width and by the PP-OCRv5 one at 0.62 of it. Where they differ both places are read and the better reading is kept. Only stretches where words really come and go get ten pictures a second; the calm ones get five, and small print is read in every third.
    **Pieces and slips.** What was read of a word while it was coming or going counts for that word. Its followed letters are compared in colour too, because red letters on green leaves are hardly there in grey.
    **Lone signs** (`glyph.ts`). A letter or digit by itself is looked for where only its own points changed between two pictures, and counts once it has stood for three.
    **Colour.** It is taken from the moment a word stands out most from what is around it.
11. **Small print** (`print.ts`). Long rows of tiny letters are found once more in a picture as sharp as the video, pulled apart sideways (1.25 and 1.6 times, narrow letters get lost otherwise), read at three moments and put to the vote letter by letter. Rows under each other become one text. Less than 72% known words: the whole paragraph is left out.

Where no gap between letters was measured, `lexicon.ts` puts spaces by the words alone (`mywork`), but takes a short piece apart only if every part of it is a word, so names stay whole.

Small print that cannot be read is left out, and `TextStudy.notes` says where. Words that travel, or that a camera move carries along, come back as one text with keyframes (`path`). A shot that is one colour with light texture becomes a plain colour (`engine/cards.ts`), so its words keep their ground.

The word list is made by `node tests/text/english.mjs FOLDER` from the npm package `wordlist-english`.

## Changing and testing

`docs/text-accuracy.md` has the numbers and how they are made. `web/tests/text/lab.html` on the dev server reads a file you pick and draws what was found under the original.

## Limits

- Letters in the same colour as the picture right behind them melt into it. The words are often still read, but font and size are then a guess.
- Single letters and digits standing alone (`6`, `i`) are still mostly missed, above all over a moving picture.
- Leaning hand-made words that overlap each other are found but not read.
- Words lying in perspective, pressed very narrow behind a thing, or half covered by a person are mostly missed. A text that stood behind a person comes back in front.
- Hand-drawn circles, underlines and curves are not rebuilt.
- Grain and paper on coloured cards are not copied.
- See-through letters come back solid. Text on a curve, 3D text and text with a picture inside are not understood.
- A box is only seen as a box if it ends on all sides near the text.
- Signs in the scene are left out only if they move with the picture, are hard to read or tiny. A clear, still sign in a still shot is taken for a text.
- Script and brush fonts that we do not have are read less well than printed ones.

## Parts from others

| Part | Licence | Used for | Size |
| --- | --- | --- | --- |
| `@gutenye/ocr-models` 1.4.2 (PP-OCRv4 detector and line reader, from PaddleOCR) | MIT package, models Apache-2.0 | finding, Latin letters | 4.7 MB, 10.8 MB |
| PP-OCRv5 mobile detector, from `PaddlePaddle/PP-OCRv5_mobile_det_onnx` on Hugging Face, kept as `finder5.onnx` | Apache-2.0 | second finder, for quick and overlapping words | 4.8 MB |
| SCOWL word list (sizes 10 to 35), by way of `wordlist-english` 1.2.1 | free licence of its own, kept in `src/ai/text/english.LICENCE.txt` | spaces and near misses in Latin letters | 67 KB packed |
| `onnxruntime-web` 1.31 (one core, no shared memory) | MIT | runs the two nets; shared with captions | 14.8 MB |
| `tesseract.js-core` 6.1 (SIMD, LSTM only) | Apache-2.0 | the Indian scripts | 2.9 MB |
| `@tesseract.js-data/kan`, `hin`, `tam`, `tel`, `mal` 1.0.0 (`4.0.0_best_int`) | MIT package, data Apache-2.0 | one language each | 1.4 to 2.7 MB |
| 16 font families from `@fontsource` | OFL-1.1 | matching and the text panel | 480 KB together |

All are files of the app itself and are fetched only when a video is studied (the fonts after the start). Nothing is loaded from another site. The service worker should not fetch the models and languages in advance: see `LATER` in `vite.config.ts`.
