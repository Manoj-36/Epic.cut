// Runs the person-segmentation network on the GPU with plain WebGL2 passes, inside the same
// context that draws the video. No runtime library, no download beyond the 220 KB model,
// and the picture never leaves the graphics card. See tools/convert_segmenter.py for the format.
import { QUAD } from './shaders.ts';

interface Op { op: string; i: number; j?: number; o: number; s: [number, number, number]; w?: [number, number[]]; b?: [number, number[]]; stride?: number; act?: string }
interface T { t: WebGLTexture; h: number; w: number; c: number; n: number } // n = slices of 4 channels, laid side by side
type GL = WebGL2RenderingContext;

const half = (h: number) => { const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, f = h & 1023; return e === 0 ? s * f * 2 ** -24 : s * (1 + f / 1024) * 2 ** (e - 15); };
const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; out vec4 o;
uniform sampler2D A,B,W; uniform ivec4 u_in,u_out; uniform ivec2 u_p; // height width slices | stride, pad
ivec2 P(){ return ivec2(gl_FragCoord.xy); }`;
const ACT: Record<string, string> = { '': 'r', relu: 'max(r,0.)', hswish: 'r*clamp(r+3.,0.,6.)/6.', sigmoid: '1./(1.+exp(-r))' };

const SRC: Record<string, (k: number, act: string) => string> = {
  // Weights: row = output slice; columns = kernel position, input slice, 4 rows of a mat4; last column = bias.
  conv: (k, a) => `${HEAD} void main(){ ivec2 p=P(); int oz=p.x/u_out.y,x=p.x-oz*u_out.y; vec4 r=vec4(0); int c=0;
    for(int dy=0;dy<${k};dy++)for(int dx=0;dx<${k};dx++){ ivec2 q=ivec2(x,p.y)*u_p.x+ivec2(dx,dy)-u_p.y; bool on=q.x>=0&&q.y>=0&&q.x<u_in.y&&q.y<u_in.x;
      for(int z=0;z<u_in.z;z++){ if(on){ vec4 v=texelFetch(A,ivec2(q.x+z*u_in.y,q.y),0); r+=mat4(texelFetch(W,ivec2(c,oz),0),texelFetch(W,ivec2(c+1,oz),0),texelFetch(W,ivec2(c+2,oz),0),texelFetch(W,ivec2(c+3,oz),0))*v; } c+=4; } }
    r+=texelFetch(W,ivec2(c,oz),0); o=${ACT[a]}; }`,
  dw: (k, a) => `${HEAD} void main(){ ivec2 p=P(); int oz=p.x/u_out.y,x=p.x-oz*u_out.y; vec4 r=vec4(0);
    for(int dy=0;dy<${k};dy++)for(int dx=0;dx<${k};dx++){ ivec2 q=ivec2(x,p.y)*u_p.x+ivec2(dx,dy)-u_p.y; if(q.x>=0&&q.y>=0&&q.x<u_in.y&&q.y<u_in.x) r+=texelFetch(A,ivec2(q.x+oz*u_in.y,q.y),0)*texelFetch(W,ivec2(dy*${k}+dx,oz),0); }
    r+=texelFetch(W,ivec2(${k * k},oz),0); o=${ACT[a]}; }`,
  meanx: () => `${HEAD} void main(){ ivec2 p=P(); vec4 r=vec4(0); for(int x=0;x<u_in.y;x++) r+=texelFetch(A,ivec2(x+p.x*u_in.y,p.y),0); o=r/float(u_in.y); }`,
  meany: () => `${HEAD} void main(){ ivec2 p=P(); vec4 r=vec4(0); for(int y=0;y<u_in.x;y++) r+=texelFetch(A,ivec2(p.x,y),0); o=r/float(u_in.x); }`,
  add: () => `${HEAD} void main(){ o=texelFetch(A,P(),0)+texelFetch(B,P(),0); }`,
  mul: () => `${HEAD} void main(){ o=texelFetch(A,P(),0)*texelFetch(B,ivec2(P().x/u_out.y,0),0); }`,
  resize: () => `${HEAD} void main(){ ivec2 p=P(); int z=p.x/u_out.y,x=p.x-z*u_out.y; vec2 q=(vec2(x,p.y)+.5)*vec2(u_in.y,u_in.x)/vec2(u_out.y,u_out.x)-.5; vec2 m=vec2(u_in.y-1,u_in.x-1); q=clamp(q,vec2(0),m); ivec2 a=ivec2(floor(q)),b=min(a+1,ivec2(m)); vec2 f=q-vec2(a); int s=z*u_in.y;
    o=mix(mix(texelFetch(A,ivec2(a.x+s,a.y),0),texelFetch(A,ivec2(b.x+s,a.y),0),f.x),mix(texelFetch(A,ivec2(a.x+s,b.y),0),texelFetch(A,ivec2(b.x+s,b.y),0),f.x),f.y); }`,
  up2: (_k, a) => `${HEAD} uniform float u_keep; void main(){ ivec2 p=P(); int k=(p.y&1)*2+(p.x&1); float s=texelFetch(W,ivec2(4,0),0).x; for(int z=0;z<u_in.z;z++) s+=dot(texelFetch(A,ivec2(p.x/2+z*u_in.y,p.y/2),0),texelFetch(W,ivec2(k,z),0)); vec4 r=vec4(s); r=${ACT[a]}; o=mix(r,texelFetch(B,p,0),u_keep); }`,
};

export class Cutout {
  private progs = new Map<string, { p: WebGLProgram; u: (n: string) => WebGLUniformLocation | null }>();
  private tensors = new Map<string, T>();
  private weights = new Map<number, WebGLTexture>();
  private fb: WebGLFramebuffer;
  private masks = new Map<string, { t: WebGLTexture[]; k: number; time: number; key: string }>();
  size: [number, number];
  private constructor(private gl: GL, private ops: Op[], private input: number, dims: number[], data: Uint16Array) {
    this.fb = gl.createFramebuffer()!;
    this.size = [dims[1], dims[0]];
    ops.forEach((o, n) => { if (o.w) this.weights.set(n, this.pack(o, data)); });
  }

  static async load(gl: GL, url: string): Promise<Cutout> {
    if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('This device cannot remove backgrounds this way. Choose with points under Remove BG instead.');
    const buf = await (await fetch(url)).arrayBuffer();
    const n = new DataView(buf).getUint32(0, true);
    const h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))) as { input: number; size: number[]; ops: Op[] };
    return new Cutout(gl, h.ops, h.input, h.size, new Uint16Array(buf, 4 + n));
  }

  private tex(w: number, h: number, fmt: number, data: Float32Array | null = null) {
    const gl = this.gl, t = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, fmt, w, h);
    if (data) { gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RGBA, gl.FLOAT, data); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); }
    const f = fmt === gl.R8 ? gl.LINEAR : gl.NEAREST;
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, f], [gl.TEXTURE_MAG_FILTER, f], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  }

  private pack(o: Op, d: Uint16Array) {
    const [wo, [O, KH, KW, I]] = o.w!, bo = o.b![0];
    const w = (a: number, y: number, x: number, i: number) => half(d[wo + ((a * KH + y) * KW + x) * I + i]);
    let W: number, H: number, f: Float32Array;
    if (o.op === 'conv') {
      const ni = Math.ceil(I / 4), no = Math.ceil(O / 4);
      W = KH * KW * ni * 4 + 1; H = no; f = new Float32Array(W * H * 4);
      for (let a = 0; a < O; a++) {
        const row = (a >> 2) * W * 4;
        for (let y = 0; y < KH; y++) for (let x = 0; x < KW; x++) for (let i = 0; i < I; i++) f[row + (((y * KW + x) * ni + (i >> 2)) * 4 + (i & 3)) * 4 + (a & 3)] = w(a, y, x, i);
        f[row + (W - 1) * 4 + (a & 3)] = half(d[bo + a]);
      }
    } else if (o.op === 'dw') {
      W = KH * KW + 1; H = Math.ceil(I / 4); f = new Float32Array(W * H * 4);
      for (let i = 0; i < I; i++) { const row = (i >> 2) * W * 4; for (let y = 0; y < KH; y++) for (let x = 0; x < KW; x++) f[row + (y * KW + x) * 4 + (i & 3)] = w(0, y, x, i); f[row + (W - 1) * 4 + (i & 3)] = half(d[bo + i]); }
    } else {
      W = 5; H = Math.ceil(I / 4); f = new Float32Array(W * H * 4);
      for (let i = 0; i < I; i++) for (let k = 0; k < 4; k++) f[(i >> 2) * W * 4 + k * 4 + (i & 3)] = w(0, k >> 1, k & 1, i);
      f[16] = half(d[bo]);
    }
    return this.tex(W, H, this.gl.RGBA32F, f);
  }

  private prog(op: string, k: number, act: string) {
    const id = `${op}|${k}|${act}`;
    let r = this.progs.get(id);
    if (!r) {
      const gl = this.gl, p = gl.createProgram()!;
      for (const [ty, s] of [[gl.VERTEX_SHADER, QUAD], [gl.FRAGMENT_SHADER, SRC[op](k, act)]] as const) { const x = gl.createShader(ty)!; gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(`cutout ${id}: ${gl.getShaderInfoLog(x)}`); gl.attachShader(p, x); }
      gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p);
      const m = new Map<string, WebGLUniformLocation | null>();
      r = { p, u: (n) => { if (!m.has(n)) m.set(n, gl.getUniformLocation(p, n)); return m.get(n)!; } };
      this.progs.set(id, r);
    }
    return r;
  }

  private tensor(id: string, h: number, w: number, c: number): T {
    let t = this.tensors.get(id);
    if (!t) { const n = Math.ceil(c / 4); t = { t: this.tex(w * n, h, this.gl.RGBA16F), h, w, c, n }; this.tensors.set(id, t); }
    return t;
  }

  private run(op: string, k: number, act: string, a: T, b: WebGLTexture | null, w: WebGLTexture | null, out: { t: WebGLTexture; w: number; h: number; n: number }, stride = 1, pad = 0, keep = 0) {
    const gl = this.gl, p = this.prog(op, k, act);
    gl.useProgram(p.p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, out.t, 0);
    gl.viewport(0, 0, out.w * out.n, out.h);
    [a.t, b, w].forEach((t, i) => { if (t) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); } gl.uniform1i(p.u('ABW'[i]), i); });
    gl.uniform4i(p.u('u_in'), a.h, a.w, a.n, 0); gl.uniform4i(p.u('u_out'), out.h, out.w, out.n, 0); gl.uniform2i(p.u('u_p'), stride, pad);
    if (op === 'up2') gl.uniform1f(p.u('u_keep'), keep);
    gl.uniformMatrix3fv(p.u('u_m'), false, [2, 0, 0, 0, 2, 0, -1, -1, 1]);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  /** `src` holds the upright picture at the model's input size. Returns a mask texture, 1 = person. */
  mask(id: string, key: string, time: number, src: WebGLTexture): WebGLTexture {
    const gl = this.gl, [W, H] = this.size;
    let m = this.masks.get(id);
    if (!m) { m = { t: [this.tex(W, H, gl.R8), this.tex(W, H, gl.R8)], k: 0, time: -9, key: '' }; this.masks.set(id, m); }
    if (m.key === key) return m.t[m.k];
    gl.disable(gl.BLEND);
    const live = new Map<number, T>([[this.input, { t: src, h: H, w: W, c: 3, n: 1 }]]);
    this.ops.forEach((o, n) => {
      const a = live.get(o.i)!, [h, w, c] = o.s;
      if (o.op === 'up2') {
        // Blend a little of the previous mask when frames are neighbours, which calms flicker at the edges.
        const near = Math.abs(time - m.time) < 0.07 && time !== m.time;
        const prev = m.t[m.k]; m.k ^= 1;
        this.run('up2', 2, o.act ?? '', a, prev, this.weights.get(n)!, { t: m.t[m.k], w, h, n: 1 }, 1, 0, near ? 0.35 : 0);
        return;
      }
      const out = this.tensor(`${n}`, h, w, c);
      if (o.op === 'mean') {
        const mid = this.tensor(`${n}x`, a.h, 1, a.c);
        this.run('meanx', 0, '', a, null, null, mid);
        this.run('meany', 0, '', mid, null, null, out);
      } else if (o.op === 'conv' || o.op === 'dw') {
        const k = o.w![1][1], s = o.stride!, pad = k > 1 ? Math.floor(Math.max((h - 1) * s + k - a.h, 0) / 2) : 0;
        this.run(o.op, k, o.act ?? '', a, null, this.weights.get(n)!, out, s, pad);
      } else this.run(o.op, 0, '', a, o.j !== undefined ? live.get(o.j)!.t : null, null, out);
      live.set(o.o, out);
    });
    m.key = key; m.time = time;
    return m.t[m.k];
  }

  private eye: { t: WebGLTexture; f: WebGLFramebuffer } | null = null;
  /** Finds the people in one small upright picture: their share of it and the middle of them. For the automatic tools. */
  look(img: OffscreenCanvas): { share: number; cx: number; cy: number } {
    const gl = this.gl, [W, H] = this.size;
    this.eye ??= { t: this.tex(W, H, gl.RGBA8), f: gl.createFramebuffer()! };
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.eye.t);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, img);
    const id = 'eye:look', m = this.mask(id, `${performance.now()}`, -9, this.eye.t), d = new Uint8Array(W * H * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.eye.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, m, 0);
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, d);
    let n = 0, x = 0, y = 0;
    for (let j = 0; j < H; j += 2) for (let i = 0; i < W; i += 2) { const v = d[(j * W + i) * 4]; if (v > 140) { n++; x += i; y += j; } }
    const all = (W * H) / 4;
    return { share: n / all, cx: n ? x / n / W : 0.5, cy: n ? y / n / H : 0.5 };
  }

  drop(live: Set<string>) { for (const [k, m] of this.masks) if (!live.has(k)) { for (const t of m.t) this.gl.deleteTexture(t); this.masks.delete(k); } }
}
