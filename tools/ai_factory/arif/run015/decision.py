import numpy as np
from itertools import combinations
D=["kelectric","kmc","kwsc","sbca","ssgc","sswmb"]
PAIRS=list(combinations(range(6),2))
SETS=[(i,) for i in range(6)]+PAIRS+[()]
M=np.array([[int(i in s) for i in range(6)] for s in SETS],dtype=bool)
def top_indices(p,k):
 return np.argsort(-p,axis=1,kind="stable")[:,:k]
def decode(p,joint,count,pair,signals,cfg):
 """Inputs are frozen probabilities; no gold labels accepted."""
 mode=cfg["mode"];t=cfg["t"];second=cfg.get("second",t)
 rank=top_indices(p[:,:6],6)
 row=np.arange(len(p));first,runner,third=(p[row,rank[:,i]] for i in range(3))
 active=p[:,:6]>=t
 count_source=count if mode.startswith("learned") else np.column_stack([joint[:,21],joint[:,:6].sum(1),joint[:,6:21].sum(1),np.zeros(len(p))])
 # Count evidence is conditional on a routable one/two outcome. Keep 3+ independent support.
 mass=count_source[:,2]/np.maximum(1e-12,count_source[:,1]+count_source[:,2])
 if mode=="independent":
  active[:]=False;active[row,rank[:,0]]=first>=t;active[row,rank[:,1]]=runner>=second
 elif mode in ("joint_mass","learned_count","learned_pair","joint_pair","learned_fusion","joint_fusion"):
  active[:]=False;active[row,rank[:,0]]=first>=t
  dual=(mass>=cfg["mass"])&(runner>=second)&(first>=t)
  if mode in ("learned_pair","joint_pair","learned_fusion","joint_fusion"):
   q=pair if mode.startswith("learned") else joint[:,6:21]/np.maximum(1e-12,joint[:,6:21].sum(1,keepdims=True))
   scores=q if mode.endswith("pair") else q*.55+np.array([(p[:,a]+p[:,b])/2 for a,b in PAIRS]).T*.45
   idx=scores.argmax(1)
   active[dual]=M[6+idx[dual]]
  else:active[row[dual],rank[dual,1]]=True
 elif mode in ("legacy_union","extract_union"):
  base=signals["legacy"] if mode=="legacy_union" else signals["extract"]
  active[:]=False;active[row,rank[:,0]]=first>=t
  active[row,rank[:,1]]=runner>=second
  # Preserve credible second department if supported by the other frozen model.
  support=base & (p[:,:6]>=cfg["support"])
  active|=support
 elif mode=="legacy_recover":
  active=signals["legacy"].copy()
  # Add independent corroborated second label, not replace a two-label prediction.
  extra=~active & (p[:,:6]>=second)
  add=(active.sum(1)==1)&(extra.sum(1)==1)
  active[add]|=extra[add]
 else:raise ValueError(mode)
 # Never truncate credible three-way fault evidence into an automatic one/two label route.
 credible3=(p[:,:6]>=cfg["third"]).sum(1)>=3
 if mode.startswith("learned"):
  credible3|=count[:,3]>=cfg["count3"]
 active[credible3]|=(p[:,:6]>=cfg["third"])[credible3]
 n=active.sum(1)
 review=(n==0)|(n>2)|credible3|(p[:,6]>=cfg["review"])
 if cfg["review_policy"]=="legacy":
  review|=signals["legacy_review"]
 elif cfg["review_policy"]=="corroborated":
  review|=signals["legacy_review"] & ((p[:,6]>=cfg["review"]*.5)|signals["extract_review"])
 elif cfg["review_policy"]=="model":
  pass
 else:raise ValueError(cfg["review_policy"])
 # Actual V30.1 guard result for every supported one/two-label set is precomputed.
 # No candidate may bypass explicit >=3-domain / declared multiple issue guard.
 for idx,s in enumerate(SETS[:-1]):
  match=(active==M[idx]).all(1)
  review|=match & signals["guards"][:,idx]
 return active,review
def oracle_count(p,gold):
 """Counterfactual only: use gold count to rank predictions."""
 rank=top_indices(p[:,:6],6);result=np.zeros((len(p),6),bool)
 for i,k in enumerate(gold):result[i,rank[i,:int(k)]]=True
 return result
