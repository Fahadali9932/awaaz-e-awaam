"""Recover frozen V54, then try bounded updates to its EXISTING state/department heads.
Research only. No new architecture, no production changes, no test-driven training.
"""
import copy,hashlib,json,os,sys,time,collections,random,resource
from pathlib import Path
import numpy as np
import joblib
BASE=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(BASE/"v54"))
sys.path.insert(0,str(BASE/"v56"))
from arbitration import cache,evidence,policy
from adaptive_train import baseline_model,TraceModel,BalancedCandidate,Candidate
from contracts import from_annotated,Partition
from components import label
from bench_common import datasets,correct
sys.modules["__main__"].TraceModel=TraceModel
sys.modules["__main__"].BalancedCandidate=BalancedCandidate
sys.modules["__main__"].Candidate=Candidate
D=("kelectric","kmc","kwsc","ssgc","sswmb","sbca")
ROOT=Path(os.environ["RUNNER_TEMP"]);OUT=Path("single-recovery");OUT.mkdir(exist_ok=True)
def load(p):return json.loads(p.read_text())
def sha(p):
    with p.open("rb") as f:return hashlib.file_digest(f,"sha256").hexdigest()
def write(n,o):(OUT/n).write_text(json.dumps(o,indent=2,ensure_ascii=False))
def key(p):return (bool(p["review"]),tuple(sorted(p["departments"])))
def same(rows,ps):
    x=collections.defaultdict(collections.Counter)
    for r,p in zip(rows,ps):
        rev=r["review"];single=not rev and len(r["expected"])==1
        ks=["all", "single" if single else "review" if rev else "dual","bucket:"+r["bucket"]]
        if single:ks.append("dept:"+r["expected"][0])
        for k in ks:
            c=x[k];c["n"]+=1;c["correct"]+=int(correct(r,p))
            if not correct(r,p):c["missed_review" if rev else "false_review" if p["review"] else "wrong"]+=1
    return {k:dict(v) for k,v in x.items()}
def changes(rows,a,b):
    c=collections.Counter()
    for r,p,q in zip(rows,a,b):
        if key(p)==key(q):continue
        c["changed"]+=1
        pa,pb=correct(r,p),correct(r,q)
        if pb and not pa:c["fixed"]+=1
        if pa and not pb:c["broken"]+=1
        single=not r["review"] and len(r["expected"])==1
        if not single:c["changed_nonsingle"]+=1
        if not pb and not q["review"]:c["new_wrong_auto"]+=1
    return dict(c)
def texts(rows):return {" ".join(r["text"].lower().split()) for r in rows}
# Novel authored fault expressions, not a quota or generated permutations.
# All refer to an active public/utility fault; not inferred from test failures.
AUTH={
"kelectric":[
"light ni arhi","bjl aj subah se gayab","poori gali mein current chala gaya","mohallay ke sab ghar ek saath andheray mein hain","pados mein bhi meter ki display band hai supply nahi","har thori dair baad feeder gir jata hai","pankhay ruk ruk ke chal rahe hain voltage bohat girta hai","transformer se jalne ki boo aur dhuan nikal raha","bijli ka khamba jhuk ke taar neeche aa gaye","supply ke taar se chingari nikalti hai","teen ghanton se aik phase nahi mil raha","meter se pehle wali utility cable jal gayi","raat se load shedding khatam nahi hui","poore block mein bulbs bujhe paray hain","electric pole ko chhoone se current lag raha","line ki neutral wire toot gayi hai"],
"kmc":[
"gali ki pakki satah ukhar gayi hai","main sarak pe gaari ka tyre khadday mein phans jata hai","paidal chalne ka footpath toot gaya","road ki bajri nikal gayi hai","barsati nala mitti se bhar gaya","public street lamp bujha para hai","pul ki railing toot kar latak rahi","flyover ke farsh mein gehra surakh","sarak ka hissa dhans gaya hai","barish ka pani sadak par jama rehta hai barsati nikasi band","public raste ka slab toot gaya","gali ki sarkari batti raat ko nahi jalti","road par asphalt ukhar ke pathar bahar aa gaye","municipal underpass ki drainage band"],
"kwsc":[
"nal kholte hi bas hawa nikalti hai","pni ni mil raha","pani ki supply teen din se band","mohallay ka nalka khali hai boond nahi tapakti","peelay rang ka pani aa raha hai","peene ke pani se sewer ki boo aa rahi","water main se pani bahar beh raha hai","gutter ubal ke gharon mein ghus raha","sewer ka dhakkan gayab hai","pani ka pressure itna kam ke tanki nahi bhar rahi","municipal supply mein mitti aa rahi","sewer line jam hai","water board ki main pipe phat gayi","gatar ka pani wapas aa raha"],
"ssgc":[
"gas ni arhi","subah chai banane ko sui gas nahi mili","mohallay ke sab chulhon mein gas ki supply band","chulhay ki aag itni halki ke roti nahi pakti gas pressure kam","gas meter se seeti aur boo aa rahi","street ki gas pipeline se gas ris rahi","gas ki supply raat ko ruk jati hai","ssgc ki distribution line phat gayi","regulator ke joint se gas leak ho rahi","piped gas ka pressure gir gaya","poora block sui gas se mehroom hai","gas main mein pani ghus gaya hai"],
"sswmb":[
"gali mein kooray ka dher para hai","kachra uthany wali gari nahi ayi","public dustbin bhar ke bahar gir raha","koora kai roz se nahi uthaya gaya","safai wala jharoo lagane nahi aa raha","public waste collection point se kachra sarak tak phail gaya","mohallay mein murda janwar para hai","garbage truck ne collection band kar di","kachra kundi se badboo uth rahi hai aur dher barhta ja raha","public jagah par logon ka jama phenka hua koora nahi uth raha","municipal collection bin ka waste bahar bikhar gaya","gali mein safai nahi hui kachra para hai"],
"sbca":[
"imarat ka bojh uthane wala sutoon jhuk raha hai","building ki bunyad ke paas khudai se structure hil gaya","baghair manzoori aik aur manzil bana rahe hain","plaza ke load bearing pillar mein daraar hai","approved naqshay se bahar construction ho rahi hai","chhat ka concrete slab neeche gir raha hai","imarat ka structural support hata diya gaya hai","building girne ke qareeb hai deewar jhuk gayi","bina ijazat basement ki khudai chal rahi hai","ghair qanooni extra floor tayar ho raha","imarat ke pillar ka steel nazar aa raha aur concrete toot raha","manzoor shuda plan ke khilaf building ki extension ban rahi"]
}
def main():
    data=datasets(ROOT/"v56-data")
    train,cal,dev=data["train"],data["cal"],data["fresh_synthetic"]
    archive=ROOT/"v54-results"
    report=load(archive/"report.json");cfg=load(archive/"selection.json")["config"]
    files=[ROOT/"v51-results"/"cycle-4.joblib",ROOT/"v53-results"/"components.joblib",ROOT/"v48-results"/"mixed-60000.joblib",ROOT/"v49-results"/"checkpoint-150000.pt",ROOT/"v50-results"/"v50-components.joblib"]
    hashes={p.name:sha(p) for p in files}
    assert hashes==report["frozen_hashes"],"checkpoint hash mismatch"
    base=joblib.load(files[0]);saved=joblib.load(files[1]);bio=saved["bio"];heads=saved["heads"]
    assert saved["frozen_checkpoint_sha256"]==hashes[files[0].name]
    baseline=baseline_model(ROOT/"v48-results",ROOT/"v49-results",ROOT/"v50-results")
    print("RECOVERY_LOADED "+json.dumps({"hashes":hashes,"config":cfg,"checkpoint_bytes":sum(p.stat().st_size for p in files)}),flush=True)
    # Replay exact historic V56 decisions. Use artifacts for reference only,
    # never as training examples or as input features.
    oldref={}
    for line in (ROOT/"v56-baselines"/"v54"/"predictions.jsonl").read_text().splitlines():
        r=json.loads(line);oldref[(r["split"],r["id"])]=r["prediction"]
    def v50(rows):
        return [p for i in range(0,len(rows),100) for p in baseline.predict([r["text"] for r in rows[i:i+100]])]
    def preds(rows,old,h,measure=False):
        ps=[];lat=[]
        for r,p in zip(rows,old):
            st=time.perf_counter()
            e=evidence(r["text"],cache(base,bio,h,r["text"],"bio"))
            ps.append(policy(p,e,cfg)[0]);lat.append((time.perf_counter()-st)*1000)
        return ps,float(np.percentile(lat,95))
    oldcal=v50(cal);pc,lat=preds(cal,oldcal,heads)
    assert all(key(p)==key(oldref[("cal",r["id"])]) for r,p in zip(cal,pc)),"recovered baseline parity failure"
    print("RECOVERY_BASELINE_CAL "+json.dumps(same(cal,pc)),flush=True)
    # For replay, use only training spans, with deduplication and label conflict exclusion.
    items={k:{} for k in ("department","state")};conflicts={k:set() for k in items}
    for r in train:
        g=from_annotated(r,Partition.TRAIN).graph
        for i in g.issues:
            t=i.text
            for k in items:
                v=label(i,k)
                if v is None:continue
                z=" ".join(t.lower().split())
                if z in items[k] and items[k][z][1]!=v:conflicts[k].add(z)
                items[k][z]=(t,v)
    for k in items:
        for z in conflicts[k]:items[k].pop(z,None)
    # Exclude historical development overlap in authored clauses. Authored
    # examples are small targeted supervision, not a claim of human gold.
    blocked=texts(cal)|texts(dev)
    blocked|={" ".join(s["text"].lower().split()) for r in cal+dev for s in r.get("spans",[])}
    authored=[];counts={}
    for d,ss in AUTH.items():
        ss=[s for s in ss if " ".join(s.lower().split()) not in blocked]
        counts[d]=len(ss);authored.extend((d,s) for s in ss)
    # Existing V53 heads are trained on complete spans. Preserve original
    # class vocabulary, weights, BIO geometry, V50 and V54 arbitration.
    rng=random.Random(54009)
    selected={}
    for k in items:
        by=collections.defaultdict(list)
        for t,v in items[k].values():
            if v in heads.classes[k]:by[v].append((t,v))
        keep=[]
        for v,rr in sorted(by.items()):
            rng.shuffle(rr);keep.extend(rr[:600])
        for d,s in authored:
            v=d if k=="department" else "active"
            if v in heads.classes[k]:keep.append((s,v))
        rng.shuffle(keep);selected[k]=keep
    print("RECOVERY_TRAIN_DATA "+json.dumps({"authored":counts,"replay":{k:len(v) for k,v in selected.items()},"excluded_conflicts":{k:len(v) for k,v in conflicts.items()}}),flush=True)
    # One bounded head update at a time; accept only strict single gains on
    # selection with no correct case broken or additional wrong route.
    accepted=heads;current=pc;stages=[]
    for k in ("department","state"):
        trial=copy.deepcopy(accepted);trial.fit(k,selected[k])
        pr,_=preds(cal,oldcal,trial)
        delta=changes(cal,current,pr)
        a=same(cal,current)["single"]["correct"];b=same(cal,pr)["single"]["correct"]
        ok=b>a and not any(delta.get(x,0) for x in ("broken","new_wrong_auto","changed_nonsingle"))
        stage={"head":k,"before":a,"after":b,"delta":delta,"accepted":ok}
        print("RECOVERY_STAGE "+json.dumps(stage),flush=True);stages.append(stage)
        if ok:accepted=trial;current=pr
    # No selection or training on the historical development evaluation.
    olddev=v50(dev);pd,_=preds(dev,olddev,heads)
    assert all(key(p)==key(oldref[("fresh_synthetic",r["id"])]) for r,p in zip(dev,pd)),"development parity failure"
    final,_=preds(dev,olddev,accepted) if accepted is not heads else (pd,lat)
    delta=changes(dev,pd,final);m0,m1=same(dev,pd),same(dev,final)
    eligible=m1["single"]["correct"]>m0["single"]["correct"] and not any(delta.get(x,0) for x in ("broken","new_wrong_auto","changed_nonsingle"))
    # Actual plain authored regression examples are separate from training.
    probes=[("kelectric","light nhi aarahi"),("kelectric","kal raat se hamare ghar bijli nahi aa rahi hai"),("kmc","hamari gali sari tuti howi ha pichle do saal se"),("kwsc","pani ni arha"),("kwsc","nal se mailay rang ka pani aata hai"),("ssgc","gas nahi aa rahi hai"),("sswmb","ghar ke bahar kachra bohot hogya hai"),("sbca","bina manzoori extra manzil banai ja rahi hai")]
    probe=[{"text":t,"expected":[d],"review":False,"bucket":"single"} for d,t in probes]
    po=v50(probe);p0,_=preds(probe,po,heads);p1,_=preds(probe,po,accepted)
    # Warmed end-to-end singleton latency on actual recovered path.
    for r in probe[:2]:
        p=baseline.predict([r["text"]])[0];policy(p,evidence(r["text"],cache(base,bio,heads,r["text"],"bio")),cfg)
    latency=[]
    for r in cal[:25]:
        st=time.perf_counter();p=baseline.predict([r["text"]])[0];policy(p,evidence(r["text"],cache(base,bio,heads,r["text"],"bio")),cfg);latency.append((time.perf_counter()-st)*1000)
    assert hashes=={p.name:sha(p) for p in files}
    result={"research_only":True,"parity":{"cal":len(cal),"historical_development":len(dev)},"calibration":same(cal,current),"baseline":m0,"candidate":m1,"stages":stages,"delta":delta,"candidate_improved":eligible,"probes":[{"text":r["text"],"expected":r["expected"],"baseline":p,"candidate":q} for r,p,q in zip(probe,p0,p1)],"runtime":{"p95_ms":float(np.percentile(latency,95)),"peak_rss_mib":resource.getrusage(resource.RUSAGE_SELF).ru_maxrss/1024},"release_eligible":False,"limitations":["Historical synthetic development corpus, no independent gold.","Head updates only, archived V54 arbitration unchanged.","No hosting or production integration verified."]}
    write("report.json",result)
    if eligible:joblib.dump({"heads":accepted,"config":cfg,"frozen_hashes":hashes},OUT/"accepted-research-heads.joblib",compress=3)
    print("RECOVERY_RESULT "+json.dumps(result),flush=True)
if __name__=="__main__":main()
