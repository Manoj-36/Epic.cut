// Works out a small network step by step, in the order of its file: the one that draws the outline. The sums are done by
// net.c; everything else here only moves numbers. With this the cut-out needs no general runtime on a processor.
import type { Desk, Net, Node1, Out } from './net.ts';

type Val = { at: number; d: number[] }; // where it lies, and its sizes
type N = Node1;
const count = (d: number[]) => d.reduce((a, b) => a * b, 1), wide = (a: number[], b: number[]) => { const n = Math.max(a.length, b.length), A = [...Array(n - a.length).fill(1), ...a], B = [...Array(n - b.length).fill(1), ...b]; return { A, B, d: A.map((x, i) => (x === 1 ? B[i] : x)) }; };
const steps = (d: number[]) => { const s = new Array<number>(d.length); let k = 1; for (let i = d.length - 1; i >= 0; i--) { s[i] = d[i] === 1 ? 0 : k; k *= d[i]; } return s; };
const PAIRS = ['Add', 'Mul', 'Sub', 'Div', 'Greater', 'Less', 'GreaterOrEqual', 'And'];
const ONE: Record<string, (x: number) => number> = { Relu: (x) => (x > 0 ? x : 0), Sin: Math.sin, Cos: Math.cos, Sigmoid: (x) => 1 / (1 + Math.exp(-x)) };

export const graphOf = (desk: Desk, net: Net, wanted: string[]): ((feeds: Record<string, { data: ArrayLike<number>; dims: readonly number[] }>) => Out) => {
  const f = desk.f, fixed = new Map<string, Val>(), known = (n: string) => net.has(n), nodes = net.nodes.filter((n) => !n.out.every(known)), uses = new Map<string, N[]>(), last = new Map<string, number>();
  for (const n of nodes) for (const i of n.in) uses.set(i, [...(uses.get(i) ?? []), n]);
  const fix = (name: string): Val => { let v = fixed.get(name); if (!v) { const x = net.num(name); v = { at: desk.room(x.length + 8), d: net.dims(name) }; desk.see(v.at, x.length).set(x); fixed.set(name, v); } return v; };
  /** Weights stand ready in panels: from K numbers to C. */
  const ready = new Map<N, { at: number; C: number }>(), panels = (n: N, w: Float32Array, C: number, K: number, b: Float32Array | null, turned: boolean) => { const C8 = (C + 7) & ~7; if (C8 !== C) { const z = new Float32Array(C8 * K); for (let c = 0; c < C; c++) for (let k = 0; k < K; k++) z[turned ? k * C8 + c : c * K + k] = w[turned ? k * C + c : c * K + k]; w = z; } ready.set(n, { at: desk.panels(w, C8, K, b, turned), C: C8 }); };
  const skip = new Set<N>(), bell = new Map<N, string>(); // a rounding (gelu) comes as five steps
  for (const n of nodes) if (n.op === 'Div') { const e = uses.get(n.out[0])?.[0]; if (e?.op !== 'Erf') continue; const a = uses.get(e.out[0])![0], m = uses.get(a.out[0])![0], h = uses.get(m.out[0])![0]; for (const q of [e, a, m, h]) skip.add(q); bell.set(n, h.out[0]); }
  for (const n of nodes) {
    if (n.op === 'Gemm') { const [C, K] = net.dims(n.in[1]); panels(n, net.num(n.in[1]), C, K, n.in[2] ? net.num(n.in[2]) : null, false); }
    else if (n.op === 'MatMul' && known(n.in[1])) { const [K, C] = net.dims(n.in[1]); panels(n, net.num(n.in[1]), C, K, null, true); }
    else if (n.op === 'Conv') { const [C, c, h, w] = net.dims(n.in[1]); if (h !== w || h !== (n.at.strides as number[])[0]) throw new Error('a step of an unknown kind: Conv'); panels(n, net.num(n.in[1]), C, c * h * w, net.num(n.in[2]), false); }
    else if (n.op === 'ConvTranspose') { const [K, C, h, w] = net.dims(n.in[1]); if (h !== 2 || w !== 2) throw new Error('a step of an unknown kind: ConvTranspose'); const b = net.num(n.in[2]); panels(n, net.num(n.in[1]), C * 4, K, Float32Array.from({ length: C * 4 }, (_, i) => b[i >> 2]), true); }
    for (const x of n.in) if (known(x)) { if (!ready.has(n)) fix(x); }
  }
  nodes.forEach((n, i) => { for (const x of n.in) last.set(x, i); }); for (const [d, r] of bell) if (wanted.includes(r)) last.set(d.in[0], 1e9); for (const w of wanted) last.set(w, 1e9);
  // Room is given back after the last step that needs it and used again, by size. Asking for more may move all of it: `see` only after `room`.
  const free = new Map<number, number[]>(), size = new Map<number, number>(), held = new Map<number, number>();
  const room = (d: number[]): Val => { const n = Math.ceil((count(d) + 8) / 64) * 64, at = free.get(n)?.pop() ?? desk.room(n); size.set(at, n); held.set(at, 0); return { at, d }; };
  const done = (at: number) => { const n = size.get(at)!; let l = free.get(n); if (!l) free.set(n, (l = [])); l.push(at); };
  let deskT = 0, most = 0; const spare = (n: number) => { if (n > most) { most = n; deskT = desk.room(n); } return deskT; };

  return (feeds) => {
    const vals = new Map<string, Val>(), get = (name: string): Val => vals.get(name) ?? fix(name), see = (v: Val) => desk.see(v.at, count(v.d)), nums = (name: string) => Array.from(see(get(name)));
    const set = (name: string, v: Val) => { vals.set(name, v); if (held.has(v.at)) held.set(v.at, held.get(v.at)! + 1); };
    const drop = (name: string) => { const v = vals.get(name); if (!v || !held.has(v.at)) return; const k = held.get(v.at)! - 1; held.set(v.at, k); vals.delete(name); if (!k) { held.delete(v.at); done(v.at); } };
    for (const [k, x] of Object.entries(feeds)) { const v = room([...x.dims]); see(v).set(x.data); set(k, v); }
    nodes.forEach((n, step) => {
      if (!skip.has(n)) {
        const a = get(n.in[0]), out = n.out[0]; let y: Val;
        const w = ready.get(n);
        if (bell.has(n)) { y = room(a.d); see(y).set(see(a)); f.gelu(count(a.d), y.at); set(bell.get(n)!, y); }
        else if (PAIRS.includes(n.op)) { // sizes that go the same way are taken as one
          const b = get(n.in[1]), op = PAIRS.indexOf(n.op), { A, B, d } = wide(a.d, b.d), runs: { n: number; i: number; j: number }[] = []; y = room(d);
          for (let k = 0; k < d.length; k++) if (d[k] > 1) { const i = +(A[k] > 1), j = +(B[k] > 1), z = runs.at(-1); if (z && z.i === i && z.j === j) z.n *= d[k]; else runs.push({ n: d[k], i, j }); }
          const e = runs.pop() ?? { n: 1, i: 1, j: 1 }; let ka = e.i ? e.n : 1, kb = e.j ? e.n : 1; const by = runs.reverse().map((r) => { const q = { n: r.n, a: r.i ? ka : 0, b: r.j ? kb : 0 }; if (r.i) ka *= r.n; if (r.j) kb *= r.n; return q; }), at = by.map(() => 0);
          for (let k = 0, p = 0, q = 0, all = count(d); k < all; k += e.n) { f.pair(op, e.n, a.at + p * 4, e.i, b.at + q * 4, e.j, y.at + k * 4); for (let l = 0; l < by.length; l++) { p += by[l].a; q += by[l].b; if (++at[l] < by[l].n) break; p -= by[l].a * by[l].n; q -= by[l].b * by[l].n; at[l] = 0; } }
          set(out, y);
        } else if (ONE[n.op]) { y = room(a.d); const p = see(a), o = see(y), g = ONE[n.op]; if (n.op === 'Relu') for (let k = 0; k < o.length; k++) o[k] = p[k] > 0 ? p[k] : 0; else for (let k = 0; k < o.length; k++) o[k] = g(p[k]); set(out, y); }
        else if (n.op === 'Gemm' || (n.op === 'MatMul' && w)) { const K = a.d.at(-1)!, C = n.op === 'Gemm' ? net.dims(n.in[1])[0] : net.dims(n.in[1])[1], m = count(a.d) / K; y = room([...a.d.slice(0, -1), C]);
          if (w!.C === C) f.gemm(0, m, K, C, a.at, w!.at, y.at); else { const t = spare(m * w!.C); f.gemm(0, m, K, w!.C, a.at, w!.at, t); const z = desk.see(t, m * w!.C), o = see(y); for (let r = 0; r < m; r++) for (let c = 0; c < C; c++) o[r * C + c] = z[r * w!.C + c]; } set(out, y); }
        else if (n.op === 'MatMul') { const b = get(n.in[1]), K = a.d.at(-1)!, C = b.d.at(-1)!, m = a.d.at(-2)!, { A, B, d } = wide(a.d.slice(0, -2), b.d.slice(0, -2)), many = count(d); if (count(A) !== many || count(B) !== many) throw new Error('a step of an unknown kind: MatMul');
          y = room([...d, m, C]); const t = spare((C + 8) * (K + 49)); for (let i = 0; i < many; i++) f.times(m, K, C, a.at + i * m * K * 4, b.at + i * K * C * 4, t, y.at + i * m * C * 4); set(out, y); }
        else if (n.op === 'Transpose') { const p = n.at.perm as number[], s = steps(a.d), d = p.map((i) => a.d[i]), z = p.map((i) => s[i]); while (d.length < 4) { d.unshift(1); z.unshift(0); } y = room(p.map((i) => a.d[i])); f.perm(d[0], d[1], d[2], d[3], z[0], z[1], z[2], z[3], a.at, y.at); set(out, y); }
        else if (n.op === 'Reshape') { const s = nums(n.in[1]), d = s.map((x, i) => (x === 0 ? a.d[i] : x)), hole = d.indexOf(-1); if (hole >= 0) d[hole] = -count(a.d) / count(d); set(out, { at: a.at, d }); }
        else if (n.op === 'Unsqueeze') { const d = [...a.d]; for (const i of nums(n.in[1])) d.splice(i, 0, 1); set(out, { at: a.at, d }); }
        else if (n.op === 'Cast') set(out, { at: a.at, d: a.d });
        else if (n.op === 'LayerNormalization') { y = room(a.d); const C = a.d.at(-1)!; f.norm(count(a.d) / C, C, a.at, get(n.in[1]).at, get(n.in[2]).at, y.at, (n.at.epsilon as number) ?? 1e-5); set(out, y); }
        else if (n.op === 'Softmax') { y = room(a.d); const C = a.d.at(-1)!; f.shares(count(a.d) / C, C, a.at, y.at); set(out, y); }
        else if (n.op === 'Clip') { const lo = n.in[1] ? nums(n.in[1])[0] : -Infinity, hi = n.in[2] ? nums(n.in[2])[0] : Infinity; y = room(a.d); f.clip(count(a.d), a.at, lo, hi, y.at); set(out, y); }
        else if (n.op === 'Conv') { const [, c, H, W] = a.d, s = (n.at.strides as number[])[0], C = net.dims(n.in[1])[0], h = H / s, v = W / s, K = c * s * s, m = h * v; y = room([1, C, h, v]); const t = spare(m * K + 64 + m * w!.C), z = t + ((m * K + 15) & ~15) * 4; f.cut(c, H, W, s, a.at, t);
          f.gemm(0, m, K, w!.C, t, w!.at, z); f.perm(1, 1, C, m, 0, 0, 1, w!.C, z, y.at); set(out, y); }
        else if (n.op === 'ConvTranspose') { const [, K, h, v] = a.d, C = net.dims(n.in[1])[1], m = h * v; y = room([1, C, h * 2, v * 2]); const t = spare(m * K + 64 + m * C * 4), z = t + ((m * K + 15) & ~15) * 4; f.perm(1, 1, m, K, 0, 0, 1, m, a.at, t); f.gemm(0, m, K, C * 4, t, w!.at, z); f.paste(C, h, v, z, y.at); set(out, y); }
        else if (n.op === 'Gather') { const ax = (n.at.axis as number) ?? 0, iv = get(n.in[1]), pre = count(a.d.slice(0, ax)), post = count(a.d.slice(ax + 1)), len = a.d[ax]; y = room([...a.d.slice(0, ax), ...iv.d, ...a.d.slice(ax + 1)]); const idx = see(iv), p = see(a), o = see(y); let k = 0; for (let i = 0; i < pre; i++) for (const q of idx) { const s = (i * len + (q < 0 ? q + len : q)) * post; o.set(p.subarray(s, s + post), k); k += post; } set(out, y); }
        else if (n.op === 'Concat') { const vs = n.in.map(get), r = vs[0].d.length, ax = ((n.at.axis as number) + r) % r, d = [...vs[0].d]; d[ax] = vs.reduce((s, v) => s + v.d[ax], 0); y = room(d); const o = see(y), pre = count(d.slice(0, ax)); let k = 0; for (let i = 0; i < pre; i++) for (const v of vs) { const l = count(v.d.slice(ax)); o.set(see(v).subarray(i * l, i * l + l), k); k += l; } set(out, y); }
        else if (n.op === 'Slice') { const [s, e, ax, by] = [1, 2, 3, 4].map((i) => (n.in[i] ? nums(n.in[i])[0] : i === 4 ? 1 : 0)); if (by !== 1) throw new Error('a step of an unknown kind: Slice'); const len = a.d[ax], from = s < 0 ? s + len : Math.min(s, len), to = Math.min(e < 0 ? e + len : e, len), pre = count(a.d.slice(0, ax)), post = count(a.d.slice(ax + 1)), d = [...a.d]; d[ax] = to - from; y = room(d); const p = see(a), o = see(y); for (let i = 0; i < pre; i++) o.set(p.subarray((i * len + from) * post, (i * len + to) * post), i * d[ax] * post); set(out, y); }
        else if (n.op === 'ArgMax') { const C = a.d.at(-1)!, m = count(a.d) / C; y = room(a.d.slice(0, -1)); const p = see(a), o = see(y); for (let i = 0; i < m; i++) { let b = 0; for (let c = 1; c < C; c++) if (p[i * C + c] > p[i * C + b]) b = c; o[i] = b; } set(out, y); }
        else if (n.op === 'ReduceSum') { const ax = nums(n.in[1]).map((x) => (x + a.d.length) % a.d.length).sort(); if (ax[0] + ax.length !== a.d.length) throw new Error('a step of an unknown kind: ReduceSum'); const d = a.d.slice(0, ax[0]), m = count(d), l = count(a.d) / m; y = room(d); const o = see(y); for (let i = 0; i < m; i++) o[i] = f.total(l, a.at + i * l * 4); set(out, y); }
        else if (n.op === 'Where') { const c = nums(n.in[0]), p = nums(n.in[1]), q = nums(n.in[2]); if (Math.max(c.length, p.length, q.length) > 1) throw new Error('a step of an unknown kind: Where'); y = room(a.d); see(y)[0] = c[0] ? p[0] : q[0]; set(out, y); }
        else throw new Error(`a step of an unknown kind: ${n.op}`);
      }
      for (const x of new Set(n.in)) if (last.get(x) === step) drop(x);
    });
    const res: Out = {}; for (const w of wanted) { const v = get(w); res[w] = { data: see(v).slice(), dims: v.d }; }
    for (const k of [...vals.keys()]) drop(k);
    return res;
  };
};
