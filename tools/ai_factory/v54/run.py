"""V54 failure isolation. Frozen weights, multi-domain policy selection,
locked synthetic stress tests, and fail-closed release guardian."""
import argparse,sys,json,hashlib,random,time,collections,importlib.util
from pathlib import Path
import numpy as np
import joblib
from arbitration import cache,make_graph,audit_route,evidence,policy,configs,is_correct,NEW,HEADS
from adaptive_train import TraceModel,BalancedCandidate,Candidate,baseline_model,read,as_prediction,report_for
from contracts import from_annotated,Partition,State,digest,normalized
from guardian import compare
from evaluate import score,finish
sys.modules["__main__"].TraceModel=TraceModel
sys.modules["__main__"].BalancedCandidate=BalancedCandidate
sys.modules["__main__"].Candidate=Candidate
BASE=Path(__file__).resolve().parents[1]
def sha(p):
    h=hashlib.sha256()
    with p.open("rb") as f:
        for b in iter(lambda:f.read(1024*1024),b""):h.update(b)
    return h.hexdigest()
def strat(rows,n,seed):
    groups=collections.defaultdict(list);rng=random.Random(seed);out=[]
    for r in rows:groups[r["bucket"]].append(r)
    for k in sorted(groups):
        rng.shuffle(groups[k]);out.extend(groups[k][:n])
    rng.shuffle(out);return out
def pack(rows,ps):return finish(score(rows,ps))
def summary(m):return {k:v["accuracy_pct"] for k,v in m.items() if k=="all" or k.startswith("bucket:") or k.startswith("single:")}
def batches(rows,n=100):
    for i in range(0,len(rows),n):yield rows[i:i+n]
def baseline_preds(m,rows):
    return [p for chunk in batches(rows) for p in m.predict([r["text"] for r in chunk])]
def oracle(rows):
    pred={"strict":[],"relaxed":[]};reasons=collections.Counter();errors=[]
    for r in rows:
        g=from_annotated(r,Partition.DIAGNOSTIC).graph
        for k,strict in (("strict",True),("relaxed",False)):
            d=audit_route(g,.40,strict);p=as_prediction(d);pred[k].append(p)
            if not is_correct(r,p):
                reasons[(k,d.reason)]+=1
                errors.append({"id":r["id"],"mode":k,"reason":d.reason,"expected":r["expected"],"review_expected":r["review"],"predicted":p})
    return {"metrics":{k:pack(rows,v) for k,v in pred.items()},"failure_reasons":[{"mode":k,"reason":r,"n":n} for (k,r),n in reasons.items()],"errors":errors}
def diagnostics(base,bio,heads,rows,baseline,full=False):
    # On common BIO geometry, toggle one head at a time in each direction.
    # These are conditional effects, not additive causal decompositions.
    specs={"old_heads":(frozenset(),True),"v53":(NEW,True),"v53_relaxed":(NEW,False)}
    for k in HEADS:
        specs["old_plus_"+k]=(frozenset([k]),True)
        specs["v53_toggle_"+k]=(NEW.symmetric_difference({k}),True)
    preds=collections.defaultdict(list);ev=[];reasons=collections.Counter();lat=[]
    for i,r in enumerate(rows):
        t=r["text"];start=time.perf_counter();c=cache(base,bio,heads,t,"bio");e=evidence(t,c);lat.append((time.perf_counter()-start)*1000);ev.append(e)
        for name,(chosen,strict) in specs.items():
            g=make_graph(t,c,chosen);d=audit_route(g,.40,strict);preds[name].append(as_prediction(d))
            if not is_correct(r,preds[name][-1]):reasons[(name,d.reason)]+=1
        if full:
            for mode in ("legacy","v52"):
                cg=cache(base,bio,heads,t,mode)
                for name,chosen in ((mode+"_old",frozenset()),(mode+"_new",NEW)):
                    preds[name].append(as_prediction(audit_route(make_graph(t,cg,chosen),.40,True)))
        if (i+1)%1000==0:print("V54_DIAGNOSTIC_PROGRESS",i+1,len(rows),flush=True)
    pred0=baseline_preds(baseline,rows);preds["v50"]=pred0
    return {"predictions":preds,"evidence":ev,"metrics":{k:pack(rows,v) for k,v in preds.items()},"reasons":[{"mode":m,"reason":r,"n":n} for (m,r),n in reasons.items()],"evidence_p95_ms":float(np.percentile(lat,95))}
def select(datasets):
    choices=[];best=None
    for cfg in configs():
        allm={};safe=True;objective=0.;changed=0
        for name,rows,d in datasets:
            a=d["metrics"]["v50"];ps=[policy(p,e,cfg)[0] for p,e in zip(d["predictions"]["v50"],d["evidence"])];m=pack(rows,ps)
            keys=[k for k in a if k.startswith("bucket:") or k.startswith("single:")]
            checks={"group_nonregression":all(m[k]["accuracy_pct"]>=a[k]["accuracy_pct"]-2 for k in keys),"precision":m["all"]["auto_precision_pct"]>=a["all"]["auto_precision_pct"]-1,"review":m["all"]["review_recall_pct"]>=a["all"]["review_recall_pct"]-2,"overall":m["all"]["accuracy_pct"]>=a["all"]["accuracy_pct"],"cap":m["all"]["over_two"]==0}
            safe=safe and all(checks.values());x=m["all"];objective+=x["accuracy_pct"]+.2*x["review_recall_pct"]+.15*x["auto_precision_pct"]
            change=sum((bool(p["review"]),set(p["departments"]))!=(bool(q["review"]),set(q["departments"])) for p,q in zip(d["predictions"]["v50"],ps));changed+=change
            allm[name]={"all":x,"checks":checks,"changed":change,"buckets":summary(m)}
        item={"config":cfg,"safe":safe,"objective":objective,"changed":changed,"domains":allm};choices.append(item)
        print("V54_POLICY",json.dumps({"config":cfg,"safe":safe,"objective":objective,"changed":changed,"domains":{k:v["all"] for k,v in allm.items()}}),flush=True)
        if safe and (best is None or objective>best["objective"]+1e-9):best=item
    assert best is not None
    return best,choices
def reliability(rows,old,ev,cfg):
    # Empirical reliability only; no claim that normalized scores are calibrated
    # probabilities. Bin by minimum active-evidence score on automatic outputs.
    bins=collections.defaultdict(collections.Counter);trans=collections.defaultdict(collections.Counter);ps=[]
    for r,p,e in zip(rows,old,ev):
        q,reason=policy(p,e,cfg);ps.append(q)
        a=is_correct(r,p);b=is_correct(r,q)
        trans[reason]["n"]+=1;trans[reason]["fixed"]+=int(not a and b);trans[reason]["broken"]+=int(a and not b)
        if not q["review"]:
            conf=min((e["active"].get(d,0.) for d in q["departments"]),default=0.)
            lo=min(9,int(conf*10));key=f"{lo/10:.1f}-{(lo+1)/10:.1f}"
            bins[key]["n"]+=1;bins[key]["correct"]+=int(b)
    return ps,{"bins":{k:{**v,"accuracy_pct":100*v["correct"]/v["n"]} for k,v in sorted(bins.items())},"transitions":dict(trans)}
def lexical_audit(train,rows,ps):
    vocab=set();trigram=set();span_set=set()
    for r in train:
        words=normalized(r["text"]).split();vocab.update(words);trigram.update(zip(words,words[1:],words[2:]))
        span_set.update(normalized(s["text"]) for s in r.get("spans",[]) if s["state"]!="context")
    groups=collections.defaultdict(collections.Counter)
    for r,p in zip(rows,ps):
        w=normalized(r["text"]).split();tri=list(zip(w,w[1:],w[2:]));sp=[normalized(s["text"]) for s in r.get("spans",[]) if s["state"]!="context"]
        k="correct" if is_correct(r,p) else "incorrect"
        for group in ("all",k,"bucket:"+r["bucket"]):
            c=groups[group];c["rows"]+=1;c["tokens"]+=len(w);c["unseen_tokens"]+=sum(x not in vocab for x in w);c["trigrams"]+=len(tri);c["unseen_trigrams"]+=sum(x not in trigram for x in tri);c["issue_spans"]+=len(sp);c["seen_exact_issue_spans"]+=sum(x in span_set for x in sp)
    return {"training_reference_rows":len(train),"groups":{k:{**v,"unseen_token_pct":100*v["unseen_tokens"]/max(v["tokens"],1),"unseen_trigram_pct":100*v["unseen_trigrams"]/max(v["trigrams"],1),"seen_exact_issue_span_pct":100*v["seen_exact_issue_spans"]/max(v["issue_spans"],1)} for k,v in groups.items()},"limitation":"Comparison with V53 training candidate pool, not only selected rows and not all historical training. Associations are not causal."}
def final_predict(base,bio,heads,baseline,rows,cfg,out):
    old=baseline_preds(baseline,rows);ev=[];pred=[];lat=[]
    for i,r in enumerate(rows):
        t=r["text"];start=time.perf_counter();c=cache(base,bio,heads,t,"bio");e=evidence(t,c);ev.append(e)
        pred.append(as_prediction(audit_route(make_graph(t,c,NEW),.40,True)))
        lat.append((time.perf_counter()-start)*1000)
        if (i+1)%1000==0:print("V54_FINAL_PROGRESS",i+1,len(rows),flush=True)
    ps,rel=reliability(rows,old,ev,cfg)
    # Matched singleton latency including actual selected inference path,
    # with warmup excluded. Baseline fallback does not compute auxiliaries.
    bl=[];cl=[]
    for r in rows[:5]:baseline.predict([r["text"]])
    for r in rows[5:65]:
        t=r["text"];start=time.perf_counter();p=baseline.predict([t])[0];bl.append((time.perf_counter()-start)*1000)
        start=time.perf_counter();p=baseline.predict([t])[0]
        if cfg["mode"]!="baseline":p=policy(p,evidence(t,cache(base,bio,heads,t,"bio")),cfg)[0]
        cl.append((time.perf_counter()-start)*1000)
    with out.open("w",encoding="utf-8") as f:
        for r,p,q,z,e in zip(rows,old,ps,pred,ev):
            f.write(json.dumps({"id":r["id"],"v50":p,"v54":q,"v53":z,"evidence":e},ensure_ascii=False)+"\n")
    return {"v50":{"metrics":pack(rows,old),"p95_ms":float(np.percentile(bl,95))},"v54":{"metrics":pack(rows,ps),"p95_ms":float(np.percentile(cl,95))},"v53":{"metrics":pack(rows,pred)},"reliability":rel,"auxiliary_evidence_p95_ms":float(np.percentile(lat,95))},old,ps
def pair_metrics(rows,ps):
    pairs=collections.defaultdict(list)
    for r,p in zip(rows,ps):pairs[r["pair_id"]].append(is_correct(r,p))
    assert len(pairs)==1000 and all(len(v)==2 for v in pairs.values())
    return {"pairs":len(pairs),"both_correct":sum(all(v) for v in pairs.values()),"both_correct_pct":100*sum(all(v) for v in pairs.values())/len(pairs),"individual_accuracy_pct":100*sum(sum(v) for v in pairs.values())/(2*len(pairs))}
def main(data,v51data,v53data,v51ev,v53ev,v48p,v49p,v50p,out):
    out.mkdir(parents=True,exist_ok=True);paths=[v51ev/"cycle-4.joblib",v53ev/"components.joblib",v48p/"mixed-60000.joblib",v49p/"checkpoint-150000.pt",v50p/"v50-components.joblib"];hashes={p.name:sha(p) for p in paths}
    base=joblib.load(paths[0]);saved=joblib.load(paths[1]);bio=saved["bio"];heads=saved["heads"];baseline=baseline_model(v48p,v49p,v50p)
    assert saved["frozen_checkpoint_sha256"]==hashes[paths[0].name]
    hist=list(read(v53data/"test.jsonl"));assert len(hist)==6000
    prior=strat(list(read(v51data/"cal.jsonl")),100,5401);subset=strat(hist,100,5402)
    # Verify cached V53 output exactly matches original integrated inference.
    spec=importlib.util.spec_from_file_location("v53_run_reference",BASE/"v53"/"run.py");mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod)
    ref=mod.Integrated(base,bio,heads,list(NEW),"bio",.40)
    for r in prior[:30]:
        t=r["text"];a=as_prediction(ref.graph(t)[1]);b=as_prediction(audit_route(make_graph(t,cache(base,bio,heads,t,"bio"),NEW),.40,True))
        assert (a["review"],a["departments"],a["reason"])==(b["review"],b["departments"],b["reason"])
    o=oracle(hist);print("V54_ORACLE",json.dumps({"strict":summary(o["metrics"]["strict"]),"relaxed":summary(o["metrics"]["relaxed"]),"failure_reasons":o["failure_reasons"]}),flush=True)
    dc=diagnostics(base,bio,heads,prior,baseline,True)
    dh=diagnostics(base,bio,heads,hist,baseline,False)
    index={r["id"]:i for i,r in enumerate(hist)};ii=[index[r["id"]] for r in subset]
    sd={"predictions":{"v50":[dh["predictions"]["v50"][i] for i in ii]},"evidence":[dh["evidence"][i] for i in ii]};sd["metrics"]={"v50":pack(subset,sd["predictions"]["v50"])}
    for name,d in (("v51_cal",dc),("v53_historical",dh)):
        print("V54_ABLATION",name,json.dumps({k:summary(v) for k,v in d["metrics"].items()}),flush=True)
        print("V54_REASONS",name,json.dumps(d["reasons"]),flush=True)
    chosen,choices=select([("v51_cal",prior,dc),("v53_diagnostic_subset",subset,sd)]);cfg=chosen["config"]
    print("V54_SELECTED",json.dumps(chosen),flush=True)
    (out/"selection.json").write_text(json.dumps(chosen,indent=2))
    # The old 6k test is diagnostic, not independent selection evidence.
    hpred,hrel=reliability(hist,dh["predictions"]["v50"],dh["evidence"],cfg)
    lex=lexical_audit(list(read(v53data/"train.jsonl")),hist,dh["predictions"]["v53"])
    print("V54_LEXICAL",json.dumps({k:lex["groups"][k] for k in ("all","correct","incorrect")}),flush=True)
    (out/"diagnostic.json").write_text(json.dumps({"oracle":o,"ablation":{"v51_cal":dc["metrics"],"v53_historical":dh["metrics"]},"reasons":{"v51":dc["reasons"],"v53":dh["reasons"]},"policies":choices,"historical_selected":pack(hist,hpred),"historical_reliability":hrel,"lexical_audit":lex},indent=2))
    # No further configuration changes after this point.
    test=list(read(data/"test.jsonl"));pairs=list(read(data/"contrastive.jsonl"));assert len(test)==10000 and len(pairs)==2000
    final,a,b=final_predict(base,bio,heads,baseline,test,cfg,out/"final_traces.jsonl")
    contrast,pa,pb=final_predict(base,bio,heads,baseline,pairs,cfg,out/"contrastive_traces.jsonl")
    pairres={"v50":pair_metrics(pairs,pa),"v54":pair_metrics(pairs,pb)}
    for name in ("v50","v53","v54"):
        print("V54_FINAL",name,json.dumps({k:v for k,v in final[name]["metrics"].items() if k=="all" or k.startswith("bucket:") or k.startswith("single:")}),flush=True)
    print("V54_RUNTIME",json.dumps({k:final[k]["p95_ms"] for k in ("v50","v54")}),flush=True)
    print("V54_CONTRASTIVE",json.dumps(pairres),flush=True)
    print("V54_RELIABILITY",json.dumps(final["reliability"]),flush=True)
    h=sha(data/"test.jsonl");lh=digest([(r["id"],r["expected"],r["review"]) for r in test])
    gate=compare(report_for(final["v50"],h,lh,"locked_test"),report_for(final["v54"],h,lh,"locked_test"))
    # Stricter V54 proposed targets in addition to the legacy guardian.
    mm=final["v54"]["metrics"];extra={"single_99":mm["bucket:single"]["accuracy_pct"]>=99,"dual_98":mm["bucket:dual"]["accuracy_pct"]>=98,"causal_98":mm["bucket:causal"]["accuracy_pct"]>=98,"negated_98":mm["bucket:negated"]["accuracy_pct"]>=98,"resolved_98":mm["bucket:resolved"]["accuracy_pct"]>=98,"review_99":mm["all"]["review_recall_pct"]>=99,"precision_99":mm["all"]["auto_precision_pct"]>=99}
    assert hashes=={p.name:sha(p) for p in paths}
    report={"training_rows":0,"frozen_hashes":hashes,"historical_diagnostic_rows":6000,"calibration_domains":{"v51":1000,"v53_subset_of_historical":1000},"selected":chosen,"final":final,"contrastive":{"metrics":contrast,"pair_results":pairres},"guardian":gate,"additional_targets":extra,"human_verified":0,"release_eligible":False,"limitations":["No independent citizen or native-speaker validation; release blocked.","Synthetic corpus inherits prior taxonomy and contextual phrases; exact uniqueness does not establish semantic independence.","Ablations are conditional on shared predicted boundaries and frozen heads. Oracle uses synthetic annotations.","Policy selected on historical diagnostics plus calibration, not fresh final labels.","Confidence bins measure empirical reliability; normalized head scores are not guaranteed probabilities."]}
    (out/"report.json").write_text(json.dumps(report,indent=2));print("V54_GUARDIAN",json.dumps({"guardian":gate,"extra_targets":extra,"release_eligible":False,"frozen_weights":True,"training_rows":0}),flush=True)
if __name__=="__main__":
    p=argparse.ArgumentParser()
    for k in ("data","v51data","v53data","v51ev","v53ev","v48p","v49p","v50p","out"):p.add_argument("--"+k,type=Path,required=True)
    a=p.parse_args();main(a.data,a.v51data,a.v53data,a.v51ev,a.v53ev,a.v48p,a.v49p,a.v50p,a.out)
