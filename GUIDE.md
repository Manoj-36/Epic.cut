# Epic Cut build guide

This guide is for anyone, person or AI, who picks this project up cold. It is updated with every push.

**State on 23 December 2026:** the browser version works end to end: editing, keyframes, speed curves, motion blur, text, looks, sound, captions, templates from any video, tracking, cut-outs, export. It has been tested in Chrome on a cloud computer under phone-like limits. On a real iPhone only parts of it have been tried so far. The phone apps, typed commands, the optional server engine and podcast mode are not built.

## The idea

Epic Cut is a CapCut-class editor with its own design. One rule sits above every feature: **nothing the person adds or makes leaves their device.** After the first load the browser app needs no network at all.

## Layout of the repo

| Path | What it holds |
| --- | --- |
| `web/src/core` | The project document and every edit on it. Plain data and pure functions, no browser APIs. Tested in Node. |
| `web/src/engine` | The engine, which runs in a Web Worker: decoding, drawing, sound, export, analysis, AI. |
| `web/src/ui` | The page: player, timeline, panels. |
| `web/public/models` | AI model files, served from the app itself. |
| `tools` | Scripts used while building, such as the model converter. |

## Stack and why

- **TypeScript, React, Vite.** Common, quick to work in.
- **WebCodecs** decodes and encodes with the device's own video chip.
- **WebGL2** draws every layer, effect, filter and transition on the graphics chip. Chosen over WebGPU because every phone from iOS 17 up has it.
- **Mediabunny** (MPL-2.0) reads and writes MP4, MOV and WebM. Its AAC encoder add-on is used only where the browser has none.
- **No FFmpeg build.** It would run on the processor and be many times slower.

## Start, build, test

```bash
cd web
npm install
npx vite                 # development, then open the address it prints
npx tsc --noEmit && npx vitest run
bash tests/e2e/make-media.sh                       # makes the test videos, once
node tests/e2e/run.mjs --device=iphone --url=http://localhost:5173/   # browser tests, see docs/testing.md
npx vite build           # dist/ is a complete app of plain files, any static https host will do
```

Big model files are not in git. Put them in place before building, or the app says that captions and object cut-out are not in this version:

```bash
node tools/speech-pack.mjs tools/speech/indic-300m.json tools/speech/english-base.json --from=FOLDER/captions
node tools/cutout-pack.mjs --from=FOLDER/cutout
```

## Where each part is explained

| Part | Read |
| --- | --- |
| Colours, spacing, icons, logo | `docs/brand-and-ui.md` |
| Editing: tracks, links, groups, undo | `docs/editing.md` |
| Keyframes, easing, speed curves, motion blur | `docs/keyframes.md` |
| Text, animations, scripts, own fonts | `docs/text.md` |
| Filters, effects, colour tables, grading | `docs/looks.md` |
| A template from any video, and how exact it is | `docs/template-from-video.md`, `docs/study-accuracy.md`, `docs/template-score.md` |
| Practice videos that Epic Cut makes to learn from | `docs/practice-videos.md` |
| Learning from the person's corrections, on the device | `docs/learning.md` |
| Following any spot that is tapped | `docs/custom-point.md` |
| Reading the words in a video | `docs/text-reader.md`, `docs/text-accuracy.md` |
| Captions | `docs/captions.md` |
| **How good each feature is, weakest first** | `docs/scores.md` |
| Tracking and hiding faces | `docs/tracking.md` |
| Cut-out of people and things | `docs/cutout.md` |
| Speed on weak phones | `docs/performance.md`, `docs/rust-decision.md` |
| Tests, known bugs, features next to CapCut's | `docs/testing.md`, `docs/bugs.md`, `docs/feature-parity.md` |
| Podcast mode (plan) | `docs/podcast-mode.md` |
| Optional server engine (plan) | `docs/server-engine.md` |
| Typed edits | `docs/commands.md` |

## AI models

All run on the device. Nothing identifies a person.

| Job | Model | Licence | Size |
| --- | --- | --- | --- |
| Background removal, fast | PP-HumanSeg v2 Lite as `people.bin`, own WebGL2 runner | Apache-2.0 | 2.8 MB |
| Cut-out of any object | EdgeTAM by Meta, from the Segment Anything family | Apache-2.0 | 21 MB a device |
| Captions in Kannada | Omnilingual ASR CTC 300M by Meta, taught everyday Kannada; sentence model Goldfish kan_knda; speech from SPRING-INX, FLEURS, the IISc MILE corpus and Google's voice questions | Apache-2.0, CC BY 4.0 and 2.0 | about 376 MB |
| Captions in Tamil, Telugu, Malayalam, Hindi | Omnilingual ASR CTC 300M by Meta, shrunk; spelling data from AI4Bharat Sangraha | Apache-2.0, CC BY 4.0 | about 270 MB |
| Captions in English | Whisper base.en by OpenAI | Apache-2.0 | 79 MB |
| Face, body and object tracking | YuNet, MediaPipe face and pose, VitTrack | MIT, Apache-2.0 | 9 MB |
| Custom point | own follower, and LocoTrack-S as `dots.bin` in our own program | Apache-2.0 | 7 MB |
| Reading words in a video | PP-OCRv4 and the finder of PP-OCRv5, Tesseract | Apache-2.0 | 21 MB, and 1 to 3 MB a script |
| Studying cuts, layers, looks | None: image and sound analysis written for this app | - | - |

MediaPipe's own web runtime was rejected on purpose: it reports usage metrics to Google, which would break the privacy rule. To swap the background model, convert the new ONNX file as `tools/convert_people.py` does and add any new layer type to `SRC` in `cutout.ts`. Models that were looked at and why they were taken or left: [docs/models.md](docs/models.md).

## Rules for what comes next

- A feature is done at 90% or more on one of the owner's own videos, with 95% as the target. `docs/scores.md` holds the numbers. Fix the measure first, then the feature.
- Order: cut-out, template from a video, Copy an edit, tracking with hands, more effects, Podcast mode, phone apps, landing page.
- Copy an edit (working name): someone who cannot edit picks a reference video and sees it taken apart into cuts, texts, effects, overlays, music and voice. They tick what they want, add their own shots, and get the same edit, open on the timeline. It must match the reference to 95%, and say what kind of shot each place needs.
- Practice and learning: Epic Cut makes its own practice videos with a known recipe, half of them only for the exam, and each app learns from its own person's corrections. Sharing corrections between people would need a server and is not decided.
- Custom point: any spot can be tapped and followed. For sticks and poles use Object: it follows them as a line, with both ends. Next: four points to pin a picture on a flat surface.
- Cheap Android phones are a pass condition, not a bonus.
- Safari runs the first file of a worker a second time when a later part imports from it. The build gives every worker a small first file for that (`once` in `web/vite.config.ts`), and the browser tests start workers in a way that makes Chrome show the same fault.

## Speed, storage and offline

`docs/performance.md` explains how the app stays smooth on weak phones, with sources, numbers and the browser tests.

| Where | What |
| --- | --- |
| `web/src/engine/device.ts` | Device tiers and every limit that depends on them |
| `web/src/engine/media.ts` | Reading files, frame-exact decoding, reverse, sound |
| `web/src/engine/proxy.ts` | Light copies for files that are slow to jump around in |
| `web/src/engine/worker.ts` | Seeking, playing, thumbnails and all calls from the page |
| `web/src/ui/home/storage.ts` | Projects and files on the device, autosave, backups |
| `web/src/ui/home/ExportDialog.tsx`, `save.ts` | Export window, and handing the file over: `window.EpicNative` (phone apps), claude.ai viewer, download |
| `web/sw.js`, `web/vite.config.ts` | Offline copy of the app and the policy that blocks every outside address |
| `tools/make_icons.py` | Draws the app icons |

For the phone apps: `window.EpicNative` must offer `begin(name, mime, size)`, `chunk(base64)` and `end()`. Each may return a promise.

A backup file (`.epiccut`) is `EPICCUT1`, four bytes with the length of a JSON description, that description, then the media files one after the other.
