# How well a template matches the video it was made from

"Turn a finished video into a template" is scored on two real reels that the owner supplied. They are other people's work: the reels, the lists of what is in them, and all pictures stay outside this repository. This page says how the score is made, so that it can be repeated with any video.

## The measure

For each reel a person writes down, from pictures ten to twelve times a second, what is really there: every cut (time, kind), every picture laid on top (time, box), every line of text (words, first and last moment, box, kind of letters, weight, italic, colour, and how it comes in where that is plain to see), and every line drawn by hand (time, box, colour). The list was written before any tuning. A script then compares the finished template with it. Each part is a number from 0 to 100, and the score of a reel is their plain mean, over the parts that the reel has.

| Part | What counts as right |
| --- | --- |
| Cuts | A cut within 0.1 s. Twice the hits, over the cuts in the list plus the cuts in the template, so made-up cuts cost as much as missed ones |
| Transitions | For every cut in the list: the template has it, and with the same kind of change (hard, flash, light leak, dissolve, dropping in). The opening and the ending count too, where they are more than a cut |
| Layers | Start and end within 0.1 s, and the two boxes share more than 0.6 of their area. Made-up ones cost |
| Words | Single words, small and capital letters treated alike, no other mistake allowed, seen at the right time and place. Made-up words cost |
| Text timing | Half for a start, half for an end within 0.1 s |
| Text place and size | Half for a middle within 3% of the picture, half for a width within 15% |
| Text look | Share of: serif or not, weight (light, regular, bold), italic, colour within 48 of 255 in every channel, and coming in at once where the list says so |
| Drawn lines | A quarter each for start, end (0.12 s), box (more than half shared) and colour. Made-up ones cost |
| Picture by picture | The template is filled with the reel's own moments and drawn at 90 times; the share of points that differ by no more than 32 of 255 in every channel |

A line of text that was not found gets nothing in timing, place and look as well. So one missed line costs four times, which is what a person feels who has to add it by hand.

Weak spots of the measure: the reel's own words and transitions are still in the pictures that the template is filled with, so the last part says nothing about missed words, and it counts a transition twice (the lowest pictures are all in the middle of one). Text printed on paper in the scene is not in the list, and neither are texts of a tenth of a second that nobody can read.

Two things in the script were settled after the first run, and both reels were scored again from the start with them: dots in a row part two words, and several lines drawn together from one point are one entry, compared with everything found inside it.

## Scores on 23 December

Measured on the build computer (4 cores, headless Chrome), not on a phone.

| Part | Reel 1 before | Reel 1 now | Reel 2 before | Reel 2 now |
| --- | --- | --- | --- | --- |
| Cuts | 94.5 | 94.5 | 88.2 | 96.8 |
| Transitions | 96.4 | 96.4 | 81.3 | 93.8 |
| Layers | 100 | 100 | 0 | 0 (one in the list, one other found) |
| Words | 78.6 | 90.9 | 59.0 | 57.6 |
| Text timing | 46.7 | 83.3 | 41.7 | 35.4 |
| Text place and size | 60.0 | 86.7 | 56.3 | 52.1 |
| Text look | 55.0 | 80.0 | 57.0 | 52.9 |
| Drawn lines | none in it | none in it | 0 | 50.0 |
| Picture by picture | 88.7 | 88.7 | 91.0 | 90.9 |
| **All** | **77.5** | **90.1** | **52.7** | **58.8** |

The second reel is far below the goal, and its text got slightly worse. The reader looks six times a second. Nine times a second gave 94.0 and 57.5 without the last part (89.8 and 54.8 at six), but found 28 instead of 31 of 32 texts in the videos with known texts, so it was taken back. Mixing both rates was worse than either.

### Later that day: a second reading

Stretches with quick words are now read again ten times a second, every picture on its own, and the readings are joined to words (`glance.ts`). Calm stretches are checked five times a second. Same script, same lists:

| Part | Reel 1 | Reel 2 |
| --- | --- | --- |
| Words | 90.9 → 88.2 | 57.6 → 64.4 |
| Text timing | 83.3 → 83.3 | 35.4 → 57.8 |
| Text place and size | 86.7 → 86.7 | 52.1 → 62.5 |
| Text look | 80.0 → 80.0 | 52.9 → 63.4 |
| All, without the picture part | 89.8 → 89.9 | 54.8 → 61.1 |
| All, with it (unchanged at 88.7 and 90.9) | 90.1 → 89.8 | 58.8 → 64.4 |

On the 18 known videos of the first held-out sixth: texts found 88.5 → 92.3%, read without a mistake 73.9 → 79.2%, one thing found that is not there. The study of reel 2 takes about twice as long as before.

Read plainly, picture by picture, 80 of the 96 lines of reel 2 are in the readings complete. So most of what is still missing is lost in joining, not in reading.

### Afternoon: words by their looks, small print whole, lines, layers

The build computer was overloaded (load 8 to 20 on 4 cores) by other work. The runs marked "slow" fell into the reader's mode for weak devices: 8 instead of 10 pictures a second, and a smaller picture to search. The picture part was not measured again; the totals leave it out.

| Part | Reel 1 | Reel 2, normal | Reel 2, slow, last code |
| --- | --- | --- | --- |
| Cuts | 94.5 (same) | 96.8 (same) | 96.8 |
| Transitions | 96.4 (same) | 93.8 (same) | 93.8 |
| Layers | 100 (same) | 0 → 100 | 100 |
| Words | 88.2 → 93.8 | 64.4 → 75.2 | 71.8 |
| Text timing | 83.3 → 86.7 | 57.8 → 62.5 | 53.6 |
| Text place and size | 86.7 (same) | 62.5 → 67.2 | 62.0 |
| Text look | 80.0 → 76.7 | 63.4 → 65.2 | 65.1 |
| Drawn lines | none in it | 50.0 (same) | 52.5 |
| All, without the picture part | 89.9 → 90.7 | 61.1 → 76.3 | 74.4 |

The normal run of reel 2 was made shortly before the last changes to the reader; the last code has only been measured in slow mode. Its study took 377 and 437 seconds under that load, so nothing can be said about the time yet.

Of the 18 known videos of the first held-out sixth, 12 were read again before time ran out: 11 with the same finds and mistakes as before, 1 better.

Still missing in reel 2: about 25 of 96 lines. Single letters (`i`, `6`), leaning words that overlap (three lines), two- and three-letter words half covered by others, and words that last a tenth of a second.


### Measured again on a quiet computer, final code of the afternoon

Reel 1: words 88.2, timing 83.3, place 86.7, look 80.0; all without the picture part **89.9**, study 50 s. Reel 2: words 75.5, timing 62.5, place 68.2, look 67.3, lines 50, layers 100; all without the picture part **76.8** (about 78 with the picture part as measured in the morning), study 192 s.

### In the evening: words followed one by one, two finders

What was found in the pictures is now joined word by word instead of line by line, and a second, newer finder looks along (`join.ts`, `docs/text-reader.md`). It was worked out on the [practice videos](practice-videos.md), then both reels were scored once more, without the comparison picture by picture.

| Part | Reel 1 | Reel 2 |
| --- | --- | --- |
| Words | 88.2 → 88.2 | 75.5 → 74.9 |
| Text timing | 83.3 → 86.7 | 62.5 → 67.2 |
| Text place and size | 86.7 → 86.7 | 68.2 → 70.3 |
| Text look | 80.0 → 80.0 | 67.3 → 72.7 |
| Drawn lines | none in it | 50.0 → 52.5 |
| **All** | **89.9 → 90.4** | **76.8 → 78.2** |

Still wrong on reel 2: the crowded part from 15 to 18 s, big leaning words that overlap, and single letters (`i`, `6`).

### 24 December: pieces of words, single letters, colours, lines round words

Same script, same lists. Both reels whole, in the browser, with the last code. The computer was shared by five people (load 12 to 20), so the times say nothing: 781 s and 247 s here, 192 s and 50 s on a quiet one before these changes. **Whether the study got slower has to be measured on a quiet computer.** The mode for weak devices was switched off for these runs, because a busy computer would have set it off.

| Part | Reel 1 | Reel 2 |
| --- | --- | --- |
| Cuts | 94.5 (same) | 96.8 (same) |
| Transitions | 96.4 (same) | 93.8 → 100 |
| Layers | 100 (same) | 100 (same) |
| Words | 88.2 (same) | 74.9 → 86.3 |
| Text timing | 86.7 (same) | 67.2 → 76.0 |
| Text place and size | 86.7 (same) | 70.3 → 73.4 |
| Text look | 80.0 (same) | 72.7 → 78.1 |
| Drawn lines | none in it | 50.0 → 52.2 |
| **All, without the picture part** | **90.4 (same)** | **78.2 → 82.9** |

What was changed, all of it general:

- A word that is still coming is read in pieces; the pieces now count for the word (`absorb` in `join.ts`). A line that jumps to the side is a new line.
- Slips that tight letters cause (`canme`, `ovwn`) and words cut off by the edge of the picture (`lexicon.ts`). Small print that is plainly English is put right word by word (`prose`).
- A lone letter or digit is found by what changed between two pictures (`glyph.ts`). It found one of the four lone signs that were missing in reel 2.
- Words are followed in colour as well as in grey. Colour is taken at the moment a word stands out most. Words of one line in different colours become texts of their own.
- Drawn lines that touch words of their own colour, or that come in one go (`strokes.ts`).
- A flash that opens a video after a blink of black.

Tried and taken back: making middling weights heavier. It helped reel 2 and cost reel 1 1.7 points.

Still wrong on reel 2, in points of its total (each part counts an eighth):

- About 6: drawn lines, 7 of the 14 are missing.
- About 5: 11 of the 96 lines of text are not found: `6`, `i` (twice), `in`, `up`, `my`, `started`, `i felt`, a name in small print, and the big leaning `MAYBE` and `THATS`. With pictures made smaller by another program 63 instead of 52 is reached, so how the browser makes them smaller matters.
- About 2: starts and ends, most between 14 and 18 s and where a word fades.
- About 2: place and width of words that move, lean or are half covered.
- About 1: weight and colour.
- Less than 1: one cut too many at 15.95 s, where the camera swings.

### 25 December: drawn lines

Only this part was scored again, with the line finder run alone on reel 2 and the words of an earlier study: 52.1 → **66.7**. Four of the 14 lines are missing (7 before) and three were found that are not on the list (3 before). Missing: one that lasts 0.16 s, two thin red ones while the picture zooms, an underline that comes with its word. How it works and the exam on practice videos: [practice-videos.md](practice-videos.md#drawn-lines-25-december). The whole study in the browser has to be scored again on a quiet computer, and timed: following every point costs about 14 s of computing for reel 2 (39 s long) on the build computer, on top of what was there.

## Where reel 2 stands still (31 December)

84.3, goal 90. Of its 96 marked texts 11 are missing, and each missing one counts nothing in timing, place and look as well. Read picture by picture at full size, the reader sees 8 of those 11 in no picture at all, or in one: single thin letters, words cut off by the edge of the picture, and words that stand for two to five pictures and are smeared while they fly in ("started", "in", "i felt"). Even with every other fault put right they keep the score under about 88.

Tried and left out the same day: the net for weight and serifs trained again on 180,000 words whose blur had been evened out (84% instead of 80% right on such words, no gain on the reel: look 77.1 instead of 77.5), and taking that net's word for the weight where no font lies well over the letters (three words right, three wrong).

## Other kinds of edits (31 December)

The two reels are cut by cut. Many videos are not: pictures that zoom out into one another, rows that scroll, prints on a pile, pictures in a coloured window or on a card. A template of such a video used to be a heap of short shots and loose panels. `tests/study/kinds.py` makes 13 kinds of them from free photos, two of each kind in three sets, without any of our own code. `kinds.mjs` fills the template with the right photos, draws it with the app, and compares it with the video at 60 times.

The score is the mean of two numbers, fixed before any rule was changed:

- **look:** share of points that differ by no more than 32 of 255 in every colour. Points where both show only the plain ground do not count, so bars cannot lift it.
- **photos:** one place for one photo, and that place shows it and nothing else. Too many places cost as much as missing ones.

| Set | Videos | Before | Now |
| --- | --- | --- | --- |
| Tuning (rules were adjusted on these) | 26 | 59.8 | 92.7 |
| Second set (looked at now and then) | 26 | 58.9 | 93.0 |
| Exam (other photos; first scored when the rules were done: 92.6) | 26 | 63.2 | 93.6 |

| Kind of edit (6 videos each) | Before | Now | Lowest now |
| --- | --- | --- | --- |
| Endless zoom out, pictures with bars round them | 28.4 | 93.5 | 89.9 |
| Turned prints thrown on a pile | 25.2 | 86.3 | 79.3 |
| Row that scrolls up | 35.4 | 93.7 | 91.7 |
| Row that scrolls sideways | 43.5 | 94.7 | 92.4 |
| Pictures in a coloured window | 52.8 | 97.7 | 94.7 |
| Endless zoom in, with bars | 49.7 | 94.1 | 89.3 |
| Pictures on a card with a border | 55.1 | 93.1 | 85.7 |
| Endless zoom, full screen | 61.6 | 93.6 | 87 |
| Quick punch-in on every cut | 84.2 | 98.1 | 97.8 |
| Same picture blurred behind | 79.0 | 86.9 | 85.7 |
| Pictures popping up on one another | 91.6 | 94.2 | 89.5 |
| Slides with slow zoom and dissolve | 89.7 | 92.2 | 88.3 |
| Grid, filled one by one | 92.3 | 92.4 | 88 |

**Under 90 on average:** turned prints on a pile (places, sizes and turns are right, edges are off by about a point of the small copy, which costs with a white border) and a picture with itself blurred behind (the test blurs a part of the photo that is not in the picture that fills the place, so all points can never be right). 20 of the 78 videos are under 90, the lowest has 79.3.

A third real video, pictures that zoom out into one another with words that lie still, went from **35.6 to 94.6** in the app with words (look 15.7 to 83.7, photos 41.2 to 100, words 50 to 100). It was read as 26 places before, now as its 8 pictures.

**Ordinary edits, 31 videos, scored with `score.mjs` before and after:** the same cuts, transitions and split screens; layers that were reported but not there went from 44 to 30.

**The two reels:** studied again in the app with words, before and after. Every shot, layer and text is the same to the last digit, so their scores above stand. What differs: a few shots carry a camera move, and reel 2 no longer gets a colour filter that half of its pictures did not share.

To run it: `python3 tests/study/kinds.py PHOTOS FOLDER --set=NAME` makes a set (a folder of free photos in, videos and answer sheets out; another name gives other edits), then `node tests/study/kinds.mjs FOLDER REGEX OUT.json --fast` (without words, in seconds) or without `--fast` (in the app, with words). `--sheet=FOLDER` writes a picture of video and template side by side. Look at it: a number alone hides what is wrong. Measured on a computer, not on a phone.

## Piles, blurred copies and reel 2 again (1 January)

**The scorer drew too hard.** It laid our template over the video with edges cut off at whole points, half a picture late, and counted a photo that was still fading in as not there. It now draws four times as large and averages, at the time of the picture, and follows turning and fading. All numbers below, before and after, were taken with the new one; that alone lifted piles from 86.3 to 90.1 and the blurred kind from 86.9 to 87.6 (its test videos now blur the whole photo, as editors do). A fourteenth kind was added, `dimmed`: a blurred copy behind, each time blurred, darkened and enlarged by another amount.

| Kind of edit | Videos | Before | Now | Lowest now |
| --- | --- | --- | --- | --- |
| Same picture blurred behind | 6 | 87.6 | 99.9 | 99.8 |
| The same, other strengths (`dimmed`) | 8 | 94.7 | 98.9 | 96.9 |
| Turned prints thrown on a pile | 6 | 90.1 | 95.7 | 87.9 |
| All 86 videos | 86 | 94.8 | 96.4 | 87.7 |

The other eleven kinds are the same to a tenth of a point; each is 92 or more on average. Nine single videos are between 87.7 and 89.8. How it works: `surround.ts` tries out how far the copy is blurred, how dark and how large it is, against what is seen; `pile.ts` turns and moves each print by fractions of a point until it lies best, and follows how it lands.

**Reel 2, in the app with words, both on the same computer:** the numbers of a run depend a little on the computer; the 84.3 above is from another one.

| Part | Reel 1 | Reel 2 |
| --- | --- | --- |
| Cuts | 94.5 (same) | 93.8 → 100 |
| Transitions | 96.4 (same) | 93.8 → 100 |
| Layers | 100 (same) | 100 (same) |
| Words | 94.1 (same) | 84.5 → 85.5 |
| Text timing | 86.7 (same) | 75.5 → 76.0 |
| Text place and size | 90.0 (same) | 72.4 → 74.0 |
| Text look | 80.0 (same) | 76.0 → 76.9 |
| Drawn lines | none in it | 54.7 → 65.5 |
| **All, without the picture part** | **91.7 (same)** | **81.3 → 84.7** |

What changed: a camera that swings or pulls back is no longer taken for a slide (every picture is the one before it, moved a little, and it goes less than a whole picture far; a real push goes exactly one). A word ends when another one of its colour takes its place. Thin and bold are told apart by what the whole video uses. A faded shade of a colour that is used often becomes that colour. Pieces of a paragraph read twice, and stems of letters taken for drawn lines, go.

**It stays under 90.** 14 of its marked texts are missing, most of them smeared, covered or one thin letter, and they count nothing in timing, place and look as well. Left out as it did not help: shrinking the pictures more softly before reading them (reel 1 lost a word). Two entries of the hand-made list (the change of words at 32.5) look 0.17 s early in the pictures; the list was left as it is.

**Checked again on another computer, with other pictures** (nine new made-up videos from ten free photos, without words): blurred 99.0, `dimmed` 99.9, piles 97.4. Reel 1 91.4, reel 2 85.3 (84.3 before on that computer). In the 17 second video the same pictures were found, but its two words came out a little bolder and wider: a word had moved whenever the height of its line was read differently. Now only from a quarter more or less (`join.ts`); reel 2 is the same without it (85.4).

## No drawn lines any more (2 January)

Templates came back with scribbles nobody had drawn. They came from the part that looks for rings, underlines and curves drawn by hand (`strokes.ts`, `ink.ts`): in a 17 s video of photos without a single drawn line it found three, one along clouds, two along the edges of bright flags. A line that is made up is worse than one that is missing, so the study does not look for them any more. Nothing in a template makes lines now: not in Make a template, not in Match edit, and lines in templates saved before are not drawn either. The finders and their tests stay in the repository, unused by the app. Lines somebody draws or puts on themselves are not touched.

Two smaller things went as well: the thin light frame round a place that is still empty, and lines that were read as signs at the end of a word (like'-- is like).

Checked on the three real videos, in the app with words and by eye at 12 to 14 times each: no line in any. Every cut, layer and text of the 17 s video is the same as before, and reel 1 stays at 91.7. Reading the 17 s video took 60 s instead of 71 (one computer, single runs; the reels were not timed before).

Reel 2 really has 16 drawn lines. The measure is not softened for that: they count as missing now, so this part is 0 (65.5 before) and the whole falls from 84.7 and 85.3 (two computers) to 76.7. The mean of its seven other parts is 87.7.
