"""Validate integrated outputs and prepare a portable academic evidence bundle."""
import hashlib,json,re,shutil,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
DOC=ROOT/"docs/academic"
def read(p):return json.loads(p.read_text())
def require(x,msg):
    if not x:raise AssertionError(msg)
def main():
    temp=Path(sys.argv[1]);out=temp/"phase-e";out.mkdir(exist_ok=False)
    m=read(DOC/"EVIDENCE_MANIFEST.json")
    require(set(m["phases"])==set("ABCD"),"missing historical phase")
    for key,p in m["phases"].items():
        require(re.fullmatch(r"[a-f0-9]{40}",p["commit"]),"commit")
        require(re.fullmatch(r"sha256:[a-f0-9]{64}",p["artifact"]["digest"]),"artifact digest")
        require(p["observed"] is not None,"historical metrics")
    require(not any(m["release"].values()),"premature release claim")
    for path in DOC.glob("*.md"):
        for link in re.findall(r"\]\(([^)]+)\)",path.read_text()):
            if "://" not in link and not link.startswith("#"):
                require((path.parent/link.split("#")[0]).exists(),f"broken link: {path.name}: {link}")
    a=read(temp/"phase-a-evidence"/"summary.json")
    b=read(temp/"phase-b"/"profile.json")
    c=read(temp/"phase-c"/"summary.json")
    d=read(temp/"phase-d"/"summary.json")
    require(a["lexicon_entries"]==178 and a["fst_minimised"]["states"]==247 and a["dfa_minimised"]["states"]==245,"automata dimensions")
    require(a["lexicon_sha256"]==m["phases"]["A"]["observed"]["lexicon_sha256"],"lexicon changed")
    require(len(b["results"])==6 and {(r["workers"],r["concurrent_clients"]) for r in b["results"]}=={(w,n) for w in (1,4) for n in (1,8,24)},"load coverage")
    require(all(r["requests"]==240 and r["errors"]==0 and r["successes"]==240 and r["parity_mismatches"]==0 for r in b["results"]),"load failures")
    require(c["dimensions"]=={"features":8657,"folds":6,"departments":6,"cases":18},"model dimensions")
    require(c["native_max_probability_error"]<=1e-10 and set(c["cachegrind"])=={"small","large"},"simulator parity")
    require(d["successful_classifications"]==32 and d["parity_mismatches"]==0 and d["network_security_checks_per_client"]==10 and d["no_default_route"],"network gate")
    require(len(d["clients"])==2 and all(len(x["checks"])==10 for x in d["clients"]),"client evidence")
    require(all(v>0 for v in d["packet_counts"].values()),"packet evidence")
    require(hashlib.sha256((temp/"phase-d"/"lab.pcap").read_bytes()).hexdigest()==d["pcap_sha256"],"PCAP integrity")
    require(d["capture_plaintext_secret_screen"]=="passed","capture privacy")
    for summary in (a,b,c,d):require(summary["deployment"] is False,"deployment flag")
    shutil.copytree(DOC,out/"docs/academic")
    (out/"docs/ml").mkdir()
    for name in ("00_BASELINE_AND_GAPS.md","03_DATASET_PROVENANCE_AND_PRIVACY.md","04_SPLIT_LEAKAGE_AUDIT.md","05_MODEL_EXPERIMENTS_AND_METRICS.md"):
        shutil.copy2(ROOT/"docs/ml"/name,out/"docs/ml"/name)
    for phase in ("a","b","c","d"):
        dest=out/"academic"/("phase_"+phase);dest.mkdir(parents=True)
        shutil.copy2(ROOT/"academic"/("phase_"+phase)/"README.md",dest/"README.md")
    for source,allowed in [("phase-a-evidence",{".json",".dot",".svg"}),("phase-b",{".json"}),("phase-c",{".json",".txt",".out",".log"}),("phase-d",{".json",".txt",".csv",".pcap"})]:
        dest=out/source;dest.mkdir()
        for f in (temp/source).iterdir():
            if f.is_file() and f.suffix in allowed:shutil.copy2(f,dest/f.name)
    summary={"academic_phases_reverified":["A","B","C","D"],"documentation_validated":True,"requests":sum(r["requests"] for r in b["results"]),"network_requests":d["successful_classifications"],"network_packets":d["packet_counts"]["all"],"parity_mismatches":0,"native_max_probability_error":c["native_max_probability_error"],"application_regression":"separate workflow required at exact head","approval":False,"deployment":False,"handover_received":False,"limitations":["FST shadow only","simulator choice provisional","reported instructor exception not independently verified","actual recipient receipt pending","lab not production","no absolute security guarantee"]}
    (out/"integrated-summary.json").write_text(json.dumps(summary,indent=2)+"\n")
    sums=[]
    for f in sorted(out.rglob("*")):
        if f.is_file():sums.append(hashlib.sha256(f.read_bytes()).hexdigest()+"  "+str(f.relative_to(out)))
    (out/"SHA256SUMS").write_text("\n".join(sums)+"\n")
    print("PHASE_E_SUMMARY",json.dumps(summary),flush=True)
if __name__=="__main__":main()
