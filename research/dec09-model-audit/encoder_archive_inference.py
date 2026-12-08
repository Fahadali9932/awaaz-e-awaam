"""Inference-only replay of V56/V57 saved heads and tuned final blocks."""
import os,sys,json,time,itertools
from pathlib import Path
import numpy as np,joblib,torch
from transformers import AutoModel,AutoTokenizer
root=Path(os.environ["RUNNER_TEMP"]);key=os.environ["ENCODER"]
base=Path("history/tools/ai_factory").resolve()
sys.path.insert(0,str(base/"v56"));from bench_common import probs,decide,metric,DEPTS
ROUTES=[(d,) for d in DEPTS]+[tuple(sorted(x)) for x in itertools.combinations(DEPTS,2)]+[()]
cases=json.loads((root/"audit/model-audit-results.json").read_text())["cases"]
for c in cases:c["review"]=not c["expected"]
torch.set_num_threads(4)
saved=joblib.load(root/"v56/head.joblib");v57=joblib.load(root/"v57/frozen_probes.joblib")
name=saved["model_id"];rev=saved["revision"];assert v57["model_id"]==name and v57["revision"]==rev and len(rev)==40
tok=AutoTokenizer.from_pretrained(name,revision=rev,trust_remote_code=False)
model=AutoModel.from_pretrained(name,revision=rev,trust_remote_code=False,use_safetensors=True).eval()
maxlen=saved["max_length"];prefix=saved["prefix"]
results={}
def embeddings():
 out=[]
 for start in range(0,len(cases),16):
  x=tok([prefix+c["text"] for c in cases[start:start+16]],padding=True,truncation=True,max_length=maxlen,return_tensors="pt")
  with torch.inference_mode():
   y=model(**x).last_hidden_state;mask=x["attention_mask"].unsqueeze(-1)
   z=torch.nn.functional.normalize((y*mask).sum(1)/mask.sum(1).clamp(min=1),dim=1)
  out.append(z.numpy())
 return np.concatenate(out)
def routes(p,cfg):
 out=[]
 for x in p:
  i=int(x.argmax());r=np.sort(x);review=i==21 or x[i]<cfg["threshold"] or r[-1]-r[-2]<cfg["margin"]
  out.append({"departments":[] if review else sorted(ROUTES[i]),"review":bool(review)})
 return out
def score(label,p):
 summary={}
 for k,sl in [("overall",slice(None)),("original",slice(0,114)),("challenge",slice(114,140)),("verification",slice(140,None))]:
  m=metric(cases[sl],p[sl])["all"];summary[k]={"n":m["n"],"correct":m["correct"],"routed":m["auto"],"wrong":m["auto"]-m["correct_auto"],"accuracy":m["accuracy"]}
 results[label]={"summary":summary,"predictions":p};print("ENCODER_BENCH "+json.dumps({"name":label,**summary}),flush=True)
x=embeddings();cfg=saved["policy"];score("V56 "+key,decide(probs(saved["heads"],x),cfg["department_threshold"],cfg["review_threshold"]))
lr=v57["route_probe"];p=np.zeros((len(x),22));p[:,lr.classes_.astype(int)]=lr.predict_proba(x);score("V57 "+key+" frozen",routes(p,v57["policy"]))
tuned=root/"v57/partial_tuned.pt"
if tuned.exists():
 z=torch.load(tuned,map_location="cpu",weights_only=True);assert z["model_id"]==name and z["revision"]==rev
 model.encoder.layer[-1].load_state_dict(z["last_block"]);model.eval()
 head=torch.nn.Linear(model.config.hidden_size,22);head.load_state_dict(z["head"]);head.eval()
 with torch.inference_mode():p=torch.softmax(head(torch.from_numpy(embeddings())),dim=1).numpy()
 score("V57 "+key+" tuned",routes(p,z["policy"]))
Path("encoder-"+key+".json").write_text(json.dumps(results,indent=2));print("ENCODER_TOTAL",key,len(results),flush=True)
