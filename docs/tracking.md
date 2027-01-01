# Following

Everything here runs on the device, once over a clip, in a worker of its own. What comes out is ordinary: keys anybody can move, effect layers. Playing it back costs nothing extra. The models know where a face is, not whose it is. No faces, points or pictures are stored.

## Following (Follow panel)

On a video: choose Face, Body, Hands or Object, tap or draw on the picture, press "Follow through the clip". Then put things on it: stickers, a picture, a text, an existing layer, a blur or pixel patch, a spotlight, another effect; keep it in the middle; or let the clip's mask follow. On a text, sticker, picture or patch the same panel makes that layer follow the video under it.

| File | Does |
| --- | --- |
| `web/src/ai/track/worker.ts` | reads the clip once, runs the trackers, answers with places over time |
| `web/src/ai/track/reader.ts` | small upright copies of the pictures, forwards or backwards |
| `web/src/ai/track/hands.ts` | finds hands, puts 21 points on each, says which pieces are the same hand |
| `web/src/ai/track/bar.ts`, `stick.ts` | something long and thin, such as a stick: as a straight line, see below |
| `web/src/ai/track/thing.ts` | an object by its outline: the cut-out's model a few times a second, the light tracker between |
| `web/src/ai/track/ride.ts` | something marked on a person rides along on the nearest bone: a trunk always, a hand or a cap while its outline is lost |
| `web/src/ai/track/spots.ts` | from a model's points to a middle, size and turn; steadying |
| `web/src/ai/track/lib/*` | the trackers themselves, unchanged from the model folder |
| `web/src/core/follow.ts` | from places in the file to keys on the canvas: trims, speed, zoom, mirror, cuts, gaps. No models, no screens |
| `web/src/ui/track/*` | the panel, the frames on the preview, the one job at a time |

- **Keys.** Written for the pictures the project draws, then thinned so that nothing is off by more than 0.25% of the canvas's shorter side. A cut gives a "hold" key, so nothing slides across it.
- **Out of sight.** Followed things hide (opacity keys) unless they have a fade of their own. A patch that hides a face never disappears; it moves evenly to where the face is seen next.
- **Several people.** Faces: all are followed at once, so choosing another needs no new run. After a cut nothing can tell who is who: the panel marks the place and asks. Objects have to be marked again after a cut.
- **Hands.** The palm finder looks at the whole picture and at squares of its shorter side, all of them at the start of a shot, later one at a time. The points of one picture say where to look in the next. Up to four hands. A hand's side comes from the hand model and, where a person is seen, from the nearest wrist, counted over the whole piece, so one wrong answer changes nothing. With at most two hands in the picture a hand that leaves and comes back is the same hand again. Both are followed at once: changing between left and right needs no new run. Left and right are the person's own; in a mirrored selfie they are swapped.
- **Small or dark hands** have no readable fingers. Then the wrists of the body model stand in (two body models together, except on weak devices). Only the whole hand can be followed there; the panel says so. A hand behind the body keeps its guessed place, it is not hidden. When the hands seen do not fit the body, the body is not listened to.
- **Objects.** The outline model (EdgeTAM at 512, the cut-out's own files, 25 MB on first use) looks twice a second, four times while the thing is lost. The drawn frame moves, grows and, for long things, turns with the outline. Weak devices, and any device where that model does not load, use the light tracker alone.
- **Things on a person.** The body models look at the marked picture too. When the mark lies on somebody, its place is written down against the nearest bone (15 looks a second). A trunk, a thigh or a backpack has no outline that stays its own, the whole person is taken for it sooner or later: these follow the bone alone. A hand, a head or a cap keeps its outline; when that is lost, it is looked for at the bone first, and the bone stands in for it, but only if the thing was on that bone before and after the gap and the joints show. At the end of a clip it stands in for 1.5 seconds at most. A thing that is thrown or put down is not on its bone any more and is left alone.
- **A bare hand, marked with Object.** When the frame lies on a hand, is no larger than one, and a hand is read in it or most of the outline has the colour of skin, the hand finder follows it. A cup or a phone in the hand keeps its own outline.
- **Correct it.** Drag the layer right at the first wrong picture, then "Follow again from here": keys before stay.
- **Weak phones** look at every second picture of a 480 pixel copy. The gaps are filled in.
- Results are remembered until the page closes; the keys stay in the project (`clip.follow` says what they came from).

Models: `web/public/models/tracking` (30 MB, in git), two of them packed with gzip, fetched on first use of each tool, then kept by the service worker (`LATER` in `vite.config.ts`).

Cutting out a person or thing: [cutout.md](cutout.md).

## Tests

`npx vitest run tests/follow.test.ts`; `tests/e2e/run.mjs '^28'`; `tests/track/make.mjs` draws the test videos with known paths, `tests/track/measure.mjs` prints the errors in pixels; `tests/track/stick.mjs` makes clips of somebody with a stick and says how often each end is right (no browser needed).

Measured on the build computer (4 cores shared with other work, software graphics), 720 x 1280 videos of 5 seconds, in pixels of that size:

| | typical | 95% | worst | keys for 5 s |
| --- | --- | --- | --- | --- |
| face | 1.7 | 3.4 | 5.3 | 57 |
| eyes | 1.3 | 2.6 | 3.0 | 58 |
| object, one mark, up to a cut | 4.0 | 8.2 | 8.5 | 18 (2.5 s) |
| object, two marks, 4 s | 8.1 | 16.7 | 22.2 | 32 |
| head of a half figure (Body) | 5.4 | 13.7 | 15.7 | 64 |
| middle of a half figure (Body) | 33 | 79 | 84 | 61 |

### On filmed footage (23 December)

The share of hand-checked moments where the followed place is within 5% of the picture's shorter side. Places were marked by eye before anything was tuned. The owner's hiking clip (32.5 s, private, not in the repo; 40 moments): see [scores.md](scores.md). There the hands are about 25 pixels large and dark; nearly all of their places come from the wrists of the body models, not from finger points. Of 14 moments where the right hand was hidden, it was still placed at 13. A hand seen from its first picture on needs a moment: 0.0 s was wrong for the left hand.

Other footage, for measuring only, not in the repo: three clips of the Nepali Sign Language videos (CC BY 4.0, Titung on Hugging Face), 58 moments; 120 photos of HaGRID (CC BY-SA 4.0, 30k sample by cj-mills). These clips were run outside the browser with the same code. Not measured: hands that touch or overlap on film, gloves, faces on film.

**Things marked on the man with Object, 24 December** (same clip, one mark at 0.8 s, within 36 of 720 points):

| | before | now | not placed | shown while hidden |
| --- | --- | --- | --- | --- |
| middle of the trunk | 72.5% | 87.5% | 1 of 40 | 0 of 1 |
| head | 92.5% | 97.5% | 1 of 40 | 0 of 1 |
| left hand | 77.1% | 91.4% | 3 of 35 | 2 of 6 |
| right hand, holding the stick | 3.7% | 33.3% (before the hand finder took over, see below) | 8 of 27 | 5 of 14 |

*What the trunk's number means.* The list names the middle of the trunk, judged by eye in each picture; the app carries along the spot that was marked. At 0.8 s he is close to the camera and the frame lies a third of the way down his trunk; later the list marks a little lower than that, so nearly all that is left is one steady difference of 21 points, with 9 around it. Marked at each of the 40 moments in turn, the same bones gave 93.4% on average, 40 at worst.

*26 December, in the app, the whole clip:* 100% of 40 moments and 100% of 12 others (87.5 of 40 the morning before). The place now goes 85% of the way to the middle, and a quick swing of the camera, as when he comes back into the picture at 32 s, is no longer taken for a wild answer (`sane` in `ride.ts`).

*Since 25 December* a frame around the whole of a trunk leans on shoulders and hips: nobody draws such a frame to the point, so within the first ten looks (a second) the place goes 85% of the way (half of it until 26 December) to the middle of the trunk, 45% of the way from shoulders to hips. A badge or a pocket, a smaller frame, stays where it was put. The old mark now gives TRUNKAPP, marks at the 40 moments 96.1% on average and 92.5 at worst. The 45% comes from this man; on 12 other moments marked by eye before the measuring both ways give 100%.

The outline of a frame around a trunk takes the whole person sooner or later. The outline of a hand likes to run over onto the sleeve or the body; what is several times too large at once, or is found again away from the bone it had been on, is thrown away. A thing that leaves a hand just while its outline is lost is therefore not found again: mark it again. For the hands themselves, Hands is better.

### Sticks, poles, bats

A stick is two or three cells wide in an outline and was lost all the time. When the outline of the mark is seven times longer than wide, it is followed as a straight line instead:

1. Ten times a second all straight thin lines of the picture are found: points that differ from both sides vote for the line they lie on. The true stick is the best line of the whole picture in most pictures.
2. When all are known, the one way through them that belongs together is chosen (place, direction, colour, how well it is seen). So a moment behind a leg is not the end, and a wrong line has to be good for long to win.
3. In every picture the line is put exactly into place, and followed to both ends point by point, because real sticks bend.

His hiking clip, 33 moments checked by hand: 60.6% before, 90.9% now, typical distance 3 points of 720, shown while hidden twice in 8. The result is the same wherever it is marked (four different moments: 91% each). It takes 85 ms a picture instead of 133 on the build computer. Things can hold on to all of it, its upper or its lower end.

**In the hand.** The body model says where the hands of the person with the stick are. A line that lies in a hand is preferred, and what was gone for a while comes back in the hand, wherever that is by then.

**The held end.** A sleeve or an elbow hides a stretch of the stick, and it goes on above the hand. So when a hand is near one end most of the time, what lies along the line beyond that end is read cell by cell (thin, seen from both sides, in the stick's own colours), and a piece after a gap counts if the hand is in the gap or below it and the piece does not reach far past the hand. One picture says little: the best way of that end through all pictures is chosen, beginning where the drawn frame ends. It does not end below the hand, and the further beyond the hand, the more has to be seen of it. When the forearm goes on along the line, what is seen there is the arm: the hand is the end then. A hand that is not seen for a moment is still there; without any hand nothing is bridged, grass and shade look like more stick too easily.

**The free end** lies in grass and shade, where a hundred thin short things look a little like more stick (`lane` in `bar.ts`, `freeEnd` in `stick.ts`).

1. In every picture the stretch around the end is laid straight along the stick and softened along it over 28 points of 720: a blade of grass fades, what goes on in this direction stays. Then the one smooth way along it that differs most from both sides is taken, at three widths, because the stick comes nearer and goes away.
2. What the stick looks like, and what lies beyond its end, is learned from the clip itself: how clear a cell of two points is against both sides, and how like the stick's own inner part in colour, each counted before and beyond the end. Half of it counts the whole clip, half the two seconds around, since the ground changes on a walk.
3. With that the best way of the end through all pictures is chosen; from the better way it learns again; three rounds. In the first round the stick's look is taken from further in, because the line that was found may run far out into the grass.
4. The marked picture is known: the end is where the frame ends, or where the tap was, and stays there.

No gap is bridged: a stretch of shade as dark as the stick still cuts the end off.

**A spot that was hidden, blurred or turned.** The follower (`point.ts`) goes from picture to picture and may lose its way. So eight times a second a small network, LocoTrack-S, compares the picture with the mark itself (`dots.ts`, its sums in `net/spots.ts` and `net.c`), and 32 looks are settled together, forth and back in time. Where both agree within 2.5% of the picture, the follower counts, it is the finer one. Where they do not, the follower starts again from the look. What the network calls hidden is hidden, unless the follower sees it within 6% of the same place. Not on weak phones, and not where the first looks take longer than 0.7 seconds each: a look takes about a quarter of a second on one thread of the build computer. If the file cannot be loaded, the follower works alone as before.

Measured on the 30 clips of TAP-Vid DAVIS, up to four points each, marked where they first show, places within 8 of 256 points (`AJ` is that test's own measure):

| | shown and on the spot | wrongly shown | AJ |
|---|---|---|---|
| follower alone | 67.3% | 12.2% | 47.3 |
| with the network | **80.8%** | **8.6%** | **56.4** |

**A point on an end.** An end has nothing to hold on to, the ground behind it changes all the time. When the spot tapped with Custom point is the end of something thin and straight, the whole of it is followed and the point stays on its end. Not on weak devices, and not when the thing is found in less than 40% of the pictures: then the spot is followed as any other. When the tap lies a little beyond what was found, one smooth, clear way has to lead to it.

**Measured, night of 24 December.** Outside the browser, with the same code and pictures, marked at four different moments, within 48 of 720 points. "New moments" are 16 others of his clip, marked by eye before anything was changed and not looked at for tuning; "made-up" are clips of `tests/track/stick.mjs` with known ends (seeds 21 to 26, never used for tuning).

| | his 33 moments, before | now | 16 new moments, before | now | made-up, before | now |
| --- | --- | --- | --- | --- | --- | --- |
| right line found | 88.6 | 90.9 | 87.5 | 93.8 | 72.7 | 76.3 |
| held end | 72.0 | 90.9 | 62.5 | 81.3 | 57.1 | 68.2 |
| free end | 62.5 | 64.4 | 67.5 | 70.0 | 38.0 | 48.6 |
| free end, morning of 25 December | | 76.0 | | 75.0 | | 53.9 |

**The free end was marked a second time**, on 25 December, before anything of that morning was tuned: enlarged pictures with a ruler and nothing found shown in them. Most marks moved by a few points, four by 33 to 50 (0.8, 14.4, 21.6 and 30.4 s: the stick went on, or had ended earlier, than the first list said). At 0.8 s it goes on 47 points beyond the old mark, so "it goes on past the tap into the grass" was right: the tap was not on the end. Against this second list, marked at four moments: 67.0% of 25 before, 86.0% now; on the 16 new moments 63.6% of 11 before, 75.0% now. Both lists are given everywhere, the first one unchanged. Made-up clips that were never used, not even for looking (seeds 31 to 36, without 33): 68.5 before, 70.4 now. On the clips 21 to 26 the upper end fell from 68.2 to 64.5: in two of them the wrong end is taken for the held one.

Of 10 moments with the stick hidden, a line is shown at 5 (4 before).

**A hand marked with Object** now goes to the hand finder. Reckoned outside the browser at 10 pictures a second, with the same mark at 0.8 s: right hand 88.9% of 27 moments (33.3 before), left hand 94.3% of 35 (91.4 before). It is also shown at nearly all moments when the hand is hidden, as Hands does.

**In the app, the whole clip, 25 December:** right hand marked with Object 96% of 27 moments, left hand 97% of 35, stick 97% of 33, middle of the trunk 87.5% of 40. Ends through Object, within 48 of 720 points: upper 91% of 33, lower 73% of 26. **Custom point on the upper end: 76% of 33** (0 before): it goes over to the stick finder now. It did not in the first try because both ends were marked at once and one that failed took the other down with it; each is judged by itself now. Custom point on the lower end is still lost: the finder sees the stick go on into the grass, 61 points past the tap.

**Short pieces in the hand, 25 December, noon.** Where grass or a leg leaves no whole line, short lines that run down from the hand are looked for, and those that stay in it alike from look to look fill the stretch (`pieces` and `filled` in `stick.ts`); its colour is learned from the moments where the whole stick shows. The stick is now found at 6.4 and 12.0 s. Reckoned outside the browser, **not yet run in the app**, marked at 0.8, 8.0, 17.6 and 28.8 s, against the second list of marks, within 48 of 720 points: lower end 84, 92, 92 and 92% of 25 (mean 90, 86 before); upper end 88, 100, 100 and 97% of 33 (mean 96.2). On 16 and 11 moments that were not used: upper end 81, lower end 80 (75 before). With the stick hidden a line is still shown at 4 of 8. Marked at 0.8 s, as in the app's test, it is the weakest of the four (lower 80, upper 85 before); why is not known yet.

Made-up clips that were never used (seeds 41 and 42): the same with and without it, lower end 53 and 88, so only his clip shows a gain.

**Swings behind a leg, 26 December.** Three faults, seen in the pictures where it was wrong:

- When the stick swings behind a leg or an arm, what is left of it is short and in the shade: too little to be chosen among all lines of a picture. From both rims of such a stretch it is now followed on (`onward` in `stick.ts`): a line that goes through the place where it is held, turns no faster than a hand turns it and has its colour when light and shade are left out (`tint`), so the edge of a blue sleeve is not taken for it.
- Between two looks far apart anything short was taken for the stick. Now a quarter of the expected length has to show, else it counts as hidden.
- The free end of a short piece could be placed before the piece began, and the pictures around it were pulled along.

- At the rim of a stretch the pictures of one side alone pulled a moving end along (`calm`): the same number before and after counts now.

Reckoned outside the browser with the same code and pictures, marked at 0.8, 8.0, 17.6 and 28.8 s, within 48 of 720 points, second list of marks: upper end 99.3% of 33 on average, lower end 96.0% of 25; on the 16 and 11 other moments upper 93.8 (81.3 before), lower 100 (81.8 before). Those other moments were looked at this time to find the faults, so they are no longer unused. Eight more, marked by eye before anything was compared: each end is right at 4 of 5, as before; at 18.0 s the lower end is further off than it was (80 points, 50 before), at 22.8 s the upper one is off by 53; with the stick hidden nothing is shown at 3 of 3 (1 of 3 before). In the first list a line is shown at 1 of 8 hidden moments (4 before). Custom point on an end, three marks: upper 97.0 (90.9 before), lower 96.0 (85.3 before).

Tried and left out: guessing a hand that is not seen from where it was before and after (upper end one moment worse), and less caution above the hand while it is not seen (another moment lost). With the forearm before the hand the upper end is still sometimes put at the elbow.

Tried and left out: keeping the lower end near the place where the line was seen to stop (no gain at three strengths), and holding on to the expected line where only a short one is seen (upper end better by one unused moment, lower end worse by three when marked at 17.6 s). A fixed length was looked at too: seen from behind, the visible stick is between 0.6 and 1.7 times the size measured for the person, because it swings towards and away from the camera and its end is in the grass, so the length alone does not say where the end is.

A tap on an end is known as one at 56 of 66 checked ends (49 before; upper 25 of 33, lower 31 of 33), and 6 of 195 taps on other things were taken for one (5 before).

Drawn hands (`track-hands.mp4`), through the whole app: 0.8 pixels typical, 15 at worst, also while the hands cross.

Time on the shared build computer, in the browser: hands 265 ms a picture on the strong setting, 168 on the weak one; objects by outline 113 to 169 ms, against 28 to 48 with the light tracker. The computer was busy with other work, so these are upper figures.

| Milliseconds per picture | high profile |
| --- | --- |
| face / object / body | 57 / 35 to 42 / 69 to 79 |

All in, 5 seconds of face take 7 to 11 s on the high profile, 13 s as an iPhone, 24 s on the low one. Memory of these runs was not measured in the browser; the model folder's own figures are about 300 MB for faces and objects.

## Limits

- Not tried on a real phone, and only on moved pictures and an emoji, not on filmed people. The people in the tests are one public domain portrait.
- Following a body needs the hips in the picture. For a half figure use Face, or Body with Head.
- The object tracker can drift onto something alike. A second mark helps.

## Licences

YuNet face finder: MIT, Shiqi Yu. Face points, body finder and points (Google MediaPipe), object tracker (OpenCV VitTrack): Apache 2.0. Custom point (LocoTrack-S, Seokju Cho and others, Korea University and Adobe Research): Apache 2.0, stored in 8 bits by `tools/convert_dots.py`. Texts are in `web/public/models/tracking/licenses`. Only number formats were changed.

Hands (Google MediaPipe Hand Landmarker, full, Apache 2.0): the originals are in [litert-community/MediaPipe-HandLandmarker-Full](https://huggingface.co/litert-community/MediaPipe-HandLandmarker-Full), the ONNX form from [madihoang0310/rfy-hand-landmarker-full-onnx](https://huggingface.co/madihoang0310/rfy-hand-landmarker-full-onnx) (Apache 2.0), weights put back into 16 bits as in Google's file. Checked against Google's own .tflite on 20 pictures: at most 0.0005 of a pixel apart. `hand-finder.onnx` 2.3 MB, `hand-points.onnx` 5.5 MB; `body-points-full.onnx` 6.4 MB is the larger body model of the model folder. OpenCV's ONNX palm finder was not used: its numbers differ from Google's. The drawn test hands are our own. Test portrait: NASA, public domain.
