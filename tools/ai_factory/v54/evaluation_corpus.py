"""V54 independent evaluation construction. No training data produced.
The contrastive pairs are controlled synthetic minimal changes, not citizen data."""
import sys,importlib.util,argparse,random,json,hashlib,itertools
from pathlib import Path
from collections import Counter
BASE=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(BASE/"v51"))
spec=importlib.util.spec_from_file_location("v53_generator",BASE/"v53"/"generate.py")
gen=importlib.util.module_from_spec(spec);spec.loader.exec_module(gen)
from contracts import from_annotated,Partition
old=gen.old;annotate=gen.annotate;key=gen.key;sk=gen.sk;DEPTS=gen.DEPTS
old.P["test"].update({
"intro":["aap tak yeh surat e haal pohanchana zaroori hai","hamne khud nikal kar dekha tha ab likh rahe hain","ada munhinji hik galh budho","poori baat ke baad hi zimmedari tay karein","is ilaqay ke rehne walon ki taraf se ittila hai"],
"end":["sir ab asal fault ka muaina chahiye","zimmedar amal kar ke ittila kare","is dafa sahi service ko report bhej dein","mauqe par aa kar tasdeeq karwa lein"],
"ind":["is ke barabar mein doosra bilkul alag kaam bhi hai","is se hat kar aik mukhtalif service ka fault","pehli kharabi se koi talluq nahi doosri shikayat","saath hi ek juda zimmedari ka mamla"],
"neg":[["jaanch ke baad yeh baat jhooti sabit hui ke",""],["","magar khud dekhne par aisa kuch nahi nikla"],["yeh mera dawa bilkul nahi ke",""],["","is ilzam ka koi saboot nahi waqia hua hi nahi"]],
"resolved":[["purane ticket mein yeh report darj thi ke","ab team kaam kar chuki service dobara chalti hai"],["","woh fault durust kar diya gaya hai ab naya kaam nahi"],["pichlay daur mein masla tha ke","aaj marammat ke baad service bahal hai"]],
"cause":["is bunyadi fault se hi yeh takleef paida hui","yeh us kharabi ke natije mein hua","sirf asal fault ke asar se yeh hua"],
"conflict":[["ek shakhs yeh kehta hai","dusri taraf ulat khabar hai","dono baton mein se kis ki tasdeeq hai pata nahi"],["pehla bayan yeh mila","dusra bayan is se mukhtalif hai","abhi haqeeqi fault ki tasdeeq nahi hui"]],
"vague":["sirf ek awaz sunai di hai service ka pata nahi","kharabi kis idaray ki hai abhi kuch maloom nahi"],
"out":["private university ki fee receipt issue hai","online bank transfer reverse nahi hui","mobile sim ki registration ka dispute hai"]})
FAULTS={
"kelectric":["transformer jal gaya hai","bijli ka meter disconnect hai","feeder bar bar trip karta hai","bijli ki supply band hai","electric cable toot gayi hai","meter se chingari nikalti hai"],
"kmc":["sarak pe gaddha hai","street light kharab hai","traffic signal band hai","footpath toot gaya hai","public park ki boundary gir gayi hai","underpass ki surface dhans gayi hai"],
"kwsc":["gutter band hai","water main phat gayi hai","pani ki supply band hai","manhole ka dhakkan gayab hai","sewer pipe leak kar rahi hai","nalke mein pressure kam hai"],
"ssgc":["gas meter leak kar raha hai","sui gas ki supply band hai","gas regulator kharab hai","gas pipeline phat gayi hai","gas ka pressure kam hai","gas valve jam hai"],
"sswmb":["kachra nahi uthaya gaya","dustbin bhar gaya hai","kachray ka dher laga hua hai","mara hua janwar nahi uthaya","garbage truck kachra gira raha hai","kachra jal raha hai"],
"sbca":["building ki deewar mein daraar hai","load bearing wall toot rahi hai","imarat ka pillar gir raha hai","unauthorized construction chal rahi hai","building ki chhat dhans rahi hai","structural beam crack ho gayi hai"]}
EFFECT={"kelectric":"motor nahi chal rahi","kwsc":"gali mein pani jama hai","ssgc":"khana pakana mushkil hai","kmc":"traffic ruk raha hai","sswmb":"badbu aa rahi hai","sbca":"rahgeer khaufzada hain"}
PREFIX=["ada zara report suno","main khud dekh kar likh raha hun","sain hamari galh budho","ghar ke samne jo dekha woh bata raha hun","padosi bhi pareshan hain","sir mauqa dekh kar report ki","hamne pehle bhi bataya tha","aaj ki asal report yeh hai","please poori baat sun lein","ab zimmedar ko bhejein"]
def contrastive(path,seen,masked):
    rng=random.Random(54003);rows=[];counts=Counter()
    def row(t,depts,review,bucket,pair,variant):
        return {"text":t,"expected":sorted(depts),"review":review,"bucket":bucket,"style":"v54-contrastive","id":f"V54-P{pair:04d}-{variant}","pair_id":f"V54-P{pair:04d}","variant":variant}
    for pair in range(1000):
        kind=pair%5
        for _ in range(5000):
            d,e,f=rng.sample(list(FAULTS),3);a,b,c=[rng.choice(FAULTS[x]) for x in (d,e,f)]
            pre=rng.choice(PREFIX)+"; ";post="; "+rng.choice(["ab team bhejo","mauqa check karwa dein","is report ka jawab dein","asal fault par karwai chahiye"])
            if kind==0:
                x=row(pre+a+"; "+b+post,[d,e],False,"dual",pair,"A")
                y=row(pre+a+"; yeh khabar ghalat hai ke "+b+post,[d],False,"negated",pair,"B")
            elif kind==1:
                x=row(pre+a+"; "+b+post,[d,e],False,"dual",pair,"A")
                y=row(pre+a+"; pehle report thi ke "+b+" magar ab repair mukammal hai"+post,[d],False,"resolved",pair,"B")
            elif kind==2:
                x=row(pre+a+"; isi wajah se "+EFFECT[d]+post,[d],False,"causal",pair,"A")
                y=row(pre+a+"; isi wajah se "+EFFECT[d]+"; is se alag "+b+post,[d,e],False,"causal_independent",pair,"B")
            elif kind==3:
                x=row(pre+a+"; "+b+post,[d,e],False,"dual",pair,"A")
                y=row(pre+a+"; "+b+"; "+c+post,[d,e,f],True,"review_triple",pair,"B")
            else:
                x=row(pre+a+post,[d],False,"single",pair,"A")
                y=row(pre+"aik gawah kehta hai "+a+" magar doosra kehta hai "+b+"; dono bayan mutazad hain tasdeeq nahi hui"+post,[],True,"review_conflict",pair,"B")
            if all(key(z["text"]) not in seen and sk(z["text"]) not in masked for z in (x,y)):break
        else:raise RuntimeError("contrastive uniqueness exhausted")
        for z in (x,y):
            seen.add(key(z["text"]));masked.add(sk(z["text"]));rows.append(z)
        counts[str(kind)]+=1
    with path.open("w",encoding="utf-8") as f:
        for r in rows:f.write(json.dumps(r,ensure_ascii=False)+"\n")
    return {"pairs":1000,"rows":2000,"pair_types":dict(counts),"sha256":hashlib.sha256(path.read_bytes()).hexdigest()}
def main(priors,out):
    out.mkdir(parents=True,exist_ok=True);seen=set();masked=set()
    for p in (p for root in priors for p in root.glob("*.jsonl")):
        with p.open(encoding="utf-8") as f:
            for l in f:
                q=json.loads(l)
                if "text" in q:seen.add(key(q["text"]));masked.add(sk(q["text"]))
    previous=len(seen);p=out/"test.jsonl";rng=random.Random(54002);ct=Counter();families=set()
    with p.open("w",encoding="utf-8") as f:
        for i in range(10000):
            bucket=old.BUCKETS[i%10];d=DEPTS[(i//10)%6] if bucket=="single" else None
            for _ in range(5000):
                q=annotate(old.sample(rng,"test",bucket,d));s=q["spans"];t=s[0]["text"]
                for z in s[1:]:t+=rng.choice([". ","; "," "," / ",", ","\n"," - ","! "])+z["text"]
                q["text"]=t;k=key(t);m=sk(t)
                if k not in seen and m not in masked:break
            else:raise RuntimeError("duplicate exhaustion")
            seen.add(k);masked.add(m);q["id"]=f"V54-test-{i:06d}";from_annotated(q,Partition.LOCKED_TEST)
            ct[bucket]+=1;families.update(z["family"] for z in s if "family" in z);f.write(json.dumps(q,ensure_ascii=False)+"\n")
    m={"prior_unique_texts":previous,"fresh_test":{"rows":10000,"buckets":dict(ct),"asset_fault_families":len(families),"sha256":hashlib.sha256(p.read_bytes()).hexdigest()},"contrastive":contrastive(out/"contrastive.jsonl",seen,masked),"normalized_overlap":0,"numeric_masked_overlap":0,"training_rows":0,"human_verified":0,"limitations":["Synthetic data uses inherited taxonomy and some context frames; no independent human annotation. Pair templates are controlled minimal edits, not independently authored real complaints. Duplicate check limited to supplied archives."]}
    (out/"manifest.json").write_text(json.dumps(m,indent=2));print("V54_DATA",json.dumps(m),flush=True)
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--prior",nargs="+",type=Path,required=True);p.add_argument("--out",type=Path,required=True);a=p.parse_args();main(a.prior,a.out)
