# Draws two tiles that tiles.mjs leaves out, Strobe trail and Left behind: the effect's own sum (engine/shaders.worn.ts, k = 1) on stills of a walking figure. Run like prep.py.
import numpy as np,io
from PIL import Image
N=960
import runpy,sys
src=open('prep.py').read().replace("exec(open('shots.py').read())","");exec(src)
C[6895956]=load(6895956);p=Image.fromarray(C[6895956]);H=round(.86*N);W=round(p.width*H/p.height);p=p.resize((W,H),Image.LANCZOS);p=p.crop(p.getchannel('A').point(lambda v:255*(v>8)).getbbox());w,h=p.size
g=ground('#c9ccd1','#8d9198').astype(np.float32)/255
def layer(x):
    L=Image.new('RGBA',(N,N));L.paste(p,(round(x*N-w/2),N-h));q=np.asarray(L,np.float32)/255;return q[...,:3]*q[...,3:],q[...,3:]
def out(a,name):
    im=Image.fromarray((a*255).clip(0,255).astype('uint8')).resize((240,240),Image.LANCZOS)
    for q in range(88,20,-5):
        b=io.BytesIO();im.save(b,'WEBP',quality=q)
        if b.tell()<11264:break
    open(f'{sys.argv[1]}/{name}.webp','wb').write(b.getvalue())
s=g*(1-.62)
for x,z in ((.9,3.15),(.74,2.15),(.58,1.15),(.42,.15)):
    c,a=layer(x);m=1-z/4.2;s=c*m+s*(1-a*m)
c,a=layer(.3);out(c+s*(1-a),'strobecopies')
s=g.copy()
for x,z in ((.88,2.95),(.66,1.95),(.44,.95)):
    c,a=layer(x);l=(c*[.299,.587,.114]).sum(2,keepdims=True);t=.55*min(1,z*.5);c=c*(1-t)+l*t;s=c+s*(1-a)
c,a=layer(.22);out(c+s*(1-a),'leftbehind')
