# English words in Kannada letters the way they are said, from the CMU Pronouncing Dictionary: a few common spellings each.
import itertools,re
C={'B':['ಬ'],'CH':['ಚ'],'D':['ಡ','ದ'],'DH':['ದ'],'F':['ಫ'],'G':['ಗ'],'HH':['ಹ'],'JH':['ಜ'],'K':['ಕ'],'L':['ಲ'],'M':['ಮ'],'N':['ನ'],'NG':['ಂಗ'],'P':['ಪ'],'R':['ರ'],'S':['ಸ'],'SH':['ಶ','ಷ'],'T':['ಟ','ತ'],'TH':['ತ','ಥ'],'V':['ವ'],'W':['ವ'],'Y':['ಯ'],'Z':['ಸ','ಜ'],'ZH':['ಷ']}
# vowel: (sign after a consonant, letter at the start)
V={'AA':[('ಾ','ಆ'),('','ಅ')],'AE':[('್ಯಾ','ಆ್ಯ'),('ೆ','ಎ')],'AH':[('','ಅ'),('ಾ','ಆ')],'AO':[('ಾ','ಆ'),('ೋ','ಓ')],'AW':[('ೌ','ಔ')],'AY':[('ೈ','ಐ')],'EH':[('ೆ','ಎ')],'ER':[('ರ್','ಅರ್')],'EY':[('ೇ','ಏ')],'IH':[('ಿ','ಇ')],'IY':[('ೀ','ಈ'),('ಿ','ಇ')],'OW':[('ೋ','ಓ')],'OY':[('ಾಯ್','ಆಯ್')],'UH':[('ು','ಉ')],'UW':[('ೂ','ಊ'),('ು','ಉ')]}
def spell(ph,cap=32):
    ph=[re.sub(r'\d','',p) for p in ph]
    opts=[]
    for i,p in enumerate(ph):
        if p in C:
            nxt=ph[i+1] if i+1<len(ph) else None
            o=list(C[p])
            if p in('M','N') and nxt in C: o=o+['ಂ']
            if p=='NG' and nxt in('K','G'): o=['ಂ']
            opts.append([('c',x) for x in o])
        else: opts.append([('v',x) for x in V.get(p,[('','ಅ')])])
    out=set()
    for combo in itertools.islice(itertools.product(*opts),cap*4):
        s='';prevc=False;prevv=None
        for k,(t,x) in enumerate(combo):
            if t=='v' and prevv and not prevc:
                s+='ಯ' if prevv in('IY','IH','EY','AY','EH') else 'ವ'; prevc=True
            prevv=ph[k] if t=='v' else None
            if t=='c':
                if x=='ಂ': s+=x; prevc=False; continue
                if prevc: s+='್'
                if x=='ಂಗ':
                    s+= 'ಂಗ'; prevc=True; continue
                s+=x; prevc=True
            else:
                sign,letter=x
                if prevc:
                    if sign=='ರ್': s+='ರ'; prevc=True
                    else: s+=sign; prevc=False
                elif sign=='ರ್': s+='ಅರ'; prevc=True
                else: s+=letter; prevc=False
        if prevc: out.add(s+'್'); out.add(s+'ು')
        else: out.add(s)
        if len(out)>=cap: break
    return out
