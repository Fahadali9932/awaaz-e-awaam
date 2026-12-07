"""V50 compositional scenario families from compatible assets and failure modes.
No claim of 3,000 independently authored real incidents."""
import argparse,hashlib,importlib.util,itertools,json,random,re,sys
from pathlib import Path
from collections import Counter
BASE=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location("v49_generator",BASE/"v49"/"generate.py")
old=importlib.util.module_from_spec(spec);spec.loader.exec_module(old)
T=json.loads(Path(__file__).with_name("scenario_taxonomy.json").read_text())
DEPTS=tuple(T["assets"])
# Every asset/failure pair is split by alternate phrasings. Group at the full
# asset/fault/wording tuple; semantic concepts deliberately remain shared.
def make_catalog():
    catalog={};metadata={}
    for d in DEPTS:
        rows=[]
        for a,asset in enumerate(T["assets"][d]):
            for f in T["compat"][d][a]:
                fault=T["faults"][d][f]
                for ai,alias in enumerate(asset[1:]):
                    for fi,phrase in enumerate(fault[1:]):
                        rows.append((f"{d}:{a}:{f}:{ai}:{fi}",alias+" "+phrase,a,f))
        # Reserve complete asset/failure combinations per partition when possible.
        combos=sorted({(a,f) for _,_,a,f in rows})
        rng=random.Random(5001+DEPTS.index(d));rng.shuffle(combos)
        n=len(combos);cal=set(combos[:max(1,n//5)]);test=set(combos[max(1,n//5):max(1,n//5)+max(1,n//5)])
        catalog[d]={k:[] for k in ("train","cal","test")}
        metadata[d]={k:[] for k in ("train","cal","test")}
        for key,t,a,f in rows:
            split="cal" if (a,f) in cal else "test" if (a,f) in test else "train"
            catalog[d][split].append(t);metadata[d][split].append({"id":key,"asset":a,"fault":f})
    return catalog,metadata
CAT,META=make_catalog()
# Fresh discourse frames; shared regional vocabulary is not claimed as semantic novelty.
old.CAT=CAT
old.P={
"train":{"intro":["main complaint ka asal sabab samjha deta hun","ada zara hik galh samjho","hamaray ghar walon ka kehna hai","yeh report mukhtasar magar zaruri hai","aap se keh raha hun khud aa kar dekho","hamne pehle bhi khabar ki thi","mujhe apni taraf ka haal batana hai","sain hite tawajjo dyo","yeh sari baat apne samne dekhi","ab aur intezar nahi kar sakte"],"end":["hamare ilaqe ko bhi team bhejein","yeh kaam ab rehna nahi chahiye","sain hal karyo","muaina karke asli jawab den","hum phir chakkar nahi lagana chahte","proper karwai ki ittila den","ab ye complaint pending na rakho","kaun iski zimmedari lega","kisi se keh kar karwa dein","yeh matter dekh kar batayen"],"ind":["iske baraks nahi balkay alag issue yeh hai","doosra kaam is se mustaqil hai","aur alaihda shikayat bhi hai","yeh apni jagah ek aur fault hai","is ke saath doosri service ka masla bhi","ek aur fault ka alag ticket chahiye"],"neg":[["yeh dawa main tasleem nahi karta ke",""],["","magar maine muaina kia yeh claim ghalat nikla"],["main is khabar ki wazeh tardeed karta hun ke",""],["","yeh ilzam durust nahi asal complaint doosri hai"],["meri report yeh nahi ke",""]],"resolved":[["pehle report mein masla tha ke","ab uski repair mukammal ho chuki"],["","yeh waqia purana hai ab masla khatam"],["pichle ticket ka matn tha ke","aaj sab sahi hai naya ticket mat banao"],["guzishta issue ka hawala hai ke","ab team kaam nipta chuki hai"]],"cause":["yeh isi asal kharabi ka downstream asar hai","usi fault ki bina par","yeh masla asal issue ke nateejay mein hai","jab asal issue theek hoga tab yeh asar bhi khatam"],"vague":["kuch awaz hai lekin source maloom nahi","koi cheez kharab lagti hai abhi department ka pata nahi","abhi tak koi fault identify nahi kar saka"],"out":["private darzi ne kapray waqt par nahi diye","bank ka credit card reject hua","private doctor ki fees ka dispute hai","courier ne mera parcel kho diya"],"conflict":[["aik report mein kaha gaya","jabke doosri report yeh hai","dono bayan mutazad hain abhi tasdeeq nahi hui"],["log aik baat kehte hain","magar doosray log kehte hain","kaunsi khabar sach hai abhi maloom nahi"]]},
"cal":{"intro":["meri taraf se ittila likh lein","sain ham bhi pareshaan hain","aaj yeh mamla aap ko bata raha hun","yeh guzarish aap tak pohanchani thi","main apni aankhon se dekh aya hun","sir ye baat samajhna zaruri hai","ab ham kya karein","ghar se nikal ke report ki hai"],"end":["kisi zimmedar se baat karwao","aap khud tasdeeq karke batana","is ki written karwai milni chahiye","itna intezar ho gaya ab hal do","sain is taraf nazar karo","complaint par update den","kaam kab complete hoga","please hamari bari bhi aaye"],"ind":["aur is se juda doosri problem","saath ek mustaqil complaint bhi hai","ek aur alag service ka fault suno"],"neg":[["is ilzam ko main rad karta hun ke",""],["","yeh waqia hua hi nahi"],["yeh khabar tasdeeq ke baad ghalat nikli ke",""]],"resolved":[["pehli complaint ka hawala hai ke","ab is par repair ka kaam ho chuka"],["","yeh pichlay waqt ka issue tha ab hal hai"],["purani shikayat mein yeh kaha tha ke","ab uska ticket band ho gaya"]],"cause":["yeh asar usi asal fault se hai","usi ki kharabi ke nateeje mein"],"vague":["source ka andaza nahi hua sirf awaz suni hai","asal problem identify nahi hui kaunsi service ka mamla hai maloom nahi"],"out":["private tuition ki fee ka jhagra hai","visa application ka response nahi aya","online shopping ka refund ruka hai"],"conflict":[["aik gawah bolta hai","doosra gawah bilkul ulat bolta hai","ab kis ki tasdeeq ho gi pata nahi"],["aik taraf se khabar yeh hai","doosri taraf se kaha gaya","dono dawon ki tasdeeq abhi baqi hai"]]},
"test":{"intro":["aapko yeh waqia sunana zaruri tha","ada hamari taraf hik maslo aa","main kisi par ilzam nahi laga raha bas bata raha","sir mere mutabiq yeh kaam baqi hai","ghar ke sab afraad pareshan hain","yahan se guzarne wala khud dekh sakta hai","sain hik wari khud dekhjo","main chahta hun poora record ho"],"end":["ab kaun is ka hal nikalay ga","iske muainay ka waqt bata dein","hamaray liye bhi action hona chahiye","sain kujh ta karyo","aakhir zimmedar se rabta kaise hoga","is dafa complaint theek jagah pohanchao","hamara masla note kar ke jawab den","please baat ko samajh kar team bhejna"],"ind":["yeh aik mukhtalif service ka bhi kaam hai","aur doosra waqia jis ka pehle se link nahi","is report se hat kar alag problem"],"neg":[["yeh meri shikayat qatai nahi ke",""],["","yeh sirf afwah thi muainay mein aisa nahi mila"],["jo ilzam lagaya gaya woh sach nahi ke",""]],"resolved":[["yeh guzri hui shikayat ka matn hai ke","ab iski marammat ho chuki aur koi fault nahi"],["","yeh masla tha lekin ab theek chal raha hai"],["pichli visit se pehle baat yeh thi ke","ab uski completion confirm ho gai hai"]],"cause":["yeh takleef isi asal kharabi se paida hui","iska seedha nateeja yeh nikla"],"vague":["kis utility ka fault hai abhi confirm nahi sirf shak hai","asal kharabi ab tak samajh nahi ayi"],"out":["private insurance claim reject hua","exam result ka number ghalat hai","private workshop ki repair payment ka dispute"],"conflict":[["mohalle ke aik shakhs ka dawa hai","doosri taraf ka bayan mukhtalif hai","kisi bayan ki tasdeeq nahi hui"],["aik zubani khabar yeh mili","dusri khabar us se bilkul alag hai","ab asal fault ka yaqini pata nahi"]]}}
old.LOC=["Haji Camp","Jinnah Square","Gulshan e Bunair","Memon Para","Gulshan e Usman","Baldia Sector 8","Ahsan Town","Khuda Ki Basti","Manghopir Road","Lyari Baghdadi","Bukhari Town","Gulistan Society","Saeed Manzil","Jamal Colony","Malir Saudabad","Shah Faisal Bridge","Liaquatabad No 10","Pak Colony","Bhittai Colony","Gulshan e Iqbal Block 13","Aziz Bhatti Road","Orangi Sector 5","Maripur Village","Mithadar","City Railway area","Nawab Colony","Yousuf Goth","Gulshan e Ghazi","Iqbal Market","Sultanabad Colony","Safoora Chowk","Gulberg Town"]
old.TIME=["aaj pehli roshni mein","raat ke aakhri pehar","kal din dhalnay par","office ki chhutti ke baad","barish rukte hi","subah bazaar khulne se pehle","jab school ki chhutti hui","pichlay haftay ki sham","abhi thori der pehle","garmi barhne ke waqt","jumay ki namaz ke baad","roz sham dhalne par","kai martaba is mahinay","raat ka khana khanay ke baad","kal se phir dobara","din ke darmiyan"]
old.FILL=["hamne apni taraf se pehle pata kia","bachon ko ghar mein sambhalna parta hai","padosi bhi apni baat keh chuke hain","mujhe office jana tha magar report kar raha hun","main sirf asal baat bata raha hun","kisi ki shikayat zaati tor par nahi karni","ab hum har roz yeh dekhte hain","ghar mein sab ne kaha isko likh do","mere paas sirf itni ittila hai","mohalle ke logon se bhi poocha","main kisi se behas nahi karna chahta","report likhne ke liye waqt nikala","ab bar bar phone karne ka faida nahi","yeh baat mere samne hui","hum se zyada waqt nahi nikala jata","sain hamari baat poori parho"]
old.EFFECT={d:["is se logon ko takleef ho rahi hai","ghar ka rozana routine mutasir ho raha","log us jagah par pareshan hain"] for d in DEPTS}
def key(t):return old.key(t)
def sk(t):return old.skeleton(t)
def main(out,priors,authored):
    out.mkdir(parents=True,exist_ok=True);seen=set();masked=set()
    for p in [x for root in priors for x in sorted(root.glob("*.jsonl"))]+[authored]:
        with p.open(encoding="utf-8") as f:
            for l in f:
                q=json.loads(l)
                if "text" in q:seen.add(key(q["text"]));masked.add(sk(q["text"]))
    prior=len(seen);manifest={};used={}
    for split,n,sv in [("train",60000,50001),("cal",10000,50002),("test",20000,50003)]:
        r=random.Random(sv);path=out/(split+".jsonl");count=Counter();seeds=set()
        with path.open("w",encoding="utf-8") as f:
            for i in range(n):
                bucket=old.BUCKETS[i%10];d=DEPTS[(i//10)%6] if bucket=="single" else None
                for _ in range(2000):
                    q=old.sample(r,split,bucket,d);k=key(q["text"]);s=sk(q["text"])
                    if k not in seen and s not in masked and 1<=len(q["text"].split())<=200:break
                else:raise RuntimeError("generation exhausted")
                seen.add(k);masked.add(s);q["id"]=f"V50-{split}-{i+1:06d}";count[bucket]+=1
                for z in q["spans"]:
                    if z.get("seed"):seeds.add(z["seed"])
                    seeds.update(z.get("seeds",[]))
                f.write(json.dumps(q,ensure_ascii=False)+"\n")
        used[split]=seeds;manifest[split]={"rows":n,"buckets":dict(count),"scenario_variants_used":len(seeds),"sha256":hashlib.sha256(path.read_bytes()).hexdigest()}
        print("V50_PARTITION",split,json.dumps(manifest[split]),flush=True)
    for a,b in itertools.combinations(used,2):assert not used[a]&used[b]
    total=sum(len(v) for d in CAT.values() for v in d.values())
    combos=sum(len({(x["asset"],x["fault"]) for vals in d.values() for x in vals}) for d in META.values())
    report={"partitions":manifest,"prior_unique_texts":prior,"exact_overlap":0,"number_masked_overlap":0,"seed_id_overlap":0,"compositional_scenario_variants":total,"asset_fault_combinations":combos,"authored_assets":sum(len(v) for v in T["assets"].values()),"authored_fault_families":sum(len(v) for v in T["faults"].values()),"human_written_validation":0,"synthetic":True,"limitations":["Asset/fault combinations split by partition; many variants share vocabulary and physical concepts. Not 3000 independently authored scenarios.","Synthetic generation cannot guarantee correctness of every combination or native speaker authenticity.","No independent human-written validation collected."]}
    (out/"manifest.json").write_text(json.dumps(report,indent=2));print("V50_MANIFEST",json.dumps(report),flush=True)
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--out",type=Path,required=True);p.add_argument("--prior",nargs="+",type=Path,required=True);p.add_argument("--authored",type=Path,required=True);a=p.parse_args();main(a.out,a.prior,a.authored)
