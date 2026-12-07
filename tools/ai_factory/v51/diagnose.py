"""Compare verified annotations with actual intermediate traces.
A wrong final label alone cannot establish the internal cause of an error."""
from dataclasses import dataclass,asdict
from contracts import Case,Graph,Decision,State,Relation
@dataclass(frozen=True)
class Error:
    component:str
    code:str
    expected:object
    observed:object
    issue_id:str|None=None
    attribution:str="verified_output_difference"
    def record(self):return asdict(self)
def overlap(a,b):
    common=max(0,min(a.end,b.end)-max(a.start,b.start))
    return common/max(a.end-a.start,b.end-b.start)
def diagnose(case:Case,pred:Decision,trace:Graph|None=None):
    if trace and trace.text!=case.text:raise ValueError("trace must belong to case")
    errors=[]
    expected=set(case.expected.departments);actual=set(pred.departments)
    if case.expected.review!=pred.review:
        errors.append(Error("decision","MISSED_REVIEW" if case.expected.review else "UNNECESSARY_REVIEW",case.expected.review,pred.review))
    if not case.expected.review:
        if expected-actual:errors.append(Error("decision","MISSING_DEPARTMENT",sorted(expected-actual),sorted(actual)))
        if actual-expected:errors.append(Error("decision","EXTRA_DEPARTMENT",sorted(expected),sorted(actual-expected)))
    if case.graph is None or trace is None:
        if errors:errors.append(Error("diagnosis","INTERMEDIATE_TRACE_UNAVAILABLE",bool(case.graph),bool(trace),attribution="unattributed"))
        return errors
    # Match by span overlap, not department, so a wrong department is detectable.
    truth=[i for i in case.graph.issues if i.state!=State.CONTEXT]
    observed=[i for i in trace.issues if i.state!=State.CONTEXT]
    candidates=sorted([(overlap(a,b),a.id,b.id) for a in truth for b in observed if overlap(a,b)>=.30],reverse=True)
    matched={};used=set()
    for w,a,b in candidates:
        if a not in matched and b not in used:matched[a]=b;used.add(b)
    byid={i.id:i for i in observed}
    for a in truth:
        if a.id not in matched:
            errors.append(Error("segmentation","MISSING_ISSUE",a.text,None,a.id,"annotation_trace_comparison"));continue
        b=byid[matched[a.id]]
        if overlap(a,b)<.70:errors.append(Error("segmentation","SPAN_BOUNDARY",a.text,b.text,a.id,"annotation_trace_comparison"))
        for component,field,code in [("entity","entity","ENTITY_MISMATCH"),("fault","fault","FAULT_MISMATCH"),("department","department","DEPARTMENT_MISMATCH"),("state","state","ISSUE_STATE_MISMATCH"),("relationship","relation","RELATION_MISMATCH")]:
            expected=getattr(a,field);actual=getattr(b,field)
            if expected is not None and expected!=actual:errors.append(Error(component,code,expected,actual,a.id,"annotation_trace_comparison"))
        if a.parent and matched.get(a.parent)!=b.parent:errors.append(Error("relationship","PARENT_MISMATCH",matched.get(a.parent),b.parent,a.id,"annotation_trace_comparison"))
    for b in observed:
        if b.id not in used:errors.append(Error("segmentation","SPURIOUS_ISSUE",None,b.text,b.id,"annotation_trace_comparison"))
    return errors
def plan_categories(case,errors):
    """Final-label diagnosis supports hypotheses only; these do not become gold labels."""
    direct={e.component for e in errors if e.attribution=="annotation_trace_comparison"}
    if direct:return sorted(direct),"trace_supported"
    if errors:return ["decision"],"requires_component_annotation"
    return [],"no_observed_error"
