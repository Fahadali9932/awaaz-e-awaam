"""Train the existing BIO architecture to omit irrelevant context. Research only.
Full-message inference never sees gold spans. Oracle is diagnostic only.
"""
import os,sys,json,random,collections,copy,time
from pathlib import Path
from types import SimpleNamespace
import joblib
import numpy as np
from recover_singles import baseline_model,TraceModel,BalancedCandidate,Candidate,cache,evidence,policy,sha,ROOT,from_annotated,Partition,same,changes,key
from components import BIO
from natural_citizen_spans import TRAIN,TEST,parse
from bench_common import datasets,correct
sys.modules["__main__"].TraceModel=TraceModel
sys.modules["__main__"].BalancedCandidate=BalancedCandidate
sys.modules["__main__"].Candidate=Candidate
OUT=Path("natural-span-results");OUT.mkdir(exist_ok=True)
def dump(name,value):(OUT/name).write_text(json.dumps(value,ensure_ascii=False,indent=2))
def norm(t):return " ".join(t.lower().split())
def train_record(r):
    case=from_annotated(r,Partition.TRAIN)
    return r,SimpleNamespace(issues=tuple(i for i in case.graph.issues if i.state.value!="context") if case.graph else ())
def extract(bio,t):
    spans=bio.spans(t)
    return " ; ".join(t[a:b] for a,b in spans),spans
def sample(rows,n,seed):
    groups=collections.defaultdict(list);rng=random.Random(seed)
    for r in rows:groups[r["bucket"]].append(r)
    ret=[]
    for k,g in sorted(groups.items()):rng.shuffle(g);ret.extend(g[:n])
    rng.shuffle(ret);return ret
def main():
    data=datasets(ROOT/"v56-data")
    train=data["train"];cal=sample(data["cal"],60,83)
    authored=parse(TRAIN,"train")
    # Distinct original messages, not repeated text claiming additional data.
    # Replay retains non-active faults and all semantic states, but context
    # spans are explicitly marked O for the same BIO learning architecture.
    forbidden={norm(r["text"]) for r in data["cal"]+data["fresh_synthetic"]}
    authored=[r for r in authored if norm(r["text"]) not in forbidden]
    replay=sample(train,180,84)
    records=[train_record(r) for r in replay+authored]
    rng=random.Random(85)
    print("NATURAL_TRAIN "+json.dumps({"new_full_messages":len(authored),"historical_replay":len(replay),"training_target":"all meaningful issue spans; context is O","new_architecture":False}),flush=True)
    files=[ROOT/"v51-results"/"cycle-4.joblib",ROOT/"v53-results"/"components.joblib",ROOT/"v48-results"/"mixed-60000.joblib",ROOT/"v49-results"/"checkpoint-150000.pt",ROOT/"v50-results"/"v50-components.joblib"]
    hashes={p.name:sha(p) for p in files};archive=ROOT/"v54-results"
    assert hashes==json.loads((archive/"report.json").read_text())["frozen_hashes"]
    base=joblib.load(files[0]);saved=joblib.load(files[1]);oldbio=saved["bio"];heads=saved["heads"]
    assert saved["frozen_checkpoint_sha256"]==hashes[files[0].name]
    cfg=json.loads((archive/"selection.json").read_text())["config"]
    baseline=baseline_model(ROOT/"v48-results",ROOT/"v49-results",ROOT/"v50-results")
    # Fit same BIO class from a fresh initialization because old annotation
    # target includes context. Retain old model as comparator and rollback.
    newbio=BIO()
    for epoch in range(4):
        rng.shuffle(records);newbio.fit(records)
        # Explicit repeated supervision of the 48 authored messages, not new data.
        ar=[train_record(r) for r in authored];rng.shuffle(ar);newbio.fit(ar)
    print("NATURAL_BIO_TRAINED",flush=True)
    def route(texts):
        out=[]
        for start in range(0,len(texts),100):
            batch=texts[start:start+100];ps=baseline.predict(batch)
            for t,p in zip(batch,ps):
                out.append(policy(p,evidence(t,cache(base,oldbio,heads,t,"bio")),cfg)[0])
        return out
    def variants(rows,include_oracle=False):
        ts=[r["text"] for r in rows];orig=route(ts)
        ext=[extract(newbio,t) for t in ts]
        old_ext=[extract(oldbio,t) for t in ts]
        clean=[t or src for (t,_),src in zip(ext,ts)]
        q=route(clean)
        # Learned span extraction alone is not a license to drop a fault.
        # Evaluate one permissive diagnostic and two conservative rescues.
        ps={"v54":orig,"extracted_only":q,"rescue":[], "compatible_rescue":[]}
        for p,c,(s,sp) in zip(orig,q,ext):
            valid=bool(s) and not c["review"] and len(c["departments"])==1
            rescue=p["review"] and valid
            compat=rescue and (not p.get("candidates") or set(p["candidates"])==set(c["departments"]))
            ps["rescue"].append(c if rescue else p)
            ps["compatible_rescue"].append(c if compat else p)
        if include_oracle:ps["gold_span_oracle"]=route([r["spans"][0]["text"] if r.get("fault_start") is not None else r["text"] for r in rows])
        return ps,ext,old_ext
    pc,_,_=variants(cal)
    selected="v54";best=same(cal,pc["v54"])["single"]["correct"];selection={}
    for k,p in pc.items():
        m=same(cal,p);delta=changes(cal,pc["v54"],p)
        ok=k!="v54" and m["single"]["correct"]>best and not any(delta.get(x,0) for x in ("broken","new_wrong_auto","changed_nonsingle"))
        selection[k]={"metrics":m,"delta":delta,"accepted":ok}
        if ok:selected=k;best=m["single"]["correct"]
    print("NATURAL_SELECTION "+json.dumps({"selected":selected,"variants":{k:{"single":v["metrics"]["single"],"delta":v["delta"]} for k,v in selection.items()}}),flush=True)
    # Test is newly authored before execution. No test-driven training or selection.
    test=parse(TEST,"test")
    assert not ({norm(r["text"]) for r in authored}&{norm(r["text"]) for r in test})
    assert not ({norm(r["spans"][0]["text"]) for r in authored}&{norm(r["spans"][0]["text"]) for r in test})
    checked=collections.Counter()
    known={norm(r["text"]) for r in test}
    for name,rr in data.items():
        for r in rr:
            if norm(r["text"]) in known:checked[name]+=1
    assert not checked,"test overlap with V56 corpus"
    pt,ex,ox=variants(test,True)
    def extraction(xs):
        tp=fp=fn=0;exact=0;full=0
        for r,(_,sp) in zip(test,xs):
            target=set(range(r["fault_start"],r["fault_end"]))
            pred={i for a,b in sp for i in range(a,b)}
            tp+=len(target&pred);fp+=len(pred-target);fn+=len(target-pred)
            exact+=int(pred==target);full+=int(target.issubset(pred))
        return {"exact":exact,"full_fault_retained":full,"n":len(test),"character_precision":tp/max(1,tp+fp),"character_recall":tp/max(1,tp+fn),"character_f1":2*tp/max(1,2*tp+fp+fn)}
    result={"new_test_rows":len(test),"authored_train_rows":len(authored),"replay_rows":len(replay),"selected":selected,"test_metrics":{k:same(test,p) for k,p in pt.items()},"extraction":{"old":extraction(ox),"new":extraction(ex)},"selection":selection,"release_eligible":False,"limitations":["Newly authored natural-style synthetic examples, not independent citizens.","Only exact full-text overlap checked against V56 plus authored span disjointness; semantic similarity remains.","No production changes or hosting verification.","Gold-span oracle is not a deployable prediction."]}
    dump("report.json",result)
    dump("predictions.json",[{"text":r["text"],"expected":r["expected"],"gold_fault":r["spans"][0]["text"],"old_extracted":ox[i][0],"new_extracted":ex[i][0],"predictions":{k:p[i] for k,p in pt.items()}} for i,r in enumerate(test)])
    joblib.dump({"bio":newbio,"selected":selected,"frozen_hashes":hashes},OUT/"research-bio.joblib",compress=3)
    print("NATURAL_RESULT "+json.dumps({k:v for k,v in result.items() if k!="selection"}),flush=True)
    for i,r in enumerate(test):
        print("NATURAL_CASE "+json.dumps({"text":r["text"],"expected":r["expected"],"gold":r["spans"][0]["text"],"extracted":ex[i][0],"predictions":{k:p[i] for k,p in pt.items()}},ensure_ascii=False),flush=True)
if __name__=="__main__":main()
