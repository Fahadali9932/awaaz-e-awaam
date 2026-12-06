"""Bounded matched frozen-encoder probe. Public synthetic examples only."""
import json,sys,time,random,itertools,collections,os
from pathlib import Path
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.multiclass import OneVsRestClassifier
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.pipeline import FeatureUnion
import torch
from huggingface_hub import HfApi
from transformers import AutoModel,AutoTokenizer
torch.set_num_threads(2)
root=Path("stage2-probe");out=Path("stage2-probe-output");out.mkdir(exist_ok=True)
D=["kelectric","kmc","kwsc","sbca","ssgc","sswmb"]
def read(n):return [json.loads(l) for l in (root/(n+".jsonl")).read_text().splitlines() if l.strip()]
def sample(rows,n):
 # round robin among routing classes, deterministic; match exactly across all representations.
 rng=random.Random(14026);groups=collections.defaultdict(list)
 for r in rows:groups["review" if r["needs_review"] else "+".join(sorted(r["expected"]))].append(r)
 for g in groups.values():rng.shuffle(g)
 keys=sorted(groups);result=[]
 while len(result)<n and any(groups.values()):
  for k in keys:
   if groups[k] and len(result)<n:result.append(groups[k].pop())
 return result
train=sample(read("train"),264);val=sample(read("validation"),132)
def y(a):return np.array([[int(d in r["expected"]) for d in D]+[int(r["needs_review"])] for r in a])
def score(p):
 gold=y(val);pred=p[:,:6]>=.5;r=(p[:,6]>=.5)|(pred.sum(1)==0)|(pred.sum(1)>2);exact=(pred==gold[:,:6]).all(1);g=gold[:,6].astype(bool)
 return {"n":len(val),"exact":float(exact.mean()),"single":float(exact[(gold[:,:6].sum(1)==1)&~g].mean()),"dual":float(exact[(gold[:,:6].sum(1)==2)&~g].mean()),"correct_routing":float(np.where(g,r,~r&exact).mean()),"review_sensitivity":float(r[g].mean()),"valid_coverage":float((~r[~g]).mean())}
def fit(x,z):return score(OneVsRestClassifier(LogisticRegression(C=2,max_iter=250,solver="liblinear",random_state=14026)).fit(x,y(train)).predict_proba(z))
def finish(name,res):
 (out/(name+".json")).write_text(json.dumps(res,indent=2)+"\n");print("PRETRAINED_PROBE",name,json.dumps(res),flush=True)
def run(name):
 t=time.perf_counter()
 if name=="tfidf":
  v=FeatureUnion([("word",TfidfVectorizer(ngram_range=(1,2),sublinear_tf=True)),("char",TfidfVectorizer(analyzer="char",ngram_range=(3,5),sublinear_tf=True))]);a=v.fit_transform([r["text"] for r in train]);b=v.transform([r["text"] for r in val]);finish(name,{"status":"completed","train_n":len(train),"validation_n":len(val),"metrics":fit(a,b),"seconds":time.perf_counter()-t});return
 repo={"muril":"google/muril-base-cased","minilm":"sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"}[name]
 info=HfApi().model_info(repo,token=False,timeout=30);rev=info.sha;files=[s.rfilename for s in info.siblings]
 license=getattr(info.card_data,"license",None)
 if license not in ("apache-2.0","mit","bsd-3-clause"):raise RuntimeError("Unconfirmed permitted model license: "+str(license))
 if not any(f=="model.safetensors" or f=="model.safetensors.index.json" for f in files):
  finish(name,{"status":"unavailable","repo":repo,"revision":rev,"license":license,"reason":"No official safetensors checkpoint; pickle weight loading intentionally prohibited"});return
 tok=AutoTokenizer.from_pretrained(repo,revision=rev,trust_remote_code=False,token=False)
 model=AutoModel.from_pretrained(repo,revision=rev,trust_remote_code=False,use_safetensors=True,token=False).eval()
 window=128 if name=="minilm" else 256
 def encode(a):
  result=[];chunks=[];owners=[]
  for i,r in enumerate(a):
   ids=tok.encode(r["text"],add_special_tokens=False);width=window-tok.num_special_tokens_to_add(pair=False);step=max(1,width-24)
   for k in range(0,max(1,len(ids)),step):
    chunk=ids[k:k+width];chunks.append(tok.build_inputs_with_special_tokens(chunk));owners.append(i)
    if k+width>=len(ids):break
  accum=np.zeros((len(a),model.config.hidden_size),dtype=np.float64);counts=np.zeros(len(a))
  with torch.inference_mode():
   for k in range(0,len(chunks),16):
    batch=tok.pad({"input_ids":chunks[k:k+16]},padding=True,return_tensors="pt")
    z=model(**batch).last_hidden_state;m=batch["attention_mask"].unsqueeze(-1)
    v=(z*m).sum(1)/m.sum(1).clamp(min=1)
    for owner,row in zip(owners[k:k+16],v.numpy()):accum[owner]+=row;counts[owner]+=1
  result=accum/counts[:,None].clip(min=1);return result/np.linalg.norm(result,axis=1,keepdims=True).clip(min=1e-12),len(chunks)
 a,ac=encode(train);b,bc=encode(val)
 finish(name,{"status":"completed","repo":repo,"revision":rev,"license":license,"train_n":len(train),"validation_n":len(val),"train_chunks":ac,"validation_chunks":bc,"window":window,"metrics":fit(a,b),"seconds":time.perf_counter()-t,"limitations":"Frozen mean-pooled embeddings, small matched synthetic probe, not full training or target-runtime benchmark"})
name=sys.argv[1]
try:run(name)
except Exception as e:
 finish(name,{"status":"unavailable","error_type":type(e).__name__,"reason":str(e)[:500],"production_promotion":False});sys.exit(0)
