# Finer editing functions

What was added on top of cut, trim and move, where it lives, and how to change it.

| Function | Code | On screen |
| --- | --- | --- |
| Linked clips | `core/link.ts`, called by `commit` in `ui/store.ts` | chain button above the timeline (computer), Timeline sheet (phone) |
| Gaps on the main track | `Project.gaps`, `normalize` in `core/ops.ts` | Close gaps, same places |
| Groups | `core/groups.ts` | Group and Ungroup, Ctrl G; phone: Select more |
| Copied looks | `core/look.ts` | Copy look, Paste look, with a choice of parts |
| Curves, single colours, colour tables | `core/grade.ts`, `ui/edit/Grade.tsx` | Adjust |
| Overlay, soft light, hard light, dodge, burn, difference | `engine/shaders.ts` | Blend |
| Moving strengths and masks | `LIVE_PROPS` and `live` in `core/model.ts` | diamonds beside the sliders |
| Clip on or off | `Clip.off` | V key, clip menu |
| Layer order | `restack`, `stack`, `layersWith` in `core/ops.ts`, `ui/panels/inspect/Layer.tsx` | **Layer** in the bottom bar, among the settings on a computer and in the 3D text window: a list of what is seen together, the front one first; Up, Down, To front, To back, or drag a row by its grip. On the timeline a layer dropped above or below a row of any kind stays there. The main video lies at the back. A surface and what is on it go together |
| Split at scene changes | `engine/scenes.ts`, `splitAt` | clip menu |
| Picture as background | `Background.assetId`, `ui/edit/BackPicture.tsx` | Canvas |
| Music under speech | `core/duck.ts` | Sound, Lower under speech |
| Own fonts | `Project.files`, `engine/fonts.ts` | Text, Font, Add a font file |
| Moving GIF and WebP | `engine/moving.ts` | import them like a photo |

## How it works

**Linked clips.** Nothing is stored. After each edit the main track is compared with how it was. Every clip above it belongs to the main clip its start lies over, and moves to where that same picture is now. So it works for every edit, also for ones written later. Captions follow their words at both ends and go when their words go. Music and other things that cover whole clips stay. During a drag all is worked out from the state before the drag, so dragging back restores everything.

**Colour.** Curves, single colours and the .cube file are baked into one 33 x 33 x 33 table (`bake`). The graphics chip then reads one value per pixel however much is set. The table is only baked again when the grade changes.

**Moving strengths.** `live(clip, time)` returns the clip with its values at that moment, before it is drawn. To give another value keyframes: add its name to `KfProp` and `LIVE_PROPS`, and a case in `baseOf` and `putBase`.

**Music under speech** writes ordinary volume keyframes, so preview and export need to know nothing about it and the person can change them. It goes by the captions, or, without any, by how loud the other clips are. Then loud noise counts as speech too. It is worked out once: after moving clips, press the button again.

**Moving pictures.** The GIF reader is our own. A moving WebP is cut into single pictures that the browser decodes. All pictures are kept in memory, at most 64 MB for one file (21 MB on weak devices), and are made smaller together to fit. They start over until the clip ends. At most 600 pictures.

**Templates** carry all of this (`core/carry.ts`): only what differs from a plain clip is written. A colour table travels inside the template as 33 steps a side, about 144 KB of text. Own fonts and background pictures do not travel; the words then use the standard font, the background its colour. Everything read from a template file is checked, and what is not what it should be is left out.

**Old projects** get the missing fields when they are opened (`upgrade` in `ui/home/storage.ts`). Linking is on for them, gaps are off.

## Tests

- `tests/edits.test.ts`: random runs of 27 kinds of edits; after each step the project must be sound. 12,000 runs of 60 edits passed once, 800 run each time.
- `25-editing` in the browser tests. `sameInFile` compares frames of a finished file with the preview, all looks together: the same frame always fits best, and colours differ by 1.6 to 3.9 of 255. Without any look it is about 2.5, which is what the video format loses.
- `linkedCost` and `20-edit/editCostOnBigProject` measure one edit on 60 clips and 400 captions.

## Limits

- Curves between keyframes cannot be drawn freely yet: steady, eased or hold.
- A linked clip follows the main clip under its start, not under its middle or end.
- A moving picture has no speed of its own and always starts at the beginning of its clip. Moving PNG shows its first picture.
- Interlaced GIF files are read but were not tested.
- Only tested in Chrome on Linux with phone profiles, never on a real iPhone.

No package was added.
