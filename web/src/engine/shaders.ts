// GLSL. Every offscreen texture keeps the top of the picture at v = 0; only the last pass flips.
// Colours are premultiplied between passes.

import { FLOW_READ, FX_MORE, MOVES, TRANS_MORE } from './shaders.more.ts';
import { DRAG, LENS, LENS_HEAD } from './shaders.lens.ts';
import { LIGHT_FX, LIGHT_HEAD } from './shaders.light.ts';
import { AGAIN, AGAIN_BODY, CREATIVE, FRESH_BODY, FRESH_HEAD } from './shaders.fresh.ts';
import { BEHIND, KNOWN, KNOWN_HEAD, SAY_HEAD, SEVEN_HEAD } from './shaders.known.ts';
import { LAYOUTS, LAYOUT_LIB } from './shaders.fxtext.ts';
import { PICKED, PICKED_HEAD } from './shaders.picked.ts';
import { WORN, WORN_HEAD } from './shaders.worn.ts';
import { CUTS } from './shaders.cuts.ts';
import { FRAME_FX, FRAME_LIB, FRAME_TRANS } from './shaders.fxframe.ts';
import { GLT, gltSource } from './shaders.glt.ts';
import { DOODLE_HEAD, DRAWN, DRAWN_HEAD, EYE_HEAD, OVER, PARTY, SPRAY_HEAD } from './shaders.drawn.ts';
import { NOTE, ONE, ROTO, ROTO_HEAD, WATER } from './shaders.roto.ts';

export const QUAD = `#version 300 es
in vec2 a; uniform mat3 u_m; out vec2 uv;
void main(){ uv=a; vec3 p=u_m*vec3(a,1.); gl_Position=vec4(p.xy,0.,p.z); }`; // the third row is 0 0 1 for all that lies flat, and gives depth to what stands in a scene

/** A fine, even pattern from -.5 to .5. Added in steps of one screen value it hides the steps in skies and other soft gradients. */
export const DITHER = 'float dith(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))))-.5; }';
const NOISE = `
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<4;i++){ s+=a*noise(p); p*=2.03; a*=.5; } return s; }
mat2 rot(float a){ float c=cos(a),s=sin(a); return mat2(c,s,-s,c); }
vec2 mir(vec2 u){ return abs(mod(u+1.,2.)-1.); }
vec3 hue(float h){ return clamp(abs(mod(h*6.+vec3(0,4,2),6.)-3.)-1.,0.,1.); }
float luma(vec3 c){ return dot(c,vec3(.2126,.7152,.0722)); }`;

/** Draws one layer: crop, flip, colour, key, cut-out, mask, opacity. Three parts are only compiled in when asked for:
 *  LOOK looks every colour up in the table of a filter (core/recipes.ts), TABLE in the baked table of a clip's own grade (core/grade.ts), BACK mixes with a copy of the picture underneath. */
export const LAYER = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o;
uniform sampler2D u_tex, u_cut;
uniform vec4 u_crop; uniform vec4 u_lean; uniform vec2 u_shift; uniform vec3 u_even; uniform vec2 u_flip; uniform float u_rot;
uniform float u_op, u_time;
uniform vec4 u_a, u_b, u_c; // exposure contrast saturation temp | tint highlights shadows fade | vignette sharpen grain mono
uniform vec3 u_sh, u_hi;
uniform vec4 u_d; uniform bool u_ends; // brightness whites blacks brilliance
uniform sampler2D u_wide; uniform float u_clar; // a soft copy of the picture, for clarity
uniform bool u_adj, u_soft, u_cutOn, u_keyOn, u_vigCanvas;
uniform vec4 u_cutBox; uniform vec4 u_key; uniform float u_keyS; uniform vec2 u_keyX; // rgb + similarity
uniform int u_mask; uniform vec4 u_mbox; uniform vec3 u_mopt; uniform float u_asp,u_round,u_slant; // centre+size | rotation feather invert
uniform vec4 u_reveal; uniform vec4 u_edge; uniform float u_edgeK,u_edgeA; // the edges of a look: the part of the clip they stand in | which one with how strong, width to height
uniform float u_lift; // 1 for the darken blend, where clear must act as white
#ifdef TABLE
uniform highp sampler3D u_lut; uniform float u_lutK;
#endif
#ifdef LOOK
uniform highp sampler3D u_look; uniform float u_lookK;
#endif
#ifdef BACK
uniform sampler2D u_back; uniform int u_mode;
vec3 over(vec3 b,vec3 s){
  if(u_mode==0) return mix(2.*b*s,1.-2.*(1.-b)*(1.-s),step(.5,b));
  if(u_mode==1){ vec3 d=mix(((16.*b-12.)*b+4.)*b,sqrt(b),step(.25,b)); return mix(b-(1.-2.*s)*b*(1.-b),b+(2.*s-1.)*(d-b),step(.5,s)); }
  if(u_mode==2) return mix(2.*b*s,1.-2.*(1.-b)*(1.-s),step(.5,s));
  if(u_mode==3) return min(vec3(1),b/max(1.-s,1e-3));
  if(u_mode==4) return 1.-min(vec3(1),(1.-b)/max(s,1e-3));
  if(u_mode==5) return abs(b-s);
  if(u_mode==6) return max(b+s-1.,0.);
  return b+s-2.*b*s;
}
#endif
${NOISE}
${DITHER}
vec2 chroma(vec3 c){ return vec2(-.169*c.r-.331*c.g+.5*c.b, .5*c.r-.419*c.g-.081*c.b); }
vec2 R(vec2 q){ return u_rot<.5?q:u_rot<1.5?vec2(q.y,1.-q.x):u_rot<2.5?1.-q:vec2(1.-q.y,q.x); }
/** The edges that belong to a look, FRAMES in catalog.ts: colour and how much it covers. Lengths count in short sides of what is seen. */
float hole(vec2 q,vec2 b,float r){ vec2 d=abs(q)-b+r; return length(max(d,0.))+min(max(d.x,d.y),0.)-r; }
vec4 edges(vec2 f,float a,float n){
  vec2 z=vec2(a,1.)/min(a,1.),q=(f-.5)*z,h=z*.5,d=h-abs(q); float e=min(d.x,d.y),px=1.5*fwidth(q.y),g=noise(q*90.)*.6+noise(q*230.)*.4;
  if(n<1.5){ float b=hole(q,h-.036,.012)+(g-.5)*.007+max(0.,noise(q*7.+3.)-.66)*.03,o=smoothstep(-px,px,b); vec3 y=vec3(.93,.885,.79)*(.93+.1*g)-vec3(.1,.13,.16)*smoothstep(.03,0.,e)*noise(q*13.); y-=vec3(.18,.2,.2)*step(.91,noise(q*vec2(7.,31.)+9.))*g; return vec4(y,max(o,.3*smoothstep(.1,0.,-b)*noise(q*5.)*.7)); }
  if(n<2.5){ bool up=z.y>=z.x; vec2 v=up?q:q.yx,w=up?h:h.yx; float m=w.x-abs(v.x),s=.083,i=v.y/s; float r=hole(vec2(m-.045,(fract(i)-.5)*s),vec2(.021,.0155),.007),t=smoothstep(px,-px,m-.092),l=smoothstep(.0016+px,.0016,abs(m-.0835)); vec3 y=mix(vec3(.035,.03,.028)+.02*g,vec3(.97,.93,.84),smoothstep(px,-px,r)); y+=vec3(.55,.26,.05)*l*.5; return vec4(y,t); }
  if(n<3.5){ float b=hole(q,h-vec2(.045),.03); return vec4(vec3(.985,.98,.97)-.02*g-.1*smoothstep(.007,0.,b),smoothstep(-px,px,b)); }
  if(n<4.5){ float b=hole(q+vec2(0,.052),h-vec2(.05,.102),.006); return vec4(vec3(.965,.958,.935)-.035*g-.22*smoothstep(.006,0.,b),smoothstep(-px,px,b)); }
  if(n<5.5){ float b=hole(q,h-.03,.055)+(noise(q*34.)-.5)*.008+(g-.5)*.005; return vec4(vec3(.012,.01,.009),max(smoothstep(-.002,.004,b),.55*smoothstep(-.045,.0,b))); }
  if(n<6.5){ float b=e-.02-.1*fbm(q*3.2+4.)*(.5+.8*noise(q*2.+1.))+.012*g,o=smoothstep(.055,-.005,b); vec3 y=mix(vec3(.98,.55,.16),mix(vec3(.45,.13,.03),vec3(.05,.025,.02),smoothstep(.006,-.02,b)),smoothstep(.05,.008,b)); return vec4(y,o*o); }
  float k=min(length(d*vec2(1.,1.1)),e*1.9)-.1-.36*fbm(q*4.+2.),l=abs(noise(q*vec2(26.,9.)+fbm(q*9.)*7.)-.5)*2.; float o=smoothstep(.06,-.12,k); return vec4(vec3(.9,.95,1.),min(1.,o*(.62+.6*smoothstep(.34,.0,l))*(.8+.3*g)));
}
/** Brightness bends the middle and leaves black and white where they are. Whites and blacks each move only their own end. Brilliance lifts dull middle tones and their colour and leaves the light parts. */
vec3 ends(vec3 c){
  c=clamp(c,0.,1.); float g=exp2(u_d.x*1.3); c=g*c/(1.+(g-1.)*c);
  float l=luma(c), t=l+u_d.w*.9*l*(1.-l)*(1.-l)+u_d.y*.2*smoothstep(.6,1.,l);
  c*=t/max(l,1e-4);
  float dull=1.-smoothstep(0.,.5,max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b)));
  c=mix(vec3(t),c,1.+u_d.w*.3*dull);
  return c+u_d.z*.14*(1.-smoothstep(0.,.35,l));
}
float sdHeart(vec2 p){ p.x=abs(p.x); p.y=-p.y+.5; if(p.y+p.x>1.) return length(p-vec2(.25,.75))-sqrt(2.)/4.; return sqrt(min(dot(p-vec2(0,1),p-vec2(0,1)),dot(p-.5*max(p.x+p.y,0.),p-.5*max(p.x+p.y,0.))))*sign(p.x-p.y); }
float sdStar(vec2 p){ const vec2 k1=vec2(.809,-.588),k2=vec2(-.809,-.588); p.x=abs(p.x); p.y=-p.y; p-=2.*max(dot(k1,p),0.)*k1; p-=2.*max(dot(k2,p),0.)*k2; p.x=abs(p.x); p.y-=1.; vec2 ba=.45*vec2(-k1.y,k1.x)-vec2(0,1); float h=clamp(dot(p,ba)/dot(ba,ba),0.,1.); return length(p-ba*h)*sign(p.y*ba.x-p.x*ba.y); }
void main(){
  vec2 q=mix(uv,1.-uv,u_flip);
  q=vec2(mix(u_crop.x,u_crop.z,q.x),mix(u_crop.y,u_crop.w,q.y)); q+=vec2(dot(u_lean.xy,q),dot(u_lean.zw,q))+u_shift;
  vec2 up=q; q=R(q);
  vec4 s=texture(u_tex,q);
  float al=s.a; vec3 c=al>0.?s.rgb/al:vec3(0); c*=1.+u_even;
  if(u_adj && u_b.x+u_c.y!=0. && u_c.y>0.){
    vec2 px=1./vec2(textureSize(u_tex,0));
    vec3 n=texture(u_tex,q+vec2(px.x,0)).rgb+texture(u_tex,q-vec2(px.x,0)).rgb+texture(u_tex,q+vec2(0,px.y)).rgb+texture(u_tex,q-vec2(0,px.y)).rgb;
    c+=(c-n*.25)*u_c.y*2.2*al;
  }
  if(u_clar!=0.){ float l=luma(c), d=l-luma(texture(u_wide,q).rgb/max(al,1e-3)), m=2.*l-1.; c+=u_clar*(u_clar>0.?.95:.7)*d/(1.+2.5*abs(d))*(1.-m*m*m*m)*al; }
  if(u_keyOn){
    float d=distance(chroma(c),chroma(u_key.rgb));
    float m=smoothstep(u_key.a*.5,u_key.a*.5+u_keyS*.4+.01,d);
    if(u_keyX.x>0.){ vec2 px=u_keyX.x*vec2(6.,6.)/vec2(textureSize(u_tex,0))*max(1.,float(textureSize(u_tex,0).y)/720.); float a=m*2.; for(int i=0;i<12;i++){ float f=float(i); vec4 t=texture(u_tex,q+vec2(cos(f*2.4),sin(f*2.4))*sqrt((f+.5)/12.)*px); a+=smoothstep(u_key.a*.5,u_key.a*.5+u_keyS*.4+.01,distance(chroma(t.rgb/max(t.a,1e-3)),chroma(u_key.rgb))); } m=min(m,smoothstep(.0,1.,a/14.)); }
    // pull the key colour out of the edges
    vec3 k=normalize(u_key.rgb+1e-3); float sp=max(0.,dot(normalize(c+1e-3),k)-.72)*(1.-smoothstep(u_key.a*.5,u_key.a*.5+.35,d));
    c=mix(c,vec3(luma(c)),clamp(sp*6.*u_keyX.y,0.,1.));
    al*=m;
  }
  if(u_cutOn){
    // The edge was worked out before (cutedge.ts): how much of the pixel is object, and the object's own colour there.
    vec2 e=(up-u_cutBox.xy)/u_cutBox.zw, in2=step(vec2(0),e)*step(e,vec2(1)); vec4 k=texture(u_cut,e)*vec4(1,1,1,in2.x*in2.y);
    c=mix(c,k.rgb,1.-smoothstep(.97,.998,k.a)); al*=k.a;
  }
  // Half a step of noise before the colour work grows with it, and so also hides the steps that were in the video itself.
  if(u_soft) c+=dith(gl_FragCoord.yx+37.)/255.*step(1./255.,c)*step(c,vec3(254./255.));
  if(u_adj){
    c*=exp2(u_a.x*1.6);
    c*=vec3(1.+u_a.w*.22,1.+u_a.w*.02,1.-u_a.w*.24);
    c*=vec3(1.+u_b.x*.1,1.-u_b.x*.12,1.+u_b.x*.1);
    float l=luma(c);
    c+=c*(u_b.y*.55)*smoothstep(.45,1.,l)*(u_b.y>0.?(1.-l*.6):1.);
    c+=(u_b.z>0.?(vec3(.3)+c)*.5:c)*u_b.z*.8*(1.-smoothstep(0.,.55,l));
    float ct=u_a.y>0.?1.+u_a.y*1.3:1.+u_a.y*.8, pk=(exp2(u_a.x*1.6)*(1.+max(0.,u_b.y)*.22)-.5)*ct+.5;
    c=(c-.5)*ct+.5;
    // Roll bright parts off gently so that white stays white and nothing below it clips.
    if(pk>1.01) c=mix(c,1.-.45*pow(max(1.-(c-.55)/(pk-.55),0.),vec3((pk-.55)/.45)),step(.55,c));
    if(u_ends) c=ends(c);
    l=luma(c);
    c=mix(vec3(l),c,max(0.,1.+u_a.z*(1.-u_c.w)-u_c.w));
    c+=u_sh*(1.-smoothstep(0.,.85,l))*1.2+u_hi*smoothstep(.12,.95,l)*1.2;
    c=c*(1.-u_b.w*.28)+u_b.w*.11;
    vec2 v=(u_vigCanvas?gl_FragCoord.xy/vec2(textureSize(u_tex,0)):uv)-.5;
    if(u_c.x!=0.) c*=1.-u_c.x*1.15*smoothstep(.28,.86,length(v)*1.15);
    if(u_c.z>0.) c+=(hash(floor(gl_FragCoord.xy*.7)+fract(u_time*7.13)*91.)-.5)*u_c.z*.3;
    c=clamp(c,0.,1.);
  }
#ifdef LOOK
  c=mix(c,texture(u_look,clamp(c,0.,1.)*(32./33.)+.5/33.).rgb,u_lookK);
#endif
#ifdef TABLE
  c=mix(c,texture(u_lut,clamp(c,0.,1.)*(32./33.)+.5/33.).rgb,u_lutK);
#endif
  if(u_edgeK>0.){ vec4 e=edges((uv-u_edge.xy)/u_edge.zw,u_edgeA,floor(u_edgeK)); c=mix(c,clamp(e.rgb,0.,1.),clamp(e.a,0.,1.)*min(1.,fract(u_edgeK)*2.5)); }
  if(u_soft) c=clamp(c+dith(gl_FragCoord.xy)/255.,0.,1.);
  if(u_mask>0){
    vec2 p=(uv-.5-u_mbox.xy)*vec2(u_asp,1.); p=p*rot(radians(u_mopt.x));
    vec2 b=u_mbox.zw*vec2(u_asp,1.)*.5; float d;
    if(u_mask==1) d=p.y; else if(u_mask==2) d=abs(p.y)-b.y;
    else if(u_mask==3) d=(length(p/b)-1.)*min(b.x,b.y);
    else if(u_mask==4){ float r=u_round*min(b.x,b.y); vec2 e=abs(p)-b+r; d=length(max(e,0.))+min(max(e.x,e.y),0.)-r; }
    else if(u_mask==5) d=sdHeart(p/(b*2.)*1.05)*min(b.x,b.y)*2.; else d=sdStar(p/b)*min(b.x,b.y);
    float f=max(u_slant>0.?max(.0004,fwidth(d)*.75):.0015,u_mopt.y*.5); float m=1.-smoothstep(-f,f,d);
    al*=mix(m,1.-m,u_mopt.z);
  }
  vec2 e0=smoothstep(u_reveal.xy-.02,u_reveal.xy+.001,uv), e1=1.-smoothstep(u_reveal.zw-.001,u_reveal.zw+.02,uv);
  al*=e0.x*e0.y*e1.x*e1.y;
#ifdef BACK
  c=over(texelFetch(u_back,ivec2(gl_FragCoord.xy),0).rgb,clamp(c,0.,1.));
#endif
  o=vec4(c,1.)*al*u_op; o.rgb+=u_lift*(1.-o.a);
}`;
export const layerSource = (table: boolean, back: boolean, look = false) => LAYER.replace('precision highp float;', `precision highp float;${table ? '\n#define TABLE' : ''}${look ? '\n#define LOOK' : ''}${back ? '\n#define BACK' : ''}`);

export const COPY = `#version 300 es
precision mediump float; in highp vec2 uv; out vec4 o; uniform sampler2D u_tex; uniform float u_dim;
void main(){ vec4 c=texture(u_tex,uv); o=vec4(c.rgb*u_dim,c.a); }`;

/** A picture through the shape of another one. */
export const THROUGH = `#version 300 es
precision mediump float; in highp vec2 uv; out vec4 o; uniform sampler2D u_tex,u_who;
void main(){ float a=texture(u_who,uv).a; o=vec4(texture(u_tex,uv).rgb*a,a); }`;

/** One detail of a picture, u_box: its corners. */
export const DETAIL = `#version 300 es
precision mediump float; in highp vec2 uv; out vec4 o; uniform sampler2D u_tex; uniform highp vec4 u_box; uniform float u_dim;
void main(){ o=vec4(texture(u_tex,mix(u_box.xy,u_box.zw,uv)).rgb,1.)*u_dim; }`;

/**
 * Makes a picture smaller, first in one direction and then in the other, so that every point of the original counts.
 * Reading a large picture at a few points only, as the graphics chip does by itself, breaks thin lines into dashes.
 * u_dir: which way. u_n: the original's points that way. u_k: how many of them come to one new point.
 * u_a: how far a new point looks around, in new points: 3 is sharpest, 2 costs a third less.
 */
export const SMALLER = `#version 300 es
precision highp float; in highp vec2 uv; out vec4 o; uniform highp sampler2D u_tex; uniform vec2 u_dir; uniform float u_n,u_k,u_a;
float w(float x){ x=abs(x); if(x<1e-4) return 1.; if(x>=u_a) return 0.; float a=3.14159265*x; return u_a*sin(a)*sin(a/u_a)/(a*a); }
void main(){
  float p=dot(uv,u_dir)*u_n, s=max(1.,u_k/6.), i0=ceil(p-.5-u_a*u_k), sum=0.; vec4 c=vec4(0.); vec2 q=uv*(1.-u_dir);
  for(int i=0;i<38;i++){ float x=i0+float(i)*s+.5, d=(x-p)/u_k; if(d>u_a) break; float k=w(d); vec4 t=texture(u_tex,q+u_dir*clamp(x,.5,u_n-.5)/u_n); c+=t*k; sum+=k; }
  c/=sum; o=vec4(clamp(c.rgb,0.,c.a>.995?1.:c.a),clamp(c.a,0.,1.));
}`;

/** The same for a hurried picture: the middle of up to 4 by 4 spots, each already the mean of four points. */
export const QUICKSMALL = `#version 300 es
precision highp float; in highp vec2 uv; out vec4 o; uniform highp sampler2D u_tex; uniform vec2 u_step,u_n;
void main(){ vec4 c=vec4(0.); for(int y=0;y<4;y++) for(int x=0;x<4;x++){ vec2 k=vec2(float(x),float(y)); if(k.x<u_n.x&&k.y<u_n.y) c+=texture(u_tex,uv+((k+.5)/u_n-.5)*u_step); } o=c/(u_n.x*u_n.y); }`;

export const GRAD = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform vec3 u_p,u_q;
${DITHER}
void main(){ o=vec4(mix(u_p,u_q,clamp(uv.y*.8+uv.x*.2,0.,1.))+dith(gl_FragCoord.xy)/255.,1.); }`;

/** Dual-filter blur: cheap wide blur by shrinking and growing the picture. */
export const DOWN = `#version 300 es
precision mediump float; in highp vec2 uv; out vec4 o; uniform sampler2D u_tex; uniform vec2 u_px;
void main(){ vec4 s=texture(u_tex,uv)*4.; s+=texture(u_tex,uv-u_px)+texture(u_tex,uv+u_px)+texture(u_tex,uv+vec2(u_px.x,-u_px.y))+texture(u_tex,uv-vec2(u_px.x,-u_px.y)); o=s/8.; }`;
export const UP = `#version 300 es
precision mediump float; in highp vec2 uv; out vec4 o; uniform sampler2D u_tex; uniform vec2 u_px;
void main(){ vec4 s=texture(u_tex,uv+vec2(-u_px.x*2.,0))+texture(u_tex,uv+vec2(u_px.x*2.,0))+texture(u_tex,uv+vec2(0,u_px.y*2.))+texture(u_tex,uv+vec2(0,-u_px.y*2.));
 s+=2.*(texture(u_tex,uv+vec2(-u_px.x,u_px.y))+texture(u_tex,uv+u_px)+texture(u_tex,uv+vec2(u_px.x,-u_px.y))+texture(u_tex,uv-u_px)); o=s/12.; }`;

// ---------- effects and transitions ----------
// Each one is a short GLSL body. A body becomes its own small program the first time it is needed
// (see fxSource and transSource), so a phone never compiles, or branches through, the ones it does not use.

/**
 * A power of something below zero is left open by the language: some chips, and Chrome and Edge on a PC, give no number at all, which then shows as white or
 * black points. Squares are so common in these bodies that every power goes through `pw`, which squares a 2 and takes anything else from zero up.
 */
export const safe = (code: string) => (/\bpow\(/.test(code) ? code.replace(/\bpow\(/g, 'pw(').replace(/precision \w+ float;/, (m) => `${m}\n${['float', 'vec2', 'vec3'].map((t) => `${t} pw(${t} a,${t} b){ return b==${t}(2.)?a*a:pow(max(a,${t}(0.)),b); }`).join('\n')}\n`) : code);

/** Helper functions, added to a program only when its body mentions them. Later ones may use earlier ones. */
const LIB: [string, string][] = [
  ['hash', 'float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }'],
  ['noise', 'float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }'],
  ['fbm', 'float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<4;i++){ s+=a*noise(p); p*=2.03; a*=.5; } return s; }'],
  ['rot', 'mat2 rot(float a){ float c=cos(a),s=sin(a); return mat2(c,s,-s,c); }'],
  ['mir', 'vec2 mir(vec2 u){ return abs(mod(u+1.,2.)-1.); }'],
  ['hue', 'vec3 hue(float h){ return clamp(abs(mod(h*6.+vec3(0,4,2),6.)-3.)-1.,0.,1.); }'],
  ['luma', 'float luma(vec3 c){ return dot(c,vec3(.2126,.7152,.0722)); }'],
  ['vor', 'vec4 vor(vec2 x){ vec2 n=floor(x),f=x-n; float d=9.,e=9.; vec2 g=n; for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){ vec2 o=vec2(i,j); vec2 r=o+vec2(hash(n+o),hash(n+o+17.3))-f; float q=dot(r,r); if(q<d){ e=d; d=q; g=n+o; } else if(q<e) e=q; } return vec4(g,sqrt(d),sqrt(e)); }'],
  ['heart', 'float heart(vec2 p){ p.x=abs(p.x); p.y=-p.y+.5; if(p.y+p.x>1.) return length(p-vec2(.25,.75))-.35355; float m=.5*max(p.x+p.y,0.); vec2 a=p-vec2(0,1),b=p-m; return sqrt(min(dot(a,a),dot(b,b)))*sign(p.x-p.y); }'],
  ['bayer', 'float bayer(vec2 p){ p=floor(mod(p,4.)); vec2 a=mod(p,2.),b=floor(p*.5); float x=mod(a.x*2.+a.y*3.,4.),y=mod(b.x*2.+b.y*3.,4.); return (x*4.+y+.5)/16.; }'],
  ...LAYOUT_LIB,
];
const libFor = (body: string) => {
  const need = new Set<string>();
  const scan = (s: string) => { for (const [n, code] of LIB) if (!need.has(n) && new RegExp(`\\b${n}\\(`).test(s)) { need.add(n); scan(code); } };
  scan(body);
  return LIB.filter(([n]) => need.has(n)).map(([, c]) => c).join('\n');
};

/** Effect bodies. u_sz: the Size setting, 1 when untouched. In: p position, c = p - .5, asp, t seconds, k amount 0..1, s the picture. Out: s, premultiplied. B() is a blurred copy. */
export const FX: Record<string, string> = {
  // Lens
  crisp: 'float l=luma(s.rgb),d=l-luma(B(p).rgb); s.rgb*=1.+d*k*2.4*smoothstep(0.,.18,l)*smoothstep(1.05,.75,l)/max(l,.15); s.rgb=clamp(mix(vec3(luma(s.rgb)),s.rgb,1.+k*.16),0.,s.a);',
  smoothskin: 'float d=s.r-s.b,h=(s.g-s.b)/max(d,.02),m=smoothstep(.04,.16,h)*smoothstep(.85,.66,h)*smoothstep(.03,.09,d)*smoothstep(.8,.64,d/max(s.r,.02)); if(m>.01){ vec3 a=s.rgb; float w=1.; for(int i=0;i<16;i++){ float f=float(i); vec3 z=T(p+vec2(cos(f*2.4),sin(f*2.4))*sqrt((f+.5)/16.)*.013*u_sz/vec2(asp,1.)).rgb,e=z-s.rgb; float g=exp(-dot(e,e)*90.); a+=z*g; w+=g; } s.rgb=mix(s.rgb,a/w,m*min(1.,k*1.15)*.92); }',
  anamorphic: 'vec3 a=vec3(0); float j=hash(p*u_res); for(int i=0;i<14;i++){ float f=(float(i)+j)/7.-1.; a+=max(B(p+vec2(f*.34*u_sz,0)).rgb-.62,0.)*(1.-abs(f)); } a*=k*.62; s.rgb=1.-(1.-s.rgb)*(1.-min(luma(a)*vec3(.35,.7,1.6)+a*.25,vec3(1))*s.a);',
  blur: 's=mix(s,B(p),min(1.,k*6.));',
  glow: 'vec4 b=B(p); vec3 h=max(b.rgb-.28,0.)*1.7; s.rgb=1.-(1.-s.rgb)*(1.-clamp(h*k*1.3,0.,1.)); s.rgb=min(s.rgb,vec3(1)); s.a=max(s.a,luma(h)*k*b.a);',
  tiltshift: 's=mix(s,B(p),smoothstep(.09,.3,abs(c.y+.10)/u_sz)*min(1.,k*3.)); s.rgb=clamp(mix(vec3(luma(s.rgb)),s.rgb,1.+.35*k),0.,s.a);',
  focusring: 's=mix(s,B(p),smoothstep(.16,.42,length((c+vec2(0,.12))*vec2(asp,1.)/max(asp,.6)/u_sz))*min(1.,k*3.));',
  zoomblur: 'vec4 a=vec4(0); float j=hash(p*u_res); for(int i=0;i<12;i++) a+=T(vec2(.5,.39)+(c+vec2(0,.11))*(1.-k*.38*(float(i)+j)/12.)); s=a/12.;',
  spinblur: 'vec4 a=vec4(0); float j=hash(p*u_res); vec2 q=(c+vec2(0,.11))*vec2(asp,1.); for(int i=0;i<12;i++) a+=T(mir(vec2(.5,.39)+q*rot(k*.42*((float(i)+j)/12.-.5))/vec2(asp,1.))); s=a/12.;',
  streak: 'vec4 a=vec4(0); float j=hash(p*u_res), w=k*.3*smoothstep(.02,.5,abs(c.y)+abs(c.x)*.6); for(int i=0;i<12;i++) a+=T(mir(p+(u_opt<.5?vec2(1,0):u_opt<1.5?vec2(0,1):vec2(.7,-.7))*w*((float(i)+j)/12.-.5))); s=a/12.;',
  bokeh: 'vec4 a=vec4(0); float w=0.,j=hash(p*u_res)*.9; for(int i=0;i<20;i++){ float f=float(i),r=sqrt((f+.5)/20.)*k*.04; vec4 z=T(p+vec2(cos(f*2.4+j),sin(f*2.4+j))*r/vec2(asp,1.)); float g=.12+pow(luma(z.rgb),5.)*5.; a+=z*g; w+=g; } s=mix(s,a/w,min(1.,k*5.));',
  fisheye: 'vec2 q=c*vec2(asp,1.); float r=length(q); s=T(mir(.5+c*(1.+k*1.6*r*r-k*.42)));',
  fringe: 'vec2 d=c*(.16+dot(c,c))*k*.17; vec3 z=vec3(0),w=vec3(0); for(int i=0;i<6;i++){ float f=float(i)/5.; vec3 m=clamp(vec3(1.5-3.*f,1.25-abs(f-.5)*3.,3.*f-1.5),0.,1.); z+=T(mir(p+d*(1.-2.*f))).rgb*m; w+=m; } s.rgb=min(z/w,vec3(s.a));',
  double: 'vec2 d=vec2(sin(t*1.7),cos(t*1.1)*.5)*.045*k; s=(T(mir(p+d))+T(mir(p-d)))*.5;',
  loupe: 'vec2 o=vec2(sin(t*.8)*.20,-.13+cos(t*.6)*.10)*min(1.,k*2.); vec2 q=(c-o)*vec2(asp,1.); float r=length(q),R=.12+.12*k*min(1.,asp*1.4)*u_sz; float m=smoothstep(R,R-.004,r); vec4 z=T(p-(c-o)*k*.75*(1.-.3*r*r/(R*R))); s=mix(s,z,m); s.rgb+=s.a*k*(.5*smoothstep(.006,.0,abs(r-R))-.12*smoothstep(.03,0.,abs(r-R-.012)));',

  // Glitch
  letters: 'highp float n=mix(74.,34.,k)/u_sz; vec2 g=vec2(n*asp*1.35,n),i=floor(p*g),f=fract(p*g); vec4 z=T((i+.5)/g); float l=clamp(pow(luma(z.rgb),.8)*1.1,0.,1.); highp int m=int(l*7.99); highp uint b=m<1?0u:m<2?4194304u:m<3?131200u:m<4?14336u:m<5?145536u:m<6?18157905u:m<7?11512810u:15128494u; ivec2 x=ivec2(floor((f-.08)/.84*5.)); float on=x.x<0||x.y<0||x.x>4||x.y>4?0.:float((b>>uint(x.y*5+x.x))&1u); vec3 a=mix(z.rgb*.1+vec3(.01,.015,.02),mix(z.rgb*1.25+.12,vec3(1),.1),on); a=mix(a,mix(u_c1,u_c2,on),u_two); s.rgb=mix(s.rgb,min(a,vec3(1))*s.a,min(1.,k*3.));',
  splitshake: 'float e=exp(-fract(t*2.)*6.); vec2 g=(vec2(.004,.0015)+vec2(.022,.008)*e)*k,v=.5+c*(1.-.07*k*e)+vec2(sin(t*53.),cos(t*41.))*.02*k*e; vec4 a=T(mir(v+g)),z=T(mir(v)),b=T(mir(v-g)); s=vec4(a.r,z.g,b.b,max(z.a,max(a.a,b.a)));',
  split: 'float d=k*.03*(.7+.3*sin(t*5.)); vec4 a=T(p+vec2(d,0)),b=T(p-vec2(d,0)); s=vec4(a.r,s.g,b.b,max(s.a,max(a.a,b.a)));',
  glitch: 'float b=floor(t*14.),row=floor(p.y*(12.+20.*hash(vec2(b,2.)))); float on=step(1.-k*.55,hash(vec2(row,b))); float d=(hash(vec2(row,b+7.))-.5)*.28*k*on,e=.012*k+abs(d)*.25; vec4 z=T(p+vec2(d,0)); s=vec4(T(p+vec2(d+e,0)).r,z.g,T(p+vec2(d-e,0)).b,z.a); s.rgb+=s.a*on*.12*k*(hash(p*u_res+b)-.5);',
  pixel: 'float n=mix(160.,14.,sqrt(k))/u_sz; vec2 g=vec2(n*asp,n); s=mix(s,T((floor(p*g)+.5)/g),min(1.,k*12.));',
  datamosh: 'float b=floor(t*7.); vec2 g=floor(p*vec2(8.*asp,8.)); float on=step(1.-k*.5,hash(g+b)); s=T(mir(p+(vec2(hash(g+b+3.),hash(g+b+5.))-.5)*.3*k*on));',
  tear: 'float b=floor(t*9.); float y=hash(vec2(b,1.)),h=.03+.12*hash(vec2(b,2.)),i=step(abs(p.y-y),h)*step(.3,hash(vec2(b,3.))); float y2=hash(vec2(b,6.)),i2=step(abs(p.y-y2),.02); p.x+=(i*(hash(vec2(b,4.))-.5)+i2*(hash(vec2(b,8.))-.5))*.5*k; s=T(mir(p)); s.rgb=mix(s.rgb,s.gbr,i*step(.55,hash(vec2(b,5.)))*k);',
  static: 'float b=floor(t*20.); float n=hash(floor(p*u_res*.45)+b*1.7); float band=smoothstep(.25,.75,noise(vec2(p.y*5.-t*2.2,b*.23))); float g=k*(.42+.75*band*step(.45,hash(vec2(b,9.)))); p.x+=(hash(vec2(floor(p.y*90.),b))-.5)*.05*g; s=T(p); s.rgb=mix(s.rgb,vec3(n)*s.a,g*.8);',
  bits: 'float n=mix(260.,84.,k)/u_sz; vec2 g=vec2(n*asp,n),i=floor(p*g); s=mix(s,T((i+.5)/g),min(1.,k*8.)); float q=mix(16.,3.,sqrt(k)); s.rgb=mix(s.rgb,floor(s.rgb*q+bayer(i)*s.a)/q,min(1.,k*4.)); s.rgb=min(s.rgb,vec3(s.a));',
  drip: 'float x=floor(p.x*70.*asp)/(70.*asp); float y=1.02-k*(.35+.5*noise(vec2(x*7.,floor(t*5.)*.37)))*(.75+.25*sin(t*1.3)); if(p.y>y) s=T(vec2(p.x,y-.01))*(1.-.35*(p.y-y));',
  crt: 'vec2 q=c*(1.+k*.42*c.yx*c.yx)*(1.+.02*k)+.5; float in_=smoothstep(0.,.006,q.x)*smoothstep(0.,.006,q.y)*smoothstep(0.,.006,1.-q.x)*smoothstep(0.,.006,1.-q.y); s=T(q); vec3 z=s.rgb*(1.-.35*k*(.5+.5*cos(q.y*min(300.,u_res.y/3.5)*6.283))); float m=mod(floor(p.x*min(asp*420.,u_res.x/3.)),3.); z*=mix(vec3(1),vec3(m<.5?1.35:.82,m>.5&&m<1.5?1.35:.82,m>1.5?1.35:.82),k*.7); z*=1.+k*.25; z*=mix(1.,in_*(1.-.9*dot(c,c)),k); s.rgb=min(z,vec3(s.a));',
  code: 'vec2 g=vec2(34.*asp,34.)/u_sz,q=p*g,i=floor(q),f=fract(q); float sp=3.+7.*hash(vec2(i.x,3.)),y=i.y-t*sp+hash(vec2(i.x,7.))*40.,L=10.+9.*hash(vec2(i.x,5.)),tr=pow(fract(y/L),2.); vec2 e=floor(f*vec2(6.,7.)); float on=step(.42,hash(e+i*3.1+floor(t*3.+hash(i)*9.)))*step(.5,e.x)*step(e.x,4.5)*step(.5,e.y)*step(e.y,5.5),l=luma(T((i+.5)/g).rgb); l=smoothstep(.06,.85,l); vec3 z=vec3(.0,.055,.025)+luma(s.rgb)*vec3(.02,.24,.09); z+=on*(vec3(.12,1.,.42)*(l*1.05+.1)*(.45+.75*tr)+vec3(.7,.9,.75)*smoothstep(.9,1.,fract(y/L))*.9); s.rgb=mix(s.rgb,clamp(z,0.,1.)*s.a,min(1.,k*1.6));',
  hologram: 'float b=floor(t*12.); p.x+=(step(.9,hash(vec2(floor(p.y*24.),b)))*(hash(vec2(b,p.y*3.))-.5)*.09)*k; vec2 e=vec2(.007*k,0.),n=vec2(.003/asp,.003); vec4 a=T(mir(p+e)),d=T(mir(p-e)); float l=luma(T(mir(p)).rgb),g=length(vec2(luma(T(p+vec2(n.x,0)).rgb)-luma(T(p-vec2(n.x,0)).rgb),luma(T(p+vec2(0,n.y)).rgb)-luma(T(p-vec2(0,n.y)).rgb))); l=pow(l,.75); vec3 z=l*vec3(.12,.72,1.05)+vec3(d.r*.18,0.,a.b*.3)+vec3(.45,.95,1.)*smoothstep(.05,.35,g)*.75; z*=.72+.28*sin(p.y*min(u_res.y*1.4,520.)+t*9.); z+=vec3(.12,.5,.65)*smoothstep(.07,0.,abs(fract(p.y-t*.22)-.5))*.6+vec3(0.,.035,.07); z*=.92+.08*sin(t*31.); s.rgb=mix(s.rgb,clamp(z,0.,1.)*s.a,min(1.,k*1.5));',

  // Retro
  digicam: 'float f=floor(t*12.); vec2 e=1.3/u_res; vec3 n=(T(p+vec2(e.x,0)).rgb+T(p-vec2(e.x,0)).rgb+T(p+vec2(0,e.y)).rgb+T(p-vec2(0,e.y)).rgb)*.25,z=s.rgb+(s.rgb-n)*1.3; z*=1.32-1.15*dot(c,c); z=mix(z,z*z*(3.-2.*min(z,vec3(1))),.45); z=mix(vec3(luma(z)),z,1.08)*vec3(.97,1.,1.07)+vec3(.02,.025,.045)*s.a; vec2 q=floor(p*u_res*.5)+f*3.1; z+=(vec3(hash(q),hash(q+7.),hash(q+13.))-.5)*.1*s.a*(1.-.6*luma(z)); s.rgb=mix(s.rgb,clamp(z,0.,s.a),min(1.,k*1.4));',
  viewfinder: 'vec2 h=vec2(asp,1.)/min(asp,1.)*.5,q=c*h*2.,a=abs(q),n=h-vec2(.055); float w=max(.0022,1.2/min(u_res.x,u_res.y)); vec2 d=abs(a-n); float m=max(step(d.y,w)*step(a.x,n.x+w)*step(n.x-.1,a.x),step(d.x,w)*step(a.y,n.y+w)*step(n.y-.1,a.y)); m=max(m,max(step(a.x,w)*step(a.y,.032),step(a.y,w)*step(a.x,.032))); m=max(m,.22*max(step(abs(a.x-h.x/3.),w*.6),step(abs(a.y-h.y/3.),w*.6))); vec2 b=abs(q-vec2(n.x-.065,.045-n.y)); m=max(m,max(step(b.x,.03)*step(b.y,.015)*(1.-step(b.x,.03-w*1.5)*step(b.y,.015-w*1.5)),step(b.x,.021)*step(b.y,.008))); float r=smoothstep(.0135,.0115,length(q-vec2(.045-n.x,.045-n.y)))*step(fract(t*.8),.6); float K=min(1.,k*1.6); s.rgb=mix(s.rgb,vec3(s.a),m*.92*K); s.rgb=mix(s.rgb,vec3(1.,.16,.14)*s.a,r*K);',
  printframe: 'vec2 h=vec2(asp,1.)/min(asp,1.)*.5,q=c*h*2.; float b=.052*u_sz*min(1.,k*1.6); vec2 n=vec2(h.x-b,h.y-b*2.2),v=(q+vec2(0,b*1.2))/n*.5; float w=n.x/n.y; vec2 g=w>asp?vec2(1.,asp/w):vec2(w/asp,1.),d=(.5-abs(v))*n*2.; s=T(.5+v*g); float e=min(d.x,d.y); s.rgb*=.8+.2*smoothstep(0.,.012,e); s=mix(vec4(vec3(.972,.966,.95)*(.975+.025*noise(p*u_res*.5)),1.),s,smoothstep(-.001,.001,e));',
  torn: 'vec2 g=vec2(asp,1.)/min(asp,1.),e=(.5-abs(c))*g; float n=(fbm(p*g*13.)-.47)*.07+(noise(p*g*85.)-.5)*.007,d=min(e.x,e.y)-k*.11*u_sz-n*min(1.,k*4.); s.rgb*=1.-.45*smoothstep(.03,0.,d); vec3 a=vec3(.955,.94,.905)*(.95+.05*noise(p*u_res*.35)); a=mix(a,vec3(1),smoothstep(-.013,-.003,d)*.8); s=mix(s,vec4(a,1.),smoothstep(.0012,-.0012,d)*min(1.,k*20.));',
  oldfilm: 'float f=floor(t*16.); p+=vec2(hash(vec2(f,1.))-.5,hash(vec2(f,2.))-.5)*.008*k; s=T(p); float l=luma(s.rgb); vec3 z=mix(s.rgb,vec3(l*1.08,l*.94,l*.72)+.03*s.a,k); z*=1.-k*.1+.16*k*hash(vec2(f,3.)); float sx=hash(vec2(f,4.)); z+=s.a*k*.35*smoothstep(.0016,0.,abs(p.x-sx))*step(.4,hash(vec2(f,5.))); z-=k*.6*s.a*step(.985,noise(p*vec2(asp,1)*46.+f*13.)); z+=(hash(p*u_res+f)-.5)*.16*k*s.a; z=mix(z,z*z*(3.-2.*min(z,vec3(1))),.5*k); z*=1.-k*1.7*dot(c,c); float hx=hash(vec2(f,7.)),hy=hash(vec2(f,8.)); vec2 hv=(p-vec2(hx,hy))*vec2(asp,1.); z-=k*.7*s.a*smoothstep(.0022,.0006,abs(length(hv-vec2(.03,0.))-.045))*step(hv.x,.02)*step(.55,hash(vec2(f,9.))); s.rgb=max(z,0.);',
  super8: 'float f=floor(t*18.); p+=vec2(noise(vec2(f*.7,1.))-.5,(noise(vec2(f*.7,9.))-.5)*1.6)*.012*k; s=T(p); float l=luma(s.rgb); vec3 z=mix(vec3(l),s.rgb,1.15)*vec3(1.1,1.,.82)+vec3(.045,.025,.01)*s.a; z=mix(z,vec3(l*1.1,l,l*.8),.15); z+=(hash(floor(p*u_res*.6)+f)-.5)*.13*s.a; vec2 b=abs(c)-vec2(.5)+.075/vec2(max(asp,1.),1.); float d=length(max(b*vec2(asp,1.)/min(asp,1.),0.)); z*=smoothstep(.09,.05,d)*(.95+.09*hash(vec2(f,3.))); s.rgb=mix(s.rgb,clamp(z,0.,1.),min(1.,k*1.3));',
  grain: 'float f=floor(t*24.); float n=hash(floor(p*u_res*.72/u_sz)+f*3.7)+hash(floor(p*u_res*.45/u_sz)+f*1.9)-1.; float l=luma(s.rgb); s.rgb=clamp(s.rgb+n*k*.3*s.a*(1.-.75*l)*smoothstep(-.1,.25,l),0.,1.); s.rgb*=1.-k*.35*dot(c,c);',
  halftone: 'float n=mix(150.,46.,k)/u_sz; vec2 g=vec2(n*asp,n); mat2 m=rot(.5); vec2 q=p*g*m,f=fract(q)-.5; vec4 z=T(clamp((floor(q)+.5)*transpose(m)/g,0.,1.)); float l=luma(z.rgb),d=smoothstep(.05,-.05,length(f)-sqrt(1.-l)*.62); s.rgb=mix(s.rgb,mix(mix(vec3(.97,.95,.9),u_c2,u_two),mix(z.rgb*.35,u_c1,u_two),d)*s.a,min(1.,k*1.6));',
  news: 'float n=mix(170.,78.,k)/u_sz; vec2 q=p*vec2(n*asp,n)*rot(.78); float l=luma(s.rgb),v=.5+.5*sin(q.y*6.283); float d=smoothstep(-.12,.12,l*1.15-v*.95+.02); float pap=.93+.05*noise(p*u_res*.25); s.rgb=mix(s.rgb,mix(vec3(.1,.1,.12),vec3(1.,.97,.9)*pap,d)*s.a,min(1.,k*1.6));',
  riso: 'vec2 g=vec2(120.*asp,120.)/u_sz; vec2 d=vec2(.005,.003)*k; float a=luma(T(p+d).rgb),b=luma(T(p-d).rgb); vec2 q1=p*g*rot(.35),q2=p*g*rot(1.2); float x=smoothstep(-.12,.12,length(fract(q1)-.5)-sqrt(max(0.,1.-a*1.05))*.68),y=smoothstep(-.12,.12,length(fract(q2)-.5)-sqrt(max(0.,.78-b))*.7); vec3 z=vec3(.98,.95,.9)*mix(vec3(1.,.33,.45),vec3(1),x)*mix(vec3(.1,.35,.68),vec3(1),y); s.rgb=mix(s.rgb,z*s.a,min(1.,k*1.6));',
  pocket: 'float n=mix(220.,110.,k)/u_sz; vec2 g=vec2(n*asp,n),i=floor(p*g); vec4 z=T((i+.5)/g); float l=pow(luma(z.rgb),.8)*1.05; l=floor(l*3.+bayer(i))/3.; vec3 a=l<.17?vec3(.06,.2,.12):l<.5?vec3(.2,.38,.2):l<.84?vec3(.55,.68,.22):vec3(.78,.86,.42); vec2 f=fract(p*g); a*=.94+.06*step(.12,f.x)*step(.12,f.y); s.rgb=mix(s.rgb,a*s.a,min(1.,k*2.));',
  poster: 'float n=mix(12.,3.,k); vec3 z=s.a>0.?s.rgb/s.a:vec3(0); s.rgb=mix(s.rgb,floor(z*n+.5)/n*s.a,min(1.,k*5.));',
  scan: 'float n=min(u_res.y/3.,mix(240.,56.,k)),l=.5+.5*cos(p.y*6.283*n); s.rgb*=1.-min(1.,k*1.2)*.62*l; s.rgb*=(1.+k*.42)*mix(vec3(1),vec3(.92,1.05,1.),k); s.rgb+=s.a*k*vec3(.05,.09,.08)*smoothstep(.16,0.,abs(fract(p.y-t*.23)-.5)); s.rgb=min(s.rgb,vec3(s.a));',
  filmburn: 'float n=fbm(p*vec2(2.2*asp,1.8)+vec2(t*.5,-t*.35)),e=max(abs(c.x)*1.9,abs(c.y)*1.6)+(n-.42)*1.1; float pulse=.85+.35*sin(t*1.9)*sin(t*.7+1.); float m=smoothstep(1.02-.5*k*pulse,1.5-.5*k*pulse,e); float hot=smoothstep(.86-.5*k*pulse,1.15-.5*k*pulse,e); s.rgb=min(s.rgb+s.a*min(1.,k*2.)*(vec3(1.,.28,.05)*hot*.9+vec3(.5,.65,.5)*m),vec3(1));',
  blackout: 's.rgb*=1.-k;',
  riser: 's.rgb*=smoothstep(k-.002,k+.002,(1.-p.y)*1.004-.002);',
  bars: 'float h=.17*k; float m=smoothstep(h-.0015,h+.0015,p.y)*smoothstep(h-.0015,h+.0015,1.-p.y); s.rgb*=m;',

  // Motion
  negflash: 's.rgb=mix(s.rgb,s.a-s.rgb,step(fract(t*2.),.16)*min(1.,k*1.5));',
  flicker: 'float f=floor(t*11.); s.rgb*=1.-min(1.,k*1.15)*step(.5,hash(vec2(f,3.)))*(.35+.6*hash(vec2(f,9.)));',
  eyelids: 'float q=fract(t*.33),o=smoothstep(0.,.13,q)*(1.-.8*exp(-pow((q-.2)*30.,2.)))*(1.-smoothstep(.965,1.,q)),h=.66*o*(1.-1.25*c.x*c.x); s=mix(s,B(p),(1.-o)*min(1.,k*2.)); s.rgb*=mix(1.,smoothstep(h,h-.03-.22*o,abs(c.y)),min(1.,k*1.7));',
  focuslines: 'vec2 q=(c+vec2(0,.07))*vec2(asp,1.)/max(1.,asp*.75); float a=(atan(q.y,q.x)/6.28318+.5)*110.,r=length(q),b=floor(t*9.),h=hash(vec2(floor(a),b)),x=(.26+.2*h)*u_sz,w=clamp((r-x)*2.6,0.,1.)*step(.4,hash(vec2(floor(a)+3.,b+5.))); s.rgb=mix(s.rgb,vec3(s.a),smoothstep(w,w-.25,abs(fract(a)-.5)*2.)*step(x,r)*min(1.,k*1.5));',
  shake: 'float a=k*.028; vec2 d=vec2(sin(t*37.)+sin(t*23.+1.),cos(t*31.)+sin(t*19.+2.))*.5*a; s=T(mir(.5+(c*rot(sin(t*27.)*k*.03))*(1.-a*2.)+d));',
  handheld: 'vec2 d=vec2(noise(vec2(t*1.1,2.))-.5,noise(vec2(t*.9,7.))-.5)*.05*k; float a=(noise(vec2(t*.7,4.))-.5)*.07*k; vec2 q=c*vec2(asp,1.)*rot(a)/vec2(asp,1.); s=T(mir(.5+q*(1.-k*.085)+d));',
  quake: 'float q=fract(t*1.25),e=exp(-q*5.); vec2 d=vec2(sin(t*71.),cos(t*59.))*.07*k*e; float r=sin(t*47.)*.07*k*e; vec2 v=c*vec2(asp,1.)*rot(r)/vec2(asp,1.)*(1.-k*.2*e)+.5+d,g=vec2(.026*k*e,0); vec4 z=T(mir(v)); s=vec4(T(mir(v+g)).r,z.g,T(mir(v-g)).b,z.a);',
  pulsezoom: 'float q=fract(t*2.); s=T(.5+c*(1.-k*.16*exp(-q*5.)));',
  vertigo: 'float z=sin(t*1.6); vec2 q=c*vec2(asp,1.); float r=length(q); s=T(mir(.5+c*(1.-k*.34*(.5+.5*z)+k*1.25*z*(r*r-.1))));',
  strobe: 'float f=step(.5,fract(t*7.)); s.rgb=mix(s.rgb,vec3(s.a),f*k*.85);',
  beatflash: 'float f=exp(-fract(t*2.)*7.); s.rgb=min(s.rgb*(1.+f*k*1.2)+s.a*f*k*.5,vec3(s.a));',
  wave: 's=T(mir(p+vec2(sin(p.y*22./u_sz+t*4.),cos(p.x*18./u_sz+t*3.))*.012*k));',
  jelly: 'float w=sin(t*5.); vec2 d=vec2(sin(p.y*6.5+t*5.)*.055,sin(p.x*5.+t*4.3)*.035)*k; s=T(mir(.5+c*(1.+vec2(w,-w)*.075*k)*(1.-.1*k)+d));',
  swirl: 'vec2 q=c*vec2(asp,1.); float r=length(q); q=q*rot(k*4.*sin(t*.9)*exp(-r*3.2)); s=T(mir(.5+q/vec2(asp,1.)));',
  slip: 'float q=fract(t*.8); float y=k*.42*pow(1.-q,7.); float v=p.y+y; float g=smoothstep(.02,.012,abs(v-1.))*step(.001,y); s=T(vec2(p.x,fract(min(v,1.9999)))); s.rgb*=1.-g;',

  // Split
  mirror: 's=mix(s,T(u_opt<.5?vec2(.5-abs(c.x),p.y):u_opt<1.5?vec2(.5+abs(c.x),p.y):u_opt<2.5?vec2(p.x,.5-abs(c.y)):vec2(p.x,.5+abs(c.y))),smoothstep(0.,.1,k));',
  water: 'float h=.62-.12*k; if(p.y>h){ float d=(p.y-h)/(1.-h); vec2 q=vec2(p.x+sin(p.y*90./(.4+d)+t*3.)*.012*(.3+d),h-(p.y-h)*h/(1.-h)*.9+sin(p.y*60./(.4+d)-t*2.4)*.006); vec4 z=T(mir(q)); z.rgb*=mix(vec3(.82,.92,.98),vec3(.45,.6,.72),d); s=mix(s,z,smoothstep(0.,.12,k)); s.rgb+=s.a*.25*smoothstep(.004,0.,p.y-h)*min(1.,k*8.); }',
  quadmirror: 's=mix(s,T(.5-abs(c)),smoothstep(0.,.1,k));',
  tiles: 'float n=k>.66?4.:k>.33?3.:2.; s=T(fract(p*n));',
  wall: 'float n=k>.5?3.:2.; vec2 g=p*vec2(n),i=floor(g),f=fract(g); float o=mod(i.x+i.y,2.); f=(f-.5)*1.06+.5; float m=step(0.,f.x)*step(f.x,1.)*step(0.,f.y)*step(f.y,1.); vec4 z=T(clamp(o>.5?vec2(1.-f.x,f.y):f,0.,1.)); float l=luma(z.rgb); float w=hash(i+floor(t*1.5)); vec3 a=w>.72?l*vec3(1.25,.55,.45):w>.5?l*vec3(.5,.85,1.25):z.rgb; s=vec4(min(a,vec3(z.a)),z.a); s.rgb*=m;',
  tri: 'vec4 o=s; if(u_opt<.5){ float i=floor(p.y*3.); s=T(mir(vec2(p.x+(i-1.)*.1*k*sin(t*2.),(fract(p.y*3.)+(asp<1.?.28:.55))/3.))); } else { float i=floor(p.x*3.); s=T(mir(vec2((fract(p.x*3.)+1.)/3.,p.y+(i-1.)*.1*k*sin(t*2.)))); } s=mix(o,s,smoothstep(0.,.1,k));',
  duo: 'vec2 q=vec2(fract(p.x*2.)*.5+.25,p.y); vec4 z=T(q); float l=luma(z.rgb); vec3 a=p.x<.5?mix(vec3(.12,.02,.25),vec3(1.,.5,.42),l):mix(vec3(.01,.12,.25),vec3(.5,.95,.85),l); s=vec4(mix(z.rgb,a*z.a,k),z.a); s.rgb*=smoothstep(.0,.003,abs(c.x));',
  kaleido: 'vec2 q=c*vec2(asp,1.); float a=atan(q.y,q.x)+t*.25,r=length(q),n=floor(3.+k*7.),w=6.28318/n; a=abs(mod(a,w)-w*.5); s=T(mir(.5+vec2(cos(a),sin(a))*r*.9/vec2(asp,1.)));',
  nested: 'float z=1.+k*.55; vec4 a=s; for(int i=1;i<5;i++){ vec2 q=c*rot(sin(t*.8)*.05*k*float(i))*pow(z,float(i)*1.15)+.5; vec2 e=smoothstep(vec2(0),vec2(.004),q)*smoothstep(vec2(0),vec2(.004),1.-q); float m=e.x*e.y; a=mix(a,T(clamp(q,0.,1.)),m); } s=a;',
  shards: 'vec4 v=vor(p*vec2(asp,1.)*5./u_sz); vec2 h=vec2(hash(v.xy),hash(v.xy+9.))-.5; float w=.6+.4*sin(t*1.5+hash(v.xy+4.)*6.); s=T(mir(p+h*.22*k*w)); s.rgb*=1.+h.x*.5*k; s.rgb+=s.a*k*.25*smoothstep(.05,0.,v.w-v.z); s.rgb=min(s.rgb,vec3(s.a));',

  // Light
  undersea: 's=T(mir(p+vec2(sin(p.y*13.+t*1.5),cos(p.x*10.+t*1.2))*.008*k)); vec2 q=p*vec2(asp,1.)*6./u_sz; for(int i=1;i<4;i++){ float f=float(i); q+=vec2(sin(q.y*1.25+t*.8+f*2.),cos(q.x*1.35-t*.7+f))*.7; } float a=pow(1.-abs(sin(q.x+q.y*.4)),5.)+pow(1.-abs(sin(q.y*1.1-q.x*.3)),5.); vec3 z=mix(vec3(luma(s.rgb)),s.rgb,.75)*vec3(.42,.92,1.05)*(1.08-.35*p.y)+vec3(0.,.055,.09)*s.a; s.rgb=min(mix(s.rgb,z,min(1.,k*1.25))+s.a*a*k*.3*vec3(.55,1.,.95)*(1.15-p.y),vec3(1));',
  spotlight: 'vec2 o=vec2(sin(t*.9)*.17,-.11+sin(t*1.3+1.)*.08); float r=length((c-o)*vec2(asp,1.)/min(asp,1.)),R=.27*u_sz,m=smoothstep(R*1.12,R*.86,r); s.rgb=min(s.rgb*mix(1.-.86*min(1.,k*1.4),1.+.18*k,m)+s.a*m*k*vec3(.05,.045,.03),vec3(s.a));',
  disco: 'float h=t*1.7,x=cos(h),y=sin(h); vec3 z=s.rgb*x+cross(vec3(.57735),s.rgb)*y+dot(vec3(.33333),s.rgb)*(1.-x); s.rgb=mix(s.rgb,clamp(z,0.,s.a),min(1.,k*1.3));',
  rays: 'vec2 o=vec2(.5+.25*sin(t*.3),-.12); vec3 a=vec3(0); float j=.35+.3*hash(p*u_res); vec2 d=(o-p)/7.; for(int i=0;i<7;i++){ vec3 z=B(clamp(p+d*(float(i)+j)*.8,0.,1.)).rgb; a+=max(z-.35,0.)*(1.43-float(i)*.14); } float g=.55+.45*noise(vec2(atan(p.x-o.x,p.y-o.y)*14.,t*.4)); s.rgb=1.-(1.-s.rgb)*(1.-min(vec3(1),a*.34*k*g*vec3(1.,.9,.7)+k*g*.16*vec3(1.,.85,.6)*smoothstep(1.1,0.,p.y))*s.a);',
  sparkle: 'vec3 z=vec3(0); for(int i=0;i<3;i++){ float g=3.4+float(i)*2.6; vec2 q=p*vec2(asp,1.)*g/u_sz; vec2 id=floor(q),f=fract(q)-.5; float h=hash(id+float(i)*17.); f-=(vec2(hash(id+3.),hash(id+9.))-.5)*.6; float tw=pow(max(0.,sin(t*2.5+h*40.)),4.)*step(.4,h); float a=max(0.,.025/(abs(f.x)+.014)-.13)*max(0.,.3-abs(f.y)*1.4)+max(0.,.025/(abs(f.y)+.014)-.13)*max(0.,.3-abs(f.x)*1.4); z+=(a+.35*exp(-dot(f,f)*90.))*tw*vec3(1.,.95,.8); } s.rgb=min(s.rgb+s.a*z*k*2.8,vec3(1));',
  snow: 'float z=0.; for(int i=0;i<5;i++){ float f=float(i),g=5.+f*4.; vec2 q=p*vec2(asp,1.)*g/u_sz+vec2(sin(t*.6+f)*.6+f*3.1,-t*(1.6+.35*f)); vec2 id=floor(q); vec2 r=fract(q)-.5-(vec2(hash(id+f),hash(id+f+4.))-.5)*.7; z+=smoothstep(.13,.02,length(r))*step(.45,hash(id+f+8.))*(1.-f*.12); } s.rgb=mix(s.rgb,vec3(s.a),clamp(z*k*1.3,0.,1.));',
  rain: 'float z=0.; for(int i=0;i<4;i++){ float f=float(i); vec2 q=p*vec2(asp,1.)/u_sz; q.x+=q.y*.12; q*=vec2(34.+f*16.,2.4+f*.6); float cx=floor(q.x); q.y-=t*(7.+f*1.7)+hash(vec2(cx,f))*9.; vec2 id=vec2(cx,floor(q.y)); vec2 r=fract(q); z+=smoothstep(.5,.0,abs(r.x-.5))*smoothstep(0.,.25,r.y)*smoothstep(.75,.3,r.y)*step(.72,hash(id+f*7.))*(.55-f*.09); } s.rgb=s.rgb*(1.-.18*k)+s.a*vec3(.78,.86,1.)*z*k*.9;',
  drops: 'vec2 g=vec2(asp,1.)*9./u_sz,o=vec2(0); float hl=0.; for(int i=0;i<2;i++){ float f=float(i); vec2 q=p*g*(1.+f*.9)+f*5.3; float cx=floor(q.x); q.y-=t*(.12+.35*hash(vec2(cx,f)))*(1.-f*.7)+hash(vec2(cx,f+3.))*5.; vec2 id=floor(q),r=fract(q)-.5-(vec2(hash(id),hash(id+5.))-.5)*.5; r.y*=.8; float R=(.1+.17*hash(id+2.))*step(.4,hash(id+8.)); float d=length(r); if(d<R){ o=-r/g*3.6*(.4+d/R); hl=smoothstep(.09,.0,length(r/R+vec2(.35,.4))-.12)*.6-.25*smoothstep(.75,1.,d/R); } } s=mix(s,B(p)*.96,min(1.,k*1.5)*.75*step(length(o),1e-5)); if(length(o)>1e-5) s=mix(s,T(mir(p+o)),min(1.,k*3.)); s.rgb=clamp(s.rgb+s.a*hl*min(1.,k*2.),0.,1.);',
  fog: 'float n=fbm(p*vec2(2.*asp,3.)+vec2(t*.16,t*.03)),m=fbm(p*vec2(3.*asp,4.)-vec2(t*.1,0)+7.); float a=smoothstep(.2,.68,n*.6+m*.4+(p.y-.45)*.5); s.rgb=mix(s.rgb,vec3(luma(s.rgb))*.6+s.rgb*.4,.5*k); s.rgb=mix(s.rgb,mix(vec3(.74,.79,.85),vec3(.95,.96,.97),m)*s.a,min(1.,a*k*1.35));',
  embers: 'vec3 z=vec3(0); for(int i=0;i<4;i++){ float f=float(i),g=5.+f*3.; vec2 q=p*vec2(asp,1.)*g/u_sz+vec2(sin(t*.9+f*2.+p.y*4.)*.5+f*2.7,t*(1.1+.4*f)); vec2 id=floor(q),r=fract(q)-.5-(vec2(hash(id+f),hash(id+f+4.))-.5)*.7; float h=hash(id+f+8.); z+=(smoothstep(.075,.0,length(r))+.25*smoothstep(.24,0.,length(r)))*step(.62,h)*(.5+.5*sin(t*9.+h*60.))*mix(vec3(1.,.3,.05),vec3(1.,.75,.3),h); } s.rgb=min(s.rgb*(1.-.12*k)+s.a*z*k*1.5+s.a*k*vec3(.22,.06,.0)*smoothstep(.5,1.1,p.y),vec3(1));',
  fireflies: 'vec3 z=vec3(0); for(int i=0;i<3;i++){ float f=float(i),g=3.+f*1.5; vec2 q=p*vec2(asp,1.)*g/u_sz+f*4.1; vec2 id=floor(q); float h=hash(id+f*3.); vec2 r=fract(q)-.5-vec2(sin(t*(.5+h)+h*30.),cos(t*(.4+h*.7)+h*50.))*.3; float d=length(r); z+=(exp(-d*22.)+.3*exp(-d*7.))*step(.4,h)*pow(.5+.5*sin(t*1.8+h*44.),2.)*vec3(.85,1.,.35); } s.rgb=min(s.rgb*(1.-.1*k)+s.a*z*k*1.4,vec3(1));',
  confetti: 'for(int i=0;i<4;i++){ float f=float(3-i),g=3.1+f*1.9; vec2 q=p*vec2(asp,1.)*g/u_sz+vec2(sin(t*1.1+f*1.7)*.35+f*3.3,-t*(1.5+.45*f)); vec2 n=floor(q); float h=hash(n+f*5.); if(h<.38) continue; vec2 r=(fract(q)-.5-(vec2(hash(n+2.),hash(n+6.))-.5)*.5)*rot(t*(1.6+h*3.)*(h>.7?1.:-1.)+h*19.); float w=cos(t*(3.+h*3.)+h*40.); r.y/=.22+.78*abs(w); float e=.012+.05*step(f,.5),j=hash(n+8.); r.x+=r.y*r.y*1.4*(j-.5); float d=max(abs(r.x)-.06,abs(r.y)-.12); if(j>.72) d=length(r)-.085; vec3 y=h<.52?vec3(1.,.2,.42):h<.64?vec3(1.,.77,.16):h<.76?vec3(.16,.62,1.):h<.88?vec3(.55,.3,.95):vec3(.18,.82,.55); y=w>0.?y:y*.62+.06; y+=smoothstep(.75,1.,abs(w))*.22; float m=smoothstep(e,-e,d); s.rgb=mix(s.rgb,min(y,vec3(1))*s.a,m*min(1.,k*2.)); }',
  petals: 'for(int i=0;i<4;i++){ float f=float(3-i),g=2.3+f*1.6; vec2 q=p*vec2(asp,1.)*g/u_sz+vec2(-t*(.42+.12*f)+sin(t*.8+f*2.+p.y*3.)*.35,-t*(.6+.2*f)); vec2 n=floor(q); float h=hash(n+f*5.); if(h<.45) continue; vec2 r=(fract(q)-.5-(vec2(hash(n+2.),hash(n+6.))-.5)*.45)*rot(t*(.7+h)+h*19.); float w=cos(t*1.3+h*20.); r.x/=.4+.6*abs(w); r/=.75+.5*hash(n+3.); float x=abs(r.x),y=r.y/.17,b=.115*sqrt(max(0.,1.-y*y))*(1.-.38*y)-.05*smoothstep(-.7,-1.,y)*step(x,.03),e=.012+.055*step(f,.5),d=max(x-b,abs(r.y)-.17); vec3 a=mix(vec3(1.,.56,.70),vec3(1.,.88,.92),smoothstep(.8,-.9,y)); a*=.88+.16*w; a-=.10*smoothstep(.02,.0,x)*step(y,.8); s.rgb=mix(s.rgb,min(a,vec3(1))*s.a,smoothstep(e,-e,d)*min(1.,k*2.)*(f<.5?.82:.97)); }',
  hearts: 'for(int i=0;i<3;i++){ float f=float(i),g=3.6+f*1.8; vec2 q=p*vec2(asp,1.)*g/u_sz+vec2(sin(t*.9+f*2.+p.y*4.)*.18+f*3.3,t*(.75+.25*f)); vec2 id=floor(q); float h=hash(id+f*5.); vec2 r=(fract(q)-.5-(vec2(hash(id+2.),hash(id+6.))-.5)*.4)*rot(sin(t*1.4+h*20.)*.3); float R=.16+.14*h; float e=heart(r/R*.9)*R; float m=smoothstep(.012,-.004,e)*step(.5,hash(id+f+11.)); s.rgb=mix(s.rgb,mix(vec3(1.,.22,.38),vec3(1.,.55,.66),h)*s.a,m*min(1.,k*1.8)*(.95-f*.18)); }',
  bubbles: 'for(int i=0;i<3;i++){ float f=float(i),g=(2.8+f*1.7)/u_sz; vec2 q=p*vec2(asp,1.)*g+vec2(sin(t*.7+f*2.+p.y*3.)*.2+f*3.3,t*(.5+.2*f)); vec2 id=floor(q); float h=hash(id+f*5.); vec2 r=fract(q)-.5-(vec2(hash(id+2.),hash(id+6.))-.5)*.4; float R=(.1+.17*h)*step(.5,hash(id+f+11.)),d=length(r); if(d<R){ float e=d/R; vec4 z=T(mir(p-r/vec2(asp,1.)/g*e*e*1.3)); z.rgb+=z.a*(pow(e,4.5)*.85*mix(vec3(1),hue(fract(e+atan(r.y,r.x)*.16+t*.1)),.55)+.95*smoothstep(.2,.07,length(r/R+vec2(.36,.4)))+.4*smoothstep(.1,.03,length(r/R-vec2(.42,.42)))); s=mix(s,min(z,vec4(1)),min(1.,k*2.)); } }',
  dust: 'float z=0.; for(int i=0;i<4;i++){ float f=float(i),g=7.+f*5.; vec2 q=p*vec2(asp,1.)*g/u_sz+vec2(t*.25+sin(t*.4+f)*.5,sin(t*.3+f*2.)*.6-t*.1)+f*3.; vec2 id=floor(q),r=fract(q)-.5-(vec2(hash(id+f),hash(id+f+4.))-.5)*.7; float h=hash(id+f+8.); z+=smoothstep(.06+.05*h,0.,length(r))*step(.55,h)*(.4+.6*sin(t*1.2+h*50.)); } float b=smoothstep(.55,.0,abs(p.x-.2-p.y*.4))*(.7+.3*noise(vec2(p.x*9.-p.y*3.6,t*.3))); s.rgb=min(s.rgb+s.a*k*vec3(1.,.9,.7)*(max(z,0.)*.75+b*.17),vec3(1));',
  beams: 'vec3 z=vec3(0); for(int i=0;i<4;i++){ float f=float(i); vec2 o=vec2(.14+f*.24,-.06); vec2 q=(p-o)*vec2(asp,1.); float a=atan(q.x,q.y)-sin(t*(.9+.2*f)+f*1.9)*.55; z+=mix(vec3(1),hue(fract(.55+f*.17+t*.03)),.7)*(.95*smoothstep(.16,0.,abs(a))+.75*smoothstep(.045,0.,abs(a)))*exp(-length(q)*.85)*(.75+.25*noise(q*9.+t)); } s.rgb=1.-(1.-s.rgb*(1.-.45*k))*(1.-min(z*k*1.7,vec3(1))*s.a);',
  aurora: 'vec3 z=vec3(0); for(int i=0;i<4;i++){ float f=float(i),x=p.x*asp+sin(p.y*2.+f)*.08,y=.2+.09*f+.17*(noise(vec2(x*1.7+t*.16+f*5.,f))-.5)+.05*sin(x*5.+t*.6+f*2.),d=p.y-y,ray=pow(.4*noise(vec2(x*26.+f*9.,t*.6))+.6*noise(vec2(x*9.+f*3.,t*.35+4.)),1.3)*1.7; float a=d<0.?exp(d*4.6):exp(-d*34.); z+=mix(vec3(.08,1.,.5),vec3(.62,.2,1.),clamp(-d*2.9+f*.08,0.,1.))*ray*a*.62; } vec3 b=mix(s.rgb,s.rgb*vec3(.42,.52,.78),min(1.,k*1.4)*(1.-.35*p.y)); s.rgb=1.-(1.-b)*(1.-min(z*min(1.,k*1.5),vec3(1))*s.a); s.rgb+=s.a*k*vec3(.0,.10,.07)*smoothstep(.5,1.,p.y)*luma(b);',
  lightning: 'float b=floor(t*1.6),q=fract(t*1.6),h=hash(vec2(b,1.)); float f=step(.35,h)*(exp(-q*14.)+.6*exp(-abs(q-.2)*26.)); float x=.2+.6*hash(vec2(b,2.)),w=0.,a=.16; for(int i=0;i<4;i++){ w+=(noise(vec2(p.y*(3.+4.*float(i)*float(i)),b*7.+float(i)))-.5)*a; a*=.55; } float d=abs((p.x-x-w*2.*p.y)*asp); float bolt=(smoothstep(.006,.0,d)+.018/(d+.02)*.35)*step(p.y,.55+.45*hash(vec2(b,5.))); s.rgb=min(s.rgb*(1.-.35*k)+s.a*k*f*(vec3(.75,.82,1.)*bolt*1.3+vec3(.32,.36,.5)*(1.-p.y*.5)),vec3(1));',

  // Art
  sketch: 'float l=luma(s.rgb),g=pow(min(1.,(l+.03)/(luma(B(p).rgb)+.03)),2.4),n=min(620.,u_res.y*1.3); float ha=1.-.34*smoothstep(.55,.12,l)*smoothstep(-.3,.3,sin((p.x*asp+p.y)*n))-.24*smoothstep(.3,.04,l)*smoothstep(-.3,.3,sin((p.x*asp-p.y)*n))-.05*noise(p*u_res*.5); s.rgb=mix(s.rgb,vec3(.97,.96,.93)*g*ha*(.62+.38*smoothstep(0.,.55,l))*s.a,min(1.,k*1.6));',
  comic: 'vec2 e=1.7/u_res; vec3 gx=T(p+vec2(e.x,0)).rgb-T(p-vec2(e.x,0)).rgb,gy=T(p+vec2(0,e.y)).rgb-T(p-vec2(0,e.y)).rgb; float g=smoothstep(.28,.6,length(gx)+length(gy)); vec3 z=B(p).rgb; float l=luma(z); z=mix(vec3(l),z,1.7); float y=max(luma(z),.02); z=clamp(z*floor(min(1.,y*1.12)*5.+.5)/5./y,0.,1.); vec2 q=p*vec2(asp,1.)*85./u_sz*rot(.4); float d=smoothstep(.06,-.06,length(fract(q)-.5)-.44*sqrt(max(0.,.62-l))*1.3); z=mix(z,z*.62,d*step(l,.55)); z*=1.-g; s.rgb=mix(s.rgb,clamp(z,0.,1.)*s.a,min(1.,k*1.5));',
  oil: 'vec2 e=(1.+k*1.6)*vec2(1./asp,1.)/480.; vec3 best=s.rgb; float bv=9.; for(int q=0;q<4;q++){ vec2 o=vec2(q==0||q==2?-1.:1.,q<2?-1.:1.); vec3 m=vec3(0); float m2=0.,l1=0.; for(int j=0;j<3;j++)for(int i=0;i<3;i++){ vec3 z=T(p+o*vec2(i,j)*e*1.3).rgb; float l=luma(z); m+=z; l1+=l; m2+=l*l; } float v=m2/9.-l1*l1/81.; if(v<bv){ bv=v; best=m/9.; } } s.rgb=mix(s.rgb,min(mix(vec3(luma(best)),best,1.+.25*k),vec3(s.a)),min(1.,k*2.));',
  relief: 'vec2 e=1.6/u_res; float a=luma(T(p-e).rgb)-luma(T(p+e).rgb)+.5*(luma(T(p-e*2.2).rgb)-luma(T(p+e*2.2).rgb)); s.rgb=mix(s.rgb,(vec3(.56,.54,.52)+a*1.1)*s.a,min(1.,k*1.3));',
  engrave: 'float l=pow(luma(s.rgb),.85); vec2 q=p*vec2(asp,1.); float n=mix(200.,96.,k)/u_sz; float w=.5+.5*sin((q.y+.02*sin(q.x*16.)+.03*(l-.5))*n*6.283); float x=.5+.5*sin((q.x*.7+q.y*.7)*n*6.283); float d=smoothstep(-.15,.15,l*1.2-w*.92)*mix(1.,smoothstep(-.15,.15,l*2.4-x*.8),.75); s.rgb=mix(s.rgb,mix(vec3(.09,.14,.2),vec3(.96,.93,.86),d)*s.a,min(1.,k*1.6));',
  duotone: 'float l=luma(s.rgb); l=smoothstep(.03,.92,l); vec3 a=mix(vec3(.13,.06,.36),vec3(.02,.16,.32),.5+.5*sin(t*.7)),b=mix(vec3(1.,.62,.45),vec3(1.,.82,.5),.5+.5*sin(t*.5+2.)); a=mix(a,u_c1,u_two); b=mix(b,u_c2,u_two); s.rgb=mix(s.rgb,mix(a,b,l)*s.a,min(1.,k*1.6));',
  thermal: 'float x=mix(luma(s.rgb),luma(B(p).rgb),.6); x=smoothstep(.02,.92,x); vec3 z=clamp(1.55-abs(4.*(x*.93+.02)-vec3(3.05,2.05,1.05)),0.,1.); z=mix(z,vec3(.16,0.,.42),smoothstep(.2,0.,x)*.75); z=mix(z,vec3(1.,.93,.86),smoothstep(.9,1.,x)*.8); z*=.93+.07*cos(p.y*u_res.y*1.05); s.rgb=mix(s.rgb,z*s.a,min(1.,k*1.7));',
  infra: 'vec3 z=s.rgb; float g=clamp((z.g-max(z.b*.96,z.r*.84))*7.,0.,1.); float l=luma(z); vec3 f=mix(vec3(l)*vec3(.92,.96,1.04),vec3(1.,.55,.66)*(l*1.25+.22),g); s.rgb=mix(s.rgb,min(f,vec3(1))*s.a,min(1.,k*1.6));',
  night: 'float f=floor(t*24.),l=luma(s.rgb); l=pow(l,.62)*1.15; l+=(hash(p*u_res+f)-.5)*.2*k; l*=.93+.07*sin(p.y*600.); vec3 z=vec3(.18,1.,.35)*l; float r=length(c*vec2(asp,1.))/max(.5*max(asp,1.),.5); z*=smoothstep(1.15,.55,r); s.rgb=mix(s.rgb,clamp(z,0.,1.)*s.a,min(1.,k*1.4));',
  solar: 'float w=.5+.18*sin(t*1.3); vec3 z=abs(s.rgb-w*s.a)/w; z=mix(vec3(luma(z)),z,1.25); s.rgb=mix(s.rgb,clamp(z,0.,1.)*s.a,min(1.,k*1.6));',
  invert: 's.rgb=mix(s.rgb,s.a-s.rgb,min(1.,k*1.7));',
  glasspanes: 'float n=mix(26.,9.,k)/u_sz; vec2 g=vec2(n*asp,n); vec4 v=vor(p*g); vec2 o=(v.xy+vec2(hash(v.xy),hash(v.xy+17.3)))/g; vec4 z=T(clamp(o,0.,1.)); z.rgb=mix(vec3(luma(z.rgb)),z.rgb,1.45)*1.12; z.rgb*=smoothstep(.0,.09,v.w-v.z)*.85+.15; z.rgb+=z.a*.1*smoothstep(.35,.0,v.z); s=mix(s,clamp(z,0.,1.),min(1.,k*2.));',
  ribbed: 'float n=mix(60.,20.,k)/u_sz,f=fract(p.x*n*asp)-.5; vec2 q=p-vec2(f/(n*asp)*2.6*min(1.,k*2.),0); s=T(mir(q)); s.rgb*=1.+.22*k*(-f)*1.6; s.rgb=min(s.rgb+s.a*.12*k*smoothstep(.1,.0,abs(f+.32)),vec3(1));',
  frost: 'vec2 g=p*vec2(asp,1.)*80.,n=vec2(noise(g),noise(g+40.))-.5,m=vec2(noise(g*5.),noise(g*5.+9.))-.5; float e=smoothstep(.02,.6,length(c)*1.2+.45*k*fbm(p*vec2(asp,1.)*6.)); vec4 z=T(mir(p+(n*.034+m*.02)*k*(.35+e))); s=mix(s,z,min(1.,k*4.)); s.rgb=mix(s.rgb,vec3(.9,.95,1.)*s.a,k*.32*e);',
  leds: 'float n=mix(170.,58.,k)/u_sz; vec2 g=vec2(n*asp,n),f=fract(p*g)-.5; vec4 z=T((floor(p*g)+.5)/g); float d=smoothstep(.47,.3,length(f)); vec3 y=min(pow(z.rgb,vec3(.8))*1.9,vec3(1)); s=mix(s,vec4(min(y*(d*.97+.03)+z.rgb*z.rgb*.32,vec3(1)),z.a),min(1.,k*3.));',
  onecolour: 'float l=luma(s.rgb),mx=max(s.r,max(s.g,s.b)),mn=min(s.r,min(s.g,s.b)); float red=clamp((s.r-max(s.g,s.b)*1.02)/(mx-mn+.03)*1.4,0.,1.)*smoothstep(.04,.16,mx-mn); s.rgb=mix(s.rgb,mix(vec3(l),min(mix(vec3(l),s.rgb,1.25),vec3(1)),red),min(1.,k*1.5));',
  ...FX_MORE,
  ...WORN,
  ...FRAME_FX,
  ...LENS,
  ...LIGHT_FX,
  ...DRAWN,
  ...PARTY,
  ...ROTO,
  ...LAYOUTS,
  ...KNOWN,
  ...BEHIND,
  ...PICKED,
  ...AGAIN,
  ...CREATIVE,
  ...FRESH_BODY,
  ...AGAIN_BODY,
};

const helpers = (id: string, body: string) => (DRAWN[id] ? '' : OVER) + (/\b(seg|star5|hart|doodle)\(/.test(body) ? DRAWN_HEAD : '') + (body.includes('eyes(') ? EYE_HEAD : '') + (body.includes('doodle(') ? DOODLE_HEAD : '');
/** Frames, grids, mirrors and lights that belong to the picture one sees: they are laid out on the part of the clip the canvas shows. A wide clip that fills a tall canvas used to lose the sides of a frame and half the tiles of a grid. */
export const AS_SEEN = new Set('printframe viewfinder tiles wall duo tri nested torn corridor planet quadmirror mirror kaleido trimirror droste water loupe tiltshift focusring spotlight eyelids riser bars focuslines beams flare leak rays fisheye crt digicam slip facets aurora spinblur zoomblur swirl blackhole inkdrop spiralart photomosaic rainbow rainbowecho'.split(' '));
const inSeen = (body: string) => body.replace(/\bu_res\b/g, '(u_res*u_seen.zw)');
const fxHead = (id: string, body: string) => `uniform sampler2D u_tex,u_blur; uniform float k,t,u_two,u_sz,u_opt,u_left; uniform vec2 u_res; uniform vec3 u_c1,u_c2;
${AS_SEEN.has(id) ? 'uniform vec4 u_seen;\nvec4 T(vec2 p){ return texture(u_tex,u_seen.xy+p*u_seen.zw); }\nvec4 B(vec2 p){ return texture(u_blur,u_seen.xy+p*u_seen.zw); }' : 'vec4 T(vec2 p){ return texture(u_tex,p); }\nvec4 B(vec2 p){ return texture(u_blur,p); }'}
${DITHER}
${KNOWN[id] ? KNOWN_HEAD + (body.includes('say(') ? SAY_HEAD : '') + (body.includes('seven(') ? SEVEN_HEAD : '') : ''}${WORN[id] || DRAWN[id] || ROTO[id] || BEHIND[id] || FRESH_BODY[id] ? WORN_HEAD : PICKED[id] ? WORN_HEAD + PICKED_HEAD : LENS_HEAD[id] ?? LIGHT_HEAD[id] ?? ''}${DRAWN[id] || PARTY[id] ? helpers(id, body) : ''}${libFor(body + (ROTO[id] ? ROTO_HEAD : '') + (FRESH_HEAD[id] ?? ''))}${FRESH_HEAD[id] ?? ''}${body.includes('hand(') ? SPRAY_HEAD : ''}${ROTO[id] ? ROTO_HEAD : ''}`;
/** `way`, for the staged ones (stage.ts): 'far' where nobody can be, 'near' where somebody may be, both without reading a picture that will be covered. */
export const fxSource = (id: string, way: '' | 'far' | 'near' = '') => {
  const seen = AS_SEEN.has(id), body = seen ? inSeen(FX[id]) : FX[id];
  return `#version 300 es
${way ? `#define ${way.toUpperCase()}\n` : ''}precision highp float; in vec2 uv; out vec4 res;
${fxHead(id, body)}
void main(){ vec2 p=${seen ? '(uv-u_seen.xy)/u_seen.zw' : 'uv'},c=p-.5; float asp=${seen ? 'u_res.x*u_seen.z/(u_res.y*u_seen.w)' : 'u_res.x/u_res.y'}; vec4 s=${way && id !== 'halfworld' ? 'vec4(0)' : 'T(p)'};
${body}
s.rgb=clamp(s.rgb+dith(gl_FragCoord.xy)/255.*s.a,0.,1.);
res=s; }`;
};
/** Steps of an effect that is worked out in several (compositor.ts): what each needs besides, and its body, which writes `res` itself. */
const STEPS: Record<string, [string, string, string]> = { one: ['oneafterother', 'uniform vec4 u_at;', ONE], water: ['halfworld', '', WATER], note: ['detailboxes', 'uniform vec4 u_b,u_n; uniform float u_how,u_f;', NOTE], drag: ['dragshutter', 'uniform vec2 u_dg; uniform float u_fall;', DRAG] };
export const stepSource = (n: string) => { const [id, own, body] = STEPS[n]; return `#version 300 es
precision highp float; in vec2 uv; out vec4 res;
${fxHead(id, body)}${own}
void main(){ vec2 p=uv,c=p-.5; float asp=u_res.x/u_res.y;
${body} }`; };

/** A move of a picture (MOVES): `k` how far along it is, `o` 1 on the way out, `t` seconds. */
export const moveSource = (id: string) => `#version 300 es
precision highp float; in vec2 uv; out vec4 res;
uniform sampler2D u_tex; uniform float k,t,o; uniform vec2 u_res;
vec4 T(vec2 p){ return texture(u_tex,p); }
vec4 I(vec2 p){ vec2 e=.75/u_res,w=smoothstep(-e,e,p)*smoothstep(-e,e,1.-p); return texture(u_tex,p)*w.x*w.y; }
${libFor(MOVES[id])}
void main(){ vec2 p=uv,c=p-.5; float asp=u_res.x/u_res.y; vec4 s=T(p);
${MOVES[id]}
res=clamp(s,0.,1.); }`;

const TLIB: [string, string][] = [
  ...FRAME_LIB,
  // Order in which places change over (0 first, 1 last) turned into a soft-edged switch: exactly 0 at x=0 and 1 at x=1.
  ['W', 'float W(float f,float w,float x){ return smoothstep(0.,w,x*(1.+w)-clamp(f,0.,1.)); }'],
  // A gentler ease than e, for changes that should be seen from the start.
  ['so', 'float so(float x){ return x*x*(3.-2.*x); }'],
  ['box', 'vec4 box(sampler2D s,vec2 q){ return any(lessThan(q,vec2(0)))||any(greaterThan(q,vec2(1)))?vec4(0,0,0,1):texture(s,q); }'],
  ['inside', 'bool inside(vec2 q){ return all(greaterThanEqual(q,vec2(0)))&&all(lessThanEqual(q,vec2(1))); }'],
  ['whip', 'vec4 whip(vec2 d,vec2 q,float p,float e,float m){ vec4 z=vec4(0); float j=hash(q*u_res); for(int i=0;i<12;i++){ vec2 r=mir(q+d*(p<.5?e*1.4:(e-1.)*1.4)+d*m*.55*((float(i)+j)/12.-.5)); z+=p<.5?a(r):b(r); } return z/12.; }'],
];

/** Transition bodies. In: q position, c = q - .5, ca = c corrected for shape, p 0..1, e = eased p, m = 0 at both ends and 1 in the middle. Out: s. */
export const TRANS: Record<string, string> = {
  mix: 's=mix(a(q),b(q),e);',
  black: 's=p<.5?mix(a(q),vec4(u_c1,1),p*2.):mix(vec4(u_c1,1),b(q),p*2.-1.);',
  white: 's=p<.5?mix(a(q),vec4(u_c1,1),p*2.):mix(vec4(u_c1,1),b(q),p*2.-1.);',
  blurmix: 'vec4 x=vec4(0),y=vec4(0); float j=hash(q*u_res)*6.283; for(int i=0;i<12;i++){ float f=float(i); vec2 d=vec2(cos(f*2.4+j),sin(f*2.4+j))*sqrt((f+.5)/12.)*u_k*2.*m*.07/vec2(asp,1.); x+=a(mir(q+d)); y+=b(mir(q+d)); } s=mix(x,y,smoothstep(.3,.7,p))/12.;',
  bright: 'vec4 x=a(q),y=b(q); s=mix(x,y,W(1.-luma(y.rgb),.35,e));',
  grainmix: 's=mix(a(q),b(q),W(hash(floor(q*u_res/max(1.,u_res.y/540.)))*.6+.4*noise(q*vec2(asp,1.)*7.),.12,p)); s.rgb+=m*.05*(hash(q*u_res+p)-.5);',
  flashcut: 'float f=p<.5?pow(p*2.,3.):pow(2.-p*2.,2.); s=p<.5?a(q):b(q); s.rgb=s.rgb*(1.+f*1.6)+vec3(1.,.96,.9)*f*.75;',

  slideL: 's=q.x<1.-e?a(q+vec2(e,0)):b(q-vec2(1.-e,0));',
  slideR: 's=q.x>=e?a(q-vec2(e,0)):b(q+vec2(1.-e,0));',
  slideU: 's=q.y<1.-e?a(q+vec2(0,e)):b(q-vec2(0,1.-e));',
  slideD: 's=q.y>=e?a(q-vec2(0,e)):b(q+vec2(0,1.-e));',
  coverL: 'float x=1.-e; s=q.x>=x?b(q-vec2(x,0)):a(q+vec2(e*.25,0))*(1.-.45*min(1.,e*4.)*smoothstep(.3,0.,x-q.x)-.25*e);',
  coverU: 'float x=1.-e; s=q.y>=x?b(q-vec2(0,x)):a(q+vec2(0,e*.25))*(1.-.45*min(1.,e*4.)*smoothstep(.3,0.,x-q.y)-.25*e);',
  uncover: 'float x=1.-e; s=q.x<x?a(q+vec2(e,0)):b(q+vec2(x*.25*step(p,.999),0))*(1.-.5*x*smoothstep(.3,0.,q.x-x)-.25*x);',
  halves: 'float d=q.y<.5?1.:-1.; float x=q.x*d+(d<0.?1.:0.); s=x<1.-e?a(q+vec2(e*d,0)):b(q-vec2((1.-e)*d,0));',
  strips: 'float i=floor(q.x*6.),l=clamp(p*1.6-hash(vec2(i,3.))*.6,0.,1.); l=ez(l); float d=mod(i,2.)<.5?1.:-1.; float y=d>0.?q.y:1.-q.y; s=y<1.-l?a(q+vec2(0,l*d)):b(q-vec2(0,(1.-l)*d));',
  cornerslide: 'float x=1.-e; vec2 r=q-x; float d=max(x-q.x,x-q.y); s=d<=0.?b(r):a(q+e*.12)*(1.-.45*min(1.,e*4.)*smoothstep(.25,0.,d)-.2*e);',
  elastic: 'float x=p-1.; x=p>=1.?1.:p<=0.?0.:(1.+3.4*x*x*x+2.4*x*x)*smoothstep(0.,.22,p); s=q.x<1.-x?a(q+vec2(x,0)):b(mir(q-vec2(1.-x,0)));',

  whipL: 's=whip(vec2(1,0),q,p,e,u_k*2.*m);',
  whipR: 's=whip(vec2(-1,0),q,p,e,u_k*2.*m);',
  whipU: 's=whip(vec2(0,1),q,p,e,u_k*2.*m);',
  whipD: 's=whip(vec2(0,-1),q,p,e,u_k*2.*m);',
  whipdiag: 's=whip(vec2(.8,.8),q,p,e,u_k*2.*m);',
  zoomin: 'float z=p<.5?1.-e*1.5:1.+(1.-e)*.8; vec4 r=vec4(0); float j=hash(q*u_res); for(int i=0;i<12;i++){ vec2 d=mir(.5+c*z*(1.-u_k*2.*m*.3*(float(i)+j)/12.)); r+=p<.5?a(d):b(d); } s=r/12.;',
  zoomout: 'float z=p<.5?1.+e*1.6:1.-(1.-e)*.7; vec4 r=vec4(0); float j=hash(q*u_res); for(int i=0;i<12;i++){ vec2 d=mir(.5+c*z*(1.-u_k*2.*m*.3*(float(i)+j)/12.)); r+=p<.5?a(d):b(d); } s=r/12.;',
  spin: 'float an=(p<.5?e:e-1.)*3.6; vec4 r=vec4(0); float j=hash(q*u_res); for(int i=0;i<12;i++){ vec2 d=mir(.5+(ca*rot(an+u_k*2.*m*.35*((float(i)+j)/12.-.5)))/vec2(asp,1.)*(1.-m*.3)); r+=p<.5?a(d):b(d); } s=r/12.;',
  twist: 'float an=(p<.5?e:e-1.)*2.4,z=p<.5?1.-e*1.4:1.+(1.-e)*1.1; vec4 r=vec4(0); float j=hash(q*u_res); for(int i=0;i<12;i++){ float f=((float(i)+j)/12.-.5)*u_k*2.*m; vec2 d=mir(.5+(ca*rot(an+f*.3))/vec2(asp,1.)*z*(1.+f*.3)); r+=p<.5?a(d):b(d); } s=r/12.;',
  shakecut: 'float h=p<.5?p*2.:0.,n=p<.5?0.:2.-p*2.,t=p*60.; vec2 d=vec2(sin(t*1.7),cos(t*2.3))*.1*u_k*n*n; s=p<.5?a(.5+c*(1.-h*h*.35)):b(mir(.5+c*(1.-n*n*.3)+d)); s.rgb+=n*n*n*.55;',
  fishpop: 'float r=length(ca),z=u_k*4.8*m*(r*r*2.-.35); vec2 d=mir(.5+c*(1.+z)); s=mix(a(d),b(d),smoothstep(.42,.58,p));',
  quarter: 'float an=(p<.5?e:e-1.)*1.5708; vec4 r=vec4(0); float j=hash(q*u_res); vec2 o=ca-vec2(-.5*asp,.5); for(int i=0;i<10;i++){ vec2 d=(o*rot(an+m*.22*((float(i)+j)/10.-.5))+vec2(-.5*asp,.5))/vec2(asp,1.)+.5; r+=p<.5?a(mir(d)):b(mir(d)); } s=r/10.;',
  bouncein: 'float n=7.5625,x=p,y; if(x<.3636) y=n*x*x; else if(x<.7272){ x-=.5454; y=n*x*x+.75; } else if(x<.909){ x-=.8181; y=n*x*x+.9375; } else { x-=.9545; y=n*x*x+.984375; } y=p>=1.?1.:min(y,1.); s=q.y<y?b(q+vec2(0,1.-y)):a(q)*(1.-.35*smoothstep(.25,0.,q.y-y)*min(1.,y*6.)*step(p,.999));',
  growbox: 'float g=max(.001,1.-pow(1.-p,3.)); vec2 z=.5+c/g; s=(abs(z.x-.5)<.5&&abs(z.y-.5)<.5)?b(z):a(q);',
  passthrough: 'vec4 r=vec4(0); for(int i=0;i<8;i++) r+=a(.5+c*(1.-e*.86)*(1.-m*.12*float(i)/8.)); s=mix(r/8.,b(mir(.5+c*(1.+(1.-e)*.35))),smoothstep(.2,.8,e));',

  wipe: 's=mix(a(q),b(q),W(1.-q.x,.03,e));',
  wipeR: 's=mix(a(q),b(q),W(q.x,.03,e));',
  wipeU: 's=mix(a(q),b(q),W(1.-q.y,.03,e));',
  wipeD: 's=mix(a(q),b(q),W(q.y,.03,e));',
  diag: 's=mix(a(q),b(q),W(1.-(q.x+q.y)*.5,.03,e));',
  clock: 's=mix(a(q),b(q),W(fract(atan(ca.x,-ca.y)/6.28318+1.),.008,p));',
  fan: 'float x=abs(atan(ca.x,.5-ca.y))/1.5708; s=mix(a(q),b(q),W(x,.02,e));',
  iris: 's=mix(a(q),b(q),W(length(ca)/(.5*length(vec2(asp,1.))),.02,e));',
  irisclose: 's=mix(a(q),b(q),W(1.-length(ca)/(.5*length(vec2(asp,1.))),.02,e));',
  diamond: 's=mix(a(q),b(q),W((abs(ca.x)+abs(ca.y))/(.5*(asp+1.)),.02,e));',
  star: 'float an=atan(ca.x,-ca.y),w=abs(mod(an+.62832,1.25664)-.62832); float r=length(ca)*(cos(w)+1.38*sin(w)); s=mix(a(q),b(q),W(r/(1.7*.5*length(vec2(asp,1.))),.012,e));',
  heart: 'float z=pow(e,1.7)*3.4+1e-3,d=heart(ca/z+vec2(0,.02))*z; s=mix(a(q),b(q),e<=0.?0.:e>=1.?1.:smoothstep(.004,-.004,d));',
  cross: 'float x=min(abs(c.x),abs(c.y))*2.; s=mix(a(q),b(q),W(x,.02,e));',
  doors: 'float x=e*.5; s=abs(c.x)<x?b(q):a(vec2(q.x+(c.x<0.?x:-x),q.y)); s.rgb*=abs(c.x)<x?1.-.35*(1.-e)*smoothstep(.12,0.,x-abs(c.x)):1.-.3*e; if(e>=1.) s=b(q);',
  curtain: 'float x=e*.5,w=.5-x; float u=(.5-abs(c.x))/max(w,1e-3); float fold=sin(u*28.)*.5+.5; if(abs(c.x)<x||e>=1.) s=b(q); else { s=a(vec2(c.x<0.?u*.5:1.-u*.5,q.y)); s.rgb*=1.-m*(.45*fold+.1); }',
  blinds: 'float f=fract(q.x*9.); s=f<e||e>=1.?b(q):a(q);',
  shutters: 'float i=floor(q.y*8.),x=clamp(p*1.5-i/8.*.5,0.,1.); float f=fract(q.y*8.); x=ez(x); s=f<x||x>=1.?b(q):a(q); if(x<1.&&x>0.) s.rgb*=1.-.35*smoothstep(.12,0.,abs(f-x));',
  zigzag: 'float z=abs(fract(q.y*7.)-.5)*.16; s=mix(a(q),b(q),W((1.-q.x+z)/1.08,.012,e));',
  checker: 'vec2 g=floor(q*vec2(8.*asp,8.)); float o=mod(g.x+g.y,2.); float x=clamp(p*2.-o,0.,1.); vec2 f=abs(fract(q*vec2(8.*asp,8.))-.5)*2.; s=max(f.x,f.y)<ez(x)||x>=1.?b(q):a(q);',
  honeycomb: 'vec2 g=ca*9.,r=vec2(1.,1.732),h=r*.5; vec2 u=mod(g,r)-h,v=mod(g-h,r)-h; vec2 w=dot(u,u)<dot(v,v)?u:v; vec2 id=(g-w)/9.; vec2 w2=abs(w); float d=max(dot(w2,vec2(.5,.866)),w2.x)*2.; float o=clamp(length(id)/(.55*length(vec2(asp,1.)))*.75+hash(id+3.)*.2,0.,1.); float x=clamp((p*1.35-o)/.35,0.,1.); s=d<x*1.02||x>=1.?b(q):a(q);',
  spiral: 'float r=length(ca)/(.5*length(vec2(asp,1.))),an=fract(atan(ca.y,ca.x)/6.28318+1.); s=mix(a(q),b(q),W((floor(r*3.-an)+an+1.)/5.,.02,p));',
  mosaic: 'vec2 g=floor(q*vec2(9.*asp,9.)); s=mix(a(q),b(q),W(hash(g+3.),.18,p));',

  glitch: 'float st=floor(p*12.); float h=hash(vec2(floor(q.y*18.),st)); float d=(h-.5)*u_k*m*step(.35,h); bool k=h*.6+.2<p; if(p>=1.) k=true; vec2 r=mir(q+vec2(d,0)); vec2 g=vec2(.06*u_k*m,0); s=k?vec4(b(mir(r+g)).r,b(r).g,b(mir(r-g)).b,1.):vec4(a(mir(r+g)).r,a(r).g,a(mir(r-g)).b,1.);',
  colourtear: 'float d=u_k*2.*m*.18; vec2 x=vec2(d,0),y=vec2(0,d*.35); float w=smoothstep(.35,.65,p); s=vec4(mix(a(mir(q+x)).r,b(mir(q-x)).r,smoothstep(.2,.5,p)),mix(a(mir(q+y)).g,b(mir(q-y)).g,w),mix(a(mir(q-x)).b,b(mir(q+x)).b,smoothstep(.5,.8,p)),1.);',
  signal: 'float st=floor(p*14.),n=hash(floor(q*u_res*.4)+st),bd=step(1.-m*.62,hash(vec2(floor(q.y*26.),st))); float x=(hash(vec2(floor(q.y*60.),st))-.5)*.22*m; vec2 r=mir(q+vec2(x,m*.25*sin(p*19.))); s=p<.5?a(r):b(r); s.rgb=mix(s.rgb,vec3(n),bd*.75+m*.15);',
  pixelate: 'float x=1.-abs(p*2.-1.); if(x<=0.) s=p<.5?a(q):b(q); else { float n=mix(220.,9.,sqrt(x)); vec2 g=vec2(n*asp,n),r=(floor(q*g)+.5)/g; s=mix(mix(a(r),b(r),smoothstep(.4,.6,p)),p<.5?a(q):b(q),smoothstep(.08,0.,x)); }',
  blocks: 'float st=floor(p*10.); vec2 g=floor(q*vec2(7.*asp,7.)),g2=floor(q*vec2(16.*asp,22.)); float h=mix(hash(g),hash(g2+5.),.35); float n=W(h,.05,p); vec2 d=(vec2(hash(g+st),hash(g+st+4.))-.5)*.3*m*step(.4,hash(g2+st)); s=mix(a(mir(q+d)),b(mir(q-d)),step(.5,n)); s.rgb=mix(s.rgb,s.gbr,m*step(.86,hash(g2+st+2.)));',
  screenoff: 'float x=p<.5?p*2.:2.-p*2.; float sy=1.-smoothstep(0.,.62,x)*.994,sx=1.-smoothstep(.62,1.,x)*.996; vec2 r=.5+c/vec2(sx,sy); s=inside(r)?(p<.5?a(r):b(r)):vec4(0,0,0,1); s.rgb=mix(s.rgb,vec3(1),(inside(r)?1.:0.)*smoothstep(.35,.75,x)); s.rgb+=vec3(.7,.85,1.)*smoothstep(.4,.7,x)*(1.-smoothstep(.9,1.,x))*exp(-abs(c.y)*40.)*step(abs(c.x),sx*.5)*.6;',
  columns: 'float i=floor(q.x*26.*max(asp,.5)); float h=hash(vec2(i,2.)),x=clamp(p*(1.6)-h*.6,0.,1.); x=x*x*(3.-2.*x); s=q.y>=x?a(q-vec2(0,x)):b(q+vec2(0,1.-x)); s.rgb+=vec3(.8,.95,1.)*.5*smoothstep(.05,0.,abs(q.y-x))*step(.001,x)*step(x,.999);',

  burn: 'float n=fbm(ca*4.+7.)*1.1/1.05; float x=p*1.3-.15-n; s=p<=0.?a(q):p>=1.?b(q):mix(a(q),b(q),smoothstep(-.01,.01,x)); float f=smoothstep(.13,0.,abs(x+.03))*smoothstep(0.,.12,p)*smoothstep(1.,.88,p); s.rgb*=1.-.75*smoothstep(-.13,-.02,x)*step(x,0.)*smoothstep(0.,.12,p); s.rgb+=f*mix(vec3(1.2,.3,.04),vec3(1.4,.9,.35),smoothstep(.06,0.,abs(x+.02)));',
  ink: 'float n=fbm(ca*2.6)+.25*fbm(ca*11.); s=mix(a(q),b(q),W((length(ca)/length(vec2(asp,1.))*2.*.5+n*.65)/1.15,.07,p));',
  smoke: 'float n=fbm(ca*3.+vec2(p*.7,-p)),r=fbm(ca*5.-vec2(p,0)+9.); float x=W(1.-q.y*.55-n*.5,.45,e); vec2 d=vec2(r-.5,n-.5)*.16*m; s=mix(a(mir(q+d)),b(mir(q-d*.6)),x); s.rgb=mix(s.rgb,vec3(.86,.87,.9)*(.6+.55*n),min(1.,3.2*x*(1.-x)*smoothstep(0.,.25,m)+m*.5*smoothstep(.4,.7,r)));',
  liquid: 'vec2 d=vec2(fbm(ca*3.+p*1.5),fbm(ca*3.+p*1.5+20.))-.47; s=mix(a(mir(q+d*m*u_k*1.4)),b(mir(q-d*m*u_k*1.4)),smoothstep(.3,.7,p+(d.x)*.5*m));',
  ripple: 'float r=length(ca); vec2 d=normalize(ca+1e-4)*sin(r*32.-p*22.)*.06*u_k*m; s=mix(a(mir(q+d)),b(mir(q+d)),smoothstep(.25,.75,p)); s.rgb*=1.+.25*m*sin(r*32.-p*22.+1.);',
  daydream: 'vec2 d=vec2(sin(q.y*11.+p*13.)*.05,sin(q.x*7.+p*9.)*.012)*u_k*2.*m; s=mix(a(mir(q+d)),b(mir(q+d)),smoothstep(.2,.8,p)); s.rgb=mix(s.rgb,min(s.rgb*1.15+.12,vec3(1)),m*.6);',
  flare: 'float w=fbm(ca*2.+p*3.); s=mix(a(q),b(q),smoothstep(.35,.65,p)); s.rgb+=2.*u_k*u_c1*pow(max(m,0.),1.6)*(.45+w*1.1)*smoothstep(1.2,0.,length(ca-vec2(mix(-.8,.8,p),-.2)));',
  leak: 'float w=fbm(vec2(ca.x*1.4-p*2.4,ca.y*1.1+p)); float x=smoothstep(.9,.0,abs(q.x*.8+q.y*.2-p*1.8+.4)); s=mix(a(q),b(q),smoothstep(.4,.6,p)); vec3 z=mix(vec3(1.,.22,.06),vec3(1.,.75,.25),w*1.2)*x*(.35+w)*1.9*u_k*m; s.rgb=1.-(1.-s.rgb)*(1.-min(z,vec3(1)));',
  brush: 'float r=floor(q.y*7.),f=fract(q.y*7.); float d=mod(r,2.)<.5?q.x:1.-q.x; float br=noise(vec2(q.x*3.+r*4.,q.y*64.))*.13+noise(vec2(q.x*24.,q.y*26.))*.06; s=mix(a(q),b(q),W((d*.42+r/7.*.5+br)/1.14,.012,p));',
  torn: 'float n=(noise(vec2(q.y*9.,3.))-.5)*.09+(noise(vec2(q.y*46.,8.))-.5)*.03+(noise(vec2(q.y*160.,1.))-.5)*.01; float x=1.12-e*1.24+n*smoothstep(0.,.1,e)*smoothstep(1.,.9,e); float d=q.x-x; float l=.022+.02*noise(vec2(q.y*24.,q.x*24.)); s=d>0.?b(q):a(q); if(d>0.&&p<1.){ s.rgb*=1.-.45*smoothstep(.07,0.,d-l); if(d<l) s=vec4(vec3(.95,.94,.91)*(.86+.14*noise(q*u_res*.3)),1.); } if(p<=0.) s=a(q);',
  shatter: 'vec2 g=ca*7.; vec4 v=vor(g); vec2 o=v.xy+vec2(hash(v.xy),hash(v.xy+17.3)); float h=hash(v.xy+4.); float x=clamp(p*1.7-h*.45-length(o)/7./length(vec2(asp,1.))*.5,0.,1.); x=x*x; vec2 l=(g-o); float z=max(1.-x,1e-3); l=l*rot((h-.5)*5.*x)/z; vec4 w=vor(o+l); if(x>=1.||p>=1.||w.xy!=v.xy) s=b(q); else { s=a((o+l)/7./vec2(asp,1.)+.5); s.rgb*=1.+(h-.5)*1.1*min(1.,x*6.); s.rgb+=.22*min(1.,x*8.)*smoothstep(.06,0.,w.w-w.z); }',
  kaleido: 'float n=6.,r=length(ca),an=atan(ca.y,ca.x)+p*2.,w=6.28318/n; an=abs(mod(an,w)-w*.5); vec2 d=.5+vec2(cos(an),sin(an))*r/vec2(asp,1.); d=mix(q,d,smoothstep(0.,.7,m)); s=mix(a(mir(d)),b(mir(d)),smoothstep(.35,.65,p));',

  cube: 'float x=1.-e; bool r=q.x>x; float w=r?1.-x:x; float u=r?(q.x-x)/max(w,1e-3):q.x/max(w,1e-3); float sh=1.+.35*(r?x:1.-x)*(r?u:1.-u); vec2 z=vec2(u,.5+(q.y-.5)*sh); s=r?box(B,z):box(A,z); s.rgb*=1.-.55*(r?x:1.-x);',
  cubeU: 'float x=1.-e; bool r=q.y>x; float w=r?1.-x:x; float u=r?(q.y-x)/max(w,1e-3):q.y/max(w,1e-3); float sh=1.+.35*(r?x:1.-x)*(r?u:1.-u); vec2 z=vec2(.5+(q.x-.5)*sh,u); s=r?box(B,z):box(A,z); s.rgb*=1.-.55*(r?x:1.-x);',
  flip: 'float an=e*3.14159,cs=abs(cos(an)); float u=c.x/max(cs,1e-3); float per=1.+u*sin(an)*.5*(p<.5?1.:-1.); vec2 z=vec2(u*per/(1.+0.*per)+.5,.5+c.y*per); s=p<.5?box(A,z):box(B,z); s.rgb*=.5+.5*cs;',
  flipU: 'float an=e*3.14159,cs=abs(cos(an)); float u=c.y/max(cs,1e-3); float per=1.+u*sin(an)*.5*(p<.5?1.:-1.); vec2 z=vec2(.5+c.x*per,u*per+.5); s=p<.5?box(A,z):box(B,z); s.rgb*=.5+.5*cs;',
  swap: 'float z=1.+m*.35; vec2 qa=.5+(c+vec2(m*.32,0))*z*(1.+e*.3),qb=.5+(c-vec2(m*.32,0))*z*(1.+(1.-e)*.3); bool ia=inside(qa),ib=inside(qb); vec4 x=a(qa),y=b(qb); if(p<=0.) s=a(q); else if(p>=1.) s=b(q); else if(p<.5) s=ia?x*(1.-p*.3):(ib?y*(.5+p):vec4(0)); else s=ib?y:(ia?x*(1.5-p):vec4(0));',
  fold: 'float n=5.,x=1.-e; if(q.x>=x||x<=0.) s=b(q)*(1.-.35*x*smoothstep(.2,0.,q.x-x)); else { float u=q.x/x; float f=fract(u*n),i=mod(floor(u*n),2.); float bend=min(1.,e*1.6); s=a(vec2(u,.5+c.y*(1.+.12*bend*(i<.5?f:1.-f)))); s.rgb*=1.-bend*.5*(i<.5?f*.55:1.-f*.6); }',
  curl: 'float r=.11,X=q.x+(q.y-.5)*.36,x0=mix(1.2,-.62,e),d=X-x0; vec2 o; s=b(q); if(p>0.&&d>0.) s.rgb*=1.-.45*smoothstep(.22,0.,d-r)*smoothstep(1.,.85,p); if(p<=0.||d<=0.) s=a(q); if(p>0.){ if(d>0.&&d<r){ float th=asin(d/r); o=vec2(q.x+x0+r*th-X,q.y); if(o.x<=1.){ s=a(o); s.rgb*=1.-.4*d/r; } o.x=q.x+x0+r*(3.14159-th)-X; if(o.x<=1.){ s=vec4(mix(a(o).rgb,vec3(.93),.72)*(.68+.32*cos(th*.9)),1.); } } else if(d<=0.){ o=vec2(q.x+x0+r*3.14159-d-X,q.y); if(o.x<=1.) s=vec4(mix(a(o).rgb,vec3(.93),.72),1.); else s.rgb*=1.-.35*smoothstep(.08,0.,o.x-1.)*min(1.,p*8.); } }',
  tunnel: 'float z=1.+m*1.1; float za=1./(1.+e*3.5),zb=1./max(pow(e,.75),1e-4); vec2 qb=.5+c*zb,qa=.5+c*za; float o=smoothstep(.45,1.,e); s=inside(qb)?b(qb):a(qa)*(1.-.5*e); s=inside(qb)?s:mix(s,vec4(0,0,0,1),o*.5); if(p>=1.) s=b(q); if(p<=0.) s=a(q);',
  carousel: 'float z=1.+m*.5; vec2 r=vec2((q.x-.5)*z+.5+e*1.12,(q.y-.5)*z+.5); vec2 g=r-vec2(1.12,0); s=inside(r)?a(r):inside(g)?b(g):vec4(.05,.05,.06,1); if(p>=1.) s=b(q);',
  slats: 'float n=8.,i=floor(q.x*n),f=fract(q.x*n)-.5; float x=ez(clamp(p*1.5-i/n*.5,0.,1.)),an=x*3.14159,cs=abs(cos(an)),u=f/max(cs,1e-3); if(abs(u)>.5) s=vec4(0,0,0,1); else { vec2 z=vec2((i+.5+u)/n,q.y); s=x<.5?a(z):b(z); s.rgb*=.45+.55*cs; } if(p>=1.) s=b(q);',
  ...TRANS_MORE,
  ...FRAME_TRANS,
  ...CUTS,
  ...Object.fromEntries(Object.entries(GLT).map(([id, g]) => [id, g.src])),
};

/** Whether a transition needs to know where each part of the one picture goes in the other. */
export const guided = (id: string) => /\bG\(/.test(TRANS[id] ?? '');
export const transSource = (id: string) => {
  if (GLT[id]) return gltSource(id);
  const body = TRANS[id] ?? TRANS.mix;
  let own = '';
  for (const [n, code] of [...TLIB].reverse()) if (new RegExp(`\\b${n}\\(`).test(body + own)) own = code + '\n' + own;
  return `#version 300 es
precision highp float; in vec2 uv; out vec4 res;
uniform sampler2D A,B; uniform float p,u_k,u_sz,u_opt; uniform vec2 u_res; uniform vec3 u_c1,u_c2;
vec4 a(vec2 q){ return texture(A,q); } vec4 b(vec2 q){ return texture(B,q); }
float ez(float x){ return x<.5?4.*x*x*x:1.-pow(-2.*x+2.,3.)/2.; }
${libFor(body + own)}
${own}
${guided(id) ? FLOW_READ : ''}
void main(){ vec2 q=uv,c=q-.5; float asp=u_res.x/u_res.y,e=ez(p),m=p<=0.||p>=1.?0.:sin(p*3.14159); vec2 ca=c*vec2(asp,1.); vec4 s;
${body}
res=vec4(clamp(s.rgb,0.,1.),1.); }`;
};
