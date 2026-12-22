// GLSL. Every offscreen texture keeps the top of the picture at v = 0; only the last pass flips.
// Colours are premultiplied between passes.

export const QUAD = `#version 300 es
in vec2 a; uniform mat3 u_m; out vec2 uv;
void main(){ uv=a; vec3 p=u_m*vec3(a,1.); gl_Position=vec4(p.xy,0.,1.); }`;

const NOISE = `
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<4;i++){ s+=a*noise(p); p*=2.03; a*=.5; } return s; }
mat2 rot(float a){ float c=cos(a),s=sin(a); return mat2(c,s,-s,c); }
vec2 mir(vec2 u){ return abs(mod(u+1.,2.)-1.); }
vec3 hue(float h){ return clamp(abs(mod(h*6.+vec3(0,4,2),6.)-3.)-1.,0.,1.); }
float luma(vec3 c){ return dot(c,vec3(.2126,.7152,.0722)); }`;

/** Draws one layer: crop, flip, colour, key, cut-out, mask, opacity. */
export const LAYER = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o;
uniform sampler2D u_tex, u_cut;
uniform vec4 u_crop; uniform vec2 u_flip; uniform float u_rot;
uniform float u_op, u_time;
uniform vec4 u_a, u_b, u_c; // exposure contrast saturation temp | tint highlights shadows fade | vignette sharpen grain mono
uniform vec3 u_sh, u_hi;
uniform bool u_adj, u_cutOn, u_keyOn, u_vigCanvas;
uniform vec4 u_key; uniform float u_keyS; // rgb + similarity
uniform int u_mask; uniform vec4 u_mbox; uniform vec3 u_mopt; uniform float u_asp; // centre+size | rotation feather invert
uniform vec4 u_reveal;
${NOISE}
vec2 chroma(vec3 c){ return vec2(-.169*c.r-.331*c.g+.5*c.b, .5*c.r-.419*c.g-.081*c.b); }
vec2 R(vec2 q){ return u_rot<.5?q:u_rot<1.5?vec2(q.y,1.-q.x):u_rot<2.5?1.-q:vec2(1.-q.y,q.x); }
float sdHeart(vec2 p){ p.x=abs(p.x); p.y=-p.y+.5; if(p.y+p.x>1.) return length(p-vec2(.25,.75))-sqrt(2.)/4.; return sqrt(min(dot(p-vec2(0,1),p-vec2(0,1)),dot(p-.5*max(p.x+p.y,0.),p-.5*max(p.x+p.y,0.))))*sign(p.x-p.y); }
float sdStar(vec2 p){ const vec2 k1=vec2(.809,-.588),k2=vec2(-.809,-.588); p.x=abs(p.x); p.y=-p.y; p-=2.*max(dot(k1,p),0.)*k1; p-=2.*max(dot(k2,p),0.)*k2; p.x=abs(p.x); p.y-=1.; vec2 ba=.45*vec2(-k1.y,k1.x)-vec2(0,1); float h=clamp(dot(p,ba)/dot(ba,ba),0.,1.); return length(p-ba*h)*sign(p.y*ba.x-p.x*ba.y); }
void main(){
  vec2 q=mix(uv,1.-uv,u_flip);
  q=vec2(mix(u_crop.x,u_crop.z,q.x),mix(u_crop.y,u_crop.w,q.y));
  vec2 up=q; q=R(q);
  vec4 s=texture(u_tex,q);
  float al=s.a; vec3 c=al>0.?s.rgb/al:vec3(0);
  if(u_adj && u_b.x+u_c.y!=0. && u_c.y>0.){
    vec2 px=1./vec2(textureSize(u_tex,0));
    vec3 n=texture(u_tex,q+vec2(px.x,0)).rgb+texture(u_tex,q-vec2(px.x,0)).rgb+texture(u_tex,q+vec2(0,px.y)).rgb+texture(u_tex,q-vec2(0,px.y)).rgb;
    c+=(c-n*.25)*u_c.y*2.2*al;
  }
  if(u_keyOn){
    float d=distance(chroma(c),chroma(u_key.rgb));
    float m=smoothstep(u_key.a*.5,u_key.a*.5+u_keyS*.4+.01,d);
    // pull the key colour out of the edges
    vec3 k=normalize(u_key.rgb+1e-3); float sp=max(0.,dot(normalize(c+1e-3),k)-.72)*(1.-smoothstep(u_key.a*.5,u_key.a*.5+.35,d));
    c=mix(c,vec3(luma(c)),clamp(sp*3.,0.,1.));
    al*=m;
  }
  if(u_cutOn){
    // The model's mask is small: upsample it guided by the picture so edges follow hair and shoulders.
    vec2 mp=1./vec2(textureSize(u_cut,0)); float w=0.,v=0.;
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 d=vec2(x,y)*mp; vec3 r=texture(u_tex,R(up+d)).rgb-s.rgb; float g=exp(-dot(r,r)*40.)*exp(-float(x*x+y*y)*.35); w+=g; v+=g*texture(u_cut,up+d).r; }
    al*=smoothstep(.35,.72,v/w);
  }
  if(u_adj){
    c*=exp2(u_a.x*1.6);
    c*=vec3(1.+u_a.w*.22,1.+u_a.w*.02,1.-u_a.w*.24);
    c*=vec3(1.+u_b.x*.1,1.-u_b.x*.12,1.+u_b.x*.1);
    float l=luma(c);
    c+=c*(u_b.y*.55)*smoothstep(.45,1.,l)*(u_b.y>0.?(1.-l*.6):1.);
    c+=(u_b.z>0.?(vec3(.3)+c)*.5:c)*u_b.z*.8*(1.-smoothstep(0.,.55,l));
    c=(c-.5)*(u_a.y>0.?1.+u_a.y*1.3:1.+u_a.y*.8)+.5;
    l=luma(c);
    c=mix(vec3(l),c,max(0.,1.+u_a.z*(1.-u_c.w)-u_c.w));
    c+=u_sh*(1.-smoothstep(0.,.65,l))*1.2+u_hi*smoothstep(.35,1.,l)*1.2;
    c=c*(1.-u_b.w*.28)+u_b.w*.11;
    vec2 v=(u_vigCanvas?gl_FragCoord.xy/vec2(textureSize(u_tex,0)):uv)-.5;
    if(u_c.x!=0.) c*=1.-u_c.x*1.15*smoothstep(.28,.86,length(v)*1.15);
    if(u_c.z>0.) c+=(hash(floor(gl_FragCoord.xy*.7)+fract(u_time*7.13)*91.)-.5)*u_c.z*.3;
    c=clamp(c,0.,1.);
  }
  if(u_mask>0){
    vec2 p=(uv-.5-u_mbox.xy)*vec2(u_asp,1.); p=p*rot(radians(u_mopt.x));
    vec2 b=u_mbox.zw*vec2(u_asp,1.)*.5; float d;
    if(u_mask==1) d=p.y; else if(u_mask==2) d=abs(p.y)-b.y;
    else if(u_mask==3) d=(length(p/b)-1.)*min(b.x,b.y);
    else if(u_mask==4){ vec2 e=abs(p)-b; d=length(max(e,0.))+min(max(e.x,e.y),0.); }
    else if(u_mask==5) d=sdHeart(p/(b*2.)*1.05)*min(b.x,b.y)*2.; else d=sdStar(p/b)*min(b.x,b.y);
    float f=max(.0015,u_mopt.y*.5); float m=1.-smoothstep(-f,f,d);
    al*=mix(m,1.-m,u_mopt.z);
  }
  vec2 e0=smoothstep(u_reveal.xy-.02,u_reveal.xy+.001,uv), e1=1.-smoothstep(u_reveal.zw-.001,u_reveal.zw+.02,uv);
  al*=e0.x*e0.y*e1.x*e1.y;
  o=vec4(c,1.)*al*u_op;
}`;

export const COPY = `#version 300 es
precision mediump float; in vec2 uv; out vec4 o; uniform sampler2D u_tex; uniform float u_dim;
void main(){ vec4 c=texture(u_tex,uv); o=vec4(c.rgb*u_dim,c.a); }`;

export const GRAD = `#version 300 es
precision mediump float; in vec2 uv; out vec4 o; uniform vec3 u_p,u_q;
void main(){ o=vec4(mix(u_p,u_q,clamp(uv.y*.8+uv.x*.2,0.,1.)),1.); }`;

/** Dual-filter blur: cheap wide blur by shrinking and growing the picture. */
export const DOWN = `#version 300 es
precision mediump float; in vec2 uv; out vec4 o; uniform sampler2D u_tex; uniform vec2 u_px;
void main(){ vec4 s=texture(u_tex,uv)*4.; s+=texture(u_tex,uv-u_px)+texture(u_tex,uv+u_px)+texture(u_tex,uv+vec2(u_px.x,-u_px.y))+texture(u_tex,uv-vec2(u_px.x,-u_px.y)); o=s/8.; }`;
export const UP = `#version 300 es
precision mediump float; in vec2 uv; out vec4 o; uniform sampler2D u_tex; uniform vec2 u_px;
void main(){ vec4 s=texture(u_tex,uv+vec2(-u_px.x*2.,0))+texture(u_tex,uv+vec2(u_px.x*2.,0))+texture(u_tex,uv+vec2(0,u_px.y*2.))+texture(u_tex,uv+vec2(0,-u_px.y*2.));
 s+=2.*(texture(u_tex,uv+vec2(-u_px.x,u_px.y))+texture(u_tex,uv+u_px)+texture(u_tex,uv+vec2(u_px.x,-u_px.y))+texture(u_tex,uv-u_px)); o=s/12.; }`;

export const FX = `#version 300 es
precision highp float; in vec2 uv; out vec4 o;
uniform sampler2D u_tex,u_blur; uniform int u_n; uniform float k,t; uniform vec2 u_res;
${NOISE}
vec4 T(vec2 p){ return texture(u_tex,p); }
void main(){
  vec2 p=uv; float asp=u_res.x/u_res.y; vec2 c=p-.5; vec4 s=T(p);
  switch(u_n){
  case 1: s=mix(s,texture(u_blur,p),min(1.,k*6.)); break;
  case 2: { float d=k*.03*(.7+.3*sin(t*5.)); s=vec4(T(p+vec2(d,0)).r,s.g,T(p-vec2(d,0)).b,max(s.a,max(T(p+vec2(d,0)).a,T(p-vec2(d,0)).a))); break; }
  case 3: { float b=floor(t*14.); float row=floor(p.y*(12.+20.*hash(vec2(b,2.)))); float on=step(1.-k*.55,hash(vec2(row,b))); float d=(hash(vec2(row,b+7.))-.5)*.28*k*on; float e=.012*k+abs(d)*.25;
    s=vec4(T(p+vec2(d+e,0)).r,T(p+vec2(d,0)).g,T(p+vec2(d-e,0)).b,T(p+vec2(d,0)).a); s.rgb+=s.a*on*.12*k*(hash(p*u_res+b)-.5); break; }
  case 4: { float n=mix(160.,14.,sqrt(k)); vec2 g=vec2(n*asp,n); s=T((floor(p*g)+.5)/g); break; }
  case 5: { vec4 a=vec4(0); float j=hash(p*u_res); for(int i=0;i<16;i++) a+=T(.5+c*(1.-k*.38*(float(i)+j)/16.)); s=a/16.; break; }
  case 6: { float f=floor(t*16.); p+=vec2(hash(vec2(f,1.))-.5,hash(vec2(f,2.))-.5)*.008*k; s=T(p); float l=luma(s.rgb); vec3 z=mix(s.rgb,vec3(l*1.08,l*.94,l*.72)+.03*s.a,k); z*=.9+.16*hash(vec2(f,3.)); float sx=hash(vec2(f,4.)); z+=s.a*k*.35*smoothstep(.0016,0.,abs(p.x-sx))*step(.4,hash(vec2(f,5.))); z-=k*.6*s.a*step(.9985,noise(p*vec2(asp,1)*70.+f*13.)); z+=(hash(p*u_res+f)-.5)*.16*k*s.a; z*=1.-k*.9*dot(c,c); s.rgb=max(z,0.); break; }
  case 7: { float ln=floor(p.y*260.); float w=sin(p.y*9.+t*2.)*.002+(hash(vec2(ln,floor(t*24.)))-.5)*.005; float roll=fract(t*.13); w+=.05*smoothstep(.05,0.,abs(p.y-roll))*(hash(vec2(ln,t))-.5); w*=k*1.6; float e=.006*k; vec4 a=T(p+vec2(w,0)); s=vec4(T(p+vec2(w+e,0)).r,a.g,T(p+vec2(w-e,0)).b,a.a); s.rgb=mix(s.rgb,s.rgb*(.86+.14*sin(p.y*u_res.y*1.6)),k); s.rgb=mix(vec3(luma(s.rgb)),s.rgb,1.+k*.35); s.rgb+=s.a*k*.08*(hash(p*u_res+t)-.5); break; }
  case 8: { float a=k*.028; vec2 d=vec2(sin(t*37.)+sin(t*23.+1.),cos(t*31.)+sin(t*19.+2.))*.5*a; s=T(mir(.5+(c*rot(sin(t*27.)*k*.03))*(1.-a*2.)+d)); break; }
  case 9: { float f=step(.5,fract(t*7.)); s.rgb=mix(s.rgb,vec3(s.a),f*k*.85); break; }
  case 10: s=T(vec2(.5-abs(c.x)*mix(0.,1.,step(.02,k)),p.y)); break;
  case 11: { vec2 q=c*vec2(asp,1.); float a=atan(q.y,q.x)+t*.25,r=length(q),n=floor(3.+k*7.); float w=6.28318/n; a=abs(mod(a,w)-w*.5); s=T(mir(.5+vec2(cos(a),sin(a))*r*.9/vec2(asp,1.))); break; }
  case 12: s=T(mir(p+vec2(sin(p.y*22.+t*4.),cos(p.x*18.+t*3.))*.012*k)); break;
  case 13: { float a=fbm(p*vec2(1.6,1.)+vec2(t*.35,t*.12)); float m=smoothstep(.42,.85,a+.35*(abs(c.x)*1.6-.25)); s.rgb+=s.a*k*m*mix(vec3(1.,.32,.08),vec3(1.,.78,.3),a)*1.2; break; }
  case 14: { float n=mix(150.,46.,k); vec2 g=vec2(n*asp,n); mat2 m=rot(.5); vec2 q=p*g*m; vec2 f=fract(q)-.5; vec4 z=T(clamp((floor(q)+.5)*transpose(m)/g,0.,1.)); float l=luma(z.rgb); float d=smoothstep(.02,-.02,length(f)-sqrt(1.-l)*.62); s.rgb=mix(s.rgb,mix(vec3(.97,.95,.9),z.rgb*.35,d)*s.a,min(1.,k*1.6)); break; }
  case 15: { vec2 e=1.6/u_res; vec3 gx=T(p+vec2(e.x,0)).rgb-T(p-vec2(e.x,0)).rgb, gy=T(p+vec2(0,e.y)).rgb-T(p-vec2(0,e.y)).rgb; float g=length(gx)+length(gy); vec3 z=hue(fract(p.x*.5+p.y*.35+t*.12))*smoothstep(.06,.5,g)*1.7; s.rgb=mix(s.rgb,(s.rgb*.12+z)*s.a,k); break; }
  case 16: s.rgb=mix(s.rgb,s.a-s.rgb,k); break;
  case 17: { vec4 b=texture(u_blur,p); vec3 h=max(b.rgb-.28,0.)*1.7; s.rgb=1.-(1.-s.rgb)*(1.-clamp(h*k*1.3,0.,1.)); s.rgb=min(s.rgb,vec3(1.)); s.a=max(s.a,luma(h)*k*b.a); break; }
  case 18: { vec2 q=c*vec2(asp,1.); float r=length(q); float z=1.+k*1.6*r*r-k*.42; s=T(mir(.5+c*z)); break; }
  case 19: { float n=k>.66?4.:k>.33?3.:2.; s=T(fract(p*n)); break; }
  case 20: { float n=mix(12.,3.,k); vec3 z=s.a>0.?s.rgb/s.a:vec3(0); s.rgb=floor(z*n+.5)/n*s.a; break; }
  case 21: { vec2 q=c*vec2(asp,1.); float r=length(q); q=q*rot(k*4.*sin(t*.9)*exp(-r*3.2)); s=T(mir(.5+q/vec2(asp,1.))); break; }
  case 22: { float i=floor(p.y*3.); s=T(vec2(p.x+(i-1.)*.06*k*sin(t*2.),fract(p.y*3.)/3.*1.+.333)); break; }
  case 23: { float d=length(c*vec2(asp,1.)-vec2(-.3,-.45)); float b=smoothstep(.0,.12,d-.55)*smoothstep(.26,.12,d-.55)*(.8+.2*sin(t)); s.rgb+=s.a*k*b*hue(clamp((d-.55)*4.,0.,.8))*.75; break; }
  case 24: { vec3 z=vec3(0); for(int i=0;i<3;i++){ float g=5.+float(i)*4.; vec2 q=p*vec2(asp,1.)*g; vec2 id=floor(q),f=fract(q)-.5; float h=hash(id+float(i)*17.); f-=(vec2(hash(id+3.),hash(id+9.))-.5)*.6; float tw=pow(max(0.,sin(t*2.5+h*40.)),6.)*step(.62,h); float a=max(0.,.018/(abs(f.x)+.012)-.12)*max(0.,.3-abs(f.y)*1.4)+max(0.,.018/(abs(f.y)+.012)-.12)*max(0.,.3-abs(f.x)*1.4); z+=a*tw*vec3(1.,.95,.8); } s.rgb+=s.a*z*k*2.2; break; }
  case 25: s=mix(s,texture(u_blur,p),smoothstep(.1,.36,abs(c.y+.02))*min(1.,k*3.)); break;
  case 26: { float b=floor(t*7.); vec2 g=floor(p*vec2(8.*asp,8.)); float on=step(1.-k*.5,hash(g+b)); vec2 d=(vec2(hash(g+b+3.),hash(g+b+5.))-.5)*.3*k*on; s=T(mir(p+d)); break; }
  case 27: { s.rgb*=1.-k*.55*(.5+.5*sin(p.y*u_res.y*.9)); s.rgb*=1.+k*.12*sin(p.y*4.-t*6.); break; }
  case 28: { float q=fract(t*2.); float z=1.-k*.16*exp(-q*5.); s=T(.5+c*z); break; }
  case 29: { float z=0.; for(int i=0;i<5;i++){ float f=float(i),g=5.+f*4.; vec2 q=p*vec2(asp,1.)*g+vec2(sin(t*.6+f)*.6+f*3.1,-t*(1.6+.35*f)); vec2 id=floor(q); vec2 r=fract(q)-.5-(vec2(hash(id+f),hash(id+f+4.))-.5)*.7; z+=smoothstep(.13,.02,length(r))*step(.45,hash(id+f+8.))*(1.-f*.12); } s.rgb=mix(s.rgb,vec3(s.a),clamp(z*k*1.3,0.,1.)); break; }
  case 30: { float z=0.; for(int i=0;i<4;i++){ float f=float(i); vec2 q=p*vec2(asp,1.); q.x+=q.y*.12; q*=vec2(34.+f*16.,2.4+f*.6); float cx=floor(q.x); q.y-=t*(7.+f*1.7)+hash(vec2(cx,f))*9.; vec2 id=vec2(cx,floor(q.y)); vec2 r=fract(q); z+=smoothstep(.5,.0,abs(r.x-.5))*smoothstep(0.,.25,r.y)*smoothstep(.75,.3,r.y)*step(.72,hash(id+f*7.))*(.55-f*.09); } s.rgb=s.rgb*(1.-.18*k)+s.a*vec3(.78,.86,1.)*z*k*.9; break; }
  case 31: { float l=luma(s.rgb); vec3 z=l<.33?mix(vec3(.05,0.,.35),vec3(.75,.05,.5),l*3.):l<.66?mix(vec3(.75,.05,.5),vec3(1.,.55,.05),(l-.33)*3.):mix(vec3(1.,.55,.05),vec3(1.,1.,.85),(l-.66)*3.); s.rgb=mix(s.rgb,z*s.a,k); break; }
  case 32: { vec2 e=1.4/u_res; float gx=luma(T(p+vec2(e.x,0)).rgb)-luma(T(p-vec2(e.x,0)).rgb), gy=luma(T(p+vec2(0,e.y)).rgb)-luma(T(p-vec2(0,e.y)).rgb); float g=1.-smoothstep(.02,.3,length(vec2(gx,gy))*2.); float l=luma(s.rgb); float ha=mix(1.,.72+.28*step(.5,fract((p.x*asp+p.y)*150.)),step(l,.42)); s.rgb=mix(s.rgb,vec3(.97,.96,.93)*g*ha*s.a,k); break; }
  }
  o=s;
}`;

export const TRANS = `#version 300 es
precision highp float; in vec2 uv; out vec4 o;
uniform sampler2D A,B; uniform int u_n; uniform float p; uniform vec2 u_res;
${NOISE}
float ez(float x){ return x<.5?4.*x*x*x:1.-pow(-2.*x+2.,3.)/2.; }
vec4 a(vec2 q){ return texture(A,q); } vec4 b(vec2 q){ return texture(B,q); }
vec4 box(sampler2D s,vec2 q){ return any(lessThan(q,vec2(0)))||any(greaterThan(q,vec2(1)))?vec4(0,0,0,1):texture(s,q); }
vec4 dirBlur(bool second,vec2 q,vec2 d){ vec4 z=vec4(0); float j=hash(uv*u_res); for(int i=0;i<14;i++){ vec2 r=mir(q+d*((float(i)+j)/14.-.5)); z+=second?b(r):a(r); } return z/14.; }
void main(){
  vec2 q=uv,c=q-.5; float asp=u_res.x/u_res.y, e=ez(p); vec2 ca=c*vec2(asp,1.); vec4 s;
  switch(u_n){
  case 2: s=p<.5?a(q)*(1.-p*2.):b(q)*(p*2.-1.); s.a=1.; break;
  case 3: s=p<.5?mix(a(q),vec4(1),p*2.):mix(vec4(1),b(q),p*2.-1.); break;
  case 4: s=q.x<1.-e?a(q+vec2(e,0)):b(q-vec2(1.-e,0)); break;
  case 5: s=q.x>e?a(q-vec2(e,0)):b(q+vec2(1.-e,0)); break;
  case 6: s=q.y<1.-e?a(q+vec2(0,e)):b(q-vec2(0,1.-e)); break;
  case 7: s=q.y>e?a(q-vec2(0,e)):b(q+vec2(0,1.-e)); break;
  case 8: { float x=1.-e; s=q.x>x?b(q-vec2(x,0)):a(q)*(1.-.45*e*smoothstep(.35,0.,x-q.x)-.2*e); s.a=1.; break; }
  case 9: { float v=sin(p*3.14159)*.55; float x=e; s=p<.5?dirBlur(false,q+vec2(x*1.4,0),vec2(v,0)):dirBlur(true,q-vec2((1.-x)*1.4,0),vec2(v,0)); break; }
  case 10: { float v=sin(p*3.14159)*.55; float x=e; s=p<.5?dirBlur(false,q+vec2(0,x*1.4),vec2(0,v)):dirBlur(true,q-vec2(0,(1.-x)*1.4),vec2(0,v)); break; }
  case 11: { float z=p<.5?1.-e*1.5:1.+(1.-e)*.8; vec4 r=vec4(0); float j=hash(q*u_res); for(int i=0;i<12;i++){ vec2 d=mir(.5+c*z*(1.-sin(p*3.14159)*.3*(float(i)+j)/12.)); r+=p<.5?a(d):b(d); } s=r/12.; break; }
  case 12: { float z=p<.5?1.+e*1.6:1.-(1.-e)*.7; vec4 r=vec4(0); float j=hash(q*u_res); for(int i=0;i<12;i++){ vec2 d=mir(.5+c*z*(1.-sin(p*3.14159)*.3*(float(i)+j)/12.)); r+=p<.5?a(d):b(d); } s=r/12.; break; }
  case 13: { float an=(p<.5?e:e-1.)*3.6; vec4 r=vec4(0); float j=hash(q*u_res); for(int i=0;i<12;i++){ vec2 d=mir(.5+(ca*rot(an+sin(p*3.14159)*.35*((float(i)+j)/12.-.5)))/vec2(asp,1.)*(1.-sin(p*3.14159)*.3)); r+=p<.5?a(d):b(d); } s=r/12.; break; }
  case 14: s=mix(b(q),a(q),smoothstep(-.015,.015,q.x-(e*1.04-.02))); break;
  case 15: { float an=atan(ca.x,-ca.y)/6.28318; an=fract(an+1.); s=mix(b(q),a(q),smoothstep(-.004,.004,an-p*1.01)); break; }
  case 16: s=mix(b(q),a(q),smoothstep(-.01,.01,length(ca)-e*length(vec2(asp,1.))*.52)); break;
  case 17: { float x=e*.5; s=abs(c.x)<x?b(q):a(vec2(q.x+(c.x<0.?x:-x),q.y)); s.rgb*=abs(c.x)<x?1.:1.-.3*e; break; }
  case 18: { float f=fract(q.x*9.); s=f<e?b(q):a(q); break; }
  case 19: { float st=floor(p*12.); float h=hash(vec2(floor(q.y*18.),st)); float m=sin(p*3.14159); float d=(h-.5)*.5*m*step(.35,h); bool k=h*.6+.2<p; vec2 r=mir(q+vec2(d,0)); float g=.03*m; s=k?vec4(b(mir(r+vec2(g,0))).r,b(r).g,b(mir(r-vec2(g,0))).b,1.):vec4(a(mir(r+vec2(g,0))).r,a(r).g,a(mir(r-vec2(g,0))).b,1.); break; }
  case 20: { float m=1.-abs(p*2.-1.); float n=mix(220.,9.,sqrt(m)); vec2 g=vec2(n*asp,n); vec2 r=(floor(q*g)+.5)/g; s=mix(a(r),b(r),smoothstep(.4,.6,p)); break; }
  case 21: { float n=fbm(ca*4.+7.)*1.1; float d=n-p*1.25+.12; s=mix(b(q),a(q),smoothstep(0.,.02,d)); float f=smoothstep(.14,0.,abs(d-.02))*step(.001,p)*step(p,.999); s.rgb=s.rgb*(1.-smoothstep(.1,0.,d)*step(0.,d)*.7)+f*vec3(1.4,.55,.12)*sin(p*3.14159)*1.2; break; }
  case 22: { float r=length(ca); float m=sin(p*3.14159); vec2 d=normalize(ca+1e-4)*sin(r*32.-p*22.)*.03*m; s=mix(a(mir(q+d)),b(mir(q+d)),smoothstep(.25,.75,p)); break; }
  case 23: { float n=fbm(ca*2.6)+.25*fbm(ca*11.); float d=length(ca)*.75+n*.75; s=mix(b(q),a(q),smoothstep(0.,.09,d-p*1.75+.22)); break; }
  case 24: { float m=sin(p*3.14159)*.07; vec4 x=vec4(0),y=vec4(0); float w=0.; float j=hash(q*u_res)*6.283; for(int i=0;i<20;i++){ float f=float(i); float r=sqrt((f+.5)/20.)*m; vec2 d=vec2(cos(f*2.4+j),sin(f*2.4+j))*r/vec2(asp,1.); x+=a(mir(q+d)); y+=b(mir(q+d)); w+=1.; } s=mix(x,y,smoothstep(.3,.7,p))/w; break; }
  case 25: { float m=p<.5?p*2.:0., n=p<.5?0.:1.-(p-.5)*2.; float t=p*60.; vec2 d=vec2(sin(t*1.7),cos(t*2.3))*.05*n*n; s=p<.5?a(.5+c*(1.-m*m*.35)):b(mir(.5+c*(1.-n*n*.3)+d)); s.rgb+=n*n*n*.55; break; }
  case 26: { vec2 r=ca/(e*2.6+1e-3); r.y=-r.y+.12; float x=r.x*r.x+r.y*r.y-.25; float f=x*x*x-r.x*r.x*r.y*r.y*r.y; s=mix(b(q),a(q),smoothstep(-.0006,.0006,f)); break; }
  case 27: s=mix(b(q),a(q),smoothstep(-.012,.012,(q.x+q.y)*.5-(e*1.04-.02))); break;
  case 28: { vec2 g=floor(q*vec2(9.*asp,9.)); s=hash(g+3.)<p*1.02-.01?b(q):a(q); break; }
  case 29: { float m=sin(p*3.14159); float w=fbm(ca*2.+p*3.); s=mix(a(q),b(q),smoothstep(.35,.65,p)); s.rgb+=vec3(1.,.8,.52)*pow(m,1.6)*(.45+w*1.1)*smoothstep(1.2,0.,length(ca-vec2(mix(-.8,.8,p),-.2))); break; }
  case 30: { float x=1.-e; bool r=q.x>x; float w=r?1.-x:x; float u=r?(q.x-x)/max(w,1e-3):q.x/max(w,1e-3); float dep=r?(1.-u):u; float sh=1.+.35*(r?x:1.-x)*(r?u:1.-u); vec2 z=vec2(u,.5+(q.y-.5)*sh); s=r?box(B,z):box(A,z); s.rgb*=1.-.55*(r?x:1.-x); s.a=1.; break; }
  case 31: { float an=e*3.14159; float cs=abs(cos(an)); float u=c.x/max(cs,1e-3); float per=1.+u*sin(an)*.5*(p<.5?1.:-1.); vec2 z=vec2(u+.5,.5+c.y*per); s=p<.5?box(A,z):box(B,z); s.rgb*=.5+.5*cs; s.a=1.; break; }
  case 32: { float m=sin(p*3.14159); float z=1.+m*.35; vec2 qa=.5+(c+vec2(e<.5?m*.32:m*.32,0))*z*(1.+e*.3), qb=.5+(c-vec2(m*.32,0))*z*(1.+(1.-e)*.3); vec4 x=box(A,qa),y=box(B,qb); bool ia=all(greaterThan(qa,vec2(0)))&&all(lessThan(qa,vec2(1))), ib=all(greaterThan(qb,vec2(0)))&&all(lessThan(qb,vec2(1))); if(p<.5) s=ia?x*(1.-p*.3):(ib?y*(.5+p):vec4(0,0,0,1)); else s=ib?y:(ia?x*(1.5-p):vec4(0,0,0,1)); s.a=1.; break; }
  default: s=mix(a(q),b(q),ez(p));
  }
  o=vec4(min(s.rgb,vec3(1.)),s.a);
}`;
