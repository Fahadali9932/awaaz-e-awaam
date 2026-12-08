"""V56 dataset audit and reconstruction pilot. No claim of independent human gold."""
import argparse,collections,hashlib,importlib.util,itertools,json,random,re,sys
from pathlib import Path
BASE=Path(__file__).resolve().parents[1];ROOT=BASE.parents[1]
sys.path.insert(0,str(BASE/"v51"))
from contracts import normalized,from_annotated,Partition,DEPARTMENTS
BUCKETS=("single","dual","causal","causal_independent","negated","resolved","review_triple","review_vague","review_conflict","review_out_of_scope")
def read(p):
    with p.open(encoding="utf-8") as f:
        for l in f:
            if l.strip():yield json.loads(l)
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def key(t):return normalized(t)
def mask(t):return re.sub(r"\d+","0",key(t))
def text_of(r):return r.get("text") or r.get("text_sanitized") or r.get("complaint_text")
def label(r):
    if isinstance(r.get("expected"),list) and isinstance(r.get("review"),bool):return (bool(r["review"]),tuple(sorted(r["expected"])) if not r["review"] else ())
    return None
def signature(r):
    return (r["bucket"],tuple(sorted((str(s.get("family","")),str(s.get("state","")),str(s.get("relation","")),str(s.get("dept",""))) for s in r.get("spans",[]) if s.get("state")!="context")))
def families(rows):return {s["family"] for r in rows for s in r.get("spans",[]) if "family" in s}
def strat_diverse(rows,n,seed):
    rng=random.Random(seed);groups=collections.defaultdict(lambda:collections.defaultdict(list))
    for r in rows:groups[r["bucket"]][signature(r)].append(r)
    out=[]
    for bucket in BUCKETS:
        gs=groups[bucket];ks=list(gs);rng.shuffle(ks)
        for g in gs.values():rng.shuffle(g)
        picked=[];seen=set()
        while len(picked)<n and ks:
            rest=[]
            for k in ks:
                if len(picked)==n:break
                while gs[k]:
                    r=gs[k].pop();m=mask(r["text"])
                    if m not in seen:seen.add(m);picked.append(r);break
                if gs[k]:rest.append(k)
            ks=rest
        if len(picked)<n:raise ValueError("insufficient diverse eligible records: "+bucket)
        out.extend(picked)
    rng.shuffle(out);return out
def write(out,name,rows):
    p=out/(name+".jsonl")
    p.write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in rows),encoding="utf-8")
    return {"rows":len(rows),"buckets":dict(collections.Counter(r["bucket"] for r in rows)),"semantic_signatures":len({signature(r) for r in rows}),"asset_fault_families":len(families(rows)),"sha256":sha(p)}
def audit(priors):
    seen={};number=set();summary=[];conflicts=0;dup=0
    for root in priors:
        for p in sorted(root.glob("*.jsonl")):
            # Prediction traces without input text are not corpus records.
            count=collections.Counter();sigs=set();fams=set();txt=set();masked=set();lab={}
            for r in read(p):
                t=text_of(r)
                if not isinstance(t,str) or not t.strip():continue
                k=key(t);m=mask(t);y=label(r);count["rows"]+=1;txt.add(k);masked.add(m)
                if y is not None:
                    if y[0] is False and not 1<=len(y[1])<=2:count["invalid_auto_label"]+=1
                    if any(d not in DEPARTMENTS for d in y[1]):count["unknown_department"]+=1
                    if k in lab and lab[k]!=y:count["within_file_label_conflict"]+=1
                    lab[k]=y
                if k in seen:
                    dup+=1;count["previous_exact_overlap"]+=1
                    if y is not None and seen[k] is not None and y!=seen[k]:conflicts+=1;count["previous_label_conflict"]+=1
                if k not in seen or seen[k] is None:seen[k]=y
                number.add(m)
                if "bucket" in r:count["bucket:"+str(r["bucket"])]+=1
                if r.get("spans") and "bucket" in r:sigs.add(signature(r));fams.update(s["family"] for s in r["spans"] if "family" in s)
            if count["rows"]:summary.append({"archive":root.name,"file":p.name,"counts":dict(count),"unique_normalized":len(txt),"unique_number_masked":len(masked),"annotated_signatures":len(sigs),"asset_fault_families":len(fams)})
    return seen,number,{"archive_files":summary,"unique_normalized":len(seen),"unique_number_masked":len(number),"repeated_text_occurrences":dup,"conflicting_label_occurrences":conflicts,"limitations":["Archive files may contain repeated diagnostics and training pools, not all rows were fitted. Semantic signatures are annotation-derived and cannot prove genuine independent situations.","Only supplied archives are audited; no claim all historic data is complete."]}
def main(a):
    a.out.mkdir(parents=True,exist_ok=True)
    seen,masked,report=audit(a.prior)
    train=strat_diverse(list(read(a.v51/"train.jsonl")),600,56001)
    cal=strat_diverse(list(read(a.v51/"cal.jsonl")),150,56002)
    assert not families(train)&families(cal)
    # Fresh text-level test with unseen V51 asset/fault combinations.
    # Reuses V54 generator: fresh synthetic, not an independent author benchmark.
    spec=importlib.util.spec_from_file_location("v54_corpus",BASE/"v54"/"evaluation_corpus.py")
    gen=importlib.util.module_from_spec(spec);spec.loader.exec_module(gen)
    rng=random.Random(56003);fresh=[]
    for i in range(1500):
        b=BUCKETS[i%10];d=gen.DEPTS[(i//10)%6] if b=="single" else None
        for _ in range(5000):
            q=gen.annotate(gen.old.sample(rng,"test",b,d));ss=q["spans"];t=ss[0]["text"]
            for s in ss[1:]:t+=rng.choice([". ","; "," "," / ",", ","\n"," - ","! "])+s["text"]
            q["text"]=t;k=key(t);m=mask(t)
            if k not in seen and m not in masked:break
        else:raise RuntimeError("fresh uniqueness exhausted")
        q["id"]=f"V56-fresh-{i:05d}";from_annotated(q,Partition.LOCKED_TEST)
        seen[k]=label(q);masked.add(m);fresh.append(q)
    assert not families(train)&families(fresh) and not families(cal)&families(fresh)
    # Historical adversarial and authored sets are diagnostic, not new independent tests.
    pairs=collections.defaultdict(list)
    for r in read(a.v54/"contrastive.jsonl"):pairs[r["pair_id"]].append(r)
    ids=sorted(pairs);random.Random(56004).shuffle(ids)
    contrast=[r for k in ids[:500] for r in pairs[k]]
    assert len(contrast)==1000
    authored=list(read(BASE/"v55"/"authored.jsonl"));assert len(authored)==180
    sets={"train":train,"cal":cal,"fresh_synthetic":fresh,"historical_contrastive":contrast,"historical_authored":authored}
    # Audit historical gold provenance; do not call repository metadata independent proof.
    gold=list(read(ROOT/"data/v11/human_gold/locked_gold.jsonl"))
    gstat=collections.Counter();gold_diagnostic=[]
    legacy=set()
    for p in (ROOT/"data/v11/raw_synthetic.jsonl",ROOT/"data/v11/splits/train.jsonl",ROOT/"data/v11/splits/validation.jsonl",ROOT/"data/v11/splits/test_synthetic.jsonl"):
        if p.exists():
            for r in read(p):
                t=text_of(r)
                if isinstance(t,str):legacy.add(mask(t))
    for r in gold:
        t=text_of(r);gstat["records"]+=1
        gstat["claims_human_authored"]+=r.get("source_kind")=="human_authored"
        gstat["claims_reviewed"]+=r.get("review_status")=="reviewed"
        gstat["legacy_text_overlap"]+=mask(t) in legacy
        gstat["archive_text_overlap"]+=mask(t) in masked
        ds=sorted({x.get("department_key") for x in r.get("issues",[]) if x.get("department_key") in DEPARTMENTS})
        if r.get("expected_route")=="candidate_auto_route" and 1<=len(ds)<=2:
            gold_diagnostic.append({"id":r["record_id"],"text":t,"expected":ds,"review":False,"bucket":"single" if len(ds)==1 else "dual","style":"historical_gold_unverified"})
    if gold_diagnostic:sets["historical_gold_unverified"]=gold_diagnostic
    report["historical_gold_metadata"]=dict(gstat)
    manifest={name:write(a.out,name,rows) for name,rows in sets.items()}
    assert not {mask(r["text"]) for r in train}&{mask(r["text"]) for r in cal+fresh}
    report["v56_split"]=manifest;report["human_independent_verified"]=0
    report["release_blocked"]=True
    (a.out/"audit.json").write_text(json.dumps(report,indent=2))
    (a.out/"manifest.json").write_text(json.dumps({"splits":manifest,"human_verified":0,"provenance":"synthetic pilot and historical diagnostic; not independently curated","family_overlap_train_cal":0,"family_overlap_train_fresh":0,"family_overlap_cal_fresh":0},indent=2))
    # Blinded annotation packet for actual independent review; no predicted labels.
    with (a.out/"annotation_packet.jsonl").open("w",encoding="utf-8") as f:
        for r in authored:
            f.write(json.dumps({"id":r["id"],"text":r["text"],"source":"assistant_authored_synthetic","annotator_a":None,"annotator_b":None,"adjudicated":None},ensure_ascii=False)+"\n")
    print("V56_AUDIT",json.dumps({k:report[k] for k in ("unique_normalized","unique_number_masked","repeated_text_occurrences","conflicting_label_occurrences","historical_gold_metadata")}),flush=True)
    print("V56_DATA",json.dumps(manifest),flush=True)
if __name__=="__main__":
    p=argparse.ArgumentParser()
    for k in ("v51","v54","out"):p.add_argument("--"+k,required=True,type=Path)
    p.add_argument("--prior",nargs="+",required=True,type=Path);main(p.parse_args())
