"""Single-route policy. Uncalibrated models never authorize automatic routing."""
from dataclasses import dataclass
from .contracts import *
from .ontology import candidate_department, CONCEPTS
from .features import analyze

@dataclass(frozen=True)
class Evidence:
    supported: frozenset[Department]
    block: Reason | None
    fallback: bool

def assess(semantic):
    supported=set()
    unresolved=False
    for f in semantic.issues:
        if f.assertion is Assertion.CONFLICTING: return Evidence(frozenset(),Reason.REVIEW_CONTRADICTION,False)
        if f.certainty in (Certainty.SUSPECTED,Certainty.UNRESOLVED): unresolved=True
        if not f.actionable: continue
        for c in f.concepts:
            for fault in f.faults:
                d=candidate_department(c,fault,f.ownership)
                if d is not None: supported.add(d)
    # Alternative claims are not confirmed independent faults.
    if any(r.kind is Relation.OR for r in semantic.relations):
        return Evidence(frozenset(supported),Reason.REVIEW_AMBIGUITY,False)
    if any(r.kind is Relation.CAUSE for r in semantic.relations):
        # V1 deliberately does not determine causal ownership across departments.
        return Evidence(frozenset(supported),Reason.REVIEW_AMBIGUITY,False)
    if len(supported)>1: return Evidence(frozenset(supported),Reason.REVIEW_MULTI_DEPARTMENT,False)
    if unresolved: return Evidence(frozenset(supported),Reason.REVIEW_AMBIGUITY,False)
    if any(f.actionable and f.ownership is Ownership.PRIVATE and not any(c.startswith("B") for c in f.concepts) for f in semantic.issues):
        return Evidence(frozenset(supported),Reason.REVIEW_OUT_OF_SCOPE,False)
    if not supported and semantic.issues and all(not f.actionable for f in semantic.issues) and not semantic.incomplete:
        return Evidence(frozenset(),Reason.REVIEW_NO_ACTIVE_FAULT,False)
    if supported: return Evidence(frozenset(supported),None,False)
    return Evidence(frozenset(),None,True)

@dataclass(frozen=True)
class Policy:
    department_thresholds: dict[Department,float]
    margins: dict[Department,float]
    eligibility_threshold: float
    department_temperature: float = 1.
    eligibility_temperature: float = 1.
    calibrated: bool = False
    allow_fallback: bool = False
    def __post_init__(self):
        if set(self.department_thresholds)!=set(Department) or set(self.margins)!=set(Department): raise ValueError("all departments required")
        if not all(0<=v<=1 for v in list(self.department_thresholds.values())+list(self.margins.values())+[self.eligibility_threshold]): raise ValueError("invalid thresholds")
        if not self.department_temperature>0 or not self.eligibility_temperature>0: raise ValueError("invalid temperatures")

def decide(analysis,scores,policy):
    semantic=analysis.semantic
    def review(reason): return Decision(None,reason,semantic.safety)
    evidence=assess(semantic)
    if evidence.block: return review(evidence.block)
    if policy is None or not policy.calibrated or scores is None: return review(Reason.REVIEW_UNCALIBRATED)
    ranked=sorted(scores.departments.items(),key=lambda p:(-p[1],p[0].value))
    d,p=ranked[0]; margin=p-ranked[1][1]
    if evidence.supported and d not in evidence.supported: return review(Reason.REVIEW_CONTRADICTION)
    if evidence.fallback and not policy.allow_fallback: return review(Reason.REVIEW_AMBIGUITY)
    if p<policy.department_thresholds[d] or margin<=0 or margin<policy.margins[d] or scores.eligibility<policy.eligibility_threshold:
        return review(Reason.REVIEW_LOW_CONFIDENCE)
    reason=Reason.ROUTE_STATISTICAL if evidence.fallback else Reason.ROUTE_EXPLICIT if any(f.actionable and f.certainty is Certainty.REPORTED for f in semantic.issues) else Reason.ROUTE_IMPLICIT
    return Decision(d,reason,semantic.safety)

class SCAR:
    def __init__(self,models=None,policy=None):
        self.models=models; self.policy=policy
    def inspect(self,text):
        return analyze(text)
    def classify(self,text):
        try:
            a=self.inspect(text)
            p=self.policy
            scores=None
            if p is not None and p.calibrated and self.models is not None and self.models.fitted:
                scores=self.models.scores([a],p.department_temperature,p.eligibility_temperature)[0]
            return decide(a,scores,p)
        except Exception:
            # No exception details or raw complaint retained in citizen result.
            return Decision(None,Reason.REVIEW_INTERNAL_ERROR)
