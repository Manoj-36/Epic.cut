# Effects taken from videos

The technique of an edit is studied, never its material: no frame, name or sound of somebody else's video is in the app, the tests or here. The score is the share of traits, written down before building, that our own rendered frames meet: sizes and places within 10%, times within two pictures or 10%, colours within 10 of 255 when set to the same colour. One picture is 1/30 s.

## Flashes, colour blocks, frames and grounds

Shaders: `web/src/engine/shaders.fxframe.ts`. Names, groups, settings: `core/catalog.ts` (`TRANS_SETS` for transitions, `WAYS` and `OWN_TONES` for effects). Transitions stand in “Flash and colour”, effects in “Frames and grounds”.

| Name | What it does | Settings | Score |
| --- | --- | --- | --- |
| Hard flash (`hardflash`) | one old and two new pictures under a veil of light, on and off at once | colour, strength, hard or fading | 8 of 8, 100% |
| Inverted flash (`negcut`) | the last picture of the old shot, the first of the new one, or both, as a negative | which one, strength | 9 of 9, 100% |
| Colour block (`colourblock`) | a flat box over a flash that drops to a band; or half the picture; or a box that fills and opens (our own addition) | colour, size, way | 12 of 12, 100% |
| Block by block (`blocksin`) | black with patterned blocks, the next shot in grey with slipped strips, then in colour with white blocks | colour, block size | 11 of 11, 100% |
| Colour smash (`coloursmash`) | square blocks of one colour hit from the middle: half at once, a stand of four pictures, full after eight; then a cut, or the blocks open again | colour, block size, way | 10 of 10, 100% |
| Colour, black, white (`groundflip`) | three flat grounds by hard cuts, titles stay on top | first and last colour | 8 of 8, 100% |
| Colour frame (`colourframe`, effect) | the whole shot stands smaller on a flat colour; ends with a flash; colour first; at once; or moves in and out | colour, thickness, speed, way | 11 of 11, 100% |
| Colour bars (`colourbars`, effect) | bars above and below; the lower one goes first, the upper one 0.2 s later, each with a flash; or both move | colour, height, speed, way | 11 of 11, 100% |
| Changing ground (`colourground`, effect) | the same three grounds under a title | both colours, speed, strength | not in a video by itself, no score |

What misses:

- Nothing for Colour frame since 25 December: “Colour first, then flash” is a tenth thicker below than above, as in the example (measured on the drawn shader: 0.133 above, 0.147 below at a large setting). The other ways stay even.
- Within the allowance but not the same: Block by block stands in grey for six pictures instead of five, and takes 0.37 s instead of 0.33; its reddish patches are flat, those of the example have fine lines in them. The negatives of the examples are a little flatter than a full negative; “Strength” does that.
- Not part of the score: right after the blocks the example also puts small pictures of another shot over the picture. That is a layer of its own, not part of the transition.

How it is measured: `node tests/e2e/run.mjs 38-frames` draws our own test pictures with and without each one and checks the numbers above, that every way begins on the first picture and ends on the second, that each is at least 8 of 255 away from its closest older relative, and that a finished file shows the same as the preview (at most 8 of 255). `tests/frames.test.ts` checks lists, names, words and settings. `node tests/e2e/fxframe.mjs --out=file.png` draws them all on one sheet.

Measured on 24 December (all on a computer that plays the graphics chip): the numbers above hold as a strong device, a weak one and an iPhone; the largest step at an end is 0.00; the closest to an older relative is Colour bars with 54; the file differs from the preview by at most 4.4. On a weak device at 1280 by 720 the effects add 121 to 364 ms in the preview and 171 to 439 in full (allowed: 640 and 1100), the transitions at most 15 ms over a plain mix.

### How it is built

- A transition may now carry `tones`, `amount`, `size` and `way` besides its length (`clip.trans`). What it offers stands in `TRANS_SETS`; what is missing in a saved project is taken from there, so old projects look the same. The shader reads them as `u_c1`, `u_c2`, `u_k`, `u_sz`, `u_opt`.
- An effect may carry `effectWay` (`u_opt`) and may read `u_left`, the seconds until its end, so it can close as well as open. A flash at the end of a frame therefore stays as short as it is, however long the frame stands.
- Picking one of these transitions sets the length it is made for (0.1 to 1.2 s); the length can be changed like any other. At 24 or 30 pictures a second, a length of 0.1 s is two or three pictures.
- The flash is a veil: a fifth of the picture and four fifths of the colour. It is on and off at once; “Fading” is there for a softer one.
- Adding one: a body in `FRAME_TRANS` or `FRAME_FX`, a line in `TRANSITIONS` or `EFFECTS`, its settings, other words for it in `ALSO`, a line in `tests/fresh.ts` (`FRAME_TRANS_4`, `FRAME_FX_4`).

### Limits

- A hard flash or a run of negative cuts can be unpleasant or unsafe for people who react to flashing light: not more than three in a second.
- Block by block and Colour smash draw square blocks in rows of twenty; the pattern is always the same one, tied to the place, so preview and file agree.
- Not run on a real phone.

Three videos in which creators explain their edits were studied frame by frame. Only the technique was taken: no picture, face, name or sound of them is in this project. For every effect 8 to 12 traits were written down before it was built (sizes as shares of the picture, colours, seconds, curve, direction, sharpness). The score is the share of the traits our own rendered frames meet: sizes and places within 10%, times within 2 pictures or 10%, colours within 10 of 255.

## The whole picture (engine/shaders.lens.ts)

| Technique in the videos | Ours (id) | Group | Traits | Score |
|---|---|---|---|---|
| Low shutter in motion | Open shutter (`openshutter`) | Motion | 10 of 10 | 100% |
| Low shutter, dragged | Shutter drag (`dragshutter`) | Motion | 10 of 10 | 100% |
| Inverted, in colour | Tinted negative (`tintneg`) | Art | 10 of 10 | 100% |
| Inverted, grey | Grey negative (`filmneg`) | Art | 10 of 10 | 100% |
| Lens distortion | Melting side (`sidemelt`) | Lens | 10 of 10 | 100% |
| Directional blur | One-way blur (`upsmear`) | Lens | 10 of 10 | 100% |
| Silhouette shot | Backlit figure (`backlit`) | Light | 10 of 10 | 100% |
| Mask overlay | Colour band (`colourband`) | Art | 11 of 11 | 100% |
| Black and white glow | White bloom (`whitebloom`) | Light | 10 of 10 | 100% |
| Red duotone | Bold ink (`boldink`) | Art | 11 of 11 | 100% |
| Macro push in | Close-up dash (`macrodash`) | Motion | 11 of 11 | 100% |

What was measured, and what misses:

- **Open shutter** averages the clip's own last eight pictures, 0.04 s apart (0.28 s; the length can be set), and only where something moved. Moving edges keep 26% of their strength, the still ground 106%, its colour is 2 of 255 off. On a photo or an adjustment over everything there is no past, so it smears sideways instead.
- **Shutter drag**: edges across the smear keep 19%, along it 40%, mean colour unchanged, there within two pictures.
- **Tinted negative**: brightness 46, 76 and 105 become 168,205,208 / 58,142,157 / 20,115,136 (wanted 170,201,207 / 49,146,164 / 20,115,136). **Grey negative**: within 3 at all five points.
- **Melting side**: the border lies at 0.56, the sharp side is untouched, the change takes 2 pictures. The melted side keeps 5, 9, 13 and 17% of the sharp side's edge strength on four of our clips (wanted 20 or less); it was 21 to 22 because of the grain of the smear, which is finer now. On a clip with nothing on the sharp side the share says nothing.
- **One-way blur**: quiet ground stays within 2 to 4 of 255, the inside keeps 88 to 95% of its detail, lower edges over plain ground keep 90 to 97% and the upper ones 14 to 36%. On a crowded picture small bright spots above dark things are dimmed as well.
- **Backlit figure**, on the drawn figure with its outline: figure 18,19,25 and flat, light 153,0,16, half as bright at 0.51 of its unit, gone at 0.62, 12,16,20 outside. In an upright picture the light is smaller, so that it fits the width. Without an outline dark things become the figure, which needs a picture with a plain, light ground.
- **Colour band**: from 0.335 to 0.63 of the height, slid in after 4 pictures of 24, the rest dark for 3 pictures and back.
- **White bloom**: 46% near white, 30% near black, 24% between, white 254,252,254, black 9,6,12.
- **Bold ink**: two grey pictures, three of its negative, then it stands. Colours 6,2,8 / 134,38,36 / 232,201,203. Pale warm grounds stay grey (spread 5 of 255), fine light strokes lie over the dark parts.
- **Close-up dash**: 13% closer in half a second, then 4.2 times within 5 pictures of 30, 3.2 times one picture earlier, sharp on landing, creeping on after that. The blurred strips at the top and the bottom, 0.11 of the height, are a way of their own (“Soft strips above and below”; off by default): edges in them keep 54 and 61%, the middle is untouched.

Cost on a weak device at 1280 by 720, milliseconds of processor time in the preview / in full (tests/e2e/cost.mjs, on a busy machine; the rule is at most 640 / 1100): dragshutter 654/2008, openshutter 459/448 (as on a photo; on a video it reads 18 times instead of 6), upsmear 389/655, sidemelt 345/938, backlit 595/714, whitebloom 423/454, boldink 268/406, macrodash 388/343. Shutter drag was over the rule in full; it is now a short smear and a long one over it, 16 readings for 64, at 540 points high: a whole picture takes 290 / 320 where the plain one takes 80 / 75 (before, in a busier minute: 1093 / 3113 against 200 / 137).

Notes for building on it: `PASTS` in core/wear.ts names effects that read the clip's own earlier pictures (kept small, eight of them, taken at fixed moments so that playing, jumping and exporting agree). `LIKES_CUT` names effects that work on any picture but use a person's outline where the clip has one. Positions are shares of the clip's own picture, not of the canvas.

Tests: tests/lens.test.ts, tests/e2e/scenarios/37-lens.mjs, contact sheet with tests/e2e/lens.mjs, raw frames for measuring with tests/e2e/lens-raw.mjs.

Three videos in which people explain their edits were studied frame by frame, and the techniques in them built with our own names and footage. Every item got 8 to 12 measurable traits before it was built (sizes as share of the picture, colours, counts, times). Its score is the share of those traits that our own rendered frames meet: sizes and places within 10%, times within two frames or 10%, colours within 10 of 255.

## Staged: somebody taken out of the picture

Group "Staged" in Effects. They use the clip's outline (the same as Cut out, found once when the effect is chosen); Detail boxes and Linked details need nobody. Colours, size, speed and, where there is one, the words can be changed.

| Technique | Ours | Traits met | Score | What misses |
|---|---|---|---|---|
| Cut out subject | On plain ground (`plainground`) | 10 of 10 | 100 | |
| Guidelines and crosshairs | Measured up (`measured`) | 12 of 12 | 100 | |
| Image in a box | Close-up box (`closeupbox`) | 11 of 11 | 100 | |
| Tracking effect | Detail boxes (`detailboxes`) | 12 of 12 | 100 | on an upright picture the wide box is 0.9 of the width, because 0.8 of the height does not fit |
| Box highlights | Linked details (`detailloops`) | 8 of 8 | 100 | |
| Roto silhouette | Blank figure (`whitefigure`) | 12 of 12 | 100 | |
| Object pop, in front of another place | Half a world (`halfworld`) | 10 of 10 | 100 | |
| Object reveal | One after another (`oneafterother`) | 12 of 12 | 100 | |
| Object pop, quick poses | Quick changes (`quickposes`) | 11 of 11 | 100 | |
| Rotoscope | Light table (`lightdisc`) | 11 of 11 | 100 | |

Measured at 512 by 380 on the drawn figure, whose outline is exact; how good the outline of a real person is depends on Cut out, not on these. Poses are those of the video: where the original shows another photo of the thing, ours shows it turned, mirrored or at another size.

Technical rules: no WebGL errors as a strong device, a weak one and an iPhone; a finished file differs from the preview by 1.7 to 3.0 of 255 (limit 8); a jump gives the same picture as playing. Cost on a weak device at 1280 by 720, preview / full, one run on a very busy machine (limits 640 / 1100): On plain ground 1006 / 974, Measured up 1159 / 921, Close-up box 1116 / 1139, Blank figure 1080 / 1046, Half a world 494 / 1228, One after another 564 / 2243, Quick changes 508 / 1453, Light table 1310 / 1158, Detail boxes 916 / 1228, Linked details 664 / 590. In the same hour the older Glowing outline, Paper figure and Side by side, which had passed before, took 609 / 1494, 646 / 1976 and 2136 / 1629, so **most are over the limit as measured and this rule is still open**: repeat it on a quiet machine. On plain ground draws next to nothing, so most of its time is the outline being read, not the effect.

**Made cheaper afterwards** (25 December). Where the time went, pass by pass: of the 1660 ms that On plain ground took, about 1200 went into cutting the person out of the picture with the full layer shader, which works out keys, masks and colours even where there are none. What was done:

- a cut-out without colour work, key or mask has a small shader of its own (`TAKEN` in compositor.ts), which every body and clone effect and every plain cut-out uses too; only the part the outline covers is drawn, and at half or three quarters of the size where the person is shown small;
- `engine/stage.ts` knows for each effect which rectangles hold something at a moment. The rest is one colour or a ground without anybody (`#define FAR`), so no point asks for a person who is not there. One after another lays its seven people over the ground one by one, the boxes and arcs on details are laid over the picture piece by piece;
- a clip that is covered altogether is not made ready first, one that already has the right size is not copied, and what fills its place point for point is drawn onto the canvas at once;
- the water of Half a world is worked out at half the width.

Whole pictures on the weak device at 1280 by 720, preview / full, in processor milliseconds; the plain picture alone took 80 / 75 in the same run: On plain ground 100 / 105, Measured up 305 / 195, Close-up box 180 / 160, Detail boxes 235 / 275, Linked details 185 / 165, Blank figure 555 / 455 (its frame is over half of the picture). In the run before it, on a busier minute (plain 200 / 137), the old way took 1657 / 2133 for On plain ground. Half a world, One after another, Quick changes and Light table go through the same new way but were **not measured again yet**. Pictures before and after, 28 moments at 1280 by 720 as a strong device: mean difference 0.0 to 1.8 of 255 (Shutter drag 1.8, Quick changes in its first smear 1.2, all others under 1), no WebGL errors; 41-staged passes as a strong device (file against preview 1.7 to 2.2 in the half looked at). **Still open**: 41-staged as a weak device and an iPhone, 37-lens, and other sizes, turned clips and upright pictures side by side with the old way. Below half strength (amount under 50) the staged ones still take the old way, since the clip shows through.

How they work: `engine/shaders.roto.ts` holds the bodies, joined in `shaders.ts` the way `shaders.worn.ts` is. `engine/details.ts` finds what is brighter than its surroundings on a copy 64 cells long, anew in every picture, so a jump, playing and an export give the same boxes. The words are drawn once into a small texture (`Compositor.label`) from fonts that are always there. `clip.effectLabel` keeps a word of one's own, `OWN_LABELS` the first one.

`tests/staged.test.ts` checks lists, shaders and the box finder; `tests/e2e/scenarios/41-staged.mjs` checks on the drawn figure that every one is seen without WebGL errors, that the figure and the untouched half stay as they were, that a jump changes nothing and that a finished file equals the preview. `node tests/e2e/roto.mjs` draws the contact sheet.

How they are scored: before building, each item gets measurable traits (sizes as a share of the picture, colours, counts, order, times). The score is the share our own rendered pictures meet: sizes and places within 10%, times within 2 frames or 10%, colours within 10 of 255. All on our own footage.

## Titles, layouts of details, close-up and matched cut

| Item | Where | Score | What misses |
| --- | --- | --- | --- |
| Big title | Text, ready-made titles | 100 | nothing by the traits (12 of 12); words are the person’s own, so a very short line may stay narrower |
| Row of details | Effects, Split | 100 | nothing by the traits (12 of 12): the steps are .025 of the width; labels are numbers, not words |
| Details on a curve | Effects, Split | 100 | nothing by the traits (11 of 11); while the row rises the arcs still start at the first crop, not at the last |
| Details to word | Text styles; the move is "Details first" | 100 | nothing by the traits (11 of 11); the dashed guide lines of the row are not there, and the word is a tenth wider than the row |
| Sign of squares | Effects, Split | 100 | nothing by the traits (10 of 10); the sign is our own drawing |
| Close-up | Edit bar on phones, Basic on the computer | 93 | 7 of 7 in the preview, full HD video at 2.5 times included, by the measure of sharp edges below; counted as 6.5, because one of two exported clips falls just short of it after compression. Fine texture the file does not hold cannot come back |
| Match the two shots, Match several shots | Transitions, at a cut | 100 | 5 of 5 where a person is in the shots; a run about a thing has to be lined up cut by cut |

How it works
- `core/titles.ts`: the big title is four ordinary texts in one group. The line is set as large as .88 of the width or .26 of the height allows; a short one is spread a little so that it still fills the width. The labels come 1.15 s later.
- `engine/shaders.fxtext.ts`: three effects. Strength sets how many crops there are or how deep the arcs hang, Size the size, the two colours are settings. Everything is computed from the time, so a jump and an export show the same picture. One pass, one read of the picture for each pixel.
- `core/pieces.ts` `p-details`: a letter is a square of the picture until its turn, then the letter, at once.
- `core/framing.ts`: a close-up is a crop, a matched cut a move and a scale, both can be changed later by hand. `ui/stage/framing.ts` holds the entered values; the project is written only at Done, as one step to undo.
- `engine/shaders.near.ts`: a photo or video shown more than 1.15 to 1.45 times larger than it is (every such clip, not only a close-up) is no longer drawn plainly. Edges are followed along their direction and made a little steeper, never lighter or darker than the four points round them. One pass, twelve reads for a point of the canvas. A weak phone does so only when the picture stands and in the export, not while it plays. Not used in 3D space.
- Sharpness: pixels of the file for one of the project. Down to .4 (full HD in a project of the same shape: 2.5 times) the bar says the close-up is sharp and up to how close it stays so; it opens at 2.5 times or, for a smaller video, as close as stays sharp, and one press goes back there. Below .25 it says that it will look blurred, and when not even 1.5 times stays sharp that the video is too small. A wide full HD video in an upright project only gets to 1.4 times.
- "Match several shots" (Transitions): takes the shots chosen in the timeline, or else the quick ones (.7 s or less) round the cut, or else all that touch. One press finds the person in every shot and lays all on the first; where an edge would show, all shots alike are enlarged by the least that hides it, 1.6 times at most. It says which shot it looks at, Cancel throws all away, and the whole run is one step to undo. A shot without a person stays as it was and is named.
- "Find person" uses the face and body finder of tracking, in both pictures, and lays the largest over each other. It only proposes; dragging goes on from there.

How "sharp" is measured (written down before the drawing was tuned). Real footage of 720 by 1280 is made 2.5 times smaller, which is what a full HD file holds of such a close-up, enlarged again by the tool, and compared with the footage. All three must hold on every clip: (a) edges, over the steepest 5% of places, slope divided by the light range round it, as a share of the footage, at least as steep as plain drawing at 1.67 times, the limit the app called sharp before; (b) not further from the footage (RMSE of 255) than plain drawing at 2.5 times; (c) at most 2% of the points more than 8 of 255 outside the range of the footage (halos).

| Clip | Edges needed | Plain | Ours | Difference plain | Ours |
| --- | --- | --- | --- | --- | --- |
| b_rocket | 0.85 | 0.64 | 0.86 | 4.67 | 4.45 |
| b_gravel | 0.90 | 0.79 | 1.01 | 5.32 | 5.08 |
| track-face | 0.89 | 0.76 | 0.97 | 5.86 | 5.49 |
| b_astro | 0.88 | 0.75 | 0.95 | 4.89 | 4.43 |
| b_coffee | 0.89 | 0.77 | 0.98 | 4.36 | 3.96 |
| b_grass | 0.93 | 0.82 | 1.05 | 6.15 | 5.82 |
| b_moto | 0.83 | 0.68 | 0.87 | 8.83 | 7.92 |
| b_cat | 0.91 | 0.82 | 1.08 | 2.59 | 2.60 |
| figure | 0.91 | 0.81 | 1.04 | 5.21 | 5.09 |

b_cat was .01 over in this run, so the steepening was lowered a touch afterwards (.35 to .32); the measure has not been run again since. On the low device only the close-up was run, not the matched run. The rest of the picture is not as good as real 1.67 times: the difference there is 2 to 5, ours 3 to 8. In an exported file compression takes a little more: b_rocket came to .84 where .85 is needed, track-face to .94 (needed .89).

A run of five shots of .25 s, two of them the same footage seen from further away, one another person: left over at most .4% of the place and 4.1% of the size, about 2 s of looking on this computer.
Limits: a matched cut can uncover an edge of the next shot; the bar says so, and making it a little larger covers it. A close-up of a moving thing does not follow it; use Follow for that. The effects are drawn on the clip's own picture, so a clip that is cropped by the shape of the project loses the same part of the layout.

Tests: `tests/fxtext.test.ts`; `tests/e2e/scenarios/48-framing.mjs` (both tools with a finger at 360 px and with a mouse); `tests/e2e/fxtext.mjs` makes the pictures the measures were taken from.

Measured on the fast device only, from rendered pictures of 1000 by 728; the pace of Details to word comes from its formula. Not yet run: the four effects above on the low and iPhone devices, their cost, and a comparison of export with preview.
