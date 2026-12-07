"""Fresh V51 scenario family corpus with explicit entity/fault supervision.
Partition by asset/failure combination; no historical evaluation replay."""
import argparse,importlib.util,json,hashlib,random,re,itertools,sys
from pathlib import Path
from collections import Counter
from contracts import from_annotated,Partition,digest
BASE=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location("v50_generator",BASE/"v50"/"generate.py")
v50=importlib.util.module_from_spec(spec);spec.loader.exec_module(v50)
old=v50.old;T=v50.T;DEPTS=tuple(T["assets"]);BUCKETS=old.BUCKETS
# Fresh lexical fault variants from taxonomy; split by distinct asset/failure combos.
CAT={};META={}
for d in DEPTS:
    CAT[d]={s:[] for s in ("train","cal","test")}
    META[d]={s:[] for s in ("train","cal","test")}
    combos=[(a,f) for a,fs in enumerate(T["compat"][d]) for f in fs]
    random.Random(5101+DEPTS.index(d)).shuffle(combos);n=max(1,len(combos)//5)
    for j,(a,f) in enumerate(combos):
        split="cal" if j<n else "test" if j<2*n else "train"
        asset=T["assets"][d][a];fault=T["faults"][d][f]
        for alias in asset[1:]:
            for phrase in fault[1:]:
                CAT[d][split].append(alias+" "+phrase)
                META[d][split].append((asset[0],fault[0],f"{d}:{a}:{f}"))
old.CAT=CAT
# New discourse wording pools; no benchmark-derived full complaints.
for split in ("train","cal","test"):
    p=old.P[split]
    extra={
        "train":{"intro":["bhai complaint mein pehle yeh samajh lo","main ne mukhtalif baaton ko check kia","sain aj asal galh budho"],"end":["ab iska responsible staff bhejo","sahi department ko yeh baat batana"],"ind":["ek aur alag report yeh hai","aur is se mustaqil fault bhi sun lo"],"neg":[["is baat ka main inkar karta hun ke",""],["","yeh ilzam ghalat nikla koi aisa fault nahi"]],"resolved":[["pichli dafa ka issue tha ke","ab us par kaam mukammal hai"],["","yeh purana mamla ab solve ho chuka"]],"cause":["yeh usi kharabi ke asar mein hai","is asal fault ke sabab hi"]},
        "cal":{"intro":["ab zara meri poori report sun len","main ne mauqa dekhne ke baad likha"],"end":["kisi se tasdeeq karwa ke batayein"],"ind":["doosra alaihda fault bhi note karen"],"neg":[["meri taraf se is khabar ki tardeed hai ke",""]],"resolved":[["pehli visit ka waqia hai ke","ab uski marammat complete hai"]],"cause":["usi asal masle ka asar hai"]},
        "test":{"intro":["ada yeh baat apko pohanchani thi","maine khud dekhne par faisla kia report karun"],"end":["is par haqeeqi karwai bataiye"],"ind":["is ke ilawa ek mustaqil report aur hai"],"neg":[["yeh afwah thi ke","lekin haqeeqat mein aisa kuch nahi"]],"resolved":[["yeh pichli shikayat ka zikr tha ke","ab repair ke baad woh masla nahi"]],"cause":["yeh takleef asal kharabi ka seedha nateeja hai"]}
    }[split]
    for k,v in extra.items():
        p[k]=v # use fresh frames for these fields
old.LOC=["Fishermen Colony","Memonabad","Haji Ibrahim Goth","Gulshan e Mazdoor","Sakhi Hassan","KDA Scheme 33","Kharadar","Dalmia","Azam Basti","Bhit Island","Ibrahim Hyderi","Lasi Goth","Mango Pir Colony","Gulshan e Iqbal Block 5","Landhi No 4","Ranchore Line","Masoom Shah Colony","Hijrat Colony","Juma Goth","Qasba Colony","Ahmed Nagar","Muslimabad","Kala Board","Hasan Square"]
old.TIME=["subah azaan ke baad","raat ki pehli shift","jab bazaar khula tha","kal dhoop dhalne par","office se wapsi ke baad","pichlay itwaar se","jab ghar walay aaye","kaafi arsay se","dopehar ki namaz ke baad","kal dopahar se","subah bachon ke jane par","raat hawa chalne par"]
old.FILL=["hamari report sunna zaruri hai","khud maine dekha aur phir likha","hum kisi se zaati behas nahi kar rahe","mobile par jaldi se type kar raha hun","maine padosiyon se poocha tha","ghar ka kaam bhi karna tha","aaj waqt mila to report ki","hum bas asal masla batana chahte hain"]
def annotate(q):
    for s in q["spans"]:
        if s.get("seed"):
            d,split,i=s["seed"].split(":");entity,fault,family=META[d][split][int(i)]
            s["entity"]=entity;s["fault"]=fault;s["family"]=family
    q["scenario_family"]="|".join(sorted({s["family"] for s in q["spans"] if "family" in s})) or q["bucket"]+":"+q["split"]
    return q
def key(t):return old.key(t)
def sk(t):return old.skeleton(t)
def main(out,priors,authored):
    out.mkdir(parents=True,exist_ok=True);seen=set();masked=set()
    for p in [x for root in priors for x in sorted(root.glob("*.jsonl"))]+[authored]:
        with p.open(encoding="utf-8") as f:
            for l in f:
                r=json.loads(l)
                if "text" in r:seen.add(key(r["text"]));masked.add(sk(r["text"]))
    prior=len(seen);manifest={};used={}
    # Pool of 40k fresh train candidates, 20k chosen adaptively. Untouched remainder
    # is not counted as trained. 5k calibration and 20k locked synthetic test.
    for split,n,sv in [("train",40000,51001),("cal",5000,51002),("test",20000,51003)]:
        rng=random.Random(sv);path=out/(split+".jsonl");count=Counter();families=set()
        with path.open("w",encoding="utf-8") as f:
            for i in range(n):
                bucket=BUCKETS[i%10];d=DEPTS[(i//10)%6] if bucket=="single" else None
                for _ in range(10000):
                    q=annotate(old.sample(rng,split,bucket,d));k=key(q["text"]);s=sk(q["text"])
                    if k not in seen and s not in masked and 1<=len(q["text"].split())<=200:break
                else:raise RuntimeError("generation exhausted")
                seen.add(k);masked.add(s);q["id"]=f"V51-{split}-{i+1:06d}";count[bucket]+=1
                families.update(z["family"] for z in q["spans"] if "family" in z)
                from_annotated(q,Partition.TRAIN if split=="train" else Partition.CALIBRATION if split=="cal" else Partition.LOCKED_TEST)
                f.write(json.dumps(q,ensure_ascii=False)+"\n")
        used[split]=families;manifest[split]={"rows":n,"buckets":dict(count),"asset_fault_families":len(families),"sha256":hashlib.sha256(path.read_bytes()).hexdigest()}
        print("V51B_PARTITION",split,json.dumps(manifest[split]),flush=True)
    for a,b in itertools.combinations(used,2):assert not used[a]&used[b]
    m={"partitions":manifest,"prior_unique_texts":prior,"exact_overlap":0,"number_masked_overlap":0,"cross_partition_asset_fault_overlap":0,"human_verified_count":0,"synthetic":True,"limitations":["Fresh normalized texts and held-out asset/fault pairs within this campaign. Prior taxonomy concepts and some contextual phrases are reused; not independently authored incidents.","Intermediate annotations generated by controlled templates, not independently human verified.","40k training pool, 20k selected for training. No locked final data used in learning."]}
    (out/"manifest.json").write_text(json.dumps(m,indent=2));print("V51B_MANIFEST",json.dumps(m),flush=True)
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--out",type=Path,required=True);p.add_argument("--prior",nargs="+",type=Path,required=True);p.add_argument("--authored",type=Path,required=True);a=p.parse_args();main(a.out,a.prior,a.authored)
