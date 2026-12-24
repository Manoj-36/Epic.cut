# Effects from creators' videos

Three videos in which creators explain their edits were studied frame by frame. Only the technique was taken: no picture, face, name or sound of them is in this project. For every effect 8 to 12 traits were written down before it was built (sizes as shares of the picture, colours, seconds, curve, direction, sharpness). The score is the share of the traits our own rendered frames meet: sizes and places within 10%, times within 2 pictures or 10%, colours within 10 of 255.

## The whole picture (engine/shaders.lens.ts)

| Technique in the videos | Ours (id) | Group | Traits | Score |
|---|---|---|---|---|
| Low shutter in motion | Open shutter (`openshutter`) | Motion | 10 of 10 | 100% |
| Low shutter, dragged | Shutter drag (`dragshutter`) | Motion | 10 of 10 | 100% |
| Inverted, in colour | Tinted negative (`tintneg`) | Art | 10 of 10 | 100% |
| Inverted, grey | Grey negative (`filmneg`) | Art | 10 of 10 | 100% |
| Lens distortion | Melting side (`sidemelt`) | Lens | 9 of 10 | 90% |
| Directional blur | One-way blur (`upsmear`) | Lens | 10 of 10 | 100% |
| Silhouette shot | Backlit figure (`backlit`) | Light | 10 of 10 | 100% |
| Mask overlay | Colour band (`colourband`) | Art | 11 of 11 | 100% |
| Black and white glow | White bloom (`whitebloom`) | Light | 10 of 10 | 100% |
| Red duotone | Bold ink (`boldink`) | Art | 11 of 11 | 100% |
| Macro push in | Close-up dash (`macrodash`) | Motion | 10 of 11 | 91% |

What was measured, and what misses:

- **Open shutter** averages the clip's own last eight pictures, 0.04 s apart (0.28 s; the length can be set), and only where something moved. Moving edges keep 26% of their strength, the still ground 106%, its colour is 2 of 255 off. On a photo or an adjustment over everything there is no past, so it smears sideways instead.
- **Shutter drag**: edges across the smear keep 19%, along it 40%, mean colour unchanged, there within two pictures.
- **Tinted negative**: brightness 46, 76 and 105 become 168,205,208 / 58,142,157 / 20,115,136 (wanted 170,201,207 / 49,146,164 / 20,115,136). **Grey negative**: within 3 at all five points.
- **Melting side**: the border lies at 0.56, the sharp side is untouched, the change takes 2 pictures. Missing: the melted side keeps 21 to 22% of the sharp side's edge strength (wanted 20 or less, the video has 13).
- **One-way blur**: quiet ground stays within 2 to 4 of 255, the inside keeps 88 to 95% of its detail, lower edges over plain ground keep 90 to 97% and the upper ones 14 to 36%. On a crowded picture small bright spots above dark things are dimmed as well.
- **Backlit figure**, on the drawn figure with its outline: figure 18,19,25 and flat, light 153,0,16, half as bright at 0.51 of its unit, gone at 0.62, 12,16,20 outside. In an upright picture the light is smaller, so that it fits the width. Without an outline dark things become the figure, which needs a picture with a plain, light ground.
- **Colour band**: from 0.335 to 0.63 of the height, slid in after 4 pictures of 24, the rest dark for 3 pictures and back.
- **White bloom**: 46% near white, 30% near black, 24% between, white 254,252,254, black 9,6,12.
- **Bold ink**: two grey pictures, three of its negative, then it stands. Colours 6,2,8 / 134,38,36 / 232,201,203. Pale warm grounds stay grey (spread 5 of 255), fine light strokes lie over the dark parts.
- **Close-up dash**: 13% closer in half a second, then 4.2 times within 5 pictures of 30, 3.2 times one picture earlier, sharp on landing, creeping on after that. Missing: the blurred strips at the top and the bottom, which belong to that video's own frame.

Cost on a weak device at 1280 by 720, milliseconds of processor time in the preview / in full (tests/e2e/cost.mjs, on a busy machine; the rule is at most 640 / 1100): dragshutter 654/2008, openshutter 459/448 (as on a photo; on a video it reads 18 times instead of 6), upsmear 389/655, sidemelt 345/938, backlit 595/714, whitebloom 423/454, boldink 268/406, macrodash 388/343. Shutter drag is over the rule in full: with fewer steps the smear showed ribs or grain.

Notes for building on it: `PASTS` in core/wear.ts names effects that read the clip's own earlier pictures (kept small, eight of them, taken at fixed moments so that playing, jumping and exporting agree). `LIKES_CUT` names effects that work on any picture but use a person's outline where the clip has one. Positions are shares of the clip's own picture, not of the canvas.

Tests: tests/lens.test.ts, tests/e2e/scenarios/37-lens.mjs, contact sheet with tests/e2e/lens.mjs, raw frames for measuring with tests/e2e/lens-raw.mjs.
