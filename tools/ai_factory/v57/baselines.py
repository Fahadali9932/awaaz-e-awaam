import argparse,subprocess,importlib.util,time,sys,joblib
from common import *
from sklearn.pipeline import FeatureUnion
from sklearn.feature_extraction.text import TfidfVectorizer
def main(a):
    rr=data(a.data);a.out.mkdir(parents=True,exist_ok=True);domains=[n for n in DOMAINS if n in rr]
    def indices(n):return [i for i,r in enumerate(rr[n]) if r["bucket"]=="single" and not r["review"] and len(r["expected"])==1]
    # Matched TF-IDF: separate six-class probe and 22-way direct route classifier.
    v=FeatureUnion([("word",TfidfVectorizer(ngram_range=(1,2),min_df=2,sublinear_tf=True,max_features=80000)),("char",TfidfVectorizer(analyzer="char",ngram_range=(3,5),min_df=2,sublinear_tf=True,max_features=100000))])
    x=v.fit_transform([r["text"] for r in rr["train"]]);lr=train_lr(x,np.array([target(r) for r in rr["train"]]))
    sv=FeatureUnion([("word",TfidfVectorizer(ngram_range=(1,2),min_df=1,sublinear_tf=True)),("char",TfidfVectorizer(analyzer="char",ngram_range=(3,5),min_df=1,sublinear_tf=True))])
    sx=sv.fit_transform([r["text"] for r in rr["single_train"]]);slr=train_lr(sx,np.array([DEPTS.index(r["expected"][0]) for r in rr["single_train"]]))
    sel=policy(rr["cal"],expanded_probs(lr,v.transform([r["text"] for r in rr["cal"]]),22))
    ps={};fs={}
    for n in domains:
        ps[n]=routes(expanded_probs(lr,v.transform([r["text"] for r in rr[n]]),22),sel["threshold"],sel["margin"])
        sr=single_rows(rr[n]);fs[n]=forced(sr,expanded_probs(slr,sv.transform([r["text"] for r in sr]),6))
    output("matched_tfidf",rr,ps,fs,sel,a.out/"tfidf",{"train_rows":len(rr["train"])})
    # Existing production engine raw head + actual unclarified routing.
    allrows=[r for n in domains for r in rr[n]]
    inp=a.out/"input.json";dest=a.out/"output.json";inp.write_text(json.dumps(allrows,ensure_ascii=False))
    subprocess.run(["deno","run","--allow-read","--allow-write",str(BASE/"v57"/"production.ts"),str(inp),str(dest)],check=True)
    pp=json.loads(dest.read_text());assert [r["id"] for r in allrows]==[p["id"] for p in pp]
    ps={};fs={};off=0
    for n in domains:
        ps[n]=pp[off:off+len(rr[n])];off+=len(rr[n]);ix=indices(n)
        fs[n]=forced([rr[n][i] for i in ix],np.array([[ps[n][i]["raw"][d] for d in DEPTS] for i in ix]))
    output("production_repository_engine",rr,ps,fs,{},a.out/"production",{"scope":"offline production routing; no privacy, location or live intake requests"})
    inp.unlink();dest.unlink()
    # V50/V54 retain exact historical policies. Their raw department proxy is
    # V50's V48 base domain classifier on full text, not the full hybrid model.
    sys.path.insert(0,str(BASE/"v54"))
    spec=importlib.util.spec_from_file_location("v54_reference",BASE/"v54"/"run.py")
    v54=importlib.util.module_from_spec(spec);spec.loader.exec_module(v54)
    from arbitration import cache,evidence,policy as old_policy
    from adaptive_train import baseline_model,TraceModel,BalancedCandidate,Candidate
    sys.modules["__main__"].TraceModel=TraceModel;sys.modules["__main__"].BalancedCandidate=BalancedCandidate;sys.modules["__main__"].Candidate=Candidate
    base=joblib.load(a.v51ev/"cycle-4.joblib");saved=joblib.load(a.v53ev/"components.joblib")
    assert saved["frozen_checkpoint_sha256"]==v54.sha(a.v51ev/"cycle-4.joblib")
    baseline=baseline_model(a.v48p,a.v49p,a.v50p);cfg=json.loads((a.v54ev/"selection.json").read_text())["config"]
    old={};new={};proxy={}
    for n in domains:
        old[n]=v54.baseline_preds(baseline,rr[n]);new[n]=[old_policy(p,evidence(r["text"],cache(base,saved["bio"],saved["heads"],r["text"],"bio")),cfg)[0] for r,p in zip(rr[n],old[n])]
        sr=single_rows(rr[n]);m=baseline.base
        dp=m.domain.predict_proba(m.vect.transform([r["text"] for r in sr]));cols=[list(m.domain.classes_).index(d) for d in DEPTS]
        proxy[n]=forced(sr,dp[:,cols])
        print("V57_BASELINE_PROGRESS",n,len(rr[n]),flush=True)
    output("v50",rr,old,proxy,{},a.out/"v50",{"forced_scope":"V50 frozen V48 base full-text raw department head proxy; not full V50"})
    output("v54",rr,new,{}, {},a.out/"v54",{"frozen":True,"policy":cfg})
if __name__=="__main__":
    p=argparse.ArgumentParser()
    for n in ("data","v51ev","v53ev","v48p","v49p","v50p","v54ev","out"):p.add_argument("--"+n,type=Path,required=True)
    main(p.parse_args())
