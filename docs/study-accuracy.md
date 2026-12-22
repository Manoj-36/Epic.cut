# How well the study works

"Copy the edit of a video" finds the cuts, transitions, moves, words and colours of a finished video on the device. The code is `web/src/engine/study.ts` (walks through the file) and `web/src/engine/shots.ts` (makes sense of the frames). No outside model, no network.

## How it was measured

Two kinds of test video with known edits, never kept in the repo:

- **Made with ffmpeg.** 8 to 13 shots each from 14 photos (still, zooming, panning, drifting, shaking) and 7 real clips (hand-held faces, animated film, street, fireworks). Plain cuts and ffmpeg's own fades, dissolves, wipes, slides, circles and pixels; whips, punches and spins made in Python; 24, 25 and 30 frames a second; random colour grades, words, flashes, speed ramps, black bars, click tracks; H.264 at quality 24.
- **Made with Epic Cut.** Our exporter at 270 lines, 9 shots each, going through all 83 of our transitions, some with a filter.

The rules were tuned on 26 ffmpeg videos and 26 of our own. The numbers in the next table come from 26 further videos (16 and 10) that were made afterwards, seeds 21, 22 and 3. A plain cut counts when it is found within 2 frames. A gradual change counts when it is placed inside the change, give or take 2 frames.

## Cuts and transitions, held-out videos

| | ffmpeg set | Epic Cut set | Both |
| --- | --- | --- | --- |
| Plain cuts found | 97.2% of 72 | 100% of 23 | **97.9% of 95** |
| Reported plain cuts that are real | 98.7% | 100% | **99.0%** |
| Gradual changes found | 86.1% of 79 | 96.5% of 57 | **90.4% of 136** |
| All reported changes that are real | 89.6% | 97.5% | 92.3% |
| Right family (cut, mix, black, white, wipe, slide, whip, zoom, spin, digital, turn) | 88.4% | 80.8% | **85.6%** |
| Exactly the same transition | 84.8% | 48.7% | 71.8% |

"Exactly the same" is low for our own set because many of the 83 look alike in motion: a honeycomb or a checker is reported as the nearest wipe or as Mosaic. The template then uses that one.

The whole pipeline in the browser (decode, shrink, study) was run on 18 of these: all 69 plain cuts and 77 of 83 gradual changes, 8 false. It took 2 to 5 seconds for videos of 8 to 27 seconds, on a busy 4-core machine with no video chip. All 8 click tracks got the right tempo.

## Everything else

Measured on all 42 ffmpeg videos with the true shot edges given. 26 of them were used for tuning, so unlike the table above these are not held-out numbers, and new footage may do worse. Two rows need more care: the words rule was adjusted once after looking at the last 16 videos, and the filter threshold was picked from eight settings by comparing them on the same 36 Epic Cut videos reported here. A stricter setting left more plain videos alone (10 to 12 of 12) but named the filter right only 5 or 6 times of 24; the one in use sits between.

| | Result |
| --- | --- |
| Zoom over a shot | right direction 63 of 71, average error 0.02 |
| Pan over a shot | right direction 33 of 34, average error 0.01 of the frame |
| Camera shake | 28 of 28, 1 false |
| Flashes | 24 of 25, 2 false |
| Black bars | 7 of 7, none false |
| Words on the picture | 23 of 31 with start, end and height right, 10 false |
| Speed ramps | 14 of 38, 8 false |
| Filter (Epic Cut sets, 24 graded videos) | the very same of our 42 filters 9 times, the same group 13 times |
| No filter (12 plain videos) | left alone 7 times, 5 times given a look they did not have, at reduced strength |

## Known limits

- Two crops of the same picture joined by a slow change read as one moving shot.
- A slow change between two nearly black shots cannot be seen.
- Footage played at 4 times speed can look like a transition when the whole scene swings past.
- Speed ramps are only a guess: a person who starts to move looks the same as a clip that speeds up.
- Words must be light, still for about half a second, and stand on something darker. Dark letters and letters that never stop moving are missed. The words themselves are not read.
- Only the first 3 minutes of a long video are studied.

## The regression test

`web/tests/study.test.ts` draws its own small scenes in code and checks plain cuts to the frame, five kinds of gradual change by name and time, flashes, fast pans, zooms, shake, bars, words and looks. It runs in about 4 seconds with `npx vitest run`.

## Adding to the library

- **Effect:** add a body to `FX` in `web/src/engine/shaders.ts` that writes `res`, and a line `E(id, name, group, blur)` to `EFFECTS` in `web/src/core/catalog.ts`. It should show the plain picture when the amount is 0.
- **Transition:** add a body to `TRANS` and a line to `TRANSITIONS`. It must be exactly the first picture at 0 and the second at 1.
- **Filter:** add a line to `FILTERS`. It is only numbers, no shader.
- **Template:** add an entry to `web/src/ui/panels/fx/builtin.ts`.

`web/tests/catalog.test.ts` fails when a list and its shader do not match. The pickers show new entries by themselves. If a new transition looks like nothing in the list, teach `classify` in `shots.ts` about it, or it will be reported as its nearest neighbour.
