// Motion blur: what a camera shutter that stays open for a while would see. A layer is drawn once, flat, and then read
// several times along the way it takes during that while, in one pass over the pixels it touches. Cheaper than drawing it
// many times, and exact for moving, zooming and turning, whatever makes them: keys, ways in and out, or loops.
import type { Clip } from '../core/model.ts';
import { type Pose, pose } from '../core/geometry.ts';

/** How much work goes into it: a weak device while playing, any device while playing, a still picture or an export. */
export type Care = 0 | 1 | 2;
export const CARE = [
  { taps: 8, fine: 4, pictures: 1, passes: 4, letters: 0 },
  { taps: 14, fine: 6, pictures: 2, passes: 8, letters: 4 },
  { taps: 32, fine: 8, pictures: 5, passes: 16, letters: 8 },
] as const;
/** Seconds the shutter stays open: up to two pictures of the project. */
export const shutter = (motion: number, fps: number) => (2 * motion) / fps;

const N = 9; // places along the way
export interface Way { a: Float32Array; c: Float32Array; length: number; box: [number, number, number, number] }
const A = new Float32Array(N * 4), C = new Float32Array(N * 2);
/**
 * Where a layer of w by h pixels is during the open shutter, or null when it moves by less than a pixel.
 * A place is a middle and two edges, so that the point u (0 to 1) of the layer lies at c + a * (u - .5).
 */
export const wayOf = (clip: Clip, t: number, open: number, w: number, h: number, W: number, H: number, at: (t: number) => Pose = (x) => pose(clip, x), side = 0): Way | null => {
  const mid = N >> 1;
  const put = (i: number, p: Pose) => {
    const r = (p.rot * Math.PI) / 180, co = Math.cos(r), si = Math.sin(r), sx = w * p.sx, sy = h * p.sy;
    A[i * 4] = co * sx; A[i * 4 + 1] = si * sx; A[i * 4 + 2] = -si * sy; A[i * 4 + 3] = co * sy; C[i * 2] = p.cx * W; C[i * 2 + 1] = p.cy * H;
  };
  for (let i = 0; i < N; i++) put(i, at(t + (i / (N - 1) - 0.5 + side) * open));
  const gap = (i: number, j: number) => { // the farthest any corner travels
    let d = 0; const x = C[j * 2] - C[i * 2], y = C[j * 2 + 1] - C[i * 2 + 1];
    for (const u of [-0.5, 0.5]) for (const v of [-0.5, 0.5]) d = Math.max(d, Math.hypot(x + (A[j * 4] - A[i * 4]) * u + (A[j * 4 + 2] - A[i * 4 + 2]) * v, y + (A[j * 4 + 1] - A[i * 4 + 1]) * u + (A[j * 4 + 3] - A[i * 4 + 3]) * v));
    return d;
  };
  const steps = Array.from({ length: N - 1 }, (_, i) => gap(i, i + 1));
  let length = steps.reduce((q, v) => q + v, 0);
  if (length < 0.75) return null;
  // One step that is most of the way is a jump and no movement: only the side of it that is shown now counts.
  const far = Math.max(...steps), jump = steps.indexOf(far);
  if (far > length * 0.7) {
    const copy = (to: number, from: number) => { A.copyWithin(to * 4, from * 4, from * 4 + 4); C.copyWithin(to * 2, from * 2, from * 2 + 2); };
    if (jump >= mid) for (let i = jump + 1; i < N; i++) copy(i, jump); else for (let i = jump; i >= 0; i--) copy(i, jump + 1);
    length -= far; if (length < 0.75) return null;
  }
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < N; i++) {
    const ex = (Math.abs(A[i * 4]) + Math.abs(A[i * 4 + 2])) / 2 + 1, ey = (Math.abs(A[i * 4 + 1]) + Math.abs(A[i * 4 + 3])) / 2 + 1;
    x0 = Math.min(x0, C[i * 2] - ex); x1 = Math.max(x1, C[i * 2] + ex); y0 = Math.min(y0, C[i * 2 + 1] - ey); y1 = Math.max(y1, C[i * 2 + 1] + ey);
  }
  x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(W, x1); y1 = Math.min(H, y1);
  return x1 <= x0 || y1 <= y0 ? null : { a: A, c: C, length, box: [x0, y0, x1, y1] };
};
/** How far a point of the layer slides over the layer between two readings: `m` times (u - .5), plus `d`. Smearing by that first hides the single readings. */
export const slide = (g: Way, taps: number): { m: [number, number, number, number]; d: [number, number] } => {
  const i = (N >> 1) - 1, j = i + 2, k = (N - 1) / 2 / taps, { a, c } = g; // two steps around the middle, as a share of the whole way
  const det = a[j * 4] * a[j * 4 + 3] - a[j * 4 + 1] * a[j * 4 + 2]; if (Math.abs(det) < 1e-3) return { m: [0, 0, 0, 0], d: [0, 0] };
  const back = (x: number, y: number): [number, number] => [(a[j * 4 + 3] * x - a[j * 4 + 2] * y) / det, (a[j * 4] * y - a[j * 4 + 1] * x) / det];
  const [p, q] = back(a[i * 4], a[i * 4 + 1]), [r, s] = back(a[i * 4 + 2], a[i * 4 + 3]), [x, y] = back(c[i * 2] - c[j * 2], c[i * 2 + 1] - c[j * 2 + 1]);
  return { m: [(p - 1) * k, q * k, r * k, (s - 1) * k], d: [x * k, y * k] };
};

export const SMEAR_V = `#version 300 es
in vec2 a; uniform mat3 u_m; uniform vec4 u_box; out vec2 P;
void main(){ P=mix(u_box.xy,u_box.zw,a); vec3 p=u_m*vec3(a,1.); gl_Position=vec4(p.xy,0.,1.); }`;
export const SMEAR = `#version 300 es
precision highp float; in vec2 P; out vec4 o; uniform sampler2D u_tex; uniform vec4 u_a[${N}]; uniform vec2 u_c[${N}]; uniform int u_n; uniform float u_op;
void main(){ vec4 s=vec4(0.); float j=fract(52.9829189*fract(dot(floor(P),vec2(.06711056,.00583715))))*.7+.15;
 for(int i=0;i<u_n;i++){ float x=(float(i)+j)/float(u_n)*${N - 1}.; int k=min(int(x),${N - 2}); float f=x-float(k); vec4 a=mix(u_a[k],u_a[k+1],f); vec2 d=P-mix(u_c[k],u_c[k+1],f); float e=a.x*a.w-a.y*a.z;
  if(abs(e)>1e-3){ vec2 q=vec2(a.w*d.x-a.z*d.y,a.x*d.y-a.y*d.x)/e+.5, z=step(vec2(0.),q)*step(q,vec2(1.)); s+=textureLod(u_tex,q,0.)*z.x*z.y; } }
 o=s/float(u_n)*u_op; }`;
export const SLIDE = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D u_tex; uniform vec4 u_s; uniform vec2 u_d; uniform int u_n;
void main(){ vec4 s=vec4(0.); vec2 c=uv-.5, d=vec2(u_s.x*c.x+u_s.z*c.y,u_s.y*c.x+u_s.w*c.y)+u_d;
 for(int i=0;i<u_n;i++){ vec2 q=uv+d*((float(i)+.5)/float(u_n)-.5), z=step(vec2(0.),q)*step(q,vec2(1.)); s+=textureLod(u_tex,q,0.)*z.x*z.y; }
 o=s/float(u_n); }`;
