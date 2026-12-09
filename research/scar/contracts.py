"""SCAR V1 research-only public contracts; no trained model or serving dependency."""
from dataclasses import dataclass
from enum import Enum

class Department(str, Enum):
    KELECTRIC = "kelectric"
    KMC = "kmc"
    KWSC = "kwsc"
    SSGC = "ssgc"
    SSWMB = "sswmb"
    SBCA = "sbca"

class TokenState(str, Enum):
    EXACT = "exact"
    NORMALIZED = "normalized"
    PROTECTED = "protected"
    AMBIGUOUS = "ambiguous"
    UNKNOWN = "unknown"

class Assertion(str, Enum):
    AFFIRMED = "affirmed"
    DENIED = "denied"
    CONDITIONAL = "conditional"
    CONFLICTING = "conflicting"

class TimeState(str, Enum):
    CURRENT = "current"
    HISTORICAL = "historical"
    RESOLVED = "resolved"
    RECURRING = "recurring"
    UNKNOWN = "unknown"

class Certainty(str, Enum):
    REPORTED = "explicitly_reported"
    INFERRED = "supported_inference"
    SUSPECTED = "suspected"
    UNRESOLVED = "unresolved"

class Ownership(str, Enum):
    UTILITY = "utility"
    MUNICIPAL = "municipal"
    PRIVATE = "private"
    UNKNOWN = "unknown"

class ClaimSource(str, Enum):
    CITIZEN = "citizen"
    THIRD_PARTY = "third_party"
    UNKNOWN = "unknown"

class Relation(str, Enum):
    AND = "and"
    OR = "or"
    CAUSE = "cause"
    CONTRAST = "contrast"

class Reason(str, Enum):
    ROUTE_EXPLICIT = "ROUTE_EXPLICIT"
    ROUTE_IMPLICIT = "ROUTE_IMPLICIT"
    ROUTE_STATISTICAL = "ROUTE_STATISTICAL"
    REVIEW_AMBIGUITY = "REVIEW_AMBIGUITY"
    REVIEW_NO_ACTIVE_FAULT = "REVIEW_NO_ACTIVE_FAULT"
    REVIEW_MULTI_DEPARTMENT = "REVIEW_MULTI_DEPARTMENT"
    REVIEW_OUT_OF_SCOPE = "REVIEW_OUT_OF_SCOPE"
    REVIEW_CONTRADICTION = "REVIEW_CONTRADICTION"
    REVIEW_LOW_CONFIDENCE = "REVIEW_LOW_CONFIDENCE"
    REVIEW_INTERNAL_ERROR = "REVIEW_INTERNAL_ERROR"
    REVIEW_UNCALIBRATED = "REVIEW_UNCALIBRATED"

@dataclass(frozen=True)
class Span:
    start: int
    end: int
    def __post_init__(self):
        if not 0 <= self.start < self.end:
            raise ValueError("nonempty half-open source span required")
    def extract(self, source: str) -> str:
        if self.end > len(source):
            raise ValueError("span exceeds source length")
        return source[self.start:self.end]

@dataclass(frozen=True)
class Token:
    span: Span
    original: str
    canonical: str
    state: TokenState
    alternatives: tuple[str, ...] = ()
    rule: str = ""
    def __post_init__(self):
        if not self.original or not self.canonical:
            raise ValueError("empty token")
        if len(self.original) != self.span.end - self.span.start:
            raise ValueError("source length mismatch")
        if self.state is TokenState.AMBIGUOUS and len(set(self.alternatives)) < 2:
            raise ValueError("ambiguous tokens need alternatives")
        if self.state is TokenState.UNKNOWN and self.original != self.canonical:
            raise ValueError("unknown tokens must be preserved")

@dataclass(frozen=True)
class LexicalResult:
    source: str
    tokens: tuple[Token, ...]
    def __post_init__(self):
        for t in self.tokens:
            if t.span.extract(self.source) != t.original:
                raise ValueError("token provenance mismatch")
        # Overlap permitted for one-to-many segmentation, but never out of order.
        if any(a.span.start > b.span.start for a,b in zip(self.tokens,self.tokens[1:])):
            raise ValueError("tokens out of source order")

@dataclass(frozen=True)
class FaultFrame:
    issue_id: str
    concepts: tuple[str, ...]
    faults: tuple[str, ...]
    assertion: Assertion
    time: TimeState
    certainty: Certainty
    ownership: Ownership
    evidence: tuple[Span, ...]
    location: str = ""
    claim_source: ClaimSource = ClaimSource.UNKNOWN
    safety: bool = False
    rules: tuple[str, ...] = ()
    alternatives: tuple[str, ...] = ()
    def __post_init__(self):
        if not self.issue_id or not self.evidence:
            raise ValueError("issue ID and source evidence required")
        if any(not x.startswith("F") or not x[1:].isdigit() or not 1 <= int(x[1:]) <= 24 for x in self.faults):
            raise ValueError("invalid fault ID")
    @property
    def actionable(self) -> bool:
        return (self.assertion is Assertion.AFFIRMED
                and self.time in (TimeState.CURRENT, TimeState.RECURRING)
                and self.certainty in (Certainty.REPORTED, Certainty.INFERRED))

@dataclass(frozen=True)
class IssueRelation:
    source_id: str
    target_id: str
    kind: Relation
    evidence: tuple[Span, ...]
    def __post_init__(self):
        if not self.source_id or not self.target_id or self.source_id == self.target_id or not self.evidence:
            raise ValueError("distinct issue IDs and evidence required")

@dataclass(frozen=True)
class SemanticResult:
    issues: tuple[FaultFrame, ...]
    relations: tuple[IssueRelation, ...] = ()
    incomplete: bool = False
    def __post_init__(self):
        ids = {i.issue_id for i in self.issues}
        if len(ids) != len(self.issues):
            raise ValueError("duplicate issue ID")
        if any(r.source_id not in ids or r.target_id not in ids for r in self.relations):
            raise ValueError("relation refers to unknown issue")
    @property
    def safety(self) -> bool:
        return any(i.safety for i in self.issues)

@dataclass(frozen=True)
class Decision:
    department: Department | None
    reason: Reason
    safety: bool = False
    version: str = "SCAR-V1"
    def __post_init__(self):
        if self.reason.value.startswith("ROUTE_") != (self.department is not None):
            raise ValueError("decision and reason disagree")
    @property
    def review(self) -> bool:
        return self.department is None
