# How Epic Cut stays smooth on weak devices

What we learned from the public web, what the app does with it, and how to measure it. Research date: December 2026.

## 1. What we found

### Decoding with WebCodecs

| Finding | Source | What Epic Cut does |
| --- | --- | --- |
| Decoding can only start at a keyframe; everything between it and the wanted picture has to be decoded and thrown away. | [Kapwing case study](https://web.dev/case-studies/kapwing?hl=en) | Seeks by keyframe, shows a stand-in at once, makes all-keyframe copies of files where this takes too long. |
| Every `VideoFrame` must be closed early. Hardware decoders have a fixed pool of pictures and stop when it is empty. | [Chrome's WebCodecs guide](https://developer.chrome.com/docs/web-platform/best-practices/webcodecs) | At most `ahead` + the decoder's own delay are held, usually 6 to 9. Pictures passed on the way to a target are closed as they come out. |
| `decodeQueueSize` read 0 at all times in WebKit's sound decoder until December 2024, so "feed until the queue is full" never stops. | [WebKit 284448](https://bugs.webkit.org/show_bug.cgi?id=284448) | Counts what went in and what came out itself, for video too. |
| Safari before 26.4 can hand out H.264 pictures in decode order instead of display order. | [WebKit 287516](https://bugs.webkit.org/show_bug.cgi?id=287516), [302714](https://bugs.webkit.org/show_bug.cgi?id=302714), [Safari 26.4 notes](https://developer.apple.com/documentation/safari-release-notes/safari-26_4-release-notes.md) | Keeps pictures sorted by time and asks the file's index which one belongs at a moment, so order does not matter. `tests/browser/safari.mjs` acts this bug out. |
| Reading packets with `metadataOnly` touches only the file's index. | [Mediabunny, media sinks](https://mediabunny.dev/guide/media-sinks) | Used for every "which picture", "which keyframe" and "how far apart are keyframes" question. |
| A list of known browser faults: Chrome on Android draws a frame only once, Safari shifts the first 1024 AAC samples, and more. | [Remotion's list](https://www.remotion.dev/docs/mediabunny/webcodecs-bugs) | Each frame is uploaded once to a texture and drawn from there. |

### iPhone and iPad

| Finding | Source | What Epic Cut does |
| --- | --- | --- |
| `AudioDecoder` and `AudioEncoder` arrive in Safari 26. | [WebKit, Safari 26](https://webkit.org/blog/17333/webkit-features-in-safari-26-0/) | Before that, short pieces of compressed sound are wrapped as tiny files and decoded by the page with `decodeAudioData`; AAC is encoded by Mediabunny's WebAssembly add-on, loaded only then. |
| WebGL in a worker's `OffscreenCanvas` works from Safari 17. | [WebKit 253431](https://bugs.webkit.org/show_bug.cgi?id=253431) | iOS 17 is the oldest version supported. |
| A tab is ended by the system at a fixed budget, about 2 GB on a recent phone in one report, with no warning and no context-lost event first. | [three.js forum](https://discourse.threejs.org/t/memory-limit-crash-on-ios-26/86978), [WebKit 300782](https://bugs.webkit.org/show_bug.cgi?id=300782) | Fixed budgets for photos, sound and scrub pictures; saves within half a second of an edit; reopens the project after a crash. |
| Resizing a WebGL canvas on screen leaks memory. | [Apple forum 668999](https://developer.apple.com/forums/thread/668999) | The canvas keeps its size while playing. A slow device draws into a smaller texture and stretches it. |
| Sound can stay dead after a call or the background although the context says "running"; `resume()` may never answer. | [WebKit 276016](https://bugs.webkit.org/show_bug.cgi?id=276016), [281566](https://bugs.webkit.org/show_bug.cgi?id=281566) | Pauses when interrupted, makes a new audio context at the next tap, and never waits for `resume()`. If the sound clock stands still, the page's clock takes over. |
| `outputLatency` (Bluetooth) exists from Safari 18.4. | [web.dev](https://web.dev/articles/audio-output-latency.md.txt) | Picture follows what is heard: clock minus output latency, smoothed. Older Safari uses `baseLatency`, so Bluetooth can be off by its delay there. |
| `createWritable` arrives in Safari 26; sync access handles work earlier, only in workers. | [caniuse](https://caniuse.com/mdn-api_filesystemfilehandle_createwritable), [MDN on OPFS](https://developer.mozilla.org/en-US/docs/Web/API/File_System_API/Origin_private_file_system) | All file writing happens in workers through sync access handles. |
| A site may use up to 60% of the disk. Data may be evicted unless storage is persistent, and WebKit decides that by signs such as being opened from the Home Screen. | [WebKit storage policy](https://webkit.org/?p=14403) | Asks for persistence, and Home suggests adding the app to the Home Screen. |
| Photos picked from the library may be converted by iOS before the page sees them. Files picked through "Browse" are not. | [Apple forum 731042](https://developer.apple.com/forums/thread/731042) | Nothing a page can change. Both kinds are handled. |

### Drawing

| Finding | Source | What Epic Cut does |
| --- | --- | --- |
| `texSubImage2D` avoids new storage but can be slower than `texImage2D` for video. | [MDN, WebGL best practices](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices) | Times both ways once per kind of frame and keeps the faster. Here, with frames decoded by the processor, the sub-image call won five to one (30 ms against 163 ms for 1080p on a busy software GPU). |
| Phones draw in tiles. Loading an old picture that will be covered anyway, or coming back to a target later, wastes memory traffic. | [Arm, framebuffers](https://developer.arm.com/community/arm-community-blogs/b/mobile-graphics-and-gaming-blog/posts/mali-performance-2-how-to-correctly-handle-framebuffers) | Clears or invalidates a target before drawing over it. |
| Drawing smaller and stretching is the simplest way to trade sharpness for speed; reading pixels back makes everything wait. | [MDN](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices) | Preview quality follows measured pace. The glow colour is read through a buffer with a fence. |
| `createImageBitmap(frame, {resizeWidth})` was five times slower than drawing into a 2D canvas, and held about 300 MB more. | Measured here | Small copies go through one reused canvas. |

### How other open editors do it

- [omniclip](https://github.com/omni-media/omniclip), [OpenReel](https://github.com/Augani/openreel-video) and [OpenCut](https://github.com/OpenCut-app/OpenCut) (all MIT) decode with WebCodecs and keep media on the device. OpenCut is being rewritten.
- [FreeCut](https://www.greptile.com/grepository/walterlow/freecut/docs/preview-and-export) lowers scrub quality when drawing is over budget, prewarms decoders in a worker, and makes proxies of up to 960 by 540, one at a time, keeping the original for export.
- [MasterSelects](https://raw.githubusercontent.com/Sportinger/MasterSelects/master/docs/Features/Proxy-System.md) stores proxies as JPEG pictures, 1280 wide.

Epic Cut takes ideas from these, not code. Its copies are H.264 with only keyframes, so one file holds them and the video chip decodes them.

## 2. How it works

### Device tiers (`web/src/engine/device.ts`)

`low`, `mid` or `high`, from cores, `deviceMemory` where told, a drawing test of a few milliseconds shortly after the start, and the decoding speed seen in real use. The result is kept in `localStorage` for two weeks. iPhones never go above `mid`, because their limit is memory, not speed.

| | low | mid | high |
| --- | --- | --- | --- |
| Preview, short side | 480 | 720 | 1080 |
| Pictures decoded ahead | 2 | 3 | 4 |
| Decoders open | 2 | 3 | 6 |
| Thumbnail height | 64 | 96 | 96 |
| Budget for photos, scrub pictures, sound (MB) | 64, 10, 12 | 160, 24, 24 | 400, 48, 48 |
| Kept of each video file (MB) | 2 | 4 | 12 |
| Budget for pictures on the graphics chip (MB) | 48 | 120 | 320 |
| Light copy, short side | 480 | 720 | 1080 |
| Smallest size while playing | 40% | 50% | 75% |

A clip that is on screen always gets a decoder. The limit is for clips that are about to start.

### Decoding (`FrameSource` in `media.ts`)

- Every restart gets a number. Whatever returns from an older one is dropped.
- `exact(t)` looks up the picture's own time in the file's index and waits for that very picture, or for proof that it is broken. That makes changing frame rates, late clocks, edit lists and Safari's order one and the same case.
- How many pictures a decoder swallows before giving the first is learned per file (`lag`).
- A target beyond the next keyframe jumps there.
- Errors: the first retry starts again, the second uses the software decoder and an earlier keyframe, after the third the last picture stays until the person moves elsewhere. A decoder taken back by the system (`QuotaExceededError`) does not count as an error.
- Two clips that continue each other, as after a split, share one decoder, so a cut costs nothing.

### Seeking and scrubbing (`still` in `worker.ts`)

1. The nearest picture there is, from the decoder or from the strip of small pictures left by earlier passes, is drawn at once, if it is closer than the one on screen.
2. The exact picture follows. A newer position stops the wait.
3. Where a light copy exists, dragging uses it and the original replaces it 150 ms after the finger rests.

### Playing

- Draws once per project frame, at the very moments the export uses, not at every screen refresh.
- A frame that would look exactly like the last one is not drawn (`calm` in `hidden.ts`, `same` in `worker.ts`): photos, freeze frames, 30 fps film in a 60 fps project. Anything that moves or changes by itself makes the frame count as new.
- Layers under a picture that fills the whole frame are neither decoded nor drawn (`cover` in `hidden.ts`). Files that can be see-through, moving, masked, keyed or blended layers never count as filling. What lies below is made ready 1.3 seconds before it shows again. **A new kind of look that can leave holes in a picture must be added to `fills`.**
- A scene without effect layers and transitions, at full size, is drawn straight onto the canvas instead of into a texture that is then copied. Exports do the same.
- A fence after each picture tells whether the graphics chip is done. If two are waiting, the next picture is skipped, so no delay builds up.
- Size factor: down to 40%. The number of pixels shrinks by the share of pictures that got lost, within a quarter to half a second; the first drop also makes motion blur cheaper. If three drops in a row bring nothing, the delay is not in the drawing: the size goes most of the way back and stays for 8 seconds. Back up after 3 calm seconds; that wait doubles each time going up proved too much.
- Shaders of a project are handed to the driver up to three at a time, asked for once it says they are done (`KHR_parallel_shader_compile`), and used once on a single pixel. Where the driver can do that beside other work it goes on while playing.
- Clips without colour work, key, mask or cut-out use a one-read shader (`PLAIN` in `compositor.ts`).
- Blur steps are fractions of a fixed 720 pixel picture, so preview, export and every tier show the same blur.

### A sharp preview (23 December)

On the owner's PC wires broke into dashes and leaves were smeared. Three causes, all put right:

1. **Shrinking.** A 4K picture was read at one place for every point of the screen, which skips most of it. Now it is made smaller first with every point counted (`SMALLER` in `shaders.ts`, `smaller` in `compositor.ts`), in two passes. Skipped on slow phones while playing.
2. **The light copy** was 540 points high at a low bitrate, a keyframe each, shrunk the rough way. On a computer it is now 1080 high with a keyframe every 0.2 s and three times the bits, and it is made less often, because most computers play the original well. Older copies are thrown away.
3. **Points that did not meet.** The canvas was up to two points off from its place on the screen, and lay between points on screens set to 125 or 150%. Now canvas and screen agree point for point, up to 2560 wide.

Compared with the original frame made smaller by a careful image program (Lanczos), 4K test clip with wires, small text and leaves:

| | Before | Now |
|---|---|---|
| Normal screen, paused | 20.6 dB, 80% false detail | 42.9 dB, 1% |
| Normal screen, playing | 20.2 dB | 43.0 dB |
| 125% screen, paused and playing | | 42.9 and 43.0 dB |
| 200% screen, paused and playing | | 42.7 and 43.0 dB |
| 125%, playing from the light copy | | 32 to 33 dB, 92% of the detail |

Test: `tests/e2e/scenarios/12-sharp.mjs`. `?without=learning` keeps a slow computer from lowering the preview, to look at what a fast one shows.

### Light copies (`proxy.ts`)

Made for a file when a full seek would take over half a second, when it decodes at less than 1.8 times its frame rate, or when it is above 1440p on a low or mid device. Only after 2.5 seconds without playing or dragging, one at a time, given up at once when the person comes back and continued later. Kept in private storage under `light/`, removed with the file or by "Free up space". Never used for exports or paused pictures. Not made for files over 20 minutes.

### Memory

- Every kind of picture and sound has a budget (table above). The oldest unused goes first; what is on screen stays.
- A clip that comes on screen takes over the texture of one that left, so sixty short clips need no more than two or three.
- Phones: before an export the preview gives back all decoders, photos, scrub pictures and textures (`rest`), so the file is written with the whole allowance. The same happens 1.5 seconds after the page goes into the background, because phones close the biggest pages there first.

### Sound

Playing has a worker of its own (`sound.worker.ts`), so a slow picture cannot break it. It keeps 2.5 seconds mixed ahead. The clock starts when the first picture is drawn and 0.6 seconds of sound are in hand. After an edit it mixes again from just past the playhead and joins the two over 10 ms. If the sound in hand ever runs out, playing stands still for a moment instead of skipping.

Two-second pieces, one budget for all files. Reading at normal speed is a plain copy; other speeds use cubic interpolation without a check per sample. Three to eight channels are mixed down to two.

### Timeline

One canvas. Scrolling only moves it; it is painted again when something on it changed. Icons, round corners and the buttons on cuts are drawn once onto a sheet and copied from there, clips are cut off with plain boxes on whole pixels, and round corners are made by covering them with the colour behind.

### Storage

IndexedDB holds projects, covers and waveforms; private files hold media (`media/`), light copies (`light/`) and exports (`exports/`, emptied at the next start). A file counts as kept only once its copy was read back and noted.

Phones by Apple have lost files between two visits (seen twice on the owner's iPhone in December; the cause there is not proven). What holds against it, in `ui/home/keep.ts` and `mirror.ts`:

- Every copy has a name of its own (`media/<id>~<time>`), so nothing is ever copied onto itself, and the old one goes when the new one was read back.
- On phones by Apple a second copy lies in the database. A page shown inside another page also gets one in the page cache: measured in WebKitGTK 2.52, such a page finds its database and small notes emptied at every start of the app, while the cache stays, and has a tenth of the room. Files over 600 MB get no copy in the cache.
- The lists of projects and files lie a second time in the private files and the cache, and come back when the database was emptied (not when the person deleted everything: a mark in the database tells the two apart).
- Each place counts its visits. A place that was emptied is no longer used for further copies. About and licences shows the counts ("What stays here between visits") and which clips were found missing and why.
- A clip chosen again is known by size, or by kind, length and shape (`match.ts`); one of several is enough.

Tests: `05-keep`, `06-phones`, `07-projects/lostClips`, `tests/missing.test.ts`. Without storage the app works from memory and says so.

### Offline and privacy

`web/sw.js` stores every built file and refuses anything that is not a plain read of the app's own files. The built page carries a Content-Security-Policy with no outside address in it. `tests/browser/offline.mjs` stops the server after the first load, then reloads, imports, edits, reloads and exports, and checks that nothing was sent. `vite build --mode page` leaves both out for hosts that bring their own.

## 3. Measuring

```bash
cd web
PUPPETEER=/path/to/node_modules/puppeteer-core CHROME=/path/to/chrome npm run bench
```

puppeteer-core is not a dependency of the project. Options are listed at the top of `web/tests/bench/bench.mjs`. The test film is 1080p with a keyframe every 8 seconds, on purpose: phones and screen recorders make such files. "Heavy" adds a transition, a filter, a full-screen blur and a title.

As root on Linux with cgroup v1 the whole browser is held to a share of the machine (1x: all 4 cores, 4x: 1 core, 6x: 0.67 of a core). Elsewhere only the page's thread is slowed.

**These numbers are for comparing versions, not for judging a phone.** They come from headless Chrome with a software graphics chip on a server that other jobs were using at the same time. A phone's own chips are many times faster at exactly the parts that are slowest here. No real iPhone or Android phone was measured yet.

Phone screen (390 by 844, twice the pixels), 22 December 2026. "Before" is commit 6905849, the first engine.

| | 1x before | 1x after | 4x before | 4x after | 6x before | 6x after |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| New pictures a second, playing (30 is all) | 1 | 27.6 | 0.8 | 6.9 | 0.7 | 3.5 |
| The same with blur, filter, mix and title | 0.4 | 17 | 0.5 | 3.7 | 0.5 | 1.8 |
| Frames behind the sound, worst 5% | 340 | 4 | 364 | 34 | 350 | 71 |
| Longest page stall, ms, reading pixels included | 2445 | 222 | 1881 | 640 | 3361 | 1320 |
| Jump to first picture, middle, ms | over 3000 | 28 | over 3000 | 80 | over 3000 | 127 |
| Jump to first picture, worst 5%, ms | over 3000 | 353 | over 3000 | 231 | over 3000 | 1276 |
| Jump to exact picture, middle, ms | over 3000 | 864 | over 3000 | 2689 | over 3000 | over 3000 |
| Jump to exact picture, worst 5%, ms | over 3000 | 1482 | over 3000 | over 3000 | over 3000 | over 3000 |
| New pictures a second while dragging | 0.3 | 15 | 0.3 | 6 | 0.3 | 4 |
| Export of the heavy part, frames a second | 2.5 | 4.5 | 0.7 | 1.1 | 0.4 | 0.7 |
| Memory of all browser processes, MB | 1014 | 1415 | 955 | 1369 | 937 | 1311 |

A jump was given up after 3 seconds. The biggest single gain here is the faster way to refill a texture, which matters most when the processor decodes the video. On a phone, expect the gains to come more from the stand-in pictures, light copies, shared decoders and fewer drawings.

Memory went up by about 40%. Most of it is Chrome's own pool for decoded 1080p pictures, which the old engine was too slow to fill. Five rounds of jumping and playing showed no steady growth (`renderer` stayed near 780 MB).

Playing the sample project in the built app gave no page task over 50 ms in six seconds.

Other timings on the same machine: a two-hour file is added in 0.3 seconds, jumps inside it took 30 to 60 ms after the first (640 by 360, a keyframe every 4 seconds), and its waveform took 60 seconds in the background.

### Second round, 22 December 2026 (branch `smooth`)

"Before" is commit 578f698. Other jobs kept the same 4 cores busy all day (load 5 to 30), so times on the clock swing by a factor of two or more. The first table therefore counts **processor time** of the whole browser, old and new taking turns: that hardly depends on the load. The range is over the runs.

| Processor ms per project frame, drawing included | before | after |
| --- | ---: | ---: |
| `high`: one clip | 28 to 31 | 24 to 28 |
| `high`: video under a full-screen overlay, blurred background, title | 75 to 82 | 19 to 24 |
| `high`: photos with a title | 9 to 10 | 0.2 to 1.2 |
| `high`: 30 fps film in a 60 fps project, title | 22 to 25 | 14 to 17 |
| `low`: one clip | 96 to 148 | 34 to 118 |
| `low`: video under a full-screen overlay | 96 to 180 | 38 to 88 |
| `low`: photos with a title | 13 to 31 | 1.8 to 2.7 |
| `high`: one repaint of the timeline, 60 clips and 80 captions | 252 to 269 | 197 to 214 |

About 50 ms of a timeline repaint is Chrome putting the page together without a graphics chip. The page's own work for a repaint is 1 ms on `high`, 1.5 on `iphone`, 5 on `low` (8.6 before). While dragging, frames still take about 90 to 150 ms here: only a device with a graphics chip can show the real pace.

| Playing, `70-play`, four scenes, two runs each on `high` and `low` | before | after |
| --- | ---: | ---: |
| Runs with a gap in the sound | 11 of 16 | 0 of 16 |
| New pictures a second, middle: `high` (load 5 to 11) | 10.5 | 10.8 |
| The same, `low` (load 11 to 16) | 7.0 | 10.2 |
| Size factor it settled at | mostly 0.4 | mostly 0.6 |

So the picture is as fluent as before or better, with more than twice the pixels, and the sound holds. Where a scene is limited by the graphics chip alone, the size still goes down to 0.4.

| First import on `mid`, built app, load 6 to 8, ms after choosing the file | before | after |
| --- | ---: | ---: |
| 1080p: first picture | 501, 523 | 426, 468 |
| 1080p: all thumbnails on screen | 694, 702 | 640, 711 |
| 640 by 360: first picture | 89, 308 | 199, 209 |
| 640 by 360: all thumbnails | 463, 557 | 327, 452 |

At a load over 20 the same took 1 to 4.5 seconds, before and after.

Memory, nine rounds of import, play and delete: the engine levels off at 24 MB (39 before, most of it sound that now lives in its own worker). On slow machines each round used to leave a video decoder open for good; none stays now.

### Third round, 23 December 2026 (branch `pace`)

`node tests/bench/pace.mjs [filter] --device=low` measures what people notice, and prints processor time beside it (`THREADS=1` splits that by thread). Two servers with two versions, taking turns, give a fair comparison. The number of pictures a second counted before this round was too high when several layers went straight onto the canvas; the kit now counts finished pictures.

What was wasted, and is not any more:

| Waste | Now |
| --- | --- |
| The running time made the page lay itself out again 30 times a second, and React was asked twice per frame whether anything had changed | The time has a box of its own size; React is asked only when something did change |
| On a weak phone the page moved the timeline 60 times a second beside a 30 fps video | Every second time while playing |
| Footage at normal speed with motion blur decoded, uploaded and mixed a second picture for every one shown | Only for sped-up footage while playing. A still picture and the export are as before |
| Each step of a blurred transition was drawn into a picture and then copied | Drawn into the mix directly |
| After a jump, every picture the decoder passed was uploaded and drawn, up to 30 a second | One about every 160 ms, until the right one is there. A moving finger still gets all it can |
| When quality had to go down it could jump back to full size too early, because a harder scene had come | Blur gets cheaper first, then the size goes down. It goes back only after three drops without any gain, and not all the way |
| Every video file kept up to 16 MB in memory, its sound 4 MB, for as long as the project was open | 2, 4 or 12 MB by device, sound half of that and at most 4 |

Before is commit fb7d670. Ranges are over three runs, other jobs on the same machine (load 5 to 12).

| | before | after |
| --- | ---: | ---: |
| `low`: 36 clips with keys, pictures a second (30 is all) | 30, worst wait 44 to 80 ms | 30, worst wait 42 to 45 ms |
| `low`: the same with motion blur | 23.7 to 28 | 24.5 to 29.5 |
| `low`: filter, title and sticker over 1080p | 14.9 to 23.7 | 15.3 to 24.7 |
| `iphone`: 36 clips with keys | 25 to 27.6 | 29.3 to 30.2 |
| `iphone`: one 1080p clip, six turns each, middle | 17.4 | 22 |
| `low`: jump to the exact picture, middle and worst, 1080p | 910, 1863 ms | 728, 1143 ms |
| `low`: the same, one keyframe in 20 s | 1461, 3090 ms | 1219, 2059 ms |
| `low`: page work while playing, unthrottled, ms a second | 158 | 115 |
| `low`: engine memory after ten 58 MB videos, played and searched | 193 MB | 70 MB |
| `iphone`: the same | 108 MB | 53 MB |

Already good and left alone: dragging the timeline with 100 clips and 40 captions (middle frame 17 ms on `low`, no page task over 50 ms), pinching (20 ms), opening Effects, Filters, Text, Stickers and Transitions (100 to 300 ms on `low`, 50 to 160 on `iphone`), first picture 90 to 560 ms after choosing a file, all thumbnails within 0.9 s, ten exports in a row (no growth). With motion blur the `iphone` profile stays uneven (11 to 29 a second): there the processor has to play a graphics chip at a phone's full size.

## 4. Tests in the browser

`bash web/tests/browser/media.sh` makes the test files. Then, with a dev server on `URL` (default `http://127.0.0.1:5186`) and `PUPPETEER` and `CHROME` set:

| Script | Checks |
| --- | --- |
| `frames.mjs [seed]` | The frame number drawn into the picture, after random seeks, steps, reversed and sped-up pieces, cuts, mixes, a reset graphics chip |
| `formats.mjs [without]` | Changing frame rate, late clocks, edit list, odd size, 10-bit, HDR, 60 fps, mono, 5.1, 22 kHz, broken files; sound to 3 ms |
| `safari.mjs` | Pictures in decode order, decoders that fail or are taken away |
| `sound.mjs [without]` | Speed, pitch, voices, export with sound, stopping an export |
| `light.mjs` | Light copies: made, interrupted, used, found again, removed |
| `home.mjs` | Saving, crash, copy, delete and undo, backup, no storage |
| `page.mjs` | The page build in a sandboxed frame with a strict host: import, edit, background removal, export, saving; `PHONE=1` for a phone screen |
| `offline.mjs` | The built app without a network; `QUERY` adds an address suffix |

`without` is a list such as `AudioDecoder,AudioEncoder`; the same works in the app's address as `?without=AudioDecoder`.

## 5. Known limits

- 10-bit HDR video: Chrome turns the colours itself. Safari hands bare HLG or PQ numbers to WebGL, which looks pale, so `engine/hdr.ts` turns them by our own rule (test `99-phone/hdr`).
- Before Safari 18.4 Bluetooth delay is unknown, so picture and sound can be apart.
- iPhone stops an export when the app leaves the screen. The export window says so.
- HEVC plays only where the browser has it. Desktop Firefox and some Linux builds do not.

## The trap of the rough picture (25 December)

While playing, a device that falls behind gets a smaller picture (`pace` in `engine/worker.ts`). Large footage shown small went through two fine passes that count every point (`smaller()` in `engine/compositor.ts`), and those began only once the picture was small enough. So the rougher picture cost more than the good one: after one hold-up of a second, such as a sheet opening, a clip in 1080p stayed at 8 pictures a second for good. Below 95% size the passes are now left out up to 8 times smaller, and above that one quick pass takes their place (`QUICKSMALL`). `34-pickers/afterHoldUp` holds the worker for 1.5 s and wants the old pace back.
