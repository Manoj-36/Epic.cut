# Known bugs

Most serious first. Found on 22 December 2026 on branch `tester` (engine of commit `6905849`), file and line numbers are from that commit. The right-hand note says what the same test did on a trial merge of the branches `speed` (0f6e4d0), `timeline` (b93308b) and `panels` (d8ab781), called "the merge" below. The effects catalogue was also tried on `effects` (0662e8a).

Every entry names the test that shows it: `node tests/e2e/run.mjs <name>` from `web/`, or `EPIC_BUGS=1 npx vitest run` for those marked *unit*. When one is fixed, delete it here.

| # | Bug | Weight | On the other branches |
| --- | --- | --- | --- |
| 1 | iPhone: export of a longer video is silent | critical | fixed on `speed` |
| 2 | Film-strip thumbnails stop after the first picture | critical | fixed on `timeline`, **still broken on `speed`**: the merge must keep `1` |
| 3 | `speed` only: a damaged stretch in a video freezes preview and export for good | critical | new there |
| 3a | `speed` only: waiting for the graphics chip slows playback to a crawl | critical, check on a phone | new there |
| 4 | Nothing works offline that was not used before the network went | critical | fixed on `speed`, tested on its build |
| 5 | Export can wait for ever (early cancel, engine crash) | high | fixed on `speed` |
| 6 | iPhone: videos have no waveform, so silence removal and beats do nothing | high | fixed on `speed` |
| 7 | Sound breaks up when drawing is slow | high | better on `speed`, not gone |
| 8 | 5.1 sound: speech disappears | high | fixed on `speed` |
| 9 | "Darken" paints black outside the layer | high | still there |
| 10 | After the phone takes the graphics chip away, background removal is broken | high | fixed on `speed` |
| 11 | Redo after importing a file loses the file | high | still there |
| 12 | Photos use 43 MB of memory each | high | fixed on `speed`: 78 MB for 12 instead of 512 |
| 13 | Trimming the start of an animated clip breaks the movement | high | still there |
| 14 | Long words and languages without spaces run off the picture | medium | still there |
| 15 | Phone turned sideways: the picture is 23 by 40 points | medium | fixed on `timeline` |
| 16 | A split that cannot happen destroys redo | medium | still there |
| 17 | Edits get slow on long projects | medium | still there |
| 18 | Playhead stays past the end when the project gets shorter | medium | still there |
| 19 | Splitting eased keyframes changes the movement | medium | still there |
| 20 | `panels` only: making video stills holds the page up | medium | new there |
| 21 | Space on a focused button plays instead of pressing it | medium | still there |
| 22 | Sound dips for 8 ms at every split | low | still there |
| 23 | Pictures without a file type are refused, broken pictures get a raw message | low | fixed on `speed` |
| 24 | Commands that change nothing still make undo steps | low | still there |
| 25 | Clips shorter than 0.1 s grow when trimmed | low | still there |
| 26 | Freezing near the end of an overlay overlaps clips | low | still there |
| 27 | Subtitle files can contain `,1000` | low | still there |

## 1. iPhone: export of a longer video is silent

`80-export/longFileKeepsSound --device=iphone`. This is every iPhone whose Safari has no `AudioDecoder`.

- **Steps:** import `long.mp4` (5 minutes, AAC). Wait. Use one second of it. Export MP4.
- **Expected:** a sound track. **Actual:** the file has no sound track at all, with no warning. Short files (10 s) survive only because their decoding wins the race.
- **Cause:** `player.ts:173` answers `needPcm` in the background while the job goes on. By `export.ts:31` the sound has not arrived, `audioReader` is null, `sound` is false and the track is left out.
- **Fix:** let `restore` finish only when the sound is there, or have the export call wait for all pending `needPcm` answers. If decoding fails, reject the export or warn. There is no `catch` on that promise either.
- **Related, also `player.ts:33`:** `decodeWhole` reads the entire file into memory and expands all of its sound. Worked out, not measured: an hour of stereo is 48,000 x 2 x 4 bytes x 3,600 s = 1.4 GB, on top of the file itself. A phone would close the page. Decode in pieces.

## 2. Film-strip thumbnails stop after the first picture

`90-robust/thumbnails`: 20 asked for, 1 arrived from `hd.mp4` and 0 from `code.mp4` and `longgop.mp4` in 8 seconds.

- **Cause:** `worker.ts:233` opens `new FrameSource(m, 0)`. With `ahead` 0, `enough` in `media.ts:163` is true as soon as one picture at or before the target exists, so nothing more is decoded, while `ready()` waits for a second picture. It sleeps through 400 waits of 250 ms (100 s), then goes on with the wrong picture.
- **Fix:** `new FrameSource(m, 1)`. Tried on the trial merge: all 20 arrive in 0.7 s (`hd`), 0.15 s (`code`) and 1.1 s (`longgop`).
- **Merge warning:** `timeline` already uses 1. `speed` rewrote the decoder and still passes 0 (`worker.ts:384` there), with the same result. The two conflict on exactly this line. Keep 1.

## 3. `speed` only: a damaged stretch freezes preview and export

`10-import/damagedMiddle`. `damaged.mp4` has 20 KB of rubbish in the middle, like a bad SD card or a broken download.

- **Before the rewrite:** plays through, worst wait 0.3 s. **On `speed`:** seeking to 4.9 s never returns (stopped after 20 s).
- **Suspected cause:** when many packets in a row give no picture, `due` fills up. `room()` then refuses more, and `starve()` (`media.ts:371`) raises the limit only up to 24. With about 30 packets swallowed, nothing is ever fed again. `exact()` has no time limit, so an export through that spot would hang too.
- **Fix:** when `starve()` fires with the limit already at 24, treat all of `due` as lost and restart at the next keyframe. Give `exact()` a limit after which the nearest picture stands in.

## 3a. `speed` only: waiting for the graphics chip slows playback to a crawl

`70-play`, and seen by eye in the timing: one picture about every half second, even for a 640 by 360 file.

- **Cause:** `compositor.ts:396` on `speed` (`get free`) holds back the next picture until a fence reports the last one finished, for up to 700 ms. Inside the worker that report comes long after the drawing is done: waits of 250 to 535 ms were seen while the same machine draws 20 pictures a second without the wait.
- **Proof:** same code, same minute, only the limit changed. The 640 by 360 file played at 3 fps with 700 ms, 10 with 100 ms, 18 with 40 ms and 26 with no wait.
- **Not proven:** this was on Chrome's software drawing. A real graphics chip may report sooner. Measure on a phone before shipping.
- **Fix:** allow two pictures in flight and cap the wait at about two frames (40 ms). `SYNC_FLUSH_COMMANDS_BIT` or an extra `gl.flush()` did not help.

## 4. Offline

`90-robust/offline`: load the app, cut the network, then use it.

- **Actual:** importing and editing work. Background removal says "Failed to fetch". Export never answers.
- **Cause:** there is no service worker. `segmenter.bin`, the export engine's own copy of `worker.ts`, the AAC encoder and on `speed` also `files.worker.ts` are fetched on first use.
- **Fix:** a service worker that stores every built file on install. `speed` has one, and the test passes against `vite preview` of the merge: import, background removal and export with no request at all. Against the dev server it still fails, which is expected.
- **Also:** `worker.ts:101` keeps the failed load for good, so background removal stays broken after the network returns. Reset `cutoutLoad` in the error handler.

No request to any other site was seen in this test.

## 5. Export can wait for ever

- `80-export/cancelEarly`: cancel while files are being opened. `player.ts:185` ends the worker, but nobody settles `done`, so the dialog can never close.
- `80-export/workerDies`: the export engine throws or is closed. There is no `error` listener on it (`player.ts:173`).
- **Fix:** race the job against a promise that both paths reject. `speed` does this. Phones that run out of memory may end a worker with no event at all, so also give up when no progress arrives for, say, 30 s.

## 6. iPhone: videos have no waveform

`60-sound/waveformOfVideo` and `60-sound/silence`, `--device=iphone`. `store.ts:115` asks for peaks straight after import, `worker.ts:265` answers with an empty list because the page has not sent the sound yet, and nobody asks again. Wait for the sound in `peaks`, or ask again on `pcm`.

## 7. Sound breaks up when drawing is slow

`70-play`. Mixing runs on the same worker as drawing, with 0.7 s in hand (`worker.ts:210`). A stall longer than that is heard as a gap. Measurements are below.

- The first use of a big shader, a 4K upload or a slow graphics chip can cause such a stall on a cheap phone.
- Drawing is not paced: pictures are issued every 17 ms until the graphics queue is full, and then everything stops for up to a second. That is why the median gap is 17 ms while the worst is over 1,000 ms.
- `quality` (`worker.ts:206`) falls by 18% once per second at most, so ten overlays need about 5 s to reach the smallest size.
- **Fix:** mix in a worker of its own, or keep 2 s in hand once a stall has been seen. Skip a picture when two are still being drawn (see 3a for how not to). Drop the size in proportion to the shortfall, not in fixed steps.

## 8. 5.1 sound: speech disappears

`60-sound/surroundSpeech`: a file with sound only in the centre channel mixes to exact silence. `media.ts:274` and `worker.ts:273` take channels 0 and 1. Mix down: left + 0.707 centre + 0.707 left surround, and the same on the right.

## 9. "Darken" paints black outside the layer

`30-looks/blendOutsideMask`, `30-looks/blendHalfOpacity`. A darken layer with a small round mask turns the whole picture black (corners change by 141 of 255). At 2% opacity brightness falls from 128 to 33.

- **Cause:** `compositor.ts:190` takes the minimum of premultiplied colours, and where the layer is clear its colour is 0.
- **Fix:** for darken, output `mix(vec3(1.), c, al * u_op)` from the layer shader with alpha 0, and keep `MIN`.

## 10. After the graphics chip is taken away

`90-robust/graphicsLost`. Phones do this to pages in the background. The context comes back, but background removal shows the whole picture again and WebGL reports error 1282. `compositor.ts:55` does not drop `this.cutout`, whose textures belong to the lost context, and nothing redraws after `webglcontextrestored` (`:38`). Clear `cutout` and `cutoutLoad`, load again, then draw.

## 11. Redo after importing loses the file

`20-edit/importSurvivesRedo`. Duplicate a clip, undo, import a file, redo: the file is gone from the library. `store.ts:110` adds it to every project in `past` but not in `future`. Map both.

## 12. Photos use 43 MB each

`10-import/manyPhotos`: 12 photos of 24 megapixels on the timeline are held as 12 uncompressed pictures of 4096 by 2731, 512 MB counted. `media.ts:21`. A phone with 2 to 4 GB would close the page. `speed` opens them when needed and holds 78 MB in the same test.

## 13. Trimming the start breaks keyframes

*unit*, `B-KEYS-TRIM`. A clip moves from 0 to 1 over 10 s. Trim 4 s off its start: it now sits still at 1. `ops.ts:147` throws away keys before the new start. Work out the value at the cut with `keyed()` first and add it as a key at 0, as `split` does.

## 14. Long words run off the picture

`40-text/longWords`: a web address, Japanese and Thai all run off both sides. `text.ts:31` breaks lines only at spaces. When a word alone is wider than the line, break it between graphemes, or use `Intl.Segmenter` with `granularity: 'word'`. The canvas is also cut at 4096 px (`compositor.ts:288`).

## 15. Phone turned sideways

`95-screen/sideways --device=iphone`, on the first merge. At 844 by 390 the picture is 23 by 40 points, because bars, timeline (at least 180) and dock take the height (`theme.css:58`). `timeline` has a sideways layout since b93308b and passes.

## 16. A failed split destroys redo

`20-edit/failedSplitKeepsHistory`. `store.ts:140` makes the edit first and calls `undo()` when nothing was cut. The edit has already emptied `future`, and `undo` puts a useless step there. Check whether any target can be cut before editing.

## 17. Edits get slow on long projects

`20-edit/editCostOnBigProject`: 60 clips and 400 captions, one slider step: 5 ms of page time on `high`, **35 ms on `low`** (worst 66). A frame is 17 ms. `store.ts:58` clones the whole project, and it is cloned again when it is sent to the worker. Copy only the changed clip and its track, and send only that.

## 18. Playhead past the end

`20-edit/playheadAfterShorter`: playhead at 5.5 s, delete clips until 2 s are left, `player.now()` still says 5.5. `player.ts:93` should bring `time` inside the new length and tell its listeners.

## 19. Splitting eased keyframes changes the movement

*unit*, `B-KEYS-SPLIT`. Splitting half way through an eased move gives 0.25 where 0.06 was shown before. Each half gets its own curve (`ops.ts:103`). Add a few in-between keys, as is done for speed curves, or store the part of the curve a segment covers.

## 20. `panels` only: video stills hold the page up

`90-robust/pageStaysFreeOnImport`: long tasks of 234 ms (4K), 336 ms (20 s 720p) and up to 1,371 ms when several files come at once. The profile shows 914 ms inside `toBlob` in `inspect/poster.ts:18`. Make stills in the worker, where thumbnails are already made, or use a small `OffscreenCanvas`.

## 21. Space on a focused button

`95-screen/keyboard`. `App.tsx:32` takes Space for play even when a button has the focus, so someone using a keyboard or a screen reader cannot press any button with Space. Leave Space alone when the target is a button, tab or switch.

## 22. Sound dips at every split

`60-sound/cutsDoNotClick`. Splitting without changing anything lowers the level to 64% for a moment, because both sides fade for 4 ms (`mixer.ts:60`). Skip the fade when the next clip carries on from the same source time.

## 23 to 27. Smaller ones

- **23** `10-import/noType`, `10-import/brokenFiles`. `media.ts:19` trusts the file type only: `.jpg` and `.webp` files with no type are refused as videos. Look at the first bytes. A broken picture shows the browser's own sentence with no file name (`:21`).
- **24** `20-edit/emptyProject`. Duplicate and trim with nothing selected add empty undo steps (`store.ts:142`, `:143`).
- **25** *unit*, `B-TRIM-SHORT`. `ops.ts:134`: when a clip is already shorter than 0.1 s the limit turns negative and the clip grows, over its neighbour or before time 0. Use `Math.max(0, …)`.
- **26** *unit*, `B-FREEZE-EDGE`. `ops.ts:199`: within 0.03 s of an overlay's end the split does not happen and the still is laid over the clip.
- **27** *unit*, `B-SRT-ROUND`. `ops.ts:308`: 1.9997 s is written as `00:00:01,1000`. Round to whole milliseconds first.

Two notes rather than bugs. After splitting a clip with a speed curve on an overlay track, the halves can overlap by up to 3 ms, because each half's length is worked out from its own table. And on the original engine ten overlays open 11 decoders and hold 110 pictures (12 and 48 to 77 on the merge); phones allow far fewer decoders than that, so this needs a real phone.

## What held up

- Frame-exact picture at six speeds, all six speed curves, in reverse, across splits, freezes, two-frame clips and the same file three times at once.
- 1, 30, 120 and changing frame rates, a late-starting picture track, and a file with one keyframe in 20 s.
- Every exported frame is the right one, once: 150 of 150.
- Sound and picture in exports, measured with flashes and beeps: within 1 ms plain and over five cuts, 17 ms when trimmed off a frame edge, at most 18 ms at 2x, 13 ms at half speed.
- All original effects, filters, masks, transitions, animations, stickers and text styles draw with no WebGL error. On `effects`, 42 filters and the first 16 of 83 transitions passed, and 93 of 95 effects changed the picture at the one moment sampled. The other two, `slip` and `sparkle`, come and go. The rest of the transitions were looked over by eye only.
- 400 runs of 60 random edits keep the project sound, leaving out bugs 25 and 26.
- Nine rounds of import, play and delete: page memory 12.2 to 12.5 MB, worker 29.7 to 33.5 MB, no decoder left open.
- Broken, empty and renamed files are refused in under 0.2 s.
- Kannada keeps its joined letters in every text animation tried.

## Measurements

**Read these as comparisons only.** Chrome here draws with the processor, not a graphics chip, and other people's tests ran on the same 4 cores. The rates say nothing about a real phone. "Worst" is the longest time without a new picture.

All on `high`, within a few minutes of each other, machine load 4.3 to 5.5:

| Playing | Original | Merge as it is | Merge without the wait of 3a |
| --- | --- | --- | --- |
| One 1080p clip | 12.5 fps, worst 408 ms | 2.8 fps, worst 516 ms | 21.8 fps, worst 88 ms |
| Typical edit (blur, glow, texts, music) | 11.1 fps, worst 1,046 ms, 1 sound gap | not run in this set | 18.1 fps, worst 185 ms |
| Sixty short clips | 31.4 fps, worst 291 ms | 2.1 fps, worst 568 ms | 19.3 fps, worst 215 ms |
| 4K | 8.0 fps, worst 1,415 ms, 1 sound gap | not run in this set | 9.8 fps, worst 207 ms, 1 sound gap |

So the new engine is much steadier than the old one, once 3a is dealt with.

On `low` (two cores, page five times slower) at load 9 to 11, original engine: one 1080p clip 7.8 fps with 2 sound gaps, typical edit 4.4 fps with 1, ten overlays 1.4 fps with 2, sixty clips 12.7 fps with none. The merge as it is had 1 gap in each of the first three and none in the fourth.

| Seeking on `low`, load about 10 | Original | Merge |
| --- | --- | --- |
| Jump in 1080p, median / worst | 719 / 1,012 ms | 872 / 2,409 ms |
| Jump in a file with one keyframe in 20 s, median / worst | 1,134 / 1,465 ms | 1,315 / 3,179 ms |
| Picture settles after a fast drag | 545 and 1,511 ms | at once |

An earlier, busier run gave the original 1,348 and 2,381 ms as medians, so single figures here move by a factor of two.

The timeline on the merge (`95-screen/timelineStaysLight`, 60 clips and 80 captions): while dragging, page frames take 116 ms (`high`) and 26 ms (`iphone`) in the middle, although no page task was longer than 50 ms. The page's own work is light and the wait is for drawing, so this too needs a real device.

Export of 640 by 360 ran at 8 fps before and 20 fps on the merge, at different machine loads.
