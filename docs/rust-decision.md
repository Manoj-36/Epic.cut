# Should the engine be in Rust?

**Decision, 22 December 2026: no, not now.** The engine stays in TypeScript and GLSL. Measured, not assumed.

## What was measured

`experiments/rust-check` holds a Rust version of the engine's own heavy parts; `compare.html` beside it (copy it to `web/tests` to run) times both sides in one page. Machine: 4-core cloud computer, headless Chrome 143, software graphics. The 6x column slows the page's processor six times to stand in for a weak phone. Medians, in milliseconds.

| Work | TypeScript | Rust | TypeScript, 6x slower | Rust, 6x slower |
| --- | --- | --- | --- | --- |
| Mix 6 sounds, 5 s | 48.5 | 25.6 | 232 | 142 |
| Same at 1.5x with pitch kept | 252 | 130 | 1430 | 845 |
| Motion search (video study), 40 pairs | 87.8 | 86.2 | 608 | 557 |
| Hand a 460-clip project over | 3.2 | 7.6 | 22.7 | 56.2 |
| Issue draw calls, 20 layers for 60 frames | 0.6 | 1.0 | 6.0 | 4.6 |

Where playback time goes (profile of the worker, 1080p with filters, a transition and four texts): handing pictures to the graphics chip 53%, idle 33%, reading back the glow 5%, all of our own code under 4%, of which mixing is about 2%. A complete Rust rewrite can only touch that 4%.

An almost empty program using `wgpu` (Rust's graphics library, WebGL and WebGPU) is 2.0 MB, 626 KB compressed.

## By platform

| Platform | What Rust gains | What it limits |
| --- | --- | --- |
| iPhone and other phone browsers, desktop browsers | About 2x on sound mixing | Video decoding, encoding and drawing are the browser's, reached through the same JavaScript calls. Every call and every project crosses a border. Threads need special page headers that many hosts, the claude.ai page viewer included, do not send. |
| Android | One native engine could use MediaCodec and Vulkan directly | The WebView already gives the same decoder and graphics chip. A native engine means writing decoding, drawing, text layout and export again. |
| iOS with xtool | Direct VideoToolbox and Metal | A Rust library has to be built for iOS and linked into the Swift package. Not tried here: it needs Apple's SDK. |
| Windows | Little: the browser app installs as an app | - |
| Server | Real gain: no browser needed there | Must draw exactly like the browser, so shaders would have to be shared (`naga` can translate GLSL in part). |
| AI models | None: the model runtime is already WebAssembly or WebGPU | - |

## What staying in TypeScript limits

- The phone apps can only do what the phone's built-in browser engine allows: export stops when the app is in the background on iOS, and very long or 4K exports depend on its memory limit.
- The server engine runs the same code in a headless browser, which costs more memory per job than a native program.

## When to look again

- Sound mixing shows up in a profile from a real weak phone. Then move only `mixer.ts`: its interface is two calls (`prepare`, `mix`) and it already has tests.
- Export or memory limits in the phone apps block real use. Then write a native export engine for the same project format.
- The server becomes a real product with many jobs.

The project file is plain JSON and every edit is a pure function in `web/src/core`, so either move can happen one piece at a time.

Limits of this check: no real phone, a software graphics chip, and the Rust parts were written straight across without hand tuning.
