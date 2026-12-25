# First screen, library and export settings

## First screen
`ui/home/Home.tsx` is the first screen, one markup for phone and computer (from 700 px wide the picture stands left, the words right). `Hero.tsx` shows the last twelve projects large: the browser swipes them (scroll snap), only the names are moved by hand with a transform, and only the pictures next to the visible one are loaded. Below stand four ways to begin, **All tools** (one tool with a file, or an empty project in a shape), **Projects**, the blue piece for a new video, and **Templates**. The three dots hold Install, Free up space, Open a backup, the sample, and About.

`Projects.tsx` shows every project in its own shape: `rows.ts` lays them out in rows of equal height, grouped Today, This week and by month. Search, order, holding one (or right-click, or Select) to choose several: rename, copy, export, save a backup file, delete. The kind of a project is `Project.from` (`template`, `copy` for Match edit, `podcast`), also written on its card; no screen shows it yet.

The picture of a project (`coverStill` in `engine/worker.ts`, 720 px on the short side) is the moment where it was left; when that is dark, white or empty, the best of four early ones. Projects made before have their small picture until they are left again.

Deleting says so in a message with Undo. The project then stays under **Recently deleted**, the last line of Projects, for 30 days (`KEPT_DAYS`): bring back, or delete for good, which frees the files nothing else uses. After 30 days it goes at the next start. A project with nothing in it goes after 9 seconds. The mark is `Card.deleted`, so older projects need nothing.

## Export settings
`ui/home/ExportDialog.tsx` with `Stops.tsx`, the slider with named stops. On a phone the settings hang under the top bar and the Export button beside the size starts at once with the last settings (`exportNow`). On a computer both open the window.

- Bit rate: `ExportOptions.bitrate` in bits a second goes to the encoder as it is. Without it, `quality` decides (`bitrateFor`), as tests and older callers do. "Recommended" is the stop nearest to `bitrateFor` at normal quality for the size, rate and file type; it follows them until somebody picks another stop.
- Every stop is asked at `VideoEncoder.isConfigSupported` first (`askEncode`, away from the page), and what the device refuses is left out.
- The rate is a target: a still or simple picture may need less, so the file can be smaller than the estimate. Measured with Chrome's own H.264 on 3 s of moving gravel at 720P: 5 gave 5.0, 10 gave 9.9, 20 gave 18.2, 50 gave 18.9 (nothing left to improve).
- HDR is not offered: the engine draws and writes 8-bit SDR pictures.
