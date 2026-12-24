# Cut out

## The tool

One panel, **Cut out** (dock on phones, settings on computers). It opens on the points, with the main person or thing already kept.

| File in `web/src/ui/track` | Does |
| --- | --- |
| `points.ts` | the points: add, move, turn round, delete, frame, clear, undo, redo; no screen in it |
| `cutting.ts` | which clip is worked on, the questions to the worker, the run, finished parts, what typed edits use |
| `outline.ts` | an answer of the worker as a line along the edge and as a cover (dim, checker, black, white) |
| `CutStage.tsx` | the picture with dots, loupe, frame, zoom, keys |
| `cut.tsx`, `cut.css` | the panel: tools, strip of the clip, edges, moments to check |

How it goes:

- **Suggestion.** `suggest` answers with points or a frame, which become the first marks. It is no step to undo; Clear all takes it away.
- **Points.** Every change is a new list in `points.ts`. While the worker looks, only the last wish waits, so quick taps are all kept and only the last outline is drawn. The point is set where the finger leaves, so it can be aimed under the loupe. Undo and redo (also Ctrl+Z, Shift+Ctrl+Z) mean the points while they are being set, and lead to the picture they change.
- **The picture** is one still of the clip, drawn by the page, whole and without the clip's look. The project is not touched (`previewAs` in `store.ts`).
- **Later pictures.** The first picture that was marked (`marks[0]`) says what the thing is, all others only correct what was followed. With a finished cut-out, a tap on another picture changes what is kept there. "Fix from here" sends `keepBefore`, "Fix the whole clip" does not. Changing the first picture always means the whole clip.
- **The run.** Finished parts are shown in the preview without a change to the project. Editing goes on; a small sign with Stop stays on the preview when the panel is closed. At the end one step sets `cutout`, `matte` and `cutMarks`. Pieces that were split off meanwhile get the same outline. Points that were not finished wait until the page closes.
- **Edges** write `cutEdge`. **Behind it** is what it was before.
- **Quick, people only** is `cutout` without `matte`: the old fast finder.
- **Typed edits** ("remove the background") use the suggestion and the good tool, and fall back to the quick one, saying so.

Limits: one frame per picture. The moments to check are forgotten when the page closes. If a clip is made longer after the cut-out, cut it out again. Setting a point needs a finger or a mouse; a point that exists can be moved with the arrow keys. Not tried on a real iPhone. A Keep tap on a second thing beside the person (a stick in the hand) is asked for, but the model does not add it yet.

Tests: `tests/cutpoints.test.ts`; `31-cut-points` (a stand-in for the model, all about the tool), `29-cutout` (the real model), `96-reach/cutout`, `47-typed/background`.

## The engine

From points to an outline for every picture, and from that to a clean edge on the screen and in the export.

| File | Does |
| --- | --- |
| `web/src/ai/track/worker.ts`, last part | the questions `suggest`, `peek`, `cut`; which model size; order of the run; corrections |
| `web/src/ai/track/cut.ts` | `Cutter`: what points mean, following, the pictures in between, joining a correction with what was there |
| `web/src/ai/track/crop.ts`, `tidy.ts`, `flow.ts` | the window around the thing; which patches and holes are real; how a picture moved |
| `web/src/ai/track/chip.ts` | graphics chip or processor |
| `web/src/ai/track/far.ts`, `sideworker.ts` | the model in two workers of its own, one that sees, one that works out |
| `web/src/ai/track/reader.ts` (`Close`) | reads any part of any picture straight from the video, forwards or backwards |
| `web/src/engine/matte.ts` | the outline file |
| `web/src/engine/cutedge.ts`, `compositor.ts` (`outline`, `edge`) | the edge, on the graphics chip |

**A run.**

1. The first mark is looked at on the whole picture, then close up. The frame found first tells the close look that the whole person is meant and not only the shirt.
2. From there it goes forwards to the end and backwards to the beginning. The model looks at 7 to 60 pictures a second, by how fast the device is, and remembers them (`SLOW` in `worker.ts`, `ease` in `run`). Where more than a sixth of a second lies between two looks, or a lot changed, pictures between are looked at as well; those are found from memory but not remembered.
3. Every other picture gets its outline from both neighbours, carried along the movement of the picture itself (`flow.ts`). Near pictures are found in one go, those more than six away step by step (`trail`). Where the carried outline and the model differ by more than `doubt` in one small patch (`apart`, so that a lost arm counts although it is a small part of the whole), the pictures in the middle are looked at as well. The same happens where the outlines carried from both sides do not meet in the middle (`meet`): a foot that swings quickly can be right in both looks and still be lost on the way. Quick processors do that for up to 62 pictures a second, others for 31; what is left lies between two outlines, which the compositor moves towards each other. A thing that is lost in its window is searched in the whole picture at once.
4. A later mark corrects the outline that was followed up to it. A point to keep that finds something small apart from the thing (a stick) starts a second thing, followed on its own and joined to the outline. From a correction it goes on to the next mark and back to the one before; there both ways are joined where they agree best, blended over six pictures. With `keepBefore` only the stretch around one mark is done again.
5. Clean-up: patches far from the thing go, unless they were tapped or were there a moment ago. Holes stay open unless they are tiny or the model nearly took them for inside. Small trembling is taken out against the outline that came along with the movement, so nothing trails.
6. `weak` are moments with low certainty or a sudden change; `gone` counts pictures in which the thing was not seen.

**Side by side.** With four processors or more the model runs in two workers beside the one that reads the video: one sees (encoder; two of them on computers with six processors or more), one works out (memory, decoder). While one stretch is worked out, the next is read and its pictures are already being seen (`ahead` in `cut.ts`), with the present window as the guess; if the window has to move, that picture is seen again. The answers are the same as one after the other. If a helper cannot start or stops (`name === 'Helper'`), the run is done again in one worker. The graphics chip does not use this.

**Coming and going.** While the thing touches the picture's rim, is gone, or moves far (`restless` in `run`), all of the pictures between two looks is kept and not only the window with a rim. If a picture between shows the thing cut off by its window, it is looked at once more with a window that fits. Without that a person who came back into a fast swinging picture lost the upper half for a moment.

The pictures between two looks change nothing that comes later, so with helpers they are worked out while the next look goes on, one stretch at a time. Pictures that were kept for a stretch give their memory back as soon as it is done (`done` of a `View`).

**Tried for speed, 23 December, and left out.** On twelve seconds of the hard clip, outline within 3 pixels at the checked moments: 7 looks a second 92.2; two or three with the rest carried 83.9 to 89.6; looks between them with the small decoder only, led by the carried outline, 88.7 to 93.6, but on the stretch with arms stretched out 4 points less than full looks. Fewer looks need a better way of carrying outlines first: ground that was hidden behind the thing leaves a trail.

**Quality, 24 December.** Outline within 3 pixels at nine hand-checked moments of the hard clip, both from the same starting frames: main before, and this version with helpers. All nine: 90.0 before and 90.0 now.

| moment, s | 0 | 4 | 8 | 12 | 24 | 26 | 28 | 30 | 32 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| before | 84.7 | 93.6 | 99.7 | 90.9 | 94.9 | 95.4 | 88.4 | 93.5 | 68.8 |
| now | 84.9 | 94.6 | 98.3 | 85.6 | 94.9 | 95.4 | 88.3 | 93.6 | 74.4 |

**The moment at 12 s is still 5 points below, and is not solved.** One of the looks beside it (0.03 s earlier) takes in ground between the legs and beside a quickly moving calf. When the model looks at the very picture it scores 94.2. It depends on which pictures are looked at: with the same settings and other starting frames 12 s scored 90.4 and 90.4, with one worker 94.4.

Tried for it on 24 December and left out:

- Seven earlier pictures in mind and not four: 91.2 at 12 s, all nine 90.6. But the look had only landed on that picture; from two other starting frames 12 s fell from 90.4 to 84.4 and 85.5. It costs about 13% more work.
- Outlines blended by how certain the model was of each cell: 12 s 87.8, but 28 s 86.8 and 32 s 73.6.
- Both neighbours outvote a look: nearly nothing qualifies, because such ground has just come out from behind the leg.
- Unsure cells decided by colour: 2 to 19 points worse. A tighter window, a second pass, another threshold: no gain.
- Looking also at the middle of every gap of three pictures or more, with the blending above: 0 to 12.4 s 93.5 and not 90.9 (0 s 91.5, 12 s 89.6), for 165 looks and not 117. This is the only one that helped by more than luck; 24 to 32.4 s was not run. The outlines on both sides of the 12 s gap agree with each other, so no measure of doubt tried here asks for that look by itself.

Against an outline for which every picture was looked at (0 to 4.7 s, 71 pictures) the mean is 94.5 before and 96.6 now, the worst twentieth 88.8 and 91.5. That outline was made by the new code, which favours it a little.

**The first outline.** The model is loaded while the person finder still looks. A frame no longer costs a look at the whole picture first.

**Size and chip.** The worker chooses: 768, or 1024 on computers whose graphics chip is quick, or 512 where a processor would need more than about four minutes. With WebGPU one picture is cut on both chips, once per device. The graphics chip is used if the outlines agree to 93% and it is a fifth faster. Its answer is kept in the cache `epic-cutout-chip`; an error later goes back to the processor and does the work again. A graphics chip that the processor only imitates does not count.

**The file ("ECM2").** For each picture its time, a rectangle in pixels that moves with the thing, and a grid of cells in 16 steps, each picture packed on its own with an arithmetic coder (about 100 lines, no library). Any moment opens at once, and only four pictures are ever unpacked. The older "ECM1" files still open.

**The edge.** An outline is only one or two hundred cells across. `cutedge.ts` lays it onto the edge in the real picture: pixels of like colour decide together on which side they are, first at three times the outline's size, then at full size in a narrow band. Where thing and ground differ clearly, a pixel's colour also says how much of each is in it (hair, blur). Then the ground's colour is taken out of the edge (`clean`). `soft` and `grow` come last. Flat areas cost one look at the outline. While a weak device plays, the steps run at a lower size; paused and exported pictures get all of it. The quick people finder goes through the same steps.

**Files of the models.** 57 MB for all sizes, not in git; a device fetches 21 to 25 MB on first use.

```
cd web && node tools/cutout-pack.mjs --from=/path/to/epic-cut-models/cutout/v2
```

checks them against `public/models/cutout/manifest.json` (`--note` writes that anew). Without them the tool says that it could not be loaded.

**Measured** on the build computer (one thread of a shared processor, software graphics). `tests/track/figure.mjs` draws a figure whose arms swing and stretch out before filmed gravel, so the true outline is known.

| | overlap | mean distance of the edge |
| --- | --- | --- |
@FIGURES@

@COSTS@

**Tests.** `npx vitest run tests/matte.test.ts tests/cutting.test.ts`; `tests/e2e/run.mjs '^32-cutline'`: `drawn` (edges and export, no model), `plays` (cost), `figure` (the whole way against the true outline), `corrects`. `EPIC_SIZE=512` picks a size, `EPIC_GPU=1` gives Chrome a graphics chip in software, good for checking answers only.

**Limits**
- Never run on a real phone or a real graphics chip. WebGPU was only checked for the right answer.
- On the processor it is slow: see the table. The app's page is not isolated, so the runtime gets one thread.
- Gaps narrower than one or two cells can keep a rim of ground, and dark ground right beside dark clothes can leave small burrs.
- A correction that adds a second thing keeps it apart only within the same run. Corrected again later, it is part of the whole and thin things may get lost sooner.

## Models
Which models cut a person or thing out of a clip, how they were chosen, and how to change them. Files: `/mnt/project-files/epic-cut-models/cutout/v2` (README and checksums there; models are not in the repo).

### The choice
EdgeTAM, Meta's small relative of Segment Anything 2 (Apache 2.0), at 768 on phones and at 1024 on computers and strong phones, always inside a window that moves with the object. 512 is the way out for slow devices without WebGPU. The 10 MB image part is the same file for all three sizes.

What made the difference was how many pixels the object gets, not how big the network is: the window alone took the share of the outline within 3 pixels from 86% to 91% (512), more pixels then to 96% (768) and 97% (1024). SAM 2.1 tiny and base+ at 512 stayed below EdgeTAM at 768; SAM 2.1 tiny at 768 equals EdgeTAM at 1024, but is twice the download; base+ at 768 filled the first picture badly from a frame alone.

| Set-up | MB | Hard clip: J | F | Ft | holes / blobs / lost limbs / extra bits | DAVIS: J | F | Ft | ms per picture, 1 / 4 threads |
|---|---|---|---|---|---|---|---|---|---|
| EdgeTAM 512, whole picture (before) | 21 | .953 | .977 | .864 | 0 / 0 / 5 / 6 | .760 | .847 | .627 | 520 / 300 |
| EdgeTAM 512, window | 21 | .965 | .984 | .911 | 0 / 0 / 2 / 3 | .773 | .871 | .674 | 520 / 300 |
| **EdgeTAM 768, window ("phone")** | 22 | .976 | .993 | .959 | 0 / 0 / 0 / 2 | .800 | .899 | .770 | 1190 / 600 |
| **EdgeTAM 1024, window ("strong")** | 24 | .981 | .996 | .968 | 1 / 0 / 1 / 1 | .817 | .915 | .806 | 2550 / 1390 |
| SAM 2.1 tiny 512, window | 43 | .970 | .988 | .936 | 0 / 0 / 1 / 3 | not run | | | 1560 / 1030 |
| SAM 2.1 tiny 768, window | 43 | .980 | .995 | .968 | 0 / 0 / 1 / 1 | .824 | .926 | .813 | not timed alone |
| SAM 2.1 base+ 512, window | about 85 | .969 | .987 | .942 | 0 / 0 / 0 / 2 | not run | | | not timed alone |
| SAM 2.1 base+ 768, window | about 85 | .962 | .969 | .906 | 13 / 0 / 14 / 1 (nearly all in the first picture) | not run | | | not timed alone |
| EdgeTAM 768, window, with 4 instead of 7 pictures of memory | 22 | .973 | .994 | .953 | 0 / 0 / 1 / 1 | .799 | .902 | .768 | less |

The EdgeTAM rows in the hard clip at 768 and 1024 are the shrunk files; before shrinking they scored .956 and .969. SAM sizes are for 8-bit weights; base+ was not exported, its size is worked out from its 81 million weights.

J = overlap, F = boundary score as DAVIS defines it, Ft = the same with a tolerance of 0.2% of the picture's diagonal (3 pixels at 720 x 1280). "Hard clip" = a private hand-held portrait clip, 98 pictures at 3 a second, box in the first picture, 11 outlines made with SAM 2.1 large at 1024 in a tight window and checked by eye (so SAM-like outlines may be favoured a little). DAVIS 2017 = 8 clips at full resolution, 16 pictures each, every second or third one, box in the first; for measuring only, never shipped. Speed = best of five on a shared computer with other jobs running, native ONNX Runtime, so rough. **No phone and no real WebGPU was available: speed there is unknown.**

### The window
`Window` in `web/src/ai/track/lib/cutout.js`. It stands still and jumps only when the object comes near its edge or gets much smaller; following in every picture was measured worse. The memory needs no change when it jumps. An object cut off by the picture's border keeps the length it had, shrinking 3% a picture, or else the window collapses onto a head at the border and the person is lost on coming back. When nothing is found, the whole picture is searched.

### The loop
`Cutout.see` once per picture, `tap` for marks (decoder only), `next` for pictures without marks, `keep` after both. `Thing` holds the memory of one object. 4 earlier pictures are as good as 7 and cheaper. A thing that hangs apart (stick, bag) is followed as a second `Thing` and joined by the larger score: one tap takes the whole stick, and it is found again after being hidden; as part of the person it is lost after a few pictures.

### Edges
The scores through a sigmoid give a clean soft edge. Tried and left out: a colour-guided filter (no gain in position, haze at the feet), ViTMatte small (Apache 2.0, 26 million weights; removes the last light fringe, but took several times as long as everything else per picture).

### Checking and rebuilding
```
python web/tools/cutout/export.py edge 768 OUT        # needs torch, transformers, onnx, onnxslim, onnxruntime
python web/tools/cutout/shrink.py OUT SMALL eight,encoder=half
python web/tools/cutout/f16.py OUT/encoder.onnx encoder-f16.onnx
python web/tools/cutout/expect.py SMALL expected.json
node web/tools/cutout/check.mjs SMALL expected.json 1  # the browser's loop in Node
CHROME=... node web/tools/cutout/check-page.mjs SMALL expected.json   # the same on WebGPU
```
`parts.py` splits the model; it was compared with the `transformers` original: the same answers to 5 decimals for EdgeTAM. The four pieces at 512 gave the same answers on WebGPU (software graphics, correctness only) as on WASM. `encoder-f16.onnx` was only checked on the processor (largest difference 0.02 of a range of 2.7), because software graphics lack 16-bit sums; use it only where the adapter has `shader-f16`, and compare one picture with `encoder.onnx` first.

### Limits
- One tap often takes a part (the shirt); a second tap or a frame gives the whole person.
- Gaps narrower than about 1/190 of the window (768) can close for a moment.
- Outlines of thin, fast things (stick, fingers) come and go.
