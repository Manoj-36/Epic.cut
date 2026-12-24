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
| `web/src/core/space.ts` | what is saved, and the matrix for a thing at a moment |

All of it is our own code; nothing was added from outside, there is no model and nothing to download.

## What is saved

- `Scene` (one per file and stretch): kind (`moves`, `turns`, `still`), lens, picture shape, and for each looked-at picture its time, turn (four numbers) and place (three). Up to 400 points with their surface, the surfaces, the stretches that can be trusted, and the error left over in points of 720. A minute at 30 pictures a second is about 100 KB.
- On a layer: `space = { scene, at: [x, y, z], turn: [four numbers], size, behind }`. All else of the layer (words, colours, animation, times) stays as it is. Without `space` a layer is an ordinary one, so old projects open unchanged.

## The screen

1. A switch at the top of the editor: **Edit | 3D space**. It opens a window of its own on the clip under the playhead.
2. First time on a clip: "Working out the camera", with progress and Cancel. It is worked out once.
3. **Add** text, picture, sticker or shape. Tap the place in the picture. A grid shows how the surface lies there. **Wall, Ground, Floating** changes how it stands.
4. One finger moves it along its surface, two fingers size and turn it, a slider brings it nearer or farther. Mouse: drag, wheel, corner handles. Play shows it in place. **In front of / behind people** is a switch.
5. **Done** goes back to the editor. The thing is a layer of its own in the timeline.

When the clip cannot carry it, the window says so plainly: "The picture shakes or blurs too much here", with the stretches that can be trusted marked on the bar. "The camera only turns here" is not an error: things stand at a chosen distance.

## The measure (fixed on 24 December, before building)

**Made-up clips, true camera known.** `web/tests/space/` draws nine kinds of 5 seconds at 30 pictures a second, 480 x 854, with noise: handheld and standing; handheld pan; walking forward; tripod turn only; fast shake with blur; going round a box; walking with two people passing; tripod without any movement; one flat wall. In a picture a quarter into the clip, places are put down on a 4 x 5 grid the way a finger would do it (the app's own "what lies under here"), except on people. In all pictures where the true place is inside the picture, the distance between the drawn and the true place is taken in points of 720. **The share within 6 points is the score, per kind. 90% is the least, 95% the goal.** Nothing is left out: a picture without a camera counts as wrong.

**Real footage.** The owner's hiking clip (32.5 s, private). Of the ten hand-chosen spots of the custom point, those that stand still in the scene: placed once at their first picture, then compared with where the spot was followed and checked by eye. Same 6 points and also 12, because the marks themselves are only good to about 3.

The lenses of the made-up clips were spread out after the first run (0.62 to 1.2), because six of nine had been the very lens the solve begins with.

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
| tripod, no movement | 100% (before the last changes to the solve) | 0.0 | 0.0 |
| one flat wall | 100% | 0.1 | 2.2 |

Drawn scenes are kinder than filmed ones: no compression, no lens faults, no picture steadying by the phone.

**The hiking clip** (walking behind a man, 32.5 s), solved whole: the camera is followed for 30.5 s; the last 2 s, a whip of the camera, are named as not usable. Nine still spots against the point follower: **82% within 6, 93% within 12**, so under the 90% bar as it stands. By spot: peak 95, side hill 65, ledge plant 100, pebble 92, dark rock 41, bush 94, hill rock 100, plant 50, flat rock 100. For the dark rock the follower itself had slid: marked again by eye in three pictures, the placed thing is off by 2, 3 and 6 points, the follower by 5, 14 and 27. The score was not changed for that; the comparison needs marks by eye for all nine spots.

**Time** on the build computer, shared with much other work: 15 ms a picture for the corners when it was quiet; the solve 4 s wall time or more for 5 s of clip and 20 to 30 s for the 32.5 s clip under load.

## Not built yet

The worker, keeping scenes with the project, drawing in the compositor (`onPicture` gives the matrix; the vertex shaders have to pass its third row on as w), people in front, and the window. A clip with a cut is not split yet (`Trails.cuts` tells where). A lens that zooms during the clip is not worked out. Nothing here has run in a browser or on a phone.
