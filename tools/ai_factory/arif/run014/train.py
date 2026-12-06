"""Stage 2 matched CPU training; research only. No regression-based selection."""
import os,json,time,random,hashlib,collections,itertools,re,unicodedata
from pathlib import Path
import numpy as np
from scipy import sparse
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.multioutput import ClassifierChain
from sklearn.multiclass import OneVsRestClassifier
from sklearn.pipeline import FeatureUnion
import joblib
import torch
from torch import nn
from torch.nn.utils.rnn import pack_padded_sequence,pad_packed_sequence
SEED=14026
random.seed(SEED); np.random.seed(SEED); torch.manual_seed(SEED)
torch.set_num_threads(2); torch.set_num_interop_threads(1)
ROOT=Path("stage2-data"); OUT=Path("stage2-output");OUT.mkdir(exist_ok=True)
D=["kelectric","kmc","kwsc","sbca","ssgc","sswmb"]
OUTCOMES=[(d,) for d in D]+list(itertools.combinations(D,2))+[()]
def read(n):return [json.loads(s) for s in (ROOT/(n+".jsonl")).read_text().splitlines() if s.strip()]
def save(n,x):(OUT/n).write_text(json.dumps(x,indent=2,sort_keys=True)+"\n")
def labels(rows):
 y=np.array([[int(d in r["expected"]) for d in D]+[int(r["needs_review"])] for r in rows],dtype=np.float32)
 j=np.array([21 if r["needs_review"] else OUTCOMES.index(tuple(sorted(r["expected"]))) for r in rows],dtype=np.int64)
 return y,j
def norm(t):return re.sub(r"\s+"," ",unicodedata.normalize("NFKC",t).lower()).strip()
def text(rows):return [norm(r["text"]) for r in rows]
def metrics(rows,pred,review):
 y,_=labels(rows);y=y[:,:6].astype(bool);p=np.asarray(pred,dtype=bool);r=np.asarray(review,dtype=bool);gold=np.array([x["needs_review"] for x in rows]);eq=(p==y).all(axis=1);correct=np.where(gold,r,~r&eq)
 def stat(mask):
  n=int(mask.sum())
  if not n:return None
  a=lambda x:float(x[mask].mean())
  return {"n":n,"exact":a(eq),"correct_routing":a(correct),"missed":a((y&~p).any(1)),"false_extra":a((p&~y).any(1))}
 valid=~gold
 return {"overall":stat(np.ones(len(rows),dtype=bool)),"single":stat(valid&(y.sum(1)==1)),"dual":stat(valid&(y.sum(1)==2)),"review_sensitivity":float(r[gold].mean()) if gold.any() else None,"valid_coverage":float((~r[valid]).mean()) if valid.any() else None,"unsafe_auto_count":int((gold&~r).sum()),"false_review_count":int((valid&r).sum()),"categories":{k:stat(np.array([z.get("category")==k for z in rows])) for k in sorted(set(z.get("category","unknown") for z in rows))},"labels":{d:{"tp":int((p[:,i]&y[:,i]).sum()),"fp":int((p[:,i]&~y[:,i]).sum()),"fn":int((~p[:,i]&y[:,i]).sum())} for i,d in enumerate(D)}}
def decode(probs,joint,mode,t,rv):
 p=probs[:,:6]>=t
 review=(probs[:,6]>=rv)|(p.sum(1)==0)|(p.sum(1)>2)
 if mode=="joint":
  idx=joint.argmax(1);conf=joint.max(1)
  for i,j in enumerate(idx):
   if j==21 or conf[i]<t or p[i].sum()>2:review[i]=True
   else:
    p[i]=[d in OUTCOMES[j] for d in D]
    review[i]=probs[i,6]>=rv
 return p,review
def logit():return LogisticRegression(C=2,max_iter=250,solver="liblinear",random_state=SEED)
def vec():return FeatureUnion([("word",TfidfVectorizer(ngram_range=(1,2),min_df=2,max_features=22000,sublinear_tf=True,dtype=np.float32)),("char",TfidfVectorizer(analyzer="char",ngram_range=(3,5),min_df=3,max_features=30000,sublinear_tf=True,dtype=np.float32))])
def fit_sparse(rows,kind):
 v=vec();x=v.fit_transform(text(rows));y,j=labels(rows)
 if kind=="chain":model=ClassifierChain(logit(),order=list(range(7)),random_state=SEED).fit(x,y)
 else:model=OneVsRestClassifier(logit(),n_jobs=1).fit(x,y)
 joint=LogisticRegression(C=2,max_iter=180,solver="lbfgs",random_state=SEED).fit(x,j) if kind=="tfidf" else None
 return (v,model,joint)
def pred_sparse(m,rows):
 v,o,j=m;x=v.transform(text(rows));p=o.predict_proba(x)
 if j is None:return p,None
 z=np.zeros((len(rows),22));z[:,j.classes_]=j.predict_proba(x)
 return p,z
# Word tokens have stable hashed subword features; padding 0, no learned vocabulary leakage.
BUCKET=8192; MAX_WORDS=200; MAX_CHAR=1600; SLOTS=7
def h(s):return 1+int.from_bytes(hashlib.blake2b(s.encode(),digest_size=4).digest(),"little")%(BUCKET-1)
def tokens(rows,kind):
 if kind=="charcnn":
  seq=[list(norm(r["text"])) for r in rows];length=np.array([min(MAX_CHAR,len(s)) for s in seq]);a=np.zeros((len(rows),max(1,int(length.max()))),dtype=np.int64)
  for i,s in enumerate(seq):a[i,:length[i]]=[1+ord(c)%255 for c in s[:MAX_CHAR]]
  return torch.from_numpy(a),torch.tensor(length.clip(min=1)),sum(len(s)>MAX_CHAR for s in seq)
 seq=[norm(r["text"]).split() for r in rows];length=np.array([min(MAX_WORDS,len(s)) for s in seq]);a=np.zeros((len(rows),max(1,int(length.max())),SLOTS),dtype=np.int64)
 for i,s in enumerate(seq):
  for j,w in enumerate(s[:MAX_WORDS]):
   pad="<"+w+">";parts=["w:"+w]+["c:"+pad[k:k+3] for k in range(len(pad)-2)]
   if len(parts)>SLOTS:parts=parts[:4]+parts[-3:]
   a[i,j,:len(parts)]=[h(p) for p in parts]
 return torch.from_numpy(a),torch.tensor(length.clip(min=1)),sum(len(s)>MAX_WORDS for s in seq)
class Encoder(nn.Module):
 def __init__(self,kind):
  super().__init__();self.kind=kind
  self.emb=nn.Embedding(256 if kind=="charcnn" else BUCKET,32,padding_idx=0)
  if kind=="charcnn":self.conv=nn.ModuleList([nn.Conv1d(32,32,k,padding=k//2) for k in (3,5,7)]);dim=96
  elif kind=="bigru":self.rnn=nn.GRU(32,32,bidirectional=True,batch_first=True);dim=128
  else:dim=64
  self.body=nn.Sequential(nn.Linear(dim,64),nn.ReLU(),nn.Dropout(.15));self.multi=nn.Linear(64,7);self.joint=nn.Linear(64,22)
 def forward(self,x,length):
  mask=(torch.arange(x.shape[1],device=x.device)[None,:]<length[:,None])
  if self.kind=="charcnn":
   e=self.emb(x).transpose(1,2)
   z=torch.cat([c(e).relu().masked_fill(~mask[:,None,:],-1e4).amax(2) for c in self.conv],1)
  else:
   e=self.emb(x).sum(2)/(x.ne(0).sum(2,keepdim=True).clamp(min=1))
   if self.kind=="bigru":
    packed=pack_padded_sequence(e,length.cpu(),batch_first=True,enforce_sorted=False)
    packed,_=self.rnn(packed);e,_=pad_packed_sequence(packed,batch_first=True,total_length=x.shape[1])
   z=torch.cat([(e*mask[:,:,None]).sum(1)/length[:,None],e.masked_fill(~mask[:,:,None],-1e4).amax(1)],1)
  z=self.body(z);return self.multi(z),self.joint(z)
def fit_neural(rows,kind):
 torch.manual_seed(SEED);m=Encoder(kind);x,l,truncated=tokens(rows,kind);y,j=labels(rows);y=torch.from_numpy(y);j=torch.from_numpy(j)
 opt=torch.optim.AdamW(m.parameters(),lr=.003,weight_decay=.0001)
 epochs=3;batch=96
 # Fixed training budget and seed, no regression or early stopping.
 for ep in range(epochs):
  m.train();loss_sum=0
  for idx in torch.randperm(len(rows)).split(batch):
   xx=x[idx];ll=l[idx];xx=xx[:,:int(ll.max())]
   p,q=m(xx,ll)
   loss=nn.functional.binary_cross_entropy_with_logits(p,y[idx])+.6*nn.functional.cross_entropy(q,j[idx])
   opt.zero_grad();loss.backward();nn.utils.clip_grad_norm_(m.parameters(),2);opt.step();loss_sum+=float(loss.detach())*len(idx)
  print("NEURAL_EPOCH",kind,ep+1,round(loss_sum/len(rows),5),flush=True)
 m.eval();return m,{"params":sum(p.numel() for p in m.parameters()),"epochs":epochs,"truncated_train":truncated}
def pred_neural(m,rows):
 x,l,_=tokens(rows,m.kind);p=[];q=[]
 with torch.inference_mode():
  for idx in torch.arange(len(rows)).split(96):
   ll=l[idx];a,b=m(x[idx,:int(ll.max())],ll);p.append(a.sigmoid().numpy());q.append(b.softmax(1).numpy())
 return np.concatenate(p),np.concatenate(q)
def get_probs(model,kind,rows):return pred_sparse(model,rows) if kind in ("tfidf","chain") else pred_neural(model,rows)
def fit(rows,kind):return (fit_sparse(rows,kind),{}) if kind in ("tfidf","chain") else fit_neural(rows,kind)
def persist(model,kind,tag):
 p=OUT/(tag+(".joblib" if kind in ("tfidf","chain") else ".pt"))
 if kind in ("tfidf","chain"):joblib.dump(model,p,compress=3)
 else:torch.save({"kind":kind,"state_dict":model.state_dict(),"max_words":MAX_WORDS,"max_char":MAX_CHAR,"seed":SEED},p)
 return {"file":p.name,"sha256":hashlib.sha256(p.read_bytes()).hexdigest(),"bytes":p.stat().st_size}
def evaluate_configs(kind,probs,val,baseline,tag):
 res=[]
 for mode in ("ovr","joint"):
  if mode=="joint" and any(j is None for p,j in probs.values()):continue
  for t in (.25,.35,.45,.55,.65):
   for rv in (.35,.5,.65):
    stats={k:metrics(val[k],*decode(p,j,mode,t,rv)) for k,(p,j) in probs.items()}
    score=float(np.mean([m[s]["exact"] for m in stats.values() for s in ("single","dual") if m[s]]))
    routing=float(np.mean([m["overall"]["correct_routing"] for m in stats.values()]))
    reasons=[]
    for k,m in stats.items():
     b=baseline[k]["overall"]
     if m["review_sensitivity"] is not None and b["review_sensitivity"] is not None and m["review_sensitivity"]<b["review_sensitivity"]-1e-9:reasons.append(k+":review_safety")
     if m["valid_coverage"] is not None and m["valid_coverage"]<b["valid_coverage"]-.05:reasons.append(k+":coverage")
    res.append({"kind":kind,"tag":tag,"mode":mode,"t":t,"rv":rv,"score":score,"routing":routing,"eligible":not reasons,"reasons":reasons,"validation":stats})
 return sorted(res,key=lambda x:(x["eligible"],x["score"],x["routing"]),reverse=True)
def compact(x):
 return {k:v for k,v in x.items() if k!="validation"}|{"validation":{k:{a:m[a] for a in ("overall","single","dual","review_sensitivity","valid_coverage","unsafe_auto_count")} for k,m in x["validation"].items()}}
def main():
 train=read("train");val={n:read(n) for n in ("validation_legacy","validation_narrative","validation_new")}
 baseline=json.loads((ROOT/"baseline.json").read_text())
 results=[];models={};all_configs=[];checkpoints={}
 for kind in ("tfidf","chain","subword_bag","charcnn","bigru"):
  t=time.perf_counter()
  model,meta=fit(train,kind);probs={k:get_probs(model,kind,v) for k,v in val.items()}
  configs=evaluate_configs(kind,probs,val,baseline,kind);all_configs+=configs
  best=configs[0];best["fit_seconds"]=time.perf_counter()-t;best["model_meta"]=meta;checkpoints[kind]=persist(model,kind,kind);models[kind]=model;results.append(best)
  print("ARCHITECTURE",json.dumps(compact(best)),flush=True)
 rank=lambda x:(x["eligible"],x["score"],x["routing"])
 initial=max(results,key=rank);print("INITIAL_SELECTION",json.dumps(compact(initial)),flush=True)
 # Matched count and label distribution. Contrastive augmentation is supervised hard-negative DATA, not metric learning.
 arms={}
 for arm in ("control","contrast"):
  additional=read(arm);model,meta=fit(train+additional,initial["kind"])
  tag=initial["kind"]+"_"+arm;models[tag]=model;checkpoints[tag]=persist(model,initial["kind"],tag)
  configs=evaluate_configs(initial["kind"],{k:get_probs(model,initial["kind"],v) for k,v in val.items()},val,baseline,tag)
  all_configs+=configs;arms[arm]=configs[0];results.append(configs[0]);print("MATCHED_AUGMENTATION",arm,json.dumps(compact(configs[0])),flush=True)
 chosen=max(results,key=rank);save("selection.json",{"all":all_configs,"chosen":chosen,"initial":initial,"matched_arms":arms,"baseline":baseline,"selection_split":"validation only","production_promotion":False})
 print("STAGE2_SELECTED",json.dumps(compact(chosen)),flush=True)
 m=models[chosen["tag"]];kind=chosen["kind"];reg={}
 # Only selected candidate is evaluated on the sealed new regression and all reused regression sets.
 for name in ("regression_historical","regression_narrative","regression_safety","regression_fresh","regression_new"):
  a=read(name);p,j=get_probs(m,kind,a);pred,review=decode(p,j,chosen["mode"],chosen["t"],chosen["rv"]);result=metrics(a,pred,review)
  # Single-request local CPU latency includes preprocessing; sampling deterministic, not full end-to-end portal latency.
  sample=random.Random(SEED).sample(a,min(100,len(a)));times=[]
  for r in sample[:3]:get_probs(m,kind,[r])
  for r in sample:
   start=time.perf_counter();pp,jj=get_probs(m,kind,[r]);decode(pp,jj,chosen["mode"],chosen["t"],chosen["rv"]);times.append((time.perf_counter()-start)*1000)
  result["latency"]={"n":len(times),"mean_ms":float(np.mean(times)),"p95_ms":float(np.percentile(times,95))}
  reg[name]=result;print("STAGE2_REGRESSION",name,json.dumps({k:v for k,v in result.items() if k not in ("labels","categories")}),flush=True)
 save("regression.json",reg);save("checkpoints.json",checkpoints);save("data-manifest.json",json.loads((ROOT/"manifest.json").read_text()))
 print("STAGE2_COMPLETE",json.dumps({"selected":chosen["tag"],"eligible":chosen["eligible"],"checkpoints":checkpoints,"production_promotion":False,"human_holdout":0}),flush=True)
if __name__=="__main__":main()
