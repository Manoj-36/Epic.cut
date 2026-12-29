// Transitions people know by name from other editors, drawn our own way. The bodies follow the rules of TRANS in shaders.ts;
// u_k is the strength, u_opt which of its ways is chosen, u_c1 the colour (TRANS_SETS in core/catalog.ts).

/** What a camera rushing to the middle sees: ten looks along the way, `z` how much of the picture is in view, `w` how far it smears. */
const RUSH = (z: string, w: string) => `vec4 r=vec4(0); float j=hash(q*u_res); for(int i=0;i<10;i++){ vec2 d=mir(.5+c*(${z})*(1.-(${w})*(float(i)+j)/10.)); r+=p<.5?a(d):b(d); } s=r/10.;`;
export const CUTS: Record<string, string> = {
  // In towards the old picture, a flash on the cut, and the new one settles back.
  flashzoom: `float z=p<.5?1.-1.25*e:1.-(1.-e)*.6; ${RUSH('z', 'm*.32')} float f=pow(m,5.)*u_k; s.rgb=mix(s.rgb*(1.+f),u_c1,f*(.72+.28*smoothstep(1.,.1,length(ca))));`,
  // Once all the way round, closer in the middle of the turn, so that no corner shows.
  rollzoom: 'float w=u_opt<.5?1.:-1.,z=1.-m*.5; vec4 r=vec4(0); float j=hash(q*u_res); for(int i=0;i<12;i++){ vec2 d=mir(.5+(ca*rot(w*(e*6.28318+m*.5*u_k*((float(i)+j)/12.-.5))))/vec2(asp,1.)*z); r+=p<.5?a(d):b(d); } s=r/12.;',
  // The next picture comes up from the middle as a card with round corners while the old one falls back into the dark.
  pullin: 'float x=1.-pow(1.-so(p),2.),g=mix(.04,1.,x),v=smoothstep(0.,.12,p),rd=.09*(1.-so(p))*g; vec2 h=vec2(asp,1.)*.5*g,o=abs(ca)-h+rd; float d=length(max(o,0.))+min(max(o.x,o.y),0.)-rd; vec4 y=a(mir(.5+c*(1.+.22*x))); y.rgb*=1.-min(1.,x*1.3)*.85*u_k; y.rgb*=1.-.55*v*smoothstep(.09,0.,d)*step(0.,d); s=mix(y,b(clamp(.5+c/g,0.,1.)),v*smoothstep(1./u_res.y,-1./u_res.y,d)); if(p<=0.) s=a(q); if(p>=1.) s=b(q);',
  // Red comes towards us, blue goes away, and both are back when the next picture stands.
  rgbsplit: 'float k=pow(m,1.4)*u_k,g=k*.42; vec2 x=u_opt<.5?vec2(0):vec2(k*.16,0),r=mir(.5+c*(1.-g*step(u_opt,.5))+x),l=mir(.5+c*(1.+g*step(u_opt,.5))-x); s=p<.5?vec4(a(r).r,a(q).g,a(l).b,1.):vec4(b(r).r,b(q).g,b(l).b,1.); s.rgb*=1.+.18*k;',
  // Slow, wide waves run through both pictures, their slopes lit like cloth.
  wavewarp: 'float v=u_opt<.5?q.y:q.x,k=m*u_k*2.,w=sin(v*13.-p*11.)*.075+sin(v*27.+p*8.)*.02,n=cos(v*13.-p*11.); vec2 d=u_opt<.5?vec2(w,n*.012):vec2(n*.012,w); d*=k; s=mix(a(mir(q+d)),b(mir(q+d)),smoothstep(.32,.68,p+.1*m*sin(v*13.-p*11.))); s.rgb*=1.+.2*k*n;',
  // The old picture is pressed from both sides, bulges, and is gone as a line.
  squeezein: 'float w=max(1.-e,1e-4); bool v=u_opt>.5; float x=(v?c.y:c.x)/w,o=v?c.x:c.y; float bend=1.-.16*min(1.,e*3.)*(1.-4.*x*x); vec2 z=v?vec2(.5+o*bend,.5+x):vec2(.5+x,.5+o*bend); float far=abs(x)-.5; if(p<1.&&far<0.){ s=a(z); s.rgb*=1.-min(1.,e*2.5)*(.75*u_k*4.*x*x-.14*(1.-4.*x*x)); } else { s=b(mir(.5+c*(1.-.14*(1.-e)))); s.rgb*=1.-(1.-e)*.35-.45*(1.-e)*u_k*smoothstep(.16,0.,far*w); }',
  // It breaks along the middle, the halves leave, and the next picture comes nearer behind them.
  splitapart: 'vec2 n=u_opt<.5?vec2(0,1):u_opt<1.5?vec2(1,0):normalize(vec2(.42,1.)); float d=dot(ca,n),x=e*(.5*dot(vec2(asp,1.),abs(n))+.02),sd=d<0.?-1.:1.; float in_=x-abs(d); vec2 z=q-sd*x*n/vec2(asp,1.); if(p>0.&&in_>0.){ s=b(mir(.5+c*(1.-.16*(1.-e)))); s.rgb*=1.-.7*(1.-e)*u_k; s.rgb*=1.-.6*u_k*(1.-e)*smoothstep(.1,0.,in_); } else s=a(z); if(p>0.&&p<1.) s.rgb+=.35*smoothstep(2.5/u_res.y,0.,abs(in_))*smoothstep(0.,.1,m);',
  // The camera is struck: jolts that grow to the cut and die away after it, colours apart.
  rgbshake: 'float st=floor(p*22.),f=fract(p*22.),k=pow(m,1.3)*u_k*2.; vec2 h=vec2(hash(vec2(st,3.)),hash(vec2(st,7.)))-.5,h2=vec2(hash(vec2(st+1.,3.)),hash(vec2(st+1.,7.)))-.5,d=mix(h,h2,f*f*(3.-2.*f))*k*.2; float tn=d.x*.5; vec2 z=(ca*rot(tn))/vec2(asp,1.)*(1.-k*.12)+.5+d,g=d*.35+vec2(.018,0.)*k; s=p<.5?vec4(a(mir(z+g)).r,a(mir(z)).g,a(mir(z-g)).b,1.):vec4(b(mir(z+g)).r,b(mir(z)).g,b(mir(z-g)).b,1.);',
  // The next picture swings in from above, hung on its corner, and comes to rest.
  swingin: 'float an=-1.75*cos(p*8.6)*pow(1.-p,1.7)*mix(1.,.5,smoothstep(.1,.5,p)); vec2 h=vec2(-.5*asp,-.5),z=((ca-h)*rot(an)+h)/vec2(asp,1.)+.5; vec2 w=abs(z-.5)-.5; float d=max(w.x*asp,w.y),x=smoothstep(0.,.35,p); s=a(.5+c*(1.-.1*x)); s.rgb*=1.-.45*x*u_k; if(d>0.) s.rgb*=1.-.5*smoothstep(.12,0.,d)*x; s=mix(s,b(clamp(z,0.,1.)),smoothstep(1./u_res.y,-1./u_res.y,d)*smoothstep(0.,.02,p)); if(p<=0.) s=a(q); if(p>=1.) s=b(q);',
  // Stars light up in three depths, each turns the picture round it over to the next one, and they go out.
  sparkledust: 'float w=0.,g=0.; vec3 l=vec3(0); for(int i=0;i<4;i++){ float n=(3.+float(i)*float(i)*1.7)/u_sz; vec2 z=ca*rot(.5*float(i))*n+float(i)*7.3,id=floor(z),o=vec2(hash(id+3.),hash(id+11.)); float h=hash(id+float(i)*5.),on=step(.35,hash(id+17.))*(.45+.55*hash(id+23.)); vec2 d=fract(z)-.5-(o-.5)*.34; float x=clamp(p*1.7-h*.7,0.,1.),b=sin(x*3.14159); b*=b*on; float r=length(d),f=smoothstep(.34,0.,r); float st=1.3*.0005/(abs(d.x*d.y)+.0005)*f*f*f+.9*exp(-r*r*260.)+.1*f*f; l+=mix(vec3(1),u_c1,min(1.,r*5.))*st*b*1.4; w+=st*b; } s=mix(a(q),b(q),smoothstep(.36,.64,p+.22*min(w,1.)*m)); s.rgb=s.rgb*(1.+.25*m)+l*smoothstep(0.,.08,m)*(1.-.35*s.rgb);',
  // Closer in three quick steps, then the next picture opens in three.
  stepzoom: `float x=p*6.,n=min(floor(x),5.),v=clamp((x-n)*1.6,0.,1.),f=v*v*(3.-2.*v); float z=n<3.?exp2(-(n+f)*.62):exp2(-(5.-n+1.-f)*.62*.8); ${RUSH('z', 'm*1.6*v*(1.-v)')}`,
};
