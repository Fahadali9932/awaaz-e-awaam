"""Read-only neural checkpoint diagnosis. No retraining, no threshold fitting on test."""
import json,sys,os,collections,hashlib
from pathlib import Path
import numpy as np,torch
from transformers import AutoModel,AutoConfig,AutoTokenizer
from safetensors.torch import load_file
from pilot_lab import Model,open_model,D
root=Path(os.environ["RUNNER_TEMP"])
ck=root/"pilot"
torch.set_num_threads(4)
cfg=AutoConfig.from_pretrained(ck/"encoder-config",local_files_only=True)
tok=AutoTokenizer.from_pretrained(ck/"tokenizer",local_files_only=True)
m=Model(cfg);m.load_state_dict(load_file(str(ck/"model.safetensors")),strict=True);m.eval()
policy=json.loads((ck/"policy.json").read_text());print("SAVED_POLICY",json.dumps(policy),flush=True)
path=root/"challenge/challenge.jsonl";manifest=json.loads((root/"challenge/manifest.json").read_text());assert hashlib.sha256(path.read_bytes()).hexdigest()==manifest["sha256"]
rr=[json.loads(x) for x in path.read_text().splitlines() if x.strip()];assert len(rr)==3000
out=[]
with torch.inference_mode():
 for k in range(0,len(rr),32):
  batch=rr[k:k+32];x=tok(["query: "+r["text"] for r in batch],padding=True,truncation=True,max_length=256,return_tensors="pt")
  out.extend(m(x).sigmoid().tolist())
p=np.array(out);report={}
for bucket in sorted({r["category"] for r in rr}):
 ids=[i for i,r in enumerate(rr) if r["category"]==bucket and not r["needs_review"]]
 if not ids:continue
 exact=0;forced_counts=collections.Counter();true_counts=collections.Counter()
 for i in ids:
  expected=set(rr[i]["expected"]);pred={D[j] for j in np.argsort(p[i,:6])[-len(expected):]};exact+=pred==expected;forced_counts.update(pred);true_counts.update(expected)
 report[bucket]={"n":len(ids),"oracle_cardinality_correct":exact,"oracle_cardinality_accuracy":exact/len(ids),"predicted_dept_counts":dict(forced_counts),"target_dept_counts":dict(true_counts),"mean_review_score":float(p[ids,6].mean())}
review=np.array([r["needs_review"] for r in rr]);diag={"policy":policy,"oracle_cardinality":report,"review_scores":{"required_mean":float(p[review,6].mean()),"routable_mean":float(p[~review,6].mean())},"limitations":"Oracle cardinality is a diagnostic upper bound for top-k ranking, not a deployable decision policy. Archived synthetic test, no new model or threshold selected."}
Path("raw-diagnostic.json").write_text(json.dumps(diag,indent=2));print("RAW_DIAGNOSTIC",json.dumps(diag),flush=True)
classify,_,_=open_model(ck)
for i in [0,600,1500,2999]:
 d=classify(rr[i]["text"]);pred=p[i];ds=sorted(d for d,v in zip(D,pred[:6]) if v>=policy["department_threshold"]);hold=pred[6]>=policy["review_threshold"] or not 1<=len(ds)<=2
 assert d["review"]==hold and d["departments"]==([] if hold else ds)
print("CHECKPOINT_SERVING_PARITY_OK",flush=True)
