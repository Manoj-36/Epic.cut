# First screen, library and export settings

## First screen
`ui/home/Home.tsx` is one screen for everything (Home 1, chosen by the owner on 25 December): the line with the mark and the three dots, **New video** and **Match edit** large, eight small tiles, and every project below. Each tile opens a real tool: with a clip chosen first (`begin`), or its own window (Podcast, Templates). **All tools** repeats them and adds the rest and the shapes. From 700 px wide the same two parts stand side by side, and the tools stay while the list scrolls. The three dots hold Install, the order of the projects, Free up space, Open a backup, the sample, and About.

`Projects.tsx` is the list: picture, name, length and when, and a menu on each row. Scrolled past the tiles, the line above the list stays and brings a small plus. Search, holding a row (or right-click, or Select) to choose several: rename, copy, export, save a backup file, delete. A project whose clips have no copy any more says "2 clips missing" instead of the time, and shows a kept picture of one of them; with none, a plain sign. `Cover.tsx` cuts the square out of the lit part of a picture, so that a wide clip in a tall video does not become a thin strip. The kind of a project is `Project.from` (`template`, `copy` for Match edit, `podcast`); no screen shows it yet.

## Choosing clips
`ui/media/PickPage.tsx` and `pick.ts` (Picker 1): a wall of everything kept here, a tick with a number, the chosen ones in a strip below, one button that adds them. It opens from New video, from the tools, from the plus on the clips and for Replace. A browser cannot list the photo library, so new files come through the phone's own chooser. The small pictures are made when a file comes in and kept as `pic-<id>`; one that fails is tried again twice, and once more whenever the page opens.

`ui/importing.tsx` shows nothing before something was chosen: the box comes when the window has its focus back, at the first touch after the chooser, or with the files. An iPhone is the exception: there the box comes up before the gallery does, because nothing of a page can be drawn over it and the page is told nothing until the gallery closes. Seen on a virtual iPhone (iOS 26): after the tick the gallery stays open while the phone turns the video into a file, and a small circle on the chosen picture fills as it goes; the same in Safari and inside an app. An H.264 video came after 2 seconds, a 20 second 4K HEVC one after 207. The iPhone app takes the original and does not wait.

**From Add to the first picture** (`ui/media/opening.ts`) one box says that the video is being imported, with the percentage. It ends when the preview has drawn.

**What a page cannot do on an iPhone.** After the tick, Apple's own chooser copies the video, and often converts it, before it hands it over. For a 32 second 4K clip that took about as long as the clip runs. The chooser covers the page meanwhile and tells it nothing, so there is nothing to count and nothing to shorten. The page says so before the chooser opens. Ways round it: choose the video through Files, or record with Camera, Formats, Most Compatible. The phone app can read the library itself.

**A clip is called missing only when its copy is really gone.** The file is kept the moment it arrives, before Add. While a project is opening, or a phone hands a file out late, the clip counts as being opened, and it is asked for again for a minute and whenever the page comes back. The project is written right after Add, and when the page goes away its last state is noted in `localStorage`, which is written at once (`noteLast`, `bringLast`). When a copy is gone, the note says why and Choose again puts the same video back. Safari may empty a site's storage after seven days without a visit. The page asks to be spared and cannot do more; the phone app is not touched by it.

The picture of a project (`coverStill` in `engine/worker.ts`, 720 px on the short side) is the moment where it was left; when that is dark, white or empty, the best of four early ones. Projects made before have their small picture until they are left again.

Deleting says so in a message with Undo. The project then stays under **Recently deleted**, the last line of the list, for 30 days (`KEPT_DAYS`): bring back, or delete for good, which frees the files nothing else uses. After 30 days it goes at the next start. A project with nothing in it goes after 9 seconds. The mark is `Card.deleted`, so older projects need nothing.

## Export settings
`ui/home/ExportDialog.tsx` with `Stops.tsx`, the slider with named stops. On a phone the settings hang under the top bar and the Export button beside the size starts at once with the last settings (`exportNow`). On a computer both open the window.

- Bit rate: `ExportOptions.bitrate` in bits a second goes to the encoder as it is. Without it, `quality` decides (`bitrateFor`), as tests and older callers do. "Recommended" is the stop nearest to `bitrateFor` at normal quality for the size, rate and file type; it follows them until somebody picks another stop.
- Every stop is asked at `VideoEncoder.isConfigSupported` first (`askEncode`, away from the page), and what the device refuses is left out.
- The rate is a target: a still or simple picture may need less, so the file can be smaller than the estimate. Measured with Chrome's own H.264 on 3 s of moving gravel at 720P: 5 gave 5.0, 10 gave 9.9, 20 gave 18.2, 50 gave 18.9 (nothing left to improve).
- HDR is not offered: the engine draws and writes 8-bit SDR pictures.
