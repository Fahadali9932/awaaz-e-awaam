"""V55: fixed assistant-authored single-department challenge, no expansion.
No fitting or threshold tuning; report all exclusions and frozen predictions."""
import argparse,sys,json,re,collections,importlib.util,time,hashlib,math
from pathlib import Path
import joblib,numpy as np
BASE=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(BASE/"v54"))
spec=importlib.util.spec_from_file_location("v54_reference",BASE/"v54"/"run.py")
v54=importlib.util.module_from_spec(spec);spec.loader.exec_module(v54)
from arbitration import cache,evidence,policy,is_correct
from contracts import DEPARTMENTS,normalized
from adaptive_train import baseline_model,read,TraceModel,BalancedCandidate,Candidate
sys.modules["__main__"].TraceModel=TraceModel
sys.modules["__main__"].BalancedCandidate=BalancedCandidate
sys.modules["__main__"].Candidate=Candidate
def mask(t):return re.sub(r"\d+","0",normalized(t))
def tokens(t):return set(normalized(t).split())
def similarity(a,b):return len(a&b)/max(1,len(a|b))
def freeze(source,priors,out):
    source_rows=list(read(source));assert len(source_rows)==180
    assert collections.Counter(r["expected"][0] for r in source_rows)=={d:30 for d in DEPARTMENTS}
    assert len({(r["expected"][0],r["scenario_family"]) for r in source_rows})==len(source_rows)
    prior=set();masked=set()
    for root in priors:
        for p in root.glob("*.jsonl"):
            for r in read(p):
                if "text" in r:prior.add(normalized(r["text"]));masked.add(mask(r["text"]))
    kept=[];excluded=[];near=[];seen=set();ss=set()
    for r in source_rows:
        t=r["text"];k=normalized(t);m=mask(t)
        if k in prior or m in masked or k in seen or m in ss:
            excluded.append({"id":r["id"],"reason":"exact_or_numeric_masked_overlap"});continue
        a=tokens(t);match=next((s for s in kept if similarity(a,tokens(s["text"]))>=.80),None)
        if match:
            excluded.append({"id":r["id"],"reason":"near_duplicate_token_jaccard","matched_id":match["id"]});continue
        kept.append(r);seen.add(k);ss.add(m)
    assert all(any(r["expected"]==[d] for r in kept) for d in DEPARTMENTS)
    p=out/"locked.jsonl";p.write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in kept),encoding="utf-8")
    manifest={"authored":len(source_rows),"eligible":len(kept),"excluded":excluded,"per_department":dict(collections.Counter(r["expected"][0] for r in kept)),"prior_unique_normalized":len(prior),"sha256":v54.sha(p),"human_verified":0,"new_training_rows":0,"limitations":["Assistant-authored synthetic scenarios, not genuine citizen submissions. Expected labels reflect project scope assumptions, not independent municipal adjudication.","No template expansion or quota padding. Duplicate checks are exact/numeric masked against supplied archives and token overlap within this set, not proof of semantic independence."]}
    (out/"manifest.json").write_text(json.dumps(manifest,indent=2));print("V55_DATA",json.dumps(manifest),flush=True)
    return p,manifest
def result(rows,ps):
    m=v54.pack(rows,ps);return {k:v for k,v in m.items() if k=="all" or k.startswith("single:")}
def main(a):
    a.out.mkdir(parents=True,exist_ok=True);locked,manifest=freeze(a.source,a.prior,a.out)
    paths=[a.v51ev/"cycle-4.joblib",a.v53ev/"components.joblib",a.v48p/"mixed-60000.joblib",a.v49p/"checkpoint-150000.pt",a.v50p/"v50-components.joblib",a.v54ev/"selection.json"]
    hashes={p.name:v54.sha(p) for p in paths}
    base=joblib.load(paths[0]);saved=joblib.load(paths[1]);bio=saved["bio"];heads=saved["heads"];baseline=baseline_model(a.v48p,a.v49p,a.v50p)
    assert saved["frozen_checkpoint_sha256"]==hashes[paths[0].name]
    cfg=json.loads(paths[-1].read_text())["config"]
    assert cfg=={"mode":"hybrid","threshold":.7,"veto":True,"correct":True,"rescue":False}
    rows=list(read(locked));old=[];new=[];l0=[];l1=[];failures=[]
    for r in rows[:5]:baseline.predict([r["text"]])
    with (a.out/"predictions.jsonl").open("w",encoding="utf-8") as f:
        for r in rows:
            t=r["text"];start=time.perf_counter();p=baseline.predict([t])[0];l0.append((time.perf_counter()-start)*1000)
            start=time.perf_counter();q0=baseline.predict([t])[0];e=evidence(t,cache(base,bio,heads,t,"bio"));q,reason=policy(q0,e,cfg);l1.append((time.perf_counter()-start)*1000)
            old.append(p);new.append(q)
            item={"id":r["id"],"scenario_family":r["scenario_family"],"text":t,"expected":r["expected"],"v50":p,"v54":q,"arbitration":reason,"v54_correct":is_correct(r,q)}
            if not item["v54_correct"]:failures.append(item)
            f.write(json.dumps(item,ensure_ascii=False)+"\n")
    m={"v50":result(rows,old),"v54":result(rows,new)}
    by=collections.defaultdict(collections.Counter)
    for r,p in zip(rows,new):
        d=r["expected"][0];k="review" if p["review"] else "+".join(sorted(p["departments"]));by[d][k]+=1
    assert hashes=={p.name:v54.sha(p) for p in paths};assert manifest["sha256"]==v54.sha(locked)
    report={"manifest":manifest,"metrics":m,"confusion":dict(by),"failures":failures,"p95_ms":{"v50":float(np.percentile(l0,95)),"v54":float(np.percentile(l1,95))},"frozen_hashes":hashes,"config":cfg,"release_eligible":False,"scope":"offline_only","new_training_rows":0}
    (a.out/"report.json").write_text(json.dumps(report,ensure_ascii=False,indent=2))
    for k,v in m.items():print("V55_FINAL",k,json.dumps(v),flush=True)
    print("V55_CONFUSION",json.dumps(by),flush=True)
    print("V55_FAILURES",json.dumps([{"id":r["id"],"scenario":r["scenario_family"],"expected":r["expected"],"predicted":r["v54"]} for r in failures]),flush=True)
    print("V55_RUNTIME",json.dumps(report["p95_ms"]),flush=True)
    print("V55_GUARDIAN",json.dumps({"frozen_weights":True,"training_rows":0,"human_verified":0,"release_eligible":False}),flush=True)
if __name__=="__main__":
    p=argparse.ArgumentParser()
    for k in ("source","v51ev","v53ev","v48p","v49p","v50p","v54ev","out"):p.add_argument("--"+k,required=True,type=Path)
    p.add_argument("--prior",nargs="+",type=Path,required=True);main(p.parse_args())
