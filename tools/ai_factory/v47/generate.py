"""V47 structured synthetic curriculum: freeze partitions before any learning."""
import argparse,json,random,re,hashlib
from pathlib import Path
from collections import Counter
CAT=json.loads(Path(__file__).with_name("catalog.json").read_text(encoding="utf-8"))
DEPTS=tuple(CAT)
SIZES=(60000,40000,30000,30000,20000,20000)
BUCKETS=("single","dual","causal","causal_independent","negated","resolved","review_triple","review_vague","review_conflict","review_out_of_scope")
STAGE_BUCKETS=(("single",),("dual",),("causal","causal_independent"),("negated","resolved"),("review_triple","review_vague","review_conflict","review_out_of_scope"),BUCKETS)
FRAMES={
"train":(["main is liye likh raha hun","mere khayal se koi zimmedar to hai","mohtaram zara tawajjo den","bhai ap log check kro","dost ne kaha yahan batao","saeen ek guzarish hai","qasam se tang hain","yeh kaam reh gaya hai","sunen hamari baat","ab tak kuch hua nahi","buzurgon ki taraf se likh raha","ye kis ka kaam hai","ada suno","aapko ittila de raha","hamare ilaqay ka haal dekho","masla sirf itna sa hai"],["jaldi se dekh ke batain","kuch practical intezam karen","wapis response chahiye","is ka inspection karwaen","team ko samjha den","kitni martaba bolun","is dafa kaam karwa den","ab aur delay nahi","please report forward kro","aakhir banda kab milega","time bata den","sirf tasalli nahi kaam chahiye","ab isay ignore mat karen","hamari bhi sun lo","yaar ye kya baat hui","saeen meherbani karo"]),
"eval":(["baat sun lijiye","aaj ye likhna para","koi meri madad kar sakta","hamein bas itna bata dein","ab kis darwazay pe jayen","sahab aap hi dekhen","mujhe samajh nahi arha kis se kahun","is ilaqay ki fikr karen","ham bhi complaint dena chahte","ada zara khabar lo","uff kya haal bana dia","mein dobara bata raha","kisi ne kaha yahan likho","koi jawab hi nahi deta"],["mujhe batain ab kya hoga","aaj hi koi update mil sakta","theek hone ki umeed kab hai","is pe nazar dalna","kya koi technician aayega","kaghazi karwai na karen","ye request pending mat rakhna","kaun dekhne aayega","iska hal kab niklega","sain madad kayo","yahan bhi team bhejna","sir ab to kuch karo","jawab zaroor den","hum intizar mein hain"]),
"final":(["sunwai kahan hoti hai","ek baat samjha dun","main is ka gawah hun","kia hum apna masla likh sakte","aap se seedha keh raha","hadd se zyada ho gaya","ghar se keh ke bheja hai","kuch der tawajjo de do","ada hite bhi dekh","kisko samjhaen ye baat","ye mamla bohat lamba ho gaya","arrey koi sun bhi raha","ab batana zaruri hai","main chakkar kha chuka hun"],["hamari baari kab aayegi","zara tasdeeq karwa ke batana","koi solution nikalna","complaint ko pending na rakhna","muaina karne wala bhej do","jawab mil jaye bas","ye baat yaad rakhna","kitna waqt lagega ye batao","is martaba actual kaam karen","kuch to nateeja nikle","saeen zara hal nikalo","hum wapis call nahi karna chahte","batao kaun dekh raha","ab mazeed intizar mushkil hai"])}
LOC=["Mominabad","Ittehad Town","Shanti Nagar","Taiser Town","Sakhi Hassan","Chakra Goth","Bhitaiabad","Dhoraji","KDA Scheme","Sultanabad","Metroville","Bakra Piri","Juna Market","Kalakot","Agra Taj","Usmanabad","Lasi Goth","Sachal Goth","Gharibabad","Azizabad","Karimabad","Pahar Ganj","Ahsanabad","Hijrat Colony","Qayyumabad","Nusrat Bhutto Colony","Ali Muhammad Goth","Rehri Goth","Abidabad","Chishti Nagar","Bukhari Colony","Natha Khan","Azam Basti","Akhtar Colony","Kausar Niazi Colony","Mughal Hazara Goth"]
TIME=["fajr se pehle","dopehar guzarnay ke baad","raat bhar","pichlay itwar se","kaafi arsa ho gaya","kal sham ke bad","is hafte dobara","subah uth ke dekha","rozana isi waqt","pichle mahinay se","sehri ke waqt","eid se pehle bhi","jumerat se","raat ki duty se laut kar","aaj school ke waqt","jab se garmi shuru hui","kai roz se","namaz ke baad se","do hafta ho gaya","mausam badalne se pehle"]
CONTEXT=["mujhe roz duty se laut kar ye dekhna parta","ghar walon ko maine tasalli di thi","hamare ghar mein buzurg bhi hain","paise aur waqt zaya ho rahe","pehle zubani report ki thi","padosi apni taraf se koshish kar chuke","school se bachay lautay to bhi ye haal tha","kisi ne kaha sirf online shikayat lo","main mobile se mushkil se likh raha","sari baat apni aankhon se dekhi","ghar ka routine mutasir hai","main kisiko ilzam nahi dena chahta","hum ghareeb log roz chakkar nahi laga sakte","ab sirf written record chahiye","ye mamla pichli baat se alag hai","main pehle waqt nikal nahi saka","hum kisi se larna nahi chahte","mohalle ke kai logon ne yahi kaha","main chahta hun koi zimmedar khud dekhe","hamare paas kaam ka aur bhi bojh hai","pata karne ko logon se poocha tha","kisi ne purani report ka status nahi bataya","aapki website pe pehli baar likh raha hun","main apni taraf se mukammal baat bata raha"]
REL={
"train":{"independent":["waqai ek doosra kaam bhi hai","is se hat ke yeh bhi report hai","alaihda se is par bhi kaam chahiye","baqi ek naya masla ye hai"],"causal":["us fault ke nateejay mein","is sabab se","yehi fault ho to","isi kharabi ka asar hai ke"],"negated":["meri taraf se is baat ki tasdeeq nahi ke","ye ghalat fehmi door karo ke","ye claim durust nahi ke"],"resolved":["pehle report thi ke","guzishta shikayat thi ke","purana mamla ye tha ke"],"fixed":["ab is par kaam mukammal ho chuka","ab fault khatam ho chuka hai","ab is ki zarurat nahi sab normal hai"]},
"eval":{"independent":["doosri taraf alag kaam ye bhi","yeh aik aur unrelated report hai","doosra fault bhi note karen"],"causal":["isi masle ka nateeja","is fault ki wajah se hi","usi kharabi ki bina par"],"negated":["ye tasdeeq nahi hoti ke","aisi baat sach nahi ke","main is fault ko report nahi kar raha ke"],"resolved":["guzray waqt mein kaha tha ke","pichlay ticket par yeh likha tha ke","pehle wali shikayat yeh thi ke"],"fixed":["aaj ye mamla hal ho chuka hai","ab is ka koi active fault nahi raha","is par repair ho gayi ab theek hai"]},
"final":{"independent":["yeh baat apni jagah ab alag report suno","us ke saath ek aur mustaqil fault bhi hai","aur ye doosra kaam apni jagah zaruri hai"],"causal":["yeh sab usi fault ke sabab ho raha","is kharabi se hi aage yeh masla bana","jab tak asal fault theek nahi ye asar rahega"],"negated":["baat ko ghalat na samjhen aisa nahi ke","main ne confirm kiya ye khabar durust nahi ke","logon ki ye baat sirf afwah hai ke"],"resolved":["yeh purani baat bata raha hun ke","last complaint mein yeh tha ke","guzishta report ka matn yeh tha ke"],"fixed":["lekin ab us kaam ki completion ho chuki","ab woh complaint khatam sab sahi hai","ab koi naya kaam us par nahi chahiye"]}}
CONSEQUENCE={"kelectric":["ghar ka routine ulat gaya","electric fault ke baghair ye pareshani na hoti"],"kmc":["guzarne mein mushkil ho rahi","rahgeer ko chot ka dar hai"],"kwsc":["ghar walay is se pareshan hain","rozmarra ka kaam ruk raha"],"ssgc":["ghar ka khana aur routine mutasir hai","logon ko is se bohat pareshani hai"],"sswmb":["badbu ki wajah se log tang hain","makhiyan barh gai hain"],"sbca":["rehne walay khauf mein hain","passers by door se guzarte hain"]}
VAGUE={"train":["hamare yahan kuch theek nahi chal raha lekin cheez ka naam maloom nahi","kisi tarah ki awaz aati hai pata nahi kahan se","main fault identify nahi kar sakta","koi problem hai bas dekhne wala chahiye"],"eval":["bahar kuch ajib sa hai samajh mein nahi aata kya","koi cheez kharab lagti hai kis service ki maloom nahi","masla pehle check karna hoga"],"final":["awaaz kahan se aati hai khud pata nahi","is ka department aur fault dono abhi ghair wazeh hain","sirf andaza hai koi tasdeeq nahi"]} 
OUT={"train":["private darzi ne kapray nahi diye","bike chori ho gai report police ko deni hai","online seller ne refund nahi kia","school admission ka masla hai","bank ne card rok diya"],"eval":["private property ke kiraye par jhagra hai","mobile network ki sim activate nahi hui","passport application ruki hai","office ne salary nahi di"],"final":["insurance claim ka paisa nahi mila","private car workshop ne gaari repair nahi ki","exam result ka roll number ghalat hai","parcel delivery company ne saman nahi bheja"]}
NOISE={"nahi":["nae","nai","nhi","ni"],"hai":["he","hy","h"],"raha":["ra","rha"],"rahi":["ri","rhi"],"gaya":["gea","gya"],"gayi":["gai","gyi"],"bijli":["bjali","bijlee"],"transformer":["trnsformer","transfarmer"],"pani":["pany","paani"],"kachra":["kachera","kachraa"],"gutter":["gatar","guter"],"meter":["metar","mitar"],"imarat":["imart","emarat"],"theek":["thik","thk"],"sarak":["sark","sadak"],"pressure":["prshar","presher"]}
def norm(t):return re.sub(r"[^\w]+"," ",t.lower()).strip()
def skeleton(t):return re.sub(r"\b\d+\b","<n>",norm(t))
def noisy(r,t):
    for k,v in NOISE.items():
        if r.random()<.31:t=re.sub(r"\b"+k+r"\b",r.choice(v),t,flags=re.I)
    return t
def seed(r,d,stage,split):
    rows=CAT[d]
    if split=="final":p=[x for x in rows if x[0].startswith("final")]
    else:p=[x for x in rows if x[0].startswith("s"+str(stage)) and ((x[0].endswith("e"))==(split=="eval"))]
    k,t=r.choice(p);return d+":"+k,t
def sample(r,stage,split,bucket,forced=None):
    d=forced or r.choice(DEPTS);k,t=seed(r,d,stage,split)
    issues=[{"text":t,"state":"active","dept":d,"seed":k,"relation":"root"}];labels=[d];review=False
    rel=REL[split]
    def add(d2,state,relation):
        k2,t2=seed(r,d2,stage,split)
        if state=="negated":t2=r.choice(rel["negated"])+" "+t2
        if state=="resolved":t2=r.choice(rel["resolved"])+" "+t2+", "+r.choice(rel["fixed"])
        issues.append({"text":t2,"state":state,"dept":d2,"seed":k2,"relation":relation})
    if bucket in ("dual","causal_independent","review_triple"):
        for d2 in r.sample([x for x in DEPTS if x!=d],2 if bucket=="review_triple" else 1):
            add(d2,"active","independent");labels.append(d2)
        review=bucket=="review_triple"
    if bucket in ("causal","causal_independent"):
        issues.insert(1,{"text":r.choice(rel["causal"])+" "+r.choice(CONSEQUENCE[d]),"state":"consequence","dept":None,"seed":None,"relation":"consequence"})
    if bucket in ("negated","resolved"):
        add(r.choice([x for x in DEPTS if x!=d]),bucket,"historical")
        if r.random()<.5:issues.reverse()
    if bucket=="review_vague":
        issues=[{"text":r.choice(VAGUE[split]),"state":"uncertain","dept":None,"seed":None,"relation":"root"}];labels=[];review=True
    if bucket=="review_out_of_scope":
        issues=[{"text":r.choice(OUT[split]),"state":"out_of_scope","dept":None,"seed":None,"relation":"root"}];labels=[];review=True
    if bucket=="review_conflict":
        d2=r.choice([x for x in DEPTS if x!=d]);k2,t2=seed(r,d2,stage,split)
        issues=[{"text":"ek shakhs kehta hai "+t+" doosra kehta hai "+t2+" magar dono mein se kisi ki tasdeeq ab tak nahi hui","state":"uncertain","dept":None,"seed":None,"relation":"conflict","seeds":[k,k2]}];labels=[];review=True
    start=r.choice(FRAMES[split][0]);end=r.choice(FRAMES[split][1]);loc=r.choice(LOC);tm=r.choice(TIME);style=r.randrange(10)
    for q in issues:
        if q["relation"]=="independent":q["text"]=r.choice(rel["independent"])+" "+q["text"]
        if style in (1,3,6,8):q["text"]=noisy(r,q["text"])
    # Keep span labels exact and include neutral spans as supervised context.
    spans=[{"text":x,"state":"context","dept":None,"seed":None,"relation":"context"} for x in [start,end,loc+" "+tm]]
    if style in (4,7):spans.extend({"text":x,"state":"context","dept":None,"seed":None,"relation":"context"} for x in r.sample(CONTEXT,r.randint(3,8)))
    if style==6:spans.insert(0,{"text":r.choice(["bc kya mazak hai","lanat hai is system pe","saale sunte nahi","dimagh kharab kar dia","ghatiya intezam"]),"state":"context","dept":None,"seed":None,"relation":"context"})
    if style in (2,5,8):allspans=issues+spans
    elif style in (4,7):allspans=spans[:3]+issues+spans[3:]
    else:allspans=spans[:1]+issues+spans[1:]
    # Vary delimiters; explicit relation marker remains in supervised issue text.
    sep=r.choice([". ","; "," / ","\n",", "," - "," "])
    text=sep.join(q["text"] for q in allspans)
    if style==8:text=text.upper() if r.random()<.5 else text
    return {"text":text,"expected":sorted(labels),"review":review,"bucket":bucket,"style":str(style),"spans":allspans,"stage":stage,"split":split}
def main(out,prior,stress):
    out.mkdir(parents=True,exist_ok=True);seen=set();skels=set()
    for p in [prior/n for n in ("train.jsonl","validation.jsonl","test.jsonl","regression.jsonl")]+[stress/"stress.jsonl"]:
        with p.open(encoding="utf-8") as f:
            for l in f:
                t=json.loads(l)["text"];seen.add(norm(t));skels.add(skeleton(t))
    old=len(seen);meta={};seedsets={}
    def build(stage,split,n,buckets):
        name=f"stage{stage}_{split}" if split!="final" else "final"
        r=random.Random(470000+stage*37+{"train":1,"eval":2,"final":3}[split]);counts=Counter();keys=set();attempts=0;done=0
        path=out/(name+".jsonl")
        with path.open("w",encoding="utf-8") as f:
            while done<n:
                attempts+=1
                if attempts>n*75:raise RuntimeError(f"{name} generation exhausted {done}")
                bucket=buckets[done%len(buckets)];d=DEPTS[(done//len(buckets))%6] if bucket=="single" else None
                q=sample(r,stage,split,bucket,d);key=norm(q["text"]);sk=skeleton(q["text"])
                if key in seen or sk in skels or not 1<=len(q["text"].split())<=200:continue
                seen.add(key);skels.add(sk);done+=1;q["id"]=f"V47-{name}-{done:06d}"
                for s in q["spans"]:
                    if s.get("seed"):keys.add(s["seed"])
                    keys.update(s.get("seeds",[]))
                f.write(json.dumps(q,ensure_ascii=False)+"\n");counts[bucket]+=1
        seedsets[name]=keys;meta[name]={"rows":done,"buckets":dict(counts),"seed_count":len(keys),"sha256":hashlib.sha256(path.read_bytes()).hexdigest(),"attempts":attempts}
        print("V47_PARTITION",name,json.dumps(meta[name]),flush=True)
    for i,n in enumerate(SIZES,1):build(i,"train",n,STAGE_BUCKETS[i-1]);build(i,"eval",10000,STAGE_BUCKETS[i-1])
    build(7,"final",40000,BUCKETS)
    import itertools
    for a,b in itertools.combinations(seedsets,2):assert not seedsets[a]&seedsets[b],(a,b)
    assert sum(x["rows"] for x in meta.values())==300000
    manifest={"partitions":meta,"prior_unique_texts":old,"normalized_exact_overlap":0,"number_masked_overlap":0,"authored_seed_id_overlap":0,"synthetic":True,"limitations":["Disjoint authored seed IDs and framing pools do not guarantee semantic independence; civic fault types and context vocabulary overlap deliberately.","Generated text is compositional; no native-speaker annotation or exhaustive fuzzy near-duplicate validation.","Final partition frozen before training; not independently human-authored."]}
    (out/"manifest.json").write_text(json.dumps(manifest,indent=2))
    print("V47_MANIFEST",json.dumps(manifest),flush=True)
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--out",type=Path,required=True);p.add_argument("--prior",type=Path,required=True);p.add_argument("--stress",type=Path,required=True);a=p.parse_args();main(a.out,a.prior,a.stress)
