# Trains the net of src/ai/text/hand.ts: train.py SECONDS NET.npz WORDS.npz...
import numpy as np,torch,torch.nn as nn,torch.nn.functional as F,sys,time
torch.set_num_threads(2); torch.manual_seed(1)
D=[np.load(i) for i in sys.argv[3:]]; X=torch.tensor(np.concatenate([d['X'] for d in D])).float().div(255)[:,None]; Y=torch.tensor(np.concatenate([d['Y'] for d in D])).long(); nv=2000; end=time.time()+float(sys.argv[1])
class Net(nn.Module):
    def __init__(s):
        super().__init__(); s.a=nn.Conv2d(1,12,5,2,2); s.b=nn.Conv2d(12,24,3,2,1); s.c=nn.Conv2d(24,32,3,2,1); s.d=nn.Conv2d(32,40,3,1,1); s.o=nn.Linear(80,6)
        s.n=nn.ModuleList([nn.BatchNorm2d(k) for k in (12,24,32,40)])
    def forward(s,x):
        for l,n in zip((s.a,s.b,s.c,s.d),s.n): x=F.relu(n(l(x)))
        return s.o(torch.cat([x.mean((2,3)),x.amax((2,3))],1))
net=Net(); print(sum(p.numel() for p in net.parameters())); opt=torch.optim.AdamW(net.parameters(),3e-3,weight_decay=1e-3); T=time.time(); tot=end-T; ep=0
def loss(o,y): return F.cross_entropy(o[:,:3],y[:,1],label_smoothing=.03)+F.binary_cross_entropy_with_logits(o[:,3],y[:,0].float())+.7*F.binary_cross_entropy_with_logits(o[:,4],y[:,2].float())
while time.time()<end:
    p=torch.randperm(len(X)-nv)+nv; net.train()
    for i in range(0,len(p),128):
        fr=(time.time()-T)/tot
        if fr>=1: break
        for g in opt.param_groups: g['lr']=3e-3*min(1,fr*20+.05)*(1-fr)+2e-5
        j=p[i:i+128]; l=loss(net(X[j]),Y[j]); opt.zero_grad(); l.backward(); opt.step()
    net.eval(); ep+=1
    with torch.no_grad(): o=net(X[:nv]); y=Y[:nv]; print(ep,round(time.time()-T),'loss %.3f weight %.3f serif %.3f lean %.3f'%(loss(o,y),(o[:,:3].argmax(1)==y[:,1]).float().mean(),((o[:,3]>0)==(y[:,0]>0)).float().mean(),((o[:,4]>0)==(y[:,2]>0)).float().mean()),flush=True)
# batch norm folded in
W=[]
for l,n in zip((net.a,net.b,net.c,net.d),net.n):
    k=n.weight/torch.sqrt(n.running_var+n.eps); W+=[(l.weight*k[:,None,None,None]).detach().numpy(),(n.bias+(l.bias-n.running_mean)*k).detach().numpy()]
W+=[net.o.weight.detach().numpy(),net.o.bias.detach().numpy()]; np.savez(sys.argv[2],*W)
