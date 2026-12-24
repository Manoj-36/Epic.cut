# Effects taken from videos

Three videos in which people explain their edits were studied frame by frame, and the techniques in them built with our own names and footage. Every item got 8 to 12 measurable traits before it was built (sizes as share of the picture, colours, counts, times). Its score is the share of those traits that our own rendered frames meet: sizes and places within 10%, times within two frames or 10%, colours within 10 of 255.

## Staged: somebody taken out of the picture

Group "Staged" in Effects. They use the clip's outline (the same as Cut out, found once when the effect is chosen); Detail boxes and Linked details need nobody. Colours, size, speed and, where there is one, the words can be changed.

SCORES

How they work: `engine/shaders.roto.ts` holds the bodies, joined in `shaders.ts` the way `shaders.worn.ts` is. `engine/details.ts` finds what is brighter than its surroundings on a copy 64 cells long, anew in every picture, so a jump, playing and an export give the same boxes. The words are drawn once into a small texture (`Compositor.label`) from fonts that are always there. `clip.effectLabel` keeps a word of one's own, `OWN_LABELS` the first one.

`tests/staged.test.ts` checks lists, shaders and the box finder; `tests/e2e/scenarios/41-staged.mjs` checks on the drawn figure that every one is seen without WebGL errors, that the figure and the untouched half stay as they were, that a jump changes nothing and that a finished file equals the preview. `node tests/e2e/roto.mjs` draws the contact sheet.
