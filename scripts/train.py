"""Fit a softmax motion classifier to synthetic translations using NumPy."""
import numpy as np,json
rng=np.random.default_rng(42)
n=16000
grid=np.array([(x,y) for x in range(-1,2) for y in range(-1,2)])
target=rng.integers(9,size=n)
patch=rng.random((n,9,9))
for _ in range(2):
    patch=sum(np.roll(patch,s,axis=a) for s in [-1,1] for a in [1,2])/4
def sample(offset):
    return patch[np.arange(n)[:,None],4+offset[:,:,1],4+offset[:,:,0]]
d=grid[None,:,:]-grid[target,None,:]
def error(offset):
    return abs(sample(d+offset)-sample(-d+offset)+rng.normal(0,.025,(n,9)))
x=np.stack([error(0),error([1,0])+error([-1,0]),error([0,1])+error([0,-1])],axis=2)
w=np.zeros(3)
for step in range(220):
    p=np.exp(x[:14000]@w)
    p/=p.sum(1,keepdims=True)
    p[np.arange(len(p)),target[:len(p)]]-=1
    w-=7*(x[:len(p)]*p[:,:,None]).sum(1).mean(0)
print('held-out motion classification',((x[14000:]@w).argmax(1)==target[14000:]).mean())
open('web/motion.json','w').write(json.dumps(w.round(5).tolist()))
