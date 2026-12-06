import sys,json,time,hashlib,random,platform
from pathlib import Path
import numpy as np
import joblib,torch,sklearn
from tagger import D,R,gold,fit_linear,predict_linear,fit_neural,predict_neural,fit_whole,whole_probs,tag_summary,Tagger,tokens
from itertools import combinations
from sklearn.metrics import f1_score
ROOT=Path("semantic-data");OUT=Path("run016-output");OUT.mkdir(exist_ok=True)
SETS=[(i,) for i in range(6)]+list(combinations(range(6),2))
M=np.array([[i in s for i in range(6)] for s in SETS])
def read(p):return json.loads(Path(p).read_text())
def sha(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def write(n,a):(OUT/n).write_text(json.dumps(a,indent=2,sort_keys=True)+"\n")
def rows(n):return [json.loads(l) for l in (ROOT/(n+".jsonl")).read_text().splitlines() if l.strip()]
def mean(a):return float(np.mean(a)) if len(a) else None
def pack(a):
 y=np.array([[d in r["expected"] for d in D] for r in a],bool);g=np.array([r["needs_review"] for r in a],bool)
 return {"y":y,"g":g,"k":y.sum(1),"cat":{c:np.array([r.get("category","unknown")==c for r in a]) for c in sorted({r.get("category","unknown") for r in a})}}
def metric(g,p,r,detail=False):
 y=g["y"];gold=g["g"];k=g["k"];eq=(p==y).all(1);correct=np.where(gold,r,~r&eq)
 def stat(m):
  if not m.any():return None
  return {"n":int(m.sum()),"exact":mean(eq[m]),"correct_routing":mean(correct[m]),"missed":mean((y&~p).any(1)[m]),"false_extra":mean((p&~y).any(1)[m])}
 m={"overall":stat(np.ones(len(y),bool)),"single":stat(~gold&(k==1)),"dual":stat(~gold&(k==2)),"count_accuracy":mean(np.minimum(k,3)==np.minimum(p.sum(1),3)),"review_sensitivity":mean(r[gold]),"valid_coverage":mean(~r[~gold]),"unsafe_auto_count":int((gold&~r).sum()),"false_review_count":int((~gold&r).sum())}
 if detail:
  m["categories"]={c:stat(a) for c,a in g["cat"].items()}
  m["pairs"]={D[a]+"+"+D[b]:stat(~gold&(k==2)&y[:,a]&y[:,b]) for a,b in combinations(range(6),2)}
 return m
def token_metrics(a,pred):
 gt=[];gr=[];gd=[];pd=[];oracle=[];learned=[];exact_dept=[]
 for row,(role,dep) in zip(a,pred):
  if not row.get("spans"):continue
  r,d=gold(row);gt.extend(r);gr.extend(role.argmax(1));gd.extend(d);pd.extend(dep.argmax(1))
  q,_=tag_summary(role,dep,.4,.4);qg,_=tag_summary(np.eye(len(R))[r],dep,.4,.4)
  learned.append(q);oracle.append(qg);exact_dept.append([x in row["expected"] for x in D])
 if not gt:return None
 gt=np.array(gt);gr=np.array(gr);gd=np.array(gd);pd=np.array(pd);active=gt==1
 return {"tokens":len(gt),"role_macro_f1":float(f1_score(gt,gr,labels=list(range(len(R))),average="macro",zero_division=0)),"role_f1":dict(zip(R,f1_score(gt,gr,labels=list(range(len(R))),average=None,zero_division=0).tolist())),"active_token_f1":float(f1_score(gt==1,gr==1,zero_division=0)),"department_on_gold_active_token_accuracy":mean((gd==pd)[active]),"active_role_oracle_dept_exact":mean((np.array(oracle)==np.array(exact_dept)).all(1)),"learned_active_dept_exact":mean((np.array(learned)==np.array(exact_dept)).all(1))}
def frozen14():
 f=Path("frozen/run014");c=read(f/"checkpoints.json")["tfidf_control"];p=f/c["file"]
 if sha(p)!=c["sha256"] or c["sha256"]!="19b6560303744cff021f53f0992f60e0e32010d37d07a62e126c68f717b2c280":raise RuntimeError("frozen checkpoint mismatch")
 return joblib.load(p),read(f/"selection.json")["chosen"]
def old14(model,sel,a):
 import unicodedata,re
 v,o,j=model;x=v.transform([re.sub(r"\s+"," ",unicodedata.normalize("NFKC",r["text"]).lower()).strip() for r in a]);p=o.predict_proba(x);q=np.zeros((len(a),22));q[:,j.classes_]=j.predict_proba(x)
 pred=p[:,:6]>=sel["t"];r=(p[:,6]>=sel["rv"])|(pred.sum(1)==0)|(pred.sum(1)>2)
 idx=q.argmax(1);good=(idx!=21)&(q.max(1)>=sel["t"])&(pred.sum(1)<=2);r[~good]=True;pred[good]=M[idx[good]];r[good]=p[good,6]>=sel["rv"];return pred,r
def get(n,models):
 a=rows(n);lin,neu,whole=models;raw=read(ROOT/(n+"-signals.json"))
 if raw["sha"]!=sha(ROOT/(n+".jsonl")) or len(raw["signals"])!=len(a):raise RuntimeError("signal mismatch")
 s={k:np.array([z[k] for z in raw["signals"]],bool) for k in ["legacy","legacy_review","extract","extract_review","guards"]}
 tm={k:mean([z[k] for z in raw["signals"]]) for k in ["legacy_ms","extract_ms","guard_ms"]}
 p,c=whole_probs(whole,a)
 tags={k:[fn(m,r) for r in a] for k,fn,m in [("linear",predict_linear,lin),("bigru",predict_neural,neu)]}
 summaries={}
 for name,z in tags.items():
  for t in [.35,.50,.65]:
   ss=[tag_summary(u,v,t,t) for u,v in z];summaries[name,t]=(np.array([x[0] for x in ss]),np.array([x[1] for x in ss]))
 return {"a":a,"g":pack(a),"s":s,"p":p,"c":c,"summaries":summaries,"token":{k:token_metrics(a,z) for k,z in tags.items()},"signal_ms":tm}
def predict(x,cfg):
 s=x["s"];p=x["p"];c=x["c"];t=cfg["t"];mode=cfg["mode"];whole=p[:,:6]>=t
 tag,u=x["summaries"][cfg["tag"],cfg["tag_t"]]
 if mode=="whole":a=whole.copy();unc=np.zeros(len(a),bool)
 elif mode=="count":
  rank=np.argsort(-p[:,:6],axis=1);count=c.argmax(1);a=np.zeros_like(whole)
  for i,k in enumerate(count):a[i,rank[i,:int(k)]]=True
  unc=(count==0)|(count>=3)
 elif mode=="tag":a=tag.copy();unc=u.copy()
 elif mode=="fusion":
  a=whole|(tag&(p[:,:6]>=.15));unc=u.copy()
 elif mode=="legacy_recover":
  a=s["legacy"].copy();extra=tag&~a&(p[:,:6]>=.20);eligible=(a.sum(1)==1)&(extra.sum(1)==1);a[eligible]|=extra[eligible];unc=u.copy()
 else:raise ValueError(mode)
 credible3=(p[:,:6]>=.45).sum(1)>=3
 credible3|=(tag.sum(1)>=3) if mode!="whole" else False
 a[credible3]|=whole[credible3]
 review=(a.sum(1)==0)|(a.sum(1)>2)|credible3|unc|(p[:,6]>=cfg["review"])
 if cfg["hold"]=="legacy":review|=s["legacy_review"]
 for i,m in enumerate(M):review|=(a==m).all(1)&s["guards"][:,i]
 return a,review
def candidates():
 for mode in ["whole","count","tag","fusion","legacy_recover"]:
  for tag in (["linear"] if mode in ("whole","count") else ["linear","bigru"]):
   for tag_t in ([.5] if mode in ("whole","count") else [.35,.50,.65]):
    for t in [.3,.45,.6]:
     for review in [.4,.6,.8]:
      for hold in ["model","legacy"]:yield {"mode":mode,"tag":tag,"tag_t":tag_t,"t":t,"review":review,"hold":hold}
def evaluate(cfg,sets,base):
 m={n:metric(x["g"],*predict(x,cfg)) for n,x in sets.items()};reasons=[]
 for n,a in m.items():
  b=base[n]
  for k,delta in [("single",.02),("dual",0)]:
   if a[k] and b[k] and a[k]["exact"]<b[k]["exact"]-delta-1e-9:reasons.append(n+":"+k)
  if a["overall"]["correct_routing"]<b["overall"]["correct_routing"]-.02-1e-9:reasons.append(n+":routing")
  for k,delta in [("review_sensitivity",0),("valid_coverage",.05)]:
   if b[k] is not None and a[k]<b[k]-delta-1e-9:reasons.append(n+":"+k)
 return {"config":cfg,"eligible":not reasons,"reasons":reasons,"score":mean([a[k]["exact"] for a in m.values() for k in ("single","dual") if a[k]]),"routing":mean([a["overall"]["correct_routing"] for a in m.values()]),"validation":m}
def brief(m):return {k:v for k,v in m.items() if k not in ("categories","pairs")}
def main():
 mode=sys.argv[1]
 if mode=="select":
  a=rows("train_spans");b=rows("train_whole")
  lin=fit_linear(a);neu=fit_neural(a);whole=fit_whole(b)
  joblib.dump(lin,OUT/"linear.joblib",compress=3);joblib.dump(whole,OUT/"whole.joblib",compress=3);torch.save(neu.state_dict(),OUT/"bigru.pt")
  ck={n:{"sha256":sha(OUT/n),"bytes":(OUT/n).stat().st_size} for n in ["linear.joblib","whole.joblib","bigru.pt"]}
  sets={n:get(n,(lin,neu,whole)) for n in ["validation_legacy","validation_narrative","validation_new","validation_semantic"]}
  base={n:metric(x["g"],x["s"]["legacy"],x["s"]["legacy_review"]) for n,x in sets.items()}
  allr=[evaluate(c,sets,base) for c in candidates()]
  winner=max(allr,key=lambda a:(a["eligible"],a["score"],a["routing"]))
  best_by_mode={k:max((a for a in allr if a["config"]["mode"]==k),key=lambda a:(a["eligible"],a["score"],a["routing"])) for k in sorted({a["config"]["mode"] for a in allr})}
  report={"winner":winner,"eligible":sum(a["eligible"] for a in allr),"tested":len(allr),"all":allr,"baseline":base,"best_by_mode":best_by_mode,"token_metrics":{n:x["token"] for n,x in sets.items()},"checkpoints":ck,"data_manifest":read(ROOT/"manifest.json"),"training_truncated":sum(len(tokens(r))>480 for r in a),"versions":{"python":platform.python_version(),"torch":torch.__version__,"sklearn":sklearn.__version__},"production_promotion":False,"human_records":0}
  write("selection.json",report)
  print("SEMANTIC_SELECTED",json.dumps({k:report[k] for k in ["winner","eligible","tested","token_metrics","checkpoints","training_truncated"]}),flush=True)
 elif mode=="regression":
  report=read(OUT/"selection.json")
  for n,m in report["checkpoints"].items():
   if sha(OUT/n)!=m["sha256"]:raise RuntimeError("checkpoint changed")
  lin=joblib.load(OUT/"linear.joblib");whole=joblib.load(OUT/"whole.joblib");neu=Tagger();neu.load_state_dict(torch.load(OUT/"bigru.pt",weights_only=True));neu.eval()
  old,sel=frozen14();cfg=report["winner"]["config"];out={}
  for n in ["regression_historical","regression_narrative","regression_new","regression_semantic","regression_safety","regression_fresh"]:
   x=get(n,(lin,neu,whole));g=x["g"];s=x["s"]
   m={"run010":metric(g,s["legacy"],s["legacy_review"],True),"run012":metric(g,s["extract"],s["extract_review"],True),"run014":metric(g,*old14(old,sel,x["a"]),True),"run016":metric(g,*predict(x,cfg),True),"token_metrics":x["token"],"signal_ms":x["signal_ms"]}
   times=[]
   for i in random.Random(16026).sample(range(len(x["a"])),min(100,len(x["a"]))):
    r=x["a"][i];start=time.perf_counter();p,c=whole_probs(whole,[r]);rp,dp=(predict_linear(lin,r) if cfg["tag"]=="linear" else predict_neural(neu,r));tag,u=tag_summary(rp,dp,cfg["tag_t"],cfg["tag_t"])
    predict({"s":{k:v[i:i+1] for k,v in s.items()},"p":p,"c":c,"summaries":{(cfg["tag"],cfg["tag_t"]):(tag[None,:],np.array([u]))}},cfg);times.append((time.perf_counter()-start)*1000)
   m["python_latency"]={"mean_ms":mean(times),"p95_ms":float(np.percentile(times,95)),"n":len(times),"excludes_TS":True,"includes_whole_and_selected_tagger_even_when_unused":True}
   out[n]=m;print("SEMANTIC_REGRESSION",n,json.dumps({k:brief(v) if k.startswith("run") else v for k,v in m.items()}),flush=True)
  write("regression.json",out)
  print("SEMANTIC_COMPLETE",json.dumps({"eligible":report["winner"]["eligible"],"config":cfg,"production_promotion":False,"human_records":0}),flush=True)
 else:raise RuntimeError("select or regression")
if __name__=="__main__":main()
