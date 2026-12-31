// The two heavy networks of the cut-out, worked out by our own small program (net.c) instead of the general runtime. On a
// processor that takes half the time: a few pixels go through several steps while they are close by, and numbers that
// count nothing are left out. The files are the same ones; only what these two networks need of the format is read here.
import { type Few, fewOf } from './few.ts';
interface Tens { dims: number[]; type: number; raw: Uint8Array }
export interface Node1 { op: string; in: string[]; out: string[]; at: Record<string, number | number[]> }
export interface Net { nodes: Node1[]; num: (name: string) => Float32Array; dims: (name: string) => number[]; has: (name: string) => boolean }

/** Reads the nodes and numbers of a network file. */
export const readNet = (file: Uint8Array): Net => {
  const text = new TextDecoder(), v = new DataView(file.buffer, file.byteOffset, file.byteLength);
  /** A number of any length and where the next thing starts. Below zero it takes ten bytes, more than a plain number holds exactly. */
  const long = (i: number): [number, number] => { let n = 0, m = 1; const a = i; for (;;) { const c = file[i++]; n += (c & 127) * m; if (c < 128) break; m *= 128; } if (i - a > 7) { let v = 0n; for (let k = i - 1; k >= a; k--) v = (v << 7n) | BigInt(file[k] & 127); n = Number(BigInt.asIntN(64, v)); } return [n, i]; };
  const fields = (a: number, b: number, f: (no: number, from: number, to: number, val: number) => void) => {
    let i = a; const vary = () => { const q = long(i); i = q[1]; return q[0]; };
    while (i < b) { const k = vary(), no = Math.floor(k / 8), w = k % 8; if (w === 0) { const x = vary(); f(no, i, i, x); } else if (w === 2) { const n = vary(); f(no, i, i + n, n); i += n; } else if (w === 5) { f(no, i, i + 4, v.getFloat32(i, true)); i += 4; } else if (w === 1) { f(no, i, i + 8, 0); i += 8; } else throw new Error('not a network file'); }
  };
  const str = (a: number, b: number) => text.decode(file.subarray(a, b)), list = (l: number[], a: number, b: number, x: number) => { if (a === b) l.push(x); else for (let i = a; i < b;) { const [n, z] = long(i); i = z; l.push(n); } };
  const nodes: Node1[] = [], num = new Map<string, Tens>(), from = new Map<string, Node1>();
  fields(0, file.length, (no, a, b) => { if (no !== 7) return; fields(a, b, (no, a, b) => {
    if (no === 5) { const t: Tens = { dims: [], type: 0, raw: new Uint8Array() }; let name = ''; fields(a, b, (no, a, b, x) => { if (no === 1) list(t.dims, a, b, x); else if (no === 2) t.type = x; else if (no === 8) name = str(a, b); else if (no === 9) t.raw = file.subarray(a, b); }); num.set(name, t); }
    if (no === 1) { const n: Node1 = { op: '', in: [], out: [], at: {} }; fields(a, b, (no, a, b) => { if (no === 1) n.in.push(str(a, b)); else if (no === 2) n.out.push(str(a, b)); else if (no === 4) n.op = str(a, b); else if (no === 5) { let k = '', one: number | null = null; const l: number[] = []; fields(a, b, (no, a, b, x) => { if (no === 1) k = str(a, b); else if (no === 2) one = x; else if (no === 3) one = x; else if (no === 8) list(l, a, b, x); }); n.at[k] = l.length ? l : one ?? 0; } }); nodes.push(n); from.set(n.out[0], n); }
  }); });
  const root = (name: string): Tens | undefined => num.get(name) ?? (['Cast', 'DequantizeLinear'].includes(from.get(name)?.op ?? '') ? root(from.get(name)!.in[0]) : undefined);
  const get = (name: string): Float32Array => {
    const t = num.get(name); if (!t) { const n = from.get(name); if (n?.op === 'Cast') return get(n.in[0]); if (n?.op !== 'DequantizeLinear') throw new Error(`no numbers called ${name}`); const x = get(n.in[0]), s = get(n.in[1]), z = n.in[2] ? get(n.in[2]) : null, d = root(name)!.dims, ax = s.length > 1 ? ((n.at.axis as number) ?? 1) : 0, after = d.slice(ax + 1).reduce((a, b) => a * b, 1); return x.map((q, i) => { const k = s.length > 1 ? Math.floor(i / after) % s.length : 0; return (q - (z?.[k] ?? 0)) * s[k]; }); }
    const b = t.raw.slice(), n = t.dims.reduce((a, b) => a * b, 1); if (t.type === 1) return new Float32Array(b.buffer); if (t.type === 3) return Float32Array.from(new Int8Array(b.buffer)); if (t.type === 2 || t.type === 9) return Float32Array.from(b); if (t.type === 6) return Float32Array.from(new Int32Array(b.buffer)); if (t.type === 7) return Float32Array.from(new BigInt64Array(b.buffer), Number);
    if (t.type === 10) { const u = new Uint16Array(b.buffer), out = new Float32Array(n); for (let i = 0; i < n; i++) { const h = u[i], e = (h >> 10) & 31, m = h & 1023; out[i] = (h & 0x8000 ? -1 : 1) * (e ? (1 + m / 1024) * 2 ** (e - 15) : m * 2 ** -24); } return out; }
    throw new Error(`numbers of kind ${t.type}`);
  };
  return { nodes, num: get, dims: (name) => root(name)?.dims ?? [], has: (name) => !!root(name) };
};

type F = (...a: number[]) => number;
/** The program with its memory. Places in it are byte addresses; everything that stays is put down first. */
export class Desk {
  f: Record<string, F>; private mem: WebAssembly.Memory; private at: number;
  private constructor(i: WebAssembly.Instance) { this.f = i.exports as unknown as Record<string, F>; this.mem = i.exports.memory as WebAssembly.Memory; this.at = this.f.heap(); }
  static async open(program: BufferSource | WebAssembly.Module) { const r = await WebAssembly.instantiate(program as BufferSource, {}); return new Desk((r as unknown as WebAssembly.WebAssemblyInstantiatedSource).instance ?? (r as unknown as WebAssembly.Instance)); }
  room(floats: number) { const a = this.at; this.at += (floats * 4 + 63) & ~63; if (this.f.grow(this.at) < 0) throw new Error('out of memory'); return a; }
  see(at: number, floats: number) { return new Float32Array(this.mem.buffer, at, floats); }
  bytes(at: number, n: number) { return new Int8Array(this.mem.buffer, at, n); }
  put(x: Float32Array) { const a = this.room(x.length); this.see(a, x.length).set(x); return a; }
  /** Weights of `rows` outputs by `cols` inputs (or the other way round when `turned`) as panels with their offsets. */
  panels(w: Float32Array, C: number, K: number, b: Float32Array | null, turned = false) { const a = this.room(C * (K + 1)), p = this.see(a, C * (K + 1)); let i = 0; for (let c = 0; c < C; c += 8) { for (let d = 0; d < 8; d++) p[i++] = b?.[c + d] ?? 0; for (let k = 0; k < K; k++) for (let d = 0; d < 8; d++) p[i++] = turned ? w[k * C + c + d] : w[(c + d) * K + k]; } return a; }
}

export type Out = Record<string, { data: Float32Array; dims: number[] }>;
/** Left, top, right and bottom of a part of the picture, in steps of 32 pixels. */
export type Part = readonly [number, number, number, number];
/** The first network: a picture of size by size pixels to three maps of what is where. With `part` it looks only there; all around it the maps are those of plain grey. */
export const eyesOf = (d: Desk, net: Net, size: number): ((px: Uint8ClampedArray | Uint8Array, part?: Part | null) => Out) => {
  type Step = (s: { x: number; y: number; w: number; h: number }) => void; // x: the picture so far, y: room for the next, w: pixels across, h: down
  const steps: Step[] = [], conv = net.nodes.map((n, i) => ({ n, i })).filter(({ n }) => n.op === 'Conv'), pad = d.room(1024), f = d.f, big = d.room((size / 2) ** 2 * 24 + 64), big2 = d.room((size / 2) ** 2 * 24 + 64), t = d.room(96 * 1024), side: Record<string, { at: number; w: number; h: number; C: number }> = {}; let C = 3;
  const W = (n: Node1) => net.dims(n.in[1]), pan = (n: Node1) => { const [o, k, h, w] = W(n), q = net.num(n.in[1]); if (h === 1) return d.panels(q, o, k, net.num(n.in[2])); const K = k * h * w, z = new Float32Array(q.length); for (let c = 0; c < o; c++) for (let i = 0; i < k; i++) for (let p = 0; p < h * w; p++) z[c * K + p * k + i] = q[c * K + i * h * w + p]; return d.panels(z, o, K, net.num(n.in[2])); };
  const swap = (s: { x: number; y: number }) => { [s.x, s.y] = [s.y, s.x]; }, grown = (n: Node1) => { // three by three, one by one and the pixel itself, all in one
    const q = net.num(n.in[1]), k = q.length / 9, w = new Float32Array(q.length + k); for (let c = 0; c < k; c++) for (let p = 0; p < 9; p++) w[p * k + c] = q[c * 9 + p]; w.set(net.num(n.in[2]), 9 * k); return w; };
  let necks = 0;
  for (let i = 0; i < conv.length; i++) { // the side ways first: what follows them changes the picture they start from
    if (W(conv[i].n)[0] !== 256) continue; const j = conv.findIndex((q) => q.n.in[0] === conv[i].n.in[0]); if (j < i) conv.splice(j, 0, ...conv.splice(i, conv[i + 1] && W(conv[i + 1].n)[1] === 256 ? 2 : 1)); }
  for (let i = 0; i < conv.length; i++) {
    const { n } = conv[i], [o, k, h] = W(n), g = n.at.group as number, by = (n.at.strides as number[])[0];
    if (g === 1 && h === 3) { const w = pan(n), c0 = C, round = net.nodes[conv[i].i + 1].op === 'Div'; steps.push((s) => { f.half(s.w, s.h, c0, o, s.x, w, s.y, t); swap(s); s.w /= 2; s.h /= 2; if (round) f.gelu(s.w * s.h * o, s.x); }); C = o; }
    else if (g > 1 && by === 2) { const w = d.put(grown(n)); steps.push((s) => { f.deep(3, s.w, s.h, o, 2, s.x, w, s.y, pad); swap(s); s.w /= 2; s.h /= 2; }); }
    else if (g > 1) { const w = grown(n), m = conv[++i].n, a = net.num(m.in[1]), b = net.num(m.in[2]); for (let c = 0; c < o; c++) { w[4 * o + c] += a[c] + 1; w[9 * o + c] += b[c]; } const at = d.put(w); steps.push((s) => { f.deep(3, s.w, s.h, o, 1, s.x, at, s.y, pad); swap(s); }); }
    else if (o === 256) { // two in a row are one: only what comes out at their end counts
      const w1 = net.num(n.in[1]), b1 = net.num(n.in[2]), C0 = C, name = `${necks++}`, last = conv[i + 1] && W(conv[i + 1].n)[1] === 256 ? conv[++i].n : null, D = last ? W(last)[0] : 256, scale = 2 ** necks * 2, at = d.room((size / scale) ** 2 * D); let w = w1, b = b1;
      if (last) { const w2 = net.num(last.in[1]); w = new Float32Array(D * C); b = net.num(last.in[2]); for (let c = 0; c < D; c++) for (let m = 0; m < 256; m++) { const q = w2[c * 256 + m]; b[c] += q * b1[m]; for (let k = 0; k < C; k++) w[c * C + k] += q * w1[m * C + k]; } }
      const z = d.panels(w, D, C, b); side[name] = { at, w: 0, h: 0, C: D }; steps.push((s) => { side[name].w = s.w; side[name].h = s.h; f.gemm(0, s.w * s.h, C0, D, s.x, z, at); }); }
    else if (k === C && o < C) { const a = pan(n), b = pan(conv[++i].n), m = d.room(C), y = d.room(C), c0 = C; steps.push((s) => { f.mean(s.w * s.h, c0, s.x, m); f.gemm(0, 1, c0, o, m, a, y); const q = d.see(y, o); for (let j = 0; j < o; j++) q[j] = Math.max(0, q[j]); f.gemm(0, 1, o, c0, y, b, m); const z = d.see(m, c0); for (let j = 0; j < c0; j++) z[j] = 1 / (1 + Math.exp(-z[j])); f.scale(s.w * s.h, c0, s.x, m); }); }
    else if (k === C && net.nodes[conv[i].i + 1].op === 'Div') { const a = pan(n), b = pan(conv[++i].n), c0 = C; steps.push((s) => f.mix(s.w * s.h, c0, o, s.x, s.x, a, b, t)); }
    else { const w = pan(n), c0 = C; steps.push((s) => { f.gemm(0, s.w * s.h, c0, o, s.x, w, s.y); swap(s); }); C = o; }
  }
  const MEAN = [0.485, 0.456, 0.406], STD = [0.229, 0.224, 0.225], out = d.room((size / 4) ** 2 * 32);
  let grey: Record<string, Float32Array> | null = null; // what each map says of plain grey
  /** From rows of the part to whole maps, one after the other. */
  const give = (k: string, part: Part | null) => {
    const s = side[k], n = size / (4 << +k); f.turn(s.w * s.h, s.C, s.at, out); const all = d.see(out, s.w * s.h * s.C); if (!part) return { data: all.slice(), dims: [1, s.C, n, n] };
    const y = new Float32Array(n * n * s.C), z = size / n, x0 = part[0] / z, y0 = part[1] / z; for (let c = 0; c < s.C; c++) { y.fill(grey![k][c], c * n * n, (c + 1) * n * n); for (let j = 0; j < s.h; j++) { const a = (c * s.h + j) * s.w; y.set(all.subarray(a, a + s.w), (c * n + y0 + j) * n + x0); } } return { data: y, dims: [1, s.C, n, n] };
  };
  const look = (px: Uint8ClampedArray | Uint8Array, [x0, y0, x1, y1]: Part) => {
    const w = x1 - x0, h = y1 - y0, x = d.see(big, w * h * 3), ch = px.length / (size * size); for (let c = 0; c < 3; c++) { const k = 1 / (255 * STD[c]), b = MEAN[c] / STD[c]; for (let j = 0, i = c; j < h; j++) for (let l = 0, o = ((y0 + j) * size + x0) * ch + c; l < w; l++, i += 3, o += ch) x[i] = px[o] * k - b; }
    const s = { x: big, y: big2, w, h }; for (const q of steps) q(s); f.twice(side[2].w, side[2].h, 256, side[2].at, side[3].at);
  };
  return (px, part = null) => {
    if (part && !grey) { const g = new Uint8Array(size * size * 3).map((_, i) => [124, 116, 104][i % 3]), m = Math.min(size, 160); look(g, [0, 0, m, m]); grey = {}; for (const k of ['0', '1', '2']) { const s = side[k]; grey[k] = d.see(s.at + ((s.h >> 1) * s.w + (s.w >> 1)) * s.C * 4, s.C).slice(); } }
    look(px, part ?? [0, 0, size, size]); return { feats0: give('0', part), feats1: give('1', part), feats2: give('2', part) };
  };
};

/** Which part of the asking places is worked out: all of them, or one of two halves that are put together between the two rounds. */
export interface Mind {
  /** `mem`, `pos`: m rows of 64, `at`: their places. Everything is given back in the same order of places as `feats`: 256 maps of side by side. */
  start(mem: Float32Array, pos: Float32Array, at: Int32Array): void;
  round(k: 0 | 1, x: Float32Array, from: number, to: number, few?: Few | null): Float32Array; // x: n rows of 256, the whole. Gives the rows from..to, or those that stand in `few` there
  first(feats: Float32Array): Float32Array; last(x: Float32Array): Float32Array;
}
/** The second network: what is remembered of earlier pictures, brought to the places of this one. */
export const mindOf = (d: Desk, net: Net, side: number, most = 4096): Mind => {
  const f = d.f, N = side * side, C = 256, H = 2048, known = (x: string) => net.dims(x).length > 0, two = (op: string) => net.nodes.filter((n) => n.op === op), next = (n: Node1) => net.nodes.find((q) => q.op === 'Add' && q.in.includes(n.out[0]))!, other = (n: Node1) => n.in.find((x) => known(x))!;
  const lin = two('Gemm').map((n) => ({ w: net.num(n.in[1]), b: net.num(n.in[2]), o: net.dims(n.in[1])[0], k: net.dims(n.in[1])[1] })), pan = (q: (typeof lin)[0]) => d.panels(q.w, q.o, q.k, q.b);
  const mm = two('MatMul').filter((n) => known(n.in[1])).map((n) => d.panels(net.num(n.in[1]), C, 64, net.num(other(next(n))), true)); // values 1, 2, then keys 1, 2
  const ln = two('LayerNormalization').map((n) => [d.put(net.num(n.in[1])), d.put(net.num(n.in[2]))]), big = two('Mul').filter((n) => n.in.some((x) => net.dims(x).length === 3 && net.dims(x)[1] === N)).map((n) => n.in.find((x) => net.dims(x)[1] === N)!), co = d.put(net.num(big[0])), si = d.put(net.num(big.find((x) => x !== big[0])!));
  const tab = two('Gather').map((n) => net.num(n.in[0])), place = net.num(other(two('Add').find((n) => n.in.some((x) => net.dims(x).length === 3 && net.dims(x)[1] === N))!));
  const L = [0, 1].map((r) => ({ q: pan(lin[r * 8]), k: pan(lin[r * 8 + 1]), v: pan(lin[r * 8 + 2]), o: pan(lin[r * 8 + 3]), q2: pan(lin[r * 8 + 4]), o2: pan(lin[r * 8 + 5]), w1: pan(lin[r * 8 + 6]), w2: (() => { const { w, b } = lin[r * 8 + 7], z = new Float32Array(H * C + C); for (let c = 0; c < C; c++) for (let h = 0; h < H; h++) z[h * C + c] = w[c * H + h]; z.set(b, H * C); return d.put(z); })(), n: ln.slice(r * 3, r * 3 + 3) }));
  const X = d.room(N * C), Y = d.room(N * C), Q = d.room(N * C), Z = d.room(N * C), cs = d.room(N * C), ss = d.room(N * C), K = d.room((N + 8) * C + N), V = d.room(N * C), mV = [0, 1].map(() => d.room(most * C)), mK = [0, 1].map(() => d.room(most * (C + 1))), mt = d.room(most * C), mc = d.room(most * C), ms = d.room(most * C), mi = d.room(most * 64), t = d.room(37 * most + 24 * H), NEAR = 1e-4; let M = 0;
  return {
    start(mem, pos, at) {
      M = at.length; if (M > most) throw new Error('too much to remember'); const a = d.see(mc, M * C), b = d.see(ms, M * C); for (let i = 0; i < M; i++) { a.set(tab[0].subarray(at[i] * C, at[i] * C + C), i * C); b.set(tab[1].subarray(at[i] * C, at[i] * C + C), i * C); }
      d.see(mi, M * 64).set(mem); for (const r of [0, 1]) f.gemm(0, M, 64, C, mi, mm[r], mV[r]); const z = d.see(mi, M * 64); for (let i = 0; i < z.length; i++) z[i] += pos[i];
      for (const r of [0, 1]) { f.gemm(0, M, 64, C, mi, mm[2 + r], mt); f.spin(M, C, mt, mc, ms, 0.25, mt); f.panels(M, C, mt, mK[r]); }
    },
    first(feats) { const x = new Float32Array(N * C); for (let c = 0; c < C; c++) for (let i = 0; i < N; i++) x[i * C + c] = feats[c * N + i] + place[i * C + c]; return x; },
    round(r, x, from, to, few) {
      const l = L[r], n = to - from, m = few?.rows.length ?? N, at = (p: number) => p + from * C * 4; let co1 = co, si1 = si; d.see(X, N * C).set(x);
      if (few) { // only some places ask and answer: their rows are put side by side
        const x = d.see(X, N * C); few.rows.forEach((k, i) => x.copyWithin(i * C, k * C, k * C + C)); for (const [p, z] of [[co, cs], [si, ss]]) { const a = d.see(p, N * C), b = d.see(z, m * C); few.rows.forEach((k, i) => b.set(a.subarray(k * C, k * C + C), i * C)); } co1 = cs; si1 = ss;
      }
      f.norm(m, C, X, l.n[0][0], l.n[0][1], Y, 1e-5); const o = at(X), cn = at(co1), sn = at(si1);
      f.gemm(0, n, C, C, at(Y), l.q, Q); f.spin(n, C, Q, cn, sn, 0.25, Q); f.gemm(0, m, C, C, Y, l.k, Z); f.spin(m, C, Z, co1, si1, 0.25, Z); f.panels(m, C, Z, K); f.gemm(0, m, C, C, Y, l.v, V);
      if (few) { const k = d.see(K, (m + 8) * (C + 1)); few.worth.forEach((w, i) => { k[(i >> 3) * 8 * (C + 1) + (i & 7)] = w; }); }
      f.gather(n, m, C, Q, K, V, NEAR, t, Z); f.gemm(1, n, C, C, Z, l.o, o); f.norm(n, C, o, l.n[1][0], l.n[1][1], Y, 1e-5);
      f.gemm(0, n, C, C, Y, l.q2, Q); f.spin(n, C, Q, cn, sn, 0.25, Q); f.gather(n, M, C, Q, mK[r], mV[r], NEAR, t, Z); f.gemm(1, n, C, C, Z, l.o2, o);
      f.norm(n, C, o, l.n[2][0], l.n[2][1], Y, 1e-5); f.wide(n, C, H, Y, o, l.w1, l.w2, t); return d.see(o, n * C).slice();
    },
    last(x) { d.see(X, N * C).set(x); f.norm(N, C, X, ln[6][0], ln[6][1], Y, 1e-5); f.turn(N, C, Y, Z); return d.see(Z, N * C).slice(); },
  };
};

/** The third network: what later pictures need to know of this one, from its map and the outline found in it: 512 rows of 64 and their places. */
export const keepOf = (d: Desk, net: Net, side: number): ((feats: Float32Array, mask: Float32Array, byHand: boolean, near?: Uint8Array | null) => { tokens: Float32Array; pos: Float32Array }) => {
  const f = d.f, N = side * side, C = 256, G = 256, D = 64, k = side / 16, S = side * 4, known = (x: string) => net.dims(x).length > 0, two = (op: string) => net.nodes.filter((n) => n.op === op), tiny = 1e-6;
  const conv = two('Conv'), W = (n: Node1) => net.dims(n.in[1]), flat = (n: Node1) => d.panels(net.num(n.in[1]), W(n)[0], W(n)[1], net.num(n.in[2])), near = (n: Node1) => { const [o, c] = W(n), q = net.num(n.in[1]), z = new Float32Array(q.length); for (let a = 0; a < o; a++) for (let i = 0; i < c; i++) for (let p = 0; p < 9; p++) z[a * c * 9 + p * c + i] = q[a * c * 9 + i * 9 + p]; return d.panels(z, o, 9 * c, net.num(n.in[2])); };
  const each = (n: Node1) => { const q = net.num(n.in[1]), o = W(n)[0], a = q.length / o, z = new Float32Array(q.length + o); for (let c = 0; c < o; c++) for (let p = 0; p < a; p++) z[p * o + c] = q[c * a + p]; z.set(net.num(n.in[2]), q.length); return d.put(z); };
  // In the order of the file: the map's own step, the outline in four steps, the two joined, twice a wide look around, and the way out.
  const [c0, m1, m2, m3, m4, m5, w1, w2, last] = conv, look = flat(c0), rough = each(m1), half2 = near(m2), half3 = near(m3), half4 = near(m4), join = flat(m5), wide = [each(w1), each(w2)], out = flat(last);
  const ln = two('LayerNormalization').map((n) => [d.put(net.num(n.in[1])), d.put(net.num(n.in[2]))]), ge = two('Gemm').map((n) => d.panels(net.num(n.in[1]), net.dims(n.in[1])[0], net.dims(n.in[1])[1], net.num(n.in[2])));
  const mm = two('MatMul').filter((n) => known(n.in[1])).map((n) => { const [a, b] = net.dims(n.in[1]); return d.panels(net.num(n.in[1]), b, a, null, true); }), ask = two('MatMul').filter((n) => known(n.in[0])).map((n) => d.put(net.num(n.in[0])));
  const adds = two('Add').map((n) => n.in.find((x) => known(x) && net.dims(x).at(-1) === D)).filter((x): x is string => !!x), place = d.put(net.num(adds[0])), g0 = net.num(adds.find((x) => net.dims(x).length === 3 && net.dims(x)[0] === 1)!), l0 = net.num(adds.find((x) => net.dims(x).length === 3 && net.dims(x)[0] === G)!);
  const gone = net.nodes.find((n) => n.out[0] === 'tokens_pos')!, pos = net.num(gone.in[0]).slice(0, 2 * G * D);
  const pad = d.room(1024), A = d.room(S * S * 16), B = d.room(S * S * 16), X = d.room(N * C), Y = d.room(N * C), Z = d.room(N * C), F = d.room(N * D), P = d.room(N * D), Q = d.room(N * D), K = d.room((N + 8) * D + N), V = d.room(N * D), K2 = d.room((N + 8) * D + N), V2 = d.room(N * D), wK = d.room(G * (k * k + 8) * (D + 1)), wV = d.room(N * D), wK2 = d.room(G * (k * k + 8) * (D + 1)), wV2 = d.room(N * D), g = d.room(G * D), l = d.room(G * D), a = d.room(G * D), b = d.room(G * D), c = d.room(G * D), t = d.room(37 * (N + 8) + 24 * 1024), sK = d.room((G + 8) * (D + 1)), T = d.room(S * S * 4), q = Math.sqrt(1 / 8), kk = k * k, panel = ((kk + 7) & ~7) * (D + 1) * 4;
  const norm = (i: number, n: number, x: number, y: number) => f.norm(n, D, x, ln[i][0], ln[i][1], y, 1e-5), times = (w: number, n: number, x: number, y: number) => f.gemm(0, n, D, D, x, mm[w], y), small = (at: number, n: number, z = q) => { const v = d.see(at, n); for (let i = 0; i < n; i++) v[i] *= z; };
  const ffn = (i: number, w: number, x: number) => { norm(i, G, x, a); f.mix(G, D, C, a, x, mm[w], mm[w + 2], t); };
  /** What the windows' own askers take from the few places of their window. */
  const own = (asks: number, keys: number, vals: number, w: number) => { for (let i = 0; i < G; i++) f.gather(1, kk, D, asks + i * D * 4, keys + i * panel, vals + i * kk * D * 4, 1e-7, t, b + i * D * 4); f.gemm(1, G, D, D, b, mm[w], l); };
  return (feats, mask, byHand, near) => {
    const few = near ? fewOf(near) : null; d.see(Z, N * C).set(feats); f.turn(C, N, Z, Y); f.gemm(0, N, C, C, Y, look, X);
    d.see(B, S * S).set(mask); f.large(S, B, byHand ? 1 : 0, A, T); f.rough(S * 4, A, rough, B); let w = S * 2; const step = (i: number, C0: number, C1: number, h: number, x: number, y: number) => { f.norm(w * w, C0, x, ln[i][0], ln[i][1], x, tiny); f.gelu(w * w * C0, x); f.half(w, w, C0, C1, x, h, y, t); w /= 2; };
    step(0, 4, 16, half2, B, A); step(1, 16, 64, half3, A, B); step(2, 64, 256, half4, B, A); f.norm(N, C, A, ln[3][0], ln[3][1], A, tiny); f.gelu(N * C, A); f.gemm(1, N, C, C, A, join, X);
    for (const i of [0, 1]) { f.deep(7, side, side, C, 1, X, wide[i], Y, pad); f.norm(N, C, Y, ln[4 + i][0], ln[4 + i][1], Y, tiny); if (!few) { f.mix(N, C, 1024, Y, X, ge[i * 2], ge[i * 2 + 1], t); continue; }
      const { rows } = few, x = d.see(X, N * C), y = d.see(Y, N * C), a = d.see(A, N * C); for (let j = 0; j < rows.length; j++) { const k = rows[j] * C; y.copyWithin(j * C, k, k + C); a.set(x.subarray(k, k + C), j * C); } f.mix(rows.length, C, 1024, Y, A, ge[i * 2], ge[i * 2 + 1], t); x.set(few.fill(x, d.see(A, N * C))); }
    f.gemm(0, N, C, D, X, out, F);
    // Two sets of askers: 256 that look everywhere, and one for each of 256 windows.
    const v = d.see(F, N * D), p = d.see(P, N * D); for (let i = 0, o = 0; i < 16; i++) for (let j = 0; j < 16; j++) for (let y = 0; y < k; y++) for (let x = 0; x < k; x++, o += D) { const at = ((i * k + y) * side + j * k + x) * D; p.set(v.subarray(at, at + D), o); }
    const far = (i: number, w: number, keys: number, vals: number) => { norm(i, N, F, Q); times(w, N, Q, Y); times(w + 1, N, Q, vals); const pl = d.see(place, N * D), y = d.see(Y, N * D), u = d.see(vals, N * D); for (let i = 0; i < y.length; i++) { y[i] = (y[i] + pl[i]) * q; u[i] += pl[i]; } f.panels(N, D, Y, keys); };
    const close = (i: number, w: number, keys: number, vals: number) => { norm(i, N, P, Q); times(w, N, Q, Y); times(w + 1, N, Q, vals); small(Y, N * D); for (let i = 0; i < G; i++) f.panels(kk, D, Y + i * kk * D * 4, keys + i * panel); };
    far(6, 0, K, V); far(7, 2, K2, V2); close(8, 4, wK, wV); close(9, 6, wK2, wV2); d.see(g, G * D).set(g0); d.see(l, G * D).set(l0);
    f.gather(G, N, D, ask[0], K, V, 1e-7, t, b); f.gemm(1, G, D, D, b, mm[8], g); own(ask[1], wK, wV, 9);
    const self = (i: number, w: number, o: number, x: number, all: boolean) => { norm(i, G, x, a); if (!all) { times(w + 2, G, a, b); f.gemm(1, G, D, D, b, mm[o], x); return; } times(w, G, a, c); small(c, G * D); times(w + 1, G, a, b); small(b, G * D); f.panels(G, D, b, sK); times(w + 2, G, a, Q); f.gather(G, G, D, c, sK, Q, 1e-7, t, b); f.gemm(1, G, D, D, b, mm[o], x); };
    ffn(10, 10, g); ffn(11, 11, l); self(12, 14, 20, g, true); self(13, 17, 21, l, false); ffn(14, 22, g); ffn(15, 23, l);
    norm(16, G, g, a); times(26, G, a, c); small(c, G * D); f.gather(G, N, D, c, K2, V2, 1e-7, t, b); f.gemm(1, G, D, D, b, mm[29], g); norm(17, G, l, a); times(27, G, a, c); small(c, G * D); own(c, wK2, wV2, 28);
    ffn(18, 30, l); ffn(19, 31, g); self(20, 34, 40, l, false); self(21, 37, 41, g, true); ffn(22, 42, l); ffn(23, 43, g); norm(24, G, g, a); norm(25, G, l, b);
    const tokens = new Float32Array(2 * G * D); tokens.set(d.see(a, G * D)); tokens.set(d.see(b, G * D), G * D); return { tokens, pos };
  };
};
