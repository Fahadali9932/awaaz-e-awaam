"""Actual production engine, prior experimental models, matched lexical control."""
import argparse,sys,subprocess,json,time,importlib.util
from pathlib import Path
import numpy as np
import joblib
from bench_common import *
BASE=Path(__file__).resolve().parents[1]
def main(a):
    rows=datasets(a.data);a.out.mkdir(parents=True,exist_ok=True)
    domains=[n for n in DOMAINS if n in rows]
    # Production code path runs offline, no live writes. Treat clarification as review.
    allrows=[r for n in domains for r in rows[n]]
    inp=a.out/"production_input.json";dest=a.out/"production_output.json";inp.write_text(json.dumps(allrows,ensure_ascii=False))
    subprocess.run(["deno","run","--allow-read","--allow-write",str(BASE/"v56"/"production.ts"),str(inp),str(dest)],check=True)
    p=json.loads(dest.read_text());assert [r["id"] for r in allrows]==[r["id"] for r in p["preds"]]
    off=0;ps={}
    for n in domains:ps[n]=p["preds"][off:off+len(rows[n])];off+=len(rows[n])
    report("production_repository_engine",rows,ps,a.out/"production",{"p95_ms":p["p95_ms"],"scope":p["scope"],"human_verified":0})
    inp.unlink();dest.unlink()
    # Match data and seven heads to isolate representation vs classifier.
    from sklearn.feature_extraction.text import TfidfVectorizer
    from sklearn.pipeline import FeatureUnion
    vec=FeatureUnion([("word",TfidfVectorizer(ngram_range=(1,2),min_df=2,sublinear_tf=True,max_features=80000)),("char",TfidfVectorizer(analyzer="char",ngram_range=(3,5),min_df=2,sublinear_tf=True,max_features=100000))])
    tr=vec.fit_transform([r["text"] for r in rows["train"]]);heads=fit(tr,labels(rows["train"]))
    ca=vec.transform([r["text"] for r in rows["cal"]]);sel=select(rows["cal"],probs(heads,ca))
    pred={n:decide(probs(heads,vec.transform([r["text"] for r in rows[n]])),sel["department_threshold"],sel["review_threshold"]) for n in domains}
    report("matched_tfidf",rows,pred,a.out/"lexical",{"selection":sel,"train_rows":len(rows["train"]),"human_verified":0})
    joblib.dump({"vectorizer":vec,"heads":heads,"policy":sel},a.out/"lexical"/"head.joblib",compress=3)
    # Reuse frozen exact checkpoints and policy from V54.
    sys.path.insert(0,str(BASE/"v54"))
    spec=importlib.util.spec_from_file_location("v54_reference",BASE/"v54"/"run.py")
    v54=importlib.util.module_from_spec(spec);spec.loader.exec_module(v54)
    from arbitration import cache,evidence,policy
    from adaptive_train import baseline_model,TraceModel,BalancedCandidate,Candidate
    sys.modules["__main__"].TraceModel=TraceModel;sys.modules["__main__"].BalancedCandidate=BalancedCandidate;sys.modules["__main__"].Candidate=Candidate
    base=joblib.load(a.v51ev/"cycle-4.joblib");saved=joblib.load(a.v53ev/"components.joblib")
    assert saved["frozen_checkpoint_sha256"]==v54.sha(a.v51ev/"cycle-4.joblib")
    baseline=baseline_model(a.v48p,a.v49p,a.v50p);cfg=json.loads((a.v54ev/"selection.json").read_text())["config"]
    old={};new={}
    for n in domains:
        old[n]=v54.baseline_preds(baseline,rows[n]);new[n]=[policy(p,evidence(r["text"],cache(base,saved["bio"],saved["heads"],r["text"],"bio")),cfg)[0] for r,p in zip(rows[n],old[n])]
        print("V56_BASELINE_PROGRESS",n,len(rows[n]),flush=True)
    report("v50",rows,old,a.out/"v50",{"frozen":True,"human_verified":0})
    report("v54",rows,new,a.out/"v54",{"frozen":True,"policy":cfg,"human_verified":0})
if __name__=="__main__":
    p=argparse.ArgumentParser()
    for n in ("data","v51ev","v53ev","v48p","v49p","v50p","v54ev","out"):p.add_argument("--"+n,type=Path,required=True)
    main(p.parse_args())
