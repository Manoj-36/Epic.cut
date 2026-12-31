# Isolate voice

Sets the voice of a clip apart from everything behind it. **Isolate voice** stands among the sound tools of a video or a sound: Original, Voice only, Background only. After that there is a slider for each of the two, and **Background as its own clip** puts it on a sound track, to turn down, move or delete.

## How it works

1. The sound of the clip, two seconds more at each end, is looked at once by a small network in a worker (`src/ai/voice`). This is what the box "Separating voice and background" shows.
2. What it found, only the voice, is kept as a small file with the project (`voice` in `Project.files`, 48 kHz, 16 bit, one side when both are the same: 5.8 MB a minute).
3. The background is never stored. It is the recording minus the voice (`src/engine/parts.ts`), so both together are exactly what was filmed, and every mix of the two costs next to nothing. Preview and export use the same code.

`Clip.parts` holds the file and how loud voice and background are. Another cut of the same footage, or the same clip switched off and on, uses what was found already. A clip made longer than what was listened to plays its new part as it was filmed, and the panel offers to do the rest. Reduce noise and Isolate voice are not on at the same time.

Long clips are done in two or three stretches at once, each by a worker that first listens to three seconds before its place (`run.ts`). A weak device does one after the other. One worker needs about 85 MB, on a weak device 58.

## The network

[DPDFNet2 48 kHz HR](https://huggingface.co/Ceva-IP/DPDFNet) by Ceva, Apache 2.0, 2.6 million weights. `tools/voice/build.py` puts its graph together anew, so that it takes a hundred moments at once instead of one, and `tools/voice/small.py` stores the weights in 8 bits: 10.5 MB become 2.8, 2.4 zipped. The sound of the small one lies 47 dB away from the original's. It is fetched when somebody uses it first. Made with `python build.py dpdfnet2_48khz_hr.onnx a.onnx && python small.py a.onnx b.onnx && gzip -9n b.onnx`; the two rows of numbers in `start.ts` are `erb_norm_init` and `spec_norm_init` from the description inside the published file.

## How good it is

45 clips, 8 minutes: Kannada and English voices (OpenSLR 79, VCTK) under real street recordings (FSD50K: traffic, horns, motorcycles), the voice from 5 dB below to 15 dB above the noise. Run with the app's own code and the small file.

| | Clear words (STOI) | Harder scale (ESTOI) | Voice against noise (SI-SDR) | Left in the pauses | Listener's mark (DNSMOS) |
| --- | --- | --- | --- | --- | --- |
| As filmed | 80.5 | 62.5 | 2.5 dB | 0 dB | 2.03 |
| Reduce noise, 80% | 83.1 | 67.7 | 8.2 dB | -21 dB | 2.48 |
| **Isolate voice** | **91.3** | **82.7** | **14.4 dB** | **-47 dB** | **3.08** |
| The voice before noise was added | 100 | 100 | | | 3.23 |

By how loud the street is (voice 5 dB below, equal, 5, 10, 15 dB above): 9.3, 10.4, 14.3, 17.4 and 20.4 dB.

Looked at and left out: DeepFilterNet3 (89.6 clear words), FastEnhancer medium (88.6) and small (87.0), DPDFNet8 (0.4 dB better for 3.4 times the work), Meta's SAM Audio (2 to 5 GB, own licence), Inworld's voice isolator (98 MB in 8 bits, eight times slower than real time on four threads), NVIDIA's RE-USE (seven times slower than real time), MossFormer2 (229 MB).

It is made for talk. Singing over music is not what it learnt, and a second person talking in the background is a voice too.

## Speed

One second of sound takes 0.45 to 0.55 s in one worker on the build computer. In the app, 13 s of sound: 3 to 4 s in Chrome and Edge on Windows, 16 s in Safari on a Mac, 10 to 26 s on virtual iPhones, 15 to 27 s on virtual Androids.

## Tests

`tests/isolate.test.ts`: the way through the spectrum and back, stretches against one run, the mix with cut, slowed and reversed clips, two clips from one, and the network itself. `tests/e2e/scenarios/62-isolate.mjs`: the same in the real app, with stopping, closing and opening, and the exported file.

Passes in Chrome, Edge and Safari, on virtual iPhone SE and 17 and on three virtual Androids. Not tried yet: a real phone.

**The browser closing on the weakest one** (Android 13, 2 GB), in 4 of 19 runs: not Epic Cut. A few minutes after a phone's first start Google Play services put in their own updates and end themselves; Android then ends Chrome as well when it is just using a font from them. Its log: `Killing com.android.chrome (adj 0): depends on provider com.google.android.gms/.fonts.provider.FontsProvider in dying proc`. It was caught in one full record; the earlier times had the same restart in the same second. With Play services held still (`tests/phones/emu.sh`) Chrome closed in none of 50 runs. Memory was not the reason: about 240 MB or more were free at all times, and the phone ended no browser for lack of it.

**Long clips** on the same phone: 5 minutes of sound take 2 minutes, 20 minutes take 9. The page holds 430 to 490 MB all the way, no more at the end than at the start. A voice from one microphone is kept once: 29 MB for 5 minutes, 115 MB for 20; a true stereo one takes twice that.

**A reopened project without its video**, twice on that phone, has nothing to do with this feature. Very likely the reason, and shown on a PC with a slowed store: on a slow device a video could be picked before the app had opened its store. It was edited and saved with its project, but the file itself was never kept, so it was missing on the next visit. Now making a project waits for the store, and what came in earlier is kept as well (`tests/e2e/scenarios/05-keep.mjs`, `early`). Also new: a file that is here but cannot be opened is tried four times, and if that fails the app says that it is still here and offers to try again.

## Captions with music under the voice

Tried on 31 December: is a sound easier to write down when the voice is taken out of the music first? No. 14 Kannada sentences with our own songs under them, words wrong as they are and with the voice taken out: 22.3 and 22.8 % (music 5 dB below the voice), 24.2 and 23.3 % (as loud as the voice); without music 19.5 %. English, 5 dB: 11.3 and 19.0 %. So captions listen to the sound as it is, and there is no "Auto lyrics" of its own.
