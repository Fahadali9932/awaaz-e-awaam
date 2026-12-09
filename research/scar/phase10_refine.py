"""Phase 10 controlled refinement: class balancing, semantic feature ablation, and
research-only fallback comparison. No locked evaluation data or deployment.
"""
import json, collections, os
from dataclasses import replace
from itertools import product
import numpy as np
from scipy.special import softmax, expit
from scipy.optimize import minimize_scalar
from scipy.special import logsumexp
from sklearn.svm import LinearSVC
from sklearn.linear_model import LogisticRegression
from .phase10 import prepare, write
from .features import analyze, FeatureEngine
from .models import Scores
from .contracts import Department
from .routing import assess, decide, Policy
from .calibration import evaluate

def temperatures(d,e,rows,classes):
    ii=np.array([i for i,r in enumerate(rows) if r.eligible])
    y=np.array([classes.index(rows[i].department.value) for i in ii])
    elig=np.array([int(r.eligible) for r in rows])
    def ld(logt):
        z=d[ii]/np.exp(logt)
        return float(np.mean(logsumexp(z,axis=1)-z[np.arange(len(ii)),y]))
    def le(logt):
        z=e/np.exp(logt)
        return float(np.mean(np.logaddexp(0,z)-elig*z))
    return tuple(float(np.exp(minimize_scalar(l,bounds=(-3,3),method="bounded").x)) for l in (ld,le))

def scores(d,e,classes,td,te):
    return [Scores(dict(zip(map(Department,classes),map(float,p))),float(q)) for p,q in zip(softmax(d/td,axis=1),expit(e/te))]
def raw_metrics(rows,ss):
    n=collections.Counter(); correct=collections.Counter()
    for r,s in zip(rows,ss):
        if r.eligible:
            n[r.department.value]+=1
            correct[r.department.value]+=int(max(s.departments,key=s.departments.get)==r.department)
    return {"n":sum(n.values()),"correct":sum(correct.values()),"per_department":{k:{"correct":correct[k],"n":n[k]} for k in n}}
def choose(rows,aa,ss,fallback):
    best=None
    # Threshold selection on the probability/development partition only; fresh dev is not consulted.
    # A failed gate is a failed gate, even if the best exploratory result looks promising.
    for t,m,q in product((.25,.35,.5,.65,.8,.9,.95),(.01,.05,.15,.25,.4),(.35,.5,.7,.85,.95)):
        p=Policy(dict.fromkeys(Department,t),dict.fromkeys(Department,m),q,calibrated=True,allow_fallback=fallback)
        metric=evaluate(rows,[decide(a,s,p) for a,s in zip(aa,ss)])
        gate=metric.accuracy==1. and metric.review_recall==1. and metric.wrong_routes==0
        # Report maximum valid-single performance among configurations with no incorrect routes;
        # also retain unconstrained diagnostic frontier separately.
        rank=(gate,metric.wrong_routes+metric.missed_reviews==0,metric.correct,-metric.wrong_routes-metric.missed_reviews,t,m,q)
        if best is None or rank>best[0]: best=(rank,p,metric)
    return best

def main():
    data=prepare()
    tr,cal,dev=(data[k] for k in ("train","cal","fresh_synthetic"))
    analyses=[[analyze(r.text) for r in rows] for rows in (tr,cal,dev)]
    fe=FeatureEngine().fit(analyses[0])
    X=[fe.transform(a) for a in analyses]
    textdim=len(fe.raw.vocabulary_)+len(fe.normalized.vocabulary_)+len(fe.words.vocabulary_)
    idx=np.array([i for i,r in enumerate(tr) if r.eligible])
    labels=[tr[i].department.value for i in idx]
    elig=[int(r.eligible) for r in tr]
    candidates=[]
    for block,c,balance in product(("hybrid","text_only"),(.25,1.,4.),(None,"balanced")):
        xx=X if block=="hybrid" else [x[:,:textdim] for x in X]
        m=LinearSVC(C=c,class_weight=balance,random_state=0,max_iter=5000).fit(xx[0][idx],labels)
        em=LogisticRegression(C=c,class_weight=balance,max_iter=2000,random_state=0).fit(xx[0],elig)
        dc,ec=m.decision_function(xx[1]),em.decision_function(xx[1])
        td,te=temperatures(dc,ec,cal,list(m.classes_))
        sc=scores(dc,ec,m.classes_,td,te)
        calraw=raw_metrics(cal,sc)
        candidates.append((calraw["correct"],block,c,balance,m,em,td,te,calraw,sc,xx))
        print("SCAR_REFINEMENT_CANDIDATE "+json.dumps({"block":block,"C":c,"balance":balance,"cal_raw":calraw}),flush=True)
    candidates.sort(key=lambda x:(x[0],x[1]=="hybrid",-x[2],x[3] is None),reverse=True)
    # Choose by calibration raw accuracy, not fresh dev. Compare only this selected model there.
    _,block,c,balance,m,em,td,te,calraw,sc,xx=candidates[0]
    sd=scores(m.decision_function(xx[2]),em.decision_function(xx[2]),m.classes_,td,te)
    report={"selected_on_calibration":{"block":block,"C":c,"balance":balance,"raw":calraw},"fresh_dev_raw":raw_metrics(dev,sd),"fallback_experiments":[],"research_only":True}
    for fallback in (False,True):
        rank,p,metrics=choose(cal,analyses[1],sc,fallback)
        exploratory=evaluate(dev,[decide(a,s,p) for a,s in zip(analyses[2],sd)])
        actual=evaluate(dev,[decide(a,s,replace(p,calibrated=bool(rank[0]))) for a,s in zip(analyses[2],sd)])
        report["fallback_experiments"].append({"allow_incomplete_fallback":fallback,"calibration_gate":bool(rank[0]),"calibration":metrics.__dict__,"fresh_dev_exploratory":exploratory.__dict__,"fresh_dev_fail_closed":actual.__dict__,"thresholds":{"p":next(iter(p.department_thresholds.values())),"margin":next(iter(p.margins.values())),"eligibility":p.eligibility_threshold}})
    write("refinement",report)
    print("SCAR_REFINEMENT_RESULT "+json.dumps(report),flush=True)

if __name__=="__main__": main()
