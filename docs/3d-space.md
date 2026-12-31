# 3D space

Texts and overlays that stand in the scene of a clip: on a wall, on the ground, or floating. They stay put while the camera moves, and people walk in front of them. Not a 3D scene builder.

## Plan

1. **Once per clip, on the device:** a few hundred corners are carried from picture to picture. From how they move, the camera's turn, place and lens are worked out for every picture, along with the places of the corners in space and the flat surfaces they lie on.
2. **Kept with the clip:** some numbers per picture, nothing that shows the picture.
3. **Drawing** is one matrix per picture and thing. That is as cheap as any other layer.
4. **People in front** come from the cut-out or the people outline that is there already.

| File | Does |
| --- | --- |
| `web/src/ai/space/trails.ts` | corners of the picture, carried through the clip |
| `web/src/ai/space/solve.ts` | from trails to camera and points. Pure sums, no pictures, no browser |
| `web/src/ai/space/surface.ts` | what lies under a finger, from the corners around it |
| `web/src/ai/space/probe.ts` | the same to a fine point, from about ten pictures beside the tapped one |
| `web/src/ai/space/cuts.ts` | where a clip jumps to another shot (the finder that also splits scenes, `engine/shots.ts`) |
| `web/src/ai/space/hold.ts` | small slips of a long clip, taken out of one thing |
| `web/src/ai/space/keep.ts` | from the sums to the kept file and back, one shot after the other; which way is up |
| `web/src/ai/space/worker.ts`, `protocol.ts` | the worker: whole clip, one spot, slips of one spot |
| `web/src/core/space.ts` | what is saved, and the matrix for a thing at a moment (`sheetOf`) |
| `web/src/ui/space/place.ts` | from a finger to a place in space, moving along a surface. Pure sums |
| `web/src/ui/space/space.ts` | state of the window, the worker's other end, adding things |
| `web/src/ui/space/SpaceWindow.tsx`, `SpaceStage.tsx` | the window, and what lies over the picture |

All of it is our own code; nothing was added from outside, there is no model and nothing to download.

## What is saved

- **A small file per clip** (`Extra` of kind `scene`, JSON, kept beside outlines and fonts; `Clip.scene` names it). For each shot: kind (`moves`, `turns`, `still`), lens, and for every picture its time, turn (four numbers), place (three) and how sure it is; up to 400 corners; what is up; the stretches in which places hold. 5 s are 28 KB, so a minute is about 340 KB. It is not part of the undo steps: it was found out about the footage, not done to it.
- **On a layer** `space = { scene, shot, t, at, turn, size, stand, swing, lean, spin, behind, hold, home, lift, tip }` (see `core/model.ts`). The layer keeps living on the ordinary canvas: place, scale, rotation, keyframes, moves in and out. That canvas is a flat sheet in space, `size` wide. So everything that works on a flat layer works on one that stands. Without `space` nothing changes, and old projects open as they were.
- Splitting the footage leaves both halves with the scene. A thing is drawn only together with its footage, in its own shot and stretch. New files for a clip drop its scene.

## Drawing

`Compositor.render` asks `sheetOf` for a matrix from the canvas to the canvas and gives it to the last step of the layer (`last`). The vertex shaders pass the third row on as depth, so the picture is in true perspective. The time asked for is that of the picture on the screen, not of the playhead, so nothing trembles between two pictures. Texts are painted once at about the largest size they are shown at, and again only when that grows or shrinks a lot; a sheet seen aslant is read in smaller copies too, sharper in one direction (anisotropic filtering, where there is any). Motion blur of a layer is left out while it stands in a scene.

**People in front:** the footage is drawn once more over the thing, cut out by the outline it has (`Clip.matte`, also when the background is not removed) or, without one, by the quick people finder. That is done once nothing more stands behind the same people, before the next layer's sheet is set: on 28 December a second text took the people of the first along onto its own sheet. Where other layers lay over the footage already, the people are not drawn a second time: what was there before comes back in their shape (`person`, `mixed`), so nobody stands in front of a layer that was in front of them. Guarded by `39-layers/repeat`: 12 mixes of texts, with an overlay cut out below, above and without, every text added by itself, and the exported file.

## Small slips

The sums hold a whole clip together, but over many seconds a place drifts by some points. So the spot a thing was put on is also followed by itself (`track/point.ts`). What lies between the two moves the thing, if it is small (4.5% of the picture), sure and slow, evened out over a third of a second and kept four times a second. A surface is followed at up to eight of its points, wide apart, and at its middle. From how they move together it is moved, and also made a little larger or smaller and turned about its middle, since a far hill or the ground ahead drifts in size too. Points that disagree with the rest count little, and when fewer than half agree nothing is taken out. For a point the scan saw for less than five seconds, what the follower says otherwise in that time is the follower's own slide; for longer ones it is the scan's slip. It is dropped when the thing is moved by hand along its surface or in depth.

## The screen

1. A switch at the top of the editor: **Edit | 3D space**. It opens a window of its own on the clip under the playhead.
2. First time on a clip: "Working out the camera", with progress and Cancel. It is worked out once.
3. Tap the place in the picture: a grid shows how the surface lies there. Then text, picture, sticker or shape. **Upright, On the ground, Free** changes how it stands. Upright lies flat on a wall, or stands on the ground where the finger is on ground.
4. One finger moves it along its surface, two fingers size and turn it, sliders for **Move X, Y, Z** and **Tilt X, Y, Z**. For a surface with all that is on it, or a thing without one, X, Y and Z are the scene's own directions as the one who put it down saw them: right, up, nearer; 0 is where it was first put (`home`), and Z stops before it would pass the camera. For something on a surface they go along that surface and off it (`lift`), and the tilt is its own (`tip`), about its own middle, while the surface and the rest stay. Older projects have none of these three and are drawn as before, number for number. On a phone the settings come in four parts, Text, Move, Tilt and Layer; a computer shows all. Mouse: drag, wheel for nearer and farther (with Ctrl or Shift for size), corner handles. **People walk in front** is a switch. **Look and moves** goes to its normal settings.
5. **Done** goes back to the editor. The thing is a layer of its own in the timeline.

When the clip cannot carry it, the window says so plainly: "The picture shakes or blurs too much here", with the stretches that can be trusted marked on the bar. "The camera only turns here" is not an error: things stand at a chosen distance.

## The measure (fixed on 24 December, before building)

**Made-up clips, true camera known.** `web/tests/space/` draws nine kinds of 5 seconds at 30 pictures a second, 480 x 854, with noise: handheld and standing; handheld pan; walking forward; tripod turn only; fast shake with blur; going round a box; walking with two people passing; tripod without any movement; one flat wall. In a picture a quarter into the clip, places are put down on a 4 x 5 grid the way a finger would do it (the app's own "what lies under here"), except on people. In all pictures where the true place is inside the picture, the distance between the drawn and the true place is taken in points of 720. **The share within 6 points is the score, per kind. 90% is the least, 95% the goal.** Nothing is left out: a picture without a camera counts as wrong.

**Real footage.** The owner's hiking clip (32.5 s, private). Of the ten hand-chosen spots of the custom point, those that stand still in the scene: placed once at their first picture, then compared with where the spot was followed and checked by eye. Same 6 points and also 12, because the marks themselves are only good to about 3.

The lenses of the made-up clips were spread out after the first run (0.62 to 1.2), because six of nine had been the very lens the solve begins with.

## The measure for points, surfaces and texts (fixed on 26 December, before building)

Three sets. Nothing is left out: a picture without a camera, or a surface that could not be made, counts as wrong. The goal is 95 each.

**(a) Made-up clips, true camera known** (`tests/space/marks.ts`, the same nine). In a picture a quarter into the clip, and only with what the kept file holds: for every flat piece of the scene that shows at least three points there, a surface is made in three ways: one point tapped, three points tapped, a loop drawn around the middle of the piece. The loop takes every point inside it, also those of something behind. Then, in all pictures where the true place is inside the picture:
- *points*: the marked points themselves, drawn against true,
- *text*: the four corners of a text as wide as 80% of the surface, against the places on the true piece that they covered when it was made,
- *angle*: the way the surface faces against the true one. The score is the share of surfaces within 5 degrees. It cannot be known when the camera only turns or stands still, so there it is given as not known, not as right.

Points and text count as right within 6 points of 720.

**(b) In the app, by taps and loops** (`33-space`), as a strong computer, an iPhone and a weak Android phone: the share of drawn points within 6 of 720 of the thing they belong to, in every picture of the made-up walk; the four corners of a text on a surface made with a loop, the same way; the export against the preview.

**(c) Real footage, private.** Texts put on the ground and on far hills of the hiking clips: the share within 6 of 720 against marks made by eye, and against where the spots were followed.

## Results, 27 December: scan, marks, surfaces, text

- **(a)** text 98 to 100% on the made-up clips.
- **(b)** as an iPhone and as a weak Android phone: points 100%, text on a surface made with a loop 99.7 to 100%.
- **(c)** the 10 s clip, nine loops: 98.8% within 6 of 720 (97.9% from the scan alone). The 32.5 s clip, twelve loops, followed up to 20 s to each side: 87% (73% from the scan alone; 84% when surfaces were only moved, not sized and turned). By a single tap, nine places: 93%. The weakest are a field with few points (67%) and a far hill marked with four points of different distance (67%): there the ground is not one flat surface.
- **31 December, the same clips and measure:** the 32.5 s clip 91.1% (was 87), up to 5 s to each side 95 (92), up to 3 s 97 (94); the 10 s clip 98.9%. Weakest: far hill 72%, field 76%. What changed: the twelve marked points nearest to the middle are followed (was eight, wide apart, and the middle itself), up to 30 s to each side (was 20), and a point the scan placed badly (more than 0.8 points off on average) is also followed where the scan saw it. Tried and dropped: 4, 5, 8 or 14 points (89.6 to 90.4), wide apart (89.8), with the middle (88.9).

## Results, 24 December, first round

| Made-up clip | within 6 | half of all | 95% |
| --- | --- | --- | --- |
| handheld, standing | 100% | 0.0 | 0.2 |
| handheld pan | 100% | 0.1 | 0.8 |
| walking forward | 100% | 0.2 | 0.7 |
| tripod, turning only | 100% | 0.0 | 0.1 |
| fast shake with blur | 100% | 0.2 | 0.9 |
| going round a box | 94.4% | 0.2 | 6.6 |
| walking, two people passing | 100% | 0.2 | 0.9 |
| tripod, no movement | 100% | 0.0 | 0.0 |
| one flat wall | 100% | 0.1 | 2.2 |

Drawn scenes are kinder than filmed ones: no compression, no lens faults, no picture steadying by the phone.

**In the app itself** (`33-space/walk`, made-up walk, things put down by tapping through the whole way): 100% of all pictures within 6 of 720, as a strong computer and as an iPhone; the drawing stands within 1 of 720 of the sums. What stands upright on the ground grows from its foot, so it stays on the ground when its size is changed.

**The hiking clip** (walking behind a man, 32.5 s), solved whole. First compared with the point follower alone: 82% within 6. The follower had slid itself, so the nine still spots were marked again by eye in 29 pictures (crops six times larger, taken from a random place so that neither answer shows; each mark is good to about 2 points of 720, 3 to 5 on the dark face of the rock, which has nothing to hold on to; the bush could not be marked, and the plant only once). Between two marks the follower's way is bent to go through both. Why it was under 90: over long stretches the sums drift, most for things that leave the picture and come back, and a dark spot without marks gets a wrong distance. Another lens (0.60 to 0.80), longer trails (corners found again after they were hidden) and more corners in quiet parts did not help and were left out.

| Spot | camera alone | with small slips taken out |
| --- | --- | --- |
| peak (30 s) | 43% | 85% |
| side hill (26 s, away for 13 s) | 67% | 71% |
| ledge plant | 100% | 100% |
| pebble | 92% | 92% |
| dark rock | 44% | 95% |
| bush | 75% | 100% |
| hill rock | 100% | 100% |
| plant | 41% | 100% |
| flat rock | 100% | 100% |
| **mean within 6** | **74%** | **94%** |

Read with care: between the marks the follower is part of both the measure and the cure. At the marked pictures alone, which nothing else knows about, it is 19 of 28 for the camera alone and **24 of 28 (86%)** with slips taken out. Three of the misses are the side hill after it was gone for 13 s and the whip of the camera at the end, one is 8 points instead of 6.

**Through a real video file** (H.264, `tests/space/film.ts`): walking 100% within 6, a file with a cut 100%, both also at 360 wide; right at the tap, before the finer look, 99%.

**Time** on the build computer, shared with much other work: 15 ms a picture for the corners when it was quiet; the solve 4 s wall time or more for 5 s of clip and 20 to 30 s for the 32.5 s clip under load.

## Not built yet

A lens that zooms during the clip is not worked out. Things do not hide behind walls or rocks, only behind people. No shadows. Speed of the footage and transitions work, but during a transition a thing shows as if the clip were alone. In the normal editor the thing has no frame on the picture; it is chosen on the timeline.

## Testing

`npx vitest run tests/space` for the sums and the placing. `tests/space/measure.ts` for the table above. For the browser: `npx rolldown tests/space/film.ts --platform node --format esm -o /tmp/film.mjs && node /tmp/film.mjs web/tests/media`, then `node tests/e2e/run.mjs 33-space`.

The measure of a walk (29 December, see `bugs.md`): `tests/space-measure.test.ts` makes one up with a walker close to the camera and little ground in sight for two seconds, in which the older sums lost it. The file of a scan says `by: 2` since then; one without it is looked at with `slipped`.
