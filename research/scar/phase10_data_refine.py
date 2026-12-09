"""Train-only data refinement: unique annotated active fault spans augment whole-document training.
Never invent labels from keyword matches. Historical synthetic labels remain unadjudicated.
No independent final test data accessed; no candidate authorized for routing.
"""
import json, collections, numpy as np
from scipy.sparse import hstack
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.svm import LinearSVC
from sklearn.linear_model import LogisticRegression
from .phase10 import prepare,load,ROOT,write,normalized_key
from .phase10_span import target
from .features import mask_text
from .lexical import normalize,canonical_text
from .phase10_refine import temperatures
from .phase10_token import D,measure
from scipy.special import softmax,expit
from itertools import product

def main():
    data=prepare(); train,cal,dev=(data[k] for k in ("train","cal","fresh_synthetic"))
    manifest=json.loads((ROOT/"manifest.json").read_text())
    raw={n:load(n,manifest) for n in data}
    accepted={r.text for r in train}
    heldout={normalized_key(r.text) for r in cal+dev}
    heldout.update(normalized_key(s["text"]) for n in ("cal","fresh_synthetic") for r in raw[n] for s in r.get("spans",[]) if s.get("text"))
    unique=collections.defaultdict(set); originals={}; rejected=collections.Counter()
    for r in raw["train"]:
        if r["text"] not in accepted: continue
        for s in r.get("spans",[]):
            k=normalized_key(s["text"]); label=target(s)
            if not k or len(k.split())<3: rejected["short"]+=1; continue
            if k in heldout: rejected["development_overlap"]+=1; continue
            unique[k].add(label); originals.setdefault(k,s["text"])
    docs={normalized_key(r.text) for r in train}
    extras=[]; labels=[]
    for k,labs in unique.items():
        if len(labs)!=1: rejected["conflicting_span_labels"]+=1; continue
        label=next(iter(labs))
        if label not in D: continue
        if k in docs: rejected["training_document_duplicate"]+=1; continue
        extras.append(originals[k]); labels.append(label)
    counts=collections.Counter(labels)
    print("SCAR_DATA_REFINEMENT "+json.dumps({"unique_active_spans":len(extras),"labels":counts,"excluded":rejected}),flush=True)
    def source(t): return mask_text(t)
    def norm(t): return canonical_text(normalize(source(t))) or "__empty__"
    combined=[r.text for r in train]+extras
    vec=[TfidfVectorizer(analyzer="char",ngram_range=(2,5),sublinear_tf=True,min_df=2),TfidfVectorizer(analyzer="char",ngram_range=(2,5),sublinear_tf=True,min_df=2),TfidfVectorizer(analyzer="word",ngram_range=(1,3),token_pattern=r"(?u)\b\w+\b",sublinear_tf=True,min_df=2)]
    def transform(texts,fit=False):
        n=[norm(t) for t in texts]; r=[source(t) for t in texts]
        return hstack([v.fit_transform(s) if fit else v.transform(s) for v,s in zip(vec,(r,n,n))],format="csr")
    X=transform(combined,True); xc=transform([r.text for r in cal]); xd=transform([r.text for r in dev])
    idx=[i for i,r in enumerate(train) if r.eligible]
    y=[train[i].department.value for i in idx]
    ie=idx+list(range(len(train),len(combined)))
    em=LogisticRegression(C=4,max_iter=2000,random_state=0).fit(X[:len(train)],[int(r.eligible) for r in train])
    ec=em.decision_function(xc); ed=em.decision_function(xd)
    results=[]
    for weight,balance in product((0.,.25,.5,1.),(None,"balanced")):
        m=LinearSVC(C=4,max_iter=5000,random_state=0,class_weight=balance)
        if weight==0: m.fit(X[idx],y)
        else: m.fit(X[ie],y+labels,sample_weight=np.array([1.]*len(idx)+[weight]*len(labels)))
        dc=m.decision_function(xc); dd=m.decision_function(xd)
        dt,et=temperatures(dc,ec,cal,list(m.classes_))
        sc=softmax(dc/dt,axis=1); sd=softmax(dd/dt,axis=1)
        qc=expit(ec/et); qd=expit(ed/et)
        raw=measure(cal,sc,qc,0,0,0)["raw_correct"]
        results.append((raw,weight,balance,sc,sd,qc,qd))
    best=max(results,key=lambda z:(z[0],-z[1],z[2] is None))
    raw,w,b,sc,sd,qc,qd=best
    safe=None; exploration=None; gate=False
    for t,m,q in product((.25,.35,.5,.65,.8,.9,.95),(.02,.1,.2,.35),(.3,.5,.7,.85,.95)):
        z=measure(cal,sc,qc,t,m,q); errors=z["wrong_routes"]+z["missed_reviews"]
        row=(t,m,q,z)
        if errors==0 and (safe is None or z["correct"]>safe[3]["correct"]):safe=row
        if errors==0 and z["correct"]==z["singles"]: gate=True
        rank=(z["correct"]-errors,z["correct"],-errors)
        if exploration is None or rank>exploration[0]: exploration=(rank,row)
    def record(row):
        if row is None:return None
        t,m,q,z=row
        return {"thresholds":{"p":t,"margin":m,"eligibility":q},"calibration":z,"fresh_development":measure(dev,sd,qd,t,m,q)}
    report={"research_only":True,"unique_train_span_examples":len(extras),"span_labels":dict(counts),"excluded":dict(rejected),"variants":[{"cal_raw":r[0],"span_weight":r[1],"class_balance":r[2]} for r in results],"selected":{"span_weight":w,"class_balance":b,"cal_raw":raw,"fresh_raw":measure(dev,sd,qd,0,0,0)["raw_correct"]},"calibration_gate":gate,"zero_error_calibration_policy":record(safe),"exploratory_policy":record(exploration[1])}
    write("data_refinement",report); print("SCAR_DATA_RESULT "+json.dumps(report),flush=True)
if __name__=="__main__":main()
