# Option tree: CapCraft beside Epic Cut

What opens where, in which order, and what each option sets. CapCraft (an open Android editor, AGPL) copies CapCut's phone layout and names, so it is the map we use for both. Only facts of behaviour are written here. No code, formula, shader or artwork was taken, and none may be: we build each thing in our own code, with our own look and colours.

How to read it:

- **have**: ours does the same, under the place given.
- **badly placed**: ours can do it, but in a place where a CapCut user would not look.
- **missing**: not there, or a named part of it is not there. The last column names the part.
- "start" is the value a new slider or switch has. Phone layout is meant everywhere.
- Paths of ours are written as Button > Page > Option.
- Our side was read from the code, not tried on a phone.

Not covered: the filters, effects and transitions themselves. CapCraft has about 250 looks (packages) altogether; we have 124 filters, 223 effects and 176 transitions.

## Counts

On 31 December: 272 have, 2 badly placed, 16 missing (8 of these are Draw, which waits). Rows marked "have (30 Dec)" were built or moved that day; the note beside them says what was missing before. The table below is the state of 28 December.

| Table | Rows | Have | Badly placed | Missing |
|---|---|---|---|---|
| Home | 27 | 13 | 5 | 9 |
| New project | 10 | 7 | 0 | 3 |
| Nothing selected: root bar, groups, timeline, play line | 36 | 16 | 5 | 15 |
| Video clip on the main track | 84 | 36 | 15 | 33 |
| Photo | 5 | 3 | 1 | 1 |
| Overlay | 9 | 6 | 1 | 2 |
| Text | 40 | 37 | 0 | 3 |
| Sticker | 8 | 3 | 2 | 3 |
| Shape and drawing | 10 | 2 | 0 | 8 |
| Sound | 11 | 2 | 4 | 5 |
| Effect layer | 6 | 5 | 0 | 1 |
| Filter or adjust layer | 6 | 5 | 0 | 1 |
| Transition | 6 | 5 | 1 | 0 |
| Captions | 15 | 10 | 1 | 4 |
| Export | 10 | 9 | 0 | 1 |
| Cover | 3 | 0 | 0 | 3 |
| Tool search | 4 | 0 | 0 | 4 |
| **Together** | **290** | **159** | **35** | **96** |

| List | Entries there | Ours has the same or near | Missing |
|---|---|---|---|
| Clip animations: In | 30 | 30 | 0 |
| Clip animations: Out | 30 | 30 | 0 |
| Clip animations: Combo | 16 | 16 | 0 |
| Text animations | 2 | 2 | 0 |
| Caption animations | 3 | 3 | 0 |
| Text templates | 48 | 48 | 0 |
| Word art, the Effects tab | 26 | 26 | 0 |
| Text styles, the row on top of Styles | 22 | 22 | 0 |
| Text bubbles | 16 | 16 | 0 |
| Fonts by kind | 30 | 30 | 0 |
| Stickers by kind | 195 | 149 | 46 |
| Sound effects by kind | 56 | 35 | 21 |
| Voice effects, Audio effects | 46 | 5 | 41 |
| Body effects | 10 | 6 | 4 |
| Masks | 6 | 6 | 0 |
| Graphs for keyframes | 10 | 10 | 0 |
| Speed curves | 7 | 6 | 1 |
| Collage layouts | 43 | 0 | 43 |
| Caption templates | 8 | 6 | 2 |
| Relight | 15 | 0 | 15 |

# Part 1: the tables

## Home

CapCraft has three bottom tabs; we have one scrolling page and that stays.

Have 13, badly placed 5, missing 9.

| Where (tap path) | Option, order | What it sets | Epic Cut | Where it is now, or what to build |
|---|---|---|---|---|
| Bottom bar | 1 Edit, 2 Projects, 3 Me | Which page shows; Projects wears the cover of the project just edited | have | One page: tools on top, projects under them, More menu for the rest. No tabs to build |
| Edit > top | Search sign | Opens Projects with the search field ready | have | Home > Projects > search sign |
| Edit > cards | 1 New video | Opens the picker for videos and photos, several at once | have | Home > New video |
| Edit > cards | 2 Edit photo | Picks one photo; the frame takes the photo's shape (long side 1920), Export opens on Photo. The picker has a Collage tab | have (30 Dec) | Home > All tools > Edit photo: the frame takes the photo's shape, Export opens on Photo |
| Edit > strip | Latest 12 projects, arrow for all | Opens one | have | Home > Projects list |
| Edit > grid, 3 in a row | 1 AutoCut | Up to 20 files: 2 s and 1.6 s taken in turn from the middle of videos, 1.5 s of photos, a changing 0.4 s transition into each | have (30 Dec) | Home > All tools > AutoCut: opens Make a reel with everything chosen |
| grid | 2 Retouch | Pick a clip, Retouch panel opens | have (30 Dec) | Needs the Retouch panel (see Video clip) |
| grid | 3 Photo tools > Collage | 2 to 9 photos or videos laid out together on a square | have (30 Dec) | Build with the Layout panel |
| grid | 3 Photo tools > Smart lighting | Sets brightness, contrast, highlights, shadows of a dark photo by itself | have (30 Dec) | Edit photo, then Adjust > Auto adjust |
| grid | 3 Photo tools > Frame capture | Opens a video with Export on Photo | have (30 Dec) | Export > More settings > This frame |
| grid | 4 Shoot and record | Phone camera records; the take starts a project | have (30 Dec) | Home > All tools > Camera, and Camera beside From your phone, on phones |
| grid | 5 Auto enhance | Pick a clip, Video quality opens | have (30 Dec) | Needs Video quality (see Video clip) |
| grid | 6 Cover maker | Pick a video, Cover opens | have (30 Dec) | Needs Cover |
| grid | 7 Auto captions | Pick a video, caption sheet opens | have | Home > Captions |
| grid | 8 Remove background | Pick a clip, cut out starts | have | Home > Cut out |
| grid | 9 Adjust speed | Pick a video, Speed opens | have | Home > All tools > Speed |
| grid | 10 Audio tools > Record | Pick a video, Record opens | have (30 Dec) | Only inside the editor: Audio > Record |
| grid | 10 Audio tools > Reduce noise | Pick a video, hiss and hum are taken down | have (30 Dec) | Needs Reduce noise |
| grid | 10 Audio tools > Enhance voice | Pick a video, voice made clearer | have (30 Dec) | Needs Enhance voice |
| grid | 10 Audio tools > Extract audio | Pick a video, its sound becomes a clip | have (30 Dec) | Only inside: Audio > Yours > From a video |
| Projects > tabs | Local, Trash | Trash keeps 30 days | have | Home > Recently deleted (30 days) |
| Projects > chips | All, Video, Photo | Filters the list | have (30 Dec) | All, Videos, Photos above the projects, once there are both |
| Projects > row menu | Rename, Duplicate, Delete | The project | have | Row > More: Rename, Duplicate, Select, Save a backup file, Delete |
| Projects > Select | Select all, Delete (n) | Several to the Trash, one question first | have | Hold a row: All, Rename, Copy, Export, Save file, Delete |
| Trash > row | Restore, Delete for good | The project | have | Bring back, Delete for good |
| Me | Clear cache (with its size) | Frees previews, keeps projects | have | Home > More > Free up space |
| Me | Licences, About, Version | Information | have | Home > More > About and licences |

## New project

The picker, the same for a new video and for adding clips.

Have 7, badly placed 0, missing 3.

| Where (tap path) | Option, order | What it sets | Epic Cut | Where it is now, or what to build |
|---|---|---|---|---|
| Picker > tabs | 1 Videos, 2 Photos, 3 Collage (from Edit photo only) | What is listed | have | All, Videos, Photos. Collage: see Home |
| Picker > Albums | Recents first, then each album with its count | Which album is listed | missing | A browser cannot list phone albums; the phone's own picker does. Build in the phone apps |
| Picker > tile | Tap the ring | Picks; the number shows the order | have | Same |
| Picker > tile | Tap the picture | Full screen look at the clip, with Add | have (30 Dec) | Build: hold or second tap plays it large, with Add |
| Picker > tile | "Imported" mark | Shows what this project already has | have (30 Dec) | Build: small mark on tiles in use |
| Picker > strip | Chosen ones, minus sign | Takes one out | have | Strip with a cross on each |
| Picker | Add (n) | Puts them on the main track in order | have | Add n |
| New project | Name | Month and day plus a count, such as 1016-02 | have | Project 1, Project 2; rename in the row |
| New project | Shape | Takes the first clip's shape; 30 pictures a second | have | Auto. All tools > Start with a shape offers seven shapes |
| Empty editor | Line on the picture | Says to add media | have | Plus on the timeline |

## Nothing selected: root bar, groups, timeline, play line

Root bar there: Edit, Audio, Text, Effects, Overlay, Captions, Filters, Adjust, Stickers, Transcript, Aspect ratio, Background (Layout first in a collage). Ours: Split, Captions, Filters, Adjust, Format, Effects, Text, Audio, Transitions, Stickers, Overlay, Type to edit, 3D text, Templates, Mute clips, Marker, Hide lock, Edit clip, Project.

Have 16, badly placed 5, missing 15.

| Where (tap path) | Option, order | What it sets | Epic Cut | Where it is now, or what to build |
|---|---|---|---|---|
| Top bar | 1 Close, 2 Find a tool, 3 size, 4 Export | Search opens over the editor (see Tool search) | have (30 Dec) | Have back, project, Export. No tool search on the phone |
| Preview | Corner signs on text, sticker, overlay: delete, edit (text) or animation (sticker), duplicate, turn and size | Acts at once | have (30 Dec) | Ours has corner handles and turn only. Build delete, edit and duplicate signs |
| Preview | Guides | Middle lines and a small shake when caught | have | Same on our stage |
| Play line | Full screen, Play, link switch ON/OFF, Keyframe, Undo, Redo | Link: things above follow the main clip | have | Play line; the link switch is under Hide, lock > Linked clips |
| Timeline, left of clips | Mute clip | Silences the whole main track | have (30 Dec) | Mute and Cover stand before the first clip |
| Timeline, left of clips | Cover | Opens the cover page | have (30 Dec) | See Cover |
| Timeline, empty rows | Add audio, Add text | Opens that group | have (30 Dec) | Build two quiet rows under the clips |
| Timeline, on a cut | Small square | Opens Transitions for that cut | have | Same |
| Root | 1 Edit | Selects the main clip under the playhead | badly placed | "Edit clip", second from the end. Move to the front, call it Edit |
| Root | 2 Audio (group) | Extract, Sounds, Sound FX, Record, line, Text to audio | have | Audio > Music, Sounds, Record, Yours. Order in our bar: eighth, should be second |
| Audio > Extract | Pick a video | Adds only its sound | have | Audio > Yours > From a video |
| Audio > Sounds > folder tab | Extracted, Device | Sounds taken from videos, or all music on the phone; search, play, drag along the dotted line, bookmark, plus | have | Audio > Yours, and 12 made songs in Music |
| Audio > Sounds > bookmark tab | Kept sounds | List of bookmarked ones | have | Favorites, in Music and in Sound FX |
| Audio > Sound FX | Search; All, Swooshes, Pops, Bells, Booms, Game, Cartoon, Transitions, Nature, Scary, Tech | Tap plays, plus adds at the playhead | have | Audio > Sounds: Movement, Taps, Alerts, Real life, Impact, Build up, Nature, Fun |
| Audio > Record | Big round button | Records from the playhead while the video plays muted | have | Audio > Record, with a count of three |
| Audio > Record | Teleprompter | Typed words scroll over the picture while recording | have (30 Dec) | Build |
| Audio > Record | Enhance voice (off) | Cleaner voice on the take | have | Toggle Reduce background noise (on) |
| Audio > Record | Voice changer (None) | A voice effect on the take | have (30 Dec) | Afterwards in Volume > Voice |
| Audio > Text to audio | Words up to 600 letters, voice model, voice, Generate | Spoken clip at the playhead | have (31 Dec) | Audio > Text to speech: six languages, two voices, speed, words as captions |
| Root | 3 Text (group) | Add text, Auto Captions, Stickers, Draw, line, Text template, Text to audio, Auto lyrics | have (31 Dec) | A short row: Add text, Captions, Stickers, Text templates, All texts, 3D text. Draw waits; Text to speech is a tool on a text or caption and a tab in Audio |
| Text > Draw | See Shape and drawing | Freehand lines | missing | See there |
| Text > Auto lyrics | Same sheet as captions | Parts the voice from the music first, then writes it down | not built (31 Dec) | Measured: taking the voice out of the music first does not make captions better, docs/isolate-voice.md |
| Root > 4 Effects (group) | Video effects, Body effects | Both go on a row of their own | have | Same two names |
| Root > 5 Overlay (group) | Add overlay | One photo or video over the main track | have | Overlay opens the picker at once |
| Root | 6 Captions (group) | Auto captions sheet opens at once; Enter captions, Auto Captions, Caption templates, Auto lyrics, Import, Export | have | Captions > Make, Lines, Style. See Captions |
| Root | 7 Filters, 8 Adjust | One sheet, opens with a row of its own on the first change | have | Same, two sides of one sheet |
| Root > 9 Stickers | See Sticker |  | have | Stickers |
| Root > 10 Transcript | Speech as lines: tap goes there, bin cuts that part out of the video, Again | Cuts everything above too and closes the gap | have (30 Dec) | We have the words from captions. Build: cut the video by deleting lines |
| Transcript | Remove pauses | Cuts quiet of 0.4 s and longer | have (30 Dec) | Clip > Volume > Remove silences (level 1 to 30 %, length 0.1 to 1.5 s) |
| Root > 11 Aspect ratio | Original, 9:16, 16:9, 1:1, 4:3, 3:4, 5.8", 4:5, 2:1, 2.35:1, 1.85:1, 21:9, 1:2 | Frame shape, short side 1080 | have (30 Dec) | Format has Original, 9:16, 16:9, 1:1, 4:5, 3:4, 4:3, 21:9. Add 5.8", 2:1, 2.35:1, 1.85:1, 1:2; call the button Aspect ratio |
| Root > 12 Background (group) | Color, Image, Blur | What fills the frame round a clip | have (30 Dec) | Inside Format. Give it its own button |
| Background > Color | None, eyedropper, 53 colours | On the clip under the playhead | have (30 Dec) | 13 colours, any colour, 6 gradients, whole project only. Build per clip and the eyedropper |
| Background > Image | None, plus | A picture behind the clip | have | Format > Background > Picture (whole project) |
| Background > Blur | None, 4 strengths | Blurred copy of the clip | have (30 Dec) | One strength. Build four |
| Background | Apply to all | One background for the project | have | Ours is always for all |
| Root, collage only > Layout | Row of small layouts, see the list | Places and crops all pictures | have (30 Dec) | Build |

## Video clip on the main track

Bar order there: Split, Volume, Animations, Effects, Delete, Speed, Beats, Crop, Duplicate, Replace, Overlay, Adjust, Filters, line, Retouch, Video quality, Remove BG, Relight, Opacity, Motion blur, line, Transform, Auto reframe, Stabilize, Camera tracking, line, Extract audio, Isolate voice, Reduce noise, Audio effects, Enhance voice, line, Freeze, Reverse, Mask, Unlink, Transcript, Graphs. Ours: Split, Speed, Delete, Volume, Filters, Animation, Effects, Body effects, Adjust, Cutout, Duplicate, Follow, Crop, Close-up, Mask, Green screen, Opacity, Replace, Reverse, Freeze, Split scenes, Detach audio, Mute, To overlay, Keyframe, Keyframes, Copy look, Paste look, Select more, Switch off, Type to edit.

Have 36, badly placed 15, missing 33.

| Where (tap path) | Option, order | What it sets | Epic Cut | Where it is now, or what to build |
|---|---|---|---|---|
| Bar | 1 Split | Cuts at the playhead | have | Split |
| Bar > Volume | 2 Slider | 0 to 1000, middle is 100 | have (30 Dec) | Ours stops at 200 %. Raise to 1000 with 100 in the middle |
| Volume | Reduce noise (off) | Takes hum and hiss down | have | Reduce noise, with a strength |
| Volume | Loudness adjustment (off) | Brings the other clips to this clip's loudness | have | Loudness: three levels, and all clips at once |
| Bar > Animations | 3 Search, bookmark, tabs In, Out, Combo | See the lists | have | In, Out, Combo, Loop, with search and favorites; button is called Animate |
| Animations > kinds | All, Basic, Slide, Spin, Bounce, Shake (Combo: Basic, Motion) | Filters the wall | have | All, Soft, Slide, Grow and bounce, Turn, Open, Paper and ink, Light and glitch |
| Animations | Duration | 0.1 s to the clip's length; In and Out start at 0.5 s, Combo at the whole clip | have | Length 0.1 to 5 s, start 0.5 |
| Bar > Effects | 4 Video effects, Body effects | On this clip only | have | Two buttons side by side |
| Effects sheet | Search in the top line, bookmark, All and kinds, None, tiles drawn on the clip's own frame | One video effect a clip | have | Same, tiles are finished moving pictures |
| Effects | Slider under the wall | 0 to 100, starts at 100 | have | Strength, starts at 60 % |
| Effects | Second tap on the tile: Adjust | Up to four sliders of that effect | have | Second tap opens Speed, Size, colours, ways |
| Effects | Hold a tile | Adds to or takes out of favourites | have | Bookmark beside the name of the chosen one; holding a tile is not there |
| Bar | 5 Delete |  | have | Third in our bar |
| Bar > Speed > Normal | 6 Ruler | 0.1x to 16x, catches 1, 2, 5, 10; old and new length on top | have | Speed > Even, 0.1x to 16x and eight steps |
| Speed > Normal | Change audio pitch (off) | Sound gets higher when faster | have | Keep the voice natural (on), the same thing said the other way |
| Speed > Curve | None, Custom, Montage, Hero, Bullet, Jump cut, Flash in, Flash out | See Graphs and curves | have | Speed > Curve, 18 shapes under our own names. Use these names |
| Speed > Curve > Edit | Points 0.1x to 10x, Add beat, Delete beat, Back |  | have | Same: tap to add, Remove point, up to 10 points |
| Bar > Beats | 7 Sound strip with playhead, Add beat or Delete beat | One mark at the playhead | have (30 Dec) | Root bar > Marker. Put it in a Beats panel |
| Beats | Auto-generate (off), Light or Intense | Marks found beats | have (30 Dec) | Beats has its own button for sounds and videos |
| Bar > Crop | 8 Page with frame, corners and sides | Custom, 9:16, 16:9, 1:1, 4:3, 2:1, 5.8", 2.35:1, 3:4, 1.85:1 | have (30 Dec) | Crop: Free, Original, 9:16, 4:5, 1:1, 4:3, 16:9, 21:9. Add 2:1, 5.8", 2.35:1, 3:4, 1.85:1 |
| Crop | Rotate ruler | -45 to 45 degrees, start 0, picture grows so no corner shows | have (30 Dec) | Build: straighten |
| Crop | Time slider, Reset | Look at another moment while cropping | have (30 Dec) | Reset is there. Build the time slider |
| Bar | 9 Duplicate |  | have | Duplicate |
| Bar | 10 Replace | Other clip, same place and length | have | Replace |
| Bar | 11 Overlay | Moves the clip above the main track | have | To overlay |
| Bar > Adjust | 12 Tabs Presets, Filters, Adjust, Video quality |  | have (30 Dec) | Ours has Filters and Adjust. Add Presets and Video quality |
| Presets | List: name, what it changes, bin | Puts saved settings on the clip | have (30 Dec) | Build. Copy look covers one look only |
| Adjust > Smart | Auto adjust | Reads the picture, sets light and colour; slider 0 to 100, starts at 100 | have (30 Dec) | First in Adjust, with a slider |
| Adjust > Smart | Color correction | Only warmth, hue, saturation; slider 0 to 100 | have (30 Dec) | Beside Auto adjust, with a slider of its own |
| Adjust > Customize | Brightness, Contrast, Saturation | -100 to 100, start 0 | have | Brightness, Contrast, Colour strength (call it Saturation) |
| Customize | Brilliance | -100 to 100 | have (30 Dec) | Build: lifts dull middle tones |
| Customize | Sharpen | 0 to 100 | have | Sharpen |
| Customize | Clarity | -100 to 100 | have (30 Dec) | Build: contrast of edges |
| Customize > HSL | Red, orange, yellow, green, cyan, blue, purple, magenta | Hue, Saturation, Lightness, each -100 to 100; Reset | have | Adjust > Single colours. Call it HSL |
| Customize > Graphs | White, red, green, blue line | Up to 8 points; drag past a neighbour removes one | have | Adjust > Curves, 12 points, 5 ready shapes |
| Customize > Color wheel | Shadows, Midtones, Highlights | Dot for colour, slider for light | have | Adjust > Wheels |
| Customize | Highlights, Shadows | -100 to 100 | have | Same |
| Customize | Whites, Blacks | -100 to 100 | have (30 Dec) | Build both |
| Customize | Temp, Hue | 2000 to 11000, start 6500; -100 to 100 | have | Warmth, Tint. Call them Temp and Hue |
| Customize | Fade, Vignette, Grain | 0 to 100, start 0 | have | Fade, Dark edges, Grain. Call it Vignette |
| Adjust | Reset, Apply to all |  | have | Same |
| Adjust | Save preset | Kept as Preset 1, 2 and so on | have (30 Dec) | Build with Presets |
| Bar > Filters | 13 Search, import, bookmark, All and kinds, None | One filter a clip; tile wears a band in its own colour | have | Same |
| Filters | Import a .cube look | Kept under Imported for every project; hold to remove | have (30 Dec) | Adjust > LUT. Add an upload sign beside the search |
| Filters | Intensity, Apply to all | 0 to 100, starts at 100 | have | Strength, Use on all clips |
| Bar > Retouch | 14 Smooth | 0 to 100, start 0 | have (30 Dec) | First in Retouch |
| Retouch | Brighten, Reset | 0 to 100, start 0 | have (30 Dec) | Build a Retouch button with both; face only, we know the face |
| Bar > Video quality | 15 Auto enhance | Light, colour, a little sharpness and cleaning; slider 0 to 100, starts at 100 | have (30 Dec) | Build on Fix the colours |
| Video quality | Enhance quality | Sharper picture, slider 0 to 100, starts at 50 | have (30 Dec) | Video quality > Auto enhance, with Strength |
| Video quality | Reduce image noise | 0 to 100, starts at 50 | have (30 Dec) | Build |
| Video quality | Auto adjust | As in Smart | have (30 Dec) | First in Adjust |
| Video quality | Stabilize | None, Minimal cropping, Recommended, Most stable; start None | have (30 Dec) | Build. We already follow points, so the base is there |
| Video quality | Optical flow | Draws in-between pictures for slowed clips | have (30 Dec) | Speed > Smooth slow-mo: Off, Faster, Better, for slowed clips; search finds it as optical flow and frame blending |
| Video quality | Super resolution (off) | Model makes the picture larger and clearer | missing | Heavy; later or never |
| Video quality | Remove flickers | Evens the light from picture to picture | have (30 Dec) | Build |
| Bar > Remove BG > Auto removal | 16 Runs at once, second tap brings it back | Person cut out | have | Cutout > Quick, people only |
| Remove BG > Custom removal | Smart brush, Brush, Smart eraser, Eraser, Size 1 to 30 (start 6) | Paint what stays | have (30 Dec) | Ours works with points and a frame, edges Soft, Tighter, Clean colour. Build a brush |
| Remove BG > Chroma key | Ring on the picture, Intensity 1 to 60 (30), Shadow 0 to 50 (10) | One colour becomes clear | have | Green screen: pick, Strength, Soft edge. Put it inside Remove BG |
| Chroma key | Feather edge 0 to 100 (0), Clean up edge 0 to 100 (50) | Softer edge, green rim removed | have (30 Dec) | Build both |
| Remove BG > Change BG |  | Opens Background once cut out | have | Cutout > Behind it: blur, picture or video, colour |
| Bar > Relight | 17 None, tabs Facial, Ambient, Creative; five lights each | Strength 0 to 100 | have (30 Dec) | Build. See the list |
| Bar > Opacity | 18 Slider | 0 to 100, start 100 | have | Opacity, fifth slider down in a page called Basic. Put it first when opened by this button |
| Bar > Motion blur | 19 Blur, Blend | 0 to 100, both start at 0, both needed | have (30 Dec) | One slider at the foot of Animation, and Keyframes > Motion blur. Give it its own button |
| Motion blur | Direction: Both, Forward, Backward; Times: Once, Twice |  | have (30 Dec) | Build the two choices |
| Bar > Transform | 20 Rotate | A quarter turn | have (30 Dec) | Hidden in Opacity |
| Transform | Mirror | Flips left to right | have (30 Dec) | Transform has a button of its own; the two flips stand in it |
| Transform > Advanced | Position X, Y -300 to 300; Zoom 5 to 800 %; Rotate -180 to 180; Reset |  | have (30 Dec) | Opacity > Size, Left to right, Up and down, Rotation. Make a Transform button |
| Bar > Auto reframe | 21 9:16, 16:9, 1:1, 4:5, 4:3, 3:4, Reframe | New shape, person kept in view | have (30 Dec) | Templates > Do it for me > Change shape |
| Bar > Stabilize | 22 As above |  | have (30 Dec) | Build |
| Bar > Camera tracking | 23 Ring on the subject, Zoom 100 to 200 % (130), Track | Picture moves to hold the subject | have (30 Dec) | Camera tracking has its own button: point at something, and it stays in the middle; Closer and Calm after that |
| Bar | 24 Extract audio, then Recover audio | Sound on its own track, and back | have (30 Dec) | Detach audio is there; build Recover (Undo is the only way back) |
| Bar > Isolate voice | 25 Switch (off) | Music and noise behind a voice removed by a model | have (31 Dec) | Isolate voice: Original, Voice only, Background only; a slider for each of the two; the background as a clip of its own |
| Bar | 26 Reduce noise | On or off | have | Reduce noise, with a strength |
| Bar > Audio effects | 27 Tabs Voice filters, Voice characters; search; Original first; 46 sounds | One a clip | have | Audio effects: 49 sounds in five kinds, search, None first |
| Bar | 28 Enhance voice | On or off | have | Enhance voice, with a strength |
| Bar | 29 Freeze | Still picture at the playhead | have | Freeze |
| Bar | 30 Reverse |  | have | Reverse |
| Bar > Mask | 31 See the masks list |  | have | Mask |
| Mask | Invert (off) | Hides the inside | have | Invert |
| Mask > Adjust | Position, Size, Rotate -180 to 180, Feather 0 to 100 | Also by hand on the picture | have | Same, with keyframes |
| Mask > Adjust | Round (rectangle) | 0 to 100, start 0 | have (30 Dec) | Build: round corners |
| Bar | 32 Unlink, Link | Things above this clip stay when it moves | have (30 Dec) | Only for the whole project: Hide, lock > Linked clips |
| Bar | 33 Transcript | As in the root bar | have (30 Dec) | Build |
| Bar > Graphs | 34 Grey until there are two keyframes | See Graphs | have (30 Dec) | Keyframes > Movement. Show a Graphs button once two keys exist |

## Photo

A photo has the bar of a video without Volume, Speed, Beats, Motion blur, Stabilize, Camera tracking, all sound tools, Freeze, Reverse, Transcript. Everything else is counted above.

Have 3, badly placed 1, missing 1.

| Where (tap path) | Option, order | What it sets | Epic Cut | Where it is now, or what to build |
|---|---|---|---|---|
| Bar | Split, Animations, Effects, Delete, Crop, Duplicate, Replace, Overlay | As for a video | have | Split, Animation, Delete, Filters, Adjust first, then the rest |
| Bar | Adjust, Filters, Retouch, Video quality, Remove BG, Relight, Opacity | As for a video | have (30 Dec) | Retouch, Video quality, Relight missing here too |
| Bar | Transform, Auto reframe | As for a video | have (30 Dec) | As for a video |
| Bar | Mask, Unlink, Graphs | As for a video | have | Mask, Keyframes |
| Combo animation | Drift | Slow zoom over the whole photo | have | Animation > Loop > Slow zoom in |

## Overlay

Order there: Add overlay, line, Split, Volume, Splice, Delete, Animations, Effects, Speed, Beats, Crop, Duplicate, Replace, Maintrack, Adjust, Filters, then the long rest with Layer and Tracking, without Relight and Unlink.

Have 6, badly placed 1, missing 2.

| Where (tap path) | Option, order | What it sets | Epic Cut | Where it is now, or what to build |
|---|---|---|---|---|
| Bar | 1 Add overlay | Another one without going back | have (30 Dec) | Build: first button, set apart by a line |
| Bar > Splice (blend) | 4 Modes with a small sample | See below; under them Opacity 0 to 100 (100) | have (30 Dec) | Blend has its own button for overlays, with a picture for each |
| Splice | Normal, Darken, Overlay, Lighten, Difference |  | have | Same names |
| Splice | "Filter", "Slide", "Hard", "Soft", "Color burn", "Dodge", "Add" | They do screen, multiply, hard light, soft light, colour burn, colour dodge, add | have | Screen, Multiply, Hard light, Soft light, Colour burn, Colour dodge, Add |
| Splice | Burn (linear), Exclusion |  | have (30 Dec) | Build two modes |
| Bar | Maintrack | Moves it down to the main track | have | To main |
| Bar > Layer | Pictures side by side, front one left; hold and drag; To front, To back; filter: All, Text and stickers | Who covers whom | have | Layer: list with grip, Up, Down, To front, To back |
| Bar > Tracking | Ring on the picture, Start | The overlay follows that spot | have | Follow: face, body, hands, object, point; asks more, does more. Call it Tracking |
| Bar | All clip tools | Crop, Mask, Remove BG, Chroma key and so on | have | Same bar as a clip |

## Text

Bar there: Add text, line, Split, Style, Animations, Delete, Duplicate, line, Text to speech, Lasting text, Effects, Tracking, Auto split, Layers, Basic, Multi-select. The sheet: field on top with expand and tick, then Templates, Fonts, Styles, Effects, Animations, Bubbles.

Have 37, badly placed 0, missing 3.

| Where (tap path) | Option, order | What it sets | Epic Cut | Where it is now, or what to build |
|---|---|---|---|---|
| Bar | 1 Add text | A new one without going back | have | Same, first in the bar |
| Bar | 2 Split, 5 Delete, 6 Duplicate |  | have | Same |
| Bar | 3 Style | Opens the sheet on Styles | have | Style |
| Bar | 4 Animations | In, Out, Loop | have | Animations |
| Bar | 7 Text to speech | Reads this text aloud: voice model, voice | have (31 Dec) | At the place of the text |
| Bar | 8 Lasting text | Stretches the text over the whole video | have | Same |
| Bar | 9 Effects | Opens the sheet on Effects (word art) | have | 37 looks of our own |
| Bar | 10 Tracking |  | have | Tracking |
| Bar | 11 Auto split | One text for each line or sentence, sharing the time | have | Same: by lines, else by sentences |
| Bar | 12 Layers |  | have | Layers |
| Bar | 13 Basic | Position, Zoom, Rotate | have | Same |
| Bar | 14 Multi-select | Then Add text, Delete, Deselect all | have | Select more, with more tools |
| Sheet, top | Field, expand sign, tick | Expand opens a full page with Undo, Redo, Done | have (30 Dec) | The sign beside the field opens a full page with Undo, Redo, Done |
| Sheet | Tabs | A new text opens on Templates, a chosen one on Styles | have | Same six tabs, same order |
| Templates | Search, bookmark, Trending, Bold, Script, Labels, Fun, Classic | Font, weight, slant, colour, outline, plate, shadow; empty text gets the sample word | have | Same kinds, search and favourites; 39 looks from before and 37 of ours, animated, some with a second small line |
| Fonts | Search, bookmark, All, Clean, Bold, Script, Serif, Fun | Names in their own letters, 4 in a row | have | Same kinds, 82 fonts; Indian ones first when the words need them |
| Fonts | Import (first tile) | A font file joins the project | have | First line of Fonts |
| Styles, top row | None, then 22 ready looks | Colour with outline, plate or shadow | have | Same row, 22 of our own mixes |
| Styles > Text | Eyedropper, 53 colours, own mix |  | have | None, own colour, eyedropper where the browser has one, 30 colours |
| Styles > Text | Size 20 to 200 (60) |  | have | Styles > Text > Size 16 to 400 |
| Styles > Text | Opacity 0 to 100 (100) |  | have | Same |
| Styles > Stroke | None, colour, Thickness 0 to 100 (33 when switched on) |  | have | Same, and a second stroke |
| Styles > Glow | Off or on, colour, Intensity 0 to 100 (60), Range 0 to 100 (50) | Light round the letters | have | Same |
| Styles > Background | None, colour, Opacity 0 to 100 (100) |  | have | Same |
| Styles > Background | Round 0 to 100 (27) |  | have | Round corners |
| Styles > Background | Width 0 to 100 (31), Height 0 to 100 (30) | Air round the words | have | Same |
| Styles > Shadow | None, colour, Opacity (80) |  | have | Same |
| Styles > Shadow | Blur (20), Distance (20), each 0 to 100; Angle -180 to 180 (45) |  | have | Same, and a solid 3D side |
| Styles > Curve | Off or on, Intensity -100 to 100 (50) | Words on an arc | have | Same; Kannada syllables stay whole, Hindi and Arabic bend along their line |
| Styles > Spacing | Left, middle, right |  | have | Same |
| Styles > Spacing | Same three, top to bottom | Letters under each other | have | One way: letters under each other |
| Styles > Spacing | Character -10 to 50 (0), Line 0.6 to 3.0 (1.2) |  | have | Same |
| Styles > Bold italic | B, I | Bold starts on | have | Same, with Weight |
| Styles > Bold italic | U | Underline | have | Same |
| Styles > Case | TT | All capitals | have | AA |
| Styles > Case | tt, Tt | Small letters, first letters large | have | aa, Aa |
| Effects (word art) | Search, bookmark, Trending, Glow, Outline, Gradient, Comic; None | Fill or gradient, outline, second outer line, glow, shadow at once | have (30 Dec) | Build the tab; needs glow and a second outline first |
| Animations | Search, bookmark, In, Out, Loop | In and Out 0.5 s; Loop has Speed 0.2 to 3 s a round (1) | have | Same, and Fine-tune by letter, word, line |
| Animations > Loop | Speed | Length of one round | have | 0.25x to 3x |
| Bubbles | None, 16 plates of 7 shapes | Plate, its line and the word colour together | have | 11 shapes, 21 looks |

## Sticker

Bar there: Stickers, line, Split, Animations, Duplicate, Delete, Mirror, line, Multi-select, Basic, Layers, Tracking, Graphs.

Have 3, badly placed 2, missing 3.

| Where (tap path) | Option, order | What it sets | Epic Cut | Where it is now, or what to build |
|---|---|---|---|---|
| Bar | 1 Stickers | Another one without going back | have (30 Dec) | Build: first button, set apart |
| Bar | Split, Animations, Duplicate, Delete, Multi-select, Layers, Tracking |  | have | Same; Follow = Tracking |
| Bar | Mirror | Flips it | have (30 Dec) | In Transform |
| Bar | Basic | Position, Zoom, Rotate | have (30 Dec) | Transform |
| Sheet | Search | Over all shelves | have | Find a sticker |
| Sheet | 1 Own photo | A picture from the phone as a sticker | have (30 Dec) | Overlay does it; build the sign in the first place |
| Sheet | 2 Bookmark | Kept by holding one | have (30 Dec) | Build |
| Sheet | 3 Shapes, Labels, Doodles, Smileys, Hands, Love, Party, Nature, Food, Travel, Things | See the list | have | Shapes, Faces, Hands and people, Hearts and sparks, Places, Nature, Food, Things, Signs. Labels are missing, see the list |

## Shape and drawing

There shapes live among the stickers; drawing is Text > Draw.

Have 2, badly placed 0, missing 8.

| Where (tap path) | Option, order | What it sets | Epic Cut | Where it is now, or what to build |
|---|---|---|---|---|
| Stickers > Shapes | Rectangle, circle, triangle, line, arrow, star, heart, hexagon, diamond | Real shapes whose colours can be changed | have (30 Dec) | All but diamond. Build it |
| Shape bar > Style > Fill | None, colours, eyedropper | Not for line and arrow | have | Opacity > Colour. No "none" |
| Style > Outline | None, colour, Thickness 0 to 100 (15 when switched on) |  | have (30 Dec) | Build: fill none plus outline |
| Shape bar | The rest is the text bar | Text to speech, Effects, Auto split are grey | have | Sticker bar |
| Draw > Basic | Pen, Marker, Glow, Outline, Dashed, Dotted, Chalk, Arrow | Line by finger | missing | Build. Our drawn lines (d-loop and others) already know how to be drawn point by point |
| Draw > Pattern | Hearts, Stars, Bubbles, Rainbow | Little pictures along the line | missing | Build |
| Draw | Colours, own mix | Starts white | missing | With Draw |
| Draw | Size 3 to 40 (12), Opacity 10 to 100 (100) |  | missing | With Draw |
| Draw | Pen or Eraser, Undo last line |  | missing | With Draw |
| Draw | Tick | The whole drawing becomes one layer | missing | With Draw; let it draw itself as an In animation |

## Sound

Bar there: Record, line, Split, Volume, Duplicate, Delete, Replace, Beats, Speed, Fade, Isolate voice, Audio effects, Enhance voice, Reduce noise, Transcript.

Built on 28 December: all but Isolate voice, Transcript and Record in this bar (Record is in Audio). Delete stays third in our bar, as everywhere in it.

| Where (tap path) | Option, order | What it sets | Epic Cut | Where it is now, or what to build |
|---|---|---|---|---|
| Bar | 1 Record |  | badly placed | Root > Audio > Record |
| Bar | 2 Split, 4 Duplicate, 5 Delete |  | have | Same |
| Bar > Volume | 3 0 to 1000 (100) |  | have | Same; half of the slider is 0 to 100. Loud peaks are held, not cut |
| Bar | 6 Replace | Other sound, same place and length | have | Replace opens Audio; what is chosen there takes the place |
| Bar > Beats | 7 As for a video |  | have | Beats, own button, also in Volume |
| Bar > Speed | 8 Ruler 0.1x to 16x, pitch switch |  | have | Speed, also with curves |
| Bar > Fade | 9 Fade in, Fade out | 0 to half the clip, at most 10 s, start 0 | have | Fade, own button, also in Volume |
| Bar > Isolate voice | 10 Switch |  | have (31 Dec) | Isolate voice: Original, Voice only, Background only |
| Bar > Audio effects | 11 | As for a video | have | Audio effects, 49 sounds |
| Bar | 12 Enhance voice, 13 Reduce noise | On or off | have | Both with a strength; also Loudness |
| Bar | 14 Transcript |  | have (30 Dec) | Build |

## Effect layer

Bar there: Adjust, Replace, Duplicate, Object, Delete, Layer. No Split.

Have 5, badly placed 0, missing 1.

| Where (tap path) | Option, order | What it sets | Epic Cut | Where it is now, or what to build |
|---|---|---|---|---|
| Bar > Adjust | 1 Up to four sliders of the effect, Reset | Names, ranges and starts come with each effect | have | Effect: Strength, Speed, Size, colours |
| Bar > Replace | 2 The effects wall | Other effect, same length | have | Effect opens the wall |
| Bar | 3 Duplicate, 5 Delete |  | have | Same |
| Bar > Object | 4 All videos, Main video | Also on overlays, or only on the main track; the row says which | have (30 Dec) | Over everything, Main video, This clip, for effects, filters and Adjust layers; the row says Main video |
| Bar > Layer | 6 To back, Backward, Forward, To front | Among effects of its kind | have | Layer |
| New layer | Length | Starts at the playhead | have | 3 s |

## Filter or adjust layer

Bar there: Adjust, Duplicate, Split, Layer, Delete.

Have 5, badly placed 0, missing 1.

| Where (tap path) | Option, order | What it sets | Epic Cut | Where it is now, or what to build |
|---|---|---|---|---|
| Bar > Adjust (filter) | 1 The filter wall with Intensity | 0 to 100 (100) | have | Filter, Strength |
| Bar > Adjust (adjust layer) | 1 The Adjust page | All sliders as for a clip | have | Adjust |
| Bar | 2 Duplicate, 3 Split, 5 Delete |  | have | Same |
| Bar > Layer | 4 |  | have | Layer |
| Root > Filters | With nothing chosen | Makes a filter row of its own at the playhead | have (30 Dec) | Ours puts the filter on the clip in the picture. A filter row can only be made through Adjust > layer > Filter. Build |
| Root > Adjust | First slider moved makes the row |  | have | Adjust > Add adjustment layer, eight starts |

## Transition

Opens from the square on a cut. Tall sheet while choosing, sinks once one is chosen so the picture shows.

Have 5, badly placed 1, missing 0.

| Where (tap path) | Option, order | What it sets | Epic Cut | Where it is now, or what to build |
|---|---|---|---|---|
| Sheet | Search |  | have | Search transitions |
| Sheet | Bookmark, All, Basic, Dissolve, Slide, Wipe, Zoom, Spin, Light, Glitch |  | have | Bookmark, Recent and our own shelves |
| Sheet | None, tiles moving with the two real clips |  | have | Moving tiles with our own pictures |
| Sheet | Hold a tile | Favourite | have | Bookmark in the settings line |
| Sheet | Duration | 0.1 s to half the shorter clip, at most 3 s, start 0.5 | have | Length 0.1 to 3 s, start 0.6 |
| Sheet | Apply to all | Every cut | have (30 Dec) | Behind "More settings". Put it in the first line as Apply to all |

## Captions

Group: Enter captions, Auto Captions, Caption templates, Auto lyrics, Import captions, Export captions.

Have 10, badly placed 1, missing 4.

| Where (tap path) | Option, order | What it sets | Epic Cut | Where it is now, or what to build |
|---|---|---|---|---|
| Auto captions | 1 Generate from: All sound | Fixed | have | Selected clip, Main track, Everything |
| Auto captions | 2 Spoken language: Auto detect (fast), Auto detect, English | Each a download | have | Kannada and other Indian languages, English; no download words |
| Auto captions | 3 Style | 8 looks, start Default | have (30 Dec) | Style comes after making. Show the row before Generate too |
| Auto captions | 4 Replace current captions (on) | Only when there are some | have | Same |
| Auto captions | 5 Generate, progress inside the button, cross stops |  | have | Generate captions, one bar |
| Auto lyrics | Same sheet | Voice parted from the music first | not built (31 Dec) | See above: no gain |
| Enter captions | Script page, "Try an example", up to 4000 letters | One caption a line, from the playhead | have (30 Dec) | Captions > Enter captions: a full page, one caption a line, up to 4000 letters, Try an example |
| Enter captions | Voiceover (on), voice | Reads the script; captions follow the voice | have (31 Dec) | Text to speech, two voices, with the words as captions |
| Caption templates | 8 looks | Dresses every caption | have | Captions > Style, 11 looks |
| Import captions | File: .srt, .vtt |  | have | Make > Subtitle file > Open a file |
| Export captions | .srt |  | have | Lines > Save as SRT, VTT, TXT |
| Caption bar | 1 Split, 2 Style, 4 Duplicate, 5 Delete, 7 Basic, 8 Layers |  | have | Text bar |
| Caption bar > Style | Text sheet with "Apply to all captions" (on) | Also for templates, fonts, bubbles | have | Same |
| Caption bar > Edit captions | 3 All lines with time and play; Select, Delete (n) | One undo step | have | Same button; opens Captions |
| Caption bar | 6 Text to speech |  | have (31 Dec) | One caption, or all of them, each in time for the next |

## Export

Drops down from the size button; Export beside it starts at once.

Have 9, badly placed 0, missing 1.

| Where (tap path) | Option, order | What it sets | Epic Cut | Where it is now, or what to build |
|---|---|---|---|---|
| Tabs | Video, GIF, and Photo in a photo project |  | have | Video, Sound only, This frame (under More settings) |
| Video | 1 Resolution | 480p, 720p, 1080p, 2k, 4k; starts at the project's own size | have | 480P to 4K, starts at 1080P |
| Video | 2 Frame rate | 24, 25, 30, 50, 60; start 30 | have | Same |
| Video | 3 Bitrate (Mbps) | 5 to 100, anything between; suggested value sticks | have | Steps, recommended one named |
| Video | Estimated file size |  | have | Same |
| GIF | Resolution 240, 320, 480 (p); Frame rate 8, 10, 15 | Looping picture without sound | have (30 Dec) | Build |
| Photo | Resolution | The picture at the playhead | have | This frame, a PNG |
| While it works | Percent on the picture, cancel; app may be left |  | have | Percent, time left, Stop |
| Ready | Share, Open, Done, New project |  | have | Save, Share, Export again |
| Failed | Try again |  | have | Says why; settings stay |

## Cover

Opens from the Cover tile left of the clips, or Home > Cover maker.

Have 0, badly placed 0, missing 3.

| Where (tap path) | Option, order | What it sets | Epic Cut | Where it is now, or what to build |
|---|---|---|---|---|
| Tab 1 Video frame | Slider through the video, time | Chooses the picture | have (30 Dec) | Our cover is taken by itself. Build the page |
| Tab 2 Add from album |  | Picks a photo, cut to the video's shape; Choose another picture | have (30 Dec) | Build |
| Top | Close, Reset, Save | Used on Home only; it is not put into the exported video | have (30 Dec) | Build, and offer to save it as a picture for Instagram and YouTube |

## Tool search

The magnifying glass in the editor's top bar.

Have 4, badly placed 0, missing 0.

| Where (tap path) | Option, order | What it sets | Epic Cut | Where it is now, or what to build |
|---|---|---|---|---|
| Field | "Describe what you want to do", Done | Finds tools of the chosen clip, the root bar, all groups, and up to 8 effects by name | have (30 Dec) | Search: one field for tools, effects, filters, transitions, light, voices, stickers, sounds and music; two words and more also go to Type to edit |
| Empty > Recommended | Flip video horizontally, Add auto captions, Reduce video noise | One tap does it | have (31 Dec) | Search > Recommended: Captions, Reduce noise, Remove BG, Speed |
| Empty > Trending | 4 effects, 4 sounds (Whoosh, Pop, Ding, Boom), More | Adds at the playhead | have (31 Dec) | Search > Trending: four effects of the Trending shelf, Whoosh, Pop, Ding, Boom |
| Results | Tools in rows of four, then Effects with pictures |  | have (30 Dec) | One list, tools first |

# Part 2: the lists

The last column gives our id that looks or does the same, or the nearest one, or MISSING.

### Clip animations: In (30)

Kinds there: Basic, Slide, Spin, Bounce, Shake. Ours: `ANIM_IN`. All start at 0.5 s. Missing: 0 of 30 (built 28 December).

| Name | In plain words | Ours |
|---|---|---|
| Fade in | comes up from clear | fade |
| Zoom in | grows from about half size while fading in | softgrow |
| Zoom out | starts half as large again and settles | shrink |
| Rise | comes up from below, fading in | up |
| Pop | springs out of nothing, a little too large first | pop |
| Slide right | enters from the left edge | right |
| Slide left | enters from the right edge | left |
| Slide up | enters from the bottom | frombottom |
| Slide down | enters from the top | fromtop |
| Swipe in | enters from the left with a slight tilt | swipe |
| Rotate | a quarter turn while fading in | rotate |
| Spin in | one full turn while growing | spin |
| Twist | small turn while shrinking to size | spinzoom |
| Bounce in | grows and wobbles in size | elastic |
| Drop | falls from the top and settles | bounce |
| Spring | shoots in from the left and overshoots | spring |
| Shake in | side to side shake that dies out | shakein |
| Rock in | rocks left and right until still | swing |
| Fade up | small lift with a fade | nudgeU |
| Grow | a little growth with a fade | softgrow |
| Shrink in | a little shrink with a fade | shrink |
| Float in | drifts up, a touch too far, and back | nudgeU |
| Glide | slides in from nearby, fading | nudgeR |
| Slide in corner | enters from the lower left | cornerBL |
| Zoom spin | turns and shrinks into place | spinzoom |
| Tumble | two turns out of nothing | spin |
| Swing in | swings like a door sign, then rests | pendulum |
| Elastic | strong rubbery growth | elastic |
| Pop up | jumps up from below while growing | popup |
| Wiggle in | small quick turns while growing | wigglein |

### Clip animations: Out (30)

Each is an In played backwards; ours do the same with the same ids, so nothing is missing.

| Name | In plain words | Ours |
|---|---|---|
| Fade out, Zoom in, Zoom out, Sink, Pop out | clears away; grows away; shrinks away; sinks below; pops to nothing | fade, shrink, softgrow, up, pop |
| Slide right, Slide left, Slide up, Slide down | leaves by that edge | left, right, fromtop, frombottom |
| Swipe out | leaves to the left with a tilt | swipe |
| Rotate | quarter turn while fading | rotate |
| Spin out, Twist out, Zoom spin out, Tumble out | turns away | spin, spinzoom, spinzoom, spin |
| Bounce out, Elastic out | wobbles in size to nothing | elastic |
| Fly up | dips, then leaves by the top | bounce |
| Spring out | winds up, leaves to the left | spring |
| Shake out | shake that grows while fading | shakein |
| Rock out, Swing out | rocks harder until gone | swing, pendulum |
| Fade down, Float out, Glide out | small move with a fade | nudgeU, nudgeU, nudgeR |
| Shrink, Grow out | small change of size with a fade | softgrow, shrink |
| Slide out corner | leaves by the lower left | cornerBL |
| Pop down | jumps, then drops away smaller | popup |
| Wiggle out | quick small turns while shrinking | wigglein |

### Clip animations: Combo (14) and Loop (15)

Combo is for clips, plays once over the whole clip and replaces In and Out. Loop is for texts and stickers and repeats at its Speed. Ours: `ANIM_LOOP`, for everything, together with In and Out, no speed; Combo is a tab of its own since 28 December. Missing: 0 of 16.

| Name | In plain words | Ours |
|---|---|---|
| Drift (Combo only) | slow zoom in | drift |
| Float | slowly up and down | float |
| Pulse | two soft swells | pulse |
| Heartbeat | quick beats in size | heart |
| Swing | turns left and right | sway |
| Wobble | turns and swells a little | wiggle |
| Bounce | small hops | hop |
| Shake | fine shake sideways | shake |
| Spin | one full turn | turn |
| Sway | slides a little left and right | sail |
| Tilt | leans a little left and right | sway |
| Orbit | goes round in a small circle | orbit |
| Zoom pulse | one slow swell and back | c-pulse |
| Jump | two jumps with a rest between | hop |
| Blink (Loop only) | dims and comes back | blink |
| Breathe (Loop only) | shrinks and dims, then back | breathe |

### Text animations

A text has all of the above, plus two under Words. Ours has far more: 46 in-moves and 18 loops in pieces, by letter, word, line or block (`PIECE_IN`, `PIECE_LOOP`), and 10 plus 6 older ones. Missing: 0 of 2.

| Name | In plain words | Ours |
|---|---|---|
| Typewriter | words come one after another over most of the clip | type (by letter), words (by word) |
| Karaoke | words light up one after another | karaoke, sing |

### Caption animations

There is no Animations button on a caption; its text sheet has the tab, for that one caption. So: the In, Out and Loop lists, Typewriter and Karaoke. Missing: 0 of 3.

| Name | In plain words | Ours |
|---|---|---|
| Karaoke on captions | needs setting for each caption | c-karaoke, c-kannada (all captions, real word times) |
| Word by word | through Typewriter | c-words, c-typed |
| One word pops | not there | c-pop |

### Text templates (47 and Default)

Built on 28 December 2026 in `core/textlooks.ts` (`TEXT_TEMPLATES`), as our own looks for the same uses, not one for one. The table shows how it was before.

Shown four in a row; the sample word goes in when the text is empty. "Kinds" in brackets. Ours: `TEXT_PRESETS`. The same id twice means we have one of that build, not each colour and font. Missing: 23 of 48.

| Name | In plain words | Ours |
|---|---|---|
| Default | plain white, bold | plain |
| BIG NEWS (Bold) | tall white capitals, black outline | thumbnail |
| Weekend (Script) | round yellow handwriting with shadow | MISSING |
| SALE (Labels, Bold) | tall white capitals on a pink-red plate | alert |
| Day One (Classic) | slanted white serif with shadow | editorial |
| WOW! (Fun, Bold) | yellow comic letters, black outline | comic |
| Road trip (Fun) | white felt pen with shadow | chalk |
| Cheers (Script) | pink script, white outline | bubble |
| LIVE (Labels) | heavy white on a red plate | alert |
| TOP 5 (Bold) | heavy cyan, black outline | MISSING |
| Sunday (Script) | white brush script with shadow | MISSING |
| Oh no! (Fun) | fat red letters, white outline | sticker |
| Ready? (Labels) | black on a yellow plate | highlighter |
| vibes (Fun, Script) | scribbled lilac letters | MISSING |
| Chapter 1 (Classic, Labels) | white display serif on black | caption |
| THE END (Classic, Bold) | white capitals with shadow | MISSING |
| Level up (Fun) | green pixel letters, black outline | MISSING |
| New post (Labels) | heavy white on a violet plate | price |
| Thank you (Script) | white script, pink outline | MISSING |
| SUMMER (Bold) | tall yellow capitals with shadow | MISSING |
| Coming soon (Labels, Classic) | white on a dark grey plate | caption |
| GAME OVER (Fun) | red pixel letters, black outline | MISSING |
| hello (Script) | light blue brush script | MISSING |
| Episode 2 (Classic, Labels) | slanted white serif on navy | MISSING |
| FOLLOW (Labels, Bold) | heavy white on red | alert |
| BREAKING (Labels, Bold) | white stencil letters on red | alert |
| Pro tip (Labels) | dark on a lime plate | highlighter |
| Fun fact (Labels, Fun) | round white on blue | price |
| STEP 1 (Bold) | heavy white, black outline | thumbnail (near) |
| Mission (Bold) | amber with shadow | MISSING |
| Spooky (Fun) | dripping orange, black outline | MISSING |
| Sweet (Fun, Script) | curly pink, white outline | bubble |
| Plot twist (Fun) | crooked white letters with shadow | MISSING |
| NIGHT OUT (Fun, Classic) | hair-thin white capitals | wide |
| Kawaii (Fun) | white playful letters on pink | MISSING |
| Travel diary (Script) | thin white handwriting | MISSING |
| RETRO (Classic) | yellow fifties letters, orange outline | MISSING |
| WORKOUT (Bold, Labels) | white blackletter-like on near black | MISSING |
| Happy birthday (Script, Fun) | yellow script, pink outline | MISSING |
| Before (Labels) | heavy white on grey | caption |
| After (Labels) | heavy black on white | label |
| OMG (Fun, Bold) | white comic letters, purple outline | MISSING |
| Highlights (Bold) | tall green letters with shadow | MISSING |
| Subscribe (Labels) | heavy white on red | alert |
| Recipe (Classic) | slanted cream serif with shadow | editorial |
| Unboxing (Bold) | white, blue outline | MISSING |
| today (Script, Fun) | yellow felt pen with shadow | marker |
| Q&A (Classic, Labels) | white display serif on purple | MISSING |

### Word art, the Effects tab (26)

Built: `WORD_ART`, 37 looks. The table shows how it was before.

Kinds: Trending (all), Glow, Outline, Gradient, Comic. "Two lines" means a second, wider outline. We have no glow and no second outline, so most cannot be made yet. Missing: 20 of 26.

| Name | In plain words | Ours |
|---|---|---|
| Outline (Outline) | white, black line | c-clean |
| Neon Blue, Neon Green (Glow) | white with a blue or green glow | MISSING |
| Neon Pink (Glow) | white with a pink glow | neon |
| Halo (Glow) | white, grey line, white glow | MISSING |
| Double (Outline) | white, two lines: black and yellow | MISSING |
| Fire (Gradient) | yellow to orange-red, brown line, orange glow | MISSING |
| Gold (Gradient) | pale to deep gold, brown line, shadow | wedding |
| Ice (Gradient) | white to light blue, blue line, cold glow | MISSING |
| Candy (Outline) | pink, two lines: white and hot pink | MISSING |
| Sunset (Gradient) | orange to pink, white line | sunset |
| Ocean (Gradient) | light to deep blue, white line | sea |
| Comic (Comic) | yellow, black and white line, shadow | comic |
| Retro (Comic) | sand yellow, coral line, navy shadow | MISSING |
| Pop (Comic) | red, white and black line | MISSING |
| Violet, Mint (Glow) | lilac or white with a violet or mint line and glow | MISSING |
| Drop Shadow (Outline) | white with a black shadow set off | MISSING |
| Ink (Outline) | black, white and black line | MISSING |
| Lime (Gradient) | yellow to green, dark green line | MISSING |
| Prism (Gradient) | pink to light blue, white line | MISSING |
| Chrome (Gradient) | white to grey, dark line, shadow | MISSING |
| Lava, Night (Glow) | amber to red with a red glow; white with navy line and blue glow | MISSING |
| Bubblegum, Toxic (Comic) | white with pink and white lines; lime with black line and green glow | MISSING |

### Text styles, the row on top of Styles (22 and None)

Built: `TEXT_STYLES`. The table shows how it was before.

Small "Aa" tiles. Ours in brackets come from captions only. Missing: 11 of 22.

| Name | In plain words | Ours |
|---|---|---|
| White with shadow | as the name says | MISSING |
| White, black outline | as the name says | c-clean (captions) |
| Black, white outline | as the name says | MISSING |
| Yellow, black outline | as the name says | c-yellow (captions) |
| Red, white outline | as the name says | sticker |
| Blue, black outline | as the name says | MISSING |
| White on black; black on white | as the name says | caption, label |
| White on pink-red | as the name says | alert |
| Black on yellow | as the name says | highlighter |
| White on indigo; white on blue; pink-red on white; yellow on black | as the name says | MISSING |
| White on green | as the name says | price |
| Yellow, pink-red outline | as the name says | kannada |
| Cyan, navy outline | as the name says | wobble |
| White, pink outline | as the name says | MISSING |
| Lime, black outline | as the name says | MISSING |
| Pink, white outline | as the name says | bubble |
| Orange with shadow; sky blue with shadow | as the name says | MISSING |

### Text bubbles (16 in 7 shapes)

Built: `BUBBLES`, 21 looks of 11 shapes (`engine/plates.ts`). The table shows how it was before.

Plate grows with the words. We only have the shapes `bubble`, `burst`, `pill` as stickers, which do not grow with a text. Missing: 16 of 16.

| Name | In plain words | Ours |
|---|---|---|
| speech | rounded box with a tail; white with black line, black with white line, green | MISSING |
| oval | egg shape with a tail; white with line, pink, plain white | MISSING |
| thought | oval with two small circles; white, light blue | MISSING |
| cloud | puffy edge; white, slate | MISSING |
| burst | spiky star; yellow, coral red | MISSING |
| banner | ribbon with notched ends; red, amber | MISSING |
| tag | price tag with a point left; black, cream | MISSING |

### Fonts by kind (30)

All built, with Satisfy and Creepster on top (docs/fonts.md). The table shows how it was before.

Licence file as named in their list. All but a few are Google Fonts, so take them from Fontsource, as we do now, and read the licence there. Ours: `FONTS` (60). Missing: 20 of 30.

| Name | Licence file | Ours |
|---|---|---|
| Clean: Inter | LICENSE-Inter.txt | MISSING (Geist is near) |
| Clean: Montserrat | LICENSE-Montserrat.txt | Montserrat |
| Clean: Hanken Grotesk | LICENSE-HankenGrotesk.txt | Hanken Grotesk |
| Clean: Space Grotesk | LICENSE-SpaceGrotesk.txt | MISSING |
| Clean: Kosugi Maru | LICENSE-KosugiMaru.txt | MISSING |
| Bold: Anton | LICENSE-Anton.txt | Anton |
| Bold: Bebas Neue | LICENSE-BebasNeue.txt | Bebas Neue |
| Bold: Archivo Black | LICENSE-ArchivoBlack.txt | Archivo Black |
| Bold: Staatliches | LICENSE-Staatliches.txt | MISSING |
| Bold: Secular One | LICENSE-SecularOne.txt | MISSING |
| Bold: Hammersmith One | LICENSE-HammersmithOne.txt | MISSING |
| Bold: Londrina Solid | LICENSE-LondrinaSolid.txt | MISSING |
| Bold: Black Ops One | LICENSE-BlackOpsOne.txt | MISSING |
| Bold: Germania One | LICENSE-GermaniaOne.txt | MISSING |
| Script: Lobster | LICENSE-Lobster.txt | MISSING |
| Script: Pacifico | LICENSE-Pacifico.txt | Pacifico |
| Script: Caveat Brush | LICENSE-CaveatBrush.txt | MISSING (Caveat is near) |
| Script: Shadows Into Light Two | LICENSE-ShadowsIntoLightTwo.txt | MISSING |
| Script: Permanent Marker | LICENSE-PermanentMarker.txt | Permanent Marker |
| Serif: Abril Fatface | LICENSE-AbrilFatface.txt | MISSING (Bodoni Moda is near) |
| Serif: DM Serif Display | LICENSE-DMSerifDisplay.txt | DM Serif Display |
| Serif: Atomic Age | LICENSE-AtomicAge.txt | MISSING |
| Fun: Bangers | LICENSE-Bangers.txt | Bangers |
| Fun: Pixelify Sans | LICENSE-PixelifySans.txt | Pixelify Sans |
| Fun: Rubik Scribble | LICENSE-RubikScribble.txt | MISSING |
| Fun: Emilys Candy | LICENSE-EmilysCandy.txt | MISSING |
| Fun: Frijole | LICENSE-Frijole.txt | MISSING |
| Fun: Mystery Quest | LICENSE-MysteryQuest.txt | MISSING |
| Fun: Bungee Hairline | LICENSE-BungeeHairline.txt | MISSING (Bungee is near) |
| Fun: Zen Tokyo Zoo | LICENSE-ZenTokyoZoo.txt | MISSING |

### Stickers by kind (195)

Emoji there are the phone's own. Ours: 336 emoji in 8 groups and 31 shapes (`STICKERS`, `SHAPES`). Missing: 46 of 195.

| Name | In plain words | Ours |
|---|---|---|
| Shapes: rectangle, circle, triangle, line, arrow, star, heart, hexagon | real shapes, colour can change | square, circle, triangle, line, straight, star, heart, hexagon |
| Shapes: diamond | rhombus | MISSING |
| Shapes: ring, right, down and up arrow, curved arrow, underline | hand-drawn marks | ring, straight (turn it for down and up), arrow, d-under |
| Shapes: tick, cross, star, heart, sparkle, burst, bubble | drawn marks in fixed colours | tick, cross, star, heart, spark, burst, bubble |
| Shapes: mosaic | grey blocks to hide something | MISSING as a sticker (Follow > Pixels hides for real) |
| Labels, burst plates: NEW, WOW, OMG, YES!, NO! | word on a spiky star | MISSING |
| Labels, slanted tags: SALE, FREE, BEFORE, AFTER | price tag | MISSING |
| Labels, pills: LIVE, HOT, SUBSCRIBE, LIKE, FOLLOW | rounded button | MISSING |
| Labels, ribbons: TOP 10, TRENDING, THE END | notched ribbon | MISSING |
| Labels, circles: LOL, VIBES, DAY 1 | round badge | MISSING |
| Doodles: squiggle, lightning, rays, scribble | coloured pen marks | d-wave, bolt, rays, scribble |
| Doodles: spiral, zigzag, crown, cloud, music notes, exclamation, question, dots, flower, hearts, swoosh, sun | coloured pen marks | MISSING |
| Smileys (24) | faces | faces; missing: touched tears face |
| Hands (16) | hands | hands; missing: heart hands |
| Love (16) | hearts, fire, sparkles | hearts |
| Party (16) | cake, music, camera, trophy | hearts, things; missing: disco ball |
| Nature (16) | weather, flowers, animals | nature, hearts; missing: unicorn |
| Food (16) | food and drinks | food; missing: sushi, avocado, bubble tea, cocktail, cheers |
| Travel (16) | vehicles, places | travel; missing: backpack, train, sunrise |
| Things (16) | objects, marks | things, signs |

### Sound effects by kind (56)

All made in code there, as ours are. Ours: `SOUNDS` (82), in the kinds Whoosh, Pops, Bells, Booms, Risers, Game, Cartoon, Scary, Tech, Party, Real life and Nature. Missing: none.

| Name | In plain words | Ours |
|---|---|---|
| Swooshes: Whoosh, Whip, Swish, Riser, Fall, Wind | air moving past; rising; dropping | whoosh, fastwhoosh, swipe, riser, downer, wind |
| Swooshes: Swoosh down | air falling in pitch | swooshdown |
| Pops: Pop, Bubble, Click, Tick tock, Snap, Typewriter | small taps | pop, bubbles, click, clock, snap, typewriter |
| Pops: Water drop | one drip | drop |
| Bells: Ding, Notify, Sparkle, Success | short bells | ding, notify, sparkle, success |
| Bells: Chime | three rising bells | chime |
| Bells: Beep | plain tone, for covering words | beep |
| Bells: Doorbell | two notes | doorbell |
| Booms: Boom, Heartbeat, Shutter, Drum roll, Thud, Impact | low hits | boom, heartbeat, camera, drumroll, slam, braam |
| Game: Laser, Coin, Error, Glitch, Power up | old games | laser, coin, wrong, glitch, powerup |
| Game: Jump | short rising tone | jump |
| Cartoon: Boing, Slide whistle | spring; whistle up and down | boing, slip |
| Cartoon: Zap | electric crack | zap |
| Cartoon: Honk | two-tone horn | honk |
| Cartoon: Bonk | wooden knock on the head | bonk |
| Cartoon: Squeak | rubber toy | squeak |
| Cartoon: Cork pop | bottle opened | cork |
| Transitions: Tape stop | music slowing to a halt | tapestop |
| Transitions: Rewind | tape running back | rewind |
| Transitions: Camera flash | whine, then flash | flash |
| Transitions: Reverse swoosh | air sucked back in | revswoosh |
| Nature: Rain, Birds, Crickets, Thunder | outdoors | rain, birds, crickets, thunder |
| Scary: Drone | low humming dread | tension |
| Scary: Stinger | sudden clashing chord | stinger |
| Scary: Creak | old door | creak |
| Scary: Ghost | wavering howl | ghost |
| Tech: Keyboard | typing | typing |
| Tech: Phone buzz | vibration, twice | buzz |
| Tech: Scan | two rising beeps | scan |
| Tech: Shutdown | four falling notes | shutdown |

### Voice effects, Audio effects (46)

Names from their package list; what each does is read from its name. Which of the two tabs each stands in was not looked up. Ours: `VOICES` in core/voices.ts (49, with Giant, Android and Bathroom besides), each with a strength, 17 with a second slider. How each is made: engine/voices.ts. Missing: none.

| Name | In plain words | Ours |
|---|---|---|
| Deep, Chipmunk, Echo, Robot, Radio | lower; much higher; repeats; metal; thin band | deep, high, echo, robot, radio |
| Kid, Monster, Alien, Ghost, Whisper, Sweet | characters | the same names |
| Telephone, Megaphone, Walkie-talkie, Broadcast, Lofi, Vinyl, Gramophone | old or small speakers | the same names |
| Room, Hall, Cathedral, Stadium, Concert, Cave, Tunnel, Plate, Mic echo, Air, Dream | rooms and echoes | the same names |
| Muffled, Underwater, Warm, Bright, Crisp, Bass, Sub boost, Treble | dark or bright tone | the same names |
| Chorus, Flanger, Phaser, Tremolo, Vibrato, Orbit | moving sounds; Orbit goes round the head | the same names |
| Distorted, Arcade, Pitch | broken; game machine; free pitch | the same names |

### Body effects (10 and None)

There: one tap, no settings, the model finds the person first. Ours: 45 and more on a person, with strength, colours, size. Missing: 4 of 10.

| Name | In plain words | Ours |
|---|---|---|
| Blur background | sharp person, soft background | Cutout > Behind it > Blur the background; facefocus |
| Colour pop | person in colour, the rest grey | greyworld |
| Spotlight | background darkened | facelight (near: a beam on the face) |
| Neon outline | coloured line round the person | livewire |
| Aura | soft light round the person | aura |
| Glow lines | several glowing lines round the person | pulselines |
| Dream | background soft and pale | MISSING |
| Trippy | background runs through colours | MISSING |
| Glitch | background torn in red and blue | MISSING |
| Comic | background drawn like a comic | MISSING |

### Masks (6 and None)

Missing: 0 of 6.

| Name | In plain words | Ours |
|---|---|---|
| Horizontal | one straight edge | linear (Split) |
| Mirror | a band between two edges | mirror (Band) |
| Circle | round or oval | circle |
| Rectangle | box, corners can be rounded | rect (Box), no rounding |
| Heart | heart | heart |
| Stars | five-pointed star | star |

### Graphs for keyframes (9 and Custom)

Custom: two handles on a square, may go past both ends. Ours: 17 shapes in `ease.ts`. Missing: 0 of 10.

| Name | In plain words | Ours |
|---|---|---|
| Linear | even | linear (Even) |
| Ease in | starts gently | in (Speed up) |
| Ease out | ends gently | out (Slow down) |
| Ease in-out | gentle at both ends | ease (Smooth) |
| Rush | rests, darts, rests | strong (Snappy) |
| Glide | quick start, long glide | outS (Soft landing) |
| Overshoot | goes too far, comes back | backOut (Overshoot) |
| Wind-up | pulls back first | backIn (Wind up) |
| Elastic | pulls back and goes too far | back (Swing over) |
| Custom | own curve | curve (Own curve) |

### Speed curves (7 and None)

Ours: `SPEED_CURVES`, 18 shapes. Careful: our ids `montage`, `hero`, `jumpcut`, `rampin`, `rampout` already exist under other names and with stronger shapes; the entry named here is the one whose shape is nearest. Keep one entry for each of the seven names. Missing: 1 of 7.

| Name | In plain words | Ours |
|---|---|---|
| Custom | flat line with five points to drag | MISSING (start from any shape instead) |
| Montage | quick, slow in the middle, quick | hold |
| Hero | normal, one very slow moment, normal | hold |
| Bullet | quick, long slow middle, quick | bullet |
| Jump cut | normal with one short dash | whoosh |
| Flash in | very quick start, then normal | dashstart |
| Flash out | normal, very quick end | dashend |

### Collage layouts (43)

Chosen by the number of pictures. Every one is missing here. Missing: 43 of 43.

| Name | In plain words | Ours |
|---|---|---|
| 1 picture (1) | full | MISSING |
| 2 pictures (6) | two rows; two columns; one of two thirds at the left, top, right or bottom | MISSING |
| 3 pictures (6) | three rows; three columns; one half at the left, top, right or bottom with two beside it | MISSING |
| 4 pictures (7) | 2 by 2; four columns; four rows; one large left; one large top; 1 over 3; 3 over 1 | MISSING |
| 5 pictures (6) | 2 over 3; 3 over 2; the same two as columns; 1 over 4; one half on top with four below | MISSING |
| 6 pictures (5) | 3 over 3; three rows of 2; 1, 2, 3 in rows; one half on top with five below; 1, 2, 3 in columns | MISSING |
| 7 pictures (5) | 3 over 4; 4 over 3; 2, 3, 2 in rows; 3 beside 4; 2, 3, 2 in columns | MISSING |
| 8 pictures (4) | 4 over 4; four rows of 2; 3, 2, 3 in rows; 3, 2, 3 in columns | MISSING |
| 9 pictures (3) | 3 by 3; 4, 1, 4 in rows; 4, 1, 4 in columns | MISSING |

### Caption templates (8)

Ours: `CAP_STYLES`, 11. Missing: 2 of 8.

| Name | In plain words | Ours |
|---|---|---|
| Default | white, bold | c-film (near) |
| Outline | white, black outline | c-clean |
| Yellow | heavy yellow, black outline | c-yellow |
| Boxed | white on black | c-bar |
| Pink | white on pink-red | MISSING |
| Bold | tall white capitals font with shadow | c-loud |
| Clean | black on white | c-paper |
| Soft | white with a soft shadow | MISSING |

### Relight (15 and None)

Two lights from opposite sides, tinting the picture; most Facial ones, and Club, add a light on the middle. The sides are as their small sample shows them. Some do not fit the name (Soft light and Overcast come from below, Candle from above), so up and down look swapped there. Choose ours by the name. Slider: strength 0 to 100, own start for each. All missing. Missing: 15 of 15.

| Name | In plain words | Ours |
|---|---|---|
| Facial: Warm glow (55) | peach light from the lower left, cool shade | MISSING |
| Facial: Soft light (40) | soft white, grey shade | MISSING |
| Facial: Window (65) | cool white from the left, dark far side | MISSING |
| Facial: Morning sun (60) | yellow light from the lower right | MISSING |
| Facial: Studio (50) | white key light, grey shade | MISSING |
| Ambient: Golden hour (60) | orange light from the right, brown shade | MISSING |
| Ambient: Blue hour (55) | pale blue with a deep blue shade | MISSING |
| Ambient: Candle (65) | orange from the upper left, almost black shade | MISSING |
| Ambient: Overcast (35) | flat grey-white, very soft | MISSING |
| Ambient: Moonlight (60) | cold blue, very dark shade | MISSING |
| Creative: Neon duo (70) | pink against blue | MISSING |
| Creative: Sunset duo (65) | orange against violet | MISSING |
| Creative: Teal and orange (60) | orange against teal | MISSING |
| Creative: Club (70) | red from above against mint | MISSING |
| Creative: Lime and violet (65) | lime against violet | MISSING |

Also shipped there but not in the font picker: Google Sans Code (LICENSE-GoogleSansCode.txt) and spare letters for Arabic, Bengali, Chinese and Japanese, Devanagari, Hebrew and Thai (LICENSE-NotoSans*.txt). They have no Kannada, Tamil, Telugu or Malayalam font. We do, so keep ours first in the list.

# Part 3: To build

Most needed first, inside each panel too. "(move)" means we have it and only its place changes; the rest is new.

### 1. Text sheet and text bar

1. Six tabs in this order: Templates, Fonts, Styles, Effects, Animations, Bubbles. Field on top with expand and tick.
2. Search, favourites and kinds for templates and fonts, Kannada fonts first.
3. Styles: a row of 22 ready looks; Glow (intensity, range); second outline; shadow blur, distance, angle; box opacity, width, height; Curve; underline; two more letter cases; spacing top to bottom; opacity (move).
4. Effects tab with the 26 word-art looks. Needs glow and the second outline first.
5. Bubbles: 7 shapes that grow with the words, 16 looks.
6. 23 text templates and 20 fonts.
7. Bar: Add text first; Basic (move out of Opacity); Lasting text; Auto split.
8. Loop speed, 0.2 to 3 s.
9. Text to speech, with Text to audio.

### 2. Clip bar

1. Buttons of their own for what is hidden now (move): Transform (Rotate, Mirror, Advanced), Beats, Audio effects, Motion blur, Graphs, Auto reframe, Camera tracking, Retouch.
2. Root bar: Edit first; Aspect ratio with five more shapes; Background as its own button, per clip, with four blurs and an eyedropper.
3. Animations: done 28 December.
4. Crop: Straighten, more shapes, time slider.
5. Close and favourites signs, a tool search on the phone, and corner signs on texts and stickers: delete, edit, duplicate.
6. Mask: round corners. Chroma key: feather, clean up edge. Remove BG: brush and eraser.
7. Relight, 15 looks.

### 3. Adjust, Retouch, Video quality

1. Auto adjust first in Adjust, with a strength (move from Templates > Do it for me).
2. Whites, Blacks, Brilliance, Clarity, Color correction.
3. Presets: save, name, use, delete.
4. Retouch: Smooth (move) and Brighten, on the face only.
5. Video quality: Auto enhance, Reduce image noise, Stabilize, Remove flickers. Optical flow and Super resolution later.
6. Upload sign for .cube looks beside the filter search (move).

### 4. Sound

1. Volume from 0 to 1000 with 100 in the middle (now 200).
2. Reduce noise, Enhance voice, Loudness adjustment on any clip.
3. Buttons for Fade, Beats, Audio effects, Record (move).
4. Audio effects: 41 more, first Telephone, Megaphone, Monster, Kid, Alien, Hall, Cave, Underwater, Vinyl, Lofi.
5. Replace for a sound; favourites; 21 more sound effects.
6. Text to audio with a small free voice; check Kannada first.
7. Isolate voice later: it needs a model.

### 5. Overlay, stickers, drawing

1. Overlay bar: Add overlay first; Blend as its own button with a picture for each mode; Linear burn and Exclusion.
2. Draw: Pen, Marker, Glow, Outline, Dashed, Dotted, Chalk, Arrow, four patterns, eraser, undo.
3. Sticker sheet: own photo first, favourites; Mirror and Basic (move).
4. 20 word labels, 12 doodles, diamond with outline-only shapes, 12 emoji.

### 6. Captions and transcript

1. "Apply to all captions" switch in the text sheet, on from the start.
2. Edit captions button in the caption's bar (move).
3. One page for a whole script, laid out at once.
4. Transcript: delete a line, and that part of the video goes.
5. Pink and Soft styles; style row before Generate.
6. Auto lyrics with voice parting later.

### 7. Cover, export, home, tool search

1. Cover: frame slider, photo from the album, reset, save as a picture.
2. Tool search: one field that finds tools, effects and sounds, and also takes a sentence.
3. Transition: Apply to all in the first line (move).
4. Home: AutoCut, Smart lighting, Frame capture, Record, Extract audio as tiles (move).
5. GIF export: 240, 320, 480; 8, 10, 15 frames.
6. Edit photo project, and Collage with 43 layouts.
7. Teleprompter while recording; a filter row from Filters.
8. Phone apps only: albums in the picker, own camera.

### Names to change

Shown name only; keep our ids so that old projects open.

| Ours now | CapCut's name |
|---|---|
| Format | Aspect ratio |
| Animate, Animation | Animations |
| Cutout | Remove BG |
| Green screen | Chroma key |
| Follow | Tracking |
| Detach audio | Extract audio |
| To overlay, To main | Overlay, Main track |
| Edit clip | Edit |
| Edit text | Style |
| Layer (order) | Layers |
| Volume > Voice | Audio effects |
| Change shape (Do it for me) | Auto reframe |
| Colour strength | Saturation |
| Warmth, Tint | Temp, Hue |
| Dark edges | Vignette |
| Single colours, Wheels | HSL, Color wheel |
| Keyframes > Movement | Graphs |
| Masks Split, Band, Box | Horizontal, Mirror, Rectangle |
| Movement Even, Speed up, Slow down, Smooth, Snappy, Soft landing, Wind up, Swing over | Linear, Ease in, Ease out, Ease in-out, Rush, Glide, Wind-up, Elastic |
| Speed Time stop, Quick start, Quick exit | Bullet, Flash in, Flash out; add Montage, Hero, Jump cut |

### Do not copy these

- Their blend panel is called Splice, with Filter for screen and Slide for multiply. CapCut users know Blend, Screen, Multiply.
- Fade is only on sound clips there. Ours also fades the sound of a video: keep it.
- Their cover is only shown in the project list and never goes into the finished file. Ours should be saved as a picture.
- Their body effects have no strength. Ours do: keep it.
