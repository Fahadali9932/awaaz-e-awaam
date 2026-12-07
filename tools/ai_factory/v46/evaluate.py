"""Calibrate on V44 validation only; score V45 as a seen diagnostic and V46 authored suite separately."""
import argparse,json,time,resource,itertools,sys,hashlib
from pathlib import Path
from collections import defaultdict,Counter
import numpy as np
import joblib
from router import Router,DEPTS
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"v44"))
from train import policy

def score(rows,preds):
    groups=defaultdict(Counter)
    for r,p in zip(rows,preds):
        expect=set(r["expected"]);actual=set(p["departments"]);review=r["review"];pr=p["review"]
        correct=pr if review else not pr and expect==actual
        keys=["all","bucket:"+r["bucket"],"style:"+r.get("style","unknown")]
        if r["bucket"]=="single" and len(expect)==1:keys+=["single:"+next(iter(expect))]
        for k in keys:
            g=groups[k];g["total"]+=1;g["correct"]+=correct;g["auto"]+=not pr;g["correct_auto"]+=correct and not pr;g["review_required"]+=review;g["review_detected"]+=review and pr;g["false_review"]+=not review and pr;g["over_two"]+=not pr and len(actual)>2;g["extra"]+=not review and not pr and bool(actual-expect);g["missed"]+=not review and bool(expect-actual)
    return groups
def finish(groups):
    out={}
    for k,g in groups.items():
        d=dict(g);d["accuracy_pct"]=round(100*g["correct"]/g["total"],4);d["auto_precision_pct"]=round(100*g["correct_auto"]/max(1,g["auto"]),4);d["coverage_pct"]=round(100*g["auto"]/g["total"],4);d["review_recall_pct"]=round(100*g["review_detected"]/g["review_required"],4) if g["review_required"] else None;d["false_review_pct"]=round(100*g["false_review"]/max(1,g["total"]-g["review_required"]),4);out[k]=d
    return out
def load(p):return [json.loads(l) for l in p.read_text(encoding="utf-8").splitlines()]
def calibrate(router,rows):
    prepared=[]
    for i in range(0,len(rows),500):prepared.extend(router.prepare([r["text"] for r in rows[i:i+500]]))
    candidates=[]
    for weight,minimum,margin,abstain in itertools.product([.6,1.0,1.5],[.70,1.0],[.15,.35],[True,False]):
        cfg={"lexical_weight":weight,"min_score":minimum,"ambiguity_margin":margin,"abstain_ambiguous":abstain,"fallback":.90,"fallback_margin":.45}
        pred=[router.decide(p,cfg) for p in prepared];g=finish(score(rows,pred))["all"]
        # Reward correct routing and review, penalize false automatic routes; calibration only.
        objective=g["accuracy_pct"]+.30*g["review_recall_pct"]+.15*g["auto_precision_pct"]
        candidates.append((objective,cfg,g))
    _,cfg,metric=max(candidates,key=lambda x:x[0]);return cfg,metric
def compare_v44(router,rows):
    a=router.artifact;fixed=a["policy"];ts=[fixed["thresholds"][d] for d in a["departments"]]
    x=a["vectorizer"].transform([r["text"] for r in rows]).tocsr();lp=a["lexical"].predict_proba(x);sp=a["latent"].predict_proba(a["normalizer"].transform(a["svd"].transform(x)));w=fixed["semantic_weight"]
    return [policy(row,ts,fixed["review_threshold"]) for row in (1-w)*lp+w*sp]
def evaluate(router,source,dest):
    groups=defaultdict(Counter);fails=defaultdict(list);sample=[];total=0
    with source.open(encoding="utf-8") as f,dest.open("w",encoding="utf-8") as o:
        while True:
            chunk=list(itertools.islice(f,500))
            if not chunk:break
            rows=[json.loads(l) for l in chunk];prepared=router.prepare([r["text"] for r in rows]);pred=[router.decide(p) for p in prepared]
            for k,v in score(rows,pred).items():groups[k].update(v)
            for r,p,prep in zip(rows,pred,prepared):
                o.write(json.dumps({"id":r["id"],**p},ensure_ascii=False)+"\n")
                ok=p["review"] if r["review"] else not p["review"] and sorted(p["departments"])==sorted(r["expected"])
                if not ok and len(fails[r["bucket"]])<10:fails[r["bucket"]].append({"id":r["id"],"text":r["text"],"expected":r["expected"],"review":r["review"],"prediction":router.decide(prep,diagnostic=True)})
            if len(sample)<200:sample.extend(r["text"] for r in rows[::25])
            total+=len(rows)
            if total%10000==0:print("V46 evaluated",total,flush=True)
    times=[]
    for s in sample[:200]:
        t=time.perf_counter();router.decide(router.prepare([s])[0]);times.append((time.perf_counter()-t)*1000)
    return {"metrics":finish(groups),"failures":dict(fails),"runtime":{"p50_ms":float(np.median(times)),"p95_ms":float(np.percentile(times,95)),"peak_rss_mib":resource.getrusage(resource.RUSAGE_SELF).ru_maxrss/1024}}
def main(out,prior,stress):
    out.mkdir(parents=True,exist_ok=True)
    model=prior/"candidate.joblib";artifact=joblib.load(model);router=Router(artifact,{})
    validation=load(prior/"validation.jsonl");cfg,cal=calibrate(router,validation);router.config=cfg
    (out/"v46_config.json").write_text(json.dumps({"config":cfg,"calibration_metrics":cal,"parent_artifact_sha256":hashlib.sha256(model.read_bytes()).hexdigest()},indent=2))
    print("V46_CALIBRATION",json.dumps({"config":cfg,"metrics":cal}),flush=True)
    # Calibrated parameters are frozen before evaluation reads the V45 or authored labels.
    stress_result=evaluate(router,stress/"stress.jsonl",out/"v46_stress_predictions.jsonl")
    assert stress_result["metrics"]["all"]["total"]==136000
    authored=Path(__file__).with_name("authored_holdout.jsonl")
    fresh_result=evaluate(router,authored,out/"v46_authored_predictions.jsonl")
    rows=load(authored);old=compare_v44(router,rows)
    with (out/"v44_authored_predictions.jsonl").open("w") as f:
        for r,p in zip(rows,old):f.write(json.dumps({"id":r["id"],**p})+"\n")
    v44fresh=finish(score(rows,old))
    report={"v46_diagnostic":stress_result,"v46_authored":fresh_result,"v44_authored":v44fresh,"limitations":["V45 corpus and patterns were already known during V46 design; diagnostic, not blind holdout.","83 newly authored regression cases are small, conceptually overlapping, and not independently citizen-validated.","V46 reuses the frozen V44 ML artifact and calibrated rule layer; no new neural model or production export."]}
    (out/"report.json").write_text(json.dumps(report,ensure_ascii=False,indent=2))
    for name,r in [("V46_STRESS",stress_result["metrics"]),("V46_AUTHORED",fresh_result["metrics"]),("V44_AUTHORED",v44fresh)]:
        print(name,json.dumps({k:v for k,v in r.items() if not k.startswith("style:")}),flush=True)
    print("V46_STYLES",json.dumps({k:v["accuracy_pct"] for k,v in stress_result["metrics"].items() if k.startswith("style:")}),flush=True)
    print("V46_RUNTIME",json.dumps(stress_result["runtime"]),flush=True)
    m=stress_result["metrics"]
    print("V46_GATES",json.dumps({"single_99":m["bucket:single"]["accuracy_pct"]>=99,"dual_95":m["bucket:dual"]["accuracy_pct"]>=95,"review_98":m["all"]["review_recall_pct"]>=98,"no_over_two":m["all"]["over_two"]==0}),flush=True)
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--out",type=Path,required=True);p.add_argument("--prior",type=Path,required=True);p.add_argument("--stress",type=Path,required=True);a=p.parse_args();main(a.out,a.prior,a.stress)
