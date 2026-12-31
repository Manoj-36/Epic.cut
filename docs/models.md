# Models that were compared, 31 December 2026

What was looked at to replace or add, with licence, size and score. "Measured" is our own test; "claimed" is what its makers say. Sizes are what a phone would download. Speeds are one thread of the build computer unless said otherwise.

## What was changed

| Job | Before | Now | Measured |
|---|---|---|---|
| Quick, people only | MediaPipe selfie segmenter, 0.2 MB | PP-HumanSeg v2 Lite at 320 by 192, 2.8 MB, Apache 2.0 | overlap 68.8 to 82.6, edge 69.0 to 84.7 on 8 clips of DAVIS (hike, lucia, upside-down, parkour, swing, tennis, walking, lindy-hop), 12 pictures each |
| Custom point | own follower | own follower and LocoTrack-S, 7.2 MB, Apache 2.0 | on the spot 67.3 to 80.8%, 30 clips of TAP-Vid DAVIS ([tracking.md](tracking.md)) |

## Cutting out

| Model | Licence | Download | Measured on the same 8 clips, overlap and edge | Taken |
|---|---|---|---|---|
| SAM 2.1 tiny | Apache 2.0 | 43 MB | at 768 as good as EdgeTAM at 1024 ([cutout.md](cutout.md)) | no: twice the download for the same |
| RVM | GPL 3.0 | 15 MB | 87.4, 88.2 | no: an app with it inside would have to be given out under the GPL as a whole, with its source, which does not go together with the App Store's terms |
| PP-HumanSeg v2 Lite, 192 by 192 | Apache 2.0 | 2.8 MB | 78.4, 78.9 | at 320 by 192 |
| the same at 224 by 128, for the preview of weaker devices, as much work as the old one | | | 78.3, 78.6; filmed upright 85.4, 79.5 | there |
| the same at 448 by 256 | | | 84.1, 86.1 | no: twice the work for 1.5 |
| PP-MattingV2 at 512 | Apache 2.0 | 36 MB | 81.4, 81.8, 397 ms | no |
| MODNet | Apache 2.0 | 26 MB | 78.8, 80.4, 653 ms | no |
| Longpipe, five sizes | MIT | 4 to 29 MB | 64 to 78 | no |
| BiRefNet lite | MIT | 115 MB | over 25 s a picture | no: for video far too slow |

## Points, speech, sound, cuts

| Model | Licence | Download | Measured | Taken |
|---|---|---|---|---|
| CoTracker3 | CC BY-NC 4.0 | 102 MB | not tested | no: not for an app that may earn money |
| BootsTAPIR | Apache 2.0 | 220 MB | 3 s a picture on two threads | no |
| Whisper large-v3 turbo | MIT | 1.6 GB in 16 bits, half of it in 8 | Kannada words right 36.0% on 40 clips of FLEURS, letters 79.3%; TinyASR 75.5% and 90.7% on the same | no |
| Whisper large-v3 | Apache 2.0 | 3.1 GB in 16 bits, half of it in 8 | 34.1% on the first 11 of them; TinyASR 82.6% | no |
| WhisperX | BSD 2-Clause | Python around Whisper | not tested | no: it is no model and runs in no browser |
| DeepFilterNet3 | MIT, Apache 2.0 | not noted | clear words 89.6, DPDFNet 91.4 | no |
| TransNet V2 | MIT | 31 MB | two edited reels, 56 cuts, judged by eye: 69 and 64; our own 97 and 93 | no |
| PySceneDetect's rule | BSD 3-Clause | none | 85 and 86 on the same | no |

Cuts are scored as twice what was right, over all found and all there. The rule of PySceneDetect was written again for the test, with its usual threshold.

## For things that are not built

What could run in a browser on a phone or computer, and what could not.

| Job | Model | Licence | Download | Speed measured | Here? |
|---|---|---|---|---|---|
| Who speaks | pyannote segmentation 3.0 with CAM++ or WeSpeaker | MIT; Apache 2.0 or CC BY 4.0 | 10 to 30 MB | 0.2 s for 10 s of sound (first part) | yes |
| Find a moment by words | TinyCLIP ViT-8M | MIT | 24 MB | 0.2 s a picture | yes |
| Depth, blur behind | Depth Anything V2 Small | Apache 2.0 | 27 MB | 1.9 s a picture | photos; for video a graphics chip. The larger sizes are CC BY-NC |
| Enlarge | Real-ESRGAN, small video model | BSD 3-Clause | 3 to 5 MB | reckoned: some hundred billion sums for a picture of 640 by 360 | photos and single pictures |
| Faces made clear | CodeFormer | S-Lab 1.0, no commercial use | | | no |
| Take music away | Demucs | MIT | not noted | claimed: 1.5 times the length of the sound on a computer | strong computers at most |
| Understand a video | Qwen3-VL 4B to 32B, InternVideo2 | Apache 2.0, MIT | 9 to 62 GB, 3 to 25 GB | | server only |
| | VideoMAE V2 | CC BY-NC 4.0 | | | no |
| Make music | ACE-Step | Apache 2.0 | several GB | | server only |
| Make video | Wan 2.2 TI2V-5B | Apache 2.0 | 34 GB | | server only |
| | LTX-Video, HunyuanVideo | their own terms, with limits | 26 GB and more | | server only |
