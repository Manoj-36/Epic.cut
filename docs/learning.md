# Learning from corrections, on the device

When somebody corrects a template that Epic Cut made from a video, the correction is worth more than any test: it says what was read wrong. So each app keeps its own person's corrections and uses them for the next video. Nothing is sent anywhere, and no part of a video is kept.

| What is corrected | When it is used on the next video |
| --- | --- |
| **A word** ("mysoru" made "Mysuru", also in Kannada, also when only a space was missing) | At once, but only where that word was not read surely and is no word of the language. After the same correction in two videos: always |
| **A font** | After it was changed the same way in three videos and never left as it was |
| **A transition**, or a cut that was none | The same: three videos, never left as it was |

Corrected names also count as words of the language from then on, so the reader itself tends towards them.

## Why it cannot make another video worse

- Own words are not corrections. "SUMMER IN GOA" made "WINTER WITH FRIENDS" teaches nothing: only pairs of nearly the same letters count.
- What was read is kept beside what a lesson made of it. When the person puts it back, that is a correction too, and the lesson is dropped.
- When a finished edit (exported in full) left something as it was read, a lesson that says otherwise is no longer used.
- Each video counts once, however often its edit is opened or saved. Templates that came as a file teach nothing.
- The person sees which lessons were used, on the page that shows what was found.

## Where it is

- `web/src/core/learned.ts`: what a correction is, which lessons follow, how they are used. Plain data, tested in `tests/learned.test.ts`.
- `web/src/ui/panels/fx/lessons.ts`: kept in the browser's storage under `epic-learned`, the last 60 videos. Forgotten lessons leave only a number behind, so that an old project does not bring them back.
- `web/src/ui/panels/fx/Learned.tsx`: Templates, "Learned from your corrections": every lesson with a button to take it out, a switch, and Forget all.
- It looks for corrections when the editor is left, when the Templates panel opens and after an export.

## Not built

Sharing corrections between people. That needs a server and a clear yes from everybody whose corrections are used; the owner is still thinking about it.
