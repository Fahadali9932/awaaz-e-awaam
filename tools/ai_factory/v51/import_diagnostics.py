"""Phase A offline diagnostic: import historical V50 outputs, no fit or retraining."""
import argparse,json,hashlib
from pathlib import Path
from collections import Counter
from contracts import from_annotated,Decision,Partition
from registry import Registry
def read(path):
    with path.open(encoding="utf-8") as f:
        for line in f:yield json.loads(line)
def main(corpus,predictions,out):
    out.mkdir(parents=True,exist_ok=True)
    db=Registry(out/"mistakes.sqlite")
    preds={}
    for p in read(predictions):
        if p["id"] in preds:raise ValueError("duplicate prediction id")
        preds[p["id"]]=p
    counts=Counter();fails=Counter();seen=set()
    for row in read(corpus):
        case=from_annotated(row,Partition.DIAGNOSTIC)
        if case.id in seen:raise ValueError("duplicate case")
        seen.add(case.id);p=preds[case.id]
        pred=Decision(tuple(sorted(p["departments"])),bool(p["review"]),p.get("reason") or "HISTORICAL_DECISION",tuple(sorted(set(p.get("candidates",[])))))
        db.record(case,"v50",pred)
        counts[row["bucket"]]+=1
        if case.expected.review!=pred.review or (not case.expected.review and set(case.expected.departments)!=set(pred.departments)):fails[row["bucket"]]+=1
    assert seen==set(preds)
    s=db.summary("v50")
    assert s["total"]==20000 and s["correct"]==13578 and s["incorrect"]==6422
    # 20k proposal only, not generated or trained. In the absence of intermediate
    # traces the controller requests component annotations instead of inventing labels.
    pid,plan=db.create_plan("v50",20000)
    db.db.execute("PRAGMA wal_checkpoint(TRUNCATE)");db.close()
    report={"source":"archived V50 predictions on V50 final corpus, reclassified as diagnostic only","corpus_sha256":hashlib.sha256(corpus.read_bytes()).hexdigest(),"predictions_sha256":hashlib.sha256(predictions.read_bytes()).hexdigest(),"summary":s,"bucket_counts":dict(counts),"bucket_failures":dict(fails),"plan_id":pid,"corrective_plan":plan,"training_started":False,"intermediate_traces_available":False,"limitations":["No historical predicted span/state/relationship traces, therefore exact component attribution is unavailable.","Existing annotations are synthetic and do not contain verified entity/fault descriptions.","No new human-written validation, actual training or production promotion."]}
    (out/"diagnostic.json").write_text(json.dumps(report,indent=2));print("V51_DIAGNOSTIC",json.dumps(report),flush=True)
if __name__=="__main__":
    p=argparse.ArgumentParser()
    for k in ("corpus","predictions","out"):p.add_argument("--"+k,type=Path,required=True)
    a=p.parse_args();main(a.corpus,a.predictions,a.out)
