# Cut-out

## Models
Which models cut a person or thing out of a clip, how they were chosen, and how to change them. Files: `/mnt/project-files/epic-cut-models/cutout/v2` (README and checksums there; models are not in the repo).

### The choice
EdgeTAM, Meta's small relative of Segment Anything 2 (Apache 2.0), at 768 on phones and at 1024 on computers and strong phones, always inside a window that moves with the object. 512 is the way out for slow devices without WebGPU. The 10 MB image part is the same file for all three sizes.

What made the difference was how many pixels the object gets, not how big the network is: the window alone took the share of the outline within 3 pixels from 86% to 91% (512), more pixels then to 96% (768) and 97% (1024). SAM 2.1 tiny and base+ at 512 stayed below EdgeTAM at 768; SAM 2.1 tiny at 768 equals EdgeTAM at 1024, but is twice the download; base+ at 768 filled the first picture badly from a frame alone.

| Set-up | MB | Hard clip: J | F | Ft | holes / blobs / lost limbs / extra bits | DAVIS: J | F | Ft | ms per picture, 1 / 4 threads |
|---|---|---|---|---|---|---|---|---|---|
| EdgeTAM 512, whole picture (before) | 21 | .953 | .977 | .864 | 0 / 0 / 5 / 6 | .760 | .847 | .627 | 520 / 300 |
| EdgeTAM 512, window | 21 | .965 | .984 | .911 | 0 / 0 / 2 / 3 | .773 | .871 | .674 | 520 / 300 |
| **EdgeTAM 768, window ("phone")** | 22 | .976 | .993 | .959 | 0 / 0 / 0 / 2 | .800 | .899 | .770 | 1190 / 600 |
| **EdgeTAM 1024, window ("strong")** | 24 | .981 | .996 | .968 | 1 / 0 / 1 / 1 | .817 | .915 | .806 | 2550 / 1390 |
| SAM 2.1 tiny 512, window | 43 | .970 | .988 | .936 | 0 / 0 / 1 / 3 | not run | | | 1560 / 1030 |
| SAM 2.1 tiny 768, window | 43 | .980 | .995 | .968 | 0 / 0 / 1 / 1 | .824 | .926 | .813 | not timed alone |
| SAM 2.1 base+ 512, window | about 85 | .969 | .987 | .942 | 0 / 0 / 0 / 2 | not run | | | not timed alone |
| SAM 2.1 base+ 768, window | about 85 | .962 | .969 | .906 | 13 / 0 / 14 / 1 (nearly all in the first picture) | not run | | | not timed alone |
| EdgeTAM 768, window, with 4 instead of 7 pictures of memory | 22 | .973 | .994 | .953 | 0 / 0 / 1 / 1 | .799 | .902 | .768 | less |

The EdgeTAM rows in the hard clip at 768 and 1024 are the shrunk files; before shrinking they scored .956 and .969. SAM sizes are for 8-bit weights; base+ was not exported, its size is worked out from its 81 million weights.

J = overlap, F = boundary score as DAVIS defines it, Ft = the same with a tolerance of 0.2% of the picture's diagonal (3 pixels at 720 x 1280). "Hard clip" = a private hand-held portrait clip, 98 pictures at 3 a second, box in the first picture, 11 outlines made with SAM 2.1 large at 1024 in a tight window and checked by eye (so SAM-like outlines may be favoured a little). DAVIS 2017 = 8 clips at full resolution, 16 pictures each, every second or third one, box in the first; for measuring only, never shipped. Speed = best of five on a shared computer with other jobs running, native ONNX Runtime, so rough. **No phone and no real WebGPU was available: speed there is unknown.**

### The window
`Window` in `web/src/ai/track/lib/cutout.js`. It stands still and jumps only when the object comes near its edge or gets much smaller; following in every picture was measured worse. The memory needs no change when it jumps. An object cut off by the picture's border keeps the length it had, shrinking 3% a picture, or else the window collapses onto a head at the border and the person is lost on coming back. When nothing is found, the whole picture is searched.

### The loop
`Cutout.see` once per picture, `tap` for marks (decoder only), `next` for pictures without marks, `keep` after both. `Thing` holds the memory of one object. 4 earlier pictures are as good as 7 and cheaper. A thing that hangs apart (stick, bag) is followed as a second `Thing` and joined by the larger score: one tap takes the whole stick, and it is found again after being hidden; as part of the person it is lost after a few pictures.

### Edges
The scores through a sigmoid give a clean soft edge. Tried and left out: a colour-guided filter (no gain in position, haze at the feet), ViTMatte small (Apache 2.0, 26 million weights; removes the last light fringe, but took several times as long as everything else per picture).

### Checking and rebuilding
```
python web/tools/cutout/export.py edge 768 OUT        # needs torch, transformers, onnx, onnxslim, onnxruntime
python web/tools/cutout/shrink.py OUT SMALL eight,encoder=half
python web/tools/cutout/f16.py OUT/encoder.onnx encoder-f16.onnx
python web/tools/cutout/expect.py SMALL expected.json
node web/tools/cutout/check.mjs SMALL expected.json 1  # the browser's loop in Node
CHROME=... node web/tools/cutout/check-page.mjs SMALL expected.json   # the same on WebGPU
```
`parts.py` splits the model; it was compared with the `transformers` original: the same answers to 5 decimals for EdgeTAM. The four pieces at 512 gave the same answers on WebGPU (software graphics, correctness only) as on WASM. `encoder-f16.onnx` was only checked on the processor (largest difference 0.02 of a range of 2.7), because software graphics lack 16-bit sums; use it only where the adapter has `shader-f16`, and compare one picture with `encoder.onnx` first.

### Limits
- One tap often takes a part (the shirt); a second tap or a frame gives the whole person.
- Gaps narrower than about 1/190 of the window (768) can close for a moment.
- Outlines of thin, fast things (stick, fingers) come and go.
