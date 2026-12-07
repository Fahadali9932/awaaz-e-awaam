"""Use the exact saved V44 model and frozen thresholds, without fitting or calibration."""
import argparse,json,time,resource,sys
from pathlib import Path
import numpy as np
import joblib
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"v44"))
from train import policy
def main(out,prior):
    artifact=joblib.load(prior/"candidate.joblib")
    fixed=artifact["policy"];w=fixed["semantic_weight"];ts=[fixed["thresholds"][d] for d in artifact["departments"]];rt=fixed["review_threshold"]
    def predict(texts):
        x=artifact["vectorizer"].transform(texts).tocsr()
        lp=artifact["lexical"].predict_proba(x)
        sp=artifact["latent"].predict_proba(artifact["normalizer"].transform(artifact["svd"].transform(x)))
        return [policy(row,ts,rt) for row in (1-w)*lp+w*sp]
    total=0;sample=[]
    with (out/"stress.jsonl").open(encoding="utf-8") as source,(out/"v44_predictions.jsonl").open("w") as dest:
        while True:
            rows=[]
            for _ in range(1000):
                line=source.readline()
                if not line:break
                rows.append(json.loads(line))
            if not rows:break
            preds=predict([r["text"] for r in rows])
            for r,p in zip(rows,preds):dest.write(json.dumps({"id":r["id"],"departments":p["departments"],"review":p["review"],"candidates":p["candidate_departments"]})+"\n")
            if len(sample)<200:sample.extend([r["text"] for r in rows[::25]])
            total+=len(rows)
            if total%10000==0:print("V44 evaluated",total,flush=True)
    assert total==136000
    times=[]
    for s in sample[:200]:
        t=time.perf_counter();predict([s]);times.append((time.perf_counter()-t)*1000)
    (out/"v44_runtime.json").write_text(json.dumps({"p50_ms":float(np.median(times)),"p95_ms":float(np.percentile(times,95)),"peak_rss_mib":resource.getrusage(resource.RUSAGE_SELF).ru_maxrss/1024,"frozen_policy":fixed}))
    print("V44 completed",total,flush=True)
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--out",type=Path,required=True);p.add_argument("--prior",type=Path,required=True);a=p.parse_args();main(a.out,a.prior)
