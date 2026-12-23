# Cut out

## The tool

One panel, **Cut out** (dock on phones, settings on computers). It opens on the points, with the main person or thing already kept.

| File in `web/src/ui/track` | Does |
| --- | --- |
| `points.ts` | the points: add, move, turn round, delete, frame, clear, undo, redo; no screen in it |
| `cutting.ts` | which clip is worked on, the questions to the worker, the run, finished parts, what typed edits use |
| `outline.ts` | an answer of the worker as a line along the edge and as a cover (dim, checker, black, white) |
| `CutStage.tsx` | the picture with dots, loupe, frame, zoom, keys |
| `cut.tsx`, `cut.css` | the panel: tools, strip of the clip, edges, moments to check |

How it goes:

- **Suggestion.** `suggest` answers with points or a frame, which become the first marks. It is no step to undo; Clear all takes it away.
- **Points.** Every change is a new list in `points.ts`. While the worker looks, only the last wish waits, so quick taps are all kept and only the last outline is drawn. The point is set where the finger leaves, so it can be aimed under the loupe. Undo and redo (also Ctrl+Z, Shift+Ctrl+Z) mean the points while they are being set, and lead to the picture they change.
- **The picture** is one still of the clip, drawn by the page, whole and without the clip's look. The project is not touched (`previewAs` in `store.ts`).
- **Later pictures.** The first picture that was marked (`marks[0]`) says what the thing is, all others only correct what was followed. With a finished cut-out, a tap on another picture changes what is kept there. "Fix from here" sends `keepBefore`, "Fix the whole clip" does not. Changing the first picture always means the whole clip.
- **The run.** Finished parts are shown in the preview without a change to the project. Editing goes on; a small sign with Stop stays on the preview when the panel is closed. At the end one step sets `cutout`, `matte` and `cutMarks`. Pieces that were split off meanwhile get the same outline. Points that were not finished wait until the page closes.
- **Edges** write `cutEdge`. **Behind it** is what it was before.
- **Quick, people only** is `cutout` without `matte`: the old fast finder.
- **Typed edits** ("remove the background") use the suggestion and the good tool, and fall back to the quick one, saying so.

Limits: one frame per picture. The moments to check are forgotten when the page closes. If a clip is made longer after the cut-out, cut it out again. Setting a point needs a finger or a mouse; a point that exists can be moved with the arrow keys. Not tried on a real iPhone. A Keep tap on a second thing beside the person (a stick in the hand) is asked for, but the model does not add it yet.

Tests: `tests/cutpoints.test.ts`; `31-cut-points` (a stand-in for the model, all about the tool), `29-cutout` (the real model), `96-reach/cutout`, `47-typed/background`.
