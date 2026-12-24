// npx rolldown tests/space/measure.ts --platform node --format esm -o /tmp/space.mjs && node /tmp/space.mjs [part of a name] [-v] : how far placed things are from their true places. See docs/3d-space.md.
import { TrailMaker, type Trails } from '../../src/ai/space/trails';
import { solve, type Solved } from '../../src/ai/space/solve';
import { beside, probe } from '../../src/ai/space/probe';
import { seenAt } from '../../src/ai/space/surface';
import { clips, hit, picture, poseAt, FPS, H, SIDE, W, type Clip } from './scenes';

export const score = (c: Clip, s: Solved) => {
  const i0 = Math.round(c.n / 4), q0 = poseAt(c, i0 / FPS), d: number[] = [], got = new Map<number, ReturnType<typeof picture>>(), pic = (i: number) => got.get(i) ?? got.set(i, picture(c, i)).get(i)!, per: string[] = [];
  for (let y = 0; y < 5; y++) for (let x = 0; x < 4; x++) {
    const u = ((x + 0.5) / 4 - 0.5) * W / SIDE, v = ((y + 0.5) / 5 - 0.5) * H / SIDE, h = hit(c, q0, i0 / FPS, u, v); if (!h?.still) continue; const at = probe(s, i0, u, v, pic(i0), beside(s, i0, u, v).map((i) => ({ i, s: pic(i) }))), mine: number[] = [];
    for (let i = 0; i < c.n; i++) { const { r, t } = poseAt(c, i / FPS), p = h.p, Z = r[6] * p[0] + r[7] * p[1] + r[8] * p[2] + t[2]; if (Z < 0.05) continue; const X = (c.f * (r[0] * p[0] + r[1] * p[1] + r[2] * p[2] + t[0])) / Z, Y = (c.f * (r[3] * p[0] + r[4] * p[1] + r[5] * p[2] + t[1])) / Z; if (Math.abs(X) > W / SIDE / 2 || Math.abs(Y) > 0.5) continue; const o = s.sure[i] > 0 ? seenAt(s, i, at.p) : null; mine.push(o ? Math.hypot(o[0] - X, o[1] - Y) * SIDE * (720 / W) : 999); }
    d.push(...mine); mine.sort((a, b) => a - b); per.push(`${c.walls[h.k].tex}:${mine.length ? Math.round(mine[Math.floor(mine.length * 0.9)]) : '-'}`);
  }
  d.sort((a, b) => a - b); return { share: d.filter((v) => v <= 6).length / d.length, mid: d[d.length >> 1], high: d[Math.floor(d.length * 0.95)], per };
};
declare const process: { argv: string[]; env: Record<string, string | undefined>; cpuUsage: () => { user: number; system: number } };
const [, main, ...rest] = process.argv;
if (/space[^/]*\.mjs$/.test(main ?? '')) {
  const talk = rest.includes('-v'), only = rest.find((a) => a !== '-v'), keep = process.env.KEEP, fs = keep ? await import(/* @vite-ignore */ 'node:fs' as string) : null; // KEEP: a folder for the trails, so that the sums can be tried again without drawing
  for (const c of clips) if (!only || c.name.includes(only)) {
    const file = `${keep}/${c.name.replace(/\W+/g, '-')}.json`; let T: Trails, ms = 0;
    if (fs?.existsSync(file)) T = JSON.parse(fs.readFileSync(file, 'utf8')); else { const m = new TrailMaker(W, H); for (let i = 0; i < c.n; i++) { const p = picture(c, i), t = performance.now(); m.add(p); ms += performance.now() - t; } T = m.out; fs?.writeFileSync(file, JSON.stringify(T)); }
    const cpu = () => { const u = process.cpuUsage(); return (u.user + u.system) / 1e6; }, t = cpu(), s = solve(T, talk ? { log: (x) => console.log(x) } : {}), ts = cpu() - t, r = score(c, s);
    console.log(`${c.name.padEnd(24)} ${(r.share * 100).toFixed(1).padStart(5)}% within 6 | half ${r.mid.toFixed(1)}, 95% ${r.high.toFixed(1)} | ${s.kind}, lens ${s.f.toFixed(2)} (${c.f}), left ${s.err.toFixed(2)}, whole ${s.whole.map((w) => w.join('-'))}, points ${s.points.length} of ${T.list.length} | ${(ms / c.n).toFixed(0)} ms a picture, solve ${ts.toFixed(1)} s of processor time`); if (talk) console.log('  ', r.per.join(' '));
  }
}
