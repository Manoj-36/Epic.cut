// npx rolldown tests/space/film.ts --platform node --format esm -o /tmp/film.mjs && node /tmp/film.mjs FOLDER : the made-up scenes as real videos for the browser tests, and beside
// each a .json with where true places are in every picture (0..1 of the picture). space-walk: 5 s walking forward. space-cut: half of that, a cut, and half of a pan.
import { type Clip, FPS, H, SIDE, W, clips, hit, picture, poseAt } from './scenes';
const load = (n: string) => import(/* @vite-ignore */ n) as Promise<Record<string, never>>;
const run = async () => {
  const fs = await load('node:fs') as unknown as { writeFileSync: (f: string, s: string) => void }, { spawn } = await load('node:child_process') as unknown as { spawn: (c: string, a: string[], o: object) => { stdin: { write: (b: Uint8ClampedArray) => boolean; once: (e: string, f: () => void) => void; end: () => void }; on: (e: string, f: () => void) => void } };
  const dir = (globalThis as unknown as { process: { argv: string[] } }).process.argv[2], by = (n: string) => clips.find((c) => c.name === n)!;
  const make = async (name: string, parts: { c: Clip; from: number; n: number }[]) => {
    const p = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', String(FPS), '-i', '-', '-c:v', 'libx264', '-preset', 'veryfast', '-threads', '1', '-pix_fmt', 'yuv420p', '-crf', '20', '-g', '60', `${dir}/${name}.mp4`], { stdio: ['pipe', 'inherit', 'inherit'] }), done = new Promise<void>((r) => p.on('close', r)), truth: unknown[] = []; let at = 0;
    for (const { c, from, n } of parts) {
      for (let i = 0; i < n; i++) { if (!p.stdin.write(picture(c, from + i).d)) await new Promise<void>((r) => p.stdin.once('drain', r)); }
      const i0 = Math.round(n / 4), t0 = (from + i0) / FPS, q0 = poseAt(c, t0);
      for (const y of [0.3, 0.45, 0.6, 0.75]) for (const x of [0.25, 0.5, 0.75]) { const h = hit(c, q0, t0, ((x - 0.5) * W) / SIDE, ((y - 0.5) * H) / SIDE); if (!h?.still) continue; truth.push({ picture: at + i0, x, y, from: at, way: Array.from({ length: n }, (_, i) => { const { r, t } = poseAt(c, (from + i) / FPS), g = h.p, Z = r[6] * g[0] + r[7] * g[1] + r[8] * g[2] + t[2]; return Z < 0.05 ? null : [0.5 + (((c.f * (r[0] * g[0] + r[1] * g[1] + r[2] * g[2] + t[0])) / Z) * SIDE) / W, 0.5 + (((c.f * (r[3] * g[0] + r[4] * g[1] + r[5] * g[2] + t[1])) / Z) * SIDE) / H].map((v) => Math.round(v * 1e5) / 1e5); }) }); }
      at += n;
    }
    p.stdin.end(); await done; fs.writeFileSync(`${dir}/${name}.json`, JSON.stringify(truth)); console.log(name, at, 'pictures', truth.length, 'places');
  };
  await make('space-walk', [{ c: by('walking forward'), from: 0, n: 150 }]); await make('space-cut', [{ c: by('walking forward'), from: 0, n: 75 }, { c: by('handheld pan'), from: 40, n: 75 }]);
};
void run();
