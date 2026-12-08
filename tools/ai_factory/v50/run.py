"""V50: preserve V48, learn fresh evidence/review arbitration, gate regressions.
No production export. Final labels never participate in training or selection."""
import argparse,importlib.util,sys,json,itertools,time,hashlib,re
from pathlib import Path
from collections import Counter,defaultdict
import numpy as np
import joblib
import torch
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler
from sklearn.pipeline import make_pipeline
BASE=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location("v49_training",BASE/"v49"/"run.py")
v49=importlib.util.module_from_spec(spec);sys.modules[spec.name]=v49;spec.loader.exec_module(v49)
v48=v49.v48
BalancedCandidate=v48.BalancedCandidate
Candidate=v48.Candidate
from router import DEPTS,norm,evidence,FAULT
from evaluate import score,finish
# General scope cues; no complete benchmark sentences.
DENIAL=re.compile(r"\b(?:tardeed|tasleem\s+nahi|ilzam\s+(?:durust|sach)\s+nahi|(?:dawa|claim|khabar|ilzam)\s+(?:ghalat|jhoot|afwah)|(?:khabar|baat)\s+.*?\bafwah\b|shikayat\s+(?:qatai|hargiz)?\s*nahi\s+ke|waqia\s+hua\s+hi\s+nahi|aisa\s+(?:koi\s+)?(?:waqia\s+)?(?:hua|mila)\s+(?:hi\s+)?nahi|is\s+ilzam\s+ko.*?\brad\b)\b",re.I)
PAST=re.compile(r"\b(?:guzri\s+hui|guzishta|purani|purana|pichli|pichle|pichlay|pehli|pehle|last)\s+(?:\w+\s+){0,3}(?:report|ticket|shikayat|waqia|fault|issue|masla|mamla|visit)\b",re.I)
FIXED=re.compile(r"\b(?:repair|marammat|completion|kaam)\s+(?:mukammal|complete|ho\s+chuk\w*|confirm|nipat\w*)|ab\s+(?:uski|iski|uska|is\s+par|woh|us\s+par)?\s*(?:\w+\s+){0,3}(?:theek\s+chal|masla\s+khatam|hal\s+hai|ticket\s+band|fault\s+nahi|naya\s+ticket\s+mat|kaam\s+nipat)\b",re.I)
CONTRADICTION=re.compile(r"\b(?:mutazad|mukhtalif|bilkul\s+ulat|bilkul\s+alag)\b.*?\b(?:tasdeeq|yaqini|sach|maloom|pata)\b|\b(?:dono|kisi)\s+(?:bayan|daw\w*|report\w*|khabar\w*)\s+ki\s+tasdeeq\s+(?:nahi|abhi\s+baqi)|\b(?:kaunsi\s+khabar|kis\s+ki\s+baat|asal\s+fault)\s+(?:\w+\s+){0,3}(?:maloom\s+nahi|pata\s+nahi|pata\s+nahin)\b",re.I)
INDEPENDENT=re.compile(r"\b(?:alag|alaihda|mustaqil|independent|unrelated|juda|doosr\w*)\s+(?:\w+\s+){0,2}(?:issue|fault|problem|shikayat|service|kaam|ticket|waqia|mamla)\b",re.I)
# Use explicit context markers as features, not unconditional override on full complaint.
def ctx(t):
    t=norm(t)
    return [float(bool(r.search(t))) for r in (DENIAL,PAST,FIXED,CONTRADICTION,INDEPENDENT)]
def rows(path,n=300):
    with path.open(encoding="utf-8") as f:
        while True:
            batch=list(itertools.islice(f,n))
            if not batch:break
            yield [json.loads(x) for x in batch]
def masks(pred):
    return np.array([[float(d in p["departments"]) for d in DEPTS]+[float(d in p.get("candidates",[])) for d in DEPTS]+[float(p["review"]),float(len(p.get("candidates",[]))),float(len(p["departments"]))] for p in pred])
def pack(old,new,neural,texts):
    # Preserve full candidate sets before the two-department cap.
    return np.concatenate([masks(old),masks(new),neural[0],neural[1],np.array([ctx(t) for t in texts])],axis=1)
class Hybrid:
    def __init__(self,base,fresh,neural,arbitrator,policy):
        self.base=base;self.fresh=fresh;self.neural=neural;self.arbitrator=arbitrator;self.policy=policy
    def features(self,texts):
        a=self.base.predict(texts);b=self.fresh.predict(texts);n=self.neural.features(texts)
        x=pack(a,b,n,texts)
        p=self.arbitrator.predict_proba(x)[:,list(self.arbitrator.classes_).index(1)]
        return a,b,p,n
    def decide(self,feat,policy=None):
        a,b,p,n=feat;cfg=policy or self.policy;out=[]
        for i,(old,new,risk) in enumerate(zip(a,b,p)):
            # Independently calibrated review veto, not neural department replacement.
            od=set(old["departments"]);nd=set(new["departments"]);oc=set(old.get("candidates",[]));nc=set(new.get("candidates",[]))
            token=n[0][i];route=n[1][i];neural_count=int(np.sum((token>=cfg["token"]) & (route[:6]>=.45)))
            agree=not old["review"] and not new["review"] and od==nd
            review=bool(old["review"]);chosen=od;reason=old.get("reason")
            if cfg["fresh_mode"]=="rescue" and old["review"] and not new["review"] and risk<cfg["rescue"] and len(nd)<=2 and (not oc or oc==nd):
                review=False;chosen=nd;reason=None
            elif cfg["fresh_mode"]=="prefer" and not new["review"] and risk<cfg["rescue"] and len(nd)<=2 and (old["review"] or od.issubset(nd)):
                review=False;chosen=nd;reason=None
            if len(oc)>2 or len(nc)>2 or len(chosen)>2:
                review=True;reason="OVER_TWO_EVIDENCE"
            elif risk>=cfg["risk"] and (not agree or risk>=cfg["agree_risk"]):
                review=True;reason="CALIBRATED_REVIEW_RISK"
            elif cfg["neural"] and neural_count>=3 and route[6]>=cfg["neural_review"] and (not agree or risk>=cfg["rescue"]):
                review=True;reason="NEURAL_MULTI_FAULT_REVIEW"
            if not chosen:review=True;reason=reason or "NO_VERIFIED_ACTIVE_ISSUE"
            out.append({"departments":[] if review else sorted(chosen),"review":review,"candidates":sorted(oc|nc),"reason":reason})
        return out
    def predict(self,texts):return self.decide(self.features(texts))
def evaluate(model,path,dest=None):
    return v49.evaluate(model,path,dest)
def select(hybrid,calpath,oldpath):
    # Both datasets are fixed before selection; prior validation is not a blind test.
    def prep(path):
        rr=[];aa=[];bb=[];pp=[];tt=[];nn=[]
        for chunk in rows(path):
            a,b,p,n=hybrid.features([r["text"] for r in chunk]);rr.extend(chunk);aa.extend(a);bb.extend(b);pp.append(p);tt.append(n[0]);nn.append(n[1])
        return rr,(aa,bb,np.concatenate(pp),(np.concatenate(tt),np.concatenate(nn)))
    cal,cf=prep(calpath);prior,pf=prep(oldpath)
    base_cal=finish(score(cal,cf[0]));base_prior=finish(score(prior,pf[0]))
    best=None;safe_count=0;all_count=0
    for mode,risk,rescue,neural,token in itertools.product(["none","rescue","prefer"],[.70,.85,.95],[.10,.25],[False,True],[.60]):
        cfg={"fresh_mode":mode,"risk":risk,"rescue":rescue,"neural":neural,"token":token,"neural_review":.70,"agree_risk":.98}
        cm=finish(score(cal,hybrid.decide(cf,cfg)));pm=finish(score(prior,hybrid.decide(pf,cfg)));all_count+=1
        # Reject any >2pp bucket regression on both selection datasets; preserve
        # high precision and prior performance, not merely aggregate accuracy.
        def protected(m,base):
            keys=[k for k in base if k.startswith("bucket:") or k.startswith("single:")]
            return all(m[k]["accuracy_pct"]>=base[k]["accuracy_pct"]-2 for k in keys) and m["all"]["auto_precision_pct"]>=base["all"]["auto_precision_pct"]-1 and m["all"]["over_two"]==0
        if not(protected(cm,base_cal) and protected(pm,base_prior)):continue
        safe_count+=1
        value=cm["all"]["accuracy_pct"]+.25*cm["all"]["review_recall_pct"]+.20*cm["all"]["auto_precision_pct"]+.35*pm["all"]["accuracy_pct"]
        if best is None or value>best[0]:best=(value,cfg,cm,pm)
    baseline_value=base_cal["all"]["accuracy_pct"]+.25*base_cal["all"]["review_recall_pct"]+.20*base_cal["all"]["auto_precision_pct"]+.35*base_prior["all"]["accuracy_pct"]
    if best is None or best[0]<=baseline_value:chosen="baseline";cfg=None;cm=base_cal;pm=base_prior
    else:chosen="hybrid";_,cfg,cm,pm=best
    result={"selection":chosen,"config":cfg,"candidates":all_count,"passed_nonregression":safe_count,"baseline_objective":baseline_value,"selected_objective":best[0] if chosen=="hybrid" else baseline_value,"calibration":cm,"prior_validation":pm,"baseline_calibration":base_cal,"baseline_prior_validation":base_prior}
    print("V50_SELECTION",json.dumps({"selection":chosen,"config":cfg,"candidates":all_count,"passed_nonregression":safe_count,"cal_accuracy":cm["all"]["accuracy_pct"],"baseline_cal_accuracy":base_cal["all"]["accuracy_pct"],"prior_accuracy":pm["all"]["accuracy_pct"],"baseline_prior_accuracy":base_prior["all"]["accuracy_pct"]}),flush=True)
    return result
def main(data,v48path,v49path,olddata,out):
    torch.set_num_threads(4);out.mkdir(parents=True,exist_ok=True)
    base=joblib.load(v48path/"mixed-60000.joblib")
    saved=torch.load(v49path/"checkpoint-150000.pt",map_location="cpu",weights_only=True);net=v49.ContextNet();net.load_state_dict(saved["weights"]);neural=v49.NeuralRouter(net,saved["policy"])
    fresh=BalancedCandidate(base.parent.artifact,base.parent.config)
    # Train fresh heads on first 40k; train arbitration on separate fresh 20k.
    # All batches contain all ten categories. No old training replay.
    n=0;start=time.perf_counter();xs=[];ys=[]
    for rr in rows(data/"train.jsonl",1000):
        c=Counter(r["bucket"] for r in rr);assert len(c)==10 and len(set(c.values()))==1
        if n<40000:fresh.train(rr)
        else:
            texts=[q["text"] for q in rr];a=base.predict(texts);b=fresh.predict(texts);nf=neural.features(texts);xs.append(pack(a,b,nf,texts));ys.extend(int(q["review"]) for q in rr)
        n+=len(rr)
        if n%10000==0:print("V50_PROGRESS",json.dumps({"rows":n,"fresh_head_training":fresh.trained,"arbitrator_rows":len(ys)}),flush=True)
    assert n==60000 and fresh.trained==40000 and len(ys)==20000
    arb=make_pipeline(StandardScaler(),LogisticRegression(C=.5,max_iter=500,random_state=50,class_weight="balanced"));arb.fit(np.concatenate(xs),ys)
    model=Hybrid(base,fresh,neural,arb,{})
    # V48 calibration was used for V48 checkpoint selection; it is explicitly diagnostic.
    sel=select(model,data/"cal.jsonl",olddata/"cal.jsonl")
    (out/"selection.json").write_text(json.dumps(sel,indent=2))
    if sel["config"]:model.policy=sel["config"]
    else:model.policy={"fresh_mode":"none","risk":1.1,"rescue":0.,"neural":False,"token":.6,"neural_review":.7,"agree_risk":1.1}
    # If no safe calibration candidate exists, retain unchanged baseline.
    selected=model if sel["selection"]=="hybrid" else base
    joblib.dump({"fresh":fresh,"arbitrator":arb,"selection":sel},out/"v50-components.joblib",compress=3)
    report={"selection":sel,"final":{},"prior_diagnostic":{},"human_written_validation":0,"limitations":["Synthetic compositional taxonomy, no independent native-speaker labels.","Neural review head only assists gating; no neural department replacement.","Fresh 40k head training and 20k arbitration training. Older calibration used for regression protection, never training.","Research runtime, no production integration."]}
    for name,m in [("v48",base),("v50",selected)]:
        r=evaluate(m,data/"test.jsonl",out/f"{name}_final_predictions.jsonl");report["final"][name]=r;print("V50_FINAL",name,json.dumps(v49.concise(r)),flush=True);print("V50_RUNTIME",name,json.dumps(r["runtime"]),flush=True)
        r=evaluate(m,olddata/"test.jsonl");report["prior_diagnostic"][name]=r;print("V50_PRIOR",name,json.dumps(v49.concise(r)),flush=True)
    authored=BASE/"v46"/"authored_holdout.jsonl";report["authored"]=evaluate(selected,authored);print("V50_AUTHORED",json.dumps(v49.concise(report["authored"])),flush=True)
    m=report["final"]["v50"]["metrics"];b=report["final"]["v48"]["metrics"];p=report["prior_diagnostic"]["v50"]["metrics"];bp=report["prior_diagnostic"]["v48"]["metrics"]
    def regression(x,y):return {k:round(x[k]["accuracy_pct"]-y[k]["accuracy_pct"],4) for k in y if k.startswith("bucket:") or k.startswith("single:")}
    reg=regression(m,b);priorreg=regression(p,bp)
    gates={"single_99":m["bucket:single"]["accuracy_pct"]>=99,"dual_95":m["bucket:dual"]["accuracy_pct"]>=95,"causal_95":m["bucket:causal"]["accuracy_pct"]>=95,"negated_95":m["bucket:negated"]["accuracy_pct"]>=95,"resolved_95":m["bucket:resolved"]["accuracy_pct"]>=95,"review_98":m["all"]["review_recall_pct"]>=98,"precision_98":m["all"]["auto_precision_pct"]>=98,"no_over_two":m["all"]["over_two"]==0,"nonregression":min(list(reg.values())+list(priorreg.values()))>=-2 and m["all"]["auto_precision_pct"]>=b["all"]["auto_precision_pct"]-1,"p95_15ms":report["final"]["v50"]["runtime"]["p95_ms"]<=15,"independent_human_validation":False}
    report["gates"]=gates;report["final_regression"]=reg;report["prior_regression"]=priorreg
    (out/"report.json").write_text(json.dumps(report,indent=2,ensure_ascii=False));print("V50_GATES",json.dumps(gates),flush=True);print("V50_REGRESSION",json.dumps({"final":reg,"prior":priorreg}),flush=True)
if __name__=="__main__":
    p=argparse.ArgumentParser()
    for a in ("data","v48path","v49path","olddata","out"):p.add_argument("--"+a,type=Path,required=True)
    a=p.parse_args();main(a.data,a.v48path,a.v49path,a.olddata,a.out)
