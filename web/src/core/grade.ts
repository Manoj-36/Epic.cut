// Curves, colour wheels, single colours and colour tables. All of it is baked into one 33 x 33 x 33 table of colours, so the graphics
// chip reads one value per pixel however much is set, and nothing at all when nothing is set.
import { type CurveId, type Grade, type WheelId } from './model.ts';

export const SIZE = 33;
/** The eight colours of the single-colour sliders and where they sit on the colour circle, in degrees. */
export const HUES = [
  { id: 'red', name: 'Red', at: 0, dot: '#e5484d' }, { id: 'orange', name: 'Orange', at: 30, dot: '#f08c3a' }, { id: 'yellow', name: 'Yellow', at: 60, dot: '#e8d33f' }, { id: 'green', name: 'Green', at: 120, dot: '#46b05f' },
  { id: 'aqua', name: 'Aqua', at: 180, dot: '#3fc1c9' }, { id: 'blue', name: 'Blue', at: 240, dot: '#4a6cf0' }, { id: 'purple', name: 'Purple', at: 280, dot: '#8e5be0' }, { id: 'pink', name: 'Pink', at: 320, dot: '#dd5cab' },
];

const line = (c?: [number, number][]) => !c || (c.length === 2 && c[0][0] === 0 && c[0][1] === 0 && c[1][0] === 1 && c[1][1] === 1);
const CURVES: CurveId[] = ['m', 'r', 'g', 'b'];
export const hasCurves = (g?: Grade) => !!g?.curves && CURVES.some((k) => !line(g.curves![k]));
export const hasHsl = (g?: Grade) => !!g?.hsl?.some((r) => r.some(Boolean));
const WHEELS: WheelId[] = ['lo', 'mid', 'hi'];
export const hasWheels = (g?: Grade) => !!g?.wheels && WHEELS.some((k) => g.wheels![k]?.some(Boolean));
export const hasTable = (g?: Grade) => !!g?.lut && g.lut.amount > 0;
/** Whether the grade changes anything. */
export const graded = (g?: Grade): g is Grade => !!g && (hasCurves(g) || hasHsl(g) || hasWheels(g) || hasTable(g));
/** Drops the parts that do nothing, so an untouched clip has no grade at all. */
export const tidy = (g: Grade): Grade | undefined => {
  const o: Grade = {};
  if (hasCurves(g)) o.curves = Object.fromEntries(CURVES.filter((k) => !line(g.curves![k])).map((k) => [k, g.curves![k]]));
  if (hasHsl(g)) o.hsl = g.hsl;
  if (hasWheels(g)) o.wheels = Object.fromEntries(WHEELS.filter((k) => g.wheels![k]?.some(Boolean)).map((k) => [k, g.wheels![k]]));
  if (g.lut) o.lut = g.lut;
  return Object.keys(o).length ? o : undefined;
};

/** A smooth line through the points that never overshoots them. `n` values for 0..1. */
export const curveValues = (pts: [number, number][], n: number): Float32Array => {
  const k = pts.length, d = new Array<number>(Math.max(0, k - 1)), m = new Array<number>(k), out = new Float32Array(n);
  for (let i = 0; i < k - 1; i++) d[i] = (pts[i + 1][1] - pts[i][1]) / Math.max(1e-4, pts[i + 1][0] - pts[i][0]);
  for (let i = 0; i < k; i++) m[i] = i === 0 ? d[0] ?? 0 : i === k - 1 ? d[k - 2] : d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < k - 1; i++) {
    if (!d[i]) { m[i] = m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
  }
  for (let j = 0, i = 0; j < n; j++) {
    const x = j / (n - 1);
    while (i < k - 2 && x > pts[i + 1][0]) i++;
    let y: number;
    if (x <= pts[0][0]) y = pts[0][1]; else if (x >= pts[k - 1][0]) y = pts[k - 1][1]; else {
      const h = pts[i + 1][0] - pts[i][0] || 1e-4, t = (x - pts[i][0]) / h, t2 = t * t, t3 = t2 * t;
      y = (2 * t3 - 3 * t2 + 1) * pts[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * pts[i + 1][1] + (t3 - t2) * h * m[i + 1];
    }
    out[j] = y < 0 ? 0 : y > 1 ? 1 : y;
  }
  return out;
};

/** A colour table from a file: `size` steps a side, red fastest, values as they are in the file. */
export interface Table { size: number; data: Float32Array; min: [number, number, number]; max: [number, number, number] }

const px = [0, 0, 0];
const read = (t: Table, r: number, g: number, b: number) => {
  const n = t.size - 1, f = (v: number, i: number) => { const q = ((v - t.min[i]) / (t.max[i] - t.min[i] || 1)) * n; return q < 0 ? 0 : q > n ? n : q; };
  const x = f(r, 0), y = f(g, 1), z = f(b, 2), x0 = Math.min(n - 1, x | 0), y0 = Math.min(n - 1, y | 0), z0 = Math.min(n - 1, z | 0), a = x - x0, c = y - y0, d = z - z0, s = t.size;
  for (let i = 0; i < 3; i++) {
    const at = (X: number, Y: number, Z: number) => t.data[((Z * s + Y) * s + X) * 3 + i];
    const p = (at(x0, y0, z0) * (1 - a) + at(x0 + 1, y0, z0) * a) * (1 - c) + (at(x0, y0 + 1, z0) * (1 - a) + at(x0 + 1, y0 + 1, z0) * a) * c;
    const q = (at(x0, y0, z0 + 1) * (1 - a) + at(x0 + 1, y0, z0 + 1) * a) * (1 - c) + (at(x0, y0 + 1, z0 + 1) * (1 - a) + at(x0 + 1, y0 + 1, z0 + 1) * a) * c;
    px[i] = p * (1 - d) + q * d;
  }
};

/** The colour a place on a wheel stands for, as a push of red, green and blue that hardly changes the brightness. */
export const pushOf = (x: number, y: number): [number, number, number] => {
  const h = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360, far = Math.min(1, Math.hypot(x, y)), f = (n: number) => { const k = (n + h / 60) % 6; return 1 - Math.max(0, Math.min(1, k, 4 - k)); }, c = [f(5), f(3), f(1)], m = c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
  return c.map((v) => (v - m) * far) as [number, number, number];
};

const FINE = 1024;
/** Works out the table the graphics chip uses: RGBA bytes, red fastest. */
export const bake = (g: Grade, table: Table | null = null, out: Uint8Array<ArrayBuffer> = new Uint8Array(SIZE ** 3 * 4)): Uint8Array<ArrayBuffer> => {
  const cv = CURVES.map((k) => { const c = g.curves?.[k]; return c && !line(c) ? curveValues(c, FINE) : null; }), hsl = hasHsl(g) ? g.hsl! : null, wh = hasWheels(g) ? WHEELS.map((k) => { const v = g.wheels![k] ?? [0, 0, 0]; return { c: pushOf(v[0], v[1]), l: v[2] }; }) : null, amt = table && g.lut ? g.lut.amount : 0;
  const run = (c: Float32Array | null, v: number) => { if (!c) return v; const x = (v < 0 ? 0 : v > 1 ? 1 : v) * (FINE - 1), i = x | 0; return i >= FINE - 1 ? c[FINE - 1] : c[i] + (c[i + 1] - c[i]) * (x - i); };
  let o = 0;
  for (let z = 0; z < SIZE; z++) for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    let r = x / (SIZE - 1), gr = y / (SIZE - 1), b = z / (SIZE - 1);
    if (hsl) {
      const hi = Math.max(r, gr, b), lo = Math.min(r, gr, b), d = hi - lo;
      if (d > 1e-4) {
        let h = (hi === r ? ((gr - b) / d + 6) % 6 : hi === gr ? (b - r) / d + 2 : (r - gr) / d + 4) * 60, l = (hi + lo) / 2, s = d / (1 - Math.abs(2 * l - 1) || 1);
        let i = 7; while (HUES[i].at > h) i--;
        const j = (i + 1) & 7, to = j ? HUES[j].at : 360, k = (h - HUES[i].at) / (to - HUES[i].at), w = k * k * (3 - 2 * k), A = hsl[i], B = hsl[j];
        const dh = A[0] + (B[0] - A[0]) * w, ds = A[1] + (B[1] - A[1]) * w, dl = A[2] + (B[2] - A[2]) * w;
        if (dh || ds || dl) {
          const near = Math.min(1, d * 4); // greys stay as they are
          h = (h + dh * 40 + 360) % 360;
          s = Math.min(1, ds > 0 ? s * (1 + ds * 1.4) : s * (1 + ds));
          l = dl > 0 ? l + (1 - l) * dl * 0.5 * near : l * (1 + dl * 0.7 * near);
          const c = (1 - Math.abs(2 * l - 1)) * s, m = l - c / 2, q = h / 60, v = c * (1 - Math.abs((q % 2) - 1));
          if (q < 1) { r = c; gr = v; b = 0; } else if (q < 2) { r = v; gr = c; b = 0; } else if (q < 3) { r = 0; gr = c; b = v; } else if (q < 4) { r = 0; gr = v; b = c; } else if (q < 5) { r = v; gr = 0; b = c; } else { r = c; gr = 0; b = v; }
          r += m; gr += m; b += m;
        }
      }
    }
    if (wh) {
      const l = r * 0.2126 + gr * 0.7152 + b * 0.0722, ss = (e: number, f: number) => { const q = Math.min(1, Math.max(0, (l - e) / (f - e))); return q * q * (3 - 2 * q); };
      const lo = 1 - ss(0, 0.62), hi = ss(0.38, 1), mid = 4 * l * (1 - l), k = [lo * 0.16, mid * 0.16, hi * 0.16], up = wh[0].l * lo * 0.16 + wh[1].l * mid * 0.17 + wh[2].l * hi * 0.2;
      r += up + wh[0].c[0] * k[0] + wh[1].c[0] * k[1] + wh[2].c[0] * k[2]; gr += up + wh[0].c[1] * k[0] + wh[1].c[1] * k[1] + wh[2].c[1] * k[2]; b += up + wh[0].c[2] * k[0] + wh[1].c[2] * k[1] + wh[2].c[2] * k[2];
    }
    r = run(cv[0], run(cv[1], r)); gr = run(cv[0], run(cv[2], gr)); b = run(cv[0], run(cv[3], b));
    if (amt) { read(table!, r, gr, b); r += (px[0] - r) * amt; gr += (px[1] - gr) * amt; b += (px[2] - b) * amt; }
    out[o] = r <= 0 ? 0 : r >= 1 ? 255 : r * 255 + 0.5; out[o + 1] = gr <= 0 ? 0 : gr >= 1 ? 255 : gr * 255 + 0.5; out[o + 2] = b <= 0 ? 0 : b >= 1 ? 255 : b * 255 + 0.5; out[o + 3] = 255; o += 4;
  }
  return out;
};

/** Reads a .cube file, with one row of numbers per colour. Also takes the older kind with three separate curves. */
export const readCube = (s: string): Table => {
  let size = 0, flat = 0; const min: Table['min'] = [0, 0, 0], max: Table['max'] = [1, 1, 1], v: number[] = [];
  const three = (l: string, o: number[]) => { const n = l.trim().split(/\s+/).slice(1).map(Number); if (n.length > 2 && n.every(Number.isFinite)) for (let i = 0; i < 3; i++) o[i] = n[i]; };
  for (const raw of s.split(/\r\n?|\n/)) {
    const l = raw.trim();
    if (!l || l[0] === '#') continue;
    if (/^LUT_3D_SIZE/i.test(l)) size = parseInt(l.split(/\s+/)[1]); else if (/^LUT_1D_SIZE/i.test(l)) flat = parseInt(l.split(/\s+/)[1]);
    else if (/^DOMAIN_MIN/i.test(l)) three(l, min); else if (/^DOMAIN_MAX/i.test(l)) three(l, max);
    else if (/^LUT_\dD_INPUT_RANGE/i.test(l)) { const n = l.split(/\s+/).slice(1).map(Number); if (n.length > 1 && n.every(Number.isFinite)) { min.fill(n[0]); max.fill(n[1]); } }
    else if (/^[-+.\d]/.test(l)) { const n = l.split(/\s+/); if (n.length >= 3) v.push(+n[0], +n[1], +n[2]); }
  }
  const bad = () => new Error('This is not a colour table (.cube) that Epic Cut can read.');
  if (v.some((x) => !Number.isFinite(x))) throw bad();
  if (size >= 2 && size <= 129 && v.length >= size ** 3 * 3) return { size, data: Float32Array.from(v.slice(v.length - size ** 3 * 3)), min, max };
  if (flat >= 2 && flat <= 65536 && v.length >= flat * 3) {
    const n = SIZE, data = new Float32Array(n ** 3 * 3), at = (x: number, i: number) => { const q = (x / (n - 1)) * (flat - 1), a = Math.min(flat - 2, q | 0); return v[a * 3 + i] + (v[a * 3 + 3 + i] - v[a * 3 + i]) * (q - a); };
    let o = 0; for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { data[o++] = at(x, 0); data[o++] = at(y, 1); data[o++] = at(z, 2); }
    return { size: n, data, min, max };
  }
  throw bad();
};
