"""Phase 10 dataset audit and bounded classical candidate experiment.
Historical V56 synthetic splits are development data, NOT independent final evaluation.
No pretrained models, external inference, or production deployment.
"""
import os, json, hashlib, re, unicodedata, collections, time
from pathlib import Path
from .contracts import Department
from .models import Example, ClassicalModels, validate_partitions
from .features import analyze
from .routing import assess, decide
from .calibration import calibrate, evaluate

ROOT=Path(os.environ["SCAR_DATA"])
OUT=Path("scar-phase10"); OUT.mkdir(exist_ok=True)
def write(n,data): (OUT/(n+".json")).write_text(json.dumps(data,indent=2,ensure_ascii=False)+"\n",encoding="utf8")
def normalized_key(t): return re.sub(r"\d+","0"," ".join(unicodedata.normalize("NFKC",t).casefold().split()))
def families(r):
    result={str(s["family"]) for s in r.get("spans",[]) if s.get("family")}
    if r.get("scenario_family"): result.add(str(r["scenario_family"]))
    return result
# Latin-script filter plus Roman Urdu function words; heuristic, not gold language adjudication.
RU=re.compile(r"\b(?:ha|hai|hain|tha|thi|nahi|nahin|ni|nhi|nai|ki|ka|ke|mein|me|se|ko|raha|rahi|rahe|gaya|gayi|gaye|aur|magar|lekin|pani|bijli|kachra|sarak|gali|ghar|sui|masla|bohot|ab|kal|wala|wali|theek|kharab|band|jam|jama|phat|toot|tameer|imarat|nal|nala|gutter|aa|arha|arhi)\b",re.I)
def roman_candidate(t):
    return bool(RU.search(t)) and not any(ch.isalpha() and "LATIN" not in unicodedata.name(ch,"") for ch in t)
def load(name,manifest):
    path=ROOT/(name+".jsonl"); expected=manifest["splits"][name]
    assert hashlib.sha256(path.read_bytes()).hexdigest()==expected["sha256"],name
    rows=[json.loads(x) for x in path.read_text(encoding="utf8").splitlines() if x.strip()]
    assert len(rows)==expected["rows"],name
    return rows

def prepare():
    manifest=json.loads((ROOT/"manifest.json").read_text())
    splits={n:load(n,manifest) for n in ("train","cal","fresh_synthetic")}
    seen_fam=set(); seen_text=set(); report={}; prepared={}
    for n,rows in splits.items():
        stats=collections.Counter(); label_counts=collections.Counter(); buckets=collections.Counter(); out=[]; split_fam=set(); split_text=set()
        for r in rows:
            t=r.get("text",""); fam=families(r); key=normalized_key(t)
            if not t.strip(): stats["empty"]+=1; continue
            if not roman_candidate(t): stats["non_roman_or_unverified_language"]+=1; continue
            if not fam: stats["missing_family"]+=1; continue
            if fam&seen_fam or key in seen_text: stats["prior_partition_overlap"]+=1; continue
            if key in split_text: stats["duplicate_normalized_text"]+=1; continue
            expected=r.get("expected"); review=r.get("review")
            if not isinstance(expected,list) or not isinstance(review,bool) or any(x not in {d.value for d in Department} for x in expected) or len(set(expected))!=len(expected):
                stats["invalid_label"]+=1; continue
            # Verify source spans in original order. Do not alter gold based on parser predictions.
            pos=0; bad=False
            for s in r.get("spans",[]):
                st=t.find(s.get("text",""),pos)
                if not s.get("text") or st<0: bad=True; break
                pos=st+len(s["text"])
            if bad: stats["unaligned_span"]+=1; continue
            eligible=not review and len(expected)==1
            if not review and len(expected)==0: stats["invalid_empty_route"]+=1; continue
            # Independently multi-department routes are negative for single eligibility.
            dept=Department(expected[0]) if eligible else None
            # Family intersections already checked at atomic span level above.
            e=Example(t,dept,eligible,"|".join(sorted(fam)))
            out.append(e); split_fam.update(fam); split_text.add(key)
            label_counts[dept.value if dept else "review_or_dual"]+=1
            buckets[str(r.get("bucket","unknown"))]+=1
        seen_fam.update(split_fam); seen_text.update(split_text)
        prepared[n]=out
        report[n]={"source_rows":len(rows),"accepted":len(out),"excluded":dict(stats),"labels":dict(label_counts),"buckets":dict(buckets),"atomic_families":len(split_fam)}
    validate_partitions(*prepared.values())
    write("audit",{"source":"historical V56 synthetic corpus, previously used; all three partitions are development-only","language_filter":"Latin script + Roman Urdu cue heuristic; not human-adjudicated","partition_order":"train / probability calibration / threshold development","splits":report})
    print("SCAR_AUDIT "+json.dumps(report),flush=True)
    return prepared

def main():
    data=prepare()
    for n,rs in data.items():
        if {r.department for r in rs if r.eligible}!=set(Department) or not any(not r.eligible for r in rs):
            raise RuntimeError("partition missing department or boundary class: "+n)
    # Compare same immutable training rows; no locked Phase 11 corpus loaded.
    kind=os.environ.get("SCAR_KIND","logistic")
    started=time.monotonic()
    print('SCAR_FIT_BEGIN',kind,len(data['train']),flush=True)
    model=ClassicalModels(kind).fit(data["train"])
    print('SCAR_FIT_END',kind,flush=True)
    # Diagnose head accuracy separately from final routing; use historical development only.
    dev=data["fresh_synthetic"]; analyses=[analyze(r.text) for r in dev]
    scores=model.scores(analyses)
    singles=[(r,s,a) for r,s,a in zip(dev,scores,analyses) if r.eligible]
    raw=collections.Counter(); n=collections.Counter(); sem=collections.Counter(); blocks=collections.Counter()
    for r,s,a in singles:
        k=r.department.value; n[k]+=1
        raw[k]+=int(max(s.departments,key=s.departments.get)==r.department)
        ev=assess(a.semantic)
        sem[k]+=int(ev.supported=={r.department} and ev.block is None)
        if ev.block: blocks[ev.block.value]+=1
        elif ev.fallback: blocks["incomplete_fallback"]+=1
        elif r.department not in ev.supported: blocks["wrong_semantic_candidate"]+=1
    policy,metrics=calibrate(model,data["cal"],dev,allow_fallback=False)
    actual=evaluate(dev,[decide(a,s,policy) for a,s in zip(analyses,model.scores(analyses,policy.department_temperature,policy.eligibility_temperature))])
    report={"effective_fail_closed_metrics":actual.__dict__,"effective_single_accuracy":actual.accuracy,"kind":kind,"train_n":len(data["train"]),"probability_n":len(data["cal"]),"threshold_dev_n":len(dev),"development_only":True,
        "raw_department":{"correct":sum(raw.values()),"n":len(singles),"per_department":{k:{"correct":raw[k],"n":n[k]} for k in n}},
        "semantic_supported":{"correct":sum(sem.values()),"n":len(singles),"per_department":{k:{"correct":sem[k],"n":n[k]} for k in n},"blocks":dict(blocks)},
        "calibration_gate":policy.calibrated,"hypothetical_threshold_dev_metrics":metrics.__dict__,"single_accuracy":metrics.accuracy,"review_recall":metrics.review_recall,
        "policy":{"thresholds":{k.value:v for k,v in policy.department_thresholds.items()},"margins":{k.value:v for k,v in policy.margins.items()},"eligibility":policy.eligibility_threshold,"dept_temperature":policy.department_temperature,"elig_temperature":policy.eligibility_temperature,"allow_fallback":policy.allow_fallback},
        "seconds":time.monotonic()-started}
    write("report",report); print("SCAR_TRAIN_RESULT "+json.dumps(report),flush=True)
    # Save only research candidate. Avoid serializing training text stored for partition checks.
    import joblib
    model.train_examples=()
    joblib.dump({"model":model,"policy":policy,"research_only":True},OUT/"candidate.joblib",compress=3)

if __name__=="__main__": main()
