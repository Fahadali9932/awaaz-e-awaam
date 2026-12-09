"""Actual SetFit multi-label training. Bounded contrastive phase, fixed full corpus for classifier head."""
import json,os,hashlib,random,collections,re
from pathlib import Path
import numpy as np,torch
from huggingface_hub import HfApi,snapshot_download
from setfit import SetFitModel,Trainer,TrainingArguments
from datasets import Dataset
from sklearn.multioutput import MultiOutputClassifier
from sklearn.linear_model import LogisticRegression
root=Path(os.environ["RUNNER_TEMP"]);out=Path("setfit-retry");out.mkdir(exist_ok=True)
D=["kelectric","kmc","kwsc","ssgc","sswmb","sbca"]
def read(p):return [json.loads(x) for x in p.read_text().splitlines() if x.strip()]
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def load(k):
 p=root/"data"/(k+".jsonl");m=json.loads((root/"data/manifest.json").read_text())["splits"][k];assert sha(p)==m["sha256"];a=read(p);assert len(a)==m["rows"];return a
train=load("train");cal=load("cal");fresh=load("fresh_synthetic")
def fam(rr):return {s["family"] for r in rr for s in r.get("spans",[]) if "family" in s}
assert not fam(train)&fam(cal+fresh)
def label(r):return [int(d in r["expected"] and not r["review"]) for d in D]+[int(r["review"])]
def texts(rr):return ["query: "+r["text"] for r in rr]
torch.set_num_threads(4);random.seed(5709);torch.manual_seed(5709)
name="intfloat/multilingual-e5-small";info=HfApi().model_info(name);assert len(info.sha)==40
local=snapshot_download(name,revision=info.sha,allow_patterns=["*.json","*.safetensors","*.model","*.txt"])
# E5 SentenceTransformer-compatible mean pooling; no remote code and no untrusted pickle.
model=SetFitModel.from_pretrained(local,multi_target_strategy="multi-output",trust_remote_code=False)
model.model_body.max_seq_length=256
# SetFit pair enumeration grows quadratically. Use fixed balanced contrastive subset,
# then fit the actual classifier head on all eligible training rows.
g=collections.defaultdict(list)
for r in train:g[r["bucket"]].append(r)
rng=random.Random(5709);sub=[]
for k,v in sorted(g.items()):
 rng.shuffle(v);sub.extend(v[:60])
ds=Dataset.from_dict({"text":texts(sub),"label":[label(r) for r in sub]})
args=TrainingArguments(batch_size=8,num_epochs=1,max_steps=300,body_learning_rate=2e-5,seed=5709,report_to="none",sampling_strategy="undersampling")
trainer=Trainer(model=model,args=args,train_dataset=ds,metric="accuracy")
trainer.train()
# Actual SetFit contrastive representation, full-corpus balanced logistic multi-label head.
x=model.model_body.encode(texts(train),batch_size=16,normalize_embeddings=True,show_progress_bar=False)
y=np.array([label(r) for r in train])
head=MultiOutputClassifier(LogisticRegression(class_weight="balanced",max_iter=1000,random_state=5709))
head.fit(x,y)
def probs(rr):
 x=model.model_body.encode(texts(rr),batch_size=16,normalize_embeddings=True,show_progress_bar=False)
 return np.stack([p[:,1] for p in head.predict_proba(x)],axis=1)
def stat(rr,p,t,rt):
 rec=[]
 for r,v in zip(rr,p):
  ds=sorted(d for d,q in zip(D,v) if q>=t);hold=v[6]>=rt or not 1<=len(ds)<=2
  ok=hold==r["review"] and (hold or ds==sorted(r["expected"]))
  rec.append((ok,hold,r["review"],r["bucket"]))
 def one(a):
  auto=sum(not x[1] for x in a);correct=sum(x[0] for x in a);wrong=sum(not x[0] and not x[1] for x in a);required=sum(x[2] for x in a);miss=sum(x[2] and not x[1] for x in a);false=sum(not x[2] and x[1] for x in a)
  return dict(n=len(a),correct=correct,auto=auto,wrong=wrong,missed_review=miss,false_review=false,precision=(auto-wrong)/max(auto,1),review_recall=1-miss/max(required,1),coverage=(len(a)-required-false)/max(len(a)-required,1))
 return {"overall":one(rec),"buckets":{k:one([x for x in rec if x[3]==k]) for k in sorted(set(x[3] for x in rec))}}
p=probs(cal);choices=[]
for t in [.35,.45,.55,.65,.75]:
 for rt in [.35,.45,.55,.65,.75]:
  s=stat(cal,p,t,rt)["overall"];ok=s["precision"]>=.90 and s["review_recall"]>=.95 and s["coverage"]>=.40;choices.append((ok,s["correct"],s["precision"],t,rt,s))
ok,_,_,t,rt,s=max(choices,key=lambda z:z[:3])
arpath=root/"challenge/challenge.jsonl";assert sha(arpath)==json.loads((root/"challenge/manifest.json").read_text())["sha256"];ar=[{**r,"bucket":r["category"],"review":r["needs_review"]} for r in read(arpath)];assert len(ar)==3000
report={"name":name,"revision":info.sha,"contrastive_rows":len(sub),"head_rows":len(train),"calibration_gate":ok,"thresholds":[t,rt],"calibration":s,"fresh_synthetic":stat(fresh,probs(fresh),t,rt),"archived_3000":stat(ar,probs(ar),t,rt),"limitations":"Synthetic family-disjoint corpus; contrastive subset not entire corpus; no production integration."}
(out/"report.json").write_text(json.dumps(report,indent=2,default=lambda x:x.item() if isinstance(x,np.generic) else x));print("SETFIT_RESULT",json.dumps(report,default=lambda x:x.item() if isinstance(x,np.generic) else x),flush=True)
model.model_body.save(str(out/"encoder"),safe_serialization=True)
np.savez(out/"head.npz",coef=np.concatenate([e.coef_ for e in head.estimators_],axis=0),intercept=np.array([e.intercept_[0] for e in head.estimators_]))
