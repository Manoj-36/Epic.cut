# weights kept as one byte each (own scale for every row), made whole again when the graph is loaded
import onnx,numpy as np,sys
from onnx import helper as h,numpy_helper as H,TensorProto as P
src,dst,bits=sys.argv[1],sys.argv[2],int(sys.argv[3]) if len(sys.argv)>3 else 8
m=onnx.load(src);g=m.graph;new=[];pre=[];old=list(g.initializer)
for i in old:
    a=H.to_array(i)
    if a.dtype!=np.float32 or a.size<200: new.append(i);continue
    if a.ndim>=2 and a.size>=1000 and bits==8:
        ax=tuple(range(1,a.ndim)) if a.ndim==2 or a.shape[0]>8 else (a.ndim-1,)
        if a.ndim==2: ax=(0,)  # MatMul: a column is one output
        if a.ndim==3 and a.shape[0]<=2: ax=(2,)   # GRU: a row is one output
        elif a.ndim==3: ax=(1,)  # grouped linear
        if a.ndim==4: ax=(1,2,3)
        s=np.abs(a).max(ax,keepdims=True)/127+1e-12;q=np.round(a/s).astype('i1')
        new+= [H.from_array(q,i.name+'_q'),H.from_array(s.astype('f4'),i.name+'_s')];pre+=[h.make_node('Cast',[i.name+'_q'],[i.name+'_f'],to=P.FLOAT),h.make_node('Mul',[i.name+'_f',i.name+'_s'],[i.name])]
    else: new.append(H.from_array(a.astype('f2'),i.name+'_h'));pre.append(h.make_node('Cast',[i.name+'_h'],[i.name],to=P.FLOAT))
del g.initializer[:];g.initializer.extend(new);ns=pre+list(g.node);del g.node[:];g.node.extend(ns);onnx.checker.check_model(m);onnx.save(m,dst)
import os;print(dst,os.path.getsize(dst))
