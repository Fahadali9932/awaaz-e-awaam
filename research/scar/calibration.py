"""Held-out temperature fitting and policy selection. No dataset is loaded automatically."""
from dataclasses import dataclass, replace
from itertools import product
from .contracts import Department
from .models import validate_partitions
from .features import analyze
from .routing import Policy, decide

@dataclass(frozen=True)
class Metrics:
    singles: int
    correct: int
    wrong_routes: int
    false_reviews: int
    boundary: int
    missed_reviews: int
    @property
    def accuracy(self): return self.correct/max(1,self.singles)
    @property
    def review_recall(self): return 1-self.missed_reviews/max(1,self.boundary)

def evaluate(rows,decisions):
    if len(rows)!=len(decisions): raise ValueError("length mismatch")
    singles=sum(r.eligible for r in rows)
    correct=sum(r.eligible and d.department==r.department for r,d in zip(rows,decisions))
    wrong=sum(r.eligible and d.department is not None and d.department!=r.department for r,d in zip(rows,decisions))
    false_review=sum(r.eligible and d.review for r,d in zip(rows,decisions))
    missed=sum(not r.eligible and not d.review for r,d in zip(rows,decisions))
    return Metrics(singles,correct,wrong,false_review,len(rows)-singles,missed)

def calibrate(models,probability_rows,policy_rows,*,min_single_accuracy=1.,min_review_recall=1.,allow_fallback=False):
    """Separate temperature and threshold partitions; default exact design gate.
    Policy remains uncalibrated when no candidate meets the requested gate.
    Calibration is not independent release verification.
    """
    import numpy as np
    from scipy.optimize import minimize_scalar
    from scipy.special import logsumexp
    if not models.fitted: raise RuntimeError("untrained classifier")
    p_rows=tuple(probability_rows); t_rows=tuple(policy_rows)
    validate_partitions(models.train_examples,p_rows,t_rows)
    for rs in (p_rows,t_rows):
        if {r.department for r in rs if r.eligible}!=set(Department) or not any(not r.eligible for r in rs): raise ValueError("all six departments and boundaries required")
    a=[analyze(r.text) for r in p_rows]
    d,e=models.logits(a)
    ii=np.array([i for i,r in enumerate(p_rows) if r.eligible])
    classes=list(models.department.classes_)
    yy=np.array([classes.index(p_rows[i].department.value) for i in ii])
    y=np.array([int(r.eligible) for r in p_rows])
    def loss_d(logt):
        z=d[ii]/np.exp(logt)
        return float(np.mean(logsumexp(z,axis=1)-z[np.arange(len(ii)),yy]))
    def loss_e(logt):
        z=e/np.exp(logt)
        return float(np.mean(np.logaddexp(0,z)-y*z))
    td=float(np.exp(minimize_scalar(loss_d,bounds=(-3,3),method="bounded").x))
    te=float(np.exp(minimize_scalar(loss_e,bounds=(-3,3),method="bounded").x))
    analyses=[analyze(r.text) for r in t_rows]
    scores=models.scores(analyses,td,te)
    best=None
    # Shared-threshold seed grid. Department-specific tuning is a future extension.
    for t,m,q in product((.35,.5,.65,.8,.9,.95),(.05,.15,.25,.4),(.5,.7,.85,.95)):
        policy=Policy(dict.fromkeys(Department,t),dict.fromkeys(Department,m),q,td,te,True,allow_fallback)
        metrics=evaluate(t_rows,[decide(a,s,policy) for a,s in zip(analyses,scores)])
        ok=metrics.accuracy>=min_single_accuracy and metrics.review_recall>=min_review_recall and metrics.wrong_routes==0
        rank=(ok,metrics.correct,-metrics.missed_reviews,-metrics.wrong_routes,t,m,q)
        if best is None or rank>best[0]: best=(rank,policy,metrics)
    rank,policy,metrics=best
    return replace(policy,calibrated=bool(rank[0])),metrics
