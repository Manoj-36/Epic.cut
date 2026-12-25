# Writes the numbers for the app, one byte each: export.py NET.npz
import base64,sys
from pathlib import Path
import numpy as np
d=np.load(sys.argv[1]); s=[];b=b''
for k in d.files:
    a=d[k].astype(np.float32).ravel(); q=float(np.abs(a).max())/127 or 1; s.append(float('%.6g'%q)); b+=np.clip(np.round(a/q),-127,127).astype(np.int8).tobytes()
open(Path(__file__).resolve().parents[3]/'src/ai/text/hand.data.ts','w').write('// The numbers of the net in hand.ts, written by tests/text/hand/export.py.\nexport const SCALE = %s;\nexport const WEIGHTS = "%s";\n'%(s,base64.b64encode(b).decode())); print(len(b))
