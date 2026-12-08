"""Inventory historical classifier references; restore exact tracked graph engines.
No training and no artifact execution. API metadata only for archived runs.
"""
import os, json, subprocess, tempfile, pathlib, urllib.request, urllib.parse
def git(*args):
    return subprocess.check_output(["git",*args],text=True).strip()
root=pathlib.Path(tempfile.mkdtemp(prefix="classifier-history-"))
refs=[]
for line in git("ls-remote","--heads","origin").splitlines():
    sha,ref=line.split("\t"); name=ref.removeprefix("refs/heads/")
    if name.startswith(("classifier/","experiment/","research/","release/")): refs.append({"branch":name,"sha":sha})
snapshots=[]
for r in refs:
    if not r["branch"].startswith("classifier/"): continue
    try:
        subprocess.run(["git","fetch","--quiet","--depth=1","origin",r["sha"]],check=True,timeout=90)
        paths=git("ls-tree","-r","--name-only",r["sha"]).splitlines()
        wanted=[p for p in paths if (p.startswith(("research/decision_phase_a/","research/decision_phase_b/","research/decision_v5/","research/decision_v6/")) and p.endswith(".ts")) or p in ("supabase/functions/_shared/v11-engine.ts","supabase/functions/submit-classified-complaint/v11_model.json")]
        dest=root/r["branch"].replace("/","__");dest.mkdir()
        for p in wanted:
            target=dest/p;target.parent.mkdir(parents=True,exist_ok=True)
            target.write_bytes(subprocess.check_output(["git","show",r["sha"]+":"+p]))
        snapshots.append({**r,"directory":str(dest),"files":len(wanted)})
        r["tracked_snapshot_files"]=len(wanted)
    except Exception as e: r["snapshot_error"]=str(e)
token=os.environ.get("GH_TOKEN","")
def api(path):
    req=urllib.request.Request("https://api.github.com/repos/"+os.environ["GITHUB_REPOSITORY"]+path,headers={"Authorization":"Bearer "+token,"Accept":"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28"})
    with urllib.request.urlopen(req,timeout=20) as resp:return json.load(resp)
for r in refs:
    if not r["branch"].startswith(("experiment/","research/","release/")):continue
    try:
        result=api("/actions/runs?branch="+urllib.parse.quote(r["branch"],safe="")+"&per_page=5")
        r["runs"]=[]
        for run in result.get("workflow_runs",[]):
            if run.get("conclusion")!="success":continue
            arts=api("/actions/runs/"+str(run["id"])+"/artifacts?per_page=100")
            r["runs"].append({"id":run["id"],"name":run["name"],"head":run["head_sha"],"artifacts":[{"id":a["id"],"name":a["name"],"expired":a["expired"],"size":a["size_in_bytes"]} for a in arts.get("artifacts",[])]})
        print("HISTORY "+json.dumps({"branch":r["branch"],"runs":r["runs"]}),flush=True)
    except Exception as e:r["artifact_error"]=str(e)
out={"refs":refs,"snapshots":snapshots}
pathlib.Path("historical-inventory.json").write_text(json.dumps(out,indent=2))
print("HISTORY_TOTAL "+json.dumps({"refs":len(refs),"snapshots":len(snapshots),"metadata_errors":sum("artifact_error" in r for r in refs),"snapshot_errors":sum("snapshot_error" in r for r in refs)}),flush=True)
