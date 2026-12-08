import sys,json,hashlib,itertools,collections
from pathlib import Path
import numpy as np
BASE=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(BASE/"v56"))
from bench_common import DEPTS,read,metric
ROUTES=[(d,) for d in DEPTS]+[tuple(sorted(x)) for x in itertools.combinations(DEPTS,2)]+[()]
assert len(ROUTES)==22 and len(set(ROUTES))==22
DOMAINS=("cal","fresh_synthetic","historical_contrastive","historical_authored","historical_gold_unverified","fresh_authored")
def data(root):
    m=json.loads((root/"manifest.json").read_text())["splits"];out={}
    for n in ("train","single_train")+DOMAINS:
        if n not in m:continue
        p=root/(n+".jsonl");assert hashlib.sha256(p.read_bytes()).hexdigest()==m[n]["sha256"]
        out[n]=read(p)
    return out
def target(row):return ROUTES.index(() if row["review"] else tuple(sorted(row["expected"])))
def single_rows(rr):return [r for r in rr if r["bucket"]=="single" and not r["review"] and len(r["expected"])==1]
def forced(rr,scores):
    assert len(rr)==len(scores)
    if not rr:return {}
    ps=[{"departments":[DEPTS[int(i)]],"review":False} for i in np.argmax(scores,axis=1)]
    cm={d:{k:0 for k in DEPTS} for d in DEPTS}
    for r,p in zip(rr,ps):cm[r["expected"][0]][p["departments"][0]]+=1
    m=metric(rr,ps)
    return {"metrics":m,"confusion":cm,"mean_top_gap":float(np.mean(np.sort(scores,axis=1)[:,-1]-np.sort(scores,axis=1)[:,-2]))}
def routes(prob,threshold=0.,margin=0.):
    ps=[]
    for p in prob:
        ix=int(np.argmax(p));rank=np.sort(p)
        review=ix==21 or p[ix]<threshold or rank[-1]-rank[-2]<margin
        ps.append({"departments":[] if review else list(ROUTES[ix]),"review":bool(review)})
    return ps
def policy(cal,p):
    configs=[]
    for t in (0.,.25,.35,.45,.55,.65,.75,.85):
        for g in (0.,.05,.10,.15,.20):
            m=metric(cal,routes(p,t,g))["all"]
            eligible=m["n"]-m["review_required"];auto_eligible=eligible-m.get("false_review",0)
            # Prevent review-everything or unsafe automatic routing from qualifying.
            safe=(auto_eligible/max(1,eligible)>=.40 and m["precision"]>=60 and (m["review_recall"] or 0)>=80 and m.get("over_two",0)==0)
            obj=m["accuracy"]+.15*m["precision"]+.15*(m["review_recall"] or 0)
            configs.append({"threshold":t,"margin":g,"eligible":safe,"objective":obj,"calibration":m})
    good=[q for q in configs if q["eligible"]]
    # Report diagnostic argmax if no viable calibration policy; never promote it.
    return max(good,key=lambda x:x["objective"]) if good else {**configs[0],"eligible":False,"failure":"no_calibration_policy_passed"}
def output(name,rr,pred,force,sel,out,extra):
    out.mkdir(parents=True,exist_ok=True)
    scores={k:metric(rr[k],v) for k,v in pred.items()}
    res={"model":name,"forced_single":force,"routing":scores,"selection":sel,"human_verified":0,"release_eligible":False,**extra}
    (out/"report.json").write_text(json.dumps(res,indent=2))
    with (out/"predictions.jsonl").open("w",encoding="utf-8") as f:
        for k,ps in pred.items():
            for r,p in zip(rr[k],ps):f.write(json.dumps({"split":k,"id":r["id"],"expected":r["expected"],"expected_review":r["review"],"prediction":p})+"\n")
    print("V57_RESULT",name,json.dumps({"forced":{k:v["metrics"]["all"] for k,v in force.items() if v},"routing":{k:v["all"] for k,v in scores.items()},"calibration_gate":sel.get("eligible"),"runtime":extra.get("p95_ms")}),flush=True)
def expanded_probs(m,x,n):
    p=m.predict_proba(x);out=np.zeros((len(p),n));out[:,m.classes_.astype(int)]=p;return out
def train_lr(x,y):
    from sklearn.linear_model import LogisticRegression
    return LogisticRegression(C=5,max_iter=500,random_state=57,class_weight="balanced").fit(x,y)
