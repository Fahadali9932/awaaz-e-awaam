"""V49 fresh compositional minimal pairs, balanced blocks and locked evaluation."""
import argparse,random,re,json,hashlib,itertools
from pathlib import Path
from collections import Counter
CAT=json.loads(Path(__file__).with_name("catalog.json").read_text())
DEPTS=tuple(CAT);BUCKETS=("single","dual","causal","causal_independent","negated","resolved","review_triple","review_vague","review_conflict","review_out_of_scope")
P={
"train":{
"intro":["sahab meri taraf ka waqia sun lo","saeen hik galh budho","main khud gawahi de raha hun","aapki zimmedari hai zara check karen","mere ghar ke log bol rahe report karo","bhai bas itna sa kaam hai","aaj khud likhne baitha hun","ye complaint poori parh lena","meri guzarish ko nazar andaz na karna","hum yahan rehnay walay hain","sir team bhejne se pehle baat sunen","koi meri shikayat receive kare","ye baat aam log bhi keh rahe hain","ab hum se mazeed bardasht nahi"],
"end":["jawab ka muntazir hun","kuch kar ke dikhana","team se actual kaam karwao","ada meherbani kar ke dekho","ticket ka update bhejna","ab aur chakkar na lagwao","kya koi muaina karega","kaam kab hoga maloom kar do","hamari taraf tawajjo karo","meherbani waqt bata den","sirf note na karen hal bhi karen","ab is pe action chahiye"],
"ind":["is se bilkul alag","saath ek mustaqil issue bhi","doosri shikayat ka is se koi taluq nahi","ek aur kaam alaihda report karna","apni jagah yeh bhi fault hai","baat khatam nahi hui ek aur masla","separate request ye hai","alag department ka kaam bhi hai"],
"neg":[["yeh baat sach nahi ke",""],["log jo keh rahe hain ke","magar maine dekha ye khabar ghalat hai"],["is dawe ki main tardeed karta hun ke",""],["meri taraf se yeh shikayat nahi hai ke",""],["","aisa kuch nahi hua afwah hai"],["main is ilzam se ittefaq nahi karta ke",""]],
"resolved":[["kal ki purani complaint ye thi ke","ab repair ho gai us par koi kaam baqi nahi"],["pehle masla waqai ye tha ke","ab usko theek kar chuke hain"],["guzishta ticket me likha tha ke","ab uski shikayat close ho chuki"],["","yeh pichlay haftay hua tha lekin ab hal ho gaya"],["purani report ka zikr karun ke","ab woh kaam mukammal hai"],["","ab us fault ki repair complete hai"]],
"cause":["isi fault ka asar hai","yeh takleef asal kharabi ki wajah se hai","sirf usi masle ke nateejay mein","jab yeh fault hota hai tab","uske sabab se"],
"vague":["kuch ajeeb si awaz hai magar source samajh nahi aya","service ka naam nahi pata bas koi kharabi lagti hai","kis cheez ka fault hai ab tak maloom nahi","sirf andaza hai koi tasdeeq nahi ho pai"],
"out":["private mechanic ne meri motorcycle ka kaam adhura kiya","online kapron ka order deliver nahi hua","private school ki fees ka dispute hai","bank card se payment reverse nahi hui","mobile network ka recharge deduct hua"],
"conflict":[["ek aadmi ka dawa hai ke","doosra kehta hai ke","magar dono dawon ki tasdeeq nahi hui"],["kisi ne phone par kaha","dusri taraf se khabar mili","ab asal fault ka pata nahi"],["kuch log bolte hain","baqi log is se mukhtalif kehte hain","dono me se kya sach hai confirm nahi"]]},
"cal":{
"intro":["meri request ko ek dafa parhain","hum se kisi ne complaint likhne ko kaha","zara apni team ko ittila den","main aaj yeh mamla report kar raha","hamari taraf dekhen to pata chale","sain ab bas ye suno","mujhe apna masla samjhana hai","aap khud aa ke dekhen","aakhir kis se rabta karun","sir waqt nikal ke likh raha hun"],
"end":["aap se umeed hai hal hoga","hamari request ka number bataiye","kisi ko bhej ke tasdeeq karwao","kya aaj team mil sakti hai","reply mein actual status den","is par proper notice lena","mujhe agli karwai bata den","sain zara bandobast karo","ye mamla aur na latkao","mein response dekhunga"],
"ind":["yeh aik alag kaam hai","doosri independent baat","us report ke ilawa mustaqil fault","is se unrelated shikayat bhi"],
"neg":[["yeh ilzam durust nahi ke",""],["maine khud dekha aisa nahi hai ke",""],["","yeh dawa ghalat sabit hua"],["is khabar ki tardeed hai ke",""]],
"resolved":[["pehle ticket mein report kiya tha ke","lekin ab mukammal repair ho gayi"],["pichlay roz ka fault tha ke","aaj sab sahi hai uski nayi request nahi"],["","yeh pehle hua tha ab fault baqi nahi"],["purana mamla tha ke","ab closure ki tasdeeq ho gai"]],
"cause":["yeh usi fault se nikla asar hai","is ki kharabi ke sabab","is se hi yeh dushwari hui"],
"vague":["andaza hai kuch kharab hai abhi fault identify nahi hua","kaunsi service ka mamla hai pata nahi","sirf awaz aati hai asal wajah ghair wazeh"],
"out":["private tuition ki payment ka jhagra hai","passport office ne document reject kiya","courier company parcel wapis nahi kar rahi","private landlord se kiraye ka dispute"],
"conflict":[["padosi bolta hai","doosri khabar ye hai","abhi kisi ki tasdeeq nahi"],["aik shakhs ka kehna hai","aik aur shakhs mukhtalif kehta hai","samajh nahi aya asal fault kya hai"]]},
"test":{
"intro":["aap meri baat ka matlab samajh lein","ada hite hik maslo aa","khud dekh kar likh raha hun","sir ghar se keh ke bheja hai","humne socha aapko khabar karen","ab zara hamari report bhi lo","yeh kis ko samjhaun","main chahta hun yeh record mein aaye","aaj majboor ho kar form bhara","sain lok pareshan aahin","ye baat bina barha charha kar keh raha hun","aapke office ko yeh batana tha"],
"end":["bata dein team kidhar se aayegi","hamari baat bhi suni jaye","ye karwai mukammal karwao","sain jawab zaroor dijo","ab hum kya karen batao","is ki written update milni chahiye","itna waqt guzar gaya kuch to karo","mein dobara call nahi kar sakta","please ab kuch nateeja nikle","is taraf bhi inspection karwa den"],
"ind":["aur yeh doosra kaam apni jagah","is baat ko side pe rakho ek aur fault hai","ek aur waqia jis ka pehle se link nahi","saath ek alag service ka mamla bhi note karo","yeh bhi independently report karna"],
"neg":[["meri report hargiz yeh nahi ke",""],["afwah yeh phaili hui thi ke","magar aisa koi waqia hua hi nahi"],["","yeh baat bas afwah nikli sach nahi"],["khud muaina kiya aur yeh kehna ghalat hai ke",""]],
"resolved":[["pehle ka waqia bata raha hun ke","lekin repair ke baad ab woh normal hai"],["yeh meri purani shikayat thi ke","ab kaam nipat gaya us par report nahi"],["","yeh guzri hui problem thi ab theek chal raha hai"],["last visit se pehle mamla tha ke","ab uski completion ho chuki"]],
"cause":["us asal fault ke bina yeh na hota","yeh sab usi kharabi se hua","iska downstream asar yeh hai","yeh asal masle ka nateeja nikla"],
"vague":["koi cheez kharab si lagti hai kis taraf se hai khud nahi janta","awaaz ka source identify nahi hua kaun zimmedar maloom nahi","sirf shak hai asal issue abhi ghair maloom"],
"out":["private insurance company claim nahi de rahi","private doctor ki appointment cancel hui","exam result mein roll number ghalat aya","online wallet ka password reset nahi ho raha"],
"conflict":[["mohalle mein aik report yeh mili","dusri report bilkul mukhtalif hai","dono ki tasdeeq ke baghair asal masla nahi pata"],["aik banday ne kaha","dusra bandah keh raha","ab kis ki baat sahi hai maloom nahi"]]}
}
LOC=["North Nazimabad Block N","Kashmir Colony","Sultan Masjid area","Gulshan e Hadeed","Cattle Colony","Landhi Industrial Area","Korangi Crossing","Hussainabad","Ayesha Manzil","Nipa Chowrangi","New Karachi Industrial Area","Hawkes Bay Road","Baba Island","Mubarak Village","Ferozabad","Pechs Block 6","Shah Town","Memon Goth","Gadap Road","Orangi Sector 11","Chakiwara","Soldier Bazaar","Garden East","Rizvia Society","Essa Nagri","Nazimabad No 2","Jamshed Road","Bahar Colony","Al Asif Square","Gulshan e Jamal","Shahrah e Noor Jahan","Tando Adam Road"]
TIME=["subah andhera tha","kal asar ke waqt","dopahar ke baad dekha","haftay ki raat","jab bachay school gaye","pichli baar barish hui","din dhalne se pehle","raat ki shift mein","maghrib se pehle","mahine ke shuru mein","aaj dobara","pichlay jumay se","chaar din se dekh raha","eid ke baad se","jab hawa tez thi","kal sham ka waqia"]
FILL=["buzurg ghar par akele thay","humne apni taraf se tasalli di","main is baat ko barha nahi raha","kaam ke silsilay mein bahar jana tha","sab log apni apni baat kar rahe thay","form par itni jagah nahi thi","ghar walon ne kaha likh do","maine kai baar khud check kiya","humne kisi se behas nahi ki","ab roz yeh dekh kar thak gaye","mera maqsad kisi ko bura kehna nahi","pados walon se baat kar ke aya","mere paas sirf yehi ittila hai","main pehli martaba yahan nahi aya","roz ka kharcha aur waqt barh gaya","hamari taraf koi jawab nahi aya","bachay ghar par pareshan thay","hum bohat der se intezar mein hain","aap hamari poori baat parh len","hamein pehle koi tareeqa nahi bataya"]
EFFECT={"kelectric":["ghar ke electric appliances istemal nahi ho rahe","ghar ka routine ruk gaya","logon ko jhatkay ka khatra hai"],"kmc":["paidlon ko chalne mein mushkil hai","public jagah istemal karna mushkil hai","log bach ke guzarte hain"],"kwsc":["ghar walon ko roz ka kaam karna mushkil hai","is se gandagi ka khatra hai","log bohat takleef mein hain"],"ssgc":["ghar walon ko gas istemal karne mein dushwari hai","logon ko pareshani hai"],"sswmb":["badbu se aas paas log tang hain","public jagah gandi ho gai"],"sbca":["rehne walay apni safety se khaufzada hain","log door ho kar guzarte hain"]}
NOISE={"nahi":["nai","nhi","ni","nae"],"hai":["he","hy","h"],"raha":["rha","ra"],"rahi":["rhi","ri"],"gaya":["gya","gea"],"gayi":["gyi","gai"],"bijli":["bijlee","bjali"],"pani":["pany","paani"],"kachra":["kachera","kachraa"],"gutter":["gatar","guter"],"meter":["metar","mitar"],"imarat":["imart","emarat"],"transformer":["transfarmer","trnsformer"],"sarak":["sark","sadak"],"pressure":["presher","prshar"],"theek":["thk","thik"],"wajah":["waja"],"khud":["khd"],"fault":["falt","faultt"]}
def key(s):return re.sub(r"[^\w]+"," ",s.lower()).strip()
def skeleton(s):return re.sub(r"\b\d+\b","<n>",key(s))
def noise(r,s):
    for a,v in NOISE.items():
        if r.random()<.24:s=re.sub(r"\b"+a+r"\b",r.choice(v),s,flags=re.I)
    return s
def seed(r,split,d):
    n=r.randrange(len(CAT[d][split]));return {"text":CAT[d][split][n],"state":"active","dept":d,"seed":f"{d}:{split}:{n}","relation":"root"}
def span(t,state="context",dept=None,relation="context",**kw):return {"text":t,"state":state,"dept":dept,"relation":relation,**kw}
def transform(r,p,q,state):
    q=dict(q);q["state"]=state;q["relation"]="historical"
    a,z=r.choice(p["neg" if state=="negated" else "resolved"]);q["text"]=" ".join(x for x in [a,q["text"],z] if x);return q
def frame(r,split):
    p=P[split];style=r.randrange(16)
    ctx=[span(r.choice(p["intro"])),span(r.choice(p["end"])),span(r.choice(LOC)+" "+r.choice(TIME))]
    if style in (5,7,10,12,15):ctx.extend(span(x) for x in r.sample(FILL,r.randint(2,8)))
    if style in (7,13):ctx.append(span(r.choice(["bc kya system hai","lanat hai inke kaam pe","saale koi sunta nahi","kya bakwas ho rahi hai"])))
    return ctx,style,r.choice([". ","; "," / ","\n",", "," - "," ","! "," ... "])
def render(r,split,bucket,issues,fr,pair=None):
    ctx,style,sep=fr;issues=[dict(q) for q in issues]
    if style in (2,5,8,9,11,13):issues=[{**q,"text":noise(r,q["text"])} for q in issues]
    if style in (0,4,8,12):spans=issues+ctx
    elif style in (1,6,9,13):spans=ctx[:1]+issues+ctx[1:]
    elif style in (2,5,11,14):spans=ctx[:2]+issues+ctx[2:]
    else:spans=ctx[:3]+issues+ctx[3:]
    labels=sorted({q["dept"] for q in issues if q["state"]=="active" and q["dept"]});review=not labels or len(labels)>2 or any(q["state"] in ("uncertain","out_of_scope") for q in issues)
    text=sep.join(q["text"] for q in spans)
    return {"text":text,"expected":labels,"review":review,"bucket":bucket,"style":f"v49-{style}","spans":spans,"split":split,"pair":pair}
def sample(r,split,bucket,d=None):
    p=P[split];d=d or r.choice(DEPTS);q=seed(r,split,d);issues=[q]
    others=r.sample([x for x in DEPTS if x!=d],2)
    if bucket in ("causal","causal_independent"):
        effect=r.choice(EFFECT[d]);issues.append(span(r.choice(p["cause"])+" "+effect,"consequence",relation="consequence"))
    if bucket in ("dual","causal_independent","review_triple"):
        for d2 in others[:2 if bucket=="review_triple" else 1]:
            s=seed(r,split,d2);s["relation"]="independent";s["text"]=r.choice(p["ind"])+" "+s["text"];issues.append(s)
    if bucket in ("negated","resolved"):
        s=transform(r,p,seed(r,split,others[0]),bucket);issues.insert(0 if r.random()<.5 else len(issues),s)
    if bucket=="review_vague":issues=[span(r.choice(p["vague"]),"uncertain",relation="root")]
    if bucket=="review_out_of_scope":issues=[span(r.choice(p["out"]),"out_of_scope",relation="root")]
    if bucket=="review_conflict":
        s=seed(r,split,others[0]);a,b,z=r.choice(p["conflict"]);issues=[span(" ".join([a,q["text"],b,s["text"],z]),"uncertain",relation="conflict",seeds=[q["seed"],s["seed"]])]
    return render(r,split,bucket,issues,frame(r,split))
def pair(r,pid):
    p=P["train"];d1,d2,d3=r.sample(DEPTS,3);a,b,c=[seed(r,"train",d) for d in (d1,d2,d3)]
    b["relation"]="independent";b["text"]=r.choice(p["ind"])+" "+b["text"]
    fr=frame(r,"train");kind=pid%4
    if kind in (0,1):
        state="negated" if kind==0 else "resolved"
        alt=transform(r,p,b,state);first=[a,b];second=[a,alt];ba,bb="dual",state
    elif kind==2:
        c["relation"]="independent";c["text"]=r.choice(p["ind"])+" "+c["text"]
        first=[a,b,c];second=[a,b,transform(r,p,c,"resolved")];ba,bb="review_triple","dual"
    else:
        first=[a,b];second=[a,span(r.choice(p["cause"])+" "+r.choice(EFFECT[d1]),"consequence",relation="consequence")];ba,bb="dual","causal"
    # The same frame and shared issue text; stochastic spelling noise may differ.
    return [render(r,"train",ba,first,fr,pid),render(r,"train",bb,second,fr,pid)]
def main(out,priors,authored):
    out.mkdir(parents=True,exist_ok=True);seen=set();masked=set()
    for p in [x for root in priors for x in sorted(root.glob("*.jsonl"))]+[authored]:
        with p.open(encoding="utf-8") as f:
            for l in f:
                q=json.loads(l)
                if "text" in q:seen.add(key(q["text"]));masked.add(skeleton(q["text"]))
    old=len(seen);manifest={};seedsets={}
    def write_split(split,n,seedv):
        r=random.Random(seedv);path=out/(split+".jsonl");count=Counter();groups=Counter();seeds=set();i=0;pairid=0
        def add(q):
            nonlocal i
            k=key(q["text"]);sk=skeleton(q["text"]);seen.add(k);masked.add(sk);i+=1;q["id"]=f"V49-{split}-{i:06d}"
            for s in q["spans"]:
                if s.get("seed"):seeds.add(s["seed"])
                seeds.update(s.get("seeds",[]))
            count[q["bucket"]]+=1;groups[q["group"]]+=1
            f.write(json.dumps(q,ensure_ascii=False)+"\n")
        def valid(rows):
            ks=[key(q["text"]) for q in rows];ss=[skeleton(q["text"]) for q in rows]
            return len(set(ks))==len(ks) and len(set(ss))==len(ss) and all(k not in seen for k in ks) and all(s not in masked for s in ss) and all(1<=len(q["text"].split())<=200 for q in rows)
        def get(fn):
            for _ in range(10000):
                rows=fn()
                if valid(rows):return rows
            raise RuntimeError("duplicate exhaustion")
        with path.open("w",encoding="utf-8") as f:
            if split=="train":
                # 1000 mixed blocks x 150 rows: 40 contrastive, 30 temporal, 30 multi,
                # 30 technical single and 20 general. Keep pair adjacency for loss.
                for block in range(1000):
                    recipes=[("contrastive",None)]*20+[("temporal",("negated","resolved")[j%2]) for j in range(30)]+[("multi",("dual","causal_independent","review_triple")[j%3]) for j in range(30)]+[("technical","single")]*30+[("general",BUCKETS[j%10]) for j in range(20)]
                    r.shuffle(recipes)
                    for group,bucket in recipes:
                        if group=="contrastive":
                            pairid+=1;rows=get(lambda:pair(r,pairid))
                        else:rows=get(lambda:[sample(r,split,bucket)])
                        for q in rows:q["group"]=group;add(q)
            else:
                for j in range(n):
                    bucket=BUCKETS[j%10];d=DEPTS[(j//10)%6] if bucket=="single" else None
                    q=get(lambda:[sample(r,split,bucket,d)])[0];q["group"]=split;add(q)
        assert i==n;seedsets[split]=seeds
        manifest[split]={"rows":i,"buckets":dict(count),"groups":dict(groups),"seed_count":len(seeds),"pair_count":pairid,"sha256":hashlib.sha256(path.read_bytes()).hexdigest()}
        print("V49_PARTITION",split,json.dumps(manifest[split]),flush=True)
    for split,n,seedv in [("train",150000,49001),("cal",15000,49002),("test",35000,49003)]:write_split(split,n,seedv)
    for a,b in itertools.combinations(seedsets,2):assert not seedsets[a]&seedsets[b]
    m={"partitions":manifest,"prior_unique_texts":old,"exact_overlap":0,"number_masked_overlap":0,"seed_id_overlap":0,"synthetic":True,"limitations":["126 authored split-specific fault descriptions, not 200000 independent semantic scenarios.","Minimal pairs share frame and first issue intentionally within training; not independent human validation.","Exact and numeric-masked deduplication does not guarantee fuzzy or semantic novelty."]}
    (out/"manifest.json").write_text(json.dumps(m,indent=2));print("V49_MANIFEST",json.dumps(m),flush=True)
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--out",type=Path,required=True);p.add_argument("--prior",type=Path,nargs="+",required=True);p.add_argument("--authored",type=Path,required=True);a=p.parse_args();main(a.out,a.prior,a.authored)
