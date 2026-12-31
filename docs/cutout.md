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
| `web/src/ai/track/reader.ts` (`Close`) | reads any part of any picture straight from the video, forwards or backwards |
| `web/src/engine/matte.ts` | the outline file |
| `web/src/engine/cutedge.ts`, `compositor.ts` (`outline`, `edge`) | the edge, on the graphics chip |

**A run.**

1. The first mark is looked at on the whole picture, then close up. The frame found first tells the close look that the whole person is meant and not only the shirt.
2. From there it goes forwards to the end and backwards to the beginning. The model looks at 7 to 60 pictures a second, by how fast the device is: fewer where all is calm, more where much changes. Where a lot changed between two looks, every second picture between them is looked at afterwards.
3. Every other picture gets its outline from both neighbours, carried along the movement of the picture itself (`flow.ts`: small patches near the edge are looked up in the neighbour). So an arm moves and does not fade from one place to the next. Quick processors do that for up to 62 pictures a second, others for 31; what is left lies between two outlines, which the compositor moves towards each other.
4. A later mark corrects the outline that was followed up to it. A point to keep that finds something small apart from the thing (a stick) starts a second thing, followed on its own and joined to the outline. From a correction it goes on to the next mark and back to the one before; there both ways are joined where they agree best, blended over six pictures. With `keepBefore` only the stretch around one mark is done again.
5. Clean-up: patches far from the thing go, unless they were tapped or were there a moment ago. Holes stay open unless they are tiny or the model nearly took them for inside. Small trembling is taken out against the outline that came along with the movement, so nothing trails.
6. `weak` are moments with low certainty or a sudden change; `gone` counts pictures in which the thing was not seen.

**Size and chip.** The worker chooses: 768, or 1024 on computers whose graphics chip is quick, or 512 where a processor would need more than about four minutes. With WebGPU one picture is cut on both chips, once per device. The graphics chip is used if the outlines agree to 93% and it is a fifth faster. Its answer is kept in the cache `epic-cutout-chip`; an error later goes back to the processor and does the work again. A graphics chip that the processor only imitates does not count.

**The file ("ECM2").** For each picture its time, a rectangle in pixels that moves with the thing, and a grid of cells in 16 steps, each picture packed on its own with an arithmetic coder (about 100 lines, no library). Any moment opens at once, and only four pictures are ever unpacked. The older "ECM1" files still open.

**The edge.** An outline is only one or two hundred cells across. `cutedge.ts` lays it onto the edge in the real picture: pixels of like colour decide together on which side they are, first at three times the outline's size, then at full size in a narrow band. Where thing and ground differ clearly, a pixel's colour also says how much of each is in it (hair, blur). Then the ground's colour is taken out of the edge (`clean`). `soft` and `grow` come last. Flat areas cost one look at the outline. While a weak device plays, the steps run at a lower size; paused and exported pictures get all of it. The quick people finder goes through the same steps.

**Files of the models.** 39 MB for all sizes, not in git. They travel packed (`tools/pack-models.py`, put together again by `web/src/ai/pack.ts`): each weight is a whole number of steps, one step for each channel, and a layer gets finer steps the more it matters (`tools/pack-feel.py`), all of it zipped. A phone fetches 15.6 MB for the outline and 4.7 MB for the shape of a person instead of 21 and 6.4. The runtimes are zipped when the app is built (`zipped` in `vite.config.ts`): 3.8 MB instead of 14.8, and 7.1 instead of 28.7 for a graphics chip. The files are called .bin and not .gz, because some servers unzip a .gz on their own and its size is then not what the list says.

```
cd web && node tools/cutout-pack.mjs --from=/path/to/epic-cut-models/cutout/v3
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
- On the processor it is slow, even with the program of its own (below).
- The graphics chip of an iPhone was never measured.
- Gaps narrower than one or two cells can keep a rim of ground, and dark ground right beside dark clothes can leave small burrs.
- A correction that adds a second thing keeps it apart only within the same run. Corrected again later, it is part of the whole and thin things may get lost sooner.

### On a processor (Dec 25)
Phones without a usable graphics chip do all of it on the processor, and there most of the time goes into four networks: looking at a picture, remembering, drawing the outline, and keeping. `src/ai/track/net/` works all of them out with a small program of its own (`net.c`, built by `net/build.sh` into `program.ts`; reads the same model files). The general runtime is not even loaded then; it is only the way out where the small program fails. The three heavy ones are written out in `net.ts`, the small one that draws the outline runs step by step in `graph.ts`. The numbers are the same to 3 or more decimals (`tests/cutnet.test.ts`), and time is saved by

- multiplying and adding in one step where the browser can (relaxed SIMD: the build holds the program twice, and `program()` picks): 1.4 times as fast in the plain sums;
- keeping a few pixels close by while they go through several steps, and rounding (gelu) four numbers at a time, with a short sum of powers instead of a division and an exponential;
- joining steps that are only additions and multiplications in a row;
- leaving out shares of memory below a ten-thousandth, and the 94% of the wide layer that are zero.

Where there are three cores or more, a second worker (`net/half.worker.ts`) takes half of the remembering. As soon as the thing is found in a picture it looks at the next one, at the place where the thing will be, while the first worker tidies this one, learns it and carries it over to the pictures between. A place that turns out wrong is looked at again (1 in 10). Before Dec 26 it guessed the place one picture earlier, and 4 in 10 were wrong: 20 to 28% slower with the same outline (10 second clip from three starting points: 93.9 before, 93.6 now, single runs 93.4 to 94.7; 31 checked moments).

**The shape of a person** (`net/body.ts`, `net/figure.ts`). The small body tracker also draws a rough outline of whoever stands in its square, 256 by 256. It takes 55 ms and 37 MB, worked out by the same `net.c` (equal to the general runtime, `tests/figure.test.ts`). It is used when the marked thing is a whole person (both outlines alike to 80%) and no point took anything away. One or two small workers do this beside the rest. The shape alone is only 92 to 93% right: it misses pale shoes on pale ground and takes a bag in the hand along. So it never replaces the outline, it helps in three ways:

- **Where the next picture's window goes.** The shape tells it long before the picture in front is done, so two pictures are planned ahead (`plan` in `cut.ts`), and the second worker does not wait. How many pictures must have been remembered before a look begins goes with it (`after`); `hurry` lets the oldest one pass when it is needed now.
- **What got lost at a look.** Where the shape shows a hand or a foot that was there a moment ago and that the look lacks, the look is asked once more with a point on it (`lacks`, `surer`). Parts that were not there before are left alone: that was the bag, or the ground between two feet.
- **Between two looks,** where what comes from both sides is less than 92% alike (`AGREE`). Only differences thicker than an edge count (`apart`), and it adds more than it takes away.

**Sixty pictures a second.** Only every second picture had an outline of its own, and the mean of two neighbours is wrong in a jump or when the camera shakes. Now the others get one too, from their two neighbours, where these are less than 90% alike; elsewhere they are left out of the file (`Cutter.left`), and after a calm look they are not even kept.

**Only where the person can be (Dec 31).** The shape of a person is known before the look at a picture begins, so most of the background is left out:

- **The look** (`Part` in `net.ts`, `part` in `cut.ts`) goes only through the part of the picture around the person, in steps of 32 pixels; the maps around it are those of plain grey. On the 10 second clip that part is about half. Where the outline reaches the rim of the part the whole picture is looked at once more (`cutOff`).
- **Remembering and learning** (`net/few.ts`) work out every place within two cells of the shape, and one in nine of the others; the eight around it change as that one did, and in what others take from it, it counts for all nine. What an earlier picture says about windows where the person was not is left out of memory. An outline found outside of there is worked out once more in full (`astray`).
- **Learning** is done by the second worker while the first goes on. In a calm stretch the next look does not wait for it.
- The first five looks always come close together, so that the speed of the moment does not change which pictures are looked at.

| 10 s clip, 31 checked moments, build computer, processor only, iPhone profile | Seconds | Score |
|---|---|---|
| Before | 63.6, 63.8 | 93.6, 94.6 |
| Now | 50.3, 54.0, 55.1 | 93.8, 94.2, 94.5 |

With the same looks and one worker (no luck in it) the score went from 92.7 to 93.0.

How often it looks: about 4 times a second at a person who moves calmly, up to 12 times a second where two looks differ a lot (`torn`).

| Build computer, processor only, iPhone profile | On the page before | Now |
|---|---|---|
| 5 quick seconds of a clip with 60 pictures a second, in turns | 78.9, 81.7 s | 71.2, 65.4 s |
| The same clip, 10 s, 31 checked moments | 93.7 | 94.0 |
| The jump in it, worst moment | 82.9 | 87.2 |
| Hiking clip, first and second 8 s, overlap | 96.8, 91.8 | 95.7, 93.3 |
| Exact outlines of every picture (three clips of a public test set, measuring only): somebody jumping, dancing, breakdancing; overlap / edge | 93.1/91.9, 84.4/73.9, 86.6/77.4 | 93.5/92.6, 86.7/77.1, 87.2/77.7 |

Single runs differ by up to 1 point, because how far a look is ahead depends on the computer's speed at that moment.

A note (`epic.cut.two`) keeps a phone from starting a second worker again after its browser closed the page in the middle.

Somebody who leaves the picture and comes back is found a few pictures late; `Cutter.returns` then goes back from there to the first picture that shows them. Empty pictures are not kept in mind any more.

| Same 3.2 s of the hiking clip, iPhone profile, build computer, processor only | Seconds | Milliseconds a look |
|---|---|---|
| Before (768) | 177 | 5700 |
| 512 | 73 | 2420 |
| 512, program of its own, two workers | 42 (38 to 45 in turns with the row above, which then took 65 to 67) | 1100 |

Quality on the whole hiking clip (32 s) against 11 outlines checked by hand, overlap and share of the edge within 3 pixels: 768 before 96.7 and 93.7; 512 with one worker 95.9 and 92.1; 512 with two workers 95.4 and 90.6. Against the outline of the 768 run in 315 pictures all 512 ways are alike: 94.1 to 94.4.

## Models
Which models cut a person or thing out of a clip, how they were chosen, and how to change them. Files: `/mnt/project-files/epic-cut-models/cutout/v2`, packed in `v3` (README and checksums there; models are not in the repo).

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


**A faster way that was not faster, 25 December.** Branch `cutfast` keeps the next look ready beside the current one. On a quiet machine, five seconds of the hard clip (299 pictures): as it is now 30 looks of 2.9 s, 101 and 107 s all in; `cutfast` 51 looks of 1.9 s, 110 s all in, with the same average outline (90.0 and 90.0). It looks more often and gains no time, so it was not taken over. What counts is the time of one look, and that is a matter of the graphics chip: on a real phone it is unknown until somebody measures it there.
