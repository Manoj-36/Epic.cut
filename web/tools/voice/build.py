# One graph for many frames at once, from the weights of the published frame-by-frame one.
import onnx,numpy as np,sys
from onnx import helper as h,numpy_helper as H,TensorProto as P
src,dst=sys.argv[1:3]
g0=onnx.load(src).graph;W={i.name:H.to_array(i) for i in g0.initializer}
nodes={n.name:n for n in g0.node}
N=[];I={};cnt=0
def c(v,n=None):
    global cnt
    v=np.asarray(v)
    if v.dtype==np.float64:v=v.astype('f4')
    if n is None:cnt+=1;n=f'k{cnt}'
    I[n]=v;return n
def op(t,*x,**a):
    global cnt;cnt+=1;o=f't{cnt}';N.append(h.make_node(t,list(x),[o],**a));return o
sq=lambda x,ax:op('Squeeze',x,c(np.array(ax)));un=lambda x,ax:op('Unsqueeze',x,c(np.array(ax)))
rs=lambda x,s:op('Reshape',x,c(np.array(s,'i8')));tr=lambda x,*p:op('Transpose',x,perm=list(p))
def w(name):  # weights of a node of the old graph
    n=nodes[name];return [W[i] for i in n.input[1:] if i in W]
def conv(x,name,**k):
    n=nodes[name+'/Conv'];a={q.name:h.get_attribute_value(q) for q in n.attribute};a.update(k);ws=[W[i] for i in n.input[1:]];return op('Conv',x,*[c(v,(name+f'.{i}').replace('/model/','')) for i,v in enumerate(ws)],**a)
relu=lambda x:op('Relu',x)
def gl(x,p):  # grouped linear on [T,1,I] or [T,I]
    m=W[p+'.weight'];G,i,o=m.shape;y=rs(x,[-1,G,1,i]);y=op('MatMul',y,c(m,p+'.w'));y=rs(y,[-1,G*o]);return op('Add',y,c(W[p+'.bias'],p+'.b'))
def reord(m):r,z,n=np.split(m,3);return np.concatenate([z,r,n])
S=[];O=[]
def gru(x,p,hid,batch):  # x [T,batch,hid]
    s=f'h{len(S)}';S.append((s,[1,batch,hid]));out=f'g{len(S)-1}';O.append((out,[1,batch,hid]))
    global cnt;cnt+=1;y=f't{cnt}'
    N.append(h.make_node('GRU',[x,c(reord(W[p+'.weight_ih'])[None],p+'.W'),c(reord(W[p+'.weight_hh'])[None],p+'.R'),c(np.concatenate([reord(W[p+'.bias_ih']),reord(W[p+'.bias_hh'])])[None],p+'.B'),'',s],[y,out],hidden_size=hid,linear_before_reset=1));return sq(y,[1])
def gru256(x,p):return rs(gru(un(x,[1]),p,256,1),[-1,256])
def ln(x,p):return op('LayerNormalization',x,c(W[p+'.weight'],p+'.s'),c(W[p+'.bias'],p+'.o'),axis=-1,epsilon=1e-5)
def dprnn(x,nm,F,blocks):  # x [1,64,T,F]
    x=tr(sq(x,[0]),1,2,0)  # T F C
    for b in range(blocks):
        p=f'model.enc.{nm}.blocks.{b}';q='/'+p.replace('.enc.','/enc/').replace('.blocks.','/blocks.')
        n=nodes[q+'/intra_gru/GRU'];y=tr(x,1,0,2);wn=[c(W[i],f'{p}.intra.{k}') for k,i in enumerate(n.input[1:4])]
        y=op('GRU',y,*wn,direction='bidirectional',hidden_size=64,linear_before_reset=1)  # F 2 T 64
        y=rs(tr(y,2,0,1,3),[-1,F,128]);mm=[W[i] for i in nodes[q+'/fc_intra/MatMul'].input if i in W][0]
        y=op('Add',op('MatMul',y,c(mm,p+'.fi.w')),c(W[p+'.fc_intra.bias'],p+'.fi.b'));x=op('Add',x,ln(y,p+'.ln_intra'))
        y=gru(x,p+'.inter_gru.grucell',64,F)  # T F 64
        y=op('Add',op('MatMul',y,c(W[p+'.fc_inter.weight'].T,p+'.fo.w')),c(W[p+'.fc_inter.bias'],p+'.fo.b'));x=op('Add',x,ln(y,p+'.ln_inter'))
    return x
blocks=1+max(int(k.split('blocks.')[1][0]) for k in W if 'dprnn_erb.blocks.' in k)
E='/model/enc/';D='/model/erb_dec/'
# erb: [1,1,T+2,481], spec: [1,2,T+6,96]; the frames in front are those before
e=op('Slice','erb',c(np.array([0])),c(np.array([480])),c(np.array([3])))
e0=relu(conv(e,E+'erb_conv0/erb_conv0.1'))
sep=lambda x,p:relu(conv(conv(x,p+'.0'),p+'.1'))
e1=sep(e0,E+'erb_conv1/erb_conv1');e2=sep(e1,E+'erb_conv2/erb_conv2');e3=sep(e2,E+'erb_conv3/erb_conv3')
ed=rs(dprnn(e3,'dprnn_erb',40,blocks),[-1,2560])
sw=[W[f'model.enc.df_conv0.1.convs.{k}.weight'] for k in(0,1)]
c0=relu(conv(op('Conv','spec',c(np.concatenate(sw),'df0.w'),group=2,kernel_shape=[3,3],pads=[0,1,0,1]),E+'df_conv0/df_conv0.2'))  # T+4
cl=op('Slice',c0,c(np.array([4])),c(np.array([1<<40])),c(np.array([2])))
c1=sep(cl,E+'df_conv1/df_conv1');cd=rs(dprnn(c1,'dprnn_df',48,blocks),[-1,3072])
cemb=relu(gl(cd,'model.enc.df_fc_emb.0'));emb=relu(gl(ed,'model.enc.erb_fc_emb.0'));emb=op('Concat',emb,cemb,axis=-1)
def sg(x,p,n,out=True):
    x=relu(gl(x,p+'.linear_in.0'))
    for k in range(n):x=gru256(x,f'{p}.gru.{k}.grucell')
    return relu(gl(x,p+'.linear_out.0')) if out else x
emb=sg(emb,'model.enc.emb_gru',1)
m=sg(emb,'model.erb_dec.emb_gru',2);m=relu(gl(m,'model.erb_dec.erb_fc_emb.0'));m=un(tr(rs(m,[-1,40,64]),2,0,1),[0])
def path(x,p):return relu(conv(x,D+p+'/'+p+'.0'))
def up(x,p,s):
    k=np.stack([W[f'model.erb_dec.{p}.0.convs.{q}.weight'] for q in range(s)],1).reshape(64*s,1,1,3)  # c s
    F={'convt3':40,'convt2':80,'convt1':160}[p]
    y=op('Conv',x,c(k,p+'.w'),group=64,kernel_shape=[1,3],pads=[0,1,0,1]);y=rs(y,[64,s,-1,F]);y=rs(tr(y,0,2,3,1),[1,64,-1,F*s]);return relu(conv(y,D+f'{p}/{p}.1'))
m=up(op('Add',path(e3,'conv3p'),m),'convt3',2);m=up(op('Add',path(e2,'conv2p'),m),'convt2',2);m=up(op('Add',path(e1,'conv1p'),m),'convt1',3)
m=op('Sigmoid',conv(op('Add',path(e0,'conv0p'),m),D+'conv0_out/conv0_out.0'));N.append(h.make_node('Reshape',[m,c(np.array([-1,480]))],['mask']))
d=sg(emb,'model.df_dec.df_gru',2,False);d=op('Add',d,gl(emb,'model.df_dec.df_skip'));d=op('Tanh',gl(d,'model.df_dec.df_out.0'));d=rs(d,[-1,96,10])
pw=np.concatenate([W[f'model.df_dec.df_convp.1.convs.{k}.weight'] for k in(0,1)])
q=relu(conv(op('Conv',c0,c(pw,'dfp.w'),group=2,kernel_shape=[5,1]),'/model/df_dec/df_convp/df_convp.2'));N.append(h.make_node('Add',[d,tr(sq(q,[0]),1,2,0)],['coefs']))
f=P.FLOAT;vi=h.make_tensor_value_info
G=h.make_graph(N,'voice',[vi('erb',f,[1,1,'Ta',481]),vi('spec',f,[1,2,'Tb',96])]+[vi(n,f,s) for n,s in S],[vi('mask',f,['T',480]),vi('coefs',f,['T',96,10])]+[vi(n,f,s) for n,s in O],[H.from_array(v,k) for k,v in I.items()])
M=h.make_model(G,opset_imports=[h.make_opsetid('',17)],ir_version=8);onnx.checker.check_model(M);onnx.save(M,dst);print(len(N),'nodes',sum(v.nbytes for v in I.values())/1e6,'MB',S)
