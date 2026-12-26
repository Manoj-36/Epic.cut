// The shape of a person, 256 by 256, from the network of the small body tracker: only the steps that lead to it, worked out by net.c.
// It takes about as long as finding the movement between two pictures, and hardly any memory.
import type { Desk, Net, Node1 } from './net.ts';

interface Map1 { at: number; w: number; C: number }
export const bodyOf = (d: Desk, net: Net): ((px: Uint8ClampedArray | Uint8Array, bright?: number) => Uint8Array) => {
  const f = d.f, from = new Map(net.nodes.map((n) => [n.out[0], n])), need = new Set<Node1>(), walk = (name: string) => { const n = from.get(name); if (!n || net.has(name) || need.has(n)) return; need.add(n); n.in.forEach(walk); };
  walk('Identity_2'); const nodes = net.nodes.filter((n) => need.has(n)), same = new Map<string, string>(), real = (s: string): string => (same.has(s) ? real(same.get(s)!) : s), last = new Map<string, number>(), steps: (() => void)[] = [];
  // Rims, turns and new names change nothing that counts here: a pixel outside is zero for every sum.
  for (const n of nodes) if (['Pad', 'Transpose', 'Reshape', 'Cast'].includes(n.op)) same.set(n.out[0], n.in[0]); else if (n.op === 'Clip') same.set(n.out[0], n.in[0]);
  nodes.forEach((n, i) => { if (!same.has(n.out[0])) for (const x of n.in) last.set(real(x), i); });
  const S = 256, free = new Map<number, number[]>(), room = (w: number, C: number): Map1 => { const n = w * w * C; return { at: free.get(n)?.pop() ?? d.room(n + 16), w, C }; }, vals = new Map<string, Map1>(), zero = d.room(1024);
  const clips = new Set(nodes.filter((n) => n.op === 'Clip').map((n) => real(n.in[0]))), input = d.room(S * S * 3 + 16); vals.set(net.nodes.length ? 'input_1' : '', { at: input, w: S, C: 3 });
  const deep = (w: Float32Array, b: Float32Array, C: number, k: number) => { const z = new Float32Array(C * (k * k + 1)); for (let c = 0; c < C; c++) for (let p = 0; p < k * k; p++) z[p * C + c] = w[c * k * k + p]; z.set(b, C * k * k); return d.put(z); };
  let out: Map1 | null = null;
  nodes.forEach((n, i) => {
    if (same.has(n.out[0])) return; const x = vals.get(real(n.in[0]))!, name = n.out[0]; let y: Map1;
    if (n.op === 'Add') { const z = vals.get(real(n.in[1]))!; y = room(x.w, x.C); const m = x.w * x.w * x.C, a = y.at; steps.push(() => { f.pair(0, m, x.at, 1, z.at, 1, a); }); }
    else if (n.op === 'Resize') { y = room(x.w * 2, x.C); const a = y.at; steps.push(() => { f.soft(x.w, x.C, x.at, a); }); }
    else if (n.op === 'Conv') {
      const [o, k, h] = net.dims(n.in[1]), w = net.num(n.in[1]), b = net.num(n.in[2]), by = ((n.at.strides as number[]) ?? [1])[0], g = (n.at.group as number) ?? 1; y = room(x.w / by, o === 1 ? 8 : o); const a = y.at, m = y.w * y.w;
      if (g > 1) { const p = deep(w, b, o, h); steps.push(() => { f.deep(h, x.w, x.w, o, by, x.at, p, a, zero); }); }
      else if (h === 1) { const p = d.panels(w, o, k, b); steps.push(() => { f.gemm(0, m, k, o, x.at, p, a); }); }
      else if (o === 1) { const p = deep(w, new Float32Array(k), k, h), q = b[0]; out = { ...y, C: k }; steps.push(() => { f.deep(h, x.w, x.w, k, 1, x.at, p, a, zero); const s = d.see(a, m * k); for (let i = 0, j = 0; i < m; i++) { let v = q; for (let c = 0; c < k; c++) v += s[j++]; s[i] = v; } }); }
      else { const z = new Float32Array(w.length); for (let c = 0; c < o; c++) for (let i = 0; i < k; i++) for (let p = 0; p < 9; p++) z[c * k * 9 + p * k + i] = w[c * k * 9 + i * 9 + p]; const p = d.panels(z, o, k * 9, b), t = d.room(24 * 9 * k + 64); steps.push(() => { f.half(x.w, x.w, k, o, x.at, p, a, t); }); }
    } else throw new Error(`a step of an unknown kind: ${n.op}`);
    if (clips.has(name)) { const m = y.w * y.w * y.C, a = y.at; steps.push(() => { f.clip(m, a, 0, 6, a); }); }
    vals.set(name, y); for (const q of new Set(n.in.map(real))) if (last.get(q) === i) { const v = vals.get(q); if (v && v.at !== input) { const l = free.get(v.w * v.w * v.C); if (l) l.push(v.at); else free.set(v.w * v.w * v.C, [v.at]); } }
  });
  return (px, bright = 1) => {
    const a = d.see(input, S * S * 3); for (let i = 0, o = 0; o < a.length; i += 4) for (let c = 0; c < 3; c++) a[o++] = Math.min(1, (px[i + c] / 255) * bright);
    for (const s of steps) s(); const m = new Uint8Array(S * S), q = d.see(out!.at, S * S); for (let i = 0; i < m.length; i++) m[i] = q[i] > 6 ? 255 : q[i] < -6 ? 0 : 255 / (1 + Math.exp(-q[i])) + 0.5; return m;
  };
};
