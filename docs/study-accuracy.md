# How well the study works

How it is built: [template-from-video.md](template-from-video.md). Measured on 22 December 2026.

## How it was measured

Test videos with known edits, never kept in the repo. Two makers, so that the study cannot only be good at our own style:

- **Our exporter:** recipes for quick cuts, beats, split screens, growing pictures on top, looks, moves and all transitions, exported by the app in headless Chrome.
- **A separate program** (`tests/study/other.py`) that shares no code with the app.

Both then go through ffmpeg: 540 or 720 wide, 1 to 3 Mbit or crf 25 to 26, 24 to 60 frames a second, 6 to 20 seconds. The clips are real footage and photos.

| Set | Videos | Use |
| --- | --- | --- |
| Tuning | 32 | rules were adjusted on these |
| Seen | 42 + 27 | were held out at first. Their first scores showed the weak spots below, which were then fixed, so they no longer count as held out |
| **New** | 28 | made after the last change to the rules, scored once |

A cut counts when it is within 2 frames. A layer counts when its place, size and time fit. The scorer is `tests/study/score.mjs`.

## Results

| Found | Tuning, 32 videos | **New, 28 videos** | New, in Chrome |
| --- | --- | --- | --- |
| Cuts | 99.5% of 208 | 98.1% of 207 | 98.1% of 207 |
| Cuts between shots under 0.3 s | 96.9% of 161 | 95.5% of 157 | 94.9% of 157 |
| Transitions | 92.2% of 51 | 95.1% of 41 | 95.1% of 41 |
| Split screen panels | 90.2% of 51 | 83.8% of 68 | 82.4% of 68 |
| Pictures on top | 96.5% of 85 | 85.4% of 82 | 84.1% of 82 |
| Printed dots | 90.0% of 10, 1 wrong | 69.2% of 13, 4 wrong | 76.9% of 13, 4 wrong |
| Two-tone colours | 83.3% of 12, 1 wrong | 87.5% of 8, 2 wrong | 87.5% of 8, 2 wrong |
| Blur | 81.8% of 11, 5 wrong | 71.4% of 14, 3 wrong | 71.4% of 14, 9 wrong |
| Black and white | 100.0% of 2, 3 wrong | 100.0% of 5, 1 wrong | 100.0% of 5, 1 wrong |
| Fades from and to black | 100.0% of 18, 1 wrong | 81.8% of 22, 0 wrong | 81.8% of 22, 0 wrong |
| Speed changes | 0.0% of 1, 0 wrong | none in the set, 3 wrong | none in the set, 3 wrong |
| Frozen pictures | 66.7% of 3, 0 wrong | none in the set, 1 wrong | none in the set, 1 wrong |

| | Tuning | **New** | New, in Chrome |
| --- | --- | --- | --- |
| Reported cuts and transitions that are real | 98.8% of 415 | 94.9% of 413 | 95.8% of 408 |
| Right kind of transition | 83.0% of 47 | 87.2% of 39 | 84.6% of 39 |
| Exactly the same transition | 59.6% of 47 | 79.5% of 39 | 79.5% of 39 |
| Reported layers that are real | 92.1% of 139 | 88.8% of 143 | 89.3% of 140 |
| Error of a cut in time (middle), ms | 2 | 2 | 2 |
| Error of a layer edge (middle), % of the picture | 0.35 | 0.26 | 0.24 |
| Error of the corner rounding (0 to 1) | 0.071 | 0.041 | 0.042 |

The first two columns read the frames with ffmpeg and run our code in Node. The last one is the whole path in the app: Chrome's decoder, canvas and worker.

The first score of the 42 videos, before the fixes: pictures on top 74.7%, reported layers that are real 78.7%, quick cuts 92.5%. Of the 27: panels 74.6%, pictures on top 78.8%, layers that are real 68.2%.

## What this means

- **Good:** cuts, quick cuts, that there is a transition, and when. Layers that are found sit within half a percent of the right place.
- **Fairly good:** split screens, pictures on top, fades and two-tone colours: about 5 of 6 are found, and about 1 in 10 reported layers is not real.
- **Fair:** the exact transition. Many of our transitions look alike in motion, so the nearest is taken, and the app says when it was not close.
- **Weak:** blur (soft footage is taken for a blur effect and the other way round), printed dots with a picture on top, and speed changes. A clip that slows down by itself looks the same as a speed ramp. The numbers for zoom, pan, shake, beat and freeze rest on fewer than 10 cases each.

## A real reel

A 22.5 second reel at 720 × 1280 and 60 frames a second, supplied for testing, was compared by eye with what the app writes down. It is not in the repo. The rules were improved while looking at it, so this is no held-out result.

- **Found:** black start, four strips and two halves building up, a tinted picture growing from the middle, seven quick shots rushing in, all later cuts, the flash cut, the light leak, a two-tone dotted background with its two colours, seven rounded pictures growing from 33% to 91% of the width, the fade to black.
- **Close, not the same:** a red film burn became a flash. The shape and colour of the leak are ours. A camera turn in one shot is copied as a pan.
- **Missed:** a faint patch of dots over part of the sky in one shot.
- **Words** are the job of the text reader and are not judged here.

## Speed

Study of that reel (1,350 frames, 22.5 seconds), headless Chrome without a graphics chip, on 4 cores with some other work running (load 6 to 9):

| | Time | Against real time | Processor time |
| --- | --- | --- | --- |
| Computer profile, as it is now | 20.3 s | 1.1 times faster | 16.5 s |
| Computer profile, with a Rust kernel | 17.0 s | 1.3 times faster | 16.7 s |
| `low` profile (slowed down 4 times), with the Rust kernel | 23.7 and 26.3 s | 0.9 times | 32.1 and 35.8 s |
| `low` profile, without the kernel | 25.9 s | 0.9 times | 34.6 s |

So the `low` profile came close to real time and was **not** faster. With the machine fully loaded (load 25) everything took 2 to 3 times as long. It has not been tried on a real phone. A phone decodes video in hardware, which this machine does in software. Videos with 30 frames a second have half as much to decode.

The two heaviest calculations were also tried in Rust. Alone, best of 5:

| | TypeScript | Rust, WebAssembly |
| --- | --- | --- |
| Motion between two frames | 0.92 ms | 0.29 ms |
| The same with a wide search | 4.4 ms | 3.3 ms |
| Straight seams in a larger look | about 10 ms | about 2 ms |
| Download | 0 | 9.1 kB, 4.4 kB packed |

The results were identical. Over a whole study the gain is lost in the noise, because decoding and drawing the frames take most of the time. So the Rust part was taken out again.

## Known limits

- Two crops of the same picture joined by a slow change read as one moving shot.
- A slow change between two nearly black shots cannot be seen.
- A clip that has a cut of its own gets two places.
- Rarer transitions made of tiles, folds or patterns are read as the nearest slide, whip or zoom.
- Pictures on top of printed dots, or partly under big words, can be missed or get the wrong size.
- Only the first 3 minutes of a long video are studied.

## The regression tests

`web/tests/study.test.ts`, `layers.test.ts` and `template.test.ts` draw their own small scenes and run with `npx vitest run`. `node tests/e2e/run.mjs '^85-template'` goes through the whole flow in a browser.

## Adding to the library

- **Effect:** add a body to `FX` in `web/src/engine/shaders.ts` that writes `res`, and a line `E(id, name, group, blur)` to `EFFECTS` in `web/src/core/catalog.ts`. It should show the plain picture when the amount is 0.
- **Transition:** add a body to `TRANS` and a line to `TRANSITIONS`. It must be exactly the first picture at 0 and the second at 1.
- **Filter:** add a line to `FILTERS`. It is only numbers, no shader.
- **Template:** add an entry to `web/src/ui/panels/fx/builtin.ts`.

`web/tests/catalog.test.ts` fails when a list and its shader do not match. The pickers show new entries by themselves. If a new transition looks like nothing in the list, teach `classify` in `shots.ts` about it, or it will be reported as its nearest neighbour.
