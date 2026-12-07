"""Comparable exact routing, abstention, missed/extra department and review metrics."""
import argparse,json,itertools
from pathlib import Path
from collections import defaultdict,Counter
DEPTS=["kelectric","kmc","kwsc","ssgc","sswmb","sbca"]
def calculate(out,model):
    def fresh():return Counter(total=0,correct=0,auto=0,correct_auto=0,review_required=0,review_detected=0,false_review=0,extra=0,missed=0,unsafe_auto=0,over_two=0)
    stats=defaultdict(fresh);confusion=defaultdict(Counter);labels=defaultdict(Counter);failures=defaultdict(list)
    with (out/"stress.jsonl").open(encoding="utf-8") as rs,(out/f"{model}_predictions.jsonl").open() as ps:
        for rl,pl in itertools.zip_longest(rs,ps):
            assert rl is not None and pl is not None,"length mismatch"
            r,p=json.loads(rl),json.loads(pl);assert r["id"]==p["id"]
            actual=set(p["departments"]);expected=set(r["expected"]);review=bool(p["review"]);required=bool(r["review"])
            assert all(d in DEPTS for d in actual)
            exact=review if required else not review and actual==expected
            groups=["all","bucket:"+r["bucket"],"style:"+r["style"]]
            if r["bucket"]=="single":
                d=next(iter(expected));groups+=["single:"+d];confusion[d]["review" if review else "+".join(sorted(actual)) or "empty"]+=1
            for g in groups:
                s=stats[g];s["total"]+=1;s["correct"]+=exact;s["auto"]+=not review;s["correct_auto"]+=exact and not review
                s["review_required"]+=required;s["review_detected"]+=required and review;s["false_review"]+=not required and review
                s["extra"]+=not required and not review and bool(actual-expected)
                s["missed"]+=not required and bool(expected-actual)
                s["unsafe_auto"]+=required and not review
                s["over_two"]+=not review and len(actual)>2
            if not required:
                for d in DEPTS:
                    labels[d]["tp"]+=d in actual and d in expected
                    labels[d]["fp"]+=d in actual and d not in expected
                    labels[d]["fn"]+=d not in actual and d in expected
            if not exact and len(failures[r["bucket"]])<12:
                failures[r["bucket"]].append({"id":r["id"],"text":r["text"],"expected":r["expected"],"review_required":required,"prediction":p})
    assert stats["all"]["total"]==136000
    def rate(s,n,d):return round(s[n]/s[d]*100,4) if s[d] else None
    result={}
    for k,s in stats.items():
        result[k]={**s,"decision_accuracy_pct":rate(s,"correct","total"),"auto_precision_pct":rate(s,"correct_auto","auto"),"coverage_pct":rate(s,"auto","total"),"review_recall_pct":rate(s,"review_detected","review_required"),"false_review_pct":round(s["false_review"]/max(1,s["total"]-s["review_required"])*100,4)}
    per_dept={}
    for d,l in labels.items():
        p=l["tp"]/max(1,l["tp"]+l["fp"]);r=l["tp"]/max(1,l["tp"]+l["fn"])
        per_dept[d]={**l,"precision":p,"recall":r,"f1":2*p*r/max(1e-12,p+r)}
    return {"groups":result,"per_label":per_dept,"single_confusion":confusion,"runtime":json.loads((out/f"{model}_runtime.json").read_text()),"failures":failures}
def main(out):
    reports={m:calculate(out,m) for m in ("run004","v44")}
    (out/"report.json").write_text(json.dumps(reports,ensure_ascii=False,indent=2))
    summary={m:{k:v for k,v in r["groups"].items() if not k.startswith("style:")} for m,r in reports.items()}
    print("V45_SUMMARY",json.dumps(summary,separators=(",",":")),flush=True)
    print("V45_STYLES",json.dumps({m:{k:v["decision_accuracy_pct"] for k,v in r["groups"].items() if k.startswith("style:")} for m,r in reports.items()}),flush=True)
    print("V45_RUNTIME",json.dumps({m:r["runtime"] for m,r in reports.items()}),flush=True)
    # A completed test workflow means testing succeeded, not that the model met quality goals.
    for m,r in reports.items():
        print(m,"release_gate",json.dumps({"single_99":r["groups"]["bucket:single"]["decision_accuracy_pct"]>=99,"dual_95":r["groups"]["bucket:dual"]["decision_accuracy_pct"]>=95,"review_98":r["groups"]["all"]["review_recall_pct"]>=98,"no_over_two":r["groups"]["all"]["over_two"]==0}))
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--out",type=Path,required=True);main(p.parse_args().out)
