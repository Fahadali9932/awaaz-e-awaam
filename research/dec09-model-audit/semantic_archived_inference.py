"""Replay historical semantic classifiers using archived weights and frozen validation selection."""
import os,sys,json,hashlib,time,importlib.util
from pathlib import Path
import numpy as np,joblib,torch
root=Path(os.environ["RUNNER_TEMP"]);base=Path("history/tools/ai_factory/arif").resolve()
def read(p):return json.loads(p.read_text())
cases=read(root/"audit/model-audit-results.json")["cases"]
s0=read(root/"semantic-signals.json");s={k:np.array([r[k] for r in s0],bool) for k in ["legacy","legacy_review","extract","extract_review","guards"]}
D=["kelectric","kmc","kwsc","sbca","ssgc","sswmb"]
results={};errors={}
def load(name,rel):
 p=base/rel;sys.path.insert(0,str(p.parent));spec=importlib.util.spec_from_file_location(name,p);m=importlib.util.module_from_spec(spec);sys.modules[name]=m;spec.loader.exec_module(m);return m
def check(p,h):
 if hashlib.sha256(p.read_bytes()).hexdigest()!=h:raise ValueError("checkpoint hash mismatch "+str(p))
 return p
def evaluate(name,fn):
 try:
  start=time.perf_counter();pred,review=fn();elapsed=(time.perf_counter()-start)*1000
  assert len(pred)==len(review)==len(cases)
  rr=[]
  for c,p,r in zip(cases,pred,review):
   labels=[] if r else [d for d,b in zip(D,p) if b]
   correct=bool(r)==(not c["expected"]) and labels==c["expected"]
   rr.append({"bucket":c["bucket"],"actual":labels,"expected":c["expected"],"review":bool(r),"correct":bool(correct)})
  def stat(a):return {"n":len(a),"correct":sum(r["correct"] for r in a),"wrong":sum(bool(r["actual"]) and not r["correct"] for r in a),"routed":sum(bool(r["actual"]) for r in a)}
  summary={"overall":stat(rr),"original":stat(rr[:114]),"challenge":stat(rr[114:140]),"verification":stat(rr[140:]),"buckets":{b:stat([r for r in rr if r["bucket"]==b]) for b in sorted(set(r["bucket"] for r in rr))},"batch_elapsed_ms":elapsed}
  results[name]={"summary":summary,"records":rr};print("SEM_ARCHIVE_BENCH "+json.dumps({"name":name,**summary}),flush=True)
 except Exception as e:
  errors[name]=str(e);print("SEM_ARCHIVE_ERROR "+json.dumps({"name":name,"error":str(e)}),flush=True)
evaluate("Run012 extracted grievances",lambda:(s["extract"],s["extract_review"]))
t14=load("archive_run014","run014/train.py")
checks=read(root/"run014/checkpoints.json");report=read(root/"run014/selection.json")
def model14(tag):
 ck=checks[tag];p=check(root/"run014"/ck["file"],ck["sha256"])
 if p.suffix==".joblib":return joblib.load(p)
 z=torch.load(p,map_location="cpu",weights_only=True);m=t14.Encoder(z["kind"]);m.load_state_dict(z["state_dict"]);return m.eval()
def replay14(tag,cfg):
 m=model14(tag);p,j=t14.get_probs(m,cfg["kind"],cases);return t14.decode(p,j,cfg["mode"],cfg["t"],cfg["rv"])
for tag in checks:
 cfg=max((r for r in report["all"] if r["tag"]==tag),key=lambda r:(r["eligible"],r["score"],r["routing"]))
 evaluate("Run014 "+tag,lambda tag=tag,cfg=cfg:replay14(tag,cfg))
def replay15(cfg):
 r=load("archive_run015","run015/recover.py");v,o,j=model14("tfidf_control");count,pair=joblib.load(root/"run015/heads.joblib");x=v.transform(r.text(cases))
 return r.decode(o.predict_proba(x),r.aligned(j,x,22),r.aligned(count,x,4),r.aligned(pair,x,15),s,cfg)
report15=read(root/"run015/selection.json")
for name in ["selected","routing_compromise"]:evaluate("Run015 "+name,lambda name=name:replay15(report15[name]["config"]))
def replay16():
 r=load("archive_run016","run016/study.py");rep=read(root/"run016/selection.json");cfg=rep["winner"]["config"]
 for n,m in rep["checkpoints"].items():check(root/"run016"/n,m["sha256"])
 whole=joblib.load(root/"run016/whole.joblib");p,c=r.whole_probs(whole,cases)
 if cfg["tag"]=="linear":model=joblib.load(root/"run016/linear.joblib");fn=r.predict_linear
 else:model=r.Tagger();model.load_state_dict(torch.load(root/"run016/bigru.pt",map_location="cpu",weights_only=True));model.eval();fn=r.predict_neural
 t=cfg["tag_t"];ss=[r.tag_summary(*fn(model,x),t,t) for x in cases]
 return r.predict({"s":s,"p":p,"c":c,"summaries":{(cfg["tag"],t):(np.array([x[0] for x in ss]),np.array([x[1] for x in ss]))}},cfg)
evaluate("Run016 frozen semantic selection",replay16)
Path("semantic-archived-results.json").write_text(json.dumps({"results":results,"errors":errors},indent=2));print("SEM_ARCHIVE_TOTAL "+json.dumps({"completed":len(results),"errors":errors}),flush=True)
