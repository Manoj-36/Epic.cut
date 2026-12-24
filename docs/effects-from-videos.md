# Effects taken from how others explain their edits

How they are scored: before building, each item gets measurable traits (sizes as a share of the picture, colours, counts, order, times). The score is the share our own rendered pictures meet: sizes and places within 10%, times within 2 frames or 10%, colours within 10 of 255. All on our own footage.

## Titles, layouts of details, close-up and matched cut

| Item | Where | Score | What misses |
| --- | --- | --- | --- |
| Big title | Text, ready-made titles | 100 | nothing by the traits (12 of 12); words are the person’s own, so a very short line may stay narrower |
| Row of details | Effects, Split | 92 | 11 of 12: the steps from crop to crop are .029 of the width, not .025; labels are numbers, not words |
| Details on a curve | Effects, Split | 100 | nothing by the traits (11 of 11); while the row rises the arcs still start at the first crop, not at the last |
| Details to word | Text styles; the move is "Details first" | 100 | nothing by the traits (11 of 11); the dashed guide lines of the row are not there, and the word is a tenth wider than the row |
| Sign of squares | Effects, Split | 100 | nothing by the traits (10 of 10); the sign is our own drawing |
| Close-up | Edit bar on phones, Basic on the computer | 86 | 6 of 7 with full HD video, which is not sharp at 2.5 times; 7 of 7 with 4K video in a wide project (worked out from the sizes, not rendered) |
| Match the two shots | Transitions, at a cut | 80 | 4 of 5: it lines up one cut at a time, a quick run of short shots has to be cut by hand |

How it works
- `core/titles.ts`: the big title is four ordinary texts in one group. The line is set as large as .88 of the width or .26 of the height allows; a short one is spread a little so that it still fills the width. The labels come 1.15 s later.
- `engine/shaders.fxtext.ts`: three effects. Strength sets how many crops there are or how deep the arcs hang, Size the size, the two colours are settings. Everything is computed from the time, so a jump and an export show the same picture. One pass, one read of the picture for each pixel.
- `core/pieces.ts` `p-details`: a letter is a square of the picture until its turn, then the letter, at once.
- `core/framing.ts`: a close-up is a crop, a matched cut a move and a scale. Nothing is drawn anew, so both cost nothing on a phone and can be changed later by hand. `ui/stage/framing.ts` holds the entered values; the project is written only at Done, as one step to undo.
- Sharpness: pixels of the file for one of the project. Below .6 the bar says the close-up gets soft and how close stays sharp, below .35 that it will look blurred, and when not even 1.5 times stays sharp that the video is too small.
- "Find person" uses the face and body finder of tracking, in both pictures, and lays the largest over each other. It only proposes; dragging goes on from there.

Limits: a matched cut can uncover an edge of the next shot; the bar says so, and making it a little larger covers it. A close-up of a moving thing does not follow it; use Follow for that. The effects are drawn on the clip's own picture, so a clip that is cropped by the shape of the project loses the same part of the layout.

Tests: `tests/fxtext.test.ts`; `tests/e2e/scenarios/48-framing.mjs` (both tools with a finger at 360 px and with a mouse); `tests/e2e/fxtext.mjs` makes the pictures the measures were taken from.

Measured on the fast device only, from rendered pictures of 1000 by 728; the pace of Details to word comes from its formula. Not yet run: these effects on the low and iPhone devices, their cost, and a comparison of export with preview.
