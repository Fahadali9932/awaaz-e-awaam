"""Shared benchmark metrics for every candidate; no test-label tuning."""
import json,collections,hashlib
from pathlib import Path
import numpy as np
DEPTS=("kelectric","kmc","kwsc","ssgc","sswmb","sbca")
DOMAINS=("cal","fresh_synthetic","historical_contrastive","historical_authored","historical_gold_unverified")
def read(p):
    with p.open(encoding="utf-8") as f:return [json.loads(l) for l in f if l.strip()]
def datasets(root):
    m=json.loads((root/"manifest.json").read_text())["splits"];out={}
    for n in ("train",)+DOMAINS:
        if n not in m:continue
        p=root/(n+".jsonl");assert hashlib.sha256(p.read_bytes()).hexdigest()==m[n]["sha256"]
        out[n]=read(p)
    return out
def correct(r,p):return bool(r["review"])==bool(p["review"]) and (r["review"] or set(r["expected"])==set(p["departments"]))
def metric(rows,ps):
    assert len(rows)==len(ps)
    groups=collections.defaultdict(collections.Counter);pairs=collections.defaultdict(list)
    for r,p in zip(rows,ps):
        ok=correct(r,p);rev=bool(p["review"]);need=bool(r["review"]);ds=set(p["departments"])
        ks=["all","bucket:"+r["bucket"]]
        if r["bucket"]=="single" and len(r["expected"])==1:ks.append("single:"+r["expected"][0])
        for k in ks:
            c=groups[k];c["n"]+=1;c["correct"]+=int(ok);c["auto"]+=int(not rev);c["correct_auto"]+=int(ok and not rev);c["review_required"]+=int(need);c["review_detected"]+=int(need and rev);c["false_review"]+=int(not need and rev);c["over_two"]+=int(not rev and len(ds)>2)
        if r.get("pair_id"):pairs[r["pair_id"]].append(ok)
    out={}
    for k,c in groups.items():
        n=c["n"];p=c["correct"]/n;z=1.95996398454;mid=(p+z*z/(2*n))/(1+z*z/n);rad=z*((p*(1-p)/n+z*z/(4*n*n))**.5)/(1+z*z/n)
        out[k]={**c,"accuracy":100*p,"ci95_wilson":[100*max(0,mid-rad),100*min(1,mid+rad)],"precision":100*c["correct_auto"]/max(1,c["auto"]),"coverage":100*c["auto"]/n,"review_recall":100*c["review_detected"]/c["review_required"] if c["review_required"] else None}
    if pairs:out["pairs"]={"n":len(pairs),"both_correct":sum(len(x)==2 and all(x) for x in pairs.values())}
    return out
def labels(rows):
    # Review examples have no automatically routable department targets.
    return np.array([[int(not r["review"] and d in r["expected"]) for d in DEPTS]+[int(r["review"])] for r in rows],dtype=int)
def decide(probs,dept_threshold,review_threshold):
    ps=[]
    for p in probs:
        ds=[d for d,s in zip(DEPTS,p[:6]) if s>=dept_threshold]
        rev=bool(p[6]>=review_threshold or not ds or len(ds)>2)
        ps.append({"departments":[] if rev else sorted(ds),"review":rev,"reason":"review_head_or_cap" if rev else "semantic_heads"})
    return ps
def select(cal,probs):
    best=None
    for dt in (.3,.4,.5,.6,.7):
        for rt in (.3,.4,.5,.6,.7):
            m=metric(cal,decide(probs,dt,rt))["all"]
            val=m["accuracy"]+.20*(m["review_recall"] or 0)+.15*m["precision"]
            if best is None or val>best[0]:best=(val,dt,rt,m)
    return {"objective":best[0],"department_threshold":best[1],"review_threshold":best[2],"calibration":best[3]}
def fit(x,y,c=1.):
    from sklearn.linear_model import LogisticRegression
    models=[]
    for j in range(7):
        m=LogisticRegression(C=c,max_iter=500,class_weight="balanced",random_state=56)
        m.fit(x,y[:,j]);models.append(m)
    return models
def probs(models,x):return np.column_stack([m.predict_proba(x)[:,list(m.classes_).index(1)] for m in models])
def report(name,rows,ps,out,extra=None):
    m={k:metric(rows[k],v) for k,v in ps.items()}
    out.mkdir(parents=True,exist_ok=True)
    (out/"report.json").write_text(json.dumps({"model":name,"metrics":m,**(extra or {})},indent=2))
    with (out/"predictions.jsonl").open("w",encoding="utf-8") as f:
        for k,pp in ps.items():
            for r,p in zip(rows[k],pp):f.write(json.dumps({"split":k,"id":r["id"],"expected":r["expected"],"expected_review":r["review"],"prediction":p})+"\n")
    print("V56_RESULT",name,json.dumps({k:v["all"] for k,v in m.items()}),flush=True)
