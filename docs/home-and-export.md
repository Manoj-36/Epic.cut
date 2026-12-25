# First screen, library and export settings

## Phone and computer
`ui/home/Home.tsx` draws both. A computer keeps one page: new project with its shapes, ways to begin, the list of projects. A phone has pages with tabs along the bottom edge: Edit (begin, last projects, tools), Templates (opens the template window), Library, About. The tools on the Edit page (`TOOLS`) ask for a video or picture, make a project from it and open the real settings. Add one only when the tool exists.

## Library and Trash
`ui/home/Shelf.tsx`. Search, order, kinds, choosing several. The kind of a project is `Project.from` (`template`, `copy` for Match edit, `podcast`); without it the project counts as a video. Projects made before this field existed get their kind the next time they are saved, and an old Match edit counts as a template.

Deleting (`deleteProject`) only marks the card with the time. The project and its files stay for `TRASH_DAYS` (30) and still use space. `restoreProject` takes the mark away, `purge` deletes for good and is asked about first. Six seconds after the app starts, what is older goes by itself. A project without clips skips the Trash and goes after 9 seconds.

## Export settings
`ui/home/ExportDialog.tsx` with `Stops.tsx`, the slider with named stops. On a phone the settings hang under the top bar and the Export button beside the size starts at once with the last settings (`exportNow`). On a computer both open the window.

- Bit rate: `ExportOptions.bitrate` in bits a second goes to the encoder as it is. Without it, `quality` decides (`bitrateFor`), as tests and older callers do. "Recommended" is the stop nearest to `bitrateFor` at normal quality for the size, rate and file type; it follows them until somebody picks another stop.
- Every stop is asked at `VideoEncoder.isConfigSupported` first (`canEncode`), and what the device refuses is left out.
- The rate is a target: a still or simple picture may need less, so the file can be smaller than the estimate. Measured with Chrome's own H.264 on 3 s of moving gravel at 720P: 5 gave 5.0, 10 gave 9.9, 20 gave 18.2, 50 gave 18.9 (nothing left to improve).
- HDR is not offered: the engine draws and writes 8-bit SDR pictures.
