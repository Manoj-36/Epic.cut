# Effects taken from videos

Three videos in which people explain their edits were studied frame by frame, and the techniques in them built with our own names and footage. Every item got 8 to 12 measurable traits before it was built (sizes as share of the picture, colours, counts, times). Its score is the share of those traits that our own rendered frames meet: sizes and places within 10%, times within two frames or 10%, colours within 10 of 255.

## Staged: somebody taken out of the picture

Group "Staged" in Effects. They use the clip's outline (the same as Cut out, found once when the effect is chosen); Detail boxes and Linked details need nobody. Colours, size, speed and, where there is one, the words can be changed.

| Technique | Ours | Traits met | Score | What misses |
|---|---|---|---|---|
| Cut out subject | On plain ground (`plainground`) | 10 of 10 | 100 | |
| Guidelines and crosshairs | Measured up (`measured`) | 12 of 12 | 100 | |
| Image in a box | Close-up box (`closeupbox`) | 10 of 11 | 91 | the picture in the box goes on moving with the video, it does not stand still from 0.6 s |
| Tracking effect | Detail boxes (`detailboxes`) | 11 of 12 | 92 | a box is at most half as wide as the picture is high here, not 0.8 |
| Box highlights | Linked details (`detailloops`) | 8 of 8 | 100 | |
| Roto silhouette | Blank figure (`whitefigure`) | 12 of 12 | 100 | |
| Object pop, in front of another place | Half a world (`halfworld`) | 10 of 10 | 100 | |
| Object reveal | One after another (`oneafterother`) | 12 of 12 | 100 | |
| Object pop, quick poses | Quick changes (`quickposes`) | 11 of 11 | 100 | |
| Rotoscope | Light table (`lightdisc`) | 11 of 11 | 100 | |

Measured at 512 by 380 on the drawn figure, whose outline is exact; how good the outline of a real person is depends on Cut out, not on these. Poses are those of the video: where the original shows another photo of the thing, ours shows it turned, mirrored or at another size.

Technical rules: no WebGL errors as a strong device, a weak one and an iPhone; a finished file differs from the preview by 1.7 to 3.0 of 255 (limit 8); a jump gives the same picture as playing. Cost on a weak device at 1280 by 720, preview / full, one run on a very busy machine (limits 640 / 1100): On plain ground 1006 / 974, Measured up 1159 / 921, Close-up box 1116 / 1139, Blank figure 1080 / 1046, Half a world 494 / 1228, One after another 564 / 2243, Quick changes 508 / 1453, Light table 1310 / 1158, Detail boxes 916 / 1228, Linked details 664 / 590. In the same hour the older Glowing outline, Paper figure and Side by side, which had passed before, took 609 / 1494, 646 / 1976 and 2136 / 1629, so **most are over the limit as measured and this rule is still open**: repeat it on a quiet machine. On plain ground draws next to nothing, so most of its time is the outline being read, not the effect.

How they work: `engine/shaders.roto.ts` holds the bodies, joined in `shaders.ts` the way `shaders.worn.ts` is. `engine/details.ts` finds what is brighter than its surroundings on a copy 64 cells long, anew in every picture, so a jump, playing and an export give the same boxes. The words are drawn once into a small texture (`Compositor.label`) from fonts that are always there. `clip.effectLabel` keeps a word of one's own, `OWN_LABELS` the first one.

`tests/staged.test.ts` checks lists, shaders and the box finder; `tests/e2e/scenarios/41-staged.mjs` checks on the drawn figure that every one is seen without WebGL errors, that the figure and the untouched half stay as they were, that a jump changes nothing and that a finished file equals the preview. `node tests/e2e/roto.mjs` draws the contact sheet.
