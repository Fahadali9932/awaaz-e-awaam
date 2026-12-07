"""Incremental multi-head V47 classifier; entirely new training rows, no test-set fitting."""
import argparse,json,time,resource,sys,re,itertools,hashlib
from pathlib import Path
from collections import Counter,defaultdict
import numpy as np
import joblib
from sklearn.feature_extraction.text import HashingVectorizer
from sklearn.pipeline import FeatureUnion
from sklearn.linear_model import SGDClassifier
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"v46"))
from router import Router,clauses,norm,evidence,FAULT,DEPTS,CONFLICT,OUT_OF_SCOPE
from evaluate import score,finish
# Learn a boundary classifier from new positive/negative adjacent span pairs.
STATES=np.array(["active","context","consequence","negated","resolved","uncertain","out_of_scope"])
RELATIONS=np.array(["root","independent","consequence","historical","context","conflict"])
DOMAIN=np.array(DEPTS)
BOUNDARY=np.array([0,1])
REVIEW=np.array([0,1])
CHUNK=1000
def iter_rows(p,size=CHUNK):
    with p.open(encoding="utf-8") as f:
        while True:
            chunk=list(itertools.islice(f,size))
            if not chunk:break
            yield [json.loads(l) for l in chunk]
def make_vectorizer():
    return FeatureUnion([("word",HashingVectorizer(n_features=2**16,alternate_sign=False,ngram_range=(1,2),norm="l2",dtype=np.float32,token_pattern=r"(?u)\b\w+\b")),("char",HashingVectorizer(n_features=2**17,alternate_sign=False,analyzer="char_wb",ngram_range=(3,5),norm="l2",dtype=np.float32))])
def head():
    return SGDClassifier(loss="log_loss",alpha=0.00005,learning_rate="optimal",random_state=4701,average=False)
def weighted(labels):
    c=Counter(labels);return np.array([min(3.,max(.5,len(labels)/(len(c)*c[x]))) for x in labels],dtype=np.float32)
def boundary_text(left,right):
    return "LEFT "+left+" RIGHT "+right
class Candidate:
    def __init__(self,parent,parent_config):
        self.vect=make_vectorizer()
        self.domain=head();self.state=head();self.relation=head();self.review=head();self.boundary=head()
        self.parent=Router(parent,parent_config)
        self.trained=0;self.head_counts=Counter()
    def fit_head(self,model,txt,labels,classes,name):
        if not txt:return
        model.partial_fit(self.vect.transform(txt),np.array(labels),classes=classes,sample_weight=weighted(labels))
        self.head_counts[name]+=len(txt)
    def train(self,rows):
        spantext=[];state=[];relation=[];domtext=[];dom=[];bt=[];bl=[]
        for r in rows:
            for q in r["spans"]:
                text=q["text"];spantext.append(text);state.append(q["state"]);relation.append(q["relation"])
                if q["state"]=="active" and q["dept"]:
                    domtext.append(text);dom.append(q["dept"])
                # Contrast internal conjunctions (non-boundaries) with known span transitions.
                # Positive examples are true annotated transitions, negatives are inside one span.
                words=text.split()
                if len(words)>=8:
                    m=len(words)//2;bt.append(boundary_text(" ".join(words[max(0,m-6):m])," ".join(words[m:m+6])));bl.append(0)
            for a,b in zip(r["spans"],r["spans"][1:]):
                bt.append(boundary_text(" ".join(a["text"].split()[-6:])," ".join(b["text"].split()[:6])));bl.append(1)
        self.fit_head(self.domain,domtext,dom,DOMAIN,"department")
        self.fit_head(self.state,spantext,state,STATES,"state")
        self.fit_head(self.relation,spantext,relation,RELATIONS,"relation")
        self.fit_head(self.boundary,bt,bl,BOUNDARY,"boundary")
        self.fit_head(self.review,[r["text"] for r in rows],[int(r["review"]) for r in rows],REVIEW,"review")
        self.trained+=len(rows)
    def extract(self,text):
        # Generalize boundaries from V46 plus punctuation and discourse markers. Avoid
        # matching full training/eval templates or reading any ground-truth spans.
        # Preserve denial/history expressions within their local span.
        text=text.replace(" / ",". ").replace(" - ",". ")
        text=re.sub(r",\s*(?=(?:is\s+(?:se|sabab|ki\s+waj|fault)|us\s+(?:fault|ke)|isi\s+|usi\s+|yeh?\s+doosr|aur\s+yeh?\s+doosr|doosri\s+taraf|alaihda|baqi\s+ek|waqai\s+ek))",". ",text,flags=re.I)
        text=re.sub(r"(?<![.!?;])\s+(?=(?:waqai\s+ek\s+doosra|is\s+se\s+hat\s+ke|alaihda\s+se|baqi\s+ek\s+naya|doosri\s+taraf\s+alag|yeh?\s+aik\s+aur\s+unrelated|doosra\s+fault\s+bhi|yeh?\s+baat\s+apni\s+jagah|us\s+ke\s+saath\s+ek\s+aur|aur\s+ye\s+doosra\s+kaam))",". ",text,flags=re.I)
        cs=clauses(text)
        return cs
    def predict(self,texts):
        csets=[self.extract(t) for t in texts]
        flat=[c for cs in csets for c in cs]
        if flat:
            X=self.vect.transform([c.text for c in flat]);dp=self.domain.predict_proba(X);sp=self.state.predict_proba(X);rp=self.relation.predict_proba(X)
            # For long clauses containing a weak conjunction, learned boundary model can
            # propose an additional split, only when both halves show separate domain evidence.
            proposed=[]
            for idx,c in enumerate(flat):
                for m in re.finditer(r"\s+(?:aur|or|lekin|magar|jabke|but|and)\s+",c.text):
                    left=c.text[:m.start()];right=c.text[m.end():]
                    la,_=evidence(left);ra,_=evidence(right)
                    ld={d for d,v in la.items() if v};rd={d for d,v in ra.items() if v}
                    if ld and rd and ld.isdisjoint(rd) and FAULT.search(left) and FAULT.search(right):
                        proposed.append((idx,left,right,boundary_text(" ".join(left.split()[-6:])," ".join(right.split()[:6]))));break
            splits={}
            if proposed:
                bp=self.boundary.predict_proba(self.vect.transform([q[3] for q in proposed]))[:,list(self.boundary.classes_).index(1)]
                for q,p in zip(proposed,bp):
                    if p>=.65 and flat[q[0]].state=="active":splits[q[0]]=(q[1],q[2])
            if splits:
                csets2=[];i=0
                for cs in csets:
                    new=[]
                    for c in cs:
                        if i in splits:
                            a,b=splits[i];new.extend(clauses(a+". "+b))
                        else:new.append(c)
                        i+=1
                    csets2.append(new)
                csets=csets2;flat=[c for cs in csets for c in cs]
                X=self.vect.transform([c.text for c in flat]);dp=self.domain.predict_proba(X);sp=self.state.predict_proba(X);rp=self.relation.predict_proba(X)
        rv=self.review.predict_proba(self.vect.transform(texts))[:,list(self.review.classes_).index(1)]
        di={d:i for i,d in enumerate(self.domain.classes_)};si={d:i for i,d in enumerate(self.state.classes_)};ri={d:i for i,d in enumerate(self.relation.classes_)}
        idx=0;results=[]
        for text,cs,reviewprob in zip(texts,csets,rv):
            active=set();uncertain=False;outscope=False
            for c in cs:
                dpro,spro,rpro=dp[idx],sp[idx],rp[idx];idx+=1
                state=str(self.state.classes_[int(np.argmax(spro))]);sc=float(np.max(spro))
                relation=str(self.relation.classes_[int(np.argmax(rpro))]);rc=float(np.max(rpro))
                # Preserve explicit V46 contextual rules. Learned heads recover unfamiliar
                # state/relationship markers when strongly supported.
                if c.state in ("negated","resolved","consequence"):continue
                if c.state=="out_of_scope":outscope=True;continue
                if state in ("negated","resolved","consequence") and sc>=.85:continue
                if relation in ("consequence","historical") and rc>=.90 and state!="active":continue
                if state=="out_of_scope" and sc>=.92:outscope=True;continue
                if state=="uncertain" and sc>=.88:uncertain=True;continue
                if state=="context" and sc>=.93 and not c.fault:continue
                ds=[d for d in DEPTS if c.anchors[d]]
                # Combine learned department probability with V46 evidence; learned active
                # state recovers technical phrases without conventional fault verbs.
                if not c.fault and spro[si["active"]]<.74:continue
                if ds:
                    scores={d:float(dpro[di[d]])+.22*min(c.strong[d],2)+.12*min(c.anchors[d],2) for d in ds}
                    ordered=sorted(ds,key=lambda d:scores[d],reverse=True);top=ordered[0]
                    if scores[top]>=.52 or (c.fault and c.strong[top] and len(ds)==1):
                        active.add(top)
                        if len(ordered)>1 and scores[top]-scores[ordered[1]]<.13:uncertain=True
                else:
                    top=str(self.domain.classes_[int(np.argmax(dpro))]);p=float(np.max(dpro))
                    if p>=.91 and spro[si["active"]]>=.89 and (c.fault or relation=="independent"):active.add(top)
            reason=None
            if len(active)>2:reason="OVER_TWO_ACTIVE_DEPARTMENTS"
            elif CONFLICT.search(norm(text)) or (uncertain and reviewprob>=.60):reason="UNCERTAIN_OR_CONFLICTING"
            elif outscope or OUT_OF_SCOPE.search(norm(text)):reason="OUT_OF_SCOPE"
            elif not active:reason="NO_ACTIVE_ISSUE"
            elif reviewprob>=.97:reason="LEARNED_MANDATORY_REVIEW"
            results.append({"departments":[] if reason else sorted(active),"review":bool(reason),"candidates":sorted(active),"reason":reason})
        return results
def evaluate(model,path,output=None):
    groups=defaultdict(Counter);count=0;sample=[];fail=[]
    dest=output.open("w") if output else None
    try:
        for rows in iter_rows(path):
            p=model.predict([r["text"] for r in rows])
            for k,v in score(rows,p).items():groups[k].update(v)
            if len(sample)<200:sample.extend(r["text"] for r in rows[::50])
            for r,q in zip(rows,p):
                if dest:dest.write(json.dumps({"id":r["id"],**q})+"\n")
                ok=q["review"] if r["review"] else not q["review"] and sorted(q["departments"])==sorted(r["expected"])
                if not ok and len(fail)<100:fail.append({"id":r["id"],"text":r["text"],"expected":r["expected"],"required_review":r["review"],"prediction":q})
            count+=len(rows)
    finally:
        if dest:dest.close()
    latency=[]
    for t in sample[:100]:
        start=time.perf_counter();model.predict([t]);latency.append((time.perf_counter()-start)*1000)
    return {"metrics":finish(groups),"failures":fail,"runtime":{"p50_ms":float(np.median(latency)),"p95_ms":float(np.percentile(latency,95)),"peak_rss_mib":resource.getrusage(resource.RUSAGE_SELF).ru_maxrss/1024}}
class Parent:
    def __init__(self,router):self.router=router
    def predict(self,texts):return [self.router.decide(x) for x in self.router.prepare(texts)]
def main(data,prior,v46,out):
    out.mkdir(parents=True,exist_ok=True);p=joblib.load(prior/"candidate.joblib");cfg=json.loads((v46/"v46_config.json").read_text())["config"];model=Candidate(p,cfg)
    history=[]
    for stage in range(1,7):
        start=time.perf_counter();path=data/f"stage{stage}_train.jsonl"
        for rows in iter_rows(path):model.train(rows)
        # Every training row is consumed once; no replay of old data or evaluation examples.
        # Earlier stage evals are read-only regression checks; no hyperparameter changes.
        stage_metrics={}
        for j in range(1,stage+1):
            r=evaluate(model,data/f"stage{j}_eval.jsonl");stage_metrics[str(j)]=r["metrics"]["all"]
        ck=out/f"stage{stage}.joblib";joblib.dump(model,ck,compress=3)
        record={"stage":stage,"cumulative_train":model.trained,"head_examples":dict(model.head_counts),"evaluation":stage_metrics,"seconds":round(time.perf_counter()-start,2),"checkpoint_bytes":ck.stat().st_size,"sha256":hashlib.sha256(ck.read_bytes()).hexdigest()}
        history.append(record);(out/"history.json").write_text(json.dumps(history,indent=2));print("V47_STAGE",json.dumps(record),flush=True)
    assert model.trained==200000
    # Fixed sixth checkpoint, no model selection based on final benchmark.
    final=data/"final.jsonl"
    v47=evaluate(model,final,out/"v47_final_predictions.jsonl");baseline=evaluate(Parent(model.parent),final,out/"v46_final_predictions.jsonl")
    authored=Path(__file__).resolve().parents[1]/"v46"/"authored_holdout.jsonl";reg=evaluate(model,authored,out/"v47_authored_predictions.jsonl")
    report={"v47_final":v47,"v46_final":baseline,"authored_regression":reg,"history":history,"limitations":["Synthetic compositional examples, not independent native-speaker citizen data.","Stage-exclusive seed IDs do not establish full semantic novelty.","No replay; intermediate regression may occur. Final checkpoint fixed, not selected on final test.","Python research artifact; no production runtime integration."]}
    (out/"report.json").write_text(json.dumps(report,ensure_ascii=False,indent=2))
    for name,r in [("V47_FINAL",v47),("V46_FINAL",baseline),("V47_REGRESSION",reg)]:
        print(name,json.dumps({k:v for k,v in r["metrics"].items() if not k.startswith("style:")}),flush=True)
    print("V47_RUNTIME",json.dumps(v47["runtime"]),flush=True)
    m=v47["metrics"];print("V47_GATES",json.dumps({"single_99":m["bucket:single"]["accuracy_pct"]>=99,"dual_95":m["bucket:dual"]["accuracy_pct"]>=95,"review_98":m["all"]["review_recall_pct"]>=98,"no_over_two":m["all"]["over_two"]==0}),flush=True)
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--data",type=Path,required=True);p.add_argument("--prior",type=Path,required=True);p.add_argument("--v46",type=Path,required=True);p.add_argument("--out",type=Path,required=True);a=p.parse_args();main(a.data,a.prior,a.v46,a.out)
