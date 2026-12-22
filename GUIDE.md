# Epic Cut build guide

This guide is for anyone, person or AI, who picks this project up cold. It is updated with every push.

**State right now:** the engine is written and starts in a real browser. The editor's screens come next.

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

## AI models

| Job | Model | Licence | Where it runs |
| --- | --- | --- | --- |
| Background removal | MediaPipe selfie segmenter, converted to `segmenter.bin` (220 KB) | Apache-2.0 | `web/src/engine/cutout.ts`, own WebGL2 runner |
| Studying a video for a template | None: image and sound analysis written for this app | - | `web/src/engine/study.ts` |

MediaPipe's own web runtime was rejected on purpose: it reports usage metrics to Google, which would break the privacy rule.

To swap the background model, convert the new `.tflite` with `tools/convert_segmenter.py` and add any new layer type to `SRC` in `cutout.ts`.
