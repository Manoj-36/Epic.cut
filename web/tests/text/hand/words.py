# Practice words for the net in src/ai/text/hand.ts, as the second look would cut them out: words.py HOW_MANY SEED FONTS OUT.npz
import glob,re,random,sys,numpy as np
from PIL import Image,ImageDraw,ImageFont,ImageFilter
R=random.Random(int(sys.argv[2])); N=int(sys.argv[1]); np.random.seed(int(sys.argv[2])); H,W=28,96
fs=sorted(glob.glob(sys.argv[3]+'/*')); by={}
for f in fs:
    m=re.search(r'/(\w+)--(.*)-latin-(\d+)-(\w+)\.woff2',f); w=int(m[3]); k=(m[1],0 if w<=300 else 1 if w<=500 else 2,m[4]=='italic'); by.setdefault(k,[]).append((f,m[2]))
P={('sans',0):.17,('sans',1):.27,('sans',2):.3,('serif',0):.03,('serif',1):.08,('serif',2):.15}
WORDS="the money and that with have this will your from they know want been good much some time very when come here just like long make many more only over such take than them well were what home hand high keep last left life live look love made most move must name need next open part place play point read right run said same say see seem she show side small sound still such sure tell think three too turn two under use walk water way week why word work world would write year yes you young day best never again food girl great light night city dream start stop real big new old hot red blue free fast win game team".split()
SH="i a 1 2 3 4 5 6 7 8 9 0 is it in on up we he us me my no go do so to of at by or if as an be 10 24 am ok".split()
C={}
def font(f,s):
    k=(f,s)
    if k not in C:
        if len(C)>400: C.clear()
        C[k]=ImageFont.truetype(f,s)
    return C[k]
X=np.zeros((N,H,W),np.uint8); Y=np.zeros((N,3),np.uint8); ks=list(P); n=0
while n<N:
    k=R.choices(ks,[P[q] for q in ks])[0]; it=R.random()<.16
    l=by.get((*k,it))
    if not l: continue
    fam=R.choice(l); w=R.choice(SH) if R.random()<.45 else R.choice(WORDS)
    c=R.random(); w=w.upper() if c<.12 else w.capitalize() if c<.2 else w
    s=R.choice([14,18,24,32,44,60,90]); f=font(fam[0],s); b=f.getbbox(w); w0,h0=b[2]-b[0],b[3]-b[1]
    if w0<2 or h0<4: continue
    p=8; im=Image.new('L',(w0+2*p,h0+2*p)); ImageDraw.Draw(im).text((p-b[0],p-b[1]),w,font=f,fill=255)
    q=h0/28
    if R.random()<.7: im=im.filter(ImageFilter.GaussianBlur(R.uniform(.2,1.1)*max(.5,min(1.3,q))))
    a=np.asarray(im,np.float32)/255
    if R.random()<.6: a=np.clip((a-.5)*R.uniform(.9,2.2)+.5+R.uniform(-.14,.14),0,1)
    if R.random()<.5: # uneven ground and noise
        g=np.asarray(Image.fromarray((np.random.rand(3,6)*255).astype(np.uint8)).resize((a.shape[1],a.shape[0]),2),np.float32)/255; a=np.clip(a+(g-.6)*R.uniform(0,.5)*(1-a)*(R.random()<.5)+(np.random.rand(*a.shape)-.5)*R.uniform(0,.35),0,1)
    if R.random()<.12: # partly gone
        x=R.randrange(a.shape[1]); y=R.randrange(a.shape[0]); a[y:y+a.shape[0]//4,x:x+a.shape[1]//4]=0
    y0,y1,x0,x1=p,p+h0,p,p+w0; j=max(1,h0//14); y0+=R.randint(-j,j);y1+=R.randint(-j,j);x0+=R.randint(-j,j);x1+=R.randint(-j,j); y0=max(0,y0);x0=max(0,x0); a=a[y0:y1,x0:x1]
    if min(a.shape)<2: continue
    m=max(2,round(a.shape[1]*28/a.shape[0]*R.uniform(.94,1.06))); z=np.asarray(Image.fromarray((a*255).astype(np.uint8)).resize((m,28),Image.BOX if a.shape[0]>28 else Image.BILINEAR))
    if m>W: o=R.randint(0,m-W) if R.random()<.5 else (m-W)//2; z=z[:,o:o+W]; X[n]=z
    else: o=(W-m)//2; X[n,:,o:o+m]=z
    Y[n]=(k[0]=='serif',k[1],it); n+=1
np.savez(sys.argv[4],X=X,Y=Y)
