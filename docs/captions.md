# Captions from speech

Pick a language, press Generate, get captions timed word by word, tap a word to correct it. Kannada first, then Tamil, Telugu, Malayalam, Hindi and English. The sound never leaves the device.

**The models** (chosen and measured in `epic-cut-models/README.md`) are not in git, because they are large. Without them the app says "Not yet" for each language and offers typing along, empty captions where people speak, and subtitle files. To put them in:

```
cd web
node tools/speech-pack.mjs tools/speech/indic-300m.json  --from=/path/to/epic-cut-models/captions
node tools/speech-pack.mjs tools/speech/english-base.json --from=/path/to/epic-cut-models/captions
```

For Kannada, add `tools/speech/kannada.json` as well (files in `epic-cut-models/captions/kannada-4`; `kannada-large.json` still takes `kannada-2`). The app then takes it for Kannada by itself, because its score is better, and the 300M model for the other four. See [Kannada](#kannada).

| Model | Languages | Download, with the 15 MB runtime (29 MB with WebGPU) | Wrong words / letters |
| --- | --- | --- | --- |
| Omnilingual ASR CTC 300M v2, shrunk, with spelling files from AI4Bharat Sangraha | Kannada, Tamil, Telugu, Malayalam, Hindi | about 270 MB + runtime | kn 21.8 / 4.3 %, ta 39.4 / 12.3, te 29.0 / 6.2, ml 22.1 / 3.8, hi 20.6 / 7.9 |
| Whisper base.en | English | 79 MB + runtime | 9.4 / 5.2 % |

Those errors are the README's (FLEURS, clean read speech, native engine), not measured again with this code: there is no recorded speech in an Indian language on the test machine. Real videos will be worse. Both models are Apache 2.0; the spelling files need the credit to AI4Bharat Sangraha (CC BY 4.0), which stands under "About this model". The larger 1B model is more accurate, but it is a 627 MB download and three times slower, so it has no recipe.

What was checked here with the real models, on a computer voice speaking English: Whisper wrote 91 of 92 words right (1.1 % wrong). The 300M model, not yet held to Indian letters, wrote the English sentence with one wrong word. Its spelling search gives the same result as the delivered script. In the browser, with the strict policy, English captions came out right from a video.

## TinyASR, from 30 December 2026

Telegram's TinyASR (github.com/dkaraush/tinyasr, commit c2e03f2, Apache 2.0, models trained mainly on YODAS v3, CC BY 3.0, speech found by Silero VAD, MIT) now hears all six languages. Three recipes, files in `epic-cut-models/captions/tinyasr`:

```
cd web
node tools/speech-pack.mjs tools/speech/tinyasr-south.json   --from=/path/to/epic-cut-models/captions/tinyasr
node tools/speech-pack.mjs tools/speech/tinyasr-hindi.json   --from=/path/to/epic-cut-models/captions/tinyasr
node tools/speech-pack.mjs tools/speech/tinyasr-english.json --from=/path/to/epic-cut-models/captions/tinyasr
```

Each brings its own WebAssembly engine (0.9 MB; `engine` with relaxed SIMD, `engine.simd` for browsers without it, Safari among them; both write the same words), so the ONNX runtime is not downloaded for captions. `first: true` makes the app take them before the measured models; take it out of a recipe to go back to the older model for those languages. On 31 December the owner chose it for all six languages: the app's list now names these three alone, and a device lets go of the older files by itself. The older recipes stay in `tools/speech` and their files in `epic-cut-models/captions`, so packing them again brings them back. `src/ai/speech/tinyasr.ts` hands the engine pieces of at most 20 s from `listen.ts`: its own long-file pass skipped 41 s in the middle of a 57 s video, short pieces never did. Beam 4 since 1 January 2027, see below.

| Download | Languages | Memory of the engine | Speed, one thread, cloud computer |
| --- | --- | --- | --- |
| 43.0 MB | Kannada, Tamil, Telugu, Malayalam | 146 MB | 5 to 6 times as fast as the sound |
| 35.5 MB | Hindi (the file also holds Marathi and Urdu, not measured, so not offered) | | 8 times |
| 37.1 MB | English | | 13 times |

Before: Kannada 262 MB of model plus 15 MB of runtime, 0.7 to 1 times as fast as the sound; Tamil, Telugu, Malayalam, Hindi 270 MB, 0.3 to 0.7 times; English 79 MB, 3 times.

**Kannada**, words right, both sides by the English rule below (the same sets as the table above):

| | FLEURS 200 | MILE 188 | Questions 100 | Noise 60 | Everyday 200 | English words of everyday talk (191) | His own video, 59 s (estimate) | English words of his video (90) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| kannada-300m-4, on the page | 81.6 | 77.5 | 67.8 | 76.2 | 40.9 | 57.6 | 55.2 | 55.6 |
| TinyASR | 81.2 | 76.5 | 70.9 | 76.9 | 41.4 | 57.1 | 62.8 | 61.1 |
| kannada-1b-2, computers only | 83.7 | 77.6 | 70.0 | 79.3 | 37.0 | | 69.8 | 64.4 |

Strict (every letter and space): TinyASR 81.0, 77.0, 70.0, 76.6, 37.5 against 80.9, 76.4, 66.5, 76.0, 40.8.

TinyASR writes most English words inside Kannada in Kannada letters. The English rule counts those right when the app's list knows the word, but people see Kannada letters. Counted only when the word is shown in English letters: his video 45.6 % against 55.6 % now, everyday talk 57.6 % against 57.1 %. `english.kn` gained 101 spellings learnt from how TinyASR wrote 26 hours of SPRING-INX training talk (13,566 clips with English words) next to its reference, never the test sets or his video. One goes in when it lines up with the same English word at least twice, half the time or more, sounds like that word (`tasr` learn step, consonants compared) and is no Kannada word in Aksharantar: `ಸೊ` so, `ಓಕೆ` okay, `ಕಂಪ್ಲೀಟ್` complete, `ಫೋಕಸ್` focus, `ರೆಕಾರ್ಡ್` record. That took his video from 30 to 46 % and changed no other score by more than a word. A second list was added after that: 358 common words about video, phones, apps and work (`web/tools/speech/tinyasr/words.txt`), each spelled in Kannada letters from the CMU Pronouncing Dictionary by fixed rules (`g2k.py`), about 3,800 spellings, none that is a Kannada word in Aksharantar or in the SPRING-INX talk. It changed no score on the test sets (no Kannada word turned English). On his video it took English words in English letters from 45.6 to 46.7 %. The list was written as general vocabulary, but 35 of its words are said in his video (camera, cinematic, settings ...), so the fair figure is the one without them: 45.6 %, no change. TinyASR spells English words too freely for a list to catch them: it wrote ಸಿನಿಮೆಟಿಕ್ where the rules give ಸಿನಮೆಟಿಕ್. What stays in Kannada letters on his video is camera words (cinematic, professional, settings) that phone talk seldom uses; matching every Kannada word to an English one by sound alone was tried and turned Kannada words into English ones (ಸಾಮರ್ಥ್ಯ smart), so it is not in.

**1 January 2027: looking further ahead, quiet voices, more English spellings.** Four changes, none of them to the model file:

- *Beam 4, with a second look.* Beam 4 (the engine's own quality setting, 9 % more time) is better on clear speech and leaves words out in hurried talk. So a piece that comes out with fewer than 8 letters a second is heard once more with beam 1, and that reading counts when the first has less than nine tenths of its letters (`best` in `tinyasr.ts`; about a quarter of the pieces are heard twice).
- *Quiet voices.* Sound whose speech stayed under -58 dB gave no captions at all. `cutter.ts` now looks down to -76 dB, and a quiet piece is turned up before it is heard. Hiss, wind and a drum loop, loud or 48 and 60 dB down, still give nothing.
- *Kannada words that became English.* An English word in Kannada letters may carry a Kannada ending, and the list took ಬಾರಿಗೆ (this time) for "bar" + ಗೆ, ಕಾರ್ಯ (work) for "car" + ಯ, ಬೇಸಿಗೆ (summer) for "base", ಸಾರಿಗೆ (transport) for "sir", ಕಾಲಿನ (of the leg) for "call". Found by running the list over the words of Kannada Wikipedia and of the SPRING-INX talk; about 75 such words now stay (`keep`), and ಯ under another letter is no ending. Endings read as people write them: "bankನಲ್ಲಿ", before "bankಇನಲ್ಲಿ". A doubled last letter is known too: ಬಸ್ಸಲ್ಲಿ is "busನಲ್ಲಿ".
- *9,000 more spellings* of common English words (`web/tools/speech/tinyasr/wide.py`): every spelling the sounds of the CMU dictionary allow, kept when it is the plainest or when Kannada Wikipedia really writes it so.

Measured on other clips than the table above, before and after, both here. "A reader gets the word" does not count spacing and spoken spelling (ನಾನ್ or ನಾನು, ಎಲ್ಲಾ or ಎಲ್ಲ), nor words at the ends that only the clip or only its text has: many clips of the talk set are cut beside their text, so its strict count says little about what people see (`fair.py` of the working files; words of other clips put beside each other give 1 %).

| | Read, FLEURS test, 133 clips | Everyday talk, 300 clips |
| --- | --- | --- |
| Words right by the English rule | 82.3 -> **83.6** | 36.0 -> **36.9** |
| English words shown in English letters | 73.9 -> **87.5** | 62.7 -> **65.7** |
| A reader gets the word | 95.6 -> **96.2** | 77.2 -> **77.0** |

Other languages, 30 clips of the FLEURS dev set each, words right: English 84.7 -> 93.5 (three very quiet clips had no captions), Hindi 88.1 -> 89.5, Tamil 79.7 -> 80.8, Malayalam 76.5 -> 78.3, Telugu 76.9 -> 77.9.

So read speech is where it should be, and everyday talk is not: nothing outside the model moves it. TinyASR's makers put their float weights and their training program on Hugging Face on 1 January 2027; the Kannada letters of the model include the English ones, so it could be taught to write English words itself.

**The other languages**, words right on the first 30 FLEURS test clips each (English: 60, of which 16 are so quiet that `cutter.ts` hears no speech in them, for every model; the score is over the 44 both heard):

| | Tamil | Telugu | Malayalam | Hindi | English |
| --- | --- | --- | --- | --- | --- |
| Before (Omnilingual 300M; Whisper base.en) | 53.2 | 73.6 | 70.3 | 73.5 | 89.8 |
| TinyASR | 67.8 | 78.9 | 81.8 | 88.4 | 88.5 |

**In browsers** (31 December, `45-captions/realPeople`: two or three sentences a language from FLEURS under a test picture, 20 to 38 s, made in the app itself). Words right were the same in Chrome here, on five virtual Androids (Android 15 and 16, 2 to 6 GB, Chrome 124 and 133) and in Safari on virtual iPhones: Kannada 93.8, Tamil 83.3, Telugu 83.0, Malayalam 81.3, Hindi 93.9 to 96.3, English 92.7 to 95.1. Few sentences, so this shows that every browser writes what the engine writes, not how good it is; the table above does that. The slowest phone, 2 cores and 2 GB in software, listened to 28 s of Kannada in 27 s, the others in 11 to 19 s.

## What people see

They pick a language, press Generate and get one bar from 0 to 100 % (`ui/panels/inspect/whole.ts`). Bringing in the files is its first part, opening them a small second one, listening the rest; when the files are there the bar is listening only. Shares go by the time each part is likely to take (the speed of listening is measured on the device and remembered). The bar never goes back and creeps on between two reports, so it never looks stuck. No screen of the captions names files or their size (the owner's wish, 24 December 2026); how much is kept, and the button to remove it, stand under "Files for captions" in About and licences.

A part that breaks off is asked for again three times before anything is said. Then the panel says what happened, keeps what has arrived, and the button reads "Try again". Space is checked before the start. When a better model for a language comes with a new version, the older one is removed after the new one is there, unless its spelling files show that another language uses it.

## Words in random places

Instead of one place for every line, the words can land all over the picture, a few at a time, each in its own letters and colour. "One place / Random places", the font style (Mixed, Bold, Clean, Handwritten, Elegant) and the colours (Colourful, Soft, White) stand above Generate and, for captions that exist, in the Style tab.

- `core/spots.ts` does all of it without the page: lines fall into phrases of one to three words, phrases into scenes of one to three that show together and leave together. The second stands lower and to the side, like a stair, or goes on in the same line. Nothing flashes by: a word that is followed at once by others shows with them.
- A place is the best of 90 throws: inside the picture (5 to 95 % across; 7.5 to 84 % down on a tall one, as the apps it is shown in cover the foot), off every face, off the other words, far from the last place, rather not in the middle. When a face fills the picture, the letters get a little smaller. The same number gives the same picture, so it can be tested.
- Faces come from the same finder as tracking, in pictures drawn without any text (`ui/panels/inspect/spots.ts`, message `faces`, `bare` in the engine). If that fails or takes over 40 s, words only keep inside the picture.
- Each phrase is an ordinary caption with `spot` on it (which line it belongs to, which style): it can be dragged, retyped and restyled like any text. Letters type on for as long as the words are spoken.
- Changing fonts or colours leaves the places, also those set by hand. "Shuffle places" throws again, the small button on a caption throws for that one only, "One place" puts the lines together again with all their words and times. SRT and TXT files always hold whole lines.
- Fonts are chosen per writing, so a Kannada word with an English one beside it gets two that go together ([fonts.md](fonts.md)).

When bars lie above and below the film, words stay on the film. They rather go to a plain part of it: the light in the same pictures is measured in squares, and a place where light and dark mix costs more.

### Ready styles

`core/readystyles.ts`, chosen in the same row ("Ready styles"). Each sample in the panel moves and is laid out by the same code as the video.

| Style | What it does |
|---|---|
| Handwritten and bold | a few words at a time in one tight block: thin written lines, and under or between them one heavy, worn word about a third wider, now and then only an outline. Words come as they are spoken. Black or white writing, by how light the film is there |
| Scattered | single words in one colour step across the picture, up or down, and stay until the group is done. Latin letters in a narrow or a fat serif, others in a plain font |
| Cinema | small, wide-set white lines typed as they are spoken, low in the middle and now and then high up; single words in amber; the first words as a large title, the last ones in red between two thin bars |

Each has colours of its own. A change of colour leaves words and places; another style lays everything out again. The pieces are ordinary captions, so font, size, colour and place can be changed by hand.

Two things came with them and can be used on any text: **Worn print** (Stroke section; spots and scratches rubbed off the letters, `worn` in `TextStyle`) and **People in front of the words** (Style tab of the captions, `behind` on the clip): the people of the main video are drawn once more over the words. It uses what was cut out of the clip, or else finds people by itself, which costs time on a small phone, so it is off at first.

Tests: `tests/spots.test.ts`, `tests/e2e/scenarios/46-spots.mjs`.

## Kannada

Measured on 24 and 25 December 2026 on clips nobody trained or tuned on. A word is right only when every letter and space agrees. Everything ran on a cloud computer; the app's own code was compared on 25 of the clips and gave the same results.

| Words right (letters right) | Read, Google FLEURS, 200 clips | Read, IISc MILE, 188 | Spoken questions, 100 | FLEURS with street noise, 60 | Everyday talk, 200 |
| --- | --- | --- | --- | --- | --- |
| Before | 78.3 % (95.7) | 72.0 % (93.9) | 44.2 % (78.0) | 72.4 % (93.0) | 17.4 % (50.6) |
| `kannada-300m-1`, 376 MB | 81.7 % (96.2) | 73.7 % (93.6) | 61.1 % (88.6) | 73.9 % (93.5) | 28.5 % (65.2) |
| `kannada-300m-2`, 376 MB | 81.5 % (96.0) | 78.8 % (97.0) | 65.0 % (89.4) | 75.0 % (93.4) | 31.0 % (66.5) |
| `kannada-300m-3`, 376 MB | 82.0 % (96.0) | 77.4 % (94.5) | 66.6 % (89.4) | 76.5 % (94.1) | 32.4 % (66.3) |
| `kannada-300m-4`, 378 MB, now in `kannada.json` | **80.9 %** (95.0) | **76.4 %** (93.2) | **66.5 %** (88.5) | **76.0 %** (93.2) | **40.8 %** (74.3) |
| `kannada-1b-1`, 905 MB, for strong computers | 85.0 % (96.8) | not measured | not measured | 81.3 % (95.8) | 27.5 % (62.4) |
| `kannada-1b-2`, 908 MB, now in `kannada-large.json` | **84.4 %** (96.4) | **77.5 %** (94.1) | **68.4 %** (90.1) | **80.9 %** (95.6) | **36.2 %** (72.8) |
| the same with every weight in 4 bits, 645 MB (pc.onnx 529 MB) | 84.0 % (96.3) | 76.8 % (94.1) | 65.2 % (88.3) | 81.1 % (95.5) | 34.9 % (71.8) |

"Before" is the shared 300M model with letters of other scripts already folded into Kannada; as the app first ran it, without that, it had 77.9, 72.0 (noise) and 16.4 % (talk). The scores are right to about 2 to 3 points, the questions and the noise set to about 5. The second version heard 29 more hours, 40 % of them from 40 hours of the MILE corpus: 5 points more on its own kind of reading, 1 to 4 on the rest, nothing on FLEURS. So more reading alone does not lift the FLEURS score any more.

The third version writes numbers right more often: 76 % of the 105 numbers above ten in all five sets, before 41 %. MILE writes its numbers in words, so figures count as wrong there; with both ways of writing accepted the third version has 82.8, 79.1, 67.0, 76.9 and 32.5 % (the second: 81.9, 78.7, 65.7, 75.5 and 31.0). A few forms were added to the number rules after reading these results; that moved no score by more than 0.4 points on the strict count.

When spaces do not count, the third version has 88.8, 85.6, 74.5, 82.5 and 42.8 %. Of the 18.5 % of FLEURS words the second gets wrong, 4.8 are numbers or English letters, 3.4 the same sound spelled another way (often the reference is the one misspelled), 3.2 only a space, 7 really misheard. **No version reaches 90 % by the strict count, and everyday talk is far from it.** The everyday set is phone conversation in many dialects; its writers spell freely and put English words in English letters, which always counts as wrong here (accepting them in Kannada letters gives 34.8 %).

**English words inside Kannada (fourth version).** People who speak Kannada say "color grading" or "download link" in every other sentence and want to read those words in English letters. The fourth version writes them so: it was taught 9 more hours with every English word of its training texts in English letters (a word list turns ones written in Kannada letters, like ಫೋನ್, into "phone"), the recipe allows small English letters (`latin`), a word keeps to one script, and `english.ts` with the file `english.kn` (Kannada spellings of about 4,000 English words, and 41,000 English words to mend one that came out a letter off) puts right what is left and joins a Kannada ending: "videoದಲ್ಲಿ". The sentence model was taught the same mixed text. The rule for scoring: every English word in English letters on both sides, its Kannada ending joined, names and Indian words in Kannada letters. By that rule, on the same clips:

| Words right, both sides by the English rule | FLEURS | MILE | Questions | Noise | Everyday | English words of everyday talk (191) | His own video, 59 s (estimate) | English words of his video (90) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `kannada-300m-3` with the same word list | 81.3 % | 77.0 % | 66.3 % | 74.7 % | 36.6 % | 47.6 % | 40.7 % | 22.2 % |
| `kannada-300m-4` | 80.7 % | 77.0 % | 67.3 % | 74.4 % | 41.3 % | 63.4 % | 55.2 % | 55.6 % |
| `kannada-1b-1`, the large one before | not measured | not measured | not measured | not measured | not measured | not measured | 43.0 % | 25.6 % |
| `kannada-1b-2`, the large one taught the same way (only its upper 14 layers, for memory) | 83.7 % | 77.6 % | 70.0 % | 79.3 % | 37.0 % | 57.1 % | 69.8 % | 64.4 % |

Shrinking the large one: with every weight in 4 bits its model file is 529 MB instead of 792 MB; it runs as fast (288 s for his 59 s video on one thread, 286 before) in 1.6 GB of memory instead of 2.6 GB, and on his video gets 66.9 % of words and 62.2 % of English words. Feed-forward weights in 2 bits (433 MB) cost 5 points on read and 9 on everyday speech, so that one was dropped. Files: epic-cut-models/captions/kannada-large-2-small.

The strict count above drops about a point on read speech only because those references write English words in Kannada letters. His video has no checked text: the text it is measured against was written once from listening and not changed afterwards, and words added to the list after the video came in were left out of the list for this measurement (with them: 56.4 % and 57.8 %). The first version had 19.8 % of its words and 7.8 % of its English words right by this rule. Kannada words of his video came out right less often than with the third version (59.8 % against 65.9 %), while on everyday talk they rose (47.8 % against 44.5 %); one 59 second clip says little alone. Of Kannada words, 1 to 2 % are turned into English by mistake.

What was wrong, biggest first:

1. **Letters thrown away.** The model has one alphabet for all languages and picks the script itself. Read Kannada comes out in Kannada letters, everyday Kannada often in Hindi, Telugu or Latin ones, and `own` deleted those. Half words, single letters and empty captions were the result. `alike` in `languages.ts` now gives each such letter's chance to its Kannada twin. It works for all five Indian languages; read Tamil, Telugu, Malayalam and Hindi score as before (30 clips each).
2. **The model did not know everyday Kannada.** It was taught with SPRING-INX (SPRING Lab, IIT Madras) and FLEURS, both CC BY 4.0: about 11 hours heard by the 300M model, 4 by the upper 14 layers of the 1B model. The second version went on for 29 hours with 40 hours of the MILE corpus (IISc Bangalore, openslr.org/126, CC BY 2.0; the owner asked for no more than that) and Google's Simple Voice Questions (CC BY 4.0) added. The delivered weights are a mix of 70 % taught and 30 % original (half and half in the first version), which kept read speech as good as it was. English words were taught both in English and in Kannada letters, the latter from AI4Bharat Aksharantar (CC0, CC BY) and a list by hand.
3. **Nobody judged the sentence.** `sense.ts` asks a small language model (Goldfish `kan_knda_1000mb`, Apache 2.0, also taught everyday and then read Kannada, 4 bit, 100 MB) which of the 24 best readings people would write. It removes 13 to 19 % of the wrong words of read speech.
4. **Numbers.** The training texts had figures, but nobody says "0": 2005 came out as 215, 80 as 8. In the third version every figure in those texts was replaced by the words that were said (the reading that fitted the sound best), the model may write no figures at all (`spoken`), and `figures.ts` turns number words into figures afterwards: "ಎರಡು ಸಾವಿರದ ಐದರಲ್ಲಿ" becomes 2005ರಲ್ಲಿ. Up to ten, and a bare hundred, thousand, lakh or crore, stay words.
5. **Stray letters without speech.** A piece with fewer than 0.7 letters per second of sound is dropped. Made-up wind, music, birds and steps give no captions. Distant voices still give some.

Speed on one processor thread of a busy cloud computer: about 2 s of work per second of sound for the smaller version (675 MB of engine memory), 5 s for the large one (1.7 GB). So the large one is only sensible with a graphics chip or several threads; it is not meant to be packed until that is measured. Neither ran on a real phone or on WebGPU.

What could still help: more hours of teaching on everyday talk, which rises a point or two with each round; and SraVaani-1.0 of ARTPARK/IISc (MIT), whose page asks for a sign-in and contact details, so it was not tried.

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
| `ctc.spoken` | the model writes numbers as words; `figures.ts` makes figures of them (Kannada only) |
| `ctc.own` | one alphabet for all languages: only letters of the chosen language, digits and marks may be written |
| `ctc.columns` | the languages have separate columns in the table; `vocab` then holds one list per language |
| `ctc.even` | `false` if the wave must not be brought to mean 0 and deviation 1 |
| `sense.kn`, `sense.kn.words` | sentence model of one language: graph with `ids` and `mask` in, `chance` out, and its unigram `tokenizer.json`. `ctc.sense` says how much it counts |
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
| `ctc.ts`, `spelling.ts`, `sense.ts` | search over letters, helped by spelling; choice among the best readings; word times from the frames |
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
