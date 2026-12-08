"""V51 Phase A contracts: explicit issue graph, provenance and conservative routing.
Pure Python; no training, network or production integration."""
from dataclasses import dataclass,field,asdict
from enum import Enum
from typing import Optional
import hashlib,json,re
DEPARTMENTS=("kelectric","kmc","kwsc","ssgc","sswmb","sbca")
class State(str,Enum):
    ACTIVE="active"
    NEGATED="negated"
    RESOLVED="resolved"
    CONSEQUENCE="consequence"
    UNCERTAIN="uncertain"
    OUT_OF_SCOPE="out_of_scope"
    CONTEXT="context"
class Relation(str,Enum):
    ROOT="root"
    INDEPENDENT="independent"
    CONSEQUENCE="consequence"
    HISTORICAL="historical"
    CONFLICT="conflict"
    CONTEXT="context"
class Source(str,Enum):
    HUMAN_VERIFIED="human_verified"
    SYNTHETIC_ANNOTATED="synthetic_annotated"
    FINAL_LABEL_ONLY="final_label_only"
class Partition(str,Enum):
    DIAGNOSTIC="diagnostic"
    TRAIN="train"
    CALIBRATION="calibration"
    LOCKED_TEST="locked_test"
def digest(value):
    return hashlib.sha256(json.dumps(value,sort_keys=True,ensure_ascii=False,separators=(",",":")).encode()).hexdigest()
def normalized(text):
    return re.sub(r"[^\w]+"," ",text.casefold()).strip()
@dataclass(frozen=True)
class Issue:
    id:str
    start:int
    end:int
    text:str
    department:Optional[str]
    state:State
    relation:Relation
    entity:Optional[str]=None
    fault:Optional[str]=None
    parent:Optional[str]=None
    confidence:float=1.
    evidence:tuple=()
    def __post_init__(self):
        if not self.id or self.start<0 or self.end<=self.start:raise ValueError("invalid issue coordinates")
        if self.department is not None and self.department not in DEPARTMENTS:raise ValueError("invalid department")
        if not 0<=self.confidence<=1:raise ValueError("invalid confidence")
        if self.state==State.ACTIVE and self.department is None:raise ValueError("active issue requires department")
@dataclass(frozen=True)
class Graph:
    text:str
    issues:tuple
    model_version:str
    def __post_init__(self):
        ids={i.id for i in self.issues}
        if len(ids)!=len(self.issues):raise ValueError("duplicate issue id")
        ordered=sorted(self.issues,key=lambda i:i.start)
        end=0
        for i in ordered:
            if i.start<end or i.end>len(self.text) or self.text[i.start:i.end]!=i.text:raise ValueError("invalid or overlapping issue span")
            end=i.end
            if i.parent is not None and (i.parent not in ids or i.parent==i.id):raise ValueError("invalid parent")
        parents={i.id:i.parent for i in self.issues}
        for id in parents:
            seen=set();p=id
            while p is not None:
                if p in seen:raise ValueError("cyclic issue relation")
                seen.add(p);p=parents[p]
    def record(self):return asdict(self)
@dataclass(frozen=True)
class Decision:
    departments:tuple
    review:bool
    reason:str
    candidates:tuple=()
    evidence_ids:tuple=()
    def __post_init__(self):
        if len(set(self.departments))!=len(self.departments) or len(self.departments)>2:raise ValueError("invalid department count")
        if any(d not in DEPARTMENTS for d in self.departments+self.candidates):raise ValueError("invalid department")
        if self.review and self.departments:raise ValueError("review cannot route automatically")
        if not self.review and not self.departments:raise ValueError("automatic routing requires department")
def route(graph,min_confidence=.75):
    active=[i for i in graph.issues if i.state==State.ACTIVE and i.relation!=Relation.CONSEQUENCE]
    departments=tuple(sorted({i.department for i in active}))
    ids=tuple(i.id for i in active)
    def review(reason):return Decision((),True,reason,departments,ids)
    if len(departments)>2:return review("MORE_THAN_TWO_ACTIVE_DEPARTMENTS")
    if any(i.state==State.UNCERTAIN or i.relation==Relation.CONFLICT for i in graph.issues):return review("UNRESOLVED_CONTRADICTION")
    if any(i.state==State.OUT_OF_SCOPE for i in graph.issues):return review("OUT_OF_SCOPE_OR_MIXED_SCOPE")
    if any(i.state==State.CONSEQUENCE and not i.parent for i in graph.issues):return review("UNLINKED_CONSEQUENCE")
    if any(i.relation==Relation.CONSEQUENCE and i.state==State.ACTIVE for i in graph.issues):return review("INCONSISTENT_STATE_RELATION")
    if not departments:return review("NO_VERIFIED_ACTIVE_FAULT")
    if any(i.confidence<min_confidence or not i.entity or not i.fault for i in active):return review("INSUFFICIENT_ACTIVE_EVIDENCE")
    return Decision(departments,False,"VERIFIED_ACTIVE_FAULTS",departments,ids)
@dataclass(frozen=True)
class Case:
    id:str
    text:str
    expected:Decision
    source:Source
    partition:Partition
    graph:Optional[Graph]=None
    scenario_family:Optional[str]=None
    def __post_init__(self):
        if not self.id or not self.text.strip():raise ValueError("missing case id or text")
        if self.graph and self.graph.text!=self.text:raise ValueError("graph/text mismatch")
        if self.source==Source.FINAL_LABEL_ONLY and self.graph:raise ValueError("label-only provenance cannot assert graph truth")
    @property
    def text_hash(self):return digest(normalized(self.text))
    @property
    def label_hash(self):return digest({"expected":asdict(self.expected),"graph":self.graph.record() if self.graph else None,"source":self.source.value})
def from_annotated(row,partition=Partition.DIAGNOSTIC):
    """Convert trusted corpus annotations, not predicted outputs, to a graph.
    Entity/fault strings absent in older data remain unknown, not invented."""
    text=row["text"];pos=0;issues=[];root=None
    for n,s in enumerate(row.get("spans",[])):
        start=text.find(s["text"],pos)
        if start<0:raise ValueError("unaligned annotation")
        end=start+len(s["text"]);pos=end
        state=State(s["state"]);rel=Relation(s.get("relation","root"))
        id=f"i{n}";parent=root if rel==Relation.CONSEQUENCE else None
        issue=Issue(id,start,end,s["text"],s.get("dept"),state,rel,s.get("entity"),s.get("fault"),parent)
        if state==State.ACTIVE and root is None:root=id
        issues.append(issue)
    graph=Graph(text,tuple(issues),"annotation") if issues else None
    review=bool(row["review"]);expected=Decision(() if review else tuple(sorted(row["expected"])),review,"ANNOTATED_EXPECTED",tuple(sorted(row["expected"])))
    return Case(row["id"],text,expected,Source.SYNTHETIC_ANNOTATED if graph else Source.FINAL_LABEL_ONLY,partition,graph,row.get("scenario_family"))
