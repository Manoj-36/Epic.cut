// Runs the person-segmentation network on the GPU with plain WebGL2 passes, inside the same
// context that draws the video. No runtime library, no download beyond the 2.8 MB model,
// and the picture never leaves the graphics card. See tools/convert_people.py for the format.
import { unpack } from '../ai/pack.ts';
import { QUAD } from './shaders.ts';

/** One step. i, j, all: whose results it takes, 0 the picture, n + 1 what step n made. d: how much smaller than the picture the result is.
 *  c: channels, k: side of the kernel, w and f: where its weights and its steps and biases begin. */
export interface Op { op: 'conv' | 'dw' | 'pool' | 'add' | 'mul' | 'cat' | 'resize' | 'out'; i: number; j?: number; all?: number[]; k?: number; stride?: number; act?: string; n?: number; d?: number; c?: number; w?: number; f?: number }
export interface Plan { ops: Op[]; sum: Float32Array; weights: Int8Array }
/** Takes the file apart: header, steps and biases, weights as whole numbers. */
export const readPlan = (b: Uint8Array): Plan => {
  const n = new DataView(b.buffer, b.byteOffset, 4).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))) as { floats: number; ops: Op[] }, at = 4 + n;
  return { ops: h.ops, sum: new Float32Array(b.slice(at, at + 4 * h.floats).buffer), weights: new Int8Array(b.slice(at + 4 * h.floats).buffer) };
};
/** The size of every result for a picture of w by h points: height, width, channels. */
export const sizesOf = (ops: Op[], w: number, h: number): [number, number, number][] => {
  const s: [number, number, number][] = [[h, w, 3]];
  for (const o of ops) { const [a, b, c] = s[o.i]; s.push(o.op === 'conv' || o.op === 'dw' ? [Math.ceil(a / o.stride!), Math.ceil(b / o.stride!), o.c!] : o.op === 'pool' ? [o.n!, o.n!, c] : o.op === 'resize' ? [h / o.d!, w / o.d!, c] : o.op === 'cat' ? [a, b, o.all!.reduce((n, i) => n + s[i][2], 0)] : o.op === 'out' ? [h, w, 1] : [a, b, c]); }
  return s;
};
/** The shape a picture is looked at in. The network sees a thing best when it is not squeezed, and more of it in a longer picture. `light`: half the work, for the preview of weaker devices. */
export const viewFor = (w: number, h: number, light = false): [number, number] => { const [a, b, c] = light ? [224, 128, 160] : [320, 192, 256]; return w > h * 1.15 ? [a, b] : h > w * 1.15 ? [b, a] : [c, c]; };
interface T { t: WebGLTexture; h: number; w: number; c: number; n: number } // n = slices of 4 channels, laid side by side
type GL = WebGL2RenderingContext;

const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; out vec4 o;
uniform sampler2D A,B,W; uniform ivec4 u_in,u_out; uniform ivec2 u_p; // height width slices | stride, pad
ivec2 P(){ return ivec2(gl_FragCoord.xy); }`;
const ACT: Record<string, string> = { '': 'r', relu: 'max(r,0.)', hswish: 'r*clamp(r+3.,0.,6.)/6.', hsig: 'clamp(r*.2+.5,0.,1.)' };

const SRC: Record<string, (k: number, act: string) => string> = {
  // Weights: row = output slice; columns = kernel position, input slice, 4 rows of a mat4; last column = bias.
  conv: (k, a) => `${HEAD} void main(){ ivec2 p=P(); int oz=p.x/u_out.y,x=p.x-oz*u_out.y; vec4 r=vec4(0); int c=0;
    for(int dy=0;dy<${k};dy++)for(int dx=0;dx<${k};dx++){ ivec2 q=ivec2(x,p.y)*u_p.x+ivec2(dx,dy)-u_p.y; bool on=q.x>=0&&q.y>=0&&q.x<u_in.y&&q.y<u_in.x;
      for(int z=0;z<u_in.z;z++){ if(on){ vec4 v=texelFetch(A,ivec2(q.x+z*u_in.y,q.y),0)${a.startsWith('first ') ? '*2.-1.' : ''}; r+=mat4(texelFetch(W,ivec2(c,oz),0),texelFetch(W,ivec2(c+1,oz),0),texelFetch(W,ivec2(c+2,oz),0),texelFetch(W,ivec2(c+3,oz),0))*v; } c+=4; } }
    r+=texelFetch(W,ivec2(c,oz),0); o=${ACT[a.replace('first ', '')]}; }`,
  dw: (k, a) => `${HEAD} void main(){ ivec2 p=P(); int oz=p.x/u_out.y,x=p.x-oz*u_out.y; vec4 r=vec4(0);
    for(int dy=0;dy<${k};dy++)for(int dx=0;dx<${k};dx++){ ivec2 q=ivec2(x,p.y)*u_p.x+ivec2(dx,dy)-u_p.y; if(q.x>=0&&q.y>=0&&q.x<u_in.y&&q.y<u_in.x) r+=texelFetch(A,ivec2(q.x+oz*u_in.y,q.y),0)*texelFetch(W,ivec2(dy*${k}+dx,oz),0); }
    r+=texelFetch(W,ivec2(${k * k},oz),0); o=${ACT[a]}; }`,
  meanx: () => `${HEAD} void main(){ ivec2 p=P(); vec4 r=vec4(0); for(int x=0;x<u_in.y;x++) r+=texelFetch(A,ivec2(x+p.x*u_in.y,p.y),0); o=r/float(u_in.y); }`,
  meany: () => `${HEAD} void main(){ ivec2 p=P(); vec4 r=vec4(0); for(int y=0;y<u_in.x;y++) r+=texelFetch(A,ivec2(p.x,y),0); o=r/float(u_in.x); }`,
  add: () => `${HEAD} void main(){ o=texelFetch(A,P(),0)+texelFetch(B,P(),0); }`,
  mul: () => `${HEAD} void main(){ o=texelFetch(A,P(),0)*texelFetch(B,ivec2(P().x/u_out.y,0),0); }`,
  resize: () => `${HEAD} void main(){ ivec2 p=P(); int z=p.x/u_out.y,x=p.x-z*u_out.y; vec2 q=(vec2(x,p.y)+.5)*vec2(u_in.y,u_in.x)/vec2(u_out.y,u_out.x)-.5; vec2 m=vec2(u_in.y-1,u_in.x-1); q=clamp(q,vec2(0),m); ivec2 a=ivec2(floor(q)),b=min(a+1,ivec2(m)); vec2 f=q-vec2(a); int s=z*u_in.y;
    o=mix(mix(texelFetch(A,ivec2(a.x+s,a.y),0),texelFetch(A,ivec2(b.x+s,a.y),0),f.x),mix(texelFetch(A,ivec2(a.x+s,b.y),0),texelFetch(A,ivec2(b.x+s,b.y),0),f.x),f.y); }`,
  // The picture parted into u_p.x by u_p.x fields that may share a row; each becomes its mean.
  pool: () => `${HEAD} void main(){ ivec2 p=P(); int z=p.x/u_out.y,x=p.x-z*u_out.y,n=u_p.x; ivec2 a=ivec2(x*u_in.y/n,p.y*u_in.x/n),b=ivec2(((x+1)*u_in.y+n-1)/n,((p.y+1)*u_in.x+n-1)/n); vec4 r=vec4(0);
    for(int j=a.y;j<b.y;j++)for(int i=a.x;i<b.x;i++) r+=texelFetch(A,ivec2(i+z*u_in.y,j),0); o=r/float((b.x-a.x)*(b.y-a.y)); }`,
  copy: () => `${HEAD} void main(){ o=texelFetch(A,P()-ivec2(u_p.x,0),0); }`,
  out: () => `${HEAD} uniform float u_keep; void main(){ vec2 q=(vec2(P())+.5)*vec2(u_in.y,u_in.x)/vec2(u_out.y,u_out.x)-.5; vec2 m=vec2(u_in.y-1,u_in.x-1); q=clamp(q,vec2(0),m); ivec2 a=ivec2(floor(q)),b=min(a+1,ivec2(m)); vec2 f=q-vec2(a);
    float r=mix(mix(texelFetch(A,a,0).r,texelFetch(A,ivec2(b.x,a.y),0).r,f.x),mix(texelFetch(A,ivec2(a.x,b.y),0).r,texelFetch(A,b,0).r,f.x),f.y); o=mix(vec4(1./(1.+exp(-r))),texelFetch(B,P(),0),u_keep); }`,
};

type Mask = { t: WebGLTexture[]; k: number; time: number; key: string; w: number; h: number };
export class Cutout {
  private progs = new Map<string, { p: WebGLProgram; u: (n: string) => WebGLUniformLocation | null }>();
  private spare: T[] = [];
  private weights = new Map<number, WebGLTexture>();
  private last: number[] = []; // the last step that needs each result
  private fb: WebGLFramebuffer;
  private masks = new Map<string, Mask>();
  /** What `look` is given. */
  readonly size: [number, number] = [256, 256];
  private constructor(private gl: GL, private plan: Plan) {
    this.fb = gl.createFramebuffer()!;
    const from = sizesOf(plan.ops, 256, 256);
    plan.ops.forEach((o, n) => { if (o.w !== undefined) this.weights.set(n, this.pack(o, from[o.i][2])); for (const i of [o.i, ...(o.j !== undefined ? [o.j] : []), ...(o.all ?? [])]) this.last[i] = n; });
  }

  static async load(gl: GL, url: string): Promise<Cutout> {
    if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('This device cannot remove backgrounds this way. Choose with points under Remove BG instead.');
    const r = await fetch(url); if (!r.ok) throw new Error('Remove BG could not be loaded. Check the connection and try again.');
    return new Cutout(gl, readPlan(await unpack(new Uint8Array(await r.arrayBuffer()))));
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

  private pack(o: Op, I: number) {
    const O = o.c!, K = o.k!, { sum, weights } = this.plan, w = (a: number, i: number, p: number) => weights[o.w! + (a * (o.op === 'dw' ? 1 : I) + i) * K * K + p] * sum[o.f! + a], bias = (a: number) => sum[o.f! + O + a];
    let W: number, H: number, f: Float32Array;
    if (o.op === 'conv') {
      const ni = Math.ceil(I / 4), no = Math.ceil(O / 4);
      W = K * K * ni * 4 + 1; H = no; f = new Float32Array(W * H * 4);
      for (let a = 0; a < O; a++) { const row = (a >> 2) * W * 4; for (let p = 0; p < K * K; p++) for (let i = 0; i < I; i++) f[row + ((p * ni + (i >> 2)) * 4 + (i & 3)) * 4 + (a & 3)] = w(a, i, p); f[row + (W - 1) * 4 + (a & 3)] = bias(a); }
    } else {
      W = K * K + 1; H = Math.ceil(O / 4); f = new Float32Array(W * H * 4);
      for (let a = 0; a < O; a++) { const row = (a >> 2) * W * 4; for (let p = 0; p < K * K; p++) f[row + p * 4 + (a & 3)] = w(a, 0, p); f[row + (W - 1) * 4 + (a & 3)] = bias(a); }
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

  /** Room for a result: what an earlier step no longer needs is used again. */
  private room(h: number, w: number, c: number): T {
    const n = Math.ceil(c / 4), i = this.spare.findIndex((s) => s.w * s.n === w * n && s.h === h);
    return i < 0 ? { t: this.tex(w * n, h, this.gl.RGBA16F), h, w, c, n } : { ...this.spare.splice(i, 1)[0], h, w, c, n };
  }

  private run(op: string, k: number, act: string, a: T, b: WebGLTexture | null, w: WebGLTexture | null, out: { t: WebGLTexture; w: number; h: number; n: number }, stride = 1, pad = 0, keep = 0, left = 0, wide = out.w * out.n) {
    const gl = this.gl, p = this.prog(op, k, act);
    gl.useProgram(p.p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, out.t, 0);
    gl.viewport(left, 0, wide, out.h);
    [a.t, b, w].forEach((t, i) => { if (t) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); } gl.uniform1i(p.u('ABW'[i]), i); });
    gl.uniform4i(p.u('u_in'), a.h, a.w, a.n, 0); gl.uniform4i(p.u('u_out'), out.h, out.w, out.n, 0); gl.uniform2i(p.u('u_p'), stride, pad);
    if (op === 'out') gl.uniform1f(p.u('u_keep'), keep);
    gl.uniformMatrix3fv(p.u('u_m'), false, [2, 0, 0, 0, 2, 0, -1, -1, 1]);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  /** `src` holds the upright picture, W by H points, both a multiple of 32. Returns a mask texture of that size, 1 = person. */
  mask(id: string, key: string, time: number, src: WebGLTexture, W = this.size[0], H = this.size[1]): WebGLTexture {
    const gl = this.gl;
    let m = this.masks.get(id);
    if (m && (m.w !== W || m.h !== H)) { for (const t of m.t) gl.deleteTexture(t); m = undefined; }
    if (!m) { m = { t: [this.tex(W, H, gl.R8), this.tex(W, H, gl.R8)], k: 0, time: -9, key: '', w: W, h: H }; this.masks.set(id, m); }
    if (m.key === key) return m.t[m.k];
    gl.disable(gl.BLEND);
    // The network was taught with colours from -1 to 1.
    const live: (T | null)[] = [{ t: src, h: H, w: W, c: 3, n: 1 }], sizes = sizesOf(this.plan.ops, W, H);
    this.plan.ops.forEach((o, n) => {
      const a = live[o.i]!, [h, w, c] = sizes[n + 1];
      if (o.op === 'out') {
        // Blend a little of the previous mask when frames are neighbours, which calms flicker at the edges.
        const near = Math.abs(time - m.time) < 0.07 && time !== m.time;
        const prev = m.t[m.k]; m.k ^= 1;
        this.run('out', 0, '', a, prev, null, { t: m.t[m.k], w, h, n: 1 }, 1, 0, near ? 0.35 : 0);
      } else {
        const out = live[n + 1] = this.room(h, w, c), act = o.act ?? '';
        if (o.op === 'pool' && o.n === 1) { const mid = this.room(a.h, 1, a.c); this.run('meanx', 0, '', a, null, null, mid); this.run('meany', 0, '', mid, null, null, out); this.spare.push(mid); }
        else if (o.op === 'pool') this.run('pool', 0, '', a, null, null, out, o.n!);
        else if (o.op === 'conv' || o.op === 'dw') this.run(o.op, o.k!, n ? act : `first ${act}`, a, null, this.weights.get(n)!, out, o.stride!, o.k! >> 1);
        else if (o.op === 'cat') { let x = 0; for (const i of o.all!) { const p = live[i]!, wide = p.w * p.n; this.run('copy', 0, '', p, null, null, out, x, 0, 0, x, wide); x += wide; } }
        else this.run(o.op, 0, '', a, o.j !== undefined ? live[o.j]!.t : null, null, out);
      }
      for (const i of new Set([o.i, ...(o.j !== undefined ? [o.j] : []), ...(o.all ?? [])])) if (i && this.last[i] === n) { this.spare.push(live[i]!); live[i] = null; }
    });
    // Pictures of another shape need other rooms: only as many are kept as one picture needs, and a few more.
    while (this.spare.length > 48) gl.deleteTexture(this.spare.shift()!.t);
    m.key = key; m.time = time;
    return m.t[m.k];
  }

  private eye: { t: WebGLTexture; f: WebGLFramebuffer } | null = null;
  /** Finds the people in one small upright picture: their share of it and the middle of them. For the automatic tools. */
  look(img: OffscreenCanvas): { share: number; cx: number; cy: number } {
    const [W, H] = this.size, d = this.shape(img);
    let n = 0, x = 0, y = 0;
    for (let j = 0; j < H; j += 2) for (let i = 0; i < W; i += 2) { const v = d[(j * W + i) * 4]; if (v > 140) { n++; x += i; y += j; } }
    const all = (W * H) / 4;
    return { share: n / all, cx: n ? x / n / W : 0.5, cy: n ? y / n / H : 0.5 };
  }
  /** Where people are in such a picture, point by point: the first of every four numbers, 0 to 255. */
  shape(img: OffscreenCanvas): Uint8Array {
    const gl = this.gl, [W, H] = this.size;
    this.eye ??= { t: this.tex(W, H, gl.RGBA8), f: gl.createFramebuffer()! };
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.eye.t);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, img);
    const id = 'eye:look', m = this.mask(id, `${performance.now()}`, -9, this.eye.t), d = new Uint8Array(W * H * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.eye.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, m, 0);
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, d);
    return d;
  }

  drop(live: Set<string>) { for (const [k, m] of this.masks) if (!live.has(k)) { for (const t of m.t) this.gl.deleteTexture(t); this.masks.delete(k); } }
}
