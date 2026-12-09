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
            if not ts: out.append(np.zeros(6*6)); continue
            p=tag.predict_proba(H.transform(feats(ts)))
            ps=p[:,[list(tag.classes_).index(d) for d in D]]
            # Two adjacent tokens are useful evidence but one-token faults must remain possible.
            smooth=(ps[1:]+ps[:-1])/2 if len(ps)>1 else ps
            peak=.7*np.max(smooth,axis=0)+.3*np.max(ps,axis=0)
            top=np.sort(ps,axis=0)[-min(5,len(ps)):]
            # Local maximum, supporting token mass and competing active-owner evidence.
            out.append(np.concatenate((peak,top.mean(axis=0),ps.mean(axis=0),(ps>=.5).mean(axis=0),(ps>=.8).mean(axis=0),smooth.max(axis=0))))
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
    # Base models used train only. Meta learner uses historical cal only.
    # Threshold-development set is separate from both, but previously used;
    # no Phase 11 independent evaluation is accessed.
    def meta(t,h,q):
        p=t[:,:6]; sortedp=np.sort(p,axis=1); sortedh=np.sort(h,axis=1)
        return np.column_stack((t,h,q,sortedp[:,-1],sortedp[:,-2],
            sortedp[:,-1]-sortedp[:,-2],sortedh[:,-1],sortedh[:,-2],
            sortedh[:,-1]-sortedh[:,-2],(p>.5).sum(axis=1),
            (p>.8).sum(axis=1),(p*h).sum(axis=1),
            (p.argmax(axis=1)==h.argmax(axis=1)).astype(float)))
    mc,md=meta(tc,hc,qc),meta(td,hd,qd)
    from sklearn.preprocessing import StandardScaler
    scaler=StandardScaler().fit(mc)
    mc,md=scaler.transform(mc),scaler.transform(md)
    y=np.array([r.department.value if r.eligible else "review" for r in cal])
    # Fixed regularization rather than picking from results on threshold-development.
    joint=LogisticRegression(C=1.,max_iter=2000,random_state=0).fit(mc,y)
    jp=joint.predict_proba(md); classes=list(joint.classes_)
    dp=jp[:,[classes.index(d) for d in D]]
    elig=1-jp[:,classes.index("review")]
    conditional=dp/np.maximum(elig[:,None],1e-12)
    # Separate correctness/eligibility model: a valid, correctly recognized single.
    fused_c=.75*tc[:,:6]+.25*hc
    fused_d=.75*td[:,:6]+.25*hd
    yc=np.array([int(r.eligible and D[i]==r.department.value) for r,i in zip(cal,fused_c.argmax(axis=1))])
    binary=LogisticRegression(C=1.,max_iter=2000,random_state=0).fit(mc,yc)
    reliability=binary.predict_proba(md)[:,list(binary.classes_).index(1)]
    def frontier(p,q):
        safe=None; exploratory=None; exact=False; fixed=[]
        for t,m,e in product((.3,.5,.65,.8,.9,.95,.99),(.02,.1,.2,.35),(.3,.5,.7,.85,.95,.99)):
            z=measure(dev,p,q,t,m,e)
            errors=z["wrong_routes"]+z["missed_reviews"]
            row={"threshold":t,"margin":m,"eligibility":e,"metrics":z}
            if errors==0 and (safe is None or z["correct"]>safe["metrics"]["correct"]):safe=row
            if errors==0 and z["correct"]==z["singles"]:exact=True
            rank=(z["correct"]-errors,z["correct"],-errors)
            if exploratory is None or rank>exploratory[0]:exploratory=(rank,row)
        for e in (.5,.7,.85,.95,.99):
            fixed.append({"eligibility":e,"metrics":measure(dev,p,q,.5,.1,e)})
        return {"exact_gate":exact,"zero_error_policy":safe,"exploratory_policy":exploratory[1],"fixed_threshold_curve":fixed}
    report={"research_only":True,"training_tokens":sum(counts.values()),"base_train":len(tr),"meta_train":len(cal),"threshold_development":len(dev),"limitations":["Thresholds explored on historical development, not independent validation.","Joint and correctness heads are diagnostic alternatives, not approved SCAR hard-gated routing."],
        "joint_meta":frontier(conditional,elig),"correctness_meta":frontier(fused_d,reliability),
        "matched_baseline":frontier(fused_d,qd)}
    # Export the reproduced joint model, not a newly chosen threshold policy.
    from pathlib import Path
    import gzip, zipfile
    from .portable import Portable
    root=Path("research/scar/lab"); root.mkdir(exist_ok=True)
    meta_doc={"tag_classes":tag.classes_.tolist(),"doc_classes":dm.classes_.tolist(),"joint_classes":joint.classes_.tolist(),"doc_temp":dt,"elig_temp":et,"vocabularies":[{k:int(v) for k,v in x.vocabulary_.items()} for x in vs]}
    (root/"model.json.gz").write_bytes(gzip.compress(json.dumps(meta_doc,separators=(",",":")).encode()))
    np.savez_compressed(root/"weights.npz",tag_coef=tag.coef_,tag_intercept=tag.intercept_,doc_coef=dm.coef_,doc_intercept=dm.intercept_,elig_coef=em.coef_,elig_intercept=em.intercept_,mean=scaler.mean_,scale=scaler.scale_,joint_coef=joint.coef_,joint_intercept=joint.intercept_,**{"idf"+str(i):v.idf_ for i,v in enumerate(vs)})
    with zipfile.ZipFile(root/"runtime.zip","w",zipfile.ZIP_DEFLATED) as z:
        for name in ("contracts","ontology","lexical","contextual","inference","features","portable"):
            z.write(Path("research/scar")/(name+".py"),"research/scar/"+name+".py")
    model=Portable(root)
    # Check numerics against sklearn for 100 historical dev examples without publishing texts.
    errors=[]
    for i in np.linspace(0,len(dev)-1,100,dtype=int):
        p,q=model.score(dev[i].text)
        errors.append(max(float(np.max(np.abs(p-conditional[i]))),abs(q-elig[i])))
    err=max(errors); print("SCAR_PORTABLE_PARITY",len(errors),err,flush=True)
    assert err<1e-7,err
    actual=measure(dev,conditional,elig,.5,.02,.95)
    manifest={"research_only":True,"approved":False,"parity_cases":len(errors),"max_probability_error":err,"historical_development":actual,"training_tokens":sum(counts.values()),"source_commit":__import__("os").environ.get("GITHUB_SHA","local")}
    (root/"manifest.json").write_text(json.dumps(manifest,indent=2))
    write("browser_export",manifest)
    print("SCAR_BROWSER_EXPORT "+json.dumps(manifest),flush=True)
    write("meta_experiment",report); print("SCAR_META_RESULT "+json.dumps(report),flush=True)
if __name__=="__main__": main()
