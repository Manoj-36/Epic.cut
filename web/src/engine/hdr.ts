// Videos an iPhone records in HDR. Chrome turns their frames into ordinary colours when they become a texture. Safari hands
// the bare numbers over, read with the rule for ordinary video: pale and dull. Here they are turned by our own rule.
import type { Img } from './compositor.ts';

/** Only Safari's engine, on whatever it runs. */
const SAFARI = typeof navigator !== 'undefined' && /AppleWebKit/.test(navigator.userAgent) && !/Chrom|Android|Edg/.test(navigator.userAgent);
/** 1: HLG, as iPhones record. 2: PQ. 0: an ordinary frame, or a browser that has turned it already. */
export const rawHdr = (img: Img | null): number => { if (!SAFARI || typeof VideoFrame === 'undefined' || !(img instanceof VideoFrame)) return 0; const t = img.colorSpace?.transfer as string | null; return t === 'hlg' ? 1 : t === 'pq' ? 2 : 0; };

/** White on paper (203 nits) comes out at about 90%, as in the phone's own ordinary videos. What is brighter is pressed together above it. */
export const HDR = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D u_tex; uniform float u_kind;
vec3 hlg(vec3 e){ return mix(e*e/3.,(exp((e-.55991073)/.17883277)+.28466892)/12.,step(.5,e)); }
vec3 pq(vec3 e){ vec3 p=pow(e,vec3(1./78.84375)); return pow(max(p-.8359375,0.)/(18.8515625-18.6875*p),vec3(1./.1593017578))*10.; } // in thousands of nits
void main(){
  vec3 c=texelFetch(u_tex,ivec2(gl_FragCoord.xy),0).rgb;
  // Back to brightness and colour difference by the rule it was read with, then forward by its own.
  float y=dot(c,vec3(.2126,.7152,.0722)), u=(c.b-y)/1.8556, v=(c.r-y)/1.5748;
  vec3 e=clamp(vec3(y+1.4746*v,y-.16455313*u-.57135313*v,y+1.8814*u),0.,1.), l;
  if(u_kind<1.5){ l=hlg(e); l*=pow(max(dot(l,vec3(.2627,.678,.0593)),1e-5),.2); } else l=pq(e);
  l=max(vec3(1.660491*l.r-.587641*l.g-.072850*l.b,-.124550*l.r+1.132900*l.g-.008349*l.b,-.018151*l.r-.100579*l.g+1.118730*l.b),0.)/.203;
  float m=max(max(l.r,l.g),max(l.b,1e-5)), k=.5, t=m<k?m:k+(1.-k)*(1.-exp((k-m)/(1.-k))); l*=t/m;
  o=vec4(mix(l*12.92,1.055*pow(max(l,1e-6),vec3(1./2.4))-.055,step(.0031308,l)),1.);
}`;
