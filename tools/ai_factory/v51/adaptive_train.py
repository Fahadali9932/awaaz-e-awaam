"""Trace-producing incremental classifier for supervised error-driven research.
Learns span boundaries, issue state, department, entity and fault from annotated spans.
No use of gold spans at inference."""
import argparse,importlib.util,sys,json,random,itertools,hashlib,time,sqlite3,re
from pathlib import Path
from collections import Counter,defaultdict
import numpy as np
import joblib
from sklearn.feature_extraction import FeatureHasher
from sklearn.linear_model import SGDClassifier
from contracts import Graph,Issue,Decision,State,Relation,Partition,from_annotated,route,DEPARTMENTS,digest
from registry import Registry
from diagnose import diagnose
from guardian import compare
from extractor import entities,FAULT,CONFLICT,OUT,CONSEQUENCE
BASE=Path(__file__).resolve().parents[1]
# Reuse the previously frozen baseline, not its training data.
spec=importlib.util.spec_from_file_location("v50_training",BASE/"v50"/"run.py")
v50=importlib.util.module_from_spec(spec);sys.modules[spec.name]=v50;spec.loader.exec_module(v50)
v49=v50.v49;BalancedCandidate=v50.BalancedCandidate;Candidate=v50.Candidate
from evaluate import score,finish
TOK=re.compile(r"\w+|[^\w\s]",re.UNICODE)
STATE_CLASSES=[x.value for x in State]
REL_CLASSES=[x.value for x in Relation]
DEPT_CLASSES=["none",*DEPARTMENTS]
def tokens(t):return list(TOK.finditer(t))
def features(ms,j):
    w=ms[j].group().lower();f={"w="+w:1,"prefix="+w[:4]:1,"suffix="+w[-4:]:1,"digit":float(w.isdigit()),"punct":float(not w.isalnum())}
    for i in range(max(0,j-3),min(len(ms),j+4)):
        x=ms[i].group().lower();f[f"rel{i-j}={x}"]=1
        if i<j:f[f"left={x}"]=1
        elif i>j:f[f"right={x}"]=1
    for a in range(max(0,len(w)-2)):f["ch="+w[a:a+3]]=1
    return f
def span_features(t):
    ws=[m.group().lower() for m in tokens(t)];s=" ".join(ws);f={}
    for n in (1,2,3):
        for i in range(len(ws)-n+1):f["word="+" ".join(ws[i:i+n])]=1
    for n in (3,4,5):
        for i in range(len(s)-n+1):f["char="+s[i:i+n]]=1
    for _,_,d,_ in entities(t):f["anchor="+d]=1
    f["fault_regex"]=float(bool(FAULT.search(t)));f["causal_regex"]=float(bool(CONSEQUENCE.search(t)))
    f["conflict_regex"]=float(bool(CONFLICT.search(t)));f["out_regex"]=float(bool(OUT.search(t)))
    return f
class TraceModel:
    def __init__(self,entity_classes,fault_classes):
        self.hasher=FeatureHasher(n_features=2**17,input_type="dict",alternate_sign=False)
        self.heads={k:SGDClassifier(loss="log_loss",alpha=1e-5,random_state=51,average=True) for k in ("boundary","state","department","relation","entity","fault")}
        self.classes={"boundary":[0,1],"state":STATE_CLASSES,"department":DEPT_CLASSES,"relation":REL_CLASSES,"entity":entity_classes,"fault":fault_classes}
        self.count=0
    def train(self,rows):
        bf=[];by=[];sf=[];labels={k:[] for k in self.heads if k!="boundary"}
        for r in rows:
            case=from_annotated(r,Partition.TRAIN);ms=tokens(r["text"]);starts={i.start for i in case.graph.issues}
            # All boundary supervision from true annotated span starts.
            for j,m in enumerate(ms):
                bf.append(features(ms,j));by.append(int(m.start() in starts))
            for i in case.graph.issues:
                sf.append(span_features(i.text))
                labels["state"].append(i.state.value);labels["department"].append(i.department or "none");labels["relation"].append(i.relation.value);labels["entity"].append(i.entity or "none");labels["fault"].append(i.fault or "none")
        X=self.hasher.transform(bf);self.heads["boundary"].partial_fit(X,by,classes=self.classes["boundary"],sample_weight=np.where(np.array(by)==1,5.,1.))
        X=self.hasher.transform(sf)
        for k,y in labels.items():self.heads[k].partial_fit(X,y,classes=self.classes[k])
        self.count+=len(rows)
    def predict_one(self,t,version):
        ms=tokens(t)
        if not ms:return Graph(t,(),version),Decision((),True,"NO_TEXT")
        bx=self.hasher.transform([features(ms,j) for j in range(len(ms))]);bp=self.heads["boundary"].predict_proba(bx)[:,1]
        cuts=[0]+[j for j in range(1,len(ms)) if bp[j]>=.55 and ms[j].group().isalnum()]+[len(ms)]
        spans=[]
        for a,b in zip(cuts,cuts[1:]):
            while a<b and not ms[a].group().isalnum():a+=1
            while b>a and not ms[b-1].group().isalnum():b-=1
            if a<b:spans.append((ms[a].start(),ms[b-1].end()))
        if not spans:return Graph(t,(),version),Decision((),True,"NO_SPAN")
        X=self.hasher.transform([span_features(t[a:b]) for a,b in spans]);probs={k:h.predict_proba(X) for k,h in self.heads.items() if k!="boundary"}
        issues=[];root=None
        for j,(a,b) in enumerate(spans):
            def top(k):
                x=probs[k][j];i=int(np.argmax(x));return str(self.heads[k].classes_[i]),float(x[i])
            st,sc=top("state");d,dc=top("department");rel,rc=top("relation");e,ec=top("entity");f,fc=top("fault")
            s=t[a:b];state=State(st);relation=Relation(rel);dept=d if d!="none" else None;entity=e if e!="none" else None;fault=f if f!="none" else None
            # Strong unambiguous lexical anchors support the learned department,
            # but do not treat any mention as an active fault.
            anchors={x[2] for x in entities(s)}
            if len(anchors)==1 and dc<.70:dept=next(iter(anchors))
            if state==State.ACTIVE and dept is None:state=State.UNCERTAIN
            if state==State.CONSEQUENCE:relation=Relation.CONSEQUENCE
            if state in (State.NEGATED,State.RESOLVED):relation=Relation.HISTORICAL
            if state==State.ACTIVE and relation not in (Relation.ROOT,Relation.INDEPENDENT):relation=Relation.INDEPENDENT if root else Relation.ROOT
            parent=root if relation==Relation.CONSEQUENCE else None
            issue=Issue(f"i{j}",a,b,s,dept,state,relation,entity,fault,parent,min(sc,dc) if state==State.ACTIVE else sc,("learned_boundary","learned_state","learned_department","learned_entity","learned_fault","learned_relation"))
            issues.append(issue)
            if root is None and state==State.ACTIVE:root=issue.id
        g=Graph(t,tuple(issues),version);return g,route(g,min_confidence=.60)
    def predict(self,texts):
        return [as_prediction(self.predict_one(t,"v51")[1]) for t in texts]
def as_prediction(d):return {"departments":list(d.departments),"review":d.review,"candidates":list(d.candidates),"reason":d.reason}
def read(p):
    with p.open(encoding="utf-8") as f:
        for l in f:yield json.loads(l)
def chunks(xs,n):
    for i in range(0,len(xs),n):yield xs[i:i+n]
def baseline_model(v48p,v49p,v50p):
    import torch
    torch.set_num_threads(2)
    base=joblib.load(v48p/"mixed-60000.joblib")
    saved=torch.load(v49p/"checkpoint-150000.pt",map_location="cpu",weights_only=True)
    net=v49.ContextNet();net.load_state_dict(saved["weights"]);neural=v49.NeuralRouter(net,saved["policy"])
    c=joblib.load(v50p/"v50-components.joblib");sel=c["selection"]
    return v50.Hybrid(base,c["fresh"],neural,c["arbitrator"],sel["config"]) if sel["selection"]=="hybrid" else base
def evaluate(model,rs,trace=False,registry=None,version="v51",path=None):
    sums=defaultdict(Counter);lat=[];errors=Counter();fails=Counter();f=path.open("w") if path else None
    try:
        for chunk in chunks(rs,150):
            if trace:
                pairs=[model.predict_one(r["text"],version) for r in chunk];preds=[as_prediction(d) for _,d in pairs]
                for r,(g,d) in zip(chunk,pairs):
                    c=from_annotated(r,Partition.CALIBRATION if r["split"]=="cal" else Partition.DIAGNOSTIC)
                    es=diagnose(c,d,g)
                    for e in es:
                        if e.attribution=="annotation_trace_comparison":errors[e.component]+=1
                    if c.expected.review!=d.review or (not c.expected.review and set(c.expected.departments)!=set(d.departments)):
                        fails[r["bucket"]]+=1
                    if registry is not None:registry.record(c,version,d,g)
                    if f:f.write(json.dumps({"id":r["id"],"decision":as_prediction(d),"graph":g.record()},ensure_ascii=False)+"\n")
            else:preds=model.predict([r["text"] for r in chunk])
            for k,v in score(chunk,preds).items():sums[k].update(v)
    finally:
        if f:f.close()
    for r in rs[:60]:
        start=time.perf_counter();model.predict([r["text"]]);lat.append((time.perf_counter()-start)*1000)
    return {"metrics":finish(sums),"component_errors":dict(errors),"bucket_failures":dict(fails),"p95_ms":float(np.percentile(lat,95))}
def allocate(pool,used,budget,failures,rng):
    # At least 25% balanced general training, remainder prioritized by actual
    # observed calibration bucket failures. No repeated training examples.
    by=defaultdict(list)
    for r in pool:
        if r["id"] not in used:by[r["bucket"]].append(r)
    for v in by.values():rng.shuffle(v)
    selected=[];counts=Counter()
    general=budget//4
    keys=sorted(by)
    for j in range(general):
        k=keys[j%len(keys)];selected.append(by[k].pop());counts[k]+=1
    remaining=budget-general
    weights={k:failures.get(k,0)+10 for k in keys}
    # Sample proportional to measured errors, subject to available fresh pool.
    for j in range(remaining):
        available=[k for k in keys if by[k]]
        k=rng.choices(available,weights=[weights[k] for k in available],k=1)[0];selected.append(by[k].pop());counts[k]+=1
    rng.shuffle(selected);used.update(r["id"] for r in selected)
    return selected,dict(counts)
def report_for(r,hashv,labels,partition):
    return {"metrics":r["metrics"],"dataset_hash":hashv,"label_hash":labels,"protocol":"v51-common-evaluation","p95_ms":r["p95_ms"],"partition":partition,"human_verified_count":0,"human_validation_passed":False}
def main(data,history,v48p,v49p,v50p,out):
    out.mkdir(parents=True,exist_ok=True)
    import shutil
    shutil.copyfile(history/"mistakes.sqlite",out/"mistakes.sqlite")
    registry=Registry(out/"mistakes.sqlite");rng=random.Random(51)
    pool=list(read(data/"train.jsonl"));cal=list(read(data/"cal.jsonl"))
    # Class vocabulary from training pool only.
    ec=sorted({"none",*(s["entity"] for r in pool for s in r["spans"] if "entity" in s)})
    fc=sorted({"none",*(s["fault"] for r in pool for s in r["spans"] if "fault" in s)})
    model=TraceModel(ec,fc);baseline=baseline_model(v48p,v49p,v50p)
    bc=evaluate(baseline,cal);history_records=[];used=set();best=None;failures={};prev_version="v50"
    calhash=hashlib.sha256((data/"cal.jsonl").read_bytes()).hexdigest();callabel=digest([(r["id"],r["expected"],r["review"]) for r in cal])
    for cycle in range(1,5):
        # First cycle balanced; later cycles use the actual mistakes at last checkpoint.
        chosen,allocation=allocate(pool,used,5000,failures,rng)
        for rr in chunks(chosen,100):model.train(rr)
        version=f"v51-cycle-{cycle}"
        result=evaluate(model,cal,True,registry,version)
        failures=result["bucket_failures"]
        pid,plan=registry.create_plan(version,5000)
        # Plan is evidence-backed but not a claim of human verification.
        ck=out/f"cycle-{cycle}.joblib";joblib.dump(model,ck,compress=3)
        gate=compare(report_for(bc,calhash,callabel,"calibration"),report_for(result,calhash,callabel,"calibration"),absolute=False)
        m=result["metrics"]["all"];objective=m["accuracy_pct"]+.25*m["review_recall_pct"]+.2*m["auto_precision_pct"]
        entry={"cycle":cycle,"training_rows":model.count,"allocation":allocation,"calibration":result,"gate":gate,"next_plan":plan,"checkpoint_sha256":hashlib.sha256(ck.read_bytes()).hexdigest()}
        history_records.append(entry);(out/"cycles.json").write_text(json.dumps(history_records,indent=2))
        print("V51B_CYCLE",json.dumps({"cycle":cycle,"rows":model.count,"allocation":allocation,"accuracy":m["accuracy_pct"],"precision":m["auto_precision_pct"],"review":m["review_recall_pct"],"component_errors":result["component_errors"],"bucket_failures":failures,"next_plan":plan,"gate":gate["passed"]}),flush=True)
        if best is None or objective>best[0]:best=(objective,ck,cycle)
    assert len(used)==20000 and model.count==20000
    # Select only using calibration. Evaluate candidate, even if guardian rejects it.
    model=joblib.load(best[1]);print("V51B_SELECTED",best[2],flush=True)
    test=list(read(data/"test.jsonl"));thash=hashlib.sha256((data/"test.jsonl").read_bytes()).hexdigest();tlab=digest([(r["id"],r["expected"],r["review"]) for r in test])
    a=evaluate(baseline,test);b=evaluate(model,test,True,path=out/"candidate_final_traces.jsonl")
    final=compare(report_for(a,thash,tlab,"locked_test"),report_for(b,thash,tlab,"locked_test"))
    for name,result in [("v50",a),("v51",b)]:
        print("V51B_FINAL",name,json.dumps({k:v for k,v in result["metrics"].items() if not k.startswith("style:")}),flush=True)
        print("V51B_RUNTIME",name,result["p95_ms"],flush=True)
    registry.register_version("v50",None,hashlib.sha256((v50p/"v50-components.joblib").read_bytes()).hexdigest(),"frozen")
    registry.register_version("v51", "v50", hashlib.sha256(best[1].read_bytes()).hexdigest())
    status=registry.decide_version("v51",final)
    registry.db.execute("PRAGMA wal_checkpoint(TRUNCATE)");registry.close()
    report={"training_rows":20000,"unique_trained_ids":sorted(used),"selected_cycle":best[2],"cycles":history_records,"baseline":a,"candidate":b,"guardian":final,"candidate_status":status,"human_verified_count":0,"limitations":["Adaptive sampling uses calibration bucket failures; component registry diagnoses intermediate label differences, not causal proof of internal model mechanisms.","Synthetic annotation provenance; no independent citizen validation.","Training pool uses old asset/failure taxonomy with new wording and splits. No exact or numeric-masked prior overlaps; semantic overlap remains.","Offline only; final candidate not automatically promoted."]}
    (out/"report.json").write_text(json.dumps(report,ensure_ascii=False,indent=2));print("V51B_GUARDIAN",json.dumps({"status":status,**final}),flush=True)
if __name__=="__main__":
    p=argparse.ArgumentParser()
    for k in ("data","history","v48p","v49p","v50p","out"):p.add_argument("--"+k,type=Path,required=True)
    a=p.parse_args();main(a.data,a.history,a.v48p,a.v49p,a.v50p,a.out)
