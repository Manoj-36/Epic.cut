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

## Is it worth training a model on them?

Not on this computer, and not yet needed. In single pictures the readers already get 88 to 93% of the words right; what was lost was lost afterwards, when the pictures were joined into words with a beginning and an end. So the practice videos were used to put that right, by rule and by measure, and that gave the gain above. Training was measured: a small line reader (2.5 million weights) needs 1.2 seconds for a step of 32 lines on two of the four cores, so one pass over two million lines takes about 0.8 days, and several passes are usual. That is two to four days for each attempt, with nothing else running, to win a few points at most.

The drawn lines were scored on their own, with the cuts and words that the study had found. They are looked for twice now, in pictures 320 points long for thick ones and 480 for thin ones, and any strong, even colour counts as ink. White lines that touch white letters are still taken for letters.
