"""Select component replacements on historical calibration only; evaluate
once on a fresh synthetic test. Never automatically promote a model."""
import argparse,sys,json,time,random,copy,hashlib,collections
from pathlib import Path
import numpy as np
import joblib
BASE=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(BASE/"v52"));sys.path.insert(0,str(BASE/"v51"))
from components import BIO,Heads,HEADS,label,items,focus_items,train_records,sfeatures,chunks,stable_proba
from adaptive_train import TraceModel,span_features,baseline_model,evaluate,as_prediction,read,BalancedCandidate,Candidate
from contracts import from_annotated,Partition,State,Relation,Graph,Issue,Decision,route
from extractor import entities
from segment import probabilities,legacy,semantic,verify
from diagnose_components import measure_all,gold_spans
from evaluate import score,finish
from guardian import compare
sys.modules["__main__"].TraceModel=TraceModel
sys.modules["__main__"].BalancedCandidate=BalancedCandidate
sys.modules["__main__"].Candidate=Candidate
CFG={"threshold":.55,"span_penalty":.85,"scope_penalty":2.}
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def strat(rows,n,seed):
    by=collections.defaultdict(list);r=random.Random(seed);out=[]
    for x in rows:by[x["bucket"]].append(x)
    for k in sorted(by):
        r.shuffle(by[k]);out.extend(by[k][:n])
    r.shuffle(out);return out
def segs(base,bio,rows,mode):
    result=[]
    for r in rows:
        t=r["text"]
        if mode=="bio":s=bio.spans(t)
        else:
            ms,p=probabilities(base,t);s=legacy(ms,p) if mode=="v51" else semantic(base,t,ms,p,**CFG)
        result.append(verify(t,s))
    return result
def seg_metric(rows,s):return measure_all(rows,s)["all"]
def seg_obj(m):return .6*m["span_f1_pct"]+.4*m["boundary_f1_pct"]
def head_eval(base,heads,k,rows,mode):
    records=[]
    for r in rows:
        g=from_annotated(r,Partition.DIAGNOSTIC).graph
        for i in g.issues:
            if k in ("entity","fault","department") and getattr(i,k) is None:continue
            if i.state==State.CONTEXT:continue
            v=label(i,k)
            if v is not None:records.append((i.text,v))
    ct=collections.defaultdict(collections.Counter)
    for batch in chunks(records,500):
        texts=[t for t,v in batch]
        if mode=="new":p=[x[0] for x in heads.predict(k,texts)]
        else:p=base.heads[k].predict(base.hasher.transform(span_features(t) for t in texts))
        for (_,v),pred in zip(batch,p):ct[v]["n"]+=1;ct[v]["correct"]+=int(v==pred)
    n=sum(v["n"] for v in ct.values());correct=sum(v["correct"] for v in ct.values())
    by={k:{**v,"accuracy_pct":100*v["correct"]/v["n"]} for k,v in ct.items()}
    return {"n":n,"correct":correct,"accuracy_pct":100*correct/n,"macro_accuracy_pct":sum(v["accuracy_pct"] for v in by.values())/len(by),"classes":by}
def head_obj(x):return .55*x["accuracy_pct"]+.45*x["macro_accuracy_pct"]
def acceptable(old,new,k):
    if head_obj(new)<=head_obj(old) or new["accuracy_pct"]<old["accuracy_pct"]-1:return False
    if k=="state":
        for s in ("active","negated","resolved","consequence","uncertain","out_of_scope"):
            if s in old["classes"] and new["classes"][s]["accuracy_pct"]<old["classes"][s]["accuracy_pct"]-2:return False
    return True
class Integrated:
    def __init__(self,base,bio,heads,selected,mode,conf):
        self.base=base;self.bio=bio;self.heads=heads;self.selected=selected;self.mode=mode;self.conf=conf
    def graph(self,t,spans=None):
        if spans is None:
            if self.mode=="bio":spans=self.bio.spans(t)
            else:
                ms,bp=probabilities(self.base,t);spans=semantic(self.base,t,ms,bp,**CFG)
        if not spans:return Graph(t,(),"v53"),Decision((),True,"NO_SPAN")
        ts=[t[a:b] for a,b in spans];oldx=self.base.hasher.transform(span_features(s) for s in ts)
        newx=self.heads.h.transform(sfeatures(s) for s in ts);probs={};models={}
        for k in HEADS:
            m=self.heads.m[k] if k in self.selected else self.base.heads[k]
            models[k]=m;probs[k]=stable_proba(m,newx if k in self.selected else oldx)
        issues=[];root=None
        for j,(a,b) in enumerate(spans):
            def top(k):
                p=probs[k][j];i=int(np.argmax(p));return str(models[k].classes_[i]),float(p[i])
            st,sc=top("state");d,dc=top("department");rel,rc=top("relation");e,ec=top("entity");f,fc=top("fault")
            state=State(st);relation=Relation(rel);dept=d if d!="none" else None;entity=e if e!="none" else None;fault=f if f!="none" else None
            anchors={x[2] for x in entities(t[a:b])}
            if len(anchors)==1 and dc<.70:dept=next(iter(anchors))
            if state==State.ACTIVE and dept is None:state=State.UNCERTAIN
            # Preserve explicit conflict even if the state head is active.
            if relation==Relation.CONFLICT:state=State.UNCERTAIN
            if state==State.CONSEQUENCE:relation=Relation.CONSEQUENCE
            if state in (State.NEGATED,State.RESOLVED):relation=Relation.HISTORICAL
            if state==State.ACTIVE and relation not in (Relation.ROOT,Relation.INDEPENDENT):relation=Relation.INDEPENDENT if root else Relation.ROOT
            parent=root if relation==Relation.CONSEQUENCE else None
            i=Issue(f"i{j}",a,b,t[a:b],dept,state,relation,entity,fault,parent,min(sc,dc) if state==State.ACTIVE else sc,("v53_selected_components",))
            issues.append(i)
            if root is None and state==State.ACTIVE:root=i.id
        g=Graph(t,tuple(issues),"v53")
        return g,route(g,min_confidence=self.conf)
    def predict(self,texts):return [as_prediction(self.graph(t)[1]) for t in texts]
def route_eval(m,rows,spans=None):
    ps=[];lat=[]
    for j,r in enumerate(rows):
        start=time.perf_counter();p=as_prediction(m.graph(r["text"],spans[j])[1]) if spans is not None else m.predict([r["text"]])[0]
        lat.append((time.perf_counter()-start)*1000);ps.append(p)
    return {"metrics":finish(score(rows,ps)),"p95_ms":float(np.percentile(lat,95))}
def brief(r):return {k:v["accuracy_pct"] for k,v in r["metrics"].items() if k=="all" or k.startswith("bucket:")}
def main(data,prior,ev,v48p,v49p,v50p,out):
    out.mkdir(parents=True,exist_ok=True);checkpoint=ev/"cycle-4.joblib";frozen_hash=sha(checkpoint)
    base=joblib.load(checkpoint);baseline=baseline_model(v48p,v49p,v50p)
    train=list(read(data/"train.jsonl"));cal=strat(list(read(prior/"cal.jsonl")),100,5303)
    # 8k initial docs; 8k distinct corrective pool. Component-specific mining
    # does not consult calibration labels or locked test.
    initial=strat(train,800,5304);used={r["id"] for r in initial};pool=[r for r in train if r["id"] not in used]
    assert len(initial)==8000 and len(pool)==8000
    a=train_records(initial);b=train_records(pool);rng=random.Random(53)
    bio=BIO();bio.fit(a)
    oldseg={k:segs(base,bio,cal,k) for k in ("v51","v52")};sm={k:seg_metric(cal,s) for k,s in oldseg.items()}
    first=seg_metric(cal,segs(base,bio,cal,"bio"));best_bio=copy.deepcopy(bio)
    wrong=[];right=[]
    for r,g in b:
        s=bio.spans(r["text"]);truth=[(i.start,i.end) for i in g.issues]
        (wrong if s!=truth else right).append((r,g))
    rng.shuffle(wrong);rng.shuffle(right)
    n=min(3000,len(wrong));cor=wrong[:n]+right[:4000-n]
    if len(cor)<4000:cor+=wrong[n:n+4000-len(cor)]
    rng.shuffle(cor);bio.fit(cor);second=seg_metric(cal,segs(base,bio,cal,"bio"))
    if seg_obj(second)<seg_obj(first):bio=best_bio;chosen_seg=first;seg_round=1
    else:chosen_seg=second;seg_round=2
    mode="bio" if seg_obj(chosen_seg)>seg_obj(sm["v52"]) and all(chosen_seg[k]>=sm["v52"][k] for k in ("span_f1_pct","boundary_f1_pct")) else "v52"
    seg_report={"baseline":sm,"initial":first,"corrective":second,"chosen_round":seg_round,"selected":mode,"targeted_training_documents":n,"corrective_documents":len(cor)}
    print("V53_SEGMENT",json.dumps(seg_report),flush=True)
    heads=Heads(a+b);selected=[];head_report={}
    for k in HEADS:
        data1=items(a,k);rng.shuffle(data1);heads.fit(k,data1)
        old=head_eval(base,heads,k,cal,"old");m1=head_eval(base,heads,k,cal,"new");saved=copy.deepcopy(heads.m[k])
        selected_items,stats=focus_items(heads,k,b,12000,rng);heads.fit(k,selected_items);m2=head_eval(base,heads,k,cal,"new")
        if head_obj(m2)<head_obj(m1):heads.m[k]=saved;m=m1;roundno=1
        else:m=m2;roundno=2
        accept=acceptable(old,m,k)
        if accept:selected.append(k)
        head_report[k]={"frozen":old,"initial":m1,"corrective":m2,"selected_round":roundno,"accepted_on_calibration":accept,"initial_spans":len(data1),"hard_mining":stats}
        print("V53_HEAD",k,json.dumps({**head_report[k],"frozen":{x:y for x,y in old.items() if x!="classes"},"initial":{x:y for x,y in m1.items() if x!="classes"},"corrective":{x:y for x,y in m2.items() if x!="classes"}}),flush=True)
    # Evaluate routing configurations on calibration only. Use fixed selected
    # heads; compare thresholds and a V52 segmenter variant as rollback option.
    configs=[];best=None
    for smode in sorted({mode,"v52"}):
        sp=segs(base,bio,cal,smode)
        for confidence in (.40,.55,.70):
            integ=Integrated(base,bio,heads,selected,smode,confidence);r=route_eval(integ,cal,sp)
            m=r["metrics"]["all"];objective=m["accuracy_pct"]+.2*m["review_recall_pct"]+.15*m["auto_precision_pct"]
            if m["review_recall_pct"]<90:objective-=20
            cfg={"segmenter":smode,"confidence":confidence,"heads":selected}
            configs.append({"config":cfg,"calibration":r});print("V53_CONFIG",json.dumps({"config":cfg,"metrics":m}),flush=True)
            if best is None or objective>best[0]:best=(objective,cfg)
    cfg=best[1];m=Integrated(base,bio,heads,selected,cfg["segmenter"],cfg["confidence"])
    print("V53_SELECTED",json.dumps(cfg),flush=True)
    # Final file is read only after all choices are fixed.
    test=list(read(data/"test.jsonl"));assert len(test)==6000
    segfinal={k:seg_metric(test,segs(base,bio,test,k)) for k in ("v51","v52","bio")}
    oracle={k:{"frozen":head_eval(base,heads,k,test,"old"),"candidate":head_eval(base,heads,k,test,"new")} for k in HEADS}
    print("V53_FINAL_SEGMENT",json.dumps(segfinal),flush=True)
    print("V53_FINAL_HEADS",json.dumps(oracle),flush=True)
    v50=evaluate(baseline,test);v51=route_eval(base,test);v53=route_eval(m,test)
    # V52 route comparator uses the original unchanged decoder logic.
    from diagnose_components import routing
    v52={"metrics":routing(base,test,segs(base,bio,test,"v52"),"v52")}
    for name,res in (("v50",v50),("v51",v51),("v52",v52),("v53",v53)):
        print("V53_FINAL",name,json.dumps({k:v for k,v in res["metrics"].items() if k=="all" or k.startswith("bucket:") or k.startswith("single:")}),flush=True)
        if "p95_ms" in res:print("V53_RUNTIME",name,res["p95_ms"],flush=True)
    from contracts import digest
    from adaptive_train import report_for
    h=sha(data/"test.jsonl");lh=digest([(r["id"],r["expected"],r["review"]) for r in test])
    gate=compare(report_for(v50,h,lh,"locked_test"),report_for(v53,h,lh,"locked_test"))
    ck=out/"components.joblib";joblib.dump({"bio":bio,"heads":heads,"selected":cfg,"frozen_checkpoint_sha256":frozen_hash},ck,compress=3)
    assert sha(checkpoint)==frozen_hash
    report={"initial_training_documents":8000,"corrective_pool_documents":8000,"segmentation":seg_report,"head_calibration":head_report,"configurations":configs,"selected":cfg,"final_segmentation":segfinal,"final_oracle":oracle,"final":{"v50":v50,"v51":v51,"v52":v52,"v53":v53},"guardian":gate,"candidate_status":"offline_only" if gate["passed"] else "rejected","human_verified":0,"limitations":["Synthetic corpus, not independent human validation. Held-out asset/fault pairs use inherited taxonomy. Prior duplicate checks against V51 only.","Component-level mining uses annotated spans and document errors from disjoint training pools. Calibration selects/rolls back each head.","V52 test latency not measured. V51/V53 full per-text routing latency measured; V50 uses the existing benchmark method.","No deployment."]}
    (out/"report.json").write_text(json.dumps(report,ensure_ascii=False,indent=2));print("V53_GUARDIAN",json.dumps(gate),flush=True)
if __name__=="__main__":
    p=argparse.ArgumentParser()
    for k in ("data","prior","ev","v48p","v49p","v50p","out"):p.add_argument("--"+k,type=Path,required=True)
    a=p.parse_args();main(a.data,a.prior,a.ev,a.v48p,a.v49p,a.v50p,a.out)
