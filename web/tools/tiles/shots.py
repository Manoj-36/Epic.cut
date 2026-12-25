G=('#c9ccd1','#8d9198')
shot('clone',6895956,*G,.98,.5,.06)
shot('body',6313330,'#c6c9ce','#9a9fa8',.98,.5,.06)
shot('bodydark',6313330,'#39415a','#12141f',.98,.5,.06)
E=dict(eye=((.282,.467),(.417,.461)),face=(.35,.48,.235,.56))
shot('eyes',2041509,'#5fa9e6','#2f74bd',1.45,.77,-.17,**E)
shot('blue',2041509,'#4c9be0','#1f62ad',1.12,.68,-.02,**E)
shot('pink',6313330,'#ff9cc4','#ee5f9b',1.3,.5,-.06)
shot('red',2164710,'#8fcbff','#4a9be8',1.35,.38,-.17,lift=1.25)
shot('gold',6664097,'#8f7bff','#5a3fd6',1.0,.53,.02,lift=1.15)
shot('curls',5117622,'#ffd257','#f5a81c',1.12,.51,-.02)
shot('man',8950113,'#ff8a5c','#e2502f',1.06,.46,-.04)
shot('white',11361533,'#7fd0c4','#3b9c8f',1.12,.5,-.02)
plain('dusk',3066002,.5,.5,1);plain('neon',4006386,.42,.5,1);plain('lake',2670107,.38,.5,1);plain('valley',9951933,.5,.5,1)
# She walks through the picture: for the copies of earlier moments.
def walk(name,x0,x1,dur):
    p=Image.fromarray(C[6895956]);H=round(.8*N);W=round(p.width*H/p.height);p=p.resize((W,H),Image.LANCZOS);box=p.getchannel('A').point(lambda v:255*(v>8)).getbbox();p=p.crop(box);w,h=p.size
    open(f'media/{name}.cells','wb').write(p.getchannel('A').resize((512,512),Image.LANCZOS).tobytes());g=Image.fromarray(ground(*G).astype('uint8'));way=[]
    f=subprocess.Popen(f'ffmpeg -v error -y -f rawvideo -pix_fmt rgb24 -s {N}x{N} -r 30 -i - -c:v libx264 -crf 14 -g 15 -pix_fmt yuv420p media/{name}.mp4'.split(),stdin=subprocess.PIPE)
    for i in range(round(dur*30)):
        x=round((x0+(x1-x0)*i/(dur*30))*N-w/2);m=g.copy();m.paste(p,(x,N-h),p);f.stdin.write(m.tobytes());way.append([i/30,x,N-h,x+w,N])
    f.stdin.close();f.wait();json.dump(way,open(f'media/{name}.path.json','w'))
walk('walkfast',.99,.03,1.4);walk('walkslow',.85,.03,5)
# A hand drawn through the air: the raised hand of the man, with a path that ends in it.
import math
json.dump({'from':0,'to':6,'left':[[v for i in range(61) for v in (i/30,.13+.22*(1-math.cos((60-i)/9)),.74-.30*math.sin((60-i)/9)-.004*(60-i),.12,.12,0,1)]]},open('media/man.face.json','w'))
plain('lamps',10856119,.31,.5,.9)
