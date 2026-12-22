// A small spelling model: how likely each letter is after the few before it, in one language. It costs no
// noticeable time and corrects much of what a CTC model, which knows sounds and not words, writes wrongly.
//
// File ".eclm": "ECLM", length of a JSON header { order, symbols, sizes }, the header, then for each run length n
// two sorted lists of fingerprints (chances, and what it costs to fall back to a shorter run), as gaps of 7 bits per
// byte behind a 4-byte length, then all their values, one byte each, in sixteenths.

export class Spelling {
  private order: number;
  private id: Map<string, number>;
  private keys: Uint32Array[] = [];
  private vals: Uint8Array[] = [];
  constructor(b: Uint8Array) {
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    if (b.length < 8 || dv.getUint32(0, true) !== 0x4d4c4345) throw new Error('This is not a spelling file.');
    const hl = dv.getUint32(4, true), h = JSON.parse(new TextDecoder().decode(b.subarray(8, 8 + hl))) as { order: number; symbols: string[]; sizes: number[] };
    this.order = h.order; this.id = new Map(h.symbols.map((s, i) => [s, i]));
    let o = 8 + hl;
    for (const n of h.sizes) { const k = new Uint32Array(n); o += 4; for (let i = 0, p = 0; i < n; i++) { let v = 0, m = 1, c; do { c = b[o++]; v += (c & 127) * m; m *= 128; } while (c & 128); k[i] = p += v; } this.keys.push(k); }
    for (const n of h.sizes) { this.vals.push(b.subarray(o, o + n)); o += n; }
  }
  /** Fingerprint of n symbols. */
  static print(ids: number[], from: number, n: number) {
    let h = Math.imul(n, 0x9e3779b1) >>> 0;
    for (let i = from; i < from + n; i++) { h = Math.imul(h ^ ids[i], 0x01000193) >>> 0; h = (h ^ (h >>> 15)) >>> 0; }
    h = Math.imul(h, 0x85ebca6b) >>> 0; return (h ^ (h >>> 13)) >>> 0;
  }
  private find(list: number, h: number) {
    const k = this.keys[list]; let a = 0, b = k.length - 1;
    while (a <= b) { const m = (a + b) >> 1, x = k[m]; if (x === h) return this.vals[list][m] / 16; if (x < h) a = m + 1; else b = m - 1; }
    return -1;
  }
  /** Symbols of a token, or null when it holds something this language's spelling knows nothing about. A letter with a dot below counts as two. */
  symbols(s: string): number[] | null { const a = [...s.normalize('NFC').toLowerCase()].map((c) => this.id.get(c)); return a.length && !a.includes(undefined) ? (a as number[]) : null; }
  /** Logarithm of the chance of the last symbol after the ones before it. */
  chance(ids: number[]) {
    const L = ids.length; let lost = 0;
    for (let n = Math.min(this.order, L); n >= 1; n--) {
      const p = this.find(2 * (n - 1), Spelling.print(ids, L - n, n)); if (p >= 0) return -lost - p;
      if (n > 1) { const q = this.find(2 * (n - 1) + 1, Spelling.print(ids, L - n, n - 1)); if (q >= 0) lost += q; }
    }
    return -lost - 12;
  }
  /** What a token adds to a text that ends in `before`: its chance, weighed, and a bonus that makes up for longer texts being less likely. */
  add(before: number[], token: number[] | null, w: Weights): { after: number[]; score: number } {
    if (!token) return { after: [SPACE], score: w.bonus - w.weight * 2.5 };
    let after = before, score = w.bonus;
    for (const id of token) { after = [...(after.length >= this.order ? after.slice(after.length - this.order + 1) : after), id]; score += w.weight * this.chance(after); }
    return { after, score };
  }
}
export interface Weights { weight: number; bonus: number }
/** Symbol 1 of every spelling file is the space. A text begins as if after one. */
export const SPACE = 1;
