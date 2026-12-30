# Sets the people of the shots before other shots, for the small pictures of effects that work on what is behind somebody.
# From web/: python3 tools/tiles/before.py FOLDER-OF-SHOTS
from PIL import Image
import shutil,sys
M=sys.argv[1].rstrip('/')+'/'
def mk(out,who,bg,box=None,sc=1.):
    a=Image.open(M+who+'.jpg').convert('RGB'); m=Image.frombytes('L',(512,512),open(M+who+'.cells','rb').read()).resize(a.size,Image.LANCZOS)
    b=Image.open(M+bg+'.jpg').convert('RGB'); w,h=a.size; s=max(w/b.width,h/b.height)*sc; b=b.resize((round(b.width*s),round(b.height*s)),Image.LANCZOS); x=(b.width-w)//2; y=(b.height-h)//2; b=b.crop((x,y,x+w,y+h))
    m=m.point(lambda v:max(0,min(255,int((v-70)*1.6)))); b.paste(a,(0,0),m); b.save(M+out+'.jpg',quality=92); open(M+out+'.cells','wb').write(open(M+who+'.cells','rb').read()); print(out,b.size)
mk('girlvalley','pink','valley'); mk('girllake','pink','lake',sc=1.25); mk('guyvalley','red','valley'); mk('girlneon','pink','neon')
mk('eyesvalley','eyes','valley'); shutil.copy(M+'eyes.face.json',M+'eyesvalley.face.json')
