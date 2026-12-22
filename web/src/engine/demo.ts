// Draws short sample clips on the device, so a first visit has something to edit without a download.
import { BufferTarget, Mp4OutputFormat, Output, VideoSample, VideoSampleSource, WebMOutputFormat, canEncodeVideo } from 'mediabunny';
import { QUAD } from './shaders.ts';

const FRAG = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform float t; uniform int s; uniform sampler2D z;
float h(vec2 p){ p=fract(p*vec2(123.3,456.2)); p+=dot(p,p+45.3); return fract(p.x*p.y); }
float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return texture(z,(i+f+.5)/256.).r; } // smooth noise from a table: one read instead of four sums
float fb(vec2 p){ float r=0.,a=.5; for(int i=0;i<5;i++){ r+=a*n(p); p=p*2.03+7.; a*=.5; } return r; }
void main(){
  vec2 p=vec2(uv.x-.5,(1.-uv.y)-.5)*vec2(9./16.,1.); vec3 c;
  if(s==0){ // hills at sunrise
    float y=p.y; c=mix(vec3(1.,.72,.42),vec3(.22,.33,.62),smoothstep(-.05,.5,y)); vec2 su=vec2(.09,.02+t*.035); float d=length(p-su);
    c+=vec3(1.,.75,.4)*exp(-d*9.)*.9; c=mix(c,vec3(1.,.96,.82),smoothstep(.055,.05,d));
    c=mix(c,vec3(1.,.86,.72),smoothstep(.5,.85,fb(vec2(p.x*3.+t*.12,y*9.)))*smoothstep(.02,.3,y)*.7);
    for(int i=0;i<5;i++){ float f=float(i); float e=.02-f*.095+.13*fb(vec2(p.x*(1.6+f*.5)+f*9.+t*.03*(f+1.),f)); c=mix(c,mix(vec3(.72,.55,.55),vec3(.05,.12,.14),f/4.),smoothstep(0.,.004,e-y)); }
  } else if(s==1){ // night city drive
    float y=p.y; c=mix(vec3(.05,.05,.12),vec3(.18,.07,.2),smoothstep(.5,-.05,y));
    for(int i=0;i<3;i++){ float f=float(i),g=14.-f*4.; float x=p.x*g+t*(.35+f*.5)+f*3.; float id=floor(x); float ht=.04+.26*h(vec2(id,f)); float fx=fract(x);
      if(y<ht&&y>-.12){ c=vec3(.03,.035,.07)*(1.+f*.5); vec2 w=vec2(fx*5.,(y+.2)*(70.-f*14.)); vec2 wi=floor(w),wf=fract(w); float on=step(.58,h(wi+id*3.1+f)); c+=on*step(.2,wf.x)*step(wf.x,.8)*step(.25,wf.y)*step(wf.y,.8)*mix(vec3(1.,.72,.35),vec3(.4,.8,1.),h(wi+5.+id))*.8; } }
    if(y<-.12){ float z=.1/(-.12-y+.012); float x=p.x*z; c=vec3(.045,.045,.06)+.03*n(vec2(x*8.,z*4.+t*6.)); c+=vec3(.9,.85,.7)*smoothstep(.05,.03,abs(x))*step(.5,fract(z*.45+t*2.2)); c+=vec3(1.,.25,.12)*exp(-abs(x-.55)*7.)*.45*(.6+.4*sin(z*2.)); c+=vec3(1.,.9,.7)*exp(-abs(x+.6)*7.)*.4; }
  } else { // waves from above
    vec2 q=p*3.4; float w=q.y*.8+.5+.22*sin(q.x*1.6+t*.8)+.35*fb(q*1.3+t*.15)+.18*sin(t*1.1); vec3 sand=mix(vec3(.93,.8,.6),vec3(.86,.7,.5),fb(q*9.)); vec3 sea=mix(vec3(.13,.68,.7),vec3(.01,.2,.38),smoothstep(.2,1.7,w));
    sea+=.13*pow(fb(q*3.+vec2(t*.3,-t*.2)),2.); c=mix(sand,sea,smoothstep(.3,.36,w)); c=mix(c,vec3(.72,.58,.42),smoothstep(.1,.3,w)*smoothstep(.36,.3,w)*.6);
    float foam=smoothstep(.1,.0,abs(w-.36-.05*fb(q*7.+t)))*(.6+.6*fb(q*16.+t*.4)); foam+=smoothstep(.06,0.,abs(w-.75-.1*fb(q*5.-t*.4)))*fb(q*14.)*.9; c=mix(c,vec3(1.),clamp(foam,0.,1.));
  }
  c*=1.-.35*dot(uv-.5,uv-.5)*2.; o=vec4(pow(clamp(c,0.,1.),vec3(.95)),1.);
}`;

export const makeDemo = async (progress: (v: number) => void, light = false) => {
  const W = light ? 540 : 720, H = light ? 960 : 1280, FPS = light ? 24 : 30, SECS = light ? 3 : 4; // a weak phone draws these for half as long
  const cv = new OffscreenCanvas(W, H), gl = cv.getContext('webgl2', { alpha: false })!;
  const p = gl.createProgram()!;
  for (const [ty, src] of [[gl.VERTEX_SHADER, QUAD], [gl.FRAGMENT_SHADER, FRAG]] as const) { const s = gl.createShader(ty)!; gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? ''); gl.attachShader(p, s); }
  gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p); gl.useProgram(p);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const table = Uint8Array.from({ length: 65536 }, (_, i) => { const x = Math.sin(i * 12.9898 + 4.1) * 43758.5453; return (x - Math.floor(x)) * 255; });
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 256, 256, 0, gl.RED, gl.UNSIGNED_BYTE, table); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.uniformMatrix3fv(gl.getUniformLocation(p, 'u_m'), false, [2, 0, 0, 0, -2, 0, -1, 1, 1]);
  const avc = await canEncodeVideo('avc', { width: W, height: H });
  const names = ['Sunrise hills', 'Night drive', 'Shoreline'], out: { name: string; blob: Blob }[] = [];
  for (let s = 0; s < 3; s++) {
    const target = new BufferTarget(), o = new Output({ format: avc ? new Mp4OutputFormat({ fastStart: 'in-memory' }) : new WebMOutputFormat(), target });
    const v = new VideoSampleSource({ codec: avc ? 'avc' : 'vp9', bitrate: 5e6, keyFrameInterval: 0.5 } as never);
    o.addVideoTrack(v, { frameRate: FPS });
    await o.start();
    for (let i = 0; i < FPS * SECS; i++) {
      gl.uniform1i(gl.getUniformLocation(p, 's'), s); gl.uniform1f(gl.getUniformLocation(p, 't'), i / FPS);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      const f = new VideoSample(cv, { timestamp: i / FPS, duration: 1 / FPS });
      await v.add(f); f.close();
      if (i % 10 === 0) progress((s * FPS * SECS + i) / (3 * FPS * SECS));
    }
    await o.finalize();
    out.push({ name: `${names[s]}.${avc ? 'mp4' : 'webm'}`, blob: new Blob([target.buffer!], { type: avc ? 'video/mp4' : 'video/webm' }) });
  }
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  progress(1);
  return out;
};
