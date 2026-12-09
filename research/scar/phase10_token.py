"""From-scratch contextual token learner; development experiment, not a release.
Uses V56 gold span ownership/state to supervise tokens on training rows only.
Prediction input never includes spans, family IDs, or gold route labels.
"""
import collections, json, re, time
from itertools import product
import numpy as np
from scipy.sparse import hstack
from sklearn.feature_extraction import FeatureHasher
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import SGDClassifier, LogisticRegression
from sklearn.svm import LinearSVC
from .phase10 import prepare, load, ROOT, write
from .features import mask_text
from .lexical import normalize, canonical_text
from .contracts import Department
from .phase10_span import target
from .phase10_refine import temperatures, scores

D=sorted(d.value for d in Department)
CLASSES=np.array(sorted(D+["none"]))
H=FeatureHasher(n_features=2**18,input_type="string",alternate_sign=False)
CUES=re.compile(r"\b(?:nahi|na|ni|nhi|nahin|ab|pehle|kal|theek|shayad|agar|magar|lekin|kyunke|aur|ya)\b")
def tokens(text):
    lex=normalize(mask_text(text))
    return [(t.canonical.casefold(),t.span.start,t.span.end) for t in lex.tokens]
def feats(ts):
    ws=[t[0] for t in ts]
    n=len(ws)
    for i,w in enumerate(ws):
        f=["bias","w="+w,"len="+str(min(len(w),15))]
        for k in (2,3,4):
            f += ["p"+str(k)+"="+w[:k],"s"+str(k)+"="+w[-k:]]
        f += ["g="+w[j:j+3] for j in range(max(0,len(w)-2))]
        for off in (-5,-4,-3,-2,-1,1,2,3,4,5):
            j=i+off
            v=ws[j] if 0<=j<n else "__edge__"
            f.append("ctx"+str(off)+"="+v)
            if abs(off)<=2: f.append("pair"+str(off)+"="+w+"|"+v)
        for lo,hi,name in ((max(0,i-6),i,"left"),(i+1,min(n,i+7),"right")):
            for v in ws[lo:hi]:
                if CUES.search(v): f.append(name+"cue="+v)
        yield f
def supervised(text,spans):
    ts=tokens(text); spans2=[]; pos=0
    for s in spans:
        st=text.find(s["text"],pos)
        if st<0: raise ValueError("bad source alignment")
        en=st+len(s["text"]); pos=en; spans2.append((st,en,target(s)))
    labels=[]; k=0
    for w,a,b in ts:
        while k<len(spans2) and spans2[k][1]<=a: k+=1
        hit=spans2[k] if k<len(spans2) else None
        labels.append(hit[2] if hit and min(b,hit[1])>max(a,hit[0]) else "none")
    return ts,labels
def doc_features(rows,vectorizers,fit=False):
    texts=[mask_text(r.text) for r in rows]
    norm=[canonical_text(normalize(t)) or "__empty__" for t in texts]
    sources=(texts,norm,norm)
    return hstack([v.fit_transform(s) if fit else v.transform(s) for v,s in zip(vectorizers,sources)],format="csr")
def measure(rows,ps,qs,threshold,margin,elig_threshold):
    n=correct=wrong=false_review=boundary=miss=raw=0; per=collections.defaultdict(collections.Counter)
    for r,p,q in zip(rows,ps,qs):
        idx=np.argsort(-p,kind="stable"); a,b=idx[:2]
        pred=D[a] if p[a]>=threshold and p[a]-p[b]>=margin and q>=elig_threshold else None
        if r.eligible:
            n+=1; k=r.department.value; per[k]["n"]+=1
            raw+=int(D[a]==k); per[k]["raw_correct"]+=int(D[a]==k)
            if pred==k: correct+=1; per[k]["correct"]+=1
            elif pred is None: false_review+=1
            else: wrong+=1
        else:
            boundary+=1; miss+=int(pred is not None)
    return {"singles":n,"raw_correct":raw,"correct":correct,"wrong_routes":wrong,"false_reviews":false_review,"boundary":boundary,"missed_reviews":miss,"per_department":{k:dict(v) for k,v in per.items()}}
def main():
    data=prepare(); tr,cal,dev=(data[k] for k in ("train","cal","fresh_synthetic"))
    manifest=json.loads((ROOT/"manifest.json").read_text())
    annotations={r["text"]:r["spans"] for r in load("train",manifest)}
    fs=[]; ys=[]
    for r in tr:
        ts,y=supervised(r.text,annotations[r.text]); fs.extend(feats(ts)); ys.extend(y)
    y=np.array(ys); counts=collections.Counter(ys); print("SCAR_TOKEN_COUNTS "+json.dumps(counts),flush=True)
    X=H.transform(fs); del fs,ys
    # Moderate weighting of rare active categories, rather than extreme inverse-frequency weighting.
    sample=np.array([(len(y)/(len(CLASSES)*counts[k]))**.5 for k in y])
    tag=SGDClassifier(loss="log_loss",alpha=1e-5,max_iter=15,tol=1e-4,random_state=0,average=True)
    tag.fit(X,y,sample_weight=sample); del X,y,sample
    print("SCAR_TOKEN_FIT_DONE",flush=True)
    def tag_scores(rows):
        out=[]
        for r in rows:
            ts=tokens(r.text)
            if not ts: out.append(np.zeros(len(D))); continue
            p=tag.predict_proba(H.transform(feats(ts)))
            ps=p[:,[list(tag.classes_).index(d) for d in D]]
            # Two adjacent tokens are useful evidence but one-token faults must remain possible.
            smooth=(ps[1:]+ps[:-1])/2 if len(ps)>1 else ps
            out.append(.7*np.max(smooth,axis=0)+.3*np.max(ps,axis=0))
        return np.array(out)
    tc,td=tag_scores(cal),tag_scores(dev)
    # Whole-document heads independently trained on the same training corpus.
    vs=[TfidfVectorizer(analyzer="char",ngram_range=(2,5),sublinear_tf=True,min_df=2),TfidfVectorizer(analyzer="char",ngram_range=(2,5),sublinear_tf=True,min_df=2),TfidfVectorizer(analyzer="word",ngram_range=(1,3),token_pattern=r"(?u)\b\w+\b",sublinear_tf=True,min_df=2)]
    xx=[doc_features(tr,vs,True),doc_features(cal,vs),doc_features(dev,vs)]
    ix=np.array([i for i,r in enumerate(tr) if r.eligible])
    dm=LinearSVC(C=4,random_state=0,max_iter=5000).fit(xx[0][ix],[tr[i].department.value for i in ix])
    em=LogisticRegression(C=4,max_iter=2000,random_state=0).fit(xx[0],[int(r.eligible) for r in tr])
    dc,ec=dm.decision_function(xx[1]),em.decision_function(xx[1])
    dt,et=temperatures(dc,ec,cal,list(dm.classes_))
    def heads(x):
        s=scores(dm.decision_function(x),em.decision_function(x),dm.classes_,dt,et)
        return np.array([[r.departments[Department(d)] for d in D] for r in s]),np.array([r.eligibility for r in s])
    hc,qc=heads(xx[1]); hd,qd=heads(xx[2])
    # Select fusion/thresholds using calibration only. All policies are research-only.
    # Report separately the highest-coverage policy with zero wrong/false boundary routes,
    # plus best exploratory policy ranked by correct routes minus incorrect automatic routes.
    safe=None; exploratory=None; exact=None
    for weight in (0.,.25,.5,.75,1.):
        pc=weight*tc+(1-weight)*hc
        for t,m,q in product((.25,.35,.5,.65,.8,.9,.95),(.02,.1,.2,.35),(.3,.5,.7,.85,.95)):
            z=measure(cal,pc,qc,t,m,q)
            row=(weight,t,m,q,z)
            errors=z["wrong_routes"]+z["missed_reviews"]
            if errors==0 and (safe is None or z["correct"]>safe[4]["correct"]): safe=row
            if z["correct"]==z["singles"] and errors==0: exact=row
            rank=(z["correct"]-errors,z["correct"],-errors)
            if exploratory is None or rank>exploratory[0]: exploratory=(rank,row)
    def record(row):
        if row is None:return None
        w,t,m,q,z=row
        return {"token_weight":w,"threshold":t,"margin":m,"eligibility":q,"calibration":z,"fresh_development":measure(dev,w*td+(1-w)*hd,qd,t,m,q)}
    report={"research_only":True,"training_tokens":sum(counts.values()),"training_token_labels":dict(counts),
        "token_only_raw":measure(dev,td,np.ones(len(dev)),0,0,0)["raw_correct"],
        "document_only_raw":measure(dev,hd,np.ones(len(dev)),0,0,0)["raw_correct"],
        "strict_calibration_gate":exact is not None,"zero_error_calibration_policy":record(safe),"exploratory_policy":record(exploratory[1])}
    write("token_experiment",report); print("SCAR_TOKEN_RESULT "+json.dumps(report),flush=True)
if __name__=="__main__": main()
