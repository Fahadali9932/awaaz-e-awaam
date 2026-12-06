"""Run008 large curriculum CPU training. No live writes or citizen data."""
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
OUT=Path("run008-output")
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
# Run008: retain the exact Run007 base, then add 30k targeted synthetic examples.
# The frozen validation and test sets above are unchanged.
run007_count=len(new)
for dept in DEPTS:
    new+=generate(real,"train",2,2000,"run008_noisy_single",primary=dept)
    print("Run008 noisy single",dept,2000,flush=True)
new+=generate(real,"train",3,3000,"run008_causal_context")
new+=generate(real,"train",5,3000,"run008_hard_context")
print("Run008 hard and causal context prepared",flush=True)
connectors=[" aur ", " aur doosra masla ", " is ke ilawa ", ". Saath hi ", "; ", " plus ", " aur alag se ", ". Ek aur shikayat: "]
for a,b in itertools.combinations(DEPTS,2):
    new+=generate(real,"train",4,300,"run008_dual_graph",a,b)
    made=0
    for i in range(300*100):
        if made==300: break
        ds=[a,b]
        if rng.random()<.5: ds.reverse()
        parts=[clause(d) for d in ds]
        if len(set(f for _,f in parts))!=2: continue
        t=parts[0][0]+rng.choice(connectors)+parts[1][0]+"."
        row={"text":t,"expected":sorted(ds),"scenario_family":"+".join(f for _,f in parts)}
        if add(row,new,"run008_dual_composed","train"): made+=1
    if made!=300: raise RuntimeError(f"Dual composition shortfall {a} {b}: {made}/300")
    print("Run008 dual pair",a,b,600,flush=True)
made=0
for i in range(2000*100):
    if made==2000: break
    ds=rng.sample(DEPTS,3)
    parts=[clause(d) for d in ds]
    if len(set(f for _,f in parts))!=3: continue
    t=parts[0][0]+rng.choice(connectors)+parts[1][0]+rng.choice(connectors)+parts[2][0]+"."
    row={"text":t,"expected":sorted(ds),"needs_review":True,"scenario_family":"+".join(f for _,f in parts)}
    if add(row,new,"run008_three_domain","train"): made+=1
if made!=2000: raise RuntimeError(f"Triple shortfall {made}/2000")
made=0
rng.shuffle(pool)
for core,pre,post,ctx in pool:
    row={"text":pre+core+ctx+post,"expected":[],"needs_review":True,"scenario_family":"run007_uncertain_"+str(ambiguous.index(core))}
    if add(row,new,"run008_ambiguous",None):
        made+=1
        if made==1000: break
if made!=1000: raise RuntimeError(f"Ambiguous shortfall {made}/1000")
assert len(new)==40000 and len(new)-run007_count==30000
train+=new
dump(OUT/"train.jsonl",train)
assert len({norm(r["text"]) for r in train+validation+fresh})==len(train+validation+fresh)
assert not {norm(r["text"]) for r in train}&blocked
counts=collections.Counter(r["source"] for r in train)
pair_counts=collections.Counter("+".join(r["expected"]) for r in new if r["source"]=="dual")
assert len(pair_counts)==15 and set(pair_counts.values())=={300}
manifest={"seed":SEED,"previous_training_rows":existing_count,"new_training_rows":len(new),"run007_added_rows":run007_count,"run008_added_rows":len(new)-run007_count,"total_training_rows":len(train),"validation_rows":len(validation),"fresh_synthetic_rows":len(fresh),"historical_rows":len(historic),"safety_rows":len(safety),"sources":dict(counts),"pair_counts":dict(pair_counts),"limitations":["Synthetic labels are not independently human validated.","Exact normalized-text disjointness, curriculum family separation; historical adversarial data has unknown family provenance.","Reused historical benchmark is regression only; newly generated test shares generator lineage. No production promotion permitted."]}
(OUT/"dataset_manifest.json").write_text(json.dumps(manifest,indent=2))
print("DATASET_MANIFEST",json.dumps(manifest),flush=True)
mlb=MultiLabelBinarizer(classes=DEPTS)
Y=mlb.fit_transform([r["expected"] for r in train])
V=mlb.transform([r["expected"] for r in validation])
features=build_feature_extractor()
X=features.fit_transform([r["text"] for r in train])
model=OneVsRestClassifier(LogisticRegression(class_weight="balanced",C=1.5,max_iter=1000,random_state=SEED))
model.fit(X,Y)
thresholds=tune_thresholds(model,features,[r["text"] for r in validation],V,departments=DEPTS)
artifact=export_model_artifact(features,model,thresholds,OUT/"candidate_model.json",departments=DEPTS)
print("TRAINING_COMPLETE",json.dumps(artifact),flush=True)
