# Testing

Three layers, all run from `web/`:

| What | Command | Needs |
| --- | --- | --- |
| Types | `npx tsc --noEmit` | - |
| Edits, model, subtitles, templates | `npx vitest run` | - |
| The real app in a real browser | `node tests/e2e/run.mjs` | Chrome, puppeteer-core, ffmpeg, a running server |

`EPIC_BUGS=1 npx vitest run` also runs tests marked as bugs that are not fixed yet. They fail until the bug is fixed. Then change `bug('B-…', ` to `it(` so the test guards the fix.

`node tests/browser/share.mjs VIDEO.mp4` sends a video into the built app through its share target. The test videos and scores of "Make a template from a video" are described in [template-from-video.md](template-from-video.md).

## The browser tests

Once:

```
tests/e2e/make-media.sh          # makes the test videos in tests/media (not in git)
npm run dev                      # or: npm run build && npm run preview
```

Then, in another terminal:

```
node tests/e2e/run.mjs --url=http://127.0.0.1:5173/                    # everything, computer
node tests/e2e/run.mjs '^80-export' --device=iphone --url=…            # one part, as an iPhone
node tests/e2e/run.mjs --list                                          # names only
node tests/e2e/run.mjs '^70' --device=low --json=scratch/low.json      # also as a file
```

The first word is a regular expression on `file/name`. The exit code is 1 when something failed. A test that needs a button that is not there yet is skipped and says which one.

The whole suite takes well over ten minutes. On the shared build machine, run it in parts of about a minute through `/root/work/br.sh`, for example `T=170 /root/work/br.sh tests/e2e/run.mjs '^40-text'`.

| Setting | Default | |
| --- | --- | --- |
| `EPIC_URL` | `http://127.0.0.1:5190/` | the app, same as `--url` |
| `EPIC_CHROME` | `/root/browser/chrome-headless-shell-linux64/chrome-headless-shell` | |
| `EPIC_PUPPETEER` | `/root/work/node_modules` | folder that holds puppeteer-core |
| `EPIC_OUT` | `scratch/out` | exports and pictures |
| `EPIC_DRIVER` | - | `own` drives the browser with `tests/pc/browser.mjs`, without puppeteer-core |
| `EPIC_ANGLE` | `swiftshader` | what WebGL draws with; `own` leaves it to the browser, as people have it; `d3d11-warp` on Windows |
| `EPIC_TIER` | - | `low`, `mid` or `high`: the app treats this device as weaker or stronger. Computers without a graphics chip count as `low`, so what better ones do needs this |
| `EPIC_BUILT` | - | set to 1 when `--url` serves the built app |

Several copies of the project that share one `node_modules` must not share Vite's cache. Give each server its own `cacheDir`.

### On real PCs

`.github/workflows/pc.yml` runs the suite on GitHub's standard Windows machines, in the Edge and the Chrome that people get, and in Safari on a Mac as far as that goes. It starts when `.github/pc.json` changes on the branch `pctests`; that file says which parts run where (`dev` for tests that need `/src/`, `built` for the others). The lists, the measures and a picture of every failure come back as branches `pc-results-NAME`. Those machines have no graphics chip, so they tell nothing about speed on a PC that has one.

### What the parts cover

| Part | Covers |
| --- | --- |
| `00`, `01` | starts, draws; the device profile took hold |
| `06-phones` | faults of real phones, acted out: a decoder that goes silent, a browser that refuses to keep Blobs, private files or anything, a page left while opening |
| `07-projects` | first start, swipe and Carry on, every way and tool from the first screen, choosing, renaming, deleting with Undo, Recently deleted for 30 days, what is freed |
| `10-import` | every kind of file, broken files, files without a type, many photos |
| `20-edit` | split, trim, move, duplicate, delete, undo, empty projects, cost of an edit |
| `25-editing` | linked clips, gaps, groups, looks, curves, colour tables, blends, moving strengths, scenes, fonts, music under speech, moving pictures, old projects |
| `28-follow`, `29-cutout` | following faces and objects against known paths, patches, going on from a correction, text that follows; cutting out an object in a video and a picture |
| `32-cutline` | the cut-out against an outline that is known: edges, export, corrections, cost while playing; needs the development server |
| `26-keys`, `27-keys-screen` | shapes, every moving property, motion blur; keys and speed graph by hand, export against preview, a long project |
| `34-pickers` | filters and effects opened, scrolled and chosen while the film plays |
| `35-grading` | steps in gradients, wheels, colour tables kept, effect settings, compare, last used, smooth skin |
| `81-export-sheet` | the export settings: every stop reaches the file (size, rate, bit rate), a start from the top bar, only what the device can do |
| `30-looks` | every effect, filter, transition, mask, blend, clip animation, green screen, background removal |
| `40-text` | styles, animations, long and huge text, Kannada, emoji, Arabic, stickers |
| `41-letters` | text that moves in pieces: every move, 16 scripts cut and uncut, stand-in fonts, own fonts, export against preview |
| `42-sharp-text`, `43-fonts` | edges of text against the same words painted at the final size (`EPIC_ARGS=--force-device-scale-factor=1.25` for a PC set to 125%), fonts fetched when wanted |
| `50-time` | the right frame at the right time: speeds, curves, reverse, freeze, odd frame rates, tiny clips |
| `60-sound` | levels, fades, pitch, voices, cuts, 5.1, waveform, beats, silence |
| `70-play` | smoothness, sixty clips, ten overlays, 4K, edits and seeks while playing, scrubbing |
| `80-export` | MP4, WebM, WAV, sync, ranges, cancel, crash, right after import; checked with ffprobe |
| `90-robust` | memory, no network, lost graphics chip, start-up, thumbnails |
| `95-screen` | taps, drags, pinches and keys on the real screens, found by their spoken names |
| `97-walk` | faults found by walking through the app by hand: what is added can be seen, a full disk, edges under the cut button, sideways |
| `98-words` | no screen talks about models, chips or sizes; About and licences lists them |

Two helpers for looking by eye: `node tests/e2e/sheet.mjs effects` (or `filters`, `transitions`, `text`, `stickers`) puts the whole catalogue on one picture, and `node tests/e2e/shots.mjs --device=iphone` takes pictures of the main screens.

### How it works

- `lib.mjs` puts a small server in front of the app. It serves test media, counts every request, and can cut the network.
- Chrome cannot reach any address but this computer, so a request to another site fails and is noted.
- The page and every worker get a small script first. It hides what the profile lacks, counts open decoders and pictures, and notes when each picture is drawn and each piece of sound is scheduled.
- `build.mjs` builds projects in Node with the app's own `core` files and loads them through `window.epic`.
- `code.mp4` carries its frame number in the picture, so a test can tell exactly which frame it sees. `sync.mp4` flashes and beeps together.

## Device profiles

| | `high` | `mid` | `low` | `iphone` |
| --- | --- | --- | --- | --- |
| Screen | 1366 x 860, mouse | 412 x 915, touch | 360 x 640, touch | 390 x 844, touch |
| Page thread slowed | no | 2 times | 5 times | 2 times |
| Processor cores for all of Chrome | all | 3 | 2 | 3 |
| Reported cores / memory | 8 / 8 GB | 6 / 4 GB | 2 / 1 GB | 4 / not told |
| Missing | - | - | sound decoder and encoder | the same, plus save dialogs, direct file writing, `ImageDecoder`, vibration |

**What they cannot imitate:**

- **The graphics chip.** Chrome here draws with the processor. Frame rates are far below a real phone's and are only good for comparing two versions on the same quiet machine.
- **The video chip.** Phones decode in hardware with a small fixed number of decoders and picture buffers. Here there is no such limit. The counters `decodersAtOnce` and `picturesHeld` show how much we ask for.
- **Safari.** `iphone` is Chrome with parts removed. It finds missing-feature bugs. It does not find Safari's own bugs, its HEVC and HDR handling, or its sound rules.
- **Slow workers.** Chrome only slows the page's thread. The engine's worker is held back by the two cores alone.
- **Memory limits, heat, battery saving, phone calls.**

Numbers from runs with other work on the machine are not comparable. `70-play` prints the machine's load beside each result and allows that much more time.

**Safari and workers without a network** (found 31 December, iOS 18 and 26): when the installed app is opened with no network, the second worker made while the page loads never runs. No error, no answer; the same file runs in a worker made a moment later. The sound worker is therefore started again when it has not said `ready` after 2.5 seconds (`Sure` in `ui/player.ts`, `tests/sure.test.ts`); `45-captions/offlineBuilt` walks through it on the virtual iPhones.

`90-robust/offline` needs the built app (`--url` of `vite preview`), because the dev server has no service worker. `tests/browser/page.mjs` checks the page build inside a sandboxed frame.

## By hand on a real iPhone (Safari)

Oldest iPhone on iOS 17 that is available, then a current one. Use the published address, not a local one.

1. Open the page, add it to the Home Screen, open it from there. Bars must not sit under the notch or the home line.
2. Add a 4K 60 HDR video straight from the camera, a portrait one, a Live Photo, a HEIC photo and a song. All show upright with believable colours.
3. Play with the ring switch on silent: sound is heard. Repeat with Bluetooth headphones and watch the lips.
4. Drag the timeline fast and slow for 20 seconds. The picture follows the finger.
5. Pinch to zoom the timeline. The page itself must not zoom.
6. Put three videos on top of each other with one transition and a text. Play for 30 s. Look for stutter, listen for gaps.
7. Export 1080p of about a minute. Watch it in Photos: sound present, in step, right length. Do it again with a video longer than 5 minutes.
8. During an export, switch to another app for 10 seconds and come back.
9. Lock the phone for a minute with the editor open, unlock, press Play.
10. Close Safari fully, open the app again: the project is there.
11. Aeroplane mode, open from the Home Screen: import, background removal and export work.
12. Turn on VoiceOver: Play, Split, Delete and Export are read out with their names.

## By hand on a cheap Android phone (Chrome)

2 to 4 GB of memory, Android 10 or newer. Steps 2 and 4 to 11 above, then:

1. Add 30 photos at once. The page must not reload by itself.
2. Edit for ten minutes. Note when it gets warm or slow.
3. Press the system Back button with a panel open: the panel closes, not the app.
4. Type text with the keyboard open: the text being typed stays in view.
5. Add a file from Files, Downloads and a cloud folder.
6. Turn the phone sideways and back while playing.

Write down phone, system version, browser version, the video's size and frame rate, and what happened. `epic.player.stats` in the console gives the preview's frame rate and size.

**What a virtual Android does that the app cannot help.** Chrome 124 and 133 there close a page now and then when video is started and read back dozens of times within a minute (`39-layers/repeat` on two of five on 28 December, after 4 and 5 of 38 pictures, while the other three went through; memory was free). Where in the test it happens changes from run to run. It is not known whether a real phone can do it too.
