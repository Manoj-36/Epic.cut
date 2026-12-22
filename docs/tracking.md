# Following and cutting out

Everything here runs on the device, once over a clip, in a worker of its own. What comes out is ordinary: keys anybody can move, effect layers, or a small outline file. Playing it back costs nothing extra. The models know where a face is, not whose it is. No faces, points or pictures are stored.

## Following (Follow panel)

On a video: choose Face, Body or Object, tap or draw on the picture, press "Follow through the clip". Then put things on it: stickers, a picture, a text, an existing layer, a blur or pixel patch, a spotlight, another effect; keep it in the middle; or let the clip's mask follow. On a text, sticker, picture or patch the same panel makes that layer follow the video under it.

| File | Does |
| --- | --- |
| `web/src/ai/track/worker.ts` | reads the clip once, runs the trackers, answers with places over time |
| `web/src/ai/track/reader.ts` | small upright copies of the pictures, forwards or backwards |
| `web/src/ai/track/spots.ts` | from a model's points to a middle, size and turn; steadying |
| `web/src/ai/track/lib/*` | the trackers themselves, unchanged from the model folder |
| `web/src/core/follow.ts` | from places in the file to keys on the canvas: trims, speed, zoom, mirror, cuts, gaps. No models, no screens |
| `web/src/ui/track/*` | the panel, the frames on the preview, the one job at a time |

- **Keys.** Written for the pictures the project draws, then thinned so that nothing is off by more than 0.25% of the canvas's shorter side. A cut gives a "hold" key, so nothing slides across it.
- **Out of sight.** Followed things hide (opacity keys) unless they have a fade of their own. A patch that hides a face never disappears; it moves evenly to where the face is seen next.
- **Several people.** Faces: all are followed at once, so choosing another needs no new run. After a cut nothing can tell who is who: the panel marks the place and asks. Objects have to be marked again after a cut.
- **Correct it.** Drag the layer right at the first wrong picture, then "Follow again from here": keys before stay.
- **Weak phones** look at every second picture of a 480 pixel copy. The gaps are filled in.
- Results are remembered until the page closes; the keys stay in the project (`clip.follow` says what they came from).

Models: `web/public/models/tracking` (9 MB, in git), fetched on first use of each tool, then kept by the service worker (`LATER` in `vite.config.ts`).

## Cutting out an object (Cut out panel, "Any object")

Draw a frame around the object (best) or tap it, add or take away with more taps, see the kept part stay bright at once, then run it through the clip. The outline (64 or 128 cells square per picture, 16 steps, deflate) is a project file of kind `matte`, on `clip.matte`; `web/src/engine/matte.ts` reads it, and the compositor uses it in the place of the fast people mask. So removing, a colour, a picture or a blur behind it work the same way.

The fast people cut-out stays the default. The object model runs at 256 on weak and middle devices (every 4th or 3rd picture) and at 512 on strong ones (every 2nd), and at 512 for single pictures on all but weak ones; between them the outline goes evenly. Small holes the model was unsure about are filled.

Its files (42 MB, both sizes; a device fetches 21 MB) are not in git:

```
cd web && node tools/cutout-pack.mjs --from=/path/to/epic-cut-models/cutout
```

copies them to `web/public/models/cutout` and checks them against `manifest.json` there. Without them the tool says that it could not be loaded; everything else works.

## Tests

`npx vitest run tests/follow.test.ts tests/matte.test.ts`; `tests/e2e/run.mjs '^2[89]'`; `tests/track/make.mjs` draws the test videos with known paths, `tests/track/measure.mjs` prints the errors in pixels.

Measured on the build computer (4 cores shared with other work, software graphics), 720 x 1280 videos of 5 seconds, in pixels of that size:

| | typical | 95% | worst | keys for 5 s |
| --- | --- | --- | --- | --- |
| face | 1.7 | 3.4 | 5.3 | 57 |
| eyes | 1.3 | 2.6 | 3.0 | 58 |
| object, one mark, up to a cut | 4.0 | 8.2 | 8.5 | 18 (2.5 s) |
| object, two marks, 4 s | 8.1 | 16.7 | 22.2 | 32 |
| head of a half figure (Body) | 5.4 | 13.7 | 15.7 | 64 |
| middle of a half figure (Body) | 33 | 79 | 84 | 61 |

| Milliseconds per picture | high profile |
| --- | --- |
| face / object / body | 57 / 35 to 42 / 69 to 79 |
| cut-out 256 / 512 | 650 to 850 / 1640 to 1750 |

All in, 5 seconds of face take 7 to 11 s on the high profile, 13 s as an iPhone, 24 s on the low one. The outline of a car over 1.2 s is about 1 kB. Of the car's red 85 to 99% was kept. Memory of these runs was not measured in the browser; the model folder's own figures are about 300 MB for faces and objects and 500 to 650 MB for the cut-out.

## Limits

- Not tried on a real phone, and only on moved pictures and an emoji, not on filmed people. The people in the tests are one public domain portrait.
- Following a body needs the hips in the picture. For a half figure use Face, or Body with Head.
- The object tracker can drift onto something alike. A second mark helps.
- At 256 a part of a large thing can be missing: tap it. Small things in a wide picture get soft edges, because the model sees the whole picture and not the place around them.
- The cut-out runs on the processor only. The graphics chip (WebGPU) would be several times faster and is not switched on, because it could not be tested here.
- An outline covers the part of the clip that was cut out. If the clip is made longer afterwards, choose the object again. There is no drawn outline around the object yet.

## Licences

YuNet face finder: MIT, Shiqi Yu. Face points, body finder and points (Google MediaPipe), object tracker (OpenCV VitTrack), EdgeTAM cut-out (Meta): Apache 2.0. Texts are in `web/public/models/tracking/licenses`. Only number formats were changed. Test portrait: NASA, public domain.
