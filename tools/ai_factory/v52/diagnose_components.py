"""Frozen-component oracle experiment; segmentation-only candidate calibration.
No partial_fit, no training or production changes."""
import argparse,sys,json,hashlib,random,time,collections
from pathlib import Path
import numpy as np
import joblib
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"v51"))
from adaptive_train import TraceModel,span_features,as_prediction,read
from contracts import from_annotated,Graph,Issue,State,Relation,route,Decision,Partition
from extractor import entities
from evaluate import score,finish
from segment import probabilities,legacy,semantic,verify
# The V51 artifact was saved when TraceModel lived in __main__.
sys.modules["__main__"].TraceModel=TraceModel
HEADS=("state","department","relation","entity","fault")
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def subset(path,n):
    groups=collections.defaultdict(list)
    for q in read(path):groups[q["bucket"]].append(q)
    r=random.Random(5201);result=[]
    for k in sorted(groups):
        r.shuffle(groups[k]);result.extend(groups[k][:n])
    return result
def gold(row):
    return from_annotated(row,Partition.DIAGNOSTIC).graph
def gold_spans(row):
    return [(i.start,i.end) for i in gold(row).issues]
def measure(g,p):
    gs=set(g);ps=set(p)
    # First boundary is excluded; count exact starts and complete spans.
    gb={a for a,b in g[1:]};pb={a for a,b in p[1:]}
    return {"span_tp":len(gs&ps),"span_gold":len(gs),"span_pred":len(ps),"boundary_tp":len(gb&pb),"boundary_gold":len(gb),"boundary_pred":len(pb),"exact_document":int(g==p),"documents":1}
def metrics(c):
    out=dict(c)
    for k in ("span","boundary"):
        tp=c[k+"_tp"];g=c[k+"_gold"];p=c[k+"_pred"]
        out[k+"_precision_pct"]=round(100*tp/p,4) if p else 0.
        out[k+"_recall_pct"]=round(100*tp/g,4) if g else 0.
        out[k+"_f1_pct"]=round(200*tp/(g+p),4) if g+p else 0.
    out["exact_document_pct"]=round(100*c["exact_document"]/c["documents"],4)
    return out
def get_spans(model,rows,mode,cfg=None):
    out=[]
    for q in rows:
        t=q["text"];ms,p=probabilities(model,t)
        start=time.perf_counter()
        s=legacy(ms,p) if mode=="legacy" else semantic(model,t,ms,p,**cfg)
        out.append(verify(t,s))
    return out
def measure_all(rows,pred):
    allc=collections.Counter();buckets=collections.defaultdict(collections.Counter)
    for q,p in zip(rows,pred):
        s=measure(gold_spans(q),p);allc.update(s);buckets[q["bucket"]].update(s)
    return {"all":metrics(allc),"buckets":{k:metrics(v) for k,v in buckets.items()}}
def classify(model,text,spans,version):
    # Exact V51 post-boundary decision logic; only geometry is substituted.
    if not spans:return Graph(text,(),version),Decision((),True,"NO_SPAN"),[]
    X=model.hasher.transform([span_features(text[a:b]) for a,b in spans])
    probs={k:model.heads[k].predict_proba(X) for k in HEADS};issues=[];raw=[];root=None
    for j,(a,b) in enumerate(spans):
        def top(k):
            x=probs[k][j];i=int(np.argmax(x));return str(model.heads[k].classes_[i]),float(x[i])
        st,sc=top("state");d,dc=top("department");rel,rc=top("relation");e,ec=top("entity");f,fc=top("fault")
        raw.append({"state":st,"department":d,"relation":rel,"entity":e,"fault":f})
        s=text[a:b];state=State(st);relation=Relation(rel);dept=d if d!="none" else None;entity=e if e!="none" else None;fault=f if f!="none" else None
        anchors={x[2] for x in entities(s)}
        if len(anchors)==1 and dc<.70:dept=next(iter(anchors))
        if state==State.ACTIVE and dept is None:state=State.UNCERTAIN
        if state==State.CONSEQUENCE:relation=Relation.CONSEQUENCE
        if state in (State.NEGATED,State.RESOLVED):relation=Relation.HISTORICAL
        if state==State.ACTIVE and relation not in (Relation.ROOT,Relation.INDEPENDENT):relation=Relation.INDEPENDENT if root else Relation.ROOT
        parent=root if relation==Relation.CONSEQUENCE else None
        i=Issue(f"i{j}",a,b,s,dept,state,relation,entity,fault,parent,min(sc,dc) if state==State.ACTIVE else sc,("frozen_v51_heads",))
        issues.append(i)
        if root is None and state==State.ACTIVE:root=i.id
    g=Graph(text,tuple(issues),version)
    return g,route(g,min_confidence=.60),raw
def oracle_metrics(model,rows):
    counts=collections.defaultdict(collections.Counter);by_state=collections.defaultdict(collections.Counter);routes=[];conf=collections.Counter()
    for q in rows:
        truth=gold(q);g,d,raw=classify(model,q["text"],[(i.start,i.end) for i in truth.issues],"oracle")
        routes.append(as_prediction(d))
        for i,r in zip(truth.issues,raw):
            expected={"state":i.state.value,"department":i.department or "none","relation":i.relation.value,"entity":i.entity or "none","fault":i.fault or "none"}
            for k in HEADS:
                # Missing entity/fault annotation is not assumed to be ground truth.
                if k in ("entity","fault") and getattr(i,k) is None:continue
                if k=="department" and i.department is None:continue
                counts[k]["total"]+=1;counts[k]["correct"]+=int(expected[k]==r[k])
                if i.state!=State.CONTEXT:
                    counts[k+":noncontext"]["total"]+=1;counts[k+":noncontext"]["correct"]+=int(expected[k]==r[k])
                if k=="state":
                    by_state[expected[k]]["total"]+=1;by_state[expected[k]]["correct"]+=int(expected[k]==r[k]);conf[(expected[k],r[k])]+=1
    def pack(d):return {k:{**v,"accuracy_pct":round(100*v["correct"]/v["total"],4)} for k,v in d.items() if v["total"]}
    return {"heads":pack(counts),"state_by_class":pack(by_state),"state_confusions":[{"expected":a,"predicted":b,"count":n} for (a,b),n in conf.most_common()],"routing":finish(score(rows,routes))}
def routing(model,rows,spans,version):
    ps=[]
    for q,s in zip(rows,spans):
        g,d,_=classify(model,q["text"],s,version);ps.append(as_prediction(d))
    return finish(score(rows,ps))
def challenge(model,path,cfg):
    rows=json.loads(path.read_text());result={}
    for mode in ("legacy","semantic"):
        c=collections.Counter();fail=[]
        for row in rows:
            text=row["text"];p=0;g=[]
            for part in row["parts"]:
                a=text.find(part,p);assert a>=0;g.append((a,a+len(part)));p=a+len(part)
            ms,bp=probabilities(model,text);s=legacy(ms,bp) if mode=="legacy" else semantic(model,text,ms,bp,**cfg)
            c.update(measure(g,s))
            if g!=s:fail.append({"id":row["id"],"expected":row["parts"],"predicted":[text[a:b] for a,b in s]})
        result[mode]={"metrics":metrics(c),"failures":fail}
    return result
def main(data,evidence,out):
    out.mkdir(parents=True,exist_ok=True);ck=evidence/"cycle-4.joblib";before=sha(ck);model=joblib.load(ck)
    cal=subset(data/"cal.jsonl",100);test=subset(data/"test.jsonl",200)
    assert len(cal)==1000 and len(test)==2000
    # Previous holdout is now diagnostic, NOT a new blind benchmark.
    configs=[{"threshold":.55,"span_penalty":.45,"scope_penalty":1.4},{"threshold":.55,"span_penalty":.85,"scope_penalty":2.0},{"threshold":.35,"span_penalty":.65,"scope_penalty":2.0}]
    old=get_spans(model,cal,"legacy");basecal=measure_all(cal,old)
    # Verify exact parity against original V51 routing with original boundaries.
    for q,s in zip(cal[:30],old[:30]):
        _,a=model.predict_one(q["text"],"parity");_,b,_=classify(model,q["text"],s,"parity")
        assert as_prediction(a)==as_prediction(b)
    print("V52_BASE_CAL",json.dumps(basecal["all"]),flush=True)
    candidates=[];best=None
    for cfg in configs:
        sp=get_spans(model,cal,"semantic",cfg);m=measure_all(cal,sp)
        entry={"config":cfg,"metrics":m};candidates.append(entry)
        print("V52_CONFIG",json.dumps({"config":cfg,"metrics":m["all"]}),flush=True)
        objective=.6*m["all"]["span_f1_pct"]+.4*m["all"]["boundary_f1_pct"]
        if best is None or objective>best[0]:best=(objective,cfg,m)
    cfg=best[1];oldtest=get_spans(model,test,"legacy");newtest=get_spans(model,test,"semantic",cfg)
    seg={"legacy":measure_all(test,oldtest),"candidate":measure_all(test,newtest)}
    print("V52_SEGMENT_DIAGNOSTIC",json.dumps({k:v["all"] for k,v in seg.items()}),flush=True)
    oracle=oracle_metrics(model,test)
    print("V52_ORACLE",json.dumps({"heads":oracle["heads"],"state_by_class":oracle["state_by_class"],"routing":oracle["routing"]["all"]}),flush=True)
    oldroute=routing(model,test,oldtest,"legacy");newroute=routing(model,test,newtest,"candidate")
    print("V52_ROUTING",json.dumps({"legacy":{k:v["accuracy_pct"] for k,v in oldroute.items() if k=="all" or k.startswith("bucket:")},"candidate":{k:v["accuracy_pct"] for k,v in newroute.items() if k=="all" or k.startswith("bucket:")},"oracle":{k:v["accuracy_pct"] for k,v in oracle["routing"].items() if k=="all" or k.startswith("bucket:")}}),flush=True)
    ch=challenge(model,Path(__file__).with_name("challenge.json"),cfg)
    print("V52_CHALLENGE",json.dumps({k:v["metrics"] for k,v in ch.items()}),flush=True)
    gates={"calibration_improvement":best[0]>.6*basecal["all"]["span_f1_pct"]+.4*basecal["all"]["boundary_f1_pct"],"diagnostic_boundary_nonregression":seg["candidate"]["all"]["boundary_f1_pct"]>=seg["legacy"]["all"]["boundary_f1_pct"],"diagnostic_span_nonregression":seg["candidate"]["all"]["span_f1_pct"]>=seg["legacy"]["all"]["span_f1_pct"],"boundary_98":seg["candidate"]["all"]["boundary_f1_pct"]>=98,"span_98":seg["candidate"]["all"]["span_f1_pct"]>=98,"routing_nonregression":newroute["all"]["accuracy_pct"]>=oldroute["all"]["accuracy_pct"] and all(newroute[k]["accuracy_pct"]>=v["accuracy_pct"]-2 for k,v in oldroute.items() if k.startswith("bucket:")),"challenge_nonregression":ch["semantic"]["metrics"]["span_f1_pct"]>=ch["legacy"]["metrics"]["span_f1_pct"],"independent_human_validation":False,"checkpoint_unchanged":sha(ck)==before}
    report={"calibration_rows":len(cal),"diagnostic_rows":len(test),"baseline_checkpoint_sha256":before,"calibration":basecal,"candidates":candidates,"selected_config":cfg,"segmentation":seg,"oracle":oracle,"routing":{"legacy":oldroute,"candidate":newroute},"challenge":ch,"gates":gates,"training_rows":0,"status":"diagnostic_only","limitations":["Previous V51 test subset is reused as diagnostic, not a blind benchmark.","Oracle uses synthetic annotated spans, not independently human-validated ground truth.","Exact full-span and start-boundary F1 include context spans as well as issues.","Challenge examples authored for this experiment, not independent human validation.","Frozen V51 heads and V50 baseline unchanged; no full classifier retraining."]}
    (out/"report.json").write_text(json.dumps(report,ensure_ascii=False,indent=2));print("V52_GATES",json.dumps(gates),flush=True)
if __name__=="__main__":
    p=argparse.ArgumentParser()
    for k in ("data","evidence","out"):p.add_argument("--"+k,type=Path,required=True)
    a=p.parse_args();main(a.data,a.evidence,a.out)
