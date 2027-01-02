# Match edit

**Since 2 January Match edit makes no drawn lines**, because too often a line was made up ([why](template-score.md#no-drawn-lines-any-more-2-january)). What is written about drawn lines below is from before.

A working name. For people who cannot edit: give a finished video whose edit you like, add your own shots, get the same edit with them on the timeline. Everything happens on the device. Of the video only the recipe is kept, as templates already do.

## The way through, in five steps

1. **The video.** From the device, from this project, or a link. The study of templates looks at it.
2. **What to copy.** The breakdown in plain words, one row for each part: cuts, transitions, texts, effects and colours, pictures on top, speed and movement. Each has a tick, and there is one for all. Below it: what the study was not sure about. The sound is a row without a tick, because it is never copied.
3. **Your shots.** A strip of numbered places. Each says how long it is and what kind of shot was there, as far as that is known. Shots go in by order. Tap two places to swap them, or drag one onto another. For a shot that is longer than its place: which part is used. In plain words below: which shots are used twice, slowed down, held on their last picture, or left over.
4. **Your sound.** A song or a voice from the device, or none. When it has clear beats: keep the timing of the video, or move the cuts to the beats of the song. Keeping is the default.
5. **Your words.** The edit opens as a normal timeline, with the list of all texts open when there are any. One undo takes the whole edit away again.

## What is reused

| Part | From |
| --- | --- |
| Study, links, stopping, forgetting the video | `ui/panels/fx/make.ts`, `Maker.tsx` |
| Recipe, places, laying it out, moving to other beats | `core/template.ts` |
| All texts | `ui/panels/Texts.tsx` |
| Changing single places later | `ui/panels/fx/Fill.tsx` |
| Moments of a shot: sharp, moving, people | `scanClip` in `engine/study.ts` |

New: `core/copy.ts` (parts, needs, plan, building; pure, no browser), `engine/seen.ts` (what kind of shot was in each place), `ui/copy/` (screens).

## Data

```ts
Part  { id, name, lines[], unsure[], count }          // one row of the breakdown
Need  { n, dur, start, box, say[] }                    // one place: what goes in
Shot  { id, dur, good? }                               // one file of the person; dur 0 is a picture; good: moments and marks
Fill  { n, shot, from, use, speed, hold, again }       // one place filled: seconds from the file, slowed, held at the end
Plan  { fills[], left[], notes[] }                     // everything that will be done, and what to tell the person
```

`planOf(needs, shots, choices)` decides, the screen shows it, `buildCopy(project, template, plan, sound)` does exactly that. So what is said and what is done cannot differ.

Rules of the plan:
- In order. What the person swapped or moved stays as they put it.
- Fewer shots than places: they come again, each time with another part, from the unused stretch first. Said.
- A shot shorter than its place: up to a quarter longer by slowing it down (speed 0.8), the rest holds the last picture. Said.
- More shots than places: the last ones stay in Media. Said, with their names.
- Which part of a long shot: the calmest, sharpest stretch, with people when the place had people. Until the shot has been looked at: a fifth in, and never the first moments, which usually shake.

## The measure, fixed before building

The finished **timeline** is compared, not the recipe that led to it: the project is read back into cuts, layers, texts and lines.

1. **Cuts, transitions, layers, words, text timing, place, look, drawn lines**: exactly the measure of [template-score.md](template-score.md) (`judge` in `tests/practice/score.mjs`), against the answer sheet of a practice video.
2. **Speed and movement**: share of the places whose speed (between 0.8 and 1.25, or the same curve), frozen end (0.1 s) and moves (first and last value within 0.03) are as in the recipe.
3. **Effects and colours**: twice the hits over what is in the recipe plus what is on the timeline. A hit has the same name, starts and ends within 0.1 s, and is as strong within 0.1. Colours count once for each place.

The score of a video is the plain mean of the parts it has. The goal is 95.

Two numbers are kept apart:
- **Building**: the answer sheet itself is fed in as the recipe. Whatever is missing now was lost by building. Also run on the ready-made templates, which have speed changes and effects, compared with themselves.
- **All the way**: the practice video is studied, then built. Speed and effects are left out here, because the answer sheets do not hold them; counting them would only have made the number nicer. Building's number minus this one is what the study got wrong.

Both are run with enough shots, and again with too few and too short ones. Holding a last picture must not count as a cut; a shot slower than 0.8 counts as wrong.

Weak spots: how wide the letters are is taken from the study or the answer sheet and scaled with the size on the timeline, not measured again in the picture. The kinds of shots that are suggested are not part of the score.

## Scores on 24 December

`cd web && node tests/copy/score.mjs FOLDER '^held' --studies=SAVED` (the folders are the ones of [practice-videos.md](practice-videos.md)).

| | Enough shots | Too few and too short ones |
| --- | --- | --- |
| **Building**, answer sheets of the 8 practice videos | 100.0 (lowest 100.0) | 99.7 (lowest 97.5) |
| **Building**, answer sheets of the 8 exam videos | 100.0 (lowest 100.0) | 99.5 (lowest 97.5) |
| **Building**, 34 made recipes with speed changes, effects, split screens | 99.9 (lowest 97.2) | 99.9 (lowest 95.8) |
| **All the way**, practice videos | 76.6 (lowest 64.1) | 76.6 |
| **All the way**, exam videos | 84.4 (lowest 73.2) | 84.4 |

The second number is the same as the score of the study alone: building loses nothing. So the way to 95 leads through the study (`engine/study.ts` and the readers), not through this feature. The studies used here were saved on 23 December in the afternoon; make new ones after changes to the study. The practice videos are harder than most reels: words of a fraction of a second in every one.

### In the night: reading the video

Only the reading was changed (`shots.ts`, `layers.ts`, `strokes.ts` and the new `settle.ts`), not the measure. The words were not read again: the saved readings of the browser were used before and after, and everything else was worked out from small copies made with ffmpeg. Those copies are a little different from the browser's, and kinder: the same old code gets 87.9 on the first exam videos with them and 84.4 in the browser. So compare the two columns with each other, not with the table above.

| Part | Practice, 8 used for tuning | Exam, 8 old ones, not looked at | Exam, 5 new ones (`held-8` to `held-12`), never used |
| --- | --- | --- | --- |
| Cuts | 90.4 → 94.6 | 94.4 → 100 | 95.3 → 95.3 |
| Transitions | 82.9 → 97.5 | 94.4 → 100 | 86.0 → 86.0 |
| Layers | 20.0 → 100 | none in them, none made up now | 83.3 → 83.3 |
| Words | 94.3 (same) | 92.6 (same) | 92.5 (same) |
| Text timing | 82.5 → 89.3 | 87.0 → 88.2 | 82.9 → 84.1 |
| Text place and size | 88.0 (same) | 87.7 (same) | 81.4 (same) |
| Text look | 81.2 (same) | 83.4 (same) | 77.7 (same) |
| Drawn lines | 37.5 → 66.7 | 33.3 → 33.3 | 25.0 → 75.0 |
| **All, mean of the videos** | **77.9 → 89.1** | **87.9 → 89.8** | **82.4 → 85.5** |

Eight more practice videos (`tune-8` to `tune-15`), with the right words given, were used for tuning too: cuts 97.9, transitions 95.8, layers 73.3, drawn lines 89.6.

**The goal of 90 is not reached on videos that were not used for tuning.** Four exam videos were also read whole in the browser with the new code, as in the table further up (old → new): `held-1` 75.4 → 95.0, `held-4` 82.9 → 82.9, `held-10` 80.0 → 80.6, `held-12` 76.2 → 90.5; mean 78.6 → 87.2. `held-10` lost 10 points in words in that run: the computer was very busy, and the reader probably went into its mode for slow devices. That was not checked. The other exam videos and the reels have not been read again in the browser.

What was changed:

- A cut to a dark shot is no longer taken for black with a fade: a jump to black has to land on the blackest moment, and on real black.
- Somebody walking past, or words that fade in after a cut, no longer turn the cut into a slide, a whip or a punch.
- Square things in the scene that move through the picture, and quick words in one place, are no pictures on top. Pictures on top that come or go over a busy background get their start and end.
- Drawn lines go on when the picture behind them changes, are kept apart from words of another colour, and may be shorter or thinner.
- Starts and ends of words are looked up in every frame instead of ten times a second.

What was left then: the look of words, place and size of single letters, dissolves close to another cut, thin white lines that touch white words.

### 25 December: every word looked at by itself

`ai/text/relook.ts` is a second look at the letters after the words are known. Each word is cut out of the sharpest pictures the video has, not out of the 480 points wide copies, and without its line.

- **Weight** is told by how much of its area is ink, against our plain font from thin to fat; the bounds were set with 28 font files, none of which the exams use. **Serif or not** is told by which family of fonts lies better over the letters. **Colour, lean, place and size** come from the same cut-out.
- A line whose words differ in colour, weight or kind of font becomes several texts.
- **Start and end** of each word: how far its place is on the way from what lies around it to its own colour, picture by picture. A word in the same place before or after it sets the limit. A fade that is none is taken away. Slow devices (two cores) keep the times they had.
- A **dissolve** close to a cut, or while words come or go, is found by its mixture: most points a quarter, then half, then three quarters on the way (`melts` in `shots.ts`). Bright words beside a cut are no flash any more, and words that come one by one are no wipe (`onlyWords` in `settle.ts`).
- A **picture on top** whose end is seen clearly is followed back to the picture in which it came, also over a cut behind it.

Measured as in the night before: the words as the browser had read them then, everything else worked out again without a browser (`tests/text/node`).

| Part | Tuned on, 8 | Old exam, 8 | New exam, 5 |
| --- | --- | --- | --- |
| Cuts | 94.6 → 97.1 | 100 → 100 | 95.3 → 98.2 |
| Transitions | 97.5 → 100 | 100 → 100 | 86.0 → 91.0 |
| Layers | 100 → 100 | none in them | 83.3 → 83.3 |
| Words | 94.3 (same) | 92.6 (same) | 92.5 (same) |
| Text timing | 89.3 → 91.9 | 88.2 → 88.9 | 84.1 → 86.8 |
| Text place and size | 88.0 → 90.5 | 87.7 → 91.0 | 81.4 → 85.4 |
| Text look | 81.2 → 90.3 | 83.4 → 86.5 | 77.7 → 81.1 |
| Drawn lines | 66.7 (same) | 33.3 (same) | 75.0 (same) |
| **All, mean of the videos** | **89.1 → 92.0** | **89.8 → 91.0** | **85.5 → 88.3** |

The two exams were scored three times on this day, always only as means of the parts. The colour, weight and serif rules were last changed between them, for faults on the tuning set, on reel 2 and on the 28 fonts.

A third exam, `held-16` to `held-20`, was made for this (`make.py FOLDER --n=24`), and scored once, at the end. Its words were read by the same reader without a browser, so its level cannot be compared with the other two, only before and after:

| Third exam, 5 | Cuts | Transitions | Layers (1) | Words | Timing | Place | Look | Drawn lines (3) | **All** |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Before | 97.1 | 95.0 | 100 | 92.7 | 84.0 | 83.0 | 81.3 | 65.1 | **87.8** |
| Now | 100 | 100 | 100 | 92.7 | 86.0 | 84.6 | 85.5 | 65.1 | **89.9** |

Over all 18 videos the tuning never saw: 88.0 → **89.9**, lowest video of the third exam 81.3. The two reels of the template score, in the same way: reel 1 89.9 → 90.4, reel 2 83.0 → 82.9 (look 78.1 → 77.1). On the 148 short films of `tests/study` transitions found 92.2 → 94.1%, nothing worse.

**90 is reached on the old exam (91.0), not on the new one (88.3) and only just not on the third (89.9).** Not measured: how long the second look takes on a quiet machine, and a whole run in the browser (the one try ran into its time limit of three minutes on a very busy machine).

What is left, the largest first: look, place and size of big leaning words that lie over each other and of single letters or digits; words half covered by others, which are read wrong or not at all; drawn thin white lines that touch white words; pictures on top over a busy background.

### 25 December, morning: words by the moment they come

`ai/text/arrive.ts`. Where words lie over each other, touch, or are one letter long, a picture does not show where one ends and the next begins. But they rarely come at the same moment. What is new from one picture to the next, stays, and has one even colour is kept as marks of their own, white on black, without neighbours and without the picture behind them. After the words have been read as before, these marks are read too (`mend`):

- A word that was misread with its neighbour (`is old` for `i sold`, `mfirstjobpaid`) is put right, one that was missed is added. A word that was read whole and well is never replaced by a piece of itself.
- A word that was right gets the size and place of its own marks, and its first or last moment where that was far off. Flicker is no end.
- One word found twice in a place is one. A doubtful word for which nothing came is none.
- Letters that ran together are parted where every part is a common word (`wehadav anandno plan`). Names stay whole.
- Only marks that could change something are read, at most 20 and 3 more for each second of video. Pictures are those the quick reading fetches anyway.

### 25 December, noon: what kind of letters

Look was the largest loss over the 21 videos not used for tuning: look 2.1 points, drawn lines 1.9, timing 1.7, place 1.4, words 0.9, layers 0.8, transitions 0.5, cuts 0.3 (points of the mean score lost to each part).

- `ai/text/hand.ts` is a very small net of our own (22,000 numbers, 29 kB as text). It says of each cut-out word how likely it is light, regular or bold, with serifs, leaning. It learned from 52,000 words drawn with the files of 113 open font families, none of which the practice videos use, blurred and damaged. Making it again: `tests/text/hand`. About 4 ms of processor time a word.
- The same words in the same place again after a blink are one text with the loop Blink.

| Look / all | Old exam, 8 | New exam, 5 | Third, 5 | Fourth, 5 | Never scored before, 3 | Tuned on, 14 |
| --- | --- | --- | --- | --- | --- | --- |
| Before | 87.4 / 91.9 | 85.2 / 90.7 | 86.0 / 91.0 | 84.3 / 82.2 | 90.7 / 90.6 | 92.2 / 92.1 |
| Now | 90.3 / 92.7 | 89.2 / 91.2 | 86.6 / 91.1 | 87.4 / 82.6 | 91.9 / 90.8 | 93.8 / 92.3 |

The faults of the first four exams were listed one by one on this day, and blinking texts were found there, so they are not unseen any more. The three videos `held-13` to `held-15` were scored once before and once after. All of it was worked out in Node, not in a browser; the fourth exam and the three new ones count drawn lines the harder way, with how they were drawn. **95 is not reached on any set.**

### 25 December, 12:20: drawn lines and words read twice

**The numbers for drawn lines above were too low, because of how they were worked out.** Without a browser only one of the two ways of finding lines was run (`strokes.ts`); the app runs both (`strokes.ts` and `ink.ts`, joined in `study.ts`). The way without a browser now goes the same way. The measure itself was not changed. So the table has three rows: as it was worked out before, the same code worked out rightly, and the new code.

| All, mean of the videos | Old exam, 8 | New exam, 5 | Third, 5 | Fourth, 5 | Never scored before, 3 | Tuned on, 14 |
| --- | --- | --- | --- | --- | --- | --- |
| Before, only one way | 92.7 | 91.2 | 91.1 | 82.6 | 90.7 | 92.3 |
| Before, both ways as in the app | 94.1 | 92.1 | 93.6 | 87.2 | 93.2 | 95.5 |
| **Now** | **94.8** | **92.6** | **93.6** | **89.8** | **93.2** | **96.1** |

What was changed:

- `ink.ts`: the tip of a drawn arrow is easily read as a 7. A single letter whose points go on into a longer line of the same colour that was there first belongs to the line, and is no word. Curled marks in a row of words that came at once are digits nobody read; three and more in a row are a word nobody read; dark marks at the rim are the picture.
- `ai/text/twins.ts`: a piece of a line that was read whole goes, the lost end of a line comes back, a digit inside a word of another script is part of that word, words that came one by one get their own moments.
- `relook.ts`: words in other scripts get their start and end from every picture too, not only Latin ones.

The practice videos that are mostly drawn lines (11 of them, `tests/practice/pens.py`) are the same as before: 82.2. On the three videos never looked at before this round (`held-13` to `held-15`) the new code itself changes nothing (93.2 before and after); what rose there is only the right working out. Their faults were listed at the end of this round, so they are used up as well: the next check needs new ones. Nothing of this was run in a browser. **95 is reached only on the videos the rules were tuned on.**

What is left over the first four exams (23 videos), in points of the mean: look 1.7, timing 1.5, place 1.4, words 0.7, layers 0.7, drawn lines 0.4, transitions 0.4, cuts 0.2. The first three are mostly lost on words that lie over each other or stand for under 0.2 seconds. A word read wrong loses all four parts at once, so the way to 95 is a better reading of single letters, digits and words over each other. The fourth exam also loses to a picture on top whose end was missed and a dissolve that was placed 0.13 s late.

`tests/copy.test.ts` keeps building above 95 for each made recipe, and checks that the measure notices a shifted cut, other words, another colour, another speed and a missing transition.

## Limits

- What kind of shot stood in a place is said from what the study knows (standing still, filmed by hand, moving) and from one picture in the middle of it, looked at by the finder of people. Whether there is no person is only said when next to nothing was found. Landscape or detail, inside or outside is not known and not said.
- The finder of people can be wrong; nothing depends on it but the words and which part of a shot is preferred.
- Music and voice of the video cannot be told apart. Neither is copied.
- A photo in a place with a speed change shows no speed change.
- Going back to a link's app and a reload in between opens the same window again, but the ticks start over. Closing the window after shots were added keeps them in Media.
- After that, single places are changed in Templates, "Fill the template", as with every template.

## Changing it

- A new part to tick: `PartId`, `partsOf` and `only` in `core/copy.ts`; the screen follows by itself.
- What happens with short or missing shots: `planOf` only. `seat` carries it out.
- The browser scenario is `88-copy`. On a busy machine give it several minutes.

All of it is our own code, no library was added.
