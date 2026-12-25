// The edge of a cut-out. An outline is coarse, a few hundred cells across. Here it is laid onto the true edge of the real
// picture at full size, on the graphics chip, in small steps:
//   FIT   mixes the outlines of two pictures into the one for this moment, and makes it wider or narrower when asked;
//   SEED  collects, small, the colours that surely belong to the object and those that surely do not;
//   MEND  moves the outline to the edge that neighbours of like colour agree on, at three times its own size;
//   FINE  does the same once more at full size within a narrow band, and finds the object's own colour in half covered
//         pixels, without the ground that shines through.
// How far to look and how sharp to be was measured with a drawn figure (tests/track/figure.mjs).
// Away from the edge one look at the outline settles a pixel, so nearly all the work is in a thin band.
import { QUAD } from './shaders.ts';
export const CUT_V = QUAD;
const HEAD = `#version 300 es
precision highp float; in vec2 uv;`;

/** u_a, u_b: the outlines before and after. u_ra, u_rb: where the rectangle being drawn lies in each. Red: the outline, green: the wider or narrower one, blue: 1 where no edge is near. */
export const CUT_FIT = `${HEAD}
out vec4 o; uniform sampler2D u_a,u_b; uniform vec4 u_ra,u_rb,u_keep; uniform float u_k,u_grow; uniform vec2 u_px,u_cell; // u_keep: nobody is outside of this
float one(sampler2D s,vec4 r,vec2 p){ vec2 q=r.xy+p*r.zw; vec2 e=step(vec2(0),q)*step(q,vec2(1)); return texture(s,q).r*e.x*e.y; }
float at(vec2 p){ float a=one(u_a,u_ra,p); vec2 e=smoothstep(u_keep.xy-.05,u_keep.xy,p)*smoothstep(u_keep.zw+.05,u_keep.zw,p); return (u_k>0.?mix(a,one(u_b,u_rb,p),u_k):a)*e.x*e.y; }
void main(){
  float m=at(uv), g=m;
  if(u_grow!=0.) for(int i=0;i<12;i++){ float a=float(i)*.5236, r=i%2==0?1.:.55; float v=at(uv+vec2(cos(a),sin(a))*r*abs(u_grow)*u_px); g=u_grow>0.?max(g,v):min(g,v); }
  float lo=min(m,g), hi=max(m,g); for(int i=0;i<8;i++){ float a=float(i)*.7854; float v=at(uv+vec2(cos(a),sin(a))*2.2*u_cell); lo=min(lo,v); hi=max(hi,v); }
  o=vec4(m,g,hi<.03||lo>.97?1.:0.,1);
}`;

const TURN = `uniform float u_rot; vec2 R(vec2 q){ return u_rot<.5?q:u_rot<1.5?vec2(q.y,1.-q.x):u_rot<2.5?1.-q:vec2(1.-q.y,q.x); }
uniform sampler2D u_tex,u_line; uniform vec4 u_box; vec3 pic(vec2 p){ return texture(u_tex,R(u_box.xy+p*u_box.zw)).rgb; }`;

export const CUT_SEED = `${HEAD}
layout(location=0) out vec4 inside; layout(location=1) out vec4 outside; ${TURN} uniform vec2 u_px,u_cell;
void main(){
  vec3 c=(pic(uv+u_px*vec2(-.25,-.25))+pic(uv+u_px*vec2(.25,-.25))+pic(uv+u_px*vec2(-.25,.25))+pic(uv+u_px*vec2(.25,.25)))*.25;
  float lo=texture(u_line,uv).r, hi=lo;
  for(int i=0;i<8;i++){ float a=float(i)*.7854; float v=texture(u_line,uv+vec2(cos(a),sin(a))*u_cell).r; lo=min(lo,v); hi=max(hi,v); }
  float f=smoothstep(.75,.95,lo), b=1.-smoothstep(.05,.25,hi);
  inside=vec4(c*f,f); outside=vec4(c*b,b);
}`;

const LIKE = `
/** The outline as seen by the pixels around that look like this one. */
float like(vec2 p,vec3 c,vec2 reach){ float w=1., v=texture(u_line,p).r; for(int i=0;i<N;i++){ float a=float(i)*2.39996, r=sqrt((float(i)+.5)/float(N)); vec2 d=vec2(cos(a),sin(a))*r*reach; vec3 e=pic(p+d)-c; float g=exp(-dot(e,e)*100.-r*r*.7); w+=g; v+=g*texture(u_line,p+d).r; } return v/w; }`;
/** u_cell: one cell of the outline. Red comes out three times as steep, blue says where the thing is thin, alpha is 1 where no edge is near. */
export const CUT_MEND = `${HEAD}
#define N 16
out vec4 o; ${TURN} uniform vec2 u_cell; ${LIKE}
void main(){
  vec4 k=texture(u_line,uv); if(k.b>.99){ o=vec4(step(.5,k.r),k.g,0,1); return; }
  // A thing hardly wider than a cell, a stick or a finger, has more ground than itself around it. There the outline is believed.
  float all=k.r; for(int i=0;i<12;i++){ float a=float(i)*.5236; all+=texture(u_line,uv+vec2(cos(a),sin(a))*u_cell*(i%2==0?2.:1.)).r; }
  float thin=(1.-smoothstep(.26,.4,all/13.))*smoothstep(.3,.5,k.r);
  o=vec4(clamp((mix(like(uv,pic(uv),u_cell*2.),k.r,.25+.7*thin)-.5)*3.+.5,0.,1.),k.g,thin,0);
}`;

/** u_line: what MEND made. u_cell: one cell of the outline, u_fine: a pixel of the picture, u_edge: soft, grow, clean. */
export const CUT_FINE = `${HEAD}
#define N 10
out vec4 o; ${TURN} uniform sampler2D u_f,u_b; uniform vec2 u_cell,u_fine; uniform vec3 u_edge; ${LIKE}
// The colour next to a place in a small picture with holes: the finest of its smaller copies that has one there.
vec4 near(sampler2D s,vec2 p){ vec4 r=vec4(0); for(int i=1;i<6;i++){ vec4 v=textureLod(s,p,float(i)); r+=v*(1.-r.a)*step(.02,v.a)*min(1.,v.a*2.)/max(v.a,1e-3); } return vec4(r.rgb/max(r.a,1e-3),r.a); }
void main(){
  vec4 k=texture(u_line,uv); if(k.a>.99){ o=vec4(step(.5,k.r)); if(u_edge.x<=.15) return; }
  float lo=k.r, hi=k.r; vec3 c=pic(uv);
  for(int i=0;i<8;i++){ float a=float(i)*.7854; float v=texture(u_line,uv+vec2(cos(a),sin(a))*u_cell*(i%2==0?1.:.5)).r; lo=min(lo,v); hi=max(hi,v); }
  float s=max(0.,u_edge.x-.15)/.85, al=k.r; vec3 own=c;
  if(hi>.02&&lo<.98){
    float v=mix(like(uv,c,u_cell*.7),k.r,k.b*.8), steep=max(1.,.667*u_cell.y/u_fine.y/mix(1.2,3.2,min(1.,u_edge.x/.3)));
    al=clamp((v-.5)*steep+.5,0.,1.);
    vec4 F=near(u_f,uv), B=near(u_b,uv);
    if(F.a>.3&&B.a>.3){
      vec3 d=F.rgb-B.rgb; float dd=dot(d,d), q=clamp(dot(c-B.rgb,d)/max(dd,1e-4),0.,1.), off=distance(c,B.rgb+d*q), sure=smoothstep(.02,.12,dd)*(1.-smoothstep(.06,.16,off));
      // Where object and ground differ clearly, a pixel's colour says how much of each is in it: hair, blur of movement.
      al=mix(al,clamp(smoothstep(.1,.9,q),smoothstep(.7,.95,v),smoothstep(.05,.3,v)),sure*smoothstep(.1,.35,dd)*.6*(1.-k.b));
      vec3 bare=clamp((c-(1.-al)*B.rgb)/max(al,.25),0.,1.); own=mix(c,mix(F.rgb,bare,smoothstep(.3,.9,al)),max(sure,.35*(1.-al)));
      // Light from the ground also spills over the rim itself.
      own=mix(own,min(own,max(F.rgb,vec3(0))),.5*sure*(1.-smoothstep(.55,1.,lo)));
    }
  }
  if(u_edge.y>0.) al=max(al,smoothstep(.25,.75,k.g)); else if(u_edge.y<0.) al=min(al,smoothstep(.25,.75,k.g));
  if(s>0.){ float b=0.; for(int i=0;i<16;i++){ float a=float(i)*2.39996, r=sqrt((float(i)+.5)/16.); b+=texture(u_line,uv+vec2(cos(a),sin(a))*r*u_cell*(1.+s*8.)).g; } al=mix(al,b/16.,smoothstep(0.,.35,s)); }
  o=vec4(mix(c,own,u_edge.z),al);
}`;
