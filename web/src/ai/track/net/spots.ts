// The two networks behind dots.ts (LocoTrack, tools/convert_dots.py), worked out by our own program (net.c). `see` turns a picture into
// three grids of rows; `step` says for every look how far its place should move.
import type { Desk, Net } from './net.ts';

/** What the network made of one picture, in three grids: 32, 64 and 128 cells a side, in 8 bits, each row SHARP long. */
export interface Grid { side: number; ch: number; v: Int8Array }
export const SIDE = 256, SHARP = 200; // no number of a row of length 1 that matters is cut off
export const GRIDS: [side: number, ch: number][] = [[32, 256], [64, 128], [128, 64]];
export interface Spots { see(picture: Uint8ClampedArray): Grid[]; mark(rows: Float32Array[]): (at: Float32Array[], looks: number, rest: Float32Array, apart: Float32Array) => Float32Array }

/** The numbers a square of 3 by 3 weights gives each of the 36 sums. */
const G = [[1 / 4, 0, 0], [-1 / 6, -1 / 6, -1 / 6], [-1 / 6, 1 / 6, -1 / 6], [1 / 24, 1 / 12, 1 / 6], [1 / 24, -1 / 12, 1 / 6], [0, 0, 1]];
export const spotsOf = (d: Desk, net: Net): Spots => {
  const f = d.f, num = (n: string) => net.num(n), N = 128 * 128 * 64, t = d.room(36 * 12 * 512 + 36 * 256), few = d.room(24 * 9 * 256); let x = d.room(N), y = d.room(N), z = d.room(N), first = 0;
  type Step = (W: number) => void; const steps: Step[] = [], E = 'resnet_torch.';
  /** Any filter that is not 3 by 3 pixel for pixel: weights by output, input, row, column. */
  const plain = (name: string, C: number, D: number, k: number) => { const w = num(name), q = new Float32Array(w.length), n = k * k; for (let o = 0; o < D; o++) for (let c = 0; c < C; c++) for (let p = 0; p < n; p++) q[(o * n + p) * C + c] = w[(o * C + c) * n + p]; return d.panels(q, D, n * C, null); };
  const square = (name: string, C: number, D: number) => {
    const w = num(name), at = d.room(36 * D * (C + 1)), q = new Float32Array(36 * D * C); for (let i = 0; i < C * D; i++) for (let v = 0; v < 6; v++) for (let u = 0; u < 6; u++) { let s = 0; for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) s += G[v][a] * G[u][b] * w[i * 9 + a * 3 + b]; q[(v * 6 + u) * C * D + i] = s; }
    const m = d.see(at, 36 * D * (C + 1)); let i = 0; for (let k = 0; k < 36; k++) for (let o = 0; o < D; o += 8) { i += 8; for (let c = 0; c < C; c++) for (let e = 0; e < 8; e++) m[i++] = q[k * C * D + (o + e) * C + c]; } return at;
  };
  const w0 = plain(`${E}initial_conv.weight.w`, 3, 64, 7), keep: Grid[] = GRIDS.map(([side, ch]) => ({ side, ch, v: new Int8Array(side * side * ch) })), small = d.room(N / 4);
  let C = 64, W = 128;
  [[64, 1, 2], [128, 2, 1], [256, 2, -1], [256, 1, 0]].forEach(([D, by, grid], g) => { for (let b = 0; b < 2; b++) {
    const p = `${E}block_groups.${g}.blocks.${b}.`, step = b ? 1 : by, c = C, w = W, s = w / step, n = w * w, m = s * s, a1 = d.put(num(`${p}bn_0.weight`)), a0 = d.put(num(`${p}bn_0.bias`)), b1 = d.put(num(`${p}bn_1.weight`)), b0 = d.put(num(`${p}bn_1.bias`));
    const side = b ? 0 : plain(`${p}proj_conv.weight.w`, c, D, 1), one = step === 1 ? square(`${p}conv_0.weight.w`, c, D) : plain(`${p}conv_0.weight.w`, c, D, 3), two = square(`${p}conv_1.weight.w`, D, D);
    steps.push(() => {
      f.even(n, c, x, a1, a0, y, t); if (side) { if (step === 1) f.gemm(0, n, c, D, y, side, x); else f.patch(1, step, 0, w, c, D, y, side, x, few); } // from here on x is the side way
      if (step === 1) f.square(w, c, D, y, one, z, t); else f.patch(3, step, 0, w, c, D, y, one, z, few);
      f.even(m, D, z, b1, b0, z, t); f.square(s, D, D, z, two, y, t); f.plus(m * D, x, y);
      if (b && grid >= 0) { const o = keep[grid]; f.whole(m, D, x, SHARP, small); o.v = d.bytes(small, m * D).slice(); }
    }); C = D; W = s;
  } });

  const M = 'torch_pips_mixer.', most = 48, line = (n: string, K: number, D: number, rows = D) => d.panels(num(`${n}.weight.w`).subarray(0, rows * K), D, K, num(`${n}.bias`).slice(0, rows)), T = [1, 0, 2]; // the order the network was taught in
  const tops = T.map((_, l) => [0, 1].map((i) => { const p = `cmdtop.${l}.conv.${i}.`, w = num(`${p}0.weight.w`), [C, D, k] = i ? [64, 128, 2] : [49, 64, 5], q = new Float32Array(w.length); for (let o = 0; o < D; o++) for (let c = 0; c < C; c++) for (let e = 0; e < k * k; e++) q[(o * k * k + e) * C + c] = w[(o * C + c) * k * k + e]; return { w: d.panels(q, D, k * k * C, num(`${p}0.bias`)), g: d.put(num(`${p}1.weight`)), b: d.put(num(`${p}1.bias`)) }; }));
  const into = line(`${M}input_proj`, 854, 256), out = line(`${M}output_proj`, 256, 8, 4), pair = (n: string) => [d.put(num(`${M}${n}.weight`)), d.put(num(`${M}${n}.bias`))], end = pair('transformer.ln_out'), H = num(`${M}transformer.layers.0.dense.0.bias`).length;
  const laps = [0, 1, 2].map((k) => { const p = `${M}transformer.layers.${k}.`, l = (n: string) => line(`${p}attn.${n}_proj`, 256, 256); return { n1: pair(`transformer.layers.${k}.layer_norm1`), n2: pair(`transformer.layers.${k}.layer_norm2`), q: l('query'), k: l('key'), v: l('value'), o: l('final'), a: line(`${p}dense.0`, 256, H), b: line(`${p}dense.2`, H, 256) }; });
  const rowsAt = d.room(49 * 256), like = d.room(2 * 2401), lt = d.room(49 * 56), c1 = d.room(4 * 64), all = d.room(most * 856), h = d.room(most * 256), e = d.room(most * 256), [Q, K, V, S] = [0, 1, 2, 3].map(() => d.room(most * 256)), ft = d.room(24 * Math.max(H, 25 * 49)), ap = d.room(4 * most * most), res = d.room(most * 8), marks = GRIDS.map(([, c]) => d.room(56 * (c + 1)));
  first = x;
  return {
    see(picture) {
      x = first; const p = d.see(y, picture.length), n = SIDE * SIDE; for (let i = 0, k = 0; i < n; i++) for (let c = 0; c < 3; c++) p[k++] = picture[c * n + i] / 127.5 - 1;
      f.patch(7, 2, 2, SIDE, 3, 64, y, w0, x, few); for (const s of steps) s(0); return keep.map((g) => ({ ...g }));
    },
    mark(rows) {
      const p = rows.map((r, l) => { d.see(rowsAt, r.length).set(r); f.panels(49, GRIDS[l][1], rowsAt, marks[l]); return d.see(marks[l], 56 * (GRIDS[l][1] + 1)).slice(); });
      return (at, looks, rest, apart) => {
        if (looks > most) throw new Error('too many looks'); p.forEach((m, l) => d.see(marks[l], m.length).set(m));
        for (let i = 0; i < looks; i++) {
          const a = all + i * 854 * 4, r = d.see(a, 854); r.set(rest.subarray(i * 86, i * 86 + 2)); r.set(rest.subarray(i * 86 + 2, i * 86 + 86), 770);
          T.forEach((l, k) => { const n = 49 * GRIDS[l][1]; d.see(rowsAt, n).set(at[l].subarray(i * n, i * n + n)); f.alike(GRIDS[l][1], rowsAt, marks[l], like, like + 2401 * 4, lt);
            for (let j = 0; j < 2; j++) { const [u, w] = tops[k], o = a + (2 + k * 256 + j * 128) * 4; f.patch(5, 4, 1, 7, 49, 64, like + j * 2401 * 4, u.w, c1, ft); f.bunch(1, 4, 64, c1, u.g, u.b); f.gemm(0, 1, 256, 128, c1, w.w, S); f.bunch(1, 1, 128, S, w.g, w.b); d.see(o, 128).set(d.see(S, 128)); } });
        }
        f.gemm(0, looks, 854, 256, all, into, h); d.see(ap, apart.length).set(apart);
        for (const s of laps) { f.norm(looks, 256, h, s.n1[0], s.n1[1], e, 1e-5); f.gemm(0, looks, 256, 256, e, s.q, Q); f.gemm(0, looks, 256, 256, e, s.k, K); f.gemm(0, looks, 256, 256, e, s.v, V); f.heed(looks, Q, K, V, ap, S, ft); f.gemm(1, looks, 256, 256, S, s.o, h); f.norm(looks, 256, h, s.n2[0], s.n2[1], e, 1e-5); f.mix(looks, 256, H, e, h, s.a, s.b, ft); }
        f.norm(looks, 256, h, end[0], end[1], e, 1e-5); f.gemm(0, looks, 256, 8, e, out, res); const o = new Float32Array(looks * 4), q = d.see(res, looks * 8); for (let i = 0; i < looks; i++) o.set(q.subarray(i * 8, i * 8 + 4), i * 4); return o;
      };
    },
  };
};
