# First screen, library and export settings

## First screen
`ui/home/Home.tsx`, one page for phone and computer: new project with its shapes, ways to begin, the list of projects. The kind of a project is `Project.from` (`template`, `copy` for Match edit, `podcast`), also written on its card; no screen shows it yet.

Deleting (`deleteProject`) says so in a message with Undo. After 9 seconds, or at the next start when the page was closed before, the project goes for good, with the files nothing else uses.

## Export settings
`ui/home/ExportDialog.tsx` with `Stops.tsx`, the slider with named stops. On a phone the settings hang under the top bar and the Export button beside the size starts at once with the last settings (`exportNow`). On a computer both open the window.

- Bit rate: `ExportOptions.bitrate` in bits a second goes to the encoder as it is. Without it, `quality` decides (`bitrateFor`), as tests and older callers do. "Recommended" is the stop nearest to `bitrateFor` at normal quality for the size, rate and file type; it follows them until somebody picks another stop.
- Every stop is asked at `VideoEncoder.isConfigSupported` first (`askEncode`, away from the page), and what the device refuses is left out.
- The rate is a target: a still or simple picture may need less, so the file can be smaller than the estimate. Measured with Chrome's own H.264 on 3 s of moving gravel at 720P: 5 gave 5.0, 10 gave 9.9, 20 gave 18.2, 50 gave 18.9 (nothing left to improve).
- HDR is not offered: the engine draws and writes 8-bit SDR pictures.
