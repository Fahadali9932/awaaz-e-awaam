"""Replay archived compact student and decomposer checkpoints, no training."""
import os,sys,json,time,hashlib
from pathlib import Path
import numpy as np,torch
from safetensors.torch import load_file
root=Path(os.environ["RUNNER_TEMP"])
base=Path("history/tools/ai_factory/arif/master-program").resolve()
sys.path.insert(0,str(base/"independent"));sys.path.insert(0,str(base/"targeted"))
from student import Student,encode,outputs,choose
from train import Decomposer,enc,infer,decision
torch.set_num_threads(2)
cases=json.loads((root/"audit/model-audit-results.json").read_text())["cases"]
# Inference input has no gold labels or gold issue spans.
inputs=[{"id":str(i),"text":r["text"],"expected":[],"needs_review":False} for i,r in enumerate(cases)]
results={};errors={}
def read(p):return json.loads(p.read_text())
def score(name,fn):
 try:
  start=time.perf_counter();p=fn();elapsed=(time.perf_counter()-start)*1000
  assert len(p)==len(cases)
  rr=[]
  for c,x in zip(cases,p):
   actual=[] if x["review"] else sorted(set(x["predicted"]))
   rr.append({"bucket":c["bucket"],"expected":c["expected"],"actual":actual,"review":bool(x["review"]),"correct":bool(x["review"])==(not c["expected"]) and actual==c["expected"]})
  def stat(a):return {"n":len(a),"correct":sum(x["correct"] for x in a),"routed":sum(bool(x["actual"]) for x in a),"wrong":sum(bool(x["actual"]) and not x["correct"] for x in a)}
  summary={"overall":stat(rr),"original":stat(rr[:114]),"challenge":stat(rr[114:140]),"verification":stat(rr[140:]),"buckets":{b:stat([x for x in rr if x["bucket"]==b]) for b in sorted(set(x["bucket"] for x in rr))},"batch_elapsed_ms":elapsed}
  results[name]={"summary":summary,"records":rr};print("COMPACT_BENCH "+json.dumps({"name":name,**summary}),flush=True)
  return p
 except Exception as e:errors[name]=str(e);print("COMPACT_ERROR "+json.dumps({"name":name,"error":str(e)}),flush=True)
def student_pred():
 d=root/"student/independent-output";cfg=read(d/"student-config.json");v=cfg["vocab"];m=Student(len(v)+2);m.load_state_dict(load_file(str(d/"student.safetensors")));return [choose(p,cfg["policy"]) for p in outputs(m,[encode(r,v) for r in inputs])]
old=score("Independent student",student_pred)
def decomp(directory,config,weights):
 if old is None:raise RuntimeError("student unavailable")
 d=root/directory;cfg=read(d/config);p=d/weights
 if "model_sha256" in cfg:assert hashlib.sha256(p.read_bytes()).hexdigest()==cfg["model_sha256"]
 v=cfg["vocab"];m=Decomposer(len(v)+2);m.load_state_dict(load_file(str(p)));return [decision(a,b,cfg["policy"]) for a,b in zip(infer(m,[enc(r,v) for r in inputs]),old)]
for name,d,c,w in [("Targeted decomposer","targeted/targeted-output","config.json","decomposer.safetensors"),("Long narrative decomposer","long/long10k-output","config.json","long-decomposer.safetensors"),("Final20K pattern stage","final/final20k-output","config-stage1.json","pattern-stage1.safetensors"),("Final20K dual stage","final/final20k-output","config-stage2.json","dual-stage2.safetensors")]:
 score(name,lambda d=d,c=c,w=w:decomp(d,c,w))
Path("compact-archive-results.json").write_text(json.dumps({"results":results,"errors":errors},indent=2));print("COMPACT_TOTAL "+json.dumps({"completed":len(results),"errors":errors}),flush=True)
