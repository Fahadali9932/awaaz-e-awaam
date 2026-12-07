import argparse,json
from pathlib import Path
p=argparse.ArgumentParser();p.add_argument("--root",type=Path,required=True);p.add_argument("--out",type=Path,required=True);a=p.parse_args()
reports={}
for f in a.root.rglob("report.json"):
    r=json.loads(f.read_text());reports[r["model"]]=r
expected=["production_repository_engine","matched_tfidf","v50","v54","minilm","e5-small","distilbert","xlmr"]
missing=[k for k in expected if k not in reports]
m={k:{n:v["all"] for n,v in r["metrics"].items()} for k,r in reports.items()}
table={k:{n:round(v["accuracy"],4) for n,v in r.items()} for k,r in m.items()}
candidates=[k for k in ("minilm","e5-small","distilbert","xlmr") if k in reports]
# Calibration is the only ranking source. Fresh synthetic and historic domains
# are reported for evidence, not used to choose a production architecture.
ranking=sorted(candidates,key=lambda k:reports[k]["selection"]["objective"],reverse=True)
out={"completed_models":list(reports),"missing_models":missing,"calibration_rank":ranking,"accuracy":table,"metrics":m,"human_verified":0,"release_eligible":False,"stage1":"audit_and_offline_production_baseline" if "production_repository_engine" in reports else "incomplete","stage2":"synthetic_pilot_prepared_independent_human_validation_blocked","stage3":"frozen_probe_complete" if not missing else "partial","limitations":["No independently verified human data. No architecture selected for deployment.","Fresh synthetic benchmark reuses known generator structure; historical challenge results are diagnostic."]}
a.out.mkdir(parents=True,exist_ok=True);(a.out/"summary.json").write_text(json.dumps(out,indent=2))
print("V56_SUMMARY",json.dumps(out),flush=True)
