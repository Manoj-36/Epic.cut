// WebGL2 compositor. Draws a project at a moment into a canvas, from pictures handed to it.
import { FEW } from './shaders.roto.ts';
import { detailsOf, pairsOf, withWide } from './details.ts';
import { KEEPS, LIKES_CUT, PASTS, PICKED_TRAIL, STAGE_FX, TRAIL, type Worn, bodyAt, facesAt, fileAt, lies, needOf, reachOf, sparks, wornAt } from '../core/wear.ts';
import { CUT_EDGE, type Clip, type Grade, type Project, type TextStyle, SPREAD, adjustOf, assetOf, backOf, clamp, clipEnd, inOrder, keyed, live, mainTrack, newClip, sourceTime, spreadAt } from '../core/model.ts';
import { EFFECTS, effectSets, FILTERS, OWN_LABELS, OWN_TONES, lookOf, TRANSITIONS, TRANS_SETS } from '../core/catalog.ts';
import { HDR, rawHdr } from './hdr.ts';
import { bendOf, calmAt } from '../core/steady.ts';
import { LIGHTS, mends, onFace } from '../core/relight.ts';
import { MEND } from './shaders.mend.ts';
import { type Pose, fitted, pose } from '../core/geometry.ts';
import { SIZE, type Table, bake, graded } from '../core/grade.ts';
import { cook } from '../core/recipes.ts';
import { type M3, type SceneFile, coverOf, footOf, grown, inClip, sheetOf } from '../core/space.ts';
import { type Crop, STICKER_PX, type TextLayout, type Way as Onto, drawSticker, drawText, layoutText, needsFrames, roomOf, drawnPart } from './text.ts';
import { strokeOf } from '../core/strokes.ts';
import { Cutout, viewFor } from './cutout.ts';
import { CUT_FINE, CUT_FIT, CUT_MEND, CUT_SEED } from './cutedge.ts';
import { COVERS, type Box, manSize, notesOf, stageOf } from './stage.ts';
import { type Matte, matteAt, placed } from './matte.ts';
import { cover, fills } from './hidden.ts';
import { CARE, type Care, SLIDE, SMEAR, SMEAR_V, type Way, shutter, slide, wayOf } from './smear.ts';
import { nearly, nearness } from './shaders.near.ts';
import { COPY, DETAIL, DITHER, DOWN, FX, GRAD, QUAD, QUICKSMALL, SMALLER, THROUGH, TRANS, UP, fxSource, stepSource, guided, layerSource, moveSource, transSource, safe } from './shaders.ts';
import { FLOW_FINE, FLOW_SEE, FLOW_STEP, MOVES, TWEEN } from './shaders.more.ts';

export type Img = VideoFrame | ImageBitmap | OffscreenCanvas | ImageData | null; // null: keep the texture already uploaded
export interface Picture { img: Img; w: number; h: number; rotation: number; key: string; at?: number; more?: { img: NonNullable<Img>; key: string }[]; next?: { img: NonNullable<Img>; key: string; k: number; way: boolean } } // next: the picture filmed after it and how far this moment is on the way there, for slowed clips. at: its time in the file. more: the next pictures of a sped-up clip, to be blended in
export type Pictures = (c: Clip, t: number) => Picture | null;

interface Tex { t: WebGLTexture; w: number; h: number; key: string }
interface Fbo extends Tex { f: WebGLFramebuffer | null } // null: the canvas itself
interface Cut { t: WebGLTexture; box: [number, number, number, number] } // box: the part of the upright picture it covers
/** What an effect on somebody reads besides the picture, see WORN_HEAD in shaders.worn.ts. */
/** Where a clip lies on the canvas: the matrix, and left, top, width and height in points. */
interface Onto2 { m: Float32Array; at: number[] }
const STAGED = new Set(STAGE_FX), NOTES = new Set(['detailboxes', 'detailloops']), ease = (v: number) => { const x = clamp(v, 0, 1); return x * x * (3 - 2 * x); };
interface Rider { man?: Tex; fig?: number; was?: Tex; wc?: number[]; past?: Tex; ring?: Tex; cells?: number[]; eye?: number[]; er?: number; face?: number[]; turn?: number; on?: number; who?: number[]; side?: number; bb?: Box; trail?: Float32Array; box?: number[]; sparks?: ReturnType<typeof sparks>; mid?: number; reach?: number[]; faces?: Float32Array; turns?: Float32Array }
interface Prog { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> }
interface Coming { p: WebGLProgram; parts: WebGLShader[] }

const hex = (s: string): [number, number, number] => { const v = parseInt(s.slice(1, 7), 16) || 0; return [(v >> 16) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255]; };
const MASKS = ['none', 'linear', 'mirror', 'circle', 'rect', 'heart', 'star'];
/** Blends that need to read the picture underneath, in the order the shader numbers them. */
const DEEP: Clip['blend'][] = ['overlay', 'softlight', 'hardlight', 'dodge', 'burn', 'difference', 'linearburn', 'exclusion'];
/** For slowed footage: the sizes it is compared at, and at each size how often the way is corrected. */
const FINE = [256, 128, 64, 32, 16, 8], FINER = [[0, 3, 0], [1, 3, 0], [2, 3, 0], [3, 3, 0], [4, 2, 0], [5, 2, 0]];
const FULL = new Float32Array([2, 0, 0, 0, 2, 0, -1, -1, 1]);
/** Effects an animation borrows. */
const needs = (c: Clip) => { const s = c.animIn + c.animOut + c.animLoop; return [...(/focus|whip|rush|soft/.test(s) ? ['blur'] : []), ...(/glitch/.test(s) ? ['glitch'] : [])]; };
const F = new Float32Array(9), T = new Float32Array(9); // a matrix turned over, and one tilted into a scene

/** For layers without colour work, key, mask or cut-out: one texture read, places worked out per corner. Most pictures
 *  of most projects are only this, and on a weak graphics chip it costs a fraction of the full layer shader. */
const PLAIN_V = `#version 300 es
in vec2 a; uniform mat3 u_m; uniform vec4 u_crop; uniform vec4 u_lean; uniform vec2 u_shift; uniform vec2 u_flip; uniform float u_rot; out vec2 q;
void main(){ vec2 c=mix(a,1.-a,u_flip); c=vec2(mix(u_crop.x,u_crop.z,c.x),mix(u_crop.y,u_crop.w,c.y)); c+=vec2(dot(u_lean.xy,c),dot(u_lean.zw,c))+u_shift;
 q=u_rot<.5?c:u_rot<1.5?vec2(c.y,1.-c.x):u_rot<2.5?1.-c:vec2(1.-c.y,c.x); vec3 p=u_m*vec3(a,1.); gl_Position=vec4(p.xy,0.,p.z); }`;
const PLAIN = `#version 300 es
precision highp float; in vec2 q; out vec4 o; uniform sampler2D u_tex; uniform float u_op;
void main(){ o=texture(u_tex,q)*u_op; }`;
/** An earlier outline laid into the picture an effect works on. */
const PAST = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D u_tex; uniform vec4 u_box; uniform float u_flat;
void main(){ vec2 q=(uv-u_box.xy)/u_box.zw,e=step(0.,q)*step(q,vec2(1)); vec4 s=texture(u_tex,q); o=vec4(mix(s.a,s.r,u_flat)*e.x*e.y); }`;
/** Somebody cut out, with nothing else to do: the same as the full layer shader for a fraction of its cost. */
const TAKEN_V = PLAIN_V.replace('out vec2 q;', 'uniform vec4 u_cutBox; out vec2 q,e;').replace('\n q=', '\n e=(c-u_cutBox.xy)/u_cutBox.zw; q=');
const TAKEN = `#version 300 es
precision highp float; in vec2 q,e; out vec4 o; uniform sampler2D u_tex,u_cut; uniform float u_op;
void main(){ vec4 s=texture(u_tex,q),k=texture(u_cut,e); vec2 i=step(vec2(0),e)*step(e,vec2(1)); k.a*=i.x*i.y; vec3 c=s.a>0.?s.rgb/s.a:vec3(0); c=mix(c,k.rgb,1.-smoothstep(.97,.998,k.a)); float a=s.a*k.a*u_op; o=vec4(clamp(c,0.,1.)*a,a); }`;
/** The same with one or two colour lookups: the table of a filter, then the grade of the clip. */
const plainTables = (look: boolean, table: boolean) => `#version 300 es
precision highp float; in vec2 q; out vec4 o; uniform sampler2D u_tex; uniform float u_op,u_lutK,u_lookK; uniform highp sampler3D ${[look && 'u_look', table && 'u_lut'].filter(Boolean).join()};
${DITHER}
void main(){ vec4 s=texture(u_tex,q); vec3 c=s.a>0.?s.rgb/s.a:vec3(0); c=clamp(c+dith(gl_FragCoord.yx+37.)/255.*step(1./255.,c)*step(c,vec3(254./255.)),0.,1.);
${look ? 'c=mix(c,texture(u_look,c*(32./33.)+.5/33.).rgb,u_lookK);' : ''}${table ? 'c=mix(c,texture(u_lut,c*(32./33.)+.5/33.).rgb,u_lutK);' : ''}
c=clamp(c+dith(gl_FragCoord.xy)/255.,0.,1.); o=vec4(c*s.a,s.a)*u_op; }`;
/** The filter of a clip when its colours come from a table. */
const cooked = new Map(FILTERS.filter((f) => f.cook).map((f) => [f.id, f]));
/** The part of a clip that the canvas shows, as corner and size in shares of it, by its size and where it was put, not by where a move has it just now. */
const seenOf = (c: Clip, po: Pose, w: number, h: number, W: number, H: number, full = false): [number, number, number, number] => {
  const vw = Math.min(1, W / Math.max(1, w * Math.abs(po.sx))), vh = Math.min(1, H / Math.max(1, h * Math.abs(po.sy))), mid = (off: number, v: number) => clamp((1 - v) / 2 - off * v, 0, 1 - v);
  return [mid(full ? 0 : c.x, vw), mid(full ? 0 : c.y, vh), vw, vh];
};
const looked = (c: Clip) => (c.filterAmount > 0 ? cooked.get(c.filter) : undefined);
const layerName = (table: boolean, back: boolean, look: boolean) => `layer${look ? 'L' : ''}${table ? 'T' : ''}${back ? 'B' : ''}`, plainName = (look: boolean, table: boolean) => `plain${look ? 'L' : ''}${table ? 'T' : ''}`;
/** Whether a picture is likely to be shown larger than it is. */
const enlarged = (p: Project, c: Clip) => { const a = c.kind === 'video' || c.kind === 'image' ? p.assets.find((x) => x.id === c.assetId) : null; return !!a?.width && (Math.min(a.width * (1 - c.crop.l - c.crop.r) / p.width, a.height * (1 - c.crop.t - c.crop.b) / p.height) < 0.85 * Math.max(1, c.scale)); };
const COLOR = [36064]; // COLOR_ATTACHMENT0
const M = new Float32Array(9); // the matrix being set, reused for every layer
const jsons = new WeakMap<object, string>();
/** A style object never changes once drawn, so its text form is worked out once. */
const styleKey = (o: object) => { let k = jsons.get(o); if (k === undefined) { k = JSON.stringify(o); jsons.set(o, k); } return k; };

/** The most points one painting of words may have. Phones refuse canvases much larger than the last. */
const PAINT = [3e6, 9e6, 16e6];
/** Whether a layer keeps its place, size and turn for a moment. */
const standsAt = (c: Clip, t: number, W: number, H: number) => {
  const a = pose(c, t), far = W + H;
  return [-0.1, 0.1].every((d) => { const b = pose(c, t + d); return Math.max(Math.abs(a.cx - b.cx), Math.abs(a.cy - b.cy), Math.abs(a.sx - b.sx), Math.abs(a.sy - b.sy), Math.abs(a.rot - b.rot) / 57) * far < 0.04; });
};

export class Compositor {
  gl: WebGL2RenderingContext;
  private progs = new Map<string, Prog>();
  private coming = new Map<string, Coming>(); // handed to the driver, not asked for yet
  private ahead = false; // only hand over, do not wait
  private aside: { COMPLETION_STATUS_KHR: number } | null = null; // the driver compiles beside other work
  private fbos = new Map<string, Fbo>();
  private texs = new Map<string, Tex & { used: number }>();
  private texts = new Map<string, { L: TextLayout; canvas: OffscreenCanvas; used: number; style?: string; size?: number; drawn?: string; crops?: Crop[] }>();
  private grades = new Map<string, { t: WebGLTexture; used: number }>();
  private looks = new Map<string, { t: WebGLTexture; used: number }>();
  /** Colour tables from files, by id. */
  tables = new Map<string, Table>();
  private frame = 0;
  private swept = 0;
  W = 0;
  H = 0;
  lost = false;
  /** Called after the graphics chip came back and everything on it has to be made again. */
  onRestore: () => void = () => {};
  /** Longest side of the first blur step, out of 720. Lower on weak devices. */
  blurMax = 720;
  /** How carefully movement is blurred. */
  care: Care = 2;
  /** True for one picture by itself, as when paused: nothing before or after it, so words may be painted right where they are. */
  posed = false;
  /** From how many points of a picture to one on the canvas on it is made smaller with care, before it is drawn. */
  fine = 1.03;
  private fps = 30;
  /** Set where only little pictures are drawn, so filters need not be exact. */
  small = false;
  /** How much of its size a heavy effect is worked out at, 1 for all of it. Less in the preview of weaker devices, never for an export or a still. */
  lite: () => number = () => 1;
  /** MB of pictures kept on the graphics chip. */
  room = 320;

  constructor(public canvas: OffscreenCanvas) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: true, powerPreference: 'high-performance', desynchronized: false });
    if (!gl) throw new Error('This browser cannot show video here. Update it, or try Chrome, Edge or Safari.');
    this.gl = gl;
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.reset(); this.init(); this.onRestore(); });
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
    this.aside = gl.getExtension('KHR_parallel_shader_compile');
    this.ahead = true;
    this.layerProg(false, false); this.prog('copy', COPY); this.prog('smaller', SMALLER); this.prog('quicksmall', QUICKSMALL); this.prog('grad', GRAD);
    this.prog('plain', PLAIN, PLAIN_V); this.ahead = false;
  }

  private reset() { this.screen = null; this.fences = []; this.progs.clear(); this.coming.clear(); this.fbos.clear(); this.smalls.clear(); this.sizes.clear(); this.texs.clear(); this.grades.clear(); this.looks.clear(); this.canvas.width = 1; }

  private layerProg(table: boolean, back: boolean, look = false, near = false) { const s = () => layerSource(table, back, look); return this.prog(layerName(table, back, look) + (near ? 'N' : ''), near ? () => nearly(s()) : s); }
  private plainProg(look: boolean, table: boolean, near = false) { const s = () => (look || table ? plainTables(look, table) : PLAIN); return this.prog(plainName(look, table) + (near ? 'N' : ''), near ? () => nearly(s()) : s, PLAIN_V); }
  private fx(id: string, way: '' | 'far' | 'near' = '') { return this.prog('fx:' + id + way, () => fxSource(id, way)); }
  private step(n: string) { return this.prog('step:' + n, () => stepSource(n)); }
  /** The programs an effect is drawn with at the clip's amount. */
  private fxAll(id: string, k: number): [string, () => Prog][] {
    const one = (way: '' | 'far' | 'near'): [string, () => Prog] => ['fx:' + id + way, () => this.fx(id, way)], step = (n: string): [string, () => Prog] => ['step:' + n, () => this.step(n)];
    if (id === 'detailboxes' || id === 'detailloops') return [['copy', () => this.prog('copy', COPY)], ['few', () => this.prog('few', FEW)], step('note')];
    if (id === 'dragshutter') return [one(''), ...(k * 1.45 >= 0.5 ? [step('drag')] : [])];
    if (id === 'halfworld') return [one('near'), one('far'), step('water')];
    if (STAGED.has(id) && k >= 0.5) return id === 'plainground' ? [one('near')] : id === 'oneafterother' ? [one('far'), step('one')] : [one('near'), one('far')];
    return [one('')];
  }
  private trans(id: string) { const k = TRANS[id] ? id : 'mix'; return this.prog('tr:' + k, () => transSource(k)); }

  /** Names of the effect and transition programs a project uses that are not compiled yet. */
  private *cold(p: Project | null) {
    for (const [n, s] of [['down', DOWN], ['up', UP]] as const) if (!this.progs.has(n)) yield () => this.prog(n, s);
    if (p) for (const t of p.tracks) for (const c of t.clips) {
      if (c.cutout && !this.progs.has('cutedge')) { yield () => this.prog('cutfit', CUT_FIT); yield () => this.prog('cutseed', CUT_SEED); yield () => this.prog('cutmend', CUT_MEND); yield () => this.prog('cutedge', CUT_FINE); }
      if (c.slowmo && !this.progs.has('tween')) { yield () => this.prog('tween', TWEEN); if (c.slowmo === 'flow') { yield () => this.prog('flowsee', FLOW_SEE); yield () => this.prog('flowfine', FLOW_FINE); } }
      if (c.motion && !this.progs.has('smear')) { yield () => this.prog('smear', SMEAR, SMEAR_V); yield () => this.prog('slide', SLIDE); }
      const g = graded(c.grade), l = !!cooked.get(c.filter);
      if ((g || l) && !this.progs.has(layerName(g, false, l))) yield () => this.layerProg(g, false, l);
      if ((g || l) && !this.progs.has(plainName(l, g))) yield () => this.plainProg(l, g);
      if (!this.progs.has(plainName(l, g) + 'N') && enlarged(p, c)) yield () => this.plainProg(l, g, true);
      if (DEEP.includes(c.blend) && !this.progs.has(layerName(g, true, l))) yield () => this.layerProg(g, true, l);
      if (c.trans && !this.progs.has('tr:' + (TRANS[c.trans.id] ? c.trans.id : 'mix'))) { const id = c.trans.id; yield () => this.trans(id); }
      if (c.trans && guided(c.trans.id) && !this.progs.has('flowstep')) { yield () => this.prog('flowsee', FLOW_SEE); yield () => this.prog('flowstep', FLOW_STEP); }
      for (const id of [c.animIn, c.animOut, c.animLoop]) if (MOVES[id] && !this.progs.has('mv:' + id)) yield () => this.prog('mv:' + id, () => moveSource(id));
      if (needOf(c.effect) === 'cut' && !c.cutout && !this.progs.has('cutedge')) { yield () => this.prog('cutfit', CUT_FIT); yield () => this.prog('cutseed', CUT_SEED); yield () => this.prog('cutmend', CUT_MEND); yield () => this.prog('cutedge', CUT_FINE); }
      if (needOf(c.effect) === 'cut' && !this.progs.has('taken')) yield () => this.prog('taken', TAKEN, TAKEN_V);
      if (FX[c.effect]) for (const [n, f] of this.fxAll(c.effect, c.effectAmount)) if (!this.progs.has(n)) yield f;
      for (const id of needs(c)) if (FX[id] && !this.progs.has('fx:' + id)) yield () => this.fx(id);
    }
  }
  /** True when shaders can be made ready while playing without holding anything up. */
  get eager() { return !!this.aside; }
  /**
   * Gets the shaders a project will need ready, so the first transition or effect does not hitch. The driver gets up
   * to three at a time and is asked for them later, once it says they are done. Each is then used once on a single
   * pixel, because phones finish a shader only at its first use. Does at most one of these steps. True when more are left.
   */
  warm(p: Project | null = null): boolean {
    if (this.lost) return false;
    for (const [name, c] of this.coming) if (!this.aside || this.gl.getProgramParameter(c.p, this.aside.COMPLETION_STATUS_KHR)) {
      const g = this.finish(name, c), gl = this.gl, blank = this.fbo('blank', 1, 1), f = this.fbo('time', 1, 1);
      this.into(f); this.bind(0, blank.t); gl.disable(gl.BLEND); gl.useProgram(g.p);
      if (g.u.u_lut) gl.uniform1i(g.u.u_lut, 2); // a colour table may not share a unit with a picture
      if (g.u.u_look) gl.uniform1i(g.u.u_look, 4);
      this.draw(g, FULL);
      return true;
    }
    if (this.coming.size > 2) return true;
    this.ahead = true;
    try { for (const a of this.cold(p)) { const n = this.coming.size; a(); if (this.coming.size > n) return true; } } finally { this.ahead = false; }
    return this.coming.size > 0;
  }

  private prog(name: string, source: string | (() => string), vert = QUAD): Prog {
    const hit = this.progs.get(name);
    if (hit) return hit;
    let c = this.coming.get(name);
    if (!c) {
      const gl = this.gl, p = gl.createProgram()!, parts: WebGLShader[] = [];
      for (const [type, code] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, typeof source === 'string' ? source : source()]] as const) {
        const s = gl.createShader(type)!;
        gl.shaderSource(s, safe(code)); gl.compileShader(s); gl.attachShader(p, s); parts.push(s);
      }
      gl.bindAttribLocation(p, 0, 'a');
      gl.linkProgram(p);
      this.coming.set(name, (c = { p, parts }));
    }
    return this.ahead ? { p: c.p, u: {} } : this.finish(name, c);
  }
  /** Any question about a program makes the page wait for the driver, so they are all asked here. */
  private finish(name: string, { p, parts }: Coming): Prog {
    const gl = this.gl;
    this.coming.delete(name);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`Shader ${name}: ${parts.map((s) => gl.getShaderInfoLog(s)).join(' ')} ${gl.getProgramInfoLog(p)}`);
    for (const s of parts) gl.deleteShader(s);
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
    // Emptied by hand: Chrome 113 and older lose the first drawing into a new picture otherwise, and a still preview stays black.
    const cut = gl.isEnabled(gl.SCISSOR_TEST); if (cut) gl.disable(gl.SCISSOR_TEST); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); if (cut) gl.enable(gl.SCISSOR_TEST);
    f = { t, f: fb, w, h, key: name };
    this.fbos.set(name, f);
    return f;
  }

  private onto: Fbo | null = null; // what is being drawn on now
  private into(f: Fbo | null, clear?: [number, number, number, number]) {
    const gl = this.gl; this.onto = f;
    gl.bindFramebuffer(gl.FRAMEBUFFER, f?.f ?? null);
    this.up = f && f.f ? 1 : -1;
    gl.viewport(0, 0, f?.w ?? this.canvas.width, f?.h ?? this.canvas.height);
    if (clear) { gl.clearColor(...clear); gl.clear(gl.COLOR_BUFFER_BIT); }
    // Everything will be drawn over: telling a phone's tiled chip so saves it loading the old picture first.
    else if (f && f !== this.target) gl.invalidateFramebuffer(gl.FRAMEBUFFER, COLOR);
  }

  private bind(unit: number, t: WebGLTexture) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); }

  /** The canvas has its first row at the bottom, textures here at the top: -1 turns a drawing over. */
  private up = 1;
  private draw(p: Prog, m: Float32Array) { const gl = this.gl; if (this.up < 0) { F.set(m); F[1] *= -1; F[4] *= -1; F[7] *= -1; m = F; } gl.uniformMatrix3fv(p.u.u_m, false, m); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }

  /** Uploads a picture once per key; the same key keeps its texture. */
  private upload(slot: string, img: Img, key: string, w: number, h: number): Tex {
    const gl = this.gl;
    let t = this.texs.get(slot);
    if (!t && img) t = this.reuse(slot, w, h);
    if (!t) { t = { t: gl.createTexture()!, w: 0, h: 0, key: '', used: 0 }; this.texs.set(slot, t); this.bind(0, t.t); this.params(gl.LINEAR); }
    t.used = this.frame;
    if (t.key !== key && img) {
      this.bind(0, t.t);
      const hdr = rawHdr(img); if (hdr) this.calm(t, img as VideoFrame, w, h, hdr);
      else if (t.w === w && t.h === h && this.partly(t.t, img, w, h)) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, img as TexImageSource);
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img as TexImageSource);
      const grown = t.w * t.h !== w * h;
      t.w = w; t.h = h; t.key = key;
      if (grown) this.tidy();
    }
    return t;
  }
  /** An HDR frame as Safari hands it over, brought to the colours of an ordinary screen. May be asked for in the middle of drawing, so all is put back. */
  private calm(t: Tex, img: VideoFrame, w: number, h: number, kind: number) {
    const gl = this.gl, was = [gl.getParameter(gl.FRAMEBUFFER_BINDING), gl.getParameter(gl.CURRENT_PROGRAM)], view = gl.getParameter(gl.VIEWPORT) as Int32Array, blend = gl.isEnabled(gl.BLEND), cut = gl.isEnabled(gl.SCISSOR_TEST), up = this.up;
    let raw = this.texs.get('hdr:raw'); if (!raw) { raw = { t: gl.createTexture()!, w: 0, h: 0, key: '', used: 0 }; this.texs.set('hdr:raw', raw); this.bind(0, raw.t); this.params(gl.NEAREST); }
    this.bind(0, raw.t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); raw.w = w; raw.h = h; raw.used = this.frame;
    if (t.w !== w || t.h !== h) { this.bind(0, t.t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); }
    const p = this.prog('hdr', HDR), f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.t, 0);
    gl.viewport(0, 0, w, h); gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST); gl.useProgram(p.p); this.up = 1; this.bind(0, raw.t); gl.uniform1i(p.u.u_tex, 0); gl.uniform1f(p.u.u_kind, kind); this.draw(p, FULL);
    gl.bindFramebuffer(gl.FRAMEBUFFER, was[0]); gl.deleteFramebuffer(f); gl.useProgram(was[1]); gl.viewport(view[0], view[1], view[2], view[3]); this.up = up; if (blend) gl.enable(gl.BLEND); if (cut) gl.enable(gl.SCISSOR_TEST); this.bind(0, t.t);
  }
  private sizes = new Map<string, { w: number; h: number; key: string }>();
  /** Playing on a device that falls behind. */
  rough = false;
  /** A picture at about the size it is shown at, `sx` and `sy` times its own. While that size changes in play, as in a zoom, it goes in steps, so that not every picture needs new memory. */
  private smaller(id: string, tex: Tex, key: string, sx: number, sy: number): Tex {
    if (Math.max(sx, sy) * this.fine > 1 || !tex.w) return tex;
    const gl = this.gl, slot = `${id}:small`, last = this.sizes.get(slot), ew = Math.max(2, Math.round(tex.w * Math.min(1, sx))), eh = Math.max(2, Math.round(tex.h * Math.min(1, sy))), still = this.care === 2 || !last || (last.w === ew && last.h === eh), step = (v: number, top: number) => (still ? v : Math.min(top, Math.ceil(v / 64) * 64)), w = step(ew, tex.w), h = step(eh, tex.h), all = `${key}|${w}|${h}${this.rough ? '~' : ''}`;
    const had = this.fbos.get(slot); if (last?.key === all && had?.w === w && had.h === h) { last.w = ew; last.h = eh; return had; }
    // A device that falls behind draws a rougher picture. It must cost less then, or it never catches up: one look at a few points instead of two fine passes.
    if (this.rough) { const p = this.prog('quicksmall', QUICKSMALL), out = this.fbo(slot, w, h); gl.useProgram(p.p); gl.disable(gl.BLEND); gl.uniform1i(p.u.u_tex, 0); this.into(out); this.bind(0, tex.t); gl.uniform2f(p.u.u_step, 1 / w, 1 / h); gl.uniform2f(p.u.u_n, Math.min(4, Math.ceil(tex.w / w / 2)), Math.min(4, Math.ceil(tex.h / h / 2))); this.draw(p, FULL); this.sizes.set(slot, { w: ew, h: eh, key: all }); return out; }
    const p = this.prog('smaller', SMALLER), half = this.fbo(`${id}:half`, w, tex.h), out = this.fbo(slot, w, h); gl.useProgram(p.p); gl.disable(gl.BLEND); gl.uniform1i(p.u.u_tex, 0); gl.uniform1f(p.u.u_a, this.fine < 1.1 ? 3 : 2);
    this.into(half); this.bind(0, tex.t); gl.uniform2f(p.u.u_dir, 1, 0); gl.uniform1f(p.u.u_n, tex.w); gl.uniform1f(p.u.u_k, tex.w / w); this.draw(p, FULL);
    this.into(out); this.bind(0, half.t); gl.uniform2f(p.u.u_dir, 0, 1); gl.uniform1f(p.u.u_n, tex.h); gl.uniform1f(p.u.u_k, tex.h / h); this.draw(p, FULL);
    this.sizes.set(slot, { w: ew, h: eh, key: all }); return out;
  }
  /** A new clip takes over the texture of one that has left the screen: many short clips then cost no new memory. */
  private reuse(slot: string, w: number, h: number) {
    if (w * h < 2e5) return undefined;
    for (const [k, t] of this.texs) if (t.w === w && t.h === h && t.used < this.frame - 1) { this.texs.delete(k); t.key = ''; this.texs.set(slot, t); return t; }
    return undefined;
  }
  /** Lets go of the pictures not shown for longest once they take more than their share. */
  private tidy() {
    let sum = 0; for (const t of this.texs.values()) sum += t.w * t.h * 4;
    if (sum <= this.room * 2 ** 20) return;
    for (const [k, t] of [...this.texs].sort((a, b) => a[1].used - b[1].used)) { if (t.used >= this.frame - 1 || sum <= this.room * 2 ** 20) return; sum -= t.w * t.h * 4; this.gl.deleteTexture(t.t); this.texs.delete(k); }
  }
  /** Gives back all that can be made again. */
  rest() {
    if (this.lost) return;
    const gl = this.gl;
    for (const t of this.texs.values()) gl.deleteTexture(t.t);
    for (const f of this.fbos.values()) { gl.deleteTexture(f.t); gl.deleteFramebuffer(f.f); }
    for (const f of this.smalls.values()) { for (const t of f.t) gl.deleteTexture(t); gl.deleteFramebuffer(f.f); }
    this.smalls.clear(); this.texs.clear(); this.fbos.clear(); this.texts.clear(); this.screen = null;
  }
  /** For tests: MB of pictures on the graphics chip. */
  get held() { let n = 0; for (const m of [this.texs, this.fbos]) for (const t of m.values()) n += t.w * t.h * 4; return n / 2 ** 20; }

  private ways = new Map<string, boolean>();
  /**
   * Whether to refill a texture with texSubImage2D rather than texImage2D. For pictures and text that always wins.
   * For video frames it depends on where the browser keeps them: a frame from the video chip is copied fastest by
   * texImage2D, one decoded by the processor can be five times faster through texSubImage2D. So each kind of frame
   * is timed once, the first time a second one of its size comes along.
   */
  private partly(t: WebGLTexture, img: NonNullable<Img>, w: number, h: number): boolean {
    if (typeof VideoFrame === 'undefined' || !(img instanceof VideoFrame)) return true;
    const kind = `${img.format}|${w}|${h}`, known = this.ways.get(kind);
    if (known !== undefined) return known;
    const gl = this.gl, px = new Uint8Array(4), f = this.fbo('time', 1, 1);
    this.bind(0, t);
    const time = (part: boolean) => {
      let best = Infinity;
      for (let i = 0; i < 2; i++) {
        const a = performance.now();
        if (part) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, img); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        gl.bindFramebuffer(gl.FRAMEBUFFER, f.f); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        best = Math.min(best, performance.now() - a);
      }
      return best;
    };
    const whole = time(false), part = time(true), r = part < whole * 0.8;
    this.ways.set(kind, r);
    return r;
  }

  /**
   * Blurs by shrinking step by step and growing back. The steps are fractions of a picture 720 pixels long whatever
   * the real size is, so a small preview, a big export and a weak phone all show the same blur. The largest steps
   * hardly change the look but cost the most, so they are left out as far as `blurMax` asks.
   */
  private blur(src: WebGLTexture, w: number, h: number, amount: number, tag: string, rough = false, tight = 1): Fbo {
    const gl = this.gl;
    const levels = clamp(Math.round(2 + amount * 4), 2, 6);
    const down = this.prog('down', DOWN), up = this.prog('up', UP);
    gl.disable(gl.BLEND);
    const base = (720 * tight) / Math.max(w, h); // tight: above 1 the steps are that much finer, so it blurs less
    let from = 1;
    while (720 / 2 ** from > Math.min(this.blurMax, Math.max(w, h)) && from < 3) from++;
    from = Math.min(from, levels - 2);
    let t = src, f!: Fbo;
    gl.useProgram(down.p); gl.uniform1i(down.u.u_tex, 0);
    for (let i = from; i < levels; i++) {
      f = this.fbo(`${tag}${i}`, (w * base) / 2 ** i, (h * base) / 2 ** i);
      this.into(f); this.bind(0, t);
      gl.uniform2f(down.u.u_px, 0.5 / f.w, 0.5 / f.h);
      this.draw(down, FULL);
      t = f.t;
    }
    gl.useProgram(up.p); gl.uniform1i(up.u.u_tex, 0);
    const spread = 0.6 + amount;
    for (let i = levels - 2; i >= from + (rough ? 1 : 0); i--) { // rough: for what is smeared afterwards anyway, without the last and largest step
      f = this.fbo(`${tag}u${i}`, (w * base) / 2 ** i, (h * base) / 2 ** i);
      this.into(f); this.bind(0, t);
      gl.uniform2f(up.u.u_px, (0.5 * spread) / f.w, (0.5 * spread) / f.h);
      this.draw(up, FULL);
      t = f.t;
    }
    return f;
  }

  /** What the canvas shows of the clip an effect works on, for those that lie along its edges or in its middle. */
  private seen: [number, number, number, number] = [0, 0, 1, 1];
  /**
   * Runs a named effect over a texture and returns the result. `onto`: the clip fills its place on the canvas point for point, so the effect may
   * draw there at once, without a picture of its own; then the answer is null.
   */
  private effect(id: string, amount: number, src: Tex, time: number, tag: string, c?: Clip, on?: Rider | null, onto?: Onto2 | null): Tex | null {
    const e = EFFECTS.find((x) => x.id === id);
    if (!e || amount <= 0 || (!on && needOf(id))) return src; // nobody to sit on: the picture stays as it is
    const gl = this.gl, tones = c?.tones ?? OWN_TONES[id], size = c?.effectSize ?? 1, t = time * (c?.effectSpeed ?? 1), asp = src.w / src.h, word = OWN_LABELS[id] ? this.label(c?.effectLabel ?? OWN_LABELS[id], id) : null;
    const b = e.blur ? this.blur(on?.man?.t ?? src.t, src.w, src.h, e.blur === true ? amount : effectSets(id).size === 'Width' ? clamp(e.blur * size, 0, 1) : e.blur, tag + 'b', id === 'dragshutter' && this.drags(amount, t)) : null;
    const dress = (p: Prog) => {
      gl.useProgram(p.p); this.bind(0, src.t); this.bind(1, b?.t ?? src.t);
      gl.uniform1i(p.u.u_tex, 0); gl.uniform1i(p.u.u_blur, 1);
      gl.uniform1f(p.u.k, amount); gl.uniform1f(p.u.t, t);
      if (p.u.u_sz) gl.uniform1f(p.u.u_sz, size);
      gl.uniform2f(p.u.u_res, src.w, src.h); if (p.u.u_seen) gl.uniform4f(p.u.u_seen, ...this.seen);
      if (p.u.u_two) { gl.uniform1f(p.u.u_two, tones ? 1 : 0); if (tones) { gl.uniform3fv(p.u.u_c1, hex(tones[0])); gl.uniform3fv(p.u.u_c2, hex(tones[1])); } } else if (tones && !on && p.u.u_c1) { gl.uniform3fv(p.u.u_c1, hex(tones[0])); if (p.u.u_c2) gl.uniform3fv(p.u.u_c2, hex(tones[1])); }
      if (p.u.u_opt) gl.uniform1f(p.u.u_opt, c?.effectWay ?? 0);
      if (p.u.u_left) gl.uniform1f(p.u.u_left, c ? (c.dur - time) * (c.effectSpeed ?? 1) : 1e3); else if (tones && !on && p.u.u_c1) { gl.uniform3fv(p.u.u_c1, hex(tones[0])); gl.uniform3fv(p.u.u_c2, hex(tones[1])); }
      if (on) this.ride(p, on, tones); else if (tones && !p.u.u_two) { if (p.u.u_c1) gl.uniform3fv(p.u.u_c1, hex(tones[0])); if (p.u.u_c2) gl.uniform3fv(p.u.u_c2, hex(tones[1])); }
      if (p.u.u_tag && word) { this.bind(7, word.t); gl.uniform1i(p.u.u_tag, 7); gl.uniform1f(p.u.u_ta, word.w / word.h); }
    };
    gl.disable(gl.BLEND);
    if (id === 'detailboxes' || id === 'detailloops') {
      const d = this.details(src, id === 'detailloops'), own = !onto && src.key.endsWith(':pre'), f = onto ? this.target! : own ? (src as Fbo) : this.fbo(tag + 'fx', src.w, src.h);
      if (!onto && !own) { const cp = this.prog('copy', COPY); gl.useProgram(cp.p); this.into(f); this.bind(0, src.t); gl.uniform1i(cp.u.u_tex, 0); gl.uniform1f(cp.u.u_dim, 1); this.draw(cp, FULL); }
      const p = this.step('note'), v = onto ?? { m: FULL, at: [0, 0, f.w, f.h] }; dress(p); this.over(f); gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD);
      for (const n of notesOf(id, d, size, asp)) {
        if (!this.part(f, v, n.box)) continue;
        gl.blendFuncSeparate(n.how ? gl.DST_ALPHA : gl.ONE, n.how ? gl.ONE_MINUS_SRC_ALPHA : gl.ONE_MINUS_SRC_COLOR, gl.ZERO, gl.ONE);
        gl.uniform1f(p.u.u_how, n.how); gl.uniform1f(p.u.u_f, n.f); gl.uniform4f(p.u.u_b, ...n.b); gl.uniform4f(p.u.u_n, ...n.n); this.draw(p, v.m);
      }
      gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND); return onto ? null : f;
    }
    if (id === 'dragshutter' && this.drags(amount, t)) {
      // A short smear and a long one over it. All of it is soft, most of all along the way, so it is worked out small.
      const p = this.step('drag'), g = Math.min(1, amount * 1.45) * ease((t + 0.012) / 0.085), x = 0.58 * size * g, y = -x * asp * 0.07, s = 540 / Math.max(src.w, src.h), one = this.fbo(tag + 'fx1', (src.w * s) / 1.5, src.h * s), two = this.fbo(tag + 'fx', (src.w * s) / 1.5, src.h * s);
      dress(p); this.into(one); this.bind(0, b!.t); gl.uniform2f(p.u.u_dg, x / 8, y / 8); gl.uniform1f(p.u.u_fall, 0); this.draw(p, FULL);
      this.into(two); this.bind(0, one.t); gl.uniform2f(p.u.u_dg, x, y); gl.uniform1f(p.u.u_fall, 0.55); this.draw(p, FULL); return two;
    }
    const st = on?.who && on.bb && STAGED.has(id) && (id === 'halfworld' || amount >= 0.5) ? stageOf(id, t, size, asp, on.who, on.bb, word ? word.w / word.h : 1) : null;
    const q = e.heavy && !onto ? this.lite() : 1, f = onto ? this.target! : this.fbo(tag + 'fx', src.w * q, src.h * q);
    if (!st) { const p = this.fx(id); this.into(f); dress(p); this.draw(p, FULL); return f; }
    let sea: Fbo | null = null; const v = onto ?? { m: FULL, at: [0, 0, f.w, f.h] };
    if (id === 'halfworld') { const p = this.step('water'), x = st.parts[1].box[0]; sea = this.fbo(tag + 'sea', f.w / 2, f.h); dress(p); this.into(sea); this.part(sea, { m: FULL, at: [0, 0, sea.w, sea.h] }, [x - 0.01, 0, 1, 1]); this.draw(p, FULL); gl.disable(gl.SCISSOR_TEST); }
    if (onto) this.over(f); else this.into(f);
    if (st.flat) { const a = hex(tones![0]); this.part(f, v, [0, 0, 1, 1]); gl.clearColor(a[0], a[1], a[2], 1); gl.clear(gl.COLOR_BUFFER_BIT); }
    let was: Prog | null = null;
    for (const x of st.parts) {
      const p = x.one ? this.step('one') : this.fx(id, x.far ? 'far' : 'near'); if (p !== was) { dress(p); if (sea) this.bind(1, sea.t); was = p; }
      if (!this.part(f, v, x.box)) continue;
      if (x.one) { gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.uniform4f(p.u.u_at, ...x.one); } else if (onto && id === 'halfworld') this.blend('normal');
      this.draw(p, v.m);
    }
    gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND); return onto ? null : f;
  }
  /** Whether the smear is there: before that the sharp picture shows through. */
  private drags(amount: number, t: number) { return Math.min(1, amount * 1.45) * ease((t + 0.012) / 0.085) >= 0.5; }
  /** Goes on drawing over what is there. */
  private over(f: Fbo) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, f.f); this.up = f.f ? 1 : -1; gl.viewport(0, 0, f.w, f.h); }
  /** Keeps what is drawn next to a part of the picture. False when nothing of it is on the canvas. */
  private part(f: Fbo, v: Onto2, b: Box): boolean {
    const gl = this.gl, [x, y, w, h] = v.at, x0 = Math.max(0, Math.round(x), Math.floor(x + b[0] * w) - 1), y0 = Math.max(0, Math.round(y), Math.floor(y + b[1] * h) - 1), x1 = Math.min(f.w, Math.round(x + w), Math.ceil(x + b[2] * w) + 1), y1 = Math.min(f.h, Math.round(y + h), Math.ceil(y + b[3] * h) + 1); if (x1 <= x0 || y1 <= y0) return false;
    gl.enable(gl.SCISSOR_TEST); gl.scissor(x0, f.f ? y0 : f.h - y1, x1 - x0, y1 - y0); return true;
  }

  /** The word of an effect that has one, white, cut close to its letters. */
  private label(word: string, id: string): Tex {
    const key = `label|${id}|${word}|${this.fontEpoch}`, S = 96; if (this.texs.get(`label:${id}`)?.key === key) return this.upload(`label:${id}`, null, key, 0, 0);
    const font = id === 'closeupbox' ? `500 ${S}px Geist, "Noto Sans Kannada", sans-serif` : id === 'measured' ? `500 ${S}px "JetBrains Mono", "Noto Sans Kannada", monospace` : `600 ${S}px Geist, "Noto Sans Kannada", sans-serif`, cv = new OffscreenCanvas(8, 8); let x = cv.getContext('2d')!; x.font = font;
    const text = word.trim() || ' ', m = x.measureText(text), up = Math.ceil(m.actualBoundingBoxAscent) || S * 0.7, down = Math.max(0, Math.ceil(m.actualBoundingBoxDescent)), w = clamp(Math.ceil(m.width), 8, 2048); cv.width = w; cv.height = up + down; x = cv.getContext('2d')!; x.font = font; x.fillStyle = '#fff'; x.fillText(text, 0, up, w);
    return this.upload(`label:${id}`, cv, key, cv.width, cv.height);
  }
  /** Boxes round the details of a picture, found anew in every picture, so any moment looks the same however one got there. */
  private details(src: Tex, pairs = false): Float32Array {
    const gl = this.gl, wide = src.w >= src.h, w = wide ? 64 : Math.max(16, Math.round((64 * src.w) / src.h)), h = wide ? Math.max(16, Math.round((64 * src.h) / src.w)) : 64, f = this.fbo('details', w, h), p = this.prog('few', FEW), d = new Uint8Array(w * h * 4);
    gl.disable(gl.BLEND); gl.useProgram(p.p); this.into(f); this.bind(0, src.t); gl.uniform1i(p.u.u_tex, 0); gl.uniform2f(p.u.u_px, 1 / w, 1 / h); this.draw(p, FULL); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, d); const all = detailsOf(d, w, h); return pairs ? pairsOf(all, src.w / src.h) : withWide(all, src.w / src.h);
  }

  private ride(p: Prog, o: Rider, tones?: [string, string]) {
    const gl = this.gl, u = p.u, four = (n: string, v?: number[]) => { if (u[n] && v) gl.uniform4f(u[n], v[0], v[1], v[2], v[3]); }, one = (n: string, v = 0) => { if (u[n]) gl.uniform1f(u[n], v); };
    [[o.man, 'u_man', 3], [o.past, 'u_past', 5], [o.ring, 'u_ring', 6], [o.was, 'u_was', 7]].forEach((x) => { const [t, n, i] = x as [Tex | undefined, string, number]; if (t && u[n]) { this.bind(i, t.t); gl.uniform1i(u[n], i); } });
    four('u_eye', o.eye); four('u_face', o.face); four('u_who', o.who); four('u_box', o.reach ?? [2, 2, 2, 2]); if (u['u_fs[0]'] && o.faces) { gl.uniform4fv(u['u_fs[0]'], o.faces); gl.uniform1fv(u['u_ft[0]'], o.turns!); } one('u_er', o.er); one('u_turn', o.turn); one('u_on', o.on); one('u_side', o.side ?? 1); one('u_mid', o.mid ?? o.who?.[0]); one('u_fig', o.fig); one('u_wk', o.wc ? 1 : 0); if (u['u_wc[0]'] && o.wc) gl.uniform3fv(u['u_wc[0]'], o.wc);
    if (u['u_sp[0]'] && o.sparks) { gl.uniform4fv(u['u_sp[0]'], o.sparks.at); gl.uniform1fv(u['u_sl[0]'], o.sparks.light); } if (u['u_tr[0]'] && o.trail) gl.uniform3fv(u['u_tr[0]'], o.trail); if (u['u_bb[0]'] && o.box) gl.uniform4fv(u['u_bb[0]'], o.box); if (u['u_cell[0]'] && o.cells) gl.uniform3fv(u['u_cell[0]'], o.cells);
    if (tones && u.u_c1) gl.uniform3fv(u.u_c1, hex(tones[0])); if (tones && u.u_c2) gl.uniform3fv(u.u_c2, hex(tones[1]));
  }

  /** Places of the eyes, the face or the hands in the picture an effect works on, `w` by `h`. Null when nothing is seen at this moment. */
  private spots(c: Clip, k: Worn, id: string, t: number, at: number, w: number, h: number): Rider | null {
    const [ox, oy, sx, sy] = lies(c), asp = w / h, fx = Math.sign(sx), fy = Math.sign(sy), len = asp / Math.abs(sx), here = (q: NonNullable<ReturnType<typeof wornAt>>) => ({ x: (q.x - ox) / sx, y: (q.y - oy) / sy, w: q.w * len, h: q.h * len, r: q.r * fx * fy, on: q.on });
    if (id === 'faceblur') { const l = facesAt(k.faces ?? k.face, at).map(here); if (!l.length) return null; const faces = new Float32Array(32), turns = new Float32Array(8); l.forEach((q, i) => { faces.set([q.x, q.y, q.w, q.h], i * 4); turns[i] = q.r; }); return { faces, turns }; }
    const eyes = (s: number) => { const q = wornAt(k.eyes, s); if (!q) return null; const e = here(q), d = (e.w / 1.35) * 0.34, dx = (Math.cos(e.r) * d) / asp, dy = Math.sin(e.r) * d, out = [e.x - dx, e.y - dy, e.x + dx, e.y + dy]; return { q: e, out }; };
    const T = TRAIL[id], hands = needOf(id) === 'hands', now = eyes(at), f = wornAt(k.face, at), out: Rider = {}; if (!hands && (!now || !f)) return null;
    if (now && f) { const g = here(f); Object.assign(out, { eye: now.out, er: (now.q.w / 1.35) * 0.15, face: [g.x, g.y, g.w, g.h], turn: now.q.r, on: Math.min(now.q.on, g.on), side: ((k.face![0][1] - ox) / sx) < 0.5 ? 1 : -1 }); }
    if (T) {
      const dt = T.dt / (T.grid ? c.effectSpeed ?? 1 : 1), l = t - c.start, n = Math.floor(l / dt + 1e-4), tr = (out.trail = new Float32Array(96)); let any = false;
      for (let j = 0; j < 16; j++) {
        const z = T.grid ? (n - j) * dt : l - j * dt, s = fileAt(c, c.start + Math.max(0, z)), before = z < -1e-6 ? 0 : 1;
        const two = hands ? [wornAt(k.left, s), wornAt(k.right, s)].map((q) => { const v = q && here(q); return v ? [v.x, v.y, v.on] : null; }) : (() => { const e = eyes(s); return e ? [[e.out[0], e.out[1], e.q.on], [e.out[2], e.out[3], e.q.on]] : [null, null]; })();
        two.forEach((v, i) => { const o = (i * 16 + j) * 3; if (v) { tr.set([v[0], v[1], v[2] * before], o); any ||= v[2] * before > 0; } else if (j) { tr[o] = tr[o - 3]; tr[o + 1] = tr[o - 2]; } });
      }
      out.box = [0, 1].flatMap((i) => { const b = [2, 2, -1, -1]; for (let j = 0; j < 16; j++) { const o = (i * 16 + j) * 3; if (tr[o + 2] > 0) { b[0] = Math.min(b[0], tr[o]); b[1] = Math.min(b[1], tr[o + 1]); b[2] = Math.max(b[2], tr[o]); b[3] = Math.max(b[3], tr[o + 1]); } } return b; });
      if (T.grid) { out.sparks = sparks(tr, [clamp(l / dt - n, 0, 1), n % 1024], T.dt, asp, c.effectSize ?? 1); out.box = out.sparks.box; }
      if (hands && !any) return null;
    }
    return out;
  }
  /** The middle, foot, width and height of a person in the picture an effect works on, evened out over two seconds so that copies do not tremble with every step. */
  private stand(c: Clip, m: Matte | undefined, at: number): number[] {
    if (!m?.t.length) { const q = bodyAt(c.worn?.body, at); if (!q) return [0.5, 0.98, 0.42, 0.8]; const [ox, oy, sx, sy] = lies(c), d = (q[1] - oy) / sy, e = (q[1] - q[3] - oy) / sy; return [(q[0] - ox) / sx, Math.max(d, e), Math.abs(q[2] / sx), Math.abs(e - d)]; }
    const [ox, oy, sx, sy] = lies(c), n = m.t.length, sum = [0, 0, 0, 0]; let w = 0, i = matteAt(m, at).i; while (i > 0 && m.t[i - 1] > at - 1) i--;
    for (; i < n && m.t[i] < at + 1; i++) { const r = m.rect.subarray(4 * i, 4 * i + 4), g = Math.exp(-3 * (m.t[i] - at) ** 2) * (r[2] * r[3] > 1e-4 ? 1 : 0), x0 = clamp(r[0], 0, 1), x1 = clamp(r[0] + r[2], 0, 1), y0 = clamp(r[1], 0, 1), y1 = clamp(r[1] + r[3], 0, 1), a = (x0 - ox) / sx, b = (x1 - ox) / sx, d = (y0 - oy) / sy, e = (y1 - oy) / sy; w += g; [(a + b) / 2, Math.max(d, e), Math.abs(b - a), Math.abs(e - d)].forEach((v, k) => { sum[k] += v * g; }); }
    return w ? sum.map((v) => v / w) : [0.5, 0.98, 0.42, 0.8];
  }
  private reaches = new WeakMap<Matte, Map<number, number[] | null>>();
  /** How far the outline reaches at a moment of the file (left, top, right, bottom of the picture an effect works on), or null when nobody is there. With the quick finder it is the box around the people, evened out a little. */
  private reach(c: Clip, m: Matte | undefined, at: number): number[] | null {
    const [ox, oy, sx, sy] = lies(c), turn = (q: number[]) => { const x = [(q[0] - ox) / sx, (q[2] - ox) / sx], y = [(q[1] - oy) / sy, (q[3] - oy) / sy]; return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y), (q[4] - ox) / sx]; };
    if (!m?.t.length) { const q = bodyAt(c.worn?.body, at, 0.3); return q && turn([q[0] - q[2] / 2, q[1] - q[3], q[0] + q[2] / 2, q[1], q[0]]); }
    let kept = this.reaches.get(m); if (!kept) this.reaches.set(m, (kept = new Map())); const of = (i: number) => { let q = kept.get(i); if (q === undefined) { const r = m.rect.subarray(4 * i, 4 * i + 4), w = m.size[2 * i], h = m.size[2 * i + 1], b = r[2] * r[3] > 1e-6 ? reachOf(m.get(i), w, h) : null; q = b && [r[0] + (b[0] / w) * r[2], r[1] + (b[1] / h) * r[3], r[0] + (b[2] / w) * r[2], r[1] + (b[3] / h) * r[3], r[0] + (b[4] / w) * r[2]]; kept.set(i, q); } return q; };
    // The looks next to it even out the last trembling of the edge.
    const p = matteAt(m, at), i = p.i, sum = [0, 0, 0, 0, 0]; if (!of(i)) return null; let w = 0; for (let j = Math.max(0, i - 2); j <= Math.min(m.t.length - 1, i + 2); j++) { const q = of(j), g = Math.exp(-900 * (m.t[j] - at) ** 2) + (j === i ? 1 - p.u : 0) + (j === p.j ? p.u : 0) + 1e-6; if (q) { q.forEach((v, k) => { sum[k] += v * g; }); w += g; } } return turn(sum.map((v) => v / w));
  }
  /** The way the middle of somebody took over the last moments, 11 points, the newest first. */
  private wake(c: Clip, m: Matte | undefined, t: number): Rider {
    const dt = PICKED_TRAIL * (c.effectSize ?? 1), l = t - c.start, tr = new Float32Array(96), b = [2, 2, -1, -1], way: ([number, number] | null)[] = [];
    for (let j = 0; j < 14; j++) { const z = l - j * dt, q = z < -1e-6 ? null : this.reach(c, m, fileAt(c, c.start + z)); way.push(q && [q[4], (q[1] + q[3]) / 2]); }
    // Steps make somebody bob; the way itself is what is left when a few points are taken together. The newest stays where they are.
    let last: number[] | null = null; for (let j = 0; j < 11; j++) { const q = way[j]; if (q) { const n = [0, 0]; let w = 0; for (let i = Math.max(0, j - 2); i <= Math.min(13, j + 2); i++) { const v = way[i], g = Math.exp(-((i - j) ** 2) / 2) * (Math.abs(i - j) <= j ? 1 : 0); if (v) { n[0] += v[0] * g; n[1] += v[1] * g; w += g; } } last = n.map((v) => v / w); b[0] = Math.min(b[0], last[0]); b[1] = Math.min(b[1], last[1]); b[2] = Math.max(b[2], last[0]); b[3] = Math.max(b[3], last[1]); } if (last) tr.set([last[0], last[1], q ? 1 : 0], j * 3); }
    return { trail: tr, box: [...b, 2, 2, -1, -1] };
  }
  /** The outline at four earlier moments, small, one in each channel. Straight from the outline file, so any moment looks the same however one got there. */
  private before(c: Clip, m: Matte | undefined, man: Tex, t: number, w: number, h: number): Tex {
    const gl = this.gl, s = 400 / Math.max(w, h), f = this.fbo(`${c.id}:past`, w * s, h * s), p = this.prog('past', PAST), [ox, oy, sx, sy] = lies(c); this.into(f, [0, 0, 0, 0]); gl.disable(gl.BLEND); gl.useProgram(p.p); gl.uniform1i(p.u.u_tex, 0);
    for (let j = 0; j < 4; j++) {
      let tex = man.t, box = [0, 0, 1, 1], flat = false;
      if (m) { const z = t - (j + 1) * 0.11, i = matteAt(m, fileAt(c, Math.max(c.start, z))).i; tex = this.cells(`${c.id}:matte-${i % 32}`, `${c.matte}|${i}`, m.size[2 * i], m.size[2 * i + 1], () => m.get(i)); const r = m.rect.subarray(4 * i, 4 * i + 4); box = [(r[0] - ox) / sx, (r[1] - oy) / sy, r[2] / sx, r[3] / sy]; flat = true; }
      this.bind(0, tex); gl.colorMask(j === 0, j === 1, j === 2, j === 3); gl.uniform4f(p.u.u_box, box[0], box[1], box[2], box[3]); gl.uniform1f(p.u.u_flat, flat ? 1 : 0); this.draw(p, FULL);
    }
    gl.colorMask(true, true, true, true); return f;
  }
  /** Copies of the person at steady earlier moments: which ones there are, by clip. */
  private kept = new Map<string, { key: string; n: number[]; late: number[]; fine?: number[] }>();
  /** How finely a copy is kept, in pixels of the canvas: one taken for a small picture is taken again for a large one. */
  private fineness = () => this.W * Math.min(1, (this.blurMax < 720 ? 720 : 1200) / Math.max(1, this.W, this.H));
  private keptKey = (c: Clip) => `${c.effect}|${c.effectSpeed ?? 1}|${PASTS[c.effect] ? c.effectSize ?? 1 : ''}|${c.matte}|${c.assetId}|${c.start}|${c.in}|${c.span}|${c.reverse}|${JSON.stringify(c.crop)}|${c.flipH}|${c.flipV}|${JSON.stringify(c.cutEdge ?? 0)}|${JSON.stringify(c.curve ?? 0)}`;
  /** Copy `i` belongs to the first picture of the project at or after its moment, so playing, jumping and exporting take the same one. */
  private keepAt = (i: number, step: number) => Math.ceil(i * step * this.fps - 0.01) / this.fps;
  private keepNow(s: number, step: number) { let n = Math.floor(s / step + 1e-4); if (n >= 0 && this.keepAt(n, step) > s + 2e-3) n--; return n; }
  /** Earlier moments of the timeline whose copy is missing for a clip that leaves copies behind, after a jump, or was taken more than one picture late, by a device that skips. */
  owes(c: Clip, t: number): number[] {
    if (PASTS[c.effect]) {
      if (c.effectAmount <= 0 || c.kind !== 'video' || c.still) return []; const step = this.pastStep(c), n = this.keepNow(t - c.start, step), k = this.kept.get(c.id), had = k && k.key === this.keptKey(c) && this.fbos.has(`${c.id}:was`) ? k.n.filter((_, i) => k.late[i] < 0.4 / this.fps) : [];
      return [7, 6, 5, 4, 3, 2, 1, 0].map((j) => n - j).filter((i) => i >= 0 && !had.includes(i)).map((i) => c.start + this.keepAt(i, step));
    }
    const step = KEEPS[c.effect] && KEEPS[c.effect] / (c.effectSpeed ?? 1), m = c.matte && this.mattes.get(c.matte); if (!step || c.effectAmount <= 0 || (c.matte && !m) || (!c.matte && !this.cutout) || c.kind !== 'video' || c.still) return [];
    const k = this.kept.get(c.id), had = k && k.key === this.keptKey(c) && this.fbos.has(`${c.id}:ring`) ? k.n.filter((_, i) => k.late[i] < 0.4 / this.fps && k.fine![i] > 0.6 * this.fineness()) : [], n = this.keepNow(t - c.start, step); return [3, 2, 1, 0].map((j) => n - j).filter((i) => i >= 0 && !had.includes(i)).map((i) => c.start + this.keepAt(i, step));
  }
  private pastStep = (c: Clip) => PASTS[c.effect] * (c.effectSize ?? 1);
  /** The last pictures of a clip, small, in rows of four, for smears over time. Which ones are taken follows the same rule as the copies above. */
  private lately(c: Clip, now: Tex, t: number): Rider {
    const gl = this.gl, step = this.pastStep(c), l = t - c.start, n = this.keepNow(l, step), key = this.keptKey(c), s = (this.blurMax < 720 ? 400 : 640) / Math.max(now.w, now.h), name = `${c.id}:was`, w = 4 * Math.round(now.w * s), h = 2 * Math.round(now.h * s), had = this.fbos.get(name), f = had && Math.abs(had.w - w) < 9 && Math.abs(had.h - h) < 9 ? had : this.fbo(name, w, h);
    let k = this.kept.get(c.id); if (!k || k.key !== key || f !== had) { k = { key, n: Array(8).fill(-9), late: Array(8).fill(0) }; this.kept.set(c.id, k); }
    const slot = n & 7, late = l - this.keepAt(n, step);
    if (n >= 0 && late < 0.13 && (k.n[slot] !== n || (k.late[slot] > 0.4 / this.fps && late < k.late[slot] - 0.001))) { const p = this.prog('copy', COPY); gl.bindFramebuffer(gl.FRAMEBUFFER, f.f); this.up = 1; gl.viewport(((slot & 3) * f.w) / 4, ((slot >> 2) * f.h) / 2, f.w / 4, f.h / 2); gl.disable(gl.BLEND); gl.useProgram(p.p); this.bind(0, now.t); gl.uniform1i(p.u.u_tex, 0); gl.uniform1f(p.u.u_dim, 1); this.draw(p, FULL); k.n[slot] = n; k.late[slot] = late; }
    const wc: number[] = []; for (let j = 7; j >= 0; j--) { const i = n - j, q = i & 7, there = i >= 0 && k.n[q] === i; wc.push(q & 3, q >> 2, there ? j : -1); } return { was: f, wc };
  }
  private ring(c: Clip, man: Tex, t: number): { ring: Tex; cells: number[] } {
    const gl = this.gl, step = KEEPS[c.effect] / (c.effectSpeed ?? 1), l = (t - c.start) / step + 1e-4, n = this.keepNow(t - c.start, step), key = this.keptKey(c), long = this.blurMax < 720 ? 720 : 1200, s = long / Math.max(man.w, man.h), name = `${c.id}:ring`, w = Math.round((man.w * s) / 2) * 2, h = Math.round((man.h * s) / 2) * 2;
    const had = this.fbos.get(name), f = had && Math.abs(had.w - 2 * w) < 9 && Math.abs(had.h - 2 * h) < 9 ? had : this.fbo(name, 2 * w, 2 * h); let k = this.kept.get(c.id);
    if (!k || k.key !== key || f !== had) { k = { key, n: [-9, -9, -9, -9], late: [0, 0, 0, 0], fine: [0, 0, 0, 0] }; this.kept.set(c.id, k); }
    const at = (i: number) => [i & 1, (i >> 1) & 1], slot = n & 3, late = t - c.start - this.keepAt(n, step), fine = this.fineness();
    // A copy is of the first picture at or after its moment. One that comes much too late, after a jump, is not taken: the engine then asks for the right picture.
    if (n >= 0 && late < 0.13 && (k.n[slot] !== n || (k.late[slot] > 0.4 / this.fps && late < k.late[slot] - 0.001) || (late < 0.4 / this.fps && fine > 1.5 * k.fine![slot]))) { const [x, y] = at(slot), p = this.prog('copy', COPY); gl.bindFramebuffer(gl.FRAMEBUFFER, f.f); this.up = 1; gl.viewport((x * f.w) / 2, (y * f.h) / 2, f.w / 2, f.h / 2); gl.disable(gl.BLEND); gl.useProgram(p.p); this.bind(0, man.t); gl.uniform1i(p.u.u_tex, 0); gl.uniform1f(p.u.u_dim, 1); this.draw(p, FULL); k.n[slot] = n; k.late[slot] = late; k.fine![slot] = fine; }
    const cells: number[] = []; for (let j = 3; j >= 0; j--) { const i = n - j, [x, y] = at(i & 3), there = i >= 0 && k.n[i & 3] === i; cells.push(x, y, there ? l - i : -1); } return { ring: f, cells };
  }
  /** Takes the copy of an earlier moment without showing anything. */
  remember(p: Project, c: Clip, t: number, pics: Pictures) { const pic = pics(c, t); if (!pic?.w || this.lost) return; this.fps = p.fps; const k = Math.max(Math.min(this.W || p.width, p.width) / p.width, PASTS[c.effect] ? Math.min(1, 640 / Math.max(p.width, p.height)) : 0); this.media(c, pic, t, Math.round(p.width * k), Math.round(p.height * k), k, undefined, true); }

  /** Moves that change the picture itself, one after the other: at most a way in or out and what it does while it stands. */
  private warp(list: NonNullable<Pose['warp']>, src: Tex, time: number, tag: string): Tex {
    const gl = this.gl; let tex = src;
    list.forEach((w, i) => {
      if (!MOVES[w.id]) return;
      const f = this.fbo(`${tag}:w${i}`, src.w, src.h), p = this.prog('mv:' + w.id, () => moveSource(w.id));
      gl.disable(gl.BLEND); gl.useProgram(p.p); this.into(f); this.bind(0, tex.t);
      gl.uniform1i(p.u.u_tex, 0); gl.uniform1f(p.u.k, w.k); gl.uniform1f(p.u.t, time); gl.uniform1f(p.u.o, w.out ? 1 : 0); gl.uniform2f(p.u.u_res, src.w, src.h);
      this.draw(p, FULL); tex = f;
    });
    return tex;
  }

  /**
   * Where each part of picture `a` goes in picture `b`, for a morph. Found on tiny grey copies, 16, 32 and 64 points long, so it costs
   * about the same on every device and gives the same answer in the preview and in the export.
   */
  private flow(a: Tex, b: Tex, fine = ''): Tex {
    const gl = this.gl, see = this.prog('flowsee', FLOW_SEE), step = fine ? this.prog('flowfine', FLOW_FINE) : this.prog('flowstep', FLOW_STEP), long = Math.max(a.w, a.h);
    const size = (n: number) => [Math.max(6, Math.round((a.w / long) * n)), Math.max(6, Math.round((a.h / long) * n))] as const;
    gl.disable(gl.BLEND);
    const pics: Fbo[] = [], down = this.prog('down', DOWN);
    if (fine && this.known?.key === fine && this.known.f === this.fbos.get(this.known.slot)) return this.known.f; // several moments between the same two pictures
    const F = fine ? 'fine' : 'flow', S = fine ? (this.lightly ? FINE.slice(1) : FINE) : [64, 32, 16, 8];
    for (const n of S) {
      const f = this.fbo(`${F}${n}`, ...size(n)), p = pics.length ? down : see; gl.useProgram(p.p); this.into(f);
      if (pics.length) { this.bind(0, pics[0].t); gl.uniform1i(p.u.u_tex, 0); gl.uniform2f(p.u.u_px, 0.5 / f.w, 0.5 / f.h); }
      else { this.bind(0, a.t); this.bind(1, b.t); gl.uniform1i(p.u.A, 0); gl.uniform1i(p.u.B, 1); gl.uniform2f(p.u.u_px, 1 / f.w, 1 / f.h); }
      this.draw(p, FULL); pics.unshift(f);
    }
    let way: Fbo | null = null;
    let slot = '';
    for (const [i, turns, stiff] of fine ? (this.lightly ? FINER.slice(0, -1) : FINER) : [[1, 12, 0.002], [2, 8, 0.006], [3, 5, 0.02]]) for (let j = 0; j < turns; j++) {
      const s = pics[i]; slot = `${F}way${i}${j % 2}`; const f: Fbo = this.fbo(slot, s.w, s.h);
      gl.useProgram(step.p); this.into(f); this.bind(0, s.t); this.bind(1, pics[0].t); this.bind(2, way?.t ?? s.t);
      gl.uniform1i(step.u.u_see, 0); gl.uniform1i(step.u.u_mean, 1); gl.uniform1i(step.u.u_flow, 2); gl.uniform2f(step.u.u_px, 1 / s.w, 1 / s.h);
      gl.uniform1f(step.u.u_first, way ? 0 : 1); gl.uniform1f(step.u.u_stiff, stiff); this.draw(step, FULL); way = f;
    }
    if (fine) this.known = { key: fine, slot, f: way! };
    return way!;
  }
  /** A weak device looks at a slowed clip more roughly while it is edited; the finished file gets all of it. */
  lightly = false;
  private known: { key: string; slot: string; f: Fbo } | null = null;

  /** The picture that was the next one becomes the one before: it is on the graphics chip already. */
  private swap(id: string, key: string) { const n = this.texs.get(`${id}~n`); if (n?.key !== key) return; const o = this.texs.get(id); this.texs.set(id, n); if (o) this.texs.set(`${id}~n`, o); else this.texs.delete(`${id}~n`); }
  /** The picture between two filmed ones: every part moved on along its way, or both laid over each other. */
  private tween(id: string, a: Tex, n: NonNullable<Picture['next']>, w: number, h: number): Tex {
    const gl = this.gl, b = this.upload(`${id}~n`, n.img, n.key, w, h), out = this.fbo(`${id}:tween`, a.w, a.h), way = n.way ? this.flow(a, b, `${this.lightly ? 'l' : ''}${a.key}>${n.key}`) : null, p = this.prog('tween', TWEEN);
    gl.disable(gl.BLEND); gl.useProgram(p.p); this.into(out); this.bind(0, a.t); this.bind(1, b.t); this.bind(2, (way ?? a).t);
    gl.uniform1i(p.u.A, 0); gl.uniform1i(p.u.B, 1); gl.uniform1i(p.u.u_way, 2); gl.uniform1f(p.u.k, n.k); gl.uniform1f(p.u.u_on, way ? 1 : 0); this.draw(p, FULL);
    return { t: out.t, w: a.w, h: a.h, key: `${a.key}>${n.key}@${n.k}${n.way}` };
  }

  /** The baked colour table of a grade. Clips with the same grade share one, and nothing is made anew while it stays the same. */
  private table(g: Grade): WebGLTexture {
    const gl = this.gl, id = g.lut?.id, file = id ? this.tables.get(id) ?? null : null, key = file ? styleKey(g) : `${styleKey(g)}-`;
    let e = this.grades.get(key);
    if (!e) {
      e = this.cube(this.grades, key, gl.RGBA8);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, SIZE, SIZE, SIZE, gl.RGBA, gl.UNSIGNED_BYTE, bake(g, file, (this.baked ??= new Uint8Array(SIZE ** 3 * 4))));
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    }
    e.used = this.frame;
    return e.t;
  }
  private baked: Uint8Array<ArrayBuffer> | null = null;
  /** A 3D texture for a colour table, left bound to unit 2. The one unused for longest makes room when there are many. */
  private cube(all: Map<string, { t: WebGLTexture; used: number }>, key: string, format: number) {
    const gl = this.gl; let old = '', e: { t: WebGLTexture; used: number };
    if (all.size >= 8) for (const [k, x] of all) if (x.used < this.frame && (!old || x.used < all.get(old)!.used)) old = k;
    gl.activeTexture(gl.TEXTURE2);
    if (old) { e = all.get(old)!; all.delete(old); gl.bindTexture(gl.TEXTURE_3D, e.t); } else {
      e = { t: gl.createTexture()!, used: 0 };
      gl.bindTexture(gl.TEXTURE_3D, e.t); gl.texStorage3D(gl.TEXTURE_3D, 1, format, SIZE, SIZE, SIZE);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_3D, k, v);
    }
    all.set(key, e);
    return e;
  }
  /** The table of a filter, worked out the first time it is used. */
  private bindLook(p: Prog, c: Clip) {
    const gl = this.gl;
    let e = this.looks.get(c.filter);
    if (!e) {
      e = this.cube(this.looks, c.filter, gl.RGB10_A2);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, SIZE, SIZE, SIZE, gl.RGBA, gl.UNSIGNED_INT_2_10_10_10_REV, cook(cooked.get(c.filter)!.cook!, this.small));
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    }
    e.used = this.frame;
    gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_3D, e.t);
    gl.uniform1i(p.u.u_look, 4); gl.uniform1f(p.u.u_lookK, Math.min(1, c.filterAmount));
  }
  private bindTable(p: Prog, c: Clip) {
    const gl = this.gl, t = this.table(c.grade!);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_3D, t);
    gl.uniform1i(p.u.u_lut, 2); gl.uniform1f(p.u.u_lutK, c.adjustAmount ?? 1);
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

  /** Straightened, or held steady: where in the picture each point comes from. */
  private bend(u: Prog['u'], m?: readonly number[]) { const gl = this.gl; if (m) { gl.uniform4f(u.u_lean, m[0] - 1, m[1], m[2], m[3] - 1); gl.uniform2f(u.u_shift, m[4], m[5]); } else { gl.uniform4f(u.u_lean, 0, 0, 0, 0); gl.uniform2f(u.u_shift, 0, 0); } }
  private gain: [number, number, number] | null = null; // keeps the light of the clip being drawn even

  /** Draws one quad with the layer shader. Sizes and centre in target pixels. */
  private layer(tex: Tex, c: Clip, po: Pose, w: number, h: number, W: number, H: number, time: number, o: { rotation?: number; cut?: Cut | null; plain?: boolean; full?: boolean; lift?: boolean; mix?: boolean; near?: number }) {
    const gl = this.gl;
    if (this.simple(c, po, o)) { this.plain(tex, c, po, w, h, W, H, o); return; }
    if (o.cut && !graded(c.grade) && !looked(c) && this.simple(c, po, { ...o, cut: null })) { this.plain(tex, c, po, w, h, W, H, o); return; }
    const tab = graded(c.grade), look = !!looked(c), deep = o.mix ? DEEP.indexOf(c.blend) : -1;
    if (deep >= 0) { // a copy of what is underneath, since a shader cannot read what it draws on
      const from = this.target!, f = this.fbo('back', from.w, from.h);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, f.f);
      gl.disable(gl.BLEND); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      this.into(from); gl.enable(gl.BLEND);
    }
    // Clarity compares each point with what is around it, so it needs a soft copy of the picture first.
    const clear = c.adjust.clarity ?? 0, to = this.onto, was = clear ? gl.isEnabled(gl.BLEND) : false, wide = clear ? this.blur(tex.t, tex.w, tex.h, 0.4, 'clar') : null;
    if (wide) { this.into(to); if (was) gl.enable(gl.BLEND); else gl.disable(gl.BLEND); }
    const near = this.tilt ? 0 : (o.near ?? 0), p = this.layerProg(tab, deep >= 0, look, near > 0), u = p.u;
    gl.useProgram(p.p); if (near) gl.uniform1f(u.u_near, near);
    if (tab) this.bindTable(p, c);
    if (look) this.bindLook(p, c);
    gl.uniform3f(u.u_even, ...(this.gain && !o.plain ? this.gain.map((v) => v - 1) as [number, number, number] : [0, 0, 0] as [number, number, number]));
    if (deep >= 0) { this.bind(3, this.fbos.get('back')!.t); gl.uniform1i(u.u_back, 3); gl.uniform1i(u.u_mode, deep); }
    this.bind(0, tex.t);
    gl.uniform1i(u.u_tex, 0);
    this.bind(1, o.cut?.t ?? tex.t); gl.uniform1i(u.u_cut, 1); gl.uniform1i(u.u_cutOn, o.cut ? 1 : 0); if (o.cut) gl.uniform4f(u.u_cutBox, ...o.cut.box);
    const cr = o.plain ? { l: 0, t: 0, r: 0, b: 0 } : c.crop;
    gl.uniform4f(u.u_crop, cr.l, cr.t, 1 - cr.r, 1 - cr.b); this.bend(u, o.plain ? undefined : cr.m);
    gl.uniform2f(u.u_flip, c.flipH && !o.full ? 1 : 0, c.flipV && !o.full ? 1 : 0);
    gl.uniform1f(u.u_rot, (o.rotation ?? 0) / 90);
    gl.uniform1f(u.u_op, po.opacity); gl.uniform1f(u.u_time, time);
    const k = lookOf(adjustOf(c), c.filter, c.filterAmount, c.adjustAmount), more = k.bright || k.whites || k.blacks || k.brilliance;
    const on = k.mono || k.sh.some(Boolean) || k.hi.some(Boolean) || k.exposure || k.contrast || k.saturation || k.temp || k.tint || k.highlights || k.shadows || k.fade || k.vignette || k.sharpen || k.grain || k.clarity || more;
    gl.uniform1i(u.u_adj, on ? 1 : 0); gl.uniform1i(u.u_soft, on || tab || look ? 1 : 0);
    gl.uniform4f(u.u_a, k.exposure, k.contrast, k.saturation, k.temp);
    gl.uniform4f(u.u_b, k.tint, k.highlights, k.shadows, k.fade);
    gl.uniform4f(u.u_c, k.vignette, k.sharpen, k.grain, k.mono);
    gl.uniform4f(u.u_d, k.bright, k.whites, k.blacks, k.brilliance); gl.uniform1i(u.u_ends, more ? 1 : 0);
    gl.uniform1f(u.u_clar, wide ? k.clarity : 0); if (wide) this.bind(5, wide.t); gl.uniform1i(u.u_wide, wide ? 5 : 0);
    gl.uniform3fv(u.u_sh, k.sh); gl.uniform3fv(u.u_hi, k.hi);
    // The edges of a look stand where the canvas ends when the clip reaches past it, however the clip is moving.
    if (k.frame) { const v = seenOf(c, po, w, h, W, H, o.full); gl.uniform4f(u.u_edge, v[0], v[1], v[2], v[3]); gl.uniform1f(u.u_edgeA, (v[2] * w * Math.abs(po.sx)) / (v[3] * h * Math.abs(po.sy))); }
    gl.uniform1f(u.u_edgeK, k.frame ? k.frame + clamp(c.filterAmount, 0, 0.99) : 0);
    gl.uniform1i(u.u_vigCanvas, 0); gl.uniform1f(u.u_lift, o.lift ? 1 : 0);
    gl.uniform1i(u.u_keyOn, c.chroma.on && !o.plain ? 1 : 0);
    if (c.chroma.on) { gl.uniform4f(u.u_key, ...hex(c.chroma.color), c.chroma.similarity); gl.uniform1f(u.u_keyS, c.chroma.smooth); gl.uniform2f(u.u_keyX, c.chroma.feather ?? 0, c.chroma.clean ?? 0.5); }
    const m = MASKS.indexOf(c.mask.shape);
    gl.uniform1i(u.u_mask, m);
    if (m > 0) { gl.uniform4f(u.u_mbox, c.mask.x, c.mask.y, c.mask.w, c.mask.h); gl.uniform3f(u.u_mopt, c.mask.rotation, c.mask.feather, c.mask.invert ? 1 : 0); gl.uniform1f(u.u_asp, w / h); gl.uniform1f(u.u_round, c.mask.round ?? 0); gl.uniform1f(u.u_slant, this.tilt && o.mix ? 1 : 0); }
    gl.uniform4f(u.u_reveal, po.reveal[0] ? po.reveal[0] : -0.1, po.reveal[1] ? po.reveal[1] : -0.1, po.reveal[2] < 1 ? po.reveal[2] : 1.1, po.reveal[3] < 1 ? po.reveal[3] : 1.1);
    this.last(p, tex, this.box(po, w, h, W, H), !!o.mix);
  }

  /** What is known of the scenes of footage, by id. */
  readonly scenes = new Map<string, SceneFile>();
  /** While a layer is drawn that stands in a scene: from where it lies on the canvas to where it is seen, and how much larger it is there. */
  private tilt: number[] | null = null; private big = 1; private sharp = -1;
  /** The last step of a layer. A sheet seen aslant is squeezed in one direction only, so its picture is read in smaller copies too. */
  private last(p: Prog, tex: Tex, m: Float32Array, onto: boolean) {
    const t = this.tilt, gl = this.gl; if (!t || !onto) { this.draw(p, m); return; }
    for (let c = 0; c < 9; c += 3) for (let r = 0; r < 3; r++) T[c + r] = t[r] * m[c] + t[r + 3] * m[c + 1] + t[r + 6] * m[c + 2];
    const e = gl.getExtension('EXT_texture_filter_anisotropic'); if (this.sharp < 0) this.sharp = e ? Math.min(8, gl.getParameter(e.MAX_TEXTURE_MAX_ANISOTROPY_EXT) as number) : 1;
    this.bind(0, tex.t); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); if (e) gl.texParameterf(gl.TEXTURE_2D, e.TEXTURE_MAX_ANISOTROPY_EXT, this.sharp);
    this.draw(p, T); this.bind(0, tex.t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); if (e) gl.texParameterf(gl.TEXTURE_2D, e.TEXTURE_MAX_ANISOTROPY_EXT, 1);
  }

  /** unit square -> centred box -> rotate -> move -> clip space */
  private box(po: Pose, w: number, h: number, W: number, H: number) {
    const sx = w * po.sx, sy = h * po.sy, a = (po.rot * Math.PI) / 180, co = Math.cos(a), si = Math.sin(a);
    const X = po.cx * W, Y = po.cy * H;
    const ax = (co * sx * 2) / W, ay = (si * sx * 2) / H, bx = (-si * sy * 2) / W, by = (co * sy * 2) / H;
    M[0] = ax; M[1] = ay; M[2] = 0; M[3] = bx; M[4] = by; M[5] = 0; M[6] = (X * 2) / W - 1 - (ax + bx) / 2; M[7] = (Y * 2) / H - 1 - (ay + by) / 2; M[8] = 1;
    return M;
  }

  private simple(c: Clip, po: Pose, o: { cut?: Cut | null; plain?: boolean; full?: boolean }) {
    if (c.blend === 'darken' || DEEP.includes(c.blend)) return false;
    if (o.cut || (c.filter && c.filterAmount > 0 && !(looked(c) && !Object.keys(looked(c)!.look).length)) || (c.chroma.on && !o.plain) || c.mask.shape !== 'none') return false;
    if (po.reveal[0] || po.reveal[1] || po.reveal[2] < 1 || po.reveal[3] < 1) return false;
    for (const k in c.adjust) if (c.adjust[k as keyof typeof c.adjust]) return false;
    if (this.gain || (c.auto && (c.auto.all || c.auto.color))) return false;
    return true;
  }
  private plain(tex: Tex, c: Clip, po: Pose, w: number, h: number, W: number, H: number, o: { rotation?: number; cut?: Cut | null; plain?: boolean; full?: boolean; mix?: boolean; near?: number }) {
    const gl = this.gl, tab = graded(c.grade), look = !!looked(c), near = this.tilt ? 0 : (o.near ?? 0), p = o.cut ? this.prog('taken', TAKEN, TAKEN_V) : this.plainProg(look, tab, near > 0), u = p.u;
    gl.useProgram(p.p); if (near) gl.uniform1f(u.u_near, near);
    if (o.cut) { this.bind(1, o.cut.t); gl.uniform1i(u.u_cut, 1); gl.uniform4f(u.u_cutBox, ...o.cut.box); }
    if (tab) this.bindTable(p, c);
    if (look) this.bindLook(p, c);
    this.bind(0, tex.t);
    gl.uniform1i(u.u_tex, 0);
    if (o.plain) gl.uniform4f(u.u_crop, 0, 0, 1, 1); else gl.uniform4f(u.u_crop, c.crop.l, c.crop.t, 1 - c.crop.r, 1 - c.crop.b); this.bend(u, o.plain ? undefined : c.crop.m);
    gl.uniform2f(u.u_flip, c.flipH && !o.full ? 1 : 0, c.flipV && !o.full ? 1 : 0);
    gl.uniform1f(u.u_rot, (o.rotation ?? 0) / 90);
    gl.uniform1f(u.u_op, po.opacity);
    this.last(p, tex, this.box(po, w, h, W, H), !!o.mix);
  }

  /** Draws a layer smeared along its way. `tex` holds what the layer shows, upright, unless `raw` says how to get there. */
  private smear(tex: Tex, c: Clip, po: Pose, g: Way, w: number, h: number, W: number, H: number, time: number, o: { rotation?: number; cut?: Cut | null; plain?: boolean; near?: number }) {
    const gl = this.gl, q = CARE[this.care], cw = Math.abs(w * po.sx), ch = Math.abs(h * po.sy), s = Math.min(1, Math.max(1920, W, H) / Math.max(cw, ch)), fw = Math.max(2, cw * s), fh = Math.max(2, ch * s);
    const bare = !o.near && !o.rotation && !c.flipH && !c.flipV && !graded(c.grade) && (o.plain || !(c.crop.l || c.crop.t || c.crop.r || c.crop.b || c.crop.m)) && this.simple({ ...c, blend: 'normal' }, po, o);
    // Few long steps look like copies side by side. A first short smear between two steps joins them.
    const taps = Math.round(clamp(g.length / 3 / q.fine, 3, q.taps)), first = g.length / taps > 1.5;
    if (!bare) {
      const f = this.fbo(c.id + ':flat', fw, fh);
      this.into(f, [0, 0, 0, 0]); gl.disable(gl.BLEND);
      this.layer(tex, { ...c, blend: 'normal' }, { ...po, cx: 0.5, cy: 0.5, sx: 1, sy: 1, rot: 0, opacity: 1 }, f.w, f.h, f.w, f.h, time, { ...o });
      tex = f;
    }
    if (first) {
      const f = this.fbo(c.id + ':slide', fw, fh), p = this.prog('slide', SLIDE), { m, d } = slide(g, taps);
      this.into(f); gl.disable(gl.BLEND); gl.useProgram(p.p); this.bind(0, tex.t);
      gl.uniform1i(p.u.u_tex, 0); gl.uniform4f(p.u.u_s, ...m); gl.uniform2f(p.u.u_d, ...d); gl.uniform1i(p.u.u_n, q.fine);
      this.draw(p, FULL);
      tex = f;
    }
    // Blends that must see what is underneath get the finished smear as one picture of the whole canvas.
    const deep = c.blend === 'darken' || DEEP.includes(c.blend), into = deep ? this.fbo('smear', W, H) : this.target!;
    this.into(into, deep ? [0, 0, 0, 0] : undefined);
    if (deep) gl.disable(gl.BLEND); else this.blend(c.blend);
    const p = this.prog('smear', SMEAR, SMEAR_V), [x0, y0, x1, y1] = g.box;
    gl.useProgram(p.p); this.bind(0, tex.t);
    gl.uniform1i(p.u.u_tex, 0); gl.uniform1i(p.u.u_n, taps); gl.uniform1f(p.u.u_op, po.opacity); gl.uniform4f(p.u.u_box, x0, y0, x1, y1);
    gl.uniform4fv(p.u['u_a[0]'], g.a); gl.uniform2fv(p.u['u_c[0]'], g.c);
    this.draw(p, this.box({ ...FLAT, cx: (x0 + x1) / 2 / W, cy: (y0 + y1) / 2 / H }, x1 - x0, y1 - y0, W, H));
    if (deep) { this.into(this.target!); this.blend(c.blend); this.layer(into, { ...this.empty, blend: c.blend }, FLAT, W, H, W, H, time, { plain: true, full: true, lift: c.blend === 'darken', mix: true }); }
  }
  private empty = newClip('image');
  /** Makes ready to draw number i of several pictures over the ones before it, so that all count the same in the end. */
  private share(f: Fbo, i: number) {
    const gl = this.gl;
    if (!i) { this.into(f); gl.disable(gl.BLEND); return; }
    gl.bindFramebuffer(gl.FRAMEBUFFER, f.f); this.up = 1; gl.viewport(0, 0, f.w, f.h);
    gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendColor(0, 0, 0, 1 / (i + 1)); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA);
  }
  /** The even mix of several pictures. `each` draws or uploads number i and says which texture holds it. */
  private average(name: string, n: number, w: number, h: number, each: (i: number) => WebGLTexture): Fbo {
    const gl = this.gl, f = this.fbo(name, w, h);
    for (let i = 0; i < n; i++) {
      const t = each(i), p = this.prog('copy', COPY);
      this.share(f, i); gl.useProgram(p.p); this.bind(0, t); gl.uniform1i(p.u.u_tex, 0); gl.uniform1f(p.u.u_dim, 1); this.draw(p, FULL);
    }
    gl.disable(gl.BLEND);
    return f;
  }

  cutout: Cutout | null = null;
  /** Outlines of chosen objects, worked out before, by file. */
  readonly mattes = new Map<string, Matte>();
  private cells(slot: string, key: string, w: number, h: number, get: () => Uint8Array): WebGLTexture {
    const gl = this.gl; let t = this.texs.get(slot);
    if (!t) { t = { t: gl.createTexture()!, w: 0, h: 0, key: '', used: 0 }; this.texs.set(slot, t); this.bind(0, t.t); this.params(gl.LINEAR); }
    t.used = this.frame;
    if (t.key !== key) {
      this.bind(0, t.t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      if (t.w === w && t.h === h) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RED, gl.UNSIGNED_BYTE, get()); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, w, h, 0, gl.RED, gl.UNSIGNED_BYTE, get());
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); t.w = w; t.h = h; t.key = key;
    }
    return t.t;
  }
  /** The outline of an object at this picture, laid onto the picture's own edges. */
  private outline(c: Clip, m: Matte, tex: Tex, pic: Picture, t: number, dw: number, dh: number, shown: number): Cut {
    const q = matteAt(m, c.kind === 'image' ? 0 : pic.at ?? sourceTime(c, t)), p = placed(m, q), r = p.box;
    // Two textures take turns, so that one step on needs only one new outline.
    const one = (i: number) => this.cells(`${c.id}:matte${i & 1}`, `${c.matte}|${i}`, m.size[2 * i], m.size[2 * i + 1], () => m.get(i)), a = one(q.i), b = q.u ? one(q.j) : a, W = m.size[2 * q.i], H = m.size[2 * q.i + 1];
    const to = (s: Cut['box']): Cut['box'] => [(r[0] - s[0]) / s[2], (r[1] - s[1]) / s[3], r[2] / s[2], r[3] / s[3]];
    return this.edge(c, tex, pic, a, b, to(p.a), to(p.b), q.u, W, H, r, dw, dh, shown, `${c.matte}|${q.i}/${q.u}`);
  }
  private smalls = new Map<string, { t: WebGLTexture[]; f: WebGLFramebuffer; w: number; h: number; used: number }>();
  /** Two small pictures side by side that also hold their own halves, quarters and so on. */
  private pair(name: string, w: number, h: number) {
    const gl = this.gl, old = this.smalls.get(name); if (old?.w === w && old.h === h) { old.used = this.frame; return old; }
    if (old) { for (const t of old.t) gl.deleteTexture(t); gl.deleteFramebuffer(old.f); }
    const f = gl.createFramebuffer()!, t = [0, 1].map(() => { const x = gl.createTexture()!; this.bind(0, x); gl.texStorage2D(gl.TEXTURE_2D, 6, gl.RGBA8, w, h); this.params(gl.LINEAR_MIPMAP_LINEAR); return x; });
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); t.forEach((x, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, x, 0)); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT0 + 1]);
    const n = { t, f, w, h, used: this.frame }; this.smalls.set(name, n); return n;
  }
  /** See cutedge.ts. `shown`: pixels on the canvas for one pixel of the picture. W, H: cells of the outline. */
  private edge(c: Clip, tex: Tex, pic: Picture, a: WebGLTexture, b: WebGLTexture, ra: number[], rb: number[], u: number, W: number, H: number, box: Cut['box'], dw: number, dh: number, shown: number, key: string, keep = [-1, -1, 2, 2]): Cut {
    const gl = this.gl, { soft, grow, clean } = c.cutEdge ?? CUT_EDGE, pw = box[2] * dw, ph = box[3] * dh;
    // As fine as it is seen and never finer than the picture. In steps, so that a rectangle that grows does not need new textures each time.
    const s = Math.min(1, shown, [480, 900, 2048][this.care] / Math.max(pw, ph)), step = (v: number) => Math.max(16, Math.ceil(v / 48) * 48), w = step(pw * s), h = step(ph * s), all = `${key}|${pic.key}|${w}|${h}|${soft}|${grow}|${clean}`;
    const out = this.fbo(`${c.id}:cut`, w, h) as Fbo & { made?: string }; if (out.made === all) return { t: out.t, box };
    gl.disable(gl.BLEND); const rot = pic.rotation / 90;
    const fit = this.fbo(`${c.id}:fit`, W, H), p = this.prog('cutfit', CUT_FIT); gl.useProgram(p.p); this.into(fit); this.bind(0, a); this.bind(1, b);
    gl.uniform1i(p.u.u_a, 0); gl.uniform1i(p.u.u_b, 1); gl.uniform4f(p.u.u_ra, ra[0], ra[1], ra[2], ra[3]); gl.uniform4f(p.u.u_rb, rb[0], rb[1], rb[2], rb[3]); gl.uniform1f(p.u.u_k, u); gl.uniform4f(p.u.u_keep, keep[0], keep[1], keep[2], keep[3]);
    // Wider and narrower in shares of the picture, whatever the size of the cells.
    const long = Math.max(dw, dh) * 0.008; gl.uniform1f(p.u.u_grow, grow); gl.uniform2f(p.u.u_px, long / pw, long / ph); gl.uniform2f(p.u.u_cell, 1 / W, 1 / H); this.draw(p, FULL);
    const k = 192 / Math.max(pw, ph), seed = this.pair(`${c.id}:seed`, Math.max(32, Math.round((pw * k) / 32) * 32), Math.max(32, Math.round((ph * k) / 32) * 32)), cx = 1 / W, cy = 1 / H;
    const q = this.prog('cutseed', CUT_SEED); gl.useProgram(q.p); gl.bindFramebuffer(gl.FRAMEBUFFER, seed.f); this.up = 1; gl.viewport(0, 0, seed.w, seed.h); this.bind(0, tex.t); this.bind(1, fit.t);
    gl.uniform1i(q.u.u_tex, 0); gl.uniform1i(q.u.u_line, 1); gl.uniform1f(q.u.u_rot, rot); gl.uniform4f(q.u.u_box, ...box); gl.uniform2f(q.u.u_px, 1 / seed.w, 1 / seed.h); gl.uniform2f(q.u.u_cell, 1.5 * cx, 1.5 * cy); this.draw(q, FULL);
    for (const x of seed.t) { this.bind(0, x); gl.generateMipmap(gl.TEXTURE_2D); }
    const z = Math.min(this.care === 2 ? 3 : 2, Math.max(1, 640 / Math.max(W, H))), mend = this.fbo(`${c.id}:mend`, W * z, H * z), n = this.prog('cutmend', CUT_MEND); gl.useProgram(n.p); this.into(mend); this.bind(0, tex.t); this.bind(1, fit.t);
    gl.uniform1i(n.u.u_tex, 0); gl.uniform1i(n.u.u_line, 1); gl.uniform1f(n.u.u_rot, rot); gl.uniform4f(n.u.u_box, ...box); gl.uniform2f(n.u.u_cell, cx, cy); this.draw(n, FULL);
    const e = this.prog('cutedge', CUT_FINE); gl.useProgram(e.p); this.into(out); this.bind(0, tex.t); this.bind(1, mend.t); this.bind(2, seed.t[0]); this.bind(3, seed.t[1]);
    gl.uniform1i(e.u.u_tex, 0); gl.uniform1i(e.u.u_line, 1); gl.uniform1i(e.u.u_f, 2); gl.uniform1i(e.u.u_b, 3); gl.uniform1f(e.u.u_rot, rot); gl.uniform4f(e.u.u_box, ...box); gl.uniform2f(e.u.u_cell, cx, cy); gl.uniform2f(e.u.u_fine, 1 / pw, 1 / ph); gl.uniform3f(e.u.u_edge, soft, grow, clean); this.draw(e, FULL);
    out.made = pic.img || c.kind === 'image' ? all : undefined; return { t: out.t, box };
  }
  /** The part of the picture round the people, with room for a step between two looks: a square where it fits. In steps, so that a slow walk does not change it with every picture. */
  private around(q: number[] | null, dw: number, dh: number): Cut['box'] {
    if (!q) return [0, 0, 1, 1]; const W = q[2] * dw, H = q[3] * dh, side = Math.ceil((Math.max(W, H) * 1.3) / 48) * 48, w = Math.min(1, side / dw), h = Math.min(1, side / dh); if (w * h > 0.72) return [0, 0, 1, 1];
    const x = clamp(q[0] - w / 2, 0, 1 - w), y = clamp(q[1] - q[3] / 2 - h / 2, 0, 1 - h); return [Math.round(x * 64) / 64, Math.round(y * 64) / 64, w, h];
  }
  /** Person mask for the picture now in `tex`, in upright coordinates. */
  private segment(c: Clip, tex: Tex, pic: Picture, t: number, dw: number, dh: number, shown: number): Cut {
    // Somebody small is looked at from near: the finder sees little more than its own few cells, and all of them should be spent on the person.
    const at = pic.at ?? fileAt(c, t), q = bodyAt(c.worn?.body, at, 0.4), b = this.around(q, dw, dh), one = [0, 0, 1, 1];
    const gl = this.gl, [w, h] = viewFor(b[2] * dw, b[3] * dh, this.lite() < 1), f = this.fbo('seg', w, h);
    this.into(f, [0, 0, 0, 1]); gl.disable(gl.BLEND);
    const bare: Clip = { ...c, adjust: ZERO, grade: undefined, blend: 'normal', filter: '', flipH: false, flipV: false, mask: { ...c.mask, shape: 'none' }, chroma: { ...c.chroma, on: false } };
    this.layer(tex, bare, { cx: (0.5 - b[0]) / b[2], cy: (0.5 - b[1]) / b[3], sx: 1 / b[2], sy: 1 / b[3], rot: 0, opacity: 1, blur: 0, glitch: 0, reveal: [0, 0, 1, 1], letters: null }, w, h, w, h, 0, { rotation: pic.rotation, plain: true });
    const m = this.cutout!.mask(c.id, pic.key, t, f.t, w, h);
    return this.edge(c, tex, pic, m, m, one, one, 0, w, h, b, dw, dh, shown, `people|${b}`, q && [(q[0] - q[2] * 0.62 - b[0]) / b[2], (q[1] - q[3] * 1.08 - b[1]) / b[3], (q[0] + q[2] * 0.62 - b[0]) / b[2], (q[1] + q[3] * 0.06 - b[1]) / b[3]] || undefined);
  }

  private media(c: Clip, pic: Picture, t: number, W: number, H: number, k: number, forcePose?: Pose, only = false) { // only: just to remember the copy of an earlier moment
    const had = this.gain, at = pic.at ?? sourceTime(c, t); this.gain = c.kind === 'video' ? calmAt(c.steady, at) : null;
    if (c.crop.a || c.steady?.level) { c = live(c, clamp(t - c.start, 0, c.dur)); const m = bendOf(c, pic.rotation % 180 ? pic.h / pic.w : pic.w / pic.h, at); if (m) c = { ...c, crop: { ...c.crop, m } }; }
    try { this.media_(c, pic, t, W, H, k, forcePose, only); } finally { this.gain = had; }
  }
  /** The whole picture, upright, made better: see core/relight.ts. */
  private mended(c: Clip, tex: Tex, rotation: number, at: number): Tex {
    const gl = this.gl, m = c.mend!, turned = rotation % 180 !== 0, W = turned ? tex.h : tex.w, H = turned ? tex.w : tex.h, asp = W / H, soft = this.blur(tex.t, tex.w, tex.h, 0.45, 'mend'), f = this.fbo(`${c.id}:mend`, W, H), p = this.prog('mend', MEND), u = p.u, eyes = onFace(m) || m.light ? wornAt(c.worn?.eyes, at) : null, face = eyes && wornAt(c.worn?.face, at), light = m.light && m.lit ? LIGHTS.find((x) => x.id === m.light) : undefined;
    this.into(f, [0, 0, 0, 0]); gl.disable(gl.BLEND); gl.useProgram(p.p); this.bind(0, tex.t); this.bind(1, soft.t); gl.uniform1i(u.u_tex, 0); gl.uniform1i(u.u_soft, 1);
    gl.uniform1f(u.u_rot, rotation / 90); gl.uniform1f(u.u_asp, asp); gl.uniform1f(u.u_fast, this.care && !this.rough ? 0 : 1); gl.uniform2f(u.u_px, 1 / W, 1 / H);
    gl.uniform1f(u.u_on, face && eyes ? Math.min(face.on, eyes.on) : 0);
    if (face && eyes) { const d = (eyes.w / 1.35) * 0.34, dx = Math.cos(eyes.r) * d, dy = Math.sin(eyes.r) * d * asp; gl.uniform4f(u.u_face, face.x, face.y, face.w * asp, face.h * asp); gl.uniform4f(u.u_eye, eyes.x - dx, eyes.y - dy, eyes.x + dx, eyes.y + dy); gl.uniform1f(u.u_er, (eyes.w / 1.35) * 0.15 * asp); gl.uniform1f(u.u_turn, eyes.r); }
    for (const k of ['noise', 'auto', 'smooth', 'glow', 'eyes', 'slim'] as const) gl.uniform1f(u[`u_${k}`], m[k] ?? 0);
    gl.uniform1f(u.u_lit, light ? m.lit! : 0);
    if (light) { const [a, b] = light.lamps, on = light.group === 'Facial' && face ? face.on : 0, z = light.group === 'Facial' ? 0.34 : 0.45, near = face && on ? Math.min(1, Math.max(0.45, face.h * asp * 2.2)) : 1; gl.uniform3fv(u.u_shade, light.shade); gl.uniform3fv(u.u_c1, a.color); gl.uniform3fv(u.u_c2, b.color); gl.uniform4f(u.u_l1, a.at[0] * near, a.at[1] * near, a.power, z * near); gl.uniform4f(u.u_l2, b.at[0] * near, b.at[1] * near, b.power, z * near); gl.uniform2f(u.u_mid, 0.5 + (face ? (face.x - 0.5) * on : 0), 0.5 + (face ? (face.y - 0.5) * on : 0)); }
    this.draw(p, FULL); return { t: f.t, w: W, h: H, key: `${tex.key}|mend` };
  }
  private media_(c: Clip, pic: Picture, t: number, W: number, H: number, k: number, forcePose?: Pose, only = false) {
    if (!c.crop.m) c = live(c, clamp(t - c.start, 0, c.dur));
    const po = forcePose ?? pose(c, t);
    if (!only && (po.opacity <= 0 || !po.sx || !po.sy)) return;
    if (pic.next) this.swap(c.id, pic.key);
    let tex: Tex = this.upload(c.id, pic.img, pic.key, pic.w, pic.h);
    if (pic.next) tex = this.tween(c.id, tex, pic.next, pic.w, pic.h);
    let rotation = pic.rotation;
    const turned = rotation % 180 !== 0;
    const dw = turned ? pic.h : pic.w, dh = turned ? pic.w : pic.h;
    const [fw, fh] = fitted(c, dw, dh, W / k, H / k);
    // A picture that fills the frame but for part of a point fills it: anything else would blur all of it a little.
    const full = Math.abs(fw * k - W) < 1.5 && Math.abs(fh * k - H) < 1.5, w = full ? W : fw * k, h = full ? H : fh * k;
    const matte = c.cutout && c.matte ? this.mattes.get(c.matte) : undefined, shownX = (this.big * Math.abs(w * po.sx)) / (dw * Math.max(0.05, 1 - c.crop.l - c.crop.r)), shownY = (this.big * Math.abs(h * po.sy)) / (dh * Math.max(0.05, 1 - c.crop.t - c.crop.b)), shown = Math.max(shownX, shownY);
    const need = c.effectAmount > 0 ? needOf(c.effect) : undefined, likes = c.effectAmount > 0 && LIKES_CUT.has(c.effect) && !!(c.matte || c.cutout || c.quickCut), wears = need === 'cut' || likes, mine = c.matte ? this.mattes.get(c.matte) : undefined;
    const line = matte || (wears && mine) ? this.outline(c, mine!, tex, pic, t, dw, dh, shown) : (c.cutout || (wears && c.quickCut)) && !c.matte && this.cutout ? this.segment(c, tex, pic, t, dw, dh, shown) : null, cut = c.cutout ? line : null;
    const time = t - c.start; let near = this.care ? nearness(Math.min(shownX, shownY)) : 0; // a weak phone draws plainly while it plays, finely when it stands and in the file
    if (!pic.more?.length) tex = this.smaller(c.id, tex, tex.key, turned ? shownY : shownX, turned ? shownX : shownY);
    if (pic.more?.length) {
      const more = pic.more, base = tex, s = Math.min(1, Math.max(1920, W, H) / Math.max(pic.w, pic.h), Math.max(Math.abs(w * po.sx), Math.abs(h * po.sy)) / (Math.max(pic.w, pic.h) * Math.max(0.05, 1 - Math.max(c.crop.l + c.crop.r, c.crop.t + c.crop.b))));
      tex = this.average(c.id + ':mix', more.length + 1, Math.max(2, pic.w * s), Math.max(2, pic.h * s), (i) => (i ? this.upload(`${c.id}~${i}`, more[i - 1].img, more[i - 1].key, pic.w, pic.h).t : base.t));
    }
    if (mends(c.mend) && !only) { tex = this.mended(c, tex, rotation, pic.at ?? sourceTime(c, t)); rotation = 0; }
    const way = c.motion && !forcePose && !this.tilt ? wayOf(c, t, shutter(c.motion, this.fps) * (c.motionTwice ? 2 : 1), w, h, W, H, undefined, c.motionWay === 'after' ? -0.5 : c.motionWay === 'before' ? 0.5 : 0) : null;
    const fx = c.effect && c.effectAmount > 0, extra = po.blur > 0 || po.glitch > 0 || !!po.warp;
    let clip = c, usedCut = cut;
    if (fx || extra) {
      // Effects work on the upright, cropped picture at the size it will be shown.
      const s = Math.min(1, 1920 / Math.max(w * po.sx, h * po.sy));
      const pw = Math.max(2, Math.round(Math.abs(w * po.sx * s))), ph = Math.max(2, Math.round(Math.abs(h * po.sy * s))), low = STAGED.has(c.effect) || NOTES.has(c.effect) || c.effect === 'dragshutter';
      const bare = { ...c, adjust: ZERO, grade: undefined, blend: 'normal' as const, filter: '', mask: { ...c.mask, shape: 'none' as const } };
      // Some effects cover the clip altogether, and some clips lie as they are already: neither needs a copy made ready first. What fills its place point for point with nothing left to do is drawn onto the canvas at once.
      const asis = low && !cut && !rotation && !pic.more?.length && !c.flipH && !c.flipV && !c.chroma.on && !c.crop.l && !c.crop.t && !c.crop.r && !c.crop.b && !c.crop.m && tex.w === pw && tex.h === ph, under = COVERS.has(c.effect) && c.effectAmount >= 0.5 && !!line;
      const alone = low && !extra && !way && !this.tilt && s === 1 && po.sx > 0 && po.sy > 0 && !po.rot && po.opacity === 1 && c.blend === 'normal' && !graded(c.grade) && !looked(c) && this.simple({ ...c, chroma: { ...c.chroma, on: false } }, po, {});
      const f = asis || under ? { t: tex.t, w: pw, h: ph, key: tex.key } : this.fbo(c.id + ':pre', pw, ph);
      if (!asis && !under) {
        this.into(f as Fbo, [0, 0, 0, 0]);
        this.gl.disable(this.gl.BLEND);
        this.layer(tex, bare, { ...po, cx: 0.5, cy: 0.5, sx: 1, sy: 1, rot: 0, opacity: 1, reveal: [0, 0, 1, 1] }, f.w, f.h, f.w, f.h, time, { rotation, cut, near: this.care ? nearness(Math.min(shownX, shownY) * s) : 0 });
      }
      const raw = tex; tex = f; near = 0; rotation = 0; usedCut = null;
      if (fx) {
        let on: Rider | null = null; const at = c.kind === 'image' ? time : pic.at ?? sourceTime(c, t);
        if (wears && line) {
          const who = this.stand(c, mine, c.kind === 'image' ? 0 : at), first = mine || c.worn?.body ? this.stand(c, mine, c.in) : who, [ox, oy, lx, ly] = lies(c), e = line.box, X = [(e[0] - ox) / lx, (e[0] + e[2] - ox) / lx].sort((a, b) => a - b), Y = [(e[1] - oy) / ly, (e[1] + e[3] - oy) / ly].sort((a, b) => a - b), bb = [...[X[0], Y[0]].map((v) => clamp(v, 0, 1)), ...[X[1], Y[1]].map((v) => clamp(v, 0, 1))] as Box;
          const q = (EFFECTS.find((x) => x.id === c.effect)?.heavy ? this.lite() : 1) * manSize(c.effect, f.w / f.h, c.effectSize ?? 1, who[3]), man = this.fbo(c.id + ':man', f.w * q, f.h * q); this.into(man, [0, 0, 0, 0]); this.gl.disable(this.gl.BLEND);
          // Outside what the outline covers there is nobody to draw.
          if (this.part(man, { m: FULL, at: [0, 0, man.w, man.h] }, bb)) this.layer(raw, bare, { ...po, cx: 0.5, cy: 0.5, sx: 1, sy: 1, rot: 0, opacity: 1, reveal: [0, 0, 1, 1] }, man.w, man.h, man.w, man.h, time, { rotation: pic.rotation, cut: line });
          this.gl.disable(this.gl.SCISSOR_TEST); on = { man, who, bb, side: first[0] < 0.5 ? 1 : -1, fig: 1 };
          if (c.effect === 'colourechoes') on.past = this.before(c, mine, man, t, f.w, f.h);
          if (need === 'face') { const spots = c.worn && this.spots(c, c.worn, c.effect, t, at, f.w, f.h); on = spots ? { ...on, ...spots } : null; }
          if (on && (c.effect === 'autozoom' || c.effect === 'keepcentre')) { let x = 0, w = 0; for (let j = -5; j <= 5; j++) { const q = this.reach(c, mine, (c.kind === 'image' ? 0 : at) + j * 0.09), g = Math.exp(-(j * j) / 9); if (q) { x += q[4] * g; w += g; } } on.mid = w ? x / w : who[0]; }
          if (on && c.effect === 'motiontail') Object.assign(on, this.wake(c, mine, t));
          if (on && (c.effect === 'bodybox' || c.effect === 'censor')) on.reach = this.reach(c, mine, c.kind === 'image' ? 0 : at) ?? undefined;
          if (on && KEEPS[c.effect]) { Object.assign(on, this.ring(c, man, t)); if (only) return; }
        } else if (PASTS[c.effect] && c.kind === 'video' && !c.still) on = this.lately(c, tex, t);
        else if (need && c.worn) on = this.spots(c, c.worn, c.effect, t, at, f.w, f.h);
        if (only) return; this.gain = null;
        const notes = NOTES.has(c.effect), v = alone && (notes || (under && !!on?.bb) || (c.effect === 'closeupbox' || c.effect === 'whitefigure' ? c.effectAmount >= 0.5 && !!on?.bb : c.effect === 'halfworld' && !!on?.bb && this.lite() === 1)) ? { m: this.box(po, w, h, W, H).slice(), at: [po.cx * W - pw / 2, po.cy * H - ph / 2, pw, ph] } : null;
        if (v && notes) { this.into(this.target!); this.blend('normal'); this.layer(tex, { ...this.empty, id: c.id }, { ...po }, w, h, W, H, time, { mix: true }); }
        this.seen = seenOf(c, po, w, h, W, H); const done = this.effect(c.effect, c.effectAmount, tex, time, c.id + ':a', c, on, v); this.seen = [0, 0, 1, 1]; if (!done) return; tex = done;
      }
      this.gain = null; if (po.blur > 0) tex = this.effect('blur', po.blur, tex, time, c.id + ':b')!;
      if (po.glitch > 0) tex = this.effect('glitch', po.glitch, tex, time, c.id + ':c')!;
      if (po.warp) tex = this.warp(po.warp, tex, time, c.id);
      clip = { ...c, crop: { l: 0, t: 0, r: 0, b: 0 }, flipH: false, flipV: false, chroma: { ...c.chroma, on: false } };
    }
    if (way) { this.smear(tex, clip, po, way, w, h, W, H, time, { rotation, cut: usedCut, near }); return; }
    this.into(this.target!);
    this.blend(c.blend);
    this.layer(tex, clip, po, w, h, W, H, time, { rotation, cut: usedCut, lift: c.blend === 'darken', mix: true, near });
  }

  private textLayer(c: Clip, t: number, W: number, H: number, k: number, project: Project) {
    const still = c.text;
    c = live(c, clamp(t - c.start, 0, c.dur));
    let po = pose(c, t);
    if (po.opacity <= 0) return;
    let letters: Fbo | null = null;
    let canvas: OffscreenCanvas, key: string, w = 0, h = 0;
    if (c.kind === 'sticker') {
      // A line that draws itself is drawn anew while it grows, and larger, as it may cross the whole picture.
      const line = strokeOf(c.sticker!), part = line ? drawnPart(c, t).map((v) => Math.round(v * 120) / 120) as [number, number] : undefined, S = line ? (c.scale * Math.min(W, H) * 0.3 > 420 ? 1024 : 512) : STICKER_PX;
      key = part ? `${c.sticker}|${part}|${S}` : c.sticker!; const slot = part ? `${c.id}:line` : key;
      let e = this.texts.get(slot) as { L: never; canvas: OffscreenCanvas; used: number; drawn?: string } | undefined;
      if (part && e && e.canvas.width === S) { if (e.drawn !== key) { drawSticker(e.canvas.getContext('2d')!, c.sticker!, S, part); e.drawn = key; } }
      else if (part) { canvas = new OffscreenCanvas(S, S); drawSticker(canvas.getContext('2d')!, c.sticker!, S, part); e = { L: null as never, canvas, used: 0, drawn: key }; this.texts.set(slot, e); }
      if (!e) { canvas = new OffscreenCanvas(STICKER_PX, STICKER_PX); drawSticker(canvas.getContext('2d')!, key, STICKER_PX); e = { L: null as never, canvas, used: 0 }; this.texts.set(key, e); }
      e.used = this.frame; canvas = e.canvas;
      w = h = Math.min(project.width, project.height) * 0.3 * k;
    } else {
      const st = c.text!, style = `${c.id}|${styleKey(st)}|${this.fontEpoch}`, base = keyed(c, 'scale', clamp(t - c.start, 0, c.dur));
      let e = this.texts.get(c.id);
      // Laid out once, at the project's size. How large it is painted is the way onto the canvas.
      const L = e?.style === style ? e.L : layoutText(st, project.width), moving = needsFrames(c, po), free = st !== still, room = roomOf(c, L), rx = L.pad + (moving || c.effect || c.mask.shape !== 'none' ? room[0] : 0), ry = L.pad + (moving || c.effect || c.mask.shape !== 'none' ? room[1] : 0);
      const lw = L.w + rx * 2, lh = L.h + ry * 2, turn = (po.rot * Math.PI) / 180, X = po.cx * W, Y = po.cy * H, sx = po.sx * k * (c.flipH ? -1 : 1), sy = po.sy * k * (c.flipV ? -1 : 1);
      // Words that stand still are painted point for point where they are shown: at that size, turn and place, and no part outside the picture.
      const alone = !(c.effect && c.effectAmount > 0) && !po.blur && !po.glitch && !po.warp && this.simple(c, po, { plain: true }), co = Math.cos(turn), si = Math.sin(turn);
      let at: Onto | null = null, cw = 0, ch = 0;
      if (!this.tilt && (alone || !turn) && (this.posed && !c.motion ? true : !(c.motion && po.letters) && standsAt(c, t, W, H))) {
        const hw = (Math.abs(co * sx) * lw + Math.abs(si * sy) * lh) / 2, hh = (Math.abs(si * sx) * lw + Math.abs(co * sy) * lh) / 2, step = free || moving ? 64 : 1;
        const x0 = Math.floor(alone ? Math.max(0, X - hw) : X - hw), y0 = Math.floor(alone ? Math.max(0, Y - hh) : Y - hh), x1 = Math.ceil(alone ? Math.min(W, X + hw) : X + hw), y1 = Math.ceil(alone ? Math.min(H, Y + hh) : Y + hh);
        cw = Math.ceil((x1 - x0) / step) * step; ch = Math.ceil((y1 - y0) / step) * step; if (cw < 1 || ch < 1) return;
        if (cw * ch <= PAINT[this.care] && Math.max(cw, ch) <= 8192) {
          at = [co * sx, si * sx, -si * sy, co * sy, X - x0 - (co * sx * L.w - si * sy * L.h) / 2, Y - y0 - (si * sx * L.w + co * sy * L.h) / 2];
          po = { ...po, cx: (x0 + cw / 2) / W, cy: (y0 + ch / 2) / H, sx: 1, sy: 1, rot: 0 }; c = { ...c, flipH: false, flipV: false }; w = cw; h = ch;
        }
      }
      let size = 0;
      if (!at) {
        // Words that move in one piece keep one painting, somewhat larger than shown, so that lying between points does not soften them. A growing text gets a new one only now and then.
        const want = Math.max(Math.abs(po.sx), Math.abs(po.sy), base) * this.big * k * (moving ? [1, 1.5, 2] : [1.25, 2, 2])[this.care], most = Math.min(Math.sqrt(PAINT[this.care] / (lw * lh)), 8192 / Math.max(lw, lh)), had = e?.style === style ? e.size : 0;
        size = had && had <= most && (had >= want || had * 1.02 > most) && had < want * 1.7 ? had : Math.min(most, 1.25 ** Math.ceil(Math.log(want) / Math.log(1.25) - 1e-6));
        const step = free ? 64 : 1; cw = Math.max(1, Math.ceil((lw * size) / step) * step); ch = Math.max(1, Math.ceil((lh * size) / step) * step);
        at = [size, 0, 0, size, (cw - L.w * size) / 2, (ch - L.h * size) / 2]; w = (cw * k) / size; h = (ch * k) / size;
      }
      if (!e || e.canvas.width !== cw || e.canvas.height !== ch) e = { L, canvas: new OffscreenCanvas(cw, ch), used: 0 };
      e.L = L; e.used = this.frame; e.style = style; e.size = size;
      key = `${style}|${at.map((v) => v.toFixed(3))}|${cw}x${ch}`; if (moving) key += `|${t.toFixed(3)}|${c.animLoop}${c.loopSpeed ?? ''}|${c.animIn}${c.animInDur}|${c.animOut}${c.animOutDur}|${c.pieces ? JSON.stringify(c.pieces) : ''}`;
      const ink = e.canvas.getContext('2d')!, m = e, way = at, words = c;
      // Letters that fly in by themselves are drawn at several moments of the open shutter and mixed.
      const n = c.motion && po.letters && !/^(type|lfade|wfade|p-(cursor|guess|sparks|slit|fill|line|flash|haze|marker|rule|flap|details))$/.test(po.letters.mode) ? CARE[this.care].letters : 0, cv = e.canvas;
      if (n) letters = this.average(c.id + ':letters', n, cw, ch, (i) => { const x = t + ((i + 0.5) / n - 0.5) * shutter(words.motion!, this.fps); drawText(ink, L, st, words, pose(words, x), clamp(x - words.start, 0, words.dur), way); return this.upload(words.id, cv, `${key}/${i}`, cw, ch).t; });
      if (n) m.drawn = ''; else if (m.drawn !== key) { drawText(ink, L, st, c, po, clamp(t - c.start, 0, c.dur), way, (m.crops ??= [])); m.drawn = key; }
      if (n && st.bgOn && st.bgFull) m.crops = [];
      if ((st.bgOn && st.bgFull) || m.crops?.length) this.under(st, m.crops ?? [], way, po, w, h, cw, ch, W, H);
      this.texts.set(c.id, e);
      canvas = e.canvas;
    }
    const pic: Picture = { img: canvas, w: canvas.width, h: canvas.height, rotation: 0, key };
    let tex: Tex = letters ?? this.upload(c.id, pic.img, key, pic.w, pic.h);
    const time = t - c.start, way = c.motion && !this.tilt ? wayOf(c, t, shutter(c.motion, this.fps) * (c.motionTwice ? 2 : 1), w, h, W, H, undefined, c.motionWay === 'after' ? -0.5 : c.motionWay === 'before' ? 0.5 : 0) : null;
    if (c.effect && c.effectAmount > 0) tex = this.effect(c.effect, c.effectAmount, tex, time, c.id + ':a', c)!;
    if (po.blur > 0) tex = this.effect('blur', po.blur, tex, time, c.id + ':b')!;
    if (po.glitch > 0) tex = this.effect('glitch', po.glitch, tex, time, c.id + ':c')!;
    if (po.warp) tex = this.warp(po.warp, tex, time, c.id);
    if (way) { this.smear(tex, c, po, way, w, h, W, H, time, { plain: true }); return; }
    this.into(this.target!);
    this.blend(c.blend);
    this.layer(tex, c, po, w, h, W, H, time, { plain: true, lift: c.blend === 'darken', mix: true });
  }

  /** What lies under a text: a plain colour over the whole picture, and on it the framed details of what was there before. */
  private under(st: TextStyle, crops: Crop[], way: Onto, po: Pose, w: number, h: number, cw: number, ch: number, W: number, H: number) {
    const gl = this.gl, on = this.target!; if (this.tilt) return;
    if (crops.length) {
      const f = this.fbo('back', on.w, on.h); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, on.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, f.f);
      gl.disable(gl.BLEND); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    }
    this.into(on); gl.enable(gl.BLEND); this.blend('normal');
    if (st.bgOn && st.bgFull) { const g = this.prog('grad', GRAD), c = hex(st.bg); gl.disable(gl.BLEND); gl.useProgram(g.p); gl.uniform3fv(g.u.u_p, c); gl.uniform3fv(g.u.u_q, c); this.draw(g, FULL); gl.enable(gl.BLEND); }
    if (!crops.length) return;
    const p = this.prog('detail', DETAIL); gl.useProgram(p.p); this.bind(0, this.fbos.get('back')!.t); gl.uniform1i(p.u.u_tex, 0);
    const a = (po.rot * Math.PI) / 180, co = Math.cos(a), si = Math.sin(a), sx = (w / cw) * po.sx, sy = (h / ch) * po.sy, big = Math.hypot(way[0], way[1]), ex = 0.15 * Math.min(1, H / W), ey = 0.15 * Math.min(1, W / H);
    for (const q of crops) {
      const u = (way[0] * q.x + way[2] * q.y + way[4] - cw / 2) * sx, v = (way[1] * q.x + way[3] * q.y + way[5] - ch / 2) * sy, g = q.n * 2.4 + 0.5, x = 0.5 + 0.27 * Math.cos(g), y = 0.5 + 0.25 * Math.sin(g);
      gl.uniform4f(p.u.u_box, x - ex, y - ey, x + ex, y + ey); gl.uniform1f(p.u.u_dim, q.a * po.opacity);
      this.draw(p, this.box({ ...po, cx: po.cx + (co * u - si * v) / W, cy: po.cy + (si * u + co * v) / H, rot: po.rot + (Math.atan2(way[1], way[0]) * 180) / Math.PI }, (q.side * big * w) / cw, (q.side * big * h) / ch, W, H));
    }
  }

  private target: Fbo | null = null;
  private back: Clip | null = null; // the background picture, as a clip
  fontEpoch = 0;

  private fences: { s: WebGLSync; at: number }[] = [];
  /** False while the graphics chip is two pictures behind. Drawing more then only builds up a delay. One picture may
   *  wait while the next is prepared, and the check gives up quickly: some drivers report fences late. */
  get free() {
    const gl = this.gl, f = this.fences;
    if (this.lost) { this.fences = []; return true; }
    while (f.length && (gl.clientWaitSync(f[0].s, 0, 0) !== gl.TIMEOUT_EXPIRED || performance.now() - f[0].at > 40)) gl.deleteSync(f.shift()!.s);
    return f.length < 2;
  }

  private screen: WebGLTexture | null = null;

  /** Reads the last picture back, top row first, without touching the canvas on screen. */
  read(w: number, h: number): Uint8ClampedArray<ArrayBuffer> {
    const gl = this.gl, d = new Uint8ClampedArray(w * h * 4), f = [...this.fbos.values()].find((x) => x.t === this.screen);
    if (!f) return d;
    gl.bindFramebuffer(gl.FRAMEBUFFER, f.f);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, d);
    const v = new Uint32Array(d.buffer); for (let i = 0; i < v.length; i++) v[i] |= 0xff000000; // opaque, as on screen
    return d;
  }

  /**
   * Draws the project at time t. Returns ids of clips whose picture was not ready.
   * Without `keep` a plain scene goes straight onto the canvas, which saves a copy but leaves nothing for read().
   * W and H are the size it is drawn at, outW and outH the size of the canvas (0: leave the canvas alone, for read()). Keeping the canvas and stretching a
   * smaller drawing avoids new canvas memory each time the preview quality changes, which iPhones are slow to free.
   */
  render(p: Project, t: number, pics: Pictures, W: number, H: number, outW = W, outH = H, keep = true): string[] {
    const gl = this.gl;
    if (this.lost || gl.isContextLost()) return [];
    this.frame++;
    this.target = null;
    if (outW && (this.canvas.width !== outW || this.canvas.height !== outH)) { this.canvas.width = outW; this.canvas.height = outH; }
    this.W = W; this.H = H; this.fps = p.fps;
    const k = W / p.width;
    const missing: string[] = [];
    const bg = p.bg;
    const base = hex(bg.color);

    const main = mainTrack(p);
    const cs = main.hidden ? [] : main.clips;
    // A transition spans the cut, half on each side.
    let A: Clip | null = null, B: Clip | null = null, prog = 0, trans = '';
    const seen = (c: Clip | null) => (c?.off ? null : c);
    for (let i = 0; i < cs.length; i++) {
      const c = cs[i];
      if (c.trans && i > 0 && t >= c.start - c.trans.dur / 2 && t < c.start + c.trans.dur / 2) { A = cs[i - 1]; B = c; prog = (t - c.start) / c.trans.dur + 0.5; trans = c.trans.id; break; }
      if (t >= c.start && t < clipEnd(c)) A = c;
    }
    // Under a picture that fills the frame nothing is drawn. If that picture is still on its way, everything is, as a stand-in.
    const over = cover(p, t), high = over && pics(over.c, t), top = high?.w ? over!.c : null;
    const straight = !keep && !!outW && W === outW && H === outH && !(A && B && !top) && this.direct(p, t);
    let screen: Fbo = straight ? { f: null, t: null as never, w: W, h: H, key: 'canvas' } : this.fbo('main', W, H);
    const scene = (c: Clip | null, f: Fbo) => {
      const bg = backOf(p, c), base = hex(bg.color); this.target = f;
      this.into(f, [...base, 1]);
      const pic = c && pics(c, t);
      if (c && !pic) missing.push(c.id);
      const back = !(c && pic && calmFill(p, c, t));
      if (back && bg.type === 'image' && bg.assetId) {
        if (this.back?.assetId !== bg.assetId) this.back = newClip('image', { id: 'bg', assetId: bg.assetId, fit: 'cover' });
        const b = pics(this.back!, t);
        if (b) { const src = this.upload('bg', b.img, b.key, b.w, b.h), turned = b.rotation % 180 !== 0, [w, h] = fitted(this.back!, turned ? b.h : b.w, turned ? b.w : b.h, W, H); gl.disable(gl.BLEND); this.layer(src, this.back!, FLAT, w, h, W, H, 0, { rotation: b.rotation }); }
      }
      if (back && bg.type === 'gradient') { const g = this.prog('grad', GRAD); gl.disable(gl.BLEND); gl.useProgram(g.p); gl.uniform3fv(g.u.u_p, base); gl.uniform3fv(g.u.u_q, hex(bg.color2)); this.draw(g, FULL); }
      if (!c || !pic) return;
      if (back && bg.type === 'blur') {
        const src = this.upload(c.id, pic.img, pic.key, pic.w, pic.h);
        const s = Math.max(1 / 6, Math.min(1, 120 / W)), small = this.fbo('bgsrc', W * s, H * s); // never coarser than in a preview 720 wide, or the blur shows its squares
        this.into(small, [0, 0, 0, 1]); gl.disable(gl.BLEND);
        const turned = pic.rotation % 180 !== 0;
        const cov: Clip = { ...c, fit: 'cover', ...(c.place?.aspect ? { crop: { l: 0, t: 0, r: 0, b: 0 } } : {}), effect: '', blend: 'normal', mask: { ...c.mask, shape: 'none' }, chroma: { ...c.chroma, on: false } };
        const [w, h] = fitted(cov, turned ? pic.h : pic.w, turned ? pic.w : pic.h, small.w, small.h);
        this.layer(src, cov, { cx: 0.5, cy: 0.5, sx: bg.zoom ?? 1.1, sy: bg.zoom ?? 1.1, rot: 0, opacity: 1, blur: 0, glitch: 0, reveal: [0, 0, 1, 1], letters: null }, w, h, small.w, small.h, 0, { rotation: pic.rotation });
        const [soft, tight] = softness(bg.soft), b = this.blur(small.t, small.w, small.h, soft, 'bg', false, tight);
        const cp = this.prog('copy', COPY);
        this.into(f); gl.disable(gl.BLEND); gl.useProgram(cp.p); this.bind(0, b.t); gl.uniform1i(cp.u.u_tex, 0); gl.uniform1f(cp.u.u_dim, bg.dim ?? 0.72); this.draw(cp, FULL);
      }
      this.media(c, pic, t, W, H, k);
    };
    let on = !top;
    if (top) { this.target = screen; this.into(screen, [...base, 1]); } else if (A && B) {
      const fa = this.fbo('ta', W, H), fb = this.fbo('tb', W, H);
      scene(seen(A), fa); scene(seen(B), fb);
      const tr = this.trans(trans);
      const open = B.trans?.blur ? shutter(B.trans.blur, p.fps) / B.trans.dur : 0, n = open ? CARE[this.care].passes : 1, way = guided(trans) ? this.flow(fa, fb) : null;
      const lite = TRANSITIONS.find((x) => x.id === trans)?.heavy ? this.lite() : 1, to = lite < 1 ? this.fbo('tl', W * lite, H * lite) : screen; // a heavy one is worked out smaller while playing on weak devices
      gl.useProgram(tr.p); this.bind(0, fa.t); this.bind(1, fb.t);
      gl.uniform1i(tr.u.A, 0); gl.uniform1i(tr.u.B, 1); gl.uniform2f(tr.u.u_res, to.w, to.h);
      const own = TRANS_SETS[trans], set = B.trans!, two = set.tones ?? own?.tones; // what a transition offers besides its length
      if (tr.u.u_k) gl.uniform1f(tr.u.u_k, set.amount ?? own?.amount ?? 1); if (tr.u.u_sz) gl.uniform1f(tr.u.u_sz, set.size ?? 1); if (tr.u.u_opt) gl.uniform1f(tr.u.u_opt, set.way ?? 0);
      if (two && tr.u.u_c1) gl.uniform3fv(tr.u.u_c1, hex(two[0])); if (two && tr.u.u_c2) gl.uniform3fv(tr.u.u_c2, hex(two[1]));
      if (way) { this.bind(2, way.t); gl.uniform1i(tr.u.u_way, 2); }
      for (let i = 0; i < n; i++) { this.share(to, i); gl.uniform1f(tr.u.p, clamp(prog + ((i + 0.5) / n - 0.5) * open, 0, 1)); this.draw(tr, FULL); }
      gl.disable(gl.BLEND);
      if (to !== screen) { const cp = this.prog('copy', COPY); this.into(screen); gl.useProgram(cp.p); this.bind(0, to.t); gl.uniform1i(cp.u.u_tex, 0); gl.uniform1f(cp.u.u_dim, 1); this.draw(cp, FULL); }
    } else scene(seen(A), screen);

    let front: Clip | null = null, bare = true, last = !top && !(A && B) ? seen(A)?.id : undefined; // front: footage whose people walk in front of what was just drawn; bare: nothing but that footage lay under it; last: what was drawn last
    for (let c of inOrder(p)) {
      if (c === top) on = true;
      if (!on || t < c.start || t >= clipEnd(c) || c.off) continue;
      const near = c.space && footOf(p, c.space.scene, t), file = c.space && this.scenes.get(c.space.scene); let m: M3 | null = null;
      if (c.space && file) { // stands in the scene of a footage clip: seen only together with it
        m = near ? sheetOf(p, file, c.space, near, t, pics(near, t)?.at, middle(c, t)) : null; if (!m) continue;
      }
      // The people come back first, lying as their footage lies: only then does the sheet of the next thing count.
      const flat = m ? null : coverOf(p, c, t), under = near && m ? near : flat, after = ((!!m && !!c.space!.behind) || !!flat) && !(A && B); if (front && (!after || under !== front)) { this.person(front, t, W, H, k, pics, screen, bare); front = null; }
      if (after && !front) { front = under!; bare = straight || last === under!.id; if (!bare) { const cp = this.prog('copy', COPY); this.into(this.fbo('under', W, H)); gl.disable(gl.BLEND); gl.useProgram(cp.p); this.bind(0, screen.t); gl.uniform1i(cp.u.u_tex, 0); gl.uniform1f(cp.u.u_dim, 1); this.draw(cp, FULL); } }
      if (m) { this.tilt = inClip(m); this.big = grown(m, W / H); } last = c.id;
      this.target = screen;
      if (c.kind === 'text' || c.kind === 'sticker') this.textLayer(c, t, W, H, k, p);
      else if (c.kind === 'fx') {
        c = live(c, t - c.start);
        let tex: Tex = screen;
        if (c.effect) tex = this.effect(c.effect, c.effectAmount * (c.mask.shape === 'none' ? pose(c, t).opacity : 1), tex, t - c.start, 'layer', c)!;
        const out = this.fbo(screen.key === 'main' ? 'alt' : 'main', W, H), part = c.mask.shape !== 'none';
        this.into(out); gl.disable(gl.BLEND);
        // An effect on a part of the picture: first the picture as it is, then the changed one through the mask.
        if (part) { const cp = this.prog('copy', COPY); gl.useProgram(cp.p); this.bind(0, screen.t); gl.uniform1i(cp.u.u_tex, 0); gl.uniform1f(cp.u.u_dim, 1); this.draw(cp, FULL); this.blend('normal'); }
        this.layer(tex, c, { ...FLAT, opacity: part ? pose(c, t).opacity : 1 }, W, H, W, H, t, { plain: true, full: true });
        screen = out;
      } else {
        const pic = c === top ? high : pics(c, t);
        if (pic) this.media(c, pic, t, W, H, k); else missing.push(c.id);
      }
      this.tilt = null; this.big = 1;
    }
    if (front) this.person(front, t, W, H, k, pics, screen, bare);
    this.screen = straight ? null : screen.t;
    if (!outW) return missing; // only wanted for read()
    if (!straight) {
    const cp = this.prog('copy', COPY);
    this.into(null); gl.disable(gl.BLEND); gl.useProgram(cp.p); this.bind(0, screen.t); gl.uniform1i(cp.u.u_tex, 0); gl.uniform1f(cp.u.u_dim, 1);
    this.draw(cp, FULL);
    }
    this.fences.push({ s: gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)!, at: performance.now() });
    if (this.fences.length > 4) gl.deleteSync(this.fences.shift()!.s);
    if (this.frame - this.swept >= 60 || this.texs.size > 24) this.sweep(p);
    return missing;
  }

  /**
   * The people of a footage clip once more, over what stands behind them. Where other layers lay over the footage before (`bare` is false), what was
   * there comes back in the shape of the people instead: so nothing but the things behind them changes, and nobody is seen twice.
   */
  private person(c: Clip, t: number, W: number, H: number, k: number, pics: Pictures, screen: Fbo, bare: boolean) {
    const pic = pics(c, t); if (!pic || !(c.matte ? this.mattes.has(c.matte) : this.cutout)) return; const gl = this.gl;
    if (bare) { this.target = screen; this.media(c.cutout ? c : { ...c, cutout: true }, pic, t, W, H, k); return; }
    const who = this.fbo('who', W, H); this.target = who; this.into(who, [0, 0, 0, 0]); this.media({ ...c, cutout: true, blend: 'normal' }, pic, t, W, H, k);
    const g = this.prog('through', THROUGH); this.target = screen; /* what is there has to stay, see into() */ this.into(screen); this.blend('normal'); gl.useProgram(g.p); this.bind(0, this.fbo('under', W, H).t); this.bind(1, who.t); gl.uniform1i(g.u.u_tex, 0); gl.uniform1i(g.u.u_who, 1); this.draw(g, FULL);
  }

  /** Whether people have to come back over other layers than their own footage, which needs what is drawn to be read. In the order of drawing, as render() does it. */
  private mixed(p: Project, t: number) {
    let front: Clip | null = null, last = mainTrack(p).hidden ? undefined : mainTrack(p).clips.find((c) => t >= c.start && t < clipEnd(c) && !c.off)?.id;
    for (const c of inOrder(p)) {
      if (t < c.start || t >= clipEnd(c) || c.off) continue; const near = c.space?.behind && this.scenes.has(c.space.scene) ? footOf(p, c.space.scene, t) : coverOf(p, c, t);
      if (near && near !== front && last !== near.id) return true; front = near; last = c.id;
    }
    return false;
  }

  /** Whether every layer can go straight onto the canvas: none of them needs to read what lies under it. */
  private direct(p: Project, t: number) {
    if (this.mixed(p, t)) return false;
    for (const tk of p.tracks) if (tk.kind !== 'audio' && !tk.hidden) for (const c of tk.clips) if (t >= c.start && t < clipEnd(c) && (c.kind === 'fx' || !OVER.has(c.blend) || c.animIn === 'p-details' || c.animOut === 'p-details')) return false;
    return true;
  }

  /** Frees textures of clips that have not been drawn for a while. */
  private sweep(p: Project) {
    const gl = this.gl;
    this.swept = this.frame;
    const live = new Set(p.tracks.flatMap((t) => t.clips.map((c) => c.id)));
    const old = this.texs.size > 24 ? 8 : 240; // many layers at once: let go sooner
    this.cutout?.drop(live);
    for (const [k, t] of this.texs) if (this.frame - t.used > old) { gl.deleteTexture(t.t); this.texs.delete(k); }
    for (const [k, t] of this.texts) if (this.frame - t.used > 240) this.texts.delete(k);
    for (const [k, f] of this.smalls) if (this.frame - f.used > old) { for (const t of f.t) gl.deleteTexture(t); gl.deleteFramebuffer(f.f); this.smalls.delete(k); }
    for (const [k, f] of this.fbos) { const id = k.split(':')[0]; if (k.includes(':') && (!live.has(id) || !this.texs.has(id))) { gl.deleteTexture(f.t); gl.deleteFramebuffer(f.f); this.fbos.delete(k); this.sizes.delete(k); } }
  }
}
/** Where the middle of a layer is on its sheet, for what tilts about it. */
const middle = (c: Clip, t: number): [number, number] | undefined => { if (!c.space?.tip) return; const q = pose(c, t); return [q.cx, q.cy]; };
/** Blends the graphics chip does by itself. */
const OVER = new Set<Clip['blend']>(['normal', 'screen', 'add', 'multiply', 'lighten', 'darken']);
/** The background behind a main clip cannot be seen. */
const calmFill = (p: Project, c: Clip, t: number) => t >= c.start + (c.animIn ? c.animInDur : 0) && t < clipEnd(c) - (c.animOut ? c.animOutDur : 0) && fills(p, c);
/** How the picture behind is blurred: 1 to 4 as in the panel, or anything between, as a study may find it. Between two steps the stronger one works on a picture that much larger. */
const SOFT = [0.25, 0.5, 0.7, 1];
const softness = (n = 3): [number, number] => { const q = Math.min(4, Math.max(1, n)), up = Math.ceil(q); return [SOFT[up - 1], up === q ? 1 : SPREAD[up - 1] / spreadAt(q)]; };
const FLAT: Pose = { cx: 0.5, cy: 0.5, sx: 1, sy: 1, rot: 0, opacity: 1, blur: 0, glitch: 0, reveal: [0, 0, 1, 1], letters: null };
const ZERO = { exposure: 0, contrast: 0, saturation: 0, temp: 0, tint: 0, highlights: 0, shadows: 0, fade: 0, vignette: 0, sharpen: 0, grain: 0, bright: 0, whites: 0, blacks: 0, brilliance: 0, clarity: 0 };
export { assetOf };
