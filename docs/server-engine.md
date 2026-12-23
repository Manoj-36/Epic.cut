# Optional server engine (plan, nothing hosted)

Epic Cut works completely without it. This is for people who would rather let their own computer or a rented one do heavy jobs. It is never switched on by itself.

## Rules
1. **Off by default.** Nothing in the app calls a server until the person has typed in the address of one.
2. **Asked for each job.** Before a job starts, a notice says what would be sent (for example "the sound of 12 minutes, 11 MB"), where to, and what is kept. One yes counts for one job. The same job on the device is always offered beside it.
3. **Only what the job needs.** Captions send the sound, not the picture. Cut-outs send small frames, not the original file.
4. **Deleted at once.** Files are removed when the result has been fetched, and after 1 hour at the latest. No accounts, no logs of names or contents.
5. **The same answer.** A server returns the same kind of result as the device (words with times, masks, keyframes), so everything after it is the same code.

## Jobs worth sending
| Job | On the device today | Why a server helps |
|---|---|---|
| Captions | about 270 MB model, up to 1.6 s of work per second of sound on one slow thread | a larger model (1B) with fewer mistakes, long talks |
| Object cut-out | 0.5 to 1.7 s a frame on the test computer | a graphics card does it in real time |
| Podcast mode, choosing the best hour | not proven | a language model of 7B and up |
| Export in 4K of long projects | works, slow on weak phones | speed only; it would need the full footage, so it comes last |

## Shape
- One container: a small HTTP service, a queue in memory, workers for each job. Python (FastAPI) in front of ONNX Runtime with CUDA, the same model files as on the device where possible.
- `POST /jobs` with the kind and settings gives an id and an upload address; `PUT` the file in parts; `GET /jobs/ID` gives progress; `GET /jobs/ID/result`; `DELETE /jobs/ID`.
- The person's own secret key in a header, only over https. The page's policy (`connect-src` in `web/vite.config.ts`) allows only the app's own address today; it would have to name the chosen server, so the web app needs its own build for this, and the phone apps ask through native code.
- Runs on a home computer with Docker, or on any rented machine. Cost depends on the graphics card and is paid by whoever runs it.

## Before building
Try the 1B caption model and EdgeTAM on a graphics card, measure speed and mistakes, and only then decide which jobs earn a server.
