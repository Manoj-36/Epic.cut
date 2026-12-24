# Podcast mode (planned, nothing built yet)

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

## 2. One-minute intro
Picks strong moments (short complete sentences, laughter, raised voices, questions), orders them, and sets them in motion with our own graphics styles: kinetic words, name cards, split screens, beat-cut music. The styles are made by us and filled automatically; they are not invented anew each time.

## 3. Live
Several cameras and microphones plugged into one laptop are recorded to disk. Every 5 or 10 minutes the finished stretch is edited in the background with the rules of stage 1, so the edited programme runs a few minutes behind the recording.

## What is not proven yet, to be tried before building
| Question | What we know | What to try |
|---|---|---|
| Opening a folder | Chrome and Edge on a computer can open a folder and remember it. Safari and Firefox can only take a folder as an upload list, chosen again each time | Both ways in one screen |
| Lining up cameras by sound | Works in principle; echoing rooms and cameras without sound are the risk | Known offsets and drift on made recordings, then real ones |
| Hours of footage without filling memory | The editor already reads files in pieces from disk. Tested so far with long clips, not with 5 hours times several cameras | A made 5 hour, 3 camera project: memory, scrubbing, export |
| Captions for hours | Kannada takes about 1.6 seconds of work per second of sound on one processor thread of the test computer, so 5 hours would take about 8 hours. That is too slow as it stands | Caption only speech left after the silence cut; several threads or the graphics chip; a smaller first pass |
| Choosing the best hour on the device | No model chosen. Rules on the text alone may do for a first version. A small language model that runs in a browser and knows Kannada well is not certain to exist | Compare rules against a small free model on real talks |
| Many cameras in one laptop | Two are usual; three or more over one USB plug often fail. Recording and editing at once is heavy | Measure on a real laptop with real cameras |
| Export of an hour | Works in pieces to disk in Chrome and Edge. Safari's limits are not known | A one hour export |

Nothing leaves the laptop. Heavy steps could later use the optional server engine, chosen for each job, with a clear notice.
