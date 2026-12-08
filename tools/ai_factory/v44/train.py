"""Train a compact lexical + latent-topic classifier; evaluate only after calibration freezes."""
import argparse, json, resource, time
from pathlib import Path
from collections import defaultdict
import numpy as np
from scipy.sparse import csr_matrix, hstack
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.pipeline import FeatureUnion
from sklearn.decomposition import TruncatedSVD
from sklearn.preprocessing import Normalizer
from sklearn.linear_model import LogisticRegression
from sklearn.multiclass import OneVsRestClassifier
from sklearn.metrics import f1_score, precision_score, recall_score
import joblib
from generate import DEPTS

def load(p):
    return [json.loads(l) for l in p.read_text(encoding="utf-8").splitlines()]
def target(rows):
    return np.array([[int(d in r["expected"]) for d in DEPTS]+[int(r["review"])] for r in rows],dtype=np.int8)
def choose_thresholds(y,p):
    choices=np.linspace(.20,.80,13)
    ts=[]
    for j in range(len(DEPTS)):
        t=max(choices,key=lambda t:(f1_score(y[:,j],p[:,j]>=t,zero_division=0),-abs(t-.5)))
        ts.append(float(t))
    # Calibrate review against a recall target without reading test labels.
    eligible=[]
    for t in choices:
        pred=p[:,-1]>=t
        recall=recall_score(y[:,-1],pred,zero_division=0)
        if recall>=.98: eligible.append((precision_score(y[:,-1],pred,zero_division=0),float(t)))
    rt=max(eligible)[1] if eligible else .20
    return ts,rt
def policy(p,ts,rt):
    labels=[d for i,d in enumerate(DEPTS) if p[i]>=ts[i]]
    review=bool(p[-1]>=rt or len(labels)==0 or len(labels)>2)
    return {"departments": [] if review else sorted(labels),"review":review,"candidate_departments":sorted(labels)}
def score(rows,pred):
    by=defaultdict(lambda:{"count":0,"correct":0,"auto":0,"correct_auto":0,"review_required":0,"review_detected":0})
    for r,p in zip(rows,pred):
        expected=sorted(r["expected"]);review=r["review"]
        correct=(p["review"] if review else not p["review"] and p["departments"]==expected)
        for key in ["all",r["bucket"]]+([expected[0]] if len(expected)==1 and not review else []):
            b=by[key];b["count"]+=1;b["correct"]+=int(correct);b["auto"]+=int(not p["review"]);b["correct_auto"]+=int(correct and not p["review"]);b["review_required"]+=int(review);b["review_detected"]+=int(review and p["review"])
    for b in by.values():
        b["decision_accuracy"]=b["correct"]/b["count"]
        b["auto_route_precision"]=b["correct_auto"]/max(b["auto"],1)
        b["coverage"]=b["auto"]/b["count"]
        b["review_recall"]=b["review_detected"]/max(b["review_required"],1) if b["review_required"] else None
    return dict(by)
def main(out):
    train=load(out/"train.jsonl");val=load(out/"validation.jsonl")
    print("Training rows:",len(train),"calibration rows:",len(val),flush=True)
    # Word and char representations plus unsupervised latent co-occurrence topics.
    # SVD is a compact statistical semantic approximation, NOT a pretrained language encoder.
    vect=FeatureUnion([
        ("word",TfidfVectorizer(ngram_range=(1,2),min_df=3,max_features=26000,sublinear_tf=True,dtype=np.float32,token_pattern=r"(?u)\b\w+\b")),
        ("char",TfidfVectorizer(analyzer="char_wb",ngram_range=(3,5),min_df=4,max_features=34000,sublinear_tf=True,dtype=np.float32))
    ])
    t=time.perf_counter()
    x=vect.fit_transform([r["text"] for r in train]).tocsr(); y=target(train)
    print("TF-IDF matrix",x.shape,x.nnz,flush=True)
    # Fit SVD on a fixed subset to bound memory, project every training record.
    rng=np.random.default_rng(44);ids=rng.choice(len(train),min(30000,len(train)),replace=False)
    svd=TruncatedSVD(n_components=32,n_iter=5,random_state=44);svd.fit(x[ids]);norm=Normalizer(copy=False)
    z=norm.transform(svd.transform(x))
    # A sparse linear head and a separately trained latent-topic head.
    lexical=OneVsRestClassifier(LogisticRegression(solver="liblinear",class_weight="balanced",max_iter=300,random_state=44),n_jobs=1)
    latent=OneVsRestClassifier(LogisticRegression(solver="liblinear",class_weight="balanced",max_iter=300,random_state=44),n_jobs=1)
    lexical.fit(x,y);latent.fit(z,y)
    print("fit complete seconds",round(time.perf_counter()-t,2),flush=True)
    def raw(texts):
        f=vect.transform(texts).tocsr();return lexical.predict_proba(f),latent.predict_proba(norm.transform(svd.transform(f)))
    vy=target(val);lp,sp=raw([r["text"] for r in val])
    # Choose blend and thresholds on calibration only. No holdout feedback.
    options=[]
    for w in [0.,.15,.30,.45]:
        p=(1-w)*lp+w*sp;ts,rt=choose_thresholds(vy,p)
        met=score(val,[policy(row,ts,rt) for row in p])["all"]
        options.append((met["decision_accuracy"],met["review_recall"],w,ts,rt))
    _,_,w,ts,rt=max(options,key=lambda x:(x[0],x[1],-x[2]))
    frozen={"semantic_weight":w,"thresholds":dict(zip(DEPTS,ts)),"review_threshold":rt}
    print("Frozen calibration:",json.dumps(frozen),flush=True)
    artifact={"version":"v44-experiment","vectorizer":vect,"svd":svd,"normalizer":norm,"lexical":lexical,"latent":latent,"departments":DEPTS,"policy":frozen}
    joblib.dump(artifact,out/"candidate.joblib",compress=3)
    # All calibration decisions are complete before the test is loaded.
    test=load(out/"test.jsonl");reg=load(out/"regression.jsonl")
    def evaluate(rows):
        t=time.perf_counter();a,b=raw([r["text"] for r in rows]);p=(1-w)*a+w*b
        preds=[policy(row,ts,rt) for row in p];elapsed=time.perf_counter()-t
        return score(rows,preds),preds,elapsed
    metrics,preds,elapsed=evaluate(test);regmetrics,regpreds,_=evaluate(reg)
    sample=test[::max(1,len(test)//200)][:200];latencies=[]
    for row in sample:
        t=time.perf_counter();a,b=raw([row["text"]]);policy(((1-w)*a+w*b)[0],ts,rt);latencies.append((time.perf_counter()-t)*1000)
    report={"candidate":"v44-experiment","train_count":len(train),"calibration_count":len(val),"test_count":len(test),"calibration":frozen,"metrics":metrics,"user_regression":[{"text":r["text"],"expected":r["expected"],**p} for r,p in zip(reg,regpreds)],"test_batch_seconds":elapsed,"single_inference_p50_ms":float(np.median(latencies)),"single_inference_p95_ms":float(np.percentile(latencies,95)),"peak_training_rss_mib":resource.getrusage(resource.RUSAGE_SELF).ru_maxrss/1024,"artifact_bytes":(out/"candidate.joblib").stat().st_size,"limitations":["Synthetic examples, not human-authored production benchmark","SVD latent topics are not contextual multilingual embeddings","Python artifact is experimental, not a deployed edge-compatible export"]}
    (out/"candidate_metrics.json").write_text(json.dumps(report,ensure_ascii=False,indent=2))
    (out/"candidate_predictions.jsonl").write_text("".join(json.dumps(p)+"\n" for p in preds))
    print("V44_CANDIDATE_METRICS",json.dumps(report,ensure_ascii=False),flush=True)
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--out",required=True,type=Path);main(p.parse_args().out)
