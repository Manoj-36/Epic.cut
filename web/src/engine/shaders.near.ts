// Pictures shown larger than they are, as in a close-up. Drawn plainly, the graphics chip lays straight lines between the points of a
// picture and every edge goes soft. Here an edge is followed along its direction (a stretched Lanczos kernel, after the idea of AMD's
// FSR 1, MIT licence, written anew), then made a little steeper, but never lighter or darker than the four points round it, so there
// are no halos. One pass, twelve reads for a point, only where a picture is enlarged.

/** From this enlargement on the drawing changes over, up to the second it is there in full. Below, nothing costs more than before. */
export const NEAR = [1.15, 1.45] as const;
export const nearness = (grown: number) => { const x = Math.min(1, Math.max(0, (grown - NEAR[0]) / (NEAR[1] - NEAR[0]))); return x * x * (3 - 2 * x); };
/** How much steeper, by how far apart the four points are: faint edges need more, strong ones, as in grass and gravel, would drift away
 *  from the real picture with more, and what is fainter than the noise of a camera is left. Measured on real clips (docs/effects-from-videos.md). */
const STEEP = '(.32+1.5*exp(-g/.118)*(1.-exp(-g*g*1810.)))';

// The size is asked of u_tex by name: Chrome 124 on Android 15 answers wrong for a sampler that was handed to a function.
const near = `uniform float u_near;
vec4 nearRead(sampler2D t,ivec2 p,ivec2 m){ return texelFetch(t,clamp(p,ivec2(0),m),0); }
float nearL(vec4 c){ return dot(c.rgb,vec3(.299,.587,.114)); }
vec2 nearQ(float a,float b,float c){ float g=c-a,m=max(max(abs(c-b),abs(b-a)),.004); g=min(abs(g)/m,1.); return vec2(c-a,g*g); }
vec4 near(sampler2D t,vec2 q){
  ivec2 m=textureSize(u_tex,0)-1; vec2 at=q*vec2(m+1)-.5, f=fract(at); ivec2 p=ivec2(floor(at));
  vec4 c[12]; ivec2 k[12]=ivec2[12](ivec2(0,-1),ivec2(1,-1),ivec2(-1,0),ivec2(0,0),ivec2(1,0),ivec2(2,0),ivec2(-1,1),ivec2(0,1),ivec2(1,1),ivec2(2,1),ivec2(0,2),ivec2(1,2));
  float l[12]; for(int i=0;i<12;i++){ c[i]=nearRead(t,p+k[i],m); l[i]=nearL(c[i]); }
  // The slope of the light and how much of an edge it is, from the four points round the place.
  vec4 w=vec4((1.-f.x)*(1.-f.y),f.x*(1.-f.y),(1.-f.x)*f.y,f.x*f.y);
  vec2 x=w.x*nearQ(l[2],l[3],l[4])+w.y*nearQ(l[3],l[4],l[5])+w.z*nearQ(l[6],l[7],l[8])+w.w*nearQ(l[7],l[8],l[9]);
  vec2 y=w.x*nearQ(l[0],l[3],l[7])+w.y*nearQ(l[1],l[4],l[8])+w.z*nearQ(l[3],l[7],l[10])+w.w*nearQ(l[4],l[8],l[11]);
  vec2 d=vec2(x.x,y.x); float n=length(d),e=(x.y+y.y)*.5; e*=e*.5; if(n<.002){ d=vec2(1,0); e=0.; } else d/=n;
  vec2 s=vec2(1.+(1./max(abs(d.x),abs(d.y))-1.)*e,1.-.5*e); float lob=.5-.29*e,far=1./lob;
  vec4 a=vec4(0),b=vec4(0); float A=0.,B=0.;
  for(int i=0;i<12;i++){ vec2 o=vec2(k[i])-f,v=vec2(dot(o,d),dot(o,vec2(-d.y,d.x)))*s; float r=min(dot(v,v),far),u=.4*r-1.,z=lob*r-1.; u=(1.5625*u*u-.5625)*z*z; a+=c[i]*u; A+=u; z=exp(-dot(o,o)); b+=c[i]*z; B+=z; }
  a/=A; b/=B; vec4 lo=min(min(c[3],c[4]),min(c[7],c[8])),hi=max(max(c[3],c[4]),max(c[7],c[8])); float g=nearL(hi-lo);
  return mix(texture(t,q),clamp(a+(a-b)*${STEEP},lo,hi),u_near);
}
void main(){`;
/** The same shader, reading its picture this way. */
export const nearly = (source: string) => source.replace('texture(u_tex,q)', 'near(u_tex,q)').replace('void main(){', near).replace(/precision mediump float;/, 'precision highp float;');
