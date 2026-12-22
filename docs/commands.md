# Type an edit

A person types what they want, the app does it on the device, at once and without a network. Typed only, no voice. There is no language model: a word list and rules read the sentence in about 0.1 ms on a computer.

Open it with **Type** at the right end of the phone's bottom bar, with **Type an edit** above the timeline on a computer, or with Ctrl K (⌘ K).

## How it works

| File in `web/src/ai/commands/` | Does |
| --- | --- |
| `words.ts` | which words stand for which idea, in English, Hindi, Kannada, Tamil, Telugu and Malayalam, in their own letters and in Latin ones |
| `names.ts` | everyday names for filters, effects, transitions, songs, sounds, stickers, fonts ("vhs", "sad piano") |
| `read.ts` | mends typing mistakes, reads numbers, times and which clip is meant |
| `understand.ts` | the rules: parts the sentence, turns each part into an order (`plan.ts` lists all orders) |
| `again.ts` | "a bit less", "only on this clip", "again": the last order once more, changed |
| `examples.ts` | sentences that work: suggestions, nearest meanings, help |
| `pick.ts`, `cuts.ts`, `listen.ts`, `do.ts` | find the clips, the stretches to cut, and change the project. Pure functions, tested without a browser |

`web/src/ui/type/run.ts` carries a plan out in the open project and does what needs the engine or a model: captions, music, following a face, reels, export. `TypeEdit.tsx` is the screen. All of it is loaded when the field is first opened.

**Undo.** `asOne` in `ui/store.ts` joins every edit of one sentence into one step.

**Nothing is guessed that takes something away.** Each step has a certainty. Below 0.6, or when a deleting order was only half understood, nothing is done and the choices are shown as buttons. Cutting noise, hums, repeated or named words always shows the list first. So does cutting silence when the video is longer than 90 s, when there are more than 24 parts, or when more than 35% would go.

**Nothing chosen** means the whole main track for looks, sound and speed, and the clip at the playhead for cutting, moving and deleting. The answer says which clips it was.

**Quiet and noisy parts** come from the loudness readings of the waveform (50 a second). Quiet is judged against the clip's own background. Noise is told from speech by its rhythm: speech dips several times a second, a fan does not. With captions, nothing in which a word is spoken counts as noise.

## What can be typed

These are only examples; other words, order and spelling work too, and several wishes can be joined: "cut the silent parts, add Kannada captions and make it vertical".

**Cut**: cut the silent parts · cut the noisy parts · cut the first 5 seconds · cut the last 3 seconds · cut from 0:10 to 0:15 · keep only 0:05 to 0:20 · split here · split into 3 equal parts · split at the scene changes · delete this clip · delete everything after the playhead · trim 2 seconds from the start · remove pauses longer than 1 second · delete the last clip · keep only this clip · move the last clip to the start · swap clip 1 and 2 · reverse the order of the clips · shuffle the clips · close the gaps between clips · duplicate this clip · set every photo to 2 seconds

**Words**: remove the ums and repeated words · cut the word "basically" · go to where I say "hello" · delete all captions · make the captions yellow · move the captions to the top · make the captions bigger · hide the captions · add captions · add Kannada captions · add Hindi captions with karaoke style · add English captions in yellow

**Time**: make it 2x speed · slow motion · make it a bit faster · add a speed ramp · reverse the clip · freeze this frame for 2 seconds · normal speed · speed it up to fit 30 seconds

**Sound**: add happy music · add energetic music · add calm music · add a whoosh sound at 0:03 · make it louder · set the volume to 50% · mute the video · mute from 0:05 to 0:10 · reduce the background noise · make my voice deep · detach the sound · lower the music when someone speaks · make the music quieter · fade out the music · cut to the beat · mark the beats · remove the music

**Shape**: make it vertical · make it square · make it 16:9 · fill the screen · fill the empty space with blur · show the whole picture · follow the person and make it vertical · crop the top by 10%

**Look**: make it cinematic · make it brighter · make it warmer · more contrast · black and white · make it look like night · make it look vintage · fix the colours · add the golden hour filter · add the VHS effect · add the glitch effect from 0:02 to 0:04 · add snow · sharpen it · remove the filter · apply this look to all clips · add smooth transitions everywhere · add zoom transitions · remove all transitions

**Move**: slowly zoom in · zoom in here · slowly zoom out · rotate it 90 degrees · mirror it · make it smaller · put it in the top right corner · make it 50% transparent · move it from left to right · add motion blur

**People**: remove the background · blur the background · blur my face · blur all faces · put a spotlight on the person · zoom in on my face · put sunglasses on my face

**Text**: add text "Hello" at the top · add a big yellow title "My trip" · write "Thank you" at the end · add a heart sticker · add a red arrow in the top left corner · make the text bigger · make the text red · make the text bold · change the text to "Welcome" · animate the text with typewriter · move the text to the bottom · make the text follow the face · delete the text

**Finish**: make a 15 second reel · save as a template · export in 1080p · save as 4K · save this picture · set 30 fps · undo

Also: marker, group and ungroup, bring to front, hide and show, keyframe, blend, opacity, chroma key, rename the project, go to a time, play, pause, select a clip, open a panel, redo.

**After an order**: a bit less · more · too much · not enough · half as much · only on this clip · on all clips · only on the second clip · only for the first 5 seconds · same on the next clip · again · undo that. They work while the last typed edit is still the newest change.

**Other languages**: main orders only. "shuru ke 3 second hata do", "gaana hata do aur video vertical karo", "modala 5 second cut maadi", "ಮೌನ ಭಾಗಗಳನ್ನು ತೆಗೆದುಹಾಕಿ", "कैप्शन जोड़ो". Written by us and not yet checked by native speakers.

## Adding an order

1. A new word for something that exists: add it to its line in `words.ts`, or in `names.ts` for a filter, effect, song or sticker.
2. A new order: add it to `Op` in `plan.ts`, a rule in `understand.ts` (special rules stand first), and a case in `HANDLERS` in `do.ts` that changes the project and returns what was done in plain words, or throws `No` with the reason. If it needs the engine, put it in `step` in `run.ts` instead.
3. Add sentences to `tests/typed/table.ts` and an order with its result to `tests/commands.test.ts`. Add one good sentence to `examples.ts`.

## Tests

- `tests/typed/table.ts`: more than 740 sentences with their meaning, read by hand. `tests/commands.test.ts` also runs 60 orders on a project, 60 chains of 12 orders at random, and checks that each suggestion is understood.
- Unseen sentences, 60 at a time, written after the rules were finished: 40, then 44, then 47 of 60 exactly right on the first run. After each run the misses were mended and moved to the table, so only these first runs say how well new sentences do. They were written by the maker of the rules, not by real users.
- `tests/e2e/scenarios/47-typed.mjs`: sentences typed into the real screen.

## Limits

- It cannot find a moment by what is seen ("where the dog jumps"), steady a shaky video, translate, remove an object, or take noise out from under a voice. It says so and offers the nearest it can do.
- "Reduce the noise" only turns the pauses down. "Um" and repeated words go by the captions, and speech readers often leave hums out.
- A name, title or said word that contains an order ("add text cut here and add music") needs quotes.
- Edits made by hand while a typed order is still working join its undo step.
