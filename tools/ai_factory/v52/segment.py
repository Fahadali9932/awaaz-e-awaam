"""V52 segmentation-only intervention. No model weights are updated.
Use frozen boundary probabilities, punctuation, lexical transitions and a
constrained dynamic program to keep scope-bearing clauses together.
The candidate is deliberately evaluated against the unchanged V51 segmenter."""
import re,math
import numpy as np
from adaptive_train import tokens,features,span_features
from extractor import entities,FAULT,CONSEQUENCE,FIXED,DENIED
PUNCT=re.compile(r"[.;!?,/…\n]|\s-\s")
CONNECTOR=re.compile(r"\b(?:aur|or|and|lekin|magar|but|jabke|jabki|saath|alawa|ilawa|doosr\w*|alag|alaihda|mustaqil)\b",re.I)
SCOPE_PREFIX=re.compile(r"\b(?:ab\s+(?:theek|sahi|normal|repair|hal)|lekin\s+ab|magar\s+ab|ab\s+(?:uski|iski|uska|iska|woh|wo)|yeh\s+(?:afwah|ilzam|dawa)|is\s+(?:baat|khabar)\s+ki\s+tardeed)\b",re.I)
CAUSAL=re.compile(r"\b(?:jis\s*ki\s+waj[ah]+|jis\s*ke\s+sabab|isi\s+(?:asal\s+)?(?:fault|kharabi|masle)\s+(?:ka|ke|ki)|us[i]?\s+ki\s+waj[ah]+|is\s+ka\s+(?:seedha\s+)?nateeja|due\s+to|because\s+of|as\s+a\s+result)\b",re.I)
CONFLICT=re.compile(r"\b(?:dono\s+(?:bayan|daw\w*|report\w*)\s+ki\s+tasdeeq|mutazad|doosr\w*\s+(?:report|khabar|gawah)|bayan\s+mukhtalif)\b",re.I)
def trim(ms,a,b):
    while a<b and not ms[a].group().isalnum():a+=1
    while b>a and not ms[b-1].group().isalnum():b-=1
    return (ms[a].start(),ms[b-1].end()) if a<b else None
def probabilities(model,t):
    ms=tokens(t)
    if not ms:return ms,np.empty(0)
    x=model.hasher.transform([features(ms,j) for j in range(len(ms))])
    return ms,model.heads["boundary"].predict_proba(x)[:,1]
def legacy(ms,p):
    if not ms:return []
    cuts=[0]+[j for j in range(1,len(ms)) if p[j]>=.55 and ms[j].group().isalnum()]+[len(ms)]
    return [s for a,b in zip(cuts,cuts[1:]) if (s:=trim(ms,a,b))]
def semantic(model,t,ms,p,threshold=.55,span_penalty=.65,scope_penalty=2.0):
    if not ms:return []
    # Candidate cuts only; no gold spans or labels.
    n=len(ms);cut={0,n};marks={};anchors=entities(t)
    for j in range(1,n):
        if not ms[j].group().isalnum():continue
        a=ms[j].start();prefix=t[max(0,a-30):a];tail=t[a:a+85]
        sep=t[ms[j-1].end():a]
        hard=bool(PUNCT.search(ms[j-1].group()+sep))
        conn=bool(CONNECTOR.match(tail));cause=bool(CAUSAL.match(tail) or CONSEQUENCE.match(tail));scope=bool(SCOPE_PREFIX.match(tail))
        if hard or conn or cause or p[j]>=threshold or scope:
            cut.add(j);marks[j]=(hard,conn,cause,scope)
    points=sorted(cut)
    # Build plausible spans, score using frozen state head only. Bound candidate
    # width to avoid quadratic runtime on long complaints.
    edges=[];texts=[]
    for bi,b in enumerate(points[1:],1):
        for ai in range(max(0,bi-14),bi):
            a=points[ai]
            if b-a>90 and ai!=bi-1:continue
            s=trim(ms,a,b)
            if not s:continue
            edges.append((a,b,s));texts.append(t[s[0]:s[1]])
    if not edges:return legacy(ms,p)
    X=model.hasher.transform([span_features(s) for s in texts])
    sp=model.heads["state"].predict_proba(X)
    dp={0:0.};prev={}
    by={}
    for k,(a,b,s) in enumerate(edges):by.setdefault(b,[]).append((k,a,s))
    for b in points[1:]:
        best=None
        for k,a,s in by.get(b,[]):
            if a not in dp:continue
            value=dp[a]+math.log(max(.03,float(sp[k].max())))-span_penalty
            text=t[s[0]:s[1]];hits=entities(text);ds={x[2] for x in hits}
            # Discourage crossing a clearly separate active fault, but preserve
            # contradictory reports and historical resolution scopes.
            if len(ds)>1 and not CONFLICT.search(text):value-=.7*(len(ds)-1)
            if a>0:
                hard,conn,cause,scope=marks.get(a,(False,False,False,False))
                q=float(np.clip(p[a],.02,.98))
                value+=.40*math.log(q/(1-q))+.90*hard+.25*conn+.9*cause
                if scope and not cause:
                    # Resolution/denial continuation usually belongs to its issue.
                    left=t[max(0,ms[a].start()-100):ms[a].start()]
                    if entities(left):value-=scope_penalty
                if any(x[0]<ms[a].start()<x[1] for x in anchors):value-=4.
            if b-a<=2:value-=.65
            if best is None or value>best[0]:best=(value,a,s)
        if best:dp[b]=best[0];prev[b]=best[1:]
    if n not in prev:return legacy(ms,p)
    out=[];b=n
    while b:
        a,s=prev[b];out.append(s);b=a
    return list(reversed(out))
def verify(t,spans):
    last=0
    for a,b in spans:
        if not 0<=last<=a<b<=len(t):raise ValueError("invalid span geometry")
        last=b
    return spans
