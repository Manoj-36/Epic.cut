// The recipes behind the newer filters: a few numbers each, worked out once into a table of 33 x 33 x 33 colours that the
// graphics chip looks up. Nothing here comes from a file or from another program. The maths happens in OKLab, a way of
// writing colours in which brightness, strength and tone can be changed one at a time, so a warmer picture does not
// turn faces orange and a stronger one does not turn them red.
import { SIZE, curveValues } from './grade.ts';

/** A tint: direction on the colour circle in degrees (30 red-orange, 60 orange, 90 yellow, 140 green, 200 teal, 260 blue, 330 pink) and how much. */
type Tint = [deg: number, much: number];
export interface Recipe {
  ev?: number; // light, in camera stops
  warm?: number; green?: number; // white balance, -1..1
  punch?: number; // contrast: never clips, whatever the number
  at?: number; // the brightness that contrast leaves alone
  curve?: [number, number][]; // a drawn curve on top
  black?: number; white?: number; // where the darkest and brightest point end up
  sat?: number; // colour strength, 1 leaves it
  vib?: number; // strength for pale colours only
  lo?: Tint; mid?: Tint; hi?: Tint; // tints of the dark, middle and bright parts
  only?: [deg: number, wide: number, turn: number, strength: number, light: number][]; // single colours: turned by degrees, times strength, plus light
  skin?: number; // how far skin keeps the colour it had, 0..1
  mono?: [number, number, number]; // black and white from this much red, green and blue
}

const toLin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), toCode = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v), RAD = Math.PI / 180;
/** sRGB, 0..1, to OKLab. */
export const toLab = (r: number, g: number, b: number): [number, number, number] => labOf(toLin(clamp(r)), toLin(clamp(g)), toLin(clamp(b)));
const lab = [0, 0, 0];
const labOf = (r: number, g: number, b: number): [number, number, number] => { labInto(r, g, b); return [lab[0], lab[1], lab[2]]; };
const labInto = (r: number, g: number, b: number) => {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  lab[0] = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s; lab[1] = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s; lab[2] = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
};
const out = [0, 0, 0];
const linOf = (L: number, a: number, b: number) => {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  out[0] = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s; out[1] = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s; out[2] = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;
};
const fits = () => out[0] > -1e-3 && out[1] > -1e-3 && out[2] > -1e-3 && out[0] < 1.001 && out[1] < 1.001 && out[2] < 1.001;
const step = (a: number, b: number, x: number) => { const v = clamp((x - a) / (b - a)); return v * v * (3 - 2 * v); };
const apart = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);
/** How much a colour looks like skin, from very light to deep brown: a narrow band of orange, not too strong. */
export const skinness = (L: number, C: number, h: number) => (1 - step(20, 42, apart(h, 52))) * step(0.005, 0.014, C) * (1 - step(0.15, 0.2, C)) * step(0.06, 0.14, L);

/** Contrast that bends towards both ends instead of running into them. */
const bend = (x: number, p: number, g: number) => (x < p ? p * (x / p) ** g : 1 - (1 - p) * ((1 - x) / (1 - p)) ** g);

/** One recipe as a function of a colour. The parts that treat red, green and blue apart are worked out ahead for `n` steps. */
const plan = (k: Recipe, n: number) => {
  const ev = 2 ** (k.ev ?? 0), w = k.warm ?? 0, t = k.green ?? 0, gain = [1 + w * 0.3, 1 + t * 0.16, 1 - w * 0.38], y = 0.2126 * gain[0] + 0.7152 * gain[1] + 0.0722 * gain[2];
  const drawn = k.curve ? curveValues(k.curve, 1025) : null, black = k.black ?? 0, white = k.white ?? 1, g = 1 + (k.punch ?? 0), p = k.at ?? 0.42;
  const tone = (v: number, gn: number) => {
    const G = ev * gn, x = toLin(v); let q = G > 1 ? (G * x) / (1 + (G - 1) * x) : G * x; // brighter, but white stays white
    q = bend(clamp(toCode(q)), p, g);
    if (drawn) q = drawn[Math.round(q * 1024)];
    return toLin(black + q * (white - black));
  };
  const cols = gain.map((gn) => Float64Array.from({ length: n }, (_, i) => tone(i / (n - 1), gn / y))), even = Float64Array.from({ length: n }, (_, i) => tone(i / (n - 1), 1));
  const tint = (q?: Tint) => (q ? [Math.cos(q[0] * RAD) * q[1], Math.sin(q[0] * RAD) * q[1]] : [0, 0]), lo = tint(k.lo), mid = tint(k.mid), hi = tint(k.hi);
  const only = k.only ?? [], sat = k.sat ?? 1, vib = k.vib ?? 0, skin = k.mono ? 0 : k.skin ?? 0, m = k.mono;
  const code = m && Float64Array.from(even, toCode);
  return (i: number, j: number, l: number) => {
    let L: number, a = 0, b = 0;
    if (m) L = Math.cbrt(toLin(clamp(code![i] * m[0] + code![j] * m[1] + code![l] * m[2])));
    else {
      labInto(cols[0][i], cols[1][j], cols[2][l]); L = lab[0]; a = lab[1]; b = lab[2];
      const C = Math.sqrt(a * a + b * b), h = only.length ? Math.atan2(b, a) / RAD : 0; let c = sat * (vib ? 1 + vib * (1 - step(0.04, 0.2, C)) : 1), turn = 0;
      for (const [deg, wide, by, strong, light] of only) { const far = apart(h, deg); if (far < wide) { const q = (1 - step(wide * 0.45, wide, far)) * step(0.01, 0.05, C); turn += by * q; c *= 1 + (strong - 1) * q; L += light * q * Math.min(1, C * 7); } }
      if (turn) { const x = Math.cos(turn * RAD), y = Math.sin(turn * RAD), u = a * x - b * y; b = a * y + b * x; a = u; }
      a *= c; b *= c;
    }
    const d = 1 - step(0.15, 0.6, L), u = step(0.5, 0.95, L), e = Math.max(0, 1 - d - u), z = step(0.1, 0.42, L); // black stays black
    a += (lo[0] * d + mid[0] * e + hi[0] * u) * z; b += (lo[1] * d + mid[1] * e + hi[1] * u) * z;
    if (skin) { // kept most where it has little colour of its own: a tint shows on deep brown first
      labInto(even[i], even[j], even[l]);
      const [L0, a0, b0] = lab, C0 = Math.sqrt(a0 * a0 + b0 * b0);
      if (C0 > 0.005 && C0 < 0.2) { const q = (1 - (1 - skin) * Math.min(1, C0 * 14)) * skinness(L0, C0, Math.atan2(b0, a0) / RAD); a += (a0 - a) * q; b += (b0 - b) * q; L += (L0 - L) * q * 0.7; }
    }
    L = clamp(L);
    linOf(L, a, b);
    // A colour the screen cannot show loses strength, not brightness or tone.
    if (!fits()) { let x = 0, y1 = 1; for (let s = 0; s < 6; s++) { const q = (x + y1) / 2; linOf(L, a * q, b * q); if (fits()) x = q; else y1 = q; } linOf(L, a * x, b * x); }
    return out;
  };
};

/** Ten-bit screen values for 0..1 of light, close together where the eye sees the smallest steps. */
const TEN = Uint16Array.from({ length: 4097 }, (_, i) => Math.round(toCode((i / 4096) ** 2) * 1023));
const ten = (v: number) => TEN[(Math.sqrt(v < 0 ? 0 : v > 1 ? 1 : v) * 4096 + 0.5) | 0];
/** Works out the table: ten bits a colour, red fastest, packed the way the graphics chip wants them. `quick` works out
 *  every other step and fills in between, an eighth of the work: enough for the small pictures in the picker. */
export const cook = (k: Recipe, quick = false): Uint32Array<ArrayBuffer> => {
  const n = SIZE, o = new Uint32Array(n ** 3), by = quick ? 2 : 1, f = plan(k, (n - 1) / by + 1);
  for (let z = 0; z < n; z += by) for (let y = 0; y < n; y += by) for (let x = 0; x < n; x += by) { const c = f(x / by, y / by, z / by); o[(z * n + y) * n + x] = (0xc0000000 | (ten(c[2]) << 20) | (ten(c[1]) << 10) | ten(c[0])) >>> 0; }
  if (quick) {
    const half = (i: number, d: number) => { const p = o[i - d], q = o[i + d], m = (s: number) => (((p >> s) & 1023) + ((q >> s) & 1023) + 1) >> 1; o[i] = (0xc0000000 | (m(20) << 20) | (m(10) << 10) | m(0)) >>> 0; };
    for (let z = 0; z < n; z += 2) for (let y = 0; y < n; y += 2) for (let x = 1; x < n; x += 2) half((z * n + y) * n + x, 1);
    for (let z = 0; z < n; z += 2) for (let y = 1; y < n; y += 2) for (let x = 0; x < n; x++) half((z * n + y) * n + x, n);
    for (let z = 1; z < n; z += 2) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) half((z * n + y) * n + x, n * n);
  }
  return o;
};
/** One colour through a cooked table, the way the graphics chip reads it. For tests. */
export const taste = (t: Uint32Array, c: [number, number, number]): [number, number, number] => {
  const n = SIZE, p = c.map((v) => clamp(v) * (n - 1)), i = p.map((v) => Math.min(n - 2, v | 0)), f = p.map((v, k) => v - i[k]), r: [number, number, number] = [0, 0, 0];
  for (let z = 0; z < 2; z++) for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) {
    const w = (x ? f[0] : 1 - f[0]) * (y ? f[1] : 1 - f[1]) * (z ? f[2] : 1 - f[2]), v = t[((i[2] + z) * n + i[1] + y) * n + i[0] + x];
    r[0] += (w * (v & 1023)) / 1023; r[1] += (w * ((v >> 10) & 1023)) / 1023; r[2] += (w * ((v >> 20) & 1023)) / 1023;
  }
  return r;
};
