"""Balanced V48 research classifier: mixed batches and scope-aware evidence, never production."""
import argparse,hashlib,importlib.util,itertools,json,re,sys,time
from pathlib import Path
from collections import Counter,defaultdict
import numpy as np
import joblib
# Load V47 under a separate module name (its dependency 'train' is V44).
BASE=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location("v47_training",BASE/"v47"/"train.py")
old=importlib.util.module_from_spec(spec);sys.modules[spec.name]=old;spec.loader.exec_module(old)
Candidate=old.Candidate # archived V47 __main__.Candidate deserialization
from router import Router,DEPTS,evidence,norm,FAULT,RESOLVED,DENIAL,CONSEQUENCE,CONFLICT,OUT_OF_SCOPE
from evaluate import score,finish
from dataclasses import dataclass
# Markers recognize discourse categories, not full generated complaint text.
IND=r"(?:aur\s+(?:aik|ek|yeh?|haan)?\s*(?:alag|doosr\w*|independent|unrelated)|(?:ek|aik)\s+(?:aur|alag)\s+(?:mustaqil|alag|unrelated|independent|fault|masla|shikayat|zimmedari|cheez)|doosr\w*\s+(?:alag|independent|unrelated|fault|masla|kaam|shikayat|taraf)|is(?:ke|\s+ke)?\s+(?:ilawa|se\s+alag|se\s+hat\s+ke|saath\s+unrelated|baat\s+ko\s+chhor)|saath\s+hi\s+doosr\w*|alaihda|baqi\s+ek\s+naya|waqai\s+ek\s+doosra|plus\s+doosr\w*|yeh?\s+alag\s+report)"
CAUSE=r"(?:isi\s+(?:ki\s+)?(?:waj[ah]+|sabab|fault|kharabi|masl[ae]|supply)|is(?:ki|ka|ke|\s+ki|\s+ke|\s+ka)?\s+(?:asal\s+)?(?:fault\s+(?:ki\s+)?(?:waj[ah]+|asar|nateeja)|kharabi\s+(?:ke\s+)?(?:sabab|asar)|seedha\s+nateeja|nateeja|waj[ah]+|sabab|asar)|usi\s+(?:ki\s+)?(?:waj[ah]+|kharabi|fault)|us\s+fault\s+ke\s+nateej|yeh?\s+(?:sab\s+)?(?:isi|usi)\s+(?:asal\s+)?(?:masl[ae]|kharabi|fault)|yeh?\s+pareshani\s+usi\s+ke\s+sabab)"
NEG=r"(?:yeh?\s+(?:khabar|ilzam|claim|dawa|baat|kehnaa?|ghalat\s+fehmi)\s+(?:afwah|ghalat|durust\s+nahi|sach\s+nahi|main\s+report\s+nahi|door\s+karo)|is\s+(?:ilzam|dawe|daw[ae]|baat)\s+(?:ki\s+tasdeeq\s+nahi|ko\s+ghalat|ko\s+rad)|main\s+(?:ne\s+check\s+ki[ay]a\s+aisa\s+nahi|is\s+baat\s+ko\s+rad|is\s+fault\s+ko\s+report\s+nahi)|meri\s+(?:taraf\s+se\s+is\s+baat\s+ki\s+tasdeeq\s+nahi|shikayat\s+(?:hargiz\s+)?yeh?\s+nahi)|aisa\s+koi\s+fault\s+nahi\s+ke|logon\s+ki\s+yeh?\s+baat\s+sirf\s+afwah)"
HIST=r"(?:(?:pehle|pehli|pichlay|pichle|purana|purani|purane|guzray|guzri|guzishta|last)\s+(?:waqai\s+)?(?:ka\s+)?(?:dino\s+mein\s+)?(?:waqt\s+ka\s+)?(?:report|ticket|shikayat|mamla|masla|fault|issue|ka\s+mamla)|yeh?\s+(?:guzri\s+hui\s+report|purana\s+fault|purani\s+baat|purana\s+mamla))"
FIX=r"(?:\b(?:ab|magar\s+ab|lekin\s+ab)\s+(?:woh?|us\s+(?:fault|kaam|mamlay)|is\s+(?:fault|kaam)|yeh?)?\s*(?:par\s+)?(?:repair\s+(?:ho|mukammal)|resolve(?:d)?|theek\s+ho|sahi\s+hai|koi\s+(?:active\s+)?(?:fault|issue|shikayat|naya\s+kaam)\s+nahi|sab\s+normal|kaam\s+(?:nipat|mukammal|ki\s+completion)|fault\s+khatam|shikayat\s+khatam|purana\s+fault\s+dobara\s+report\s+nahi)|\b(?:masla|issue|fault|complaint|shikayat)\s+(?:ab\s+)?(?:khatam|resolve|close|hal\s+ho)|\b(?:repair|completion)\s+ho\s+(?:gai|gayi|chuki|chuka))"
RESTART=r"(?:asal\s+(?:current\s+)?(?:complaint|masla|fault)|ab\s+(?:naya|asal|current)\s+(?:masla|fault|complaint)|lekin\s+(?:ab\s+)?asal\s+(?:masla|fault))"
UNCERT=r"\b(?:dono\s+(?:dawon|baaton|reports|baatein)\s+ki?\s*tasdeeq\s+nahi|kisi\s+ki\s+tasdeeq\s+(?:ab\s+tak\s+)?nahi|asal\s+(?:fault|kharabi)\s+(?:kya\s+hai\s+)?maloom\s+nahi|kis\s+service\s+ka\s+masla\s+hai\s+confirm\s+nahi|fault\s+kya\s+hai\s+iski\s+abhi\s+tasdeeq\s+nahi)\b"
EXTRA_FAULT=re.compile(r"\b(?:dheela|dheeli|pighal\w*|atak\w*|gaib|ghayab|dhans\w*|tedha|tedhi|ruk\w*|zang|beh\w*|baith\w*|jhar\w*|chhor\w*|chhod\w*|gum|gira\w*|jagah\s+se\s+nikal|adjust\s+nahi|arrears|error|display\s+kaala|permission\s+ke\s+baghair|ijazat\s+ke\s+baghair|approved\s+plan\s+ke\s+baghair)\b",re.I)
CONTEXT_OUT=re.compile(r"\b(?:private\s+(?:dukan|tailor|tuition|workshop)|driving\s+licen[cs]e|passport\s+office|insurance\s+(?:claim|premium)|bank\s+account|mobile\s+company|school\s+(?:admission|fee)|courier\s+parcel)\b",re.I)
CUE=re.compile(r"\b(?="+IND+"|"+CAUSE+"|"+NEG+"|"+HIST+"|"+RESTART+r")",re.I)
WEAK=re.compile(r"\s+(?:aur|or|and|plus|lekin|magar|jabke|but)\s+",re.I)
NEG_RX=re.compile(r"\b"+NEG,re.I);HIST_RX=re.compile(r"\b"+HIST,re.I);FIX_RX=re.compile(FIX,re.I)
CAUSE_RX=re.compile(r"\b"+CAUSE,re.I);IND_RX=re.compile(r"\b"+IND,re.I)
@dataclass
class Part:
    text:str
    anchors:dict
    strong:dict
    fault:bool
    rule:str
def hasfault(t):return bool(FAULT.search(t) or EXTRA_FAULT.search(t))
def makepart(t):
    a,s=evidence(t)
    # Structural defects without the word 'building' still need structural evidence.
    if re.search(r"\b(?:manzil|floor|mezzanine|cantilever|column|pillar|slab|beam|bunyad|foundation)\b",t) and re.search(r"\b(?:approved|naqsh\w*|structural|load\s+bearing|tameer|building|im[a]?rat|crack|daraar)\b",t):
        a["sbca"]=max(a["sbca"],1);s["sbca"]=max(s["sbca"],1)
    if re.search(r"\b(?:meter|metar|mitar)\b",t) and re.search(r"\b(?:terminal|incoming|electric|bijli|current|voltage|live\s+cable)\b",t) and not a["ssgc"] and not a["kwsc"]:
        a["kelectric"]=max(a["kelectric"],1);s["kelectric"]=max(s["kelectric"],1)
    if re.search(r"\b(?:road|sarak|sadak|sark)\b",t) and re.search(r"\b(?:dhans\w*|baith\w*|khadd\w*|gaddh\w*|carpeting|bitumen|bajri|concrete\s+patti)\b",t):
        a["kmc"]=max(a["kmc"],1);s["kmc"]=max(s["kmc"],1)
    if CAUSE_RX.match(t) or CONSEQUENCE.match(t):rule="consequence"
    elif NEG_RX.search(t) or DENIAL.search(t):rule="negated"
    elif FIX_RX.search(t) or RESOLVED.search(t):rule="resolved"
    elif HIST_RX.search(t):rule="historical"
    elif OUT_OF_SCOPE.search(t) or CONTEXT_OUT.search(t):rule="out_of_scope"
    else:rule="unknown"
    return Part(t,a,s,hasfault(t),rule)
def segment(text):
    # Normalize without deleting delimiters; comma before repair phrase stays in the same clause.
    t=norm(text.replace("\n","; "))
    t=t.replace(" / ","; ").replace(" - ","; ")
    raw=[]
    for p in re.split(r"[.!?;]+|//+",t):
        for s in CUE.split(p):
            s=s.strip(" ,:-")
            if s:raw.append(s)
    result=[]
    for t in raw:
        p=makepart(t)
        if p.rule not in ("negated","resolved","historical","consequence"):
            # Split weak conjunctions only when the two sides have disjoint department
            # evidence and independently describe faults; never split a single utility fault.
            parts=WEAK.split(t);acc=parts[0]
            for right in parts[1:]:
                a=makepart(acc);b=makepart(right)
                left={d for d in DEPTS if a.anchors[d]};r={d for d in DEPTS if b.anchors[d]}
                if left and r and left.isdisjoint(r) and a.fault and b.fault:result.append(a);acc=right
                else:acc+=" aur "+right
            result.append(makepart(acc))
        else:result.append(p)
    return result
class BalancedCandidate(Candidate):
    def __init__(self,parent,config):
        super().__init__(parent,config)
        self.policy={"state_suppress":.72,"active_min":.62,"domain_min":.52,"review_min":.93,"margin":.12}
    def prepare48(self,texts):
        csets=[segment(t) for t in texts];flat=[p for cs in csets for p in cs]
        if flat:
            X=self.vect.transform([p.text for p in flat]);dp=self.domain.predict_proba(X);sp=self.state.predict_proba(X);rp=self.relation.predict_proba(X)
        else:dp=np.empty((0,6));sp=np.empty((0,7));rp=np.empty((0,6))
        rv=self.review.predict_proba(self.vect.transform(texts))[:,list(self.review.classes_).index(1)]
        it=iter(zip(dp,sp,rp));return [(t,[(c,*next(it)) for c in cs],float(q)) for t,cs,q in zip(texts,csets,rv)]
    def decide48(self,item,policy=None):
        cfg=policy or self.policy;text,parts,reviewprob=item
        di={d:i for i,d in enumerate(self.domain.classes_)};si={d:i for i,d in enumerate(self.state.classes_)};ri={d:i for i,d in enumerate(self.relation.classes_)}
        active=set();possible=set();outscope=False;uncertain=False;events=[]
        for c,dp,sp,rp in parts:
            state=str(self.state.classes_[int(np.argmax(sp))]);sc=float(np.max(sp))
            relation=str(self.relation.classes_[int(np.argmax(rp))]);rc=float(np.max(rp))
            if c.rule in ("negated","resolved","consequence"):events.append((c.rule,c.text));continue
            if c.rule=="historical":
                # Historical mention without a confirmed current fault is ambiguous.
                uncertain=True;events.append(("historical_unconfirmed",c.text));continue
            if c.rule=="out_of_scope":outscope=True;continue
            if state in ("negated","resolved","consequence") and sc>=cfg["state_suppress"]:
                events.append((state,c.text));continue
            if relation in ("historical","consequence") and rc>=.86 and sp[si["active"]]<.55:
                events.append((relation,c.text));continue
            if state=="out_of_scope" and sc>=.85:outscope=True;continue
            if state=="uncertain" and sc>=.78:uncertain=True;continue
            ds=[d for d in DEPTS if c.anchors[d]]
            activep=float(sp[si["active"]])
            if not c.fault and activep<cfg["active_min"]:continue
            if not ds:
                top=str(self.domain.classes_[int(np.argmax(dp))]);p=float(np.max(dp))
                if p>=.93 and activep>=.91 and (c.fault or relation=="independent"):
                    active.add(top);possible.add(top)
                continue
            scores={d:float(dp[di[d]])+.34*min(c.strong[d],2)+.15*min(c.anchors[d],2) for d in ds}
            ranked=sorted(ds,key=lambda d:scores[d],reverse=True);top=ranked[0]
            # A distinct clause with real entity + fault evidence contributes to the
            # conservative review set even when automatic routing confidence is lower.
            if c.fault and c.strong[top] and (len(ranked)==1 or scores[top]-scores[ranked[1]]>=cfg["margin"]):possible.add(top)
            if scores[top]>=cfg["domain_min"] and (c.fault or activep>=cfg["active_min"]):
                active.add(top);possible.add(top)
                if len(ranked)>1 and scores[top]-scores[ranked[1]]<cfg["margin"]:uncertain=True
        reason=None;full=norm(text)
        if len(active|possible)>2:reason="OVER_TWO_POTENTIAL_ACTIVE_DEPARTMENTS"
        elif CONFLICT.search(full) or re.search(UNCERT,full,re.I):reason="CONTRADICTORY_OR_UNCONFIRMED"
        elif outscope:reason="MIXED_OR_OUT_OF_SCOPE"
        elif not active:reason="NO_ACTIVE_ISSUE"
        elif uncertain and reviewprob>=.65:reason="UNRESOLVED_AMBIGUITY"
        elif reviewprob>=cfg["review_min"]:reason="LEARNED_REVIEW"
        return {"departments":[] if reason else sorted(active),"review":bool(reason),"candidates":sorted(active|possible),"reason":reason}
    def predict(self,texts):return [self.decide48(q) for q in self.prepare48(texts)]
def calibrate(model,rows):
    prepared=[]
    for i in range(0,len(rows),500):prepared.extend(model.prepare48([r["text"] for r in rows[i:i+500]]))
    best=None
    for suppress,active,domain,review in itertools.product([.65,.80],[.58,.75],[.48,.70],[.90,.97]):
        cfg={"state_suppress":suppress,"active_min":active,"domain_min":domain,"review_min":review,"margin":.12}
        pred=[model.decide48(q,cfg) for q in prepared]
        metrics=finish(score(rows,pred));m=metrics["all"]
        # Prioritize mixed-category decision accuracy, mandatory review and
        # accuracy on historical cases rather than one headline number.
        objective=m["accuracy_pct"]+.35*m["review_recall_pct"]+.25*m["auto_precision_pct"]+.15*metrics["bucket:negated"]["accuracy_pct"]+.15*metrics["bucket:resolved"]["accuracy_pct"]
        if best is None or objective>best[0]:best=(objective,cfg,metrics)
    return best
def concise(result):
    return {k:v for k,v in result["metrics"].items() if not k.startswith("style:")}
def main(data,v44,v46,v47data,v47result,out):
    out.mkdir(parents=True,exist_ok=True)
    artifact=joblib.load(v44/"candidate.joblib");cfg=json.loads((v46/"v46_config.json").read_text())["config"]
    model=BalancedCandidate(artifact,cfg)
    val=[r for chunk in old.iter_rows(data/"cal.jsonl") for r in chunk]
    history=[];best=None;start=time.perf_counter()
    for rows in old.iter_rows(data/"train.jsonl"):
        # Every 1,000-row batch must contain all ten complaint categories.
        c=Counter(r["bucket"] for r in rows);assert len(c)==10 and len(set(c.values()))==1
        model.train(rows)
        if model.trained in (20000,40000,60000):
            objective,policy,metrics=calibrate(model,val);model.policy=policy
            ck=out/f"mixed-{model.trained}.joblib";joblib.dump(model,ck,compress=3)
            entry={"training_rows":model.trained,"head_examples":dict(model.head_counts),"policy":policy,"calibration":metrics,"objective":objective,"seconds":round(time.perf_counter()-start,2),"checkpoint_sha256":hashlib.sha256(ck.read_bytes()).hexdigest()}
            history.append(entry);(out/"history.json").write_text(json.dumps(history,indent=2))
            print("V48_CHECKPOINT",json.dumps({"training_rows":model.trained,"policy":policy,"calibration":{k:v["accuracy_pct"] for k,v in metrics.items() if k=="all" or k.startswith("bucket:")},"review":metrics["all"]["review_recall_pct"],"precision":metrics["all"]["auto_precision_pct"],"objective":objective}),flush=True)
            if best is None or objective>best[0]:best=(objective,ck,model.trained)
    assert model.trained==60000
    # Pick only from calibration, before reading final test data.
    model=joblib.load(best[1]);print("V48_SELECTED",best[2],flush=True)
    v47=joblib.load(v47result/"stage6.joblib");v46model=old.Parent(Router(artifact,cfg))
    final=data/"test.jsonl";report={"selected_training_rows":best[2],"history":history,"final":{},"prior_diagnostics":{},"limitations":["New synthetic descriptions, not independently authored citizen data.","Mixed batches remove category-isolation mechanism but do not prove universal immunity to forgetting.","Previously inspected V47 diagnostics are read-only; not a blind benchmark.","Research Python artifact only, no production runtime integration."]}
    for name,m in [("v48",model),("v47",v47),("v46",v46model)]:
        result=old.evaluate(m,final,out/f"{name}_final_predictions.jsonl");report["final"][name]=result
        print("V48_FINAL",name,json.dumps(concise(result)),flush=True)
        print("V48_RUNTIME",name,json.dumps(result["runtime"]),flush=True)
    # Measure earlier capabilities on exactly the same previously frozen V47 stage evals.
    for j in range(1,7):
        p=v47data/f"stage{j}_eval.jsonl";r=old.evaluate(model,p)
        report["prior_diagnostics"][str(j)]=r["metrics"]["all"]
        print("V48_PRIOR",j,json.dumps(r["metrics"]["all"]),flush=True)
    authored=BASE/"v46"/"authored_holdout.jsonl";report["authored_regression"]=old.evaluate(model,authored)
    print("V48_AUTHORED",json.dumps(concise(report["authored_regression"])),flush=True)
    m=report["final"]["v48"]["metrics"];gates={"single_99":m["bucket:single"]["accuracy_pct"]>=99,"dual_95":m["bucket:dual"]["accuracy_pct"]>=95,"review_98":m["all"]["review_recall_pct"]>=98,"no_over_two":m["all"]["over_two"]==0}
    report["gates"]=gates;(out/"report.json").write_text(json.dumps(report,ensure_ascii=False,indent=2))
    print("V48_GATES",json.dumps(gates),flush=True)
if __name__=="__main__":
    p=argparse.ArgumentParser()
    for a in ("data","v44","v46","v47data","v47result","out"):p.add_argument("--"+a,type=Path,required=True)
    a=p.parse_args();main(a.data,a.v44,a.v46,a.v47data,a.v47result,a.out)
