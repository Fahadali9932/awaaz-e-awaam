"""Evaluation only. No fitting, no threshold selection, no model changes."""
import os,sys,json,hashlib,re,collections,time
from pathlib import Path
import joblib
import numpy as np
from recover_singles import baseline_model,TraceModel,BalancedCandidate,Candidate,cache,evidence,policy,sha,AUTH
from new_single_blind import rows
sys.modules["__main__"].TraceModel=TraceModel
sys.modules["__main__"].BalancedCandidate=BalancedCandidate
sys.modules["__main__"].Candidate=Candidate
root=Path(os.environ["RUNNER_TEMP"])
out=Path("blind-results");out.mkdir(exist_ok=True)
def norm(s):return " ".join(re.findall(r"\w+",s.lower(),re.UNICODE))
def skeleton(s):return re.sub(r"\d+","0",norm(s))
def match(r,p):return bool(r["review"])==bool(p["review"]) and (r["review"] or sorted(r["expected"])==sorted(p["departments"]))
def metric(rs,ps):
    m=collections.defaultdict(collections.Counter)
    for r,p in zip(rs,ps):
        single=not r["review"] and len(r["expected"])==1
        keys=["all",r["bucket"]]+(["department:"+r["expected"][0],"style:"+r["style"]] if single else [])
        ok=match(r,p)
        for k in keys:
            c=m[k];c["n"]+=1;c["correct"]+=int(ok)
            if not ok:c["missed_review" if r["review"] else "false_review" if p["review"] else "wrong"]+=1
    return {k:dict(v) for k,v in m.items()}
rs=rows();assert len(rs)==102 and len({norm(r["text"]) for r in rs})==len(rs)
# Compare full complaint strings and annotated spans against available source
# corpus archives. This cannot prove no semantic overlap with all old data.
bykey={skeleton(r["text"]):r["id"] for r in rs}
collisions=collections.defaultdict(set);coverage={}
for name in ("v48-data","v49-data","v50-data","v51-data","v53-data","v54-data","v56-data"):
    paths=list((root/name).rglob("*.jsonl"));assert paths,f"missing archive {name}"
    checked=0
    for p in paths:
        with p.open(encoding="utf-8") as f:
            for line in f:
                if not line.strip():continue
                r=json.loads(line);t=r.get("text") or r.get("text_sanitized") or r.get("complaint_text")
                ts=[t]+[s.get("text") for s in r.get("spans",[]) if isinstance(s,dict)]
                for t in ts:
                    if isinstance(t,str) and t:
                        checked+=1;k=skeleton(t)
                        if k in bykey:collisions[bykey[k]].add(name)
    coverage[name]=checked
for ss in AUTH.values():
    for t in ss:
        k=skeleton(t)
        if k in bykey:collisions[bykey[k]].add("recovery_authored_train")
excluded={k:sorted(v) for k,v in collisions.items()}
rs=[r for r in rs if r["id"] not in excluded]
assert all(sum(r["bucket"]=="single" and r["expected"]==[d] for r in rs)>=10 for d in AUTH)
print("BLIND_AUDIT "+json.dumps({"remaining":len(rs),"excluded":excluded,"checked_texts_and_spans":coverage,"test_sha256":sha(Path(__file__).with_name("new_single_blind.py"))}),flush=True)
files=[root/"v51-results"/"cycle-4.joblib",root/"v53-results"/"components.joblib",root/"v48-results"/"mixed-60000.joblib",root/"v49-results"/"checkpoint-150000.pt",root/"v50-results"/"v50-components.joblib"]
hashes={p.name:sha(p) for p in files}
arch=json.loads((root/"v54-results"/"report.json").read_text());assert hashes==arch["frozen_hashes"]
cfg=json.loads((root/"v54-results"/"selection.json").read_text())["config"]
base=joblib.load(files[0]);saved=joblib.load(files[1]);assert saved["frozen_checkpoint_sha256"]==hashes[files[0].name]
baseline=baseline_model(root/"v48-results",root/"v49-results",root/"v50-results")
old=baseline.predict([r["text"] for r in rs])
def predict(h):
    return [policy(p,evidence(r["text"],cache(base,saved["bio"],h,r["text"],"bio")),cfg)[0] for r,p in zip(rs,old)]
preds={"v50":old,"v54":predict(saved["heads"])}
candidate=root/"recovery-candidate"/"accepted-research-heads.joblib"
candidate_status="no accepted recovery checkpoint available"
if candidate.exists():
    c=joblib.load(candidate)
    assert c["config"]==cfg and c["frozen_hashes"]==hashes
    preds["v54_recovery"]=predict(c["heads"]);candidate_status="evaluated accepted recovery checkpoint"
metrics={k:metric(rs,p) for k,p in preds.items()}
result={"research_only":True,"source":"new assistant-authored test; not independently human verified","excluded_overlap":excluded,"archive_texts_checked":coverage,"metrics":metrics,"candidate_status":candidate_status,"test_sha256":sha(Path(__file__).with_name("new_single_blind.py"))}
(out/"report.json").write_text(json.dumps(result,indent=2))
with (out/"predictions.jsonl").open("w",encoding="utf-8") as f:
    for i,r in enumerate(rs):f.write(json.dumps({**r,"predictions":{k:p[i] for k,p in preds.items()}},ensure_ascii=False)+"\n")
print("BLIND_RESULT "+json.dumps(result),flush=True)
for d,pp in preds.items():
    print("BLIND_FAILURES "+json.dumps({"model":d,"failures":[{"id":r["id"],"expected":r["expected"],"text":r["text"],"prediction":p} for r,p in zip(rs,pp) if not match(r,p)]},ensure_ascii=False),flush=True)
