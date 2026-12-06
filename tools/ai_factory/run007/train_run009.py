"""Run007 isolated CPU training. No live writes, no genuine citizen data."""
import collections, hashlib, itertools, json, os, random, re, sys, unicodedata
from pathlib import Path
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.multiclass import OneVsRestClassifier
from sklearn.preprocessing import MultiLabelBinarizer
from tools.ai_factory.training import build_feature_extractor, tune_thresholds, export_model_artifact
from tools.ai_factory.curriculum.realizer import AutonomousCurriculumRealizer, SPLIT_FAMILIES
from tools.ai_factory.validators import has_pii

ROOT=Path("data/v11")
OUT=Path("run009-output")
OUT.mkdir(exist_ok=True)
DEPTS=["kmc","kwsc","kelectric","ssgc","sswmb","sbca"]
SEED=701206
rng=random.Random(SEED)
def norm(t):
    return re.sub(r"[^\w]+"," ",unicodedata.normalize("NFKC",t).casefold()).strip()
def read(path):
    return [json.loads(l) for l in path.read_text(encoding="utf-8").splitlines() if l.strip()]
def convert(row,source):
    t=row.get("text_sanitized") or row.get("text")
    labels=next((row[k] for k in ("expected_departments","department_labels","expected") if k in row and row[k] is not None),None)
    if labels is None: labels=[i["department_key"] for i in row.get("issues",[]) if "department_key" in i]
    labels=sorted(set(labels))
    if not t or not set(labels)<=set(DEPTS) or len(t.split())>200 or has_pii(t): return None
    return {"text":t,"expected":labels,"needs_review":bool(row.get("needs_review",False) or len(labels)>2 or not labels),"source":source,"category":row.get("category") or source,"family":row.get("scenario_family") or row.get("family_id") or ""}
def dump(p, rows):
    p.write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in rows),encoding="utf-8")
historic_paths=[ROOT/"eval_v13_5/v13_5_holdout_2000.jsonl",ROOT/"eval_v13_5/v13_5_three_dept_safety_50.jsonl",ROOT/"eval_v13_4/v13_4_holdout_500.jsonl",ROOT/"eval_v13_3/v13_3_holdout_1000.jsonl",ROOT/"eval_v13_2/v13_2_holdout_500.jsonl",ROOT/"eval_v13_1/adversarial_benchmark_2000.jsonl",ROOT/"adversarial_train/fresh_challenge_500.jsonl",ROOT/"splits/test_synthetic.jsonl",ROOT/"human_gold/locked_gold.jsonl"]
blocked={norm(r.get("text_sanitized") or r.get("text") or "") for p in historic_paths for r in read(p)}
seen=set(blocked)
# Historical benchmark is reused as a regression set, not a novel human test.
historic=[convert(r,"historical_v13_5") for r in read(historic_paths[0])]
safety=[convert(r,"three_department_safety") for r in read(historic_paths[1])]
assert all(historic) and all(safety) and len(historic)==2000 and len(safety)==50
dump(OUT/"historical.jsonl",historic)
dump(OUT/"safety.jsonl",safety)
def add(row, target, source, split=None):
    r=convert(row,source)
    if r is None or norm(r["text"]) in seen: return False
    family=r["family"]
    if split and family and family!="uncertain_review" and not set(family.split("+"))<=SPLIT_FAMILIES[split]: return False
    seen.add(norm(r["text"])); target.append(r); return True
def generate(real,split,level,count,source,primary=None,secondary=None):
    result=[]
    for i in range(count*100):
        g=real.plan_intent_graph(split,level,primary_dept=primary,secondary_dept=secondary)
        if primary and secondary and set(g.target_departments)!={primary,secondary}: continue
        if add(real.realize(g,length_tier=(i%4)+1),result,source,split):
            if len(result)==count: return result
    raise RuntimeError(f"Generation shortfall {source} {primary} {secondary}: {len(result)}/{count}")
# Freeze new validation/test BEFORE fitting. Group partition applies to curriculum rows.
valreal=AutonomousCurriculumRealizer(seed=SEED+1)
testreal=AutonomousCurriculumRealizer(seed=SEED+2)
validation=[]; fresh=[]
for lvl,n in [(1,100),(2,100),(3,150),(4,250),(5,100)]:
    validation+=generate(valreal,"validation",lvl,n,"validation_L"+str(lvl))
for lvl,n in [(1,100),(2,100),(3,150),(4,250),(5,100)]:
    fresh+=generate(testreal,"test",lvl,n,"new_synthetic_test_L"+str(lvl))
dump(OUT/"validation.jsonl",validation)
dump(OUT/"fresh.jsonl",fresh)
train=[]
for row in read(ROOT/"splits/train.jsonl"):
    add(row,train,"historical_train","train")
for row in read(ROOT/"adversarial_train/adversarial_train_2000.jsonl"):
    add(row,train,"historical_adversarial")
existing_count=len(train)
real=AutonomousCurriculumRealizer(seed=SEED)
new=[]
for a,b in itertools.combinations(DEPTS,2):
    new+=generate(real,"train",4,300,"dual",a,b)
    print("Pair trained dataset prepared:",a,b,300,flush=True)
new+=generate(real,"train",3,2000,"causal")
new+=generate(real,"train",2,1500,"informal")
# Construct same-department independent two-fault reports from distinct source families.
# Only combine clear one-department complaints, using original issue spans rather than long wrappers.
def clause(dept):
    for _ in range(100):
        g=real.plan_intent_graph("train",1,primary_dept=dept)
        if g.target_departments!=[dept]: continue
        r=real.realize(g,length_tier=1)
        return r["text_sanitized"].rstrip(".!? "),r["scenario_family"]
    raise RuntimeError("No single clause for "+dept)
# Keep same-department pairs and three-domain reports separate from ambiguous
# negative examples; do not stall the loop when a small vague-template pool is exhausted.
for group,count in [("same_department",1000),("three_domain",500)]:
    made=0
    for i in range(count*100):
        if made>=count: break
        ds=[DEPTS[made%6]]*2 if group=="same_department" else rng.sample(DEPTS,3)
        parts=[clause(d) for d in ds]
        if len(set(f for _,f in parts))<len(parts): continue
        text="; ".join(t for t,_ in parts)+". In alag masail ko dekha jaye."
        record={"text":text,"expected":sorted(set(ds)),"needs_review":len(set(ds))>2,"scenario_family":"+".join(f for _,f in parts)}
        if add(record,new,group,"train"): made+=1
    if made!=count: raise RuntimeError(f"{group} generated {made}/{count}")
# Explicitly authored uncertain scenarios, without inventing a specific fault.
ambiguous=[
 "samajh nahi aa raha ke asal masla kya hai",
 "hamari taraf koi masla hai lekin wajah maloom nahi",
 "pehle ki tarah sahulat nahi mil rahi magar kis cheez ki kami hai pata nahi",
 "kisi ne kaha yahan kuch kharab hai maine khud nahi dekha",
 "sirf itna pata hai ke log pareshan hain",
 "har dafa kehte hain ho jayega magar koi wazeh baat nahi batata",
 "kuch din se ajeeb surat e haal hai details maloom nahi",
 "pata nahi kis idaray se rabta karna chahiye",
 "mujhe kisi maslay ki khabar mili hai abhi tasdeeq nahi ki",
 "hamaray ilaqay ki halat pehle jaisi nahi wajah samajh nahi aati",
 "koi zimmedar jawab nahi deta lekin shikayat kis cheez ki hai maloom nahi",
 "kaha ja raha hai koi kharabi hui thi ab pata nahi sab theek hai ya nahi",
 "mujhe sirf madad chahiye abhi maslay ki tafseel nahi de sakta",
 "yahan kuch masail bataye ja rahe hain kis qisam ke hain pata nahi",
 "do afrad mukhtalif baat bata rahe hain asal haqeeqat maloom nahi",
 "mujhe shikayat darj karni hai lekin abhi waqia ki tasdeeq baqi hai",
 "situation theek nahi hai magar kisi khas nuqs ki nishandahi nahi hui",
 "mujhe nahi pata ye municipal issue hai ya kisi ka zaati masla",
 "aik cheez ki kharabi ka suna hai magar us ka naam tak maloom nahi",
 "bar bar masla hone ki baat hoti hai koi saboot ya tafseel nahi"
]
prefix=["","salam, ","arz hai ke ","bhai zara sunen, ","mohtaram afsar, "]
suffix=[""," please guide karen"," mazeed maloomat chahiye"," zara bata dein kahan rabta karun"," is ki tasdeeq karwa dein"," pehle tafseel maloom ki jaye"]
contexts=[""," hamare ilaqay mein"," mohallay ki taraf se"," aas paas ke logon se"," aaj ki baat hai"]
# Distinct combinations are synthetic augmentation, not independent observations.
pool=list(itertools.product(ambiguous,prefix,suffix,contexts))
rng.shuffle(pool)
made=0
for core,pre,post,ctx in pool:
    row={"text":pre+core+ctx+post,"expected":[],"needs_review":True,"scenario_family":"run007_uncertain_"+str(ambiguous.index(core))}
    if add(row,new,"ambiguous",None):
        made+=1
        if made==500: break
if made!=500: raise RuntimeError(f"Ambiguous generated {made}/500")
assert len(new)==10000
train+=new
dump(OUT/"train.jsonl",train)
assert len({norm(r["text"]) for r in train+validation+fresh})==len(train+validation+fresh)
assert not {norm(r["text"]) for r in train}&blocked
counts=collections.Counter(r["source"] for r in train)
pair_counts=collections.Counter("+".join(r["expected"]) for r in new if r["source"]=="dual")
assert len(pair_counts)==15 and set(pair_counts.values())=={300}
manifest={"seed":SEED,"previous_training_rows":existing_count,"new_training_rows":len(new),"total_training_rows":len(train),"validation_rows":len(validation),"fresh_synthetic_rows":len(fresh),"historical_rows":len(historic),"safety_rows":len(safety),"sources":dict(counts),"pair_counts":dict(pair_counts),"limitations":["Synthetic labels are not independently human validated.","Exact normalized-text disjointness, curriculum family separation; historical adversarial data has unknown family provenance.","Reused historical benchmark is regression only; newly generated test shares generator lineage. No production promotion permitted."]}
(OUT/"dataset_manifest.json").write_text(json.dumps(manifest,indent=2))
print("DATASET_MANIFEST",json.dumps(manifest),flush=True)
# Freeze Run007 training population before adding any new training material.
# The old historical and fresh regression sets are never used for model selection.
base_train=list(train)
hard={
"kmc":["srk pr gehra gaddha par gaya","mohallay ka rasta ukhar chuka hai","pul ki railing toot chuki hai","gali ka farsh dhans gaya","road ki bajri nikal kar bikhar gai","footpath ke slabs toot gaye","sarak ka kinara beth gaya hai","gali ki streetlight bujhi pari hai","pavement ka concrete ukhar gaya","nali barsati mitti se bhar gai","sadak beech se phat rahi hai","speed breaker toot kar khatra ban gaya"],
"kwsc":["nal kholte hain to boond bhi nahi nikalti","gatar ulta gharon mein aa raha hai","supply ka pipe phat ke beh raha hai","peenay wala pani kala nikalta hai","sewer ki line choke ho gai","manhole se gandagi ubal rahi hai","pani mein sewer ki boo aa rahi hai","main water pipe mein surakh hai","sarkari nal ka pressure khatam hai","gutter ka dhakkan gayab hai","sewer pipe beth gaya","water connection se pani tapak raha hai"],
"kelectric":["khambay se taar latak rahi hai","poori gali ki bjl ghaib hai","meter se chingari nikal rahi hai","voltage itna kam hai pankha nahi chalta","transformr jal gaya hai","har thori der feeder trip hota hai","bijli ka aik phase nahi aa raha","electric pole tedha ho chuka hai","light roz achanak chali jati hai","supply wire ka insulation utar gaya","khambay mein current aa raha hai","power cut raat bhar rehta hai"],
"ssgc":["gas ki boo pipe ke paas aa rahi hai","choolha mushkil se jalta hai gas kam hai","sui gas ka meter leak kar raha hai","gas ki supply mukammal band hai","gas pipe zameen se nikal kar toot gaya","gas regulator se hiss ki awaz aati hai","gas ka pressure raat ko gir jata hai","pipeline mein gas ka risao hai","gass subah se nahi aayi","gas connection ka valve kharab hai","gas meter band para hai","sui gas ki line damage hai"],
"sswmb":["kachray ka dher uthaya nahi ja raha","koora gali mein jama ho gaya hai","dustbin se garbage gir raha hai","safai ki gari haftay se nahi aayi","murdah janwar para sar raha hai","kachra jalne ka dhuan aa raha hai","waste collection bilkul band hai","dumper koora yahan phenk raha hai","kachray ki kundi bhar gai hai","sweeper roz nahi aata","plastic aur ghar ka koora sadak pe bikhra hai","garbage bags kisi ne nahi uthaye"],
"sbca":["imarat par baghair ijazat manzil ban rahi hai","building ki deewar mein moti daraar hai","plaza ki chhat girne wali hai","naqsha approve hue baghair tameer jaari hai","seal shuda building mein kaam phir shuru hai","construction mein khatarnak khudai ho rahi hai","purani imarat ka column toot raha hai","illegal floor banaya ja raha hai","building ka balcony hissa jhuk gaya","stop work order ke bawajood tameer chal rahi hai","imarat ki bunyad kamzor hai","construction site ki boundary deewar gir gai"]}
# Authored seed clauses are AI-authored, not human gold. Restrict variants to
# semantically transparent compositions; do not infer labels from keywords.
decoys={"kmc":"sarak theek hai","kwsc":"pani ki supply theek hai","kelectric":"bijli aa rahi hai","ssgc":"gas bilkul theek chal rahi hai","sswmb":"kachra pehle hi uth chuka hai","sbca":"imarat mein koi nuqs nahi"}
prefixes=["","bhai ","arz hai ","hamare ilaqay mein "]
requests=[""," fori muaina karein"," team bhej dein"]
custom=[]
for d,clauses in hard.items():
    for t in clauses:
        for p in prefixes:
            for q in requests:
                add({"text":p+t+q,"expected":[d]},custom,"authored_single")
        for other,neg in decoys.items():
            if other==d: continue
            add({"text":neg+" magar "+t,"expected":[d]},custom,"authored_hard_negative")
for a,b in itertools.combinations(DEPTS,2):
    for i,t in enumerate(hard[a]):
        for j in (0,3,7):
            u=hard[b][(i+j)%len(hard[b])]
            add({"text":t+"; "+u,"expected":[a,b]},custom,"authored_dual")
            add({"text":u+". Iske ilawa "+t,"expected":[a,b]},custom,"authored_dual")
for ds in itertools.combinations(DEPTS,3):
    for i in range(12):
        t=". ".join(hard[d][(i+3*j)%12] for j,d in enumerate(ds))
        add({"text":t,"expected":list(ds),"needs_review":True},custom,"authored_three")
# Keep only independently held-out original validation data for model selection,
# augmented with separate training-family safety calibration fixtures, not test data.
# These triples use validation-family graph material where available; no train rows.
vreal=AutonomousCurriculumRealizer(seed=99009)
rngv=random.Random(99009)
extra_val=[]
for i in range(20000):
    if len(extra_val)>=180: break
    parts=[]
    for j in range(3):
        g=vreal.plan_intent_graph("validation",1)
        r=vreal.realize(g,length_tier=1)
        rr=convert(r,"safety_calibration")
        if rr and len(rr["expected"])==1: parts.append(rr)
    if len(parts)!=3 or len({p["expected"][0] for p in parts})!=3: continue
    row={"text":"; ".join(p["text"].rstrip(".!? ") for p in parts),"expected":[p["expected"][0] for p in parts],"needs_review":True,"scenario_family":"+".join(p["family"] for p in parts)}
    if add(row,extra_val,"safety_calibration","validation"): pass
assert len(extra_val)==180
# Add separate authored vague validation items (no genuine citizen data).
for t in ["koi sahulat ka masla suna hai tafseel baad mein dunga","bas itna bata dein kis daftar jana hai","abhi maloom nahi kis cheez mein kharabi hai","mujhe shikayat ka asal sabab nahi pata","mohallay wale mukhtalif baat kar rahe hain","report karna hai lekin waqia confirm nahi","kis department ka kaam hai abhi nahi pata","sirf itna suna hai ke service mein kuch issue hai","abhi fault dekha nahi kis cheez ka hai","kuch log naraz hain magar masla wazeh nahi"]:
    add({"text":t,"expected":[],"needs_review":True},extra_val,"authored_validation_review")
selection=validation+extra_val
assert not {norm(r["text"]) for r in base_train+custom}&{norm(r["text"]) for r in selection+fresh+historic+safety}
dump(OUT/"selection.jsonl",selection)
dump(OUT/"custom_train.jsonl",custom)
dump(OUT/"train.jsonl",base_train+custom)
print("RUN009_DATA",json.dumps({"base":len(base_train),"authored_augmented":len(custom),"selection":len(selection),"custom_sources":dict(collections.Counter(r["source"] for r in custom))}),flush=True)
mlb=MultiLabelBinarizer(classes=DEPTS)
mlb.fit([[]])
V=mlb.transform([r["expected"] for r in validation])
def fit(name, rows, C, historical_weight=1, custom_weight=1):
    Y=mlb.transform([r["expected"] for r in rows])
    features=build_feature_extractor()
    X=features.fit_transform([r["text"] for r in rows])
    # sklearn OneVsRestClassifier sample_weight routing is version dependent.
    # Explicit per-label LR fitting retains identical export format.
    weights=np.array([historical_weight if r["source"].startswith("historical") else custom_weight if r["source"].startswith("authored") else 1.0 for r in rows])
    if historical_weight==1 and custom_weight==1:
        model=OneVsRestClassifier(LogisticRegression(class_weight="balanced",C=C,max_iter=1000,random_state=SEED))
        model.fit(X,Y)
    else:
        class WeightedOVR:
            def predict_proba(self,X):
                return np.column_stack([m.predict_proba(X)[:,1] for m in self.estimators_])
        model=WeightedOVR()
        model.estimators_=[]
        for j in range(Y.shape[1]):
            m=LogisticRegression(class_weight="balanced",C=C,max_iter=1000,random_state=SEED)
            m.fit(X,Y[:,j],sample_weight=weights)
            model.estimators_.append(m)
    thresholds=tune_thresholds(model,features,[r["text"] for r in validation],V,departments=DEPTS)
    artifact=export_model_artifact(features,model,thresholds,OUT/(name+".json"),departments=DEPTS)
    print("CANDIDATE",name,json.dumps(artifact),flush=True)
fit("reference_run007",base_train,1.5)
fit("balanced",base_train+custom,1.0,2.0,1.5)
fit("regularized",base_train+custom,0.5,3.0,1.5)
fit("focused",base_train+custom,2.0,2.0,2.0)
