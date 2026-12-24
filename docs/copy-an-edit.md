# Copy an edit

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
