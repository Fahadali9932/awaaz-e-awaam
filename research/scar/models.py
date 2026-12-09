"""From-scratch classical classifiers; fit only when explicitly called."""
from dataclasses import dataclass
import math
from .contracts import Department
from .features import analyze, FeatureEngine

@dataclass(frozen=True)
class Example:
    text: str
    department: Department | None
    eligible: bool
    family: str
    def __post_init__(self):
        if not self.text.strip() or not self.family.strip(): raise ValueError("text and family required")
        if self.eligible != (self.department is not None): raise ValueError("eligible rows require exactly one department")

def validate_partitions(*partitions):
    families=set(); texts=set()
    for partition in partitions:
        f={r.family for r in partition}
        t={" ".join(r.text.casefold().split()) for r in partition}
        if f&families or t&texts: raise ValueError("partition leakage")
        if len(t)!=len(partition): raise ValueError("duplicate texts within partition")
        families|=f; texts|=t

@dataclass(frozen=True)
class Scores:
    departments: dict[Department,float]
    eligibility: float
    def __post_init__(self):
        if set(self.departments)!=set(Department): raise ValueError("six scores required")
        values=list(self.departments.values())+[self.eligibility]
        if not all(math.isfinite(v) and 0<=v<=1 for v in values): raise ValueError("invalid score")
        if abs(sum(self.departments.values())-1)>1e-6: raise ValueError("department scores must sum to one")

class ClassicalModels:
    """Dept head uses valid singles only; eligibility head uses all labeled training rows.
    No in-sample department probabilities are used as eligibility features.
    """
    def __init__(self,kind="logistic",regularization=1.):
        if kind not in ("logistic","nb","svm"): raise ValueError("unknown classifier")
        if regularization<=0: raise ValueError("positive regularization required")
        self.kind=kind; self.regularization=regularization
        self.features=FeatureEngine(); self.fitted=False
        self.train_examples=()
    def fit(self,rows):
        import numpy as np
        from sklearn.linear_model import LogisticRegression
        from sklearn.naive_bayes import MultinomialNB
        from sklearn.svm import LinearSVC
        rows=tuple(rows); validate_partitions(rows)
        self.fitted=False
        if {r.department for r in rows if r.eligible}!=set(Department) or {r.eligible for r in rows}!={True,False}: raise ValueError("all departments and eligibility classes required")
        a=[analyze(r.text) for r in rows]
        X=self.features.fit(a).transform(a)
        idx=np.array([i for i,r in enumerate(rows) if r.eligible])
        if self.kind=="logistic": self.department=LogisticRegression(C=self.regularization,max_iter=2000,random_state=0)
        elif self.kind=="nb": self.department=MultinomialNB(alpha=self.regularization)
        else: self.department=LinearSVC(C=self.regularization,random_state=0)
        self.department.fit(X[idx],[rows[i].department.value for i in idx])
        self.eligibility=LogisticRegression(C=self.regularization,max_iter=2000,random_state=0)
        self.eligibility.fit(X,[int(r.eligible) for r in rows])
        self.train_examples=rows; self.fitted=True
        return self
    def logits(self,analyses):
        import numpy as np
        if not self.fitted: raise RuntimeError("untrained classifier")
        X=self.features.transform(analyses)
        if self.kind=="nb": d=self.department.predict_log_proba(X)
        else: d=self.department.decision_function(X)
        # Eligibility head's class order is 0,1.
        return np.asarray(d),np.asarray(self.eligibility.decision_function(X))
    def scores(self,analyses,department_temperature=1.,eligibility_temperature=1.):
        import numpy as np
        from scipy.special import softmax, expit
        if department_temperature<=0 or eligibility_temperature<=0: raise ValueError("positive temperature required")
        d,e=self.logits(analyses)
        pd=softmax(d/department_temperature,axis=1)
        pe=expit(e/eligibility_temperature)
        return [Scores({Department(k):float(v) for k,v in zip(self.department.classes_,p)},float(q)) for p,q in zip(pd,pe)]
