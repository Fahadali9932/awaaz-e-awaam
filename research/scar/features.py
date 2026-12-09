"""Sparse feature extraction; vocabulary and IDF are learned only on training rows."""
from dataclasses import dataclass
import re
from .lexical import normalize, canonical_text
from .contextual import parse
from .inference import infer
from .ontology import CONCEPTS
from .contracts import TokenState, Ownership, Assertion, TimeState, Certainty, Relation

# Narrow deterministic masking, not a comprehensive PII detector.
# Preserve string length for source traceability. Do not expose raw text in features.
_PII=re.compile(r"\b\d{5}-\d{7}-\d\b|\b(?:\+?92[- ]?|0)3\d{2}[- ]?\d{7}\b|\b[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}\b",re.I)
def mask_text(text):
    return _PII.sub(lambda m:" "*len(m.group()),text)

@dataclass(frozen=True)
class Analysis:
    masked: str
    lexical: object
    semantic: object

def analyze(text):
    masked=mask_text(text)
    lex=normalize(masked)
    return Analysis(masked,lex,infer(lex,parse(lex)))

def semantic_features(a):
    out={}
    for f in a.semantic.issues:
        for c in f.concepts:
            out["entity="+c]=1.
            for fault in f.faults:
                out["pair="+c+"/"+fault]=1.
                if f.actionable: out["active_pair="+c+"/"+fault]=1.
            if c in CONCEPTS and f.actionable:
                out["active_dept="+CONCEPTS[c].department.value]=1.
        for fault in f.faults: out["fault="+fault]=1.
        for attr in ("assertion","time","certainty","ownership","claim_source"):
            out[attr+"="+getattr(f,attr).value]=1.
        for r in f.rules: out["rule="+r]=1.
    for r in a.semantic.relations: out["relation="+r.kind.value]=1.
    n=max(1,len(a.lexical.tokens))
    out["unknown_fraction"]=sum(t.state is TokenState.UNKNOWN for t in a.lexical.tokens)/n
    out["ambiguous_fraction"]=sum(t.state is TokenState.AMBIGUOUS for t in a.lexical.tokens)/n
    out["incomplete"]=float(a.semantic.incomplete)
    out["safety"]=float(a.semantic.safety)
    out["active_issue_count"]=float(min(5,sum(f.actionable for f in a.semantic.issues)))
    return out

class FeatureEngine:
    def __init__(self):
        from sklearn.feature_extraction.text import TfidfVectorizer
        from sklearn.feature_extraction import DictVectorizer
        self.raw=TfidfVectorizer(analyzer="char",ngram_range=(2,5),sublinear_tf=True,dtype="float64")
        self.normalized=TfidfVectorizer(analyzer="char",ngram_range=(2,5),sublinear_tf=True,dtype="float64")
        self.words=TfidfVectorizer(analyzer="word",ngram_range=(1,3),token_pattern=r"(?u)\b\w+\b",sublinear_tf=True,dtype="float64")
        self.semantic=DictVectorizer()
        self.fitted=False
    def _parts(self, analyses):
        return ([a.masked or "__empty__" for a in analyses],
                [canonical_text(a.lexical) or "__empty__" for a in analyses],
                [semantic_features(a) for a in analyses])
    def fit(self,analyses):
        r,n,s=self._parts(analyses)
        self.raw.fit(r); self.normalized.fit(n); self.words.fit(n); self.semantic.fit(s)
        self.fitted=True
        return self
    def transform(self,analyses):
        from scipy.sparse import hstack
        if not self.fitted: raise RuntimeError("feature engine unfitted")
        r,n,s=self._parts(analyses)
        return hstack((self.raw.transform(r),self.normalized.transform(n),self.words.transform(n),self.semantic.transform(s)),format="csr")
