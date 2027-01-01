# More English words in Kannada letters, from the CMU Pronouncing Dictionary (cmudict.dict) and the rules of g2k.py, plainest spelling first.
#   python3 wide.py ENGLISH.KN.JSON CMUDICT COUNTS TALK OUT
# COUNTS: how often each word stands in Kannada Wikipedia (five times or more; only counted, no text kept): a spelling people really write is
# kept even when it is not the plainest. TALK: the same for the SPRING-INX talk, which writes English words in English letters, so a word that
# stands there in Kannada letters is most likely Kannada and is left out. Two English words that fit equally well: left out.
import json,re,sys,unicodedata,heapq,collections
sys.path.insert(0,__file__.rsplit('/',1)[0]); import g2k; from g2k import C,V
d=json.load(open(sys.argv[1])); own=d['own']; rank={}
for k,l in enumerate(d['words']):
    for w in l.split(): rank.setdefault(w,k)
cmu={}
for l in open(sys.argv[2]):
    a=l.split('#')[0].split(); cmu.setdefault(re.sub(r'\(\d\)','',a[0]),[]).append(a[1:])
def combos(ph,cap):
    "spellings with their cost: 0 for the plainest, 1 more for each less likely letter"
    ph=[re.sub(r'\d','',p) for p in ph]; opts=[]
    for i,p in enumerate(ph):
        if p in C:
            nxt=ph[i+1] if i+1<len(ph) else None; o=list(C[p])
            if p in('M','N') and nxt in C: o=['ಂ']+o if p=='N' and nxt in('T','D','K','G','CH','JH','S','Z') or p=='M' and nxt in('P','B') else o+['ಂ']
            if p=='NG' and nxt in('K','G'): o=['ಂ']
            opts.append([('c',x) for x in o])
        else: opts.append([('v',x) for x in V.get(p,[('','ಅ')])])
    h=[(0,(0,)*len(opts))]; seen={h[0][1]}; n=0
    while h and n<cap:
        c,ix=heapq.heappop(h); n+=1; yield c,ph,[opts[i][j] for i,j in enumerate(ix)]
        for i in range(len(ix)):
            if ix[i]+1<len(opts[i]):
                t=ix[:i]+(ix[i]+1,)+ix[i+1:]
                if t not in seen: seen.add(t); heapq.heappush(h,(c+1,t))
def write(ph,combo):
    s='';pc=False;pv=None
    for k,(t,x) in enumerate(combo):
        if t=='v' and pv and not pc: s+='ಯ' if pv in('IY','IH','EY','AY','EH') else 'ವ'; pc=True
        pv=ph[k] if t=='v' else None
        if t=='c':
            if x=='ಂ': s+=x; pc=False; continue
            if pc: s+='್'
            s+=x; pc=True
        else:
            sign,letter=x
            if pc:
                if sign=='ರ್': s+='ರ'
                else: s+=sign; pc=False
            elif sign=='ರ್': s+='ಅರ'; pc=True
            else: s+=letter; pc=False
    return s+'್' if pc else s
wiki=json.load(open(sys.argv[3])); S=json.load(open(sys.argv[4]))
N=lambda s:unicodedata.normalize('NFC',s)
cand=collections.defaultdict(dict)
for w,r in rank.items():
    if r>2 or len(w)<3 or w not in cmu: continue
    for v,ph in enumerate(cmu[w][:2]):
        for c,p,o in combos(ph,60):
            f=N(write(p,o))
            if len(f)>=5 and f not in own: cand[f][w]=min(cand[f].get(w,99),c+r*.6+v*.4)
NO=set('ಹೆಂಗ್ ಕರ್ದ್ ಬರೋದ್ ಬೆಂದ್ ಮಸ್ತ್ ಅರ್ಥ್ ಅರ್ತ್ ಎಸ್ಟ್ ಮೆಂಟ್ ಇಸ್ಟ್ ಮರ್ತ್ ಡೆಂಗ್ ಕೆಂಪ್ ಸಂವತ್ ಬೆನ್ಜ್ ಪರ್ತ್ ಐಸಿಸ್ ಹಾಂಗ್ ಹಂಗ್ ಹಿಂಗ್ ಪಿಂಗ್ ಯಾಂಗ್ ಫ್ರಾಮ್ ಸ್ಟರ್ ರೈತರ್ ಹ್ಯಾನ್ಸ್'.split())
new={}; ask=[]
for f,ws in cand.items():
    b=sorted(ws.items(),key=lambda x:x[1]); w,c=b[0]; n=S.get(f,0); q=wiki.get(f,0)
    if f in NO or (len(b)>1 and b[1][1]-c<.5): continue
    hard=f.endswith('್') 
    if hard and (c<=2.2 or q>=3 and c<=3.2) and (n<2 or q>=15): new[f]=w; (n or q>=40) and ask.append((f,w,n,q,c))
    elif not hard and q>=8 and n<1 and len(f)>=6 and c<=1.2: ask.append((f,w,n,q,c)); new[f]=w
fix={'ಸ್ಟೀಲ್':'steel','ರೇಸಿಂಗ್':'racing','ಎಡ್ಜ್':'edge','ಮಿಲ್ಸ್':'mills','ಫ್ಲಾಶ್':'flash','ಸ್ಟಾಫ್':'staff','ಕೆರಿಯರ್':'career','ಕಾರ್ಟ್':'cart','ವೆಸ್ಟ್':'west','ಪ್ರಿನ್ಸಿಪಾಲ್':'principal','ಬರ್ಡೇ':'birthday','ಬರ್ತಡೇ':'birthday','ಬರ್ತ್ಡೇ':'birthday','ಕೊರೊನಾ':'corona','ಕರೋನಾ':'corona','ಡಯೆಟ್':'diet','ಡಯಟ್':'diet','ಪ್ರೋಟೀನ್':'protein','ರಬ್ಬರ್':'rubber','ವೆಹಿಕಲ್':'vehicle','ಸಜೆಶನ್':'suggestion','ಲೆಕ್ಚರ್':'lecture','ಲೆಕ್ಚರರ್':'lecturer','ವ್ಲಾಗ್':'vlog','ರೀಲ್ಸ್':'reels','ರೀಲ್':'reel','ಸಬ್ಸ್ಕ್ರೈಬ್':'subscribe','ಇನ್ಸ್ಟಾಗ್ರಾಮ್':'instagram','ಲೊಕೇಶನ್':'location','ಲೊಕೇಷನ್':'location','ಟ್ರೆಕ್ಕಿಂಗ್':'trekking','ಎಕ್ಸ್ಪೀರಿಯನ್ಸ್':'experience','ಸೆಟಪ್':'setup','ಅನ್ಬಾಕ್ಸಿಂಗ್':'unboxing','ಫ್ಲ್ಯಾಶ್':'flash','ಆರ್ಮಿ':'army','ನಾನ್ವೆಜ್':'nonveg'}
out='ಸಿಂಗ್ ವೇಲ್ಸ್ ಟೆಕ್ಸಾಸ್ ಟೆಕ್ಸಸ್ ಇವಾನ್ಸ್ ಜೋನ್ಸ್ ಕಾರ್ಪ್ಸ್ ಬಜಾರ್ ಕೆಂಟ್ ಸೆಡನ್ ಸ್ಟಾನ್ ಲೋಯರ್ ಷೇಕ್ಸ್ ಟ್ರಾಕ್ ವ್ಯಾಟ್ ಐಯಾನ್ ಡಾಸನ್ ಸಿಂಜ್ ಫೋರ್ಜ್ ಕಲಾಮ್ ನಾವಲ್ ಮಾರಲ್ ಕಮಾನ್ ಲಕ್ಸ್ ಅಲೈಸ್ ಬರೋಕ್ ಮೈಕಲ್ ಬೆಂಕ್ ನಿರರ್ ಅರ್ಜ್ ಕರಿಯರ್'.split()
new={f:w for f,w in new.items() if f not in out and (wiki.get(f,0)>=1 or S.get(f,0)>=1 or (rank[w]<=1 and min(cand[f].values())<=1.3))}
for f,w in fix.items():
    if f not in own: new[f]=w
q=json.load(open(sys.argv[1])); q['own'].update({f:w for f,w in new.items() if f not in q['own']}); json.dump(q,open(sys.argv[5],'w'),ensure_ascii=False,separators=(',',':'))
import os; print('words added',len(new),'size',os.path.getsize(sys.argv[5]))
