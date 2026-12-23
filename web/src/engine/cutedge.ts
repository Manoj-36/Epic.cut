// The edge of a cut-out. An outline is coarse, a few hundred cells across. Here it is laid onto the true edge of the real
// picture at full size, on the graphics chip, in three steps:
//   FIT   mixes the outlines of two pictures into the one for this moment, and makes it wider or narrower when asked;
//   SEED  collects, small, the colours that surely belong to the object and those that surely do not;
//   EDGE  decides for each pixel near the outline how much of it is object: by neighbours of like colour, and by where
//         its colour lies between the object's and the ground's around it. It also finds the object's own colour there,
//         without the ground that shines through.
// Away from the edge one look at the outline settles a pixel, so nearly all the work is in a thin band.
import { QUAD } from './shaders.ts';
export const CUT_V = QUAD;
const HEAD = `#version 300 es
precision highp float; in vec2 uv;`;

/** u_a, u_b: the outlines before and after. u_ra, u_rb: where the rectangle being drawn lies in each. Red: the outline, green: the wider or narrower one. */
export const CUT_FIT = `${HEAD}
out vec4 o; uniform sampler2D u_a,u_b; uniform vec4 u_ra,u_rb; uniform float u_k,u_grow; uniform vec2 u_px;
float one(sampler2D s,vec4 r,vec2 p){ vec2 q=r.xy+p*r.zw; vec2 e=step(vec2(0),q)*step(q,vec2(1)); return texture(s,q).r*e.x*e.y; }
float at(vec2 p){ float a=one(u_a,u_ra,p); return u_k>0.?mix(a,one(u_b,u_rb,p),u_k):a; }
void main(){
  float m=at(uv), g=m;
  if(u_grow!=0.) for(int i=0;i<12;i++){ float a=float(i)*.5236, r=i%2==0?1.:.55; float v=at(uv+vec2(cos(a),sin(a))*r*abs(u_grow)*u_px); g=u_grow>0.?max(g,v):min(g,v); }
  o=vec4(m,g,m,1);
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

/** u_cell: one and a half cells of the outline. u_fine: a pixel of the picture. u_edge: soft, grow, clean. */
export const CUT_FINE = `${HEAD}
out vec4 o; ${TURN} uniform sampler2D u_f,u_b; uniform vec2 u_cell,u_fine; uniform vec3 u_edge;
vec4 near(sampler2D s,vec2 p){ vec4 r=vec4(0); for(int i=1;i<6;i++){ vec4 v=textureLod(s,p,float(i)); r+=v*(1.-r.a)*(i<5?min(1.,v.a*2.)/max(v.a,1e-3):1./max(v.a,1e-3))*step(.02,v.a); } return r; }
void main(){
  vec2 mg=texture(u_line,uv).rg; float m=mg.r, lo=m, hi=m;
  for(int i=0;i<8;i++){ float a=float(i)*.7854; float v=texture(u_line,uv+vec2(cos(a),sin(a))*u_cell*(i%2==0?1.6:.9)).r; lo=min(lo,v); hi=max(hi,v); }
  vec3 c=pic(uv);
  if(hi<.03&&mg.g<.03){ o=vec4(c,0); return; }
  if(lo>.97&&mg.g>.97){ o=vec4(c,1); return; }
  // Neighbours whose colour is like this pixel's say on which side it is.
  float w=1., v=m, wide=m; vec4 calm=vec4(0,0,0,1);
  for(int i=0;i<16;i++){ float a=float(i)*2.39996, r=sqrt((float(i)+.5)/16.); vec2 d=vec2(cos(a),sin(a))*r; float n=texture(u_line,uv+d*u_cell*1.4).r; vec3 e=pic(uv+d*u_cell*1.4)-c; float g=exp(-dot(e,e)*55.)*exp(-r*r*.7); w+=g; v+=g*n; calm+=g*exp(-r*r*3.)*vec4(e,1); wide+=n; }
  v/=w; wide/=17.; vec3 q=c+calm.rgb/calm.a;
  float al=smoothstep(.3,.7,v);
  vec4 F=near(u_f,uv), B=near(u_b,uv); vec3 own=c;
  if(F.a>.3&&B.a>.3){
    vec3 fc=F.rgb/F.a, bc=B.rgb/B.a, d=fc-bc; float dd=dot(d,d), k=clamp(dot(q-bc,d)/max(dd,1e-4),0.,1.), off=distance(q,bc+d*k);
    float sure=smoothstep(.015,.09,dd)*(1.-smoothstep(.06,.16,off)), low=max(smoothstep(.55,.9,m),smoothstep(.6,.8,v)), top=min(smoothstep(.1,.45,m),smoothstep(.2,.4,v));
    al=mix(al,clamp(smoothstep(.12,.88,k),low,top),sure*.85);
    // The object's own colour: what is left when the ground's share is taken away, held near its surroundings.
    vec3 bare=clamp((c-(1.-al)*bc)/max(al,.2),0.,1.); own=mix(mix(c,fc,sure),bare,smoothstep(.35,.9,al));
    float rim=1.-smoothstep(.75,.99,lo); own=mix(c,min(own,mix(own,max(fc,vec3(luma3(fc))),.6*rim)),1.);
  }
  al*=smoothstep(.0,.06,wide); al=mix(al,1.,smoothstep(.94,1.,wide));
  if(u_edge.y>0.) al=max(al,smoothstep(.25,.75,mg.g)); else if(u_edge.y<0.) al=min(al,smoothstep(.25,.75,mg.g));
  if(u_edge.x>.15){ float s=(u_edge.x-.15)/.85, b=0., n=0.; for(int i=0;i<16;i++){ float a=float(i)*2.39996, r=sqrt((float(i)+.5)/16.); b+=texture(u_line,uv+vec2(cos(a),sin(a))*r*u_cell*(1.+s*7.)).g; n+=1.; } al=mix(al,b/n,smoothstep(0.,.35,s)); }
  else { float k=(.15-u_edge.x)*2.6; al=smoothstep(k,1.-k,al); }
  o=vec4(mix(c,own,u_edge.z),min(al,.996));
}`.replace('vec4 near(', 'float luma3(vec3 c){ return dot(c,vec3(.2126,.7152,.0722)); }\nvec4 near(');
