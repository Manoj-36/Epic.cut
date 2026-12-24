// Layouts made of details of the picture: a row of small crops, the same row along drawn curves, and a sign built from squares.
// The bodies follow the same rules as FX in shaders.ts. Lengths count in widths of the picture, so a square is a square in every shape.

/** What the sign is made of: a quarter of it, from the middle outwards, as numbers whose bits are the squares of a row. */
const SIGN = [0b101011, 0b010110, 0b101101, 0b110011, 0b011110, 0b001001];
/** The pieces the layouts share. bx: a box with sharp but smooth edges, dg: one of the digits 1 to 9, 3 by 5 squares. */
export const LAYOUT_LIB: [string, string][] = [
  ['bx', 'float bx(vec2 q,vec2 a,vec2 b,float e){ vec2 v=clamp((q-a)/e+.5,0.,1.)*clamp((b-q)/e+.5,0.,1.); return v.x*v.y; }'],
  ['dg', 'float dg(int n,vec2 q){ if(q.x<0.||q.y<0.||q.x>=3.||q.y>=5.) return 0.; int g=n==0?31599:n==1?11415:n==2?29671:n==3?29647:n==4?23497:n==5?31183:n==6?31215:29257; return float((g>>(14-int(q.x)-3*int(q.y)))&1); }'],
];
/** k: how many crops (row) or how deep the arcs hang (curve). Every crop stands 1.25 s, then the slope of the row turns over, from the left to the right. */
const row = (curve: boolean) => `float e=1./u_res.x,H=1./asp; vec2 q=vec2(p.x,p.y*H); float z=min(u_sz,1.42); int n=${curve ? '5' : 'int(clamp(floor(2.5+k*4.2),3.,7.))'}; float N=float(n)-1.;
float w=.33*z,L=.5-w,R=.5+w,q5=min(1.35,5./float(n))*z,s0=.135*q5,s1=.19*q5,cy=H*.5+.045*z,T0=1.96,m=floor(t/T0),u=t-m*T0; vec2 cut=.3*vec2(min(1.,H),min(1.,asp)); bool even=mod(m,2.)<.5;
vec3 a=u_c1*u_two; float ink=0.,dark=0.,top=9.,low=-9.,got=0.,num=0.; vec2 at=vec2(0),A=vec2(0); float v0=smoothstep(0.,1.,clamp((u-1.25-.066*N)/.45,0.,1.)); v0=even?v0:1.-v0; float sl=mix(s0,s1,v0);
for(int i=0;i<7;i++){ if(i>=n) break; float f=float(i)/N,v=smoothstep(0.,1.,clamp((u-1.25-.066*float(i))/.45,0.,1.)); v=even?v:1.-v; float d=mix(1.-f,f,v),s=mix(s0,s1,d*d*(3.-2.*d)),x=L+(R-L-sl)*f,y=cy+(d-.5)*.115*z; vec2 b=vec2(x,y); if(i==0) A=b; top=min(top,y-s); low=max(low,y);
if(got<.5&&bx(q,b-vec2(0,s),b+vec2(s,0),e)>.5){ got=1.; vec2 r=(q-b+vec2(-s*.5,s*.5))/s; float g=float(i)*2.4+.5; at=vec2(.5)+vec2(.27*cos(g),.25*sin(g))+r*cut; }
float h=.0066; for(int j=0;j<4;j++){ vec2 o=b+vec2(j%2==0?0.:s,j<2?0.:-s); ink=max(ink,bx(q,o-h,o+h,e)); if(j==0) dark=max(dark,1.-smoothstep(.0022,.0022+e,length(q-o))); }
float bo=bx(q,b-vec2(0,s)-.001,b+vec2(s,0)+.001,e)-bx(q,b-vec2(0,s)+.001,b+vec2(s,0)-.001,e); ink=max(ink,bo*.8);
vec2 l=(q-b+vec2(0,s+.03))/.0034; num=max(num,dg(0,l)); num=max(num,dg(i+1,l-vec2(4,0)));
if(i>0){ float up=mix(-1.,1.,v0),X=(q.x-A.x)/(b.x-A.x),dy=(b.y-A.y),de=${curve ? 'f*.16*z*(.4+k)' : 'f*.07*z'}*up; if(X>0.&&X<1.){ float Y=A.y+dy*X+de*4.*X*(1.-X),g=(dy+de*4.*(1.-2.*X))/(b.x-A.x); num=max(num,(1.-smoothstep(.0007,.0007+e,abs(q.y-Y)/sqrt(1.+g*g)))*${curve ? '.75' : '.5'}*(1.-got*.4)); } } }
if(got>.5) a=T(clamp(at,0.,1.)).rgb;
float da=step(.42,fract(q.y/.0135))*(bx(q,vec2(L-.0008,H*.1),vec2(L+.0008,H*.9),e)+bx(q,vec2(R-.0008,H*.1),vec2(R+.0008,H*.9),e))+step(.42,fract(q.x/.0135))*(bx(q,vec2(0,top-.0008),vec2(1,top+.0008),e)+bx(q,vec2(0,low-.0008),vec2(1,low+.0008),e));
a=mix(a,mix(u_c1,u_c2,.62),clamp(max(num,da*.8*(1.-got)),0.,1.)); a=mix(a,u_c2,ink); a=mix(a,vec3(.05),dark); s=mix(s,vec4(a,1),min(1.,k*8.));`;

export const LAYOUTS: Record<string, string> = {
  detailrow: row(false),
  detailcurve: row(true),
  // The squares come from the middle outwards in a third of a second, each at once, and then stand.
  squaresign: `float e=1./u_res.x,g=.034*u_sz*min(1.,asp*1.45); vec2 q=vec2(p.x-.5,(p.y-.5)/asp),o=abs(q/g); vec2 i=vec2(floor(o.x+.5),floor(o.y)); vec3 a=u_c2*u_two;
vec2 v=vec2(p.x-.5,(p.y-.5)/asp)/.073,d=(fract(v)-.5)*.073; a=mix(a,mix(u_c2,vec3(.25),.75),1.-smoothstep(.0016,.0016+e,length(d)));
if(i.x<6.&&i.y<6.){ int r=int(i.y),b=${SIGN.map((n, j) => (j < 5 ? `r==${j}?${n}:` : n)).join('')}; if(((b>>(5-int(i.x)))&1)==1&&t*30.+.5>=floor((i.x+i.y)*.9)) a=u_c1; }
s=mix(s,vec4(a,1),min(1.,k*8.));`,
};
