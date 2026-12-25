# Podcast mode

Stage 1, the folder edit, and the first version of stage 2, the intro, are built and on. Stage 3, live, works in a first version and is still hidden (`epic-try-live` in the browser's storage): it has not met a real camera yet.

For laptops and desktops. It comes after the features now under way. Three stages, in the order agreed with the owner: folder edit, one-minute intro, live. In every stage the result is an ordinary project: each cut, angle, caption and overlay can be changed by hand.

## 1. Folder edit
Point Epic Cut at a folder with several camera videos, separate sound and overlays, say how long the result should be (for example 5 hours down to 40 or 60 minutes), and get a first cut.
1. **Read the folder.** Names give the roles: `cam1`, `cam2`, `mic-asha`, `overlay-logo`. A table shows what was understood and can be corrected before anything starts.
2. **Line up** all cameras and microphones by their sound (loudness shape first, then fine matching), and correct slow drift between devices.
3. **Find the start and end:** the first stretch where people talk to each other steadily, after claps, tests and chatter.
4. **Cut silences** and long breaths, with the same rules as "cut the silent parts".
5. **Choose the angle** by who speaks: one microphone per person is best; a wide shot when several talk; no shot shorter than about 2 seconds; a change of angle now and then in long answers.
6. **Shorten to the wished length:** captions give the text; the talk is split into topics; topics are scored and the weakest left out whole, so that sentences stay complete. The person sees the list of topics with times and can tick them on or off.
7. **Captions and overlays** as in the rest of the app.

## How stage 1 works
| Step | File | What it does |
|---|---|---|
| Names to roles | `core/podcast/roles.ts` | `cam1`, `wide`, `mic-asha`, `logo`; numbers join a camera with a microphone; every row can be changed on the screen |
| Lining up | `core/podcast/sync.ts` | Loudness readings (50 a second, the same as for the waveform) are laid over each other in one go for the rough place; then up to 48 stretches are matched one by one, and a straight line through them gives start and clock speed. Files that fit nowhere are left out and named. Parts of one camera are placed one by one |
| Clocks | `core/podcast/fine.ts` | Loudness gives the place to a few ms but cannot tell clocks apart in a few minutes. So 48 pieces of 2 s of the real sound, half of them near the start and half near the end, are compared with the first microphone; only the timing in every pitch counts, not its strength, so other microphones and rooms do not matter. The voices of two people reach two devices with different delays, so the pieces gather around one value for each person; the clock is the one that draws them together, and the middle between them is the place. What is not clear stays as loudness said. Reads about a minute and a half of sound for each file, also of a file of hours, one piece at a time |
| Who talks | `core/podcast/talk.ts` | Loudness differences between the microphones gather around two values, one for each person; the middle is learned from the recording. A path through time that dislikes changes ignores a short "mm". With fewer than two microphones the cameras' own sound is used; if that does not tell either, the wide camera is shown and the window says so |
| Pauses | same | `quietLevel` and `quiet` of "cut the silent parts", on all voices made equally loud; 0.1 s stays on both sides |
| Start and end | same, `bounds` | Every moment counts for or against a talk (holes, loudness); a long pause, a clap, or a greeting in the captions helps |
| Shortening | `core/podcast/plan.ts` | The talk is cut into pieces where one person ends and another begins (with captions: at ends of sentences, joined to topics). The set of pieces is chosen that is worth most (loud, lively, dense, with questions) and lasts as long as wished within 3%; every hole costs something, so the result is not choppy. First and last piece always stay |
| Camera | same, `shotsOf` | Whoever talks; the wide one when several do; nothing under 2 s; now and then another picture in long answers |
| Project | `core/podcast/build.ts` | One clip for each shot, the microphones cut at the same places and grouped with it (listeners at a quarter of the loudness), logo, name cards, music. No clip changes its speed: the place in the file is worked out anew at every cut, which also takes care of the drift |
| Other camera | `core/podcast/angles.ts`, `Project.angles` | "Camera" in the Basic tab of a clip shows another camera at the same moment |
| Window | `ui/podcast/` | Folder, table, length, progress with Cancel, result. The work runs in `core/podcast/worker.ts`; ending the worker is how it is stopped |
| Files | `ui/home/storage.ts`, `cameFrom` | In Chrome and Edge the files are not copied: the browser keeps a note of the folder and asks once to read it again after a restart. In Safari and Firefox files over 2 GB have to be chosen again next time; smaller ones are copied as usual |

## The measure for the folder edit (fixed on 24 December, before anything was built)
The recordings are made up, so the truth is known to the millisecond. `web/tests/podcast/made.ts` makes them from a random seed: who talks when, sentence by sentence, with breathing pauses, hesitations, short "mm" of the listeners, people talking over each other, long breaks, chatter, sound checks and claps before the start, chatter after the end. Every device has its own start, its own clock (up to 60 millionths fast or slow), its own loudness, noise, distance and echo, and hears the others too. Two kinds: **short** (4 to 7 minutes, real sound samples from a simple made voice, 2 or 3 people, 2 to 4 cameras) and **hours long** (5 hours, 4 devices, loudness readings only). The seeds used for scoring are not the ones used while building.

| Measure | How it is counted | Goal |
|---|---|---|
| Lining up | For every device except the one that sets the clock: error at its start, middle and end. Right when 20 ms or less (half a picture). Share of right ones; middle and largest error in ms are told too | 95% |
| Drift | Error of the clock's speed, told as ms per hour. Right when 20 ms or less | 95% |
| Start and end | Right when the start is within 2 s of the first word of the real talk (the same for the end) | 95% |
| Silences | Every pause of 0.6 s or more in which nobody talks, between start and end, in what is kept. Found when more than half of it is cut out. A cut that takes more than 0.15 s of talk is a wrong one. Score: 2 x found x right / (found + right) | 95% |
| Right person | Of the time in the result in which one person talks (a listener's "mm" under 1 s does not count as a turn): share with that person's camera or the wide one on screen. Wide counts only up to a quarter of the time | 95% |
| Short shots | Share of shots of 2 s or longer | 100% |
| Length | Right when within 5% of the wished length | 100% |
| Whole sentences | Of the sentences heard in the result at all: share that is whole (at most 0.15 s missing) | 95% |

Minimum for each is 90%. Not measured, because made recordings cannot tell: whether the best parts of a talk were chosen, and how real rooms, music and laughter behave.

### Results on 24 December (seeds never used while building; `tests/podcast/score-run.ts`)
| Recordings | Lined up (middle, largest error) | Drift within 20 ms an hour | Start / end | Silences | Right person | Shots | Length | Whole sentences |
|---|---|---|---|---|---|---|---|---|
| 60 short, loudness only (2001) | 99.9% (2.7, 24 ms) | 49% | 98% / 93% | 99.7% | 99.8% | 100% | 100% | 98.4% |
| 30 short, with the text (2101) | 100% (2.5, 19 ms) | 46% | 93% / 100% | 99.9% | 99.8% | 100% | 100% | 99.6% |
| 30 short, real samples (2401) | 99.3% (3.9, 24 ms) | 42% | 100% / 87% | 99.2% | 99.7% | 100% | 100% | 97.6% |
| 30 short, no microphones (2201) | 100% (1.9, 10 ms) | 69% | 100% / 100% | 99.9% | 99.8% | 100% | 100% | 98.6% |
| 30 short, no wide camera (2331) | 100% (2.4, 19 ms) | 55% | 100% / 100% | 99.9% | 95.5% | 100% | 100% | 98.2% |
| 6 of 5 hours, 4 devices (2601) | 100% (3.6, 8 ms) | 100% (largest 1 ms) | 100% / 83% | 99.9% | 95.8% | 100% | 100% | 98.8% |
| 3 of 5 hours, 7 devices (2621) | 100% (2.3, 6 ms) | 100% | 100% / 100% | 100% | 99.8% | 100% | 100% | 99.3% |

- Drift in short recordings missed the goal on that day, because it was read from loudness. Put right the day after, see below. The rows above without real samples hold no sound to compare, only loudness, so nothing changes in them; they show what is left when a file's sound cannot be read again.
- **The end** is the weakest part: chatter that begins right after the last sentence is sometimes kept, up to a few seconds.
- One thing in the truth was put right after the first scoring: when everybody laughs together after the last sentence, that belongs to the talk. Before, the end counted right in 85% of the first 60 recordings.
- Outside the measure: with cameras only, that also turn quiet parts up by themselves, the sound no longer tells who talks. The right person then falls to 38% of the time, mostly because the wide camera is shown (56%). The window says so. A microphone for each person solves it.
- Five hours of four devices: 2 to 4 s of work and at most about 40 MB beside the readings (Node, one thread, busy machine). The project of an hour then has about 715 shots and 2,150 clips; one edit takes 15 to 40 ms.
- All recordings are made up. No real room, no real voice, no real camera has been tried.

### Results on 25 December, clocks compared by the sound itself
The same recordings (same seeds, talk and devices), now all with real samples, 4 to 7 minutes long. "Hard rooms" were made for this and never used while building: every device colours the sound, turns quiet parts up and bends loud ones, the walls send ten echoes, and people sway while they talk.

| Recordings | Drift within 20 ms an hour | Lined up (middle, largest error) |
|---|---|---|
| 60, two or three people (2001) | 100%, was 49% from loudness | 100% (2.0, 9.9 ms) |
| 30, the same (2401) | 99.3%, was 42% on the same samples | 100% (2.1, 9.9 ms), was 99.3% (3.9, 24 ms) |
| 30, with the text (2101) | 100%, was 46% from loudness | 100% (1.8, 9.6 ms) |
| 30, no microphones (2201) | 100%, was 69% from loudness | 100% (1.8, 5.8 ms) |
| 30, no wide camera (2331) | 100%, was 55% from loudness | 100% (1.7, 9.6 ms) |
| 15 in hard rooms (3001) | 100%, was 37% on the same samples | 100% (2.0, 5.8 ms), was 100% (3.5, 18.7 ms) |

- On set 2401 everything else stayed: start 100%, end 90% (was 87%), silences 99.2%, right person 99.7%, shots and length 100%, whole sentences 97.6%.
- One device of one recording in 195 was 104 ms an hour off, which is 10 ms at the end of its six minutes.
- In a hard room the folder edit still lines up, but shows everybody for most of the time: microphones that turn quiet parts up by themselves do not tell who talks (right person 33%).

## 2. One-minute intro
A teaser of the best moments of the finished folder edit, about a minute long (the length can be chosen). It reads the timeline as it is now, so what was changed or taken out by hand counts, and works on the timeline's own cuts: camera, microphones and captions of a moment come along. It goes in front of the episode or becomes a project of its own; both are ordinary clips. Later, in this order: kinetic words from the captions, split screens, music cut to the beat. The styles are made by us and filled automatically; they are not invented anew each time.

### How the intro works
| Step | Where | What it does |
|---|---|---|
| Listen | `core/podcast/intro.ts`, `hearEdit` | The loudness of the microphones is laid out along the timeline; who talks and where nobody does is worked out as in stage 1. With one sound for everybody, the shots tell who talks |
| Where thoughts end | same | At full stops when there are captions with full stops. Otherwise where one person ends and another begins, or at a pause; how long a pause was before the folder edit cut it is known from the cameras' clocks |
| Strong moments | `pickIntro` | A voice that stays clearly louder than is usual for that person, everybody laughing (with the sentence before it), a question at the end. A moment lasts 3 to 16 s, up to 24 s in a short episode |
| Choosing | same | The episode in ten or more small parts, at most one moment from each, at least one from each fifth, everybody heard, as long as wished. All combinations are weighed, not only the best ones one by one. The strongest comes first, the others in the order they were said |
| Short episodes | same | Shorter than twelve times the intro: there are few strong moments, so fewer and longer ones do, each from another fifth of the episode. Where one small part ends and the next begins is chance, so up to five ways to lay these lines are tried and the best is taken |
| Clips | `introInFront`, `introAlone` | Shots, microphones and captions of a moment, cut at its ends; a slow move closer, a flash between moments, the name of each person when first seen, black before the episode. Made again, it takes the place of the earlier one |
| Window | `ui/podcast/Intro.tsx` | "Make an intro" at the end of the folder edit and in the project's menu. Each moment can be heard and changed for another one |

Not built yet: large moving words from the captions, split screens, music cut to the beat.

### The measure for the intro (fixed on 25 December, before anything was built)
Made-up recordings again (`tests/podcast/intro-run.ts`), first through the folder edit, then through the intro. One sentence in twelve is said with a raised voice (a third louder), and now and then everybody laughs; both are known. Everything is judged from the clips that come out, not from the plan. Seeds used for scoring are not used while building.

| Measure | How it is counted | Goal |
|---|---|---|
| Length | Within 10% of the wished length, when the episode is at least five times as long | 100% |
| Whole sentences | Of the sentences heard in the intro at all: share that is whole (at most 0.15 s missing) | 95% |
| No cut words | Share of the beginnings and ends of moments at which no voice is cut (at most 0.1 s of a stretch of voice missing) | 95% |
| No repeats | Share of the intro that is heard only once in it | 100% |
| Different parts | The episode in five equal parts: parts with a moment in the intro, of five or of the number of moments if that is smaller | 95% |
| Everybody heard | Share of the people who talk in the intro for at least 2 s | 95% |
| Strong moments | Share of the moments that hold a sentence with a raised voice or everybody laughing | 90% |
| In time | Largest distance between picture and sound of the same moment | 20 ms |

Minimum for each is 90%. Not measured: whether a person would have chosen the same moments. Raised voices and laughter are only signs of a good one.

### Results of the intro on 25 December (seeds never used while building)
| Episodes | Length | Whole sentences | No cut words | No repeats | Different parts | Everybody heard | Strong moments | Picture and sound apart, at most |
|---|---|---|---|---|---|---|---|---|
| 20 of 20 minutes, 1 minute (6001) | 100% | 94.0% | 99.5% | 100% | 100% | 100% | 94.0% | 9 ms |
| 20 the same, with captions (6101) | 100% | 99.6% | 100% | 100% | 100% | 100% | 94.7% | 9 ms |
| 15 of 10 minutes, 30 s (6201) | 100% | 97.8% | 100% | 100% | 100% | 100% | 97.8% | 8 ms |
| 12 of 50 minutes, 90 s (6301) | 100% | 95.2% | 99.5% | 100% | 100% | 100% | 92.9% | 7 ms |
| 10 of 4 people (6501) | 100% | 96.1% | 99.0% | 100% | 100% | 100% | **82.0%** | 7 ms |
| 10 without microphones (6401) | 100% | **89.0%** | 96.0% | 100% | 96.0% | 100% | 90.0% | 5 ms |
| 6 of 6 minutes, real samples (6601) | 100% | 94.8% | 100% | 100% | 96.7% | 100% | **66.7%** | 8 ms |

### Second round, 25 December: what was under 90
The table above is the first round. Tuned on seeds 100 to 220; the measure is unchanged. "Fresh" seeds were used for nothing before.

| Episodes | Whole sentences | No cut words | Different parts | Everybody heard | Strong moments |
|---|---|---|---|---|---|
| 30 of 10 minutes, intro of 30 s, fresh (8201, 8221) | 95.1% | 100% | 100% | 100% | 97.8% |
| 30 of 6 minutes, fresh (8601) | 95.5% | 99.4% | 100% | 100% | **93.3%** |
| 6 of 6 minutes, real samples (6601), was 66.7 | 97.1% | 100% | 100% | 100% | **83.3%** (20 moments in all, so one is 5 points) |
| 30 of 4 people, fresh (8501) | 93.2% | 100% | 100% | 100% | **95.4%** |
| 20 of 4 people, only 8 minutes long, fresh (8551) | 97.2% | 99.4% | 100% | 97.5% | **93.8%** |
| 10 of 4 people (6501), was 82.0 | 97.3% | 99.0% | 100% | 100% | **100%** |
| 60 without microphones, fresh (7441, 8401) | **93.5%** | 98.9% | 98.7% | 95.0% | 94.5% |
| 10 without microphones (6401), was 89.0 | **93.3%** | 99.0% | 100% | 100% | 98.0% |
| 20 of 20 minutes (6001), was 94.0 and 94.0 | 96.2% | 100% | 100% | 100% | 97.0% |
| 20 of 20 minutes, fresh (8001) | 93.6% | 99.0% | 100% | 100% | 96.0% |
| 20 with captions, fresh (8101) | 98.7% | 99.0% | 100% | 100% | 94.5% |
| 6 of 50 minutes, 90 s, fresh (8301) | 93.7% | 100% | 100% | 100% | 100% |

Length 100%, nothing twice 100%, picture and sound at most 10 ms apart in all of them.

- What helped: fewer and longer moments in a short episode; several ways to lay the small parts; and how likely a pause is the end of a sentence, now counted on made recordings (a pause of a third of a second lies inside a sentence five times out of six) instead of guessed.

- Without captions a sentence can only be told by who talks and how long the pause is; a long hesitation in the middle of a sentence looks the same. With captions that have full stops it is right.
- Picture and sound: what the folder edit left. A first scoring showed 20 to 26 ms, because sound was not moved with the picture when a moment began right beside a cut; put right, and scored again.
- No real talk has been tried. Whether a person would like the same moments is not known.

## 3. Live
Several cameras and microphones plugged into one laptop are recorded to disk, each to its own files. While it runs, the picture changes to whoever talks, and a tap on a camera takes over. Every five minutes the finished stretch is edited in the background with the rules of stage 1, so the edited programme runs a few minutes behind the recording. In the end it is an ordinary project in which every shot can show another camera.

**What was changed in the plan, and why.** The plan chose the cameras only in the background, minutes later. Now they are chosen while people talk, 2 s behind life, so that one sees the programme and can put it right at once. The background work keeps these switches and only takes out the pauses, the chatter before and after, and shots that become shorter than 2 s through that. So the project shows what was seen during the recording. The changing look at another camera in long answers is left out here: whoever wants it taps.

### The measure for live (fixed on 25 December, before anything was built)
Made-up recordings as before, handed over in stretches of five minutes: every device in files that overlap by a few seconds, each file begun up to 60 ms sooner or later than the laptop's clock says. Judged on the programme that has grown out of all stretches (`tests/podcast/live-run.ts`), next to the same recording edited as a whole. Seeds for scoring are not used while building.

| Measure | How it is counted | Goal |
|---|---|---|
| Nothing lost | Seconds of talk within 30 s of a join (between start and end) that are in the recording but not in the programme, as a share: 100% means none missing. Breaths under 0.15 s do not count | 100% |
| Nothing doubled | Share of the programme that is heard only once in it | 100% |
| Whole sentences at joins | Of the sentences within 10 s of a join: share that is whole (at most 0.15 s missing) | 95% |
| Sound and picture together | Share of the files, at their start, middle and end, that lie within 20 ms of the truth, after all stretches before them | 95% |
| As good as the whole | Silences, right person, shots, whole sentences, start and end, as in stage 1. Each at most 3 points under the edit of the whole recording, and none under 90% | 90% |
| Memory | An hour and more: what the work on a stretch needs in the last quarter, against the second quarter | at most 10% more |
| Time | Work for one stretch, as a share of its length | under 20% |
| Closed tab | In the browser: the tab is closed without a warning in the middle of a recording. After opening again: share of the recorded seconds that are there and can be played, up to 5 s before the end | 100% |

### The measure for switching while it runs (fixed on 25 December, before anything was built)
The programme that is shown during the recording. Made-up talks (`tests/podcast/switch-run.ts`), handed over a tenth of a second at a time as microphones would, so nothing from later can be known. Everything counts on the clock of the recording: the programme is shown a little later than life, and a switch lies at a moment of the recording, not at the moment at which it was decided. Seeds for scoring are not used while building.

| Measure | How it is counted | Goal |
|---|---|---|
| Right person | As in stage 1: of the time between start and end of the talk in which one person talks, the share with that person's camera or the wide one; wide counts up to a quarter | 95% |
| In time | Another person begins and talks for two seconds or longer: the picture changes between a tenth of a second before the last word of the one before and 0.3 s after the first word of the new one. How early or late the others are is told in ms | 90% |
| Clean switches | Share of the switches that do not lie inside a stretch of voice (more than 0.1 s from its beginning and its end) | 90% |
| Short shots | Share of shots of 2 s or longer, those chosen by hand left out | 100% |
| By hand | A tapped camera is on until it is handed back, in the programme and in the project | 100% |
| Files | All devices recorded in full, also when the tab is closed: as in the measure for live above | 100% |

### How live works
| Step | Where | What it does |
|---|---|---|
| Recording | `engine/reel.worker.ts` | One thread for each camera and microphone. It takes pictures and sound straight from the device, packs them and writes them to the browser's own disk space, in files that are in order at every second. Files last five minutes and overlap by three seconds |
| One clock | same | Every picture and piece of sound says when it was taken; the shortest way one took to arrive in the whole file tells how that clock fits to the computer's. The browser's own recorder (MediaRecorder) was tried first: it put picture and sound up to a second apart when the computer was busy |
| Who is on | `core/podcast/switch.ts` | The recorder's thread of every microphone tells its loudness ten times a second, by the clock of the recording. The rules of "Who talks" look at the last 14 s; how loud everybody is in every microphone is learned anew every few seconds from the last ten minutes. A moment is decided when it is 2 s old: by then a short "mm" is known to be one. The change lies in the pause before the first word; when the new voice begins over the last word of the old one, in the middle between the two, read from both microphones 50 times a second. Several at once, or nobody can tell: the wide camera. With one microphone the cameras take turns every 9 s in a pause |
| Who is first | `core/podcast/first.ts` | For microphones that even out loudness by themselves. A voice reaches the microphone in front of the speaker some thousandths of a second before all others, however loud each is made. The recorder sends its sound with 8,000 samples a second; every tenth of a second each two microphones are laid over each other. The lags gather around one value for each person; these, and how the clocks part, are learned from the last ten minutes. Used when loudness does not tell, or when neighbours are less than 26 dB apart |
| The desk | `ui/podcast/Mixer.tsx` | The programme in large, 2.35 s behind life, from small pictures kept for 3 s; every camera to tap (keys 1 to 9), Auto (key 0), loudness, clock, room on the disk. What is recorded does not depend on it |
| Kept choices | `tape.ts`, `switches.json` | Every switch is written beside the recording at once, so a closed tab does not cost it. `shotsOf` cuts at these moments; a camera chosen by hand stays even when little is left of it |
| The next stretch | `core/podcast/live.ts`, `grow` | Puts the new files in place (the first microphone follows its own file before, by the seconds both have; the others by sound, and by the computer's clock where the sound says nothing), listens to the last 15 minutes and edits up to the best pause of the last minute. What lies behind that pause waits for the next stretch |
| The beginning | same | Chatter can last longer than a stretch, so the programme begins once the same beginning was found twice in a row and the talk has gone on for eight minutes since. The first part is therefore edited 10 to 15 minutes after the talk began, everything later 5 to 6 minutes after it was said |
| Joining | `addStretch` | The new shots go behind the others, every microphone on its own track; other cameras can be chosen for each shot as in the folder edit |
| The window | `ui/podcast/Live.tsx`, `ui/podcast/tape.ts` | What is plugged in, pictures and loudness, start; time, what is edited; the finished cut. The computer is kept awake; a camera that is unplugged is named and the others go on; a full disk ends the recording and keeps it |
| Closed tab | `cutOff`, `bringBack` | A note beside the files says whose they are. Next time the window offers to bring the recording back; all of it is edited again from the start |

Needs Chrome or Edge on a computer. The files belong to the project and go with it when it is deleted.

### Results of switching while it runs, 25 December (seeds never used while building)
| Talks | Right person (worst talk) | In time | How far off the others are, in the middle | Clean switches | Shots |
|---|---|---|---|---|---|
| 20 of 10 minutes, 2 or 3 people (9101) | 99.9% (99.8) | 94.5% of 748 | 19 early by 0.11 s, 18 late by 0.13 s, 4 never | 90.3% | 100% |
| 20 of 10 minutes, 4 people (9201) | 99.9% (99.6) | 96.0% of 678 | 15 early by 0.14 s, 12 late by 0.16 s | 92.2% | 100% |
| 6 of 5 minutes, real samples (9301) | 99.9% (99.8) | 95.5% of 110 | 3 early by 0.28 s, 2 late by 0.08 s | 96.4% | 100% |
| 10 of 10 minutes, no wide camera (9501) | 100% (99.9) | 96.3% of 354 | 8 early by 0.06 s, 4 late by 0.12 s, 1 never | 93.8% | 100% |
| **3 in hard rooms**, microphones that turn quiet parts up by themselves (9401) | **40.6%** (34.6) | **13.3%** of 45 | 26 never | **38.1%** | 100% |

- Four people were at 87% while building: until everybody has spoken, one voice was taken for two. Now a person counts as louder in the own microphone until both have been heard, and two people are compared only while one of them talks.
- Hard rooms are not solved. Epic Cut asks the browser to leave the loudness alone, but a microphone or mixing desk may still even it out. Then the cameras have to be tapped; the wide one is shown when the sound is known to be unclear, which it was in two of three.
- "Clean" is close to its limit: one turn in ten begins while the one before still talks.
- One decision takes 0.1 ms, every few seconds 6 to 9 ms, 81 ms at most (busy machine).

### Second round of switching, 25 December: the bar is 95
The measure is unchanged; same seeds as above, so 9101 to 9501 are no longer new, but nothing was tuned on them (tuned on 300 to 416).

| Talks | Right person (worst) | In time | Clean | Turns that cannot be clean | Clean of those that can be |
|---|---|---|---|---|---|
| 10 of 10 minutes, 2 or 3 people (9101 to 9110) | 100% (99.9) | 97.2% | **88.5%** | 38 of 392 | 98.0% |
| 10, 4 people (9201 to 9210) | 99.9% (99.7) | 97.7% | **91.7%** | 19 of 361 | 96.8% |
| 10, no wide camera (9501) | 100% (99.9) | 97.5% | **92.1%** | 20 of 355 | 97.6% |
| 3 of 5 minutes, real samples (9301) | 99.5% (98.7) | **94.9%** of 59 | 94.9% | | |
| 3 in hard rooms (9401), was 40.6 and 13.3 | 98.6% (96.2) | **93.3%** of 45 | **82.2%** | 4 of 45 | **90.2%** |
| 3 in hard rooms, never used before (9420) | **78.8%** (36.4) | **71.2%** of 52 | **77.8%** | 4 of 45 | **85.4%** |

- "Clean" cannot reach 95% as it is written: in 5 to 10% of the turns the new person begins more than 0.2 s before the other one ends, and every moment that is in time then lies in somebody's voice. The last column leaves these out; it is an extra number, not the measure.
- Hard rooms, one talk of 36% (9422): its microphones were 20 dB or more apart, so loudness was trusted. Trusted from 26 dB on now, and that talk is at 100% right and in time. It was used for this repair, so it is no longer new; the hard sets still have to be scored again on fresh seeds.
- The browser asks a microphone to leave its loudness alone (`autoGainControl: false`). Whether it obeyed is not asked any more: what is heard decides.

### In the browser, 25 December (`tests/e2e/scenarios/90-live.mjs`, busy machine)
Three cameras and two microphones played by the page, 92 seconds, files of 20 s:
- **Passes:** the camera changed at both changes of speaker in time; right person live 97.7%, in the finished project 99.8%; the programme showed what the switches say in 99.7% of 360 looks, about 2 s behind life; nothing twice; every device has all its files, the last one as long as the recording. A tapped camera stayed on until it was handed back, in the programme and in the project.
- **Does not pass yet, `wholeWay`:** one shot of 17 had a picture 0.9 s old, and its sound could not be recognised, just when a finished stretch was being edited. The page of the test plays the devices itself and stands still for that moment, which real devices do not; but that this is the cause is a guess, not shown. Moving the made devices to a thread of their own was tried and gave no pictures at all.
- **Not proven yet, `closedTab`:** the tab was ended after 70 s, but the opened page did not offer the recording within 10 s. Why is not known. So "nothing lost when the tab is closed" is **not proven**.
- Not tried: real cameras and microphones, an hour of recording in the browser, a plug pulled out in the browser (only in the unit tests).

### Phones as wireless cameras: what it would take
Not built. The picture has to come from the phone to the laptop, and a page alone cannot find another device.
1. **A way to meet.** WebRTC carries picture and sound straight from phone to laptop in the same Wi-Fi, encrypted, without a server in between. But both must first exchange a note of about 1 to 2 KB each way. Without any server: the laptop shows it as a QR code, the phone answers with a QR code of its own that the laptop reads with its camera. That works offline and keeps "nothing leaves the devices"; it is two scans for each phone. A small meeting server would make it one scan, but would be a server.
2. **The phone page must be open over https**, or the browser gives no camera. After the first load it can work without internet.
3. **Quality.** WebRTC lowers the picture when the Wi-Fi is weak. So the phone should record itself in full, with this same recorder, and send only a small picture for the desk; the full files go over the same connection afterwards, or are added by hand and lined up by sound as in the folder edit.
4. **Clocks.** The phone's clock is not the laptop's: ping back and forth for the rough place, then by sound (`sync.ts`, `fine.ts`), which is there already.
5. **iPhone:** Safari has no `MediaStreamTrackProcessor` in a page, only in a worker, and stops the camera when the screen locks. It needs its own way into the recorder, or the phone app.
About a week of work; the QR way and Wi-Fi networks that keep devices apart (guest networks) should be tried first.

## What is not proven yet, to be tried before building
| Question | What we know | What to try |
|---|---|---|
| Opening a folder | Chrome and Edge on a computer can open a folder and remember it. Safari and Firefox can only take a folder as an upload list, chosen again each time | Both ways in one screen |
| Lining up cameras by sound | Right on made recordings; echoing rooms are the risk, cameras without sound are left out | Real recordings |
| Hours of footage without filling memory | The editor already reads files in pieces from disk. Tested so far with long clips, not with 5 hours times several cameras | A made 5 hour, 3 camera project: memory, scrubbing, export |
| Captions for hours | Kannada takes about 1.6 seconds of work per second of sound on one processor thread of the test computer, so 5 hours would take about 8 hours. That is too slow as it stands | Caption only speech left after the silence cut; several threads or the graphics chip; a smaller first pass |
| Choosing the best hour on the device | No model chosen. Rules on the text alone may do for a first version. A small language model that runs in a browser and knows Kannada well is not certain to exist | Compare rules against a small free model on real talks |
| Many cameras in one laptop | Two are usual; three or more over one USB plug often fail. Recording and editing at once is heavy | Measure on a real laptop with real cameras |
| Export of an hour | Works in pieces to disk in Chrome and Edge. Safari's limits are not known | A one hour export |

Nothing leaves the laptop. Heavy steps could later use the optional server engine, chosen for each job, with a clear notice.
