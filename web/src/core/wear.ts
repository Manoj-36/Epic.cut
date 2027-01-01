// Effects that sit on somebody: what each of them has to know about the clip, and the small record of places it reads.
// The places are kept in seconds of the file and shares of its picture, so trims, cuts, speed, crop and mirroring need no new look.
import { type Found, type Path, type Pick as Chosen, type Spot, bridge, pathOf, pickSide } from './follow.ts';
import { type Clip, clamp, sourceTime } from './model.ts';

export type Need = 'face' | 'hands' | 'cut';
const L = (s: string) => s.split(' ');
export const FACE_FX = L('eyeglow eyetrails eyestars eyefire bigeyes eyedive eyeband facelock facelight facefocus'), HAND_FX = L('handlight handsparks');
export const BODY_FX = L('aura chalkline colourechoes dotbody greyworld nightfigure livewire bodyscan paperfigure smoulder'), CLONE_FX = L('sidebyside mirrortwin copyring vanishing crowd copyfan strobecopies leftbehind');
/** Somebody taken out of the picture and set on a stage, engine/shaders.roto.ts. */
export const STAGE_FX = L('plainground measured closeupbox whitefigure halfworld oneafterother quickposes lightdisc');
/** Drawings, lights and masks round somebody, engine/shaders.drawn.ts. */
export const DRAWN_CUT = L('crayonline dotline stickeredge pulselines runlight heartback spraywall doodles scribbled negaworld paperstars lightwings dashtrail'), DRAWN_FACE = L('stormeyes pixelshades partymask catdoodle'), DRAWN_HAND = L('handorbs');
/** What happens only behind somebody, engine/shaders.known.ts. */
export const FRESH_CUT = L('zoom3d disintegrate firebody portal synthsun galaxysky');
export const BEHIND_FX = L('bodyblur bodydream bodycomic bodyglitch bodytrippy bodyspot');
/** What is done with somebody, or with whatever was cut out, once it is picked: engine/shaders.picked.ts. */
export const PICKED_CUT = L('motiontail bodybox autozoom keepcentre colormask greenback greenbody heatbody toonbody highlight censor'), PICKED_FACE = L('bobblehead faceblur');
/** Seconds between two of the 11 points of a motion trail. */
export const PICKED_TRAIL = 0.13;
const NEED = new Map<string, Need>([...[...FACE_FX, ...DRAWN_FACE, ...PICKED_FACE].map((x) => [x, 'face'] as const), ...[...HAND_FX, ...DRAWN_HAND].map((x) => [x, 'hands'] as const), ...[...BODY_FX, ...CLONE_FX, ...STAGE_FX, ...DRAWN_CUT, ...BEHIND_FX, ...FRESH_CUT, ...PICKED_CUT].map((x) => [x, 'cut'] as const)]);
/** What an effect has to know, or nothing for all the others. */
export const needOf = (id: string): Need | undefined => NEED.get(id);
/** Copies of earlier pictures: seconds between two of them. The four last ones are kept. */
export const KEEPS: Record<string, number> = { strobecopies: 0.24, leftbehind: 1.1 };
/** Smears of the whole clip read its own last pictures: seconds between two of the eight that are kept, at the usual length. */
export const PASTS: Record<string, number> = { openshutter: 0.04, echo: 0.075, timetrail: 0.045, timeslice: 0.07 };
/** These work on any picture, and better with the outline of a person where the clip has one. */
export const LIKES_CUT = new Set(['backlit', 'bobblehead']);
/** Trails of two places (the eyes, the hands): seconds between two of 16 points. `grid`: at steady moments, for things that are born there. */
export const TRAIL: Record<string, { dt: number; grid?: boolean }> = { eyetrails: { dt: 0.035 }, handlight: { dt: 0.06 }, handsparks: { dt: 0.075, grid: true }, handorbs: { dt: 0.06 } };

/** Stretches in which a thing was seen, each a flat list of seven numbers a moment: time, middle, width, height, turn, and how much it shows (it fades at the edges of a gap). */
export type Stretch = number[];
/** `from` and `to`: the part of the file that was looked at. */
export interface Worn { from: number; to: number; faces?: Stretch[] /* everybody's, for what hides them */; body?: number[] /* people as a whole, five numbers a look: time, middle, foot, width, height, all in shares of the picture */; eyes?: Stretch[]; face?: Stretch[]; left?: Stretch[]; right?: Stretch[] }
export const ROW = 7;
const FADE = 0.12, round = (v: number) => Math.round(v * 1e4) / 1e4;

/** A path in pixels of the picture as stretches, with as few moments as nobody can see. Gaps of up to a quarter of a second are bridged. */
export const stretches = (path: Path, W: number, H: number): Stretch[] => {
  const shot = new Set(path.shots), n = path.t.length, out: Stretch[] = [], raw = path.s.map((s, i) => ({ t: path.t[i], s, cut: shot.has(i) })), full = bridge(raw);
  const s = raw.map((r, i) => { if (r.s) return r.s; let a = i, b = i; while (a > 0 && !raw[a].cut && !raw[a].s) a--; while (b < n - 1 && !raw[b + 1].cut && !raw[b].s) b++; return raw[a].s && raw[b].s && raw[b].t - raw[a].t < 0.26 ? full[i].s : null; });
  for (let i = 0; i < n; i++) {
    if (!s[i]) continue; const a = i; while (i + 1 < n && s[i + 1] && !shot.has(i + 1)) i++; const b = i;
    // Turns go on past half a circle instead of jumping back.
    const q: Spot[] = []; for (let j = a; j <= b; j++) { const v = [...s[j]!] as Spot, l = q.at(-1)?.[4]; if (l !== undefined) { while (v[4] - l > Math.PI) v[4] -= 2 * Math.PI; while (v[4] - l < -Math.PI) v[4] += 2 * Math.PI; } q.push(v); }
    const inn = a > 0 && !shot.has(a), end = b < n - 1 && !shot.has(b + 1), t = (j: number) => path.t[a + j], show = (j: number) => clamp(Math.min(inn ? (t(j) - t(0)) / FADE : 1, end ? (t(q.length - 1) - t(j)) / FADE : 1), 0, 1);
    const tol = Math.min(W, H) * 0.0015, keep = new Set<number>([0, q.length - 1]), todo: [number, number][] = [[0, q.length - 1]]; for (let j = 1; j < q.length - 1; j++) if (show(j) < 1) { keep.add(j - 1); keep.add(j); keep.add(j + 1); }
    while (todo.length) {
      const [x, y] = todo.pop()!; let worst = 1, at = -1;
      for (let j = x + 1; j < y; j++) { const u = (t(j) - t(x)) / (t(y) - t(x)), e = (k: number) => q[j][k] - q[x][k] - (q[y][k] - q[x][k]) * u, d = Math.hypot(e(0), e(1), e(2) / 2, e(3) / 2, e(4) * q[j][2] / 2) / tol; if (d > worst) { worst = d; at = j; } }
      if (at >= 0) { keep.add(at); todo.push([x, at], [at, y]); }
    }
    out.push([...keep].sort((x, y) => x - y).flatMap((j) => [Math.round(t(j) * 1e5) / 1e5, round(q[j][0] / W), round(q[j][1] / H), round(q[j][2] / W), round(q[j][3] / W), round(q[j][4]), round(show(j))]));
  }
  return out;
};
/** A face that turns away for up to a second and a half goes on to where it is seen next, so that it is never bare in between. */
const closed = (p: Path): Path => {
  const s = [...p.s]; let a = -1; for (let i = 0; i < s.length; i++) { if (p.shots.includes(i)) a = -1; const q = p.s[i]; if (!q) continue; if (a >= 0 && i - a > 1 && p.t[i] - p.t[a] < 1.5) for (let j = a + 1; j < i; j++) { const u = (p.t[j] - p.t[a]) / (p.t[i] - p.t[a]); s[j] = q.map((v, k) => p.s[a]![k] + (v - p.s[a]![k]) * u) as Spot; } a = i; }
  return { ...p, s };
};
/** The places found by a run, as the clip keeps them. Both hands are followed at once. */
export const wornFrom = (f: Found, r: { picks: Chosen[] }, W: number, H: number): Worn => {
  const w: Worn = { from: f.t[0] ?? 0, to: f.t.at(-1) ?? 0 }, line = (picks: Chosen[], part: string) => { const l = stretches(pathOf(f, picks, part), W, H); return l.length ? l : undefined; };
  if (f.what === 'hands') { const l = line(pickSide(f, 'left'), 'hand'), q = line(pickSide(f, 'right'), 'hand'), any = l || q ? undefined : line(r.picks, 'hand'); if (l || any) w.left = l ?? any; if (q) w.right = q; }
  else { const l = f.people.flatMap((_, n) => stretches(closed(pathOf(f, [{ n, from: 0 }], 'face')), W, H)); if (l.length) w.faces = l; w.eyes = line(r.picks, 'eyes'); w.face = line(r.picks, 'face'); if (!w.eyes || !w.face) { delete w.eyes; delete w.face; } }
  return w;
};
export interface At { x: number; y: number; w: number; h: number; r: number; on: number } // x and y in shares of width and height, w and h both in shares of the width
/** Where it is at a moment of the file, or null. The ends hold for a fifth of a second, for pictures between two looks. */
export const wornAt = (l: Stretch[] | undefined, t: number): At | null => {
  if (!l) return null; let best: Stretch | undefined, held: Stretch | undefined, soon: Stretch | undefined;
  for (const s of l) { const a = s[0], b = s[s.length - ROW]; if (t >= a - 1e-3 && t <= b + 1e-3) { best = s; break; } if (t > b && t - b < 0.2) held = s; if (t < a && a - t < 0.2) soon ??= s; }
  best ??= held && soon ? (t - held[held.length - ROW] < 0.05 ? held : soon) : held ?? soon; if (!best) return null; // a picture stays until the next one, so before a cut the last place counts
  const n = best.length / ROW; let i = 0, hi = n - 1; while (i < hi) { const m = (i + hi + 1) >> 1; if (best[m * ROW] <= t) i = m; else hi = m - 1; }
  const j = Math.min(i + 1, n - 1), a = i * ROW, b = j * ROW, u = i === j ? 0 : clamp((t - best[a]) / (best[b] - best[a] || 1), 0, 1), v = (k: number) => best[a + k] + (best[b + k] - best[a + k]) * u;
  return { x: v(1), y: v(2), w: v(3), h: v(4), r: v(5), on: v(6) };
};

/** All faces at a moment, the largest first. */
export const facesAt = (l: Stretch[] | undefined, t: number): At[] => (l ?? []).map((s) => wornAt([s], t)).filter((a): a is At => !!a).sort((a, b) => b.w - a.w).slice(0, 8);
/** How far the outline reaches in a look, in cells: left, top, right, bottom, and the middle of its weight across. Null when nobody is in it. */
export const reachOf = (m: Uint8Array, w: number, h: number): number[] | null => {
  let x0 = w, y0 = h, x1 = -1, y1 = -1, n = 0, all = 0; for (let y = 0; y < h; y++) for (let x = 0, o = y * w; x < w; x++) if (m[o + x] > 127) { n++; all += x; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; y1 = y; }
  return x1 < 0 ? null : [x0, y0, x1 + 1, y1 + 1, all / n + 0.5];
};

/** Where the people are at a moment, from single looks at the clip: evened out over about a second, so that nothing set beside them trembles. */
export const bodyAt = (l: number[] | undefined, t: number, wide = 1): [number, number, number, number] | null => {
  if (!l?.length) return null; const n = l.length / 5, sum = [0, 0, 0, 0]; let w = 0, near = 0;
  for (let i = 0; i < n; i++) { if (Math.abs(l[5 * i] - t) < Math.abs(l[5 * near] - t)) near = i; }
  const at = (z: number) => { let i = 0; while (i < n - 1 && l[5 * (i + 1)] <= z) i++; const j = Math.min(i + 1, n - 1), a = l[5 * i], b = l[5 * j], u = i === j ? 0 : clamp((z - a) / (b - a || 1), 0, 1); return [1, 2, 3, 4].map((k) => l[5 * i + k] + (l[5 * j + k] - l[5 * i + k]) * u); };
  for (let i = -4; i <= 4; i++) { const z = (i / 4) * wide, g = Math.exp(-3 * z * z); at(t + z).forEach((v, k) => { sum[k] += v * g; }); w += g; }
  return sum.map((v) => v / w) as [number, number, number, number];
};
/** The people of one look as one box, without anybody far behind. Boxes: left, top, right, bottom in pixels. */
export const bodyOf = (boxes: number[][], W: number, H: number): [number, number, number, number] | null => {
  const tall = Math.max(0, ...boxes.map((b) => b[3] - b[1])), l = boxes.filter((b) => b[3] - b[1] > tall * 0.45); if (!l.length) return null;
  const x0 = clamp(Math.min(...l.map((b) => b[0])) / W, 0, 1), y0 = clamp(Math.min(...l.map((b) => b[1])) / H, 0, 1), x1 = clamp(Math.max(...l.map((b) => b[2])) / W, 0, 1), y1 = clamp(Math.max(...l.map((b) => b[3])) / H, 0, 1);
  return x1 - x0 > 0.01 && y1 - y0 > 0.01 ? [round((x0 + x1) / 2), round(y1), round(x1 - x0), round(y1 - y0)] : null;
};

/** How the picture an effect works on, cropped and mirrored, lies in the file's own picture: file = [0] + x * [2]. */
export const lies = (c: Pick<Clip, 'crop' | 'flipH' | 'flipV'>): [number, number, number, number] => {
  const w = Math.max(0.02, 1 - c.crop.l - c.crop.r), h = Math.max(0.02, 1 - c.crop.t - c.crop.b), m = c.crop.m, X = c.crop.l + w / 2, Y = c.crop.t + h / 2;
  // Held steady or straightened: the small turn is left out, the place and size are not.
  if (m) { const q = lies({ ...c, crop: { ...c.crop, m: undefined } }); return [m[0] * q[0] + m[1] * Y + m[4], m[2] * X + m[3] * q[1] + m[5], m[0] * q[2], m[3] * q[3]]; }
  return [c.flipH ? 1 - c.crop.r : c.crop.l, c.flipV ? 1 - c.crop.b : c.crop.t, c.flipH ? -w : w, c.flipV ? -h : h];
};
/** A moment of the timeline in the file. A picture has no time of its own: there it is the clip's, which only the little pictures in the picker use. */
export const fileAt = (c: Clip, t: number) => (c.kind === 'image' ? t - c.start : sourceTime(c, t));

/** What is still unknown for the effect of a clip. An outline is there with the cut-out too, however it was made. */
export const lacks = (c: Clip, id = c.effect): Need | null => {
  const n = needOf(id); if (!n || (c.kind !== 'video' && c.kind !== 'image')) return null;
  if (n === 'cut') return c.matte || c.cutout || c.quickCut ? null : n;
  const w = c.worn, whole = !!w && c.in > w.from - 0.3 && c.in + (c.still ? 0 : c.span) < w.to + 0.3;
  return whole && (id === 'faceblur' ? !!w.faces : n === 'face' ? !!w.eyes : !!(w.left || w.right)) ? null : n;
};
/** Whether the outline of a clip is only worked out for its effect or its cut-out by the quick people finder, picture by picture. */
export const livecut = (c: Clip) => !c.matte && (c.cutout || (!!c.quickCut && (needOf(c.effect) === 'cut' || LIKES_CUT.has(c.effect))));

const chance = (n: number, k: number) => { const v = Math.sin(n * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
/** Sparks that leave two trails of 16 points and fall: 40 of them, always the same ones at the same moment. `ph`: how far the time is past the last birth, 0 to 1, and which birth it was.
 *  `at`: place as shares of the picture and the tail in heights of it; `light`: 0 when gone; `box`: around those of each trail. */
export const sparks = (trail: Float32Array, ph: [number, number], dt: number, asp: number, size: number) => {
  const at = new Float32Array(160), light = new Float32Array(40), box = [2, 2, -1, -1, 2, 2, -1, -1], life = 10 * dt;
  for (let e = 0; e < 2; e++) for (let j = 0; j < 10; j++) for (let i = 0; i < 2; i++) {
    const o = (e * 10 + j) * 2 + i, q = (e * 16 + j) * 3, y = (j + ph[0]) * dt, n = ph[1] - j + i * 31.7 + e * 91.3, x = chance(n, 1) * 2 * Math.PI, v = (0.14 + 0.42 * chance(n, 2)) * size, vx = Math.cos(x) * v, vy = (Math.sin(x) - 0.35) * v, l = trail[q + 2] * Math.max(0, 1 - y / life);
    const px = trail[q] + (vx * y) / asp, py = trail[q + 1] + (vy + 0.55 * y) * y; at.set([px, py, vx * 0.042, (vy + 1.1 * y) * 0.042 + 1e-5], o * 4); light[o] = l; if (l > 0) { const m = 0.075 * size, b = e * 4; box[b] = Math.min(box[b], px - m / asp); box[b + 1] = Math.min(box[b + 1], py - m); box[b + 2] = Math.max(box[b + 2], px + m / asp); box[b + 3] = Math.max(box[b + 3], py + m); }
  }
  return { at, light, box };
};
