// Segment Anything for a whole clip: tap in one or several pictures, then follow through the others.
// Works with onnxruntime-web (WebGPU or WASM) and any of the model folders of cutout/v2 (README there; docs/cutout.md).
//   see(pixels)            the heavy part, once per picture
//   tap(seen, marks...)    only the small decoder: any number of points, so every further tap is cheap
//   next(seen, thing)      a picture without marks, found from memory
//   keep(seen, thing, result, t) what later pictures remember of this one
// Things that hang apart from the main object (a stick, a bag on a strap) are followed as a second Thing: they share see(),
// and the outlines are joined at the end (the larger score wins). As part of the main object they get lost after a few pictures.
// Everything here is in window pixels (0..size); Window below says which part of the picture the window shows.
const MEAN = [0.485, 0.456, 0.406], STD = [0.229, 0.224, 0.225], PTRS = 16;

/** rgba (or rgb) bytes as the encoder wants them. */
export const numbers = (px, size, ch = 4) => {
  const n = size * size, a = new Float32Array(3 * n);
  for (let c = 0; c < 3; c++) {
    const s = 1 / (255 * STD[c]), b = MEAN[c] / STD[c];
    for (let i = 0, j = c, o = c * n; i < n; i++, j += ch) a[o + i] = px[j] * s - b;
  }
  return a;
};

/** Numbers with their sizes, as the runtime's own kind, where there is no runtime. */
class Plain { constructor(type, data, dims) { this.type = type; this.data = data; this.dims = dims; } async getData() { return this.data; } dispose() {} }

/** The memory of one followed object: pictures marked by hand and the last ones that were followed. */
export class Thing { marked = []; past = []; }

export class Cutout {
  /** load(name) returns the bytes of a file of the model folder. `memory` = how many earlier pictures are looked at (2 to 7).
   *  `own(load, size)`: does all of it with a program of its own (net/hands.ts), without the general runtime: `ort` may be null then. */
  static async create(ort, load, options = {}, memory, own) {
    const c = new Cutout(); c.ort = ort ?? { Tensor: Plain };
    c.k = JSON.parse(new TextDecoder().decode(await load('constants.json')));
    c.size = c.k.size; c.side = c.size / 4; c.memory = memory ?? c.k.memory ?? 7;
    // what only another model reads stays on the graphics card
    const gpu = JSON.stringify(options.executionProviders ?? '').includes('webgpu') ? { preferredOutputLocation: 'gpu-buffer' } : {};
    const open = async (name, more) => ort.InferenceSession.create(await load(name + '.onnx'), { extra: { session: { disable_quant_qdq: '1' } }, ...options, ...more }); // unpacks the 8-bit weights once, at loading, not in every run
    if (own) c.own = await own(load, c.size); else c.encoder = await open('encoder', { ...gpu, freeDimensionOverrides: { size: c.size } });
    if (own) c.decoder = { run: async (x) => Object.fromEntries(Object.entries(c.own.draw(x)).map(([k, v]) => [k, c.#t(v.data, v.dims)])), release: () => {} }; else c.decoder = await open('decoder');
    if (!own) { c.remember = await open('memory-encoder'); c.attend = await open('memory-attention', gpu); }
    c.none = c.#t(new Float32Array(c.side * c.side), [1, 1, c.side, c.side]);
    return c;
  }
  async release() { this.own?.close(); for (const s of [this.encoder, this.decoder, this.remember, this.attend]) await s?.release(); }
  #t(data, dims, type = 'float32') { return new this.ort.Tensor(type, data, dims); }

  /** rgba (or rgb) bytes of the window, stretched to size x size */
  /** `after`: the picture before is still to be found (`next`); only counts where two are at work. */
  /** The oldest picture that still waits its turn is needed now. */
  hurry() { this.own?.hurry?.(); }
  async see(px, ch = 4, after = 0) {
    if (this.own) { const r = await this.own.see(px, after); return Object.fromEntries(Object.entries(r).map(([k, v]) => [k, this.#t(v.data, v.dims)])); }
    return this.encoder.run({ pixels: this.#t(numbers(px, this.size, ch), [1, 3, this.size, this.size]) });
  }
  /** WebGPU keeps results on the graphics card: hand them back when a picture is done with. */
  free(seen) { for (const k in seen) seen[k].dispose?.(); }

  /** points [[x, y]...], labels 1 keep, 0 leave out, 2 and 3 corners of a frame. `prior` = mask of the answer before (or null).
   *  Give the `thing` for a correction on a later picture: then the answer also knows what was followed so far. */
  async tap(seen, points, labels, prior = null, thing = null) {
    const feats2 = thing?.marked.length ? await this.#recall(seen, thing) : await this.#fresh(seen);
    return this.#decode(seen, feats2, points.flat(), labels, prior, labels.filter((l) => l >= 0).length <= 1);
  }
  /** `aside`: 1 and up for the second thing and those after it, which another part may follow meanwhile. `busy`: how many are followed aside while this one is. */
  async next(seen, thing, aside = 0, busy = 0) {
    if (!aside || !this.own?.nextBy) return this.#decode(seen, await this.#recall(seen, thing, busy), [0, 0], [-1], null, true);
    const side = this.side; return this.#answer(await this.own.nextBy(aside - 1, seen, this.#memory(thing), { points: { data: new Float32Array(2), dims: [1, 1, 1, 2] }, labels: { data: Int32Array.of(-1), dims: [1, 1, 1] }, prior: { data: new Float32Array(side * side), dims: [1, 1, side, side] }, use_prior: { data: new Float32Array(1), dims: [1] }, multi: { data: Float32Array.of(1), dims: [1] } }));
  }

  /** Remember a picture. t = its number in the order of following; byHand = it was marked by a person. */
  async keep(seen, thing, r, t, byHand = false, aside = false) { // aside: in another part, while this one does something else
    const g = this.side; let m;
    if (this.own) m = { t, ...(aside && this.own.keepBy ? await this.own.keepBy(seen.feats2.data, r.mask, byHand) : this.own.keep(seen.feats2.data, r.mask, byHand)), pointer: r.pointer };
    else {
      const feed = { feats2: seen.feats2, mask: this.#t(r.mask, [1, 1, g, g]), from_click: this.#t(Float32Array.of(byHand ? 1 : 0), [1]) };
      if (this.remember.inputNames.includes('score')) feed.score = this.#t(Float32Array.of(r.score), [1]); // SAM 2.1 only
      const e = await this.remember.run(feed); m = { t, tokens: await e.tokens.getData(true), pos: await e.tokens_pos.getData(true), pointer: r.pointer };
    }
    if (byHand) thing.marked = [...thing.marked.filter((x) => x.t !== t), m];
    else { thing.past.push(m); if (thing.past.length >= PTRS) thing.past.shift(); }
  }

  async #fresh(seen) {
    const d = Float32Array.from(await seen.feats2.getData()), n = d.length / 256;
    for (let c = 0; c < 256; c++) { const v = this.k.noMem[c]; for (let i = c * n; i < (c + 1) * n; i++) d[i] += v; }
    return this.#t(d, seen.feats2.dims);
  }
  #memory(thing) {
    const { tokens: S, tpos, ptrpos, places, none } = this.k, { marked, past } = thing, n = past.length;
    const pictures = marked.map((m) => [0, m]);
    for (let o = Math.min(this.memory - 1, n); o >= 1; o--) pictures.push([o, past[n - o]]);
    const pointers = marked.map((m) => [Math.min(n + 1, PTRS - 1), m]);
    for (let o = 1; o <= n && o < PTRS; o++) pointers.push([o, past[n - o]]);
    const M = pictures.length * S + pointers.length * 4, mem = new Float32Array(M * 64), pos = new Float32Array(M * 64), at = new Int32Array(M).fill(none);
    let k = 0;
    for (const [o, m] of pictures) {
      const tp = tpos[(o + 6) % 7]; mem.set(m.tokens, k * 64); at.set(places, k);
      for (let i = 0, p = k * 64; i < S * 64; i++) pos[p + i] = m.pos[i] + tp[i & 63];
      k += S;
    }
    for (const [o, m] of pointers) { mem.set(m.pointer, k * 64); for (let i = 0; i < 4; i++) pos.set(ptrpos[o], (k + i) * 64); k += 4; }
    return { M, mem, pos, at };
  }
  async #recall(seen, thing, busy = 0) {
    const { M, mem, pos, at } = this.#memory(thing);
    if (this.own) return this.#t(await this.own.recall(seen.feats2.data, mem, pos, at, busy), [1, 256, this.size / 16, this.size / 16]);
    const r = await this.attend.run({ feats2: seen.feats2, memory: this.#t(mem, [1, M, 64]), memory_pos: this.#t(pos, [1, M, 64]), memory_index: this.#t(at, [M], 'int32') });
    return r.conditioned;
  }
  async #decode(seen, feats2, points, labels, prior, several) {
    const n = labels.length, g = this.side;
    const r = await this.decoder.run({
      feats0: seen.feats0, feats1: seen.feats1, feats2, points: this.#t(Float32Array.from(points), [1, 1, n, 2]), labels: this.#t(Int32Array.from(labels), [1, 1, n], 'int32'),
      prior: prior ? this.#t(prior, [1, 1, g, g]) : this.none, use_prior: this.#t(Float32Array.of(prior ? 1 : 0), [1]), multi: this.#t(Float32Array.of(several ? 1 : 0), [1]),
    });
    if (feats2 !== seen.feats2) feats2.dispose?.();
    return this.#answer(r);
  }
  async #answer(r) {
    const g = this.side, take = async (x) => (x.getData ? x.getData(true) : x.data);
    // mask: side x side scores, above 0 = object. score: above 0 = it is in the picture. sure: 0..1, how good the outline is by the model's own guess.
    return { mask: await take(r.mask), side: g, score: (await take(r.score))[0], sure: (await take(r.iou))[0], pointer: await take(r.pointer) };
  }
}

/** Which part of the picture the model looks at. Stands still and jumps only when the object needs it. */
export class Window {
  constructor(w, h, { size = 1.6, room = 1.2, loose = 2.2, least = 128 } = {}) { Object.assign(this, { w, h, size, room, loose, least, long: Math.max(w, h) / size }); this.whole(); }
  whole() { this.x0 = 0; this.y0 = 0; this.x1 = this.w; this.y1 = this.h; this.side = Math.max(this.w, this.h); this.cx = this.w / 2; this.cy = this.h / 2; }
  #place() {
    const w = Math.min(this.side, this.w), h = Math.min(this.side, this.h);
    this.x0 = Math.min(Math.max(this.cx - w / 2, 0), this.w - w); this.y0 = Math.min(Math.max(this.cy - h / 2, 0), this.h - h); this.x1 = this.x0 + w; this.y1 = this.y0 + h;
  }
  /** box = [x0, y0, x1, y1] in picture pixels */
  around(box, long = Math.max(box[2] - box[0], box[3] - box[1])) { this.long = long; this.cx = (box[0] + box[2]) / 2; this.cy = (box[1] + box[3]) / 2; this.side = Math.max(this.size * long, this.least); this.#place(); }
  /** Box of the object in the picture before, or null when it was not found: then the whole picture is searched. */
  follow(box) {
    if (!box) { const { long } = this; this.whole(); this.side *= 2; this.long = long; return; }
    const shows = Math.max(box[2] - box[0], box[3] - box[1]), cut = box[0] < 4 || box[1] < 4 || box[2] > this.w - 4 || box[3] > this.h - 4;
    // cut off by the picture's border it is larger than what shows: only a slow shrink, or it is lost when it comes back in
    this.long = cut ? Math.max(shows, this.long * 0.97) : shows;
    const gap = (this.room - 1) / 2 * shows;
    const tight = Math.max(0, box[0] - gap) < this.x0 || Math.max(0, box[1] - gap) < this.y0 || Math.min(this.w, box[2] + gap) > this.x1 || Math.min(this.h, box[3] + gap) > this.y1;
    if (tight || (this.side > this.loose * this.long && this.side > this.least * 1.3)) this.around(box, this.long);
  }
  /** picture pixels to window pixels, for points */
  into(x, y, size) { return [(x - this.x0) * size / (this.x1 - this.x0), (y - this.y0) * size / (this.y1 - this.y0)]; }
  /** Box of a mask in picture pixels: pieces under 2% of the largest one do not count. */
  box(mask, side) {
    const seen = new Uint8Array(side * side), stack = new Int32Array(side * side), pieces = [];
    for (let s = 0; s < seen.length; s++) {
      if (seen[s] || mask[s] <= 0) continue;
      let n = 1, area = 0, a = side, b = side, c = 0, d = 0; stack[0] = s; seen[s] = 1;
      while (n) {
        const i = stack[--n], x = i % side, y = (i - x) / side; area++;
        if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > d) d = y;
        for (const j of [x ? i - 1 : -1, x < side - 1 ? i + 1 : -1, i - side, i + side]) if (j >= 0 && j < seen.length && !seen[j] && mask[j] > 0) { seen[j] = 1; stack[n++] = j; }
      }
      pieces.push([area, a, b, c + 1, d + 1]);
    }
    if (!pieces.length) return null;
    const most = Math.max(...pieces.map((p) => p[0])), big = pieces.filter((p) => p[0] > most * 0.02);
    const kx = (this.x1 - this.x0) / side, ky = (this.y1 - this.y0) / side;
    return [this.x0 + Math.min(...big.map((p) => p[1])) * kx, this.y0 + Math.min(...big.map((p) => p[2])) * ky, this.x0 + Math.max(...big.map((p) => p[3])) * kx, this.y0 + Math.max(...big.map((p) => p[4])) * ky];
  }
}
