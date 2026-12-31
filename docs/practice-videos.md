# Practice videos

Epic Cut makes its own videos to learn from, because a template can only be scored where somebody knows what is really in the video. The recipe is the answer sheet, so no hand checking is needed, and nobody's video is used.

```bash
cd web
python3 tests/practice/make.py FOLDER                 # 16 videos with their recipes, always the same ones
node tests/practice/run.mjs FOLDER '^tune' --url=http://127.0.0.1:5291/ --save=RESULTS --v
node tests/practice/run.mjs FOLDER '^held' --url=...  # the exam
```

- **What is in them.** Words that fly by for 0.15 to 0.4 s, pile up, overlap, flicker through fonts, lean, stand alone as single letters; hand-drawn circles and underlines; cuts, flashes, dissolves, slides, whips; pictures on top; English and Kannada. Behind them moving noise, gradients and shapes, blurred and squeezed the way a phone app squeezes a reel. Fonts are free ones. The backgrounds are the free film clips that the other tests use (`tests/e2e/make-media.sh` says where they are from); cuts inside those clips are on the answer sheet too.
- **Two sets.** `tune-0` to `tune-7` may be looked at while working. `held-0` to `held-7` have other words, fonts and backgrounds, are only scored, and nothing is ever changed because of one of them.
- **The measure** is the one of `template-score.md`, without the comparison picture by picture.

## Scores on 23 December

| Part | Exam before | Exam now | Practice set now |
| --- | --- | --- | --- |
| Words | 83.5 | **93.7** | 94.3 |
| Text timing | 58.7 | **84.9** | 82.5 |
| Text place and size | 62.6 | **86.4** | 88.0 |
| Text look | 59.5 | **81.0** | 81.2 |
| Cuts, transitions | 94.4, 94.4 | 94.4, 94.4 | 86.0, 85.6 |
| Layers | 0 (one video) | 0 | 20 |
| Drawn lines | 0 (two videos) | **20** | 43 |

About 47 seconds of work for each video of 8 to 12 seconds on the build computer, 39 before.

## Scores on 24 December

The exam only. The practice set was used for single checks, not scored again as a whole.

| Part | Exam before | Exam now |
| --- | --- | --- |
| Words | 93.7 | **92.6**, lower |
| Text timing | 84.9 | 87.0 |
| Text place and size | 86.4 | 87.7 |
| Text look | 81.0 | 83.4 |
| Cuts, transitions | 94.4, 94.4 | 94.4, 94.4 |
| Layers (one video) | 0 | 0 |
| Drawn lines (two videos) | 20 | 33.3 |
| Mean of the parts | 69.4 | 71.6 |

Words fell on three of the eight videos, on one of them, `held-5`, from 97.6 to 82.8. Why was not looked into, because the exam must not be learned from: the same fault has to be found on the practice set.

`make.py FOLDER --n=16` makes eight more of each set. `held-8` to `held-12` were first used on 24 December in the night; the newest scores are in [copy-an-edit.md](copy-an-edit.md).

## Drawn lines, 25 December

`pens.py` (same way to call it as `make.py`) makes videos that are mostly drawn lines: rings, loops, underlines, waves, zigzags, arrows, ticks and frames, 3 to 13 points wide, drawn in 0.2 to 0.8 s, on words and on bare film, some wiped away early, next to scenes without any line, where a find is a false one. The recipe also holds the width, the time and the way of the pen.

Two scores, both written down before tuning. **Lines**: the measure of `template-score.md` (start, end, box, colour). **Drawing**, a quarter each: as wide (0.67 to 1.5 times), as long to draw (0.15 s), the same way (nine tenths within 1.2% of the picture's diagonal), the same first point (5%). Lines that are not there cost in both.

| Set | Lines before | Lines now | Drawing before | Drawing now |
| --- | --- | --- | --- | --- |
| Exam, `held-p0` to `held-p6` (50 lines) | 66 | **83** | 56 | **78** |
| Exam, `held-p7` to `held-p10`, first used late (27 lines) | not measured | **81** | not measured | **76** |
| The two old exam videos with lines, `held-5` and `held-6` (6 lines) | 21 | **69** | | |

The exam was scored four times on the way; nothing was changed because of it. Of the 77 lines in the eleven new exam videos 15 are missing, and 7 were found that are not there. The practice set reached 95 on `tune-p0` to `tune-p12`, but 67 to 75 on three videos made on purpose with mostly dark lines.

These numbers come from the line finder run alone, outside the browser, on the same small pictures, told the words of the recipe with one in ten left out and the rest a little off. In the browser, reading the words by itself, only two short pieces (the first scenes of `held-p2` and `held-p7`, 8 lines) could be run on the crowded computer: 100 for the lines in both, 95 and 100 for the drawing. The whole exam in the browser is still to be done. The parts of the study that read words and cuts were not touched.

Found now: every point is also followed over time (`ink.ts`). Under a pen it takes one strong colour at one moment and keeps it, and along the line that moment runs on. So lines through letters of their own colour, thick ones and loops are found. The older look at single pictures (`strokes.ts`) stays, and what both find is joined.

On 31 December: a line begins as much before it is first seen as its speed says, ends with the words that leave with it, a ring that comes in one go round a word is found, and short uneven lines (twigs, wires, glints on water) are left out. All eleven exam videos: 82.2 before, **83.8** now, none of them lower, 4 false lines instead of 6. The practice set stayed as it was. Reel 1, which has no drawn line: 2 false ones instead of 8.

Still wrong: dark lines on dark film (half of what is missing in the practice set, some can hardly be seen by eye), lines that last less than 0.3 s, thin lines while the picture zooms, and the width of short waves.

## Is it worth training a model on them?

Not on this computer, and not yet needed. In single pictures the readers already get 88 to 93% of the words right; what was lost was lost afterwards, when the pictures were joined into words with a beginning and an end. So the practice videos were used to put that right, by rule and by measure, and that gave the gain above. Training was measured: a small line reader (2.5 million weights) needs 1.2 seconds for a step of 32 lines on two of the four cores, so one pass over two million lines takes about 0.8 days, and several passes are usual. That is two to four days for each attempt, with nothing else running, to win a few points at most.

The drawn lines were scored on their own, with the cuts and words that the study had found. On 24 December they were looked for twice, in pictures 320 points long for thick ones and 480 for thin ones.
