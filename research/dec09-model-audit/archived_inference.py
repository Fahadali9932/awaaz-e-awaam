"""Inference only: evaluate exact archived weights using the original research source."""
import json,sys,time,traceback,os
from pathlib import Path
import numpy as np,joblib,torch,importlib.util
base=Path("history/tools/ai_factory").resolve()
data=Path(os.environ["RUNNER_TEMP"])
cases=json.loads((data/"audit/model-audit-results.json").read_text())["cases"]
torch.set_num_threads(2)
sys.path.insert(0,str(base/"v54"))
# Reuse historical imports and original deserialization bindings.
def loadmodule(name,p):
    spec=importlib.util.spec_from_file_location(name,p)
    m=importlib.util.module_from_spec(spec);sys.modules[name]=m;spec.loader.exec_module(m);return m
v54=loadmodule("historic_v54",base/"v54/run.py")
from adaptive_train import TraceModel,BalancedCandidate,Candidate,baseline_model,as_prediction
from arbitration import cache,evidence,policy
from components import BIO,Heads
import adaptive_train as at
for cls in (TraceModel,BalancedCandidate,Candidate,BIO,Heads):setattr(sys.modules["__main__"],cls.__name__,cls)
results={}; errors={}
def evaluate(name,f):
    try:
        rr=[]
        for c in cases:
            start=time.perf_counter();p=f(c["text"])
            review=bool(p["review"]);actual=[] if review else sorted(set(p["departments"]))
            rr.append({"expected":c["expected"],"actual":actual,"review":review,"correct":review==not_expected(c) and actual==c["expected"],"ms":1000*(time.perf_counter()-start),"bucket":c["bucket"]})
        def stat(rows):
            return {"n":len(rows),"correct":sum(x["correct"] for x in rows),"wrong":sum(bool(x["actual"]) and not x["correct"] for x in rows),"routed":sum(bool(x["actual"]) for x in rows),"p95ms":float(np.percentile([x["ms"] for x in rows],95))}
        result={"original":stat(rr[:114]),"challenge":stat(rr[114:140]),"verification":stat(rr[140:]),"overall":stat(rr),"buckets":{b:stat([r for r in rr if r["bucket"]==b]) for b in sorted(set(r["bucket"] for r in rr))}}
        results[name]={"summary":result,"records":rr};print("ARCHIVE_BENCH "+json.dumps({"name":name,**result}),flush=True)
    except Exception as e: errors[name]=str(e);print("ARCHIVE_ERROR "+json.dumps({"name":name,"error":str(e)}),flush=True)
def not_expected(c):return not c["expected"]
def attempt(name,loader):
    try:evaluate(name,loader())
    except Exception as e:errors[name]=str(e);print("ARCHIVE_ERROR "+json.dumps({"name":name,"error":str(e)}),flush=True)
def v44():
    a=joblib.load(data/"v44/candidate.joblib");cfg=a["policy"];ds=a["departments"]
    def predict(t):
        x=a["vectorizer"].transform([t]).tocsr()
        w=cfg["semantic_weight"];p=((1-w)*a["lexical"].predict_proba(x)+w*a["latent"].predict_proba(a["normalizer"].transform(a["svd"].transform(x))))[0]
        labels=[d for i,d in enumerate(ds) if p[i]>=cfg["thresholds"][d]]
        review=bool(p[-1]>=cfg["review_threshold"] or not 1<=len(labels)<=2)
        return {"departments":[] if review else labels,"review":review}
    return predict
attempt("V44 archived",v44)
for p in sorted((data/"v47").rglob("stage*.joblib")):
    attempt("V47 "+p.stem,lambda p=p: (lambda m:lambda t:m.predict([t])[0])(joblib.load(p)))
attempt("V48 mixed-60000",lambda: (lambda m:lambda t:m.predict([t])[0])(joblib.load(data/"v48/mixed-60000.joblib")))
def v49():
    saved=torch.load(data/"v49/checkpoint-150000.pt",map_location="cpu",weights_only=True)
    net=at.v49.ContextNet();net.load_state_dict(saved["weights"]);m=at.v49.NeuralRouter(net,saved["policy"]);return lambda t:m.predict([t])[0]
attempt("V49 contextual",v49)
def original50():
    return baseline_model(data/"v48",data/"v49",data/"v50")
attempt("V50 frozen selection",lambda: (lambda m:lambda t:m.predict([t])[0])(original50()))
for p in sorted((data/"v51").glob("cycle-*.joblib")):
    attempt("V51 "+p.stem,lambda p=p: (lambda m:lambda t:as_prediction(m.predict_one(t,"v51")[1]))(joblib.load(p)))
def v53():
    import hashlib
    p=data/"v51/cycle-4.joblib";saved=joblib.load(data/"v53/components.joblib")
    assert saved["frozen_checkpoint_sha256"]==hashlib.sha256(p.read_bytes()).hexdigest()
    m=loadmodule("historic_v53",base/"v53/run.py");cfg=saved["selected"]
    router=m.Integrated(joblib.load(p),saved["bio"],saved["heads"],cfg["heads"],cfg["segmenter"],cfg["confidence"])
    return lambda t:router.predict([t])[0]
attempt("V53 frozen component selection",v53)
def v54predict():
    p=data/"v51/cycle-4.joblib";saved=joblib.load(data/"v53/components.joblib")
    import hashlib
    assert saved["frozen_checkpoint_sha256"]==hashlib.sha256(p.read_bytes()).hexdigest()
    old=original50();m=joblib.load(p);cfg=json.loads((data/"v54/selection.json").read_text())["config"]
    return lambda t:policy(old.predict([t])[0],evidence(t,cache(m,saved["bio"],saved["heads"],t,"bio")),cfg)[0]
attempt("V54 frozen arbitration",v54predict)
Path("archived-model-results.json").write_text(json.dumps({"results":results,"errors":errors},indent=2));print("ARCHIVE_TOTAL "+json.dumps({"completed":len(results),"errors":errors}),flush=True)
