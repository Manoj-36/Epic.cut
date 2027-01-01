// Effects that take somebody out of the picture and set them on a stage: plain ground, measuring lines, a light table, boxes and labels.
// The bodies follow the rules of shaders.worn.ts and read what WORN_HEAD offers.

/**
 * u_tag, u_ta: the label, white on nothing, cut close, and its width in heights. tag(q): the label over 0 to 1.
 * u_dt: boxes round details of the picture (left, top, right, bottom), empty ones all 0. mark(): a small square. read(): "x:123 y:456" from its upper left corner.
 * P(p,c,h,a): the person `h` high with the middle at c, turned by a. Q(): the same of the blurred one, for shadows. arc(): a thin dashed arc from a to b.
 * grow(): how somebody arrives: starts small at 0.22 s, there at 0.53 s. fit(): how much smaller all is on an upright picture. big(h): that high, or as high as somebody as wide as this one fits. sheet(): how large a drawing sheet is.
 */
import { pick } from './shaders.known.ts';
export const ROTO_HEAD = `uniform sampler2D u_tag; uniform float u_ta; uniform vec4 u_dt[12];
int gly(int k){ return ${pick([31599, 11415, 29671, 29647, 23497, 31183, 31215, 29257, 31727, 31695, 2728, 3022, 1040], 'k')}; }
float fill(vec2 q,vec2 a,vec2 b){ vec2 e=clamp((q-a)*u_res.y+.5,0.,1.)*clamp((b-q)*u_res.y+.5,0.,1.); return e.x*e.y; }
float line(float d,float w){ return clamp((w*.5-abs(d))*u_res.y+.5,0.,1.)*min(1.,w*u_res.y); }
float mark(vec2 q,vec2 c,float w){ return fill(q,c-w*.5,c+w*.5); }
float tag(vec2 q){ vec2 e=step(0.,q)*step(q,vec2(1)); return texture(u_tag,q).a*e.x*e.y; }
float read(vec2 q,float h,vec2 v){ q*=5./h; if(q.y<0.||q.y>=5.||q.x<0.||q.x>=52.) return 0.; int n=int(q.x/4.),g=0; float r=q.x-float(n)*4.; if(r>=3.||n==6) return 0.; if(n==0) g=10; else if(n==1||n==8) g=12; else if(n==7) g=11; else { int e=n<6?5-n:12-n,y=int(n<6?v.x:v.y); for(int i=0;i<3;i++) if(i<e) y/=10; g=y%10; } return float((gly(g)>>(14-int(q.y)*3-int(r)))&1); }
float arc(vec2 q,vec2 a,vec2 b,float f,float w){ vec2 d=b-a,n=vec2(-d.y,d.x)*sign(f),v=q-(a+b)*.5-n*.5*abs(f); float R=dot(d,d)*(.25+.25*f*f); if(abs(dot(v,v)-R)>.012||dot(q-a,n)>0.||R<1e-4) return 0.; R=sqrt(R); return line(length(v)-R,w)*step(fract(atan(v.y,v.x)*R/(w*6.)),.6); }
vec2 at(vec2 p,vec2 c,float h,float a){ float y=u_res.x/u_res.y; return vec2(u_who.x,u_who.y-u_who.w*.5)+(p-c)*vec2(y,1.)*rot(a)/vec2(y,1.)*max(u_who.w,.05)/h; }
#ifdef FAR
vec4 P(vec2 p,vec2 c,float h,float a){ return vec4(0); }
float Q(vec2 p,vec2 c,float h,float a){ return 0.; }
#else
vec4 P(vec2 p,vec2 c,float h,float a){ return M(at(p,c,h,a)); }
float Q(vec2 p,vec2 c,float h,float a){ vec2 q=at(p,c,h,a),e=step(0.,q)*step(q,vec2(1)); return B(q).a*e.x*e.y; }
#endif
float grow(float t){ return 1.-pow(1.-clamp((t-.222)/.311,0.,1.),1.5); }
float fit(){ return min(u_res.x/u_res.y*1.3,1.); }
float big(float h){ return min(h,.86*u_who.w/max(u_who.z,.05)); }
float sheet(){ return min(u_res.x/u_res.y*2.2,1.5); }
`;

const SEA = 'float x=clamp(u_who.x,.35,.65),n=1./(.22+p.y); vec2 q=vec2((p.x-x)*asp*n,log(.22+p.y)*2.6)/u_sz; float w=fbm(q*vec2(3.2,9.)+vec2(t*.12,-t*.35)),y=noise(q*vec2(9.,34.)+vec2(-t*.5,-t*.8)); vec3 g=u_c1*(.52+.62*w+.38*y); float d=noise(q*vec2(26.,60.)+vec2(t*.9,-t*1.3))*noise(q*vec2(19.,43.)+vec2(-t*1.1,t*.7)+31.); g=mix(g,u_c2,smoothstep(.5,.66,d+.16*w));';
export const ROTO: Record<string, string> = {
  plainground: `float h=big(.66)*mix(.582,1.,grow(t))*u_sz; vec4 b=vec4(u_c1,1.); over(b,P(p,vec2(.49,.5),h,0.)); s=mix(s,b,min(1.,k*2.));`,
  measured: `float f=sheet()*u_sz,g=.5*f*(t<1.4?mix(.147,.355,grow(t)):.4); vec2 q=(p-vec2(.497,.5))*vec2(asp,1.),y=abs(q); vec3 w=mix(u_c1,vec3(step(luma(u_c1),.5)),.31); vec4 b=vec4(u_c1,1.); float d=max(line(y.y-g,.0034),line(y.x-g,.0034)*smoothstep(.385,.36,y.y)); if(max(y.x,y.y)<g) d=max(d,.3*max(line(length(q)-g*.985,.003),max(max(line((q.x-q.y)*.707,.003),line((q.x+q.y)*.707,.003)),line(length(y-g*.62)-g*.16,.003)))); b.rgb=mix(b.rgb,w,d); over(b,P(p,vec2(.49,.5),1.89*g,0.)); float m=max(mark(y,vec2(g),.017*f),mark(q,vec2(0),.015*f)); b.rgb=mix(b.rgb,u_c2,m); if(t>=1.4){ float th=.017*f,tw=min(u_ta*th,1.7*g-.05*f); vec2 o=vec2(-g,g-.043*f),e=vec2(-g+tw+.05*f,g); b.rgb=mix(b.rgb,u_c2,fill(q,o,e)); b.rgb=mix(b.rgb,vec3(step(luma(u_c2),.62)),tag((q-o-vec2(.025,.013)*f)/vec2(tw,th))); } s=mix(s,b,min(1.,k*2.));`,
  closeupbox: `float f=min(asp*1.7,1.2),z=.127*f*u_sz; vec2 q=(p-.5)*vec2(asp,1.); vec4 b=vec4(u_c1,1.); vec3 w=vec3(step(luma(u_c1),.5)); float th=min(.19*f,.94*asp/max(u_ta,.1)*1.25),tw=clamp(.94*asp,u_ta*th*.8,u_ta*th*1.5); { int i=int(clamp(floor(q.y/(.23*f)+.5),-1.,1.))+1; float y=(float(i)-1.)*.23*f,x=(q.x+float(i-1)*.1*f)/tw+.5; float h=hash(vec2(floor(x*7.),float(i)+2.)),a=i==1?step(.17+.33*h,t):step(t,.13+.37*h); b.rgb=mix(b.rgb,w,a*tag(vec2(x,(q.y-y)/th+.5))); } 
#ifndef FAR
vec2 y=abs(q); if(t<.0417){ vec2 c0=(floor(q/(.05*f))+.5)*.05*f; b.rgb=mix(b.rgb,u_c2,step(.5,P(c0/vec2(asp,1.)+.5,vec2(.5),.62*f,0.).a)); } else if(t<.333) over(b,P(p,vec2(.5),.62*f,0.)); if(t>=.133){ vec2 v=q/z*.5/vec2(asp,1.)*u_who.w; vec3 a=t<.333?1.-b.rgb:t<.5?T(mir(vec2(u_who.x,u_who.y-u_who.w*.86)+v*.42)).rgb:t<.6?T(mir(vec2(u_who.x+u_who.z*.12,u_who.y-u_who.w*.6)+v*.2)).rgb:T(mir(vec2(u_who.x,u_who.y-u_who.w*.84)+v*.32)).rgb; b.rgb=mix(b.rgb,a,fill(y,vec2(-1),vec2(z))); if(t>=.333) b.rgb=mix(b.rgb,u_c2,mark(y,vec2(z+.011*f),.022*f)); }
#endif
s=mix(s,b,min(1.,k*2.));`,
  detailboxes: `vec2 S=vec2(asp,1.),q=p*S; float f=min(1.,k*1.45),L=0.,h=.0115*u_sz; vec3 z=s.rgb; for(int i=0;i<12;i++){ vec4 d=u_dt[i]; if(d.z<=d.x) break; vec2 a=d.xy*S,c=(d.xy+d.zw)*.5*S,y=abs(q-c)-c+a,g=q-a+vec2(0.,h*1.4); float o=max(y.x,y.y); if(o<.004){ z=1.-(1.-z)*(1.-u_c1*clamp(.5-o*u_res.y,0.,1.)*.55); z=mix(z,mix(u_c1,u_c2,.35),line(o,.0018)*.6); } if(g.y>=0.&&g.y<h&&g.x>=0.&&g.x<h*10.4) L=max(L,read(g,h,floor(c*1080.))*.85); vec4 e=u_dt[i==11?0:i+1]; if(e.z<=e.x) e=u_dt[0]; L=max(L,arc(q,c,(e.xy+e.zw)*.5*S,i%2==0?.22:-.3,.0026)*.6); } z=mix(z,u_c2,L); s.rgb=mix(s.rgb,z*s.a,f);`,
  detailloops: `vec2 S=vec2(asp,1.),q=p*S; float f=min(1.,k*1.45),L=0.,z0=mix(1.,fit(),.7),h=.0115*u_sz*z0; vec3 z=s.rgb; for(int i=0;i<6;i++){ vec4 d=u_dt[i]; if(d.z<=d.x) break; vec2 c=(d.xy+d.zw)*.5*S,e=clamp((d.zw-d.xy)*.5*S,vec2(.02)*z0,vec2(.05)*z0),y=abs(q-c)-e; float o=max(y.x,y.y); z=mix(z,u_c1,max(line(o,.0026),.28*step(o,0.))); vec2 g=q-c+e-vec2(0.,-e.y*2.-h*.5); float j=floor(g.y/(h*1.45)); if(j>=0.&&j<4.&&g.x>=0.&&g.x<h*10.4) L=max(L,read(g-vec2(0.,j*h*1.45),h,mod(floor(c*1080.)*(1.+j*3.),999.))*.95); if(i%2==1) continue; vec4 n=u_dt[i+1]; if(n.z<=n.x) continue; vec2 b=(n.xy+n.zw)*.5*S,v=b-c; vec2 w=q-(b+c)*.5; float l=max(length(v),.01); if(dot(w,w)>l*l*.27) continue; v/=l; vec2 u=vec2(dot(w,v)*2./l,dot(w,vec2(-v.y,v.x))*2.4/l); L=max(L,line((length(u)-1.)*l*.46,.0024)*step(fract(atan(u.y,u.x)*l*.5/.013),.6)*.75); } z=mix(z,u_c2,L); s.rgb=mix(s.rgb,z*s.a,f);`,
  whitefigure: `vec2 r0,r1,l0; float th=.034; if(asp>=1.){ r0=vec2(.06,.06); r1=vec2(.685,.93); l0=vec2(.845,.51); th=min(th,.25*asp/max(u_ta,.1)); } else { r0=vec2(.06,.045); r1=vec2(.94,.8); l0=vec2(.5,.885); th=min(th*.9,.8*asp/max(u_ta,.1)); } vec2 v=(p-r0)/(r1-r0); float ra=(r1.x-r0.x)*asp/(r1.y-r0.y); vec2 g=vec2(min(1.,ra/asp),min(1.,asp/ra)),o=vec2(clamp(u_who.x,g.x*.5,1.-g.x*.5),clamp(u_who.y-u_who.w*.5,g.y*.5,1.-g.y*.5)),m=o+(v-.5)*g; vec2 S=vec2(asp,1.),q=p*S; vec4 b=vec4(u_c1,1.); vec2 j=r0+((vec2(u_who.x-u_who.z*.53,u_who.y-u_who.w*1.02)-o)/g+.5)*(r1-r0),i=r0+((vec2(u_who.x+u_who.z*.53,u_who.y+.01)-o)/g+.5)*(r1-r0); j=max(j,r0); i=min(i,r1); float on=step(.5,t);
#ifndef FAR
float in0=fill(q,r0*S,r1*S); vec4 a=T(clamp(m,0.,1.)); a.rgb=mix(a.rgb,a.rgb*.45+u_c1*.5+.05,fill(q,j*S,i*S)*on); a.rgb=mix(a.rgb,u_c2,M(m).a*on); b=mix(b,vec4(a.rgb,1.),in0);
#endif
vec2 n=(p-l0)*S; float tw=u_ta*th,x=tag(vec2(n.x/tw,n.y/th)+.5); x=max(x,on*step(abs(n.x),tw*.5+.04)*line(n.y+th*1.15,.006)*step(.35,hash(floor(vec2(q.x*160.,3.))))); x=max(x,on*max(read(q-j*S+vec2(0.,.016),.011,floor(j*S*1080.))*.85,arc(q,vec2(i.x,j.y)*S,(l0*S)+vec2(0.,-th*2.),.35,.0022)*.55)); b.rgb=mix(b.rgb,u_c2,x); s=mix(s,b,min(1.,k*2.));`,
  halfworld: `float x=clamp(u_who.x,.35,.65);
#ifdef NEAR
vec3 g=texture(u_blur,p).rgb;
#elif !defined(FAR)
float n=${SEA.slice(33)}
#endif
#ifndef FAR
s=mix(s,vec4(g,1.),fill(vec2(p.x*asp,.5),vec2(x*asp,0.),vec2(asp+1.,1.))*min(1.,k*2.));
#endif
over(s,M(p)); s.rgb=mix(s.rgb,vec3(.93,.93,.95)*s.a,.82*step(t,.0999)*min(1.,k*1.5));`,
  oneafterother: `float f=fit(); vec2 q=(p-.5)*vec2(asp,1.); vec4 b=vec4(mix(u_c1,u_c2,.9*smoothstep(.15,1.05,length(q)/max(asp,1.)*1.3)),1.); float h=.44*f*u_sz; for(int i=6;i>=0;i--){ if(t<float(i)*.08333) continue; vec2 o=mix(vec2(.05,.8),vec2(.95,.16),float(i)/6.); b.rgb*=1.-.55*Q(p-vec2(.03/asp,.035)*f,o,h,0.); over(b,P(p,o,h,0.)); } s=mix(s,b,min(1.,k*2.));`,
  quickposes: `float y=mod(t,2.1),f=fit(); int n=y<.333?0:y<.583?1:y<.75?2:y<.917?3:4; float e=n==0?.333:n==1?.583:n==2?.75:n==3?.917:2.1,a=n==1?.17:n==2?-.52:n==4?.35:0.,z=n==1?1.05:n==2?1.1:n==3?.92:n==4?1.12:1.,h=min(.75,.6*u_who.w/max(u_who.z,.05))*u_sz*z; vec4 b=vec4(mix(u_c1,u_c2,smoothstep(.05,1.05,length((p-vec2(.35,.75))*vec2(asp,1.))/max(asp,1.)*1.2)),1.); vec2 o=vec2(.52,.5); vec4 m=vec4(0); if(y<.0833){ for(int i=0;i<16;i++) m+=P(p+vec2((float(i)-8.+hash(p*u_res))*.024,0.),o,h,a)/16.; } else { vec2 v=p; if(n==2||n==4) v.x=2.*o.x-v.x; m=P(v,o,h,a); b.rgb*=1.-.55*Q(v-vec2(.03/asp,.035),o,h,a); } over(b,m*(y>e-.0417&&n<4?.55:1.)); s=mix(s,b,min(1.,k*2.));`,
  lightdisc: `float u=min(asp,1.),n=floor(t*24.+.01),h=.8*u*u_sz; vec2 o=vec2(.53,.5),q=(p-o)*vec2(asp,1.); vec4 b=vec4(mix(u_c1,u_c2,smoothstep(.556*u-.02*u,.556*u+.02*u,length(q))),1.); float a=n<5.?-.45:-.1*pow(1.-clamp((t-.208)/.3,0.,1.),2.); if(n==1.) over(b,P(p,o+vec2(-.06,.1),h*1.7,a)); if(n==3.) over(b,P(p,o+vec2(-.1,.18),h*2.6,a)); over(b,P(p,o,h*(n<5.?.88:1.),a)); if(n==4.) b.rgb=1.-b.rgb; s=mix(s,b,min(1.,k*2.));`,
};

/** One person with a shadow, to be laid over what is there. u_at: middle, height, turn. */
export const ONE = 'vec4 m=P(p,u_at.xy,u_at.z,u_at.w); res=vec4(m.rgb,1.-(1.-.55*Q(p-vec2(.03/asp,.035)*fit(),u_at.xy,u_at.z,u_at.w))*(1.-m.a)); return;';
/** The other world of `halfworld`: soft from side to side, so it is worked out at half the width. */
export const WATER = `${SEA} res=vec4(clamp(g,0.,1.),1.); return;`;
/** Boxes on details, laid over the picture piece by piece. u_b: the detail, u_n: the next one, u_f: how the arc to it bends.
 *  u_how: 0 tint, 1 edge, 2 numbers, 3 arc of the first kind; 4 box, 5 numbers, 6 dashed ring of the second. */
export const NOTE = `vec2 S=vec2(asp,1.),q=p*S,m=(u_b.xy+u_b.zw)*.5*S; float f=min(1.,k*1.45),L=0.,h=.0115*u_sz; vec3 z=u_c2;
if(u_how<1.5){ vec2 y=abs(q-m)-m+u_b.xy*S; float o=max(y.x,y.y); if(u_how<.5){ res=vec4(u_c1*clamp(.5-o*u_res.y,0.,1.)*.55*f,0.); return; } L=line(o,.0018)*.6; z=mix(u_c1,u_c2,.35); }
else if(u_how<2.5) L=read(q-u_b.xy*S+vec2(0.,h*1.4),h,floor(m*1080.))*.85;
else if(u_how<3.5) L=arc(q,m,(u_n.xy+u_n.zw)*.5*S,u_f,.0026)*.6;
else { float z0=mix(1.,fit(),.7); h*=z0; vec2 e=clamp((u_b.zw-u_b.xy)*.5*S,vec2(.02)*z0,vec2(.05)*z0);
if(u_how<4.5){ vec2 y=abs(q-m)-e; float o=max(y.x,y.y); L=max(line(o,.0026),.28*step(o,0.)); z=u_c1; }
else if(u_how<5.5){ vec2 g=q-m+e+vec2(0.,e.y*2.+h*.5); float j=floor(g.y/(h*1.45)); if(j>=0.&&j<4.) L=read(g-vec2(0.,j*h*1.45),h,mod(floor(m*1080.)*(1.+j*3.),999.))*.95; }
else { vec2 b=(u_n.xy+u_n.zw)*.5*S,v=b-m,w=q-(b+m)*.5; float l=max(length(v),.01); v/=l; vec2 u=vec2(dot(w,v)*2./l,dot(w,vec2(-v.y,v.x))*2.4/l); L=line((length(u)-1.)*l*.46,.0024)*step(fract(atan(u.y,u.x)*l*.5/.013),.6)*.75; } }
L*=f; res=vec4(z*L,L); return;`;

/** The picture at a few cells, for finding details: 36 looks for each cell. */
export const FEW = `#version 300 es
precision highp float; in vec2 uv; out vec4 res; uniform sampler2D u_tex; uniform vec2 u_px;
void main(){ vec3 s=vec3(0); for(int y=0;y<6;y++) for(int x=0;x<6;x++) s+=texture(u_tex,uv+(vec2(x,y)-2.5)/6.*u_px).rgb; res=vec4(s/36.,1.); }`;
