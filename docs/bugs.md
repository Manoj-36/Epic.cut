# Known bugs

Only what is still open. Checked on 23 December 2026 on branch `pace`, by hand through every tool on a 390 by 716 touch screen and on 1366 by 860, and by the tests. When one is fixed, delete it here. Every fixed bug has a test that guards it, in `web/tests` or `web/tests/e2e/scenarios`.

| # | Bug | Weight |
| --- | --- | --- |
| 1 | After splitting a clip with a speed curve on an overlay track, the halves can overlap by up to 3 ms, because each half works out its length from its own table | low |
| 2 | Colours of a video can shift by about 2 of 255 between the two ways a frame is copied to the graphics chip (`partly` in `compositor.ts`). Which way is used depends on a time measured at the start | low |
| 3 | Inside a page that refuses downloads and offers no way of its own to save, the app cannot find out that nothing was saved. It says where to look and what to do instead | low |
| 4 | A song longer than the film makes the whole project longer: the export ends with a black picture while the song plays on. Nothing says so before the export | middle |
| 5 | A 4K video needs up to a second before it first moves on a slow device without a video chip, because the first frames are timed in both ways of copying (`partly`) | low |
| 6 | Undo and redo clear the selection, so an open tool panel closes or changes | low |
| 7 | A project made from a template starts with one or two steps to undo; undoing them leaves an empty project | low |
| 9 | On the `low` profile the page stands still for 500 to 670 ms while it starts (`90-robust/startup` allows 400). Measured on a busy machine, the same before and after the work of 24 December; to be repeated on a quiet one | middle |
| 8 | Sound files chosen while filling a template are kept in Media but nothing says so | low |
| 10 | Seen once on a PC under very heavy load, not repeated since: after Effects, Eyes and face, Flame eyes the tile of Flame eyes stayed black in the list, while the same picture beside the settings was right. The drawing of all these tiles is sound by itself (every effect for people, five moments each) | low |
| 11 | After choosing two videos on the iPhone profile the preview stayed black for about 30 s, with 40 jobs waiting for 4 cores. To be timed on a quiet machine | middle |
| 12 | An empty caption shows its four handles in one heap on the picture until something is typed | low |

## To be watched on real phones

- **Ten videos on top of each other** open a decoder each (12 seen). Cheap phones have fewer. Layers that are fully hidden no longer count, small ones do.
- **Jumps** to the far end of a file with one keyframe in 20 seconds take 1.2 to 2.2 seconds here at worst (load 8 to 10), about a third less than before. A stand-in picture shows at once, and the light copy made during a rest ends the wait. `70-play/scrub` allows 2.5 seconds for this one file.
- **When a phone takes the graphics chip away**, the test pretends it (`90-robust/graphicsLost`). Real phones may do more.

## Found by hand on 23 December and fixed

The preview on a PC broke thin lines into dashes and smeared leaves (found by the owner). See `performance.md`, A sharp preview.

A sticker or a title that flies in could not be seen after it was added. Dragging the edge of a clip in the middle of its height on a computer did nothing, because the cut button lies there. With the device full the sign still said everything was saved, the message offered no way out, and the file was not tried again. Sideways, the running time ran under the Play button. A panel left open was still open on the next visit. All are guarded by `97-walk`.

## Found by walking through the new parts on 25 December and fixed

Guarded by `99-new-parts`. On a phone: the strength of an effect had a slider of 77 points; the settings of an effect lay over all groups with no way on, and showed only the first of its ways; the chosen group slid out of its row; two rows of buttons left half a row of transitions in sight; "Project 1" was cut; numbers were cut in their boxes; after choosing videos only the tools of one clip were to be seen; the tools of a clip opened while the picture showed another one. Everywhere: Close-up called 1.7x sharp and named 1.6x as the most; Nearer or farther in 3D space showed numbers like -179; words in 3D space had to be deleted by hand first; an effect for people looked for them in the chosen clip, not in the one on the screen.

## Found on virtual phones on 24 December and fixed

- **A paused clip stayed blank on Android** until Play, after it was trimmed or jumped past a later keyframe, and the cut-out screen was black. Chrome there never gives a picture again from a decoder that was reset before its first one came out. `FrameSource.restart()` now closes such a decoder and opens another (`owes`, `letGo` in `media.ts`); a decoder that has shown something is reset as before. A decoder is also closed when a file can no longer be read, which was forgotten. Guarded by `web/tests/decoder.test.ts` and `06-phones/jump`, both with a stand-in for the silent decoder. Twenty quick jumps take as long as before (`hd.mp4`, median about 240 ms against 305 ms), with one decoder open.

- **Projects and files were not kept on an iPhone with iOS 18.6** (seen under test, which acts like a private tab): Safari there refuses a Blob in IndexedDB and refuses writing private files. Covers are now stored as numbers, and a cover that is refused never stops the project. Files that the private folder refuses are stored in the database in pieces of 4 MB, up to 300 MB each; read back they are ordinary files again, but a phone may hold them in memory, so larger ones are not kept this way. Where nothing at all is taken, Home says it once, before any work, with the way out (an ordinary tab, or a backup), and editing goes on. A fault in the middle of the work is said once, not every five seconds, and saving goes on by itself when it works again. What older versions kept still opens. Guarded by `06-phones` (`blobsRefused`, `nothingKept`, `stopsKeeping`, `oldKeeping`).
- **A page closed while its project was still opening came back at Home**, because that looked like a crash. Leaving in the ordinary way no longer counts as one (`06-phones/leftWhileOpening`).
- Still open, seen once on an iPhone 17 and not understood: after playing to the end, the handles of the first clip lay over the second clip's picture. By the code they are hidden outside the clip's time.

- **The screens talked about models and technique.** The rule and its place for names are in `brand-and-ui.md`, Words; guarded by `web/tests/plainwords.test.ts` and `98-words`.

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
