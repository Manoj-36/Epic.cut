// Effects on the whole picture as creators explain them in their videos: long shutters, negatives, one-sided smears, a figure before
// a round light, a band of colour, hard white light, bold ink and a dash into a close-up. The bodies follow the rules of FX in shaders.ts.
// How each was measured is in docs/effects-from-videos.md.

/**
 * u_was, W(): eight earlier pictures of the clip, small, in rows of four; u_wc: their corner in it, and age in steps, below 0 when missing. u_wk: 1 when there are any to come.
 * u_man, u_fig: the person alone, and whether an outline is there at all.
 */
export const LENS_HEAD: Record<string, string> = {
  macrodash: 'uniform vec4 u_seen;\n',
  openshutter: 'uniform sampler2D u_was; uniform vec3 u_wc[8]; uniform float u_wk;\nvec4 W(int i,vec2 p){ return texture(u_was,(clamp(p,.003,.997)+u_wc[i].xy)*vec2(.25,.5)); }\n',
  backlit: 'uniform sampler2D u_man; uniform float u_fig;\n',
};

export const LENS: Record<string, string> = {
  // What moves smears over its last third of a second. What stands still differs from its past by nothing, and there the sharp picture itself stays.
  openshutter: `if(u_wk<.5){ vec4 a=vec4(0); for(int i=0;i<6;i++) a+=T(mir(p+vec2((float(i)/5.-.5)*.14*u_sz,0.)))/6.; s=mix(s,a,min(1.,k*1.5)); } else {
 vec4 a=s,l=vec4(0); float n=1.; vec3 v=vec3(0); vec2 e=vec2(.0035/asp,.0035); l=(T(p+e)+T(p-e))*.5;
 for(int i=0;i<8;i++) if(u_wc[i].z>=0.){ vec4 w=(W(i,p+e)+W(i,p-e))*.5; a+=w; v=max(v,abs(w.rgb-l.rgb)); n+=1.; }
 a/=n; s=mix(s,a,smoothstep(.05,.13,max(v.r,max(v.g,v.b)))*min(1.,k*1.7)); }`,
  dragshutter: `float g=min(1.,k*1.45)*smoothstep(0.,.085,t+.012),w=.58*u_sz*g; vec4 a=vec4(0); float q=0.,j=hash(p*u_res)-.5; for(int i=0;i<30;i++){ float f=(float(i)+j)/29.-.5,m=1.-.55*abs(f)*2.; vec2 o=mir(p+vec2(w*f,-w*f*asp*.07)); a+=(g<.5?T(o):B(o))*m; q+=m; } s=a/q;`,
  tintneg: `float l=luma(s.rgb/max(s.a,.001)),x=smoothstep(.055,.385,l); vec3 a=mix(u_c1,u_c2,vec3(x,pow(x,1.45),pow(x,1.45))); a*=1.-vec3(.93,.86,.83)*smoothstep(.42,.97,l); s.rgb=mix(s.rgb,a*s.a,min(1.,k*1.7));`,
  filmneg: `float l=.13+.84*pow(1.-luma(s.rgb/max(s.a,.001)),2.8); s.rgb=mix(s.rgb,(vec3(l)+vec3(.004,-.008,.016))*s.a,min(1.,k*1.7));`,
  sidemelt: `float n=floor(t/2.4),u=fract(t/2.4)*2.4,d=mod(n,2.)<.5?1.:-1.,on=(n<.5?1.:smoothstep(0.,.07,u))*(1.-smoothstep(2.33,2.4,u))*min(1.,k*1.5),w=.44*clamp(u_sz,.5,1.9),x=(d>0.?p.x:1.-p.x)-(1.-w); if(x>0.){ float q=x/w,h=smoothstep(0.,.4,q)*on,y=1.-w+x*(1.-.42*h),r=(.12+.27*q)*h; vec4 a=vec4(0); float j=(hash(p*u_res)-.5)*.1; for(int i=0;i<18;i++){ float f=(float(i)+j)/17.-.45,z=y+r*f; z=max(z,(1.-w)*.97); vec2 o=mir(vec2(d>0.?z:1.-z,p.y)); a+=mix(T(o),B(o),h); } s=mix(s,a/18.,smoothstep(0.,.05,h)); }`,
  upsmear: `vec3 v=vec3(0),b=v,g=min(s.rgb,B(p).rgb); float e=.17*u_sz,q=0.; for(int i=1;i<=11;i++){ float f=float(i)/11.,m=1.-f; vec2 o=vec2(p.x+e*f*.12/asp,min(p.y+e*f,1.)); vec3 h=max(g-(i<4?T(o):B(o)).rgb-.1,0.)*1.11*m; v=max(v,h); b+=h; q+=m; } b/=q; s.rgb-=mix(v,b,.7)*min(1.,k*1.6);`,
  backlit: `float l=luma(B(p).rgb),h=luma(s.rgb),m=mix(1.-smoothstep(.17,.34,mix(h,l,.75)),texture(u_man,p).a,u_fig),r=length(c*vec2(asp,1.)),R=u_sz*min(1.,asp*.78+.12),g=smoothstep(.635*R,.37*R,r); vec3 a=mix(u_c2*vec3(.66,.84,.8),u_c1*mix(1.,.72+.5*h,1.-u_fig),g); a=mix(a,u_c2,smoothstep(.12,.88,m)); s.rgb=mix(s.rgb,a*s.a,min(1.,k*1.7));`,
  colourband: `float l=luma(s.rgb/max(s.a,.001)),K=min(1.,k*1.7),f=t*24.,w=.1475*u_sz,y=abs(p.y-.4825)-w,x=1.-smoothstep(0.,1.,f/4.2)*1.02+.02; vec3 g=vec3(l)+vec3(.004,-.007,.013)*smoothstep(0.,.1,l); g*=1.-.55*smoothstep(3.2,4.,f)*(1.-smoothstep(6.6,7.4,f)); vec3 b=l<.36?u_c1*l/.36:mix(u_c1,u_c2,(l-.36)/.64); float e=.75/u_res.y; g=mix(g,b,smoothstep(e,-e,y)*step(x,p.x)); s.rgb=mix(s.rgb,g*s.a,K);`,
  whitebloom: `float l=luma(s.rgb/max(s.a,.001)),b=luma(B(p).rgb),v=smoothstep(.17,.64,l+max(0.,b-.34)*.42*u_sz); v=1.-(1.-v)*(1.-clamp((b-.42)*.95*u_sz,0.,.6)); s.rgb=mix(s.rgb,(mix(vec3(.036,.026,.05),vec3(.996,.988,.993),v))*s.a,min(1.,k*1.7));`,
  boldink: `float l=luma(s.rgb/max(s.a,.001)),f=t*30.; vec3 q=s.rgb/max(s.a,.001),a; float v=smoothstep(.1,.62,l); if(f<1.95) a=vec3(smoothstep(.08,.75,l)); else { if(f<4.95) v=1.-v; a=v<.42?mix(vec3(.024,.008,.03),u_c1,smoothstep(.06,.42,v)):mix(u_c1,u_c2,smoothstep(.42,.72,v)); a=mix(a,vec3(1.),smoothstep(.93,1.,v)*.8); a=mix(a,vec3(l*l*.9+l*.35),smoothstep(.05,.11,q.r-q.b)*smoothstep(.27,.2,q.r-q.b)*smoothstep(.12,.3,l)*smoothstep(.8,.6,l)*step(4.95,f)*.9); vec2 z=p*vec2(asp,1.)*vec2(26.,150.),o=floor(z); float g=hash(floor(o/vec2(3.,9.))+3.),e=hash(o+7.); if(f>4.95) a=mix(a,vec3(.86,.84,.85),step(.62,g)*step(.55,e)*step(fract(z.y),.3)*step(.25,hash(floor(vec2(z.x*9.,o.y))))*(1.-smoothstep(.06,.22,v))*.55); } s.rgb=mix(s.rgb,a*s.a,min(1.,k*1.7));`,
  macrodash: `vec2 o=vec2(.5,asp*u_seen.z<u_seen.w?.34:.41),c0=p-o; float a=min(t,.5),u=clamp((t-.5)/.16,0.,1.),h=max(0.,t-.66),G=log(mix(1.6,4.2,min(1.,k*1.45))),z=exp(min(1.,k*1.45)*.28*a+G*pow(u,2.1)*.97+.03*min(h,6.)); float b=smoothstep(.6,.85,u)*step(u,.999); if(b<=0.) s=T(o+c0/z); else { vec4 m=vec4(0); float j=hash(p*u_res); for(int i=0;i<12;i++) m+=T(o+c0/z*(1.-b*.3*(float(i)+j)/12.)); s=m/12.; } float w=max(1.,asp)*.75*pow(u,2.2)*step(.1,u)*step(u,.999); vec2 d=abs(c0*vec2(asp,1.)); if(max(d.x,d.y)<w) s.rgb=s.a-s.rgb; if(u_opt>.5&&t>=.66){ float y=smoothstep(.385,.395,abs((p.y-u_seen.y)/u_seen.w-.5)); if(y>0.){ vec4 m=vec4(0); for(int i=0;i<24;i++){ float f=float(i)+.5,r=.075*u_seen.w*sqrt(f/24.),a=f*2.39996; m+=T(o+(c0+r*vec2(cos(a)/asp,sin(a)))/z); } s=mix(s,m/24.,y*min(1.,k*2.)); } }`,
};

/** The smear of `dragshutter` in two steps, a short one and a long one over it, together 64 readings for 16. u_dg: the way, u_fall: how much less the ends count. */
export const DRAG = 'vec4 a=vec4(0); float q=0.; for(int i=0;i<8;i++){ float f=(float(i)+.5)/8.-.5,m=1.-u_fall*abs(f)*2.; a+=T(mir(p+u_dg*f))*m; q+=m; } res=a/q;';
