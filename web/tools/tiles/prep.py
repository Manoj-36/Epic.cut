# Makes the shots tiles.mjs draws on: cuts the people out of the photos (src/NAME.jpg, outline src/NAME.png, both by the number in shots.py) and sets them on plain grounds. Run in a folder with src/ and media/; shots.py beside it. Photos: previews/sources.json.
import json,numpy as np,subprocess,sys
from PIL import Image,ImageFilter
N=960
def load(i):
    B=1
    im=Image.open(f'src/{i}.jpg').convert('RGB');a=np.asarray(Image.open(f'src/{i}.png').convert('L'),np.float32)/255;x=np.asarray(im,np.float32)
    if i==7654749:
        h,w=a.shape;Y,X=np.mgrid[0:h,0:w];X=X/w;Y=Y/h;l=x.mean(2);m=((X<.36)&(Y<.66)&(l>125))|((X>.72)&(Y<.12)&(l>110));m=np.asarray(Image.fromarray((m*255).astype('uint8')).filter(ImageFilter.MaxFilter(13)).filter(ImageFilter.GaussianBlur(4)),np.float32)/255;a=a*(1-m)
    a=np.clip((a-.06)/.88,0,1);b=lambda v,r:np.asarray(Image.fromarray((v/B).clip(0,255).astype('uint8')).filter(ImageFilter.BoxBlur(r)),np.float32)*B
    c=np.where(a>.97,255,0).astype(np.float32);w=b(c,14)/255+1e-3;f=np.stack([b(x[...,k]*c/255,14)/w for k in range(3)],2);k=np.clip(w*6,0,1)*(1-a)*.85;x=x*(1-k[...,None])+f*k[...,None]
    return np.dstack([x,a*255]).clip(0,255).astype('uint8')
def ground(c,d):
    Y,X=np.mgrid[0:N,0:N]/N;r=np.hypot(X-.5,Y-.42)/.8;c,d=[np.array([int(h[i:i+2],16) for i in (1,3,5)],np.float32) for h in (c,d)];return c*(1-r[...,None].clip(0,1))+d*r[...,None].clip(0,1)
C={}
def shot(name,i,c,d,z,cx,top,flip=False,eye=None,face=None,lift=1):
    """z: height of the photo in frames; cx, top: where the photo's middle and top lie."""
    if i not in C:C[i]=load(i)
    p=Image.fromarray(C[i]);p=p.transpose(Image.FLIP_LEFT_RIGHT) if flip else p;H=round(z*N);W=round(p.width*H/p.height);p=p.resize((W,H),Image.LANCZOS)
    L=Image.new('RGBA',(N,N));L.paste(p,(round(cx*N-W/2),round(top*N)));q=np.asarray(L,np.float32);a=q[...,3:]/255;g=ground(c,d);rgb=q[...,:3];rgb=255*(rgb/255)**(1/lift)
    Image.fromarray((rgb*a+g*(1-a)).clip(0,255).astype('uint8')).save(f'media/{name}.jpg',quality=94)
    Image.fromarray((a[...,0]*255).astype('uint8')).resize((512,512),Image.LANCZOS).tobytes();open(f'media/{name}.cells','wb').write(Image.fromarray((a[...,0]*255).astype('uint8')).resize((512,512),Image.LANCZOS).tobytes())
    if eye:
        P=lambda u,v:((cx+((1-u if flip else u)-.5)*W/N),top+v*H/N);(ax,ay),(bx,by)=sorted([P(*eye[0]),P(*eye[1])]);d=np.hypot(bx-ax,by-ay);r=np.arctan2(by-ay,bx-ax);fx,fy=P(*face[:2])
        row=lambda x,y,w,h:[[v for t in (0,6) for v in (t,round(x,4),round(y,4),round(w,4),round(h,4),round(float(r),4),1)]]
        json.dump({'from':0,'to':6,'eyes':row((ax+bx)/2,(ay+by)/2,d/.504,d*.6),'face':row(fx,fy,face[2]*W/N,face[3]*H/N)},open(f'media/{name}.face.json','w'))
def plain(name,i,x,y,s):
    im=Image.open(f'src/{i}.jpg').convert('RGB');k=round(s*min(im.size));x=round(x*im.width-k/2);y=round(y*im.height-k/2);im.crop((x,y,x+k,y+k)).resize((N,N),Image.LANCZOS).save(f'media/{name}.jpg',quality=94)
exec(open('shots.py').read())
plain('lantern',347321,.5,.5,1)
# An open hand in the snow, darker, so that light in it can be seen.
plain('snowhand',10005804,.64,.5,1);im=Image.open('media/snowhand.jpg').point(lambda v:int(255*(v/255)**1.35*.62));im.save('media/snowhand.jpg',quality=94)
json.dump({'from':0,'to':6,'right':[[v for t in (0,6) for v in (t,.80,.41,.13,.13,0,1)]]},open('media/snowhand.face.json','w'))
