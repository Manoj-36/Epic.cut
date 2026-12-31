# A template from any finished video

Give the app a finished video and it writes down the edit: cuts, transitions, layers, looks, moves, words and beat. The result is a template with numbered places. Fill them with your own clips and it is a normal project. Everything happens on the device.

How well it works, with numbers: [study-accuracy.md](study-accuracy.md).

## The way through the code

| Step | File |
| --- | --- |
| Pick a file, a video of the project, a shared video, or a link | `web/src/ui/panels/fx/make.ts` (state), `Maker.tsx` (screens) |
| Walk through the video in the worker, at reduced size | `web/src/engine/study.ts` |
| Small copies (90 × 160, about 31 a second) and larger looks (480 wide, about 8 a second) | `frames.ts` |
| Cuts, transitions, moves, shake, speed, light | `shots.ts` |
| Pictures on top, split screens, what lies behind them | `layers.ts` |
| Two-tone, printed dots, blur, black and white, fades | `looks.ts` |
| What surrounds the pictures: bars, a window, a card, a blurred copy, of any colour | `surround.ts` |
| Pictures that travel together: endless zooms and rows that scroll | `travel.ts` |
| Turned prints on a pile | `pile.ts` |
| Words that lie still over a travel | `steady.ts` |
| Put together: shots, layers, looks over time, notes | `describe.ts` |
| Words | `web/src/ai/text/` when it is there (`TextStudy`, see `types.ts`), otherwise the simple finder in `study.ts` |
| Study → template → project, places, other music | `web/src/core/template.ts` |
| Fill the places | `Fill.tsx` |

**Layers** are found by what changes: a new picture on top changes a clean box and nothing around it, and its outline can be seen afterwards. Panels that were there from the start of a shot are found by dead straight seams that run all the way across. A third test looks for an outline around the middle of the picture that appears from one moment to the next. It works when everything behind it moves.

**Places** live in the clip (`clip.place = { n, dur }`). An open place is drawn as a numbered grey stand-in (`standin.ts`), in the preview and in an export. The same picture seen twice in the studied video is one place. `fillPlace` keeps length, move, look and layer. `fillPlaces` takes any number of clips. `refit` moves all cuts, layers, words and looks to the beats of other music.

**Travels** (`travel.ts`) are found by one question: does one common move explain what changed from this moment to the next? The move (place and size) is measured for each pair of moments by lowering the difference step by step, from several first guesses, without the points where words lie still. In a zoom the next picture is looked for along the way as a frame that is there in all moments; in a row, as seams at even distances. Each picture then becomes one layer with keys for place and size, cut by the window. **Piles** (`pile.ts`) are the turned box that covers best what changed between two calm moments.

**After a place is filled** its panel offers where the clip starts, how close it is and which part shows (`adjustPlace`, `cropTo` with `place.aim`), and the clip's own sound. The place keeps its length and moves. Another file starts fresh.

## Beside CapCut and VN

From their help pages, not from trying them. In both a person makes the edit by hand and then marks what others may change. Reading the edit out of a finished video is what Epic Cut adds.

| | CapCut and VN, as described | Epic Cut |
| --- | --- | --- |
| Pick clips in order, the length is fixed | yes | yes |
| Replace one clip, choose its part and its framing | yes | yes, since 31 December |
| Keep a clip's own sound | VN: a setting of the maker | a switch at each place |
| Change the words | yes | yes, in the list of all texts |
| The same file in several places | VN asks whether to change all of them | one place, changes all |
| The maker locks parts of the edit | yes | not yet |

## Changing it

- A new transition: see "Adding to the library" in study-accuracy.md, then add a match in `classify` (`shots.ts`).
- A new look: a test in `looks.ts`, its choice in `skinOf` (`describe.ts`), its effect in the catalog.
- A rule or threshold: run `node tests/study/score.mjs FOLDER tune -v` before and after. Do not tune on the held-out set. Make new videos when it has been looked at.
- To see why something was decided, pass a function as second argument to `describe`. It is told every decision.

## Test videos

`tests/study/make.mjs` builds edits from recipes and exports them with the app in a browser. `other.py` draws edits without any of our code. Both write the video and a JSON with the truth, and pass it through ffmpeg at 1 to 3 Mbit. `browse.mjs` runs the study in a real browser, `EPIC_STUDIES=file node score.mjs …` scores that.

## Links and sharing

- A link to a **video file** that its host lets other web pages read is fetched and studied. This runs in `public/link.html`, a sandboxed frame with its own content policy. It gets the address and nothing else, never a file or a project. The app itself still cannot reach any other address (`connect-src 'self'`).
- Links to Instagram, YouTube, TikTok, Facebook and similar get one short message: save the video first, then choose the file. There is no downloader for them, on purpose.
- Where the host of the page forbids such requests (a claude.ai page does), a link cannot work. The app then says so and asks for the file.
- The installed app takes a video from the phone's share menu (`share_target`). The service worker puts it into a cache called `epic-share`, the app reads it and deletes it. Safari on iPhone does not offer this to web apps.

## Nothing is kept

The study reads the file directly. It is not copied into the project or into any storage. The template holds times, boxes, numbers and colours, and any words it found. After the end, a stop, an error, and at the next start, `epic-share` is removed. The browser test `85-template` lists IndexedDB, the private file system, caches and local storage before and after. A video that belongs to one of the user's projects stays where it is.

## Why there is no Rust in it

The two heaviest calculations were written in Rust, built to WebAssembly (4.4 kB packed) and measured. Alone they were faster, over a whole study it made no difference, so they were left out. The numbers are in study-accuracy.md, the code is in the history (commit `abbb6a2`, `web/kernel`).

## Limits

- The first 3 minutes of a video are studied.
- Grain, glow, vignettes and small patches of a printed pattern cannot be told from the footage. They are not copied.
- Masks other than boxes with rounded corners are read as boxes.
- A turn of the camera looks like a pan made in the edit, and a clip that has a cut of its own gets two places.
- Of the rarer transitions, only the kind is copied (see the accuracy table), and the app says so.

## Licences

All of it is our own code. No library was added.
