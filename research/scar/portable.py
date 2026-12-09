"""Portable SCAR research inference, no sklearn or external model at runtime."""
import re, json, gzip, time, math, collections
from pathlib import Path
import numpy as np
from .lexical import normalize, canonical_text
from .features import mask_text
from .contextual import parse
from .inference import infer
D=sorted(["kelectric","kmc","kwsc","ssgc","sswmb","sbca"])
CUES=re.compile(r"\b(?:nahi|na|ni|nhi|nahin|ab|pehle|kal|theek|shayad|agar|magar|lekin|kyunke|aur|ya)\b")
def tokens(text):
    lex=normalize(mask_text(text))
    return [(t.canonical.casefold(),t.span.start,t.span.end) for t in lex.tokens]
def feats(ts):
    ws=[t[0] for t in ts]
    n=len(ws)
    for i,w in enumerate(ws):
        f=["bias","w="+w,"len="+str(min(len(w),15))]
        for k in (2,3,4):
            f += ["p"+str(k)+"="+w[:k],"s"+str(k)+"="+w[-k:]]
        f += ["g="+w[j:j+3] for j in range(max(0,len(w)-2))]
        for off in (-5,-4,-3,-2,-1,1,2,3,4,5):
            j=i+off
            v=ws[j] if 0<=j<n else "__edge__"
            f.append("ctx"+str(off)+"="+v)
            if abs(off)<=2: f.append("pair"+str(off)+"="+w+"|"+v)
        for lo,hi,name in ((max(0,i-6),i,"left"),(i+1,min(n,i+7),"right")):
            for v in ws[lo:hi]:
                if CUES.search(v): f.append(name+"cue="+v)
        yield f

def mmhash(s):
    # sklearn FeatureHasher uses signed MurmurHash3 x86_32 with seed zero.
    data=s.encode("utf8"); h=0; mask=0xffffffff
    def rot(x,n):return ((x<<n)|(x>>(32-n)))&mask
    for i in range(0,len(data)//4*4,4):
        k=int.from_bytes(data[i:i+4],"little");k=rot(k*0xcc9e2d51&mask,15)*0x1b873593&mask
        h^=k;h=(rot(h,13)*5+0xe6546b64)&mask
    tail=data[len(data)//4*4:]
    if tail:
        k=int.from_bytes(tail,"little");h^=rot(k*0xcc9e2d51&mask,15)*0x1b873593&mask
    h^=len(data);h^=h>>16;h=h*0x85ebca6b&mask;h^=h>>13;h=h*0xc2b2ae35&mask;h^=h>>16
    return abs(h if h<2**31 else h-2**32)%(2**18)
def sigmoid(x):
    return 1/(1+np.exp(-np.clip(x,-700,700)))
def softmax(x):
    z=np.exp(x-np.max(x));return z/z.sum()
def tfidf(text,vocab,idf,kind):
    text=text.lower()
    if kind=="word":
        ts=re.findall(r"(?u)\b\w+\b",text)
        grams=(" ".join(ts[i:i+n]) for n in (1,2,3) for i in range(len(ts)-n+1))
    else:
        text=re.sub(r"\s\s+"," ",text)
        grams=(text[i:i+n] for n in (2,3,4,5) for i in range(len(text)-n+1))
    c=collections.Counter(vocab[g] for g in grams if g in vocab)
    idx=np.fromiter(c.keys(),dtype=np.int64)
    val=np.array([1+math.log(n) for n in c.values()])*idf[idx]
    norm=np.linalg.norm(val)
    if norm:val/=norm
    return idx,val
class Portable:
    def __init__(self,root):
        root=Path(root)
        self.m=json.loads(gzip.decompress((root/"model.json.gz").read_bytes()))
        self.w=dict(np.load(root/"weights.npz",allow_pickle=False))
    def score(self,text):
        ts=tokens(text); w=self.w; m=self.m
        if ts:
            logits=[]
            for f in feats(ts):
                c=collections.Counter(mmhash(s) for s in f)
                idx=list(c); val=np.array(list(c.values()))
                logits.append(w["tag_coef"][:,idx]@val+w["tag_intercept"])
            p=sigmoid(np.array(logits));p/=p.sum(axis=1,keepdims=True)
            ps=p[:,[m["tag_classes"].index(d) for d in D]]
            smooth=(ps[1:]+ps[:-1])/2 if len(ps)>1 else ps
            peak=.7*np.max(smooth,axis=0)+.3*np.max(ps,axis=0)
            top=np.sort(ps,axis=0)[-min(5,len(ps)):]
            t=np.concatenate((peak,top.mean(axis=0),ps.mean(axis=0),(ps>=.5).mean(axis=0),(ps>=.8).mean(axis=0),smooth.max(axis=0)))
        else:t=np.zeros(36)
        raw=mask_text(text); norm=canonical_text(normalize(raw)) or "__empty__"
        z=w["doc_intercept"].copy(); e=float(w["elig_intercept"][0]);offset=0
        for i,(s,kind) in enumerate(zip((raw,norm,norm),("char","char","word"))):
            vocab=m["vocabularies"][i];idx,val=tfidf(s,vocab,w["idf"+str(i)],kind)
            z+=w["doc_coef"][:,offset+idx]@val
            e+=float(w["elig_coef"][0,offset+idx]@val)
            offset+=len(vocab)
        hp=softmax(z/m["doc_temp"])
        h=np.array([hp[m["doc_classes"].index(d)] for d in D]);q=float(sigmoid(e/m["elig_temp"]))
        p=t[:6];sp=np.sort(p);sh=np.sort(h)
        meta=np.concatenate((t,h,[q,sp[-1],sp[-2],sp[-1]-sp[-2],sh[-1],sh[-2],sh[-1]-sh[-2],
             (p>.5).sum(),(p>.8).sum(),(p*h).sum(),float(p.argmax()==h.argmax())]))
        meta=(meta-w["mean"])/w["scale"]
        joint=softmax(w["joint_coef"]@meta+w["joint_intercept"])
        classes=m["joint_classes"];elig=1-joint[classes.index("review")]
        dp=np.array([joint[classes.index(d)] for d in D])/max(elig,1e-12)
        return dp,float(elig)
    def inspect(self,text):
        started=time.perf_counter()
        if not isinstance(text,str) or not text.strip() or len(text)>4000:raise ValueError("Enter 1–4,000 characters of Roman Urdu.")
        dp,elig=self.score(text)
        rank=np.argsort(-dp,kind="stable");a,b=rank[:2]
        # Historical exploratory threshold only. No model is approved; actual policy never routes.
        preview=D[a] if dp[a]>=.5 and dp[a]-dp[b]>=.02 and elig>=.95 else None
        lex=normalize(mask_text(text));sem=infer(lex,parse(lex))
        return {"candidate":D[a],"conditional_scores":{d:float(dp[i]) for i,d in enumerate(D)},
                "eligibility":elig,"exploratory_route":preview,"approved_route":None,
                "reason":"UNAPPROVED_PHASE10","normalized":canonical_text(lex),
                "rule_frames":[{"concepts":list(f.concepts),"faults":list(f.faults),"assertion":f.assertion.value,"time":f.time.value,"certainty":f.certainty.value} for f in sem.issues],
                "safety_flag":sem.safety,"ms":(time.perf_counter()-started)*1000}
