"""Independent BIO segmenter and supervised span heads. Each corrective
round targets that head's own mistakes in unused TRAIN examples, not test."""
import sys,re,math,random,collections
from pathlib import Path
import numpy as np
from sklearn.feature_extraction import FeatureHasher
from sklearn.linear_model import SGDClassifier
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"v51"))
from adaptive_train import tokens,features,span_features
from contracts import from_annotated,Partition,State,Relation,DEPARTMENTS,Issue,Graph,Decision,route
from extractor import entities,FAULT,DENIED,FIXED,CONFLICT,CONSEQUENCE,OUT
HEADS=("state","relation","department","entity","fault")
CUES={
"denial":r"\b(?:afwah|tardeed|rad|ilzam|dawa|claim|ghalat\s+(?:kaha|nikla|hai)|sach\s+nahi|hargiz|be\s*bunyad|tasleem\s+nahi|waqia\s+hua\s+hi\s+nahi)\b",
"past":r"\b(?:pehle|purana|purane|purani|pichl\w*|guzr\w*|last\s+ticket|last\s+complaint|pehli\s+report|record\s+mein|tha|thi)\b",
"fixed":r"\b(?:repair|marammat|resolve\w*|mukammal|nipat\w*|bahal|normal|theek|thk|thik|kaam\s+khatam|hal\s+ho)\b",
"now":r"\b(?:ab|aaj|abhi|dobara|is\s+waqt)\b",
"causal":r"\b(?:nateeja|natij\w*|nateej\w*|sabab|asar|waj[ah]+|paida\s+hui|because|due\s+to)\b",
"independent":r"\b(?:alag|alaihda|mustaqil|unrelated|independent|ilawa|alawa|juda|doosr\w*|dusri|aur)\b",
"conflict":r"\b(?:mutazad|gawah|bayan|dono|doosri\s+(?:report|khabar|ittila)|dusra\s+bayan|tasdeeq\s+nahi|yaqeen\s+nahi)\b",
"uncertain":r"\b(?:maloom\s+nahi|pata\s+nahi|samajh\s+nahi|andaza|shak|confirm\s+nahi|identify\s+nahi)\b",
"outside":r"\b(?:private|passport|visa|bank|refund|insurance|courier|admission|tuition|mobile\s+network)\b"}
RX={k:re.compile(v,re.I) for k,v in CUES.items()}
def sfeatures(t):
    f=span_features(t);w=[m.group().lower() for m in tokens(t) if m.group().isalnum()]
    for k,rx in RX.items():
        if rx.search(t):f["cue:"+k]=3.
    for k,rx in (("denied",DENIED),("fixed",FIXED),("conflict",CONFLICT),("consequence",CONSEQUENCE),("out",OUT)):
        if rx.search(t):f["rule:"+k]=2.
    for i,x in enumerate(w[:10]):f[f"first:{i}:{x}"]=1.
    for i,x in enumerate(w[-10:][::-1]):f[f"last:{i}:{x}"]=1.
    if RX["past"].search(t) and RX["fixed"].search(t):f["combined:past_fixed"]=4.
    if RX["denial"].search(t) and RX["conflict"].search(t):f["combined:denial_conflict"]=2.
    return f
def bfeatures(ms,j,t,anchors):
    f=features(ms,j);n=len(ms);x=ms[j].group().lower()
    f["position:first"]=float(j==0);f["position:last"]=float(j==n-1)
    f["position:relative"]=j/max(n,1);f["position:log_length"]=math.log1p(n)
    w=[m.group().lower() for m in ms[max(0,j-5):min(n,j+6)]]
    for i in range(max(0,j-5),min(n,j+6)):
        f[f"ctx:{i-j}:{ms[i].group().lower()}"]=1.
    for i in range(max(0,j-4),min(n-1,j+4)):
        f[f"pair:{i-j}:{ms[i].group().lower()}_{ms[i+1].group().lower()}"]=1.
    a=ms[j].start();left=t[max(0,a-85):a];right=t[a:a+85]
    for k,rx in RX.items():
        if rx.search(left):f["leftcue:"+k]=1.
        if rx.search(right):f["rightcue:"+k]=1.
    if j>0:f["gap_before:"+str(ms[j].start()-ms[j-1].end())]=1.
    for s,e,d,_ in anchors:
        if s<=a<e:f["entity_token:"+d]=1.
        if a==s:f["entity_start:"+d]=2.
    return f
def stable_proba(model,X):
    """Numerically stable equivalent of normalized one-vs-rest logistic scores.
    Reject non-finite logits; do not invent confidence for an invalid model."""
    z=np.asarray(model.decision_function(X),dtype=np.float64)
    if not np.all(np.isfinite(z)):raise ValueError("non-finite classifier logits")
    if z.ndim==1:z=np.column_stack((-z,z))
    logp=-np.logaddexp(0.,-z)
    weights=np.exp(logp-logp.max(axis=1,keepdims=True))
    p=weights/weights.sum(axis=1,keepdims=True)
    if not np.all(np.isfinite(p)):raise ValueError("non-finite normalized classifier probability")
    return np.clip(p,0.,1.)
def token_labels(t,ms,spans):
    out=[];i=0
    for m in ms:
        while i<len(spans) and m.start()>=spans[i][1]:i+=1
        if i==len(spans) or m.start()<spans[i][0] or m.end()>spans[i][1]:out.append("O")
        else:out.append("B" if m.start()==spans[i][0] else "I")
    return out
def decode(ms,p,classes):
    # Legal BIO sequence: I must follow B/I. O discards separators.
    if not ms:return []
    order=[classes.index(k) for k in ("O","B","I")];lp=np.log(np.clip(p[:,order],1e-9,1.))
    transition=np.array([[0.,0.,-1e9],[0.,0.,0.],[0.,0.,0.]])
    dp=lp[0].copy();dp[2]=-1e9;backs=[]
    for i in range(1,len(ms)):
        v=dp[:,None]+transition;prev=np.argmax(v,axis=0);backs.append(prev);dp=v[prev,np.arange(3)]+lp[i]
    j=int(np.argmax(dp));tags=[j]
    for b in reversed(backs):j=int(b[j]);tags.append(j)
    tags.reverse();out=[];a=None;end=None
    for m,tag in zip(ms,tags):
        if tag!=2 and a is not None:out.append((a,end));a=None
        if tag==1:a=m.start();end=m.end()
        elif tag==2 and a is not None:end=m.end()
    if a is not None:out.append((a,end))
    return out
def chunks(x,n):
    for i in range(0,len(x),n):yield x[i:i+n]
def label(i,k):
    v=getattr(i,k)
    if v is None:
        if k in ("entity","fault") and i.state!=State.CONTEXT:return None
        return "none"
    return v.value if hasattr(v,"value") else v
def train_records(rows):
    return [(r,from_annotated(r,Partition.TRAIN).graph) for r in rows]
class BIO:
    def __init__(self):
        self.h=FeatureHasher(n_features=2**17,input_type="dict",alternate_sign=False)
        self.m=SGDClassifier(loss="log_loss",alpha=3e-6,random_state=53,average=True)
    def fit(self,records):
        for batch in chunks(records,80):
            fs=[];ys=[]
            for r,g in batch:
                t=r["text"];ms=tokens(t);a=entities(t)
                fs.extend(bfeatures(ms,j,t,a) for j in range(len(ms)))
                ys.extend(token_labels(t,ms,[(i.start,i.end) for i in g.issues]))
            X=self.h.transform(fs);weights=np.array([2. if y=="B" else 1.5 if y=="O" else 1. for y in ys])
            self.m.partial_fit(X,ys,classes=["B","I","O"],sample_weight=weights)
    def spans(self,t):
        ms=tokens(t);a=entities(t)
        if not ms:return []
        p=stable_proba(self.m,self.h.transform(bfeatures(ms,j,t,a) for j in range(len(ms))))
        return decode(ms,p,list(self.m.classes_))
class Heads:
    def __init__(self,records):
        self.h=FeatureHasher(n_features=2**17,input_type="dict",alternate_sign=False)
        self.classes={k:sorted({v for _,g in records for i in g.issues if (v:=label(i,k)) is not None}) for k in HEADS}
        self.m={k:SGDClassifier(loss="log_loss",alpha=8e-6,random_state=53,average=True) for k in HEADS}
        self.weights={}
        for k in HEADS:
            ct=collections.Counter(v for _,g in records for i in g.issues if (v:=label(i,k)) is not None)
            top=max(ct.values());self.weights[k]={v:min(5.,(top/n)**.35) for v,n in ct.items()}
    def fit(self,k,items):
        for batch in chunks(items,300):
            y=[v for t,v in batch];X=self.h.transform(sfeatures(t) for t,v in batch)
            self.m[k].partial_fit(X,y,classes=self.classes[k],sample_weight=[self.weights[k][v] for v in y])
    def probs(self,k,texts):
        return stable_proba(self.m[k],self.h.transform(sfeatures(t) for t in texts))
    def predict(self,k,texts):
        p=self.probs(k,texts);idx=p.argmax(axis=1)
        return [(str(self.m[k].classes_[i]),float(p[j,i])) for j,i in enumerate(idx)]
def items(records,k):
    return [(i.text,v) for _,g in records for i in g.issues if (v:=label(i,k)) is not None]
def focus_items(heads,k,records,budget,rng):
    pool=items(records,k);rng.shuffle(pool);wrong=[];right=[]
    for batch in chunks(pool,400):
        pred=heads.predict(k,[t for t,v in batch])
        for item,(p,c) in zip(batch,pred):
            (wrong if p!=item[1] else right).append(item)
    # Error-derived selection for this component alone. At least 25% general
    # rehearsal from unseen items where available; no repeated rows within round.
    wrong.sort(key=lambda x:0 if x[1]!="context" and x[1]!="none" else 1)
    n=min(len(wrong),budget*3//4);sel=wrong[:n]+right[:budget-n]
    if len(sel)<budget:sel+=wrong[n:n+budget-len(sel)]
    rng.shuffle(sel);return sel,{"pool_spans":len(pool),"wrong_spans":len(wrong),"targeted":n,"selected":len(sel)}
