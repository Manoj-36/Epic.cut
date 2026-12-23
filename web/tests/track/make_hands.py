# Draws the test video for following hands, tests/media/track-hands.mp4: a left and a right hand, drawn here from round
# shapes (nobody's photo), that move, cross each other and, the left one, leave the picture and come back.
# The same paths are in hands.mjs. python3 tests/track/make_hands.py tests/media/track-hands.mp4 (needs Pillow and ffmpeg)
import math,subprocess,sys
from PIL import Image,ImageDraw,ImageFilter
def hand(px=400,skin=(224,172,138)):
  S=3;n=px*S;im=Image.new('RGBA',(n,n));sh=Image.new('L',(n,n),0)
  P=lambda x,y:(x*n,y*n)
  def cap(pts,w0,w1):
    d=Image.new('L',(n,n),0);g=ImageDraw.Draw(d);k=60
    for a,b,u0,u1 in [(pts[i],pts[i+1],i/(len(pts)-1),(i+1)/(len(pts)-1)) for i in range(len(pts)-1)]:
      for q in range(k+1):
        t=q/k;x=a[0]+(b[0]-a[0])*t;y=a[1]+(b[1]-a[1])*t;w=(w0+(w1-w0)*(u0+(u1-u0)*t))*n/2;g.ellipse((x*n-w,y*n-w,x*n+w,y*n+w),fill=255)
    return d
  parts=[cap([(.5,1.05),(.5,.8)],.24,.26),cap([(.41,.74),(.40,.60)],.22,.2),cap([(.59,.74),(.6,.60)],.22,.2),cap([(.5,.74),(.5,.58)],.26,.24),
   cap([(.40,.76),(.27,.66),(.17,.55),(.11,.45)],.15,.075),cap([(.36,.55),(.325,.36),(.31,.24),(.30,.14)],.105,.07),cap([(.465,.53),(.46,.32),(.457,.18),(.455,.07)],.105,.072),cap([(.57,.54),(.59,.35),(.6,.22),(.61,.12)],.1,.068),cap([(.665,.58),(.71,.44),(.735,.34),(.755,.26)],.09,.06)]
  for m in parts:
    lay=Image.new('RGBA',(n,n),skin+(255,))
    inner=m.filter(ImageFilter.GaussianBlur(n*.02)); dark=Image.new('RGBA',(n,n),tuple(int(c*.72) for c in skin)+(255,)); lay=Image.composite(lay,dark,inner.point(lambda v:max(0,min(255,int((v-110)*1.9)))))
    im.paste(lay,(0,0),m)
  g=ImageDraw.Draw(im)
  def crease(p,q,w=.004): g.line((*P(*p),*P(*q)),fill=tuple(int(c*.66) for c in skin)+(255,),width=int(w*n))
  for a,b in [((.29,.36),(.36,.355)),((.28,.245),(.34,.24)),((.42,.32),(.5,.32)),((.42,.19),(.49,.19)),((.55,.355),(.63,.345)),((.57,.23),(.635,.22)),((.68,.45),(.75,.43)),((.705,.35),(.765,.335)),((.22,.665),(.27,.60)),((.13,.53),(.19,.49)),((.33,.62),(.62,.70)),((.34,.68),(.60,.76)),((.38,.60),(.46,.88))]: crease(a,b)
  return im.resize((px,px),Image.LANCZOS)
L=hand(400);R=L.transpose(Image.FLIP_LEFT_RIGHT)
bg=Image.new('RGB',(720,1280));px=bg.load()
for y in range(1280):
  for x in range(720): px[x,y]=(58+y//22+(x*7+y*13)%9,84+x//24,104+(x*3+y*5)%7)
def left(t): # leaves over the left rim and comes back
  k=0 if t<4 else min(1,(t-4)/.35) if t<4.8 else max(0,1-(t-4.8)/.35); k=k*k*(3-2*k)
  return (.72-.44*min(1,max(0,(t-1.5)/1.2))**2*(3-2*min(1,max(0,(t-1.5)/1.2)))-.55*k,.40+.03*math.sin(t*2.6),.62+.08*math.sin(t*1.3),8*math.sin(t*1.7))
def right(t):
  u=min(1,max(0,(t-1.5)/1.2)); return (.28+.44*u*u*(3-2*u),.56+.03*math.cos(t*2.1),.6,-7*math.sin(t*1.5))
p=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s','720x1280','-r','30','-i','-','-c:v','libx264','-pix_fmt','yuv420p','-crf','24','-movflags','+faststart',sys.argv[1]],stdin=subprocess.PIPE)
for i in range(180):
  t=i/30;o=bg.copy()
  for im,f in ((L,left),(R,right)):
    x,y,s,r=f(t);n=round(400*s);h=im.resize((n,n),Image.LANCZOS).rotate(-r,Image.BICUBIC,expand=True);o.paste(h,(round(x*720-h.width/2),round(y*1280-h.height/2)),h)
  p.stdin.write(o.tobytes())
p.stdin.close();p.wait()
