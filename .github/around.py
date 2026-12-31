import re,sys
L=open(sys.argv[1],errors="replace").read().splitlines();T=[]
def t(l):
    m=re.match(r"\d\d-\d\d (\d\d):(\d\d):(\d\d\.\d+)",l);return int(m[1])*3600+int(m[2])*60+float(m[3]) if m else None
ts=[t(l) for l in L]
hit=[ts[i] for i,l in enumerate(L) if ts[i] and re.search(r"Process com\.google\.android\.gms(\.persistent)? .*died|Process com\.android\.chrome \(|am_kill.*com\.android\.chrome,|Killing \d+:com\.android\.chrome/|am_proc_died.*com\.android\.chrome,|Fatal signal|FATAL EXCEPTION|am_crash|lowmemorykiller: Kill",l)]
n=0
for i,l in enumerate(L):
    if ts[i] and any(-4<=ts[i]-h<=3 for h in hit) and not re.search(r"GL ERROR|SharedImage|CCodec|Codec2|MediaCodec|goldfish|gralloc|apps\.maps|Finsky|EGL_emu",l):
        print(l[:330]);n+=1
        if n>6000:break
