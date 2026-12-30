// Makes the picture itself better before anything is laid on it: less grain, a little crisper, softer skin on the face,
// a narrower face, and lamps that were not there. Works on the whole upright picture. All of it our own.
export const MEND = `#version 300 es
precision highp float; in vec2 uv; out vec4 o;
uniform sampler2D u_tex,u_soft; uniform float u_rot,u_asp,u_fast; uniform vec2 u_px;
uniform vec4 u_face,u_eye; uniform float u_turn,u_on,u_er; // the face: middle, width and height in heights of the picture; the eyes
uniform float u_noise,u_auto,u_smooth,u_glow,u_eyes,u_slim,u_lit; uniform vec3 u_shade,u_c1,u_c2; uniform vec4 u_l1,u_l2; uniform vec2 u_mid;
vec2 R(vec2 q){ return u_rot<.5?q:u_rot<1.5?vec2(q.y,1.-q.x):u_rot<2.5?1.-q:vec2(1.-q.y,q.x); }
vec3 T(vec2 q){ return texture(u_tex,R(q)).rgb; }
vec3 S(vec2 q){ return texture(u_soft,R(q)).rgb; }
float luma(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
vec2 turned(vec2 d){ float c=cos(u_turn),s=sin(u_turn); return vec2(c*d.x+s*d.y,-s*d.x+c*d.y); }
void main(){
  vec2 q=uv, A=vec2(u_asp,1.); vec2 f=vec2(9.); float in_=0.;
  if(u_on>0.){
    f=turned((q-u_face.xy)*A)/vec2(max(u_face.z,1e-3),max(u_face.w,1e-3)); // the face is 1 by 1
    if(u_slim>0.){ // cheeks and jaw go in, the eyes stay
      float w=smoothstep(1.05,.45,abs(f.x))*smoothstep(.95,.35,abs(f.y-.22)), x=f.x/(1.-u_slim*.16*w*u_on); vec2 d=vec2(x-f.x,0.)*u_face.z; float c=cos(u_turn),s=sin(u_turn); q+=vec2(c*d.x-s*d.y,s*d.x+c*d.y)/A; f.x=x; }
    in_=u_on*(1.-smoothstep(.42,.72,length(f*vec2(1.05,.92)))); }
  vec4 raw=texture(u_tex,R(q)); vec3 c=raw.rgb;
  float skin=0.; if(u_smooth+u_glow>0.&&in_>0.){ vec3 a=S(q); float d=a.r-a.b,h=(a.g-a.b)/max(d,.02); skin=in_*smoothstep(.0,.05,d)*smoothstep(-.15,.05,h)*smoothstep(1.,.8,h); }
  float clean=max(u_noise,u_auto*.3), k=max(clean,u_smooth*skin);
  if(k>.004){
    // Neighbours that look alike are averaged; an edge stays where it is. Skin is looked at more widely.
    float n=u_fast>.5?12.:28., r=mix(1.2+clean*2.6,u_face.w*.034/u_px.y,step(clean,u_smooth*skin)*step(.004,u_smooth*skin)), t=mix(.012+clean*.085,.05+.055*u_smooth,step(clean,u_smooth*skin)); vec3 a=c; float w=1.;
    vec3 mid=(c*2.+T(q+vec2(u_px.x,0.))+T(q-vec2(u_px.x,0.))+T(q+vec2(0.,u_px.y))+T(q-vec2(0.,u_px.y)))/6.; float ml=luma(mid);
    for(float i=0.;i<28.;i++){ if(i>=n) break; vec2 z=vec2(cos(i*2.39996),sin(i*2.39996))*sqrt((i+.7)/n)*r*u_px*vec2(1.7); vec3 e=T(q+z); vec3 g=e-mid; float dl=luma(e)-ml, v=exp(-(dl*dl*2.+dot(g,g)*.5)/(t*t)); a+=e*v; w+=v; }
    a/=w; float amount=max(min(1.,clean*1.6),u_smooth*skin*.92); c=mix(c,a,amount);
  }
  if(u_auto>0.){ vec3 s=S(q); float l=luma(c),d=l-luma(s),m=2.*l-1.; c+=u_auto*.42*d/(1.+3.*abs(d))*(1.-m*m*m*m); vec3 near=(T(q+vec2(u_px.x,0.))+T(q-vec2(u_px.x,0.))+T(q+vec2(0.,u_px.y))+T(q-vec2(0.,u_px.y)))*.25; float e=luma(c)-luma(near); c+=u_auto*.55*sign(e)*max(abs(e)-.012,0.); }
  if(u_glow>0.&&in_>0.){ float g=in_*(.45+.55*skin)*u_glow; c=1.-pow(max(1.-c,0.),vec3(1.+.75*g)); c=mix(c,c*vec3(1.015,1.,.985),g*.5); }
  if(u_eyes>0.&&u_on>0.){ float e=1.-smoothstep(.55,1.15,min(length((q-u_eye.xy)*A*vec2(1.,1.5)),length((q-u_eye.zw)*A*vec2(1.,1.5)))/max(u_er,1e-3)); float l=luma(c); c+=u_eyes*e*u_on*((c-S(q))*.5+c*.35*smoothstep(.2,.7,l)); }
  if(u_lit>0.){
    // The soft copy stands for the shape: where it gets lighter towards a side, that side is turned to it.
    float h=.018; vec2 X=vec2(h/u_asp,0.),Y=vec2(0.,h); vec3 n=normalize(vec3(-(luma(S(q+X))-luma(S(q-X))),-(luma(S(q+Y))-luma(S(q-Y))),.34)); vec2 p=(q-u_mid)*A/max(u_asp,1.);
    vec3 d1=vec3(u_l1.xy-p,u_l1.w),d2=vec3(u_l2.xy-p,u_l2.w); float a1=dot(d1,d1),a2=dot(d2,d2);
    float g1=u_l1.z*pow(max(dot(n,normalize(d1))*.5+.5,0.),2.)/(.35+a1*1.7), g2=u_l2.z*pow(max(dot(n,normalize(d2))*.5+.5,0.),2.)/(.35+a2*1.7);
    vec3 light=u_shade+u_c1*g1*.62+u_c2*g2*.62, lit=c*light; float top=max(lit.r,max(lit.g,lit.b)); if(top>.8) lit=mix(lit,lit*(.8+.2*tanh((top-.8)/.2))/top,1.);
    c=mix(c,lit+(u_c1*g1+u_c2*g2)*.045*(1.-luma(c)),u_lit); }
  o=vec4(clamp(c,0.,1.)*1.,raw.a);
}`;
