"""Frozen head ablations, explicit graph oracle and conservative arbitration.
No fitting. Each counterfactual uses the same text and cached head predictions."""
import sys,math,collections
from pathlib import Path
import numpy as np
BASE=Path(__file__).resolve().parents[1]
for d in ("v53","v52","v51"):sys.path.insert(0,str(BASE/d))
from components import HEADS,sfeatures,stable_proba,RX
from adaptive_train import span_features,as_prediction
from contracts import Graph,Issue,State,Relation,Decision,route
from extractor import entities,FAULT,CONFLICT,OUT
from segment import probabilities,legacy,semantic,verify
CFG={"threshold":.55,"span_penalty":.85,"scope_penalty":2.}
NEW=frozenset(("state","relation","department"))
def cache(base,bio,heads,t,mode):
    if mode=="bio":spans=bio.spans(t)
    else:
        ms,bp=probabilities(base,t);spans=legacy(ms,bp) if mode=="legacy" else semantic(base,t,ms,bp,**CFG)
    verify(t,spans)
    if not spans:return {"spans":[],"old":{},"new":{}}
    texts=[t[a:b] for a,b in spans]
    ox=base.hasher.transform(span_features(s) for s in texts)
    nx=heads.h.transform(sfeatures(s) for s in texts)
    def probs(models,x):
        ret={}
        for k,m in models.items():
            p=stable_proba(m,x);ix=np.argmax(p,axis=1)
            ret[k]=[(str(m.classes_[i]),float(p[j,i])) for j,i in enumerate(ix)]
        return ret
    return {"spans":spans,"old":probs({k:base.heads[k] for k in HEADS},ox),"new":probs(heads.m,nx)}
def make_graph(t,c,chosen=NEW):
    issues=[];root=None
    for j,(a,b) in enumerate(c["spans"]):
        def top(k):return c["new" if k in chosen else "old"][k][j]
        st,sc=top("state");d,dc=top("department");rel,rc=top("relation");e,ec=top("entity");f,fc=top("fault")
        state=State(st);relation=Relation(rel);dept=d if d!="none" else None
        hits={x[2] for x in entities(t[a:b])}
        if len(hits)==1 and dc<.70:dept=next(iter(hits))
        if state==State.ACTIVE and dept is None:state=State.UNCERTAIN
        if relation==Relation.CONFLICT:state=State.UNCERTAIN
        if state==State.CONSEQUENCE:relation=Relation.CONSEQUENCE
        if state in (State.NEGATED,State.RESOLVED):relation=Relation.HISTORICAL
        if state==State.ACTIVE and relation not in (Relation.ROOT,Relation.INDEPENDENT):relation=Relation.INDEPENDENT if root else Relation.ROOT
        parent=root if relation==Relation.CONSEQUENCE else None
        i=Issue(f"i{j}",a,b,t[a:b],dept,state,relation,e if e!="none" else None,f if f!="none" else None,parent,min(sc,dc) if state==State.ACTIVE else sc,("frozen_v54",))
        issues.append(i)
        if root is None and state==State.ACTIVE:root=i.id
    return Graph(t,tuple(issues),"v54")
def audit_route(g,min_confidence=.40,require_exact=True):
    """Keep ambiguity and cap checks; ablate only entity/fault requirement."""
    if require_exact:return route(g,min_confidence=min_confidence)
    active=[i for i in g.issues if i.state==State.ACTIVE and i.relation!=Relation.CONSEQUENCE]
    ds=tuple(sorted({i.department for i in active}));ids=tuple(i.id for i in active)
    def rev(reason):return Decision((),True,reason,ds,ids)
    if len(ds)>2:return rev("MORE_THAN_TWO_ACTIVE_DEPARTMENTS")
    if any(i.state==State.UNCERTAIN or i.relation==Relation.CONFLICT for i in g.issues):return rev("UNRESOLVED_CONTRADICTION")
    if any(i.state==State.OUT_OF_SCOPE for i in g.issues):return rev("OUT_OF_SCOPE_OR_MIXED_SCOPE")
    if any(i.state==State.CONSEQUENCE and not i.parent for i in g.issues):return rev("UNLINKED_CONSEQUENCE")
    if any(i.state==State.ACTIVE and i.relation==Relation.CONSEQUENCE for i in g.issues):return rev("INCONSISTENT_STATE_RELATION")
    if not ds:return rev("NO_VERIFIED_ACTIVE_FAULT")
    if any(i.confidence<min_confidence for i in active):return rev("INSUFFICIENT_ACTIVE_CONFIDENCE")
    return Decision(ds,False,"ACTIVE_DEPARTMENT_EVIDENCE",ds,ids)
def evidence(t,c):
    """Summaries are predicted evidence, never gold annotations.
    A department is strong only if state and department heads agree with
    an infrastructure anchor or an independently predicted legacy department."""
    active={};excluded={};conflict=0.;uncertain=0.;outside=0.;details=[]
    for j,(a,b) in enumerate(c["spans"]):
        s=t[a:b];st,sc=c["new"]["state"][j];d,dc=c["new"]["department"][j];rel,rc=c["new"]["relation"][j]
        oldd,oldc=c["old"]["department"][j];oldst,oldsc=c["old"]["state"][j]
        hits={x[2] for x in entities(s)}
        anchor=(d in hits and len(hits)==1)
        corroborated=anchor or (oldd==d and oldc>=.65)
        conf=min(sc,dc) if corroborated and d!="none" else 0.
        # Require contextual agreement rather than treating the word "nahi" as denial.
        scope_cue=(RX["denial"].search(s) if st=="negated" else RX["fixed"].search(s) and RX["past"].search(s) if st=="resolved" else RX["causal"].search(s) if st=="consequence" else None)
        if st=="active" and d!="none":active[d]=max(active.get(d,0.),conf)
        elif st in ("negated","resolved","consequence") and d!="none" and scope_cue:
            excluded[d]=max(excluded.get(d,0.),conf)
        if rel=="conflict" and (RX["conflict"].search(s) or CONFLICT.search(s)):
            conflict=max(conflict,rc)
        if st=="uncertain":uncertain=max(uncertain,sc)
        if st=="out_of_scope" and (RX["outside"].search(s) or OUT.search(s)):outside=max(outside,sc)
        details.append({"start":a,"end":b,"state":st,"department":d,"relation":rel,"state_score":sc,"department_score":dc,"relationship_score":rc,"corroborated":corroborated,"active_score":conf})
    return {"active":active,"excluded":excluded,"conflict":conflict,"uncertain":uncertain,"outside":outside,"spans":details}
def policy(old,e,cfg):
    """Conservative corrections; no release action and no automatic review rescue
    unless explicitly enabled in a candidate configuration."""
    if cfg["mode"]=="baseline":return dict(old),"unchanged"
    current=set(old["departments"]);candidates=set(old.get("candidates",[]))
    threshold=cfg["threshold"];strong={d for d,p in e["active"].items() if p>=threshold}
    excluded={d for d,p in e["excluded"].items() if p>=threshold and d not in strong}
    def rev(reason):return {"departments":[],"review":True,"candidates":sorted(candidates|strong),"reason":reason},reason
    def auto(ds,reason):return {"departments":sorted(ds),"review":False,"candidates":sorted(candidates|strong),"reason":reason},reason
    if len(strong)>2 or len(current)>2:return rev("ARBITRATION_CAP")
    if not old["review"] and cfg["veto"] and (e["conflict"]>=threshold or e["outside"]>=threshold):return rev("ARBITRATION_CONFLICT_OR_SCOPE")
    if old["review"]:
        if cfg["rescue"] and len(strong) in (1,2) and candidates==strong and e["conflict"]<.25 and e["outside"]<.25 and e["uncertain"]<.25:
            return auto(strong,"ARBITRATION_RESCUE")
        return dict(old),"unchanged"
    if cfg["correct"] and len(strong) in (1,2):
        # Only remove a current department when independently corroborated
        # inactive evidence supports its removal. Never replace everything.
        kept=current-excluded
        if kept and kept!=current and kept.issubset(strong):return auto(kept,"ARBITRATION_EXCLUDED_HISTORICAL")
        if current and current.issubset(strong) and len(strong)>len(current):return auto(strong,"ARBITRATION_INDEPENDENT_ADDITION")
    return dict(old),"unchanged"
def configs():
    yield {"mode":"baseline","threshold":1.,"veto":False,"correct":False,"rescue":False}
    for threshold in (.70,.85,.95):
        for veto,correct,rescue in ((True,False,False),(False,True,False),(True,True,False),(True,True,True)):
            yield {"mode":"hybrid","threshold":threshold,"veto":veto,"correct":correct,"rescue":rescue}
def is_correct(row,p):
    return bool(row["review"])==bool(p["review"]) and (bool(row["review"]) or set(row["expected"])==set(p["departments"]))
