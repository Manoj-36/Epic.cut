// WebGL2 compositor. Draws a project at a moment into a canvas, from pictures handed to it.
import { type Clip, type Project, assetOf, clamp, clipEnd, mainTrack } from '../core/model.ts';
import { EFFECTS, lookOf } from '../core/catalog.ts';
import { type Pose, fitted, pose } from '../core/geometry.ts';
import { STICKER_PX, type TextLayout, drawSticker, drawText, layoutText, needsFrames } from './text.ts';
import { Cutout } from './cutout.ts';
import { COPY, DOWN, FX, GRAD, LAYER, QUAD, TRANS, UP, fxSource, transSource } from './shaders.ts';

export type Img = VideoFrame | ImageBitmap | OffscreenCanvas | null; // null: keep the texture already uploaded
export interface Picture { img: Img; w: number; h: number; rotation: number; key: string }
export type Pictures = (c: Clip, t: number) => Picture | null;

interface Tex { t: WebGLTexture; w: number; h: number; key: string }
interface Fbo extends Tex { f: WebGLFramebuffer }
interface Prog { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> }

const hex = (s: string): [number, number, number] => { const v = parseInt(s.slice(1, 7), 16) || 0; return [(v >> 16) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255]; };
const MASKS = ['none', 'linear', 'mirror', 'circle', 'rect', 'heart', 'star'];
const FULL = new Float32Array([2, 0, 0, 0, 2, 0, -1, -1, 1]);
/** Effects an animation borrows. */
const needs = (c: Clip) => { const s = c.animIn + c.animOut + c.animLoop; return [...(/focus|whip|rush|soft/.test(s) ? ['blur'] : []), ...(/glitch/.test(s) ? ['glitch'] : [])]; };
const FLIP = new Float32Array([2, 0, 0, 0, -2, 0, -1, 1, 1]);

export class Compositor {
  gl: WebGL2RenderingContext;
  private progs = new Map<string, Prog>();
  private fbos = new Map<string, Fbo>();
  private texs = new Map<string, Tex & { used: number }>();
  private texts = new Map<string, { L: TextLayout; canvas: OffscreenCanvas; used: number }>();
  private frame = 0;
  private W = 0;
  private H = 0;
  lost = false;

  constructor(public canvas: OffscreenCanvas) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: true, powerPreference: 'high-performance', desynchronized: false });
    if (!gl) throw new Error('This browser cannot start WebGL 2, which Epic Cut needs to draw video.');
    this.gl = gl;
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.reset(); this.init(); });
    this.init();
  }

  private init() {
    const gl = this.gl;
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.disable(gl.DEPTH_TEST);
    for (const [n, f] of [['layer', LAYER], ['copy', COPY], ['grad', GRAD]] as const) this.prog(n, f);
  }

  private reset() { this.shown = null; this.glowing = false; this.progs.clear(); this.fbos.clear(); this.texs.clear(); }

  private fx(id: string) { return this.prog('fx:' + id, () => fxSource(id)); }
  private trans(id: string) { const k = TRANS[id] ? id : 'mix'; return this.prog('tr:' + k, () => transSource(k)); }

  /** Names of the effect and transition programs a project uses that are not compiled yet. */
  private *cold(p: Project | null) {
    for (const [n, s] of [['down', DOWN], ['up', UP]] as const) if (!this.progs.has(n)) yield () => this.prog(n, s);
    if (p) for (const t of p.tracks) for (const c of t.clips) {
      if (c.trans && !this.progs.has('tr:' + (TRANS[c.trans.id] ? c.trans.id : 'mix'))) { const id = c.trans.id; yield () => this.trans(id); }
      for (const id of [c.effect, ...needs(c)]) if (FX[id] && !this.progs.has('fx:' + id)) yield () => this.fx(id);
    }
  }
  /** Compiles one shader the project will need, so the first transition or effect does not hitch. True when more are left. */
  warm(p: Project | null = null): boolean {
    if (this.lost) return false;
    const it = this.cold(p), a = it.next();
    if (a.done) return false;
    a.value();
    return true;
  }

  private prog(name: string, source: string | (() => string)): Prog {
    const hit = this.progs.get(name);
    if (hit) return hit;
    const src = typeof source === 'string' ? source : source();
    const gl = this.gl, p = gl.createProgram()!;
    for (const [type, code] of [[gl.VERTEX_SHADER, QUAD], [gl.FRAGMENT_SHADER, src]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, code); gl.compileShader(s);
      gl.attachShader(p, s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(`Shader ${name}: ${gl.getShaderInfoLog(s)}`);
    }
    gl.bindAttribLocation(p, 0, 'a');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`Link ${name}: ${gl.getProgramInfoLog(p)}`);
    const u: Prog['u'] = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) as number;
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i)!; u[a.name] = gl.getUniformLocation(p, a.name); }
    const r = { p, u };
    this.progs.set(name, r);
    return r;
  }

  private params(filter: number) {
    const gl = this.gl;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  private fbo(name: string, w: number, h: number): Fbo {
    const gl = this.gl;
    w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
    let f = this.fbos.get(name);
    if (f && f.w === w && f.h === h) return f;
    if (f) { gl.deleteTexture(f.t); gl.deleteFramebuffer(f.f); }
    const t = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
    this.params(gl.LINEAR);
    const fb = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    f = { t, f: fb, w, h, key: name };
    this.fbos.set(name, f);
    return f;
  }

  private into(f: Fbo | null, clear?: [number, number, number, number]) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, f?.f ?? null);
    gl.viewport(0, 0, f?.w ?? this.canvas.width, f?.h ?? this.canvas.height);
    if (clear) { gl.clearColor(...clear); gl.clear(gl.COLOR_BUFFER_BIT); }
  }

  private bind(unit: number, t: WebGLTexture) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); }

  private draw(p: Prog, m: Float32Array) { const gl = this.gl; gl.uniformMatrix3fv(p.u.u_m, false, m); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }

  /** Uploads a picture once per key; the same key keeps its texture. */
  private upload(slot: string, img: Img, key: string, w: number, h: number): Tex {
    const gl = this.gl;
    let t = this.texs.get(slot);
    if (!t) { t = { t: gl.createTexture()!, w: 0, h: 0, key: '', used: 0 }; this.texs.set(slot, t); this.bind(0, t.t); this.params(gl.LINEAR); }
    t.used = this.frame;
    if (t.key !== key && img) {
      this.bind(0, t.t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img as TexImageSource);
      t.w = w; t.h = h; t.key = key;
    }
    return t;
  }

  private blur(src: WebGLTexture, w: number, h: number, amount: number, tag: string): Fbo {
    const gl = this.gl;
    const levels = clamp(Math.round(2 + amount * 4), 2, 6);
    const down = this.prog('down', DOWN), up = this.prog('up', UP);
    gl.disable(gl.BLEND);
    const base = Math.min(1, 720 / Math.max(w, h));
    const chain: Fbo[] = [];
    let t = src, tw = w, th = h;
    gl.useProgram(down.p); gl.uniform1i(down.u.u_tex, 0);
    for (let i = 0; i < levels; i++) {
      const f = this.fbo(`${tag}${i}`, (w * base) / 2 ** i, (h * base) / 2 ** i);
      this.into(f); this.bind(0, t);
      gl.uniform2f(down.u.u_px, 0.5 / f.w, 0.5 / f.h);
      this.draw(down, FULL);
      chain.push(f); t = f.t; tw = f.w; th = f.h;
    }
    void tw; void th;
    gl.useProgram(up.p); gl.uniform1i(up.u.u_tex, 0);
    const spread = 0.6 + amount;
    for (let i = levels - 2; i >= 0; i--) {
      const f = this.fbo(`${tag}u${i}`, chain[i].w, chain[i].h);
      this.into(f); this.bind(0, t);
      gl.uniform2f(up.u.u_px, (0.5 * spread) / f.w, (0.5 * spread) / f.h);
      this.draw(up, FULL);
      t = f.t;
      if (i === 0) return f;
    }
    return chain[0];
  }

  /** Runs a named effect over a texture and returns the result. */
  private effect(id: string, amount: number, src: Tex, time: number, tag: string): Tex {
    const e = EFFECTS.find((x) => x.id === id);
    if (!e || amount <= 0) return src;
    const gl = this.gl;
    const b = e.blur ? this.blur(src.t, src.w, src.h, e.blur === true ? amount : e.blur, tag + 'b') : null;
    const f = this.fbo(tag + 'fx', src.w, src.h), p = this.fx(id);
    gl.disable(gl.BLEND);
    gl.useProgram(p.p);
    this.into(f);
    this.bind(0, src.t); this.bind(1, b?.t ?? src.t);
    gl.uniform1i(p.u.u_tex, 0); gl.uniform1i(p.u.u_blur, 1);
    gl.uniform1f(p.u.k, amount); gl.uniform1f(p.u.t, time);
    gl.uniform2f(p.u.u_res, src.w, src.h);
    this.draw(p, FULL);
    return f;
  }

  private blend(mode: Clip['blend']) {
    const gl = this.gl;
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.FUNC_ADD);
    switch (mode) {
      case 'screen': gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR); break;
      case 'add': gl.blendFunc(gl.ONE, gl.ONE); break;
      case 'multiply': gl.blendFunc(gl.DST_COLOR, gl.ONE_MINUS_SRC_ALPHA); break;
      case 'lighten': gl.blendEquationSeparate(gl.MAX, gl.FUNC_ADD); gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ONE, gl.ONE_MINUS_SRC_ALPHA); break;
      case 'darken': gl.blendEquationSeparate(gl.MIN, gl.FUNC_ADD); gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ONE, gl.ONE_MINUS_SRC_ALPHA); break;
      default: gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    }
  }

  /** Draws one quad with the layer shader. Sizes and centre in target pixels. */
  private layer(tex: Tex, c: Clip, po: Pose, w: number, h: number, W: number, H: number, time: number, o: { rotation?: number; cut?: { t: WebGLTexture } | null; plain?: boolean; full?: boolean; lift?: boolean }) {
    const gl = this.gl, p = this.prog('layer', LAYER), u = p.u;
    gl.useProgram(p.p);
    this.bind(0, tex.t);
    gl.uniform1i(u.u_tex, 0);
    this.bind(1, o.cut?.t ?? tex.t); gl.uniform1i(u.u_cut, 1); gl.uniform1i(u.u_cutOn, o.cut ? 1 : 0);
    const cr = o.plain ? { l: 0, t: 0, r: 0, b: 0 } : c.crop;
    gl.uniform4f(u.u_crop, cr.l, cr.t, 1 - cr.r, 1 - cr.b);
    gl.uniform2f(u.u_flip, c.flipH && !o.full ? 1 : 0, c.flipV && !o.full ? 1 : 0);
    gl.uniform1f(u.u_rot, (o.rotation ?? 0) / 90);
    gl.uniform1f(u.u_op, po.opacity); gl.uniform1f(u.u_time, time);
    const k = lookOf(c.adjust, c.filter, c.filterAmount);
    const on = k.mono || k.sh.some(Boolean) || k.hi.some(Boolean) || k.exposure || k.contrast || k.saturation || k.temp || k.tint || k.highlights || k.shadows || k.fade || k.vignette || k.sharpen || k.grain;
    gl.uniform1i(u.u_adj, on ? 1 : 0);
    gl.uniform4f(u.u_a, k.exposure, k.contrast, k.saturation, k.temp);
    gl.uniform4f(u.u_b, k.tint, k.highlights, k.shadows, k.fade);
    gl.uniform4f(u.u_c, k.vignette, k.sharpen, k.grain, k.mono);
    gl.uniform3fv(u.u_sh, k.sh); gl.uniform3fv(u.u_hi, k.hi);
    gl.uniform1i(u.u_vigCanvas, 0); gl.uniform1f(u.u_lift, o.lift ? 1 : 0);
    gl.uniform1i(u.u_keyOn, c.chroma.on && !o.plain ? 1 : 0);
    if (c.chroma.on) { gl.uniform4f(u.u_key, ...hex(c.chroma.color), c.chroma.similarity); gl.uniform1f(u.u_keyS, c.chroma.smooth); }
    const m = o.full ? 0 : MASKS.indexOf(c.mask.shape);
    gl.uniform1i(u.u_mask, m);
    if (m > 0) { gl.uniform4f(u.u_mbox, c.mask.x, c.mask.y, c.mask.w, c.mask.h); gl.uniform3f(u.u_mopt, c.mask.rotation, c.mask.feather, c.mask.invert ? 1 : 0); gl.uniform1f(u.u_asp, w / h); }
    gl.uniform4f(u.u_reveal, po.reveal[0] ? po.reveal[0] : -0.1, po.reveal[1] ? po.reveal[1] : -0.1, po.reveal[2] < 1 ? po.reveal[2] : 1.1, po.reveal[3] < 1 ? po.reveal[3] : 1.1);
    const sx = w * po.sx, sy = h * po.sy, a = (po.rot * Math.PI) / 180, co = Math.cos(a), si = Math.sin(a);
    const X = po.cx * W, Y = po.cy * H;
    // unit square -> centred box -> rotate -> move -> clip space
    const ax = (co * sx * 2) / W, ay = (si * sx * 2) / H, bx = (-si * sy * 2) / W, by = (co * sy * 2) / H;
    this.draw(p, new Float32Array([ax, ay, 0, bx, by, 0, (X * 2) / W - 1 - (ax + bx) / 2, (Y * 2) / H - 1 - (ay + by) / 2, 1]));
  }

  cutout: Cutout | null = null;
  /** Person mask for the picture now in `tex`, in upright coordinates. */
  private segment(c: Clip, tex: Tex, pic: Picture, t: number) {
    const gl = this.gl, [w, h] = this.cutout!.size;
    const f = this.fbo('seg', w, h);
    this.into(f, [0, 0, 0, 1]); gl.disable(gl.BLEND);
    const bare: Clip = { ...c, adjust: ZERO, filter: '', flipH: false, flipV: false, mask: { ...c.mask, shape: 'none' }, chroma: { ...c.chroma, on: false } };
    this.layer(tex, bare, { cx: 0.5, cy: 0.5, sx: 1, sy: 1, rot: 0, opacity: 1, blur: 0, glitch: 0, reveal: [0, 0, 1, 1], letters: null }, w, h, w, h, 0, { rotation: pic.rotation, plain: true });
    return { t: this.cutout!.mask(c.id, pic.key, t, f.t) };
  }

  private media(c: Clip, pic: Picture, t: number, W: number, H: number, k: number, forcePose?: Pose) {
    const po = forcePose ?? pose(c, t);
    if (po.opacity <= 0 || !po.sx || !po.sy) return;
    let tex: Tex = this.upload(c.id, pic.img, pic.key, pic.w, pic.h);
    let rotation = pic.rotation;
    const turned = rotation % 180 !== 0;
    const dw = turned ? pic.h : pic.w, dh = turned ? pic.w : pic.h;
    const cut = c.cutout && this.cutout ? this.segment(c, tex, pic, t) : null;
    const [fw, fh] = fitted(c, dw, dh, W / k, H / k);
    const w = fw * k, h = fh * k;
    const time = t - c.start;
    const fx = c.effect && c.effectAmount > 0, extra = po.blur > 0 || po.glitch > 0;
    let clip = c, usedCut = cut;
    if (fx || extra) {
      // Effects work on the upright, cropped picture at the size it will be shown.
      const s = Math.min(1, 1920 / Math.max(w * po.sx, h * po.sy));
      const f = this.fbo(c.id + ':pre', Math.max(2, Math.abs(w * po.sx * s)), Math.max(2, Math.abs(h * po.sy * s)));
      this.into(f, [0, 0, 0, 0]);
      this.gl.disable(this.gl.BLEND);
      const bare = { ...c, adjust: ZERO, filter: '', mask: { ...c.mask, shape: 'none' as const } };
      this.layer(tex, bare, { ...po, cx: 0.5, cy: 0.5, sx: 1, sy: 1, rot: 0, opacity: 1, reveal: [0, 0, 1, 1] }, f.w, f.h, f.w, f.h, time, { rotation, cut });
      tex = f; rotation = 0; usedCut = null;
      if (fx) tex = this.effect(c.effect, c.effectAmount, tex, time, c.id + ':a');
      if (po.blur > 0) tex = this.effect('blur', po.blur, tex, time, c.id + ':b');
      if (po.glitch > 0) tex = this.effect('glitch', po.glitch, tex, time, c.id + ':c');
      clip = { ...c, crop: { l: 0, t: 0, r: 0, b: 0 }, flipH: false, flipV: false, chroma: { ...c.chroma, on: false } };
    }
    this.into(this.target!);
    this.blend(c.blend);
    this.layer(tex, clip, po, w, h, W, H, time, { rotation, cut: usedCut, lift: c.blend === 'darken' });
  }

  private textLayer(c: Clip, t: number, W: number, H: number, k: number, project: Project) {
    const po = pose(c, t);
    if (po.opacity <= 0) return;
    let canvas: OffscreenCanvas, key: string, w: number, h: number;
    if (c.kind === 'sticker') {
      key = c.sticker!;
      let e = this.texts.get(key);
      if (!e) { canvas = new OffscreenCanvas(STICKER_PX, STICKER_PX); drawSticker(canvas.getContext('2d')!, key, STICKER_PX); e = { L: null as never, canvas, used: 0 }; this.texts.set(key, e); }
      e.used = this.frame; canvas = e.canvas;
      w = h = Math.min(project.width, project.height) * 0.3 * k;
    } else {
      const st = c.text!;
      // Draw at the size shown, within reason, so scaled-up text stays sharp.
      const q = Math.min(2, Math.max(0.5, Math.ceil(Math.max(po.sx, c.scale) * 2) / 2)) * k;
      const base = `${c.id}|${JSON.stringify(st)}|${q.toFixed(3)}|${this.fontEpoch}`;
      let e = this.texts.get(c.id);
      const L = e && (e as { base?: string }).base === base ? e.L : layoutText(st, project.width, q);
      const cw = Math.min(4096, Math.ceil(L.w + L.pad * 2)), ch = Math.min(4096, Math.ceil(L.h + L.pad * 2));
      if (!e || e.canvas.width !== cw || e.canvas.height !== ch) e = { L, canvas: new OffscreenCanvas(cw, ch), used: 0 };
      e.L = L; e.used = this.frame;
      const moving = needsFrames(c, po);
      key = moving ? `${base}|${t.toFixed(3)}|${c.animLoop}` : base;
      const m = e as typeof e & { base?: string; drawn?: string };
      if (m.drawn !== key) { drawText(e.canvas.getContext('2d')!, L, st, c, po, clamp(t - c.start, 0, c.dur)); m.drawn = key; }
      m.base = base;
      this.texts.set(c.id, e);
      canvas = e.canvas; w = (cw * k) / q; h = (ch * k) / q;
    }
    const pic: Picture = { img: canvas, w: canvas.width, h: canvas.height, rotation: 0, key };
    let tex: Tex = this.upload(c.id, pic.img, key, pic.w, pic.h);
    const time = t - c.start;
    if (c.effect && c.effectAmount > 0) tex = this.effect(c.effect, c.effectAmount, tex, time, c.id + ':a');
    if (po.blur > 0) tex = this.effect('blur', po.blur, tex, time, c.id + ':b');
    if (po.glitch > 0) tex = this.effect('glitch', po.glitch, tex, time, c.id + ':c');
    this.into(this.target!);
    this.blend(c.blend);
    this.layer(tex, c, po, w, h, W, H, time, { plain: true, lift: c.blend === 'darken' });
  }

  private target: Fbo | null = null;
  fontEpoch = 0;

  /** Draws the project at time t. Returns ids of clips whose picture was not ready. */
  render(p: Project, t: number, pics: Pictures, W: number, H: number): string[] {
    const gl = this.gl;
    if (this.lost || gl.isContextLost()) return [];
    this.frame++;
    if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H; }
    this.W = W; this.H = H;
    const k = W / p.width;
    const missing: string[] = [];
    let screen = this.fbo('main', W, H);
    const bg = p.bg;
    const base = hex(bg.color);

    const main = mainTrack(p);
    const cs = main.hidden ? [] : main.clips;
    // A transition spans the cut, half on each side.
    let A: Clip | null = null, B: Clip | null = null, prog = 0, trans = '';
    for (let i = 0; i < cs.length; i++) {
      const c = cs[i];
      if (c.trans && i > 0 && t >= c.start - c.trans.dur / 2 && t < c.start + c.trans.dur / 2) { A = cs[i - 1]; B = c; prog = (t - c.start) / c.trans.dur + 0.5; trans = c.trans.id; break; }
      if (t >= c.start && t < clipEnd(c)) A = c;
    }
    const scene = (c: Clip | null, f: Fbo) => {
      this.target = f;
      this.into(f, [...base, 1]);
      const pic = c && pics(c, t);
      if (c && !pic) missing.push(c.id);
      if (bg.type === 'gradient') { const g = this.prog('grad', GRAD); gl.disable(gl.BLEND); gl.useProgram(g.p); gl.uniform3fv(g.u.u_p, base); gl.uniform3fv(g.u.u_q, hex(bg.color2)); this.draw(g, FULL); }
      if (!c || !pic) return;
      if (bg.type === 'blur') {
        const src = this.upload(c.id, pic.img, pic.key, pic.w, pic.h);
        const small = this.fbo('bgsrc', W / 6, H / 6);
        this.into(small, [0, 0, 0, 1]); gl.disable(gl.BLEND);
        const turned = pic.rotation % 180 !== 0;
        const cov: Clip = { ...c, fit: 'cover', effect: '', mask: { ...c.mask, shape: 'none' }, chroma: { ...c.chroma, on: false } };
        const [w, h] = fitted(cov, turned ? pic.h : pic.w, turned ? pic.w : pic.h, small.w, small.h);
        this.layer(src, cov, { cx: 0.5, cy: 0.5, sx: 1.1, sy: 1.1, rot: 0, opacity: 1, blur: 0, glitch: 0, reveal: [0, 0, 1, 1], letters: null }, w, h, small.w, small.h, 0, { rotation: pic.rotation });
        const b = this.blur(small.t, small.w, small.h, 0.35, 'bg');
        const cp = this.prog('copy', COPY);
        this.into(f); gl.disable(gl.BLEND); gl.useProgram(cp.p); this.bind(0, b.t); gl.uniform1i(cp.u.u_tex, 0); gl.uniform1f(cp.u.u_dim, 0.72); this.draw(cp, FULL);
      }
      this.media(c, pic, t, W, H, k);
    };
    if (A && B) {
      const fa = this.fbo('ta', W, H), fb = this.fbo('tb', W, H);
      scene(A, fa); scene(B, fb);
      const tr = this.trans(trans);
      this.into(screen); gl.disable(gl.BLEND); gl.useProgram(tr.p);
      this.bind(0, fa.t); this.bind(1, fb.t);
      gl.uniform1i(tr.u.A, 0); gl.uniform1i(tr.u.B, 1);
      gl.uniform1f(tr.u.p, clamp(prog, 0, 1)); gl.uniform2f(tr.u.u_res, W, H);
      this.draw(tr, FULL);
    } else scene(A, screen);

    for (const tk of p.tracks) {
      if (tk.kind === 'main' || tk.kind === 'audio' || tk.hidden) continue;
      for (const c of tk.clips) {
        if (t < c.start || t >= clipEnd(c)) continue;
        this.target = screen;
        if (c.kind === 'text' || c.kind === 'sticker') this.textLayer(c, t, W, H, k, p);
        else if (c.kind === 'fx') {
          let tex: Tex = screen;
          if (c.effect) tex = this.effect(c.effect, c.effectAmount * pose(c, t).opacity, tex, t - c.start, 'layer');
          const out = this.fbo(screen.key === 'main' ? 'alt' : 'main', W, H);
          this.into(out); gl.disable(gl.BLEND);
          this.layer(tex, c, { cx: 0.5, cy: 0.5, sx: 1, sy: 1, rot: 0, opacity: 1, blur: 0, glitch: 0, reveal: [0, 0, 1, 1], letters: null }, W, H, W, H, t, { plain: true, full: true });
          screen = out;
        } else {
          const pic = pics(c, t);
          if (pic) this.media(c, pic, t, W, H, k); else missing.push(c.id);
        }
      }
    }
    this.shown = screen.t;
    const cp = this.prog('copy', COPY);
    this.into(null); gl.disable(gl.BLEND); gl.useProgram(cp.p); this.bind(0, screen.t); gl.uniform1i(cp.u.u_tex, 0); gl.uniform1f(cp.u.u_dim, 1);
    this.draw(cp, FLIP);
    if (this.frame % 120 === 0) this.sweep(p);
    return missing;
  }

  private shown: WebGLTexture | null = null;
  private glowing = false;
  /** Hands over a 24 by 24 copy of the last picture, read back without making the graphics chip wait. */
  glow(done: (d: Uint8ClampedArray<ArrayBuffer>) => void) {
    const gl = this.gl;
    if (this.glowing || !this.shown || gl.isContextLost()) return;
    this.glowing = true;
    const cp = this.prog('copy', COPY), mid = this.fbo('glowmid', 96, 96), f = this.fbo('glow', 24, 24);
    gl.disable(gl.BLEND); gl.useProgram(cp.p); gl.uniform1i(cp.u.u_tex, 0); gl.uniform1f(cp.u.u_dim, 1);
    this.into(mid); this.bind(0, this.shown); this.draw(cp, FULL);
    this.into(f); this.bind(0, mid.t); this.draw(cp, FULL);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buf); gl.bufferData(gl.PIXEL_PACK_BUFFER, 24 * 24 * 4, gl.STREAM_READ);
    gl.readPixels(0, 0, 24, 24, gl.RGBA, gl.UNSIGNED_BYTE, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)!; gl.flush();
    let n = 0;
    const poll = () => {
      if (gl.isContextLost()) { this.glowing = false; return; }
      if (gl.getSyncParameter(sync, gl.SYNC_STATUS) !== gl.SIGNALED && ++n < 60) { setTimeout(poll, 16); return; }
      const d = new Uint8ClampedArray(24 * 24 * 4);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buf); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, d); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      gl.deleteBuffer(buf); gl.deleteSync(sync); this.glowing = false;
      done(d);
    };
    setTimeout(poll, 16);
  }

  /** Frees textures of clips that have not been drawn for a while. */
  private sweep(p: Project) {
    const gl = this.gl;
    const live = new Set(p.tracks.flatMap((t) => t.clips.map((c) => c.id)));
    this.cutout?.drop(live);
    for (const [k, t] of this.texs) if (this.frame - t.used > 240) { gl.deleteTexture(t.t); this.texs.delete(k); }
    for (const [k, t] of this.texts) if (this.frame - t.used > 240) this.texts.delete(k);
    for (const [k, f] of this.fbos) { const id = k.split(':')[0]; if (k.includes(':') && (!live.has(id) || !this.texs.has(id))) { gl.deleteTexture(f.t); gl.deleteFramebuffer(f.f); this.fbos.delete(k); } }
  }
}
const ZERO = { exposure: 0, contrast: 0, saturation: 0, temp: 0, tint: 0, highlights: 0, shadows: 0, fade: 0, vignette: 0, sharpen: 0, grain: 0 };
export { assetOf };
