"""Offline acceptance contract; fail closed on missing evidence or benchmark mismatch."""
import math
from contracts import DEPARTMENTS
BUCKETS=("single","dual","causal","causal_independent","negated","resolved","review_triple","review_vague","review_conflict","review_out_of_scope")
REQUIRED=("all",)+tuple("bucket:"+k for k in BUCKETS)+tuple("single:"+d for d in DEPARTMENTS)
TARGETS={"bucket:single":99,"bucket:dual":95,"bucket:causal":95,"bucket:negated":95,"bucket:resolved":95}
def verify_metrics(report):
    m=report["metrics"]
    for k in REQUIRED:
        v=m[k]
        if type(v["total"])!=int or v["total"]<=0 or type(v["correct"])!=int or not 0<=v["correct"]<=v["total"]:raise ValueError("invalid sample count: "+k)
        if not math.isfinite(v["accuracy_pct"]) or abs(v["accuracy_pct"]-100*v["correct"]/v["total"])>.001:raise ValueError("inconsistent accuracy: "+k)
    for k in ("auto_precision_pct","review_recall_pct","coverage_pct"):
        if not math.isfinite(m["all"][k]) or not 0<=m["all"][k]<=100:raise ValueError("invalid "+k)
    if type(m["all"]["over_two"])!=int or m["all"]["over_two"]<0:raise ValueError("invalid cap count")
    if sum(m["bucket:"+k]["total"] for k in BUCKETS)!=m["all"]["total"]:raise ValueError("bucket totals mismatch")
    if sum(m["single:"+d]["total"] for d in DEPARTMENTS)!=m["bucket:single"]["total"]:raise ValueError("department totals mismatch")
    if not math.isfinite(report["p95_ms"]) or report["p95_ms"]<0:raise ValueError("invalid latency")
    if not report["dataset_hash"] or not report["label_hash"]:raise ValueError("missing benchmark identity")
    return m
def compare(base,candidate,absolute=True,allowed_regression_pp=2.,precision_tolerance=1.,latency_limit=10.):
    try:
        a=verify_metrics(base);b=verify_metrics(candidate)
        for k in ("dataset_hash","label_hash","protocol"):
            if base[k]!=candidate[k]:raise ValueError("benchmark mismatch: "+k)
        if any(a[k]["total"]!=b[k]["total"] for k in REQUIRED):raise ValueError("sample count mismatch")
        diffs={k:b[k]["accuracy_pct"]-a[k]["accuracy_pct"] for k in REQUIRED}
        checks={"per_group_nonregression":min(diffs.values())>=-allowed_regression_pp,"precision_nonregression":b["all"]["auto_precision_pct"]>=a["all"]["auto_precision_pct"]-precision_tolerance,"review_nonregression":b["all"]["review_recall_pct"]>=a["all"]["review_recall_pct"]-allowed_regression_pp,"overall_improvement":diffs["all"]>0,"no_over_two":b["all"]["over_two"]==0,"latency":candidate["p95_ms"]<=latency_limit}
        if absolute:
            checks.update({k+"_target":b[k]["accuracy_pct"]>=v for k,v in TARGETS.items()})
            checks.update({"review_target":b["all"]["review_recall_pct"]>=98,"precision_target":b["all"]["auto_precision_pct"]>=98,"human_validation":candidate.get("human_verified_count",0)>=1000 and candidate.get("human_validation_passed") is True,"locked_test":candidate.get("partition")=="locked_test"})
        return {"passed":all(checks.values()),"checks":checks,"deltas_pp":diffs,"scope":"offline_only","absolute":absolute}
    except (KeyError,TypeError,ValueError) as e:return {"passed":False,"checks":{"valid_evidence":False},"reason":str(e),"scope":"offline_only","absolute":absolute}
