"""Bounded frozen token-role representation probe. Not a full training competitor."""
import json,sys,time,random,collections
from pathlib import Path
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.feature_extraction import DictVectorizer
from sklearn.metrics import f1_score
from tagger import tokens,gold,features,R
import torch
from huggingface_hub import HfApi
from transformers import AutoTokenizer,AutoModel
torch.set_num_threads(2)
root=Path("semantic-probe");out=Path("semantic-probe-output");out.mkdir(exist_ok=True)
def read(n):return [json.loads(x) for x in (root/(n+".jsonl")).read_text().splitlines() if x.strip()]
def sample(a,n):
 g=collections.defaultdict(list);rng=random.Random(16026)
 for r in a:g[r["category"]].append(r)
 for z in g.values():rng.shuffle(z)
 b=[]
 while len(b)<n and any(g.values()):
  for k in sorted(g):
   if g[k] and len(b)<n:b.append(g[k].pop())
 return b
a=sample(read("train"),88);b=sample(read("validation"),44)
ya=np.concatenate([gold(r)[0] for r in a]);yb=np.concatenate([gold(r)[0] for r in b])
def save(name,x):
 (out/(name+".json")).write_text(json.dumps(x,indent=2)+"\n");print("SEMANTIC_PROBE",name,json.dumps(x),flush=True)
def run(name):
 t=time.perf_counter();meta={}
 if name=="linear":
  v=DictVectorizer()
  def f(rs):return [features(z,i) for r in rs for z in [tokens(r)] for i in range(len(z))]
  x=v.fit_transform(f(a));z=v.transform(f(b))
 else:
  repo={"xlmr":"FacebookAI/xlm-roberta-base","labse":"sentence-transformers/LaBSE"}[name]
  info=HfApi().model_info(repo,token=False,timeout=30);rev=info.sha;lic=getattr(info.card_data,"license",None)
  meta={"repo":repo,"revision":rev,"license":lic}
  if lic not in ("apache-2.0","mit","bsd-3-clause"):raise RuntimeError("permitted model license not confirmed")
  if not any(s.rfilename in ("model.safetensors","model.safetensors.index.json") for s in info.siblings):
   save(name,{"status":"unavailable","reason":"no official safetensors weights",**meta});return
  tok=AutoTokenizer.from_pretrained(repo,revision=rev,trust_remote_code=False,use_fast=True,token=False)
  model=AutoModel.from_pretrained(repo,revision=rev,trust_remote_code=False,use_safetensors=True,token=False).eval()
  if not tok.is_fast:raise RuntimeError("fast word alignment unavailable")
  def enc(rs):
   result=[]
   for r in rs:
    ts=tokens(r);acc=np.zeros((len(ts),model.config.hidden_size),np.float32);counts=np.zeros(len(ts),np.int32)
    # Windows of 48 words, with overlap; no silent missing token labels.
    for start in range(0,len(ts),40):
     chunk=ts[start:start+48]
     batch=tok(chunk,is_split_into_words=True,return_tensors="pt",truncation=False)
     if batch["input_ids"].shape[1]>512:raise RuntimeError("word chunk exceeds 512 tokens")
     ids=batch.word_ids()
     with torch.inference_mode():h=model(**batch).last_hidden_state[0].numpy()
     for j,w in enumerate(ids):
      if w is not None:acc[start+w]+=h[j];counts[start+w]+=1
     if start+48>=len(ts):break
    if np.any(counts==0):raise RuntimeError("token alignment incomplete")
    result.append(acc/counts[:,None])
   return np.concatenate(result)
  x=enc(a);z=enc(b)
 clf=LogisticRegression(C=2,max_iter=150,random_state=16026).fit(x,ya);p=clf.predict(z)
 save(name,{"status":"completed","train_n":len(a),"validation_n":len(b),"train_tokens":len(ya),"validation_tokens":len(yb),"role_macro_f1":float(f1_score(yb,p,labels=list(range(6)),average="macro",zero_division=0)),"active_token_f1":float(f1_score(yb==1,p==1,zero_division=0)),"role_f1":dict(zip(R,f1_score(yb,p,labels=list(range(6)),average=None,zero_division=0).tolist())),"seconds":time.perf_counter()-t,**meta})
name=sys.argv[1]
try:run(name)
except Exception as e:save(name,{"status":"unavailable","error_type":type(e).__name__,"reason":str(e)[:500]})
