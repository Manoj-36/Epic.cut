# Epic Cut against CapCut

Checked on 22 December 2026. Only functions and where they sit are compared. Names, pictures and texts in Epic Cut are its own.

**How to read the tables**

- *Epic Cut* says what the code can do: **engine** = in the engine this branch started from (`6905849`). **branch** = being built on the named branch, seen in its code or running in the trial merge. **missing** = found nowhere. **no** = a browser that keeps everything on the device cannot do it, with the reason.
- *Weight*: must, should, later. This is a recommendation for a first release.
- *Src* points to the list at the end. A dash means no page we could open says it. It is general knowledge of the app and should be checked on a phone.

## The short version

**Musts that nobody has started or finished**

1. Joining across tracks: when the main track is cut or moved, texts, stickers, overlays and sounds above it stay where they were. CapCut can keep them attached.
2. Turning the "no gaps on the main track" rule off.
3. Several clips handled as one: group, move and trim together. Selecting many and deleting them works.
4. Copying the whole look of one clip and pasting it on others. ("Use on all clips" for filters and adjustments is coming.)
5. Colour curves and per-colour (HSL) adjustment.
6. Automatic captions. The panel and the place for a model are there. The model is not.

**The biggest thing CapCut has and we do not:** its large online library of music, templates and stickers, and its cloud AI. Those need a server, licences or big models. They do not fit "nothing leaves the device" as it stands.

## Adding media

| Function | Where in CapCut | Epic Cut | Weight | Src |
| --- | --- | --- | --- | --- |
| Pick several videos and photos, start a project | Phone: New project, then the gallery. Computer: Import or drag in | engine; screens on `panels`, `speed` | must | 2, 6, 7 |
| Drag files onto the timeline | Computer | branch `timeline` | must | 2 |
| Add more at the end of the timeline | Phone: plus button beside the timeline | branch `timeline` | must | 7 |
| MP4, MOV, WebM, MKV, MP3, M4A, WAV, JPG, PNG, WebP | Import | engine, all tested | must | - |
| HEVC from iPhones | Import | engine where the browser can decode it; clear message where not | must | - |
| HEIC photos | Import | engine only where the browser reads HEIC (Safari) | should | - |
| Moving GIF and WebP | Import, stickers | missing, only the first picture is used | should | - |
| Sound taken from another video | Phone: Audio, Extract. Computer: right-click | branch `panels` | must | 1, 8 |
| Voice recording on the timeline | Phone: Audio, Record. Computer: microphone above the timeline | branch `panels` | must | 1, 3, 8 |
| Camera and screen recording | Computer, phone home screen | missing; camera is possible, screen only on computers | later | 5 |
| Stock videos and music | Library tabs | own songs and sound effects on `panels`; no stock videos: licences and a server | later | 2 |
| Import from cloud drives | Web | works through the phone's own file picker only | later | 9 |

## Timeline

| Function | Where in CapCut | Epic Cut | Weight | Src |
| --- | --- | --- | --- | --- |
| Main track plus many tracks of overlay, text, effect and sound | Bottom of the screen | engine, `timeline` | must | 1, 10 |
| Main track closes gaps, can be switched off | Computer: magnet button, P | engine, always on; **switch missing** | must | 1, 3 |
| Snapping, can be switched off | Computer: N | branch `timeline` | must | 1, 3 |
| Clips stay attached when the main track changes (linkage) | Computer: button above the timeline, ~ key | **missing** | must | 1, 3 |
| Lock, hide, mute a track | Left of each track | engine, `timeline` | must | 1, 3, 10 |
| Undo and redo | Phone: above the timeline. Computer: toolbar | engine, 100 steps | must | 3, 7 |
| Hold and drag to reorder | Phone | branch `timeline`, tested | must | 11 |
| Pinch or slider to zoom, fit everything | Both | branch `timeline`, tested | must | 1, 3 |
| Pictures and waveforms on clips | Both | engine; see bugs 2 and 6 | must | 1 |
| Markers | Computer: toolbar | engine, `timeline` | should | 1, 3 |
| Select many, by box or key | Computer | branch `timeline` | must | 4 |
| Group and ungroup | Computer: right-click, Ctrl G | **missing** | must | 4, 10 |
| Compound clip: several clips folded into one | Computer: right-click, Alt G | missing | should | 4, 10 |
| Preview under the mouse without moving the playhead | Computer: S | missing | later | 3, 4 |
| Cover picture for the project | Phone: start of the timeline. Computer: export window | missing as a choice | should | 2 |
| Copy and paste clips | Computer keys | engine | must | 1 |
| Copy the look of a clip, paste it on others | Clip menu | **missing** | must | - |
| Switch a clip off without deleting it | Computer: V | missing | should | 4 |
| Keyboard shortcuts, list of them, changing them | Computer: top right | most keys in place; list and changing missing | should | 1, 4 |

## Cutting

| Function | Where in CapCut | Epic Cut | Weight | Src |
| --- | --- | --- | --- | --- |
| Split at the playhead | First clip tool | engine, tested | must | 1, 7 |
| Split all tracks | Ctrl Shift B | missing | later | 1 |
| Delete left or right of the playhead | Toolbar, Q and W | engine, `timeline` | must | 1, 3 |
| Drag the edges | Both | branch `timeline`, tested | must | 8, 11 |
| Delete and close the gap | Both | engine on the main track | must | 1 |
| Replace a clip, keep its edits | Phone: Replace | branch `timeline` | must | 6 |
| Freeze a frame | Phone: Freeze. Computer: toolbar | engine, tested | must | 2, 8 |
| Reverse | Phone: Reverse. Computer: toolbar | engine, frame-exact, no waiting | must | 2, 7 |
| Split a video at its scene changes | Computer: toolbar | the shot finder is in the engine (`study.ts`); no button seen | should | 3, 10 |
| Remove pauses and filler words | Transcript editing | pauses: engine. Words need speech recognition: missing | should | 1 |
| Edit by the spoken text | Computer: Menu, Layout | missing, needs speech recognition | later | 1 |

## Speed

| Function | Where in CapCut | Epic Cut | Weight | Src |
| --- | --- | --- | --- | --- |
| Steady speed, 0.1x to 100x | Speed, Normal | engine, 0.1x to 16x | must | 8 |
| Speed curves, ready-made and your own | Speed, Curve | engine: 6 curves; own points on `panels` | must | 2, 8 |
| Keep the voice's pitch | Switch beside speed | engine, tested | must | 6, 8 |
| Smooth slow motion by made-up frames | Speed panel; computer: Video, Basic | missing; heavy in a browser, a simple blend is possible | should | 1, 12 |

## Canvas and placing

| Function | Where in CapCut | Epic Cut | Weight | Src |
| --- | --- | --- | --- | --- |
| Shapes 9:16, 16:9, 1:1 and others | Phone: Format or Aspect ratio. Computer: under the player | engine: 7 shapes | must | 3, 6, 8 |
| Background colour, blur or picture | Phone: Canvas | colour, gradient and blur: engine. Picture: missing | must | 6 |
| Move, scale, rotate with fingers or mouse | On the picture | branch `timeline` | must | 1 |
| Exact numbers, reset | Computer: Video, Basic | branch `panels` | must | 1, 3 |
| Crop, rotate by quarter turns, mirror | Phone: Edit. Computer: toolbar | engine, `timeline`, `panels` | must | 2, 3, 6 |
| Line up and space out several layers | Computer: top of the panel | line up on `panels`; space out missing | should | 3 |
| Opacity | Clip tool | engine | must | 1 |
| Blend modes | Clip tool on overlays | engine: 6 modes. Overlay, soft light, colour burn and others missing. See bug 9 | must | 2 |
| Steady a shaky video | Computer: right panel | missing; possible on the device, slow on phones | should | 2, 12 |
| Turn a wide video into a tall one that follows the subject | Computer: Video settings | branch `effects` (auto reframe) | should | 1, 2 |
| Order of layers | Clip menu | by track order; no button seen | should | - |

## Keyframes

| Function | Where in CapCut | Epic Cut | Weight | Src |
| --- | --- | --- | --- | --- |
| Diamond adds or removes a key | Phone: beside Play. Computer: next to each value | engine, `timeline`, `panels` | must | 1, 6 |
| Position, size, rotation, opacity, volume | Same | engine. See bugs 13 and 19 | must | 1 |
| Keys for filters, effects, masks, colour, text | "All settings" on the App Store page | missing | should | 12 |
| Easing between keys | Keyframe graph | engine: steady, eased, hold. Free curves missing | should | - |
| Jump between keys | Computer: Alt J, Alt L | branch `timeline` | should | 1 |

## Text and captions

| Function | Where in CapCut | Epic Cut | Weight | Src |
| --- | --- | --- | --- | --- |
| Add text, change font, colour, outline, box, shadow, spacing, alignment | Phone: Text, Add text, Style. Computer: Text tab, right panel | engine, `panels`. See bug 14 | must | 6, 7, 8 |
| Ready-made styles | Text, Effects | engine: 12 | must, more styles needed | 6 |
| Text templates with several parts | Text, Text template | missing | should | 7 |
| Animations in, out and looping, letter by letter | Text, Animation | engine: 23 in or out, 13 loops; more on `effects` | must | 8 |
| Own fonts | Font list | missing; possible with files from the device | should | 12 |
| Indian scripts | Fonts | engine: Kannada, two fonts. Others fall back to the phone's own | must | - |
| Curved text, bubbles | Text, Bubble | missing | later | 6 |
| Text behind a person | Cut-out copy over the text | possible by hand in the engine; one tap on `panels` | should | 6 |
| Text or sticker follows an object | Text, Tracking | missing; possible on the device | should | 6 |
| Captions made from speech | Text, Auto captions, or Captions tab | **missing**; place for a model on `panels`. Whisper-size models are 40 MB and up, slow on cheap phones | must | 1, 7, 13 |
| Type captions while listening, edit them as a list, one style for all | Captions panel | branch `panels` | must | 1, 13 |
| Import and export subtitle files | Computer: Captions, export window | engine: SRT both ways. TXT and VTT out missing | must | 1 |
| The spoken word lit up | Caption styles | engine; words are spread evenly over the clip, not matched to the voice | must | - |
| Two languages, translation | Captions | missing; needs a large model or a server | later | 9 |

## Sound

| Function | Where in CapCut | Epic Cut | Weight | Src |
| --- | --- | --- | --- | --- |
| Volume, fade in and out | Phone: Volume, Fade. Computer: Audio, Basic | engine, tested | must | 1, 8 |
| Music and sound effects to choose from | Audio, Sounds | branch `panels`, made for this app | must | 7, 8 |
| Take the sound off a video | Extract audio | engine | must | 1, 3 |
| Beats marked by themselves or by tapping | Phone: Beats on a sound | engine: found by itself, tested at 120 a minute; by tapping: use markers | must | 8, 14 |
| Cut to the beat | Auto cut, Match cut | engine: `cutToBeats`; a panel on `effects` | should | 4, 15 |
| Voice changers | Voice effects | engine: 5. CapCut has many more | should | 6 |
| Less background noise | Reduce noise | branch `panels` | should | 1, 8 |
| Even loudness | Audio, Basic | missing | should | 1, 2 |
| Music gets quieter under speech | Audio | missing | should | - |
| Split voice from music | Isolate voice | missing; models are 20 MB and up, slow | later | 2, 15 |
| Text read aloud | Text to speech | **no** for export: a page may speak but cannot record the browser's voice. A small own voice model is possible | later | 9, 15 |
| Voice copies | Custom voices | **no**: big models, and consent questions | later | 15 |

## Effects, filters, transitions, animation

| Function | Where in CapCut | Epic Cut | Weight | Src |
| --- | --- | --- | --- | --- |
| Effects over everything, as a layer | Effects, Video effects | engine: 32; 95 on `effects` | must | 6, 7 |
| Effects on one clip | Clip, Effects | engine | must | 15 |
| Effects that follow face or body | Effects, Body effects | missing; the person mask could give outlines and glows | should | 6 |
| Two or more effects on one clip | Stacked layers | one per clip plus layers | should | - |
| Filters with strength | Filters | engine: 24; 42 on `effects` | must | 8 |
| Apply to all | Filters, transitions | branch `effects` for filters, `panels` for adjustments | must | 11 |
| Brightness, contrast, colour, warmth, shadows, grain, vignette | Adjust | engine: 11 sliders | must | 3 |
| Colour curves, HSL | Computer: Adjustment | **missing** | must | 2 |
| Colour wheels, LUT files | Computer: Adjustment | missing; LUT files are easy on the graphics chip | should | - |
| Automatic colour, match two clips | Adjustment | automatic colour on `effects`; matching missing | later | 6 |
| Transitions by tapping between two clips, with length | The square between clips | engine: 32; 83 on `effects`; the square on `timeline` | must | 8, 11 |
| Apply a transition everywhere | Transitions | not seen | should | - |
| Animation in, out, combined | Clip, Animation | engine: 16 in and out, 8 loops; more on `effects` | must | 16 |

## Overlays, masks, green screen, cut-out

| Function | Where in CapCut | Epic Cut | Weight | Src |
| --- | --- | --- | --- | --- |
| Picture in picture, many at once | Phone: Overlay, Add overlay | engine; ten tested. Real phones may allow fewer | must | 6 |
| Move a clip between main track and overlay | Clip tool | engine | must | - |
| Masks: line, mirror, circle, box, heart, star; soft edge, invert | Phone: Mask. Computer: Video, Mask | engine | must | 2, 6 |
| Draw your own mask, text as mask | Mask | missing | later | - |
| Remove a colour, with strength and edge | Phone: Chroma key on an overlay. Computer: Remove BG | engine, tested | must | 6, 17 |
| Remove the background by itself | Remove BG, Auto | engine, on the device, people only | must | 6, 15, 17 |
| Fix the cut-out with a brush | Remove BG, Customized | missing | should | 15, 17 |
| Outline round the cut-out person | Remove BG | missing | should | - |
| Stickers and shapes | Stickers | engine: 40 emoji, 10 shapes. No animated ones | must | 3, 7 |
| Own pictures as stickers | Stickers | add a PNG as an overlay | should | 3 |

## Templates and AI

| Function | Where in CapCut | Epic Cut | Weight | Src |
| --- | --- | --- | --- | --- |
| Pick a template, put in your clips | Phone: Templates on the first screen | engine; ready-made ones and the panel on `effects` | must | 7, 16 |
| Make a template from a finished video | - | engine: studies the video on the device. CapCut pages we read do not offer this | our own | - |
| A finished video from chosen clips in one tap | Auto cut | branch `effects` (automatic reel) | should | 15, 18 |
| Face retouching, body reshaping, make-up | Retouch | missing; needs a face model. Light skin smoothing is possible | later | - |
| New lighting, larger or sharper picture, removing things, widening the picture | Computer: Video, Basic | **no** at useful quality: these need large models or a server | later | 1, 2 |
| Pictures, videos, stickers or scripts from a prompt; talking figures | AI tools | **no**: cloud services | later | 2, 9 |

## Export and projects

| Function | Where in CapCut | Epic Cut | Weight | Src |
| --- | --- | --- | --- | --- |
| 480p to 4K | Phone: label beside Export. Computer: export window | engine, `speed`; limited by the device's encoder | must | 6, 19 |
| 24 to 60 frames a second | Same | engine, `speed` | must | 6, 19 |
| Quality or bit rate | Same | engine, `speed` | must | 1, 3 |
| H.264, HEVC, AV1 | Computer | engine, where the browser can encode it | must | 1, 3 |
| MP4 and MOV | Computer | MP4 and WebM. MOV missing, seldom needed | later | 1 |
| Sound only | Computer | WAV. MP3, AAC and FLAC missing | should | 1, 2 |
| One frame as a picture | Player menu | branch `speed` | should | 3 |
| Moving GIF | Export | missing | later | - |
| HDR | Phone: Smart HDR | **no** for now: the browser's drawing surface and encoders are not dependable for HDR | later | 6, 12 |
| Share straight to another app | After export | branch `speed`, with the phone's share sheet | must | 2, 7 |
| Post straight to TikTok or YouTube | After export | **no**: needs accounts and a server | later | 2 |
| Projects saved by themselves, copy, rename, delete | First screen | branch `speed` | must | 7, 16 |
| Same project on several devices | Cloud space | **no** by design. A backup file is on `speed` | should | 3 |
| Works with no network | Mostly | branch `speed`, tested | must | - |

## How the screens are laid out

### Phone

From the top: close, export size and Export; the picture; Play with keyframe, undo and redo; the timeline with the playhead fixed in the middle; one row of tools along the bottom edge that scrolls sideways. [6, 7, 8, 11, 19]

The bottom row changes with what is chosen. The sources do not give one full list, and the app changes often. This is what they name, put together:

| Chosen | What the row offers | Epic Cut |
| --- | --- | --- |
| Nothing | Edit, Audio, Text, Stickers, Overlay, Effects, Filters, Adjust, Captions, Format or Aspect ratio, Canvas. [6, 7, 8, 11] | same tools on `timeline`, plus Transitions, Templates, Marker |
| Video clip | Split, Speed, Volume, Animation, Effects, Edit (rotate, mirror, crop), Delete, Filters, Adjust, Mask, Remove BG, Reverse, Freeze, Replace, Extract audio, Isolate voice, Camera tracking. [6, 8, 15] | all on `timeline` but Isolate voice and tracking |
| Overlay clip | The same, plus Chroma key; opacity and blend are usually here too. [6] | same |
| Sound | Split, Volume, Fade, Beats, Speed, Voice effects, Reduce noise, Delete. [6, 7, 8, 14] | Split, Volume, Speed, Keyframe, Duplicate, Delete; fades, beats and voices sit behind Volume |
| Text | Edit or Style, Animation, Tracking, Batch edit or Edit captions, Text to speech, Split, Delete. [6, 8, 13, 15] | Edit text, Split, Animation, Opacity, Keyframe, Duplicate, Delete |
| The square between two clips | Transitions. [8, 11] | on `timeline` |
| Nothing, after Audio | Sounds, Extract, Record, files on the device. [8] | on `panels` |
| Nothing, after Text | Add text, Auto captions, Stickers, Text template. [7] | on `panels` |

A back arrow leads out of the clip tools. Panels slide over the timeline and close with a tick. Epic Cut does both.

Two suggestions. Put Beats and Fade on the sound row, since people look for them there. Put Volume, Animation and Delete within the first screen's width.

### Computer

| Place | CapCut [1, 2, 3, 5, 10] | Epic Cut |
| --- | --- | --- |
| Top left | Media, Audio, Text, Stickers, Effects, Transitions, Captions, Filters, Adjustment, Templates | the same ten, as a column |
| Middle | Picture; under it time, Play, shape, full screen | same |
| Right | With a clip: Video (Basic, Remove BG, Mask, Retouch), Audio, Speed, Animation, Tracking, Adjustment. With none: project settings | tabs Basic, Speed, Animate, Sound, Adjust, Filter, Effect, Cut out, Mask, Chroma |
| Above the timeline, left | Pointer or blade, undo, redo, split, delete left, delete right, delete, marker, freeze, reverse, mirror, rotate, crop | same without blade, mirror, rotate and crop |
| Above the timeline, right | Microphone, magnet, snapping, linkage, preview under the mouse, zoom, fit | snapping, zoom, fit |
| Top right | Layout, shortcuts, share, Export | Export |

The right panel's sub-tabs come from several pages that disagree in places, so treat them as a guide.

### Browser

CapCut's web editor needs an account and we could not open it. Its pages describe panels for media, templates, text, sound and captions on the left, a preview, a right-hand panel with smart tools such as background removal, the timeline below, and Export at the top right with name, size, quality, frame rate and format. [9, 14, 20] Its 4K export runs partly in the cloud. [19]

## Sources

Read on 22 December 2026, in part through stored copies from October to December 2026.

1. CapCut: desktop tutorial, https://www.capcut.com/resource/capcut-desktop-tutorial
2. CapCut: how to use CapCut, https://www.capcut.com/resource/how-to-use-capcut
3. TechPP: icons of the desktop app, https://techpp.com/2025/05/27/capcut-desktop-icons-symbols-meaning/
4. Fast Shortcuts: keys, https://fastshortcuts.com/shortcuts/capcut/
5. Tishk International University: lecture notes, https://lecture-notes.tiu.edu.iq/wp-content/uploads/2026/05/Part3-CapCut.pdf
6. VideoProc: phone guide, https://www.videoproc.com/video-editor/how-to-use-capcut.htm
7. Storyblocks: phone guide (Android), https://www.storyblocks.com/resources/tutorials/how-to-use-capcut
8. Hollyland: phone guide, https://www.hollyland.com/blog/topics/capcut-video-editing
9. CapCut: online editor and tools, https://www.capcut.com/tools/online-video-editor and https://capcut.com/tools
10. Filmora: about CapCut's timeline, https://filmora.wondershare.com/advanced-video-editing/capcut-timeline.html
11. Skeepers: phone guide, https://community.skeepers.io/?p=19144
12. App Store page, https://apps.apple.com/za/app/id1500855883
13. CapCut help: changing captions in one go, https://www.capcut.com/help/batch-edit-to-recognize-subtitle
14. CapCut: beats, https://www.capcut.com/resource/how-to-sync-music-to-video-beats-in-capcut
15. SlashGear: phone tricks, https://www.slashgear.com/1603789/capcut-video-editing-tricks-guide/
16. Shotkit: review, https://shotkit.com/capcut/ and Envato Tuts+, https://photography.tutsplus.com/tutorials/how-to-quickly-use-capcut-for-video-editing-tutorial-2024--cms-108707
17. CapCut: green screen, https://www.capcut.com/resource/how-to-use-green-screen-on-capcut
18. CapCut help on Auto Cut, https://www.capcut.com/help/auto-cut-in-capcut (seen in search results only, not opened)
19. CapCut help: 2K and 4K, https://www.capcut.com/help/export-videos-in-capcut
20. Hong Kong Metropolitan University: web editor guide, https://www.hkmu.edu.hk/oetools/capcut/

**Could not be read**

- https://www.scribd.com/document/747998565/Video-Editor opened, but shows none of the guide without an account.
- The CapCut apps themselves and the signed-in web editor were not opened. Everything about their screens comes from written guides, and someone should hold a phone with CapCut next to ours once.
- No page we found lists the phone's bottom row in full.
