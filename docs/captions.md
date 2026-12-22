# Captions from speech

Pick a language, press Generate, get captions timed word by word, tap a word to correct it. Kannada first, then Tamil, Telugu, Malayalam, Hindi and English. The sound never leaves the device.

**The models** (chosen and measured in `epic-cut-models/README.md`) are not in git, because they are large. Without them the app says "Not in this version" for each language and offers typing along, empty captions where people speak, and subtitle files. To put them in:

```
cd web
node tools/speech-pack.mjs tools/speech/indic-300m.json  --from=/path/to/epic-cut-models/captions
node tools/speech-pack.mjs tools/speech/english-base.json --from=/path/to/epic-cut-models/captions
```

| Model | Languages | Download, with the 15 MB runtime (29 MB with WebGPU) | Wrong words / letters |
| --- | --- | --- | --- |
| Omnilingual ASR CTC 300M v2, shrunk, with spelling files from AI4Bharat Sangraha | Kannada, Tamil, Telugu, Malayalam, Hindi | about 270 MB + runtime | kn 21.8 / 4.3 %, ta 39.4 / 12.3, te 29.0 / 6.2, ml 22.1 / 3.8, hi 20.6 / 7.9 |
| Whisper base.en | English | 79 MB + runtime | 9.4 / 5.2 % |

Those errors are the README's (FLEURS, clean read speech, native engine), not measured again with this code: there is no recorded speech in an Indian language on the test machine. Real videos will be worse. Both models are Apache 2.0; the spelling files need the credit to AI4Bharat Sangraha (CC BY 4.0), which stands under "About this model". The larger 1B model is more accurate, but it is a 627 MB download and three times slower, so it has no recipe.

What was checked here with the real models, on a computer voice speaking English: Whisper wrote 91 of 92 words right (1.1 % wrong). The 300M model, not yet held to Indian letters, wrote the English sentence with one wrong word. Its spelling search gives the same result as the delivered script. In the browser, with the strict policy, English captions came out right from a video.

## Add a model

1. Have the model as ONNX, 16 kHz, one of two kinds:
   - `ctc`: wave or log-mel in, a table of letters per moment out (wav2vec2, AI4Bharat Indic Conformer). One graph `model`, or `encoder` and `head`.
   - `whisper`: `encoder` and one merged `decoder` with `use_cache_branch`, as Optimum exports it.
2. Check that its licence allows use in a free public app, and write it down in step 3. Meta's MMS and Seamless are non-commercial.
3. Write a recipe next to the files (examples below).
4. `cd web && node tools/speech-pack.mjs path/to/recipe.json [--from=folder of the files]`. This cuts the files into parts of 20 MB, fingerprints them, and writes the manifest. `--remove=ID` takes a model out again.
5. Measure it on real recordings: `node tools/wer.mjs ID kn clips.tsv --show --save="FLEURS, 100 clips"`. The list has one line per clip, `path<tab>what is said`. The tool runs the app's own code, prints word and letter errors, speed and memory. With `--save` the panel tells people the measured error. Without a score it says "has not been measured".
6. Put the measured memory into the recipe's `memoryMB` and pack again. Scores stay while the files are the same.
7. `npx vitest run`, `node tests/e2e/run.mjs '^45-captions'`, `npx vite build`. Then try a real video on a real phone.

If a language has several models, the app takes the one with the fewest measured errors that fits the device's memory and has the graphics feature it needs. A small and a large model can stand side by side.

```json
{
  "id": "indic-ctc-1", "type": "ctc", "name": "Name of the original model", "source": "where it is from", "licence": "MIT",
  "languages": ["kn", "ta", "te", "ml", "hi", "en"], "precision": "int8", "webgpu": "no", "memoryMB": 450, "maxSeconds": 20,
  "files": { "model": "model.onnx", "vocab": "vocab.json", "spelling.kn": "spelling/kn.eclm", "spelling.ta": "spelling/ta.eclm" },
  "ctc": { "blank": 0, "space": " ", "frame": 0.02, "own": true, "spelling": { "weight": 0.2, "bonus": 0.4 }, "beam": 16 }
}
```
```json
{
  "id": "whisper-kn-1", "type": "whisper", "name": "…", "licence": "Apache-2.0", "languages": ["kn"], "precision": "q4", "webgpu": "yes", "memoryMB": 600,
  "files": { "encoder": "encoder.onnx", "decoder": "decoder.onnx", "decoder.data": { "path": "decoder.onnx_data", "external": "decoder.onnx_data" }, "tokenizer": "tokenizer.json" },
  "mel": { "kind": "whisper", "mels": 80, "fft": 400, "window": 400, "hop": 160 }, "whisper": { "alignmentHeads": [[5, 3], [5, 9]] }
}
```

Fields that are easy to get wrong:

| Field | Meaning |
| --- | --- |
| `webgpu` | `needed`, `yes`, or `no`. int8 graphs belong on the processor: `no` |
| `ctc.frame` | seconds per output step: 0.02 for wav2vec2, 0.04 or 0.08 for conformers |
| `ctc.space` | what marks a new word: `▁` at its front, `\|` or a blank between |
| `ctc.own` | one alphabet for all languages: only letters of the chosen language, digits and marks may be written |
| `ctc.columns` | the languages have separate columns in the table; `vocab` then holds one list per language |
| `ctc.even` | `false` if the wave must not be brought to mean 0 and deviation 1 |
| `spelling.kn` | letter statistics of one language (format on top of `spelling.ts`). Only the chosen language's file is downloaded |
| `whisper.alignmentHeads` | from the model's generation config. Without them, or without attention outputs, word times are estimates |
| `whisper.plain` | `true` for English-only Whisper models: they are not told a language |

## How it works

Everything is in `web/src/ai/speech`, starts when the Captions panel opens, and runs in its own worker.

| File | Does |
| --- | --- |
| `worker.ts` | loads model and runtime, asks the page for sound, hands out words and progress |
| `manifest.ts`, `shelf.ts` | list of models and choice; storage in parts, checked by fingerprint, resumed after a break |
| `dsp.ts` | to 16 kHz, log-mel as Whisper and NeMo make it (compared with reference numbers) |
| `cutter.ts` | finds speech against the background noise and cuts at pauses; endless talk is cut with an overlap |
| `ctc.ts`, `spelling.ts` | search over letters, helped by spelling; word times from the frames |
| `whisper.ts` | decoding with cache, timing by attention, and guards: no text for silence, loops are cut off, doubtful pieces are tried again |
| `listen.ts`, `stitch.ts` | the whole way, piece by piece; joins overlapping pieces without losing or doubling words |

- Sound is read 8 seconds at a time by the engine's own reader, also on iPhones without a sound decoder. A second of a file that was cut or used twice is heard once.
- The runtime is ONNX Runtime Web (MIT), served from the app's own files: 15 MB for the processor, 29 MB for WebGPU. Neither it nor a model is part of the first load or of the offline list. They download when someone presses Generate, after the size is shown, and then work without a network.
- On small devices only one graph is open at a time, and the worker ends after 4 seconds of rest, which gives its memory back.
- Word times live in the caption (`words`, seconds from its start; `core/words.ts`), so splits, trims, moves, joins, speed changes and typing keep them right. Karaoke and word-by-word styles use them. Words the model doubted are dotted.
- Everything Generate makes is one step to undo. Stop keeps what was heard.

## Limits

- WebGPU and real iPhones were not tried. The test machine has neither. If the graphics chip fails before the first word, the processor takes over.
- Memory: the engine held 554 MB for the 300M model with pieces of up to 14 s and 350 MB for Whisper base.en; the model file is in memory once more while it opens. The app lets iPhones try (limit 1000 MB) and refuses the 300M model on phones that report 2 GB or less (limit 500 MB). The first test on a real iPhone decides whether that is right.
- Speed: the README measured 1.6 s of work per second of sound for the 300M model with one thread. A one-minute video then takes over a minute and a half on a computer, longer on a phone without WebGPU.
- In Indian languages only that language's own letters are written. English words inside Kannada come out in Kannada letters or badly, and a video that is all English needs English chosen.
- One processor thread, unless the host sends the headers for an isolated page.
- Reversed clips are skipped. Two people at once, singing and loud music will be written badly by any model of this size.
- Tamil, Telugu, Malayalam and Hindi captions use the device's own letters where the chosen style's font has none; Kannada has its own fonts in the app.
- The browser may clear stored models when space is short. They then download again.

## Tests

`tests/speech.test.ts` (parts), `tests/listen.test.ts` (whole way in Node), `tests/words.test.ts` (times through edits), `tests/score.test.ts`, and in the browser `tests/e2e/run.mjs '^45-captions'`. The stand-in graphs come from `tools/speech_standins.py`.
