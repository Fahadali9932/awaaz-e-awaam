"""New component repair corpus. New discourse frames and mixed separators;
asset/fault pairs remain disjoint within this campaign, as in V51.
No prior evaluation record may enter training."""
import sys,json,random,hashlib,argparse
from pathlib import Path
from collections import Counter
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"v51"))
from generate_learning import old,annotate,key,sk,DEPTS,BUCKETS
from contracts import from_annotated,Partition
# Vary scope position and wording in both positive and negative examples.
old.P["train"].update({
"intro":["meri baat ko sirf waqia samajh kar parho","ghar se phone par likh raha hun","hamne kal ilaqay ka chakkar lagaya","sain hik arz aa","pehle meri baat suno phir faisla karna"],
"end":["ab asal kaam par team bhejo","yeh report zimmedar tak pohanchni chahiye","is par number laga kar jawab den","sahi jagah par forward karna","hamare ilaqay ka muaina karwa dein"],
"ind":["iska doosray fault se koi lena dena nahi aur","ek aur alag service ki kharabi hai","dusri taraf yeh bhi kharab hai","saath hi ek mustaqil shikayat","is ke ilawa alag mamla yeh hai"],
"neg":[["maine khud tasdeeq ki ye baat sach nahi ke",""],["","yeh sirf afwah hai aisa waqia hua nahi"],["is ilzam ko rad kar raha hun ke",""],["kisi ne ghalat kaha ke",""],["","magar yeh claim bilkul ghalat hai"],["meri complaint is baat par nahi ke",""],["","muainay mein is khabar ki tardeed hui"],["yeh fault report nahi kar raha ke",""]],
"resolved":[["pehle ticket mein yeh fault tha ke","ab repair ho gayi sab theek hai"],["","yeh purana masla tha ab hal ho chuka"],["guzray haftay ki shikayat thi ke","ab technician ne marammat mukammal kar di"],["","ab service normal hai aur koi active fault nahi"],["last complaint ka zikr kar raha hun ke","ab uska kaam khatam hai"],["","yeh repair ke baad ab sahi chal raha hai"]],
"cause":["is asal fault ki wajah se doosri takleef","yeh sirf usi ka nateeja hai","iski kharabi ke sabab","yeh alag fault nahi balkay usi ka asar"],
"conflict":[["ek aadmi ka dawa hai","magar doosri khabar mein","dono baatein mutazad hain tasdeeq nahi hui"],["aik gawah kehta hai","dusra gawah kuch aur bolta hai","asal fault ka abhi yaqini pata nahi"]],
"vague":["kuch masla lagta hai par source maloom nahi","kis service ki kharabi hai abhi identify nahi hui","sirf ajeeb awaz aa rahi hai kuch confirm nahi"],
"out":["private bank ki transfer ruki hai","online order refund nahi mila","passport renewal ka jawab nahi aya","private school admission mein issue hai"]})
old.P["test"].update({
"intro":["hamaray ghar walon ne kaha haqeeqat likh do","ada aj nazron se jo dekha woh arz hai","aap ki team ko asal surat e haal batani hai"],
"end":["is dafa mauqe ka survey zarur karwana","jald kisi se sach maloom karwa dein","report ka sahi zimma tay kar dein"],
"ind":["pehli baat apni jagah doosra fault bhi note karna","iske sath be taluq ek aur kharabi","yeh naya mamla hai us pehle issue se koi taluq nahi"],
"neg":[["yeh baat tasdeeq par be bunyad sabit hui ke",""],["","lekin jaanch mein aisa waqia mila hi nahi"],["is report ka matlab hargiz yeh nahi ke",""],["","yeh dawa haqeeqat ke khilaf nikla"]],
"resolved":[["purane record mein darj tha ke","ab kaam nipat chuka service bahal hai"],["","woh guzra hua fault tha aaj bilkul sahi hai"],["team anay se pehle baat thi ke","ab masla dobara report karne ki zarurat nahi"]],
"cause":["isi asal maslay ke natijay mein takleef hui","yeh us kharabi ka seedha asar nikla","is se paida hone wali pareshani yeh hai"],
"conflict":[["ek zubani ittila mein kaha","doosri ittila bilkul mukhtalif thi","abhi kisi ki baat par yaqeen nahi kar sakte"],["mohalle mein aik bayan aaya","us ke baraks dusra bayan hai","asal surat e haal ki tasdeeq abhi nahi hui"]],
"vague":["ajeeb surat e haal hai kis idaray ka fault hai khabar nahi","kis cheez se awaaz nikli ab tak samajh nahi aya"],
"out":["private medical lab ki receipt ghalat bani","mobile network ka data package renew nahi hua","private insurance document wapas nahi mila"]})
def main(prior,out):
    out.mkdir(parents=True,exist_ok=True);seen=set();masked=set()
    for p in prior.glob("*.jsonl"):
        for l in p.open(encoding="utf-8"):
            q=json.loads(l);seen.add(key(q["text"]));masked.add(sk(q["text"]))
    prior_count=len(seen);man={}
    for split,n,seed in [("train",16000,53001),("test",6000,53002)]:
        rng=random.Random(seed);p=out/(split+".jsonl");ct=Counter();families=set()
        with p.open("w",encoding="utf-8") as f:
            for i in range(n):
                bucket=BUCKETS[i%10];d=DEPTS[(i//10)%6] if bucket=="single" else None
                for _ in range(3000):
                    q=annotate(old.sample(rng,split,bucket,d))
                    # Recombine span separators, unlike the uniform old generator.
                    s=q["spans"];t=s[0]["text"]
                    for z in s[1:]:t+=rng.choice([". ","; "," "," / ",", ","\n"," - ","! "])+z["text"]
                    q["text"]=t;k=key(t);m=sk(t)
                    if k not in seen and m not in masked:break
                else:raise RuntimeError("duplicate exhaustion")
                seen.add(k);masked.add(m);q["id"]=f"V53-{split}-{i:06d}"
                from_annotated(q,Partition.TRAIN if split=="train" else Partition.LOCKED_TEST)
                families.update(z["family"] for z in s if "family" in z);ct[bucket]+=1;f.write(json.dumps(q,ensure_ascii=False)+"\n")
        man[split]={"rows":n,"bucket_counts":dict(ct),"families":sorted(families),"sha256":hashlib.sha256(p.read_bytes()).hexdigest()}
        print("V53_DATA",split,json.dumps({**man[split],"families":len(families)}),flush=True)
    assert not set(man["train"]["families"])&set(man["test"]["families"])
    (out/"manifest.json").write_text(json.dumps({"partitions":man,"prior_v51_texts":prior_count,"normalized_overlap":0,"numeric_masked_overlap":0,"human_verified":0,"limitations":"New synthetic wording and mixed separators; asset/fault taxonomy and some contextual frames inherited; exact overlap checked against V51 only."},indent=2))
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--prior",type=Path,required=True);p.add_argument("--out",type=Path,required=True);a=p.parse_args();main(a.prior,a.out)
