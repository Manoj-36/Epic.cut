# Practice videos

Epic Cut makes its own videos to learn from, because a template can only be scored where somebody knows what is really in the video. The recipe is the answer sheet, so no hand checking is needed, and nobody's video is used.

```bash
cd web
python3 tests/practice/make.py FOLDER                 # 16 videos with their recipes, always the same ones
node tests/practice/run.mjs FOLDER '^tune' --url=http://127.0.0.1:5291/ --save=RESULTS --v
node tests/practice/run.mjs FOLDER '^held' --url=...  # the exam
```

- **What is in them.** Words that fly by for 0.15 to 0.4 s, pile up, overlap, flicker through fonts, lean, stand alone as single letters; hand-drawn circles and underlines; cuts, flashes, dissolves, slides, whips; pictures on top; English and Kannada. Behind them moving noise, gradients and shapes, blurred and squeezed the way a phone app squeezes a reel. Fonts are free ones, backgrounds are drawn by the script.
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
| Drawn lines | 0 (two videos) | 0 | 17 |

About 47 seconds of work for each video of 8 to 12 seconds on the build computer, 39 before.

## Is it worth training a model on them?

Not on this computer, and not yet needed. In single pictures the readers already get 88 to 93% of the words right; what was lost was lost afterwards, when the pictures were joined into words with a beginning and an end. So the practice videos were used to put that right, by rule and by measure, and that gave the gain above. Training the reader itself on four processor cores would take days for each attempt and could win a few points at most.
