// npx rolldown tests/space/marks.ts --platform node --format esm -o /tmp/marks.mjs && KEEP=folder node /tmp/marks.mjs [part of a name] [-v] : surfaces made from marked points, and texts on them, against the true ones.
// The measure is written down in docs/3d-space.md. KEEP: a folder with the trails (measure.ts), so that nothing is drawn again; made when missing.
import { TrailMaker, type Trails } from '../../src/ai/space/trails';
import { solve } from '../../src/ai/space/solve';
import { beside, probe } from '../../src/ai/space/probe';
import { fileOf, solvedOf } from '../../src/ai/space/keep';
import { type Asset, mainTrack, newClip, newProject } from '../../src/core/model';
import { mapM, readScene, rowsOfQuat, sheetOf } from '../../src/core/space';
import { type Dot, type Target, dotsAt, inLoop, settled, sheetFor, targetOf, thin } from '../../src/ui/space/marks';
import { FPS, H, SIDE, W, clips, hit, picture, poseAt, type Clip } from './scenes';

declare const process: { argv: string[]; env: Record<string, string | undefined> };
type P2 = [number, number];
const talk = process.argv.includes('-v'), only = process.argv.slice(2).find((a) => a !== '-v'), keep = process.env.KEEP, fs = keep ? await import(/* @vite-ignore */ 'node:fs' as string) : null;
const within = (l: number[]) => (l.length ? (100 * l.filter((v) => v <= 6).length) / l.length : NaN), pct = (v: number) => (Number.isNaN(v) ? '   - ' : v.toFixed(1).padStart(5)), all: Record<string, number[]> = {};
for (const c of clips) if (!only || c.name.includes(only)) {
  const file = `${keep}/${c.name.replace(/\W+/g, '-')}.json`; let T: Trails;
  if (fs?.existsSync(file)) T = JSON.parse(fs.readFileSync(file, 'utf8')); else { const m = new TrailMaker(W, H); for (let i = 0; i < c.n; i++) m.add(picture(c, i)); T = m.out; fs?.writeFileSync(file, JSON.stringify(T)); }
  const text = JSON.stringify(fileOf(T, Array.from({ length: c.n }, (_, i) => i / FPS), W, H, 0, c.n / FPS, (p) => solve(p, {}))), f = readScene(text), s = f.shots[0];
  const p = newProject(); p.width = W; p.height = H; p.assets.push({ id: 'a', kind: 'video', name: 'a', width: W, height: H, fps: FPS, duration: c.n / FPS } as unknown as Asset); const foot = newClip('video', { assetId: 'a', dur: c.n / FPS, span: c.n / FPS, scene: 's' }); mainTrack(p).clips.push(foot);
  const i0 = Math.round(c.n / 4), t0 = i0 / FPS, q0 = poseAt(c, t0), long = (x: number, y: number): P2 => [((x - 0.5) * W) / SIDE, ((y - 0.5) * H) / SIDE], look = (x: number, y: number) => hit(c, q0, t0, ...long(x, y)), at = (i: number) => i / FPS + 1e-3;
  /** Where a true place is in picture i, or null when it is outside. */
  const truth = (g: number[], i: number): P2 | null => { const { r, t } = poseAt(c, i / FPS), Z = r[6] * g[0] + r[7] * g[1] + r[8] * g[2] + t[2]; if (Z < 0.05) return null; const x = 0.5 + (((c.f * (r[0] * g[0] + r[1] * g[1] + r[2] * g[2] + t[0])) / Z) * SIDE) / W, y = 0.5 + (((c.f * (r[3] * g[0] + r[4] * g[1] + r[5] * g[2] + t[1])) / Z) * SIDE) / H; return x < 0 || y < 0 || x > 1 || y > 1 ? null : [x, y]; };
  const off = (a: ArrayLike<number> | null, b: P2) => (a ? Math.hypot((a[0] - b[0]) * W, (a[1] - b[1]) * H) * (720 / W) : 999), got = dotsAt(p, f, foot, at(i0))!, shown = thin(got.dots, 390, 694, 16), by = new Map<number, Dot[]>(); for (const d of got.dots) { const h = look(d.x, d.y); if (h?.still) by.set(h.k, [...(by.get(h.k) ?? []), d]); }
  // every dot, whatever is marked: does it lie on its thing all the way?
  const dots: number[] = [], mine = new Map(got.dots.flatMap((d) => { const h = look(d.x, d.y); return h?.still ? [[d.k, h.p] as const] : []; })); for (let i = 0; i < c.n; i += 3) for (const d of dotsAt(p, f, foot, at(i))!.dots) { const g = mine.get(d.k), b = g && truth(g, i); if (b) dots.push(off([d.x, d.y], b)); }
  // FINE=1: as in the app a moment later, when the pictures beside this one were asked how far the middle is
  const pics = new Map<number, ReturnType<typeof picture>>(), pic = (i: number) => pics.get(i) ?? pics.set(i, picture(c, i)).get(i)!, sv = solvedOf(s), finer = (o: Target | null, n: number) => { if (!o || !process.env.FINE || n > 2 || s.kind !== 'moves' || o.far) return o; const { u, v } = o.look; return settled(f, o, probe(sv, o.i, u, v, pic(o.i), beside(sv, o.i, u, v).filter((k) => Math.abs(k - o.i) <= 64).map((i) => ({ i, s: pic(i) })), { p: [...o.at], n: o.n, sure: 1 })); };
  const line: string[] = [], res: Record<string, { P: number[]; T: number[]; A: number[] }> = {};
  for (const [k, l] of [...by].sort((a, b) => a[0] - b[0])) if (l.length >= 3) {
    const X = l.map((d) => d.x).sort((a, b) => a - b)[l.length >> 1], Y = l.map((d) => d.y).sort((a, b) => a - b)[l.length >> 1], far = (d: Dot) => Math.hypot((d.x - X) * W, (d.y - Y) * H), near = [...l].sort((a, b) => far(a) - far(b)), reach = Math.max(40, Math.min(110, far(near[Math.min(near.length - 1, 24)]))), ring = near.filter((d) => far(d) < 150);
    const third = (a: Dot, b: Dot) => ring.reduce((m, d) => { const v = (q: Dot) => Math.abs((b.x - a.x) * W * (q.y - a.y) * H - (q.x - a.x) * W * (b.y - a.y) * H); return v(d) > v(m) ? d : m; }), a = near[0], b = ring.reduce((m, d) => (Math.hypot((d.x - a.x) * W, (d.y - a.y) * H) > Math.hypot((m.x - a.x) * W, (m.y - a.y) * H) ? d : m), a);
    const loop = Array.from({ length: 24 }, (_, j): P2 => [X + (Math.cos((j * Math.PI) / 12) * reach) / W, Y + (Math.sin((j * Math.PI) / 12) * reach) / H]);
    // the same, but the loop follows the piece, a finger's breadth around its points, as somebody draws it who looks
    const cx = l.reduce((z, d) => z + d.x, 0) / l.length, cy = l.reduce((z, d) => z + d.y, 0) / l.length, own = Array.from({ length: 32 }, (_, j): P2 => { const g = (j * Math.PI) / 16, co = Math.cos(g), si = Math.sin(g), m = Math.max(...l.map((d) => (Math.abs(Math.atan2(Math.sin(Math.atan2((d.y - cy) * H, (d.x - cx) * W) - g), Math.cos(Math.atan2((d.y - cy) * H, (d.x - cx) * W) - g))) < 0.35 ? Math.hypot((d.x - cx) * W, (d.y - cy) * H) : 0))) + 8; return [cx + (co * m) / W, cy + (si * m) / H]; });
    for (const [how, marks] of [['one', [a.k]], ['three', [...new Set([a.k, b.k, third(a, b).k])]], ['loop', inLoop(got.dots, loop)], ['round', inLoop(got.dots, own)]] as [string, number[]][]) {
      const r = (res[how] ??= { P: [], T: [], A: [] }), big = l.length >= 12 ? (res[`${how}, 12+`] ??= { P: [], T: [], A: [] }) : null, o = finer(targetOf(f, got.shot, got.i, marks), marks.length), wall = c.walls[k]; if (!o) { for (const z of [r, big]) { z?.P.push(999); z?.T.push(999); z?.A.push(99); } line.push(`${how} ${k}: none`); continue; }
      const sp = sheetFor(f, o, 's'), sheet = (i: number) => sheetOf(p, f, sp, foot, at(i)), m0 = sheet(i0)!, wide = W / H, ends = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]): P2 => [0.5 + (u * o.w * 0.8) / 2, 0.5 + (v * Math.min(o.h, o.w * 0.3) * 0.8 * wide) / 2]);
      // the true places under the four corners of the text, on the endless plane of the true piece
      const e = [0, 1, 2].map((z) => -(q0.r[z] * q0.t[0] + q0.r[z + 3] * q0.t[1] + q0.r[z + 6] * q0.t[2])), nn = [wall.a[1] * wall.b[2] - wall.a[2] * wall.b[1], wall.a[2] * wall.b[0] - wall.a[0] * wall.b[2], wall.a[0] * wall.b[1] - wall.a[1] * wall.b[0]], nl = Math.hypot(...nn), onto = ([x, y]: P2) => { const [u, v] = long(x, y), d = [0, 1, 2].map((z) => (q0.r[z] * u) / c.f + (q0.r[z + 3] * v) / c.f + q0.r[z + 6]), g = d[0] * nn[0] + d[1] * nn[1] + d[2] * nn[2], z = ((wall.o[0] - e[0]) * nn[0] + (wall.o[1] - e[1]) * nn[1] + (wall.o[2] - e[2]) * nn[2]) / g; return z > 0 ? e.map((w, j) => w + d[j] * z) : null; };
      const T: number[] = [], P: number[] = []; ends.forEach((q) => { const z = mapM(m0, q[0], q[1]), g = z[2] > 0 ? onto([z[0], z[1]]) : null; if (!g) return; for (let i = 0; i < c.n; i++) { const y = truth(g, i), m = y && sheet(i); if (y) T.push(off(m ? mapM(m, q[0], q[1]) : null, y)); } });
      // the marked points of this piece, as they are drawn
      const set = new Set(marks); for (let i = 0; i < c.n; i += 3) { const d = new Map((dotsAt(p, f, foot, at(i), set)?.dots ?? []).map((z) => [z.k, z])); for (const z of marks) { const g = look(got.dots.find((x) => x.k === z)!.x, got.dots.find((x) => x.k === z)!.y); if (g?.k !== k) continue; const y = truth(g.p, i), x = d.get(z); if (y) P.push(x ? off([x.x, x.y], y) : 0.955 < y[0] || y[0] < 0.045 || y[1] < 0.045 || y[1] > 0.955 ? 0 : 999); } }
      const cam = (R: number[], v: number[]) => [0, 1, 2].map((z) => R[z * 3] * v[0] + R[z * 3 + 1] * v[1] + R[z * 3 + 2] * v[2]), R0 = rowsOfQuat(s.cam.slice(i0 * 7, i0 * 7 + 4) as [number, number, number, number]), a1 = cam(R0, o.n), a2 = cam(q0.r, nn.map((v) => v / nl)), ang = (Math.acos(Math.min(1, Math.abs(a1[0] * a2[0] + a1[1] * a2[1] + a1[2] * a2[2]))) * 180) / Math.PI;
      for (const z of [r, big]) if (z) { z.P.push(...P); z.T.push(...T); if (s.kind === 'moves') z.A.push(ang); } line.push(`${how} ${k}: ${marks.length} marks, off ${o.off.size}, ${o.flat ? '' : 'NOT FLAT, '}${ang.toFixed(1)} deg, text ${within(T).toFixed(0)}, points ${within(P).toFixed(0)}`);
    }
  }
  (all.dots ??= []).push(within(dots)); console.log(`${c.name.padEnd(24)} ${s.kind}, ${(text.length / 1000).toFixed(0)} KB, ${s.points.length / 6} kept, ${got.dots.length} in this picture, ${shown.length} shown at 390 wide | all dots ${pct(within(dots))}`);
  for (const [how, r] of Object.entries(res)) { const g = r.A.length ? (100 * r.A.filter((v) => v <= 5).length) / r.A.length : NaN; console.log(`   ${how.padEnd(10)} points ${pct(within(r.P))} | text ${pct(within(r.T))} | angle ${pct(g)} (${r.A.map((v) => v.toFixed(1)).join(' ')})`); (all[`${how} points`] ??= []).push(within(r.P)); (all[`${how} text`] ??= []).push(within(r.T)); if (r.A.length) (all[`${how} angle`] ??= []).push(g); }
  if (talk) for (const l of line) console.log('     ', l);
}
console.log(Object.entries(all).map(([k, l]) => `${k.padEnd(20)} ${(l.reduce((a, b) => a + b, 0) / l.length).toFixed(1)}, lowest ${Math.min(...l).toFixed(1)}`).join('\n'));
