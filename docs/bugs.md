# Known bugs

Only what is still open. Checked on 23 December 2026 on branch `pace`, by hand through every tool on a 390 by 716 touch screen and on 1366 by 860, and by the tests. When one is fixed, delete it here. Every fixed bug has a test that guards it, in `web/tests` or `web/tests/e2e/scenarios`.

| # | Bug | Weight |
| --- | --- | --- |
| 2 | Colours of a video can shift by about 2 of 255 between the two ways a frame is copied to the graphics chip (`partly` in `compositor.ts`). Which way is used depends on a time measured at the start | low |
| 3 | Inside a page that refuses downloads and offers no way of its own to save, the app cannot find out that nothing was saved. It says where to look and what to do instead | low |
| 5 | A 4K video needs up to a second before it first moves on a slow device without a video chip, because the first frames are timed in both ways of copying (`partly`) | low |
| 9 | On the `low` profile the page stands still for 500 to 670 ms while it starts (`90-robust/startup` allows 400). Measured on a busy machine, the same before and after the work of 24 December; to be repeated on a quiet one | middle |

## To be watched on real phones

- **Ten videos on top of each other** open a decoder each (12 seen). Cheap phones have fewer. Layers that are fully hidden no longer count, small ones do.
- **Jumps** to the far end of a file with one keyframe in 20 seconds take 1.2 to 2.2 seconds here at worst (load 8 to 10), about a third less than before. A stand-in picture shows at once, and the light copy made during a rest ends the wait. `70-play/scrub` allows 2.5 seconds for this one file.
- **Cut out: a stick that leaves the picture** and comes back is sometimes not taken up again. Put off on 1 January, to be done when Cut out is worked on next.
- **Cut out of one person alone on a computer**: edge 86, was 90 at the finer size. Put off on 1 January. One way to try: the finer size only for the edge.
- **A photo with several points, cut out anew on a computer** from the saved points, gives 96% of the outline seen while tapping, not all of it (`29-cutout/taps`): the windows looked at on the way differ a little. Videos and phones: the same outline.
- **When a phone takes the graphics chip away**, the test pretends it (`90-robust/graphicsLost`). Real phones may do more.

## Found by hand on 23 December and fixed

The preview on a PC broke thin lines into dashes and smeared leaves (found by the owner). See `performance.md`, A sharp preview.

A sticker or a title that flies in could not be seen after it was added. Dragging the edge of a clip in the middle of its height on a computer did nothing, because the cut button lies there. With the device full the sign still said everything was saved, the message offered no way out, and the file was not tried again. Sideways, the running time ran under the Play button. A panel left open was still open on the next visit. All are guarded by `97-walk`.

## Found on ten virtual phones on 26 December and fixed

One video edited with every tool, and every button pressed that a finger can reach (`98-edit`, `98-every`, about 600 presses on a phone).

- A picked animation went on playing through the whole film. It stops after its own part now (`playPart` in `Anim.tsx`).
- "Preview 40%" lay on the time and the full screen button. It lies on the picture now.
- Messages lay on the buttons of an open panel. They stand at the top while a panel is open.
- A long list ("Hide, lock") ran out of the top of a small screen, with Done out of reach.
- Android's own row "Copy, Share, Select all" stayed on the screen after a text field was gone (`ui/letgo.ts`).

- **Opening Export could close the page on a phone with 2 GB.** The window asked the browser 20 things about sizes and kinds at once, and a browser builds a whole encoder for each: 980 MB for a moment. They are asked one at a time now, away from the page, and 2K and 4K WebM are answered by the 1080 one: 140 to 170 MB (`engine/sizes.ts`, guarded by `tests/sizes.test.ts`).

Not the app: with the system images of Android 13 and 14 the whole virtual phone, not only the browser, shut itself down at the end of the 3D text test (`33-space/surface`), six times of six, also with 4 GB of memory. The same two small phones with 2 GB and the image of Android 15 pass, with 740 MB free at worst.

Still open: on the largest virtual Android (Android 16, Chrome 133 of early 2025) the tab was ended twice in some 1500 presses, each time by the same check inside Chrome's own media thread, with 3.5 GB of memory free. The same presses ran through in the next round. Not seen on the other phones.

## Found by walking through the new parts on 25 December and fixed

Guarded by `99-new-parts`. On a phone: the strength of an effect had a slider of 77 points; the settings of an effect lay over all groups with no way on, and showed only the first of its ways; the chosen group slid out of its row; two rows of buttons left half a row of transitions in sight; "Project 1" was cut; numbers were cut in their boxes; after choosing videos only the tools of one clip were to be seen; the tools of a clip opened while the picture showed another one. Everywhere: Close-up called 1.7x sharp and named 1.6x as the most; Nearer or farther in 3D space showed numbers like -179; words in 3D space had to be deleted by hand first; an effect for people looked for them in the chosen clip, not in the one on the screen.

## Second walk on 25 December, fixed

Also in `99-new-parts`, and `tests/ops.test.ts`.

- **The export window** stood still for more than two seconds on a phone, because the browser was asked 20 times what it can write. A worker asks now, once (`askEncode` in `engine/sizes.ts`). The levels of H.264 were worked out from pixels only, so 2K was never offered and a tall recording (1080 by 2340, or any size a little taller than 9:16) got only 480p and 4K.
- **A song longer than the film** made a black ending. Adding one offers "End it with the video", and the export window says how long the black part is, with a button to end there. Nothing is cut by itself, old projects stay as they are.
- **The preview after an import**: 0.6 s at a load of 10 with two videos (it had been 30 s with 40 jobs waiting). When it takes longer than 0.7 s the stage says that the picture is coming (`waits` in `ui/player.ts`).
- **A black tile for a chosen effect** (seen as Flame eyes): moving tiles rest while the film plays, and one chosen before its picture had come showed nothing. One failed picture also ended the movement for good.
- **The card "Getting your files"** came after a small file was already in, and then stayed. In windows with steps it lay on the button or on the progress.
- **Halves of a clip with a speed curve** on an overlay track could overlap by a few thousandths of a second once their length was worked out anew: the correction changed a speed that a curve does not use.
- After Match edit or a template a phone showed only the rows above the film. The name given to a new project was a step to undo, and undoing a template chosen on the first screen left an empty project. An empty caption had handles. "Project 1" was cut at 360 points. Podcast on a phone's first screen says that it is for a laptop before one taps it.

## Found on virtual phones on 24 December and fixed

- **A paused clip stayed blank on Android** until Play, after it was trimmed or jumped past a later keyframe, and the cut-out screen was black. Chrome there never gives a picture again from a decoder that was reset before its first one came out. `FrameSource.restart()` now closes such a decoder and opens another (`owes`, `letGo` in `media.ts`); a decoder that has shown something is reset as before. A decoder is also closed when a file can no longer be read, which was forgotten. Guarded by `web/tests/decoder.test.ts` and `06-phones/jump`, both with a stand-in for the silent decoder. Twenty quick jumps take as long as before (`hd.mp4`, median about 240 ms against 305 ms), with one decoder open.

- **Projects and files were not kept on an iPhone with iOS 18.6** (seen under test, which acts like a private tab): Safari there refuses a Blob in IndexedDB and refuses writing private files. Covers are now stored as numbers, and a cover that is refused never stops the project. Files that the private folder refuses are stored in the database in pieces of 4 MB, up to 300 MB each; read back they are ordinary files again, but a phone may hold them in memory, so larger ones are not kept this way. Where nothing at all is taken, Home says it once, before any work, with the way out (an ordinary tab, or a backup), and editing goes on. A fault in the middle of the work is said once, not every five seconds, and saving goes on by itself when it works again. What older versions kept still opens. Guarded by `06-phones` (`blobsRefused`, `nothingKept`, `stopsKeeping`, `oldKeeping`).
- **A page closed while its project was still opening came back at Home**, because that looked like a crash. Leaving in the ordinary way no longer counts as one (`06-phones/leftWhileOpening`).
- **The handles of the first clip over the picture of the second**, seen once on an iPhone 17: exactly at a cut the picture is already the next clip's, but a clip counted as seen until its last edge. Now it has handles there only when nothing follows (`handled` in `ui/stage/shape.ts`).

- **The screens talked about models and technique.** The rule and its place for names are in `brand-and-ui.md`, Words; guarded by `web/tests/plainwords.test.ts` and `98-words`.

## Found on the owner's iPhone on 29 December and fixed

- **A 3D text was there only from some moment on, however far it was stretched**, and **it shook** after that moment. One cause for both: in a walk with somebody close to the camera and little ground in sight, the scan took the camera for standing still for a moment, and worked everything after it out up to a hundred thousand times too small. So the places before and after no longer belonged together (`Scene.whole` fell in two, and a layer is drawn only in the piece it was made in), and the tiny steps of the later part were lost when the file rounded them to five digits. It hung on which part of the clip was scanned: 10 of 47 pieces of 9 s of one walk. Now `solve.ts` begins every new picture also from where the camera would be if it went on as before, `level` measures places from both sides of every picture and puts the size of what follows right, a few shaken pictures no longer part a clip (`holds`), and the file keeps as many digits as the way of the camera needs (`digits`). Guarded by `tests/space-measure.test.ts` and `33-space/again`.
- **An older scan with this fault** is noticed when 3D text is opened (`slipped`) and asked for once more. What stood in it moves over to the new scan and looks as it did (`carried`); before, a new scan of a clip left its things behind in the old one.
- "Scan the video" said that it did not work while the place of a text was still being made finer.

## Found on the owner's iPhone on 28 December and fixed

- **A second 3D text repeated the cut-out person**, sheared and cut off, beside the real one. The people who walk in front of the first text were drawn after the sheet of the second had been set, so they were laid on it. See Drawing in `3d-space.md`; guarded by `39-layers/repeat`, which failed in all 36 ways before. The first repair passed on the build computer and broke the picture on a virtual iPhone and on Windows: `into()` tells the graphics chip that a drawing may be forgotten, and that one was still needed. Every test now paints such a drawing pink (`tests/e2e/lib.mjs`), so this slip shows everywhere.
- In the same mixes a text in front of a person was covered by them as soon as another text stood behind that person. Now everything keeps its place.
- **An overlay dragged above a text fell back below it**, because a layer could only stand among its own kind. Any order holds now, and there is a Layer button. Guarded by `39-layers/order` and `drag`.
- **The handles of a text lying flat on the ground lay on top of each other.** They keep apart now, however flat it is seen.

## What held up

- By hand on both screens: import, trim by finger, keys on the picture, speed curve, Kannada text, stickers, effects, filters, transitions, canvas, music, mask, crop, reverse, freeze, replace, moving to an overlay, following a face, a template from a video and filling it, the way for a reel link, export, 23 steps undone and redone to exactly the same project, turning the phone, a reload in the middle, no room left.

- Frame-exact picture at six speeds, all six speed curves, in reverse, across splits, freezes, two-frame clips and the same file three times at once.
- 1, 30, 120 and changing frame rates, a late-starting picture track, and a file with one keyframe in 20 s.
- Every exported frame is the right one, once: 150 of 150.
- Sound and picture in exports, measured with flashes and beeps: within 1 ms plain and over five cuts, 17 ms when trimmed off a frame edge, at most 18 ms at 2x, 13 ms at half speed.
- All effects, filters, masks, blends, transitions, animations, stickers and text styles draw with no WebGL error.
- 400 runs of 60 random edits keep the project sound.
- Nine rounds of import, play and delete: page memory steady at 18 MB, engine 22 to 26 MB, no decoder left open.
- Broken, empty and renamed files are refused in under 0.2 s.
- Kannada keeps its joined letters in every text animation tried.
