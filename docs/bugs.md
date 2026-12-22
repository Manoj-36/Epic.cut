# Known bugs

Only what is still open. Checked on 22 December 2026 on branch `smooth`. When one is fixed, delete it here. Every fixed bug has a test that guards it, in `web/tests` or `web/tests/e2e/scenarios`.

| # | Bug | Weight |
| --- | --- | --- |
| 1 | After splitting a clip with a speed curve on an overlay track, the halves can overlap by up to 3 ms, because each half works out its length from its own table | low |
| 2 | Colours of a video can shift by about 2 of 255 between the two ways a frame is copied to the graphics chip (`partly` in `compositor.ts`). Which way is used depends on a time measured at the start | low |
| 3 | Inside a page that refuses downloads and offers no way of its own to save, the app cannot find out that nothing was saved. It says where to look and what to do instead | low |

## To be watched on real phones

- **Ten videos on top of each other** open a decoder each (12 seen). Cheap phones have fewer. Layers that are fully hidden no longer count, small ones do.
- **Jumps** in long-keyframe files took 1.5 to 8 seconds at worst here while other jobs held the machine (`70-play/scrub`, the only test still failing, on every profile, load 16 to 20 on 4 cores). With less going on the middle was 0.6 to 0.8 seconds. A stand-in picture shows at once either way.
- **When a phone takes the graphics chip away**, the test pretends it (`90-robust/graphicsLost`). Real phones may do more.

## What held up

- Frame-exact picture at six speeds, all six speed curves, in reverse, across splits, freezes, two-frame clips and the same file three times at once.
- 1, 30, 120 and changing frame rates, a late-starting picture track, and a file with one keyframe in 20 s.
- Every exported frame is the right one, once: 150 of 150.
- Sound and picture in exports, measured with flashes and beeps: within 1 ms plain and over five cuts, 17 ms when trimmed off a frame edge, at most 18 ms at 2x, 13 ms at half speed.
- All effects, filters, masks, blends, transitions, animations, stickers and text styles draw with no WebGL error.
- 400 runs of 60 random edits keep the project sound.
- Nine rounds of import, play and delete: page memory steady at 18 MB, engine 22 to 26 MB, no decoder left open.
- Broken, empty and renamed files are refused in under 0.2 s.
- Kannada keeps its joined letters in every text animation tried.
