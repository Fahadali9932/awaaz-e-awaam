"""Run015 validation-only recovery study. No neural retraining or deployment."""
import hashlib,json,time,itertools,random,sys,platform
from pathlib import Path
import numpy as np
import joblib,sklearn
from sklearn.linear_model import LogisticRegression
from decision import D,PAIRS,SETS,M,decode,oracle_count
ROOT=Path("stage2-data"); F=Path("frozen/run014"); OUT=Path("run015-output");OUT.mkdir(exist_ok=True)
NAMES=["validation_legacy","validation_narrative","validation_new"]
REG=["regression_historical","regression_narrative","regression_safety","regression_fresh","regression_new"]
def read(p):return json.loads(Path(p).read_text())
def write(n,x):(OUT/n).write_text(json.dumps(x,indent=2,sort_keys=True)+"\n")
def sha(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def rows(n):return [json.loads(x) for x in (ROOT/(n+".jsonl")).read_text().splitlines() if x.strip()]
def text(a):
 import re,unicodedata
 return [re.sub(r"\s+"," ",unicodedata.normalize("NFKC",r["text"]).lower()).strip() for r in a]
def labels(a):
 return np.array([[d in r["expected"] for d in D] for r in a],bool),np.array([r["needs_review"] for r in a],bool)
def pack(a):
 y,g=labels(a);k=y.sum(1)
 return {"y":y,"g":g,"k":k,"groups":{c:np.array([r.get("category","unknown")==c for r in a]) for c in sorted({r.get("category","unknown") for r in a})}}
def mean(x):return float(x.mean()) if len(x) else None
def metrics(g,p,r,detail=False):
 y=g["y"];gold=g["g"];k=g["k"];exact=(p==y).all(1);correct=np.where(gold,r,~r&exact)
 def stat(m):
  if not m.any():return None
  return {"n":int(m.sum()),"exact":mean(exact[m]),"correct_routing":mean(correct[m]),"missed":mean((y&~p).any(1)[m]),"false_extra":mean((p&~y).any(1)[m])}
 result={"overall":stat(np.ones(len(y),bool)),"single":stat(~gold&(k==1)),"dual":stat(~gold&(k==2)),"review_sensitivity":mean(r[gold]),"valid_coverage":mean(~r[~gold]),"unsafe_auto_count":int((gold&~r).sum()),"false_review_count":int((~gold&r).sum())}
 if detail:
  result["categories"]={c:stat(m) for c,m in g["groups"].items()}
  result["pairs"]={D[a]+"+"+D[b]:stat(~gold&(k==2)&y[:,a]&y[:,b]) for a,b in PAIRS}
  result["departments"]={d:{"tp":int((p[:,i]&y[:,i]).sum()),"fp":int((p[:,i]&~y[:,i]).sum()),"fn":int((~p[:,i]&y[:,i]).sum())} for i,d in enumerate(D)}
  result["count_confusion"]=[[int(((np.minimum(k,3)==a)&(np.minimum(p.sum(1),3)==b)).sum()) for b in range(4)] for a in range(4)]
 return result
def original(p,j,t,rv):
 pred=p[:,:6]>=t;r=(p[:,6]>=rv)|(pred.sum(1)==0)|(pred.sum(1)>2)
 idx=j.argmax(1);conf=j.max(1)
 good=(idx!=21)&(conf>=t)&(pred.sum(1)<=2)
 r[~good]=True;pred[good]=M[idx[good]];r[good]=p[good,6]>=rv
 return pred,r
def load():
 checks=read(F/"checkpoints.json");sel=read(F/"selection.json")["chosen"]
 if sel["tag"]!="tfidf_control" or sel["mode"]!="joint":raise RuntimeError("unexpected source model")
 for key in ["tfidf_control","tfidf","tfidf_contrast","chain"]:
  a=checks[key];p=F/a["file"]
  if sha(p)!=a["sha256"]:raise RuntimeError("checkpoint mismatch "+key)
 if checks["tfidf_control"]["sha256"]!="19b6560303744cff021f53f0992f60e0e32010d37d07a62e126c68f717b2c280":raise RuntimeError("wrong frozen Run014 model")
 return joblib.load(F/checks["tfidf_control"]["file"]),sel,checks
def aligned(m,x,n):
 p=np.zeros((x.shape[0],n));p[:,m.classes_.astype(int)]=m.predict_proba(x);return p
def learn(v,train):
 x=v.transform(text(train));y,g=labels(train);k=y.sum(1)
 def logistic():return LogisticRegression(C=2,solver="lbfgs",max_iter=200,random_state=15026)
 count=logistic().fit(x,np.minimum(k,3))
 dual=(k==2)&~g
 pair_index=np.array([PAIRS.index(tuple(np.flatnonzero(r))) for r in y[dual]])
 pair=logistic().fit(x[dual],pair_index)
 return count,pair,{"train_n":len(train),"dual_n":int(dual.sum()),"count_distribution":np.bincount(np.minimum(k,3),minlength=4).tolist()}
def get(model,heads,n):
 a=rows(n);v,o,j=model;count,pair=heads; x=v.transform(text(a))
 p=o.predict_proba(x);q=aligned(j,x,22);c=aligned(count,x,4);z=aligned(pair,x,15)
 raw=read(Path("run015-signals")/(n+".json"))
 if raw["dataset_sha"]!=sha(ROOT/(n+".jsonl")) or len(raw["signals"])!=len(a):raise RuntimeError("signal hash mismatch")
 s={k:np.array([r[k] for r in raw["signals"]],bool) for k in ["legacy","legacy_review","extract","extract_review","guards"]}
 ms={k:float(np.mean([r[k] for r in raw["signals"]])) for k in ["legacy_ms","extract_ms","guard_all_ms"]}
 return {"a":a,"g":pack(a),"p":p,"j":q,"c":c,"z":z,"s":s,"signal_ms":ms}
def predict(x,cfg):return decode(x["p"],x["j"],x["c"],x["z"],x["s"],cfg)
def diagnostics(x,sel):
 g=x["g"];y=g["y"];valid=~g["g"];dual=valid&(g["k"]==2);p=x["p"];j=x["j"]
 a,r=original(p,j,sel["t"],sel["rv"]);best=oracle_count(p,g["k"]);eq=(a==y).all(1);joint=M[j.argmax(1)]
 return {"original":metrics(g,a,r,True),"known_count_oracle":metrics(g,best,np.zeros(len(y),bool),True),"dual_top2_exact":mean((best==y).all(1)[dual]),"dual_joint_argmax_exact":mean((joint==y).all(1)[dual]),"dual_independent_threshold_exact":mean(((p[:,:6]>=sel["t"])==y).all(1)[dual]),"dual_joint_confidence_below_threshold":mean((j.max(1)<sel["t"])[dual]),"dual_review_head_veto":mean((p[:,6]>=sel["rv"])[dual]),"dual_exact_but_held":int((dual&eq&r).sum()),"dual_wrong_and_held":int((dual&~eq&r).sum()),"joint_vs_independent_count_disagreement":mean((joint.sum(1)!=(p[:,:6]>=sel["t"]).sum(1))[valid])}
def configs():
 # Bounded grid established before any results; tune review independently of count.
 for mode in ["independent","joint_mass","learned_count","learned_pair","joint_pair","learned_fusion","joint_fusion","legacy_union","extract_union","legacy_recover"]:
  for t in [.30,.45,.60]:
   for second in [.15,.25,.35,.45]:
    for mass in ([.35,.5,.65] if mode.startswith(("joint","learned")) else [.5]):
     for review in [.40,.60,.80]:
      for rp in ["legacy","corroborated","model"]:
       yield {"mode":mode,"t":t,"second":second,"mass":mass,"third":.45,"review":review,"count3":.5,"support":.20,"review_policy":rp}
def brief(m):return {k:v for k,v in m.items() if k not in ["categories","pairs","departments","count_confusion"]}
def evaluate(cfg,sets,base):
 stats={n:metrics(x["g"],*predict(x,cfg)) for n,x in sets.items()};reasons=[]
 for n,m in stats.items():
  b=base[n]
  if m["single"]["exact"]<b["single"]["exact"]-.02-1e-9:reasons.append(n+":single")
  if m["dual"]["exact"]<b["dual"]["exact"]-1e-9:reasons.append(n+":dual")
  if m["overall"]["correct_routing"]<b["overall"]["correct_routing"]-.02-1e-9:reasons.append(n+":routing")
  if m["review_sensitivity"]<b["review_sensitivity"]-1e-9:reasons.append(n+":safety")
  if m["valid_coverage"]<b["valid_coverage"]-.05-1e-9:reasons.append(n+":coverage")
 score=float(np.mean([m[k]["exact"] for m in stats.values() for k in ["single","dual"]]))
 routing=float(np.mean([m["overall"]["correct_routing"] for m in stats.values()]))
 return {"config":cfg,"eligible":not reasons,"reasons":reasons,"score":score,"routing":routing,"validation":stats}
def main():
 model,sel,checks=load()
 if sys.argv[1]=="select":
  count,pair,meta=learn(model[0],rows("train"));joblib.dump((count,pair),OUT/"heads.joblib",compress=3);meta["sha256"]=sha(OUT/"heads.joblib");meta["bytes"]=(OUT/"heads.joblib").stat().st_size
  sets={n:get(model,(count,pair),n) for n in NAMES}
  base={n:metrics(x["g"],x["s"]["legacy"],x["s"]["legacy_review"]) for n,x in sets.items()}
  diag={n:diagnostics(x,sel) for n,x in sets.items()};write("diagnostics.json",diag)
  for n,v in diag.items():print("DUAL_DIAGNOSTIC",n,json.dumps({k:brief(q) if k in ["original","known_count_oracle"] else q for k,q in v.items()}),flush=True)
  result=[evaluate(c,sets,base) for c in configs()]
  best=max(result,key=lambda x:(x["eligible"],x["score"],x["routing"]))
  routing=max(result,key=lambda x:(x["eligible"],x["routing"],x["score"]))
  by_mode={m:max((r for r in result if r["config"]["mode"]==m),key=lambda x:(x["eligible"],x["score"],x["routing"])) for m in sorted({r["config"]["mode"] for r in result})}
  selected={"selected":best,"routing_compromise":routing,"eligible_count":sum(r["eligible"] for r in result),"evaluated":len(result),"baseline":base,"by_mode":by_mode,"all":result,"head_meta":meta,"source_model_sha256":checks["tfidf_control"]["sha256"],"source_selection":sel,"selection_split":"validation only (reused)","human_records":0,"production_promotion":False,"versions":{"python":platform.python_version(),"numpy":np.__version__,"sklearn":sklearn.__version__}}
  write("selection.json",selected)
  print("DUAL_RECOVERY_SELECTED",json.dumps({k:selected[k] for k in ["selected","routing_compromise","eligible_count","evaluated","head_meta"]}),flush=True)
 elif sys.argv[1]=="regression":
  report=read(OUT/"selection.json");heads_path=OUT/"heads.joblib"
  if sha(heads_path)!=report["head_meta"]["sha256"]:raise RuntimeError("head hash mismatch")
  heads=joblib.load(heads_path);cfg=report["selected"]["config"];other=report["routing_compromise"]["config"];out={}
  for n in REG:
   x=get(model,heads,n);g=x["g"];a,r=original(x["p"],x["j"],sel["t"],sel["rv"])
   result={"run010":metrics(g,x["s"]["legacy"],x["s"]["legacy_review"],True),"run012":metrics(g,x["s"]["extract"],x["s"]["extract_review"],True),"run014":metrics(g,a,r,True),"run015":metrics(g,*predict(x,cfg),True),"routing_compromise":metrics(g,*predict(x,other),True),"diagnosis":diagnostics(x,sel),"signal_ms":x["signal_ms"]}
   # Python single-request timings include TF-IDF and all heads. Precomputed TS signals excluded, separately measured.
   v,o,j=model;count,pair=heads;times=[];rng=random.Random(15026)
   for i in rng.sample(range(len(x["a"])),min(100,len(x["a"]))):
    t=time.perf_counter();feat=v.transform(text([x["a"][i]]));pp=o.predict_proba(feat);jj=aligned(j,feat,22);cc=aligned(count,feat,4);zz=aligned(pair,feat,15)
    decode(pp,jj,cc,zz,{k:z[i:i+1] for k,z in x["s"].items()},cfg);times.append((time.perf_counter()-t)*1000)
   result["python_latency"]={"mean_ms":float(np.mean(times)),"p95_ms":float(np.percentile(times,95)),"n":len(times),"includes":"TF-IDF, all frozen and learned heads, Python decision only; excludes TS signals"}
   out[n]=result
   print("DUAL_REGRESSION",n,json.dumps({k:brief(result[k]) for k in ["run010","run012","run014","run015","routing_compromise"]}|{"python_latency":result["python_latency"],"signal_ms":result["signal_ms"]}),flush=True)
  write("regression.json",out);print("DUAL_RECOVERY_COMPLETE",json.dumps({"eligible":report["selected"]["eligible"],"config":cfg,"production_promotion":False,"human_records":0}),flush=True)
 else:raise RuntimeError("select or regression")
if __name__=="__main__":main()
