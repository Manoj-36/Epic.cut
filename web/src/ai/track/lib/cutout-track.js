// Points on an object in one picture, then the same object in the following ones. Works with onnxruntime-web (WebGPU or WASM).
// The caller chooses which part of a picture the model sees, how long a picture's features are kept, and what is remembered.
const MEAN = [0.485, 0.456, 0.406], STD = [0.229, 0.224, 0.225];
const KEEP = 7, PTRS = 16;                       // frames of mask memory, frames of object memory
export class CutoutTracker {
  /** ort = the onnxruntime-web module; load(name) returns an ArrayBuffer or URL for a file of this folder */
  static async create(ort, load, sessionOptions = {}, stay = false) {
    const t = new CutoutTracker(); t.ort = ort;
    t.k = JSON.parse(new TextDecoder().decode(await load('constants.json'))); t.size = t.k.size; t.grid = t.size / 16;
    const on = names => (stay ? { ...sessionOptions, preferredOutputLocation: Object.fromEntries(names.map(n => [n, 'gpu-buffer'])) } : sessionOptions); // stay: what only feeds the next step never leaves the graphics chip
    const mk = async (n, names = []) => ort.InferenceSession.create(await load(n + '.onnx'), on(names));
    t.ve = await mk('vision_encoder', ['feats0', 'feats1', 'feats2', 'pos2']); t.md = await mk('mask_decoder'); t.me = await mk('memory_encoder'); t.ma = await mk('memory_attention', ['conditioned']);
    t.reset(); return t;
  }
  reset() { this.conds = []; this.hist = []; }
  /** Gives back the room a picture's features take on the graphics chip. */
  free(f) { for (const k in f) f[k]?.dispose?.(); }
  close() { for (const s of [this.ve, this.md, this.me, this.ma]) void s?.release?.(); }
  /** rgba or rgb bytes of size x size */
  pixels(px, ch = 4) {
    const n = this.size * this.size, a = new Float32Array(3 * n);
    for (let c = 0; c < 3; c++) { const m = MEAN[c], s = 1 / (255 * STD[c]), b = m / STD[c]; for (let i = 0, j = c, o = c * n; i < n; i++, j += ch) a[o + i] = px[j] * s - b; }
    return new this.ort.Tensor('float32', a, [1, 3, this.size, this.size]);
  }
  /** What the model sees in a picture. Good for any number of tries. */
  async see(px, ch) { return { ...(await this.ve.run({ pixels: this.pixels(px, ch) })) }; }
  async #decode(f, feats2, pts, labels) {
    const T = this.ort.Tensor, n = labels.length;
    return this.md.run({ feats0: f.feats0, feats1: f.feats1, feats2, points: new T('float32', Float32Array.from(pts), [1, 1, n, 2]), labels: new T('int32', Int32Array.from(labels), [1, 1, n]) });
  }
  async #remember(f, r, click) {
    const e = await this.me.run({ feats2: f.feats2, mask: new this.ort.Tensor('float32', r.mask, r.raw.mask.dims), from_click: new this.ort.Tensor('float32', new Float32Array([click ? 1 : 0]), [1]) });
    return { mem: await e.tokens.getData(), pos: await e.tokens_pos.getData(), ptr: await r.raw.pointer.getData() };
  }
  /** Points on a picture in model pixels: label 1 = keep, 0 = leave out, a box is two points with labels 2 and 3. Nothing is remembered. */
  async point(f, points, labels) {
    if (!f.raw) { const d = (f.raw = Float32Array.from(await f.feats2.getData())), g = this.grid * this.grid; for (let c = 0; c < 256; c++) for (let i = c * g; i < (c + 1) * g; i++) d[i] += this.k.noMem[c]; }
    return this.#out(await this.#decode(f, new this.ort.Tensor('float32', f.raw, f.feats2.dims), points.flat(), labels));
  }
  /** From here on the object is what `r`, an answer of point(), says it is. Up to two earlier marks stay in mind. */
  async start(f, r) { this.hist = []; this.conds = [await this.#remember(f, r, true), ...this.conds.slice(0, 2)]; }
  /** Every following picture. */
  async next(f) {
    const S = 512, h = this.hist, T = this.ort.Tensor;
    const banks = this.conds.map((c) => [0, c]); for (let o = Math.min(KEEP - 1, h.length); o >= 1; o--) banks.push([o, h[h.length - o]]);
    const ptrs = this.conds.map((c) => c.ptr); for (let o = 1; o < PTRS && o <= h.length; o++) ptrs.push(h[h.length - o].ptr);
    const M = banks.length * S + ptrs.length * 4, mem = new Float32Array(M * 64), pos = new Float32Array(M * 64), ix = new Int32Array(M).fill(S);
    banks.forEach(([o, b], k) => { const at = k * S * 64, tp = this.k.tpos[(o + KEEP - 1) % KEEP]; mem.set(b.mem, at);
      for (let i = 0; i < S; i++) { ix[k * S + i] = i; for (let j = 0; j < 64; j++) pos[at + i * 64 + j] = b.pos[i * 64 + j] + tp[j]; } });
    ptrs.forEach((p, k) => mem.set(p, (banks.length * S + k * 4) * 64));
    const c = await this.ma.run({ feats2: f.feats2, pos2: f.pos2, memory: new T('float32', mem, [1, M, 64]), memory_pos: new T('float32', pos, [1, M, 64]), memory_index: new T('int32', ix, [M]) });
    const r = await this.#out(await this.#decode(f, c.conditioned, [0, 0], [-1])); c.conditioned.dispose?.(); return r;
  }
  /** Keeps an answer of next() in mind. An answer that is not good enough is better left out. */
  async keep(f, r) { this.hist.push(await this.#remember(f, r, false)); if (this.hist.length > PTRS) this.hist.shift(); }
  async #out(r) { return { raw: r, mask: Float32Array.from(await r.mask.getData()), side: this.grid * 4, visible: (await r.score.getData())[0] > 0, sure: (await r.iou.getData())[0] }; }
}
