"""Run009 supplement: shared, randomly initialized multi-task fault learner.
Existing annotated V56 training spans supervise department, entity, fault,
state, relation and active ownership jointly. No pretrained models.
Evaluation uses raw documents, never gold spans at inference. Research only.
"""
import os,json,re,hashlib,collections,random,warnings
from pathlib import Path
import numpy as np
from sklearn.feature_extraction import FeatureHasher
from sklearn.neural_network import MLPClassifier
from sklearn.exceptions import ConvergenceWarning
from sklearn.linear_model import LogisticRegression
import joblib
D=sorted(["kelectric","kmc","kwsc","ssgc","sswmb","sbca"])
ROOT=Path(os.environ["ANNOTATED_DATA"]); OUT=Path("structured-results");OUT.mkdir(exist_ok=True)
TASKS=["department","entity","fault","state","relation","active_owner"]
NONE="__none__"
def read(n,manifest):
    p=ROOT/(n+".jsonl");assert hashlib.sha256(p.read_bytes()).hexdigest()==manifest["splits"][n]["sha256"]
    r=[json.loads(x) for x in p.read_text().splitlines() if x.strip()];assert len(r)==manifest["splits"][n]["rows"];return r
def write(n,v): (OUT/(n+".json")).write_text(json.dumps(v,indent=2,ensure_ascii=False))
def key(t):return re.sub(r"\d+","0"," ".join(t.lower().split()))
def labels(s):
    dep=s.get("dept"); dep=dep if dep in D else NONE
    state=str(s.get("state") or NONE); rel=str(s.get("relation") or NONE)
    return (dep,str(s.get("entity") or NONE),str(s.get("fault") or NONE),state,rel,dep if state=="active" and rel in ("root","independent") else NONE)
# Directly authored contrast groups: labels are supplied here, never derived from model predictions.
# Narrow semantic attributes for these examples deliberately match broad source states;
# missing taxonomy keys are marked unannotated, not invented as exact source taxonomy entities.
CONTRASTS=[
("kelectric","bijli aa rahi hai","bijli aa rahi hai magar voltage gir raha hai","kal bijli band thi ab theek hai","bijli nahi aa rahi"),
("kmc","sarak theek hai","sarak theek thi ab us par khadday ban gaye","sarak pehle tooti thi ab marammat ho gayi","sarak mein gehre khadday hain"),
("kwsc","nal se saaf pani aa raha hai","nal se pani aa raha hai magar rang peela hai","pani band tha ab aa raha hai","nal se pani nahi aa raha"),
("ssgc","gas aa rahi hai","gas aa rahi hai magar pressure kam hai","gas band thi ab aa rahi hai","gas nahi aa rahi"),
("sswmb","koora uthaya ja chuka hai","kachra uthate hain magar public dustbin ab bhi bhara hai","kachra jama tha ab uth gaya","gali mein kachra jama hai"),
("sbca","imarat mein koi daraar nahi","imarat pehle theek thi ab sutoon jhuk raha hai","purani daraar ki marammat ho gayi","imarat ka bojh uthane wala pillar jhuk gaya")
]
TOKEN=re.compile(r"[A-Za-z0-9]+|[^\s]",re.UNICODE)
def tokens(t):return [(m.group().lower(),m.start(),m.end()) for m in TOKEN.finditer(t)]
def features(ts,i):
    words=[x[0] for x in ts[max(0,i-7):i+8]]
    w=ts[i][0]; f=["bias","anchor="+w]
    for n in (2,3,4):
        f.extend("a"+str(n)+"="+w[j:j+n] for j in range(max(0,len(w)-n+1)))
    for off in range(-7,8):
        j=i+off
        if 0<=j<len(ts):
            v=ts[j][0];f.extend(("ctx"+str(off)+"="+v,"window="+v))
            if abs(off)<=2:f.append("pair"+str(off)+"="+w+"|"+v)
    f.extend("windowbigram="+a+" "+b for a,b in zip(words,words[1:]))
    # Keep local word order and negation positions rather than a bag of department words.
    return f
def sample_indices(ts,stride=3):
    return sorted(set(range(0,len(ts),stride))|({len(ts)-1} if ts else set()))
def aligned(r):
    t=r["text"];pos=0; spans=[]
    for s in r.get("spans",[]):
        st=t.find(s["text"],pos)
        if st<0 or not s["text"]:raise ValueError("bad source alignment")
        en=st+len(s["text"]);pos=en;spans.append((st,en,labels(s)))
    return spans
def gold_at(spans,a,b):
    for st,en,l in spans:
        if min(b,en)>max(a,st):return l
    return (NONE,)*len(TASKS)
def measure(rows,predictions):
    counts=collections.defaultdict(lambda:collections.Counter(n=0,correct=0,wrong=0,false_review=0,missed_review=0))
    for r,p in zip(rows,predictions):
        expected=sorted(r["expected"]);review=bool(r["review"]) or len(expected)!=1
        # Target is single route only: every dual / review must abstain.
        gold=NONE if review else expected[0]
        for k in ["all","boundary" if review else "single", "bucket:"+r.get("bucket","unknown")]+([] if review else ["department:"+gold]):
            x=counts[k];x["n"]+=1;x["correct"]+=int(p==gold)
            if p!=gold:x["missed_review" if review else "false_review" if p==NONE else "wrong"]+=1
    return {k:dict(v) for k,v in counts.items()}
def main():
    manifest=json.loads((ROOT/"manifest.json").read_text())
    train,cal,dev=[read(n,manifest) for n in ("train","cal","fresh_synthetic")]
    # V56 corpus is historical synthetic. Exact text and atomic scenario-family separation checked.
    def fam(rs):return {s["family"] for r in rs for s in r.get("spans",[]) if s.get("family")}
    def texts(rs):return {key(r["text"]) for r in rs}
    for a,b in ((train,cal),(train,dev),(cal,dev)):
        assert not fam(a)&fam(b) and not texts(a)&texts(b)
    inventory={t:collections.Counter() for t in TASKS}; families=collections.defaultdict(set)
    rows=[];ys=[]; row_weights=[]
    for r in train:
        ts=tokens(r["text"]);spans=aligned(r)
        for s in r["spans"]:
            l=labels(s)
            for k,v in zip(TASKS,l):inventory[k][v]+=1
            if s.get("family") and l[0] in D:families[l[0]].add(s["family"])
        for i in sample_indices(ts):
            _,a,b=ts[i];l=gold_at(spans,a,b)
            rows.append(features(ts,i));ys.append(l)
    # Audit direct contrast annotations. Reject exact development overlap.
    heldout=texts(cal)|texts(dev); used=set(); contrast_count=0
    for d,normal,active,resolved,outage in CONTRASTS:
        for t,state,role in ((normal,"context",NONE),(active,"active","root"),(resolved,"resolved","root"),(outage,"active","root")):
            k=key(t)
            if k in heldout or k in used:continue
            used.add(k);contrast_count+=1
            # Use state/role and ownership labels; entity/fault absent explicitly.
            l=(d,NONE,NONE,state,role,d if state=="active" else NONE)
            ts=tokens(t)
            for i in sample_indices(ts):
                # A contrastive sentence contains both healthy and faulty clauses;
                # supervise the anchor in its own clause, not all tokens as active.
                boundary=re.search(r"\b(?:magar|ab)\b",t) if state=="active" else None
                anchor_label=(d,NONE,NONE,"context",NONE,NONE) if boundary and ts[i][1]<boundary.start() else l
                rows.append(features(ts,i));ys.append(anchor_label)
    classes={t:sorted({y[j] for y in ys}|{NONE}) for j,t in enumerate(TASKS)}
    assert set(D)<=set(classes["active_owner"]) and set(D)<=set(classes["department"])
    assert "active" in classes["state"]
    offsets={};total=0
    for t in TASKS:offsets[t]=total;total+=len(classes[t])
    # All heads share one learned hidden representation, rather than six independent classifiers.
    Y=np.zeros((len(ys),total),dtype=np.int8)
    maps={t:{v:i+offsets[t] for i,v in enumerate(classes[t])} for t in TASKS}
    for i,y in enumerate(ys):
        for t,v in zip(TASKS,y):Y[i,maps[t][v]]=1
    audit={"train_documents":len(train),"cal_documents":len(cal),"development_documents":len(dev),"sampled_training_anchors":len(ys),"direct_contrast_examples":contrast_count,"annotated_span_inventory":{k:dict(v) for k,v in inventory.items()},"family_coverage":{k:len(v) for k,v in families.items()},"head_sizes":{k:len(v) for k,v in classes.items()},"human_verified":0,"limitations":"Historical synthetic labels; contrast examples authored here; no independent citizen benchmark. Missing entity/fault labels marked unannotated."}
    write("audit",audit);print("STRUCTURED_AUDIT "+json.dumps({k:v for k,v in audit.items() if k!="annotated_span_inventory"}),flush=True)
    hasher=FeatureHasher(n_features=4096,input_type="string",alternate_sign=True,dtype=np.float32)
    X=hasher.transform(rows);del rows,ys
    # MLP binary cross entropy over per-task one-hot indicators. Shared hidden layer trained from scratch.
    # No pretrained weights. Outputs are evidence scores, not calibrated probability.
    model=MLPClassifier(hidden_layer_sizes=(48,),activation="relu",solver="adam",batch_size=512,learning_rate_init=.003,max_iter=12,random_state=9001,verbose=True,early_stopping=False)
    model.fit(X,Y);del X,Y
    print("STRUCTURED_FIT "+json.dumps({"epochs":model.n_iter_,"loss":model.loss_,"heads":audit["head_sizes"]}),flush=True)
    def predict(rs):
        groups=[tokens(r["text"]) for r in rs]; feats=[];sizes=[]
        for ts in groups:
            ii=sample_indices(ts);sizes.append(len(ii));feats.extend(features(ts,i) for i in ii)
        pp=model.predict_proba(hasher.transform(feats)); result=[];p=0
        for size in sizes:
            a=pp[p:p+size];p+=size
            if not size:result.append(np.zeros(6*4+3));continue
            # Joint active-ownership and state evidence, plus competing owners.
            owner=a[:,[maps["active_owner"][d] for d in D]]
            dep=a[:,[maps["department"][d] for d in D]]
            st=a[:,maps["state"].get("active",maps["state"][NONE])]
            weighted=dep*st[:,None]
            top=np.sort(owner,axis=0)[-min(4,size):]
            result.append(np.r_[owner.max(axis=0),top.mean(axis=0),weighted.max(axis=0),owner.mean(axis=0),st.max(),st.mean(),size])
        return np.asarray(result)
    xc,xd=predict(cal),predict(dev)
    def label(r):return r["expected"][0] if not r["review"] and len(r["expected"])==1 else NONE
    # Learn joint department-or-review mapping on a disjoint historical calibration set.
    head=LogisticRegression(C=1.,max_iter=1000,random_state=9002).fit(xc,[label(r) for r in cal])
    probs=head.predict_proba(xd);classes2=list(head.classes_)
    predicted=[classes2[i] for i in probs.argmax(axis=1)]
    raw=[D[i] for i in xd[:,:6].argmax(axis=1)]
    raw_single=sum(r["expected"]==[p] for r,p in zip(dev,raw) if label(r)!=NONE)
    report={"research_only":True,"raw_active_owner_correct":raw_single,"raw_single_n":sum(label(r)!=NONE for r in dev),"joint_policy":measure(dev,predicted),"fit_epochs":model.n_iter_,"loss":float(model.loss_),"limitations":audit["limitations"],"policy":"unapproved single-only department-or-review meta classifier; no threshold search on development"}
    write("metrics",report)
    # Store model only; no text or token-level records in serialized model.
    joblib.dump({"hasher":hasher,"model":model,"joint":head,"classes":classes,"offsets":offsets,"research_only":True},OUT/"supplement.joblib",compress=3)
    print("STRUCTURED_RESULT "+json.dumps(report),flush=True)
if __name__=="__main__":main()
