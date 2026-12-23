// How strong this device is, and what the engine allows itself because of it.
// A first guess comes from what the browser reports; short measurements then correct it, and the page remembers them.

export type Tier = 'low' | 'mid' | 'high';
export interface Device {
  tier: Tier;
  cores: number;
  memory: number | null; // GB, where the browser says
  draw: number; // milliseconds for the drawing test, 0 when not measured yet
  decode: number; // 1080p frames decoded per second, 0 when not measured yet
  at: number; // when it was measured
}

export interface Limits {
  side: number; // longest the short side of the preview gets, in pixels
  ahead: number; // decoded pictures kept ready past the playhead
  rush: number; // packets queued at once on the way to a picture further on
  decoders: number; // decoders kept open, counting ones waiting for a clip to start
  thumb: number; // thumbnail height
  blur: number; // longest side of the first blur step, out of 720
  lite: number; // part of its size at which a heavy effect is worked out in the preview
  images: number; // MB of decoded photos
  textures: number; // MB of pictures kept on the graphics chip; what is on screen always stays
  strip: number; // MB of small pictures kept for scrubbing
  sound: number; // MB of decoded sound
  file: number; // MB of each video file kept in memory; every file of a project has its own
  still: number; // longest side of a decoded photo
  reverse: number; // longest side of pictures kept for reversed clips
  proxy: number; // short side of light copies
  rough: number; // the smallest the picture gets while playing, as a part of its size, however slow the device
}

export const LIMITS: Record<Tier, Limits> = {
  low: { side: 480, ahead: 2, rush: 5, decoders: 2, thumb: 64, blur: 200, lite: 0.5, images: 64, textures: 48, strip: 10, sound: 12, file: 2, still: 1600, reverse: 480, proxy: 480, rough: 0.4 },
  mid: { side: 720, ahead: 3, rush: 6, decoders: 3, thumb: 96, blur: 400, lite: 0.7, images: 160, textures: 120, strip: 24, sound: 24, file: 4, still: 2400, reverse: 720, proxy: 720, rough: 0.5 },
  high: { side: 1440, ahead: 4, rush: 10, decoders: 6, thumb: 96, blur: 640, lite: 1, images: 400, textures: 320, strip: 48, sound: 48, file: 12, still: 4096, reverse: 1080, proxy: 1080, rough: 0.75 },
};
/** Exports never trade quality for speed; they only watch memory. */
export const EXPORT_LIMITS = (t: Tier): Limits => ({ ...LIMITS[t], side: 4320, ahead: t === 'low' ? 3 : 5, decoders: t === 'low' ? 2 : 6, blur: 720, lite: 1, still: 4096, images: t === 'low' ? 128 : 400, reverse: t === 'high' ? 4096 : 1920 });

const apple = () => typeof navigator !== 'undefined' && /iPhone|iPad|iPod/.test(navigator.userAgent) || (typeof navigator !== 'undefined' && /Macintosh/.test(navigator.userAgent) && (navigator.maxTouchPoints ?? 0) > 1);

export const classify = (d: Omit<Device, 'tier'>): Tier => {
  let score = 2; // 0 low, 1 mid, 2 high
  if (d.cores <= 2) score = 0; else if (d.cores <= 4) score = Math.min(score, 1);
  if (d.memory !== null) { if (d.memory <= 2) score = 0; else if (d.memory <= 4) score = Math.min(score, 1); }
  if (d.draw) { if (d.draw > 10) score = 0; else if (d.draw > 3) score = Math.min(score, 1); }
  if (d.decode) { if (d.decode < 50) score = 0; else if (d.decode < 130) score = Math.min(score, 1); }
  // iPhone tabs are closed by the system at a fixed amount of memory however fast the chip is.
  if (d.memory === null && apple()) score = Math.min(score, 1);
  return (['low', 'mid', 'high'] as const)[score];
};

export const guess = (): Device => {
  const n = navigator as Navigator & { deviceMemory?: number };
  const d = { cores: n.hardwareConcurrency || 4, memory: n.deviceMemory ?? null, draw: 0, decode: 0, at: 0 };
  return { ...d, tier: classify(d) };
};
export const update = (d: Device, o: Partial<Device>): Device => { const n = { ...d, ...o, at: Date.now() }; return { ...n, tier: classify(n) }; };

const VS = `#version 300 es
void main(){ vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1); gl_Position=vec4(p*2.-1.,0.,1.); }`;
const FS = `#version 300 es
precision highp float; uniform sampler2D t; uniform float s; out vec4 o;
void main(){ vec2 u=gl_FragCoord.xy/vec2(640.,360.); vec4 c=vec4(0.); for(int i=0;i<12;i++){ float a=float(i)*.52+s; c+=texture(t,u+vec2(cos(a),sin(a))*.01*float(i)); } o=c/12.; }`;

/** Times a few 640 by 360 passes of twelve texture reads each, about what a transition with a blur costs. */
export const measureDraw = (gl: WebGL2RenderingContext): number => {
  const p = gl.createProgram()!, sh: WebGLShader[] = [];
  for (const [k, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]] as const) { const s = gl.createShader(k)!; gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); sh.push(s); }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return 0;
  const tex = [0, 1].map(() => { const t = gl.createTexture()!; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, 640, 360); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); return t; });
  const fb = gl.createFramebuffer()!, px = new Uint8Array(4);
  gl.useProgram(p); gl.disable(gl.BLEND); gl.viewport(0, 0, 640, 360); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  const s = gl.getUniformLocation(p, 's');
  const pass = (n: number) => { for (let i = 0; i < n; i++) { gl.bindTexture(gl.TEXTURE_2D, tex[i & 1]); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex[(i + 1) & 1], 0); gl.uniform1f(s, i); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
  pass(1); // the first use pays for compiling and for clearing the textures
  const a = performance.now(); pass(3); const ms = performance.now() - a;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); for (const t of tex) gl.deleteTexture(t); for (const x of sh) gl.deleteShader(x); gl.deleteProgram(p);
  return Math.max(0.1, Math.round(ms * 10) / 10);
};
