"""Generate a balanced, fresh, span-annotated V48 curriculum and locked test partitions."""
import argparse,json,random,re,hashlib,itertools
from pathlib import Path
from collections import Counter
CAT=json.loads(Path(__file__).with_name("catalog.json").read_text())
DEPTS=tuple(CAT)
BUCKETS=("single","dual","causal","causal_independent","negated","resolved","review_triple","review_vague","review_conflict","review_out_of_scope")
FRAMES={
"train":(["banda is taraf bhi bhej den","main apni baat bata deta hun","ada hamari bhi sunen","complaint likhwa raha hun","aap se darkhwast hai","is mamlay ka notice len","ghar walon ki taraf se keh raha hun","yeh haal ab dekhen","saeen guzarish qabool karo","mujhe yeh kaam karwana hai","main yahan report darj kar raha","bhai aap ko bata raha","aaj phir majbooran likh raha","yeh kaam pending para hai"],["koi tareeqa nikalo","please ab team dispatch karo","mujhe proper jawab chahiye","kab tak dekhne aaoge","is dafa kaam adhura na chorna","ada hal karayo","aap waqt bata dein","complaint register kar lo","isi waqt notice lo","kaam karne wala bhej do","is ka record rakhen","please check karain"]),
"cal":(["hamare taraf ka mamla suniye","mein ek baat arz karun","aap khud muaina karen","main is waqt likh raha hun","bhala ye kab hoga","saeen itna bata den","aap tak baat pohanchani thi","ab ye complaint note karen","mein apki madad chahta hun","sir zara dekh lein","kal bhi yehi dekha","hum pareshan ho kar likh rahe"],["ab batana zaroor","zara solution ka waqt batao","hum aapka response dekhenge","kaun zimmedari lega","inspection kab mumkin hai","saeen koi raah dikhao","jaldi kisi ko bhej do","mamla pending na karen","is ka actual hal chahiye","ye request close na karna"]),
"test":(["kya meri taraf bhi sunwai hogi","aapko is baat ka pata hona chahiye","dekhiye main poori baat likhta hun","bhai koi to dekhne aaye","saeen hite takleef aa","humare ghar se keh ke bheja","mein chah raha hun kisi ko khabar ho","ab bas proper karwai chahiye","aapke paas yeh ittila deni hai","main ne khud yeh dekha","suno yeh mamla ab barh raha","aap isko note kar sakte hain"],["hamara kaam kis roz hoga","zara bataiye kahan jayen","hamari taraf bhi team aaye","is ki karwai ka jawab den","aakhir koi solution hoga","mujhe tasdeeq karke batayein","sir is ko dekhna mat bhoolna","ab itni si guzarish hai","sain kuch bandobast karo","report pe asal action chahiye"])}
REL={
"train":{"ind":["ek aur mustaqil shikayat sun lo","saath hi doosra fault report karo","is se alag naya kaam","ek aur cheez jis ka is se taluq nahi","doosri shikayat bhi note karo"],"cause":["is ka seedha nateeja ye hai","asal fault ki wajah se","ye pareshani usi ke sabab hai","isi ki waja se"],"neg":["yeh kehna durust nahi ke","is ilzam ki tasdeeq nahi ke","main is baat ko rad karta hun ke","aisa koi fault nahi ke"],"hist":["guzray dino mein report thi ke","pehle waqai masla ye tha ke","purana ticket is baare mein tha ke","pehli shikayat ye thi ke"],"fixed":["ab repair mukammal hai koi naya kaam nahi","lekin ye ab resolve ho gaya hai","ab us fault ki shikayat khatam","ab sab normal chal raha hai"]},
"cal":{"ind":["yeh alag report bhi hai","is ke saath unrelated fault","doosra kaam mustaqil tor par chahiye"],"cause":["is fault ke asar se","yeh usi kharabi ka nateeja hai","usi ki wajah se"],"neg":["yeh ilzam sach nahi ke","is dawe ko ghalat samjhen ke","ye baat main report nahi kar raha ke"],"hist":["pichlay waqt ka issue tha ke","pehli report mein kaha tha ke","yeh purana fault bataya tha ke"],"fixed":["ab repair ho chuki aur masla khatam","magar ab koi active shikayat nahi","ab us kaam ki completion ho gai"]},
"test":{"ind":["is baat ko chhor kar aur aik alag fault","doosra independent kaam bhi note karein","ek alag zimmedari ka mamla bhi hai"],"cause":["iski kharabi ke sabab aage","ye sab isi asal masle se hua","iska nateeja yeh nikla"],"neg":["yeh khabar afwah nikli ke","main ne check kia aisa nahi ke","meri shikayat hargiz yeh nahi ke"],"hist":["yeh guzri hui report ka zikr hai ke","pehle ka mamla bataun ke","last ticket mein likha tha ke"],"fixed":["lekin ab us par repair ho ke sab sahi hai","ab woh kaam nipat gaya aur koi issue nahi","ab purana fault dobara report nahi karna"]}}
LOC=["Shershah Colony","Tariq Road","Kati Pahari","Saadi Town","Model Colony","Gulshan e Maymar","Saeedabad","Khokhrapar","Jahangir Road","Saeed Goth","Defence View","Shah Latif Town","Memon Society","Railway Colony","Shahrah e Faisal","Naya Nazimabad","Abul Hasan Isphahani Road","Baloch Colony","Kharadar Market","Golimar Chowk","Naseerabad","Gulbahar","Firdous Colony","Malir Halt","Shireen Jinnah Colony","Mujahid Colony","KDA Chowrangi","Jut Line","Nishtar Road","Gulzar e Hijri","Bismillah Chowk","Shah Faisal Colony"]
TIMES=["aaj fajr ke baad","dopehar ki garmi mein","raat der se","chutti wale roz se","kal maghrib ke baad","subah office jaate waqt","guzishta haftay se","is mahine dusri martaba","raat ki shift khatam hote","barish thamne ke baad","school ke waqt se","sard hawa chalne ke baad","kaafi din ho chuke","sehar ke waqt","aaj namaz se laut ke","do roz pehle bhi"]
FILL=["main ne ghar se nikalte waqt yeh dekha","pados mein log bhi is baat se pareshan hain","apne kaam se chutti kar ke likh raha hun","main sirf waqia bata raha koi jhagra nahi","pichli report ka jawab kisi ne nahi diya","roz ka routine mutasir ho chuka","mobile pe type karne mein mushkil hai","bachon ne bhi is baat ka zikr kia","ghar ke buzurgon ne kaha report karo","hum chakkar laga ke thak chuke","kisi ka naam lena maqsad nahi","ab mazeed waqt zaya nahi kar sakte","hum ne apni taraf se jo mumkin tha kia","hamara waqt bhi qeemti hai","online form ki wajah se mukhtasar likh raha","sari baat meri nazar ke saamne hui","is se ghar wale tension mein hain","hamaray ilaqe ko bhi tawajjo milni chahiye"]
CAUSE={"kelectric":["motor chalne ka waqt nikal gaya pani ka alag fault nahi","ghar ka electric pump band hai kyunke bijli nahi","ghar ka routine bigra"],"kwsc":["gali par pani jama hai road ki alag kharabi nahi","is se ghar ka routine kharab hua","paidal guzarna mushkil hua"],"kmc":["guzarne walon ko dushwari hai","is jagah traffic rukta hai"],"ssgc":["ghar mein roti pakana mushkil hua","chulha istemal nahi kar sakte"],"sswmb":["makhiyan barh rahi aur badbu aa rahi","log us jagah se door guzar rahe"],"sbca":["rahgeer aur rehnay walay khaufzada hain","guzarne walon ko dar lagta hai"]}
# Only assert specific supply consequences for actual relevant faults.
VAGUE={"train":["kuch kharabi lagti hai magar source samajh nahi aata","sirf ek ajeeb si awaz hai kis cheez ki hai pata nahi","masle ki pehchan nahi ho pa rahi"],"cal":["fault kya hai iski abhi tasdeeq nahi","kuch ajeeb dekha hai service ka pata nahi"],"test":["sirf shak hai kis service ka masla hai confirm nahi","abhi tak samajh nahi aaya asal kharabi kya hai"]}
OUT={"train":["private dukan ke refund ka dispute hai","mera driving licence renew nahi hua","school ka admission ruka hua hai","courier parcel delivery ka masla hai"],"cal":["private tailor ne kapray kharab kar diye","bank account ki transaction reject hui","mobile company ka package activate nahi hua"],"test":["passport office se application ka jawab nahi mila","insurance premium ka dispute hai","private tuition fee zyada le rahe"]}
NOISE={"nahi":["nhi","ni","nai","nae"],"hai":["h","he","hy"],"raha":["rha","ra"],"rahi":["rhi","ri"],"gaya":["gya","gea"],"gayi":["gyi","gai"],"bijli":["bijlee","bjali"],"pani":["pany","paani"],"kachra":["kachera","kachraa"],"gutter":["gatar","guter"],"meter":["metar","mitar"],"imarat":["imart","emarat"],"transformer":["transfarmer","trnsformer"],"sarak":["sark","sadak"],"pressure":["presher","prshar"],"theek":["thk","thik"],"khud":["khd"],"wajah":["waja"]}
def key(s):return re.sub(r"[^\w]+"," ",s.lower()).strip()
def skeleton(s):return re.sub(r"\b\d+\b","<n>",key(s))
def noise(r,s):
    for a,v in NOISE.items():
        if r.random()<.27:s=re.sub(r"\b"+a+r"\b",r.choice(v),s,flags=re.I)
    return s
def sample(r,split,bucket,forced=None):
    rel=REL[split];d=forced or r.choice(DEPTS)
    def seed(d):
        n=r.randrange(len(CAT[d][split]));return f"{d}:{split}:{n}",CAT[d][split][n]
    def span(t,state,dept=None,seed=None,relation="root",**kw):
        return {"text":t,"state":state,"dept":dept,"seed":seed,"relation":relation,**kw}
    k,t=seed(d);issues=[span(t,"active",d,k)];labels=[d];review=False
    if bucket in ("causal","causal_independent"):
        effects=CAUSE[d] if d!="kelectric" or any(x in t for x in ("supply cut","light band","current nahi","bijli dobara on nahi","connection bhi utar")) else ["ghar ka routine bigra"]
        issues.append(span(r.choice(rel["cause"])+" "+r.choice(effects),"consequence",relation="consequence"))
    if bucket in ("dual","causal_independent","review_triple"):
        for d2 in r.sample([x for x in DEPTS if x!=d],2 if bucket=="review_triple" else 1):
            k2,t2=seed(d2);issues.append(span(r.choice(rel["ind"])+" "+t2,"active",d2,k2,"independent"));labels.append(d2)
        review=bucket=="review_triple"
    if bucket in ("negated","resolved"):
        d2=r.choice([x for x in DEPTS if x!=d]);k2,t2=seed(d2)
        h=span(r.choice(rel["neg"])+" "+t2 if bucket=="negated" else r.choice(rel["hist"])+" "+t2+", "+r.choice(rel["fixed"]),bucket,d2,k2,"historical")
        issues.insert(0 if r.random()<.55 else len(issues),h)
    if bucket=="review_conflict":
        d2=r.choice([x for x in DEPTS if x!=d]);k2,t2=seed(d2);issues=[span("kisi ne kaha "+t+" magar kisi aur ne kaha "+t2+" dono dawon ki tasdeeq nahi hui abhi asal fault maloom nahi","uncertain",relation="conflict",seeds=[k,k2])];labels=[];review=True
    if bucket=="review_vague":issues=[span(r.choice(VAGUE[split]),"uncertain")];labels=[];review=True
    if bucket=="review_out_of_scope":issues=[span(r.choice(OUT[split]),"out_of_scope")];labels=[];review=True
    style=r.randrange(12);a,z=FRAMES[split];contexts=[span(r.choice(a),"context",relation="context"),span(r.choice(z),"context",relation="context"),span(r.choice(LOC)+" "+r.choice(TIMES),"context",relation="context")]
    if style in (3,7,10):contexts.extend(span(x,"context",relation="context") for x in r.sample(FILL,r.randint(2,7)))
    if style==9:contexts.append(span(r.choice(["bc ye kya tamasha hai","saale kaam nahi karte","lanat hai aise intezam pe","kya bakwas chal rahi"]),"context",relation="context"))
    for q in issues:
        if style in (2,5,8,9,11):q["text"]=noise(r,q["text"])
    if style in (0,4,8):spans=issues+contexts
    elif style in (1,6,9):spans=contexts[:1]+issues+contexts[1:]
    elif style in (2,5,11):spans=contexts[:2]+issues+contexts[2:]
    else:spans=contexts[:3]+issues+contexts[3:]
    sep=r.choice([". ","; "," / ","\n",", "," - "," ","! "])
    text=sep.join(q["text"] for q in spans)
    return {"text":text,"expected":sorted(labels),"review":review,"bucket":bucket,"style":f"v48-{style}","spans":spans,"split":split}
def main(out,v44,v45,v47,authored):
    out.mkdir(parents=True,exist_ok=True);seen=set();masked=set()
    files=[v44/n for n in ["train.jsonl","validation.jsonl","test.jsonl","regression.jsonl"]]+[v45/"stress.jsonl"]+sorted(v47.glob("*.jsonl"))+[authored]
    for p in files:
        with p.open(encoding="utf-8") as f:
            for l in f:
                t=json.loads(l)["text"];seen.add(key(t));masked.add(skeleton(t))
    previous=len(seen);manifest={};seeds={}
    for split,n,seed in [("train",60000,48001),("cal",10000,48002),("test",20000,48003)]:
        r=random.Random(seed);count=Counter();sd=set();attempts=0;path=out/(split+".jsonl")
        with path.open("w",encoding="utf-8") as f:
            for i in range(n):
                bucket=BUCKETS[i%10];d=DEPTS[(i//10)%6] if bucket=="single" else None
                while True:
                    attempts+=1;q=sample(r,split,bucket,d);k=key(q["text"]);sk=skeleton(q["text"])
                    if k not in seen and sk not in masked and 1<=len(q["text"].split())<=200:break
                    if attempts>n*50:raise RuntimeError("generation exhausted")
                seen.add(k);masked.add(sk);q["id"]=f"V48-{split}-{i+1:06d}";count[bucket]+=1
                for s in q["spans"]:
                    if s.get("seed"):sd.add(s["seed"])
                    sd.update(s.get("seeds",[]))
                f.write(json.dumps(q,ensure_ascii=False)+"\n")
        seeds[split]=sd;manifest[split]={"rows":n,"buckets":dict(count),"authored_seeds":len(sd),"sha256":hashlib.sha256(path.read_bytes()).hexdigest()}
        print("V48_PARTITION",split,json.dumps(manifest[split]),flush=True)
    for a,b in itertools.combinations(seeds,2):assert not seeds[a]&seeds[b]
    report={"partitions":manifest,"prior_normalized_texts":previous,"exact_overlap":0,"number_masked_overlap":0,"seed_id_overlap":0,"synthetic":True,"limitations":["Fresh seed descriptions and phrase pools are synthetic, with overlapping municipal concepts; not guaranteed semantic or fuzzy near-duplicate independence.","No actual citizen submissions or independent native speaker review."]}
    (out/"manifest.json").write_text(json.dumps(report,indent=2));print("V48_MANIFEST",json.dumps(report),flush=True)
if __name__=="__main__":
    p=argparse.ArgumentParser()
    for a in ("out","v44","v45","v47","authored"):p.add_argument("--"+a,type=Path,required=True)
    a=p.parse_args();main(a.out,a.v44,a.v45,a.v47,a.authored)
