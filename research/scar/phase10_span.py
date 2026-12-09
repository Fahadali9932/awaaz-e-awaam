"""Research-only learned clause candidate and gold-span parser diagnostic."""
import json, collections, re
from scipy.sparse import hstack
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from .phase10 import prepare, load, ROOT, write
from .features import analyze, mask_text
from .routing import assess
from .contracts import Department
from .lexical import normalize, canonical_text
D={d.value for d in Department}
def target(s):
    return s["dept"] if s.get("state")=="active" and s.get("dept") in D and s.get("relation","root") in ("root","independent") else "none"
def fragments(text):
    text=mask_text(text)
    parts=re.split(r"[.!?;,]+|\b(?:lekin|magar|balkay|jabke|aur|or|kyunke|kyunki|is liye|wajah se)\b",text,flags=re.I)
    return [p.strip() for p in parts if p.strip()] or [text]
def main():
    data=prepare()
    manifest=json.loads((ROOT/"manifest.json").read_text())
    raw={n:{r["text"]:r for r in load(n,manifest)} for n in data}
    ts=[]; ys=[]
    for r in data["train"]:
        for s in raw["train"][r.text].get("spans",[]):
            if s.get("text","").strip():
                ts.append(mask_text(s["text"])); ys.append(target(s))
    if set(ys)!=D|{"none"}: raise RuntimeError("span label coverage missing")
    def norm(t): return canonical_text(normalize(t))
    texts=[norm(t) for t in ts]
    cv=TfidfVectorizer(analyzer="char",ngram_range=(2,5),sublinear_tf=True,min_df=2)
    wv=TfidfVectorizer(analyzer="word",ngram_range=(1,3),token_pattern=r"(?u)\b\w+\b",sublinear_tf=True)
    X=hstack((cv.fit_transform(texts),wv.fit_transform(texts)),format="csr")
    model=LogisticRegression(C=4,max_iter=2000,class_weight="balanced",random_state=0).fit(X,ys)
    classes=list(model.classes_)
    def get_scores(rows):
        groups=[fragments(r.text) for r in rows]
        ns=[norm(t) for g in groups for t in g]
        pp=model.predict_proba(hstack((cv.transform(ns),wv.transform(ns)),format="csr"))
        ret=[]; pos=0
        for g in groups:
            p=pp[pos:pos+len(g)]; pos+=len(g)
            ret.append({d:float(max(p[:,classes.index(d)])) for d in sorted(D)})
        return ret
    def measure(rows,ss,t,m):
        n=correct=wrong=false_review=miss=boundary=rawcorrect=0
        for r,p in zip(rows,ss):
            rank=sorted(p,key=lambda d:(-p[d],d))
            prediction=rank[0] if p[rank[0]]>=t and p[rank[0]]-p[rank[1]]>=m and p[rank[1]]<t else None
            if r.eligible:
                n+=1; rawcorrect+=int(rank[0]==r.department.value)
                if prediction==r.department.value: correct+=1
                elif prediction is None: false_review+=1
                else: wrong+=1
            else:
                boundary+=1; miss+=int(prediction is not None)
        return {"singles":n,"raw_correct":rawcorrect,"correct":correct,"wrong_routes":wrong,"false_reviews":false_review,"boundary":boundary,"missed_reviews":miss}
    cal=data["cal"]; dev=data["fresh_synthetic"]; sc=get_scores(cal); sd=get_scores(dev)
    candidates=[]
    for t in (.3,.4,.5,.6,.7,.8,.9,.95):
        for m in (.05,.15,.25,.4,.5):
            z=measure(cal,sc,t,m)
            gate=z["correct"]==z["singles"] and z["wrong_routes"]==0 and z["missed_reviews"]==0
            candidates.append((gate,z["wrong_routes"]+z["missed_reviews"]==0,z["correct"],-z["wrong_routes"]-z["missed_reviews"],t,m,z))
    best=max(candidates,key=lambda z:z[:-1])
    _,_,_,_,t,m,z=best
    diag=collections.Counter(); buckets=collections.defaultdict(collections.Counter)
    for r in dev:
        if not r.eligible: continue
        rr=raw["fresh_synthetic"][r.text]; b=buckets[str(rr.get("bucket","unknown"))]
        full=assess(analyze(r.text).semantic)
        diag["eligible"]+=1; b["n"]+=1
        if full.supported=={r.department} and full.block is None:
            diag["full_supported"]+=1; b["full_supported"]+=1
        gold=[s["text"] for s in rr.get("spans",[]) if target(s)==r.department.value]
        if not gold: diag["no_active_gold_span"]+=1; continue
        diag["active_gold_present"]+=1
        if any(x.supported=={r.department} and x.block is None for x in (assess(analyze(t).semantic) for t in gold)):
            diag["gold_span_supported"]+=1; b["gold_span_supported"]+=1
    report={"research_only":True,"training_span_labels":dict(collections.Counter(ys)),"calibration_gate":best[0],"thresholds":{"minimum":t,"margin":m},"calibration":z,"fresh_development":measure(dev,sd,t,m),"oracle_diagnostic":dict(diag),"per_bucket":{k:dict(v) for k,v in buckets.items()}}
    write("span_experiment",report); print("SCAR_SPAN_RESULT "+json.dumps(report),flush=True)
if __name__=="__main__": main()
