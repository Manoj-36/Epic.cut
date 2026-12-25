// Flashes, blocks of colour and coloured grounds between two shots, and coloured frames and bars round one.
// The bodies follow the rules of FX and TRANS in shaders.ts. Besides, `u_opt` is which of its ways is chosen (0 the first, see WAYS in core/catalog.ts),
// and in an effect `u_left` the seconds until its end. A flash is a veil of light: V() leaves a fifth of the picture.

const V = 'vec3 V(vec3 x){ return x*.2+.8; }';
/** Square blocks in rows of twenty: g the grid, i the block, f the place in it. */
const CELLS = 'float n=20./u_sz; vec2 g=vec2(max(1.,floor(n*asp+.5)),n),i=floor(q*g),f=fract(q*g),o=(i+.5)/g;';

export const FRAME_FX: Record<string, string> = {
  // Ways: moves in and out | flash at the end | colour first | at once
  colourframe: `vec4 z=s; float x=u_opt<.5?smoothstep(0.,.4,t)*smoothstep(0.,.4,u_left):1.,m=.12*k*u_sz*x,e=1.-2.*m; float n=m*(u_opt>1.5&&u_opt<2.5?1.1:1.); vec2 g=max(vec2(e,1.-m-n),.02),v=(p-m)/g,d=.5/(u_res*g),w=smoothstep(-d,d,v)*smoothstep(-d,d,1.-v); s=mix(vec4(u_c1,1.),T(clamp(v,0.,1.)),w.x*w.y); if(u_opt>1.5&&u_opt<2.5&&t<.2) s=vec4(u_c1,1.); if(u_opt>.5&&u_opt<2.5){ if(u_left<.0668) s=z; if(u_left<.1001) s.rgb=s.rgb*.2+.8*s.a; }`,
  // Ways: moves in and out | flash at the end, first below, then above | at once
  colourbars: `float x=u_opt<.5?smoothstep(0.,.4,t)*smoothstep(0.,.4,u_left):1.,h=.45*k*u_sz*x,d=.5/u_res.y; h=min(h,.5); float b=max(smoothstep(h+d,h-d,p.y),smoothstep(h+d,h-d,1.-p.y)); vec4 z=s; s=mix(s,vec4(u_c1,1.),b); if(u_opt>.5&&u_opt<1.5){ bool lo=p.y>.5; float r=lo?u_left-.2:u_left; if(r<.1001){ if(r<(lo?.0668:.0334)) s=z; if(r>.0001) s.rgb=mix(s.rgb,s.rgb*.2+.8*s.a,b); } }`,
  // Goes under a title: the first colour, black, then the second colour stays.
  colourground: 's=mix(s,vec4(t<.4?u_c1:t<.8?vec3(.008,0.,.012):u_c2,1.),min(1.,k*1.7));',
};

export const FRAME_TRANS: Record<string, string> = {
  // Ways: hard | fading
  hardflash: 'float f=step(.02,p)*step(p,.98); if(u_opt>.5) f*=pow(max(m,0.),1.5); s=p<.5?a(q):b(q); s.rgb=mix(s.rgb,u_c1,f*u_k);',
  // Ways: the old picture | the new one | both
  negcut: 'bool h=p>.02&&p<.98&&(u_opt<.5?p<.5:u_opt<1.5?p>=.5:true); s=p<.5?a(q):b(q); if(h) s.rgb=mix(s.rgb,1.-s.rgb,u_k);',
  // Ways: a box that drops to a band | half the picture | grows until it fills the picture, then opens
  colourblock: `if(p<.02) s=a(q); else if(p>.98) s=b(q); else if(u_opt<.5){ s=p<.2?a(q):b(q); s.rgb=V(s.rgb); vec2 w=vec2(.2415,p<.8?.2485:.079)*u_sz; vec2 d=abs(q-vec2(.498,p<.8?.4975:.495)); if(d.x<w.x&&d.y<w.y) s.rgb=p<.6?u_c1:V(u_c1); } else if(u_opt<1.5){ s=p<.143?a(q):b(q); if(q.x>1.-min(.5*u_sz,.9)&&p>=.143) s.rgb=u_c1; if(p<.286) s.rgb=V(s.rgb); } else { float x=p<.5?ez(p*2.):ez(p*2.-1.); bool h=max(abs(c.x),abs(c.y))<=x*.5; s=p<.5?(h?vec4(u_c1,1.):a(q)):h?b(q):vec4(u_c1,1.); }`,
  blocksin: `${CELLS} if(p<.02) s=a(q); else if(p>.98) s=b(q); else { float y=luma(b(o).rgb),r=length((o-.5)*2.),w=noise(o*vec2(asp,1.)*3.2+4.),j=hash(i); vec2 z=fract(f*2.); vec3 t;
 if(p<.2){ float h=r*.55+w*.45-y*.25+j*.06; t=vec3(.01); if(h>.695) t=vec3(min(z.x,z.y)<.13||max(z.x,z.y)>.87?.1:.94); s=vec4(t,1.); }
 else if(p<.7){ float l=floor(q.y*4.+.5),d=p>.3&&p<.5?(hash(vec2(l,3.))-.5)*.12:0.; vec3 x=b(mir(q+vec2(d,0.))).rgb; t=vec3(luma(x)*.92); float h=noise(o*vec2(asp,1.)*6.+20.)+j*.1; if(h>.78) t=mix(t,u_c1,.21); s=vec4(t,1.); }
 else { s=b(q); float h=noise(o*vec2(asp,1.)*3.4+vec2(9.,1.))+j*.07-r*.12+(p-.7)*.15; if(h>.68){ float e=hash(floor(o*3.)+2.); t=vec3(.96); if(e>.45){ if(abs(f.y-.5)<.07&&hash(vec2(floor(q.x*g.x*.34),i.y))>.25) t=u_c1*.7; } else if(length(z-.5)<.2) t=vec3(.12); s=vec4(t,1.); } } }`,
  // Ways: cut to the next | the blocks open again
  coloursmash: `${CELLS} float r=length(o-.5)+(hash(i)-.5)*.05+(noise(o*vec2(asp,1.)*4.)-.5)*.16; if(p<.01) s=a(q); else if(p>.99) s=b(q); else { float u=p/.55,v=u<.5?.39:u<.625?.49:u<.75?.585:u<.875?.67:9.; if(p>.62&&u_opt>.5){ float w=(p-.62)/.38; s=r<(w<.35?.3:w<.55?.46:w<.8?.58:.68)?b(q):vec4(u_c1,1.); } else s=r<v?vec4(u_c1,1.):a(q); }`,
  groundflip: 's=p<.002?a(q):p>.998?b(q):vec4(p<.3333?u_c1:p<.6667?vec3(.008,0.,.012):u_c2,1.);',
};
/** The helper every transition here may use. */
export const FRAME_LIB: [string, string][] = [['V', V]];
