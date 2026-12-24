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
| Colour frame (`colourframe`, effect) | the whole shot stands smaller on a flat colour; ends with a flash; colour first; at once; or moves in and out | colour, thickness, speed, way | 10 of 11, 91% |
| Colour bars (`colourbars`, effect) | bars above and below; the lower one goes first, the upper one 0.2 s later, each with a flash; or both move | colour, height, speed, way | 11 of 11, 100% |
| Changing ground (`colourground`, effect) | the same three grounds under a title | both colours, speed, strength | not in a video by itself, no score |

What misses:

- Colour frame: the wider frame of the second example is a little thicker below than above (0.127 against 0.117 of the height). Ours is even on all sides, so its lower side is 12% too thin.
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
