"""Replay original synthetic preparation exactly; audit evidence clipping without training.

Only use the source and artifacts of Run010. Repaired legacy texts are distinct
research data, not new independent cases and not a sealed evaluation set.
"""
import collections, hashlib, inspect, json, re, textwrap
from pathlib import Path
from tools.ai_factory.curriculum import realizer as mod

OUT=Path("master-stage2-repair-output")
OUT.mkdir(exist_ok=True)
REPLAY=Path("replay-data")
def norm(t):
    return re.sub(r"\s+"," ",re.sub(r"[^\w]+"," ",t.casefold())).strip()
def sha(b):
    if isinstance(b,str): b=b.encode("utf8")
    return hashlib.sha256(b).hexdigest()
def rows(p):
    return [json.loads(s) for s in p.read_text(encoding="utf8").splitlines() if s.strip()]
def write(p,data):
    p.write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in data),encoding="utf8")
def save(name,data):
    (OUT/name).write_text(json.dumps(data,ensure_ascii=False,indent=2)+"\n",encoding="utf8")
TRACE=collections.defaultdict(list)
def trace(graph,tier,level,text,pre,primary,secondary):
    if level!=4 or len(set(graph.target_departments))!=2 or not secondary:return
    a,b=norm(primary),norm(secondary)
    before,after=norm(pre),norm(text)
    # Only diagnose cuts for the exact two fully rendered core strings.
    if not a or not b:return
    x={"split":graph.split,"tier":tier,"family":"+".join(sorted(n.family_id for n in graph.issues)),
       "expected":sorted(graph.target_departments),"text_sha256":sha(after),
       "preclip_words":len(pre.split()),"original_words":len(text.split()),
       "primary_visible_before":a in before,"secondary_visible_before":b in before,
       "primary_visible_after":a in after,"secondary_visible_after":b in after,
       "preclip_text":pre}
    if b not in after and b in before:
        # Exact full-span loss is a risk, not proof of missing semantic evidence.
        # The surviving substring after the secondary start quantifies how much of the core was retained.
        start=before.find(b)
        overlap=0
        if after==before[:len(after)].rstrip():
            overlap=len(after[start:].split()) if len(after)>start else 0
        x.update({"secondary_core_words":len(b.split()),"secondary_words_retained_if_prefix":overlap,
                  "prefix_truncation":after==before[:len(after)].rstrip()})
    if a in before and b in before and (a not in after or b not in after):
        TRACE[(after,tuple(x["expected"]))].append(x)
    elif a in before and b in before:
        # Keep integrity evidence without storing full benign text twice.
        TRACE[(after,tuple(x["expected"]))].append({k:v for k,v in x.items() if k!="preclip_text"})

# Instrument the exact pinned realizer, preserving every random choice and every
# original branch. Do not modify the existing generator file or live code.
original=textwrap.dedent(inspect.getsource(mod.AutonomousCurriculumRealizer.realize))
assert 'full_text = " ".join(w_list[:19]) + "."' in original
assert original.count("w_list = full_text.split()")==5
instrumented=re.sub(r"(?m)^(\s*)w_list = full_text.split\(\)",r"\1_raw_before_clip = full_text\n\1w_list = full_text.split()",original)
hook='''    _trace_primary = rendered_short if tier == 1 else primary_text
    _trace_secondary = (sec_short if tier == 1 and level == 4 and sec_text else sec_text)
    _record_trace(graph,tier,level,full_text,_raw_before_clip,_trace_primary,_trace_secondary)
'''
assert instrumented.count("    # Record character spans for all issues")==1
instrumented=instrumented.replace("    # Record character spans for all issues",hook+"    # Record character spans for all issues")
namespace=dict(vars(mod));namespace["_record_trace"]=trace
exec(compile(instrumented,"<instrumented-frozen-realizer>","exec"),namespace)
mod.AutonomousCurriculumRealizer.realize=namespace["realize"]
# Run exactly the original preparation prefix, stop before any model fitting.
source_path=Path("tools/ai_factory/run007/train_run009.py")
script=source_path.read_text(encoding="utf8")
assert script.count('OUT=Path("run009-output")')==1
assert script.count("mlb=MultiLabelBinarizer(classes=DEPTS)")==1
prepare=script.split("mlb=MultiLabelBinarizer(classes=DEPTS)",1)[0].replace('OUT=Path("run009-output")','OUT=Path("replay-data")')
exec(compile(prepare,str(source_path),"exec"),{"__name__":"research_data_replay"})
frozen=Path("frozen/run010")
checks={}
for name in ("train.jsonl","selection.jsonl","validation.jsonl","custom_train.jsonl"):
    a=(REPLAY/name).read_bytes();b=(frozen/name).read_bytes()
    checks[name]={"replay_sha256":sha(a),"archive_sha256":sha(b),"byte_equal":a==b}
    if a!=b:raise RuntimeError("Replayed data mismatch: "+name)
# Do not evaluate or tune on frozen regression data.
summary={}; quarantine=[]; repairs=[]
for split,file in (("train","train.jsonl"),("validation","selection.jsonl")):
    original_rows=rows(frozen/file)
    count=collections.Counter()
    source_counts=collections.defaultdict(collections.Counter)
    kept=[]
    seen=set()
    for i,r in enumerate(original_rows):
        k=(norm(r["text"]),tuple(sorted(r["expected"])))
        candidates=[t for t in TRACE.get(k,[]) if t["split"]==split]
        if len(r["expected"])==2:
            count["all_dual"]+=1
        if not candidates:
            kept.append(r);continue
        # Identical text can be generated multiple times. Do not resolve conflicting
        # provenance by guessing; choose only unambiguous matching trace state.
        signatures={(t["primary_visible_after"],t["secondary_visible_after"],t.get("preclip_text")) for t in candidates}
        if len(signatures)!=1:
            count["trace_conflicts"]+=1
            kept.append(r);continue
        t=candidates[0]
        count["traceable_generated_dual"]+=1
        source_counts[r["source"]]["traceable"]+=1
        if t["primary_visible_after"] and t["secondary_visible_after"]:
            count["both_complete_cores_present"]+=1
            kept.append(r);continue
        count["core_clipped"]+=1
        source_counts[r["source"]]["core_clipped"]+=1
        if t.get("prefix_truncation") and t.get("secondary_words_retained_if_prefix")==0:
            count["secondary_entirely_absent"]+=1
        elif t.get("prefix_truncation"):
            count["secondary_partial"]+=1
        elif not t["primary_visible_after"]:
            count["primary_core_incomplete"]+=1
        else:
            count["other_clip"]+=1
        quarantine.append({"split":split,"index":i,"source":r["source"],"expected":r["expected"],**{k:v for k,v in t.items() if k!="preclip_text"}})
        pre=t.get("preclip_text","")
        if pre and len(pre.split())<=200 and not mod.has_pii(pre):
            repaired={**r,"text":re.sub(r"\s+"," ",pre).strip(),"provenance":"synthetic-repaired-unclipped-core","repair_source_index":i,"repair_original_sha256":sha(norm(r["text"]))}
            repairs.append({"split":split,**repaired})
            count["repair_candidates"]+=1
    write(OUT/(split+"-legacy-quarantined-excluded.jsonl"),kept)
    summary[split]={"original":len(original_rows),"retained":len(kept),**dict(count),"by_source":{k:dict(v) for k,v in source_counts.items()}}
# Repairs are not admitted automatically. Exact overlap check against both
# retained sets and between repaired splits. Semantic review still mandatory.
sets={s:{norm(r["text"]) for r in rows(OUT/(s+"-legacy-quarantined-excluded.jsonl"))} for s in ("train","validation")}
seen=set().union(*sets.values());accepted=[];dup=0
for r in repairs:
    key=norm(r["text"])
    if key in seen:dup+=1;continue
    seen.add(key);accepted.append(r)
write(OUT/"repair-candidates-unreviewed.jsonl",accepted)
save("quarantine-ledger.json",quarantine)
report={"byte_replay":checks,"counts":summary,"repair_candidates_unique":len(accepted),"repair_duplicates_excluded":dup,"repair_admitted":False,"training_performed":False,"production_modified":False,
        "limitations":["Exact full core clipping risk, not every partial core is semantically absent.","Only traceable generated two-department L4 cases; historical and other categories not certified.","Repaired legacy records not independent new complaints.","No regression model evaluation, no original archive modification."]}
save("repair-summary.json",report)
print("CURRICULUM_REPAIR "+json.dumps(report,ensure_ascii=True),flush=True)
