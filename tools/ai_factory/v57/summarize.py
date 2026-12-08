import argparse,json
from pathlib import Path
p=argparse.ArgumentParser();p.add_argument("--root",type=Path,required=True);p.add_argument("--out",type=Path,required=True);a=p.parse_args()
models={};diagnostics={}
for f in a.root.rglob("report.json"):
    r=json.loads(f.read_text());models[r["model"]]=r
for f in a.root.rglob("diagnostic.json"):
    r=json.loads(f.read_text());diagnostics[r["model"]]=r
expected=["matched_tfidf","production_repository_engine","v50","v54","minilm-frozen","distilbert-frozen","e5-small-frozen","xlmr-frozen","e5-small-tuned","xlmr-tuned"]
missing=[k for k in expected if k not in models]
rows={k:{"routing":{n:v["all"] for n,v in m["routing"].items()},"forced_single":{n:v["metrics"]["all"] for n,v in m["forced_single"].items() if v},"gate":m.get("selection",{}).get("eligible"),"p95_ms":m.get("p95_ms")} for k,m in models.items()}
# Fresh authored labels are provisional; they cannot qualify a production model.
# Candidate ranking only calibration, never fresh evaluation. All test results disclosed.
rank=sorted([k for k in models if models[k].get("selection",{}).get("eligible")],key=lambda k:models[k]["selection"]["objective"],reverse=True)
out={"completed":list(models),"missing":missing,"calibration_eligible_rank":rank,"stage3B":"completed" if len(diagnostics)==4 and all(k in models for k in expected[:4]) else "partial","stage3C":"synthetic_annotation_consistency_only_independent_annotation_blocked","stage3D":"completed" if all(k in models for k in ("e5-small-tuned","xlmr-tuned")) else "partial","stage3E":"provisional_comparison_complete" if not missing else "partial","stage4":"blocked_independent_validation_and_quality","release_eligible":False,"human_verified":0,"independent_ai_annotators":0,"results":rows,"limitations":["No genuine independently reviewed evaluation corpus. New authored cases are provisional and not necessarily unseen semantic families.","Calibration gate is an exploratory minimum, not production acceptance. Frozen and tuned models have same integrated training rows; six-only probe uses only singles while tuned forced scores come from shared 22-way classifier."]}
a.out.mkdir(parents=True,exist_ok=True);(a.out/"summary.json").write_text(json.dumps(out,indent=2))
print("V57_SUMMARY",json.dumps({**{k:v for k,v in out.items() if k!="results"},"accuracy":{k:{n:m["accuracy"] for n,m in v["routing"].items()} for k,v in rows.items()},"forced":{k:{n:m["accuracy"] for n,m in v["forced_single"].items()} for k,v in rows.items()}}),flush=True)
