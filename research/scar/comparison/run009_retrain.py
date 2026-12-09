"""Run009.1: targeted supervised retraining using historical train-only rows.
New examples are synthetic compositions, not independent citizen observations.
Keep frozen weights and thresholds for the repair-only comparator.
"""
import json, itertools, collections, os, re, hashlib, random
from pathlib import Path
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import MultiLabelBinarizer
from tools.ai_factory.training import build_feature_extractor, export_model_artifact
D=["kmc","kwsc","kelectric","ssgc","sswmb","sbca"]
src=Path(os.environ["RUN009_ARCHIVE"]); out=Path("run009-repair-output");out.mkdir(exist_ok=True)
def read(p):return [json.loads(l) for l in p.read_text().splitlines() if l.strip()]
def write(p,r):p.write_text("".join(json.dumps(x,ensure_ascii=False)+"\n" for x in r))
def key(t):return re.sub(r"[^\w]+"," ",t.casefold()).strip()
def row(t,ds,kind):return {"text":t,"expected":sorted(ds),"needs_review":len(ds)==0 or len(ds)>2,"source":kind,"category":kind}
# Separate authored issue inventories for training and stress evaluation.
TRAIN={
"kmc":["sarak toti pari hai","road par barish ka pani jama hai aur rasta dhans gaya","footpath ki eentain ukhar gayi hain","gali ki sarkari batti nahi jalti","pul ki railing toot gayi","barsati nala mitti se band hai","underpass ki satah toot rahi hai","traffic signal kharab hai"],
"kwsc":["nal kholte hain magar sirf hawa nikalti hai","peelay rang ka pani nal se nikal raha hai","gutter ka dhakkan gayab hai","pani ki main pipe phat gayi hai","mohallay mein pani ka pressure kam hai","sewer line jam hai","nal se ganday rang ka pani aa raha hai","gali ka manhole ubal raha hai"],
"kelectric":["light ni arhi","transformer se tel tapak raha hai","bijli ka voltage bar bar girta hai","feeder trip ho raha hai","khambay ki taar latak rahi hai","electric meter ki reading ghalat hai","mohallay ki bijli band hai","bijli ki line se chingari nikalti hai"],
"ssgc":["gas ni arhi","sui gas ka pressure kam hai","gas ki line se boo aa rahi hai","chulha gas na honay se nahi jalta","gas meter ki reading ghalat hai","gas regulator leak kar raha hai","sui gas ki supply band hai","gas ki pipe phat gayi hai"],
"sswmb":["kachra gari kayi din se nahi aayi","kooray ka dher uthaya nahi gaya","dustbin bhar kar bahar gir raha hai","gali mein safai wala nahi aata","truck public jagah par kachra phenk raha hai","kachra kundi se badboo aa rahi hai","murdah janwar sarak par para hai","ghar ka koora collection nahi ho raha"],
"sbca":["imarat ke sutoon jhuk rahe hain","manzoori ke baghair extra floor ban raha hai","building ki load bearing deewar mein daraar hai","plaza ki chhat girne wali hai","seal shuda imarat mein tameer jaari hai","building ki bunyad kamzor hai","approved naqshay ke khilaf tameer ho rahi hai","construction ki khudai se sath wali imarat hil rahi hai"]}
TEST={
"kmc":["gali ki pakki satah jagah jagah se ukhar chuki","sarak par gehre khadday hain aur brish ka pani bhara hai","raat ko public rastay ki battiyan bujhi rehti hain","paidal chalne wali patri ki slabs tut gayi hain"],
"kwsc":["nal kholne par hawa nikalti hai aur parosi bhi pani ko taras rahe hain","supply mein bhooray rang ka pani aa raha hai","sewer ka pani manhole se bahar ubal raha hai","sarkari pani ki pipeline se pani zaya ho raha hai"],
"kelectric":["bijlee aari nahi poora block andheray mein hai","electric khambay se sparks aa rahe hain","pankhay sab gharon mein ahista chal rahe hain voltage ka masla hai","transformr se dhuwan uth raha hai"],
"ssgc":["sui gas ki aag itni kamzor hai ke chai nahi banti","gass ka meter ris raha hai","piped gas subah se gayab hai","natural gas ki supply roz ruk jati hai"],
"sswmb":["gali ki collection gaari ko hafta ho gaya nahi aayi","kooray ki boriyaan uthayi nahi ja rahi","public dustbin se koora bahar nikal raha hai","mohallay ki jharoo safai nahi hui"],
"sbca":["imarat ka bojh sambhalne wala pillar apni jagah se hil gaya","building ka approved plan teen manzil ka hai magar chothi ban rahi hai","purani chhat ka concrete gir raha hai","load bearing support hata diya gaya hai"]}
NORMAL={"kmc":"sarak theek hai","kwsc":"pani ki supply theek hai","kelectric":"bijli aa rahi hai","ssgc":"gas aa rahi hai","sswmb":"kachra uth chuka hai","sbca":"imarat mein koi kharabi nahi"}
train=read(src/"train.jsonl")
selection=read(src/"selection.jsonl")
historic=read(src/"historical.jsonl"); fresh=read(src/"fresh.jsonl"); safety=read(src/"safety.jsonl")
blocked={key(r["text"]) for r in selection+historic+fresh+safety}
seen={key(r["text"]) for r in train}
added=[]
def add(t,ds,kind):
    k=key(t)
    if k not in seen and k not in blocked:added.append(row(t,ds,kind));seen.add(k)
for d in D:
    for t in TRAIN[d]:
        for pre in ("","bhai ","hamare ilaqay mein ","arz hai ke "):
            for post in (""," please check karen"," koi sunta nahi"," kai roz se yahi haal hai"):
                add(pre+t+post,[d],"new_single")
        for e in D:
            if e!=d:add(NORMAL[e]+" magar "+t,[d],"new_normal_context")
for a,b in itertools.combinations(D,2):
    for i,t in enumerate(TRAIN[a]):
        for j,u in enumerate(TRAIN[b]):
            for sep in (" aur "," or ",". Iske ilawa "):
                add(t+sep+u,[a,b],"new_dual")
                add(u+sep+t,[a,b],"new_dual")
    # same shared-ownership faults are separate observations, not extra departments
for d in D:
    for a,b in itertools.combinations(TRAIN[d],2):add(a+" aur "+b,[d],"new_same_dept")
for a,b,c in itertools.combinations(D,3):
    for i in range(8):add("; ".join(TRAIN[d][(i+j)%8] for j,d in enumerate((a,b,c))),[a,b,c],"new_three")
for t in ["hi","hello","l","n","abc","meter kharab hai","pipe kharab hai","pressure kam hai","kal gas band thi ab aa rahi hai","pehle pani band tha ab aa raha hai","kal bijli band thi ab aa rahi hai","salam bhai koi hai","mera masla samajh nahi aa raha","mobile kharab hai","ghar ka fridge nahi chalta"]:
    add(t,[],"new_review")
for a,b in [("light","gas"),("gas","light"),("bijli","pani"),("pani","gas")]:
    dep={"light":"kelectric","bijli":"kelectric","pani":"kwsc","gas":"ssgc"}
    for neg,verb in itertools.product(("nahi","nhi","ni"),("aa rahi","aarahi","arhi")):
        if "pani" in (a,b):continue # masculine agreement needs separate fixtures
        add(a+" "+neg+" "+verb+" na hi "+b+" "+verb+" hai",[dep[a],dep[b]],"new_coordinated_negation")
for t in ["bijli nahi aa rahi jis ki wajah se ghar ki pani ki motor band hai","light band hai iski wajah se motor nahi chal rahi","bijli band hai aur isi sabab pump nahi chal raha"]:
    add(t,["kelectric"],"new_causal")
# Test uses separate authored clauses and connector forms. Not truly independent human gold.
stress=[]
for d in D:
    for t in TEST[d]:
        stress.append(row(t,[d],"single"))
        for e in D:
            if e!=d:stress.append(row(NORMAL[e]+" lekin "+t,[d],"normal_context"))
for a,b in itertools.combinations(D,2):
    for i,t in enumerate(TEST[a]):
        for j,u in enumerate(TEST[b]):
            stress.append(row(t+" aur sath hi "+u,[a,b],"dual"))
            stress.append(row(u+"; doosri shikayat "+t,[a,b],"dual"))
for d in D:
    for a,b in itertools.combinations(TEST[d],2):stress.append(row(a+"; "+b,[d],"same_dept"))
for ds in itertools.combinations(D,3):
    for i in range(4):stress.append(row(". ".join(TEST[d][(i+j)%4] for j,d in enumerate(ds)),ds,"three"))
for t in ["good morning","q","??","mera meter theek nahi","koi line ka masla hai","kal gas nahi thi ab gas aa rahi hai","pehle bijli band thi ab theek hai","hamara tv toot gaya"]:
    stress.append(row(t,[],"review"))
# Remove collisions rather than silently leak training or duplicate tests.
unique={}
for r in stress:
    k=key(r["text"])
    if k not in seen and k not in blocked:unique[k]=r
stress=list(unique.values())
pairs=collections.Counter("+".join(r["expected"]) for r in added if r["source"]=="new_dual")
testpairs=collections.Counter("+".join(r["expected"]) for r in stress if r["source"]=="dual")
assert len(pairs)==len(testpairs)==15
manifest={"original_train":len(train),"additional":len(added),"training_total":len(train)+len(added),"additional_by_type":dict(collections.Counter(r["source"] for r in added)),"train_pairs":dict(pairs),"stress_pairs":dict(testpairs),"stress_rows":len(stress),"limitations":"Synthetic phrase compositions; no independent human labels; historical sets previously used. No universal accuracy claim."}
(out/"manifest.json").write_text(json.dumps(manifest,indent=2));write(out/"stress.jsonl",stress);write(out/"augmentation.jsonl",added)
print("REPAIR_DATA "+json.dumps(manifest),flush=True)
rows=train+added
f=build_feature_extractor();X=f.fit_transform([r["text"] for r in rows]);mlb=MultiLabelBinarizer(classes=D);Y=mlb.fit_transform([r["expected"] for r in rows])
weights=np.array([3. if r.get("source","").startswith("historical") else 1.5 if r.get("source","").startswith("authored") else 1.0 for r in train]+[1.5]*len(added))
class OVR:pass
m=OVR();m.estimators_=[]
for j,d in enumerate(D):
    model=LogisticRegression(class_weight="balanced",C=.5,max_iter=1000,random_state=701206).fit(X,Y[:,j],sample_weight=weights);m.estimators_.append(model);print("REPAIR_TRAINED "+d,flush=True)
base=json.loads((src/"regularized.json").read_text())
# Keep archived decision thresholds fixed for matched comparison; no threshold tuning on stress.
export_model_artifact(f,m,base["thresholds"],out/"retrained.json",departments=D)
print("REPAIR_TRAIN_COMPLETE",flush=True)
